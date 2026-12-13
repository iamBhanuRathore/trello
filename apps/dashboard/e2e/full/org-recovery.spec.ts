import { test, expect } from '@playwright/test';
import { API_URL } from '../helpers';

test.describe('P0-5 step 2 — Zero-Org Sign-In Recovery & Fail-Closed Guard', () => {
  test('live backend rejects empty/invalid onboardingToken on /v1/auth/recover-org with 401 and empty Bearer fails /boards', async ({
    request,
  }) => {
    // Confirms /v1/auth/recover-org is mounted publicly (not intercepted by Bearer check)
    // and enforces onboardingToken signature verification (401, not 404/500).
    const badRecover = await request.post(`${API_URL}/auth/recover-org`, {
      data: {
        onboardingToken: 'tampered.jwt.token',
        organizationName: 'Acme Recovery',
      },
    });
    expect(badRecover.status()).toBe(401);

    // Malformed / unauthenticated requests to tenant endpoints reject 401.
    const noAuth = await request.get(`${API_URL}/boards`, {
      headers: { Authorization: 'Bearer invalid.empty.org' },
    });
    expect(noAuth.status()).toBe(401);
  });

  test('409 NO_ACTIVE_ORGANIZATION on sign-in redirects to /select-org, checks mobile/tablet widths, and creates recovery org', async ({
    page,
    request,
  }) => {
    // Sign in once via API to obtain a valid session payload template for post-recovery hydration
    const seedSignIn = await request.post(`${API_URL}/auth/sign-in`, {
      data: { email: 'alex.vance@acme.corp', password: 'Password123!' },
    });
    expect(seedSignIn.status()).toBe(200);
    const seedSession = await seedSignIn.json();

    // Direct navigation to /select-org without an in-memory onboarding session redirects to /login
    await page.goto('/select-org');
    await expect(page).toHaveURL(/\/login$/);

    // Mock /auth/sign-in returning 409 NO_ACTIVE_ORGANIZATION for an orphan account
    await page.route('**/v1/auth/sign-in', async (route) => {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'No active organization membership',
          details: {
            code: 'NO_ACTIVE_ORGANIZATION',
            onboardingToken: 'e2e-onboarding-token',
            user: {
              id: seedSession.user.id,
              email: 'orphan@acme.corp',
              name: 'Orphan Member',
            },
          },
        }),
      });
    });

    await page.route('**/v1/auth/recover-org', async (route) => {
      const body = route.request().postDataJSON();
      expect(body.onboardingToken).toBe('e2e-onboarding-token');
      expect(body.organizationName).toBe('Recovery Engineering');
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(seedSession),
      });
    });

    await page.getByLabel(/email address/i).fill('orphan@acme.corp');
    await page.getByLabel(/^password/i).fill('Password123!');
    await page.getByRole('button', { name: /^sign in$/i }).click();

    await expect(page).toHaveURL(/\/select-org$/);
    await expect(page.getByRole('heading', { name: 'Create an organization' })).toBeVisible();
    await expect(page.getByText('orphan@acme.corp')).toBeVisible();

    const submitBtn = page.getByRole('button', { name: 'Create organization & continue' });
    await expect(submitBtn).toBeDisabled();

    // Verify 820px and 390px viewports have zero horizontal overflow
    for (const width of [820, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow).toBe(false);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.getByLabel('Organization name').fill('Recovery Engineering');
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: /workspaces/i })).toBeVisible();
  });
});
