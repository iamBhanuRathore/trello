import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as Y from 'yjs';
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness';
import { colorForUserId, type DocCollaborator, type DocSyncStatus } from '@boardly/shared-types';
import { useAuthStore } from '../store/authStore';

const WS_URL = import.meta.env.VITE_API_URL
  ? String(import.meta.env.VITE_API_URL).replace(/^http/, 'ws')
  : 'ws://localhost:3001/v1';

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30_000;

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface UseCollaborativeDocOptions {
  docId: string | undefined;
  projectId: string | undefined;
  onRemoteTitle?: (title: string) => void;
}

export function useCollaborativeDoc({
  docId,
  projectId,
  onRemoteTitle,
}: UseCollaborativeDocOptions) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const onRemoteTitleRef = useRef(onRemoteTitle);
  onRemoteTitleRef.current = onRemoteTitle;

  const { ydoc, awareness, providerShim } = useMemo(() => {
    const doc = new Y.Doc();
    const aw = new Awareness(doc);
    return { ydoc: doc, awareness: aw, providerShim: { awareness: aw } };
  }, [docId]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncedResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptRef = useRef(0);
  const readOnlyRef = useRef(false);

  const [status, setStatus] = useState<DocSyncStatus>('connecting');
  const [readOnly, setReadOnly] = useState(false);
  const [collaborators, setCollaborators] = useState<DocCollaborator[]>([]);

  const userColor = useMemo(() => colorForUserId(user?.id || 'anon'), [user?.id]);

  // Clean up Y.Doc & Awareness when switching docs or unmounting
  useEffect(() => {
    return () => {
      awareness.destroy();
      ydoc.destroy();
    };
  }, [ydoc, awareness]);

  // Seed local awareness user metadata
  useEffect(() => {
    if (!user) return;
    awareness.setLocalStateField('user', {
      userId: user.id,
      name: user.name || 'Team Member',
      email: user.email,
      avatarUrl: user.avatarUrl || null,
      color: userColor,
    });
  }, [awareness, user, userColor]);

  // Mirror awareness states -> collaborators list
  useEffect(() => {
    const syncCollaborators = () => {
      const now = Date.now();
      const list: DocCollaborator[] = [];
      awareness.getStates().forEach((state: any, clientId: number) => {
        if (!state?.user) return;
        list.push({
          clientId,
          userId: state.user.userId || String(clientId),
          name: state.user.name || 'Collaborator',
          email: state.user.email,
          avatarUrl: state.user.avatarUrl || null,
          color: state.user.color || colorForUserId(String(clientId)),
          isTyping: typeof state.typingAt === 'number' && now - state.typingAt < 2500,
          lastActiveAt: state.typingAt || now,
        });
      });
      setCollaborators(list);
    };

    syncCollaborators();
    awareness.on('change', syncCollaborators);
    const sweep = setInterval(syncCollaborators, 1500);
    return () => {
      awareness.off('change', syncCollaborators);
      clearInterval(sweep);
    };
  }, [awareness]);

  // WebSocket lifecycle + Yjs sync
  useEffect(() => {
    const token =
      typeof window !== 'undefined' ? localStorage.getItem('boardly_access_token') : null;
    if (!docId || !token) {
      setStatus('offline');
      return;
    }

    let closedByUs = false;

    const sendFrame = (payload: Record<string, unknown>) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(payload));
      }
    };

    const handleDocUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin === 'remote' || readOnlyRef.current) return;
      setStatus('syncing');
      sendFrame({
        action: 'doc:sync_update',
        docId,
        clientId: ydoc.clientID,
        update: uint8ToBase64(update),
      });

      awareness.setLocalStateField('typingAt', Date.now());
      if (typingClearTimerRef.current) clearTimeout(typingClearTimerRef.current);
      typingClearTimerRef.current = setTimeout(() => {
        awareness.setLocalStateField('typingAt', null);
      }, 2200);

      if (syncedResetTimerRef.current) clearTimeout(syncedResetTimerRef.current);
      syncedResetTimerRef.current = setTimeout(() => {
        setStatus((prev) => (prev === 'syncing' ? 'synced' : prev));
      }, 900);
    };

    const handleAwarenessUpdate = (
      { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown
    ) => {
      if (origin === 'remote') return;
      const changed = added.concat(updated).concat(removed);
      if (changed.length === 0) return;
      const encoded = encodeAwarenessUpdate(awareness, changed);
      sendFrame({
        action: 'doc:awareness',
        docId,
        clientId: ydoc.clientID,
        update: uint8ToBase64(encoded),
      });
    };

    ydoc.on('update', handleDocUpdate);
    awareness.on('update', handleAwarenessUpdate);

    const connect = () => {
      if (closedByUs) return;
      setStatus('connecting');
      const ws = new WebSocket(`${WS_URL}/realtime/ws?token=${token}`);
      wsRef.current = ws;

      ws.onopen = () => {
        attemptRef.current = 0;
        const sv = Y.encodeStateVector(ydoc);
        sendFrame({
          action: 'doc:join',
          docId,
          clientId: ydoc.clientID,
          stateVector: uint8ToBase64(sv),
        });
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const payload = msg?.payload ?? msg;
          if (!payload || (payload.docId && payload.docId !== docId)) return;

          if (msg.type === 'doc:sync_step2') {
            if (payload.update) {
              Y.applyUpdate(ydoc, base64ToUint8(payload.update), 'remote');
            }
            const ro = Boolean(payload.readOnly);
            readOnlyRef.current = ro;
            setReadOnly(ro);
            setStatus(ro ? 'readonly' : 'synced');

            // Broadcast our initial awareness state so peers see our cursor right away.
            const initialAw = encodeAwarenessUpdate(awareness, [ydoc.clientID]);
            sendFrame({
              action: 'doc:awareness',
              docId,
              clientId: ydoc.clientID,
              update: uint8ToBase64(initialAw),
            });
          } else if (msg.type === 'doc:awareness_snapshot' && Array.isArray(payload.updates)) {
            for (const u of payload.updates) {
              if (typeof u === 'string') {
                applyAwarenessUpdate(awareness, base64ToUint8(u), 'remote');
              }
            }
          } else if (msg.type === 'doc:update') {
            if (payload.senderClientId === ydoc.clientID) return;
            if (payload.update) {
              Y.applyUpdate(ydoc, base64ToUint8(payload.update), 'remote');
            }
          } else if (msg.type === 'doc:awareness') {
            if (payload.clientId === ydoc.clientID) return;
            if (payload.update) {
              applyAwarenessUpdate(awareness, base64ToUint8(payload.update), 'remote');
            }
          } else if (msg.type === 'doc:awareness_removed') {
            if (typeof payload.clientId === 'number' && payload.clientId !== ydoc.clientID) {
              removeAwarenessStates(awareness, [payload.clientId], 'remote');
            }
          } else if (msg.type === 'doc:title_updated' && typeof payload.title === 'string') {
            onRemoteTitleRef.current?.(payload.title);
            if (projectId) {
              void queryClient.invalidateQueries({ queryKey: ['projectDocs', projectId] });
            }
            void queryClient.invalidateQueries({ queryKey: ['doc', docId] });
          } else if (msg.type === 'error' && msg.code === 'FORBIDDEN') {
            readOnlyRef.current = true;
            setReadOnly(true);
            setStatus('readonly');
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (closedByUs) return;
        setStatus('offline');
        const delay = Math.min(
          RECONNECT_MAX_MS,
          RECONNECT_BASE_MS * Math.pow(2, attemptRef.current++)
        );
        reconnectTimerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closedByUs = true;
      ydoc.off('update', handleDocUpdate);
      awareness.off('update', handleAwarenessUpdate);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (syncedResetTimerRef.current) clearTimeout(syncedResetTimerRef.current);
      if (typingClearTimerRef.current) clearTimeout(typingClearTimerRef.current);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: 'doc:leave', docId, clientId: ydoc.clientID }));
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [docId, projectId, ydoc, awareness, queryClient]);

  const emitTitleChange = useCallback(
    (title: string) => {
      if (!docId || readOnlyRef.current) return;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: 'doc:title', docId, title }));
      }
    },
    [docId]
  );

  return {
    ydoc,
    awareness,
    providerShim,
    status,
    readOnly,
    collaborators,
    localUser: {
      name: user?.name || 'Team Member',
      color: userColor,
    },
    emitTitleChange,
  };
}
