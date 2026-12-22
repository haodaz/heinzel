// A tiny error beacon from the browser to the server log (POST /api/client-log), so failures on colleagues' machines
// (the 3D world in China) show up in the Vercel logs. Only where it happened, the first 200 characters of the error,
// the browser's user agent and how long it took: no names, logins or request texts.

export const CLIENT_LOG_URL = "/api/client-log";
export const MAX_CLIENT_MESSAGE = 200;

export interface ClientLogEntry {
  where: string;
  message: string;
  userAgent: string;
  ms: number;
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return typeof error === "string" ? error : String(error);
}

/** The entry sent for an error (the message cut to 200 characters, the time rounded to whole milliseconds). */
export function clientLogEntry(where: string, error: unknown, ms: number): ClientLogEntry {
  return {
    where,
    message: messageOf(error).slice(0, MAX_CLIENT_MESSAGE),
    userAgent: typeof navigator === "undefined" ? "" : navigator.userAgent,
    ms: Math.max(0, Math.round(ms)),
  };
}

/** Sends the entry and forgets it: never throws, never waits (sendBeacon survives the page going away). */
export function reportClientError(where: string, error: unknown, ms: number): void {
  try {
    const body = JSON.stringify(clientLogEntry(where, error, ms));
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      if (navigator.sendBeacon(CLIENT_LOG_URL, new Blob([body], { type: "application/json" }))) return;
    }
    if (typeof fetch === "function") {
      fetch(CLIENT_LOG_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(
        () => undefined,
      );
    }
  } catch {
    // the beacon is best effort
  }
}
