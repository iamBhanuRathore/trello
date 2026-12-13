import React, { useMemo, useState } from 'react';
import {
  officeHuddleTargetId,
  type OfficeDesk,
  type OfficeOccupant,
  type OfficeWorkStatus,
  type OfficeZone,
} from '@boardly/shared-types';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Hand, Headphones, Navigation, RotateCcw, Save, Users, MapPin } from 'lucide-react';
import {
  OFFICE_STATUS_META,
  countOccupantsByZone,
  findOccupantAtDesk,
} from '../../lib/officeHelpers';
import { useHuddleStore } from '../../store/huddleStore';

interface OfficeRosterPanelProps {
  organizationId?: string;
  zones: OfficeZone[];
  desks: OfficeDesk[];
  occupants: OfficeOccupant[];
  selfUserId?: string;
  members: Array<{ id: string; name: string; email?: string }>;
  isEditMode: boolean;
  isSavingLayout: boolean;
  onMoveToPoint: (x: number, y: number) => void;
  onSitAtDesk: (deskId: string) => void;
  onSendWave: (toUserId: string) => void;
  onUpdateDeskAssignment: (deskId: string, assignedUserId: string | null) => void;
  onSaveLayout: () => void;
  onResetLayout: () => void;
}

export const OfficeRosterPanel: React.FC<OfficeRosterPanelProps> = ({
  organizationId,
  zones,
  desks,
  occupants,
  selfUserId,
  members,
  isEditMode,
  isSavingLayout,
  onMoveToPoint,
  onSitAtDesk,
  onSendWave,
  onUpdateDeskAssignment,
  onSaveLayout,
  onResetLayout,
}) => {
  const [tab, setTab] = useState<'people' | 'rooms'>(isEditMode ? 'rooms' : 'people');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OfficeWorkStatus | 'all'>('all');

  const startOrJoinHuddle = useHuddleStore((s) => s.startOrJoinHuddle);
  const zoneCounts = useMemo(() => countOccupantsByZone(zones, occupants), [zones, occupants]);

  const filteredOccupants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return occupants.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q && !o.name.toLowerCase().includes(q) && !o.customNote.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [occupants, search, statusFilter]);

  return (
    <aside className="w-full lg:w-80 xl:w-96 shrink-0 rounded-2xl border border-border bg-card shadow-2xs flex flex-col overflow-hidden">
      <div className="flex border-b border-border p-1 bg-muted/40">
        <button
          type="button"
          onClick={() => setTab('people')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 min-h-[36px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'people' ? 'bg-background shadow-2xs text-foreground' : 'text-muted-foreground'
          }`}
        >
          <Users className="w-3.5 h-3.5" /> People ({occupants.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('rooms')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 min-h-[36px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'rooms' ? 'bg-background shadow-2xs text-foreground' : 'text-muted-foreground'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" /> Rooms &amp; Desks
        </button>
      </div>

      {isEditMode && (
        <div className="p-3 bg-indigo-500/5 border-b border-border space-y-2">
          <div className="text-xs font-semibold text-foreground">Admin Desk Assignment Mode</div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={onSaveLayout}
              disabled={isSavingLayout}
              className="h-8 gap-1 text-xs"
            >
              <Save className="w-3.5 h-3.5" /> Save Assignments
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onResetLayout}
              disabled={isSavingLayout}
              className="h-8 gap-1 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Default
            </Button>
          </div>
        </div>
      )}

      <div className="p-3.5 space-y-3 overflow-y-auto max-h-[540px]">
        {tab === 'people' && !isEditMode ? (
          <>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search teammates in office..."
              aria-label="Search teammates in office"
              className="h-9 text-xs"
            />

            <div className="flex flex-wrap gap-1">
              {(['all', 'available', 'deep_focus', 'in_meeting', 'coffee_break'] as const).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`px-2 py-1 min-h-[30px] rounded-lg text-[11px] font-medium border cursor-pointer ${
                      statusFilter === key
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'border-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {key === 'all' ? 'All' : OFFICE_STATUS_META[key].label}
                  </button>
                )
              )}
            </div>

            {filteredOccupants.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                No matching teammates on the floor right now.
              </p>
            ) : (
              <div className="space-y-2">
                {filteredOccupants.map((occ) => {
                  const isSelf = occ.userId === selfUserId;
                  const zoneName = zones.find((z) => z.id === occ.zoneId)?.name || 'Open floor';
                  const meta = OFFICE_STATUS_META[occ.status];
                  return (
                    <div
                      key={occ.userId}
                      className="p-2.5 rounded-xl border border-border/80 bg-background/60 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                          <span className="text-xs font-semibold truncate">
                            {occ.name}
                            {isSelf ? ' (You)' : ''}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {zoneName}
                          {occ.customNote ? ` · ${occ.customNote}` : ''}
                        </div>
                      </div>

                      {!isSelf && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => onSendWave(occ.userId)}
                            title={`Wave at ${occ.name}`}
                            aria-label={`Wave at ${occ.name}`}
                            className="h-9 w-9 p-0"
                          >
                            <Hand className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onMoveToPoint(occ.x + 42, occ.y)}
                            title={`Walk to ${occ.name}`}
                            aria-label={`Walk to ${occ.name}`}
                            className="h-9 w-9 p-0"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3">
            {zones.map((zone) => {
              const zoneDesks = desks.filter((d) => d.zoneId === zone.id);
              return (
                <div key={zone.id} className="p-3 rounded-xl border border-border/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-foreground truncate">{zone.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {zoneCounts[zone.id] ?? 0} / {zone.capacity} seated/present
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          onMoveToPoint(zone.x + zone.width / 2, zone.y + zone.height / 2)
                        }
                        className="h-8 text-[11px]"
                      >
                        Enter
                      </Button>
                      {zone.huddleEnabled && organizationId && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            onMoveToPoint(zone.x + zone.width / 2, zone.y + zone.height / 2);
                            startOrJoinHuddle({
                              scope: 'office',
                              targetId: officeHuddleTargetId(organizationId, zone.id),
                              title: zone.name,
                            });
                          }}
                          aria-label={`Join ${zone.name} huddle`}
                          className="h-8 gap-1 text-[11px]"
                        >
                          <Headphones className="w-3 h-3" /> Huddle
                        </Button>
                      )}
                    </div>
                  </div>

                  {zoneDesks.length > 0 && (
                    <div className="grid grid-cols-1 gap-1.5 pt-1">
                      {zoneDesks.map((desk) => {
                        const occ = findOccupantAtDesk(desk, occupants);
                        if (isEditMode) {
                          return (
                            <label
                              key={desk.id}
                              className="flex items-center justify-between gap-2 text-xs bg-muted/40 p-1.5 rounded-lg"
                            >
                              <span className="font-mono font-semibold">{desk.label}</span>
                              <select
                                aria-label={`Assign member to desk ${desk.label}`}
                                value={desk.assignedUserId ?? ''}
                                onChange={(e) =>
                                  onUpdateDeskAssignment(desk.id, e.target.value || null)
                                }
                                className="h-8 rounded-md border border-border bg-background px-2 text-xs max-w-[180px]"
                              >
                                <option value="">Unassigned (Hot desk)</option>
                                {members.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          );
                        }
                        return (
                          <button
                            key={desk.id}
                            type="button"
                            onClick={() => onSitAtDesk(desk.id)}
                            className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg border border-border/60 hover:border-primary/50 hover:bg-muted/50 flex items-center justify-between text-xs cursor-pointer"
                          >
                            <span className="font-mono font-semibold">Desk {desk.label}</span>
                            <span className="text-[11px] text-muted-foreground truncate">
                              {occ ? `Occupied · ${occ.name}` : 'Open seat — Sit'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
