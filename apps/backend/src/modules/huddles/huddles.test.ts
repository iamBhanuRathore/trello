import { describe, it, expect, beforeEach } from 'bun:test';
import { huddleStore } from './huddle.store';
import { handleHuddleSocketAction, handleHuddleDisconnect } from './huddles.gateway';
import { eventBus } from '../../lib/event-bus';

describe('HuddleRoomRegistry & WebRTC signaling gateway', () => {
  beforeEach(() => {
    huddleStore.resetForTests();
  });

  it('tracks participants across join, media_state, and disconnect eviction', async () => {
    const wsA = { data: { userId: 'u-1', organizationId: 'org-1' } };
    const wsB = { data: { userId: 'u-2', organizationId: 'org-1' } };

    const s1 = huddleStore.joinRoom({
      scope: 'project',
      targetId: 'proj-1',
      organizationId: 'org-1',
      title: 'Platform Standup',
      participant: {
        userId: 'u-1',
        name: 'Alex',
        isMuted: false,
        isVideoOn: false,
        isScreenSharing: false,
        joinedAt: 100,
      },
      socket: wsA,
    });
    expect(s1.participants).toHaveLength(1);
    expect(s1.roomId).toBe('project:proj-1');

    const s2 = huddleStore.joinRoom({
      scope: 'project',
      targetId: 'proj-1',
      organizationId: 'org-1',
      title: 'Platform Standup',
      participant: {
        userId: 'u-2',
        name: 'Elena',
        isMuted: true,
        isVideoOn: true,
        isScreenSharing: false,
        joinedAt: 200,
      },
      socket: wsB,
    });
    expect(s2.participants).toHaveLength(2);

    const s3 = huddleStore.updateMediaState('project:proj-1', 'u-1', { isScreenSharing: true });
    expect(s3?.participants.find((p) => p.userId === 'u-1')?.isScreenSharing).toBe(true);
    expect(huddleStore.listOrgActiveRooms('org-1')).toHaveLength(1);
    expect(huddleStore.listOrgActiveRooms('org-2')).toHaveLength(0);

    await handleHuddleDisconnect(wsA);
    expect(huddleStore.getRoom('project:proj-1')?.participants.map((p) => p.userId)).toEqual([
      'u-2',
    ]);

    await handleHuddleDisconnect(wsB);
    expect(huddleStore.getRoom('project:proj-1')).toBeNull();
  });

  it('relays WebRTC signals only between verified co-participants in the same org', async () => {
    const wsA = { data: { userId: 'u-1', organizationId: 'org-1' } };
    const wsB = { data: { userId: 'u-2', organizationId: 'org-1' } };
    const wsOutsider = { data: { userId: 'u-3', organizationId: 'org-1' } };

    huddleStore.joinRoom({
      scope: 'channel',
      targetId: 'ch-1',
      organizationId: 'org-1',
      title: 'general',
      participant: {
        userId: 'u-1',
        name: 'Alex',
        isMuted: true,
        isVideoOn: false,
        isScreenSharing: false,
        joinedAt: 1,
      },
      socket: wsA,
    });
    huddleStore.joinRoom({
      scope: 'channel',
      targetId: 'ch-1',
      organizationId: 'org-1',
      title: 'general',
      participant: {
        userId: 'u-2',
        name: 'Elena',
        isMuted: true,
        isVideoOn: false,
        isScreenSharing: false,
        joinedAt: 2,
      },
      socket: wsB,
    });

    const delivered: Array<{ topic: string; event: string; payload: any }> = [];
    const listener = (msg: any) => delivered.push(msg);
    eventBus.on('broadcast', listener);

    try {
      // Valid peer-to-peer signal inside room
      await handleHuddleSocketAction(
        wsA,
        {
          action: 'huddle:signal',
          roomId: 'channel:ch-1',
          toUserId: 'u-2',
          kind: 'offer',
          data: { sdp: 'v=0...' },
        },
        {} as any
      );
      expect(delivered).toHaveLength(1);
      expect(delivered[0]!.topic).toBe('user:inbox:u-2');
      expect(delivered[0]!.event).toBe('huddle:signal');
      expect(delivered[0]!.payload.fromUserId).toBe('u-1');

      // Outsider not in room cannot spoof or target participants
      await handleHuddleSocketAction(
        wsOutsider,
        {
          action: 'huddle:signal',
          roomId: 'channel:ch-1',
          toUserId: 'u-2',
          kind: 'offer',
          data: { sdp: 'evil' },
        },
        {} as any
      );
      expect(delivered).toHaveLength(1);
    } finally {
      eventBus.off('broadcast', listener);
    }
  });
});
