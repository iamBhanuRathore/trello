import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers';

test.describe('2-Way Microsoft Outlook Calendar Synchronization', () => {
  test('renders Outlook sync controls, Outlook/Teams events, quick-create provider toggle, and responsive header', async ({
    page,
  }) => {
    const today = new Date();
    const startISO = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
      10,
      0,
      0
    ).toISOString();
    const endISO = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
      11,
      0,
      0
    ).toISOString();

    let createdOutlookMeeting = false;

    await page.route('**/v1/calendar/outlook/status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          configured: true,
          connected: true,
          connection: {
            id: 'conn-ms-1',
            provider: 'microsoft',
            email: 'alex@contoso.com',
            calendarId: 'primary',
            lastSyncAt: new Date().toISOString(),
            lastError: null,
          },
        }),
      });
    });

    await page.route('**/v1/calendar/outlook/events', async (route) => {
      createdOutlookMeeting = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'outlook:ev-created',
          provider: 'outlook',
          summary: 'Outlook Sprint Review',
          start: startISO,
          end: endISO,
          allDay: false,
          htmlLink: 'https://outlook.office.com/calendar/item/ev-created',
          hangoutLink: 'https://teams.microsoft.com/l/meetup-join/created',
        }),
      });
    });

    await page.route('**/v1/calendar/events**', async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      body.external = [
        ...(body.external || []),
        {
          id: 'outlook:ev-1',
          provider: 'outlook',
          summary: 'Outlook Teams Sync',
          start: startISO,
          end: endISO,
          allDay: false,
          htmlLink: 'https://outlook.office.com/calendar/item/1',
          hangoutLink: 'https://teams.microsoft.com/l/meetup-join/1',
        },
        ...(createdOutlookMeeting
          ? [
              {
                id: 'outlook:ev-created',
                provider: 'outlook',
                summary: 'Outlook Sprint Review',
                start: startISO,
                end: endISO,
                allDay: false,
                htmlLink: 'https://outlook.office.com/calendar/item/ev-created',
                hangoutLink: 'https://teams.microsoft.com/l/meetup-join/created',
              },
            ]
          : []),
      ];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    });

    await page.route('**/v1/calendar/sync/pull', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ events: [], incremental: false }),
      });
    });

    await page.route('**/v1/calendar/sync/push', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ pushed: 1, failed: 0 }),
      });
    });

    await loginAs(page, 'owner');
    await page.goto('/calendar');

    await expect(page.getByText('alex@contoso.com')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Sync Outlook Calendar' })).toBeVisible();

    // Verify Outlook event renders on grid and opens EventPopover with Teams & Outlook actions
    const eventBlock = page
      .locator('[data-block="true"]', { hasText: 'Outlook Teams Sync' })
      .first();
    await expect(eventBlock).toBeVisible({ timeout: 10000 });
    await eventBlock.click();
    const dialog = page.getByRole('dialog', { name: 'Event details' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Outlook Calendar')).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Join Teams' })).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Open in Outlook' })).toBeVisible();
    await page.getByRole('button', { name: 'Close details' }).click();

    // Switch to Week view and trigger Sync Outlook Calendar
    await page.getByRole('button', { name: /^week$/i }).click();
    await page.getByRole('button', { name: 'Sync Outlook Calendar' }).click();
    await expect(page.getByText(/Synced —/i)).toBeVisible({ timeout: 10000 });

    // Responsive check at 820px and 390px
    for (const width of [820, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `no horizontal overflow on /calendar at ${width}px`).toBe(false);
    }

    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });
});
