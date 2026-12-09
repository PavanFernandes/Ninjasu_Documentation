# Pre-launch hardening (codebase rework)

**Status:** Phase 0 in progress. Started 2026-12-06.
**Goal:** before go-live, make the code solid enough that a new feature cannot silently break a live one, so no large refactor is needed after launch, and AI-assisted work gets faster.

This is run as feature work with its own phases, branches, PRs and tracker, separate from the Schedule feature.

| File | What it holds |
|---|---|
| this README | phases, status board, decisions, branch and PR rules, progress log |
| [tracker.md](./tracker.md) | one row per finding (F1 to F57) and per phase task, with status and PR links |
| [../prelaunch-phase0-judge-report.md](../prelaunch-phase0-judge-report.md) | the Phase 0 baseline report: full evidence, path and fix for every finding |
| [build-order.md](./build-order.md) | the revised order to build the safety and quality controls (2026-12-09) |
| [phase0-research-verdicts.md](./phase0-research-verdicts.md) | Phase 0 research Q1 to Q4: verdicts, how the two passes differed, Samivan's answers |
| [../../01-Architecture/engineering-controls.md](../../01-Architecture/engineering-controls.md) | living ledger: every control, status today, maturity scorecard |

## Status board

Update this table whenever a tracker row changes state.

| Phase | What | Status | Findings / tasks | Done |
|---|---|---|---|---|
| 0 | Baseline and decisions | in progress | baseline judge, research Q1 to Q4, decisions D1 to D4 | baseline judge |
| 1 | Safety net | not started | P1.1 to P1.6, F2, F57 | 0 |
| 2 | Tests on money and order-status flows | not started | P2.1 to P2.4, F50 to F56 | 0 |
| 3 | Fix confirmed bugs | in progress (security batch merged except F2; F14+ next) | F1, F3 to F35 (F1, F3, F13 are DO NOW) | 0 |
| 4 | Reuse: one owner per rule | not started | P4.x, F36 to F49 | 0 |
| 5 | Global and white-label one-way doors | not started | P5.1 to P5.7 | 0 |
| 6 | Enforcement and AI speed | not started | P6.1 to P6.5 | 0 |
| 7 | Launch readiness | not started | P7.1 to P7.4 | 0 |

**Baseline grades (2026-12-07, focused run on the ordering journey and restaurant side, about 74k lines in 4 repos):** reuse D, correctness D, security D (F if F1 is live in production), tests C+. Phase 7 re-runs the same scope and compares against these grades.

## Phases

**0. Baseline and decisions.** Run `/judge project` per repo for a before picture (done 2026-12-07, see the report). Research four questions with Claude (Sonnet, high effort) and a blind Codex pass (`gpt-6.2-sol`, medium effort), compare the answers, and write the results into this documentation vault: rules in [`principles.md`](../../01-Architecture/principles.md), each decision as an ADR, status in [`engineering-controls.md`](../../01-Architecture/engineering-controls.md):
- Q1: Spring Modulith or ArchUnit for backend module boundaries, plus `eslint-plugin-boundaries` or `dependency-cruiser` for the frontends.
- Q2: which OpenAPI-to-TypeScript generator, tested against our response wrapper, `BigDecimal` money, UUIDs and enums.
- Q3: how to block a prod deploy unless the local checks passed for that exact commit.
- Q4: the test strategy for money and order-status flows.

**1. Safety net.** Secrets out of git, a staging copy, a local Docker gate that leaves a receipt, deploys that promote the exact tested image, Flyway migrations rehearsed on a copy of the data, and one backup restore drill.

**2. Tests on the critical flows.** Order-status transition tests, race tests (two requests on one order at once), paise math tests, and a saved OpenAPI baseline so a breaking API change shows up as a diff.

**3. Fix confirmed bugs.** One PR per bug or root cause, each with a test that fails before the fix and passes after.

**4. Reuse.** One owner for each rule that now lives in several places: business day and time zone, stock mode, add-on validation, cart rules, refund and payment policy, the HTTP client, the bill renderer, and server-owned `allowedActions` with one guarded status writer.

**5. One-way doors.** E.164 phones, a time zone per shop, instants in UTC, currency on each order, `/api/v1` with error codes and frozen enums, a minimum app version (force update), and brand config.

**6. Enforcement and AI speed.** ArchUnit or Modulith on the backend, ESLint boundaries on the frontends, split the code map, put the root AI setup under version control, prune MEMORY.md.

**7. Launch readiness.** Alerts with an owner, kill switches and retention rules, a full staging round including the oldest supported app build, `/judge project` again against the baseline, a multi-agent `/security-review`, and `/gcp judge deep` before the first prod promote.

## Work order (Samivan, 2026-12-07)

The findings are worked one at a time, in this order. Each fix carries its own regression test. Samivan builds each slice in Antigravity, and Claude reviews it before its PR merges.

1. **Security, plus F13 (DO NOW):** F1, F3, F2, F13, F8, F4, F5, F6, F7, F10, F11, F9. F12 is deferred until signup opens beyond the pilot shops.
2. **Reuse, those that remove bugs first:** F43 (also fixes F18 and F20), F41 (also fixes F30), F36, F37, F38, F39, F40, F42, F44, F45, F46, F47, F48. F49 is deferred until the envelope shape next changes. Each reuse PR first adds a test that pins today's behaviour of the copies, then merges them.
3. **Correctness, grouped by the shared fix:**
   - retries: F14, F15, F34, F24, F28
   - races: F16, F22, F26, F29
   - money: F25, F27, F23
   - App and Web screens: F17, F19, F21, F32, F33
   - inputs: F31 (F30 should already be closed by F41)
   - F35 is deferred until POS gets per-route permissions
4. **Tests:** F57 can go in any time as report-only. Then F50 and F51, partly started by the security fixes. Then F52, F53, F54, F55, F56.

**Batching (Samivan, 2026-12-08), replaces "one slice at a time" for everything not yet merged:** the rest of step 1 (FU3, R2, F2 once decided), all of step 2 (reuse) and all of step 3 (correctness) are built as one batch and closed in a single PR per repo (Backend, Web, App, Rider), each into `feature/hardening`, merged together after review. Inside the batch: one commit per finding or shared fix, each with its failing-before test; reuse commits pin today's behaviour first; `/judge quick` on the whole batch diff, `/gcp judge full` before merge. Step 4 (tests) is not yet placed in the batch: ask Samivan. The Phase 3 line "one PR per bug or root cause" no longer applies to this batch.

The phase tasks (P1.x to P7.x) are scheduled around this list as the phases come up.

## Decisions

| # | Decision | Recommendation | Answer |
|---|---|---|---|
| B1 | Which branch `feature/hardening` starts from in each repo | from `feature/schedule` | **from `feature/schedule`** (Samivan, 2026-12-07); a fix live in production today goes to `main` separately, only on his explicit go |
| B2 | At the end: `feature/hardening` → `main` directly, or `feature/hardening` → `feature/schedule` → `main` | whichever finishes last carries the other. Going straight to `main` only if `feature/hardening` holds the latest `feature/schedule`, Schedule work has stopped, the Schedule Phase 6 close-out and the hardening Phase 7 staging round passed, the deploy SQL runs in order first, and the Schedule branching policy doc is updated. Never merge `feature/schedule` to `main` early to start hardening from `main`. | decide at the end |
| D1 | Shared TypeScript types: generate into each repo, or a monorepo | generate into each repo, no repo moves before launch | **generate into each repo** ([ADR-0023](../../01-Architecture/decisions/ADR-0023-typed-api-contract-openapi-spec.md); Claude on Samivan's delegation, 2026-12-09: separate repos on Free stay self-contained, no cross-repo token) |
| D2 | Confirm the Phase 5 global list | confirm all; the minimum app version is the real one-way door | open, **non-blocking**: product scope, needed only at build-order step 11 |
| D3 | Staff screens stay in the customer app for launch | keep for launch, plan a separate staff app after | **keep for launch** (status quo, no work; Claude on Samivan's delegation, 2026-12-09) |
| D4 | GitHub Actions: compile-only backstop or none | decide after Q3 | **no separate compile-only job**: the Actions test job is the gate for `main` ([ADR-0021](../../01-Architecture/decisions/ADR-0021-delivery-gates-actions-authority-for-main.md), 2026-12-09) |
| F2 | `.env` key: rotate and untrack, or also rewrite history | rotate and untrack; rewrite history only if the repo was shared outside the team | open |
| F3 | Rider signup: Critical or High | Critical if `/riders/signup` is reachable in production; confirm first | **moot**: fixed in BE #134 and Rider #13 (2026-12-08); severity no longer changes the plan |
| F57 | Web CI test gate: block now, or report first | report first, block once the stale POS end-to-end test is repaired | **report first**, block after the stale POS end-to-end test is repaired (build-order step 2; Claude on Samivan's delegation, 2026-12-09) |

**Note on B1:** the findings were read on the `feature/schedule` heads, and Schedule code ends at its Phase 6 (its Phases 7 and 8 are the pilot, not code) and reaches `main` only after the Phase 6 close-out is tested end to end. A hardening branch from `main` would conflict with Schedule on the same files; a branch from `feature/schedule` ships with Schedule. A finding that is live in production today (F1, F2, F3 if confirmed) may need a direct fix to `main` instead, which deploys to production and needs Samivan's explicit go.

## Branches and PRs

Every hardening change is marked, so the work can be counted and reviewed later and turned into a skill or a `/judge` mode.

- **Integration branch:** `feature/hardening`, cut from `origin/feature/schedule` in each repo that gets hardening work (the docs repo has no `feature/schedule`, so docs PRs go to `main`). Slices merge into it. One final PR takes it into `feature/schedule`, which reaches `main` after the Schedule Phase 7 round.
- **Until every phase is finished,** every slice branches from a fresh `origin/feature/hardening`, and its PR merges into `feature/hardening`. Nothing merges into `feature/schedule` or `main` directly. Each repo's `feature/hardening` is kept current by merging `origin/feature/schedule` into it at least once a week, and before every review.
- **Slice branch:** `hardening/p<phase>-<finding or task>-<short-name>`, for example `hardening/p3-f1-guest-join-code`.
- **PR title and commit subject:** the standard `<type>(<scope>): <summary>` with a tag at the end, for example `fix(guest): require the join code on session start [hardening F1]`. Use the tag `[hardening P1.3]` for a phase task with no finding ID.
- **Label:** `hardening` on every PR, so `gh pr list --label hardening --state all` lists the whole program.
- **PR body:** starts with this block.

```
## Codebase rework (pre-launch hardening)
Phase: 3 - fix confirmed bugs
Findings: F1
Before: security / Critical (Phase 0 report)
Proof: <test that failed before the change and passes after>
Tracker: Ninjasu_Documentation/07-Roadmap/prelaunch-hardening/tracker.md
```

- **After merge:** set the tracker row to `merged` with the PR link, update the status board, and add one line to the progress log.

## Progress log

One line per milestone, newest last.

- 2026-12-06: audit (6 Codex passes and Claude checks) and draft 8-phase plan.
- 2026-12-07: Phase 0 baseline `/judge project` done: 57 findings (1 Critical, 26 High, 30 Medium) across 10 units in 4 repos. Tracker created.
- 2026-12-07: first Antigravity batch reviewed: F1, F4 to F11, F13 (12 slices, Backend, App, Rider). All tests re-run green. F10 blocked on R1 (rider lockout), F5 needs R3 (KDS feed). Review: [reviews/2026-12-07-security-batch.md](./reviews/2026-12-07-security-batch.md).
- 2026-12-07: follow-up decisions for the first batch, after a Codex second opinion (every claim re-checked): R1 = option (a) plus 6 server and 2 app changes; new R12 (dine-in void races settlement) folded into F13; KDS keeps newest-200; F7 merges (Schedule never deployed). Brief: [reviews/2026-12-07-followups-brief.md](./reviews/2026-12-07-followups-brief.md).
- 2026-12-07: follow-ups reviewed: F1 Web R6, F9 App R8 and F5 R3 done (ready); F4 bypasses forms for every method (FU1); F13 R12 not built (FU2); F10 R1 rework 2 of 8 done, refresh lockout still live (FU4); brief §3 (F6/F8/F11) not started. Review: [reviews/2026-12-07-followups-review.md](./reviews/2026-12-07-followups-review.md).
- 2026-12-07: merged into feature/hardening: F1 (BE #126, Web #63), F7 (BE #127), F5 (BE #128), F9 (App #66, Rider #11). CI green, /judge quick scripts clean (flags pre-existing).
- 2026-12-08: second batch reviewed, 3 issues fixed (F13 tripwire by Claude; F10 offline race and F3 signup 409 by Codex), merged into feature/hardening: F4 #129, F13 #130, F6 #131, F8 #132, F10 BE #133 + Rider #12, F3 BE #134 + Rider #13. Open: F11 rebase, FU3 nit, F2. Review: [reviews/2026-12-08-followups2-review.md](./reviews/2026-12-08-followups2-review.md).
- 2026-12-08 (later): F11 rebased by Antigravity (814fb37), reviewed by Claude: production diff correct; 94 related tests green; one cleanup (dropped the duplicated `scopedItems` list, a missing id now caught by a size check). Merged as BE #135 into `feature/hardening` (5303e2f), CI green. Not in F11's scope, left as is: `DeliveryCreation.requireAssignable` / `assignDelivery` still answer "Order does not belong to this shop" (400) for a foreign order, pinned by `DeliveryServiceImplCashTest` and `DeliveryCreationTest`; decide whether it joins F11 (Samivan). Open: FU3 nit, F2, then F14+.
- 2026-12-08: Samivan changed the cadence: one big batch (remaining security, all reuse, all correctness) closed in a single PR per repo instead of small slices. See "Batching" under Work order. Next: batch plan, then his yes.
- 2026-12-08 (later): Antigravity had already started the batch on `hardening/batch-reuse-correctness-tests` in Backend (FU3), Web (F36, F45, F33), App (F17, F19, F20, F21, F32, F34, F43) and Rider (F18, F20, F43, F48); nothing pushed. App and Rider reviewed (Codex read-only, claims re-checked by Claude): [reviews/2026-12-08-batch-app-rider-review.md](./reviews/2026-12-08-batch-app-rider-review.md). Rider has no test runner; App cart tests sit in an untracked file. Web and Backend wait until Antigravity commits.
- 2026-12-08 (night): Claude did the App/Rider rework (A1-A3, R1-R3, jest-expo in Rider), committed Antigravity's loose Backend (F11 part 2) and Web (F36/F33/F45 wiring) edits after tsc, eslint, pure specs and related mvn tests, and wrote [batch-plan.md](./batch-plan.md) for everything still to build.

- 2026-12-09: Phase 0 research Q1 to Q4 done (8 passes: Claude Sonnet + blind Codex per question, compared, disputed claims checked). Verdicts and open decisions: [phase0-research-verdicts.md](./phase0-research-verdicts.md). P0.6 (rules) and P0.7 (decisions) wait for Samivan.

## Pending code-map entries (add to Ninjasu_App skills/code_map.md on a non-slice branch)

- Backend `ScheduleCartVersion`: Schedule cart version is 32 hex chars (F7 `@Size(max=32)`).
- Backend `DeliveryStatusWriter.transitionTo`: the one writer of STATUS_CHANGE events; single and batch pickup both use it (F8 window).
- Backend `security/JwtAuthFilter.java`: loads roles from the DB on every request, so a role grant takes effect at once (F3).
- Backend `exception/GlobalExceptionHandler.java`: `UserAlreadyExistsException` → 409.
- Backend `repository/OrderRepositoryGroupFilterTest`: tripwire; every new `OrderRepository` method must be added to `MUST_EXCLUDE_GROUP_MEMBERS` or `REVIEWED_UNFILTERED`.
- Web `features/guest/services/guestApiClient.ts` (guest-only axios instance) and `guest.service.ts` (`startSession`).
- Web `CheckHistory.tsx`: POS check history caller (from/to, size 20).
- Rider `src/features/notifications/lib/registerDevice.ts`: push registration, `waitForPushRegistration`, device id.
- Rider `app/(auth)/signup.tsx`: signup → OTP; a 409 continues to OTP (F3).
- Rider `package.json` `jest` + `npm test` (jest-expo, `@/` alias, tsconfig `types: ["jest"]` because TypeScript 6 loads no `@types` by default); tests in `__tests__/lib/fetchFn.test.ts` and `__tests__/rider/deliveryOtp.test.ts`. Rider `src/lib/fetchFn.ts` also exports `fetchWithDeadline` for non-API requests (presigned upload).
- App `__tests__/store/useUserStore.test.ts`: real-store tests for `clearUserData(expectedToken)` (late 401 must not end a newer sign-in).
- Web `src/shared/hooks/useBusinessToday.ts`: live business-day Date for open screens (rolls at the shop's cutoff).
- Hardening batch state and the list of what is still to build: `batch-plan.md` in this folder.
- 2026-12-09: wave 2 merged into `feature/hardening`: step 4 Backend money race tests (PR #138, 89 tests, 9 mutation proofs) and step 7 frontend dependency-cruiser baselines (Web #66, App #69, Rider #16). Open from wave 2: Backend ArchUnit (step 7, backend half), F16/F26/F27/F29 not confirmed or ruled out, one flaky test seen in CI (`ScheduleShopDayCacheTest.maximumSizeEventuallyEvictsEntries`, a cache-eviction timing assertion; passed on re-run).
