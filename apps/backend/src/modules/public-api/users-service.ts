import { and, desc, eq, gte, isNull, or, sql } from 'drizzle-orm';
import type { Database } from '../../db/index';
import { organizationMembers, users } from '../../db/schema/index';
import { httpError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { bumpUserCache } from '../../lib/cache';
import { emitUserEvent } from '../../lib/user-events';
import { checkAndReserveSeatSlot } from '../billing/service';
import { deactivateMember, reactivateMember, updateMemberRole } from '../organizations/org-members';
import { inviteMember } from '../organizations/org-invitations';
import { resolveApiActor } from './service';

/**
 * People sync for the public API and inbound URLs.
 *
 * One write path is shared by both surfaces so an HRIS posting to an inbound URL
 * and a cron job calling `POST /v1/public/users` produce the same member, the
 * same audit trail and the same outbound events.
 *
 * Identity is the email address: a person has exactly one account across
 * organizations. Email is therefore the upsert key and never changes via PATCH.
 */

/** Roles an integration may assign. Privileged roles stay human-only. */
export const SYNC_ROLES = ['member', 'viewer'] as const;
export type SyncRole = (typeof SYNC_ROLES)[number];

const PRIVILEGED_ROLE_MESSAGE =
  'Integrations may only assign the member or viewer role. Change privileged roles in Members.';

export function assertSyncRole(role: string | undefined | null): SyncRole {
  if (role === undefined || role === null || role === '') return 'member';
  if (!(SYNC_ROLES as readonly string[]).includes(role)) {
    throw httpError(422, PRIVILEGED_ROLE_MESSAGE);
  }
  return role as SyncRole;
}

/** Create accepts invited/active; updates additionally accept deactivated. */
export function assertSyncStatus(
  status: string | undefined | null,
  mode: 'create' | 'update'
): 'invited' | 'active' | 'deactivated' | undefined {
  if (status === undefined || status === null || status === '') {
    return mode === 'create' ? 'active' : undefined;
  }
  if (status === 'invited') {
    if (mode === 'update') {
      throw httpError(422, 'status cannot be set back to invited; use active or deactivated');
    }
    return 'invited';
  }
  if (status === 'active' || status === 'deactivated') return status;
  throw httpError(422, 'status must be invited, active or deactivated');
}

export function normalizeSyncEmail(email: string | undefined | null): string {
  const normalized = (email ?? '').toLowerCase().trim();
  if (!normalized || normalized.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw httpError(422, 'email must be a valid email address');
  }
  return normalized;
}

function assertLength(value: unknown, max: number, label: string): void {
  if (value === undefined || value === null) return;
  if (typeof value !== 'string') throw httpError(422, `${label} must be a string`);
  if (value.length > max) throw httpError(422, `${label} must be at most ${max} characters`);
}

export interface SyncUserInput {
  email?: string;
  name?: string;
  role?: string;
  status?: string;
  avatarUrl?: string | null;
  timezone?: string | null;
}

const userColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: organizationMembers.role,
  status: organizationMembers.status,
  avatarUrl: users.avatarUrl,
  timezone: users.timezone,
  lastLoginAt: users.lastLoginAt,
  createdAt: users.createdAt,
  profileUpdatedAt: users.updatedAt,
  membershipUpdatedAt: organizationMembers.updatedAt,
};

type RawUserRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  avatarUrl: string | null;
  timezone: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  profileUpdatedAt: Date;
  membershipUpdatedAt: Date;
};

/**
 * A member changed if either the account profile or the membership changed, so
 * `updatedAt` is the later of the two. Computed in JS: `GREATEST(...)` over the
 * two columns comes back as an untyped string from the driver.
 */
function shapeUser(row: RawUserRow) {
  const { profileUpdatedAt, membershipUpdatedAt, ...rest } = row;
  return {
    ...rest,
    updatedAt: new Date(Math.max(profileUpdatedAt.getTime(), membershipUpdatedAt.getTime())),
  };
}

const membershipConditions = (organizationId: string) => [
  eq(organizationMembers.organizationId, organizationId),
  isNull(organizationMembers.deletedAt),
];

function pageOptions(query: { limit?: string; offset?: string }) {
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
  const offset = Math.max(0, Number(query.offset) || 0);
  return { limit, offset };
}

export async function publicListUsers(
  db: Database,
  organizationId: string,
  query: {
    email?: string;
    role?: string;
    status?: string;
    updatedSince?: string;
    limit?: string;
    offset?: string;
  }
) {
  const { limit, offset } = pageOptions(query);
  const conditions = [...membershipConditions(organizationId), isNull(users.deletedAt)];
  if (query.email) conditions.push(eq(users.email, query.email.toLowerCase().trim()));
  if (query.role) conditions.push(eq(organizationMembers.role, query.role as never));
  if (query.status) conditions.push(eq(organizationMembers.status, query.status as never));
  if (query.updatedSince) {
    const since = new Date(query.updatedSince);
    if (Number.isNaN(since.getTime())) {
      throw httpError(422, 'updatedSince must be a valid date');
    }
    // Equivalent to `GREATEST(profile, membership) >= since`, but expressed on
    // the typed columns so the driver binds a timestamp instead of a raw value.
    conditions.push(or(gte(users.updatedAt, since), gte(organizationMembers.updatedAt, since))!);
  }

  const rows = await db
    .select(userColumns)
    .from(users)
    .innerJoin(organizationMembers, eq(organizationMembers.userId, users.id))
    .where(and(...conditions))
    .orderBy(desc(sql`GREATEST(${users.updatedAt}, ${organizationMembers.updatedAt})`))
    .limit(limit)
    .offset(offset);

  return rows.map((row) => shapeUser(row as RawUserRow));
}

export async function publicGetUser(db: Database, organizationId: string, id: string) {
  const [row] = await db
    .select(userColumns)
    .from(users)
    .innerJoin(organizationMembers, eq(organizationMembers.userId, users.id))
    .where(
      and(
        or(eq(users.id, id), eq(organizationMembers.id, id)),
        ...membershipConditions(organizationId),
        isNull(users.deletedAt)
      )
    )
    .limit(1);
  if (!row) throw httpError(404, 'User not found');
  return shapeUser(row as RawUserRow);
}

function emit(event: string, organizationId: string, userId: string, actorId: string) {
  emitUserEvent(event as never, organizationId, userId, actorId);
}

async function getMembership(db: Database, organizationId: string, userId: string) {
  const [row] = await db
    .select()
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.organizationId, organizationId),
        eq(organizationMembers.userId, userId)
      )
    )
    .limit(1);
  return row ?? null;
}

/**
 * Create-or-update a member by email. Returns `{ created }` so routes can pick
 * 201 vs 200 without a second read.
 */
export async function publicUpsertUser(
  db: Database,
  organizationId: string,
  input: SyncUserInput,
  actorId?: string
): Promise<{ created: boolean; user: Awaited<ReturnType<typeof publicGetUser>> }> {
  const email = normalizeSyncEmail(input.email);
  const role = assertSyncRole(input.role);
  const status = assertSyncStatus(input.status, 'create')!;
  const name = (input.name ?? '').trim();
  if (!name) throw httpError(422, 'name is required');
  assertLength(name, 255, 'name');
  assertLength(input.avatarUrl, 2048, 'avatarUrl');
  assertLength(input.timezone, 100, 'timezone');

  const actor = actorId ?? (await resolveApiActor(db, organizationId));

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const membership = existingUser ? await getMembership(db, organizationId, existingUser.id) : null;

  // Existing active member: a POST is an update, never a duplicate invite.
  if (membership && !membership.deletedAt) {
    if (input.status === 'invited') {
      throw httpError(
        422,
        'This person is already a member; "invited" only applies to new members. Resend the invitation from Members.'
      );
    }
    if (
      (input.role !== undefined || input.status !== undefined) &&
      !(SYNC_ROLES as readonly string[]).includes(membership.role)
    ) {
      throw httpError(422, PRIVILEGED_ROLE_MESSAGE);
    }
    const updated = await applyMemberUpdate(
      db,
      organizationId,
      existingUser!.id,
      membership,
      {
        name,
        role: input.role === undefined ? undefined : role,
        status: input.status === undefined ? undefined : status,
        avatarUrl: input.avatarUrl,
        timezone: input.timezone,
      },
      actor
    );
    return { created: false, user: updated };
  }

  // Invited members go through the invitation flow so the email, token and
  // seat reservation match the UI. Active members are provisioned silently
  // (SCIM-style) and sign in with SSO or a password reset.
  if (status === 'invited') {
    await inviteMember(db, organizationId, email, role, actor, name);
    const [created] = await db
      .update(users)
      .set({
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.email, email))
      .returning({ id: users.id });
    const row = await publicGetUser(db, organizationId, created!.id);
    return { created: true, user: row };
  }

  if (status === 'deactivated') {
    throw httpError(422, 'A new member cannot be created as deactivated');
  }

  const seatCheck = await checkAndReserveSeatSlot(organizationId, role);
  if (!seatCheck.allowed) {
    throw httpError(
      402,
      seatCheck.message ||
        (seatCheck.requiresGuestOverage
          ? 'Guest limit reached on your plan.'
          : 'Seat limit reached. Adding a member requires seat expansion.')
    );
  }

  const createdId = await db.transaction(async (tx) => {
    let userId = existingUser?.id;
    if (!userId) {
      const [inserted] = await tx
        .insert(users)
        .values({ email, name, passwordHash: null })
        .onConflictDoNothing()
        .returning({ id: users.id });
      userId =
        inserted?.id ??
        (await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1))[0]
          ?.id;
      if (!userId) throw httpError(500, 'Failed to provision user profile');
    }

    await tx
      .update(users)
      .set({
        name,
        deletedAt: null,
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    if (membership) {
      await tx
        .update(organizationMembers)
        .set({
          role,
          status,
          deletedAt: null,
          deactivationReason: null,
          deactivatedBy: null,
          updatedAt: new Date(),
        })
        .where(eq(organizationMembers.id, membership.id));
    } else {
      await tx.insert(organizationMembers).values({
        organizationId,
        userId,
        role,
        status,
        invitedBy: actor ?? null,
      });
    }
    return userId;
  });

  await bumpUserCache(createdId).catch((err: unknown) =>
    logger.warn({ err }, 'Failed to bump user cache after sync')
  );
  emit('user.created', organizationId, createdId, actor);

  return { created: true, user: await publicGetUser(db, organizationId, createdId) };
}

/** PATCH semantics: only supplied fields change; email is immutable. */
export async function publicUpdateUser(
  db: Database,
  organizationId: string,
  id: string,
  input: SyncUserInput,
  actorId?: string
) {
  const current = await publicGetUser(db, organizationId, id);
  if (
    input.email !== undefined &&
    input.email.toLowerCase().trim() !== current.email.toLowerCase()
  ) {
    throw httpError(422, 'email is immutable; match the person by email when creating them');
  }
  const membership = await getMembership(db, organizationId, current.id);
  if (!membership || membership.deletedAt) throw httpError(404, 'User not found');

  const name = input.name?.trim();
  if (input.name !== undefined) {
    if (!name) throw httpError(422, 'name cannot be empty');
    assertLength(name, 255, 'name');
  }
  assertLength(input.avatarUrl, 2048, 'avatarUrl');
  assertLength(input.timezone, 100, 'timezone');

  const role = input.role === undefined ? undefined : assertSyncRole(input.role);
  const status = assertSyncStatus(input.status, 'update');

  if (
    (role !== undefined || status !== undefined) &&
    !(SYNC_ROLES as readonly string[]).includes(current.role)
  ) {
    throw httpError(422, PRIVILEGED_ROLE_MESSAGE);
  }

  const actor = actorId ?? (await resolveApiActor(db, organizationId));
  return applyMemberUpdate(
    db,
    organizationId,
    current.id,
    membership,
    { name, role, status, avatarUrl: input.avatarUrl, timezone: input.timezone },
    actor
  );
}

async function applyMemberUpdate(
  db: Database,
  organizationId: string,
  userId: string,
  membership: typeof organizationMembers.$inferSelect,
  input: SyncUserInput,
  actorId: string
) {
  const profile: Record<string, unknown> = {};
  if (input.name !== undefined) profile.name = input.name;
  if (input.avatarUrl !== undefined) profile.avatarUrl = input.avatarUrl;
  if (input.timezone !== undefined) profile.timezone = input.timezone;

  const roleChanged = input.role !== undefined && input.role !== membership.role;
  const statusChanged = input.status !== undefined && input.status !== membership.status;

  if (Object.keys(profile).length > 0) {
    await db
      .update(users)
      .set({ ...profile, updatedAt: new Date() })
      .where(eq(users.id, userId));
    await bumpUserCache(userId).catch((err: unknown) =>
      logger.warn({ err }, 'Failed to bump user cache after sync update')
    );
  }

  if (roleChanged) {
    await updateMemberRole(db, organizationId, membership.id, input.role!, actorId);
  }

  if (statusChanged) {
    if (input.status === 'deactivated') {
      await deactivateMember(
        db,
        organizationId,
        membership.id,
        actorId,
        'Deactivated by user sync'
      );
    } else if (input.status === 'active') {
      await reactivateMember(db, organizationId, membership.id, actorId);
    }
  }

  if (Object.keys(profile).length > 0 && !roleChanged && !statusChanged) {
    emit('user.updated', organizationId, userId, actorId);
  }

  return publicGetUser(db, organizationId, userId);
}
