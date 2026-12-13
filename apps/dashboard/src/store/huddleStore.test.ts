import { describe, it, expect, beforeEach } from 'bun:test';
import { huddleRoomId } from '@boardly/shared-types';
import { useHuddleStore } from './huddleStore';

describe('useHuddleStore', () => {
  beforeEach(() => {
    useHuddleStore.getState().leaveHuddle();
    useHuddleStore.getState().setOrgRooms([]);
  });

  it('starts a huddle, toggles minimized overlay state, and clears on leave', () => {
    const store = useHuddleStore.getState();
    store.startOrJoinHuddle({ scope: 'project', targetId: 'p-1', title: 'Sprint Standup' });

    let state = useHuddleStore.getState();
    expect(state.target?.targetId).toBe('p-1');
    expect(state.connectionStatus).toBe('connecting');
    expect(state.isMinimized).toBe(false);

    state.toggleMinimized();
    expect(useHuddleStore.getState().isMinimized).toBe(true);

    // Re-clicking trigger on the same room expands instead of resetting state
    useHuddleStore.getState().startOrJoinHuddle({
      scope: 'project',
      targetId: 'p-1',
      title: 'Sprint Standup',
    });
    expect(useHuddleStore.getState().isMinimized).toBe(false);

    useHuddleStore.getState().leaveHuddle();
    state = useHuddleStore.getState();
    expect(state.target).toBeNull();
    expect(state.connectionStatus).toBe('idle');
  });

  it('tracks and prunes active org huddle rooms', () => {
    const roomId = huddleRoomId('channel', 'c-1');
    useHuddleStore.getState().upsertOrgRoom({
      roomId,
      scope: 'channel',
      targetId: 'c-1',
      title: 'general',
      organizationId: 'org-1',
      startedAt: 1000,
      participants: [
        {
          userId: 'u-1',
          name: 'Alex',
          isMuted: true,
          isVideoOn: false,
          isScreenSharing: false,
          joinedAt: 1000,
        },
      ],
    });
    expect(useHuddleStore.getState().activeOrgRooms[roomId]?.participants).toHaveLength(1);

    // Empty participants list removes the room from activeOrgRooms
    useHuddleStore.getState().upsertOrgRoom({
      roomId,
      scope: 'channel',
      targetId: 'c-1',
      title: 'general',
      organizationId: 'org-1',
      startedAt: 1000,
      participants: [],
    });
    expect(useHuddleStore.getState().activeOrgRooms[roomId]).toBeUndefined();
  });
});
