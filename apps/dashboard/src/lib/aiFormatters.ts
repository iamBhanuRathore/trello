import type { TaskSummaryResult } from '@boardly/shared-types';

export function formatTaskSummaryComment(summary: TaskSummaryResult): string {
  const lines: string[] = [`### AI Copilot Summary — ${summary.headline}`, '', summary.overview];

  if (summary.highlights.length > 0) {
    lines.push('', '**Highlights**', ...summary.highlights.map((h) => `- ${h}`));
  }
  if (summary.openActionItems.length > 0) {
    lines.push('', '**Open Action Items**', ...summary.openActionItems.map((a) => `- ${a}`));
  }
  if (summary.risks.length > 0) {
    lines.push('', '**Risks & Blockers**', ...summary.risks.map((r) => `- ${r}`));
  }

  lines.push('', `_Generated via ${summary.model} (${summary.mode})_`);
  return lines.join('\n');
}
