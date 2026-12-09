# Hardening batch plan (2026-12-08)

## FINAL STATE (2026-12-08, end of the build; supersedes the sections below, which are the history)

Everything in the batch is built, committed locally and **not pushed**. Commits ahead of `origin/feature/hardening`: Backend 31, Web 6, App 19, Rider 4 (Docs branch 19 ahead of main).

Built since the earlier sections: B1 Backend and Web/App client keys; B2 (F16, F22, F26, F29); **B3 money** (F40 one signature verifier, key builder, gate and classifier; F23 credit only what the sale decremented; F25 every extra captured payment is offered to the extra-capture refund; F27 provider lookup pages through all refunds, the legacy sweep never posts a second refund; design in `b3-money-da.md`); **R2** (`PosVoidRaceDbTest`, proven by mutation: 16/20 red with the lock removed); **F2** (`src/main/resources/.env` untracked and ignored; the key still has to be rotated by Samivan, history rewrite is his call); **F38** (`AddonRules` pure core, per-caller error type and wording; only the order of a double violation changed, foreign add-on now wins over unavailable in Eat Now and Schedule); **A12** (order contract moved to `src/shared/types/order.ts`; route layer injects the payment capability, the cancel call and the pending-order lookup; `__tests__/shared/ordersPaymentsBoundary.test.ts` pins both directions). Codex confirmed A12 and the fix shape.

Decisions: A5 accepted; A7 covered by F26 + A6; A8 refuted and pinned; A9 deferred (needs a device or stress run); A10 by design; F46 menu-types merge accepted as left; **PAY-2 deferred, no column** (see the PAY-2 section in `b1-idempotency-geld.md`; the SQL sketch there is DO NOT RUN); F39 read-helper remainder, F49, F35, F12 deferred; tests F50 to F57 not in the batch.

Known remaining edge: the `cart` feature still imports the `orders` feature (`CartScreen` -> `usePlaceOrder`, `orders.service`). Not part of A12; the same route-level wiring removes it when wanted.

Residual risks to keep in view: F25's sweep only visits PENDING_PAYMENT orders, so a crash after the confirm, or a later capture with a missed webhook, can still strand an extra capture.

Rollout: guest-order change deploys Backend + Web together; the new Rider build (F10 + F3) must be on phones before the Backend carrying #133/#134 deploys.

Rule (Samivan, 2026-12-08): everything remaining is built as one batch on `hardening/batch-reuse-correctness-tests` in each repo and closed in a single PR per repo into `feature/hardening`. One commit per finding or shared fix, each with a test that fails before and passes after. Evidence rows: `tracker.md`; finding text: `../prelaunch-phase0-judge-report.md`.

## PENDING AFTER THE MERGE (Samivan, 2026-12-08; none of this is in the batch)

| Item | What | Order and trigger |
|---|---|---|
| F50-F57 tests | Pre-existing coverage gaps (route security F50, role gates F51, address SSRF F52, cancel CAS F53, Schedule SQL on Postgres F54, App POS F55, Eat Now cart write F56, Web CI gate F57) | Separate PRs after the merge: F57 first, then F50 + F51, F53, F54, F56, F55, F52 |
| `cart` -> `orders` import | `CartScreen` imports `usePlaceOrder` and `orders.service` | Post-merge PR with the A12 route-level wiring; pin it as a named exception in `ordersPaymentsBoundary.test.ts` meanwhile |
| F25 residual | The extra-capture sweep only visits PENDING_PAYMENT orders; a crash after the confirm or a late capture with a missed webhook can strand an extra capture | Detect-only daily report first (captured payments with no capture row, last 48 h); auto-refund needs `/devils-advocate` |
| A9 | `useCartMutations.ts` rapid-tap cases: trailing add dropped, rollback clears the whole overlay, same-key replay overwrites a newer cart | Device test round: a failing test per case first, fix only what reproduces |

Also pending after the merge, from the 2026-12-08 Codex review (`reviews/2026-12-08-batch-backend-web-app-review.md`, section B): **F25 second captures** (when a cancel wins the confirm race and the order has no stored payment id, only the first capture is handled; with the detect-only report), **F27 gateway idempotency** (check whether the Razorpay refund API accepts an idempotency key, which alone closes a re-POST after an empty receipt lookup), **A1 token race** (a late rejection for the old token can delete a new token from disk; make `clearAuthData` conditional on the disk token).

**F35 APPROVED by Samivan 2026-12-08: build it after the merge** (effort S: POS nested and takeaway routes require the parent check id and the expected order type, 404 on mismatch). Other deferred findings, Claude's recommendation (awaiting Samivan):  **F12** do before signup opens beyond the pilot shops (its own trigger), re-scope first because `CartLimits` may already cover the cart caps; **F39 read-helper remainder** and **F49** stay deferred with their triggers (display drift only; a 14-controller churn with no behaviour change).

**Judge quick follow-ups (2026-12-09, reports in `reviews/judge-quick-2026-12-08/`):** the pre-PR fixes are done (Backend b31ba5f d54e069 31c68ff, Web 39a65b4 cb90047 80ca23d, App af6cc7a 5db9d47, Rider cd613be). Left for after the merge, each a separate small change: Backend F2 `TableCheckLocks` on the 7 inline lock sites, F4 `CartSessionStatus.LIVE`, F5 `CartLimits` readers (= F39 remainder), F6 `lockedSession` copy, F7 add-on refusal wording, F8 `Sha256.hex`, F9 advisory-lock method, F10 DTO width constants, F11 `service/cart` and `service/pos` packages, F12 long functions, F13 `GuestOrderReplay`, F14 entity-to-util import, F15 ArchUnit plus CPD; Web F6 `useGuestSession` hook (4 token-clear sites), F7 `pos.service.ts` split, F8 grown functions, F9 dead shims, F10 `pos/` sub-folders, F11 size lint, F12 `OrderHistoryTable` format; App F2 single cart-reset owner, F5 shared import-scanner test, F6 `acceptsSnapshot`, F7 `runCartWrite` for `useCartMutations`, F8 `recoverAfterTimeout` for `usePlaceOrder` (do it with the A9 device round), F9, F10 `orders/schedule/`, F11 eslint feature zones; Rider F1 `fetchFn` extraction then `/fuse rn-api-client` (Samivan to say yes or no), F2 `useRefreshAfterTimeout` hook, F3, F4 lint, F5 `createDeadline`, F7 long lines. For the full-tier correctness lens: Rider 401 guard against an unhydrated store, `clearUserData` before `clearAuthData`, `refreshAfterTimeout` missing from the batch hand-over. Read-only check for Samivan: `SELECT stock_mode, count(*) FROM items GROUP BY 1;` (the enum now has no null guard).

Git-history rewrite of the removed `.env`: Samivan owns it; do not remind.

## State at the end of 2026-12-08 (all committed, nothing pushed)

| Repo | Commits ahead of `feature/hardening` | Done on the batch branch |
|---|---|---|
| Backend | 15 | FU3 (KDS tiebreak); F11 part 2 (`assignDelivery` uniform 404; the old Schedule "member refusal before ownership" pin was reversed on purpose, see the commit). **2026-12-09 session:** B4 done (F31 ping range, F30 `@Size` + `IdempotencyKeys.orGenerated`); B5 F37 (`StockMode` enum on `Item`/`ItemStockLedger`, `isTracked()`), F42 (`closeCheck`), F39 (`CartLimits` owns default cap, min and bounds check; `CartLineWriter` is the one add-a-line step); B2 F29 (late cancel through `DeliveryStatusWriter` under `findLiveByOrderIdForUpdate`, rider now gets the revoke push). Each refactor has a pin-test commit before it. Related tests green per commit; the full Backend suite has NOT run yet. |
| Web | 4 | F36, F45, F33 (+ wiring commit `d3fb7e1`) |
| App | 9 | F17, F32, F34, F19, F21, F43 + F20; review rework: atomic `clearUserData(expectedToken)` with store test, COD recovery only for an order placed after the request |
| Rider | 4 | F43 + F18 + F20, F48; review rework; `jest-expo` added with 14 tests |

Reviews: `reviews/2026-12-08-batch-app-rider-review.md` (App and Rider, Codex + Claude). Web and Backend commits have only had Claude's own checks (tsc, eslint, the pure `.ts` specs, related mvn tests), not a Codex review.

## Still to build

### Backend (nothing of this is started)

| Group | Findings | Design gate before code |
|---|---|---|
| B1 idempotency | F14 (reject a blank key, replay the first result), F15 (take the key atomically before the mutation, replay the winner), F24 (restock key), F28 (persist the gateway order id before returning), F41 (one limits class; also closes F30) | `/geld` first: F15, F24, F28 may change the `idempotency_keys` table or add a column |
| B2 locks and races | F16 (locked session lookup in the Eat Now add), F22 (read the check under the lock), F26 (claim the cart with a conditional update), F29 (route the cancel through `DeliveryStatusWriter`) | none for F16, F22, F29; F26 check whether it needs a status column |
| B3 money | F25 (flag or refund every extra captured payment), F27 (ask the provider before resending a refund), F23 (credit only what the sale decremented), F40 (one signature verifier, key builder, gate, classifier) | `/devils-advocate` on F27 and F25 (refund paths: do not lock a plan while cancel/refund/rider paths are open); `/geld` on F23 if it needs a column |
| B4 inputs | F30 (`@Size` to the mapped widths, field-level 400), F31 (range helper before both writes) | none |
| B5 reuse | F37 (use the `StockMode` enum at 27 sites), F38 (one add-on validator, 3 copies), F39 (`CartLimits` owner and one line-add step), F42 (one `closeCheck`) | each starts with a test that pins today's behaviour of the copies |
| B6 leftovers | R2 (2-thread real-Postgres test for F13), F2 (needs Samivan: how prod EC2 gets env) | F2 is a decision |

Order: B4 and B5 first (mechanical, safe), then B2, then B1 after `/geld`, then B3 after `/devils-advocate`.

**Update (2026-12-09, later session):** B2 is DONE: F16 (`EatNowCartAdder` locks the cart first; `CartSessionService.findActiveOrLockedForUpdate` + `createSessionCommitted`), F26 (`CartSessionRepository.claimForCheckout`, claimed before the lines are read in `OrderAssembler.assemble`), F22 (`TableCheckLocks.lockFresh` refreshes the check after the lock; call-staff now refuses a closed check). Each has a real-PostgreSQL or unit test that failed before (F16: 40/40 runs) and passes after. Backend is 18 commits ahead of `origin/feature/hardening`. B1 `/geld` is FINAL, see `b1-idempotency-geld.md` (no SQL; decisions: guest key required now, restock key optional for now); Codex blind second opinion requested before B1 is built.

**Open after the 2026-12-09 session (Backend):**
- **F38 needs Samivan's decision, not built.** The three add-on validators differ on purpose: POS answers a uniform 404 "Addon not found" for a missing or foreign add-on (no existence oracle) and checks link before availability; Eat Now and Schedule answer 400 with different messages, check availability first, and Schedule also has its own unavailable-add-on set. One shared rule means choosing: (A) a pure shared core with a small per-caller failure policy, responses unchanged; or (B) all three converge on POS's uniform 404 (closes the oracle, changes Eat Now and Schedule responses). Recommendation: A first, B as a separate decision.
- **F39 remainder:** `CartResponseAssembler` and `ScheduleCartViewBuilder` read-helper copies are not merged yet.
**Update (2026-12-08, B1 Backend DONE):** F15 (`IdempotencyService.lockKey` advisory lock), F14 (staff `fireKot` locks the check, replays before the OPEN gate; guest `POST /api/guest/orders` now REQUIRES an `Idempotency-Key`, scoped per guest session with a payload check), F24 (optional `Idempotency-Key` on stock PATCH, `replayOrRun`), F28 + ORD-1 (`markFailedBeforeGatewayOrder`; member order key from the group id), F41 (`util/IdempotencyKeys` owns the 64 width, one grace constant), COST-1 (`IdempotencyKeyCleanupJob`). Backend is 21 commits ahead of `origin/feature/hardening`; no SQL. **Left for B1 on the clients:** Web guest CartSheet/guest.service must send one key per logical submission (deploy Backend + Web together), Web staff `pos.service.ts` (~379, ~470), App `fireKot`, optional restock key.

- **B2 left:** F16 (serialise Eat Now adds under the locked session lookup), F22 (read the check under the lock in the guest mutation), F26 (claim the cart with a conditional update).
- **Then:** B1 after `/geld` (Samivan asked to be told when ready: ready once B2 is done), B3 after `/devils-advocate`, B6 R2 and F2.
- Heads-up: `ScheduleCancelServiceImpl` now takes a `DeliveryStatusWriter` (3 tests construct it), and `Item.stockMode` is an enum (the native SQL in `ItemStockLedgerRepository.closeAllOpenDailyPeriodsBeforeDate` still has the literal `'DAILY'`).

### Web

F14 web part (guest `CartSheet` and `guest.service` key per logical submission, kept until the outcome is known), F46 (shared menu types, draft-cart helpers and kitchen line block into `src/shared`).

### App

F14 `fireKot` key (`pos.service.ts`, `utils/idempotency.ts`), F44 (Eat Now uses the shared Razorpay options builder), F47 (one Schedule groups hook, one POS order-line row), and the REPORTED items A5 to A12 in the review file (confirm each against the code first).

### Rider

Nothing open except R7 (copy drift, nit) and R2/R4/R5 decisions recorded in the review file.

### Not in the batch unless Samivan says so

Tests F50 to F57 (asked, unanswered), F49 and F35 (deferred), F12 (deferred).

## Who builds

Claude implements and verifies. Codex is used read-only for review, one small brief per repo (it stalls on big two-repo briefs and cannot run `mvn`, so every Backend claim is re-run by Claude). Antigravity built the first part of the batch and may continue per repo; check `git status` in each repo before editing, since two writers on one branch is the real risk.

## Gates before the PR into `feature/hardening`

1. Related tests per commit; full Backend suite once before the PR (`./mvnw -B test -Dtest='!NinjaDeliveryServiceApplicationTests'`).
2. `/judge quick` scripts on each repo's whole batch diff, then `/gcp judge full` (diff will be large).
3. Codex review of the Backend and Web commits (same method as the App and Rider review).
4. Rollout notes: the Rider build (F10 and F3) must be on phones before the backend that carries #133 and #134; after F3 `/riders/signup` is no longer public (it and `/riders/enroll` take the caller's verified session), so old Rider builds cannot sign up.
