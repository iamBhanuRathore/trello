import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  AlertTriangle,
  Compass,
} from 'lucide-react';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { aiService } from '../../lib/aiService';
import { QueryError } from '../common/QueryError';

interface AiVelocityForecastCardProps {
  projectId: string;
}

const TREND_CONFIG = {
  accelerating: {
    label: 'Accelerating',
    icon: TrendingUp,
    badgeClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  },
  steady: {
    label: 'Steady',
    icon: Minus,
    badgeClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25',
  },
  slowing: {
    label: 'Slowing',
    icon: TrendingDown,
    badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
  },
  insufficient_data: {
    label: 'Needs Baseline',
    icon: Compass,
    badgeClass: 'bg-muted text-muted-foreground border-border',
  },
} as const;

export const AiVelocityForecastCard: React.FC<AiVelocityForecastCardProps> = ({ projectId }) => {
  const [targetInput, setTargetInput] = useState<string>('');
  const [appliedTarget, setAppliedTarget] = useState<number | undefined>(undefined);

  const {
    data: forecast,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['ai', 'velocity-forecast', projectId, appliedTarget ?? 'auto'],
    queryFn: () => aiService.forecastProjectVelocity(projectId, appliedTarget),
    enabled: !!projectId,
  });

  const handleApplyTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = targetInput.trim();
    if (!trimmed) {
      setAppliedTarget(undefined);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0) {
      setAppliedTarget(Math.round(parsed));
    }
  };

  if (isLoading && !forecast) {
    return (
      <div
        className="p-5 sm:p-6 rounded-2xl border border-indigo-500/25 bg-card/80 space-y-3"
        aria-label="Loading velocity forecast"
      >
        <div className="h-5 w-52 rounded bg-muted animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-muted/60 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (isError && !forecast) {
    return (
      <div className="p-5 sm:p-6 rounded-2xl border bg-card/80">
        <QueryError
          compact
          message="Could not compute AI sprint velocity forecast."
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (!forecast) return null;

  const trend = TREND_CONFIG[forecast.trendDirection];
  const TrendIcon = trend.icon;

  return (
    <div className="p-5 sm:p-6 rounded-2xl border border-indigo-500/25 bg-card/90 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-500 shrink-0" />
            <h3 className="font-semibold text-base text-foreground">AI Sprint Velocity Forecast</h3>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${trend.badgeClass}`}
            >
              <TrendIcon className="w-3 h-3" />
              {trend.label}
              {forecast.sampleSprints >= 2 &&
                ` (${forecast.trendSlopePerSprint >= 0 ? '+' : ''}${forecast.trendSlopePerSprint}/sprint)`}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-mono text-muted-foreground">
              {forecast.mode === 'llm' ? forecast.model : 'heuristic'}
            </span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{forecast.narrative}</p>
        </div>

        <form onSubmit={handleApplyTarget} className="flex flex-wrap items-center gap-2 shrink-0">
          <Input
            type="number"
            min={0}
            max={100000}
            value={targetInput}
            onChange={(e) => setTargetInput(e.target.value)}
            placeholder={`Backlog pts (${forecast.targetBacklogPoints})`}
            aria-label="Target backlog points"
            className="h-8 w-40 text-xs"
          />
          <Button type="submit" size="sm" variant="outline" className="h-8 text-xs">
            Forecast
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void refetch()}
            disabled={isFetching}
            aria-label="Refresh velocity forecast"
            className="h-8 w-8 p-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border bg-muted/30">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Recommended Commit
          </div>
          <div className="text-2xl font-bold mt-1 text-indigo-600 dark:text-indigo-400">
            {forecast.recommendedCommitmentPoints}{' '}
            <span className="text-xs font-normal text-muted-foreground">pts</span>
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Band: {forecast.nextSprintForecast.conservativePoints}–
            {forecast.nextSprintForecast.optimisticPoints} pts
          </div>
        </div>

        <div className="p-3.5 rounded-xl border bg-muted/30">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Expected Next Sprint
          </div>
          <div className="text-2xl font-bold mt-1">
            {forecast.nextSprintForecast.expectedPoints}{' '}
            <span className="text-xs font-normal text-muted-foreground">pts</span>
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Weighted avg {forecast.weightedAveragePoints} pts ({forecast.sampleSprints} sprints)
          </div>
        </div>

        <div className="p-3.5 rounded-xl border bg-muted/30">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Backlog Horizon
          </div>
          <div className="text-2xl font-bold mt-1">
            {forecast.estimatedSprintsToClearTarget === null
              ? '—'
              : `~${forecast.estimatedSprintsToClearTarget}`}{' '}
            <span className="text-xs font-normal text-muted-foreground">sprints</span>
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            For {forecast.targetBacklogPoints} target points
          </div>
        </div>

        <div className="p-3.5 rounded-xl border bg-muted/30">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Active Sprint Pace
          </div>
          {forecast.activeSprintAssessment ? (
            <>
              <div className="text-lg font-bold mt-1 capitalize truncate">
                {forecast.activeSprintAssessment.trajectory.replace('_', ' ')}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1 truncate">
                {forecast.activeSprintAssessment.completionRatePercent}% done ·{' '}
                {forecast.activeSprintAssessment.daysRemaining}d left
              </div>
            </>
          ) : (
            <>
              <div className="text-lg font-bold mt-1 text-muted-foreground">No active sprint</div>
              <div className="text-[11px] text-muted-foreground mt-1">
                Start a sprint to track live pace
              </div>
            </>
          )}
        </div>
      </div>

      {(forecast.risks.length > 0 || forecast.recommendations.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {forecast.risks.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
              <div className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Forecast Risks
              </div>
              <ul className="list-disc pl-4 space-y-1 text-amber-800 dark:text-amber-200/90">
                {forecast.risks.map((risk, idx) => (
                  <li key={idx}>{risk}</li>
                ))}
              </ul>
            </div>
          )}
          {forecast.recommendations.length > 0 && (
            <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20 space-y-1.5">
              <div className="font-semibold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Planning Recommendations
              </div>
              <ul className="list-disc pl-4 space-y-1 text-muted-foreground">
                {forecast.recommendations.map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
