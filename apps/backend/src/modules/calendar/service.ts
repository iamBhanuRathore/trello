import { eq, and, sql, inArray } from 'drizzle-orm';
import type { Database } from '../../db/index';
import {
  calendarConnections,
  calendarEventLinks,
  cards,
  cardAssignees,
  sprints,
  phases,
  projects,
} from '../../db/schema/index';
import { eventBus } from '../../lib/event-bus';
import { logger } from '../../lib/logger';
import {
  errorMessage,
  errorCode,
  errorResponseStatus,
  errorStatus,
  httpError,
} from '../../lib/errors';
export { httpError };
import { updateCard } from '../cards/service';
import { signState, verifyState, encryptToken } from './crypto';
import {
  isGoogleConfigured,
  oauthClient,
  buildAuthUrl,
  calendarClient,
  fetchGoogleEmail,
  type CalendarApi,
} from './google';
import {
  OUTLOOK_PROVIDER,
  createOutlookExternalEvent,
  deleteOutlookExternalEvent,
  disconnectOutlook,
  getOutlookAuthUrlForUser,
  handleOutlookCallback,
  outlookConnectionStatus,
  pullOutlookEvents,
  pushAllScheduledOutlook,
  pushCardToOutlook,
  updateOutlookExternalEvent,
} from './outlook-sync';

export {
  OUTLOOK_PROVIDER,
  createOutlookExternalEvent,
  deleteOutlookExternalEvent,
  disconnectOutlook,
  getOutlookAuthUrlForUser,
  handleOutlookCallback,
  outlookConnectionStatus,
  pullOutlookEvents,
  pushAllScheduledOutlook,
  pushCardToOutlook,
  updateOutlookExternalEvent,
};

// Google has no client-side default timeout — one stalled call used to hang
// the request (and pile up on every client refetch) until it wedged the
// server. Every outbound call below goes through this 15s bound.
const GOOGLE_TIMEOUT_MS = 15000;

async function withGoogleTimeout<T>(label: string, fn: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Google API timeout after ${GOOGLE_TIMEOUT_MS}ms (${label})`)),
          GOOGLE_TIMEOUT_MS
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface NormalizedExternalEvent {
  id: string;
  provider?: 'google' | 'outlook';
  summary: string;
  start: string | null;
  end: string | null;
  allDay: boolean;
  htmlLink?: string | null;
  description?: string | null;
  attendees?: string[];
  location?: string | null;
  hangoutLink?: string | null;
  organizer?: string | null;
  recurrence?: string[];
}

// ─── Connection lifecycle ────────────────────────────────────────────────────

export async function connectionStatus(db: Database, userId: string) {
  const [conn] = await db
    .select({
      id: calendarConnections.id,
      provider: calendarConnections.provider,
      email: calendarConnections.email,
      calendarId: calendarConnections.calendarId,
      lastSyncAt: calendarConnections.lastSyncAt,
      lastError: calendarConnections.lastError,
    })
    .from(calendarConnections)
    .where(and(eq(calendarConnections.userId, userId), eq(calendarConnections.provider, 'google')))
    .limit(1);

  return {
    configured: isGoogleConfigured(),
    connected: !!conn,
    connection: conn || null,
  };
}

export function getAuthUrlForUser(userId: string, organizationId: string): string {
  if (!isGoogleConfigured()) {
    throw httpError(503, 'Google Calendar sync is not configured on this server');
  }
  return buildAuthUrl(signState({ userId, organizationId }));
}

export async function handleGoogleCallback(db: Database, code: string, state: string) {
  if (!isGoogleConfigured()) throw httpError(503, 'Google Calendar sync is not configured');
  if (!code) throw httpError(400, 'Missing OAuth code');

  let identity: { userId: string; organizationId: string };
  try {
    identity = verifyState(state);
  } catch {
    throw httpError(400, 'Invalid OAuth state');
  }

  const client = oauthClient();
  let tokens: any;
  try {
    ({ tokens } = await client.getToken(code));
  } catch {
    throw httpError(502, 'Google OAuth code exchange failed');
  }
  if (!tokens?.refresh_token) {
    throw httpError(502, 'Google did not return a refresh token — please reconnect');
  }

  client.setCredentials(tokens);
  let googleSub = '';
  let email = '';
  try {
    ({ sub: googleSub, email } = await fetchGoogleEmail(client));
  } catch {
    // Identity is best-effort; the calendar sync itself uses the refresh token.
  }

  const existing = await db
    .select()
    .from(calendarConnections)
    .where(
      and(
        eq(calendarConnections.userId, identity.userId),
        eq(calendarConnections.provider, 'google')
      )
    )
    .limit(1);

  const values = {
    organizationId: identity.organizationId,
    userId: identity.userId,
    provider: 'google',
    googleSub: googleSub || null,
    email: email || null,
    refreshToken: encryptToken(tokens.refresh_token),
    scope: tokens.scope || null,
    lastError: null as string | null,
    updatedAt: new Date(),
  };

  if (existing.length > 0) {
    const [updated] = await db
      .update(calendarConnections)
      .set({ ...values, syncToken: null })
      .where(eq(calendarConnections.id, existing[0]!.id))
      .returning({ id: calendarConnections.id, email: calendarConnections.email });
    return updated;
  }

  const [created] = await db
    .insert(calendarConnections)
    .values(values)
    .returning({ id: calendarConnections.id, email: calendarConnections.email });
  return created;
}

export async function disconnectCalendar(db: Database, userId: string) {
  const [conn] = await db
    .select()
    .from(calendarConnections)
    .where(and(eq(calendarConnections.userId, userId), eq(calendarConnections.provider, 'google')))
    .limit(1);
  if (!conn) return { success: true };

  await db.delete(calendarEventLinks).where(eq(calendarEventLinks.connectionId, conn.id));
  await db.delete(calendarConnections).where(eq(calendarConnections.id, conn.id));
  return { success: true };
}

async function requireConnection(db: Database, userId: string) {
  const [conn] = await db
    .select()
    .from(calendarConnections)
    .where(and(eq(calendarConnections.userId, userId), eq(calendarConnections.provider, 'google')))
    .limit(1);
  if (!conn) throw httpError(409, 'Google Calendar is not connected');
  return conn;
}

// ─── Pull (Google → Boardly overlay) ─────────────────────────────────────────

export async function pullExternalEvents(
  db: Database,
  userId: string,
  opts: { from?: string; to?: string } = {},
  clientOverride?: CalendarApi
): Promise<{ events: NormalizedExternalEvent[]; incremental: boolean }> {
  const conn = await requireConnection(db, userId);

  let calendar: CalendarApi;
  try {
    calendar = clientOverride || calendarClient(conn.refreshToken);
  } catch {
    throw httpError(502, 'Could not decrypt stored Google credentials — please reconnect');
  }

  // Incremental sync tokens only work without an explicit range.
  const useIncremental = !opts.from && !opts.to && !!conn.syncToken;
  const params: any = {
    calendarId: conn.calendarId,
    singleEvents: true,
    orderBy: 'startTime',
    maxResults: 250,
    conferenceDataVersion: 1,
  };
  if (useIncremental) {
    params.syncToken = conn.syncToken;
  } else {
    const now = new Date();
    params.timeMin = opts.from || new Date(now.getTime() - 30 * 86400_000).toISOString();
    params.timeMax = opts.to || new Date(now.getTime() + 60 * 86400_000).toISOString();
  }

  let data: any;
  try {
    ({ data } = await withGoogleTimeout<any>('events.list', () =>
      (calendar as any).events.list(params)
    ));
  } catch (err: unknown) {
    // Sync token expired/invalidated → fall back to a full pull once.
    if (useIncremental && (errorCode(err) === 410 || errorResponseStatus(err) === 410)) {
      return pullExternalEvents(db, userId, {}, clientOverride);
    }
    await db
      .update(calendarConnections)
      .set({ lastError: errorMessage(err).slice(0, 500), updatedAt: new Date() })
      .where(eq(calendarConnections.id, conn.id));
    throw httpError(502, 'Google Calendar pull failed');
  }

  if (data.nextSyncToken && !opts.from && !opts.to) {
    await db
      .update(calendarConnections)
      .set({ syncToken: data.nextSyncToken, updatedAt: new Date() })
      .where(eq(calendarConnections.id, conn.id));
  }
  await db
    .update(calendarConnections)
    .set({ lastSyncAt: new Date(), lastError: null, updatedAt: new Date() })
    .where(eq(calendarConnections.id, conn.id));

  const events: NormalizedExternalEvent[] = (data.items || [])
    .filter((e: any) => e.status !== 'cancelled')
    .map((e: any) => ({
      id: String(e.id),
      provider: 'google' as const,
      summary: String(e.summary || '(No title)'),
      start: e.start?.dateTime || e.start?.date || null,
      end: e.end?.dateTime || e.end?.date || null,
      allDay: !e.start?.dateTime,
      htmlLink: e.htmlLink || null,
      description: typeof e.description === 'string' ? e.description.slice(0, 500) : null,
      attendees: Array.isArray(e.attendees)
        ? e.attendees
            .map((a: any) => a?.email || a?.displayName)
            .filter(Boolean)
            .slice(0, 10)
        : [],
      location: typeof e.location === 'string' && e.location ? e.location.slice(0, 200) : null,
      hangoutLink:
        e.hangoutLink || e.conferenceData?.entryPoints?.find?.((p: any) => p?.uri)?.uri || null,
      organizer: e.organizer?.email || e.organizer?.displayName || null,
      recurrence: Array.isArray(e.recurrence) ? e.recurrence.slice(0, 5) : [],
    }));

  return { events, incremental: useIncremental };
}

// ─── Push (Boardly schedule → Google) ────────────────────────────────────────

export function buildEventBody(card: {
  key?: string | null;
  title: string;
  description?: string | null;
  scheduledStart?: Date | string | null;
  scheduledEnd?: Date | string | null;
  dueDate?: Date | string | null;
}): { summary: string; description: string; start: any; end: any } | null {
  const start = card.scheduledStart ? new Date(card.scheduledStart) : null;
  let end = card.scheduledEnd ? new Date(card.scheduledEnd) : null;
  if (!start && card.dueDate) {
    const due = new Date(card.dueDate);
    return {
      summary: `${card.key ? `[${card.key}] ` : ''}${card.title}`,
      description: (card.description || '').slice(0, 2000),
      start: { dateTime: new Date(due.getTime() - 60 * 60_000).toISOString() },
      end: { dateTime: due.toISOString() },
    };
  }
  if (!start) return null;
  if (!end || end <= start) end = new Date(start.getTime() + 60 * 60_000);
  return {
    summary: `${card.key ? `[${card.key}] ` : ''}${card.title}`,
    description: (card.description || '').slice(0, 2000),
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
  };
}

export async function pushCardToGoogle(
  db: Database,
  connectionId: string,
  organizationId: string,
  card: {
    id: string;
    key?: string | null;
    title: string;
    description?: string | null;
    scheduledStart?: Date | string | null;
    scheduledEnd?: Date | string | null;
    dueDate?: Date | string | null;
  },
  clientOverride?: CalendarApi
): Promise<{ pushed: boolean; eventId?: string }> {
  const [conn] = await db
    .select()
    .from(calendarConnections)
    .where(eq(calendarConnections.id, connectionId))
    .limit(1);
  if (!conn) throw httpError(404, 'Calendar connection not found');

  const body = buildEventBody(card);
  // No schedule and no due date → remove any previously pushed event.
  const [existing] = await db
    .select()
    .from(calendarEventLinks)
    .where(
      and(eq(calendarEventLinks.cardId, card.id), eq(calendarEventLinks.connectionId, connectionId))
    )
    .limit(1);

  const calendar = clientOverride || calendarClient(conn.refreshToken);

  if (!body) {
    if (existing) {
      await withGoogleTimeout<any>('events.delete', () =>
        (calendar as any).events.delete({
          calendarId: conn.calendarId,
          eventId: existing.providerEventId,
        })
      ).catch((err: unknown) => {
        // Stale provider id (event deleted in Google) — drop the link and let
        // the next push re-create it. Logged so a chronic 404/410 shows up.
        logger.warn(
          { err: errorMessage(err), event_id: existing.providerEventId },
          'Google Calendar event delete failed; unlinking'
        );
      });
      await db.delete(calendarEventLinks).where(eq(calendarEventLinks.id, existing.id));
    }
    return { pushed: false };
  }

  let eventId = existing?.providerEventId;
  let htmlUrl: string | null = existing?.htmlUrl || null;
  try {
    if (eventId) {
      await withGoogleTimeout<any>('events.patch', () =>
        (calendar as any).events.patch({
          calendarId: conn.calendarId,
          eventId,
          requestBody: body,
        })
      );
    } else {
      const { data } = await withGoogleTimeout<any>('events.insert', () =>
        (calendar as any).events.insert({
          calendarId: conn.calendarId,
          requestBody: { ...body, extendedProperties: { private: { boardlyCardId: card.id } } },
        })
      );
      eventId = data.id;
      htmlUrl = data.htmlLink || null;
      await db
        .insert(calendarEventLinks)
        .values({
          organizationId,
          connectionId,
          cardId: card.id,
          providerEventId: String(eventId),
          providerCalendarId: conn.calendarId,
          htmlUrl,
        })
        .onConflictDoNothing();
    }
  } catch {
    throw httpError(502, 'Google Calendar push failed');
  }

  await db
    .update(calendarEventLinks)
    .set({ lastPushedAt: new Date(), htmlUrl })
    .where(
      and(eq(calendarEventLinks.cardId, card.id), eq(calendarEventLinks.connectionId, connectionId))
    );
  return { pushed: true, eventId };
}

export async function pushAllScheduled(
  db: Database,
  userId: string,
  organizationId: string,
  clientOverride?: CalendarApi
): Promise<{ pushed: number; failed: number }> {
  const userConns = await db
    .select({ id: calendarConnections.id, provider: calendarConnections.provider })
    .from(calendarConnections)
    .where(eq(calendarConnections.userId, userId));

  if (clientOverride) {
    const googleConn = userConns.find((c) => c.provider === 'google');
    if (!googleConn) throw httpError(409, 'Google Calendar is not connected');
    return pushGoogleRows(db, googleConn.id, userId, organizationId, clientOverride);
  }

  if (userConns.length === 0) {
    throw httpError(409, 'No external calendar is connected');
  }

  let pushed = 0;
  let failed = 0;
  for (const conn of userConns) {
    if (conn.provider === 'google') {
      const res = await pushGoogleRows(db, conn.id, userId, organizationId);
      pushed += res.pushed;
      failed += res.failed;
    } else if (conn.provider === OUTLOOK_PROVIDER) {
      const res = await pushAllScheduledOutlook(db, userId, organizationId);
      pushed += res.pushed;
      failed += res.failed;
    }
  }
  return { pushed, failed };
}

async function pushGoogleRows(
  db: Database,
  connId: string,
  userId: string,
  organizationId: string,
  clientOverride?: CalendarApi
): Promise<{ pushed: number; failed: number }> {
  const rows = await db
    .select({
      id: cards.id,
      key: cards.key,
      title: cards.title,
      description: cards.description,
      scheduledStart: cards.scheduledStart,
      scheduledEnd: cards.scheduledEnd,
      dueDate: cards.dueDate,
    })
    .from(cards)
    .innerJoin(cardAssignees, eq(cardAssignees.cardId, cards.id))
    .where(
      and(
        eq(cards.organizationId, organizationId),
        eq(cardAssignees.userId, userId),
        eq(cards.isArchived, false),
        sql`${cards.scheduledStart} IS NOT NULL`
      )
    )
    .limit(200);

  let pushed = 0;
  let failed = 0;
  for (const card of rows) {
    try {
      const res = await pushCardToGoogle(db, connId, organizationId, card, clientOverride);
      if (res.pushed) pushed++;
    } catch {
      failed++;
    }
  }
  return { pushed, failed };
}

// ─── Scheduling (Boardly-side time blocks) ───────────────────────────────────

export async function scheduleCard(
  db: Database,
  cardId: string,
  organizationId: string,
  actorId: string,
  input: { start?: string | null; end?: string | null }
) {
  const [card] = await db
    .select()
    .from(cards)
    .where(and(eq(cards.id, cardId), eq(cards.organizationId, organizationId)))
    .limit(1);
  if (!card) throw httpError(404, 'Card not found');

  const start = input.start ? new Date(input.start) : null;
  const end = input.end ? new Date(input.end) : null;
  if ((input.start && isNaN(start!.getTime())) || (input.end && isNaN(end!.getTime()))) {
    throw httpError(400, 'Invalid date format — expected ISO 8601');
  }
  if (start && end && end <= start) {
    throw httpError(400, 'Scheduled end must be after scheduled start');
  }
  if (end && !start) {
    throw httpError(400, 'Scheduled end requires a scheduled start');
  }

  const updated = await updateCard(db, cardId, organizationId, {
    scheduledStart: start,
    scheduledEnd: end,
  } as any);

  // Best-effort push to all of the actor's connected calendars (Google + Outlook).
  const conns = await db
    .select()
    .from(calendarConnections)
    .where(eq(calendarConnections.userId, actorId))
    .catch(() => [] as (typeof calendarConnections.$inferSelect)[]);
  for (const conn of conns) {
    const pushPromise =
      conn.provider === OUTLOOK_PROVIDER
        ? pushCardToOutlook(db, conn.id, organizationId, {
            ...updated,
            scheduledStart: start,
            scheduledEnd: end,
          })
        : pushCardToGoogle(db, conn.id, organizationId, {
            ...updated,
            scheduledStart: start,
            scheduledEnd: end,
          });
    await pushPromise.catch((err: unknown) => {
      logger.warn(
        {
          err: errorMessage(err),
          card_id: cardId,
          calendar_connection_id: conn.id,
          provider: conn.provider,
        },
        'Best-effort Calendar push failed'
      );
    });
  }

  await eventBus.broadcast(`board:${(updated as any).listId || ''}`, 'card.scheduled', updated);
  return updated;
}

// ─── Google event writes (quick-create / reschedule / cancel) ───────────────

/**
 * Turn a Google API failure into something the user can act on.
 *
 * Every one of these used to surface as the same opaque "Google Calendar event
 * creation failed", which told the user nothing. They are not equally
 * recoverable, and the distinction matters:
 *
 *  - `invalid_grant` / 401 — the refresh token is dead. Google deactivates
 *    refresh tokens for OAuth apps left in "Testing" publishing status after 7
 *    days of inactivity, and revokes them when access is removed from the
 *    account. No retry helps; the user must reconnect. This is by far the most
 *    common cause in a long-lived dev database.
 *  - 403 / `insufficientPermissions` — the granted scopes no longer cover
 *    `calendar.events`, which only a fresh consent screen can fix.
 *  - 404 — the connected calendarId no longer exists (deleted or shared away).
 *  - our own 15s guard — transient, retry is reasonable.
 *
 * Status stays 502 on purpose. `lib/api.ts` turns any 401 into a session token
 * refresh and any 403 into a permission re-fetch, so returning the upstream
 * status would make a dead *Google* token look like a dead *Boardly* session and
 * log the user out. The machine-readable discriminator rides in `details.code`.
 */
function classifyGoogleFailure(err: unknown): {
  code: string;
  userMessage: string;
  diagnostic: string;
} {
  const status = errorResponseStatus(err);
  const upstream = (err as { response?: { data?: unknown } })?.response?.data;
  const oauthCode =
    typeof upstream === 'object' && upstream !== null && 'error' in upstream
      ? String((upstream as { error: unknown }).error)
      : '';
  // `errorMessage` yields "Unknown error" for any non-Error throw, which loses
  // the upstream OAuth code in the log for exactly the failures worth chasing.
  // Fall back to the response body before giving up.
  const diagnostic =
    oauthCode || errorMessage(err, '') || safeStringify(upstream) || 'no upstream detail';
  const reason = oauthCode || diagnostic;

  if (oauthCode === 'invalid_grant' || status === 401) {
    return {
      code: 'GOOGLE_REAUTH_REQUIRED',
      userMessage:
        'Your Google Calendar connection has expired. Reconnect Google Calendar (the icon next to your email) and try again.',
      diagnostic,
    };
  }
  if (status === 403 || /insufficientPermission|insufficientPermissions|forbidden/i.test(reason)) {
    return {
      code: 'GOOGLE_REAUTH_REQUIRED',
      userMessage:
        'Google Calendar denied this request — the granted permissions are no longer sufficient. Reconnect Google Calendar to grant access again.',
      diagnostic,
    };
  }
  if (status === 404) {
    return {
      code: 'GOOGLE_CALENDAR_NOT_FOUND',
      userMessage:
        'The Google Calendar connected to this account no longer exists. Reconnect Google Calendar and pick it again.',
      diagnostic,
    };
  }
  if (/timeout after/i.test(reason)) {
    return {
      code: 'GOOGLE_TIMEOUT',
      userMessage: 'Google Calendar did not respond in time. Wait a moment and try again.',
      diagnostic,
    };
  }
  return {
    code: 'GOOGLE_EVENT_CREATE_FAILED',
    userMessage: 'Google Calendar event creation failed. Try again, or reconnect Google Calendar.',
    diagnostic,
  };
}

/** Best-effort body dump for logs. Never throws, never reaches the client. */
function safeStringify(value: unknown): string {
  if (value === undefined || value === null) return '';
  try {
    return JSON.stringify(value).slice(0, 300);
  } catch {
    return '';
  }
}

function parseRange(start?: string | null, end?: string | null): { start: string; end: string } {
  if (!start) throw httpError(400, 'Event start is required');
  const s = new Date(start);
  if (isNaN(s.getTime())) throw httpError(400, 'Invalid date format — expected ISO 8601');
  let e = end ? new Date(end) : new Date(s.getTime() + 60 * 60_000);
  if (end && isNaN(e.getTime())) throw httpError(400, 'Invalid date format — expected ISO 8601');
  if (e <= s) e = new Date(s.getTime() + 60 * 60_000);
  return { start: s.toISOString(), end: e.toISOString() };
}

export async function createExternalEvent(
  db: Database,
  userId: string,
  input: { title: string; start?: string | null; end?: string | null; description?: string },
  clientOverride?: CalendarApi
) {
  if (!input.title?.trim()) throw httpError(400, 'Event title is required');
  const conn = await requireConnection(db, userId);
  const { start, end } = parseRange(input.start, input.end);
  const calendar = clientOverride || calendarClient(conn.refreshToken);

  let data: any;
  try {
    ({ data } = await withGoogleTimeout<any>('events.insert', () =>
      (calendar as any).events.insert({
        calendarId: conn.calendarId,
        requestBody: {
          summary: input.title.trim(),
          description: (input.description || '').slice(0, 2000),
          start: { dateTime: start },
          end: { dateTime: end },
        },
      })
    ));
  } catch (err: unknown) {
    // A bare `catch {}` here returned an undiagnosable 502: an expired refresh
    // token, a missing scope, a bad calendarId and the 15s timeout all produced
    // the same opaque message with the real cause discarded. Mirror the
    // pullExternalEvents path — log it and persist it on the connection, which
    // is also what drives the reconnect affordance in the calendar header.
    const classified = classifyGoogleFailure(err);
    const reason = classified.diagnostic.slice(0, 500);
    logger.warn(
      {
        err: reason,
        code: classified.code,
        upstream_status: errorResponseStatus(err),
        user_id: userId,
        calendar_id: conn.calendarId,
      },
      'Google Calendar event creation failed'
    );
    await db
      .update(calendarConnections)
      .set({ lastError: reason, updatedAt: new Date() })
      .where(eq(calendarConnections.id, conn.id))
      .catch((dbErr: unknown) => {
        logger.error({ err: errorMessage(dbErr) }, 'Failed to persist calendar lastError');
      });
    throw httpError(502, classified.userMessage, { code: classified.code });
  }

  await db
    .update(calendarConnections)
    .set({ lastSyncAt: new Date(), lastError: null, updatedAt: new Date() })
    .where(eq(calendarConnections.id, conn.id));
  return {
    id: String(data.id),
    summary: String(data.summary || input.title),
    start,
    end,
    allDay: false,
    htmlLink: data.htmlLink || null,
  };
}

export async function updateExternalEvent(
  db: Database,
  userId: string,
  eventId: string,
  input: { title?: string; start?: string | null; end?: string | null; addConference?: boolean },
  clientOverride?: CalendarApi
) {
  const conn = await requireConnection(db, userId);
  const patch: any = {};
  if (input.title !== undefined) {
    if (!input.title.trim()) throw httpError(400, 'Event title cannot be empty');
    patch.summary = input.title.trim();
  }
  if (input.start !== undefined || input.end !== undefined) {
    const { start, end } = parseRange(input.start, input.end);
    patch.start = { dateTime: start };
    patch.end = { dateTime: end };
  }
  if (input.addConference) {
    patch.conferenceData = {
      createRequest: {
        requestId: `${eventId}-${Date.now()}`,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    };
  }
  if (Object.keys(patch).length === 0) throw httpError(400, 'Nothing to update');
  const calendar = clientOverride || calendarClient(conn.refreshToken);

  try {
    const { data } = await withGoogleTimeout<any>('events.patch', () =>
      (calendar as any).events.patch({
        calendarId: conn.calendarId,
        eventId,
        conferenceDataVersion: 1,
        requestBody: patch,
      })
    );
    const hangoutLink =
      (data as any)?.hangoutLink ||
      (data as any)?.conferenceData?.entryPoints?.find?.((p: any) => p?.uri)?.uri ||
      null;
    return { success: true as const, hangoutLink };
  } catch {
    throw httpError(502, 'Google Calendar event update failed');
  }
}

export async function deleteExternalEvent(
  db: Database,
  userId: string,
  eventId: string,
  clientOverride?: CalendarApi
) {
  const conn = await requireConnection(db, userId);
  const calendar = clientOverride || calendarClient(conn.refreshToken);
  try {
    await withGoogleTimeout<any>('events.delete', () =>
      (calendar as any).events.delete({ calendarId: conn.calendarId, eventId })
    );
  } catch {
    throw httpError(502, 'Google Calendar event deletion failed');
  }
  return { success: true };
}

// ─── Merged feed (tasks + sprints + phases + Google) ─────────────────────────

export async function getCalendarFeed(
  db: Database,
  organizationId: string,
  userId: string,
  opts: { from?: string; to?: string } = {},
  clientOverride?: CalendarApi
) {
  const now = new Date();
  const from = opts.from ? new Date(opts.from) : new Date(now.getTime() - 30 * 86400_000);
  const to = opts.to ? new Date(opts.to) : new Date(now.getTime() + 60 * 86400_000);

  const myCards = await db
    .select({
      id: cards.id,
      key: cards.key,
      title: cards.title,
      dueDate: cards.dueDate,
      scheduledStart: cards.scheduledStart,
      scheduledEnd: cards.scheduledEnd,
      stageId: cards.stageId,
      listId: cards.listId,
    })
    .from(cards)
    .innerJoin(cardAssignees, eq(cardAssignees.cardId, cards.id))
    .where(
      and(
        eq(cards.organizationId, organizationId),
        eq(cardAssignees.userId, userId),
        eq(cards.isArchived, false)
      )
    )
    .limit(500);

  // Pushed-event URLs for the user's own connections (Open-in-Google / Open-in-Outlook).
  const userConns = await db
    .select({ id: calendarConnections.id, provider: calendarConnections.provider })
    .from(calendarConnections)
    .where(eq(calendarConnections.userId, userId));
  const connIds = userConns.map((c) => c.id);
  const providerByConnId = new Map(userConns.map((c) => [c.id, c.provider]));
  const pushedGoogleUrls = new Map<string, string>();
  const pushedOutlookUrls = new Map<string, string>();
  if (connIds.length > 0) {
    const linkRows = await db
      .select({
        cardId: calendarEventLinks.cardId,
        connectionId: calendarEventLinks.connectionId,
        htmlUrl: calendarEventLinks.htmlUrl,
      })
      .from(calendarEventLinks)
      .where(inArray(calendarEventLinks.connectionId, connIds));
    for (const r of linkRows) {
      if (!r.htmlUrl) continue;
      if (providerByConnId.get(r.connectionId) === OUTLOOK_PROVIDER) {
        pushedOutlookUrls.set(r.cardId, r.htmlUrl);
      } else {
        pushedGoogleUrls.set(r.cardId, r.htmlUrl);
      }
    }
  }

  const blocks = myCards
    .filter((c) => c.scheduledStart)
    .map((c) => ({
      kind: 'task' as const,
      id: c.id,
      key: c.key,
      title: c.title,
      start: c.scheduledStart,
      end: c.scheduledEnd,
      stageId: c.stageId,
      listId: c.listId,
      googleUrl: pushedGoogleUrls.get(c.id) || null,
      outlookUrl: pushedOutlookUrls.get(c.id) || null,
    }));

  const dueDates = myCards
    .filter((c) => c.dueDate && new Date(c.dueDate) >= from && new Date(c.dueDate) <= to)
    .map((c) => ({
      kind: 'due' as const,
      id: c.id,
      key: c.key,
      title: c.title,
      start: c.dueDate,
    }));

  const unscheduled = myCards
    .filter((c) => !c.scheduledStart)
    .sort((a, b) => {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    })
    .slice(0, 50)
    .map((c) => ({ id: c.id, key: c.key, title: c.title, dueDate: c.dueDate }));

  const orgProjectIds = db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.organizationId, organizationId));

  const sprintRows = await db
    .select({
      id: sprints.id,
      name: sprints.name,
      status: sprints.status,
      startDate: sprints.startDate,
      endDate: sprints.endDate,
      projectId: sprints.projectId,
    })
    .from(sprints)
    .where(sql`${sprints.projectId} IN ${orgProjectIds}`);

  const sprintsOverlay = sprintRows
    .filter((s) => new Date(s.endDate) >= from && new Date(s.startDate) <= to)
    .map((s) => ({
      kind: 'sprint' as const,
      id: s.id,
      name: s.name,
      status: s.status,
      start: s.startDate,
      end: s.endDate,
      projectId: s.projectId,
    }));

  const phaseRows = await db
    .select({
      id: phases.id,
      name: phases.name,
      status: phases.status,
      startDate: phases.startDate,
      endDate: phases.endDate,
      projectId: phases.projectId,
    })
    .from(phases)
    .where(sql`${phases.projectId} IN ${orgProjectIds}`);

  const milestones = phaseRows
    .filter(
      (p) => p.startDate && p.endDate && new Date(p.endDate) >= from && new Date(p.startDate) <= to
    )
    .map((p) => ({
      kind: 'milestone' as const,
      id: p.id,
      name: p.name,
      status: p.status,
      start: p.startDate,
      end: p.endDate,
      projectId: p.projectId,
    }));

  const external: NormalizedExternalEvent[] = [];
  const externalErrors: string[] = [];
  const hasGoogle = userConns.some((c) => c.provider === 'google');
  const hasOutlook = userConns.some((c) => c.provider === OUTLOOK_PROVIDER);

  if (hasGoogle || clientOverride) {
    try {
      const gRes = await pullExternalEvents(
        db,
        userId,
        { from: from.toISOString(), to: to.toISOString() },
        clientOverride
      );
      external.push(...gRes.events);
    } catch (err: unknown) {
      if (errorStatus(err) !== 409) externalErrors.push(errorMessage(err, 'Google pull failed'));
    }
  }

  if (hasOutlook && !clientOverride) {
    try {
      const oRes = await pullOutlookEvents(db, userId, {
        from: from.toISOString(),
        to: to.toISOString(),
      });
      external.push(...oRes.events);
    } catch (err: unknown) {
      if (errorStatus(err) !== 409) externalErrors.push(errorMessage(err, 'Outlook pull failed'));
    }
  }

  return {
    blocks,
    dueDates,
    unscheduled,
    sprints: sprintsOverlay,
    milestones,
    external,
    externalError: externalErrors.length > 0 ? externalErrors.join(' · ') : null,
  };
}
