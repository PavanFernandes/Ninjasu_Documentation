# Batch review: Backend, Web and the later App commits (2026-12-08)

Reviewer: Codex, read-only, four briefs (Backend idempotency and locks; Backend money and refactors; Web; App commits after the first review). Claude re-checked the code. **CONFIRMED** = Claude read the code and the mechanism is there. **REPORTED** = Codex's claim, not re-checked. **KNOWN** = already on the pending or accepted list. **FIXED-LATER** = fixed by a later commit on the same branch (not a defect at the branch head).

Mechanical checks before the review: Backend full suite 3765 tests, 1 error (fixed in 6431822); Web tsc clean, eslint 0 errors, 644 of 645 pure specs (the 1 failure pre-existed, fixed in 7143f85); Rider jest 14 of 14; App jest green.

## A. Confirmed, small, fixed in the batch (2026-12-08, each with a test that fails without the fix)

Fixed by: #1 `20037be`, #2 `91ad681`, #3 `5322193`, #4 `ce98380`, #5 `104d6b4`, #6 `af452d8`. The #6 test covers the pure `followBusinessDay` rule; the page wiring is checked by tsc and eslint only (the Web runner cannot render components).

| # | Commit | Where | Problem | Fix |
|---|---|---|---|---|
| 1 | 0b837ea (F11) | `DeliveryServiceImpl.assignDelivery` | The active-delivery 400 runs before the order ownership 404, so a foreign order with an active delivery answers 400 and an unknown order 404: the oracle F11 meant to close | Check ownership first |
| 2 | 9349588 (F26) | `CartServiceImpl.requireSessionMutable`, `clearCart` | Only Schedule carts read the status under `lockStatusById`; an Eat Now clear or edit can read ACTIVE, lose to `claimForCheckout`, then overwrite LOCKED with ABANDONED | Lock the status for every cart type |
| 3 | e34c7ae (F14) | Web `sendWithRequestId.ts:25` | One saved key per scope: send A (answer lost), send B, retry A gets a new key and can place A twice | Keep keys per scope and body signature |
| 4 | 9a3ee01 (F14) | App `KotBuilderScreen.tsx:66` | The KOT key lives in a `useRef`: fire commits, response times out, close and reopen, same draft gets a fresh key, duplicate ticket | Keep the unresolved key per check outside the component until answered |
| 5 | 1eb5eb0 (A6) | App `useCartMutations.ts:267` | `clearAddKey(intentKey)` clears by intent, not by the key that was sent; a late response for key A clears the newer key B | Clear only when the stored key equals the sent key |
| 6 | d3fb7e1 (F36) | Web `DailyReportPage.tsx:56` | `useState({from: latest, to: latest})` never follows `latest`; a report left open across the business-day cutoff shows and exports yesterday | Follow `latest` while the range is not custom |

## B. Confirmed, but not for this batch

| Commit | Problem | Disposition |
|---|---|---|
| 1055b6e (F25) | After the confirm commits, a failed extra-capture refund write is only logged and the sweep never revisits the order | KNOWN: the F25 residual; the detect-only daily report covers it |
| 1055b6e (F25) | `canHaveExtraCapture` is false when the order has no stored payment id, so when a cancel wins the confirm race the second and later captures are ignored | Add to the F25 follow-up (double capture AND a cancel race) |
| 1055b6e (F25) | Route-split shops get a log line, no refund request | KNOWN design: manual refund; check whether any shop uses route split |
| 21e8620 (F27) | A refund POST that timed out, whose receipt is still absent at the next lookup, can be POSTed again after the lease expires | Inherent without a gateway idempotency key; check whether the Razorpay refund API accepts one |
| 9b759cc (F28) | Concurrent same-key checkouts can both create a gateway order | KNOWN: PAY-2, dropped, noted in `b1-idempotency-geld.md` |
| 0fda1df (F14) | Guest submit now requires `Idempotency-Key` | KNOWN: decided; deploy Backend and Web together |
| b199dca (F38) | Order of a double add-on violation changed in Eat Now and Schedule | KNOWN: documented as the one intended change |
| d1e2862 (A1) | Sign-in writes token B to disk before the store; a late rejection that read A before B was saved can pass the store guard and delete B's disk copy | Narrow window; fix would make `clearAuthData` conditional on the disk token |
| b61034e (F21) | COD recovery accepts an active order placed up to 2 minutes before the request | Trade-off for clock skew; accepted as a residual |
| 5fe32c0 (F2) | The removed `.env` is still in the parent commit | Samivan's call |

## C. Not defects at the branch head

379b8ea (expired key row) and b5ac587 (cleanup vs replay delete) are fixed by 5f856ea. ee51c28 (test context missing `DeliveryStatusWriter`) is fixed by 6431822. 3e6a2cb (guest restore query shared across QRs) is fixed by d3fb7e1 (`guestKeys.check(qrToken)`).

## D. Reported, lower value, not re-checked

- 189c63f: a tracked line sold before ledger ids were recorded has a null ledger id, so cancelling it within the period still counts it as sold (check whether such rows exist).
- a8557ad: the add-to-cart request hash leaves out the coordinates used for the quote; a same-key retry from another point gets the first point's totals.
- 5f856ea: `cachedAddResponse` still treats unreadable stored JSON as a miss and adds again (now only reachable on schema drift).
- f89af3f: the first Eat Now add commits an empty session before the line; if the outer transaction fails, an add from another shop can be blocked by the empty cart.
- 8a750c8: the Eat Now response now clamps a stored minimum quantity of 0 to 1.
- b199dca: the Schedule add-on rule iterates the group map, so the group named in a double missing-group 400 can differ.
- Web: 2f11b6c "Last 7 and 30 days" start at the business-day cutoff; b77856e receipts always use IST; d3fb7e1 the receipt body uses `statusHeading` while the print and the dialog title use `dialogTitle` (voided bill shows "Bill" on screen).
- Test quality (each passes with its fix removed): 23fef9b restock replay test, 8dc7f8d `TableCheckLocksDbTest`, ee51c28 `ScheduleCancelServiceImplTest` lock, 21e8620 legacy sweep lookup, 20fce79 race barrier (the lock removal was already proven red by mutation, 16 of 20), 6044be1 stale-read test, ff64721 missing-SDK test, c3121db empty add-ons test, f637bab draft-cart tests, b77856e dialog rounding row.
- No finding: 5f02279, f8373cf, 9ae8e6c, 6326c30, 448a4ff, 47756a0, ca42a7c, b04d261, ca08308, 680629f, ca3506c, 2bf07fe, 7143f85.
