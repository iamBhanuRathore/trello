import { describe, expect, it } from 'bun:test';
import { formatTaskSummaryComment } from './aiFormatters';

describe('formatTaskSummaryComment', () => {
  it('formats headline, overview, lists, and provenance badge cleanly', () => {
    const md = formatTaskSummaryComment({
      cardId: 'c1',
      key: 'PLT-9',
      title: 'Fix race condition',
      headline: '[PLT-9] Fix race condition — In Progress',
      overview: 'Resolves duplicate writes under concurrency.',
      highlights: ['Priority: High'],
      openActionItems: ['Add regression test'],
      risks: ['No assignee set'],
      progress: {
        subtasksDone: 1,
        subtasksTotal: 2,
        checklistDone: 0,
        checklistTotal: 0,
        commentsCount: 2,
        gitLinksCount: 1,
      },
      mode: 'heuristic',
      model: 'boardly-heuristic-v1',
      generatedAt: '2026-12-14T00:00:00Z',
    });

    expect(md).toContain('### AI Copilot Summary — [PLT-9] Fix race condition — In Progress');
    expect(md).toContain('**Open Action Items**\n- Add regression test');
    expect(md).toContain('**Risks & Blockers**\n- No assignee set');
    expect(md).toContain('_Generated via boardly-heuristic-v1 (heuristic)_');
  });
});
