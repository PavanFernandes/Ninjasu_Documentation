# Hardening build order (revised 2026-12-09, second revision)

Replaces the order implied by the README phase list for the **safety and quality controls**. The
README phases still describe the whole program; this page says what to build next and why in that
order. Controls and their status: [engineering-controls](../../01-Architecture/engineering-controls.md).
Decisions behind it: [phase0-research-verdicts](./phase0-research-verdicts.md), [ADR-0021](../../01-Architecture/decisions/ADR-0021-delivery-gates-actions-authority-for-main.md).
Map of everything related: [Engineering MOC](../../00-Maps/Engineering-MOC.md).

**Constraints that shaped the order:** repos are on the GitHub Free plan; one or two people; `main`
is pushed rarely; nothing reaches `main` before the Schedule end-to-end test; Maven is slow here;
effort figures are the researchers' estimates, unmeasured. "Live test" below means the full staging
round (tracker P7.3).

## Order

| # | Build | Why here | Depends on | Tracker / control | Done when (evidence) |
|---|---|---|---|---|---|
| 1 | Record decisions and the controls ledger | Everything below cites them | research | P0.6, P0.7; ADR-0021 | docs committed; ledger rows exist |
| 2 | **CI test job, ordered fail-fast** (cheap and likely-to-fail first, new and changed tests first; see the rule below), report-only at first, in all four repos; then blocking. Measure runtime; fix what only fails on a clean runner | Biggest risk today: `main` deploys on a compile check. Safe to build: deploys nothing | none | G1, G3, G4, T9, T11; F57 | a PR shows a result in every repo; stage timings recorded in the ledger |
| 3 | **Backup restore drill** (parallel, independent) | Cheap; protects data that cannot be recreated | none | G10 / P1.6 | one restore from a real backup, timed, written down |
| 4 | **Money races first**: real-DB tests for cancel vs decline vs capture, same-payment double capture plus webhook replay, refund claim race, out-of-order webhooks | Prevents double charge and refund, the costliest bugs; makes step 2 worth having | 2 | T2, T3; P2.2 | each fails on a deliberate break and passes after |
| 5 | **Staging** (Render + own database) and the **local gate** for staging promotion | Nowhere safe to rehearse deploys before this | 2, 4 | G6, G7; P1.2, P1.3 | a build deploys to staging from the gate's output |
| 6 | **Deploy hardening** rehearsed on staging: test -> build once -> GHCR -> deploy by digest, health check, previous digest, rollback, break-glass; **Flyway** rehearsed on a copy of data | Now there is somewhere safe to prove it; reaches production only at the big merge | 5 | G2, G8, G9; P1.4, P1.5 | a staged deploy rolls back by itself on a failed health check |
| 7 | **Boundary checks**: ArchUnit (backend) and dependency-cruiser (three frontends), baselined | Needs the CI from step 2; stops new coupling | 2 | B1, B2; P6.1, P6.2 | a deliberate forbidden import fails |
| 8 | **API contract and dependency map**, before the live test: spec customizers, annotations and `x-` markers (MCP-exposed endpoints first), committed spec, `oasdiff` gate, generated types, consumer map, spec-driven smoke test of every GET on staging. Design: [api-contract-dependency-map](./api-contract-dependency-map.md) | Tells an AI or a person what a change touches; proves every read API works before the live test | 2, 5 | C1 to C5; P2.4, P4.2, P4.4 | smoke test green on staging; a removed field fails `oasdiff` and a frontend `tsc` |
| 9 | **Rest of the money/status tests** and fixes: hand-written transition matrix, one shared paise helper plus seeded invariants, route-security matrix, golden JSON; then F35, F25, F27 | Larger and less urgent than step 4 | 4 | T4 to T7; P2.1, P2.3; F35, F25, F27, F50 to F56 | matrix fails when a status is added without a decision |
| 10 | **MCP v1, GET only**, restaurant MCP first, then customer: `/devils-advocate` first (auth model, gateway), then build read-only; real AI client run against staging. Plan: [MCP](../mcp-ai-readable-api/README.md) | Before the live test, so the 53 candidate reads are exercised by a real consumer too | 8; DA approval | M1 | an AI client answers an owner's sales question and a customer's order-status question on staging |
| 11 | **One-way doors and launch readiness**: E.164 phones, time zone per shop, currency per order, `/api/v1`, minimum app version, brand config; alerts, kill switches, retention; **the live test (full staging round)**; `/judge project` against the baseline; multi-agent `/security-review`; `/gcp judge deep`; then `feature/hardening` -> `feature/schedule` -> `main` after the Schedule end-to-end test | The launch gate itself | all above | P5.x, P7.x | scorecard in the ledger re-measured |

## MCP placement (decision, Claude's, at Samivan's request 2026-12-09)

MCP is built **before** the live test, in two parts so it cannot hold the launch hostage:
- **8 (contract, dependency map, smoke test)** is mandatory before the live test. It alone delivers
  "every read API works" and the safety net for changing APIs later.
- **10 (the MCP itself)** follows 8 and lands before the live test **only if** its devil's advocate
  review approves the auth model. If the authentication work turns out large (OAuth 2.1 in front of
  phone-OTP login), step 10 moves to just after launch and step 8 is unaffected.

## CI test ordering rule (applies to every repo's pipeline, from step 2)

1. Order every check by **cost ascending**, and within equal cost by **how often it fails on a
   routine PR, descending**. The fastest and most-often-red checks run first.
2. **New and changed tests run first**, ahead of the existing suite, so a new test that fails shows
   up in the first minutes.
3. Each stage stops the run on failure (fail fast); this also saves the Free plan's 2,000 monthly
   Actions minutes.
Details and mechanics: [deploy-pipeline-target, "CI test ordering"](../../08-Ops/deploy-pipeline-target.md).

## Documentation rule (every step)

A step is not done until (a) its row in [engineering-controls](../../01-Architecture/engineering-controls.md)
moves to **live** with the date, and (b) a short practice note exists where that row links: what we
do, why, how to run it, how it fails. The good practices we learn while implementing are written
here as we go, not afterwards, and feed the good-coding-practice rulebook (tracker P0.6).

## What changed from the first revision, and why

- **Fail-fast ordering and new-tests-first added to step 2** (Samivan, 2026-12-09).
- **New step 8, contract and dependency map, before the live test** (Samivan wants it before the
  live test); the old "typed contract pilot" moved into it.
- **MCP placed before the live test** with a fallback (see above).
- Earlier changes stand: staging before deploy hardening; restore drill early; tests in CI before
  more tests; boundary checks after CI; local gate not the authority for `main` (ADR-0021).
