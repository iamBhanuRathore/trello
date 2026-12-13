import { Elysia, t } from 'elysia';
import { ORG_PERMISSIONS } from '@boardly/shared-types';
import { db } from '../../db/index';
import { handleRouteError } from '../../lib/errors';
import { authPlugin, requirePermission } from '../../middleware/auth';
import { officeStore } from './office.store';
import { getOfficeLayout, resetOfficeLayout, saveOfficeLayout } from './service';

const zoneSchema = t.Object({
  id: t.String(),
  name: t.String(),
  kind: t.Union([
    t.Literal('desk_pod'),
    t.Literal('meeting_room'),
    t.Literal('focus_lounge'),
    t.Literal('standup_stage'),
  ]),
  x: t.Number(),
  y: t.Number(),
  width: t.Number(),
  height: t.Number(),
  capacity: t.Number(),
  color: t.String(),
  huddleEnabled: t.Boolean(),
});

const deskSchema = t.Object({
  id: t.String(),
  label: t.String(),
  zoneId: t.String(),
  x: t.Number(),
  y: t.Number(),
  assignedUserId: t.Optional(t.Union([t.String(), t.Null()])),
});

export const officeRoutes = new Elysia({ prefix: '/office', tags: ['Virtual Office'] })
  .use(authPlugin)

  .get('/state', async ({ user, set }) => {
    try {
      const layout = await getOfficeLayout(db, user.organizationId);
      const occupants = officeStore.listOccupants(user.organizationId);
      return { layout, occupants };
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  })

  .put(
    '/layout',
    async ({ body, user, set }) => {
      try {
        return await saveOfficeLayout(db, user.organizationId, user.userId, body);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission(ORG_PERMISSIONS.UPDATE),
      body: t.Object({
        zones: t.Array(zoneSchema),
        desks: t.Array(deskSchema),
      }),
    }
  )

  .delete(
    '/layout',
    async ({ user, set }) => {
      try {
        return await resetOfficeLayout(db, user.organizationId);
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission(ORG_PERMISSIONS.UPDATE),
    }
  );
