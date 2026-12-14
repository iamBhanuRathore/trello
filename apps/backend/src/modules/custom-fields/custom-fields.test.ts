/**
 * DB integration tests for Custom Field Definitions & Card Values.
 * Runs against PostgreSQL test DB (`DATABASE_TEST_URL`, :5433 in CI).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '../../db/schema/index';
import type { Database } from '../../db/index';
import { signUp } from '../auth/service';
import { createWorkspace } from '../workspaces/service';
import { createProject } from '../projects/service';
import { createBoard, getBoardFull } from '../boards/service';
import { createList } from '../lists/service';
import { createCard, getCard } from '../cards/service';
import {
  createCustomFieldDefinition,
  listBoardCustomFields,
  setCardCustomFields,
  deleteCustomFieldDefinition,
} from './service';
import {
  deleteTestOrg,
  deleteTestUser,
  deleteTestUserTokens,
  uniqueTestEmail,
  uniqueTestSlug,
} from '../../test-utils';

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

beforeEach(async () => {
  while (createdOrgIds.length) {
    const id = createdOrgIds.pop()!;
    await deleteTestOrg(db, id);
  }
});

describe('custom fields lifecycle & tenant isolation', () => {
  it('creates board definitions, sets validated values, enriches getBoardFull & getCard, and enforces org isolation', async () => {
    const email1 = uniqueTestEmail('cf-org1');
    const email2 = uniqueTestEmail('cf-org2');
    createdEmails.push(email1, email2);

    const org1 = await signUp(db, {
      name: 'Owner 1',
      email: email1,
      password: 'Password123!',
      orgName: 'CF Org 1',
      orgSlug: uniqueTestSlug('cf-org1'),
    });
    createdOrgIds.push(org1.organization.id);

    const org2 = await signUp(db, {
      name: 'Owner 2',
      email: email2,
      password: 'Password123!',
      orgName: 'CF Org 2',
      orgSlug: uniqueTestSlug('cf-org2'),
    });
    createdOrgIds.push(org2.organization.id);

    const ws = await createWorkspace(db, {
      organizationId: org1.organization.id,
      name: 'Eng WS',
    });
    const proj = await createProject(db, {
      organizationId: org1.organization.id,
      workspaceId: ws!.id,
      name: 'Core',
      key: 'COR',
    });
    const board = await createBoard(db, {
      organizationId: org1.organization.id,
      projectId: proj!.id,
      name: 'Sprint',
    });
    const list = await createList(db, org1.organization.id, { boardId: board!.id, name: 'Todo' });
    const card = await createCard(db, org1.organization.id, {
      listId: list!.id,
      title: 'Ship CF',
      actorId: org1.user.id,
    });

    const severity = await createCustomFieldDefinition(
      db,
      org1.organization.id,
      board!.id,
      {
        name: 'Severity',
        type: 'dropdown',
        showOnCard: true,
        options: [
          { label: 'High', color: '#ef4444' },
          { label: 'Low', color: '#22c55e' },
        ],
      },
      { userId: org1.user.id }
    );

    const listed = await listBoardCustomFields(db, org1.organization.id, board!.id);
    expect(listed.some((d) => d.id === severity.id)).toBe(true);

    // Cross-org access fails closed (404)
    await expect(listBoardCustomFields(db, org2.organization.id, board!.id)).rejects.toMatchObject({
      status: 404,
    });

    // Invalid option ID rejected with 422
    await expect(
      setCardCustomFields(
        db,
        org1.organization.id,
        card!.id,
        { [severity.id]: 'nonexistent' },
        { userId: org1.user.id }
      )
    ).rejects.toMatchObject({ status: 422 });

    const optionId = severity.options[0]!.id;
    const saved = await setCardCustomFields(
      db,
      org1.organization.id,
      card!.id,
      { [severity.id]: optionId },
      { userId: org1.user.id }
    );
    expect(saved.customFields[severity.id]).toBe(optionId);

    const fullBoard = await getBoardFull(db, board!.id, org1.organization.id);
    expect(fullBoard.customFieldDefinitions.some((d) => d.id === severity.id)).toBe(true);
    expect(fullBoard.lists[0]!.cards[0]!.customFields[severity.id]).toBe(optionId);

    const loadedCard = await getCard(db, card!.id, org1.organization.id, { userId: org1.user.id });
    expect((loadedCard as any).customFields[severity.id]).toBe(optionId);

    await deleteCustomFieldDefinition(db, org1.organization.id, severity.id, {
      userId: org1.user.id,
    });
    const afterDelete = await listBoardCustomFields(db, org1.organization.id, board!.id);
    expect(afterDelete.some((d) => d.id === severity.id)).toBe(false);
  });
});
