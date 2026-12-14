import { test, expect } from '@playwright/test';
import { API_URL, PERSONAS, apiSignIn, authHeaders, loginAs } from '../helpers';

async function provisionTestBoard(request: Parameters<typeof apiSignIn>[0], token: string) {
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
    data: { projectId, name: `E2E Custom Fields ${suffix}` },
  });
  expect(boardRes.ok()).toBe(true);
  const board = await boardRes.json();

  const listRes = await request.post(`${API_URL}/lists`, {
    headers: authHeaders(token),
    data: { boardId: board.id, name: 'To Do' },
  });
  expect(listRes.ok()).toBe(true);
  const list = await listRes.json();

  const cardRes = await request.post(`${API_URL}/cards`, {
    headers: authHeaders(token),
    data: { listId: list.id, title: `Custom Field Card ${suffix}` },
  });
  expect(cardRes.ok()).toBe(true);
  const card = await cardRes.json();

  return { boardId: board.id as string, cardTitle: card.title as string };
}

test.describe('Custom Fields Engine', () => {
  test('live API enforces auth, board existence, and board.update permissions', async ({
    request,
  }) => {
    const unauth = await request.get(
      `${API_URL}/boards/00000000-0000-4000-8000-000000000001/custom-fields`
    );
    expect(unauth.status()).toBe(401);

    const owner = await apiSignIn(request, PERSONAS.owner.email);
    const missingBoard = await request.get(
      `${API_URL}/boards/00000000-0000-4000-8000-000000000099/custom-fields`,
      { headers: authHeaders(owner.accessToken) }
    );
    expect(missingBoard.status()).toBe(404);

    const { boardId } = await provisionTestBoard(request, owner.accessToken);
    try {
      const viewer = await apiSignIn(request, PERSONAS.viewer.email);
      const denied = await request.post(`${API_URL}/boards/${boardId}/custom-fields`, {
        headers: authHeaders(viewer.accessToken),
        data: { name: 'Blocked Field', type: 'text' },
      });
      expect(denied.status()).toBe(403);
    } finally {
      await request.delete(`${API_URL}/boards/${boardId}`, {
        headers: authHeaders(owner.accessToken),
      });
    }
  });

  test('builder modal, task inline editor validation/save, Kanban badge cap (+N more), and responsiveness', async ({
    page,
    request,
  }) => {
    test.setTimeout(60000);
    const owner = await apiSignIn(request, PERSONAS.owner.email);
    const { boardId, cardTitle } = await provisionTestBoard(request, owner.accessToken);

    try {
      await loginAs(page, 'owner');
      await page.goto(`/b/${boardId}`);
      await expect(page.getByText(cardTitle)).toBeVisible({ timeout: 15000 });

      // 1. Open Board Settings -> Custom Fields
      await page.locator('[title="Board Settings"]').click();
      await page.getByRole('menuitem', { name: /custom fields/i }).click();
      const modal = page.getByRole('dialog');
      await expect(modal.getByRole('heading', { name: 'Custom Fields' })).toBeVisible();

      // Create Dropdown field: Severity (showOnCard defaults true, default High/Medium options)
      await modal.locator('#cf-name').fill('Severity');
      await modal.getByRole('combobox').first().click();
      await page.getByRole('option', { name: 'Dropdown' }).click();
      await modal.getByRole('button', { name: /add field/i }).click();
      await expect(modal.getByText('Severity')).toBeVisible();

      // Create URL field: PR Link
      await modal.locator('#cf-name').fill('PR Link');
      await modal.getByRole('combobox').first().click();
      await page.getByRole('option', { name: 'URL' }).click();
      await modal.getByRole('button', { name: /add field/i }).click();
      await expect(modal.getByText('PR Link')).toBeVisible();

      // Create Checkbox field: Reviewed
      await modal.locator('#cf-name').fill('Reviewed');
      await modal.getByRole('combobox').first().click();
      await page.getByRole('option', { name: 'Checkbox' }).click();
      await modal.getByRole('button', { name: /add field/i }).click();
      await expect(modal.getByText('Reviewed')).toBeVisible();

      // Create Text field: Customer (4th showOnCard field -> triggers +1 more badge on Kanban tile)
      await modal.locator('#cf-name').fill('Customer');
      await modal.getByRole('combobox').first().click();
      await page.getByRole('option', { name: 'Text' }).click();
      await modal.getByRole('button', { name: /add field/i }).click();
      await expect(modal.getByText('Customer')).toBeVisible();

      await modal
        .locator('form')
        .getByRole('button', { name: /^close$/i })
        .click();
      await expect(modal).toBeHidden();

      // 2. Open Card -> Custom Fields section via Action Ribbon
      await page.getByText(cardTitle).click();
      const customSection = page.locator('#section-custom-fields');
      await expect(customSection).toBeVisible({ timeout: 10000 });

      await page
        .getByRole('button', { name: /custom fields/i })
        .first()
        .click();
      await expect(customSection.getByText('Severity')).toBeVisible();

      // Invalid URL shows error toast and does not save as link
      const prInput = customSection.getByLabel('PR Link');
      await prInput.fill('not-a-valid-url');
      await prInput.press('Enter');
      await expect(page.getByText(/valid http\(s\) url/i).first()).toBeVisible();

      // Save valid values across types
      await prInput.fill('https://github.com/acme/repo/pull/42');
      await prInput.press('Enter');
      await expect(
        customSection.getByRole('link', { name: 'https://github.com/acme/repo/pull/42' })
      ).toBeVisible();

      await customSection.getByLabel('Severity').click();
      await page.getByRole('option', { name: 'High' }).click();

      await customSection.getByLabel('Reviewed').click();
      await expect(customSection.getByText('Yes')).toBeVisible();

      const customerInput = customSection.getByLabel('Customer');
      await customerInput.fill('Acme Labs');
      const saveCustomerPromise = page.waitForResponse(
        (res) =>
          res.url().includes('/custom-fields') &&
          res.request().method() === 'PATCH' &&
          res.status() === 200
      );
      await customerInput.press('Enter');
      await saveCustomerPromise;

      // Close CardModal cleanly
      await page.keyboard.press('Escape');
      await expect(customSection).toBeHidden();

      // 3. Verify Kanban card front renders 3 badges + "+1 more" cap cleanly & persists across reload
      const badges = page.locator('[data-testid="card-custom-field-badges"]');
      await expect(badges).toBeVisible();
      await expect(badges.getByText('Severity: High')).toBeVisible();
      await expect(badges.getByText('PR Link: github.com')).toBeVisible();
      await expect(badges.getByText('Reviewed')).toBeVisible();
      await expect(badges.getByText('+1 more')).toBeVisible();

      await page.reload();
      await expect(page.locator('[data-testid="card-custom-field-badges"]')).toBeVisible({
        timeout: 15000,
      });
      await expect(
        page.locator('[data-testid="card-custom-field-badges"]').getByText('Severity: High')
      ).toBeVisible();

      // 4. Verify responsive layout at 820px and 390px has zero document horizontal overflow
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
