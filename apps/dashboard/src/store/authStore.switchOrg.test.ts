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

const postCalls: Array<{ url: string; body: unknown }> = [];
let cacheCleared = 0;

mock.module('../lib/api', () => ({
  api: {
    get: async () => ({ data: {} }),
    post: async (url: string, body: unknown) => {
      postCalls.push({ url, body });
      const isCreate = url === '/auth/organizations';
      return {
        data: {
          accessToken: isCreate ? 'created-access' : 'switched-access',
          refreshToken: isCreate ? 'created-refresh' : 'switched-refresh',
          user: {
            id: 'user-1',
            name: 'Alex Vance',
            email: 'alex@acme.corp',
            organizationId: isCreate ? 'org-new' : 'org-b',
            organizationName: isCreate ? 'New Studio' : 'Beta Org',
            organizationSlug: isCreate ? 'new-studio' : 'beta-org',
            createdAt: '2026-12-14T00:00:00.000Z',
            isPlatformAdmin: false,
            timezone: 'UTC',
            twoFactorEnabled: false,
            role: isCreate ? 'org_owner' : 'member',
            permissions: ['workspace.create'],
          },
        },
      };
    },
  },
}));
mock.module('../lib/queryClient', () => ({
  clearCachedData: () => {
    cacheCleared += 1;
  },
}));
mock.module('./chatStore', () => ({
  useChatStore: { getState: () => ({ resetSessionState: () => {} }) },
}));

const { useAuthStore } = await import('./authStore');
const store = () => useAuthStore.getState();

beforeEach(() => {
  ls.clear();
  postCalls.length = 0;
  cacheCleared = 0;
  useAuthStore.setState({
    user: {
      id: 'user-1',
      name: 'Alex Vance',
      email: 'alex@acme.corp',
      organizationId: 'org-a',
      organizationName: 'Acme Corp',
      createdAt: '2026-12-14T00:00:00.000Z',
      isPlatformAdmin: false,
      timezone: 'UTC',
      twoFactorEnabled: false,
      role: 'org_owner',
      permissions: ['workspace.create'],
    },
    isAuthenticated: true,
    isLoading: false,
    authResolved: true,
    pendingOnboarding: null,
  });
});

describe('authStore switchOrganization & createOrganization', () => {
  it('switches organization, persists new tokens, updates active org name, and clears caches', async () => {
    await store().switchOrganization('org-b');

    expect(postCalls).toEqual([{ url: '/auth/switch-org', body: { organizationId: 'org-b' } }]);
    expect(store().user?.organizationId).toBe('org-b');
    expect(store().user?.organizationName).toBe('Beta Org');
    expect(ls.get('boardly_access_token')).toBe('switched-access');
    expect(cacheCleared).toBe(1);
  });

  it('creates an additional trimmed organization and switches session into it', async () => {
    await store().createOrganization('  New Studio  ');

    expect(postCalls).toEqual([
      { url: '/auth/organizations', body: { organizationName: 'New Studio' } },
    ]);
    expect(store().user?.organizationId).toBe('org-new');
    expect(store().user?.organizationName).toBe('New Studio');
    expect(ls.get('boardly_access_token')).toBe('created-access');
    expect(cacheCleared).toBe(1);
  });
});
