import { and, eq, isNull } from 'drizzle-orm';
import {
  PROJECT_PERMISSIONS,
  huddleRoomId,
  type HuddleScope,
  type HuddleSignalKind,
} from '@boardly/shared-types';
import type { Database } from '../../db/index';
import { chatChannelMembers, chatChannels, projects, users } from '../../db/schema/index';
import { eventBus } from '../../lib/event-bus';
import { resolveUserPermissions } from '../../lib/permissions-resolver';
import { assertActiveOrgMembership } from '../../middleware/auth';
import { presenceTopic } from '../presence/presenceService';
import { getOfficeLayout } from '../office/service';
import { huddleStore } from './huddle.store';

export interface HuddleSocketMessage {
  action: 'huddle:join' | 'huddle:leave' | 'huddle:media_state' | 'huddle:signal';
  scope?: HuddleScope;
  targetId?: string;
  roomId?: string;
  title?: string;
  isMuted?: boolean;
  isVideoOn?: boolean;
  isScreenSharing?: boolean;
  toUserId?: string;
  kind?: HuddleSignalKind;
  data?: unknown;
}

async function resolveHuddleTarget(
  db: Database,
  scope: HuddleScope,
  targetId: string,
  organizationId: string,
  userId: string
): Promise<{ allowed: boolean; title?: string; error?: string }> {
  if (scope === 'channel') {
    const [channel] = await db
      .select({
        id: chatChannels.id,
        name: chatChannels.name,
        organizationId: chatChannels.organizationId,
      })
      .from(chatChannels)
      .where(eq(chatChannels.id, targetId))
      .limit(1);
    if (!channel || channel.organizationId !== organizationId) {
      return { allowed: false, error: 'Channel not found in this organization' };
    }
    const [member] = await db
      .select({ id: chatChannelMembers.id })
      .from(chatChannelMembers)
      .where(and(eq(chatChannelMembers.channelId, targetId), eq(chatChannelMembers.userId, userId)))
      .limit(1);
    if (!member) {
      return { allowed: false, error: 'Forbidden — not a channel member' };
    }
    return { allowed: true, title: channel.name || 'Channel Huddle' };
  }

  if (scope === 'project') {
    const perms = await resolveUserPermissions(db, userId, organizationId);
    if (!perms.has(PROJECT_PERMISSIONS.READ)) {
      return {
        allowed: false,
        error: `Forbidden — missing permission: ${PROJECT_PERMISSIONS.READ}`,
      };
    }
    const [project] = await db
      .select({ id: projects.id, name: projects.name, organizationId: projects.organizationId })
      .from(projects)
      .where(
        and(
          eq(projects.id, targetId),
          eq(projects.organizationId, organizationId),
          isNull(projects.deletedAt)
        )
      )
      .limit(1);
    if (!project) {
      return { allowed: false, error: 'Project not found in this organization' };
    }
    return { allowed: true, title: `${project.name} Huddle` };
  }

  if (scope === 'office') {
    const prefix = `${organizationId}:`;
    if (!targetId.startsWith(prefix)) {
      return { allowed: false, error: 'Office room does not belong to this organization' };
    }
    const zoneId = targetId.slice(prefix.length);
    if (!zoneId) return { allowed: false, error: 'Missing office zone id' };
    const layout = await getOfficeLayout(db, organizationId);
    const zone = layout.zones.find((z) => z.id === zoneId);
    if (!zone) {
      return { allowed: false, error: 'Office zone not found' };
    }
    return { allowed: true, title: zone.name };
  }

  return { allowed: false, error: 'Invalid huddle scope' };
}

function huddleTopic(roomId: string): string {
  return `huddle:${roomId}`;
}

export async function handleHuddleSocketAction(
  ws: any,
  message: HuddleSocketMessage,
  db: Database
) {
  const userId: string | undefined = ws.data?.userId;
  const organizationId: string | undefined = ws.data?.organizationId;
  if (!userId || !organizationId || !message.action) return;
  const connKey: object = ws.data ?? ws;

  switch (message.action) {
    case 'huddle:join': {
      const scope = message.scope;
      const targetId = message.targetId;
      if ((scope !== 'channel' && scope !== 'project' && scope !== 'office') || !targetId) return;

      const active = await assertActiveOrgMembership(userId, organizationId);
      if (!active) {
        ws.send?.({
          type: 'error',
          code: 'FORBIDDEN',
          message: 'Forbidden — no active membership',
        });
        ws.close?.();
        return;
      }

      const access = await resolveHuddleTarget(db, scope, targetId, organizationId, userId);
      if (!access.allowed) {
        ws.send?.({ type: 'error', code: 'FORBIDDEN', message: access.error || 'Forbidden' });
        return;
      }

      const [userRow] = await db
        .select({ name: users.name, email: users.email, avatarUrl: users.avatarUrl })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      const roomId = huddleRoomId(scope, targetId);
      ws.subscribe?.(huddleTopic(roomId));

      const room = huddleStore.joinRoom({
        scope,
        targetId,
        organizationId,
        title: message.title?.trim() || access.title || 'Huddle',
        participant: {
          userId,
          name: userRow?.name || 'Team Member',
          email: userRow?.email,
          avatarUrl: userRow?.avatarUrl || null,
          isMuted: message.isMuted ?? true,
          isVideoOn: message.isVideoOn ?? false,
          isScreenSharing: false,
          joinedAt: Date.now(),
        },
        socket: connKey,
      });

      ws.send?.({ type: 'huddle:joined', payload: { room, selfUserId: userId } });
      await eventBus.broadcast(huddleTopic(roomId), 'huddle:room_state', { room });
      await eventBus.broadcast(presenceTopic(organizationId), 'huddle:org_activity', {
        room,
      });
      break;
    }

    case 'huddle:leave': {
      const roomId =
        message.roomId ||
        (message.scope && message.targetId ? huddleRoomId(message.scope, message.targetId) : '');
      if (!roomId) return;
      ws.unsubscribe?.(huddleTopic(roomId));
      const res = huddleStore.leaveRoom(roomId, userId, connKey);
      if (res.room && res.organizationId) {
        await eventBus.broadcast(huddleTopic(roomId), 'huddle:room_state', { room: res.room });
        await eventBus.broadcast(presenceTopic(res.organizationId), 'huddle:org_activity', {
          room: res.room,
        });
      }
      break;
    }

    case 'huddle:media_state': {
      const roomId = message.roomId;
      if (!roomId || !huddleStore.hasParticipant(roomId, userId)) return;
      const room = huddleStore.updateMediaState(roomId, userId, {
        isMuted: message.isMuted,
        isVideoOn: message.isVideoOn,
        isScreenSharing: message.isScreenSharing,
      });
      if (room) {
        await eventBus.broadcast(huddleTopic(roomId), 'huddle:room_state', { room });
      }
      break;
    }

    case 'huddle:signal': {
      const { roomId, toUserId, kind, data } = message;
      if (!roomId || !toUserId || (kind !== 'offer' && kind !== 'answer' && kind !== 'ice')) return;
      const room = huddleStore.getRoom(roomId);
      if (
        !room ||
        room.organizationId !== organizationId ||
        !huddleStore.hasParticipant(roomId, userId) ||
        !huddleStore.hasParticipant(roomId, toUserId)
      ) {
        return;
      }
      await eventBus.broadcast(`user:inbox:${toUserId}`, 'huddle:signal', {
        roomId,
        fromUserId: userId,
        kind,
        data,
      });
      break;
    }

    default:
      break;
  }
}

export async function handleHuddleDisconnect(ws: any): Promise<void> {
  const userId: string | undefined = ws.data?.userId;
  if (!userId) return;
  const connKey: object = ws.data ?? ws;
  const departures = huddleStore.leaveAllForSocket(connKey, userId);
  for (const dep of departures) {
    await eventBus.broadcast(huddleTopic(dep.room.roomId), 'huddle:room_state', { room: dep.room });
    await eventBus.broadcast(presenceTopic(dep.organizationId), 'huddle:org_activity', {
      room: dep.room,
    });
  }
}
