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
import type { SupabaseClient } from "@supabase/supabase-js";
import { readGateConfig } from "@/lib/env";
import { isMissingSchema, jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";
import { normalizeLogin } from "@/lib/loginName";
import { isOwnerLogin } from "@/lib/owner.server";
import { hashPassword, isAcceptablePassword } from "@/lib/password";
import { normalizeSenderName } from "@/lib/senderName";
import { SESSION_COOKIE, createSessionToken, isTeamCodeCorrect, sessionCookieOptions } from "@/lib/session";
import { sanitizeColors, type LookColors } from "@/lib/world/appearance";
import { VISITOR_LOOKS } from "@/lib/world/manifest";

export const dynamic = "force-dynamic";

const UNIQUE_VIOLATION = "23505";
const lookSchema = z.enum(VISITOR_LOOKS).nullable().optional();

/**
 * What the browser learns about its own account: the display name, its login (for the menu), the look and colours,
 * and whether it is the owner's (OWNER_LOGIN, checked here on the server).
 */
function publicUser(user: UserRow, lookColors: LookColors | null = null) {
  return { id: user.id, name: user.name, login: user.login, look: user.look, lookColors, isOwner: isOwnerLogin(user.login) };
}

/** The account's saved colours (users.look_colors, migration 0007), or null before it has run. */
async function lookColorsOf(supabase: SupabaseClient, userId: string): Promise<LookColors | null> {
  try {
    const { data, error } = await supabase.from("users").select("look_colors").eq("id", userId).maybeSingle();
    if (error) {
      if (!isMissingSchema(error)) console.error(`load look colours: ${error.message}`);
      return null;
    }
    return sanitizeColors((data as { look_colors?: unknown } | null)?.look_colors);
  } catch {
    return null;
  }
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
  const colors = user ? await lookColorsOf(supabase, user.id) : null;
  return NextResponse.json(
    { available: available.value, logins, user: user ? publicUser(user, colors) : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Whether the registration may go ahead: the invite code (the team code) given in the card, or a session past the gate. */
function mayRegister(request: Request, inviteCode: unknown): boolean | null {
  let teamCode: string;
  try {
    teamCode = readGateConfig().teamCode;
  } catch (error) {
    console.error(error);
    return null;
  }
  if (typeof inviteCode === "string" && inviteCode.trim() !== "") return isTeamCodeCorrect(inviteCode, teamCode);
  return sessionFrom(request) !== null;
}

/**
 * Registers an account: 登录名, 怎么称呼你, 密码 and 邀请码 (the team code; a session past the gate also counts). With
 * migration 0004: a login (unique, ignoring case), the name we call the person, and a password. Before it: a name
 * (unique) and a password. The look is chosen afterwards in the avatar editor (PATCH).
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const raw = (body.value ?? {}) as {
    login?: unknown;
    displayName?: unknown;
    name?: unknown;
    password?: unknown;
    look?: unknown;
    inviteCode?: unknown;
  };
  const allowed = mayRegister(request, raw.inviteCode);
  if (allowed === null) return jsonError("server_misconfigured", 500);
  if (!allowed) return jsonError("wrong_invite", 403);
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
  .object({
    look: z.enum(VISITOR_LOOKS).optional(),
    displayName: z.string().optional(),
    lookColors: z.record(z.string(), z.string()).nullable().optional(),
  })
  .refine((value) => value.look !== undefined || value.displayName !== undefined || value.lookColors !== undefined);

/**
 * Saves the signed-in visitor's look, colours (users.look_colors, migration 0007) or the name we call them. Before
 * 0007 the colours are left out (the browser keeps them on the device) and the answer says { colors: "device" }.
 */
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
  const colors = parsed.data.lookColors === undefined ? {} : { look_colors: sanitizeColors(parsed.data.lookColors) };
  // newest schema first: 0007's colours, then 0004's display name, then the first accounts
  const tiers = [
    ...(parsed.data.lookColors === undefined ? [] : [{ ...look, ...names, ...display, ...colors }]),
    { ...look, ...names, ...display },
    { ...look, ...names },
  ];
  let colorsStored = parsed.data.lookColors === undefined ? null : "account";
  let error: { code?: string; message: string } | null = null;
  for (const [index, row] of tiers.entries()) {
    if (Object.keys(row).length === 0) {
      error = null;
      break;
    }
    ({ error } = await supabase.from("users").update(row).eq("id", session.userId));
    if (!isMissingSchema(error)) break;
    if (index === 0 && colorsStored) colorsStored = "device";
  }
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return jsonError("name_taken", 409);
    if (isMissingSchema(error)) return jsonError("accounts_unavailable", 503);
    logDbError("save account", error);
    return jsonError("save_failed", 500);
  }
  return NextResponse.json(colorsStored ? { ok: true, colors: colorsStored } : { ok: true });
}
