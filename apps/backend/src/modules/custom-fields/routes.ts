import Elysia, { t } from 'elysia';
import { db } from '../../db/index';
import { authPlugin, requirePermission } from '../../middleware/auth';
import { handleRouteError } from '../../lib/errors';
import {
  createCustomFieldDefinition,
  deleteCustomFieldDefinition,
  listBoardCustomFields,
  setCardCustomFields,
  updateCustomFieldDefinition,
} from './service';

export const customFieldRoutes = new Elysia({ tags: ['Custom Fields'] })
  .use(authPlugin)

  // GET /v1/boards/:id/custom-fields
  .get(
    '/boards/:id/custom-fields',
    async ({ params, user, set }) => {
      try {
        return await listBoardCustomFields(db, user.organizationId, params.id);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('board.read'),
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      detail: { summary: 'List active board and org custom field definitions' },
    }
  )

  // POST /v1/boards/:id/custom-fields
  .post(
    '/boards/:id/custom-fields',
    async ({ params, body, user, set }) => {
      try {
        const created = await createCustomFieldDefinition(
          db,
          user.organizationId,
          params.id,
          body,
          user
        );
        set.status = 201;
        return created;
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('board.update'),
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      body: t.Any(),
      detail: { summary: 'Create a custom field definition on a board (or organization-wide)' },
    }
  )

  // PATCH /v1/custom-fields/:id
  .patch(
    '/custom-fields/:id',
    async ({ params, body, user, set }) => {
      try {
        return await updateCustomFieldDefinition(db, user.organizationId, params.id, body, user);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('board.update'),
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      body: t.Any(),
      detail: { summary: 'Update a custom field definition' },
    }
  )

  // DELETE /v1/custom-fields/:id
  .delete(
    '/custom-fields/:id',
    async ({ params, user, set }) => {
      try {
        return await deleteCustomFieldDefinition(db, user.organizationId, params.id, user);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('board.update'),
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      detail: { summary: 'Delete a custom field definition' },
    }
  )

  // PATCH /v1/cards/:id/custom-fields
  .patch(
    '/cards/:id/custom-fields',
    async ({ params, body, user, set }) => {
      try {
        return await setCardCustomFields(db, user.organizationId, params.id, body.values, user);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission('card.update'),
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      body: t.Object({
        values: t.Record(t.String(), t.Any()),
      }),
      detail: { summary: 'Update typed custom field values on a card' },
    }
  );
