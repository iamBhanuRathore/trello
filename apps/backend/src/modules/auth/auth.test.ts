/**
 * Auth service tests — written BEFORE the implementation (TDD).
 * Run: bun test src/modules/auth/auth.test.ts
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '../../db/schema/index';
import type { Database } from '../../db/index';
import {
  signUp,
  signIn,
  refreshTokens,
  signOut,
  getMe,
  createOrganizationForOnboarding,
  beginTwoFactorSetup,
  confirmTwoFactorSetup,
  verifyTwoFactorLogin,
  disableTwoFactor,
  computeTotpCode,
  totpStepAt,
  listUserOrganizations,
  switchOrganization,
  createAdditionalOrganization,
} from './service';
import { deleteTestOrg, deleteTestUser, deleteTestUserTokens } from '../../test-utils';
import { eq } from 'drizzle-orm';

const TEST_DB_URL =
  process.env['DATABASE_TEST_URL'] ??
  'postgresql://boardly:boardly_test@localhost:5433/boardly_test';

let client: ReturnType<typeof postgres>;
let db: Database;

beforeAll(() => {
  client = postgres(TEST_DB_URL, { max: 1 });
  db = drizzle(client, { schema });
});

afterAll(async () => {
  await cleanAuthOrgs();
  await client.end();
});

// Clean test users between tests via the sanctioned helpers (scoped by this
// suite's slugs/emails — never a bare table-wide delete).
async function cleanAuthOrgs() {
  await deleteTestUserTokens(db, ['alice@test.example', 'alice2@test.example', 'bob@test.example']);
  for (const slug of ['alice-corp', 'alice-corp-2']) {
    const [org] = await db
      .select({ id: schema.organizations.id })
      .from(schema.organizations)
      .where(eq(schema.organizations.slug, slug))
      .limit(1);
    if (org) await deleteTestOrg(db, org.id);
  }
  await deleteTestUser(db, 'alice@test.example');
  await deleteTestUser(db, 'alice2@test.example');
}

beforeEach(cleanAuthOrgs);

const validSignUp = {
  name: 'Alice Test',
  email: 'alice@test.example',
  password: 'SecurePass1',
  orgName: 'Alice Corp',
  orgSlug: 'alice-corp',
};

describe('signUp', () => {
  it('creates user, org, and owner membership — returns token pair', async () => {
    const result = await signUp(db, validSignUp);
    expect(result.accessToken).toBeString();
    expect(result.refreshToken).toBeString();
    expect(result.user.email).toBe('alice@test.example');
    expect(result.user.name).toBe('Alice Test');
    expect(result.organization.slug).toBe('alice-corp');
    // Login payloads carry the effective permission list (same shape as
    // GET /auth/me) so clients hydrate gated UI without a reload round-trip.
    expect(result.user.permissions).toBeArray();
    expect(result.user.permissions).toContain('workspace.create');

    // Verify DB records
    const users = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, 'alice@test.example'));
    expect(users).toHaveLength(1);
    expect(users[0]!.passwordHash).not.toBe('SecurePass1'); // must be hashed

    const orgs = await db
      .select()
      .from(schema.organizations)
      .where(eq(schema.organizations.slug, 'alice-corp'));
    expect(orgs).toHaveLength(1);

    const members = await db
      .select()
      .from(schema.organizationMembers)
      .where(eq(schema.organizationMembers.organizationId, result.organization.id));
    expect(members).toHaveLength(1);
    expect(members[0]!.role).toBe('org_owner');
    expect(members[0]!.status).toBe('active');
  });

  it('returns 409 conflict for duplicate email', async () => {
    await signUp(db, validSignUp);
    await expect(signUp(db, validSignUp)).rejects.toMatchObject({ status: 409 });
  });

  it('returns 409 conflict for duplicate org slug', async () => {
    await signUp(db, validSignUp);
    await expect(signUp(db, { ...validSignUp, email: 'bob@test.example' })).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe('signIn', () => {
  it('returns token pair for valid credentials', async () => {
    await signUp(db, validSignUp);
    const result = await signIn(db, { email: validSignUp.email, password: validSignUp.password });
    expect(result.accessToken).toBeString();
    expect(result.refreshToken).toBeString();
    // Regression: sign-in omitted `permissions`, so every permission-gated
    // control stayed hidden after a fresh UI login until a page reload ran
    // /auth/me. The payload must match the /me shape.
    expect(result.user.permissions).toBeArray();
    expect(result.user.permissions).toContain('workspace.create');
    const me = await getMe(db, result.user.id);
    expect(result.user.permissions).toEqual(me.permissions);
  });

  it('throws 401 for wrong password', async () => {
    await signUp(db, validSignUp);
    await expect(
      signIn(db, { email: validSignUp.email, password: 'WrongPass99' })
    ).rejects.toMatchObject({ status: 401 });
  });

  it('throws 401 for non-existent email', async () => {
    await expect(
      signIn(db, { email: 'nobody@test.example', password: 'SomePass1' })
    ).rejects.toMatchObject({ status: 401 });
  });

  it('throws 409 NO_ACTIVE_ORGANIZATION with onboardingToken when user has 0 active org memberships, and recovers via createOrganizationForOnboarding', async () => {
    const created = await signUp(db, validSignUp);
    await db
      .delete(schema.organizationMembers)
      .where(eq(schema.organizationMembers.userId, created.user.id));

    let caught: any;
    try {
      await signIn(db, { email: validSignUp.email, password: validSignUp.password });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeDefined();
    expect(caught.status).toBe(409);
    expect(caught.details?.code).toBe('NO_ACTIVE_ORGANIZATION');
    expect(caught.details?.onboardingToken).toBeString();

    // Refresh tokens issued prior to losing membership also fail closed and burn family.
    await expect(refreshTokens(db, created.refreshToken)).rejects.toMatchObject({ status: 403 });

    const recovered = await createOrganizationForOnboarding(db, {
      onboardingToken: caught.details.onboardingToken,
      organizationName: 'Recovered Workspace',
    });
    expect(recovered.accessToken).toBeString();
    expect(recovered.refreshToken).toBeString();
    expect(recovered.user.organizationId).toBe(recovered.organization.id);
    expect(recovered.user.role).toBe('org_owner');
    expect(recovered.user.permissions).toContain('workspace.create');

    await deleteTestOrg(db, recovered.organization.id);
  });
});

describe('refreshTokens', () => {
  it('returns new access token for valid refresh token', async () => {
    const { refreshToken } = await signUp(db, validSignUp);
    const result = await refreshTokens(db, refreshToken);
    expect(result.accessToken).toBeString();
    expect(result.refreshToken).toBeString();
  });

  it('throws 401 for revoked refresh token', async () => {
    const { refreshToken, user } = await signUp(db, validSignUp);
    // Revoke it
    await signOut(db, refreshToken, user.id);
    await expect(refreshTokens(db, refreshToken)).rejects.toMatchObject({ status: 401 });
  });

  it('throws 401 for non-existent token', async () => {
    await expect(refreshTokens(db, 'made-up-token-that-doesnt-exist')).rejects.toMatchObject({
      status: 401,
    });
  });
});

describe('signOut', () => {
  it('revokes refresh token so it cannot be used again', async () => {
    const { refreshToken, user } = await signUp(db, validSignUp);
    await signOut(db, refreshToken, user.id);
    await expect(refreshTokens(db, refreshToken)).rejects.toMatchObject({ status: 401 });
  });
});

describe('getMe', () => {
  it('returns user + organization data for authenticated user', async () => {
    const { user, organization } = await signUp(db, validSignUp);
    const result = await getMe(db, user.id);
    expect(result.id).toBe(user.id);
    expect(result.email).toBe('alice@test.example');
    expect(result.organizationId).toBe(organization.id);
    expect(result.role).toBe('org_owner');
  });
});

describe('two-factor authentication lifecycle', () => {
  it('enables TOTP, enforces 409 MFA_REQUIRED on signIn, verifies TOTP & single-use recovery code, and disables cleanly', async () => {
    const { user } = await signUp(db, validSignUp);

    const setup = await beginTwoFactorSetup(db, user.id);
    expect(setup.secret).toBeString();
    expect(setup.otpauthUri).toContain('otpauth://totp/');

    const step1 = totpStepAt(Date.now());
    const enabled = await confirmTwoFactorSetup(db, user.id, computeTotpCode(setup.secret, step1));
    expect(enabled.enabled).toBe(true);
    expect(enabled.recoveryCodes).toHaveLength(8);

    // Sign-in must now challenge with 409 MFA_REQUIRED
    let mfaErr: any;
    try {
      await signIn(db, { email: validSignUp.email, password: validSignUp.password });
    } catch (err) {
      mfaErr = err;
    }
    expect(mfaErr?.status).toBe(409);
    expect(mfaErr?.details?.code).toBe('MFA_REQUIRED');
    expect(mfaErr?.details?.mfaToken).toBeString();

    const backup = enabled.recoveryCodes[0]!;
    const recoveredLogin = await verifyTwoFactorLogin(db, {
      mfaToken: mfaErr.details.mfaToken,
      code: backup,
    });
    expect(recoveredLogin.accessToken).toBeString();
    expect(recoveredLogin.user.twoFactorEnabled).toBe(true);

    // Same backup code cannot be used twice
    await expect(
      verifyTwoFactorLogin(db, {
        mfaToken: mfaErr.details.mfaToken,
        code: backup,
      })
    ).rejects.toMatchObject({ status: 401 });

    await disableTwoFactor(db, user.id, {
      password: validSignUp.password,
      code: enabled.recoveryCodes[1]!,
    });
    const postDisable = await signIn(db, {
      email: validSignUp.email,
      password: validSignUp.password,
    });
    expect(postDisable.user.twoFactorEnabled).toBe(false);
  });
});

describe('multi-organization switching and creation', () => {
  it('lists user orgs, creates a second org, pins getMe per org, and enforces active membership on switch', async () => {
    const first = await signUp(db, validSignUp);
    const second = await createAdditionalOrganization(db, first.user.id, {
      organizationName: 'Second Workspace Corp',
    });

    try {
      expect(second.organization.id).not.toBe(first.organization.id);
      expect(second.user.organizationId).toBe(second.organization.id);
      expect(second.user.organizationName).toBe('Second Workspace Corp');
      expect(second.user.role).toBe('org_owner');

      const orgs = await listUserOrganizations(db, first.user.id);
      expect(orgs.map((o) => o.id)).toContain(first.organization.id);
      expect(orgs.map((o) => o.id)).toContain(second.organization.id);

      const meSecond = await getMe(db, first.user.id, second.organization.id);
      expect(meSecond.organizationId).toBe(second.organization.id);
      expect(meSecond.organizationName).toBe('Second Workspace Corp');

      const switchedBack = await switchOrganization(db, first.user.id, first.organization.id);
      expect(switchedBack.user.organizationId).toBe(first.organization.id);
      expect(switchedBack.user.organizationName).toBe('Alice Corp');

      await expect(
        switchOrganization(db, first.user.id, '00000000-0000-4000-8000-000000000099')
      ).rejects.toMatchObject({ status: 403 });
    } finally {
      await deleteTestOrg(db, second.organization.id);
    }
  });
});
