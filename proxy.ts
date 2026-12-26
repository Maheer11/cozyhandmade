import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refreshes the session cookie on every request — keeps auth alive
  const { data: { user } } = await supabase.auth.getUser();

  // Signed out on an admin page (e.g. a link from an email): sign in, then
  // come back to it. Who counts as an admin is still decided by the admin
  // layout and by each admin API route.
  const { pathname, search } = request.nextUrl;
  if (!user && (pathname === "/admin" || pathname.startsWith("/admin/"))) {
    const login = new URL("/auth/login", request.url);
    login.searchParams.set("next", pathname + search);
    const redirect = NextResponse.redirect(login);
    supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    // Excludes the Stripe webhook too — it's an unauthenticated server-to-server
    // callback, so refreshing an auth session cookie for it is wasted work.
    "/((?!_next/static|_next/image|favicon.ico|api/payments/stripe/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
