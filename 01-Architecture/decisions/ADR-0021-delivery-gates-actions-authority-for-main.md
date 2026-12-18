---
id: ADR-0021
type: decision
status: accepted
apps: [backend, web]
module: "deploy"
anchors:
  - { repo: backend, path: ".github/workflows/deploy.yml" }
  - { repo: backend, path: ".github/workflows/ci.yml" }
verified_against: "8fe0c41"
updated: 2026-12-09
---

# ADR-0021: GitHub Actions is the gate for `main`; the local gate guards staging

## Context

Pushing to `main` deploys to production at once (backend and web). Backend CI only compiles and the
deploy does not wait for it. The pre-launch hardening program (Phase 0, question Q3) researched how
to block a production deploy unless checks passed for that exact commit. Two independent passes
(Claude and Codex) agreed that a receipt made on a developer's machine can be forged by that
developer, so it cannot be the authority, and that the image should be built once and promoted by
digest. They disagreed on authority: Actions-run tests (Claude) versus a local gate with a receipt
(Codex). Facts: the repos are on the GitHub Free plan (no branch protection, required checks or
private-repo environments); the team is one or two people; `main` is pushed rarely.

## Decision

1. **Until a staging environment exists, `main` is gated by GitHub Actions alone.** The deploy
   workflow runs the test suite, then builds the image once, then deploys that image by digest;
   each step runs only if the previous one passed on the same commit (`needs:`). The Free plan
   needs no repository settings for this. (Samivan, 2026-12-09.)
2. **Once staging exists, two tiers:** a local gate (the same suite, run locally) guards promotion
   to **staging**; Actions guards **`main`**. (Samivan, 2026-12-09.)
3. A receipt or status posted from a developer machine is advisory evidence, never the authority.
4. No separate compile-only job: the test job compiles. (This closes tracker decision D4.)
5. Emergency releases use an owner-run `workflow_dispatch` with a mandatory reason, which can
   redeploy only an image that already exists in the registry; it never skips the build.
6. Revisit a paid GitHub plan (required checks, protected `main`, `production` environment) when the
   team grows beyond two people or a red change reaches `main`.

## Consequences

Easy: stronger than today with no new account or cost beyond Actions minutes (2,000 a month on Free);
production runs exactly the tested bytes; rollback is a re-run with the previous digest. Hard or
ruled out: merging a red PR is not blocked (only its deploy is); the SSH key stays a repo secret
rather than an environment secret; the pipeline can only be rehearsed for real on staging, since
nothing reaches `main` before the Schedule end-to-end test. Not adopted: signed attestations
(need Enterprise Cloud on private repos), git notes or signed tags (nothing can require them).

## Enforced in

Not yet built. Tracked as hardening P1.3 and P1.4; design and the step-by-step explanation in
[`08-Ops/deploy-pipeline-target.md`](../../08-Ops/deploy-pipeline-target.md); control rows G1 to G11
in [`engineering-controls.md`](../engineering-controls.md). When built, the workflow comments name
control IDs (for example `Control G8`).

---
*Immutable once accepted. If this decision changes, write a new ADR and mark this one `status: superseded` with a link forward.*
