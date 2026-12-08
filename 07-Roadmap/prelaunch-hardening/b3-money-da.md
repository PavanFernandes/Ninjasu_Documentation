# B3 money — devil's advocate (2026-12-08)

Branch `hardening/batch-reuse-correctness-tests` (Backend). Read from the code, not the finding text. **No item needs a schema change, so no /geld.** Status: DA done, Codex read-only second opinion next, then build.

## Codex second opinion (2026-12-08) — what changed the plan (each point re-checked by Claude against the code)

- **F27 scope grows (verified):** `PaymentServiceImpl.attemptGatewayRefund` (hourly `retryPendingRefunds`, `findLegacyRefundPending` = REFUND_PENDING, `refund_id` already set, no `payment_refunds` row) calls `razorpayClient.payments.refund` with receipt `refund-<orderId>` and no lookup, although it already holds the refund id. Fix: fetch that refund (`RefundGateway.fetch`) and settle from its status; never POST again.
- **F27 default page size is 10, max 100 (Codex, SDK 1.4.6 overload `fetchAllRefunds(String, JSONObject)` forwards count/skip).** Razorpay's receipt-uniqueness behaviour is Codex's claim from the docs, not checked by me; the paging fix does not depend on it.
- **F25 added conditions:** the test asserts the winning payment id and the refund's payment id (not "a second sweep adds none"); each raise is isolated; residual stays: a crash between confirm and the raises, or a failed raise, leaves the extra capture unrefunded because the order leaves the pending sweep (same gap as a missed webhook). An order that lost to a cancel (FAILED, automatic) skips the rest through `canHaveExtraCapture`.
- **F23 decision (no SQL check needed):** drop the date fallback. Codex found no current path where a tracked decrement leaves a null ledger id; a legacy or untracked-at-sale line then credits nothing, which understates stock (the safe direction, and `GREATEST(0, …)` already clamps) instead of overstating it. The earlier read-only SQL check is dropped: it could not tell tracked-at-sale from tracked-now and missed voidable COLLECTED counter sales.
- **F40 corrections:** the two failure classifiers are NOT identical (`RefundGateway.failure` catches `Exception` and logs; `RazorpayPaymentGateway.failure` catches `RuntimeException` silently), so share only the predicate. The two signature paths differ on a null signature (gateway: `false`; SDK: uncaught `JSONException`) and on crypto failure (Eat Now: retryable business-rule error; gateway: `PaymentGatewayException`), so pin tests include a null signature and a crypto failure.

## F27 — ambiguous refund resent after lease expiry — PROCEED WITH CONDITIONS (finding is mostly already fixed)

- The lookup-before-resend the finding asks for already exists: `PaymentRefundSubmitter.submitOutsideTransaction` calls `RefundGateway.findByReceipt` before every `create`, again after a failed `create`, and returns without resending when the lookup itself fails or the outcome is unknown. `RefundLifecycleSupport` (stale SUBMITTING rows) goes through the same `submit`. Pinned by `PaymentRefundSubmitterTest`.
- **Real remaining hole:** `findByReceipt` uses `client.payments.fetchAllRefunds(paymentId)` with no paging options. Razorpay list endpoints default to 10 items (inference from the API's `count` default; confirm against the Razorpay refunds docs before the test is written). A payment with more than 10 refunds (a Schedule group payment with many partial refunds) can hide an already-issued refund, so the lookup says "not found" and `create` sends a second refund. Razorpay does not enforce receipt uniqueness.
- **Change:** page `fetchAllRefunds(paymentId, {count: 100, skip: n})` until a short page, then match the receipt. Test: a fake client whose first page has 100 non-matching refunds and whose second page holds the receipt must adopt, not create.
- **Condition:** reword F27 in the tracker as "paging hole", not "no lookup", so nobody re-adds a second lookup.

## F25 — reconciler records one captured payment, ignores the rest — PROCEED WITH CONDITIONS

- `EatNowReconciliation.reconcileOrder` takes `findFirst` captured payment and confirms the order with it. The webhook path already raises a refund for every other captured payment (`RazorpayWebhookProcessor.refundExtraCapture` → `ExtraCaptureOrderRefundService.raise`, idempotent by obligation key, skips the order's stored payment id, skips route-split shops and group orders). The reconciler, the backstop for a missed webhook, never calls it.
- **Change:** after the confirm commits, call `extraCaptureRefunds.raise(orderId, id, amount, currency)` for every captured payment in the list; `raise` itself ignores the stored one, so the loop does not need to know which one won a confirm race. One failing raise must not stop the others or the sweep.
- **Conditions:** (1) raise runs after confirm in its own transaction, because `canHaveExtraCapture` needs the order PAID; (2) amount comes from the payment's `amount` paise, currency from the payment, same parse as the webhook; (3) test: two captured payments on a pending order → confirm with the first, exactly one refund request for the second, a second sweep adds none.
- **Residual, report to Samivan:** the sweep only visits PENDING_PAYMENT orders, so a second capture that lands after the order is PLACED depends on the webhook. Not fixed here; a sweep over recent PLACED orders is a separate decision (cost: one Razorpay call per order).
- Route-split shops get a log line and no refund row (existing behaviour). Flagging only; it still needs a manual Razorpay refund.

## F23 — void of an untracked sale credits a later tracked batch — PROCEED WITH CONDITIONS (no schema)

- `OrderAssembler.decrementStockOrThrow` already records `line.stockLedgerId` for every tracked decrement. `creditStock` credits that exact row; only a line with a **null** ledger id falls back to `creditSoldQty(item, order date)` when the item is tracked **now**. A null id means "untracked at sale" (nothing to give back) or "older line from before the ledger id existed". The fallback cannot tell them apart, so a sale made while untracked credits the later tracked batch.
- **Change:** drop the date fallback so a line with no ledger id credits nothing. Same for `creditSoldQty` callers if nothing else uses it.
- **Condition before the change:** confirm the ledger id has been live long enough that no open order holds a tracked line without it. Read-only check for Samivan to run (not run by me): count order lines on non-terminal orders whose item has `stock_mode` in (DAILY, ONE_TIME) and `stock_ledger_id IS NULL`; expect 0. If it is not 0, keep the fallback for orders placed before the ledger-id release date instead of deleting it. (`stock_ledger_id` is not in the repo's SQL files; its migration location is unverified.)
- Test: untracked sale → item later tracked with a batch → void → batch `sold_qty` unchanged.

## F40 — copied refund/payment policy — PROCEED (build first, with pin tests)

Four separate reuse fixes, each behaviour-preserving:
1. **Signature check:** two implementations. `EatNowConfirmation.requireVerified` uses the SDK `Utils.verifyPaymentSignature`; `RazorpayPaymentGateway.signatureValid` (used by `GroupPaymentServiceImpl`) hand-rolls HMAC-SHA256 with `MessageDigest.isEqual`. Keep one. Recommended: `PaymentGateway.signatureValid` is the owner (constant-time compare, null-safe), `EatNowConfirmation` calls it. Pin test: the same valid and tampered `(orderId, paymentId, signature)` triples give the same answer through both entry points before and after.
2. **Failure classifier:** `RazorpayPaymentGateway.failure` and `RefundGateway.failure` are identical (`BAD_REQUEST_ERROR` = confirmed failure). One static helper, used by both; keep the two exception types (callers catch them by type).
3. **Refund gate:** `ManualRefundAccess.requireIssuer` and `requireIssuerForArea` repeat the staff-membership + `isCanIssueRefunds` check; one private method.
4. **Obligation key:** `GroupRefundServiceImpl.obligationKey` spells the group key next to the owner `RefundRows.orderObligationKey/manualObligationKey`. Move it into `RefundRows` unchanged (the string is persisted and compared, so a pin test on the exact format comes first).

Order: F40 → F23 → F25 → F27 (F27 last because its first step is confirming the Razorpay default page size).
