import { NextResponse, type NextRequest } from "next/server";
import { readGateConfig } from "@/lib/env";
import { FEEDBACK_SOURCE_PARAM, parseFeedbackSource, withFeedbackSource } from "@/lib/feedbackSource";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/** Sign-in routes reachable without a session: the team code, and an account's name and password. */
const SIGN_IN_APIS = new Set(["/api/session", "/api/account/login"]);

function hasValidSession(request: NextRequest): boolean {
  try {
    const { sessionSecret } = readGateConfig();
    return verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value, sessionSecret);
  } catch (error) {
    console.error(error);
    return false;
  }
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
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.redirect(new URL(withFeedbackSource("/", source), request.url));
}

export const config = {
  matcher: ["/", "/inbox/:path*", "/api/:path*"],
};
