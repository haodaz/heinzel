import { NextResponse } from "next/server";
import { z } from "zod";
import {
  USER_COLUMNS,
  USER_COLUMNS_WITH_LOGIN,
  accountsAvailable,
  findUser,
  loginsAvailable,
  sessionFrom,
  toUser,
  type UserRow,
} from "@/lib/account.server";
import { readGateConfig } from "@/lib/env";
import { isMissingSchema, jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";
import { normalizeLogin } from "@/lib/loginName";
import { hashPassword, isAcceptablePassword } from "@/lib/password";
import { normalizeSenderName } from "@/lib/senderName";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/lib/session";
import { VISITOR_LOOKS } from "@/lib/world/manifest";

export const dynamic = "force-dynamic";

const UNIQUE_VIOLATION = "23505";
const lookSchema = z.enum(VISITOR_LOOKS).nullable().optional();

/** What the browser learns about an account: the display name, and its own login (for the menu). */
function publicUser(user: UserRow) {
  return { id: user.id, name: user.name, login: user.login, look: user.look };
}

/** Sets the session cookie for an account (the team code was already given to reach this route). */
function signIn(response: NextResponse, userId: string): NextResponse {
  const { sessionSecret } = readGateConfig();
  response.cookies.set(SESSION_COOKIE, createSessionToken(sessionSecret, Date.now(), undefined, userId), sessionCookieOptions);
  return response;
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Whether accounts exist yet (migration 0003), whether they have logins (0004), and who is signed in. */
export async function GET(request: Request) {
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const available = await accountsAvailable(supabase);
  if (!available.ok) return jsonError("load_failed", 500);
  const logins = available.value && (await loginsAvailable(supabase));
  const session = sessionFrom(request);
  const user = available.value && session?.userId ? await findUser(supabase, session.userId) : null;
  return NextResponse.json(
    { available: available.value, logins, user: user ? publicUser(user) : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Registers an account (needs the team code session, through the proxy). With migration 0004: a login (unique,
 * ignoring case), the name we call the person, and a password. Before it: a name (unique) and a password.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const raw = (body.value ?? {}) as { login?: unknown; displayName?: unknown; name?: unknown; password?: unknown; look?: unknown };
  const displayName = normalizeSenderName(text(raw.displayName) ?? text(raw.name));
  const login = raw.login === undefined ? null : normalizeLogin(raw.login);
  const parsedLook = lookSchema.safeParse(raw.look);
  const badLogin = raw.login !== undefined && login === null;
  if (displayName === null || badLogin || !isAcceptablePassword(raw.password) || !parsedLook.success) {
    return jsonError("invalid_request", 400);
  }
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);

  const { hash, salt } = await hashPassword(raw.password);
  const base = { name: displayName, password_hash: hash, password_salt: salt, look: parsedLook.data ?? null };
  let result = await supabase
    .from("users")
    .insert({ ...base, login: login ?? displayName.toLowerCase(), display_name: displayName })
    .select(USER_COLUMNS_WITH_LOGIN)
    .single();
  if (isMissingSchema(result.error)) {
    // before migration 0004: the name is the login
    result = await supabase.from("users").insert(base).select(USER_COLUMNS).single();
  }
  const { data, error } = result;
  if (error?.code === UNIQUE_VIOLATION) return jsonError(login === null ? "name_taken" : "login_taken", 409);
  if (isMissingSchema(error)) return jsonError("accounts_unavailable", 503);
  if (error || !data) {
    logDbError("register", error);
    return jsonError("save_failed", 500);
  }
  const user = toUser(data as unknown as UserRow);
  return signIn(NextResponse.json({ user: publicUser(user) }, { status: 201 }), user.id);
}

const patchSchema = z
  .object({ look: z.enum(VISITOR_LOOKS).optional(), displayName: z.string().optional() })
  .refine((value) => value.look !== undefined || value.displayName !== undefined);

/** Saves the signed-in visitor's look or the name we call them. */
export async function PATCH(request: Request) {
  const session = sessionFrom(request);
  if (!session?.userId) return jsonError("not_signed_in", 401);
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = patchSchema.safeParse(body.value);
  if (!parsed.success) return jsonError("invalid_request", 400);
  const displayName = parsed.data.displayName === undefined ? null : normalizeSenderName(parsed.data.displayName);
  if (parsed.data.displayName !== undefined && displayName === null) return jsonError("invalid_request", 400);
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const look = parsed.data.look === undefined ? {} : { look: parsed.data.look };
  const names = displayName === null ? {} : { name: displayName };
  const display = displayName === null ? {} : { display_name: displayName };
  let { error } = await supabase
    .from("users")
    .update({ ...look, ...names, ...display })
    .eq("id", session.userId);
  if (isMissingSchema(error)) {
    ({ error } = await supabase.from("users").update({ ...look, ...names }).eq("id", session.userId));
  }
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return jsonError("name_taken", 409);
    if (isMissingSchema(error)) return jsonError("accounts_unavailable", 503);
    logDbError("save account", error);
    return jsonError("save_failed", 500);
  }
  return NextResponse.json({ ok: true });
}
