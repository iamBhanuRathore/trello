import type {
  ActiveSprintForecastAssessment,
  PrDescriptionTone,
  SprintTrajectoryStatus,
  TaskSummaryProgress,
  VelocityTrendDirection,
} from '@boardly/shared-types';

export interface TaskSummaryContext {
  cardId: string;
  key: string | null;
  title: string;
  description: string | null;
  stageName: string | null;
  stageCategory: string | null;
  listName: string | null;
  priorityName: string | null;
  dueDate: Date | null;
  storyPoints: number | null;
  estimateMinutes: number | null;
  assignees: string[];
  labels: string[];
  subtasks: { key: string | null; title: string; isDone: boolean }[];
  checklistItems: { checklistTitle: string; text: string; isDone: boolean }[];
  recentComments: { author: string; body: string; createdAt: Date }[];
  gitLinks: { kind: string; ref: string; title: string | null; state: string }[];
  now?: Date;
}

export interface HeuristicTaskSummaryPayload {
  headline: string;
  overview: string;
  highlights: string[];
  openActionItems: string[];
  risks: string[];
  progress: TaskSummaryProgress;
}

function cleanInlineText(raw: string, maxLen = 180): string {
  const normalized = raw
    .replace(/\s+/g, ' ')
    .replace(/[#*`>_~]/g, '')
    .trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export function buildHeuristicTaskSummary(ctx: TaskSummaryContext): HeuristicTaskSummaryPayload {
  const now = ctx.now ?? new Date();
  const subtasksTotal = ctx.subtasks.length;
  const subtasksDone = ctx.subtasks.filter((s) => s.isDone).length;
  const checklistTotal = ctx.checklistItems.length;
  const checklistDone = ctx.checklistItems.filter((c) => c.isDone).length;

  const progress: TaskSummaryProgress = {
    subtasksDone,
    subtasksTotal,
    checklistDone,
    checklistTotal,
    commentsCount: ctx.recentComments.length,
    gitLinksCount: ctx.gitLinks.length,
  };

  const prefix = ctx.key ? `[${ctx.key}] ` : '';
  const stageText = ctx.stageName || ctx.listName || 'Active queue';
  const headline = `${prefix}${ctx.title} — ${stageText}`;

  const parts: string[] = [];
  if (ctx.description && ctx.description.trim()) {
    parts.push(cleanInlineText(ctx.description, 260));
  } else {
    parts.push(
      `No requirement description recorded yet; summary synthesized from metadata and activity.`
    );
  }

  const statBits: string[] = [];
  if (ctx.assignees.length > 0) statBits.push(`Owned by ${ctx.assignees.join(', ')}`);
  if (subtasksTotal > 0) statBits.push(`${subtasksDone}/${subtasksTotal} subtasks complete`);
  if (checklistTotal > 0)
    statBits.push(`${checklistDone}/${checklistTotal} checklist items checked`);
  if (ctx.storyPoints != null) statBits.push(`${ctx.storyPoints} story pts`);
  if (statBits.length > 0) parts.push(`${statBits.join(' · ')}.`);

  const highlights: string[] = [];
  if (ctx.priorityName) highlights.push(`Priority: ${ctx.priorityName}`);
  if (ctx.labels.length > 0) highlights.push(`Labels: ${ctx.labels.slice(0, 5).join(', ')}`);
  if (ctx.gitLinks.length > 0) {
    const mergedCount = ctx.gitLinks.filter((g) => g.state === 'merged').length;
    const openPrs = ctx.gitLinks.filter((g) => g.kind === 'pr' && g.state === 'open').length;
    highlights.push(
      `Engineering activity: ${ctx.gitLinks.length} linked ref(s) (${openPrs} open PR/MR, ${mergedCount} merged).`
    );
  }
  const latestComment = ctx.recentComments[0];
  if (latestComment) {
    highlights.push(
      `Latest note (${latestComment.author}): "${cleanInlineText(latestComment.body, 110)}"`
    );
  }

  const openActionItems: string[] = [];
  for (const sub of ctx.subtasks.filter((s) => !s.isDone).slice(0, 5)) {
    openActionItems.push(`Complete subtask ${sub.key ? `${sub.key}: ` : ''}${sub.title}`);
  }
  for (const item of ctx.checklistItems.filter((c) => !c.isDone).slice(0, 5)) {
    openActionItems.push(`Checklist (${item.checklistTitle}): ${item.text}`);
  }
  if (openActionItems.length === 0 && ctx.stageCategory !== 'done') {
    openActionItems.push(
      ctx.gitLinks.some((g) => g.kind === 'pr' && g.state === 'open')
        ? 'Complete code review and merge the open PR/MR.'
        : `Advance task from "${stageText}" toward completion.`
    );
  }

  const risks: string[] = [];
  const isDone = ctx.stageCategory === 'done';
  if (!isDone && ctx.dueDate && ctx.dueDate.getTime() < now.getTime()) {
    const daysLate = Math.max(
      1,
      Math.round((now.getTime() - ctx.dueDate.getTime()) / (1000 * 60 * 60 * 24))
    );
    risks.push(`Overdue by ${daysLate} day(s) (due ${ctx.dueDate.toISOString().slice(0, 10)}).`);
  }
  if (!isDone && ctx.assignees.length === 0) {
    risks.push('No assignee set — ownership could stall execution.');
  }
  if (!isDone && ctx.stageCategory === 'blocked') {
    risks.push('Task stage is currently marked Blocked.');
  }
  if (!isDone && (!ctx.description || !ctx.description.trim()) && subtasksTotal === 0) {
    risks.push('Missing acceptance criteria / description and subtasks.');
  }
  if (
    ctx.recentComments.some((c) => /\b(blocked|blocker|stuck|waiting on|failing)\b/i.test(c.body))
  ) {
    risks.push('Recent comment discussion mentions a blocker or waiting dependency.');
  }

  return {
    headline,
    overview: parts.join(' '),
    highlights,
    openActionItems,
    risks,
    progress,
  };
}

export interface SprintSample {
  sprintId: string;
  name: string;
  status: string;
  startDate: string | Date;
  endDate: string | Date;
  plannedPoints: number;
  completedPoints: number;
}

export interface VelocityForecastContext {
  projectId: string;
  projectName: string;
  sprints: SprintSample[];
  backlogRemainingPoints: number;
  unestimatedOpenCards: number;
  overdueOpenCards: number;
  targetBacklogPoints?: number;
  now?: Date;
}

export interface HeuristicVelocityForecastPayload {
  sampleSprints: number;
  historicalAveragePoints: number;
  weightedAveragePoints: number;
  trendSlopePerSprint: number;
  trendDirection: VelocityTrendDirection;
  nextSprintForecast: {
    conservativePoints: number;
    expectedPoints: number;
    optimisticPoints: number;
  };
  recommendedCommitmentPoints: number;
  targetBacklogPoints: number;
  estimatedSprintsToClearTarget: number | null;
  activeSprintAssessment: ActiveSprintForecastAssessment | null;
  narrative: string;
  risks: string[];
  recommendations: string[];
}

export function buildHeuristicVelocityForecast(
  ctx: VelocityForecastContext
): HeuristicVelocityForecastPayload {
  const now = ctx.now ?? new Date();
  const completedOnly = ctx.sprints.filter((s) => s.status === 'completed');
  const completed =
    completedOnly.length > 0
      ? completedOnly
      : ctx.sprints.filter((s) => s.completedPoints > 0 && s.status !== 'planned');
  const sampleSprints = completed.length;
  const targetBacklogPoints =
    ctx.targetBacklogPoints !== undefined ? ctx.targetBacklogPoints : ctx.backlogRemainingPoints;

  let historicalAveragePoints = 0;
  let weightedAveragePoints = 0;
  let trendSlopePerSprint = 0;
  let stdDev = 0;

  if (sampleSprints > 0) {
    const values = completed.map((s) => s.completedPoints);
    const sum = values.reduce((a, b) => a + b, 0);
    historicalAveragePoints = Math.round(sum / sampleSprints);

    // Recency-weighted moving average (weights: 1, 2, ..., n)
    let weightSum = 0;
    let weightedSum = 0;
    values.forEach((v, idx) => {
      const w = idx + 1;
      weightSum += w;
      weightedSum += v * w;
    });
    weightedAveragePoints = Math.round(weightedSum / weightSum);

    const variance =
      values.reduce((acc, v) => acc + Math.pow(v - sum / sampleSprints, 2), 0) / sampleSprints;
    stdDev = Math.sqrt(variance);

    if (sampleSprints >= 2) {
      // Ordinary least-squares slope across ordered sprints
      const meanX = (sampleSprints - 1) / 2;
      const meanY = sum / sampleSprints;
      let num = 0;
      let den = 0;
      values.forEach((y, x) => {
        num += (x - meanX) * (y - meanY);
        den += (x - meanX) * (x - meanX);
      });
      trendSlopePerSprint = den > 0 ? Math.round((num / den) * 10) / 10 : 0;
    }
  }

  let trendDirection: VelocityTrendDirection = 'insufficient_data';
  if (sampleSprints >= 2) {
    if (trendSlopePerSprint >= 2) trendDirection = 'accelerating';
    else if (trendSlopePerSprint <= -2) trendDirection = 'slowing';
    else trendDirection = 'steady';
  }

  const rawExpected =
    sampleSprints > 0 ? Math.max(0, weightedAveragePoints + trendSlopePerSprint * 0.5) : 0;
  const expectedPoints = Math.round(rawExpected);
  const spread = Math.max(
    expectedPoints > 0 ? 2 : 0,
    Math.round(stdDev * 0.75 || expectedPoints * 0.15)
  );
  const conservativePoints = Math.max(0, expectedPoints - spread);
  const optimisticPoints = expectedPoints + spread;
  const recommendedCommitmentPoints =
    sampleSprints >= 2
      ? Math.round(conservativePoints * 0.4 + expectedPoints * 0.6)
      : expectedPoints;

  const estimatedSprintsToClearTarget =
    expectedPoints > 0 && targetBacklogPoints > 0
      ? Math.ceil(targetBacklogPoints / expectedPoints)
      : targetBacklogPoints === 0
        ? 0
        : null;

  // Active sprint trajectory assessment
  const active = ctx.sprints.find((s) => s.status === 'active') ?? null;
  let activeSprintAssessment: ActiveSprintForecastAssessment | null = null;
  if (active) {
    const startMs = new Date(active.startDate).getTime();
    const endMs = new Date(active.endDate).getTime();
    const spanMs = Math.max(86_400_000, endMs - startMs);
    const elapsedPercent = Math.max(
      0,
      Math.min(100, Math.round(((now.getTime() - startMs) / spanMs) * 100))
    );
    const remainingPoints = Math.max(0, active.plannedPoints - active.completedPoints);
    const completionRatePercent =
      active.plannedPoints > 0
        ? Math.round((active.completedPoints / active.plannedPoints) * 100)
        : 0;
    const daysRemaining = Math.max(0, Math.ceil((endMs - now.getTime()) / 86_400_000));

    let trajectory: SprintTrajectoryStatus = 'on_track';
    if (completionRatePercent >= elapsedPercent + 15) trajectory = 'ahead';
    else if (elapsedPercent >= 50 && completionRatePercent + 20 < elapsedPercent) {
      trajectory = 'at_risk';
    } else if (
      active.plannedPoints > 0 &&
      expectedPoints > 0 &&
      active.plannedPoints > optimisticPoints * 1.15
    ) {
      trajectory = 'at_risk';
    }

    activeSprintAssessment = {
      sprintId: active.sprintId,
      sprintName: active.name,
      trajectory,
      completionRatePercent,
      elapsedPercent,
      remainingPoints,
      daysRemaining,
    };
  }

  const risks: string[] = [];
  if (sampleSprints < 3) {
    risks.push(
      `Only ${sampleSprints} sprint sample(s) available — confidence band will tighten after 3+ sprints.`
    );
  }
  if (trendDirection === 'slowing') {
    risks.push(`Downward velocity trend (${trendSlopePerSprint} pts/sprint).`);
  }
  if (ctx.unestimatedOpenCards > 0) {
    risks.push(
      `${ctx.unestimatedOpenCards} open task(s) lack story-point estimates, which understates backlog forecast.`
    );
  }
  if (ctx.overdueOpenCards > 0) {
    risks.push(`${ctx.overdueOpenCards} overdue open task(s) risk spilling into the next sprint.`);
  }
  if (activeSprintAssessment?.trajectory === 'at_risk') {
    risks.push(
      `Active sprint "${activeSprintAssessment.sprintName}" is behind schedule (${activeSprintAssessment.completionRatePercent}% done vs. ${activeSprintAssessment.elapsedPercent}% time elapsed).`
    );
  }

  const recommendations: string[] = [];
  if (recommendedCommitmentPoints > 0) {
    recommendations.push(
      `Target ~${recommendedCommitmentPoints} pts for next sprint commitment (band: ${conservativePoints}–${optimisticPoints} pts).`
    );
  } else {
    recommendations.push(
      'Estimate sprint tasks with story points and complete at least one sprint to unlock quantitative forecasts.'
    );
  }
  if (ctx.unestimatedOpenCards > 0) {
    recommendations.push(
      `Size the ${ctx.unestimatedOpenCards} unestimated card(s) before sprint planning.`
    );
  }
  if (estimatedSprintsToClearTarget !== null && targetBacklogPoints > 0) {
    recommendations.push(
      `At ${expectedPoints} pts/sprint, clearing ${targetBacklogPoints} backlog points will take ~${estimatedSprintsToClearTarget} sprint(s).`
    );
  }

  const narrative =
    sampleSprints > 0
      ? `${ctx.projectName} averages ${historicalAveragePoints} pts/sprint (${weightedAveragePoints} pts recency-weighted) with a ${trendDirection.replace('_', ' ')} trend; next sprint capacity is projected at ${conservativePoints}–${optimisticPoints} pts (expected ${expectedPoints} pts).`
      : `${ctx.projectName} has no completed sprint velocity baseline yet; add story points to cards and finish a sprint to calibrate forecasts.`;

  return {
    sampleSprints,
    historicalAveragePoints,
    weightedAveragePoints,
    trendSlopePerSprint,
    trendDirection,
    nextSprintForecast: {
      conservativePoints,
      expectedPoints,
      optimisticPoints,
    },
    recommendedCommitmentPoints,
    targetBacklogPoints,
    estimatedSprintsToClearTarget,
    activeSprintAssessment,
    narrative,
    risks,
    recommendations,
  };
}

export interface PrDescriptionContext {
  cardId: string;
  key: string | null;
  title: string;
  description: string | null;
  branchName: string | null;
  subtasks: { key: string | null; title: string; isDone: boolean }[];
  checklistItems: { checklistTitle: string; text: string; isDone: boolean }[];
  commits: { ref: string; title: string | null; author: string | null }[];
  prs: { ref: string; title: string | null; state: string; url: string | null }[];
  baseBranch?: string;
  tone?: PrDescriptionTone;
}

export interface HeuristicPrDescriptionPayload {
  title: string;
  markdown: string;
  checklist: string[];
  linkedRefs: string[];
}

export function buildHeuristicPrDescription(
  ctx: PrDescriptionContext
): HeuristicPrDescriptionPayload {
  const keyPrefix = ctx.key ? `${ctx.key}: ` : '';
  const prTitle = `${keyPrefix}${ctx.title}`.slice(0, 120);
  const baseBranch = ctx.baseBranch?.trim() || 'main';
  const tone = ctx.tone ?? 'detailed';

  const summaryBody =
    ctx.description && ctx.description.trim()
      ? cleanInlineText(ctx.description, tone === 'concise' ? 240 : 600)
      : `Implements **${ctx.title}**${ctx.branchName ? ` on branch \`${ctx.branchName}\`` : ''}.`;

  const changeBullets: string[] = [];
  for (const commit of ctx.commits.slice(0, 8)) {
    const sha = commit.ref.slice(0, 7);
    const msg = commit.title?.trim() || 'Commit update';
    changeBullets.push(`- \`${sha}\` ${msg}`);
  }
  for (const sub of ctx.subtasks.slice(0, 8)) {
    changeBullets.push(`- [${sub.isDone ? 'x' : ' '}] ${sub.key ? `${sub.key} ` : ''}${sub.title}`);
  }
  if (changeBullets.length === 0) {
    changeBullets.push(`- Delivered work tracked in ${ctx.key || ctx.title}.`);
  }

  const checklist: string[] = [];
  for (const item of ctx.checklistItems.slice(0, 8)) {
    checklist.push(`[${item.isDone ? 'x' : ' '}] ${item.text}`);
  }
  if (checklist.length === 0) {
    checklist.push('[ ] Unit & integration tests verified locally');
    checklist.push('[ ] Typecheck & lint pass cleanly');
  }

  const linkedRefs = [
    ...(ctx.branchName ? [ctx.branchName] : []),
    ...ctx.prs.map((p) => `#${p.ref}`),
    ...ctx.commits.slice(0, 5).map((c) => c.ref.slice(0, 7)),
  ];

  const lines: string[] = [
    `## Summary`,
    summaryBody,
    '',
    `## Changes (into \`${baseBranch}\`)`,
    ...changeBullets,
    '',
    `## Verification`,
    ...checklist.map((item) => `- ${item}`),
  ];

  if (ctx.key) {
    lines.push('', `Closes ${ctx.key}`);
  }

  return {
    title: prTitle,
    markdown: lines.join('\n'),
    checklist,
    linkedRefs,
  };
}
