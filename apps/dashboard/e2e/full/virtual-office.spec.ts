import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers';

test.describe('Virtual Office 2D Floor Plan & Avatar Presence', () => {
  test('two users share live desk presence, waves, room huddle, admin desk assignment, and responsive widths', async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    try {
      await Promise.all([loginAs(pageA, 'owner'), loginAs(pageB, 'admin')]);

      await Promise.all([pageA.goto('/office'), pageB.goto('/office')]);

      await expect(pageA.getByRole('heading', { name: 'Virtual Office Floor' })).toBeVisible({
        timeout: 15000,
      });
      await expect(pageB.getByRole('heading', { name: 'Virtual Office Floor' })).toBeVisible({
        timeout: 15000,
      });

      // Both users connect live to the floor
      await expect(pageA.getByText('People (2)')).toBeVisible({ timeout: 15000 });
      await expect(pageB.getByText('People (2)')).toBeVisible({ timeout: 15000 });

      // User B sits at Desk E2 and switches status to Deep Focus + custom note
      await pageB.getByRole('button', { name: /Desk E2/i }).click();
      await expect(pageB.getByText(/Seat E2/i)).toBeVisible({ timeout: 10000 });

      await pageB
        .getByRole('group', { name: 'Work status' })
        .getByRole('button', { name: 'Deep Focus' })
        .click();
      await pageB.getByLabel('Custom office status note').fill('API refactor');
      await pageB.getByRole('button', { name: /^Set$/i }).click();

      // User A sees User B seated at Desk E2 with Deep Focus note
      await expect(pageA.getByRole('button', { name: /Desk E2 \(occupied by/i })).toBeVisible({
        timeout: 10000,
      });
      await expect(pageA.getByText('API refactor').first()).toBeVisible({ timeout: 10000 });

      // User A waves at User B from the People roster; User B sees the incoming wave banner
      await pageA
        .getByRole('button', { name: /Wave at /i })
        .first()
        .click();
      await expect(pageB.getByText(/waved at you on the office floor!/i)).toBeVisible({
        timeout: 10000,
      });
      await pageB.getByRole('button', { name: 'Dismiss wave notice' }).click();

      // Switch to Rooms & Desks tab on User A and launch Standup Stage Huddle
      await pageA.getByRole('button', { name: /Rooms & Desks/i }).click();
      await pageA.getByRole('button', { name: 'Join Standup Stage huddle' }).click();
      await expect(pageA.getByTestId('floating-huddle-overlay')).toBeVisible({ timeout: 15000 });
      await expect(pageA.getByTestId('floating-huddle-overlay')).toContainText('Standup Stage', {
        timeout: 10000,
      });
      // Leave huddle cleanly
      await pageA.getByRole('button', { name: /Leave huddle/i }).click();

      // Admin User A assigns Desk E1 and resets cleanly back to default
      await pageA.getByRole('button', { name: 'Assign Desks' }).click();
      await expect(pageA.getByText('Admin Desk Assignment Mode')).toBeVisible();
      await pageA.getByLabel('Assign member to desk E1').selectOption({ index: 1 });
      await pageA.getByRole('button', { name: /Save Assignments/i }).click();
      await expect(pageA.getByText('Admin Desk Assignment Mode')).toHaveCount(0, {
        timeout: 10000,
      });

      await pageA.getByRole('button', { name: 'Assign Desks' }).click();
      await pageA.getByRole('button', { name: /Reset Default/i }).click();
      await expect(pageA.getByText('Admin Desk Assignment Mode')).toHaveCount(0, {
        timeout: 10000,
      });

      // Verify responsive zero horizontal overflow at 820px and 390px
      for (const width of [820, 390]) {
        await pageA.setViewportSize({ width, height: 844 });
        const overflow = await pageA.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `no horizontal overflow on /office at ${width}px`).toBe(false);
      }
    } finally {
      await ctxA.close().catch(() => {});
      await ctxB.close().catch(() => {});
    }
  });
});
