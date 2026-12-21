import { NextResponse } from "next/server";
import { z } from "zod";
import { USER_COLUMNS, accountsAvailable, findUser, sessionFrom, type UserRow } from "@/lib/account.server";
import { readGateConfig } from "@/lib/env";
import { isMissingSchema, jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";
import { hashPassword, isAcceptablePassword } from "@/lib/password";
import { normalizeSenderName } from "@/lib/senderName";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/lib/session";
import { VISITOR_LOOKS } from "@/lib/world/manifest";

export const dynamic = "force-dynamic";

const UNIQUE_VIOLATION = "23505";
const lookSchema = z.enum(VISITOR_LOOKS).nullable().optional();

function publicUser(user: UserRow) {
  return { id: user.id, name: user.name, look: user.look };
}

/** Sets the session cookie for an account (the team code was already given to reach this route). */
function signIn(response: NextResponse, userId: string): NextResponse {
  const { sessionSecret } = readGateConfig();
  response.cookies.set(SESSION_COOKIE, createSessionToken(sessionSecret, Date.now(), undefined, userId), sessionCookieOptions);
  return response;
}

/** Whether accounts exist yet (migration 0003), and who is signed in. */
export async function GET(request: Request) {
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const available = await accountsAvailable(supabase);
  if (!available.ok) return jsonError("load_failed", 500);
  const session = sessionFrom(request);
  const user = available.value && session?.userId ? await findUser(supabase, session.userId) : null;
  return NextResponse.json(
    { available: available.value, user: user ? publicUser(user) : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Registers an account: name (unique, ignoring case) and password; needs the team code session (the proxy). */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const { name, password, look } = (body.value ?? {}) as { name?: unknown; password?: unknown; look?: unknown };
  const clean = normalizeSenderName(typeof name === "string" ? name : null);
  const parsedLook = lookSchema.safeParse(look);
  if (clean === null || !isAcceptablePassword(password) || !parsedLook.success) {
    return jsonError("invalid_request", 400);
  }
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);

  const { hash, salt } = await hashPassword(password);
  const { data, error } = await supabase
    .from("users")
    .insert({ name: clean, password_hash: hash, password_salt: salt, look: parsedLook.data ?? null })
    .select(USER_COLUMNS)
    .single();
  if (error?.code === UNIQUE_VIOLATION) return jsonError("name_taken", 409);
  if (isMissingSchema(error)) return jsonError("accounts_unavailable", 503);
  if (error || !data) {
    logDbError("register", error);
    return jsonError("save_failed", 500);
  }
  return signIn(NextResponse.json({ user: publicUser(data as UserRow) }, { status: 201 }), (data as UserRow).id);
}

/** Saves the signed-in visitor's look. */
export async function PATCH(request: Request) {
  const session = sessionFrom(request);
  if (!session?.userId) return jsonError("not_signed_in", 401);
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = z.object({ look: z.enum(VISITOR_LOOKS) }).safeParse(body.value);
  if (!parsed.success) return jsonError("invalid_request", 400);
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const { error } = await supabase.from("users").update({ look: parsed.data.look }).eq("id", session.userId);
  if (error) {
    if (isMissingSchema(error)) return jsonError("accounts_unavailable", 503);
    logDbError("save look", error);
    return jsonError("save_failed", 500);
  }
  return NextResponse.json({ ok: true });
}
