import { test, expect } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { apiSignIn, authHeaders, loginAs, API_URL } from '../helpers';

function sign(secret: string, raw: string): string {
  return `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
}

test.describe('git automations (HTTP)', () => {
  test('connect repo, signed push links card, bad signature rejected', async ({ request }) => {
    const { accessToken } = await apiSignIn(request, 'alex.vance@acme.corp');

    // Connect a uniquely-named repo (owner-scoped, no cross-test collision).
    const owner = `e2eorg${Date.now().toString(36)}`;
    const connectRes = await request.post(`${API_URL}/git/repos`, {
      headers: authHeaders(accessToken),
      data: { owner, repo: 'webapp' },
    });
    expect(connectRes.ok(), 'repo connected').toBe(true);
    const repo = await connectRes.json();
    expect(repo.webhookSecret, 'secret revealed once').toBeTruthy();

    // Resolve one of Alex's cards to target: use first assigned card via my-tasks.
    const tasksRes = await request.get(`${API_URL}/cards/my-tasks?limit=5`, {
      headers: authHeaders(accessToken),
    });
    expect(tasksRes.ok()).toBe(true);
    const tasks = await tasksRes.json();
    const list = Array.isArray(tasks) ? tasks : tasks.cards || tasks.tasks || [];
    expect(list.length, 'owner has tasks to link').toBeGreaterThan(0);
    const cardKey: string = list[0].key;
    expect(cardKey, 'card has a ticket key').toBeTruthy();

    const payload = {
      repository: { full_name: `${owner}/webapp`, html_url: `https://github.com/${owner}/webapp` },
      commits: [
        {
          id: 'e2e1234567890',
          message: `feat: e2e check\n\nCloses ${cardKey}`,
          url: `https://github.com/${owner}/webapp/commit/e2e1234567890`,
          author: { name: 'E2E Bot' },
        },
      ],
    };
    const raw = JSON.stringify(payload);
    const pushRes = await request.post(`${API_URL}/git/webhooks/github`, {
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': sign(repo.webhookSecret, raw),
        'X-GitHub-Event': 'push',
        'X-GitHub-Delivery': `e2e-${Date.now()}`,
      },
      data: raw,
    });
    expect(pushRes.ok(), 'signed webhook accepted').toBe(true);
    const pushBody = await pushRes.json();
    // Seed data may share ticket keys across cards; assert ours is linked.
    expect(pushBody.matchedCards).toBeGreaterThanOrEqual(1);

    // Tampered signature rejected.
    const badRes = await request.post(`${API_URL}/git/webhooks/github`, {
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': 'sha256=deadbeef',
        'X-GitHub-Event': 'push',
      },
      data: raw,
    });
    expect(badRes.status(), 'bad signature rejected').toBe(401);

    // Card shows the linked commit.
    const linksRes = await request.get(`${API_URL}/git/cards/${list[0].id}/links`, {
      headers: authHeaders(accessToken),
    });
    expect(linksRes.ok()).toBe(true);
    const links = await linksRes.json();
    expect(
      links.some((l: any) => l.kind === 'commit'),
      'commit link present'
    ).toBe(true);

    // Cleanup.
    await request.delete(`${API_URL}/git/repos/${repo.id}`, { headers: authHeaders(accessToken) });
  });

  test('GitLab provider: nested group push, MR open/merge, bad token rejected, provider isolation', async ({
    request,
  }) => {
    const { accessToken } = await apiSignIn(request, 'alex.vance@acme.corp');

    const group = `e2egl${Date.now().toString(36)}/platform`;
    const connectRes = await request.post(`${API_URL}/git/repos`, {
      headers: authHeaders(accessToken),
      data: { owner: group, repo: 'webapp', provider: 'gitlab' },
    });
    expect(connectRes.ok(), 'GitLab repo connected').toBe(true);
    const repo = await connectRes.json();
    expect(repo.provider).toBe('gitlab');
    expect(repo.owner).toBe(group);
    expect(repo.webhookSecret, 'secret revealed once').toBeTruthy();

    const tasksRes = await request.get(`${API_URL}/cards/my-tasks?limit=5`, {
      headers: authHeaders(accessToken),
    });
    expect(tasksRes.ok()).toBe(true);
    const tasks = await tasksRes.json();
    const list = Array.isArray(tasks) ? tasks : tasks.cards || tasks.tasks || [];
    expect(list.length, 'owner has tasks to link').toBeGreaterThan(0);
    const cardId: string = list[0].id;
    const cardKey: string = list[0].key;
    expect(cardKey, 'card has a ticket key').toBeTruthy();

    const pushPayload = {
      object_kind: 'push',
      project: {
        path_with_namespace: `${group}/webapp`,
        web_url: `https://gitlab.example.com/${group}/webapp`,
      },
      commits: [
        {
          id: 'gl2e1234567890',
          message: `feat: gitlab e2e check\n\nCloses ${cardKey}`,
          url: `https://gitlab.example.com/${group}/webapp/-/commit/gl2e1234567890`,
          author: { name: 'GitLab Bot' },
        },
      ],
    };

    const pushRes = await request.post(`${API_URL}/git/webhooks/gitlab`, {
      headers: {
        'Content-Type': 'application/json',
        'X-Gitlab-Token': repo.webhookSecret,
      },
      data: JSON.stringify(pushPayload),
    });
    expect(pushRes.ok(), 'GitLab push webhook accepted').toBe(true);
    const pushBody = await pushRes.json();
    expect(pushBody.matchedCards).toBeGreaterThanOrEqual(1);

    // Wrong token rejected.
    const badRes = await request.post(`${API_URL}/git/webhooks/gitlab`, {
      headers: {
        'Content-Type': 'application/json',
        'X-Gitlab-Token': 'wrong-token',
      },
      data: JSON.stringify(pushPayload),
    });
    expect(badRes.status(), 'bad GitLab token rejected').toBe(401);

    // GitHub webhook must not match a GitLab-only repo.
    const crossRes = await request.post(`${API_URL}/git/webhooks/github`, {
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': sign(
          repo.webhookSecret,
          JSON.stringify({ repository: { full_name: `${group}/webapp` } })
        ),
        'X-GitHub-Event': 'push',
      },
      data: JSON.stringify({ repository: { full_name: `${group}/webapp` }, commits: [] }),
    });
    expect(crossRes.status(), 'GitHub endpoint ignores GitLab repo').toBe(404);

    // MR open -> MR merge (with approved: true to guard precedence).
    const mrIid = 91;
    const mrOpenRes = await request.post(`${API_URL}/git/webhooks/gitlab`, {
      headers: {
        'Content-Type': 'application/json',
        'X-Gitlab-Token': repo.webhookSecret,
      },
      data: JSON.stringify({
        object_kind: 'merge_request',
        project: {
          path_with_namespace: `${group}/webapp`,
          web_url: `https://gitlab.example.com/${group}/webapp`,
        },
        user: { username: 'devdan' },
        object_attributes: {
          iid: mrIid,
          title: `[${cardKey}] GitLab MR flow`,
          description: 'MR e2e',
          action: 'open',
          state: 'opened',
          source_branch: `${cardKey.toLowerCase()}-gitlab-mr`,
          url: `https://gitlab.example.com/${group}/webapp/-/merge_requests/${mrIid}`,
        },
      }),
    });
    expect(mrOpenRes.ok(), 'GitLab MR open accepted').toBe(true);

    const mrMergeRes = await request.post(`${API_URL}/git/webhooks/gitlab`, {
      headers: {
        'Content-Type': 'application/json',
        'X-Gitlab-Token': repo.webhookSecret,
      },
      data: JSON.stringify({
        object_kind: 'merge_request',
        project: {
          path_with_namespace: `${group}/webapp`,
          web_url: `https://gitlab.example.com/${group}/webapp`,
        },
        user: { username: 'devdan' },
        object_attributes: {
          iid: mrIid,
          title: `[${cardKey}] GitLab MR flow`,
          description: 'MR e2e',
          action: 'merge',
          state: 'merged',
          approved: true,
          source_branch: `${cardKey.toLowerCase()}-gitlab-mr`,
          url: `https://gitlab.example.com/${group}/webapp/-/merge_requests/${mrIid}`,
        },
      }),
    });
    expect(mrMergeRes.ok(), 'GitLab MR merge accepted').toBe(true);

    const linksRes = await request.get(`${API_URL}/git/cards/${cardId}/links`, {
      headers: authHeaders(accessToken),
    });
    expect(linksRes.ok()).toBe(true);
    const links = await linksRes.json();
    expect(
      links.some((l: any) => l.kind === 'commit' && l.provider === 'gitlab'),
      'GitLab commit link present'
    ).toBe(true);
    expect(
      links.some(
        (l: any) =>
          l.kind === 'pr' &&
          l.state === 'merged' &&
          l.provider === 'gitlab' &&
          l.ref === String(mrIid)
      ),
      'GitLab merged MR link present'
    ).toBe(true);

    await request.delete(`${API_URL}/git/repos/${repo.id}`, { headers: authHeaders(accessToken) });
  });

  test('Integrations UI: connect GitLab repo, verify instructions & badge, responsive at 820px/390px', async ({
    page,
  }) => {
    await loginAs(page, 'owner');
    await page.goto('/admin/integrations');

    const providerSelect = page.getByLabel('Git provider');
    await expect(providerSelect).toBeVisible({ timeout: 15000 });
    await providerSelect.selectOption('gitlab');

    const ownerInput = page.getByLabel('Repository owner');
    await expect(ownerInput).toHaveAttribute('placeholder', /group\/subgroup/);
    await expect(page.getByRole('button', { name: /Copy GitLab webhook URL/i })).toBeVisible();

    const group = `e2eui${Date.now().toString(36)}/platform`;
    await ownerInput.fill(group);
    await page.getByLabel('Repository name').fill('webapp');
    await page.getByRole('button', { name: /Connect repo/i }).click();

    await expect(page.getByText(/Webhook secret \(shown once/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /\/git\/webhooks\/gitlab/ })).toBeVisible();

    const repoRow = page
      .locator('div', { hasText: `${group}/webapp` })
      .filter({ hasText: 'GitLab' })
      .first();
    await expect(repoRow).toBeVisible({ timeout: 15000 });

    for (const width of [820, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `no horizontal overflow at ${width}px`).toBe(false);
    }

    // Clean up test repo via UI disconnect button.
    await page.getByRole('button', { name: `Disconnect ${group}/webapp` }).click();
    await expect(page.getByText(`${group}/webapp`)).toHaveCount(0, { timeout: 10000 });
  });
});
