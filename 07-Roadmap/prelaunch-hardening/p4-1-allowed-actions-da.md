# P4.1 devil's advocate: server-owned `allowedActions` + one guarded status writer

Date 2026-12-12. Verdict: **proceed with conditions** (C1 to C8). No SQL or schema change is involved, so `/geld` does not apply.
Status of the code: nothing built. Tracker row: [P4.1](./tracker.md).

## Facts found (by mechanism, not by name)

- `allowedActions` exists nowhere: no match in Backend, App, Web or Rider.
- `OrderStatus` is one enum used by **five different machines**: Eat Now delivery (`SellerOrderTransitions`, 26 lines, called only from `OrderServiceImpl.updateOrderStatus`), Schedule member (`ScheduleMemberTransitions`), POS dine-in and takeaway (`PosOrderServiceImpl.validatePosStatusTransition`), payment-driven states (`PENDING_PAYMENT`, `PAYMENT_FAILED`, `PLACED`, `SCHEDULED` set by `EatNowCheckout`, `EatNowConfirmation`, `ScheduleCheckoutWriter`, `GroupPaymentSettlement`), and the cancel and void paths (customer cancel, POS void, counter-sale void, ticket-issue decline).
- Writers of `Order.status`: **13 entity-setter call sites** (CounterSaleServiceImpl:140, OrderServiceImpl:109 and :405, PosOrderServiceImpl:126, :359 and :411, TableCheckServiceImpl:422, EatNowCheckout:88 and :168, EatNowConfirmation:69 and :76, ScheduleCheckoutWriter:138, GroupPaymentSettlement:164 and :185, OpsScheduleTicketIssueApprovalServiceImpl:320) **plus 3 compare-and-set `@Modifying` queries** in `OrderRepository` (lines 214, 221, 228). The CAS queries exist on purpose: they are the F53 race protection for cancel vs decline vs capture.
- `Delivery.status` already has one writer, `DeliveryStatusWriter`. Other status-bearing entities (`TableCheck`, `Bill`, `PaymentRefund`, `GuestOrderRequest`, `DeliveryCashCollection`, `CartSession`) are separate machines.
- Clients derive actions from raw status today: 18 App files, 13 Web files and 3 Rider files mention order statuses or status-to-action logic (for example `KdsTicketCard.tsx` computes `nextStatus` itself).
- `OrderResponse` is declared `x-frozen` in the spec: shipped App builds read it. Adding a field is additive; removing or retyping one is breaking.

## Findings

**1. One writer for all order statuses. Failure:** the machines differ by order type, source and Schedule membership, and three writes are CAS queries. A single `write(order, newStatus, actor)` is either so permissive it guards nothing, or it forces the CAS paths through load-modify-save and brings back the cancel/decline/capture races F53 pinned. *(Family: state transitions, a second writer skipping the first one's validation.)*
**Mitigation:** make the **legality table** the single owner, not one save method. One class holds `(orderType, source, scheduleMember, from) -> allowed next statuses`; `SellerOrderTransitions`, `validatePosStatusTransition` and `ScheduleMemberTransitions` become views of it; each CAS query takes its `from` set from the same table. Enforce the writer boundary with an ArchUnit rule (frozen baseline) that only the named writers touch `Order.status`.
**Verdict:** proceed with conditions C1, C2, C3.

**2. `allowedActions` computed from status alone. Failure:** an action also needs a permission (`ONLINE_ORDERS_MANAGE`, `ONLINE_ORDERS_DECLINE`), a Schedule path (`acceptMember`, `markMemberReady`) and an actor (seller, rider, customer, admin). A staff member without the permission sees a button that answers 403; a rider sees a seller action.
**Mitigation:** compute per audience, inside that audience's DTO (seller order, customer order, rider delivery), from the legality table **and** the caller's permissions. No universal list.
**Verdict:** proceed with conditions C4, C5.

**3. Old app builds. Failure:** EAS builds stay on phones for weeks. A build that does not know `allowedActions` reads an absent field; if the new server stops sending what the old client derives from, or the client treats "absent" as "no actions", the kitchen screen goes dead.
**Mitigation:** additive field only; the client uses `allowedActions ?? legacyDerive(status)`; the legacy derivation is deleted only after the minimum app version (tracker P5.6) forces the update.
**Verdict:** proceed with conditions C6. This also moves **P4.3** (dead client code) behind the force-update.

**4. Goal vs delta (check #9). Failure:** "one guarded writer" is graded on the three writers named in the tracker, while 13 setter sites and 3 CAS queries stay outside it. A half-migration is waved through.
**Mitigation:** the done-criteria is the list above, by file and line, closed by the ArchUnit rule; any remaining caller is a finding, not a footnote. Scope is stated: **Order and Delivery only**. `TableCheck`, `Bill`, `PaymentRefund`, `GuestOrderRequest`, `CashCollection` and `CartSession` are separate machines, out of P4.1.
**Verdict:** proceed with conditions C1, C7.

**5. A stale list. Failure:** `allowedActions` is a snapshot at fetch time; a click after another actor moved the order still reaches the server.
**Mitigation:** none needed on the server (it already validates and the CAS queries decide the race); the clients refetch on 400/409 and never treat the list as authorisation. Documented, not built.
**Verdict:** proceed.

## Conditions

- **C1** Scope in writing: Order and Delivery; the 16 writer sites above are the done-criteria; ArchUnit rule closes it.
- **C2** Slice 1 changes no behaviour: the legality table plus pin tests (extend `OrderTransitionMatrixTest` so a new status without a decision fails) and `ScheduleMemberTransitionsTest`.
- **C3** CAS queries stay; they read their `from` set from the table.
- **C4** `allowedActions` is per audience DTO, computed from the table and the caller's permissions.
- **C5** Slice 2 (field) lands in the Backend first, with the spec refreshed and `oasdiff` additive.
- **C6** Client switch uses the fallback `allowedActions ?? legacyDerive(status)`; legacy deletion and P4.3 wait for the minimum-version force update.
- **C7** The Backend test PRs (#151 route matrix, #153 order CAS, #155 Schedule SQL) merge into `feature/hardening` before slice 1, because they are the net under this change.
- **C8** `OrderServiceImpl` and the POS service are hot files: slice 1 branches from a fresh `feature/hardening` and lands quickly.

## Questions for Samivan (none block slice 1)

1. Scope Order + Delivery only, as above? (Recommended: yes.)
2. Should `allowedActions` include permission-gated actions the caller is missing as absent (recommended) or as present-but-disabled with a reason?
3. Is the minimum-version force update (P5.6) the gate for deleting the client fallback, or a fixed date after release?

## Slices (proposal)

1. Table and pin tests (Backend, no behaviour change).
2. `allowedActions` on the seller order, then the customer order, then the Rider delivery (Backend, additive; spec refresh).
3. Client switch with fallback (Web KDS and orders first, then App, then Rider).
4. ArchUnit writer rule and the consolidation of the remaining setter sites.
5. After the force update: delete the client fallback (this is P4.3's share).

## Slice 2a as built (2026-12-13, Backend PR on `hardening/p4-1-allowed-actions-orders`)

- **The DA assumed separate per-audience DTOs; the code has one shared `OrderResponse`** (the shop's `GET /api/shops/{id}/orders` and the customer's `GET /api/orders` both return it). So the field is one `allowedActions` on `OrderResponse` whose meaning is *what the caller may do now*; each read path fills it for its own audience (`OrderActions.forSeller` / `forCustomer`). A separate DTO per audience is not needed for C4.
- **Shape:** a list of `{action, toStatus}` (`ACCEPT`, `DECLINE`, `START_PREPARING`, `MARK_READY`, `DISPATCH`, `MARK_DELIVERED`, `CANCEL`), sorted by action. The client needs no status mapping.
- **`null` means this path does not compute it; `[]` means computed and nothing is allowed.** The client fallback `allowedActions ?? legacyDerive(status)` (C6) keys on `null`.
- **Q2 answered as recommended:** a permission the caller lacks makes the action absent, not disabled. Decline needs `ONLINE_ORDERS_MANAGE` and `ONLINE_ORDERS_DECLINE`; every other seller move needs `ONLINE_ORDERS_MANAGE`.
- **Rule:** an action is listed only when the server would accept it (`OrderActionsTest` checks every seller offer against `SellerOrderTransitions.validate`).
- **Covered:** seller board list, seller single read, customer single read, active order, history, and the customer cancel response. Not yet covered (still `null`, client fallback applies): the seller `PATCH status` Schedule branch, Schedule members (their own shop DTO and group cancel), POS KDS tickets, the rider delivery, and the admin list.

## Slice 2b-1 as built (2026-12-14, Backend branch `hardening/p4-1-delivery-legality`)

- **`entity/DeliveryLegality`** is the one table for `DeliveryStatus` moves, three machines: `RIDER_STEP` (ASSIGNED to PICKED_UP to OUT_FOR_DELIVERY), `COMPLETE` (OUT_FOR_DELIVERY to DELIVERED), `END_EARLY` (any live status to CANCELLED or FAILED). The actor and the endpoint pick the machine; the table says what it allows. Delivery needs no `Machine` per actor: rider, staff, batch and the order-cancel cascade share the same moves.
- **Guards now reading the table (no behaviour change, messages kept):** `updateMyDeliveryStatus` (RIDER_STEP), `completeDelivery` and `forceCompleteDelivery` (COMPLETE), `cancelDelivery` and `reassignDelivery` (END_EARLY), `BatchRun` pickup filter and the drop precondition (RIDER_STEP).
- **Left as they were on purpose:** the cancel cascade and batch cancel/replace-rider keep their repository queries over `DeliveryStatus.TERMINAL_SET` (a test ties that set to the table: a status is terminal exactly when it has no END_EARLY move); `BatchRiderServiceImpl` "rider change only while all ASSIGNED" is a batch-state precondition, not a move.
- **Pinned by:** `DeliveryLegalityTest` (every pair of every machine, the terminal tie, `sourcesFor`) and `DeliveryTransitionMatrixTest` (every status x target through `updateMyDeliveryStatus`, `cancelDelivery`, `reassignDelivery`, `completeDelivery`, `forceCompleteDelivery`, with the existing refusal messages).
- **Mutation check:** 9 mutants over the guard sites and table cells, 8 killed. Survivor: the `BatchRun.pickup` ASSIGNED filter. It is shadowed by the earlier `states.hasHandover` return and a non-ASSIGNED batch delivery cannot exist without a handover (per-delivery moves on batch deliveries are refused), so no public-API test can reach it; the handover test now also asserts one pickup change per delivery.
- **Not done here (slice 2b-2):** `allowedActions` on the rider `DeliveryDto`; the writer itself still does not enforce the table (slice 4).

## Slice 2b-2 decision (2026-12-14, Codex-checked, claims re-verified in code)

- **Shape:** optional, nullable `DeliveryDto.allowedActions: DeliveryAction[]` with `{action, toStatus, requiresInput}`, a separate type from the order `AllowedAction`. `PICK_UP -> PICKED_UP`, `START_DELIVERY -> OUT_FOR_DELIVERY`, `COMPLETE -> DELIVERED` (`requiresInput` true only here: customer code, cash amount when due).
- **Source:** `DeliveryLegality.RIDER_STEP` and `.COMPLETE`.
- **Audience:** `DeliveryDto` is shared by rider endpoints (`RiderAppController` list, accept, status, complete) and staff endpoints (`ShopDeliveryController` assign, reassign, cancel, force-complete, lookup). The field is filled on rider paths only (every rider response, including the accept retry); staff paths leave it null. The shared `toDto` has no caller context, so the rider paths decorate it.
- **Absent versus present:** `[]` for batch deliveries (`BatchDelivery.refusePerDelivery`), terminal deliveries, an inactive rider, a delivery not owned by the caller, and a linked order that is missing, cancelled or declined. Standalone deliveries (`orderId` null) get the two steps but no COMPLETE (completion is unsupported for them). Do NOT filter on order READY: it is only an accept gate. Keep COMPLETE listed through OTP-wrong-with-attempts-left, throttling and GPS/device checks (those stay execution-time); hide it when OTP attempts are exhausted or the payment state forbids completion.
- **Not in this slice:** staff delivery actions (cancel, reassign, force-complete).
- **Additive-safe:** neither controller carries `@ApiContract` and `DeliveryDto` is not `x-frozen`; the Rider client reads typed JSON, so an optional field is safe.

## Slice 5 / P4.3 as built (2026-12-15, local commits on `hardening/p4-1-slice5-null-paths` Backend, `hardening/p4-3-web-drop-order-fallback` Web, `hardening/p4-3-app-drop-order-fallback` App; not pushed)

- **Decision (Samivan, 2026-12-15):** build now; set the `APP_MIN_VERSION_*` minimum in the same release.
- **The gate, refined:** deleting the fallback in a NEW client build is safe whenever the Backend that build talks to already sends `allowedActions` on every order read the screen renders, so the order is Backend deploy first, clients after. An OLD build keeps its own fallback and keeps working. The minimum version is therefore not what makes the deletion safe; it only matters if the Backend later stops sending what old builds derive from.
- **Backend:** the Schedule branch of the seller `PATCH status` returned `null` (the Web board writes that response into its cache, so the fallback was live there); it now returns the seller list (`[]` for a Schedule member). The customer place-order (also the idempotent hit) and pending-payment reads now carry the customer list. Still null on purpose: POS KDS, rider/staff delivery reads, admin list, payment confirm/cancel/verify responses (no screen reads actions from them; the tracking screen polls GET by id).
- **Clients:** `orderActionsFor` (Web) and `sellerOrderActions` / `customerOrderActions` (App) return the server list or `[]`; `legacy*` helpers and the `canDecline` plumbing into them are deleted. `canDeclineOnlineOrders` in App `roles.ts` has no production reader left (tests only).
- **Rider:** no client switch was ever built for `DeliveryDto.allowedActions`, so there is no Rider fallback to delete; the rider status buttons still derive from status.
- **Not done:** POS KDS switch, Rider switch, staff delivery actions.
