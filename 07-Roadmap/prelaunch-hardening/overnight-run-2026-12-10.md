---
id: ""
type: how-to
status: run-complete-awaiting-review
apps: [backend, web, customer, rider]
module: "prelaunch-hardening"
anchors: []
verified_against: ""
updated: 2026-12-10
---

# Overnight run 2026-12-10: what was changed (Samivan asleep)

Samivan's brief (2026-12-10, before sleeping): finish wave 4, wave 5 and, if possible, step 10 (MCP v1, GET only); merge into `feature/hardening` freely (never `main`, never `feature/schedule`); do not ask permission; when stuck, review or verify and go with the recommendation; leave this note. After the run: a full Codex review round, fix issues, close the phase.

Rules of the run: nothing goes to `main` or `feature/schedule`; no deploy; no SQL run against Neon; anything needing Samivan's accounts (Render, staging DB, restore drill, live test) is written up as ready-to-run, not faked.

## Change log (newest at the bottom)

| When (IST) | Repo | What | PR / commit |
|---|---|---|---|
| 02:49 | Backend | Spec fix: a nullable enum now lists `null` among its values (the App pilot found it) | PR #141, merged |
| 02:49 | App | hey-api 0.99.0, types only, generated from the committed spec; compile-time drift check for `GET /api/orders/{id}` | PR #70, merged |
| 03:xx | Web, Rider | Generated types (+ consumer map in Web) started by background agents | in flight |
| 03:xx | Backend | One shared paise helper `MoneyRules.toPaise` / `fromPaise` replaces 9 hand-written conversions (capture validator, Eat Now checkout, refund submitter, Schedule checkout x3, route split, refund webhook, group payment, capturer) | branch `hardening/p2-3-paise-helper`, in progress |

| 03:3x | Backend | RULE CHANGE by Samivan: local commits only from here, no pushes/PRs/merges, no branch switching. Work is on local branch `hardening/overnight-2026-12-10` (renamed from `hardening/p2-3-paise-helper`), stacked on `48377fd` (the content of merged PR #141) | local only |
| 03:3x | Backend | Paise helper widened: also replaces `BigDecimal.valueOf(paise, 2)` in 6 files; tripwire test `PaiseConversionTripwireTest` fails on any hand-written conversion outside `MoneyRules`; seeded 20,000-amount round trip in `MoneyRulesTest` | local commit pending test run |
| 03:4x | Backend | `oasdiff` breaking-change job added to `ci.yml` (report-only, version 1.42.0 pinned, release checksum verified). NOT run anywhere yet: the sandbox refused to run the downloaded binary locally | local |
| 03:4x | Backend | D5 applied with the planner's recommendation: `springdoc.api-docs.enabled=false` and `swagger-ui.enabled=false` in `application.properties`, true in `application-dev.properties`; `ApiDocsOffByDefaultTest`. Samivan still owes the D5 answer; revert is two property lines. Staging/ local launcher need `SPRING_PROFILES_ACTIVE=dev` or `SPRINGDOC_API_DOCS_ENABLED=true` to serve the spec | local |

## Operating notes

- `gh pr merge N --merge --repo PavanFernandes/<Repo>` as its own command: the safety hook can then read the base branch and does not prompt.
- Before leaving a branch whose PR is unmerged: `ship.mjs park` on it, or the ship guard prompts.
- Laptop kept awake by a background PowerShell process (pid in the session scratchpad); stops when killed.

## Final note for Samivan (end of the run)

Everything below is **local commits only**: no push, PR, merge or deploy; no SQL run anywhere. Nothing reached `main`, `feature/schedule` or Neon.

### Where the work sits (review these branches)

| Repo | Branch (local) | What is on it |
|---|---|---|
| Backend | `hardening/overnight-2026-12-10` (7 commits on top of `48377fd`) | paise helper + tripwire; D5 docs off by default; oasdiff job + deploy-by-digest workflow; transition matrix, route-security matrix + a real defect fix; MCP token model; liveness probe; golden JSON |
| Web | `hardening/p4-2-generated-types-web` (3 commits) | generated types (pilot shop order), consumer map, report-only CI stages |
| Rider | `hardening/p4-2-generated-types-rider` (4 commits) | generated types (pilot GET /api/rider/deliveries), consumer map, CI stages |
| App | `feature/hardening` (+ d25a131) | consumer map (121 of 324 operations have an App consumer), report-only CI job |
| Ninjasu_MCP | `master` (new repo, 05e38d8) | the read-only MCP gateway: 27 tests pass |

### Step by step

- **Step 8 (generated types, oasdiff, consumer map): built.** Types-only hey-api in Web, App, Rider; consumer map in all three; oasdiff job authored but **not run** (the sandbox refused to execute the downloaded binary; it runs on the first PR).
- **Step 9 (tests and fixes): built except F35.** Paise helper `MoneyRules.toPaise/fromPaise` replaces ~13 hand-written conversions, with `PaiseConversionTripwireTest` failing on any new one. `OrderTransitionMatrixTest` (hand-written seller + schedule-member matrix for all 13 statuses). `RouteSecurityMatrixTest` generated from the spec: anonymous and malformed-token callers refused everywhere except a frozen PUBLIC list; customer token refused on admin/rider routes. `MoneyResponseGoldenJsonTest` pins the order and checkout JSON (field names and two-decimal amounts). **F25 and F27 were already built in earlier waves** (commits 1055b6e, 21e8620); the tracker still said open and is corrected. **F35 stays deferred** (needs POS per-route permissions, as the plan says).
- **Real defect found by the route matrix and fixed:** anonymous `GET /api/shops/my-shops` matched the public `/api/shops/*` rule and reached the controller (HTTP 500). It now needs authentication. This ships to production on the big merge: worth knowing.
- **Step 6 (deploy hardening): written, not rehearsed.** `deploy-by-digest.yml` (workflow_dispatch; test, build once, GHCR, deploy by digest, health check, auto-rollback to the previous image, break-glass needing a reason) plus an anonymous liveness probe `GET /actuator/health/liveness` (only that path is open; other actuator paths stay refused, covered by a test). It needs your accounts: staging host, `STAGING_HOST/STAGING_USER/STAGING_SSH_KEY`, `GHCR_READ_USER/GHCR_READ_TOKEN`. Flyway rehearsal needs a copy of the data and SQL from you.
- **Step 10 (MCP v1, GET only): built to the point a real client can run it, not yet run against staging.** DA verdict (`07-Roadmap/mcp-ai-readable-api/devils-advocate-2026-12-10.md`): separate gateway, scoped read-only JWT (not OAuth 2.1 for v1), restaurant first. Backend: `POST /api/mcp/tokens` (a normal signed-in user mints a token for audience customer or restaurant; restaurant needs the SHOP role; 10 per hour; 24 h default, 7 d max), own signing key, `McpScopes` = GET/HEAD only on listed paths, anything else is treated as anonymous, ADMIN/OPS roles stripped, a deactivated user loses the token at once, each call logged with the token id. Off unless **`APP_MCP_JWT_SECRET`** (base64, at least 32 bytes, different from the other two secrets) is set; **it must be set on staging to test, and never share it with the user or admin keys.** Gateway: stdio server with an allowlist, field projection and fencing of untrusted text.
- **Step 11 (launch readiness): only P5.6 backend built.** `GET /api/app-config?app=customer|rider&platform=android|ios` is public and returns the minimum version from `APP_MIN_VERSION_<APP>_<PLATFORM>` env (unset = no minimum; a malformed value serves no minimum instead of locking everyone out). **Client enforcement (the force-update screen in App and Rider) is not built**: it changes what production users see, so it needs your call on wording and on the rule (block vs nag). The rest is NOT built, on purpose. The one-way doors (E.164 phones, time zone per shop, currency per order, `/api/v1`, brand config) change schema and contracts: each needs `/geld` approval and SQL you run, so none was started. Minimum app version, kill switches, retention and alerts are small but touch every client and your ops accounts. The live test, `/judge project`, the multi-agent security review and the final merge chain are yours. Ready-to-run checklist: tracker rows P5.x and P7.x.

### Decisions I took for you (revert if you disagree)

1. D5: spec and Swagger UI off by default, on in the dev profile (two property lines to revert). Staging needs `SPRING_PROFILES_ACTIVE=dev` or `SPRINGDOC_API_DOCS_ENABLED=true` to serve the spec.
2. MCP: scoped read-only personal token, not OAuth, for v1.
3. Liveness only is public; readiness is not (it would reveal dependency state).

### Still open for you

D2, D5 answers; F2; F35; the one-way doors; the staging run of deploy-by-digest, oasdiff and the MCP client; `APP_MCP_JWT_SECRET`; the Codex review round you planned; the tracker/engineering-controls docs here are uncommitted (docs branch `docs/prelaunch-hardening`).

### Review, fixes and checks (after the run)

Self-review of the whole Backend diff (`48377fd..HEAD`: security, config, money helper, properties). One issue caught by the **full suite** (not by my targeted runs): `AuditEndpointDeclarationTest` refused the new `POST /api/mcp/tokens` as an undeclared mutation; it is now declared `@NotAudited` with the reason (the service logs the mint with user and audience; a new audit action would touch the audit enum, left for you). Also tidied a misplaced properties comment. Read-through found no other defects: MCP matching fails closed (trailing slash, encoded characters and matrix parameters are refused by the firewall or do not match), the three signing keys are checked distinct at start-up, ADMIN/OPS roles are stripped from MCP authorities.

Known limits, not fixed: an MCP token cannot be revoked before it expires (24 h default, 7 d max) except by deactivating the user or rotating `APP_MCP_JWT_SECRET`; the token rate limiter and the app-config values are per instance / per deploy.

| Check | Result |
|---|---|
| Backend full suite (`mvnw test`, minus `NinjaDeliveryServiceApplicationTests`) | 3944 tests, 0 failures (second run, after the fix) |
| Backend workflows (ci.yml, deploy-by-digest.yml) | parse as valid YAML; **not run on GitHub** (oasdiff job and deploy workflow first run on the first PR / on your staging) |
| Web | tsc, consumer map, dep-cruiser, lint (0 errors, 17 warnings), 656 unit tests: all pass |
| Rider | tsc, consumer map, dep-cruiser, lint, jest: all pass |
| App | tsc, consumer map, dep-cruiser, lint, jest: all pass |
| Ninjasu_MCP | typecheck, 27 tests: pass; its path list matches `McpScopes` |

## Codex review round (2026-12-10, after the run)

Six blind, read-only Codex reviews (high effort) ran in parallel, one per area. Each finding was checked against the code before any fix. Verdicts: **fixed**, **rejected** (with the reason), or **open** (needs Samivan or a phone). Prompts, diffs and raw outputs were kept in the session scratchpad only.

### 1. Backend MCP tokens
- **Fixed:** listed id segments matched any word, so `orders/schedule/*` already exposed `cant-make`, `count` and `live`, and a future `GET /api/orders/export` would have been exposed too. McpScopes now matches segment by segment, and an `{id}` segment must be a UUID. A test freezes the exact 19 operations allowed in the committed spec.
- **Fixed:** an MCP-signed token without `exp`, `iat` or `jti`, or one that lives longer than 168 h, is now refused.
- **Fixed:** keys that differ only in trailing zero bytes sign alike under HMAC. The startup check now treats them as equal, for the user/admin pair too.
- **Fixed:** `expiresAt` in the mint response is now the signed `exp`. The test asserts the signed lifetime at both bounds.
- **Rejected:** "GETs run payment reconciliation". Three customer GETs call `reconcileIfStale`, which converges a stale checkout to the gateway's truth, as the scheduled sweep does anyway. The token cannot choose the outcome. Documented in `McpScopes`.
- **Rejected:** an admin session can mint a token. It is the same `User`, and the MCP token drops ADMIN/OPS, so nothing is gained.
- **Rejected:** context-path mismatch (no context path is used). Rate-limit reset on restart: in-memory limiters are the project pattern.
- **Open (decision):** `GET /api/orders/{id}` returns the live delivery OTP to the customer's own MCP token. The gateway drops it, but a direct call with the token does not. Stripping it for MCP callers needs a caller flag in the service layer. Recommendation: do it before MCP is enabled in production.

### 2. Backend money
- **No changed paise value** in the 15 replaced conversions (each one compared old vs new).
- **Fixed:** the golden JSON test used the Jackson 2 mapper, but MVC writes with Jackson 3. Proof: the regenerated golden files list fields alphabetically, as production does. The test now takes the mapper from Boot's own `JacksonAutoConfiguration`.
- **Fixed:** the golden fixtures now reconcile the way checkout rounds: total rounded to the rupee, `roundOff` -0.45, checkout `amount` 21200.
- **Fixed:** the paise tripwire now also catches truncating `intValue()` / `longValue()` after a two-place shift.
- **Fixed (pre-existing bug, October):** a seller decline validated against PLACED could overwrite a concurrent ACCEPTED, because the compare-and-set allowed both. Decline now uses `markDeclinedIfStatus` (the validated status only). The embedded-Postgres race test passes.
- **Rejected:** overflow on `1E+100000000` in route split (the input is bounded by numeric(10,2) columns).

### 3. Backend ops and CI
- **Fixed:** deploy check used liveness, which turns UP before the 18 start-up runners (schema guards, backfills) finish. Readiness is now public too (no details, no DB check in its group), and the staging deploy waits for readiness.
- **Fixed (staging deploy-by-digest):** lowercase GHCR owner (the push would have failed on `PavanFernandes`); `packages: write` only on the image job; deploy job bound to a `staging` environment; SSH host fingerprint pinned; digest must be `sha256:` + 64 hex; reason must not be blank; a failed `docker run` now rolls back; previous image kept by immutable ID; fixed readiness URL with curl timeouts (the free-form health path input is gone); refuses to deploy if `~/ninja.env` has no `DB_URL`; `set -eu` replaces the action's per-line `script_stop`.
- **Fixed:** oasdiff compares against the PR's exact base commit.
- **Open (Samivan, before the first staging run):** create the GitHub environment `staging` (deployment-branch rule) holding the secrets, add `STAGING_HOST_FINGERPRINT`, and land the workflow file on the default branch (`workflow_dispatch` needs it there).
- **Rejected:** "make oasdiff blocking" (report-only is the agreed stage plan). "Springdoc on via env var outside dev" (an explicit operator choice). "Route matrix misses undocumented routes" (the spec comes from the controllers; no `@Hidden` exists). App-config placeholder edge case (low, no fix).
- **Noted, pre-existing:** the fallback DB credentials in `application.properties` (Samivan owns the rotation, security findings 2026-10-13).

### 4. MCP gateway (Ninjasu_MCP `63f1f89`)
- **Fixed:** the base URL must be https (http only for localhost) and an origin only, checked at startup; redirects are refused; id segments are `[A-Za-z0-9_-]+`, so `..` and `%2e` never match; the request URL is re-checked after building; the size cap counts bytes; a non-object JSON body or a failed body read becomes a friendly error; API error messages are fenced as untrusted text; projection passes scalars only; `deliveryLabel` is fenced; `deliveryFormattedAddress` (Schedule group detail) is dropped; `__proto__` keys are skipped; the fence test now fails if stripping is removed. 36 tests, tsc clean.

### 5. Force-update dialog (App `5b9e012`, Rider `3638fed`)
- **Fixed:** latest-request-wins (an older response can no longer apply a superseded minimum); a test for minimum `2.0.0-beta`.
- **Rejected (deliberate):** "clear the block when a later check fails". A failed check keeps the last answer. Phone test 12 covers the recovery.
- **Rejected:** Number precision on absurd version parts; anonymous request (the public route already ignores a bad token).
- **Open (phone):** iOS may refuse the update dialog while the guest login prompt is open. Phone test 11.

### 6. Generated types and consumer maps (App `5adbcbe`, Rider `fe71d11`, Web `98b4f9c` `f69defe`)
- **Fixed:** Web's vendored spec was stale (missing app-config and MCP tokens): synced, types and map regenerated. CRLF is normalised before scanning. The CI no-diff checks also fail on new untracked generated files. App got the report-only generated-types job. The stale-map message names the package script.
- **Open (known limits, written at the top of each script):** a path built from a variable alternative (`${kind}`), a base-URL constant holding an absolute origin, and a verb read from another call in the same file are not seen. The pilot contract checks do not catch a type change on a field already in the tolerated-mismatch list. Both stay report-only until improved.

### Checks run after the fixes
- Backend: related tests (11 classes, including the embedded-Postgres decline race) green after golden regeneration; full suite 3947 tests, 0 failures. Commits `bba4a27` (MCP), `c696f21` (ops/CI), `574ba3f` (golden JSON), `14a104a` (decline).
- MCP: 36/36, tsc clean. App and Rider: app-update 19/19 each, tsc clean. Web: tsc clean, consumer map current (230/326).

## Neon review round (2026-12-10, after the Codex fixes)
Two Gemini 4 Neon (medium) reviews of the most important logic only, run on the code after the Codex fixes: (1) the MCP auth chain, backend and gateway; (2) money and order state. Every finding below was checked against the code before it was fixed.

### 1. MCP auth chain
- **Open (Samivan, before MCP is switched on in prod), HIGH:** the projection lives only in the gateway, so a user who uses their MCP token directly (not through the gateway) gets raw responses. Customers get the delivery OTP, the full address with coordinates, and `razorpayOrderId`. Restaurants get customers' addresses and coordinates, and `my-shops` returns phone, GSTIN and FSSAI. Ownership checks hold on all 19 routes: nobody can read another user's or another shop's data. Recommendation: before setting `APP_MCP_JWT_SECRET` in prod, drop the same sensitive keys on the backend for MCP-token requests (one response filter keyed on the MCP audience, using the gateway's SENSITIVE_KEY list). This replaces open item "strip the OTP for MCP callers".
- **Fixed (backend `e6759fc`):** a token with `iat` in the future (e.g. `iat` = next year, `exp` = `iat` + 1 h) passed the lifetime check and lived a year. It is now refused if `iat` is more than 60 s ahead, if `exp` is not after `iat`, or if `exp` is more than 168 h from now. The test now also proves the MCP secret must differ from the admin secret.
- **Fixed (gateway `0e3a5da`):** shop-written names (shop, item, table, addon, group, cuisine, report names) reached the model unfenced, a prompt-injection path. They are now fenced, and every string under a free-text key, inside arrays too, is fenced.
- **Fixed (gateway):** addons were projected as `name`, `quantity` and `price`, which do not exist on `OrderLineAddonDto`, so every addon came out null. They now show `addonName`, `groupName` and `sellingPrice`.
- **Fixed (gateway):** a chunked response with no Content-Length was fully buffered before the size check. The body is now streamed and reading stops at the cap.
- **Fixed (gateway):** id segments are UUID-only, the same rule as the backend, so `/orders/schedule/live` and `/api/orders/export` no longer pass the gateway check. Page counters must be numbers.
- **Fixed (tests):** the page-size test now proves the default (10) and the refusal of 21. The projection fixture now carries real addons and injection text in the shop, item and table names.

### 2. Money and order state
- **Fixed (backend `9a3dc4f`), MEDIUM:** a seller decline that lost the race to an accept returned 200 with the order ACCEPTED, so the caller treated a refused decline as done. The customer cancel had the same shape (a lost race to PREPARING returned 200). Both now return the current order only when the winner also stopped it (CANCELLED or DECLINED). Otherwise they answer 409 "The order moved to X first; refresh and try again". Parameterised tests cover both.
- **Fixed:** the decline and cancel CAS updates now stamp `updatedOn` (a bulk JPQL update skips `@PreUpdate`).
- **Fixed:** the paise tripwire missed `setScale(...)` before `longValue()`, `HUNDRED` constants, `new BigDecimal(100)`, and paise-to-rupees through `divide`/`movePointLeft` on a paise-named value. It also false-matched `foo(BigDecimal.valueOf(x), 2)`. The regex is widened and tightened, with self-tests: 8 forms it must catch, and 4 percentage expressions from the codebase it must ignore.
- **Confirmed clean:** all 15 replaced conversions behave exactly as before (rounding, scale, negatives, overflow). Side effects run only when the CAS wins, and the persistence context is cleared. The transition matrix tests the real `SellerOrderTransitions`. The golden files pin `217.00` and `-0.45` as MVC serializes them.

### Checks
- Gateway: 40/40, tsc clean. Backend: the related classes are green, including the embedded-Postgres cancel/decline race; full suite 3965 tests, 0 failures, BUILD SUCCESS.

## Merged into feature/hardening (2026-12-10)
Backend #142 (merge `0f51fd6`), App #71 (`de1d02d`), Rider #17 (`f612d52`), Web #67 (`bfe8f5a`). Every CI job and every step passed before the merge. Nothing deploys from `feature/hardening` (deploys run only on `main`; the staging deploy is manual). The MCP gateway (`Ninjasu_MCP`) has no remote yet and stays local.
