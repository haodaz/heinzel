import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readGateConfig } from "./env";
import { isMissingSchema } from "./http.server";
import { createLimiter } from "./rateLimit";
import { SESSION_COOKIE, readSession, type Session } from "./session";

/** An account as the app uses it: `name` is the display name; `login` is only for signing in (never shown to others). */
export interface UserRow {
  id: string;
  name: string;
  login: string;
  look: string | null;
}

export interface UserWithSecret extends UserRow {
  password_hash: string;
  password_salt: string;
}

/** The user columns before migration 0004 (the name is both the login and the display name). */
export const USER_COLUMNS = "id, name, look";
/** The user columns with migration 0004's login and display name. */
export const USER_COLUMNS_WITH_LOGIN = `${USER_COLUMNS}, login, display_name`;

interface RawUser {
  id: string;
  name: string;
  look: string | null;
  login?: string | null;
  display_name?: string | null;
}

/** A users row in either shape, as the app uses it. */
export function toUser<T extends RawUser>(row: T): UserRow & Omit<T, keyof RawUser> {
  const { login, display_name: displayName, ...rest } = row;
  return { ...rest, name: displayName ?? row.name, login: login ?? row.name.toLowerCase() } as unknown as UserRow &
    Omit<T, keyof RawUser>;
}

/** Whether the users table has migration 0004's login column. */
export async function loginsAvailable(supabase: SupabaseClient): Promise<boolean> {
  const { error } = await supabase.from("users").select("login").limit(1);
  if (error && !isMissingSchema(error)) console.error(`check logins: ${error.message}`);
  return !error;
}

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
  const find = (columns: string) => supabase.from("users").select(columns).eq("id", id).maybeSingle();
  let { data, error } = await find(USER_COLUMNS_WITH_LOGIN);
  if (isMissingSchema(error)) ({ data, error } = await find(USER_COLUMNS));
  if (error) {
    if (!isMissingSchema(error)) console.error(`find user: ${error.message}`);
    return null;
  }
  return data ? toUser(data as unknown as RawUser) : null;
}
