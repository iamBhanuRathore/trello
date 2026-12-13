import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/index';
import {
  calendarConnections,
  calendarEventLinks,
  cardAssignees,
  cards,
} from '../../db/schema/index';
import { errorMessage, errorStatus, httpError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { encryptToken, signState, verifyState } from './crypto';
import {
  buildOutlookAuthUrl,
  buildOutlookEventBody,
  createOutlookGraphClient,
  exchangeOutlookCode,
  fetchOutlookProfile,
  isOutlookConfigured,
  normalizeOutlookEvent,
  type OutlookGraphApi,
} from './outlook';

export const OUTLOOK_PROVIDER = 'microsoft';

export async function outlookConnectionStatus(db: Database, userId: string) {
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
    .where(
      and(
        eq(calendarConnections.userId, userId),
        eq(calendarConnections.provider, OUTLOOK_PROVIDER)
      )
    )
    .limit(1);

  return {
    configured: isOutlookConfigured(),
    connected: !!conn,
    connection: conn || null,
  };
}

export function getOutlookAuthUrlForUser(userId: string, organizationId: string): string {
  if (!isOutlookConfigured()) {
    throw httpError(503, 'Microsoft Outlook Calendar sync is not configured on this server');
  }
  return buildOutlookAuthUrl(signState({ userId, organizationId }));
}

export async function handleOutlookCallback(
  db: Database,
  code: string,
  state: string,
  fetchImpl: typeof fetch = fetch
) {
  if (!isOutlookConfigured())
    throw httpError(503, 'Microsoft Outlook Calendar sync is not configured');
  if (!code) throw httpError(400, 'Missing OAuth code');

  let identity: { userId: string; organizationId: string };
  try {
    identity = verifyState(state);
  } catch {
    throw httpError(400, 'Invalid OAuth state');
  }

  let tokens: Awaited<ReturnType<typeof exchangeOutlookCode>>;
  try {
    tokens = await exchangeOutlookCode(code, fetchImpl);
  } catch {
    throw httpError(502, 'Microsoft OAuth code exchange failed');
  }

  if (!tokens.refresh_token) {
    throw httpError(502, 'Microsoft did not return a refresh token — please grant offline_access');
  }

  const profile = await fetchOutlookProfile(tokens.access_token, fetchImpl).catch(() => ({
    id: '',
    email: '',
  }));

  const existing = await db
    .select()
    .from(calendarConnections)
    .where(
      and(
        eq(calendarConnections.userId, identity.userId),
        eq(calendarConnections.provider, OUTLOOK_PROVIDER)
      )
    )
    .limit(1);

  const values = {
    organizationId: identity.organizationId,
    userId: identity.userId,
    provider: OUTLOOK_PROVIDER,
    googleSub: profile.id || null,
    email: profile.email || null,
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

export async function disconnectOutlook(db: Database, userId: string) {
  const [conn] = await db
    .select()
    .from(calendarConnections)
    .where(
      and(
        eq(calendarConnections.userId, userId),
        eq(calendarConnections.provider, OUTLOOK_PROVIDER)
      )
    )
    .limit(1);
  if (!conn) return { success: true };

  await db.delete(calendarEventLinks).where(eq(calendarEventLinks.connectionId, conn.id));
  await db.delete(calendarConnections).where(eq(calendarConnections.id, conn.id));
  return { success: true };
}

async function requireOutlookConnection(db: Database, userId: string) {
  const [conn] = await db
    .select()
    .from(calendarConnections)
    .where(
      and(
        eq(calendarConnections.userId, userId),
        eq(calendarConnections.provider, OUTLOOK_PROVIDER)
      )
    )
    .limit(1);
  if (!conn) throw httpError(409, 'Microsoft Outlook Calendar is not connected');
  return conn;
}

async function resolveGraphClient(
  db: Database,
  conn: typeof calendarConnections.$inferSelect,
  clientOverride?: OutlookGraphApi
): Promise<OutlookGraphApi> {
  if (clientOverride) return clientOverride;
  try {
    const { client, rotatedRefreshToken } = await createOutlookGraphClient(conn.refreshToken);
    if (rotatedRefreshToken) {
      await db
        .update(calendarConnections)
        .set({ refreshToken: encryptToken(rotatedRefreshToken), updatedAt: new Date() })
        .where(eq(calendarConnections.id, conn.id));
    }
    return client;
  } catch (err: unknown) {
    const status = errorStatus(err);
    await db
      .update(calendarConnections)
      .set({ lastError: errorMessage(err).slice(0, 500), updatedAt: new Date() })
      .where(eq(calendarConnections.id, conn.id));
    if (status === 400 || status === 401) {
      throw Object.assign(
        httpError(502, 'Your Microsoft Outlook connection expired — please reconnect Outlook.'),
        { details: { code: 'OUTLOOK_REAUTH_REQUIRED' } }
      );
    }
    throw httpError(502, 'Could not connect to Microsoft Outlook Calendar');
  }
}

export async function pullOutlookEvents(
  db: Database,
  userId: string,
  opts: { from?: string; to?: string } = {},
  clientOverride?: OutlookGraphApi
) {
  const conn = await requireOutlookConnection(db, userId);
  const client = await resolveGraphClient(db, conn, clientOverride);

  const useDelta = !opts.from && !opts.to && !!conn.syncToken;
  let data: Awaited<ReturnType<OutlookGraphApi['listCalendarView']>>;
  try {
    data = await client.listCalendarView({
      from: opts.from,
      to: opts.to,
      deltaLink: useDelta ? conn.syncToken : null,
    });
  } catch (err: unknown) {
    // Delta link expired (410 Gone) -> clear syncToken and fall back to full pull once
    if (useDelta && (errorStatus(err) === 410 || (err as { status?: number })?.status === 410)) {
      await db
        .update(calendarConnections)
        .set({ syncToken: null, updatedAt: new Date() })
        .where(eq(calendarConnections.id, conn.id));
      return pullOutlookEvents(db, userId, {}, clientOverride);
    }
    await db
      .update(calendarConnections)
      .set({ lastError: errorMessage(err).slice(0, 500), updatedAt: new Date() })
      .where(eq(calendarConnections.id, conn.id));
    throw httpError(502, 'Microsoft Outlook Calendar pull failed');
  }

  await db
    .update(calendarConnections)
    .set({
      ...(data.nextDeltaLink && !opts.from && !opts.to ? { syncToken: data.nextDeltaLink } : {}),
      lastSyncAt: new Date(),
      lastError: null,
      updatedAt: new Date(),
    })
    .where(eq(calendarConnections.id, conn.id));

  const events = (data.items || [])
    .filter((e: any) => !e['@removed'] && !e.isCancelled)
    .map(normalizeOutlookEvent);

  return { events, incremental: useDelta };
}

export async function pushCardToOutlook(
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
  clientOverride?: OutlookGraphApi
): Promise<{ pushed: boolean; eventId?: string }> {
  const [conn] = await db
    .select()
    .from(calendarConnections)
    .where(
      and(
        eq(calendarConnections.id, connectionId),
        eq(calendarConnections.provider, OUTLOOK_PROVIDER)
      )
    )
    .limit(1);
  if (!conn) throw httpError(404, 'Outlook calendar connection not found');

  const body = buildOutlookEventBody(card);
  const [existing] = await db
    .select()
    .from(calendarEventLinks)
    .where(
      and(eq(calendarEventLinks.cardId, card.id), eq(calendarEventLinks.connectionId, connectionId))
    )
    .limit(1);

  const client = await resolveGraphClient(db, conn, clientOverride);

  if (!body) {
    if (existing) {
      await client.deleteEvent(existing.providerEventId).catch((err: unknown) => {
        logger.warn(
          { err: errorMessage(err), event_id: existing.providerEventId },
          'Outlook Calendar event delete failed; unlinking'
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
      const updated = await client.patchEvent(eventId, body);
      htmlUrl = updated.webLink || htmlUrl;
    } else {
      const created = await client.createEvent(body);
      eventId = created.id;
      htmlUrl = created.webLink || null;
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
    throw httpError(502, 'Microsoft Outlook Calendar push failed');
  }

  await db
    .update(calendarEventLinks)
    .set({ lastPushedAt: new Date(), htmlUrl })
    .where(
      and(eq(calendarEventLinks.cardId, card.id), eq(calendarEventLinks.connectionId, connectionId))
    );
  return { pushed: true, eventId };
}

export async function pushAllScheduledOutlook(
  db: Database,
  userId: string,
  organizationId: string,
  clientOverride?: OutlookGraphApi
): Promise<{ pushed: number; failed: number }> {
  const conn = await requireOutlookConnection(db, userId);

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
      const res = await pushCardToOutlook(db, conn.id, organizationId, card, clientOverride);
      if (res.pushed) pushed++;
    } catch {
      failed++;
    }
  }
  return { pushed, failed };
}

export async function createOutlookExternalEvent(
  db: Database,
  userId: string,
  input: {
    title: string;
    start?: string | null;
    end?: string | null;
    description?: string;
    addOnlineMeeting?: boolean;
  },
  clientOverride?: OutlookGraphApi
) {
  const conn = await requireOutlookConnection(db, userId);
  const client = await resolveGraphClient(db, conn, clientOverride);
  const title = (input.title || '').trim() || 'Untitled Meeting';

  const payload = buildOutlookEventBody({
    title,
    description: input.description,
    scheduledStart: input.start || new Date().toISOString(),
    scheduledEnd: input.end || undefined,
  });
  if (!payload) throw httpError(400, 'Invalid event dates');
  if (input.addOnlineMeeting) {
    payload.isOnlineMeeting = true;
  }

  try {
    const ev = await client.createEvent(payload);
    return {
      id: `outlook:${ev.id}`,
      externalId: ev.id,
      provider: 'outlook' as const,
      summary: title,
      start: payload.start.dateTime,
      end: payload.end.dateTime,
      allDay: !!payload.isAllDay,
      htmlLink: ev.webLink || null,
      hangoutLink: ev.joinUrl || null,
    };
  } catch {
    throw httpError(502, 'Microsoft Outlook event creation failed');
  }
}

export async function updateOutlookExternalEvent(
  db: Database,
  userId: string,
  eventId: string,
  input: { title?: string; start?: string | null; end?: string | null; addOnlineMeeting?: boolean },
  clientOverride?: OutlookGraphApi
) {
  const conn = await requireOutlookConnection(db, userId);
  const client = await resolveGraphClient(db, conn, clientOverride);
  const rawId = eventId.startsWith('outlook:') ? eventId.slice('outlook:'.length) : eventId;

  const patch: Record<string, any> = {};
  if (input.title !== undefined) patch.subject = input.title.trim() || '(No title)';
  if (input.start) {
    const s = new Date(input.start);
    const e = input.end ? new Date(input.end) : new Date(s.getTime() + 3600_000);
    patch.start = { dateTime: s.toISOString().replace('Z', ''), timeZone: 'UTC' };
    patch.end = { dateTime: e.toISOString().replace('Z', ''), timeZone: 'UTC' };
  }
  if (input.addOnlineMeeting) patch.isOnlineMeeting = true;

  try {
    const ev = await client.patchEvent(rawId, patch);
    return {
      id: `outlook:${ev.id}`,
      externalId: ev.id,
      provider: 'outlook' as const,
      htmlLink: ev.webLink || null,
      hangoutLink: ev.joinUrl || null,
    };
  } catch {
    throw httpError(502, 'Microsoft Outlook event update failed');
  }
}

export async function deleteOutlookExternalEvent(
  db: Database,
  userId: string,
  eventId: string,
  clientOverride?: OutlookGraphApi
) {
  const conn = await requireOutlookConnection(db, userId);
  const client = await resolveGraphClient(db, conn, clientOverride);
  const rawId = eventId.startsWith('outlook:') ? eventId.slice('outlook:'.length) : eventId;
  try {
    await client.deleteEvent(rawId);
  } catch {
    throw httpError(502, 'Microsoft Outlook event deletion failed');
  }
  return { success: true };
}
