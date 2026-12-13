import { and, eq, inArray, isNull } from 'drizzle-orm';
import {
  DEFAULT_OFFICE_DESKS,
  DEFAULT_OFFICE_ZONES,
  OFFICE_CANVAS_HEIGHT,
  OFFICE_CANVAS_WIDTH,
  type OfficeDesk,
  type OfficeLayoutData,
  type OfficeZone,
} from '@boardly/shared-types';
import { z } from 'zod';
import type { Database } from '../../db/index';
import { officeLayouts, organizationMembers } from '../../db/schema/index';
import { eventBus } from '../../lib/event-bus';
import { httpError } from '../../lib/errors';

export function officeTopic(organizationId: string): string {
  return `office:${organizationId}`;
}

const zoneSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  kind: z.enum(['desk_pod', 'meeting_room', 'focus_lounge', 'standup_stage']),
  x: z
    .number()
    .min(0)
    .max(OFFICE_CANVAS_WIDTH - 40),
  y: z
    .number()
    .min(0)
    .max(OFFICE_CANVAS_HEIGHT - 40),
  width: z.number().min(40).max(OFFICE_CANVAS_WIDTH),
  height: z.number().min(40).max(OFFICE_CANVAS_HEIGHT),
  capacity: z.number().int().min(1).max(100),
  color: z.string().min(4).max(32),
  huddleEnabled: z.boolean(),
});

const deskSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(32),
  zoneId: z.string().min(1).max(64),
  x: z
    .number()
    .min(20)
    .max(OFFICE_CANVAS_WIDTH - 20),
  y: z
    .number()
    .min(20)
    .max(OFFICE_CANVAS_HEIGHT - 20),
  assignedUserId: z.string().uuid().nullable().optional(),
});

const saveLayoutSchema = z.object({
  zones: z.array(zoneSchema).min(1).max(20),
  desks: z.array(deskSchema).min(1).max(60),
});

export async function getOfficeLayout(
  db: Database,
  organizationId: string
): Promise<OfficeLayoutData> {
  const [row] = await db
    .select()
    .from(officeLayouts)
    .where(eq(officeLayouts.organizationId, organizationId))
    .limit(1);

  if (!row) {
    return {
      organizationId,
      zones: DEFAULT_OFFICE_ZONES,
      desks: DEFAULT_OFFICE_DESKS,
      isCustom: false,
      updatedAt: null,
    };
  }

  return {
    organizationId,
    zones: row.zones,
    desks: row.desks,
    isCustom: true,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function saveOfficeLayout(
  db: Database,
  organizationId: string,
  actorUserId: string,
  input: { zones: OfficeZone[]; desks: OfficeDesk[] }
): Promise<OfficeLayoutData> {
  const parsed = saveLayoutSchema.safeParse(input);
  if (!parsed.success) {
    throw httpError(400, parsed.error.issues[0]?.message || 'Invalid office layout payload');
  }

  const zoneIds = new Set(parsed.data.zones.map((z) => z.id));
  for (const desk of parsed.data.desks) {
    if (!zoneIds.has(desk.zoneId)) {
      throw httpError(400, `Desk "${desk.label}" references unknown zone "${desk.zoneId}"`);
    }
  }

  const assignedUserIds = Array.from(
    new Set(
      parsed.data.desks
        .map((d) => d.assignedUserId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    )
  );

  if (assignedUserIds.length > 0) {
    const activeMembers = await db
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          inArray(organizationMembers.userId, assignedUserIds),
          eq(organizationMembers.status, 'active'),
          isNull(organizationMembers.deletedAt)
        )
      );
    const activeSet = new Set(activeMembers.map((m) => m.userId));
    for (const uid of assignedUserIds) {
      if (!activeSet.has(uid)) {
        throw httpError(400, 'Cannot assign a desk to a user outside active organization members');
      }
    }
  }

  const normalizedDesks: OfficeDesk[] = parsed.data.desks.map((d) => ({
    ...d,
    assignedUserId: d.assignedUserId ?? null,
  }));

  const now = new Date();
  await db
    .insert(officeLayouts)
    .values({
      organizationId,
      zones: parsed.data.zones,
      desks: normalizedDesks,
      updatedBy: actorUserId,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: officeLayouts.organizationId,
      set: {
        zones: parsed.data.zones,
        desks: normalizedDesks,
        updatedBy: actorUserId,
        updatedAt: now,
      },
    });

  const layout: OfficeLayoutData = {
    organizationId,
    zones: parsed.data.zones,
    desks: normalizedDesks,
    isCustom: true,
    updatedAt: now.toISOString(),
  };

  await eventBus.broadcast(officeTopic(organizationId), 'office:layout_updated', { layout });
  return layout;
}

export async function resetOfficeLayout(
  db: Database,
  organizationId: string
): Promise<OfficeLayoutData> {
  await db.delete(officeLayouts).where(eq(officeLayouts.organizationId, organizationId));
  const layout: OfficeLayoutData = {
    organizationId,
    zones: DEFAULT_OFFICE_ZONES,
    desks: DEFAULT_OFFICE_DESKS,
    isCustom: false,
    updatedAt: null,
  };
  await eventBus.broadcast(officeTopic(organizationId), 'office:layout_updated', { layout });
  return layout;
}
