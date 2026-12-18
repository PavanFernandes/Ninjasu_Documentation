---
id: ""
title: "Engineering controls and maturity ledger"
summary: "How Ninjasu is built and kept safe: every delivery gate, test tier, boundary check and contract control, its status today (live / partial / planned), what enforces it, and the maturity grades measured against it."
type: reference
status: active
apps: [backend, customer, admin, rider, web]
module: "architecture"
anchors:
  - { repo: backend, path: ".github/workflows/ci.yml" }
  - { repo: backend, path: ".github/workflows/deploy.yml" }
  - { repo: backend, path: "Dockerfile" }
  - { repo: backend, path: "src/main/java/com/example/ninja/config/SecurityConfig.java" }
  - { repo: backend, path: "src/test/java/com/example/ninja/testdb/EmbeddedPostgresJpaTest.java" }
  - { repo: backend, path: "src/test/java/com/example/ninja/testdb/ConcurrentRace.java" }
  - { repo: backend, path: "src/test/java/com/example/ninja/repository/OrderRepositoryGroupFilterTest.java" }
  - { repo: backend, path: "scripts/test-related.mjs" }
  - { repo: web, path: ".github/workflows/ci.yml" }
  - { repo: web, path: "eslint.config.mjs" }
  - { repo: app, path: "__tests__/shared/ordersPaymentsBoundary.test.ts" }
verified_against: "8fe0c41"
updated: 2026-12-09
---

# Engineering controls and maturity ledger

**What this is.** The one page that answers "how well is this project built and kept safe, and
how do we know?". Each row is a *control* (something that stops a class of mistake), what it
protects against, what enforces it, and whether it exists **today**. We come back to this page to
judge maturity and to decide what to build next; it is the audit trail for product confidence.

**What this is not.** Not a file directory (that is each repo's `skills/code_map.md`) and not the
reasons behind a decision (those are ADRs in [`decisions/`](decisions/README.md)). The plan that
builds the missing controls is [`prelaunch-hardening/`](../07-Roadmap/prelaunch-hardening/README.md);
the order is in [`build-order.md`](../07-Roadmap/prelaunch-hardening/build-order.md).

## Status words (use only these)

| Word | Meaning |
|---|---|
| **live** | exists, runs, and blocks or reports what its row says |
| **partial** | exists but misses part of its purpose (the row says what) |
| **planned** | not built; the row names the tracker ID that will build it |
| **retired** | removed on purpose; keep the row one release, then delete it |

## Maturity scorecard

Measured by `/judge project` (baseline) and `/gcp judge full` (latest). Phase 7 of the hardening
program re-runs the baseline scope and compares.

| Dimension | Baseline 2026-12-07 | Target at launch |
|---|---|---|
| Reuse (one owner per rule) | D | B or better |
| Correctness | D | B or better |
| Security | D (F if the guest-join finding was live) | B or better |
| Tests | C+ | B+ or better |

Latest per-repo overall grade, `judge full` 2026-12-09 (partial scope): Backend C, Web C-, App C-,
Rider C. Reports: `07-Roadmap/prelaunch-hardening/reviews/judge-full-2026-12-09/`.

Size today (counted 2026-12-09): Backend 1083 main Java files, 495 test files; App 99 test files;
Rider 3; Web 49 Playwright specs (pure `.ts`, run without a browser). 324 HTTP endpoints, 74
controllers.

## Control register

### A. Delivery gates (how code reaches users)

| ID | Control | Protects against | Mechanism and status today | Planned in |
|---|---|---|---|---|
| G1 | Backend PR check | a PR that does not compile | **partial**: backend `ci.yml` runs `./mvnw -B compile` on PRs to `main` / `feature/**` and on push to `main`. **Report-only test stages live on `feature/hardening` since 2026-12-09 (PR #137), first runner run all green:** `build` 1m19, `test-compile` 1m22, `changed-tests` 56 s, `fast-tests` 1m37 (3136 tests), `db-tests` 3m07 (`@Tag("db")`, 669 tests); runner is about 2.5x faster than this laptop; they never block a merge or `deploy.yml` | tracker P1.3/P1.4, [ADR-0021](decisions/ADR-0021-delivery-gates-actions-authority-for-main.md) |
| G2 | Backend deploy | shipping an unverified or wrong commit | **partial (weak)**: `deploy.yml` on push to `main` SSHes to one EC2 host, `git pull`, builds the image on the host, replaces the container; does not wait for CI, no health check, no rollback | P1.4 |
| G3 | Web CI and deploy | lint/build breakage; bad web release | **partial**: lint + build gate the deploy job; image built in Actions, copied to EC2, health-checked, previous image restored on failure. **Report-only test stage live on `feature/hardening` since 2026-12-09 (PR #65), first runner run all green:** `playwright.unit.config.ts` (656 pure specs, 4 server-dependent specs excluded by a hand-kept list), runner times `build-and-lint` 1m42, S1 `tsc` 1m06 (2m38 on the laptop, so it stays in the chain), S2 changed specs 39 s, S3 unit specs 46 s; `deploy` still needs only `build-and-lint` | F57, P1.4 |
| G4 | App and Rider CI | breakage reaching EAS builds | **live on `feature/hardening` since 2026-12-09 (App PR #68, Rider PR #15), report-only, all green on the runner**: each repo has a new `ci.yml` (S1 `tsc` + `lint`, S2 changed tests, S3 full jest). Runner times: App lint 1m30, tsc 1m28, S2 37 s, S3 1m11; Rider lint 41 s, tsc 34 s, S2 33 s, S3 29 s. The first Rider run caught two defects a laptop run could not: `package-lock.json` written by npm 11 failed `npm ci` under npm 10 (Node 22), fixed by regenerating the lock with npm 10; and a test used `global` while `tsconfig` limits `types` to `jest`, fixed with `globalThis`. Local baseline: App tsc 0 errors, lint 0 errors after the 14 `react/no-unescaped-entities` errors were fixed (App `f908ff3`) + 79 warnings, jest 1049 pass; Rider tsc 0, lint 4 warnings, jest 35 pass | tracker P1.3 (add minimal CI) |
| G5 | Machine safety hook | a Claude session pushing/deleting on `main`, live keys, `DROP DATABASE` | **live**, local only: cannot stop a human, other machines, or the GitHub UI | n/a |
| G6 | Staging environment (Render, own database) | testing deploys and migrations on production | **planned** | P1.2 |
| G7 | Local gate for staging promotion | promoting an untested build to staging | **planned**; local run of the same suite CI runs | P1.3 |
| G8 | Deploy by exact tested image (build once, pull by digest, health check, previous digest, rollback) | wrong or untested code in production, disk-full builds | **planned**; design in [deploy-pipeline-target](../08-Ops/deploy-pipeline-target.md) | P1.4 |
| G9 | Versioned migrations (Flyway) rehearsed on a copy | schema changes that fail or cannot be repeated | **planned**: today `spring.jpa.hibernate.ddl-auto=update` plus hand-run SQL in `db_manual/`; no Flyway dependency | P1.5 |
| G10 | Backup restore drill | data loss we could not recover from | **planned** | P1.6 |
| G11 | Branch protection / required checks | merging a red PR | **not available now**: repos are on the GitHub Free plan (private repos get neither). The deploy workflow's own `needs:` chain is the enforcement; revisit if the team grows | ADR-0021 |

### B. Tests

| ID | Control | Protects against | Mechanism and status today | Planned in |
|---|---|---|---|---|
| T1 | Real-PostgreSQL test slice (embedded PG 17, same major as production) | SQL, constraint and lock behaviour that mocks hide | **live**: `EmbeddedPostgresJpaTest`, `DbManualScript` | n/a |
| T2 | Concurrency harness | two requests on one row at once | **live**: `ConcurrentRace`; races exist for capture, group, idempotency replay, POS void, manual refund, cancel/decline/accept, confirm vs cancel, webhook replay, refund claim and approval | extend: any new contested write |
| T3 | Race tests on cancel/decline/capture, refund claim, webhook replay | double charge, double refund, stock credited twice | **live 2026-12-09** (Backend PR #138): `OrderCancelDeclineRaceDbTest`, `EatNowConfirmCancelRaceDbTest`, `EatNowWebhookReplayRaceDbTest`, `RefundClaimRaceDbTest` (89 tests, real PostgreSQL, real threads, tagged `db`). Each class fails on a deliberate break of its guard (9 mutations: status and CREATED guards, event-id dedupe, lease claim, `requireRequested`, refund webhook status guard, stale-read refresh) and passes on real code; the db stage passed on the GitHub runner. The accept-vs-cancel race is timing-based (2 of 5 red under its mutation), the deterministic stale-accept test is the reliable catch. Open: delivery-transition race (F29), concurrent Eat Now adds (F16), two checkouts on one cart (F26); F27 needs a real gateway to show | P2.2 |
| T4 | Status transition matrix (order, delivery, refund), expected pairs written by hand | illegal status moves, terminal-order resurrection | **planned**: no single transition table exists today | P2.1, P4.1 |
| T5 | Money invariants (seeded random: parts sum to total, no negative, replay safe) and one shared paise helper | lost or leaked paise, over-refund | **planned**; about 6 duplicated paise conversions today | P2.3 |
| T6 | Route-security allow/deny matrix with an unclassified-route tripwire | missing role or ownership gate | **partial**: per-feature tests exist (`Admin*`, `Ops*`, `ScheduleGroup*`, `AdminRefund*` route-security tests); no exhaustive matrix | F50, F51 |
| T7 | Golden JSON for money-bearing responses | silent change of a money field's name, type or unit | **planned** | P2.4 |
| T8 | Related-tests runner | slow local feedback | **live**: `scripts/test-related.mjs`; the full suite runs before `main` | n/a |
| T9 | Required test suite in CI ("launch suite") | merging code that breaks money or status logic | **partial**: test stages live in all four repos on `feature/hardening` since 2026-12-09; they fail closed since 2026-12-15 (a red stage fails the run and skips the stages after it; Free plan cannot block the merge itself, so the merge step reads `gh pr checks`); Web production deploy needs every gate on the same `main` commit; Backend production deploy is still ungated until wave 8 (P1.4); no `run-gates` launch suite (deferred, see T11) | P1.3, [ADR-0021](decisions/ADR-0021-delivery-gates-actions-authority-for-main.md), [ADR-0024](decisions/ADR-0024-money-status-test-strategy-and-ci-cadence.md) |
| T10 | Mutation run (PIT), one-off on the money packages | tests that pass but prove nothing | **planned**, manual, not a gate | P2.x |
| T11 | Fail-fast CI ordering: cheap and often-red checks first, new and changed tests first; fast checks on every push, launch suite on the `run-gates` label and in the deploy | slow feedback, wasted Actions minutes, a new test failing late | **partial**: stage order, base-branch fetch, cancel-superseded-PR-runs and per-stage seconds in the job summary are live in all four repos on `feature/hardening` (report-only; one full round of four PR runs is about 28 billed Actions minutes with each job rounded up, so the Free 2,000 minutes cover about 70 rounds a month, estimated from the first runs); fail-closed since 2026-12-15: job-level `continue-on-error` removed, later stages skip when an earlier one fails (a tolerated failure was already `fail` in `gh pr checks` and `success` only on the run; checked on Backend run 49094758221). Decided 2026-12-15: `run-gates` label DEFERRED (full suites on every PR cost about 71 four-repo rounds a month; revisit only if usage nears 2,000 minutes), gatekeeper job DROPPED (a free plan cannot require a fresh result, the exact-SHA deploy gate covers `main`), per-gate reusable workflows DROPPED; the local gate `scripts/gates.sh` (`--fast` = test-compile, ArchUnit, changed tests; full adds the fast and database suites) and the `.githooks/pre-push` hook exist in the Backend only (branch `hardening/track-c-gates`, `--fast` run green 2026-12-15), the three frontends have none; rule in [deploy-pipeline-target](../08-Ops/deploy-pipeline-target.md) | step 2 of [build-order](../07-Roadmap/prelaunch-hardening/build-order.md) |
| T12 | Access-boundary matrix generated from the spec (every caller type x every authenticated route, embedded Postgres, skipped case = fail) | a route missing an auth, role or shop-ownership check | **planned**; needs the committed spec | build-order step 9, [ADR-0024](decisions/ADR-0024-money-status-test-strategy-and-ci-cadence.md) |
| T13 | Test isolation: test profile refuses a non-embedded datasource, dummy external URLs, no secrets in test jobs, CI in UTC | a test writing to production, hidden time-zone assumptions | **planned**; today only "exclude `NinjaDeliveryServiceApplicationTests`" by convention | step 2, P3.2 |

### B2. Security gates

| ID | Control | Protects against | Mechanism and status today | Planned in |
|---|---|---|---|---|
| S1 | Secret scan (gitleaks) on each PR's own commits | a new secret committed | **planned** | P1.1, step 2 |
| S2 | Critical dependency advisories fail, allowlist with reason | shipping a known-critical library | **planned** | step 2 (launch suite) |
| S3 | Semgrep custom rules, new findings only (SQL concatenation, id from request body, exception text in response) | injection, cross-shop access, leaking internals | **planned** | after step 2 |
| S4 | `db_manual/` append-only, checked from the diff; later migration rehearsal on a throwaway database | editing SQL that already ran in production | **planned** | step 2 (rule), step 6 (rehearsal with Flyway) |
| S5 | Deploy refuses a `main` tip that is not a merged PR | a direct push deploying (no branch protection on Free) | **planned** | step 6, G8 |

### C. Architecture boundaries

| ID | Control | Protects against | Mechanism and status today | Planned in |
|---|---|---|---|---|
| B1 | Backend module boundaries (ArchUnit with frozen baseline) | one domain reaching into another's internals | **built 2026-12-10, report-only** (Backend PR #139 into `feature/hardening`, CI result pending): ArchUnit 1.5.1 `ArchitectureTest`, six frozen rules (repository does not use service/controller; service does not use controller; controller does not use repository; no cycle between `service.*` sub-packages through the custom condition `ServiceSliceCycles`, one stable line per cyclic edge; `service.impl` only used from itself; payment/refund/tax do not use schedule). Frozen debt: controller->repository 2 lines, `service.impl` use 56, money->schedule 34, cycle edges 12 (impl, payment, refund, schedule); repository->service and service->controller 0. **The store is read-only in normal runs** (`allowStoreUpdate=false`): with it on, a renamed or new rule text is frozen as new and passes (proven by a mutation run, found by the Opus and Gemini reviews); freeze a new rule or refresh after a rename or constructor edit with `-Darchunit.freeze.store.default.allowStoreUpdate=true -Darchunit.freeze.refreeze=true` and commit the store diff (a fixed violation also fails until the smaller store is committed). Blind spots: reflection, string JPQL, inlined `static final String` constants (repositories reading `ItemChannelSql`), cycles through the root `service` package. Hand-written `OrderRepositoryGroupFilterTest` stays. Runs about 20 s of test time; CI job `arch-check` not yet blocking | P6.1, [ADR-0022](decisions/ADR-0022-module-boundaries-archunit-dependency-cruiser.md) |
| B2 | Frontend boundaries (dependency-cruiser, baselined, cycles) | features importing each other, cycles | **live, report-only 2026-12-09** (Web PR #66, App #69, Rider #16): dependency-cruiser with a frozen baseline in each repo, `check:deps` in a cheap CI stage, shrink-only refresh script, type-only imports counted, proven against relative, alias, barrel, dynamic and type-only imports. Frozen violations: Web 1 (type-only shop schedule-ticket cycle), App 26 (19 cross-feature including the `cart` <-> `orders` edges, 4 store, 2 shared, 1 cycle), Rider 4 (1 cycle, 2 notifications -> rider, 1 store -> auth). Runs 10 to 45 s on the runner (Node 22). Web keeps its ESLint audience rules for editor feedback; App keeps `ordersPaymentsBoundary.test.ts`. Not yet blocking (step 2 blocking flip) | P6.2 |

### D. API contract

| ID | Control | Protects against | Mechanism and status today | Planned in |
|---|---|---|---|---|
| C1 | Generated frontend types from a committed OpenAPI spec | frontend/backend type drift | **partial** (Backend PR #140): springdoc 3.0.3, a committed spec (262 paths) with a no-database drift test, response schemas require every property and mark nullable ones, pinned `Controller_method` operation ids. Generated frontend types and `oasdiff` are not built; types are still hand-written. Mandatory for MCP-exposed reads, then `x-money` responses | P4.2, P4.4, [ADR-0023](decisions/ADR-0023-typed-api-contract-openapi-spec.md) |
| C2 | Breaking-change diff of the spec (oasdiff) against the released contract | an API change that breaks an older app build | **planned** | P2.4 |
| C3 | Consumer map: generated list of which frontend files call each endpoint | changing an API without knowing who calls it | **planned** (derived, not hand-written) | [contract map](../07-Roadmap/prelaunch-hardening/api-contract-dependency-map.md), build-order step 8 |
| C4 | Spec-driven smoke test: call every GET in the spec on staging, check against its schema | a read API that is broken or drifted from its spec | **planned**; before the live test | build-order step 8 |
| C5 | Declared `x-` markers on endpoints (`x-mcp`, `x-money`, `x-frozen`, `x-owner`) | AI or people changing what shipped apps, money or AI clients depend on | **partial** (Backend PR #140): the four markers exist through `@ApiContract`, piloted on `GET /api/orders/{id}`; the rest of the MCP reads and the money endpoints are not marked yet | build-order step 8 |

### E. Observability and operations

| ID | Control | Protects against | Mechanism and status today | Planned in |
|---|---|---|---|---|
| O1 | Error reporting | unseen production errors | **partial**: Web builds in a Sentry DSN; backend alerting not verified | P7.1 |
| O2 | Alerts with an owner, kill switches, retention rules | slow detection, runaway writes | **planned** | P7.1, P7.2 |

### F. AI and MCP readiness

| ID | Control | Protects against | Mechanism and status today | Planned in |
|---|---|---|---|---|
| M1 | Read-only, per-audience MCP access to user and restaurant data | n/a (a capability, with its own security review first) | **planned**: build-order step 10, default after launch (before the live test only if the `/devils-advocate` review finds a small auth model); GET-only in v1, field projection, no raw DTOs | [MCP plan](../07-Roadmap/mcp-ai-readable-api/README.md) |

## How this page stays true

1. **Same PR rule.** A change to any control above (a workflow, a gate, a boundary rule, a test
   tier, the contract tooling) edits its row in the same PR and moves its status. A new control
   gets a new row. A row that is only a wish stays `planned`.
2. **Anchors and `/sweep`.** The `anchors:` list above names the files that enforce the live
   rows. `/sweep` ([maintenance guide](../90-Meta/maintenance-guide.md)) flags this page when an
   anchor file changed since `verified_against`; re-read the rows, then move `verified_against`
   in the same commit.
3. **Code points here by ID.** At a load-bearing seam (a workflow gate, a boundary baseline file)
   a comment names the control ID, for example `// Control G8`, so `grep -rn "G8"` across the
   repos and the vault finds every place a control touches. Only at seams, never everywhere.
4. **Re-audit.** Phase 7 re-runs `/judge project` against the baseline above and updates the
   scorecard. After launch, re-run it at each major release and after any phase that adds
   controls. Git history of this page is the record of how maturity moved.
5. **Practice note before "live".** A control moves to **live** only when a short practice note
   exists where its row links: what we do, why, how to run it, how it fails. The good practices we
   learn while building are written as we go, not afterwards.
6. **Honesty rule.** Status reflects what was verified, with the date in `updated`. If a row
   cannot be verified today, say "not verified", never "live".
