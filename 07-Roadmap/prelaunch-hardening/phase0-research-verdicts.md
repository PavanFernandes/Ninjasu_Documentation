# Phase 0 research verdicts (Q1 to Q4)

**Date:** 2026-12-09. **Method:** per question, one Claude researcher (Sonnet, high effort, web + repo) and one blind read-only Codex pass (`gpt-6.2-sol`, medium effort), same brief, then compared; every claim that only one side made was checked against the code or the source.
**Status:** research done (P0.2 to P0.5). Rules (P0.6) written 2026-12-09 into [principles Part 4](../../01-Architecture/principles-part4-engineering-rules.md) and ADR-0022 to ADR-0024; decisions (P0.7) closed, see "Closed 2026-12-09" at the end.
**Tracker:** P0.2 Q1, P0.3 Q2, P0.4 Q3, P0.5 Q4.

Nothing here was run on the real repos except the Q2 mini-app experiment; first real runs will give true baseline sizes.

---

## Q1. Module boundaries

**Verdict (both passes agree):**
- **Backend: ArchUnit 1.5.1 with `FreezingArchRule`** (frozen violation store committed, `allowStoreCreation=false` in CI). It reads bytecode, so the layer-first packaging does not matter. **Spring Modulith rejected for now:** it treats direct sub-packages of the main package as modules, ours are `controller/ service/ repository/`; revisit only if code is re-packaged by domain.
- **Web, App, Rider: dependency-cruiser 18.9.x**, one shared rule set per repo: resolved-path rules, native cycle detection, `--baseline` / `--ignore-known`, baseline may only shrink (`--baseline-mode shrink-only`), `tsPreCompilationDeps: true` so type-only imports are seen. Do not enable `no-orphans` (route files load by file system).
- `eslint-plugin-boundaries` / `no-restricted-paths` stay as editor feedback only, not the gate (no cycle detection; ESLint bulk suppressions count per file and rule, so one bad import swapped for another can hide; neither pass verified how the counts match). Nx, Madge, Sonar, jMolecules rejected.

**Where they differed:** Claude slices the backend by existing `service.*` sub-packages (simple, works now). Codex maps each domain across the layers with a custom `SliceAssignment` (more accurate, needs a maintained ownership map). **Decision: start with sub-package slices, add the ownership map after the first rules are green.**

**Measured by Claude's own import-count script (approximate):**
- Backend: layers already mostly clean (2 repository files import service, 1 controller imports a repository, 1 controller imports `service.impl`). Package cycles: `schedule` <-> `refund` (13 / 12 imports), `schedule` <-> `payment` (10 / 3), `payment` -> `refund` 8.
- App: about 19 cross-feature imports (cart <-> orders is a cycle), 6 shared/store/lib files import `features`. Web: 0 cross-feature. Rider: 2 (notifications -> rider).
- The App already has `__tests__/shared/ordersPaymentsBoundary.test.ts` and `scheduleBoundary.test.ts` (Codex could not find them; Claude did).

**Rules proposed (strength):** BE-ARCH-01 ArchUnit in CI with frozen baseline (MUST); BE-ARCH-02 layers (MUST); BE-ARCH-03 no new cycles between `service.*` (MUST); BE-ARCH-04 core packages do not depend on `service.impl` (DEFAULT); BE-ARCH-05 money-path packages (`payment`, `refund`, `tax`) do not depend on `schedule` (DEFAULT); FE-ARCH-01 dependency-cruiser in CI (MUST); FE-ARCH-02 no cross-feature imports (MUST); FE-ARCH-03 shared/store/lib/utils do not import features (MUST); FE-ARCH-04 no cycles, type-only included (MUST); FE-ARCH-05 features do not import `app/`, production code does not import tests (DEFAULT); deep-import control via barrels (CONSIDER); revisit Modulith if re-packaged (CONSIDER).

**Risks:** freeze entries match on message text, so renames re-surface old debt; ArchUnit misses reflection, string JPQL and shared tables (the `OrderRepositoryGroupFilterTest` tripwire stays); a green dependency-cruiser run proves import hygiene, not behaviour. Before freezing, prove the rules reject relative, aliased, barrel, dynamic and type-only imports.

**First step:** backend `ArchitectureTest` + frozen store; per frontend `arch:check` script, baseline after the rejection checks. **None of this runs in CI today** (backend CI compiles only; App and Rider have no CI), so it lands together with the Q3/Q4 gate.

---

## Q2. OpenAPI to TypeScript

**Verdict:** **`@hey-api/openapi-ts`, types-only (configure only the TypeScript plugin, no SDK, no client), pinned to an exact version, generated into each repo (D1)**, from one committed backend spec; **`oasdiff breaking` against the released contract** in backend CI; each frontend regenerates and diffs in CI. Web keeps axios, App and Rider keep `fetchFn`; the generated whole-body type slots into the existing generic (`fetchFn<Generated200>(...)`, `apiClient.get<...>`).

**Disagreement and how it was settled:** Claude picked `openapi-typescript` 7.13 (ran it, smallest output); Codex picked hey-api and rejected `openapi-typescript` as "maintenance mode". Claude relied on a roadmap discussion that says the opposite. **Checked:** the repo README (fetched 2026-12-09) says "This project is in maintenance mode and is no longer receiving future updates" at the top, covering the whole repo. Claude also found `openapi-typescript` crashes on TypeScript 7.0.2 (peer range `^5.x`). So new work should not start on it. Hey API also works on the same spec (Claude ran it) but is pre-1.0 ("pin an exact version"). **Fallback if hey-api fails the pilot fixture: `openapi-typescript` frozen on TS 5/6, then Kubb.** Rejected by both: Orval (always a client), OpenAPI Generator (turns `date-time` into `Date` plus runtime code that disagrees with the wire), `openapi-fetch` (would bypass `fetchFn` auth/timeout/`ApiError`).

**Verified facts (Claude ran a Boot 4.0.3 mini app with a copy of `ApiResponse<T>`):**
- springdoc renders one concrete schema per type argument (`ApiResponseOrderResponse`, `ApiResponseVoid`, ...); no generic `T` leaks.
- UUID -> `string` (`format: uuid`); `BigDecimal` -> `number` in spec AND wire (JSON numbers); `Long` -> integer int64; enums -> full string enums; `LocalTime` -> odd `time-local` format (treated as string).
- **Spec accuracy gap (the real cost):** by default springdoc marks NO response field `required` and none nullable, so `declineReason?: string` is emitted while the wire sends `null`. The TS type is wrong in the dangerous direction. A 10-line `OpenApiCustomizer` (required + nullable by default, tighten with `@NotNull` / `@Schema(requiredMode=REQUIRED)`) fixes it; `$ref` property nullability still unsolved.
- springdoc emits no error responses (handlers return `ResponseEntity`); the error envelope must be hand-typed once. Error payloads really vary (`Map<String,String>`, plain `String`, `Map<String,Object>` for schedule conflicts, typed cart-conflict), so one universal error type would misstate the contract (Codex).
- Backend: `pom.xml` has springdoc **2.8.6**; Boot 4.0.x needs the springdoc 3.x line (matrix lists 3.0.x; Claude ran 3.2.1 on Boot 4.0.3 fine). Start on 3.0.3 per the matrix or 3.2.1 per the experiment and smoke-test on the real Boot patch. Only 2 of 74 controllers carry springdoc annotations; about 7 methods return untyped `ResponseEntity<>` and need explicit types; no `produces` anywhere, so pin `operationId`s.
- 222 DTO files (177 `BigDecimal`, 164 UUID fields). Pagination is cursor style on home (`nextCursor`, `hasMore`) and `page/totalPages/totalElements` on order history.
- Cost: 2 to 4 engineer-days for the first accurate export + one endpoint; 1 to 3 weeks for launch-critical endpoints across three frontends.

**Rules proposed:** MUST backend DTOs are the single source, frontend types for them are generated; MUST backend commits `openapi/openapi.json` regenerated by a test on embedded Postgres (never prod), CI fails on diff; MUST `oasdiff breaking` in backend CI, enum diffs reviewed both directions; MUST response fields are required and nullability is explicit; MUST each frontend vendors the spec and checks in the generated types, CI regenerates and diffs; DEFAULT money stays `number`, converted once through the owner helper, never float math on the client; DEFAULT exhaustive `never` switch on response enums; DEFAULT pin generator, springdoc and TS; CONSIDER generated clients or zod later.

**First step and pilot:** one backend PR: bump springdoc, add the nullability and `operationId` customizers, spec-dump test, commit the spec. Pilot `GET /api/orders/{id}` (UUID, enum, nullable, `BigDecimal`, epoch-ms `Long`, nested lists) in the App via `getOrder`, then also `GET /api/orders` for the page object. Run each pinned generator against the same fixture before rolling out to Web and Rider.

**Could not verify:** springdoc 3.x on the real ~1000-class backend (only the mini app); oasdiff severity for "response enum value added"; nested `$ref` nullability and polymorphic DTOs.

---

## Q3. Gate production on the exact tested commit

**Agreed by both passes:** a receipt made on a developer's laptop can be forged by that developer, so it cannot be the real authority; build the image once and pull it by digest on EC2 (GHCR); the host never builds again (removes `git pull` picking up a later commit and the 20 GB build-cache failure); record the previous digest for rollback; break-glass is owner-only with a mandatory reason; git notes and signed tags do not help; artifact attestations on private repos need Enterprise Cloud; environment required reviewers are not available on private repos below Enterprise; today `deploy.yml` (push to `main`) does not wait for `ci.yml`; Web's `NEXT_PUBLIC_*` are baked at build time so Web cannot promote one image across environments; schema rollback is unsafe until Flyway exists; the EC2 host needs a read-only registry credential.

**The disagreement (a decision for Samivan, see below):**

| | Claude | Codex |
|---|---|---|
| Authority | Tests run in GitHub Actions on the merged commit; ruleset on `main` requires the check; local gate is advisory (`gate/local` status, not required) | Local gate on the merged SHA writes a receipt + owner-published status; deploy verifies it; hosted tests are a later upgrade; local receipt = "the operator's claim" |
| Cost | about $0.05 to $0.09 a run on a 2-core runner (estimate, unmeasured), plus a paid plan | no hosted minutes, more custom machinery (publisher, verifier, receipt format) |
| D4 compile-only job | drop it once CI runs the tests | keep it as an independent backstop |
| First step | check the GitHub plan; create a `production` environment holding the EC2 secrets | PR replacing `push: main` with `workflow_dispatch` that fails closed without evidence |

**Recommendation (Claude, the main session):** Claude's design for authority and D4, plus two Codex ideas: the deploy workflow starts fail-closed (`workflow_dispatch`), and it re-checks the current `main` SHA before rollout. Reason: hosted tests cost cents and need far less machinery than a receipt publisher plus verifier; a receipt adds assurance only against accidents, which CI also covers. This departs from the README's P1.3 wording (a local Docker gate that leaves a receipt), so it needs Samivan's yes.

**Prerequisite neither pass could check:** the GitHub plan of the repos (they sit under the personal account `PavanFernandes`). On Free, private repos get no rulesets or required checks; on Pro or Team they do. Whether a user-owned repo can block the owner's own bypass is unclear (docs say bypass-list actors need an org), so an org on Team may be cleaner. **Unchecked: do this before any rule is written.**

**Rules proposed (merged):** MUST production deploys run only from a workflow on `main`, after tests passed for that commit's tree, from an image that workflow built; MUST `main` is protected by a ruleset on a plan that enforces it for private repos (PR required, check pinned to the Actions app); MUST the production SSH key lives in a `production` environment limited to `main`; MUST the host pulls `image@sha256:<digest>` and records the previous digest; MUST emergency releases go through an owner-only dispatch with a logged reason, never skipping the build, reviewed monthly; DEFAULT key receipts and images by git tree hash (squash merges change the SHA); DEFAULT the local gate runs the same command as CI and is advisory; CONSIDER migrating Web to pull-by-digest after the backend works.

---

## Q4. Test strategy for money and order-status flows

**Agreed by both passes:** real-PostgreSQL race tests on the existing zonky harness (`EmbeddedPostgresJpaTest`, `ConcurrentRace`, copy the shape of `OrderCaptureRaceTest`); no Testcontainers migration; **no jqwik now** (engine pinned to JUnit Platform 1.14.x while Boot 4.0.3 manages JUnit 6.0.3; revisit after a spike) and use seeded plain-JUnit loops for money invariants; **PIT only as a one-off audit** on `service/tax`, `service/refund/group`, `service/payment/capture`, never a gate; route-security matrix; small golden JSON tests on money fields; frontend tests on formatters and status-to-button tables (pure functions, not screen renders); a small required launch suite in CI before merge, full suite only before `main`.

**Where they differed and how it was settled:**
- **Transition table:** Claude: extract ONE production table per status enum that code and tests read (MUST). Codex: the table is the destination; tests must pin expected outcomes independently, because a test generated from the same table passes when the table is wrong. **Decision: extract the tables as code is touched (P4.1), but write the expected legal/illegal pairs by hand in the test.**
- **Test 1:** Claude: real-DB race on `markCancelledOrDeclinedIfActive` (cancel vs decline vs capture). Codex: same-payment confirmation race + webhook replay extending `EatNowWebhookRaceDbTest`. **Both go first; they are independent.**

**Checked in the code (2026-12-09):** `markCancelledOrDeclinedIfActive` appears in tests only in `OrderServiceScheduleGuardTest` (mocked, 9 hits) and `OrderRepositoryGroupFilterTest` (1 hit, a method list): no real-DB race test exists, confirmed. **Finding F55 ("App POS has zero tests") is overstated:** `Ninjasu_App/__tests__/pos/PosOrderLineRow.test.tsx` exists; re-scope F55. Route-security tests also exist per feature (`AdminRoutesSecurityTest`, `OpsRoutesSecurityTest`, `ScheduleGroupRouteSecurityTest`, `AdminRefundRoutesSecurityTest`, ...), so F50 is a coverage-completeness gap, not zero.

**Ordered first tests (merged):**
1. Real-DB race: cancel vs decline vs capture-paid on one order (exactly one winner, one stock credit, one refund trigger).
2. Same-payment confirmation race + `payment.captured` webhook replay (one outbound capture, no refund of the winning payment).
3. Refund claim/submit race and duplicate or stale callbacks (one gateway call, refunds <= captured).
4. Webhook out-of-order replay through `RazorpayWebhookProcessor` (captured after failed, refund.processed before issued).
5. Order transition matrix, expected pairs written by hand (terminal resurrection, skipped steps).
6. Delivery (`DeliveryStatusWriter.transitionTo` has no from-check today) and refund transition matrix; rider completion vs staff cancel race.
7. Scheduled checkout vs expiry at the last unit or slot.
8. Seeded money invariants: `GstTaxEngine`, `BillTotalsCalculator`, `RoundingPolicy`, `GroupRefundMath`, `LineTaxApportioner`, commission tiers; plus one paise-conversion contract test over the about 6 duplicated `movePointRight(2).longValueExact()` sites (`CaptureValidator`, `GroupKeys`, `EatNowCheckout`, `ScheduleCheckoutResponses`, `ScheduleCheckoutServiceImpl`, `PaymentRefundSubmitter`; `RouteSplitSettlement` and `PurchasingServiceImpl` use `multiply(100)`). One shared `Paise` helper is the cheaper cure.
9. Route-security allow/deny/wrong-owner matrix for money and status routes, with a reflection tripwire that fails on an unclassified `/api/**` route (copy `OrderRepositoryGroupFilterTest`).
10. Golden JSON for money-bearing responses (`OrderResponse`, `CheckoutResponse`, `ScheduleCheckoutResponse`, refund summary) + App/Rider/Web tests of the money formatters (`formatInr`, `formatPaise`, `formatCurrency`) and status-driven buttons.

**Rules proposed:** MUST every contested money or status write has a real-PostgreSQL race test asserting committed state, replay behaviour and external-call count (a Mockito `verify` is not a substitute); MUST webhook and gateway handlers have a duplicate and out-of-order replay test; MUST protected money and status routes have allow and deny tests, money API units are pinned; MUST CI runs the tagged launch suite before merge to `main` and `feature/**`, on disposable databases (never `NinjaDeliveryServiceApplicationTests`); DEFAULT transition expectations are independently written and money math has seeded invariants; DEFAULT related tests for iteration, full suite before `main`; CONSIDER jqwik after a JUnit 6 spike, scoped PIT periodically.

**Risks:** race tests assert the invariant, never which thread won; first red CI run will expose order-dependent tests; embedded-Postgres binary download needs the Maven cache in CI; timings unmeasured (Maven is slow here).

---

## Open decisions for Samivan (P0.7 inputs)

1. **Q3 authority (D4):** GitHub Actions runs the tests and is the gate (recommended), or keep the local Docker gate + receipt as the authority (README P1.3 as written)? And keep or drop the compile-only backstop?
2. **GitHub plan:** which plan are the repos on, and is Pro/Team (or an org) acceptable? Needed for any required check.
3. **Q2 generator:** hey-api types-only pinned (recommended) with `openapi-typescript` frozen as fallback; run the `GET /api/orders/{id}` pilot first?
4. **Q1 start:** accept ArchUnit sub-package slices first, ownership map later; accept dependency-cruiser for all three frontends.
5. **Q4:** accept "hand-written expected transitions, extract the table later" and "jqwik after a spike, PIT one-off".
6. **P0.7 leftovers:** D1 (generate into each repo) leans yes after Q2; D2, D3, F2, F3, F57 still open.

---

## Samivan's answers, 2026-12-09 (later the same day)

**Status of the six open decisions above:** 1 (Q3 authority and D4) answered below and recorded as [ADR-0021](../../01-Architecture/decisions/ADR-0021-delivery-gates-actions-authority-for-main.md); 2 (GitHub plan) answered: **Free plan, one or two people, rare pushes to `main`**, so the design uses no paid features; 3 (Q2 pilot) waits for the MCP endpoint statistics, now in [the MCP plan](../mcp-ai-readable-api/README.md); 4 and 5 and D1 to D3, F2, F3, F57 still open. New order: [build-order.md](./build-order.md). Control status: [engineering-controls](../../01-Architecture/engineering-controls.md).

**Q3 gate: two tiers, once a staging environment exists.** The local gate guards promotion to **staging**; GitHub Actions guards **`main`** (production). Claude's reading, to confirm: until staging exists, `main` is gated by Actions alone (tests plus required check), and the local gate is advisory. This is the hybrid of both research passes; D4 (compile-only backstop) is still to be decided with it.

**Q2 scope: the typed contract is mandatory only for APIs exposed through MCP (AI-readable) read endpoints.** Other endpoints keep hand-written types and migrate when they are next touched. Direction behind it: customer-, restaurant- and user-facing read APIs should be usable by an AI client (Claude or any other) through MCP, for example a customer asking about a restaurant, or an owner asking for details of his own restaurants. Rules that follow:
- The asset is the **OpenAPI spec** (a standard), not the generator. Generator stays types-only, pinned, swappable by regenerating, so a generator going unmaintained costs one config change, not a rewrite.
- The MCP layer is a **thin adapter over existing services** with hand-curated tools and descriptions (a generated tool per endpoint is too fine-grained for an AI; Claude's reasoning, not from a source). Candidate server library: Spring AI MCP server starter (`spring-ai-starter-mcp-server-webmvc`, Streamable HTTP); Boot 4 compatibility NOT verified.
- MCP exposure is a new attack surface and needs its own `/devils-advocate` (and a light `/geld` if it adds tables) BEFORE any build: read-only first, per-user tokens so a customer sees only their own orders and an owner only their own shops, its own audience prefix (existing principle: API by audience prefix), rate limits, no write, money or bulk-PII tools, and returned text (reviews, item names) treated as untrusted input to the AI (prompt injection). MCP authorization is OAuth 2.1 resource-server style (PKCE, protected-resource metadata) per the MCP spec pages; the spec revision numbers seen in search (latest reported 2026-07-28) are from third-party summaries, unconfirmed.

**Q4 cadence (decided by Claude at Samivan's request):**
1. Each test is written once per risk and then kept forever as a regression test (the ten tests are not a one-time audit).
2. While coding: only the related tests for the files touched (`scripts/test-related.mjs`), locally, whenever money or status code is touched.
3. Every PR into `main` or `feature/**`: the tagged **launch suite** (transition matrix, real-DB races, money invariants, route-security, golden JSON, App/Rider jest, Web specs) in CI, as a required check. Local gate runs the same suite before staging promotion. Target 3 to 5 minutes (estimate; measure first, then set the budget).
4. Full backend suite (without `NinjaDeliveryServiceApplicationTests`): before a merge to `main`, nightly later.
5. A new race test is looped about 20 times locally once, when written, to expose flakiness.
6. PIT mutation run: manual, once before launch and after a big change in the money packages. jqwik: only after a JUnit 6 spike.
7. Needs CI jobs that do not exist yet: backend CI compiles only, App and Rider have no CI.

---

## Closed 2026-12-09 (Claude, on Samivan's delegation; Codex second opinion where marked)

Samivan asked Claude to verify an external review (Gemini) of these plans, decide what it could,
use Codex where it could not, and make the plan ready to build.

| Item | Closed as | Recorded in |
|---|---|---|
| Q1 start | ArchUnit `service.*` sub-package slices first, ownership map later; dependency-cruiser in all three frontends | ADR-0022, principle 21 |
| Q2 pilot and scope | go: `GET /api/orders/{id}` on hey-api types-only; test OpenAPI 3.1 nullability in the pilot; scope `x-mcp` first, then `x-money` responses | ADR-0023, principle 22 |
| D1 | generate into each repo | ADR-0023, README decisions |
| Q4 | hand-written expected transitions, table extracted later; jqwik after a spike, PIT one-off; paise helper before invariants | ADR-0024, principle 23 |
| Registry (Codex second opinion) | **GHCR** stays: Render and a replacement host pull from a registry by digest; pull before stop; keep known-good digests. Switch rules to SCP-tar or ECR written down | deploy-pipeline-target, principle 24 |
| MCP launch scope | step 10 defaults to just after launch; before the live test only if the DA finds a small auth model; field projection added as condition 8 | build-order, MCP README, M1 |
| D3, F3, F57 | keep staff screens for launch; F3 moot (fixed); Web CI report first | README decisions |
| D2 | left open, non-blocking until step 11 | README decisions |

External review points not adopted, with reason: caching the extracted embedded Postgres binary
(the Maven cache already holds it); "full suite only on `main`" (already the rule); "45 tools 1:1"
(the plan already hand-curates tools); severing `payment` -> `schedule` now (a refactor, the frozen
baseline covers it); its unmeasured sizes and counts (step 2 measures).
