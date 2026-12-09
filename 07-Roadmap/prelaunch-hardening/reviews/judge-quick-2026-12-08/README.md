# /judge quick on the hardening batch (2026-12-08)

Scope: the commits of each repo ahead of `origin/feature/hardening`. Tier quick (reuse, structure, conventions in one subagent), so every grade is provisional. Author was this session, so `/gcp judge full` and `/gcp judge deep` are still due. The correctness, security, sql, tests, performance and ui lenses did not run.

| Repo | Commits | Grade | Lens grades | High | Medium |
|---|---|---|---|---|---|
| Backend | 34 | C | reuse C, structure C+, conventions B- | 1 | 16 |
| Web | 9 | C | reuse C, structure C+, conventions B | 3 | 9 |
| App | 22 | C | reuse C+, structure C, conventions B | 3 | 8 |
| Rider | 4 | C+ | reuse B+, structure C+, conventions B | 1 | 6 |

No finding is a live defect. The Highs are duplicated policy values or logic and functions or files that the batch grew past the limit. Each report has a Trade-off line per finding and a "Decisions for you" list.

Recommended before the PRs (cheap, in-area, effort S to M): Backend F1 (refund key owner); Web F1 (CounterSalePanel uses KotLineItem) and F2 (policy values); App F1 (delete the payments deadline copy, after the Schedule 20 s answer) and F3 (stale idempotency file). Everything else goes to the post-merge list.

## Fixed 2026-12-09 (each re-tested)

Backend related tests 97 passed; Web 648 pure specs passed with tsc and eslint clean; App jest 1044 tests (the AddonSheet suite timed out under the parallel run and passes alone); Rider jest 14 of 14.

Backend F1 b31ba5f, F16 d54e069 (fails without the fix, passes with it), F3 and F17 31c68ff. Web F1 39a65b4, F2 and F3 cb90047, F4 and F5 80ca23d. App F3 and F4 af6cc7a, F1 5db9d47 (Schedule's 20 s deadline kept as one named constant). Rider F6 cd613be, plus the CLAUDE.md fetchFn and clearUserData notes. Everything else is on the post-merge list in `batch-plan.md`.

Reports: [backend](backend-report.md), [web](web-report.md), [app](app-report.md), [rider-app](rider-app-report.md).
