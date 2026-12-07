# Review: follow-ups to the first batch (2026-12-07)

**Reviewer:** Claude. **Built by:** Antigravity. **Checked against:** [2026-12-07-followups-brief.md](./2026-12-07-followups-brief.md).

**Method:** I read every follow-up diff against its brief item. I re-ran the backend tests in scratch copies: F4 5/5, F13 13/13, F5 31/31 and F10 4/4. Rider, Web and App pass `tsc` and pass `eslint` on source; Rider's one eslint error is in the generated `.expo/static-tmp` folder, not in source.

## Verdict per brief item

| Brief item | Status | Verdict |
|---|---|---|
| §1 F1, F7, F9 Rider: merge now | unchanged, as decided | **merge** |
| §2 F9 App + R8: payload dumps | done (both lines now log only `data.type`) | **merge** |
| §6 R6 F1 Web: 409 switches to join screen | done on Web `hardening/p3-f1-guest-join-code` (branch name differs from the brief, which is fine). `guestApiClient` is plain axios, and after the refetch `guestSessionOpen` routes to `JoinStep` | **merge** |
| §2 F4 + R7: form bypass | **partly done**: bypasses form bodies for **every** method | **fix FU1** |
| §2 F13 + R12: lock the check first | **only the dead `if` removed**; R12 not done | **fix FU2** |
| §4 F5 + R3: newest 200 | done; `id DESC` tiebreak missing | **merge**, nit FU3 |
| §5 F10: 6 server + 2 app changes | **1 of 6 server, 1 of 2 app** | **still blocked, FU4** |
| §3 F6, F8, F11 rebase + F8 stale fix | **not started** | FU5 |

## Follow-ups still open

**FU1 [Low] F4 exempts PUT, PATCH and DELETE forms too.**
- The brief said bypass only `POST` + `application/x-www-form-urlencoded`. The commit checks only the content type.
- Tomcat's `max-http-form-post-size` caps only POST. PUT, PATCH and DELETE forms are read by Spring's `FormContentFilter` with no cap at all.
- No endpoint takes forms today, so this is a gap for the future, not a live hole.
- **Fix:** add `"POST".equals(request.getMethod())` to the bypass. Add the brief's test: an oversized PUT form gets 413.

**FU2 [Medium] R12 is not built: a dine-in void can still race the bill settlement.**
- `voidOrder` still never locks or checks the table check.
- **Fix as briefed:**
  - for a DINE_IN order with a `checkId`, call `findByIdAndShopIdForUpdate` and require the check OPEN;
  - then take the order lock.
- **Test:** voiding a KOT on a closed check is refused, and the check lock is taken before the order lock.

**FU3 [Nit] F5 sort tiebreak.**
- Use `ORDER BY o.placedOn DESC, o.id DESC`, so the set of 200 is stable when two orders share a millisecond.
- Also import `Collections` instead of writing `java.util.Collections` inline.

**FU4 [High, blocks F10] Most of the R1 rework is missing.**
- **Done:**
  - `goOnline` returns 400 "Turn on notifications to go on duty" when there is no `deviceId`;
  - the Online button waits for an in-flight registration.
- **Not done:**
  - (2) the claim device must have `appSource = RIDER`; any of the user's device rows still qualifies.
  - (3) `POST /api/devices` with an optional `deviceId` that updates the token in place.
  - (4) `goOffline` as one conditional `UPDATE ... WHERE active_device_id = ?` (0 rows → 403). It is still read, check, then save, so the old-phone race remains.
  - (5) unregister releases the claim.
  - (8) the refresh handler (`usePushRegistration.ts:84-87`) still calls `setRegistered(newToken)`, which resets `deviceId` to null. **A rider whose FCM token rotates mid-shift is still locked out of every duty call.** This is the R1 bug itself.
  - (7, part) the app shows one message for every failure. The brief wanted "Allow notifications" when permission is denied, and "Couldn't register this phone, retry" when the token or registration fails (`useDeviceStore` error is `permission` vs `token_fetch` / `register_post`).

**FU5 Not started: brief §3.**
- Merge F6, then F8.
- Then rebase F11 onto them and port its rules into `validateAddonsFromBatch`.
- Update F8's test `nonOwnerIsRejectedBeforeReadingStatusOrLocation` to expect `ResourceNotFoundException`.
- Make F8 return `stale` when no PICKED_UP event exists.

**Unreported work:** F3 branches exist: Backend `hardening/p3-f3-rider-enroll-auth` (d2633fd) and Rider (2527ee4). F3 waits on its decision (is `/riders/signup` live in prod?), so I have not reviewed them.

## Merge readiness now

- **Ready** (after `/judge quick` per PR): F1 (Backend + Web), F7, F9 (App + Rider), F5.
- **After one small commit:** F4 (FU1), F13 (FU2).
- **Then:** F6 → F8 → F11 (FU5).
- **Blocked:** F10 (FU4).
