import { describe, expect, it } from 'bun:test';
import { DEFAULT_OFFICE_DESKS, DEFAULT_OFFICE_ZONES } from '@boardly/shared-types';
import {
  countOccupantsByZone,
  findOccupantAtDesk,
  initialsForName,
  OFFICE_STATUS_META,
} from './officeHelpers';

describe('Virtual Office helpers', () => {
  it('computes initials, zone occupancy counts, and seated desk occupant lookups', () => {
    expect(initialsForName('Alex Vance')).toBe('AV');
    expect(initialsForName('Maya')).toBe('MA');
    expect(OFFICE_STATUS_META.deep_focus.label).toBe('Deep Focus');

    const occupants = [
      {
        userId: 'u1',
        name: 'Alex Vance',
        x: 112,
        y: 120,
        deskId: 'desk-e1',
        zoneId: 'eng-pod',
        status: 'available' as const,
        customNote: '',
        updatedAt: 1,
      },
      {
        userId: 'u2',
        name: 'Sam Patel',
        x: 80,
        y: 400,
        deskId: null,
        zoneId: 'standup-stage',
        status: 'in_meeting' as const,
        customNote: 'Standup',
        updatedAt: 2,
      },
    ];

    const counts = countOccupantsByZone(DEFAULT_OFFICE_ZONES, occupants);
    expect(counts['eng-pod']).toBe(1);
    expect(counts['standup-stage']).toBe(1);
    expect(counts['war-room']).toBe(0);

    const deskE1 = DEFAULT_OFFICE_DESKS.find((d) => d.id === 'desk-e1')!;
    const deskE2 = DEFAULT_OFFICE_DESKS.find((d) => d.id === 'desk-e2')!;
    expect(findOccupantAtDesk(deskE1, occupants)?.userId).toBe('u1');
    expect(findOccupantAtDesk(deskE2, occupants)).toBeNull();
  });
});
