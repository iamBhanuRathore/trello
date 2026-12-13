import React, { useMemo, useRef, useState } from 'react';
import {
  OFFICE_CANVAS_HEIGHT,
  OFFICE_CANVAS_WIDTH,
  type OfficeDesk,
  type OfficeOccupant,
  type OfficeZone,
} from '@boardly/shared-types';
import { Headphones, Hand, MessageSquare, Navigation } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  countOccupantsByZone,
  findOccupantAtDesk,
  initialsForName,
  OFFICE_STATUS_META,
} from '../../lib/officeHelpers';

interface OfficeFloorCanvasProps {
  zones: OfficeZone[];
  desks: OfficeDesk[];
  occupants: OfficeOccupant[];
  selfUserId?: string;
  memberNamesById: Record<string, string>;
  activeHuddleRoomId?: string | null;
  organizationId?: string;
  onMoveToPoint: (x: number, y: number) => void;
  onSitAtDesk: (deskId: string) => void;
  onSendWave: (toUserId: string) => void;
}

export const OfficeFloorCanvas: React.FC<OfficeFloorCanvasProps> = ({
  zones,
  desks,
  occupants,
  selfUserId,
  memberNamesById,
  activeHuddleRoomId,
  organizationId,
  onMoveToPoint,
  onSitAtDesk,
  onSendWave,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const self = occupants.find((o) => o.userId === selfUserId) ?? null;
  const zoneCounts = useMemo(() => countOccupantsByZone(zones, occupants), [zones, occupants]);

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    setSelectedUserId(null);
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * OFFICE_CANVAS_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * OFFICE_CANVAS_HEIGHT;
    onMoveToPoint(x, y);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!self) return;
    const step = e.shiftKey ? 80 : 38;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dx = -step;
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dx = step;
    else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dy = -step;
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dy = step;
    else return;
    e.preventDefault();
    onMoveToPoint(self.x + dx, self.y + dy);
  };

  const selectedOccupant =
    selectedUserId && selectedUserId !== selfUserId
      ? (occupants.find((o) => o.userId === selectedUserId) ?? null)
      : null;

  return (
    <div className="space-y-2 min-w-0">
      <div
        ref={stageRef}
        tabIndex={0}
        role="region"
        aria-label="Interactive 2D Virtual Office floor plan"
        onClick={handleStageClick}
        onKeyDown={handleKeyDown}
        className="relative w-full aspect-[1000/640] overflow-hidden rounded-2xl border border-border bg-card shadow-sm select-none cursor-crosshair focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {/* Architectural Floor Plan SVG */}
        <svg
          viewBox={`0 0 ${OFFICE_CANVAS_WIDTH} ${OFFICE_CANVAS_HEIGHT}`}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <pattern id="office-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect
            width={OFFICE_CANVAS_WIDTH}
            height={OFFICE_CANVAS_HEIGHT}
            fill="url(#office-grid)"
          />

          {zones.map((zone) => {
            const count = zoneCounts[zone.id] ?? 0;
            const isActiveZone = self?.zoneId === zone.id;
            const roomHuddleActive =
              organizationId && activeHuddleRoomId === `office:${organizationId}:${zone.id}`;

            return (
              <g key={zone.id}>
                <rect
                  x={zone.x}
                  y={zone.y}
                  width={zone.width}
                  height={zone.height}
                  rx={18}
                  fill={zone.color}
                  fillOpacity={isActiveZone ? 0.12 : 0.06}
                  stroke={zone.color}
                  strokeOpacity={isActiveZone || roomHuddleActive ? 0.85 : 0.32}
                  strokeWidth={isActiveZone ? 2.5 : 1.5}
                />
                <text
                  x={zone.x + 16}
                  y={zone.y + 26}
                  fontSize="14"
                  fontWeight="700"
                  fill="currentColor"
                  opacity="0.88"
                >
                  {zone.name}
                </text>
                <text
                  x={zone.x + zone.width - 16}
                  y={zone.y + 26}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="600"
                  fill="currentColor"
                  opacity="0.55"
                >
                  {count}/{zone.capacity}
                </text>
                {zone.kind === 'meeting_room' || zone.kind === 'standup_stage' ? (
                  <rect
                    x={zone.x + zone.width * 0.24}
                    y={zone.y + zone.height * 0.34}
                    width={zone.width * 0.52}
                    height={zone.height * 0.36}
                    rx={20}
                    fill={zone.color}
                    fillOpacity="0.14"
                    stroke={zone.color}
                    strokeOpacity="0.35"
                    strokeDasharray="4 3"
                  />
                ) : null}
              </g>
            );
          })}
        </svg>

        {/* Active Room Huddle Pills */}
        {zones.map((zone) => {
          const isHuddleHere =
            organizationId && activeHuddleRoomId === `office:${organizationId}:${zone.id}`;
          if (!zone.huddleEnabled || !isHuddleHere) return null;
          return (
            <div
              key={`huddle-${zone.id}`}
              style={{
                left: `${((zone.x + zone.width / 2) / OFFICE_CANVAS_WIDTH) * 100}%`,
                top: `${((zone.y + 44) / OFFICE_CANVAS_HEIGHT) * 100}%`,
              }}
              className="absolute -translate-x-1/2 pointer-events-none inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold shadow"
            >
              <Headphones className="w-3 h-3" />
              Live Huddle
            </div>
          );
        })}

        {/* Interactive Desk Hotspots */}
        {desks.map((desk) => {
          const occupant = findOccupantAtDesk(desk, occupants);
          const ownerName = desk.assignedUserId ? memberNamesById[desk.assignedUserId] : undefined;
          const isMine = occupant?.userId === selfUserId;

          return (
            <button
              key={desk.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedUserId(null);
                onSitAtDesk(desk.id);
              }}
              style={{
                left: `${(desk.x / OFFICE_CANVAS_WIDTH) * 100}%`,
                top: `${(desk.y / OFFICE_CANVAS_HEIGHT) * 100}%`,
              }}
              aria-label={`Desk ${desk.label}${occupant ? ` (occupied by ${occupant.name})` : ' (open)'}`}
              title={
                occupant
                  ? `Desk ${desk.label} — ${occupant.name}`
                  : ownerName
                    ? `Desk ${desk.label} · Assigned to ${ownerName}`
                    : `Sit at Desk ${desk.label}`
              }
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-12 h-9 sm:w-14 sm:h-10 rounded-xl border text-[10px] font-bold flex flex-col items-center justify-center transition-all cursor-pointer ${
                isMine
                  ? 'border-primary bg-primary/15 text-primary shadow-sm'
                  : occupant
                    ? 'border-border bg-muted/80 text-muted-foreground'
                    : 'border-border/80 bg-background/85 hover:border-primary hover:bg-primary/10 text-foreground shadow-2xs'
              }`}
            >
              <span>{desk.label}</span>
              {ownerName && !occupant && (
                <span className="text-[8px] font-normal text-muted-foreground truncate max-w-[44px]">
                  {ownerName.split(' ')[0]}
                </span>
              )}
            </button>
          );
        })}

        {/* Animated User Avatars */}
        {occupants.map((occ) => {
          const isSelf = occ.userId === selfUserId;
          const statusMeta = OFFICE_STATUS_META[occ.status];

          return (
            <button
              key={occ.userId}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!isSelf) {
                  setSelectedUserId((prev) => (prev === occ.userId ? null : occ.userId));
                }
              }}
              style={{
                left: `${(occ.x / OFFICE_CANVAS_WIDTH) * 100}%`,
                top: `${(occ.y / OFFICE_CANVAS_HEIGHT) * 100}%`,
              }}
              aria-label={`${occ.name} (${statusMeta.label})`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center transition-all duration-300 ease-out cursor-pointer group ${
                isSelf ? 'z-20' : ''
              }`}
            >
              <div
                className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 flex items-center justify-center text-[11px] font-bold shadow-md transition-transform group-hover:scale-105 ${
                  isSelf
                    ? 'border-primary bg-primary text-primary-foreground ring-4 ring-primary/20'
                    : 'border-background bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                }`}
              >
                {occ.avatarUrl ? (
                  <img
                    src={occ.avatarUrl}
                    alt={occ.name}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  initialsForName(occ.name)
                )}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-background ${statusMeta.dotClass}`}
                  title={statusMeta.label}
                />
              </div>
              <span className="mt-1 px-1.5 py-0.5 rounded-md bg-background/95 border border-border/80 text-[10px] font-semibold text-foreground shadow-xs max-w-[96px] truncate">
                {isSelf ? 'You' : occ.name.split(' ')[0]}
              </span>
              {occ.customNote && (
                <span className="hidden sm:inline-block mt-0.5 px-1.5 py-0.2 rounded bg-muted/90 text-[9px] text-muted-foreground max-w-[110px] truncate">
                  {occ.customNote}
                </span>
              )}
            </button>
          );
        })}

        {/* Selected Teammate Popover */}
        {selectedOccupant && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${Math.min(82, Math.max(18, (selectedOccupant.x / OFFICE_CANVAS_WIDTH) * 100))}%`,
              top: `${Math.max(12, (selectedOccupant.y / OFFICE_CANVAS_HEIGHT) * 100 - 14)}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-full z-30 w-52 rounded-xl border border-border bg-popover p-2.5 shadow-lg space-y-2 text-xs"
          >
            <div className="min-w-0">
              <div className="font-bold text-foreground truncate">{selectedOccupant.name}</div>
              <div className="text-[11px] text-muted-foreground">
                {OFFICE_STATUS_META[selectedOccupant.status].label}
                {selectedOccupant.customNote ? ` · ${selectedOccupant.customNote}` : ''}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onSendWave(selectedOccupant.userId);
                  setSelectedUserId(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-primary text-primary-foreground text-[11px] font-semibold cursor-pointer"
              >
                <Hand className="w-3 h-3" /> Wave
              </button>
              <button
                type="button"
                onClick={() => {
                  onMoveToPoint(selectedOccupant.x + 42, selectedOccupant.y);
                  setSelectedUserId(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border hover:bg-muted text-[11px] font-semibold cursor-pointer"
              >
                <Navigation className="w-3 h-3" /> Walk over
              </button>
              <Link
                to="/chat"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border hover:bg-muted text-[11px] font-semibold"
              >
                <MessageSquare className="w-3 h-3" /> Chat
              </Link>
            </div>
          </div>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        Click any floor spot or desk chair to move, or focus the floor plan and use Arrow / WASD
        keys.
      </p>
    </div>
  );
};
