import { describe, it, expect } from 'bun:test';
import * as Y from 'yjs';
import { DOC_MAX_UPDATE_BYTES } from '@boardly/shared-types';
import {
  encodeBase64,
  decodeBase64,
  seedYDocFromMarkdown,
  extractMarkdownFromYDoc,
  docRoomManager,
  type DocRoom,
} from './crdt';

describe('Docs CRDT helpers', () => {
  it('seeds Y.Doc from legacy Markdown once and projects Markdown back', () => {
    const md = [
      '# Architecture RFC',
      '',
      'Summary paragraph.',
      '',
      '- Bullet one',
      '- Bullet two',
      '',
      '- [ ] Pending item',
      '- [x] Completed item',
      '',
      '```mermaid',
      'flowchart LR',
      '  A --> B',
      '```',
      '',
      '```typescript',
      'const answer = 42;',
      '```',
    ].join('\n');

    const ydoc = new Y.Doc();
    seedYDocFromMarkdown(ydoc, md);
    // Idempotent: second call must not duplicate nodes.
    seedYDocFromMarkdown(ydoc, md);

    const projected = extractMarkdownFromYDoc(ydoc);
    expect(projected).toContain('# Architecture RFC');
    expect(projected).toContain('Summary paragraph.');
    expect(projected).toContain('- Bullet one');
    expect(projected).toContain('- [ ] Pending item');
    expect(projected).toContain('- [x] Completed item');
    expect(projected).toContain('```mermaid\nflowchart LR\n  A --> B\n```');
    expect(projected).toContain('```typescript\nconst answer = 42;\n```');
  });

  it('merges concurrent base64 Yjs updates deterministically', () => {
    const serverDoc = new Y.Doc();
    const clientA = new Y.Doc();
    const clientB = new Y.Doc();

    const fragA = clientA.getXmlFragment('default');
    const pA = new Y.XmlElement('paragraph');
    pA.insert(0, [new Y.XmlText('Hello from A')]);
    fragA.insert(0, [pA]);

    const fragB = clientB.getXmlFragment('default');
    const pB = new Y.XmlElement('paragraph');
    pB.insert(0, [new Y.XmlText('Hello from B')]);
    fragB.insert(0, [pB]);

    const updateA = encodeBase64(Y.encodeStateAsUpdate(clientA));
    const updateB = encodeBase64(Y.encodeStateAsUpdate(clientB));

    Y.applyUpdate(serverDoc, decodeBase64(updateA));
    Y.applyUpdate(serverDoc, decodeBase64(updateB));

    // Sync both clients back from serverDoc
    const fullServerState = Y.encodeStateAsUpdate(serverDoc);
    Y.applyUpdate(clientA, fullServerState);
    Y.applyUpdate(clientB, fullServerState);

    const textServer = extractMarkdownFromYDoc(serverDoc);
    expect(textServer).toContain('Hello from A');
    expect(textServer).toContain('Hello from B');
    expect(extractMarkdownFromYDoc(clientA)).toBe(textServer);
    expect(extractMarkdownFromYDoc(clientB)).toBe(textServer);
  });

  it('rejects oversized updates exceeding DOC_MAX_UPDATE_BYTES', () => {
    const fakeRoom: DocRoom = {
      docId: 'doc-1',
      organizationId: 'org-1',
      title: 'Test',
      ydoc: new Y.Doc(),
      subscribers: new Set(),
      awarenessStates: new Map(),
      dirty: false,
      flushTimer: null,
      maxFlushTimer: null,
      evictTimer: null,
      flushing: null,
    };
    const oversized = Buffer.alloc(DOC_MAX_UPDATE_BYTES + 10, 1).toString('base64');
    const res = docRoomManager.applyClientUpdate({} as any, fakeRoom, oversized);
    expect(res.applied).toBe(false);
    expect(res.error).toContain('maximum size');
    fakeRoom.ydoc.destroy();
  });
});
