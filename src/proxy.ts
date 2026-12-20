import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, loadLiveSession } from "@/lib/auth/session";
import { VIEW_AS_COOKIE, allowedWhileViewing } from "@/lib/hq/view-as";

/**
 * This whole app is the staff/admin surface — unlike lifeandsoul-bookings
 * (customer-facing, no auth at all), everything here except /login requires
 * a valid session. Named proxy.ts, not middleware.ts — Next.js 16 renamed
 * the convention (middleware.ts still half-works but prints a deprecation
 * warning on build; see node_modules/next/dist/docs/.../proxy.md). Runs on
 * the Node.js runtime by default as of v16 (earlier versions defaulted to
 * Edge) — jose still works fine either way, that's not why it was chosen
 * here, it's just a small dependency-free JWT library.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Passes the address on to the app, so the multi-company check (see
  // lib/db/request-scope.ts) can say where a query came from.
  const forwarded = new Headers(request.headers);
  forwarded.set("x-bmi-path", pathname);
  const pass = () => NextResponse.next({ request: { headers: forwarded } });

  // Has to stay open regardless of session state — this is the endpoint
  // that CREATES the session. Gating it the same as everything else is a
  // real bug that was caught in testing: nobody can ever log in, because
  // the very first POST to /api/auth/login (with no cookie yet) gets
  // redirected to /login before it runs, and the client-side fetch()
  // silently follows that redirect instead of getting the login response.
  // /api/auth/logout is equally fine to leave open — it only ever clears a
  // cookie, there's nothing to protect.
  //
  // /api/cron/ is the same shape of bug: every route under it authenticates
  // itself with a shared CRON_SECRET bearer token (see poll-inbox's own
  // route.ts), because it's called by a scheduler, never a browser with a
  // session. Gating it the same as a staff page meant that check could
  // never be reached at all - any unauthenticated request (which is every
  // request a scheduler will ever make) was redirected to /login first,
  // so poll-inbox has never actually run outside a signed-in browser
  // manually hitting the URL. Caught while wiring up the actual scheduler.
  // /api/health is Railway's deploy check: it has to answer without a
  // session, and it returns nothing but ok / not ok.
  // /webhooks/inbound-email and /webhooks/email-events are called by Amazon
  // (SNS), never a browser: they check Amazon's signature on every message.
  if (
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/") ||
    pathname === "/api/health" ||
    pathname === "/webhooks/inbound-email" ||
    pathname === "/webhooks/email-events"
  ) {
    return pass();
  }
  // Forgot-password pages are for people who can't sign in.
  if (pathname === "/forgot-password" || pathname.startsWith("/reset-password")) {
    return pass();
  }

  // The login is checked against the database on every request (audit H3):
  // a switched-off login, or a session from before a password change, is
  // signed out at once instead of lasting out its 14 days.
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await loadLiveSession(token) : null;

  if (pathname === "/login") {
    // "/" is the role-aware landing resolver (see src/app/page.tsx) —
    // OWNER/MANAGER land on the admin dashboard, STAFF on their venue's
    // diary, rather than everyone always landing on /staff.
    if (session) return NextResponse.redirect(new URL("/", request.url));
    return pass();
  }

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    const response = NextResponse.redirect(loginUrl);
    if (token) response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  }

  // Owners and managers set up two-step sign-in before anything else
  // (audit H8). The security page itself (and its server actions, which
  // post to the same path) stays reachable so they can.
  if (session.needsTwoStep && pathname !== "/account/security") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Set up two-step sign-in first." }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/account/security?required=1", request.url));
  }

  // HQ viewing a company as its owner: look, don't touch (lib/hq/view-as.ts).
  if (request.cookies.get(VIEW_AS_COOKIE) && !allowedWhileViewing(request.method, pathname)) {
    return NextResponse.json({ error: "HQ is viewing this company read-only. Exit the view to make changes." }, { status: 403 });
  }

  // Admin covers venue/booking-type/hours/menu configuration — deliberately
  // not open to plain STAFF, only whoever runs the venue (or the wider
  // business). Nothing under /admin exists yet, but the gate is worth
  // having in place before that surface does.
  if (pathname.startsWith("/admin") && session.role === "STAFF") {
    return NextResponse.redirect(new URL("/staff", request.url));
  }

  return pass();
}

export const config = {
  // Everything except static assets and the Next.js internals. /brand/ is
  // this app's public logo/wordmark assets (src/app/../public/brand/) -
  // has to stay reachable pre-auth same as favicon.ico, the login page
  // itself renders one of these images and is the one page that's always
  // reachable with no session.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/).*)"],
};
