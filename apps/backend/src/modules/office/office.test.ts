import { describe, it, expect, beforeEach } from 'bun:test';
import {
  DEFAULT_OFFICE_DESKS,
  DEFAULT_OFFICE_ZONES,
  resolveZoneForPoint,
} from '@boardly/shared-types';
import { officeStore } from './office.store';
import { handleOfficeDisconnect } from './office.gateway';
import { eventBus } from '../../lib/event-bus';

describe('OfficeRoomRegistry & gateway disconnect/spatial rules', () => {
  beforeEach(() => {
    officeStore.resetForTests();
  });

  it('tracks join, movement, occupied-desk collision, status updates, and ws.data disconnect eviction', async () => {
    const wsDataA = { userId: 'u-1', organizationId: 'org-1' };
    const wsWrapperA1 = { data: wsDataA };
    const wsWrapperA2 = { data: wsDataA }; // Elysia per-event wrapper shares .data identity
    const wsB = { data: { userId: 'u-2', organizationId: 'org-1' } };

    const afterJoinA = officeStore.joinOffice(
      'org-1',
      {
        userId: 'u-1',
        name: 'Alex',
        x: 112,
        y: 120,
        deskId: 'desk-e1',
        zoneId: 'eng-pod',
        status: 'available',
        customNote: '',
        updatedAt: 100,
      },
      wsWrapperA1
    );
    expect(afterJoinA).toHaveLength(1);
    expect(officeStore.hasOccupant('org-1', 'u-1')).toBe(true);

    officeStore.joinOffice(
      'org-1',
      {
        userId: 'u-2',
        name: 'Sam',
        x: 790,
        y: 430,
        deskId: null,
        zoneId: 'focus-lounge',
        status: 'available',
        customNote: '',
        updatedAt: 101,
      },
      wsB
    );

    // Collision guard: Sam cannot sit at occupied desk-e1
    const blocked = officeStore.moveOccupant('org-1', 'u-2', {
      x: 112,
      y: 120,
      deskId: 'desk-e1',
      zoneId: 'eng-pod',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain('occupied');

    // Sam sits cleanly at unoccupied desk-e2
    const sat = officeStore.moveOccupant('org-1', 'u-2', {
      x: 256,
      y: 120,
      deskId: 'desk-e2',
      zoneId: 'eng-pod',
    });
    expect(sat.ok).toBe(true);

    // Status + note update (bounded to 80 chars)
    const statusList = officeStore.updateStatus(
      'org-1',
      'u-2',
      'deep_focus',
      'Heads down on migration'
    );
    const sam = statusList.find((o) => o.userId === 'u-2');
    expect(sam?.status).toBe('deep_focus');
    expect(sam?.customNote).toBe('Heads down on migration');

    // Disconnect via a different Elysia wrapper sharing ws.data must evict Alex and broadcast
    const broadcasts: { topic: string; event: string; payload: any }[] = [];
    const listener = (b: { topic: string; event: string; payload: any }) => broadcasts.push(b);
    eventBus.on('broadcast', listener);

    await handleOfficeDisconnect(wsWrapperA2);
    eventBus.off('broadcast', listener);

    expect(officeStore.hasOccupant('org-1', 'u-1')).toBe(false);
    expect(officeStore.listOccupants('org-1')).toHaveLength(1);
    expect(broadcasts.some((b) => b.topic === 'office:org-1' && b.event === 'office:state')).toBe(
      true
    );
  });

  it('resolves zones deterministically from normalized coordinates and desks', () => {
    const desk = DEFAULT_OFFICE_DESKS.find((d) => d.id === 'desk-e1')!;
    const zone = resolveZoneForPoint(DEFAULT_OFFICE_ZONES, desk.x, desk.y);
    expect(zone?.id).toBe('eng-pod');

    const standup = DEFAULT_OFFICE_ZONES.find((z) => z.id === 'standup-stage')!;
    expect(
      resolveZoneForPoint(DEFAULT_OFFICE_ZONES, standup.x + 20, standup.y + 20)?.huddleEnabled
    ).toBe(true);
  });
});
