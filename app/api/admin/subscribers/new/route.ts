import { NextResponse } from "next/server";
import { adminEmail, unauthorized } from "@/lib/updates/auth";
import { readNewSubscribers } from "@/lib/subscribers/read";
import { newSince, parseSeen, SEEN_COOKIE } from "@/lib/subscribers/seen";

// The admin's "new subscribers" badge and dashboard message.
//   GET ?since=<time>   → { count, latest }
//   POST { seenAt }     → remembers when this browser last opened the page
//
// The cookie is limited to /admin, so the browser doesn't send it here: the
// admin page reads the time from it and passes it as `since`.

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "private, no-store" };
const ONE_YEAR = 365 * 24 * 60 * 60;

export async function GET(request: Request) {
  if (!(await adminEmail())) return unauthorized();
  try {
    const since = newSince(new URL(request.url).searchParams.get("since"), Date.now());
    return NextResponse.json(await readNewSubscribers(since), { headers: NO_STORE });
  } catch (err) {
    console.error("New subscribers:", err instanceof Error ? err.message : "failed");
    return NextResponse.json({ error: "Couldn't check for new subscribers." }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: Request) {
  if (!(await adminEmail())) return unauthorized();
  const body = (await request.json().catch(() => null)) as { seenAt?: unknown } | null;
  const seenAt = parseSeen(body?.seenAt, Date.now());
  if (seenAt === null) return NextResponse.json({ error: "Invalid time" }, { status: 400, headers: NO_STORE });

  const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
  res.cookies.set(SEEN_COOKIE, String(seenAt), {
    path: "/admin",
    maxAge: ONE_YEAR,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: false, // the admin page reads it (see above); it's only a time
  });
  return res;
}
