import { eq, and, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type {
  AiCopilotStatus,
  PrDescriptionResult,
  PrDescriptionTone,
  TaskSummaryResult,
  VelocityForecastResult,
} from '@boardly/shared-types';
import type { Database } from '../../db/index';
import { boards, cards, gitLinks, lists, projects, stages } from '../../db/schema/index';
import { getCard } from '../cards/service';
import { branchNameFor } from '../git/service';
import { getProjectVelocity } from '../reports/service';
import {
  buildHeuristicPrDescription,
  buildHeuristicTaskSummary,
  buildHeuristicVelocityForecast,
  type PrDescriptionContext,
  type TaskSummaryContext,
  type VelocityForecastContext,
} from './heuristics';
import { generateWithLlmFallback, resolveAiConfig } from './provider';

export function getAiCopilotStatus(): AiCopilotStatus {
  const cfg = resolveAiConfig();
  return {
    configuredProvider: cfg.configuredProvider,
    effectiveMode: cfg.effectiveMode,
    model: cfg.model,
  };
}

const taskSummaryLlmSchema = z.object({
  headline: z.string().min(1).max(300),
  overview: z.string().min(1).max(2000),
  highlights: z.array(z.string().max(400)).max(10),
  openActionItems: z.array(z.string().max(400)).max(12),
  risks: z.array(z.string().max(400)).max(10),
});

const velocityForecastLlmSchema = z.object({
  narrative: z.string().min(1).max(2000),
  risks: z.array(z.string().max(400)).max(10),
  recommendations: z.array(z.string().max(400)).max(10),
});

const prDescriptionLlmSchema = z.object({
  title: z.string().min(1).max(200),
  markdown: z.string().min(1).max(8000),
  checklist: z.array(z.string().max(300)).max(12),
});

async function loadDoneStageSet(db: Database, stageIds: string[]): Promise<Set<string>> {
  if (stageIds.length === 0) return new Set();
  const rows = await db
    .select({ id: stages.id, category: stages.category })
    .from(stages)
    .where(inArray(stages.id, stageIds));
  return new Set(rows.filter((r) => r.category === 'done').map((r) => r.id));
}

async function loadCardAiContext(
  db: Database,
  cardId: string,
  organizationId: string,
  actor: { userId: string; isPlatformAdmin?: boolean }
) {
  const [card, links] = await Promise.all([
    getCard(db, cardId, organizationId, actor),
    db
      .select({
        kind: gitLinks.kind,
        ref: gitLinks.ref,
        url: gitLinks.url,
        title: gitLinks.title,
        state: gitLinks.state,
        author: gitLinks.author,
      })
      .from(gitLinks)
      .where(and(eq(gitLinks.cardId, cardId), eq(gitLinks.organizationId, organizationId))),
  ]);

  const subtaskStageIds = Array.from(
    new Set(
      (card.subtasks ?? [])
        .map((s: { stageId?: string | null }) => s.stageId)
        .filter((id): id is string => Boolean(id))
    )
  );
  const doneStageIds = await loadDoneStageSet(db, subtaskStageIds);

  const subtasks = (card.subtasks ?? []).map(
    (s: {
      key?: string | null;
      title: string;
      stageId?: string | null;
      listName?: string | null;
    }) => ({
      key: s.key ?? null,
      title: s.title,
      isDone:
        (s.stageId ? doneStageIds.has(s.stageId) : false) ||
        Boolean(s.listName && /done|completed|finished/i.test(s.listName)),
    })
  );

  const checklistItems: { checklistTitle: string; text: string; isDone: boolean }[] = [];
  for (const cl of card.checklists ?? []) {
    for (const item of cl.items ?? []) {
      checklistItems.push({
        checklistTitle: cl.title,
        text: item.text,
        isDone: Boolean(item.isDone),
      });
    }
  }

  return { card, links, subtasks, checklistItems };
}

export async function summarizeCard(
  db: Database,
  cardId: string,
  organizationId: string,
  actor: { userId: string; isPlatformAdmin?: boolean }
): Promise<TaskSummaryResult> {
  const { card, links, subtasks, checklistItems } = await loadCardAiContext(
    db,
    cardId,
    organizationId,
    actor
  );

  const recentComments = [...(card.comments ?? [])]
    .slice(0, 10)
    .map((c: { body: string; createdAt: string | Date; user?: { name?: string | null } }) => ({
      author: c.user?.name || 'Member',
      body: c.body,
      createdAt: new Date(c.createdAt),
    }));

  const ctx: TaskSummaryContext = {
    cardId: card.id,
    key: card.key ?? null,
    title: card.title,
    description: card.description ?? null,
    stageName: card.stage?.name ?? null,
    stageCategory: card.stage?.category ?? null,
    listName: card.listName ?? null,
    priorityName: card.priority?.name ?? null,
    dueDate: card.dueDate ? new Date(card.dueDate) : null,
    storyPoints: card.storyPoints ?? null,
    estimateMinutes: card.estimateMinutes ?? null,
    assignees: (card.assignees ?? []).map((a: { name: string }) => a.name),
    labels: (card.labels ?? []).map((l: { name: string }) => l.name),
    subtasks,
    checklistItems,
    recentComments,
    gitLinks: links,
  };

  const heuristic = buildHeuristicTaskSummary(ctx);

  const completion = await generateWithLlmFallback({
    systemPrompt:
      'You are an engineering project copilot. Summarize the task accurately from the provided JSON without inventing facts. Return JSON matching { headline, overview, highlights, openActionItems, risks }.',
    userPrompt: JSON.stringify({
      key: ctx.key,
      title: ctx.title,
      stage: ctx.stageName || ctx.listName,
      priority: ctx.priorityName,
      dueDate: ctx.dueDate?.toISOString() ?? null,
      storyPoints: ctx.storyPoints,
      assignees: ctx.assignees,
      labels: ctx.labels,
      description: ctx.description?.slice(0, 2500) ?? null,
      subtasks: ctx.subtasks,
      checklistItems: ctx.checklistItems.slice(0, 20),
      recentComments: ctx.recentComments.map((c) => ({
        author: c.author,
        body: c.body.slice(0, 400),
      })),
      gitLinks: ctx.gitLinks.slice(0, 10),
    }),
    schema: taskSummaryLlmSchema,
    heuristicFallback: () => ({
      headline: heuristic.headline,
      overview: heuristic.overview,
      highlights: heuristic.highlights,
      openActionItems: heuristic.openActionItems,
      risks: heuristic.risks,
    }),
  });

  return {
    cardId: card.id,
    key: card.key ?? null,
    title: card.title,
    headline: completion.data.headline,
    overview: completion.data.overview,
    highlights: completion.data.highlights,
    openActionItems: completion.data.openActionItems,
    risks: completion.data.risks,
    progress: heuristic.progress,
    mode: completion.mode,
    model: completion.model,
    fallbackReason: completion.fallbackReason,
    generatedAt: new Date().toISOString(),
  };
}

export async function forecastProjectVelocity(
  db: Database,
  projectId: string,
  organizationId: string,
  targetBacklogPoints?: number
): Promise<VelocityForecastResult> {
  const velocityReport = await getProjectVelocity(db, projectId, organizationId);

  const projectBoards = await db
    .select({ id: boards.id })
    .from(boards)
    .innerJoin(projects, eq(boards.projectId, projects.id))
    .where(and(eq(boards.projectId, projectId), eq(projects.organizationId, organizationId)));

  let backlogRemainingPoints = 0;
  let unestimatedOpenCards = 0;
  let overdueOpenCards = 0;

  if (projectBoards.length > 0) {
    const boardLists = await db
      .select({ id: lists.id, name: lists.name })
      .from(lists)
      .where(
        inArray(
          lists.boardId,
          projectBoards.map((b) => b.id)
        )
      );

    if (boardLists.length > 0) {
      const openRows = await db
        .select({
          storyPoints: cards.storyPoints,
          dueDate: cards.dueDate,
          stageCategory: stages.category,
          listName: lists.name,
        })
        .from(cards)
        .innerJoin(lists, eq(cards.listId, lists.id))
        .leftJoin(stages, eq(cards.stageId, stages.id))
        .where(
          and(
            inArray(
              cards.listId,
              boardLists.map((l) => l.id)
            ),
            eq(cards.organizationId, organizationId),
            eq(cards.isArchived, false),
            isNull(cards.deletedAt)
          )
        );

      const nowMs = Date.now();
      for (const row of openRows) {
        const isDone =
          row.stageCategory === 'done' || /done|completed|finished/i.test(row.listName);
        if (isDone) continue;
        if (row.storyPoints == null) {
          unestimatedOpenCards++;
        } else {
          backlogRemainingPoints += row.storyPoints;
        }
        if (row.dueDate && new Date(row.dueDate).getTime() < nowMs) {
          overdueOpenCards++;
        }
      }
    }
  }

  const ctx: VelocityForecastContext = {
    projectId: velocityReport.projectId,
    projectName: velocityReport.projectName,
    sprints: velocityReport.sprints.map((s) => ({
      sprintId: s.sprintId,
      name: s.sprintName,
      status: s.status,
      startDate: s.startDate,
      endDate: s.endDate,
      plannedPoints: s.plannedPoints,
      completedPoints: s.completedPoints,
    })),
    backlogRemainingPoints,
    unestimatedOpenCards,
    overdueOpenCards,
    targetBacklogPoints,
  };

  const heuristic = buildHeuristicVelocityForecast(ctx);

  const completion = await generateWithLlmFallback({
    systemPrompt:
      'You are an agile delivery analyst. Given computed sprint metrics and forecast bands, return concise commentary JSON { narrative, risks, recommendations } without altering numeric forecasts.',
    userPrompt: JSON.stringify({
      projectName: velocityReport.projectName,
      sprints: ctx.sprints.slice(-8),
      computed: {
        historicalAveragePoints: heuristic.historicalAveragePoints,
        weightedAveragePoints: heuristic.weightedAveragePoints,
        trendDirection: heuristic.trendDirection,
        nextSprintForecast: heuristic.nextSprintForecast,
        recommendedCommitmentPoints: heuristic.recommendedCommitmentPoints,
        targetBacklogPoints: heuristic.targetBacklogPoints,
        estimatedSprintsToClearTarget: heuristic.estimatedSprintsToClearTarget,
        activeSprintAssessment: heuristic.activeSprintAssessment,
        unestimatedOpenCards,
        overdueOpenCards,
      },
    }),
    schema: velocityForecastLlmSchema,
    heuristicFallback: () => ({
      narrative: heuristic.narrative,
      risks: heuristic.risks,
      recommendations: heuristic.recommendations,
    }),
  });

  return {
    projectId: velocityReport.projectId,
    projectName: velocityReport.projectName,
    sampleSprints: heuristic.sampleSprints,
    historicalAveragePoints: heuristic.historicalAveragePoints,
    weightedAveragePoints: heuristic.weightedAveragePoints,
    trendSlopePerSprint: heuristic.trendSlopePerSprint,
    trendDirection: heuristic.trendDirection,
    nextSprintForecast: heuristic.nextSprintForecast,
    recommendedCommitmentPoints: heuristic.recommendedCommitmentPoints,
    targetBacklogPoints: heuristic.targetBacklogPoints,
    estimatedSprintsToClearTarget: heuristic.estimatedSprintsToClearTarget,
    activeSprintAssessment: heuristic.activeSprintAssessment,
    narrative: completion.data.narrative,
    risks: completion.data.risks,
    recommendations: completion.data.recommendations,
    mode: completion.mode,
    model: completion.model,
    fallbackReason: completion.fallbackReason,
    generatedAt: new Date().toISOString(),
  };
}

export async function generatePrDescription(
  db: Database,
  cardId: string,
  organizationId: string,
  actor: { userId: string; isPlatformAdmin?: boolean },
  options: { baseBranch?: string; tone?: PrDescriptionTone } = {}
): Promise<PrDescriptionResult> {
  const { card, links, subtasks, checklistItems } = await loadCardAiContext(
    db,
    cardId,
    organizationId,
    actor
  );

  const branchName = branchNameFor(card.key || `task-${card.id.slice(0, 8)}`, card.title);
  const commits = links
    .filter((l) => l.kind === 'commit')
    .map((l) => ({ ref: l.ref, title: l.title, author: l.author }));
  const prs = links
    .filter((l) => l.kind === 'pr')
    .map((l) => ({ ref: l.ref, title: l.title, state: l.state, url: l.url }));

  const ctx: PrDescriptionContext = {
    cardId: card.id,
    key: card.key ?? null,
    title: card.title,
    description: card.description ?? null,
    branchName,
    subtasks,
    checklistItems,
    commits,
    prs,
    baseBranch: options.baseBranch,
    tone: options.tone,
  };

  const heuristic = buildHeuristicPrDescription(ctx);

  const completion = await generateWithLlmFallback({
    systemPrompt:
      'You are a software engineering copilot. Draft a clean, accurate GitHub/GitLab Pull Request description from the task and git context provided. Return JSON { title, markdown, checklist }.',
    userPrompt: JSON.stringify({
      key: ctx.key,
      title: ctx.title,
      branchName: ctx.branchName,
      baseBranch: ctx.baseBranch || 'main',
      tone: ctx.tone || 'detailed',
      description: ctx.description?.slice(0, 2500) ?? null,
      subtasks: ctx.subtasks,
      checklistItems: ctx.checklistItems.slice(0, 20),
      commits: ctx.commits.slice(0, 12),
      existingPrs: ctx.prs.slice(0, 5),
    }),
    schema: prDescriptionLlmSchema,
    heuristicFallback: () => ({
      title: heuristic.title,
      markdown: heuristic.markdown,
      checklist: heuristic.checklist,
    }),
  });

  return {
    cardId: card.id,
    key: card.key ?? null,
    title: completion.data.title,
    markdown: completion.data.markdown,
    checklist: completion.data.checklist,
    linkedRefs: heuristic.linkedRefs,
    mode: completion.mode,
    model: completion.model,
    fallbackReason: completion.fallbackReason,
    generatedAt: new Date().toISOString(),
  };
}
