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

Reports: [backend](backend-report.md), [web](web-report.md), [app](app-report.md), [rider-app](rider-app-report.md).
