> Temporary migration artifact · Phase 1 · Retire this plan as checks land. This is not a permanent architecture document.

# Execution roadmap

The [catalog](01-findings-catalog.md) defines F01–F16, measured starting counts, diagnostics and the deletion test for each family. The [prose audit](02-prose-and-adr-audit.md) identifies which guidance can disappear. **Order is mandatory.** Characterize current behavior → forbid new cases with a decreasing baseline → remove one pattern per small PR → enforce package and feature boundaries → delete superseded prose and escalate remaining rules.

No implementation below has been applied. Paths prefixed with **new** and all guard commands are proposed. The first three PRs are independently mergeable. Use the clean Node 22 / pnpm 10.24.0 environment in the catalog. A failed checkout gate is not equivalent to a passing run. Reproduce in a clean CI worktree before assigning failures to a PR.

## 1 · Characterization safety net

### Tomorrow's first three PRs

| PR | Scope and observable assertion | Tier, maximum and parallelism | Exact verification from root |
| --- | --- | --- | --- |
| 1 · Capture stats calendar endpoints, F01 | Extend `apps/api/__tests__/stats-cron-rpe-average.test.ts`. Freeze the date, make the delegate apply the actual date predicate and use distinct endpoint sentinels. Record current widths 8/29/8/8, constant-load ratio 32/29, null and zero behavior. No query edits. | High reasoning. 1 test file, 100 changed lines. Independent of 2 and 3. | `pnpm --filter api exec vitest run __tests__/stats-cron-rpe-average.test.ts && pnpm check` |
| 2 · Capture replaced starters, F03 | Extend `apps/app/features/minutes/actions.test.ts`. Use a stateful transaction double and the existing season reducer. Save eleven starters, replace A with B, omit A from bench, verify stored IDs and 1,140 minutes. Add a separate unrelated manual row and rollback fixture. | High reasoning. 1 test file, 150 lines. Independent of 1 and 3. | `pnpm --filter app exec vitest run features/minutes/actions.test.ts features/players/total-match-minutes.test.ts && pnpm check` |
| 3 · Capture partial membership transfer, F06 | Extend `packages/database/__tests__/staff-identity.test.ts`. Inject a delete failure after destination creation. Assert rejection, both stored memberships and what retry does. Retain the successful, duplicate and last-coordinator cases. | High reasoning. 1 test file, 100 lines. Independent of 1 and 2. | `pnpm --filter @repo/database exec vitest run __tests__/staff-identity.test.ts && pnpm check` |

The isolated baseline passed those exact focused suites with 2, 14 and 55 existing tests. The new cases have not been added. Mark the old observations explicitly as characterization assertions. When a behavior PR is ready, replace the old expected result with the correct invariant, demonstrate failure on the parent and pass with the fix. Retain surrounding good-path assertions. Do not merge a failing suite, a skipped regression or an expected failure that can pass for an unrelated reason.

### Remaining test-only batches

Each row may repeat for distinct flows. The cap applies **per PR**, including fixtures. High means a high-reasoning worker. Mechanical means a low-cost worker following an already proven transformation. All verification cells are shell commands. Each includes the final root gate. Use test doubles until a disposable integration fixture is available.

| Batch | Contract to characterize before switching the rule on | Tier / cap / parallelism | Verification |
| --- | --- | --- | --- |
| A4 · Settings, F02/F05 | One PR each for invalid and persisted zones, timer plus blur at 299/300 ms, and two edits to different metrics from one snapshot. Assert writes, visible recovery, team changes and zero stale notifications. | High · 2 test files, 140 lines · separate test files may run in parallel. | `pnpm --filter app test && pnpm check` |
| A5 · Sessions, F03/F04/F09 | One fixture per session path. Missing / blank / zero for instance and series, duration vs shared minutes after reload, and rejected training and duration saves followed by retry. | High · 2 test files, 140 lines · independent of A4. Serialize edits to minutes fixtures. | `pnpm --filter app exec vitest run features/sessions features/minutes && pnpm check` |
| A6 · Identity, F06/F07/F11 | One operation per PR. Existing and new invitees, last coordinator under concurrency, transfer, reset, delivery absent, manual link, inactive membership and onboarding. Verify outcomes and sanitized errors. Include a transactional test with an injected second-write failure. | High · 2 tests, 160 lines · serialize with PR 3 and other identity work. | `pnpm --filter @repo/database test && pnpm --filter app test && pnpm check` |
| A7 · Push and cron, F02/F08/F10 | Separate jobs, endpoint and client cases. Race two dispatches with a barrier. Record send and ledger counts. Assert no work on ineligible players, rejection/500 handling, consent rollback, no-device behavior and read counts for 1 vs 20 players. | High · 2 tests, 160 lines · isolate routes and do not share a mutable clock. | `pnpm --filter api test && pnpm --filter @repo/push-notifications test && pnpm --filter player test && pnpm check` |
| A8 · Submissions and injuries, F06/F09 | Pin accepted PRE/POST, edits preserving the other form, a rollback, failed streak/care after commit, repeat submission, promotion count zero and concurrent promotion. Separate action suites. | High · 2 files, 160 lines · parallel by app, serialize shared DB fixtures. | `pnpm --filter player test && pnpm --filter app test && pnpm --filter @repo/database test && pnpm check` |
| A9 · UI and chat, F02/F09/F12/F15 | One behavior at a time. Invalid chat does not start the model. Check dialog reopen, callback identity, day refresh, unmount, double copy, metrics across desktop/mobile, failed uploads and questionnaire publishing. | High · 2 files, 140 lines · parallel by component. | `pnpm --filter app test && pnpm --filter player test && pnpm check` |
| A10 · Discovery and boundaries, F11/F13–F16 | Characterize real registrations, browser-safe storage imports, package resolution without aliases, generated selections and navigation. Include the worker, disabled policies, loader, CSV and accessible carousel controls. | High · 2 files, 120 lines per contract · isolate by consumer. | `pnpm --filter @repo/storage test && pnpm --filter @repo/database test && pnpm check` |
| A11 · Browser and DB fixtures | Isolate one flow at a time. Add a hermetic browser fixture or disposable DB provisioner before using it as a required gate. Test fail-closed behavior with missing fixture settings. | High · 3 files, 160 lines · serialize harness changes. Run browser jobs independently only with disjoint fixture data. | `pnpm check` plus the applicable command below. |

### Integration limits

The workflow URL is a **generation placeholder**. Never point mutation tests at shared data. For actual rollback and concurrency verification use an isolated migrated test database compatible with the project's driver, per-test rows and cleanup. Add **new** `packages/database/__tests__/atomic-writes.integration.test.ts` in A11 only with a real isolated fixture. Its dedicated job runs `pnpm --filter @repo/database exec vitest run __tests__/atomic-writes.integration.test.ts && pnpm check`. Keep that job required for F06/F08 changes and fail if its fixture is missing. A mocked transaction callback alone cannot prove rollback. Arrange the normal unit run and integration job so the normal dummy URL never triggers an integration write.

The current Playwright harness is outside `pnpm check`. Staff launchers read a staging configuration at `apps/app/e2e/start-lineup-drag-server.sh:5` and `apps/app/e2e/start-dashboard-server.sh:6`. Both specs create a machine-specific artifact directory. Player defaults include hosted URLs at `apps/player/e2e/playwright.config.ts:7` and require seed context at `apps/player/e2e/tests/player-checkin.spec.ts:42`. The convenience seed script writes records. Do not run these as anonymous smoke checks. After A11 isolates the harness, run from root with its test servers and disposable fixtures ready.

```sh
pnpm exec playwright test --config apps/app/e2e/playwright.config.ts
pnpm exec playwright test --config apps/app/e2e/dashboard.playwright.config.ts
E2E_PLAYER_URL=http://127.0.0.1:3003 E2E_STAFF_URL=http://127.0.0.1:3000 pnpm exec playwright test --config apps/player/e2e/playwright.config.ts
```

Add the relevant browser command to UI behavior PRs when the scenario is covered. The existing dashboard and lineup specs cannot verify autosave or password mail. Keep deterministic equivalents for those outcomes under Vitest in the root gate.

## 2 · Forbid new cases before cleanup

### The gate

Implement one uncached root policy step in a **future** PR. The following proposed `package.json` entry keeps the existing task order.

```json
{
  "check": "turbo run lint typecheck test --continue=dependencies-successful && node scripts/check-cleanup.mjs"
}
```

Run it after Turbo so generated Prisma types exist. Root scans inside cached package tests can miss changes in a different workspace. Keep existing business tests there. Move cross-repository scanning out of cached leaf tasks once equivalent coverage passes. The current scans at `packages/database/__tests__/trained-rpe.test.ts:38` and `packages/database/__tests__/session-minute-defaults.test.ts:42` walk the filesystem. Use the Git file list to avoid ignored worktrees and generated clients. Include untracked, non-ignored source locally. In CI use the checked-out tracked set. Never let a scanner's own fixture files silently widen the product denominator.

1. Pin the measured tool versions as root development tools when their PR lands. Use the repository TypeScript compiler and existing Vitest first. The exact ESLint options, Knip and jscpd arguments are in the catalog. Use local binaries in CI. Write temporary reports outside the source tree. Refuse an unavailable analyzer, parse or config error, missing project, empty unexpected scan or truncated JSON. Distinguish the analyzer's findings exit from a failed launch.
2. Emit a normalized record with rule, workspace, repo-relative path, enclosing declaration, node kind and a hash of the relevant normalized tokens. Include target for edges and symbol for Knip. Clone keys use sorted endpoint paths and token sequence, never reporter order or line alone. Lines are for display. Keep multiplicity for identical occurrences. A new copy in the same file must fail.
3. Seed a reviewed **per-file `ignores` multiset** once per new rule, from the exact base commit after entry calibration. Never use a package wildcard, a global count allowance or a permanent regeneration command in CI. Store the file-length ceiling individually for pre-existing large files. Treat only the measured excess as a review signal.
4. Compare the candidate ignores to the trusted base revision independently of findings. Fetch that revision in CI since the workflow currently uses default checkout depth. Use the PR base SHA or the push's prior SHA, with a fetched merge base for local comparisons. Refuse an absent comparison base in CI. For a rule's initial registration verify that every initial key also occurs in the base scan. Verify the base and head under the same new rule. Existing keys may only disappear or decrease. Resolve pure Git renames before comparing. Changed code that no longer matches an old key must be reviewed.
5. For each enabled rule, the actual surviving multiset must equal the proposed ignores. Emit the catalog's exact message for a new finding. Fail on stale entries so a fixed case cannot return later. For diagnostic-only inventories, do this only on the actionable subset selected in the table below. Preserve full raw counts in CI output. Protect rule scope and scanner configuration from unreviewed exclusions.

This is the comparison to test, expressed for one already registered rule. Each map holds positive integer multiplicities. Input validation, base discovery and parser failures belong before this function.

```js
function compare(base, proposed, actual) {
  const errors = []
  for (const key of new Set([...base.keys(), ...proposed.keys(), ...actual.keys()])) {
    const old = base.get(key) ?? 0
    const kept = proposed.get(key) ?? 0
    const found = actual.get(key) ?? 0
    if (kept > old) errors.push([key, "Remove the added ignore and fix the finding."])
    if (found > kept) errors.push([key, "new finding"])
    if (found < kept) errors.push([key, "Delete the stale ignore in this PR."])
  }
  return errors
}
```

Replace the internal `new finding` tag at output with the family diagnostic, actual path, line and owner. Required self-tests include unchanged, decreased, stale, shifted lines, same-count substitution, duplicate in one file, changed target, new ignore plus new violation, source rename, unauthorized rule disable and broken scanner. The last case must exit nonzero. No ambient `--fix` or `--write`.

### Guard PR batches

All modify the same gate. Land them serially. The policy test command below is **new** and must be introduced by B1. Counts in the catalog seed review, not unconditional exceptions.

| Batch | What starts failing | Tier / maximum | Exact verification |
| --- | --- | --- | --- |
| B1 · Comparator and source selection | New or stale fingerprints, widened ignores, malformed reports and changes to monitored scope. Seed F16 suppression checks. | High · 4 files plus baseline, 180 logic lines · sole gate owner. | `node --test scripts/check-cleanup.test.mjs && pnpm check` |
| B2 · Behavioral walls | F01–F08. Add one family per PR. Pair each characterization fixture with an invariant on unaffected cases and exact existing exceptions for observed failures. Examples include four range owners, the two pushes and the deleted-starter scenario. | High · 3 files plus exceptions, 140 lines · serial by rule. | `node --test scripts/check-cleanup.test.mjs && pnpm check` |
| B3 · Typed and syntax walls | F09–F12. Use typed ESLint JSON for workspace TS/TSX, separate syntax coverage for JS, and the loop and timer predicates in the catalog. Include casts and rejection handlers. One rule group per PR. | High · 4 files, 160 logic lines plus generated lock and baseline · serial. | `node --test scripts/check-cleanup.test.mjs && pnpm check` |
| B4 · Reachability and clones | F13/F15. Calibrate Next, Playwright, worker and script entries. Add a known-live fixture, a dead export and a duplicated block. Fail new proven dead code and copied decision logic. Review raw clone pairs and size separately. | High for detection, mechanical for confirmed entry lists · 4 files, 160 logic lines plus lock and baseline · serial. | `node --test scripts/check-cleanup.test.mjs && pnpm check` |
| B5 · Graph snapshot | F14. Freeze new manifest escapes, file cycles, client/server edges and private sibling imports. Report existing ones. Model positive fixtures for type-only imports, actions and safe leaves. Final ownership enforcement follows burn-down. | High · 3 files plus baseline, 180 lines · serial. | `node --test scripts/check-cleanup.test.mjs && pnpm check` |

**Pass condition.** In a fixture add one violation and remove an unrelated old one. The gate must still fail with the replacement instruction. Revert the addition and remove the stale ignore. The same run must pass. Test persistence by reintroducing the fixed finding against the lowered base.

## 3 · Burn down one pattern per small PR

Start after A and B. Prioritize C1–C6 for wrong data or misleading outcomes. Every row below is a **repeatable maximum per PR**, not permission to combine operations. Caps count touched source and test files and changed lines, excluding generated lockfile changes and exact baseline deletions. A pure removal may exceed the line cap only by the size of the deleted files. When a type replacement requires many callers, move all of them in one reviewed cutover. No public compatibility API or second write path may survive.

| Batch | Single change and acceptance | Tier / cap / parallelism | Exact verification |
| --- | --- | --- | --- |
| C1 · F01 | Fix only date boundaries. Assert 7/28/7/7 and ratio 1 on the constant fixture. Leave query count and historical data alone. | High · 2 files, 80 lines · parallel with C2–C4, before C9. | `pnpm --filter api exec vitest run __tests__/stats-cron-rpe-average.test.ts && pnpm check` |
| C2 · F03 | In the existing transaction reconcile removed derived minutes. Assert 1,045 in the original fixture, no deleted notes/status and correct retry. Record manual ambiguity separately. | High · 3 files, 150 lines · own minutes actions, serialize with session changes. | `pnpm --filter app exec vitest run features/minutes features/players/total-match-minutes.test.ts && pnpm check` |
| C3 · F06 | Transfer first. Then one operation per PR for invitations, reset, coordinator setup or removal. Use real transaction delegates. Prove rollback or the intended expiry record and guard last-coordinator concurrency. | High · 4 files, 180 lines · one identity owner, serialize with C5/C12. | `pnpm --filter @repo/database test && pnpm --filter app test && pnpm check` plus A11 atomic-writes job. |
| C4 · F02 | Replace all three zone schema copies in a single change. Validate before mutating. Invalid edits leave last good state, existing malformed data has an explicit recovery path. | High · 5 files, 150 lines · serialize settings actions with C6. | `pnpm --filter app test && pnpm check` |
| C5 · F07 | One communication channel per PR. Remove false confirmation or prove actual transport handoff. Preserve neutral reset responses and distinct supported copy-link behavior. | High · 4 files, 130 lines · serialize staff actions with C3. | `pnpm --filter app test && pnpm --filter @repo/database test && pnpm check` |
| C6 · F05 | First narrow flush to a key and consume a pending callback once across all callers. In another PR protect one metric against stale snapshots. No new autosave framework. | High · 6 files, 180 lines · serialize with C4 and other settings edits. | `pnpm --filter app test && pnpm check` |
| C7 · F04 | Preserve missing vs cleared vs zero in session edits. Assert persisted state for instance and future series. Verify duration vs shared minutes separately before deciding whether a command can be deleted. | High · 3 files, 120 lines · serialize with C2. | `pnpm --filter app exec vitest run features/sessions && pnpm check` |
| C8 · F08 | Separate PRs for the dispatch claim, the subscription transaction, and opt-out feedback. Assert one transport entrant under overlap, DB consistency and retry after HTTP failure. | High · 4 files, 180 lines · serialize push package and route changes. | `pnpm --filter api test && pnpm --filter @repo/push-notifications test && pnpm --filter player test && pnpm check` plus A11 for transactional changes. |
| C9 · F10 | Batch one read loop per PR. Start with stats after C1. Run reminders only after C8. Use counts and result parity, retain needed per-row writes. | High · 3 files, 180 lines · disjoint routes can run in parallel. | `pnpm --filter api test && pnpm --filter @repo/database test && pnpm check` |
| C10 · F02/F06 | Choose one family and one endpoint per PR. Parse chat and push JSON before use, or distinguish committed entry from follow-up failure, or require the injury link in the creating transaction. Never combine these. | High · 3 files, 150 lines · independent by app except push and shared DB edits. | `pnpm --filter api test && pnpm --filter app test && pnpm --filter player test && pnpm check` |
| C11 · F09/F12 | One family per PR. Fix a rejected save and retry, or eliminate one mirrored state reset, or cancel one timer pair. Preserve feedback and accessible focus. | High · 3 files, 120 lines · parallel by component. | `pnpm --filter app test && pnpm --filter player test && pnpm check` plus applicable A11 browser test. |
| C12 · F11 | Replace the staff client mirror and its eight casts with typed delegate selections. Keep the existing function surface. Separate PRs for presentation validation and each unrelated narrowing. | High · one identity cutover up to 10 files, 250 lines, otherwise 3 files, 100 lines · freeze identity edits during cutover. | `pnpm --filter @repo/database test && pnpm --filter app test && pnpm check` |
| C13 · F13 | Delete one verified unreachable group with its orphan barrel edge, stale mock, config exception and exclusive dependency if any. Start with the retired decorative modules, then branding, then disconnected reminder UI. Check worker registration independently. | Mechanical after reachability review · 4 deleted files plus up to 3 related edits · parallel only if no common manifest, config or barrel. | `pnpm --filter player exec vitest run __tests__/player-sw-policy.test.ts && pnpm check` |
| C14 · F15 | After C13, collapse one repeated live decision, starting with shared metric rendering inside wellness. Keep layout differences. Later builder work must delete a duplicate decision or exclude an invalid state. | High · 4 files, 160 lines · parallel across separate features. | `pnpm --filter app exec vitest run __tests__/team-wellness-workspace-views.test.tsx && pnpm check` |
| C15 · F16 | Remove the unused care aliases together. For a live suppression, address one root cause per PR with role, keyboard, media or dependency tests. | Mechanical for confirmed unused aliases, high for behavior · 3 files, 100 lines · disjoint owners only. | `pnpm --filter @repo/database exec vitest run __tests__/care-alerts.test.ts && pnpm check` |
| C16 · Tooling debris | Trace the three shell entry points that import the broken Ralph helper chain. Only retire proven unused scripts. If still operated, restore one supported entry from verified history and test module resolution without running an external job. | High for ownership, mechanical for verified removals · 1 script family, up to 7 files · independent of product edits. | `git diff --check && pnpm check` with the B5 unresolved-local-reference guard. |

When a behavior fix depends on an unmade product choice, leave its existing case visible, isolate that decision and continue independent PRs. In particular, keep the separate meaning of actual session duration, load minutes and manually entered match minutes explicit. Avoid automatic data backfills. Historical repair requires a separately scoped reconciliation and evidence of origin.

## 4 · Enforce package and feature boundaries

B5 has already blocked growth. Now make the real dependency direction pass without exceptions. Recompute the graph after removals. Check types and runtime edges separately. Search source, tests, imports, re-exports, package manifests, path aliases and generated references in the same PR.

| Batch | Acceptance | Tier / cap / parallelism | Exact verification |
| --- | --- | --- | --- |
| D1 · Storage exports | Publish only used safe existing subpaths or remove obsolete imports. Declare the auth dependency if still required. Test native resolution from each consumer. No alias-only import may remain. | High · 3 subpaths, 2 manifests, resolution fixture and lock · serial manifest owner. | `pnpm --filter app exec node --input-type=module -e "for (const n of ['shared','image-prepare','image-validation']) console.log(import.meta.resolve('@repo/storage/'+n))" && pnpm check` |
| D2 · Script direction | Remove the database/storage cycle from the scripts without making it a production dependency. Prefer retiring completed one-shot backfills after verifying use. Resolve generated imports separately. Never execute seed or backfill during verification. | High · 1 direction, 4 files, 140 lines · after D1. | `pnpm --filter @repo/database typecheck && pnpm --filter @repo/storage typecheck && pnpm check` |
| D3 · Client graph | Pass the existing public player configuration needed by push without importing the composite server environment. Preserve safe leaf and type imports. Reject a fixture reaching the DB root through re-exports. | High · 4 files, 120 lines · parallel with D4 if no shared graph edits. | `pnpm --filter player test && node --test scripts/check-cleanup.test.mjs && pnpm check` |
| D4 · Staff ownership | Replace one private feature import family per PR. Start with Carga importing wellness component internals. Keep genuine composition on an explicitly owned entry. Preserve the sign-in fixture intentionally rendering the real sheet. Zero private escapes and zero new file cycles. | High · one feature pair, 5 files, 160 lines · disjoint feature pairs only. | `pnpm --filter app test && node --test scripts/check-cleanup.test.mjs && pnpm check` |
| D5 · Enforce | Remove solved boundary ignores. Fail every undeclared dependency, private export, illegal relative crossing, new cycle and client-to-server path. Test a valid server action and a pure type import as counterexamples. | High · 3 files, 120 lines · sole gate owner after D1–D4. | `node --test scripts/check-cleanup.test.mjs && pnpm check` |

## 5 · Delete superseded prose, then promote warnings

| Batch | Acceptance | Tier / cap / parallelism | Exact verification |
| --- | --- | --- | --- |
| E1 · Replace claims by checks | Wire the tracked-link check, import restrictions and rendered navigation, exercise exclusion, CSV and streak tests from the prose audit. Reuse passing tests. Add a check only where a gap remains. | High · 1 invariant per PR, 3 files, 100 lines · separate test files, serial gate edits. | `node --test scripts/check-cleanup.test.mjs && pnpm check` |
| E2 · Remove stale context | Delete the obsolete deepening note and pointers together. In later PRs retire the minutes plan, bad UI paths, duplicate product direction and contradictory rule fragments. Leave one owner for each rationale. | Mechanical · 3 related documents per PR · parallel only with disjoint links and no shared rule. | `git diff --check && pnpm check` |
| E3 · Correct consequential guidance | Reconcile ADRs 0003/0006 with tested onboarding, operator and delivery decisions. Separately correct the bootstrap repeat-run promise and product-mark coverage. Do not edit the language or user instruction contract away. | High · 1 decision, 2 docs and 1 test · serialize with E2 by document. | `pnpm --filter app test && pnpm --filter @repo/database test && pnpm check` |
| E4 · Escalate | For each clean rule, remove its baseline and promote severity to error. Inject one violating fixture and verify the prescribed message, also confirm a valid fixture succeeds. Keep raw file length, comment density and unclassified similarity as review signals. | High · 1 rule per PR, 3 files, 90 lines · sole gate owner. | `node --test scripts/check-cleanup.test.mjs && TURBO_FORCE=true pnpm check` |
| E5 · Retire migration material | Delete these three reports once all outstanding cases are represented by checks or deliberate product decisions. Remove dead scanner branches. Retain the checks that prevent recurrence. | Mechanical · 3 temporary docs, no unrelated edits · last, serial. | `git diff --check && TURBO_FORCE=true pnpm check` |

**Definition of done.** A passing change deletes an obsolete path or rules out a bad state, exercises the user outcome, removes obsolete ignores in the same diff and leaves no compensating cast, silent success, wildcard or parallel API. The final gate works on a clean checkout and fails an intentionally reintroduced regression. No PR needs to regenerate the whole backlog.
