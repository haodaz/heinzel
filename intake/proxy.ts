import { NextResponse, type NextRequest } from "next/server";
import { readGateConfig } from "@/lib/env";
import { FEEDBACK_SOURCE_PARAM, parseFeedbackSource, withFeedbackSource } from "@/lib/feedbackSource";
import { SESSION_COOKIE, refreshSessionToken, sessionCookieOptions, verifySessionToken } from "@/lib/session";

/**
 * Routes reachable without a session: the team code, signing in with login and password, and the account itself
 * (registering checks the invite code there; reading says only whether accounts exist; changing it needs an account).
 */
const SIGN_IN_APIS = new Set(["/api/session", "/api/account/login", "/api/account"]);

function hasValidSession(request: NextRequest): boolean {
  try {
    const { sessionSecret } = readGateConfig();
    return verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value, sessionSecret);
  } catch (error) {
    console.error(error);
    return false;
  }
}

/** Passes the request on; a session cookie older than a day is renewed for another 30 days (stay signed in). */
function next(request: NextRequest): NextResponse {
  const response = NextResponse.next();
  try {
    const fresh = refreshSessionToken(request.cookies.get(SESSION_COOKIE)?.value, readGateConfig().sessionSecret);
    if (fresh) response.cookies.set(SESSION_COOKIE, fresh, sessionCookieOptions);
  } catch {
    // misconfigured: the request goes on unchanged (hasValidSession already logged it)
  }
  return response;
}

/** Lets only holders of a valid session cookie reach the inbox and the API. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (SIGN_IN_APIS.has(pathname)) {
    return NextResponse.next();
  }

  const signedIn = hasValidSession(request);
  // Keep the demo page a visitor came from across the gate; anything else in `from` is dropped.
  const source = parseFeedbackSource(request.nextUrl.searchParams.get(FEEDBACK_SOURCE_PARAM));
  if (pathname === "/") {
    return signedIn ? NextResponse.redirect(new URL(withFeedbackSource("/inbox", source), request.url)) : NextResponse.next();
  }
  if (signedIn) {
    return next(request);
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.redirect(new URL(withFeedbackSource("/", source), request.url));
}

// /studio is left out on purpose: it answers 404 to everyone but the owner, signed in or not.
export const config = {
  matcher: [
    "/",
    "/inbox/:path*",
    "/desk/:path*",
    "/mine/:path*",
    "/profile/:path*",
    "/board/:path*",
    "/projects/:path*",
    "/insights/:path*",
    "/reports/:path*",
    "/checks/:path*",
    "/feedback/:path*",
    "/api/:path*",
  ],
};
