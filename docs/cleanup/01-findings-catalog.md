> Temporary migration artifact · Phase 1 · Retire each item when its check and regression tests own the contract. This is not permanent architecture guidance.

# Findings catalog

Audited commit `55301f6b26e63a4aa8e8187d094431ac35ef6344`. Start with [execution order](03-execution-roadmap.md) and consult the [prose audit](02-prose-and-adr-audit.md) before trusting a rule. No source, dependency, lockfile or configuration changes were made to the checkout.

## What failed and what passed

| Run | Observed result |
| --- | --- |
| Checkout, `pnpm check`, Node 20.19.5, pnpm 9.7.0 | Exit 2. Turbo completed 3/9 tasks successfully. Lint stopped at a nested Biome root under ignored `.claude/worktrees/`. Prisma generation lacked `DATABASE_URL`. Design system and web lacked Base UI / Phosphor modules. Internationalization saw incompatible Next request types. Storage passed 27 tests and failed to load two suites missing `sharp`. Downstream tasks were blocked. |
| Isolated `git archive HEAD`, Node 22.23.3, pnpm 10.24.0, frozen install with install scripts disabled, workflow placeholder URL | **24/24 tasks passed uncached**. One Prisma generation, one root Ultracite check of 723 files, 15 typechecks and seven Vitest runs. 103 test files, **713 passing tests**. No lint fixes. |
| Vitest breakdown, files / tests | app 61 / 341, player 10 / 54, api 3 / 7, database 20 / 242, storage 7 / 32, push-notifications 1 / 21, streak-cromo 1 / 16. |
| Gate limits | `package.json:14`, `turbo.json:17` and `.github/workflows/check.yml:31` do not run the three Playwright specs, a production Next build, Knip, a clone check or an import policy. Type generation uses a placeholder, not a live database. |

Use the clean result to judge the commit. The failed local result is independently reproducible setup debt. Do not mask nested worktrees by disabling lint across the repository. The read-only audit used a scratch tree, isolated tool caches and temporary reports outside the checkout. The host needed `GIT_CONFIG_COUNT` unset for Git because its injected key was incomplete.

## Measurement contract

**All** means 654 tracked TS/TSX/MTS/JS/MJS files, 83,338 physical lines, including 14 files outside the workspaces. **Workspaces** means 640 of those files in `apps/` and `packages/`, 81,369 lines. **P** is a repeatable product-source proxy, 475 files and 58,824 lines. Start in workspaces and exclude directory segments `__tests__`, `e2e`, `test`, `scripts`, `prototype`, and suffixes `.test.*`, `.spec.*`, `.config.*`, `.d.*`. It includes shared components, potentially unused modules, `e2e-client.ts`, the worker and eight `prototype-dd-05` files imported by the player route. Counts measure source, not traffic. A match can appear in several rows. Line anchors refer to this commit.

```sh
# In an isolated checkout of this SHA, using the versions above
pnpm install --frozen-lockfile --ignore-scripts
export DATABASE_URL=postgresql://ci:ci@127.0.0.1:5432/loadzone_ci
pnpm check
pnpm dlx knip@5.88.1 --reporter json --no-progress
pnpm dlx jscpd@4.0.5 --min-lines 5 --min-tokens 50 --max-lines 5000 --max-size 1mb \
  --mode mild --reporters json --output /tmp/loadzone-clones \
  --ignore '**/node_modules/**,**/.turbo/**,**/.next/**,**/generated/**' \
  --format typescript,tsx,javascript apps packages
```

Knip resolved to 5.88.1 via `@5`. The first in-place attempt could not load Playwright. The numbers below come from the frozen tree using default workspace discovery, including tests and entry semantics. Read the JSON object after dotenv startup lines. Keep stderr and fail on missing/invalid JSON or configuration errors. Never auto-fix this report.

| Tool / predicate | Raw result | Interpretation |
| --- | --- | --- |
| Knip | 73 file candidates (25 app, 39 package, 9 other), 157 value exports, 69 types, 37 dependencies, 7 dev dependencies, 5 unlisted references, 5 binaries, 2 unresolved references, 1 duplicate export group. 119 issue records plus the file list. | P contains 50 of the file candidates, 152 value exports and 59 types. The unresolved Knip entries concern the Next TS plugin. See F13 for false positives. |
| jscpd | 180 clone pairs, 2,791 / 99,810 tool lines (2.80%), 23,280 / 789,262 tokens (2.95%). 871 format-source entries representing 625 distinct paths. | 96 pairs with both endpoints in P, 54 across files and 42 within a file. Their reported lengths sum to 1,725 lines. Formats overlap. Neither line count measures deletable LOC. |
| TS 5.9.3 import graph | All 1,581 resolved code references / 1,542 unique directed file edges. Value only 1,433 / 1,418. P 1,303 / 1,280, value only 1,189 / 1,186. | **0 file cycles**, including type edges. 0 P workspace and feature cycles. One workspace-level cycle across all code, confined to scripts. 605 P cross-workspace references. |
| Boundaries | 19 unexported package subpath references in 14 files, one also undeclared. 3 resolved relative workspace escapes outside P. Staff feature-to-feature imports 16 all, 15 P (13 value, 2 type). | 14 P feature imports address a subpath. No checked-in feature export map makes all 14 illegal today. F14 distinguishes actual package violations from a proposed rule. |
| Client and server | P has 165 client roots and 26 module-level server-action files, 80 exported async function declarations plus one async arrow. 16 Route Handler files. 17 TSX files import a value from the DB root, all outside client traversal. | 247 P files reachable from client roots, 0 reaching the Prisma singleton or a `server-only` import. Direct database references from client roots are 15 type-only and 10 value imports of leaf modules. One indirect environment path deserves separation. |
| Physical size | All 20 files >500 lines, 3 >1,000. P 14 and 2, respectively. | The third >1,000 is a 1,614-line test. Size screens for mixed responsibilities. It cannot prove them. |
| Prisma-shaped calls | 405 all / 277 P. Of these, 42 / 21 are lexically inside iteration, including 14 / 10 reads. 10 explicit `$transaction` calls, all P. | Counts exclude two Map deletes and one IndexedDB delete from the loose P search. They omit helper-mediated fan-out. A transaction call count cannot establish atomicity. |

**Reproduction predicates.** Traverse TypeScript `createSourceFile` with parent pointers and `forEachChild`. Resolve relative, workspace-local `@/` and `@repo/` specifiers through explicit exports then source paths, extensions and directory indexes. Include imports, re-exports, import types and literal `require` / `import()`. Remove explicit type-only declarations and all-type named lists for the value graph. Collapse endpoints by workspace or by `apps/app/features/<name>` for aggregate cycles, ignoring intra-group edges. Count mutually reachable sets including self-loops. Stop client traversal at a file-level `"use server"` directive. No bundle inspection. Of 30 unmatched local-like references, 26 address generated Prisma code, two installed Playwright files and two a missing `scripts/ralph/shared.mjs` from `scripts/ralph-opencode/shared.mjs:2` and `scripts/ralph-opencode/shared.mjs:4`. One computed dictionary import at `packages/internationalization/index.ts:17` is outside literal resolution. External package internals and data files are outside the graph.

For DB calls count `(database|db|tx|transaction).<model>.<method>()` with methods `findMany|findUnique|findFirst|count|aggregate|groupBy|create|createMany|update|updateMany|delete|deleteMany|upsert`, optional `OrThrow`. Ancestor loop or `.map/.flatMap/.reduce/.forEach` marks iteration. For direct multi-write screening count the seven named mutation methods in each exported async function declaration, including branches. For hooks and timers match the last callee segment. Count empty blocks by statement count, ignoring comments.

### Strict report, no fixes

The typed pass covered all 628 workspace `.ts` and `.tsx` files, 474 in P, with no parser failures. It used ESLint 9.39.1, typescript-eslint 8.48.1 with project service, TypeScript 5.9.3 and eslint-plugin-react-hooks 7.0.1. The worker is JS and received only the syntax scan. The typed findings below are stricter than the checked-in gate.

| Check | All in stated scan | P |
| --- | ---: | ---: |
| `@typescript-eslint/no-floating-promises`, `{ignoreVoid:false,checkThenables:true}` | 24 | 13 |
| `@typescript-eslint/no-unsafe-type-assertion` | 86 | 59 |
| `react-hooks/set-state-in-effect` / `react-hooks/exhaustive-deps` | 11 / 1 | 11 / 1 |
| Non-const assertions / nested `as unknown as` / explicit `any` / postfix non-null, syntax | 209 / 25 / 3 / 0 | 136 / 15 / 3 / 0 |
| `void` expressions / `.catch` calls / zero-parameter catch callbacks | 27 / 38 / 26 | 16 / 16 / 15 |
| `.catch(() => null)` / empty catch callbacks | 11 / 3 | 8 / 3 |
| Catch clauses / no binding / empty block | 134 / 80 / 19 | 118 / 71 / 16 |
| `useEffect` / `useLayoutEffect` / `setTimeout` / `setInterval` | 74 / 1 / 20 / 1 | 72 / 1 / 12 / 1 |
| Parsed comment spans / lines touched / suppression comments | 842 / 1,584 / 46 | 580 / 1,244 / 44 |

## Findings with runtime consequences

**Probe** means an assertion passed against the checked-in functions transpiled in memory under Node 22 in UTC. Database delegates, staff context, invalidation and timers were doubles. No database or browser was driven. **Trace** means source and caller evidence only. These observations establish reachable behavior or a conditional failure, never frequency in production.

| Evidence | Observed outcome | Why it matters |
| --- | --- | --- |
| Probe · F01 | The four inclusive query ranges covered 8, 29, 8 and 8 dates. With load 1 every day, the ratio was 32/29 ≈ 1.10345. | A flat workload should produce 1 over matching 7- and 28-day periods. |
| Probe · F02 | `updateTeamTimezone("Europe/Mad")` reported success and passed the partial zone to the write. `toCivilDateString` then threw `RangeError`. | A pause while typing can break rendering of the staff shell. |
| Probe · F03 | Two successful lineup saves replacing A with B, ten unchanged starters, no bench or substitutions. 11 lineup rows, 12 attendance rows with 95 minutes each. Season aggregation returned **1,140 instead of 1,045** minutes. | A removed starter still contributes to season totals. The fixture started without manual minutes. |
| Probe · F04 | Empty location, notes and both reminders reached the update as `undefined`. Empty description reached it as `null`. | Clearing a previously set value silently requests omission for four fields. |
| Probe · F05 | Timer completion followed by blur invoked the save twice. Two threshold actions with one initial snapshot both returned success. The last payload had soreness 3 and energy null after energy 3 had been saved. | Duplicate writes amplify a lost-update risk across editors. The probe controls interleaving and does not measure DB contention. |
| Probe · F06 | Injected failure deleting the original membership after successful destination creation. The in-memory store retained both. | The operation rejects after a partial change. No rollback boundary surrounds the calls. |
| Trace · F07–F08 | Password reset has no sender, push opt-out ignores an unsuccessful HTTP result, and two overlapping reminder runs can deliver before competing for the ledger key. | A successful return, a completed request and confirmed delivery have different meanings. |

## Forbidden pattern families

Each **wall** specifies future executable behavior and the literal diagnostic. No rule was installed in Phase 1. Each count is a starting inventory, with an explicit unit. Apply the [same per-occurrence ratchet](03-execution-roadmap.md#the-gate) to each listed baseline. Characterize before enabling the wall. A bug observation is temporary evidence, never the permanent expected behavior.

### F01 · Inclusive dates built from a full window subtraction

**4 predicates, two lower bounds.** `apps/api/app/cron/stats/route.ts:75`, `apps/api/app/cron/stats/route.ts:83`, `apps/api/app/cron/stats/route.ts:105`, `apps/api/app/cron/stats/route.ts:156`, `apps/api/app/cron/stats/route.ts:165`. Date-only entries include both endpoints. Copying these predicates spreads the extra day into acute load, chronic load, recovery and RPE. The separate team sheet uses slices of 7 and 28 at `apps/app/features/carga/microcycles.ts:294`. Do not merge the two formulas.

**Wall.** In the stats Vitest mock evaluate the actual `where.date` against daily rows from D−29 to D+1. Assert sets D−6…D and D−27…D and a unit ratio. Track four old inclusive range sites until the correction. **“Count today once. Select exactly 7 or 28 civil dates ending at D and verify the first excluded date.”**

**First / done.** Extend `apps/api/__tests__/stats-cron-rpe-average.test.ts:16`, whose mock currently ignores filters. Freeze D at a month boundary, exercise missing days, zero RPE, attendance precedence and DST. Semantic PR. Replace duplicate lower-bound math, preserve null behavior and keep batching separate. Do not silently rewrite past snapshots.

### F02 · Boundary data trusted after a superficial check

**3 length-only team timezone schemas and 1 unvalidated JSON use among 4 request JSON reads.** `apps/app/features/settings/actions/settings-field-actions.ts:62`, `apps/app/features/settings/actions/team-settings.ts:27` and `apps/app/features/settings/actions/team-settings.ts:44`, `apps/app/app/api/chat/route.ts:31`, `apps/app/features/minutes/minutes-banner.tsx:30`. A type annotation on JSON validates nothing. The three push bodies use Zod, but malformed JSON falls into their broad 500 handlers. Copying the timezone schema makes incomplete text durable.

**Wall.** Type-check all three parsed timezone outputs against one validated schema type. Its refinement must successfully construct `Intl.DateTimeFormat` with the trimmed nonempty zone. In Route Handlers require `request.json()` to feed an `unknown` binding and runtime parser before property access or application calls. Test malformed syntax separately. **“Validate the timezone with Intl before writing. Parse request JSON as unknown against the endpoint schema and return 400 on malformed input.”**

**First / done.** Test partial, invalid, valid and previously malformed stored zones through the action and staff render. For all four handlers test invalid syntax, wrong shape and a valid request with downstream calls mocked. Preserve current access checks. Use the installed AI SDK’s `safeValidateUIMessages` for the chat array. Separate semantic PRs for zone and request parsing. Remove duplicate schemas, keep the last valid zone on failed edits, expose repair for bad rows, and prove invalid requests never initiate mutations or model calls. Move the template ensures at `apps/app/features/settings/actions/team-settings.ts:81` and `apps/app/features/settings/actions/team-settings.ts:185` behind validation. No silent timezone substitution.

### F03 · Multiple writers disagree on what minutes a save replaces

**1 lineup replacement path with 1 current-ID-only attendance loop. 2 separate session-level minute columns with independent setters.** `apps/app/features/minutes/actions.ts:91`, `apps/app/features/minutes/actions.ts:171`, `apps/app/features/minutes/actions.ts:199`, `apps/app/features/players/total-match-minutes.ts:73`, `apps/app/features/sessions/actions/set-session-duration.ts:53`. Removing a former starter from the bench is possible at `apps/app/features/minutes/match-lineup-editor.tsx:569`. The separate end-of-session banner writes `durationMinutes` while the training prompt and load use `sharedMinutes`. That divergence is confirmed, its intended meaning is unresolved. Do not unify historical data on inference.

**Wall.** A stateful Vitest double must run two saves and the real season reducer. Assert exact membership of derived rows, minutes conservation for an uninterrupted match, and preservation of unrelated attendance. Add a read/write contract for each session-level control. **“Reconcile removed lineup players inside the save transaction. Preserve independent attendance and write the minute field used by the named calculation.”**

**First / done.** Extend `apps/app/features/minutes/actions.test.ts:119` for replacement, removed bench, re-entry, hand-entered data, substitution, sending-off and rollback. Semantic PR. Determine prior members before deletion and clear only obsolete derived values. Preserve status, notes and proven manual values. If provenance is ambiguous, characterize that conflict before changing records. Only consolidate duplicate duration controls when their business meaning is confirmed. No blanket attendance delete.

### F04 · Blank form fields converted to omitted updates

**29** `formData.get(…) || undefined` expressions across all source, all P. **4** nullable session fields pass straight through. See `apps/app/features/sessions/actions/session-actions.ts:211`, `apps/app/features/sessions/actions/session-actions.ts:215`, `apps/app/features/sessions/actions/session-actions.ts:252`, `apps/app/features/sessions/components/edit-session-form.tsx:228`, `packages/database/prisma/schema.prisma:710`. The same payload feeds single and series writes. Copying optional create semantics into edit handlers can keep a reminder enabled after staff clear it. Scope at line 217 legitimately defaults. Player date parsing at `apps/app/features/players/actions/player-actions.ts:54` explicitly normalizes absence.

**Wall.** TS AST match a logical OR with left call `formData.get` and right identifier `undefined`. Ratchet 29 syntax hits and test the four update keys as a matrix. **“Distinguish missing, cleared and supplied fields. For nullable updates write null on clear, omit only a missing key and preserve numeric zero.”**

**First / done.** Characterize update payload and persisted read-back for omission, blank, whitespace, zero and nonzero in both scopes. Preserve type and range checks. Semantic PR. Reuse `blankToNull` for present text and put nullable handling before numeric coercion. No blanket codemod across create and update.

### F05 · A blur issues a new write, and a field save replaces a snapshot

**11 P flush calls**, 10 on routed forms and one in the orphaned policy form. **1** threshold action reconstructs all five values. `apps/app/features/settings/hooks/use-settings-autosave.ts:81` and `apps/app/features/settings/hooks/use-settings-autosave.ts:92`, `apps/app/features/settings/components/wellness-settings-form.tsx:87`, `apps/app/features/settings/components/equipo-settings-form.tsx:108`, `apps/app/features/settings/actions/settings-field-actions.ts:256`. The timer removes the key, yet flush invokes the supplied closure unconditionally. The generation guard filters some stale completions, not writes already sent. Copying this hook makes a no-op blur persist data.

**Wall.** Replace the existing flush signature with `flushDebounced(fieldKey: string): void`. Store the pending callback once with its timer, consume and remove it once. Typecheck rejects every second callback argument. Add a Vitest two-writer test whose reads both precede the first update. **“Flush only the pending field edit. Save the changed metric against current data and preserve concurrent edits to other metrics.”**

**First / done.** Fake timers at 299 and 300 ms, unchanged blur, late blur, replacement input, team change, unmount and rejected request. Separately test concurrent different metrics, clearing the last metric and conflict handling. Two semantic PRs. Delete duplicate callback construction across callers. Replace the stale full-object write with a guarded update against the original stored value and re-read on conflict, or a single validated atomic field update. A plain transaction around an earlier snapshot is insufficient. Verify zero writes for no edit, one per completed edit and both independent changes retained.

### F06 · Multi-write operations with no rollback boundary

**17 P exported async function declarations contain at least two direct write sites. 5 are in staff identity** and have no local transaction. `packages/database/staff-identity.ts:518`, `packages/database/staff-identity.ts:741`, `packages/database/staff-identity.ts:875`, `packages/database/staff-identity.ts:931`, `packages/database/staff-identity.ts:1400`. These are invitation issuance, acceptance, reset request, reset completion and transfer. They use the full client through the cast in `apps/app/features/clubs/actions.ts:32` and its peers. Transfer creates before deleting at line 1408. Retrying can then hit the duplicate check. The screen misses transitive work such as club creation followed by coordinator attachment at line 1272. The other 12 matches include mutually exclusive branches and real transactions.

**Wall.** In identity writes require the app call into each atomic operation to occur with the transaction parameter of `database.$transaction(async tx => …)`. Resolve callee symbols, including aliases. Reject use of the outer database inside that callback. Add failure-injection tests at each write. **“Commit related staff changes together. Pass the transaction client to every write and perform delivery only after commit.”** A structural `Pick` alone also accepts the root client. Test rollback, not just argument types.

**First / done.** Extend `packages/database/__tests__/staff-identity.test.ts:1464`. Fail after create, before delete and on invitation update. Check duplicate destination, existing user, last coordinator, concurrent changes and retry. Preserve intentional expiry bookkeeping on rejected flows. One semantic PR per operation. Delete compensating fragments or duplicated request types. Require zero partial changes in a disposable database. Do not hold a transaction over transport.

**Adjacent trace.** `apps/player/app/[token]/actions/save-entry.ts:271` atomically replaces one form's answers and metrics. Streak and care work runs after commit at lines 333 and 338. The outer handlers at 364 and 375 report save failure on any thrown follow-up. Test each failure independently, including a retry and the other form's answers. Distinguish a committed submission from a failed follow-up. Do not retry the whole save to repair a secondary calculation. Similarly, `apps/app/features/injuries/actions/injury-actions.ts:181` creates an injury before the conditional link at 197 and ignores its affected count. Characterize a zero-row link and concurrent promotion before making the pair atomic.

### F07 · Logging an intent mistaken for completed delivery

**3 named delivery functions with no transport**, two staff functions and one explicit development stub. `apps/app/features/settings/actions/staff-password-actions.ts:31`, `apps/app/features/settings/actions/staff-invite-actions.ts:42`, `packages/database/care-alerts.ts:518`, `apps/app/features/settings/components/forgot-password-form.tsx:19`, `apps/app/__tests__/staff-password-actions.test.ts:53`. The reset action calls a logger and returns success. The form promises email. The test only checks action success and invocation. The invitation has a usable copy-link path. The care ledger records a flag, which proves neither a Guardian channel nor delivery.

**Wall.** Resolve all `deliver*` functions in staff actions and care alerts. Reject a body whose only side effect is logging, including a development conditional. For any UI offering email, require a mocked transport-handoff assertion for an eligible fixture. **“Do not label a log as delivery. Hand off to a tested sender or remove the delivery promise and keep the supported action.”**

**First / done.** Characterize neutral reset responses for present and absent users, current invite copying and care policy blocking. Keep personal details and links out of logs. Semantic PRs per channel. If no approved sender exists, remove unsupported delivery claims and dead loggers, retain neutral responses and the existing manual invite flow. If email is required, verify one actual handoff to a test sink before claiming readiness. Do not add a second mail API. Care classification and storage must still work without transport.

### F08 · Push side effects and their records can disagree

**2 send-before-ledger paths and 2 subscription handlers with separate endpoint and consent writes.** `apps/api/app/cron/reminders/route.ts:170`, `apps/app/features/wellness/actions/remind-pending-players.ts:347`, `apps/api/app/api/push/subscribe/route.ts:90`, `apps/api/app/api/push/unsubscribe/route.ts:91`, `apps/player/app/[token]/components/push-prompt.tsx:223`. The second sender is a Knip candidate. The cron checks existing dispatches first. Concurrent calls can both notify before the unique key at `packages/database/prisma/schema.prisma:613` rejects one record. Opt-out swallows every delete failure. The UI also ignores HTTP status and sets local state to off.

**Wall.** Trace `sendPushToPlayer` followed by `pushDispatch.create` in the same block or its branches. Test the actual dispatch key with concurrent jobs. Enforce that both subscription mutations receive the same transaction client as the consent update. Require the opt-out result to branch on `response.ok`. **“Claim the session/player/kind/origin before sending. Commit endpoint and consent together and confirm HTTP success before reporting opt-out.”**

**First / done.** Test overlapping jobs, clock boundaries, eligibility, no devices, partial send, provider timeout and record failure. Exercise already-absent endpoint, failing delete/update, browser rejection and HTTP 500. Semantic PRs per sender or subscription operation. Delete the unused sender if verified. Use the existing unique key to admit one dispatcher, define retry for known zero sends and surface ambiguous outcomes without blind redelivery. No transaction across network calls. Make opt-out retryable even if the browser subscription is already gone. Verify the persisted ledger and visible state, without promising exactly-once external delivery.

### F09 · Discarded rejections and failure paths that cannot retry

**13 P typed floating promises, 16 empty catch blocks, 3 empty rejection callbacks, 8 callbacks returning null.** Counts overlap with F05 and F08. `apps/app/features/minutes/minutes-editor.tsx:25` and `apps/app/features/minutes/minutes-editor.tsx:67`, `apps/app/features/sessions/components/session-duration-banner.tsx:141`, `apps/app/features/settings/hooks/use-settings-autosave.ts:55`, `apps/app/features/analysis/components/analysis-chat.tsx:39`. Training sets pending before the await and only changes the message on rejection. Duration clears pending only on resolution. A failed transport can leave either save disabled. Autosave can reject outside its result handling. In contrast, the branding form at `apps/app/features/settings/components/club-settings-form.tsx:105` checks the null and rolls back its preview. A zero-argument catch is not proof of silence.

**Wall.** Use the typed floating rule and options above. TS AST report `CatchClause.block.statements.length === 0` and inline `.catch` callbacks with zero statements or literal null body. Key exceptions to the specific call. **“Await or return this promise, or handle rejection explicitly. Restore pending state in finally and retain the user's input for retry.”**

**First / done.** Test resolved failure, transport rejection, successful retry, one toast, retained edits, correct button state and no unhandled rejection. Exercise blocked storage and absent thumbnails separately. Semantic PR per control. Remove redundant catch layers and duplicate resets. `void`, a dummy log, a blanket null or a suppression cannot close an item. Allow genuinely optional work only with a tested fallback.

### F10 · Per-row database reads inside roster loops

**10 P direct reads in loops**, alongside 11 writes. Six reads in stats, one reminder eligibility read, two staff reads and one demo catch-up read. `apps/api/app/cron/stats/route.ts:32` and `apps/api/app/cron/stats/route.ts:42`, `apps/api/app/cron/reminders/route.ts:88`, `packages/database/staff-identity.ts:1014`, `packages/database/demo-team-catchup.ts:178`. The stats happy path performs **1 + S + 6P** top-level Prisma calls for S seasons and P roster visits, five reads and one upsert per visit. This is not a measured SQL round-trip count. Reminder injury reads at line 261 occur before either due check. A slug collision probe at `packages/database/staff-identity.ts:1221` is a different, data-dependent retry.

**Wall.** Use the loop predicate above for reads. In Vitest compare delegate counts for 1 and 20 players on one team and enforce zero injury queries on non-due sessions. **“Fetch roster data in one scoped query per batch, index by player and date, and keep reads independent of roster length.”**

**First / done.** Snapshot exact outputs for empty teams, multiple seasons, nulls, zero RPE, attendance, timezones and skipped reminders. Fix F01 first. One semantic PR per loop. Remove overlapping reads by selecting the required range once per bounded batch, correlate attendance by player and session, and prove identical results with bounded reads. Do not replace sequential queries with unbounded `Promise.all` or require identical treatment of writes.

### F11 · Type assertions used as an integration contract

**59 P typed unsafe assertions. 15 P double assertions, 8 of those to the same staff client. 3 explicit any nodes in one file.** `packages/database/staff-identity.ts:153`, `apps/app/features/clubs/actions.ts:32`, `apps/app/app/(authenticated)/settings/usuarios/page.tsx:37`, `packages/database/check-in-questionnaire-store.ts:90`, `packages/design-system/components/moving-border.tsx:35`. The 129-line hand-written client mirrors delegates, including optional projections with fixed return shapes. Callers bypass assignability. The presentation reader checks only the discriminant before asserting the remaining JSON. Existing Biome exceptions at `biome.jsonc:41` and `biome.jsonc:51` protect two Knip candidates.

**Wall.** Run `@typescript-eslint/no-unsafe-type-assertion`, Biome `suspicious/noExplicitAny` and a nested TS assertion matcher with inner type `unknown`. Baseline separately. Compile real Prisma-client and transaction-client calls without casts. **“Use an inferred Prisma selection or a validated value. Narrow unknown at the boundary and remove the assertion, including any intermediate cast.”**

**First / done.** Characterize real selections, existing fake-client tests, malformed presentation options and valid variants. Replace the mirror with generated delegate types for actual selections and migrate callers in the same cutover. Reuse the draft presentation validator at `packages/database/check-in-questionnaire.ts:535`. Semantic except for verified unused components. Delete their exceptions with them. No cast moved into a helper, ambient broadening or `as never`.

### F12 · React state copied by effects and timers without ownership

**11 P synchronous state-in-effect reports**, including one player lab case, **1 missing-dependency report**, **4 P unassigned timeout expression statements** of 12 timers. `apps/player/app/[token]/components/session-page.tsx:177`, `apps/app/features/injuries/components/injury-log-form.tsx:78`, `apps/app/features/injuries/components/close-injury-dialog.tsx:43`, `apps/web/app/[locale]/(home)/components/cases.tsx:25`, `apps/web/app/[locale]/(home)/components/testimonials.tsx:31`. Session refresh can reset several local edits together. Two web effects queue work with no cleanup and two copy controls can race their own feedback. A new callback dependency can replay a success toast. None of the 72 effects is automatically a bug.

**Wall.** Enable both Hooks rules above. TS match `ExpressionStatement(CallExpression(setTimeout | window.setTimeout))` in P. For assigned timers require cancellation behavior in fake-timer tests. **“Derive render state or reset it on the owning key. Synchronize external work in an effect with complete dependencies and cancel pending timers.”**

**First / done.** Prove same-day refresh vs date switch, reopen on a different injury, rerender with a new callback, single toast per submission, repeated copy, API replacement and unmount. Semantic PRs per component pair. Delete mirrored state or reset only the affected subtree. No dependency-array autofix or zero-delay deferral. Preserve real scheduler behavior at `apps/player/app/[token]/lib/focus-advance.ts:41` covered by `apps/player/__tests__/focus-advance.test.ts:34`. Five of the 20 raw timer names are Playwright `test.setTimeout` calls.

### F13 · Unreachable parallel implementations and exports

**73 Knip file candidates, 50 in P, including 32 design-system files and 8 staff feature files. 157 value and 69 type candidates overall.** `apps/app/features/settings/index.ts:19`, `apps/app/features/settings/components/club-branding-card.tsx:47`, `apps/app/components/layouts/team-overview.tsx:185`, `apps/player/app/lib/offline-store.ts:31`, `apps/app/features/wellness/components/pending-reminder-dialog.tsx:24`. Copying a disconnected feature can revive a retired workflow. The policy page redirects at `apps/app/app/(authenticated)/settings/politicas/page.tsx:10`. The club page renders the other form at `apps/app/app/(authenticated)/settings/club/page.tsx:29`.

**Wall.** Run pinned Knip JSON and diff `(workspace,file,category,symbol)`. After testing framework discovery, declare real non-import entries individually, then regenerate the initial reviewed inventory once. **“Remove the unused export or unreachable implementation. If a framework owns this entry, identify its actual registration and test that path.”**

**First / done.** Verify registration, scripts, mocks, paths and entry consumers. `apps/player/app/components/sw-register.tsx:33` registers `public/sw.js`. Keep that worker. The unreferenced queue helper opens IndexedDB v1 while `apps/player/public/sw.js:162` opens v2. This is dormant incompatibility, not proof of lost live submissions. Check global error, robots, E2E configs, CI hooks and shims before deletion. Mechanical removal only after proof, one unreachable subtree at a time with its re-exports, stale mocks and exclusive dependency edges. No new import just to satisfy Knip.

### F14 · Imports bypassing ownership and public package exports

**19 cross-package subpaths missing from exports** (9 shared, 5 image preparation, 5 validation). **1** also lacks a manifest dependency. **14 deep staff feature references** plus one root reference in P. `packages/auth/server.ts:9`, `apps/app/features/settings/components/club-settings-form.tsx:11`, `apps/player/app/api/cromo-media/route.ts:3`, `apps/app/features/carga/screen.tsx:10`, `apps/app/features/players/components/player-detail-shell.tsx:26`. `packages/storage/package.json:11` declares none of those three paths. In the frozen tree, native Node resolution from the staff app returned `ERR_PACKAGE_PATH_NOT_EXPORTED` for all three subpaths using the D1 probe. TypeScript aliases at `apps/app/tsconfig.json:7` can resolve source while a package consumer cannot. Feature composition may be deliberate. Importing another feature's component-private utilities is especially fragile.

**Graph exceptions.** `packages/database/scripts/demo-club/media-store.ts:5` and `packages/storage/scripts/backfill-org-media.ts:17` make the aggregate cycle. Line 16 of the latter also reaches generated Prisma code, outside the resolved graph. The third resolved relative escape is a verification script outside workspaces. In the client graph `apps/player/app/[token]/components/push-prompt.tsx:8` reaches `apps/player/env.ts:1` and `packages/database/keys.ts:4`. This is environment coupling, not evidence that a secret reaches the browser.

**Wall.** Resolve imports and re-exports including types. Cross-workspace imports must use a declared dependency and its exported subpath when an export map exists. Reject relative escapes, new strongly connected components and client value paths to Prisma, server-only modules or DB configuration. For staff features reject new paths into a sibling's private directories unless that exact entry is designated public. **“Import a declared public entry. Keep Prisma and server configuration on the server, pass plain values to clients and compose sibling features at their owner.”**

**First / done.** Test storage URL resolution, upload preparation, server rendering, client environment props, sign-in composition, player detail and both route consumers. Verify unaliased package resolution as well as typechecks. Delete dead callers first, then expose only the existing safe leaf files actually used and declare the missing dependency. Pass the public client value directly. Remove unnecessary script coupling without creating a runtime package cycle. Permit named leaf entry points for genuine composition. No blanket wildcard, new barrel layer or ban on pure domain imports.

### F15 · Cloned decision logic and growing mixed-responsibility files

**96 P clone pairs and 14 P files over 500 lines.** `apps/app/features/settings/components/questionnaire-builder.tsx:348` and `apps/app/features/settings/components/questionnaire-builder.tsx:905` combine editing and publishing in 1,182 lines. `packages/database/staff-identity.ts:1348` sits alongside identity types, invites and reset in 1,460 lines. `apps/app/features/wellness/components/team-wellness-comparison-list.tsx:21` and `apps/app/features/wellness/components/team-wellness-comparison-table.tsx:29` repeat sleep and RPE presentation logic. The 730-line injury action module contains nine exported async functions. jscpd's largest P match is a 70-line intra-builder token match. Repeated markup or matching tokens alone do not establish equivalent behavior.

**Wall.** Ratchet the pinned jscpd pair set for P, including same-file pairs, and physical file lengths above 500. New crossings and growth above the limit require review. Keep size advisory unless a separate forbidden behavior occurs. **“Remove the duplicate decision or reuse the existing owner. Keep distinct layouts separate and show which implementation or invalid state this change removes.”**

**First / done.** Characterize upload rejection and rollback, metric nulls, reported zero, tone thresholds, responsive order and published questionnaire values. The club branding candidate alone has 64- and 55-line matches with the live form. Remove it before designing reuse. For live list/table siblings, compare both outputs and keep one local rule only where they truly coincide. Semantic PR per behavior. Require fewer duplicate decision sites or a stricter representable state. No arbitrary file splitting, formatting churn, generic form framework or forced shared-package promotion.

### F16 · Suppressions and migration comments used as policy

**46 suppression comments, 44 in P**, including 22 accessibility and 5 dependency suppressions. **7 deprecated comments**, all P. `apps/app/features/settings/hooks/use-settings-autosave.ts:31`, `apps/app/features/injuries/components/injury-log-form.tsx:67`, `packages/design-system/components/carousel.tsx:127`, `packages/database/care-alerts.ts:75`, `packages/database/care-alerts.ts:209`. A waiver next to an example becomes an easy template. Some encode real accessibility or compatibility constraints. See the [comment classification](02-prose-and-adr-audit.md#comment-liability).

**Wall.** Parse comments, compare directive, rule, file and attached node with the baseline and separately reject new imports of named deprecated APIs. **“Fix the underlying behavior. Demonstrate any required exception with a focused test and remove obsolete aliases with their callers.”**

**First / done.** Test keyboard and screen-reader semantics, dialog focus, single-toast behavior, care payload shape and media fallbacks as applicable. Delete dead aliases and their misleading explanations mechanically after reference verification. Resolve live suppressions semantically. No bulk directive removal or replacement by global rule downgrades.

## Reading the counts

A failed calculation, a package resolution mismatch, a static risk and a taste preference have different evidentiary weight. Prioritize observed incorrect data and broken promises. Protect the activation, role, consent and retry behaviors with tests. The totals for effects, file size, shared markup, explicit type-only imports and comments are inventories. They are never a quota for deleting working code.
