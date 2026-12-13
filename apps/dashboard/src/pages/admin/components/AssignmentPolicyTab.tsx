import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, GitBranch, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@boardly/ui/button';
import {
  componentsService,
  type AssignmentRule,
  type BoardComponent,
} from '../../../lib/componentsService';
import { getApiErrorMessage, getRoles } from '../../../lib/api';
import type { OrgMember } from '../../../lib/orgService';
import { QueryError } from '../../../components/common/QueryError';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useDialogClose } from '../../../hooks/useDialogClose';
import type { BoardSummary } from './BoardComponentsTab';

interface ProjectSummary {
  id: string;
  name: string;
}

interface AssignmentPolicyTabProps {
  projects: ProjectSummary[];
  boards: BoardSummary[];
  selectedBoardId: string | null;
  members: OrgMember[];
  canManageOrg: boolean;
}

export function AssignmentPolicyTab({
  projects,
  boards,
  selectedBoardId,
  members,
  canManageOrg,
}: AssignmentPolicyTabProps) {
  const queryClient = useQueryClient();

  const [allowUnassigned, setAllowUnassigned] = useState(true);
  const [strategy, setStrategy] = useState<'lead' | 'unassigned'>('unassigned');
  const [defaultAssigneeId, setDefaultAssigneeId] = useState<string>('');

  const [scopeKind, setScopeKind] = useState<'org' | 'project' | 'board' | 'component'>('org');
  const [scopeId, setScopeId] = useState('');
  const [targetKind, setTargetKind] = useState<'role' | 'user'>('role');
  const [targetId, setTargetId] = useState('');
  const [ruleToDelete, setRuleToDelete] = useState<AssignmentRule | null>(null);

  const deleteDialog = useDialogClose({
    isOpen: ruleToDelete !== null,
    onClose: () => setRuleToDelete(null),
  });

  const {
    data: policy,
    isError: policyError,
    refetch: refetchPolicy,
  } = useQuery({
    queryKey: ['assignmentPolicy'],
    queryFn: () => componentsService.getAssignmentPolicy(),
  });

  const {
    data: rules = [],
    isError: rulesError,
    refetch: refetchRules,
  } = useQuery({
    queryKey: ['assignmentRules'],
    queryFn: () => componentsService.listAssignmentRules(),
  });

  const {
    data: roles = [],
    isError: rolesError,
    refetch: refetchRoles,
  } = useQuery({
    queryKey: ['roles'],
    queryFn: getRoles,
  });

  const { data: boardComponents = [] } = useQuery<BoardComponent[]>({
    queryKey: ['boardComponents', selectedBoardId],
    queryFn: () => componentsService.listBoardComponents(selectedBoardId!),
    enabled: !!selectedBoardId,
  });

  useEffect(() => {
    if (!policy) return;
    setAllowUnassigned(policy.allowUnassigned);
    setStrategy(policy.defaultAssigneeStrategy);
    setDefaultAssigneeId(policy.defaultAssigneeId || '');
  }, [policy]);

  const isPolicyDirty = useMemo(() => {
    if (!policy) return false;
    return (
      allowUnassigned !== policy.allowUnassigned ||
      strategy !== policy.defaultAssigneeStrategy ||
      (defaultAssigneeId || null) !== (policy.defaultAssigneeId || null)
    );
  }, [policy, allowUnassigned, strategy, defaultAssigneeId]);

  const savePolicyMutation = useMutation({
    mutationFn: () =>
      componentsService.updateAssignmentPolicy({
        allowUnassigned,
        defaultAssigneeStrategy: strategy,
        defaultAssigneeId: defaultAssigneeId || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['assignmentPolicy'] });
      toast.success('Assignment policy saved');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to update assignment policy')),
  });

  const upsertRuleMutation = useMutation({
    mutationFn: () =>
      componentsService.upsertAssignmentRule({
        projectId: scopeKind === 'project' ? scopeId : undefined,
        boardId: scopeKind === 'board' ? scopeId : undefined,
        componentId: scopeKind === 'component' ? scopeId : undefined,
        defaultRoleId: targetKind === 'role' ? targetId : undefined,
        defaultUserId: targetKind === 'user' ? targetId : undefined,
      }),
    onSuccess: () => {
      setTargetId('');
      void queryClient.invalidateQueries({ queryKey: ['assignmentRules'] });
      toast.success('Assignment rule saved');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save assignment rule')),
  });

  const deleteRuleMutation = useMutation({
    mutationFn: (id: string) => componentsService.deleteAssignmentRule(id),
    onSuccess: () => {
      setRuleToDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['assignmentRules'] });
      toast.success('Assignment rule deleted');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to delete assignment rule')),
  });

  const teamRoles = useMemo(
    () => (Array.isArray(roles) ? roles.filter((r: any) => !r.isSystemRole) : []),
    [roles]
  );

  const scopeLabel = (rule: AssignmentRule) => {
    if (rule.componentId) {
      const comp = boardComponents.find((c) => c.id === rule.componentId);
      return `Component: ${comp?.name || rule.componentId.slice(0, 8)}`;
    }
    if (rule.boardId) {
      const b = boards.find((x) => x.id === rule.boardId);
      return `Board: ${b?.name || rule.boardId.slice(0, 8)}`;
    }
    if (rule.projectId) {
      const p = projects.find((x) => x.id === rule.projectId);
      return `Project: ${p?.name || rule.projectId.slice(0, 8)}`;
    }
    return 'Organization Default';
  };

  const targetLabel = (rule: AssignmentRule) => {
    if (rule.defaultUserId) {
      const u = members.find((m) => m.id === rule.defaultUserId);
      return `User → ${u?.name || rule.defaultUserId.slice(0, 8)}`;
    }
    if (rule.defaultRoleId) {
      const r = (roles as any[]).find((x) => x.id === rule.defaultRoleId);
      return `Team Role → ${r?.name || rule.defaultRoleId.slice(0, 8)}`;
    }
    return 'Unassigned';
  };

  const canSubmitRule =
    canManageOrg &&
    !!targetId &&
    (scopeKind === 'org' || !!scopeId) &&
    !upsertRuleMutation.isPending;

  return (
    <div className="space-y-6">
      {/* Precedence Explainer */}
      <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 text-xs text-foreground flex items-start gap-2.5">
        <GitBranch className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold">Auto-Assignment Precedence:</span> Component Rule →
          Component Lead → Board Rule → Project Rule → Org Rule → Org Fallback Assignee.
        </div>
      </div>

      {/* Org Assignment Policy */}
      <div className="p-4 rounded-xl border border-border bg-card space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <span>Organization Assignment Policy</span>
        </div>
        {policyError ? (
          <QueryError
            compact
            message="Couldn't load assignment policy."
            onRetry={() => void refetchPolicy()}
          />
        ) : (
          <div className="space-y-4">
            <label className="flex items-center gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={allowUnassigned}
                disabled={!canManageOrg}
                onChange={(e) => setAllowUnassigned(e.target.checked)}
                className="rounded border-input"
              />
              <span>Allow cards to be created without an assignee when no rule matches</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="policy-strategy-select"
                  className="text-xs font-medium text-muted-foreground block mb-1"
                >
                  Fallback Strategy
                </label>
                <select
                  id="policy-strategy-select"
                  value={strategy}
                  disabled={!canManageOrg}
                  onChange={(e) => setStrategy(e.target.value as 'lead' | 'unassigned')}
                  className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                >
                  <option value="unassigned">Leave unassigned if no rule matches</option>
                  <option value="lead">Assign to Lead / fallback assignee</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="policy-default-user-select"
                  className="text-xs font-medium text-muted-foreground block mb-1"
                >
                  Org Fallback Assignee
                </label>
                <select
                  id="policy-default-user-select"
                  value={defaultAssigneeId}
                  disabled={!canManageOrg}
                  onChange={(e) => setDefaultAssigneeId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">None</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.email})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {canManageOrg && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={!isPolicyDirty || savePolicyMutation.isPending}
                  onClick={() => savePolicyMutation.mutate()}
                  className="gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {isPolicyDirty ? 'Save Policy' : 'Policy Saved'}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scoped Assignment Rules */}
      <div className="p-4 rounded-xl border border-border bg-card space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Scoped Assignment Rules</h3>
        </div>

        {canManageOrg && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (canSubmitRule) upsertRuleMutation.mutate();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 p-3 rounded-xl bg-muted/30 border border-border/60"
          >
            <select
              value={scopeKind}
              onChange={(e) => {
                const next = e.target.value as typeof scopeKind;
                setScopeKind(next);
                setScopeId('');
              }}
              aria-label="Rule scope type"
              className="h-9 rounded-lg border border-input bg-background px-2 text-xs"
            >
              <option value="org">Organization</option>
              <option value="project">Project</option>
              <option value="board">Board</option>
              <option value="component">Component</option>
            </select>

            {scopeKind === 'org' ? (
              <div className="h-9 rounded-lg border border-border/50 bg-muted/40 px-2.5 flex items-center text-xs text-muted-foreground">
                Whole Organization
              </div>
            ) : scopeKind === 'project' ? (
              <select
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                aria-label="Target project"
                className="h-9 rounded-lg border border-input bg-background px-2 text-xs"
              >
                <option value="">Select project…</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ) : scopeKind === 'board' ? (
              <select
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                aria-label="Target board"
                className="h-9 rounded-lg border border-input bg-background px-2 text-xs"
              >
                <option value="">Select board…</option>
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                aria-label="Target component"
                className="h-9 rounded-lg border border-input bg-background px-2 text-xs"
              >
                <option value="">Select component…</option>
                {boardComponents.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}

            <div className="flex gap-1.5">
              <select
                value={targetKind}
                onChange={(e) => {
                  setTargetKind(e.target.value as 'role' | 'user');
                  setTargetId('');
                }}
                aria-label="Assignee target type"
                className="h-9 rounded-lg border border-input bg-background px-2 text-xs shrink-0"
              >
                <option value="role">Team Role</option>
                <option value="user">User</option>
              </select>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                aria-label="Assignee target value"
                className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-xs"
              >
                <option value="">Select…</option>
                {targetKind === 'role'
                  ? teamRoles.map((r: any) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))
                  : members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
              </select>
            </div>

            <Button type="submit" size="sm" disabled={!canSubmitRule} className="h-9 gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              Save Rule
            </Button>
          </form>
        )}

        {rolesError && (
          <QueryError
            compact
            message="Couldn't load team roles."
            onRetry={() => void refetchRoles()}
          />
        )}

        {rulesError ? (
          <QueryError
            compact
            message="Couldn't load assignment rules."
            onRetry={() => void refetchRules()}
          />
        ) : rules.length === 0 ? (
          <p className="text-xs text-muted-foreground italic py-3">
            No scoped assignment rules configured yet.
          </p>
        ) : (
          <div className="divide-y divide-border/70 border border-border rounded-xl">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-foreground">{scopeLabel(rule)}</p>
                  <p className="text-muted-foreground">{targetLabel(rule)}</p>
                </div>
                {canManageOrg && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete rule ${scopeLabel(rule)}`}
                    className="text-rose-500 hover:bg-rose-500/10"
                    onClick={() => setRuleToDelete(rule)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={ruleToDelete !== null}
        onOpenChange={deleteDialog.handleOpenChange}
        title="Delete Assignment Rule"
        description={`Remove the assignment rule for "${ruleToDelete ? scopeLabel(ruleToDelete) : 'this scope'}"?`}
        confirmLabel="Delete Rule"
        variant="destructive"
        isLoading={deleteRuleMutation.isPending}
        onConfirm={() => {
          if (ruleToDelete) deleteRuleMutation.mutate(ruleToDelete.id);
        }}
      />
    </div>
  );
}
