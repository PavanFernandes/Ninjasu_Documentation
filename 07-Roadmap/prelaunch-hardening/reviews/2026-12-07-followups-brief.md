# Follow-up brief for the first hardening batch (2026-12-07)

**Decided by:** Claude, with a Codex second opinion (`gpt-6.2-sol`, medium, read-only). Every Codex claim used here was re-checked in the code. Review: [2026-12-07-security-batch.md](./2026-12-07-security-batch.md).

**Rules for every item:**
- Add it as a commit on the slice's own branch, before that slice's PR.
- Add a test that fails without the change.
- Leave untouched any code the item doesn't name.

## 1. Merge now (one PR each into `feature/hardening`, after `/judge quick`)

- **F1:** `hardening/p3-f1-guest-join-code` (Backend).
- **F7:** `hardening/p3-f7-schedule-checkout-bounds` (Backend).
  - Codex advised holding F7: the checkout hash format changed, and an open checkout made with the old hash would refuse a retry.
  - **Rejected, because Schedule has never been deployed.** No production `order_groups` row holds an old hash. Only scratch data is affected.
- **F9 (Rider):** `hardening/p3-f9-sanitize-logs` (Rider app).

## 2. Small follow-up, then merge

**F13 + R12 (new, from Codex, confirmed): a dine-in void can race the bill settlement.**
- Settlement locks the check row (`TableCheckServiceImpl` `findByIdAndShopIdForUpdate`, lines 247 and 316) and marks the KOTs SERVED.
- `voidOrder` takes only the order advisory lock and never locks or checks the check.
- So a void and a settlement running at once can bill a ticket whose stock was just credited back.
- **Change:**
  - for a DINE_IN order with a `checkId`, first lock the check with `findByIdAndShopIdForUpdate`;
  - require the check to be OPEN;
  - then take the order lock as now.
  - Settlement never takes the order lock, so this lock order can't deadlock.
- **Also remove** the `if (fromStatus != CANCELLED)` check, which can never be false.

**F4 + R7: exempt form bodies from the filter, for POST only.**
- Tomcat parses POST form fields from the raw request stream, so the filter's replayed copy can't feed them. `server.tomcat.max-http-form-post-size` (256 KB) already caps them.
- PUT, PATCH and DELETE forms are read by Spring's `FormContentFilter`, which reads the wrapper's replayed stream. Keep filtering those.
- **Change:** pass through only when `method == POST` and the content type starts with `application/x-www-form-urlencoded`.
- **Test:** a POST form still binds its parameters, and an oversized PUT form gets 413.

**F9 App + R8:**
- Remove the payload dumps at `usePushRegistration.ts:101` and `pushBackground.ts:19`.
- Keep a log line with only the message type, if one is useful.

## 3. Ordered merges

1. **F6**
2. **F8**
3. **F11**, rebased on F6 and F8:
   - Port F11's rules into F6's `validateAddonsFromBatch`:
     - scope every item to the shop before the channel and tax checks;
     - check the add-on belongs to the item before checking it is available;
     - give the same 404 for an add-on that is missing and one that isn't yours.
   - Update F8's test `nonOwnerIsRejectedBeforeReadingStatusOrLocation` to expect `ResourceNotFoundException`.
   - Small fix on F8 (from Codex): when no PICKED_UP event exists, return `stale` instead of falling back to `createdAt`, so a ping from before pickup can't show.

## 4. F5 + R3: the KDS feed

- **Change:**
  - select the newest 200 by `placedOn DESC, id DESC`;
  - reverse them so the board shows oldest first;
  - log a WARN with the shop id when the cap is hit.
- **Codex disagreed.** It proposed keeping oldest-first and adding an overflow flag with "load more", arguing that the oldest open ticket is the most urgent. **Not taken:**
  - The cap only applies when more than 200 tickets are open.
  - At that point the oldest ones are almost certainly abandoned, never bumped to done.
  - Hiding new orders loses real food orders, and hiding stale ones does not.
  - An overflow flag would also change the response shape for both the Web and App KDS screens.

## 5. F10 + R1 rework: option (a), push is required for duty

Backend:
1. **`goOnline` always requires a `deviceId`, even when no claim exists.** Without one, return **400** with the message "Turn on notifications to go on duty", not 403.
2. **The claimed device must be a rider device:** a `device_tokens` row owned by the user with `appSource = RIDER`. A customer-app row from the same person must not qualify.
3. **The device id stays the same when the push token rotates.**
   - `POST /api/devices` accepts an optional `deviceId`.
   - When given and owned by the caller, update that row's token instead of creating a new row.
   - Today a token refresh creates a new row, and the rider app's refresh handler (`usePushRegistration.ts:84-87`) calls `setRegistered(newToken)`, which resets the stored `deviceId` to null. That locks the rider out mid-shift.
4. **Going offline is one conditional update:** `UPDATE riders SET is_online = false, active_device_id = NULL WHERE user_id = ? AND active_device_id = ?`. If 0 rows change, return 403. This stops an offline call from an old phone, already past the check, from clearing a new phone's claim.
5. **Unregister releases the claim:** when the deleted row is the rider's active claim, clear the claim and set the rider offline in the same transaction.
6. Duty reads (the active-deliveries list) stay ungated.

Rider app:
7. **The Online button waits for registration.** It joins the push registration already in flight (or starts one) and sends go-online only with a non-null `deviceId`.
   - Today `attemptPushRegistration` returns `false` straight away while another attempt is running.
   - Show "Allow notifications" when permission is denied, and "Couldn't register this phone, retry" for a token or registration failure.
8. **The token refresh handler stores the returned id:** `setRegistered(newToken, deviceId)`. It sends the current `deviceId` so the server keeps the same row.

**Rollout:** the new Rider app build must be on riders' phones before this backend deploys. Otherwise old apps can't go online at all.

## 6. Still to build

- **R6 (F1 Web):** new slice `hardening/p3-f1-guest-join-race` in Web. On a 409 from `/start`, the covers screen reloads the table info and switches to the join-code screen.
- **F2 and F3:** not built yet. Each needs its own review before merging. F3 waits on its decision.
