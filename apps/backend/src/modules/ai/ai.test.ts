import { describe, it, expect } from 'bun:test';
import { z } from 'zod';
import {
  buildHeuristicPrDescription,
  buildHeuristicTaskSummary,
  buildHeuristicVelocityForecast,
} from './heuristics';
import { generateWithLlmFallback, resolveAiConfig } from './provider';

describe('AI Copilot heuristics & provider adapter', () => {
  it('synthesizes task summary progress, open action items, and overdue/unassigned/blocker risks', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    const summary = buildHeuristicTaskSummary({
      cardId: 'card-1',
      key: 'BCW-42',
      title: 'Implement OAuth PKCE callback',
      description: 'Add state validation and token exchange against identity provider.',
      stageName: 'In Progress',
      stageCategory: 'in_progress',
      listName: 'Doing',
      priorityName: 'High',
      dueDate: new Date('2026-12-10T12:00:00Z'),
      storyPoints: 5,
      estimateMinutes: 240,
      assignees: [],
      labels: ['security', 'auth'],
      subtasks: [
        { key: 'BCW-43', title: 'Write unit tests', isDone: true },
        { key: 'BCW-44', title: 'Wire refresh rotation', isDone: false },
      ],
      checklistItems: [
        { checklistTitle: 'Release', text: 'Verify staging redirect URI', isDone: false },
      ],
      recentComments: [
        {
          author: 'Maya',
          body: 'Currently blocked waiting on staging callback allowlist update.',
          createdAt: new Date('2026-12-13T09:00:00Z'),
        },
      ],
      gitLinks: [{ kind: 'pr', ref: '128', title: 'feat: oauth pkce', state: 'open' }],
      now,
    });

    expect(summary.headline).toContain('BCW-42');
    expect(summary.progress).toEqual({
      subtasksDone: 1,
      subtasksTotal: 2,
      checklistDone: 0,
      checklistTotal: 1,
      commentsCount: 1,
      gitLinksCount: 1,
    });
    expect(summary.openActionItems).toContain('Complete subtask BCW-44: Wire refresh rotation');
    expect(summary.openActionItems).toContain('Checklist (Release): Verify staging redirect URI');
    expect(summary.risks.some((r) => r.includes('Overdue by 4 day'))).toBe(true);
    expect(summary.risks.some((r) => r.includes('No assignee set'))).toBe(true);
    expect(summary.risks.some((r) => r.includes('blocker'))).toBe(true);
  });

  it('forecasts accelerating sprint velocity and target backlog clearance', () => {
    const forecast = buildHeuristicVelocityForecast({
      projectId: 'proj-1',
      projectName: 'Core Platform',
      sprints: [
        {
          sprintId: 's1',
          name: 'Sprint 1',
          status: 'completed',
          startDate: '2026-11-01',
          endDate: '2026-11-14',
          plannedPoints: 20,
          completedPoints: 16,
        },
        {
          sprintId: 's2',
          name: 'Sprint 2',
          status: 'completed',
          startDate: '2026-11-15',
          endDate: '2026-11-28',
          plannedPoints: 24,
          completedPoints: 22,
        },
        {
          sprintId: 's3',
          name: 'Sprint 3',
          status: 'completed',
          startDate: '2026-11-29',
          endDate: '2026-12-12',
          plannedPoints: 26,
          completedPoints: 28,
        },
        {
          sprintId: 's4',
          name: 'Sprint 4',
          status: 'active',
          startDate: '2026-12-13T00:00:00Z',
          endDate: '2026-12-27T00:00:00Z',
          plannedPoints: 30,
          completedPoints: 6,
        },
      ],
      backlogRemainingPoints: 72,
      unestimatedOpenCards: 2,
      overdueOpenCards: 1,
      now: new Date('2026-12-15T00:00:00Z'),
    });

    expect(forecast.sampleSprints).toBe(3);
    expect(forecast.trendDirection).toBe('accelerating'); // [16, 22, 28] ignores partial in-flight sprint 4
    expect(forecast.nextSprintForecast.expectedPoints).toBeGreaterThanOrEqual(
      forecast.nextSprintForecast.conservativePoints
    );
    expect(forecast.nextSprintForecast.optimisticPoints).toBeGreaterThanOrEqual(
      forecast.nextSprintForecast.expectedPoints
    );
    expect(forecast.activeSprintAssessment?.sprintId).toBe('s4');
    expect(
      forecast.risks.some((r) => r.includes('2 open task(s) lack story-point estimates'))
    ).toBe(true);
    expect(forecast.estimatedSprintsToClearTarget).toBeGreaterThan(0);
  });

  it('detects accelerating trend cleanly across completed sprints', () => {
    const forecast = buildHeuristicVelocityForecast({
      projectId: 'proj-2',
      projectName: 'Growth',
      sprints: [
        {
          sprintId: 's1',
          name: 'Sprint 1',
          status: 'completed',
          startDate: '2026-11-01',
          endDate: '2026-11-14',
          plannedPoints: 15,
          completedPoints: 12,
        },
        {
          sprintId: 's2',
          name: 'Sprint 2',
          status: 'completed',
          startDate: '2026-11-15',
          endDate: '2026-11-28',
          plannedPoints: 20,
          completedPoints: 18,
        },
        {
          sprintId: 's3',
          name: 'Sprint 3',
          status: 'completed',
          startDate: '2026-11-29',
          endDate: '2026-12-12',
          plannedPoints: 25,
          completedPoints: 24,
        },
      ],
      backlogRemainingPoints: 48,
      unestimatedOpenCards: 0,
      overdueOpenCards: 0,
      targetBacklogPoints: 48,
    });

    expect(forecast.trendDirection).toBe('accelerating');
    expect(forecast.trendSlopePerSprint).toBe(6);
    expect(forecast.nextSprintForecast.expectedPoints).toBe(23);
    expect(forecast.estimatedSprintsToClearTarget).toBe(3);
  });

  it('handles zero completed sprints gracefully without division-by-zero', () => {
    const forecast = buildHeuristicVelocityForecast({
      projectId: 'proj-empty',
      projectName: 'New Project',
      sprints: [],
      backlogRemainingPoints: 10,
      unestimatedOpenCards: 1,
      overdueOpenCards: 0,
    });

    expect(forecast.sampleSprints).toBe(0);
    expect(forecast.trendDirection).toBe('insufficient_data');
    expect(forecast.nextSprintForecast).toEqual({
      conservativePoints: 0,
      expectedPoints: 0,
      optimisticPoints: 0,
    });
    expect(forecast.estimatedSprintsToClearTarget).toBeNull();
  });

  it('synthesizes markdown PR description with ticket key, commits, subtasks, and checklists', () => {
    const pr = buildHeuristicPrDescription({
      cardId: 'card-99',
      key: 'PLT-108',
      title: 'Add Redis reconnect jitter',
      description: 'Avoid thundering herd reconnects when Redis restarts under load.',
      branchName: 'feat/plt-108-redis-reconnect-jitter',
      baseBranch: 'develop',
      commits: [
        { ref: 'abc123456789', title: 'feat: add exponential backoff with jitter', author: 'Sam' },
      ],
      prs: [],
      subtasks: [{ key: 'PLT-109', title: 'Add reconnect test', isDone: true }],
      checklistItems: [{ checklistTitle: 'QA', text: 'Verify reconnect log line', isDone: true }],
    });

    expect(pr.title).toBe('PLT-108: Add Redis reconnect jitter');
    expect(pr.markdown).toContain('## Changes (into `develop`)');
    expect(pr.markdown).toContain('`abc1234` feat: add exponential backoff with jitter');
    expect(pr.markdown).toContain('- [x] PLT-109 Add reconnect test');
    expect(pr.markdown).toContain('Closes PLT-108');
    expect(pr.linkedRefs).toContain('feat/plt-108-redis-reconnect-jitter');
  });

  it('resolves heuristic mode when API key is missing and falls back when mocked LLM fails', async () => {
    const heuristicCfg = resolveAiConfig({ provider: 'auto', apiKey: undefined });
    expect(heuristicCfg.effectiveMode).toBe('heuristic');
    expect(heuristicCfg.model).toBe('boardly-heuristic-v1');

    const openaiCfg = resolveAiConfig({ provider: 'auto', apiKey: 'sk-test-123456' });
    expect(openaiCfg.effectiveProvider).toBe('openai');
    expect(openaiCfg.model).toBe('gpt-4o-mini');

    const schema = z.object({ ok: z.boolean() });
    const failingResult = await generateWithLlmFallback({
      config: openaiCfg,
      systemPrompt: 'sys',
      userPrompt: 'usr',
      schema,
      heuristicFallback: () => ({ ok: false }),
      fetchImpl: (async () =>
        new Response('server error', { status: 503 })) as unknown as typeof fetch,
    });
    expect(failingResult.mode).toBe('heuristic');
    expect(failingResult.fallbackReason).toContain('503');
    expect(failingResult.data).toEqual({ ok: false });

    const geminiCfg = resolveAiConfig({ provider: 'gemini', apiKey: 'AIza-fake-key' });
    const okResult = await generateWithLlmFallback({
      config: geminiCfg,
      systemPrompt: 'sys',
      userPrompt: 'usr',
      schema,
      heuristicFallback: () => ({ ok: false }),
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '```json\n{"ok":true}\n```' }] } }],
          }),
          { status: 200 }
        )) as unknown as typeof fetch,
    });
    expect(okResult.mode).toBe('llm');
    expect(okResult.model).toBe('gemini-2.5-flash');
    expect(okResult.data).toEqual({ ok: true });
  });
});
