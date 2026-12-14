import { and, asc, eq, lte, sql } from 'drizzle-orm';
import {
  computeNextRunAt,
  formatRecurrenceSummary,
  UpsertRecurrenceSchema,
  type CardRecurrenceRule,
} from '@boardly/shared-types';
import type { Database } from '../../db/index';
import { cardRecurrences, cards, lists } from '../../db/schema/index';
import { bumpBoardCache, bumpCardAndBoard } from '../../lib/cache';
import { eventBus } from '../../lib/event-bus';
import { httpError } from '../organizations/service';
import { requireCardAccess } from '../cards/access';
import { logCardHistory } from '../cards/card-helpers';
import { cloneCard } from '../cards/card-clone';
import { toRecurrenceSummary } from './queries';

type Actor = { userId: string; isPlatformAdmin?: boolean };

async function loadCardWithAccess(
  db: Database,
  organizationId: string,
  cardId: string,
  actor?: Actor
) {
  const [cardRow] = await db
    .select({
      id: cards.id,
      organizationId: cards.organizationId,
      listId: cards.listId,
      title: cards.title,
      isPrivate: cards.isPrivate,
      createdBy: cards.createdBy,
      deletedAt: cards.deletedAt,
      boardId: lists.boardId,
    })
    .from(cards)
    .innerJoin(lists, eq(lists.id, cards.listId))
    .where(and(eq(cards.id, cardId), eq(cards.organizationId, organizationId)))
    .limit(1);

  if (!cardRow || cardRow.deletedAt) throw httpError(404, 'Card not found');

  if (actor) {
    await requireCardAccess(db, cardRow, actor.userId, actor.isPlatformAdmin);
  }
  return cardRow;
}

async function enrichRule(
  db: Database,
  row: typeof cardRecurrences.$inferSelect
): Promise<CardRecurrenceRule> {
  let targetListName: string | null = null;
  if (row.targetListId) {
    const [target] = await db
      .select({ name: lists.name })
      .from(lists)
      .where(eq(lists.id, row.targetListId))
      .limit(1);
    targetListName = target?.name ?? null;
  }
  const summary = toRecurrenceSummary(row);
  return {
    ...summary,
    organizationId: row.organizationId,
    boardId: row.boardId,
    cardId: row.cardId,
    targetListId: row.targetListId ?? null,
    targetListName,
    dueDaysOffset: row.dueDaysOffset ?? null,
    lastTriggeredAt: row.lastTriggeredAt ? row.lastTriggeredAt.toISOString() : null,
    occurrencesCount: row.occurrencesCount,
    createdBy: row.createdBy ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getCardRecurrence(
  db: Database,
  organizationId: string,
  cardId: string,
  actor?: Actor
): Promise<CardRecurrenceRule | null> {
  await loadCardWithAccess(db, organizationId, cardId, actor);
  const [row] = await db
    .select()
    .from(cardRecurrences)
    .where(
      and(eq(cardRecurrences.organizationId, organizationId), eq(cardRecurrences.cardId, cardId))
    )
    .limit(1);
  if (!row) return null;
  return enrichRule(db, row);
}

export async function upsertCardRecurrence(
  db: Database,
  organizationId: string,
  cardId: string,
  rawInput: unknown,
  actor: Actor
): Promise<CardRecurrenceRule> {
  const cardRow = await loadCardWithAccess(db, organizationId, cardId, actor);

  const parsed = UpsertRecurrenceSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw httpError(400, parsed.error.issues[0]?.message || 'Invalid recurrence configuration');
  }
  const input = parsed.data;

  // Validate target list belongs to the same board (defaulting to card's current column
  // or the first non-done list if current column looks completed).
  let resolvedTargetListId = input.targetListId ?? null;
  if (resolvedTargetListId) {
    const [target] = await db
      .select({ id: lists.id, boardId: lists.boardId })
      .from(lists)
      .where(eq(lists.id, resolvedTargetListId))
      .limit(1);
    if (!target || target.boardId !== cardRow.boardId) {
      throw httpError(400, 'Target column must belong to the card board');
    }
  } else {
    const boardLists = await db
      .select({ id: lists.id, name: lists.name })
      .from(lists)
      .where(eq(lists.boardId, cardRow.boardId))
      .orderBy(asc(lists.position));
    const currentList = boardLists.find((l) => l.id === cardRow.listId);
    const currentIsDone = currentList
      ? /done|finish|complete|closed/i.test(currentList.name)
      : false;
    resolvedTargetListId = currentIsDone ? (boardLists[0]?.id ?? cardRow.listId) : cardRow.listId;
  }

  const now = new Date();
  const nextRunAt =
    input.triggerType === 'schedule' && input.isEnabled
      ? computeNextRunAt(
          {
            cadence: input.cadence,
            intervalDays: input.intervalDays,
            dayOfWeek: input.dayOfWeek ?? null,
            dayOfMonth: input.dayOfMonth ?? null,
          },
          now
        )
      : null;

  const [saved] = await db
    .insert(cardRecurrences)
    .values({
      organizationId,
      boardId: cardRow.boardId,
      cardId,
      targetListId: resolvedTargetListId,
      triggerType: input.triggerType,
      cadence: input.cadence,
      intervalDays: input.intervalDays,
      dayOfWeek: input.dayOfWeek ?? null,
      dayOfMonth: input.dayOfMonth ?? null,
      dueDaysOffset: input.dueDaysOffset ?? null,
      nextRunAt,
      isEnabled: input.isEnabled,
      createdBy: actor.userId,
    })
    .onConflictDoUpdate({
      target: cardRecurrences.cardId,
      set: {
        boardId: cardRow.boardId,
        targetListId: resolvedTargetListId,
        triggerType: input.triggerType,
        cadence: input.cadence,
        intervalDays: input.intervalDays,
        dayOfWeek: input.dayOfWeek ?? null,
        dayOfMonth: input.dayOfMonth ?? null,
        dueDaysOffset: input.dueDaysOffset ?? null,
        nextRunAt,
        isEnabled: input.isEnabled,
        updatedAt: now,
      },
    })
    .returning();

  if (!saved) throw httpError(500, 'Failed to save recurrence rule');

  const summary = formatRecurrenceSummary(saved);
  await logCardHistory(db, cardId, actor.userId, `🔁 Set recurring rule: **${summary}**`);
  await bumpCardAndBoard(cardId, cardRow.boardId);
  eventBus.broadcast(`board:${cardRow.boardId}`, 'card.updated', { id: cardId });

  return enrichRule(db, saved);
}

export async function deleteCardRecurrence(
  db: Database,
  organizationId: string,
  cardId: string,
  actor: Actor
): Promise<{ success: true }> {
  const cardRow = await loadCardWithAccess(db, organizationId, cardId, actor);

  const [deleted] = await db
    .delete(cardRecurrences)
    .where(
      and(eq(cardRecurrences.organizationId, organizationId), eq(cardRecurrences.cardId, cardId))
    )
    .returning();

  if (!deleted) throw httpError(404, 'Recurrence rule not found');

  await logCardHistory(db, cardId, actor.userId, '🔁 Removed recurring schedule');
  await bumpCardAndBoard(cardId, cardRow.boardId);
  eventBus.broadcast(`board:${cardRow.boardId}`, 'card.updated', { id: cardId });

  return { success: true };
}

/**
 * Generates the next occurrence from a recurrence rule using `cloneCard`.
 * Passes `title: original.title` explicitly so occurrences never append `(Copy)`,
 * and preserves unchecked checklists (`cloneChecklists: true` -> `isDone: false`).
 *
 * For `on_complete`, atomically re-anchors `card_recurrences.card_id` to the new
 * occurrence so only one active recurring task stays in To Do at a time.
 */
export async function spawnNextOccurrence(
  db: Database,
  ruleId: string,
  reason: 'schedule' | 'on_complete' | 'manual',
  now: Date = new Date(),
  actor?: Actor
) {
  const [rule] = await db
    .select()
    .from(cardRecurrences)
    .where(eq(cardRecurrences.id, ruleId))
    .limit(1);

  if (!rule) return null;

  // Claim scheduled slot optimistically so overlapping worker sweeps cannot double-spawn.
  if (reason === 'schedule') {
    const nextRun = computeNextRunAt(
      {
        cadence: rule.cadence,
        intervalDays: rule.intervalDays,
        dayOfWeek: rule.dayOfWeek ?? null,
        dayOfMonth: rule.dayOfMonth ?? null,
      },
      now
    );
    const claimed = await db
      .update(cardRecurrences)
      .set({
        nextRunAt: nextRun,
        lastTriggeredAt: now,
        occurrencesCount: sql`${cardRecurrences.occurrencesCount} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(cardRecurrences.id, rule.id),
          eq(cardRecurrences.isEnabled, true),
          lte(cardRecurrences.nextRunAt, now)
        )
      )
      .returning();
    if (claimed.length === 0) return null;
  }

  const original = await loadCardWithAccess(db, rule.organizationId, rule.cardId, actor);
  if (!original) return null;

  // Resolve valid target column on the board; fallback cleanly if target list was deleted.
  let destListId = rule.targetListId;
  if (destListId) {
    const [exists] = await db
      .select({ id: lists.id, boardId: lists.boardId })
      .from(lists)
      .where(eq(lists.id, destListId))
      .limit(1);
    if (!exists || exists.boardId !== rule.boardId) destListId = null;
  }
  if (!destListId) {
    const [firstList] = await db
      .select({ id: lists.id })
      .from(lists)
      .where(eq(lists.boardId, rule.boardId))
      .orderBy(asc(lists.position))
      .limit(1);
    destListId = firstList?.id ?? original.listId;
  }

  const dueDateIso =
    rule.dueDaysOffset !== null && rule.dueDaysOffset !== undefined
      ? new Date(
          Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate() + rule.dueDaysOffset,
            now.getUTCHours(),
            now.getUTCMinutes(),
            0,
            0
          )
        ).toISOString()
      : undefined;

  const spawned = await cloneCard(
    db,
    original.id,
    rule.organizationId,
    {
      listId: destListId,
      title: original.title,
      cloneChecklists: true,
      cloneLabels: true,
      cloneAssignees: true,
      ...(dueDateIso ? { dueDate: dueDateIso } : {}),
    },
    actor
  );

  if (!spawned) return null;

  if (reason === 'on_complete') {
    // Re-anchor atomically only if no concurrent handler already advanced cardId.
    const [reanchored] = await db
      .update(cardRecurrences)
      .set({
        cardId: spawned.id,
        lastTriggeredAt: now,
        occurrencesCount: sql`${cardRecurrences.occurrencesCount} + 1`,
        updatedAt: now,
      })
      .where(and(eq(cardRecurrences.id, rule.id), eq(cardRecurrences.cardId, original.id)))
      .returning();

    if (reanchored) {
      await bumpCardAndBoard(original.id, rule.boardId);
      await bumpCardAndBoard(spawned.id, rule.boardId);
      eventBus.broadcast(`board:${rule.boardId}`, 'card.updated', { id: spawned.id });
    }
  } else if (reason === 'manual') {
    const nextRun =
      rule.triggerType === 'schedule' && rule.isEnabled
        ? computeNextRunAt(
            {
              cadence: rule.cadence,
              intervalDays: rule.intervalDays,
              dayOfWeek: rule.dayOfWeek ?? null,
              dayOfMonth: rule.dayOfMonth ?? null,
            },
            now
          )
        : null;
    await db
      .update(cardRecurrences)
      .set({
        ...(rule.triggerType === 'on_complete' ? { cardId: spawned.id } : {}),
        ...(nextRun ? { nextRunAt: nextRun } : {}),
        lastTriggeredAt: now,
        occurrencesCount: sql`${cardRecurrences.occurrencesCount} + 1`,
        updatedAt: now,
      })
      .where(eq(cardRecurrences.id, rule.id));
    await bumpBoardCache(rule.boardId);
    eventBus.broadcast(`board:${rule.boardId}`, 'card.updated', { id: spawned.id });
  }

  return spawned;
}

export async function triggerCardRecurrenceNow(
  db: Database,
  organizationId: string,
  cardId: string,
  actor: Actor
) {
  const cardRow = await loadCardWithAccess(db, organizationId, cardId, actor);
  const [rule] = await db
    .select()
    .from(cardRecurrences)
    .where(
      and(eq(cardRecurrences.organizationId, organizationId), eq(cardRecurrences.cardId, cardId))
    )
    .limit(1);
  if (!rule) throw httpError(404, 'Recurrence rule not found');

  const spawned = await spawnNextOccurrence(db, rule.id, 'manual', new Date(), actor);
  if (!spawned) throw httpError(500, 'Failed to generate next occurrence');
  await bumpCardAndBoard(cardId, cardRow.boardId);
  return spawned;
}
