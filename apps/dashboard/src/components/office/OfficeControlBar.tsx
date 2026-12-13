import React, { useEffect, useState } from 'react';
import {
  officeHuddleTargetId,
  type OfficeOccupant,
  type OfficeWorkStatus,
  type OfficeZone,
} from '@boardly/shared-types';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Headphones, Settings2, Wifi, WifiOff } from 'lucide-react';
import type { OfficeConnectionStatus } from '../../hooks/useVirtualOffice';
import { OFFICE_STATUS_META } from '../../lib/officeHelpers';
import { useHuddleStore } from '../../store/huddleStore';
import { usePermissions, permissionReason } from '../../hooks/usePermissions';

interface OfficeControlBarProps {
  organizationId?: string;
  selfOccupant: OfficeOccupant | null;
  currentZone: OfficeZone | null;
  connectionStatus: OfficeConnectionStatus;
  isEditMode: boolean;
  onToggleEditMode: () => void;
  onUpdateStatus: (status: OfficeWorkStatus, customNote?: string) => void;
}

const STATUS_KEYS: OfficeWorkStatus[] = ['available', 'deep_focus', 'in_meeting', 'coffee_break'];

export const OfficeControlBar: React.FC<OfficeControlBarProps> = ({
  organizationId,
  selfOccupant,
  currentZone,
  connectionStatus,
  isEditMode,
  onToggleEditMode,
  onUpdateStatus,
}) => {
  const { can, isLoading: permsLoading } = usePermissions();
  const canEditLayout = permsLoading ? false : can('org.update');
  const activeHuddleRoom = useHuddleStore((s) => s.room);
  const startOrJoinHuddle = useHuddleStore((s) => s.startOrJoinHuddle);
  const leaveHuddle = useHuddleStore((s) => s.leaveHuddle);

  const [noteInput, setNoteInput] = useState(selfOccupant?.customNote ?? '');

  useEffect(() => {
    setNoteInput(selfOccupant?.customNote ?? '');
  }, [selfOccupant?.customNote]);

  const currentStatus = selfOccupant?.status ?? 'available';
  const roomTargetId =
    organizationId && currentZone ? officeHuddleTargetId(organizationId, currentZone.id) : null;
  const isInZoneHuddle = !!roomTargetId && activeHuddleRoom?.roomId === `office:${roomTargetId}`;

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl border border-border bg-card shadow-2xs flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${
              connectionStatus === 'connected'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {connectionStatus === 'connected' ? (
              <Wifi className="w-3 h-3" />
            ) : (
              <WifiOff className="w-3 h-3" />
            )}
            {connectionStatus === 'connected' ? 'Live Floor' : 'Connecting…'}
          </span>

          {currentZone && (
            <span className="text-xs font-semibold text-foreground truncate">
              In {currentZone.name}
              {selfOccupant?.deskId
                ? ` · Seat ${selfOccupant.deskId.replace('desk-', '').toUpperCase()}`
                : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentZone?.huddleEnabled && organizationId && roomTargetId && (
            <Button
              type="button"
              size="sm"
              variant={isInZoneHuddle ? 'secondary' : 'default'}
              onClick={() => {
                if (isInZoneHuddle) {
                  leaveHuddle();
                } else {
                  startOrJoinHuddle({
                    scope: 'office',
                    targetId: roomTargetId,
                    title: currentZone.name,
                  });
                }
              }}
              className="h-9 gap-1.5 text-xs"
            >
              <Headphones className="w-3.5 h-3.5" />
              {isInZoneHuddle ? 'Leave Room Huddle' : `Join ${currentZone.name} Huddle`}
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant={isEditMode ? 'default' : 'outline'}
            disabled={!canEditLayout}
            title={canEditLayout ? undefined : permissionReason('org.update')}
            onClick={onToggleEditMode}
            className="h-9 gap-1.5 text-xs"
          >
            <Settings2 className="w-3.5 h-3.5" />
            {isEditMode ? 'Done Assigning' : 'Assign Desks'}
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t border-border/60">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Work status">
          {STATUS_KEYS.map((status) => {
            const meta = OFFICE_STATUS_META[status];
            const active = currentStatus === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => onUpdateStatus(status, noteInput.trim())}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? meta.badgeClass
                    : 'border-border bg-background hover:bg-muted text-muted-foreground'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                {meta.label}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateStatus(currentStatus, noteInput.trim());
          }}
          className="flex items-center gap-1.5 sm:w-64"
        >
          <Input
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Status note (e.g. Reviewing PRs)"
            aria-label="Custom office status note"
            maxLength={80}
            className="h-9 text-xs"
          />
          <Button type="submit" size="sm" variant="outline" className="h-9 text-xs shrink-0">
            Set
          </Button>
        </form>
      </div>
    </div>
  );
};
