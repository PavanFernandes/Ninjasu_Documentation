# B1 idempotency family: data model review and system design

Scope: F14 (KOT retries), F15 (key claimed after the write), F24 (restock retry), F28 (Schedule gateway order), F41 (limits owned once). Finding text: `../prelaunch-phase0-judge-report.md`. Branch: `hardening/batch-reuse-correctness-tests` (Backend). Reviewed 2026-12-09, `/geld` default (triage), no Codex yet.

## Data model review

### Summary (read this first)
**Verdict:** APPROVED WITH CHANGES: the design needs no new table and no new column, so there is no SQL for Samivan to run; two environment checks fail exactly as they did before B1 (listed below) and B1 neither adds nor removes them.

**What changes** (plain before → after):
- Two requests that carry the same Idempotency-Key now queue behind each other, so the second one gets the first one's answer instead of an error or a duplicate (add-on create, cart add, restock). Today the check "have I seen this key?" runs before the write and the key is saved after it.
- Staff "fire KOT" refuses a request with no key (today the server invents one, so a retry prints the kitchen ticket twice). A guest's order submission takes a key from the page and replays the same order on a retry (today the server invents a new one every time).
- Restock accepts an Idempotency-Key and replays on a repeat.
- Schedule checkout: a gateway failure on a repeat request no longer cancels a group whose first request already got its Razorpay order.
- The key-length limit (64) and the 2-minute stale-payment grace each have one owner instead of 3 and 2 copies.
- Used keys are deleted after an hour (today nothing ever deletes them).

**Decisions you need to make:**
| # | decision | options | recommended, and why | if you pick the other option |
|---|---|---|---|---|
| 1 | Guest "place order" without a key | (a) required now: a guest tab opened before the deploy gets a 400 "refresh the page" once; (b) tolerate a missing key for one release | (a): the guest page and the backend deploy together and the key is the whole fix; (b) leaves the double-ticket hole open and needs a second change later | (b) keeps old tabs working, adds a "remove the fallback" follow-up |
| 2 | Restock without a key | (a) optional header: a client that sends none still works but is unprotected; (b) required: older App/Web builds that send none fail | (a) until the App and Web restock calls send a key (they are in this batch), then (b) as a later one-line change | (b) now breaks restock on any build that does not send a key |

**What geld decided for you:** same-key serialisation uses a Postgres advisory lock held to the end of the request's transaction (no schema change, 5 lines) rather than an insert-first claim row (needs placeholder rows and a native upsert for two callers); F28 is fixed by a conditional update, not by holding a database transaction across the Razorpay call; the key-length owner moves to a util class so entities do not import a service.

**What must happen before deploy:** (1) no SQL; (2) Web and App send one key per logical submission (staff POS, guest cart, restock) in their batch PRs; (3) deploy Backend and Web together for the guest change; (4) environment checks 2 and 3 (below) stay open until you decide them.

**Unknowns that could change this:** whether the guest QR page has real users today (owner); the shape of `ItemDto` for a JSON round trip on restock replay (checked while building, a test covers it); whether pooled connections in production are transaction-mode (a transaction-scoped advisory lock works in both modes).

**Status:** FINAL (decisions 1 and 2 answered 2026-12-09, both as recommended) · **Verdict:** APPROVED WITH CHANGES · geld default, 2026-12-09
**Target:** PostgreSQL on Neon (version not read; `gen_random_uuid()` and `ON CONFLICT` are already in use) · SQL applied by hand by Samivan, no migration tool, `ddl-auto=update` at runtime · pooled Neon endpoint, Spring Boot 4 / Java 21, a single backend (no multi-node concern beyond Postgres locks).
**Lenses run:** 0, 1, 2, 4, 5, 6, 7, 8 · **skipped:** 3 (no column added to an existing table, nothing copied between stores) · **reference designs:** skipped (not core product data; one well-known problem class, cheap to undo).
**Codex second opinion:** ran blind 2026-12-09 (read-only): agreed 7, Codex-only verified 2, disagreements 3 (section below).
**Open inputs:** decisions 1 and 2; sizing numbers below are assumptions.

### Design changes
Solves overall: a retried request can neither run twice nor fail because it raced its twin.
| # | before | after | problem it solves | why better | cost | alternative, why it lost |
|---|---|---|---|---|---|---|
| 1 | cache check, run, replace stale row, insert key; no lock | `IdempotencyService.lockKey(key, user, endpoint)` takes `pg_advisory_xact_lock(hashtextextended(text, 0))` first; check, run, store follow | INV-1: add-on double create; cart-add loser error | the loser waits, then sees the committed row and replays | one extra round trip per keyed request; same-key requests serialise (intended) | insert-first claim with `ON CONFLICT`: needs a placeholder row and native SQL for two callers |
| 2 | `orGenerated` mints a key for a blank header; guest runner mints a UUID | `required` for staff `fireKot`; guest submit reads the header and replays | INV-2: a retry fires a second KOT | the key is the client's, one per logical submission | clients must hold the key until the outcome is known (Web/App batch) | server-side dedupe by content hash: false matches on a table that really orders twice |
| 3 | restock has no key | optional `Idempotency-Key` through `replayOrRun` | INV-3: retry doubles the quantity | zero schema, same service | replay window is the 5-minute TTL | an append-only restock ledger: right for audit, a table for a quantity bump |
| 4 | gateway-failure catch fails any CREATED group | conditional `markFailed` only while `razorpay_order_id IS NULL` | PAY-1: a failing retry voids a group mid-payment | the stored id decides who owns the group | one new repository method | DB lock around the gateway call: holds a transaction across an external call |
| 5 | 64 in 3 places, 120 s in 2 | one constant each | REUSE-1 | one change point | none | leave: diverges silently |

### Tables
| table | grain (one row = one ...) | purpose | class | owner | phase | state |
|---|---|---|---|---|---|---|
| `idempotency_keys` | one stored response of one keyed request per (key, user, endpoint) | replay a retried request inside the TTL | operational cache | `IdempotencyServiceImpl` | hardening | built, live; **unchanged** |
| `orders.idempotency_key` | one order per key (globally unique) | KOT, counter sale, checkout replay | column | order services | built | **unchanged** (width 64) |
| `order_groups.checkout_idempotency_key` | one Schedule group per (customer, key) | Schedule checkout replay | column | `ScheduleCheckoutWriter` | built | **unchanged** |

### Names
| name | holds | project word (grep) | clashes | verdict |
|---|---|---|---|---|
| `IdempotencyService.lockKey` | takes the same-key lock | project says "replay", "store", "findCached"; no "lock" for keys | none | keep |
| `IdempotencyKeys.required` | header that must be present | `orGenerated` beside it; counter sale already requires its header | none | keep |
| `IdempotencyKeys.MAX_LENGTH` | key width owner | `MAX_KEY_LENGTH` (service), `MAX_IDEMPOTENCY_KEY_LENGTH` (counter sale) | replaces both | keep, delete the two |
| `OrderGroupRepository.markFailedBeforeGatewayOrder` | fail only while no gateway order | `markFailed`, `storeRazorpayOrderId` | none | keep |

### Built vs plan
All elements are code-only changes on the local batch branch; nothing is deployed from this review. `idempotency_keys` exists in production (written by cart add and add-on create). Source: code on the branch, project memory; deploy status is unknown to the review and no migration is involved.

### Entity relationships
No table or relationship changes (reason: no schema change).

### Invariants
| # | invariant | enforced by | evidence |
|---|---|---|---|
| I1 | at most one run of a keyed mutation per (key, user, endpoint) inside the TTL | advisory lock + `uk_idempotency_key_user_endpoint` as the backstop | `IdempotencyKey.java:10`; race test to be added |
| I2 | a KOT key replays only inside its own check | service check on replay (order.checkId and source) | `orders.idempotency_key` is unique across all users, so scope must be checked |
| I3 | a group that holds a gateway order id is never failed by a later attempt | conditional update | `OrderGroupRepository.storeRazorpayOrderId` already guards the store side |

### Scenarios, access patterns, sizing
Scenarios: (1) two taps of Add within a second with one key; (2) a lost response on add-on create, retried; (3) a lost KOT response, retried with the same key; (4) a guest double-tap on Place order; (5) a restock retried after a timeout; (6) Schedule checkout retried while the first call is at Razorpay. Hot path: cart add (every add). Sizing (assumed): a stored cart response is 2 to 6 KB; 10k adds a day is 20 to 60 MB a day and grows without bound today, 10x and 100x are linear in that.

### Findings
#### Must change before the next affected deploy
**INV-1 · risk · MUST (F15)** — the key is claimed after the write.
- Evidence (fact): `IdempotencyServiceImpl.replayOrRun` runs `findCached`, the action, `replaceStaleRow`, then `store`; `replaceStaleRow` deletes whatever row exists for the key (`:113-118`); `CartServiceImpl.addToCart:80-103` stores last. Unique constraint `IdempotencyKey.java:10`.
- Failure: two POST add-on with one key: both miss the cache; the second runs `replaceStaleRow` after the first committed and deletes the winner's fresh row, then inserts its own: two add-ons. Two cart adds with one key: the second applies its change, then its key insert breaks the unique constraint at commit (inference: its transaction rolls back and the caller sees a 500 for a safe retry).
- Change: `lockKey` first in `replayOrRun` and at the top of `addToCart` (both Eat Now and Schedule branches); drop the catch in `store` (it cannot rescue the transaction: after a unique violation Postgres aborts it, so the swallowed error is followed by a failed commit; Codex says the insert runs at `save()` because the id is database-generated, the build test shows which).
- Cost to change now: free (code only).
**INV-2 · risk · MUST (F14)** — KOT retries get fresh keys.
- Evidence (fact): `IdempotencyKeys.orGenerated` mints on a blank header, used by `PosOrderController:117`; `GuestOrderApprovalTxRunner.fireGuestOrder` passes `UUID.randomUUID()`; Web `pos.service.ts:379,470` and App send a fresh key per call; counter sale already requires its header (`CounterSaleController:64`).
- Failure: response lost, screen keeps the draft, second tap: a new key, a second KOT, stock deducted twice.
- Change: `IdempotencyKeys.required` for `fireKot`; guest submit takes `Idempotency-Key`, `fireGuestOrder` replays inside the check lock: order found by key must belong to this check and `OrderSource.GUEST` or answer 409; the replay returns the existing `guest_order_requests` row (found by `firedOrderId`) and writes no second audit row. Clients (Web staff and guest, App `fireKot`) keep one key per logical submission until the outcome is known.
- Cost to change now: free (code only).
**INV-3 · risk · MUST (F24)** — restock has no key.
- Evidence (fact): `StockController` and `StockServiceImpl.patchStock` read no header; `addStock` is additive (`ItemStockLedgerRepository.restock`).
- Failure: timeout, retry: the added quantity doubles.
- Change: optional `Idempotency-Key` header, `replayOrRun` with endpoint `stock-restock:<itemId>`; no header runs as today (decision 2).
- Cost to change now: free.
**PAY-1 · risk · MUST (F28)** — a failing repeat can void a group that already has its gateway order.
- Evidence (fact): `ScheduleCheckoutServiceImpl.checkout` catch calls `groups.markFailed` (`WHERE payment_status='CREATED'`, `OrderGroupRepository:88`) with no check on `razorpay_order_id`. Correction to the finding text: the code does NOT let the second gateway order replace the first (`storeRazorpayOrderId` is `... AND razorpay_order_id IS NULL`, `:92`); the loser's order is an unpaid orphan and the response is built from the stored id.
- Failure: attempt A stores its Razorpay order and the customer starts paying; retry B's `createOrder` throws; B's catch marks the group FAILED and voids the holds, so A's payment lands on a failed group.
- Change: `markFailedBeforeGatewayOrder` (adds `AND razorpay_order_id IS NULL`); in the catch, void only when it returns 1, else rethrow and leave the group alone. Orphan gateway orders are accepted (unpaid, no cost); Razorpay does not deduplicate by receipt.
- Cost to change now: free.
**REUSE-1 · risk · MUST (F41)** — limits defined more than once.
- Evidence (fact): width 64 in `IdempotencyKey.java:20`, `Order.java:101`, `IdempotencyService.MAX_KEY_LENGTH`, `CounterSaleController` (`MAX_IDEMPOTENCY_KEY_LENGTH`), a literal in `ScheduleCheckoutServiceImpl.checkout`; grace 2 minutes as `GroupPaymentServiceImpl.STALE_GRACE_MS` and the literal `120_000L` in `GroupPaymentSettlement:114`.
- Change: `IdempotencyKeys.MAX_LENGTH` is the owner (annotations may reference it, entities do not import a service); one grace constant used by sweep and settle.
- Cost to change now: free.
**INV-2 additions from the Codex pass (verified in code, adopted):**
- A client key is global in `orders.idempotency_key`, and the existing guard (`StaffOrderIdempotency.requireSameKot`) checks shop, check, type and source but not the guest session. Guest orders therefore store `sha256(guestSessionId + ":" + clientKey)` (64 hex characters, fits the column) as their key, so one guest can never replay or suppress another's order; the replay also compares the request payload with the stored `guest_order_requests.payload` and answers 409 on a mismatch.
- Staff `fireKot` tests `OPEN` before the second key lookup, so a check closed between the first call and the retry masks a valid replay. Under the check lock, look up the key first, then test `OPEN`.
**ORD-1 · risk · MUST (Codex-only, verified)** — Schedule member order keys collide across customers.
- Evidence (fact): `GroupKeys.memberKey(groupKey, shopId) = sha256(clientKey + ":" + shopId)` (`GroupKeys.java`), stored in the globally unique `orders.idempotency_key` (`ScheduleCheckoutWriter.saveMembers`); the group key itself is scoped per customer.
- Failure: two customers who send the same checkout key for the same shop: the second member insert hits the unique index and that checkout fails with a 500.
- Change: derive the member key from the persisted group id: `memberKey(groupId, shopId)`. Nothing about Schedule is deployed, so no stored key changes meaning. Cost to change now: free.
#### Fine now, revisit at <trigger>
**COST-1 · risk · MUST before launch** — `idempotency_keys` is never cleaned: `IdempotencyKeyRepository.deleteByCreatedOnLessThan` has no caller (grep), and the SQL file only has the delete as a comment. Change: a daily scheduled delete of rows older than an hour (same pattern as the existing cleanup schedulers); lock-free, tiny.
**PAY-2 · revisit at the pilot** — a failure can still win before a successful sibling stores its id, or after an ambiguous gateway timeout where Razorpay did create the order; the store then loses to the terminal state and the remote order has no usable local checkout (Codex confirmed; whether the live Razorpay account rejects a repeated receipt is unsure, and the receipt is `group_code`). The durable fix is a gateway-attempt claim with takeover and reconciliation (a `gateway_attempt_started_at` column, one SQL step for Samivan). Deferred: the window needs two overlapping retries plus a gateway failure; trigger: any `Schedule payment could not be started` pair for one group in the pilot logs.
**ENV-1 · fail (check 2), pre-existing** — `application.properties:32` `spring.jpa.hibernate.ddl-auto=update`: the app alters tables at startup, outside review. Not B1: it adds no table or column.
**ENV-2 · fail (check 3), pre-existing** — `application.properties:6` the datasource URL falls back to a Neon host when `DB_URL` is unset (project memory: one Neon database is production; local dev and tests resolve to it). Not B1.
Lens 0, other checks: 1 fail by rule (no migration tool, SQL run by hand; a recorded project decision), 4 unknown (role split not read), 5 to 7 unknown (not read), 8 not applicable (no SQL in B1).
#### Keep
Cart row lock + `ScheduleCartWriter` replay under it (already correct); `storeRazorpayOrderId` conditional update; counter sale's required header and `StaffOrderIdempotency.requireSameKot`; request-hash conflict (same key, different body = 409).

### Codex second opinion (blind, read-only, 2026-12-09)
**Agreed:** the F15 race (add-on `replaceStaleRow` can delete the winner's committed row; Eat Now loser increments after the lock and then fails at the key insert); the advisory lock is a correct schema-free fix with key-then-cart ordering and no deadlock edge; F14 is real and rejecting a blank staff key breaks no caller in Web or App (both send a key); F28 as written is refuted (the loser's gateway order is an untracked orphan) while the failure path is real; F41 definitions found (5 key-width sites, 2 grace sites, one owner each); `idempotency_keys` is never cleaned; `ItemDto` should survive a Jackson round trip.
**Codex-only, verified and adopted:** guest key scoping and payload check, staff replay before the `OPEN` gate (both under INV-2); member order keys collide across customers (ORD-1). Not adopted: the Schedule replay callback stays a plain read under the cart lock (taking the key lock there would create cart-then-key ordering).
**Disagreements, decided on evidence:**
| # | Codex | geld | decision and why |
|---|---|---|---|
| 1 | insert-first claim (`INSERT .. ON CONFLICT`) is better long term | advisory lock | advisory lock now: two callers, no placeholder row, no hash-collision harm beyond waiting; revisit if keyed callers exceed about five |
| 2 | restock key lives on an append-only restock record (full retry horizon) | `idempotency_keys` with the 5-minute TTL | keep `idempotency_keys`: a restock retry is a network retry within seconds, a new table is a SQL step for a pre-launch quantity bump; revisit when an inventory audit trail is built (the endpoint is not audited today) |
| 3 | one durable gateway-create attempt with takeover, unique receipt, reconciliation | conditional `markFailed` only | conditional update now (closes the destructive case in a retry-after-store); the durable claim is PAY-2, deferred with a trigger because it needs a column |

### Devil's advocate trace
No devil's-advocate output exists for B1; none traced.

### Future phases
Later hardening batches (B3 money) reuse `replayOrRun`; no change forced on this design.

### Rollout
| change | expand/migrate/contract | N-1 compatible | rollback | precondition |
|---|---|---|---|---|
| lockKey, F41, PAY-1, COST-1 | code only | yes | revert the commit | none |
| staff fireKot requires a key | contract | yes: Web and App already send a key | revert | none |
| guest header | contract | no for an open guest tab (400 once) | revert | deploy Backend and Web together (decision 1) |
| restock header | expand | yes (optional) | revert | decision 2 |

## System design

### Components
```mermaid
flowchart LR
  Web[Web staff and guest] --> API[Spring Boot API]
  App[Customer and staff App] --> API
  API -->|advisory lock + idempotency_keys| PG[(Neon Postgres, system of record)]
  API -->|createOrder, no transaction open| RZP[Razorpay]
```

### Main flows
```mermaid
sequenceDiagram
  participant C as Client (key K)
  participant S as Service (one transaction)
  participant D as Postgres
  C->>S: request with K
  S->>D: pg_advisory_xact_lock(K, user, endpoint)
  S->>D: find stored row for K
  alt row fresh
    D-->>S: stored response
    S-->>C: replay
  else none or expired
    S->>D: run mutation, replace expired row, insert row
    S-->>C: result (commit releases the lock)
  end
```
A second request with K blocks at the lock until the first commits, then takes the replay branch.

### Decisions
1. Same-key serialisation: advisory lock (chosen) vs insert-first claim row. Negative: same-key requests serialise (intended); a lock hash collision only adds waiting. Revisit if keyed callers exceed about five or the pooler stops being compatible.
2. Restock replay storage: `idempotency_keys` (chosen) vs a restock ledger. Revisit when an inventory audit trail is needed.
3. Gateway order: persist-then-return already holds; fix the failure path, not the create step.

### Isolation, tenancy, API
Idempotency scope is (key, user, endpoint) for the table, and the order and group keys are scoped by owner checks on replay (I2). API contract: `Idempotency-Key`, at most 64 characters; 409 for the same key with a different body; required on fire KOT, counter sale and Schedule checkout, optional on cart add, add-on create and restock.

### Locked decisions (handoff to /gcp and /judge)
| id | decision | enforced where | code paths that must honour it |
|---|---|---|---|
| B1-1 | same-key requests serialise on `lockKey` before the cache check | service | `replayOrRun`, `CartServiceImpl.addToCart`, restock |
| B1-2 | `fireKot` requires the header; guest submit carries a client key and replays inside the check lock with an ownership check | controller + service | `PosOrderController`, guest controller, `GuestOrderApprovalTxRunner` |
| B1-3 | a group with a gateway order id is not failed by a later attempt | conditional SQL | `ScheduleCheckoutServiceImpl` catch |
| B1-4 | one owner each for key length and stale grace | constants | entities, controllers, services named in REUSE-1 |
| B1-6 | guest order keys are scoped by guest session and replay checks the payload; staff replay is looked up before the `OPEN` gate | service | `GuestOrderApprovalTxRunner`, `TableCheckServiceImpl.fireKot` |
| B1-7 | Schedule member order keys derive from the group id and shop | `GroupKeys.memberKey` | `ScheduleCheckoutWriter.saveMembers`, its tests |
| B1-5 | used keys are deleted after an hour | scheduler | `IdempotencyKeyRepository.deleteByCreatedOnLessThan` caller |

### Approval record
| finding or decision | option chosen | by | date |
|---|---|---|---|
| 1 guest key | require now | Samivan | 2026-12-09 |
| 2 restock key | optional for now | Samivan | 2026-12-09 |

## PAY-2 — durable claim for the Schedule gateway order (geld default, 2026-12-08)

**Status: REJECTED as a column. Recommendation: build nothing; revisit only if Razorpay order clutter becomes a cost or a support problem. Samivan asked for the SQL; the sketch is at the end, labelled DO NOT RUN. No entity or SQL file was written.** Lenses run: 0 environment, 1 scenarios, 3 model, 5 invariants, 9 migration (triage); devil's advocate not run. **Codex read-only review 2026-12-08 (claims re-checked against `ScheduleCheckoutServiceImpl.java:45-97`): DO NOT BUILD, PAY-2 dropped.** Correction to the text below: two concurrent same-key checkouts can both create a gateway order, because `prepare` releases the cart lock before `createOrder`. The first stored id wins and the second is an unpaid orphan. If the second create fails before the first stores its id, F28 marks the group FAILED and the first caller gets "Schedule checkout expired": no money moves, but a live checkout can be killed and the customer starts again. Rare (needs a gateway failure inside the race); recorded, not scheduled. A per-group lock across the HTTP call is rejected (it holds a DB connection during an external call).

### What the claim would remove, from the code
- `ScheduleCheckoutServiceImpl.checkout` calls `gateway.createOrder` only while `razorpay_order_id` is null, outside a transaction, then stores the id with a conditional update (`storeRazorpayOrderId … WHERE razorpay_order_id IS NULL AND payment_status='CREATED'`). Two concurrent retries, or a crash between create and store, can create **two Razorpay orders for one group**.
- **The extra order is unpaid and unreachable.** The client only receives `ScheduleCheckoutResponses.build`, which reads the **stored** id (`ScheduleCheckoutResponses.java:29`). Every payment path keys on the stored id: `GroupPaymentServiceImpl.owns` and the webhook lookup use `groups.findByRazorpayOrderId` (`:35`, `:64`), verify uses `group.getRazorpayOrderId()` (`:41`), the capture expectation uses it (`GroupCaptureSubject.java:24`), reconciliation fetches payments for it (`:151`). A payment cannot land on an order the customer never saw, and a webhook for an unknown Razorpay order is not owned by any group.
- So the failure is **an orphan Razorpay order (no money, no state)**, not a double charge and not a lost payment. The 2026-12-09 conditional-update fix (F28) already closed the destructive case (`markFailedBeforeGatewayOrder` never fails a group that holds a gateway order).

### Findings
- **PAY-2a · keep-as-is · DEFAULT** — no column. Cost of the claim: a column, a claim/takeover rule with a timeout, a loser that must wait or fail while the claimant is in flight, and a crashed claimant that blocks the customer until takeover. That adds a new way for checkout to stall, in order to avoid an unpaid orphan. A stalled checkout costs a sale; an orphan costs nothing.
- **PAY-2b · alternative, not recommended now · CONSIDER** — look the order up by receipt before creating (no column): the SDK has `OrderClient.fetchAll(JSONObject)`; Razorpay documents a `receipt` filter on listing orders (documented behaviour, **not verified by me against the live API; confirm in the Razorpay docs before building**). It would remove the crash-then-retry orphan, not the concurrent one, and adds one gateway call (latency) to every first checkout. Worth it only if orphans must be zero.
- **ENV-1 · fail, pre-existing** — `spring.jpa.hibernate.ddl-auto=update` means an entity with a new column alters whichever database the app connects to when it starts, so "Samivan runs the SQL" is not the only way the column would arrive. Another reason not to add one for a cosmetic benefit.
- **Cost to change now:** cheap (Schedule not deployed). The decision can be reversed later without a migration problem.

### If Samivan still wants the column (sketch — DO NOT RUN, nothing is built on it)
```sql
-- DO NOT RUN — sketch for review. NULL = no attempt holds the right to call Razorpay; otherwise the epoch ms of the attempt that does.
ALTER TABLE public.order_groups ADD COLUMN IF NOT EXISTS gateway_create_claimed_at BIGINT;
-- claim (application, one conditional update; 1 row = this attempt may call Razorpay):
-- UPDATE public.order_groups SET gateway_create_claimed_at = :nowMs, updated_at = :nowMs
--  WHERE id = :id AND razorpay_order_id IS NULL AND payment_status = 'CREATED'
--    AND (gateway_create_claimed_at IS NULL OR gateway_create_claimed_at < :nowMs - 60000);
```
Loser rule if built: poll the group row for up to ~10 s for the stored id, then fail with a retryable error. Rollback: `ALTER TABLE public.order_groups DROP COLUMN gateway_create_claimed_at;` (no data depends on it).

**Decision recorded:** PAY-2 stays deferred, no column; Samivan's "okay, share the SQL" is answered with the sketch above and this evidence. If he overrides, the build is a one-column change plus the claim query and a DB race test.
