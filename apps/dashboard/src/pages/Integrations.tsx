import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { gitService } from '../lib/gitService';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@boardly/ui/card';
import { Button } from '@boardly/ui/button';
import {
  FaceAngry as Slack,
  GitBranchPlus as Github,
  HardDrive,
  Check,
  Loader2,
  Link as LinkIcon,
  Unlink,
  Copy,
  Trash2,
} from 'lucide-react';
import { Input } from '@boardly/ui/input';
import { toast } from 'sonner';
import { QueryError } from '../components/common/QueryError';

type IntegrationProvider = 'slack' | 'github' | 'google_drive';

interface Integration {
  id: string;
  provider: IntegrationProvider;
  isConnected: boolean;
  createdAt: string;
}

const PROVIDERS = [
  {
    id: 'slack' as IntegrationProvider,
    name: 'Slack',
    description: 'Send notifications to Slack channels when cards are moved or commented on.',
    icon: Slack,
    color: 'text-[#E01E5A]',
  },
  {
    id: 'github' as IntegrationProvider,
    name: 'GitHub',
    description: 'Link pull requests and commits to cards. Auto-move cards when PRs are merged.',
    icon: Github,
    color: 'text-gray-900 dark:text-gray-100',
  },
  {
    id: 'google_drive' as IntegrationProvider,
    name: 'Google Drive',
    description: 'Attach files and folders from Google Drive directly to cards.',
    icon: HardDrive, // closest to drive icon in lucide
    color: 'text-[#0F9D58]',
  },
];

export const Integrations: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const queryClient = useQueryClient();
  const [connectingId, setConnectingId] = useState<IntegrationProvider | null>(null);

  const {
    data: integrations,
    isLoading,
    isError: integrationsError,
    refetch: refetchIntegrations,
  } = useQuery({
    queryKey: ['integrations'],
    queryFn: async () => {
      const res = await api.get<Integration[]>('/integrations');
      return res.data;
    },
  });

  const connectMutation = useMutation({
    mutationFn: async (provider: IntegrationProvider) => {
      // simulate OAuth delay
      await new Promise((r) => setTimeout(r, 1500));
      const res = await api.post('/integrations/connect', { provider });
      return res.data;
    },
    onMutate: (provider) => {
      setConnectingId(provider);
    },
    onSuccess: () => {
      toast.success('Integration connected successfully');
      queryClient.invalidateQueries({ queryKey: ['integrations'] });
    },
    onError: () => {
      toast.error('Failed to connect integration');
    },
    onSettled: () => {
      setConnectingId(null);
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/integrations/${id}`);
    },
    onSuccess: () => {
      toast.success('Integration disconnected');
      queryClient.invalidateQueries({ queryKey: ['integrations'] });
    },
    onError: () => {
      toast.error('Failed to disconnect integration');
    },
  });

  const getIntegrationData = (providerId: IntegrationProvider) => {
    return integrations?.find((i) => i.provider === providerId);
  };

  return (
    <div className="space-y-6" aria-busy={isLoading && !integrations}>
      {!embedded && (
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Integrations</h1>
          <p className="text-muted-foreground">
            Connect your favorite tools to Boardly to supercharge your workflow.
          </p>
        </div>
      )}

      <GitReposPanel />

      {isLoading && !integrations ? (
        <div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          aria-label="Loading integrations"
        >
          {PROVIDERS.map((provider) => (
            <div key={provider.id} className="rounded-2xl border bg-card/40 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-muted animate-pulse" />
                <div className="h-5 w-20 rounded-full bg-muted/70 animate-pulse" />
              </div>
              <div className="space-y-2">
                <div className="h-4 w-1/2 rounded bg-muted animate-pulse" />
                <div className="h-3 w-full rounded bg-muted/60 animate-pulse" />
              </div>
              <div className="h-9 rounded-lg bg-muted/70 animate-pulse" />
            </div>
          ))}
        </div>
      ) : integrationsError ? (
        <QueryError
          message="Couldn't load integrations. Connected providers are not shown while this fails."
          onRetry={() => void refetchIntegrations()}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {PROVIDERS.map((provider) => {
            const integration = getIntegrationData(provider.id);
            const isConnected = integration?.isConnected;
            const isConnecting = connectingId === provider.id;

            return (
              <Card key={provider.id} className="flex flex-col">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="p-2 bg-muted rounded-lg">
                      <provider.icon className={`h-6 w-6 ${provider.color}`} />
                    </div>
                    {isConnected && (
                      <span className="inline-flex items-center rounded-full bg-green-500/10 px-2 py-1 text-xs font-medium text-green-600 dark:text-green-400 ring-1 ring-inset ring-green-500/20">
                        <Check className="mr-1 h-3 w-3" /> Connected
                      </span>
                    )}
                  </div>
                  <CardTitle className="mt-4">{provider.name}</CardTitle>
                  <CardDescription className="h-10 mt-2">{provider.description}</CardDescription>
                </CardHeader>
                <CardContent className="flex-1">
                  {/* Future settings for this integration can go here */}
                </CardContent>
                <CardFooter className="pt-4 border-t border-gray-100">
                  {isConnected ? (
                    <Button
                      variant="outline"
                      className="w-full text-red-600 hover:text-red-700 hover:bg-red-50"
                      onClick={() => disconnectMutation.mutate(integration!.id)}
                      disabled={disconnectMutation.isPending}
                    >
                      {disconnectMutation.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Unlink className="mr-2 h-4 w-4" />
                      )}
                      Disconnect
                    </Button>
                  ) : (
                    <Button
                      className="w-full"
                      onClick={() => connectMutation.mutate(provider.id)}
                      disabled={isConnecting}
                    >
                      {isConnecting ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Connecting...
                        </>
                      ) : (
                        <>
                          <LinkIcon className="mr-2 h-4 w-4" />
                          Connect
                        </>
                      )}
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

/** Real GitHub/GitLab repo linking (webhook-driven automations). */
const GitReposPanel: React.FC = () => {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState<'github' | 'gitlab'>('github');
  const [connectedProvider, setConnectedProvider] = useState<'github' | 'gitlab'>('github');
  const [owner, setOwner] = useState('');
  const [repo, setRepo] = useState('');
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const {
    data: repos = [],
    isError: reposError,
    refetch: refetchRepos,
  } = useQuery({
    queryKey: ['git', 'repos'],
    queryFn: () => gitService.listRepos(),
  });

  const connectMutation = useMutation({
    mutationFn: () => gitService.connectRepo({ provider, owner: owner.trim(), repo: repo.trim() }),
    onSuccess: (data) => {
      setRevealedSecret(data.webhookSecret);
      setConnectedProvider(data.provider === 'gitlab' ? 'gitlab' : 'github');
      setOwner('');
      setRepo('');
      toast.success(
        `Repository connected — add the webhook below on ${data.provider === 'gitlab' ? 'GitLab' : 'GitHub'}`
      );
      queryClient.invalidateQueries({ queryKey: ['git', 'repos'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to connect repository');
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => gitService.disconnectRepo(id),
    onSuccess: () => {
      toast.success('Repository disconnected');
      queryClient.invalidateQueries({ queryKey: ['git', 'repos'] });
    },
    onError: () => toast.error('Failed to disconnect repository'),
  });

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Copy failed — select manually');
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="p-2 bg-muted rounded-lg">
            <Github className="h-6 w-6 text-gray-900 dark:text-gray-100" />
          </div>
          <div>
            <CardTitle>Git Repositories</CardTitle>
            <CardDescription>
              Webhook-driven: mention ticket keys (e.g. BCW-12) in branches, commits, and pull/merge
              requests to auto-link, comment, and move cards.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="flex flex-col sm:flex-row gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (owner.trim() && repo.trim() && !connectMutation.isPending) {
              connectMutation.mutate();
            }
          }}
        >
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as 'github' | 'gitlab')}
            aria-label="Git provider"
            className="h-9 shrink-0 rounded-lg border border-input bg-background px-2 text-xs text-foreground outline-none focus:ring-1 focus:ring-primary cursor-pointer"
          >
            <option value="github">GitHub</option>
            <option value="gitlab">GitLab</option>
          </select>
          <Input
            placeholder={
              provider === 'gitlab' ? 'group/subgroup (e.g. acme/platform)' : 'owner (e.g. acme)'
            }
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            className="h-9"
            aria-label="Repository owner"
          />
          <Input
            placeholder="repo (e.g. webapp)"
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            className="h-9"
            aria-label="Repository name"
          />
          <Button
            type="submit"
            disabled={!owner.trim() || !repo.trim() || connectMutation.isPending}
            className="shrink-0 cursor-pointer"
          >
            {connectMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <LinkIcon className="mr-2 h-4 w-4" />
            )}
            Connect repo
          </Button>
        </form>

        {revealedSecret && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-1.5">
            <p className="font-semibold text-amber-700 dark:text-amber-400">
              Webhook secret (shown once — save it now):
            </p>
            <button
              type="button"
              onClick={() => copy(revealedSecret, 'Secret')}
              className="font-mono break-all bg-background border border-border rounded-lg px-2 py-1.5 w-full text-left hover:border-primary/50 cursor-pointer"
            >
              {revealedSecret}
            </button>
            <p className="text-muted-foreground">
              {connectedProvider === 'gitlab' ? (
                <>
                  GitLab → project Settings → Webhooks → Add new webhook: URL{' '}
                  <button
                    type="button"
                    onClick={() => copy(gitService.webhookUrl('gitlab'), 'Webhook URL')}
                    className="font-mono text-foreground underline underline-offset-2 cursor-pointer break-all text-left"
                  >
                    {gitService.webhookUrl('gitlab')}
                  </button>{' '}
                  · Secret token = the secret above · enable Push events + Merge request events.
                </>
              ) : (
                <>
                  GitHub → repo Settings → Webhooks → Add webhook: Payload URL{' '}
                  <button
                    type="button"
                    onClick={() => copy(gitService.webhookUrl('github'), 'Webhook URL')}
                    className="font-mono text-foreground underline underline-offset-2 cursor-pointer break-all text-left"
                  >
                    {gitService.webhookUrl('github')}
                  </button>{' '}
                  · Content type application/json · events: push + pull requests + reviews.
                </>
              )}
            </p>
          </div>
        )}

        {reposError && (
          <QueryError
            compact
            message="Couldn't load repositories."
            onRetry={() => void refetchRepos()}
          />
        )}

        {repos.length > 0 && (
          <div className="space-y-1.5">
            {repos.map((r) => (
              <div
                key={r.id}
                className="flex items-center gap-3 p-2.5 rounded-xl border border-border/60"
              >
                <Github className="w-4 h-4 text-muted-foreground shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate flex items-center gap-2">
                    <span className="truncate">
                      {r.owner}/{r.repo}
                    </span>
                    <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground border border-border">
                      {r.provider === 'gitlab' ? 'GitLab' : 'GitHub'}
                    </span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {r.linkCount} linked {r.linkCount === 1 ? 'item' : 'items'}
                    {r.lastEventAt
                      ? ` · last event ${new Date(r.lastEventAt).toLocaleString()}`
                      : ' · no events yet'}
                    {r.lastError ? ` · ⚠ ${r.lastError}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => disconnectMutation.mutate(r.id)}
                  title="Disconnect repository"
                  aria-label={`Disconnect ${r.owner}/${r.repo}`}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
      <CardFooter className="pt-4 border-t border-gray-100">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => copy(gitService.webhookUrl(provider), 'Webhook URL')}
        >
          <Copy className="mr-2 h-4 w-4" />
          Copy {provider === 'gitlab' ? 'GitLab' : 'GitHub'} webhook URL
        </Button>
      </CardFooter>
    </Card>
  );
};
