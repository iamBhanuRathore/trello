import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, Check, Pencil, Plus, Trash2, UserCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { componentsService, type BoardComponent } from '../../../lib/componentsService';
import { getApiErrorMessage } from '../../../lib/api';
import type { OrgMember } from '../../../lib/orgService';
import { QueryError } from '../../../components/common/QueryError';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useDialogClose } from '../../../hooks/useDialogClose';

export interface BoardSummary {
  id: string;
  name: string;
  projectName: string;
}

interface BoardComponentsTabProps {
  boards: BoardSummary[];
  boardsLoading: boolean;
  boardsError: boolean;
  refetchBoards: () => void;
  selectedBoardId: string | null;
  onSelectBoard: (boardId: string) => void;
  members: OrgMember[];
  canManageBoard: boolean;
}

export function BoardComponentsTab({
  boards,
  boardsLoading,
  boardsError,
  refetchBoards,
  selectedBoardId,
  onSelectBoard,
  members,
  canManageBoard,
}: BoardComponentsTabProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [leadUserId, setLeadUserId] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editLeadUserId, setEditLeadUserId] = useState('');
  const [deleting, setDeleting] = useState<BoardComponent | null>(null);

  const deleteDialog = useDialogClose({
    isOpen: deleting !== null,
    onClose: () => setDeleting(null),
  });

  const {
    data: components = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['boardComponents', selectedBoardId],
    queryFn: () => componentsService.listBoardComponents(selectedBoardId!),
    enabled: !!selectedBoardId,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      componentsService.createComponent({
        boardId: selectedBoardId!,
        name: name.trim(),
        description: description.trim() || undefined,
        leadUserId: leadUserId || undefined,
      }),
    onSuccess: () => {
      setName('');
      setDescription('');
      setLeadUserId('');
      void queryClient.invalidateQueries({ queryKey: ['boardComponents', selectedBoardId] });
      toast.success('Component created');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to create component')),
  });

  const updateMutation = useMutation({
    mutationFn: (id: string) =>
      componentsService.updateComponent(id, {
        name: editName.trim(),
        description: editDescription.trim() || null,
        leadUserId: editLeadUserId || null,
      }),
    onSuccess: () => {
      setEditingId(null);
      void queryClient.invalidateQueries({ queryKey: ['boardComponents', selectedBoardId] });
      toast.success('Component updated');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to update component')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => componentsService.deleteComponent(id),
    onSuccess: () => {
      setDeleting(null);
      void queryClient.invalidateQueries({ queryKey: ['boardComponents', selectedBoardId] });
      void queryClient.invalidateQueries({ queryKey: ['assignmentRules'] });
      toast.success('Component deleted');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to delete component')),
  });

  const memberName = (uid?: string | null) => {
    if (!uid) return 'No component lead';
    return members.find((m) => m.id === uid)?.name || 'Unknown member';
  };

  return (
    <div className="space-y-5">
      {/* Board Selector */}
      <div className="p-4 rounded-xl border border-border bg-card space-y-2">
        <label
          htmlFor="component-board-select"
          className="text-xs font-semibold text-foreground block"
        >
          Target Board
        </label>
        {boardsError ? (
          <QueryError compact message="Couldn't load boards." onRetry={refetchBoards} />
        ) : (
          <select
            id="component-board-select"
            value={selectedBoardId || ''}
            onChange={(e) => {
              onSelectBoard(e.target.value);
              setEditingId(null);
            }}
            disabled={boardsLoading}
            className="w-full sm:max-w-sm h-9 rounded-lg border border-input bg-background px-3 text-xs outline-none focus:ring-1 focus:ring-primary cursor-pointer"
          >
            {boards.length === 0 ? (
              <option value="">{boardsLoading ? 'Loading boards…' : 'No boards found'}</option>
            ) : (
              boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.projectName})
                </option>
              ))
            )}
          </select>
        )}
      </div>

      {/* Create Component Form */}
      {selectedBoardId && canManageBoard && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && !createMutation.isPending) createMutation.mutate();
          }}
          className="p-4 rounded-xl border border-border bg-card space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Plus className="w-4 h-4 text-primary" />
            <span>New Component</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Component name (e.g. Auth, Billing)"
              aria-label="Component name"
              className="h-9 text-xs"
            />
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              aria-label="Component description"
              className="h-9 text-xs"
            />
            <select
              value={leadUserId}
              onChange={(e) => setLeadUserId(e.target.value)}
              aria-label="Component lead"
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="">No lead (inherit board/project rule)</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  Lead: {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              disabled={!name.trim() || createMutation.isPending}
              className="gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Component
            </Button>
          </div>
        </form>
      )}

      {/* Components List */}
      {selectedBoardId && (
        <div className="rounded-xl border border-border bg-card divide-y divide-border/70">
          {isError ? (
            <div className="p-4">
              <QueryError
                compact
                message="Couldn't load components."
                onRetry={() => void refetch()}
              />
            </div>
          ) : isLoading ? (
            <div className="p-6 text-xs text-muted-foreground">Loading components…</div>
          ) : components.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground space-y-1.5">
              <Boxes className="w-7 h-7 mx-auto text-muted-foreground/40" />
              <p>No components defined for this board yet.</p>
            </div>
          ) : (
            components.map((comp) => {
              const isEdit = editingId === comp.id;
              return (
                <div
                  key={comp.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  {isEdit ? (
                    <form
                      className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (editName.trim() && !updateMutation.isPending) {
                          updateMutation.mutate(comp.id);
                        }
                      }}
                    >
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label="Edit component name"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Description"
                        aria-label="Edit component description"
                        className="h-8 text-xs"
                      />
                      <select
                        value={editLeadUserId}
                        onChange={(e) => setEditLeadUserId(e.target.value)}
                        aria-label="Edit component lead"
                        className="h-8 rounded-lg border border-input bg-background px-2 text-xs"
                      >
                        <option value="">No lead</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <div className="sm:col-span-3 flex justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingId(null)}
                        >
                          <X className="w-3.5 h-3.5 mr-1" /> Cancel
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!editName.trim() || updateMutation.isPending}
                        >
                          <Check className="w-3.5 h-3.5 mr-1" /> Save
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">{comp.name}</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted text-[11px] text-muted-foreground border border-border">
                            <UserCheck className="w-3 h-3" />
                            {memberName(comp.leadUserId)}
                          </span>
                        </div>
                        {comp.description && (
                          <p className="text-xs text-muted-foreground">{comp.description}</p>
                        )}
                      </div>
                      {canManageBoard && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Edit ${comp.name}`}
                            onClick={() => {
                              setEditingId(comp.id);
                              setEditName(comp.name);
                              setEditDescription(comp.description || '');
                              setEditLeadUserId(comp.leadUserId || '');
                            }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Delete ${comp.name}`}
                            className="text-rose-500 hover:bg-rose-500/10"
                            onClick={() => setDeleting(comp)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={deleteDialog.handleOpenChange}
        title="Delete Component"
        description={`Delete "${deleting?.name || 'this component'}"? Cards will be detached and component-scoped assignment rules will be removed.`}
        confirmLabel="Delete Component"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleting) deleteMutation.mutate(deleting.id);
        }}
      />
    </div>
  );
}
