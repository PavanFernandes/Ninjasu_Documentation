# Review: second follow-up batch, fixes and merges (2026-12-08)

**Reviewer:** Claude. **Built by:** Antigravity. **Review fixes by:** Codex (`gpt-6.2-sol`, medium), each diff read and re-tested by Claude.

## Verdict per slice

| Slice | Review | Fix | Merged |
|---|---|---|---|
| F4 (FU1) | the form bypass now applies to POST only; an oversized PUT form gets 413 | none | BE #129 |
| F13 (FU2, R12) | check locked first and required OPEN, then the order lock. Every lock site checked: no cycle | the new `findDineInCheckId` was not classified, so `OrderRepositoryGroupFilterTest` failed. Antigravity's "22/22" did not include that test. Claude added it to `REVIEWED_UNFILTERED` | BE #130 |
| F6 | unchanged since the first review | none | BE #131 |
| F8 (FU5 stale fix) | no PICKED_UP event now returns stale | none | BE #132 |
| F10 (FU4) | all 8 brief items present; the app sends `appSource: 'RIDER'` | `goOffline` with no claim saved the whole rider row and could wipe a concurrent new claim. Codex replaced it with a guarded `UPDATE ... WHERE active_device_id IS NULL` (0 rows → 403), plus 2 tests | BE #133, Rider #12 |
| F3 | the backend derives the caller from the JWT; roles load from the DB on every request; `/riders/**` is not role-gated, so a new user can enroll | Rider app: an existing customer who tapped Sign up got 409 from `users/signup` and was stuck. Codex: a 409 continues to OTP, and verify grants RIDER | BE #134, Rider #13 |

**Tests re-run by Claude in clean copies:** F4 5, F8 56, F10 9, F3 5, F13 17. Rider `tsc` and `eslint` clean after each sync. Backend CI passed on every PR after its sync.

**`/judge quick`:** scripts only; the skill can only be started by Samivan. Every flag traced to pre-existing code:
- the add-on validation copy (F38);
- the auth screens' shared layout;
- `home.tsx` (344 → 361 lines) and `RiderServiceImpl` (287 → 323) were already over the 250-line warning.

## Rollout notes (for the deploy to main)

- **F10 and F3:** the new Rider app build must be on riders' phones before this backend deploys. Otherwise old apps can't go online (F10) or sign up (F3).

## Still open

- **F11:** Antigravity rebases it onto `feature/hardening` (now 26 commits ahead), ports its add-on rules into `validateAddonsFromBatch`, and updates F8's `nonOwnerIsRejectedBeforeReadingStatusOrLocation` to expect 404.
- **FU3 (nit):** KDS sort tiebreak `id DESC`, as a small new slice.
- **F2:** not built; it waits on the prod EC2 env question.
- **R2:** a two-thread real-Postgres test for F13, under P2.2.
