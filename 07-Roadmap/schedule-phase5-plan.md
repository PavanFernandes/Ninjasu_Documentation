# Schedule Phase 5: the restaurant side

Status: **BUILT (2026-12-04).** 5.1-5.6 merged into `feature/schedule` (web #58 #59, backend #117-#122). 5.7 browser round passed on the scratch stack (web, phone width; orders paid through Razorpay test Checkout): menu set-up, demand before cutoff, ticket + Accept all, late-paid order (+1 amendment), Can't make → ops approve → banner + restaurant-funded refund issued, Ready all with one order left (skipped + "Accept remaining (1)"), stale Accept refused with "Ticket changed" and the card refreshed, ops cancel with reason (Delivery unavailable → platform-funded refund issued after admin approval). One bug found and fixed: backend PR #123 (refund-reason SQL also drops Hibernate's generated `payment_refunds_customer_reason_check`). Lows S23-S25 (`product-edge-cases.md`) fixed 2026-12-05: backend #124, web #60 #61 #62. Not done in 5.7: the customer phone app (deferred to a later phone round). Plan text below is v0.2 as reviewed.
Lane: Lane 1 (this plan). Lane 2 runs Phase 6 (rider) in its own session.
Inputs: [schedule-plan.md](schedule-plan.md) Phase 5 · [schedule-implementation-order.md](schedule-implementation-order.md) 5.1-5.3 ·
product review by Codex + Gemini 4 Neon (2026-12-02) · DA + geld: [schedule-phase5-p0a-geld-da.md](schedule-phase5-p0a-geld-da.md) (this plan wins where they differ) ·
parked gaps: [product-edge-cases.md](product-edge-cases.md).

## 1. Goal

**Exit:** a restaurant manager turns dishes on for lunch, watches orders come in, gets one ticket at cutoff, accepts and readies the whole slot in two taps, packs by order code, and reports a shortage without calling anyone.

Build-first rule (Samivan 2026-12-02): finish the order-to-delivery system; business-rule and contract gaps go to [product-edge-cases.md](product-edge-cases.md), not into this phase.

## 2. Decisions locked (Samivan, 2026-12-02)

| # | Decision |
|---|---|
| L1 | One Schedule screen per restaurant: one card per slot. Before cutoff it shows live demand ("Taking orders"); at cutoff the same card becomes the ticket ("Ticket ready"). No separate "Upcoming" screen. |
| L2 | "Accept all" / "Ready all" per slot. Each order is still moved by the existing single-order code, one short transaction per order; orders already moved or cancelled are skipped and listed. |
| L3 | "Accept all" works only once the ticket is published (after cutoff), so a customer can still cancel before cutoff. It sends the ticket version it was showing; if the ticket changed (new order, cancel, reduction), it refuses with "ticket changed" and returns the fresh ticket. "Ready all" never refuses for a change: it readies what is accepted and reports the rest. |
| L4 | Dish totals on the ticket are grouped by item + options ("6× Thali (Large, Egg)"). |
| L5 | Changes after the ticket is published show as a banner ("+1 Biryani (N7-A)", "-2 Thali (N3-B)", "N9-A cancelled") until tapped; the "seen" mark is kept on the device. |
| L6 | No rupee amounts on the kitchen screen. No "Ninjasu keeps ₹X" line in this phase. |
| L7 | Chef has no Schedule access by default; the Owner or Manager runs the screen. A restaurant can grant access to a role. |
| L8 | **Schedule: no restaurant Decline.** Button removed and the server refuses a shop decline or cancel of a Schedule order. A shortage is a "Can't make" request; ops approves it; the customer is refunded and sees **"Out of stock"**. |
| L9 | Ops may cancel a Schedule order only for a NON-restaurant reason (customer asked, delivery impossible, area closed), with a recorded reason and an audit entry, never as "restaurant declined". A delivery or area failure must not be charged to the restaurant. |
| L10 | **Eat Now keeps Decline**, behind a new permission `online_orders.decline` (Owner and Manager by default; a restaurant can grant it). Refund only if paid online; COD is never refunded. |
| L11 | An add-on switched off in the normal menu is also off for Schedule (one "out of stock" switch). |
| L12 | Schedule menu for the pilot: one order-by time (asked first), dish on/off, daily max with "left today", "Closed today". Everything else is parked (S15, S17). |
| L13 | Before any backend edit, Lane 1 tells Samivan, who pauses Lane 2's backend work and confirms it; Lane 1 then checks the backend has no uncommitted changes and is on fresh `origin/feature/schedule`. |
| L14 | Not live yet: the new permission goes into the default role templates in code; existing test shops get it by the Owner ticking it in Roles. No data repair. |

Out of scope (next feature, after Phase 5): **Eat Now order response**: auto-accept switch in shop settings (on by default), decline by reason code or custom text with follow-up actions, declining an auto-accepted order. Memory `project_eatnow_order_response_idea`; gaps E1-E9.

## 3. What already exists (verified in code 2026-12-02, after review)

| Piece | State |
|---|---|
| Schedule menu API (`ScheduleMenuController`, `ScheduleMenuDtos`) | Built; dish has `dailyMaxQty` + `remainingQty`, no "booked" count, no suggested order-by time; no web screen |
| Shop-day view (`ShopDayViewLoader` / `ShopDayView`) | Ticket DRAFT/PUBLISHED, per-order lines with option names, amendments `{seq, kind, cause, createdAt, orderCode}` (dish and quantity only inside `detail`), derived status; `readyByAt` is null until published; in-process cache, 10-minute drift guard |
| `/live` | Sends counts, item-level totals, amendment COUNT; drops per-order lines and amendment details |
| **Bug (exists today):** accepting a Schedule order does not evict the live cache | `acceptMember` publishes no event (only `markMemberReady` does), so `/live` can show "awaiting accept" for up to 10 minutes |
| Accept / ready | Per order only (`ScheduleCancelServiceImpl.acceptMember` / `markMemberReady`, each locks the order group) |
| Shop decline of a Schedule order | Possible with status DECLINED **or CANCELLED** (`OrderServiceImpl.updateOrderStatus` routes both to `declineMember`) |
| Admin decline of a Schedule order | `declineMember` with admin access; refund reason `RESTAURANT_DECLINED` (breaks L9) |
| Refund funding | `RefundFundingRule`: `OTHER`, `CUSTOMER_CANCELLED`, `ITEM_UNAVAILABLE`, `RESTAURANT_DECLINED` are charged to the restaurant; `RIDER_ISSUE`, `LATE_DELIVERY`, `GOODWILL` to the platform |
| Customer refund text | `RefundSummaryMapper`: `ITEM_UNAVAILABLE` → "An item became unavailable" (also used by Eat Now stock-fail refunds) |
| Role templates | New shops are seeded in Java from `PermissionTemplates.DEFAULT` (`ShopServiceImpl.seedDefaultRoles`); `LEGACY` drives `legacyMyRole()` |
| "Can't make" | Raise (shop) + approve/reject (ops) built; one dish per request; raising stops at slot start |
| Web `/shop/schedule` | Per-order cards with Accept, Mark ready, Decline; gated on membership, not `online_orders.manage`; does not call `/live` |
| Schedule add-on availability | `ScheduleFactsLoader` and the separate "starts at" SQL (`StartsAtPriceQueries`) both ignore `addons.is_available`; checkout refuses with ids + a generic message |

## 4. Implementation phases

| Slice | Repo | What | Depends on | Risk tier |
|---|---|---|---|---|
| **5.1 Schedule menu (web)** | Ninjasu_Web | `/shop/schedule-menu`, phone-first, gated by `menu.manage`: the order-by time is asked first (the API refuses a dish without it); dish list with on/off switch, daily max stepper, "N left today" from `remainingQty` when a max is set; "Closed today" toggle; a dish with its own order-by time shows it (read-only) so the single time does not mislead | nothing (no backend change) | UI |
| **Backend window** (one window, back to back, L13) | Ninjasu_Backend | 5.2 → 5.3 → 5.4 → 5.5 below, each its own PR into `feature/schedule` | Samivan pauses Lane 2 | |
| **5.2 Decline rules + refund text** | Ninjasu_Backend | (a) tests first: Eat Now decline of a COD order and of an unpaid online order refunds nothing; a paid online order refunds once; a Schedule decline of an unpaid group is refused. (b) `online_orders.decline` added to `Permission` and `PermissionTemplates.DEFAULT` (Admin, Manager), never to `LEGACY`; Eat Now decline requires it (on top of `online_orders.manage`); `legacyMyRole()` regression test. (c) Schedule: `ScheduleMemberTransitions` refuses DECLINED and CANCELLED from the shop; `declineMember` refuses non-admin callers. Tests: shop DECLINED and CANCELLED refused; owner, manager, staff, a granted custom role, a revoked role. (d) `ITEM_UNAVAILABLE` customer text → "Out of stock" (list every reader, Eat Now included) | window | state machine + money |
| **5.3 Slot actions + live ticket** | Ninjasu_Backend | (a) fix the cache bug: accept evicts the shop-day cache after commit. (b) `POST .../orders/schedule/slots/{slotId}/accept` (body: serviceDate, expectedTicketVersion; only when PUBLISHED) and `/ready` (body: serviceDate); per-order transactions; response `{done, skipped[{orderCode, reason}], remaining, live}` built from a fresh load, not the cache; cap 200. (c) `/live` additions: option-grouped totals (new builder method; frozen v1 payload untouched); `orders[]` `{orderId, code, status, lines[{name, options, qty}]}` (no names, no amounts); amendments with `{seq, kind, cause, orderCode, dishName, qtyDelta, createdAtMs}` projected from `detail` (no amounts); `readyByAtMs` also while DRAFT (from the slot settings); `issues[]` for the slot `{dishName, qty, status, decisionNote}` | 5.2 | state machine |
| **5.4 Add-ons follow the live menu** | Ninjasu_Backend | `ScheduleFactsLoader`: keep `addonsOffForSchedule` (the Schedule switch) separate from a new "effectively unavailable" set (switch OR `is_available = false`) used for availability; `StartsAtPriceQueries` adds `a.is_available = true`; checkout's refusal carries the dish/add-on name. Tests: customer menu, "starts at", cart add, existing cart at checkout, a required group with no available option, re-enabling an option while its Schedule switch stays off | 5.3 | menu + checkout path |
| **5.5 Ops cancel reason (backend)** | Ninjasu_Backend | Ops/admin cancel of a Schedule order takes a reason: customer asked → `CUSTOMER_CANCELLED`; delivery impossible / area closed → a platform-funded reason (`/geld`: reuse one or add a value; a new value needs SQL, Samivan runs it); "other" requires a note; never `RESTAURANT_DECLINED`; audited; idempotent. Who funds a late customer cancel is parked (S18) | 5.2 | money |
| **5.6 Slot ticket screen (web)** | Ninjasu_Web | Replace the per-order board, gate on `online_orders.manage`: one card per slot, header "12:30 · Ready by 12:05 · Taking orders / Ticket ready"; option-grouped totals; "Accept all (14)" after cutoff, then "All ready"; skipped and remaining shown with "Accept remaining (1)"; the card never says ready while work remains; "ticket changed" refreshes the card; amendment banner (L5); collapsible order codes with their lines for packing; "Can't make" (existing dialog: dish + quantity first, order picker and note under "Optional", one dish per request said on screen), and per-request status on the card: waiting for Ninjasu / approved / not approved + ops note; no amounts; no Decline; last-updated time and "Updating…" instead of zero when a poll fails; honours `nextPollSeconds`. Eat Now board hides Decline without `online_orders.decline`. Admin web: reason picker for ops cancel (5.5) | 5.3, 5.5 merged | UI |
| **5.7 Browser round** | — | Samivan + Claude walk the restaurant day at phone width: menu set-up, demand before cutoff, ticket, Accept all, a late-paid order ("ticket changed"), Can't make → ops approve → banner, Ready all with one order left, ops cancel with a reason | all | — |

Release alarm (sound or push when the ticket goes live) is NOT in this phase (S11). Single backend instance is a pilot deployment constraint (S12).

## 5. Contracts (sketch, frozen in the 5.3 brief)

```
POST /api/shops/{shopId}/orders/schedule/slots/{slotId}/accept
  body  { "serviceDate": "2026-12-03", "expectedTicketVersion": 2 }
  200   { "done": 13, "skipped": [{ "orderCode": "N7-A", "reason": "CANCELLED" }], "remaining": 0, "live": <Slot> }
  409   data { "TICKET_CHANGED": "..." } + fresh <Slot>      (version moved)  · 409 TICKET_NOT_PUBLISHED (before cutoff)
POST /api/shops/{shopId}/orders/schedule/slots/{slotId}/ready
  body  { "serviceDate": "2026-12-03" }
  200   { "done": 12, "skipped": [...], "remaining": 1, "live": <Slot> }   (remaining = orders not yet accepted)
  403   no online_orders.manage · 400 invalid slot/date · 422 over cap

GET /api/shops/{shopId}/orders/schedule/live   (additions per slot)
  dishTotals[] { itemId, name, options[], qty }
  orders[]     { orderId, code, status, lines[{ name, options[], qty }] }
  ticket.readyByAtMs (also while DRAFT) · ticket.amendments[] { seq, kind, cause, orderCode, dishName, qtyDelta, createdAtMs }
  issues[]     { issueId, dishName, qty, status, decisionNote }
```

## 6. Tests and checks

| Slice | Fast tier (in the lane) | Extra |
|---|---|---|
| 5.1, 5.6 | `pnpm run lint`, `npx tsc --noEmit`, unit specs for pure helpers (Playwright runner) | screenshots at phone width |
| 5.2, 5.3, 5.5 | touched test classes; real-PostgreSQL tests (copy `@EmbeddedPostgresJpaTest` fixtures): two concurrent Accept-all calls; Accept-all racing a can't-make approval and a customer cancel; a change with the SAME order count (one cancel + one late payment; a quantity-only reduction) gives 409; a change arriving mid-loop (reported in `remaining`); a lost response then retry (same end state); one order failing mid-way (others stay done); `/live` right after Accept all shows ACCEPTED; Accept all before cutoff refused; shop DECLINED and CANCELLED refused | mutation run on the decline/refund rule and the skip rule; Neon review of each money PR |
| 5.4 | menu, "starts at", cart and checkout availability tests | — |
| Wave (after 5.6) | full backend suite once (`-Dtest='!NinjaDeliveryServiceApplicationTests'`), web lint + build, `/gcp judge quick` | 5.7 browser round |

CI runs compile (backend) and lint + build (web) only, so the lane runs tests locally before each PR.

## 7. Branches, merge order, ownership

- Every slice branches from fresh `origin/feature/schedule` and merges into `feature/schedule` (never `main`). Docs go on the shared `docs/schedule-phase5-6` branch.
- Order: **5.1** (web, can start now) → **backend window: 5.2 → 5.3 → 5.4 → 5.5** (Samivan pauses Lane 2's backend work and confirms; Lane 1 checks a clean, fresh backend; the window closes when 5.5 is merged and Lane 1 says so) → **5.6** (web + admin web) → **5.7**.
- Lane 2 owns the rider, batch and dispatch folders; Lane 1 must not touch them. Lane 1 owns `service/schedule/shop/**`, `service/schedule/ticket/view/**`, `ScheduleLiveDtos`, the decline paths in `OrderServiceImpl` and `ScheduleCancelServiceImpl`, `Permission`/`PermissionTemplates`, `ScheduleFactsLoader`, `StartsAtPriceQueries`, `RefundSummaryMapper` text, and web `src/features/shop/**` Schedule files. A file both lanes need goes through Samivan.

## 8. Gates before code

- 5.5: `/geld` for the platform-funded reason (SQL only if a new value is chosen, labelled DO NOT RUN until approved; Samivan runs SQL). 5.2 needs no SQL.
- 5.3: DA + geld in [schedule-phase5-p0a-geld-da.md](schedule-phase5-p0a-geld-da.md), with this plan's changes (version not count, PUBLISHED gate, cache fix, fresh load for the response).
- Each slice: `/gcp` brief, then build, then `/gs-ship pr`; stop for Samivan's merge word.

## 9. Review log

| Version | Date | Change |
|---|---|---|
| v0.1 | 2026-12-02 | First draft |
| v0.2 | 2026-12-02 | Codex + Neon: ticket version instead of order count; Accept all only after cutoff; Ready all never refuses; cache-eviction bug on accept; CANCELLED backdoor closed; `/live` gains order lines, amendment dish/qty, issues, ready-by while DRAFT; 5.1 drops "booked today" and the pre-filled time; ops cancel moved into the backend window and must not charge the restaurant (`OTHER` is restaurant-funded); permission seeded in Java, not SQL; "starts at" SQL is a second reader; checkout must name the item; refund text change reaches Eat Now too |
