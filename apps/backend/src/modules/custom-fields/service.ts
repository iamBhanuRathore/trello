import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, inArray, isNull, or } from 'drizzle-orm';
import {
  CreateCustomFieldSchema,
  MAX_CUSTOM_FIELDS_PER_SCOPE,
  UpdateCustomFieldSchema,
  validateCustomFieldValue,
  type CustomFieldDefinition,
  type CustomFieldOption,
  type CustomFieldValue,
} from '@boardly/shared-types';
import type { Database } from '../../db/index';
import {
  boards,
  cardCustomFieldValues,
  cards,
  customFieldDefinitions,
  lists,
} from '../../db/schema/index';
import { bumpBoardCache, bumpCardAndBoard } from '../../lib/cache';
import { eventBus } from '../../lib/event-bus';
import { resolveUserPermissions } from '../../lib/permissions-resolver';
import { requireCardAccess } from '../cards/access';
import { httpError } from '../organizations/service';

function normalizeOptions(
  rawOptions: Array<{ id?: string; label: string; color?: string }> | undefined
): CustomFieldOption[] {
  if (!rawOptions) return [];
  return rawOptions.map((o) => ({
    id: o.id?.trim() || randomUUID().slice(0, 8),
    label: o.label.trim(),
    color: o.color?.trim() || '#6366f1',
  }));
}

async function assertBoardInOrg(db: Database, organizationId: string, boardId: string) {
  const [board] = await db
    .select({ id: boards.id, organizationId: boards.organizationId })
    .from(boards)
    .where(
      and(
        eq(boards.id, boardId),
        eq(boards.organizationId, organizationId),
        isNull(boards.deletedAt)
      )
    )
    .limit(1);
  if (!board) throw httpError(404, 'Board not found');
  return board;
}

async function bumpBoardOrOrgBoardCaches(
  db: Database,
  organizationId: string,
  boardId: string | null
) {
  if (boardId) {
    await bumpBoardCache(boardId);
    return;
  }
  const orgBoards = await db
    .select({ id: boards.id })
    .from(boards)
    .where(and(eq(boards.organizationId, organizationId), isNull(boards.deletedAt)));
  await Promise.all(orgBoards.map((b) => bumpBoardCache(b.id)));
}

export function mapFieldDefinition(
  row: typeof customFieldDefinitions.$inferSelect
): CustomFieldDefinition {
  return {
    id: row.id,
    organizationId: row.organizationId,
    boardId: row.boardId ?? null,
    name: row.name,
    type: row.type,
    options: Array.isArray(row.options) ? row.options : [],
    showOnCard: row.showOnCard,
    position: row.position,
  };
}

export async function listBoardCustomFields(
  db: Database,
  organizationId: string,
  boardId: string
): Promise<CustomFieldDefinition[]> {
  await assertBoardInOrg(db, organizationId, boardId);
  const rows = await db
    .select()
    .from(customFieldDefinitions)
    .where(
      and(
        eq(customFieldDefinitions.organizationId, organizationId),
        isNull(customFieldDefinitions.deletedAt),
        or(eq(customFieldDefinitions.boardId, boardId), isNull(customFieldDefinitions.boardId))
      )
    )
    .orderBy(asc(customFieldDefinitions.position), asc(customFieldDefinitions.createdAt));
  return rows.map(mapFieldDefinition);
}

export async function createCustomFieldDefinition(
  db: Database,
  organizationId: string,
  boardId: string,
  rawInput: unknown,
  actor: { userId: string; isPlatformAdmin?: boolean }
) {
  await assertBoardInOrg(db, organizationId, boardId);

  const parsed = CreateCustomFieldSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw httpError(400, parsed.error.issues[0]?.message ?? 'Invalid custom field definition');
  }
  const input = parsed.data;

  if (input.scope === 'org' && !actor.isPlatformAdmin) {
    const perms = await resolveUserPermissions(db, actor.userId, organizationId);
    if (!perms.has('org.update')) {
      throw httpError(
        403,
        'Forbidden — org.update is required for organization-wide custom fields'
      );
    }
  }

  const options = input.type === 'dropdown' ? normalizeOptions(input.options) : [];
  if (input.type === 'dropdown' && options.length === 0) {
    throw httpError(400, 'Dropdown custom fields require at least one option');
  }

  const targetBoardId = input.scope === 'org' ? null : boardId;
  const scopeFilter = targetBoardId
    ? eq(customFieldDefinitions.boardId, targetBoardId)
    : isNull(customFieldDefinitions.boardId);

  const [existingCount] = await db
    .select({ value: count() })
    .from(customFieldDefinitions)
    .where(
      and(
        eq(customFieldDefinitions.organizationId, organizationId),
        isNull(customFieldDefinitions.deletedAt),
        scopeFilter
      )
    );

  if ((existingCount?.value ?? 0) >= MAX_CUSTOM_FIELDS_PER_SCOPE) {
    throw httpError(
      422,
      `Maximum of ${MAX_CUSTOM_FIELDS_PER_SCOPE} active custom fields allowed per scope`
    );
  }

  const [created] = await db
    .insert(customFieldDefinitions)
    .values({
      organizationId,
      boardId: targetBoardId,
      name: input.name,
      type: input.type,
      options,
      showOnCard: input.showOnCard,
      position: existingCount?.value ?? 0,
      createdBy: actor.userId,
    })
    .returning();

  await bumpBoardOrOrgBoardCaches(db, organizationId, targetBoardId);
  return mapFieldDefinition(created!);
}

export async function updateCustomFieldDefinition(
  db: Database,
  organizationId: string,
  fieldId: string,
  rawInput: unknown,
  actor: { userId: string; isPlatformAdmin?: boolean }
) {
  const [existing] = await db
    .select()
    .from(customFieldDefinitions)
    .where(
      and(
        eq(customFieldDefinitions.id, fieldId),
        eq(customFieldDefinitions.organizationId, organizationId),
        isNull(customFieldDefinitions.deletedAt)
      )
    )
    .limit(1);

  if (!existing) throw httpError(404, 'Custom field not found');

  if (existing.boardId === null && !actor.isPlatformAdmin) {
    const perms = await resolveUserPermissions(db, actor.userId, organizationId);
    if (!perms.has('org.update')) {
      throw httpError(403, 'Forbidden — org.update is required to edit organization-wide fields');
    }
  }

  const parsed = UpdateCustomFieldSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw httpError(400, parsed.error.issues[0]?.message ?? 'Invalid custom field update');
  }
  const input = parsed.data;

  let nextOptions = existing.options;
  if (input.options !== undefined && existing.type === 'dropdown') {
    nextOptions = normalizeOptions(input.options);
    if (nextOptions.length === 0) {
      throw httpError(400, 'Dropdown custom fields require at least one option');
    }
  }

  const [updated] = await db
    .update(customFieldDefinitions)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.showOnCard !== undefined ? { showOnCard: input.showOnCard } : {}),
      ...(input.position !== undefined ? { position: input.position } : {}),
      options: nextOptions,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(customFieldDefinitions.id, existing.id),
        eq(customFieldDefinitions.organizationId, organizationId)
      )
    )
    .returning();

  await bumpBoardOrOrgBoardCaches(db, organizationId, existing.boardId);
  return mapFieldDefinition(updated!);
}

export async function deleteCustomFieldDefinition(
  db: Database,
  organizationId: string,
  fieldId: string,
  actor: { userId: string; isPlatformAdmin?: boolean }
) {
  const [existing] = await db
    .select()
    .from(customFieldDefinitions)
    .where(
      and(
        eq(customFieldDefinitions.id, fieldId),
        eq(customFieldDefinitions.organizationId, organizationId),
        isNull(customFieldDefinitions.deletedAt)
      )
    )
    .limit(1);

  if (!existing) throw httpError(404, 'Custom field not found');

  if (existing.boardId === null && !actor.isPlatformAdmin) {
    const perms = await resolveUserPermissions(db, actor.userId, organizationId);
    if (!perms.has('org.update')) {
      throw httpError(
        403,
        'Forbidden — org.update is required to delete organization-wide custom fields'
      );
    }
  }

  await db
    .update(customFieldDefinitions)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(customFieldDefinitions.id, existing.id),
        eq(customFieldDefinitions.organizationId, organizationId)
      )
    );

  await bumpBoardOrOrgBoardCaches(db, organizationId, existing.boardId);
  return { success: true };
}

export async function getCardCustomFieldValuesMap(
  db: Database,
  organizationId: string,
  cardIds: string[]
): Promise<Map<string, Record<string, CustomFieldValue>>> {
  const result = new Map<string, Record<string, CustomFieldValue>>();
  if (cardIds.length === 0) return result;

  const rows = await db
    .select({
      cardId: cardCustomFieldValues.cardId,
      fieldId: cardCustomFieldValues.fieldId,
      value: cardCustomFieldValues.value,
    })
    .from(cardCustomFieldValues)
    .where(
      and(
        eq(cardCustomFieldValues.organizationId, organizationId),
        inArray(cardCustomFieldValues.cardId, cardIds)
      )
    );

  for (const r of rows) {
    if (r.value === null || r.value === undefined) continue;
    const map = result.get(r.cardId) ?? {};
    map[r.fieldId] = r.value;
    result.set(r.cardId, map);
  }
  return result;
}

export async function setCardCustomFields(
  db: Database,
  organizationId: string,
  cardId: string,
  valuesInput: Record<string, unknown>,
  actor: { userId: string; isPlatformAdmin?: boolean }
) {
  const [cardRow] = await db
    .select({
      id: cards.id,
      organizationId: cards.organizationId,
      boardId: lists.boardId,
      isPrivate: cards.isPrivate,
      createdBy: cards.createdBy,
    })
    .from(cards)
    .innerJoin(lists, eq(lists.id, cards.listId))
    .where(
      and(eq(cards.id, cardId), eq(cards.organizationId, organizationId), isNull(cards.deletedAt))
    )
    .limit(1);

  if (!cardRow) throw httpError(404, 'Card not found');

  await requireCardAccess(db, cardRow, actor.userId, actor.isPlatformAdmin);

  const defs = await listBoardCustomFields(db, organizationId, cardRow.boardId);
  const defsById = new Map(defs.map((d) => [d.id, d]));

  const normalizedUpdates: Array<{ fieldId: string; value: CustomFieldValue }> = [];
  for (const [fieldId, rawVal] of Object.entries(valuesInput)) {
    const def = defsById.get(fieldId);
    if (!def) {
      throw httpError(404, `Custom field ${fieldId} not found on this board`);
    }
    const checked = validateCustomFieldValue(def, rawVal);
    if (!checked.ok) {
      throw httpError(422, checked.error);
    }
    normalizedUpdates.push({ fieldId, value: checked.value });
  }

  await db.transaction(async (tx) => {
    const now = new Date();
    for (const item of normalizedUpdates) {
      if (item.value === null) {
        await tx
          .delete(cardCustomFieldValues)
          .where(
            and(
              eq(cardCustomFieldValues.organizationId, organizationId),
              eq(cardCustomFieldValues.cardId, cardRow.id),
              eq(cardCustomFieldValues.fieldId, item.fieldId)
            )
          );
      } else {
        await tx
          .insert(cardCustomFieldValues)
          .values({
            organizationId,
            cardId: cardRow.id,
            fieldId: item.fieldId,
            value: item.value,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [cardCustomFieldValues.cardId, cardCustomFieldValues.fieldId],
            set: { value: item.value, updatedAt: now },
          });
      }
    }
    await tx.update(cards).set({ updatedAt: now }).where(eq(cards.id, cardRow.id));
  });

  await bumpCardAndBoard(cardRow.id, cardRow.boardId);
  eventBus.emit('internal', {
    event: 'card.updated',
    payload: { cardId: cardRow.id, boardId: cardRow.boardId, changes: ['customFields'] },
    actorId: actor.userId,
    organizationId,
  });

  const valueMap = await getCardCustomFieldValuesMap(db, organizationId, [cardRow.id]);
  return {
    customFields: valueMap.get(cardRow.id) ?? {},
    customFieldDefinitions: defs,
  };
}
