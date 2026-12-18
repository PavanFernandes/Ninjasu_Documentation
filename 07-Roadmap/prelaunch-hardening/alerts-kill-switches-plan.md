---
title: Alerts, kill switches and retention (P7.1, P7.2)
status: DONE and merged into feature/hardening 2026-12-16 (Backend #180-#182, Web #78-#80, App #83); e-mail alerts parked; not on main; not tried against a running app
---

# Alerts, kill switches and retention (wave 9)

Tracker rows P7.1 and P7.2. Merged into `feature/hardening`: Backend #180 and #181, Web admin page #78 and #79. Samivan, 2026-12-15: "start wave 9, keep building non stop".

## Constraints that shaped the design

- **Neon scales to zero** ([[reference_neon_realtime_constraints]]): no frequent DB poller. Alert checks that read only memory (Micrometer, JVM) run every 5 minutes; checks that read the database run hourly.
- **No new paid account or SDK in code.** The sink is one webhook URL (`ALERTS_WEBHOOK_URL`, Slack-compatible). Unset means the alert is only a log line.
- **Kill switch must flip without a redeploy** (a Render redeploy takes minutes), so the state is a database row, read through a 30 s cache.
- **Single backend instance** today (cache and relay assume one).
- **App and Rider are untouched** (Web got an admin page to flip the switches): a paused feature returns HTTP 503 with code `FEATURE_PAUSED` and a readable message, which the clients already show as an error message.

## P7.1 Alerts

One service, `OpsAlerts.raise(code, severity, message)`: logs `OPS_ALERT code=... severity=... owner=...` at ERROR (WARN for INFO severity), then posts to the webhook on the async executor. Per-code cooldown (default 60 min, in memory) so a stuck condition does not repeat.

| Code | Signal | Source and cadence | Threshold | First action |
|---|---|---|---|---|
| `HTTP_5XX_RATE` | share of 5xx among all requests in the window | Micrometer `http.server.requests`, every 5 min, no DB | at least 20 requests in the window and 5xx share at least 5% | read the backend log for the first stack trace; if one endpoint, pause it with the kill switch |
| `HTTP_LATENCY` | mean request time in the window | same | at least 20 requests and mean at least 2 s | check DB pool and Neon; the cold start of Neon after idle is a known cause (one slow tick is not an incident, the alert needs two in a row) |
| `JVM_HEAP` | heap used / max | `MemoryMXBean`, every 5 min | at least 90% for 3 ticks in a row | restart; then look for a leak (host is 4 GB, heap 50%) |
| `DB_POOL` | Hikari pending threads or active = max | Micrometer `hikaricp.connections.*`, every 5 min | pending above 0 for 2 ticks in a row | find the slow query; check Neon |
| `WEBHOOK_FAILURES` | non-2xx on `POST /api/webhooks/razorpay` | `http.server.requests` by `uri`, every 5 min | at least 1 in the window | bad signature (key rotated or someone probing) or a processor error: read the log; Razorpay retries only on non-2xx |
| `BACKEND_RESTARTED` | process start | `ApplicationReadyEvent` | every start, severity INFO | expected on deploy; unexpected means a crash or OOM kill |
| `STUCK_ORDERS_PAYMENT` | orders in `PENDING_PAYMENT` older than 2 h | DB, hourly | count above 0 | the hourly reconcile sweep did not settle them: check `PaymentReconciliationJob` logs |
| `STUCK_ORDERS_UNACCEPTED` | delivery or takeaway orders in `PLACED` older than 30 min | DB, hourly | count above 0 | call the shop; the customer is waiting |
| `REFUND_FAILED` | refunds that moved to `FAILED` in the last hour | DB, hourly | count above 0 | money owed to a customer: open the refund in the admin console |
| `REFUND_STUCK` | refunds in `SUBMITTING` not updated for 2 h | DB, hourly | count above 0 | the lease holder died; `reconcileStale` should pick it up: read its log |

**Owner.** Every alert carries `app.alerts.owner` (env `ALERTS_OWNER`, default `Samivan`). One owner today; the field exists so the message names who acts, and a second person is a config change.

**Not built:** error reporting with stack traces (Sentry for the backend needs an account and an SDK; the ERROR log line is the v1 hook); a restart-count metric from outside the process (the host's own monitor); DB CPU and storage (Neon console alerts, Samivan's account).

## P7.2 Kill switches

One table, five keys, one gate.

| Key | Blocks | Does NOT block |
|---|---|---|
| `SMS_OTP` | `POST /auth/send-otp` (paid SMS, so a flood across many phones costs money). New signups and OTP logins stop. | PIN login, existing sessions, admin login |
| `ORDER_PLACEMENT` | `POST /api/orders`, `POST /api/payments/checkout` | reading orders, payments of an order already placed, refunds, shop and rider work on live orders |
| `GUEST_ORDERING` | `POST /api/guest/start`, `/join`, `/orders` | the shop's staff screens, call staff |
| `SCHEDULE_CHECKOUT` | `POST` Schedule checkout | Schedule reads, cancels, refunds |
| `RIDER_LOCATION` | `POST /api/rider/location` | deliveries, status changes |

Online payments keep their existing env switch (`PAYMENTS_ONLINE_ENABLED`, needs a restart); refunds are never switchable: money already taken must always be returnable (see `PaymentReconciliationJob`).

- **Gate:** annotation `@KillSwitchGuarded(KillSwitch.X)` on the controller method, checked by one `HandlerInterceptor`. The route is visible at the method, and a new risky endpoint is one line.
- **State:** table `platform_kill_switches` (`switch_key` PK, `paused`, `reason`, `updated_at` ms, `updated_by`). No seed rows: absence means running.
- **Flip:** `PUT /api/admin/settings/kill-switches/{key}` body `{paused, reason}`; `GET /api/admin/settings/kill-switches` lists every key with its state. Admin only, written to `platform_audit_events` (`KILL_SWITCH_CHANGED`).
- **Failure mode:** a missing row or a database error means the feature runs (fail-open). A kill switch must never be the thing that takes the platform down.

## Retention

| Data | Today | Rule | Job |
|---|---|---|---|
| OTP codes on `users` (dev and e-mail flows) | cleared on verify, otherwise kept forever (4-digit code in clear text) | clear `otp` and `otp_expiry_date` when the code expired more than 1 day ago. The Message Central `sms_verification_id` is an opaque provider reference with no expiry column, so it stays | `RetentionJob`, daily 03:50 |
| Rider live location | one row per rider, never removed, so an offline rider's last position stays | delete rows not updated for 24 h | `RetentionJob`, daily |
| Delivery event coordinates (`delivery_events.lat/lng`) | kept forever | set to NULL after 90 days (Samivan, 2026-12-16): the one exception to the table being append-only; the event stays | `RetentionJob`, daily |
| Logs | stdout only; the host decides | `--log-opt max-size=50m max-file=5` in both deploy workflows (takes effect at the next deploy) | Docker |
| Idempotency keys, guest sessions | already purged daily | unchanged | existing jobs |
| `payment_webhook_events.payload` (raw Razorpay body) | kept forever | emptied after 180 days (Samivan, 2026-12-16); the row and event id stay, so dedupe still works | `RetentionJob`, daily |

## /geld review (short, table `platform_kill_switches`)

Run 2026-12-15 with `/geld` on the one table; every lens not listed was skipped as not applicable (no money, no tenancy, no new reads at scale).

| Id | Kind | Finding | Resolution |
|---|---|---|---|
| ENV-1 | risk | `ddl-auto=update` is on in prod, so Hibernate would create the table without the CHECK if the hand-run SQL is late | the code is safe either way (fail-open); the SQL file is the canonical shape, run before use |
| MODEL-1 | keep | key is a varchar PK validated by the code enum; no CHECK on the key, so a new switch needs no migration | adopted |
| INV-1 | adopt | a pause without a reason helps nobody at 3 a.m. | `CHECK (paused = false OR length(btrim(reason)) > 0)` and the API requires a reason to pause |
| PII-1 | keep | `updated_by` is the admin's user id with no foreign key (cross-domain FK-free principle) | adopted |
| TIME-1 | keep | epoch milliseconds, UTC, like every other platform table | adopted |
| ACCESS-1 | keep | read per request but cached 30 s; evicted after commit, so the flip is instant on this JVM | revisit when a second instance exists (flip then takes up to 30 s) |
| EVOL-1 | revisit | per-shop switches (pause one shop's ordering) | out of scope; `shops.is_active` exists for that |

**Verdict: APPROVED WITH CHANGES** (INV-1 adopted). The DA conditions for a platform write switch: (1) fail-open, done; (2) reason required, done; (3) audit, done; (4) refunds never switchable, done; (5) clients show a readable message, done by the 503 body. Status: reviewed by Claude inline at Samivan's "keep building non stop"; Samivan keeps the veto and has not seen the table yet. Nothing is run on Neon.

## Samivan's items

Open on 2026-12-16: an outside uptime monitor on `/actuator/health`, Neon console alerts for CPU and storage, and e-mail alerts once AWS SES exists (parked). The list below is history.

1. DONE 2026-12-16: `platform-kill-switches-migration.sql` run on Neon main by Samivan; both constraints verified by a read-only catalog query.
2. Superseded (see Alert delivery decision): no Slack or Discord. `ALERTS_WEBHOOK_URL` stays unset.
3. Point an uptime monitor at `/actuator/health` (liveness) from outside; the app cannot alert on its own death.
4. Log retention on the host (Docker `json-file` options or Render plan).
5. Decide the two open retention rows above.
6. Neon console alerts for CPU and storage.

## Status

Backend: `OpsAlerts`, `OpsMetricsEvaluator`, jobs `OpsMetricsWatchdog` (5 min, no DB), `OpsDbWatchdog` (hourly :02), `RetentionJob` (daily 03:50 UTC); `KillSwitch` + `@KillSwitchGuarded` + `KillSwitchInterceptor`, `KillSwitchService`, `AdminKillSwitchController`; `db_manual/platform-kill-switches-migration.sql` (not run); spec regenerated (additive). A test caught that a CHECK on `length(btrim(reason))` passes when reason is NULL; the SQL now says `reason IS NOT NULL AND ...`, and a DB test runs the real file. Not done on purpose: Sentry, per-shop switches, the two open retention rows, a runtime switch for online payments.

## Codex review (2026-12-16)

One blind Codex pass over the merged wave 9 diff, every claim re-checked. Fixed in Backend #181 and Web #79:

- `POST /api/payments/checkout` was not behind `ORDER_PLACEMENT` (verify and cancel stay open on purpose); `PaymentCheckoutKillSwitchTest` pins it.
- `DB_POOL` read `hikari.connections.*`; HikariCP registers `hikaricp.connections.*`. `OpsMetricsWatchdogTest` reads the real names.
- `STUCK_ORDERS_UNACCEPTED` times an online order from `paid_on`, not checkout.
- A rejected webhook task no longer spends the alert cooldown.
- The migration finds its CHECK by name and table.
- The Web dialog keeps the action it opened with and blocks confirm when the switch changed meanwhile.

Left as is: first-5-minutes webhook failure is a baseline (rare); the hourly refund window can miss a failure inside a few seconds of jitter (an overlap would double-alert); a cache miss with a full pool waits on the pool like the request itself; two admins flipping one switch in the same instant can log a stale "before"; a paused `RIDER_LOCATION` request still refreshes `last_seen_at` (the app is alive). Dismissed: retention zone (the JVM is pinned to UTC in `NinjaDeliveryServiceApplication`, so UTC wall time is right).

Lesson: guard every route that creates the thing, found by test, not by the endpoint you remembered; test a metric reader against the real meter names.

## Alert delivery decision (Samivan, 2026-12-16, decided)

- **No Slack or Discord.** The webhook sender is not used.
- **E-mail alerts are wanted, and pending** until an AWS SES e-mail setup exists (none today). The aim: instant mail for important alerts, triaged with AI help, so action is faster.
- **For now, alerts are shown in the admin page.**

## Alerts in the admin page (APPROVED by Samivan 2026-12-16; merged, Backend #182, Web #80)

Table `ops_alerts`, one row per alert that fired: `id` uuid PK, `code` varchar(40), `severity` varchar(10) CHECK (INFO, WARN, CRITICAL), `message` varchar(500), `raised_at` bigint (epoch ms, UTC), all NOT NULL; index on `raised_at DESC`. `RetentionJob` deletes rows older than 90 days. `GET /api/admin/ops/alerts` returns the latest 100; Web page `/admin/alerts`. The unused webhook sender and `ALERTS_WEBHOOK_URL` are removed. No acknowledge column in v1.

- **SQL:** `db_manual/ops-alerts-migration.sql`, run on Neon main by Samivan 2026-12-16; table, index and CHECK verified by a read-only catalog query.
- **Alternative, rejected:** keep the last 100 in memory (no SQL). Every deploy or crash would wipe the alerts that led up to it.
- **Limits:** an alert about the database being unreachable may not be saved (the log line stays); the page is seen only when someone opens it.
