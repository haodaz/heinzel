import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readGateConfig } from "./env";
import { isMissingSchema } from "./http.server";
import { createLimiter } from "./rateLimit";
import { SESSION_COOKIE, readSession, type Session } from "./session";

export interface UserRow {
  id: string;
  name: string;
  look: string | null;
}

export interface UserWithSecret extends UserRow {
  password_hash: string;
  password_salt: string;
}

export const USER_COLUMNS = "id, name, look";

/** Five wrong passwords per IP and name, then a 15-minute pause. */
export const signInLimiter = createLimiter(5, 15 * 60 * 1000);

/** The session in the request's cookie, or null. */
export function sessionFrom(request: Request): Session | null {
  const cookie = request.headers.get("cookie") ?? "";
  const token = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!token) return null;
  try {
    return readSession(decodeURIComponent(token), readGateConfig().sessionSecret);
  } catch (error) {
    console.error(error);
    return null;
  }
}

export type Lookup<T> = { ok: true; value: T } | { ok: false; reason: "unavailable" | "failed" };

/** Whether the accounts table exists yet (migration 0003). */
export async function accountsAvailable(supabase: SupabaseClient): Promise<Lookup<boolean>> {
  const { error } = await supabase.from("users").select("id").limit(1);
  if (!error) return { ok: true, value: true };
  if (isMissingSchema(error)) return { ok: true, value: false };
  console.error(`check accounts: ${error.message}`);
  return { ok: false, reason: "failed" };
}

/** A user by id (null when there is none, or the table is not there yet). */
export async function findUser(supabase: SupabaseClient, id: string): Promise<UserRow | null> {
  const { data, error } = await supabase.from("users").select(USER_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    if (!isMissingSchema(error)) console.error(`find user: ${error.message}`);
    return null;
  }
  return (data as UserRow | null) ?? null;
}
