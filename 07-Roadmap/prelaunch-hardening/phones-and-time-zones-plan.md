---
id: ""
type: plan
status: final
apps: [backend, web, customer, rider]
module: "prelaunch-hardening"
anchors: [P5.1, P5.2, P3.4, F36, TIME-1, INV-1]
verified_against: "Ninjasu_Backend hardening/overnight-2026-12-10 (read 2026-12-11); audit in time-zone-audit.md"
updated: 2026-12-11
---

# Country-agnostic phones and place-based time zones

Replaces P5.1 and P5.2/TIME-1 in [one-way-doors-plan](./one-way-doors-plan.md). Samivan's direction (2026-12-11, approval record there): phones work for any country, validated by that country's rules through one shared function, India only at launch, no country picker yet but the API ready for one (ISO code such as `IN`); the time zone is decided by the place and the product, through one shared owner. Facts behind the zone part: [time-zone-audit](./time-zone-audit.md).

**Plan in one paragraph.** Every phone entering the API goes through one backend function that parses it with libphonenumber, checks the country is allowed (only `IN` now) and returns E.164 (`+919876543210`); the database stores only E.164. Every time decision goes through one backend owner that returns the zone of the place: the shop (new `shops.timezone`) or the service area (existing). Responses carry `timeZone` where times are shown; timestamps that today leave without an offset leave as instants. Each client gets one phone helper and one zone-taking time helper.

## Data model review

### Summary (read this first)
**Verdict:** Design approved with 6 changes; release is blocked only by environment items that are already in the program before `main` (Flyway P1.5, isolating the prod-booting test P3.2, staging P1.2, restore drill P1.6) or your written deferral of them.

**What changes** (before → after):
- Phones: stored in whatever form the caller sent (10-digit, `91…`, `+91…`) → always E.164, through one function, with a database shape rule on identity phones.
- The same person can no longer hold two accounts under two spellings of one number, and an invite always matches the login.
- Shop time zone: IST written in about 10 places → `shops.timezone` (default `Asia/Kolkata`), read through one owner; the KOT number and POS history follow the shop's business day (fixes P3.4).
- Times sent without an offset (deliveries, riders, invites, service areas) → sent as instants with `Z`.
- New shops take their zone from their country (`countries.default_timezone`), so a shop in another country needs no code change.

**Decisions (answered by Samivan 2026-12-11)**
| # | decision | answer | what it means in the design |
|---|---|---|---|
| 1 | Allowed phone countries: where the list lives | per country we offer: phone login is enabled country by country | `countries.phone_login_enabled boolean NOT NULL DEFAULT false`, `IN` = true; `PhoneNumbers` accepts a number only if its parsed country has the flag on. Flipped by SQL until a countries admin screen exists (post-launch todo) |
| 2 | Shop time zone | the admin sets it at onboarding (shop form, admin only); the shop cannot change it. Everything is saved as instants, and people see times in their own time zone | `shops.timezone` set by the platform admin at onboarding (default from `countries.default_timezone`); not in the owner's shop form. Instants (when something happened) are shown in the viewer's device zone. The shop zone decides only calendar rules: business day, KOT numbering, report "today" and ranges, opening hours, stock reset. Schedule slots and cut-offs stay in the service area's zone |

**What geld decided for you:**
- E.164 with a shape-only database check (`^\+[1-9][0-9]{7,14}$`); country rules live in libphonenumber, so a library update never invalidates stored rows.
- The shape check goes on identity phones (`users`, `shop_invites`, `guest_sessions`, `deliveries.customer_phone`); display phones (`shops.phone`, `purchase_suppliers.phone`, `saved_delivery_addresses.alternate_phone`) stay free text; issued bills (`bills.outlet_phone`) are never rewritten.
- One release reads both phone forms, so login keeps working while the SQL runs; the next release drops the old form.
- The API takes an optional `country` (ISO 3166 alpha-2, default `IN`), never a dial code.
- Column `shops.timezone` (same word as `service_areas.timezone`), JSON field `timeZone` (same as the Schedule customer DTO and the browser `Intl` option).
- A shop serving a service area must be in the area's zone (checked when linked).
- Per-shop daily jobs stay on the IST cron until the first non-IST shop.
- `LocalDateTime` columns stay as they are (UTC by the pinned JVM) until the Flyway move.

**What must happen before deploy** (run order):
1. You run the read-only checks (PRE-1 to PRE-3 below) and send me the counts.
2. You run the expand SQL for zones (`shops.timezone`, `countries.default_timezone`) **before** the backend that maps them deploys (Hibernate `ddl-auto=update` would otherwise try a `NOT NULL` column without a default).
3. App and Rider builds that show E.164 correctly are released; then the minimum app version is raised.
4. Backend release N (tolerant phone read, writes E.164) deploys.
5. You run the phone migration SQL and the constraints.
6. Backend release N+1 removes the tolerant read.

**Unknowns that could change this:** the PRE counts (any phone in a form the migration rule does not cover, any duplicate under two spellings); whether Message Central can send outside India and at what price (you, from their dashboard, only when a second country is planned).

**Status:** FINAL 2026-12-11 (code may start; PRE-1 to PRE-3 counts are required before the phone SQL runs at the deploy) · **Verdict:** APPROVED WITH CHANGES (release blocked on environment items) · geld deep, 2026-12-11 · previous: APPROVED WITH CHANGES (pending decision 1), 2026-12-11, in one-way-doors-plan
**Target:** Neon Postgres 11+ (version unrecorded) · schema by `ddl-auto=update` (`application.properties:32`) plus hand-run `db_manual/*.sql`; no Flyway yet · pooling mode unrecorded · one Spring Boot container on EC2, JVM pinned to UTC.
**Lenses run:** 0, 1, 2, 3, 4, 6, 7, 8 · **skipped:** 5 money (no amounts change) · **reference designs:** skipped (only "known problem class" holds of the three gate conditions).
**Codex second opinion:** blind run 2026-12-11: agreed 9, Codex-only verified 5 (adopted as PHONE-1, MIG-4, INV-3, CLIENT-1, decision 2 wording), disagreements 2 (decided below in "Codex trace").
**Open inputs:** PRE-1 to PRE-3 counts.

### Design changes
The design makes the phone number one canonical value and the time zone a property of the place, each with one owner.

| # | before | after | problem it solves | why it is better | what it costs | alternative considered, why it lost |
|---|---|---|---|---|---|---|
| 1 | phone stored as sent; only the Firebase path normalises (`AuthServiceImpl:571`) | `PhoneNumbers.normalize(raw, country)` at every entry; E.164 stored | INV-1: two accounts per person, invites that never match | one value per number in every table and log | libphonenumber dependency (~1 MB metadata); 9 entry points touched | a regex per country in `countries`: goes stale, we maintain it |
| 2 | no database rule on phones | `CHECK (phone ~ '^\+[1-9][0-9]{7,14}$')` on 4 identity columns | INV-1 when a new path forgets the function | the database refuses a bad spelling | four constraints | per-country CHECK: rules belong to the library |
| 3 | IST hard-coded ~10 times; shops have no zone | `shops.timezone` + owner `TimeZones.forShop/forServiceArea/forOrder` | TIME-1, P3.4, F36 | a non-IST shop is a data change, not a code hunt | one column, ~12 call sites, a tripwire test | derive from coordinates: a lookup library for a case that does not exist yet |
| 4 | new shop has no zone source | `countries.default_timezone` fills `shops.timezone` at creation | MODEL-1 | country-agnostic without code | one column on a 1-row table | config map: duplicates what `countries` already owns (currency, tax) |
| 5 | 9 DTOs send `LocalDateTime` without offset | DTOs send `Instant` (`...Z`), entities unchanged | API-1: clients read UTC as local (Web delivery timeline likely 5 h 30 min early) | every client reads the same instant | mapper changes; spec format stays `date-time` | global Jackson serializer adding `Z`: silently wrong for any field that is really local |
| 6 | Shop and Order responses have no zone | `timeZone` on ShopDto, OrderResponse, BillResponse, report and audit responses | API-2 | clients stop assuming IST or the device zone | additive fields | clients look up the shop: extra calls, and cross-shop lists cannot |

### Tables
| table | grain | purpose | class | owner | phase | state |
|---|---|---|---|---|---|---|
| `users` (phone) | one row = one account | login identity | hot-ish (OTP fields updated) | auth | now | live |
| `shop_invites` (phone) | one row = one invite to one shop | staff invite matched at login | reference | shop admin | now | live |
| `guest_sessions` (phone) | one row = one guest at a table | dine-in guest contact | append-mostly | guest | now | live |
| `delivery` (customer_phone) | one row = one delivery | rider calls the customer | hot | delivery | now | live |
| `shops` (+timezone) | one row = one outlet | outlet master data | reference | shop | now | live |
| `countries` (+default_timezone) | one row = one country | currency, tax, default zone | reference | platform | now | live |

### Names
| name | holds | project word (grep) | clashes | verdict |
|---|---|---|---|---|
| `shops.timezone` | IANA zone id of the outlet | `service_areas.timezone` (`ServiceArea.java:43`) | none | keep |
| `countries.default_timezone` | zone a new shop in this country starts with | `timezone` as above | none | keep |
| JSON `timeZone` | zone of the place a response describes | `ScheduleCustomerDtos:60` `timeZone`; JS `Intl` option | `ScheduleContextDto` uses `timezone` (existing drift, leave) | keep |
| `PhoneNumbers` (backend util) | the one normalise/format function | none existing (grep: no class) | none | keep |
| `TimeZones` (backend owner) | zone of shop / area / order | `BusinessDayResolver`, `ServiceAreaSettings.zone()` | none (grep: no class) | keep; `ServiceAreaSettings.zone()` stays and is called by it |
| `users_phone_e164_chk`, `shop_invites_phone_e164_chk`, `guest_session_phone_e164_chk`, `delivery_customer_phone_e164_chk` | shape rule | constraint names elsewhere use `<table>_<col>_chk` (inference) | none | keep |

### Built vs plan
| element | plan says | in code | deployed | migration applied | depended on by | source |
|---|---|---|---|---|---|---|
| phone normalisation | one function, every entry | only Firebase path (`AuthServiceImpl:515,571`); DTOs accept `^[+]?[0-9]{10,15}$` (`SendOtpRequest:14`, `OtpVerifyRequest:12`, `PinLoginRequest:15`, `UserRequest:27`, `AdminCreateUserRequest:24`, `GuestStartRequest:23`, `GuestJoinRequest:18`); no rule on `InviteRequest:10`, `CreateShopRequest` owner phone | prod: same (inference) | n/a | App adds `+91` in 6 screens; Message Central `countryCode=91` (`MessageCentralOtpServiceImpl:51,116`) | code |
| phone storage | E.164 | as sent: `UserServiceImpl:61,128`, `ShopServiceImpl:123`, `RoleAdminServiceImpl:153-165`, `GuestSessionServiceImpl:153,214`; `users.phone` unique, length 20 | prod | none | login, invites, OTP limiter (keyed by raw input, `PhoneOtpRateLimiter`, in memory) | code |
| shop zone | `shops.timezone` + owner | none; see audit | n/a | n/a | — | code |
| area zone | existing owner | `ServiceAreaSettings.zone()`; two services bypass it | prod | yes | Schedule | code |

### Entity relationships
```mermaid
erDiagram
  countries ||--o{ shops : "country_code"
  countries {
    text code PK
    text currency_code
    text default_timezone "NEW"
  }
  shops {
    uuid id PK
    text country_code FK
    text timezone "NEW, IANA"
    time opening_time "local to timezone"
    int business_day_start_hour
  }
  service_areas ||--o{ shops : "serves (zone must match, checked in service)"
  service_areas {
    uuid id PK
    text timezone "IANA, existing"
  }
  users {
    uuid id PK
    text phone "CHANGED: E.164, unique, CHECK"
  }
  shop_invites {
    uuid id PK
    text phone "CHANGED: E.164, CHECK"
  }
```

### Column mapping
| table.column | type | null | default | constraint | note |
|---|---|---|---|---|---|
| `shops.timezone` | `varchar(50)` (matches `service_areas.timezone`) | not null | `'Asia/Kolkata'` | IANA checked in service (`ZoneId.of`), like `ServiceAreaValidator:72` | set at creation from `countries.default_timezone`; changed by platform admin only (decision 2) |
| `countries.default_timezone` | `varchar(50)` | not null | `'Asia/Kolkata'` | IANA checked in service | reference data |
| `users.phone` | `varchar(20)` (unchanged) | null (email-only accounts) | — | unique (existing) + `users_phone_e164_chk` | E.164 is at most 16 characters |
| `shop_invites.phone`, `guest_sessions.phone`, `deliveries.customer_phone` | unchanged | as today | — | `<table>_<col>_e164_chk` | |
No new index: phone lookups use the existing unique index; zone reads come with the shop row.

### Invariants
| # | invariant | enforced by | concurrent writers? | evidence |
|---|---|---|---|---|
| 1 | a stored identity phone is E.164 | `PhoneNumbers` + CHECK | no race | change 1-2 |
| 2 | one account per phone number | `users.phone` UNIQUE, now real because the spelling is canonical | signup races already end in the unique violation | `User.java:38` |
| 3 | phone country is allowed | `PhoneNumbers` (config list) | none | decision 1 |
| 4 | every shop has a valid IANA zone | NOT NULL + service validation | none | change 3 |
| 5 | a shop linked to a service area shares its zone | service check at link and at either zone change | admin edits only | INV-2 |
| 6 | "today" for a shop = local date of (now − start hour) in its zone | `TimeZones` + `BusinessDayResolver(zone, startHour)` | none | TIME-1 |

### Scenarios, access patterns, sizing
- S1 correctness: a user who signed up as `9876543210` logs in from an old build sending `9876543210` during the rollout → found (tolerant read), then after N+1 → found (input normalised).
- S2 correctness: an owner invited as `+91 98765 43210` logs in as `9876543210` → invite consumed.
- S3 change: a shop opens in Dubai → admin creates it with country `AE`; zone `Asia/Dubai` comes from `countries`; no code change (phone login for `AE` needs decision 1 and an OTP provider).
- S4 correctness: a 1 a.m. POS sale with start hour 5 → KOT number, bill, Web and App history all put it on the previous business day.
- Access: phone lookup by unique index (unchanged); zone read from the already-loaded shop row (no new query on hot paths). Sizing: no new table; tables are test-sized (~20 users).

### Findings
#### Must change before the next affected deploy
**INV-1 · risk · MUST** — the stored phone depends on which screen wrote it.
- Evidence: DTO patterns accept `+91…`, `91…` and 10-digit (Built vs plan); writers store the raw value (`UserServiceImpl:61`, `ShopServiceImpl:123`, `RoleAdminServiceImpl:165`); only the Firebase path normalises (fact).
- Failure: admin creates a shop with owner phone `+919876543210`; the owner logs in from the App, which sends `9876543210` → "User not found", or a second account if the App signs up (inference on the App's signup payload).
- Change: `PhoneNumbers.normalize` at every entry (send OTP, verify, PIN login, admin login start, signup, admin create, shop owner, invite, guest start/join, Firebase claim, delivery assign); the CHECK constraints.
- Cost: cheap in code; migration on prod rows (test-sized).

**MIG-1 · risk · MUST** — a login key changes format while old builds and the old backend run.
- Failure: SQL first → the old backend looks up `9876543210`, finds nothing, nobody logs in until the deploy; code first → the new backend looks up `+919876543210` in a table of 10-digit values.
- Change: release N reads both forms (`phone IN (:e164, :national)` for `IN` numbers) and writes E.164; SQL; release N+1 reads E.164 only. The OTP limiter keys on the normalised value.
- Cost: one extra release.

**MIG-2 · risk · MUST** — `'+91' || phone` can collide with a row already stored as `+91…`.
- Failure: the UPDATE aborts on the unique index halfway (or, worse, the tolerant read finds two users).
- Change: PRE-2 below; two spellings of one number are merged by hand before the UPDATE.

**MIG-3 · risk · MUST** — `ddl-auto=update` and a new `NOT NULL` column.
- Evidence: `application.properties:32`.
- Failure: the backend starts before the SQL; Hibernate tries `ADD COLUMN timezone varchar(50) NOT NULL` without a default → the statement fails on existing shops (logged, app keeps running without the column) or the entity read fails.
- Change: run the expand SQL before the deploy (step 2 of the run order); entity column `nullable = false` with `columnDefinition` carrying the default.

**API-1 · risk · MUST** — 9 DTOs send UTC wall time without an offset.
- Evidence: `JacksonConfig:15-16`; `DeliveryDto:31-32`, `DeliveryEventDto:37`, `LocationDto:19`, `RiderProfileDto:21`, `RiderAdminDto:28,31`, `CashDiscrepancyDto:20`, `PendingInviteResponse:21-22`, `ServiceAreaDto:25` (fact); Web `DeliveryTimelineDialog.tsx:52` parses them as local (fact), so it shows them 5 h 30 min early (inference: check on screen).
- Change: those DTO fields become `Instant` (mapper: `ldt.toInstant(ZoneOffset.UTC)`); an ArchUnit rule forbids `LocalDateTime` in `dto`. The spec format stays `date-time`, so generated types do not change (verify with the spec diff).
- Cost: cheap.

**TIME-3 · risk · MUST** — the KOT number resets at IST calendar midnight while bills use the business day (this is P3.4).
- Evidence: `PosOrderServiceImpl:116` `LocalDate.now(KITCHEN_ZONE)`; bills `BillServiceImpl:232,434` use resolver + start hour (fact).
- Failure: at 1 a.m. with start hour 5, KOT numbering restarts at 1 while the bill still counts the previous business day.
- Change: period key = shop business date from `TimeZones` + `BusinessDayResolver`.

#### Do now (cheap, DEFAULT)
- **TIME-1** (widened): owner `TimeZones`; `BusinessDayResolver` takes the zone; the ~10 IST sites and the two ticket-issue services (`OpsScheduleTicketIssueServiceImpl:118,210`, `ScheduleTicketIssueServiceImpl:162`) call it; tripwire test fails on `"Asia/Kolkata"`, `ZoneId.of(` outside the owners, and zero-argument `LocalDate.now()` / `LocalTime.now()`.
- **INV-2**: shop and service-area zones must match (service check).
- **MODEL-1**: `countries.default_timezone` fills a new shop's zone.
- **API-2**: `timeZone` on ShopDto, OrderResponse, BillResponse, report and audit responses (additive; `oasdiff` sees no break); audit page zone = the audited shop's.
- **API-3**: optional `country` (ISO alpha-2) on every phone-taking request; Message Central gets the country code from the parsed number.
- **PHONE-1** (Codex): two strengths of check. Signup, invite and admin create use strict validity (`isValidNumber` + allowed region); login and lookups of an existing account only parse and format (`isPossibleNumber`), so a libphonenumber metadata update can never lock out a verified user. Pin the library version; upgrade it with a test of stored numbers.
- **MIG-4** (Codex, verified `Bill.java:91` `length = 15`): `bills.outlet_phone` cannot hold an E.164 number (16 characters). Widen to 20 now (`ALTER COLUMN TYPE varchar(20)`: metadata-only for a longer varchar). Issued bills keep their stored text.
- **INV-3** (Codex, verified `Delivery.java:50` `nullable = false`): `deliveries.customer_phone` is NOT NULL but dispatch copies the customer's phone, which is null for an email-only or deleted account (`UserServiceImpl:103`). Pre-existing: an order from such an account fails at dispatch. Decide in the build: refuse dispatch with a clear message, or allow null and show "no phone" to the rider.
- **CLIENT-1** (Codex, verified by grep): clients that show or use a phone from a response: App `ProfileScreen.tsx:42` (shows the raw value), `ShopTeamTab.tsx:46` (`wa.me/<digits>`: wrong today for a 10-digit number, correct with E.164), `OnlineRidersPanel` (App, Web) and Rider `tel:` links (work with E.164), Web `GuestOrderPage.tsx:638` (`tel:` shop phone). The `+91` labels in App/Rider login, signup, verify and PIN screens describe typed input and stay until the picker. Each display goes through the client phone formatter.
- **TIME-4**: App POS history and bill compute the business day from `timeZone` + `businessDayStartHour` (`PosHistoryScreen.tsx:28-98`); Web raw device-zone sites and `auditTime.ts` fixed offset move to the zone-taking helper; Rider gets one helper; `ScheduleStateView` stops falling back to UTC.

#### Fine now, revisit at a trigger
- **TIME-5 · per-shop daily jobs**: `ItemStockResetJob` (`@Scheduled(cron = "0 0 3 * * *", zone = "Asia/Kolkata")`, closes every shop's daily periods before the IST date) and `IdempotencyKeyCleanupJob`. Trigger: first non-IST shop. Then: run every 15 minutes (half- and quarter-hour zones exist) and close per shop when its local business day has passed.
- **TIME-2**: `LocalDateTime` entity columns → `timestamptz` at the Flyway move (P1.5).
- **PHONE-later**: display phones (`shops.phone`, suppliers, alternate) normalised when parseable; trigger: second country.
- **Eat Now opening hours** are not enforced on the server (inference from the audit). Not schema: a separate tracker item.

#### Keep
- `ServiceAreaSettings.zone()` / `ServiceDateResolver` as the area-zone owner.
- Orders store instants as epoch milliseconds.
- Opening hours as `LocalTime` interpreted in the shop's zone: the correct shape for a future local time.
- `users.phone` unique; E.164 makes it mean "one account per number".
- The OTP limiter is per phone and in memory; it stays, keyed by the normalised value.

### Codex trace
| Codex point | outcome |
|---|---|
| every phone writer and lookup canonicalises (users, auth, invites, guest, shop owner, delivery) | agreed: INV-1 |
| Message Central gets calling code + national number from the parsed value | agreed: API-3 |
| limiter keyed by the canonical value | agreed: Keep / MIG-1 |
| one global `UNIQUE (phone)` on E.164 | agreed: invariant 2 |
| shop zone column with India default; Schedule keeps the area zone; country only suggests | agreed: change 3-4 |
| KOT by shop-local business date, no reset cron | agreed: TIME-3 |
| stock job global at 03:00 IST; shop-scoped idempotent sweep later | agreed: TIME-5 |
| Hibernate must not race the DDL; `NOT VALID` then `VALIDATE` | agreed: MIG-3, rollout |
| zone immutable after first financial activity | agreed: decision 2 |
| lenient lookup, strict enrolment | adopted: PHONE-1 |
| `bills.outlet_phone` length 15 | verified, adopted: MIG-4 |
| `deliveries.customer_phone` NOT NULL from a nullable source | verified, adopted: INV-3 |
| response consumers (`tel:`, `wa.me`, prefixes) | verified, adopted: CLIENT-1 |
| **disagreement:** keep offset-less fields and add new `*Instant` fields | rejected on evidence: no client appends `Z` or treats these as UTC (grep of all three clients); the only screen that displays one (Web delivery timeline) is wrong today and is fixed by the in-place change; Rider types them but never displays them. New parallel fields would double 9 DTOs for no consumer. In-place change, verified by the spec diff and a Web test |
| **disagreement:** pause writers and cut over in one maintenance window instead of a tolerant-read release | kept the tolerant read: one backend container, so no old and new server overlap; release N reads both forms with no pause. Codex's shadow-column advice applies only to overlapping servers |
| pending invite to a number that later changes hands | not adopted now: pending invites exist only for numbers with no account (`RoleAdminServiceImpl:153-165` accepts at once when the user exists) and expire; revisit with account deletion and number recycling |
| storage conversion of legacy IST rows: never blanket-cast | agreed: TIME-2 (at the Flyway move) |

### Devil's advocate trace
No separate DA ran on this change. The one-way-doors review's decision 1 (option a) is superseded by Samivan's choice; its INV-1 is absorbed and widened here.

### Rollout
| change | expand / migrate / contract | lock | old builds keep working | rollback | precondition |
|---|---|---|---|---|---|
| `shops.timezone`, `countries.default_timezone` | expand, SQL before deploy | metadata-only `ADD COLUMN ... DEFAULT` (PG 11+), brief `ACCESS EXCLUSIVE` | yes | `DROP COLUMN` (no data lost: all default) | none |
| phone tolerant read (release N) | expand | none | yes | revert | App/Rider builds that display E.164 are out; min version raised |
| phone UPDATE to E.164 | migrate | row locks on test-sized tables | yes (N reads both) | `UPDATE ... SET phone = substr(phone, 4) WHERE phone LIKE '+91%'` | PRE-1 and PRE-2 are clean |
| CHECK constraints | expand | `ADD ... NOT VALID` brief; `VALIDATE` takes `SHARE UPDATE EXCLUSIVE` | yes | `DROP CONSTRAINT` | after the UPDATE |
| drop tolerant read (N+1) | contract | none | yes (min version) | revert | a day with no national-form lookups in logs |

```sql
-- DO NOT RUN — sketch for review
-- PRE-1: phones the migration rule does not cover (expect 0 per column)
SELECT 'users', count(*) FROM public.users WHERE phone IS NOT NULL AND phone !~ '^[6-9][0-9]{9}$' AND phone !~ '^\+91[6-9][0-9]{9}$'
UNION ALL SELECT 'shop_invites', count(*) FROM public.shop_invites WHERE phone !~ '^[6-9][0-9]{9}$' AND phone !~ '^\+91[6-9][0-9]{9}$';
-- (same for guest_sessions.phone and deliveries.customer_phone)
-- PRE-2: one number under two spellings (expect 0 rows)
SELECT right(phone, 10) AS number, count(*) FROM public.users WHERE phone IS NOT NULL GROUP BY 1 HAVING count(*) > 1;
-- PRE-3: shops per country (confirms every shop can take the country default)
SELECT country_code, count(*) FROM public.shops GROUP BY 1;

-- MIG-4: room for E.164 on bill snapshots (metadata-only)
ALTER TABLE public.bills ALTER COLUMN outlet_phone TYPE varchar(20);

-- Zones expand (before the backend deploy)
ALTER TABLE public.shops ADD COLUMN timezone varchar(50) NOT NULL DEFAULT 'Asia/Kolkata';
ALTER TABLE public.countries ADD COLUMN default_timezone varchar(50) NOT NULL DEFAULT 'Asia/Kolkata';
ALTER TABLE public.countries ADD COLUMN phone_login_enabled boolean NOT NULL DEFAULT false;
UPDATE public.countries SET phone_login_enabled = true WHERE code = 'IN';

-- Phone migrate (after release N is live)
UPDATE public.users SET phone = '+91' || phone WHERE phone ~ '^[6-9][0-9]{9}$';
UPDATE public.shop_invites SET phone = '+91' || phone WHERE phone ~ '^[6-9][0-9]{9}$';
-- (same for guest_sessions.phone and deliveries.customer_phone)
ALTER TABLE public.users ADD CONSTRAINT users_phone_e164_chk CHECK (phone IS NULL OR phone ~ '^\+[1-9][0-9]{7,14}$') NOT VALID;
ALTER TABLE public.users VALIDATE CONSTRAINT users_phone_e164_chk;
-- (same pattern for the other three columns)
```

Lens 0 result:
| check | outcome | evidence | covered by |
|---|---|---|---|
| 1 one migration authority | fail | `ddl-auto=update` + hand-run `db_manual` | P1.5 Flyway (before `main`) |
| 2 no unreviewed schema writer | fail | `application.properties:32` | P1.5 |
| 3 no default path to production | fail | `NinjaDeliveryServiceApplicationTests` boots against prod Neon | P3.2 (before `main`) |
| 4 split credentials | unknown | DDL is run as `neondb_owner`; the app role is unrecorded | ask; P1.5 |
| 5 recovery | fail | restore drill not done | P1.6 / step 3 |
| 6 rehearsal on a copy | fail | no staging yet | step 5 / P1.2 |
| 7 copies of prod data | pass | none made | — |
| 8 order of rollout | pass | run order above | — |

### Design versions
| version | phase | date | what changed | why |
|---|---|---|---|---|
| 1.0 | one-way-doors | 2026-12-11 | 10-digit rule, IST owner in code | India-only default |
| 2.0 | before `main` | 2026-12-11 | E.164 + libphonenumber; `shops.timezone` + owner | Samivan: country-agnostic now |
| 2.1 | before `main` | 2026-12-11 | allowed countries as `countries.phone_login_enabled`; shop zone admin-only at onboarding; instants shown in the viewer's zone | Samivan's decisions 1 and 2 |

### Locked decisions (handoff to /gcp and /judge)
| id | decision | enforced where | code paths that must honour it |
|---|---|---|---|
| L1 | a stored identity phone is E.164 | `PhoneNumbers` + CHECK on `users`, `shop_invites`, `guest_sessions`, `deliveries.customer_phone` | every phone entry point in INV-1; Message Central send; Firebase claim |
| L2 | phone login only for countries with `countries.phone_login_enabled` | `PhoneNumbers` (strict for signup, invite, admin create; lookup of an existing account only parses: PHONE-1) | send OTP, verify, PIN, signup, invite, admin create, guest start/join |
| L3 | the API takes an optional ISO alpha-2 `country`, default `IN`; never a dial code | request DTOs | all phone-taking requests |
| L4 | `shops.timezone` is set by the platform admin at onboarding; the shop owner cannot change it | service (admin-only field) | shop create/update (admin vs owner paths), Web shop form |
| L5 | calendar rules use the place's zone: shop zone for business day, KOT, reports, opening hours, stock; area zone for Schedule | `TimeZones` + tripwire test | the ~10 IST sites, `BusinessDayResolver`, `PosOrderServiceImpl:116`, ticket-issue services |
| L6 | instants leave the API with `Z` and are shown in the viewer's device zone | DTO mappers + ArchUnit rule (no `LocalDateTime` in `dto`) + client helpers | the 9 DTOs in API-1; Web, App, Rider display helpers |
| L7 | phone rollout: release N reads both forms, SQL, release N+1 drops the national form | release order | login lookup, OTP limiter key |

### Approval record
| finding or decision | option chosen | by | date |
|---|---|---|---|
| decision 1: allowed phone countries | per country, flag on `countries` | Samivan | 2026-12-11 |
| decision 2: shop time zone | admin sets at onboarding, shop cannot change; instants shown in the viewer's zone, shop zone for calendar rules | Samivan (calendar-rule split proposed by Claude, to confirm) | 2026-12-11 |
| must-changes INV-1, MIG-1 to MIG-3, API-1, TIME-3 | as written | geld default (no objection) | 2026-12-11 |

## System design

### Components
```mermaid
flowchart LR
  App[App / Rider / Web] -->|phone + optional country| API[Spring controllers]
  API --> PN[PhoneNumbers.normalize]
  PN -->|E.164| Auth[Auth / users / invites / guest]
  PN -->|country code + national| MC[Message Central]
  Auth --> DB[(Postgres: users, shop_invites, guest_sessions, delivery)]
  API --> TZ[TimeZones]
  TZ -->|shops.timezone| DB2[(Postgres: shops, countries)]
  TZ -->|ServiceAreaSettings.zone| SA[(service_areas)]
  TZ --> BD[BusinessDayResolver zone + start hour]
  BD --> POS[KOT, bills, reports, stock, audit]
  API -->|timeZone + instants with Z| App
```

### Main flows
- **Login:** input → `PhoneNumbers.normalize(raw, country ?: IN)` → allowed-country check → limiter on E.164 → `findByPhone(E.164)` (release N: or the national form) → OTP via provider with parsed country code.
- **Business day:** a POS write loads the shop → `TimeZones.forShop(shop)` → `BusinessDayResolver.today(zone, startHour)` → KOT period key, bill date, report range.
- **Display (decision 2):** timestamps travel as instants and each client shows them in the viewer's device zone. A response carries `timeZone` only where a calendar rule needs the place: the business day, report ranges, opening hours (shop zone) and Schedule slots and cut-offs (area zone, already built).

### Decisions
| decision | options | chosen | negative consequence | revisit when |
|---|---|---|---|---|
| Phone validity rules | libphonenumber · own regex table | libphonenumber | ~1 MB metadata in backend and clients; library updates needed for numbering changes | never for stored data (shape-only CHECK) |
| Shop zone source | column from country default · derived from service area · from coordinates | column from country default | multi-zone countries need the admin to pick | a multi-zone country is opened (then coordinates lookup) |
| Allowed countries | config · `countries` column | decision 1 | a deploy to open a country | a country is opened without a code change |
| Old timestamps | change DTOs to instants · global Jackson rule | DTOs | 9 mappers touched | — |

### Isolation, tenancy, API
Single tenant per deployment (unchanged). API changes are additive (`country` in, `timeZone` out) except the phone value's format, which is a contract change handled by the tolerant release and the minimum app version.
