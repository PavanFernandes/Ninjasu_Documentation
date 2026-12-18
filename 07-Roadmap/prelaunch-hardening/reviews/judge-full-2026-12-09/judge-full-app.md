JUDGE full - Ninjasu_App hardening/batch-reuse-correctness-tests vs origin/feature/hardening - 2026-12-09
EVIDENCE: base bbb550221ddda6dcc5f90d7febbf9095dd4fc8ad head 5db9d47 | scope base PARTIAL SCOPE | rulebook 2026-11-17 | selftest pass | lenses run: reuse, structure, conventions, correctness, security, tests, performance, ui | forced: none | models: all claude | author: this session? no
Scope hint: CHANGED 59 source files in 18 module(s); largest: src/features/orders (15 of 28 files), src/features/pos (7 of 23), src/features/cart (6 of 23), __tests__/orders, app (5 of 40). No FEATURE REVIEW or CROSS-MODULE line was acted on: the default scope is the diff.
GRADE: C-        lowest lens: structure C-
Lens grades: reuse C+ | structure C- | conventions B- | correctness B- | security B+ | tests C+ | performance B | ui A     Skipped: sql (no signal)     Not run: none
(Grades use the totals including Lows under "Low not triaged"; 6 Low = 1 Medium, 6 Medium = 1 High; tests: 6 Medium = 1 High. PARTIAL SCOPE: diff against origin/feature/hardening, not the pre-push grade for the whole branch.)

LENS structure (3 High, 3 Medium, 0 Low)
F1 [High] [structure] useCartMutations grew by 105 lines to 636 and one function holds every cart write
  Issue: file 531 -> 636 lines (limit 400); `useCartMutations` about 453 -> 554 lines (limit 100); every write (add, stepper, remove, clear, accept, selection, conflict dialog) is one closure carrying the account-switch guard (see F7).
  Where: src/features/cart/hooks/useCartMutations.ts:83-636
  Rule: CORE-STRUCT-01 [DEFAULT]; CORE-STRUCT-02 [DEFAULT]
  Why: a change to the stale-session rule is repeated in about ten places, and one missed guard lets user A's late response reach user B's cart.
  Path: account switch while a cart write is in flight -> the write resolves in its closure -> each missed `sessionGeneration !== generation` check commits the previous account's cart.
  Evidence: `wc -l` base 531 -> 636 now; `grep -c "sessionGeneration !== generation"` = 19 (0 at base); `grep -c "claimSnapshotSequence('write')"` = 10 (re-run 2026-12-09).
  Fix: `cart/utils/cartWriteGuard.ts` with `beginCartWrite()` (see F7); move add, `addLocked`, `drainTrailing` and the conflict resolver to `useAddToCart.ts` and the stepper (`setQuantity`, `flushQuantity`, `reapplyPendingIntents`) to `useCartQuantity.ts`; `useCartMutations` then only composes them.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F2 [High] [structure] usePlaceOrder and place crossed the fail limit
  Issue: `usePlaceOrder` about 90 -> 133 lines and `place` about 60 -> 103 lines (limit 100); file 101 -> 150. `place` holds the ONLINE flow, the COD flow, two timeout-recovery flows and navigation; the two recovery blocks (66-86 and 122-141) have the same shape.
  Where: src/features/orders/hooks/usePlaceOrder.ts:18-150 (`place` 45-147)
  Rule: CORE-STRUCT-02 [DEFAULT]; CORE-STRUCT-03 [DEFAULT]
  Why: a fix to one recovery block will miss the other, and a missed fix means a duplicate order or a false "failed" alert after a timeout.
  Path: customer taps Place order -> POST times out at 30 s -> `place` takes the ONLINE or COD recovery block -> look up order, `reload?.()`, `goToOrder` or `showAlert`; two copies of that tail.
  Evidence: `wc -l` usePlaceOrder.ts base 101 -> 150 (re-run 2026-12-09); smells.txt: 133 and 103 lines.
  Fix: extract `recoverAfterTimeout({lookup, accept, notice})` into `orders/utils/placeOrderRecovery.ts`; split `place` into `placeOnline` and `placeCod`; move `goToOrder` into a small navigation helper.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F3 [High] [structure] two screens already far over the limit grew again
  Issue: CartScreen.tsx 487 -> 493 (function `CartScreen` 271 lines) and KotBuilderScreen.tsx 591 -> 595 (function 315 lines, `AddonModal` 108 lines); growth is 6 and 4 lines, so a caller may treat this as "touched, barely grew".
  Where: src/features/cart/components/CartScreen.tsx; src/features/pos/components/KotBuilderScreen.tsx
  Rule: CORE-STRUCT-01 [DEFAULT]; CORE-STRUCT-02 [DEFAULT]
  Why: the diff added a `payment` prop to one and idempotency-key wiring to the other inside the same bodies.
  Path: customer opens the cart or staff fires a KOT -> the screen function fetches, decides and renders in one body -> each change lands in the same 270 to 315 line function.
  Evidence: `wc -l` base 487 -> 493 and 591 -> 595 (re-run 2026-12-09); smells.txt function sizes.
  Fix: CartScreen: extract `useLockedOrderEscape` and `PlaceOrderFooter`; KotBuilderScreen: move `AddonModal` to its own file and the draft and fire logic to `useKotFire`.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no
F4 [Medium] [structure] the cart feature still imports the orders feature
  Issue: `CartScreen.tsx:8-9` imports `usePlaceOrder` and `orders.service`; the diff edited this file and added the comment "so cart and orders never import payments" but left cart -> orders, which Principle 1 forbids; other crossings: admin -> orders (ShopOrdersScreen.tsx:5), orders -> cart type-only (verticals.ts:7), pos -> restaurant type-only (documented), notifications -> orders and schedule -> orders (outside the diff).
  Where: src/features/cart/components/CartScreen.tsx:8-9
  Rule: CORE-STRUCT-04 [DEFAULT]; project principle 1 (principles-part1-cart-vertical-perf.md:52-62)
  Why: cart and orders still cannot be split or tested alone.
  Evidence: `grep -n "from '@/src/features/orders" src/features/cart/components/CartScreen.tsx` = 2 lines (8, 9), re-run 2026-12-09.
  Fix: reuse the `payment` injection: `app/cart.tsx` passes the place-order capability into `CartScreen`; move `scheduleGroups.service` to features/schedule; share types through `shared/`.
  Trade-off: DEFER | effort M (inferred) | delay compounds | needs your decision: yes | trigger: before the next change to CartScreen
F5 [Medium] [structure] lint enforces no layering or size rule
  Issue: eslint.config.js is `expoConfig` plus `ignores`; the only guard is the Jest test ordersPaymentsBoundary covering one pair.
  Where: eslint.config.js
  Rule: CORE-STRUCT-04 [DEFAULT] (systemic, once per package)
  Why: F1 to F4 would have been caught by lint.
  Evidence: `cat eslint.config.js` shows no `no-restricted-imports`, `max-lines`, `max-lines-per-function`, `complexity` or `no-floating-promises`.
  Fix: per-folder `no-restricted-imports` (cart -> *, orders <-> payments, shared -> features), `max-lines` (warn 250), `max-lines-per-function` (warn 60); extend the boundary test to a table of forbidden pairs.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: before the next App feature slice
F6 [Medium] [structure] src/features/orders holds two sub-features
  Issue: 28 files, 13 of them Schedule group files, two services (`orders.service`, `scheduleGroups.service`), while `features/schedule` already has 52 files and imports back from orders (`scheduleCheckoutFlow.ts:3`, `scheduleRecovery.ts:2`); the diff added `useOwnedRequest.ts` (105 lines) here, used only by the two Schedule hooks.
  Where: src/features/orders/
  Rule: CORE-STRUCT-10 [DEFAULT]
  Why: Schedule changes keep landing in the Eat Now orders folder.
  Evidence: `find src/features/orders -type f | wc -l` = 28 (lens count, 2026-12-09).
  Fix: move the 13 Schedule files to `features/schedule/groups/{components,hooks,services}` and `useOwnedRequest` to `src/shared/hooks/`.
  Trade-off: DEFER | effort L (inferred) | delay stable | needs your decision: yes | trigger: before the next Schedule orders screen is added

LENS reuse (1 High, 5 Medium, 3 Low)
F7 [High] [reuse] the account-switch guard is hand-copied into every cart write
  Issue: each write captures `sessionGeneration`, claims a write sequence, re-checks `sessionGeneration !== generation` after each await and again in the catch; `useCart.ts:34-66` repeats a 5-line stale condition (generation, sequence, lat, lng) on both the success and catch paths.
  Where: src/features/cart/hooks/useCartMutations.ts (writes at about L190-205, 258-285, 310-320, 365-385, 430-470, 547-620); src/features/cart/hooks/useCart.ts:34-66
  Rule: CORE-REUSE-03 [DEFAULT]; CORE-REUSE-01 [DEFAULT]
  Why: one forgotten check lets user A's late response write into user B's cart, the bug this change fixes; the guard is copied instead of owned once.
  Path: sign out or switch account while a cart write is in flight -> the write resolves -> a site without the re-check commits user A's snapshot into the shared cart store for user B.
  Evidence: in useCartMutations.ts `grep -c "sessionGeneration !== generation"` = 19; `grep -c "claimSnapshotSequence('write')"` = 10 (re-run 2026-12-09); lens counts: 8 `const generation = ...` captures, 10 `commitCartForPoint(` calls, the `'Session changed'` error written 4 times (L198, 205, 268, 280).
  Fix: `beginCartWrite()` in `src/features/cart/utils` returning `{ generation, sequence, isCurrent() }` and `isLatestRead(entry, generation, point)` for `useCart`; migrate the 8 write sites and 2 read sites (about -40 lines). The `flushQuantity` and `drainTrailing` loops use `isCurrent()` inside the loop.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F8 [Medium] [reuse] two idempotency-key stores with one shape, a third pre-existing
  Issue: `pendingAddKeys.ts` and `kotAttemptKey.ts` are each a `Map<intent, key>` created with `newIdempotencyKey()`, resent on retry and deleted on a definite answer; `useScheduleAdd.ts:47-61` keeps a third copy as one `{fingerprint, key}` ref.
  Where: src/features/cart/utils/pendingAddKeys.ts:1-32; src/features/pos/utils/kotAttemptKey.ts:12-37; src/features/schedule/hooks/useScheduleAdd.ts:47-61
  Rule: CORE-REUSE-02 [DEFAULT]
  Why: the three stores will drift on when a key is dropped: too early on a lost answer means a double add or double KOT, too late replays a stale add (F18).
  Evidence: `grep -rn newIdempotencyKey src` finds 6 non-test importers (lens, 2026-12-09); the two new files differ in scope (session generation against per-check) and in `resolveAddKey`'s conditional delete.
  Fix: one `createIntentKeys({ newKey })` factory in `src/utils` with `keyFor`, `clear(intent, sentKey?)` and `reset()`; the two files become 3-line wrappers; `useScheduleAdd` adopts it later (about -25 lines).
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F9 [Medium] [reuse] useOrderHistory keeps its own copy of the account-owned request logic
  Issue: it has its own `createRequestGate`, token ref, `owner` state, "mine" check and load/catch/finally with `valid()`; the diff touches the file (import line only) and adds `useOwnedRequest` beside it but does not migrate it.
  Where: src/features/orders/hooks/useOrderHistory.ts:1-60 against src/features/orders/hooks/useOwnedRequest.ts:1-105
  Rule: CORE-REUSE-01 [DEFAULT]
  Why: a fix to `useOwnedRequest` (silent-flight rule, scope key) will not reach order history, so two My Orders screens guard accounts differently.
  Evidence: `useScheduleGroups.ts` (21 lines) shows the migrated shape; history needs `scope:''`, `empty: NO_ORDERS`, `fetch: () => getOrderHistory(0,20).then(r => r.data.orders)`, `errorFallback: 'Could not load orders'`.
  Fix: migrate it (about -40 lines).
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F10 [Medium] [reuse] the source-tree walker and import scanner are copied into a third boundary test (corroborated by the tests lens)
  Issue: `collectSourceFiles`, the feature-path resolver (`featureOf` against `featurePathOf`) and the `ts.preProcessFile` scanner exist in the new ordersPaymentsBoundary.test.ts and in scheduleBoundary.test.ts and select-location-entry.test.ts.
  Where: __tests__/shared/ordersPaymentsBoundary.test.ts:17-41; __tests__/schedule/scheduleBoundary.test.ts:19-45; __tests__/navigation/select-location-entry.test.ts:22-36
  Rule: CORE-REUSE-02 [DEFAULT]; CORE-REUSE-04 [DEFAULT]
  Why: the next boundary test copies it again.
  Evidence: `awk` on `function collectSourceFiles` in each file: ordersPaymentsBoundary and scheduleBoundary hash to the same md5, 8 lines each (re-run 2026-12-09: `awk '/function collectSourceFiles/,/^}/' <file> | md5sum` = 20c667a362bb94e5d2e689e4cd0c24c8 for both); select-location-entry differs (lens) (15 lines, skip-dirs and a try/catch); census shows 3 files with 2 distinct bodies.
  Fix: `__tests__/support/sourceScan.ts` exporting `collectSourceFiles(dir, {skipDirs?})`, `importSpecifiers(source)`, `featurePathOf(file, spec)`; migrate the 3 files (about -35 lines).
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: before the next boundary test is added
F11 [Medium] [reuse] the commit-guard block is pasted into setCart and setStatus, and the store crossed the warn limit
  Issue: the guard parse (`typeof guard === 'number' ? {generation: guard} : guard ?? {}`) and three stale checks (generation, `sequence < committedSequence`, read below `latestWriteSequence`) are 7 lines in each action; the `number` overload has no caller; sequencing has two owners (store `snapshotSequence`, `committedSequence`, `latestWriteSequence` and a module-level `latestReadSequence` in useCart.ts); the store went 230 -> 292 lines (warn 250).
  Where: src/store/useCartStore.ts:109-152
  Rule: CORE-REUSE-03 [DEFAULT]; CORE-STRUCT-01 [DEFAULT]
  Why: a rule added to one action and not the other would let a stale status ('error' or 'loading') overwrite a fresh cart.
  Evidence: `wc -l` useCartStore.ts base 230 -> 292 (re-run 2026-12-09); `grep` over src and __tests__ finds no caller passing a number (lens).
  Fix: one pure `canCommit(state, guard)` in `cart/utils/snapshotGuard.ts` called by both setters; drop the number overload; move `latestReadSequence` into the store.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F12 [Medium] [reuse] "end the cart session" has three triggers (corroborated by conventions, structure and security)
  Issue: `resetForLogout` (which bumps `sessionGeneration`) is called by `setUserData` on an account switch (inside the `set` updater, a side effect in a pure updater), by `clearUserData`, and by the `CartBootstrap` effect on any token or user change; one sign-out bumps the generation twice and writes started between the two bumps are rejected by the second.
  Where: src/store/useUserStore.ts:42, 58; src/features/cart/components/CartBootstrap.tsx:16-31
  Rule: CORE-ARCH-01 [MUST]
  Why: the auth rule "only clearUserData ends a session" now has a second wipe trigger, and any "generation + 1" assumption is double-triggered; the cart only recovers because `useCart` also depends on `sessionGeneration` and reloads (one wasted fetch per switch).
  Evidence: `grep -rn resetForLogout src app | grep -v test` = 7 lines in the working tree (re-run 2026-12-09, including the store definition and calls).
  Fix: keep the two store call sites (synchronous, race-free), moved outside the `set` updater, and delete the `CartBootstrap` effect, or keep only the effect; state the choice in one comment. Confirm first that the bootstrap does not cover a rehydrated session.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: yes
F13 [Low] [reuse] the ONLINE and COD recovery blocks end in the same tail
  Issue: `reload?.(); showAlert({...}); return` appears twice (about 12 lines).
  Where: src/features/orders/hooks/usePlaceOrder.ts:66-86, 122-141
  Rule: CORE-REUSE-01 [DEFAULT]
  Why: same root as F2; fixed there.
  Evidence: `sed -n 66,86p` and `sed -n 122,141p` of usePlaceOrder.ts each contain 2 lines with `reload?.()` followed by the same `showAlert` tail (re-run 2026-12-09).
  Fix: see F2.
F14 [Low] [reuse] a cast and an orphaned comment survive the typed ApiError
  Issue: `err as ApiError & { httpStatus?; body? }` at useCartMutations.ts:331-332 although both fields are now typed members; `scheduleCart.service.ts:8-10` keeps "A write that stalls..." above no constant.
  Where: src/features/cart/hooks/useCartMutations.ts:331-332; src/features/schedule/services/scheduleCart.service.ts:8-10
  Rule: none (new class); dead cast and orphaned comment after a type change
  Why: the cast hides a type change; the comment describes a constant that moved to fetchFn.
  Evidence: useCartMutations.ts:331-332 reads `(err as ApiError & { httpStatus?: number }).httpStatus` and `(err as ApiError & { body?: unknown }).body`; scheduleCart.service.ts:8-9 opens "A write that stalls must not lock the menu" above no constant (re-run 2026-12-09).
  Fix: delete the cast and the comment.
F15 [Low] [reuse] the shared-helpers registry is stale for this diff
  Issue: it still lists the idempotency pure copy in `cart/utils` (deleted by the diff), says `cart.service.ts` throws the 401/403 codes itself, and has no rows for `useOwnedRequest` / `createRequestGate`, `openRazorpaySheet` (`src/lib/razorpay.ts`) or `PosOrderLineRow`.
  Where: Ninjasu_Documentation/01-Architecture/shared-helpers.md
  Rule: none (new class); project rule: update the shared-helpers registry in the same PR (CLAUDE.md)
  Why: the project rule is to update the registry in the same PR.
  Evidence: `grep -n "idempotency" Ninjasu_Documentation/01-Architecture/shared-helpers.md` (lens, 2026-12-09).
  Fix: update the three rows and add the three owners (batch push applies).

LENS correctness (0 High, 3 Medium, 0 Low)
F16 [Medium] [correctness] a snapshot the sequence guard rejects is never re-read, so the cart can stay stale
  Issue: scenario A: the initial `reloadCart` read R (sequence 3) is still in flight, the user taps ADD (write sequence 4), the add fails with a timeout or a 400; R then returns and `setCart` rejects it (`kind==='read' && sequence < latestWriteSequence`); nothing commits so `cart` stays null and status 'idle', and the CartBar and steppers show 0 although the server cart is full. Scenario B: writes on different lines run concurrently; if the server processes Y before X but Y's response arrives first, X's newer full snapshot (sequence 5 < committed 6) is rejected and its line is missing; callers ignore the `false` from `commitCartForPoint` (lines 201, 271).
  Where: src/features/cart/hooks/useCartMutations.ts:47-60; src/store/useCartStore.ts:109-114, 131-136
  Rule: REACT-FORM-02 [DEFAULT]
  Why: the sequence order is the client's issue order, not the server's processing order.
  Evidence: no branch calls `reloadCart(..., {fresh:true})` when `setCart` returns false (correctness lens read of the file, 2026-12-09).
  Fix: when a commit is rejected and no newer write is in flight, or a write fails after a read was dropped, call `reloadCart(type, point, {fresh:true})`; or re-read on the failure path when `status==='idle' && !cart`.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F17 [Medium] [correctness] rollback after an ambiguous timeout shows the old value while the server may have applied the write
  Issue: every write now has a default 30 s deadline; the user taps "+", the PATCH quantity=3 is applied server-side, the response is lost, the catch clears the optimistic overlay and toasts "taking longer than usual", the line snaps back to 2 while the server holds 3, and the cart screen reloads only on focus, so the user can place an order with a different cart than shown.
  Where: src/features/cart/hooks/useCartMutations.ts:455-466 (flushQuantity catch), 502-509 (removeLine), 305-310 (drainTrailing); src/lib/fetchFn.ts:40-46, 91
  Rule: CORE-ERR-03 [MUST]; REACT-FORM-02 [DEFAULT]
  Why: the comment at fetchFn.ts:40-42 says the caller must treat `kind==='timeout'` as ambiguous; the cart catch paths do not.
  Evidence: the catch blocks run `clearOptimisticQuantity`, `flashError` and `toast` with no read-back (correctness lens read, 2026-12-09).
  Fix: when `err instanceof ApiError && (err.kind==='timeout' || err.kind==='offline')`, run `reloadCart(type, point, {fresh:true})` instead of trusting the rollback.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: yes
F18 [Medium] [correctness] an ambiguous add keeps its key for the whole session and a later deliberate add replays a stale snapshot
  Issue: the user adds Biryani, the POST times out but the server applied it, key K is kept (cleared only on success or a 4xx); the user adds Coke and Fries (new keys); the user taps ADD on Biryani again, `intentKey` is `${cartKey}:1` so K is reused; `CartServiceImpl.addToCart:87-90` returns `cachedAddResponse`, the frozen snapshot `{Biryani x1}`, inside the idempotency TTL; `commitCartForPoint` commits it as authoritative at the newest sequence, so the UI loses Coke and Fries, shows ADDED, and the second Biryani was never added.
  Where: src/features/cart/utils/pendingAddKeys.ts:12-24; src/features/cart/hooks/useCartMutations.ts:122-139, 262, 270; backend CartServiceImpl.addToCart:87-90
  Rule: CORE-ERR-03 [MUST] (key lifetime; no rule covers a key that outlives its retry)
  Why: the backend replays `safeSerialize(response)`; the client never expires or invalidates a pending key except on success or 4xx.
  Evidence: correctness lens read of pendingAddKeys.ts and the backend replay path (2026-12-09); see also the Backend report finding on the cart replay cache.
  Fix: give a pending key a short life (about 2 minutes) or drop it once a fresh read shows the line; after a replay-prone retry that succeeds, call `reloadCart(..., {fresh:true})` instead of committing `res.data`.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: yes

LENS security (0 High, 1 Medium, 0 Low)
F19 [Medium] [security] an account switch keeps the previous account's activeRole
  Issue: `setUserData` detects an account switch at :38-40 and resets the cart but keeps `state.activeRole` through the unchanged ternary `state.activeRole && state.activeRole !== 'ADMIN' ? state.activeRole : roles.find(...)`.
  Where: src/store/useUserStore.ts:37-52 (activeRole at :47-49); routing in app/_layout.tsx:46-91
  Rule: CORE-SEC-01 [MUST]
  Why: `activeRole` drives AuthGuard, `roleHome` and `roleRootSegment`; account A (SHOP) followed by plain USER B leaves B with SHOP routing and screens (the server still enforces roles, so this is wrong UI exposure; a 403 then ends B's session). The path is narrow because AuthGuard normally sends a logged-in user off the auth screens (sign-in via verify.tsx:94 or pin-login.tsx:51 with the old session still in the store).
  Evidence: the new useUserStore test file does not cover it (security lens read, 2026-12-09).
  Fix: when `switchedAccount`, ignore `state.activeRole` and derive it from `user.roles`; reset `usePosRoleStore` as `clearUserData` does.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

LENS tests (0 High, 6 Medium, 0 Low)
F20 [Medium] [tests] the new session-generation and idempotency-key branches of useCartMutations are untested
  Issue: untested: the cross-shop add with its key helpers; `resolveConflict('CLEAR')` (clear key, claim a new sequence, send a new key); `drainTrailing` exiting on a generation change; `acceptChanges` toasting only when accepted (:606); the generation guards in `setSelection`, `removeLine`, `clearCart`; the effect that wipes debounce and lock state on `sessionGeneration` (:149); the F32 test never asserts the `{kind:'ERROR', message:'Session changed'}` result.
  Where: src/features/cart/hooks/useCartMutations.ts:189, 359-376, 274, 606, 149
  Rule: CORE-VERIFY-04 [DEFAULT]; TEST-UNIT-03 [DEFAULT]
  Why: a late response after sign-out or account switch is the data-leak risk these guards exist for; only the plain add and stepper paths are covered.
  Evidence: the 636-line hook has a test file of about 300 lines (tests lens read, 2026-12-09).
  Fix: add "cross-shop add reuses its key after a timeout", "conflict CLEAR then add sends a fresh key and commits", "acceptChanges stale sequence shows no toast", "setSelection / removeLine / clearCart response after account switch changes nothing".
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F21 [Medium] [tests] the "F17 stale GET" test survives deleting the guard it names
  Issue: the test passes if the read-versus-write check or the `existing.sequence >= latestWriteSequence` join guard is deleted, because the write commits at sequence 2 first so `sequence < committedSequence` alone rejects the stale GET; not covered: a read answering while a write is in flight and uncommitted, and `reloadCart()` (not fresh) starting a new fetch instead of joining a read that predates a write.
  Where: src/store/useCartStore.ts (`setCart` / `setStatus`); src/features/cart/hooks/useCart.ts:29
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: this is surviving-mutant evidence on the guard behind F16.
  Evidence: mutants reasoned from the source (not run; jest cold start about 2 minutes per run).
  Fix: (i) start a read, claim a write without committing, resolve the read, assert the cart is unchanged; (ii) start a read, run a write to completion, call `reloadCart()` again, assert `fetchCart` was called twice.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F22 [Medium] [tests] no test mounts CartBootstrap or useCart
  Issue: the new `hadSession && (tokenChanged || userChanged)` reset and the re-load on `sessionGeneration` are unexercised; the only account-switch coverage goes through `useUserStore.setUserData`.
  Where: src/features/cart/components/CartBootstrap.tsx:24-26; src/features/cart/hooks/useCart.ts:~101
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: this is the double-trigger area of F12.
  Evidence: `grep -rln "CartBootstrap" __tests__ | wc -l` = 0 (re-run 2026-12-09).
  Fix: `renderHook` tests for token to null, user A to user B and first login, asserting `resetForLogout` and `sessionGeneration` bump exactly the expected number of times.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F23 [Medium] [tests] the KOT fire glue in KotBuilderScreen is untested
  Issue: the fix itself (key per draft fingerprint, send it, `clear` only after success) is screen glue; `createKotAttemptKey`/`kotAttemptKeysFor` and `fireKot` are unit-tested, the screen is named by no test; moving `attemptKey.clear()` before the await, or computing the fingerprint after the draft changes, brings back duplicate kitchen tickets with every current test green.
  Where: src/features/pos/components/KotBuilderScreen.tsx:66, 208-209
  Rule: CORE-VERIFY-04 [DEFAULT]; TEST-UNIT-05 [DEFAULT]
  Why: duplicate kitchen tickets are the failure the key exists to prevent.
  Evidence: `grep -rln "KotBuilderScreen" __tests__ | wc -l` = 0 (re-run 2026-12-09).
  Fix: extract `fireWithKey(attempt, draft, send)` into utils/kotAttemptKey.ts and test "a rejected send keeps the key, the next send reuses it, success clears it"; or render the screen with `fireKot` mocked to reject once.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F24 [Medium] [tests] usePlaceOrder recovery failure paths and boundaries are untested
  Issue: untested: `getPendingPaymentOrder` or `getActiveOrder` rejecting (the swallowed `catch {}` at :77 and :132, which must still show the "unclear" alert, not "failed"); the 2-minute `RECOVERY_CLOCK_MARGIN_MS` boundary (exactly at, and one ms over); the COD comment "Keep the idempotencyKey" (:120), because the COD test only claims "avoids claiming definite failure" and a rotated key passes.
  Where: src/features/orders/hooks/usePlaceOrder.ts:77, 127, 132; __tests__/orders/usePlaceOrder.test.ts
  Rule: TEST-UNIT-03 [DEFAULT]; CORE-VERIFY-04 [DEFAULT]
  Why: this is the timeout path after payment intent, where a false "failed" invites a second order.
  Evidence: `grep -n "RECOVERY_CLOCK_MARGIN_MS" __tests__/orders/usePlaceOrder.test.ts | wc -l` = 0; `catch {` at usePlaceOrder.ts:77 and :132 confirmed; the four existing tests each fail without their branch (tests lens).
  Fix: add "recovery lookup rejects, so the notice is shown and no navigation", an `it.each` for `placedOn = submittedAt - margin` and `- margin - 1`, and a second COD `place` asserting the same key.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F25 [Medium] [tests] four copies of the deferred-promise helper
  Issue: 4 files, 4 distinct bodies: shared `__tests__/schedule/support/deferred.ts:2` (imported by the new useCartMutations.test.ts:12), plus copies in the touched cartRequestCoordination.test.ts:17, useOrderHistory.test.tsx:15 and useScheduleAddressCheck.test.tsx:78.
  Where: __tests__/cart/cartRequestCoordination.test.ts:17; __tests__/orders/useOrderHistory.test.tsx:15; __tests__/schedule/useScheduleAddressCheck.test.tsx:78
  Rule: CORE-REUSE-02 [DEFAULT]
  Why: a generic helper lives under schedule/ so each feature wrote its own.
  Evidence: census.txt row `deferred`: 4 files, 4 distinct bodies (tests lens triage).
  Fix: move it to `__tests__/support/deferred.ts` and migrate the three local copies.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: when any of the three files is next edited

LENS conventions (0 High, 2 Medium, 1 Low)
F26 [Medium] [conventions] twelve documentation lines still point at the renamed orders/types.ts
  Issue: the diff moved `src/features/orders/types.ts` to `src/shared/types/order.ts` and edited code_map.md but left stale paths; api_contracts.md says "keep IOrderResponse in features/orders/types.ts in sync" with the backend.
  Where: skills/code_map.md:215, 413; skills/api_contracts.md:177, 182, 195, 345; skills/agents/arch-notes/razorpay-payment-FINAL.md:257; plus further lines in the docs repo
  Rule: none (new class); project CLAUDE.md type-alignment and code-map rules
  Why: the next person looks for or recreates a file that no longer exists.
  Evidence: `grep -rn "orders/types" skills ../Ninjasu_Documentation --include=*.md | wc -l` = 12, of which 4 are under Ninjasu_Documentation (re-run 2026-12-09; the lens counted 7 in skills/ alone).
  Fix: update the paths in the same change (the arch-notes line is historical, optional).
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F27 [Medium] [conventions] five added lines in scheduleCart.service.ts run past 120 characters
  Issue: the rename to SCHEDULE_WRITE_TIMEOUT_MS pushed each single-line `return fetchFn<...>(...)` call with five positional arguments (two `undefined` placeholders) over the limit; this is a roll-up of 3 or more long lines in one file.
  Where: src/features/schedule/services/scheduleCart.service.ts:18, 23, 27, 32, 36
  Rule: CORE-READ-01 [DEFAULT]
  Why: the calls hide two `undefined` placeholders in a long line.
  Evidence: `grep -nE '.{121,}' src/features/schedule/services/scheduleCart.service.ts | wc -l` = 5 (re-run 2026-12-09).
  Fix: wrap one argument per line as orders.service.ts and payments.service.ts now do.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F28 [Low] [conventions] a new react-hooks/exhaustive-deps warning
  Issue: missing dependency `clearAddKeyIfDefiniteFailure`; the helpers at lines 126-137 use only module state and the store, so hoisting them to module scope removes the warning and the need for a disable.
  Where: src/features/cart/hooks/useCartMutations.ts:392
  Rule: CORE-VERIFY-02 [DEFAULT]
  Why: the other warning on that line is older.
  Evidence: eslint on the changed files: 3 errors (react/no-unescaped-entities at CartScreen.tsx:233, 262 and KdsBoardScreen.tsx:115, all from commits before the base) and 38 warnings; this one is new.
  Fix: hoist the helpers to module scope.

LENS performance (0 High, 2 Medium, 0 Low)
F29 [Medium] [performance] useOwnedRequest is a hand-rolled fetch-in-effect cache next to a react-query dependency
  Issue: a 105-line hook with its own gate, in-flight flags and owner check holds data in `useState`; `@tanstack/react-query` is already a dependency with 3 hooks using it (`useAddresses.ts`, `useMenuQuery.ts`, `useWishlistQuery.ts`); `useScheduleGroups` and `useScheduleGroupDetail` now delegate to it.
  Where: src/features/orders/hooks/useOwnedRequest.ts:31-105 (fetch effect at :82)
  Rule: REACT-EFFECT-01 [DEFAULT]
  Why: no shared cache or dedupe across screens (the orders tab, group detail and any future reader refetch on every mount and focus), and every new caller copies about 100 lines of race handling; the diff reduces duplication (the old pattern existed twice) but makes a hand-rolled layer the shared way.
  Evidence: `grep -rlE "useQuery|QueryClientProvider" src app` = 3 hooks (lens, 2026-12-09).
  Fix: `useQuery` with `refetchInterval`, `enabled: active` and key `[token, scope]`, or write a `gcp-ignore REACT-EFFECT-01: reason` at the site.
  Trade-off: DEFER | effort M (inferred) | delay compounds | needs your decision: yes | trigger: before a third screen adopts useOwnedRequest
F30 [Medium] [performance] order tracking polls every 12 s with no in-flight guard against a 30 s deadline
  Issue: `setInterval` calls `fetchOrder()` every `POLL_INTERVAL_MS = 12_000` and `GET_TIMEOUT_MS = 30_000`, so a stalled network holds about 3 concurrent `GET /orders/{id}` per tracking screen, about 2.5x the intended rate, and an older response can overwrite a newer `order`; the diff's own `useOwnedRequest.ts:44-49` has the missing guard (rubric rule 11: the diff documents the fix for a sibling).
  Where: src/features/orders/hooks/useOrderPolling.ts:8, 48-50
  Rule: REACT-EFFECT-01 [DEFAULT]; rubric rule 11
  Why: each stalled customer multiplies requests to the backend at the busiest moments.
  Evidence: `grep -n "POLL_INTERVAL_MS\|setInterval" src/features/orders/hooks/useOrderPolling.ts` shows 12_000 and the interval at lines 8, 48-50; `grep -n "GET_TIMEOUT_MS =" src/lib/fetchFn.ts` = 30_000 (line 42), both re-run 2026-12-09.
  Fix: skip the tick while a fetch is in flight and gate responses with `createRequestGate`, or use `useQuery` with `refetchInterval: (q) => isTerminal(q.state.data?.status) ? false : 12_000`.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no

LENS ui (0 High, 0 Medium, 2 Low)
F31 [Low] [ui] the shared PosOrderLineRow hardcodes a hex colour
  Issue: `qtyBadgeText: { color: '#fff', fontSize: 10 }`, moved verbatim from two screens; `BRAND.colors.textInverse` ('#FFFFFF') exists.
  Where: src/features/pos/components/PosOrderLineRow.tsx:77
  Rule: RN-STYLE-01 [DEFAULT]
  Why: a future token change will not reach it; the same literal stays in KdsBoardScreen's `startText` (not touched).
  Evidence: `grep -n "'#fff'" src/features/pos/components/PosOrderLineRow.tsx` = line 77 (re-run 2026-12-09).
  Fix: use `BRAND.colors.textInverse`.
F32 [Low] [ui] the shared row changes the spacing of CheckDetailScreen's ticket lines
  Issue: PosOrderLineRow uses the KDS values (`gap: 10`, `paddingVertical: 5`) where CheckDetailScreen's removed `lineRow` used `gap: 12`, `paddingVertical: 6`; the diff does not say this is intended.
  Where: src/features/pos/components/PosOrderLineRow.tsx:57; src/features/pos/components/CheckDetailScreen.tsx
  Rule: none (new class); blast radius of a shared component change
  Why: rows are 2 px tighter in height and the thumbnail-to-name gap 2 px narrower on the check-detail screen.
  Evidence: removed `lineRow: { gap: 12, paddingVertical: 6 }` in the CheckDetailScreen diff; added `gap: 10, paddingVertical: 5` (ui lens, read from code only).
  Fix: confirm it is intended, or make gap and padding a variant.

Coverage table: changed file -> lenses that read it
src/features/cart/hooks/useCartMutations.ts, useCart.ts, src/store/useCartStore.ts, utils/pendingAddKeys.ts, components/CartBootstrap.tsx -> reuse, structure, conventions, correctness, tests, security (store), performance (diff)
src/store/useUserStore.ts, src/lib/fetchFn.ts -> reuse, structure, conventions, correctness, security, tests, performance
src/features/orders/ (usePlaceOrder, useOwnedRequest, useScheduleGroups, useScheduleGroupDetail, useOrderHistory, useOrderPolling, services, OrderTrackingScreen) -> reuse, structure, conventions, correctness, tests, performance, ui
src/features/payments/ (useOnlinePayment, payments.service, PaymentRecoveryBootstrap) -> reuse, structure, conventions, correctness, tests
src/features/pos/ (PosOrderLineRow, KotBuilderScreen, CheckDetailScreen, KdsBoardScreen, kotAttemptKey, pos.service) -> reuse, structure, conventions, correctness, tests, ui, performance
src/features/schedule/services/ (scheduleCart, scheduleGroups) -> reuse, structure, conventions
app/ (cart, order/[id], _layout) -> structure (diff), conventions, tests (diffs), ui
__tests__/ (17 changed files) -> tests, reuse (census), conventions (lint only)
Files no lens read: none (KotBuilderScreen, CheckDetailScreen, ShopOrdersScreen, app/(tabs)/orders.tsx, app/order-alarm.tsx, OrderTrackingScreen were sized from smells.txt and diffs, not read whole)
Coverage gaps: none (react, react-native-expo rules loaded)         Could not run: mutation runs (the tests verdicts are by reading; jest cold start about 2 minutes per run); device behaviour (Razorpay sheet, CartBootstrap in a mounted app, KOT double tap, the 2 px spacing change in F32); the full jest suite (the tests lens ran 13 suites, 82 tests, all pass). Project checks that ran: `tsc --noEmit` exit 0; eslint on the changed files 3 errors and 38 warnings, the 3 errors from commits before the base.
Exempted (not graded): none
Suggestions (CONSIDER, never graded): none beyond the fixes above
To reach C: fix one of F1, F2, F3 (structure then has 2 High). To reach C+: fix two. To reach B-: fix all three, F7 (reuse High) and the six tests Mediums.
Noticed but not changed: (1) rollout: the POS KOT client sends an Idempotency-Key only from commit 9a3ee01 on this unpushed branch, and the Backend batch now answers a missing key with 400 (see the Backend report), so this App build must reach POS tablets before that Backend deploys; (2) pre-existing over-limit files the diff did not grow: app/(tabs)/orders.tsx 557, app/order-alarm.tsx 518 (it calls `ordersService` directly at lines 56, 117, 144), ShopOrdersScreen.tsx 557, CheckDetailScreen.tsx 659 (shrunk from 711 by the PosOrderLineRow extraction); (3) deadcode candidates (`fetchAllCarts`, `getDeliveryIdForOrder`, `distinctVerticals`, `voidTakeaway`, `getUser`) were not orphaned by the diff; (4) Feedback note: C:/Users/Lenovo/personal/claude/claude-assistant/good-coding-practice/feedback/2026-12-09-Ninjasu_App-full.md
Decisions for you:
F4 - options: (a) inject the place-order capability from app/cart.tsx as was done for payments, and move scheduleGroups.service to features/schedule; (b) leave the dependency and record it in the project overrides with a reason; recommended: (a), in the same slice as F1.
F6 - options: (a) move the 13 Schedule group files to features/schedule/groups and useOwnedRequest to shared/hooks; (b) leave it until the next Schedule orders screen; recommended: (a) as a move-only PR.
F12 - options: (a) keep the two store call sites and delete the CartBootstrap effect; (b) keep only the CartBootstrap effect and remove the store-to-store import; recommended: (a), after confirming a rehydrated session does not need the bootstrap.
F17 - options: (a) reload the cart fresh after a timeout or offline error on any cart write; (b) keep the rollback and show a "not sure, check your cart" toast; recommended: (a).
F18 - options: (a) expire a pending add key after about 2 minutes and reload fresh after a replayed success; (b) keep the key for the session and add a server-side request hash check (Backend change); recommended: (a).
F29 - options: (a) move useOwnedRequest onto react-query; (b) keep it and write a gcp-ignore with the reason; recommended: (b) now, (a) when a third screen needs it.
Trade-off summary: DO NOW 0 | SCHEDULE 20 | DEFER 6 | SKIP 0
Low not triaged: 30 (structure 6, correctness 5, security 2, tests 7, conventions 7, performance 2, ui 1), covered by the pre-coding brief while coding
