JUDGE quick - Ninjasu_Web, hardening batch (9 commits ahead of origin/feature/hardening) - 2026-12-08
EVIDENCE: base bf54be3d71854b83bd4cad3f1c1b7ae63a8df3d3 head af452d8cddb023c1d72e0333352763e69146ebee | scope branch | rulebook 2026-11-17 | selftest pass | lenses run: reuse, structure, conventions | forced: none | models: all claude | author: this session? yes (Claude wrote the batch; run /gcp judge full, and deep before any merge to main)
Scope hint: CHANGED 33 source files in 10 modules (shop/components/pos 7, guest 6, tests 6, shop/utils 4, shared/utils 3, shop/components 2, shop/components/reports 2, admin/services 1, shop/services 1, shared/hooks 1); CROSS-MODULE line printed (guest, shop and shared). Cross-feature check passed: `grep -rn "@/features" src/shared` = 0 and guest imports nothing from shop or admin.
GRADE: C provisional (quick)        lowest lens: reuse C
Lens grades: reuse C | structure C+ | conventions B     Skipped: correctness, security, tests, performance, ui (not part of quick)     Not run: those five lenses; this grade is not the pre-push grade
Grade arithmetic (rubric roll-up): reuse = 2 High + 3 Medium = C. structure = 1 High + 5 Medium = C+. conventions = 1 Medium + 10 Low (counts as 1 Medium) = 2 Medium = B.

LENS reuse (2 High, 3 Medium, 0 Low)
F1 [High] [reuse] A third copy of the ticket line was left behind after KotLineItem was extracted
  Issue: KotLineItem replaced the ticket line in KdsTicketCard and KotRoundCard, but CounterSalePanel still holds the same markup (thumbnail with a pan placeholder, quantity and name, add-on list).
  Where: src/features/shop/components/pos/CounterSalePanel.tsx:258-281 against the "kitchen" branch of src/features/shop/components/pos/KotLineItem.tsx. CounterSalePanel is not in the diff.
  Rule: CORE-REUSE-02 Never add copy N+1 / duplicated logic in 2 or more places (20 or more shared lines) [DEFAULT, reuse]
  Why: the refactor's goal was one owner for the ticket line; after the batch there are two.
  Path: staff change how KotLineItem shows add-ons (for example to add a note); the KDS board and the check card change, the counter-sale "ready to collect" cards keep the old text, so the same order type shows two different tickets.
  Evidence: lens took the old KdsTicketCard block from base and CounterSalePanel :258-281, indentation stripped; both 24 lines, `diff` printed nothing, md5 9145cc305ddab1bbf4ff892b83b878a6 for both (lens result). I read CounterSalePanel :255-285 and the KotLineItem kitchen branch: same classes, same 24 lines of structure.
  Fix: replace CounterSalePanel :258-281 with `<KotLineItem key={i} line={line} variant="kitchen" />` (about -22 lines).
  Trade-off: DO NOW | effort S (inferred) | delay compounds | needs your decision: no
F2 [High] [reuse] Policy values are defined a second time outside their new owner
  Issue: the batch made shared/utils/time.ts the owner of the zone and the default business-day hour, but literals remain: the profile dialog's default "5", the zone literal in reportFormat, and three day or hour constants.
  Where: src/features/admin/components/shop-detail/ProfileEditDialog.tsx:71 (`String(...) : "5"`) against DEFAULT_BUSINESS_DAY_START_HOUR = 5 at src/shared/utils/time.ts:4, and its 0..23 range at :44 against resolveBusinessDayStartHour (time.ts:52); `timeZone: "Asia/Kolkata"` at src/features/shop/utils/reportFormat.ts:44 against INDIA_TIME_ZONE (time.ts:1); `DAY_MS = 86_400_000` at auditTime.ts:12 and reportRange.ts:19, `24 * HOUR_MS` at refund.utils.ts:11, HOUR_MS private at refund.utils.ts:10 and time.ts:6.
  Rule: CORE-REUSE-05 One owner per policy value (a second definition is a defect even while equal) [DEFAULT, reuse]
  Why: the lens rated this Medium; the rubric anchor makes any duplicated policy value High, and the business-day start hour has a traceable path (below), so I raised it.
  Path: a shop with no stored businessDayStartHour opens the profile dialog, which prefills "5"; if the default in time.ts changes to 4, every screen uses 4 while the form still pre-fills 5 and saves 5 on the next edit.
  Evidence: I read ProfileEditDialog.tsx:44 and :71 and time.ts:1-6, :52-55; `grep -rn "Asia/Kolkata" src` gives 3 hits (reportFormat.ts:44, service-area.utils.ts:20, time.ts:1) and `grep -rnE "(const|let) (DAY_MS|MINUTE_MS|HOUR_MS|ONE_DAY|IST_OFFSET_MS)\b" src` gives 7 definitions in 4 files (lens result). Justified, not counted: DEFAULT_ZONE in service-area.utils.ts:20 (the zone a new service area starts in) and IST_OFFSET_MS in auditTime.ts (audit days are IST midnights, not business days).
  Fix: export DAY_MS and HOUR_MS from time.ts; use INDIA_TIME_ZONE in formatStamp; use DEFAULT_BUSINESS_DAY_START_HOUR and resolveBusinessDayStartHour in the dialog.
  Trade-off: DO NOW | effort M (inferred) | delay compounds | needs your decision: no
F3 [Medium] [reuse] useBusinessToday rebuilds two helpers that already exist
  Issue: calendarKey and parseCalendarKey copy toIsoDate and fromIsoDate; the pages then round-trip a Date the hook just parsed.
  Where: src/shared/hooks/useBusinessToday.ts:11 and :15 against src/features/shop/utils/reportRange.ts:26 and :31; DailyReportPage and MonthlyReportPage call toIsoDate(today).
  Rule: CORE-REUSE-01 Search by mechanism before writing anything new [DEFAULT, reuse]; CORE-DS-07 Time logic lives in one shared helper [DEFAULT]
  Why: the hook sits in shared and cannot import the feature file, so a copy was made; a change to one pair does not reach the other.
  Evidence: lens read both bodies (same formatting and parsing); `grep -rnE "calendarKey|parseCalendarKey|toIsoDate\b" src -l` lists 6 files (lens result).
  Fix: move toIsoDate and fromIsoDate to src/shared/utils/time.ts, make reportRange import them, delete the two copies (about -10 lines).
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F4 [Medium] [reuse] Two dead copies of the older request-id resolver, with the semantics the batch calls wrong
  Issue: requestIdFor(last, body, newId) keeps one "last body" and issues a new id when the body changes; sendWithRequestId (commit 5322193) now keeps an id per body for exactly that reason.
  Where: src/features/admin/services/group-refund.form.ts:152 and src/features/shop/services/cant-make.form.ts:104; callers are only tests/cant-make-form.spec.ts.
  Rule: CORE-REUSE-02 Never add copy N+1 [DEFAULT, reuse]; CORE-STRUCT-07 Delete dead code in the same change [DEFAULT]
  Why: the hooks already use sendWithRequestId, so both helpers are unused in production; a future caller would pick the weaker idiom.
  Evidence: lens: `grep -rn "requestIdFor" src tests` gives 2 definitions and 6 hits in tests/cant-make-form.spec.ts, none in a src call site; not re-run by me.
  Fix: delete both and their test cases.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F5 [Medium] [reuse] The guest bill formats money by hand while the staff bill has one formatter
  Issue: four `₹{x.toFixed(2)}` calls in the guest bill view, without Indian digit grouping.
  Where: src/features/guest/components/CheckStatusView.tsx:179, :184, :190, :197.
  Rule: CORE-REUSE-01 Search by mechanism before writing anything new [DEFAULT, reuse]
  Why: the batch's aim is bill amounts that cannot drift; the staff receipt shows ₹12,500.50 while the guest sees ₹12500.50. The fix changes what the guest sees.
  Evidence: lens: `grep -rln "formatInr\|formatPaise" src | wc -l` = 29 and `grep -rn 'from "@/shared/utils/money"' src/features/guest | wc -l` = 0; not re-run by me.
  Fix: `formatInr(x, 2)` at the four sites.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: yes

LENS structure (1 High, 5 Medium, 0 Low)
F6 [High] [structure] GuestOrderPage grew past the file and function limits and now has four places that end the guest session
  Issue: the file went from 604 to 642 lines (limit 400) and the component from 386 to 423 lines (limit 100); the batch added two effects and a render-time branch for stale-token handling.
  Where: src/features/guest/components/GuestOrderPage.tsx:58-480; clearGuestSessionToken(qrToken) at :113, :155, :165 and :219; the three-statement cleanup (clear token, removeQueries guestKeys.check, setHasToken(false)) repeats at :113-115 and :155-157.
  Rule: CORE-STRUCT-01 File size [DEFAULT, structure]; CORE-STRUCT-02 Short functions [DEFAULT]; CORE-STRUCT-03 One job per file [DEFAULT]
  Why: token lifecycle, rehydrate, polling and rendering share one function, so each stale-session fix has to find every clearing site.
  Path: a guest scans the table QR, the page loads and the rehydrate query runs, then the table-info and check-match checks decide whether to clear the token; a later fix applied at 3 of the 4 sites leaves a previous party's session restorable at the fourth.
  Evidence: I ran `git show bf54be3d:src/features/guest/components/GuestOrderPage.tsx | wc -l` = 604 and `wc -l` on HEAD = 642, and `grep -n "clearGuestSessionToken(qrToken)"` = 4 lines; smells.txt gives 423 for the component (lens).
  Fix: extract useGuestSession(qrToken) into features/guest/hooks/ (token, rehydrate, stale-clear, one clearStaleSession helper) and move the order and menu panes into child components.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F7 [Medium] [structure] pos.service.ts is over the fail limit and grew
  Issue: 548 -> 553 lines (+5). Held at Medium: growth of 5 lines with no failure path (rubric rule 6); the anchor alone would say High.
  Where: src/features/shop/services/pos.service.ts.
  Rule: CORE-STRUCT-01 File size [DEFAULT, structure]
  Why: every POS call (checks, kots, bills, takeaway) lands in one service file.
  Evidence: lens `wc -l` base and HEAD; not re-run by me.
  Fix: split by sub-feature into pos/ services.
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: yes | trigger: when a POS service function is next added
F8 [Medium] [structure] Functions already over 100 lines were grown again
  Issue: CheckStatusView 160 -> 166, HistoryContent (OrderHistoryTable.tsx:126) 120 -> 122, DailyReport (DailyReportPage.tsx:53) 155 with the file +7, MonthlyReport 120 (file +2), CartSheet 103 (file +6).
  Where: those five components.
  Rule: CORE-STRUCT-02 Short functions [DEFAULT, structure]
  Why: each added a few lines to an already oversized function.
  Evidence: lens measured base and HEAD with awk for the first two; the others from smells.txt and `git diff --stat`; not re-run by me.
  Fix: move the business-day range logic into a useDailyRange hook beside DailyReportPage; extract the table columns and filter row from HistoryContent.
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: no | trigger: when these pages are next changed
F9 [Medium] [structure] Dead exports and shims left by the refactor
  Issue: `export { HOUR_MS }` in time.ts:152 (the const at :6 is unused inside time.ts); `export { businessToday }` in reportRange.ts:2-4 has no caller in src (only tests/business-day.spec.ts:13 pins it); kotDraft.ts:19 and guest/utils/cart.ts:22 re-export draftKey and unitPriceOf while KotBuilderPanel.tsx:41 and MenuBrowser.tsx:10 still import through the old paths, so the new owner shared/utils/draftCart.ts has no direct callers except tests/draft-cart.spec.ts.
  Where: as listed.
  Rule: CORE-STRUCT-07 Delete dead code in the same change [DEFAULT, structure]
  Why: two import paths per helper means a reader cannot tell which is the owner.
  Evidence: lens: `grep -rn HOUR_MS src tests` outside time.ts and refund.utils returns nothing; `grep -rn businessToday src` shows only time.ts and its consumers; not re-run by me.
  Fix: delete the HOUR_MS export and the reportRange re-export (update the test); point KotBuilderPanel and MenuBrowser at `@/shared/utils/draftCart` and delete the two re-exports.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: no
F10 [Medium] [structure] Folder shape: pos/ holds 36 files and the batch added the 36th
  Issue: shop/components/pos has 36 files, shop/utils 18, shop/components 28 (split signal at about 12).
  Where: src/features/shop/components/pos (KotLineItem.tsx added), src/features/shop/utils (billViewModel.ts added).
  Rule: CORE-STRUCT-10 A folder past about 12 files is a split signal [DEFAULT, structure]
  Why: the check, KDS, counter-sale and bill code share one folder.
  Evidence: lens: `ls src/features/shop/components/pos | wc -l` = 36, `ls src/features/shop/utils | wc -l` = 18; not re-run by me.
  Fix: pos/ into check/, kds/, counter-sale/ and bill/ sub-folders.
  Trade-off: DEFER | effort L (inferred) | delay compounds | needs your decision: yes | trigger: when the next file is added to pos/
F11 [Medium] [structure] No size or complexity lint
  Issue: eslint.config.mjs enforces the audience boundary between features but no max-lines, max-lines-per-function or complexity rule.
  Where: eslint.config.mjs.
  Rule: CORE-STRUCT-04 Mechanical enforcement [DEFAULT, structure]
  Why: 7 functions over 100 lines (smells.txt) and 2 files over 400 got through.
  Evidence: lens: `grep -n "max-lines\|complexity" eslint.config.mjs` returns nothing.
  Fix: add max-lines, max-lines-per-function and complexity as warnings.
  Trade-off: DEFER | effort S (inferred) | delay compounds | needs your decision: no | trigger: with the next eslint config change

LENS conventions (0 High, 1 Medium, 0 Low)
F12 [Medium] [conventions] Dense lines and broken indentation in a file the batch grew
  Issue: OrderHistoryTable.tsx has 3 added lines over 120 characters (:128, :135, :139 at 128, 135 and 139 characters) and buildColumns (about :78-115) has its first two array entries indented 4 and the rest 2 because the function wrapper was added without re-indenting.
  Where: src/features/shop/components/OrderHistoryTable.tsx.
  Rule: CORE-STRUCT-09 / readability roll-up (P3 classes, 3 or more in one area) [DEFAULT]
  Why: the wrong indentation hides which entries belong to the array.
  Evidence: lens: `git diff -U0 | awk 'length>121'` over the 33 files printed 13 lines, 3 of them here; not re-run by me.
  Fix: run the formatter on the file.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

Coverage table: changed file -> lenses that read it
  shop/components/pos (KotLineItem, KdsTicketCard, KotRoundCard, KotBuilder, ReceiptDialog, CheckHistory, DineInHistory, CounterSalePanel, CounterSaleBuilder) -> reuse, structure, conventions
  guest (GuestOrderPage, CheckStatusView, CartSheet, guestApiClient, guest.service, guest/utils/cart) -> reuse, structure, conventions
  shared (time.ts, useBusinessToday, useNow, draftCart, sendWithRequestId, money) -> reuse, structure
  shop/utils (billViewModel, receiptPrint, reportRange, auditTime, kotDraft, reportFormat) and reports (DailyReportPage, MonthlyReportPage) -> reuse, structure, conventions
  admin (service-area.errors, service-area.utils, group-refund.form, refund.utils, ProfileEditDialog) -> reuse
  tests (business-day, guest-session-storage, pos-bill-formatting, send-with-request-id, draft-cart, cant-make-form) -> reuse (in part)
Files no lens read: none whole-file unread; 33 changed files were covered by diff at least; the tests lens did not run, so test quality is not graded here.
Coverage gaps: none     Could not run: Web `tsc --noEmit` EXIT=0 at head today (re-run for this judge); eslint (0 errors) and the 644 pure specs ran earlier today and the specs were re-run green after the six fixes, not after this report; no rendered-UI check (the Web runner cannot render components, so F6 and DailyReportPage wiring are checked by tsc and eslint only).
Exempted (not graded): none; no `gcp-ignore` lines. Justified, not counted: the 7 explained catches in guestApiClient.ts (:48, :60, :65, :86, :92, :106, :113); the eslint-disable for no-img-element in KotLineItem.tsx:17 (user-supplied image URL); DEFAULT_ZONE in service-area.utils.ts:20; `dayLabel` exists twice with different semantics (business day against IST midnight); CounterSaleBuilder keeps its own request-key attempt on purpose (discarded when the builder closes); useBusinessToday has its own interval so pages re-render only at rollover.
Suggestions (CONSIDER, never graded): date-fns ^4.4.0 is declared and installed but unused in src; the hand-written date helpers could use it. `fireTakeaway` (pos.service.ts:473) still mints a fresh Idempotency-Key per call but has 0 callers, so it is not live; delete it or key it before it gains one.
To reach B+: fix F1 and F2 (both DO NOW, effort S to M), then reuse is B (3 Medium) and structure remains C+ until F6 is fixed.
Noticed but not changed: print heading uses dialogTitle while the on-screen body uses statusHeading (a voided bill prints as "Bill" on screen; unreachable today because print is hidden for VOIDED bills at ReceiptDialog.tsx:92). doesCheckMatchTable (a domain predicate) sits in the transport file guestApiClient.ts:130.
Decisions for you: three findings are marked "needs your decision: yes".
  F5 - options: (a) switch the four guest bill amounts to formatInr now, (b) defer; recommended: (a) as a small change before the PR, since the guest then sees the same grouped amount as the staff bill.
  F7 - options: (a) split pos.service.ts now, (b) defer until a POS service function is next added; recommended: (b).
  F10 - options: (a) create check/, kds/, counter-sale/ and bill/ sub-folders now, (b) defer until the next file is added; recommended: (b), a folder move re-touches every import.
Trade-off summary: DO NOW 2 | SCHEDULE 5 | DEFER 5 | SKIP 0
Low not triaged: 15 (reuse 2, structure 3, conventions 10); the 10 conventions Lows count as 1 Medium in the grade.
