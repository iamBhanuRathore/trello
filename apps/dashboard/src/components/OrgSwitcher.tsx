import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { useDialogClose } from '../hooks/useDialogClose';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Label } from '@boardly/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@boardly/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@boardly/ui/dropdown-menu';
import {
  AlertCircle,
  Building2,
  Check,
  ChevronsUpDown,
  LayoutDashboard,
  Loader2,
  Plus,
} from 'lucide-react';

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  role: string;
  planTier: string;
}

interface OrgSwitcherProps {
  isCollapsed: boolean;
  onSwitched?: () => void;
}

function formatRoleLabel(role: string): string {
  return role
    .split('_')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

export function OrgSwitcher({ isCollapsed, onSwitched }: OrgSwitcherProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const switchOrganization = useAuthStore((s) => s.switchOrganization);
  const createOrganization = useAuthStore((s) => s.createOrganization);

  const [isSwitchingId, setIsSwitchingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [createError, setCreateError] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const {
    data: organizations = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<OrganizationSummary[]>({
    queryKey: ['auth', 'organizations'],
    queryFn: async () => (await api.get('/auth/organizations')).data,
    enabled: Boolean(user?.id),
    staleTime: 60_000,
  });

  const createDialog = useDialogClose({
    isOpen: createOpen,
    onClose: () => {
      if (isCreating) return;
      setCreateOpen(false);
      setOrgName('');
      setCreateError('');
    },
  });

  const activeOrg = organizations.find((o) => o.id === user?.organizationId);
  const displayName = activeOrg?.name || user?.organizationName || 'Boardly';
  const displayTier = activeOrg?.planTier ? activeOrg.planTier.toUpperCase() : 'PRO';

  const handleSelectOrg = async (targetOrgId: string) => {
    if (isSwitchingId || targetOrgId === user?.organizationId) return;
    setIsSwitchingId(targetOrgId);
    try {
      await switchOrganization(targetOrgId);
      await queryClient.invalidateQueries({ queryKey: ['auth', 'organizations'] });
      navigate('/', { replace: true });
      onSwitched?.();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Failed to switch organization'));
    } finally {
      setIsSwitchingId(null);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = orgName.trim();
    if (trimmed.length < 2 || isCreating) return;
    setCreateError('');
    setIsCreating(true);
    try {
      await createOrganization(trimmed);
      setCreateOpen(false);
      setOrgName('');
      await queryClient.invalidateQueries({ queryKey: ['auth', 'organizations'] });
      navigate('/', { replace: true });
      onSwitched?.();
    } catch (err: unknown) {
      setCreateError(getApiErrorMessage(err, 'Unable to create organization. Please try again.'));
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            isCollapsed ? (
              <button
                type="button"
                aria-label="Switch organization"
                title={`${displayName} — Switch organization`}
                className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xs hover:scale-105 transition-transform cursor-pointer"
              >
                <LayoutDashboard className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                aria-label="Switch organization"
                className="w-full min-h-[38px] flex items-center justify-between gap-2 px-1.5 py-1 rounded-xl hover:bg-sidebar-accent/70 transition-colors cursor-pointer text-left group"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                    <LayoutDashboard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm tracking-tight text-sidebar-foreground truncate">
                        Boardly
                      </span>
                      <span className="text-[10px] uppercase font-semibold tracking-wider px-1.5 py-0.2 rounded-md bg-primary/10 text-primary border border-primary/20 shrink-0">
                        {displayTier}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5">
                      {displayName}
                    </p>
                  </div>
                </div>
                <ChevronsUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0 opacity-70" />
              </button>
            )
          }
        />

        <DropdownMenuContent align="start" side="bottom" className="w-64">
          <div className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Organizations
          </div>

          {isError ? (
            <div className="px-2 py-2 text-xs text-destructive space-y-1.5">
              <p>Could not load organizations.</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                className="h-7 text-xs w-full"
              >
                Retry
              </Button>
            </div>
          ) : isLoading ? (
            <div className="px-2 py-3 flex items-center justify-center text-xs text-muted-foreground gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading organizations...
            </div>
          ) : (
            organizations.map((org) => {
              const isActive = org.id === user?.organizationId;
              const isBusy = isSwitchingId === org.id;
              return (
                <DropdownMenuItem
                  key={org.id}
                  onClick={() => handleSelectOrg(org.id)}
                  disabled={Boolean(isSwitchingId)}
                  className="flex items-center justify-between gap-2 py-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-6 h-6 rounded-md bg-primary/10 text-primary text-[11px] font-bold flex items-center justify-center shrink-0">
                      {org.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{org.name}</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {formatRoleLabel(org.role)}
                      </p>
                    </div>
                  </div>
                  {isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-primary" />
                  ) : isActive ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-primary" />
                  ) : null}
                </DropdownMenuItem>
              );
            })
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              setCreateError('');
              setOrgName('');
              setCreateOpen(true);
            }}
            className="gap-2 py-2 text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-primary" />
            <span>Create organization…</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={createOpen} onOpenChange={createDialog.handleOpenChange}>
        <DialogContent className="w-full max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" />
              Create organization
            </DialogTitle>
            <DialogDescription>
              Start a separate Free-tier organization with its own workspaces, members, and billing.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {createError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-start gap-2 text-xs text-destructive"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="switcher-create-org-name" className="text-xs font-semibold">
                Organization name
              </Label>
              <Input
                id="switcher-create-org-name"
                type="text"
                placeholder="Acme Ventures"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                minLength={2}
                maxLength={120}
                required
                autoFocus
                disabled={isCreating}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={createDialog.requestClose}
                disabled={isCreating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={orgName.trim().length < 2 || isCreating}>
                {isCreating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Creating...
                  </>
                ) : (
                  'Create organization'
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
