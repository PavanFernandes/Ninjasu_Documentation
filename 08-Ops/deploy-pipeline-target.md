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
   exact commit (`linux/amd64`, which Render also requires), smoke-starts it, pushes it to GHCR,
   and records the image **digest**.
   Before any of this, the first job refuses a `main` push whose tip is not the merge of a pull
   request (checked with `gh api`); Free has no branch protection, so this is what stops a direct
   push from deploying.
3. **`deploy`** (only if `image` passed): first checks that its commit is still the head of `main`
   (`git ls-remote origin refs/heads/main` equals `github.sha`; skipped for break-glass), then SSHes
   in and: pulls `image@sha256:<digest>` **while the old container still runs** (a failed pull or
   full disk leaves production serving); writes the currently running digest to a state file as
   `previous`; stops the old container and starts the new one by digest; health-checks it; if it
   fails, restarts `previous` and fails the run; on success prunes old images, keeping the last
   three.

The workflow has one concurrency group at **workflow level** with `cancel-in-progress: false`. A
job-level group on `deploy` alone would let a newer commit that tested faster deploy first and an
older one deploy after it. By default a group keeps one waiting run and a newer run replaces it,
so the newest commit wins; the head-of-`main` check covers the rest.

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
| S1 static | `test-compile`, formatting, ArchUnit boundary check, `oasdiff breaking` (a diff of the committed spec files, seconds) | `tsc`, `eslint`, dependency-cruiser, generated-types drift | seconds to 2 min |
| S2 new and changed tests | tests added or modified in this PR, found by `git diff --diff-filter=AM <base>...HEAD`, run by name; skipped when none changed | `playwright test --only-changed=<base>`, `jest --changedSince=<base>` | under 1 min |
| S3 fast tests | everything **not** tagged `db`: pure unit and matrix tests | the rest of the specs | a few min |
| S4 database tests | `@Tag("db")`: embedded Postgres, including race tests and the **spec-dump drift test** (it boots Spring on embedded Postgres, so it is not a static check) | n/a | the slowest part |
| S5 everything else | the full suite, only on push to `main` and before merge | n/a | full |

**Two triggers (rules DEL-10 to DEL-12; all work on the Free plan):**
- **Every push to a PR:** S1 and S2 only, plus the diff-only checks (secret scan of the PR's
  commits, `db_manual/` append-only rule). Cheap, so it runs often.
- **When the PR is ready:** adding the `run-gates` label runs S3, S4 and the security gate
  (dependency audit, Semgrep new findings). Remove and re-add the label to run again. A first
  "gatekeeper" job checks that the merge commit GitHub built (`github.sha`) has the PR's current
  head as its second parent (`gh api repos/$REPO/commits/$SHA --jq '.parents[1].sha'`), and fails
  closed otherwise, so a label right after a push never tests old code.
- **Push to `main`:** the deploy pipeline calls the same gates again before building.
- Each gate is one reusable workflow (`on: workflow_call`), called by the PR gate workflow and by
  the deploy, so the two cannot drift. On Free none of this blocks a merge (no required checks);
  the label is discipline and the deploy's `needs:` chain is the enforcement.
- **Locally:** a pre-push hook runs `scripts/gates.sh --fast` (the same script CI runs) only when
  every pushed ref is `HEAD` and the working tree is clean; `scripts/gates.sh` (full) before adding
  `run-gates`. Backend: a committed `.githooks/` folder with `git config core.hooksPath .githooks`;
  frontends: husky. This is the local gate of ADR-0021, made concrete.
- **Test isolation:** CI runs in UTC; the test profile refuses a non-embedded datasource and holds
  dummy external URLs; no test job reads a secret.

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
- **Tagging is one line:** `@EmbeddedPostgresJpaTest` is a meta-annotation used by all 34 database
  test classes; add `@Tag("db")` to it. S3 is `-DexcludedGroups=db`, S4 is `-Dgroups=db`. No test is
  tagged `fast` (counted 2026-12-09: 463 test files, 0 `@Tag`, 1 `@SpringBootTest`, the excluded one).
- **Base branch for S2:** `actions/checkout` fetches depth 1, so `<base>...HEAD`, `--changedSince`
  and `--only-changed` have no merge base. On PR runs fetch it: `git fetch origin
  ${{ github.base_ref }} --depth=50` (or `fetch-depth: 0`).
- **Superseded runs:** every PR workflow sets `concurrency: { group: ci-${{ github.workflow }}-${{ github.ref }}, cancel-in-progress: true }`;
  deploy workflows never cancel.
- **Maven start-up:** compile once (`test-compile` in S1), then run later stages with
  `surefire:test` style invocations that reuse the compiled classes; measure before optimising.
  `setup-java` `cache: maven` already holds the embedded Postgres binaries (they are a Maven jar).
- Control row: [T11](../01-Architecture/engineering-controls.md).

## Free-plan limits and what we do instead

| Wanted | Free plan | What we do |
|---|---|---|
| Required status check / branch protection | not available on private repos | the `needs:` chain gates deploy; merge discipline by two people; upgrade (about $4 per user per month for Team, Pro price not verified) when the team grows or a red merge happens |
| `production` environment holding the SSH key, limited to `main` | environments on private repos need a paid plan | keep the key as a repo secret; deploy only from a push-to-`main` job; never add `pull_request_target` workflows; keep collaborators to the two of you |
| Artifact attestations | need Enterprise Cloud on private repos | not used; the digest pin is the guarantee |
| Actions minutes | 2,000 per month, shared by all private repos of the account | the `test` job runs on **every PR** to `main` and `feature/**` in four repos, plus each `main` push (about 10 min test plus 5 min build); PR runs are the bulk. Cancel superseded runs, fail fast, measure the real per-run minutes in step 2 and record the monthly projection in the ledger. Running out blocks the deploy too |

## Things to settle while building

- **Registry: GHCR, settled 2026-12-09** (Claude's main pass plus a Codex second opinion, on
  Samivan's delegation). Why not copy Web's SCP-tar: Render (staging) and a replacement host can
  pull only from a registry by digest, and break-glass needs old images that outlive one host.
  Billing docs say Container registry storage and bandwidth are "currently free" (with a month's
  notice before any change), while the plan table lists 500 MB of Packages: check the account's
  billing page after the first push. Keep known-good digests in GHCR; a deleted digest cannot be
  pulled. **Switch to SCP-tar** (Web's pattern; record and run by image ID) if a GitHub token on EC2
  is unacceptable or GHCR blocks a rollout before staging exists. **Switch to AWS ECR** only after
  confirming the Ninjasu AWS account and instance role; Render's ECR credential expires every 12
  hours, so it needs automated renewal.
- **Registry credential on the host.** A classic personal access token with `read:packages` only,
  logged in once on EC2 (fine-grained tokens do not cover packages). Actions pushes with its own
  workflow token. Record the token's expiry in the ops notes.
- **Downtime.** One host, one container, one port: stop old, start new takes the service down for the
  Spring Boot start time. Acceptable pre-launch; two containers behind a proxy is the later fix.
- **Rollback and the database.** Rolling back an image does not roll back the schema. Until Flyway
  exists (G9), schema changes must be additive so an old image still runs against a new schema.
- **The rehearsal problem.** Pipeline changes only run for real on `main`, and nothing reaches
  `main` until the Schedule end-to-end test. Rehearse the deploy job on **staging** (G6), not on the
  production host; the `test` job can run on `feature/**` PRs from day one.
- **Staging and the local gate.** When staging exists, the local gate guards promotion to staging
  and Actions guards `main` ([ADR-0021](../01-Architecture/decisions/ADR-0021-delivery-gates-actions-authority-for-main.md)).
