# Hardening build order (revised 2026-12-09)

Replaces the order implied by the README phase list for the **safety and quality controls**. The
README phases still describe the whole program; this page says what to build next and why in that
order. Controls and their status: [engineering-controls](../../01-Architecture/engineering-controls.md).
Decisions behind it: [phase0-research-verdicts](./phase0-research-verdicts.md), [ADR-0021](../../01-Architecture/decisions/ADR-0021-delivery-gates-actions-authority-for-main.md).

**Constraints that shaped the order:** repos are on the GitHub Free plan; one or two people; `main`
is pushed rarely; nothing reaches `main` before the Schedule end-to-end test; Maven is slow here;
effort figures are the researchers' estimates, unmeasured.

## Order

| # | Build | Why here | Depends on | Tracker / control | Done when (evidence) |
|---|---|---|---|---|---|
| 1 | Record decisions and the controls ledger | Everything below cites them | research | P0.6, P0.7; ADR-0021 | this folder committed; ledger rows exist |
| 2 | **CI test job, report-only first**, on PRs to `feature/**` and `main`: run the existing backend suite (without `NinjaDeliveryServiceApplicationTests`), Web specs, App and Rider `jest` + `tsc` + `eslint`. Measure runtime and fix what only fails on a clean runner (embedded Postgres download, Maven cache). Then make it blocking | Biggest risk today: `main` deploys on a compile check. Safe to build: it deploys nothing | none | G1, G3, G4, T9; F57 | a PR shows a test result in every repo; runtime recorded in the ledger |
| 3 | **Backup restore drill** (parallel, independent) | Cheap and answers "can we recover data"; needs nothing else | none | G10 / P1.6 | one restore from a real backup, timed, written down |
| 4 | **Money races first**: real-DB tests for cancel vs decline vs capture, same-payment double capture plus webhook replay, refund claim race, out-of-order webhooks; add them to the launch suite | They prevent double charge and double refund, the costliest bugs; they make step 2 worth having | 2 | T2, T3; P2.2 | each test fails on a deliberate break (mutation-proof) and passes after |
| 5 | **Staging** (Render + its own database) and the **local gate** for staging promotion | Needed before deploy changes can be rehearsed; user answer: local gate arrives with staging | 2, 4 | G6, G7; P1.2, P1.3 | a build deploys to staging from the gate's output |
| 6 | **Deploy hardening**, rehearsed on staging: test -> build once -> GHCR -> deploy by digest, health check, previous digest, rollback, break-glass; **Flyway** rehearsed on a copy of data | Now there is somewhere safe to prove it; reaches production only at the big merge | 5 | G2, G8, G9; P1.4, P1.5 | a staged deploy rolls back automatically on a failed health check; a migration applies twice to a copy cleanly |
| 7 | **Boundary checks**: ArchUnit (backend, `service.*` slices, frozen baseline) and dependency-cruiser (Web, App, Rider) | Needs the CI from step 2 to run in; prevents new coupling | 2 | B1, B2; P6.1, P6.2 | a deliberate forbidden import fails the check; baseline file committed |
| 8 | **Rest of the money/status tests** and fixes: hand-written transition matrix; one shared paise helper plus seeded invariants; route-security matrix with a tripwire; golden JSON; then F35, F25, F27 | Larger and less urgent than step 4; fixes ride on the test patterns | 4 | T4 to T7; P2.1, P2.3, P2.4; F35, F25, F27, F50 to F56 | matrix fails when a status is added without a decision |
| 9 | **MCP**: `/devils-advocate` on the design -> typed-contract pilot on the first MCP's endpoints (restaurant MCP first, recommended) -> build read-only -> second MCP | A product feature, not a launch safety control; placement depends on whether it is launch scope | 2; DA | M1, C1; [MCP plan](../mcp-ai-readable-api/README.md) | a real AI client answers an owner's sales question through the MCP |
| 10 | **One-way doors and launch readiness**: E.164 phones, time zone per shop, currency per order, `/api/v1`, minimum app version, brand config; alerts, kill switches, retention; full staging round; `/judge project` against the baseline; multi-agent `/security-review`; `/gcp judge deep`; then `feature/hardening` -> `feature/schedule` -> `main` after the Schedule end-to-end test | The launch gate itself | all above | P5.x, P7.x | scorecard in the ledger re-measured |

## What changed from the earlier order, and why

- **Staging moved before deploy hardening** (was Phase 1 in one lump): deploy changes cannot be
  tested safely on the production host, and the Free plan gives no other rehearsal place.
- **Restore drill pulled forward**: independent, cheap, and protects the one thing that cannot be
  recreated.
- **Tests in CI come before more tests**: a test nobody runs before merge protects nothing.
- **Boundary checks after CI**: they only help once a pipeline runs them.
- **MCP is its own track** (step 9), not part of the safety order. If it is launch scope, start its
  design review (`/devils-advocate`) in parallel with steps 5 to 7.
- **Local-gate-as-authority dropped for `main`** (ADR-0021): it stays for staging.
