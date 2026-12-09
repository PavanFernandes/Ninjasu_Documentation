---
id: ""
type: how-to
status: designing
apps: [backend, web]
module: "deploy"
anchors:
  - { repo: backend, path: ".github/workflows/deploy.yml" }
  - { repo: backend, path: ".github/workflows/ci.yml" }
  - { repo: backend, path: "Dockerfile" }
  - { repo: web, path: ".github/workflows/ci.yml" }
verified_against: "8fe0c41"
updated: 2026-12-09
---

# Deploy pipeline: how it works today and the target (knowledge transfer)

Control rows: [engineering-controls G1 to G11](../01-Architecture/engineering-controls.md). Decision:
[ADR-0021](../01-Architecture/decisions/ADR-0021-delivery-gates-actions-authority-for-main.md).
Build order: [build-order](../07-Roadmap/prelaunch-hardening/build-order.md). Nothing here is built
yet. Written for the owner, so every term is explained once.

## Words used here

| Term | Meaning |
|---|---|
| **Image** | the packaged app (code + runtime) that Docker runs |
| **Registry** | a store for images (here GHCR, GitHub's container registry) |
| **Tag** | a movable label on an image (`latest`, a commit id); it can be re-pointed |
| **Digest** | the image's fingerprint, `sha256:...`; it can never point at different bytes |
| **Runner** | the temporary GitHub machine that runs a workflow |
| **Health check** | a request the pipeline makes to the new container to see that it really serves |
| **Rollback** | putting the previous good image back |
| **Break-glass** | an emergency path that skips the normal gate but leaves a record |

## Today (verified in the workflow files, 2026-12-09)

Backend: a push to `main` triggers `deploy.yml`, which SSHes into the one EC2 host, runs `git pull`,
builds the image **on the host**, removes the running container and starts the new one. `ci.yml`
runs at the same time and only compiles; the deploy does not wait for it. The Dockerfile builds the
jar with `-DskipTests`. Consequences: the host builds whatever `main` is at pull time (not
necessarily the commit that triggered it); the 20 GB host's docker build cache has filled its disk
before; no tests, no health check, no rollback, and the old container is gone before the new one is
known to work.

Web is already closer: it builds the image in Actions, copies it to EC2, starts it, health-checks
it and restores the previous image on failure. It does not run tests. Its `NEXT_PUBLIC_*` values
are baked in at build time, so a Web image cannot be promoted unchanged from staging to production.

## Target for the backend (works on the GitHub Free plan)

One workflow with three jobs chained by `needs:`:

1. **`test`** runs the launch suite on a runner (first the existing suite without
   `NinjaDeliveryServiceApplicationTests`, which boots against a real database). Runs on every PR
   and on push to `main`.
2. **`image`** (only if `test` passed, only on push to `main`) builds the image **once** from that
   exact commit and pushes it to GHCR, then records the image **digest**.
3. **`deploy`** (only if `image` passed) SSHes in and: pulls `image@sha256:<digest>`; writes the
   currently running digest to a state file as `previous`; starts the new container; health-checks
   it; if it fails, restarts `previous` and fails the run; on success prunes old images, keeping
   the last three.

Why each piece:
- **Wait for CI (`needs:`)**: on the Free plan GitHub cannot force a green check before merge, so
  the deploy workflow itself refuses to proceed unless its own tests passed on the same commit.
- **Build once, never on the host**: removes the `git pull` race and the disk-full failure.
- **Pull by digest**: what runs in production is byte-for-byte what was tested.
- **Previous digest recorded**: rollback is a re-run with the old digest, no rebuild.
- **Health check**: the Web pipeline already does this; copy it. Use a route that needs no login
  (for example the public `GET /api/cuisines`) or expose `actuator/health`; the backend has the
  actuator dependency but `SecurityConfig` does not permit it today, so choose when building.
- **Break-glass**: a manual `workflow_dispatch` with a `digest` input redeploys any image already
  in the registry and requires a written reason, which lands in the run summary. Count its uses
  monthly.

## CI test ordering: cheap and likely-to-fail first, new tests first

Rule (Samivan, 2026-12-09): order checks by cost ascending, and within equal cost by how often they
fail on a routine PR, descending. New and changed tests run first. Each stage stops the run on
failure, which also saves the Free plan's 2,000 monthly minutes.

| Stage | Backend | Web, App, Rider | Expected size |
|---|---|---|---|
| S1 static | compile, formatting, ArchUnit boundary check, spec drift and `oasdiff` | `tsc`, `eslint`, dependency-cruiser, generated-types drift | seconds to 2 min |
| S2 new and changed tests | tests added or modified in this PR, found by `git diff --diff-filter=AM <base>...HEAD`, run by name | `playwright test --only-changed=<base>`, `jest --changedSince=<base>` | under 1 min |
| S3 fast tests | JUnit `@Tag("fast")`: pure unit and matrix tests, no database | the rest of the specs | a few min |
| S4 database tests | `@Tag("db")`: embedded Postgres, including race tests | n/a | the slowest part |
| S5 everything else | the full suite, only on push to `main` and before merge | n/a | full |

Target: S1 plus S2 finish within about 3 minutes on a typical PR; if S1 grows beyond that, split it.
Quarantine a flaky test with a ticket; never leave it in the gate. Do not run the full suite first
or a slow database stage before the static checks.

Mechanics, to verify when building (sources read 2026-12-09):
- Maven Surefire `skipAfterFailureCount=1` stops the run after the first failure (documented since
  2.19; caveats with parallel forks, and an open issue for the JUnit 5 provider); `runOrder=failedfirst`
  reorders by the previous run's failures, stored in a `.surefire-*` file next to `pom.xml`, so it only
  helps in CI if that file is cached. The reliable part is the explicit "changed tests first" step.
- Playwright `--only-changed[=ref]` exists (git only, since about 1.46). Jest `--changedSince=<ref>`
  exists; Jest's default sequencer is reported to run previously failed tests first, then slower ones.
- Locally, extend `scripts/test-related.mjs` so new and changed tests run first there too.
- Control row: [T11](../01-Architecture/engineering-controls.md).

## Free-plan limits and what we do instead

| Wanted | Free plan | What we do |
|---|---|---|
| Required status check / branch protection | not available on private repos | the `needs:` chain gates deploy; merge discipline by two people; upgrade (about $4 per user per month for Team, Pro price not verified) when the team grows or a red merge happens |
| `production` environment holding the SSH key, limited to `main` | environments on private repos need a paid plan | keep the key as a repo secret; deploy only from a push-to-`main` job; never add `pull_request_target` workflows; keep collaborators to the two of you |
| Artifact attestations | need Enterprise Cloud on private repos | not used; the digest pin is the guarantee |
| Actions minutes | 2,000 per month | `main` pushes are infrequent; budget about 10 min test plus 5 min build per deploy; measure the real test time first |

## Things to settle while building

- **Registry storage.** GitHub's pricing page lists 500 MB of Packages storage on Free while the
  billing docs call GHCR storage "currently free". Check before relying on keeping three images; the
  fallback is AWS ECR (cents per month, instance role pull) but only after confirming the AWS
  profile belongs to Ninjasu (it is a separate account from other clients).
- **Registry credential on the host.** A read-only token (`read:packages`) logged in once on EC2.
- **Downtime.** One host, one container, one port: stop old, start new takes the service down for the
  Spring Boot start time. Acceptable pre-launch; two containers behind a proxy is the later fix.
- **Rollback and the database.** Rolling back an image does not roll back the schema. Until Flyway
  exists (G9), schema changes must be additive so an old image still runs against a new schema.
- **The rehearsal problem.** Pipeline changes only run for real on `main`, and nothing reaches
  `main` until the Schedule end-to-end test. Rehearse the deploy job on **staging** (G6), not on the
  production host; the `test` job can run on `feature/**` PRs from day one.
- **Staging and the local gate.** When staging exists, the local gate guards promotion to staging
  and Actions guards `main` ([ADR-0021](../01-Architecture/decisions/ADR-0021-delivery-gates-actions-authority-for-main.md)).
