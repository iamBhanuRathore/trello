import { test, expect } from '@playwright/test';
import { API_URL, PASSWORD, PERSONAS, loginAs } from '../helpers';

test.describe('Enterprise Two-Factor Authentication (TOTP & Recovery Codes)', () => {
  test('live backend 2FA endpoints respond accurately and fail closed on invalid mfaToken', async ({
    request,
  }) => {
    const signIn = await request.post(`${API_URL}/auth/sign-in`, {
      data: { email: PERSONAS.owner.email, password: PASSWORD },
    });
    expect(signIn.status()).toBe(200);
    const { accessToken } = await signIn.json();

    const statusRes = await request.get(`${API_URL}/auth/2fa/status`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(statusRes.status()).toBe(200);
    const statusJson = await statusRes.json();
    expect(typeof statusJson.enabled).toBe('boolean');

    const badMfa = await request.post(`${API_URL}/auth/2fa/verify-login`, {
      data: { mfaToken: 'tampered.jwt.value', code: '123456' },
    });
    expect(badMfa.status()).toBe(401);
  });

  test('ProfileSettings 2FA QR wizard + recovery codes + /login MFA challenge & 820px/390px responsive checks', async ({
    page,
    request,
  }) => {
    const seedSignIn = await request.post(`${API_URL}/auth/sign-in`, {
      data: { email: PERSONAS.owner.email, password: PASSWORD },
    });
    expect(seedSignIn.status()).toBe(200);
    const seedSession = await seedSignIn.json();

    await loginAs(page, 'owner');

    let enabledState = false;
    await page.route('**/v1/auth/2fa/status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          enabled: enabledState,
          remainingRecoveryCodes: enabledState ? 8 : 0,
        }),
      });
    });

    await page.route('**/v1/auth/2fa/setup', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
          otpauthUri:
            'otpauth://totp/Boardly:alex.vance%40acme.corp?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Boardly&algorithm=SHA1&digits=6&period=30',
        }),
      });
    });

    await page.route('**/v1/auth/2fa/enable', async (route) => {
      const body = route.request().postDataJSON();
      expect(body.code).toBe('654321');
      enabledState = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          enabled: true,
          recoveryCodes: [
            'ABCD-EFGH',
            'IJKL-MNOP',
            'QRST-UVWX',
            'YZ23-4567',
            '89AB-CDEF',
            'GHJK-LMNP',
            'QRST-2345',
            '6789-ABCD',
          ],
        }),
      });
    });

    await page.goto('/settings/profile');
    await expect(page.getByText('Two-Factor Authentication (2FA)')).toBeVisible();
    await page.getByRole('button', { name: 'Enable Two-Factor Auth' }).click();

    await expect(page.getByRole('heading', { name: 'Set up authenticator app' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Authenticator QR Code' })).toBeVisible();
    await expect(page.getByText('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP')).toBeVisible();

    await page.getByLabel('Verification code').fill('654321');
    await page.getByRole('button', { name: 'Verify & Enable' }).click();

    await expect(
      page.getByRole('heading', { name: 'Save your backup recovery codes' })
    ).toBeVisible();
    await expect(page.getByText('ABCD-EFGH')).toBeVisible();
    await page.getByRole('button', { name: "I've saved these codes" }).click();

    await expect(page.getByText('Enabled', { exact: true })).toBeVisible();
    await expect(page.getByText(/8 backup recovery codes remaining/i)).toBeVisible();

    for (const width of [820, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow).toBe(false);
    }

    // Clear session & verify /login MFA challenge flow
    await page.evaluate(() => {
      localStorage.removeItem('boardly_access_token');
      localStorage.removeItem('boardly_refresh_token');
    });
    await page.goto('/login');

    await page.route('**/v1/auth/sign-in', async (route) => {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'Two-factor authentication code required',
          details: { code: 'MFA_REQUIRED', mfaToken: 'e2e-mfa-token' },
        }),
      });
    });

    await page.route('**/v1/auth/2fa/verify-login', async (route) => {
      const body = route.request().postDataJSON();
      expect(body.mfaToken).toBe('e2e-mfa-token');
      expect(body.code).toBe('ABCD-EFGH');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(seedSession),
      });
    });

    await page.getByLabel(/email address/i).fill(PERSONAS.owner.email);
    await page.getByLabel(/^password/i).fill(PASSWORD);
    await page.getByRole('button', { name: /^sign in$/i }).click();

    await expect(page.getByText('Two-factor verification required')).toBeVisible();
    await page.getByRole('button', { name: 'Use a backup recovery code' }).click();
    await page.getByLabel('Backup recovery code').fill('ABCD-EFGH');
    await page.getByRole('button', { name: 'Verify & Sign in' }).click();

    await expect(page).toHaveURL(/\/$/);
  });
});
