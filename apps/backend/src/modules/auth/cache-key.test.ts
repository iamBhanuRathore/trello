/**
 * Pure unit tests for per-org userCacheKey namespacing.
 */
import { describe, it, expect } from 'bun:test';
import { userCacheKey } from '../../lib/cache';

describe('userCacheKey multi-org & version namespacing', () => {
  it('isolates /auth/me keys by organizationId and cache version', () => {
    const kOrgA = userCacheKey('user-1', 'org-a', 0);
    const kOrgB = userCacheKey('user-1', 'org-b', 0);
    const kOrgABumped = userCacheKey('user-1', 'org-a', 1);
    const kNoOrg = userCacheKey('user-1');

    expect(kOrgA).not.toBe(kOrgB);
    expect(kOrgA).not.toBe(kOrgABumped);
    expect(kNoOrg).toBe('u:v3:user-1:none:v0');
  });
});
