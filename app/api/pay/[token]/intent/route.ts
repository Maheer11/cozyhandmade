import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TERMS_MISSING_MESSAGE, customOrderTermsMissing } from "@/config/custom-order-terms";
import { parsePayRequest, startPayment } from "@/lib/custom-order/payments";
import { createRateLimiter } from "@/lib/rate-limit";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Called once per press of Pay on /pay/<link>. The amount always comes from the
// database; the rules are in lib/custom-order/payments. Returns no contact
// details: anyone holding the link could call this.

const payRateLimit = createRateLimiter(20, 10 * 60 * 1000);

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (payRateLimit.isLimited(ip)) {
    return NextResponse.json({ error: "Too many tries. Please wait a few minutes and try again.", code: "rate_limited" }, { status: 429 });
  }
  try {
    if (customOrderTermsMissing()) {
      console.error(TERMS_MISSING_MESSAGE);
      return NextResponse.json({ error: "Payment isn't open yet. Please message us.", code: "closed" }, { status: 503 });
    }
    const body = parsePayRequest(await request.json().catch(() => null));
    if (!body) return NextResponse.json({ error: "Invalid request", code: "invalid" }, { status: 400 });

    const { token } = await params;
    const db = createAdminClient() as unknown as SupabaseClient;
    const result = await startPayment(db, getStripe(), token, body);
    if (!result.ok) {
      return NextResponse.json({ error: result.error, code: result.code, payment_intent_id: result.paymentIntentId }, { status: result.status });
    }
    return NextResponse.json({ client_secret: result.clientSecret, payment_intent_id: result.paymentIntentId, price_version: result.priceVersion });
  } catch (err) {
    console.error("pay/intent route error:", err);
    return NextResponse.json({ error: "Could not start payment. Please try again.", code: "error" }, { status: 500 });
  }
}
