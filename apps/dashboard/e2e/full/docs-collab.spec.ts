import { test, expect } from '@playwright/test';
import { apiSignIn, authHeaders, loginAs, API_URL, PERSONAS } from '../helpers';

test.describe('Collaborative CRDT Docs (4.4)', () => {
  test('two simultaneous users sync text, carets, embeds, sandbox code runner, and persist across reload', async ({
    browser,
    request,
  }) => {
    test.setTimeout(120_000);

    const { accessToken } = await apiSignIn(request, PERSONAS.owner.email);
    const treeRes = await request.get(`${API_URL}/workspaces/tree`, {
      headers: authHeaders(accessToken),
    });
    expect(treeRes.ok()).toBe(true);
    const tree = await treeRes.json();
    const projectId: string | undefined = tree?.[0]?.projects?.[0]?.id;
    expect(projectId, 'seeded project exists').toBeTruthy();

    const docTitle = `CRDT E2E ${Date.now().toString(36)}`;
    const createRes = await request.post(`${API_URL}/projects/${projectId}/docs`, {
      headers: authHeaders(accessToken),
      data: { title: docTitle, content: '# E2E Seed\n\nInitial line' },
    });
    expect(createRes.ok(), 'doc created').toBe(true);
    const createdDoc = await createRes.json();

    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    try {
      await Promise.all([loginAs(pageA, 'owner'), loginAs(pageB, 'admin')]);

      await Promise.all([
        pageA.goto(`/projects/${projectId}/docs`),
        pageB.goto(`/projects/${projectId}/docs`),
      ]);

      await pageA.getByRole('button', { name: new RegExp(docTitle) }).click();
      await pageB.getByRole('button', { name: new RegExp(docTitle) }).click();

      const editorA = pageA.getByTestId('collaborative-doc-editor');
      const editorB = pageB.getByTestId('collaborative-doc-editor');

      await expect(pageA.getByTestId('doc-sync-status')).toHaveText(/Live · Saved/, {
        timeout: 15000,
      });
      await expect(pageB.getByTestId('doc-sync-status')).toHaveText(/Live · Saved/, {
        timeout: 15000,
      });

      // Seeded legacy markdown hydrated once without duplication.
      await expect(editorA).toContainText('Initial line');
      await expect(editorB).toContainText('Initial line');

      // Collaborator presence badge visible across contexts.
      await expect(
        pageB.getByLabel('Active document collaborators').locator('[title*="Alex Vance"]')
      ).toBeVisible({ timeout: 10000 });

      // User A types -> User B sees live text + Alex's caret label.
      await editorA.click();
      await pageA.keyboard.press('End');
      await pageA.keyboard.press('Enter');
      await pageA.keyboard.type('Synced from Alex', { delay: 15 });

      await expect(editorB).toContainText('Synced from Alex', { timeout: 10000 });
      await expect(
        pageB.locator('.collaboration-carets__label', { hasText: 'Alex Vance' })
      ).toBeVisible({
        timeout: 10000,
      });

      // User B types concurrently -> User A sees it live.
      await editorB.click();
      await pageB.keyboard.press('End');
      await pageB.keyboard.press('Enter');
      await pageB.keyboard.type('Confirmed by Elena', { delay: 15 });
      await expect(editorA).toContainText('Confirmed by Elena', { timeout: 10000 });

      // Insert Mermaid Diagram block -> renders SVG on both clients.
      await pageA.getByRole('button', { name: /Insert Block/i }).click();
      await pageA.getByRole('option', { name: /Mermaid Diagram/i }).click();
      await expect(pageA.getByTestId('diagram-preview').locator('svg')).toBeVisible({
        timeout: 15000,
      });
      await expect(pageB.getByTestId('diagram-preview').locator('svg')).toBeVisible({
        timeout: 15000,
      });

      // Insert Code Runner block -> runs sandboxed JS and blocks parent access.
      await pageA.getByRole('button', { name: /Insert Block/i }).click();
      await pageA.getByRole('option', { name: /Code Runner/i }).click();
      const runnerA = pageA.getByTestId('code-runner-block');
      await expect(runnerA).toBeVisible({ timeout: 10000 });
      const runnerInput = runnerA.getByLabel('JavaScript code runner source');
      await runnerInput.fill(
        'try { void parent.document; console.log("LEAK"); } catch { console.log("ISOLATED"); }\nconsole.log(21 * 2);'
      );
      await runnerA.getByRole('button', { name: /^Run$/i }).click();
      await expect(runnerA.getByTestId('code-runner-output')).toContainText('ISOLATED', {
        timeout: 10000,
      });
      await expect(runnerA.getByTestId('code-runner-output')).toContainText('42');
      await expect(runnerA.getByTestId('code-runner-output')).not.toContainText('LEAK');

      // Insert Live Task Card embed -> pick first card -> verifies link & live card view.
      await pageA.getByRole('button', { name: /Insert Block/i }).click();
      await pageA.getByRole('option', { name: /Live Task Card/i }).click();
      const cardBlockA = pageA.getByTestId('card-embed-block');
      await expect(cardBlockA).toBeVisible({ timeout: 10000 });
      const cardOption = cardBlockA.locator('button:not([title="Remove card block"])').first();
      await expect(cardOption).toBeVisible({ timeout: 10000 });
      await cardOption.click();
      await expect(cardBlockA.getByRole('link', { name: /^Open$/ })).toBeVisible({
        timeout: 10000,
      });

      // Insert Live Board Snapshot embed -> pick first board -> verifies column snapshot.
      await pageA.getByRole('button', { name: /Insert Block/i }).click();
      await pageA.getByRole('option', { name: /Live Board Snapshot/i }).click();
      const boardBlockA = pageA.getByTestId('board-embed-block');
      await expect(boardBlockA).toBeVisible({ timeout: 10000 });
      const boardOption = boardBlockA.locator('button:not([title="Remove board block"])').first();
      await expect(boardOption).toBeVisible({ timeout: 10000 });
      await boardOption.click();
      await expect(boardBlockA.getByRole('link', { name: /Open Board/i })).toBeVisible({
        timeout: 10000,
      });

      // Wait for debounced DB flush (> 1.5s) then reload Page A and assert full CRDT persistence.
      await pageA.waitForTimeout(2200);
      await pageA.reload();
      await pageA.getByRole('button', { name: new RegExp(docTitle) }).click();
      await expect(pageA.getByTestId('collaborative-doc-editor')).toContainText(
        'Synced from Alex',
        {
          timeout: 15000,
        }
      );
      await expect(pageA.getByTestId('collaborative-doc-editor')).toContainText(
        'Confirmed by Elena'
      );
      await expect(pageA.getByTestId('diagram-embed-block')).toBeVisible();
      await expect(pageA.getByTestId('code-runner-block')).toBeVisible();

      // Responsive check at 820px and 390px.
      for (const width of [820, 390]) {
        await pageA.setViewportSize({ width, height: 844 });
        const overflow = await pageA.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `no horizontal overflow at ${width}px`).toBe(false);
      }
    } finally {
      await ctxA.close();
      await ctxB.close();
      await request.delete(`${API_URL}/docs/${createdDoc.id}`, {
        headers: authHeaders(accessToken),
      });
    }
  });

  test('viewer opens doc in read-only mode', async ({ browser, request }) => {
    const { accessToken } = await apiSignIn(request, PERSONAS.owner.email);
    const treeRes = await request.get(`${API_URL}/workspaces/tree`, {
      headers: authHeaders(accessToken),
    });
    const tree = await treeRes.json();
    const projectId: string = tree[0].projects[0].id;

    const docTitle = `RO Doc ${Date.now().toString(36)}`;
    const createRes = await request.post(`${API_URL}/projects/${projectId}/docs`, {
      headers: authHeaders(accessToken),
      data: { title: docTitle, content: 'Read only content' },
    });
    const createdDoc = await createRes.json();

    const ctxViewer = await browser.newContext();
    const pageViewer = await ctxViewer.newPage();
    try {
      await loginAs(pageViewer, 'viewer');
      await pageViewer.goto(`/projects/${projectId}/docs`);
      await pageViewer.getByRole('button', { name: new RegExp(docTitle) }).click();
      await expect(pageViewer.getByTestId('doc-sync-status')).toHaveText(/Read-only/, {
        timeout: 15000,
      });
      await expect(pageViewer.getByTestId('collaborative-doc-editor')).toHaveAttribute(
        'contenteditable',
        'false'
      );
    } finally {
      await ctxViewer.close();
      await request.delete(`${API_URL}/docs/${createdDoc.id}`, {
        headers: authHeaders(accessToken),
      });
    }
  });
});
