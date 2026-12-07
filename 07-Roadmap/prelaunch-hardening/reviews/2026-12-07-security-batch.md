# Review: security batch slices (2026-12-07)

**Reviewer:** Claude (Opus). **Built by:** Antigravity. **Scope:** 12 local slices, one commit each, all on a fresh `origin/feature/hardening`. Nothing is pushed and no PR exists yet.

| Repo | Slices |
|---|---|
| Backend | F1, F4, F5, F6, F7, F8, F10, F11, F13 |
| App | F9 |
| Rider app | F9, F10 |

**Method:** read every diff against the finding's Fix line in the Phase 0 report. Checked the callers each change affects (Web and App screens, cart version format, index names, `lockByKey`). Re-ran the tests myself: each backend branch was exported to a scratch copy and the tests named after each changed class were run. Ran `tsc`, `eslint` and Jest on the apps. Checked which slices conflict with `git merge-tree`. `/judge quick` was **not** run; it runs per slice at PR time.

## Verdict

| Slice | Matches the report's fix | Tests I re-ran | Verdict |
|---|---|---|---|
| F1 guest join code | yes | 7/7 | **merge** (Web race follow-up, R6) |
| F4 request size limit | yes | 4/4 | **merge** (R7 recommended) |
| F5 bounded lists | yes | 30/30 | **fix R3 first** |
| F6 KOT caps | yes | 14/14 | **merge**, before F11 (R4) |
| F7 Schedule checkout bounds | yes | 5/5 | **merge** (R9 deploy note) |
| F8 tracking scope | yes | 55/55 | **merge**, before F11 (R5) |
| F9 log sanitising (App, Rider) | mostly | App Jest 17/17, `tsc` clean, `eslint` 0 errors; Rider `tsc` and `eslint` clean | **merge** (R8 follow-up) |
| F10 rider device claim (Backend, Rider) | yes, but adds a lockout | 4/4; Rider `tsc` and `eslint` clean | **blocked on R1** |
| F11 uniform 404 | yes | 55/55 | **merge** after F6 and F8, with R4 and R5 |
| F13 void lock | yes | 13/13 | **merge** (R2 later) |

## Findings

**R1 [High, blocks F10] A rider can be locked out of going online or offline.**
- **Where:** `RiderServiceImpl.goOnline` and `goOffline`; the Rider app's `goOnline`.
- **Mechanism:** the device id comes only from push registration (`attemptPushRegistration`). It stays null when:
  - notification permission is denied,
  - the FCM token can't be fetched, or
  - the rider taps Online before registration finishes.
- **Result:** if the account already holds a device claim, `goOnline` without a device id returns 403 "Active device claim exists". `goOffline` returns 403 too.
- **Example:** a rider who loses phone A and denies notifications on phone B can never go on duty again until someone edits the database.
- **Fix options:**
  - (a) Riders must allow notifications to go on duty, since dispatch offers need push anyway. `goOnline` without a device id returns a clear "Turn on notifications to go on duty" error. A registered device can always take the claim over, which already works.
  - (b) Use a per-install id, kept in secure storage, as the claim instead of the push device row.
- **Recommendation:** (a). It's small, and every rider needs push anyway. **Needs Samivan's decision.**

**R2 [Medium] F13's test proves the lock order, not the race.**
- The new tests check that `lockByKey` runs before the load, and that test does fail without the fix. They don't run two voids at once against real Postgres.
- **Fix:** add a two-thread `EmbeddedPostgresJpaTest` under P2.2. It doesn't block this merge.

**R3 [Medium, fix before merging F5] The KDS feed hides the newest orders once there are more than 200 open ones.**
- `findKdsFeed` sorts `placedOn ASC`, and F5 caps it at 200.
- **Example:** if more than 200 orders in the last 48 hours were never bumped to a terminal status, the 200 oldest show and every new order is dropped from the kitchen screen.
- **Fix:** select the newest 200 (`DESC` plus limit), then reverse them for display. Or log a warning when the cap is hit.

**R4 [Medium] F6 and F11 conflict in `PosOrderServiceImpl`.**
- F6 replaced `loadAndValidateAddons` with `validateAddonsFromBatch`. F11 changed the old function.
- **Merge F6 first, then rebase F11 and carry its rules into F6's code:**
  - scope every item to the shop before the channel, tax and availability checks;
  - check the add-on belongs to the item before checking it is available;
  - answer with the same 404 for an add-on that is missing and one that isn't yours.
- **Risk:** a quick conflict resolution that keeps F6's side silently drops F11's add-on fix.

**R5 [Low] F8 and F11 conflict in meaning, not in text.**
- They merge cleanly, but F8's test `nonOwnerIsRejectedBeforeReadingStatusOrLocation` expects `ForbiddenException`, and F11 changes that to `ResourceNotFoundException`.
- **Fix:** merge F8 first and update that test in F11.

**R6 [Low, Web follow-up] F1's race path on the guest web.**
- `/start` now returns 409 when a party opens the table between the table-info read and the start call.
- `CoversStep` only shows the error message. It should refetch table info and switch to `JoinStep`.
- The normal path is unaffected, because `guestSessionOpen` already routes a second guest to `JoinStep`.

**R7 [Low] F4's filter empties form-encoded bodies.**
- The filter reads the input stream. Tomcat parses form parameters from the original stream, so a future `application/x-www-form-urlencoded` POST would see empty parameters. No endpoint uses forms today.
- **Fix:** skip form content types in the filter. Tomcat's `max-http-form-post-size` already caps them.

**R8 [Low] F9 leaves push payloads in the App logs.**
- `usePushRegistration.ts` (lines 101 and 105) and `pushBackground.ts` (line 19) log the full push `data` with `JSON.stringify`, which can include order details.
- The report's "login lookups log phone and email" no longer exists in the code: there is no such console call.
- Cart lat/lng are in the query string, which the new `safeRoutePath` strips.

**R9 [Low] F7 changes the checkout fingerprint format.**
- A Schedule checkout retried across the deploy is treated as a new request.
- It's acceptable, and goes in the deploy notes.

**R10 [Nits]**
- F13: `if (fromStatus != CANCELLED)` can never be false after the guard above it.
- F5: the page-size clamp is done twice, in the controller and the service.
- F8: one extra delivery-events query per location read. No App screen polls location yet.
- F6: still a third copy of the add-on validation, which F38 will merge.

**R11 [Process]**
- No slice is pushed, has a PR, a `hardening` label or the rework body block yet.
- F1's Web part (R6), F2 and F3 are not started. F2 and F3 wait on their decisions.

## Merge order into `feature/hardening`

1. F1, F13, F4, F7, F9 (App and Rider)
2. F5, after R3
3. F6
4. F8
5. F11, rebased on F6 and F8 (R4, R5)
6. F10, after the R1 decision
