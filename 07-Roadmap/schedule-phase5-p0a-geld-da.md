# Schedule Phase 5, P0-a: slot "Accept all / Ready all" + live additions: DA + geld

Status: **APPROVED WITH CHANGES (2026-12-02). Superseded in part by [schedule-phase5-plan.md](schedule-phase5-plan.md) v0.2: ticket version instead of order count, Accept all only after cutoff, shop CANCELLED also refused, and the claim below that a status change evicts the cache is WRONG for accept (bug fixed in 5.3).**
Reviews that led here: Codex + Gemini 4 Neon product review (2026-12-02), then devil's advocate + geld on the code.

## Scope (P0-a)
1. Slot-level `POST /api/shops/{shopId}/orders/schedule/slots/{slotId}/accept` and `/ready` (date in the body).
2. `/live` additions: option-grouped dish totals, the amendment list, `readyByAtMs` (already in the view; DTO only).
3. Schedule add-ons follow the live menu `is_available` (one "out of stock" switch).
4. Remove the per-order Decline on Schedule cards.

## What the code already has (read 2026-12-02)
- `ShopDayView` already loads per-order lines WITH option names, amendments (seq, kind, cause, order code, time), `readyByAt`, ticket DRAFT/PUBLISHED, derived status. `ScheduleLiveService.slot()` drops all of it except counts and an amendment count. So item 2 is a DTO change.
- One transition owner: `ScheduleCancelServiceImpl.acceptMember / markMemberReady / declineMember`. Each locks the order GROUP row (`access.locked(groupId)`), checks `ONLINE_ORDERS_MANAGE`, writes audit, publishes events. A re-accept throws `Order is not placed or scheduled`.
- A slot holds orders from MANY groups; a multi-shop group is locked by several shops' calls.
- `ScheduleFactsLoader` reads only `schedule_unavailable_addon`, never `addons.is_available`.
- `TicketPayloadBuilder.build()` makes the frozen v1 publication payload (`PAYLOAD_SCHEMA = 1`).

## Verdicts and conditions

### A. Slot Accept all / Ready all: proceed with conditions
Failure scenario: a loop inside ONE transaction locks 14 group rows in arrival order while ops approves a "can't make" and a customer cancels on the same groups in a different order: deadlock, the whole slot rolls back, the cook sees an error at 11:31.
1. **Reuse, never copy.** The fan-out calls `acceptMember` / `markMemberReady` per order, each in its own transaction (no outer transaction). One transition owner stays.
2. **Skip, don't fail (idempotent).** Orders already in the target state or no longer eligible are skipped. Response: `{done: n, skipped: [{orderCode, reason}], view}`. A second tap or two devices tapping together gives the same end state.
3. **Server picks the members.** The client sends slotId + date + the `expectedOrderCount`/ticket version it was looking at. If the server now has a different count (late-paid order, approved reduction), return 409 `TICKET_CHANGED` with the fresh view and change nothing. [ASK: confirm this stricter rule; the cheaper option is accepting whatever is current.]
4. **Ready all** only readies ACCEPTED orders; any still SCHEDULED are returned as skipped and shown as "1 not accepted yet".
5. Cap members per call (200); permission checked once up front and again per order by the existing methods; audit stays per order (no new audit type).
6. Test on real PostgreSQL: two concurrent accept-all calls, accept-all racing a can't-make approval and a customer cancel, a late-paid order between page load and tap, one order failing mid-way (the others stay done).

### B. /live additions: proceed (DTO only)
- Option-grouped totals via a NEW method, leaving `TicketPayloadBuilder.totals()` and the frozen v1 payload untouched. Group key = item + sorted option names.
- Amendments: send `seq, kind, cause, orderCode, createdAtMs` only. Never the `detail` JSON, amounts or customer name.
- "Acknowledged" banner is kept on the device (last seen `seq` per ticket), so no ack column. Trade-off: a second device shows the banner again. [ASK: acceptable for the pilot?]

### C. Add-ons follow live `is_available`: proceed with conditions
Failure: the customer menu hides paneer but the cart or checkout still accepts it, or the reverse, because three readers disagree.
1. Change the ONE availability resolver input (`ScheduleFactsLoader`: unavailable = switched off in Schedule OR `is_available = false`) and verify that the "starts at" price SQL (`StartsAtPriceQueries`), cart add and checkout all go through the same facts. Test each.
2. A cart that already holds a now-unavailable option fails at checkout with a named message ("Paneer is no longer available"), the same path as a sold-out dish.
3. Turning an option back on does not touch the Schedule switch. Two states, one effective answer.

### D. Remove per-order Decline: proceed with conditions
Failure: the button is hidden in the UI but `PATCH` order status with DECLINED still works for the shop role, so the bypass remains for anyone with the API or an old tab.
1. Backend: `ScheduleMemberTransitions.validate` refuses DECLINED when the actor is the shop (admin and ops decline stay).
2. "Can't make" must support the whole slot (every dish, full quantity) for a closed kitchen. [ASK/CHECK: confirm in the 2d.6a plan; if it does not, keep Decline behind a "Close this slot" confirmation instead.]

## geld summary
- **Schema/state change: none.** No SQL, no migration, no entity. Everything is a read-model, DTO or transition-call change.
- Cost to change now: free (nothing built).
- Keeps: the single transition owner, the invalidate-on-commit live cache (a status change already evicts the shop's cache, so accept-all shows on the next poll), the frozen v1 payload.
- Revisit: the in-process cache assumes one backend instance (already stated in `ScheduleShopDayCache`); a release alarm (Web Push) is a separate slice, not in P0-a.

## Open decisions (Samivan)
1. Strict `TICKET_CHANGED` check on Accept all (A.3).
2. Device-local banner acknowledgement (B).
3. Whole-slot "can't make" vs Decline kept behind a close-slot confirmation (D.2).
4. Go for the backend work itself.
