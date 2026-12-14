import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { CustomFieldDefinition, CustomFieldType } from '@boardly/shared-types';
import { customFieldsService } from '../../lib/customFieldsService';
import { getApiErrorMessage } from '../../lib/api';
import { useDialogClose } from '../../hooks/useDialogClose';
import { usePermissions, permissionReason } from '../../hooks/usePermissions';
import { QueryError } from '../common/QueryError';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Label } from '@boardly/ui/label';
import { Switch } from '@boardly/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@boardly/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@boardly/ui/dialog';
import { Eye, EyeOff, Globe, LayoutGrid, Loader2, Plus, Trash2, X } from 'lucide-react';

interface CustomFieldsModalProps {
  boardId: string;
  isOpen: boolean;
  onClose: () => void;
  cardId?: string;
}

const FIELD_TYPE_OPTIONS: Array<{ value: CustomFieldType; label: string }> = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'date', label: 'Date' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'url', label: 'URL' },
];

const OPTION_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6'];

export function CustomFieldsModal({ boardId, isOpen, onClose, cardId }: CustomFieldsModalProps) {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canUpdateBoard = can('board.update');
  const canOrgWide = can('org.update');

  const [name, setName] = useState('');
  const [type, setType] = useState<CustomFieldType>('text');
  const [scope, setScope] = useState<'board' | 'org'>('board');
  const [showOnCard, setShowOnCard] = useState(true);
  const [options, setOptions] = useState<Array<{ label: string; color: string }>>([
    { label: 'High', color: '#ef4444' },
    { label: 'Medium', color: '#eab308' },
  ]);
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [newOptionColor, setNewOptionColor] = useState(OPTION_COLORS[4]!);
  const [confirmDeleteField, setConfirmDeleteField] = useState<CustomFieldDefinition | null>(null);

  const resetForm = () => {
    setName('');
    setType('text');
    setScope('board');
    setShowOnCard(true);
    setOptions([
      { label: 'High', color: '#ef4444' },
      { label: 'Medium', color: '#eab308' },
    ]);
    setNewOptionLabel('');
  };

  const { requestClose, handleOpenChange } = useDialogClose({
    isOpen,
    onClose,
    isDirty: name.trim().length > 0,
    onDirtyRequest: resetForm,
  });

  const {
    data: definitions = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<CustomFieldDefinition[]>({
    queryKey: ['custom-fields', boardId],
    queryFn: () => customFieldsService.listForBoard(boardId),
    enabled: isOpen && Boolean(boardId),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['custom-fields', boardId] });
    queryClient.invalidateQueries({ queryKey: ['board', 'full', boardId] });
    if (cardId) queryClient.invalidateQueries({ queryKey: ['card', cardId] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      customFieldsService.create(boardId, {
        name: name.trim(),
        type,
        scope,
        showOnCard,
        options: type === 'dropdown' ? options : undefined,
      }),
    onSuccess: () => {
      resetForm();
      invalidateAll();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to create custom field'));
    },
  });

  const toggleShowOnCardMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: boolean }) =>
      customFieldsService.update(id, { showOnCard: next }),
    onSuccess: invalidateAll,
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to update field visibility'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => customFieldsService.remove(id),
    onSuccess: () => {
      setConfirmDeleteField(null);
      invalidateAll();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to delete custom field'));
    },
  });

  const handleAddOption = () => {
    const trimmed = newOptionLabel.trim();
    if (!trimmed) return;
    setOptions((prev) => [...prev, { label: trimmed, color: newOptionColor }]);
    setNewOptionLabel('');
  };

  const canSubmit =
    canUpdateBoard &&
    name.trim().length > 0 &&
    (type !== 'dropdown' || options.length > 0) &&
    !createMutation.isPending;

  return (
    <>
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="w-full max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-primary" />
              Custom Fields
            </DialogTitle>
            <DialogDescription>
              Track structured metadata on every task and choose which fields surface on Kanban
              cards.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 pt-1">
            {/* Existing definitions list */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Active Fields ({definitions.length})
              </h4>

              {isError ? (
                <QueryError message="Failed to load custom fields" onRetry={refetch} />
              ) : isLoading ? (
                <div className="h-16 rounded-lg bg-muted/40 animate-pulse" />
              ) : definitions.length === 0 ? (
                <p className="text-xs text-muted-foreground rounded-lg border border-dashed border-border p-3 text-center">
                  No custom fields configured on this board yet.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {definitions.map((field) => {
                    const isOrgWide = field.boardId === null;
                    const canModify = isOrgWide ? canOrgWide : canUpdateBoard;
                    return (
                      <div
                        key={field.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/20 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-foreground truncate">
                              {field.name}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-muted text-[10px] font-mono uppercase text-muted-foreground">
                              {field.type}
                            </span>
                            {isOrgWide && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-primary/10 text-primary text-[10px] font-medium"
                                title="Shared across all organization boards"
                              >
                                <Globe className="w-2.5 h-2.5" />
                                Org
                              </span>
                            )}
                          </div>
                          {field.type === 'dropdown' && field.options.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap pt-0.5">
                              {field.options.slice(0, 4).map((opt) => (
                                <span
                                  key={opt.id}
                                  className="px-1.5 py-0.2 rounded text-[10px] border"
                                  style={{
                                    backgroundColor: `${opt.color}18`,
                                    borderColor: `${opt.color}40`,
                                    color: opt.color,
                                  }}
                                >
                                  {opt.label}
                                </span>
                              ))}
                              {field.options.length > 4 && (
                                <span className="text-[10px] text-muted-foreground">
                                  +{field.options.length - 4}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={!canModify || toggleShowOnCardMutation.isPending}
                            onClick={() =>
                              toggleShowOnCardMutation.mutate({
                                id: field.id,
                                next: !field.showOnCard,
                              })
                            }
                            title={
                              canModify
                                ? field.showOnCard
                                  ? 'Shown on Kanban card front (click to hide)'
                                  : 'Hidden from Kanban card front (click to show)'
                                : permissionReason(isOrgWide ? 'org.update' : 'board.update')
                            }
                            aria-label={`Toggle card front visibility for ${field.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
                          >
                            {field.showOnCard ? (
                              <Eye className="w-3.5 h-3.5 text-primary" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={!canModify}
                            onClick={() => setConfirmDeleteField(field)}
                            title={
                              canModify
                                ? `Delete ${field.name}`
                                : permissionReason(isOrgWide ? 'org.update' : 'board.update')
                            }
                            aria-label={`Delete custom field ${field.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Create field form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (canSubmit) createMutation.mutate();
              }}
              className="rounded-xl border border-border bg-card p-3.5 space-y-3"
            >
              <h4 className="text-xs font-semibold text-foreground">Add Custom Field</h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="cf-name" className="text-xs">
                    Field name
                  </Label>
                  <Input
                    id="cf-name"
                    placeholder="e.g. Severity, PR Link, Budget"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={80}
                    disabled={!canUpdateBoard || createMutation.isPending}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Field type</Label>
                  <Select
                    value={type}
                    onValueChange={(val) => setType(val as CustomFieldType)}
                    disabled={!canUpdateBoard || createMutation.isPending}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FIELD_TYPE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className="text-xs">
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {type === 'dropdown' && (
                <div className="space-y-2 rounded-lg bg-muted/30 border border-border/70 p-2.5">
                  <span className="text-[11px] font-medium text-muted-foreground block">
                    Dropdown options
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {options.map((opt, idx) => (
                      <span
                        key={`${opt.label}-${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs border"
                        style={{
                          backgroundColor: `${opt.color}18`,
                          borderColor: `${opt.color}40`,
                          color: opt.color,
                        }}
                      >
                        {opt.label}
                        <button
                          type="button"
                          onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Remove option ${opt.label}`}
                          className="hover:opacity-70"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      placeholder="New option label"
                      value={newOptionLabel}
                      onChange={(e) => setNewOptionLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddOption();
                        }
                      }}
                      className="h-8 text-xs flex-1 min-w-[140px]"
                    />
                    <div className="flex items-center gap-1">
                      {OPTION_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewOptionColor(c)}
                          aria-label={`Select color ${c}`}
                          className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                            newOptionColor === c
                              ? 'border-foreground scale-110'
                              : 'border-transparent'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleAddOption}
                      disabled={!newOptionLabel.trim()}
                      className="h-8 text-xs"
                    >
                      Add
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <Switch checked={showOnCard} onCheckedChange={setShowOnCard} />
                  <span>Show on Kanban card front</span>
                </label>

                {canOrgWide && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <Switch
                      checked={scope === 'org'}
                      onCheckedChange={(v) => setScope(v ? 'org' : 'board')}
                    />
                    <span>Share across all boards</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" onClick={requestClose}>
                  Close
                </Button>
                <Button type="submit" size="sm" disabled={!canSubmit} className="gap-1.5">
                  {createMutation.isPending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Adding...
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      Add Field
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDeleteField !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteField(null);
        }}
        title="Delete custom field?"
        description={`Deleting "${confirmDeleteField?.name ?? ''}" removes all saved values for this field from cards.`}
        confirmLabel="Delete Field"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (confirmDeleteField) deleteMutation.mutate(confirmDeleteField.id);
        }}
      />
    </>
  );
}
