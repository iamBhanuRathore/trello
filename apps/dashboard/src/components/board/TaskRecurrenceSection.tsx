import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  formatRecurrenceSummary,
  type CardRecurrenceRule,
  type RecurrenceCadence,
  type RecurrenceTriggerType,
  type UpsertRecurrenceInput,
} from '@boardly/shared-types';
import { recurrenceService } from '../../lib/recurrenceService';
import { getApiErrorMessage } from '../../lib/api';
import { usePermissions, permissionReason } from '../../hooks/usePermissions';
import { QueryError } from '../common/QueryError';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Label } from '@boardly/ui/label';
import { Switch } from '@boardly/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@boardly/ui/select';
import { CalendarClock, Loader2, Pencil, Play, Repeat, Trash2 } from 'lucide-react';

interface BoardListOption {
  id: string;
  name: string;
}

interface TaskRecurrenceSectionProps {
  cardId: string;
  boardId: string;
  currentListId: string;
  lists: BoardListOption[];
}

const WEEKDAYS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
] as const;

export function TaskRecurrenceSection({
  cardId,
  boardId,
  currentListId,
  lists,
}: TaskRecurrenceSectionProps) {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canEdit = can('card.update');
  const canSpawn = can('card.create');

  const [isEditing, setIsEditing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [triggerType, setTriggerType] = useState<RecurrenceTriggerType>('schedule');
  const [cadence, setCadence] = useState<RecurrenceCadence>('weekly');
  const [intervalDays, setIntervalDays] = useState(7);
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [dayOfMonth, setDayOfMonth] = useState<number>(1);
  const [targetListId, setTargetListId] = useState<string>(currentListId);
  const [dueDaysOffset, setDueDaysOffset] = useState<string>('');
  const [isEnabled, setIsEnabled] = useState(true);

  const {
    data: rule,
    isLoading,
    isError,
    refetch,
  } = useQuery<CardRecurrenceRule | null>({
    queryKey: ['card-recurrence', cardId],
    queryFn: () => recurrenceService.getForCard(cardId),
    enabled: Boolean(cardId),
  });

  useEffect(() => {
    if (rule) {
      setTriggerType(rule.triggerType);
      setCadence(rule.cadence);
      setIntervalDays(rule.intervalDays);
      setDayOfWeek(rule.dayOfWeek ?? 1);
      setDayOfMonth(rule.dayOfMonth ?? 1);
      setTargetListId(rule.targetListId ?? currentListId);
      setDueDaysOffset(
        rule.dueDaysOffset !== null && rule.dueDaysOffset !== undefined
          ? String(rule.dueDaysOffset)
          : ''
      );
      setIsEnabled(rule.isEnabled);
    } else {
      const nonDone = lists.find((l) => !/done|finish|complete|closed/i.test(l.name));
      setTargetListId(nonDone?.id ?? currentListId);
      setTriggerType('schedule');
      setCadence('weekly');
      setIntervalDays(7);
      setDayOfWeek(1);
      setDayOfMonth(1);
      setDueDaysOffset('');
      setIsEnabled(true);
    }
  }, [rule, currentListId, lists]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['card-recurrence', cardId] });
    void queryClient.invalidateQueries({ queryKey: ['card', cardId] });
    void queryClient.invalidateQueries({ queryKey: ['board', 'full', boardId] });
  };

  const saveMutation = useMutation({
    mutationFn: (payload: UpsertRecurrenceInput) => recurrenceService.upsert(cardId, payload),
    onSuccess: () => {
      setIsEditing(false);
      invalidateAll();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to save recurring schedule'));
    },
  });

  const triggerMutation = useMutation({
    mutationFn: () => recurrenceService.triggerNow(cardId),
    onSuccess: () => {
      invalidateAll();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to generate next occurrence'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => recurrenceService.remove(cardId),
    onSuccess: () => {
      setConfirmDeleteOpen(false);
      setIsEditing(false);
      invalidateAll();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to remove recurrence'));
    },
  });

  const buildPayload = (enabledOverride?: boolean): UpsertRecurrenceInput => {
    const parsedOffset =
      dueDaysOffset.trim() === '' ? null : Math.min(Math.max(Number(dueDaysOffset) || 0, 0), 365);
    return {
      triggerType,
      cadence,
      intervalDays: Math.min(Math.max(Number(intervalDays) || 1, 1), 365),
      dayOfWeek: cadence === 'weekly' || cadence === 'biweekly' ? dayOfWeek : null,
      dayOfMonth: cadence === 'monthly' ? dayOfMonth : null,
      targetListId: targetListId || null,
      dueDaysOffset: parsedOffset,
      isEnabled: enabledOverride ?? isEnabled,
    };
  };

  const previewSummary = formatRecurrenceSummary({
    triggerType,
    cadence,
    intervalDays,
    dayOfWeek: cadence === 'weekly' || cadence === 'biweekly' ? dayOfWeek : null,
    dayOfMonth: cadence === 'monthly' ? dayOfMonth : null,
    isEnabled,
  });

  return (
    <section
      id="section-recurring"
      className="rounded-xl border border-border/80 bg-card/50 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Repeat className="w-4 h-4 text-emerald-600" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Recurring Task
          </h4>
          {rule && (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                rule.isEnabled
                  ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
                  : 'bg-muted text-muted-foreground border-border'
              }`}
            >
              {rule.summary}
            </span>
          )}
        </div>

        {!isEditing && rule && (
          <div className="flex flex-wrap items-center gap-1.5">
            {canSpawn && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => triggerMutation.mutate()}
                disabled={triggerMutation.isPending}
                className="h-7 px-2 text-xs gap-1"
              >
                {triggerMutation.isPending ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Play className="w-3 h-3" />
                )}
                Spawn Next
              </Button>
            )}
            {canEdit && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setIsEditing(true)}
                  className="h-7 px-2 text-xs gap-1"
                >
                  <Pencil className="w-3 h-3" />
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDeleteOpen(true)}
                  aria-label="Remove recurrence"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {isError ? (
        <QueryError message="Failed to load recurring schedule" onRetry={refetch} />
      ) : isLoading ? (
        <div className="h-12 rounded-lg bg-muted/40 animate-pulse" />
      ) : !rule && !isEditing ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground py-1">
          <span>Repeat this task automatically on a schedule or upon completion.</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canEdit}
            title={canEdit ? undefined : permissionReason('card.update')}
            onClick={() => setIsEditing(true)}
            className="h-7 text-xs gap-1.5"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            Configure Recurrence
          </Button>
        </div>
      ) : rule && !isEditing ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 px-3 py-2.5 text-xs">
          <div className="space-y-0.5 min-w-0">
            <p className="text-foreground font-medium">
              Spawns into <span className="font-semibold">{rule.targetListName || 'To Do'}</span>{' '}
              with unchecked checklists
            </p>
            <p className="text-muted-foreground">
              {rule.triggerType === 'on_complete'
                ? 'Triggers automatically when this task reaches Done.'
                : rule.nextRunAt
                  ? `Next occurrence: ${new Date(rule.nextRunAt).toLocaleDateString()}`
                  : 'Schedule paused'}
              {rule.occurrencesCount > 0 ? ` · Generated ${rule.occurrencesCount}×` : ''}
            </p>
          </div>
          {canEdit && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer shrink-0">
              <span>{rule.isEnabled ? 'Active' : 'Paused'}</span>
              <Switch
                checked={rule.isEnabled}
                disabled={saveMutation.isPending}
                onCheckedChange={(checked) => saveMutation.mutate(buildPayload(checked))}
                aria-label="Toggle recurrence active"
              />
            </label>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canEdit) saveMutation.mutate(buildPayload());
          }}
          className="rounded-lg border border-border bg-background/80 p-3 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Trigger mode</Label>
              <Select
                value={triggerType}
                onValueChange={(v) => setTriggerType(v as RecurrenceTriggerType)}
              >
                <SelectTrigger className="h-8 text-xs" aria-label="Trigger mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="schedule" className="text-xs">
                    Scheduled cadence
                  </SelectItem>
                  <SelectItem value="on_complete" className="text-xs">
                    When completed
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {triggerType === 'schedule' ? (
              <div className="space-y-1">
                <Label className="text-xs">Cadence</Label>
                <Select value={cadence} onValueChange={(v) => setCadence(v as RecurrenceCadence)}>
                  <SelectTrigger className="h-8 text-xs" aria-label="Cadence">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily" className="text-xs">
                      Daily
                    </SelectItem>
                    <SelectItem value="weekly" className="text-xs">
                      Weekly
                    </SelectItem>
                    <SelectItem value="biweekly" className="text-xs">
                      Every 2 weeks
                    </SelectItem>
                    <SelectItem value="monthly" className="text-xs">
                      Monthly
                    </SelectItem>
                    <SelectItem value="custom_days" className="text-xs">
                      Custom (every N days)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-xs">Series continuity</Label>
                <div className="h-8 px-2.5 rounded-md border border-border/70 bg-muted/30 flex items-center text-[11px] text-muted-foreground">
                  Moves next occurrence back to target list
                </div>
              </div>
            )}

            {triggerType === 'schedule' && (cadence === 'weekly' || cadence === 'biweekly') && (
              <div className="space-y-1">
                <Label className="text-xs">Repeat on</Label>
                <Select value={String(dayOfWeek)} onValueChange={(v) => setDayOfWeek(Number(v))}>
                  <SelectTrigger className="h-8 text-xs" aria-label="Weekday">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAYS.map((d) => (
                      <SelectItem key={d.value} value={String(d.value)} className="text-xs">
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {triggerType === 'schedule' && cadence === 'monthly' && (
              <div className="space-y-1">
                <Label htmlFor="rec-dom" className="text-xs">
                  Day of month (1–31)
                </Label>
                <Input
                  id="rec-dom"
                  type="number"
                  min={1}
                  max={31}
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(Number(e.target.value) || 1)}
                  className="h-8 text-xs"
                />
              </div>
            )}

            {triggerType === 'schedule' && cadence === 'custom_days' && (
              <div className="space-y-1">
                <Label htmlFor="rec-interval" className="text-xs">
                  Repeat every N days
                </Label>
                <Input
                  id="rec-interval"
                  type="number"
                  min={1}
                  max={365}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(Number(e.target.value) || 1)}
                  className="h-8 text-xs"
                />
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Target column</Label>
              <Select value={targetListId} onValueChange={setTargetListId}>
                <SelectTrigger className="h-8 text-xs" aria-label="Target column">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {lists.map((l) => (
                    <SelectItem key={l.id} value={l.id} className="text-xs">
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="rec-due-offset" className="text-xs">
                Due date offset (days, optional)
              </Label>
              <Input
                id="rec-due-offset"
                type="number"
                min={0}
                max={365}
                placeholder="Same due date / none"
                value={dueDaysOffset}
                onChange={(e) => setDueDaysOffset(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
            <span className="text-[11px] text-muted-foreground">
              Preview: <strong className="text-foreground">{previewSummary}</strong>
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditing(false)}
                className="h-7 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!canEdit || saveMutation.isPending}
                className="h-7 text-xs gap-1.5"
              >
                {saveMutation.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
                Save Rule
              </Button>
            </div>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Remove recurring schedule?"
        description="Future occurrences will stop generating for this task. Existing cards stay untouched."
        confirmLabel="Remove"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </section>
  );
}
