import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_OFFICE_DESKS,
  DEFAULT_OFFICE_ZONES,
  resolveZoneForPoint,
  type OfficeDesk,
} from '@boardly/shared-types';
import { Building2, Hand, X } from 'lucide-react';
import { toast } from 'sonner';
import { officeService } from '../lib/officeService';
import { getApiErrorMessage } from '../lib/api';
import { orgService } from '../lib/orgService';
import { useAuthStore } from '../store/authStore';
import { useHuddleStore } from '../store/huddleStore';
import { useVirtualOffice } from '../hooks/useVirtualOffice';
import { QueryError } from '../components/common/QueryError';
import { OfficeControlBar } from '../components/office/OfficeControlBar';
import { OfficeFloorCanvas } from '../components/office/OfficeFloorCanvas';
import { OfficeRosterPanel } from '../components/office/OfficeRosterPanel';

export function VirtualOffice() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const activeHuddleRoom = useHuddleStore((s) => s.room);
  const [isEditMode, setIsEditMode] = useState(false);
  const [draftDesks, setDraftDesks] = useState<OfficeDesk[] | null>(null);

  const {
    data: initialState,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['office', 'state'],
    queryFn: () => officeService.getState(),
  });

  const { data: membersData } = useQuery({
    queryKey: ['org', 'members', user?.organizationId],
    queryFn: () => orgService.getMembersWithCount(user!.organizationId),
    enabled: !!user?.organizationId,
  });

  const {
    layout,
    setLayout,
    occupants,
    selfOccupant,
    connectionStatus,
    incomingWave,
    dismissWave,
    deskNotice,
    moveToPoint,
    sitAtDesk,
    updateStatus,
    sendWave,
  } = useVirtualOffice(initialState?.layout);

  const zones = layout?.zones ?? DEFAULT_OFFICE_ZONES;
  const desks = draftDesks ?? layout?.desks ?? DEFAULT_OFFICE_DESKS;
  const effectiveOccupants = occupants.length > 0 ? occupants : (initialState?.occupants ?? []);

  const currentZone = useMemo(() => {
    if (!selfOccupant) return null;
    return resolveZoneForPoint(zones, selfOccupant.x, selfOccupant.y);
  }, [zones, selfOccupant]);

  const members = useMemo(
    () =>
      (membersData?.members ?? [])
        .filter((m) => m.status === 'active')
        .map((m) => ({
          id: m.userId,
          name: m.name,
          email: m.email,
        })),
    [membersData?.members]
  );

  const memberNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.id] = m.name;
    return map;
  }, [members]);

  const saveLayoutMutation = useMutation({
    mutationFn: (nextDesks: OfficeDesk[]) => officeService.saveLayout({ zones, desks: nextDesks }),
    onSuccess: (saved) => {
      setLayout(saved);
      setDraftDesks(null);
      setIsEditMode(false);
      queryClient.invalidateQueries({ queryKey: ['office', 'state'] });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Failed to save office desk assignments.'));
    },
  });

  const resetLayoutMutation = useMutation({
    mutationFn: () => officeService.resetLayout(),
    onSuccess: (reset) => {
      setLayout(reset);
      setDraftDesks(null);
      setIsEditMode(false);
      queryClient.invalidateQueries({ queryKey: ['office', 'state'] });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Failed to reset office layout.'));
    },
  });

  const handleToggleEditMode = () => {
    if (isEditMode) {
      setDraftDesks(null);
      setIsEditMode(false);
    } else {
      setDraftDesks(layout?.desks ?? DEFAULT_OFFICE_DESKS);
      setIsEditMode(true);
    }
  };

  const handleUpdateDeskAssignment = (deskId: string, assignedUserId: string | null) => {
    setDraftDesks((prev) =>
      (prev ?? desks).map((d) => (d.id === deskId ? { ...d, assignedUserId } : d))
    );
  };

  if (isLoading && !initialState) {
    return (
      <div className="max-w-7xl mx-auto w-full space-y-4" aria-label="Loading virtual office">
        <div className="h-14 rounded-2xl bg-muted/60 animate-pulse" />
        <div className="h-[480px] rounded-2xl bg-muted/40 animate-pulse" />
      </div>
    );
  }

  if (isError && !initialState) {
    return (
      <div className="max-w-3xl mx-auto w-full py-12">
        <QueryError
          message="Could not load the Virtual Office floor plan."
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto w-full space-y-4 pb-8 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
              Virtual Office Floor
            </h1>
            <p className="text-xs text-muted-foreground truncate">
              Real-time 2D desk presence, status signals, and room audio/video huddles.
            </p>
          </div>
        </div>
      </div>

      {incomingWave && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 font-medium text-foreground">
            <Hand className="w-4 h-4 text-indigo-500" />
            <span>
              <strong>{incomingWave.fromName}</strong> waved at you on the office floor!
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sendWave(incomingWave.fromUserId);
                dismissWave();
              }}
              className="px-2.5 py-1 rounded-lg bg-primary text-primary-foreground font-semibold cursor-pointer"
            >
              Wave Back
            </button>
            <button
              type="button"
              onClick={dismissWave}
              aria-label="Dismiss wave notice"
              className="p-1 rounded hover:bg-muted text-muted-foreground cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {deskNotice && (
        <div
          role="alert"
          className="px-3.5 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-medium text-amber-800 dark:text-amber-200"
        >
          {deskNotice}
        </div>
      )}

      <OfficeControlBar
        organizationId={user?.organizationId}
        selfOccupant={selfOccupant}
        currentZone={currentZone}
        connectionStatus={connectionStatus}
        isEditMode={isEditMode}
        onToggleEditMode={handleToggleEditMode}
        onUpdateStatus={updateStatus}
      />

      <div className="flex flex-col lg:flex-row gap-4 items-start min-w-0">
        <div className="flex-1 w-full min-w-0">
          <OfficeFloorCanvas
            zones={zones}
            desks={desks}
            occupants={effectiveOccupants}
            selfUserId={user?.id}
            memberNamesById={memberNamesById}
            activeHuddleRoomId={activeHuddleRoom?.roomId ?? null}
            organizationId={user?.organizationId}
            onMoveToPoint={moveToPoint}
            onSitAtDesk={sitAtDesk}
            onSendWave={sendWave}
          />
        </div>

        <OfficeRosterPanel
          organizationId={user?.organizationId}
          zones={zones}
          desks={desks}
          occupants={effectiveOccupants}
          selfUserId={user?.id}
          members={members}
          isEditMode={isEditMode}
          isSavingLayout={saveLayoutMutation.isPending || resetLayoutMutation.isPending}
          onMoveToPoint={moveToPoint}
          onSitAtDesk={sitAtDesk}
          onSendWave={sendWave}
          onUpdateDeskAssignment={handleUpdateDeskAssignment}
          onSaveLayout={() => saveLayoutMutation.mutate(desks)}
          onResetLayout={() => resetLayoutMutation.mutate()}
        />
      </div>
    </div>
  );
}
