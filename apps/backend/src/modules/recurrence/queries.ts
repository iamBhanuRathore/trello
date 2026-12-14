import { and, eq, inArray } from 'drizzle-orm';
import { formatRecurrenceSummary, type CardRecurrenceSummary } from '@boardly/shared-types';
import type { Database } from '../../db/index';
import { cardRecurrences } from '../../db/schema/index';

export function toRecurrenceSummary(
  row: typeof cardRecurrences.$inferSelect
): CardRecurrenceSummary {
  return {
    id: row.id,
    triggerType: row.triggerType,
    cadence: row.cadence,
    intervalDays: row.intervalDays,
    dayOfWeek: row.dayOfWeek ?? null,
    dayOfMonth: row.dayOfMonth ?? null,
    nextRunAt: row.nextRunAt ? row.nextRunAt.toISOString() : null,
    isEnabled: row.isEnabled,
    summary: formatRecurrenceSummary({
      triggerType: row.triggerType,
      cadence: row.cadence,
      intervalDays: row.intervalDays,
      dayOfWeek: row.dayOfWeek ?? null,
      dayOfMonth: row.dayOfMonth ?? null,
      isEnabled: row.isEnabled,
    }),
  };
}

export async function getRecurrencesByCardIds(
  db: Database,
  organizationId: string,
  cardIds: string[]
): Promise<Map<string, CardRecurrenceSummary>> {
  const result = new Map<string, CardRecurrenceSummary>();
  if (cardIds.length === 0) return result;

  const rows = await db
    .select()
    .from(cardRecurrences)
    .where(
      and(
        eq(cardRecurrences.organizationId, organizationId),
        inArray(cardRecurrences.cardId, cardIds)
      )
    );

  for (const row of rows) {
    result.set(row.cardId, toRecurrenceSummary(row));
  }
  return result;
}
