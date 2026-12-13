---
id: ""
title: "Pre-launch hardening: pending device tests"
summary: "Every check from the 2026-12-10/11 hardening run that needs the customer or rider app on a phone; nothing below has been run."
type: how-to
status: active
apps: [customer, rider, backend]
module: "prelaunch-hardening"
anchors:
  - { repo: frontend, path: "src/features/app-update/components/ForceUpdateGate.tsx" }
  - { repo: rider, path: "src/features/app-update/components/ForceUpdateGate.tsx" }
  - { repo: backend, path: "src/main/java/com/example/ninja/controller/AppConfigController.java" }
verified_against: "App feature/hardening 783bd5c, Rider hardening/p4-2-generated-types-rider db31e4d, Backend hardening/overnight-2026-12-10 0562c30; nothing below has been run"
updated: 2026-12-11
---

# Pre-launch hardening: pending device tests

Owner: **S** = Samivan (phone). Run log: [overnight-run-2026-12-10.md](prelaunch-hardening/overnight-run-2026-12-10.md). Everything else in the run was checked without a phone (Backend 3944 tests, App 1067 jest, Rider 53 jest, tsc, lint).

**Setup:** a backend built from `hardening/overnight-2026-12-10` (staging or the local scratch stack, never production), and debug or preview builds of App (`feature/hardening`) and Rider (`hardening/p4-2-generated-types-rider`) pointed at it. Both app.json files say version `1.0.0`. The minimum is set by backend env and needs a backend restart: `APP_MIN_VERSION_CUSTOMER_ANDROID`, `APP_MIN_VERSION_RIDER_ANDROID` (and `_IOS`).

**Gate:** items 1 to 7 pass before the first production release that sets a minimum version. Until a minimum is set, the dialog never shows, so shipping the code is safe.

## Needs a phone

| # | Test | App | Owner | Setup | Pass when |
|---|---|---|---|---|---|
| 1 | Blocked at launch | Customer, Android | S | `APP_MIN_VERSION_CUSTOMER_ANDROID=1.0.1`, restart backend, cold-start the app | "Update required" dialog appears shortly after the first screen; the screen behind cannot be used |
| 2 | Cannot be dismissed | Customer, Android | S | same as 1 | Android back button, tapping outside the dialog and swiping do nothing; there is no close button |
| 3 | Update button | Customer, Android | S | same as 1, tap Update | Play Store opens on `com.ninjasu.app` (the listing may not exist yet: a "not found" Play page still passes; nothing at all happening fails) |
| 4 | Not blocked | Customer, Android | S | unset the variable (or set `1.0.0`), restart backend, cold-start | no dialog; app works normally |
| 5 | Re-check on return | Customer, Android | S | app open with no minimum; set `1.0.1`, restart backend; send the app to the background and bring it back | the dialog appears without restarting the app |
| 6 | Fails open | Customer, Android | S | minimum unset; airplane mode; cold-start | no dialog and no error screen; the app behaves as it does offline today |
| 7 | Guest | Customer, Android | S | logged out, `1.0.1` set | dialog appears for a guest too; the guest is not signed out or sent to login |
| 8 | Rider: items 1 to 6 | Rider, Android | S | `APP_MIN_VERSION_RIDER_ANDROID=1.0.1` | same results; Update opens Play Store on `com.ninjasu.rider` |
| 9 | Rider on duty | Rider, Android | S | rider online with an active delivery, then set `1.0.1` and bring the app to the foreground | dialog blocks the app. Decide whether that is acceptable mid-delivery (today it blocks immediately; a grace rule would be a change) |
| 10 | iOS text-only dialog | Customer or Rider, iOS (only if an iOS build exists) | S | `APP_MIN_VERSION_CUSTOMER_IOS=1.0.1` | dialog says to update from the App Store, has no button, cannot be dismissed. Add `expo.extra.iosAppStoreId` once the App Store id exists, then retest for the button |
| 11 | Dialog over another dialog | Customer, iOS (only if an iOS build exists) | M | guest with the login prompt open (tap Add on a dish); set `APP_MIN_VERSION_CUSTOMER_IOS=1.0.1`; background and foreground the app; then close the login prompt | the update dialog shows once the login prompt closes. If it never shows, iOS refused a second modal (Codex review 2026-12-10): the gate then needs a shared modal host |
| 12 | Minimum lowered while offline | Customer, Android | S | blocked by `1.0.1`; set the minimum back to `1.0.0`; turn on airplane mode; foreground the app | the dialog stays (a failed check keeps the last answer, by design); turn airplane mode off and foreground again: the dialog goes away |

## Added 2026-12-14: auth, notification, zone and wording changes (Backend #170, #171; App #78, #79; Rider #18; Web #74)

Run against a backend built from `feature/hardening` (staging or the local scratch stack, never production). The dev OTP provider answers `1234` for every account.

| # | Test | App | Owner | Setup | Pass when |
|---|---|---|---|---|---|
| 13 | New customer signup | Customer, Android | S | a phone number nobody has used; name and phone only | after the code the app lands logged in; before the code is verified the backend has no user row for that number (kill the app between signup and verify, then check) |
| 14 | Signup for a registered number | Customer, Android | S | sign up with a number that already has an account | a clear "already exists, sign in" message; no code is sent |
| 15 | Signup with an e-mail | Customer, Android | S | sign up with a number and an e-mail, finish; then sign out and sign in by e-mail | the e-mail login works after the phone was proved |
| 16 | Resend during signup | Customer, Android | S | start signup, tap Resend code, enter the new code | signup completes with the second code |
| 17 | Legacy account, e-mail first | Customer, Android | S | an old account whose phone was never verified by code | e-mail sign-in says to sign in with the phone first; after one phone sign-in, e-mail works only if the e-mail was proved |
| 18 | Rider signup, new number | Rider, Android | S | a new number | code, then the rider is enrolled and lands in the rider home |
| 19 | Rider signup, existing number | Rider, Android | S | a number that already has a customer account | goes straight to the login code; verification adds the RIDER role |
| 20 | Notification has Accept only | Shop app, Android | S | place an order for a shop whose staff phone is signed in; let the banner appear | the banner shows Accept only; Accept accepts; tapping the banner opens the order screen where Decline asks for a reason and a confirmation |
| 21 | Staff without permission | Shop app, Android | S | a staff member who may not accept orders taps Accept on the banner | they stay signed in and see a permission message |
| 22 | Closed-shop message | Customer, Android | S | an Eat Now checkout against a shop outside its hours | message reads "... is closed right now. It opens at 09:00 IST" (the shop's own zone) |
| 23 | Maps link without https | Web, shop form | S | paste `maps.app.goo.gl/<code>` and `www.google.com/maps/@12.9,77.5,17z` into the map link box | both place the pin; a link to another site is refused |
| 24 | Bill and report time zone | Web | S | open a receipt and the daily bills table for a shop in a non-Indian zone (set at creation) | times show that shop's clock and zone name |

## SQL to run later (Samivan runs it; nothing here has been run)

At the wave 10 deploy, in this order, from `Ninjasu_Backend/db_manual/`: the three PRE-1 to PRE-3 read-only counts first, then `hardening_phones_migration.sql` (steps 2, 3, then 4a to 4c), then `hardening_time_zones_migration.sql`, and `hardening_stock_mode_and_guest_index.sql`. The signup change needs no SQL. Plan: [phones-and-time-zones-plan.md](prelaunch-hardening/phones-and-time-zones-plan.md).

## No phone needed (recorded so nobody repeats them)

- Generated types (App pilot `GET /api/orders/{id}`, Rider pilot `GET /api/rider/deliveries`) are type-only: no runtime change, covered by tsc.
- `GET /api/shops/my-shops` now needs a login: neither app calls it today (only the generated types mention it).
- MCP tokens: no app UI yet; tested on the backend and in `Ninjasu_MCP`.

## Other device tests already pending (not from this run)

- Eat Now manual capture: [eatnow-pending-device-tests.md](eatnow-pending-device-tests.md)
- Mobile POS permissions: [pos-mobile-permissions-device-test.md](pos-mobile-permissions-device-test.md)
