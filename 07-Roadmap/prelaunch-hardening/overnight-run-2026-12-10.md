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
