import { describe, it, expect, beforeEach, mock } from 'bun:test';

const ls = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => ls.get(k) ?? null,
  setItem: (k: string, v: string) => void ls.set(k, v),
  removeItem: (k: string) => void ls.delete(k),
  clear: () => ls.clear(),
  key: (i: number) => [...ls.keys()][i] ?? null,
  get length() {
    return ls.size;
  },
} as Storage;

const recoverPayloads: Array<{ url: string; body: unknown }> = [];

mock.module('../lib/api', () => ({
  api: {
    get: async () => ({ data: {} }),
    post: async (url: string, body: unknown) => {
      recoverPayloads.push({ url, body });
      return {
        data: {
          accessToken: 'recovered-access',
          refreshToken: 'recovered-refresh',
          user: {
            id: 'user-orphan',
            name: 'Orphan User',
            email: 'orphan@example.com',
            organizationId: 'org-recovered-1',
            createdAt: '2026-12-14T00:00:00.000Z',
            isPlatformAdmin: false,
            timezone: 'UTC',
            twoFactorEnabled: false,
            role: 'org_owner',
            permissions: ['workspace.create'],
          },
        },
      };
    },
  },
}));
mock.module('../lib/queryClient', () => ({ clearCachedData: () => {} }));
mock.module('./chatStore', () => ({
  useChatStore: { getState: () => ({ resetSessionState: () => {} }) },
}));

const { useAuthStore } = await import('./authStore');
const store = () => useAuthStore.getState();

beforeEach(() => {
  ls.clear();
  recoverPayloads.length = 0;
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    isLoading: false,
    authResolved: true,
    pendingOnboarding: null,
  });
});

describe('authStore org recovery state (P0-5 step 2)', () => {
  it('throws if completeOrgRecovery is called without an active pendingOnboarding session', async () => {
    await expect(store().completeOrgRecovery('Recovery Corp')).rejects.toThrow(
      'Your recovery session expired. Please sign in again.'
    );
  });

  it('posts trimmed organizationName + onboardingToken and hydrates org-scoped session', async () => {
    store().setPendingOnboarding({
      onboardingToken: 'onb-tok-123',
      email: 'orphan@example.com',
      name: 'Orphan User',
    });

    await store().completeOrgRecovery('  Recovery Corp  ');

    expect(recoverPayloads).toEqual([
      {
        url: '/auth/recover-org',
        body: { onboardingToken: 'onb-tok-123', organizationName: 'Recovery Corp' },
      },
    ]);
    expect(store().isAuthenticated).toBe(true);
    expect(store().pendingOnboarding).toBeNull();
    expect(store().user?.organizationId).toBe('org-recovered-1');
    expect(ls.get('boardly_access_token')).toBe('recovered-access');
  });
});
