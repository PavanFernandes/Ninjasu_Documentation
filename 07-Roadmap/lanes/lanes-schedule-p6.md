# Lanes — Schedule Phase 6 (Lane 2: rider), bare minimum

DRAFT 2026-12-02, status updated 2026-12-03. Skill: `/lanes`. Project facts: [lanes-profile.md](lanes-profile.md).
Lane 1 (Phase 5) runs in its own session; this file covers Lane 2 only.

## Rules

- One open slice branch at a time; a slice is done only when merged into `feature/schedule` (backend, rider app,
  customer app).
- Bare minimum, matching how Swiggy/Zomato work; learn from the pilot, then improve.

## How delivery works (no open decisions)

- **Eat Now:** one order, one customer, one delivery code. Already built; slice 6.0 made the 5-attempt cap actually
  count and added a per-rider limit.
- **Schedule:** ops builds the batch and assigns the rider (built, Phase 3). The rider picks up from each restaurant,
  then hands over to each customer. **One customer = one code**, however many restaurants they ordered from. If
  someone else receives (reception), the rider calls the customer for the code and can record a handover photo.
- A customer's food travels in one batch, so it arrives together; the group drop already requires every bag picked up.

## Slices

| # | Slice | Repo | Status |
|---|---|---|---|
| 6.0 | Delivery-code attempts persist, 6-digit codes, per-rider limit | backend + rider app | **Merged** (BE #115, rider #6); SQL before deploy |
| 6.1 | No cash step when nothing is due | rider app | Done in code (PR #4) |
| 6.2 | Rider batch endpoints: my active batch, "picked up from shop X", hand over a customer's order with their code, "couldn't deliver" with a reason. Reuses the staff batch logic with the rider as actor. One code per customer group, issued at the first pickup, stored on each of that group's orders (no new table); optional handover photo | backend | **Merged** BE #116 (SQL `schedule-batch-proof-photo-migration.sql` before deploy) |
| 6.3 | Rider app batch screen: pickups, customers to drop (call button), code entry + optional photo, couldn't-deliver. A batch delivery card or push still opens the single-delivery screen, which offers Your batches when the server refuses an action | rider app | **Merged** (rider #7, #8, #9) |
| 6.4 | Customer app: delivery code on the Schedule group screen once picked up, read from a picked-up member order (the group detail has no code) | Ninjasu_App | **Merged** (#62, #63) |

## Slice 6.5 — follow-ups (BUILT 2026-12-05, uncommitted; branch `feature/schedule-p6-batch-followups` in backend and rider app)

Lane 1 freed the backend, so the follow-ups landed as one slice:

- Rider `DeliveryDto.batchId`. Rider app: batch deliveries are hidden from the ordinary home list, and opening one
  (card or push) goes straight to its batch screen; the refusal-sentence match and its wording are gone.
- Rider batch response: `slotStartLocalTime` ("HH:mm:ss") and, per customer, `dropPointName` / `dropPointNotes` (the
  nearest drop point whose radius holds the group's address, same rule as the board). Shown on the batch screen.
- A failed drop clears the delivery code on that group's orders, so the customer app stops showing a dead code.
- `ScheduleGroupView.deliveryCode` removed (no screen read it; the customer app reads the order's code).

Follow-ups left open (judge quick 2026-12-05 graded 6.5 C, provisional; Codex read-only review found no blocker):
- Structure (scheduled, not done): split `BatchScreen` (271-line function: `DropCard` + `useBatchRun` hook) and `DeliveryServiceImpl` (845 lines: move `toDto`, split the batch and cash paths).
- Reuse (scheduled, needs a decision): one `DeliveryCodes.clear(Order)` for the 8 hand-written code clears; 4 of them also zero the attempt counter, 4 do not.
- Location pings: the batch screen sends none. Before 6.5 a rider who opened a batch delivery's detail screen pinged from there; now that screen redirects. Decide whether batch riders must be tracked, then add a batch location writer (new endpoint or the per-delivery ping for each picked-up delivery).
- Deploy order: backend with `batchId` before the rider app build; an app built from 6.5 against an older backend loses the redirect and shows the server's refusal sentence instead.
- `activeBatches` costs about 10 selects per batch (drop points are read per batch); fine for a rider's few batches, revisit if batches per rider grow.

Checks: backend `test-compile`, `test-related` (234) and the whole batch package (249) green, two new DB tests in
`RiderBatchRunDbTest`; rider app `tsc` clean, eslint 0 errors. Not run on a phone.

## Hand-offs

| Need | Owner | Status |
|---|---|---|
| Run `db_manual/delivery-otp-length-migration.sql` and `db_manual/schedule-batch-proof-photo-migration.sql` BEFORE the backend with PRs #115/#116 deploys (rider app first) | Samivan | Open, at the Schedule deploy |
| Code map line about the web Schedule menu (5.1), uncommitted in `Ninjasu_App`, was committed with #62 | Lane 1 | Tell Lane 1 |

## Tests

Per slice: touched tests + `scripts/test-related.mjs`. Phone round run 2026-12-06 on the scratch stack: per-check results
in [`schedule-phone-round-ledger.md`](../schedule-phone-round-ledger.md) (drop point note and slot time show, a failed drop
removes the code, a successful drop with the right code, all PASS). Still open: a batch push opening the batch screen (needs a
real FCM build), the rider keyboard fix re-checked on a real batch (ledger R7), judge quick on slice 6.5 before merging it, and
judge full before anything goes to `main`.
