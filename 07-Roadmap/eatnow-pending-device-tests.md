---
id: ""
title: "Eat Now manual capture: pending device tests"
summary: "The two Eat Now manual-capture checks that need the mobile app on a phone; kept here until the flag is about to go on."
type: how-to
status: active
apps: [customer, backend]
module: "eatnow-manual-capture"
anchors:
  - { repo: frontend, path: "src/features/orders/components/OrderTrackingScreen.tsx" }
  - { repo: backend, path: "src/main/java/com/example/ninja/service/payment/eatnow/EatNowConfirmation.java" }
verified_against: "backend feature/schedule 2194e50, app PR #40 (E3) merged; nothing below has been run"
updated: 2026-12-01
---

# Eat Now manual capture: pending device tests

Owner: **S** = Samivan (phone, real money), **C** = Claude. Plan: [eatnow-manual-capture-plan.md](eatnow-manual-capture-plan.md) (test plan "B2" and test T9 of "E2c tests still TODO"). Every other Eat Now blocker (T1-T8, T10, T11) needs no phone and is tracked in that plan.

**Gate:** both items must pass before the flag `app.payments.eatnow-manual-capture` is turned on in production. Do not run either on `main` data; use the scratch stack or a test-mode Razorpay account.

## Needs a phone

| # | Test | Owner | Setup | Pass when |
|---|---|---|---|---|
| D1 | **B2 real-money UPI run.** (a) UPI authorise, then capture; (b) cancel race lapses at the authorisation expiry; (c) backend killed between accept and capture, the sweep finishes the capture | S | Backend with the flag on and Razorpay keys the person has confirmed are test or live; app build with E3 (the "Confirming payment" state); one Eat Now order per case | (a) order ends PAID, money captured once; (b) nothing is captured and Razorpay releases the hold at expiry, cart reopened; (c) order is not stuck in CAPTURE_PENDING after the sweep. The app offers no Cancel or Pay while the order is CAPTURE_PENDING |
| D2 | **T9 My Orders wording.** With an extra captured payment refunded, the My Orders line reads as a normal "refund initiated"; decide whether that wording is acceptable (product call) | S | An Eat Now order with a second captured payment and an approved refund (T2 produces one) | The line is clear to a customer, or a different wording is chosen and filed |

## Notes

- Razorpay mode: confirm test or live **before** the first payment; live keys charge real money.
- D1 needs an EAS or dev-client build only if the installed build predates E3; ask before any `eas build` (it spends credits).
- Status: both PENDING. Move a row to the plan's test table with its result when done.
