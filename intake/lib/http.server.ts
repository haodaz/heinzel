import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "./supabase.server";

export const MAX_JSON_CHARS = 64 * 1024;

export type JsonBody = { ok: true; value: unknown } | { ok: false; response: NextResponse };

export function jsonError(error: string, status: number, extra: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ error, ...extra }, { status });
}

/** Reads a JSON body of at most MAX_JSON_CHARS characters. */
export async function readJsonBody(request: Request): Promise<JsonBody> {
  const text = await request.text();
  if (text.length > MAX_JSON_CHARS) {
    return { ok: false, response: jsonError("too_large", 413) };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: jsonError("bad_request", 400) };
  }
}

/** The server Supabase client, or null (logged) when the environment is incomplete. */
export function tryGetSupabase(): SupabaseClient | null {
  try {
    return getSupabase();
  } catch (error) {
    console.error(error);
    return null;
  }
}

export function logDbError(context: string, error: { message: string } | null): void {
  console.error(`${context}: ${error?.message ?? "no data returned"}`);
}
