import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Shield, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@boardly/ui/button';
import { componentsService } from '../../../lib/componentsService';
import { getApiErrorMessage, getRoles } from '../../../lib/api';
import type { OrgMember } from '../../../lib/orgService';
import { QueryError } from '../../../components/common/QueryError';

interface MemberTeamRolesTabProps {
  members: OrgMember[];
  membersError: boolean;
  refetchMembers: () => void;
  canManageOrg: boolean;
}

export function MemberTeamRolesTab({
  members,
  membersError,
  refetchMembers,
  canManageOrg,
}: MemberTeamRolesTabProps) {
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string>(members[0]?.id || '');
  const activeUserId = selectedUserId || members[0]?.id || '';
  const [roleToAssign, setRoleToAssign] = useState('');

  const {
    data: roles = [],
    isError: rolesError,
    refetch: refetchRoles,
  } = useQuery({
    queryKey: ['roles'],
    queryFn: getRoles,
  });

  const {
    data: heldRoles = [],
    isLoading: heldLoading,
    isError: heldError,
    refetch: refetchHeld,
  } = useQuery({
    queryKey: ['memberTeamRoles', activeUserId],
    queryFn: () => componentsService.listMemberTeamRoles(activeUserId),
    enabled: !!activeUserId,
  });

  const assignMutation = useMutation({
    mutationFn: () => componentsService.assignMemberTeamRole(activeUserId, roleToAssign),
    onSuccess: () => {
      setRoleToAssign('');
      void queryClient.invalidateQueries({ queryKey: ['memberTeamRoles', activeUserId] });
      toast.success('Team role assigned');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to assign team role')),
  });

  const removeMutation = useMutation({
    mutationFn: (roleId: string) => componentsService.removeMemberTeamRole(activeUserId, roleId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['memberTeamRoles', activeUserId] });
      toast.success('Team role removed');
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to remove team role')),
  });

  const teamRoles = useMemo(
    () => (Array.isArray(roles) ? roles.filter((r: any) => !r.isSystemRole) : []),
    [roles]
  );

  const heldIds = useMemo(() => new Set(heldRoles.map((r) => r.roleId)), [heldRoles]);
  const availableRoles = useMemo(
    () => teamRoles.filter((r: any) => !heldIds.has(r.id)),
    [teamRoles, heldIds]
  );

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-xl border border-border bg-card space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Users className="w-4 h-4 text-primary" />
          <span>Member Team Roles (Lead / Developer / Tester)</span>
        </div>
        <p className="text-xs text-muted-foreground">
          Attach company-configurable team roles to members so role-targeted assignment rules
          resolve deterministically.
        </p>

        {membersError ? (
          <QueryError compact message="Couldn't load members." onRetry={refetchMembers} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="member-team-role-select"
                className="text-xs font-medium text-muted-foreground block mb-1"
              >
                Select Member
              </label>
              <select
                id="member-team-role-select"
                value={activeUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.email})
                  </option>
                ))}
              </select>
            </div>

            {canManageOrg && activeUserId && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (roleToAssign && !assignMutation.isPending) assignMutation.mutate();
                }}
                className="flex items-end gap-2"
              >
                <div className="flex-1 min-w-0">
                  <label
                    htmlFor="assign-team-role-select"
                    className="text-xs font-medium text-muted-foreground block mb-1"
                  >
                    Attach Team Role
                  </label>
                  <select
                    id="assign-team-role-select"
                    value={roleToAssign}
                    onChange={(e) => setRoleToAssign(e.target.value)}
                    className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="">
                      {availableRoles.length ? 'Select role…' : 'No more team roles'}
                    </option>
                    {availableRoles.map((r: any) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!roleToAssign || assignMutation.isPending}
                  className="h-9 gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Assign
                </Button>
              </form>
            )}
          </div>
        )}

        {rolesError && (
          <QueryError compact message="Couldn't load roles." onRetry={() => void refetchRoles()} />
        )}

        {activeUserId && (
          <div className="border border-border rounded-xl divide-y divide-border/70">
            {heldError ? (
              <div className="p-3">
                <QueryError
                  compact
                  message="Couldn't load member roles."
                  onRetry={() => void refetchHeld()}
                />
              </div>
            ) : heldLoading ? (
              <div className="p-4 text-xs text-muted-foreground">Loading assigned team roles…</div>
            ) : heldRoles.length === 0 ? (
              <div className="p-4 text-xs text-muted-foreground italic">
                No team roles assigned to this member yet.
              </div>
            ) : (
              heldRoles.map((hr) => (
                <div key={hr.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Shield className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="font-semibold truncate">{hr.roleName}</span>
                    {hr.description && (
                      <span className="text-muted-foreground truncate hidden sm:inline">
                        — {hr.description}
                      </span>
                    )}
                  </div>
                  {canManageOrg && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${hr.roleName}`}
                      className="text-rose-500 hover:bg-rose-500/10"
                      onClick={() => removeMutation.mutate(hr.roleId)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
