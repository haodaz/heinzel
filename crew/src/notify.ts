// Notifications for requesters (table `notifications`, migration 0006): one row whenever a request changes in a way
// its requester cares about. Ids are derived from a key (request, event, try), so writing the same notification
// again after a restart is a no-op: nothing is sent twice.

import { createHash } from "node:crypto";
import { hz } from "./log.ts";
import type { CrewRequest } from "./types.ts";

export const NOTICE_KINDS = ["question", "fixing", "preview", "released", "needs_owner", "failed", "answered", "reverted"] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

export interface Notice {
  id: string;
  userId: string | null;
  requestId: string;
  kind: NoticeKind;
  titleZh: string;
  titleEn: string;
  bodyZh: string;
  bodyEn: string;
  link: string | null;
  createdAt: string;
}

/** A stable UUID (version 5 layout) from a key. */
export function noticeId(key: string): string {
  const h = createHash("sha256").update(`heinzel-notice:${key}`).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export interface NoticeInput {
  /** What makes this event unique for the request, e.g. "fixing:1" or "released". */
  key: string;
  /** Free text for the body (a question, a reason, an answer). */
  detail?: string;
  link?: string | null;
}

/** The bilingual title and body for each kind. */
export function buildNotice(kind: NoticeKind, request: CrewRequest, input: NoticeInput, now = new Date()): Notice {
  const n = hz(request.requestNumber);
  const d = input.detail?.trim() ?? "";
  const texts: Record<NoticeKind, [string, string, string, string]> = {
    question: [`${n} 需要你补充一点信息`, `${n}: a question for you`, d || "夜班想多了解一点，请在需求下面回复。", d || "The crew needs a little more; please answer under your request."],
    fixing: [`${n} 开始修了`, `${n}: the fix has started`, "夜班的 Claude Code 正在修改，修好后会先检查。", "The crew's Claude Code is working on it; it is checked before anything goes out."],
    preview: [
      `${n} 可以预览了，等好大壮看过再上线`,
      `${n}: preview ready, going live after 好大壮 approves`,
      `检查都通过了。这个要等好大壮看过再上线${d ? `（${d}）` : ""}。`,
      `All checks passed. This one goes live once 好大壮 has looked at it${d ? ` (${d})` : ""}.`,
    ],
    released: [`${n} 已经上线`, `${n} is live`, "这个小修检查都通过了，已经直接上线。", "This small fix passed every check and is live now."],
    needs_owner: [`${n} 已交给好大壮`, `${n} is with 好大壮`, d || "这件事要好大壮来决定，她看过后会回复。", d || "好大壮 decides this one; she will get back to you."],
    failed: [`${n} 今晚没修好`, `${n}: not fixed tonight`, `夜班试了两次都没通过检查，已交给好大壮。${d ? `原因：${d}` : ""}`, `The crew tried twice and the checks did not pass; it is with 好大壮 now.${d ? ` Why: ${d}` : ""}`],
    answered: [`${n} 有回复了`, `${n} has an answer`, d || "好大壮回复了你的需求。", d || "好大壮 answered your request."],
    reverted: [
      `${n} 已撤回上线`,
      `${n} was taken back`,
      `上线后 SonarQube 复查没通过，改动已撤回，等好大壮处理。${d ? `原因：${d}` : ""}`,
      `After going live, SonarQube's check on main failed, so the change was taken back for 好大壮.${d ? ` Why: ${d}` : ""}`,
    ],
  };
  const [titleZh, titleEn, bodyZh, bodyEn] = texts[kind];
  const link = input.link && input.link.startsWith("https://") ? input.link : null;
  return {
    id: noticeId(`${request.id}:${input.key}`),
    userId: request.userId ?? null,
    requestId: request.id,
    kind,
    titleZh: cut(titleZh, 200),
    titleEn: cut(titleEn, 200),
    bodyZh: cut(bodyZh, 2000),
    bodyEn: cut(bodyEn, 2000),
    link,
    createdAt: now.toISOString(),
  };
}
