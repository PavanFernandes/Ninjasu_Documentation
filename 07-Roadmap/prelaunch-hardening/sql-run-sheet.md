---
id: ""
title: "Pre-launch hardening: SQL run sheet"
summary: "Every SQL file the hardening work needs, in the order and at the time each must run. Nothing here has been run."
type: how-to
status: active
apps: [backend]
module: "prelaunch-hardening"
anchors:
  - { repo: backend, path: "db_manual/hardening_phones_migration.sql" }
  - { repo: backend, path: "db_manual/hardening_time_zones_migration.sql" }
  - { repo: backend, path: "db_manual/hardening_stock_mode_and_guest_index.sql" }
verified_against: "Backend feature/hardening 692dcf8; table and column names checked against the entities 2026-12-14; PhonesMigrationDbTest runs the phones script against Postgres; nothing has been run on a real database"
updated: 2026-12-14
---

# Pre-launch hardening: SQL run sheet

Owner: **Samivan** runs every statement. Claude never runs SQL against Neon. The files are in `Ninjasu_Backend/db_manual/`, each is idempotent, and each carries its own comments, checks and rollback. This sheet only gives the order. Hibernate runs with `ddl-auto=update`, so a column the release maps would appear on its own with a default; the steps below add them first so the defaults and the checks are yours.

## Order

| # | When | File and step | Kind | Notes |
|---|---|---|---|---|
| 1 | Before anything | `hardening_phones_migration.sql` step 1 (PRE-1, PRE-2, PRE-3) | read-only counts | Send the numbers back. PRE-1 expects 0 per table, PRE-2 expects 0 rows. Do not go on with a non-zero count. |
| 2 | Before anything | `hardening_time_zones_migration.sql` step 1 (PRE-1, PRE-2) | read-only counts | PRE-1: any zone other than Asia/Kolkata that has shops must be fixed by hand before step 4. |
| 3 | Before the hardening backend release deploys | `hardening_phones_migration.sql` step 2 | ALTER, UPDATE | `countries.phone_login_enabled` (set true for IN) and `bills.outlet_phone` to varchar(20). Without it the release adds the column as false and `CountryMigrationRunner` refuses to start the app. |
| 4 | Before the release deploys | `hardening_time_zones_migration.sql` step 2, then its step 3 check | ALTER, UPDATE | `shops.timezone`, `countries.default_timezone`. Step 3 check must return 0. |
| 5 | Deploy the release | | | Between 05:00 and 23:59 IST, never between midnight and a shop's business-day start hour (KOT numbers move to the business date). |
| 6 | After the release is live and the App and Rider builds are out | `hardening_phones_migration.sql` step 3 | UPDATE | Prefixes +91 on the national spelling in `users`, `shop_invites`, `guest_sessions`, `deliveries`. The release reads both spellings meanwhile. |
| 7 | Right after step 6 | `hardening_phones_migration.sql` steps 4a, 4b, 4c in that order | ADD CONSTRAINT NOT VALID, UPDATE, VALIDATE | 4b repeats step 6 for any row a stale request restored in the gap; 4c validates. |
| 8 | Any time (independent) | `hardening_stock_mode_and_guest_index.sql` step 1 | CREATE INDEX CONCURRENTLY | Outside a transaction. Check `indisvalid` afterwards. |
| 9 | Any time, after step 8 | same file, step 2 precheck, then step 3 | read-only counts, then CHECK constraints | Step 3 only when both bad-row counts are 0. |

## Not part of this sheet

- The Schedule files in the same folder (`schedule-*.sql`, `order-group-*.sql`, `payment-refunds-*.sql`, `eatnow-manual-capture-migration.sql`, `dine-in-round-off-migration.sql`, `delivery-otp-length-migration.sql`, `shop-delivery-radius-default-migration.sql`, `online-orders-decline-permission-backfill.sql`, and others) belong to the Schedule rollout and ride along when `feature/schedule` merges to `main`. Their order is in each file's header and in the Schedule branching policy; this run has not audited them.
- The 2026-12-13 signup, limiter and heap changes need no SQL.
- Test commands (device tests) are in [hardening-device-test-todo.md](../hardening-device-test-todo.md).

## Lessons from building this sheet

- `PhonesMigrationDbTest` runs the real phones script against Postgres. It found the script naming `guest_session` and `delivery` where the tables are `guest_sessions` and `deliveries` (fixed in Backend #170).
- The time-zone and stock-mode scripts have no such test yet; their table and column names were checked against the entities by hand.
