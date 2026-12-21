// The human-readable run log: one line per event in crew/logs/<night>.log (and on stdout).

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export interface RunLog {
  line(agent: string, request: string, what: string, costSoFar: number): void;
  readonly path: string | null;
}

export function formatLine(at: Date, agent: string, request: string, what: string, costSoFar: number): string {
  const time = at.toISOString().replace("T", " ").slice(0, 19);
  return `${time}Z  ${agent.padEnd(10)} ${request.padEnd(8)} ${what.replace(/\s+/g, " ").trim()}  [$${costSoFar.toFixed(4)}]`;
}

export function fileLog(dir: string, night: string, { echo = true }: { echo?: boolean } = {}): RunLog {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `${night}.log`);
  return {
    path,
    line(agent, request, what, costSoFar) {
      const text = formatLine(new Date(), agent, request, what, costSoFar);
      appendFileSync(path, `${text}\n`);
      if (echo) console.log(text);
    },
  };
}

/** For tests: keeps lines in memory. */
export function memoryLog(): RunLog & { lines: string[] } {
  const lines: string[] = [];
  return {
    path: null,
    lines,
    line(agent, request, what, costSoFar) {
      lines.push(formatLine(new Date(), agent, request, what, costSoFar));
    },
  };
}

export function hz(requestNumber: number | null | undefined): string {
  return requestNumber ? `HZ-${String(requestNumber).padStart(4, "0")}` : "-";
}
