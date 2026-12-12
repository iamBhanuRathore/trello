import { describe, it, expect, beforeEach, mock } from 'bun:test';

/**
 * A login payload without `permissions` left the session "resolved" with an
 * empty permission set, so every permission-gated control (Create Workspace,
 * sidebar actions, board buttons) stayed hidden after a fresh UI login until
 * a full page reload re-ran checkAuth → /auth/me. That is the failure behind
 * the long-red `boards.spec` smoke test ("Create Workspace" button not found
 * right after loginAs).
 *
 * The backend now includes permissions in every auth payload; `login()` also
 * hydrates from /auth/me when a payload omits them (older/other flows), so
 * the class cannot come back through a different login path. Both behaviours
 * are pinned here against the real store with `api.get` mocked.
 */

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

const getCalls: string[] = [];
const ME_USER = {
  id: 'user-1',
  name: 'Test',
  email: 't@e.com',
  organizationId: 'org-1',
  permissions: ['workspace.create', 'card.read'],
};

const apiGet = mock(async (url: string) => {
  getCalls.push(url);
  return { data: { ...ME_USER } };
});

mock.module('../lib/api', () => ({
  api: { get: apiGet, post: async () => ({ data: {} }) },
}));
mock.module('../lib/queryClient', () => ({ clearCachedData: () => {} }));
mock.module('./chatStore', () => ({
  useChatStore: { getState: () => ({ resetSessionState: () => {} }) },
}));

const { useAuthStore } = await import('./authStore');
const store = () => useAuthStore.getState();

function loginPayload(userOverrides: Record<string, unknown> = {}) {
  return {
    accessToken: 'token-login',
    refreshToken: 'refresh-login',
    user: {
      id: 'user-1',
      name: 'Test',
      email: 't@e.com',
      organizationId: 'org-1',
      ...userOverrides,
    },
  };
}

beforeEach(() => {
  getCalls.length = 0;
  ls.clear();
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    isLoading: false,
    authResolved: true,
  });
});

describe('login() permission hydration', () => {
  it('payload WITH permissions: no /auth/me round-trip, permissions kept', async () => {
    store().login(loginPayload({ permissions: ME_USER.permissions }) as never);
    // Settle any stray async hydration.
    await Promise.resolve();
    expect(getCalls.filter((u) => u === '/auth/me')).toEqual([]);
    expect(store().user?.permissions).toEqual(ME_USER.permissions);
  });

  it('payload WITHOUT permissions: hydrates from /auth/me exactly once', async () => {
    store().login(loginPayload() as never);
    // checkAuth is fire-and-forget from login(); let the mocked request land.
    await new Promise((r) => setTimeout(r, 10));
    expect(getCalls.filter((u) => u === '/auth/me')).toHaveLength(1);
    expect(store().user?.permissions).toEqual(ME_USER.permissions);
    expect(store().isAuthenticated).toBe(true);
  });
});
