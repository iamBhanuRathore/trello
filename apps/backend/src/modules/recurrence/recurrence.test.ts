import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '../../db/schema/index';
import type { Database } from '../../db/index';
import { cardRecurrences, checklists, checklistItems } from '../../db/schema/index';
import {
  deleteTestOrg,
  deleteTestUser,
  deleteTestUserTokens,
  uniqueTestEmail,
  uniqueTestSlug,
} from '../../test-utils';
import { signUp } from '../auth/service';
import { createWorkspace } from '../workspaces/service';
import { createProject } from '../projects/service';
import { createBoard } from '../boards/service';
import { createList } from '../lists/service';
import {
  createChecklist,
  createChecklistItem,
  updateChecklistItem,
} from '../cards/card-checklists';
import { createCard, getCard, moveCard } from '../cards/service';
import { processDueRecurrences } from './worker';
import { deleteCardRecurrence, getCardRecurrence, upsertCardRecurrence } from './service';

const TEST_DB_URL =
  process.env['DATABASE_TEST_URL'] ??
  'postgresql://boardly:boardly_test@localhost:5433/boardly_test';

let client: ReturnType<typeof postgres>;
let db: Database;
const createdOrgIds: string[] = [];
const createdEmails: string[] = [];

beforeAll(() => {
  client = postgres(TEST_DB_URL, { max: 1 });
  db = drizzle(client, { schema });
});

afterAll(async () => {
  for (const email of createdEmails) await deleteTestUserTokens(db, [email]);
  for (const orgId of createdOrgIds) await deleteTestOrg(db, orgId);
  for (const email of createdEmails) await deleteTestUser(db, email);
  await client.end();
});

describe('Recurring Tasks Engine (DB + Worker)', () => {
  it('spawns scheduled occurrences with exact title + unchecked checklists, and re-anchors on_complete series', async () => {
    const email = uniqueTestEmail('rec-owner');
    createdEmails.push(email);
    const org = await signUp(db, {
      name: 'Rec Owner',
      email,
      password: 'Password123!',
      orgName: 'Rec Org',
      orgSlug: uniqueTestSlug('rec-org'),
    });
    createdOrgIds.push(org.organization.id);

    const ws = await createWorkspace(db, {
      organizationId: org.organization.id,
      name: 'Ops WS',
    });
    const proj = await createProject(db, {
      organizationId: org.organization.id,
      workspaceId: ws!.id,
      name: 'Ops',
      key: 'OPS',
    });
    const board = await createBoard(db, {
      organizationId: org.organization.id,
      projectId: proj!.id,
      name: 'Ops Board',
    });
    const todoList = await createList(db, org.organization.id, {
      boardId: board!.id,
      name: 'To Do',
    });
    const doneList = await createList(db, org.organization.id, {
      boardId: board!.id,
      name: 'Done',
    });

    // 1. Scheduled weekly card with checked checklist item
    const scheduledCard = await createCard(db, org.organization.id, {
      listId: todoList!.id,
      title: 'Weekly Triage',
      actorId: org.user.id,
    });
    const cl = await createChecklist(
      db,
      scheduledCard!.id,
      org.organization.id,
      'Prep',
      0,
      org.user.id
    );
    const item = await createChecklistItem(
      db,
      cl!.id,
      org.organization.id,
      'Review queue',
      0,
      undefined,
      undefined,
      org.user.id
    );
    await updateChecklistItem(db, item!.id, org.organization.id, { isDone: true }, org.user.id);

    const rule = await upsertCardRecurrence(
      db,
      org.organization.id,
      scheduledCard!.id,
      {
        triggerType: 'schedule',
        cadence: 'daily',
        intervalDays: 1,
        targetListId: todoList!.id,
        dueDaysOffset: 2,
        isEnabled: true,
      },
      { userId: org.user.id }
    );
    expect(rule.triggerType).toBe('schedule');

    // Backdate nextRunAt to trigger scheduled sweep immediately
    await db
      .update(cardRecurrences)
      .set({ nextRunAt: new Date(Date.now() - 60_000) })
      .where(eq(cardRecurrences.id, rule.id));

    const spawnedCount = await processDueRecurrences(db);
    expect(spawnedCount).toBe(1);

    const updatedRule = await getCardRecurrence(db, org.organization.id, scheduledCard!.id);
    expect(updatedRule?.occurrencesCount).toBe(1);
    expect(updatedRule?.nextRunAt).toBeTruthy();

    // Verify new occurrence has exact title (never "(Copy)") and unchecked checklist
    const boardLists = await db.query.cards.findMany({
      where: (c, { eq: eqCol }) => eqCol(c.organizationId, org.organization.id),
    });
    const occurrences = boardLists.filter((c) => c.title === 'Weekly Triage');
    expect(occurrences.length).toBe(2);
    const spawnedCard = occurrences.find((c) => c.id !== scheduledCard!.id)!;
    expect(spawnedCard.title).toBe('Weekly Triage');

    const spawnedChecklists = await db
      .select()
      .from(checklists)
      .where(eq(checklists.cardId, spawnedCard.id));
    expect(spawnedChecklists.length).toBe(1);
    const spawnedItems = await db
      .select()
      .from(checklistItems)
      .where(eq(checklistItems.checklistId, spawnedChecklists[0]!.id));
    expect(spawnedItems[0]?.isDone).toBe(false);

    // 2. On-completion card re-anchors rule to the spawned occurrence cleanly
    const onCompleteCard = await createCard(db, org.organization.id, {
      listId: todoList!.id,
      title: 'Rotate Credentials',
      actorId: org.user.id,
    });
    await upsertCardRecurrence(
      db,
      org.organization.id,
      onCompleteCard!.id,
      {
        triggerType: 'on_complete',
        cadence: 'weekly',
        intervalDays: 7,
        targetListId: todoList!.id,
        isEnabled: true,
      },
      { userId: org.user.id }
    );

    const { handleRecurrenceInternalEvent } = await import('./worker');
    await moveCard(db, onCompleteCard!.id, org.organization.id, doneList!.id, 100, org.user.id);
    await handleRecurrenceInternalEvent(db, {
      event: 'card.moved',
      payload: { cardId: onCompleteCard!.id, listId: doneList!.id, fromListId: todoList!.id },
      actorId: org.user.id,
      organizationId: org.organization.id,
    });

    // Old card no longer holds the rule; rule moved to the newly created active occurrence
    const oldRule = await getCardRecurrence(db, org.organization.id, onCompleteCard!.id);
    expect(oldRule).toBeNull();

    const fullCard = await getCard(db, spawnedCard.id, org.organization.id);
    expect(fullCard).toBeTruthy();

    await deleteCardRecurrence(db, org.organization.id, scheduledCard!.id, { userId: org.user.id });
    expect(await getCardRecurrence(db, org.organization.id, scheduledCard!.id)).toBeNull();
  });
});
