import { describe, it, expect } from 'bun:test';
import {
  buildOutlookAuthUrl,
  buildOutlookEventBody,
  createOutlookGraphClient,
  exchangeOutlookCode,
  normalizeOutlookEvent,
  OUTLOOK_SCOPES,
} from './outlook';

describe('Microsoft Outlook Graph client & normalizers', () => {
  it('builds Microsoft Identity v2 auth URL with tenant, state, and offline_access scope', () => {
    const url = buildOutlookAuthUrl('state-xyz', {
      clientId: 'ms-client-1',
      redirectUri: 'http://localhost:3001/v1/calendar/outlook/callback',
      tenantId: 'organizations',
    });

    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://login.microsoftonline.com');
    expect(parsed.pathname).toBe('/organizations/oauth2/v2.0/authorize');
    expect(parsed.searchParams.get('client_id')).toBe('ms-client-1');
    expect(parsed.searchParams.get('state')).toBe('state-xyz');
    expect(parsed.searchParams.get('scope')).toBe(OUTLOOK_SCOPES.join(' '));
  });

  it('normalizes Graph calendarView events including allDay and Teams join URL', () => {
    const timed = normalizeOutlookEvent({
      id: 'AAMk-123',
      subject: 'Architecture Review',
      isAllDay: false,
      start: { dateTime: '2026-12-15T14:00:00.0000000', timeZone: 'UTC' },
      end: { dateTime: '2026-12-15T15:00:00.0000000', timeZone: 'UTC' },
      webLink: 'https://outlook.office.com/calendar/item/123',
      bodyPreview: 'Discuss Graph delta sync',
      onlineMeeting: { joinUrl: 'https://teams.microsoft.com/l/meetup-join/123' },
      organizer: { emailAddress: { address: 'alex@acme.com', name: 'Alex' } },
      attendees: [{ emailAddress: { address: 'elena@acme.com' } }],
      location: { displayName: 'Microsoft Teams Meeting' },
    });

    expect(timed.id).toBe('outlook:AAMk-123');
    expect(timed.provider).toBe('outlook');
    expect(timed.start).toBe('2026-12-15T14:00:00.0000000Z');
    expect(timed.allDay).toBe(false);
    expect(timed.hangoutLink).toBe('https://teams.microsoft.com/l/meetup-join/123');
    expect(timed.attendees).toEqual(['elena@acme.com']);

    const allDay = normalizeOutlookEvent({
      id: 'AAMk-allday',
      subject: 'Company Holiday',
      isAllDay: true,
      start: { dateTime: '2026-12-25T00:00:00.0000000', timeZone: 'UTC' },
      end: { dateTime: '2026-12-26T00:00:00.0000000', timeZone: 'UTC' },
    });
    expect(allDay.allDay).toBe(true);
    expect(allDay.start).toBe('2026-12-25');
    expect(allDay.end).toBe('2026-12-26');
  });

  it('builds Graph event payload for time-blocked cards and due-date all-day cards', () => {
    const timed = buildOutlookEventBody({
      key: 'BCW-14',
      title: 'Fix sync edge case',
      description: 'Handle 410 delta reset',
      scheduledStart: '2026-12-15T09:30:00Z',
      scheduledEnd: '2026-12-15T10:30:00Z',
    });
    expect(timed?.subject).toBe('[BCW-14] Fix sync edge case');
    expect(timed?.start).toEqual({ dateTime: '2026-12-15T09:30:00.000', timeZone: 'UTC' });
    expect(timed?.isAllDay).toBeUndefined();

    const due = buildOutlookEventBody({
      title: 'Release cutoff',
      dueDate: '2026-12-20T00:00:00Z',
    });
    expect(due?.isAllDay).toBe(true);
    expect(due?.start.dateTime).toBe('2026-12-20T00:00:00');
  });

  it('exchanges OAuth code and executes mocked Graph list/create/patch/delete', async () => {
    const seenRequests: { url: string; method: string }[] = [];
    const prevKey = process.env.CALENDAR_TOKEN_KEY;
    process.env.CALENDAR_TOKEN_KEY = 'outlook-unit-test-key-32-chars-min';
    const { encryptToken } = await import('./crypto');

    try {
      const mockFetch = (async (url: string, init?: RequestInit) => {
        seenRequests.push({ url: String(url), method: init?.method || 'GET' });
        if (String(url).includes('/oauth2/v2.0/token')) {
          return new Response(
            JSON.stringify({
              access_token: 'ms-access-tok',
              refresh_token: 'ms-refresh-rotated',
              scope: 'Calendars.ReadWrite offline_access',
            }),
            { status: 200 }
          );
        }
        if (String(url).includes('/calendarView/delta')) {
          return new Response(
            JSON.stringify({
              value: [
                {
                  id: 'ev-1',
                  subject: 'Sprint Planning',
                  start: { dateTime: '2026-12-16T10:00:00', timeZone: 'UTC' },
                  end: { dateTime: '2026-12-16T11:00:00', timeZone: 'UTC' },
                },
              ],
              '@odata.deltaLink':
                'https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=abc',
            }),
            { status: 200 }
          );
        }
        if (String(url).endsWith('/me/events') && init?.method === 'POST') {
          return new Response(
            JSON.stringify({
              id: 'ev-new',
              webLink: 'https://outlook.office.com/ev-new',
              onlineMeeting: { joinUrl: 'https://teams.microsoft.com/l/meetup-join/new' },
            }),
            { status: 201 }
          );
        }
        if (String(url).includes('/me/events/ev-new') && init?.method === 'PATCH') {
          return new Response(
            JSON.stringify({ id: 'ev-new', webLink: 'https://outlook.office.com/ev-new' }),
            { status: 200 }
          );
        }
        if (String(url).includes('/me/events/ev-new') && init?.method === 'DELETE') {
          return new Response(null, { status: 204 });
        }
        return new Response('Not found', { status: 404 });
      }) as unknown as typeof fetch;

      const exchanged = await exchangeOutlookCode('auth-code-1', mockFetch);
      expect(exchanged.access_token).toBe('ms-access-tok');

      const encrypted = encryptToken('initial-refresh');
      const { client, rotatedRefreshToken } = await createOutlookGraphClient(encrypted, mockFetch);
      expect(rotatedRefreshToken).toBe('ms-refresh-rotated');

      const view = await client.listCalendarView({});
      expect(view.items).toHaveLength(1);
      expect(view.nextDeltaLink).toContain('$deltatoken=abc');

      const created = await client.createEvent({
        subject: 'Design Sync',
        start: { dateTime: '2026-12-16T12:00:00', timeZone: 'UTC' },
        end: { dateTime: '2026-12-16T13:00:00', timeZone: 'UTC' },
        isOnlineMeeting: true,
      });
      expect(created.id).toBe('ev-new');
      expect(created.joinUrl).toBe('https://teams.microsoft.com/l/meetup-join/new');

      await client.patchEvent('ev-new', { subject: 'Design Sync v2' });
      await client.deleteEvent('ev-new');
      expect(seenRequests.some((r) => r.method === 'DELETE')).toBe(true);
    } finally {
      if (prevKey === undefined) delete process.env.CALENDAR_TOKEN_KEY;
      else process.env.CALENDAR_TOKEN_KEY = prevKey;
    }
  });
});
