import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Database } from '../../db/index';
import { organizationMembers, organizations, plans, users } from '../../db/schema/index';
import { bumpUserCache } from '../../lib/cache';
import { httpError, permissionListFor, type RefreshContext } from './auth-common';
import {
  bestEffortSeedTeamRoles,
  createOrgWithOwnerInTx,
  resolveUniqueOrgSlug,
} from './auth-lifecycle';
import { issueTokenPair } from './auth-tokens';

export interface UserOrganizationSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  role: string;
  planTier: string;
}

/**
 * Lists every active non-deleted organization the authenticated user belongs to.
 */
export async function listUserOrganizations(
  db: Database,
  userId: string
): Promise<UserOrganizationSummary[]> {
  const rows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      logoUrl: organizations.logoUrl,
      role: organizationMembers.role,
      planTier: plans.tier,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .leftJoin(plans, eq(plans.id, organizations.planId))
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.status, 'active'),
        isNull(organizationMembers.deletedAt),
        isNull(organizations.deletedAt)
      )
    )
    .orderBy(asc(organizations.name));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    logoUrl: r.logoUrl ?? null,
    role: r.role,
    planTier: r.planTier ?? 'free',
  }));
}

/**
 * Switches the authenticated user's session into another active organization they belong to,
 * minting a fresh org-pinned token pair and returning the expanded permission matrix.
 */
export async function switchOrganization(
  db: Database,
  userId: string,
  targetOrganizationId: string,
  ctx: RefreshContext = {}
) {
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  if (!user) throw httpError(404, 'User not found');
  if (user.deactivatedAt) {
    throw httpError(403, 'Your account has been deactivated. Please contact support.');
  }

  const [membership] = await db
    .select({
      role: organizationMembers.role,
      status: organizationMembers.status,
      orgId: organizations.id,
      orgName: organizations.name,
      orgSlug: organizations.slug,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.organizationId, targetOrganizationId),
        isNull(organizationMembers.deletedAt),
        isNull(organizations.deletedAt)
      )
    )
    .limit(1);

  if (!membership || membership.status !== 'active') {
    throw httpError(
      403,
      membership?.status === 'deactivated'
        ? 'Your account in this organization has been deactivated.'
        : 'You do not have an active membership in this organization.'
    );
  }

  await db
    .update(organizationMembers)
    .set({ lastActiveAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.organizationId, membership.orgId)
      )
    );

  const tokens = await issueTokenPair(
    db,
    user.id,
    membership.orgId,
    user.isPlatformAdmin ?? false,
    {
      userAgent: ctx.userAgent,
      ip: ctx.ip,
    }
  );

  await bumpUserCache(user.id);

  return {
    ...tokens,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      organizationId: membership.orgId,
      organizationName: membership.orgName,
      organizationSlug: membership.orgSlug,
      role: membership.role,
      avatarUrl: user.avatarUrl ?? null,
      isPlatformAdmin: user.isPlatformAdmin ?? false,
      timezone: user.timezone ?? 'UTC',
      twoFactorEnabled: user.twoFactorEnabled ?? false,
      lastLoginAt: new Date().toISOString(),
      createdAt: user.createdAt,
      permissions: await permissionListFor(db, user.id, membership.orgId),
    },
    organization: {
      id: membership.orgId,
      name: membership.orgName,
      slug: membership.orgSlug,
    },
  };
}

/**
 * Allows an authenticated user to create a new Free-tier organization and
 * immediately switch their session into it as org_owner.
 */
export async function createAdditionalOrganization(
  db: Database,
  userId: string,
  input: { organizationName: string },
  ctx: RefreshContext = {}
) {
  const orgName = input.organizationName.trim();
  if (orgName.length < 2) {
    throw httpError(400, 'Organization name must be at least 2 characters');
  }

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  if (!user) throw httpError(404, 'User not found');
  if (user.deactivatedAt) {
    throw httpError(403, 'Your account has been deactivated. Please contact support.');
  }

  const orgSlug = await resolveUniqueOrgSlug(db, orgName);
  const organization = await db.transaction((tx) =>
    createOrgWithOwnerInTx(tx, { userId: user.id, orgName, orgSlug })
  );

  await bestEffortSeedTeamRoles(db, organization.id);

  const tokens = await issueTokenPair(db, user.id, organization.id, user.isPlatformAdmin ?? false, {
    userAgent: ctx.userAgent,
    ip: ctx.ip,
  });

  await bumpUserCache(user.id);

  return {
    ...tokens,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      organizationId: organization.id,
      organizationName: organization.name,
      organizationSlug: organization.slug,
      role: 'org_owner',
      avatarUrl: user.avatarUrl ?? null,
      isPlatformAdmin: user.isPlatformAdmin ?? false,
      timezone: user.timezone ?? 'UTC',
      twoFactorEnabled: user.twoFactorEnabled ?? false,
      lastLoginAt: new Date().toISOString(),
      createdAt: user.createdAt,
      permissions: await permissionListFor(db, user.id, organization.id),
    },
    organization: {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
    },
  };
}
