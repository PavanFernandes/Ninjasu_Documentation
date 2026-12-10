---
id: ""
type: plan
status: proposed
apps: [backend, web, customer, rider]
module: "prelaunch-hardening"
anchors: [P5.2, P5.3, F36, TIME-1]
verified_against: "read-only audit 2026-12-11 (Backend hardening/overnight-2026-12-10, Web/App/Rider feature/hardening line)"
updated: 2026-12-11
---

# Time zones: audit and proposed shared owner

Samivan, 2026-12-11: the time zone should not be one fixed value; it depends on the place and on the product (customer app, dine-in, and so on). Check properly and build a shared feature. This page holds the audit (facts, file:line) and a PROPOSED design that goes through /geld before code. It widens TIME-1 and P5.2 in [one-way-doors-plan](./one-way-doors-plan.md).

## Rule proposed: the zone belongs to the place, not to the person

Every time on screen describes something that happens at a place: a shop's day, a kitchen ticket, a delivery slot. Show it in that place's zone. A zone stored on the user goes stale the moment they travel; the device zone is right only for times the device itself made.

| Surface | Zone that decides "today", cut-offs and displayed times |
|---|---|
| Eat Now ordering, order history, tracking | the shop's zone |
| Schedule (slots, cut-offs, freeze, refunds window) | the service area's zone (already built) |
| Dine-in guest QR, opening hours | the shop's zone |
| POS, KOT numbering, kitchen, bills, reports, stock reset | the shop's zone + `businessDayStartHour` |
| Rider deliveries and batches | the zone of the shop or area the delivery belongs to |
| Admin and ops lists across many shops | each row in its own place's zone; ops board per area (already built) |
| Audit page | the zone of the shop being audited |
| Purely device events (rider notification list) | device zone |

The user's selected location picks the shop or service area; the zone comes from that place.

**Decided 2026-12-11 (Samivan, [plan](./phones-and-time-zones-plan.md) decision 2):** instants (when something happened) are shown in the viewer's device zone, not the place's. The place's zone in the table above decides only calendar rules: "today", the business day, KOT numbering, report ranges, opening hours, stock reset, Schedule slots and cut-offs. The shop zone is set by the platform admin at onboarding; the shop cannot change it.

## Audit (facts unless marked inferred)

### Backend
- **Area zone owner exists (Schedule):** `service/schedule/ServiceAreaSettings.java:36` `zone()`; `ServiceDateResolver.java:19,30-48` (today, windowOpensAt, lastCallAt, readyByAt, atLocalTime). Readers: Schedule menu (`ScheduleMenuScopeLoader:63`, `ScheduleAvailabilityResolver:104-190`, `ScheduleMenuRules:48`, `ScheduleCustomerMenuAssembler:178`), context (`ScheduleContextServiceImpl:58-92`), cart (`ScheduleCartWriter:117,217`, `ScheduleCartViewBuilder:282-287`), freeze (`DueSlotDays:17-38`, `ScheduleFreezeTick:60`, `ScheduleSlotFreezer:45-59`), `BoardCutoffs:28`, `GroupPaymentSettlement:159`, `ScheduleLiveService:51-52`, `ShopServiceDates:26`, `ServiceAreaLiveGuard:40-58`, `RefundWindow:49`, `ShopClosure.closedOn` (area-zone date, `entity/ShopClosure.java:13`). Bypass the owner with their own `ZoneId.of(area.getTimezone())`: `OpsScheduleTicketIssueServiceImpl:118,210`, `ScheduleTicketIssueServiceImpl:162`.
- **Shop zone: none.** IST hard-coded in `BusinessDayResolver.DEFAULT_ZONE`, `GuestSessionServiceImpl:52`, `PosOrderServiceImpl:45` (KOT number resets at IST midnight, :116), `SalesReadModelServiceImpl:25`, `ReportPdfRenderer:46`, `ReportXlsxRenderer:42`, cron zones in `ItemStockResetJob`, `IdempotencyKeyCleanupJob`; also `StockLedgerServiceImpl:156`, `AuditServiceImpl:88` (sends IST as `AuditDtos.Page.zone`). Bills, counter sales, reports use the IST resolver + shop start hour (`BillServiceImpl:232,434`, `CounterSaleServiceImpl:198-199`, `ReportServiceImpl:259,303-304`).
- **Shop hours:** `Shop.java:128,131` `openingTime`/`closingTime` zone-less `LocalTime` (`ShopDto:53-56`, `GuestTableInfoResponse:24-25`); only the guest QR gate reads them, against IST (`GuestSessionServiceImpl:279-291`). Eat Now has no opening-hours check on the server (inferred: no other reader of `getOpeningTime`). `businessDayStartHour` `Shop.java:176` (default 5).
- **Offset-less timestamps:** `LocalDateTime.now()` (UTC wall time, JVM pinned to UTC) in `AuthServiceImpl` (OTP), `DeliveryServiceImpl`, `DeliveryEvent:109`, `DeliveryCashRecorder:84`, `DeviceServiceImpl:67`, `RiderServiceImpl:144`, `RoleAdminServiceImpl:165`, `UserServiceImpl:108`, `UserInfoResponse:45`; `JacksonConfig:15-16` writes them as ISO strings with no `Z`/offset in `DeliveryDto:31-32`, `DeliveryEventDto:37`, `LocationDto:19`, `RiderProfileDto:21`, `RiderAdminDto:28,31`, `CashDiscrepancyDto:20`, `PendingInviteResponse:21-22`, `ServiceAreaDto:25`.
- **Zone sent to clients:** `ScheduleContextDto:77`, customer group detail `timeZone` (`ScheduleCustomerDtos:60`), admin `ServiceAreaDto:22`, `AuditDtos.Page.zone` (always IST). None on Shop, Order, Bill, BoardDtos; slots are zone-less `LocalTime` (`util/SlotTimes.java`). `OrderNotificationListener:158` pushes area wall-clock text with no zone label.

### Web
- Helpers: `shared/utils/time.ts` (`INDIA_TIME_ZONE` default for `businessToday`, `businessDayBounds`, `zonedWallTimeToMs`, `formatTime`; `formatTime(ms, null)` = viewer zone), `shared/hooks/useBusinessToday.ts:18-20` (IST default), `features/shop/utils/auditTime.ts:9-48` (fixed `IST_OFFSET_MS`), `billViewModel.ts:49`, `reportFormat.ts:37-45` (literal " IST"), `admin/services/service-area.utils.ts:20,57` (`todayInZone`). 59 helper call sites in 20 files; only the ops board passes a zone from the API.
- Device-zone call sites bypassing helpers (~11): `admin/components/OrdersList.tsx:47`, `RefundBoard.tsx:213`, `RefundDetailDialog.tsx:42`, `AddonReviewQueue.tsx:58`, `OnlinePriceCapCard.tsx:17`, `admin/services/commission.utils.ts:60,65`, `shop/components/DeliveryTimelineDialog.tsx:52` (parses an offset-less UTC string as local: times likely shown 5 h 30 min early, inferred), `shop/components/pos/CounterSaleSalesList.tsx:103`, device "today" in `PurchasesTab.tsx:29-46`, `RecordPurchaseDialog.tsx:44-46`, `InsightsTab.tsx:51-53`.
- Schedule shop side shows hard-coded IST (`ScheduleOrdersBoard.tsx:46`, `ScheduleTicketCard.tsx:129`) while the server uses the area zone. Audit range maths ignores `page.zone`.

### App (customer + POS)
- Helpers: `shared/utils/dateTimeFormat.ts:27` `formatClockTime(ms, zone)`, `features/schedule/scheduleTime.ts:7,47`, `utils/deviceTimeZone.ts:2`. No `Asia/Kolkata` literal.
- Schedule uses the area zone from the API (`ScheduleHomeBody:52`, `ScheduleMenu:95,114`, `ScheduleCartBar:27`, `useScheduleContext:92`); fallbacks: `ScheduleStateView:32` to `'UTC'`, `scheduleCancelCopy.ts:39` to device, `useScheduleRecovery.ts:39` device.
- Device zone: `orders/refundCopy.ts:11`, `pos/components/CheckBillScreen.tsx:31`, `pos/components/PosHistoryScreen.tsx:28-98` (calendar midnight, ignores `businessDayStartHour`: disagrees with Web and server after midnight).
- Eat Now shows no clock times (elapsed minutes only, `OrderTrackingScreen.tsx:35`).

### Rider
- No date helpers. `app/(rider)/batch/[id].tsx:163` raw area wall clock; `app/(rider)/notifications.tsx:28-29` device-local (device-made times, correct); `rider.service.ts:39-40` offset-less strings, not displayed.

## Bugs found on the way (true even with India only)
1. App POS history and bill use calendar midnight, Web and server use the business day: a 1 a.m. sale lands on different days (same family as P3.4).
2. Offset-less `LocalDateTime` in delivery, rider, invite and service-area DTOs; Web `DeliveryTimelineDialog` likely shows UTC as local (inferred, check on screen).
3. Eat Now accepts orders outside shop hours (inferred).
4. `ScheduleStateView` falls back to UTC.

## Proposed shared feature (needs /geld)
- **Backend owner** `PlaceZones`: `forShop(shop)`, `forServiceArea(area)` (wraps `ServiceAreaSettings.zone()`), `forOrder(order)`; `BusinessDayResolver` takes the zone instead of `DEFAULT_ZONE`; the two ticket-issue services use the owner. Cron jobs that reset per shop run hourly and act on shops whose local midnight passed (inferred design, geld to confirm).
- **Schema:** `shops.timezone varchar(50) NOT NULL DEFAULT 'Asia/Kolkata'`, IANA, validated like `service_areas.timezone`; set at shop creation from the country default (a multi-zone country later needs lookup from the shop's coordinates).
- **API:** a `timeZone` field on Shop, Order, Bill, report and audit responses; offset-less `LocalDateTime` fields sent as instants with `Z`.
- **Clients:** one helper per app taking the zone explicitly (Web `time.ts` without the IST default, App `dateTimeFormat.ts`, a new one in Rider); raw call sites move to it.
- **Tripwire test:** fails on `ZoneId.of(`, `"Asia/Kolkata"`, `LocalDate.now()` or `LocalDateTime.now()` without a zone outside the owners (same shape as `PaiseConversionTripwireTest`); a lint rule in Web for `toLocale*` / `new Date().setHours`.
- Effort estimate (unmeasured): backend 2-3 days, Web 1-2, App 1, Rider half a day.
