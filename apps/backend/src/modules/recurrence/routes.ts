import Elysia, { t } from 'elysia';
import { db } from '../../db/index';
import { handleRouteError } from '../../lib/errors';
import { authPlugin, requirePermission } from '../../middleware/auth';
import {
  deleteCardRecurrence,
  getCardRecurrence,
  triggerCardRecurrenceNow,
  upsertCardRecurrence,
} from './service';

export const recurrenceRoutes = new Elysia({ tags: ['Recurrence'] })
  .use(authPlugin)

  // GET /v1/cards/:id/recurrence
  .get(
    '/cards/:id/recurrence',
    async ({ params, user, set }) => {
      try {
        return await getCardRecurrence(db, user.organizationId, params.id, user);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('card.read'),
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      detail: { summary: 'Get recurring schedule / on-completion rule for a card' },
    }
  )

  // PUT /v1/cards/:id/recurrence
  .put(
    '/cards/:id/recurrence',
    async ({ params, body, user, set }) => {
      try {
        return await upsertCardRecurrence(db, user.organizationId, params.id, body, user);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('card.update'),
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      body: t.Any(),
      detail: { summary: 'Create or update recurring task rule for a card' },
    }
  )

  // POST /v1/cards/:id/recurrence/trigger
  .post(
    '/cards/:id/recurrence/trigger',
    async ({ params, user, set }) => {
      try {
        const spawned = await triggerCardRecurrenceNow(db, user.organizationId, params.id, user);
        set.status = 201;
        return spawned;
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('card.create'),
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      detail: { summary: 'Manually spawn the next recurring task occurrence immediately' },
    }
  )

  // DELETE /v1/cards/:id/recurrence
  .delete(
    '/cards/:id/recurrence',
    async ({ params, user, set }) => {
      try {
        return await deleteCardRecurrence(db, user.organizationId, params.id, user);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('card.update'),
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      detail: { summary: 'Remove recurring task rule from a card' },
    }
  );
