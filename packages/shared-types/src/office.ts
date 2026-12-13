export type OfficeZoneKind = 'desk_pod' | 'meeting_room' | 'focus_lounge' | 'standup_stage';

export type OfficeWorkStatus = 'available' | 'deep_focus' | 'in_meeting' | 'coffee_break';

export interface OfficeZone {
  id: string;
  name: string;
  kind: OfficeZoneKind;
  x: number;
  y: number;
  width: number;
  height: number;
  capacity: number;
  color: string;
  huddleEnabled: boolean;
}

export interface OfficeDesk {
  id: string;
  label: string;
  zoneId: string;
  x: number;
  y: number;
  assignedUserId?: string | null;
}

export interface OfficeOccupant {
  userId: string;
  name: string;
  email?: string;
  avatarUrl?: string | null;
  x: number;
  y: number;
  deskId: string | null;
  zoneId: string | null;
  status: OfficeWorkStatus;
  customNote: string;
  updatedAt: number;
}

export interface OfficeLayoutData {
  organizationId: string;
  zones: OfficeZone[];
  desks: OfficeDesk[];
  isCustom: boolean;
  updatedAt: string | null;
}

export interface OfficeWaveEvent {
  fromUserId: string;
  fromName: string;
  toUserId: string;
  message?: string;
  timestamp: number;
}

export const OFFICE_CANVAS_WIDTH = 1000;
export const OFFICE_CANVAS_HEIGHT = 640;

export const DEFAULT_OFFICE_ZONES: OfficeZone[] = [
  {
    id: 'eng-pod',
    name: 'Engineering Pod',
    kind: 'desk_pod',
    x: 36,
    y: 36,
    width: 440,
    height: 270,
    capacity: 6,
    color: '#6366f1',
    huddleEnabled: false,
  },
  {
    id: 'design-studio',
    name: 'Design & Product Studio',
    kind: 'desk_pod',
    x: 504,
    y: 36,
    width: 460,
    height: 270,
    capacity: 4,
    color: '#ec4899',
    huddleEnabled: false,
  },
  {
    id: 'standup-stage',
    name: 'Standup Stage',
    kind: 'standup_stage',
    x: 36,
    y: 334,
    width: 290,
    height: 270,
    capacity: 12,
    color: '#10b981',
    huddleEnabled: true,
  },
  {
    id: 'war-room',
    name: 'Architecture War Room',
    kind: 'meeting_room',
    x: 354,
    y: 334,
    width: 290,
    height: 270,
    capacity: 8,
    color: '#f59e0b',
    huddleEnabled: true,
  },
  {
    id: 'focus-lounge',
    name: 'Deep Focus & Coffee Lounge',
    kind: 'focus_lounge',
    x: 672,
    y: 334,
    width: 292,
    height: 270,
    capacity: 6,
    color: '#0ea5e9',
    huddleEnabled: true,
  },
];

export const DEFAULT_OFFICE_DESKS: OfficeDesk[] = [
  { id: 'desk-e1', label: 'E1', zoneId: 'eng-pod', x: 112, y: 120, assignedUserId: null },
  { id: 'desk-e2', label: 'E2', zoneId: 'eng-pod', x: 256, y: 120, assignedUserId: null },
  { id: 'desk-e3', label: 'E3', zoneId: 'eng-pod', x: 400, y: 120, assignedUserId: null },
  { id: 'desk-e4', label: 'E4', zoneId: 'eng-pod', x: 112, y: 232, assignedUserId: null },
  { id: 'desk-e5', label: 'E5', zoneId: 'eng-pod', x: 256, y: 232, assignedUserId: null },
  { id: 'desk-e6', label: 'E6', zoneId: 'eng-pod', x: 400, y: 232, assignedUserId: null },
  { id: 'desk-d1', label: 'D1', zoneId: 'design-studio', x: 616, y: 120, assignedUserId: null },
  { id: 'desk-d2', label: 'D2', zoneId: 'design-studio', x: 848, y: 120, assignedUserId: null },
  { id: 'desk-d3', label: 'D3', zoneId: 'design-studio', x: 616, y: 232, assignedUserId: null },
  { id: 'desk-d4', label: 'D4', zoneId: 'design-studio', x: 848, y: 232, assignedUserId: null },
  { id: 'desk-f1', label: 'F1', zoneId: 'focus-lounge', x: 752, y: 528, assignedUserId: null },
  { id: 'desk-f2', label: 'F2', zoneId: 'focus-lounge', x: 884, y: 528, assignedUserId: null },
];

export function clampOfficePoint(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.max(24, Math.min(OFFICE_CANVAS_WIDTH - 24, Math.round(x))),
    y: Math.max(24, Math.min(OFFICE_CANVAS_HEIGHT - 24, Math.round(y))),
  };
}

export function resolveZoneForPoint(zones: OfficeZone[], x: number, y: number): OfficeZone | null {
  for (const zone of zones) {
    if (x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height) {
      return zone;
    }
  }
  return null;
}
