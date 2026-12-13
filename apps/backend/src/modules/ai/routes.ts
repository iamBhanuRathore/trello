import { Elysia, t } from 'elysia';
import { CARD_PERMISSIONS, PROJECT_PERMISSIONS } from '@boardly/shared-types';
import { db } from '../../db/index';
import { handleRouteError } from '../../lib/errors';
import { authPlugin, requirePermission } from '../../middleware/auth';
import {
  forecastProjectVelocity,
  generatePrDescription,
  getAiCopilotStatus,
  summarizeCard,
} from './service';

export const aiRoutes = new Elysia({ prefix: '/ai', tags: ['AI Copilot'] })
  .use(authPlugin)

  .get('/status', async () => {
    return getAiCopilotStatus();
  })

  .post(
    '/cards/:cardId/summarize',
    async ({ params: { cardId }, user, set }) => {
      try {
        return await summarizeCard(db, cardId, user.organizationId, {
          userId: user.userId,
          isPlatformAdmin: user.isPlatformAdmin,
        });
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission(CARD_PERMISSIONS.READ),
      params: t.Object({ cardId: t.String() }),
    }
  )

  .post(
    '/cards/:cardId/pr-description',
    async ({ params: { cardId }, body, user, set }) => {
      try {
        return await generatePrDescription(
          db,
          cardId,
          user.organizationId,
          {
            userId: user.userId,
            isPlatformAdmin: user.isPlatformAdmin,
          },
          {
            baseBranch: body?.baseBranch,
            tone: body?.tone,
          }
        );
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission(CARD_PERMISSIONS.READ),
      params: t.Object({ cardId: t.String() }),
      body: t.Optional(
        t.Object({
          baseBranch: t.Optional(t.String({ maxLength: 120 })),
          tone: t.Optional(t.Union([t.Literal('concise'), t.Literal('detailed')])),
        })
      ),
    }
  )

  .post(
    '/projects/:projectId/velocity-forecast',
    async ({ params: { projectId }, body, user, set }) => {
      try {
        return await forecastProjectVelocity(
          db,
          projectId,
          user.organizationId,
          body?.targetBacklogPoints
        );
      } catch (err: unknown) {
        return handleRouteError(err, set);
      }
    },
    {
      beforeHandle: requirePermission(PROJECT_PERMISSIONS.READ_REPORTS),
      params: t.Object({ projectId: t.String() }),
      body: t.Optional(
        t.Object({
          targetBacklogPoints: t.Optional(t.Number({ minimum: 0, maximum: 100000 })),
        })
      ),
    }
  );
