import { test, expect } from '@playwright/test';
import { API_URL, PERSONAS, apiSignIn, authHeaders, loginAs } from '../helpers';

async function provisionRecurringBoard(request: Parameters<typeof apiSignIn>[0], token: string) {
  const wsRes = await request.get(`${API_URL}/workspaces`, { headers: authHeaders(token) });
  expect(wsRes.ok()).toBe(true);
  const workspaces = await wsRes.json();
  const wsId = workspaces[0]?.id;
  expect(wsId).toBeTruthy();

  const projRes = await request.get(`${API_URL}/projects?workspaceId=${wsId}`, {
    headers: authHeaders(token),
  });
  expect(projRes.ok()).toBe(true);
  const projects = await projRes.json();
  const projectId = projects[0]?.id;
  expect(projectId).toBeTruthy();

  const suffix = Date.now().toString(36);
  const boardRes = await request.post(`${API_URL}/boards`, {
    headers: authHeaders(token),
    data: { projectId, name: `E2E Recurring ${suffix}` },
  });
  expect(boardRes.ok()).toBe(true);
  const board = await boardRes.json();

  const todoRes = await request.post(`${API_URL}/lists`, {
    headers: authHeaders(token),
    data: { boardId: board.id, name: 'To Do', position: 65536 },
  });
  expect(todoRes.ok()).toBe(true);
  const todoList = await todoRes.json();

  const doneRes = await request.post(`${API_URL}/lists`, {
    headers: authHeaders(token),
    data: { boardId: board.id, name: 'Done', position: 131072 },
  });
  expect(doneRes.ok()).toBe(true);
  const doneList = await doneRes.json();

  const cardTitle = `Rotate Keys ${suffix}`;
  const cardRes = await request.post(`${API_URL}/cards`, {
    headers: authHeaders(token),
    data: {
      listId: todoList.id,
      title: cardTitle,
      checklist: { title: 'Runbook', items: ['Generate new secret'] },
    },
  });
  expect(cardRes.ok()).toBe(true);
  const card = await cardRes.json();

  return {
    boardId: board.id as string,
    todoListId: todoList.id as string,
    doneListId: doneList.id as string,
    cardId: card.id as string,
    cardTitle,
  };
}

test.describe('Recurring Tasks Engine', () => {
  test('live API enforces auth, card existence, and card.update permissions', async ({
    request,
  }) => {
    const unauth = await request.get(
      `${API_URL}/cards/00000000-0000-4000-8000-000000000001/recurrence`
    );
    expect(unauth.status()).toBe(401);

    const owner = await apiSignIn(request, PERSONAS.owner.email);
    const missingCard = await request.get(
      `${API_URL}/cards/00000000-0000-4000-8000-000000000099/recurrence`,
      { headers: authHeaders(owner.accessToken) }
    );
    expect(missingCard.status()).toBe(404);

    const { boardId, cardId } = await provisionRecurringBoard(request, owner.accessToken);
    try {
      const viewer = await apiSignIn(request, PERSONAS.viewer.email);
      const denied = await request.put(`${API_URL}/cards/${cardId}/recurrence`, {
        headers: authHeaders(viewer.accessToken),
        data: { triggerType: 'schedule', cadence: 'daily', intervalDays: 1, isEnabled: true },
      });
      expect(denied.status()).toBe(403);
    } finally {
      await request.delete(`${API_URL}/boards/${boardId}`, {
        headers: authHeaders(owner.accessToken),
      });
    }
  });

  test('on_complete re-anchors series in To Do with exact title + unchecked checklists, plus weekly edit & responsiveness', async ({
    page,
    request,
  }) => {
    test.setTimeout(60000);
    const owner = await apiSignIn(request, PERSONAS.owner.email);
    const { boardId, cardTitle } = await provisionRecurringBoard(request, owner.accessToken);

    try {
      await loginAs(page, 'owner');
      await page.goto(`/b/${boardId}`);
      await expect(page.getByText(cardTitle)).toBeVisible({ timeout: 15000 });

      // 1. Open card -> Recurring task ribbon -> configure When completed
      await page.getByText(cardTitle).click();
      const recSection = page.locator('#section-recurring');
      await expect(recSection).toBeVisible({ timeout: 10000 });

      await page
        .getByRole('button', { name: /recurring task/i })
        .first()
        .click();
      await recSection.getByRole('button', { name: /configure recurrence/i }).click();

      await recSection.getByLabel('Trigger mode').click();
      await page.getByRole('option', { name: 'When completed' }).click();

      await recSection.getByRole('button', { name: /save rule/i }).click();
      await expect(recSection.getByText('On completion')).toBeVisible();

      // Close CardModal -> Kanban card tile displays "On completion" badge
      await page.keyboard.press('Escape');
      await expect(recSection).toBeHidden();
      await expect(
        page.locator('[data-testid="card-recurrence-badge"]').getByText('On completion')
      ).toBeVisible();

      // 2. Reopen card and mark Complete -> moves old card to Done and spawns fresh active task in To Do
      await page.getByText(cardTitle).click();
      await expect(recSection).toBeVisible({ timeout: 10000 });

      await page.getByRole('button', { name: /^complete$/i }).click();
      await page.keyboard.press('Escape');
      await expect(recSection).toBeHidden();

      // Wait for real-time spawn into To Do (1 completed in Done + 1 active in To Do)
      await expect(page.getByText(cardTitle)).toHaveCount(2, { timeout: 15000 });

      // Reload board cleanly to confirm persistent DB state:
      // - No "(Copy)" suffix anywhere on the page
      // - 2 cards carry cardTitle (one completed in Done, one fresh re-anchored in To Do)
      // - Fresh occurrence still shows 0/1 unchecked checklist + On completion badge
      await page.reload();
      await expect(page.getByText(cardTitle).first()).toBeVisible({ timeout: 15000 });
      await expect(page.getByText(`${cardTitle} (Copy)`)).toHaveCount(0);
      await expect(page.getByText(cardTitle)).toHaveCount(2, { timeout: 15000 });
      await expect(
        page.locator('[data-testid="card-recurrence-badge"]').getByText('On completion')
      ).toHaveCount(1);
      await expect(page.getByText('0/1').first()).toBeVisible();

      // 3. Edit the spawned active occurrence to Weekly + manual Spawn Next
      await page.locator('[data-testid="card-recurrence-badge"]').click();
      await expect(recSection).toBeVisible({ timeout: 10000 });
      await recSection.getByRole('button', { name: /^edit$/i }).click();
      await recSection.getByLabel('Trigger mode').click();
      await page.getByRole('option', { name: 'Scheduled cadence' }).click();
      await recSection.getByRole('button', { name: /save rule/i }).click();
      await expect(recSection.getByText('Every Mon')).toBeVisible();

      await recSection.getByRole('button', { name: /spawn next/i }).click();
      await expect(recSection.getByText(/generated 2×/i)).toBeVisible({ timeout: 10000 });

      // 4. Verify responsive width check at 820px and 390px inside CardModal & on Board
      for (const width of [820, 390]) {
        await page.setViewportSize({ width, height: 844 });
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(hasOverflow, `unexpected horizontal overflow at ${width}px`).toBe(false);
      }
    } finally {
      await request.delete(`${API_URL}/boards/${boardId}`, {
        headers: authHeaders(owner.accessToken),
      });
    }
  });
});
