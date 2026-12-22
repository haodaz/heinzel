import { z } from "zod";
import { MAX_CLIENT_MESSAGE } from "@/lib/clientLog";
import { jsonError, readJsonBody } from "@/lib/http.server";
import { clientIp, createLimiter } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/** At most 20 entries per IP in 10 minutes: enough to see a failure, too few to flood the log. */
export const clientLogLimiter = createLimiter(20, 10 * 60 * 1000);

const entrySchema = z.object({
  where: z.string().regex(/^[\w.:-]{1,40}$/),
  message: z.string().max(2000),
  userAgent: z.string().max(1000).optional(),
  ms: z.number().finite().min(0).max(24 * 60 * 60 * 1000),
});

/** One line in the server log, "[client] …", for a failure in a browser (the 3D world). Answers 204 and nothing else. */
export async function POST(request: Request) {
  const key = clientIp(request);
  if (!clientLogLimiter.allowed(key)) return jsonError("too_many_attempts", 429);
  clientLogLimiter.fail(key);
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = entrySchema.safeParse(body.value);
  if (!parsed.success) return jsonError("invalid_request", 400);
  const { where, message, ms } = parsed.data;
  const userAgent = (parsed.data.userAgent ?? request.headers.get("user-agent") ?? "").slice(0, 300);
  console.warn(
    `[client] ${JSON.stringify({ where, message: message.slice(0, MAX_CLIENT_MESSAGE), userAgent, ms: Math.round(ms) })}`,
  );
  return new Response(null, { status: 204 });
}
