import type {
  OfficeDesk,
  OfficeOccupant,
  OfficeWorkStatus,
  OfficeZone,
} from '@boardly/shared-types';

export const OFFICE_STATUS_META: Record<
  OfficeWorkStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  available: {
    label: 'Available',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  deep_focus: {
    label: 'Deep Focus',
    dotClass: 'bg-violet-500',
    badgeClass: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  in_meeting: {
    label: 'In Meeting',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  coffee_break: {
    label: 'Coffee Break',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
};

export function initialsForName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TM';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

export function countOccupantsByZone(
  zones: OfficeZone[],
  occupants: OfficeOccupant[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const z of zones) counts[z.id] = 0;
  for (const occ of occupants) {
    if (occ.zoneId && counts[occ.zoneId] !== undefined) {
      counts[occ.zoneId] = (counts[occ.zoneId] ?? 0) + 1;
    }
  }
  return counts;
}

export function findOccupantAtDesk(
  desk: OfficeDesk,
  occupants: OfficeOccupant[]
): OfficeOccupant | null {
  return occupants.find((o) => o.deskId === desk.id) ?? null;
}
