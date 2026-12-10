---
id: ""
type: plan
status: proposed
apps: [backend, web, customer, rider]
module: "prelaunch-hardening"
anchors: [P5.1, P5.2, P5.3, P5.4, P5.5, P5.7]
verified_against: "Ninjasu_Backend hardening/overnight-2026-12-10 @ 0562c30"
updated: 2026-12-11
---

# Step 11 one-way doors (P5.1 to P5.5, P5.7)

Scope: the "global and white-label one-way doors" of build-order step 11: E.164 phones (P5.1), a time zone per shop (P5.2), instants in UTC (P5.3), currency on each order (P5.4), `/api/v1` with error codes and frozen enums (P5.5), brand config (P5.7). P5.6 (minimum app version) is built: backend `GET /api/app-config`, force-update dialog in App and Rider (Samivan 2026-12-11: block, do not nag).

## Data model review

### Summary (read this first)
**Verdict:** None of the six is a one-way door any more; two small pre-launch changes are worth doing now, the rest wait for a real trigger (a second country, a breaking API change, a white-label customer).

Why they stopped being one-way doors: (1) every row in the database is Indian and test-sized (Sept 2026 audit: ~20 users), so each later migration is a fixed rule (`+91` prefix, `'INR'`, `'Asia/Kolkata'`), not a guess; (2) the forced update (P5.6) means old app builds can be retired, so a client-side format change no longer lives forever in the field; (3) the `oasdiff` gate (P1.4/step 8) blocks accidental breaking changes to the API.

**What changes** (if you approve):
- The shop time zone `Asia/Kolkata` is written in one place in the code instead of seven (no schema change).
- The phone columns used for login get a database rule "10-digit Indian mobile", so the later E.164 move is a mechanical `+91` prefix (schema constraint, after a read-only check you run).

**Decisions you need to make**
| # | decision | options | recommended, and why | if you pick the other option |
|---|---|---|---|---|
| 1 | P5.1 E.164 phones | (a) defer to the second country, add the 10-digit rule now · (b) convert to E.164 now · (c) defer, no rule | (a): the conversion touches login, OTP providers (Message Central is called with `countryCode=91`), invites and 8 phone columns, right before launch; the rule keeps the later move mechanical | (b) adds a pre-launch change to the login path; (c) lets a malformed phone in, and the later move needs a cleanup first |
| 2 | P5.5 `/api/v1` | (a) no prefix; additive-only rule, a breaking change gets a new path for that resource only · (b) move every route to `/api/v1` now | (a): 76 controllers, 3 clients, the security matchers and the route matrix would change for no current benefit; old builds can be forced off anyway | (b) a large pre-launch diff across all repos |
| 3 | P5.7 brand config | (a) defer until a white-label customer is signed · (b) build a brand config now | (a): no customer, no requirements; nothing in the schema blocks it later | (b) builds for an unknown customer |

**What geld decided for you:**
- P5.2: no `shops.timezone` column yet; one code owner for the zone now (TIME-1). The column is a metadata-only `ADD COLUMN ... DEFAULT 'Asia/Kolkata'` whenever a non-IST shop appears.
- P5.3: keep the current convention (JVM pinned to UTC; orders use epoch milliseconds; 16 entities use `LocalDateTime` holding UTC); no conversion to `timestamptz` before launch.
- P5.4: no `orders.currency_code` yet; the money tables that leave the system (bill, seller snapshot, order group, refund, commission card) already carry a currency.
- P5.5 error codes: an optional machine `code` on the error envelope, added when the first client needs to branch on an error; two clients already match on message text (API-1).

**What must happen before deploy (only if decision 1 = a):**
1. You run the read-only check in INV-1 (counts phones that break the rule). Expect 0 on `users` and `shop_invites`.
2. If 0: run the constraint SQL (added `NOT VALID`, then validated). If not 0: show me the rows first.
3. TIME-1 is a code change only; it ships with the next backend PR.

**Unknowns that could change this:** whether any real (non-test) phone is stored with a country code or spaces (answered by the INV-1 count); the Neon Postgres major version (fast column defaults need 11+, every Neon version qualifies).

**Status:** PROPOSED — awaiting decisions · **Verdict:** APPROVED WITH CHANGES (pending decision 1) · geld default, 2026-12-11
**Target:** Neon Postgres (single database, prod; version unrecorded, 11+) · schema by `ddl-auto=update` plus hand-run `db_manual/*.sql` (51 files) and Java migration runners (`CountryMigrationRunner`); no Flyway yet (P1.5) · one Spring Boot container on EC2 · pooling mode unrecorded.
**Lenses run:** 0 environment, 1 purpose, 2 data model, 4 time and truth, 5 money, 7 evolution and migration, 8 API · **skipped:** 3 placement (no new table), 6 performance (no hot-path change) · **reference designs:** skipped (nothing new is designed; the gate needs two of complex / costly to undo / known problem class, only "known class" holds).
**Codex second opinion:** not run (default mode).
**Open inputs:** the INV-1 count.

### Built vs plan
| element | step 11 asks | in code now | source |
|---|---|---|---|
| Phone format (P5.1) | E.164 | local 10-digit in 8 columns: `users.phone` (unique, login key), `shop_invites.phone` (invite match on login), `delivery.customer_phone`, `guest_session.phone`, `shops.phone`, `bills.outlet_phone`, `purchase_suppliers.phone`, `saved_delivery_addresses.alternate_phone`; Firebase E.164 is reduced to 10 digits and non-Indian numbers are refused (`AuthServiceImpl.normalizePhone`, :571); Message Central called with `countryCode=91` (`MessageCentralOtpServiceImpl`:51, :116); App adds `+91` in 6 screens | code (fact) |
| Shop time zone (P5.2) | IANA name per shop | none on `shops`; `service_areas.timezone` exists, validated as IANA (`ServiceAreaValidator`:72); hard-coded `Asia/Kolkata` in 7 places: `BusinessDayResolver.DEFAULT_ZONE`, `GuestSessionServiceImpl`:52, `PosOrderServiceImpl`:45, `SalesReadModelServiceImpl`:25, `ReportPdfRenderer`:46, `ReportXlsxRenderer`:42, plus two cron `zone=` strings (`ItemStockResetJob`, `IdempotencyKeyCleanupJob`) | code (fact) |
| Instants (P5.3) | UTC | JVM pinned to UTC in `main()`; `orders.placed_on` etc. are epoch milliseconds (`Long`); 16 entities use `LocalDateTime` on `timestamp` columns; prod holds some legacy rows written by an IST JVM (Sept 2026 audit, test data) | code (fact); audit memory (fact, dated) |
| Currency (P5.4) | currency on each order | `orders`: none. Present on `bills`, `order_seller_snapshot` (one row per customer order since 2b.13), `order_groups`, `payment_refunds`, `commission_rate_cards`; `shops.country_code` → `countries.currency_code`; App `formatCurrency` maps codes to symbols | code (fact) |
| API version, errors (P5.5) | `/api/v1`, error codes, frozen enums | unversioned `/api/...`, `/auth`, `/users`, `/riders`; envelope has `status, success, message, data` only; enums frozen by the committed spec + `oasdiff` job (report-only, not yet run on GitHub) | code (fact) |
| Brand config (P5.7) | rebrandable frontends | none | code (fact) |

### Findings
#### Must change before the next affected deploy
None. Nothing here blocks launch.

#### Do now (cheap, pre-launch)
**TIME-1 · risk · DEFAULT** — the business time zone is spelled seven times.
- Evidence: the seven places in Built vs plan (fact).
- Failure: the day a non-IST shop or a zone column arrives, a missed copy (a report renderer, a KOT clock) silently formats or buckets in IST: a report's "today" and the POS "today" disagree.
- Change: every Java use reads `BusinessDayResolver.DEFAULT_ZONE`; the two cron annotations use a `static final String` constant next to it (annotations need a compile-time constant). A tripwire test (same shape as `PaiseConversionTripwireTest`) fails on a new `ZoneId.of("Asia/Kolkata")` outside the owner. Register the owner in `01-Architecture/shared-helpers.md` (time-zone row).
- Cost to change now: free (code only).

**INV-1 · risk · DEFAULT (decision 1)** — "a stored login phone is a 10-digit Indian mobile" is enforced only by some code paths.
- Evidence: `normalizePhone` runs on the Firebase path only (inference: the OTP send/verify and admin create paths validate separately; not traced line by line); no database constraint (fact: `@Column(length = 20)` only).
- Failure: a phone stored as `+919876543210` or `98765 43210` by any path that skips normalisation never matches the login lookup, and the later E.164 migration's `'+91' || phone` turns it into `+91+919876543210`.
- Change (DO NOT RUN — sketch for review):
```sql
-- 1. read-only check: expect 0 and 0
SELECT count(*) FROM public.users WHERE phone IS NOT NULL AND phone !~ '^[6-9][0-9]{9}$';
SELECT count(*) FROM public.shop_invites WHERE phone !~ '^[6-9][0-9]{9}$';
-- 2. only if both are 0
ALTER TABLE public.users ADD CONSTRAINT users_phone_in_mobile_chk
  CHECK (phone IS NULL OR phone ~ '^[6-9][0-9]{9}$') NOT VALID;
ALTER TABLE public.users VALIDATE CONSTRAINT users_phone_in_mobile_chk;
ALTER TABLE public.shop_invites ADD CONSTRAINT shop_invites_phone_in_mobile_chk
  CHECK (phone ~ '^[6-9][0-9]{9}$') NOT VALID;
ALTER TABLE public.shop_invites VALIDATE CONSTRAINT shop_invites_phone_in_mobile_chk;
```
- Only the two columns that are identity lookups; display-only phones (supplier, outlet, alternate) keep free text.
- Cost to change now: cheap (tiny tables; `NOT VALID` then `VALIDATE` takes only a short lock). The constraint is dropped in the same migration that moves to E.164.

#### Fine now, revisit at a trigger
**P5.1-later · E.164** — revisit when a second country is decided. Expand: widen nothing (length 20 fits E.164); migrate `'+91' || phone` in one transaction per table with the login lookup accepting both forms for one release; contract: drop the 10-digit rule, add `^\+[1-9][0-9]{7,14}$`; Message Central gets the country code from the number.

**P5.2 update 2026-12-11:** Samivan wants the zone decided per place and product now; audit and proposed shared owner in [time-zone-audit](./time-zone-audit.md), which widens TIME-1 and this item. Pending /geld.

**P5.2-later · `shops.timezone`** — revisit when the first shop outside IST is signed. `ALTER TABLE shops ADD COLUMN timezone varchar(50) NOT NULL DEFAULT 'Asia/Kolkata'` (metadata only on Postgres 11+), validated like `service_areas.timezone`; after TIME-1 only the owner reads it.

**TIME-2 · sensitivity** — `LocalDateTime` columns are correct only while every writer runs with the JVM pinned to UTC. Revisit when a second writer (another service, a SQL job using `now()` in a non-UTC session) appears, or at the Flyway move (P1.5): convert to `timestamptz` then. Today's IST-written legacy rows are test data; if any must survive launch, list them.

**MONEY-1 · `orders.currency_code`** — revisit with the second currency: `ADD COLUMN currency_code char(3) NOT NULL DEFAULT 'INR'`, set at order creation from the shop's country, `updatable = false`. Every money record that leaves the system already carries its currency.

**API-1 · error codes** — two clients branch on message text: Web `AdminLoginForm.tsx`:128 (`message?.includes("new code")`) and App `ShopDetailView.tsx`:462 (`err.message.includes('400')`). Add an optional `code` to the error envelope (additive; the spec and generated types carry it) and move those two callers to it at the next touch of either screen. Not schema.

**API-2 · `/api/v1`** — rejected now (decision 2). Rule: changes are additive; `oasdiff` blocks a breaking change; a resource that truly needs one gets a new path (`/api/v2/<resource>`) while the old one stays until the minimum app version retires its callers.

**P5.7 · brand config** — revisit when a white-label customer is signed (decision 3). Nothing in the schema blocks it.

#### Keep (good decisions)
- `service_areas.timezone` is an IANA name and validated: the pattern for the future shop column.
- `shops.country_code` → `countries` (currency, tax system): currency and tax already hang off the country.
- Currency is snapshotted on every outward money record (bill, seller snapshot, order group, refund, commission card).
- Orders store instants as epoch milliseconds, so the busiest table has no zone ambiguity.
- The forced update (P5.6) plus the `oasdiff` gate are what turn these doors into two-way doors; keep both.

### Rollout
| change | expand / migrate / contract | lock | old builds keep working | rollback | precondition |
|---|---|---|---|---|---|
| TIME-1 | code only | none | yes | revert commit | none |
| INV-1 | expand: `ADD CONSTRAINT ... NOT VALID`, then `VALIDATE` | short `ACCESS EXCLUSIVE` for the add; `SHARE UPDATE EXCLUSIVE` for the validate | yes (the app already writes 10 digits) | `DROP CONSTRAINT` | the two counts are 0 |

### Locked decisions (handoff to /gcp and /judge) — filled at the gate
| id | decision | enforced where | code paths that must honour it |
|---|---|---|---|

### Approval record
| finding or decision | option chosen | by | date |
|---|---|---|---|
| P5.6 force update | block (dialog cannot be dismissed) | Samivan | 2026-12-11 |
| P5.1 phones (decision 1) | country-agnostic now; replaces option (a). E.164 storage, validated by libphonenumber (no regex table of our own) through ONE shared backend function, mirrored by one client helper per app. Launch allows India only (other countries cannot receive the OTP SMS): an allowed-countries list, default `IN`. No country picker now; the API takes an optional ISO country code (`IN`, not `+91`) so a later picker (chosen, or from location) needs no backend change. Design goes back through /geld before code | Samivan | 2026-12-11 |

## System design

No new component, flow or store. The decisions:

| decision | options | chosen | negative consequence | revisit when |
|---|---|---|---|---|
| How a format change reaches the field | version the API · force old builds off | force old builds off (P5.6) + additive-only API | a forced update interrupts users mid-session | a client that cannot be updated appears (third-party MCP clients read through the gateway, which pins its own paths) |
| Where the business time zone lives | per shop column now · one code owner now, column later | one code owner now | a non-IST shop needs a small migration first | the first non-IST shop |
| Phone identity format | E.164 now · 10-digit with a database rule | 10-digit + rule (pending decision 1) | the second country needs a data migration | a second country |
