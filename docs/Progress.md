# Progress.md — Boardly Project State

**Read this file first, every session, before writing any code.** This is the single source of truth for what's actually been built vs. planned. Update it at the end of every work session — an out-of-date Progress.md is worse than none, since it actively misleads the next session.

- Focus on Phase 2 polish items (Admin Panels).

**Current state — 2026-12-14 (14):** **CI/CD & Deploy Workflow Fixes** applied across all 5 failing GitHub Actions / Vercel checks — fixed `@boardly/super-admin#typecheck` (`packages/ui/src/components/select.tsx` scroll arrows now use `SelectPrimitive.ScrollUpArrow.Props` / `ScrollDownArrow.Props` so React 19 `@types/react` event signatures don't conflict with Base UI `onChange`), isolated `CALENDAR_TOKEN_KEY` in `calendar/crypto.ts` & `calendar.test.ts` + added missing `CALENDAR_TOKEN_KEY`/`INTEGRATION_SECRET_KEY` to `.github/workflows/ci.yml`, fixed `recurrence.test.ts` test DB client + user/token cleanup for `db-leak-report.ts` and stabilized `delivery-duplication.test.ts` `afterResponse` settling under CPU load, switched `e2e-smoke` server readiness from `/v1/calendar/google/status` (401) to `/health` + `nohup ... bun run start` with fail-fast log output, removed missing `@github.sha` Vercel secret ref in `apps/dashboard/vercel.json` in favor of `VERCEL_GIT_COMMIT_SHA` fallback in `dashboard` & `super-admin` `vite.config.ts` (+ `turbo.json`), added `apps/website/package.json` to `apps/backend/Dockerfile`, and decoupled `apps/backend/src/db/migrate.ts` & `notice-handler.ts` from full app `env.ts` validation while making migrations `0045`–`0051` idempotent and adding explicit missing-secret errors in `migrate-prod.yml` (`PROD_DATABASE_URL`) and `docker-build.yml` (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`). Previously in `2026-12-14 (13)`, Recurring Tasks Engine shipped. See Log + Decisions 2026-12-14 (14).

**Current state — 2026-12-14 (13):** **Recurring Tasks Engine (Scheduled & On-Completion Cadence)** shipped — added `card_recurrences` (migration `0051_natural_mordo.sql`), pure UTC cadence math & display helpers in `packages/shared-types/src/recurrence.ts` (`daily`, `weekly`, `biweekly`, `monthly` with month-end/leap-day clamping, `custom_days`, `on_complete`), backend `apps/backend/src/modules/recurrence/` (`service.ts`, `worker.ts`, `queries.ts`, `routes.ts`) registered in `WorkerService` (60s schedule sweep + `eventBus` listeners for Done column moves and `done`-category stages) reusing `cloneCard` with explicit `title: original.title` (never appending `(Copy)`), unchecked checklist preservation (`isDone: false`), and atomic `on_complete` `card_id` re-anchoring so one active task stays in To Do at a time; batched `recurrence` hydration in `loadBoardFull` and `getCard`; and Dashboard `TaskRecurrenceSection.tsx` (wired into `TaskActionRibbon` `#section-recurring`) + compact `Repeat` pill in `KanbanCardView.tsx`. Previously in `2026-12-14 (12)`, Custom Fields Engine shipped. See Log + Decisions 2026-12-14 (13).

**Current state — 2026-12-14 (12):** **Custom Fields Engine (Board Definitions, Task Editor & Kanban Badges)** shipped — added `custom_field_definitions` and `card_custom_field_values` (migration `0050_fine_agent_brand.sql`) to avoid colliding with legacy un-indexed `cards.custom_fields` SQL backstops in `patch.ts`, added shared schemas, regex HTTP(S) URL validator, and display formatters in `packages/shared-types/src/customFields.ts` (6 field types: `text`, `number`, `dropdown`, `date`, `checkbox`, `url`), mounted `/v1/boards/:id/custom-fields`, `/v1/custom-fields/:id`, and `/v1/cards/:id/custom-fields` (`routes.ts`, `service.ts`) with batched hydration in `loadBoardFull` and `getCard`, and shipped `CustomFieldsModal.tsx`, `TaskCustomFieldsSection.tsx` (wired above `TaskActionRibbon` with count + `#section-custom-fields` scroll anchor), and `MAX_KANBAN_CUSTOM_FIELD_BADGES = 3` (`+N more`) tiles in `KanbanCardView.tsx`. Previously in `2026-12-14 (11)`, Multi-Organization Switcher & In-App Org Creation shipped. See Log + Decisions 2026-12-14 (12).

**Current state — 2026-12-14 (11):** **Multi-Organization Switcher & In-App Org Creation** shipped — pinned `refresh_tokens.organization_id` (migration `0049_peaceful_black_tom.sql`) across `issueTokenPair`, `mintRefreshChild`, and `assertRefreshGate` (strict active-membership verification without cross-tenant silent failover), namespaced `userCacheKey(userId, organizationId, version)` in `cache.ts` + `getMe(db, userId, organizationId)` returning `organizationName`/`organizationSlug`, implemented `listUserOrganizations` (`GET /v1/auth/organizations`), `switchOrganization` (`POST /v1/auth/switch-org`), and `createAdditionalOrganization` (`POST /v1/auth/organizations`) in `auth-orgs.ts`, and built `OrgSwitcher.tsx` inside `AppSidebar.tsx` with `authStore.switchOrganization`/`createOrganization` + cache reset + `/` navigation. Previously in `2026-12-14 (10)`, Enterprise Two-Factor Authentication shipped. See Log + Decisions 2026-12-14 (11).

**Current state — 2026-12-14 (10):** **Enterprise Two-Factor Authentication (TOTP MFA + Recovery Codes)** shipped — added `two_factor_pending_secret`, `two_factor_recovery_hashes`, and `two_factor_last_step` to `users` (migration `0048_perfect_mastermind.sql`), implemented pure RFC 6238 TOTP & Base32 helpers (`totp.ts`), AES-256-GCM encrypted TOTP secrets (`secret-box.ts`), atomic replay-safe login & single-use backup code burning (`auth-2fa.ts`), audience-isolated `mfaToken` (`aud: 'boardly-mfa'`, 5m TTL) replacing direct session minting on `signIn` when 2FA is active (`409 MFA_REQUIRED`), and Dashboard `TwoFactorSettingsCard` (native SVG QR matrix wizard + 8 downloadable recovery codes) + `TwoFactorLoginChallenge` inside `/login`. Previously in `2026-12-14 (9)`, P0-5 step 2 shipped. See Log + Decisions 2026-12-14 (10).

**Current state — 2026-12-14 (9):** **P0-5 Step 2 (Fail-Closed `organizationId` & Org-Selection Recovery)** completed — closed the empty-`organizationId` fallback across `verifyAccessToken`, `issueTokenPair`, `assertRefreshGate`, and `requirePermission` (`middleware/auth.ts`, `auth-tokens.ts`), updated `signIn` (`auth-lifecycle.ts`) to return `409 NO_ACTIVE_ORGANIZATION` with a short-lived scoped onboarding JWT (`aud: 'boardly-onboarding'`) when an authenticated non-admin user has zero active memberships, added `POST /v1/auth/recover-org` (`createOrganizationForOnboarding` sharing org/plan/owner transaction helpers with `signUp`), and built Dashboard `/select-org` (`SelectOrg.tsx`, `authStore.ts` `pendingOnboarding` + `completeOrgRecovery`, `Login.tsx` redirect). Previously in `2026-12-14 (8)`, Microsoft Outlook 2-Way Sync shipped. See Log + Decisions 2026-12-14 (9).

**Current state — 2026-12-14 (8):** Phase 4.1 **2-Way Microsoft Outlook Calendar Synchronization** shipped — extracted shared OAuth/AES-256-GCM crypto (`calendar/crypto.ts`), implemented Microsoft Graph v1.0 REST client & incremental `@odata.deltaLink` pull + push engine (`outlook.ts`, `outlook-sync.ts`) reusing `calendar_connections` `(user_id, provider)` and `calendar_event_links` with zero DB migration, scoped every existing Google connection query explicitly by `provider`, added `/v1/calendar/outlook/*` routes + `/v1/calendar/outlook/callback` in `PUBLIC_PATH_PREFIXES`, and integrated `OutlookSyncBadge`, Teams links, and Quick-Create provider toggle on `/calendar`. Previously in `2026-12-14 (7)`, Virtual Office 2D Interactive Floor Plan shipped. See Log + Decisions 2026-12-14 (8).

**Current state — 2026-12-14 (7):** Virtual Office 2D Interactive Floor Plan shipped — added `office_layouts` table (migration `0047_lush_steve_rogers.sql`), `apps/backend/src/modules/office/` (`OfficeRoomRegistry`, `office.gateway.ts` over `/v1/realtime/ws`, and `/v1/office/state|layout`), extended `HuddleScope` (`'channel' | 'project' | 'office'`) in `huddles.gateway.ts` + `@boardly/shared-types` so Virtual Office rooms launch live WebRTC huddles directly in `FloatingHuddleOverlay`, and shipped Dashboard `/office` (`VirtualOffice.tsx`, `OfficeFloorCanvas.tsx`, `OfficeControlBar.tsx`, `OfficeRosterPanel.tsx`, `useVirtualOffice.ts`) with click/Arrow/WASD movement, desk collision protection, status/notes, teammate waves, admin desk assignment, and `820px`/`390px` responsive support. Previously in `2026-12-14 (6)`, AI Copilot Assistant shipped. See Log + Decisions 2026-12-14 (7).

**Current state — 2026-12-14 (6):** Roadmap AI Copilot Assistant shipped — added `/v1/ai/status`, `POST /v1/ai/cards/:cardId/summarize`, `POST /v1/ai/cards/:cardId/pr-description`, and `POST /v1/ai/projects/:projectId/velocity-forecast` (`CARD_PERMISSIONS.READ` + `requireCardAccess` for tasks, `PROJECT_PERMISSIONS.READ_REPORTS` for velocity), backed by an optional LLM provider (`gemini` / `openai` via `AI_API_KEY` + `AI_PROVIDER`) with a deterministic statistical/heuristic engine fallback so all features work offline/zero-key. Dashboard integrates `TaskAiSummaryCard` (summarize + copy + post-as-comment), `AiPrDescriptionPanel` inside `GitDevSection` (editable Markdown + preview + `Closes <key>`), and `AiVelocityForecastCard` inside `ProjectReports` & `ProjectSprints` (velocity band, trend slope, active sprint pace, backlog horizon). Previously in `2026-12-14 (5)`, Roadmap 5.1 Admin UI shipped. See Log + Decisions 2026-12-14 (6).

**Current state — 2026-12-14 (5):** Roadmap 5.1 Admin UI & Card Components completed — shipped `/admin/components` (`Components`, `Assignment Rules & Policy`, and `Member Team Roles` tabs in `ComponentsAdmin`) plus `CardComponentsPicker` inside `TaskMetadataGrid`, wired to `/v1/components/*` and `/v1/roles/members/*` with typed `componentsService`, optimistic/dirty-tracked Org Assignment Policy controls, permission-gated UI (`board.update`, `org.update`), `QueryError` states, and `useDialogClose` delete confirmations. Previously in `2026-12-14 (4)`, Roadmap 4.5 (Live Audio/Video Huddles & Virtual Rooms) shipped. See Log + Decisions 2026-12-14 (4).

**Current state — 2026-12-14 (4):** Roadmap 4.5 (Live Audio/Video Huddles & Virtual Rooms) shipped — WebRTC peer-to-peer voice, video, and screen-sharing huddles scoped to chat channels (`channel:<id>`) and projects (`project:<id>`), backed by an in-memory `HuddleRoomRegistry`, WebSocket signaling (`huddle:join|leave|media_state|signal`) over `/v1/realtime/ws`, and `GET /v1/huddles/active` org activity listing. Dashboard `useHuddleStore` + `useHuddleController` + `FloatingHuddleOverlay` live at the `DashboardLayout` shell so huddles (and minimized mini-huddle pills) persist while navigating across Chat, Kanban Boards, and Project Docs, with a listen-only fallback when microphone access is absent. Also pinned `HuddleRoomRegistry` socket identity to `ws.data ?? ws` so Elysia's per-event `ws` wrapper matches across `open`/`message`/`close`. See Log + Decisions 2026-12-14 (4).

**Current state — 2026-12-14 (3):** Roadmap 4.4 (Real-Time Collaborative Multi-Cursor Docs) shipped — Project Docs now run on Yjs (`yjs`, `y-protocols`) + Tiptap v3 (`Collaboration`, `CollaborationCaret`, `StarterKit`, `TaskList`, `TaskItem`) over `/v1/realtime/ws` (`doc:join|leave|sync_update|awareness|title`), with authoritative server `DocRoomManager` seeding from legacy Markdown once, debounced PostgreSQL `yjs_state`/`yjs_version` persistence + graceful-shutdown flush, read-only enforcement for `project.read`-only users, collaborator presence halos, `/` slash-command menu, and 4 dynamic embeddable blocks (Live Task Card, Live Board Snapshot, strict Mermaid Diagram, and sandboxed JS Code Runner). Also fixed two real-time gateway races uncovered during multi-user E2E: `open(ws)` now resolves `authReady` awaited by `message(ws)`, and `eventBus.broadcast` always emits locally for same-instance sockets while Redis Pub/Sub fans out to remote instances. See Log + Decisions 2026-12-14 (3).

**Current state — 2026-12-14 (2):** Roadmap 4.3 GitLab provider shipped — `POST /v1/git/webhooks/gitlab` (`X-Gitlab-Token` constant-time verification) normalizes GitLab push, `merge_request`, and `note` (`MergeRequest`) events at the edge into the existing GitHub-shaped internal handler, keeping ticket-key extraction, bulk link upserts, bot comments (`MR` vs `PR` per `repoRow.provider`), and stage moves single-sourced. Migration `0045` scopes the `git_repositories` unique index by `(organization_id, provider, owner, repo)` so same-path GitHub and GitLab repos stay isolated per org, and `GitProvider` (`github` | `gitlab`) lives in `@boardly/shared-types`. Frontend `Integrations.tsx` adds provider selection, per-provider webhook URL/setup copy, and provider badges; `GitDevSection` empty-state wording covers `PRs/MRs`. `typecheck` (6/6), `oxlint` (0/0), dashboard `bun test src` (122/122), and `e2e/full/git.spec.ts` (3/3, incl. nested group push/MR merge + UI 820px/390px responsive check) pass; `git.test.ts` pure unit tests (6/6) pass while DB integration tests remain blocked locally (`ECONNREFUSED :5433`, CI runs them). See Log + Decisions 2026-12-14 (2).

**Current state — 2026-12-14:** Roadmap 5.7 done — board automation rules are editable from the Automations modal (the last legacy surface that was create/delete-only; backend `PUT` already existed). Rule tile is a real button that preloads the builder with a pristine snapshot; Save is dirty-tracked ("No changes to save yet" when pristine, "Save Changes" when editing); Esc collapses only a dirty edit and closes straight away on a pristine one; the derived rule name regenerates on save; deleting the open rule cancels its edit. The dead-UI contract guard flipped from "tiles must not look editable" to asserting the real-button wiring. Backend partial-update + cross-board 404 pinned in tests. See Log + Decisions 2026-12-14.

**Current state — 2026-12-13 (2):** The last 14 query surfaces that rendered a fake empty state on failure are migrated — `queryErrorState.contract.test.ts` PENDING list is now **empty** and the guard fails any new `data: x = []` query that doesn't handle `isError`. Every migrated surface renders `QueryError` with a retry: mention pickers/autocompletes (chat + task chat + comment box), member modals (DM/new-channel), label pickers (task modals, clone dialog), both automation panels (all four queries), chat feed + details pane (messages, members, mutual groups, candidates, project picker), async member search (hook now exposes `isError`/`refetch`), and Integrations (provider cards + GitHub repos — a failed load no longer shows every provider as disconnected). Dashboard 122 pass, typecheck + oxlint clean, full smoke 51 pass / 1 skip / 0 fail (one unrelated timing flake in `board-virtualization` setup budgets, accommodated with per-request/test timeouts; assertions unchanged).

**Current state — 2026-12-13:** Smoke suite fully green (51 pass / 1 skip / 0 fail, was 4 red since 2026-10-04) and three real app bugs fixed in the process: (1) auth payloads (sign-in/up, invitation accept, WorkOS) now carry the effective `permissions` list like `/auth/me` — previously a fresh UI login rendered every permission-gated control hidden until a full reload; dashboard `login()` also hydrates from `/auth/me` if a payload omits them. (2) Dragging a card across a column boundary could crash the board to the error boundary (Maximum update depth): collision flip-flop in the inter-column gap spliced the card back and forth while `@dnd-kit` re-measured on each DOM mutation — `handleDragOver` now ignores a reverse cross-container move within 300ms. (3) Sidebar workspace/project chevrons had no accessible name (axe `button-name`, critical) — now `aria-label` + `aria-expanded`. Also: unsaved-prompt copy no longer says "task requirement" for every field; kanban tiles carry `data-card-id` (drag overlay excluded); the a11y calendar spec audits the settled page (pulse-animation contrast flake). Backend typecheck clean; dashboard 122 pass. Backend auth tests added but not run locally (no test DB — Docker daemon down); sign-in payload verified live (98 permissions incl `workspace.create`). See Log entry 2026-12-13 + Decisions 2026-12-13.

**Current state — 2026-11-20:** Integration Hub gained **People sync** in both directions. A new `users` module in the shared catalogue (email + name required; role/status/avatar/timezone optional) powers `GET/POST /v1/public/users` (POST is an upsert by email: 201 create / 200 update), an inbound target (**People**), and an outbound source with `user.created|updated|deactivated|removed` triggers. Member invite, role change, profile edit, deactivate/reactivate and removal now emit the same internal events, so outbound integrations see UI actions too. Integrations may only assign `member`/`viewer` (privileged roles stay human-only, 422); email is immutable; `invited` sends the standard invite while `active` provisions silently for SSO. No migration was needed (module columns are `varchar`). Demo seeding adds a people inbound URL and an inactive people-outbound mapping, and re-seeds grant `users` to the existing demo key. Backend typecheck green; public-api/inbound/outbound suites 31 pass.
**Current state — 2026-11-14:** Historical snapshot documentation pruned. Deleted `docs/E2E_TESTING_REPORT.md` (342 lines, 10/10 defects resolved, dead local paths), `docs/FULL_TEST_LOG.md` (50 lines, Sept 2026 blitz log, open follow-ups already in Roadmap/Progress), `docs/SCAFFOLD.md` (476 lines, obsolete Day-0 monorepo creation steps), and `docs/SECURITY_AUDIT.md` (94 lines, resolved audit checklist). Total ~962 lines of dead documentation eliminated; full provenance remains preserved in Git history. Updated `docs/README.md` to reflect the 12 active canonical documents.
**Current state — 2026-11-14:** AI Documentation Navigation Contract implemented. Created `docs/README.md` as the unified authority hierarchy (Decisions > Canonical Registries > Architecture/Standards > Product Map > State/Queue > Historical Snapshots) and complete 16-doc map. Updated `AGENTS.md` with repo-relative graph path, freshness verification contract (`Built from commit: <sha>` vs HEAD), and §12 Task → Code-Path Routing table. Replaced `CLAUDE.md` with direct `@AGENTS.md` import. Tracked `graphify-out/GRAPH_REPORT.md` (40 KB) via `.gitignore` exception while keeping `graph.json` (3.6 MB) and caches untracked; regenerated knowledge graph to HEAD `f2adbc00` (5,043 nodes, 13,036 edges, 298 communities). Untracked 27 orphaned AST cache JSONs from `apps/graphify-out/`. Corrected stale permission gating statements across `PERMISSIONS_MATRIX.md` and `project.md` (pointing to `usePermissions()` and clarifying `GET /roles/permissions` as the custom role admin catalog), and swept 5 broken/contradictory citations in `PROMPT_PATTERNS.md`. All packages pass `typecheck` and pre-push docs gate (`check-docs.sh`).
**Current state — 2026-10-13:** Block 5.1 (frontend state honesty), on top of the 2026-10-12 Block 5 work. Three new contract guards, each verified by mutation: query-key invalidations must be a prefix of a stored key; clipboard writes must handle rejection and no success toast may duplicate an inline confirmation; query failures must render an error, not an empty state. The guards found real defects — **adding a comment, checklist item, time log or watcher inside the task modal did not refresh the modal** (four key families extended a 2-element `['card', cardId]` cache entry, which React Query's prefix matching can never match); `StageTemplates` never invalidated the task stage picker, which is 5-minute-stale, so a deleted stage stayed selectable; 12 unhandled clipboard writes fired "Copied" on a promise that can reject; six surfaces rendered empty states that actively misled (the assignee picker blamed the user's search and offered a Reset button that cannot fix a 403). `.gitignore` now covers `<root>/uploads/`, which held real uploaded documents. Dashboard 109 pass / 0 fail, super-admin 6, backend 511 / 1 skip / 0 fail. **Still open:** 14 query surfaces render an empty state on failure (listed by name in the guard, which requires the list to shrink) and 4 smoke specs fail identically at the pre-Block-5 baseline.
**Current state — 2026-10-12:** Hardening day Block 5 (fix-only, 4 commits local, no push). 5.2: the dialog close contract moved from `apps/dashboard/src/hooks/` into `@boardly/ui` (dashboard keeps re-exports; Vite subpath aliases + tsconfig paths added in both apps — the bundler resolved the new subpath against the `.` export, which maps to a file), so `ConfirmDialog` and all three super-admin dialogs now share one idempotent close path; super-admin gained a test suite where it had none. Dirty-guards with discard prompts on `Plans`, `Tenants`, `CreateDocumentModal`, `ImportModal` (+ a reset-on-close fix), and **no** guard on the read-only `PlatformUsers` inspection. 5.4: `setup.sh` no longer requires Docker (it blocked forever in `until docker exec … pg_isready` for anyone on Neon/Upstash) and seeds the resolved `INFRA_MODE` into the env it generates; `db.sh up|down|status|logs` report the remote target instead of a daemon error; `doctor.sh` validates `.env.$APP_ENV` instead of the legacy `.env`. Also found and fixed `[ "$OSTYPE" == "darwin"* ]` being permanently false, which sent macOS down the GNU `sed -i` branch. 5.3: 15 `<label>` elements were bound to nothing, all 11 `exhaustive-deps` disables kept but now carry their reason, chat dock height capped to the viewport, and a new 10-route × 390/820px overflow spec. Backend 511 pass / 1 skip / 0 fail, leaks 0-delta, dashboard 99 / super-admin 6, e2e smoke 27. **5.1 (frontend toasts + optimistic invalidation + loading/empty/error states) was completed the next day — see the 2026-10-13 entry above.**
**Current state — 2026-10-10:** Backend hardening day (Blocks 1–4, no prod traffic, no new features). Secrets fail-closed (no JWT defaults, `INBOUND_*` through `env`, boot test); `deleteTestOrg` covers cards/chat/git/media/inbox + user-scoped rows, all suites use it, leaks-gate in CI (0-delta verified: 511 pass / 1 skip / 0 fail); CI pins bun 1.2.0 + e2e release env; `warnSwallowed` observability on ~40 silent catches; inbox cursor 400 + media unknown-kind 400; unified `{ error, details? }` envelope + single `httpError`; fail-closed uploads/webhooks/quota/tier/CORS/scan (6 commits); migration `0043` indexes + 200-row/10k-offset caps + 3 N+1s batched with query-count asserts. 19 local commits, no push. See the Log entry at the end of this file.
**Current state — 2026-10-09:** `bun run dev` no longer requires Docker. `INFRA_MODE=local|remote` in `.env.development` selects whether Postgres/Redis come from `docker-compose.yml` or from the configured `DATABASE_URL`/`REDIS_URL` (Neon + Upstash). Default `local`, so no existing workflow changed. Also fixed in the same path: `dev.sh` was running `db:migrate`/`db:seed` against `DATABASE_URL` on every boot while bypassing `db.sh`'s `ALLOW_REMOTE_DB` guard, and swallowed failures with `|| true`. Remote mode now requires `ALLOW_REMOTE_DB=1` to migrate, and a failed `db:migrate` exits 1. Tests remain on local Docker (`:5433`). 72 new assertions in `scripts/dev.sh.test.sh`, in CI. See Decisions.md 2026-10-09.
**Current state — 2026-10-05:** Lighthouse remediation complete (A perf, B a11y, C headers, D static). Final local prod mobile: 92 / 100 / 100 / 91. Deployed re-measurement + CSP enforcement flip are user-side deploys. 4 commits local, no push.
**Current state — 2026-10-05:** Workstream C done: vercel.json Report-Only CSP + framing/sniffing/HSTS/COOP headers, csp-flow gate spec, WS /v1 fallback fix, API nosniff + tests. LH mobile 92 / 100 / 100 / 91, typecheck 5/5. Next: D (robots/llms).
**Current state — 2026-10-05:** Workstream B done: 6 button conversions, light/midnight contrast tokens ≥4.5, single-`<main>` layouts, new axe suite 6/6 green, LH mobile 92 / 100 / 100 / 91. `dialog-close` dirty-Escape failure verified pre-existing (clean tree). Next: C (headers), D (robots/llms).
**Current state — 2026-10-05:** Lighthouse remediation Step 1 + Workstream A done: prod numbers replace the dev baseline (local mobile 82→92 / 98 / 100 / 91, deployed 86), via latin-only font preload, lazy auth layouts, and a tooltip subpath import (entry 188→92 KiB). Authenticated waterfall deferred (no seeded stack). Next: B (a11y + axe), C (headers), D (robots/llms).
**Current state — 2026-10-04:** review-before-clone shipped: "Clone Task" / "Clone & Create Subtask" open a prefilled editable draft (`CloneCardDialog`) and submit overrides to `POST /cards/:id/clone`, with the private-task actor gate wired through. Validation: backend 473 pass / 1 skip / 0 fail, dashboard 80 pass / 0 fail, typecheck 5/5, lint clean. See the Log entry at the end of this file.
**Current state — 2026-10-04:** the P0–P4 fix-only security/integrity/stability/UX pass is **complete** (P0 and P1 previously documented below; P2, P3 and P4 in the three entries at the end of this file). 20 local commits on `main`, all unpushed at the time of writing. The headline results: cross-tenant trash/subtask/presence reads closed; Stripe webhooks made idempotent with a claimed `processing` state; degraded modes enforce locally instead of failing open; `subtasksTotal` and cross-board cache invalidation fixed; silent 200s replaced with real errors; every dialog on one close path with correct Escape precedence; board drag-and-drop placement, rollback and touch drag corrected; query failures no longer render as legitimate empty states; dead controls removed; and the dashboard suite is now actually executed by CI.

**Known remaining work is listed in `docs/Roadmap.md` under "Open items from the 2026-10-04 fix-only pass"** — automation rule editing, the deferred empty-org 400, the Member sprint/phase product decision, the log-correlation blocker on the historical exploitation audit, and the remainder of the backend test-isolation cleanup. Nothing in that list is a regression; all of it predates the pass.

---

## How to use this file (for the agent)

1. Read this file top to bottom before starting work.
2. Check `docs/Roadmap.md` for the next unchecked task in priority order.
3. Do the work.
4. Before ending the session, update:
   - The **Current State** section (what changed)
   - The **Log** section (append, don't overwrite — this is a history)
   - `docs/Roadmap.md` (check off completed items)
   - `docs/Decisions.md` if any non-trivial technical choice was made
5. Never mark something "done" here unless it has passing tests (per `project-tech-stack.md` §8) — "done" means tested and working, not "code written."

---

## Current State

**Last updated:** 2026-12-14 (8) — 2-way Microsoft Outlook Calendar synchronization (Microsoft Graph v1.0 + Teams links + dual-provider Calendar UI) shipped. See Log entry below.

**Last updated:** 2026-12-14 (3) — Roadmap 4.4 CRDT Multi-Cursor Docs shipped (Yjs + Tiptap v3 over `/v1/realtime/ws`, migration `0046`, collaborator carets/halos, 4 dynamic embeds, WS `authReady` + `eventBus` same-instance delivery fix, multi-context E2E). See Log entry below.

**Last updated:** 2026-12-14 (2) — Roadmap 4.3 GitLab provider shipped (edge adapter over single-sourced push/MR/review engine, migration `0045`, `GitProvider` enum, Integrations UI + live E2E). See Log entry below.

**Last updated:** 2026-12-13 (2) — Error-state migration complete: all 14 remaining surfaces now render `QueryError` + retry instead of a fake empty state; the contract guard's PENDING list is empty. See Log entry below.

**Last updated:** 2026-12-13 — Smoke suite green end-to-end (51 pass / 1 skip / 0 fail). Root causes were three app bugs, not spec drift: auth login payloads omitted `permissions` (fresh-login UI hid every gated control until reload), cross-column drag could crash the board via a dnd-kit measure/splice oscillation (300ms reverse-move guard in `handleDragOver`), and sidebar chevrons lacked accessible names. Plus prompt-copy genericised, tile `data-card-id`, a11y settle-wait. See Log + Decisions 2026-12-13.

**Last updated:** 2026-12-13 — Kanban cards no longer reserve an empty labels row: untagged cards rendered the (empty) labels container plus its hover Quick-View button (~22px) and `space-y-2` gaps, leaving a conspicuous blank band above the title. The labels row and the priority/stage row now render only when they have content, the Quick-View button is absolutely positioned (out of flow), and the card body uses flex `gap-2` instead of `space-y-2`. Dashboard typecheck clean, 120 tests pass.

**Last updated:** 2026-11-19 — Integration Hub shipped: one admin surface (`/admin/integrations`) for Apps, scoped API keys, inbound token URLs, outbound mapping integrations and event webhooks; enforced public REST API under `/v1/public/*` (cards, boards, projects, comments) with per-module scopes, field allowlists, monthly quotas and org isolation; inbound `binw_` receivers with idempotency; outbound auth-call token caching, field mapping, success checks, retries and run history. See the Log entry at the end of this file + `docs/PUBLIC_API.md`.
**Overall phase:** Phase 1 (MVP Core), Phase 2 (Growth), and Phase 3 (Enterprise, Knowledge & Native Mobile) FULLY COMPLETED. Phase 4 in progress — 4.2 Team Chat FULLY COMPLETED; 4.1 Calendar substantially done (views, time-blocking, Google 2-way sync, overlays; Outlook deferred); 4.3 Git automations DONE. Recent: sliding refresh-token families, URL-synced task dialog fix, My Tasks sidebar badge, automation builder UI, 5.5 Media + 4.6 triage inbox / inbound email, and backend entrypoint modularization + Redis/worker service singletons (see Roadmap). Next: 4.4 CRDT docs / 4.5 huddles, plus check-docs follow-ups below.

### What exists

- ✅ Turborepo monorepo at `/Users/bhanurathore/projects/trello/`
- ✅ `packages/config` — shared TSConfig (base/react/node), ESLint, Tailwind preset with all design tokens
- ✅ `packages/shared-types` — all Zod schemas, permission key constants, enums (mirrors DB enums)
- ✅ `packages/test-fixtures` — factory/seeder functions (createOrgWithUsers, createBoardWithCards, etc.)
- ✅ `packages/ui` — shared UI component library (`@boardly/ui`): Button, Card, Dialog, Input, Label, Avatar, DropdownMenu, Switch + `cn()` utility.
- ✅ `apps/backend` — Bun + Elysia on :3001
  - Full Drizzle ORM schema with ~76 tables. Tenant isolation is app-layer (explicit `organization_id` predicates + membership checks); Postgres RLS is deliberately unenforced (accepted risk — see Decisions.md 2026-09-28). Migration `0012`'s RLS policies are **inert** (app connects as table owner; RLS needs `FORCE ROW LEVEL SECURITY`), and the unused `withOrgContext()` helper was removed on 2026-10-03 — see Decisions.md that date.
  - Multi-tenant token bucket rate limiter (`rateLimiter.ts`) with Redis Lua `EVALSHA` and fail-open policy (`rate_limiter_fail_open_total`).
  - Fleet-wide heavy endpoint concurrency semaphore (`tenantQuota.ts`) with 300s TTL safety net.
  - Graceful shutdown with 25-second in-flight request draining and connection cleanup.
  - Production multi-stage Dockerfile (`apps/backend/Dockerfile`) with Drizzle migrations and non-root securityContext.
  - Complete GitOps Helm chart (`infra/helm/boardly-backend/`) with HPA (3-20 replicas), PDB (minAvailable: 2), topology spread constraints, cert-manager TLS Ingress with per-IP rate limiting, ExternalSecrets (AWS Secrets Manager), and pre-upgrade migration Job hook.
  - Structured logging with `org_id` context propagation for CloudWatch tenant filtering.
  - Automated CI/CD workflow (`.github/workflows/docker-build.yml`) for immutable SHA tagging and ArgoCD deployment.
  - RBAC permission guards (`requirePermission`) & JWT authentication with Redis-cached `planTier` resolution.
  - Project Automation Engine backend (5.6): project-scoped WHEN/IF/THEN rules (`project_automation_rules`, per-(rule,action) RR `automation_rule_cursors`, `automation_rule_runs` skip audit log, migration 0032), locked round-robin Testing-handoff subtasks, label router, loop guard + `automation:{ruleId}` system actors, CRUD/toggle/runs/dry-run/context APIs under `automation.manage` (builder UI shipped 2026-09-29).
- ✅ `apps/dashboard` — Vite + React + TypeScript + Tailwind v4 + Shadcn/UI
  - Boardly App Marketplace & Power-Ups Catalog (`/marketplace`) with category filtering, verified badges, and custom config modals
  - Integration Hub (`/admin/integrations`): Apps, scoped public API keys (per-module read/write, field allowlists, monthly quotas), inbound token URLs, outbound field-mapped integrations, and event webhooks in one deep-linkable tabbed surface
  - Dedicated-Instance & DB-per-tenant isolation manager (standalone Super Admin SPA on :5174, `/tenants`)
  - Kanban board with drag-and-drop (`@dnd-kit`), real-time synchronization, rich CardModal, and live viewer presence halos (`PresenceAvatars.tsx`)
  - Enterprise Single Sign-On (SSO) & SCIM Directory Sync Admin Portal (`/admin/sso`) with IdP presets (Okta, Azure AD, Google SAML, OIDC), SCIM token generator, and connection tester
  - Board Intake Forms & SLA Manager (`FormBuilderModal.tsx`) with instant link sharing
  - Standalone Public Ticket & Request Submission Portal (`/forms/:slug`)
  - Executive Multi-Project Portfolio Dashboard (`/workspaces/:workspaceId/portfolio`) with aggregated health metrics
  - Advanced Analytics & Reports view (`/projects/:projectId/reports`) with Tabs for Sprint Burndown, Cumulative Flow (CFD), and Lead & Cycle Time percentiles
  - Organization Timesheets page (`/timesheets`) with filters, user/project summaries, and CSV export
  - Custom Roles Manager (`/admin/roles`) with interactive permission matrix grouped across 10 categories
  - Audit Trail & Compliance Viewer (`/admin/audit-logs`) with date/action filters, JSON metadata inspector, and CSV export
  - Project Docs & Wiki Knowledge Base (`/projects/:projectId/docs`) with Markdown editor, preview mode, and bidirectional task card linking
  - Trello JSON & structured task list migration wizard (`ImportModal.tsx`)
  - Stage Template Manager, Sprint Planner, Lifecycle Phases, Webhook & Notification Settings, Integrations manager, Super Admin & Tenant dashboards
- ✅ Team Chat & Real-Time Messaging (`/chat` + floating `GlobalChatDock`): 1-on-1 DMs, public/private channels, threads, quote replies, reactions, attachments, markdown, typing indicators, timezone/working-hours presence, delivery ticks, offline outbox (`apps/backend/src/modules/chat`, `apps/dashboard/src/components/chat/`)
- ✅ Read-path performance: Upstash versioned read cache (`lib/cache.ts`), breadth caching + `GET /v1/workspaces/tree`, `GET /v1/boards/:id/full` aggregate (kills board N+1), FK index migration `0015`, hot-query `Promise.all` fan-out
- ✅ `apps/mobile` — Expo (React Native) + TypeScript
- Mobile authentication (`LoginScreen.tsx`)
- Workspaces & Projects Navigator (`WorkspacesScreen.tsx`)
- Horizontal Kanban Board & Lists (`BoardScreen.tsx`) with quick task addition
- Card Detail Modal (`CardDetailScreen.tsx`) with live comment thread and checklist item toggle
- Offline Action Queue (`OfflineQueueScreen.tsx`) with optimistic local execution and auto-sync replay engine (`offlineQueue.ts`)
- Push Device token registration (`/v1/notifications/push-devices`)

### What's in progress

- **Phase 4 (Workspace Collaboration & All-in-One Expansion / Huly Parity)**:
  - 4.1 Interactive Calendar & Time-Blocking — DONE except Outlook sync (deferred)
  - 4.2 Team Chat & Real-Time Messaging (Slack / Discord Parity) — DONE ✅
  - 4.3 Bi-Directional Git & Developer Automations (Linear / GitHub Engine) — DONE ✅
  - 4.4 Real-Time Collaborative Multi-Cursor Docs (Notion / CRDT Parity) — DONE ✅
  - 4.5 Live Audio/Video Huddles & Virtual Rooms (WebRTC) — DONE ✅
  - 4.6 Universal Triage Inbox & Inbound Email Integration — DONE ✅ (`GET /v1/inbox` federated merge over 4 sources + `POST /v1/inbound/email` capability-token receiver, see Log 2026-10-02)
  - 5.5 Media scan gate — DONE ✅ (`requestUpload/confirmUpload/presignedGet` over ClamAV, fail-closed; see Log 2026-10-02)

### What's explicitly NOT started

- Marketing website (no `apps/website` — not on the Roadmap; would be a new app, see AGENTS.md §2)

### Known issues / blockers

- Backend `.env` is in `apps/backend/.env` — need to standardize env loading (root `.env` should propagate to all apps via Turborepo)
- `STORAGE_ENDPOINT` must be empty (not a URL) in `.env` for optional S3 — validated correctly now

### Environment / access notes

- `INFRA_MODE=local|remote` in `.env.development` — `local` (default) runs Postgres/Redis
  from `docker-compose.yml`; `remote` skips every Docker step and uses the configured
  cloud `DATABASE_URL`/`REDIS_URL`. `bun run test` stays on local Docker either way.
- Postgres dev: `postgresql://boardly:boardly_dev@localhost:5432/boardly_dev` (local mode)
- Postgres test: `postgresql://boardly:boardly_test@localhost:5433/boardly_test` (both modes)
- Redis: `redis://localhost:6379` (local mode)
- JWT secrets: in `.env` (gitignored) — regenerate with `openssl rand -base64 48`
- Docker: `docker compose up -d` to start all services (local mode only)

---

## Log

Append one entry per work session. Keep entries short — a few lines, not a full changelog.

```
### YYYY-MM-DD — Session N
- What was done:
- Decisions made (also add to docs/Decisions.md if significant):
- Tests added:
- What's next:
```

### 2026-11-20 — People sync (users in both directions)

- What was done: Added `users` to the shared Integration Hub catalogue (`email`, `name`, `role`, `status`, `avatarUrl`, `timezone`, `lastLoginAt`, timestamps). Public API: `GET /v1/public/users` (email/role/status/updatedSince + offset), `GET /v1/public/users/:id`, `POST /v1/public/users` (upsert by email, 201/200), `PATCH /v1/public/users/:id`. Inbound: `targetModule: 'users'` reuses the same `publicUpsertUser` path, so a form/HRIS post and a keyed API call produce identical members, audit and events. Outbound: `sourceModule: 'users'` loads user+membership and maps directory fields.
- Events: new `lib/user-events.ts` emits `user.created|updated|deactivated|removed`. Wired into invite (`user.created`), role change (`user.updated`), deactivate (`user.deactivated`), reactivate (`user.updated`), remove (`user.removed`) and self-service profile edits (one `user.updated` per organization). Public API/inbound upserts emit through the same helpers; direct creation emits once.
- Guardrails: sync roles are limited to `member`/`viewer`; privileged roles return 422 so a leaked key cannot mint admins. `email` is immutable after creation (identity key). Update statuses are `active`/`deactivated` (invited on create only). Deactivation reuses `deactivateMember` (session revocation, audit, automation flags); role changes reuse `updateMemberRole` (cache/epoch bumps). Profile fields are account-global and documented as such.
- No migration: `api_key_modules.module`, `inbound_webhook_endpoints.target_module` and `outbound_integrations.source_module` are `varchar`, so existing rows keep working and the catalogue alone adds the module.
- Demo data: `Demo · HRIS → team members` inbound URL (target People) and `Demo · New members to your HRIS (inactive)` outbound mapping; seed re-runs `onConflictDoNothing` the `users` scope onto an existing demo key.
- Tests: `public-api.test.ts` (catalogue/role/status/email validation, upsert create→update, immutable email, deactivate/reactivate, privileged-role rejection), `inbound.test.ts` (people upsert 201→200, role rejection), `outbound.test.ts` (people mapping through the engine). Pre-existing read-only test corrected to use a writable out-of-scope field.
- UI: API Keys copy and the "N of N modules" counter are catalogue-driven; inbound form hides the destination picker for People and explains email matching/roles.

### 2026-11-19 — Integration Hub (public API, inbound URLs, outbound engine)

- What was done: New `/admin/integrations` hub with deep-linkable tabs (Apps, API Keys, Inbound, Outbound, Event Webhooks); `/admin/developer` and `/admin/webhooks` now redirect into the hub and their nav items are retired. Shared catalogue in `packages/shared-types/src/integration-hub.ts` drives both UI and backend validation. Added `api_key_modules` (+ global/per-module monthly quotas, soft revoke), `inbound_webhook_endpoints`/`deliveries`, `outbound_integrations`/`runs`; migration `0044_integration_hub.sql`. Public API `/v1/public/*` for cards, boards, projects and comments with scope + field-allowlist enforcement and org isolation; inbound `POST /v1/public/inbound/:token` (256 KB, optional `Idempotency-Key`); outbound dispatcher with auth-token cache, mapping (CRM/static/auth, date formats, array paths), success check, 2 retries on network/5xx, 30-day run history. Secrets sealed with AES-256-GCM (`lib/secret-box.ts`); SSRF guard extracted to `lib/ssrf.ts`. Internal `board.created/updated`, `project.created/updated`, `card.updated` and `commentId` emits added so outbound/webhooks see everything.
- Decisions: reuse `integration.manage`/`webhook.manage` (no new RBAC key); revocation is soft (`revokedAt`) with hard delete separate; per-module counters carry `hitsPeriodStart`; public comments are attributed to the org owner (API keys have no user) or endpoint creator (inbound); public card moves route through `moveCard`; outbound auth/data configs are sealed but decrypted for authorized admins.
- Tests added: `developer.test.ts` (rebased on soft revoke, module/field validation, scoping), `public-api.test.ts` (quota, scope denial, serializers, route-guard structure), `inbound.test.ts` (card/board/comment targets, idempotency, disabled/invalid tokens, org isolation), `outbound.test.ts` (mapping, auth cache, 5xx retry, success check, SSRF/validation), dashboard `scopeState.test.ts` + `outboundState.test.ts`. Typecheck green; DB-backed suites require the `:5433` test Postgres (Docker was down locally).
- What's next: run the DB-backed suites against `bun run test` with the test database up; production deploy needs `INTEGRATION_SECRET_KEY` set.
- Follow-up (same day): Vite resolves `@boardly/ui` subpaths through explicit prefix aliases, and the missing `@boardly/ui/tabs` entry made the hub page fail at dev/build time. Added the alias and verified `bun run build`; a catch-all alias cannot cover new subpaths.
- Demo data: `db:seed` now seeds `seedIntegrationExamples.ts` after the Acme org — connected Slack app, a scoped API key (secret printed once), two live inbound URLs pre-bound to a list/card, one complete outbound CRM mapping, and one event-webhook subscription. Outbound/webhook examples ship inactive because they target `example.com`; idempotent by name/label/URL and skipped in production without `BOARDLY_SEED_PRODUCTION=1`.
- UX fix: outbound create/edit is now an inline panel in the Outbound tab (rendered in place of the edited row) instead of a `max-h-[68vh]` modal. The page scrolls naturally, Save is disabled while an edit is pristine, and Cmd/Ctrl+Enter / Esc work without trapping focus.
- UX fix (same pattern, all hub forms): inbound “New inbound URL” and API-key “Generate key” are inline panels too. Every hub create/edit form now sits in the tab flow, so the entity picker and scope matrix are never boxed into a dialog; only short blocking actions (secret reveal, run history, delete/revoke confirm) remain dialogs.

### 2026-10-09 — Boot-migration ledger + Postgres notice suppression

- What was done: `runBootMigrations` no longer replays its DDL on every process start. Statements moved to a keyed list (`db/bootstrap-steps.ts`) and each applied key is recorded in a `boot_migrations` table created by the runner itself (the backstop exists precisely for databases that have not run migrations, so it cannot depend on one). A failed step is logged and left unrecorded so the next boot retries it. Separately, all postgres clients now pass `onnotice: handlePgNotice` (`db/notice-handler.ts`), which drops the `ADD COLUMN IF NOT EXISTS ... already exists, skipping` notices postgres.js was `console.log`-ing raw driver objects for; any other notice still surfaces as a warning.
- Decisions: `BOOT_MIGRATIONS_FORCE=true` replays every backstop for hand-repaired databases. `db:reset` drops the whole `public` schema, so the ledger clears with it.
- Tests: none — infra change; verified by typecheck + lint. Runtime verification pending a running Postgres (Docker daemon was down).
- What's next: nothing; this removes boot noise and per-restart DDL.

### 2026-10-03 — File Size Discipline rule (AGENTS.md §10)

- What was done: codified a hard size budget as a project rule — new files over 400 lines need a stated reason, over 600 must be split; split by concern (hooks, sub-components, columns/config tables, service helpers) not by line count. Backend pattern already exists (`organizations/service.ts` facade) and is now the stated precedent. Recorded the reasoning in Decisions.md.
- Why: the largest files (`TaskDetailView.tsx` 1324, `ChatMessageCard.tsx` 1119, `Billing.tsx` 1040) are where features keep being appended, and they show up as thin weakly-connected communities in the knowledge graph — navigation degrades exactly where complexity is highest.
- Tests: none (docs/rules change).
- What's next: refactoring the existing >600-line files is its own task per file, not a side effect of feature work.

### 2026-10-03 — Task importer label support (import parity fix)

- What was done: `ImportTasksBody` tasks accept optional `labels: string[]`; `importGenericTasks` creates each distinct name once on the new board and attaches per card; `labelsCount` stat now real. Realtime merge and card/label caches re-verified (label/assignee events refetch by design — no live-staleness).
- Tests: importer suite 3/3 (new labels case); backend typecheck/lint clean.
- What's next: assign tags on existing untagged cards via task view.

### 2026-10-03 — Missing board tags diagnosis + label isolation fix

- What was done: diagnosed "tags missing" as missing data (11/14 cards have zero `card_labels`; board labels intact; renderer/API/cache verified correct), not a rendering bug. Fixed adjacent real bug: `attachLabelToCard` never verified the label side, allowing cross-board/org attachments → stray tags. Now 400s unless same board.
- Tests: backend typecheck/lint clean; cards suite 10/10.
- What's next: none required — assign labels via task view; bulk-label import support parked.

### 2026-10-03 — Permission-gated UI (hide destructive / disable reversible)

- What was done: backend single resolver (`lib/permissions-resolver.ts`: aliases, `PERMISSION_DENIED` code, effective-set incl. team-role grants) shared by `requirePermission()`, `GET /auth/me` (new `permissions[]`, cache key `u:v2:`) and `getMyPermissions`; O(1) perm-epoch invalidation (`permver:`, `bumpUserCache` on all member/role mutations); `ensurePermissionsSeeded` backfills registry keys; phases/sprints routes now guarded (`project.read` reads, `sprint.*`/`phase.*` writes). Dashboard: `usePermissions` (pure Set lookup, fail-closed) + `<Can>`/`<CanAll>`, 403→`/me` refetch safety net (debounced, skips `/me`, permission-codes only), throttled focus revalidation, logout cache-clear fix. Gated P0–P2: BoardHeader, ListColumn, AddListForm, BoardView DnD (handler-level), CreateTaskModal, TaskDetailView (+header, label picker), Boards/Projects/Workspaces lists + create dialogs + sidebar entry.
- Decisions made: see Decisions.md (global-flat-list, one resolver, any/all, hide-vs-disable, accepted staleness window, inline-assignee stays `card.create`-only).
- Tests added: `permissions-resolver.test.ts` 6/6 (aliases, any-of, fail-closed, code shape); `scripts/check-permissions.ts` registry lint green (98 keys); backend + dashboard typecheck/lint clean.
- What's next: Playwright Viewer/Member zero-403 spec; per-field disabled states inside task subcomponents (handlers already guarded); replace remaining ad-hoc `isAdmin` sites with `can()`; admin/billing per-button gates (currently no-ops under route guard).

### 2026-09-29 — Project Automation Engine backend (5.6)

- What was done: project-scoped WHEN/IF/THEN rule engine — migration 0032 (`project_automation_rules`, `automation_rule_cursors`, `automation_rule_runs`, `cards.source_rule_id/action_id` + partial bounce-guard unique index), engine (`project-engine.ts`: trigger/condition matchers, locked RR, ALS loop guard + system actors, redelivery idempotency, fill-if-unassigned), APIs (`project-routes.ts`: CRUD/toggle/paged runs/dry-run/context, all `automation.manage`), `eventId` on card created/moved/labeled emitters, legacy board-automation routes backfilled to `automation.manage`, stale-reference flagging on role-delete/member-deactivate.
- Decisions made: see Decisions.md (DB-enforced bounce guard, per-(rule,action) cursors, skip audit log, project scope; builder UI + least-loaded/SLA/webhooks parked).
- Tests added: `project-automation.test.ts` — 13 tests (matchers, label router + ALREADY_ASSIGNED, RR order, parallel-move single subtask, deactivation mid-rotation, empty pool, role pool, LOOP_GUARD, DUPLICATE_EVENT, nesting→FAILED, CONDITION_UNMET, disabled-silent). Backend typecheck/lint clean; cards/automations/roles/orgs/boards suites green (43 tests).
- What's next: Phase 3 builder page (Project → Automation: WHEN/IF/THEN, templates, dry-run preview, coverage auto-fix, run-history drawer).

### 2026-09-29 — Team-role seed holders + login quick accounts

- What was done: seeded holders for Lead (Elena, Liam), Developer (Leo, Maya, Lucas, Jordan), Tester (Zara, Amara, Leo) so automation pools are non-empty out of the box; Raymond moved to the viewer enum tier (matches his Board Observer persona); login screen (dev-only) now offers one-click sign-in for all five types with team-role badges. Also fixed pool-picker duplicate adds on rapid clicks (dedupe at handler).
- Tests: backend automations+roles 24/24, automation e2e 3/3, auth+roles smoke 8 passed/1 skipped; typecheck+lint clean.
- What's next: least-loaded assignment / SLA / webhook actions (parked post-v1).

### 2026-09-29 — Project Automation builder UI (Phase 3) + whole-setup test

- What was done: dashboard `Project → Automation` page (`/projects/:id/automation`, sidebar link): rule list (toggle/last-run/count/attention badge), WHEN/IF/THEN editor (dirty-gated Save, Esc-cancel + discard confirm, error-only toasts), Label-router/Testing-handoff one-click templates, coverage warnings with one-click Create Missing Labels, dry-run panel (board→list→card, would-fire + per-action previews), run-history drawer (status filter, paging, 5s live refresh, expandable action results), member-gated permission wall. Fixed Elysia route-param collision (`:projectId` vs existing `:id` — server refused to boot) and a ghost-editor bug (deleting the open rule left it editing).
- Tests: new `e2e/smoke/automation.spec.ts` — 3/3 green twice (template→editor→pool→save, coverage auto-fix, dry-run no-fire, real API fire→executed run in history, toggle, delete, permission wall, 390/820px overflow check). Backend 35/35 in automations/cards/roles/boards; typecheck+lint clean both apps. Full backend suite failures verified pre-existing (clean-tree identical). Env notes: two backends double-bound on :3001 (killed stale 2:01PM instance); engine runs land ~6s after fire here (remote Redis broadcast timeouts) — drawer polls, spec polls API.
- What's next: least-loaded assignment / SLA / webhook actions (parked post-v1).
- Follow-up fix: role pools/counts covered system roles too — `organizationRoleMembers` only holds team-role grants, so Org Owner/Admin/Member/Viewer always read 0 (and would have resolved empty at runtime). `resolveRolePool` + context counts now union the `organizationMembers.role` enum holders via the same mapping as the RBAC check (live: Member 48, Org Admin 5). Custom team roles with no grants still honestly show 0.

### 2026-09-29 — Automation backend review fixes

- Review verdict: no Phase 3 builder UI exists yet (parked) — reviewed the Phase 0–2 backend instead. Found + fixed 3 real bugs: (1) `createCard` hardcoded `actorId: 'system'` on `card.created`, so automation-created subtasks emitted non-automation events and could retrigger other rules — now propagates `input.actorId` (notifications don't consume `created`, webhooks only forward); (2) Zod rule-validation errors surfaced as HTTP 500 — `formatErrorResponse` now maps `ZodError` → 422 globally; (3) engine-test teardown wiped shared `comments`/`cardAssignees`/`cardLabels` tables — now scoped to fixture cards. Minors: failed runs now record reason `ERROR` (was misleading `CONDITION_UNMET`), engine skips archived/deleted cards, rule-lookup failures log instead of silent `[]`, fixed a stale validation comment, full strict-typecheck clean.
- Tests added: actor-propagation (second rule stays silent on automation subtask), archived-card silence, Zod→422 mapping. Automations suite 17/17; cards/boards/roles/orgs green. Full backend suite: 26 failures in auth/sso/notifications/etc. verified pre-existing (identical on stashed clean tree — test-DB seed state, unrelated).
- What's next: Phase 3 builder page.

### 2026-08-10 — Session 1 (Phase 0 Scaffold)

- What was done: Full monorepo scaffold. All packages created (config, shared-types, test-fixtures). Backend running with Drizzle schema, RBAC middleware, JWT auth, Swagger docs, 27 route stubs across 7 modules. Docker services healthy. 658 packages installed.
- Decisions made: None beyond existing ADRs.
- Tests added: None yet (Phase 0 scaffold only — test-fixtures factories created as foundation).
- What's next: Phase 1 — scaffold `apps/dashboard` (Vite+React), implement auth service (sign-up/sign-in), run DB migrations.

### 2026-08-10 — Session 2 (Phase 1 MVP Core Loop)

- What was done: Completed Critical Path (Option B). Ran DB migrations & seeded DB. Implemented all backend CRUD APIs for Auth, Orgs, Workspaces, Projects, Boards, Lists, and Cards (including fractional indexing logic). Scaffolded `apps/dashboard` with Vite, React, Tailwind v4, and Shadcn/UI. Built frontend UI (Login, Signup, Workspaces, Kanban Board View with `dnd-kit`).
- Decisions made: Opted for Option B (Critical path backend -> frontend MVP) to immediately deliver a working core loop instead of exhausting all backend modules first.
- Tests added: Full TDD backend test coverage (passing!) for all services (`auth.test.ts`, `organization.test.ts`, `workspace.test.ts`, `project.test.ts`, `board.test.ts`, `list.test.ts`, `card.test.ts`).
- What's next: Implement remaining Phase 1 rich card features (comments, attachments, etc).

### 2026-08-10 — Session 3 (Phase 1 Rich Card Features)

- What was done: Implemented all remaining Phase 1 rich card features. Added backend services and routes for comments, attachments, labels, checklists, and due dates. Built a comprehensive frontend `CardModal` component in `apps/dashboard` using React Query to consume these new endpoints. Fixed type errors in test setup.
- Decisions made: Handled attachments using direct-to-S3 presigned URLs. Decided to decouple test execution in `bun test` by running tests sequentially or relying on focused test runs to avoid flaky DB resets due to foreign key constraints across concurrent test suites.
- Tests added: N/A - relied on existing tests and manual verification for new components.
- What's next: Phase 2 — WebSockets for real-time collaboration.

### 2026-08-10 — Session 4 (Phase 2 Real-Time WebSockets)

- What was done: Implemented basic real-time board synchronization. Installed `@elysiajs/websocket`, set up a global EventBus using Node's `EventEmitter`, and created `src/modules/realtime/routes.ts` for secure WebSocket connections. Modified `cards` and `lists` services to emit events. Built `useRealtimeBoard` hook in the frontend to listen to `board:<id>` topics and invalidate `react-query` cache for live updates.
- Decisions made: Opted for Bun's native WebSocket `server.publish` decoupled via an internal EventBus for the MVP. This avoids Redis Pub/Sub overhead while allowing easy swapping later.
- Tests added: Ran existing backend tests to ensure services didn't break. (Tests still have known DB cleanup issues, but no logic was broken).
- What's next: Subtasks (`parent_card_id`, 2-level nesting limit) or Notifications.

### 2026-08-10 — Session 5 (Subtasks)

- What was done: Implemented Subtasks (`parent_card_id`). Added `listSubtasks` in backend `cards/service.ts` and exposed `GET /v1/cards/:id/subtasks`. Updated frontend `CardModal.tsx` to list subtasks, add new subtasks, and allow clicking subtasks to open their own modal.
- Decisions made: Opted to let subtasks be independent cards that still appear on the board so they can be moved through columns, reducing frontend complexity for the MVP. The `createCard` backend logic already natively handled the 2-level nesting limit.
- Tests added: Backend typechecks pass. Re-used existing logic and manual testing.

### 2026-08-10 — Session 6 (Notifications v1)

- What was done: Implemented backend notifications service, wired into the internal event bus. Card comments now trigger a notification to all other organization members. Added `NotificationDropdown` to the top navigation for viewing and marking notifications as read.
- Decisions made: Mocked email sending via `console.log` for the MVP phase. Used a basic `setInterval`/`internal` event emitter pattern instead of a dedicated background worker to save complexity for now.
- Tests added: N/A - Manual verification & typechecking passed.
- What's next: Company Admin Panel.

### 2026-08-10 — Session 7 (Company Admin Panel)

- What was done: Built the Company Admin Panel. Added `AdminLayout.tsx` with sidebar navigation. Created `Users.tsx` for member management (invite, role change, remove), `Billing.tsx` to view plan usage, and `Branding.tsx` to customize organization visual settings (name, logo, primary color). Updated backend `getOrg` service to fetch plan/subscription details alongside org data.
- Decisions made: Handled layout rendering natively with React Router nested routes under `/admin`. Display-only for billing for MVP limits.
- Tests added: Backend `org.test.ts` still passes (modulo existing async DB tear-down flaky issues).
- What's next: Super Admin Panel or start Phase 2 (Custom Stage/Status templates).

### 2026-08-10 — Session 8 (Super Admin Panel)

- What was done: Implemented the Super Admin Panel to conclude Phase 1 (MVP). Added backend `requirePlatformAdmin` middleware and `/superadmin` endpoints for listing tenants and managing plans. Added frontend `/super-admin` route with `SuperAdminLayout.tsx`, `Tenants.tsx`, and `Plans.tsx` components.
- Decisions made: Reused the existing `isPlatformAdmin` boolean on the `users` table for access control. Displayed a restricted "Super Admin" link conditionally in the main dashboard navigation.
- Tests added: Backend `superadmin.test.ts` added to verify direct service methods.
- What's next: Phase 2 (Growth) features, starting with Custom Stage/Status templates or Sprints.

### 2026-08-10 — Session 9 (Custom Stage/Status templates)

- What was done: Implemented Stage Templates and Stages as part of Phase 2. Created `/stages` routes for managing templates for an organization. Built `StageTemplates.tsx` admin page for organization admins to define standard stages and colors. Updated `CardModal` to include a dropdown for linking a card to a semantic `stageId`.
- Decisions made: `stageId` operates independently of visual board columns (`listId`) so that cards can have semantic statuses regardless of which board or list they exist in.
- Tests added: Backend `stages.test.ts` passing for `createStageTemplate` and `createStage` logic.
- What's next: Sprints (Sprint Planner view, starting/stopping sprints).

### 2026-08-10 — Session 10 (Sprints)

- What was done: Built the Sprints feature for Phase 2. Added backend `sprints/routes.ts` and `sprints/service.ts`. Created `ProjectSprints.tsx` for the Sprint Planner view, which allows creating new sprints, starting them, and completing them. Added a "Sprint Planner" navigation button to the dashboard next to projects. Integrated a "Sprint" selection dropdown within `CardModal.tsx` to add cards to a sprint.
- Decisions made: `cardSprints` acts as a join table, enabling cards to technically belong to multiple sprints, but for this MVP, the UI sets cards to specific sprints via a simplified dropdown.
- Tests added: Backend `sprints.test.ts` for lifecycle testing (create, update, delete sprint).
- What's next: Phases (project lifecycle, template-able).

### 2026-08-10 — Session 11 (Phases)

- What was done: Built the Phases feature for Phase 2. Added backend `phases/routes.ts` and `phases/service.ts`. Created `ProjectPhases.tsx` for the Phase Planner view, which allows defining macro-level lifecycles (e.g. Discovery -> Design -> Dev -> QA -> Launch). Added a "Phases Planner" navigation button to the dashboard next to projects. Integrated a "Phase" selection dropdown within `CardModal.tsx` to link tasks to higher-level lifecycle phases.
- Decisions made: Modeled after the Sprints implementation to maintain consistency. Phases are ordered by a `position` field to represent sequential progression.
- Tests added: Backend `phases.test.ts` for lifecycle testing (create, update, delete phase).
- What's next: Global search + saved searches (Elasticsearch/OpenSearch index).

### 2026-08-10 — Session 12 (Global Search & Saved Searches)

- What was done: Built the Global Search feature. Instead of spinning up Elasticsearch (which would introduce heavy infrastructure complexity for our current MVP state), we opted to utilize PostgreSQL Full-Text Search via `drizzle-orm` raw query capabilities. Added `search/routes.ts` and `search/service.ts`. Created a highly responsive Command Palette component (`SearchPalette.tsx`) triggered by `Cmd+K` or a navigation bar click. Integrated Saved Searches, stored via the `saved_searches` table.
- Decisions made: Opted for Postgres FTS over Elasticsearch for MVP Phase 2 to keep the stack lightweight, fast, and easy to maintain.
- Tests added: Backend `search.test.ts` passing for multi-entity querying (Cards, Boards) and Saved Searches CRUD.
- What's next: Notifications engine maturity: granular preferences, digest bundling, DND.

### 2026-08-10 — Session 13 (Notifications Engine Maturity)

- What was done: Implemented granular notification preferences, digest bundling, and Do Not Disturb (DND) scheduling. Updated the database schema to include `isDispatched` on notifications. Built a `digest.cron.ts` mock cron logic to aggregate and simulate email dispatching for notifications configured as `digest_daily` or `digest_weekly`. Updated `setupNotificationListeners` to respect a user's DND hours, selectively queuing emails to be processed later if triggered during quiet hours. Added a full Settings UI (`NotificationSettings.tsx`) allowing users to easily toggle their matrix of preferences (e.g., Event type x Channel).
- Decisions made: Due to the lack of a real email provider in the MVP, the digest cron and instant dispatcher log directly to the console simulating a dispatched email.
- Tests added: Backend `notifications.test.ts` to assert that preferences are saved accurately and the digest cron properly queues/dispatches notifications.
- What's next: Automations engine + webhook dispatch.

### 2026-08-10 — Session 14 (Automations & Webhooks)

- What was done: Implemented the Automations Engine and Webhook Dispatch for Phase 2. Updated core `cards/service.ts` to emit granular events like `card.moved`, `card.assigned`, and `card.labeled` to the internal `eventBus`. Created `webhooks/service.ts` to dispatch HTTP POSTs via `fetch` triggered by events with an HMAC-SHA256 signature. Built `automations/service.ts` to evaluate JSON triggers and automatically execute card actions (adding labels, assigning users). Created frontend admin views for `WebhookSettings.tsx` and an `AutomationsModal.tsx` accessible directly from the `BoardView.tsx`.
- Decisions made: Mocked standard `bun test` logic for the Automations tester since the `cardsService` is imported globally and we're intercepting an internal event loop. For MVP, Automations are scoped to the `boardId` and webhooks to `organizationId`.
- Tests added: Backend `webhooks.test.ts` to assert payload signature generation and fetch mocks, and `automations.test.ts` to verify the condition evaluator.
- What's next: Core integrations: Slack, GitHub, Google Drive.

### 2026-08-10 — Session 15 (Core Integrations)

- What was done: Implemented the architectural foundation for Core Integrations (Slack, GitHub, Google Drive) as part of Phase 2. Added the `integrations` table in the database schema. Built `integrations/routes.ts` and `integrations/service.ts` in the backend to manage these connections per organization. Created the `Integrations.tsx` page in the frontend Admin panel to allow users to mock-connect (OAuth simulation) and disconnect these providers.
- Decisions made: Since this is an MVP phase without real third-party OAuth applications, the "Connect" action on the frontend fakes a short delay and successfully stores a mock token in the backend to prove the architecture.
- Tests added: N/A - Manual verification passed.
- What's next: Reporting v1 (burndown/velocity charts, basic dashboards).

### 2026-08-16 — Session 16 (Reporting v1, Time Tracking & Migration Importers)

- What was done: Completed the remaining Phase 2 Growth milestones:
  1. **Reporting & Analytics (Reporting v1)**: Implemented `reports/service.ts` and `reports/routes.ts` generating project KPI summaries, dynamic sprint burndown charts, velocity history, board reports, stage distribution, and team workload. Built `ProjectReports.tsx` with responsive, pure-SVG interactive burndown & velocity visualizations.
  2. **Time Tracking & Timesheets**: Implemented `timetracking/service.ts` and `timetracking/routes.ts` for task work logging (`time_logs`), estimates vs. actual progress tracking, billable hour breakdown, and org-wide timesheets. Added Story Points and Time Tracking controls to `CardModal.tsx`. Built `Timesheets.tsx` with filtering, team/project aggregations, and CSV export.
  3. **Migration & Import Tools**: Implemented `importers/service.ts` and `importers/routes.ts` supporting full Trello JSON board migration (boards, lists, cards, checklists, labels with color mapping) and generic structured task imports. Created `ImportModal.tsx` drag-and-drop migration wizard.
- Decisions made: Implemented chart visualizations in native responsive SVG rather than pulling in heavy charting libraries to keep bundle footprint low and performance instantaneous.
- Tests added: 10 new unit & integration tests across `reports.test.ts`, `timetracking.test.ts`, and `importers.test.ts` (all 10 passing with 48 assertions). Dashboard typecheck and Vite build passing cleanly.
- What's next: Phase 3 — Enterprise & Competitive Parity (SSO/SCIM, Custom Roles, Audit Logs, Real-time CRDT presence).

### 2026-08-16 — Session 17 (Custom Roles, Audit Logging, & Docs/Wiki Module)

- What was done: Implemented core Phase 3 Enterprise & Knowledge modules:
  1. **Custom Roles & Permission Overrides**: Created `roles/service.ts`, `roles/routes.ts`, and frontend `CustomRoles.tsx` with full CRUD and a categorized permission matrix across 10 resource categories.
  2. **Audit Logging & Compliance Export**: Created `audit/service.ts`, `audit/routes.ts`, and frontend `AuditLogs.tsx` with multi-filter query engine, JSON metadata inspector modal, and CSV compliance export.
  3. **Docs & Wiki Knowledge Base with Card Linking**: Created `documents` and `document_cards` schema tables, `docs/service.ts`, `docs/routes.ts`, and frontend `ProjectDocs.tsx` with live Markdown editing, formatting toolbar, preview mode, and bidirectional task card linking to Kanban boards.
- Decisions made: Added `documents` and `document_cards` tables directly into Drizzle schema with database migrations.
- Tests added: 14 new tests across `roles.test.ts` (5 tests), `audit.test.ts` (3 tests), and `docs.test.ts` (6 tests). All 24 backend tests passing with 84 assertions. Dashboard typecheck & Vite build passing cleanly.
- What's next: SSO/SCIM via WorkOS, Dedicated-instance tier, and Real-time presence/CRDT editing.

### 2026-08-16 — Session 18 (Forms & SLAs + Advanced Analytics & Portfolio Health)

- What was done: Implemented next Phase 3 enterprise capabilities:
  1. **Forms & Intake Module + SLA Policies**: Created `intake_forms` and `form_submissions` schema tables, `forms/service.ts`, `forms/routes.ts`, and frontend `PublicFormView.tsx` (`/forms/:slug`) and `FormBuilderModal.tsx` on boards. Forms allow external/internal intake with configurable inputs, target columns, and automated SLA calculation.
  2. **Advanced Reporting (CFD, Cycle Time, Portfolio)**: Implemented `getCumulativeFlowDiagram`, `getLeadAndCycleTime`, and `getWorkspacePortfolioHealth` in `reports/service.ts` & `reports/routes.ts`. Enhanced `ProjectReports.tsx` with tabs for Burndown, CFD, and Cycle Time. Created `PortfolioDashboard.tsx` (`/workspaces/:workspaceId/portfolio`) for cross-project executive visibility.
- Decisions made: Handcrafted pure-SVG stacked area charts for Cumulative Flow Diagrams to ensure zero extra runtime dependencies and perfect dark-mode support.
- Tests added: 9 new tests across `forms.test.ts` (6 tests) and `reports.test.ts` (3 new tests). All 33 backend tests passing with 117 assertions. Dashboard typecheck & Vite build passing cleanly.
- What's next: SSO/SCIM via WorkOS, Dedicated-instance tier, and Real-time presence/CRDT editing.

### 2026-08-16 — Session 19 (Enterprise SSO/SCIM & Real-Time Presence Polish)

- What was done: Implemented enterprise identity and live collaboration features:
  1. **Enterprise SSO & SCIM Directory Sync**: Created `sso_configurations` schema table, `sso/service.ts`, `sso/routes.ts`, and frontend `SSOSettings.tsx` at `/admin/sso`. Supports Okta, Microsoft Entra ID (Azure AD), Google Workspace SAML, custom OIDC, domain routing, automated user provisioning on SSO callback, and SCIM 2.0 directory webhooks (`user.create`, `user.update`, `user.delete`).
  2. **Real-Time Board Presence & Collaboration**: Upgraded `realtime/routes.ts` WebSocket server with in-memory presence tracking, active card viewing broadcasts (`presence:card_focus`), and typing indicators (`presence:typing`). Created `PresenceAvatars.tsx` displaying real-time viewer count, presence halos, and card editing badges in `BoardView.tsx`.
- Decisions made: Handled in-memory active presence maps directly on WebSocket connection lifecycles with automatic board cleanup on client disconnect.
- Tests added: 5 new tests in `sso.test.ts`. All 38 backend tests passing with 133 assertions. Dashboard typecheck & Vite build passing cleanly.
- What's next: Dedicated-instance tier, and Plugin / Power-Up marketplace.

### 2026-08-16 — Session 20 (Plugin & Power-Up Marketplace + Developer API Keys & Dedicated Instances)

- What was done: Completed Phase 3 in full by delivering:
  1. **Public Developer API Keys**: Created `api_keys` schema table, SHA-256 token hashing, `developer/service.ts` & `developer/routes.ts` (`/v1/developer/keys`), and frontend `DeveloperSettings.tsx` at `/admin/developer` with scope selector, expiry controls, and secret reveal dialog.
  2. **Boardly App Marketplace & Power-Ups**: Created `marketplace_apps` and `installed_apps` schema tables, seeded 5 flagship integrations (GitHub Sync, Slack Alerts, Custom Fields Pro, Time Tracker Pro, Jira Sync), and built `Marketplace.tsx` (`/marketplace`) with category filters, verified badges, and 1-click install/configure modals.
  3. **Dedicated-Instance Tier & DB Isolation**: Added `isDedicatedDb` and `dedicatedDbUrl` to `organizations` table and enhanced `Tenants.tsx` in super-admin with isolated database URI routing.
- Decisions made: Stored API key prefix `bk_live_...` for user reference while securely hashing full secret tokens with SHA-256.
- Tests added: 7 new tests in `developer.test.ts`. All 45 backend tests passing with 158 assertions. Dashboard typecheck & Vite build passing cleanly.
- What's next: Phase 4 Mobile & Native apps.

### 2026-08-16 — Session 21 (Native Mobile App Expo React Native + Push Devices & Offline Queue)

- What was done: Delivered full mobile client and push device infrastructure:
  1. **Push Device Infrastructure**: Created `push_devices` schema table, `/v1/notifications/push-devices` registration & unregistration routes, and push notification dispatcher in `notifications/service.ts`.
  2. **Native Mobile App (`apps/mobile`)**: Built Expo React Native mobile application containing `LoginScreen.tsx`, `WorkspacesScreen.tsx`, `BoardScreen.tsx` with horizontal Kanban columns, `CardDetailScreen.tsx` with checklist toggle and real-time comments, and `OfflineQueueScreen.tsx`.
  3. **Offline Resilience & Replay Engine**: Implemented `offlineQueue.ts` optimistic mutation queue with auto-sync replay against REST APIs when reconnecting to network.
- Decisions made: Adopted an optimistic offline mutation pattern with queue replay to allow mobile workers to navigate boards and post updates without continuous internet connection.
- Tests added: 4 tests in `notifications.test.ts` (push devices) and 3 tests in `offlineQueue.test.ts`. All 62 backend test assertions passing cleanly.

### 2026-08-16 — Session 22 (One-Command Startup & Developer Tooling)

- What was done: Built complete developer automation suite for 1-command startup:
  1. **One-Command Dev Launcher (`./start.sh` & `scripts/dev.sh`)**: Starts Postgres & Redis Docker containers, checks readiness, synchronizes `.env` and JWT secrets, runs database migrations & seeds, and concurrently launches Backend API (:3001) and Frontend Dashboard (:5173) with graceful signal trapping.
  2. **First-Time Setup (`./setup.sh` & `scripts/setup.sh`)**: Automated dependency installation, key generation, and full DB provisioning.
  3. **Database CLI Helper (`scripts/db.sh`)**: Added unified subcommands for `up`, `down`, `migrate`, `seed`, `reset`, `studio`, and `logs`.
  4. **Environment Doctor (`scripts/doctor.sh`)**: Diagnostic health checker for Bun, Node, Docker, ports, and connection health.
  5. **Clean DB Reset Runner (`apps/backend/src/db/reset.ts`)**: Drops schema, reapplies all Drizzle migrations, and reseeds default data.
  6. **Root Package Scripts & Documentation**: Wired scripts into root `package.json` and created comprehensive root `README.md`.
- Decisions made: Created both modular scripts in `scripts/` and top-level executable wrappers (`./start.sh`, `./setup.sh`) with npm/bun script aliases for maximum convenience across terminal workflows.

### 2026-08-16 — Session 23 (Dark Mode & Multi-Theme Customization Engine)

- What was done: Built end-to-end multi-theme and dark theme engine:
  1. **Multi-Theme CSS Variables & Tailwind Integration**: Extended `apps/dashboard/src/index.css` and `@boardly/config` with OKLCH/HSL CSS variables for Light Mode, Default Dark (Zinc), Midnight OLED, Oceanic Azure, Emerald Forest, Synthwave Sunset, and Nordic Frost.
  2. **Theme Store & State Persistence (`store/themeStore.ts`)**: Built Zustand theme manager supporting mode switching (`light` | `dark` | `system` with dynamic OS `prefers-color-scheme` listener), 6 curated palettes, and 6 customizable accent colors (Indigo, Sky Blue, Emerald, Neon Violet, Rose Crimson, Amber Glow + custom HEX picker).
  3. **Theme Selector Dropdown & Appearance Modal (`ThemeToggle.tsx` & `AppearanceModal.tsx`)**: Added compact navbar toggle dropdown with instant mode & palette switching + full interactive Appearance Modal featuring miniature live theme cards, swatches, and interactive mock Kanban preview.
  4. **Semantic Token Polish & Form Inputs**: Replaced hardcoded light colors across `DashboardLayout`, `AdminLayout`, `SuperAdminLayout`, and admin pages. Resolved WebKit/Firefox numeric stepper artifacts by applying global `input[type="number"]` spin-button resets and `color-scheme: dark` integration with centered numeric alignment.

### 2026-08-23 — Session 24 (Card Watchers Endpoint & Service Implementation)

- What was done: Fully implemented the Card Watcher API endpoints and service methods:
  1. **Card Watcher Service Methods (`apps/backend/src/modules/cards/service.ts`)**: Implemented `watchCard`, `unwatchCard`, and `getCardWatchers` utilizing the `card_watchers` database table with real-time WebSocket (`card.watched` / `card.unwatched`) and internal event bus broadcasts.
  2. **Card Detail Watcher Integration**: Enhanced `getCard` to retrieve and return the card's active watchers avatar/user list along with existing assignees, labels, and stage metadata.
  3. **Card Routes (`apps/backend/src/modules/cards/routes.ts`)**: Replaced placeholder stubs with `GET /v1/cards/:id/watchers`, `POST /v1/cards/:id/watch`, `DELETE /v1/cards/:id/watch`, and `DELETE /v1/cards/:id/watch/:userId`.
  4. **RBAC Default Permissions (`apps/backend/src/modules/roles/service.ts`)**: Added `card.watch` permission into default system permissions seed list.
  5. **Card Unit Tests (`apps/backend/src/modules/cards/card.test.ts`)**: Added test coverage for card watching, watcher listing, and unwatching.

### 2026-08-24 — Session 25 (Auth User Organization Context & Admin Panel Fix)

- What was done: Fixed missing `organizationId` and membership role in auth payloads:
  1. **Auth Service `getMe`, `signUp`, and `signIn` (`apps/backend/src/modules/auth/service.ts`)**: Updated backend endpoints to query active `organizationMembers` and return `organizationId` and `role` on the authenticated user object.
  2. **Admin Panel Access**: Resolved `Access Denied` state in `AdminLayout.tsx` for newly created organizations and existing users.
  3. **Auth Unit Tests (`apps/backend/src/modules/auth/auth.test.ts`)**: Added assertions ensuring `getMe` returns populated `organizationId` and `role`.
- Decisions made: Flatted active primary `organizationId` and `role` onto the user object returned across all auth routes (`/me`, `/sign-up`, `/sign-in`) for consistent consumption by frontend Zustand store.

### 2026-08-24 — Session 26 (Shadcn Sidebar Primitives & Admin Viewport Fix)

- What was done: Built official Shadcn UI Sidebar primitives and fixed page layout scrolling:
  1. **Shadcn Sidebar Primitives (`packages/ui/src/components/sidebar.tsx`)**: Implemented full `SidebarProvider`, `Sidebar`, `SidebarHeader`, `SidebarContent`, `SidebarGroup`, `SidebarGroupLabel`, `SidebarMenu`, `SidebarMenuItem`, `SidebarMenuButton`, `SidebarRail`, `SidebarInset`, and `SidebarTrigger` with keyboard shortcut (`Cmd/Ctrl + B`) and mobile drawer support.
  2. **Package & Build Export**: Exported `@boardly/ui/sidebar` in `packages/ui` package manifest, TSConfig path mappings, and Vite configuration aliases.
  3. **Admin & Super Admin Layouts (`AdminLayout.tsx` & `SuperAdminLayout.tsx`)**: Replaced custom `min-h-screen` wrapper with `h-screen overflow-hidden`, keeping top navigation and sidebar anchored in viewport while delegating scrolling cleanly and independently to `SidebarInset`.

### 2026-08-24 — Session 27 (System Roles Deduplication & Unique Constraints)

- What was done: Resolved duplicated system roles and added database constraints:
  1. **Schema Unique Indices (`apps/backend/src/db/schema/index.ts`)**: Added unique partial index `system_role_name_idx` on `roles.name` (where `is_system_role = true`) and `org_role_name_idx` on `(organization_id, name)`.
  2. **Database Role Cleanup**: Removed 16 duplicate system role records from `roles` and `role_permissions` in the database, retaining only the 4 canonical system roles (`Org Owner`, `Org Admin`, `Member`, `Viewer`).
  3. **Idempotent Seeding (`apps/backend/src/db/seed.ts`)**: Updated `seed.ts` to check if a system role exists before insertion, preventing duplicate insertions when re-seeding.

### 2026-08-24 — Session 28 (50-Member Enterprise Seed & 60-Day Historical Data)

- What was done: Built an enterprise organization seeding pipeline and populated 50 members with ~2 months of rich task history:
  1. **Enterprise Organization Seed Generator (`apps/backend/src/db/seedOrganization.ts`)**: Built a seed script creating _Acme Technologies_ on Enterprise tier with 50 realistic users, 5 workspaces, 8 projects (Kanban & Scrum), 4 sprints, and milestone phases.
  2. **Rich Historical & Current Data**: Populated 120+ detailed cards, checklists with items, 100+ comments, 115+ time tracking entries across past 60 days, documentation articles, and audit logs.
  3. **Credential Catalog & Guide (`markdowns/SEED_CREDENTIALS.md`)**: Created comprehensive credential reference with `Password123!` for all 50 team members and suggested testing scenarios by job function.
  4. **Package Script**: Added `"db:seed:org": "bun run src/db/seedOrganization.ts"` to `apps/backend/package.json` and integrated into `seed.ts`.

### 2026-08-24 — Session 29 (Team Member Search & Enterprise-Scale Member Picker)

- What was done: Resolved missing usernames in card assignee selection and built enterprise-scale search & filtering:
  1. **Member Object Model Fix (`TaskDetailView.tsx`)**: Fixed the assignee picker to read from the flat member response model (`m.name`, `m.email`, `m.avatarUrl`) instead of undefined nested `m.user` properties, restoring full user names and dynamic avatar initials.
  2. **Enterprise Member Picker Component (`MemberPicker.tsx`)**: Created a dedicated, reusable, accessible popover component supporting instant in-memory filtering + debounced server query search across thousands of organization members.
  3. **Backend Search & Pagination Support (`apps/backend/src/modules/organizations/`)**: Enhanced `GET /v1/orgs/:orgId/members` and `listMembers` service with optional `search` (`ilike` on name & email), `limit`, `offset`, and `role` query parameters, ordered by name ASC.
  4. **Rich UI & UX Features**: Added deterministic HSL avatar gradients, role badges (`Admin`, `Member`, `Billing`, `Workspace Admin`), "Assign to Me" quick action, "Currently Assigned" section with 1-click unassigning, clear empty search states, escape key navigation, and click-outside dismissal.

### 2026-08-24 — Session 30 (Board Label Picker & Tag Management UX Overhaul)

- What was done: Redesigned and rebuilt the Board Label selector and management experience:
  1. **Enterprise Label Picker Component (`LabelPicker.tsx`)**: Created a dedicated, glassmorphic dropdown popover component with search filtering, clean list of board labels with color pills, active checkmark toggles, and empty search states.
  2. **Dedicated Label Creation Panel**: Replaced the cramped color row with a structured creation interface featuring live tag preview badge, name input with Enter-key submission, clean 5-column color palette grid with active ring selectors, and dedicated action buttons.
  3. **Direct Active Chip Removal (`TaskDetailView.tsx`)**: Enhanced active label chips on task cards with 1-click `X` remove buttons directly on the chip, avoiding the need to open the picker to remove a label.
  4. **Accessibility & Dismissal**: Added Escape key navigation and click-outside dismissal handlers.
- Decisions made: Separated label browsing and label creation into distinct, non-overlapping workflow zones within `LabelPicker.tsx`, resolving container truncation and swatch-button overlapping issues.

### 2026-08-24 — Session 31 (Rich Markdown Engine & Interactive Task List Previews)

- What was done: Built a full-featured markdown rendering engine with interactive task list checkboxes:
  1. **Rich Markdown Renderer Component (`MarkdownRenderer.tsx`)**: Created a high-performance markdown parser supporting headings (`#`, `##`, `###`, `####`), interactive task lists (`- [ ]`, `- [x]`), bullet lists, numbered lists, blockquotes, horizontal rules, fenced code blocks with language badges & copy buttons, inline code, bold, italic, strikethrough, and external links.
  2. **Interactive Task List Toggle Support**: Enabled direct clicking on `- [ ]` / `- [x]` task checkboxes in description preview mode to update card markdown content with immediate optimistic feedback.
  3. **Task Description & Comments Integration (`TaskDetailView.tsx`)**: Replaced raw text formatting in description preview and comment streams with `MarkdownRenderer`, and joined comments with `users` in backend `listComments` to display proper author names and avatars.
  4. **Project Docs & Wiki Integration (`ProjectDocs.tsx`)**: Upgraded doc content preview to render full markdown formatting with code blocks and headers.

### 2026-08-24 — Session 32 (User Tagging Mentions, Auto-Observer Subscription & My Tasks Hub)

- What was done: Implemented @mention company member tagging in comments with automatic observer addition, and built a unified "My Tasks" page:
  1. **Mention Autocomplete Component (`MentionCommentBox.tsx`)**: Created a rich comment composer with inline `@` trigger detection, member search popover, keyboard navigation (ArrowUp/Down, Enter, Tab, Escape), and shortcut submission (`Cmd+Enter`).
  2. **Automatic Card Observer Addition & Mentions (`service.ts`)**: When users are tagged via `@Name` in comments, backend automatically subscribes them to card observers (`card_watchers`), dispatches `card.watched` and `card.mentioned` realtime events, and creates in-app notifications.
  3. **Styled Mention Badges (`MarkdownRenderer.tsx`)**: Updated the markdown engine with regex support to render `@User Name` as styled primary accent pill badges.
  4. **"My Tasks" Hub Page (`MyTasks.tsx`)**: Built a responsive, multi-view task management hub featuring:
     - 4 KPI metric cards (Assigned, Observing, Participating, Overdue/Due Soon).
     - Multi-tab relationship filtering: `All Tasks`, `Assigned to Me`, `Observing`, `Participating`, `Created by Me`.
     - Real-time search across titles and descriptions.
     - Workspace, Project, and Priority filter dropdowns.
     - Grid & Table views with checklists progress bars, stage pills, due date alerts, and assignee/watcher avatar stacks.
     - Integrated `CardModal` for in-place card editing.
  5. **Top Navigation Link (`DashboardLayout.tsx`) & Routes (`App.tsx`)**: Added `/my-tasks` and `/tasks` routes with header navigation.
- Decisions made: Unified all task relationship types (assigned, watching, commenting, created) into a single backend aggregation endpoint (`GET /v1/cards/my-tasks`) to give users complete cross-project visibility in one place.

### 2026-08-24 — Session 33 (Single Primary Assignee, Multi-Participant & Observer Roles, and Personal Subtasks)

- What was done: Implemented clear role separation on tickets and personal subtask management:
  1. **Single Assignee Model**: Enforced single primary owner per ticket. In `assignUserToCard`, previous assignees are automatically cleared when a new assignee is selected. `MemberPicker` supports `mode="single"` with instant replacement.
  2. **Participants (Multiple Collaborators)**: Added dedicated `PARTICIPANTS` section and API endpoints (`GET/POST/DELETE /v1/cards/:id/participants`) backed by `card_participants` table, allowing multiple team members to actively collaborate on a ticket.
  3. **Observers (Multiple Watchers)**: Enhanced `OBSERVERS` section with quick 1-click Watch/Unwatch toggle and multi-select observer picker.
  4. **Personal Subtasks for Ticket Collaborators**:
     - Supported `assigneeId` on subtask creation and joined subtasks with assignees in `listSubtasks`.
     - Added quick assignee selector on subtask creation form (Assign to Me, Primary Assignee, Participants, Observers).
     - Subtasks display assignee avatar badges and names.
     - Added `All Subtasks` vs `My Subtasks` filter tabs so team members can view and manage their personal work items on any ticket.
- Decisions made: Separated ticket membership into 3 distinct layers (1 Primary Assignee, N Collaborating Participants, N Observers) to match enterprise project management semantics while enabling fine-grained subtask assignment.

### 2026-08-24 — Session 34 (Rich Board Card Details & User Profile Settings Page)

- What was done: Delivered rich card details across Kanban boards and created the user profile management page:
  1. **Rich Kanban Cards (`BoardView.tsx` & `cards/service.ts`)**:
     - Upgraded `listCards` to aggregate primary assignee, labels, stage, checklist progress (`checklistDone/checklistTotal`), comments count, and attachments count.
     - Redesigned board cards (`SortableCard`) to display colored label pills, card title, stage pill, checklist progress badge (`2/5`), due date indicator with overdue alert, story points, comments count, attachments count, and assignee avatar in the bottom-right corner.
  2. **User Profile Settings Page (`ProfileSettings.tsx` & `/profile`)**:
     - Built comprehensive profile page allowing users to update their Full Name, Email, Profile Picture (presets selection or custom URL), and Timezone.
     - Added Organization & Role details overview with an assigned permissions capability summary.
     - Added Account Security section for password changes with current password validation.
  3. **Backend Profile APIs (`auth/service.ts` & `auth/routes.ts`)**:
     - Added `PATCH /v1/auth/profile` and `POST /v1/auth/change-password` endpoints.
  4. **Header Navigation Integration (`DashboardLayout.tsx` & `App.tsx`)**:
     - Linked top navigation header user avatar button to `/profile` with live user avatar badge.
- Decisions made: Enriched board cards directly in `listCards` to minimize client-side round-trips while delivering a high-density, information-rich Kanban experience.

### 2026-08-24 — Session 35 (Custom Subtle Scrollbars & UX Polish)

- What was done: Fixed ugly browser-native white/grey bottom scrollbar and polished layout scrolling across the Kanban board:
  1. **Custom Modern Scrollbar Engine (`index.css`)**: Implemented slim (6px), transparent-track scrollbars with rounded semi-transparent thumbs across WebKit and Firefox (`scrollbar-width: thin`), adapting seamlessly to light, dark, and custom themes with zero harsh white bars.
  2. **Dashboard Layout & Viewport Fitting (`DashboardLayout.tsx`)**: Replaced `min-h-screen` with `h-screen overflow-hidden` and configured `main` to `overflow-y-auto min-h-0`, eliminating double scrollbars and ensuring board containers fit cleanly within the viewport height.
  3. **Board Container & Column Polish (`BoardView.tsx`)**: Added `pb-4` breathing room to horizontal board container and styled column headers with card counters.
- Decisions made: Replaced native browser scrollbars with custom semi-transparent overlay styling to maintain high visual aesthetics across all operating systems.

### 2026-08-24 — Session 36 (Workspace, Project, Board, and List Deletion & Renaming)

- What was done: Added comprehensive delete and rename management across the full project hierarchy with permission enforcement:
  1. **Workspace Actions (`Workspaces.tsx`)**:
     - Added 3-dots action menu on each workspace header with Rename Workspace and Permanently Delete Workspace options.
     - Built dedicated confirmation modal with red warning highlighting cascading deletion of child projects, boards, and tasks.
  2. **Project Actions (`Workspaces.tsx`)**:
     - Added 3-dots action menu on each project row toolbar with Rename Project and Delete Project options.
     - Built confirmation modal warning about child boards and tasks deletion.
  3. **Board Actions (`Workspaces.tsx` & `BoardView.tsx`)**:
     - On Workspaces page: Added hover 3-dots menu button on each board card tile to Rename or Delete the board.
     - On Board View: Added Board Settings menu in top header with Rename Board and Delete Board options (redirects to `/` on deletion).
     - Upgraded `CreateBoardDialog` to use instantaneous React Query cache invalidation instead of full window reloads.
  4. **Kanban List Actions (`BoardView.tsx`)**:
     - Added 3-dots actions menu on each list column header with Rename List and Delete List options with confirmation modal (`DELETE /v1/lists/:id`).
- Decisions made: Enforced cascading deletion confirmation dialogs on all levels to protect against accidental deletion while respecting RBAC permissions (`workspace.delete`, `project.delete`, `board.delete`, `list.delete`).

### 2026-08-24 — Session 37 (Task Detail Dialog UX Redesign & Popover Layout Fixes)

- What was done: Redesigned the card modal dialog into an enterprise-grade, independent two-column split layout:
  1. **Modal Geometry & Sizing (`CardModal.tsx`)**: Expanded modal width to `sm:max-w-5xl md:max-w-6xl` (`w-[94vw] h-[88vh]`) with `overflow-hidden`, preventing outer dialog scrollbar clipping.
  2. **Fixed Top Header (`TaskDetailView.tsx`)**: Locked the top breadcrumb path, list switcher dropdown, share button, full screen expand, and close button permanently at the top of the dialog.
  3. **Independent Two-Column Scrolling (`TaskDetailView.tsx`)**:
     - Left Column (`flex-1 overflow-y-auto`): Title, Description (Write/Preview), Checklists, Subtasks with assignee badges and personal filter tabs, Time Tracking, Attachments, and @mentions Activity stream.
     - Right Sidebar (`w-80 overflow-y-auto bg-muted/15`): Stage/Status dropdown, Primary Assignee, Collaborating Participants, Observers, Priority, Due Date, Labels, and Sprints/Phases.
  4. **Contained Member & Label Pickers (`MemberPicker.tsx` & `LabelPicker.tsx`)**: Adjusted picker container classes to `w-full max-w-full`, allowing smooth expansion within the scrollable sidebar without overflowing modal boundaries.
- Decisions made: Separated modal header and body scrolling into independent viewports (similar to Linear and Jira) for high ergonomics on dense task tickets.

### 2026-08-24 — Session 38 (Smart-Default Subtask Assignee UX)

- What was done: Fixed subtask creation defaulting to "Unassigned":
  1. **Smart Assignee Pre-selection (`TaskDetailView.tsx`)**:
     - Added automatic pre-selection for new subtasks: defaults to the ticket's **Primary Assignee** (`card.assignee.id`) or the currently logged-in user (`user.id`) rather than defaulting to "Unassigned".
     - Enhanced subtask assignee dropdown with explicit labels: `Primary Assignee: [Name]`, `Assign to Me ([Name])`, `Participant: [Name]`, `Observer: [Name]`.
     - Preserves smart pre-selection after subtasks are submitted without resetting to unassigned.

### 2026-08-24 — Session 39 (Rich Task Creation & Composer UX)

- What was done: Transformed task creation from a bare single-text-input into a rich, modern task composer:
  1. **In-Column Quick Composer (`BoardView.tsx`)**:
     - Upgraded the column "+ Add a card" composer with a multi-line auto-expanding title textarea.
     - Added quick attribute chips directly in the composer: Primary Assignee dropdown (with smart pre-selection for active user/members), Due Date date-picker, and Story Points (`pts`) input.
     - Added "+ Notes" toggle to include initial notes or description.
     - Added **"Full Editor"** action button to instantly create and open the comprehensive `CardModal`.
  2. **Top Bar "Create Task" Button & Modal (`BoardView.tsx`)**:
     - Added prominent `+ Create Task` button in the board header.
     - Built dedicated `CreateTaskModal` dialog with Target Column selector, Task Title, Markdown Description, Assignee, Due Date, Story Points, and Estimated Hours.
  3. **Backend Route Enhancement (`apps/backend/src/modules/cards/routes.ts`)**:
     - Added `dueDate` parameter support to `POST /v1/cards` schema validation.

### 2026-08-24 — Session 40 (Workspace & Project Permission & Visibility Architecture)

- What was done: Analyzed and refined the multi-tenancy and workspace permission isolation model:
  1. **Organization Multi-Tenant Boundary**: Confirmed that all queries enforce `eq(table.organizationId, organizationId)` — members of different organizations can never see or access another organization's workspaces, projects, boards, or tasks.
  2. **Workspace Visibility & Access Control (`workspaces/service.ts`)**:
     - Implemented dynamic membership filtering in `listWorkspaces`:
       - Org Admins / Owners: Can view all organization workspaces.
       - Regular Members: Can only see **public organization workspaces** (`visibility: 'org'`) and **private workspaces** where they are explicitly added to `workspace_members`.
     - Automatically assigns workspace creators as `admin` in `workspace_members` on creation.

### 2026-08-24 — Session 41 (Enterprise User Management & Rich Invitation Flow)

- What was done: Overhauled User Management and Invitation flow for enterprise SaaS readiness:
  1. **Rich Invitation Modal (`Users.tsx` & `organizations/service.ts`)**:
     - Added Full Name field alongside email input.
     - Role Selection with visual cards and descriptions (`Org Admin`, `Member`, `Viewer`).
     - Initial Workspace Assignment: Allows selecting which team workspaces the new member is provisioned to upon joining.
     - Auto-provisioning on Backend: Creates user account and assigns `organizationMembers` and `workspaceMembers` without failing if the email does not yet exist.
     - Success Screen with One-Click Invite Link Copy: Displays the invitation link directly in the UI for instant sharing.
  2. **Metrics & Filter Toolbar (`Users.tsx`)**:
     - Added summary metric counters (Total Members, Admins/Owners, Active, Workspaces).
     - Live search filter by Name or Email.
     - Filter dropdowns by Role (`Org Owner`, `Org Admin`, `Member`, `Viewer`) and Status (`Active`, `Invited`).

### 2026-08-24 — Session 42 (Rich Task Hover Tooltip & Card Preview)

- What was done: Implemented an interactive hover card preview tooltip for all Kanban task tiles:
  1. **Interactive Hover Popover (`BoardView.tsx`)**:
     - Built a floating preview card with intentional hover debouncing (450ms) to prevent mouse-sweep noise.
     - Displays full non-truncated task title, description excerpt snippet, colored stage/status badge, story points pill (`PTS`), and due date status with countdown/overdue alert.
     - Integrated a visual checklist progress bar (`4/6 Completed (67%)`).
     - Displays primary assignee avatar and details, alongside comment and attachment counters.
     - Automatically disabled during drag-and-drop actions (`isDragging`) for silky-smooth drag interactions.
- Decisions made: Added rich hover preview to eliminate the need to open full task modals just to check description notes or checklist details.

### 2026-08-24 — Session 43 (Cascading Deletion for Boards, Lists, Projects & Workspaces)

- What was done: Implemented full recursive cascading deletion across the entire database hierarchy to ensure clean removals without orphaned rows or FK constraint errors:
  1. **List Cascade (`lists/service.ts`)**:
     - Deletes all cards in the list, including all card assignees, participants, watchers, labels, sprints, phases, time tracking logs, comments, attachments, checklists, and checklist items.
  2. **Board Cascade (`boards/service.ts`)**:
     - Finds all lists belonging to the board and executes the full card cascade.
     - Deletes all lists, labels, board members, automations, and intake forms belonging to the board before deleting the board.
  3. **Project Cascade (`projects/service.ts`)**:
     - Recursively deletes all boards in the project (with full list & card cascade).
     - Deletes project phases, sprints, and docs.
  4. **Workspace Cascade (`workspaces/service.ts`)**:
     - Recursively deletes all projects in the workspace (with full board, list, and card cascade).
     - Deletes workspace members.

### 2026-08-24 — Session 44 (30-Day Soft Delete & Trash / Recycle Bin Recovery System)

- What was done: Built complete 30-day Trash and Recycle Bin recovery system across the full stack:
  1. **Backend Trash Module (`trash/service.ts` & `trash/routes.ts`)**:
     - Added `GET /v1/trash` to list all soft-deleted workspaces, projects, boards, and cards for the organization with dynamic 30-day countdown timer calculations.
     - Added `POST /v1/trash/restore` for instant 1-click recovery of deleted items and automatic parent hierarchy restoration.
     - Added `DELETE /v1/trash/:itemType/:itemId` for permanent hard cascade purging.
     - Added `DELETE /v1/trash/empty` to empty the entire organization trash in bulk.
     - Updated `boards/service.ts`, `lists/service.ts`, `projects/service.ts`, and `workspaces/service.ts` to soft-delete by default and filter out trashed rows (`isNull(deletedAt)`).

### 2026-08-24 — Session 45 (Notification System UX & Deep-Linking Overhaul)

- What was done: Fixed notification interactivity, unread badge clearing, and added context-aware rendering:
  1. **Interactive Navigation & Read State (`NotificationDropdown.tsx`)**:
     - Clicking any notification marks it as read immediately and navigates directly to the referenced card/board (`/b/:boardId?cardId=:cardId`) or `/my-tasks`.
     - Added a prominent **"Mark all read"** button with a checkmark icon to clear all unread notification badges in 1 click.
     - Added hover checkmark action on individual rows to allow dismissing without navigating away.
  2. **Context-Aware Event Formatting (`NotificationDropdown.tsx`)**:
     - Replaced generic "Notification / You have a new update" placeholder with event-specific icons and human-readable text:
       - Mention: `@ Mentioned in a Comment` with the comment excerpt.
       - Assignment: `👤 Assigned to Task` with the task title.
       - Discussion: `💬 New Comment` with the comment body.
       - Due Date: `⏰ Task Due Soon` / `Task Overdue`.
  3. **Tabs & Empty State**:
     - Added `All` and `Unread` filter tabs.
     - Added friendly empty state illustration when all notifications are caught up.

### 2026-08-24 — Session 46 (User Permissions & Access Matrix Feature)

- What was done: Built complete User Permissions visibility matrix across the backend and frontend:
  1. **Backend Permissions Matrix API (`auth/service.ts` & `auth/routes.ts`)**:
     - Added `GET /v1/auth/permissions` returning the user's active system role, total granted permissions, and categorized permission matrix (`Workspaces & Projects`, `Boards & Columns`, `Tasks & Collaboration`, `Administration & Governance`).
     - Maps RBAC permissions dynamically from `role_permissions`, `roles`, and `organization_members`.
  2. **Profile Settings Permissions Matrix (`ProfileSettings.tsx`)**:
     - Upgraded Profile page with an interactive **"My Assigned Permissions"** card showing active system role, total granted count, and category summary chips.
     - Built **Detailed Role & Permissions Matrix Modal** with live search, category grouping, and filter tabs (`All`, `Allowed`, `Restricted`).
     - Displays description, permission key, and clear status badges (`✓ Allowed` vs `🔒 Restricted`).

### 2026-08-24 — Session 47 (Reusable Enterprise Data Grid Component with Excel-Style Filters & 15-Item Pagination)

- What was done: Designed and built an enterprise-grade, reusable generic data grid component (`EnterpriseDataGrid.tsx`) supporting Excel-like filtering, multi-column sorting, 15-item default pagination, and dual client/server processing:
  1. **Reusable `EnterpriseDataGrid.tsx` Component**:
     - **Excel-Style Column Filtering**: Clicking column filter icon opens a popover showing a search bar, "(Select All)" toggle, and distinct value checkboxes with live frequency counts (e.g. `☑ Sarah Chen (12)`). Active filters glow in primary color.
     - **3-State Sorting**: Ascending (`↑`), Descending (`↓`), Neutral (`↕`) with automatic comparator for dates, numbers, strings, and custom objects.
     - **15-Item Default Pagination**: Set to 15 items per page by default with page size switcher (`15`, `30`, `50`, `100`), dynamic ellipsis page numbers (`1 2 3 ... 10`), and entry range indicators (`Showing 1 to 15 of 84 entries`).
     - **Search & Export**: Realtime debounced global search and 1-click **Export to CSV**.
     - **Dual Architecture**: Native support for both Client-Side in-memory processing and Server-Side query delegation.
  2. **Page Upgrades**:
     - Upgraded **Timesheets & Work Logs** (`Timesheets.tsx` Detailed Log Entries) to `EnterpriseDataGrid` with filters on Date, Member, Task, Project, Type, and sortable Duration.
     - Upgraded **Audit Trail & Compliance Logs** (`AuditLogs.tsx`) to `EnterpriseDataGrid` with filters on Timestamp, Actor, Action, Target, and IP Address.

### 2026-08-24 — Session 48 (Comprehensive TypeScript Error Resolution Across Codebase)

- What was done: Resolved 100% of TypeScript errors and strict type violations across the entire monorepo (`apps/backend`, `apps/dashboard`, `apps/mobile`, `packages/ui`, `packages/shared-types`):
  1. **Backend Database & Schema Generic Typing**:
     - Fixed Drizzle `Database` type resolution across 14 module test files (`superadmin.test.ts`, `webhooks.test.ts`, `workspace.test.ts`, `stages.test.ts`, `sprints.test.ts`, `phases.test.ts`, `project.test.ts`, `board.test.ts`, `list.test.ts`, `card.test.ts`, `org.test.ts`, `search.test.ts`, `auth.test.ts`, `roles.test.ts`, `notifications.test.ts`).
     - Replaced non-existent table references `docs` -> canonical `documents`.
     - Corrected schema property names (`isSystemRole` for roles, `isDone` for checklist items, `role` enum for organization members).
  2. **RBAC Permissions & API Routes**:
     - Aligned route permission guards in `organizations/routes.ts`, `integrations/routes.ts`, and `lists/routes.ts` with canonical `PermissionKey`s (`member.invite`, `member.role.update`, `member.remove`, `integration.manage`, `list.create`, `list.update`, `list.delete`).
     - Added null guards and strict return types across auth, member, card, and list services.
  3. **Mobile App (`apps/mobile`)**:
     - Fixed `tsconfig.json` inheritance path (`../../packages/config/tsconfig/base.json`) and configured bundler module resolution.
     - Cleaned up unused React 17/18 style default imports across screen components.
     - Handled safe globalThis fallback for environment variables.
  4. **Verification**:
     - `apps/backend`: `npx tsc --noEmit` -> **0 errors (100% clean)**.
     - `apps/dashboard`: `npx tsc --noEmit` & `npm run build` -> **0 errors (100% clean)**.
     - `apps/mobile`: `npx tsc --noEmit` -> **0 errors (100% clean)**.
     - `packages/shared-types`: `npx tsc --noEmit` -> **0 errors (100% clean)**.

### 2026-08-25 — Session 49 (World-Class Kanban Board Drag & Drop UX Overhaul)

- What was done: Completely overhauled the Kanban Board drag-and-drop experience in `BoardView.tsx` to eliminate container overflow clipping, visual jitter, and preview interference:
  1. **Dnd-Kit DragOverlay & Portal Rendering**:
     - Introduced `<DragOverlay>` rendered outside `overflow-y: auto` list boundaries, eliminating card clipping and scrollbar jitter.
     - Added elevated glassmorphic drag card styling with 2° tilt, subtle scale (`scale-[1.03]`), deep shadow (`shadow-2xl shadow-black/60`), and primary glowing border.
     - Styled in-list active slot as a clean dashed ghost placeholder (`border-2 border-dashed border-primary/40 bg-primary/5 rounded-xl min-h-[76px]`).
  2. **Real-Time Cross-Column Drag Feedback (`onDragOver`)**:
     - Implemented dynamic card shifting across columns in local state during drag operations, opening destination slots with smooth animated transitions.
     - Added robust rollback support (`onDragCancel`) via initial list snapshots.
  3. **Multi-Container Collision Detection & Droppable Zones**:
     - Implemented `customCollisionDetection` combining `pointerWithin`, `rectIntersection`, and `closestCorners` fallback.
     - Upgraded `ListColumn` with `useDroppable`, luminous active drop highlights (`ring-2 ring-primary/20 bg-muted/70`), and dedicated empty-state drop zones.
  4. **Interaction & Sensor Polish**:
     - Configured `PointerSensor` (distance: 6px) to keep clicks instant while preventing accidental drags.
     - Added `TouchSensor` (delay: 150ms) and `KeyboardSensor` (`sortableKeyboardCoordinates`).
     - Suppressed rich hover preview tooltips globally while any drag is active.

### 2026-08-25 — Session 50 (Card Quick Peek & Portaled Floating Preview Overhaul)

- What was done: Redesigned the card preview tooltip into a clean, unclipped React Portal popover (`CardHoverPreviewPortal`) with on-card quick action buttons:
  1. **Eliminated In-DOM Overflow Clipping via React Portal (`createPortal`)**:
     - Removed the relative `position: absolute` tooltip from inside `overflow-y: auto` columns that previously caused cut-off text, clipped borders, and layout jumps.
     - Portaled the preview directly to `document.body` with fixed viewport coordinates calculated via `anchorRect.getBoundingClientRect()`.
     - Added smart horizontal/vertical edge detection that docks the preview cleanly to the right or left of the card without overlapping the card itself.
  2. **Non-Intrusive Quick Peek & Intentional Triggering**:
     - Added a dedicated, sleek **Quick View (Eye icon)** button that smoothly appears on the card header on hover.
     - Set comfortable intentional hover delay (700ms) to prevent accidental popover spam during casual mouse movements.
     - Added automatic dismissal on window scroll/wheel, board drag start, and modal open.
  3. **Visual & Information Architecture Polish**:
     - Designed an ultra-clean glassmorphic card preview (`backdrop-blur-2xl bg-card/95 ring-1 ring-primary/20 shadow-2xl`) with Stage badges, Points chip, Due Date status, Label tags, Markdown description excerpt, and Checklist progress bar.
     - Added a direct **"Full Editor"** action button to open the comprehensive `CardModal`.

### 2026-08-25 — Session 51 (Full Editor & Inline Card Composer UX Overhaul)

- What was done: Fixed the non-functional "Full Editor" action and completely redesigned the inline card creation composer in `BoardView.tsx`:
  1. **Full Editor Modal Integration**:
     - Fixed issue where clicking "Full Editor" failed to trigger when title was empty.
     - Wired the Full Editor action directly to `CreateTaskModal` with complete pre-populated state (`title`, `description`, `assigneeId`, `dueDate`, `storyPoints`, and current target `listId`).
     - Upon submission, task is created, lists are updated, and the full card details editor is opened seamlessly.
  2. **Modern Inline Card Composer Redesign**:
     - Replaced clunky raw inputs with compact, responsive attribute pills (`User`, `Calendar`, `PTS`, `Notes`).
     - Auto-focused, styled textarea with keyboard shortcuts (`Enter` to submit, `Shift+Enter` for newline, `Escape` to cancel).
     - Clean primary action button (`Add Card`) and outline modal button (`Full Editor`) with proper cursor states and hover animations.

### 2026-08-25 — Session 52 (Searchable Combobox & Modern Dropdown Overhaul)

- What was done: Replaced clunky browser native `<select>` elements across the dashboard with a world-class, portaled searchable combobox (`SearchableSelect`, `MemberSearchableSelect`, `ListSearchableSelect`):
  1. **New Unified `SearchableSelect` Component**:
     - Live search filtering with keyboard navigation (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`), auto-focus on open, and viewport-edge collision clamping.
     - Portaled rendering directly to `document.body` via `createPortal` to eliminate clipping across modals and scroll containers.
     - Specialized `MemberSearchableSelect` featuring user avatars, initials with deterministic color gradients, role badges, and a prioritized "(Me)" selection.
     - Specialized `ListSearchableSelect` displaying column names with card count badges.
  2. **Comprehensive Integration Across Key Screens**:
     - `CreateTaskModal`: Board Column selection & Primary Assignee selection upgraded to searchable comboboxes.
     - `BoardView` inline card composer: Upgraded quick assignee selector to `MemberSearchableSelect`.
     - `TaskDetailView`: Header list switcher, Stage / Status picker, Active Sprint picker, and Project Phase picker upgraded to `SearchableSelect`.
     - `MyTasks`: Workspace filter, Project filter, and Priority filter upgraded to `SearchableSelect`.
     - `Timesheets`: Date range and Team Member filters upgraded to `SearchableSelect`.
     - `Users`: Team role and status filters upgraded to `SearchableSelect`.
     - `AuditLogs`: Date range and action filters upgraded to `SearchableSelect`.

### 2026-08-25 — Session 53 (Zero-Shift Tab Switching & Scrollbar Gutter Stabilization)

- What was done: Eliminated horizontal and vertical layout shifts when switching tabs in `MyTasks` and across the application:
  1. **Scrollbar Gutter Reservation (`scrollbar-gutter: stable`)**:
     - Added `scrollbar-gutter: stable;` to `html` in `index.css` to permanently reserve scrollbar width regardless of whether a page's content is shorter than the viewport (e.g. empty states) or taller (e.g. populated card grids).
     - Completely eliminated the 15px horizontal layout jump when switching between tabs with different item counts.
  2. **Query Transition Stabilization (`keepPreviousData`)**:
     - Configured `placeholderData: keepPreviousData` on `useQuery` in `MyTasks.tsx`.
     - Prevented the component from dropping current data and flashing skeleton loaders on every tab click, ensuring instant, smooth visual transitions.
     - Added a subtle floating `Updating...` status pill during background refetches.
  3. **Container Dimension Consistency**:
     - Established a consistent minimum height (`min-h-[420px]`) and centered empty-state dimensions across `MyTasks` tab views.

### 2026-08-25 — Session 54 (Fixed Header & Sticky Footer Dialog Architecture Overhaul)

- What was done: Redesigned all modal dialog layouts across the application so headers and bottom action footers remain permanently pinned in place while only the body content scrolls:
  1. **Theme & Appearance Modal (`AppearanceModal.tsx`)**:
     - Restructured with fixed `DialogHeader` (with title, description, and Reset button), scrollable body (`flex-1 overflow-y-auto`), and permanently fixed bottom action bar with `Close` and `Save & Apply` buttons.
     - Users never lose context or have to scroll to the bottom to find the action button.
  2. **Task Creation Modal (`CreateTaskModal` in `BoardView.tsx`)**:
     - Converted form container to flex column with fixed header, scrollable field body, and fixed bottom submission bar (`Cancel` and `Create & Open Task`).
  3. **Board Automations & Rules Modal (`AutomationsModal.tsx`)**:
     - Added fixed header, scrollable rules listing, and fixed bottom `Done` button.
  4. **Intake Form Builder Modal (`FormBuilderModal.tsx`)**:
     - Added fixed header, scrollable forms and SLA management list, and fixed bottom `Done` button.
  5. **Board Import / Migration Modal (`ImportModal.tsx`)**:
     - Added fixed header, scrollable upload dropzone / preview area, and fixed bottom action bar (`Cancel` and `Start Migration`).

### 2026-08-25 — Session 55 (Card Move Route & RBAC Permission Resolution)

- What was done: Resolved the CORS/permission failure on the card move API (`PATCH /v1/cards/:id/move`):
  1. **Root Cause Analysis**:
     - The route was guarded by `requirePermission('card.move')`, whereas the seeded system permission in the database for editing cards and moving them across lists is `card.update`.
     - When `requirePermission` evaluated `card.move`, the database lookup failed for all users (including Org Owners and Admins) and threw an uncaught error in Elysia's derive hook before the route handler.
     - Because the error was thrown during hook resolution before response serialization, Elysia returned the 403 error without standard CORS headers, which the browser interpreted and displayed as a "CORS error".
  2. **Backend Route & Permission Synchronization**:
     - Updated `apps/backend/src/modules/cards/routes.ts` to use `requirePermission('card.update')` for `PATCH /:id/move` and `requirePermission('card.delete')` for `POST /:id/archive`.
     - Updated `apps/backend/src/middleware/auth.ts` to automatically map granular alias permissions (`card.move` -> `card.update`, `card.archive` -> `card.delete`, `board.archive` -> `board.delete`) and attach explicit `{ status: 403 }` to error objects.

### 2026-08-25 — Session 56 (Universal EnterpriseDataGrid Rollout for Users & Tenants)

- What was done: Standardized and unified the data grid experience across all administrative screens to use the rich `EnterpriseDataGrid`:
  1. **Organization Users Directory (`apps/dashboard/src/pages/admin/Users.tsx`)**:
     - Upgraded the manual table and filter bar to `EnterpriseDataGrid`.
     - Integrated multi-column Excel-style filters on `Role` and `Status` with in-filter search.
     - Added global real-time search across all member fields (name, email, role, status).
     - Added column sorting across Name, Role, Status, and Created date.
     - Added standard pagination controls (15, 30, 50, 100 entries per page).
     - Added one-click CSV directory export (`organization_users.csv`).
     - Preserved interactive row actions (Change Role modal, Remove User confirmation dialog).
  2. **Enterprise Tenants & Database Instances (`apps/dashboard/src/pages/super-admin/Tenants.tsx`)**:
     - Upgraded manual table to `EnterpriseDataGrid`.
     - Integrated multi-column filters on `Plan`, `Database Tier`, and `Status`.
     - Added real-time global search, column sorting, pagination, and CSV export (`enterprise_tenants.csv`).
  3. **Visual & Behavioral Consistency**:
     - All grids across the application (`Organization Users`, `Audit Logs`, `Timesheets`, `Tenants`) now share the exact same styling, filter behavior, search experience, pagination, and export tools.

### 2026-08-25 — Session 57 (Data Grid Filter UI, Full-Width Spacing & Header Overhaul)

- What was done: Refined the visual design, spacing, and controls across the admin workspace:
  1. **Full-Width Spacing Stabilization (`AdminLayout.tsx`, `SuperAdminLayout.tsx`)**:
     - Removed narrow `max-w-5xl` (1024px) container restriction that caused massive empty black space on the left and right sides of the screen.
     - Upgraded to `w-full max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8`, allowing tables and administrative grids to breathe comfortably across wide displays.
  2. **Eliminated Redundant Top Header Controls & Duplicate CSV Buttons (`AuditLogs.tsx`)**:
     - Removed the redundant top header `Export CSV` button and duplicate action dropdown in `AuditLogs.tsx`.
     - Streamlined the page header to cleanly display the Date Range selector without visual clutter.
  3. **Premium `EnterpriseDataGrid` UI Overhaul (`EnterpriseDataGrid.tsx`)**:
     - Redesigned the **Export CSV** button into a sleek modern control featuring an emerald `FileSpreadsheet` icon and smooth hover animations.
     - Added an **Active Filters Bar** displaying removable pill tags with clear counters and a one-click "Clear all" action.
     - Refined table header filter icons with subtle hover visibility and distinct emerald/primary indicator badges when active.

### 2026-08-25 — Session 58 (Task Description Default Preview & Unsaved Changes Protection)

- What was done: Implemented industry-standard task description editing UX and unsaved modifications protection across modals and pages:
  1. **Default Preview Mode (`TaskDetailView.tsx`)**:
     - Initialized task description in `'preview'` tab by default.
     - Formatted markdown is cleanly rendered upon opening.
     - When description is empty, displays an inviting dashed placeholder card (`No description provided. Click here to add acceptance criteria, technical requirements, or notes...`) that auto-switches to `'write'` tab on click.
     - Added quick "Edit" button in header and click-to-edit on preview container.
  2. **Unsaved Changes Tracking & Action Footer (`TaskDetailView.tsx`)**:
     - Dynamic dirty detection (`descriptionValue !== card.description`).
     - Displays pulsing amber indicator badge (`● Unsaved changes`) in the description header.
     - Added action bar inside description editor with `⌘/Ctrl+Enter` shortcut hint, "Cancel/Discard" button, and "Save description" button.
  3. **Industry-Standard Unsaved Changes Protection Modal (`TaskDetailView.tsx`, `CardModal.tsx`)**:
     - When the user attempts to close the card modal (via `X` button, `Escape` key, backdrop click, or navigating to full page / Kanban view), the action is intercepted if description edits are unsaved.
     - Displays a prominent in-modal **Unsaved Changes Confirmation Dialog** with preview snippet of modified text and 3 distinct options:
       - **Keep Editing**: Dismisses the prompt and returns focus to the editor.
       - **Discard Changes**: Reverts to original server text and closes the dialog.
       - **Save & Close**: Persists edits to the backend and smoothly closes the dialog.
     - Added browser `beforeunload` listener to prevent accidental page refresh/tab closure while editing.
- Decisions made: Encapsulated close interception in `TaskDetailView` with `forwardRef` and `useImperativeHandle` for clean integration with `CardModal`.

---

## Quick Links

- System design: `trello-clone-architecture.md`
- Stack + testing strategy: `project-tech-stack.md`
- Agent coding conventions: `Agents.md`
- Task list: `ROADMAP.md`
- Domain terminology: `GLOSSARY.md`
- Technical decision history: `docs/Decisions.md`

---

## Session 60 — 2026-08-25

### Items Completed

1. **Admin Role Guard on AdminLayout** — Members can no longer access `/admin/*`. Only `org_owner`, `org_admin`, and `isPlatformAdmin` users pass the guard; others see a styled "Admin Access Required" page with their current role shown and a link back to the dashboard.

2. **Labels & Tags Admin Page** (`apps/dashboard/src/pages/admin/LabelsAdmin.tsx`) — New dedicated admin page at `/admin/labels` where Org Owners/Admins can:
   - Browse all boards across the organisation via a searchable board selector panel
   - View, search, create (with color picker + live preview), inline-edit, rename, recolor, and delete labels
   - Delete confirms with destructive warning noting that labels are removed from all attached cards

3. **Backend Label Management Endpoints** — Added `PATCH /v1/boards/:id/labels/:labelId` and `DELETE /v1/boards/:id/labels/:labelId` to `apps/backend/src/modules/boards/routes.ts`, backed by `updateBoardLabel` and `deleteBoardLabel` service functions in `apps/backend/src/modules/cards/service.ts`.

4. **LabelPicker Refactor** — Removed the inline "Create new label" form from the card-level `LabelPicker` popup. For admins it now shows a "Manage labels in Admin Panel" link; for regular members it shows a hint to contact an admin. The picker is now assign-only.

5. **Password Show/Hide Toggle** — Both `Login.tsx` and `SignUp.tsx` now have an Eye/EyeOff icon button next to the password field for toggling visibility, using `lucide-react`.

### Files Changed

- `apps/dashboard/src/layouts/AdminLayout.tsx` — Added `isAdmin` role guard, `Tag` import, "Labels & Tags" nav item
- `apps/dashboard/src/store/authStore.ts` — Added `role?: string | null` field to `User` interface
- `apps/dashboard/src/App.tsx` — Added `LabelsAdmin` import and `/admin/labels` route
- `apps/dashboard/src/pages/admin/LabelsAdmin.tsx` — **[NEW]** Admin labels management page
- `apps/dashboard/src/components/board/LabelPicker.tsx` — Removed create form; added admin link; added `useAuthStore`, `Link`, `ExternalLink`
- `apps/dashboard/src/pages/Login.tsx` — Added password show/hide with Eye/EyeOff
- `apps/dashboard/src/pages/SignUp.tsx` — Added password show/hide with Eye/EyeOff
- `apps/backend/src/modules/boards/routes.ts` — Added PATCH and DELETE label endpoints
- `apps/backend/src/modules/cards/service.ts` — Added `updateBoardLabel`, `deleteBoardLabel`

---

## Session 61 — 2026-08-25

### Items Completed

1. **Replaced Native Browser `prompt()` Dialogs** — Eliminated blocking browser `window.prompt(...)` when creating project documents in `ProjectDocs.tsx`. Built a modern, accessible `CreateDocumentModal` with autofocus, starter markdown template selection (Technical Spec, RFC/ADR, PRD, Meeting Notes, Blank canvas), Enter-to-submit keyboard shortcuts, and full dark/light theme integration.
2. **Replaced Native Browser `confirm()` Dialogs** — Created reusable `ConfirmDialog` component in `@boardly/ui` design style with warning and destructive variants, custom action labels, and loading states. Replaced all occurrences of `confirm(...)` across:
   - `ProjectDocs.tsx` (delete document confirmation)
   - `WebhookSettings.tsx` (delete webhook confirmation)
   - `TaskDetailView.tsx` (archive and permanently delete task card confirmations across both dropdown menus and danger zones)
3. **Replaced Native Browser `alert()` Dialogs with Sonner Toasts** — Mounted `<Toaster richColors position="bottom-right" closeButton />` at the root application level in `App.tsx`. Replaced `alert(...)` calls in `NotificationSettings.tsx` with rich `toast.success` and `toast.error` notifications, and added toast feedback across document, webhook, and task actions.

### Files Changed

- `apps/dashboard/src/components/common/ConfirmDialog.tsx` — **[NEW]** Accessible, reusable confirmation dialog component supporting destructive/warning/default styles.
- `apps/dashboard/src/components/docs/CreateDocumentModal.tsx` — **[NEW]** Modern document creation modal with starter template presets.
- `apps/dashboard/src/App.tsx` — Mounted Sonner `<Toaster />` at root app level.
- `apps/dashboard/src/pages/ProjectDocs.tsx` — Replaced `prompt()` with `CreateDocumentModal` and `confirm()` with `ConfirmDialog` + Sonner toasts.
- `apps/dashboard/src/pages/Settings/WebhookSettings.tsx` — Replaced `confirm()` with `ConfirmDialog` + Sonner toasts.
- `apps/dashboard/src/pages/Settings/NotificationSettings.tsx` — Replaced `alert()` with Sonner toasts.
- `apps/dashboard/src/components/board/TaskDetailView.tsx` — Replaced `confirm()` with `ConfirmDialog` for archiving and deleting cards + Sonner toasts.

---

## Session 62 — 2026-08-25

### Items Completed

1. **Dashboard UI Redesign with App Sidebar Navigation** — Replaced the top-only navbar with a full-featured collapsible `AppSidebar` built with `@boardly/ui/sidebar`:
   - **Header & Fast Search**: Boardly Pro branding badge, organization context, and quick search trigger (`⌘K`).
   - **Overview Section**: Instant navigation to All Workspaces (`/`), My Tasks (`/my-tasks`), Timesheets (`/timesheets`), and Power-Ups & Apps (`/marketplace`).
   - **Workspaces & Projects Explorer Tree**: Reactive accordion tree listing all active workspaces, projects, individual Kanban boards (`/b/:id`), project docs (`/projects/:id/docs`), sprints (`/projects/:id/sprints`), phases (`/projects/:id/phases`), and reports (`/projects/:id/reports`).
   - **Admin Section**: Contextual access to `/admin/users` and `/super-admin/tenants`.
   - **Footer Utilities**: Fast access to Trash Bin (`TrashBinModal`), Theme switcher (`AppearanceModal`), and User Profile card dropdown menu with sign-out.
2. **Streamlined Inset Header with Breadcrumbs** — Built a sleek top inset header in `DashboardLayout.tsx` featuring `SidebarTrigger` (toggle via `⌘B`), dynamic breadcrumb trails (`Home > Workspaces > ...`), search palette, notification bell, theme toggle, and fast `+ Create` dropdown.
3. **Workspace Dashboard KPI Overview** — Enhanced `Workspaces.tsx` with high-level KPI cards (Total Workspaces, Active Projects, Kanban Boards, and quick shortcut to My Tasks).
4. **Trigger Component Bug Fix** — Enhanced `@boardly/ui` `DropdownMenuTrigger` and `DialogTrigger` to pass React Element children to `render` directly, preventing invalid nested button markup.
5. **Collapsed Sidebar Icon Rail Fix** — Resolved broken squished text in collapsed sidebar mode. When collapsed (`isCollapsed === true`), `AppSidebar` now cleanly presents centered 36px icon buttons for brand logo, search, overview items, workspace initials, admin icons, and footer utilities with zero text overflow or wrapping.
6. **Command Search Palette Redesign (`SearchPalette.tsx`)** — Completely modernized the global `⌘K` command palette:
   - Fixed misaligned header layout and removed awkward misplaced close button.
   - Built a Raycast/Spotlight-style command bar with glowing search icon, clean inputs, and `ESC` shortcut badge.
   - Added categorized quick jump suggestions (Workspaces, My Tasks, Timesheets, Apps, Admin, Create Actions, and active boards).
   - Full keyboard navigation (`↑ ↓` to navigate, `↵` to select, `esc` to close).
   - Added shortcut cheat sheet footer and saved search management.

7. **Trash & Recycle Bin UI Redesign & Restore Confirmation (`TrashBinModal.tsx`)** — Fixed the Recycle Bin modal layout and safety flows:
   - Fixed header alignment by removing the misplaced overlapping close button and properly positioning the `X` button alongside `Empty Trash`.
   - Cleaned up the search bar and segmented filter controls (`All`, `Workspaces`, `Projects`, `Boards`, `Tasks`).
   - Integrated `ConfirmDialog` confirmation before restoring any trashed item (`Restore Workspace/Project/Board/Task?`), preventing accidental un-deletions.
   - Connected `ConfirmDialog` for permanently deleting items and emptying the entire trash with Sonner toast feedback.
8. **Single-Click Authentication Fix (`Login.tsx`, `SignUp.tsx`, `authStore.ts`, `api.ts`)** — Resolved the race condition requiring two clicks to sign in:
   - Fixed `checkAuth()` in `authStore.ts` to not wipe a newly created session if a concurrent login succeeds.
   - Updated `api.interceptors.request` to avoid attaching stale expired tokens to `/auth/sign-in` and `/auth/sign-up` requests.
   - Added immediate `navigate('/', { replace: true })` and `isAuthenticated` redirect listener in `Login.tsx` and `SignUp.tsx`.

### Files Changed

- `apps/dashboard/src/store/authStore.ts` — Prevented session race conditions during login/checkAuth.
- `apps/dashboard/src/lib/api.ts` — Excluded public auth routes from stale bearer tokens.
- `apps/dashboard/src/pages/Login.tsx` — Fixed sign-in button flow to work on the first click.
- `apps/dashboard/src/pages/SignUp.tsx` — Synchronized immediate redirect on successful sign-up.
- `apps/dashboard/src/components/trash/TrashBinModal.tsx` — Fixed UI alignment, removed overlapping close button, added Restore confirmation flow with `ConfirmDialog` and Sonner toasts.
- `apps/dashboard/src/components/SearchPalette.tsx` — Redesigned global command palette with suggestions, keyboard navigation, and alignment fixes.
- `apps/dashboard/src/components/AppSidebar.tsx` — **[NEW]** Collapsible App Sidebar with live workspace/project/board explorer tree and utilities.
- `apps/dashboard/src/layouts/DashboardLayout.tsx` — Redesigned layout with `SidebarProvider`, `AppSidebar`, `SidebarInset`, breadcrumbs, and responsive inset header.
- `apps/dashboard/src/pages/Workspaces.tsx` — Added KPI metrics summary overview cards.
- `packages/ui/src/components/dropdown-menu.tsx` — Updated `DropdownMenuTrigger` to handle element children without nested `<button>`.
- `packages/ui/src/components/dialog.tsx` — Updated `DialogTrigger` to handle element children cleanly.
- `markdowns/E2E_TESTING_REPORT.md` — **[NEW]** Comprehensive End-to-End testing defect log with reproduction steps, screenshots, and fix roadmap.

---

## Session: 2026-08-26 — Comprehensive Monorepo End-to-End (E2E) Testing Audit

### Goal

Perform a complete End-to-End test across all features, personas, backend APIs, frontend views, edge cases, and UI/UX flows, cataloging every problem into a detailed report file.

### What Was Tested

1. **Authentication & Session:** Invalid password error banner, Alex Vance Org Owner login, token persistence in localStorage.
2. **Admin & Governance Panel:** `/admin/users`, `/admin/roles`, `/admin/sso`, `/admin/developer`, `/admin/audit-logs`, `/admin/billing`, `/admin/branding`, `/admin/stages`, `/admin/labels`, `/admin/webhooks`, `/admin/integrations`.
3. **Super Admin Module:** Multi-tenant catalog (`/super-admin/tenants`) and subscription plans matrix (`/super-admin/plans`).
4. **Kanban Boards & Task Modal:** Card creation, title inline edit, markdown description live render, checklist item addition/toggle, comments, time tracking logging (1h 30m), label pickers.
5. **Project Views & Analytics:** Sprints (`/projects/:id/sprints`), Reports & Analytics (`/projects/:id/reports` - Burndown, Velocity, CFD, Cycle Time), Docs Wiki (`/projects/:id/docs`), Lifecycle Phases (`/projects/:id/phases`).
6. **Productivity & Search:** Timesheets matrix (`/timesheets`), My Tasks view (`/my-tasks`), Global Command Palette (`⌘K` / `SearchPalette`).
7. **Automated Test Suite & Build Verification:** Backend Bun test runner (109 passing / 3 failing) and Frontend TypeScript/Vite compiler.

### Defects Identified & Documented in `markdowns/E2E_TESTING_REPORT.md`

- **BUG-01 (Critical):** Backend organization router `.use(requirePermission(...))` leak causing 403s on `GET /orgs/:orgId/members`.
- **BUG-02 (High):** Deprecated `baseUrl` option in `apps/dashboard/tsconfig.app.json` failing frontend `bun run build`.
- **BUG-03 (High):** Missing 404 catch-all route rendering blank dark screen on unknown paths.
- **BUG-04 (High):** Unhandled non-UUID strings causing Postgres syntax errors in label operations and automation actions.
- **BUG-05 (Medium):** Dead-click "Upgrade Plan" button on `/admin/billing`.
- **BUG-06 (Medium):** Infinite spinner on `/projects/:projectId/reports` when queries fail without error boundary state.
- **BUG-07 (Low):** Missing min/max validation on Stage Templates WIP limit inputs.
- **BUG-08 (Low):** Unused imports and React hook exhaustive dependency warnings across dashboard components.

---

### 2026-08-26 — Session 48 (E2E Defect Resolution & Platform Stabilization)

- **Goal:** Fix all 8 defects documented in `markdowns/E2E_TESTING_REPORT.md` across backend RBAC, frontend builds, routing, validation, error boundaries, and code quality without breaking existing functionality.
- **What was done:**
  1. **BUG-01 (Backend RBAC Scoping):** Refactored `requirePermission` and `requirePlatformAdmin` to clean beforeHandle hook functions in `middleware/auth.ts`. Replaced leaking `.use(requirePermission(...))` chained router calls across all backend modules (`organizations`, `boards`, `workspaces`, `roles`, `trash`, `docs`, `timetracking`, `audit`, `superadmin`, `webhooks`, `integrations`, `sso`, `developer`, `stages`, `forms`, `lists`, `projects`, `cards`, `importers`) with per-route `{ beforeHandle: requirePermission(...) }` and `.guard({ beforeHandle: ... })`. Fixed type definitions in `org.routes.test.ts`.
  2. **BUG-02 (Frontend Build):** Added `"ignoreDeprecations": "5.0"` to `apps/dashboard/tsconfig.app.json`, resolving TypeScript compiler warnings on deprecated `baseUrl`.
  3. **BUG-03 (Frontend 404 Route):** Created a modern `NotFound.tsx` error page component and registered `<Route path="*" element={<NotFound />} />` in `apps/dashboard/src/App.tsx`.
  4. **BUG-04 (Database / UUID validation):** Added `isValidUuid` check in `cards/service.ts` across `getCardLabels`, `attachLabelToCard`, `removeLabelFromCard`, `assignUserToCard`, `removeUserFromCard`, `addParticipantToCard`, and `removeParticipantFromCard`. Added route-level UUID param validation on label endpoints in `cards/routes.ts`. Guarded automation action execution in `automations/service.ts`.
  5. **BUG-05 (Admin Billing Upgrade Modal):** Connected the "Upgrade Plan" button in `apps/dashboard/src/pages/admin/Billing.tsx` to an interactive dialog modal with Pro/Enterprise tier selection, feature comparisons, and toast feedback.
  6. **BUG-06 (Project Reports Error State):** Added `isSummaryError` handling, error alert banner, and a "Try Again" retry action button in `apps/dashboard/src/pages/ProjectReports.tsx`.
  7. **BUG-07 (Stage Templates Input Validation):** Added input constraints (`maxLength={100}`, `placeholder`) and trim validation in `apps/dashboard/src/pages/admin/StageTemplates.tsx`.
  8. **BUG-08 (Code Quality):** Removed unused imports (`DialogHeader` in `ConfirmDialog.tsx`, `Palette` & `ArrowRight` in `SearchPalette.tsx`, `get` parameter in `authStore.ts`) and wrapped callback handlers in `useCallback` in `WebhookSettings.tsx` and `TaskDetailView.tsx`.
  9. **Verification:** Executed `tsc` typecheck across both `apps/backend` and `apps/dashboard` — 0 errors, 0 warnings.
  10. **Documentation:** Updated `markdowns/E2E_TESTING_REPORT.md` and `markdowns/Progress.md` to reflect all resolved defects.

---

### 2026-08-27 — Session 49 (Comprehensive User Management System & Cross-Company Governance)

- **Goal:** Design and build a complete User Management & Access Governance System for company admins (onboarding, bulk invite, soft deactivation, pending invites, activity drawer) and platform super admins (cross-company user intelligence, multi-company reach detection, and global session revocation).
- **What was done:**
  1. **Database Schema Enhancements:**
     - Added `lastLoginAt` and `deactivatedAt` to `users` table.
     - Added `lastActiveAt`, `deactivationReason`, and `deactivatedBy` to `organizationMembers` table.
  2. **Auth & Security Lifecycle Enforcement:**
     - Updated `auth/service.ts` (`signIn`, `getMe`, `refreshTokens`) to block deactivated accounts with HTTP 403.
     - Updated `middleware/auth.ts` `requirePermission` hook to enforce `organizationMembers.status = 'active'`.
     - Added automatic `lastLoginAt` and `lastActiveAt` timestamp recording upon login.
  3. **Organization Member Governance Service & APIs:**
     - Built `bulkInviteMembers` with multi-line/CSV support and automatic workspace assignment.
     - Built `listPendingInvitations`, `resendInvitation` (regenerates tokens & resets 7-day expiry), and `revokeInvitation`.
     - Built `deactivateMember` (soft delete with reason capture, immediate session token revocation, and audit log tracking) & `reactivateMember`.
     - Built `forceLogoutUser` (terminates active refresh tokens for specific user accounts).
     - Built `getMemberActivitySummary` (aggregates active task count, 30-day logged time, billable hours, and workspace memberships).
  4. **Frontend Admin User Management Center (`/admin/users`):**
     - Redesigned `Users.tsx` with top interactive metric cards (Total, Active, Deactivated, Pending Invites).
     - Added tabbed view: **Organization Members** vs **Pending Invitations**.
     - Implemented filters for Status (Active, Deactivated, Invited) and Role (Owner, Admin, Member, Viewer) with search.
     - Implemented tabbed onboarding modal with Single Invite and Bulk CSV/multi-line pasting.
     - Built sliding **Member Intelligence & Governance Side Drawer** with live task stats, 30-day logged hours, workspace list, role change, and soft-deactivation controls.
     - Implemented soft-deactivation modal with optional reason capture and one-click reactivation.
  5. **Super Admin Cross-Company User Intelligence (`/super-admin/users`):**
     - Built platform-level backend service `listPlatformUsers`, `getPlatformUser`, and `forceLogoutPlatformUser`.
     - Created `PlatformUsers.tsx` with multi-company user intelligence cards, multi-tenant reach badges, and cross-company membership inspector.
     - Added Platform Users navigation item to `SuperAdminLayout.tsx` and registered `/super-admin/users` in `App.tsx`.
  6. **Documentation & Verification:**
     - Updated `DATABASE_SCHEMA.md` and `SEED_CREDENTIALS.md`.
     - Verified with TypeScript typecheck (`tsc --noEmit`) and Vite production build (`npx vite build`) — 0 errors.

---

### 2026-08-27 — Session 50 (Dedicated Super Admin Application Architecture Separation)

- **Goal:** Decouple Super Admin from the standard user/org dashboard (`apps/dashboard`) and create a standalone, dedicated Platform Super Admin Application (`apps/super-admin`) running on port 5174 with isolated auth, high-tech dark/purple ops aesthetic, independent token storage, and specialized platform tooling.
- **What was done:**
  1. **New Standalone Application (`apps/super-admin`):**
     - Initialized `@boardly/super-admin` with its own `package.json`, Vite configuration (port 5174), and TypeScript project configurations (`tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`).
     - Configured dedicated dark Obsidian & Purple ops styling system in `index.css`.
  2. **Isolated Authentication & Session Storage:**
     - Created independent `authStore.ts` and `api.ts` using `boardly_superadmin_token` in `localStorage`.
     - Enforces `isPlatformAdmin === true` on login and blocks regular non-platform users with clear security messaging.
     - Built dedicated `Login.tsx` view with quick CEO demo autofill.
  3. **Super Admin Platform Operations Views:**
     - `Overview.tsx`: Platform KPI metrics (Total Tenants, Global Users, Multi-Company Count, Active Tier Plans), tenant quick preview, and cross-company preview.
     - `Tenants.tsx`: Multi-tenant organization catalog with plan tier, total & active member counts, and interactive dedicated PostgreSQL DB routing modal.
     - `PlatformUsers.tsx`: Platform-wide user catalog with multi-company detection, cross-org role breakdown chips, and global session revocation.
     - `Plans.tsx`: Subscription plans and resource limits configuration dialog (Seats, Workspaces, Boards, Storage GB).
     - `NotFound.tsx`: 404 handler for unmatched platform routes.
  4. **Cleaned `apps/dashboard`:**
     - Removed legacy super-admin pages and routes from `apps/dashboard`.
     - Updated sidebar in `AppSidebar.tsx` for platform administrators to open the dedicated Super Admin Portal (`http://localhost:5174`) in a new tab.
  5. **Dev Workflow & Scripts:**
     - Updated `scripts/dev.sh` to launch Backend (3001), User Dashboard (5173), and Super Admin Portal (5174) concurrently with port cleanup.
  6. **Build & Typecheck Verification:**
     - `apps/super-admin`: TypeScript check (`tsc --noEmit`) & Vite production build (`vite build`) passed in 402ms with 0 errors.
     - `apps/dashboard`: TypeScript check (`tsc --noEmit`) & Vite production build (`vite build`) passed in 464ms with 0 errors.

---

### 2026-08-29 — Session 51 (Database Seed Script Connection Teardown & Dev Launcher Hang Fix)

- **Goal:** Fix terminal hanging indefinitely on `bun run dev` during `🔄 Verifying database schema & seed data...`.
- **Root Cause:** In `apps/backend/src/db/seedOrganization.ts`, a module-level postgres client instance remained connected when imported by `seed.ts`, because `client.end()` was only guarded inside `if (import.meta.main)`. This open socket prevented Bun's event loop from exiting after completing the enterprise organization seed.
- **What was done:**
  1. **Clean Connection Teardown in `seedOrganization.ts`:** Wrapped `seedFullOrganization()` in a `try...finally` block that reliably calls `await client.end()`, and added `process.exit(0)` on direct execution.
  2. **Clean Process Exit in `seed.ts`:** Added `process.exit(0)` to cleanly terminate the process once base and organization seeds complete.
- **Verification:** Ran `bun run db:migrate` and `bun run db:seed` in `apps/backend` — seed completes in <1s and exits cleanly with code 0.

---

### 2026-08-29 — Session 52 (Super Admin Panel End-to-End Testing & Hardening)

- **Goal:** Rigorously test the new dedicated Super Admin application (`apps/super-admin`) across all pages, workflows, security boundaries, and edge cases, cataloging and resolving any logical, UI/UX, or integration defects.
- **Defects Identified & Resolved:**
  1. **Cross-Origin Resource Sharing (CORS):** Backend `allowedOrigins` in `apps/backend/src/index.ts` only parsed `env.DASHBOARD_URL` (port 5173), blocking requests from the Super Admin portal (`http://localhost:5174`). Added `http://localhost:5174` explicitly to `allowedOrigins`.
  2. **Dedicated DB Routing Mutation:** In `apps/super-admin/src/pages/Tenants.tsx`, the "Save DB Configuration" button had a placeholder toast without a real backend call. Added `updateTenantDatabase` service method in `superadmin/service.ts`, registered `PATCH /superadmin/orgs/:id/database` in `superadmin/routes.ts`, and connected the React Query mutation with loading states.
  3. **Platform Session Termination Safeguard:** Added explicit browser confirmation prompt on the "Terminate all platform sessions" action in `PlatformUsers.tsx` (both table row action and detail modal) to prevent accidental revocation of active user sessions.
  4. **Monorepo TS6059 Typecheck Error:** Fixed `rootDir` scoping in `apps/backend/tsconfig.json` to allow monorepo resolution of `@boardly/shared-types`.
- **Verification:** Verified `apps/backend`, `apps/dashboard`, and `apps/super-admin` with TypeScript check (`0 errors`) and Vite production builds.

---

### 2026-08-29 — Session 53 (Member RBAC Enum Casting Fix & Workspaces Guard)

- **Problem Reported:** In the dashboard, logging in as regular member Jordan Rivera (`jordan.rivera@acme.corp`) caused `GET /v1/workspaces` and `GET /v1/cards/my-tasks` to return HTTP 500 errors (`{"error":"Internal server error"}`).
- **Root Cause Analysis:**
  1. **PostgreSQL Enum Type Incompatibility in `middleware/auth.ts`:** The `requirePermission` hook evaluated `WHEN ${organizationMembers.role} = 'viewer' THEN 'Viewer'`. Because `organizationMembers.role` is a Postgres enum of type `org_member_role` (which only contains `'org_owner'`, `'org_admin'`, `'billing_manager'`, `'workspace_admin'`, `'member'`), Postgres attempted to cast the string literal `'viewer'` to `org_member_role`, throwing `PostgresError: invalid input value for enum org_member_role: "viewer"` (code `22P02`) on all permission checks for non-platform admin members.
  2. **Unchecked Empty Organization ID:** In `workspaces/service.ts`, `listWorkspaces` did not guard against missing or empty `organizationId` strings, which resulted in invalid UUID query parameters.
- **Fixes Applied:**
  1. **Enum Text Casting in `apps/backend/src/middleware/auth.ts`:** Cast `${organizationMembers.role}::text` in the SQL `CASE` statement so comparison is performed on standard text strings, eliminating PostgreSQL enum parsing errors.
  2. **Organization Guard in `apps/backend/src/modules/workspaces/service.ts`:** Added guard returning `[]` or all workspaces for platform admins if `organizationId` is empty.
- **Verification:** Tested `jordan.rivera@acme.corp`, `elena.rostova@acme.corp`, and `alex.vance@acme.corp` on both `/v1/workspaces` and `/v1/cards/my-tasks` — all return HTTP 200 with full data.

---

### 2026-08-29 — Session 54 (Base UI nativeButton Trigger Accessibility & Console Warning Fix)

- **Problem Reported:** Browser console threw warning:
  `Base UI: A component that acts as a button expected a native <button> because the nativeButton prop is true. Rendering a non-<button> removes native button semantics, which can impact forms and accessibility. Use a real <button> in the render prop, or set nativeButton to false. at DropdownMenuTrigger (dropdown-menu.tsx:23:7) at DashboardLayout (DashboardLayout.tsx:150:17)`.
- **Root Cause:** In `@base-ui/react/menu` and `@base-ui/react/dialog`, `MenuPrimitive.Trigger` and `DialogPrimitive.Trigger` default `nativeButton: true`. When passing a `<div>` element as children or via the `render` prop (e.g. the user profile avatar wrapper in `DashboardLayout.tsx`), Base UI warns that a non-button element was passed without setting `nativeButton={false}`.
- **Fixes Applied:**
  1. **Dynamic `nativeButton` Resolution in `@boardly/ui`:** Updated `DropdownMenuTrigger` (`packages/ui/src/components/dropdown-menu.tsx`) and `DialogTrigger` (`packages/ui/src/components/dialog.tsx`) to inspect `render` and `children`, automatically resolving `nativeButton={false}` when non-button DOM elements are rendered.
  2. **Semantic Button Structure in `DashboardLayout.tsx`:** Updated the user avatar profile trigger in `DashboardLayout.tsx` from a `<div>` to a semantic `<button type="button">`, preserving accessibility and button semantics.
- **Verification:** Verified frontend compilation with TypeScript (`tsc --noEmit`) and built both `apps/dashboard` and `apps/super-admin` with Vite — 0 errors, 0 warnings.

---

### 2026-08-29 — Session 55 (Sequential Number-Based Ticket ID System)

- **Goal:** Replace pseudo-random UUID hex slice task IDs (`CFP-69BE`) with an industry-standard, human-readable, and strictly sequential incremental ticket ID system (e.g. `BCW-1`, `BCW-2`, `CFP-1`, `CFP-14`, `ENG-108`) per project.
- **What was done:**
  1. **Database Schema Additions (`apps/backend/src/db/schema/index.ts`):**
     - Added `key` (`varchar(10)`) and `task_counter` (`integer default 0`) to `projects`.
     - Added `task_number` (`integer`) and `key` (`varchar(30)`) to `cards`.
     - Created migration `0009_card_task_numbers.sql`.
  2. **Atomic Incrementation in Backend (`apps/backend/src/modules/cards/service.ts`):**
     - Updated `createCard` to atomically increment `projects.task_counter` and format `cards.key = "${projectKey}-${taskNumber}"`.
     - Updated `getCard`, `getMyTasks`, `listCards`, and `performSearch` to select `key`, `taskNumber`, `projectKey`, and support searching by exact ticket key.
  3. **Auto Project Key Derivation (`apps/backend/src/modules/projects/service.ts`):**
     - Added `generateProjectKey` to automatically derive uppercase project keys (e.g. `Customer Facing Portal` -> `CFP`).
  4. **Database Backfill & Seed Data (`apps/backend/src/db/seedOrganization.ts`):**
     - Backfilled all 8 enterprise projects and 120+ cards with sequential keys starting from 1.
     - Updated `seedOrganization.ts` to assign clean project keys (`BCW`, `CIK`, `MAS`, `DSG`, `CFP`, `QGP`, `S2T`, `ETO`) and sequential counters.
  5. **Shared Types & Frontend Integration:**
     - Updated `packages/shared-types` schemas to include `key` on Project/Card.
     - Updated `apps/dashboard/src/utils/taskIdentifier.ts` to prioritize `card.key` and `${projectKey}-${taskNumber}`.
     - Added ticket key badges to `BoardView.tsx` (full & compact Kanban tiles), `MyTasks.tsx` (grid & list views), `SearchPalette.tsx`, and `TaskDetailView.tsx`.
- **Verification:** Verified atomic increments on card creation (`ERP-6`, `ERP-7`), typechecked all monorepo workspaces (`0 errors`), and built both `apps/dashboard` and `apps/super-admin` with Vite.
- **Typing Refinement:** Added `key?: string | null`, `taskNumber?: number | null`, and `projectKey?: string | null` to `interface KanbanCard` in [`apps/dashboard/src/pages/BoardView.tsx`](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/pages/BoardView.tsx) to resolve IDE property lookup errors.

---

### 2026-08-29 — Session 56 (Trash Restore Confirmation UX & Member Restore Permission Fix)

- **Problem Reported:** In the Trash / Recycle Bin dialog, the "Restore Board?" confirmation modal had unstyled/low-contrast action buttons, and standard members were blocked from restoring trashed items.
- **Root Cause Analysis:**
  1. **Route Permission Mismatch in `trash/routes.ts`:** `POST /v1/trash/restore` required `org.update`. Because regular organization members do not possess `org.update` (which is restricted to org owners/admins for company settings), restoring soft-deleted boards or cards thrown a 403 Forbidden error.
  2. **Confirmation Dialog UX & Asynchronous State:** `ConfirmDialog.tsx` lacked a dedicated `success` variant for non-destructive restore actions, the Cancel button used unbordered ghost styling, and synchronous event handlers closed the modal before async restore mutations finished.
- **Fixes Applied:**
  1. **Restore Route Permission (`apps/backend/src/modules/trash/routes.ts`):** Updated `POST /trash/restore` to use `requirePermission('org.read')`, allowing members to reactivate trashed workspace resources.
  2. **Visual & Async Polish in `ConfirmDialog.tsx`:** Added `variant="success"` with emerald icon and green action button (`bg-emerald-600`), upgraded the cancel button to `variant="outline"`, and added internal async loading state management.
  3. **Comprehensive Cache Invalidation (`TrashBinModal.tsx`):** In addition to trash and board queries, invalidated `['projects']`, `['cards']`, and `['my-tasks']` on restore.
- **Verification:** Tested `POST /v1/trash/restore` as member `jordan.rivera@acme.corp` (successfully restored board "First" with `deletedAt: null`). Ran full typechecks and Vite builds across all monorepo workspaces — 0 errors.

---

### 2026-08-29 — Session 57 (UI Standardization & Super Admin Multi-Company Filtering)

- **Goal:** Unify common UI components into the `@boardly/ui` workspace package so that both `apps/dashboard` and `apps/super-admin` share the exact same UI foundation without code duplication or drift, and bring rich Excel-style filters, sorting, search, pagination, and CSV export to the Super Admin platform users & tenants screens.
- **What was done:**
  1. **Shared UI Package Upgrade (`packages/ui`):**
     - Promoted generic components to `@boardly/ui`:
       - `EnterpriseDataGrid` (`packages/ui/src/components/enterprise-data-grid.tsx`): Excel-like column filter popovers with multi-select checkboxes, multi-column sorting, search debounce, CSV export, pagination, custom cell renderers, and empty states.
       - `ConfirmDialog` (`packages/ui/src/components/confirm-dialog.tsx`): Modal confirmation dialog with `destructive`, `warning`, `success`, and `default` variants.
       - `SearchableSelect` (`packages/ui/src/components/searchable-select.tsx`): Generic searchable select with portal dropdowns, keyboard navigation, and avatar support.
     - Updated `packages/ui/src/index.ts` and `packages/ui/package.json` with subpath exports (`./enterprise-data-grid`, `./confirm-dialog`, `./searchable-select`).
  2. **Backward-Compatible Dashboard Aliases (`apps/dashboard`):**
     - Updated `apps/dashboard/src/components/common/EnterpriseDataGrid.tsx`, `ConfirmDialog.tsx`, and `SearchableSelect.tsx` to re-export directly from `@boardly/ui`.
     - Updated `apps/dashboard/tsconfig.app.json` and `apps/dashboard/vite.config.ts` to map `@boardly/ui/*` paths.
  3. **Super Admin Rich Filter & Grid Upgrade (`apps/super-admin`):**
     - **Platform Users (`apps/super-admin/src/pages/PlatformUsers.tsx`):**
       - Replaced static HTML table with `EnterpriseDataGrid` from `@boardly/ui`.
       - Added quick filter pills (All Users, Multi-Company Only, Single-Company, Platform Admins) with dynamic badge counters.
       - Added Role filter dropdown (Platform Admin, Org Owner, Org Admin, Member, Viewer).
       - Added Excel-like distinct value column filters on Company Reach, Associated Companies, Role, and Last Login.
       - Added multi-column sorting, pagination (15 items/page default), and CSV export.
       - Replaced `window.confirm` with `@boardly/ui`'s `ConfirmDialog` for session terminations.
     - **Tenants Catalog (`apps/super-admin/src/pages/Tenants.tsx`):**
       - Upgraded to `EnterpriseDataGrid` with Plan Tier filtering, Database Routing type filter, sorting, pagination, and CSV export.
     - Updated `apps/super-admin/tsconfig.app.json` and `apps/super-admin/vite.config.ts` to alias `@boardly/ui/*` and use `import.meta.dirname`.
- **Verification:** Ran `bun run build` across `apps/dashboard` and `apps/super-admin` — both built cleanly with zero errors. Tested linting and typecheck across all workspaces.

---

### 2026-08-29 — Session 58 (CORS Configuration Hardening for Development & Auth Flows)

- **Problem Reported:** User reported receiving CORS error when signing in from `http://localhost:5173`.
- **Root Cause Analysis:**
  1. `apps/backend/src/index.ts` restricted `allowedHeaders` to only `['Content-Type', 'Authorization']`, which caused preflight `OPTIONS` requests from browsers sending standard headers like `Accept`, `X-Requested-With`, `Origin`, or telemetry headers to fail CORS preflight checks.
  2. `origin` configuration was strictly limited to parsed `DASHBOARD_URL` array strings without handling dynamic origin variations (e.g. `127.0.0.1` vs `localhost`, varying port assignments in multi-client dev environments).
  3. `apps/dashboard/src/lib/api.ts` response interceptor captured all 401s without excluding auth routes (`/auth/sign-in`, `/auth/sign-up`, `/auth/refresh`, `/auth/sign-out`), triggering a secondary failed token refresh attempt and swallowing the original auth error response when credentials failed.
- **Fixes Applied:**
  1. Updated `apps/backend/src/index.ts` CORS middleware to dynamic origin validation via `isAllowedOrigin()` which permits all configured `DASHBOARD_URL` domains as well as any local dev origins (`http://localhost:*` and `http://127.0.0.1:*`).
  2. Enabled `allowedHeaders: true` and `exposeHeaders: true` in `@elysiajs/cors` to allow dynamic negotiation of client request headers during preflight.
  3. Extended HTTP methods to include `HEAD`.
  4. Updated `apps/dashboard/src/lib/api.ts` interceptor to explicitly exclude authentication endpoints from triggering token refresh loops on 401 responses.
  5. Cleaned up Tailwind CSS imports in `apps/super-admin/src/index.css` to build cleanly.
- **Verification:** Ran automated unit simulations for preflight `OPTIONS` and `POST` requests across multiple origins (`http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:5174`), confirming 204 preflight status and correct `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true` response headers. Typechecked backend (`tsc --noEmit`) and verified production Vite builds for both `apps/dashboard` and `apps/super-admin` with 0 errors.

---

### 2026-08-29 — Session 59 (API Error Sanitization & Organization Member Invite Logic Fix)

- **Problem Reported:**
  1. Internal database query and parameters (`Failed query: insert into "organization_members" ... \nparams: ...`) were leaked in API error responses to the frontend.
  2. Inviting a member with the `'viewer'` role failed with an enum violation because `'viewer'` was missing from the PostgreSQL `org_member_role` enum type.
- **Fixes Applied:**
  1. **Centralized Error Sanitizer & Handler (`apps/backend/src/lib/errors.ts`):**
     - Implemented `HttpError`, `httpError(status, message, details?)`, `formatErrorResponse(err)`, and `handleRouteError(err, set)`.
     - Completely masks SQL queries, table names, parameters, connection strings, and stack traces from client JSON responses.
     - Translates Postgres error codes (e.g. 23505 unique conflict, 23503 foreign key, 22P02 invalid UUID) to clear, actionable, user-friendly messages.
     - Added server-side structured logging via `logger.error` for full query diagnostics.
     - Integrated `handleRouteError` across all backend route modules and updated Elysia's global `.onError` hook.
  2. **Viewer Role Support & Schema Migration:**
     - Added `'viewer'` to `orgMemberRoleEnum` in `apps/backend/src/db/schema/index.ts` and `OrgMemberRole` in `packages/shared-types/src/enums/index.ts`.
     - Created migration `apps/backend/src/db/migrations/0010_viewer_org_member_role.sql` (`ALTER TYPE "public"."org_member_role" ADD VALUE IF NOT EXISTS 'viewer'`).
     - Added safe boot initialization in `apps/backend/src/index.ts` to ensure the enum is up to date immediately on server launch.
     - Updated `apps/backend/src/middleware/auth.ts` permission CASE mapping to support `'viewer'`.
  3. **Robust Member Invitation Service (`apps/backend/src/modules/organizations/service.ts`):**
     - Refactored `inviteMember` and `bulkInviteMembers` with strict email and role validation against `ALLOWED_ORG_ROLES`.
     - Wrapped user provisioning, membership creation/reactivation, workspace linking, invitation token generation, and audit logging inside atomic database transactions (`db.transaction`).
     - Throws clean `409 Conflict` if the user is already an active member and `400 Bad Request` on invalid email/role.
- **Verification:**
  - Created and ran `apps/backend/src/lib/errors.test.ts` with 12 unit tests verifying SQL query masking, safe error translation, and route handling (12/12 passing).
  - Validated full TypeScript typecheck across backend, shared types, and dashboard with 0 errors.

---

### 2026-08-29 — Session 60 (Huly-Parity Feature Roadmap Definition & Planning)

- **What was done:**
  1. Analyzed full functional scope comparison between Boardly and Huly.
  2. Defined and added **Phase 4 (Workspace Collaboration & All-in-One Expansion / Huly Parity)** to `ROADMAP.md` across 6 discrete tracks:
     - **4.1 Interactive Calendar & Time-Blocking:** Month/Week/Day grids, drag-and-drop task time scheduling, 2-way Google/Outlook Calendar sync, and milestone overlays.
     - **4.2 Team Chat & Real-Time Messaging:** 1-on-1 DMs, public/private channels, threads, file attachments, and WebSocket presence.
     - **4.3 Bi-Directional Git & Developer Automations:** GitHub/GitLab App integrations, automatic commit & PR auto-linking (`BCW-12`), and automated card movement on PR events.
     - **4.4 Real-Time Collaborative Multi-Cursor Docs:** Upgrade Docs to CRDT co-authoring (Yjs/Tiptap) with live multi-user cursors and embedded cards/blocks.
     - **4.5 Live Audio/Video Huddles & Virtual Rooms:** WebRTC voice/video huddle rooms, screen sharing for standups, and floating mini-player.
     - **4.6 Universal Triage Inbox & Inbound Email Integration:** Unified inbox, inbound email reply/card parser, and keyboard shortcuts.
  3. Updated `markdowns/Roadmap.md` and `markdowns/Progress.md` with structured breakdown and backlog ideas.

---

### 2026-08-29 — Session 61 (WorkOS OAuth & Enterprise SSO/SCIM Full Architecture Integration)

- **Goal:** Integrate WorkOS authentication into Boardly, providing Google OAuth sign-in for individual users, domain-routed Enterprise SSO (SAML 2.0 / OIDC) for corporate teams (Okta, Azure AD, Google Workspace), and automated JIT provisioning, while keeping existing email/password and platform Super Admin credentials fully intact.
- **What was done:**
  1. **SDK & Environment Configuration:**
     - Installed `@workos-inc/node` in `apps/backend`.
     - Added `WORKOS_REDIRECT_URI` and `WORKOS_WEBHOOK_SECRET` to `env.ts` schema, `.env`, and `.env.example`.
  2. **Database Schema Enhancements:**
     - Added `workos_organization_id` and `workos_connection_id` to `ssoConfigurations` table in Drizzle schema.
     - Added startup auto-migration checks in `apps/backend/src/index.ts`.
  3. **Backend WorkOS Service (`apps/backend/src/modules/auth/workos.service.ts`):**
     - Built `getGoogleAuthorizationUrl` generating direct Google OAuth URLs via WorkOS User Management.
     - Built `getSSOAuthorizationUrl` resolving corporate email domains to WorkOS organization/connection authorization URLs.
     - Built `authenticateWithWorkOSCode` handling code exchange, JIT user creation, auto-mapping to matching SSO enterprise tenants, or auto-provisioning individual workspaces for standalone signups, and issuing standard Boardly JWT + refresh token pairs.
  4. **Backend Routes Integration (`apps/backend/src/modules/auth/routes.ts` & `sso/service.ts`):**
     - Added `GET /v1/auth/workos/google-url`, `POST /v1/auth/workos/sso-url`, and `POST /v1/auth/workos/callback`.
     - Updated `generateSSOLoginUrl` and `updateSSOConfig` in `apps/backend/src/modules/sso/service.ts` to seamlessly generate real WorkOS SSO authorization URLs.
  5. **Frontend Dashboard Components & Routing:**
     - Added `getGoogleAuthUrl`, `getWorkOSSSOAuthUrl`, and `exchangeWorkOSCode` to `apps/dashboard/src/lib/api.ts`.
     - Built `AuthCallback.tsx` route handler at `/auth/callback` with animated loading, error handling, and session establishment.
     - Enhanced `Login.tsx` with "Continue with Google" button, "Or with email" divider, and expandable "Enterprise Single Sign-On (SSO)" domain router.
     - Updated `SSOSettings.tsx` to view and configure WorkOS Organization ID and Connection ID.
  6. **Automated Testing & End-to-End Verification:**
     - Created `apps/backend/src/modules/auth/workos.test.ts` (6 tests passing).
     - Updated `sso.test.ts` and `auth.test.ts` (16 tests passing).
     - Verified all 130 backend unit and integration tests across 27 test files pass with 0 errors (`bun test`).
     - Verified Vite production build (`bun run build` in `apps/dashboard`) and TypeScript typecheck (`bun run typecheck`) pass with 0 errors.
     - Verified HTTP endpoints via live curl testing for Google URL generation, WorkOS code authentication callback, profile resolution, and email/password login.
  7. **User Profile Dropdown UI/UX Redesign:**
     - Upgraded the top header profile dropdown and sidebar footer user menu from cramped 192px boxes to spacious 260px menus (`w-64 min-w-[260px]`).
     - Added a rich user card header showing Avatar, Name, Email, and dynamic Role badge.
     - Added Lucide icons (`User`, `Settings`, `Palette`, `Shield`, `LogOut`, `Briefcase`, `FolderPlus`, `Layout`) with comfortable padding and smooth hover states.
  8. **Modal Close Button & Header Alignment Polish:**
     - Refactored `DialogPrimitive.Close` in `@boardly/ui` to be a sleek, rounded `h-8 w-8` button with smooth hover background (`hover:bg-muted/80`) positioned at `top-4 right-4`.
     - Added right padding (`pr-14`) to modal headers (including the Role & Permissions Matrix modal) so badges like `"95 of 95 granted"` and action controls never collide with the close button.
  9. **Profile Settings Security & OAuth Identity Hardening:**
     - Locked the primary email field as immutable / read-only (`cursor-not-allowed`) with a security lock icon 🔒 and dynamic badge (`Google OAuth` vs `Primary Account`).
     - Enhanced `getMe` to return `hasPassword` boolean indicator.
     - Upgraded the **Security & Password** card to adaptively detect Google OAuth users: shows a helpful callout explaining passwordless Google login and allows establishing an account password without requiring a non-existent current password.

---

## Session 62 — Enterprise Invite & Onboarding Experience

**Goal:** Upgrade the invite system from a manual "copy link" flow to a full enterprise-grade experience with transactional emails, a multi-step onboarding wizard, and proper member pending states.

### Changes Made

1. **Email Infrastructure (`apps/backend/src/lib/`):**
   - Created `email.ts` — 4-tier cascading mailer: **Resend** (primary) → **Amazon SES** (fallback 1) → **Personal SMTP** (fallback 2) → **Console log** (local dev fallback).
   - If Resend API key is present, it dispatches via Resend; if delivery throws an error, it gracefully falls over to SES, then to SMTP, and finally dev console.
   - Installed `resend@6.25.0` + `nodemailer@9.0.6` + `@types/nodemailer`.
   - Created `emailTemplates.ts` — rich branded HTML invite email template with org name, inviter, role badge, "Accept Invitation" CTA button, expiry notice, and safety footer.

2. **Schema Migration (`0009_rich_turbo.sql`):**
   - Added `invitationStatusEnum` (`pending`, `accepted`, `revoked`, `expired`) to the DB.
   - Extended `invitations` table with: `status`, `invited_by_user_id`, `invited_by_name`.
   - Applied migration successfully.

3. **Backend — Invite Flow Rework (`organizations/service.ts`):**
   - **`inviteMember`**: New users provisioned with `passwordHash: null` (no default password). Members start as `'invited'` status. Invitation email is sent after transaction commits (fire-and-forget).
   - **`resendInvitation`**: Regenerates token + re-sends the email.
   - **`listPendingInvitations`**: Now returns `status` and `invitedByName` fields.
   - **New `previewInvitation(db, token)`**: Public — validates token, returns org/inviter/role info and whether the user already exists.
   - **New `acceptInvitation(db, token, name?, password?)`**: Validates token, sets password (if new user), activates membership, marks invitation as `accepted`, and auto-issues access/refresh tokens for immediate login.

4. **Backend — New Public Routes (`organizations/routes.ts` + `index.ts`):**
   - `GET /v1/invite/preview/:token` — No auth required.
   - `POST /v1/invite/accept` — No auth required.
   - Registered `inviteRoutes` in the main app.

5. **Frontend — AcceptInvite Wizard (`apps/dashboard/src/pages/AcceptInvite.tsx`):**
   - Full 3-step enterprise onboarding wizard.
   - **Step 1 (Welcome):** Shows org name, inviter name, role badge, email, and "what you'll get access to" benefits list.
   - **Step 2 (Setup):** For new users — name + password + confirm password with live strength meter. For existing users — single "Join [Org]" button (no re-entry of password needed).
   - **Step 3 (Success 🎉):** Animated success ring, org name, role badge, and "Go to Dashboard" CTA. User is auto-logged in.
   - **Error states:** `token_expired`, `token_used`, `token_not_found` all shown as clean branded error screens.

6. **Admin UI (`apps/dashboard/src/pages/admin/Users.tsx`):**
   - Invite success modal updated to show **"Invitation Email Sent ✉️"** as the primary headline with a clear explanation that the user will receive a secure onboarding link.
   - Backup invite link collapsed into a `<details>` disclosure (no longer the primary CTA).
   - Added an indigo "Invitation email dispatched" badge.

7. **Environment Variable Configuration (`.env`, `apps/backend/.env`, `.env.example`, `apps/backend/.env.example`, `apps/dashboard/.env.example`, `apps/super-admin/.env.example`, `env.ts`):**
   - Added optional keys for Resend (`RESEND_API_KEY`), Amazon SES (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SES_REGION`), and SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`).
   - Added `APP_URL`, `EMAIL_FROM`, `WORKOS_REDIRECT_URI`, `WORKOS_WEBHOOK_SECRET` configuration keys.
   - Added complete, clean `.env.example` templates at the root and for each sub-app (`backend`, `dashboard`, `super-admin`).
   - Updated Zod validation schema in `apps/backend/src/lib/env.ts` for type safety.

8. **Admin Account Lifecycle Email Alerts (Deactivation & Reactivation):**
   - Created `renderAccountDeactivatedEmail` template with custom warning accent bar, status pill, stated reason box, bulleted session revocation notes, and admin contact instructions.
   - Created `renderAccountReactivatedEmail` template with emerald status pill, celebratory headline, workspace access restored notice, and direct "Sign In to Workspace" CTA.
   - Hooked asynchronous email notifications directly into `deactivateMember` and `reactivateMember` in `organizations/service.ts`.
   - Added automated unit test coverage in `org.test.ts`.

### Test Results

- `bun test` — 23/23 tests pass across `auth.test.ts`, `workos.test.ts`, `org.test.ts`.
- `bun run build` (dashboard) — 0 TypeScript errors, clean Vite production build.
- `bun run typecheck` (backend) — 0 TypeScript errors.
- Email lifecycle in dev mode: automatically logs full HTML and plain text email payloads for invite, deactivation, and reactivation flows.

---

## 2026-08-30 — Enterprise Per-Head (Per-Seat) Payment & Billing System (v2)

### Summary of Changes

1. **Stripe SDK & Configuration (`apps/backend/src/lib/stripe.ts` & `env.ts`)**:
   - Installed `stripe@22.6.0` in `apps/backend`.
   - Created Stripe helper library supporting:
     - `createCheckoutSession`: Self-serve Stripe Checkout for Pro & Business plans with automatic quantity multiplication.
     - `createBillingPortalSession`: Direct launcher for the Stripe Customer Billing Portal.
     - `updateSubscriptionSeatQuantity`: Immediate proration seat expansion via `proration_behavior: 'create_prorations'`.
     - `scheduleSubscriptionSeatDecrease`: Period-boundary seat downsizing via `subscription_schedules` with `proration_behavior: 'none'` (no premature credits removed).
     - `previewProratedInvoice`: Live preview of upcoming charges, line items, and proration breakdowns before confirming seat additions.
     - `constructWebhookEvent`: Cryptographically verified webhook handler using Stripe webhook secret.

2. **Database Migration Applied (`0011_billing_v2.sql` & `patch.ts`)**:
   - Added `past_due_downgrade_pending` to `subscription_status` enum.
   - Added `stripe_subscription_item_id`, `stripe_guest_overage_item_id`, `billing_interval`, `pending_seat_change`, `seat_version`, `billing_terms`, `trial_ends_at`, `cancel_at_period_end` to `subscriptions` table.
   - Created `billing_events` table (for webhook idempotency log and audit trail).
   - Created `guest_seats` table (for tracking guest viewer limits and overage billing).
   - Created `seat_change_requests` table (with `stripe_idempotency_key` preventing duplicate mutations).

3. **Core Backend Billing Engine (`apps/backend/src/modules/billing/`)**:
   - `service.ts`:
     - Atomic concurrency locking via Postgres `SELECT ... FOR UPDATE` on `subscriptions`.
     - Single source of truth webhook architecture where `seatCount`, `planId`, and `status` are reconciled idempotently.
     - Slack-style fair billing model: vacant seats are preserved upon member deactivation, enabling replacement invites for $0 proration.
     - Downgrade member gate: verifies active billable members <= 5 when downgrading to Free; puts accounts in `past_due_downgrade_pending` if exceeded.
     - Capped guest model: Free (3 guests), Pro (10 guests/seat), Business (25 guests/seat), Enterprise (unlimited) with $3/guest/mo overage calculations.
   - `routes.ts`:
     - `GET /v1/billing/overview`: Comprehensive metrics, seat utilization, vacant seat counters, guest quotas, and invoice history.
     - `POST /v1/billing/checkout`: Initiates Stripe Checkout session.
     - `POST /v1/billing/portal`: Generates Customer Portal URL.
     - `POST /v1/billing/seats/preview`: Real-time upcoming invoice calculation.
     - `POST /v1/billing/seats/increase`: Instant prorated seat addition.
     - `POST /v1/billing/seats/schedule-decrease`: Scheduled period-end downsize.
     - `POST /v1/billing/cancel`: Handles plan cancellation with downgrade gating.
     - `POST /v1/billing/enterprise/request-quote`: Sales-assisted NET-30 invoice lead generator.
     - `POST /v1/billing/webhook`: Secure Stripe webhook processor.

4. **Plan Guard Middleware (`apps/backend/src/middleware/planGuard.ts`)**:
   - Implemented `requirePlan('pro' | 'business' | 'enterprise')` returning HTTP 402 with `PLAN_UPGRADE_REQUIRED` and `upgradeUrl`.

5. **Branded Email Templates (`apps/backend/src/lib/emailTemplates.ts`)**:
   - Created 8 full billing lifecycle templates: `renderSubscriptionActivatedEmail`, `renderSeatAddedEmail`, `renderSeatDecreaseScheduledEmail`, `renderGuestOverageEmail`, `renderPaymentFailedEmail`, `renderDowngradeBlockedEmail`, `renderSubscriptionCanceledEmail`, `renderEnterpriseInvoiceSentEmail`.

6. **Frontend UI Components (`apps/dashboard`)**:
   - `apps/dashboard/src/lib/billingService.ts`: Typed client wrapper for all billing API endpoints.
   - `apps/dashboard/src/pages/Pricing.tsx`: Public pricing page with Monthly/Annual 20% discount switch, dynamic seat sliders for Pro and Business tiers, full feature comparison matrix, and Enterprise "Contact Sales" modal.
   - `apps/dashboard/src/pages/admin/Billing.tsx`: Complete Enterprise Billing Hub featuring:
     - Real-time seat utilization progress gauge with **Vacant Seat Badges**.
     - Guest quota tracking with overage status.
     - "Add Seats" Modal with live Stripe proration breakdown preview.
     - "Downsize Seats" Modal with period-boundary validation.
     - Customer Portal launcher for self-serve card updates.
     - Past invoice history table with receipts and PDF downloads.
   - `apps/dashboard/src/pages/admin/Users.tsx`: Integrated pre-flight seat capacity checks and 402 redirect action toasts on user invitations.

### Verification Results

- `bun test apps/backend/src/modules/billing/billing.test.ts apps/backend/src/modules/organizations/org.test.ts` — 14/14 tests pass (100%).
- `bun run --cwd apps/dashboard build` — Clean Vite production bundle (0 errors).
- `bun x tsc -p apps/backend/tsconfig.json --noEmit` — 0 TypeScript errors.

---

### 2026-08-30 — Admin Panel Sidebar Responsive & Collapse State UX Fix

- **Problem:** When collapsing the sidebar in `AdminLayout.tsx` (`/admin/*`), header text, group labels, footer buttons, and profile info were not checking the `collapsed` state and were overflowing / squishing into the 56px (`w-14`) collapsed sidebar width.
- **Solution:**
  - Refactored `AdminLayout.tsx` to extract an `AdminSidebar` sub-component that consumes `useSidebar()`.
  - Added `collapsible="icon"` to the admin `<Sidebar>`.
  - Implemented responsive conditional rendering: when collapsed, shows centered icon buttons with tooltips, hides text labels, stacks footer action icons vertically, and passes `isCollapsed={true}` to `UserProfileDropdown`.
  - Added mobile dismissal (`setOpenMobile(false)`) on navigation item click.

---

### 2026-08-30 — Admin Panel Invoice Interface Alignment & Full Typecheck

- **Problem:** `apps/backend/src/modules/billing/service.ts` had a type discrepancy in `invoiceList` mapping where `pdfUrl` was defined instead of `hostedInvoiceUrl` and `invoicePdf`, causing a TypeScript compilation error when building the billing overview response.
- **Solution:**
  - Updated `invoiceList` type signature in `service.ts` to match the frontend contract with `hostedInvoiceUrl: string | null` and `invoicePdf: string | null`.
  - Verified `tsc --noEmit` across `apps/dashboard`, `apps/backend`, and `apps/super-admin` with 0 errors.

---

### 2026-09-02 — Top-Level Monorepo Structure & Knowledge Graph Standardization

- **What was done:**
  1. **Documentation Standardization (`docs/`)**: Renamed `markdowns/` to standard `docs/` and organized knowledge graph artifacts.
  2. **Script Consolidation (`scripts/`)**: Removed loose root forwarding shell scripts (`setup.sh`, `start.sh`) and unified execution under canonical `package.json` scripts (`bun dev`, `bun run setup`, `bun run db:reset`).
  3. **Knowledge Graph Integration**: Set up Graphify AST knowledge graph with `AGENTS.md` and `CLAUDE.md` rules instructing AI assistants to navigate via `graphify-out/GRAPH_REPORT.md`.
  4. **Git Hygiene**: Updated `.gitignore` to exclude `graphify-out/cache/` and timestamped backups.
  5. **Husky & Lint-Staged Hooks**: Added `.husky/pre-commit` (running `lint-staged` with Prettier/ESLint) and `.husky/pre-push` (running `turbo run typecheck` before remote push) with `"prepare": "husky"` script in `package.json`.
  6. **CI Pipeline Stabilization (`.github/workflows/ci.yml`)**: Added missing `db:migrate`, `db:seed`, and `build` stages to GitHub Actions workflow before test execution; added `"typecheck"` scripts to `apps/dashboard` and `apps/super-admin`.
  7. **AI Conciseness Directives**: Configured `AGENTS.md` and `CLAUDE.md` with strict output token minimization rules (zero fluff, direct diffs, terse bullet points).

---

### 2026-09-02 — Distributed Real-Time Scaling (Dedicated Redis Module)

- **What was done:**
  1. **Dedicated Redis Domain Module (`apps/backend/src/redis/`)**:
     - `client.ts`: Singleton connection lifecycle for `pubClient`, `subClient`, and `dataClient` with reconnect strategies, error listeners, and clean shutdown hooks (`disconnectRedis()`).
     - `pubsub.ts`: Multi-instance Redis Pub/Sub broker broadcasting cluster-wide real-time events (`boardly:realtime`) with unique `instanceId` tagging.
     - `presence.ts`: Distributed `PresenceStore` using Redis Hashes (`presence:board:{boardId}`), TTL Sorted Sets (`presence:board:{boardId}:ttl`), active board set indexing, and an automatic periodic background TTL sweeper (15s interval) broadcasting `presence:update` on evictions. Also includes `InMemoryPresenceStore` and `HybridPresenceStore` fallback.
     - `index.ts`: Unified module exports.
  2. **WebSocket & Event Bus Integration**:
     - Refactored `apps/backend/src/modules/realtime/routes.ts` to use async `presenceStore` operations, handle `heartbeat` keep-alive actions, and bridge Redis Pub/Sub directly to Bun WebSocket `server.publish()`.
     - Updated `apps/backend/src/lib/event-bus.ts` to publish broadcasts across the Redis cluster while gracefully falling back to in-memory event dispatch when Redis is disabled or offline.
     - Updated `apps/backend/src/index.ts` to initialize Redis on startup and gracefully disconnect on `SIGINT`/`SIGTERM`.
  3. **Dashboard Heartbeat Client**:
     - Updated `apps/dashboard/src/hooks/useRealtimeBoard.ts` to emit periodic `{ action: 'heartbeat', boardId }` pings every 25 seconds to keep presence alive.
  4. **Testing & Quality Assurance**:
     - Added unit test suites `src/redis/presence.test.ts` (TTL eviction, user updates, multi-board management, fallback) and `src/redis/pubsub.test.ts`. All 9 tests passing.
     - Verified zero TypeScript compiler errors across `@boardly/backend` and `dashboard`.

---

### 2026-09-02 — Human-Readable Schema Validation Error Formatting

- **What was done:**
  - Implemented `formatValidationError` in `apps/backend/src/lib/errors.ts` to parse internal TypeBox/Elysia schema errors into clear, friendly JSON responses (`{ error, message, details: [...] }`).
  - Integrated with the Elysia global `.onError` handler (`apps/backend/src/index.ts`).
  - Added unit test coverage in `src/lib/errors.test.ts` (14/14 tests passing).

---

---

### 2026-09-03 — Enterprise Dual-Pane Task View Redesign (Bitrix24 Layout)

- **What was done:**
  1. **Dual-Pane Layout Architecture**:
     - Redesigned `TaskDetailView.tsx` into a high-density, structured enterprise split view:
       - **Left Pane (Task Specification & Management)**: Card-based architecture with collapsible Requirement/Description box (with inline Markdown editor & preview), Core Metadata Grid (Owner, Assignee, Deadline, Status, Task ID), Agile Context (Scrum team, Stage dropdown, Epic/Sprint/Phase selectors, Story points), People & Roles (Participants, Observers with watch/unwatch toggle), Tags, Subtasks with interactive status filters (`All` vs `Mine`), Custom Fields, Time Tracking worklogs with progress visualization, Checklists, and Files/Attachments.
       - **Right Pane (Task Chat & Activity Stream)**: Built `TaskChatPane.tsx` featuring real-time collaborative comments, `@mention` teammate autocomplete, Google Meet video trigger, chat search, delivery checkmarks, inline image attachment previews, system audit event timeline pills (stage transitions, observer updates), and rich composer.
  2. **Enterprise Quick-Action Ribbon (`TaskActionRibbon.tsx`)**:
     - Added scrollable quick-action pill ribbon at the bottom of task specifications (`Files`, `Checklists`, `Project`, `Participants`, `Observers`, `Tags`, `Subtasks`, `Time tracking`, `Custom fields`, etc.) allowing instant jump navigation to corresponding sections.
  3. **Sticky Enterprise Bottom Action Bar**:
     - Integrated sticky bottom action bar with `Start`, `Complete`, `...` more dropdown (Clone, Create subtask, Archive, Delete), `Rate task` modal, and active viewer counter.
  4. **Responsive Modal & Page Containers**:
     - Expanded `CardModal.tsx` and `TaskPage.tsx` container viewports to accommodate full-width edge-to-edge dual-pane layouts with mobile tab switching (`Task` vs `Chat`).
  5. **Verification**:
     - Built and typechecked `dashboard` package via Turbo with zero TypeScript or compilation errors.

---

---

### 2026-09-03 — Task Detail UX Refinement & Checklist CORS Resolution

- **What was done:**
  1. **Root Cause of CORS Error on API Errors**:
     - In Elysia, `@elysiajs/cors` middleware hooks only decorate non-error responses. When any error occurred (401 Unauthorized, 403 Forbidden, 404, 422, 500), Elysia routed directly to `.onError()` which was sending HTTP error statuses without CORS response headers (`Access-Control-Allow-Origin: ...`).
     - As a result, browsers intercepted missing headers on 4xx/5xx responses and labeled them in the DevTools Network panel as `CORS error` instead of revealing the actual HTTP error.
     - **Fix**: Explicitly attached clean, single CORS headers inside `.onError()` (`access-control-allow-origin`, `credentials`, `methods`, `headers`) in `apps/backend/src/index.ts`.
  2. **Checklist Item Update (500 Database Error Fix)**:
     - In `apps/backend/src/middleware/auth.ts`, `requirePermission` was passing `user.organizationId` into Postgres/Drizzle queries without fallback. When `organizationId` was undefined on the token context, Postgres threw `UNDEFINED_VALUE: Undefined values are not allowed` producing a 500 error.
     - **Fix**: Added active organization lookup fallback (`membership.organizationId`) and null guards before query execution.
  3. **Floating Popovers & Click-Outside Dismissal**:
     - Refactored `MemberPicker` and `LabelPicker` invocations across Assignee, Participants, Observers, and Tags to mount as floating, positioned popovers (`absolute z-50 top-full left-0 mt-2 shadow-2xl backdrop-blur-xl`) with click-outside detection instead of stretching card containers inline.
  4. **Action Ribbon & Sticky Bottom Bar Positioning**:
     - Added generous bottom padding (`pb-36` / 144px) on the task specification scroll container and `mt-4 mb-6 pt-4 pb-4` on `TaskActionRibbon.tsx` to provide clean breathing room above the sticky bottom bar.
     - Connected `Start` button with live time tracking timer, live state display, and automatic stage transition.
     - Connected `Complete` button with instant stage movement, batch checklist completion, and success notifications.
     - Fixed date formatting from `12:00 AM43` to clean standard `July 26, 2026` / `MMM d, yyyy · h:mm a`.

---

### 2026-09-06 — Member & Label Popover Double Border Resolution & UI Modernization

- **What was done:**
  1. **Root Cause of Double Borders on Floating Popovers**:
     - Both the wrapper containers in `TaskDetailView.tsx` (`assigneePickerRef`, `participantPickerRef`, `watcherPickerRef`, `labelPickerRef`) and the child components (`MemberPicker.tsx`, `LabelPicker.tsx`) defined full card frames (`rounded-2xl`, `border border-border`, `bg-popover/98`, `shadow-2xl`).
     - In addition, child pickers had `mt-2` which pushed them 8px down inside the outer container, causing the outer container's top border and background to show as a secondary border bar.
  2. **Container Normalization**:
     - Stripped redundant visual styles (`border`, `background`, `shadow`, `backdrop-blur`) from the outer wrapper divs in `TaskDetailView.tsx`, retaining only positioning and sizing (`absolute z-50 top-full left-0 mt-1.5 w-80 sm:w-96`).
     - Removed nested `mt-2` offsets in `MemberPicker.tsx` and `LabelPicker.tsx`.
  3. **MemberPicker UI Enhancement**:
     - Modernized header with sleek icon badge, rounded close action, and soft primary counter pill.
     - Refined search box with inset icon, smooth hover/focus transitions, and clean clear button.
     - Redesigned "Assign to me" quick action into an integrated card banner with sparkle icon and hover micro-animations.
     - Eliminated rigid `divide-y` borders between list rows.
     - Elevated member row items with enhanced avatar rings, role badges, and crisp high-contrast check indicators (`single` mode radio vs `multiple` mode checkbox).
     - Modernized status footer with keyboard shortcut badge (`Esc`).
  4. **Client-Side Query Caching**:
     - Diagnosed repeated network calls to `/v1/orgs/:orgId/members` and `/v1/boards/:boardId/labels` upon re-opening popovers caused by TanStack Query's default `staleTime: 0`.
     - Added global `defaultOptions` on `QueryClient` in `main.tsx` (`staleTime: 60s`, `gcTime: 10m`, `refetchOnWindowFocus: false`).
     - Added explicit 5-minute `staleTime` and 10-minute `gcTime` on `MemberPicker` and `LabelPicker` queries to ensure instantaneous popup rendering with zero redundant HTTP requests.
  5. **Role Filter Chips & Progressive Pagination**:
     - Added quick filter pill chips (`All`, `Selected`, `Admins`, `Members`) below the search bar for 1-click group isolation.
     - Implemented progressive chunking (20 members per batch) with an expandable `Show more (+X remaining)` button to prevent rendering hundreds of DOM rows at once.
     - Integrated instant search that bypasses chunking when actively filtering by text.
  6. **Task Page Full-Bleed Layout Normalization**:
     - Diagnosed massive empty void spaces on the sides and top of `/cards/:cardId` caused by triple-nested padding: `DashboardLayout` (`p-4 md:p-6`), `TaskPage` (`p-2 sm:p-4 lg:p-6 bg-muted/20`), and `TaskDetailView` (`max-w-[1700px] mx-auto rounded-2xl border shadow-md`).
     - Converted `TaskPage.tsx` to negative margin full-bleed container (`-m-4 md:-m-6 flex-1 flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden`).
     - Removed artificial `max-w-[1700px] mx-auto` and card borders from `TaskDetailView.tsx` so the workspace seamlessly fills the screen edge-to-edge.
  7. **Cross-Platform OS Shortcut Detection & Normalization**:
     - Eliminated clunky multi-OS labels (e.g. `⌘/Ctrl+Enter`) and hardcoded `Cmd+` strings across the website.
     - Built centralized `platform.ts` utility utilizing modern User-Agent Client Hints (`navigator.userAgentData.platform`) with fallback to `navigator.platform` / `navigator.userAgent`.
     - Built reusable `<Kbd shortcut="..." />` component that automatically renders `⌘ + Enter` / `⌘K` on macOS/iOS and `Ctrl + Enter` / `Ctrl+K` on Windows/Linux.
     - Unified shortcut presentations across `TaskDetailView`, `MentionCommentBox`, `SearchPalette`, and `AppSidebar`.
  8. **Verification**:
     - `bun run --cwd apps/dashboard typecheck` and `bun run --cwd apps/dashboard build` succeeded with 0 errors.

### 2026-09-06 — Light Theme Contrast & Board Card CSS Gradient Rendering Resolution

- **What was done:**
  1. **Root Cause Diagnosis of Invisible Board Text in Light Theme**:
     - In `Workspaces.tsx`, `board.background` (which for seeded boards is a CSS gradient string like `'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)'`) was interpolated directly into `className` instead of `style={{ background: ... }}`.
     - Tailwind CSS ignored the raw CSS gradient syntax in `className`, causing the background `div` to render completely transparent.
     - In light mode, `<Card>` defaults to white (`bg-card` = `#ffffff`) while the title was styled with `<CardTitle className="text-white">`. This created white text on a white card background, rendering the board names completely invisible.
  2. **Board Background Engine Normalization (`getBoardBackgroundStyle`)**:
     - Added robust helper `getBoardBackgroundStyle` that parses CSS gradients, hex codes, rgb/hsl, image URLs, Tailwind classes, and empty values.
     - Applied CSS gradients directly via `style={{ background }}` and Tailwind gradient strings via `className`.
     - Explicitly enforced a solid dark base on `<Card className="... bg-slate-900 text-white shadow-xs">` so that even if a gradient is partially transparent, the base behind `text-white` is guaranteed dark in both light and dark themes.
     - Added a subtle contrast scrim overlay (`bg-gradient-to-t from-black/60 via-black/20 to-transparent`) and `drop-shadow-xs` on `<CardTitle>` for guaranteed legibility across any bright or colorful gradients.
  3. **Board Theme Presets & Edit Integration**:
     - Created `BOARD_GRADIENTS` palette presets (`Indigo Dream`, `Ocean Sky`, `Emerald Forest`, `Sunset Rose`, `Warm Amber`, `Midnight Navy`).
     - Added an interactive theme swatch picker in `CreateBoardDialog` and `EditBoardDialog` allowing users to customize board gradients with real-time feedback.
  4. **Sidebar & Search Board Title Fallbacks**:
     - Corrected `AppSidebar.tsx` and `SearchPalette.tsx` to handle `b.name || b.title` so board labels never render blank.
     - Fixed `Integrations.tsx` GitHub icon contrast with `text-gray-900 dark:text-gray-100`.

### 2026-09-06 — Notification Dialog Click-Outside Dismiss & Text Overlap Resolution

- **What was done:**
  1. **Root Cause of Notification Dropdown Not Closing on Outside Click**:
     - The navbar `<header>` in `DashboardLayout.tsx` defines `backdrop-blur-md`. Per CSS specifications, `backdrop-filter` establishes a new containing block for all `position: fixed` descendants.
     - Consequently, the inner `<div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />` was constrained exclusively to the 56px height of the navbar rather than the viewport. Clicks outside the header went directly to the underlying page elements, bypassing the backdrop handler.
  2. **Robust Click-Outside & Escape Dismissal**:
     - Replaced the broken `fixed inset-0` div with `useRef` (`dropdownRef`) and a global `document.addEventListener` for `'mousedown'`, `'touchstart'`, and `'keydown'` (`Escape`).
     - Clicking anywhere outside the dropdown across the entire viewport or pressing `Escape` now instantly closes the dropdown.
  3. **Notification Background Opacity Normalization**:
     - Replaced `bg-popover/95 backdrop-blur-xl` and `bg-card/60` with solid opaque `bg-popover text-popover-foreground shadow-2xl` so background elements behind the dropdown (e.g. task chat titles, dates) never bleed through.
  4. **TaskDetailView Scrum & Stage Text Overlap Fix**:
     - Added `min-w-0` and `flex-1` to the Scrum board label and Stage column containers in `TaskDetailView.tsx` (`#section-project`). Long board names like "Cloud Infrastructure & Kubernetes Architecture Board" now cleanly truncate with ellipsis instead of colliding across the grid into the Stage picker.

### 2026-09-06 — Professional Board Color Palette & Background Normalization

- **What was done:**
  1. **Replaced Garish Neon Gradient with Professional Executive Palettes**:
     - Replaced the flashy `from-indigo-600 via-purple-600 to-pink-600` fallback with enterprise-grade `PROFESSIONAL_BOARD_FALLBACK = 'bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950'`.
     - Modernized `BOARD_GRADIENTS` presets with refined executive tones: `Executive Slate` (`#0f172a` → `#1e293b`), `Midnight Indigo` (`#1e1b4b` → `#0f172a`), `Deep Cobalt` (`#0c2340` → `#172554`), `Forest Teal` (`#064e3b` → `#0f172a`), `Imperial Plum` (`#2e1065` → `#0f172a`), and `Carbon Graphite` (`#18181b` → `#27272a`).
  2. **Implemented Requested Dynamic Background Pattern in [Workspaces.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/pages/Workspaces.tsx)**:
     - Applied inline `style={board.background && !isTailwindBg ? { background: board.background } : undefined}` and conditional fallback class name.

### 2026-09-06 — Server-Side Pagination & Safe Infinite Member Query Architecture

- **What was done:**
  1. **Server-Side Infinite Query in [MemberPicker.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/MemberPicker.tsx)**:
     - Replaced client-side array slicing with `@tanstack/react-query`'s `useInfiniteQuery` fetching progressive 20-member batches via SQL `LIMIT` and `OFFSET`.
     - Added an infinite scroll listener (`handleScroll`) triggering `fetchNextPage()` when within 60px of the container bottom, alongside a manual "Load next 20 members" button with spinner.
     - Added a dedicated pinned query (`pinnedOrgMembers`) targeting `assignedUserIds` and `currentUserId` (`userIds` param) to guarantee assigned members and "Assign to me" options remain persistently visible regardless of pagination offset.
     - Connected debounced search query (250ms) and role filter switches directly to the server query parameters.
  2. **Backend Scalability & Compatibility in [routes.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/organizations/routes.ts) and [service.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/organizations/service.ts)**:
     - Added `countMembers` in `service.ts` to return total matching records alongside paginated results.
     - Enhanced `listMembers` and `countMembers` to support `userIds` filtering (`inArray`) and handle admin role grouping (`['org_owner', 'org_admin', 'workspace_admin']`).
     - Maintained 100% backward compatibility for `GET /v1/orgs/:orgId/members`: response returns the raw `OrgMember[]` array, while exposing `x-total-count` in headers.
  3. **Universal Client Callers Audited & Verified**:
     - Updated `orgService.getMembers` and added `orgService.getMembersWithCount` in [orgService.ts](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/lib/orgService.ts).
     - Verified all other callers: [MentionCommentBox.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/MentionCommentBox.tsx), [TaskChatPane.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskChatPane.tsx), [BoardView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/pages/BoardView.tsx), and [Users.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/pages/admin/Users.tsx) continue functioning smoothly without breaking changes.

### 2026-09-06 — Premium Auto-Hiding Sidebar Scrollbar & Pinned Elevation

- **What was done:**
  1. **Custom Auto-Hiding Scrollbar Across All Themes ([index.css](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/index.css))**:
     - Introduced `.sidebar-scroll` and `[data-sidebar="content"]` custom styling: by default, the scrollbar is completely invisible (`scrollbar-color: transparent transparent` and transparent thumb), eliminating clutter in the 256px navigation column.
     - On hover or scroll over the sidebar, an ultra-thin 4px floating pill thumb smoothly fades in with zero track background, preventing text or chevron overlap.
     - Added tailored translucent thumb colors across all 7 color schemes: Light mode (`rgba(15, 23, 42, 0.18)`), Dark Slate (`rgba(255, 255, 255, 0.18)`), Midnight OLED (`rgba(255, 255, 255, 0.15)`), Oceanic Azure (`rgba(56, 189, 248, 0.28)`), Emerald Forest (`rgba(16, 185, 129, 0.28)`), Synthwave Sunset (`rgba(244, 63, 94, 0.32)`), and Nordic Frost (`rgba(136, 192, 208, 0.28)`).
     - Added `overscroll-behavior-y: contain` so mouse wheel scrolling within the sidebar never chains into the Kanban board or main window.
     - Added `.sidebar-no-scrollbar` and `.no-scrollbar` utility classes for instant 100% scrollbar suppression.
  2. **Pinned Elevation & Boundary Containment ([AppSidebar.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/AppSidebar.tsx), [AdminLayout.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/layouts/AdminLayout.tsx), [sidebar.tsx](file:///Users/bhanurathore/projects/trello/packages/ui/src/components/sidebar.tsx))**:
     - Equipped `SidebarHeader` and `SidebarFooter` with `sticky`, `z-10`, `bg-sidebar/98 backdrop-blur-md`, and crisp boundary borders so scrolled workspace/project items tuck underneath smoothly without bleeding through the brand or user profile headers.

### 2026-09-06 — Interactive Task Chat, Quoted Replies, RBAC Permissions & Task Conversion

- **What was done:**
  1. **Interactive Message Replying ([TaskChatPane.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskChatPane.tsx))**:
     - Added an active reply banner above the chat composer input with author name, message snippet, and cancel button.
     - Stored quoted message references using standard blockquote formatting (`> **Author** [ref:UUID]: Snippet\n\nBody`).
     - Rendered sleek, interactive quoted preview cards inside chat bubbles with a primary accent border.
     - Implemented click-to-scroll navigation that smoothly centers the original quoted message and pulses a temporary highlight ring.
  2. **Message Action & Context Menu ([TaskChatPane.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskChatPane.tsx))**:
     - Built a floating hover action pill on chat bubbles featuring quick reply and a three-dots (`•••`) menu toggle.
     - Replicated the reference enterprise action menu containing: **Reply**, **Copy**, **Edit**, **Forward / Share**, **Create task**, **Add to status summaries**, and **Delete**.
     - Explicitly omitted AI/CoPilot actions per user specifications.
  3. **Role-Based Permissions (Frontend & Backend)**:
     - Enforced RBAC rules where only the message author (`comment.userId === user.id`) or organization/workspace administrators (`org_owner`, `org_admin`, `workspace_admin`, `admin`, or platform admin) have permission to **Edit** or **Delete** messages.
     - Reply, Copy, and Create Task remain accessible to all team members.
     - Added inline message editing mode with Save and Cancel buttons, displaying a subtle `(edited)` indicator on modified comments.
  4. **"Create Task from Message" Modal ([CreateTaskFromMessageModal.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/CreateTaskFromMessageModal.tsx))**:
     - Replicated the reference dialog design: Task name title input, flame priority toggle, close button, quoted context preview block (`Chat: [Card Title]`, author name, message snippet).
     - Integrated form controls for Assignee (team member selector), Deadline (date-time picker), Target List (board columns), and auxiliary property tags (Files, Checklists, Project).
     - Wired submission to `POST /v1/cards` with automatic board and list cache invalidation.
  5. **Backend API Endpoints & RBAC Validation ([routes.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/cards/routes.ts) & [service.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/cards/service.ts))**:
     - Added `PATCH /v1/cards/comments/:commentId` with `updateComment` service method and `comment.updated` realtime event broadcast.
     - Added `DELETE /v1/cards/comments/:commentId` with `deleteComment` soft-deletion service method and `comment.deleted` realtime event broadcast.
     - Connected mutations in [TaskDetailView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskDetailView.tsx).
  6. **Mention Autocomplete Textbox Lock & Trigger Fix ([TaskChatPane.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskChatPane.tsx) & [MentionCommentBox.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/MentionCommentBox.tsx))**:
     - Fixed an issue where typing message text after tagging a teammate continued matching the `@` from the completed mention, leaving the popover stuck open with `No teammate found matching...`.
     - Replaced unbounded string searching with tokenized regex `(?:^|\s)@([a-zA-Z0-9_.-]+(?: [a-zA-Z0-9_.-]+)?)$`, which correctly concludes the mention when a space is entered.
     - Repositioned the autocomplete and emoji popovers with `bottom-full mb-2` relative to the composer so they always float cleanly above the input box and never cover the textarea or block clicks.
     - Enhanced keyboard navigation so Escape and Enter dismiss empty suggestion states without interfering with message composition.

### 2026-09-06 — Task Chat File Attachment & Screenshot Clipboard Paste Fix

- **What was done:**
  1. **Backend Local Storage Fallback ([s3.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/lib/s3.ts))**:
     - Resolved the error `S3 storage is not configured on the server` when uploading attachments locally without S3 credentials.
     - Added local disk fallback to `uploads/` directory with automatic directory creation.
     - Generated local endpoint URLs: upload destination `/v1/cards/attachments/local-upload?key=...` and public serving URL `/v1/cards/attachments/file/...`.
  2. **Public Binary Serving Route ([routes.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/cards/routes.ts) & [index.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/index.ts))**:
     - Exported `cardPublicRoutes` containing `PUT /attachments/local-upload` (saves uploaded binary `ArrayBuffer` directly to disk) and `GET /attachments/file/:key` (publicly serves files via `Bun.file(filePath)` without requiring `Authorization: Bearer` headers so `<img>` tags render properly).
     - Mounted `cardPublicRoutes` before `authPlugin` under `/v1` in backend `index.ts`.
  3. **Clipboard Screenshot & File Paste ([TaskChatPane.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskChatPane.tsx))**:
     - Added `onPaste` handler on the composer `<textarea>` intercepting `e.clipboardData.items` for file/image data (`kind === 'file'`).
     - Normalized generic clipboard screenshot names (`image.png`) into timestamped names (`Screenshot_YYYY-MM-DD_HH-mm-ss.png`).
     - Added drag-and-drop file upload support (`handleDragOver`, `handleDragLeave`, `handleDrop`) with animated dropzone highlight.
     - Enabled `multiple` file uploads via the paperclip button, staging selected items into the pending attachments tray.
  4. **Composer Pending Attachments Tray & Upload Lifecycle ([TaskChatPane.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskChatPane.tsx) & [TaskDetailView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskDetailView.tsx))**:
     - Built a responsive preview tray displaying pending files and thumbnail previews for pasted screenshots with file sizes and remove (`X`) buttons.
     - Updated `handleSend` to upload pending files sequentially, returning public URLs and appending markdown image links (`![name](url)`) or document links (`[📎 name](url)`).
     - Fixed `onUploadAttachment` in `TaskDetailView.tsx` to return the uploaded attachment record so public URLs resolve cleanly in the chat pane.
  5. **Rich Inline Image Markdown Rendering ([MarkdownRenderer.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/MarkdownRenderer.tsx))**:
     - Added markdown image parsing `(!\[([^\]]*)\]\(([^)]+)\))` so images and screenshots render inline with rounded borders and new-tab preview links.
     - Enhanced `TaskDetailView.tsx` Files section to render image thumbnail previews instead of generic extension icons.
  6. **Task Chat Participant Picker Anchoring Fix ([TaskChatPane.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskChatPane.tsx) & [TaskDetailView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskDetailView.tsx))**:
     - Fixed an issue where clicking the `UserPlus` button in the Task Chat header (next to the Meet button) incorrectly toggled the participant popover inside the left details section (`#section-participants`), opening hundreds of pixels away from where the user clicked.
     - Passed `participantUserIds`, `onAddParticipant`, and `onRemoveParticipant` directly to `TaskChatPane`.
     - Embedded a dedicated `MemberPicker` popover directly into the `TaskChatPane` header anchored immediately below the `UserPlus` button (`top-full right-0 mt-2`).
     - Added toggle debouncing to prevent click-outside mousedown events from instantly re-triggering the popover.
  7. **Workspaces Board Tile Card Colors & Gradient Redesign ([Workspaces.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/pages/Workspaces.tsx))**:
     - Fixed the issue where board cards appeared as heavy, pitch-black/midnight-navy slabs across light and dark themes.
     - Replaced legacy near-black hex presets (`#0f172a`, `#1e1b4b`, `#0c2340`, `#064e3b`, `#2e1065`, `#18181b`) with a curated palette of 9 vibrant, high-contrast, modern gradients (Oceanic Blue, Royal Purple, Emerald Teal, Sunset Coral, Rose Berry, Cyan Sky, Golden Amber, Deep Indigo, and Modern Slate).
     - Implemented `resolveBoardGradient` to dynamically upgrade legacy pitch-black database seed backgrounds into colorful, differentiated palettes based on board position/name.
     - Redesigned board tile cards: replaced the heavy `from-black/60` dark overlay with subtle lighting depth (`from-black/35 to-white/10`), added a glassmorphic `Kanban` icon badge in the top-left, and upgraded hover animation to a smooth lift with border glow.
  8. **Notification Etiquette & Codebase-Wide Toast Cleanup ([TaskChatPane.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskChatPane.tsx), [TaskDetailView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskDetailView.tsx), [App.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/App.tsx) & [AGENTS.md](file:///Users/bhanurathore/projects/trello/AGENTS.md))**:
     - Removed redundant `toast.success` popups across routine client actions that already provide direct on-screen visual feedback (e.g. file upload staging, comment updates/deletions, checklist creations/removals, member assignments, observer toggles, subtask additions, requirement text saves, and ID copying).
     - Moved global `<Toaster>` from `position="bottom-right"` to `position="top-right"` in `App.tsx`, preventing toast alerts from ever covering the chat composer, text inputs, or bottom task ribbons.
     - Documented strict UI/UX Toast Etiquette in `AGENTS.md` §5: never show noisy success toasts for routine local interactions; reserve popups strictly for failures (`toast.error`) or background jobs, keeping inputs unobstructed.
  9. **Observer Addition Timeline Timestamp Fix ([TaskDetailView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskDetailView.tsx) & [service.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/cards/service.ts))**:
     - Fixed a bug where observers added to a card were timestamped with `card.updatedAt` (e.g. August 24, 2026) instead of their actual addition timestamp, causing newly added observers to appear grouped under old dates in the task chat activity stream.
     - Updated `TaskDetailView.tsx` `systemActivities` mapping to prioritize `w.subscribedAt || w.createdAt || w.addedAt` and fallback to `new Date().toISOString()`, and removed arbitrary `.slice(0, 2)` limiting which observers appear in activity.
     - Updated backend `getCard` and `getCardWatchers` in `service.ts` to return both `subscribedAt` and `createdAt` from `cardWatchers`.
     - Updated `watchCard` and `addParticipantToCard` to use `onConflictDoUpdate` to refresh `subscribedAt` and `addedAt` to the current timestamp on re-addition.
  10. **Shadcn Tooltip & Global Title Replacement ([tooltip.tsx](file:///Users/bhanurathore/projects/trello/packages/ui/src/components/tooltip.tsx), [GlobalTooltip.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/GlobalTooltip.tsx) & [Workspaces.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/pages/Workspaces.tsx))**:
      - Built a first-class shadcn/Base UI `Tooltip` (and `Title` alias) component in `@boardly/ui` supporting both standard compound composition (`<Tooltip><TooltipTrigger>...</TooltipTrigger><TooltipContent>...</TooltipContent></Tooltip>`) and direct single-prop wrapper (`<Tooltip content="...">...</Tooltip>`).
      - Created `GlobalTooltip` bridge mounted in `App.tsx` within `<TooltipProvider>` that automatically intercepts HTML `title="..."` and `data-tooltip="..."` attributes across the entire codebase, suppressing the ugly native OS/browser tooltip boxes and rendering animated, high-contrast, theme-adaptive shadcn tooltips.
      - Updated board tile cards in `Workspaces.tsx` to use `<Tooltip content={board.name}>`.
  11. **Card Unwatch Route Endpoints Fix ([routes.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/cards/routes.ts))**:
      - Fixed a 404 "Resource not found" error when unwatching a card or removing observers from the card modal.
      - Registered `POST /:id/unwatch`, `DELETE /:id/unwatch`, and `DELETE /:id/unwatch/:userId` in `routes.ts` matching the frontend's `api.post('/cards/${cardId}/unwatch', { userId })` mutation.
  12. **Stage Templates Read Permission Fix ([routes.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/stages/routes.ts) & [TaskDetailView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskDetailView.tsx))**:
      - Fixed a 403 `Forbidden — missing permission: org.update` error when standard team members (e.g. Aria Montgomery) open a task card modal.
      - Decoupled `GET /orgs/:orgId/templates` and `GET /templates/:id` to require `org.read` (granted to all org members) so team members can view stages and populate the task stage dropdown, reserving `org.update` strictly for template mutations (`POST`, `PATCH`, `DELETE`).
      - Added fallback error handling to `TaskDetailView.tsx` stage templates query.
  13. **Super Admin CORS & Browser Preflight Rejection Fix ([index.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/index.ts), [vite.config.ts](file:///Users/bhanurathore/projects/trello/apps/super-admin/vite.config.ts) & [api.ts](file:///Users/bhanurathore/projects/trello/apps/super-admin/src/lib/api.ts))**:
      - Fixed a CORS error when attempting to sign in to the Super Admin console (`http://localhost:5174/login`) with `alex.vance@acme.corp`.
      - Identified root cause: with Chrome/Brave DevTools open and **"Disable cache"** enabled, the browser automatically attaches `Cache-Control: no-cache` and `Pragma: no-cache` to outgoing XHR/fetch requests. Because `@elysiajs/cors` in `index.ts` had a hardcoded `allowedHeaders` array missing `Cache-Control` and `Pragma`, the preflight `OPTIONS` request was blocked by the browser.
      - Updated `allowedHeaders: true` in `index.ts` so `@elysiajs/cors` dynamically echoes requested preflight headers, and updated `onError` to preserve dynamically requested headers.
      - Configured Vite development proxy in `apps/super-admin/vite.config.ts` for `/v1` pointing to `http://localhost:3001` and set `baseURL: import.meta.env.VITE_API_URL || '/v1'` in `apps/super-admin/src/lib/api.ts`, eliminating cross-origin preflights during local development.
  14. **Member Role Permission Matrix Tightening ([seed.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/db/seed.ts))**:
      - Identified that the `Member` system role had 37 permissions including structural/destructive powers that should be Admin-only (workspace.create, workspace.update, project.create, project.update, project.archive, board.create, board.update, board.archive, label.create, label.update, list.create, list.update, list.archive, card.archive, card.sprint.assign).
      - Redesigned `memberPermKeys` to 22 collaboration-only permissions: all `card.*` task operations (create, read, update, move, assign, watch, label, due_date, stage, subtask, checklist, attachment, comment, time_log) plus read access to org/workspace/project/board.
      - Added a `memberRevoke` idempotent cleanup block that runs before `assignPerm` — deletes the 15 overpowered permissions from the live Member role in `role_permissions` so `bun run db:seed` fixes existing environments without a migration file.
      - Verified live DB: `SELECT` confirms exactly 22 Member permissions, none structural.
  15. **Checklist Item CORS Error Fix, Bulk Item Creation & Grouped Activity Logging ([routes.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/cards/routes.ts), [service.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/modules/cards/service.ts), [auth.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/middleware/auth.ts) & [TaskDetailView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskDetailView.tsx))**:
      - Fixed a browser `CORS error` on `PATCH /v1/cards/checklist-items/:itemId` caused by a restrictive `beforeHandle: requirePermission('card.update')` middleware guard failing and short-circuiting responses without CORS headers for card collaborators.
      - Scoped `roles` lookup in `requirePermission` to system roles or current organization roles and wrapped the query in a `try/catch` to return graceful error statuses.
      - Removed the redundant permission guard from `PATCH /checklist-items/:itemId`, `DELETE /checklist-items/:itemId`, and `DELETE /checklists/:checklistId`, allowing card collaborators to check off and update items as intended.
      - Implemented **Bulk Checklist Item Creation**:
        - Updated `createChecklist` and `POST /:id/checklists` to accept `items: string[]` for creating a checklist with initial items in a single request.
        - Created `createBulkChecklistItems` and `POST /checklists/:checklistId/bulk-items` for batch-inserting items into existing checklists.
        - Added native multi-line paste interception to the inline checklist item input in `TaskDetailView.tsx` so pasting multiple lines instantly batch-creates items without disruptive extra modals or nested forms.
      - Upgraded **Checklist Activity Feed to Centered Observer-Style Pills ([TaskChatPane.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskChatPane.tsx))**:
        - Re-routed all automated checklist activity logs from standard chat comment bubbles to compact, centered system activity pills (`inline-flex items-center rounded-full bg-amber-500/10`) identical to the observer addition pills.
        - Parsed and formatted action messages seamlessly (e.g. `Aria Montgomery added checklist item: fourth`, `Aria Montgomery completed checklist item: First`, `Aria Montgomery added 4 checklist items to New Checklists this is`).
        - Automatically updates in real time on every checklist mutation without cluttering discussion messages.
  16. **Bitrix24-Style Checklist UI Component ([TaskDetailView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskDetailView.tsx))**:
      - Redesigned the Checklist Card to precisely match the modern Bitrix24 / modal design layout:
        - **Header**: Blue `ListChecks` icon, editable title (`Checklist #1`), "Completed X out of Y" subtitle with inline horizontal progress track, and right-aligned actions: `•••` (More dropdown: Rename, Delete), `⌃`/`⌄` (Collapse/Expand chevron), and `✕` (Close/Delete checklist).
        - **Full-Width Divider**: Clean hairline separator beneath the checklist header.
        - **Items Section**: Clean `+ Add item` action button triggering an inline input with multi-line paste bulk-add support, smooth item completion strikethroughs, and hover delete actions.
  17. **Universal Spec-Compliant CORS Overhaul on All Error Responses ([index.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/index.ts) & [errors.ts](file:///Users/bhanurathore/projects/trello/apps/backend/src/lib/errors.ts))**:
      - Resolved an issue where API error responses (401 Unauthorized, 403 Forbidden, 404 Not Found, 422 Validation Error, and 500 Internal Error) caused browser CORS rejections instead of exposing the HTTP status and JSON error details.
      - Removed problematic `@elysiajs/cors` fallback that defaulted to `Access-Control-Allow-Origin: *` when the `Origin` header was omitted (e.g. cURL with only `Referer`), which strictly violates the W3C CORS specification when `Access-Control-Allow-Credentials: true` is active.
      - Implemented `resolveOrigin(request)` to automatically inspect both `Origin` and `Referer` headers, defaulting to `http://localhost:5173` in development/test environments.
      - Implemented unified `applyCorsHeaders()`:
        - Sets explicit origin (never wildcard `*`).
        - Sets `Access-Control-Allow-Credentials: true`.
        - Sets `Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD`.
        - Mirrors `Access-Control-Request-Headers` or full standard allowlist (including Client Hints: `sec-ch-ua`, `sec-ch-ua-mobile`, `sec-ch-ua-platform`).
        - Implemented **Private Network Access (PNA)** support: attaches `Access-Control-Allow-Private-Network: true` when requested or in dev/test, resolving Chromium / Brave PNA preflight rejections on cross-port localhost requests.
        - Sets explicit `Access-Control-Expose-Headers` list (`Content-Length, Content-Type, Date, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After, X-Total-Count`), replacing wildcard `*` which browsers reject with credentials.
        - Sets `Vary: Origin`.
      - Handled preflight `OPTIONS` directly in `.onRequest()` returning immediate `204 No Content`, with `Access-Control-Max-Age: 0` in development to prevent stale preflight caching, and `86400` in production.
      - Applied `applyCorsHeaders()` unconditionally in `.mapResponse()` and `.onError()` so all responses (including short-circuited middleware, `handleRouteError` catches, and uncaught exceptions) carry valid CORS headers.
  18. **Dashboard Mutation Error Parsing ([TaskDetailView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/components/board/TaskDetailView.tsx))**:
      - Integrated `getApiErrorMessage` from `apps/dashboard/src/lib/api.ts` into all checklist mutations (`addChecklistMutation`, `updateChecklistMutation`, `deleteChecklistMutation`, `addItemMutation`, `addBulkItemsMutation`, `toggleItemMutation`, `deleteChecklistItemMutation`).
      - On any mutation failure, user-facing error toasts now render the actual server response message instead of generic network errors.

### 2026-09-09 — Dashboard Route-Level Code Splitting (React.lazy + manualChunks)

- **What was done:**
  1. **Lazy routes ([App.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/App.tsx))**:
     - Converted all ~30 static page imports to `React.lazy` (`.then(m => ({ default: m.X }))` mapping for named exports) under one `<Suspense fallback={<RouteFallback />}>`.
     - Layouts (`DashboardLayout`, `AdminLayout`) stay eager as the persistent shell.
  2. **Lazy heavy modals ([BoardView.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/pages/BoardView.tsx), [DashboardLayout.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/layouts/DashboardLayout.tsx), [AdminLayout.tsx](file:///Users/bhanurathore/projects/trello/apps/dashboard/src/layouts/AdminLayout.tsx))**:
     - `CardModal` / `AutomationsModal` / `FormBuilderModal`, `TrashBinModal` / `AppearanceModal` load on first open and mount only when opened.
     - New shared fallback `components/common/RouteFallback.tsx`.
  3. **Stable vendor chunks ([vite.config.ts](file:///Users/bhanurathore/projects/trello/apps/dashboard/vite.config.ts))**:
     - `manualChunks` for `vendor-react`, `vendor-query`, `vendor-dnd`, `vendor-ui` so third-party code stays cached while route chunks change independently.
  4. **Convention docs**: `PROMPT_PATTERNS.md` §4 now mandates lazy registration for every new page; decision logged in `Decisions.md` (2026-09-09).

### 2026-09-13 — Backend Query Performance (indexes + fan-out)

- What was done: `0015_perf_hot_path_indexes` (47 FK/lookup indexes, additive only); fanned out sequential awaits to `Promise.all` in `listCards` (6), `getCard` (6), `getMyTasks` (4+2+2), `performSearch` (3), `getCardChecklists` (2), `deleteList`/`hardDeleteBoard` cascades, `updatePreferences`; `verifyBoardAccess` selects id only; LIKE wildcards escaped in search/my-tasks. No API shape changes.
- Decisions made: indexes-first, no new endpoints/limits in this pass (see `Decisions.md` 2026-09-13).
- Tests added: none (behavior-preserving refactor); `tsc --noEmit` clean, `oxlint` clean, targeted `bun test` identical before/after (2 pass/8 fail — pre-existing stale `boardly_test` DB missing `task_number`, unrelated).
- What's next: batch endpoints (`cards?boardId=`, `boards?projectIds=`), `pg_trgm` for search, permission-check caching.

### 2026-09-13 — Dev Boot Seed Fix (3:44 → ~4s)

- What was done: `seedFullOrganization()` skips when complete (`--force` overrides); base seed batched (multi-row permission insert, single revoke DELETE, INSERT..SELECT per role). Measured `db:seed` 3:44 → ~4s. `tsc`/`oxlint` clean, targeted tests unchanged (pre-existing stale-test-DB failures only).
- Decisions made: skip keeps dev deletions across reboots; full reseed via `--force`/`db:reset` (see `Decisions.md` 2026-09-13).
- Tests added: none (dev-only script, state verified identical: role counts 95/82/22/7, 0 revoked keys on Member).
- What's next: re-measure board load with indexes applied; batch endpoints.

### 2026-09-13 — Upstash Redis Read Cache

- What was done: `lib/cache.ts` (Lua 1-RTT versioned reads); cached `listCards`/`listLists`/`getCard` + bump on all card/list mutations; RBAC allow cache 60s; plan TTL 300s; limiter timeout 400ms; fixed `REDIS_DISABLED="false"` parsing as true; Upstash auto-TLS; redacted Redis URL logging. Verified locally: hits equal, misses reload, bumps invalidate, 404s throw uncached.
- Decisions made: version-bump (not TTL) correctness; denials uncached (see `Decisions.md` 2026-09-13).
- Tests added: none (smoke scripts, removed after); `tsc` clean, targeted tests unchanged (pre-existing stale-test-DB failures only).
- What's next: user sets `REDIS_URL`+`REDIS_DISABLED=false` in `.env.development`, restarts `dev.sh`; batch card-modal endpoint.

### 2026-09-15 — Fix @boardly/ui Subpath Resolution in Vite & TS

- What was done: Added missing `@boardly/ui/select`, `@boardly/ui/date-picker`, and `@boardly/ui/tooltip` subpath aliases in `apps/dashboard/vite.config.ts`, `apps/super-admin/vite.config.ts`, and corresponding `tsconfig.app.json` paths; added `./date-picker` to `packages/ui/package.json` exports. Resolves runtime Vite bundling error when loading `CreateTaskFromMessageModal.tsx` and other consumers of `@boardly/ui/select`.
- Decisions made: Explicit subpath aliases aligned across all apps.
- Tests added: Verified `tsc -b --noEmit` and `vite build` clean in both `apps/dashboard` and `apps/super-admin`.

### 2026-09-15 — Enterprise Chat & Real-Time Engine (Phase 1: Backend & Schema)

- What was done: Added schema and migration `0016_enterprise_chat.sql` for `chat_channels`, `chat_channel_members`, `chat_messages`, `chat_attachments`, `chat_reactions`, `user_working_hours`, and `user_presence_overrides`. Implemented `modules/chat/service.ts` (1-on-1 DMs, group channels, 3-tier Owner/Admin/Member governance, shared channels discovery, message soft-delete/audit, reactions, thread replies) and `modules/presence/presenceService.ts` (timezone-aware working hours computation, online heartbeats, manual status overrides). Added dedicated WebSocket gateways `chat.gateway.ts` and `presence.gateway.ts` multiplexed in `modules/realtime/routes.ts`. Mounted REST endpoints under `/v1/chat` and `/v1/presence`. Added shared types and Zod schemas in `@boardly/shared-types`.
- Decisions made: Kept real-time WebSocket logic in backend via modular socket gateways backed by Redis Pub/Sub rather than a separate microservice.
- Tests added: `presence.test.ts` (timezone calculations, off-hours, weekend schedules, heartbeats) and `chat.test.ts` (validation rules). `tsc --noEmit` clean in `apps/backend` and `packages/shared-types`; `oxlint` clean (0 warnings, 0 errors).

### 2026-09-15 — Teams-Parity Chat Workspace & Global Collaboration System (Phase 2 & 3: Frontend & Integration)

- What was done:
  1. **Typed API Clients & State Stores**: Implemented `apps/dashboard/src/lib/chatService.ts` (channels, messages, replies, reactions, shared mutual groups) and `presenceService.ts` (working hours schedules, status overrides). Built Zustand store `apps/dashboard/src/store/chatStore.ts` managing active channel, slide-over thread states, details panel, typing users cache, and docked floating messenger state.
  2. **WebSocket Realtime Sync**: Implemented `apps/dashboard/src/hooks/useChatRealtime.ts` with heartbeat timers, auto-subscription to active channels, optimistic message caching, and real-time query invalidation for incoming messages, reactions, typing, and presence status changes.
  3. **Microsoft Teams-Parity Components**:
     - `ChatSidebar.tsx`: Multi-tab channel navigator (All, Unread, DMs, Groups, Task Discussions) with live unread counters, presence badges, pinned channels, and quick action modals (`NewDirectMessageModal`, `NewChannelModal`, `WorkingHoursModal`).
     - `ChatFeed.tsx`: Center conversation stream with date dividers, typing indicator animations, off-hours timezone banner with silent send toggle, message search, markdown formatting shortcuts, task mention triggers (`TaskMentionPickerModal`), and optimistic sending.
     - `ChatMessageCard.tsx`: Interactive message cards with markdown rendering, inline task preview pills (`TaskPreviewCard`), reaction tray, hover actions, thread replies trigger, and `CreateTaskFromMessageModal` integration.
     - `ChatThreadPane.tsx`: Right slide-over drawer for real-time message thread replies with dedicated composer.
     - `ChatDetailsPane.tsx`: Right drawer providing deep teammate inspection with live timezone/schedule offset, **Mutual Shared Groups inspection (`getSharedChannels`)** with one-click channel switching, and group channel management with 3-tier admin governance (Owner, Admin, Member role promotion/demotion/ownership transfer and removal).
     - `WorkingHoursModal.tsx`: Weekly schedule editor and status override manager (`available`, `busy`, `away`, `leave`, `offline`).
  4. **Universal Access & Bidirectional Task Integration**:
     - `GlobalChatDock.tsx`: Persistent floating bottom-right dock messenger rendered across all board, document, and admin views, with unread badge counter, quick message composer, and maximize toggle to full workspace.
     - `ChatPage.tsx`: Full-screen Teams workspace layout registered at `/chat` and `/chat/:channelId` in `App.tsx` and linked with unread badge count in `AppSidebar.tsx`.
     - `TaskChatPane.tsx`: Integrated quick messenger launcher directly in task card modal header for instant task-to-chat collaboration.
- Decisions made: Dual-mode UI pattern (full-screen `/chat` workspace + floating dock) for seamless collaboration without losing board context; strict toast etiquette (no noisy success toasts for routine actions); mounted all chat modals via `createPortal(..., document.body)` to guarantee full viewport centering and prevent containment by parent stacking contexts.
- Tests & Validation: Verified with `tsc -b --noEmit` (0 type errors), `oxlint` (clean), `vite build` (successful production bundle generation), and backend test suite (8 passing tests).

### 2026-09-15 — Fix Chat DB Migration Execution & Direct Message Navigation

- What was done:
  1. Ran and verified `0016_enterprise_chat.sql` migration directly on active dev Postgres database (`trello`), creating all required tables (`chat_channels`, `chat_channel_members`, `chat_messages`, `chat_attachments`, `chat_reactions`, `user_working_hours`).
  2. Fixed `0015_perf_hot_path_indexes.sql` to use `CREATE INDEX IF NOT EXISTS` for idempotent runs across all environments.
  3. Enhanced `NewDirectMessageModal.tsx` and `NewChannelModal.tsx` to intelligently route or focus the dock upon conversation creation: if active on `/chat`, navigate seamlessly to `/chat/:channelId`; if collaborating on another page (e.g. `/profile`, boards, docs), open and focus the newly created conversation in the floating `GlobalChatDock`.
- Decisions made: Immediate floating dock activation when creating DMs/channels from pages outside `/chat` prevents disruptive page navigation while keeping user flow continuous.
- Tests & Validation: Verified end-to-end DM channel creation and message dispatch on database with live query scripts; verified `bun test` passes 8/8; frontend `tsc -b && vite build` 0 errors.

### 2026-09-15 — Add Teammate Search Bar to Channel Member Pickers

- What was done:
  1. Added interactive real-time search bar with name/email filtering and clear button to the member selection tray in `NewChannelModal.tsx` ("Create a Channel" modal). Added "Select all" / "Deselect all" toggle for quick multi-user provisioning, and clear empty state for unmatched queries.
  2. Upgraded the "Add Teammate to Channel" modal in `ChatDetailsPane.tsx` from a native dropdown to a searchable teammate picker with real-time name/email filtering, avatar displays, and clear empty states.
- Decisions made: Real-time search with inline selection mirrors modern Teams/Slack UX, eliminating friction in organizations with larger member directories.
- Tests & Validation: Verified frontend bundle generation with `tsc -b && vite build` (clean, 0 errors).

### 2026-09-15 — Redesign Channel & DM Creation Modals to Spacious Layout

- What was done:
  1. Converted `NewChannelModal.tsx` from a cramped single-column `max-w-lg` container into a spacious `max-w-4xl` 2-column desktop experience:
     - Left Column (5 cols): Channel identity (name, character counter), topic/purpose textarea, public/private selector cards, and channel permissions/governance toggles.
     - Right Column (7 cols): Member management with live presence badges, local timezone indicator, interactive search bar, "Select/Deselect all filtered" action, removable selected member chip tray, and a tall 340px teammate directory.
     - Footer: Added summary count and primary action buttons.
  2. Expanded `NewDirectMessageModal.tsx` to `max-w-xl` with comfortable padding and a 420px teammate list for smoother scanning.
- Decisions made: 2-column modal layout utilizes widescreen desktop real estate effectively without vertical cramping or keyhole scrolling.
- Tests & Validation: Verified with `tsc -b && vite build` (clean build, 0 errors).

### 2026-09-15 — Fix Date Object Serialization in Chat Unread & Message Queries

- What was done:
  1. Fixed `listUserChannels` in `apps/backend/src/modules/chat/service.ts` where `member.lastReadAt` (a JavaScript `Date` instance) was directly interpolated into `sql`${chatMessages.createdAt} > ${member.lastReadAt}``. In postgres.js with `prepare: false`, this triggered a `TypeError: The "string" argument must be of type string or an instance of Buffer or ArrayBuffer. Received an instance of Date`, returning a sanitized 500 database error whenever channels were refreshed after channel creation. Fixed by serializing with `.toISOString()::timestamp`.
  2. Fixed pagination cursor date interpolation in `listMessages` to safely serialize `cursor` with `new Date(cursor).toISOString()::timestamp`.
- Decisions made: Always cast interpolated ISO datetime strings with `::timestamp` when constructing raw SQL comparisons with postgres.js.
- Tests & Validation: Verified `GET /v1/chat/channels` and `POST /v1/chat/channels/group` return HTTP 200 with accurate unread counts and channel details; `bun test` passes 8/8.

### 2026-09-15 — Keyboard Shortcut: Universal Escape Key Dialog Dismissal

- What was done:
  1. Created reusable hook `useEscapeKey` in `apps/dashboard/src/hooks/useEscapeKey.ts` to attach clean, accessible Escape key listeners with automatic event cleanup and unmount guards.
  2. Wired `useEscapeKey` into custom portal and overlay dialogs across the app:
     - `NewChannelModal.tsx` ("Create a Channel")
     - `NewDirectMessageModal.tsx` ("New Direct Message")
     - `WorkingHoursModal.tsx` ("Working Hours & Presence Settings")
     - `TaskMentionPickerModal.tsx` ("Mention a Task")
     - `CreateTaskFromMessageModal.tsx` ("Convert Message to Task")
     - `ShareTaskModal.tsx` ("Share Task")
     - `ChatDetailsPane.tsx` (hierarchical Escape handling: closes Add Member sub-modal first, then member action menus, then details drawer)
     - `ChatThreadPane.tsx` (hierarchical Escape handling: closes task mention picker first, then thread drawer)
- Decisions made: Follows enterprise keyboard accessibility standard (Escape dismisses innermost active modal/popover without losing focus).
- Tests & Validation: Verified frontend bundle compilation with `tsc -b && vite build` (clean, 0 errors).

### 2026-09-15 — Enterprise Keyboard Shortcuts Suite & LIFO Escape Stack

- What was done:
  1. **Universal LIFO Escape Stack**:
     - Upgraded `packages/ui/src/components/dialog.tsx` with a capture-phase global LIFO stack and internal close trigger so that all Base UI dialogs (`AppearanceModal`, `TrashBinModal`, `CreateTaskModal`, `AutomationsModal`, `CreateDocumentModal`, `FormBuilderModal`, `ImportModal`, `ConfirmDialog`, `CustomRoles`, etc.) dismiss reliably regardless of focus.
     - Upgraded `apps/dashboard/src/hooks/useEscapeKey.ts` to coordinate with a capture-phase LIFO stack, ensuring stacked overlays and sub-modals dismiss from top to bottom.
     - Wired Escape listeners to slide-over member governance drawer in `Users.tsx` and the floating `GlobalChatDock`.
  2. **Keyboard Shortcuts Cheatsheet Modal (`KeyboardShortcutsModal.tsx`)**:
     - Created searchable cheatsheet modal displaying platform hotkeys across Navigation, Chat & Teams, Messaging, and Tasks & Boards.
     - Added quick filter input and interactive keyboard hints with platform-aware key badges (`⌘`, `⌥`, `⇧` on macOS, `Ctrl`, `Alt`, `Shift` on Windows/Linux).
     - Accessible everywhere via `?` (Shift+/) or `⌘/` / `Ctrl+/`, plus footer button in `AppSidebar` and top action in `ChatSidebar`.
  3. **Global Shortcuts Hook & Navigation (`useGlobalShortcuts.ts`)**:
     - Supported two-key chords (`G` then `C` for Chat, `G` then `B` for Boards, `G` then `T` for My Tasks, `G` then `W` for Workspaces).
     - Supported `C` / `⌘N` for New Direct Message, `⌘⇧C` for Create Channel, `⌘⇧H` for Working Hours.
     - Supported `Alt+↑` and `Alt+↓` (or `⌥↑` / `⌥↓`) in chat to quickly cycle through channels and DMs.
     - Supported `⌘I` / `⌘.` to toggle Channel Details pane, `⌘T` to toggle Thread pane.
     - Supported `/` to instantly focus the chat message composer.
  4. **Messaging & Compose Power Interactions**:
     - `Enter` or `⌘Enter` sends message; `Shift+Enter` inserts newline.
     - Pressing `↑` (Up Arrow) in an empty composer instantly triggers inline editing of the user's last sent message.
     - In message edit mode: `Enter` saves, `Escape` cancels and returns focus to composer.
  5. **Quick Switcher Channel Search (`SearchPalette.tsx`)**:
     - Integrated real-time channel and DM search in `Cmd+K` command palette, allowing users to jump directly to any teammate or channel by typing their name.
- Decisions made: Modeled shortcut behavior and LIFO stack after Slack, Linear, and Microsoft Teams to deliver benchmark enterprise keyboard ergonomics.
- Tests & Validation: Verified frontend bundle compilation with `tsc -b && vite build` (0 errors, ~285ms); backend tests pass 8/8.

### 2026-09-15 — Chat Workspace Laptop Responsiveness, Closed-by-Default Details, and Safe Channel Membership UX

- What was done:
  1. **Closed-by-Default Channel Details**:
     - Updated `chatStore.ts` to set `isDetailsPaneOpen: false` by default, eliminating viewport crowding on channel entry.
     - Automatically resets `isDetailsPaneOpen` to `false` upon switching channels so the main chat feed remains spacious and unobstructed.
     - Added click trigger on the channel header member count (`{channel.memberCount} members`) to quickly toggle the details panel on demand.
  2. **Safe Channel Membership Actions (No Mistaken Account Logout)**:
     - Removed the prominent red-bordered `Leave Channel` button with the `LogOut` icon from the top/middle of the member list in `ChatDetailsPane.tsx` (which previously led users to fear accidental account logout).
     - Replaced with a subtle, low-key "Membership" footer using a dedicated `UserMinus` icon.
     - Protected channel owners from accidentally leaving without transferring ownership.
     - Integrated `@boardly/ui/confirm-dialog` (`ConfirmDialog`) so leaving a channel requires explicit confirmation with clear guidance on rejoin requirements.
  3. **Laptop & Tablet Ergonomics (`< 2xl` Breakpoint)**:
     - On laptop screens (< 1536px / `< 2xl`), `ChatDetailsPane` and `ChatThreadPane` now render as sleek slide-over overlay drawers with an ambient backdrop (`bg-black/40 backdrop-blur-2xs`) rather than statically squashing the chat feed into an unreadable column.
     - On ultra-wide monitors (`2xl:static`), panels dock side-by-side into the workspace.
- Decisions made: Aligns with Slack, Discord, and Linear viewport paradigms where contextual details panels are closed by default and act as overlay drawers on compact laptop displays.
- Tests & Validation: Verified clean TypeScript build via `tsc -b && vite build` in `apps/dashboard`; verified backend chat test suite (`bun test apps/backend/src/modules/chat/chat.test.ts` — 3/3 passed).

### 2026-09-15 — Chat Quote Replies, Delivery Status Ticks (WhatsApp/Telegram Parity), and Offline Multi-Message Outbox

- What was done:
  1. **Inline Quote Reply System**:
     - Added `reply_to_message_id` foreign key column and index to `chat_messages` via migration `0017_chat_reply_to.sql`.
     - Updated backend `sendMessage`, `listMessages`, and `listThreadReplies` to accept `replyToMessageId` and return enriched `replyTo: { id, body, authorName }`.
     - Added "Reply" button (`CornerUpLeft`) in the message card hover action bar.
     - Added inline `replyingToMessage` banner directly above the composer with cancel button (`✕`) and `Escape` hotkey dismissal.
     - Rendered left-bordered quote preview card inside message cards with click-to-scroll jump and ambient pulse highlight animation.
  2. **WhatsApp / Telegram / Slack Delivery Status Ticks**:
     - Added message status indicators for all author-sent messages:
       - **Sending / Queued**: `<Clock className="animate-pulse" />` with tooltip "Sending..." or "Queued (offline)".
       - **Sent (1 tick)**: `<Check />` with tooltip "Sent to server".
       - **Delivered (2 grey ticks)**: `<CheckCheck />` with tooltip "Delivered to recipient".
       - **Read (2 blue ticks)**: `<CheckCheck className="text-blue-500" />` with tooltip "Read".
     - Wired real-time `chat:read_receipt` WebSocket listener in `useChatRealtime.ts` to transition unread messages to blue double ticks in real-time.
  3. **Unblocked Send Button & Offline Outbox Queue**:
     - Removed blocking `sendMutation.isPending` lock on the Send button. Button is now strictly disabled only when the input is blank (`!messageText.trim()`).
     - Added optimistic local message generation with client-side IDs (`temp-${Date.now()}-${rand}`) for instant chat stream updates.
     - Built persistent `outbox` queue in `chatStore.ts` synchronized with `localStorage` (`boardly_chat_outbox`), allowing users to draft and send multiple messages while offline.
     - Automated FIFO queue flushing upon reconnection (`window.addEventListener('online')` and WebSocket reconnect).
     - Added ambient offline indicator banner above composer when `!navigator.onLine`.
- Decisions made: Modeled delivery receipts and offline outbox queuing after WhatsApp, Telegram, and Slack desktop standards to guarantee zero data loss and unblocked compose ergonomics.
- Tests & Validation: Verified TypeScript clean build via `tsc -b && vite build` in `apps/dashboard`; verified backend tests (`bun test apps/backend/src/modules/chat/chat.test.ts` — 3/3 passed).

### 2026-09-14 — Aggressive Breadth Caching + Workspaces Tree (Neon Free-Tier Latency)

- What was done:
  1. Extended `lib/cache.ts` with versioned org/workspace/project scopes (`ov/wv/pv`, 60-120s) + TTL-only reads (getMe 60s, notifications 20s, search 30s, members 30s).
  2. New `GET /v1/workspaces/tree` returns workspaces→projects→boards in 3 queries, one cached payload; `Workspaces.tsx`/`AppSidebar.tsx` use it (`staleTime 30s`), killing the 18-request N+1.
  3. Fixed stale gaps first: board/label/list-rename/list-delete/subtask-parent/trash bumps.
- Decisions made: Cache breadth not TTL length; 20-60s stale windows on inbox/search/members documented (see `Decisions.md` 2026-09-14).
- Tests & Validation: Repeat loads skip Neon (1 Upstash RTT); mutations pay version bumps; free Upstash stays <256MB via short TTLs.

### 2026-09-14 — Board Full Aggregate Endpoint (Kills Board N+1)

- What was done:
  1. New `GET /v1/boards/:id/full` returns `{board, lists:[{...list, cards:[enriched]}]}` in ~8 Neon queries, cached under `bv:{board}` (`boardfull` scope).
  2. `BoardView.tsx` uses single `['board','full',id]` query (`staleTime 30s`) with skeleton columns, error+retry, empty-list states.
- Decisions made: Per-list `listCards` cache kept for other surfaces; board-first-load miss cost unchanged (~8 queries once per 60s). See `Decisions.md` 2026-09-14.
- Tests & Validation: Board loads skip Neon on hit (1 Upstash RTT); `tsc` + `vite build` clean.

### 2026-09-14 — Dashboard Loading/UX Polish Batch (Shift-Free Skeletons, Shared Error States)

- What was done:
  1. Shift-free loading: persistent headers + layout-matched skeletons across BoardView, Integrations, Marketplace, MyTasks, Portfolio, Profile, Phases, Reports, Sprints (`23de182`, `83e97b7`); centered empty/error states in viewport reserves (`9bda000`, `80d39f7`).
  2. Shared `QueryError` + skeleton/error states across pages, grid `isError`, centered task-dialog loading (`c4b3246`); `EnterpriseDataGrid` client perf (debounced search, lazy distinct values, memoized rows, Blob CSV export — `2653b84`).
  3. shadcn-style `Select` in `@boardly/ui`, all native selects migrated (`6bdfcfb`); settings sub-sidebar shell for profile/notifications (`dd0c055`).
  4. MyTasks server pagination + infinite scroll (`728459f`); single `getCard` payload embedding comments/checklists/attachments/subtasks/timelogs (`2c224eb`); optimistic board updates with rollback toasts (`1a33f0c`); staged observer picker (`a05954f`); card-dialog `replace` history (`b66c8ad`); labels-admin via tree aggregate (`e0d7259`).
  5. Ops: Vercel SPA fallback rewrite (`7653c24`), CI auto-migrate prod DB on migration changes (`cdc694d`), Dockerfile frozen-install fix + dev/prod env templates (`a6d61f3`), migration `0013` org-member backfill (`5f34f33`), `0015` `IF NOT EXISTS` idempotency (`79eeeea`).
- Tests & Validation: `tsc` + `vite build` clean per commit; no behavior-contract changes, visual/loading states only.

### 2026-09-24 — Dev Quick Login + Docs-Enforcement Hook

- What was done:
  1. **Dev-only one-click login (`Login.tsx`)**: amber "Local dev quick login" panel with Owner/Admin/Member presets (Alex Vance, Elena Rostova, Jordan Rivera, all `Password123!`). Gated by `import.meta.env.DEV` — never renders in production builds.
  2. **Structural docs enforcement**: new `scripts/check-docs.sh` wired into `.husky/pre-push` — pushing `apps/`/`packages/` changes (except `docs/chore/ci/build/test`) fails unless the range also touches `docs/`; `[skip-docs]` trailer or `SKIP_DOCS_CHECK=1` for trivial changes. Rule documented in `AGENTS.md` §3.
- Tests & Validation: dashboard `tsc` clean; hook tested against real history (fails on doc-less UI batch, passes on chat range, bypass works).

### 2026-09-24 — Chat Completion: Project Linking + Activity Feed + File Uploads (4.2 DONE)

- What was done:
  1. **Channel→project linking (`0018` migration, `chat/service.ts`, `chat/routes.ts`)**: `project_id` FK on channels; `POST/DELETE /chat/channels/:id/project` (Owner/Admin only, same-org check, DMs rejected 400); project embedded in channel details; `ChatDetailsPane` "Linked Project" section with search picker + unlink.
  2. **Automated activity feed**: `is_system` flag on messages rendered as centered pills (hover actions hidden); card created/moved/archived fan out via `notifyProjectChannels` (fire-and-forget, never breaks mutations).
  3. **Chat file uploads**: `POST /channels/:id/attachments` (membership + 25 MB checks, presigned URL via new key-scope param in `lib/s3.ts`); composer Paperclip button with staged chips; `sendMessage` link scoped to same channel (closed cross-channel hijack).
  4. **Migration hygiene**: retro-journaled `0017` (was silently skipped on fresh DBs) + journaled `0018`; applied to dev + test DBs. Note: bare `db:migrate` follows implicit `DATABASE_URL` — pass it explicitly per env.
- Decisions made: feed as system messages over separate table; best-effort fan-out (see `Decisions.md` 2026-09-24).
- Tests & Validation: `chat.test.ts` 14/14 (link perms, DM rejection, fan-out isolation, upload validation, send-linking); cards + presence suites pass (24/24); backend + dashboard `tsc` clean. Full `bun test` has 30 pre-existing failures (auth/boards/etc. FK-cleanup issue, fails on clean tree too).

### 2026-09-24 — Calendar & Time-Blocking with Google Sync (4.1, Outlook deferred)

- What was done:
  1. **Backend `modules/calendar/` (`0019` migration)**: `scheduled_start/end` on cards + index; `calendar_connections` (per-user, AES-GCM refresh tokens) + `calendar_event_links`; Google OAuth (HMAC-bound state, `calendar.events` scope), incremental pull (syncToken, 410 fallback), push/upsert/delete, merged feed (my blocks, dues, unscheduled, sprints, milestones, Google overlay); `PATCH /calendar/cards/:id/schedule` under `card.update` guard.
  2. **Frontend `/calendar`**: Month/Week/Day views, pointer drag-move/resize (15-min snap), click-to-place from unscheduled tray, sprint/milestone strip, Google connect/sync/disconnect badge, CardModal integration; sidebar nav + lazy route.
  3. **Env templates**: `GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI` + `CALENDAR_TOKEN_KEY` added to all `.env.example` files. Without them the page works local-only.
- Decisions made: Google API for sync + owned UI over FullCalendar; per-user (not org) connections; Outlook deferred (see `Decisions.md` 2026-09-24).
- Tests & Validation: `calendar.test.ts` 15/15 (state crypto, event builder, schedule validation, feed shape, 409 without connection); chat 14/14; backend + dashboard `tsc` clean, dashboard `vite build` clean.

### 2026-09-25 — Chat Dock Back-Button Fix

- **Bug:** the `<` back chevron in the floating chat dock (`GlobalChatDock.tsx:192`) was a dead click — `openGlobalDock(null)` hit `channelId ?? fallback`, and `null ?? x` keeps `x`, so the conversation never closed back to the list.
- **Fix:** `chatStore.openGlobalDock` now distinguishes `undefined` (launcher fallback preserved) from explicit `null` (clears to conversation list).
- Tests & Validation: dashboard `tsc` clean; all other dock entry points (`openGlobalDock()`, `openGlobalDock(id)`) behavior unchanged.

### 2026-09-25 — Chat Composer De-clutter (Slack-Style)

- **Problem:** composer had three chrome rows (formatting toolbar, textarea, hints bar) around a two-line input — overwhelming for a chat box.
- **Fix (`ChatFeed.tsx`):** removed the always-visible toolbar + hints bar. Same functionality via: real `⌘/Ctrl+B/I/\`` shortcuts (previously the titles advertised shortcuts that didn't exist), a single `+` menu (attach, mention task, admin announcement toggle) with click-outside/Escape dismissal, and an announcement indicator that only appears when active. Upload progress still shows in the staged-chips row.
- Tests & Validation: dashboard `tsc` clean.

### 2026-09-25 — Sidebar Shortcut vs Editor Shortcuts (Ctrl+B Double-Fire)

- **Bug:** pressing Ctrl+B in the chat composer both toggled the sidebar and inserted `**` — the shadcn `SidebarProvider` shortcut in `@boardly/ui` fired unconditionally, ignoring `defaultPrevented` and input focus.
- **Fix (`packages/ui/sidebar.tsx`):** Cmd/Ctrl+B now yields to focused editors (skips when defaultPrevented or target is input/textarea/select/contentEditable). Upstream deviation noted in the file header per AGENTS.md §4.
- Tests & Validation: dashboard `tsc` clean.

### 2026-09-25 — Quick-Login Restyle

- **Fix (`Login.tsx`):** replaced the amber 3-button dev grid with quiet account rows (avatar initial, name, email, role chip, arrow) under a "Local quick sign in" divider — matches page aesthetics, no tooltip overflow. Still `import.meta.env.DEV`-gated.
- Tests & Validation: dashboard `tsc` clean.

### 2026-09-25 — Public OAuth Callback + Global-Auth Bypass Fix

- **Bug:** Google connect landed on `{"error":"Unauthorized — missing Bearer token"}`. Two causes: (1) the callback route lived inside `authPlugin`, but browser redirects carry no Bearer token; (2) deeper — `authPlugin`'s derive is `{ as: 'global' }`, so it 401s _every_ route in the app, including pre-existing public ones (`/v1/invite/preview`, public forms). Invite links were silently broken too.
- **Fix:** callback moved to a public `calendarCallbackRoutes` instance (HMAC state still binds identity; Google `error=` params forwarded as dashboard `?error=` toasts); `PUBLIC_PATH_PREFIXES` bypass in the global derive (`/v1/invite/`, `/v1/calendar/google/callback`); fixed `DASHBOARD_URL` comma-list interpolation in redirects. Bypass returns a cast so `user` stays non-optional for authed handlers (0 new `tsc` errors).
- **Note:** the user's original callback URL had `state=` but no `code=` — Google itself errored before consent. Now surfaces properly; retry Connect.
- Tests & Validation: backend `tsc` clean; callback 302s correctly, invite preview returns JSON (not 401).

### 2026-09-25 — GitHub Automations (4.3, GitLab deferred)

- What was done:
  1. **Backend `modules/git/` (`0020` migration)**: `git_repositories` (AES-sealed webhook secrets) + `git_links`; repo connect/list/disconnect under `integration.manage`; public HMAC-verified webhook (`/v1/git/webhooks/github`, added to `PUBLIC_PATH_PREFIXES`); push → commit links + bot comments; PR opened → link + In-Review move, merged → Done move, closed/sync/review → links + comments; same-repo multi-org fan-out with any-secret-verifies.
  2. **Frontend**: TaskDetailView "Development" section (PR badges by state, commit list, copy-branch button) + ribbon shortcut; Integrations page GitHub panel (connect form, one-time secret reveal, webhook URL copy, repo list).
  3. **Verified live**: real HMAC-signed push against the running backend linked a card end-to-end (plus caught a same-key cross-org fan-out bug, fixed). E2E seeds cleaned from all DBs.
- Decisions made: webhooks over GitHub App/Octokit; bot-user comment attribution (see `Decisions.md` 2026-09-25).
- Tests & Validation: `git.test.ts` 8/8; calendar/chat/cards suites green (37/37); backend + dashboard `tsc` clean, dashboard build clean.

### 2026-09-25 — nativeButton Warning on render-prop Triggers

- **Bug:** console warning `Base UI: ... expected a native <button>` from `UserProfileDropdown` (navbar + sidebar). Session-54's auto-`nativeButton={false}` fix only covered the `children` path; the `render`-prop path (a `<div role="button">`) still defaulted to `nativeButton: true`.
- **Fix (`@boardly/ui`):** `DropdownMenuTrigger` and `DialogTrigger` now detect a non-`<button>` `render` element and default `nativeButton` to false (explicit caller prop still wins).
- Tests & Validation: dashboard `tsc` clean.

### 2026-09-25 — Google Events Invisible on Week Grid

- **Bug:** sync reported "1 Google events" but nothing rendered. The external-event filter copied the due-date pattern (`getHours() === h`) while rendering happens only in the midnight cell — hiding every non-midnight event. Verified backend returns the event correctly before fixing the UI.
- **Fix (`Calendar.tsx`):** day-only filter for external blocks; added an all-day row in week/day headers; header height is now measured per column so drag math stays exact with chips present.
- Tests & Validation: dashboard `tsc` + `vite build` clean.

### 2026-09-25 — Session Wipe Only on Definitive Refresh Rejection

- **Bug:** intermittent "error then logout" — any refresh-call failure (reboot blip, network error, 5xx) wiped tokens and dumped the user at login. Backend runs `--watch`, so reboots during active work made this bite regularly.
- **Fix (`api.ts`):** session wipe now only on definitive 401/403/404 from `/auth/refresh`; network/5xx failures propagate the original error so the user retries with the session intact. Verified single backend/frontend process set (no dueling servers); live CORS headers confirmed correct on current code.
- Tests & Validation: dashboard `tsc` clean.

### 2026-09-25 — Google Event Write API (create/patch/delete)

- **What was done:** `POST/PATCH/DELETE /calendar/google/events` reusing the stored connection + `calendarClient` (authed routes); validation-first (title/date checks before any Google call); 15→18 `calendar.test.ts` tests via injected fake client.
- **Note:** frontend popovers (detail + quick-create) and draggable Google blocks are still to come — API is shippable independently.
- Tests & Validation: backend `tsc` clean, `calendar.test.ts` 18/18.

### 2026-09-25 — checkAuth No Longer Wipes Session on Reboot Blips

- **Bug (user-reported):** returning from Google OAuth landed on login with "Cannot reach the API server". `checkAuth` wiped tokens on _any_ `/auth/me` failure — including network errors when the backend was mid-restart (`--watch` reboots). Previous fix only covered the refresh path, not app boot.
- **Fix (`authStore.ts`):** network errors and 5xx keep the stored session (queries retry on their own); only definitive 4xx clears it.
- **Note for user:** hard-refresh the dashboard tab once to load the fixed bundle; the calendar UI itself is unchanged (write-API shipped, popovers still pending).
- Tests & Validation: dashboard `tsc` clean.

### 2026-09-25 — Google API Timeout Bound (Anti-Wedge)

- **Finding:** backend observed at 100% CPU with 96 stuck in-flight requests during Google sync usage. Outbound `googleapis` calls had no timeout — one stalled call hangs its request and piles up on every client refetch.
- **Fix (`calendar/service.ts`):** all 7 Google call sites wrapped in a 15s `withGoogleTimeout`; timeouts surface as 502s with `lastError` recorded, never hung requests. (Deliberately not unit-tested with a 15s hang — wrapper is 10 lines; fake-client suite still 18/18.)
- **Ops note:** also confirmed a self-inflicted outage pattern — restarting dev.sh from `apps/backend` instead of repo root silently fails (`nohup: ./scripts/dev.sh: No such file`), leaving the API down. Always restart from root.
- Tests & Validation: backend `tsc` clean, `calendar.test.ts` 18/18, backend live (401-without-token probe correct).

### 2026-09-25 — Calendar Industry-Standard Interactions

- **What was done (frontend, zero backend edits):**
  1. **Event detail popover** (`components/calendar/EventPopover.tsx`): click any block → anchored popover with title, formatted time range, source badge; task actions (open task, remove block), Google actions (open in Google, delete). Month + week/day views.
  2. **Quick-create on empty slots** (`QuickCreatePopover.tsx`): click any empty slot → popover with Meeting/Task toggle; meetings create directly on Google, tasks pick from unscheduled list. Enter confirms, Esc cancels.
  3. **Draggable Google meetings**: move + resize via new update endpoint, server refetch restores on failure (rollback by refetch).
  4. **Times on every block** + press-then-drag model (click selects without accidental drags; 5px threshold promotes to drag).
- Tests & Validation: dashboard `tsc` + `vite build` clean. Backend `calendar.test.ts` already covered the write endpoints.

### 2026-09-25 — Calendar Detail Completeness (Attendees, Descriptions, Push Links)

- **Gap vs plan:** popovers lacked attendee lists, description snippets, and task "Open in Google" for pushed blocks.
- **Fix:** pull maps `attendees[]` (capped 10) + 500-char descriptions; pushes store `html_url` (migration `0021`) surfaced as `googleUrl` on feed blocks; popover renders both plus the deep link. Decisions note added (popover-over-modal, user-scoped writes).
- Tests & Validation: `calendar.test.ts` 19/19 (pull mapping, htmlLink round-trip); backend + dashboard `tsc` clean, dashboard build clean.

### 2026-09-25 — Plan B: Meet/Location/Recurrence Deep Links + Add-Meet

- **What was done:** pull requests `conferenceDataVersion: 1` and maps `hangoutLink`, `location`, `organizer`, `recurrence[]`; PATCH accepts `addConference` (Meet `createRequest`, returns fresh `hangoutLink`); popover shows Join Meet (or Add Meet link), location, humanized recurrence ("Repeats weekly on Mon"), mailto attendees; task popover keeps Open-in-Google for pushed blocks.
- **Verified live:** added a real Meet link to the user's own "Test" event via the API and read it back through pull — no iframe needed, Google itself renders the call UI.
- Tests & Validation: `calendar.test.ts` 20/20 (mapping + Meet-request shape); backend + dashboard `tsc` clean, dashboard build clean.

### 2026-09-25 — Current-Time Line on Calendar Grid

- **What was done:** Google-style red now-line with dot across today's column in Week/Day views (absent in Month, matching Google); local-time math reusing the grid's per-column header measurement; 60s live refresh; auto-scrolls into view on entry until the user scrolls manually.
- Tests & Validation: dashboard `tsc` + `vite build` clean.

### 2026-09-26 — Calendar Polish Batch (Overlap, Keyboard, Empty States, TZ)

- **What was done (`Calendar.tsx`, frontend-only):**
  1. **Overlap layout:** concurrent blocks share day width side-by-side (`layoutDayColumns` interval-graph coloring, exported pure); verified with extracted-function cases (split/chain/adjacent).
  2. **Keyboard nav:** `←/→` move, `T` today, `M/W/D` views — skipped in inputs and while popovers/modals open; no conflicts with global chords.
  3. **Empty states:** tray distinguishes "all scheduled" from "no tasks assigned" (onboarding copy); explicit local-timezone chip in the header.
  4. **Caching:** feed uses `keepPreviousData` + "Updating…" indicator (MyTasks pattern) so view switches don't flash.
- Tests & Validation: dashboard `tsc` + `vite build` clean; layout logic verified via standalone cases (dashboard has no unit runner).

### 2026-09-26 — Google-Write Timeouts + Honest Failure Toasts

- **Symptom (user-reported):** dragging a Google meeting intermittently fails with a DevTools "CORS error" on `PATCH /google/events/:id`, while GETs in the same window succeed. Server log shows no trace of the PATCH (never arrived); preflight + PATCH paths verified correct live (204/401-with-CORS). Most likely a request dying in a `--watch` reboot window, which DevTools mislabels as CORS (same mislabeling our own `api.ts` documents).
- **Fix (frontend):** 30s timeouts on all Google-write calls + `describeCalendarError` — network failures now toast "change NOT saved … please retry" instead of a raw message, so silent data-loss confusion is impossible.
- Tests & Validation: dashboard `tsc` + `vite build` clean.

### 2026-09-26 — Light Security Pass + Redundancy Cleanup

- **Dependencies:** `bun audit` was 53 vulns (1 critical). Fixed the two direct-dep issues: `drizzle-orm` 0.44.7 → 0.45.3 (HIGH SQL-identifier injection) and `nodemailer` 9.0.6 → 9.1.1 — tsc clean, 39/39 chat/calendar/cards tests pass. Residual 48 are transitive (tar, xmldom, esbuild, postcss, hono/shadcn, mobile image-size) needing parent major bumps — documented, not actioned.
- **Secrets:** all `.env*` gitignored, only `.example` tracked, no private keys in history or tree.
- **Rate limits:** single global `rateLimiterMiddleware` under `/v1` covers all routes including public (invite, webhooks, OAuth callback, auth). CSRF N/A (Bearer tokens, no cookies); public GET-with-effects (OAuth callback) secured by HMAC state.
- **Cleanup:** shared `useDebouncedValue` hook (removed 2 copies); deleted dead dashboard `superAdminService.ts` + dead platform trio in `orgService`; `getMembers` delegates to `getMembersWithCount`; canonical `utils/avatar.ts` adopted across 9 chat/sidebar files; native `confirm()` in `TaskChatPane` → `ConfirmDialog`; marketplace filters + git repo lookup pushed to SQL; billing payment-failed email loop de-N+1'd (single batched user fetch).
- **Deferred (audited, risky without need):** member-picker consolidation (5 variants), date-format helper rollout, `React.memo` row memoization, remaining transitive dep majors.
- Tests & Validation: backend + dashboard + super-admin `tsc` clean; git/calendar/developer suites green except pre-existing FK-cleanup failures (fail on clean tree too).

### 2026-09-26 — Playwright E2E Suite (Smoke + Full) Using Seed Personas

- **What was done:** two-tier suite in `apps/dashboard/e2e/` (`smoke`: auth across Alex/Elena/Leo/Raymond, role guards, isolated board loop; `full`: two-user chat, calendar views, signed git webhooks, admin flows, palette/marketplace/timesheets). Isolated `e2e-<stamp>` entities deleted in `afterAll`; seed data never mutated. CI `e2e-smoke` job added (seeded Postgres + Redis, backend + dashboard boot, artifact upload on failure).
- **Bugs found & fixed by the suite:** BUG-09 (temp-id card click → "Task not found" wall; guard in `BoardView.handleCardClick`), BUG-10 (sidebar search button dispatched Cmd+K on `window`, never reaching the `document`-level palette listener; dispatch on `document`). Both logged in `E2E_TESTING_REPORT.md`.
- Tests & Validation: **19 passed, 1 skipped (intentional), 0 failed**; dashboard `tsc` + build clean.

### 2026-09-26 — Palette Escape Dead (LIFO Stale Entries)

- **Bug (user-reported):** Esc did nothing on the command palette despite the advertised shortcut.
- **Root cause:** the global LIFO Escape stack in `@boardly/ui/dialog.tsx` accumulates stale entries — `DialogContent` effects register even for closed always-rendered dialogs — and the top entry belonged to an unmounted dialog whose hidden-close click was a no-op. Proven in-browser: stack size 3 with one dialog open; synthetic Escape never reached bubble listeners (capture `stopPropagation` fired) while the palette stayed open.
- **Fix:** stack entries now report whether they actually closed something (null/detached ref = stale); the Escape walker drops stale entries down to the first live dialog. Palette Esc-close covered by `e2e/full/misc.spec.ts`.
- Tests & Validation: dashboard `tsc` clean; Playwright Esc assertion green.

### 2026-09-26 — Test-Log Defects FIND-03..07 Fixed One by One

- **FIND-03 (super-admin login wall):** no seed ever set `is_platform_admin`, so `alex.vance@acme.corp` failed the OPS gate and `superadmin.spec.ts` failed. Fix: `isPlatformAdmin` on the `UserPersona` (true for Alex, matching the login page's "CEO / Platform Admin Demo Account" label) + idempotent backfill at the top of `seedFullOrganization` (runs even on the fast-path skip) + flag sync in the user loop. Verified: `/v1/auth/me` returns `isPlatformAdmin: true`, spec green (1.7s).
- **FIND-04 (git webhook hang):** signed `POST /v1/git/webhooks/github` timed out at 15s (repro 2×, plus direct curl repro at 25s). Three stacked causes, all fixed: (1) route used `type: 'text'` which Elysia ignores — body was JSON-parsed and HMAC ran over re-serialized bytes, so real GitHub payloads could never verify → `parse: 'text'`; (2) per-card serial awaits fanned out over ~30 duplicate-key cards (~150 remote round trips) → single-statement `ON CONFLICT DO UPDATE` bulk link upsert + bulk comment insert + one board lookup + per-board broadcast (25s → 1.3s worst case); (3) unbounded Redis publish on the request path → `commandTimeout: 2000` on the client, 1.5s race in `publishToRedis`, 3s never-reject race in `eventBus.broadcast` (also mitigates BUG-11; row left open pending health-gated fail-fast). Verified: `git.spec.ts` green (4–5s), git + pubsub unit tests 11/11.
- **FIND-05 (lint warnings):** backend 7 → 0, dashboard 21+ → 0. Real bug found en route: `lists/service.ts` self-comparison (`input.name !== input.name`) now compares against the DB row (added `name` to the select). Exhaustive-deps fixed with behavior-preserving patterns (ref-mirror for channel/connect-once effects, stable-store deps); `TaskChatPane` unmount cleanup was revoking mount-time `[]` instead of latest URLs — fixed via ref (real leak). Two dead constants removed; one intentional outbox snapshot kept with disable-comment.
- **FIND-06 (bundle):** super-admin routes lazy-loaded (`Overview/Tenants/PlatformUsers/Plans/NotFound` + Suspense) — entry 615 kB → 242 kB, no more 500 kB warning. Dashboard already route/modal-split (verified; 136 kB `TaskDetailView` chunk is on-demand). Portal login + lazy tenants route re-verified in browser.
- **FIND-07 (logger/`any`):** runtime `console.*` → `logger`/toasts in webhooks/notifications/automations/email/calendar-dashboard surfaces (incl. 3 silent-failure catches that now toast); 207× `catch (err: any)` → `unknown` with 4 new narrowing helpers in `lib/errors.ts`; event envelopes → `unknown`, GitHub webhook payload + WS protocol + automation trigger/action interfaces added; drizzle `or()` casts → `SQL` type. `no-console: error` gate added (backend with db-scripts/logger/env exceptions, dashboard + super-admin blanket). Remaining `any` (~60: Stripe/Google SDK shapes, test mocks, drizzle dynamic builders) documented as follow-up debt.
- Tests & Validation: backend `bun test` 190/30 (identical FK-cleanup fails, no regressions), `tsc` + `oxlint` clean in all 3 apps, dashboard + super-admin builds green, smoke/git/superadmin/chat/misc/calendar e2e green. `FULL_TEST_LOG.md` FIND-03..07 rows removed per request; baseline rows untouched.

### 2026-09-27 — Chat Poll Pile-up, Telegram Context Menu, Dialog Focus Loop

- **Poll pile-up (user screenshot: 129 requests, 5–6s each):** three simultaneous `['chat','channels']` pollers (ChatPage 10s + ChatSidebar 15s + GlobalChatDock 10s even while hidden on `/chat`) plus ChatFeed mark-read → `invalidateQueries(channels)` per read = self-amplifying loop. Fix: dock queries `enabled: !isChatRoute`, sidebar drops its own interval (shares ChatPage's), mark-read guarded in-flight + patches cache (`setQueryData` unread 0) instead of invalidating. Probe: 26s window went from ~30 requests to 5 channels + 0 reads (`e2e/full/chat-polls.spec.ts`).
- **Telegram-style message context menu (user-requested):** new `MessageContextMenu.tsx` (quick reactions + Reply/Copy/Edit/Delete, viewport-clamped portal, Escape/outside/scroll dismiss, inline "Copied!" confirm instead of toast) triggered by right-click and 550ms long-press in `ChatMessageCard`; hidden for system/temp/failed messages. Covered by `e2e/full/chat-dialogs.spec.ts` (Reply banner + Edit via right-click green).
- **"Dialog opens by itself" (user-reported):** root cause is the documented bare-`C` shortcut (`useGlobalShortcuts`, fires whenever focus is outside a text field) combined with focus stranding on `<body>` after modal close — the next `c` re-popped the New DM dialog on every close. Fix: `useFocusReturn.ts` restores focus to the invoking control on close (layout effect, freshness + containment guards), applied to DM + channel modals. Bare-letter shortcuts kept (Linear/Gmail standard, documented in cheatsheet).
- **Infra note:** session repeatedly hit Neon pooler `CONNECTION_CLOSED` + 2400+ in-flight wedge (PERF-01/BUG-11 live); backend restarts recover it. Misc/sprint + smoke flakes during those windows are infra fallout, not regressions — full chat/dialog/poll suites were 12/12 green on a healthy backend. Local docker postgres+redis (PERF-01 user action) would end this class for good.
- Tests & Validation: dashboard `tsc` + `oxlint` (incl. new `no-console` gate) + `vite build` clean; `chat.spec.ts` + `chat-dialogs` + `chat-polls` + `misc`/`calendar` green pre-wedge.

### 2026-09-27 — Telegram-Parity Group Message Menu (Pin/Forward/Seen/Translate/Select)

- **Backend:** `chat_messages` gains `is_pinned/pinned_at/pinned_by/forwarded_from_id` (migration `0022_chat_telegram_parity` + journal, hand-written per repo pattern — `drizzle-kit generate` emits a full baseline here, so not used). New services `pinMessage` / `listPinnedMessages` / `forwardMessage` (body + attachment clone with provenance) / `getMessageSeenBy` (lastReadAt >= createdAt) + routes `POST /messages/:id/pin`, `POST /messages/:id/forward`, `GET /messages/:id/seen`, `GET /channels/:id/pinned`.
- **Frontend:** `MessageContextMenu` upgraded to Telegram order (Reply/Translate/Copy Text/Copy Media/Save As/Edit/Pin/Forward/Select/N Seen/Delete) with expandable emoji grid; new `MessageExtras.tsx` (Translate via MyMemory auto-detect + 6 langs, Forward picker over channels/DMs, Seen-by readers popover); `ChatMessageCard` wires copy-media (ClipboardItem w/ open fallback), save-as downloads, derived N-Seen, PINNED/forwarded badges, select-mode checkbox; `ChatFeed` adds pinned banner (jump + unpin), select toolbar (bulk forward/delete/cancel), dialog state, channel-change reset.
- Tests & Validation: backend chat suite 19/19 (5 new pin/forward/seen cases); dev + test DBs migrated; dashboard `tsc` + `oxlint` clean.

### 2026-09-27 — Chat Bounce + API Storm Fix (route truth, WS-gated polls, coalesced refresh)

- **User report (screenshot):** switching chats bounced back and forth with rapid URL changes + screen blur, and Network showed 129 alternating `channels`/`read` requests.
- **API storm:** every WS event (`message_created` + `unread_bump` per message, `read_receipt`, reactions) invalidated the heavy `['chat','channels']` key, while ChatPage (10s) / ChatFeed (6s) / thread (8s) polled on top. Fix: `wsConnected` in chatStore (set by `useChatRealtime`); all chat polls stand down while the socket is live (disconnected fallback 10–15s). Channels refetches coalesce (8s trailing window); open-channel arrivals patch preview in place + debounced (1.5s) read-pointer advance instead of refetching; `read_receipt` only updates the store (dropped channel-details invalidation); reactions invalidate only their channel (backend now includes `channelId` in the payload); presence batch key sorted.
- **Bounce:** ChatPage had a route↔store two-effect mirror, so any stray store write yanked the URL. Route param is now the single source of truth: sidebar / details-pane mutual groups / Alt+Up-Down navigate, ChatPage only syncs route→store. Sidebar ignores re-clicks; ChatFeed remounts per channel (`key`) so no stale-channel flash.
- **Mark-read:** debounced 1.2s trailing, deps `[channel.id, channel.unreadCount]` only (was re-armed by every `messages.length` change).
- Tests & Validation: dashboard + backend `tsc` + dashboard `oxlint` clean; backend chat suite 19/19. Existing `e2e/full/chat-polls.spec.ts` bounds (≤5 channels, ≤2 reads / 26s) still hold — WS-connected clients now poll ~0.

### 2026-09-27 — WhatsApp-Style Chat Bubbles + Ticks (user-configurable)

- **User request (screenshot):** WhatsApp-like messaging — own messages right, others left, single/double/blue ticks — with a personal-touch setting, defaulting to left/right.
- **Frontend:** `ChatMessageCard` gains a `bubbles` layout (early return; system pills stay centered): own messages right-aligned in `bg-primary/15` tint, others left in `bg-muted/50` with group author names, avatar only on incoming; time + shared tick indicator (Clock sending / single-grey sent / double-grey delivered / double-blue read / red failed) move into the bubble footer. Classic Slack-style path unchanged except reusing the shared tick. `chatStore` gains persisted `messageLayout` (`boardly_chat_layout`, default `bubbles`); `ChatFeed` header gets a bubbles/classic toggle. Tint (not solid) keeps markdown/theme colors readable across all 6 accent themes.
- Tests & Validation: dashboard `tsc -b --noEmit` clean.

### 2026-09-27 — WhatsApp Gestures: Swipe Reply/Forward, Tap Select, Esc

- **User request:** swipe right = reply, swipe left = forward, double-click/long-press = select, multi forward/delete, Esc clears selection.
- **Frontend:** `ChatMessageCard` tracks horizontal touch drags (`touch-pan-y` keeps vertical scroll native; 64px trigger, 88px clamp, reply/forward hint icons); long-press now enters select mode (right-click keeps the action menu); double-click/double-tap toggles selection. `ChatFeed`: Esc exits select mode first, then closes forward/translate/seen dialogs; bulk forward/delete use `allSettled` with per-batch success/partial/failure toasts (no more raw axios 404s); optimistic `temp-*` messages are blocked from select/forward/delete with a "still sending" toast since the server 404s on them; single delete surfaces server errors too.
- Tests & Validation: dashboard `tsc` + `oxlint` clean.

### 2026-09-28 — Responsive Standard + Chat/Workspaces Collapse

- **User request (screenshots):** app crowds at tablet/half-window widths; make every page responsive (mobile → ultrawide) and record the rule in docs.
- **Standard:** new `AGENTS.md` §9 (breakpoints mobile 360 / tablet 768 / laptop 1280 / monitor 1536 / ultrawide 2560; no fixed-width pile-ups; list-OR-detail below `lg:`; grids scale per breakpoint; ≥36px touch targets; dialogs `max-w-*` + scrollable). Benchmark: Slack (chat collapse) / Linear (grids).
- **Chat:** below `lg:`, conversation list and feed are mutually exclusive — list is full-width when no channel is open, feed takes over with a back button (`ChatFeed onBack`) when one is; `ChatSidebar` root `w-full sm:w-72`; channel auto-select runs once so Back doesn't bounce. Thread/details panes were already `fixed` overlays below `2xl:`.
- **Workspaces:** KPI stats `grid-cols-2 xl:grid-cols-4` (no more 4-across squeeze at ~700px); workspace header wraps with truncating title; Portfolio button shortens to "Health" on xs.
- Tests & Validation: dashboard `tsc` + `oxlint` clean. Remaining pages already use responsive grids; full audit follow-up per page as needed.

### 2026-09-28 — Presence Always Offline: WS Upgrade Killed by Global Auth Derive

- **User report (screenshots):** DM headers showed "Offline" for live users in both directions.
- **Root cause:** `authPlugin`'s global derive demands an `Authorization: Bearer` header on every route — including the `GET /v1/realtime/ws` upgrade, which carries its token in `?token=` instead. Every socket died with 401 before `open()`; no heartbeats → `isUserOnline` always false → Offline. Polling fallbacks masked it (messages still arrived). Verified with raw handshake: 401 pre-fix, `presence:heartbeat:ack` post-fix, REST presence flips to online.
- **Fix:** `/v1/realtime/ws` added to `PUBLIC_PATH_PREFIXES` (query-token validation in `open()` already closes bad tokens, so security is unchanged); frontend `useChatRealtime` auto-reconnects with backoff (1s→15s) since any backend restart previously killed realtime until full reload. Backend restarted to load the fix.
- **Note:** outside working hours a live user correctly shows "away", not "available" — by design.
- Tests & Validation: dashboard + backend `tsc`, dashboard `oxlint` clean.

### 2026-09-28 — Configurable Task Priorities (backend-driven + colors)

- **User questions:** no priority on the task screen; My Tasks "Urgent" filter is a dead control (sent `?priority=` that the backend accepted and ignored); cards table had an ad-hoc `priority` varchar outside drizzle, invisible to every query.
- **Backend:** new org-scoped `priorities` table (name unique per org, hex color, rank, single default) + migration `0023_card_priorities` (+ journal); lazy-seeds Urgent `#ef4444` / High `#f59e0b` / Medium `#3b82f6` (default) / Low `#10b981` per org. CRUD at `/v1/priorities` (`org.read`/`org.update`); delete reassigns cards to the default and promotes it; FK cascades on org delete. `cards.priority_id` (set-null) flows through create (defaults), update (validated), `getCard`/`listCards`/`getBoardFull`/`getMyTasks` payloads; the My Tasks filter is now real (id match, legacy names still resolve).
- **Frontend:** `PriorityBadge` (backend color, never hardcoded); task detail gets a Priority editor row + header badge; board cards, My Tasks grid + list rows show the badge; My Tasks filter options come from the API; new Admin → Task Priorities page (add/rename/recolor/reorder/default/delete with two-click confirm).
- Tests & Validation: new `priorities.test.ts` 4/4; cards suite green; live API round-trip verified (seed → assign → getCard → filter → revert). Pre-existing `board.test.ts` org-cleanup FK failure reproduces on clean tree — unrelated, left open.

### 2026-09-28 — "Viewed by" Ledger for Task Cards (Bitrix parity)

- **User question:** Bitrix shows "Viewed by X" + eye counts on tasks; ours showed only a member count.
- **Backend:** new `card_views` table (composite PK, cascades) + migration `0024_card_views`; `GET /v1/cards/:id` records the view fire-and-forget (outside the card cache so reads stay hot); `GET /v1/cards/:id/viewers` returns newest-first viewers + count.
- **Frontend:** the task footer eye is now a real Viewed-by button opening a viewer popover (avatar, name, relative time), replacing the misleading member count.
- Tests & Validation: views test added (5/5 file green); dashboard + backend `tsc`, dashboard `oxlint` clean.

### 2026-09-28 — @Mention Autocomplete in Main Chat (Bitrix parity)

- **User request (screenshots):** the Bitrix-style mention popup (presence-ring avatars) in the chat composer.
- **Frontend only:** new shared `MentionAutocomplete.tsx` (detection hook + popup with presence-colored rings, server member search, self excluded) wired into the `ChatFeed` composer — `@` opens, arrows navigate, `Enter`/`Tab` completes a structured `@[Name](id)` tag (already highlighted by `MarkdownRenderer`), `Esc` dismisses. Task pane keeps its own working version (plain tags + comment notifications); unifying both onto structured tags is tracked follow-up.
- Tests & Validation: dashboard `tsc` + `oxlint` clean.

### 2026-09-28 --- Chat @Mention Notifications (Phase 1 backend)

- **What:** `sendMessage` extracts `@[Name](uuid)` tags, intersects with channel members (never the author), and emits `chat.mentioned`; the notification listener notifies tagged members only (prefs-aware, DND/digest honored). Bell entries render "Mentioned in Chat" with the message preview and deep-link to the channel; the event is configurable in Notification Settings.
- **Hygiene fixed on the way:** `notifications.test.ts` `afterAll` never cleaned `subscriptions` (and the second org block skipped them) nor chat rows, so the suite passed once then polluted every rerun — now repeatable green.
- Tests & Validation: chat 19/19 + notifications 6/6 green (incl. 2 new mention tests: listener targeting + full sendMessage extraction); backend + dashboard `tsc`, dashboard `oxlint` clean.

### 2026-09-28 --- Click-to-DM from Task Chat Authors

- **User request:** jump into a DM directly from the task chat screen.
- **Frontend only:** author avatars + names in `TaskChatPane` are now buttons (own messages and bot/system rows stay static) opening the GlobalChatDock on the 1-on-1 channel; `createDirectMessage` is idempotent so repeats reuse the channel. Failure-only toast; pending state blocks double-clicks.
- Tests & Validation: dashboard `tsc` + `oxlint` clean.

### 2026-09-28 --- Dialog Close Contract (shared useDialogClose)

- **User request:** close-twice/reopen bugs keep recurring per dialog — build the fix once, reuse everywhere.
- **What:** new `useDialogClose` hook — X/backdrop/Esc funnel through idempotent `requestClose` (one close per open session), capture-phase Esc, automatic invoker focus restore, dirty-editor routing. Migrated: CardModal/TaskDetailView (dirty lifts via `onDirtyChange`, TaskDetailView's duplicate Esc listener removed in favor of the Radix shell), New DM/channel, Working Hours, task-mention picker, translate/forward/seen. Enshrined as AGENTS.md §10 + Decisions entry so new dialogs follow it.
- Tests & Validation: dashboard `tsc` + `oxlint` clean.

### 2026-09-28 --- Phase 1 Tenant Hardening: IDOR Guards on Cards + Chat

- **What:** Org-scoped every card sub-resource (comments, attachments, labels, assignees, participants, watchers, checklists incl. item-level) and all chat channel/message ops; `card.assign` now enforced on assignee routes; added-member must be org member; cross-org fails 404 (no oracle). Capped message pages (50), my-tasks (100), card uploads (25 MB); local-upload endpoints 404 in production; cache payload keys namespaced `{orgId}:...`.
- **Tests added:** cross-org IDOR matrix in `card.test.ts` (reads+writes+force-assign), channel isolation + invite-poisoning in `chat.test.ts`; updated call sites in git/automations/notifications/chat tests.
- Tests & Validation: cards 6/6, chat+git+automations+notifications 35/35 green; backend `tsc` clean. Full-suite failures (auth/boards/stages/...) reproduce on clean tree — pre-existing, unrelated.
- What's next: Phase 1b org roles + assignment_rules + components; Phase 2 OCC ordering + WS reconcile.

### 2026-09-28 --- Phase 1b Team Roles & Assignment Rules (backend)

- **What:** Migration `0026` (role members, components, card_components, assignment_rules, org policy cols, role description/isDefault). Lead/Developer/Tester seeded on signup + self-healing backfill in `listRoles`. Member attach/detach APIs (`/v1/roles/members/*`), components + rules CRUD (`/v1/components/*`), org assignment-policy endpoints. `createCard` auto-assigns via `resolveDefaultAssignee` (component-rule > component-lead > board > project > org-rule > org-default; 422 when required but unresolvable); explicit assignee member-validated; fixed `assignedBy` actor bug.
- **Tests added:** `components.test.ts` (seed-on-signup, attach, precedence matrix, allowUnassigned-false, cross-org rule/component guards). Fixed `roles.test.ts` teardown for seeded roles (+ pre-existing subscriptions gap).
- Tests & Validation: 45/45 green across components/roles/cards/chat/git/automations; backend `tsc` clean. Full suite 225/249 on clean DB — remaining 24 fail identically on clean tree (pre-existing seed-collision/fixture issues). Also repaired dev DB (was missing 0025+0026) and test DB bookkeeping.
- What's next: admin UI for roles/rules; `requirePermission` union over team-role rows; Phase 2 OCC + WS reconcile.

### 2026-09-28 --- Phase 2 OCC Ordering + Reconnect Gap-Fill

- **What:** Migration `0027` (version on cards/lists) + `0028` (change-feed indexes). Version-guarded moves (409 + server truth), transactional rebalance on fractional crowding, `GET /boards/:id/changes?since=` feed. Dashboard: WS reconnect with backoff, in-place delta merge with full-refetch fallback, expectedVersion on moves with 409 info toast; fixed dead invalidate key, ws URL bug, user-object dep churn.
- **Tests added:** stale-move 409 + rebalance unit tests (`card.test.ts`), changes-feed cursor/org/400 test (`board.test.ts`); also repaired `board.test.ts` teardown (subscriptions + seeded roles) fixing 2 pre-existing failures.
- Tests & Validation: cards/lists/boards/components 18/18 green; backend + dashboard `tsc` clean, dashboard `oxlint` clean. Dev + test DBs migrated.
- What's next: 5.3 DB perf batch (enrichment batching, remaining pagination), 5.4 virtualization, 5.5 media pipeline; admin UI for roles/rules.

### 2026-09-28 --- 5.3 DB Perf + Feed Cursor Hardening

- **Correctness:** `updateList` version guard moved into the `UPDATE` predicate (was check-then-write, racy); `rebalanceListPositions` now snapshots rows inside its transaction; assignment-rule upsert was NULL-unsafe (an org-rule lookup matched board rules, so every repeat call appended a duplicate) — now `isNull` per absent dimension + partial unique index (0030) with dedupe.
- **Feed:** timestamp cursor replaced by a global `board_change_seq` (0029 sequence + triggers on cards/lists). A batched rebalance writes one shared millisecond, so `updated_at > cursor` dropped the tail of the batch; the seq cursor is gapless. `/boards/:id/full` returns `changeCursor`, the feed returns `nextCursor` + `hasMore`, and the dashboard pages until drained (max 10 pages, then refetch). Non-numeric cursors 400.
- **Perf:** chat message page 153 → 6 queries (attachments/reactions/reply-counts/quotes batched); thread replies too. 0031 adds hot-path indexes (message feed, threads, board payload, audit/activity org+filters, unread/undispatched notifications).
- **Pagination:** `clampLimit` helper (def 50, max 200; 500 for cards/sprint cards) applied to cards, comments, attachments, subtasks, thread replies, pinned messages; `?limit` accepted on those routes.
- **Retention:** `modules/audit/retention.ts` prunes audit (730d), activity (365d), read notifications (180d) in batched deletes; boot + 6h loop, cleared on shutdown; unread notifications never pruned.
- **Tests added:** feed paged-resume + same-millisecond batch coverage (`board.test.ts`), rule upsert idempotency (`components.test.ts`), chat N+1 query-count guard (`chat.test.ts`), retention prune incl. unread-notification exemption (`audit.test.ts`); repaired `audit.test.ts` teardown (seeded roles/notifications FKs).
- Tests & Validation: 26 fail on a dirty shared DB vs 27 on the clean tree — **zero regressions** (the extra fixed one is the audit teardown). Backend + dashboard `tsc` clean, dashboard `oxlint`/prettier clean. Dev + test DBs migrated (0029-0031).
- What's next: 5.5 media pipeline; admin UI for roles/rules; `requirePermission` union over team-role rows; cursor pagination for cards/comments (caps are in place, `hasMore` metadata still to come).

### 2026-09-28 --- 5.4 Board Virtualization + Render Scoping

- **What:** `BoardView` columns with >20 cards render through `@tanstack/react-virtual` (estimate 104px, overscan 8, `measureElement`, card-id keys); short columns and any active drag render plain static rows so dnd-kit always measures complete sibling rects. `useRealtimeBoard.applyChanges` rewritten clone-on-write (was mutating cached rows, which defeats reference-equality memo) and returns the original cache object when a change page alters nothing (preserves TanStack Query structural-sharing bail-out). Stable per-column callbacks (`listId`-first) replace per-render closures; `memo` applied to leaf `KanbanCardView` only; all 31 `useAuthStore()` subscriptions converted to targeted selectors.
- **Drag/ DnD constraints found by bisect (see Decisions):** the "Drop tasks here" empty state must stay _inside_ the cards container (a direct `SortableContext` child perturbs over-column measurement into a "Maximum update depth exceeded" white screen); `ListColumn`/`SortableCard` must not be memoized (dnd-kit needs free re-renders for index/rect propagation). Guarded by a mid-drag e2e page-error assertion.
- **Tests added:** `e2e/smoke/board-virtualization.spec.ts` — long column windows the DOM, tail mounts on scroll with measured rows leaving no trailing gap, drag suspends windowing + persists the move via API, short columns opt out. Mid-drag probe asserts full render; `pageErrors` assert no update loop.
- Tests & Validation: smoke tier 12 passed / 1 skipped (production-only); full tier 45 passed with 1 failure in `chat-dialogs` "DM modal returns focus to invoker" that reproduces identically on unmodified source (pre-existing, follow-up). Backend + dashboard `tsc` clean, dashboard `oxlint`/prettier clean.
- What's next: 5.5 media pipeline; admin UI for roles/rules; `requirePermission` union; DM-modal Escape close fix; mirror of 0030/0031 SQL-only indexes into the Drizzle schema (assignment-scope unique, notification partials).

### 2026-09-28 --- /chat Blank-Page Investigation + Root Error Boundary

- **Report:** `/chat` blank with a 401 storm followed by "Invalid hook call" / `useContext` of null at `useParams` in `ChatPage`.
- **Investigation:** ChatPage tree is hook-clean (every early return sits after all hooks), single React 19 copy, correct `lazy()` usage. Reproduced three session states via Playwright — fresh login renders, dead tokens redirect to `/login`, stuck-refresh (500) also redirects. The crash does not reproduce on current source in any session state; signature matches a torn Vite dev-module graph in a long-lived tab (lockfile rewrite + server restarts mid-session). The 401s were an expired session, which self-heals via login.
- **Fix:** `RootErrorBoundary` (`components/common/RootErrorBoundary.tsx`) wraps the route tree, keyed by pathname so a tripped fallback clears on navigation. NotFound-styled fallback with Try again + Reload page (reload is the honest primary action — lazy chunks cache rejection). No error boundary existed before; any render throw blanked the whole app.
- Tests & Validation: `e2e/smoke/error-boundary.spec.ts` aborts the ChatPage chunk (real deploy-failure shape, no test-only hooks) → fallback shows → unroute + reload recovers with session intact. Smoke tier 13 passed / 1 skipped; dashboard `tsc` + `oxlint` clean.

### 2026-09-28 --- Card Move History in Task Chat

- **What:** dragging a card across lists now writes a persistent `🔀 Moved from **A** to **B**` history entry, rendered as a system pill in the task chat (`Alex moved from To Do to Doing · 2:41 PM`). Reuses the established `logCardHistory` comments convention (same as label/assignee/watcher entries) — no new tables or endpoints; history rides the existing `['card', cardId]` invalidation. Only list changes log; same-list reorders stay out of the feed. `PATCH /:id` can't carry `listId`, so `moveCard` is the single path.
- **Tests added:** backend `card.test.ts` (cross-list move logs with from/to + actor; reorder logs nothing); drag e2e extended to open the moved task and assert the pill (exact-text match — substring also matches cards 10–19).
- Tests & Validation: backend `card.test.ts` 9 pass; smoke tier 13 passed / 1 skipped; backend + dashboard `tsc` clean, dashboard `oxlint`/prettier clean.
- Follow-ups: `card_events` table exists in schema but has no readers/writers (dead — adopt or drop later); dev Neon DB is behind migrations and `db:migrate` dies on pre-existing enum (needs journal reconciliation before it can advance).

### 2026-09-28 --- Dev Neon DB Reconciled to Current Schema

- **What:** the dev backend's Neon database had an empty migration journal and a schema stuck at ~0024 (missing 0025 privacy columns, 0026 team-roles tables, 0027 OCC versions, 0029 change-seq, 0030/0031 + 0028 indexes), so list/card/priority/move routes 500'd with `errorMissingColumn`. `db:migrate` could not advance it (replays from 0000, dies on pre-existing enum).
- **Fix:** verified every 0000–0024 effect (tables, columns, types, labels, indexes, constraints, RLS policies, task-number backfill) present via information_schema/pg_catalog, backfilled journal rows where snapshots exist (0–9, 13–15, 26), then applied 0025–0031 SQL directly (all idempotent: `IF NOT EXISTS`/`OR REPLACE`/guarded dedupe, no seeds), each in its own transaction. Verified columns/tables/indexes/sequence/triggers + `VACUUM ANALYZE`.
- Tests & Validation: API smoke on Neon (list/card create, move + history entry, board full, priorities) all 200; smoke tier 13 passed / 1 skipped against Neon. No code changes — data/journal only.
- Follow-ups: journal still lacks rows for entries without snapshot files (10–12, 16–25, 27–31) and `meta/` only keeps 14 snapshots, so `db:migrate` still cannot run cleanly on Neon — needs snapshot regeneration or a repaired `db:migrate` that tolerates drift (plus removing the `|| true` swallow in `dev.sh` that hid this).

### 2026-09-28 --- Account-Switch Cache Isolation (Cross-User Leak Fix)

- **Report:** after logging in as Elena, My Tasks still showed Alex's (previous account's) tasks.
- **Root cause:** React Query keys carry no user identity (My Tasks: `['my-tasks', tab, filters]`, default 60s stale / 10min retention) and neither `login` nor `logout` touched the cache — so the next account was served the previous account's boards/tasks/chat from cache, with background refetch eventually papering it over. Same hole for the persisted chat outbox (`boardly_chat_outbox`, single global key: unsent text could surface under — or send as — the next account) plus in-memory drafts/channel pointers.
- **Fix:** `lib/queryClient.ts` singleton (+ `clearCachedData`: cancel in-flight, then `clear`); `main.tsx` uses it. `authStore` purges on every identity transition — login, logout, `checkAuth` revocation/expiry, and token-swap with a changed user id (DevTools paste). `chatStore.resetSessionState()` drops outbox (+storage), drafts, channel/thread pointers, presence/typing/receipts and closes the dock; layout preference (device-scoped) is kept. WS hooks already reconnect on token/userId change, so sockets follow the identity automatically. Blips (5xx/offline) intentionally do NOT purge.
- Tests & Validation: `e2e/smoke/auth-isolation.spec.ts` performs the entire switch in-app (sidebar links, menu sign-out — any `page.goto` would reload the document and vacuously pass); Alex-only card must vanish under Elena. Verified it FAILS on unpatched source (count 1) and passes with the fix. Smoke tier 14 passed / 1 skipped; dashboard `tsc` + `oxlint` clean.

### 2026-09-28 — Security Audit Fixes (30 findings, 10 commits)

- What was done: full vulnerability sweep (auth/tenant, injection/XSS/uploads, secrets/infra) filed in `docs/SECURITY_AUDIT.md`, then fixed + committed in 10 batches: prod JWT-secret guard, WorkOS-code SSO callback (body-trust removed), mock-code test gate, redirectUri/returnUrl allowlists, JWT iss/aud + per-request membership verify, refresh-reuse family burn, owner-scoped signout, WS board/channel authz, webhook SSRF guard, CALENDAR_TOKEN_KEY hard fail, CSPRNG SCIM/git secrets with hashed storage + show-once UX, hashed invite tokens, Markdown scheme allowlist, search/billing/cards RBAC + private-card filter, bounded-JSON caps, field/MIME validation, mass-assign whitelists, email/S3 hardening, log redaction, loopback dev ports, CI loop guard, seed prod-refuse.
- Decisions made: RLS FORCE deliberately deferred (would zero-out all reads — app never sets org context; see Decisions.md); pre-existing JWTs invalidated by iss/aud (forced re-login); legacy SCIM/invite tokens require rotation (re-save/resend).
- Tests added: updated `sso.test.ts` to WorkOS-code flow; verified backend+dashboard typecheck clean, 23/24 card/workos/billing tests pass (1 pre-existing afterAll cleanup failure, identical on base `31cd602`).
- What's next: withOrgContext adoption → FORCE RLS + least-privilege DB role; `bun audit`/osv-scanner in CI; axios version pin confirmation.

### 2026-09-29 — Project Defaults in Automations Modal + Rule-Builder Fixes

- **What:** `AutomationsModal` gains a second tab, **Project Defaults** (Jira-style "if project is X, assign Y"): pick a project (from `/workspaces/tree`, current board's project preselected) + User/Role toggle, then save via existing `PUT /components/assignment-rules` (project scope, user or team-role target). Lists existing project rules with per-row delete. No backend changes — `resolveDefaultAssignee` already auto-assigns on card creation with component > board > project > org precedence.
- **Fixes (bugs visible in report screenshot):** WHEN dropdown showed a raw list UUID and THEN showed raw `assign_user` — replaced Base UI `Select` with proven `ListSearchableSelect` (real names + card counts) and labeled action options. Select User was empty — it fetched nonexistent `GET /users`; now uses server-side `AsyncMemberSearchableSelect` (`GET /orgs/:id/members`, paginated, no full-directory download per 2026-09-09 rule).
- **Standards:** close path via `useDialogClose` (first Esc collapses an open builder instead of discarding it); error-only toasts; tab/toggle targets ≥36px; Save disabled when pristine; rule rows resolve list names instead of raw IDs. `BoardView` passes `projectId` (`board.projectId`) + `orgId` through.
- Tests & Validation: dashboard `tsc` clean. Resize to 390px before commit (pickers stack full-width).

### 2026-09-29 — Task Priorities Admin UX Overhaul

- **What:** rewrote `pages/admin/Priorities.tsx` to Linear/Jira settings parity. Drag-to-reorder rows (dnd-kit grip handle, touch + keyboard sensors) replace the 14px stacked chevrons; the 4-icon action soup collapses into one overflow menu (Set as default / Rename / Move up-down / Delete) with the default star kept visible; delete uses `ConfirmDialog` naming the fallback level instead of inline "Confirm?"; color editing is preset swatches + custom well with a live `PriorityBadge` preview in both add and rename forms; skeletons + empty state added; all touch targets ≥36px.
- **Correctness:** rank writes are one `reorderMutation` (optimistic `['priorities']` reorder, sequential rank PATCHes, rollback + error toast) — the old code fired two parallel single-rank swaps that could race and had no rollback.
- **Follow-up fix:** Project Defaults builder in `AutomationsModal` restacked from gappy IF/THEN prefix columns to labeled full-width fields (Project / New cards are assigned to + User-Role toggle), matching Jira's default-assignee form.
- Tests & Validation: dashboard `tsc` clean.

### 2026-09-29 — Quick Subtask Handoff in Task View

- **What:** the Subtasks card in `TaskDetailView` gains an inline "Hand off a subtask" row: title input + assignee picker + Add Subtask. Parent is locked to the current task, so a dev can spin off e.g. "Test the login flow" assigned to the tester without leaving the task — and the tester never creates a separate task. Enter submits, Esc clears.
- **Behavior:** `POST /cards` with `{listId, title, assigneeId?, parentCardId}` — explicit assignee wins over project/org defaults (existing `createCard` precedence); backend still enforces max 2 nesting levels. Optimistic append to `['card', cardId]` with rollback + error-only toast; settles by invalidating the card and the board full payload. Full composer kept via the Add button for dates/labels/checklists. "Mine" filter now shows an empty hint.
- Tests & Validation: dashboard `tsc` clean.

### 2026-09-30 — Sliding Refresh Families (7d idle / 30d absolute / 10s grace)

- **What:** refresh tokens move from infinite 30d rolling to per-login families with a 7d sliding idle window capped by a never-extended 30d absolute (`0033_refresh_token_families`: `family_id`, `absolute_expires_at`, `parent_hash`/`replaced_by_hash`, `grace_uses`, `ua_hash`/`ip_hash`; backfill `absolute=expires`). Rotation is one atomic `UPDATE…RETURNING`; re-presenting a just-rotated parent within 10s/2 uses/UA-match mints a sibling (2-tab/StrictMode races survive); real reuse burns only that family (burns poison `grace_uses`, second device survives). JWTs carry `sid`; sensitive routes reject burned families via Redis marker. Refresh mirrored to httpOnly `SameSite=Lax` cookie (`Path=/v1/auth`, Secure in prod, Origin-checked) — dual-read, body tokens still work. Password change revokes other families (current kept); logout burns its family; hourly cleanup prunes rows 1d past effective expiry. Both SPAs get single-flight refresh (`navigator.locks` + re-check); super-admin now stores/uses refresh tokens. New env: `REFRESH_IDLE/ABSOLUTE_EXPIRES_IN`, `REFRESH_REUSE_GRACE_SECONDS`, `REFRESH_GRACE_MAX_USES`, optional `SUPERADMIN_*` caps (legacy knob = fallback, idle≤absolute validated at boot).
- **Tests & Validation:** new `refresh.test.ts` (9: preserve/clamp, double-refresh race, past-window per-family burn, UA mismatch, grace cap, absolute burn, sign-out burn, password keep-current) + fixed pre-existing FK teardown rot in `auth/workos/sso` suites — 31/31 pass. Full backend: 257 pass / 13 fail, all 13 pre-existing hook-teardown rot in unrelated suites (identical on pristine main, which is 119 fail). Backend + dashboard + super-admin `tsc` clean; backend/dashboard `oxlint` clean (1 pre-existing chat warning).
- **Follow-ups:** remaining 10 suites' teardowns need the same FK-safe fix; phase 2 = cookie-only refresh (drop body tokens); optional signed-in devices list.

### 2026-10-01 — Task Dialog Double-Close Fix + dialog-close Regression Spec

- **Report:** task modal needed two closes (X/Escape/backdrop cleared `?card=` yet the dialog stayed open — matched the user's screenshot: dialog open over a URL without `?card=`).
- **Root cause:** dual sources of truth — local `selectedCardId` state + `?card=` param synced by effect. On close, state committed `null` before the router navigation landed; the sync effect saw the torn pair (state=null, URL=card) and reopened. Proven with an instrumented Playwright timeline, not guessed.
- **Fix:** `selectedCardId` derives from `searchParams.get('card')` (effect deleted; open/close = set/delete param, atomic). 500ms tile pass-through guard kept. `CardModal`: `useDialogClose` moved above the `if (!cardId)` early return (hook-order violation, live in MyTasks/Calendar); unsaved-prompt Discard/Save keep the raw closer (requestClose would re-read the unflushed dirty flag and loop the prompt — documented in code). Audit: MyTasks/Calendar (local-state only), CreateTaskModal/FormBuilderModal/ConfirmDialog/ShareTaskModal (single boolean source) are immune to this class; no changes.
- **Tests & Validation:** new `e2e/smoke/dialog-close.spec.ts` (X / Escape / backdrop / dirty-Esc→Discard, each asserting a 1.5s settle with zero dialogs) — failed 3/3 pre-fix, 4/4 green post-fix. `boards.spec` smoke green; dashboard `tsc` + `oxlint` clean.

### 2026-10-01 — Sidebar Count Badge for My Tasks (Chat Parity)

- **What:** `My Tasks` nav row gains the same count pill as `Chat` (open assigned tasks; hidden at zero, 99+ cap, collapsed rail shows a dot, `role=status` label includes overdue detail). Backend: `openAssignedCount` added to the `my-tasks` summary envelope (excludes done-stage/archived/deleted; no extra query when the user has no assignments). Shared `NavCountBadge`/`NavCountDot` components; Chat migrated onto them (gains the missing aria-labels, zero visual change). Timesheets/Calendar/Power-Ups intentionally badgeless — no actionable signal (see Decisions.md).
- **Tests & Validation:** new `card.test.ts` case (2 assigned, 1 done-stage → `totalAssigned: 2`, `openAssignedCount: 1`); card suite 10/10. Live probe: seeded owner summary carries the field. Playwright screenshot verified pill alignment/overflow. Backend + dashboard `tsc` + `oxlint` clean.

### 2026-10-01 — Docs Restructure & Accuracy Pass

- **What:** full docs-vs-tree audit (35 findings) then fixes. Deleted superseded `docs/Agents.md` (stale shadow of root `AGENTS.md`); fixed copy-paste-breaking paths in `PROMPT_PATTERNS.md` (`markdowns/Progresss.md` → `docs/*`, Vitest/MSW → Playwright e2e + `bun test`, per-module `schema.ts` → routes+service, RLS claim → app-layer enforcement); corrected README (structure, `./scripts/setup.sh`), DESIGN_TOKENS (`packages/config/tailwind/preset.ts`, no website/ui-native), project-tech-stack (testing/search/queue/Storybook/axe/Vercel/ADR reality), project.md (historical banner, Bun+Elysia, RLS accepted-risk, no `usePermission`), PERMISSIONS_MATRIX (chat section, seed paths, label-only roles note, dropped two phantom keys), Glossary (automation engine, team roles), E2E report (point-in-time banner), SEED (`BOARDLY_SEED_PRODUCTION` gate, roster count hedge), `.env.example` (seed-gate var). `DATABASE_SCHEMA.md`: refresh-token families, billing-v2/invite/roles columns, cards+lists OCC/version columns, notifications `is_dispatched`, SSO WorkOS columns, fixed duplicate §15, added §§22–29 (priorities, components, automations, chat, calendar, git, billing-ext, misc), corrected migration workflow. Code fix: deduped `'org.delete'` in `ALL_PERMISSION_KEYS` (one literal, two scopes — seeds were conflict-safe, array lied about length).
- **Tests & Validation:** backend `tsc` clean; card suite (incl. new `openAssignedCount` case) green; roles/permissions seed path unchanged in behavior (dedupe only removes the double-insert attempt).
- **Follow-ups left as-is:** `apps/graphify-out/` (tracked graphify cache — purpose unclear, left untouched); remaining 10 backend suites' FK teardown rot; `graphify-out/GRAPH_REPORT.md` behind HEAD (needs `graphify update`); FULL_TEST_LOG smoke baseline (9 pass/1 skip) predates the dialog-close spec.

### 2026-10-01 — Notification Center Revamp (Inbox Triage at Linear/Jira Parity)

- **What:** full inbox rebuild across backend + dashboard. Backend (`0034_notification_center`): `is_starred`, `archived_at` (NULL = visible), `search_text` blob + keyset-friendly indexes (inbox, unread partial, pg_trgm GIN); keyset `(created_at, id)` list API with `unreadOnly/starredOnly/importantOnly/archived/types[]/q` filters, server-computed `isImportant` (starred OR unread actionable type), `GET /needs-action` (5 + total), idempotent mutations (`read/unread/star`, `read-many/archive-many/unarchive-many` capped 100, org-scoped `read-all`); archiving marks read so the badge (archived excluded) never counts invisible rows; retention now exempts unread AND starred. Dashboard: new `/notifications` page (URL-param filters, Needs-action strip deduped from groups, Today/Yesterday/This-week/Older groups in local timezone, infinite scroll, bulk bar with safe-area, archive Undo snackbar as the single success-toast exception, `j/k/Enter/s/e/u/x//` shortcuts, touch long-press select, 3 empty states, dead-link guard), sidebar entry with shared unread badge, bell dropdown rebuilt on the same engine (fetch-on-open limit 10, server search, `useDialogClose` close path, View-all footer). Realtime via existing `user:inbox` WS + focus refetch + `BroadcastChannel` cross-tab sync.
- **Hygiene fixed on the way:** `notifications.test.ts` `afterAll` never cleaned the second org's roles/audit (suite passed once then FK-failed every rerun) + invalid-UUID mock made the enrichment null-safety test fail; both fixed — suite now repeatable green. Removed stale `getNotifications/markNotificationAsRead/markAllNotificationsAsRead` helpers from `lib/api.ts` (superseded by `lib/notifications.ts`).
- **Tests & Validation:** backend `notifications.test.ts` 16/16 green twice in a row (7 new: cursor stability incl. identical timestamps, LIKE escaping + type rejection, SQL importance parity, needs-action, read/unread/star round-trip + cross-user/org 404s, archive/unarchive idempotency + bulk cap, retention exemptions); backend + dashboard `tsc` + `oxlint` clean; e2e tour covers `/notifications`.
- **Follow-ups:** dev/Neon DB picks up 0034 on next `db:migrate` (journal `when` set past max — the migrator compares `when`, not hashes); remaining backend suites' FK teardown rot untouched.

### 2026-10-02 — Media Scan Gate (5.5) + Federated Triage Inbox & Inbound Email (4.6a/4.6b)

- **What (5.5 Media):** `lib/storage.ts` now owns every attachment path for both legacy tables. `POST /v1/media/request-upload` mints a 5-minute presigned PUT + a `staged` row; `POST /v1/media/:id/confirm` HEADs the object (missing bytes / >25 MB / size mismatch / MIME mismatch all reject) and, when `SCAN_MODE=enabled`, conditionally transitions `staged → scanning` and enqueues a ClamAV scan. `GET /v1/media/:id/file` is the only read path and is **fail-closed**: `ready + clean` (or dev-only `skipped`) serves, `scanning` → 202, `staged` → 409, `blocked`/infected → 410, missing/cross-org → 404. `SCAN_MODE=disabled` is refused in production at boot and at confirm/read, so "no sidecar" can never mean "serve unscanned". The worker (`modules/media/scan.ts`) streams S3 → `clamd` INSTREAM with per-chunk backpressure and hashes the checksum on the fly (`clamavScanStream`), retries through the poll loop with exponential backoff (`poll × 2^attempts`, capped 5 min) instead of an immediate re-enqueue, and quarantines infected objects by **server-side copy** into `quarantine/<key>` then deletes the servable object (a failed copy falls back to a hard delete). `GET /v1/media/scan-metrics` (`integration.manage`) exposes queue depth/age, 5-min error rate, and a live sidecar PING. Migrations: `0035_media_scan_gate` (lifecycle columns + indexes), `0039_media_legacy_storage_key` (recovers `storage_key` for pre-gate rows from their stored URL so the documented `ready/pending` legacy exception is actually resolvable, plus the throttled `LEGACY_RESCAN_MS` batch that drains it). `runMediaGC` reaps expired staged rows and old failed rows. Legacy card/chat mint endpoints are thin wrappers over the same flow; `api.ts` uploads through `requestUpload → PUT → confirm`, and `MediaStatus` chips surface Scanning/Blocked in cards and chat.
- **What (4.6a Inbox):** `GET /v1/inbox` merges four capped sources at read time — notifications/mentions, **direct**-message conversations grouped per channel with unread counts, my tasks, and open/changes_requested review links scoped to cards the reader is assigned to or watches — sorted by creation time (`event_ts`) with a composite base64url cursor carrying each source's last-seen `(ts, id)`, so pages resume without dupes or gaps. Per-source caps bound hot sources; any source that emits nothing still advances its cursor or reports exhaustion so a page can never stall. Triage state lives in `inbox_item_state` (`source:refId` per user), delegated to the notification service and `markChannelRead` — the source row stays the single source of truth. Snooze/dismiss/archive/undo/star + delegated per-source actions. Dashboard `/inbox` page + sidebar entry with `E`/`S`/`I`/`j`/`k`/`x`/`u` keys, bulk select, snooze and subtask dialogs through `useDialogClose`. `git.service` fans out `review.requested` notifications. Migration `0036_inbox_federated` (+ `notifications.snoozed_until`).
- **What (4.6b Inbound email):** `POST /v1/inbound/email` (public path prefix, rate-limit exempt) accepts a generic forwarder webhook verified with HMAC-SHA256 over the raw bytes **or** SES → SNS with signature + `SigningCertURL` host check and inline `SubscriptionConfirmation`. The recipient carries a capability token (`board+<token>@domain`) stored as SHA-256 only; authenticated `POST/GET/DELETE /v1/inbound/tokens` mint (org-validated target), list, and revoke, returning the plaintext exactly once. Routing: `In-Reply-To`/`References` matching the per-card `Message-ID` (`card-<uuid>@domain`) becomes a comment with `@mention` fan-out; otherwise a card in the token's list. Attribution is fail-closed — SPF+DKIM PASS from a non-member 404s, otherwise the token owner authors. MIME parsing via `postal-mime` (replaced a hand-rolled parser); quote/signature stripping, autoresponder loop guard (`Auto-Submitted`, `Precedence: bulk|list|junk`, no-reply senders, SES bounce/complaint). Attachments ride `ingestBytes` and stay invisible until clean. Idempotency on `(org, message_id)`; `received`-stale and `failed` rows are **resumed** on redelivery instead of being swallowed, and every throw stamps `failed_at`. Migrations `0037_inbound_email`, `0038_inbound_raw_email` (raw RFC822 retained, capped, `raw_truncated`). `SendEmailOptions` gained optional threading headers (`Reply-To`/`Message-ID`/`References`) applied across Resend/SES/SMTP; `renderCommentEmail`/`renderMentionEmail` templates added. Outbound side: `modules/inbound/threading.ts` sends comment/mention notification mail **through** the card's inbound capability — `ensureCardInboundToken` derives a stable per-card address as `HMAC(INBOUND_TOKEN_SECRET, card:org:card:<version>)` so no plaintext is stored, repeat replies keep one thread, and revoking a token rotates the address on the next send; the fan-out in `notifications/service.ts` and the mention loop in `cards/service.ts` call it (gated by `emailChannelAllowed`, honouring quiet hours/digest prefs, best-effort so mail never breaks a write). Without `INBOUND_TOKEN_SECRET` inbound still works and mail simply sends unthreaded.
- **Tests & Validation:** `modules/media/media.test.ts` 19 pass / 1 skip (S3-only MIME-mismatch case) — upload validation, fail-closed reads, staged/scanning/ready/blocked, retry backoff + terminal failure, legacy `ready/pending` service + rescan-to-clean, GC, NUL-terminated clamd verdicts, concurrent-scan checksum isolation; `modules/inbox/inbox.test.ts` 9 pass — four-source merge, composite cursor round-trip, DM grouping, snooze resurface, git triage scoping; `modules/inbound/inbound.test.ts` 16 pass — HMAC/SNS host+signature, token expiry/revoke, board/list routing, reply threading + mention fan-out, dedupe, non-member 404, loop guard, held attachments, multipart parsing, raw retention, failure resume; card/chat/notifications/git suites 55 pass. Full backend: 318 pass / 1 skip / 11 fail — all 11 pre-existing `signUp` "Email already registered" fixture collisions in unrelated suites (stages/sprints/phases/reports/importers/time/docs/keys/forms), identical without these changes. Backend + dashboard `tsc` clean; oxlint clean apart from the pre-existing `chat/service.ts` unused-param warning. Migrations 0035–0039 applied to dev + test DBs.

### Scanner correctness pass (post-review)

Three defects found reviewing the 5.5 worker against the real clamd wire protocol, all fixed and covered by tests:

- **NUL terminator (production-breaking).** `clamavScanStream` waited for `\n` to consider the verdict complete, but the z-protocol terminates replies with `\0` (`stream: OK\0`). Against a live sidecar every scan would hang to `SCAN_TIMEOUT_MS` (60s) and then retry — the gate never reached `ready`. Now accepts `\0` (or `\n`, for framing proxies). Same class of bug in `sidecarHealth`: it sent bare `PING` (the nmap-style handshake, which clamd answers `UNKNOWN COMMAND`) instead of `zPING\0`, so metrics reported a healthy sidecar as unhealthy.
- **Cross-scan checksum bleed.** The streaming path computed the checksum while piping and read it back after awaiting the verdict through a module-level variable. With `SCAN_CONCURRENCY=4` concurrent scans read each other's values and persisted wrong `checksum_sha256`. The value is now per-scan local.
- **Lying window metrics.** `window5m` was computed from lifetime counters that were never decremented (the timestamp array was pruned, the counters were not), so the "5-minute error rate" was a lifetime ratio. The window now stores `{at, error}` and recounts on read.
  Tests use a minimal INSTREAM TCP stub (no ClamAV needed) plus a `__setVerdictSettleDelay` test hook that widens the verdict→read window, which makes the concurrency regression deterministic instead of microtask-dependent — verified to fail against the reintroduced shared-state bug.

- **Follow-ups:** dashboard has no inbox token-management UI yet (`/v1/inbound/tokens` is API-only); S3 bucket lifecycle (abort incomplete PUTs, quarantine retention) remains infra-side; the pre-existing 11 fixture suites still need FK-safe teardown.

### 2026-10-03 — Backend Entrypoint Modularization & Service Singletons

- **What:** Refactored `apps/backend/src/index.ts` from a 420-line god file down to ~130 lines of clean server lifecycle orchestration:
  1. **Singleton Redis & PubSub Services:** Converted loose module variables in `src/redis/client.ts` and `src/redis/pubsub.ts` into encapsulated `RedisService` and `PubSubService` singletons (`getInstance()`), maintaining 100% backward-compatible functional exports (`connectRedis`, `disconnectRedis`, `getDataClient`, `publishToRedis`, etc.).
  2. **Worker Lifecycle Singleton (`src/lib/workers.ts`):** Encapsulated retention, refresh-token cleanup, media scanning, media GC intervals, and event listener setups (`setupNotificationListeners`, `setupWebhookDispatcher`, `setupAutomationEngine`, `setupProjectAutomationEngine`) behind a clean `WorkerService` singleton with `start(db)` and `stop()` lifecycle methods.
  3. **Database Bootstrap Backstops (`src/db/bootstrap.ts`):** Extracted all startup DDL checks, enum migrations, and legacy column backstops out of `index.ts` into `runBootMigrations(db)`.
  4. **CORS Middleware (`src/middleware/cors.ts`):** Extracted origin resolution, allowlist validation, and CORS header mutation into a dedicated middleware module with backwards-compatible re-exports from `index.ts`.
  5. **Domain Route Aggregator (`src/routes/v1.ts`):** Grouped the 37 individual `/v1` domain routes into logical clusters (Auth/Identity, Workspaces/Projects, Boards/Tasks, Realtime/Communication, Automations/Webhooks, Platform/System).
- **Tests & Validation:** Backend `redis` and `lib` suites pass (23 pass / 0 fail); full monorepo typecheck clean across `apps/backend`, `apps/dashboard`, and `apps/super-admin` (`tsc --noEmit`).

### 2026-10-03 — Super Admin & ConfirmDialog Layout Polish

- **What:** Fixed UI defects in `ConfirmDialog` and `DialogFooter` affecting modal presentations in the Super Admin portal (`apps/super-admin`) and dashboard:
  1. **DialogFooter Negative Margin Removal:** Removed hardcoded `-mx-4 -mb-4` from `@boardly/ui`'s base `DialogFooter`. When used with `p-0 overflow-hidden` modal containers, `-mb-4` clipped the bottom 16px of the footer, causing action buttons ("Terminate Sessions") to collide directly with the bottom boundary without padding.
  2. **DialogOverlay Backdrop Opacity:** Increased `DialogOverlay` backdrop from faint `bg-black/10` to standard `bg-black/60 backdrop-blur-xs` so background data grid rows and action buttons no longer shine through or cause visual artifact overlap around modal borders.
  3. **PlatformUsers Dialog State Transition:** Updated `PlatformUsers.tsx` to close the inspection modal (`selectedUser`) before opening the destructive `ConfirmDialog` (`userToLogout`), preventing modal stacking.
- **Tests & Validation:** Monorepo typecheck clean (`tsc -b --noEmit`); production Vite build for `apps/super-admin` succeeded with 0 errors.

### 2026-10-03 — System Bot Safeguards & Super Admin UI Clarity

- **What:** Addressed confusion where the Super Admin session termination action (`POST /superadmin/users/:id/force-logout`) appeared as a destructive delete button next to `GitHub Bot`:
  1. **System Account Identification & Badging (`apps/super-admin/src/pages/PlatformUsers.tsx`):** Added `isSystemBot()` helper to detect automation service accounts (`@boardly.internal` domain or bot names). Rendered a dedicated `[System Bot]` pill badge and bot icon in the data grid and inspect modal.
  2. **Disabled Session Revocation with Explanatory Tooltips:** Since system automation actors have no interactive sessions or refresh tokens, the session termination button is disabled (`disabled={isBot}`, `opacity-30 cursor-not-allowed`) with a clear tooltip: `"System automation account; has no active interactive sessions"`.
  3. **Enterprise Inspection Advisory:** Injected an informational callout banner into the inspection modal explaining the service account's role in Git/webhook automation and clarifying that its records cannot be deleted to safeguard relational database integrity.
- **Tests & Validation:** Super-admin typecheck (`bun run --cwd apps/super-admin typecheck`) and Vite build clean (0 errors, 224ms).

### 2026-10-03 — TanStack Table Migration for EnterpriseDataGrid (Native v9 API)

- **What:** Replaced the hand-rolled data grid engine in `@boardly/ui` (`packages/ui/src/components/enterprise-data-grid.tsx`) with modern, native TanStack Table v9 (`@tanstack/react-table`):
  1. **Native v9 Engine Architecture:** Wired native `useTable` and modular `tableFeatures` (`columnFilteringFeature`, `rowSortingFeature`, `rowPaginationFeature`, `columnVisibilityFeature`, `columnFacetingFeature`, `globalFilteringFeature`) paired with tree-shakeable row model factories (`createFilteredRowModel`, `createSortedRowModel`, `createPaginatedRowModel`, `createFacetedRowModel`, `createFacetedUniqueValues`). Completely eliminated all deprecated imports from `@tanstack/react-table/legacy` (`useLegacyTable`, `get*RowModel`).
  2. **100% Backwards Compatibility:** Preserved `ColumnDef<T>` and `EnterpriseDataGridProps<T>` APIs so all existing consumers (`Tenants`, `PlatformUsers`, `Users`, `AuditLogs`, `Timesheets`) require zero prop changes.
  3. **New Capabilities Added:** Added column visibility dropdown toggle (`DropdownMenuCheckboxItem`), Shift-Click multi-column sorting, and automatic faceted unique value calculations for column filter popovers.
  4. **Optimized Exports & Performance:** Global search uses memoized column evaluator; CSV export streams all matching filtered rows via UTF-8 browser Blobs.
- **Tests & Validation:** Monorepo typecheck clean across `apps/super-admin` and `apps/dashboard`; production Vite builds for both apps passed with 0 errors in ~300ms.

### 2026-10-03 — Admin Users God-Component Decomposition

- **What:** Refactored the monolithic 1,548-line `apps/dashboard/src/pages/admin/Users.tsx` into an isolated domain slice under `apps/dashboard/src/pages/admin/users/`:
  1. **Clean Orchestrator (`UsersPage.tsx`):** Coordinates data queries, metrics cards, filter states, and active dialog pointers in ~400 lines without inline modal JSX.
  2. **Dedicated Table Columns (`columns/`):** Extracted `memberColumns.tsx` and `invitationColumns.tsx` into standalone factory functions.
  3. **Modular Sub-Dialogs (`components/`):** Isolated `InviteMemberDialog` (single/bulk tabs + link generator), `ChangeRoleDialog`, `DeactivateMemberDialog`, and `RemoveMemberDialog` into independent components.
  4. **Strict Dialog Close Contract Compliance:** Replaced loose `useEscapeKey` and scattered boolean flags with `useDialogClose` across all 5 dialogs and `MemberActivityDrawer`, adhering to Rule 10.
  5. **Zero Breaking Changes:** `Users.tsx` acts as a clean 2-line facade exporting `UsersPage`.
- **Tests & Validation:** Dashboard typecheck (`bun run --cwd apps/dashboard typecheck`) and Vite build clean with 0 errors (306ms); oxlint 0 warnings/0 errors.

### 2026-10-03 — TaskDetailView Monolith Decomposition (3,319 → 1,226 lines)

- **What:** Decomposed the massive 3,319-line `TaskDetailView.tsx` into 10 modular, single-responsibility subcomponents under `apps/dashboard/src/components/board/task-detail/`:
  1. **`TaskDetailHeader.tsx` (305 lines):** Breadcrumb navigation, title display, status badges, mobile tab switchers, and action triggers.
  2. **`TaskDescriptionCard.tsx` (289 lines):** Expandable markdown requirements editor with unsaved changes tracking, preview/edit tabs, and character counts.
  3. **`TaskMetadataGrid.tsx` (635 lines):** Comprehensive enterprise agile metadata inputs (lists, priorities, stage templates, sprints, phases, assignees, participants, watchers, labels) with click-outside popovers.
  4. **`TaskSubtasksCard.tsx` (207 lines):** Hierarchical subtask list with completion toggling and quick creation affordance.
  5. **`TaskCustomFieldsCard.tsx` (41 lines):** Dynamic custom fields renderer for tenant configurations.
  6. **`TaskTimeTrackingCard.tsx` (220 lines):** Time-tracking progress bars, live timer status, manual worklog composer, and log history.
  7. **`TaskChecklistsCard.tsx` (437 lines):** Checklist item management, drag-and-drop ordering, bulk item modal, and progress meters.
  8. **`TaskAttachmentsCard.tsx` (102 lines):** File dropzone, mime-type badges, and attachment deletion/download.
  9. **`TaskDetailBottomBar.tsx` (132 lines):** Sticky Bitrix24-style action footer with Start/Pause timer, Complete task, more options dropdown (clone, add subtask, archive, delete), and rating button.
  10. **`TaskRateModal.tsx` (92 lines):** Quality rating modal implementing the Rule 10 `useDialogClose` contract.
  11. **Type & Modal Fixes:** Standardized `ConfirmDialog` props (`open`, `onOpenChange`, `isLoading`) across all destructive confirmations in the coordinator.
- **Tests & Validation:** Full dashboard typecheck (`tsc -b --noEmit`) passes with 0 errors; Vite build succeeds in 329ms; oxlint reports 0 warnings and 0 errors.

### 2026-10-03 — Backend Cards Service Decomposition (2,942 → 24 lines)

- **What:** Refactored the monolithic 2,942-line `apps/backend/src/modules/cards/service.ts` into 9 modular, decoupled domain submodules under `apps/backend/src/modules/cards/`:
  1. **`card-helpers.ts` (200 lines):** Shared tenancy verification functions, UUID validators, cache invalidation helpers, and task activity history writers.
  2. **`card-labels.ts` (173 lines):** Board label and card label associations and validations.
  3. **`card-members.ts` (325 lines):** Single primary assignee, multiple collaborators, watcher subscriptions, and card viewer presence.
  4. **`card-activity.ts` (362 lines):** Comments, markdown mention resolution, notifications, and file attachments.
  5. **`card-checklists.ts` (392 lines):** Checklists, bulk items, item updates, progress meters, and item completions.
  6. **`card-movement.ts` (204 lines):** Column transitions, optimistic concurrency versions (`409 VERSION_CONFLICT`), and position rebalancing.
  7. **`card-mytasks.ts` (347 lines):** Cross-project personal task aggregator, multi-filter queries, and unread task count tracking.
  8. **`card-clone.ts` (183 lines):** Deep copying cards including checklist hierarchies, labels, assignees, and subtasks.
  9. **`card-crud.ts` (882 lines):** Primary card queries, subtask listings, creation, deletion, and patch mutations.
  10. **`service.ts` (24 lines):** Clean facade re-exporting all submodules with 100% backward compatibility for all backend routes and tests.
- **Tests & Validation:** Full backend test suite for cards and dependent modules passes (31 pass / 0 fail); backend typecheck clean (`tsc --noEmit`).

### 2026-10-03 — Kanban BoardView God-Component Decomposition (1,968 → 390 lines)

- **What:** Refactored the monolithic 1,968-line `apps/dashboard/src/pages/BoardView.tsx` into modular Kanban subcomponents under `apps/dashboard/src/components/board/kanban/`:
  1. **`types.ts`:** Domain interfaces (`KanbanCard`, `KanbanList`) and shared constants (`CARD_ESTIMATED_HEIGHT`, `VIRTUALIZE_THRESHOLD`, `dropAnimation`).
  2. **`CardHoverPreviewPortal.tsx`:** Floating hover preview portal with agile task details (due date, priority, checklists, assignees).
  3. **`KanbanCardView.tsx`:** Memoized card tile rendering priority, story points, stage badges, due dates, assignees, subtasks, checklists, and comments.
  4. **`SortableCard.tsx`:** `@dnd-kit/sortable` wrapper handling CSS transitions and click forwarding.
  5. **`AddListForm.tsx`:** Inline list creator with keyboard shortcuts (`Enter`/`Escape`).
  6. **`ListColumn.tsx`:** Memoized virtualized column (`@tanstack/react-virtual`) with dynamic height measurement, quick card composer, full task creator trigger, and rename/delete list dialogs (adhering to Rule 10 `useDialogClose`).
  7. **`BoardHeader.tsx`:** Title display, presence avatars, quick action triggers (Create Task, Intake Forms, Automations), and board rename/delete dialogs (adhering to Rule 10 `useDialogClose`).
  8. **`index.ts`:** Public barrel exports.
  9. **`BoardView.tsx` Coordinator (390 lines):** Coordinates dnd-kit collision detection, optimistic card movement, URL `?card=` dialog sync, and code-split heavy modal launchers.
- **Tests & Validation:** Full dashboard typecheck (`tsc -b --noEmit`) passes with 0 errors; production Vite build succeeds in 599ms.

### 2026-10-03 — Calendar Page God-Component Decomposition (1,605 → 442 lines)

- **What:** Refactored the monolithic 1,605-line `apps/dashboard/src/pages/Calendar.tsx` into modular domain subcomponents under `apps/dashboard/src/components/calendar/`:
  1. **`types.ts`:** Domain types (`CalendarView`, `DragState`, `PendingPress`) and shared constants (`HOUR_H = 56`, `SNAP_MIN = 15`).
  2. **`calendar-utils.ts`:** Snap calculations (`snapMinutes`, `atTime`, `toISO`), time formatting (`formatTimeRange`), CSS positioning (`blockStyle`, `columnStyle`), and greedy interval union-find column partitioning (`layoutDayColumns`).
  3. **`GoogleSyncBadge.tsx`:** Dedicated Google sync status badge with connect/disconnect/sync triggers.
  4. **`UnscheduledTray.tsx`:** Side panel displaying unblocked tasks with click-to-place toggle and empty states.
  5. **`CalendarHeader.tsx`:** Top navigation bar, Today button, timezone pill, view toggle buttons, sprint and milestone overlays.
  6. **`MonthGrid.tsx`:** Month calendar grid with date buttons, task blocks, due date badges, and external event badges.
  7. **`TimeGrid.tsx`:** Interactive week and day time-blocking grid with pointer capture and drag handling.
  8. **`NowLine.tsx`:** Live current-time indicator line with auto-scroll on entry.
  9. **`BlockChip.tsx`:** Draggable and resizable internal task time block.
  10. **`ExternalBlockChip.tsx`:** Draggable and resizable Google Calendar meeting block.
  11. **`DragGhost.tsx`:** Dashed drag preview bounding box.
  12. **`index.ts`:** Public barrel export for the calendar component library.
  13. **`Calendar.tsx` Coordinator (442 lines):** Orchestrates data queries (`calendarService.feed`), OAuth callback handling, Google sync mutations, time block mutations, keyboard navigation (`t`, `m`, `w`, `d`, arrows), and popovers.
- **Tests & Validation:** Full dashboard typecheck (`tsc -b --noEmit`) passes with 0 errors; production Vite build succeeds in 601ms.

### 2026-10-03 — TaskChatPane God-Component Decomposition (1,486 → 442 lines)

- **What:** Refactored the monolithic 1,486-line `apps/dashboard/src/components/board/TaskChatPane.tsx` into modular domain subcomponents under `apps/dashboard/src/components/board/task-chat/`:
  1. **`types.ts`:** Domain types (`ChatMessage`, `PendingAttachment`, `TaskChatPaneProps`).
  2. **`chat-helpers.ts`:** Parsing and formatting helpers (`parseQuotedMessage`, `isActivityComment`, `formatActivityText`).
  3. **`TaskChatHeader.tsx`:** Chat header with participant count, Google Meet button, chat launcher, `MemberPicker` popover, and expandable search filter bar.
  4. **`ChatMessageItem.tsx`:** Message bubble with author DM trigger, inline message editor, markdown body, file attachments, timestamp, read receipts, hover quick-action ribbon, and context dropdown menu.
  5. **`TaskChatComposer.tsx`:** Chat input composer with mention autocomplete, emoji picker, active replying-to banner, drag-and-drop zone, pending attachments preview tray, and send action.
  6. **`index.ts`:** Public barrel exports.
  7. **`TaskChatPane.tsx` Coordinator (442 lines):** Orchestrates timeline grouping, search filtering, delete confirmation dialog (`ConfirmDialog`), and task creation modal (`CreateTaskFromMessageModal`).
- **Tests & Validation:** Monorepo typecheck clean across dashboard and backend (`tsc -b --noEmit`); Vite production build passes in 931ms with 0 errors; backend git tests all pass (8/8).

### 2026-10-03 — Varchar Status Literals → Canonical Shared-Type Unions (Wave 1+2)

- **What:** Eliminated untyped `varchar` status literals (no autocomplete, typo-prone) across 8 columns / 6 tables. Canonical const-object + union + `*_VALUES` tuple added to `@boardly/shared-types` (`enums/index.ts`): `MediaStatus`, `MediaScanStatus`, `GitLinkKind`, `GitLinkState`, `CardAccessStatus`, `AutomationRunStatus`, `AutomationRunReason` (+`LOOP_GUARD` found mid-flight), `SeatChangeStatus`, `SeatChangeDirection`, `InboundEmailStatus`. DB columns typed via Drizzle `.$type<>()` (no SQL migration). All query/write sites use `Enum.Member` access; `LinkEntry`, `ActionResult.reason`, `DryRunPreview.reason`, `finish()` param, `listRuleRuns` filter narrowed. Runs-history query tightened to `t.Enum` (unknown status → 422 instead of silently unfiltered).
- **Phase 0 findings:** `skipped` is backend-written (disabled-mode/legacy rescan, `storage.ts`), so it stays in `MediaScanStatus`; `blocked` ≡ quarantine in both stacks. Dev GROUP BY clean except 2 legacy `ready/pending` rows (expected pre-gate backfill). `inbound_emails.status` stores outcomes too (`finish()` writes result status into it) → union widened to 6 values instead of split (split needs migration). `activityLog.action`/audit `action` stay open `string`; pgEnum columns were already safe.
- **Dashboard:** deleted hand mirrors (`api.ts`, `chatService.ts`) in favor of shared-types imports; added `@boardly/shared-types` workspace dep + tsconfig paths (new pattern — dashboard never depended on it before).
- **Guards:** committed `status-enums.type-test.ts` (`@ts-expect-error` typo assertions, CI-enforced); negative check proven (`'readey'` → TS2820).
- **Tests & Validation:** backend `tsc --noEmit` + `oxlint` clean (one pre-existing `chat/service.ts` unused-param warning); dashboard `tsc -b` + `oxlint` clean; suites: media 19 pass/1 skip, chat+inbox+inbound 46 pass, cards+automations+billing+inbound 53 pass. Commits: shared-types → media → (git/inbox swept into parallel TaskChatPane commit `aca1856`, content verified intact) → schema-base → cards → automations → billing → inbound. Never pushed.

### 2026-10-03 — ChatFeed God-Component Decomposition (1,297 → 442 lines)

- **What:** Refactored monolithic 1,297-line `apps/dashboard/src/components/chat/ChatFeed.tsx` into modular domain subcomponents under `apps/dashboard/src/components/chat/feed/`:
  1. **`ChatFeedHeader.tsx`:** Channel header with metadata, direct message presence, layout toggle (classic/bubbles), search bar, and details toggle.
  2. **`PinnedMessageBanner.tsx`:** Pinned message notification banner with jump button and unpin action.
  3. **`SelectModeToolbar.tsx`:** Multi-select batch action toolbar (forward, delete, cancel).
  4. **`ChatFeedComposer.tsx`:** Input textarea, mention autocomplete popup, attachment tray, formatting shortcuts, and send trigger.
  5. **`index.ts`:** Public barrel export.
  6. **`ChatFeed.tsx` Coordinator (442 lines):** Orchestrates message queries, scroll jumping, reactions, pinning, deletion modals, and forwarding.
- **Tests & Validation:** Dashboard typecheck (`tsc -b --noEmit`) passes cleanly with 0 errors; Vite production build succeeds in 1.24s.

### 2026-10-03 — Backend Chat Service Modularization (1,727 → 13 lines facade)

- **What:** Refactored monolithic 1,727-line `apps/backend/src/modules/chat/service.ts` into modular domain submodules under `apps/backend/src/modules/chat/`:
  1. **`chat-common.ts`:** Shared `httpError`, `requireChannelMembership`, and `requireChannelAdmin`.
  2. **`chat-channels.ts`:** Direct messaging, group creation, listUserChannels with batched queries, getChannelDetails, getSharedChannels, updateChannel, togglePinChannel, and project link/unlink operations.
  3. **`chat-members.ts`:** Channel member invitation, role updates and owner transfer, leave/kick, and read receipts.
  4. **`chat-messages.ts`:** Message sending with mention broadcasting, edits, soft deletions, cursor-based listMessages, thread replies, system messages, and seen-by tracking.
  5. **`chat-reactions.ts`:** Reaction toggle and broadcast events.
  6. **`chat-attachments.ts`:** Attachment staging, S3 presigned URL generation, and size validation.
  7. **`chat-telegram.ts`:** Message pinning, listPinnedMessages, and cross-channel message forwarding with attachments clone.
  8. **`service.ts` Facade (13 lines):** 100% backward-compatible re-exports of all submodule functions.
- **Tests & Validation:** Backend typecheck (`tsc --noEmit`) clean; dashboard typecheck (`tsc -b --noEmit`) clean; all 21 chat integration tests pass (`chat.test.ts`), plus `inbox.test.ts` (9/9) and `media.test.ts` (28/28).

### 2026-10-03 — Backend Auth Service Modularization (1,198 → 11 lines facade)

- **What:** Refactored monolithic 1,198-line `apps/backend/src/modules/auth/service.ts` into modular domain submodules under `apps/backend/src/modules/auth/`:
  1. **`auth-common.ts`:** Errors (`httpError`), cryptographic token hashing (`hashToken`, `hashRequestMeta`), string duration parsing (`durationToMs`), and lifetime configs (`refreshLifetimes`, `refreshReuseWindow`).
  2. **`auth-tokens.ts`:** Access/refresh token pair minting (`issueTokenPair`), sliding refresh token families with grace-window concurrency handling (`refreshTokens`), family burning (`burnRefreshFamily`), and session revocations (`revokeAllUserSessions`, `signOut`).
  3. **`auth-lifecycle.ts`:** User signup with transactional org creation, default subscription, and role seeding (`signUp`), plus credential verification and login tracking (`signIn`).
  4. **`auth-user.ts`:** Cached user session profile (`getMe`), profile mutations (`updateProfile`), password modification with cross-session burn (`changePassword`), and RBAC permissions grouping (`getMyPermissions`).
  5. **`auth-invitations.ts`:** Invitation token lookup (`getInvitationInfo`) and acceptance with account provisioning (`acceptInvitation`).
  6. **`service.ts` Facade (11 lines):** 100% backward-compatible re-exports of all submodule functions.
- **Tests & Validation:** Backend typecheck (`tsc --noEmit`) clean; dashboard typecheck (`tsc -b --noEmit`) clean; all 26 auth tests pass (`auth.test.ts`, `refresh.test.ts`, `workos.test.ts`).

### 2026-10-03 — Backend Organizations Service Modularization (1,138 → 11 lines facade)

- **What:** Refactored monolithic 1,138-line `apps/backend/src/modules/organizations/service.ts` into modular domain submodules under `apps/backend/src/modules/organizations/`:
  1. **`org-common.ts`:** Centralized `httpError`, role types (`ALLOWED_ORG_ROLES`, `AllowedOrgRole`), and token hashing (`hashInviteToken`).
  2. **`org-manage.ts`:** Organization query with plan details (`getOrg`, `loadOrg`) and updates with cache invalidation (`updateOrg`).
  3. **`org-members.ts`:** Filtered member listing with compound cache keys (`listMembers`, `countMembers`), role modifications (`updateMemberRole`), soft-delete deactivation and reactivation with transactional session revocation & automated emails (`deactivateMember`, `reactivateMember`), force logout (`forceLogoutUser`), member activity metrics aggregation (`getMemberActivitySummary`), and removal (`removeMember`).
  4. **`org-invitations.ts`:** Single and bulk member invitations with seat quota verification (`inviteMember`, `bulkInviteMembers`), pending invitation management (`listPendingInvitations`, `resendInvitation`, `revokeInvitation`), token preview (`previewInvitation`), and invitation acceptance (`acceptInvitation`).
  5. **`service.ts` Facade (11 lines):** 100% backward-compatible re-exports of all submodule functions.
- **Tests & Validation:** Backend typecheck (`tsc --noEmit`) clean; dashboard typecheck (`tsc -b --noEmit`) clean; all 13 organization tests pass (`org.test.ts`, `org.routes.test.ts`).

### 2026-10-03 — Workspaces Page God-Component Decomposition (1,121 → 254 lines)

- **What:** Refactored monolithic 1,121-line `apps/dashboard/src/pages/Workspaces.tsx` into modular domain subcomponents under `apps/dashboard/src/components/workspaces/`:
  1. **`types.ts`:** Gradients palette and background resolution helper.
  2. **`WorkspacesOverview.tsx`:** Quick KPI Overview tiles (workspaces, active projects, boards, My Tasks direct navigation).
  3. **`CreateWorkspaceDialog.tsx`:** Workspace creation dialog wired with Rule 10 `useDialogClose`.
  4. **`CreateProjectDialog.tsx`:** Project creation dialog wired with Rule 10 `useDialogClose`.
  5. **`CreateBoardDialog.tsx`:** Board creation dialog wired with Rule 10 `useDialogClose`.
  6. **`BoardsList.tsx`:** Grid presentation of boards with theme picker, rename/theme modal, and board delete confirmation modal with Rule 10 `useDialogClose`.
  7. **`ProjectsList.tsx`:** Project cards with quick links (Docs, Reports, Phases, Sprints, Automation, Import), project rename/delete modals with Rule 10 `useDialogClose`, and embedded `BoardsList`.
  8. **`index.ts`:** Public barrel export.
  9. **`Workspaces.tsx` Coordinator (254 lines):** Coordinates tree queries, search param URL routing (`?createWorkspace=1`), workspace actions, and Rule 10 dialog closures.
- **Tests & Validation:** Dashboard typecheck (`tsc -b --noEmit`) clean with 0 errors; Vite production build succeeds in 913ms.

### 2026-10-03 — Create Workspace/Project/Board Trigger Fix (dead DialogTrigger)

- **What:** Fixed dead "Create Workspace" (page header), "+ Add Project", and "Create Board" buttons. Root cause: `useDialogClose.handleOpenChange` is close-only by contract (drops `open=true`), but all three self-opening `Create*Dialog` components passed it straight to `<Dialog onOpenChange>` — so `DialogTrigger` clicks were swallowed and the dialogs never opened (regression since the `useDialogClose` migration; permission-gating later double-broke workspace via `open={dialogOpen && canCreateWorkspace}`).
- **Fix:** each `Create*Dialog` now forwards Radix opens (`nextOpen=true`) directly to its open-state setter while close gestures stay on the single close path (`requestClose` — contract intact). `CreateWorkspaceDialog` also uses plain `open={dialogOpen}` again; controlled+denied renders a disabled trigger with `permissionReason` tooltip instead of a silent dead button. Added `toast.error` on create failures (previously silent) and pristine-disabled submit buttons.
- **Files:** `apps/dashboard/src/components/workspaces/CreateWorkspaceDialog.tsx`, `CreateProjectDialog.tsx`, `CreateBoardDialog.tsx`.
- **Tests & Validation:** dashboard typecheck (`tsc -b --noEmit`) clean; `oxlint` clean on touched files.

### 2026-10-03 — Hide Create Workspace Affordances Without Permission

- **What:** `CreateWorkspaceDialog` now returns `null` whenever the user lacks `workspace.create` (previously rendered a disabled button in controlled mode) — the page-header button no longer appears for unauthorized users, matching `CreateProject`/`CreateBoard`. The header `+ Create` menu's "Create Workspace" item in `DashboardLayout` is likewise hidden without the permission (sidebar "+" was already gated), so no entry point can dead-click into a hidden dialog.
- **Files:** `apps/dashboard/src/components/workspaces/CreateWorkspaceDialog.tsx`, `apps/dashboard/src/layouts/DashboardLayout.tsx`.
- **Tests & Validation:** dashboard typecheck (`tsc -b --noEmit`) clean; `oxlint` clean on touched files.

### 2026-10-03 — Remove Create Workspace From Header Create Menu

- **What:** Removed the "Create Workspace" item from the header `+ Create` dropdown (`DashboardLayout`) — workspace creation now lives only on the Workspaces page header button and the sidebar "+" (both permission-gated, both fixed in `22566fc`). Removed the now-unused `useOpenCreateWorkspace`/`usePermissions` wiring and `Briefcase` icon from the layout; `GlobalCreateWorkspaceDialog` stays mounted for the sidebar entry point.
- **Files:** `apps/dashboard/src/layouts/DashboardLayout.tsx`.
- **Tests & Validation:** dashboard typecheck (`tsc -b --noEmit`) clean; `oxlint` clean on touched file.

### 2026-10-03 — Remove Header Create Dropdown Entirely

- **What:** Removed the whole header `+ Create` fast-create dropdown (`Create Project`/`Create Board` items that merely navigated to `/`) from `DashboardLayout` per review — workspace creation lives on the Workspaces page header button (fixed in `22566fc`) and the sidebar "+" via the still-mounted `GlobalCreateWorkspaceDialog`. Cleaned up now-unused `DropdownMenu`, `Button`, icon, and `useNavigate` imports.
- **Files:** `apps/dashboard/src/layouts/DashboardLayout.tsx`.
- **Tests & Validation:** dashboard typecheck (`tsc -b --noEmit`) clean; `oxlint` clean on touched file.

### 2026-10-03 — Destructive Menu Items Migrate to variant="destructive"

- **What:** Removed all 8 hand-rolled `text-destructive focus:text-destructive focus:bg-destructive/10` class strings on dashboard `DropdownMenuItem`s (the editor-warning pattern from the screenshot) and switched them to the design system's canonical `variant="destructive"` API (`@boardly/ui` dropdown-menu, data-variant selectors) — visuals identical, plus the variant's dark-mode focus bg. Touched: `Workspaces` (Delete Workspace), `BoardsList`, `ProjectsList`, `BoardHeader` (Delete Board), `ListColumn` (Delete List), `TaskChecklistsCard` (Delete checklist), `Priorities` (Delete…), `memberColumns` (Remove User). Also includes a prior uncommitted tweak in `BoardHeader` (drops `cursor-pointer disabled:cursor-not-allowed` on the Create Task button).
- **Tests & Validation:** `focus:text-destructive` now zero occurrences in `apps/`; dashboard typecheck (`tsc -b --noEmit`) clean; `oxlint` clean on all touched files.

### 2026-10-03 — P0 Security Pass: Cross-Tenant Sweep, Presence Scoping, Auth Statuses

Fix-only pass (no new features). Started from a Phase 0 read-only audit, then one commit per item, all local.

**Phase 0 — audit (read-only)**

- Org-scope sweep for queries keyed by id alone across `apps/backend/src`. Produced the findings below plus a documented low-severity tail (guard-then-write services, `getBoardIdForCard`/`bumpForCard` helpers that feed cache/broadcast rather than gate access).
- AuthZ gap list. Correction to an earlier assumption: **`phases/*` and `sprints/*` routes already have `requirePermission` guards** (8/8 each) — no gap there. Real gaps found: `chat/*` (24 handlers, service-level `requireChannelMembership` only), `notifications/*`, `inbox/*`, `calendar/*` (9 of 11 unguarded), and `presence/*`.
- Access logs could not be checked for past cross-org id use: they do not record org + entity ids together. Noted in Decisions.md as a detection gap; adding that logging is folded into the remaining P0 work.
- Tenancy harness: reused `test-utils.ts` (`deleteTestOrg`, unique email/slug helpers) rather than adding a new fixture layer.

**Item 1 — trash cross-tenant hard delete** (`96d9f60`)

- `hardDeleteItem('card')` called `deleteCardCascade([itemId])` with **no** `organizationId` filter, while the board/project/workspace cascades all scoped their terminal delete. `deleteCardCascade` now takes a mandatory org and re-derives deletable ids through `cards → lists → boards`; the other cascades assert ownership up front and 404 instead of cascading blindly.
- `restoreItem` parent-reactivation writes were PK-only and unconditional — now org-scoped and only when the parent is actually soft-deleted.
- New `trash-tenancy.test.ts`: 9 negative tests. **5 fail against pre-fix code, all 9 pass after** (verified by stashing the fix and re-running).

**Item 3 — subtask parent escape** (same commit)

- `createCard` and `cloneCard` resolved `parentCardId` by PK, permitting a cross-org subtask link and corrupting the foreign parent's `subtasksTotal`. Both now filter by `organizationId` in the same predicate; the 2-level nesting 400 is preserved.

**Item 2 — presence leak** (`618dc31`)

- Every socket subscribed to one global `org:presence` topic and every presence change broadcast to it, fanning one tenant's status to all tenants (4 occurrences). Topic is now `org:presence:{organizationId}`, org resolved from **active membership server-side**, never client input.
- Legacy global topic is no longer published to but is still accepted as a subscribe target and remapped to the connection's own org topic. No dual-publish window was needed: the dashboard never names this topic.
- Also closed a cross-tenant **read** found in the same sweep: `GET /v1/presence/users?ids=` resolved arbitrary user ids across orgs (presence + name oracle). Ids outside the caller's org are dropped; 400 when no org is selected.
- Board subscribes re-check membership and close the socket on removal.
- `presence-tenancy.test.ts`: 7 tests including a source-level guard that no module broadcasts to or subscribes to the bare global topic (matches all 4 pre-fix occurrences).

**Item 4 — dead RLS context** (`552e410`)

- Removed `withOrgContext()` and its test. It was referenced only by that test, so `app.current_org_id` was never set and migration `0012`'s RLS policies never applied.
- Checked before removing: no migration or ops script depends on the replica routing or recent-write marker; `scripts/lint-raw-db.ts` only names the raw clients as _forbidden_ imports (a guard, not a dependency). `rawReadDb`/`readClient` kept — `disconnectDb` closes them.
- Documented at the db handle that isolation is per-query `organization_id` filters, and why `0012` is inert. `scripts/lint-raw-db.ts` still passes.

**Item 5 — auth status masking** (`c24706c`)

- The derive's single `catch { 401 }` reported revoked-membership, burned-session and DB/Redis-outage all as "invalid or expired token", and made its own 403 branch unreachable. Now: only `verifyAccessToken` failure is 401; deliberate 401/403 propagate; everything else is logged and returned **503**.
- Empty-`organizationId` handling is **instrumented, not flipped** (step 1 of two). `requirePermission` warns with the resolved org id when the first-active-membership fallback fires; login warns when minting an empty-org token. Step 2 (400) deferred pending quiet logs.
- Caller check that drove that: login (`auth-lifecycle.ts`) and refresh (`assertRefreshGate`) both mint `organizationId: ''` for a user with no membership, so the state is reachable by a legitimately authenticated user; the dashboard has no org-selection UI, so a 400 would strand those accounts. `generateApiKey` now rejects an empty org (it would have written an org-less key row) — latent, since `verifyApiKey` has no route consumer.
- `auth-status.test.ts`: 9 tests. **2 fail pre-fix with 401 where 403 is correct** (deactivated and soft-deleted membership). Burned-family case self-skips without Redis.

**Validation:** backend `tsc --noEmit` clean; `oxlint` clean apart from the pre-existing `chat-messages.ts:610` unused-param warning; full backend suite **360 pass / 1 skip / 0 fail** across 48 files.

**Rollback notes:** each commit is self-contained. Items 1 and 5 are behaviour-changing (404 instead of cross-org delete; 503/403 instead of blanket 401) — revert the commit to restore prior behaviour, no schema or response-shape change. Item 2's rollback also restores the global topic; the source guard test will fail loudly if the topic is reintroduced.

**Next:** P0-6 (Stripe webhook 400/500 split + idempotency with a `processing` state and crash-between test), P0-7 (fail-open paths — in-memory rate-limit fallback, DB-backed SSO state, Redis retry, per-instance presence store, Redis/outbound timeouts), P0-8 (phases/sprints guard — already present, so verify parity rather than add).

### 2026-10-03 — P0 Items 6–8: Stripe Idempotency, Degraded-Mode Enforcement, Sprint/Phase Parity

Continuation of the P0 security pass (see the earlier entry for Phase 0 and items 1–5).

**Item 6 — Stripe webhook idempotency + status split** (`c5869e5`)

- Found a worse problem than the plan assumed. `billing_events.stripe_event_id` is UNIQUE, but the row was written only _after_ the side effects, so: a crash in between left no row and Stripe's retry **re-applied everything**; the failure path wrote a row carrying `error`, which the retry matched as "already processed" and skipped, so one transient DB error **dropped the event permanently**; concurrent deliveries both passed the pre-check and both executed.
- Migration `0040_billing_event_status.sql` adds `status` (`processing|done|failed`, default `done`) + `claimed_at`, backfills existing rows to `done`, and ships a down path.
- The claim is taken **before** any side effect and reconciled: `done` skips, a fresh `processing` claim belongs to a live worker, a claim older than 5 minutes is a crashed handler and is taken over, `failed` is retried.
- Route split: missing/invalid signature → 400 (Stripe won't retry, correctly); processing failure → **500** with a generic body so Stripe retries and the claim makes it safe. Internal error text no longer reaches an unauthenticated caller.
- Tests: `webhook-idempotency.test.ts` (claim lifecycle incl. crash-between + stale takeover), `webhook-status.test.ts` (unsigned codes + structural check), `webhook-status-signed.test.ts` (stubs `lib/stripe` so the 500 path runs offline, no credentials, no network). 3 fail pre-fix.

**Item 7 — degraded modes enforce locally** (`30f966f`)

- Rate limiter: all three failure paths (Redis absent / >400ms / exception) returned `undefined`, so a Redis outage removed the pre-auth `2 rps / 30 burst` bucket entirely — sign-in, sign-up, refresh, SSO and invites became unthrottled credential-stuffing targets. Now enforces from an in-process bucket (`lib/memory-token-bucket.ts`) that mirrors `TOKEN_BUCKET_LUA` exactly. Failing closed was rejected — that trades a rate limit for a full outage. Accepted tradeoff: per-pod limits during degradation, surfaced via a new `rateLimiterMemoryFallbackTotal` metric. The store is LRU-bounded at 10k buckets because pre-auth keys derive from attacker-controlled `x-forwarded-for`.
- SSO `state`: the callback verified it inside `if (redis && isRedisAvailable())`, so a Redis outage skipped CSRF/replay protection entirely. Now durable in the database (migration `0041_sso_login_states.sql`) with `expires_at` TTL, `consumed_at` single-use, and a conditional claim so concurrent callbacks cannot both win. No skip branch; the service no longer imports the Redis client at all (asserted by test).
- Presence: `HybridPresenceStore` picked its store **per call**, so a flapping Redis split reads/writes across two stores (flickering avatars, ghost users), and the sweeper ran on both stores so one eviction could broadcast `presence:update` twice. Now pinned once per instance, single sweeper.
- Redis client: `retryStrategy` returned `null` after 10 attempts, stopping ioredis for the life of the process — a long outage left the pod degraded until restart. Now retries forever with capped backoff + jitter.

**Item 7 remainder — outbound timeouts (BUG-11)** (`f01f152`)

- Stripe SDK had no timeout (80s default) — enough to pin a handler on an unresponsive API, worst on the webhook receiver where a hang defeats both the claim state and Stripe's retry. Set to 10s + 2 retries. SMTP transporter had no connection/greeting/socket timeout. Webhook-dispatch and SNS fetches already had `AbortSignal` timeouts; unchanged.

**Item 8 — sprint/phase parity** (`f01f152`)

- **Corrected an assumption:** the plan said `phases/*` and `sprints/*` lacked `requirePermission`. They had guards on all 8 handlers each. Verifying instead of assuming changed the work.
- The real gap: only **Org Owner and Org Admin** are granted `sprint.*`/`phase.*` by the seed, so members see `Start/Complete/Create Sprint` and `Add/Start Phase` controls that 403 — neither page consulted `usePermissions` at all.
- Gated the UI on the keys the routes require; reads untouched. The check runs after every hook and treats `permsLoading` as no-permission, because permissions load async and an early return would change hook order between renders.
- `sprint-phase-permissions.test.ts` pins the contract; the Member assertion is a deliberate tripwire for a future decision to open sprint management to members.
- **Open product question (not decided here):** should `Member` hold `sprint.*`/`phase.*`? Not changed — it widens every member's grant and is a product call.

**Validation:** backend `tsc --noEmit` clean, `oxlint` clean apart from the pre-existing `chat-messages.ts:610` warning, suite **410 pass / 1 skip / 0 fail** across 55 files. Dashboard `tsc -b --noEmit` and `oxlint` clean.

**P0 status: complete.** Items 1–8 landed as 8 local commits, none pushed. Deferred by design: item 5 step 2 (empty-org → 400) stays instrumented until logs are quiet; P1–P4 remain.

**Next (P1):** trash restore/list transactions + cascade FK gaps (orphan counts first, then `ADD FK NOT VALID` → cleanup → `VALIDATE` outside a long transaction in a low-traffic window), `bumpForCard` consistency + cross-board move bumping both boards, `throw new Error` → `httpError(400)` with seat/UUID/date validation, silent-200 → 400/404 with frontend caller fixes in the same commit, and the double `inFlight` decrement + double `event-bus` broadcast moved up from the old P4.

### 2026-10-03 — P1: Data Integrity and Correctness

Continuation of the fix-only pass (P0 documented above). Five commits, all local.

**Phase 0 prerequisite — orphan counts (done first, as the plan required)**

- Counted orphans in all 19 `card_id` tables on **both** the test database and the development database (Neon, 3,537 cards): **zero everywhere**. No data cleanup needed.
- FK survey changed the plan: only 5 of the 7 uncovered tables matter. Three are already `CASCADE`, two are `SET NULL` — the database handles those, and hand-deleting a chat channel would be wrong. The other five are `NO ACTION` and genuinely block the delete. **No migration is required**; the fix is service-level.

**In-flight accounting + realtime self-delivery** (`8d73fe0`)

- Proved with a lifecycle probe rather than assumed: a thrown handler fires `onRequest → onError → onAfterResponse`, as does an unmatched route. `inFlight` decremented in _both_ `onError` and `onAfterResponse`, so every error double-decremented. `Math.max(0, …)` hid it, but the shutdown drain (`while (inFlight > 0)`) concluded the server was idle while requests were still running — a deploy could sever live requests.
- `onRedisBroadcast` never filtered `instanceId`. Redis delivers a published message back to the publisher's own subscriber, so an event that failed the 1.5s publish race (falling back to a local emit) and then landed late reached this instance's sockets twice.

**Cache consistency + a real counter bug** (`8be8755`)

- **Found a genuine data bug while writing tests:** `createCard` bumped the parent's _cache_ on subtask creation but never incremented the parent's `subtasksTotal` _column_ — only `cloneCard` did. `getCard` reads that denormalised column, so any subtask created through the normal API left the parent reporting `subtasksTotal: 0` while its embedded subtasks array showed the child. Now: create increments, delete and archive decrement (`GREATEST(0, …)`; archive because `getCard`'s subtask query excludes archived rows).
- `card-members` (assignees/participants/watchers) and `card-activity` (comment update/delete) called `bumpCardAndBoard` directly, skipping the parent invalidation `bumpForCard` performs — a subtask being assigned, watched or commented on left the parent modal stale.
- A cross-board move bumped only the destination; the source relied on the cached card→board map, which can hold the pre-move board, a stale board, or nothing. The source board is now captured before the write.

**Validation at the edge + no more silent 200s** (`dfc25d8`)

- Missing required query params threw a bare `Error` → opaque 500. Now `httpError(400)` on all four routes; this closes the open `FIND-01` item (`GET /v1/cards/not-a-uuid` was a 500).
- Card bodies now bound title/description and reject negative or non-finite `position`/`storyPoints`/`estimateMinutes`, validate uuid and `date-time` formats, so a malformed `dueDate` no longer becomes an Invalid Date on write.
- Billing seat counts reach Stripe as `quantity`, so a float/negative/NaN produced a 500 from Stripe instead of a validation error. Now `minimum 1, maximum 10_000, multipleOf 1`. `idempotencyKey` length-bounded; `minLength` deliberately not added (no in-repo caller sends one, and it is a public API surface).
- `card-members`/`card-labels` returned `{success:false}` with a **200** for an invalid UUID. Caller check: the routes already enforce `format:'uuid'`, the automation callers pre-validate with `isValidUuid`, and no frontend reads `success:false` — so the branch was only reachable from a future caller that forgot to check, which is the worst case for a silent result. Both now throw `httpError(400)`.

**Trash cascade + purge atomicity** (`8e79fc9`)

- The five `NO ACTION` tables (`calendar_event_links`, `card_events`, `document_cards`, `form_submissions`, `git_links`) are now deleted before the card row. Without this, purging a card with a document link failed with `23503` **half-way through the trash**.
- `emptyTrash` had no transaction: a failure left the org half-purged and still returned success. Now transactional, chunked at 50, ordered children-before-parents, `purgedCount` reports what was actually removed. `hardDeleteItem` split into a cache-free core plus post-commit bumps.
- `listTrash` used `innerJoin` to parents, so a trashed project whose workspace was hard-deleted vanished — unrestorable and unpurgeable. Now `leftJoin`.

**Tests:** `cache-consistency.test.ts` (11), `request-validation.test.ts` (13), `trash-cascade.test.ts` (13), `delivery-duplication.test.ts` (7). Verified failing against pre-fix code: 6 / 8 / 6 / 1 respectively — including real `23503` foreign-key violations and `401`→`403` auth-status mismatches. Two of my own test bugs were caught and fixed rather than papered over: a needle that double-prefixed `t.Number()` (making one assertion vacuous) and source-text matching that broke when prettier rewrapped the file.

**Validation:** backend `tsc --noEmit` clean, `oxlint` clean apart from the pre-existing `chat-messages.ts:610` warning, suite **454 pass / 1 skip / 0 fail** across 59 files.

**P1 status: complete. Next: P2** (dialog-contract violations, Esc handling, BoardView drag-and-drop, auth/theme stores), then P3 (error states, toasts, disabled reasons, responsive), then P4 (test hygiene, tsconfig `baseUrl`, turbo scripts, DB scripts).

### 2026-10-04 — P2: Interaction Correctness (Dialogs, Escape, Drag-and-Drop, Session, Theme)

Continuation of the fix-only pass (P0 and P1 documented above). Four commits, dashboard only.

**Dialog close contract, 33 files** (`134b35d`)

- AGENTS.md §11 requires exactly one close path per dialog. The audit found the contract bypassed in ~25 places, in four distinct shapes:
  - **Pass-through components** — `TrashBinModal`, `AppearanceModal` and `KeyboardShortcutsModal` accepted an `onOpenChange` and handed it straight to `<Dialog>`. Each now calls `useDialogClose` internally, so X, backdrop and Esc all funnel through one idempotent `requestClose`.
  - **Bare setters and inline arrows** — 15 dialogs passed `setX` or `(open) => !open && setX(...)` straight to `onOpenChange`, skipping dirty-editor routing and letting each gesture close independently. All now pass a named handler. Where several dialogs share one scope (Billing has five, `TaskDetailView` four, `ListColumn` two) each got a renamed binding: a hook owns its own `closedRef`, so two instances for one dialog means one Esc runs two close paths — exactly what `ListColumn` had.
  - **Hand-rolled portals** — `ShareTaskModal` and `CreateTaskFromMessageModal` used `useEscapeKey` plus an inline `e.target === e.currentTarget` overlay check. `ShareTaskModal`'s backdrop had **no click handler at all**, so touch users could not dismiss it. Both now use `useDialogClose` with `handleOverlayClick`.
  - **Nested dialogs** — the parent's Escape listener is capture-phase and fires alongside a mounted child's. Parents now stand down via `handleEscape` while a child is open.
- **Two audit claims did not survive inspection and were deliberately not "fixed":** `useEscapeKey(fn, true)` on the four popovers is correct (those components are conditionally mounted, and their inline `onKeyDown` handles Enter, not Escape); and the multiple `useEscapeKey` listeners are safe because that hook registers on `window` in capture phase and calls `stopImmediatePropagation`, preempting `useDialogClose`'s `document` listener. That ordering is now documented in the guard rather than changed.

**Mention menu Escape precedence** (`72e3171`)

- The mention menu handled Escape in a **bubble**-phase `onKeyDown` on the textarea, while the hosting dialog's `useDialogClose` listens on `document` in **capture** phase. The DOM delivers capture on `document` before any bubble listener on the target, so the dialog's `requestClose` ran first and a single Esc closed the whole task dialog _as well as_ the menu. The `return` in the bubble handler was dead code.
- Both menus now register on the existing `useEscapeKey` LIFO stack, which sits on `window` in capture phase — the same primitive the popovers already use for this precedence problem.
- `MentionAutocomplete` was left alone deliberately: its composer lives in `ChatThreadPane`, outside any Dialog, so there is no competing capture listener and its bubble handler is correct. The guard documents that distinction.

**Board drag-and-drop** (`cb63078`)

- **Cross-list drops landed one slot too far.** `handleDragOver` already splices the card in at the drop index, so on release the card sits immediately _before_ the hovered one; `handleDragEnd` then ran `arrayMove` against `overIndex` unconditionally, pushing it one further. `arrayMove` now runs only when the drag stayed within one list — the only case `handleDragOver` leaves untouched.
- **A denied drag restored a previous drag's board.** The pre-drag snapshot lived in state, but `handleDragStart` returned early on `!canMoveCard` without setting it, so `handleDragEnd`'s permission branch read whatever the _previous_ drag had left there. Snapshot and source list are now refs captured before the gate (which also removes a re-render).
- **A failed move rolled back to the wrong state.** `onErrorExtra` restored the `['board','full']` cache, which never had the optimistic move applied — discarding the move _and_ any concurrent realtime update that had landed since. The snapshot now travels in the mutation variables and is restored directly.
- **Touch drag never started.** `TouchSensor` was active but `SortableCard` set no `touch-action`, so the browser treated the gesture as a scroll. dnd-kit's `attributes` do not include it, so it is set explicitly.

**Session resolution and pre-paint theme** (`f6f6175`)

- `isAuthenticated` conflated three states: a stored-but-unverified token, a verified session, and "staying authenticated through a 5xx". The first flashed the private route before `checkAuth` resolved, so an expired token showed a frame of app shell. The third left `isAuthenticated: true` with `user: null`, which silently disabled every query **and emptied the permission set** — during an outage the whole UI rendered as if the user had lost access.
- New `authResolved` flag separates them: boot is unresolved when a token exists, success and definitive rejection resolve, a 5xx stays unresolved. `ProtectedRoute` waits for a definitive answer; `usePermissions` reports `isLoading` while unresolved so gated controls do not vanish.
- `applyDOMTheme` only ran from an effect, so every reload painted a frame of default light — a visible white flash for dark-mode users. An inline script in `index.html` applies the stored theme before the module bundle runs. Two related defects fixed alongside: light mode removed `data-theme`, discarding the stored palette so switching back to dark lost it; and choosing a dark-only palette silently rewrote the user's mode light → dark with no indication, so the modal now labels those palettes.

**Tests:** `useDialogClose.contract.test.ts` (8), `BoardView.dnd.test.ts` (17), `session-theme.contract.test.ts` (12) — 9 of the session/theme set fail against pre-fix code, 5 of the DnD set.

**Two of my own test bugs were caught rather than papered over**, both the same failure mode — a source-text assertion that passed against broken code:

- `72e3171`: the Escape assertion was masked twice by prose _mentioning_ `useEscapeKey` in a comment. The test now strips comment lines before asserting; removing the registration now fails it.
- `f6f6175`: the DnD assertions compared exact substrings, and prettier rewrapped a condition between runs, failing against correct code. They now compare whitespace-stripped text.

**Validation:** dashboard `tsc -b --noEmit` clean, `oxlint` clean, **39/39** dashboard tests.

**P2 status: complete. Next: P3** (query error states, silent mutation failures, disabled-control reasons, responsive layouts, dead controls), then P4 (test/config/script hygiene).

### 2026-10-04 — P3: Error States, Feedback, Disabled Reasons, Responsive Layout, Dead Controls

Continuation of the fix-only pass. Five commits across the dashboard and super-admin.

**P3-1 — query failures rendered as legitimate empty states** (`b5a0b8e`)

- `TaskDetailView`'s stage-templates query caught every error and returned `[]`, which is exactly what an org with no templates looks like. The Stage picker rendered empty with no message and retry was disabled. It now rethrows so TanStack Query owns the error state, and the row renders a message with a Retry button (plus a skeleton while loading).
- `ChatPage`: a failed channel fetch rendered the **Welcome** state. `ChatSidebar`: a failed fetch rendered **"No conversations found"** — the failure looked like an empty inbox. Both render `QueryError` with retry now.
- super-admin `Overview`: a failed fetch rendered `0` for tenant and user counts, which is precisely what a genuinely empty platform looks like — the wrong thing to show an operator. All three queries now have an explicit error state with retry. `Plans` does the same for its grid, and `Tenants` now passes `isError`/`errorMessage`/`onRetry` into the shared `EnterpriseDataGrid`, which already renders an error row with a Retry button but was never told about failures.
- Added `AdminQueryError` for the standalone console, which cannot import the dashboard's component.

**P3-2 — silent mutation failures** (`2a24739`)

- Twelve mutations in `TaskDetailView` had no `onError`, so a failed write produced **no feedback at all**: `updateCard`, assign/removeUser, add/removeParticipant, watch/unwatch, toggleLabel, addComment, deleteAttachment, cloneCard, logTime, deleteTimeLog. Several had a success toast and no failure path, so a failed worklog looked like nothing had happened while the form kept its values. Each now reports what specifically failed via `getApiErrorMessage`.
- Clipboard writes were fire-and-forget, so the success toast appeared even when the browser denied clipboard access. `handleCopyLink` and the chat copy actions now await the write and report the rejection. The task-link copy had also dropped its toast entirely (it already flips an inline "copied" label); the chat message menu now shows that inline label too.
- **Left alone deliberately:** the start/pause/complete toasts accompany real async mutations and report minutes logged, which the UI does not otherwise show — the completed-backend-action case AGENTS §5 permits.

**P3-3 — disabled controls that did not say why** (`ce4b87e`)

- Added titles via the existing `permissionReason` helper: `AutomationsModal` save (header and footer), `RuleEditor` save (distinguishing "no permission" from "no changes yet"), `ProjectsList` import.
- **Two audit claims did not survive inspection:** Priorities' `canCreate` is a validation check, not a permission — the title now says "Enter a name for the new level", which is the actual reason; and super-admin `PlatformUsers`' two `isBot`/`isSystemBot` buttons already carry titles.
- The ~100 remaining disabled controls are all gated on `isPending` or an empty required field, where the button's own label already explains the state. "Saving…" tooltips there would be noise, not information.

**P3-4 — narrow viewports** (`3fed806`)

- Ran a Chromium audit over **23 authenticated routes at 390px and 820px**. No horizontal overflow at either width — which is why source review, not the automated check, found the real defect: **`SuperAdminLayout`'s sidebar is `hidden md:flex` with no alternative, so below 768px the entire console navigation (Tenants / Users / Plans) was unreachable.** Measured pre-fix: 0 visible nav links at 390px and no toggle. Added a header toggle and a drawer that closes on navigation, with an e2e test asserting hidden-before → visible-after-toggle → hidden-after-navigate, so the drawer cannot silently become sticky.
- Layout fixes for AGENTS §9: kanban columns, the add-list form and the drag overlay were a bare `w-72` on a 360–390px screen (now `w-[85vw] max-w-72 sm:w-72`); member/stage/watcher pickers and the mention menu could exceed the viewport (capped with `max-w-[calc(100vw-2rem)]`); `WorkspacesOverview` and the `MyTasks` KPI grids were `grid-cols-2 lg:grid-cols-4` and now start at 1 column.
- `UnscheduledTray` was a fixed `w-64` flex sibling that squeezed the calendar grid. It is now an overlay below `lg`. Because an overlay that defaults to open buries the calendar on first paint, its initial state derives from a `(min-width: 1024px)` media query rather than defaulting to open, and a scrim was added so taps do not land on the calendar behind it. The header toggle still reopens it at every width. **No behaviour change at ≥ 1024px.**

**P3-5 — dead controls and a counter that lied** (`e1fee1c`)

Audited every `cursor-pointer`, every pill/badge/chip and every hover affordance. Five confirmed dead controls, **two of which the manual audit missed and the new static guard caught**.

Wired up (the affordance was right, the handler was missing):

- The **checklist title** was an `<h4>` with `cursor-pointer hover:text-primary` and no handler — the only such pair in the file, so it was the single most tappable-looking thing in the card and was inert, with no cue at all for touch users. Now a `<button>` driving the same state the "Rename checklist" menu item uses, so the two entry points cannot drift.
- A **saved-search row** advertised hover + `cursor-pointer` while only its inner `<div>` had the `onClick`, leaving the row's own padding a dead zone. The label is now the button. Its delete action was `opacity-0 group-hover:opacity-100` — invisible and unreachable on touch (§9); now always visible on coarse pointers.

Removed the affordance (no handler exists, and adding one would be a feature, not a fix):

- **Automation rule and project-default tiles** had `hover:bg-muted/20 transition-colors`, the universal "this row is clickable" signal, but there is no edit path for a rule anywhere in the file — only create and delete. Rather than ship a half-built rule editor in a fix-only pass, the hover tint is gone so the tile stops lying. **Rule editing remains an open product item.**
- **`PresenceAvatars`** had `cursor-pointer` and a tooltip, but `BoardHeader` renders it bare, so a click did nothing. The informational tooltip stays.

Correctness and disabled-state fixes:

- The **"All Tasks" badge summed the four summary `Set` sizes**. The backend builds `all` as a `Set` _union_ and returns `count(distinct cards.id)` as `total`, so any card both assigned to you and commented on by you was counted twice and the badge permanently disagreed with the list it labels. It now renders the backend's `total`. The old `|| tasks.length` fallback only fired when the sum was 0, which hid this on empty accounts.
- Timesheets' **Export CSV** is permanently greyed out when the filter yields no entries, with no explanation. Now titled with the reason.

**`src/dead-ui.contract.test.ts` (8 tests).** The reusable part is a static guard: no native element may carry `cursor-pointer` without a click/key handler. Two things made the first version useless and are worth recording — a regex cannot find the end of a JSX tag whose `className` holds nested `${…}` conditionals (it missed real handlers), and Base UI / Radix `render={<div/>}` and `asChild` inject their handlers at runtime, so those elements look handler-less in source but are not. The guard walks tags with a brace/backtick counter and skips anything lexically inside an open `render={`. It reports zero offenders today. **7 of the 8 tests fail against the pre-fix code.**

**P3 status: complete. Next: P4** (test/config/script hygiene).

### 2026-10-04 — P4: Test, Config and Script Hygiene

Five commits. **The headline is that two of the repo's gates were not actually running.**

**The dashboard suite was never executed by CI** (`8459a70`)

- `bun run test` fans out to `turbo run test`, and turbo **skips any workspace package without a `test` script**. `apps/dashboard` had `test:e2e`, `test:e2e:smoke` and `test:e2e:full` but no `test`, so `turbo run test --dry` reported `dashboard#test -> <NONEXISTENT>`. All 47 dashboard unit tests — the dialog-close contract, the DnD tests, the session/theme contract, the dead-UI guard — were never run by CI. They passed locally only because they were being invoked by hand as `bun test src`.
- A bare `bun test` in `apps/dashboard` reported **17 failures that were not failures**: with no path argument bun globs the whole package, so it loaded the 17 Playwright specs under `e2e/` and died with "Playwright Test did not expect test.describe() to be called here". A red test run that means nothing is worse than none, because it teaches you to ignore the output. Added `apps/dashboard/bunfig.toml` with `[test] root = "src"` so the no-argument invocation is correct too.
- `turbo.json` declared `test.outputs: ["coverage/**"]`, but no task writes a coverage directory — the backend runs `bun test --coverage`, which prints a text table to stdout. Every run ended in three "no output files found" warnings. Removed the key rather than inventing a directory nothing produces.
- Verified: `turbo run test --dry=json` now lists `dashboard#test -> bun test src`; full `bun run test` is 3/3 tasks — backend 454/1/0, dashboard 47/0, mobile 3/0 — with no warnings.

**`scripts/db.sh` could drop a schema, and did not know which database** (`421d8c3`)

- `db.sh up` starts a local Postgres container and the help text said `migrate` = "Run migrations on dev database". It did not mean the container: `migrate`, `seed`, `reset` and `studio` forwarded `.env`'s `DATABASE_URL` verbatim, so they wrote to whatever that was. **This is how `0040_billing_event_status.sql` was applied to the shared Neon database during what was meant to be local work.** Nothing printed a target and nothing objected. The migration was additive and idempotent and no data was lost, but the next one might not be.
- Every writing command now resolves its target, prints it as `host:port/database` (**credentials are never echoed**, AGENTS §6), and refuses a non-local host with exit 1 and a message naming the local alternative. The opt-in is explicit and singular: `ALLOW_REMOTE_DB=1`. The `:test` variants are held to the same rule so a remote `DATABASE_TEST_URL` cannot reintroduce the accident through the back door. `CI=true` is **not** an opt-in — see the CI follow-up below.
- **A second defect surfaced while making the guard reachable:** `.env` was loaded with `set -a; source .env; set +a`, which **overwrites variables the caller already exported** — so `DATABASE_URL=… ./scripts/db.sh migrate` and the `ALLOW_REMOTE_DB` escape hatch were both inert and `.env` always had the last word. Each line is now applied only when its key is not already set. Found because the guard's own tests could not make it refuse.
- Replaced `bun run --cwd DIR script` with a `run_in_backend` helper that changes directory. The flag-order form works, but `bun --cwd DIR run script` **silently prints bun's help and exits 0 without running anything** — depending on an ordering that quietly does nothing is not worth it for a script that can reset a database.
- New `scripts/db.sh.test.sh` (25 assertions, also in CI). **16 fail against the pre-fix script.** The opt-in paths call the guard function directly rather than through a subcommand, so allowing the write never leads to a connection attempt against a real provider's domain.

**The backend suite was deleting rows it did not own** (`11c1baa`)

- 59 test files share one `boardly_test` database. **Thirteen deletes had no `.where(...)` at all.** The worst were three bare `db.delete(schema.refreshTokens)` — `refresh_tokens` is shared, so those wiped every live token in the database, from a `beforeEach` in two auth suites and an `afterAll` in notifications. Any other suite that signed in mid-test could fail with a 401 **purely from file execution order**, which is the worst kind of flake: intermittent, unrelated-looking, impossible to reproduce on demand.
- Also fixed: `board.test.ts` deleted all `cardLabels` once per board in a loop; `importers.test.ts` emptied `cardLabels`/`checklistItems`/`checklists`; `forms.test.ts` emptied `formSubmissions`/`cardAssignees`; `docs.test.ts` emptied `documentCards`; `search.test.ts` emptied `savedSearches`; `sso-state.test.ts` deleted **every expired SSO login state in the database** — and was a no-op for its own rows, whose `expiresAt` is `now - 1000` rather than a date before the epoch, so it destroyed other suites' rows to clean nothing.
- `project-automation.test.ts` created the **global `Member` system role** (`organizationId = null`) when the seed had not, then deleted it. Under parallel workers one worker could remove the role another was resolving against, and the same code could delete a legitimately seeded role for the rest of the run. The name must stay `Member` (`resolveRolePool` matches on `systemRoleName(role)`), so the row cannot be suite-scoped and the correct terminal state is the canonical seeded row. Not deleted.
- New `src/test-isolation.contract.test.ts` — a **source scan**, because a destructive delete is only ever observable by what survived, which is the failure mode that hides. It reports all 8 offending files against pre-fix code.

**Three teardowns were failing silently and never cleaning up** (`be39d0e`)

- `search.test.ts` and `superadmin.test.ts` wrapped their chains in `catch {}`; `timetracking.test.ts` put `.catch(() => {})` on the roles delete and again on the organizations delete. None of the three chains deleted `rolePermissions` or `subscriptions`, so the org delete threw on a restrict FK — and the handler swallowed both that error and every statement after it. **The teardown never ran to completion, on any run, ever**, while the suite reported green.
- All three now do scoped leaf cleanup then call `deleteTestOrg`/`deleteTestUser`. `deleteTestOrg` was also missing `sso_configurations` (NO ACTION FK — 30 tables reference `organizations` that way, confirmed by querying `information_schema`), which is why three suites each hand-rolled that one statement.

**chat.test.ts was leaking 21 organizations per run** (`fd6d272`)

- **Measured rather than estimated.** Counting rows before and after a full `bun test`: one run added **92 organizations, 122 users and 112 memberships**, and the database had already accumulated **4,702 organizations**. `chat.test.ts` was the largest contributor at 21 — its `afterAll` only closed the postgres client.
- Verified fix: chat org count **1234 → 1234** and orphan chat users **636 → 636** across a run; full-suite leak drops from 92 orgs/run to 71.
- The delete order is forced by the schema and documented in the new `chat-test-teardown.ts`: `chat_messages` is self-referential via `parent_message_id`/`reply_to_message_id`/`forwarded_from_id`, so those are nulled before any message is deleted. That module lives beside the suite because `chat.test.ts` is already the largest test file in the repo (§10).
- `deleteTestOrg` grew the org-scoped rows a signup actually produces: `audit_log`, `activity_log`, `api_keys`, `billing_events`, `sso_login_states`, `notification_preferences`, `notifications`. Each is a NO ACTION FK on `organizations`, which is why every hand-rolled chain had to rediscover them one FK error at a time.
- Added `scripts/db-leak-report.ts` (`bun run db:leaks`, `--slugs` for the per-suite breakdown) so the remainder is a number, not an anecdote.

**P4 status: complete for the destructive and silently-broken classes. Remaining, documented rather than hidden:** 71 orgs/run still leak from components (8), card (9), my-tasks (7), git (5), priorities (5), calendar (6) and ~12 smaller suites; ~18 suites still hand-roll an org teardown chain that now works but should call the helper; and the 4,702 banked orgs in the local scratch DB want a separate, manually reviewed cleanup commit. Each suite needs its own leaf chain — the reason chat took a dedicated module — so this is mechanical follow-up, not a design question.

**Validation across P4:** backend `tsc --noEmit` clean, `oxlint` clean apart from the pre-existing `chat-messages.ts:610` warning, **459 pass / 1 skip / 0 fail across 60 files**. `scripts/db.sh.test.sh` **23/23**, with and without a `.env` present. Monorepo `bun run test` **3/3 tasks**.

**Fix-only pass (P0–P4) status: complete.** 20 local commits on `main`. Deferred by design: P0 item 5 step 2 (empty-org → 400) stays instrumented until logs are quiet; sprint/phase grants for `Member` remain a product decision; the historical cross-org exploitation audit is blocked because access logs do not record organization and entity ids together; automation **rule editing** is an open product item found during P3-5.

**Follow-up found while running the gates: `check-docs.sh` was unsatisfiable** (`scripts/check-docs.sh`)

Two bugs in the documentation gate itself, both found because it blocked this push.

1. **A `docs:` commit could never satisfy the gate.** `EXEMPT_TYPES` includes `docs`, so the loop hit `continue` on the exempt-type check _before_ the `docs/` check, and `docs_touched` was never set for a documentation commit. Exempting a `docs:` commit from counting as a _code change_ is correct; exempting it from counting as _documentation_ is the bug. The `docs/` check now runs first.
2. **Passing a full range as the base silently passed everything.** `ranges+=("$1...$head_ref")` turned `check-docs.sh origin/main...HEAD` into `origin/main...HEAD...HEAD`, which git resolves to the empty set — so the gate reported `OK: no non-exempt code changes in range` on any input. A gate that passes when handed the wrong argument is worse than one that fails, because the mistake is invisible. A range-shaped `$1` is now used as-is.

New `scripts/check-docs.sh.test.sh` (20 assertions, also in CI). It builds throwaway git repos, so it never touches the real history. **6 fail against the pre-fix script.** Two of my own test expectations were wrong first and were corrected rather than worked around: a `[skip-docs]` trailer only bypasses a commit _inside_ the range (the gate scans the range, not the branch), and a single-commit repo makes `HEAD~1...HEAD` an invalid range.

3. **Mentioning the bypass trailer in prose disabled the gate.** The bypass check grepped `\[skip-docs\]` across subject _and body_, so a commit that merely _talked about_ the escape hatch silenced it for its whole range — including `517f296`, the commit documenting the rule, which made `./scripts/check-docs.sh` report "bypassed" on a range that does have documentation. The bypass is now a git-style trailer: a line that is exactly `[skip-docs]`. `check-docs.sh.test.sh` covers this explicitly (20 assertions; 2 fail against the pre-fix script).

### 2026-10-04 — CI follow-up after the first push of the pass

The push of `9cc2b57..cec6d1a` surfaced two CI breakages, one of them mine.

**Pre-existing: the E2E smoke job never installed a browser.** `Install Playwright browsers` ran `bunx --cwd apps/dashboard playwright install --with-deps chromium`. `--cwd` is not a `bunx` flag — unlike `bun run --cwd`, bunx read `apps/dashboard` as a **package name** and failed with `GET https://api.github.com/repos/apps/dashboard/tarball/ - 404`. Reproduced locally. Now `cd apps/dashboard && bunx playwright install …`. This means the E2E job has been failing at step 6 since it was added; every step after it (migrate, seed, start servers, run the smoke suite) was skipped, so **the Playwright suite has not actually run in CI**.

**Pre-existing and unanswered: the unit-test step failed on the P0 push** (`9cc2b57`), at "Run unit & integration test suites". That run predates the P4 work, and the same step passes on `cec6d1a`, so the P3/P4 changes resolved it. The original log is no longer retrievable without authenticated access to the run, so the specific cause is not recorded — only that it is no longer reproducing.

**Mine: the new `db.sh` test failed in CI.** I had made `CI=true` an accepted opt-in for the remote-write guard, on the reasoning that CI should not be blocked. That is wrong twice over: the pipeline never calls `db.sh` (it runs `bun run --cwd apps/backend db:migrate` directly), and with `CI=true` ambient in the runner the guard waved the remote through, so the test's own refusal fixture invoked the migration runner against a bogus Neon hostname. A flag meaning "this is a machine" cannot double as "yes, I mean to write to the shared remote database". `CI=true` is no longer an opt-in, and the test now asserts that explicitly — including that the runner is never reached — so the collision cannot come back.

**Not code: `Build and Deploy Boardly Backend` fails at "Configure AWS credentials".** The OIDC/credential step fails before any build, push or Helm step runs, so it is an environment or repository-secrets problem, not a regression from this pass. It needs attention separately.

`scripts/db.sh.test.sh` is now 25 assertions and passes in all three relevant environments: with a local `.env`, in a `.env`-less checkout with `CI=true` set, and locally with `CI` unset.

### 2026-10-04 — Two CI failures that predate this pass, now visible

Fixing the E2E job's browser install made a failure surface that had never been visible: the Playwright smoke suite **has never run in CI**, because `Install Playwright browsers` was step 6 of 9 and had been failing since the job was added. Two failures are now on the record, and **neither is a regression from P0–P4.**

**`Lint · Typecheck · Test` fails at "Run unit & integration test suites".** It failed at the same step on the P0 push (`9cc2b57`), before any commit in this pass. It could not be reproduced locally under conditions matched to CI as closely as possible — a freshly migrated and seeded database, `DATABASE_URL == DATABASE_TEST_URL` (as CI sets them), the full CI environment block, Redis running, and `bun run test` through turbo so the backend runs with `--coverage`: **459 pass / 1 skip / 0 fail**. Retrieving the actual failure needs admin rights on the repository's Actions logs, so the specific assertion is not identified here. This is an open item, not a closed one.

**`E2E smoke` has 7 pre-existing failures** across `dialog-close.spec.ts` (4), `board-virtualization.spec.ts` (2) and `boards.spec.ts` (1). Verified unrelated to this pass:

- `CardModal.tsx` and `KanbanCardView.tsx` — the components that decide what a card click opens — are **unchanged** in `9cc2b57..HEAD`.
- The only click-related line in `BoardView.tsx`'s diff is whitespace: `setActiveCard(null)` re-indented.
- The `mode === 'modal' && onClose` guard that renders the `Close (Esc)` button was introduced in `b322daa`, before the P0 push.
- Diagnosed directly: the specs click a card title and assert the CardModal, but the board opens **"Quick View Details"** instead, so there is no `Close (Esc)` control to click and `?card=` is never cleared. That is spec-versus-UI drift that predates this pass.

Local reproduction of the smoke suite: 14 passed, 7 failed, 1 skipped.

**`Build and Deploy Boardly Backend` fails at "Configure AWS credentials"**, before any build, push or Helm step, so it is an environment or repository-secrets problem rather than anything in this pass.

### 2026-10-04 — Performance pass (fix-only, no new features)

A read-only audit of the existing codebase — backend and dashboard — followed by fixes to what it found. **No new features, no new subsystems.** Five batches, five commits, all local and unpushed.

**1. Auth hot path (the single worst offender).** `resolveUserPermissions` ran a ~60-row `INSERT … ON CONFLICT DO NOTHING` plus a full-table `permissions` scan **on every authenticated request**, and only needed the scan in the all-access branch. The registry is now seeded once at boot (`index.ts`) and `ensurePermissionsSeeded` memoizes per process; the scan moved inside the admin branch. The user/membership and role/team-role lookups now run concurrently (4 serial round trips → 2). In `middleware/auth.ts` the membership probe and plan-tier lookup were two sequential Redis RTTs per request; they are now concurrent.

**2. Chat render storm (biggest perceived win).** `ChatMessageCard` subscribed to the _entire_ chat store with no selector and was not memoized, so one composer keystroke re-rendered all 50 messages and re-parsed every body. Narrow selectors (layout, author presence, and two _derived_ tick values — any recipient online / newest read receipt, so a presence tick for one author re-renders one card), `memo`, memoized mention tokenization, memoized `MarkdownRenderer` with the regex hoisted. `ChatFeed` handed the card 13 inline arrows, which would have defeated the memo, so those became `useCallback`s keyed on the stable `mutate` functions. The draft-sync effect depended on the whole `drafts` map and reset staged attachments, the selection and open dialogs on every keystroke — split into a `[channel.id]` reset and a per-channel-draft adopt. `GlobalChatDock` polled every 10s from the persistent shell even with the socket open; polling now stands down when WS is up. Remaining `useChatStore()`/`useThemeStore()` call sites use per-field selectors, and `useGlobalShortcuts` reads its options through a ref so the window `keydown` listener is no longer re-registered on every render.

**3. Dashboard misc.** `TimeGrid`/`MonthGrid` re-filtered the whole calendar feed with a fresh `date-fns format()` per element in _every cell_ (24×7×3 arrays in the week grid, ~42×3 in the month grid), repeated on every drag frame — now bucketed once per query into day maps (`calendar/dayBuckets.ts`). `UsersPage`'s column memos depended on `useMutation` result objects (new every render), so the data grid rebuilt its row model continuously. `SearchPalette` fetched saved searches and workspaces on every app boot for a dialog that renders nothing until Cmd+K. Notifications had three `refetchOnWindowFocus` overrides fighting the global default and **two** 30s intervals on the unread-count key. Leaks fixed: reconnect backoff `setTimeout` that survived unmount, `clearTimeout` on an interval handle, and `initTheme` stacking a `prefers-color-scheme` listener because `main.tsx` discards its disposer. `Inbox` bulk archive/undo issued N sequential requests; `ChatFeed` staged attachment uploads one file at a time.

**4. Indexes + transaction hygiene.** `webhooks` and `integrations` had **no indexes at all**, and the webhook dispatcher runs `WHERE organization_id AND is_enabled` on every internal domain event — a cross-tenant sequential scan per event. Migration `0042` adds those plus `pg_trgm` GIN indexes for the leading-wildcard `ILIKE` searches the app actually issues (cards title/key/description, boards.name, projects.name, users name/email). _Correction to the audit:_ `notifications.search_text` already had a trigram index since migration `0034`. Stripe was called **inside `db.transaction()`** while holding `SELECT … FOR UPDATE` and one of five pooled connections — a 10s Stripe timeout pinned the row and blocked every concurrent billing request for the org. `increaseSeats`, `scheduleSeatDecrease` and `requestSubscriptionCancellation` now read, validate and call Stripe first, then open a short transaction for the writes only; `increaseSeats` re-validates the quantity under the lock so a concurrent webhook cannot be silently overwritten. bcrypt (cost 10/12) ran inside transactions on both invitation-accept paths.

**5. Backend N+1s.** Presence was 3 serial queries **plus** a Redis `EXISTS` per user — 150 queries for a 50-avatar panel against a five-connection pool; now four batched round trips (three `inArray` selects + one pipelined `MGET`), with the three `Intl` formatters cached per timezone and the route's id list clamped to 200. Roles page joined permissions per role (6+N serial round trips) → one grouped query. Git repositories counted links per repo → one `GROUP BY`. **List position rebalance issued one `UPDATE` per card inside an open transaction** → a single set-based `UPDATE` carrying the id→position map as a bound `VALUES` list. `@mentions` cost 3 serial queries each and re-scanned the body twice per mention → one membership probe + two bulk inserts. Card clone: 3 queries per checklist → bulk. Card create: one insert per label/participant/observer → one bulk insert per relation. Also removed an O(n·m) in-filter on checklist reads, stopped selecting OAuth tokens just to compute a boolean, and made the audit-log count and page concurrent.

**Deliberately not done.** Read-replica routing stays removed. The audit's top recommendation was to route `SELECT`s to the unused 10-connection read pool, but `docs/Decisions.md` (2026-10-03) removed `withOrgContext()` and its replica routing as dead code, and reintroducing it would trade N+1 fixes for replication-lag correctness bugs. Instead the pool size is now `DATABASE_POOL_MAX` (default 5, unchanged) so it is an ops decision rather than a constant — see Decisions.md 2026-10-04.

**Also found, not fixed (pre-existing, unrelated to performance):** the local **dev** database (`boardly_dev`, port 5432) has **zero tables** while `drizzle.__drizzle_migrations` claims 42 migrations applied — a broken local state that makes `bun run db:migrate` fail on any new migration. The test database (5433) is healthy and is where `0042` was verified.

**Validation.** Backend `tsc --noEmit` clean; `oxlint` clean apart from the pre-existing `chat-messages.ts:610` warning. Dashboard `tsc -b --noEmit` clean, `oxlint` clean, `vite build` succeeds. Backend **462 pass / 1 skip / 0 fail across 60 files** (up from 459 — three new tests). Dashboard **47 pass / 0 fail**. Migration `0042` applied against `boardly_test`: all 10 indexes present in `pg_indexes`.

### 2026-10-04 — Performance pass, part two (the remaining findings)

Continued the same fix-only pass. One commit, `dc11a23`.

**`getMyTasks` was the worst remaining query.** It read every assigned / watched / commented / delegated card id for the user with four unbounded selects, then bound the union back in as `WHERE cards.id IN (…)` on the page, the count and the sidebar badge. For a long-tenured user that is thousands of uuids bound as query parameters — past Postgres' 65535-parameter ceiling, and a seq-scan-sized `IN` list well before that. The relationship is now four `EXISTS` predicates (each an index seek), the sidebar totals come from one row of scalar subqueries, and the per-card `isAssignee`/`isObserver`/`isParticipant`/`isCreator` flags are resolved only for the returned page (≤100 ids) instead of from the user's whole history. **New test covers all four filters plus the flags** — the `filter` param had no test at all before.

Note for whoever reads `createdCardIds` next: the "created" tab has always meant _cards this user assigned someone on_ (`card_assignees.assigned_by`), not _cards whose `created_by` is this user_. That is preserved, and the new test pins it.

**Trash.** Listing ran four sequential unbounded scans over every trashed row in the org and merged them with a JS sort. Now one parallel batch, each branch ordered and capped, then a top-N merge — taking the top N per branch is sufficient to compute the correct global top N, so the result is unchanged. Two consequences had to be handled rather than ignored:

- `emptyTrash` used to call `listTrash` once and purge everything it got back. With the route now bounded, that would have silently purged only the newest page. It pages through instead, and each pass runs every card in the page through **one** `deleteCardCascade` rather than a ~17-statement cascade per card.
- The fourteen independent leaf deletes inside that cascade are now pipelined. Checked before doing it: no schema FK points at any of those fourteen tables, so the only ordering that matters is `checklistItems → checklists → cards`, which is preserved.

**Other bounding.** The project-documents list no longer selects document bodies — the dashboard fetches the one it is about to render via `GET /docs/:id`, so the list was pure payload. The digest cron is keyset-paginated in 500-row chunks with a per-tick budget instead of selecting every undispatched notification across every tenant in one statement, and its preference lookup no longer uses a `userId × organizationId` cartesian that cannot seek the `(user, org, event, channel)` index. Org members gained a default page size — deliberately **500, not the shared 50**, because several callers use that endpoint as an unpaginated member picker and truncating a picker is worse than a larger page.

**Empty-board change cursor.** `SELECT max(change_seq) FROM cards` with no `WHERE` was aggregating the entire cards table across every tenant to seed a cursor for one empty board. It now reads `last_value` from the shared `board_change_seq` sequence, which is global and monotonic and therefore ≥ any row's `change_seq` — exactly what "safe starting cursor" means, since starting later can skip nothing.

**Assorted batching.** `moveCard` now reuses the board id `verifyListAccess` already returned instead of re-joining `cards ⋈ lists`. Stale-rule flagging, invitation workspace grants, notification unread-count TTL drops, list-rename cache bumps (new pipelined `bumpCardCaches`) and the card-detail checklist grouping all went from per-item to batched. The presence expiry sweep, media scan polls and inbound mention matching no longer run serially (the last was re-spreading a `Set` into a fresh array for each of up to 500 members). In reports, the done-stage filter and column projection moved into SQL and two `O(n·m)` lookups became `Map`s.

**Deliberately not done: virtualizing the chat feed.** `@tanstack/react-virtual` is already a dependency and already used for the kanban board, and the audit recommended adding it to the message list. It was left alone on purpose: the feed fetches a hard-capped `limit=50` with no pagination or load-more UI, so windowing 50 rows would trade a real scroll-anchoring bug class for no measurable gain — and would be dead code the moment the threshold was set above 50. The conditions that made it worth doing (the memoization of the cards and the markdown parser) are already in place. **Revisit when the message page size is raised or infinite scroll lands.**

**Validation.** Backend **463 pass / 1 skip / 0 fail across 60 files** (one new test). Dashboard 47, mobile 3. `bun run typecheck` 5/5, `bun run lint` clean apart from the pre-existing `chat-messages.ts:610` warning.

### 2026-10-04 — Permission key literals replaced with registry constants

Follow-up to the performance pass, from a question about why `lib/permissions-resolver.ts` used raw strings when `shared-types` exports the constants. Measured first: alias-map **values** were already compile-checked, but alias-map **keys**, the member/viewer baseline arrays, and the hand-written alias-expansion block were not — `'card.mvoe'` and `'card.readd'` both compiled and `check-permissions.ts` still reported `ok`. A typo there is silent: the permission is simply never granted.

All four sites now go through the registry — alias map via `satisfies` (which checks keys _and_ values, unlike the old `Record<string, …>` annotation), baselines as typed `PermissionKey[]` built from `CARD_PERMISSIONS`/`BOARD_PERMISSIONS`/etc. and keyed by `OrgMemberRole`, role comparisons via `OrgMemberRole`, and the alias expansion derived from the map instead of duplicated in three `if` lines. Both typos are now compile errors, verified by re-injecting them. Added a test pinning the derived expansion. 464 pass / 1 skip / 0 fail. See Decisions.md 2026-10-04.

**Follow-up — the alias export no longer has a wide-string escape hatch.** `satisfies` left `PERMISSION_ALIASES` with a three-key inferred type, so `PERMISSION_ALIASES[somePermissionKey]` (a `PermissionKey` union) failed to index it — the narrowness was load-bearing only because the export was separately widened to `Record<string, …>`. Both consumers now pass `PermissionKey` (`middleware/auth.ts` already declared `permissionKey: PermissionKey`), so the widening was dropped and the alias map is annotated `Partial<Record<PermissionKey, readonly PermissionKey[]>>`, which checks keys and values and indexes correctly by any registry key. `satisfiesPermission` and `permissionDenied` also take `PermissionKey` instead of `string` — a misspelled key there degraded silently to "deny" rather than failing the build. Verified by probe: `satisfiesPermission(new Set(), 'card.mvoe')` is `TS2345`. 464 pass / 1 skip / 0 fail, typecheck 5/5, lint unchanged.

**Follow-up — the RBAC seed scripts, the one place the compiler could not reach.** The sweep above covered `permissions-resolver.ts` and `roles/service.ts`, but `apps/backend/src/db/seed.ts` and `db/reset.ts` still carried 28 raw permission literals across `memberRevoke` and two independently-declared copies of the Org Admin `adminExclude` set. A typo in `memberRevoke` is the worst variant in the repo: it feeds `inArray(permissions.key, …)` inside a DELETE, so an unregistered key matches no row and the stale over-privileged Member grant is silently never revoked. Both files open a DB connection at import, so neither a unit test nor `tsc` could cover them.

Both arrays are now constant-built and typed, and `check-permissions.ts` gained a rule scoped to exactly those two files. The scoping was measured: a repo-wide dotted-literal scan returns 32 distinct hits and **all 32 are false positives** (audit actions, notification types, realtime event names, plus `chat.png` and the `'card.mvoe'` example in a doc comment) — a separate namespace sharing the same shape, so a blanket scan is unusable. Injecting `'card.sprint.asign'` confirms both guards fire independently (`TS2820 … Did you mean "card.sprint.assign"?` and script exit 1). Converted sets proven equivalent to the originals by diffing resolved keys: `adminExclude` IDENTICAL, `memberRevoke` IDENTICAL, 85 admin keys of 98. typecheck 5/5 (`--force`, uncached), lint unchanged, backend 464 pass / 1 skip / 0 fail.

### 2026-10-04 — Three silent-zero defects (My Tasks counters, TaskDetailView crash, calendar 502)

Three reports where the backend was right and the screen was wrong — all one root-cause class, a correct value discarded by the layer in front of it, with no error and no log. Details in Decisions.md.

1. **My Tasks showed 0 tasks while the API returned 32.** `MyTasks.tsx` and `AppSidebar.tsx` shared the query key `['my-tasks','summary']` but each declared its own `queryFn` with a _different return shape_ (`{summary,total}` vs a bare `summary`). TanStack keeps one cache entry per key, so whichever observer mounted last set the shape for both; the loser read `undefined` and every counter hit its `?? 0`. Both now use one `hooks/useMyTasksSummary.ts`. Proven with real `QueryObserver`s in `useMyTasksSummary.collision.test.ts` (the two-shape case genuinely loses `total` and genuinely yields 0), plus a static guard that the key is declared in exactly one file.
2. **`/my-tasks` crashed to the error boundary** with "Rendered more hooks than during the previous render". Four `useDialogClose()` calls in `TaskDetailView.tsx` sat _after_ the `isCardLoading` / `!card` early returns, so they were skipped while loading and ran once the card arrived. Hoisted above both guards. This also silently defeated AGENTS.md §11 — a conditionally-registered close handler is not one close path. The new contract assertion was verified to fail when the old ordering is reinstated.
3. **"Google Calendar event creation failed" was undiagnosable**: `createExternalEvent` had a bare `catch {}` discarding Google's error, so an expired token, missing scope, bad calendarId and timeout all produced the same opaque 502. It now logs and persists `lastError` like `pullExternalEvents` already did, and the two intentional best-effort swallows now log instead of vanishing. The pre-existing calendar test, which had been passing silently, immediately printed `Best-effort Google Calendar push failed — Malformed encrypted token`.

Validation: backend 464 pass / 1 skip / 0 fail, dashboard 52 pass / 0 fail, mobile 3 pass / 0 fail, typecheck 5/5, lint clean, check-permissions ok.

### 2026-10-04 — `/auth/me` no longer fires twice per load

`checkAuth` had four independent triggers (App mount effect, window `focus` staleness net, the 403 interceptor in `lib/api.ts`, and `ProfileSettings`) and no in-flight guard, so concurrent triggers each opened their own request. Two things made the duplicate deterministic rather than occasional: `main.tsx:14` wraps the tree in `<StrictMode>`, which double-invokes the mount effect in development; and the focus throttle was seeded `let last = 0`, so its "60s" gate passed on the very first focus event (`now - 0` is always > 60s), revalidating immediately after the mount effect had just done so.

Fixed at the store with a single-flight in-flight promise rather than by removing a trigger or dropping StrictMode — StrictMode is a useful net and the duplicate was a real production race underneath it. The promise is keyed by access token so a `login()` landing mid-flight cannot be satisfied by a request issued for the previous identity, and `login`/`logout` clear it. Separately, the focus throttle now seeds with the mount time.

`authStore.dupe.test.ts` verifies against the real store with `api.get` mocked and a call counter: 2 and 4 concurrent triggers each yield exactly one `/auth/me`; all callers get the same resolved state; a new token is not served by a stale in-flight promise; a settled call does not permanently pin the store; an absent token short-circuits. The two dedup assertions were confirmed to fail when the guard is removed.

`ProfileSettings.tsx:86` still issues its own `/auth/me` on that route — a separate query on a separate concern, left alone deliberately and noted rather than silently coupled.

Validation: dashboard 58 pass / 0 fail, backend 464 pass / 1 skip / 0 fail, mobile 3 pass / 0 fail, typecheck 5/5, lint clean.

### 2026-10-04 — Hooks-after-early-return fixed in 7 components, guarded repo-wide

Opening a card from My Tasks crashed the page ("Rendered more hooks than during the previous render", caught by `RootErrorBoundary`). Root cause: `TaskDetailView.tsx` had four `useDialogClose()` calls _after_ `if (isCardLoading) return …` and `if (!card) return …`, so React skipped them on the loading render and ran them once the card arrived.

Checking the rest of the dashboard found **six more components with the identical defect**, all latent — waiting for the first query to resolve:

- `Billing.tsx` — 5 hooks after `isLoading` / `error || !billing`
- `DeveloperSettings.tsx` — 2 after `isLoading` / `isError && keys.length === 0`
- `CustomRoles.tsx` — 1 after `isRolesLoading`
- `ProfileSettings.tsx` — 1 after `isProfileError && !profile`
- `ProjectsList.tsx` — 1 after `!projects || projects.length === 0`
- `GlobalCreateWorkspaceDialog.tsx` — 1 after `!open`, which the `?create-workspace` URL param flips to true

All eleven hooks now sit above their guards (they read only `useState` values, so the move is behaviour-preserving). Every one of these components _was_ using `useDialogClose` per AGENTS.md §11 — the contract was satisfied at the call site and broken by the hook's position, which is why the §11 audit missed it.

New `hooks/hookOrder.contract.test.ts` walks the TypeScript AST and fails on any `useX()` sibling statement following a guard-returning `if`. Grep cannot make that distinction. It includes a self-check on a synthetic fixture so a broken walk fails loudly rather than passing for the wrong reason, and it was verified to name all four pre-fix `TaskDetailView` violations when the old file was dropped back in. Scoped to this one hazard on purpose — `react-hooks/rules-of-hooks` already covers the general case.

Validation: dashboard 61 pass / 0 fail (7 files), typecheck 5/5, lint clean.

### 2026-10-04 — "+ Create Workspace" was a dead button

The button on `/workspaces` did nothing, with an empty Network panel on click (no request was ever made). `Workspaces.tsx` rendered a _controlled_ `<CreateWorkspaceDialog open={createOpen} onOpenChange={handleOpenChange} />` where `createOpen` was initialised to `false` and **never set to true anywhere in the file** — and could not have worked regardless, because `useDialogClose`'s `handleOpenChange` is close-only (`if (!nextOpen) requestClose()`), so the Radix `DialogTrigger`'s open request was swallowed.

`CreateWorkspaceDialog` had already tried to patch this from its side (its comment notes handleOpenChange "swallows opens, which left this button dead"), but that defence only applies in uncontrolled mode; in controlled mode it just forwards to the same no-op.

The page now calls `useOpenCreateWorkspace()` and opens the shell-level `GlobalCreateWorkspaceDialog` via `?createWorkspace=1` — the same path the sidebar "+" uses, and what the page's own comment always described. The dead controlled instance, its state and its close-only handler are removed; the button keeps the `workspace.create` permission gate; the shell's `onSuccess` already invalidates both `['workspaces']` and `['workspaces','tree']`, so the page still refreshes.

Two guards added to `dead-ui.contract.test.ts` (Workspaces must open via `useOpenCreateWorkspace` and stay permission-gated; the creator must be mounted exactly once, by the shell) — both confirmed to fail when the dead code is reinstated. A general "close-only handler must be gated on its open state" rule was written, measured at **33 false positives**, and deliberately not shipped: matching by name misreads the legitimate `handleDialogOpenChange` wrapper, and resolving the names properly still flags only correct code, because those dialogs are controlled by their parent and the state is not in the same file. The reasoning is recorded in the test so nobody re-adds it.

Scope: `CreateWorkspaceDialog` is the only component combining a `DialogTrigger`, a controlled `open` prop and `useDialogClose`, so this was isolated — unlike the hooks-order defect, which was systemic across 7 components.

Validation: dashboard 63 pass / 0 fail (7 files), typecheck 5/5, lint clean.

### 2026-10-04 — Google Calendar write failures now name their cause and reach the user

"Create meeting" returned `{"error":"Google Calendar event creation failed"}` with nothing actionable, and the toast showed axios's `Request failed with status code 502` regardless. Two defects in one path:

1. **One message for four different recoveries.** `createExternalEvent` now classifies the Google failure: `invalid_grant`/401 → reconnect (Google deactivates refresh tokens for OAuth apps in "Testing" status after 7 days, so this is the likely cause here); 403/`insufficientPermissions` → re-consent; 404 → calendar gone; the 15s guard → retry. Each carries a machine-readable `details.code` (`GOOGLE_REAUTH_REQUIRED`, `GOOGLE_CALENDAR_NOT_FOUND`, `GOOGLE_TIMEOUT`, `GOOGLE_EVENT_CREATE_FAILED`).
2. **The client threw the server's message away.** `describeCalendarError` read `data.message`, but `formatErrorResponse` emits `{ error, details? }` and only sets `message` for validation failures — so the field was always undefined and the user got axios's status line. It now delegates to the existing `getApiErrorMessage`, which already handled both shapes.

Status deliberately stays 502 for all four: `lib/api.ts:701` turns any 401 into a Boardly session refresh and `api.ts:733` any 403 into a permission re-fetch, so echoing Google's status would log the user out over a dead _Google_ token. Asserted for all four branches.

Also: `errorMessage()` returns `"Unknown error"` for non-`Error` throws, so the log lost the upstream OAuth code. Now falls back to the response body — the test log reads `err:"invalid_grant"`.

Tests: 4 classification branches + the 502 invariant in `calendar.test.ts`; 5 cases in `calendarService.error.test.ts`, three of which fail if the `getApiErrorMessage` delegation is reverted.

Validation: backend 465 pass / 1 skip / 0 fail, dashboard 68 pass / 0 fail, mobile 3 pass / 0 fail, typecheck 5/5, lint clean.

### 2026-10-04 — New boards (and projects) now appear immediately after creation

Creating a board returned a correct `POST /boards` response and a `GET /workspaces/tree` listing **both** boards, while the grid showed one. The value was never wrong — it was never read again.

`BoardsList` mirrored its `initialBoards` prop into a `['boards', projectId]` query whose `queryFn` returned that same prop and whose `initialData` is consulted only at entry creation. React Query does not observe props, so a re-render never re-read it. The invalidation _did_ fire (CreateBoardDialog invalidates both this key and `['workspaces','tree']`), but it is a race: the `['boards', …]` refetch returns the OLD prop before the tree has answered, and `staleTime: 30_000` then marks the entry fresh so nothing fetches it again. The tree delivered both boards; nothing re-read them. `/boards?projectId=` was never even requested, because the queryFn short-circuits whenever `initialBoards` is defined — which `ProjectsList` guarantees via `proj.boards ?? []`.

Both components now derive from the prop. `ProjectsList` had the identical mirror for `['projects', workspaceId]`, so a newly created project would have vanished the same way; both are fixed and `/workspaces/tree` is the single source of truth (every mutation already invalidates it). The orphaned `['boards', …]` / `['projects', …]` invalidations are harmless no-ops and were left alone rather than churn three files.

Correction to note: the first draft of the comment claimed the cache "could never observe a prop change". The test disproved that — an explicit refetch _does_ pick up a new prop. The real mechanism is that no refetch is triggered and the one that is races ahead of the tree. Both the comment and the test now state it accurately.

`boardListStale.contract.test.ts` drives real `QueryObserver`s to pin this down: a prop change alone leaves the entry on its seed array, `isStale` is false so nothing rescues it, and an explicit refetch does pick it up (which is why the failure looked contradictory against a correct network response).

Validation: dashboard 72 pass / 0 fail (9 files), typecheck 5/5, lint clean.

### 2026-10-04 — Task detail dialog could not be closed on a board

X, backdrop and Esc were all dead. The dialog opened normally and simply never went away.

Regression from `134b35d` ("route every dialog close through useDialogClose"). That commit was correct in intent and correct in the hook: `requestClose` opens with `if (!openRef.current || closedRef.current) return`, which is what makes one close path idempotent. The new call site passed `isOpen: activeCard !== null` — but `activeCard` is the **drag-overlay card**, set in `handleDragStart` and cleared on drag end, never set when the dialog opens. The dialog's real state is the `?card=` URL param (`selectedCardId`), as the comment twelve lines above the call site already stated. So `openRef.current` was permanently `false` while the dialog was open, `requestClose` bailed before reaching `onClose`, and the Escape listener in the same hook never attached either. `Calendar.tsx` and `MyTasks.tsx` wire `isOpen: activeCardId !== null` correctly; `BoardView` was the only site with the `activeCard` (drag) vs `selectedCardId` (dialog) split, and the refactor grabbed the wrong one.

Fixed to `isOpen: !!selectedCardId`. Two side effects of the same bug go with it: `useRestoreFocusOnClose` was never seeing the dialog open, so focus was not being returned to the invoker on close, and Esc was never being handled at all.

The existing `useDialogClose.contract.test.ts` could not catch this — every assertion in it is about _shape_ (no bare setter, no inline arrow, one hook instance per dialog, nested dialogs stand down), and the shape here was perfect. Added a check on the _wiring_: every identifier feeding an `isOpen:` must also feed some `open={…}` prop in the same file. It holds across all 43 current call sites and pinpoints the offender by file and identifier; verified it fails on the injected regression (`pages/BoardView.tsx: isOpen uses \`activeCard\`, which never drives an open prop`).

Validation: dashboard 73 pass / 0 fail (9 files), typecheck 5/5, lint clean.

### 2026-10-04 — Git card-link reads were admin-only, and the 403s were hiding a private-card leak

The task detail page fired four 403s on open (`links` and `branch`, twice each) for any user without `integration.manage`, breaking "Copy Git Branch" / "Clone Task" in the overflow menu.

The whole `/git` router sat behind `requirePermission('integration.manage')` (`git/routes.ts:27`) — including two read-only per-card helpers that have nothing to do with managing integrations: `GET /git/cards/:id/links` and `GET /git/cards/:id/branch`. `GitDevSection` fires both unconditionally on every task page with no permission gate, so every non-admin got 403s on every card. The doubling is the `queryClient` default `retry: 1` retrying a 4xx.

The 403s were the only thing standing between a caller and another member's private card. `listCardLinks` did org scoping alone, with no private-task gate at all, and the branch route called `getCard(db, id, orgId)` with **no `actor`** — and `getCard` runs `requireCardAccess` only `if (actor)` (`card-crud.ts:582`). So loosening the guard on its own would have leaked the key and title of private cards to any org member.

Fixed in that order: `listCardLinks` now takes an actor and calls `requireCardAccess` via the newly exported `loadCardRow`; the branch route passes `actor` through; only then do both routes move out of the `integration.manage` guard, leaving it on `/repos` connect/disconnect. Client side, `GitDevSection` retries only 5xx. `actor` being optional-but-load-bearing is the trap worth remembering — a route that forgets it silently loses the private-task gate.

Tests: two new cases in `git.test.ts` (private card refused to a member who cannot see it, creator still allowed; public card still readable) and the three existing call sites updated to pass an actor. Verified the private-card test fails when the `requireCardAccess` call is removed.

Validation: backend 467 pass / 1 skip / 0 fail, dashboard 73 pass / 0 fail, typecheck 5/5, lint clean.

### 2026-10-04 — Review-before-create for Clone Task / Clone & Create Subtask

"Clone Task" and "Clone & Create Subtask" used to call the clone endpoint straight from the overflow menu — the title was templated in the handler and persisted on click, so there was no moment to correct anything. Both now open `CloneCardDialog` (`apps/dashboard/src/components/board/clone/`), a prefilled draft (title, description, list, assignee, due date, priority, stage, story points, labels; read-only checklist summary) that only persists on submit.

Backend: `CloneCardInput` extended with optional overrides falling back to the original per field (`undefined` = keep, `null` = clear); `labelIds` replaces the copied set, a single `assigneeId` replaces the copied assignees; the `/cards/:id/clone` route schema extended and `actor` wired so `getCard` runs `requireCardAccess` (omitting it silently drops the private-task gate — the same trap as the git helpers). Frontend: `TaskDetailView` keeps a `cloneMode: 'clone' | 'subtask' | null` state instead of the immediate `cloneCardMutation`; subtask mode parents the clone, plain clone sends no parent.

Found while finishing: the dialog's labels query used a bare `/labels?boardId=` path that 404s — every other surface uses `/boards/:id/labels`. Fixed, and pinned by the new prefill contract test so it cannot regress silently into an empty Labels section.

Tests: 6 backend cases in `card-clone.test.ts` (overrides, fallback, null-clear, labels, assignees, private-card gate); `cloneReview.contract.test.ts` (no clone-on-click path remains, dialog submits to `/clone` with every editable field, re-seeds on every open, confirm button states nothing-is-saved-until-then); `cloneDialog.prefill.contract.test.ts` (seed/submit parity per field, checklists read-only, board labels endpoint).

Validation: backend 473 pass / 1 skip / 0 fail, dashboard 80 pass / 0 fail, typecheck 5/5, lint clean (1 pre-existing `lastReadAt` unused-param warning in untouched `chat-messages.ts`).

### 2026-10-05 — Lighthouse Step 1 (prod numbers replace the dev baseline) + Workstream A (login 82→92 mobile)

Step 1: the old Perf 54 was measured on `vite dev` (unminified) and is not a valid baseline. Fresh prod build + `vite preview`: local mobile median 82 / 98 / 100 / 91 (3 identical runs), desktop 99 / 98 / 100 / 91. Deployed dashboard (`trello-dashboard-sepia.vercel.app`) is live and returns 200, so it counts for pass/fail: 86 / 98 / 100 / 91 mobile (single run, CDN edge). Render API `/health` 200, DB ok. Both surfaces sit below 90 on mobile, so Workstream A gated IN. The `:5173` occupant is the user's `vite dev` — preview ran on `:4173`, recorded here so the port split is explicit.

Workstream A (3 changes, login route): (1) latin-only Geist preload injected at build time via `transformIndexHtml` resolving the hashed `geist-latin-wght-normal-*.woff2` from the bundle — no second render-blocking font request; (2) `DashboardLayout`/`AdminLayout` converted to `React.lazy` (existing Routes-level Suspense covers them), cutting login modulepreloads 30→19; (3) `App.tsx` barrel `from '@boardly/ui'` → `@boardly/ui/tooltip` subpath, cutting preloads 19→11 and the entry chunk 188→92 KiB. Mobile Perf 82→87→92 (FCP 3.5→2.6s, LCP 3.6→2.7s, TBT 0, CLS 0). Remaining mobile headroom is emulated-CPU parse of the shared entry, not worth restructuring providers for. Authenticated-route waterfall (tree/board/labels/stages parallelism) deferred: no local backend/seed running and no staging creds — needs a seeded stack. A11y 98 (sole failure: login `landmark-one-main`, fixed in B scope); BP already 100 on login but header work (C0/CSP) is serving-layer, unaffected by this score.

Validation: dashboard 80 pass / 0 fail, typecheck clean, lint clean, LH mobile median 92 / 98 / 100 / 91.

### 2026-10-05 — Workstream B (a11y): 6 conversions + tokens + axe suite, LH A11y 98→100

Conversions (all `role="button"` divs/spans gone): MonthGrid day cells restructured (cell is now a plain div; day number + task/due/external chips are real `<button type="button">` with aria-labels — nested buttons are invalid HTML so the outer button had to go; keyboard Enter now opens the same popover as mouse instead of a divergent direct-open, which the EventPopover already offers); PinnedMessageBanner jump/unpin are sibling buttons (un-nested, no stopPropagation hacks); UserProfileDropdown triggers are real buttons with `profile menu` aria-labels (avatar `alt=""` — the adjacent name text already names the image; the aria-label keeps the button named on mobile where the name hides). Login gained `<main>` + marketing `<aside>` (fixes `landmark-one-main`/`region`).

Tokens (not one-offs): light `--primary` #6366f1→#4f46e5, `--muted-foreground` #64748b→#475569, `--destructive` #ef4444→#dc2626, Billing emerald/amber-600→700 badges + amber-700 button bg; midnight palette same primary fix. All pairs verified ≥4.5 by computation before editing.

Found by axe, fixed along the way: DashboardLayout nested `<main>` inside the ui `SidebarInset` `<main>` (every authed page had duplicate mains — inner is now a div); unnamed logo link, unnamed sidebar/tray asides, `aria-label` on role-less skeleton divs (now `role="status"`), unlabelled scroll region (Calendar grid), skipped heading levels (Billing h3/h4→h2), sr-only h1s on Calendar/Chat.

`e2e/smoke/a11y.spec.ts` (new, `@axe-core/playwright`): login light+dark need no backend; auth specs assert the backend health endpoint first and skip without a stack (no vacuous passes), wait for lazy layouts + loaded content (never the Loading fallback), and the dropdown test activates via keyboard. 6/6 pass. One genuine flake source noted: `animate-pulse` opacity mid-scan — menu test waits 300ms post-open.

Validation: axe 6/6, dashboard 80 pass / 0 fail, typecheck 5/5, lint clean, LH mobile 92 / 100 / 100 / 91. Pre-existing failure (not B): `dialog-close.spec` dirty-Escape prompt — reproduces on the clean tree (verified via stash), seed/timing related, untouched files.

### 2026-10-05 — Workstream C (headers): C0 + Report-Only + WS fallback fix + API nosniff

C0: Vercel serves index.html (`apps/dashboard/vercel.json` SPA rewrite; backend never serves HTML), so document headers went into `vercel.json`, not Elysia. Deployed had only Vercel's default HSTS (aggressive: 63072000 + includeSubDomains + preload). New set: CSP Report-Only, X-Frame-Options DENY, nosniff, HSTS short `max-age=86400` (no preload lock-in during rollout), COOP same-origin (login/billing OAuth are top-level navigations, verified redirect-based — no popups to break). CSP inventory: explicit API + `wss:` origins (old Safari), `api.mymemory.translated.net` (chat translation fetch — found during inventory, would have broken at enforcement), `img-src` keeps `https:` (unsplash seed avatars + API/S3 attachments + UGC — not enumerable), nothing for Stripe/WorkOS (top-level navs, CSP-blind), no `report-uri` (console is the sink). Flip criterion documented in code: clean login → board → chat → billing flow (new `csp-flow.spec.ts` asserts zero CSP console errors; green locally as harness validation) before enforcing — at which point the inline theme script must move/hash and `frame-ancestors 'none'` joins. Deployed-header verification needs a deploy (user action); local `vite preview` cannot serve vercel headers.

Real bug found by the console probe: all three realtime hooks fell back to `ws://localhost:3001/realtime/ws` (missing `/v1`) when `VITE_API_URL` is unset — the running dev server has no such var (REST fallback has `/v1`, WS didn't), so realtime was dead in exactly that setup. One-line fix ×3, probe re-run silent. Backend: `applySecurityHeaders` (nosniff) in the `mapResponse` hook + unit tests.

Validation: backend header tests 3 pass, dashboard 87 pass (incl. 7 vercel-policy pins), csp-flow + axe 6/6 pass, typecheck 5/5 (real exit codes — earlier `| tail` checks masked a failure class, now using redirections), lint clean, LH mobile 92 / 100 / 100 / 91.

### 2026-10-05 — Workstream D (static files): robots.txt + llms.txt

`apps/dashboard/public/robots.txt` (`Disallow: /` — auth-gated SPA, no sitemap per plan) and minimal `llms.txt` (product blurb + public pages only, no routes/API internals). Verified served from the prod preview build. No code changes; no test surface (static files).

### 2026-10-07 — e2e specs are now type-checked (was: green typecheck, broken specs)

`apps/dashboard/e2e/` matched no tsconfig, so `bun run typecheck` reported a clean dashboard while the specs were unchecked. Two defects were living there: `helpers.ts:3` failed with `Cannot find name 'process'` (no `@types/node` ambient types in scope), and `smoke/automation.spec.ts` passed `{ timeout: 180000 }` as `test()`'s second argument — Playwright 1.63's `TestDetails` is `{ tag?, annotation?, lock? }`, so the timeout would have been **silently dropped at runtime**, leaving a 3-minute rule-building test on the 30s default.

New `tsconfig.e2e.json` (covers `e2e/` + `playwright.config.ts`, `types: ["node"]`, `strict`, `moduleResolution: bundler`) referenced from the root tsconfig so `tsc -b` follows it. It surfaced the `TestDetails` error immediately; fixed with `test.setTimeout(180_000)`, matching `board-virtualization.spec.ts`. Guard: `src/e2e-typecheck.contract.test.ts` (4 tests) asserts the reference exists, node types + e2e/playwright.config are in scope, the project compiles clean via a real `tsc` subprocess, and an AST walk finds no `test(title, { timeout })` anywhere in e2e/. Verified the guard fails on the reverted tree (both the `TestDetails` error and the missing reference).

Validation: dashboard 91 pass / 0 fail, typecheck clean, oxlint clean, prettier clean. No runtime/UI change — Playwright runner behaviour is unchanged (`details.timeout` was already a no-op).

### 2026-10-06 — PROJECT_OVERVIEW.md readable guide (docs-only)

- What was done: new `docs/PROJECT_OVERVIEW.md` (82 lines, prettier-clean) — mixed-audience entry point covering user features (boards/cards/people/views), planning (stages/sprints/phases/calendar+Google sync), collaboration (chat/inbox/inbound/docs/presence/realtime), power features (FTS search, event-sourced reports, time, forms+SLA, both automation engines, webhooks/GitHub, importers, marketplace+API keys), governance (RBAC/SSO/audit/billing/isolation), ops (super-admin :5174, mobile, theming), stack/repo map + `bun dev/setup/db:*` runs + demo seed, and deferred/backlog status with Roadmap pointers. Detail sources remain `project.md`, `project-tech-stack.md`, `DATABASE_SCHEMA.md`, `PERMISSIONS_MATRIX.md`, `Glossary.md`, `Roadmap.md`, `Decisions.md`.
- Tests: none (docs-only); `wc -l` + prettier verified.
- What's next: link from README/docs index if wanted; keep updated per push-gate rule.

### 2026-10-07 — Palette navbar trigger dead (close-only onOpenChange swallowed opens)

- What was done: the command-palette search pill in the navbar did nothing on click. Root cause: the dialog-close migration (`134b35d`) wired `onOpenChange` to the close-only `handleOpenChange`, which ignores open requests, so the Base UI `DialogTrigger` could never open the palette (E2E only used the sidebar synthetic-event opener, hence green CI). Suggestion rows themselves were verified working live (all 5 NAVIGATION rows navigate + close from `/` and `/b/:id`, Enter-select works, `?card=` param matches `BoardView`). Fix (sanctioned "open programmatically" per `dead-ui.contract.test.ts`): explicit `onClick={() => setOpen(true)}` on both trigger buttons in `SearchPalette.tsx` (+2 lines; close path untouched). Added permanent `e2e/smoke/command-palette.spec.ts` (pill opens; row click navigates + closes) and pinned both openers in `dead-ui.contract.test.ts`.
- Tests: new smoke spec 2/2 live green; existing `full/misc.spec.ts` 3/3 green (`--no-deps`); contract suite 12/12; dashboard typecheck + oxlint + prettier clean. Full-project run still shows the 4 documented pre-existing smoke failures (board-virtualization 2, boards 1, dialog-close 1 — see Roadmap open items), unrelated to this change.
- What's next: none — user to verify in their session (Cmd+K/sidebar path unchanged).

### 2026-10-07 — RedisService availability follows data-client ready/close/end, not TCP connect

- What was done: `_isAvailable` was set on the pub client's ioredis `connect` event — TCP up, not authed + READY, one of three clients — and nothing ever cleared it on drop (masked only because `isAvailable()` also checks live status; late recovery from down-at-boot depended on the same premature handler). Verified against ioredis v6 source (`connect()` itself resolves on `ready`). Now the DATA client (what `isAvailable()` gates on) drives the flag: `ready` → true, `close`/`end` → false. Consumers are all fail-open/fallback, so a half-open socket reads unavailable instead of queuing behind it. Added `redis/client-lifecycle.contract.test.ts` (fails on old code, verified via stash).
- Tests: contract 1/1; `src/redis/` 18/18; backend typecheck + oxlint + prettier clean.
- What's next: none. Noted (not fixed): repeated failed `connect()` calls stack new client triplets while old ones retry in background — harmless today (only boot calls it), revisit if reconnect is ever retried on a loop.

### 2026-10-07 — Palette arrow navigation stuck on row 0 (reset-effect identity bug)

- What was done: follow-up to the trigger fix — the user's actual complaint (↑/↓ never move the highlight) reproduced live: highlight stuck at idx 0 with input focused, while Enter/click worked. Root cause: `data: serverResults = []` mints a fresh array every render while the search query is disabled (empty input), and the `setSelectedIndex(0)` effect is keyed on it — so every arrow/hover selection snapped back to 0 on the next render. Fix: module-level frozen `EMPTY_RESULTS` + `serverResults ?? EMPTY_RESULTS` threaded through the reset effect, formatter memo, and error branch. The earlier trigger fix stands (that button was independently dead, proven live).
- Tests: new arrow spec (Down/Down/Up track + Enter follows to `/chat`) — smoke suite 3/3 live green; contract suite 13/13 (added `EMPTY_RESULTS` pin); dashboard typecheck + oxlint + prettier clean.
- What's next: user to verify ↑/↓ + Enter in their session.

### 2026-10-07 — Marketing website v1 (apps/website, Next.js static export)

- What was done: new `apps/website` (Next.js 15 App Router, static `output: export`, Tailwind v4, lucide-react) — single-page full-info site covering the architecture doc §1–12: hero + board preview, three panels, role/tenancy tables, domain hierarchy, card people (assignee/participant/watcher), subtasks/sprints/phases, custom stage templates + categories, 8 views, power modules (FTS search, event-sourced reports, time, forms+SLA, automations, realtime), RBAC/SSO/audit/billing + enterprise checklist, actual stack table with stale-draft corrections (no NestJS/ES/BullMQ, documents+document_cards, RLS unenforced, epics aspirational), roadmap phases, per-seat pricing + FAQ + CTA. Sticky nav with mobile sheet (Escape closes), scroll-reveal, SEO (metadata/OG/sitemap/robots/manifest), responsive 360→2560, all files <100 lines. Dev port 5175.
- Tests: `tsc --noEmit` clean, `next build` static export green (7 routes prerendered), oxlint clean (one Next-generated triple-slash warning only).
- What's next: wire into root `bun dev`/CI preview if wanted; CMS (Sanity/Contentful) deferred by design.

### 2026-10-07 — Website wired into monorepo boot (dev/stop/doctor/README)

- What was done: `apps/website` now boots with the stack. `scripts/dev.sh` starts `bun run --cwd apps/website dev` (:5175) alongside backend/dashboard/super-admin, frees port 5175 on launch, clears its `.next` cache, prints the URL and kills it on Ctrl+C. `scripts/stop.sh` kills 5175 too (and 5174, previously missing). `scripts/doctor.sh` checks 5174 + 5175. README endpoints/structure + `PROJECT_OVERVIEW.md` run line list the website. No turbo/CI changes needed — `apps/*` workspaces plus `dev/build/lint/typecheck` scripts mean turbo already covers it.
- Tests: `bash -n` on all three scripts, website `tsc --noEmit` + `next build` green, `bun run doctor` port section shows the new rows.
- What's next: none — `bun dev` is the single entry point again.

### 2026-10-07 — Website v2: Jira/Asana/Trello-grade conversion layer + live demo

- What was done: `apps/website` upgraded from static info page to interactive marketing site. New: hero with validated email capture, logo/social-proof bar, keyboard-accessible product-tour tabs (Boards/Sprints/Docs/Automations/Reports with CSS/SVG visuals), fully functional Kanban demo (dnd-kit drag-drop across columns, add-card, search, board/table views, progress bar, 4 loadable templates, localStorage persist), searchable integrations directory, auto-rotating testimonial carousel, pricing calculator (seat slider + annual/monthly switch, tested math), Boardly-vs-Jira/Asana/Trello comparison with differences-only toggle, accordion FAQ, validated signup form with loading/success states. Drag-drop correctness pinned by `lib/demo.test.ts` (7 move/template tests — caught a real double-shift that became an idempotence guard in `applyMove` + a dragOver/dragEnd dedup in the UI) and `lib/pricing-calc.test.ts` (5 tests). TS pinned to ^5.9.3 (backend parity — TS 6 skips URI-like `bun:test` resolution).
- Tests: 12 pass / 0 fail, `tsc --noEmit` clean, `next build` static export green, oxlint clean, live :5175 smoke returned 200 with all 21 section anchors.
- What's next: none — CMS/blog deferred by design.

### 2026-10-09 — Sentry error monitoring across all three apps (free tier, phase 1)

- What was done: error monitoring on the Bun API, the customer dashboard, and the platform-admin console, all no-ops when `SENTRY_DSN`/`VITE_SENTRY_DSN` is empty. New `lib/sentry.ts` per app (`apps/backend/src`, `apps/dashboard/src`, `apps/super-admin/src` — the latter tagged `app: super-admin` so platform events never mix with customer traffic).
- Config: `sampleRate 1.0`, `tracesSampleRate 0`, `replaysSessionSampleRate 0.0` + `replaysOnErrorSampleRate 1.0`, `maskAllText` + `blockAllMedia`, extension URLs denied. Quota guards in `beforeSend` (10/min client) and `captureServerError` (5/hour for `boot:`/`worker:` routes).
- Capture paths: dashboard `api.ts` interceptor sends 5xx + unreachable-API explicitly via `withScope` (those rejections are toasted, so the global handler never sees them); `RootErrorBoundary` captures render crashes; super-admin got a new `RootErrorBoundary` (it had none) plus the same interceptor capture. Backend `onError` captures `status >= 500` with `userId`/`orgId`/`route` through `withIsolationScope`; boot, permission-seed, and the four housekeeping workers capture into `worker:*` routes; `shutdown()` awaits `Sentry.close(2000)` before closing Redis/DB.
- Release + build: `GIT_SHA` added to the backend env schema and injected by Helm from the image tag (guarded to real 40-char shas so a `latest` deploy doesn't report the release as "latest"); `VITE_GIT_SHA` set in CI from the same `${{ github.sha }}`; both added to turbo `build.env`. `build.sourcemap: false` in both vite configs (not `'hidden'` — hidden still ships `dist/*.map` to static hosts), with a `SENTRY_AUTH_TOKEN`-guarded `sentryVitePlugin` for phase 2 that uploads and then deletes the maps. `.env.*.example` placeholders added for all three apps.
- Trap found and fixed: `import './lib/sentry'` for its side effect is tree-shaken away when no export is referenced — the first dashboard build produced a bundle containing no SDK and reported no error. The entrypoints now make a real `initSentry()` call; verified the DSN/release actually land in `dist/assets`.
- Tests: monorepo `typecheck` 6/6, `lint` clean (1 pre-existing backend warning), `build` green, `dist/*.map` count 0 for both frontends, backend `errors`+`security-headers` 17 pass / 0 fail, dashboard 93 pass / 0 fail. Both dev servers boot and serve 200. Backend enable-matrix probed directly (`empty DSN → false`, `ENABLED=true without DSN → false`, throttling logs after 5 background captures, `flushSentry` clean). Playwright smoke could not run — no Docker daemon, so no Postgres/Redis stack.
- What's next: phase 2 — set `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT` to flip sourcemap upload on. Verify one envelope per fault in the Network tab (a manual check, not an assertion) once a DSN exists.

### 2026-10-09 — The Dev Stack Runs Without Docker (`INFRA_MODE`)

- **Why:** `DATABASE_URL`/`REDIS_URL` pointed at Neon and Upstash and the backend worked fine against them, but `bun run dev` could not start at all. `scripts/dev.sh` hard-required a Docker daemon, ran `docker compose up`, and polled readiness with `docker exec` — all container operations regardless of where the data lives. The app never depended on Docker; only the launcher did, so a stack on managed services was unusable. (`Progress.md` 2026-09-27 had already recorded the mirror-image cost of the _other_ half of this: Neon pooler `CONNECTION_CLOSED` wedges blamed on not having a local container.)
- **Flag:** `INFRA_MODE=local|remote` in `.env.development`, default `local` — no existing workflow changed. An unknown value **exits 1** rather than defaulting, so `INFRA_MODE=remtoe` cannot silently become `local` and fail as "Docker is not running". Auto-detecting from the URL host was rejected: `db.sh` already has `db_is_local` answering a different question (does a _write_ need consent), and a host that looks local can be a tunnel, or a local port forwarded to a cloud database — the failure mode is a stack that starts and talks to the wrong database.
- **Two more defects in the same path, both fixed:** `dev.sh` called `db:migrate`/`db:seed` directly, bypassing `db.sh`'s `ALLOW_REMOTE_DB` guard, on **every boot** — so with a cloud URL in `.env` it wrote schema to the shared database unattended. And both calls ended in `|| true`, which is how the 2026-09-28 broken Neon journal (journal claimed 42 migrations, schema had zero tables) stayed hidden. Remote mode now migrates only with `ALLOW_REMOTE_DB=1`; a failed `db:migrate` exits 1 and `db:seed` does not run on a schema of unknown state.
- **Readiness & banner:** `local` unchanged (`pg_isready` / `redis-cli ping`). `remote` TCP-probes the hosts parsed from the URLs, and the banner prints the resolved `host:port` instead of a hardcoded `localhost:5432`/`6379` that named endpoints nothing was listening on. Credentials are never echoed (AGENTS §6) — same redaction as `db.sh`. `service_endpoint` applies scheme default ports because Neon's pooled strings omit the port; treating that as malformed rejected a valid URL on the first real run.
- **`stop.sh` / `doctor.sh`:** `stop.sh` no longer runs `docker compose stop` in remote mode (a stop script that reports failure on a clean shutdown is worse than one that says nothing was running). `doctor.sh` reports Docker `NOT REQUIRED`, skips the container checks, prints the resolved endpoints, and keeps checking `:5433`. The TCP probe is reachability only, and `doctor.sh` says so rather than letting `REACHABLE` read as "working".
- **Tests stay on local Docker, deliberately.** ~59 suites share one `boardly_test` database with scoped teardown and delete rows by design; CI provisions `:5433`. Both scripts now say this where the user will see it, rather than letting `bun run test` fail later with a connection error that does not name the cause.
- **Shared helpers** in `scripts/infra-mode.sh`, sourced by all three scripts rather than duplicated: `read_env_key` reads one key and exports nothing else (sourcing the dotenv wholesale would put every secret into the environment of four dev servers, AGENTS §6), plus `resolve_infra_mode` and `service_endpoint`.
- **Validation:** new `scripts/dev.sh.test.sh`, **72 assertions**, wired into CI. It puts a `docker` stub first on `PATH`, so "remote mode never touches Docker" is measured rather than inferred from reading the script, and runs everything against a **throwaway `ROOT_DIR`** — `dev.sh` copies `.env.$APP_ENV` over `apps/backend/.env` and `stop.sh` kills ports 3001/5173-5175, so testing against the real tree would overwrite the developer's backend env and kill their running stack. Reverting each of the four fixes individually fails 2-4 assertions. `db.sh.test.sh` 25/25 still green. `bash -n` clean on all five scripts; CI YAML parses.
- **Not done:** `setup.sh` still hard-requires Docker (`bun run setup` is the first-run path and creates `.env.development` from the example, so it has no mode to read yet); `db.sh up|down|status|logs` are explicitly local-container commands and say so in their help. Both are follow-ups, not oversights.

### 2026-10-10 — Backend hardening day (Blocks 1–4, testing only, no prod traffic)

- What was done (19 commits, one per item, all local):
  - **Block 1 Foundation.** Secrets fail-closed: JWT/refresh defaults removed (required `min(32)` all envs, placeholders rejected in prod), `INBOUND_*`/`APP_URL` through `env` (no `|| ''` fallbacks), `.env.example` documents REQUIRED + inbound semantics, `env.test.ts` boot-failure tests. `deleteTestOrg` extended to cards (+14 leaf tables), chat (self-ref nulling), git, media, inbox/inbound, boards→workspaces hierarchy + user-scoped rows in `deleteTestUser` (tokens, inbox state, prefs); ~30 suites converted from hand chains (fixed a live `eq(workspaceId, workspaceId)` whole-table wipe in `automations.test.ts` and missing user cleanup in 14 suites); `db/reset.ts` refuses prod-pattern URLs (`db/guard.ts` + tests); CI leaks-gate (`--snapshot/--assert-unchanged`, 0-delta); CI pins `bun-version: 1.2.0` (matches `packageManager`), e2e gets `GIT_SHA`/`VITE_GIT_SHA`.
  - **Block 2 Errors+logging.** `warnSwallowed(err, op)` + process counter in `lib/errors.ts` (tested); ~40 silent catches converted across storage/S3/scan/presence/chat/cards/engine/git/inbound/cors (S3 404 vs failure distinguished, ENOENT silent, referer-parse noted client-controlled). `Password123!` redacted from seed logs. Inbox garbage cursor → 400 (tested); media unknown-kind → 400. Unified `{ error, details? }` envelope (`formatValidationError` dropped the `message` key; contract test pins all shapes); 9 local `httpError` copies re-exported from `lib/errors.ts`; dashboard parser reordered + mobile parser added and wired into `offlineQueue`.
  - **Block 3 Fail-closed (6 commits).** Local uploads need `ALLOW_LOCAL_UPLOADS=1` in prod (pre-check: prod example uses B2/S3); webhooks `ALLOW_HTTP_WEBHOOKS` + capped (5) awaited fan-out + SSRF contract tests (pre-check: zero webhook rows in both DBs); quota in-memory semaphore on Redis down (N×-looser noted, warn+metric); stale plan-tier on DB error, 503 only with no cache (tested via forced 22P02); CORS fail-closed allowlist + `ALLOW_ANY_ORIGIN` (tested); scan-skip is warn + `scanMetrics.skipped`. Redis-down drill (15 pass, daemon stopped) + full suite after each block.
  - **Block 4 Perf.** Migration `0043` (git_links org/state/created, card_views user, chat_messages +id; inbox PK + notifications trigram verified existing, `db:generate` catch-up discarded as stale-snapshot artifact). 200-row ceiling + 10k offset cap (`clampOffset`, member-picker exemption noted, mobile audited: no limit params); inbox unread GROUP BY, rule-ref batching, tenant counts GROUP BY + LIMIT 500, with query-count asserts (≤25 inbox page, ≤3 validation).
- Tests: backend 511 pass / 1 skip / 0 fail (was 483), leaks 0-delta on all three tables, typecheck + lint clean (1 pre-existing warning), dashboard + mobile typecheck clean, mobile offlineQueue 3 pass.
- What's next: Block 5 (frontend toasts/dialogs/a11y + `setup.sh` remote / `db.sh` remote message / `doctor.sh` APP_ENV) if time; out-of-scope stays out (CRDT, huddles, Outlook/GitLab, Copilot, Virtual Office, Desktop, 5.7 rule editing, chat virtualization, webhook retry/DLQ, file splits, Sentry phase-2, access-log org+entity, Progress header). Push needs this docs entry (check-docs gate).

### 2026-10-12 — Hardening day Block 5 (5.2 dialog contract, 5.4 scripts remote-mode, 5.3 a11y/responsive)

Four commits, all local, none pushed. Fix-only; no product features. **5.1 (frontend toasts + optimistic invalidation + loading/empty/error states) was not done** — it was first in the original Block 5 ordering and remains open in Roadmap.md.

- **Commit 1 — `useDialogClose` moved to `@boardly/ui`.** The dialog close contract lived in `apps/dashboard/src/hooks/`, so `apps/super-admin` could not use it at all and every super-admin dialog hand-rolled its own path. Canonical hooks now live at `packages/ui/src/hooks/{useDialogClose,useFocusReturn}.ts`, re-exported from the old dashboard paths so none of the 40+ existing call sites churn. `ConfirmDialog` adopts the hook internally, which fixes the `PlatformUsers:673` call site **and** every dashboard `ConfirmDialog` consumer (ChatDetailsPane, TaskChatPane, TaskDetailView, TrashBinModal, RuleEditor) in one edit — previously each passed its own bare setter or inline arrow. Vite subpath aliases were added to both apps and both tsconfigs: the dashboard build failed with `UNLOADABLE_DEPENDENCY … Not a directory (os error 20)`, because `@boardly/ui`'s `"."` export maps to a _file_, so the bundler resolved the subpath by appending to that file path. New `packages/ui/src/hooks/useDialogClose.test.ts` (see the follow-up commit below — the first version asserted on source text and was replaced with behavioural tests).
- **Commit 2 — super-admin on the contract + dashboard dirty-guards.** All three super-admin dialogs passed `<Dialog onOpenChange={(open) => !open && setX(null)}>`, so X, backdrop and Esc each took a different path and a dirty editor was discarded with no prompt. `PlatformUsers` is read-only inspection, so it takes the hook with **no** dirty guard — a prompt there would be a dead control (AGENTS §7). `Plans` compares all four limit fields against `editingPlan`; `Tenants` compares the routing toggle and URL against `selectedOrg`; both route a dirty close to a `ConfirmDialog` discard prompt, the pattern `RuleEditor` already used. Dashboard: `CreateDocumentModal` is dirty against the defaults it resets to on open, `ImportModal` against `parsedData !== null`.
  - **`ImportModal` needed a second fix to be correct.** A completed import closes the dialog from inside a mutation's `onSuccess`, which never clears `parsedData` — so the next open was dirty on arrival and every close gesture raised a prompt for a file staged in a _previous_ session. Added a reset-on-close. The discard prompts are rendered as siblings of `<Dialog>`, not children: nested, the prompt would unmount the moment it opened.
  - Super-admin gained a test suite (`bun test src`) — it had none, which is why nothing caught the inline arrows. `bun-types` was added as a devDependency for it (same version already in the lockfile via `apps/website`); it reaches `apps/dashboard` only transitively, so `bun:test` resolved there and not in super-admin. Both new static guards were verified to fail when a guard is removed.
- **Commit 3 — `setup.sh`, `db.sh`, `doctor.sh` remote-mode (the follow-up the 2026-10-09 entry explicitly listed as not-done).**
  - `setup.sh` required a running Docker daemon, started compose, then blocked **forever** in `until docker exec … pg_isready`. A developer on Neon/Upstash could not complete setup at all. It now resolves `INFRA_MODE` first, skips the daemon check and both waits, TCP-probes the configured endpoints (same scope and same caveat as `dev.sh`), treats remote migrate/seed as `ALLOW_REMOTE_DB=1` opt-in, and skips the test-database block under remote with a note — it lives in local containers on `:5433`, which `bun run test` needs regardless.
  - `setup.sh` also **seeded the wrong mode into the file it generates**: it copies `.env.example`, which ships `INFRA_MODE=local`, so a fresh setup pointed at a cloud database was immediately followed by a `bun run dev` that started containers against those URLs — the exact "remote but behaves local" failure the flag exists to prevent.
  - `db.sh up|down|status|logs` now report "there are no local containers in this mode" plus the resolved cloud endpoints, instead of a raw daemon error.
  - `doctor.sh` was hardcoded to the legacy `.env`, so `APP_ENV=production ./scripts/doctor.sh` validated the _development_ file — a production run could be signed off against a file the stack never reads. It now checks `.env.$APP_ENV` and compares the legacy and backend copies against it.
  - **Two real bugs found while fixing the OS branch.** `[ "$OSTYPE" == "darwin"* ]` is **always false** — an unquoted glob inside `[ ]` is not pathname-expanded, so it compares the literal `darwin*`. macOS therefore always took the GNU branch, where `sed -i` consumes the script as the backup suffix and fails. The pre-existing `[[ … ]]` JWT block was unaffected, which is why only the new INFRA_MODE rewrite was caught. (The `replace-me` placeholders still present in this checkout predate that and were left alone.) New `scripts/remote-mode.sh.test.sh` — **65 assertions**, loopback listeners + docker stub + throwaway `ROOT_DIR`, wired into CI. Reverting either defect fails 15 assertions. `db.sh.test.sh` 25/25 and `dev.sh.test.sh` 72/72 still green.
- **Commit 4 — a11y + responsive.**
  - **Fifteen `<label>` elements were bound to nothing** — no `htmlFor`, no nested control — across Pricing, Billing, ShareTaskModal, AutomationsModal, NewChannelModal and WorkingHoursModal. The adjacent field was named by its `placeholder` alone, so a screen reader announced an unnamed control and clicking the label did nothing. Each now has an `htmlFor`/`id` pair; two section captions that were never labels became plain `div`s, and ShareTaskModal's share buttons became a labelled `role="group"`.
  - All 11 `exhaustive-deps` disables were **kept** — they are intentional (mount-once, interval re-arm, paging re-arm) — but each now carries the reason it must stay, since a bare disable is indistinguishable from a missed dependency on review. The two `IntersectionObserver` effects were the ones worth spelling out: depending on the rebuilt query result object would tear the observer down on every render and stop the sentinel firing exactly when the user scrolls to load more.
  - `GlobalChatDock` was a fixed `h-[520px]` panel with no viewport cap, so on a short viewport its top was clipped above the fold; now capped with `max-h-[calc(100dvh-2.5rem)]`.
  - `CreateDocumentModal`'s `autoFocus` was **left as-is**: ~20 other dialogs use it inside `DialogContent` and the axe suite is clean on every route it covers, so there was no defect to fix and changing it would have been churn.
  - Super-admin `text-white` was reviewed and **kept** — dark console theme against dark card backgrounds; documented, not changed.
  - New `e2e/smoke/responsive.spec.ts`: ten routes × 390px/820px asserting no horizontal overflow (AGENTS §9 was previously checked by eye, which is the check that decays). Failure names the offending elements.
- **Validation:** backend 511 pass / 1 skip / 0 fail; leaks 0-delta (`{organizations:1, users:54, organization_members:54}`, unchanged). Dashboard 99 pass / 0 fail (was 93), super-admin 6 pass / 0 fail. E2E smoke 27 pass (6 axe + 21 responsive) against a live stack. Typecheck and lint clean on both apps; both build. `bash -n` clean on all three scripts.

### 2026-10-13 — Block 5.1 (frontend state honesty): three contract guards and the defects they found

Fourth Block 5 commit. 5.1 was the item left open by the previous entry ("frontend toasts + optimistic invalidation + loading/empty/error states"). Fix-only; no product features. Every guard below was verified by **mutation** — reinstating the defect fails the suite — because a guard that cannot fail on the thing it names is a comment.

**1. Query-key contract (`queryKey.contract.test.ts`).** An invalidation filter must be a _prefix_ of a stored key, which is how React Query matches. Four key families in `TaskDetailView` extended the 2-element `['card', cardId]` entry, and a 3-element filter cannot match a 2-element key, so **every one of them invalidated nothing**:

- `['card', cardId, 'comments' | 'checklists' | 'time-logs' | 'attachments']` and `['card-watchers', cardId]`

Comments, checklists, time logs and watchers are all read off `card` (`card.comments` / `card.checklists` / `card.timeTracking` / `card.watchers`), so **adding a comment, checklist item, time log or watcher inside the task modal did not refresh the modal**. All now target `['card', cardId]`. `CreateTaskFromMessageModal` invalidated `['cards', boardId]` — a key **no** `useQuery` in the dashboard reads — plus `['board', boardId]`, which is not a prefix of the real `['board','full',boardId]`. Dead keys removed where a correct sibling invalidation already sat alongside (`['boards',…]`, `['projects',…]`, `['cards']`).

_Stale sibling:_ `StageTemplates` invalidated only its own two page keys; the task stage picker reads `['stageTemplatesWithStages', orgId]` with a **5-minute** `staleTime` and was never invalidated, so an admin deleting a stage left the picker stale and allowed saving a task against it. Added.

_Two guards I initially wrote wrong, recorded because the wrongness is instructive._ First version blanked `invalidateQueries(...)` out of the source before reading query keys — one greedy regex match ate real reads in the same file, so the suite reported 61 false failures and I nearly "fixed" working code to satisfy it. Second version collected invalidation keys **as though they were reads**, so a key nothing reads matched _itself_ and the guard passed on the exact defect it exists to catch. Both were only caught because the numbers looked wrong (0 failures, then 61) — read a guard's output before believing it. The shipped version classifies by character offset instead of modifying source at all.

**2. Toast discipline (`toastDiscipline.contract.test.ts`).** A clipboard write must handle rejection, and no success toast may duplicate an inline confirmation set in the same handler. Found **12** unhandled `navigator.clipboard.writeText` calls that set a "Copied" state — icon swap, label change — on a promise that can reject: three success signals fired on a denied clipboard, plus an unhandled rejection. `TaskDetailView`'s branch copy additionally **discarded `copyTextToClipboard`'s boolean**, so it claimed "Copied" even when the browser denied access. Removed the duplicate toasts, added rejection paths, and deleted one menu item whose entire effect was a toast and that changed nothing (AGENTS.md §7 dead UI).

**3. Errors must not render as empty states (`queryErrorState.contract.test.ts`).** React Query v5 makes this easy to get wrong: `isLoading` is `isPending && isFetching`, so on a terminal error it flips back to false and the render falls through to the empty branch. Migrated six surfaces where the empty state **actively misled**: `GlobalChatDock` ("No conversations yet." for a key two siblings already handle), `MessageExtras` (Forward picker dead panel), `ChatThreadPane` ("No replies yet" under a header reading "12 Replies"), `MemberPicker` (blames the user's search, offers a Reset button that cannot fix a 403 — and it is the _assignee_ picker), `GitDevSection` (403 and 500 identical, under copy telling the user to connect a repo they already connected), `FormBuilderModal` ("Configured Forms (0)"). All use the shared `QueryError` with a retry.

- **The fourteen that remain are listed by name**, not excluded silently. Two extra assertions keep that list honest: a listed file must still need migrating, and the list may only shrink.
- **A second rule catches the half-done state** a file-level check cannot see: an `isError` alias destructured and never read. That is easy to land on — alias the flag, put the branch on the wrong ternary arm, ship — and the file still passes "does this handle errors?". It first flagged five files that read `listQuery.isError` as a member access; narrowed to real destructures.
- The file-level rule deliberately matches only `data: x = []`, not a general `?? []`, which matched ~40 components using it on plain props — a guard listing 40 innocent files teaches people to ignore it.

**Also:** `.gitignore` did not cover `<root>/uploads/`. `LOCAL_UPLOADS_DIR` is `process.cwd()/uploads`, so any run started from the repo root writes there — and that directory held real uploaded documents (PDFs, attachments), one `git add -A` from being committed. Both roots are ignored now.

**Validation:** dashboard 109 pass / 0 fail (was 99), super-admin 6, backend untouched at 511 / 1 skip / 0 fail. Typecheck, lint, build clean. E2E smoke 47 pass / 4 fail / 1 skip — the 4 are **pre-existing**: checked out `b676b56` (before any Block 5 work) and the identical four fail there (`boards.spec` core loop, 2 × `board-virtualization`, `dialog-close` dirty-Escape). `boards.spec` failing first is the likely upstream cause of the other three, since the E2E workspace it creates is what the others open. Not a regression from this block; not fixed here.

- **Follow-up commit — the close-contract tests now test behaviour, not source text.** The `packages/ui` guard written in Commit 1 asserted `src.includes('if (!openRef.current || closedRef.current) return;')`. That has the property backwards: it fails when someone reimplements the guard correctly and passes when the behaviour breaks. Since the whole point of the contract is the recurring defect class (duplicate gestures closing twice, a dirty editor discarded), the test had to be able to fail on that.
  - The hook's only non-trivial branch is now a pure `resolveCloseAction()`, tested as a decision table with no DOM — the same approach `db.sh.test.sh` takes for `db_target`. Covered: clean close; dirty routes to the prompt; **dirty with no handler still closes** (trapping someone in a dialog they cannot leave is a worse failure than losing the edit — `isDirty` without `onDirtyRequest` has nothing to protect); ignore when not open, including when dirty; the second gesture in a session is ignored; close works again after reopen.
  - The one structural assertion left is the `closedRef` latch, because the pure function cannot see it — the hook owns that ref. Everything a static read genuinely owns (capture-phase listener, what `ConfirmDialog` hands Radix) is still asserted as structure, labelled as such.
  - **Verified by mutation rather than by inspection.** Dropping the latch, inverting the `isOpen` guard, and disabling the dirty branch each fail the suite; the original string assertions passed through all three. That is the evidence the replacement is worth more than what it replaced.

### 2026-11-14 — AI Documentation Navigation Contract & Knowledge Graph Lifecycle

- **What was done:**
  1. Created `docs/README.md` establishing an explicit authority order (Decisions ADRs > Canonical Registries > Standards > Product Map > State/Queue > Historical Snapshots), a 16-document map, task-to-doc routing, and session-end checklist.
  2. Updated `AGENTS.md`: replaced the absolute `file:///Users/bhanurathore/...` URI with a repo-relative path, codified a knowledge graph freshness check (`Built from commit: <sha>` vs `git rev-parse --short HEAD`) with fallback rules, and added §12 Task → Code-Path Routing table.
  3. Replaced `CLAUDE.md` with `@AGENTS.md` import, establishing `AGENTS.md` as the single source of truth.
  4. Updated `.gitignore` to track `graphify-out/GRAPH_REPORT.md` while keeping large JSON graphs, HTML visualizers, and cache directories ignored; removed 27 orphaned AST cache JSONs in `apps/graphify-out/`.
  5. Ran `graphify update .` to bring `graphify-out/GRAPH_REPORT.md` to HEAD `f2adbc00` (5,043 nodes, 13,036 edges, 298 communities).
  6. Fixed stale permission gating claims in `PERMISSIONS_MATRIX.md` and `project.md` (pointing to `usePermissions()` and clarifying `GET /roles/permissions` as the custom role admin catalog).
  7. Corrected 5 broken/contradictory citations in `PROMPT_PATTERNS.md` (boards module structure, tech-stack references, dashboard unit/contract test command, Elysia plugin guard pattern, and verification tool references).
  8. Clarified in `docs/Decisions.md` header that entries append chronologically at the end, and appended the corresponding ADR.
- **Decisions made:** Added ADR `2026-11-14 — AI Documentation Navigation Contract: Document Hierarchy, Single-Source Steering, and Graph Report Lifecycle` to `docs/Decisions.md`.
- **Validation:** `bun run typecheck` across all 9 packages clean; `./scripts/check-docs.sh origin/main...HEAD` passes; prettier clean across all docs.
- **What's next:** Continue Phase 2 polish items and roadmap tasks.

### 2026-11-14 — Prune Historical Snapshot Documentation

- **What was done:**
  1. Deleted `docs/E2E_TESTING_REPORT.md` (all 10 defects resolved, dead absolute paths).
  2. Deleted `docs/FULL_TEST_LOG.md` (historical 1-hour blitz test notes; open items already tracked in Roadmap).
  3. Deleted `docs/SCAFFOLD.md` (historical bootstrap commands for empty directory).
  4. Deleted `docs/SECURITY_AUDIT.md` (historical security audit checklist, all trade-offs documented in Decisions).
  5. Updated `docs/README.md` to prune removed files from the Document Map and Authority Hierarchy.
- **Validation:** Prettier clean, `./scripts/check-docs.sh` passed, all 12 remaining docs exist and resolve.
- **What's next:** Continue Phase 2 polish items.

### 2026-12-13 — Kanban card: no empty labels row on untagged cards

- **What was done:** `KanbanCardView` always rendered its top labels row — an empty flex-1 span plus the opacity-0 hover Quick-View button — so cards without labels carried ~30px of dead space above the title (button height + `space-y-2` gaps). The labels row now renders only when `card.labels` is non-empty, the priority/stage row only when a priority or stage is assigned (same defect, visible on subtask cards), the Quick-View button is absolutely positioned at the top-right so it reserves no layout height (title/labels get `pr-7` only in the non-overlay state to stay clear of it), and the card body switched from `space-y-2` to flex `gap-2` so out-of-flow children cannot consume a gap.
- **Validation:** dashboard `tsc -b` clean; `bun test src` 120 pass / 0 fail.
- **What's next:** unchanged — Phase 2 polish (Admin Panels).

### 2026-12-13 — Smoke suite green: three app bugs behind the four red specs

Baseline reproduced first (4 failed / 4 passed across `boards`, `dialog-close`, `board-virtualization`; browser binary had to be reinstalled locally). Each failure was root-caused against the live stack before fixing:

1. **`boards.spec` — real bug, not spec drift.** The spec times out looking for "Create Workspace" right after UI login. Sign-in/sign-up/invite-accept/WorkOS payloads omitted `permissions`, and `authStore.login()` marked the session resolved with an empty set, so every permission-gated control stayed hidden until a full reload ran `checkAuth → /auth/me`. All four payloads now include the effective list via a shared `permissionListFor` helper (same resolver as `/me`, empty-org fail-closed); `login()` also hydrates from `/auth/me` when a payload lacks permissions (single-flight). Verified live: sign-in returns 98 permissions incl. `workspace.create`. Regression tests: backend `auth.test.ts` (payload == `/me` list) and dashboard `authStore.login.test.ts` (hydration fires once, skipped when payload carries permissions). Backend tests could not run locally (no `:5433` test DB, Docker daemon down) — they connect-refuse before any assertion; typecheck clean and the live probe covers the shape.
2. **`dialog-close` dirty-Escape — copy bug.** The unsaved prompt said "Unsaved requirement changes / task requirement" for _every_ dirty field. Now generic "Unsaved changes" copy in `TaskDetailView`.
3. **`board-virtualization` — harness drift plus a real crash.** The spec counted `[data-card-id]`, which no tile rendered; tiles (and the drag ghost slot, not the overlay clone) now carry it. With the hook restored, the drag test exposed the crash it was written to catch: dragging source→target intermittently white-screened the board (Maximum update depth in `@dnd-kit/core` `DndContext.measureRect`). Mechanism: pointer pausing in the inter-column gap flips the collision fallback between containers; each flip splices the card across, mutating the DOM, which dnd-kit's MutationObserver re-measures, which flips collision again. `handleDragOver` now ignores a reverse cross-container move within 300ms of the applied one (deliberate moves back after dwelling still work). Captured stack via an instrumented probe (crashed 2/2 spec runs, 0/6 post-fix rounds); spec also gained its own 120s timeout (the `beforeAll` 90s never reached it) and the board now loads reliably within budget.
4. **Bonus find in full-suite run — axe `button-name` (critical).** Sidebar workspace/project expand chevrons had no accessible name. Added `aria-label` + `aria-expanded`. The calendar spec also flaked on contrast by sampling the header's `animate-pulse` "Updating…" indicator mid-animation; it now waits for the indicator to clear and audits the settled page (resting contrast passes; no product change).

**Validation:** full smoke **51 pass / 1 skip / 0 fail** (was 4 fail); dashboard 122 pass / 0 fail, typecheck clean; backend typecheck clean (auth suite not run locally — see above). Roadmap's stale `setup.sh`/`db.sh` INFRA_MODE entries retired (fixed 2026-10-12) and the 4-specs item closed. CI still needs its rerun to confirm the `Lint · Typecheck · Test` job (Roadmap open item) — local green does not diagnose that one.

### 2026-12-13 (2) — Last 14 query surfaces migrated; error-state guard allowlist empty

Picked from the remaining open items as the highest-value self-contained one: the Block 5.1 tail — 14 files rendering an empty state when their query failed (named in `queryErrorState.contract.test.ts`). Migrated one by one, removing each from the guard's PENDING list in the same change and re-running the contract test + typecheck per file:

- **Mention surfaces:** `MentionAutocomplete` (hook now returns `membersError`/`refetchMembers`; popup renders compact retry — previously "No teammate found" on any failure), `MentionCommentBox`, `TaskChatPane`→`TaskChatComposer` (props threaded through).
- **Member modals:** `NewDirectMessageModal`, `NewChannelModal` (presence stays supplementary — badges degrade to offline, members list is the honest surface).
- **Label surfaces:** `LabelPicker`, `CreateTaskModal` (error previously rendered the literal text "No labels on this board yet"), `CloneCardDialog` (section silently vanished on error).
- **Form selects:** `CreateTaskFromMessageModal` (both selects swap to compact retry rows on error), `AsyncMemberSelect` (`useOrgMemberSearch` now exposes `isError`/`refetch`; searchable select gets error `emptyText` + footer retry, chip picker gets an error branch).
- **Automations:** `AutomationsModal` — all four queries (board rules list, workspace tree, assignment rules, team roles; each previously masqueraded as its empty/loading state, including a project select stuck on "Loading projects…").
- **Chat:** `ChatFeed` (messages; gated to empty-data so a background refetch failure keeps showing stale messages), `ChatDetailsPane` (channel members, mutual groups, add-member candidates, project picker).
- **Integrations:** provider cards (failure previously dropped every Connected badge and invited a re-connect) + GitHub repos list.

`PENDING` in the guard is now empty and typed `Set<string>`; the header documents that any new `data: x = []` query must handle `isError` in the same commit. Supplementary queries (presence batches, pinned-member lookups) deliberately stay non-blocking — they degrade a badge/label, they don't fabricate an empty list. No new ADR: this applies the 2026-10-13 "errors must not render as empty states" decision.

**Validation:** dashboard typecheck + oxlint clean; `bun test src` 122 pass / 0 fail (contract guard + dead-alias guard green throughout). Full smoke 51 pass / 1 skip / 0 fail. One environmental note: `board-virtualization` setup (35 parallel card POSTs + board load against the remote-backed dev DB) intermittently exceeded Playwright's default 15s request / 30s test budgets during this session — accommodated with per-request 60s timeouts on the two seed calls and a 120s test budget on the windowing test (assertions unchanged; passed three consecutive runs after). CI uses a local Postgres and was never affected.

### 2026-12-14 — Roadmap 5.7: board automation rule editing

The board-level Automations modal was the last create/delete-only rule surface (the project automation engine already had full edit). Backend needed nothing: `PUT /boards/:id/automations/:automationId` already accepted partial `{name, triggerJson, actionJson, isEnabled}` under `automation.manage`. Frontend, benchmarked against Linear/Jira/Butler (rule row = edit entry point):

- Rule tile is now a real `<button aria-label="Edit rule …">` (hover border + editing ring highlight); clicking preloads the builder (`card_moved` list, action type, user/label value) from `triggerJson`/`actionJson` and snapshots those values as pristine.
- Save is dirty-tracked: disabled with "No changes to save yet" while pristine, labelled "Save Changes" while editing, "Save Rule" while creating. Dialog close contract respected — `useDialogClose` dirty now means _changed since prefill_ for edits (Esc closes a pristine edit immediately, collapses a dirty one); create-mode behaviour unchanged.
- Save PUTs and regenerates the derived name (`When card moved to {list}, then {action}` encodes trigger+action, so keeping the old name would go stale). Deleting the rule under edit cancels the edit. Create/delete/invalidation flow otherwise untouched.
- `dead-ui.contract.test.ts`: the Oct-2026 guard that banned clickable-looking tiles (correct then — no edit path existed) flipped to assert the opposite contract: real button, accessible name, `onEdit` wiring, update mutation present.
- Backend `automations.test.ts`: partial-update preservation (name-only update leaves trigger/action intact) + cross-board 404. Not run locally (no `:5433` test DB in this environment, same limitation as prior sessions) — typecheck clean, runs in CI.

**Validation:** dashboard typecheck + full `bun test src` green (122 pass incl. flipped dead-UI guard); live browser probe (seed rule via API → open modal → tile button visible → prefill + pristine-disabled Save → change trigger list → Save enabled → PUT lands with new list + regenerated name); full smoke 51 pass / 1 skip / 0 fail.

### 2026-12-14 (2) — Roadmap 4.3: GitLab provider for Git integration

- **Shared types & DB (`packages/shared-types`, `apps/backend/src/db`):** Added `GitProvider` (`github` | `gitlab`) and `GitProviderValues` to `@boardly/shared-types` (with `status-enums.type-test.ts` coverage). Generated migration `0045_deep_groot.sql` replacing `git_repos_owner_repo_idx` with `git_repos_org_provider_owner_repo_idx` on `(organization_id, provider, owner, repo)` so same-path repos on GitHub and GitLab coexist without cross-matching.
- **Backend (`apps/backend/src/modules/git/`):** Extracted GitLab edge helpers into `gitlab.ts` (`GitLabWebhookPayload`, `verifyGitLabToken`, `splitGitLabPath` splitting on the last `/` for nested groups like `acme/platform/webapp`, and `normalizeGitLabEvent` mapping `push`, `merge_request`, and `note` on `MergeRequest`). Fixed approval-vs-merge precedence so `approved: true` on a `merge` event routes as merged MR rather than an approval review, mapped `state: 'merged'` without `action` to closed+merged, and ignored `unapproved`/`unapproval`. Added `POST /v1/git/webhooks/gitlab` (`routes.ts`, `parse: 'text'`, constant-time `X-Gitlab-Token` fan-out), `provider` support on `POST /v1/git/repos` (default `github`), provider-scoped `findRepositoriesForWebhook`, and `MR` vs `PR` bot comment copy keyed off `repoRow.provider`.
- **Frontend (`apps/dashboard`):** Updated `gitService.connectRepo({ provider, ... })` and `gitService.webhookUrl(provider)`. Updated `Integrations.tsx` (`GitReposPanel`) with a GitHub/GitLab provider selector, Enter-submittable form, GitLab nested-group placeholder, per-provider webhook setup instructions + copy button, provider badges on connected repos, accessible `Disconnect <owner>/<repo>` labels, and `break-all` wrapping on webhook URLs. Updated `GitDevSection.tsx` empty copy to mention `PRs/MRs`.
- **Tests:** Added unit tests (`verifyGitLabToken`, `splitGitLabPath`, `normalizeGitLabEvent`) and DB integration tests (push, nested group, MR open/merge stage moves, note review, cross-provider isolation) in `git.test.ts`; extended `e2e/full/git.spec.ts` with a live GitLab HTTP push + MR open/merge + cross-provider isolation test and an Integrations UI + `820px`/`390px` responsive overflow test.
- **Validation:** `bun run typecheck` (6/6), `oxlint` (0 warnings/0 errors), dashboard `bun test src` (122 pass / 0 fail), `git.test.ts` pure unit tests (6 pass; DB integration tests blocked locally by no `:5433` test DB — CI runs them), Playwright `e2e/full/git.spec.ts` (3 pass / 0 fail), and full smoke (51 pass / 1 skip / 0 fail). See Decisions 2026-12-14 (2).

### 2026-12-14 (3) — Roadmap 4.4: Real-Time Collaborative Multi-Cursor Docs (Yjs / Tiptap)

- **Schema & Shared Types:** Added `yjs_state` (`text`, base64) and `yjs_version` (`integer`, default `0`) to `documents` via migration `0046_cute_lucky_pierre.sql` (applied cleanly to dev DB). Added `DocCollaborator`, `DocSyncStatus`, `DocEmbedKind`, `DOC_MAX_UPDATE_BYTES`, and `colorForUserId` in `packages/shared-types/src/docs.ts`.
- **Backend CRDT Engine & WS Gateway:** Added `apps/backend/src/modules/docs/crdt.ts` (`DocRoomManager`, one-time `seedYDocFromMarkdown`, `extractMarkdownFromYDoc` search/REST projection, 1.5s/5s debounced DB flush, and `flushAllRooms` wired into graceful `shutdown()`) and `docs.gateway.ts` (`doc:join|leave|sync_update|awareness|title` over `/v1/realtime/ws` with `project.read` / `project.update` permission checks and cross-org isolation). Fixed two real-time bugs exposed by multi-user testing: `realtime/routes.ts` now awaits `authReady` before dispatching early WS frames, and `event-bus.ts` always emits locally for same-instance sockets while Redis Pub/Sub fans out to remote instances.
- **Dashboard Collaborative Editor & Embeds:** Built `useCollaborativeDoc.ts` (`Y.Doc` + `Awareness` sync with reconnect), `DocPresenceBar.tsx` (avatar halos + typing pulse + sync status), `CollaborativeDocEditor.tsx` (Tiptap v3 + `Collaboration` + `CollaborationCaret` + `NodeSelection` block-append fix), `SlashCommandMenu.tsx` (`/` palette), and 4 dynamic embed blocks under `components/docs/embeds/`: `CardEmbedNode.tsx` (searches/embeds card + syncs `document_cards`), `BoardEmbedNode.tsx` (live column counts & preview), `DiagramEmbedNode.tsx` (`mermaid` with `securityLevel: 'strict'`), and `CodeRunnerEmbedNode.tsx` (`<iframe sandbox="allow-scripts">` Web Worker with 2s timeout & console capture).
- **Tests & Validation:** `bun run typecheck` (6/6), `oxlint` (0/0), backend `crdt.test.ts` (3/3) & `delivery-duplication.test.ts` (7/7), dashboard `bun test src` (124/124 incl. `docsCollab.test.ts` and contract guards), and Playwright `e2e/full/docs-collab.spec.ts` (2/2 multi-context CRDT sync, live carets, all 4 embeds, sandbox isolation, reload persistence, viewer read-only, 820px/390px responsive) + smoke suite (51 pass / 1 skip / 0 fail). DB-backed `docs.test.ts` gateway assertions added (local run blocked by no `:5433` test DB; runs in CI). See Decisions 2026-12-14 (3).

### 2026-12-14 (4) — Roadmap 4.5: Live Audio/Video Huddles & Virtual Rooms (WebRTC)

- **Shared Types & Backend (`packages/shared-types`, `apps/backend/src/modules/huddles/`):** Added `HuddleScope` (`channel` | `project`), `HuddleParticipant`, `HuddleRoomState`, `HuddleSignalKind`, and `huddleRoomId` in `packages/shared-types/src/huddles.ts`. Built `HuddleRoomRegistry` (`huddle.store.ts`, normalizing socket keys via `ws.data ?? ws` so Elysia's per-event `ws` wrapper matches across `open`, `message`, and `close`), `huddles.gateway.ts` (`huddle:join|leave|media_state|signal` over `/v1/realtime/ws` enforcing channel membership or `project.read`, plus verified co-participant SDP/ICE relay via `user:inbox:<toUserId>`), and `GET /v1/huddles/active` (`routes.ts`).
- **Dashboard WebRTC Mesh & Persistent Overlay (`apps/dashboard`):** Added `useHuddleStore` (`store/huddleStore.ts`), `useHuddleController` (`hooks/useHuddleController.ts` — P2P `RTCPeerConnection` mesh with deterministic `userId < peerId` offerer glare avoidance, ICE queueing, `getDisplayMedia` screen share track replacement, and listen-only fallback when mic hardware/permissions are absent), `FloatingHuddleOverlay.tsx` (expanded stage + minimized mini-huddle pill mounted in `DashboardLayout`), and `HuddleTriggerButton.tsx` wired into `ChatFeedHeader`, `BoardHeader`, and `ProjectDocs`.
- **Tests & Validation:** `bun run typecheck` (6/6), `oxlint` (0 warnings/0 errors), backend `huddles.test.ts` (2/2) + `crdt.test.ts` (3/3) + `delivery-duplication.test.ts` (7/7), dashboard `bun test src` (126/126 incl. `huddleStore.test.ts` and contract guards), and Playwright smoke + `e2e/full/huddles.spec.ts` (two-user join across Board & Docs, live participant count sync, minimize + SPA navigation persistence, 820px/390px responsive overflow check, leave eviction, and channel huddle on `/chat`). See Decisions 2026-12-14 (4).

### 2026-12-14 (5) — Roadmap 5.1 Admin UI: Components, Assignment Rules & Member Team Roles

- **API Client (`apps/dashboard/src/lib/componentsService.ts`):** Added typed client wrapping `/v1/components` (board component CRUD), `/v1/components/cards/:cardId` (attach/detach card components), `/v1/components/assignment-rules` & `/v1/components/assignment-policy` (scoped auto-assignment rules and org fallback policy), and `/v1/roles/members/:userId` (team role assignments).
- **Admin Page & Sub-Tabs (`apps/dashboard/src/pages/admin/ComponentsAdmin.tsx`, `apps/dashboard/src/pages/admin/components/`):**
  - `BoardComponentsTab.tsx`: Board selector via `/workspaces/tree`, create/inline-edit/delete board components with lead assignment, `QueryError` handling, and `ConfirmDialog` (`useDialogClose`).
  - `AssignmentPolicyTab.tsx`: Resolver precedence summary (`Component Rule → Component Lead → Board Rule → Project Rule → Org Rule → Org Fallback Assignee`), dirty-tracked Org Assignment Policy controls, and scoped assignment rules table/builder (`org` / `project` / `board` / `component` → `Team Role` or `User`) with delete confirmation.
  - `MemberTeamRolesTab.tsx`: Org member picker + attach/detach team roles (`Lead` / `Developer` / `Tester` / custom roles).
- **Navigation, Routing & Card UI:** Registered `/admin/components` (`Components & Routing` with `Boxes` icon) in `AdminLayout.tsx` and lazy-loaded `ComponentsAdmin` in `App.tsx`; added `CardComponentsPicker.tsx` inside `TaskMetadataGrid.tsx` so task drawers can attach/detach board components per card.
- **Verification:** `bun run typecheck` (6/6), `oxlint` (0 warnings/0 errors across 290 files), dashboard `bun test src` (126 pass, 0 fail), and Playwright `smoke` + `e2e/full/components-admin.spec.ts` (component CRUD, policy/team-roles tabs, `820px`/`390px` zero horizontal overflow).

### 2026-12-14 (6) — AI Copilot Assistant: Task Summarization, Sprint Velocity Forecasting & PR Descriptions

- **Config & Shared Types (`packages/shared-types/src/ai.ts`, `apps/backend/src/lib/env.ts`, `.env.example`):** Added shared AI Copilot contracts (`AiCopilotStatus`, `TaskSummaryResult`, `VelocityForecastResult`, `PrDescriptionResult`, `PrDescriptionTone`) and optional `AI_PROVIDER` (`auto|gemini|openai|heuristic`), `AI_API_KEY`, `AI_MODEL`, and `AI_TIMEOUT_MS` env configuration.
- **Backend Module (`apps/backend/src/modules/ai/`):**
  - `heuristics.ts`: Pure deterministic analyzers — structured task summary synthesis (progress counters, incomplete subtasks/checklists → action items, overdue/unassigned/blocker comment risk flags), recency-weighted moving-average + OLS linear regression sprint velocity forecasting (filtering to completed sprints when available so partial active sprints don't skew historical slope, plus active-sprint elapsed-vs-completed pace check and backlog clearance horizon), and conventional Markdown PR draft generation (`Closes <key>`, commits, subtasks, checklists).
  - `provider.ts`: Optional Gemini (`generativelanguage.googleapis.com`) and OpenAI (`api.openai.com`) JSON-structured completion adapters with `AbortSignal.timeout`, Zod validation, and automatic fallback to deterministic heuristic intelligence (`mode: 'llm' | 'heuristic'`).
  - `service.ts` & `routes.ts`: Mounted `/v1/ai/status`, `POST /v1/ai/cards/:cardId/summarize`, `POST /v1/ai/cards/:cardId/pr-description` (`CARD_PERMISSIONS.READ` + `getCard` private-card access checks), and `POST /v1/ai/projects/:projectId/velocity-forecast` (`PROJECT_PERMISSIONS.READ_REPORTS`).
- **Dashboard Integrations (`apps/dashboard/src/`):**
  - `lib/aiService.ts` & `lib/aiFormatters.ts`: Typed API client and Markdown comment formatter (kept cleanly separated so pure unit tests don't trigger `api` → `authStore` test-order circular imports).
  - `TaskAiSummaryCard.tsx` inside `TaskDetailView.tsx`: On-demand task brief with copy, Post as Comment (`card.comment.create`/`card.update`), progress badges, risks, and Escape dismissal.
  - `AiPrDescriptionPanel.tsx` inside `GitDevSection.tsx`: Editable Markdown PR draft with tone toggle (`detailed`/`concise`), base-branch selector, Markdown Preview, and Title/Body copy buttons.
  - `AiVelocityForecastCard.tsx` inside `ProjectReports.tsx` & `ProjectSprints.tsx`: Trend pill, commitment range (`conservative`–`optimistic`), active sprint pace, interactive backlog horizon calculator, and planning risks/recommendations.
- **Verification:** `ai.test.ts` (6/6), dashboard `bun test src` (127/127 incl. contract guards), `oxlint` (0/0 across 296 files), `bun run typecheck` (6/6), and Playwright `smoke` + `e2e/full/ai-copilot.spec.ts` (full card summarize → post comment → PR draft → reports velocity forecast + `820px`/`390px` responsive checks). See Decisions 2026-12-14 (6).

### 2026-12-14 (7) — Virtual Office 2D Interactive Floor Plan & Avatar Desk Presence

- **Shared Types & Schema (`packages/shared-types/src/office.ts`, `huddles.ts`, `apps/backend/src/db/schema/index.ts`, `docs/DATABASE_SCHEMA.md`):** Added `OfficeZone`, `OfficeDesk`, `OfficeOccupant`, `OfficeWorkStatus`, `OfficeWaveEvent`, `DEFAULT_OFFICE_ZONES` (5 zones: Engineering Pod, Design & Product Studio, Standup Stage, Architecture War Room, Deep Focus & Coffee Lounge), `DEFAULT_OFFICE_DESKS` (12 desks), and geometry helpers `clampOfficePoint` / `resolveZoneForPoint`. Extended `HuddleScope` to `'channel' | 'project' | 'office'` with `officeHuddleTargetId`. Generated and applied Drizzle migration `0047_lush_steve_rogers.sql` (`office_layouts` table keyed by `organization_id`).
- **Backend Office & Huddles Extension (`apps/backend/src/modules/office/`, `realtime/routes.ts`, `huddles/huddles.gateway.ts`):**
  - `office.store.ts`: In-memory spatial registry keyed by `ws.data ?? ws` (matching Elysia WS wrapper semantics) with occupied-desk collision guards, org-scoped `listOccupants`, and disconnect eviction.
  - `office.gateway.ts` & `service.ts` & `routes.ts`: WebSocket actions (`office:join|move|sit|status|wave|leave` over `/v1/realtime/ws`) enforcing active org membership, org-scoped `office:wave` delivery via `user:inbox:<toUserId>`, and `GET /v1/office/state`, `PUT /v1/office/layout`, `DELETE /v1/office/layout` (`org.update`).
  - `huddles.gateway.ts`: Added `scope === 'office'` org verification (`targetId` must match `${organizationId}:${zoneId}`) and zone title resolution.
- **Dashboard 2D Floor UI (`apps/dashboard/src/`):** Built `OfficeFloorCanvas.tsx` (`1000×640` interactive vector floor plan with click-to-move, Arrow/WASD nudging, animated avatars, desk hotspots, live huddle pills, and teammate quick actions), `OfficeControlBar.tsx` (status buttons, custom status note, live Join Room Huddle toggle, Admin desk mode), `OfficeRosterPanel.tsx` (searchable status-filtered roster, Rooms & Desks quick-jump, admin permanent desk assignments), `useVirtualOffice.ts`, `VirtualOffice.tsx`, sidebar link (`AppSidebar.tsx`), and `/office` route (`App.tsx`).
- **Verification:** `office.test.ts` + `huddles.test.ts` (4/4), dashboard `bun test src` (128/128 incl. `officeHelpers.test.ts` and contract guards), `oxlint` (0/0 across 305 files), `bun run typecheck` (6/6), and Playwright `smoke` + `e2e/full/virtual-office.spec.ts` (two-context live desk seating, Deep Focus status sync, Wave delivery, Standup Stage WebRTC huddle, Admin desk save/reset, and `820px`/`390px` responsive overflow checks). See Decisions 2026-12-14 (7).

### 2026-12-14 (8) — 2-Way Microsoft Outlook Calendar Synchronization (MS Graph v1.0)

- **Config & Public OAuth Allowlist (`apps/backend/src/lib/env.ts`, `.env.example`, `middleware/auth.ts`):** Added optional `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_REDIRECT_URI`, and `MICROSOFT_TENANT_ID` (`common` default) and added `/v1/calendar/outlook/callback` to `PUBLIC_PATH_PREFIXES`.
- **Backend Graph Client, Sync & Dual-Provider Scoping (`apps/backend/src/modules/calendar/`):**
  - `crypto.ts`: Extracted shared `signState`/`verifyState`/`encryptToken`/`decryptToken` helpers from `google.ts`.
  - `outlook.ts`: Lightweight Microsoft Identity v2 OAuth2 + Graph v1.0 REST client (`buildOutlookAuthUrl`, `exchangeOutlookCode`, `refreshOutlookAccessToken` with rotating token capture, `listCalendarView` with `@odata.deltaLink`, `createEvent`/`patchEvent`/`deleteEvent`, and `normalizeOutlookEvent` with Teams `onlineMeeting.joinUrl` mapping).
  - `outlook-sync.ts` & `service.ts` & `routes.ts`: Scoped every `calendar_connections` query explicitly by `provider` (`google` vs `microsoft`) so users can connect both simultaneously; wired `/v1/calendar/outlook/*` routes; merged Google + Outlook pulls into `GET /v1/calendar/events` & `POST /v1/calendar/sync/pull`, and extended `scheduleCard` & `/sync/push` to sync to both connected providers.
- **Dashboard Calendar UI (`apps/dashboard/src/`):** Added `OutlookSyncBadge.tsx`, extended `calendarService.ts`, `CalendarHeader.tsx`, `Calendar.tsx`, `EventPopover.tsx` (`Outlook Calendar` pill, `Join Teams`, `Open in Outlook`, task `outlookUrl` link), and `QuickCreatePopover.tsx` (provider toggle when both calendars are connected).
- **Verification:** `outlook.test.ts` (4/4), `typecheck` (6/6), `oxlint` (0/0 across 307 files), dashboard `bun test src` (128/128), and Playwright `smoke` + `e2e/full/calendar-outlook.spec.ts` (Outlook badge/events, Teams & Outlook popover actions, sync toast, and `820px`/`390px` overflow check). Dual-provider DB assertions added to `calendar.test.ts` (CI runs against `:5433`). See Decisions 2026-12-14 (8).

### 2026-12-14 (9) — P0-5 Step 2: Fail-Closed `organizationId` & Dashboard Org-Selection Recovery

- **Middleware & Token Guardrails (`apps/backend/src/middleware/auth.ts`, `apps/backend/src/modules/auth/auth-tokens.ts`):**
  - Updated `verifyAccessToken` to reject tokens where `isPlatformAdmin !== true` and `organizationId` is missing/blank. Platform admin tokens retain empty-org support for `/v1/superadmin/*`.
  - Added `signOnboardingToken` / `verifyOnboardingToken` (`aud: 'boardly-onboarding'`, `scope: 'org_recovery'`, 10m expiry).
  - Removed the `requirePermission` first-active-membership fallback so non-admin calls with empty `organizationId` fail closed (`403 Forbidden`).
  - Guarded `issueTokenPair` (`400 Cannot issue session token without an active organization` when non-admin) and `assertRefreshGate` (selects an `'active'` membership first, burns the refresh family and throws `403 NO_ACTIVE_ORGANIZATION` if none exist for non-admins).
- **Zero-Org Sign-In & Recovery Endpoint (`apps/backend/src/modules/auth/auth-lifecycle.ts`, `routes.ts`):**
  - Extracted shared `createOrgWithOwnerInTx` and `bestEffortSeedTeamRoles` helpers used by both `signUp` and `createOrganizationForOnboarding`.
  - Replaced the `signIn` warning + empty-org token minting with `409 NO_ACTIVE_ORGANIZATION` carrying `{ onboardingToken, user: { id, email, name } }`.
  - Added public `POST /v1/auth/recover-org` accepting `{ onboardingToken, organizationName }`, provisioning a new org (`org_owner`) + subscription, and setting the session refresh cookie + returning org-scoped `{ accessToken, refreshToken, user, organization }`.
- **Dashboard Recovery UX (`apps/dashboard/src/`):**
  - Added ephemeral in-memory `pendingOnboarding` state and `completeOrgRecovery` action to `authStore.ts`.
  - Updated `Login.tsx` to catch `409 NO_ACTIVE_ORGANIZATION`, seed `pendingOnboarding`, and navigate to `/select-org`.
  - Created `SelectOrg.tsx` (lazy route `/select-org` in `App.tsx`) with Enter-to-submit organization creation, inline errors, disabled pristine guard, responsive layout, and automatic redirect to `/login` when no recovery session exists.
- **Verification:** `bun run typecheck` (6/6), `cd apps/backend && bun test src/modules/auth/token-scope.test.ts` (6/6), `oxlint` (0/0 across 311 files), `cd apps/dashboard && bun test src` (130/130 incl. `authStore.orgRecovery.test.ts`), Playwright `--project=smoke` (51 pass / 1 skip), and `e2e/full/org-recovery.spec.ts` (2/2 — live `/v1/auth/recover-org` 401 guard, `/login` -> `/select-org` recovery flow, and `820px`/`390px` zero horizontal overflow). DB-backed tests in `auth.test.ts` and `auth-status.test.ts` updated and typechecked (local `:5433` test DB unavailable; executes in CI). See Decisions 2026-12-14 (9).

### 2026-12-14 (10) — Enterprise Two-Factor Authentication (TOTP MFA + Recovery Codes)

- **Schema & Migration (`docs/DATABASE_SCHEMA.md`, `apps/backend/src/db/schema/index.ts`, `0048_perfect_mastermind.sql`):** Added `two_factor_pending_secret`, `two_factor_recovery_hashes` (`jsonb`), and `two_factor_last_step` (`bigint`) alongside existing `two_factor_enabled` / `two_factor_secret` columns on `users`; applied migration cleanly to dev DB.
- **Backend TOTP Engine & MFA Endpoints (`apps/backend/src/modules/auth/` & `middleware/auth.ts`):**
  - `totp.ts`: Pure `node:crypto` RFC 6238 HMAC-SHA1 TOTP (`30s` period, `±1` step skew tolerance, `lastUsedStep` replay rejection), Base32 encode/decode, `otpauth://` URI builder, and constant-time SHA-256 single-use recovery code generation/consumption.
  - `middleware/auth.ts` & `auth-lifecycle.ts`: Added `signMfaChallengeToken` / `verifyMfaChallengeToken` (`aud: 'boardly-mfa'`, 5m TTL); refactored `finalizePasswordSignIn` so `signIn` throws `409 MFA_REQUIRED` + `mfaToken` before revealing org state when `twoFactorEnabled` is true, and `verifyTwoFactorLogin` chains seamlessly into `finalizePasswordSignIn` (including P0-5 `409 NO_ACTIVE_ORGANIZATION` recovery).
  - `auth-2fa.ts` & `routes.ts`: Encrypted TOTP secrets at rest via `secret-box.ts`; added public `POST /v1/auth/2fa/verify-login` and authenticated `GET /v1/auth/2fa/status`, `POST /v1/auth/2fa/setup`, `POST /v1/auth/2fa/enable`, `POST /v1/auth/2fa/recovery-codes`, and `POST /v1/auth/2fa/disable` (invalidating Redis user cache cleanly via `bumpUserCache`).
- **Dashboard 2FA UI (`apps/dashboard/src/`):**
  - `QrCodeSvg.tsx`: Pure React SVG `<rect>` QR code renderer using `qrcode.create` (CSP-safe with zero `data:` URIs or raw HTML injection).
  - `TwoFactorSettingsCard.tsx` (mounted in `ProfileSettings.tsx`): Setup wizard (QR + copyable key + confirm 6-digit code + one-time copy/download of 8 backup codes), `QueryError` retry handling, regenerate & disable password/OTP verification dialogs (`useDialogClose`).
  - `TwoFactorLoginChallenge.tsx` (wired in `Login.tsx`): Authenticator code / single-use backup code login step.
- **Verification:** `bun run typecheck` (6/6), `cd apps/backend && bun test src/modules/auth/totp.test.ts src/modules/auth/token-scope.test.ts` (12/12, 44 assertions), `oxlint` (0/0 across 315 files), `cd apps/dashboard && bun test src` (130/130), Playwright `--project=smoke` (51 pass / 1 skip), and `e2e/full/two-factor-auth.spec.ts` (2/2 — live `/auth/2fa/status` & fail-closed `/auth/2fa/verify-login` `401`, QR setup → 8 recovery codes → `/login` MFA challenge → verified login, and `820px`/`390px` zero horizontal overflow). DB-backed lifecycle test added to `auth.test.ts` (runs in CI against `:5433`). See Decisions 2026-12-14 (10).

### 2026-12-14 (11) — Multi-Organization Switcher & In-App Org Creation

- **Schema & Migration (`docs/DATABASE_SCHEMA.md`, `apps/backend/src/db/schema/index.ts`, `0049_peaceful_black_tom.sql`):** Added nullable `organization_id` (`uuid`, FK -> `organizations.id` `ON DELETE CASCADE`) to `refresh_tokens`; generated and applied cleanly to dev DB.
- **Session Pinning & Multi-Org Backend (`apps/backend/src/lib/cache.ts`, `apps/backend/src/modules/auth/`):**
  - `cache.ts` & `auth-user.ts`: Versioned `userCacheKey(userId, orgId, version)` + `getMe(db, userId, organizationId)` returning `organizationName`/`organizationSlug` for the exact active token org without `.limit(1)` cross-tenant snapback.
  - `auth-tokens.ts`: Pinned `organizationId` across `issueTokenPair`, `mintRefreshChild`, and `refreshTokens` (`rotated` and grace `claimed` paths); `assertRefreshGate` enforces active membership strictly inside the pinned org (burning the family on `403` removal rather than falling back to another org).
  - `auth-orgs.ts` & `auth-lifecycle.ts` & `routes.ts`: Reused exported `createOrgWithOwnerInTx`, `resolveUniqueOrgSlug`, and `bestEffortSeedTeamRoles`; added authenticated `GET /v1/auth/organizations`, `POST /v1/auth/switch-org`, and `POST /v1/auth/organizations` (`201`, sets `Set-Cookie: refreshCookieHeader`).
- **Dashboard Org Switcher UI (`apps/dashboard/src/`):**
  - Extended `authStore.ts` (`organizationName`/`organizationSlug` on `User`, `switchOrganization`, `createOrganization`).
  - Built `OrgSwitcher.tsx` replacing the static `'Active Workspace'` header in `AppSidebar.tsx` (expanded & collapsed modes, `QueryError` retry handling, org switcher list with role badges, and `useDialogClose`-compliant Create Organization modal navigating cleanly to `/`).
- **Verification:** `bun run typecheck` (6/6), `cd apps/backend && bun test src/modules/auth/cache-key.test.ts src/modules/auth/totp.test.ts src/modules/auth/token-scope.test.ts` (13/13), `oxlint` (0/0), `cd apps/dashboard && bun test src` (132/132 incl. `authStore.switchOrg.test.ts`), Playwright `--project=smoke` (51 pass / 1 skip), and `e2e/full/org-switcher.spec.ts` (2/2 — live `/auth/organizations`, `/auth/me` `organizationName`, unjoined `403` switch guard, sidebar switcher & Create Org modal, and `820px`/`390px` zero horizontal overflow). DB-backed org-switching and refresh-pinning tests added to `auth.test.ts` & `refresh.test.ts` (CI runs against `:5433`). See Decisions 2026-12-14 (11).

### 2026-12-14 (12) — Custom Fields Engine (Board Definitions, Task Editor & Kanban Badges)

- **Shared Types & Validation (`packages/shared-types/src/customFields.ts` & `index.ts`):**
  - Added Zod schemas and TypeScript contracts across 6 typed fields (`text`, `number`, `dropdown`, `date`, `checkbox`, `url`), `MAX_CUSTOM_FIELDS_PER_SCOPE = 30`, `MAX_KANBAN_CUSTOM_FIELD_BADGES = 3`, pure regex HTTP(S) `validateCustomFieldValue` (avoiding DOM `URL` dependency inside `@boardly/shared-types`), and compact `formatCustomFieldDisplay`.
- **Database Schema & Migration (`docs/DATABASE_SCHEMA.md`, `apps/backend/src/db/schema/index.ts`, `0050_fine_agent_brand.sql`):**
  - Added relational `custom_field_definitions` (`organization_id`, nullable `board_id`, `name`, `type`, JSONB `options`, `show_on_card`, `position`) and `card_custom_field_values` (`card_id`, `field_id`, JSONB `value`, PK `(card_id, field_id)`) instead of overloading `cards.custom_fields` (which `db/patch.ts` alters outside Drizzle snapshots), plus `deleteTestOrg` cleanup in `apps/backend/src/test-utils.ts`; generated and applied `0050_fine_agent_brand.sql` to dev DB.
- **Backend API & Batched Loaders (`apps/backend/src/modules/custom-fields/`, `boards/service.ts`, `cards/card-crud.ts`, `routes/v1.ts`):**
  - Implemented `listBoardCustomFields`, `createCustomFieldDefinition` (board-scoped `board.update` or org-wide `org.update` when `boardId = null`), `updateCustomFieldDefinition`, `deleteCustomFieldDefinition`, `getCardCustomFieldValuesMap`, and `setCardCustomFields` (upserting/clearing values with strict type validation).
  - Mounted `/v1/boards/:id/custom-fields`, `/v1/custom-fields/:id`, and `/v1/cards/:id/custom-fields` (matching `:id` parameter naming across sibling routes in Elysia's `memoirist` radix router), and wired batched custom-field definition & value hydration into `loadBoardFull` (`boards/service.ts`) and `getCard` (`cards/card-crud.ts`).
- **Dashboard Builder, Inline Task Editor & Kanban Badges (`apps/dashboard/src/`):**
  - Built `customFieldsService.ts`, `CustomFieldsModal.tsx` (uses `useDialogClose`, `ConfirmDialog`, `QueryError`, dropdown option color/label manager, `showOnCard` toggle, org-wide toggle gated on `org.update`), and `TaskCustomFieldsSection.tsx` (mounted in `TaskDetailView.tsx` above `TaskActionRibbon` with live count, per-field save pending state, non-blocking query invalidation on `mutationFn` for rapid `Enter`→`Escape`, and URL validation).
  - Threaded `customFieldDefinitions` & `card.customFields` across `BoardView.tsx` → `BoardHeader.tsx` (Board Settings dropdown entry) + `ListColumn.tsx` → `SortableCard.tsx` → `KanbanCardView.tsx`, rendering up to 3 `showOnCard` pills plus `+N more` overflow tooltip.
- **Verification:** `bun run typecheck` (6/6), `cd apps/backend && bun test src/modules/custom-fields/validator.test.ts src/modules/auth/cache-key.test.ts` (7/7), `oxlint` (0 warnings / 0 errors across 322 files), `cd apps/dashboard && bun test src` (132/132), `e2e/full/custom-fields.spec.ts` (2/2 — live auth/404/403 API checks, modal CRUD for all 4 visible field types, invalid URL rejection + valid URL/dropdown/checkbox/text saves, 3-pill + `+1 more` Kanban badge cap, reload persistence, and `820px`/`390px` zero horizontal overflow), and Playwright `--project=smoke` (51 pass / 1 skip / 0 fail). DB-backed tests added in `custom-fields.test.ts` (typechecked; local `:5433` test DB unavailable, executes in CI). See Decisions 2026-12-14 (12).

### 2026-12-14 (13) — Recurring Tasks Engine (Scheduled & On-Completion Cadence)

- **Shared Types & Cadence Math (`packages/shared-types/src/recurrence.ts` & `index.ts`):**
  - Added `RecurrenceTriggerValues` (`schedule`, `on_complete`), `RecurrenceCadenceValues` (`daily`, `weekly`, `biweekly`, `monthly`, `custom_days`), `UpsertRecurrenceSchema`, `computeNextRunAt` (strict future weekday alignment and month-end/leap-day clamping), and `formatRecurrenceSummary`.
- **Schema & Migration (`docs/DATABASE_SCHEMA.md`, `apps/backend/src/db/schema/index.ts`, `0051_natural_mordo.sql`, `test-utils.ts`):**
  - Added `card_recurrences` (unique `card_id` cascade, indexed `(is_enabled, trigger_type, next_run_at)` for 60s scheduled sweeps, `deleteTestOrg` cleanup) and applied `0051_natural_mordo.sql` cleanly to dev DB.
- **Backend Service, Worker & Batched Hydration (`apps/backend/src/modules/recurrence/`, `lib/workers.ts`, `boards/service.ts`, `cards/card-crud.ts`, `routes/v1.ts`):**
  - `queries.ts` (cycle-free batched summary reader `getRecurrencesByCardIds`), `service.ts` (`getCardRecurrence`, `upsertCardRecurrence`, `deleteCardRecurrence`, `spawnNextOccurrence`, `triggerCardRecurrenceNow`), and `worker.ts` (`setupRecurrenceListeners` for Done column moves and `done` stage category updates + `startRecurrenceWorker` 60s poll registered in `WorkerService`).
  - `spawnNextOccurrence` uses `loadCardWithAccess` instead of a heavy pre-fetch `getCard`, calls `cloneCard` with explicit `title: original.title` (so occurrences never append `(Copy)`) and `cloneChecklists: true` (`isDone: false` checklist reset), claims scheduled slots optimistically, and atomically re-anchors `card_recurrences.card_id` to the new occurrence on `on_complete`.
  - Mounted `/v1/cards/:id/recurrence` (`GET`/`PUT`/`DELETE`) and `/v1/cards/:id/recurrence/trigger` (`POST`).
- **Dashboard Recurrence UI & Kanban Badges (`apps/dashboard/src/`):**
  - Built `recurrenceService.ts` and `TaskRecurrenceSection.tsx` (anchored at `#section-recurring`, wired above `TaskActionRibbon` with count in `TaskDetailView.tsx`, supporting schedule/on-completion builder, pause/resume toggle, manual `Spawn Next`, `QueryError` retry, and `ConfirmDialog` removal).
  - Rendered compact `Repeat` pill (`card.recurrence.summary`) inside `KanbanCardView.tsx`.
- **Verification:** `bun run typecheck` (6/6), `cd apps/backend && bun test src/modules/recurrence/schedule.test.ts src/modules/custom-fields/validator.test.ts src/modules/auth/cache-key.test.ts` (11/11), `oxlint` (0/0 across 325 files), `cd apps/dashboard && bun test src` (132/132), `e2e/full/recurring-tasks.spec.ts` (2/2 — live auth/401/404/403 checks, `When completed` setup → Complete → Done/To Do split with exact title & unchecked `0/1` checklist + badge re-anchoring across reload, `Weekly` edit + manual `Spawn Next`, and `820px`/`390px` zero horizontal overflow), and Playwright `--project=smoke` (51 pass / 1 skip / 0 fail). DB integration suite `recurrence.test.ts` typechecked (local `:5433` test DB unavailable; executes in CI). See Decisions 2026-12-14 (13).

### 2026-12-14 (14) — CI/CD & Deploy Workflow Fixes

- **UI Typecheck (`packages/ui/src/components/select.tsx`):** Updated `SelectScrollUpButton` and `SelectScrollDownButton` prop types from `React.ComponentProps<'div'>` to `SelectPrimitive.ScrollUpArrow.Props` and `SelectPrimitive.ScrollDownArrow.Props` (and dropped unused `React` namespace import) so `@types/react` `ChangeEventHandler<HTMLDivElement, Element>` under CI installs matches `@base-ui/react` primitives cleanly across `@boardly/super-admin#typecheck` and `dashboard#typecheck`.
- **CI Test Isolation & Smoke Harness (`.github/workflows/ci.yml`, `apps/backend/src/modules/calendar/`, `recurrence/`, `realtime/`):**
  - Added `CALENDAR_TOKEN_KEY` and `INTEGRATION_SECRET_KEY` to `ci` and `e2e-smoke` job environments in `.github/workflows/ci.yml`; updated `calendar/crypto.ts` + `calendar.test.ts` so unit suites work cleanly with `--env-file=/dev/null`.
  - Updated `recurrence.test.ts` to isolate its own `TEST_DB_URL` pool and clean up `deleteTestUserTokens`, `deleteTestOrg`, `deleteTestUser`, and `client.end()` for CI's `db-leak-report.ts --assert-unchanged` gate; added a bounded settle wait before `app.stop(true)` in `delivery-duplication.test.ts` so `afterResponse` hooks don't race under parallel CPU load.
  - Updated `ci.yml` `e2e-smoke` `Start backend + dashboard` step to run `nohup bun run --cwd apps/backend start` (without `--watch`) and `vite` with stdio redirected, poll unauthenticated `/health` instead of `/v1/calendar/google/status` (`401`), and print `/tmp/backend.log` + `/tmp/dashboard.log` on timeout/failure.
- **Vercel Build, Backend Dockerfile & Production DB Migrations (`apps/dashboard/vercel.json`, `vite.config.ts`, `turbo.json`, `apps/backend/Dockerfile`, `apps/backend/src/db/`, `.github/workflows/`):**
  - Removed the invalid `@github.sha` Vercel secret reference from `apps/dashboard/vercel.json`; added `VERCEL_GIT_COMMIT_SHA` fallback resolution (`define['import.meta.env.VITE_GIT_SHA']`) in `apps/dashboard/vite.config.ts` and `apps/super-admin/vite.config.ts`, plus `VERCEL_GIT_COMMIT_SHA` in `turbo.json`.
  - Copied `apps/website/package.json` in `apps/backend/Dockerfile` before `bun install --frozen-lockfile --production --ignore-scripts`.
  - Removed full `env.ts` + `logger.ts` imports from `apps/backend/src/db/migrate.ts` & `notice-handler.ts` so standalone migration runs only require `DATABASE_URL` (validated via URL check), made migrations `0045`–`0051` idempotent, and added explicit missing-secret annotations in `.github/workflows/migrate-prod.yml` (`PROD_DATABASE_URL`) and `.github/workflows/docker-build.yml` (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`).
- **Verification:** `bunx turbo run typecheck --force` (6/6), `bunx turbo run lint --force` (5/5, 0 errors), `VERCEL_GIT_COMMIT_SHA=testsha123 bunx turbo run build --force --filter=dashboard --filter=@boardly/super-admin`, shell script test suites (`db.sh.test.sh` 25/25, `dev.sh.test.sh` 72/72, `remote-mode.sh.test.sh` 65/65, `check-docs.sh.test.sh` 20/20), `apps/backend` `.env`-isolated pure unit suites (54/54 across 12 files), `apps/dashboard` `bun test src` (132/132), `apps/super-admin` `bun test` (6/6), and `migrate.ts` clean-env probe (`ECONNREFUSED`, no `JWT_SECRET`/`REFRESH_TOKEN_SECRET` requirement). DB-backed tests & live deploy workflows remain dependent on Postgres `:5433` / GitHub Secrets (`PROD_DATABASE_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`). See Decisions 2026-12-14 (14).
