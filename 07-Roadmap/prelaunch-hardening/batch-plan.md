# Hardening batch plan (2026-12-08)

Rule (Samivan, 2026-12-08): everything remaining is built as one batch on `hardening/batch-reuse-correctness-tests` in each repo and closed in a single PR per repo into `feature/hardening`. One commit per finding or shared fix, each with a test that fails before and passes after. Evidence rows: `tracker.md`; finding text: `../prelaunch-phase0-judge-report.md`.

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

**Open after the 2026-12-09 session (Backend):**
- **F38 needs Samivan's decision, not built.** The three add-on validators differ on purpose: POS answers a uniform 404 "Addon not found" for a missing or foreign add-on (no existence oracle) and checks link before availability; Eat Now and Schedule answer 400 with different messages, check availability first, and Schedule also has its own unavailable-add-on set. One shared rule means choosing: (A) a pure shared core with a small per-caller failure policy, responses unchanged; or (B) all three converge on POS's uniform 404 (closes the oracle, changes Eat Now and Schedule responses). Recommendation: A first, B as a separate decision.
- **F39 remainder:** `CartResponseAssembler` and `ScheduleCartViewBuilder` read-helper copies are not merged yet.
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
