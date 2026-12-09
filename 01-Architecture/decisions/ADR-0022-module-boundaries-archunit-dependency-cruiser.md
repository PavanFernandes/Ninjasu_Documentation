---
id: ADR-0022
type: decision
status: accepted
apps: [backend, customer, admin, rider, web]
module: "architecture"
anchors:
  - { repo: app, path: "__tests__/shared/ordersPaymentsBoundary.test.ts" }
  - { repo: web, path: "eslint.config.mjs" }
verified_against: "8fe0c41"
updated: 2026-12-09
---

# ADR-0022: Module boundaries are checked by ArchUnit (backend) and dependency-cruiser (frontends), from a frozen baseline

## Context

Coupling between domains is the drift the hardening program keeps finding (Phase 0, question Q1).
Two independent research passes (Claude and Codex, 2026-12-09) agreed on the tools. Measured
today: backend layers mostly clean, but package cycles `schedule` <-> `refund`, `schedule` <->
`payment`, and `payment` -> `refund`; App about 19 cross-feature imports (a `cart` <-> `orders`
cycle) and 6 shared files importing features; Web none; Rider 2. Full evidence:
[phase0-research-verdicts, Q1](../../07-Roadmap/prelaunch-hardening/phase0-research-verdicts.md).

## Decision

1. **Backend: ArchUnit with `FreezingArchRule`.** The violation store is committed and CI runs with
   `allowStoreCreation=false`, so existing debt is frozen and only new violations fail. Slices start
   from the existing `service.*` sub-packages; a per-domain ownership map (`SliceAssignment`) is
   added only after the first rules are green.
2. **Web, App, Rider: dependency-cruiser**, one rule set per repo, `--baseline-mode shrink-only`
   (the baseline may only shrink), `tsPreCompilationDeps: true` so type-only imports count, native
   cycle detection. `no-orphans` stays off (route files load by file system).
3. Before a baseline is frozen, prove each rule rejects relative, aliased, barrel, dynamic and
   type-only imports.
4. `eslint-plugin-boundaries` and `no-restricted-paths` may give editor feedback but are not the
   gate. Spring Modulith is not adopted while code is packaged by layer; revisit if it is
   re-packaged by domain.
5. The existing hand-written tripwires (`OrderRepositoryGroupFilterTest`, the App boundary tests)
   stay: ArchUnit cannot see reflection, string JPQL or shared tables.

Rules: [principles Part 4, principle 21](../principles-part4-engineering-rules.md).

## Consequences

Easy: new coupling fails CI on the first PR that adds it; old debt is visible and can only shrink.
Hard: ArchUnit freeze entries match message text, so a rename re-surfaces old debt and needs a
store refresh in the same PR; a green run proves import hygiene, not behaviour. Severing the
`payment` -> `schedule` imports is a separate refactor, not part of this decision.

## Enforced in

Frontends built 2026-12-09 (tracker P6.2, control row B2 in [engineering-controls](../engineering-controls.md)): dependency-cruiser in Web, App and Rider, frozen baselines of 1, 26 and 4 violations (the ADR estimated 0, 19 + 6 and 2; the extra entries are cycles and store-to-feature imports found by the type-only and alias-aware scan), report-only CI stage in each repo. Backend ArchUnit built 2026-12-10 (Backend PR #139, tracker P6.1, row B1): six frozen rules, store read-only in normal runs because an unknown rule text would otherwise freeze itself and pass; the `service.*` cycle rule is a custom condition that freezes one line per cyclic edge, since ArchUnit's own `beFreeOfCycles` writes capped dependency lists that change on unrelated edits. Frozen: controller->repository 2, `service.impl` use 56, money->schedule 34, cycle edges 12.

---
*Immutable once accepted. If this decision changes, write a new ADR and mark this one `status: superseded` with a link forward.*
