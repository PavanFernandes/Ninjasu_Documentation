# Hardening build order (revised 2026-12-09, second revision)

Replaces the order implied by the README phase list for the **safety and quality controls**. The
README phases still describe the whole program; this page says what to build next and why in that
order. Controls and their status: [engineering-controls](../../01-Architecture/engineering-controls.md).
Decisions behind it: [phase0-research-verdicts](./phase0-research-verdicts.md), ADR-0021 to ADR-0024 ([index](../../01-Architecture/decisions/README.md)).
Rules: [principles Part 4](../../01-Architecture/principles-part4-engineering-rules.md).
Map of everything related: [Engineering MOC](../../00-Maps/Engineering-MOC.md).

**Constraints that shaped the order:** repos are on the GitHub Free plan; one or two people; `main`
is pushed rarely; nothing reaches `main` before the Schedule end-to-end test; Maven is slow here;
effort figures are the researchers' estimates, unmeasured. "Live test" below means the full staging
round (tracker P7.3).

## Order

| # | Build | Why here | Depends on | Tracker / control | Done when (evidence) |
|---|---|---|---|---|---|
| 1 | Record decisions and the controls ledger | Everything below cites them | research | P0.6, P0.7; ADR-0021 | docs committed; ledger rows exist |
| 2 | **CI test job, ordered fail-fast** (cheap and likely-to-fail first, new and changed tests first; see the rule below), report-only at first, in all four repos; then blocking. Two triggers: fast stages on every PR push, the launch suite on the `run-gates` label (gatekeeper checks the merge commit is built from the PR head); each gate a reusable workflow; secret scan of PR commits; `db_manual/` append-only rule; test profile refuses a non-embedded datasource; CI in UTC; `scripts/gates.sh` plus a pre-push hook. Measure runtime; fix what only fails on a clean runner | Biggest risk today: `main` deploys on a compile check. Safe to build: deploys nothing | none | G1, G3, G4, T9, T11; F57 | a PR shows a result in every repo; stage timings recorded in the ledger |
| 3 | **Backup restore drill** (parallel, independent) | Cheap; protects data that cannot be recreated | none | G10 / P1.6 | one restore from a real backup, timed, written down |
| 4 | **Money races first**: real-DB tests for cancel vs decline vs capture, same-payment double capture plus webhook replay, refund claim race, out-of-order webhooks | Prevents double charge and refund, the costliest bugs; makes step 2 worth having | 2 | T2, T3; P2.2 | each fails on a deliberate break and passes after |
| 5 | **Staging** (Render + own database) and the **local gate** for staging promotion (the full `scripts/gates.sh` from step 2, run before promoting) | Nowhere safe to rehearse deploys before this | 2, 4 | G6, G7; P1.2, P1.3 | a build deploys to staging from the gate's output |
| 6 | **Deploy hardening** rehearsed on staging: test -> build once -> GHCR -> deploy by digest, health check, previous digest, rollback, break-glass; **Flyway** rehearsed on a copy of data | Now there is somewhere safe to prove it; reaches production only at the big merge | 5 | G2, G8, G9; P1.4, P1.5 | a staged deploy rolls back by itself on a failed health check |
| 7 | **Boundary checks**: ArchUnit (backend) and dependency-cruiser (three frontends), baselined | Needs the CI from step 2; stops new coupling | 2 | B1, B2; P6.1, P6.2 | a deliberate forbidden import fails |
| 8 | **API contract and dependency map**, before the live test: spec customizers, annotations and `x-` markers (MCP-exposed endpoints first), committed spec, `oasdiff` gate, generated types, consumer map, spec-driven smoke test of every GET on staging. Design: [api-contract-dependency-map](./api-contract-dependency-map.md) | Tells an AI or a person what a change touches; proves every read API works before the live test | 2, 5 | C1 to C5; P2.4, P4.2, P4.4 | smoke test green on staging; a removed field fails `oasdiff` and a frontend `tsc` |
| 9 | **Rest of the money/status tests** and fixes: **one shared paise helper first** (so the invariants test one owner, not six copies), then seeded invariants, hand-written transition matrix, **access-boundary matrix generated from the spec** (T12, replaces per-feature route tests as the gate), route-security matrix, golden JSON; then F35, F25, F27 | Larger and less urgent than step 4 | 4 | T4 to T7; P2.1, P2.3; F35, F25, F27, F50 to F56 | matrix fails when a status is added without a decision |
| 10 | **MCP v1, GET only**, restaurant MCP first, then customer: `/devils-advocate` first (auth model, gateway, field projection), then build read-only; real AI client run against staging. Plan: [MCP](../mcp-ai-readable-api/README.md) | **Default: just after launch.** Before the live test only if the DA finds a small auth model | 8; DA approval | M1 | an AI client answers an owner's sales question and a customer's order-status question on staging |
| 11 | **One-way doors and launch readiness**: E.164 phones, time zone per shop, currency per order, `/api/v1`, minimum app version, brand config; alerts, kill switches, retention; **the live test (full staging round)**; `/judge project` against the baseline; multi-agent `/security-review`; `/gcp judge deep`; then `feature/hardening` -> `feature/schedule` -> `main` after the Schedule end-to-end test | The launch gate itself | all above | P5.x, P7.x | scorecard in the ledger re-measured |

**Before `main` (Samivan, 2026-12-11):** these tracker rows also ship before the merge to `main`, not after: P3.1 to P3.5, P4.1, P4.3, P4.4, P6.3 to P6.5, F12, F35, F49, F50 to F57, and the unbuilt step 2 items (`run-gates` label, gatekeeper, secret scan, `scripts/gates.sh`, blocking mode). P5.1 phones and P5.2 time zones are built now from [phones-and-time-zones-plan](./phones-and-time-zones-plan.md) (geld deep 2026-12-11). After that only testing (device, web, end-to-end, product flow, performance) and go-live remain.

**Where the new items go (placed 2026-12-11).** Waves continue the lanes table below. Wave 4 and the overnight run are closed (Codex round done, merged into `feature/hardening` 2026-12-10: Backend #142, App #71, Rider #17, Web #67).

| Wave | Backend | Web | App | Rider | Samivan |
|---|---|---|---|---|---|
| 5 | phones + zones backend (`PhoneNumbers`, `TimeZones`, `shops.timezone`, DTO instants, KOT by business day = P3.4, INV-3); P3.5 Eat Now opening hours; P3.1 JVM flags; P3.2 isolate the prod-booting test | P5.x client part: zone-taking helper, raw device-zone sites, delivery timeline, phone formatter (after the backend PR merges) | P3.3 Decline permission; P5.x client part: POS history business day, phone formatter, Schedule UTC fallback | P5.x client part: time helper, phone formatter | decisions 1-2 of the plan; PRE-1 to PRE-3 counts; step 3 restore drill; step 5 staging accounts |
| 6 (was 6 + 7, merged 2026-12-12; numbers 8-10 unchanged) | Track A, one lane, in this order: F12 (re-scope first), F49, P4.4, P4.1 server side. Track B, any time: F50 to F54 test gaps (built, in PRs), F35. Track C, any time: step 2 leftovers (`run-gates`, gatekeeper, `scripts/gates.sh`; secret scan done). Tail: P4.3, then blocking mode | Track B: F57 (CI gate + stale POS e2e). Tail: P4.1 client switch, P4.3, blocking mode | Track B: F55 (POS tests), F56 (built). Tail: P4.1 client switch, P4.3, blocking mode | Tail: P4.1 client switch, P4.3, blocking mode | step 6 secrets for deploy-by-digest |

**Order inside the merged wave 6.** Tracks A, B and C run in parallel; they touch different repos or different files. Three orderings still hold: (1) the test PRs (#151, #153, #155, F55, F57) merge before P4.1 rewrites status handling, because they are its safety net; (2) the P4.1 client switch follows the P4.1 server side; (3) P4.3 dead code follows the client switch (it removes the client status logic the switch makes dead), and blocking mode is last, once every suite is green.

**Track C closed 2026-12-15 (Samivan: "you decide", Codex second opinion, claims verified).** Built: fail-closed CI in all four repos (job-level `continue-on-error` removed; later stages skip on an upstream failure), Backend changed-test selection fails hard on a git error instead of skipping, Web changed-spec selection uses a full checkout, Web production deploy needs every gate. Deferred: `run-gates` label (minutes are not the constraint), Web/App/Rider `gates.sh` (no caller until staging promotion). Dropped: gatekeeper job, per-gate reusable workflows. Moved to wave 8 with P1.4: Backend production gate (test, build once, deploy by digest; `deploy.yml` today builds on the host after a bare push to `main`) and keeping a delayed older run from replacing a newer release.
| 8 | step 6 deploy rehearsal + P1.5 Flyway (the phone and zone SQL become Flyway migrations if Flyway lands first, else hand-run `db_manual` at the deploy); staging runs of step 8 smoke and step 10 MCP | | | | staging values; F2/P1.1 |
| 9 | step 11b: P7.1 alerts, P7.2 kill switches and retention | | | | ops accounts |
| 10 | P7.3 live test; P7.4 reviews; merge chain to `main` (phone and zone SQL run at that deploy, in the plan's order) | | | | go/no-go |

Docs lane, any wave: P6.3 split the code map, P6.4 root AI setup under version control, P6.5 prune MEMORY.md.

**Status 2026-12-09:** steps 1 and 2 done (report-only CI, all four repos). Step 4 done (Backend PR #138). Step 7 done for the three frontends (Web #66, App #69, Rider #16); backend ArchUnit merged 2026-12-10 (Backend PR #139, wave 3); step 8 springdoc 3.0.3 + customizers + committed spec built (Backend PR #140, wave 3), with generated types, `oasdiff`, the consumer map and the smoke test still to do. Steps 3 and 5 are Samivan's. Steps 6, 8 to 11 not started.

**Status 2026-12-10 (wave 4 closed):** the overnight run (paise helper, golden JSON, transition and route matrices, MCP tokens and gateway, app-config force update, generated types and consumer maps, oasdiff, staging deploy-by-digest) passed 6 Codex and 2 Neon reviews, and all findings were fixed. It is merged into `feature/hardening`: Backend #142, App #71, Rider #17, Web #67. The gateway `Ninjasu_MCP` is local only, with no remote yet. Open: backend MCP redaction before prod, the staging environment plus `STAGING_HOST_FINGERPRINT` (step 5), and phone tests 11-12. Log: [overnight-run-2026-12-10.md](overnight-run-2026-12-10.md).

## MCP placement (decision, Claude's, at Samivan's request 2026-12-09)

MCP is split in two parts so it cannot hold the launch hostage:
- **8 (contract, dependency map, smoke test)** is mandatory before the live test. It alone delivers
  "every read API works" and the safety net for changing APIs later.
- **10 (the MCP itself)** defaults to **just after launch** (Claude, on Samivan's delegation,
  2026-12-09: OAuth 2.1 in front of phone-OTP login is likely large and the MCP adds no reliability
  to the launch). It moves before the live test only if its devil's advocate review finds a small
  auth model. Step 8 is unaffected either way.

## CI test ordering rule (applies to every repo's pipeline, from step 2)

1. Order every check by **cost ascending**, and within equal cost by **how often it fails on a
   routine PR, descending**. The fastest and most-often-red checks run first.
2. **New and changed tests run first**, ahead of the existing suite, so a new test that fails shows
   up in the first minutes.
3. Each stage stops the run on failure (fail fast); this also saves the Free plan's 2,000 monthly
   Actions minutes.
Details and mechanics: [deploy-pipeline-target, "CI test ordering"](../../08-Ops/deploy-pipeline-target.md).

## Parallel lanes (planned 2026-12-09)

**The constraint that shapes this:** one checkout per repo and no git worktrees unless Samivan asks,
so two sessions can work at once only in **different repos**. The four frontends and the human
tasks parallelise freely; the **backend is the bottleneck** (steps 2, 4, 7, 8, 9 and 6 all land
there). Maven is slow here, so two backend test runs on one laptop also slow each other.

| Wave | Backend lane | Web lane | App lane | Rider lane | Samivan (needs his accounts) |
|---|---|---|---|---|---|
| 1, now | step 2: CI test job (`ci.yml`, `@Tag("db")` on `@EmbeddedPostgresJpaTest`, fetch base, concurrency), report-only | step 2: test stage in `ci.yml`, F57 report-first, concurrency, fetch base | step 2: new `ci.yml` (`tsc`, eslint, jest), report-only | step 2: new `ci.yml`, report-only | step 3 restore drill (Neon); step 5 accounts: Render service + staging database; check the GitHub billing page; create the `read:packages` token for EC2 |
| 2 | step 4: money race tests (new test files; fixes go in their own PRs) | step 7: dependency-cruiser baseline | step 7: dependency-cruiser baseline (the `cart` <-> `orders` cycle is frozen, not fixed) | step 7: dependency-cruiser baseline | step 5: wire staging env values |
| 3 | step 7 ArchUnit, then step 8 springdoc 3.x + customizers + spec-dump test (both touch `pom.xml`: one after the other) | waits for the spec | waits for the spec | waits for the spec | review step 4 results |
| 4 | step 6 deploy hardening rehearsed on staging; step 9 (paise helper first) | step 8: generated types | step 8: pilot `getOrder`, then MCP and money types | step 8: generated types | step 8 smoke test on staging |
| 5 | step 11 launch readiness | | | | live test |

**Synergy with open findings:** step 4's race tests are the natural vehicle for F16 (concurrent Eat
Now adds), F26 (two checkouts on one cart), F27 (refund resend after lease), F29 (stale delivery
transition): write the race test, watch it fail, fix in the same lane.

**To unblock the backend:** Samivan may allow one extra backend worktree for wave 2, so step 4 (test
files only) runs beside step 2 (workflow and one annotation). Their files do not overlap. Without
it, the backend lane runs its steps one after another. `/lanes` can run this table as lane briefs.

## Documentation rule (every step)

A step is not done until (a) its row in [engineering-controls](../../01-Architecture/engineering-controls.md)
moves to **live** with the date, and (b) a short practice note exists where that row links: what we
do, why, how to run it, how it fails. The good practices we learn while implementing are written
here as we go, not afterwards, and feed [principles.md](../../01-Architecture/principles.md) and the ADRs (tracker P0.6).

## What changed from the first revision, and why

- **Fail-fast ordering and new-tests-first added to step 2** (Samivan, 2026-12-09).
- **New step 8, contract and dependency map, before the live test** (Samivan wants it before the
  live test); the old "typed contract pilot" moved into it.
- **MCP placed before the live test** with a fallback (see above). Later the same day the default
  flipped to just after launch, after an external review (Gemini) and Claude's check.
- **External review applied (2026-12-09):** spec drift moved from S1 to S4; base-branch fetch and
  cancel-superseded runs added; deploy checks it is still `main` head and pulls before stopping;
  minutes budget counts PR runs; paise helper before invariants; MCP field projection. Registry
  stays GHCR (Codex second opinion: Render pulls from a registry). Parallel lanes added.
- **Patterns adopted from a mature reference CI (2026-12-09), Free-plan-compatible only:** two
  triggers (fast on push, launch suite on `run-gates`), gatekeeper merge-ref check, reusable gate
  workflows, deploy refuses a non-PR `main` tip, pre-push hook running the CI script, test profile
  that refuses a real database, CI in UTC, spec-generated access-boundary matrix, spec ratchets
  (schemas, exposure class, breaking-change label), security gate (secrets, critical deps, Semgrep
  new-only), append-only hand-run SQL. Not adopted (need a paid plan): required checks,
  approval-triggered gates, PR provenance checks on `main`. Rules: principles Part 4.
- Earlier changes stand: staging before deploy hardening; restore drill early; tests in CI before
  more tests; boundary checks after CI; local gate not the authority for `main` (ADR-0021).
