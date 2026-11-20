import { Elysia, t } from 'elysia';
import { db } from '../../db/index';
import { apiKeyAuth, requireApiScope } from './api-key-auth';
import { pickAllowed, readFields, validateWriteBody, writeFields } from './serializers';
import {
  publicGetUser,
  publicListUsers,
  publicUpdateUser,
  publicUpsertUser,
} from './users-service';

/**
 * /v1/public/users — directory sync for identity providers, HRIS and CRMs.
 *
 * POST is an upsert by email (201 create / 200 update) so a scheduled job can
 * post the same roster repeatedly without tracking IDs. PATCH never changes the
 * email: identity is the address that was matched on create.
 */
export const publicUserRoutes = new Elysia({ tags: ['Public API'] })
  .use(apiKeyAuth)

  .get(
    '/public/users',
    async ({ apiKey, query, set }) => {
      const rows = await publicListUsers(db, apiKey.organizationId, query);
      const allowed = readFields('users', apiKey.moduleScopes);
      set.headers['X-Total-Count'] = String(rows.length);
      return rows.map((row) => pickAllowed(row, allowed));
    },
    {
      beforeHandle: requireApiScope('users', 'read'),
      query: t.Object({
        email: t.Optional(t.String()),
        role: t.Optional(t.String()),
        status: t.Optional(t.String()),
        updatedSince: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
      }),
    }
  )

  .get(
    '/public/users/:id',
    async ({ apiKey, params }) => {
      const row = await publicGetUser(db, apiKey.organizationId, params.id);
      return pickAllowed(row, readFields('users', apiKey.moduleScopes));
    },
    { beforeHandle: requireApiScope('users', 'read') }
  )

  .post(
    '/public/users',
    async ({ apiKey, body, set }) => {
      const input = validateWriteBody(
        'users',
        body,
        writeFields('users', apiKey.moduleScopes),
        'create'
      );
      const result = await publicUpsertUser(db, apiKey.organizationId, input);
      set.status = result.created ? 201 : 200;
      return pickAllowed(result.user, readFields('users', apiKey.moduleScopes));
    },
    { beforeHandle: requireApiScope('users', 'write'), body: t.Any() }
  )

  .patch(
    '/public/users/:id',
    async ({ apiKey, params, body }) => {
      const input = validateWriteBody(
        'users',
        body,
        writeFields('users', apiKey.moduleScopes),
        'update'
      );
      const row = await publicUpdateUser(db, apiKey.organizationId, params.id, input);
      return pickAllowed(row, readFields('users', apiKey.moduleScopes));
    },
    { beforeHandle: requireApiScope('users', 'write'), body: t.Any() }
  );
