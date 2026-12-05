# Product edge cases: parked on purpose

Samivan's rule (2026-12-02): first build the system end to end, so people can order and get their food delivered. Gaps that need a business rule or a contract clause are accepted for now and listed here. He revisits this file and closes them later. Add a row whenever a gap is knowingly parked; delete a row when it is closed (record the decision where it belongs).

Status: **Parked** (accepted gap) · **Fixed** (built later; PR named) · **Default taken** (built the recommended way; revisit if it hurts) · **Unverified** (believed true, not checked in code).

## Eat Now: order response (auto-accept, decline, follow-ups)

Decided: orders are accepted by default ("Auto-accept orders" switch in shop settings, on by default). Decline is for genuine exceptions; the restaurant may decline even an auto-accepted order and the refund happens only if it was paid online. Decline needs a reason code or custom text, and its follow-up action (mark dish out of stock, close the shop now) is there to prevent the next decline.

| # | Edge case | Today | Status |
|---|---|---|---|
| E1 | Auto-accept while nobody is in the kitchen (tablet off, shop shut but marked open): the order is accepted and never cooked | No presence check exists | Parked |
| E2 | Auto-accept with an item whose stock is "not tracked" (the default): we cannot know the food exists | Stock mode `UNTRACKED` by default | Parked |
| E3 | With auto-accept off, an unanswered order waits forever: there is no timeout or sweep job | Verified 2026-12-02 | Parked |
| E4 | How late can an auto-accepted order be declined (until "preparing"? until rider pickup?) and what happens to stock and to a rider already assigned | Eat Now allows Decline only from PLACED today | Parked |
| E5 | Decline after the payment was captured, once manual capture is switched on (`app.payments.eatnow-manual-capture`, off today) | Flag off | Parked |
| E6 | COD order declined after the rider left: nothing to refund, but who pays the rider's trip | No rule | Parked |
| E7 | A restaurant that declines too often: limits, warnings, or penalties in the restaurant agreement | No rule | Parked |
| E8 | Custom decline text is shown to the customer: length limit, abusive or misleading text | Not built | Parked |
| E9 | Follow-up "mark dish out of stock" while other customers already have that dish in their cart or in checkout | Not built | Parked |

## Schedule: restaurant side (Phase 5)

| # | Edge case | Today | Status |
|---|---|---|---|
| S2 | A whole kitchen down (gas out, power cut) before a slot: "Can't make" takes ONE dish per request (`RaiseTicketIssueRequest.menuItemId`), so the restaurant raises one request per dish and ops approves each | Verified 2026-12-02 | Parked |
| S3 | Customer wording for an approved "Can't make" is only "Out of stock"; later maybe "couldn't prepare" vs "sold out" vs others | One text | Default taken |
| S4 | No push to the customer when part of the order is refunded (2d.6a D8): they find out from the refund view | No push | Parked |
| S5 | Ops does not answer a "Can't make" before the slot: what the restaurant should do, response time, escalation contact | No SLA | Parked |
| S6 | "Accept all" when a late-paid order arrived after the screen loaded: the server refuses with "ticket changed" and shows the new list | Recommended, not confirmed | Default taken |
| S7 | The amendment banner's "seen" mark is kept on the device: a second tablet shows it again | Recommended, not confirmed | Default taken |
| S8 | An approved reduction arrives after the order was marked ready (food already packed) | No rule | Parked |
| S9 | One restaurant in a multi-restaurant group is out of stock: the customer gets a partial lunch | Refund for the missing part only | Parked |
| S10 | Kitchen staff (Chef) has no Schedule access by default; a shared kitchen tablet logged in as Manager exposes Manager actions (menu, decline on Eat Now) | Chef default without access | Default taken |
| S11 | Release alarm: the restaurant gets no sound or push when the ticket is frozen; it relies on the screen being open | Outbox consumer logs only | Parked (planned as its own slice) |
| S12 | The live counts cache lives inside one backend process: a second backend instance would show stale counts | Stated in `ScheduleShopDayCache` | Parked |
| S13 | Handover is recorded only by the rider (Phase 6); the restaurant has no "handed over" confirmation, so a dispute about what left the kitchen has one side's record | Rider-only | Default taken |
| S14 | An add-on switched off in the normal menu now also hides it from Schedule; a cart already holding it fails at checkout with a named message | Being built in Phase 5 | Default taken |
| S15 | Schedule menu features cut for the pilot: "today only" dishes, per-dish order-by override, bulk on/off, 60-day closure calendar, "+N for today" restock | Not built | Parked |
| S17 | The Schedule menu shows "N left today", not "N booked today", and does not pre-fill the order-by time: the menu API has neither field | Verified 2026-12-02 | Parked |
| S18 | Who pays for a late customer cancel that ops approves after the restaurant has cooked: `CUSTOMER_CANCELLED` is restaurant-funded today | `RefundFundingRule` | Parked |
| S19 | A dish cannot go on Schedule without a daily max (backend requires 1..10000 and >= minimum order); the web Add prefills 25 (`DEFAULT_DAILY_MAX`, frontend only) and the restaurant can change it | Decided 2026-12-02 (Samivan) | Default taken |
| S20 | Web Schedule menu (5.1) judge Lows left: all dish rows re-render on each keystroke of the Add field; one full menu reload per stepper tap; the save-error line sits above the list (can be off-screen); "1e2" is accepted as 100 | Judge quick 2026-12-03 | Parked |
| S21 | Slot Ready response: `remaining` counts orders not yet accepted (contract), so an order whose Ready timed out stays ACCEPTED but is in neither `done` nor `remaining`. Rule for 5.6: the card decides "All ready" from the live order statuses, never from `remaining` | Codex re-review 2026-12-03 | Parked, rule set for 5.6 |
| S22 | Slot Accept: an order the customer cancelled before Accept loaded the slot is not listed in `skipped` (the ticket source excludes voided reservations); it still shows as a cancel amendment on the ticket | Codex re-review 2026-12-03 | Parked |
| S23 | Admin order cancel (5.5/5.6): the reason picker shows only on SCHEDULED rows; the admin order DTO has no fulfilment type, so a Schedule order in another non-final state (ACCEPTED, READY) cannot be cancelled from the admin orders list | Found in 5.6 review 2026-12-04 | Fixed 2026-12-05 (backend #124, web #60: the order DTO carries `fulfilmentType`) |
| S24 | Shop Schedule orders page (5.7 browser round): the date picker opens empty (`mm/dd/yyyy`) instead of showing today's service date; the board itself loads today | Found 2026-12-04 | Fixed 2026-12-05 (web #61) |
| S25 | Slot actions say "Last action updated N · 0 still awaiting acceptance at that point" after Mark all ready too; the second half only means something after Accept all | Found 2026-12-04 | Fixed 2026-12-05 (web #62) |
| S16 | No "Ninjasu keeps ₹X, you get ₹Y" line and no rupee amounts on the kitchen screen until finance approves the payout wording (GST on commission) | Hidden | Parked |

## Dine-in

| # | Edge case | Today | Status |
|---|---|---|---|
| D1 | Dine-in has no order Decline and does not need one: staff place the orders; a guest QR table request has its own Reject (`GuestOrderApprovalController .../reject`), and a mistake after firing is a KOT void (`floor.void_kot` permission) | Verified 2026-12-02 | Default taken |

## Elsewhere (pointers, details live in their own notes)

- Eat Now manual capture open items (T11 admin record for unrefundable extra captures, reconciliation confirms only the first captured payment, captured amount not validated at confirm): `eatnow-manual-capture-plan.md`, "E2c tests".
- App findings not yet decided (location permission dialog without an Open-settings link, Plus Code addresses, cold start opens Eat Now, and others): current-focus memory, "Findings not fixed".
