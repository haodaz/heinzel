import { NextResponse } from "next/server";
import { USER_COLUMNS, USER_COLUMNS_WITH_LOGIN, signInLimiter, toUser, type UserWithSecret } from "@/lib/account.server";
import { readGateConfig } from "@/lib/env";
import { isMissingSchema, jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";
import { MAX_PASSWORD_LENGTH, verifyPassword } from "@/lib/password";
import { clientIp } from "@/lib/rateLimit";
import { signInLogin } from "@/lib/loginName";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/lib/session";

export const dynamic = "force-dynamic";

/** `ilike` without wildcards: an exact match ignoring case. */
function exact(value: string): string {
  return value.replaceAll(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Signs in with login and password on any device (no team code needed: an account was made with it). Before
 * migration 0004 the login is the account's name. Wrong logins and wrong passwords get the same answer.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const { login, name, password } = (body.value ?? {}) as { login?: unknown; name?: unknown; password?: unknown };
  const clean = signInLogin(login ?? name);
  if (clean === null || typeof password !== "string" || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
    return jsonError("invalid_request", 400);
  }
  const key = `${clientIp(request)}|${clean}`;
  if (!signInLimiter.allowed(key)) {
    return NextResponse.json(
      { error: "too_many_attempts" },
      { status: 429, headers: { "Retry-After": String(signInLimiter.retryAfter(key)) } },
    );
  }
  let config;
  try {
    config = readGateConfig();
  } catch (error) {
    console.error(error);
    return jsonError("server_misconfigured", 500);
  }
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);

  const find = (columns: string, column: "login" | "name") =>
    supabase.from("users").select(`${columns}, password_hash, password_salt`).ilike(column, exact(clean)).maybeSingle();
  let { data, error } = await find(USER_COLUMNS_WITH_LOGIN, "login");
  if (isMissingSchema(error)) ({ data, error } = await find(USER_COLUMNS, "name"));
  if (isMissingSchema(error)) return jsonError("accounts_unavailable", 503);
  if (error) {
    logDbError("sign in", error);
    return jsonError("load_failed", 500);
  }
  const user = data ? toUser(data as unknown as UserWithSecret) : null;
  const ok = user !== null && (await verifyPassword(password, user.password_hash, user.password_salt));
  if (!ok || !user) {
    signInLimiter.fail(key);
    return jsonError("wrong_credentials", 401);
  }
  signInLimiter.reset(key);
  const response = NextResponse.json({ user: { id: user.id, name: user.name, login: user.login, look: user.look } });
  response.cookies.set(
    SESSION_COOKIE,
    createSessionToken(config.sessionSecret, Date.now(), undefined, user.id),
    sessionCookieOptions,
  );
  return response;
}
