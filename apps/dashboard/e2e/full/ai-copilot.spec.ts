import { test, expect, type APIRequestContext } from '@playwright/test';
import { loginAs, apiSignIn, authHeaders, API_URL } from '../helpers';

const STAMP = `ai-${Date.now().toString(36)}`;
const WS_NAME = `E2E AI WS ${STAMP}`;
const PROJECT_NAME = `E2E AI Project ${STAMP}`;
const BOARD_NAME = `E2E AI Board ${STAMP}`;
const CARD_TITLE = `Optimize token refresh race ${STAMP}`;

async function apiDeleteWorkspace(request: APIRequestContext, token: string, wsId: string) {
  await request.delete(`${API_URL}/workspaces/${wsId}`, { headers: authHeaders(token) });
}

test.describe('AI Copilot Assistant (Task Summary, PR Draft, Velocity Forecast)', () => {
  let wsId = '';
  let ownerToken = '';

  test.beforeAll(async ({ request }) => {
    ({ accessToken: ownerToken } = await apiSignIn(request, 'alex.vance@acme.corp'));
  });

  test.afterAll(async ({ request }) => {
    if (wsId) await apiDeleteWorkspace(request, ownerToken, wsId).catch(() => {});
  });

  test('summarizes card, posts summary comment, drafts PR description, forecasts sprint velocity, responsive at 820px/390px', async ({
    page,
    request,
  }) => {
    // Provision isolated workspace -> project -> board -> list -> card + sprint
    const wsRes = await request.post(`${API_URL}/workspaces`, {
      headers: authHeaders(ownerToken),
      data: { name: WS_NAME },
    });
    expect(wsRes.ok(), 'workspace created').toBe(true);
    const wsJson = await wsRes.json();
    wsId = wsJson.id;

    const projRes = await request.post(`${API_URL}/projects`, {
      headers: authHeaders(ownerToken),
      data: { workspaceId: wsId, name: PROJECT_NAME },
    });
    expect(projRes.ok(), 'project created').toBe(true);
    const project = await projRes.json();

    const boardRes = await request.post(`${API_URL}/boards`, {
      headers: authHeaders(ownerToken),
      data: { projectId: project.id, name: BOARD_NAME },
    });
    expect(boardRes.ok(), 'board created').toBe(true);
    const board = await boardRes.json();

    const listRes = await request.post(`${API_URL}/lists`, {
      headers: authHeaders(ownerToken),
      data: { boardId: board.id, name: 'In Progress' },
    });
    expect(listRes.ok(), 'list created').toBe(true);
    const list = await listRes.json();

    const cardRes = await request.post(`${API_URL}/cards`, {
      headers: authHeaders(ownerToken),
      data: {
        listId: list.id,
        title: CARD_TITLE,
        description:
          'Deduplicate concurrent refresh token rotations so parallel API bursts keep a valid session.',
        storyPoints: 5,
      },
    });
    expect(cardRes.ok(), 'card created').toBe(true);
    const card = await cardRes.json();

    const sprintRes = await request.post(`${API_URL}/sprints/projects/${project.id}`, {
      headers: authHeaders(ownerToken),
      data: {
        name: `Sprint 1 ${STAMP}`,
        type: 'biweekly',
        startDate: '2026-12-01',
        endDate: '2026-12-20',
        goal: 'Stabilize auth refresh flow',
      },
    });
    expect(sprintRes.ok(), 'sprint created').toBe(true);

    // 1. Login and open the card page directly
    await loginAs(page, 'owner');
    await page.goto(`/cards/${card.id}`);
    await expect(page.getByText('AI Copilot Brief')).toBeVisible({ timeout: 15000 });

    // 2. Summarize Task & Post Summary as Comment
    await page.getByRole('button', { name: /AI Summarize/i }).click();
    await expect(page.getByText('AI Copilot Summary')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Deduplicate concurrent refresh token rotations/i)).toBeVisible();

    await page.getByRole('button', { name: /Post as Comment/i }).click();
    await expect(page.getByRole('button', { name: /Post summary as card comment/i })).toBeDisabled({
      timeout: 10000,
    });
    await expect(page.getByText(/Posted/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/AI Copilot Summary —/i).first()).toBeVisible({ timeout: 10000 });

    // 3. Draft PR Description in Development section
    await page.getByRole('button', { name: /Draft PR Description/i }).click();
    await expect(page.getByText('AI PR Description Draft')).toBeVisible({ timeout: 10000 });
    const prTitleInput = page.getByLabel('Generated PR title');
    await expect(prTitleInput).toHaveValue(new RegExp(CARD_TITLE));
    const prMarkdown = await page.getByLabel('Generated PR markdown description').inputValue();
    expect(prMarkdown).toContain('## Summary');
    expect(prMarkdown).toContain('## Verification');

    // Switch preview tab to ensure Markdown renders cleanly
    await page.getByRole('button', { name: /^Preview$/i }).click();
    await expect(page.getByRole('heading', { name: 'Summary', exact: true })).toBeVisible();

    // Responsive check on card detail page
    for (const width of [820, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `no horizontal overflow on card page at ${width}px`).toBe(false);
    }

    // 4. Project Reports — AI Sprint Velocity Forecast
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.goto(`/projects/${project.id}/reports`);
    await expect(page.getByText('AI Sprint Velocity Forecast')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Recommended Commit')).toBeVisible();

    // Update target backlog points and recalculate
    await page.getByLabel('Target backlog points').fill('25');
    await page.getByRole('button', { name: /^Forecast$/i }).click();
    await expect(page.getByText('For 25 target points')).toBeVisible({ timeout: 10000 });

    for (const width of [820, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `no horizontal overflow on reports page at ${width}px`).toBe(false);
    }
  });
});
