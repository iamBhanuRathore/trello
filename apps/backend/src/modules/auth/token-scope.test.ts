/**
 * Pure unit tests for P0-5 step 2 fail-closed organizationId & onboarding token scoping.
 * Requires no PostgreSQL connection.
 */
import { describe, it, expect } from 'bun:test';
import {
  signAccessToken,
  verifyAccessToken,
  signOnboardingToken,
  verifyOnboardingToken,
  requirePermission,
} from '../../middleware/auth';
import { issueTokenPair } from './auth-tokens';

describe('JWT tenant organizationId fail-closed invariants (P0-5 step 2)', () => {
  it('verifyAccessToken rejects non-admin tokens missing organizationId', async () => {
    const emptyOrgToken = await signAccessToken({
      userId: 'user-1',
      organizationId: '',
      isPlatformAdmin: false,
    });
    await expect(verifyAccessToken(emptyOrgToken)).rejects.toThrow(
      'Invalid token payload: organizationId'
    );

    const blankOrgToken = await signAccessToken({
      userId: 'user-1',
      organizationId: '   ',
      isPlatformAdmin: false,
    });
    await expect(verifyAccessToken(blankOrgToken)).rejects.toThrow(
      'Invalid token payload: organizationId'
    );
  });

  it('verifyAccessToken allows empty organizationId only for platform admins', async () => {
    const adminToken = await signAccessToken({
      userId: 'admin-1',
      organizationId: '',
      isPlatformAdmin: true,
    });
    const ctx = await verifyAccessToken(adminToken);
    expect(ctx.userId).toBe('admin-1');
    expect(ctx.organizationId).toBe('');
    expect(ctx.isPlatformAdmin).toBe(true);
  });

  it('verifyAccessToken succeeds for regular users with a non-empty organizationId', async () => {
    const token = await signAccessToken({
      userId: 'user-1',
      organizationId: 'org-1',
      isPlatformAdmin: false,
    });
    const ctx = await verifyAccessToken(token);
    expect(ctx.organizationId).toBe('org-1');
    expect(ctx.isPlatformAdmin).toBe(false);
  });

  it('issueTokenPair rejects empty organizationId for non-admin users', async () => {
    await expect(issueTokenPair({} as never, 'user-1', '', false)).rejects.toMatchObject({
      status: 400,
    });
    await expect(issueTokenPair({} as never, 'user-1', '   ', false)).rejects.toMatchObject({
      status: 400,
    });
  });

  it('requirePermission immediately 403s non-admin context with empty organizationId', async () => {
    const set: { status?: number | string } = {};
    const res = await requirePermission('org.read')({
      user: { userId: 'user-1', organizationId: '', isPlatformAdmin: false },
      set,
    });
    expect(set.status).toBe(403);
    expect(res).toMatchObject({
      error: expect.stringContaining('Forbidden'),
      details: { code: 'PERMISSION_DENIED', permission: 'org.read' },
    });
  });

  it('onboarding tokens validate under verifyOnboardingToken and are rejected by verifyAccessToken', async () => {
    const onboardingToken = await signOnboardingToken({
      userId: 'user-orphan',
      email: 'orphan@example.com',
      name: 'Orphan User',
    });

    const verified = await verifyOnboardingToken(onboardingToken);
    expect(verified).toEqual({
      userId: 'user-orphan',
      email: 'orphan@example.com',
      name: 'Orphan User',
    });

    // Audience mismatch prevents using onboarding tokens on tenant API routes.
    await expect(verifyAccessToken(onboardingToken)).rejects.toThrow();

    // Access tokens cannot be swapped in as onboarding tokens either.
    const apiToken = await signAccessToken({
      userId: 'user-1',
      organizationId: 'org-1',
      isPlatformAdmin: false,
    });
    await expect(verifyOnboardingToken(apiToken)).rejects.toThrow();
  });
});
