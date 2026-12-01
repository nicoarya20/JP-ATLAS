# AI Phases B, C, D — plan

Parent branch: `feature/ai-phase-bcd` (base `ae30ebd8`, the Phase A merge). Children branch off it
and merge back into it. Coordinator owns `CHANGELOG.md` and `HUTANG.md`; children never touch them.

## Owner/manager defaults (settings, not hardcoded)

- **B:** costs in USD per million tokens; usage page super-admin only; limits off by default.
- **C:** fail over only on network/timeout/rate_limited/http_server, before any delta.
  auth/not_found/unsupported/http_client mark the slot red. Breaker: 3 failures, 30 s cooldown
  doubling to 5 min, single half-open probe.
- **D:** all roles in /app; read-only tools with the user's permissions; SSE streaming; 30-day
  retention; daily messages member 30 / project_manager 60 / admin 100 / super-admin 100; new
  `assistant` slot; API keys denied. Voice is out of scope.

## Approach

A single orchestrator, `server/ai/ai.run.ts`, wraps resolve, quota, breaker, adapter and ledger,
and every service switches to it. B, C and D plug in through contract files with stubs, all
created up front in Wave 0.

Migrations: one child in W0 (F0) writes ALL schema files, migrations 0035-0037, rollbacks, the
journal and snapshots, and every hot-spot registration; no other child generates migrations.

Waves: W0 = F0 alone; W1 = B1, B2, C1, D1 (four in parallel, disjoint files); W2 = D2, D3, X1.

The in-memory per-minute limiters stay as burst guards; daily quotas come from the Postgres ledger.

D works in two steps: a non-streaming forced tool call picks the read-only data tools, the server
runs them as the user, then the answer streams text only.

The day boundary uses `METRICS.TIME_ZONE` (`server/settings-team-zone.ts`,
`server/metrics/team-zone.ts`).

New B/C APIs live under `/api/ai-providers/*`, which `scopes.ts` already maps to null
(`scopes.ts:170`).

Early check for D1: whether the gateways accept `stream:true` and `stream_options.include_usage`;
if they reject `stream_options`, retry without it, with tokens and cost recorded as null.

## 1. Data model

F0 writes all of it, applied in this order. Everything is `timestamptz`, with idempotent guards in
the 0033 style.

### 0035_ai_usage_ledger (with a rollback), file `server/db/schema.ai-usage.ts`

**ai_usage_event**
- Columns:
  - `id` text pk, `created_at` timestamptz
  - `feature`
  - `slot_id` (FK `ai_provider_slot` on delete set null), `slot_role`, `adapter`, `model`
  - `source`: `'feature' | 'test' | 'assistant'`
  - `user_id` (FK `user` on delete set null), `turn_id` (nullable)
  - `attempt` int (1 = the user's request; 2 or more = failover)
  - `status`: `'ok' | 'error'`; `failure_kind` (nullable); `http_status` (nullable)
  - `latency_ms`, `input_tokens` (nullable), `output_tokens` (nullable)
  - `cost_usd` numeric(12,6) (nullable). It is a price snapshot taken at write time.
- No content columns.
- Indexes: `(created_at)`; `(feature, created_at)`; `(user_id, feature, created_at)`; partial
  `(created_at) WHERE status='error'`.

**ai_model_price**: `id`, `model` text UNIQUE, `input_usd_per_mtok` numeric(12,4),
`output_usd_per_mtok` numeric(12,4), `updated_by` (FK, set null), timestamps.

**ai_policy**: a single row (id `'singleton'` with a CHECK constraint):
- `feature_daily_calls` jsonb (nullable): `{feature: n|null}`
- `global_daily_token_cap` bigint (nullable)
- `assistant_daily_messages` jsonb, default
  `{"member":30,"project_manager":60,"admin":100,"super-admin":100}`
- `assistant_retention_days` int, default 30
- `assistant_tone` text (nullable)
- `updated_by`, `updated_at`

**ai_turn**: `id`, `user_id` (FK, cascade), `feature`, `conversation_id` (nullable), `status`
`'admitted' | 'ok' | 'error'`, `created_at`. Index `(user_id, feature, created_at)`. Transcript
retention never deletes these rows.

### 0036_ai_failover_event (with a rollback)

**ai_failover_event**: `id`, `created_at`, `feature`, `turn_id` (nullable), `from_slot_id`,
`to_slot_id` (nullable), `failure_kind`, `http_status` (nullable), `outcome`
`'recovered' | 'exhausted'`. Index `(created_at)`.

### 0037_ai_assistant (with a rollback), file `server/db/schema.ai-assistant.ts`

- Drop and re-add `ai_provider_slot_feature_check` so it includes `'assistant'`; edit
  `schema.ai.ts` to match.
- **ai_conversation**: `id`, `user_id` (FK, cascade), `title`, `created_at`, `last_message_at`.
  Index `(user_id, last_message_at desc)`.
- **ai_message**: `id`, `conversation_id` (FK, cascade), `role` `'user' | 'assistant'`, `content`
  text, `status` `'ok' | 'error' | 'aborted'`, `tools` jsonb (tool names only), `created_at`. Index
  `(conversation_id, created_at)`.
- The rollback deletes the `'assistant'` slots before restoring the old CHECK.

## 2. Call path (`ai.run.ts`, owned by B1)

Signatures:
- `runTool(ctx: AiCallCtx, call: ToolCall, opts?) → Promise<{ value: unknown; cfg: ResolvedAi; usage: AiUsage|null }>`
- `runStream(ctx, req: ChatRequest, opts & { signal }) → AsyncGenerator<StreamEvent>`
- `AiCallCtx = { feature; userId: string|null; source: 'feature'|'assistant'; turnId? }`

Per call:
1. `admitCall(ctx)` from `ai.quota.ts`. On refusal, throw `AiQuotaError { resetAt }`.
2. `resolveChain(feature)` from `ai.chain.ts`. Order: feature primary → default primary or env →
   feature backup → default backup. Drop duplicate slot ids.
3. For each candidate, skip it if `breakerAllow(slotId)` is false. Otherwise call the adapter, then
   `recordUsage(...)` (fire-and-forget, logs on error) and `breakerReport`.
4. On failure: if `failoverAllowed(kind)` is true and no delta has been sent yet, call
   `recordFailover` and move to the next candidate; otherwise rethrow.

- `ai.client.ts` and the adapters keep their API. `resolveAi` stays for availability checks.
- Provider test: keeps calling `callTool` on the chosen slot directly (no quota, no failover) and
  records `recordUsage({source:'test'})`.
- Services map `AiQuotaError` to 403 `AI_QUOTA_EXCEEDED` with
  `{error:'Kuota AI hari ini habis, coba lagi besok', code, resetAt}`.

Quota:
- Per-user calls: count ledger rows with `attempt=1` and `source='feature'` for today in the team
  time zone.
- Global token cap: sum of today's tokens, checked before the call. A bounded overshoot is accepted.
- Assistant turns: count `ai_turn` inside `pg_advisory_xact_lock(hash(user))`, then insert. The
  count is exact.

Breaker (C1):
- A globalThis map per slot: open after 3 consecutive failures; cooldown 30 s doubling to 5 min;
  half-open lets one probe through.
- A "hard" red flag in memory for auth, not_found, unsupported and http_client. A successful test or
  save clears it.
- globalThis keys: `__simplePmAiBreaker`, `__simplePmAiPrices`.

## 3. APIs

B2 (session, super-admin):
- GET `/api/ai-providers/usage?range=14d`: totals for today and month, a daily series, by feature,
  by model
- GET `/usage/errors?cursor=` (paginated)
- GET/PUT/DELETE `/prices[/:id]`
- GET/PUT `/policy`

C1:
- PUT/DELETE `/api/ai-providers/:feature?role=backup`
- test with a role
- GET `/failovers?cursor=`
- the overview gains backup and breaker state

D2 (`/api/app/assistant*`): `scopes.ts` gets an explicit null before the `/api/app/` rule, plus
`PM_KEY_DENY` tests.
- GET `/status` → `{enabled, limit, used, resetAt}`
- GET `/conversations?cursor=`
- GET `/conversations/:id/messages?cursor=` (own conversations only, otherwise 404)
- DELETE `/conversations/:id` (T2 confirm "Percakapan ini akan dihapus permanen")
- POST `/messages {conversationId?, text≤2000}`. Quota and validation errors are plain JSON sent
  before the stream; otherwise the response is an SSE stream with events
  `meta{conversationId,turnId}`, `delta{text}`, `links[{kind,id,label,href}]`, `done`,
  `error{code,error}`.

Assistant tools (`server/assistant/assistant.tools.ts`), each called with the user's Principal and
returning facts with ids, max 20 rows:
- `my_tasks` → listTasks with scope mine and status/due filters
- `search_tasks` → listTasks with q
- `project_summary` → getProjectDetail / getProjectPlan
- `events_this_week` → listEvents
- `my_inbox` → listInbox, counts only

Rules (`assistant.rules.ts`): numbers only from the DATA, otherwise "tidak tahu". The `ai_policy`
tone is appended below the rules at lower priority.

Links: the model emits `[[tugas:ID]]` / `[[proyek:ID]]`. Only ids present in the facts are kept;
the rest are stripped (`assistant.links.ts`).

Retention: `assistant.retention.scheduler.ts` (globalThis, hourly tick, runs daily), deleting
conversations older than `assistant_retention_days` by `last_message_at`.

## 4. UI

B2: new page `/dev/ai-usage` "Pemakaian AI":
- stat tiles, showing "tarif belum diisi" when no price is set
- a 14-day chart
- by-feature and by-model tables (desktop table plus mobile cards)
- recent errors
- Tarif model (CRUD)
- Batas: feature daily calls, global token cap, assistant role limits, retention, tone

C1: `/dev/ai` rows get a "Cadangan" slot, breaker/red badges and a failover events panel.

D3: header button "Asisten" via `actions` in `app/routes/app/layout.tsx:70`.
- The panel is a Drawer (right, size lg), full screen below `sm`.
- It has a conversation list, a message list with Anchor links, and a Textarea composer with a
  loading/stop button.
- It shows the quota state with resetAt, an empty state, and "Coba lagi".
- `app/lib/assistant-stream.ts` parses SSE from a fetch POST.

## 5. Work packages

Each file has exactly one owner per wave.

### F0 (W0), Foundation

- Owns:
  - `server/db/schema.ai-usage.ts`, `schema.ai-assistant.ts`, `schema.ts` (index), `schema.ai.ts`
    (check)
  - migrations 0035-0037 with `meta/*`, `rollback/0035-0037`
  - `ai.features.ts` (+assistant, label 'Asisten')
- Stubs with final signatures:
  - `ai.run.ts` (passthrough to resolveAi + callTool)
  - `ai.chain.ts`, `ai.breaker.ts`, `ai.failover.ts`, `ai.usage.record.ts`
  - `ai.pricing.ts` (`costUsd(model, usage)`, `invalidatePrices()`)
  - `ai.quota.ts`, `ai.stream.ts`, `ai.stream.types.ts`
  - `ai.usage.badge.ts` (returns null)
  - `server/api/ai-ops.ts`, mounting the empty routers `ai-providers.usage.ts` / `.prices.ts` /
    `.policy.ts` / `.failovers.ts`
  - `assistant.dto.ts` with the frozen SSE contract
- Registrations:
  - `server/api/index.ts` `.use(aiOpsApi)`
  - the five places for `/dev/ai-usage`: `app/routes.ts`, super/layout NAV, QuickLinks,
    `console-pages.ts` plus its count, `sidebar-badges.ts` → `aiUsageBadge`
  - a placeholder `app/routes/super/ai-usage.tsx` with meta and guard
  - `AUDIT_ACTIONS` `AI_PRICE_UPDATE` and `AI_POLICY_UPDATE`, plus `ACTION_META`
- Runs the dev and test migrations.
- Tests: `tests/db/ai-migrations.test.ts` (tables exist, the CHECK accepts 'assistant', ai_policy
  has one row) and the console-pages test update.
- Everything else is forbidden.

### B1 (W1), Ledger + pipeline

- Owns:
  - `ai.run.ts`, `ai.usage.record.ts`, `ai.pricing.ts`, `ai.provider-test.ts`
  - the 4 `server/ai/*.service.ts` and their route error mappers (`app-tasks.draft.ts`,
    `app-projects.draft.ts`, the meeting routes, `ai.respond.ts`) for `AI_QUOTA_EXCEEDED`
- Forbidden: `ai.resolve.ts`, chain, breaker, failover, quota, stream, UI, migrations.
- Tests:
  - `ai.run.test.ts`: ok/error/test rows recorded, never content, attempt numbering
  - `ai.pricing.test.ts`: null price gives null cost
  - `tests/api/ai-quota-response.test.ts`

### B2 (W1), Report + pricing + policy + quotas

- Owns:
  - `ai.quota.ts`, `ai.policy.repo.ts`, `ai.usage.report.ts`, `ai.usage.badge.ts`
  - `ai-providers.usage/prices/policy.ts`
  - `app/routes/super/ai-usage.tsx`, `app/components/ai-usage/*`, `app/lib/ai-usage-api.ts`
- Forbidden: `ai.run.ts`, the services, `ai.tsx`, migrations, `scopes.ts`.
- Tests:
  - `ai.quota.test.ts`: null = off, per-user per feature, global cap, day boundary in WITA/WIT,
    resetAt = next local midnight
  - `ai.usage.report.test.ts`
  - api `ai-providers.usage.test.ts`: admin 403, super-admin 200, pagination
  - `ai-providers.policy.test.ts`: validation, audit

### C1 (W1), Failover + breaker

- Owns:
  - `ai.chain.ts`, `ai.breaker.ts`, `ai.failover.ts`, `ai.resolve.ts` (loadSlots currently skips
    non-primary at about line 45)
  - `ai.slots.repo.ts`, `ai.slots.view.ts`, `ai.overview.ts`, `ai.badge.ts`
  - `ai-providers.ts`, `ai-providers.schema.ts`, `ai-providers.test-call.ts`,
    `ai-providers.failovers.ts`
  - `app/routes/super/ai.tsx`, `app/components/ai-providers/*`
- Keep routes ≤150 lines: move logic into an `ai.slots.save` service.
- Forbidden: `ai.run.ts` and the ledger files.
- Tests:
  - `ai.breaker.test.ts`: open after 3 failures, cooldown 30 s → 60 s → … capped at 300 s, single
    half-open probe
  - `ai.chain.test.ts`: precedence and dedupe
  - `ai.failover.test.ts`
  - api `ai-providers.backup.test.ts`

### D1 (W1), Streaming + assistant core (no API)

- Owns:
  - `adapters/openai.stream.ts`, `adapters/anthropic.stream.ts`, `adapters/sse.ts`
  - `ai.stream.ts`
  - `server/assistant/{assistant.tools.ts, assistant.rules.ts, assistant.prompt.ts,
    assistant.links.ts, assistant.plan.ts}`
- First task: probe gateway streaming plus the usage chunk.
- Forbidden: `adapters/*.adapter.ts` and `http.ts` (read-only; new exports go in a new file),
  `ai.run.ts`.
- Tests:
  - `openai.stream.test.ts` and `anthropic.stream.test.ts`: deltas, usage, length → truncated,
    mid-stream error
  - `assistant.links.test.ts`: unknown id stripped
  - `assistant.tools.test.ts`: a non-member sees nothing
  - `assistant.rules.test.ts`: tone cannot remove the core rules

### D2, D3, X1 (W2)

**D2, API + persistence + retention**
- Owns: `server/assistant/{assistant.service, assistant.turn, assistant.conversations.repo,
  assistant.retention, assistant.retention.scheduler}.ts`, `server/api/app-assistant.ts`,
  `app-assistant.conversations.ts`, `server/api/app.ts`, `server/api/index.ts` (scheduler start),
  `scopes.ts` and `scopes.pm.ts` and their tests.
- Tests: `app-assistant.test.ts` (401, SSE order, another user's conversation → 404, role limit →
  403), `assistant.turn.test.ts` (concurrent admission is exact), `assistant.retention.test.ts`.
- Must test a real streamed Response through apiErrorPlugin, compression, maintenance and the
  writeLimiter, and that a client abort sets message status 'aborted' while the ledger row is still
  written.

**D3, UI**
- Owns: `app/components/assistant/*`, `app/lib/assistant-stream.ts`, `app/lib/assistant-api.ts`,
  `app/routes/app/layout.tsx` (and `AppFrame.tsx` / `DesktopTopbar.tsx` only if the mobile header
  doesn't render `actions`).
- Test: `tests/assistant-stream.test.ts`.

**X1, hardening + docs**
- Owns: `tests/ai/ai.pipeline.e2e.test.ts` (a fake provider via Bun.serve covering failover,
  breaker, ledger and quota 403), the README AI section, `docs/decisions/00xx-ai-ledger-failover.md`.

### Rules for every package

Every suite uses `DATABASE_URL_TEST` and `spyOn` for auth (never `mock.module` on guard). Contract
stubs are frozen by F0; changing a signature in W1 needs coordinator approval. Later schema fixes
are written only by one child the coordinator designates after a wave merges, numbered 0038 and up.

## 6. Merge order and verification

- W0: merge F0, migrate the dev and test DBs, typecheck, full suite run serially, smoke:prod:local.
- W1: merge in the order C1 → B2 → B1 → D1. After each merge: typecheck and the touched tests. After
  the wave: the full suite run serially, then smoke:prod:local.
- W2: merge D2 → D3 → X1, then smoke:binary (throwaway secret; separate LOCAL_PG/S3 dirs and ports
  such as 54419/54420; never commit the simple-pm binary), then the CHANGELOG.

## 7. Risks

- SSE buffering through the plugins.
- Gateways rejecting `stream_options`.
- A second module copy in the SSR bundle (use globalThis).
- Ledger write cost: fire-and-forget, with no empty catch.
- Ledger growth: add a retention item to HUTANG later.
- The model inventing numbers: mitigated by facts-only context.
