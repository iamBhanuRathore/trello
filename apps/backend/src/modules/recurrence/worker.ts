import { and, eq, inArray, lte } from 'drizzle-orm';
import type { Database } from '../../db/index';
import { cardRecurrences, lists, stages } from '../../db/schema/index';
import { eventBus } from '../../lib/event-bus';
import { logger } from '../../lib/logger';
import { captureServerError } from '../../lib/sentry';
import { isValidUuid } from '../cards/card-helpers';
import { spawnNextOccurrence } from './service';

const DONE_LIST_RE = /done|finish|complete|closed/i;
const RECURRENCE_POLL_MS = 60_000;

let listenerRegistered = false;

export async function handleRecurrenceInternalEvent(
  db: Database,
  data: { event: string; payload: unknown; actorId: string; organizationId: string }
): Promise<void> {
  const payload = (data.payload || {}) as {
    cardId?: string;
    listId?: string;
    fromListId?: string | null;
    stageId?: string | null;
    stageChanged?: boolean;
  };
  if (!payload.cardId || !isValidUuid(payload.cardId)) return;
  if (data.event !== 'card.moved' && data.event !== 'card.updated') return;

  const [rule] = await db
    .select()
    .from(cardRecurrences)
    .where(
      and(
        eq(cardRecurrences.cardId, payload.cardId),
        eq(cardRecurrences.organizationId, data.organizationId),
        eq(cardRecurrences.isEnabled, true),
        eq(cardRecurrences.triggerType, 'on_complete')
      )
    )
    .limit(1);

  if (!rule) return;

  logger.info(
    { event: data.event, cardId: payload.cardId, ruleId: rule.id, listId: payload.listId },
    'Recurrence listener matched active on_complete rule'
  );

  if (data.event === 'card.moved' && payload.listId && isValidUuid(payload.listId)) {
    // Do not trigger if moving back into the target queue list itself.
    if (rule.targetListId && payload.listId === rule.targetListId) {
      logger.info(
        { ruleId: rule.id, listId: payload.listId },
        'Recurrence skipped: moved into targetListId'
      );
      return;
    }

    const listIds = [payload.listId];
    if (payload.fromListId && isValidUuid(payload.fromListId)) listIds.push(payload.fromListId);
    const listRows = await db
      .select({ id: lists.id, name: lists.name })
      .from(lists)
      .where(inArray(lists.id, listIds));

    const dest = listRows.find((l) => l.id === payload.listId);
    const src = payload.fromListId ? listRows.find((l) => l.id === payload.fromListId) : undefined;
    if (!dest || !DONE_LIST_RE.test(dest.name)) {
      logger.info(
        { ruleId: rule.id, destName: dest?.name },
        'Recurrence skipped: destination not Done'
      );
      return;
    }
    if (src && DONE_LIST_RE.test(src.name)) {
      logger.info(
        { ruleId: rule.id, srcName: src.name },
        'Recurrence skipped: source already Done'
      );
      return;
    }

    const spawned = await spawnNextOccurrence(db, rule.id, 'on_complete');
    logger.info(
      { ruleId: rule.id, spawnedId: spawned?.id ?? null },
      'Recurrence on_complete completed'
    );
    return;
  }

  if (
    data.event === 'card.updated' &&
    payload.stageChanged &&
    payload.stageId &&
    isValidUuid(payload.stageId)
  ) {
    const [stage] = await db
      .select({ category: stages.category })
      .from(stages)
      .where(eq(stages.id, payload.stageId))
      .limit(1);
    if (stage?.category === 'done') {
      await spawnNextOccurrence(db, rule.id, 'on_complete');
    }
  }
}

export function setupRecurrenceListeners(db: Database): void {
  if (listenerRegistered) return;
  listenerRegistered = true;

  eventBus.on(
    'internal',
    async (data: { event: string; payload: unknown; actorId: string; organizationId: string }) => {
      try {
        await handleRecurrenceInternalEvent(db, data);
      } catch (err) {
        captureServerError(err, { route: 'worker:recurrence-listener' });
        logger.error({ err: String(err) }, 'Recurrence event listener error');
      }
    }
  );
}

export async function processDueRecurrences(db: Database, now: Date = new Date()): Promise<number> {
  const dueRules = await db
    .select({ id: cardRecurrences.id })
    .from(cardRecurrences)
    .where(
      and(
        eq(cardRecurrences.isEnabled, true),
        eq(cardRecurrences.triggerType, 'schedule'),
        lte(cardRecurrences.nextRunAt, now)
      )
    )
    .limit(50);

  let spawnedCount = 0;
  for (const row of dueRules) {
    try {
      const spawned = await spawnNextOccurrence(db, row.id, 'schedule', now);
      if (spawned) spawnedCount += 1;
    } catch (err) {
      captureServerError(err, { route: 'worker:recurrence-sweep' });
      logger.error({ err: String(err), ruleId: row.id }, 'Scheduled recurrence spawn failed');
    }
  }
  return spawnedCount;
}

export function startRecurrenceWorker(
  db: Database,
  intervalMs: number = RECURRENCE_POLL_MS
): () => void {
  const run = () => {
    processDueRecurrences(db).catch((err: unknown) => {
      captureServerError(err, { route: 'worker:recurrence' });
      logger.error({ err: String(err) }, 'Recurrence worker sweep failed');
    });
  };
  const timer = setInterval(run, intervalMs);
  if (typeof timer === 'object' && 'unref' in timer) timer.unref();
  return () => clearInterval(timer);
}
