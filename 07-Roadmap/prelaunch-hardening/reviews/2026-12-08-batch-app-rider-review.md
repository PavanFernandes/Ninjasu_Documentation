# Batch review: App and Rider (2026-12-08)

Branch `hardening/batch-reuse-correctness-tests` in both repos, commits ahead of `origin/feature/hardening` (App 6, Rider 2, nothing pushed). Reviewer: Codex (read-only, one brief per repo), then Claude re-checked the claims against the code.
Marks: **VERIFIED** = Claude read the code and confirmed it; **REPORTED** = Codex's claim, not yet confirmed by Claude (confirm before fixing).

## Mechanical checks (Claude ran)

- Rider: `tsc --noEmit` clean. No test runner in the repo, no tests in the diff.
- App: jest on `__tests__/cart`, `lib/fetchFn`, `orders`, `payments`: 255 of 256 pass. The one failure (`ScheduleGroupCancel` "Cancel order asks first...") is a 5 s timeout under 26 parallel suites; alone it passes 21/21, and the batch does not touch Schedule orders.
- `/judge quick` scripts (measure, smells, hardcoded, newsymbols): `useCartMutations.ts` grew 531 to 636 lines (one 554-line hook function; was already over the 400-line fail limit); a third write-timeout constant (`WRITE_TIMEOUT_MS` in `fetchFn.ts` next to 20 s in `scheduleCart.service.ts` and 30 s in `payments.service.ts`). No new hard-coded URLs or sizes. Lens pass (Claude reading for design) not run.

## Rider (2 commits)

Verdicts: `09b2c38` F48 fixes the finding (one `deliveryOtp` module; no length literal left in the screens), no test. `f15448b` F43/F18/F20 fixes it partly, no test.

| # | Where | Defect | Fix |
|---|---|---|---|
| R1 VERIFIED | `fetchFn.ts:182` | An abort while reading an error body is rethrown, so a 409 whose body stalls surfaces as a plain timeout and the "Already taken" branch is missed. | Do not rethrow in that catch; keep the status and throw `ApiError(status)` with an empty body. |
| R2 VERIFIED | `delivery/[id].tsx:194` (`submitComplete`, also `advance`) | After a timeout the screen shows the error and never re-reads the delivery; the handover may have committed, so a retry meets "already finished". (Before the batch the call hung forever, so this is a gap in the new behaviour, not a regression. The batch screen already refreshes after a failure.) | On `ApiError.kind === 'timeout'`, call `load_()` first; show the timeout text only if the delivery is still active. |
| R3 VERIFIED | `batch/[id].tsx:117` | The presigned photo `PUT` uses a raw `fetch` with no deadline, so `busy` can stay true forever. This is inside F18's scope. | Add a small exported fetch-with-deadline helper in `fetchFn.ts`, use it for the PUT. |
| R4 VERIFIED (logic) | `fetchFn.ts:158` | The 401 guard compares the request token with the in-memory token only. A request that used the disk token before the store loaded gets a 401 and clears nothing. Rider has no hydration gate. | Treat "store empty and request used the disk token" as the same session. |
| R5 VERIFIED | `useUserStore.ts` `clearUserData` | Memory is cleared before disk. If `clearAuthData()` throws, the old bearer stays on disk and the disk fallback in `fetchFn` can reuse it. | Retry or catch the disk clear; low priority. |
| R6 | repo | No test runner, so F18, F20, F43, F48 have no failing-before test (README rule unmet). | **Needs Samivan's yes:** add `jest-expo` as a devDependency, copy App's jest config, port App's `fetchFn.test.ts` and add a `deliveryOtp` test. |
| R7 REPORTED | `fetchFn.ts` | Rider keeps its own copy of the HTTP client with no drift check; App copy treats 403 differently on purpose. Unused exports in `deliveryOtp.ts`. | Nit; revisit with F49 or a shared package. |

Not a defect: login/send-OTP calls carry the session bearer and a tokenless 401 shows `SESSION_EXPIRED` (same as before the batch).

## App (6 commits)

Verdicts (Codex): F17 partly, F32 partly, F34 partly, F19 yes for one failed add, F21 partly, F43+F20 partly.

| # | Where | Defect | Fix |
|---|---|---|---|
| A1 VERIFIED | `fetchFn.ts:100-107`, `useUserStore.ts:53` | F20 not fully closed. The guard does `await getToken()` then calls an unconditional `clearUserData()`, which itself awaits `clearAuthData()` before `set(...)`. A sign-in B that lands in either gap is wiped by A's late 401. (Narrow window, Codex called it a blocker; I rate SHOULD-FIX.) Rider already has the atomic form. | Port Rider's `clearUserData(expectedToken)`: compare and `set` in one synchronous step, then clear disk; drop the `getToken` await. |
| A2 VERIFIED | `__tests__/cart/useCartMutations.test.ts` | Untracked. The tests that prove F17, F32, F34, F19 are not in any commit. | Commit it (with the F17/F32/F34/F19 commits or a test commit). |
| A3 VERIFIED | `usePlaceOrder.ts:~120` | COD timeout recovery treats ANY active order as proof the new order was placed (`getActiveOrder` then `goToOrder`). An older order still in delivery opens instead, while the new request is unresolved. | Recover only an order created after the submit (compare against order ids known before, or look up by the idempotency key / cart). |
| A4 VERIFIED (code) | `fetchFn.ts:119` | `response.json().catch(() => ({}))` swallows an abort during an error body, same as R1; a write that returns 500 headers then stalls shows a generic server error. | Same fix as R1. |
| A5 REPORTED | `useCartStore.ts:128` F17 | Order is by request start, not by server order: if PATCH B applies server-side before PATCH A, B's snapshot commits first and A's richer snapshot is discarded. Same for a GET started while a PATCH is pending. | Confirm whether per-line PATCHes are serialised (queue at `useCartMutations.ts:~440`); if yes this only affects different lines. Then decide: accept (last response wins is server order) or commit by server version. |
| A6 REPORTED | `useCartMutations.ts:124` F34 | Retry key is per hook instance, keyed by line + quantity. Reopening the customize sheet after a lost response mints a new key (double add); a distinct tap on the old instance replays the old add. | Key store outside the hook, scoped to the cart session, cleared on definite success/failure. |
| A7 REPORTED | `usePlaceOrder.ts:20` F21 | The order key is `useState` per mount (existing design). After an ambiguous result, leaving and re-entering checkout mints a new key and can place a second order. | Same design question as A3: derive the key from the cart session. Backend F26 (same cart consumed twice) is the real backstop. |
| A8 REPORTED | `useUserStore.ts:54` F32 | Logout bumps the cart generation before retiring auth; a read started during `clearAuthData()` can commit A's cart under the new generation. Test covers direct A to B only. | Bump after auth is cleared, add a logout-window test. |
| A9 REPORTED | `useCartMutations.ts:307, 286, 273` | Trailing add looks up its line only in the committed cache (second tap dropped); rollback clears the whole overlay though adds are locked per hook instance; same-key replay can commit the original whole-cart response over a newer one. | Per-line overlay rollback; confirm each with a test first. |
| A10 REPORTED | `useOnlinePayment.ts:57,123` F21 | Online recovery drops `submitting` before the pending-order lookup (double tap); payment cancel swallows an unknown result as `cancelled`. | Keep `submitting` until the lookup ends; surface unknown. |
| A11 REPORTED | `useCartStore.ts:129` F17 | A write claim invalidates an earlier GET even when the write fails; if that GET set `loading`, neither completion clears it. | Clear `loading` on invalidation. |
| A12 REPORTED | `usePlaceOrder.ts:1` | Orders now imports Payments' outcome union (and Payments imports the Orders response type): a two-way feature coupling. | Move the shared types to `shared/` (coupling guard in CLAUDE.md). |
| A13 VERIFIED, NIT | `useCartMutations.ts:473` | A failed PATCH deletes a newer pending value (3) after 2 failed. This rolls back to server truth with a toast, which is acceptable; Codex called it should-fix. | Leave. |
| NIT | various | `httpStatus`/`body` casts duplicate fields now on `ApiError`; cart UUID helper duplicates the shared one; `payments.service.ts` repeats the 30 s write default. | Fold into the batch cleanup. |

## Order of rework

1. Rider R1-R5 and App A1, A2, A4 (small, verified, one commit each with a failing-before test).
2. App A3 with A7 (one decision: how an order is recovered after an ambiguous result).
3. Confirm A5, A6, A8-A12 against the code, then fix what holds.
4. R6 once Samivan approves the test runner for Rider.

Web and Backend are not reviewed yet: Antigravity still had uncommitted work there (Backend: `assignDelivery` 404; Web: 13 files).

## Rework done (Claude, 2026-12-08, after the review)

Rider (`8bad47c`, `cecd89c`): R1 stalled error body keeps its status; R2 delivery screen re-reads after a timeout (`refreshAfterTimeout`); R3 `fetchWithDeadline` for the presigned PUT; R6 `jest-expo` added (npm), `tsconfig` `types: ["jest"]` (TypeScript 6 does not load `@types` by default), tests `__tests__/lib/fetchFn.test.ts` (11) and `__tests__/rider/deliveryOtp.test.ts` (3). Failing-before proof: against the pre-batch client 10 of 11 fetchFn tests fail; against the batch's first commit the 3 tests for R1/R3 fail. **Not fixed, on purpose:** R4 (no request can start before the store has the token, because screens render from the store token, and a disk-only clear would not stop the persisted store restoring it); R5 (set-then-clear order is what keeps the guard atomic); R7 (copy drift, nit). R2 has no test: the repo has no React Native Testing Library.

App (`d1e2862`, `6044be1`, `b61034e`): A1 `clearUserData(expectedToken)` checks and clears memory in one synchronous step, then clears disk; `fetchFn` passes the rejected token; new `__tests__/store/useUserStore.test.ts` (2 of 4 fail on the old store). A2 the cart tests are committed. A3 a timed-out COD order is recovered only if `placedOn` is after the request start (2 minute clock margin); new test fails on the old code. **Correction:** A4 is not a defect: App's `.catch(() => ({}))` keeps the HTTP status when an error body stalls (the right direction; Rider was the one that lost it). **Still open:** A5 to A12 (REPORTED, not yet confirmed), A7 (idempotency key per mount; the lasting fix is a backend lookup by key or deriving the key from the cart session, which is a design decision).
