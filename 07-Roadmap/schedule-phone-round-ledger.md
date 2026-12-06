---
id: ""
title: "Schedule phone round — what is tested, what is not"
summary: "Ledger of every device check for Schedule phases 4, 5 and 6 (customer app + rider app): PASS with date and evidence, BLOCKED with the reason, OPEN with what is needed. Read it before any phone test so nothing is tested twice."
type: how-to
status: living
apps: [customer, rider, backend]
module: "schedule"
anchors: []
verified_against: "scratch stack 2026-12-06; customer app branch fix/schedule-order-money-font, rider app branch fix/auth-keyboard-avoiding"
updated: 2026-12-06
---

# Schedule phone round — ledger

**Rule:** a row is PASS only if it ran on the real phone (Samsung SM-S721B, Android 17, debug dev-client builds) against the scratch stack
(see `.scratch-stack/README.md`, "Phone round over ngrok"). Do not retest a PASS row unless its code changed after the date. Never run a
login test on the real SMS provider: the scratch launcher defaults to the dev OTP (code 1234) for customers and riders.

## Rider app (`com.ninjasu.rider`)

| # | Check | Status | Date | How / evidence |
|---|---|---|---|---|
| R1 | OTP login: 4 boxes, auto-submit on the 4th digit, no native crash on the login → rider home swap | **PASS** | 2026-12-06 | Two fresh logins on dev OTP 1234, logcat clean (no `addViewAt`). Fix: `CodeInput.tsx` locks with an overlay `View`, never toggles props on a focused input. Bisect notes in memory `rn-fabric-prop-toggle-crash`. |
| R2 | Failed drop: card shows "Couldn't deliver", customer's delivery code is cleared | **PASS** | 2026-12-06 | Group 665076: both deliveries FAILED `CUSTOMER_UNREACHABLE`, `orders.delivery_otp` null in the scratch DB. |
| R3 | Customer name stays on the batch card after a drop resolves | **PASS** | 2026-12-06 | Fix in `app/(rider)/batch/[id].tsx` (`customerNames` ref); seen on the phone. |
| R4 | A drop completes with the right code (success path) | **PASS** | 2026-12-06 | Group 684140 (batch 1, rider Sami): "Picked up" opened the hand-over; a WRONG code (000000) was refused with "Incorrect code — 4 attempt(s) left"; the right 6-digit code then completed it. DB after: order DELIVERED, delivery DELIVERED with `delivered_at`, `orders.delivery_otp` null. The card shows "Delivered" and keeps the customer name; reopening the finished batch shows "This batch is finished". |
| R5 | Slot time and drop point name + notes show on the batch screen | **PASS** | 2026-12-06 | Header "Batch 1 · 05:27 slot"; card shows the customer name, address, and "Drop point: BTM 6th Main gate — Hand over at the gate. Call on arrival. Security desk takes it if no answer." (drop point created via ops API on the scratch area, group paid near it). |
| R6 | A batch push opens the batch screen | **BLOCKED** | | Scratch backend uses `LoggingPushSender` (stub) and the rider app shows "Notifications aren't set up". Needs a real FCM build. |
| R7 | The on-screen keyboard must not cover the delivery-code field or "Confirm handover" | **FIXED, device-checked on a stand-in** | 2026-12-06 | Bug seen on the real batch screen: the number pad covered the Confirm button (Samivan flagged it). Fix in `app/(rider)/batch/[id].tsx`: `KeyboardAvoidingView behavior="padding"` (same as the auth screens) plus scrolling the open hand-over card to the top of the free area when the visible height changes. Checked on the phone with a throwaway screen that mirrors the layout: "Confirm handover" ended at y≈953–1012 px with the keyboard top at ≈1332 px in 4 fresh mounts; one earlier first attempt did not scroll and was not reproduced. NOT checked on the real screen: the batch had completed, and the append-only `schedule_batch_events` table (correctly) refused a delete to reopen the card. Re-check on the next real batch. |

Observed, not fixed: on the rider login screen, with the error row showing, the Get OTP button sits half under the keyboard.
Proposed, not made: the failed-drop reason buttons submit immediately and the note field is below them (make it pick, then confirm);
"1 order(s)" / "1 customer(s)" wording.

## Customer app (`com.ninjasu.app`)

| # | Check | Status | Date | How / evidence |
|---|---|---|---|---|
| C1 | After a failed drop the order screen shows no delivery code | **PASS** | 2026-12-06 | Order 665076, code null in DB, none on screen. The positive case (code visible while out for delivery) was not re-seen this round. |
| C2 | "Restaurant total" label and one ₹ glyph (`<Money>`) on the order screen and orders list | **PASS** | 2026-12-06 | Orders 665076 and 191200. |
| C3 | 4.1 Schedule tab: slot chips with "min left", "How it works", dish list | **PASS** | 2026-12-06 | Home → Schedule on the scratch area. |
| C4 | 4.2 Slot menu | **PASS** | 2026-12-06 | Same screen as C3. |
| C5 | 4.4 Cancel: card hidden after the window, shown inside it, confirm dialog, status Cancelled, refund card ₹171 = 157.50 + 13.50, `POST /cancel` 200 | **PASS** | 2026-12-06 | Order 191200. The deadline came from the DB column: it was moved forward in scratch SQL to show the card, then restored; no real clock run. |
| C6 | 4.3 Checkout through native Razorpay (test mode) | **PASS, with a limit** | 2026-12-06 | Group 684140: payment `pay_U8X2AVfjopYLO9` captured ₹244, `POST /payments/verify` 200, order shows "Paid ₹244 · Your order is booked." The test-mode UPI chooser returned success on Back, so the hand-off to a real UPI app was NOT exercised: that needs a live-key build and real money. The Razorpay window sets FLAG_SECURE (screencap shows a stale frame): read it with `adb shell uiautomator dump`. |
| C8 | One ₹ glyph and weight on every amount (orders list, group detail, cart, home cards, restaurant page, search, wishlist, add-on sheet) | **PASS, with a limit** | 2026-12-06 | Root fix in `AppText` (₹ inside a DM Sans text is drawn in the matching Inter weight) plus `<Money>` for orders. Phone: Home cards, Orders list (4 cards), Schedule order detail, Eat Now cart (line, bill, grand total, "-₹0.09" round-off, bottom bar) seen uniform. `tsc` clean, 335 related Jest tests pass. NOT seen on the phone: the Eat Now order summary (`OrderSummaryCard`, no Eat Now order in the scratch DB; Jest only), restaurant page, search, wishlist, add-on sheet. Skipped sites: inline amounts in sentences keep their font and rely on the `AppText` swap; admin and POS screens untouched. |
| C7 | After a failed drop, what the customer sees | **FINDING** | 2026-12-06 | The order stays `OUT_FOR_DELIVERY` (only the delivery goes FAILED), so the screen says "On the way" for both restaurants. Decision needed on the customer-facing status. Not built, not DA'd. |
| C9 | Immersive dish player (Schedule): opens on the tapped dish, "n / 14" counter, name, price, ADD label, back arrow | **PASS** | 2026-12-06 | Branch `test/schedule-immersive-device`, scratch area (14 dishes, all "Customizable"). Counter (not dots) shows above 12 dishes. A normal swipe moves one dish; a fast 350 ms fling skipped 5 dishes (shared pager, unchanged, noted). |
| C10 | Immersive player: add flow | **PASS, with a limit** | 2026-12-06 | ADD on Chicken 65 (one Size option) adds directly with no sheet, which is right (`needsSheet` is false): stepper shows 1 and the cart bag shows a badge. Stepper 1→2→3→2 and the badge follows. 5 rapid + taps (80 ms apart) registered 3 (2→5): UI and badge agree; server quantity NOT checked. NOT tested: player closes first then customize sheet (needs Hyderbad biryani or New item test, which need a sheet), min-order text, + dimmed at max, non-orderable dishes, forced refusal "start over?", forced error alert, logged-out heart/ADD, cart icon → /schedule-cart, Android back. |
| C11 | Immersive player: dish with no photo | **PASS** | 2026-12-06 | New `DishPhotoFallback` (veg green / non-veg wine gradient + fork-and-knife mark) in the player and a pink tile in the Schedule row. Non-veg player page and the row tile seen on the phone; the veg variant is covered by Jest only. `tsc`, eslint clean, 42 related suites / 475 tests pass (new `DishPhotoFallback.test.tsx`, row photo-slot tests). Not committed. |
| C12 | Eat Now Highlights regression; `EXPO_PUBLIC_HIGHLIGHTS_VARIANT=classic` | **NOT TESTED** | | Round wrapped early. Needs the Eat Now Top Pick player (swipe, ADD/stepper, cart icon → /cart, customizable closes player then sheet, Bestseller badge rule) and a Metro restart with the classic variant. |
| — | Pale vertical bar on the right edge (y≈1550–1900) | **NOT APP** | 2026-12-06 | Samsung Edge panel handle (`CocktailBarService` window from the launcher). Shows on every screen incl. the dev menu; no thin bright lines in the player interior (pixel scan). Hide it in Settings → Display → Edge panels. |

## Not for the phone

Late cancel is OFF on the server (nothing to test). Merge to `main` waits for Phase 7 E2E.
