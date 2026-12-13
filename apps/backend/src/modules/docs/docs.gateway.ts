import * as Y from 'yjs';
import { PROJECT_PERMISSIONS } from '@boardly/shared-types';
import type { Database } from '../../db/index';
import { eventBus } from '../../lib/event-bus';
import { resolveUserPermissions } from '../../lib/permissions-resolver';
import { assertActiveOrgMembership } from '../../middleware/auth';
import { decodeBase64, docRoomManager, encodeBase64 } from './crdt';
import { updateDocument } from './service';

export interface DocSocketMessage {
  action: 'doc:join' | 'doc:leave' | 'doc:sync_update' | 'doc:awareness' | 'doc:title';
  docId?: string;
  update?: string;
  stateVector?: string;
  title?: string;
  clientId?: number;
}

export interface DocSubscriptionState {
  clientId?: number;
  canEdit: boolean;
}

function getSubscriptions(ws: any): Map<string, DocSubscriptionState> {
  if (!ws.data.subscribedDocs) {
    ws.data.subscribedDocs = new Map<string, DocSubscriptionState>();
  }
  return ws.data.subscribedDocs as Map<string, DocSubscriptionState>;
}

function sendError(ws: any, message: string, code = 'DOC_ERROR'): void {
  ws.send?.({ type: 'error', code, message });
}

export async function handleDocSocketAction(ws: any, message: DocSocketMessage, db: Database) {
  const userId: string | undefined = ws.data?.userId;
  const organizationId: string | undefined = ws.data?.organizationId;
  if (!userId || !organizationId || !message.action) return;

  const docId = message.docId;
  if (!docId || typeof docId !== 'string') return;

  const subs = getSubscriptions(ws);

  switch (message.action) {
    case 'doc:join': {
      const active = await assertActiveOrgMembership(userId, organizationId);
      if (!active) {
        sendError(ws, 'Forbidden — no active membership', 'FORBIDDEN');
        ws.close?.();
        return;
      }

      const perms = await resolveUserPermissions(db, userId, organizationId);
      if (!perms.has(PROJECT_PERMISSIONS.READ)) {
        sendError(ws, `Forbidden — missing permission: ${PROJECT_PERMISSIONS.READ}`, 'FORBIDDEN');
        return;
      }

      const room = await docRoomManager.getOrLoadRoom(db, organizationId, docId);
      if (!room) {
        sendError(ws, 'Document not found', 'NOT_FOUND');
        return;
      }

      const canEdit = perms.has(PROJECT_PERMISSIONS.UPDATE);
      subs.set(docId, { clientId: message.clientId, canEdit });
      room.subscribers.add(ws);

      const topic = `doc:${docId}`;
      ws.subscribe?.(topic);

      let diff: Uint8Array;
      try {
        if (message.stateVector) {
          diff = Y.encodeStateAsUpdate(room.ydoc, decodeBase64(message.stateVector));
        } else {
          diff = Y.encodeStateAsUpdate(room.ydoc);
        }
      } catch {
        diff = Y.encodeStateAsUpdate(room.ydoc);
      }

      ws.send?.({
        type: 'doc:sync_step2',
        payload: {
          docId,
          title: room.title,
          update: encodeBase64(diff),
          readOnly: !canEdit,
        },
      });

      if (room.awarenessStates.size > 0) {
        ws.send?.({
          type: 'doc:awareness_snapshot',
          payload: {
            docId,
            updates: [...room.awarenessStates.values()].map((s) => s.update),
          },
        });
      }
      break;
    }

    case 'doc:leave': {
      await leaveDocRoom(ws, docId, db);
      break;
    }

    case 'doc:sync_update': {
      const sub = subs.get(docId);
      if (!sub) {
        sendError(ws, 'Join document before syncing updates', 'NOT_JOINED');
        return;
      }
      if (!sub.canEdit) {
        sendError(ws, `Forbidden — missing permission: ${PROJECT_PERMISSIONS.UPDATE}`, 'FORBIDDEN');
        return;
      }
      if (!message.update || typeof message.update !== 'string') return;

      const room = docRoomManager.getLoadedRoom(docId);
      if (!room || room.organizationId !== organizationId) {
        sendError(ws, 'Document room not active', 'NOT_FOUND');
        return;
      }

      const res = docRoomManager.applyClientUpdate(db, room, message.update);
      if (res.error) {
        sendError(ws, res.error, 'PAYLOAD_TOO_LARGE');
        return;
      }
      if (res.applied) {
        await eventBus.broadcast(`doc:${docId}`, 'doc:update', {
          docId,
          update: message.update,
          senderUserId: userId,
          senderClientId: message.clientId ?? sub.clientId,
        });
      }
      break;
    }

    case 'doc:awareness': {
      const sub = subs.get(docId);
      if (!sub || !message.update || typeof message.update !== 'string') return;
      if (typeof message.clientId === 'number') {
        sub.clientId = message.clientId;
      }
      const room = docRoomManager.getLoadedRoom(docId);
      if (!room || room.organizationId !== organizationId) return;

      const clientId = message.clientId ?? sub.clientId;
      if (typeof clientId === 'number') {
        room.awarenessStates.set(clientId, { userId, update: message.update });
      }

      await eventBus.broadcast(`doc:${docId}`, 'doc:awareness', {
        docId,
        update: message.update,
        clientId,
        senderUserId: userId,
      });
      break;
    }

    case 'doc:title': {
      const sub = subs.get(docId);
      if (!sub) return;
      if (!sub.canEdit) {
        sendError(ws, `Forbidden — missing permission: ${PROJECT_PERMISSIONS.UPDATE}`, 'FORBIDDEN');
        return;
      }
      const nextTitle = message.title?.trim();
      if (!nextTitle) return;

      const updated = await updateDocument(db, organizationId, docId, { title: nextTitle });
      const room = docRoomManager.getLoadedRoom(docId);
      if (room && updated) {
        room.title = updated.title;
      }
      await eventBus.broadcast(`doc:${docId}`, 'doc:title_updated', {
        docId,
        title: nextTitle,
        senderUserId: userId,
      });
      break;
    }

    default:
      break;
  }
}

async function leaveDocRoom(ws: any, docId: string, db: Database): Promise<void> {
  const subs = ws.data?.subscribedDocs as Map<string, DocSubscriptionState> | undefined;
  const sub = subs?.get(docId);
  subs?.delete(docId);
  ws.unsubscribe?.(`doc:${docId}`);

  const room = docRoomManager.getLoadedRoom(docId);
  if (!room) return;

  room.subscribers.delete(ws);
  if (typeof sub?.clientId === 'number') {
    room.awarenessStates.delete(sub.clientId);
    await eventBus.broadcast(`doc:${docId}`, 'doc:awareness_removed', {
      docId,
      clientId: sub.clientId,
      userId: ws.data?.userId,
    });
  }

  docRoomManager.scheduleEvictIfEmpty(db, docId);
}

export async function handleDocDisconnect(ws: any, db: Database): Promise<void> {
  const subs = ws.data?.subscribedDocs as Map<string, DocSubscriptionState> | undefined;
  if (!subs || subs.size === 0) return;

  const docIds = [...subs.keys()];
  for (const docId of docIds) {
    await leaveDocRoom(ws, docId, db);
  }
}
