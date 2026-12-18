JUDGE quick - Ninjasu_App, hardening batch (22 commits ahead of origin/feature/hardening) - 2026-12-08
EVIDENCE: base bbb550221ddda6dcc5f90d7febbf9095dd4fc8ad head a3722d38f043e6f022e6f39e36dfb2c3a21abe72 | scope branch | rulebook 2026-11-17 | selftest pass | lenses run: reuse, structure, conventions | forced: none | models: all claude | author: this session? yes (Claude wrote the batch; run /gcp judge full, and deep before any merge to main)
Scope hint: CHANGED 55 source files in 16 modules (orders 14, pos 7, cart 6, app 5, tests 13, payments 3, store 2, lib 1); no FEATURE REVIEW or SHARED CONTRACT line printed. Checked and clean: orders and payments import nothing from each other (`grep` for features/orders and features/payments in the other feature = 0), no new dependency, CI step, env var or migration in the diff (package.json and the lockfile are not among the 55 files).
GRADE: C provisional (quick)        lowest lens: structure C
Lens grades: reuse C+ | structure C | conventions B     Skipped: correctness, security, tests, performance, ui (not part of quick)     Not run: those five lenses; this grade is not the pre-push grade
Grade arithmetic (rubric roll-up): reuse = 1 High + 5 Medium (5 is under the 6 that count as a High) = C+. structure = 2 High = C. conventions = 15 Low count as 2 Medium = B.

LENS reuse (1 High, 5 Medium, 0 Low)
F1 [High] [reuse] The write-deadline value is defined four times
  Issue: the batch gave every write a default deadline in fetchFn, but the older explicit deadline constants stayed: payments repeats the default and two Schedule files carry a different value under the same name.
  Where: src/lib/fetchFn.ts:43 `WRITE_TIMEOUT_MS = 30_000`; src/features/payments/services/payments.service.ts:6 `PAYMENT_WRITE_TIMEOUT_MS = 30_000` (passed at :17, :29, :41; equals the default, so it does nothing); src/features/schedule/services/scheduleCart.service.ts:10 `WRITE_TIMEOUT_MS = 20_000` (5 call sites); src/features/orders/services/scheduleGroups.service.ts:19 `CANCEL_TIMEOUT_MS = 20_000` (2 sites).
  Rule: CORE-REUSE-05 One owner per policy value (a second definition is a defect even while equal) [DEFAULT, reuse]
  Why: Eat Now writes get 30 seconds, Schedule writes 20, and payments carries its own copy of the default; the usePlaceOrder timeout-recovery branches (kind 'timeout') depend on the deadline.
  Path: a developer changes fetchFn's WRITE_TIMEOUT_MS to 45 seconds; payment checkout, verify and cancel stay at 30 seconds without notice, so the recovery branches in usePlaceOrder run at a different time than the code reads.
  Evidence: I ran `grep -rnE "TIMEOUT_MS\s*=" src app`: it lists fetchFn.ts:42 and :43, payments.service.ts:6, scheduleCart.service.ts:10, scheduleGroups.service.ts:19, plus two unrelated location deadlines; and `grep -n "TIMEOUT" payments.service.ts` = 4 lines (the definition and 3 uses). __tests__/lib/fetchFn.test.ts:103-134 asserts the default and the payments copy separately (lens).
  Fix: delete PAYMENT_WRITE_TIMEOUT_MS and its 3 arguments; export one named constant from fetchFn for any deliberate shorter deadline and point the two Schedule files at it, or state that 20 seconds is intentional.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: yes
F2 [Medium] [reuse] The session-end cart reset has three callers
  Issue: the batch added the reset to the store (account switch and clearUserData) and also extended CartBootstrap to watch userId, instead of removing its own reset.
  Where: src/store/useUserStore.ts:42 (setUserData on account switch) and :58 (clearUserData); src/features/cart/components/CartBootstrap.tsx:27 (effect on token or userId change).
  Rule: CORE-ARCH-01 One owner for a cross-cutting job [MUST, as cited by the lens]; CORE-REUSE-02
  Why: one logout bumps sessionGeneration twice (clearUserData resets, then the token change fires the CartBootstrap effect and resets again). I read both: the clear is idempotent, so the effect is harmless today, but a read started under the first generation is discarded by the second.
  Evidence: I ran `grep -rn resetForLogout src app | grep -v __tests__`: 3 callers (CartBootstrap:27, useUserStore:42 and :58) plus the store definition at useCartStore.ts:207.
  Fix: keep the reset in useUserStore only; delete the reset and the prevToken/prevUserId refs in CartBootstrap (about -12 lines).
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F3 [Medium] [reuse] The batch's new pendingAddKeys.ts imports the stale copy of newIdempotencyKey
  Issue: src/features/cart/utils/idempotency.ts and src/utils/idempotency.ts are the same function; 7 importers use src/utils, and the cart-local copy's only importer is now pendingAddKeys.ts.
  Where: src/features/cart/utils/pendingAddKeys.ts:1 `from './idempotency'`.
  Rule: CORE-REUSE-02 Never add copy N+1 [DEFAULT, reuse]
  Why: the batch picked the weaker owner; a fix to key generation would have to be made in both files.
  Evidence: I stripped comment lines and whitespace and ran md5sum: 6c1629f2ff6747c6316612a5f572a02f for both files; `grep -rn "from.*idempotency'" src app __tests__` shows 7 imports from src/utils and 1 from the cart copy.
  Fix: change the import and delete src/features/cart/utils/idempotency.ts (17 lines).
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: no
F4 [Medium] [reuse] A new copy of the test helper `deferred`
  Issue: __tests__/cart/useCartMutations.test.ts:29-37 repeats the helper in __tests__/schedule/support/deferred.ts (3 importers).
  Where: that new test file; other local copies: cartRequestCoordination.test.ts:17 (resolve-only variant), useOrderHistory.test.tsx:15, useScheduleAddressCheck.test.tsx:78, useScheduleGroupDetail.test.tsx:126, useScheduleGroups.test.tsx:106.
  Rule: CORE-REUSE-02 Never add copy N+1 [DEFAULT, reuse]
  Why: at 3 or more copies the rule says extract; the batch added one.
  Evidence: lens: after dropping `export` and whitespace, md5 ad1690f5209a5353582299da1a4c76a6 for the new copy and the shared helper; not re-run by me.
  Fix: import from __tests__/schedule/support/deferred.ts, or move it to __tests__/support/ and migrate the cart and orders copies.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F5 [Medium] [reuse] The new import-scanner test copies an existing one
  Issue: collectSourceFiles and featureOf in the new boundary test repeat the scanner in __tests__/schedule/scheduleBoundary.test.ts (about 20 shared lines); a diverged third version exists in __tests__/navigation/select-location-entry.test.ts:22.
  Where: __tests__/shared/ordersPaymentsBoundary.test.ts:17-24 and :26-35.
  Rule: CORE-REUSE-02 Never add copy N+1 [DEFAULT, reuse]
  Why: the scanner is now written 3 times; a change to how imports are parsed needs 3 edits.
  Evidence: lens: collectSourceFiles has the same md5 (4a4c9345667aa403e304bf6744239473) in this file and scheduleBoundary.test.ts:19; not re-run by me.
  Fix: put collectSourceFiles, featurePathOf and importsOf in __tests__/support/featureImports.ts; each boundary test supplies only its own allow or forbid rule.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F6 [Medium] [reuse] The snapshot-validity check is written twice in the store and twice in useCart
  Issue: seven identical lines in setCart and setStatus, and a 5-line generation, sequence and point predicate in useCart's try and catch; the `number` form of `guard?: number | SnapshotCommitGuard` is never passed.
  Where: src/store/useCartStore.ts:126-132 and :149-155; src/features/cart/hooks/useCart.ts:44-49 and :54-59; the point comparison also at useCartMutations.ts:55.
  Rule: CORE-REUSE-02 Never add copy N+1 [DEFAULT, reuse]; CORE-STRUCT-07 Delete dead code [DEFAULT] (the `number` branch)
  Why: a change to the stale-response rule has to be made at 4 sites; a missed one accepts a late response.
  Evidence: lens: `sed -n 126,132p | md5sum` equals `sed -n 149,155p | md5sum` (same md5 hash 36afb0b3e56fbf8457747964791d9ca9); not re-run by me.
  Fix: a pure acceptsSnapshot(state, guard) in src/store; delete the `number` branch.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no

LENS structure (2 High, 3 Medium, 0 Low)
F7 [High] [structure] useCartMutations.ts grew past the fail limit
  Issue: the file went from 531 to 636 lines (+105) and the useCartMutations function is 554 lines (smells.txt: 83-636); the batch added four closures at :122-139 that use no hook state, 10 `claimSnapshotSequence('write')` calls and 19 `sessionGeneration !== generation` guards.
  Where: src/features/cart/hooks/useCartMutations.ts; the same prelude plus guarded catch repeats in setSelection (:548), removeLine (:568), clearCart (:589) and acceptChanges (:606).
  Rule: CORE-STRUCT-01 File size [DEFAULT, structure]; CORE-STRUCT-02 Short functions [DEFAULT]
  Why: the hook is the single integration point for every cart write, so each new cart action must copy about 6 lines of prelude and guard.
  Path: the cart screen's stepper, remove, clear and accept taps all go through useCartMutations; a new cart action lands in this function and must repeat the prelude and the guards, and a missed guard lets a late response overwrite a newer cart.
  Evidence: I ran `git show bbb55022:src/features/cart/hooks/useCartMutations.ts | wc -l` = 531 and `wc -l` on HEAD = 636. The file was over the fail limit before; the grown part is the extractable part.
  Fix: move the four add-key closures into pendingAddKeys.ts as module functions (-18 lines); add a runCartWrite(kind, call, onError) helper in cart/utils for the four simple writers (about -40 lines), bringing the file below its base size.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F8 [High] [structure] usePlaceOrder.place grew from 60 to 103 lines
  Issue: the two new timeout-recovery tails (ONLINE and COD) are the same shape: lookup, then reload and goToOrder, otherwise reload and showAlert.
  Where: src/features/orders/hooks/usePlaceOrder.ts:45-147 (tails at :66-86 and :122-140); smells.txt also flags the hook at 133 lines.
  Rule: CORE-STRUCT-02 Short functions [DEFAULT, structure]
  Why: a function over the fail limit that the diff grew; the tails differ only in the lookup (getPendingPaymentOrder against getActiveOrder with a clock margin).
  Path: the cart's "Place Order" calls place(); an ONLINE timeout and a COD timeout each add a nested try/catch inside the catch (depth 4); a third outcome needs a third copy of the tail, and a copy that misses the reload shows a stale cart after a timed-out order.
  Evidence: I measured place() with a brace-free awk from `async function place(` to the first 4-space closing brace: base 39-98 = 60 lines, HEAD 45-147 = 103 lines; the file is 150 lines.
  Fix: recoverAfterTimeout({ lookup, matches, notice }) in orders (about 25 lines); place() returns to under 60 lines. Run the App device round (A9) after this change.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F9 [Medium] [structure] useCartStore.ts grew from 230 to 292 lines
  Issue: the file passed the 250 warn limit and the store creator callback is 123 lines; the snapshot-sequence logic (claim, guard) is pure state logic inside the store.
  Where: src/store/useCartStore.ts.
  Rule: CORE-STRUCT-01 File size [DEFAULT, structure]
  Why: the duplicate in F6 sits here.
  Evidence: lens line counts 230 -> 292; not re-run by me.
  Fix: extract the snapshot logic with F6; the store shrinks and the duplicate disappears.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: with F6
F10 [Medium] [structure] The orders feature holds two sub-features and the batch added a hook to the mix
  Issue: orders has 11 entries with 5 root files prefixed schedule*, 4 schedule hooks beside 5 others, and 3 Schedule* components of 9; the diff added hooks/useOwnedRequest.ts, used only by the two schedule hooks.
  Where: src/features/orders (services/orders.service.ts and scheduleGroups.service.ts; scheduleCancelCopy, scheduleMerge, scheduleRefundCopy, scheduleTone, scheduleTypes).
  Rule: CORE-STRUCT-10 A folder past about 12 files is a split signal [DEFAULT, structure]
  Why: Schedule and Eat Now order code interleave.
  Evidence: lens `ls src/features/orders` and file counts; not re-run by me.
  Fix: create orders/schedule/ (hooks, services, components, copy) and let the parent import only its public surface.
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: yes | trigger: when the next Schedule order file is added
F11 [Medium] [structure] Layer direction is enforced by bespoke per-pair tests, not lint
  Issue: eslint.config.js holds only eslint-config-expo/flat plus an ignore; the batch added a third custom boundary test (orders to payments) while 15 runtime cross-feature imports remain.
  Where: eslint.config.js; the remaining imports include cart to orders (CartScreen.tsx:8 and :9), admin to restaurant (4), home to cart, restaurant to cart (2), notifications to orders, pos to admin, schedule to orders (2), settings to auth.
  Rule: CORE-STRUCT-04 Mechanical enforcement [DEFAULT, structure]
  Why: CLAUDE.md:146 forbids all of these; the batch's decoupling claim holds for orders and payments only (checked above). The pre-existing imports are not graded; the missing guard is.
  Evidence: lens: `grep` of `from '@/src/features/<other>/'` across src/features gives the 15 listed; not re-run by me.
  Fix: one no-restricted-paths zone per feature in eslint, replacing the per-pair tests.
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: yes | trigger: after the merge, as its own small change

LENS conventions (0 High, 0 Medium, 0 Low)
  No itemised finding. Checked: CLAUDE.md rules (colours from BRAND, API through services, one HTTP client, no cross-feature import added by the diff), swallowed errors (the `catch {}` at usePlaceOrder.ts:77 and :132 and fetchFn.ts:~101 and :120 each carry a reason), suppressions (`git diff -U0 base -- src app | grep -E "as any|: any|eslint-disable|@ts-"` returns none in added lines), encoding (no mojibake markers).

Coverage table: changed file -> lenses that read it
  src/features/cart (useCartMutations, useCart, pendingAddKeys, cart.service, idempotency, CartBootstrap) and src/store (useCartStore, useUserStore) -> reuse, structure, conventions
  src/features/orders (usePlaceOrder, orders.service, useOwnedRequest, useScheduleGroupDetail, useScheduleGroups, useOrderHistory) and src/features/payments (3 files) -> reuse, structure, conventions
  src/features/pos (kotAttemptKey, KotBuilderScreen, PosOrderLineRow, CheckDetailScreen, KdsBoardScreen, pos.service) and src/lib (fetchFn, razorpay) -> reuse, structure, conventions
  app (_layout, cart, order/[id], orders, order-alarm) and admin/ShopOrdersScreen -> structure, conventions (import-only changes)
  tests (ordersPaymentsBoundary, useCartMutations, cartRequestCoordination, scheduleBoundary, support/deferred, useOrderHistory) -> reuse (in part)
Files no lens read: the other changed test files and skills/code_map.md were not opened; the tests lens did not run, so test quality is not graded here.
Coverage gaps: none (react, react-native-expo packs exist)     Could not run: `tsc --noEmit` EXIT=0 at head today (re-run for this judge); jest on cart and pos ran green after the six fixes earlier today, not re-run for this report; no device run (the A9 rapid-tap round is on the post-merge list).
Exempted (not graded): none; no `gcp-ignore` lines. Justified, not counted: route files (_layout.tsx, cart.tsx, order/[id].tsx) import a service function and pass it as a prop (wiring); the 6 presigned S3 `fetch(` uploads in admin (untouched by the diff); scheduleCheckoutKey.ts persists its key to AsyncStorage (different lifetime from the in-memory key registries).
Suggestions (CONSIDER, never graded): pendingAddKeys.ts:7-30 and kotAttemptKey.ts:8-37 are the same get-or-create Map registry with different lifetimes; a 15-line createKeyRegistry in src/utils could hold the shared core, with each feature adding its own lifetime. useOrderHistory.ts:15-60 keeps its own owner/gate/token machine and is not on useOwnedRequest (pre-existing, a candidate for a follow-up).
To reach B: fix F1 and F3 (DO NOW), then F7 and F8 (the two Highs of structure); reuse then needs 2 of F2, F4, F5, F6 for B+.
Noticed but not changed: for the correctness lens in /gcp judge full: pendingAddKeys drops its key on a definite 4xx and only when it is still the sent key, but KotBuilderScreen.tsx:204-208 never clears the KOT key on a refusal and kotAttemptKeysFor is not reset at logout (the weaker sibling is the KOT one). Over-fail files the diff touched by a few import lines only: KotBuilderScreen 591 -> 595, CartScreen 487 -> 493, orders.tsx 557, order-alarm.tsx 518, ShopOrdersScreen 557; CheckDetailScreen shrank 711 -> 659.
Decisions for you: three findings are marked "needs your decision: yes".
  F1 - options: (a) delete the payments copy and keep Schedule's 20 seconds as a named constant exported from fetchFn, (b) delete the payments copy and move Schedule to the 30-second default, (c) delete only the payments copy and note the Schedule values as intentional; recommended: (a), it changes no timing and leaves one place to read each deadline. Needs your answer on whether 20 seconds for Schedule writes is intentional.
  F10 - options: (a) create orders/schedule/ now, (b) defer until the next Schedule order file is added; recommended: (b).
  F11 - options: (a) add eslint no-restricted-paths zones after the merge, (b) leave the per-pair tests; recommended: (a), as its own small change, because 15 forbidden imports exist today and only 3 pairs are tested.
Trade-off summary: DO NOW 2 | SCHEDULE 6 | DEFER 3 | SKIP 0
Low not triaged: 21 (reuse 4, structure 2, conventions 15: 9 added lines over 120 characters, a hard-coded `#fff` at PosOrderLineRow.tsx:77 where BRAND.colors.white exists, 3 comment issues, 4 literals 'Session changed', a parameter named `fetch`, plus the 2 dead-code exports); the 15 conventions Lows count as 2 Medium in the grade.
