# Flyway replaces ddl-auto=update, startup DDL runners and db_manual (P1.5)

Tracker row: P1.5 (wave 8). Scope: Ninjasu_Backend only. This plan changes how the schema reaches a database; it adds no table or column.
Related: P1.2 staging, P1.4 deploy by digest ([[tracker]], [[build-order]]), F2/P1.1 (Samivan's key rotation).

## Intent

Today four things change the schema, and none keeps a history:

1. Hibernate `ddl-auto=update` (`application.properties:32`) adds bare tables and columns at every boot.
2. Eight boot runners in `config/` run `ALTER`/`CREATE INDEX` statements and swallow their own failures (DineInBill, Country, PaymentTypes, Purchasing, RiderLocationFillFactor, Reports, DeliveryOrderUniqueIndex, DeliveryCreatedByStaffIdNullable).
3. Fifty-three hand-run files in `db_manual/` (3,594 lines, 20 carry a `DO NOT RUN` step).
4. Six backfill/seed runners (Membership, GuestBackgroundTemplateSeed, DispatchMode, QrToken, RiderType, DeliveryMode) and four boot guards (Audit, Schedule, PaymentRefund, Rbac) that fail boot when a hand-run object is missing.

Goal: one tool (Flyway) owns every schema change, in every environment, with a history table, and a bad change is caught on a copy before prod.

## Data model review

### Summary (read this first)

**Verdict:** Design approved with changes; release is blocked until lens 0 checks 3 and 4 (a prod fallback in the datasource, one all-powerful database role) are fixed or deferred by you in writing.

**What changes** (plain before → after):
- Prod's real schema is captured once as Flyway's starting point ("baseline", `V1`), read from prod itself, not rebuilt from the 53 files.
- Every later change is a numbered migration file that Flyway applies once and records.
- Hibernate stops creating or altering tables (`ddl-auto=validate`: it only checks that the code matches the database).
- The eight DDL runners, six backfill/seed runners and three schema guards are deleted after their effect is proven in prod; seeds that fresh databases need move to a migration.
- Migrations run as a separate step in the deploy, before the new container replaces the old one; a failed migration leaves the old version serving.
- `db_manual/` becomes read-only history; the three unrun hardening scripts become the first real migrations.

**Decisions you need to make:**

| # | decision | options | recommended, and why | if you pick the other option |
|---|---|---|---|---|
| D1 | Where migrations run | (a) one-shot step in the deploy, before the container swap; (b) inside the app at boot | (a): a failing migration stops the deploy while the old container still serves; with (b) the old container is already stopped | (b) is simpler to build but a bad migration is an outage until rollback |
| D2 | Database roles | (a) split now: a migration role (DDL) and an app role (DML only), created together with the F2/P1.1 key rotation; (b) keep one owner role for now | (a): you mint new passwords anyway, so the split costs almost nothing extra | (b) means a bug or injection in the app can drop tables; record the risk in writing |
| D3 | Data used to rehearse | (a) permanent staging = schema-only branch (no customer data) plus one short-lived data copy of prod for the Flyway rehearsal, deleted the same day; (b) a long-lived masked copy | (a): fewer places hold customer phones and addresses | (b) is a masking script to write and keep correct |
| D4 | Staging host vs the prod deploy path | (a) Render for staging, rehearse the EC2 script on a small throwaway EC2; (b) Render only; (c) staging on a small EC2 like prod | (a): Render has its own deploy and rollback, so a Render staging never exercises `deploy-by-digest.yml` over SSH | (b) leaves the prod script never run before go-live |

**What geld decided for you:**
- Baseline source is prod's catalog (dump), never a replay of the files, because the runners swallow failures and prod may lack constraints the files describe.
- Forward-only: no Flyway undo; recovery is a Neon snapshot/branch taken before the first prod migration.
- Migration files are named by timestamp (`V202612151030__what.sql`), not 1, 2, 3, because feature/hardening and feature/schedule add migrations in parallel.
- Flyway connects to Neon's direct endpoint, not the `-pooler` one the app uses.
- Tests keep Hibernate-built tables for speed; new migration tests prove a fresh database, the baseline path and Hibernate's `validate`.

**What must happen before deploy:**
1. Samivan: F2/P1.1 (remove the prod fallback in `application.properties:6-8`, rotate the DB password) and create the two roles (D2).
2. Take a Neon snapshot of prod (history window is only 6 hours, no snapshots exist).
3. Dump prod's schema (`pg_dump --schema-only --no-owner`) and the extension list; build the "ideal" database (Hibernate + 53 files + runners) and compare it with prod. Every difference gets an explicit migration.
4. Rehearse on the data copy: baseline, then the three unrun hardening scripts, then app boot with `validate`.
5. Run the same on the staging branch through the staged deploy.
6. Then (and only then) delete the runners and guards in a separate PR.

**Unknowns that could change this:** which runners and `db_manual` files actually ran in prod (Samivan or the dump answers); Neon plan and snapshot allowance (Samivan); Flyway version Spring Boot 4.0.3 manages (read at build time); whether Render pre-deploy commands exist on the chosen plan (Render docs).

**Status:** FINAL except D1 (open, not blocking the baseline work) · **Verdict:** APPROVED WITH CHANGES (D2-D4 answered 2026-12-15) · geld default, 2026-12-15 · previous: none
**Target:** PostgreSQL 17 (Neon project `dry-truth-34796506`, one branch `main`, about 40 MB, pooled endpoint with `prepareThreshold=0`) · Flyway Community through Spring Boot 4.0.3 · transactional DDL per file · one Spring Boot container on one EC2 host
**Lenses run:** 0, 7, 2 (personal-data part only) · **skipped:** 1 (no new table or access path), 3 (no placement), 4 (no history/price data), 5 (no money), 6 (no hot-table change; staging cost noted in ENV-9), 8 (no API) · **reference designs:** skipped (not a data model)
**Codex second opinion:** not run (default mode)
**Open inputs:** see Unknowns; table size 40 MB and 6-hour retention are measured from Neon (2026-12-15); everything else assumed as written.

### Lens 0 result

| # | check | result | evidence |
|---|---|---|---|
| 1 | One migration authority | **fail** | no Flyway/Liquibase in `pom.xml`; `ddl-auto=update` plus runners plus hand-run SQL |
| 2 | No unreviewed schema writer | **fail** | `application.properties:32`; runners swallow errors (`DineInBillMigrationRunner` header: "deliberately non-fatal") |
| 3 | No default path to prod | **fail** | `application.properties:6-8` fall back to the prod host, owner user and a committed password (value not repeated here); Samivan's F2/P1.1 |
| 4 | Split credentials | **fail** | the app runs as `neondb_owner` (Neon roles: neondb_owner, claude_readonly, authenticator, anonymous, authenticated) |
| 5 | Recovery | **fail (DEFAULT)** | `history_retention_seconds` = 21600 (6 h), no snapshots |
| 6 | Rehearsal on a copy | pass once built | 40 MB, one branch; verify the copy by host before running |
| 7 | Personal data in copies | **fail until D3** | a Neon branch of `main` copies phones, names, addresses, OTP and PIN hashes, FCM tokens |
| 8 | Order of rollout | defined below | |

### Design changes

One line: the schema gets one writer, one history and one rehearsal path.

| # | before | after | problem it solves (findings) | why it is better | what it costs | alternative considered, why it lost |
|---|---|---|---|---|---|---|
| 1 | Hibernate + runners + files | Flyway baseline + timestamped migrations; Hibernate `validate` | ENV-1/2, MIG-1: a second environment cannot be built from code | staging and tests build the same schema as prod | one baseline, one-off diff work | Liquibase: heavier XML/YAML, no gain for plain SQL |
| 2 | prod schema known only by the running database | V1 = dump of prod | MIG-1: prod missing a constraint a runner "ensures" silently | baseline is the truth, differences become visible migrations | a dump and a diff report | replay entities + 53 files: reproduces the files, not prod |
| 3 | migration at app boot (runners) | one-shot step before the swap | MIG-5: bad DDL takes the API down | old container keeps serving on failure | deploy workflow change (P1.4) | in-app Flyway: simplest, but the outage case |

### Tables

No application table is added. Flyway adds `flyway_schema_history` (one row = one applied migration or the baseline; owner: Flyway; phase 8).

### Names

| name | what it holds | project word (grep) | clash | verdict |
|---|---|---|---|---|
| `flyway_schema_history` | Flyway's applied-migration log | none in repo (`grep -ri flyway` finds only comments) | none | keep (tool default) |
| `src/main/resources/db/migration/` | migration files | `db_manual/` is the hand-run folder | none | keep |
| `V<yyyyMMddHHmm>__<what>.sql` | one migration | `*-migration.sql` in `db_manual` | none | keep |
| `src/main/resources/db/pending-contract/` | contract steps held back until their precondition holds (not on the classpath) | the `DO NOT RUN NOW` marker in `db_manual` | none | keep |

### Built vs plan

| element | plan says | in code at | deployed | applied (env) | depended on by | drift |
|---|---|---|---|---|---|---|
| Flyway dependency | add | absent from `pom.xml` | no | none | nothing | none |
| `ddl-auto` | `validate` | `update` at `application.properties:32` | prod runs `update` (assumed from the file) | n/a | all entities | to fix |
| 53 db_manual files | history only | present | unknown which ran | unknown | `ScheduleSchemaGuard` lists 154 required objects across them | unknown: baseline dump answers it |
| 3 hardening scripts | first real migrations | `hardening_phones_migration.sql`, `hardening_time_zones_migration.sql`, `hardening_stock_mode_and_guest_index.sql` | per the run sheet NOT run | none | Backend code from wave 5 expects them | by design |

Source of each status: `pom.xml`, `application.properties`, `sql-run-sheet.md`; deployed and applied are inference until the prod dump exists.

### Entity relationships

No entity changes; see the System design flow below.

### Invariants

| # | invariant | enforced by | evidence |
|---|---|---|---|
| I1 | no schema change reaches any shared database except through a Flyway migration | `ddl-auto=validate` in every non-test profile; app role has no DDL (D2) | to build |
| I2 | an applied migration is never edited | Flyway checksum validation at migrate time | Flyway built-in; rulebook SQL-SCHEMA-07 |
| I3 | the jar never runs against a database behind its own newest migration | boot check `FlywaySchemaVersionGuard`: highest applied version >= highest on the classpath | to build; replaces Audit/Schedule/PaymentRefund guards |
| I4 | every migration file sorts after every file on the target branch | CI script `check-migration-order` | to build |
| I5 | a new migration is N-1 compatible (expand only); contract steps live in `pending-contract/` until the old app version is retired | review (judge SQL lens) and the rollout table | rulebook SQL-SCHEMA-12 |

### Findings

#### Must change before the next affected deploy

**MIG-1 · risk · MUST — Baseline must come from prod's catalog, not from replaying files.**
- Evidence: the runners are non-fatal by design (`DineInBillMigrationRunner` lines 17-22, `CountryMigrationRunner` lines 76-80, `PaymentTypesMigrationRunner` lines 9-17); `ScheduleSchemaGuard` exists because "a table existing proves nothing about its SQL file" (header). (fact)
- Failure: V1 built from the files has a unique index (`uq_bills_number`) that prod lost to a swallowed runner error → staging passes, prod still allows duplicate bill numbers, and Flyway reports prod "at V1".
- Change: V1 = `pg_dump --schema-only --no-owner --no-privileges` of prod, cleaned; plus a diff of prod against an ideal database (embedded PG: Hibernate + files + runners). Each difference is an explicit V2+ migration (constraints `NOT VALID` then `VALIDATE`, after a preflight count of violating rows).
- Cost to change now: free (nothing built).

**MIG-2 · risk · MUST — Seeds that boot depends on live in runners, not in the schema.**
- Evidence: `CountryMigrationRunner:28-53` inserts India, tax classes, and fails boot without them (`requirePhoneLoginCountry`, lines 85-92); `GuestBackgroundTemplateSeedRunner`; `ReportsMigrationRunner` grants `reports.sales.view` to existing roles. (fact)
- Failure: a fresh database (new staging, a disaster-recovery restore from a schema dump) boots with no India row and the POS returns 500 on every bill.
- Change: `V2__reference_data` carries the idempotent seeds (`ON CONFLICT DO NOTHING`); the role-permission grant is a one-off data migration; the runner is deleted only after V2 is verified.
- Cost to change now: free.

**MIG-3 · risk · MUST — Flyway cannot use the pooled endpoint.**
- Evidence: `application.properties:6` uses the `-pooler` host with `prepareThreshold=0` (transaction pooling). (fact) Flyway's PostgreSQL lock is held on one session; behaviour under transaction pooling is documented as unsafe. (inference; confirm in the rehearsal)
- Failure: the lock and the migration statements land on different server connections, so two migrators can run at once or a lock is never released.
- Change: `spring.flyway.url` (or the migrate step's env) points at the direct endpoint; the app keeps the pooled one.
- Cost to change now: free.

**MIG-4 · risk · MUST — Take a recovery point before the first prod migration.**
- Evidence: Neon `history_retention_seconds = 21600`, `list_snapshots` empty (2026-12-15). (fact)
- Failure: a migration discovered wrong after 6 hours cannot be restored from point-in-time history.
- Change: manual snapshot (or a named backup branch) immediately before each prod migration run; raise retention if the plan allows (Samivan: plan). Roll forward by default.
- Cost to change now: free.

**ENV-7 · risk · MUST — Do not copy customer data into a long-lived staging.**
- Evidence: a Neon branch of `main` is a full data copy (`init_source: parent-data`); Neon also offers schema-only branches. (fact; confirm the option in the console)
- Failure: staging holds real phone numbers and addresses, reachable by anyone with staging credentials and by the staging app's schedulers (7 files use `@Scheduled`, FCM and Razorpay are configured), which can send real pushes or capture real payments from a copy.
- Change: D3(a). The data copy used for the rehearsal runs only Flyway and a boot with `app.firebase.enabled=false`, `app.payments.online-enabled=false` and test Razorpay keys, and is deleted the same day.
- Cost to change now: free.

#### Fine now, revisit at <trigger>

- **MIG-5 · trade-off · DEFAULT — migrate step location (D1).** One-shot migrate before the swap; the app image gets a `migrate` profile (Flyway enabled, no web server, exit). Revisit if a second app instance is added (Flyway's lock already serializes).
- **MIG-6 · risk · DEFAULT — tests build bare tables.** `EmbeddedPostgresJpaTest` uses `create-drop` (line 22) and `ScheduleSchemaGuardTest:131` notes constraints are absent. Add three migration tests: fresh migrate, baseline path, Hibernate `validate`; run the 154 `RequiredObject` checks against the migrated database (they become the baseline's proof). Revisit moving all DB tests onto Flyway when the suite time allows: measure first.
- **MIG-7 · risk · DEFAULT — version collisions.** `feature/hardening` and `feature/schedule` add migrations in parallel; sequential numbers collide. Timestamp versions, `outOfOrder=false`, and CI check I4.
- **MIG-8 · risk · DEFAULT — table size is small (40 MB), so `CREATE INDEX CONCURRENTLY` is not needed yet.** Eight files use it. A concurrent index needs `executeInTransaction=false` in a `.sql.conf` file. Revisit when any table passes about 1 million rows or 1 GB total; measure then.
- **MIG-9 · risk · DEFAULT — `lock_timeout`.** Every migration file starts with `SET lock_timeout = '5s'`; the migrate step retries on timeout (lens 7; SQL-SCHEMA-04, 05, 11).
- **MIG-10 · risk · CONSIDER — extensions and owners.** The dump may contain `CREATE EXTENSION` lines and owner/ACL entries that fail on a non-owner role or on a fresh Neon branch. Dump with `--no-owner --no-privileges`, list extensions from `pg_extension`, and put only the ones Neon allows in V1. (unknown until the dump)
- **ENV-9 · sensitivity — staging cost.** Neon compute hours and Render instance for staging are unmeasured; Neon branch size limit is 1 GB (prod is 40 MB). Revisit after the first month.

#### Keep (good decisions)

- Expand/contract with `DO NOT RUN NOW` markers in `db_manual`: kept as `pending-contract/`.
- `ScheduleSchemaGuard`'s 154 `RequiredObject` list: kept as a test (an executable description of the intended schema).
- `RbacSchemaGuard`: it checks data (one owner per shop), not schema: kept.
- `lock_timeout` use in `PaymentTypesMigrationRunner`: carried into the migration template.

### Devil's advocate trace

No devil's-advocate note exists for P1.5; the conditions above (MIG-1 to MIG-4) are the stress test. Run `/devils-advocate` on D1 if you want a second pass.

### Future phases

| phase | new tables | change forced on this design |
|---|---|---|
| wave 8 P1.4 | none | the deploy gains the migrate step (D1) |
| wave 10 prod deploy | none | three hardening scripts applied as migrations V3-V5 on the rehearsed path |
| post-launch features | any | one migration file each, N-1 compatible |

### Rollout

| change | phase | slot | lock and rewrite | works with app N-1? | rollback | precondition |
|---|---|---|---|---|---|---|
| add Flyway dependency, config (disabled by default) | expand | any deploy | none | yes | revert | none |
| V1 baseline on prod (`baselineOnMigrate`, baseline version 1, no DDL run) | migrate | with the first migrate step | none (records one row) | yes | delete the history table | snapshot taken (MIG-4), dump diff reviewed |
| V2 reference data (idempotent inserts) | migrate | same | row locks only | yes | none needed | MIG-2 |
| V3-V5 the three hardening scripts | expand now, contract later | wave 10 deploy | per file; read each against `postgres-ddl-locks.md` at write time | expand only | restore snapshot | run sheet PRE-1..3 counts |
| `ddl-auto` update → validate | contract | after rehearsal green | none | N-1 jar still runs `update` (harmless) | revert one line | rehearsal on the data copy |
| delete runners and guards | contract | later PR, after prod proof | none | yes | revert | per-runner preflight counts show zero rows needing the backfill |

Order of rollout (lens 0 check 8): 1) F2/P1.1 and roles; 2) snapshot; 3) baseline + V2 on the data copy; 4) V3-V5 on the copy; 5) boot on the copy with `validate`; 6) staging branch through the staged deploy; 7) prod. Steps 3-4 are labelled `DO NOT RUN ON PROD` until 5 passes.

### Design versions

| version | phase | date | what changed | why |
|---|---|---|---|---|
| v0.1 | wave 8 | 2026-12-15 | first proposal | P1.5 |

### Locked decisions (handoff to /gcp and /judge)

| id | decision | enforced where | code paths that must honour it |
|---|---|---|---|
| L1 | V1 baseline comes from a dump of prod's catalog (MIG-1), then V2 reference data (MIG-2) | `db/migration/`, migration tests | `CountryMigrationRunner`, `GuestBackgroundTemplateSeedRunner`, `ReportsMigrationRunner` removed only after V2 is verified |
| L2 | Flyway uses the direct endpoint; the app keeps the pooled one (MIG-3) | datasource config per profile | `application.properties` |
| L3 | Snapshot before every prod migration (MIG-4) | deploy workflow | `deploy-by-digest.yml` |
| L4 | Roles split (D2): migration role with DDL, app role DML only | Neon roles, env files | `application.properties` fallback removed first (F2/P1.1) |
| L5 | Staging = schema-only Neon branch; the data copy for rehearsal is short-lived and runs with Firebase and online payments off (D3, ENV-7) | Neon console, rehearsal runbook | any app boot against the copy |
| L6 | Timestamp versions, `outOfOrder=false`, `lock_timeout` in every file, contract steps in `pending-contract/` | CI `check-migration-order`, review | all new SQL |
| L7 | `ddl-auto=validate` after the rehearsal is green; runners and guards deleted in a later PR after per-runner preflight counts | `application.properties`, tests | `AuditSchemaFilterProvider`, 8 DDL runners, 6 data runners, 3 schema guards |

### Approval record

| finding or decision | option chosen | by | date |
|---|---|---|---|
| MIG-1..4, ENV-7 (must-change) | agreed as written (no objection to the summary) | Samivan | 2026-12-15 |
| D1 where migrations run | OPEN: the answer given was about staging scope, not the migrate location; recommended (one-shot step before the swap) stands until he says otherwise. Not needed until the deploy rework. | Samivan | 2026-12-15 |
| D2 roles | split now, with the F2/P1.1 key rotation | Samivan | 2026-12-15 |
| D3 rehearsal data | schema-only staging + one short-lived data copy | Samivan | 2026-12-15 |
| D4 staging host | Render only. Accepted risk: the SSH deploy script and its auto-rollback are never run before go-live; the failed-health-check rollback is proved on Render's own mechanism, and P1.4 needs a Render variant of the deploy step | Samivan | 2026-12-15 |
| Staging scope | backend and phone app first (backend alone first, then see); Web staging later | Samivan | 2026-12-15 |

## System design

### Components

```mermaid
flowchart LR
  dev[Developer / CI] -->|PR with V...sql| repo[(Git: db/migration)]
  repo --> img[App image, built once]
  img --> mig[One-shot migrate step<br/>migration role, direct endpoint]
  img --> app[App container<br/>app role, pooled endpoint, ddl-auto=validate]
  mig -->|Flyway, advisory lock| neon[(Neon Postgres 17<br/>system of record<br/>flyway_schema_history)]
  app -->|DML| neon
  app --> guard[FlywaySchemaVersionGuard<br/>fail boot if DB behind jar]
  neon --- snap[Neon snapshot before each prod migrate]
```

### Main flows

```mermaid
sequenceDiagram
  participant CI as Deploy workflow
  participant H as Host
  participant M as migrate container
  participant D as Neon (direct)
  participant A as old app
  participant N as new app
  CI->>H: pull image by digest
  CI->>D: snapshot (prod only)
  H->>M: run migrate profile
  M->>D: flyway migrate (lock_timeout 5s, retry)
  alt migration fails
    M-->>CI: exit 1, old app untouched
  else ok
    CI->>A: stop old, start N
    N->>D: boot check version, hibernate validate
    CI->>N: health check
    alt health fails
      CI->>A: restart previous digest (schema is expand-only, so it still works)
    end
  end
```

### Decisions

| decision | options | chosen | negative consequence | revisit when |
|---|---|---|---|---|
| tool | Flyway, Liquibase | Flyway | Community edition has no undo | undo is needed |
| baseline | prod dump, replay files | prod dump | needs a person with prod access to dump | never |
| where it runs | in-app, one-shot step | one-shot step (D1) | the migrate profile and a pipeline step to build | second app instance |
| version naming | sequential, timestamp | timestamp | long names | never |
| rollback | undo scripts, snapshot + roll forward | snapshot + roll forward | a restore loses writes after the snapshot | an RTO is set |
| tests | all on Flyway, hybrid | hybrid (MIG-6) | create-drop tables differ from prod until the migration tests catch it | suite time allows |

### Isolation, tenancy, API

No API or tenancy change. Single database, single tenant boundary unchanged; the only new surface is the migration role (D2).
