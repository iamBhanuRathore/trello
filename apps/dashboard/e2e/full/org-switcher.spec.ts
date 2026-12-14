import { test, expect } from '@playwright/test';
import { API_URL, PASSWORD, PERSONAS, loginAs } from '../helpers';

test.describe('Multi-Organization Switcher & In-App Org Creation', () => {
  test('live API lists active user organizations, returns org name in /me, and rejects unjoined switch', async ({
    request,
  }) => {
    const signIn = await request.post(`${API_URL}/auth/sign-in`, {
      data: { email: PERSONAS.owner.email, password: PASSWORD },
    });
    expect(signIn.status()).toBe(200);
    const { accessToken, user } = await signIn.json();
    expect(user.organizationName).toBeTruthy();

    const orgsRes = await request.get(`${API_URL}/auth/organizations`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(orgsRes.status()).toBe(200);
    const orgs = await orgsRes.json();
    expect(Array.isArray(orgs)).toBe(true);
    expect(orgs.some((o: { id: string }) => o.id === user.organizationId)).toBe(true);

    const meRes = await request.get(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(meRes.status()).toBe(200);
    const me = await meRes.json();
    expect(me.organizationName).toBe(user.organizationName);

    const badSwitch = await request.post(`${API_URL}/auth/switch-org`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { organizationId: '00000000-0000-4000-8000-000000000099' },
    });
    expect(badSwitch.status()).toBe(403);
  });

  test('sidebar OrgSwitcher switches between organizations, creates an org, and checks 820px/390px responsiveness', async ({
    page,
    request,
  }) => {
    const signInRes = await request.post(`${API_URL}/auth/sign-in`, {
      data: { email: PERSONAS.owner.email, password: PASSWORD },
    });
    const seedSession = await signInRes.json();
    const orgAId = seedSession.user.organizationId;
    const orgBId = 'org-secondary-e2e';
    const orgCId = 'org-created-e2e';

    let currentOrg = {
      id: orgAId,
      name: seedSession.user.organizationName || 'Acme Corp',
      slug: seedSession.user.organizationSlug || 'acme',
      role: 'org_owner',
      planTier: 'pro',
    };
    const orgList = [
      currentOrg,
      {
        id: orgBId,
        name: 'Beta Robotics',
        slug: 'beta-robotics',
        role: 'org_admin',
        planTier: 'starter',
      },
    ];

    await page.route('**/v1/auth/organizations', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(orgList),
        });
        return;
      }
      const body = route.request().postDataJSON();
      const createdOrg = {
        id: orgCId,
        name: body.organizationName,
        slug: 'gamma-ventures',
        role: 'org_owner',
        planTier: 'free',
      };
      orgList.push(createdOrg);
      currentOrg = createdOrg;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          ...seedSession,
          user: {
            ...seedSession.user,
            organizationId: createdOrg.id,
            organizationName: createdOrg.name,
            organizationSlug: createdOrg.slug,
            role: 'org_owner',
          },
          organization: createdOrg,
        }),
      });
    });

    await page.route('**/v1/auth/switch-org', async (route) => {
      const { organizationId } = route.request().postDataJSON();
      const target = orgList.find((o) => o.id === organizationId)!;
      currentOrg = target;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...seedSession,
          user: {
            ...seedSession.user,
            organizationId: target.id,
            organizationName: target.name,
            organizationSlug: target.slug,
            role: target.role,
          },
          organization: target,
        }),
      });
    });

    await loginAs(page, 'owner');

    const switcherTrigger = page.getByRole('button', { name: 'Switch organization' });
    await expect(switcherTrigger).toBeVisible();
    await expect(switcherTrigger).toContainText(orgList[0]!.name);

    await switcherTrigger.click();
    await expect(page.getByText('Beta Robotics')).toBeVisible();
    await page.getByText('Beta Robotics').click();

    await expect(switcherTrigger).toContainText('Beta Robotics');
    await expect(page).toHaveURL(/\/$/);

    // Create organization flow inside modal
    await switcherTrigger.click();
    await page.getByText('Create organization…').click();
    await expect(page.getByRole('heading', { name: 'Create organization' })).toBeVisible();
    await page.getByLabel('Organization name').fill('Gamma Ventures');
    await page.getByRole('button', { name: 'Create organization', exact: true }).click();

    await expect(switcherTrigger).toContainText('Gamma Ventures');

    for (const width of [820, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow).toBe(false);
    }
  });
});
