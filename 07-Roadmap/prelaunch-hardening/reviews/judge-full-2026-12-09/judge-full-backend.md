JUDGE full - Ninjasu_Backend hardening/batch-reuse-correctness-tests vs origin/feature/hardening - 2026-12-09
EVIDENCE: base 5303e2f9cf0f9a15c97cba95cb78adf04dc48b61 head 31c68ff | scope base PARTIAL SCOPE | rulebook 2026-11-17 | selftest pass | lenses run: reuse, structure, conventions, correctness, sql, security, tests, performance | forced: none | models: all claude | author: this session? no
Scope hint: CHANGED 132 source files in 13 module(s); largest: src/test/.../service (52 of 359 files), src/main/.../service (45 of 408), dto (9), repository (7), controller (6), entity (5). No FEATURE REVIEW or CROSS-MODULE line was acted on: the default scope is the diff.
GRADE: C        lowest lens: reuse C (structure C, correctness C and tests C tie)
Lens grades: reuse C | structure C | conventions A- | correctness C | sql B- | security B+ | tests C | performance B     Skipped: ui (no signal)     Not run: none
(Grades use the totals including Lows under "Low not triaged"; 6 Low = 1 Medium, 6 Medium = 1 High. reuse: 1 High + 6 Medium = 2 High. structure: 1 High + 6 Medium = 2 High. tests: 12 Medium + 9 Low = 13 Medium = 2 High. PARTIAL SCOPE: diff against origin/feature/hardening, not the pre-push grade for the whole branch.)
Full Backend suite run in this session (2026-12-09, `target/full-suite-2026-12-09.log`, NinjasuDeliveryServiceApplicationTests excluded): 3785 tests, 2 failures, 0 errors, EXIT=1 (see F27, F28). Compile and test-compile passed as part of that run; the repo has no lint or static-analysis plugin (F7).

LENS structure (1 High, 6 Medium, 2 Low)
F1 [High] [structure] two files already over the fail limit grew in this diff
  Issue: DeliveryServiceImpl 856 -> 858 lines and PosOrderServiceImpl 539 -> 540 (limit 400); `DeliveryServiceImpl.acceptDelivery` is 104 lines (limit 100) and `PosOrderServiceImpl.prepareLines` 140 lines; growth is 1 to 2 lines, so a caller may treat this as "noticed, barely touched".
  Where: src/main/java/com/example/ninja/service/impl/DeliveryServiceImpl.java:1; src/main/java/com/example/ninja/service/impl/PosOrderServiceImpl.java:1
  Rule: CORE-STRUCT-01 [DEFAULT]; CORE-STRUCT-02 [DEFAULT]
  Why: these are the money and dispatch files; every slice adds to them. The diff moved a shell call up, added `requireValidCoordinates`, and changed `lockLiveOrder(orderId, shopId)`.
  Path: rider accepts a delivery -> `acceptDelivery` (104 lines inside an 858-line class) -> any dispatch change lands in the same class; POS KOT -> `fireOrder` -> `prepareLines` (140 lines) -> every POS rule lands in one method.
  Evidence: `wc -l` DeliveryServiceImpl.java base 856 -> 858 and PosOrderServiceImpl.java base 539 -> 540 (re-run 2026-12-09); function lengths from the structure lens's brace-counting script (acceptDelivery 104 before and after).
  Fix: split DeliveryServiceImpl into shop-side create/assign and rider-side accept/status/reassign on top of the existing DeliveryStatusWriter and DeliveryCreation; move `prepareLines` and the add-on validation into a `PosLinePreparer`.
  Trade-off: SCHEDULE | effort L (inferred) | delay compounds | needs your decision: yes
F2 [Medium] [structure] eight new `@Autowired` field sites (severity held at Medium: no failure path can be traced)
  Issue: CartResponseAssembler:77, ScheduleCartViewBuilder:101 and ScheduleCartWriter:104 use `@RequiredArgsConstructor` and now mix constructor and field injection; CartServiceImpl:56, StockLedgerServiceImpl:23, GuestOrderServiceImpl:60, GuestOrderApprovalTxRunner:41 and StockServiceImpl follow the local field style. The structure lens rated it High (arguable); rubric rule 6 caps a claim with no traced path at Medium, and five of eight follow the local style (about 97 such sites in the repo).
  Where: the eight files named above
  Rule: SB-DI-01 [DEFAULT]
  Why: the dependency is hidden from the constructor, and the CartLimits mocks in the unit tests need field setup.
  Evidence: `git diff -U0 5303e2f9 -- src/main | grep '^+' | grep -c @Autowired` = 8 (re-run 2026-12-09).
  Fix: add `private final CartLimits cartLimits;` to the three constructor-injected classes; for the five field-injected files do the same or keep them and say so in the project overrides list.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: when any of these classes is next changed
F3 [Medium] [structure] files and a function over the warn limit grew
  Issue: GuestOrderServiceImpl 225 -> 262 (+37, newly over 250, 11 `@Autowired` fields plus replay logic); ScheduleCancelServiceImpl 353 -> 356; `OrderAssembler.assemble` 82 -> 85 lines (limit 60).
  Where: src/main/java/com/example/ninja/service/impl/GuestOrderServiceImpl.java; ScheduleCancelServiceImpl.java; OrderAssembler.java:103
  Rule: CORE-STRUCT-01 [DEFAULT]; CORE-STRUCT-02 [DEFAULT]
  Why: the guest order class now carries the replay payload and comparison logic beside the submit path.
  Evidence: `wc -l` GuestOrderServiceImpl.java base 225 -> 262 (re-run 2026-12-09); the other two from the lens.
  Fix: move `payloadOf` and `replayOf` (about 35 lines) into a `GuestOrderReplay` helper beside `StaffOrderIdempotency`; extract the claim-cart and stock-claim steps in `assemble`.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: when GuestOrderServiceImpl is next changed
F4 [Medium] [structure] test files over 400 lines grew
  Issue: DeliveryServiceImplCashTest 400 -> 428 (newly over warn), ScheduleTicketIssueRealDbTest 975 -> 977 (23 lines under the 1000 fail limit), ScheduleCancelServiceImplTest 500 -> 505, ScheduleSlotActionDbTest 499 -> 500.
  Where: src/test/java/com/example/ninja/service/ (the four files)
  Rule: CORE-STRUCT-01 [DEFAULT]
  Why: ScheduleTicketIssueRealDbTest is the one that fails in the full suite (F28) and is 23 lines from the limit.
  Evidence: `wc -l` before and after per the structure lens (2026-12-09).
  Fix: split by scenario group (cash, refund, cancel) into sibling classes with a shared fixture, before ScheduleTicketIssueRealDbTest reaches 1000.
  Trade-off: DEFER | effort M (inferred) | delay compounds | needs your decision: no | trigger: before ScheduleTicketIssueRealDbTest gains another test
F5 [Medium] [structure] four more helper classes went into a flat 102-file service/impl folder
  Issue: AddonRules, CartLimits, CartLineWriter and TableCheckLocks joined `service/impl`, which holds 102 files with prefixes Schedule 18, Commission 9, Cart 8, Shop 5, Order 5, Addon 5, Guest 4; `service/cart` and `service/pos` do not exist while other sub-features have folders.
  Where: src/main/java/com/example/ninja/service/impl/
  Rule: CORE-STRUCT-10 [DEFAULT]
  Why: the cart helpers are shared by EatNowCartAdder, ScheduleCartWriter, CartAddonValidator and PosOrderServiceImpl and nothing signals who owns them; the new files follow the CLAUDE.md layout, so the shape pre-exists.
  Evidence: `ls src/main/java/com/example/ninja/service/impl | wc -l` = 102 (structure lens, 2026-12-09).
  Fix: create `service/cart/` (CartLimits, CartLineWriter, CartAddonValidator, EatNowCartAdder, ScheduleCartWriter, ScheduleCartViewBuilder), put AddonRules in `service/menu/` or `service/cart/`, `service/floor/` for TableCheckLocks and TableCheckServiceImpl; update the CLAUDE.md package table.
  Trade-off: DEFER | effort L (inferred) | delay stable | needs your decision: yes | trigger: before the next cart or POS feature adds files to service/impl
F6 [Medium] [structure] the diff created a package cycle between service.refund and service.payment
  Issue: `RefundGateway` (service/refund) now imports `RazorpayFailure` (service/payment); `payment -> refund` already existed (EatNowCaptureSettlement, EatNowConfirmation, RazorpayWebhookProcessor and the new EatNowReconciliation).
  Where: src/main/java/com/example/ninja/service/refund/RefundGateway.java:73
  Rule: CORE-STRUCT-04 [DEFAULT]
  Why: it is a package cycle only (RazorpayFailure is a static helper, so there is no bean cycle) but it blocks splitting refund and payment later.
  Evidence: `git grep ninja.service.payment 5303e2f9 -- .../service/refund` is empty at base (structure lens).
  Fix: move RazorpayFailure and PaymentSignature (both Razorpay-only) to a neutral package such as `service/gateway/razorpay/` or `util`.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F7 [Medium] [structure] nothing enforces layer direction or size mechanically
  Issue: no checkstyle, PMD, spotbugs, ArchUnit, jacoco or spotless in pom.xml; CI has only ci.yml and deploy.yml; this diff added two layering inversions nothing would catch: entities import `util.IdempotencyKeys` and stock code depends on `CartLimits.minQty`.
  Where: pom.xml; .github/workflows/ci.yml
  Rule: CORE-STRUCT-04 [DEFAULT] (systemic, once per package)
  Why: F1 to F6 grew unchecked.
  Evidence: `grep -nE "checkstyle|pmd|spotbugs|archunit|jacoco|spotless|error-prone" pom.xml` is empty (structure lens).
  Fix: add an ArchUnit test (controller -> service -> repository only; no cycles between sibling packages) and Checkstyle or PMD limits for file and function length.
  Trade-off: DEFER | effort M (inferred) | delay compounds | needs your decision: no | trigger: before the next Backend feature slice
F45 [Low] [structure] entities now import a util class that imports an exception
  Issue: `length = com.example.ninja.util.IdempotencyKeys.MAX_LENGTH` written fully qualified in annotations on entity/IdempotencyKey.java:20 and entity/Order.java:101 (130 characters); util.IdempotencyKeys imports exception.BusinessRuleViolationException.
  Where: src/main/java/com/example/ninja/entity/IdempotencyKey.java:20; entity/Order.java:101
  Rule: CORE-STRUCT-04 [DEFAULT]
  Why: the entity package now depends on util; the conventions lens corroborates the long line.
  Evidence: `grep -n "IdempotencyKeys.MAX_LENGTH" src/main/java/com/example/ninja/entity/*.java` = 2 hits, IdempotencyKey.java:20 and Order.java:101 (130 characters on the Order line).
  Fix: keep the constant in a constants class with no exception import and import it.
F46 [Low] [structure] CartLimits is both a Spring bean and a holder of static rules
  Issue: `defaultMaxLineQty()` and `scheduleMaxQty()` are bean methods; `minQty()` and `requireWithin()` are static; stock code imports it only for the static `minQty`.
  Where: src/main/java/com/example/ninja/service/impl/CartLimits.java
  Rule: CORE-STRUCT-03 [DEFAULT]
  Why: callers must know which half they need.
  Evidence: stock code (StockLedgerServiceImpl, StockServiceImpl) imports `CartLimits.minQty`; grep per the structure lens.
  Fix: move the static item rule next to Item or StockMode; keep the bean for the config value.

LENS correctness (2 High, 4 Medium, 0 Low)
F10 [High] [correctness] the turned-away demand count is rolled back with the exception that follows it
  Issue: when a tracked item has `maxQty == 0`, `incrementTurnedAway(...)` runs and then `BusinessRuleViolationException` (a RuntimeException) is thrown inside a `@Transactional` method, so the increment is rolled back and `turned_away_count` stays 0 for every sold-out tap; the same shape is in `prepareLines` inside `fireOrder`, which serves POS KOT, guest order and counter sale. Carried forward by the refactor from the base (`incrementTurnedAway` was at EatNowCartAdder line 115 at base).
  Where: src/main/java/com/example/ninja/service/impl/EatNowCartAdder.java:107-109; src/main/java/com/example/ninja/service/impl/PosOrderServiceImpl.java:279-281
  Rule: SB-TX-01 [MUST]
  Why: the demand metric is silently always zero; damage is limited to that metric.
  Path: customer POST /api/cart/items on a DAILY or ONE_TIME item with 0 remaining -> `CartServiceImpl.addToCart` (@Transactional) -> `EatNowCartAdder.loadSellableItem` -> `stockLedgerService.incrementTurnedAway` (native @Modifying UPDATE in the caller's transaction) -> `throw new BusinessRuleViolationException("Sold out for today")` -> RuntimeException rolls the transaction back -> increment undone. Second site: `PosOrderServiceImpl.fireOrder` (@Transactional, line 86) -> `prepareLines` line 280 -> same throw.
  Evidence: `grep -n "extends" exception/BusinessRuleViolationException.java` = `extends RuntimeException`; `grep -rn noRollbackFor src/main` finds only AuthServiceImpl:351, :449, DeliveryServiceImpl:400 and RiderBatchServiceImpl:104 (none on these paths); `git show 5303e2f9:.../EatNowCartAdder.java | grep -n incrementTurnedAway` = line 115 (re-run 2026-12-09).
  Fix: record the count in a REQUIRES_NEW method on a separate bean, or throw after commit, or use a dedicated exception with `noRollbackFor`. This also needs a DB-level test (the tests lens found none).
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F11 [High] [correctness] a missing Idempotency-Key is now a 400 on POS KOT and guest orders until the clients roll out
  Issue: `PosOrderController.fireKot` (lines 114-117) and `GuestController.submitOrder` (74-78) keep `required = false` but now call `IdempotencyKeys.required(...)`, which throws a 400 when the header is absent; at base the POS controller generated a UUID (`idempotencyKey = UUID.randomUUID().toString()`) and the guest submit had no key at all.
  Where: src/main/java/com/example/ninja/controller/PosOrderController.java:114-117; src/main/java/com/example/ninja/controller/GuestController.java:74-78; src/main/java/com/example/ninja/util/IdempotencyKeys.java:27-33
  Rule: CORE-ERR-02 [MUST]; CORE-ERR-03 [MUST]
  Why: the matching client changes are unpushed: Ninjasu_App sends the KOT header only from commit 9a3ee01 on its hardening branch and Ninjasu_Web from e34c7ae; every installed POS build, and every guest page opened before the Web deploy, fails each KOT fire or guest order until it updates.
  Path: POS tablet on an older App build -> POST /api/shops/{shopId}/checks/{checkId}/kots with no Idempotency-Key -> `IdempotencyKeys.required` throws `BusinessRuleViolationException` -> 400, every KOT fire; guest browser tab loaded before the deploy -> POST /api/guest/orders with no header -> 400.
  Evidence: `git show 5303e2f9:.../PosOrderController.java | sed -n 116,121p` shows the base generated the key; `git show 5303e2f9:.../GuestController.java | grep -n -i idempot` is empty (no key at base); the current lines read `IdempotencyKeys.required(idempotencyKey)` (re-run 2026-12-09); the conventions lens independently found the `required = false` declaration contradicts the code (OpenAPI says optional).
  Fix: until clients have rolled, keep `IdempotencyKeys.orGenerated` for both endpoints and flip to `required` in a later change; or ship the App POS build and the Web first; either way declare the header `required = true` so the contract says what the code does.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: yes
F12 [Medium] [correctness] the cart replay cache recomputes on an unreadable stored result, which double-adds
  Issue: `cachedAddResponse` still logs a warning and returns `Optional.empty()` ("recomputing") when the stored body cannot be read, so `eatNowCartAdder.add` runs again and the quantity is added twice; the sibling `replayOrRun` now throws at IdempotencyServiceImpl.java:96-100 (fix commits 5f856ea and 379b8ea removed the swallow there); `safeSerialize` returns "" on a Jackson failure. This is also the second hand-rolled replay-cache implementation the reuse lens found (CartServiceImpl:81-135 against `replayOrRun`:79-112).
  Where: src/main/java/com/example/ninja/service/impl/CartServiceImpl.java:113-118, 384-390; src/main/java/com/example/ninja/service/impl/IdempotencyServiceImpl.java:96-100
  Rule: CORE-ERR-03 [MUST]; CORE-ERR-01 [MUST]; rubric rule 11 (sibling of fixes 5f856ea and 379b8ea)
  Why: a keyed POST /api/cart/items succeeds and stores its response; a retry with the same key and body then hits a body that is "" or a row written before a8557ad (CartResponse had no no-arg constructor) inside the 5-minute TTL after deploy.
  Evidence: `git log` shows 5f856ea and 379b8ea (fixsweep); read of CartServiceImpl.java:113-118 and :384-390 by the correctness lens (2026-12-09).
  Fix: throw instead of recomputing, as `replayOrRun` does; make `safeSerialize` fail the request rather than store ""; let the Schedule path hand its post-lock re-read to `replayOrRun` as a hook and delete `cachedAddResponse`.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F13 [Medium] [correctness] POST /api/cart/items never checks the Idempotency-Key width (merged from the sql, security and reuse lenses)
  Issue: the diff moves the width check into `IdempotencyKeys` for six other entry points and `replayOrRun`, but the cart add path passes the raw header to `lockKey` and `store`; a key longer than 64 characters runs the whole add and then fails at the `idempotency_keys.key` insert (`length = 64`), and since the diff removed the catch-and-warn around `repository.save`, the client gets a 500 and the add rolls back.
  Where: src/main/java/com/example/ninja/controller/CartController.java:38-40; src/main/java/com/example/ninja/service/impl/CartServiceImpl.java:84, 100, 134; src/main/java/com/example/ninja/service/impl/IdempotencyServiceImpl.java:36, 74; src/main/java/com/example/ninja/entity/IdempotencyKey.java:20
  Rule: CORE-ERR-02 [MUST]; SQL-TX-02 [DEFAULT]; rubric rule 11 (sibling of ca42a7c)
  Why: the API accepts any header length; ca42a7c capped the key for fireKot and checkout only. The caller can only hurt their own request, so Medium.
  Evidence: `grep -rn "requireFits\|IdempotencyKeys\." src/main` lists CounterSaleController, GuestController, OrderController, PaymentController, PosOrderController, ScheduleCheckoutServiceImpl, GuestOrderServiceImpl, IdempotencyServiceImpl and two entities, and no CartController or CartServiceImpl (re-run 2026-12-09); CartController.java:38 reads `@RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey`.
  Fix: call `IdempotencyKeys.requireFits` inside `IdempotencyServiceImpl.lockKey` and `store` (every caller passes through them), or `orGenerated` in `CartController.addToCart`, so the client gets a 400.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F14 [Medium] [correctness] the staff KOT replay returns the stored ticket without comparing the request
  Issue: a staff caller firing KOT {A} with key K and then {B} with the same K on the same check gets 200 with the {A} ticket and the kitchen never sees {B}; `requireSameKot` compares only shop, order type, check and source, while the guest writer in the same range compares the payload (GuestOrderServiceImpl.java:135-137 throws IdempotencyConflictException).
  Where: src/main/java/com/example/ninja/service/impl/TableCheckServiceImpl.java:242-246; src/main/java/com/example/ninja/service/impl/PosOrderServiceImpl.java:96-101
  Rule: CORE-ERR-03 [MUST] (two writers behave differently, rubric rule 3)
  Why: the IdempotencyService contract says the same key with a different request is a conflict; reach is narrow because the shipped App fingerprints drafts (kotAttemptKey.ts).
  Evidence: read of the three call sites by the correctness lens (2026-12-09); `GuestOrderServiceImpl.java:135-137` throws on mismatch.
  Fix: store a request hash on the order or compare lines, and raise IdempotencyConflictException on a mismatch (needs a column on orders).
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: yes
F15 [Medium] [correctness] the first add to a new Eat Now cart holds one pooled connection while REQUIRES_NEW takes a second
  Issue: `lockedSession` calls `createSessionCommitted` (REQUIRES_NEW) while `addToCart` already holds a connection; with 10 concurrent first-time adds every connection is held by an outer transaction waiting for an inner one; the Hikari pool is `maximum-pool-size=10` with a 30 s connection timeout; before f89af3f the cart was created in the caller's transaction (the pattern exists for Schedule carts as `createScheduleSessionCommitted`). Merged with the sql lens Low on the same pattern.
  Where: src/main/java/com/example/ninja/service/impl/EatNowCartAdder.java:143-144; src/main/java/com/example/ninja/service/impl/CartSessionServiceImpl.java:155-168; src/main/resources/application.properties:24
  Rule: none (new class)
  Why: a lunch-hour burst of new carts starves the pool until the connection timeout and the adds fail.
  Evidence: `grep -n "maximum-pool-size" src/main/resources/application.properties` = 10 (line 24, per the lens).
  Fix: create the first cart with `INSERT ... ON CONFLICT DO NOTHING` in the same transaction, then lock; or cap concurrency for the first add.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: yes

LENS sql (0 High, 3 Medium, 0 Low)
F16 [Medium] [sql] two concurrent POST /api/orders with one key: the loser gets a 404 although the order was placed
  Issue: the same-key lookup in `placeOrder` is check-then-act; the new `lockKey` queue was added only to cart add and `replayOrRun`, not order placement; both requests miss `findByIdempotencyKey`, the loser blocks on the claim UPDATE until the winner commits, gets 0 rows and throws `ResourceNotFoundException("No active cart found")`. Not a regression (before the claim the loser hit a unique violation) and no duplicate order is created.
  Where: src/main/java/com/example/ninja/service/impl/OrderServiceImpl.java:98-103; src/main/java/com/example/ninja/service/impl/EatNowCheckout.java:75-80; src/main/java/com/example/ninja/service/impl/OrderAssembler.java:111
  Rule: SQL-TX-02 [DEFAULT]; SQL-TX-01 [MUST]
  Why: a double tap or timeout retry sees "No active cart" for an order that exists; the correct answer is the existing order.
  Evidence: sql lens read of OrderServiceImpl:84-135, EatNowCheckout:55-140 and OrderAssembler:85-112 (2026-12-09); the `claimForCheckout` row count is checked at OrderAssembler.java:111.
  Fix: call `idempotencyService.lockKey(key, userId, ENDPOINT)` before `findByIdempotencyKey` in `placeOrder` and inside tx1 of `EatNowCheckout`.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F17 [Medium] [sql] stock_mode is now a strict enum and every null guard was dropped, so a stray row breaks loading
  Issue: `Item.stockMode` and `ItemStockLedger.stockMode` are `@Enumerated(STRING)`; eight `!= null ? ... : "UNTRACKED"` guards and `isTracked()` calls lost their null handling; `ddl-auto=update` does not tighten an existing column and no CHECK constraint exists in `db_manual`; a row whose `stock_mode` is NULL or not exactly UNTRACKED/DAILY/ONE_TIME gives an NPE or enum conversion error, and an item with a bad value would 500 on menu load, cart add and checkout.
  Where: src/main/java/com/example/ninja/entity/Item.java:68-70; src/main/java/com/example/ninja/entity/ItemStockLedger.java:37-39
  Rule: SQL-TX-02 [DEFAULT] (migration safety, lens item 6)
  Why: the old guards suggest null rows were expected; no DB test persists or reads StockMode (F32).
  Evidence: not run: needs the read-only checks listed under "Could not run"; `grep -rn "stock_mode" db_manual` shows no CHECK.
  Fix: run the SELECT checks before deploy; if any row appears, backfill it and add `CHECK (stock_mode IN ('UNTRACKED','DAILY','ONE_TIME'))`.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: yes
F18 [Medium] [sql] the new fired_order_id lookup on guest_order_requests has no index (the performance lens corroborates)
  Issue: `findByFiredOrderId` filters `guest_order_requests.fired_order_id`; the entity has no `@Index` and no SQL for the table exists in `db_manual`; the table grows one row per guest order with a TEXT payload and is never purged; the lookup runs on every guest retry that hits an existing key, and runs while holding the check row lock (F19).
  Where: src/main/java/com/example/ninja/repository/GuestOrderRequestRepository.java:18; src/main/java/com/example/ninja/entity/GuestOrderRequest.java:43; used at GuestOrderServiceImpl.java:~136
  Rule: SQL-PERF-02 [DEFAULT]
  Why: a sequential scan of about 10 ms at 100k rows and 100 ms or more at 1M rows, on the guest retry path.
  Evidence: `grep -rn "fired_order" db_manual src/main/java/com/example/ninja/entity` = 1 hit, the `@Column` at GuestOrderRequest.java:43 (re-run 2026-12-09); no `@Index` and no SQL.
  Fix: a labelled SQL step for Samivan: `CREATE INDEX CONCURRENTLY idx_guest_order_requests_fired_order ON public.guest_order_requests(fired_order_id) WHERE fired_order_id IS NOT NULL;` and declare it on the entity (ddl-auto=update will not create it). DO NOT RUN until approved.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: yes

LENS security (0 High, 1 Medium, 0 Low)
F19 [Medium] [security] the guest order submit takes the check row lock and replays before the rate limiter runs (merged with the performance lens)
  Issue: `submitOrderRequest` calls `lockFresh` (`SELECT ... FOR UPDATE` plus `entityManager.refresh`) and `replayOf` before `rateLimiter.checkSubmitOrderAllowed` (line 84), and a replay returns at line 81 before the limiter at all; PENDING and REJECTED sessions reach the method too; `fireGuestOrder` then runs `lockFresh` a second time on the same row (2 extra queries per order).
  Where: src/main/java/com/example/ninja/service/impl/GuestOrderServiceImpl.java:74-84; src/main/java/com/example/ninja/service/impl/TableCheckLocks.java:21-26; GuestOrderApprovalTxRunner.fireGuestOrder
  Rule: CORE-ERR-02 [MUST]; SQL-PERF-04 [DEFAULT]
  Why: one guest session sending about 20 parallel submits can tie up all 10 pooled connections (max 10, `connection-timeout=30000`, no `lock_timeout`) queueing on one check row that staff paths (fireKot, settle, void, callStaff) also lock, so other shops wait up to 30 s; before the diff the first read was a plain `findById`. GuestActionRateLimiter's own header calls this "the one guest WRITE with no rate limit at all".
  Evidence: `rateLimiter.checkSubmitOrderAllowed` appears once, at GuestOrderServiceImpl.java:84, after `lockFresh` at :74 and the replay return at :81 (security and performance lenses, 2026-12-09).
  Fix: call `checkSubmitOrderAllowed` right after `resolveActiveSession` and before `lockFresh` (the limiter is in memory and needs only `check.getId()`); drop the second `lockFresh` in `fireGuestOrder`; consider `SET LOCAL lock_timeout` on this path.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

LENS reuse (1 High, 6 Medium, 2 Low)
F20 [High] [reuse] IdempotencyKeys.scoped is the ninth copy of the SHA-256 hex digest helper
  Issue: it hashes `scope:key` with SHA-256 and a `%02x` loop; the same job already exists in IdempotencyServiceImpl.hashRequest, CartKeyService.sha256Hex, GuestSessionServiceImpl, GroupKeys, ScheduleCartVersion, ManualRefundHash and ScheduleTicketIssueHash (three sites); copies already differ (3 use a `String.format("%02x")` loop, 4 use `HexFormat`, 1 truncates to 16 bytes).
  Where: src/main/java/com/example/ninja/util/IdempotencyKeys.java:36-47; IdempotencyServiceImpl.java:118; CartKeyService.java:37; GuestSessionServiceImpl.java:307; GroupKeys.java:81; ScheduleCartVersion.java:42; ManualRefundHash.java:20; ScheduleTicketIssueHash.java:24, 45, 64
  Rule: CORE-REUSE-02 [DEFAULT]; CORE-REUSE-01 [DEFAULT]
  Why: `scoped` isolates one guest's order key from another's, so this is security-relevant; one fix to the hash (algorithm, truncation) will not reach the other copies. Borderline High (7 of 8 pre-existing): High under "never add copy N+1" and the security-relevant anchor.
  Path: guest POST /api/guest/orders -> `IdempotencyKeys.scoped(sessionScope, clientKey)` -> its own SHA-256 hex copy -> stored as the order key; a future change to any one copy (for example the truncation) diverges key spaces that are meant to agree.
  Evidence: `grep -rn "MessageDigest.getInstance" src/main/java` = 10 sites in 8 files (re-run 2026-12-09); the reuse lens diffed `IdempotencyKeys.scoped` against `hashRequest` (only the input, null guard and names differ; same algorithm, charset and format).
  Fix: one `util/Digests.sha256Hex(String)` replacing the copies in IdempotencyKeys, IdempotencyServiceImpl, CartKeyService, GuestSessionServiceImpl, GroupKeys and ManualRefundHash, then ScheduleCartVersion and ScheduleTicketIssueHash (about -45 lines, 8 files).
  Trade-off: SCHEDULE | effort L (inferred) | delay compounds | needs your decision: yes
F21 [Medium] [reuse] the advisory-lock query is a second copy of OrderRepository.lockByKey, and a third spelling exists
  Issue: `IdempotencyKeyRepository.lockForTransaction` runs `pg_advisory_xact_lock(hashtextextended(:k, 0))` like `OrderRepository.lockByKey` (5 callers); `ScheduleCheckoutWriter:119` uses the 32-bit `hashtext`; `CounterSaleServiceImpl:101` already locks `counter-sale:<key>` for the same purpose.
  Where: src/main/java/com/example/ninja/repository/IdempotencyKeyRepository.java:28; repository/OrderRepository.java:69-71; service/schedule/checkout/ScheduleCheckoutWriter.java:119
  Rule: CORE-REUSE-02 [DEFAULT]
  Why: three lock spellings with two hash widths leave the lock-name collision rule with no owner (the sql lens checked the prefixes today differ).
  Evidence: `grep -rn "lockByKey" src/main/java | grep -v repository/ | wc -l` = 5 (re-run 2026-12-09).
  Fix: an `AdvisoryLocks.lock(String name)` component used by `IdempotencyServiceImpl.lockKey`, the 5 callers and ScheduleCheckoutWriter (about -10 lines).
  Trade-off: DEFER | effort M (inferred) | delay compounds | needs your decision: no | trigger: before a third module takes an advisory lock
F22 [Medium] [reuse] the lock-a-check-by-id-and-shop-else-404 job has seven hand-written copies beside the new TableCheckLocks (corroborated by the structure lens)
  Issue: TableCheckLocks is new, but TableCheckServiceImpl (heavily edited) keeps 5 copies of the lock call plus its own private `lockOpenCheck`; PosOrderServiceImpl:384 and GuestOrderApprovalTxRunner:47 (`decideTable`, in a class whose `fireGuestOrder` already uses `lockFresh`) have the other two.
  Where: src/main/java/com/example/ninja/service/impl/TableCheckServiceImpl.java:238, 299, 326, 355, 374; PosOrderServiceImpl.java:384; GuestOrderApprovalTxRunner.java:47; TableCheckLocks.java:22
  Rule: CORE-REUSE-02 [DEFAULT]; CORE-ARCH-01 [MUST]
  Why: the helper's doc says it is the one place that locks a check; a reader cannot tell which sites need the `refresh` and which do not (the sql lens read all seven: each loads the check first in its own transaction, so no stale-copy risk today).
  Evidence: `grep -rn "findByIdAndShopIdForUpdate" src/main/java | grep -v repository/` = 8 lines (7 outside TableCheckLocks), re-run 2026-12-09.
  Fix: give TableCheckLocks `lock(checkId, shopId)` and `lockOpen(...)` and migrate the seven sites (about -20 lines), or state in its Javadoc why only the guest paths need `refresh`.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F23 [Medium] [reuse] the first-add race protocol is copied from the Schedule writer into EatNowCartAdder
  Issue: `EatNowCartAdder.lockedSession` is a new 14-line copy of `ScheduleCartWriter.lockedSession`: find `ForUpdate`, else call `create*Committed`, swallow `DataIntegrityViolationException` with a "lost the first-add race" log, re-find, throw `IllegalStateException` if still missing; only the finder and creator differ.
  Where: src/main/java/com/example/ninja/service/impl/EatNowCartAdder.java:138-151; ScheduleCartWriter.java:188-200
  Rule: CORE-REUSE-02 [DEFAULT]
  Why: the protocol is where the F15 pool problem lives, so a fix must be made twice.
  Evidence: the reuse lens read both bodies side by side (2026-12-09); the Schedule copy is untouched by the diff.
  Fix: a `CartSessionService.lockOrCreate(Supplier<Optional<CartSession>> find, Runnable createCommitted, String label)` or a small `CartSessionLocks` class (about -14 lines).
  Trade-off: DEFER | effort S (inferred) | delay compounds | needs your decision: no | trigger: with the F15 fix
F24 [Medium] [reuse] the new minimum-quantity owner is not adopted and differs from five old copies
  Issue: `CartLimits.minQty(item)` is `Math.max(1, minOrderQty ?? 1)`; ScheduleDishWriter:233-235, ScheduleMenuViewAssembler:60, ScheduleCustomerMenuAssembler:105 and :159 and MenuItemServiceImpl:603 compute "minOrderQty or 1" without the clamp; ScheduleCartWriter:155 and ScheduleCartViewBuilder:237 use the clamped value for the add check while the Schedule menu path feeds the unclamped value into `ItemFacts`.
  Where: src/main/java/com/example/ninja/service/impl/CartLimits.java:29-31; ScheduleDishWriter.java:233-235; ScheduleMenuViewAssembler.java:60; ScheduleCustomerMenuAssembler.java:105, 159; MenuItemServiceImpl.java:603
  Rule: CORE-REUSE-05 [DEFAULT]; CORE-REUSE-01 [DEFAULT]
  Why: a stored minimum of 0 or less gives different answers on the add path and the menu path; the diff also changed Eat Now and stock behaviour to the clamped form.
  Evidence: `rg "MinOrderQty\(\) *(==|!=)|MinOrderQty\(\) \?"` = 8 hits, 3 in CartLimits and the writers and 5 un-migrated (reuse lens, 2026-12-09).
  Fix: migrate the 5 sites to `CartLimits.minQty` (or move it onto `Item`) and settle one clamp rule (about -8 lines).
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: yes
F25 [Medium] [reuse] the end-a-live-delivery-with-a-reason pair now has eight copies
  Issue: ScheduleCancelServiceImpl loops `findLiveByOrderIdForUpdate` and calls `setTerminalReason` then `transitionTo(CANCELLED, SYSTEM)`, a line-for-line copy of `DeliveryServiceImpl.cancelDeliveriesForOrder` (:689-700), which returns void and so cannot give the cancelled ids it needs.
  Where: src/main/java/com/example/ninja/service/schedule/cancel/ScheduleCancelServiceImpl.java:277-283; DeliveryServiceImpl.java:636, 672, 696; BatchDeliveries.java:105, 121, 125; BatchRun.java:151
  Rule: CORE-REUSE-02 [DEFAULT]; CORE-REUSE-03 [DEFAULT]
  Why: the same terminal-state rule is edited in eight places.
  Evidence: `grep -rn "setTerminalReason" src/main/java | wc -l` = 8 (re-run 2026-12-09).
  Fix: make `cancelDeliveriesForOrder(orderId, reason)` return the cancelled ids and call it from ScheduleCancelServiceImpl; longer term a `DeliveryStatusWriter.end(delivery, status, actor, actorId, terminalReason, note)` for the eight sites (about -15 lines).
  Trade-off: DEFER | effort M (inferred) | delay compounds | needs your decision: no | trigger: when delivery cancellation is next changed
F26 [Medium] [reuse] the new cleanup job copies the "Asia/Kolkata" literal (the conventions lens corroborates)
  Issue: `@Scheduled(..., zone = "Asia/Kolkata")` in the new job is copied from ItemStockResetJob:32; the owner is `BusinessDayResolver.DEFAULT_ZONE` (a `ZoneId`, which annotations cannot use).
  Where: src/main/java/com/example/ninja/job/IdempotencyKeyCleanupJob.java:25
  Rule: CORE-REUSE-05 [DEFAULT]; CORE-DS-07 [DEFAULT]
  Why: a policy value copied; held at Medium because the zone only times a purge nothing waits on and no business date derives from it.
  Evidence: `rg "Asia/Kolkata" src/main/java` = 8 literals (reuse lens, 2026-12-09), only the cleanup job is new.
  Fix: add `BusinessDayResolver.DEFAULT_ZONE_ID = "Asia/Kolkata"` (a String), derive `DEFAULT_ZONE` from it, use it in both crons.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: when the business zone becomes configurable
F47 [Low] [reuse] StockServiceImpl adds a blank-key guard that replayOrRun already covers
  Issue: a "No key: nothing to replay" guard copied from AddonGroupServiceImpl:209-212, while `replayOrRun` already returns `action.get()` for a blank key (IdempotencyServiceImpl:81).
  Where: src/main/java/com/example/ninja/service/impl/StockServiceImpl.java:62-65
  Rule: CORE-REUSE-02 [DEFAULT]
  Why: two redundant guards.
  Evidence: `sed -n 62,65p StockServiceImpl.java` shows the guard; `IdempotencyServiceImpl.java:81` returns `action.get()` for a blank key (2 guards, reuse lens, 2026-12-09).
  Fix: delete both guards.
F48 [Low] [reuse] the shared-helpers registry still says "Not surveyed" for the Backend
  Issue: no rows for IdempotencyKeys, CartLimits, AddonRules, the Razorpay signature and failure helpers, TableCheckLocks or the future digest owner.
  Where: Ninjasu_Documentation/01-Architecture/shared-helpers.md (Backend section)
  Rule: none (new class); project rule: update the registry in the same PR (CLAUDE.md)
  Why: the registry is how the next session finds the owner.
  Evidence: the Backend section reads "Not surveyed" (reuse lens, 2026-12-09).
  Fix: add the rows (docs batch push).

LENS tests (0 High, 12 Medium, 0 Low)
F29 [Medium] [tests] the full Backend suite fails CartQuantityBoundsPinTest (a test built in this batch)
  Issue: `updatingAQuantityOverTheMaximumOrUnderTheMinimumIsRefused` expects `BusinessRuleViolationException` and gets a NullPointerException at `CartServiceImpl.requireSessionMutable` (CartServiceImpl.java:374, "this.sessionRepository is null") because the test's service has no session repository and the code now calls `lockStatusById`.
  Where: src/test/java/com/example/ninja/service/impl/CartQuantityBoundsPinTest.java:158; src/main/java/com/example/ninja/service/impl/CartServiceImpl.java:374
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: a deterministic failure that breaks `mvn test` for the whole batch; production code is not wrong, the fixture was not updated.
  Evidence: `target/full-suite-2026-12-09.log`: `Tests run: 6, Failures: 1 ... CartQuantityBoundsPinTest.updatingAQuantityOverTheMaximumOrUnderTheMinimumIsRefused:158 Unexpected exception type thrown, expected: <BusinessRuleViolationException> but was: <NullPointerException>`; suite total `Tests run: 3785, Failures: 2, Errors: 0`.
  Fix: give the test's CartServiceImpl a mocked session repository (`lockStatusById`) as the sibling CartServiceImplScheduleLockTest does.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: no
F30 [Medium] [tests] ScheduleTicketIssueRealDbTest.twoIdenticalRaisesProduceOneIssueAndBothCallersGetItsId failed once in the full run and passes alone
  Issue: in the full run it failed at ScheduleTicketIssueRealDbTest.java:837 with `ScheduleMenuException: A pending issue already exists for this dish in the given slot` (ScheduleTicketIssueServiceImpl.raise:141, from the `raiseIssue` lambda at :90); run alone it passes. Whether the test or a real race in `raise` is at fault is not determined.
  Where: src/test/java/com/example/ninja/service/impl/ScheduleTicketIssueRealDbTest.java:837; src/main/java/com/example/ninja/service/schedule/ScheduleTicketIssueServiceImpl.java:90, 141
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: a timing-dependent failure in a test about two concurrent same-key raises; if it is a production race, two simultaneous raises produce a conflict instead of one shared issue. An earlier project note said this test was fixed.
  Evidence: full run: `Tests run: 16, Failures: 1 ... Time elapsed: 194.5 s <<< FAILURE!` for the class; re-run alone 2026-12-09: `./mvnw -q -o test -Dtest=ScheduleTicketIssueRealDbTest#twoIdenticalRaisesProduceOneIssueAndBothCallersGetItsId` EXIT=0.
  Fix: run the single test 20 times in a loop and with the class's other tests to see whether it is order- or load-dependent; if it fails, fix `raise` (return the existing issue's id for a same-key pending raise) rather than the test.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: no
F31 [Medium] [tests] OrderAssemblerPartialCheckoutTest's "cart is not saved" assertion can no longer fail
  Issue: `noSelectedLineIsRejectedAndTheCartIsNotSaved` ends in `verify(carts, never()).save(any())`, but the diff removed `cartSessionRepository.save(session)` from `OrderAssembler.assemble`, which now claims through `claimForCheckout` before the empty and unselected validation, so a rejected checkout must leave the cart ACTIVE and nothing asserts that.
  Where: src/test/java/com/example/ninja/service/impl/OrderAssemblerPartialCheckoutTest.java:~96-103
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: the test was renamed but asserts nothing about the new risk.
  Evidence: `git diff 5303e2f9 -- OrderAssembler.java` shows the `.save(session)` deletion and no other `save` in assemble (tests lens).
  Fix: assert the new contract: verify the claim sits in a transaction that rolls back, or add a @DataJpaTest where a rejected checkout leaves status ACTIVE.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F32 [Medium] [tests] the race tests only start together and never force the two transactions to overlap
  Issue: IdempotencyReplayRaceDbTest:49, CartSessionClaimRaceDbTest:164, EatNowCartAddRaceDbTest:98+109 and PosVoidRaceDbTest:75+85 use `ConcurrentRace` (a CyclicBarrier start line) with @RepeatedTest(10 to 30); if A finishes before B begins the unlocked code passes, so removing `lockKey`, making `claimForCheckout` read-then-write, or dropping `lockByKey` is only likely to fail.
  Where: the four test classes named above
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: TableCheckLocksDbTest, by contrast, is deterministic (REQUIRES_NEW inside the open transaction, fails every time without `refresh`).
  Evidence: the tests lens read all four against the production diff (2026-12-09); mutations reasoned, not run.
  Fix: hold the first transaction open (take the lock, start B on a latch, assert B blocks until A commits), or run each mutation once and record the failure rate; keep the barrier tests as smoke.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no
F33 [Medium] [tests] the stated purpose of the claimForCheckout change (F26) is untested
  Issue: the DB test proves only that two checkouts cannot both claim; no test runs an add and a checkout concurrently or shows that an add which loses is refused or lands in the order, so a line could be lost silently.
  Where: src/test/java/com/example/ninja/service/impl/CartSessionClaimRaceDbTest.java:164-186 (gap); OrderAssembler claim ordering
  Rule: CORE-VERIFY-04 [DEFAULT]; TEST-DB-06 [DEFAULT]
  Why: the claim exists so an add that was waiting on the row is in the lines read next.
  Evidence: tests lens read of the class (2026-12-09).
  Fix: a DB test with `EatNowCartAdder` and `OrderAssembler`: the add holds the cart lock, checkout starts, then the add commits; assert the order contains the line or the add is refused as LOCKED.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F34 [Medium] [tests] no DB test persists or reads StockMode
  Issue: tests call `setStockMode(StockMode...)` on in-memory entities only; the daily reset job and the derived finder changed their argument from "DAILY" to the enum; `item_stock_ledger.stock_mode` is also read by native SQL.
  Where: Item.java, ItemStockLedger.java, ItemRepository.findAllByStockModeAndIsDeletedFalseAndIsActiveTrue(StockMode), ItemStockResetJob
  Rule: TEST-DB-06 [DEFAULT]
  Why: `@Enumerated(STRING)` throws on a value it cannot map; this is the test half of F17.
  Evidence: `grep -rln "StockMode" src/test` finds 2 test classes that touch it (OrderAssemblerStockLedgerTest, StockServiceImplTest), both in memory (tests lens, 2026-12-09).
  Fix: one @EmbeddedPostgresJpaTest saving Item and ItemStockLedger for each mode, reading them back and running the finder with `StockMode.DAILY`; plus a unit test for ItemStockResetJob.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F35 [Medium] [tests] the POS add-on rules moved onto AddonRules have no test
  Issue: no test reaches `validateAddonsFromBatch` or the required-group check; missing or foreign gives 404, unavailable a business error, plus the required-group message.
  Where: src/main/java/com/example/ninja/service/impl/PosOrderServiceImpl.java:~503-540
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: the POS path maps `AddonRules.Refusal` differently from the cart paths (uniform 404 to hide foreign add-ons).
  Evidence: `grep -rn "Addon not found\|Required option group" src/test` hits only the cart tests (tests lens).
  Fix: three cases in PosOrderServiceImplTest: foreign add-on gives ResourceNotFound, off add-on gives BusinessRule, required group without a pick gives the message.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F36 [Medium] [tests] IdempotencyKeys guards six entry points and only one has a wiring test
  Issue: `required` and `orGenerated` now guard GuestController.submitOrder, CounterSaleController, OrderController, PaymentController, StockController and ScheduleCheckoutServiceImpl; only PosOrderController has a wiring test (PosOrderControllerKotKeyTest, one over-width case); `GuestController.submitOrder` newly requires a key (F11) and nothing tests the 400.
  Where: the six entry points named above
  Rule: TEST-DB-06 [DEFAULT]; CORE-VERIFY-04 [DEFAULT]
  Why: a controller that forgot the call would pass every test (IdempotencyKeysTest tests the helper only).
  Evidence: tests lens, 2026-12-09.
  Fix: @WebMvcTest or direct controller calls: guest submit without a key (400) and an over-width key on the Counter and Order endpoints.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F37 [Medium] [tests] late cancel through the real DeliveryStatusWriter is never exercised
  Issue: `lateCancelMember` goes through `deliveryStatusWriter.transitionTo(...)` after `findLiveByOrderIdForUpdate`; the unit test only verifies the mock call, and `lateCancelMember` appears in no DB test (ScheduleMarkReadyDbTest and ScheduleSlotActionDbTest mock the writer).
  Where: src/test/java/com/example/ninja/service/impl/ScheduleCancelServiceImplTest.java:~300-320
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: the real transition (state guard, rider release, events) is unproven from this caller and could throw for an ASSIGNED delivery.
  Evidence: tests lens read of the four Schedule DB tests (2026-12-09).
  Fix: one real-DB case: a member order with an ASSIGNED delivery, late-cancel it, assert the delivery CANCELLED with the reason and the rider freed.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F38 [Medium] [tests] the KDS tie-break test never runs the SQL
  Issue: `kdsFeedUsesIdDescTiebreakInQueryAndReversesEqualTimestampOrdersDeterministically` asserts the `@Query` annotation text contains "o.id DESC" and mocks `findKdsFeed` for the second half, so it proves `Collections.reverse` on a hand-built list.
  Where: src/test/java/com/example/ninja/service/impl/PosOrderServiceImplTest.java (end of file)
  Rule: CORE-VERIFY-04 [DEFAULT]; TEST-UNIT-05 [DEFAULT]
  Why: it fails if someone edits the string, not if the query stops being deterministic.
  Evidence: tests lens read of the method (2026-12-09).
  Fix: an @EmbeddedPostgresJpaTest with two orders at the same `placedOn`, assert the id DESC order, and drop the annotation read.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: when PosOrderServiceImplTest is next edited
F39 [Medium] [tests] the write-off path of closeCheck and the legacy refund sweep failure paths are under-asserted
  Issue: TableCheckCloseCheckPinTest:127-146 asserts only closed, billedTotal, staff and paidAt for write-off, not `paymentMode == null`, the READY KOT served, `saveAll`, or the audit action BILL_WRITTEN_OFF; PaymentServiceImplLegacySweepTest:66-101 lacks the `fetchRefund` throws case (should stay REFUND_PENDING), the already-REFUNDED guard inside the REQUIRES_NEW transaction, and `findById` returning null, and keeps dead stubs (`fx.resolver`, `shops.findById`).
  Where: src/test/java/com/example/ninja/service/impl/TableCheckCloseCheckPinTest.java:127-146; PaymentServiceImplLegacySweepTest.java:66-101
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: `closeCheck` merged two close paths and the sweep touches money.
  Evidence: tests lens read of both classes (2026-12-09).
  Fix: add the assertions and the two failure cases; delete the dead stubs.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F40 [Medium] [tests] `when(carts.claimForCheckout(any(), anyLong())).thenReturn(1)` is repeated in four test files (the reuse lens owns the duplication)
  Issue: OrderAssemblerOnlineTotalsTest:89, OrderAssemblerPartialCheckoutTest:63, OrderAssemblerSnapshotsTest:148 and EatNowCartCheckoutParityTest:106 each stub the claim, and `setField(..., "cartLimits", new CartLimits(10))` is copied in CartServiceImplOnlinePriceTest and the new tests.
  Where: the four test files named above
  Rule: CORE-REUSE-02 [DEFAULT]
  Why: one more field on the claim path means four test edits.
  Evidence: `grep -rn "claimForCheckout(any(), anyLong())" src/test` finds the four sites (tests lens).
  Fix: add the stub to a shared assembler fixture.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: when the next assembler test is added

LENS performance (0 High, 1 Medium, 0 Low)
F41 [Medium] [performance] add-to-cart validates add-ons with one query per add-on, per selected group and per linked group
  Issue: `findByIdItemId` runs twice per add (lines 50 and 83) and the linked-group loop (89-91) runs even when no add-on is picked, so the count is 2 + N + G + L (about 9 to 10 round trips for an item with 3 linked groups and 2 picks, against 4 when batched); the same per-id loop exists in ScheduleCartWriter.validateAddons (:277-279) and loadGroups (:301-306).
  Where: src/main/java/com/example/ninja/service/impl/CartAddonValidator.java:55-56, 76-78, 83-91; ScheduleCartWriter.java:277-279, 301-306
  Rule: CORE-DS-01 [DEFAULT]; SB-JPA-03 [DEFAULT]
  Why: EC2 to Neon is cross-host (about 2 to 10 ms per trip), so about 20 to 80 ms is added to the most frequent customer write inside a transaction that holds one of 10 pooled connections.
  Evidence: sibling `PosOrderServiceImpl.java:252-262` already batches with `addonRepository.findAllById` and `addonGroupRepository.findAllById`; query counts from the performance lens's read (2026-12-09).
  Fix: load add-ons with `findAllById(addonIds)`, groups once with `findAllById(linkedGroupIds ∪ pickedGroupIds)`, and `findByIdItemId` once passed to both steps; apply the same to the Schedule writer.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no

LENS conventions (0 High, 0 Medium, 3 Low)
F49 [Low] [conventions] comments cite private memory files and a deferred state
  Issue: the `closeCheck` Javadoc cites `followup_bill_model_da.md conditions #1-#3` (a private memory file, not in the repo) and says BILLED is "still deferred"; the `settleIssuedLegacyRefund` Javadoc says "issued before approval r..." with a history reference.
  Where: src/main/java/com/example/ninja/service/impl/TableCheckServiceImpl.java (closeCheck Javadoc); PaymentServiceImpl.java (settleIssuedLegacyRefund Javadoc)
  Rule: CORE-STRUCT-09 [DEFAULT]
  Why: the global rule is to state only the chosen rule.
  Evidence: read of the diff (conventions lens, 2026-12-09).
  Fix: state the rule and drop the memory-file reference.
F50 [Low] [conventions] a toMap merge function silently drops duplicate group ids
  Issue: `Collectors.toMap(GroupFacts::groupId, g -> g, (a, b) -> a)` is 129 characters and the `(a,b)->a` merge drops duplicates the old loop would have checked individually.
  Where: src/main/java/com/example/ninja/service/impl/ScheduleCartWriter.java (diff ~2044)
  Rule: CORE-ERR-01 [MUST]
  Why: a duplicate would pass silently instead of failing loudly.
  Evidence: read of the diff (conventions lens, 2026-12-09).
  Fix: split the line; comment why duplicates are impossible or drop the merge function.
F51 [Low] [conventions] the idempotency endpoint names are not the real routes
  Issue: `STOCK_ENDPOINT = "PATCH /api/menu-items/stock/"` is not the real route (`/api/shops/{shopId}/menu-items/{itemId}/stock`); it is the idempotency namespace stored in `idempotency_keys.endpoint` (length 100; the value is 28 + 36 = 64 characters); `ADD_ADDON_ENDPOINT` is equally loose.
  Where: src/main/java/com/example/ninja/service/impl/StockServiceImpl.java:40
  Rule: CORE-STRUCT-09 [DEFAULT]
  Why: a reader grepping the route will not find it.
  Evidence: StockController.java:28 shows the real route (conventions lens).
  Fix: name the constants by purpose (`STOCK_IDEMPOTENCY_SCOPE`) with a comment.

Coverage table: changed file -> lenses that read it
src/main/.../controller/ (PosOrder, Guest, Order, Payment, CounterSale, Stock, Cart) -> reuse, structure, conventions, correctness, sql, security, tests
src/main/.../service/impl/ (cart, check, guest, stock, delivery, POS, order, idempotency classes) -> reuse, structure, conventions, correctness, sql, security, tests, performance
src/main/.../service/payment, refund, schedule (checkout, cancel, payment, refund/group) -> reuse, structure, conventions, correctness, sql, tests
src/main/.../repository/ (Cart, Idempotency, Item, ItemStockLedger, Order, OrderGroup, GuestOrderRequest) -> reuse, structure, conventions, correctness, sql, performance
src/main/.../entity/ (Item, ItemStockLedger, Order, IdempotencyKey, StockMode) -> reuse, structure, correctness, sql, conventions
src/main/.../dto/, util/IdempotencyKeys.java, job/ -> reuse, structure, conventions, correctness, sql, security, performance
src/test/.../ (57 changed test files) -> tests (every new test read whole, modified ones as hunks), reuse (census), correctness (names)
Files no lens read: none (about 100 changed test files were read as hunks and line counts only by the structure lens; the tests lens read all 57 changed test files)
Coverage gaps: none (spring, sql-postgres rules loaded)         Could not run: no DB or cloud command was run, so the SELECT checks for F17 and the staging index checks below were not run; mutation runs (the tests verdicts are reasoned); lint (the repo has none); the correctness lens ran no code. Read-only SQL for Samivan: `SELECT stock_mode, count(*) FROM items GROUP BY 1;` and the same on `item_stock_ledger` (also `... WHERE stock_mode IS NULL OR stock_mode NOT IN ('UNTRACKED','DAILY','ONE_TIME')`), the legacy-credit check `SELECT count(*) FROM order_lines ol JOIN items i ON i.id=ol.menu_item_id JOIN orders o ON o.id=ol.order_id WHERE ol.stock_ledger_id IS NULL AND i.stock_mode<>'UNTRACKED' AND o.status NOT IN (<terminal>)` (the `creditSoldQty` fallback was removed), and staging checks that `idx_one_open_cart_per_user_type_fulfilment` exists with `indisvalid = true` and that `idx_idempotency_created` exists; all DO NOT RUN until approved.
Exempted (not graded): none
Suggestions (CONSIDER, never graded): make `StockController` Idempotency-Key required once clients roll (a retried restock without a key still adds twice); `ScheduleCheckoutWriter:119` and the new lock to one `AdvisoryLocks` owner; a uniform message for MISSING and NOT_ON_ITEM add-ons in the Eat Now and Schedule paths (it is an existence oracle with a name disclosure, Low; the POS path is already uniform 404)
To reach C+: bring reuse, structure, correctness and tests each down to one High, for example F20 split work (reuse), F1 (structure), F10 and F11 (correctness), and the F29 to F40 test items. To reach B-: fix every High and bring each lens to Medium-only counts below the roll-up.
Noticed but not changed: (1) rollout order for the whole batch: Rider build to phones before the Backend carrying #133/#134; the App POS build and the Web guest and POS clients before or with the Backend because of F11; Backend and Web deploy together; nothing to `main` until the Schedule E2E; (2) pre-existing, not graded: `OrderAssembler.decrementStockOrThrow` and `decrementStockAllOrCompensate` run one item lookup per order line; `GuestOrderServiceImpl.countItems` swallows all exceptions into 0; unused imports in PosOrderController, DeliveryServiceImpl and ScheduleCheckoutWriter; `ForceCompleteRequest.reason` and `CompleteDeliveryRequest.discrepancyReason` have no `@Size`; staff KOT and counter-sale keys are stored raw in the globally unique `orders.idempotency_key` (a cross-shop key gives a 409, not a leak); the `@Value("${app.cart.currency:INR}")` default is still duplicated in CartResponseAssembler:74 and ScheduleCartViewBuilder:98; (3) the GuestOrderApprovalTxRunner class comment claims "two SEPARATE transactions" but both methods join the caller's; (4) Feedback note: C:/Users/Lenovo/personal/claude/claude-assistant/good-coding-practice/feedback/2026-12-09-Ninjasu_Backend-full.md
Decisions for you:
F1 - options: (a) split DeliveryServiceImpl and PosOrderServiceImpl as described in one move-only PR; (b) leave them and add the files to the project overrides with a reason; recommended: (a) on the next dispatch slice, not in this batch.
F5 - options: (a) create service/cart, service/floor and service/menu and update the CLAUDE.md package table; (b) keep the flat folder and add a naming rule; recommended: (a) as a move-only PR after the batch lands.
F11 - options: (a) keep `orGenerated` for POS KOT and guest order now and flip to `required` once the App POS build and Web are live; (b) ship the App and Web first and keep `required`; (c) keep `required` and accept 400s for old clients; recommended: (a), because the plan already deploys Backend + Web together and old POS builds cannot be recalled.
F14 - options: (a) store a request hash on the order (a new column, labelled SQL step) and raise a conflict on mismatch; (b) compare the fired lines against the stored ticket in code with no schema change; (c) leave it (API clients only); recommended: (b).
F15 - options: (a) INSERT ... ON CONFLICT DO NOTHING in the same transaction, then lock; (b) cap concurrent first adds; (c) raise the Hikari pool size; recommended: (a).
F17 - options: (a) run the read-only SELECTs shown under "Could not run" now, backfill any bad row, then add the CHECK constraint (labelled SQL step); (b) skip the check and deploy; recommended: (a) before the Backend deploy.
F18 - options: (a) create the partial index as a labelled SQL step (CONCURRENTLY) and declare it on the entity; (b) skip until the table is large; recommended: (a), it is cheap and the table never shrinks.
F20 - options: (a) one `util/Digests.sha256Hex` and migrate the eight files; (b) migrate only the new IdempotencyKeys copy now and the rest opportunistically; recommended: (a) after the batch lands, as its own refactor PR.
F24 - options: (a) clamp at 1 everywhere through `CartLimits.minQty` and migrate the five sites; (b) clamp nowhere and remove the new clamp; recommended: (a).
Trade-off summary: DO NOW 4 | SCHEDULE 23 | DEFER 10 | SKIP 0
Low not triaged: 31 (structure 3, correctness 4, sql 1, security 4, reuse 2, tests 9, performance 6, conventions 2), covered by the pre-coding brief while coding
