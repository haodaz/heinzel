import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionFrom } from "@/lib/account.server";
import { callModel } from "@/lib/desk/model.server";
import { deskSystemPrompt } from "@/lib/desk/prompt";
import { deskDailyCap, deskQuota } from "@/lib/desk/quota.server";
import { rulesTurn, type DeskContext } from "@/lib/desk/rules";
import { deskTurnSchema, finishTicket } from "@/lib/desk/ticket";
import { parseFeedbackSource } from "@/lib/feedbackSource";
import { parseProjectParam } from "@/lib/projectPages";
import { jsonError, readJsonBody } from "@/lib/http.server";
import { LOCALES } from "@/lib/i18n/locale";
import { loadOwnerIntent } from "@/lib/ownerIntent.server";
import { clientIp } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .min(1)
    .max(40),
  locale: z.enum(LOCALES),
  from: z.string().max(2000).nullable().optional(),
  /** The product chosen on its project page (/desk?project=<id>); anything else is ignored. */
  project: z.string().max(40).nullable().optional(),
  attachments: z.array(z.string().max(255)).max(5).default([]),
});

/**
 * One turn of the receptionist at the request desk. Only for visitors past the gate (an account or the invite code);
 * counted against the daily caps before any model is called. The answer: what she says, the intent, and a ticket draft
 * (with who handles it and the release rule) once the request is actionable. Nothing is created here.
 */
export async function POST(request: Request) {
  const session = sessionFrom(request);
  if (session === null) return jsonError("unauthorized", 401);
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.value);
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") return jsonError("invalid_request", 400);

  const ip = clientIp(request);
  const verdict = deskQuota.take({ user: session.userId ?? `gate:${ip}`, ip, cap: deskDailyCap() });
  if (!verdict.ok) return jsonError("daily_limit", 429, { limit: verdict.reason });

  const { messages, locale, from, project, attachments } = parsed.data;
  const ctx: DeskContext = {
    locale,
    source: parseFeedbackSource(from ?? null),
    attachments,
    project: parseProjectParam(project),
    ownerIntent: loadOwnerIntent(),
  };
  const result = await callModel({
    task: "desk-turn",
    system: deskSystemPrompt(ctx, messages),
    messages,
    schema: deskTurnSchema,
    rules: () => rulesTurn(messages, ctx),
  });
  const turn = result.value;
  // an answer about 好大壮's intent never carries a ticket
  const ticket = turn.intent === "intent" ? null : turn.ticket;
  return NextResponse.json(
    {
      reply: turn.reply.trim() || rulesTurn(messages, ctx).reply,
      intent: turn.intent,
      ticket: ticket ? finishTicket(ticket, attachments) : null,
      provider: result.provider,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
