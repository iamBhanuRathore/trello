import * as Y from 'yjs';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { DOC_MAX_UPDATE_BYTES } from '@boardly/shared-types';
import type { Database } from '../../db/index';
import { documents } from '../../db/schema/index';
import { warnSwallowed } from '../../lib/errors';

export function encodeBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

export function decodeBase64(encoded: string): Uint8Array {
  return new Uint8Array(Buffer.from(encoded, 'base64'));
}

function makeTextParagraph(text: string): Y.XmlElement {
  const p = new Y.XmlElement('paragraph');
  if (text.length > 0) {
    p.insert(0, [new Y.XmlText(text)]);
  }
  return p;
}

/**
 * Seed a fresh Y.Doc's default XmlFragment from legacy Markdown content.
 * Runs only once on the authoritative server room when `yjs_state` is null,
 * preventing duplicate seeding when two clients open the same doc together.
 */
export function seedYDocFromMarkdown(ydoc: Y.Doc, markdown: string): void {
  const fragment = ydoc.getXmlFragment('default');
  if (fragment.length > 0 || !markdown.trim()) return;

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const nodes: Y.XmlElement[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;

    // Fenced code block (or mermaid diagram fence)
    const fenceMatch = /^```(\w+)?\s*$/.exec(line.trim());
    if (fenceMatch) {
      const lang = (fenceMatch[1] || '').toLowerCase();
      const bodyLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i]!.trim())) {
        bodyLines.push(lines[i]!);
        i++;
      }
      i++; // consume closing ```
      if (lang === 'mermaid') {
        const diag = new Y.XmlElement('diagramEmbed');
        diag.setAttribute('code', bodyLines.join('\n'));
        diag.setAttribute('mode', 'split');
        nodes.push(diag);
      } else {
        const codeBlock = new Y.XmlElement('codeBlock');
        if (lang) codeBlock.setAttribute('language', lang);
        const code = bodyLines.join('\n');
        if (code) codeBlock.insert(0, [new Y.XmlText(code)]);
        nodes.push(codeBlock);
      }
      continue;
    }

    // Heading (# .. ######)
    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(line);
    if (headingMatch) {
      const heading = new Y.XmlElement('heading');
      heading.setAttribute('level', headingMatch[1]!.length as unknown as string);
      const text = headingMatch[2]!.trim();
      if (text) heading.insert(0, [new Y.XmlText(text)]);
      nodes.push(heading);
      i++;
      continue;
    }

    // Task list block (- [ ] / - [x])
    if (/^\s*[-*]\s+\[[ xX]\]\s+/.test(line)) {
      const taskList = new Y.XmlElement('taskList');
      const items: Y.XmlElement[] = [];
      while (i < lines.length) {
        const taskMatch = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(lines[i]!);
        if (!taskMatch) break;
        const item = new Y.XmlElement('taskItem');
        item.setAttribute('checked', (taskMatch[1]!.toLowerCase() === 'x') as unknown as string);
        item.insert(0, [makeTextParagraph(taskMatch[2]!)]);
        items.push(item);
        i++;
      }
      taskList.insert(0, items);
      nodes.push(taskList);
      continue;
    }

    // Bullet list block (- / *)
    if (/^\s*[-*]\s+/.test(line)) {
      const bulletList = new Y.XmlElement('bulletList');
      const items: Y.XmlElement[] = [];
      while (i < lines.length) {
        const bulletMatch = /^\s*[-*]\s+(.*)$/.exec(lines[i]!);
        if (!bulletMatch || /^\s*[-*]\s+\[[ xX]\]\s+/.test(lines[i]!)) break;
        const item = new Y.XmlElement('listItem');
        item.insert(0, [makeTextParagraph(bulletMatch[1]!)]);
        items.push(item);
        i++;
      }
      bulletList.insert(0, items);
      nodes.push(bulletList);
      continue;
    }

    if (line.trim() === '') {
      i++;
      continue;
    }

    nodes.push(makeTextParagraph(line));
    i++;
  }

  ydoc.transact(() => {
    if (nodes.length > 0) {
      fragment.insert(0, nodes);
    }
  }, 'seed');
}

function readXmlText(el: Y.XmlElement): string {
  let out = '';
  el.forEach((child) => {
    if (child instanceof Y.XmlText) {
      out += child.toString();
    } else if (child instanceof Y.XmlElement) {
      out += readXmlText(child);
    }
  });
  return out;
}

/**
 * Project a Markdown/plain-text representation from Y.XmlFragment('default')
 * so `documents.content` stays searchable and readable by REST/mobile clients.
 */
export function extractMarkdownFromYDoc(ydoc: Y.Doc): string {
  const fragment = ydoc.getXmlFragment('default');
  const lines: string[] = [];

  fragment.forEach((node) => {
    if (!(node instanceof Y.XmlElement)) {
      if (node instanceof Y.XmlText) lines.push(node.toString());
      return;
    }
    switch (node.nodeName) {
      case 'heading': {
        const rawLevel = Number(node.getAttribute('level') || 1);
        const level = Math.min(6, Math.max(1, Number.isFinite(rawLevel) ? rawLevel : 1));
        lines.push(`${'#'.repeat(level)} ${readXmlText(node)}`);
        break;
      }
      case 'bulletList': {
        node.forEach((li) => {
          if (li instanceof Y.XmlElement) lines.push(`- ${readXmlText(li)}`);
        });
        break;
      }
      case 'orderedList': {
        let idx = 1;
        node.forEach((li) => {
          if (li instanceof Y.XmlElement) lines.push(`${idx++}. ${readXmlText(li)}`);
        });
        break;
      }
      case 'taskList': {
        node.forEach((ti) => {
          if (ti instanceof Y.XmlElement) {
            const checked = Boolean(ti.getAttribute('checked'));
            lines.push(`- [${checked ? 'x' : ' '}] ${readXmlText(ti)}`);
          }
        });
        break;
      }
      case 'codeBlock': {
        const lang = String(node.getAttribute('language') || '');
        lines.push(`\`\`\`${lang}\n${readXmlText(node)}\n\`\`\``);
        break;
      }
      case 'cardEmbed': {
        const cardId = node.getAttribute('cardId');
        lines.push(cardId ? `[Card Embed: ${cardId}]` : '[Card Embed]');
        break;
      }
      case 'boardEmbed': {
        const boardId = node.getAttribute('boardId');
        lines.push(boardId ? `[Board Embed: ${boardId}]` : '[Board Embed]');
        break;
      }
      case 'diagramEmbed': {
        const code = String(node.getAttribute('code') || '');
        lines.push(`\`\`\`mermaid\n${code}\n\`\`\``);
        break;
      }
      case 'codeRunnerEmbed': {
        const code = String(node.getAttribute('code') || '');
        lines.push(`\`\`\`javascript\n${code}\n\`\`\``);
        break;
      }
      default: {
        lines.push(readXmlText(node));
        break;
      }
    }
  });

  return lines.join('\n').trim();
}

export interface DocRoom {
  docId: string;
  organizationId: string;
  title: string;
  ydoc: Y.Doc;
  subscribers: Set<object>;
  awarenessStates: Map<number, { userId: string; update: string }>;
  dirty: boolean;
  flushTimer: ReturnType<typeof setTimeout> | null;
  maxFlushTimer: ReturnType<typeof setTimeout> | null;
  evictTimer: ReturnType<typeof setTimeout> | null;
  flushing: Promise<void> | null;
}

const FLUSH_DEBOUNCE_MS = 1500;
const FLUSH_MAX_WAIT_MS = 5000;
const ROOM_IDLE_EVICT_MS = 30_000;

class DocRoomManager {
  private rooms = new Map<string, DocRoom>();
  private loading = new Map<string, Promise<DocRoom | null>>();

  async getOrLoadRoom(
    db: Database,
    organizationId: string,
    docId: string
  ): Promise<DocRoom | null> {
    const existing = this.rooms.get(docId);
    if (existing) {
      if (existing.organizationId !== organizationId) return null;
      if (existing.evictTimer) {
        clearTimeout(existing.evictTimer);
        existing.evictTimer = null;
      }
      return existing;
    }

    const inflight = this.loading.get(docId);
    if (inflight) {
      const loaded = await inflight;
      return loaded && loaded.organizationId === organizationId ? loaded : null;
    }

    const loadPromise = (async () => {
      const [row] = await db
        .select({
          id: documents.id,
          organizationId: documents.organizationId,
          title: documents.title,
          content: documents.content,
          yjsState: documents.yjsState,
        })
        .from(documents)
        .where(
          and(
            eq(documents.id, docId),
            eq(documents.organizationId, organizationId),
            isNull(documents.deletedAt)
          )
        )
        .limit(1);

      if (!row) return null;

      const ydoc = new Y.Doc();
      let seededFromMarkdown = false;
      if (row.yjsState) {
        Y.applyUpdate(ydoc, decodeBase64(row.yjsState), 'db-load');
      } else if (row.content) {
        seedYDocFromMarkdown(ydoc, row.content);
        seededFromMarkdown = true;
      }

      const room: DocRoom = {
        docId: row.id,
        organizationId: row.organizationId,
        title: row.title,
        ydoc,
        subscribers: new Set(),
        awarenessStates: new Map(),
        dirty: seededFromMarkdown,
        flushTimer: null,
        maxFlushTimer: null,
        evictTimer: null,
        flushing: null,
      };
      this.rooms.set(docId, room);
      if (seededFromMarkdown) {
        this.scheduleFlush(db, room);
      }
      return room;
    })();

    this.loading.set(docId, loadPromise);
    try {
      return await loadPromise;
    } finally {
      this.loading.delete(docId);
    }
  }

  getLoadedRoom(docId: string): DocRoom | undefined {
    return this.rooms.get(docId);
  }

  applyClientUpdate(
    db: Database,
    room: DocRoom,
    base64Update: string
  ): { applied: boolean; error?: string } {
    const bytes = decodeBase64(base64Update);
    if (bytes.byteLength === 0) return { applied: false };
    if (bytes.byteLength > DOC_MAX_UPDATE_BYTES) {
      return { applied: false, error: 'Update payload exceeds maximum size' };
    }
    Y.applyUpdate(room.ydoc, bytes, 'client');
    room.dirty = true;
    this.scheduleFlush(db, room);
    return { applied: true };
  }

  private scheduleFlush(db: Database, room: DocRoom): void {
    if (room.flushTimer) clearTimeout(room.flushTimer);
    room.flushTimer = setTimeout(() => {
      room.flushTimer = null;
      void this.flushRoom(db, room.docId);
    }, FLUSH_DEBOUNCE_MS);

    if (!room.maxFlushTimer) {
      room.maxFlushTimer = setTimeout(() => {
        room.maxFlushTimer = null;
        if (room.flushTimer) {
          clearTimeout(room.flushTimer);
          room.flushTimer = null;
        }
        void this.flushRoom(db, room.docId);
      }, FLUSH_MAX_WAIT_MS);
    }
  }

  async flushRoom(db: Database, docId: string): Promise<void> {
    const room = this.rooms.get(docId);
    if (!room || !room.dirty) return;
    if (room.flushing) {
      await room.flushing;
      if (!room.dirty) return;
    }

    if (room.flushTimer) {
      clearTimeout(room.flushTimer);
      room.flushTimer = null;
    }
    if (room.maxFlushTimer) {
      clearTimeout(room.maxFlushTimer);
      room.maxFlushTimer = null;
    }

    const doFlush = async () => {
      room.dirty = false;
      const yjsState = encodeBase64(Y.encodeStateAsUpdate(room.ydoc));
      const content = extractMarkdownFromYDoc(room.ydoc);
      try {
        await db
          .update(documents)
          .set({
            yjsState,
            content,
            yjsVersion: sql`${documents.yjsVersion} + 1`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(documents.id, room.docId),
              eq(documents.organizationId, room.organizationId),
              isNull(documents.deletedAt)
            )
          );
      } catch (err: unknown) {
        room.dirty = true;
        warnSwallowed(err, 'docs/crdt.ts:flushRoom', { docId: room.docId });
      }
    };

    room.flushing = doFlush().finally(() => {
      room.flushing = null;
    });
    await room.flushing;
  }

  async flushAllRooms(db: Database): Promise<void> {
    const ids = [...this.rooms.keys()];
    await Promise.allSettled(ids.map((id) => this.flushRoom(db, id)));
  }

  scheduleEvictIfEmpty(db: Database, docId: string): void {
    const room = this.rooms.get(docId);
    if (!room || room.subscribers.size > 0) return;

    void this.flushRoom(db, docId);
    if (room.evictTimer) clearTimeout(room.evictTimer);
    room.evictTimer = setTimeout(() => {
      const current = this.rooms.get(docId);
      if (current && current.subscribers.size === 0 && !current.dirty) {
        current.ydoc.destroy();
        this.rooms.delete(docId);
      }
    }, ROOM_IDLE_EVICT_MS);
  }

  invalidateRoom(docId: string): void {
    const room = this.rooms.get(docId);
    if (!room) return;
    if (room.flushTimer) clearTimeout(room.flushTimer);
    if (room.maxFlushTimer) clearTimeout(room.maxFlushTimer);
    if (room.evictTimer) clearTimeout(room.evictTimer);
    room.ydoc.destroy();
    this.rooms.delete(docId);
  }
}

export const docRoomManager = new DocRoomManager();
