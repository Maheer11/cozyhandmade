// The terms a customer agrees to when they pay for a custom order. Shown on the
// payment page (/pay/<link>) and included in the order confirmation email.
//
// TO BE FILLED IN by the owner, with wording checked for custom-made pieces.
// Don't reuse the shop's 14-day cancellation text or 30-day returns promise:
// those were written for stock items.
//
// While this is empty, the live site refuses to create payment links or take
// payment for custom orders.
export const CUSTOM_ORDER_TERMS = "";

/** True when payment links must be refused: live site, no terms yet. */
export function customOrderTermsMissing(): boolean {
  return process.env.NODE_ENV === "production" && !CUSTOM_ORDER_TERMS.trim();
}

export const TERMS_MISSING_MESSAGE =
  "Payment links are switched off until the custom order terms are added (config/custom-order-terms.ts).";
