import { Elysia, t } from 'elysia';
import { db } from '../../db/index';
import { authPlugin, requirePermission } from '../../middleware/auth';
import { handleRouteError, errorMessage } from '../../lib/errors';
import { env } from '../../lib/env';
import {
  connectionStatus,
  getAuthUrlForUser,
  handleGoogleCallback,
  disconnectCalendar,
  pullExternalEvents,
  pushAllScheduled,
  scheduleCard,
  getCalendarFeed,
  createExternalEvent,
  updateExternalEvent,
  deleteExternalEvent,
  outlookConnectionStatus,
  getOutlookAuthUrlForUser,
  handleOutlookCallback,
  disconnectOutlook,
  pullOutlookEvents,
  createOutlookExternalEvent,
  updateOutlookExternalEvent,
  deleteOutlookExternalEvent,
} from './service';

export const calendarRoutes = new Elysia({ prefix: '/calendar', tags: ['Calendar'] })
  .use(authPlugin)

  // GET /v1/calendar/google/status - Connection state for current user
  .get('/google/status', async ({ user, set }) => {
    try {
      return await connectionStatus(db, user.userId);
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })

  // GET /v1/calendar/google/auth-url - Start OAuth connect flow
  .get('/google/auth-url', async ({ user, set }) => {
    try {
      return { url: getAuthUrlForUser(user.userId, user.organizationId) };
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })

  // DELETE /v1/calendar/google - Disconnect + remove pushed-event links
  .delete('/google', async ({ user, set }) => {
    try {
      return await disconnectCalendar(db, user.userId);
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })

  // ── Microsoft Outlook Calendar ──
  .get('/outlook/status', async ({ user, set }) => {
    try {
      return await outlookConnectionStatus(db, user.userId);
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })
  .get('/outlook/auth-url', async ({ user, set }) => {
    try {
      return { url: getOutlookAuthUrlForUser(user.userId, user.organizationId) };
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })
  .delete('/outlook', async ({ user, set }) => {
    try {
      return await disconnectOutlook(db, user.userId);
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })
  .post('/outlook/sync/pull', async ({ user, set }) => {
    try {
      return await pullOutlookEvents(db, user.userId);
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })
  .post(
    '/outlook/events',
    async ({ body, user, set }) => {
      try {
        return await createOutlookExternalEvent(db, user.userId, body);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      body: t.Object({
        title: t.String(),
        start: t.Optional(t.Union([t.String(), t.Null()])),
        end: t.Optional(t.Union([t.String(), t.Null()])),
        description: t.Optional(t.String()),
        addOnlineMeeting: t.Optional(t.Boolean()),
      }),
    }
  )
  .patch(
    '/outlook/events/:eventId',
    async ({ params: { eventId }, body, user, set }) => {
      try {
        return await updateOutlookExternalEvent(db, user.userId, eventId, body);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      params: t.Object({ eventId: t.String() }),
      body: t.Object({
        title: t.Optional(t.String()),
        start: t.Optional(t.Union([t.String(), t.Null()])),
        end: t.Optional(t.Union([t.String(), t.Null()])),
        addOnlineMeeting: t.Optional(t.Boolean()),
      }),
    }
  )
  .delete(
    '/outlook/events/:eventId',
    async ({ params: { eventId }, user, set }) => {
      try {
        return await deleteOutlookExternalEvent(db, user.userId, eventId);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    { params: t.Object({ eventId: t.String() }) }
  )

  // GET /v1/calendar/events - Merged feed (tasks, sprints, milestones, Google)
  .get(
    '/events',
    async ({ query, user, set }) => {
      try {
        return await getCalendarFeed(db, user.organizationId, user.userId, {
          from: query.from,
          to: query.to,
        });
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      query: t.Object({
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
      }),
    }
  )

  // POST /v1/calendar/sync/pull - Pull connected external events (Google + Outlook)
  .post('/sync/pull', async ({ user, set }) => {
    try {
      const [gStatus, oStatus] = await Promise.all([
        connectionStatus(db, user.userId),
        outlookConnectionStatus(db, user.userId),
      ]);
      const events: any[] = [];
      let incremental = false;
      if (gStatus.connected) {
        const gRes = await pullExternalEvents(db, user.userId);
        events.push(...gRes.events);
        incremental = gRes.incremental;
      }
      if (oStatus.connected) {
        const oRes = await pullOutlookEvents(db, user.userId);
        events.push(...oRes.events);
        incremental = incremental || oRes.incremental;
      }
      if (!gStatus.connected && !oStatus.connected) {
        return await pullExternalEvents(db, user.userId);
      }
      return { events, incremental };
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })

  // POST /v1/calendar/sync/push - Push my scheduled tasks to Google
  .post('/sync/push', async ({ user, set }) => {
    try {
      return await pushAllScheduled(db, user.userId, user.organizationId);
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })

  // POST /v1/calendar/google/events - Quick-create a Google meeting
  .post(
    '/google/events',
    async ({ body, user, set }) => {
      try {
        return await createExternalEvent(db, user.userId, body);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      body: t.Object({
        title: t.String(),
        start: t.Optional(t.Union([t.String(), t.Null()])),
        end: t.Optional(t.Union([t.String(), t.Null()])),
        description: t.Optional(t.String()),
      }),
    }
  )

  // PATCH /v1/calendar/google/events/:eventId - Reschedule/rename a Google meeting
  .patch(
    '/google/events/:eventId',
    async ({ params: { eventId }, body, user, set }) => {
      try {
        return await updateExternalEvent(db, user.userId, eventId, body);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      params: t.Object({ eventId: t.String() }),
      body: t.Object({
        title: t.Optional(t.String()),
        start: t.Optional(t.Union([t.String(), t.Null()])),
        end: t.Optional(t.Union([t.String(), t.Null()])),
        addConference: t.Optional(t.Boolean()),
      }),
    }
  )

  // DELETE /v1/calendar/google/events/:eventId - Cancel a Google meeting
  .delete(
    '/google/events/:eventId',
    async ({ params: { eventId }, user, set }) => {
      try {
        return await deleteExternalEvent(db, user.userId, eventId);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      params: t.Object({ eventId: t.String() }),
    }
  )

  // PATCH /v1/calendar/cards/:id/schedule - Time-block a task
  .patch(
    '/cards/:id/schedule',
    async ({ params: { id }, body, user, set }) => {
      try {
        return await scheduleCard(db, id, user.organizationId, user.userId, body);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('card.update'),
      params: t.Object({ id: t.String() }),
      body: t.Object({
        start: t.Optional(t.Union([t.String(), t.Null()])),
        end: t.Optional(t.Union([t.String(), t.Null()])),
      }),
    }
  );

/**
 * Public OAuth redirect target. Browser redirects carry no Bearer token,
 * so this MUST stay outside authPlugin — the HMAC-bound `state` param
 * already identifies the initiating user. Google errors (e.g.
 * access_denied, redirect_uri_mismatch) arrive without a `code` and are
 * forwarded to the dashboard as ?error= for display.
 */
export const calendarCallbackRoutes = new Elysia({ prefix: '/calendar', tags: ['Calendar'] })
  .get(
    '/google/callback',
    async ({ query, set }) => {
      if (query.error) {
        const message = encodeURIComponent(
          query.error_description || query.error || 'Google authorization failed'
        );
        set.status = 302;
        set.headers['location'] = `${env.DASHBOARD_URL.split(',')[0]}/calendar?error=${message}`;
        return 'Authorization failed — redirecting to Boardly…';
      }
      try {
        await handleGoogleCallback(db, query.code || '', query.state || '');
        set.status = 302;
        set.headers['location'] = `${env.DASHBOARD_URL.split(',')[0]}/calendar?connected=1`;
        return 'Connected — redirecting to Boardly…';
      } catch (err: unknown) {
        const message = encodeURIComponent(errorMessage(err, 'Calendar connect failed'));
        set.status = 302;
        set.headers['location'] = `${env.DASHBOARD_URL.split(',')[0]}/calendar?error=${message}`;
        return 'Connection failed — redirecting to Boardly…';
      }
    },
    {
      query: t.Object({
        code: t.Optional(t.String()),
        state: t.Optional(t.String()),
        error: t.Optional(t.String()),
        error_description: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/outlook/callback',
    async ({ query, set }) => {
      if (query.error) {
        const message = encodeURIComponent(
          query.error_description || query.error || 'Microsoft Outlook authorization failed'
        );
        set.status = 302;
        set.headers['location'] = `${env.DASHBOARD_URL.split(',')[0]}/calendar?error=${message}`;
        return 'Authorization failed — redirecting to Boardly…';
      }
      try {
        await handleOutlookCallback(db, query.code || '', query.state || '');
        set.status = 302;
        set.headers['location'] = `${env.DASHBOARD_URL.split(',')[0]}/calendar?outlook=connected`;
        return 'Connected — redirecting to Boardly…';
      } catch (err: unknown) {
        const message = encodeURIComponent(errorMessage(err, 'Outlook connect failed'));
        set.status = 302;
        set.headers['location'] = `${env.DASHBOARD_URL.split(',')[0]}/calendar?error=${message}`;
        return 'Connection failed — redirecting to Boardly…';
      }
    },
    {
      query: t.Object({
        code: t.Optional(t.String()),
        state: t.Optional(t.String()),
        error: t.Optional(t.String()),
        error_description: t.Optional(t.String()),
      }),
    }
  );
