import { randomUUID } from 'node:crypto';
import { eventBus } from './event-bus';

export type UserEvent = 'user.created' | 'user.updated' | 'user.deactivated' | 'user.removed';

/**
 * Internal user/member event used by the outbound dispatcher and automations.
 * `organizationId` scopes the fan-out: a profile edit emits once per org the
 * person belongs to, so each tenant's integrations see only their own members.
 */
export function emitUserEvent(
  event: UserEvent,
  organizationId: string,
  userId: string,
  actorId: string
): void {
  eventBus.emit('internal', {
    event,
    payload: { userId, eventId: randomUUID() },
    actorId,
    organizationId,
  });
}
