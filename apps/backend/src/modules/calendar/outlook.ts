import { env } from '../../lib/env';
import { decryptToken } from './crypto';

export const OUTLOOK_SCOPES = [
  'openid',
  'profile',
  'email',
  'offline_access',
  'Calendars.ReadWrite',
  'User.Read',
];

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
const OUTLOOK_TIMEOUT_MS = 15000;

export function isOutlookConfigured(): boolean {
  return !!(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET && env.CALENDAR_TOKEN_KEY);
}

export function outlookRedirectUri(): string {
  return env.MICROSOFT_REDIRECT_URI || `${env.API_URL}/v1/calendar/outlook/callback`;
}

export function outlookTenantId(): string {
  return env.MICROSOFT_TENANT_ID || 'common';
}

export function buildOutlookAuthUrl(
  state: string,
  overrides?: { clientId?: string; redirectUri?: string; tenantId?: string }
): string {
  const tenant = overrides?.tenantId || outlookTenantId();
  const params = new URLSearchParams({
    client_id: overrides?.clientId || env.MICROSOFT_CLIENT_ID || '',
    response_type: 'code',
    redirect_uri: overrides?.redirectUri || outlookRedirectUri(),
    response_mode: 'query',
    scope: OUTLOOK_SCOPES.join(' '),
    state,
    prompt: 'select_account',
  });
  return `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize?${params.toString()}`;
}

export interface OutlookTokenResponse {
  access_token: string;
  refresh_token?: string;
  scope?: string;
}

export async function exchangeOutlookCode(
  code: string,
  fetchImpl: typeof fetch = fetch
): Promise<OutlookTokenResponse> {
  const tenant = outlookTenantId();
  const body = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID || '',
    client_secret: env.MICROSOFT_CLIENT_SECRET || '',
    code,
    redirect_uri: outlookRedirectUri(),
    grant_type: 'authorization_code',
    scope: OUTLOOK_SCOPES.join(' '),
  });

  const res = await fetchImpl(
    `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(OUTLOOK_TIMEOUT_MS),
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw Object.assign(new Error(`Microsoft OAuth exchange failed (${res.status}): ${errText}`), {
      status: res.status,
    });
  }
  return (await res.json()) as OutlookTokenResponse;
}

export async function refreshOutlookAccessToken(
  encryptedRefreshToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<OutlookTokenResponse> {
  const refreshToken = decryptToken(encryptedRefreshToken);
  const tenant = outlookTenantId();
  const body = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID || '',
    client_secret: env.MICROSOFT_CLIENT_SECRET || '',
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
    scope: OUTLOOK_SCOPES.join(' '),
  });

  const res = await fetchImpl(
    `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(OUTLOOK_TIMEOUT_MS),
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw Object.assign(new Error(`Microsoft token refresh failed (${res.status}): ${errText}`), {
      status: res.status,
    });
  }
  return (await res.json()) as OutlookTokenResponse;
}

export async function fetchOutlookProfile(
  accessToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ id: string; email: string }> {
  const res = await fetchImpl(`${GRAPH_BASE}/me?$select=id,mail,userPrincipalName`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(OUTLOOK_TIMEOUT_MS),
  });
  if (!res.ok) return { id: '', email: '' };
  const data = (await res.json()) as { id?: string; mail?: string; userPrincipalName?: string };
  return {
    id: String(data.id || ''),
    email: String(data.mail || data.userPrincipalName || ''),
  };
}

export interface OutlookGraphEventPayload {
  subject: string;
  body?: { contentType: 'text' | 'html'; content: string };
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  isAllDay?: boolean;
  isOnlineMeeting?: boolean;
}

export interface OutlookGraphApi {
  listCalendarView(params: {
    from?: string;
    to?: string;
    deltaLink?: string | null;
  }): Promise<{ items: any[]; nextDeltaLink?: string | null; rotatedRefreshToken?: string }>;
  createEvent(
    payload: OutlookGraphEventPayload
  ): Promise<{ id: string; webLink?: string | null; joinUrl?: string | null }>;
  patchEvent(
    eventId: string,
    payload: Partial<OutlookGraphEventPayload>
  ): Promise<{ id: string; webLink?: string | null; joinUrl?: string | null }>;
  deleteEvent(eventId: string): Promise<void>;
}

function normalizeGraphDate(dt?: { dateTime?: string; timeZone?: string }): string | null {
  if (!dt?.dateTime) return null;
  const raw = dt.dateTime;
  if (raw.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(raw)) return raw;
  if (dt.timeZone === 'UTC') return `${raw}Z`;
  return raw;
}

export function normalizeOutlookEvent(e: any) {
  const allDay = Boolean(e.isAllDay);
  const startRaw = normalizeGraphDate(e.start);
  const endRaw = normalizeGraphDate(e.end);

  return {
    id: `outlook:${String(e.id)}`,
    externalId: String(e.id),
    provider: 'outlook' as const,
    summary: String(e.subject || '(No title)'),
    start: allDay && startRaw ? startRaw.slice(0, 10) : startRaw,
    end: allDay && endRaw ? endRaw.slice(0, 10) : endRaw,
    allDay,
    htmlLink: e.webLink || null,
    description:
      typeof e.bodyPreview === 'string' && e.bodyPreview ? e.bodyPreview.slice(0, 500) : null,
    attendees: Array.isArray(e.attendees)
      ? e.attendees
          .map((a: any) => a?.emailAddress?.address || a?.emailAddress?.name)
          .filter(Boolean)
          .slice(0, 10)
      : [],
    location:
      typeof e.location?.displayName === 'string' && e.location.displayName
        ? e.location.displayName.slice(0, 200)
        : null,
    hangoutLink: e.onlineMeeting?.joinUrl || e.onlineMeetingUrl || null,
    organizer: e.organizer?.emailAddress?.address || e.organizer?.emailAddress?.name || null,
    recurrence: [],
  };
}

export function buildOutlookEventBody(card: {
  key?: string | null;
  title: string;
  description?: string | null;
  scheduledStart?: Date | string | null;
  scheduledEnd?: Date | string | null;
  dueDate?: Date | string | null;
}): OutlookGraphEventPayload | null {
  const start = card.scheduledStart ? new Date(card.scheduledStart) : null;
  let end = card.scheduledEnd ? new Date(card.scheduledEnd) : null;
  if (!start && card.dueDate) {
    const day = new Date(card.dueDate);
    const next = new Date(day.getTime() + 86400_000);
    return {
      subject: card.key ? `[${card.key}] ${card.title}` : card.title,
      body: { contentType: 'text', content: card.description || '' },
      start: { dateTime: `${day.toISOString().slice(0, 10)}T00:00:00`, timeZone: 'UTC' },
      end: { dateTime: `${next.toISOString().slice(0, 10)}T00:00:00`, timeZone: 'UTC' },
      isAllDay: true,
    };
  }
  if (!start) return null;
  if (!end) end = new Date(start.getTime() + 60 * 60_000);
  return {
    subject: card.key ? `[${card.key}] ${card.title}` : card.title,
    body: { contentType: 'text', content: card.description || '' },
    start: { dateTime: start.toISOString().replace('Z', ''), timeZone: 'UTC' },
    end: { dateTime: end.toISOString().replace('Z', ''), timeZone: 'UTC' },
  };
}

export async function createOutlookGraphClient(
  encryptedRefreshToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ client: OutlookGraphApi; rotatedRefreshToken?: string }> {
  const tokenRes = await refreshOutlookAccessToken(encryptedRefreshToken, fetchImpl);
  const accessToken = tokenRes.access_token;

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    Prefer: 'outlook.timezone="UTC"',
  };

  const client: OutlookGraphApi = {
    async listCalendarView({ from, to, deltaLink }) {
      let url: string;
      if (deltaLink) {
        url = deltaLink;
      } else {
        const now = new Date();
        const startDateTime = from || new Date(now.getTime() - 30 * 86400_000).toISOString();
        const endDateTime = to || new Date(now.getTime() + 60 * 86400_000).toISOString();
        const qs = new URLSearchParams({
          startDateTime,
          endDateTime,
          $top: '250',
        });
        url =
          !from && !to
            ? `${GRAPH_BASE}/me/calendarView/delta?${qs.toString()}`
            : `${GRAPH_BASE}/me/calendarView?${qs.toString()}`;
      }

      const res = await fetchImpl(url, {
        headers,
        signal: AbortSignal.timeout(OUTLOOK_TIMEOUT_MS),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw Object.assign(
          new Error(`Microsoft Graph calendarView failed (${res.status}): ${body}`),
          {
            status: res.status,
          }
        );
      }
      const data = (await res.json()) as {
        value?: any[];
        '@odata.deltaLink'?: string;
      };
      return {
        items: Array.isArray(data.value) ? data.value : [],
        nextDeltaLink: data['@odata.deltaLink'] ?? null,
        rotatedRefreshToken: tokenRes.refresh_token,
      };
    },

    async createEvent(payload) {
      const res = await fetchImpl(`${GRAPH_BASE}/me/events`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(OUTLOOK_TIMEOUT_MS),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw Object.assign(
          new Error(`Microsoft Graph createEvent failed (${res.status}): ${body}`),
          {
            status: res.status,
          }
        );
      }
      const ev = (await res.json()) as any;
      return {
        id: String(ev.id),
        webLink: ev.webLink || null,
        joinUrl: ev.onlineMeeting?.joinUrl || ev.onlineMeetingUrl || null,
      };
    },

    async patchEvent(eventId, payload) {
      const res = await fetchImpl(`${GRAPH_BASE}/me/events/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(OUTLOOK_TIMEOUT_MS),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw Object.assign(
          new Error(`Microsoft Graph patchEvent failed (${res.status}): ${body}`),
          {
            status: res.status,
          }
        );
      }
      const ev = (await res.json()) as any;
      return {
        id: String(ev.id),
        webLink: ev.webLink || null,
        joinUrl: ev.onlineMeeting?.joinUrl || ev.onlineMeetingUrl || null,
      };
    },

    async deleteEvent(eventId) {
      const res = await fetchImpl(`${GRAPH_BASE}/me/events/${encodeURIComponent(eventId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(OUTLOOK_TIMEOUT_MS),
      });
      if (!res.ok && res.status !== 404) {
        const body = await res.text().catch(() => '');
        throw Object.assign(
          new Error(`Microsoft Graph deleteEvent failed (${res.status}): ${body}`),
          {
            status: res.status,
          }
        );
      }
    },
  };

  return { client, rotatedRefreshToken: tokenRes.refresh_token };
}
