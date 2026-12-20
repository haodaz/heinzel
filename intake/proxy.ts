import { NextResponse, type NextRequest } from "next/server";
import { readGateConfig } from "@/lib/env";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const SIGN_IN_API = "/api/session";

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
  if (pathname === SIGN_IN_API) {
    return NextResponse.next();
  }

  const signedIn = hasValidSession(request);
  if (pathname === "/") {
    return signedIn ? NextResponse.redirect(new URL("/inbox", request.url)) : NextResponse.next();
  }
  if (signedIn) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/", request.url));
}

export const config = {
  matcher: ["/", "/inbox/:path*", "/api/:path*"],
};
