import { timingSafeEqual } from 'node:crypto';
import type { GitHubWebhookPayload } from './service';

// ─── GitLab webhooks ─────────────────────────────────────────────────────────
// GitLab payloads are normalized into the GitHub-shaped internal payload at
// this edge so push/MR/review handling (linking, bot comments, stage moves)
// stays single-sourced. Handler-visible differences: bot comments say "MR"
// instead of "PR" (keyed off repoRow.provider in the handlers).

export interface GitLabWebhookPayload {
  object_kind?: string;
  project?: { path_with_namespace?: string; web_url?: string };
  commits?: {
    id?: string;
    message?: string;
    url?: string;
    author?: { name?: string };
  }[];
  object_attributes?: {
    iid?: number;
    title?: string;
    description?: string;
    action?: string;
    state?: string;
    source_branch?: string;
    url?: string;
    approved?: boolean;
    noteable_type?: string;
    note?: string;
  };
  merge_request?: {
    iid?: number;
    title?: string;
    source_branch?: string;
    url?: string;
  };
  user?: { username?: string; name?: string };
  [key: string]: unknown;
}

/**
 * GitLab authenticates webhooks with a shared secret token sent verbatim in
 * the `X-Gitlab-Token` header (no HMAC). Compare in constant time; length
 * mismatch short-circuits because timingSafeEqual throws on unequal buffers.
 */
export function verifyGitLabToken(secret: string, token: string | null): boolean {
  if (!token) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(token);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

/** GitLab project paths nest (`group/sub/repo`) — owner is everything but the last segment. */
export function splitGitLabPath(pathWithNamespace: string): { owner: string; repo: string } {
  const idx = pathWithNamespace.lastIndexOf('/');
  if (idx <= 0 || idx === pathWithNamespace.length - 1) return { owner: '', repo: '' };
  return { owner: pathWithNamespace.slice(0, idx), repo: pathWithNamespace.slice(idx + 1) };
}

function gitLabRepositoryRef(payload: GitLabWebhookPayload) {
  return {
    full_name: payload.project?.path_with_namespace || '',
    html_url: payload.project?.web_url || '',
  };
}

/**
 * Normalize a GitLab payload into `{event, payload}` in the internal
 * (GitHub-shaped) form, or null for event kinds we don't consume.
 * Approval routes to the review handler when `action` is `approved`/`approval`
 * (or when `approved: true` arrives without a conflicting lifecycle action —
 * GitLab also includes `approved: true` on `merge` events of approved MRs, so
 * lifecycle actions must take precedence). Merge-request comments arrive as
 * `note` events scoped to `noteable_type === 'MergeRequest'`.
 */
export function normalizeGitLabEvent(
  payload: GitLabWebhookPayload
): { event: string; payload: GitHubWebhookPayload } | null {
  const repository = gitLabRepositoryRef(payload);
  const attrs = payload.object_attributes || {};

  if (payload.object_kind === 'push') {
    return {
      event: 'push',
      payload: {
        repository,
        commits: (payload.commits || []).map((c) => ({
          id: c.id,
          message: c.message,
          url: c.url,
          author: c.author?.name ? { name: c.author.name } : undefined,
        })),
      },
    };
  }

  if (payload.object_kind === 'merge_request') {
    const action = attrs.action || '';
    const pullRequest = {
      number: attrs.iid,
      title: attrs.title || '',
      body: attrs.description || '',
      html_url: attrs.url || '',
      merged: attrs.state === 'merged' || action === 'merge',
      head: { ref: attrs.source_branch || '' },
      user: { login: payload.user?.username || '' },
    };
    const isExplicitApproval = action === 'approved' || action === 'approval';
    const isImplicitApproval =
      !action && attrs.approved === true && attrs.state !== 'merged' && attrs.state !== 'closed';
    if (isExplicitApproval || isImplicitApproval) {
      return {
        event: 'pull_request_review',
        payload: {
          repository,
          pull_request: pullRequest,
          review: { state: 'approved', user: { login: payload.user?.username || '' } },
        },
      };
    }
    if (action === 'unapproved' || action === 'unapproval') {
      return null;
    }
    const actionMap: Record<string, string> = {
      open: 'opened',
      reopen: 'reopened',
      merge: 'closed',
      close: 'closed',
      update: 'synchronize',
    };
    const mappedAction =
      actionMap[action] ??
      (attrs.state === 'merged' || attrs.state === 'closed'
        ? 'closed'
        : attrs.state === 'opened'
          ? 'opened'
          : 'synchronize');
    return {
      event: 'pull_request',
      payload: { repository, action: mappedAction, pull_request: pullRequest },
    };
  }

  if (
    payload.object_kind === 'note' &&
    attrs.noteable_type === 'MergeRequest' &&
    payload.merge_request
  ) {
    return {
      event: 'pull_request_review',
      payload: {
        repository,
        pull_request: {
          number: payload.merge_request.iid,
          title: payload.merge_request.title || '',
          html_url: payload.merge_request.url || attrs.url || '',
          head: { ref: payload.merge_request.source_branch || '' },
        },
        review: { state: 'commented', user: { login: payload.user?.username || '' } },
      },
    };
  }

  return null;
}
