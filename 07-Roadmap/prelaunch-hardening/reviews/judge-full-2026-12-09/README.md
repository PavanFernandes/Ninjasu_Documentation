# /gcp judge full, 2026-12-09

Full-tier judge of `hardening/batch-reuse-correctness-tests` against `origin/feature/hardening` (partial scope), run before the PRs.

| Repo | Grade | Findings | PR |
|---|---|---|---|
| Backend | C | 44 | Ninjasu_Backend #136 |
| Web | C- | 34 | Ninjasu_Web #64 |
| App | C- | 32 | Ninjasu_App #67 |
| Rider | C | 18 | Ninjasu_Rider_App #14 |

Samivan approved the recommended options on 2026-12-09. Fixed and committed in the same PRs: Backend F11, F14, F15, F24, F29, F30 (a real race in the ticket-issue raise), SQL file F17/F18 written and NOT run; Web F8, F9, F18, F28; App F12, F17, F18, F29; Rider F6, F12, F13.

Deferred on purpose (own PRs after the batch): Backend F1, F5, F20; Web F2, F6; App F4, F6; Rider F14 (secure-store, next EAS build), and the Rider online/offline/register timeout re-check. Every other finding stays open in the reports (SCHEDULE or DEFER).

The reports reflect the state before these fixes, except where this file says otherwise.
