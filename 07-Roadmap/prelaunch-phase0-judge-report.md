JUDGE project - Food Ninja ordering journey and restaurant side (10 units, 4 repos, Phase 0 baseline) - 2026-12-07
EVIDENCE: base 50667a4d23 head 50667a4d23 | scope cross | rulebook 2026-11-17 | selftest pass | lenses run: reuse, correctness, security, tests | forced: none | models: reuse=claude, correctness=codex, security=codex, tests=claude | author: this session? no
Scope hint: none from modules.mjs (baseline, no diff). Heads reviewed: Ninjasu_Backend 50667a4d23 (feature/schedule-p6-batch-followups), Ninjasu_App 12b1077563 (feature/schedule), Ninjasu_Web 50f1790da6 (detached HEAD), Ninjasu_Rider_App 0609810749 (fix/auth-keyboard-avoiding). 10 units: BE-ORDER, BE-RESTAURANT, BE-SCHEDULE, BE-DELIVERY, APP-CUSTOMER, APP-SCHEDULE, APP-RESTAURANT, WEB-GUEST, WEB-POS, RIDER (about 74k lines).
GRADE: FOCUSED (lenses run: reuse, correctness, security, tests)
Lens grades: reuse D | correctness D | security D (F if F1 is live in production) | tests C+     Skipped: structure, sql, performance, ui, conventions (not requested)     Not run: none of the four requested lenses failed; see Coverage gaps for what each could not see.

How the findings were produced (read first):
- reuse and tests: Claude Sonnet, one run per unit (20 runs). Counts marked "re-run" were reproduced by me with Grep; all other counts are the lens's own and were not re-run.
- correctness and security: Codex Sol (gpt-6.2-sol, low effort), run per hotspot chunk of at most 12 files (36 accepted answers). Sol is over-eager on severity, so every High and Critical went to an independent read-only verifier (V1 to V6: Sonnet for V1, V3, V5; Codex for V2, V4, V6) that tried to refute it. Severities below are the verifier's, not Sol's, except where marked "traced by me".
- Findings Sol reported that no verifier or I could trace are not graded here; they sit in the out/ folder as leads.
- Sol reported 4 Critical and 85 High; after verification 1 Critical and 13 High-class root causes survive in correctness and security (see below), plus Mediums. The reuse lens reported 46 High; 13 survive as High, the rest merged or downgraded.

LENS security (1 Critical, 7 High, 4 Medium, 0 Low)
F1 [Critical] [security] Guest start bypasses the join code on an approved check
  Issue: POST /api/guest/start issues a guest session token and the join code for an existing open, approved check, so the join code on /join protects nothing.
  Where: Ninjasu_Backend GuestSessionServiceImpl.java:130-159 and 279-289 (issues token and returns the code), :219-220 (only /join verifies the code), GuestController.java:43-49, SecurityConfig.java:57 (guest routes permitAll)
  Rule: SB-SEC-01 Check ownership of every id-addressable resource on the server [DEFAULT, security]
  Why: anyone holding or photographing a table QR can read another party's orders (GET /api/guest/check) and add orders to their bill under the party's existing staff approval.
  Path: unauthenticated POST /api/guest/start with a table's qrToken while a party has an open approved check -> GuestSessionServiceImpl:153-159 reuses the check and returns a session token plus the join code -> GET /api/guest/check (GuestOrderServiceImpl:109-140) reads every KOT; POST /api/guest/orders (GuestOrderServiceImpl:63-82, GuestOrderApprovalTxRunner:81-93) fires kitchen tickets onto that bill.
  Evidence: Codex verifier V2 R1 CONFIRMED Critical (traced, no guard); Sol K-BILL-GUEST-security F1; `grep` of join-code checks finds only the /join call at GuestSessionServiceImpl:219-220. Production deployment not verified.
  Fix: /start creates a session only when it opens a new check; for an existing check return a join-required response without a token or the code, including the concurrent-open loser path.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: no

F2 [High] [security] Backend env file with an AWS-key-shaped value is tracked in git
  Issue: Ninjasu_Backend/src/main/resources/.env is tracked and not ignored, and holds an AWS access-key-shaped value.
  Where: Ninjasu_Backend/src/main/resources/.env (git ls-files lists it; .gitignore does not cover it)
  Rule: SB-SEC-06 Keep secrets out of source-controlled properties [MUST, security]
  Why: anyone with repo or history access has a usable credential; deleting the file does not remove it from history.
  Path: repository read access -> git history or working tree -> `.env` value -> AWS API with that key.
  Evidence: `git -C Ninjasu_Backend ls-files src/main/resources/.env` prints the path (checked by me); verifier V5 confirmed a key-shaped value is present (value not printed anywhere). Sol raised it four times (K-DELIVERY-security F1, K-ORDER-security F1, K-PAY-WEBHOOK-REFUND p1 F1 and p2 F1): one root cause.
  Fix: rotate the AWS key now, `git rm --cached` the file and ignore it, move values to the host environment; decide on a history rewrite.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: yes

F3 [High] [security] Public rider signup grants RIDER and returns an existing account's profile
  Issue: POST /riders/signup is permitAll, looks the account up by the caller-supplied phone, grants RIDER if absent and returns the profile.
  Where: Ninjasu_Backend SecurityConfig.java:65, controller/RiderController.java:36-42, service/impl/UserServiceImpl.java:69-86 (upsertRiderUser), dto/UserInfoResponse.java:35-39
  Rule: SB-SEC-05 Never bind roles or ownership from a public request DTO [MUST, security]
  Why: an unauthenticated caller can add the RIDER role to any customer's account and read back its name, email, id and roles without proving control of the phone.
  Path: unauthenticated POST /riders/signup {name, existing phone} -> UserServiceImpl.upsertRiderUser finds the user by phone, adds RIDER -> response built from UserInfoResponse.from(user) returns stored fields.
  Evidence: traced by me, `Grep upsertRiderUser|riders/signup` plus reading the four files above; Sol K-RIDER-p1-security F1 rated it Critical. I rate it High because RIDER alone does not authenticate the caller as that user; the profile read is the leak. Deployment not verified.
  Fix: require a verified session or a single-use OTP proof, derive the phone from it, return only the enrollment result.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: yes

F4 [High] [security] Request bodies have no byte limit before binding (public webhook, guest orders, payment verify)
  Issue: JSON and raw bodies are bound whole before any signature, ownership or size check; the public Razorpay webhook buffers a String before the HMAC.
  Where: WebhookController.java:36-42 then RazorpayWebhookProcessor.java:69-79; GuestController.java:69-75; PaymentController.java:42-47; SchedulePaymentController.java:27-30; no server.tomcat.* or multipart limit in application*.properties
  Rule: CORE-ERR-02 Bound every external input where it is used [MUST, correctness]
  Why: a single large unauthenticated POST to /api/webhooks/razorpay allocates the whole body on the single backend instance before authentication.
  Path: POST /api/webhooks/razorpay (permitAll, SecurityConfig:205) -> String body converter reads everything -> HMAC at RazorpayWebhookProcessor:69-79 -> reject; memory spent before the reject.
  Evidence: Codex verifier V4 R1 CONFIRMED High (no byte filter found; only Tomcat's 2 MiB form limit applies to form data, not JSON/raw bodies). Covers 8 Sol findings. The authenticated payment subclaims are Medium on their own. Live ingress limits (nginx) unverified.
  Fix: count bytes on the stream before conversion (413 on overflow) and verify the HMAC over the bounded raw bytes.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F5 [High] [security] Order history and POS list endpoints take caller-controlled page sizes and unpaged ranges
  Issue: GET /api/orders and GET /check-history pass a raw size into PageRequest.of, outside Spring's 2000-row resolver cap; POS /checks?status=CLOSED, /kds and /takeaway-orders load unpaged.
  Where: OrderController.java:69-77, PosOrderController.java:71-93 and 231-294, TableCheckServiceImpl.java:141-190, PosOrderServiceImpl.java:354-382
  Rule: SB-API-03 Bound every collection endpoint [MUST, correctness]
  Why: a direct call with size=1000000 materialises the caller's or the shop's whole history in memory; the app itself asks for 20.
  Path: GET /api/orders?size=N -> OrderController builds PageRequest.of(page, N) -> OrderRepository query plus refund enrichment (OrderServiceImpl:195-203) -> full page in heap.
  Evidence: Codex verifier V4 R2 CONFIRMED High, R3 PARTIAL High (needs permission); customer history is Medium on its own because it needs a large history of the caller's own orders. Covers 5 Sol findings.
  Fix: clamp page size and index on both routes, bound the POS date range, page the check list and feeds.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F6 [High] [security] Guest and staff KOT submissions have no cap on lines, add-ons or total quantity per item
  Issue: guest and staff KOT requests accept any number of lines and add-ons; the 25 (guest) and 99 (staff) quantity caps apply per line, so repeated lines exceed the intended per-order total.
  Where: GuestSubmitOrderRequest.java:13-15, FireKotRequest.java:12-14, KotItemRequest.java:17-21, PosOrderServiceImpl.java:109-284 and 430-451, application.properties:92-97
  Rule: SB-API-03 Bound every collection endpoint [MUST, correctness]
  Why: one public guest request with thousands of lines does one add-on lookup per entry under the check lock; an untracked item can be ordered past the per-order cap.
  Path: POST /api/guest/orders (approved check) -> GuestOrderServiceImpl:63-82 -> check lock -> PosOrderServiceImpl prices every entry and saves cascaded lines.
  Evidence: Codex verifier V4 R4 CONFIRMED High; V2 R4 PARTIAL Medium for the per-line quantity part; counter sale already caps lines at 50 (CounterSaleQuoteRequest.java:14), so the pattern exists in the codebase. Covers 6 Sol findings plus Web guest F3.
  Fix: cap raw lines and add-ons before locking, batch option lookups, enforce an aggregate per-item quantity.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F7 [High] [security] Schedule checkout hashes unchecked decimal and id values before any validation
  Issue: the checkout fingerprint expands the submitted total with toPlainString and sorts every submitted id before cart lookup or price checks.
  Where: GroupKeys.java:30-39, ScheduleCheckoutWriter.java:45-73, ScheduleCheckoutRequest.java:17-33
  Rule: CORE-ERR-02 Bound every external input where it is used [MUST, correctness]
  Why: a compact exponent such as 1E+900000000 forces a huge allocation from a tiny authenticated request.
  Path: POST /api/schedule/checkout -> ScheduleCheckoutServiceImpl:44-48 -> fingerprint in GroupKeys:30-39 -> toPlainString allocates -> only then cart lock and membership checks.
  Evidence: Codex verifier V4 R7 CONFIRMED High; Jackson's numeric-token length cap leaves exponent magnitude open.
  Fix: validate magnitude, scale and id count before hashing; canonicalise the total as integer paise.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F8 [High] [security] A completed delivery still exposes the rider's live location to the customer
  Issue: the tracking read resolves the rider's latest sample by rider id, not by the delivery, so a later delivery's pings appear under an old delivery id.
  Where: DeliveryTrackingController.java:36 and 45, DeliveryServiceImpl.java:535-584
  Rule: SB-SEC-01 Check ownership of every id-addressable resource on the server [DEFAULT, security]
  Why: after a customer's order is delivered, the customer keeps seeing where that rider goes on other people's orders.
  Path: GET /api/deliveries/for-order/{orderId} (own order) -> GET /api/deliveries/{id}/location -> DeliveryServiceImpl:544-567 checks order ownership only, then reads the rider's latest cache entry -> coordinates of the rider's current job.
  Evidence: Codex verifier V6 R1 CONFIRMED High; no trackable-status check on the read.
  Fix: require a trackable delivery on the read and return only samples inside that delivery's assignment window.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F9 [Medium] [security] Phone numbers, emails and precise coordinates are written to logs
  Issue: the App logs login lookups with phone and email; cart failures log lat/lng taken from the request path; none is guarded by __DEV__.
  Where: Ninjasu_App features/auth services (login lookup logs), src/lib/fetchFn.ts:73-105, cart.service.ts:18-21 and 83-84
  Rule: RN-SEC-03 No tokens or personal data in logs [MUST, security]
  Why: phone, email and precise location land in device logs and any crash or log collector.
  Evidence: verifiers V5 (PII in logs, Medium) and V6 R7 CONFIRMED Medium (`console.warn` for 4xx, `console.error` for 5xx with the full path).
  Fix: log method, route template, status and error category; strip query strings and sanitise transport error text.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F10 [Medium] [security] Rider duty endpoints ignore the active device claim
  Issue: POST /api/rider/online records activeDeviceId, but location, accept, status and complete never compare it.
  Where: RiderAppController.java:56-62 and 98-134, RiderServiceImpl.java:75-88, DeliveryServiceImpl.java:153-198 and 494-506
  Rule: SB-SEC-01 Check ownership of every id-addressable resource on the server [DEFAULT, security]
  Why: a superseded session on an old device keeps working with a still-valid JWT.
  Evidence: Codex verifier V6 R2 CONFIRMED Medium; the shipped Rider app omits deviceId when going online (rider.service.ts:54-57), so the claim is weak today.
  Fix: bind each rider session to a verified device and enforce the claim at the duty endpoints.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F11 [Medium] [security] Out-of-scope ids answer with distinguishable errors
  Issue: delivery and POS routes look up by global id and check ownership after, and POS validation names foreign catalog items and add-ons in the error text.
  Where: DeliveryTrackingController.java:36-49, ShopDeliveryController.java:61-144, DeliveryServiceImpl.java:535-548, PosOrderServiceImpl.java:200-222 and 430-449, GlobalExceptionHandler.java:193-200
  Rule: SB-SEC-01 Check ownership of every id-addressable resource on the server [DEFAULT, security]
  Why: a caller who holds a foreign UUID can tell whether it exists and read its name or availability.
  Evidence: Codex verifiers V6 R3 and V2 R8 CONFIRMED Medium; the caller needs the UUID, which limits it.
  Fix: scope lookups to the caller or shop first and return one 404 for missing and inaccessible ids.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F12 [Medium] [security] Remaining authenticated inputs without caps (cart add-ons, cart lines, test push, route response, slot count)
  Issue: cart add-on array and distinct cart lines, /api/devices/test-push fan-out, the rider route response and per-area slot creation have no count or size bound.
  Where: AddToCartRequest.java:22-23, EatNowCartAdder.java:83-196, DeviceServiceImpl.java:32-87, Ninjasu_Rider_App fetchFn.ts:67-77 and decodePolyline.ts:4-20, ServiceAreaAdminServiceImpl.java:124-204
  Rule: CORE-ERR-02 Bound every external input where it is used [MUST, correctness]
  Why: each needs an authenticated or trusted caller or an abnormal upstream, so impact is memory or latency, not data.
  Evidence: Codex verifiers V4 R5, R6, R8 (PARTIAL or Medium) and V6 R12, R14 (Medium).
  Fix: cap the arrays and line counts under the cart lock, add a per-account test-push cooldown, bound route bytes and decoded points.
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: no | trigger: before opening signup beyond the pilot shops

LENS correctness (0 Critical, 6 High, 17 Medium, 0 Low)
F13 [High] [correctness] Concurrent POS voids credit stock twice
  Issue: voidOrder takes no order lock while updateStatus does, and Order has no @Version, so two voids both pass the status check and both credit stock.
  Where: PosOrderServiceImpl.java:322-344 (voidOrder) versus :295 (updateStatus uses orderRepository.lockByKey), entity/Order.java (no @Version)
  Rule: SB-JPA-06 Pessimistic locks only for a proven contention invariant, with a timeout [DEFAULT, correctness]
  Why: a double tap or two staff devices voiding one KOT doubles the restock, so inventory is overstated.
  Path: POST void on a nested or takeaway route from two devices -> both read status not VOID in separate transactions -> both write VOID and run the stock credit -> ledger credited twice.
  Evidence: traced by me (`Read` of PosOrderServiceImpl 295 and 322-344, `Grep @Version` in Order.java finds none); verifier V1 CONFIRMED High, not Critical (loss is stock count, not money).
  Fix: take the same state lock as updateStatus at the start of voidOrder, and make the credit conditional on the status transition.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: no

F14 [High] [correctness] KOT retries mint a fresh idempotency key (guest, staff, Web guest, App fireKot)
  Issue: guest orders get a new UUID per submission in the runner, the App sends a fresh key per fireKot call, and a missing header makes the backend generate one, so a retry after a lost response fires another ticket.
  Where: GuestOrderApprovalTxRunner.java:92-93, PosOrderController.java:107-119, Ninjasu_App features/pos/services/pos.service.ts:73-79 and utils/idempotency.ts:3-13, Ninjasu_Web guest CartSheet.tsx:35-48 and 93-105, guest.service.ts:226-232
  Rule: SB-API-01 Retried mutations are idempotent [MUST, correctness]
  Why: a kitchen prints the same order twice and stock is deducted twice when the first response is lost.
  Path: submit order -> server commits the KOT, response lost -> screen keeps the draft -> user taps again -> a new key is generated -> second order saved (Order.java:101-102 unique key sees two different keys).
  Evidence: Codex verifier V2 R3 and R5 and V6 R8 CONFIRMED High; the pending-state UI lock only covers the in-flight attempt. Covers Sol K-BILL-GUEST F1, K-ORDER F3, K-POS-KOT F3, K-APP-POS F1, K-WEB-GUEST F1.
  Fix: the client keeps one key per logical submission until the outcome is known; the backend rejects a blank key and replays the original result.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F15 [High] [correctness] Add-on create and Eat Now cart add claim the idempotency key after the write
  Issue: the add-on POST runs the insert, then deletes the row found by a second lookup (possibly the concurrent winner's fresh record); the Eat Now add mutates the cart and inserts the key last, so the loser fails instead of replaying.
  Where: IdempotencyServiceImpl.java:34-117, AddonGroupServiceImpl.java:203-229, CartServiceImpl.java:80-109, IdempotencyKey.java:8-18
  Rule: SB-API-01 Retried mutations are idempotent [MUST, correctness]
  Why: two same-key requests can double-create an add-on or turn a safe retry into an error.
  Path: two concurrent POST /api/cart/items with one key -> both miss the cache -> both mutate -> second key insert hits the unique constraint -> caller sees an error and the cart already changed.
  Evidence: Codex verifier V2 R9 CONFIRMED High; expired key rows also keep the unique key occupied.
  Fix: acquire the key atomically before the mutation and replay the winner's result.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F16 [High] [correctness] Concurrent Eat Now adds overwrite each other's quantity
  Issue: the Eat Now add uses an unlocked session lookup and an unversioned CartItem, so two adds save the same incremented quantity.
  Where: EatNowCartAdder.java:121-162, CartSessionServiceImpl.java:33-52, CartSessionRepository.java:22-31 (the locked lookup exists, unused), CartItem.java:44-45
  Rule: CORE-DS-10 An edit carries the version it was based on [MUST, correctness]
  Why: tapping + twice quickly can leave the cart one short; concurrent first adds can collide on cart creation.
  Path: two POST /api/cart/items (distinct keys) -> unlocked session lookup -> both read quantity q -> both save q+1.
  Evidence: Codex verifier V2 R10 CONFIRMED High.
  Fix: serialise adds per user, cart type and fulfilment under the existing locked lookup and re-read the line before incrementing.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no

F17 [High] [correctness] App cart snapshots commit out of order
  Issue: a focus or foreground GET can commit an older snapshot after a write, and two quantity changes on different rows can return full snapshots in reverse order.
  Where: Ninjasu_App useCart.ts:22-38 and 84-104, useCartMutations.ts:47-54 and 345-401, CartLineRow.tsx:61, store/useCartStore.ts
  Rule: REACT-FORM-02 Optimistic UI is reversible [MUST, correctness]
  Why: the cart briefly or permanently shows quantities the server no longer holds, which then feed checkout.
  Path: edit row A then row B -> two PATCH responses carry whole-cart snapshots -> the earlier response lands last and setCart overwrites the newer one.
  Evidence: Codex verifier V6 R5 CONFIRMED High (per-hook locks do not coordinate across rows; commitCartForPoint accepts same-point snapshots without age check).
  Fix: one cart-scoped coordinator that sequences writes and snapshot commits and invalidates earlier reads.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F18 [High] [correctness] Rider app HTTP requests have no application deadline
  Issue: the Rider fetchFn has no timeout or abort, so OTP confirm and the home deliveries GET can wait as long as the transport allows.
  Where: Ninjasu_Rider_App src/lib/fetchFn.ts:41-80, app/(auth)/verify.tsx:37-62, app/(rider)/home.tsx:65
  Rule: CORE-INT-03 Every network call has a hard timeout that is cleared when it settles [MUST, correctness]
  Why: a rider on a bad connection sees a spinner that never settles and cannot retry.
  Path: tap Confirm on OTP -> request hangs -> verify.tsx keeps the pending state until the promise settles -> no retry offered.
  Evidence: Codex verifier V6 R11 CONFIRMED High; the customer App's fetchFn has a GET timeout, the Rider copy does not (see F43).
  Fix: abortable deadline through body consumption and a retryable timeout error.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F19 [Medium] [correctness] App Eat Now add failure leaves the optimistic quantity applied
  Issue: addLocked applies the optimistic quantity for an existing line, but the catch clears only the pending-add entry.
  Where: Ninjasu_App src/features/cart/hooks/useCartMutations.ts:198 (applyOptimisticQuantity) and :219-222 (catch calls clearOptimisticAdd only); store/useCartStore.ts
  Rule: REACT-FORM-02 Optimistic UI is reversible [MUST, correctness]
  Why: a failed add of an item already in the cart shows a higher quantity than the server has.
  Evidence: traced by me with `Read` of useCartMutations.ts 178-224 and the store; verifier V5 confirmed Medium.
  Fix: roll back the optimistic quantity for the line in the catch path.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F20 [Medium] [correctness] A late 401 or 403 signs out a newer session (App and Rider)
  Issue: a delayed unauthorised response from an old request ends the current sign-in.
  Where: Ninjasu_App src/lib/fetchFn.ts:73-77 and checkout/cart handlers, Ninjasu_Rider_App fetchFn
  Rule: RN-NET-02 Handle 401 once, in the client, with one session-end path [MUST, correctness]
  Why: a user who logs out and in quickly is thrown out by the previous session's late response.
  Evidence: verifier V5 Medium (Sol K-APP-ORDERS F1, K-APP-NET-CART-p1 F2).
  Fix: compare the token that sent the request with the current token before ending the session.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F21 [Medium] [correctness] App write requests have no timeout
  Issue: checkout, cancel, cart writes and login have no deadline; GET has one.
  Where: Ninjasu_App src/lib/fetchFn.ts, src/lib/razorpay, features/payments services
  Rule: CORE-INT-03 Every network call has a hard timeout that is cleared when it settles [MUST, correctness]
  Why: a stalled payment request can strand checkout in a pending state.
  Evidence: verifier V5 Medium (Sol K-APP-NET-CART-p2 F1, p3 F1, K-APP-ORDERS F2). Writes need care because a timeout on a payment write is ambiguous, not failed (CORE-ERR-07).
  Fix: a deadline with a "check the order status" recovery for payment writes.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F22 [Medium] [correctness] Guest mutations act on check state loaded before the lock
  Issue: the guest order and call-staff paths load the check during session resolution and take the lock afterwards.
  Where: GuestOrderServiceImpl.java:62-65 and 180-197, TableCheckServiceImpl.java:247-283, GuestOrderApprovalTxRunner.java:77-93, TableCheck.java (no @Version)
  Rule: SB-JPA-02 Add @Version to entities that concurrent users update [MUST, correctness]
  Why: a settlement that commits between the read and the lock lets a KOT land on a closed check.
  Evidence: Codex verifier V2 R2 CONFIRMED Medium (needs settlement to commit in that window).
  Fix: read the check under the lock in the mutation transaction and re-check OPEN and approval.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F23 [Medium] [correctness] Voiding an untracked sale can credit a later tracked batch
  Issue: the void credit is not tied to the batch the sale drew from.
  Where: PosOrderServiceImpl.java void path and stock ledger (StockServiceImpl)
  Rule: CORE-ERR-06 Undo and delete are scoped to what the action created [MUST, correctness]
  Why: stock is overstated after a void of a sale made while the item was untracked.
  Evidence: verifier V1 PARTIAL Medium (Sol rated Critical; no money loss and a narrow precondition).
  Fix: record what the sale decremented and credit only that.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F24 [Medium] [correctness] An additive restock retry applies twice
  Issue: the restock request has no idempotency key.
  Where: StockServiceImpl / StockController restock path
  Rule: SB-API-01 Retried mutations are idempotent [MUST, correctness]
  Why: a retried restock doubles the added quantity.
  Evidence: verifier V1 PARTIAL Medium.
  Fix: take a client key per restock and replay.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F25 [Medium] [correctness] Reconciliation drops extra captured payments
  Issue: when reconcile finds more than one captured payment for an order it records one and leaves the extra charge unrefunded.
  Where: service/payment/capture reconciliation (K-PAY-CAPTURE p1 F3, p2 F3)
  Rule: CORE-DS-09 Money is computed on the server with exact decimals [MUST, correctness]
  Why: a customer can be charged twice and not refunded automatically.
  Evidence: verifier V3 confirmed Medium; not High because it needs a second capture of one order.
  Fix: refund or flag every captured payment beyond the first.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F26 [Medium] [correctness] Two checkouts can consume the same cart
  Issue: concurrent COD or online checkouts both claim the active cart.
  Where: K-ORDER F2 and K-PAY-CAPTURE p2 F2 (EatNowCheckout, OrderServiceImpl)
  Rule: SB-API-01 Retried mutations are idempotent [MUST, correctness]
  Why: two orders from one cart.
  Evidence: verifier V3 Medium (needs two checkouts in the same moment).
  Fix: claim the cart with a conditional update before creating the order.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F27 [Medium] [correctness] An ambiguous refund can be resent after the lease expires
  Issue: stale reconciliation resubmits a refund whose first attempt may have gone out.
  Where: service/refund (PaymentRefund*, RefundLifecycle*), K-PAY-WEBHOOK-REFUND p1 F1 and p2 F1
  Rule: CORE-INT-01 A side-effecting provider call that may have gone out is never retried automatically [MUST, correctness]
  Why: a double refund is real money.
  Evidence: verifier V3 Medium (needs lease expiry plus an ambiguous failure; the provider's own idempotency narrows it).
  Fix: look the refund up at the provider before any resend.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F28 [Medium] [correctness] Schedule checkout retry can create a second Razorpay order
  Issue: gateway order creation sits outside the retry guard.
  Where: ScheduleCheckoutServiceImpl / ScheduleCheckoutWriter (K-SCHED-CHECKOUT F1)
  Rule: SB-API-01 Retried mutations are idempotent [MUST, correctness]
  Why: the second order invalidates the usable first one.
  Evidence: verifier V3 Medium.
  Fix: persist the gateway order id before returning and reuse it on replay.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F29 [Medium] [correctness] A stale delivery transition can undo a committed staff cancellation
  Issue: ScheduleCancelServiceImpl sets the delivery status directly instead of going through DeliveryStatusWriter, and a stale rider transition can overwrite a cancel.
  Where: service/schedule/cancel/ScheduleCancelServiceImpl.java:274-278, DeliveryStatusWriter.java:35-40, DeliveryServiceImpl.java:643-651
  Rule: CORE-ARCH-01 One business operation lives in one service function that every entry point calls [MUST, structure]
  Why: two writers to one status column mean one of them skips the guard.
  Evidence: second writer traced by me (`Read` 274-278); verifier V3 Medium for the stale-transition race. Same root cause as Sonnet reuse BE-DELIVERY F1 (merged here).
  Fix: route the cancel through the status writer.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F30 [Medium] [correctness] Mapped column widths are not validated, so oversized input returns a 500
  Issue: rider vehicle registration (20), assignment phone (20), cancel reason (255), Eat Now idempotency key (64, 65 accepted) and staff KOT key reach the insert unchecked.
  Where: RiderRegisterRequest.java:17-18, AssignDeliveryRequest.java:27-28, CancelDeliveryRequest.java:9-10, PaymentServiceImpl.java:72-75, PosOrderController.java:107-119, GlobalExceptionHandler.java:337-345
  Rule: SB-VAL-02 Validate every @RequestBody with @Valid [MUST, correctness]
  Why: the insert fails and the caller sees a generic 500 instead of a 400.
  Evidence: Codex verifiers V4 R9 and R11 CONFIRMED Medium, V2 R6 Low; Schedule already has a 64-character guard (ScheduleCheckoutServiceImpl:43-48).
  Fix: @Size to the mapped widths and a field-level 400.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F31 [Medium] [correctness] Rider location ping accepts out-of-range coordinates
  Issue: the ping writes straight to the cache and DB while accept and route check finite/range.
  Where: RiderAppController.java:119-123, LocationPingRequest.java:14-20, DeliveryServiceImpl.java:494-529 and 588-591
  Rule: CORE-ERR-08 Parse numeric input strictly [MUST, correctness]
  Why: an invalid point is served to the customer as fresh and used in completion distance.
  Evidence: Codex verifier V4 R10 CONFIRMED Medium.
  Fix: apply the existing range helper before either write.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F32 [Medium] [correctness] Cart snapshots are shared across account transitions in the App
  Issue: a pending cart GET can repopulate the store after logout and the next account sees the old cart count.
  Where: Ninjasu_App CartBootstrap.tsx:13-25, useCart.ts:22-38 and 73-81, useCartStore.ts:87-97, CartBar.tsx:110-112
  Rule: RN-NET-02 Handle 401 once, in the client, with one session-end path [MUST, correctness]
  Why: one user's cart bar shows another's items on a shared phone.
  Evidence: verifier V6 R4 CONFIRMED Medium.
  Fix: scope cache and in-flight requests to a session generation.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F33 [Medium] [correctness] Web guest storage fallback can restore the previous table's token
  Issue: if durable storage fails, table A's token sits under an unscoped sessionStorage key and is restored under table B's QR.
  Where: Ninjasu_Web guestApiClient.ts:34-57 and 67-101, GuestOrderPage.tsx:76-121 and 167-169
  Rule: CORE-ERR-10 An unknown or empty case throws; it never becomes a plausible default [MUST, correctness]
  Why: an order placed at table B lands on table A's bill.
  Evidence: Codex verifier V6 R9 CONFIRMED Medium (needs storage failure).
  Fix: key both storage tiers by QR and verify the table server-side before migrating.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F34 [Medium] [correctness] Cart add retries are not idempotent when the key is missing or regenerated
  Issue: Schedule cart add accepts a blank key and increments again; the App Eat Now add creates a new key per retry.
  Where: CartController.java:35-44, ScheduleCartWriter.java:312-321, IdempotencyServiceImpl.java:34-35, Ninjasu_App useCartMutations.ts:209-222
  Rule: SB-API-01 Retried mutations are idempotent [MUST, correctness]
  Why: a retried add after a lost response adds a second unit.
  Evidence: Codex verifiers V2 R11 PARTIAL Medium and V6 R6 CONFIRMED Medium; the Schedule App sends and reuses a key (useScheduleAdd.ts:45-62).
  Fix: require a nonblank key on both paths and keep the key with an unresolved add.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F35 [Medium] [correctness] POS nested and takeaway routes ignore the parent check and order type
  Issue: status and void routes discard the check id and the takeaway routes pass no expected type.
  Where: PosOrderController.java:124-150 and 254-278, PosOrderServiceImpl.java:292-301 and 322-344
  Rule: SB-SEC-01 Check ownership of every id-addressable resource on the server [DEFAULT, security]
  Why: a staff caller with the permission can act on a same-shop order through the wrong route.
  Evidence: Codex verifier V2 R7 PARTIAL Medium (same shop, same permissions).
  Fix: require the nested check id and the expected type, 404 on mismatch.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: when the POS role model gets per-route permissions

LENS reuse (0 Critical, 13 High, 1 Medium, 0 Low)
F36 [High] [reuse] The business day and time zone have no single owner
  Issue: "Asia/Kolkata" is typed in 7 files, the business-day start hour 5 at 5 or more sites, and the Web shop app has three definitions of "a day".
  Where: "Asia/Kolkata" in 7 backend files (re-run by me with Grep); business-day default 5 typed at 5 or more sites (re-run); Ninjasu_Web History page versus Reports versus Floor use different day boundaries
  Rule: CORE-DS-07 Time and timezone logic lives in one shared helper that takes the zone [MUST, correctness]
  Why: reports, history and the live floor can disagree about which day an order belongs to, and a country change needs edits in 7 places.
  Path: a bill closed at 02:00 -> Reports groups it with the previous business day -> History filters by browser midnight -> the same bill appears on two different days.
  Evidence: `Grep "Asia/Kolkata"` over Ninjasu_Backend/src/main/java = 7 files; Sonnet WEB-POS-reuse F4 and BE-RESTAURANT-reuse F4, F6.
  Fix: one TimeZone and business-day helper per repo, fed from the shop or country setting.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F37 [High] [reuse] Stock-mode names are string literals at 27 sites while a StockMode enum exists unused
  Issue: the stock-mode policy is spelled as strings in 7 files.
  Where: 27 sites in 7 backend files (re-run by me with Grep); the StockMode enum is unused
  Rule: CORE-REUSE-05 One owner per policy value [MUST, structure]
  Why: a renamed or added mode is missed at some sites without a compile error.
  Path: add a stock mode -> enum compiles -> string comparisons at 27 sites silently treat it as unknown.
  Evidence: `Grep` for the literals counted 27 across 7 files (Sonnet reported 21 in 6 files for BE-RESTAURANT alone).
  Fix: use the enum at every site; enforce with a lint rule.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F38 [High] [reuse] Add-on validation exists in three copies
  Issue: PosOrderServiceImpl and ScheduleCartWriter each carry a copy of CartAddonValidator's rules.
  Where: PosOrderServiceImpl.java:430-451, ScheduleCartWriter.java:279-301, CartAddonValidator.java:47-71
  Rule: CORE-REUSE-02 Count the siblings before you copy [MUST, structure]
  Why: a fix to one copy (group membership, availability) leaves the others open; F11 and F15 already come from this area.
  Path: change the add-on rule in CartAddonValidator -> POS and Schedule keep the old rule -> a guest or Schedule order accepts an add-on Eat Now rejects.
  Evidence: Sonnet BE-ORDER-reuse F1 and BE-RESTAURANT-reuse F1 (counts not re-run); the three call sites are confirmed by the verifier's file:line traces in V2 R8 and V4 R5.
  Fix: one validator behind a small interface used by all three.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F39 [High] [reuse] Cart quantity rule, default cap and adder logic are duplicated
  Issue: the line-quantity rule and its default cap are defined in 5 places; EatNowCartAdder and ScheduleCartWriter are two copies of the add-a-line step; CartResponseAssembler and ScheduleCartViewBuilder copy the read helpers.
  Where: BE-ORDER cart services (5 default definitions), EatNowCartAdder.java:149-196, ScheduleCartWriter.java:312-321
  Rule: CORE-REUSE-05 One owner per policy value [MUST, structure]
  Why: a cap change needs 5 edits and one is missed.
  Path: raise the default cap in one file -> the other four keep the old value -> Eat Now and Schedule enforce different caps.
  Evidence: Sonnet BE-ORDER-reuse F2, F3, F10 (counts not re-run).
  Fix: one CartLimits owner and a shared line-add step.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F40 [High] [reuse] Refund and payment policy is copied: refund key, refund-gate, signature check, gateway error classifier
  Issue: the refund obligation key is spelled out beside its owner; ManualRefundAccess repeats the area-manager refund gate; there are two implementations of the Razorpay checkout signature check; PaymentGatewayException and RefundGatewayException duplicate the failure classifier.
  Where: BE-ORDER service/refund and service/payment (Sonnet F4 to F8)
  Rule: CORE-REUSE-05 One owner per policy value [MUST, structure]
  Why: money and access code that must change together can drift apart; two signature checks is security-relevant code.
  Path: tighten the signature check in one place -> the second checker still accepts the old form.
  Evidence: Sonnet BE-ORDER-reuse F4 to F8 (counts not re-run); GroupRefundMath tail 29 lines.
  Fix: one signature verifier, one key builder, one gate method, one classifier.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F41 [High] [reuse] Operational limits are defined more than once and enforced at one site
  Issue: the idempotency-key length limit is defined in 3 places and checked at only one of the two staff entry points; the 120 s stale-payment grace window is a named constant and a bare literal.
  Where: idempotency length in CounterSaleController.java:68, Order.java:101-102 and a third site; 120 s in two BE-SCHEDULE classes (re-run by me: 2 definitions)
  Rule: CORE-REUSE-05 One owner per policy value [MUST, structure]
  Why: the missing check at fireKot is F30 and the oversized key 500; the grace window can diverge between sweep and settle.
  Path: change the grace window constant -> the literal site keeps 120 s -> stale payments are swept at two different times.
  Evidence: `Grep` for the 120 s literal found 2 definitions; Sonnet BE-RESTAURANT-reuse F5, BE-SCHEDULE-reuse F1.
  Fix: one limits class referenced from the entity, DTOs and services.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no

F42 [High] [reuse] The close-the-check flow is written twice (recordPayment and writeOffCheck)
  Issue: both methods repeat the lock-and-OPEN guard and the closing steps.
  Where: TableCheckServiceImpl / BillServiceImpl recordPayment and writeOffCheck
  Rule: CORE-ARCH-01 One business operation lives in one service function that every entry point calls [MUST, structure]
  Why: a fix to settlement (F22 is in this area) must be applied twice.
  Path: add a closing step to recordPayment -> writeOffCheck omits it -> written-off checks leave stock or audit incomplete.
  Evidence: Sonnet BE-RESTAURANT-reuse F2 (not re-run).
  Fix: extract one closeCheck with the differences passed as parameters.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F43 [High] [reuse] The HTTP client is forked: App addToCart and placeOrder bypass fetchFn, and the Rider fetchFn is a stale fork
  Issue: two App calls re-implement the request without the stale-token guard or safe body parse; the Rider copy lacks the fixed 401 race, GET timeout and friendly errors.
  Where: Ninjasu_App cart.service.ts and orders.service.ts, Ninjasu_Rider_App src/lib/fetchFn.ts
  Rule: RN-NET-01 All HTTP goes through the single client [MUST, structure]
  Why: F18 and F20 are both consequences of the fork.
  Path: fix the 401 race in the App fetchFn -> the Rider app and the two bypass calls keep the bug.
  Evidence: Sonnet APP-CUSTOMER-reuse F1 and RIDER-reuse F1 (not re-run).
  Fix: route the two calls through fetchFn; share one client between App and Rider (or copy by a script with a drift check).
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F44 [High] [reuse] Razorpay sheet options are built twice and the Eat Now copy skips the shared builder
  Issue: the Eat Now checkout builds its own options and bypasses the unavailable-module handling.
  Where: Ninjasu_App features/payments and cart checkout
  Rule: CORE-REUSE-02 Count the siblings before you copy [MUST, structure]
  Why: payment sheet behaviour (module missing, prefill, theme) differs between Eat Now and Schedule.
  Path: change an option in the shared builder -> Eat Now ignores it.
  Evidence: Sonnet APP-CUSTOMER-reuse F2 (not re-run).
  Fix: Eat Now uses the shared builder.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F45 [High] [reuse] The Web bill is rendered by two parallel implementations that already print differently
  Issue: the on-screen bill dialog and the print HTML are separate renderers; amounts differ (₹12500.50 on paper versus ₹12,500.50 on screen).
  Where: Ninjasu_Web src/features/shop/components/pos bill dialog and print code
  Rule: CORE-REUSE-05 One owner per policy value [MUST, structure]
  Why: a customer-facing receipt formats money differently from the screen the cashier checked.
  Path: cashier checks the screen total -> prints -> the paper formats the same amount differently.
  Evidence: Sonnet WEB-POS-reuse F1 (not re-run).
  Fix: one bill view model and one money formatter used by both.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F46 [High] [reuse] Web staff POS and guest app copy the menu types, draft-cart helpers and kitchen line block
  Issue: both apps carry their own menu tree types and draft helpers; the line-item block, age-colour map and thumbnail fallback are copied across three kitchen and counter screens.
  Where: Ninjasu_Web src/features/shop/components/pos and src/features/guest
  Rule: CORE-REUSE-04 In a monorepo, shared code lives in a shared package [MUST, structure]
  Why: a menu or add-on field change must be made in two apps; F33 and F14 live in the guest copy.
  Path: add a field to the shared menu DTO -> the guest copy of the type does not get it.
  Evidence: Sonnet WEB-POS-reuse F2, F3 (not re-run).
  Fix: move the shared types and helpers to src/shared.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F47 [High] [reuse] App hooks and rows are copied: the Schedule groups hooks and the POS order-line row
  Issue: useScheduleGroups and useScheduleGroupDetail are one request, silent-poll and owner-gate state machine written twice; the order-line row is copied between the kitchen board and the check screen.
  Where: Ninjasu_App src/features/schedule hooks and src/features/pos components
  Rule: CORE-REUSE-02 Count the siblings before you copy [MUST, structure]
  Why: polling and owner-gate fixes must be made twice.
  Path: fix the poll cleanup in one hook -> the other keeps the leak.
  Evidence: Sonnet APP-CUSTOMER-reuse F3, APP-RESTAURANT-reuse F1 (not re-run).
  Fix: one parametrised hook and one shared row component.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F48 [High] [reuse] The Rider delivery and hand-over code length is defined in two screens
  Issue: the code-length policy value is typed independently in two Rider screens.
  Where: Ninjasu_Rider_App delivery and handover screens
  Rule: CORE-REUSE-05 One owner per policy value [MUST, structure]
  Why: the backend owns the length; two client copies drift from it and from each other.
  Path: backend changes the code length -> one screen is updated, the other rejects valid codes.
  Evidence: Sonnet RIDER-reuse F2 (not re-run).
  Fix: one constant taken from the backend contract.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F49 [Medium] [reuse] The success response envelope is built by hand in controllers, with private ok() helpers
  Issue: 14 controllers define a private ok() helper that builds the ApiResponse envelope.
  Where: 14 controller files (re-run by me with Grep on the ok() helper signature); 74 controller files mention ApiResponse (660 occurrences)
  Rule: CORE-REUSE-01 Search by mechanism before writing anything new [MUST, structure]
  Why: the envelope is a contract; a change to its shape needs many edits.
  Evidence: `Grep` of the ok() helper = 14 files (Sonnet said 17 controllers and 231 hand-built envelopes in 67 files; my pattern did not reproduce 231, so I graded this Medium).
  Fix: one shared ApiResponses helper.
  Trade-off: DEFER | effort L (inferred) | delay stable | needs your decision: no | trigger: next change to the envelope shape

LENS tests (0 Critical, 0 High, 8 Medium, 0 Low)
F50 [Medium] [tests] No route-level security tests for order, payment, shop-order, admin-order, webhook, guest, POS and stock routes
  Issue: no test proves a 401 or 403 on these route families.
  Where: BE-ORDER and BE-RESTAURANT controllers (Sonnet BE-ORDER-tests F1, BE-RESTAURANT-tests F1)
  Rule: SB-TEST-01 Test the negatives: 401, 403, ownership denial, role escalation [MUST, tests]
  Why: F1, F3 and F8 are all missing-gate defects a negative test would catch.
  Evidence: Sonnet read src/test/java for 5 controller families (order, payment, shop-order, admin-order, webhook) plus 3 restaurant families and found 0 denial tests (not re-run).
  Fix: add a parametrised route-security test per family.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F51 [Medium] [tests] Service-level role, permission and ownership gates are never proven to deny
  Issue: POS services, guest approval, delivery services and cross-shop item and add-on ownership have no firing-refusal test.
  Where: PosOrderServiceImpl, GuestOrderServiceImpl, DeliveryServiceImpl (Sonnet BE-RESTAURANT-tests F2 to F4, BE-ORDER-tests F2, BE-DELIVERY-tests F1)
  Rule: SB-TEST-01 Test the negatives: 401, 403, ownership denial, role escalation [MUST, tests]
  Why: F11 and F35 sit in this code.
  Evidence: Sonnet found 0 firing-refusal tests across 5 gates (POS, guest approval, delivery, cross-shop item, cross-shop add-on); not re-run.
  Fix: one denial test per gate, reusing sibling fixtures.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F52 [Medium] [tests] AddressSearchServiceImpl SSRF host allowlist, URL parsing and error mapping are untested
  Issue: a public endpoint with an outbound call has no test of its allowlist.
  Where: AddressSearchServiceImpl, AddressSearchController
  Rule: SB-TEST-01 Test the negatives: 401, 403, ownership denial, role escalation [MUST, tests]
  Why: a regression would open outbound requests from the server.
  Evidence: Sonnet BE-ORDER-tests F3 (not re-run).
  Fix: tests for allowed host, redirect and private-address cases.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

F53 [Medium] [tests] Order cancel and decline compare-and-set and group-member filters are verified by annotation text
  Issue: existing tests read annotation text rather than run the query.
  Where: order repository CAS tests (Sonnet BE-ORDER-tests F4)
  Rule: TEST-DB-06 Real-database tests for what a mock cannot prove [MUST, tests]
  Why: a changed predicate would pass.
  Evidence: Sonnet counted 2 tests that read annotation text instead of running the query (not re-run).
  Fix: run against PostgreSQL via the existing EmbeddedPostgresJpaTest.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no

F54 [Medium] [tests] Schedule hold, stock-ledger and slot-capacity SQL never runs against PostgreSQL, and the checkout success path is not asserted
  Issue: locking and SQL are only unit-tested with mocks; the stock hold list is not asserted.
  Where: BE-SCHEDULE (Sonnet BE-SCHEDULE-tests F1, F2)
  Rule: TEST-DB-06 Real-database tests for what a mock cannot prove [MUST, tests]
  Why: F28 and the hold logic depend on SQL behaviour.
  Evidence: Sonnet found 0 PostgreSQL-backed tests for the 3 hold, ledger and capacity paths (not re-run).
  Fix: PostgreSQL tests for the hold and ledger paths.
  Trade-off: SCHEDULE | effort L (inferred) | delay compounds | needs your decision: no

F55 [Medium] [tests] The whole App POS feature has zero tests
  Issue: permission matrix, KOT draft and pricing logic and the fireKot service are untested.
  Where: Ninjasu_App src/features/pos
  Rule: REACT-TEST-01 E2E-test auth boundaries, routing and the critical journeys [MUST, tests]
  Why: F14 is in pos.service.ts.
  Evidence: Sonnet APP-RESTAURANT-tests F1 (not re-run).
  Fix: unit tests for the pure logic first, then a Maestro flow.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F56 [Medium] [tests] The Eat Now cart write layer has no behaviour test
  Issue: the 454-line useCartMutations hook, including the add-failure rollback, is untested.
  Where: Ninjasu_App src/features/cart/hooks/useCartMutations.ts
  Rule: REACT-TEST-01 E2E-test auth boundaries, routing and the critical journeys [MUST, tests]
  Why: F17, F19 and F34 are in this hook.
  Evidence: Sonnet APP-CUSTOMER-tests F1; I traced the rollback gap F19 in the same hook.
  Fix: hook tests for add, failure, out-of-order response and retry.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

F57 [Medium] [tests] The Web shop test suite never gates a merge and the only POS end-to-end test is stale
  Issue: there is no test script, no CI test step, and the captain-ordering Playwright test is stale against the counter-sale flow.
  Where: Ninjasu_Web package.json, CI workflow, tests/ (Sonnet WEB-POS-tests F1, F2)
  Rule: CORE-VERIFY-04 A test must be able to fail [MUST, tests]
  Why: Web main auto-deploys, so a broken POS reaches production unchecked.
  Evidence: Sonnet found 0 CI test steps and 1 stale e2e spec (not re-run).
  Fix: add a test script and a CI step; repair or delete the stale e2e.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: yes

Coverage table: unit -> lenses that read it (files read counts from each lens's "FILES I READ")
  BE-ORDER (102 files, 10.6k lines) -> reuse (sonnet), tests (sonnet), correctness and security (sol, in chunks K-PAY-CAPTURE, K-PAY-WEBHOOK-REFUND, K-CART, K-ORDER)
  BE-RESTAURANT (20 files, 4.1k lines) -> reuse, tests, correctness, security (chunks K-POS-KOT, K-BILL-GUEST)
  BE-SCHEDULE (171 files, 13.4k lines) -> reuse, tests; correctness and security only for chunks K-SCHED-CHECKOUT and K-SCHED-CORE
  BE-DELIVERY (13 files, 2k lines) -> reuse, tests, correctness, security (chunk K-DELIVERY)
  APP-CUSTOMER (125 files, 12.5k lines) -> reuse, tests; correctness and security for chunks K-APP-NET-CART (p1 to p3) and K-APP-ORDERS
  APP-SCHEDULE (97 files, 8.8k lines) -> reuse, tests only
  APP-RESTAURANT (21 files, 4.7k lines) -> reuse, tests; correctness chunk K-APP-POS
  WEB-GUEST (17 files, 2.4k lines) -> reuse, tests; correctness and security chunk K-WEB-GUEST
  WEB-POS (86 files, 10.9k lines) -> reuse, tests only
  RIDER (41 files, 4.1k lines) -> reuse, tests; correctness and security chunks K-RIDER p1 and p2
Files no lens read: BE-SCHEDULE files outside K-SCHED-CHECKOUT and K-SCHED-CORE got no correctness or security pass; APP-SCHEDULE and WEB-POS got no correctness or security pass; Sol chunks K-APP-NET-CART-p2 security, K-APP-NET-CART-p3 correctness, K-RIDER-p2 correctness and K-PAY-WEBHOOK-REFUND-p2 correctness were rejected by the envelope check on the first run and remain leads (K-PAY-CAPTURE-p1 correctness and K-SCHED-CHECKOUT security were re-run and accepted).
Coverage gaps: Ninjasu_Backend and Ninjasu_Rider_App have no resolvable typescript package for the testhealth script, which caps their grade at A- on tests; Web and App scorecards ran fully. Sol ran at low effort, so a correctness or security class it did not report is not proven absent. Only the ordering-journey and restaurant-side units were reviewed (about 74k lines); admin, purchasing, reports, auth and search modules were not.
Could not run: backend and App test suites, any database or deployment check (production state of F1, F2 and F3 is unverified), device checks, `/gcp judge` structure, sql, performance, ui and conventions lenses (not requested), the /crew ledger (its commands wrote nothing), Hydrogen (not used).
Exempted (not graded): none.
Suggestions (CONSIDER, never graded): add one retry-safety test pattern (same key twice returns the same result) and reuse it across F14, F15, F34; run a Codex pass at medium effort on the Schedule and Rider units that got no correctness or security pass.
To reach C+ on correctness and security: fix F1 and the six High root causes in each lens and bring the Medium count under 6 per lens. To reach B on reuse: give the 13 High policy and duplication findings a single owner each. To reach B+ on tests: close the 8 Mediums (F50 to F57) to under 6.
Noticed but not changed: no code was changed in this run. Feedback note for this run: feedback/2026-12-07-Food-Ninja-project.md (see the section "Noticed" in it). Stop hook asked about code_map.md repeatedly; no map update was needed.
Decisions for you:
  F2 - options: (a) rotate the AWS key, untrack the file and rewrite git history; (b) rotate and untrack only (history keeps the old, now dead, key); (c) leave the key and only untrack; recommended: (b), with (a) only if the repo was ever public or shared outside the team
  F3 - options: (a) treat as Critical (an unauthenticated account change and profile read) and fix before anything else; (b) keep High and fix this phase; recommended: (a) if /riders/signup is reachable in production, because the profile read is a data leak; confirm deployment first
  F57 - options: (a) add a CI test step that blocks merge now; (b) add it as a non-blocking report first, then block after the stale e2e is repaired; recommended: (b)
Trade-off summary: DO NOW 4 | SCHEDULE 50 | DEFER 3 | SKIP 0
Low not triaged: 11 (7 Lows from verifier V3, 1 from V2, 2 from V6, 1 from the Sonnet voidMember copy); 81 Sonnet Lows and 136 Sonnet Mediums and Sol's non-High findings were saved in out/ and not itemised here
