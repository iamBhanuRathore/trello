import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Sparkles, Copy, Check, RefreshCw, X } from 'lucide-react';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { toast } from 'sonner';
import type { PrDescriptionResult, PrDescriptionTone } from '@boardly/shared-types';
import { aiService } from '../../lib/aiService';
import { getApiErrorMessage } from '../../lib/api';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { QueryError } from '../common/QueryError';

interface AiPrDescriptionPanelProps {
  cardId: string;
  onClose: () => void;
}

export const AiPrDescriptionPanel: React.FC<AiPrDescriptionPanelProps> = ({ cardId, onClose }) => {
  const [tone, setTone] = useState<PrDescriptionTone>('detailed');
  const [baseBranch, setBaseBranch] = useState('main');
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftMarkdown, setDraftMarkdown] = useState('');
  const [draftResult, setDraftResult] = useState<PrDescriptionResult | null>(null);
  const [copiedTitle, setCopiedTitle] = useState(false);
  const [copiedBody, setCopiedBody] = useState(false);

  const generateMutation = useMutation({
    mutationFn: (opts: { baseBranch: string; tone: PrDescriptionTone }) =>
      aiService.generatePrDescription(cardId, opts),
    onSuccess: (data) => {
      setDraftResult(data);
      setDraftTitle(data.title);
      setDraftMarkdown(data.markdown);
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Failed to generate PR description.'));
    },
  });

  useEffect(() => {
    generateMutation.mutate({ baseBranch: 'main', tone: 'detailed' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);

  const copyValue = async (text: string, which: 'title' | 'body') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'title') {
        setCopiedTitle(true);
        setTimeout(() => setCopiedTitle(false), 2000);
      } else {
        setCopiedBody(true);
        setTimeout(() => setCopiedBody(false), 2000);
      }
    } catch {
      toast.error('Clipboard unavailable — select and copy manually');
    }
  };

  return (
    <div
      className="p-3.5 rounded-xl border border-indigo-500/30 bg-indigo-500/[0.03] space-y-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
          <span className="text-xs font-bold text-foreground">AI PR Description Draft</span>
          {draftResult && (
            <span className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-mono text-muted-foreground">
              {draftResult.mode === 'llm' ? draftResult.model : 'heuristic'}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close PR description draft"
          className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground">Base:</span>
          <Input
            value={baseBranch}
            onChange={(e) => setBaseBranch(e.target.value)}
            placeholder="main"
            aria-label="Target base branch"
            className="h-7 w-28 text-xs font-mono"
          />
        </div>
        <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-[11px]">
          {(['detailed', 'concise'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setTone(option);
                generateMutation.mutate({ baseBranch, tone: option });
              }}
              className={`px-2 py-0.5 rounded-md capitalize cursor-pointer ${
                tone === option
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => generateMutation.mutate({ baseBranch, tone })}
          disabled={generateMutation.isPending}
          className="h-7 px-2 text-xs gap-1"
        >
          <RefreshCw className={`w-3 h-3 ${generateMutation.isPending ? 'animate-spin' : ''}`} />
          Regenerate
        </Button>
      </div>

      {generateMutation.isPending && (
        <div className="space-y-2 py-2" aria-label="Generating PR description">
          <div className="h-7 w-full rounded bg-muted animate-pulse" />
          <div className="h-28 w-full rounded bg-muted/70 animate-pulse" />
        </div>
      )}

      {generateMutation.isError && !generateMutation.isPending && (
        <QueryError
          compact
          message="Could not draft PR description."
          onRetry={() => generateMutation.mutate({ baseBranch, tone })}
        />
      )}

      {!generateMutation.isPending && draftResult && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Input
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              aria-label="Generated PR title"
              className="h-8 text-xs font-semibold flex-1 min-w-0"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void copyValue(draftTitle, 'title')}
              className="h-8 px-2.5 text-xs gap-1 shrink-0"
            >
              {copiedTitle ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedTitle ? 'Copied' : 'Title'}
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-[11px]">
              {(['edit', 'preview'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setViewMode(tab)}
                  className={`px-2 py-0.5 rounded-md capitalize cursor-pointer ${
                    viewMode === tab
                      ? 'bg-muted text-foreground font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab === 'edit' ? 'Markdown' : 'Preview'}
                </button>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={() => void copyValue(draftMarkdown, 'body')}
              className="h-7 px-2.5 text-xs gap-1"
            >
              {copiedBody ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedBody ? 'Copied Markdown' : 'Copy PR Body'}
            </Button>
          </div>

          {viewMode === 'edit' ? (
            <textarea
              value={draftMarkdown}
              onChange={(e) => setDraftMarkdown(e.target.value)}
              aria-label="Generated PR markdown description"
              rows={8}
              className="w-full rounded-lg border border-border bg-background p-2.5 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          ) : (
            <div className="rounded-lg border border-border bg-background p-3 text-xs">
              <MarkdownRenderer content={draftMarkdown} />
            </div>
          )}

          {draftResult.linkedRefs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
              <span>Grounded in:</span>
              {draftResult.linkedRefs.map((ref) => (
                <span key={ref} className="px-1.5 py-0.5 rounded bg-muted font-mono">
                  {ref}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
