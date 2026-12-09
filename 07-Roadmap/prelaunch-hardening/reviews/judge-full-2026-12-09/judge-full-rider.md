JUDGE full - Ninjasu_Rider_App hardening/batch-reuse-correctness-tests vs origin/feature/hardening - 2026-12-09
EVIDENCE: base 6dfebb61a110adab8ae76158cb6a4f3c7154ef6d head cd613be | scope base PARTIAL SCOPE | rulebook 2026-11-17 | selftest pass | lenses run: reuse, structure, conventions, correctness, security, tests, ui | forced: none | models: all claude | author: this session? no
Scope hint: CHANGED 7 source files in 1 module(s); ".": 7 of 50 files touched (14%), 1322 lines in touched files. FEATURE REVIEW AVAILABLE: . (50 files, 4592 lines, ~55k tokens, inferred): add --feature (not taken: the default scope is the diff)
GRADE: C        lowest lens: structure C
Lens grades: reuse B+ | structure C | conventions A- | correctness B | security B+ | tests C+ | ui A     Skipped: sql (no signal), performance (no signal)     Not run: none
(Grades use the totals including Lows listed under "Low not triaged"; 6 Low = 1 Medium by the roll-up. PARTIAL SCOPE: the diff against origin/feature/hardening, so this is not the pre-push grade for the whole branch.)

LENS structure (2 High, 3 Medium, 0 Low)
F1 [High] [structure] delivery/[id].tsx grew past the fail limit and holds a fetch-and-reconcile routine inside the route component
  Issue: the file went 437 -> 458 lines (limit 400) and DeliveryDetailScreen is 363 lines (limit 100); the diff added `refreshAfterTimeout` (lines 148-161) with a second `getMyDeliveries().find(id)` read that already exists at lines 59-60 and now differs from it (`load_` redirects to the batch screen, the new copy does not).
  Where: app/(rider)/delivery/[id].tsx:34-396
  Rule: CORE-STRUCT-01 file size [DEFAULT]; CORE-STRUCT-02 function size [DEFAULT]; RN-STRUCT-01 [DEFAULT]
  Why: the screen holds the GPS ping loop, the route timer, load, status advance, completion form and 50 lines of styles; every timeout rule is now edited inside that one component, and a delivery grouped into a batch while a write was in flight stays on the single-delivery view (the refresh ignores `batchId`).
  Path: rider taps "Mark picked up" -> `updateDeliveryStatus` times out at 30 s -> `refreshAfterTimeout` -> `getMyDeliveries` -> `setDelivery` or `setLoad('missing')`; the reconcile rule lives only in this component.
  Evidence: `wc -l` on `git show 6dfebb61:'app/(rider)/delivery/[id].tsx'` = 437, working tree = 458 (re-run 2026-12-09); smells.txt gives DeliveryDetailScreen 363 lines.
  Fix: extract `useDeliveryTracking` (ping + route effects), `useDelivery` (load, refreshAfterTimeout, advance, one shared `findMyDelivery(id)`), `CompleteDeliveryForm` and move the StyleSheet beside them. Do it together with F13 and F6 (one change).
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F2 [High] [structure] fetchFn is now one 127-line function with seven exit branches
  Issue: `fetchFn` went from about 57 lines to 127 (limit 100); it owns the deadline timer, auth-header choice, 401 session end, 403 rule, error-body mapping, success-body parse and the catch/classify block.
  Where: src/lib/fetchFn.ts:117-243
  Rule: CORE-STRUCT-02 function size [DEFAULT]; CORE-STRUCT-03 [DEFAULT]
  Why: this is the only HTTP client and the only session-end path (RN-NET-01, RN-NET-02); a change to the 401 rule means editing the timeout code, and the tests can only reach each rule through the whole function (see F7 to F11).
  Path: any API call -> `fetchFn` -> one of 7 exit branches; the 401 branch calls `clearUserData(requestToken)` inside the same function that owns the timer.
  Evidence: smells.txt: fetchFn 127 lines; `wc -l src/lib/fetchFn.ts` = 243 (file 96 lines at base); base function started at line 40 of a 96-line file.
  Fix: `src/lib/deadline.ts` (createAbortError, isAbortError, raceWithAbort, `withDeadline`), `buildAuthHeaders(extraHeaders, storedToken)`, `readApiError(response, path, method, signal)`; `fetchFn` becomes a roughly 40-line sequence. `fetchWithDeadline` becomes a one-line caller (it repeats the timer logic at lines 108-114 against 130-137).
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F3 [Medium] [structure] batch/[id].tsx: BatchScreen is 271 lines and the stop-card callback 104 lines
  Issue: file 338 -> 343 lines (warn 250, fail 400); the diff touched lines 265-285 but did not create the oversize.
  Where: app/(rider)/batch/[id].tsx:36-306
  Rule: CORE-STRUCT-01 [DEFAULT]; CORE-STRUCT-02 [DEFAULT]
  Why: the hand-over form (code, photo, fail reasons) is nested six levels deep in a map; `isCompleteDeliveryOtp(code)` now sits twice in adjacent lines inside that nesting.
  Evidence: `git show 6dfebb61:app/(rider)/batch/[id].tsx | wc -l` = 338 -> 343 now; smells.txt BatchScreen 271.
  Fix: extract `DropCard.tsx` and `PickupCard.tsx`; move `uploadPhoto` to the service layer next to `getProofPhotoUpload`.
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: no | trigger: when batch/[id].tsx is next changed
F4 [Medium] [structure] lint enforces no size or layering rule
  Issue: eslint.config.js is `eslint-config-expo/flat` only.
  Where: eslint.config.js
  Rule: CORE-STRUCT-04 [DEFAULT] (systemic, once per package)
  Why: nothing mechanical stopped F1 and F2 from growing, and `fetchFn` imports the user store with only prose preventing a cycle.
  Evidence: `cat eslint.config.js` shows no `max-lines`, `max-lines-per-function`, `complexity`, `no-restricted-imports` or `no-floating-promises`.
  Fix: add them as `warn` with the thresholds from thresholds.json (250 lines, 60 per function, complexity 12).
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: before the next Rider feature slice
F5 [Medium] [structure] the new jest toolchain is not recorded where the next session looks
  Issue: the diff adds four devDependencies (jest, jest-expo, @types/jest, react-test-renderer), a `test` script, a jest block and `"types": ["jest"]` in tsconfig; the lockfile changes by about 2,487 lines; CLAUDE.md "Verify" still says only `npx tsc --noEmit` ("Clean as of 2026-07-14").
  Where: package.json, package-lock.json, tsconfig.json, CLAUDE.md (Verify section)
  Rule: CORE-STRUCT-04 [DEFAULT] (decision flag, check 7)
  Why: `types: ["jest"]` puts `it` and `expect` into the type space of app code; the next session will not learn that `npm test` exists (conventions lens found the same gap).
  Evidence: `git diff --stat` of package-lock.json about 2,487 lines; CLAUDE.md Verify line unchanged in the diff.
  Fix: update the CLAUDE.md Verify line to `tsc`, `eslint` and `npm test`; move the jest types into a `tsconfig.test.json`.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

LENS tests (1 High, 5 Medium, 0 Low)
F6 [High] [tests] refreshAfterTimeout has no test
  Issue: the recovery path for a write that timed out but may have committed has zero coverage: the early return for non-timeout errors, found-so-`setDelivery`, gone-so-`setLoad('missing')`, the `mountedRef` guard, a failed re-read, and the call order before `showError` on both `advance` and `complete`.
  Where: app/(rider)/delivery/[id].tsx:148-161, 170, 210
  Rule: CORE-VERIFY-04 [DEFAULT]; TEST-MAINT-02 [DEFAULT]; TEST-UNIT-03 [DEFAULT]
  Why: it is the money- and state-critical recovery after a cash-collecting complete; a regression lets a rider resubmit a delivered job or see a stale status. The tests lens ran two scratch-free mutations by reading: invert `kind === 'timeout'`, drop `setLoad('missing')`, drop the `await`; all pass today.
  Path: rider submits the OTP -> `completeDelivery` times out -> `refreshAfterTimeout` -> branch -> screen state; no test exercises any branch.
  Evidence: `npx jest` = 2 suites, 14 tests pass with none naming the delivery screen; testhealth flags delivery/[id].tsx as untested.
  Fix: extract a pure `reconcileAfterTimeout(error, id, getMyDeliveries)` returning `{delivery}`, `'missing'` or `'unknown'` next to `cashDue.ts` and unit-test the five cases; this is the same extraction as F1 and F13.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: no
F7 [Medium] [tests] the raceWithAbort safety net is never exercised
  Issue: every mock rejects by itself on abort, so removing `raceWithAbort` from `fetch()`, `response.text()` or `fetchWithDeadline` leaves all 14 tests green.
  Where: __tests__/lib/fetchFn.test.ts:34-56, 144-153 against src/lib/fetchFn.ts:74-92, 111, 161, 190, 218
  Rule: CORE-VERIFY-04 [DEFAULT]; TEST-UNIT-03 [DEFAULT]
  Why: the source comment says it exists for runtimes where body reads ignore the signal, which is the F18 hang.
  Evidence: mutation "replace `raceWithAbort(x, s)` with `x`" at fetchFn.ts:111, 161, 190, 218 reasoned by reading: all tests stay green (not run).
  Fix: add a test where fetch or `text()` never settles and ignores the signal; advance GET_TIMEOUT_MS; expect `kind: 'timeout'` and, for `fetchWithDeadline`, an AbortError.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F8 [Medium] [tests] the 401 path bounded by the deadline is untested
  Issue: a stalled `clearUserData`, the post-401 abort throw, and the `getToken()` fallback race are not covered; in `beforeEach` the store token is 'token-A' so `getToken` is never called.
  Where: src/lib/fetchFn.ts:140-141, 172-180
  Rule: CORE-VERIFY-04 [DEFAULT]; TEST-UNIT-03 [DEFAULT]
  Why: the commit claims a stalled storage clear cannot hang `fetchFn`; nothing proves it.
  Evidence: removing the `raceWithAbort` around `clearUserData(requestToken)` or the abort throw leaves the 14 tests green (by reading).
  Fix: two tests: `clearUserData` never resolves; `mockStoreToken = null` and `getToken` never resolves; both expect `kind: 'timeout'`.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F9 [Medium] [tests] the explicit Authorization branch behind the token guard is untested
  Issue: `explicitAuthKey` and `bearerMatch` decide `requestToken`, which feeds the guard that stops a late 401 ending a newer sign-in; the header actually sent is never asserted.
  Where: src/lib/fetchFn.ts:143-153
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: `enrollRider` passes an explicit Bearer; mutation "always `requestToken = storedToken`" passes all tests.
  Evidence: no test asserts `mockFetch.mock.calls[0][1].headers`; mutation by reading.
  Fix: one case with an explicit header whose token differs from the store (expect `clearUserData` not called) and one asserting the header sent.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F10 [Medium] [tests] the store half of the token guard is untested
  Issue: the `expectedToken` guard and the "clear state, then `clearAuthData`" order in `clearUserData` are covered only through a mock of the store.
  Where: src/store/useUserStore.ts:36-39; __tests__/lib/fetchFn.test.ts:18-21
  Rule: TEST-MAINT-02 [DEFAULT]; TEST-UNIT-01 [DEFAULT]
  Why: deleting the store-side guard fails no test; the "newer sign-in" test passes only through the fetchFn-side guard.
  Evidence: mutation "delete the `expectedToken` guard" by reading: all 14 pass.
  Fix: add `__tests__/store/useUserStore.test.ts` with the real store, `clearAuthData` mocked: `clearUserData('old')` with token 'new' leaves state; `clearUserData('new')` clears both; `clearUserData()` clears unconditionally; `clearAuthData` runs after state is cleared.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F11 [Medium] [tests] new error-classification branches have no test
  Issue: kind `offline`, 204, empty body, invalid JSON, 4xx `console.warn` against 5xx `console.error`, the `Request failed (n)` fallback, `fieldErrors`, `safeRoutePath` id redaction and `timeoutMs = 0` are all untested.
  Where: src/lib/fetchFn.ts:185-239
  Rule: TEST-UNIT-03 [DEFAULT]
  Why: callers branch on `kind`, so a misclassification changes what the rider sees.
  Evidence: the 500 test at fetchFn.test.ts:127 does not assert the log; no test names any of the listed branches.
  Fix: one `it.each` table of (status or fetch error, body) -> (kind, message, httpStatus) plus one log-redaction test.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

LENS correctness (0 High, 2 Medium, 0 Low)
F12 [Medium] [correctness] the new 30 s write deadline can turn a committed Accept into "already taken"
  Issue: the diff adds a 30 s hard deadline to every write, but only the delivery screens got a recheck; the offer screen's Accept has none and sends no Idempotency-Key.
  Where: app/(rider)/offer/[orderId].tsx:92-103; cause src/lib/fetchFn.ts:129; src/features/rider/services/rider.service.ts:101
  Rule: none (new class); closest CORE-ERR-03 [MUST] (retried writes are idempotent)
  Why: before the diff a stuck write ended by OS socket failure; now a deterministic timeout lands after the server commits.
  Evidence: `grep Idempotency` finds only a comment in fetchFn.ts; accept is first-accept-wins on UNIQUE(order_id) so a retry returns 409 and line 97 treats 409 as "already taken".
  Fix: on `kind === 'timeout'` call `getMyDeliveries()` and route to the delivery if one exists for the order; better, send an idempotency key per accept or have the server answer a 409 for the caller's own order as success. Same gap on `api/rider/online`, `offline` and register.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: yes
F13 [Medium] [correctness] refreshAfterTimeout races the server and leaves a contradictory or wrong message (merged with the ui lens findings on the same root cause)
  Issue: (A) the refresh GET can run before the server commits, find the delivery still active and `setDelivery(old)`, so the rider resubmits an OTP for a delivered job; (B) after `advance()` times out but had committed, the refresh sets the new status and `showError` still prints the timeout banner beside it (line 171, banner at 315, never cleared); (C) after a timed-out complete that did commit, the delivery is gone from the active list so `setLoad('missing')` shows "This mission is no longer active" after the rider just collected cash; (D) an `offline` error after the server committed gives no recheck, while batch/[id].tsx `run()` refreshes on any error.
  Where: app/(rider)/delivery/[id].tsx:150-161, 167-171, 203-214, 209-211, 222-231, 315
  Rule: CORE-ERR-03 [MUST]; CORE-ERR-05 [DEFAULT] (loading, empty and error states)
  Why: the abort does not cancel the server request, so the screen can show the old state, a committed state with an error banner, or "cancelled" for a delivered job; the rider may redo the job or call support.
  Evidence: line 151 `if (!(e instanceof ApiError && e.kind === 'timeout')) return;` then `showError` runs unconditionally at 171 and 211; line 157 `else setLoad('missing')`.
  Fix: refresh on any non-4xx error as batch does; have the helper return whether state changed and skip or clear the message when it did; after a timed-out complete treat "gone from the active list" as success and `router.replace('/(rider)/home')`; send an idempotency key on complete and status writes.
  Trade-off: DO NOW | effort M (inferred) | delay compounds | needs your decision: yes

LENS security (0 High, 1 Medium, 0 Low)
F14 [Medium] [security] the session JWT is stored in plain AsyncStorage, twice
  Issue: zustand `persist` writes `token` into `user-storage` and `saveAuthData` writes `auth_token`; the diff edits both files and keeps the plain storage.
  Where: src/store/useUserStore.ts:44; src/utils/auth.ts:7-17; src/lib/fetchFn.ts:141
  Rule: CORE-SEC-04 [DEFAULT]
  Why: rider phones are shared and low-end; a rooted-device, backup or other-app read gives a live bearer token for deliveries and the handover OTP flow. Already on record in memory `followup_security_findings_2026_10_13`; reported because the diff touches the code.
  Evidence: `createJSONStorage(() => AsyncStorage)` at useUserStore.ts:44; `AsyncStorage.multiSet([[TOKEN_KEY, token], ...])` at auth.ts:8-12.
  Fix: move `auth_token` and the zustand token to expo-secure-store, `partialize` so `persist` keeps only `user` and `expiresAt`; needs a native module so it ships in the next EAS build (ask Samivan before any `eas build`).
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: yes | trigger: before the next Rider EAS build, or before signup beyond the pilot

LENS reuse (0 High, 1 Medium, 0 Low)
F15 [Medium] [reuse] the Rider app now has a second, diverged copy of the customer app's HTTP-hardening code
  Issue: the timeout ApiError kind, hard deadline, FRIENDLY_* text, GET/WRITE_TIMEOUT_MS and the token-guarded session clear exist in both Ninjasu_App/src/lib/fetchFn.ts and Ninjasu_Rider_App/src/lib/fetchFn.ts, and have already drifted: ApiError constructor order differs `(message, fieldErrors, kind, httpStatus, body)` against `(message, fieldErrors, httpStatus, kind)`; the Rider copy redacts ids from logged paths and the App does not; 403 ends the session in the App and not in the Rider; `clearUserData(expectedToken)` treats a null store token differently.
  Where: src/lib/fetchFn.ts:20-27, 36-47 against Ninjasu_App/src/lib/fetchFn.ts:20-22, 42-45
  Rule: CORE-REUSE-05 [DEFAULT]; CORE-REUSE-04 [DEFAULT]
  Why: a fix to one copy (redaction, the 401 guard) does not reach the other, and a call site pasted between repos silently swaps `httpStatus` and `kind`.
  Evidence: re-run 2026-12-09: `md5sum` Ninjasu_App/src/lib/fetchFn.ts = e34c2d26efa85b6cddb787113c945331, Ninjasu_Rider_App/src/lib/fetchFn.ts = 2e7f55349965d9f9b73012d877aa324c (different); `wc -l` App 151, Rider 243; `diff` of the two = 279 lines; policy values are equal in both (GET 30_000, WRITE 30_000, 3 FRIENDLY strings, per the reuse lens).
  Fix: add a shared-helpers registry row "request deadline / timeout kind / token-guarded 401" listing the Rider copy as an intentional variant with the reason; port the id redaction back to Ninjasu_App; align the constructor order when either repo is next touched.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no

LENS conventions (0 High, 0 Medium, 3 Low)
F16 [Low] [conventions] comments narrate old behaviour and carry tracker IDs
  Issue: fetchFn.ts:166-171 keeps "used to make a role gap look exactly like a logout"; deliveryOtp.ts:1-2 narrates the rollout; F18 and F20 appear only in fetchFn.ts:164-165 and CLAUDE.md with no definition.
  Where: src/lib/fetchFn.ts:164-171; src/features/rider/lib/deliveryOtp.ts:1-2
  Rule: CORE-STRUCT-09 [DEFAULT]
  Why: the global rule is to state only the chosen rule.
  Evidence: `grep -rn "F18\|F20" src app` finds only those two lines; the base file has the history line at ~65.
  Fix: state the rule only, for example "Accepted lengths: current 6 digits and the legacy 4."
F17 [Low] [conventions] six added lines run past 120 characters
  Issue: batch/[id].tsx:268, 269, 283, 284 (151, 137, 127 chars) and fetchFn.ts:198, 208, 214.
  Where: app/(rider)/batch/[id].tsx:268-284; src/lib/fetchFn.ts:198-214
  Rule: CORE-READ-01 [DEFAULT]
  Why: readability only.
  Evidence: `git diff -U0 | grep '^+' | awk 'length>121'` returns 6 lines.
  Fix: wrap the props one per line as the neighbouring TextInput in delivery/[id].tsx does.
F18 [Low] [conventions] `safeRoutePath(path)` is computed four times and the empty and invalid-JSON branches are the same three statements
  Issue: fetchFn.ts:213, 220, 226, 233 recompute it; lines 219-231 differ only in log text.
  Where: src/lib/fetchFn.ts:213-233
  Rule: CORE-REUSE-02 [DEFAULT]
  Why: one change to the redaction must be made in four places.
  Evidence: `grep -n "safeRoutePath(path)" src/lib/fetchFn.ts` = 4 sites.
  Fix: compute `safePath` once at the top of the try and merge the two branches.

LENS ui (0 High, 0 Medium, 0 Low)
No itemised ui finding: the one Medium the ui lens raised (the "no longer active" screen after a committed complete) has the same root cause as F13 and is merged there. Two Lows are counted under "Low not triaged".

Coverage table: changed file -> lenses that read it
app/(rider)/delivery/[id].tsx -> reuse, structure, conventions, correctness, security (diff), tests, ui
app/(rider)/batch/[id].tsx -> reuse, structure, conventions, correctness, security (diff), ui
app/(rider)/offer/[orderId].tsx (context, not changed) -> correctness
src/lib/fetchFn.ts -> reuse, structure, conventions, correctness, security, tests
src/store/useUserStore.ts -> reuse, structure, correctness, security, tests
src/features/rider/lib/deliveryOtp.ts -> reuse, structure, conventions, correctness, security, tests
__tests__/lib/fetchFn.test.ts, __tests__/rider/deliveryOtp.test.ts -> tests, correctness (names), security (token grep)
package.json, tsconfig.json, CLAUDE.md -> structure, conventions, security (diff), reuse (diff)
Files no lens read: package-lock.json (counted by diffstat only)
Coverage gaps: none (react-native-expo rules loaded)         Could not run: mutation runs (the tests verdicts for F7 to F11 are by reading); device behaviour (rendering of the 6-digit input on narrow screens, the post-timeout screens, real timeouts); eas build is never run. Project checks that did run: `tsc --noEmit` clean, eslint on changed files clean, `npx jest` 2 suites 14 tests pass.
Exempted (not graded): none
Suggestions (CONSIDER, never graded): scope the jest types to a tests tsconfig; send FRIENDLY_SERVER_MESSAGE for every 5xx and log the detail (fetchFn.ts:206-209, unchanged from base); `RN-REL-04` jest-expo and react-test-renderer were typed by hand rather than `expo install` (versions match SDK 54)
To reach C+: fix one of F1 or F2 (structure then has 1 High); to go higher, fix F1, F2 and F6, after which structure and tests are Medium-only (B- and B).
Noticed but not changed: (1) Judge process: the Rider correctness lens prompt named four areas to trace (401 guard, clear order, refresh-after-timeout, deadline), which breaks the rule that lens prompts carry no known defects; its two Medium findings (F12, F13) were found in those areas or beside them, so treat F12 and F13 as less independent than the other lenses. (2) Server-side attempt limits and lockout on delivery-complete and batch-handover were not checkable from this repo. (3) Non-diff: a11y labels on icon-only controls and a lone ActivityIndicator loader in both screens. (4) Feedback note: C:/Users/Lenovo/personal/claude/claude-assistant/good-coding-practice/feedback/2026-12-09-Ninjasu_Rider_App-full.md
Decisions for you:
F12 - options: (a) on timeout call `getMyDeliveries()` and route to the delivery, no server change; (b) add an Idempotency-Key to accept (and online/offline/register), a Backend contract change that must ship before the Rider build relies on it; (c) leave as is until pilot data shows timeouts; recommended: (a) now, (b) later with the Backend batch.
F13 - options: (a) refresh on any non-4xx error and clear or replace the banner; treat "gone after a timed-out complete" as success and go home; (b) as (a) plus an idempotency key on complete and status writes; (c) only fix the wording; recommended: (a), via the same extraction as F1 and F6.
F14 - options: (a) move tokens to expo-secure-store in the next EAS build; (b) keep AsyncStorage until the pilot ends; recommended: (a) at the next planned build, not as a special build.
Trade-off summary: DO NOW 2 | SCHEDULE 10 | DEFER 3 | SKIP 0
Low not triaged: 22 (structure 6, tests 4, correctness 4, reuse 4, security 2, ui 2; the 3 conventions Lows are itemised as F16 to F18), covered by the pre-coding brief while coding
