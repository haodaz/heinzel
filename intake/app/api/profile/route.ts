import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionFrom } from "@/lib/account.server";
import { isMissingSchema, jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";
import { ABOUT_MAX, NOTIFY_GROUPS, cleanAbout, sanitizePrefs } from "@/lib/profile";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** The member number: how many accounts were made up to and including this one (null when unknown). */
async function memberNumber(supabase: NonNullable<ReturnType<typeof tryGetSupabase>>, createdAt: string | null): Promise<number | null> {
  if (!createdAt) return null;
  try {
    const { count, error } = (await supabase.from("users").select("id", { count: "exact", head: true }).lte("created_at", createdAt)) as {
      count?: number | null;
      error: { message: string } | null;
    };
    return error || typeof count !== "number" ? null : count;
  } catch {
    return null;
  }
}

/**
 * The signed-in visitor's profile (users.about, users.prefs, migration 0009) and member number. Before the
 * migration, or without an account, { profile: null, stored: "device" }: the page keeps the profile on the device.
 */
export async function GET(request: Request) {
  const session = sessionFrom(request);
  if (!session?.userId) return NextResponse.json({ profile: null, stored: "device", member: null }, { headers: NO_STORE });
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const { data, error } = await supabase.from("users").select("about, prefs, created_at").eq("id", session.userId).maybeSingle();
  if (isMissingSchema(error)) {
    const plain = await supabase.from("users").select("created_at").eq("id", session.userId).maybeSingle();
    const createdAt = (plain.data as { created_at?: string } | null)?.created_at ?? null;
    return NextResponse.json({ profile: null, stored: "device", member: await memberNumber(supabase, createdAt) }, { headers: NO_STORE });
  }
  if (error) {
    logDbError("load profile", error);
    return jsonError("load_failed", 500);
  }
  const row = data as { about?: string | null; prefs?: unknown; created_at?: string } | null;
  if (!row) return jsonError("not_found", 404);
  return NextResponse.json(
    {
      profile: { about: cleanAbout(row.about), prefs: sanitizePrefs(row.prefs) },
      stored: "account",
      member: await memberNumber(supabase, row.created_at ?? null),
    },
    { headers: NO_STORE },
  );
}

const patchSchema = z
  .object({
    about: z.string().max(ABOUT_MAX * 4).optional(),
    prefs: z
      .object({
        notify: z.object(Object.fromEntries(NOTIFY_GROUPS.map((group) => [group, z.boolean()]))).partial().optional(),
        locale: z.enum(["zh", "en"]).optional(),
      })
      .optional(),
  })
  .refine((value) => value.about !== undefined || value.prefs !== undefined);

/** Saves "about you" and the preferences (auto-saved by the page). Before migration 0009: { stored: "device" }. */
export async function PATCH(request: Request) {
  const session = sessionFrom(request);
  if (!session?.userId) return jsonError("not_signed_in", 401);
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = patchSchema.safeParse(body.value);
  if (!parsed.success) return jsonError("invalid_request", 400);
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const row: Record<string, unknown> = {};
  if (parsed.data.about !== undefined) row.about = cleanAbout(parsed.data.about);
  if (parsed.data.prefs !== undefined) row.prefs = sanitizePrefs(parsed.data.prefs);
  const { error } = await supabase.from("users").update(row).eq("id", session.userId);
  if (isMissingSchema(error)) return NextResponse.json({ ok: true, stored: "device" });
  if (error) {
    logDbError("save profile", error);
    return jsonError("save_failed", 500);
  }
  return NextResponse.json({ ok: true, stored: "account" });
}
