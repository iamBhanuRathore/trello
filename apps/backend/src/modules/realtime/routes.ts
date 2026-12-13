import { Elysia } from 'elysia';
import { eq } from 'drizzle-orm';
import { verifyAccessToken, assertActiveOrgMembership } from '../../middleware/auth';
import { eventBus } from '../../lib/event-bus';
import { presenceStore, initializeRedisPubSub, onRedisBroadcast, INSTANCE_ID } from '../../redis';
import type { PresenceUser } from '../../redis';
import { db } from '../../db/index';
import { boards } from '../../db/schema/index';
import { handleChatSocketAction, type ChatSocketMessage } from '../chat/chat.gateway';
import {
  handlePresenceSocketAction,
  handlePresenceDisconnect,
  type PresenceSocketMessage,
} from '../presence/presence.gateway';
import {
  handleDocSocketAction,
  handleDocDisconnect,
  type DocSocketMessage,
  type DocSubscriptionState,
} from '../docs/docs.gateway';
import {
  handleHuddleSocketAction,
  handleHuddleDisconnect,
  type HuddleSocketMessage,
} from '../huddles/huddles.gateway';
import {
  handleOfficeSocketAction,
  handleOfficeDisconnect,
  type OfficeSocketMessage,
} from '../office/office.gateway';
import { recordUserHeartbeat, presenceTopic } from '../presence/presenceService';

/** Framework-untyped WS connection bag — documented here instead of `any`. */
export interface RealtimeWsData {
  query?: { token?: string };
  userId?: string;
  organizationId?: string;
  authReady?: Promise<void>;
  subscribedBoards?: Set<string>;
  subscribedDocs?: Map<string, DocSubscriptionState>;
}

/** Inbound WS protocol: chat, presence, and collaborative doc gateway messages plus board actions. */
export interface SocketInboundMessage {
  action?: string;
  channelId?: string;
  boardId?: string;
  docId?: string;
  roomId?: string;
  scope?: 'channel' | 'project' | 'office';
  targetId?: string;
  toUserId?: string;
  kind?: 'offer' | 'answer' | 'ice';
  data?: unknown;
  isMuted?: boolean;
  isVideoOn?: boolean;
  isScreenSharing?: boolean;
  x?: number;
  y?: number;
  deskId?: string | null;
  customNote?: string;
  message?: string;
  cardId?: string;
  update?: string;
  stateVector?: string;
  title?: string;
  clientId?: number;
  isTyping?: boolean;
  status?: PresenceSocketMessage['status'];
  customStatusText?: string;
  expiresInMinutes?: number;
  user?: { name?: string; email?: string; avatarUrl?: string | null };
}

export type { PresenceUser };

/**
 * Confirms a board belongs to the socket owner's organization.
 * Every board-scoped WS action must pass this before subscribing or mutating.
 */
async function assertBoardAccess(boardId: string, organizationId?: string): Promise<boolean> {
  if (!organizationId) return false;
  const [row] = await db
    .select({ organizationId: boards.organizationId })
    .from(boards)
    .where(eq(boards.id, boardId))
    .limit(1);
  return row?.organizationId === organizationId;
}

export const realtimeRoutes = new Elysia({ prefix: '/realtime' }).ws('/ws', {
  async open(ws) {
    // Validate token. Resolve `authReady` in `finally` so any early inbound
    // message arriving right after HTTP 101 Upgrade waits until auth completes
    // instead of racing ahead of `wsData.userId` assignment.
    const wsData = ws.data as RealtimeWsData;
    let resolveAuth!: () => void;
    wsData.authReady = new Promise<void>((r) => {
      resolveAuth = r;
    });

    try {
      const token = wsData.query?.token;
      if (!token) {
        ws.send({ type: 'error', message: 'Missing token' });
        ws.close();
        return;
      }

      const payload = await verifyAccessToken(token);
      const organizationId = (payload as { organizationId?: string }).organizationId;
      // Same membership bar as HTTP: removed/deactivated holders can't open sockets.
      if (organizationId && !payload.isPlatformAdmin) {
        const active = await assertActiveOrgMembership(payload.userId, organizationId);
        if (!active) {
          ws.send({ type: 'error', message: 'Forbidden — no active membership' });
          ws.close();
          return;
        }
      }
      wsData.userId = payload.userId;
      wsData.organizationId = organizationId;
      wsData.subscribedBoards = new Set<string>();
      wsData.subscribedDocs = new Map<string, DocSubscriptionState>();

      // Personal inbox is keyed by the token's own userId — a socket can never
      // name another user's inbox.
      ws.subscribe(`user:inbox:${payload.userId}`);

      // Presence feed is organization-scoped. The legacy global `org:presence`
      // topic is no longer published to; it is still accepted as a subscribe
      // target for one release and mapped to the connection's OWN org topic, so
      // a stale subscriber can never be served another tenant's presence.
      // (No dual-publish window is needed: the client never names this topic —
      // it is subscribed server-side here — so cached bundles are unaffected.)
      if (organizationId) {
        ws.subscribe(presenceTopic(organizationId));
      }

      // Record online presence
      await recordUserHeartbeat(payload.userId);
    } catch {
      ws.send({ type: 'error', message: 'Invalid token' });
      ws.close();
      return;
    } finally {
      resolveAuth();
    }
  },
  async message(ws, message: SocketInboundMessage) {
    if (!message || typeof message !== 'object') return;

    const wsData = ws.data as RealtimeWsData;
    if (wsData.authReady) {
      await wsData.authReady;
    }
    const userId = wsData.userId;
    const subscribedBoards = wsData.subscribedBoards;

    // 1. Route Chat Gateway actions (chat:join, chat:leave, chat:typing, chat:read)
    if (typeof message.action === 'string' && message.action.startsWith('chat:')) {
      await handleChatSocketAction(ws, message as ChatSocketMessage, db);
      return;
    }

    // 2. Route Presence Gateway actions (presence:heartbeat, presence:status_override)
    if (typeof message.action === 'string' && message.action.startsWith('presence:')) {
      await handlePresenceSocketAction(ws, message as PresenceSocketMessage, db);
      return;
    }

    // 2a. Route Collaborative Docs Gateway actions (doc:join, doc:leave, doc:sync_update, doc:awareness, doc:title)
    if (typeof message.action === 'string' && message.action.startsWith('doc:')) {
      await handleDocSocketAction(ws, message as DocSocketMessage, db);
      return;
    }

    // 2b. Route WebRTC Huddles Gateway actions (huddle:join, huddle:leave, huddle:media_state, huddle:signal)
    if (typeof message.action === 'string' && message.action.startsWith('huddle:')) {
      await handleHuddleSocketAction(ws, message as HuddleSocketMessage, db);
      return;
    }

    // 2c. Route Virtual Office Gateway actions (office:join, office:move, office:sit, office:status, office:wave, office:leave)
    if (typeof message.action === 'string' && message.action.startsWith('office:')) {
      await handleOfficeSocketAction(ws, message as OfficeSocketMessage, db);
      return;
    }

    if (!userId) return;

    // 2b. Legacy global presence topic: still accepted for one release, but
    // remapped to the connection's OWN org topic. Serving the global topic here
    // is exactly the cross-tenant leak this change closes.
    if (
      message.action === 'subscribe' &&
      !message.boardId &&
      (message as { topic?: string }).topic === 'org:presence'
    ) {
      const orgId = wsData.organizationId;
      if (!orgId) {
        ws.send({ type: 'error', message: 'Forbidden — no organization on this connection' });
        return;
      }
      const scoped = presenceTopic(orgId);
      ws.subscribe(scoped);
      ws.send({ type: 'subscribed', topic: 'org:presence', scopedTopic: scoped });
      return;
    }

    // 3. Board Real-time: Subscribe & Register Presence
    if (message.action === 'subscribe' && message.boardId) {
      const boardId = message.boardId;

      // Re-check membership at subscribe time so removal/deactivation closes the
      // board feed rather than waiting for token expiry.
      if (
        wsData.organizationId &&
        !(await assertActiveOrgMembership(userId, wsData.organizationId))
      ) {
        ws.send({ type: 'error', message: 'Forbidden — no active membership' });
        ws.close();
        return;
      }

      if (!(await assertBoardAccess(boardId, wsData.organizationId))) {
        ws.send({ type: 'error', message: 'Forbidden — board not in your organization' });
        return;
      }
      const topic = `board:${boardId}`;
      ws.subscribe(topic);
      subscribedBoards?.add(boardId);

      const userPresence: PresenceUser = {
        id: userId,
        name: message.user?.name || 'Team Member',
        email: message.user?.email || '',
        avatarUrl: message.user?.avatarUrl || null,
        lastActiveAt: Date.now(),
      };

      await presenceStore.setUser(boardId, userId, userPresence);

      ws.send({ type: 'subscribed', topic });

      // Broadcast updated presence list to all board subscribers
      const activeUsers = await presenceStore.getUsers(boardId);
      await eventBus.broadcast(topic, 'presence:update', {
        boardId,
        users: activeUsers,
      });
    }

    // 4. Board Real-time: Active Card Focus / Viewing
    else if (message.action === 'card_focus' && message.boardId) {
      const boardId = message.boardId;
      if (!(await assertBoardAccess(boardId, wsData.organizationId))) return;
      const topic = `board:${boardId}`;

      const updated = await presenceStore.updateUser(boardId, userId, {
        activeCardId: message.cardId || null,
      });

      if (updated) {
        await eventBus.broadcast(topic, 'presence:card_focus', {
          boardId,
          userId,
          cardId: message.cardId,
        });
      }
    }

    // 5. Board Real-time: Card Comment Typing Indicators
    else if (message.action === 'typing' && message.boardId) {
      const boardId = message.boardId;
      if (!(await assertBoardAccess(boardId, wsData.organizationId))) return;
      const topic = `board:${boardId}`;

      const updated = await presenceStore.updateUser(boardId, userId, {
        isTypingCardId: message.isTyping ? message.cardId : null,
      });

      if (updated) {
        await eventBus.broadcast(topic, 'presence:typing', {
          boardId,
          userId,
          userName: updated.name,
          cardId: message.cardId,
          isTyping: !!message.isTyping,
        });
      }
    }

    // 6. Board Real-time: Heartbeat Keep-Alive
    else if (message.action === 'heartbeat' && message.boardId) {
      const boardId = message.boardId;
      if (!(await assertBoardAccess(boardId, wsData.organizationId))) return;
      await presenceStore.refreshUser(boardId, userId);
      await recordUserHeartbeat(userId);
      ws.send({ type: 'heartbeat:ack', boardId, timestamp: Date.now() });
    }
  },
  async close(ws) {
    const wsData = ws.data as RealtimeWsData | undefined;
    const userId = wsData?.userId;
    const subscribedBoards = wsData?.subscribedBoards;

    if (userId) {
      await handlePresenceDisconnect(userId);
      await handleDocDisconnect(ws, db);
      await handleHuddleDisconnect(ws);
      await handleOfficeDisconnect(ws);

      if (subscribedBoards) {
        for (const boardId of subscribedBoards) {
          await presenceStore.removeUser(boardId, userId);
          const activeUsers = await presenceStore.getUsers(boardId);
          await eventBus.broadcast(`board:${boardId}`, 'presence:update', {
            boardId,
            users: activeUsers,
          });
        }
      }
    }
  },
});

/**
 * True when a Redis broadcast originated from this instance.
 *
 * Redis delivers a published message back to the publisher's own subscriber, so
 * an event that failed the 1.5s publish race (falling back to a local emit) and
 * *then* landed late in Redis reaches this instance's sockets twice unless we
 * drop our own messages.
 */
export function isOwnBroadcast(instanceId: string): boolean {
  return instanceId === INSTANCE_ID;
}

export function setupRealtimeEventBus(
  server: {
    publish: (topic: string, message: string) => unknown;
  } | null
) {
  // 1. Hook up Redis Pub/Sub receiver to local server publish.
  initializeRedisPubSub().catch(() => {});
  onRedisBroadcast(({ topic, event, payload, instanceId }) => {
    if (isOwnBroadcast(instanceId)) return;
    if (server) {
      server.publish(topic, JSON.stringify({ type: event, payload }));
    }
  });

  // 2. In-Memory fallback listener when Redis is inactive or broadcasting locally
  eventBus.on('broadcast', ({ topic, event, payload }) => {
    if (server) {
      server.publish(topic, JSON.stringify({ type: event, payload }));
    }
  });

  // 3. Start background presence sweeper with automatic eviction broadcast
  presenceStore.startSweeper(15000, async (boardId, remainingUsers) => {
    await eventBus.broadcast(`board:${boardId}`, 'presence:update', {
      boardId,
      users: remainingUsers,
    });
  });
}
