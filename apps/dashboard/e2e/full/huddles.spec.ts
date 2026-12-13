import { test, expect } from '@playwright/test';
import { apiSignIn, authHeaders, loginAs, API_URL, PERSONAS } from '../helpers';

test.describe('WebRTC Huddles & Floating Mini-Overlay (4.5)', () => {
  test('two users join project huddle across board & docs, minimize/navigate, and support channel huddles', async ({
    browser,
    request,
  }) => {
    test.setTimeout(120_000);

    const { accessToken } = await apiSignIn(request, PERSONAS.owner.email);
    const treeRes = await request.get(`${API_URL}/workspaces/tree`, {
      headers: authHeaders(accessToken),
    });
    expect(treeRes.ok()).toBe(true);
    const tree = await treeRes.json();
    const project = tree?.[0]?.projects?.[0];
    const projectId: string | undefined = project?.id;
    const boardId: string | undefined = project?.boards?.[0]?.id;
    expect(projectId, 'seeded project exists').toBeTruthy();
    expect(boardId, 'seeded board exists').toBeTruthy();

    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    try {
      await Promise.all([loginAs(pageA, 'owner'), loginAs(pageB, 'admin')]);

      // User A starts project huddle from the Kanban Board header
      await pageA.goto(`/b/${boardId}`);
      const triggerA = pageA.getByTestId('huddle-trigger-project');
      await expect(triggerA).toBeVisible({ timeout: 15000 });
      await triggerA.click();

      const overlayA = pageA.getByTestId('floating-huddle-overlay');
      await expect(overlayA).toBeVisible({ timeout: 15000 });
      await expect(overlayA).toContainText('Alex Vance (You)', { timeout: 10000 });

      // User B sees active huddle on Project Docs and joins the same room
      await pageB.goto(`/projects/${projectId}/docs`);
      const triggerB = pageB.getByTestId('huddle-trigger-project');
      await expect(triggerB).toBeVisible({ timeout: 15000 });
      await triggerB.click();

      const overlayB = pageB.getByTestId('floating-huddle-overlay');
      await expect(overlayB).toBeVisible({ timeout: 15000 });
      await expect(overlayB).toContainText('2 participants', { timeout: 15000 });
      await expect(overlayA).toContainText('2 participants', { timeout: 15000 });
      await expect(overlayA).toContainText('Elena Rostova');

      // User A minimizes to floating mini-huddle and navigates in-app from Board -> Docs while staying connected
      await overlayA.getByRole('button', { name: /Minimize huddle/i }).click();
      const miniA = pageA.getByTestId('floating-huddle-mini');
      await expect(miniA).toBeVisible();
      await pageA.getByRole('link', { name: 'Docs & Wiki' }).first().click();
      await expect(pageA).toHaveURL(new RegExp(`/projects/${projectId}/docs`), { timeout: 15000 });
      await expect(miniA).toBeVisible({ timeout: 10000 });
      await expect(miniA).toContainText('2 ·');

      // Expand and verify responsive layout at 820px and 390px
      await miniA.getByRole('button', { name: /Expand huddle/i }).click();
      await expect(overlayA).toBeVisible();
      for (const width of [820, 390]) {
        await pageA.setViewportSize({ width, height: 844 });
        const overflow = await pageA.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `no horizontal overflow at ${width}px`).toBe(false);
      }

      // User A leaves -> User B sees participant count drop to 1
      await overlayA.getByRole('button', { name: /Leave huddle/i }).click();
      await expect(overlayA).toHaveCount(0);
      await expect(overlayB).toContainText('1 participant', { timeout: 15000 });
      await overlayB.getByRole('button', { name: /Leave huddle/i }).click();
      await expect(overlayB).toHaveCount(0);

      // Channel huddle entrypoint on /chat
      await pageB.goto('/chat');
      const channelHuddleBtn = pageB.getByTestId('huddle-trigger-channel');
      await expect(channelHuddleBtn).toBeVisible({ timeout: 15000 });
      await channelHuddleBtn.click();
      await expect(overlayB).toBeVisible({ timeout: 15000 });
      await expect(overlayB).toContainText('Elena Rostova (You)', { timeout: 10000 });
      await overlayB.getByRole('button', { name: /Leave huddle/i }).click();
      await expect(overlayB).toHaveCount(0);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
