import { randomUUID } from 'crypto';
import { eq, and, isNull } from 'drizzle-orm';
import type { Database } from '../../db/index';
import {
  users,
  organizations,
  organizationMembers,
  plans,
  subscriptions,
} from '../../db/schema/index';
import { httpError, permissionListFor, type RefreshContext } from './auth-common';
import { issueTokenPair } from './auth-tokens';
import { logger } from '../../lib/logger';
import {
  signMfaChallengeToken,
  signOnboardingToken,
  verifyOnboardingToken,
} from '../../middleware/auth';

type DbTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export async function createOrgWithOwnerInTx(
  tx: DbTransaction,
  opts: { userId: string; orgName: string; orgSlug: string }
) {
  let [freePlan] = await tx.select().from(plans).where(eq(plans.tier, 'free')).limit(1);
  if (!freePlan) {
    const [createdPlan] = await tx
      .insert(plans)
      .values({
        name: 'Free Plan',
        tier: 'free',
        maxSeats: 5,
        maxWorkspaces: 1,
        maxBoards: 3,
        maxStorageGb: 1,
      })
      .returning();
    freePlan = createdPlan;
  }

  const [organization] = await tx
    .insert(organizations)
    .values({ name: opts.orgName, slug: opts.orgSlug, planId: freePlan?.id })
    .returning();

  await tx.insert(organizationMembers).values({
    organizationId: organization!.id,
    userId: opts.userId,
    role: 'org_owner',
    status: 'active',
  });

  if (freePlan) {
    await tx.insert(subscriptions).values({
      organizationId: organization!.id,
      planId: freePlan.id,
      status: 'active',
      seatCount: 5,
      billingInterval: 'monthly',
    });
  }

  return organization!;
}

export async function bestEffortSeedTeamRoles(db: Database, organizationId: string) {
  try {
    const { seedOrgTeamRoles } = await import('../roles/service');
    await seedOrgTeamRoles(db, organizationId);
  } catch (err) {
    logger.warn(
      {
        err: err instanceof Error ? err.message : String(err),
        organizationId,
      },
      'Team role seeding failed — roles can be created via API'
    );
  }
}

export async function resolveUniqueOrgSlug(db: Database, orgName: string): Promise<string> {
  const base =
    orgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'workspace';
  const [existing] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.slug, base))
    .limit(1);
  if (!existing) return base;
  return `${base}-${randomUUID().slice(0, 6)}`;
}

// ─── signUp ───────────────────────────────────────────────────────────────────
export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  orgName: string;
  orgSlug: string;
}

export async function signUp(db: Database, input: SignUpInput, ctx: RefreshContext = {}) {
  const { name, email, password, orgName, orgSlug } = input;

  // Check duplicate email
  const existingUser = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  if (existingUser.length > 0) {
    throw httpError(409, 'Email already registered');
  }

  // Check duplicate org slug
  const existingOrg = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.slug, orgSlug))
    .limit(1);
  if (existingOrg.length > 0) {
    throw httpError(409, 'Organization slug already taken');
  }

  // Hash password
  const passwordHash = await Bun.password.hash(password, { algorithm: 'bcrypt', cost: 12 });

  // Create user + org + membership + default subscription in a transaction
  const result = await db.transaction(async (tx) => {
    const [newUser] = await tx
      .insert(users)
      .values({ name, email: email.toLowerCase(), passwordHash })
      .returning();

    const newOrg = await createOrgWithOwnerInTx(tx, {
      userId: newUser!.id,
      orgName,
      orgSlug,
    });

    return { user: newUser!, organization: newOrg };
  });

  const tokens = await issueTokenPair(
    db,
    result.user.id,
    result.organization.id,
    result.user.isPlatformAdmin,
    { userAgent: ctx.userAgent, ip: ctx.ip }
  );

  // Best-effort: seed Lead/Developer/Tester team roles. Never fails signup.
  await bestEffortSeedTeamRoles(db, result.organization.id);

  return {
    ...tokens,
    user: {
      id: result.user.id,
      email: result.user.email,
      name: result.user.name,
      organizationId: result.organization.id,
      organizationName: result.organization.name,
      organizationSlug: result.organization.slug,
      role: 'org_owner',
      isPlatformAdmin: result.user.isPlatformAdmin ?? false,
      avatarUrl: result.user.avatarUrl ?? null,
      timezone: result.user.timezone ?? 'UTC',
      twoFactorEnabled: result.user.twoFactorEnabled ?? false,
      createdAt: result.user.createdAt,
      permissions: await permissionListFor(db, result.user.id, result.organization.id),
    },
    organization: { id: result.organization.id, slug: result.organization.slug },
  };
}

// ─── signIn ───────────────────────────────────────────────────────────────────
export interface SignInInput {
  email: string;
  password: string;
}

export async function signIn(db: Database, input: SignInInput, ctx: RefreshContext = {}) {
  const { email, password } = input;

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.email, email.toLowerCase()), isNull(users.deletedAt)))
    .limit(1);

  if (!user || !user.passwordHash) {
    throw httpError(401, 'Invalid email or password');
  }

  if (user.deactivatedAt) {
    throw httpError(403, 'Your account has been deactivated. Please contact support.');
  }

  const passwordValid = await Bun.password.verify(password, user.passwordHash);
  if (!passwordValid) {
    throw httpError(401, 'Invalid email or password');
  }

  if (user.twoFactorEnabled) {
    const mfaToken = await signMfaChallengeToken({ userId: user.id, email: user.email });
    throw httpError(409, 'Two-factor authentication code required', {
      code: 'MFA_REQUIRED',
      mfaToken,
    });
  }

  return finalizePasswordSignIn(db, user, ctx);
}

/**
 * Completes sign-in once primary credentials (and optional TOTP challenge) are verified.
 * Shared by `signIn` and `verifyTwoFactorLogin`.
 */
export async function finalizePasswordSignIn(
  db: Database,
  user: typeof users.$inferSelect,
  ctx: RefreshContext = {}
) {
  // Find active non-deleted org memberships for this user.
  const memberships = await db
    .select({
      organizationId: organizationMembers.organizationId,
      role: organizationMembers.role,
      status: organizationMembers.status,
    })
    .from(organizationMembers)
    .where(and(eq(organizationMembers.userId, user.id), isNull(organizationMembers.deletedAt)));

  const membership = memberships.find((m) => m.status === 'active');

  if (!membership) {
    if (memberships.some((m) => m.status === 'deactivated')) {
      throw httpError(
        403,
        'Your account in this organization has been deactivated. Please contact your organization administrator.'
      );
    }

    if (!user.isPlatformAdmin) {
      const onboardingToken = await signOnboardingToken({
        userId: user.id,
        email: user.email,
        name: user.name,
      });
      throw httpError(409, 'No active organization membership', {
        code: 'NO_ACTIVE_ORGANIZATION',
        onboardingToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
      });
    }
  }

  // Update lastLoginAt on user and lastActiveAt on membership
  await db
    .update(users)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, user.id));

  if (membership) {
    await db
      .update(organizationMembers)
      .set({ lastActiveAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(organizationMembers.userId, user.id),
          eq(organizationMembers.organizationId, membership.organizationId)
        )
      );
  }

  // Platform admins may sign into the super-admin portal without a tenant org;
  // regular users have an active membership enforced above.
  const organizationId = membership?.organizationId ?? '';
  let orgMeta: { name: string; slug: string } | undefined;
  if (organizationId) {
    const [org] = await db
      .select({ name: organizations.name, slug: organizations.slug })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    orgMeta = org;
  }

  const tokens = await issueTokenPair(db, user.id, organizationId, user.isPlatformAdmin, {
    userAgent: ctx.userAgent,
    ip: ctx.ip,
  });

  return {
    ...tokens,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      organizationId,
      organizationName: orgMeta?.name ?? null,
      organizationSlug: orgMeta?.slug ?? null,
      role: membership?.role ?? null,
      avatarUrl: user.avatarUrl ?? null,
      isPlatformAdmin: user.isPlatformAdmin ?? false,
      timezone: user.timezone ?? 'UTC',
      twoFactorEnabled: user.twoFactorEnabled ?? false,
      lastLoginAt: new Date().toISOString(),
      createdAt: user.createdAt,
      permissions: await permissionListFor(db, user.id, organizationId),
    },
  };
}

// ─── createOrganizationForOnboarding ──────────────────────────────────────────
export interface RecoverOrgInput {
  onboardingToken: string;
  organizationName: string;
}

/**
 * Recovery path for authenticated accounts with zero active org memberships:
 * verifies the scoped onboarding JWT, creates a new organization with the user
 * as org_owner, and mints a full org-scoped session token pair.
 */
export async function createOrganizationForOnboarding(
  db: Database,
  input: RecoverOrgInput,
  ctx: RefreshContext = {}
) {
  let onboarding: { userId: string; email: string; name: string };
  try {
    onboarding = await verifyOnboardingToken(input.onboardingToken);
  } catch {
    throw httpError(401, 'Invalid or expired onboarding token. Please sign in again.');
  }

  const orgName = input.organizationName.trim();
  if (orgName.length < 2) {
    throw httpError(400, 'Organization name must be at least 2 characters');
  }

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, onboarding.userId), isNull(users.deletedAt)))
    .limit(1);

  if (!user) {
    throw httpError(401, 'Account not found');
  }
  if (user.deactivatedAt) {
    throw httpError(403, 'Your account has been deactivated. Please contact support.');
  }

  const orgSlug = await resolveUniqueOrgSlug(db, orgName);
  const organization = await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, user.id));
    return createOrgWithOwnerInTx(tx, { userId: user.id, orgName, orgSlug });
  });

  await bestEffortSeedTeamRoles(db, organization.id);

  const tokens = await issueTokenPair(db, user.id, organization.id, user.isPlatformAdmin ?? false, {
    userAgent: ctx.userAgent,
    ip: ctx.ip,
  });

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
    organization: { id: organization.id, slug: organization.slug },
  };
}
