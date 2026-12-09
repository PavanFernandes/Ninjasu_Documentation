---
id: ADR-0024
type: decision
status: accepted
apps: [backend, customer, admin, rider, web]
module: "testing"
anchors:
  - { repo: backend, path: "src/test/java/com/example/ninja/testdb/EmbeddedPostgresJpaTest.java" }
  - { repo: backend, path: "src/test/java/com/example/ninja/testdb/ConcurrentRace.java" }
  - { repo: backend, path: "scripts/test-related.mjs" }
verified_against: "8fe0c41"
updated: 2026-12-09
---

# ADR-0024: Money and status flows are proven by real-PostgreSQL race tests and hand-written expectations, run fail-fast in CI

## Context

The costliest bugs here are double charges, double refunds, stock credited twice and terminal
orders coming back to life. Phase 0 question Q4 (Claude and Codex, 2026-12-09) agreed on the
approach and differed on two points, settled below. Checked: `markCancelledOrDeclinedIfActive` has
no real-database test; route-security tests exist per feature but not as a complete matrix; about
6 sites convert rupees to paise by hand. Evidence:
[phase0-research-verdicts, Q4](../../07-Roadmap/prelaunch-hardening/phase0-research-verdicts.md).

## Decision

1. **Contested money and status writes get real-PostgreSQL race tests** on the existing zonky
   harness (`@EmbeddedPostgresJpaTest`, `ConcurrentRace`), asserting committed state, replay
   behaviour and the count of external calls. A Mockito `verify` is not a substitute. No
   Testcontainers migration.
2. **Transition expectations are written by hand in the test.** Production transition tables are
   extracted as code is touched (P4.1), but a test generated from the same table would pass when
   the table is wrong.
3. **Money invariants use seeded plain-JUnit loops**, after one shared paise helper replaces the
   duplicated conversions, so the invariants test one owner. No jqwik until a JUnit 6 spike; PIT
   runs by hand on the money packages before launch, never as a gate.
4. **First tests, in order:** cancel vs decline vs capture race; same-payment confirmation race plus
   webhook replay; refund claim race; out-of-order webhooks; then the transition matrices,
   scheduled checkout vs expiry, money invariants, route-security matrix with an unclassified-route
   tripwire, golden JSON on money responses. Full list in the verdicts.
5. **Cadence (two triggers, Free plan):** a test is written once per risk and kept forever. While
   coding, only related tests run (`scripts/test-related.mjs`); a pre-push hook runs the fast gates
   locally. **Every push to a PR** runs only the fast stages (S1 static, S2 new and changed tests).
   **The launch suite** (S3, S4, the security gate) runs when the PR is ready: adding the `run-gates`
   label, and always inside the deploy pipeline on `main`. The full suite (without
   `NinjaDeliveryServiceApplicationTests`) runs before a merge to `main`. A new race test is looped
   about 20 times locally once, when written. On Free nothing blocks a merge; the label is
   discipline, the deploy's `needs:` chain is the enforcement (ADR-0021).
6. **Tagging:** database tests are tagged once, on the `@EmbeddedPostgresJpaTest` meta-annotation
   (`@Tag("db")`); the fast stage is everything not tagged `db`.
7. **Tests cannot reach a real database:** the test profile fails at start-up unless the datasource
   is embedded or local, uses dummy values for every external URL and key, and CI gives tests no
   secrets. CI runs in UTC while developers run IST, so a hidden time-zone assumption fails in one
   of the two.
8. **Route security is one generated matrix:** every caller type (no token, bad token, deactivated
   user, removed staff, another shop's owner, role-less staff on permission routes) against every
   authenticated route in the committed spec, on embedded Postgres; it fails if any caller gets
   through, a route crashes, a row of another shop changes, or a case is skipped. It replaces
   per-feature route tests as the gate once the spec exists (build-order step 8).

Rules: [principles Part 4, principle 23](../principles-part4-engineering-rules.md). CI stages:
[deploy-pipeline-target](../../08-Ops/deploy-pipeline-target.md).

## Consequences

Easy: the expensive failure modes are pinned by tests that hit real locks and constraints; CI
feedback on a typical PR arrives in minutes. Hard: race tests assert the invariant, never which
thread won; the first CI run will expose order-dependent tests; embedded Postgres needs the Maven
cache in CI; timings are unmeasured until build-order step 2 runs.

## Enforced in

Not yet built: build-order steps 2, 4 and 9, tracker P2.1 to P2.3, control rows T3 to T7, T9, T11 in
[engineering-controls](../engineering-controls.md).

---
*Immutable once accepted. If this decision changes, write a new ADR and mark this one `status: superseded` with a link forward.*
