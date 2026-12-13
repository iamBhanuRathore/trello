import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '../../db/schema/index';
import type { Database } from '../../db/index';
import { signUp } from '../auth/service';
import { deleteTestOrg, deleteTestUser, uniqueTestEmail, uniqueTestSlug } from '../../test-utils';
import { createProject } from '../projects/service';
import { createBoard } from '../boards/service';
import { createList } from '../lists/service';
import { createCard } from '../cards/service';
import {
  createDocument,
  listProjectDocuments,
  getDocument,
  updateDocument,
  deleteDocument,
  linkCardToDocument,
  unlinkCardFromDocument,
} from './service';
import { docRoomManager } from './crdt';
import { handleDocSocketAction, handleDocDisconnect } from './docs.gateway';
import * as Y from 'yjs';

const TEST_DB_URL =
  process.env['DATABASE_TEST_URL'] ??
  'postgresql://boardly:boardly_test@localhost:5433/boardly_test';

describe('Docs & Wiki Service', () => {
  let client: ReturnType<typeof postgres>;
  let db: Database;
  let orgId: string;
  let userEmail: string;
  let userId: string;
  let projectId: string;
  let boardId: string;
  let listId: string;
  let cardId: string;
  let docId: string;

  beforeAll(async () => {
    client = postgres(TEST_DB_URL, { max: 1 });
    db = drizzle(client, { schema }) as unknown as Database;

    const email = uniqueTestEmail('docs');
    userEmail = email;
    const slug = uniqueTestSlug('docs-org');

    const { user, organization } = await signUp(db, {
      name: 'Docs Admin',
      email,
      password: 'pass',
      orgName: 'Docs Org',
      orgSlug: slug,
    });
    orgId = organization.id;
    userId = user.id;

    const [workspace] = await db
      .insert(schema.workspaces)
      .values({ organizationId: orgId, name: 'Docs WS' })
      .returning();

    const project = await createProject(db, {
      organizationId: orgId,
      workspaceId: workspace!.id,
      name: 'Docs Project',
    });
    projectId = project!.id;

    const board = await createBoard(db, {
      organizationId: orgId,
      projectId,
      name: 'Docs Board',
    });
    boardId = board!.id;

    const list = await createList(db, orgId, {
      boardId,
      name: 'Tasks',
      position: 1,
    });
    listId = list!.id;

    const card = await createCard(db, orgId, {
      listId,
      title: 'Task for RFC',
      position: 1,
    });
    cardId = card!.id;
  });

  afterAll(async () => {
    await deleteTestOrg(db, orgId);
    await deleteTestUser(db, userEmail);
    await client.end();
  });

  it('should create a project document', async () => {
    const doc = await createDocument(db, orgId, projectId, userId, {
      title: 'Architecture RFC & Specs',
      content: '# Architecture\n\nThis is the core specification.',
    });

    expect(doc.id).toBeDefined();
    expect(doc.title).toBe('Architecture RFC & Specs');
    expect(doc.content).toContain('This is the core specification');
    expect(doc.slug).toContain('architecture-rfc-specs');
    docId = doc.id;
  });

  it('should list project documents', async () => {
    const docs = await listProjectDocuments(db, orgId, projectId);
    expect(docs.length).toBe(1);
    expect(docs[0]!.title).toBe('Architecture RFC & Specs');
    expect(docs[0]!.author.name).toBe('Docs Admin');
  });

  it('should link a task card to the document and retrieve with linked cards', async () => {
    await linkCardToDocument(db, orgId, docId, cardId);

    const doc = await getDocument(db, orgId, docId);
    expect(doc.id).toBe(docId);
    expect(doc.linkedCards.length).toBe(1);
    expect(doc.linkedCards[0]!.title).toBe('Task for RFC');
    expect(doc.linkedCards[0]!.boardName).toBe('Docs Board');
  });

  it('should update document title and content', async () => {
    const updated = await updateDocument(db, orgId, docId, {
      title: 'Architecture RFC v2',
      content: '# Architecture v2\n\nUpdated RFC.',
    });

    expect(updated!.title).toBe('Architecture RFC v2');
    expect(updated!.content).toBe('# Architecture v2\n\nUpdated RFC.');
  });

  it('should unlink card from document', async () => {
    await unlinkCardFromDocument(db, orgId, docId, cardId);
    const doc = await getDocument(db, orgId, docId);
    expect(doc.linkedCards.length).toBe(0);
  });

  it('should persist Yjs CRDT state on room flush and enforce gateway org/permission isolation', async () => {
    const crdtDoc = await createDocument(db, orgId, projectId, userId, {
      title: 'CRDT Spec',
      content: '# Initial Heading\n\nLegacy paragraph',
    });

    const sent: any[] = [];
    const ownerWs = {
      data: { userId, organizationId: orgId, subscribedDocs: new Map() },
      send: (msg: any) => sent.push(msg),
      subscribe: () => {},
      unsubscribe: () => {},
    };

    await handleDocSocketAction(
      ownerWs,
      { action: 'doc:join', docId: crdtDoc.id, clientId: 101 },
      db
    );
    const syncStep2 = sent.find((m) => m.type === 'doc:sync_step2');
    expect(syncStep2).toBeDefined();
    expect(syncStep2.payload.readOnly).toBe(false);

    // Apply a concurrent edit from a client Y.Doc and flush to Postgres.
    const clientDoc = new Y.Doc();
    Y.applyUpdate(clientDoc, new Uint8Array(Buffer.from(syncStep2.payload.update, 'base64')));
    const frag = clientDoc.getXmlFragment('default');
    const p = new Y.XmlElement('paragraph');
    p.insert(0, [new Y.XmlText('Live CRDT edit')]);
    frag.insert(frag.length, [p]);
    const updateB64 = Buffer.from(Y.encodeStateAsUpdate(clientDoc)).toString('base64');

    await handleDocSocketAction(
      ownerWs,
      { action: 'doc:sync_update', docId: crdtDoc.id, update: updateB64, clientId: 101 },
      db
    );
    await docRoomManager.flushRoom(db, crdtDoc.id);

    const updated = await getDocument(db, orgId, crdtDoc.id);
    expect(updated.content).toContain('Live CRDT edit');

    // Foreign organization socket must get NOT_FOUND (tenant isolation).
    const foreignSent: any[] = [];
    const foreignWs = {
      data: { userId, organizationId: '00000000-0000-0000-0000-000000000000' },
      send: (msg: any) => foreignSent.push(msg),
      close: () => {},
    };
    await handleDocSocketAction(foreignWs, { action: 'doc:join', docId: crdtDoc.id }, db);
    expect(foreignSent.some((m) => m.type === 'error')).toBe(true);

    await handleDocDisconnect(ownerWs, db);
    clientDoc.destroy();
    await deleteDocument(db, orgId, crdtDoc.id);
  });

  it('should delete a document', async () => {
    const deleted = await deleteDocument(db, orgId, docId);
    expect(deleted!.id).toBe(docId);

    const docs = await listProjectDocuments(db, orgId, projectId);
    expect(docs.length).toBe(0);
  });
});
