// The terms a customer agrees to when they pay for a custom order. Shown on the
// payment page (/pay/<link>) and included in the order confirmation email.
//
// The owner's own custom order policy (2026-12-26). Payment is in full, or
// 50% upfront and the rest when it's ready to ship, if the owner allows it for
// that order (owner, 2026-12-28). Plain text: line breaks are kept as they are, on the page and in the email. Don't add the shop's 14-day
// cancellation text or 30-day returns promise: those are for stock items.
//
// While this is empty, the live site refuses to create payment links or take
// payment for custom orders.
export const CUSTOM_ORDER_TERMS = `Thank you for ordering a custom piece. Every item is made by hand, to order, for you. Please read this before you pay.

1. YOUR BRIEF
Before I start, we agree the details in writing: size (with measurements), colour, strap or handle style, and any extras. Your written confirmation of the brief is your order.

2. PRICE AND PAYMENT
Your price is valid for 7 days. You can pay in full, or, if your payment link offers it, pay 50% upfront and complete the payment once your piece is done and ready to be shipped. Your first payment secures your slot and covers materials.

3. TIMELINE
Your estimated making time is shown with your price, and starts from the date I receive your payment. If anything changes, I will tell you promptly. Rush orders may carry an extra fee, which we agree before you pay.

4. PROGRESS AND CHANGES
I will send a progress photo at the halfway point. One adjustment is included before the piece is finished. Changes after that point, or after delivery (for example size, strap or structure), are quoted separately.

5. CANCELLATION
Before I start: you get your money back, minus the cost of any materials already bought for your order.
After I start: because the piece is made specially for you, I keep what has already been spent on your order and refund the rest.
Your legal rights are not affected if the item is faulty or not as agreed.

6. IF SOMETHING IS WRONG
If your item arrives faulty or not as agreed in the brief, contact me within 5 days with photos at mahmudmaryam70@gmail.com. I will repair, remake or refund, as appropriate.

7. DELIVERY
Delivery cost and timing are confirmed before you pay. Customs and import charges outside the EU are the buyer's responsibility.

8. CARE
Each piece comes with a care instruction. Please follow it. Damage caused by not following the care instructions is not covered, but I am happy to advise on repairs.

9. PHOTOS
I will ask you before I share photos of your finished order on social media.

10. AGREEMENT
By paying, you confirm that you have read and agreed to this policy and to your written brief.

Contact: mahmudmaryam70@gmail.com`;

/** The terms in short, read just before "Send request". Keep in step with the full terms above. */
export const CUSTOM_ORDER_TERMS_SHORT: readonly string[] = [
  "We agree the details and price with you first.",
  "Your price is held for 7 days. You can pay in full, or, if your payment link offers it, pay 50% upfront and the rest once it is done and ready to be shipped.",
  "One adjustment is included before your piece is finished.",
  "If you cancel after making starts, we keep what has already been spent and refund the rest.",
];

/** True when payment links must be refused: live site, no terms yet. */
export function customOrderTermsMissing(): boolean {
  return process.env.NODE_ENV === "production" && !CUSTOM_ORDER_TERMS.trim();
}

export const TERMS_MISSING_MESSAGE =
  "Payment links are switched off until the custom order terms are added (config/custom-order-terms.ts).";
