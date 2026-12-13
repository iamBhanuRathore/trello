import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Boxes, GitBranch, Users } from 'lucide-react';
import { api } from '../../lib/api';
import { orgService } from '../../lib/orgService';
import { useAuthStore } from '../../store/authStore';
import { usePermissions } from '../../hooks/usePermissions';
import { QueryError } from '../../components/common/QueryError';
import { BoardComponentsTab, type BoardSummary } from './components/BoardComponentsTab';
import { AssignmentPolicyTab } from './components/AssignmentPolicyTab';
import { MemberTeamRolesTab } from './components/MemberTeamRolesTab';

type AdminTab = 'components' | 'assignment' | 'team-roles';

export function ComponentsAdmin() {
  const organizationId = useAuthStore((s) => s.user?.organizationId);
  const { can } = usePermissions();
  const canManageBoard = can('board.update');
  const canManageOrg = can('org.update');

  const [tab, setTab] = useState<AdminTab>('components');
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);

  const {
    data: tree = [],
    isLoading: boardsLoading,
    isError: boardsError,
    refetch: refetchBoards,
  } = useQuery<any[]>({
    queryKey: ['workspaces', 'tree'],
    queryFn: async () => (await api.get('/workspaces/tree')).data,
    staleTime: 30_000,
  });

  const {
    data: memberPage,
    isError: membersError,
    refetch: refetchMembers,
  } = useQuery({
    queryKey: ['orgMembersList', organizationId],
    queryFn: () => orgService.getMembersWithCount(organizationId!, { limit: 100, offset: 0 }),
    enabled: !!organizationId,
    staleTime: 60_000,
  });

  const members = memberPage?.members ?? [];

  const { projects, boards } = useMemo(() => {
    const projectList: Array<{ id: string; name: string }> = [];
    const boardList: BoardSummary[] = [];
    for (const ws of tree || []) {
      for (const proj of ws.projects || []) {
        projectList.push({ id: proj.id, name: proj.name });
        for (const b of proj.boards || []) {
          boardList.push({ id: b.id, name: b.name, projectName: proj.name });
        }
      }
    }
    return { projects: projectList, boards: boardList };
  }, [tree]);

  useEffect(() => {
    if (!selectedBoardId && boards.length > 0) {
      setSelectedBoardId(boards[0]!.id);
    }
  }, [boards, selectedBoardId]);

  const tabs: Array<{
    id: AdminTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'components', label: 'Components', Icon: Boxes },
    { id: 'assignment', label: 'Assignment Rules & Policy', Icon: GitBranch },
    { id: 'team-roles', label: 'Member Team Roles', Icon: Users },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Components & Auto-Assignment</h1>
        <p className="text-sm text-muted-foreground">
          Configure board components with leads, scoped auto-assignment rules, fallback policy, and
          member team roles.
        </p>
      </div>

      {membersError && (
        <QueryError
          compact
          message="Couldn't load organization members."
          onRetry={() => void refetchMembers()}
        />
      )}

      <div
        role="tablist"
        aria-label="Components and assignment sections"
        className="flex flex-wrap gap-1.5 border-b border-border pb-2"
      >
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              tab === id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'components' && (
        <BoardComponentsTab
          boards={boards}
          boardsLoading={boardsLoading}
          boardsError={boardsError}
          refetchBoards={() => void refetchBoards()}
          selectedBoardId={selectedBoardId}
          onSelectBoard={setSelectedBoardId}
          members={members}
          canManageBoard={canManageBoard}
        />
      )}

      {tab === 'assignment' && (
        <AssignmentPolicyTab
          projects={projects}
          boards={boards}
          selectedBoardId={selectedBoardId}
          members={members}
          canManageOrg={canManageOrg}
        />
      )}

      {tab === 'team-roles' && (
        <MemberTeamRolesTab
          members={members}
          membersError={membersError}
          refetchMembers={() => void refetchMembers()}
          canManageOrg={canManageOrg}
        />
      )}
    </div>
  );
}
