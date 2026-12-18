JUDGE full - Ninjasu_Web hardening/batch-reuse-correctness-tests vs origin/feature/hardening - 2026-12-09
EVIDENCE: base bf54be3d71854b83bd4cad3f1c1b7ae63a8df3d3 head 80ca23d | scope base PARTIAL SCOPE | rulebook 2026-11-17 | selftest pass | lenses run: reuse, structure, conventions, correctness, security, tests, performance, ui | forced: none | models: all claude | author: this session? no
Scope hint: CHANGED 44 source files in 12 module(s) (36 src, 8 tests); largest: src/features/shop/components/pos (8 of 35 files), tests (8 of 50), src/features/guest (6 of 17), src/features/shop/utils (6 of 18). No FEATURE REVIEW or CROSS-MODULE line was acted on: the default scope is the diff.
GRADE: C-        lowest lens: structure C-
Lens grades: reuse C+ | structure C- | conventions B | correctness C+ | security A | tests C+ | performance A- | ui B+     Skipped: sql (no signal)     Not run: none
(Grades use the totals including Lows under "Low not triaged"; 6 Low = 1 Medium, 6 Medium = 1 High. tests: 8 Medium = 1 High + 2 Medium. PARTIAL SCOPE: diff against origin/feature/hardening, not the pre-push grade for the whole branch.)

LENS structure (3 High, 4 Medium, 0 Low)
F1 [High] [structure] GuestOrderPage grew past the fail limit and now holds six state-clearing effects
  Issue: file 604 -> 642 lines (limit 400); `GuestOrderPage()` 387 -> 423 lines (limit 100). The diff added two effects (lines 105, 148) and one render-time branch (127-146); the "drop the token" rules for table info, check mismatch, 403 and terminal check sit in separate effects (105-118, 148-160, 162-169, 217-225).
  Where: src/features/guest/components/GuestOrderPage.tsx:58-480
  Rule: CORE-STRUCT-01 [DEFAULT]; CORE-STRUCT-02 [DEFAULT]; CORE-STRUCT-03 [DEFAULT]
  Why: every future QR-scoping fix lands in this file, and the spread of effects is what produced the live bug F8.
  Path: guest opens a QR link -> table info + rehydrate + live check queries run in one component -> any of 6 effects clears the token -> F8 shows the failure.
  Evidence: `wc -l` on `git show bf54be3d:src/features/guest/components/GuestOrderPage.tsx` = 604, working tree = 642 (re-run 2026-12-09); smells.txt GuestOrderPage 423 lines.
  Fix: extract `useGuestSessionRehydration(qrToken, tableInfo)` owning the token-clearing effects and one `dropStaleSession()`; move the seated render (398-479) to `GuestSeatedView.tsx`; move `DiningComplete`, `ApprovalRibbon`, `TabButton`, `CenteredMessage`, `BlockedCard` (482-642) to `GuestOrderParts.tsx`; the page is then about 250 lines. Do it with F8 and F17.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F2 [High] [structure] pos.service.ts is over the fail limit and grew
  Issue: 548 -> 553 lines (limit 400) from the `fireKot` signature change; 26 exported async functions plus the types for checks, KOTs, bills, history, menu and keys.
  Where: src/features/shop/services/pos.service.ts:376
  Rule: CORE-STRUCT-01 [DEFAULT]
  Why: a grown file keeps absorbing new POS calls; growth is only 5 lines, so a caller may treat this as Medium.
  Path: any new POS endpoint call is added to this file -> importers across the shop feature depend on one module -> each addition grows it further.
  Evidence: `grep -c "^export async function" src/features/shop/services/pos.service.ts` = 26; `wc -l` = 553 (base 548).
  Fix: split into `pos-checks.service.ts`, `pos-kot.service.ts`, `pos-bill.service.ts` and `pos.keys.ts`, leaving `pos.service.ts` as a re-export during the migration.
  Trade-off: SCHEDULE | effort L (inferred) | delay compounds | needs your decision: yes
F3 [High] [structure] DailyReport is a 155-line function that the diff grew with coordination logic
  Issue: 149 -> 155 lines (limit 100); the diff added the render-time `seenLatest` sync (59-63) and the `useBusinessToday` call.
  Where: src/features/shop/components/reports/DailyReportPage.tsx:54
  Rule: CORE-STRUCT-02 [DEFAULT]
  Why: range, custom mode, tab, filter and search state, query wiring and JSX sit in one function; the rollover-follow rule is state coordination that belongs in a hook and is reusable by the monthly report (F9).
  Path: manager opens the daily report -> range state follows the business day through render-phase logic inside the component -> the same rule must be copied into MonthlyReport (F9 shows it was not).
  Evidence: smells.txt DailyReport 155 lines; file 208 -> 216 lines (`wc -l`).
  Fix: extract `useFollowingReportRange(businessDayStartHour)` returning `{range, setRange, custom, setCustom, latest}`; extract `DailyBillsTab` and `DailyFilters`; target under 80 lines.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F4 [Medium] [structure] four functions over 100 lines grew by prop threading
  Issue: CheckStatusView 160 -> 166 (+6, CheckStatusView.tsx:39), HistoryContent 119 -> 122 (OrderHistoryTable.tsx:126), MonthlyReport 118 -> 120 (MonthlyReportPage.tsx:36), CartSheet 100 -> 103 (CartSheet.tsx:21).
  Where: the four files named above
  Rule: CORE-STRUCT-02 [DEFAULT]
  Why: small growth on already-long functions; each is high anchor by the +N alone, so a caller may escalate.
  Evidence: before -> after from the diff hunks against `git show bf54be3d:<file>`.
  Fix: extract `CheckLines`, `CheckTotals`, `CallStaffButton`; move `buildColumns` to `orderHistoryColumns.tsx`; extract `CartLineRow`; plan each split the next time the file is touched.
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: no | trigger: when any of these four files is next changed
F5 [Medium] [structure] OrderHistoryTable.tsx is over the warn limit and the diff left a mixed-indent buildColumns
  Issue: 252 -> 269 lines (warn 250); `buildColumns` (78-114) wraps the old array but only the first two entries were re-indented; near-duplicate of PurchasesTab (about 22 lines per measure.txt).
  Where: src/features/shop/components/OrderHistoryTable.tsx:78-114
  Rule: CORE-STRUCT-01 [DEFAULT]
  Why: filters, formatters, column definitions and the table are one file.
  Evidence: `wc -l` 269 against 252 at base.
  Fix: move formatters and `buildColumns` to `orderHistoryColumns.tsx` and the table to its own file (about 150 lines left).
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: when OrderHistoryTable.tsx is next changed
F6 [Medium] [structure] the pos components folder has 36 entries and the diff added the 36th
  Issue: `ls src/features/shop/components/pos | wc -l` = 36 (split signal is about 12); prefixes CounterSale* (5), Kot* (5), Kds* (3), Floor*/Table* (4), dialogs; KotLineItem (new) is shared by KDS and counter-sale. Siblings `features/shop/utils` (18) and `features/shop/services` (18) are also over the signal.
  Where: src/features/shop/components/pos/
  Rule: CORE-STRUCT-10 [DEFAULT]
  Why: in a flat folder of 36 nothing says which sub-feature owns a shared component.
  Evidence: `ls ... | wc -l` = 36.
  Fix: `pos/counter-sale/`, `pos/kot/`, `pos/floor/`, `pos/billing/`; `utils/pos/` and `utils/report/`.
  Trade-off: DEFER | effort L (inferred) | delay stable | needs your decision: yes | trigger: before the next POS feature adds files to this folder
F7 [Medium] [structure] lint enforces audience layering but no size or complexity rule
  Issue: eslint.config.mjs has `no-restricted-imports` for admin/shop/guest/marketing/api and nothing for `max-lines`, `max-lines-per-function`, `complexity`, `no-floating-promises` or duplicates.
  Where: eslint.config.mjs
  Rule: CORE-STRUCT-04 [DEFAULT] (systemic, once per package)
  Why: nothing blocked the growth in F1 to F5; the `Promise.resolve().then(...)` calls in GuestOrderPage dodge `set-state-in-effect` unflagged.
  Evidence: `git grep -n "max-lines\|complexity\|no-floating\|jscpd" -- eslint.config.mjs package.json` returns nothing.
  Fix: add `max-lines` (warn 250, error 400), `max-lines-per-function` (warn 60, error 100), `complexity: 12`; ratchet existing offenders with `overrides`.
  Trade-off: DEFER | effort S (inferred) | delay stable | needs your decision: no | trigger: before the next Web feature slice

LENS correctness (1 High, 1 Medium, 4 Low)
F8 [High] [correctness] the stale-token effect also runs while the guest is seated and wipes the live session
  Issue: `rehydrateQuery` and `liveCheckQuery` share the key `guestKeys.check(qrToken)`; after seating, `rehydrateQuery` is disabled but still returns the live poll's cached data, so the effect at :148 runs on every poll result and treats any result where `doesCheckMatchTable` is false as a stale token: it clears the token, calls `removeQueries(guestKeys.check(qrToken))` and `setHasToken(false)` while `session` is still set.
  Where: src/features/guest/components/GuestOrderPage.tsx:148-160 (key sharing :90-91, :174-175); src/features/guest/services/guestApiClient.ts:135-142
  Rule: CORE-ERR-05 [DEFAULT] (partial states); CORE-ERR-10 [DEFAULT]
  Why: scenario A, every normal visit end: staff close the check, the backend answers status CLOSED once and revokes the token, `doesCheckMatchTable` returns false because `status !== "OPEN"`, the effect removes the query so `terminalCheck` becomes null and the "Thanks for dining with us" screen unmounts within a microtask, leaving the guest in the ordering UI with `session` set; the re-created query refetches with no token, gets 403 and ordering is dead until reload. Scenario B, mid-meal: `TableCheck.tableLabel` is a snapshot, `tableInfo.tableLabel` is live, so a staff rename plus a window-focus refetch makes the match false and the same wipe fires.
  Path: guest seated and polling -> staff close the check -> `getMyCheck` returns CLOSED -> `doesCheckMatchTable` false (guestApiClient.ts:140) -> effect :148 (no `session === null` guard; compare :105-118 and :90-97 which have it) -> `clearGuestSessionToken`, `removeQueries`, `setHasToken(false)` -> `DiningComplete` (:375) unmounts before its 4 s timer.
  Evidence: read GuestOrderPage.tsx lines 148-160 on 2026-12-09: the guard is absent; `finishClosedVisit` (:227-237) is the only place meant to remove the query; backend GuestOrderServiceImpl.getMyCheck / resolveSessionForStatus revoke on terminal status (read-only by the correctness lens).
  Fix: guard the effect with `session === null && hasToken` so it only runs at rehydrate time; better, put the rehydrate on its own key or make it a one-shot `queryClient.fetchQuery` so a poll can never trigger it; match on `checkId` or a table id, not the label.
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: yes
F9 [Medium] [correctness] the monthly report does not follow the business-day rollover
  Issue: `MonthlyReport` reads `useBusinessToday` but keeps `month` in `useState(currentMonth)` with no follow logic, the sibling of fix af452d8 which made the daily report follow.
  Where: src/features/shop/components/reports/MonthlyReportPage.tsx:36-39
  Rule: CORE-ERR-10 [DEFAULT]; rubric rule 11 (untouched sibling of a fixed bug)
  Why: on the last day of the month at the 05:00 cutoff `currentMonth` changes but `month` stays, so a closed month is shown labelled current and Next re-enables without moving the view.
  Evidence: `git show af452d8` fixes DailyReportPage; MonthlyReportPage.tsx:36-39 has no `seenLatest` branch.
  Fix: reuse the `followBusinessDay` idea for the month in the same render-phase pattern as DailyReportPage.tsx:59-63.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: yes
F10 [Low] [correctness] the daily report follows the rollover but keeps `page`
  Issue: `onRangeChange` (DailyReportPage.tsx:114-117) calls `setPage(0)`, the render-phase follow path calls only `setRange`.
  Where: src/features/shop/components/reports/DailyReportPage.tsx:59-63
  Rule: CORE-ERR-10 [DEFAULT]
  Why: a manager on bills page 3 at 05:00 lands on an empty page 3 of the new day.
  Evidence: lines 59-63 against 114-117.
  Fix: call `setPage(0)` in the same branch.
F11 [Low] [correctness] fireTakeaway still sends a fresh Idempotency-Key per call (no caller today)
  Issue: sibling of fix e34c7ae, which removed the idiom from `fireKot`; `fireTakeaway` keeps `crypto.randomUUID()` at pos.service.ts:475 and a false comment.
  Where: src/features/shop/services/pos.service.ts:472-478
  Rule: CORE-ERR-03 [MUST]; rubric rule 11
  Why: dead today (`rg fireTakeaway src tests` = 1 definition, 1 comment), reachable by nobody; severity held at Low until it has a caller.
  Evidence: `rg fireTakeaway src tests` shows no call site.
  Fix: delete it or give it an `idempotencyKey` parameter like `fireKot`.
F12 [Low] [correctness] request ids are scoped by qrToken, not by guest session or check
  Issue: `sendWithRequestId` keeps a body's key until a success clears it; the guest store `sentOrders` is scoped by `qrToken`.
  Where: src/shared/utils/sendWithRequestId.ts:16-30; src/features/guest/components/CartSheet.tsx:9
  Rule: CORE-ERR-03 [MUST] (design limit)
  Why: a failed submit then a closed check then a new party ordering the same items in the same SPA instance reuses the old key; the backend `requireSameKot` checks the check id so the result is a conflict, not a double order; very rare.
  Evidence: store key is `scope + "\0" + JSON.stringify(body)`.
  Fix: include the session or check id in the scope string, or clear `sentOrders` in `finishClosedVisit`.
F13 [Low] [correctness] CheckHistory fixes `day` once and never follows the rollover
  Issue: `day` is initialised once from `businessToday(startHour)` with an optional prop and a `useShopRole().shopQuery` fallback, two sources for one value; if the hour is still loading it falls back to 5. Merged with the ui lens finding on the same lines.
  Where: src/features/shop/components/pos/CheckHistory.tsx:71-76
  Rule: CORE-DS-07 [DEFAULT]
  Why: after 05:00 the page says "Yesterday" until the user steps forward; its only caller (DineInHistory.tsx:57) always passes the loaded hour, so the loading-fallback case does not fire today.
  Evidence: read of CheckHistory.tsx:71-76 and DineInHistory.tsx:57.
  Fix: make the prop required and re-sync `day` when it changes, as DailyReportPage does with `seenLatest`.

LENS reuse (0 High, 5 Medium, 1 Low)
F14 [Medium] [reuse] time constants are exported but minute and day literals stay beside the new owner
  Issue: the diff exports MINUTE_MS, HOUR_MS and DAY_MS and leaves `OVERDUE_AFTER_MS = 24 * 60 * 60 * 1000` four lines under the new DAY_MS import in the same file, `window.setInterval(checkRollover, 60_000)` in the new hook that imports from time.ts, and `Math.round(ms / 60000)` in OrderHistoryTable. (The conventions lens found the 60_000 in the hook independently; merged.)
  Where: src/shared/hooks/useBusinessToday.ts:36; src/shared/utils/time.ts:6-9; src/features/admin/services/refund.utils.ts:8; src/features/shop/components/OrderHistoryTable.tsx:52; also duration.ts:12, AgingClock.tsx:90, ops-board.ready.ts:26, pollIntervals.ts:16, TicketIssueQueue.tsx:20, tests/ops-board.fixtures.ts:14
  Rule: CORE-REUSE-05 [DEFAULT]
  Why: the diff itself shows the fix is import-the-constant; the interval is the only thing that rolls the business day over at 05:00.
  Evidence: `rg "60_?000|24 \* 60 \* 60" src` = 14 files, 3 of them touched by the diff.
  Fix: use MINUTE_MS and DAY_MS in the three touched files (about 3 lines); migrate the other five src sites when next touched.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F15 [Medium] [reuse] two helpers turn an instant into a calendar date in an IANA zone
  Issue: `wallPartsInZone` (new, cached formatter, own `hour % 24`) and `todayInZone` (the registry owner for service date in an area's zone) both use `Intl.DateTimeFormat("en-US", { timeZone, ... }).formatToParts`; `todayInZone` returns null on a bad zone, `wallPartsInZone` throws.
  Where: src/shared/utils/time.ts:13-39; src/features/admin/services/service-area.utils.ts:57
  Rule: CORE-DS-07 [DEFAULT]; CORE-REUSE-01 [DEFAULT]
  Why: zone handling drifts (a bad zone throws in one and returns null in the other); the registry row is not updated either (F19).
  Evidence: `rg "new Intl.DateTimeFormat\(" src` = 4 hits; the two en-US formatToParts sites are time.ts:24 and service-area.utils.ts:59; `todayInZone` is a strict subset of `wallPartsInZone` apart from the RangeError catch (read side by side).
  Fix: add `ymdInZone(zone, ms)` to time.ts on top of `wallPartsInZone` and make `todayInZone` a thin RangeError wrapper (about -8 lines).
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F16 [Medium] [reuse] two more local YYYY-MM-DD formatters sit beside the toIsoDate this diff promotes to shared (pre-existing siblings)
  Issue: `PurchasesTab.isoDate` and `RecordPurchaseDialog.todayIso` repeat the month/day `padStart` join; the diff deletes the InsightsTab copy in the same folder for exactly this reason.
  Where: src/features/shop/components/purchases/PurchasesTab.tsx:28; src/features/shop/components/purchases/RecordPurchaseDialog.tsx:43
  Rule: CORE-REUSE-02 [DEFAULT]; rubric rule 11
  Why: the owner is created here and leaves two copies behind.
  Evidence: `rg 'padStart\(2, ?.0.\)' src` lists them; `isoDate` and `toIsoDate` bodies read side by side.
  Fix: import `toIsoDate` in both and delete the two helpers (about -12 lines).
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F17 [Medium] [reuse] the three-statement stale-session teardown is pasted into two new effects (two older variants remain)
  Issue: `clearGuestSessionToken(qrToken); queryClient.removeQueries({ queryKey: guestKeys.check(qrToken) }); setHasToken(false);` at :113-115 and :155-157 (both added), variants at :165-166 and :219-228; a third partial copy without `removeQueries` near :163. (Corroborated by the structure and conventions lenses.)
  Where: src/features/guest/components/GuestOrderPage.tsx:113-115, 155-157, 165-166, 219-228
  Rule: CORE-ARCH-01 [DEFAULT]; CORE-REUSE-03 [DEFAULT]
  Why: a later teardown change must be made at four sites; a site that misses `removeQueries` leaves a stale check cached for the table, which is the F8 failure class.
  Evidence: `rg "clearGuestSessionToken|removeQueries|setHasToken\(false\)" GuestOrderPage.tsx` = 4 sites.
  Fix: one `dropStaleSession()` callback (about -6 lines), inside the F1 hook.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F18 [Medium] [reuse] CheckStatusView migrates four amounts to formatInr and leaves two raw
  Issue: `₹{line.lineTotalSnapshot}` (line 161) and `₹{check.runningTotal}` (line 174) stay raw in a file whose other four amounts now use `formatInr(x, 2)`; CartSheet.tsx:75, 111 and CartBar.tsx:60 have three more inline `₹${...}`.
  Where: src/features/guest/components/CheckStatusView.tsx:161, 174
  Rule: CORE-REUSE-05 [DEFAULT]
  Why: one screen mixes grouped two-decimal amounts with raw numbers.
  Evidence: `rg "₹" src/features/guest -g "*.tsx"` = 5 inline sites in 3 files; only CheckStatusView is in the diff.
  Fix: `formatInr(x, 0)` or `"auto"` at the two lines (output change: thousands grouping); the other three as a follow-up.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: yes
F19 [Low] [reuse] the new shared owners have no row in the shared-helpers registry
  Issue: time.ts helpers, `useBusinessToday`, `draftCart.ts`, `sendWithRequestId`, `billViewModel`/`formatBillDateTime`, `KotLineItem` have no row in Ninjasu_Documentation/01-Architecture/shared-helpers.md.
  Where: Ninjasu_Documentation/01-Architecture/shared-helpers.md (Ninjasu_Web table)
  Rule: none (new class); project rule: update the shared-helpers registry in the same PR (CLAUDE.md)
  Why: the project rule is to update the registry in the same PR.
  Evidence: `rg "businessToday|toIsoDate|draftCart|sendWithRequestId|billViewModel|zonedWall|useBusinessToday|DAY_MS" Ninjasu_Documentation` finds only a roadmap spec and an old judge report.
  Fix: add about six rows in the docs repo (batch push applies).

LENS tests (0 High, 8 Medium, 0 Low)
F20 [Medium] [tests] the "older answer does not clear a newer request's id" test no longer exercises the identity guard
  Issue: the store is keyed by scope plus body so the two sends use different slots; replacing `if (store.get(slot) === entry)` with an unconditional `store.delete(slot)` in a scratch copy leaves all 6 tests green.
  Where: tests/send-with-request-id.spec.ts:52; src/shared/utils/sendWithRequestId.ts:28
  Rule: CORE-VERIFY-04 [DEFAULT]
  Why: the guard protects money paths (refund, KOT, guest order, can't-make) and nothing now checks it.
  Evidence: scratch mutation outside the repo, 6 of 6 pass.
  Fix: send body A twice at once (shared entry), let the first answer clear the slot, start a third send of A, let the second answer arrive and assert the third send's id survives; add a test that two concurrent sends of one body share an id.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F21 [Medium] [tests] every followBusinessDay case uses a single-day range
  Issue: changing `&&` to `||` in the `from === previous && to === previous` condition leaves all 4 tests green.
  Where: tests/report-range-follow.spec.ts:8; src/features/shop/utils/reportRange.ts:67
  Rule: TEST-UNIT-03 [DEFAULT]
  Why: the daily report could jump to a single day when the user views a multi-day non-custom range ending yesterday.
  Evidence: scratch mutation `&&` -> `||`, 4 of 4 pass.
  Fix: add {from "2026-12-08", to "2026-12-10"} and {from "2026-12-01", to "2026-12-08"} cases asserting the same object is kept.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F22 [Medium] [tests] new date logic is private to component files and untested
  Issue: `rangeToMillis` (TODAY, 7D, 30D windows) and `formatPlaced` in OrderHistoryTable, and the day stepping, no-future-days and `dayLabel` logic in CheckHistory, replaced browser-local `setHours(0,0,0,0)` with IST business-day windows; only `businessDayBounds` is tested. The OrdersBoard cutoff changed the same way.
  Where: src/features/shop/components/OrderHistoryTable.tsx:29, 56; src/features/shop/components/pos/CheckHistory.tsx
  Rule: CORE-VERIFY-04 [DEFAULT]; TEST-MAINT-02 [DEFAULT]
  Why: a regression silently shows the wrong day's orders.
  Evidence: `rg "rangeToMillis|formatPlaced|dayLabel" tests` = 0 spec files; only `businessDayBounds` is imported by tests/business-day.spec.ts.
  Fix: move them into `shop/utils` and add pure specs: an order at 04:59 IST is not "Today" at start hour 5; the 7D window starts at the bound of `today` minus 7 days; Yesterday across a month boundary.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F23 [Medium] [tests] useBusinessToday has no test
  Issue: rollover via focus, visibilitychange and a 60 s interval with `setTrackedKey` during render, and DailyReport's `followBusinessDay` wiring, are untested; six screens depend on the hook.
  Where: src/shared/hooks/useBusinessToday.ts:18; src/features/shop/components/reports/DailyReportPage.tsx:55-63
  Rule: TEST-UNIT-03 [DEFAULT]; CORE-VERIFY-04 [DEFAULT]
  Why: a stale or never-rolling "today" at 05:00 is the bug this change exists for.
  Evidence: no spec imports `useBusinessToday` (grep over tests).
  Fix: extract a pure `nextBusinessKey(prev, startHour, now, zone)` and test it; add a browser spec with a mocked clock.
  Trade-off: SCHEDULE | effort M (inferred) | delay stable | needs your decision: no
F24 [Medium] [tests] the bill-formatting tests miss new branches and part of the "same amounts" check is near-tautological
  Issue: `createdAtText` is never asserted (IST), zero-value fee rows are never asserted absent, no bare bill, no PAID `dialogTitle` ("Receipt"), no `compositionNotice` null case (the positive case is asserted at :110), and HTML escaping is not covered although the output goes to `document.write` (the sample "Ninjasu Kitchen & Co" is never asserted as `&amp;`); the `html.toContain(vm.x)` loop (same view model on both sides) can only fail if `escapeHtml` or a row changes, and ReceiptDialog (111 changed lines) has no test.
  Where: tests/pos-bill-formatting.spec.ts:70-100; src/features/shop/utils/billViewModel.ts; src/features/shop/utils/receiptPrint.ts
  Rule: TEST-UNIT-03 [DEFAULT]; CORE-VERIFY-04 [DEFAULT]; TEST-UNIT-05 [DEFAULT]
  Why: the receipt is customer-facing and money-bearing; the Voided heading assertion also pins markup.
  Evidence: `grep -nE "createdAtText|compositionNotice|&amp;" tests/pos-bill-formatting.spec.ts` = 2 hits, both at :110-113 and both for the positive Bill-of-Supply `compositionNotice` case; `createdAtText` and `&amp;` have 0 hits; the spec is 124 lines.
  Fix: one bare-bill test (all fees 0, no payments), one with `outletName: "<b>&"` asserting escaped output, assert `createdAtText` equals "7 Dec 2026, 8:00 pm"; keep literal-value assertions, relabel the `toContain(vm...)` loop, cover ReceiptDialog in a browser or component spec.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F25 [Medium] [tests] guest session storage: three branches and test isolation are missing
  Issue: the `clearGuestSessionToken` in-memory branch (no argument clears the active key; another QR's token keeps the active in-memory token), both storages blocked (memory only), and `setGuestSessionToken` removing a stale sessionStorage copy are untested; module-level `activeStorageKey` and `activeSessionToken` are never reset between tests (order-coupled); the `if (key !== activeStorageKey) activeSessionToken = null` lines are redundant so no test can pin them.
  Where: tests/guest-session-storage.spec.ts:105; src/features/guest/services/guestApiClient.ts:73-125
  Rule: TEST-UNIT-03 [DEFAULT]; TEST-UNIT-04 [DEFAULT]
  Why: this is the per-table session-leak fix.
  Evidence: `grep -n "clearGuestSessionToken(" tests/guest-session-storage.spec.ts` = 1 call, with an argument ("qr-1", line 113), 0 without; `doesCheckMatchTable` appears 7 times; none of the listed branches is asserted.
  Fix: add the three cases, export a test-only reset or reload the module per test, remove or justify the redundant lines.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F26 [Medium] [tests] submitOrder and fireKot now send a caller-owned Idempotency-Key and no test asserts the header
  Issue: nothing asserts, for guest submit or `fireKot`, that a retry resends the same key or that the header equals the passed key (price-drafts.spec.ts:223 proves the pattern for another module).
  Where: src/features/guest/services/guest.service.ts:228; src/features/shop/services/pos.service.ts:376; src/features/guest/components/CartSheet.tsx:48; src/features/shop/components/pos/KotBuilder.tsx:53
  Rule: TEST-MAINT-02 [DEFAULT]
  Why: the Backend now rejects a guest order or POS KOT without the header (see the Backend report, F2); this is the client half of that contract.
  Evidence: `grep -rln "Idempotency-Key" tests` = 1 file (tests/price-drafts.spec.ts, a different module); the sibling service specs cant-make-service.spec.ts and group-refund-service.spec.ts exist as a pattern; 0 specs name guest.service or pos.service `fireKot`.
  Fix: two service specs with a stubbed `apiClient`: a retry of the same body sends the same header value; the header equals the key passed.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F27 [Medium] [tests] the GuestOrderPage rehydrate and clear wiring has no test and is unverified
  Issue: stale-token clearing, the rehydrate gate on `guestSessionOpen` and the clear-on-mismatch effects are wiring that only the pure `doesCheckMatchTable` feeds; the file has no test (testhealth lists it among 230 untested logic files). The existing tests do not cover the failure in F8.
  Where: src/features/guest/components/GuestOrderPage.tsx:86-170
  Rule: CORE-VERIFY-03 [DEFAULT]
  Why: the flows are written, not run.
  Evidence: testhealth.txt lists GuestOrderPage.tsx (642 lines) among 230 logic files named by no test; `rg GuestOrderPage tests` = 0.
  Fix: report the flows as unverified; add a browser spec with a mocked API (a closed table with a stored token clears the token; a check on another table is not restored; a CLOSED poll while seated shows the thank-you screen, which is the F8 regression test).
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: no | trigger: with the F8 fix, as its regression test

LENS conventions (0 High, 1 Medium, 3 Low)
F28 [Medium] [conventions] the printed receipt heading changed in a refactor and the code claims the two can never drift
  Issue: the print HTML heading now comes from `model.dialogTitle`; the old code used `status === "PAID" ? "Receipt" : "Bill"`, so a VOIDED bill now prints "Voided bill". The `BillViewModel` comment says screen and print "can never drift" but `statusHeading` and `dialogTitle` are two fields and print uses the other one.
  Where: src/features/shop/utils/receiptPrint.ts (the `<div class="heading">` line)
  Rule: CORE-VERIFY-01 [DEFAULT]
  Why: a visible behaviour change inside a refactor, recorded nowhere; the tests lens (F24) also finds no assertion.
  Evidence: `git diff bf54be3d -- src/features/shop/utils/receiptPrint.ts`.
  Fix: decide which heading print should use, correct the comment, add the test.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: yes
F29 [Low] [conventions] comments carry tracker IDs and contrast with a rejected option
  Issue: tests/draft-cart.spec.ts has `[hardening F46]`; guest/utils/cart.ts says "(not imported: the ESLint audience boundary blocks features/guest -> features/shop); ..."
  Where: tests/draft-cart.spec.ts; src/features/guest/utils/cart.ts
  Rule: none (new class); user rule: comments state only the chosen rule
  Why: the global rule is to state only the chosen rule.
  Evidence: `rg "hardening F46" tests` = 1 hit (tests/draft-cart.spec.ts); the guest cart.ts comment names "not imported: the ESLint audience boundary".
  Fix: state the rule only.
F30 [Low] [conventions] a dead export, a dropped doc comment and a dead re-export
  Issue: `businessDayStartMs` in time.ts is used only by a test; the doc comment on `financialYearToDate` (April-March) was deleted; `export { businessToday }` in reportRange.ts has no importer left.
  Where: src/shared/utils/time.ts; src/features/shop/utils/reportRange.ts:4
  Rule: none (new class); dead exports and dropped docs
  Why: dead exports mislead later readers.
  Evidence: `rg "businessDayStartMs" src` shows no production caller; `rg` for the re-export shows none.
  Fix: delete the re-export, restore the one-line doc.
F31 [Low] [conventions] added lines over 120 characters and a mis-indented buildColumns
  Issue: OrderHistoryTable.tsx:73 (135), the `useMemo` line (128), OrdersBoard `OrdersContent` signature (148), KotBuilder `sendWithRequestId` call; entries after the first two of `buildColumns` keep the old indent and the closing `];` is mis-indented.
  Where: src/features/shop/components/OrderHistoryTable.tsx:70-114; src/features/shop/components/OrdersBoard.tsx; src/features/shop/components/pos/KotBuilder.tsx
  Rule: CORE-READ-01 [DEFAULT]
  Why: readability only.
  Evidence: `awk 'length>120'` over the added lines of these files.
  Fix: wrap and re-indent.

LENS ui (0 High, 1 Medium, 2 Low)
F32 [Medium] [ui] the new shared KotLineItem hardcodes `text-[10px]` and `text-[11px]`
  Issue: values moved from KotRoundCard, KdsTicketCard and CounterSalePanel; `text-[11px]` already appears 24 times and `text-[1[01]px]` 45 times; `globals.css` registers no `--text-*` token.
  Where: src/features/shop/components/pos/KotLineItem.tsx:28, 38, 50 (new file)
  Rule: REACT-STYLE-02 [DEFAULT]
  Why: a change to the small-caption size becomes a 24-plus-file edit, and a new shared component spreads the value further.
  Evidence: `grep -c "text-\[11px\]"` over `src/**/*.tsx` = 24 (ui lens, 2026-12-09).
  Fix: register `--text-caption: 11px` in `@theme` and use it in KotLineItem; migrate the other sites later.
  Trade-off: DEFER | effort S (inferred) | delay compounds | needs your decision: no | trigger: before the next shared POS component is added
F33 [Low] [ui] buildBillViewModel runs twice for one bill
  Issue: `ReceiptDialog` builds the model for the title and `ReceiptBody` builds it again.
  Where: src/features/shop/components/pos/ReceiptDialog.tsx:59, 113
  Rule: CORE-REUSE-01 [DEFAULT]
  Why: cheap but redundant.
  Evidence: `rg "buildBillViewModel(" src/features/shop/components/pos/ReceiptDialog.tsx` = 2 calls (:59 and :113).
  Fix: pass `model` down as a prop.
F34 [Low] [ui] summary rows are keyed by label
  Issue: `TotalRow key={row.label}` is not guaranteed unique (two tax lines with the same name and rate collide); payments already use `key={i}`.
  Where: src/features/shop/components/pos/ReceiptDialog.tsx (summary rows)
  Rule: none (new class); React list keys must be unique per row
  Why: tax labels include the rate so this is unlikely.
  Evidence: `rg "key={row.label}" src/features/shop/components/pos/ReceiptDialog.tsx` = 1 hit; payments use `key={i}`.
  Fix: key by index or a composite.

LENS security (0 High, 0 Medium, 0 Low)
No Medium or above. Two Low classes are counted under "Low not triaged" (guest token in localStorage, existing design narrowed by the diff; `doesCheckMatchTable` is a UX guard, authorization stays server-side).

LENS performance (0 High, 0 Medium, 0 Low)
No Medium or above; four Low suggestions counted under "Low not triaged" (rehydrate waits for table info, one extra round trip; request-id store grows only per failing body; `Intl` formatter built per call; per-render `businessToday`).

Coverage table: changed file -> lenses that read it
src/features/guest/components/GuestOrderPage.tsx -> reuse, structure, conventions, correctness, security, tests, performance, ui
src/features/guest/services/guestApiClient.ts, guest.service.ts, components/CartSheet.tsx, CheckStatusView.tsx, utils/cart.ts -> reuse, structure, conventions, correctness, security, tests, performance, ui
src/features/shop/components/pos/ (CheckHistory, KotBuilder, KotLineItem, ReceiptDialog, KdsTicketCard, CounterSalePanel, KotRoundCard, DineInHistory) -> reuse, structure, conventions, correctness, ui, security (OrdersBoard, CheckHistory)
src/features/shop/components/reports/ (DailyReportPage, MonthlyReportPage, DailyToolbar) -> reuse, structure, conventions, correctness, performance, ui
src/features/shop/components/OrderHistoryTable.tsx, OrdersBoard.tsx -> reuse, structure, conventions, correctness, security, performance, ui
src/features/shop/utils/ (billViewModel, receiptPrint, reportRange, reportFormat, kotDraft, auditTime) -> reuse, structure, conventions, correctness, security, tests, performance
src/shared/utils/ (time, draftCart, sendWithRequestId), src/shared/hooks/useBusinessToday.ts -> reuse, structure, conventions, correctness, tests, performance
src/features/shop/services/pos.service.ts, cant-make.form.ts -> reuse, structure, conventions, correctness, tests
src/features/admin/services/ (group-refund.form, refund.utils, service-area.errors), admin ProfileEditDialog -> reuse, conventions, correctness, tests
tests/ (8 specs) -> tests, reuse (census), conventions
Files no lens read: none
Coverage gaps: none (react, nextjs, shared rules loaded)         Could not run: the live Playwright light/dark pass (affected pages: KDS board, counter-sale takeaway tickets, check KOT round cards, POS receipt dialog, guest CheckStatusView at 320 and 375 px); the browser behaviour of F8 was traced by reading, not run; the dead-class check (`@tailwindcss/node` not resolvable) was done by hand. Project checks that did run: `tsc` exit 0 and eslint on the 36 changed src files exit 0 with 0 errors and 1 old warning (`useReactTable`); the tests lens ran the 8 changed specs plus group-refund-service, 69 passed, and two of them under TZ=America/Los_Angeles and Pacific/Auckland.
Exempted (not graded): none
Suggestions (CONSIDER, never graded): fire `getMyCheck` in parallel with table info and compare when both resolve (saves one round trip); hoist the `Intl.DateTimeFormat` in billViewModel and OrderHistoryTable to module scope; secure-store style token storage does not apply to a browser guest token
To reach C: fix one of F1, F2, F3 (structure then has 2 High). To reach C+: fix two of them (1 High). To reach B-: fix all three, F8 and the test gaps (F20 to F27) so tests and correctness are Medium-only.
Noticed but not changed: (1) the Web CLAUDE.md is a stub ("Not yet built") and carries no rules; (2) `fireTakeaway` is dead code (F11); (3) Feedback note: C:/Users/Lenovo/personal/claude/claude-assistant/good-coding-practice/feedback/2026-12-09-Ninjasu_Web-full.md
Decisions for you:
F2 - options: (a) split pos.service.ts into four files behind a re-export; (b) leave it until the file crosses 600 lines; recommended: (a) after F1, with the shop feature's next slice.
F6 - options: (a) regroup the pos components into four sub-folders in one mechanical PR; (b) leave flat and enforce a naming prefix; recommended: (a), as a standalone move PR with no logic changes.
F8 - options: (a) guard the effect with `session === null && hasToken`; (b) move the rehydrate to a one-shot `fetchQuery` on its own key and match on a table id; recommended: (a) now (one line, ships with the batch), (b) with the F1 hook extraction.
F9 - options: (a) make the monthly report follow the business-day rollover like the daily one; (b) leave it manual; recommended: (a).
F18 - options: (a) switch the two raw amounts to `formatInr(x, 0)`, which adds thousands grouping; (b) keep raw amounts and migrate the whole guest feature later; recommended: (a).
F28 - options: (a) print "Voided bill" for voided bills and fix the comment; (b) restore "Receipt" or "Bill" in print and keep the longer title on screen; recommended: (a).
Trade-off summary: DO NOW 1 | SCHEDULE 17 | DEFER 6 | SKIP 0
Low not triaged: 29 (structure 6, correctness 3, reuse 3, tests 4, conventions 7, security 2, performance 4; the Lows itemised as F-blocks are extra), covered by the pre-coding brief while coding
