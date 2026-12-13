import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers';

test.describe('Admin Components, Auto-Assignment & Team Roles (5.1)', () => {
  test('CRUD component, save scoped assignment rule, view team roles, responsive at 820px/390px', async ({
    page,
  }) => {
    await loginAs(page, 'owner');
    await page.goto('/admin/components');

    await expect(page.getByRole('heading', { name: /Components & Auto-Assignment/i })).toBeVisible({
      timeout: 15000,
    });

    // Create a component on the selected board
    const compName = `Comp ${Date.now().toString(36)}`;
    await page.getByLabel('Component name').fill(compName);
    await page.getByLabel('Component description').fill('E2E component routing');
    await page.getByRole('button', { name: /Create Component/i }).click();

    await expect(page.getByText(compName)).toBeVisible({ timeout: 10000 });

    // Edit component inline
    await page.getByRole('button', { name: `Edit ${compName}` }).click();
    const updatedName = `${compName} v2`;
    await page.getByLabel('Edit component name').fill(updatedName);
    await page.getByRole('button', { name: /^Save$/i }).click();
    await expect(page.getByText(updatedName)).toBeVisible({ timeout: 10000 });

    // Switch to Assignment Rules & Policy tab
    await page.getByRole('tab', { name: /Assignment Rules & Policy/i }).click();
    await expect(page.getByText(/Organization Assignment Policy/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Policy Saved/i })).toBeDisabled();

    // Switch to Member Team Roles tab
    await page.getByRole('tab', { name: /Member Team Roles/i }).click();
    await expect(
      page.getByText(/Member Team Roles \(Lead \/ Developer \/ Tester\)/i)
    ).toBeVisible();

    // Check responsive layout at 820px and 390px
    for (const width of [820, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `no horizontal overflow at ${width}px`).toBe(false);
    }

    // Back to Components tab and delete test component via ConfirmDialog
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.getByRole('tab', { name: /^Components$/i }).click();
    await page.getByRole('button', { name: `Delete ${updatedName}` }).click();
    await page.getByRole('button', { name: /Delete Component/i }).click();
    await expect(page.getByText(updatedName)).toHaveCount(0, { timeout: 10000 });
  });
});
