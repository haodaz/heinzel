import { NextResponse } from "next/server";
import { readGateConfig, type GateConfig } from "@/lib/env";
import { SESSION_COOKIE, createSessionToken, isTeamCodeCorrect, sessionCookieOptions } from "@/lib/session";

const MAX_CODE_LENGTH = 200;

async function readCode(request: Request): Promise<string | null> {
  try {
    const body: unknown = await request.json();
    if (typeof body === "object" && body !== null && "code" in body) {
      const { code } = body;
      if (typeof code === "string" && code.length <= MAX_CODE_LENGTH) {
        return code;
      }
    }
  } catch {
    // Not JSON; answered as a bad request below.
  }
  return null;
}

/** Sign in: checks the team code and sets the session cookie. */
export async function POST(request: Request) {
  let config: GateConfig;
  try {
    config = readGateConfig();
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "server_misconfigured" }, { status: 500 });
  }

  const code = await readCode(request);
  if (code === null) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (!isTeamCodeCorrect(code, config.teamCode)) {
    return NextResponse.json({ error: "wrong_code" }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, createSessionToken(config.sessionSecret), sessionCookieOptions);
  return response;
}

/** Sign out: clears the session cookie. */
export function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
  return response;
}
