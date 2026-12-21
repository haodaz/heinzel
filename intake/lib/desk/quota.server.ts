import "server-only";
// Guardrails for the request desk's model calls: per visitor 40 messages a day, per IP 120, and a global cap for the
// whole site (DESK_DAILY_CAP, default 1000). Counted per UTC day in memory: enough for one server process; on a
// serverless host each instance counts on its own, so the caps are upper bounds per instance.

export const DESK_PER_USER = 40;
export const DESK_PER_IP = 120;
export const DEFAULT_DESK_DAILY_CAP = 1000;

export type QuotaVerdict = { ok: true } | { ok: false; reason: "user" | "ip" | "global" };

/** The global daily cap from the environment (a positive whole number), or the default. */
export function deskDailyCap(env: Readonly<Record<string, string | undefined>> = process.env): number {
  const value = Number(env.DESK_DAILY_CAP);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_DESK_DAILY_CAP;
}

export interface DeskQuota {
  /** Counts one message for the visitor and the IP if every cap allows it. */
  take: (input: { user: string; ip: string; cap: number; now?: number }) => QuotaVerdict;
}

export function createDeskQuota(perUser = DESK_PER_USER, perIp = DESK_PER_IP): DeskQuota {
  let day = "";
  let total = 0;
  const users = new Map<string, number>();
  const ips = new Map<string, number>();
  return {
    take({ user, ip, cap, now = Date.now() }) {
      const today = new Date(now).toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        total = 0;
        users.clear();
        ips.clear();
      }
      if (total >= cap) return { ok: false, reason: "global" };
      if ((users.get(user) ?? 0) >= perUser) return { ok: false, reason: "user" };
      if ((ips.get(ip) ?? 0) >= perIp) return { ok: false, reason: "ip" };
      total++;
      users.set(user, (users.get(user) ?? 0) + 1);
      ips.set(ip, (ips.get(ip) ?? 0) + 1);
      return { ok: true };
    },
  };
}

/** The process-wide counters the desk route uses. */
export const deskQuota = createDeskQuota();
