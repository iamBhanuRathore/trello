import { eq } from 'drizzle-orm';
import {
  clampOfficePoint,
  resolveZoneForPoint,
  type OfficeWorkStatus,
} from '@boardly/shared-types';
import type { Database } from '../../db/index';
import { users } from '../../db/schema/index';
import { eventBus } from '../../lib/event-bus';
import { assertActiveOrgMembership } from '../../middleware/auth';
import { officeStore } from './office.store';
import { getOfficeLayout, officeTopic } from './service';

export interface OfficeSocketMessage {
  action:
    'office:join' | 'office:move' | 'office:sit' | 'office:status' | 'office:wave' | 'office:leave';
  x?: number;
  y?: number;
  deskId?: string | null;
  status?: OfficeWorkStatus;
  customNote?: string;
  toUserId?: string;
  message?: string;
}

const VALID_STATUSES = new Set<OfficeWorkStatus>([
  'available',
  'deep_focus',
  'in_meeting',
  'coffee_break',
]);

export async function handleOfficeSocketAction(
  ws: any,
  message: OfficeSocketMessage,
  db: Database
): Promise<void> {
  const userId: string | undefined = ws.data?.userId;
  const organizationId: string | undefined = ws.data?.organizationId;
  if (!userId || !organizationId || !message.action) return;
  const connKey: object = ws.data ?? ws;

  switch (message.action) {
    case 'office:join': {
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

      const [userRow] = await db
        .select({ name: users.name, email: users.email, avatarUrl: users.avatarUrl })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      const layout = await getOfficeLayout(db, organizationId);
      const existing = officeStore.getOccupant(organizationId, userId);

      // Prefer user's permanent desk assignment if unoccupied, otherwise place in lounge/hub
      const assignedDesk = layout.desks.find((d) => d.assignedUserId === userId) ?? null;
      const occupantAtAssigned = assignedDesk
        ? officeStore
            .listOccupants(organizationId)
            .find((o) => o.userId !== userId && o.deskId === assignedDesk.id)
        : undefined;

      const startDeskId =
        existing?.deskId ?? (assignedDesk && !occupantAtAssigned ? assignedDesk.id : null);
      const startX = existing?.x ?? (startDeskId && assignedDesk ? assignedDesk.x : 790);
      const startY = existing?.y ?? (startDeskId && assignedDesk ? assignedDesk.y : 430);
      const zone = resolveZoneForPoint(layout.zones, startX, startY);

      ws.subscribe?.(officeTopic(organizationId));

      const occupants = officeStore.joinOffice(
        organizationId,
        {
          userId,
          name: userRow?.name || 'Team Member',
          email: userRow?.email,
          avatarUrl: userRow?.avatarUrl || null,
          x: startX,
          y: startY,
          deskId: startDeskId,
          zoneId: zone?.id ?? null,
          status: existing?.status ?? 'available',
          customNote: existing?.customNote ?? '',
          updatedAt: Date.now(),
        },
        connKey
      );

      ws.send?.({
        type: 'office:joined',
        payload: { organizationId, layout, occupants, selfUserId: userId },
      });
      await eventBus.broadcast(officeTopic(organizationId), 'office:state', {
        organizationId,
        occupants,
      });
      break;
    }

    case 'office:move': {
      if (typeof message.x !== 'number' || typeof message.y !== 'number') return;
      if (!officeStore.hasOccupant(organizationId, userId)) return;
      const layout = await getOfficeLayout(db, organizationId);
      const clamped = clampOfficePoint(message.x, message.y);
      const zone = resolveZoneForPoint(layout.zones, clamped.x, clamped.y);
      const res = officeStore.moveOccupant(organizationId, userId, {
        x: clamped.x,
        y: clamped.y,
        deskId: null,
        zoneId: zone?.id ?? null,
      });
      if (res.ok) {
        await eventBus.broadcast(officeTopic(organizationId), 'office:state', {
          organizationId,
          occupants: res.occupants,
        });
      }
      break;
    }

    case 'office:sit': {
      const deskId = message.deskId;
      if (!deskId || !officeStore.hasOccupant(organizationId, userId)) return;
      const layout = await getOfficeLayout(db, organizationId);
      const desk = layout.desks.find((d) => d.id === deskId);
      if (!desk) return;
      const zone = resolveZoneForPoint(layout.zones, desk.x, desk.y);
      const res = officeStore.moveOccupant(organizationId, userId, {
        x: desk.x,
        y: desk.y,
        deskId: desk.id,
        zoneId: zone?.id ?? desk.zoneId,
      });
      if (!res.ok) {
        ws.send?.({ type: 'office:error', payload: { message: res.reason || 'Desk unavailable' } });
        return;
      }
      await eventBus.broadcast(officeTopic(organizationId), 'office:state', {
        organizationId,
        occupants: res.occupants,
      });
      break;
    }

    case 'office:status': {
      if (!message.status || !VALID_STATUSES.has(message.status)) return;
      if (!officeStore.hasOccupant(organizationId, userId)) return;
      const occupants = officeStore.updateStatus(
        organizationId,
        userId,
        message.status,
        message.customNote
      );
      await eventBus.broadcast(officeTopic(organizationId), 'office:state', {
        organizationId,
        occupants,
      });
      break;
    }

    case 'office:wave': {
      const toUserId = message.toUserId;
      if (!toUserId || toUserId === userId) return;
      const sender = officeStore.getOccupant(organizationId, userId);
      if (!sender || !officeStore.hasOccupant(organizationId, toUserId)) return;
      await eventBus.broadcast(`user:inbox:${toUserId}`, 'office:wave', {
        fromUserId: userId,
        fromName: sender.name,
        toUserId,
        message: typeof message.message === 'string' ? message.message.slice(0, 120) : undefined,
        timestamp: Date.now(),
      });
      break;
    }

    case 'office:leave': {
      ws.unsubscribe?.(officeTopic(organizationId));
      const occupants = officeStore.leaveOffice(organizationId, userId, connKey);
      await eventBus.broadcast(officeTopic(organizationId), 'office:state', {
        organizationId,
        occupants,
      });
      break;
    }

    default:
      break;
  }
}

export async function handleOfficeDisconnect(ws: any): Promise<void> {
  const userId: string | undefined = ws.data?.userId;
  if (!userId) return;
  const connKey: object = ws.data ?? ws;
  const departures = officeStore.leaveAllForSocket(connKey, userId);
  for (const dep of departures) {
    await eventBus.broadcast(officeTopic(dep.organizationId), 'office:state', {
      organizationId: dep.organizationId,
      occupants: dep.occupants,
    });
  }
}
