# Hardening tracker

Plan, rules and decisions: [README.md](./README.md). Full evidence for each finding: [the Phase 0 report](../prelaunch-phase0-judge-report.md).

**Status values:** `open` → `in progress` → `PR open` → `merged` (into `feature/hardening`) → `shipped` (reached `main`). Also `deferred` (with a reason) and `won't fix` (with a reason).

**When a row changes:** set Status, put the PR link in PR(s) (for example `BE #130`), update the status board in the README, and add a line to its progress log when a phase step finishes.

## Phase tasks

| ID | Phase | Task | Status | PR(s) |
|---|---|---|---|---|
| P0.1 | 0 | Baseline `/judge project` on the ordering journey and restaurant side | done 2026-12-07 | report |
| P0.2 | 0 | Research Q1: Spring Modulith or ArchUnit, plus frontend boundary tool (Claude + Codex) | researched 2026-12-09: ArchUnit + dependency-cruiser | [verdicts](./phase0-research-verdicts.md) |
| P0.3 | 0 | Research Q2: OpenAPI-to-TypeScript generator (Claude + Codex) | researched 2026-12-09: hey-api types-only; pilot not run | [verdicts](./phase0-research-verdicts.md) |
| P0.4 | 0 | Research Q3: gate prod on local checks for the exact commit (Claude + Codex) | researched 2026-12-09: passes disagree, Samivan decides D4 | [verdicts](./phase0-research-verdicts.md) |
| P0.5 | 0 | Research Q4: test strategy for money and order-status flows (Claude + Codex) | researched 2026-12-09: real-DB races + hand-written matrix | [verdicts](./phase0-research-verdicts.md) |
| P0.6 | 0 | Write the research verdicts as architecture rules in this vault: rules in `01-Architecture/principles.md`, each decision as an ADR (Q3 is ADR-0021), status in `engineering-controls.md` | done 2026-12-09: principles Part 4 (21-24), ADR-0022 to ADR-0024 | docs (uncommitted) |
| P0.7 | 0 | Close decisions B1, D1 to D4, F2, F3, F57 (each recorded as an ADR or a ledger row) | done 2026-12-09 except D2 (non-blocking, step 11) and F2 (Samivan's) | [README decisions](./README.md) |
| P1.1 | 1 | Secrets: untrack `.env`, rotate keys, block secret commits (with F2) | open | |
| P1.2 | 1 | Staging on Render with its own database | open | |
| P1.3 | 1 | CI test job in all four repos (Actions is the gate for `main`, ADR-0021); later the local gate for staging promotion, running the same command | open | |
| P1.4 | 1 | Deploy the exact tested image: test -> build once -> GHCR -> deploy by digest, head-of-`main` check, pull before stop, health check, rollback, break-glass | authored 2026-12-10, NOT run (needs staging host + secrets): deploy-by-digest.yml, oasdiff job, liveness probe | |
| P1.5 | 1 | Flyway replaces `ddl-auto=update`, the `db_manual` SQL and the startup DDL runners; rehearsed on a copy of the data | open | |
| P1.6 | 1 | Backup restore drill | open | |
| P2.1 | 2 | Order-status transition tests (every legal and illegal move) | open | |
| P2.2 | 2 | Race tests: two requests on one order at once | merged 2026-12-09 into `feature/hardening` | Backend PR #138 |
| P2.3 | 2 | Paise math tests | done 2026-12-10 locally: MoneyRules.toPaise/fromPaise + tripwire test | |
| P2.4 | 2 | Saved OpenAPI baseline plus a breaking-change diff | **partly done** 2026-12-10: committed `openapi/openapi.json` plus a drift test (Backend PR #140); the `oasdiff` breaking-change gate is not built | |
| P3.1 | 3 | JVM memory flags in the Dockerfile | MERGED 2026-12-12 (Backend PR #147): `MaxRAMPercentage=60` + `ExitOnOutOfMemoryError`; prod RAM is 3.7 GiB (a 4 GB instance), measured with `free -h` on the host 2026-12-13, NO swap; the 8 GB belief was wrong, so 60% gives only about a 2.2 GB heap: re-tune the percentage (open); image build not run (no Docker locally) | |
| P3.2 | 3 | Isolate `NinjaDeliveryServiceApplicationTests` from prod Neon | MERGED 2026-12-12 (Backend PR #148): Samivan chose DELETE (empty test, ran nowhere); the 4 workflow exclusions and the CLAUDE.md guard lines removed; root cause (committed fallback prod credentials in `application.properties`) stays F2/P1.1 | |
| P3.3 | 3 | App shows Decline without `ONLINE_ORDERS_DECLINE`, and staff then get signed out (with F20) | PARTLY BUILT 2026-12-11, App PR #72 (`hardening/p3-3-decline-permission`): Decline hidden on the shop orders screen without the permission (route now loads access via `useShopId`). OPEN: the notification Decline button still shows to everyone (store is session-only, empty in a background handler) and `fetchFn` still clears the session on any 403 (backend 403 = authenticated but not allowed, 401 = bad token). DECIDED by Samivan 2026-12-13, NOT BUILT: remove the Decline button from the notification (Decline stays on the in-app orders screen) and make `fetchFn` sign out on 401 only; a 403 shows an error and keeps the session | |
| P3.4 | 3 | KOT period key uses the calendar date while bills use the business day | done (merged #144, 2026-12-10): KOT period key = `BusinessDayResolver.today(shop)`, Backend PR #144 into `feature/hardening`; plan [phones-and-time-zones-plan](./phones-and-time-zones-plan.md) | |
| P3.5 | 3 | Eat Now accepts orders outside shop opening hours (no server check; only the dine-in QR gate reads the hours) | MERGED 2026-12-12 (Backend PR #146): gap confirmed; checkout-only gate in `OrderAssembler` via new `util/ShopHours`, also used by the dine-in gate; 71 related tests green | |
| P4.1 | 4 | Server-owned `allowedActions` and one guarded status writer | DA done 2026-12-12: proceed with conditions C1-C8, 5 slices, slice 1 merged (BE #165, `OrderLegality` table); slice 2a merged (BE #168, `allowedActions` on the seller and customer order reads); slice 2b rider delivery needs a delivery legality table first (the rules sit inline in `DeliveryServiceImpl` plus `BatchRun`); slice 3 client switch with the `allowedActions ?? legacy` fallback: MERGED into feature/hardening 2026-12-13 (NW #73 seller board `OrderTicket`, FE #77 seller `ShopOrdersScreen` and customer cancel in `OrderTrackingScreen`); POS KDS left on status logic until the server computes actions for POS tickets (still null); slices 4 and 5 not built: [p4-1-allowed-actions-da](./p4-1-allowed-actions-da.md) | |
| P4.2 | 4 | Generated TypeScript types in each frontend (per D1 and Q2) | types generated in Web, App, Rider (local branches, see run log) | |
| P4.3 | 4 | Dead code removal | open | |
| P4.4 | 4 | Minimal springdoc annotations so the API description is accurate | PR open (BE #163, stacked on F49) | |
| P5.1 | 5 | Phones stored as E.164 | backend release N MERGED 2026-12-12: Backend PR #143 (Codex correctness + security lenses: the delivery phone is now stored as E.164 and the admin lockout runs before phone parsing; the other findings are F58-F63) into `feature/hardening`; SQL `db_manual/hardening_phones_migration.sql` NOT run; release N+1 to do; clients: Web PR #69 merged (formatter, search matches the shown number), App #74 merged, Rider has nothing to change (only `tel:` links, which take E.164); plan [phones-and-time-zones-plan](./phones-and-time-zones-plan.md) | |
| P5.2 | 5 | Time zone per shop (IANA name) | backend PR A MERGED 2026-12-10: Backend PR #144 into `feature/hardening` (`shops.timezone`, `TimeZones` owner, INV-2, tripwire; SQL `db_manual/hardening_time_zones_migration.sql` run by Samivan 2026-12-10); PR B (DTO instants, API-1) MERGED 2026-12-12: Backend PR #145 (Codex correctness: a blank-search regression and a version-compare overflow fixed; F64 deferred). Clients: Web PR #69 merged (explicit shop zone, no IST default; DST gap/overlap rule like java.time), App #74 merged (POS history by shop business day, Schedule fallback to the device zone). Still to do: Schedule shop board zone (F65), `auditTime.ts` fixed IST offset. Deferred from the Codex review of #144: (a) changing `businessDayStartHour` mid-day can repeat KOT and bill numbers in one business day (block the change while a day is open?); (b) a DST overlap can move a business date backward (no DST zone in use today); plan [phones-and-time-zones-plan](./phones-and-time-zones-plan.md) | |
| P5.3 | 5 | Instants in UTC | open | |
| P5.4 | 5 | Currency on each order | open | |
| P5.5 | 5 | `/api/v1`, error codes and frozen enums | open | |
| P5.6 | 5 | Minimum app version (force update) in App and Rider | backend endpoint built 2026-12-10 (GET /api/app-config); App and Rider enforcement screens open | |
| P5.7 | 5 | Brand config for rebrandable frontends | open | |
| P6.1 | 6 | Backend boundary checks (per Q1) | **done** 2026-12-10, merged (Backend PR #139) | Backend #139 |
| P6.2 | 6 | Frontend dependency-cruiser boundaries (frozen baseline) | merged 2026-12-09 into `feature/hardening` | Web #66, App #69, Rider #16 |
| P6.3 | 6 | Split the 146 KB code map | open | |
| P6.4 | 6 | Put the root AI setup (root CLAUDE.md, `.claude` hooks) under version control | open | |
| P6.5 | 6 | Prune MEMORY.md | open | |
| P7.1 | 7 | Alerts with an owner (5xx and latency, JVM memory and restarts, DB pool, stuck orders, webhook and refund failures) | open | |
| P7.2 | 7 | Kill switches for risky writes; retention for OTPs, location history and logs | open | |
| P7.3 | 7 | Full staging round including the oldest supported app build | open | |
| P7.4 | 7 | `/judge project` again against the baseline, multi-agent `/security-review`, `/gcp judge deep` | open | |

## Pending reviews

| Item | What | When |
|---|---|---|
| Codex review of Backend #139 (ArchUnit) and #140 (springdoc spec) | Codex was usage-limited when both merged; Opus and Gemini 4 Carbon reviews stood in. Run `codex exec --sandbox read-only --cd <repo> - < prompt` on each merged diff and verify every claim before acting (see memory: verify Codex claims) | after 13:09 IST 2026-12-10 |

## Findings from the Phase 0 baseline

Phase mapping: secrets and CI gate → 1, tests (F50 to F56) → 2, correctness and security → 3, reuse (F36 to F49) → 4. **DO NOW** rows (F1, F2, F3, F13) are worked first, ahead of the phase order.

| ID | Sev | Lens | Finding | Triage | Effort | Phase | Status | PR(s) |
|---|---|---|---|---|---|---|---|---|
| F1 | Critical | security | Guest start bypasses the join code on an approved check | DO NOW | S | 3 | merged (BE #126, Web #63) | 2026-12-07 |
| F2 | High | security | Backend env file with an AWS-key-shaped value is tracked in git | DO NOW | S | 1 | open | |
| F3 | High | security | Public rider signup grants RIDER and returns an existing account's profile | DO NOW | S | 3 | merged (BE #134, Rider #13) | 2026-12-08 |
| F4 | High | security | Request bodies have no byte limit before binding (public webhook, guest orders, payment verify) | SCHEDULE | S | 3 | merged (BE #129) | 2026-12-08 |
| F5 | High | security | Order history and POS list endpoints take caller-controlled page sizes and unpaged ranges | SCHEDULE | S | 3 | merged (BE #128; FU3 nit open) | 2026-12-07 |
| F6 | High | security | Guest and staff KOT submissions have no cap on lines, add-ons or total quantity per item | SCHEDULE | S | 3 | merged (BE #131) | 2026-12-08 |
| F7 | High | security | Schedule checkout hashes unchecked decimal and id values before any validation | SCHEDULE | S | 3 | merged (BE #127) | 2026-12-07 |
| F8 | High | security | A completed delivery still exposes the rider's live location to the customer | SCHEDULE | S | 3 | merged (BE #132) | 2026-12-08 |
| F9 | Medium | security | Phone numbers, emails and precise coordinates are written to logs | SCHEDULE | S | 3 | merged (App #66, Rider #11) | 2026-12-07 |
| F10 | Medium | security | Rider duty endpoints ignore the active device claim | SCHEDULE | M | 3 | merged (BE #133, Rider #12) | 2026-12-08 |
| F11 | Medium | security | Out-of-scope ids answer with distinguishable errors | SCHEDULE | M | 3 | merged (BE #135) | 2026-12-08 |
| F12 | Medium | security | Remaining authenticated inputs without caps (cart add-ons, cart lines, test push, route response, slot count) | DEFER | M | 3 | PR open (BE #162): add-ons 20, lines 50, test push 10, slots 48 built; the Rider route-response cap is open | |
| F13 | High | correctness | Concurrent POS voids credit stock twice | DO NOW | S | 3 | merged (BE #130) | 2026-12-08 |
| F14 | High | correctness | KOT retries mint a fresh idempotency key (guest, staff, Web guest, App fireKot) | SCHEDULE | M | 3 | merged into feature/hardening (Backend, Web, App; verified from commit tags 2026-12-11) | |
| F15 | High | correctness | Add-on create and Eat Now cart add claim the idempotency key after the write | SCHEDULE | M | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F16 | High | correctness | Concurrent Eat Now adds overwrite each other's quantity | SCHEDULE | S | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F17 | High | correctness | App cart snapshots commit out of order | SCHEDULE | M | 3 | merged into feature/hardening (App, review rework included; verified from commit tags 2026-12-11) | |
| F18 | High | correctness | Rider app HTTP requests have no application deadline | SCHEDULE | S | 3 | merged into feature/hardening (Rider, review rework included; verified from commit tags 2026-12-11) | |
| F19 | Medium | correctness | App Eat Now add failure leaves the optimistic quantity applied | SCHEDULE | S | 3 | merged into feature/hardening (App; verified from commit tags 2026-12-11) | |
| F20 | Medium | correctness | A late 401 or 403 signs out a newer session (App and Rider) | SCHEDULE | S | 3 | merged into feature/hardening (App + Rider, review rework included; verified from commit tags 2026-12-11) | |
| F21 | Medium | correctness | App write requests have no timeout | SCHEDULE | M | 3 | merged into feature/hardening (App, review rework included; verified from commit tags 2026-12-11) | |
| F22 | Medium | correctness | Guest mutations act on check state loaded before the lock | SCHEDULE | S | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F23 | Medium | correctness | Voiding an untracked sale can credit a later tracked batch | SCHEDULE | M | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F24 | Medium | correctness | An additive restock retry applies twice | SCHEDULE | S | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F25 | Medium | correctness | Reconciliation drops extra captured payments | SCHEDULE | M | 3 | built (commit 1055b6e on feature/hardening; verified 2026-12-10) | |
| F26 | Medium | correctness | Two checkouts can consume the same cart | SCHEDULE | S | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F27 | Medium | correctness | An ambiguous refund can be resent after the lease expires | SCHEDULE | M | 3 | paging hole built (commit 21e8620; verified 2026-12-10) | |
| F28 | Medium | correctness | Schedule checkout retry can create a second Razorpay order | SCHEDULE | M | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F29 | Medium | correctness | A stale delivery transition can undo a committed staff cancellation | SCHEDULE | S | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F30 | Medium | correctness | Mapped column widths are not validated, so oversized input returns a 500 | SCHEDULE | S | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F31 | Medium | correctness | Rider location ping accepts out-of-range coordinates | SCHEDULE | S | 3 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F32 | Medium | correctness | Cart snapshots are shared across account transitions in the App | SCHEDULE | S | 3 | merged into feature/hardening (App; verified from commit tags 2026-12-11) | |
| F33 | Medium | correctness | Web guest storage fallback can restore the previous table's token | SCHEDULE | S | 3 | merged into feature/hardening (Web; verified from commit tags 2026-12-11) | |
| F34 | Medium | correctness | Cart add retries are not idempotent when the key is missing or regenerated | SCHEDULE | S | 3 | merged into feature/hardening (App; verified from commit tags 2026-12-11) | |
| F35 | Medium | correctness | POS nested and takeaway routes ignore the parent check and order type | DEFER | S | 3 | MERGED 2026-12-12: Backend PR #149 (PosOrderScope; 404 on mismatch); Codex review fixed: void checks scope before the check status | |
| F36 | High | reuse | The business day and time zone have no single owner | SCHEDULE | M | 4 | Web half merged (business-day helper); Backend half open = TIME-1 in one-way-doors-plan | |
| F37 | High | reuse | Stock-mode names are string literals at 27 sites while a StockMode enum exists unused | SCHEDULE | M | 4 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F38 | High | reuse | Add-on validation exists in three copies | SCHEDULE | M | 4 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F39 | High | reuse | Cart quantity rule, default cap and adder logic are duplicated | SCHEDULE | M | 4 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F40 | High | reuse | Refund and payment policy is copied: refund key, refund-gate, signature check, gateway error classifier | SCHEDULE | M | 4 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F41 | High | reuse | Operational limits are defined more than once and enforced at one site | SCHEDULE | S | 4 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F42 | High | reuse | The close-the-check flow is written twice (recordPayment and writeOffCheck) | SCHEDULE | M | 4 | merged into feature/hardening (Backend; verified from commit tags 2026-12-11) | |
| F43 | High | reuse | The HTTP client is forked: App addToCart and placeOrder bypass fetchFn, and the Rider fetchFn is a stale fork | SCHEDULE | M | 4 | merged into feature/hardening (App + Rider; verified from commit tags 2026-12-11) | |
| F44 | High | reuse | Razorpay sheet options are built twice and the Eat Now copy skips the shared builder | SCHEDULE | S | 4 | merged into feature/hardening (App; verified from commit tags 2026-12-11) | |
| F45 | High | reuse | The Web bill is rendered by two parallel implementations that already print differently | SCHEDULE | M | 4 | merged into feature/hardening (Web; verified from commit tags 2026-12-11) | |
| F46 | High | reuse | Web staff POS and guest app copy the menu types, draft-cart helpers and kitchen line block | SCHEDULE | M | 4 | merged into feature/hardening (Web; verified from commit tags 2026-12-11) | |
| F47 | High | reuse | App hooks and rows are copied: the Schedule groups hooks and the POS order-line row | SCHEDULE | M | 4 | merged into feature/hardening (App; verified from commit tags 2026-12-11) | |
| F48 | High | reuse | The Rider delivery and hand-over code length is defined in two screens | SCHEDULE | S | 4 | merged into feature/hardening (Rider; verified from commit tags 2026-12-11) | |
| F49 | Medium | reuse | The success response envelope is built by hand in controllers, with private ok() helpers | DEFER | L | 4 | merged (BE #161) | |
| F50 | Medium | tests | No route-level security tests for order, payment, shop-order, admin-order, webhook, guest, POS and stock routes | SCHEDULE | M | 2 | MERGED 2026-12-12: Backend PR #151 (500-case route x caller matrix; mutation-checked); Codex review: allowed rows now assert an exact 204, swagger rows added. Generated-from-spec matrix still open | |
| F51 | Medium | tests | Service-level role, permission and ownership gates are never proven to deny | SCHEDULE | M | 2 | PARTLY MERGED 2026-12-12: Backend PR #152 (9 services, 64 cases, mutation-checked); Codex review: @Modifying counts as a write, open-by-design methods asserted open. Not covered: services with existing deny tests, other-shop ownership matrix | |
| F52 | Medium | tests | AddressSearchServiceImpl SSRF host allowlist, URL parsing and error mapping are untested | SCHEDULE | S | 2 | MERGED 2026-12-12: Backend PR #150 (also found+fixed: redirect hops were not re-checked; http now rejected); Codex review: pasted URL validated before coordinates, coordinates bounded | |
| F53 | Medium | tests | Order cancel and decline compare-and-set and group-member filters are verified by annotation text | SCHEDULE | M | 2 | MERGED 2026-12-12: Backend PR #153 (27 cases on PostgreSQL; mutation-checked; Codex review fixed) | |
| F54 | Medium | tests | Schedule hold, stock-ledger and slot-capacity SQL never runs against PostgreSQL, and the checkout success path is not asserted | SCHEDULE | L | 2 | MERGED 2026-12-12: Backend PR #155 into feature/hardening (test-only, 29 new cases on PostgreSQL: hold sums, state-guarded writes, row upserts, lock races, real settler + hold checker incl. lapsed holds and last-seat/last-portion races, checkout `prepare` acquire wiring; mutation-checked 7/7 + 9/10 (survivor equivalent) + 7/7; Codex tests lens: 4 fixed, F4 shared DB-name guard deferred); CI green; `/judge quick` not run | |
| F55 | Medium | tests | The whole App POS feature has zero tests | SCHEDULE | M | 2 | merged (App #75: permissions, KOT draft pricing, fireKot service; the draft add/remove reducers sit inside `KotBuilderScreen`, extract then test; Maestro flow still open) | |
| F56 | Medium | tests | The Eat Now cart write layer has no behaviour test | SCHEDULE | M | 2 | MERGED 2026-12-12: App PR #73 into feature/hardening: the add rollback, key reuse and sequencing were already tested (F17/F19/F32/F34); added 35 cases for the guards, conflict flow, steppers and remove/select/clear/accept paths; 15 hook mutations all caught; Codex review: 5 Medium fixed | |
| F57 | Medium | tests | The Web shop test suite never gates a merge and the only POS end-to-end test is stale | SCHEDULE | M | 1 | merged (Web #71: stale e2e deleted, no mocked replacement yet; the CI test stage stays report-only) | |
| F58 | High | security | Public signup stores an unverified phone: a staff invite or an owner assignment made by phone can be claimed by whoever signs up with that phone and their own email (`RoleAdminServiceImpl:157`, `ShopServiceImpl:131`, `AuthServiceImpl:590`); found by the phones Codex security lens, predates it; verify before building | SCHEDULE | M | 3 | merged (Backend #157; an unproven self-signup phone gets a pending invite; the email residual is F70) | Codex 2026-12-12: CONFIRMED |
| F59 | High | security | `PhoneOtpRateLimiter` keeps one map entry per distinct phone and never evicts them (same pattern in `EmailOtpRateLimiter`): an unauthenticated caller can grow the heap | SCHEDULE | S | 3 | merged (Backend #156: idle-evicting `SlidingWindowLog`) | |
| F60 | High | correctness | `MessageCentralOtpServiceImpl` retries the send after a token refresh, so a lost response can send two SMS and keep only the second verification id (rule CORE-INT-01) | SCHEDULE | M | 3 | merged (Backend #156: send retried only after a definitive refusal) | |
| F61 | Medium | correctness | `PhoneNumbers`: enrollment uses the number's own region, lenient login uses the default region of the calling code; wrong only once two countries share a calling code (+1) | DEFER | S | 5 | merged (Backend #159) | |
| F62 | Medium | correctness | Phone request DTOs require 10-15 digits, which refuses a valid shorter national number once another country is enabled | DEFER | S | 5 | merged (Backend #159; Web and App phone inputs still require 10 digits until a second country is enabled) | |
| F63 | Medium | correctness | The phone backfill can race a live Hibernate full-column update that restores the national form before the CHECK is installed: quiesce or drain writers in the rollout order | SCHEDULE | S | 5 | merged (Backend #160; SQL not run, Samivan runs it) | |
| F64 | Medium | correctness | `ServiceAreaLiveGuard`: an omitted `expectedUpdatedAt` skips the version check and two versions under 1 ms apart count as equal, so an edit can overwrite a newer save | SCHEDULE | S | 3 | merged (Backend #158) | |
| F65 | Medium | correctness | The Web Schedule board and ticket card show IST; the live snapshot carries no area zone (needs a backend field, then Web) | SCHEDULE | S | 5 | merged (Backend #164 adds `timeZone` to the live snapshot; Web #72 uses it and drops the fixed IST offset in `auditTime.ts`) | |
| F66 | Medium | correctness | `PosHistoryScreen` (App): a slow response for an earlier day can overwrite the list for the day picked since (no stale-response guard) | POS | S | 5 | merged (App #76) | pre-existing; found by the Codex review of App #74 |
| F67 | High | security | Concurrent OTP checks can bypass the 3-attempt cap: the counter is read, then saved on failure, with no row lock or version (`AuthServiceImpl:367-431`, `User`); fix: reserve an attempt atomically before comparing the code | SCHEDULE | M | 3 | merged (Backend #157: the cap is one atomic UPDATE) | found by the Codex review of F58-F65, 2026-12-12 |
| F68 | High | security | PIN enrollment needs no phone proof: an email-verified user can set a phone PIN, then PIN login sets `isPhoneVerified=true` (`UserController:68-75`, `AuthServiceImpl:411-418, 470-514`); also defeats an F58 fix that trusts the flag; fix: require phone verification to enroll, stop PIN login setting the flag | SCHEDULE | M | 3 | merged (Backend #157) | same review |
| F69 | Low | correctness | REFUTED, no fix: a Schedule accept or ready that loaded the member before the group lock sees a stale status, but the write is a compare-and-set (`ScheduleCancelServiceImpl.transition` -> `transitionScheduleMember`), so a committed cancel is never overwritten and the shop gets "Order status changed". The Codex lens missed that guard. Pinned by `ScheduleStaleMemberDbTest` (BE #167) | SCHEDULE | S | 4 | closed (test PR open, BE #167) | |
| F70 | High | security | A self-signup that names someone else's phone and the attacker's own email still logs into the same user row after the real phone holder proves the phone; the pending invite then lands on a row the attacker can enter by email OTP (`AuthServiceImpl.finalizeLoginAndIssueJwt`, `UserServiceImpl` signup); needs Samivan's call: verify the phone by OTP at signup (recommended), or drop the unverified email when the phone is first proven | SCHEDULE | M | 3 | open, waiting on Samivan | Codex lens on #156-#164, 2026-12-12 |
| F71 | High | correctness | `verifyOtp` holds a database transaction and the user row during the Message Central call (rule SB-TX-02); #166 bounds it with 3 s / 8 s timeouts; fix: commit the attempt reservation, call the vendor outside any transaction, then spend the challenge in a short one | SCHEDULE | M | 3 | open (timeouts merged in Backend #166) | same lens run |
| F72 | Medium | correctness | `RouteRateLimiter`, `AddressSearchRateLimiter`, `GuestActionRateLimiter` and `McpTokenRateLimiter` keep a bucket for every key they ever saw and never evict it; move them onto `SlidingWindowLog` | DEFER | S | 5 | open | pre-existing; same lens run |
| F73 | Low | correctness | Accepted, not built: a permanent Message Central refusal inside an HTTP 200 body costs one extra token fetch and resend; `SlidingWindowLog` can exceed its 50,000-key cap by the number of racing inserts | DEFER | S | 5 | accepted | same lens run |
