import { Elysia } from 'elysia';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index';
import { chatChannelMembers } from '../../db/schema/index';
import { authPlugin } from '../../middleware/auth';
import { handleRouteError } from '../../lib/errors';
import { huddleStore } from './huddle.store';

export const huddleRoutes = new Elysia({ prefix: '/huddles', tags: ['Huddles'] })
  .use(authPlugin)
  .get('/active', async ({ user, set }) => {
    try {
      const rooms = huddleStore.listOrgActiveRooms(user.organizationId);
      if (rooms.length === 0) return [];

      const channelIds = rooms.filter((r) => r.scope === 'channel').map((r) => r.targetId);
      let memberChannelIds = new Set<string>();
      if (channelIds.length > 0) {
        const rows = await db
          .select({ channelId: chatChannelMembers.channelId })
          .from(chatChannelMembers)
          .where(
            and(
              eq(chatChannelMembers.userId, user.userId),
              inArray(chatChannelMembers.channelId, channelIds)
            )
          );
        memberChannelIds = new Set(rows.map((r) => r.channelId));
      }

      return rooms.filter((r) => r.scope === 'project' || memberChannelIds.has(r.targetId));
    } catch (err: unknown) {
      return handleRouteError(err, set);
    }
  });
