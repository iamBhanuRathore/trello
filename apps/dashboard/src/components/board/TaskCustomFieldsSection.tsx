import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { CustomFieldDefinition, CustomFieldValue } from '@boardly/shared-types';
import { customFieldsService } from '../../lib/customFieldsService';
import { getApiErrorMessage } from '../../lib/api';
import { usePermissions, permissionReason } from '../../hooks/usePermissions';
import { CustomFieldsModal } from './CustomFieldsModal';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Switch } from '@boardly/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@boardly/ui/select';
import { ExternalLink, LayoutGrid, Loader2, Pencil, Settings2 } from 'lucide-react';

interface TaskCustomFieldsSectionProps {
  cardId: string;
  boardId: string;
  definitions: CustomFieldDefinition[];
  values: Record<string, CustomFieldValue>;
}

const CLEAR_VALUE = '__clear__';

export function TaskCustomFieldsSection({
  cardId,
  boardId,
  definitions,
  values,
}: TaskCustomFieldsSectionProps) {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canEditCard = can('card.update');
  const canManageFields = can('board.update');

  const [isManageOpen, setIsManageOpen] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editingUrlFieldId, setEditingUrlFieldId] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: async ({ fieldId, value }: { fieldId: string; value: CustomFieldValue }) => {
      const result = await customFieldsService.setCardValues(cardId, { [fieldId]: value });
      // Trigger refetches without awaiting them in mutationFn so closing CardModal right
      // after Enter still refreshes Kanban badges without keeping inputs locked.
      void queryClient.invalidateQueries({ queryKey: ['card', cardId] });
      void queryClient.invalidateQueries({ queryKey: ['board', 'full', boardId] });
      return result;
    },
    onSuccess: (_data, vars) => {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[vars.fieldId];
        return next;
      });
      setEditingUrlFieldId(null);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Invalid custom field value'));
    },
  });

  const savingFieldId = saveMutation.isPending ? saveMutation.variables?.fieldId : null;

  const commitTextLikeField = (def: CustomFieldDefinition, raw: string) => {
    if (savingFieldId === def.id) return;
    const trimmed = raw.trim();
    const current = values[def.id];
    if (trimmed === '' && (current === undefined || current === null)) {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[def.id];
        return next;
      });
      setEditingUrlFieldId(null);
      return;
    }
    const nextVal: CustomFieldValue =
      trimmed === '' ? null : def.type === 'number' ? Number(trimmed) : trimmed;
    if (def.type === 'number' && trimmed !== '' && !Number.isFinite(Number(trimmed))) {
      toast.error(`${def.name} must be a valid number`);
      return;
    }
    if (nextVal === current) {
      setEditingUrlFieldId(null);
      return;
    }
    saveMutation.mutate({ fieldId: def.id, value: nextVal });
  };

  return (
    <section
      id="section-custom-fields"
      className="rounded-xl border border-border/80 bg-card/50 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-indigo-500" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Custom Fields
          </h4>
          {saveMutation.isPending && (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
          )}
        </div>

        {canManageFields && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setIsManageOpen(true)}
            className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Manage Fields
          </Button>
        )}
      </div>

      {definitions.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground py-1">
          <span>No custom fields defined on this board yet.</span>
          {canManageFields && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsManageOpen(true)}
              className="h-7 text-xs"
            >
              Add Custom Field
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {definitions.map((def) => {
            const stored = values[def.id] ?? null;
            const draft = drafts[def.id];
            const disabledReason = canEditCard ? undefined : permissionReason('card.update');

            const isSavingThisField = savingFieldId === def.id;
            return (
              <div
                key={def.id}
                className="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-background/60 p-2.5"
                title={disabledReason}
              >
                <span className="text-[11px] font-semibold text-muted-foreground truncate">
                  {def.name}
                </span>

                {def.type === 'checkbox' && (
                  <div className="flex items-center justify-between min-h-[32px]">
                    <span className="text-xs text-foreground">
                      {stored === true ? 'Yes' : 'No'}
                    </span>
                    <Switch
                      checked={stored === true}
                      disabled={!canEditCard || isSavingThisField}
                      onCheckedChange={(checked) =>
                        saveMutation.mutate({ fieldId: def.id, value: checked ? true : null })
                      }
                      aria-label={def.name}
                    />
                  </div>
                )}

                {def.type === 'dropdown' && (
                  <Select
                    value={typeof stored === 'string' ? stored : CLEAR_VALUE}
                    onValueChange={(val) =>
                      saveMutation.mutate({
                        fieldId: def.id,
                        value: val === CLEAR_VALUE ? null : val,
                      })
                    }
                    disabled={!canEditCard || isSavingThisField}
                  >
                    <SelectTrigger className="h-8 text-xs" aria-label={def.name}>
                      <SelectValue placeholder="Select option" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={CLEAR_VALUE} className="text-xs text-muted-foreground">
                        None
                      </SelectItem>
                      {def.options.map((opt) => (
                        <SelectItem key={opt.id} value={opt.id} className="text-xs">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: opt.color }}
                            />
                            {opt.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {def.type === 'date' && (
                  <Input
                    type="date"
                    aria-label={def.name}
                    value={typeof stored === 'string' ? stored.slice(0, 10) : ''}
                    disabled={!canEditCard || isSavingThisField}
                    onChange={(e) =>
                      saveMutation.mutate({
                        fieldId: def.id,
                        value: e.target.value ? e.target.value : null,
                      })
                    }
                    className="h-8 text-xs"
                  />
                )}

                {def.type === 'url' &&
                typeof stored === 'string' &&
                stored &&
                editingUrlFieldId !== def.id ? (
                  <div className="flex items-center justify-between gap-2 min-h-[32px]">
                    <a
                      href={stored}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline truncate inline-flex items-center gap-1 min-w-0"
                    >
                      <span className="truncate">{stored}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                    {canEditCard && (
                      <button
                        type="button"
                        onClick={() => {
                          setDrafts((prev) => ({ ...prev, [def.id]: stored }));
                          setEditingUrlFieldId(def.id);
                        }}
                        aria-label={`Edit ${def.name}`}
                        className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground shrink-0"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ) : (
                  (def.type === 'text' || def.type === 'number' || def.type === 'url') && (
                    <Input
                      type={def.type === 'number' ? 'number' : 'text'}
                      aria-label={def.name}
                      placeholder={
                        def.type === 'url' ? 'https://...' : `Enter ${def.name.toLowerCase()}...`
                      }
                      value={draft !== undefined ? draft : stored !== null ? String(stored) : ''}
                      disabled={!canEditCard || isSavingThisField}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [def.id]: e.target.value }))}
                      onBlur={(e) => {
                        if (draft !== undefined) commitTextLikeField(def, e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitTextLikeField(def, e.currentTarget.value);
                        } else if (e.key === 'Escape') {
                          setDrafts((prev) => {
                            const next = { ...prev };
                            delete next[def.id];
                            return next;
                          });
                          setEditingUrlFieldId(null);
                        }
                      }}
                      className="h-8 text-xs"
                    />
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {isManageOpen && (
        <CustomFieldsModal
          boardId={boardId}
          cardId={cardId}
          isOpen={isManageOpen}
          onClose={() => setIsManageOpen(false)}
        />
      )}
    </section>
  );
}
