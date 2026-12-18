JUDGE quick - Ninjasu_Backend, hardening batch (31+3 commits ahead of origin/feature/hardening) - 2026-12-08
EVIDENCE: base 5303e2f9cf0f9a15c97cba95cb78adf04dc48b61 head 91ad6818160f630fbe28a7632bd7247cd3f11a37 | scope branch | rulebook 2026-11-17 | selftest pass | lenses run: reuse, structure, conventions | forced: none | models: all claude | author: this session? yes (Claude wrote the batch; run /gcp judge full, and deep before any merge to main)
Scope hint: CHANGED 129 source files in 13 modules (service 43 main + 51 test, dto 9, repository 7, controller 6, entity 5, job 2, util 1); no FEATURE REVIEW or SHARED CONTRACT line printed.
GRADE: C provisional (quick)        lowest lens: reuse C
Lens grades: reuse C | structure C+ | conventions B-     Skipped: correctness, sql, security, tests, performance (not part of quick)     Not run: those five lenses; this grade is not the pre-push grade
Grade arithmetic (rubric roll-up): reuse = 1 High + 9 Medium (6 Medium count as 1 High) = 2 High = C. structure = 5 Medium = C+. conventions = 2 Medium + 12 Low (counts as 2 Medium) = 4 Medium = B-.

LENS reuse (1 High, 9 Medium, 0 Low)
F1 [High] [reuse] The external-refund obligation key is spelled inline in two places, and the group extra-capture key in a third
  Issue: the batch made RefundRows the one owner of obligation keys (F40) but left three spellings outside it. The webhook looks a row up by one string and RefundRows creates it with another.
  Where: service/refund/RefundWebhookHandler.java:136 (lookup) against service/refund/RefundRows.java:118 (create) and :124 (group variant); service/refund/group/ExtraCaptureRefundServiceImpl.java:39 builds `paymentId + ":" + ORPHAN_CAPTURE + ":group:" + groupId` inline while the order variant uses RefundRows.orderObligationKey (ExtraCaptureOrderRefundServiceImpl.java:61).
  Rule: CORE-REUSE-05 One owner per policy value [DEFAULT, reuse]; the javadoc at RefundRows.java:68 ("the idempotency lookup and the row creation both use it") is false for EXTERNAL keys (CORE-VERIFY-01 claim check).
  Why: the unique index ux_payment_refunds_obligation guards only the creation key. If either spelling is edited alone, the lookup misses and a redelivered refund.processed inserts a second EXTERNAL row.
  Path: Razorpay refund.processed webhook -> RefundWebhookHandler.recordExternal (:126-146) builds key A at :136 and asks findByObligationKeyAndStatusNot; RefundRows.external writes key B at :118. After an edit to one of them, a redelivery finds no row, saves a second PaymentRefund and runs state.applyProcessed again, so the refunded amount is counted twice. Today both strings are equal (read at both lines), so this is a latent defect, not a live one.
  Evidence: I re-read both sites: `grep -rn '":EXTERNAL-\|":group:\|":MANUAL:' src/main` shows the 3 inline spellings at RefundWebhookHandler:136, RefundRows:118 and :124, plus ExtraCaptureRefundServiceImpl:39.
  Fix: add RefundRows.externalObligationKey(paymentId, gatewayRefundId, orderId) and an external group variant, a group extra-capture key beside groupObligationKey, and use them at the 4 sites (about 10 lines).
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: no
F2 [Medium] [reuse] TableCheckLocks.lockFresh was adopted at 3 sites; 7 inline copies of the same lock-and-throw remain
  Issue: the new owner does the row lock plus a refresh under the lock; seven older sites still lock and throw by hand.
  Where: service/impl/TableCheckServiceImpl.java:238, :299, :326, :355, :374; GuestOrderApprovalTxRunner.java:47 (the same file calls lockFresh at :82); PosOrderServiceImpl.java:384.
  Rule: CORE-REUSE-02 Never add copy N+1 [DEFAULT, reuse]; CORE-ARCH-01 [MUST] is cited by the lens for the stale-read fix missing from the inline sites (not traced here).
  Why: the F22/F26 stale-read fix lives only in lockFresh; the other sites can read a stale entity if it was loaded earlier in the same persistence context.
  Evidence: `grep -rn findByIdAndShopIdForUpdate src/main` lists 9 lines: the repository declaration, TableCheckLocks:22 and the 7 inline callers above (I re-ran it).
  Fix: add TableCheckLocks.lock(checkId, shopId) without refresh and move the 7 sites onto the two methods.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F3 [Medium] [reuse] The idempotency-row retention is tied to the TTL only by a comment
  Issue: IdempotencyKeyCleanupJob.RETENTION_MILLIS (1 hour) must stay longer than IdempotencyService.TTL_MILLIS (5 minutes), but nothing enforces it.
  Where: job/IdempotencyKeyCleanupJob.java:20.
  Rule: CORE-REUSE-05 One owner per policy value [DEFAULT, reuse]
  Why: if the TTL is raised past 1 hour, rows are deleted while still replayable and keyed retries run twice.
  Evidence: lens read of both constants; not re-run by me (`grep -n "RETENTION_MILLIS\|TTL_MILLIS" src/main -r`).
  Fix: `RETENTION_MILLIS = 12 * IdempotencyService.TTL_MILLIS`, or a test asserting retention > TTL.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F4 [Medium] [reuse] The "live cart statuses" list is written 6 times and the batch added copy 6
  Issue: `List.of(ACTIVE, LOCKED)` is repeated; the new copy in ScheduleCheckoutServiceImpl uses fully qualified names.
  Where: CartSessionServiceImpl.java:27, ScheduleCartWriter.java:80 (both a constant named ACTIVE_OR_LOCKED), ScheduleCheckoutServiceImpl.java:61-62, ScheduleCheckoutWriter.java:50, GroupPaymentSettlement.java:199 and :207.
  Rule: CORE-REUSE-02 Never add copy N+1 [DEFAULT, reuse]; CORE-REUSE-05
  Why: a new live status (for example a payment-pending state) must be added at 6 sites; a missed one lets a second cart open beside a live one.
  Evidence: `grep -rnE 'CartSessionStatus\.ACTIVE, *(com\.example\.ninja\.entity\.)?CartSessionStatus\.LOCKED' src/main` returns 6 lines (I re-ran it); 5 at base.
  Fix: CartSessionStatus.LIVE (or one repository default method) and migrate the 6 sites.
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: yes | trigger: when a cart status is added or one of these queries changes
F5 [Medium] [reuse] CartLimits owns the cap and the bounds only partly (F39)
  Issue: "minOrderQty null means 1" is still written outside CartLimits, without its Math.max(1, ...) clamp, so the copies can disagree.
  Where: ScheduleCustomerMenuAssembler.java:105 and :159, ScheduleDishWriter.java:234, ScheduleMenuViewAssembler.java:60, MenuItemServiceImpl.java:603; the pair `CartLimits.minQty(item)` / `stockLedgerService.maxQuantity(item)` at CartServiceImpl.java:214-215 and CartResponseAssembler.java:171-172; addon-id extraction plus deriveCartKey in EatNowCartAdder.java:75-87 and ScheduleCartWriter.java:148-152.
  Rule: CORE-REUSE-05 One owner per policy value [DEFAULT, reuse]
  Why: the batch plan already lists "F39 read-helpers" as deferred, so this is that deferred item seen again, not new scope.
  Evidence: lens: `grep -rn 'getMinOrderQty() == null\|getMinOrderQty() != null' src/main` returns 7 hits outside CartLimits; not re-run by me.
  Fix: CartLimits.minQty(Integer) for the 5 readers; CartLimits.lineBounds(item, ledger) for the pair.
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: no | trigger: already on the post-merge list (F39 read-helpers)
F6 [Medium] [reuse] EatNowCartAdder.lockedSession is a new copy of ScheduleCartWriter.lockedSession
  Issue: both do lock lookup, else create in a separate transaction, catch DataIntegrityViolationException, reload, else IllegalStateException; only finder, creator and log text differ.
  Where: EatNowCartAdder.java:138-150 against ScheduleCartWriter.java:188-199 (exists at base).
  Rule: CORE-REUSE-02 Never add copy N+1 [DEFAULT, reuse]
  Why: F16 copied the first-add race handling in the same batch that extracted CartLineWriter; a fix to the race now needs two edits.
  Evidence: lens: `grep -n 'first-add race' src/main/java/com/example/ninja/service/impl/*.java` returns 4 lines in 2 files (2 at base); not re-run by me.
  Fix: CartSessionService.lockOrCreate(Supplier finder, Runnable creator, String what).
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F7 [Medium] [reuse] After AddonRules.refusal, the exception translation and the required-group message are written 3 times
  Issue: Eat Now and Schedule translate the same refusals with the same wording in separate code.
  Where: CartAddonValidator.java:57-67 and :101, ScheduleCartWriter.java:279-291 and :297, PosOrderServiceImpl.java:514-521 and :537 (POS differs on purpose: a 404 so staff cannot probe other items' add-ons).
  Rule: CORE-STRUCT-09 A message used in 3 or more files is one constant [DEFAULT, structure]; CORE-REUSE-05
  Why: the Eat Now and Schedule wording can drift apart.
  Evidence: lens read; the text "Required option group '...' must have a selection" is in 3 files; not re-run by me.
  Fix: AddonRules.requireAllowed(addon, linked, alsoUnavailable, notAvailableMessage) that throws; POS keeps its own mapping.
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: no | trigger: when the add-on refusal wording is next changed
F8 [Medium] [reuse] IdempotencyKeys.scoped is a further SHA-256-to-hex helper
  Issue: it copies IdempotencyServiceImpl.hashRequest including the `String.format("%02x")` loop while other sites use HexFormat.
  Where: util/IdempotencyKeys.java:33-43 against IdempotencyServiceImpl.java:114-125; 8 files in src/main call MessageDigest SHA-256 (GuestSessionServiceImpl, IdempotencyServiceImpl, ManualRefundHash, GroupKeys, ScheduleCartVersion, ScheduleTicketIssueHash, IdempotencyKeys and one more).
  Rule: CORE-REUSE-02 Never add copy N+1 [DEFAULT, reuse]
  Why: at 3 or more copies the rule says extract first; the batch added one.
  Evidence: `grep -rln 'MessageDigest.getInstance("SHA-256")' src/main | wc -l` = 8 (I re-ran it; the lens counted 10 call sites in 8 files at HEAD against 9 sites in 7 files at base).
  Fix: util/Sha256.hex(String) on HexFormat; migrate the 8 files.
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: yes | trigger: before a ninth copy, or when a hash format changes
F9 [Medium] [reuse] IdempotencyKeyRepository.lockForTransaction duplicates OrderRepository.lockByKey
  Issue: both run `pg_advisory_xact_lock(hashtextextended(:k, 0))`; the new copy has no key prefix, so two lock families share one hash space without a naming rule.
  Where: repository/IdempotencyKeyRepository.java:27-29 against repository/OrderRepository.java:69-71; a third variant at ScheduleCheckoutWriter.java:119.
  Rule: CORE-REUSE-01 Search by mechanism before writing anything new [DEFAULT, reuse]
  Why: a prefix collision between lock families would serialize unrelated requests; today the callers already use prefixes for lockByKey.
  Evidence: lens: `grep -rn pg_advisory src/main` returns 3 queries; not re-run by me.
  Fix: one advisory-lock method with prefixed names ("idem:" + key); delete lockForTransaction.
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: no | trigger: when an advisory lock is next added
F10 [Medium] [reuse] The F30 request caps copy the column widths without a link
  Issue: @Size literals on rider and cancel DTOs repeat the entity column lengths; the key width, by contrast, got a real owner (IdempotencyKeys.MAX_LENGTH).
  Where: AssignDeliveryRequest (100, 20), RiderRegisterRequest (30, 20), CancelDeliveryRequest (255) against Delivery.java:47, :50, :66 and Rider.java:51, :54.
  Rule: CORE-REUSE-05 One owner per policy value [DEFAULT, reuse]
  Why: RiderRequestWidthValidationTest pins the literals to numbers typed in the test, so a column change leaves the DTO cap stale and an oversize value returns as a 500.
  Evidence: lens read of 5 @Size declarations and 1 test; not re-run by me.
  Fix: constants shared by @Column and @Size, or a test that reads @Column.length reflectively.
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: no | trigger: when a rider or delivery column width changes

LENS structure (0 High, 5 Medium, 0 Low)
F11 [Medium] [structure] service/impl holds 102 files and the batch added 4
  Issue: AddonRules, CartLimits, CartLineWriter and TableCheckLocks went into an already crowded folder.
  Where: service/impl (102 files, 59 named *ServiceImpl; prefixes Schedule 18, Commission 9, Cart 8).
  Rule: CORE-STRUCT-10 A folder past about 12 files is a split signal [DEFAULT, structure]
  Why: sub-packages already exist for refund, payment and schedule; cart and POS-check code has none.
  Evidence: lens: `ls src/main/java/com/example/ninja/service/impl | wc -l` = 102; not re-run by me.
  Fix: service/cart/ (CartLimits, CartLineWriter, AddonRules, EatNowCartAdder, CartAddonValidator) and service/pos/ (TableCheckLocks and the check services).
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: yes | trigger: when the next file is added to service/impl, or at the next cart refactor
F12 [Medium] [structure] Files over the 400-line fail limit that the diff touched, two of them grown
  Issue: DeliveryServiceImpl 856 -> 858 and PosOrderServiceImpl 539 -> 540 grew; MenuItemServiceImpl 691 and TableCheckServiceImpl 526 -> 501 did not grow. Held at Medium because the growth is 1 to 2 lines and no failure path exists (rubric rule 6; the anchor alone would say High).
  Where: those four files; long functions inside them: PosOrderServiceImpl.prepareLines 140 lines (:203), DeliveryServiceImpl.acceptDelivery 104 (:155), both untouched by the diff.
  Rule: CORE-STRUCT-01 File size limits [DEFAULT, structure]; CORE-STRUCT-02 [DEFAULT]
  Why: every fix to delivery or POS lands in the same two large files.
  Evidence: lens measurement with its own brace counter (smells.txt printed no Java function lengths); sizes from `wc -l` base and HEAD per the lens; not re-run by me.
  Fix: extract steps from prepareLines, acceptDelivery and getFullMenu.
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: yes | trigger: when delivery or POS order code is next changed
F13 [Medium] [structure] GuestOrderServiceImpl grew from 225 to 261 lines, past the 250 warn limit
  Issue: replayOf and payloadOf were added to a class that already mixes check status, call-staff and ordering.
  Where: service/impl/GuestOrderServiceImpl.java:115-140.
  Rule: CORE-STRUCT-01 [DEFAULT, structure]; CORE-STRUCT-03 One job per file [DEFAULT]
  Why: the replay rule now sits beside three unrelated jobs.
  Evidence: lens: line counts 225 -> 261; I read replayOf and payloadOf at :115-140.
  Fix: move the replay logic to a GuestOrderReplay class that also owns requireSameKot use.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no
F14 [Medium] [structure] Entities now depend on util
  Issue: entity/Order.java:101 and entity/IdempotencyKey.java:20 import com.example.ninja.util.IdempotencyKeys (which imports the exception package).
  Where: those two files.
  Rule: CORE-STRUCT-04 Mechanical layer guard / layer direction [DEFAULT, structure]
  Why: the data layer should not depend on helpers that depend on exceptions; the next entity importing util makes it a pattern.
  Evidence: lens: `grep -rln 'com.example.ninja.util\|com.example.ninja.service' src/main/java/com/example/ninja/entity` returns only these 2 files.
  Fix: put MAX_LENGTH in the entity package (for example entity/KeyWidths) and let util read it.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F15 [Medium] [structure] No mechanical guard for layering, size or duplication
  Issue: no ArchUnit, checkstyle, PMD or duplicate detector in the build.
  Where: pom.xml.
  Rule: CORE-STRUCT-04 Mechanical enforcement [DEFAULT, structure]
  Why: the duplicates in F1 to F10 and the entity-to-util import in F14 went uncaught.
  Evidence: lens: `grep -in 'checkstyle|pmd|spotbugs|archunit|errorprone|jacoco|cpd' pom.xml` returns nothing.
  Fix: ArchUnit rules (entity imports no util or service; controllers import no repositories) and a CPD run in CI.
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: yes | trigger: after the merge, with the next CI change

LENS conventions (0 High, 2 Medium, 0 Low)
F16 [Medium] [conventions] A swallowed exception now decides replay versus conflict
  Issue: payloadOf catches every exception and returns "[]"; the result is compared at :134 to decide between replaying the old order and IdempotencyConflictException.
  Where: service/impl/GuestOrderServiceImpl.java:115-121 and :134.
  Rule: CORE-ERR-01 No swallowed errors [DEFAULT, conventions]
  Why: if serialization ever failed, two different item lists would both store and compare as "[]", and a different order sent with the same key would replay as the first one. Serializing an already-deserialized item list is not expected to fail, so this is a design weakness, not an observed failure.
  Evidence: I read :100-150: `catch (Exception e) { return "[]"; }` with the comment "best-effort audit only", and `payload.equals(audit.getPayload())` in replayOf.
  Fix: log and rethrow as IllegalStateException; the request is already parsed.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F17 [Medium] [conventions] Over-long added lines roll up to one finding
  Issue: 31 added main lines over 120 characters in 22 files; 3 or more in each of ScheduleCheckoutServiceImpl.java (also 4 inline fully-qualified names such as `com.example.ninja.entity.CartSessionStatus` at :62 and :69 because imports are missing), ScheduleCartWriter.java (:279, :286, :294) and GuestOrderServiceImpl.java; OrderGroupRepository.java:93 is a 184-character native query.
  Where: as listed.
  Rule: CORE-STRUCT-09 / readability roll-up (P3 classes, 3 or more in one area) [DEFAULT]
  Why: dense lines hide the branch conditions in the exact methods that carry the batch's locking and replay rules.
  Evidence: lens: `git diff -U0 <base> -- src/main` filtered to added lines longer than 121 characters = 31 lines; not re-run by me.
  Fix: wrap the lines; import CartSessionStatus and List in ScheduleCheckoutServiceImpl.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

Coverage table: changed file -> lenses that read it
  controllers, DTOs, entities, repositories, Delivery*, Payment*, Refund*, Schedule*, Cart*, Guest*, Stock*, Idempotency* (40+ main file diffs read) -> reuse, structure, conventions
  AddonRules, CartLimits, CartLineWriter, TableCheckLocks, CartAddonValidator, IdempotencyKeys, RefundRows, IdempotencyKeyCleanupJob, StockMode (read whole) -> reuse, structure, conventions
  TableCheckServiceImpl, EatNowCartAdder, ScheduleCartWriter, PosOrderServiceImpl, RefundWebhookHandler (read in part) -> reuse, structure
  4 of the 56 test files (CartQuantityBoundsPinTest, CartServiceImplOnlinePriceTest, EatNowCartAddRaceDbTest, RiderRequestWidthValidationTest) -> reuse
Files no lens read: 52 of the 56 changed test files; about 30 of the 73 main files were covered by their diff only. The tests and correctness lenses did not run, so test quality is not graded here.
Coverage gaps: none (spring and sql-postgres packs exist)     Could not run: mvn test-compile and the related tests were not run for this judge. The full Backend suite ran earlier today (3765 tests, 1 error, fixed in 6431822); it was not re-run after commits 20037be and 91ad681. Nothing here needs CI or a device. Not checked: whether any items row has a NULL stock_mode (see Noticed).
Exempted (not graded): none; no `gcp-ignore` lines in the diff and no project overrides. Justified duplication, not counted: StaffOrderIdempotency.requireSameKot (4 callers); the two OrderLineAddon snapshot builders (cart snapshot against live pricing); AuditCursorCodec HMAC (different key and message); POS add-on refusal mapping (a 404 by design).
Suggestions (CONSIDER, never graded): constructor injection for the 8 new @Autowired field lines would break the `new CartServiceImpl()` plus ReflectionTestUtils tests, so leave as is; comments that cite off-repo notes (followup_bill_model_da.md, ADR-0012, R12, F9) could point to the vault instead.
To reach B+: fix F1 and then F2 to F10 as a group (9 Medium count as 1 High; three Mediums fixed leaves reuse at B-). With F1 fixed and 4 of the 9 reuse Mediums fixed, reuse is B-; the overall grade is then limited by structure (C+).
Noticed but not changed: (1) StockMode is now an enum and the code calls `item.getStockMode().isTracked()` with no null guard; the old String code treated a null column as UNTRACKED. The column is `nullable=false` with default UNTRACKED (Item.java:69-70) and the schema is ddl-auto=update, so a NULL row exists only if the column was added to a populated table. Needs a read-only check that is yours to run: `SELECT stock_mode, count(*) FROM items GROUP BY 1;`. For the correctness lens in /gcp judge full. (2) PosOrderController: a missing Idempotency-Key used to be generated and is now a 400 (PosOrderController.java:117); this is the decided deploy-together change. (3) newsymbols.mjs printed "0 added declarations" because it does not parse Java; the symbol triage was done by hand. (4) Feedback note: not created; quick tier does not require one.
Decisions for you: five findings are marked "needs your decision: yes" (effort L or a new build step); none blocks the merge.
  F4 - options: (a) add CartSessionStatus.LIVE and migrate the 6 sites now, (b) defer to the post-merge list; recommended: (b), it touches 5 files across 3 packages and the batch is already reviewed.
  F8 - options: (a) extract util/Sha256.hex and migrate 8 files now, (b) defer until a hash format changes; recommended: (b).
  F11 - options: (a) create service/cart and service/pos now, (b) do it with the next cart refactor; recommended: (b), a package move re-touches every import and invalidates the review done so far.
  F12 - options: (a) extract steps from the long functions now, (b) defer until delivery or POS order code is next changed; recommended: (b).
  F15 - options: (a) add ArchUnit rules and a CPD run, (b) defer; recommended: (a) after the merge, as its own small PR (a new test dependency and a CI step).
Trade-off summary: DO NOW 1 | SCHEDULE 7 | DEFER 9 | SKIP 0
Low not triaged: 17 (reuse 3, structure 2, conventions 12); the 12 conventions Lows count as 2 Medium in the grade.
