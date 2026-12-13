import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Sparkles,
  Copy,
  Check,
  MessageSquarePlus,
  RefreshCw,
  X,
  AlertTriangle,
  CheckCircle2,
  ListChecks,
} from 'lucide-react';
import { Button } from '@boardly/ui/button';
import { toast } from 'sonner';
import type { TaskSummaryResult } from '@boardly/shared-types';
import { aiService, formatTaskSummaryComment } from '../../../lib/aiService';
import { getApiErrorMessage } from '../../../lib/api';
import { usePermissions, permissionReason } from '../../../hooks/usePermissions';
import { QueryError } from '../../common/QueryError';

interface TaskAiSummaryCardProps {
  cardId: string;
  onPostComment: (body: string) => Promise<void>;
  isPostingComment?: boolean;
}

export const TaskAiSummaryCard: React.FC<TaskAiSummaryCardProps> = ({
  cardId,
  onPostComment,
  isPostingComment = false,
}) => {
  const { can, isLoading: permsLoading } = usePermissions();
  const canComment = permsLoading ? false : can('card.comment.create') || can('card.update');
  const [summary, setSummary] = useState<TaskSummaryResult | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [posted, setPosted] = useState(false);

  const summarizeMutation = useMutation({
    mutationFn: () => aiService.summarizeCard(cardId),
    onSuccess: (data) => {
      setSummary(data);
      setIsOpen(true);
      setPosted(false);
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Could not summarize this task.'));
    },
  });

  const handleSummarize = () => {
    setIsOpen(true);
    summarizeMutation.mutate();
  };

  const handleCopy = async () => {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(formatTaskSummaryComment(summary));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Clipboard unavailable — copy manually');
    }
  };

  const handlePostComment = async () => {
    if (!summary || !canComment) return;
    await onPostComment(formatTaskSummaryComment(summary));
    setPosted(true);
  };

  if (!isOpen) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.04]">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-indigo-500 shrink-0" />
          <span className="text-xs font-semibold text-foreground truncate">AI Copilot Brief</span>
          <span className="hidden sm:inline text-[11px] text-muted-foreground">
            Synthesize subtasks, checklists, comments, and blockers
          </span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleSummarize}
          disabled={summarizeMutation.isPending}
          className="h-8 gap-1.5 text-xs border-indigo-500/30 hover:bg-indigo-500/10"
        >
          <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
          {summary ? 'Show Summary' : 'AI Summarize'}
        </Button>
      </div>
    );
  }

  return (
    <div
      className="p-4 sm:p-5 rounded-xl border border-indigo-500/30 bg-card shadow-2xs space-y-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          setIsOpen(false);
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold text-foreground">AI Copilot Summary</span>
          {summary && (
            <span className="px-2 py-0.5 rounded-md bg-muted text-[10px] font-mono text-muted-foreground">
              {summary.mode === 'llm' ? summary.model : 'heuristic'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {summary && (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleCopy}
                className="h-7 px-2 text-xs gap-1"
                title="Copy Markdown summary"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handlePostComment()}
                disabled={!canComment || isPostingComment || posted}
                title={
                  canComment
                    ? 'Post summary as card comment'
                    : permissionReason('card.comment.create')
                }
                className="h-7 px-2.5 text-xs gap-1"
              >
                {posted ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                )}
                {posted ? 'Posted' : isPostingComment ? 'Posting…' : 'Post as Comment'}
              </Button>
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => summarizeMutation.mutate()}
            disabled={summarizeMutation.isPending}
            className="h-7 w-7 p-0"
            title="Regenerate summary"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${summarizeMutation.isPending ? 'animate-spin' : ''}`}
            />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setIsOpen(false)}
            className="h-7 w-7 p-0"
            title="Close summary"
            aria-label="Close AI summary"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {summarizeMutation.isPending && (
        <div className="space-y-2 py-2" aria-label="Generating task summary">
          <div className="h-4 w-3/4 rounded bg-muted animate-pulse" />
          <div className="h-12 w-full rounded bg-muted/70 animate-pulse" />
        </div>
      )}

      {summarizeMutation.isError && !summarizeMutation.isPending && (
        <QueryError
          compact
          message="Could not generate task summary."
          onRetry={() => summarizeMutation.mutate()}
        />
      )}

      {summary && !summarizeMutation.isPending && (
        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-sm text-foreground">{summary.headline}</p>
            <p className="text-muted-foreground leading-relaxed">{summary.overview}</p>
          </div>

          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded-md bg-muted/70 font-medium">
              Subtasks: {summary.progress.subtasksDone}/{summary.progress.subtasksTotal}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-muted/70 font-medium">
              Checklist: {summary.progress.checklistDone}/{summary.progress.checklistTotal}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-muted/70 font-medium">
              Comments: {summary.progress.commentsCount}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-muted/70 font-medium">
              Git refs: {summary.progress.gitLinksCount}
            </span>
          </div>

          {summary.highlights.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Highlights
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                {summary.highlights.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.openActionItems.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                <ListChecks className="w-3.5 h-3.5 text-indigo-500" /> Open Action Items
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                {summary.openActionItems.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.risks.length > 0 && (
            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 space-y-1">
              <div className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Risks & Blockers
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-amber-800 dark:text-amber-200/90">
                {summary.risks.map((risk, idx) => (
                  <li key={idx}>{risk}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
