// When the Product Creator is awake: at her desk (在岗) or asleep in the bedroom (瞑目中).
// Her hours: NEXT_PUBLIC_CREATOR_AWAKE="08:00-20:00 America/New_York" (the default; the zone is optional). At night
// she stays asleep unless she wakes herself up: NEXT_PUBLIC_CREATOR_AWAKE_UNTIL=<ISO time> keeps her awake until
// then (later set from her owner workspace). Both are read at build time.

export interface AwakeHours {
  /** Minutes after midnight when she wakes up. */
  start: number;
  /** Minutes after midnight when she goes to sleep; earlier than start means awake past midnight. */
  end: number;
  timeZone: string;
}

export const DEFAULT_AWAKE: AwakeHours = { start: 8 * 60, end: 20 * 60, timeZone: "America/New_York" };

const TIME = /^(\d{1,2}):(\d{2})$/;

function minutesOf(text: string): number | null {
  const match = TIME.exec(text);
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0)) {
    return null;
  }
  return hours * 60 + minutes;
}

function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Reads "HH:MM-HH:MM [Area/City]"; anything missing or wrong falls back to the default (08:00–20:00 New York). */
export function parseAwakeHours(value: string | undefined | null): AwakeHours {
  const text = value?.trim() ?? "";
  if (text === "") {
    return DEFAULT_AWAKE;
  }
  const [range, zone, ...rest] = text.split(/\s+/);
  const [from, to, ...extra] = range.split(/[-–]/);
  const start = minutesOf(from ?? "");
  const end = minutesOf(to ?? "");
  if (start === null || end === null || extra.length > 0 || rest.length > 0) {
    return DEFAULT_AWAKE;
  }
  const timeZone = zone ?? DEFAULT_AWAKE.timeZone;
  return isTimeZone(timeZone) ? { start, end: end % (24 * 60), timeZone } : DEFAULT_AWAKE;
}

/** Minutes after midnight of a moment in a time zone. */
export function minutesInZone(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return (read("hour") % 24) * 60 + read("minute");
}

/** Whether she is awake at this moment (start inclusive, end exclusive; equal times mean always awake). */
export function isCreatorAwake(now: Date, hours: AwakeHours = DEFAULT_AWAKE): boolean {
  const minutes = minutesInZone(now, hours.timeZone);
  if (hours.start === hours.end) {
    return true;
  }
  if (hours.start < hours.end) {
    return minutes >= hours.start && minutes < hours.end;
  }
  return minutes >= hours.start || minutes < hours.end;
}

/** Reads the manual "awake until" override: an ISO date-time with a date part, or null when missing or broken. */
export function parseAwakeUntil(value: string | undefined | null): Date | null {
  const text = value?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}T/.test(text)) return null;
  const at = new Date(text);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** Awake in her hours, or outside them while her manual "awake until" has not run out. */
export function creatorAwakeAt(now: Date, hours: AwakeHours = DEFAULT_AWAKE, until: Date | null = null): boolean {
  if (until !== null && now.getTime() < until.getTime()) return true;
  return isCreatorAwake(now, hours);
}

/** The hours this build uses (inlined by Next.js at build time). */
export const CREATOR_AWAKE_HOURS: AwakeHours = parseAwakeHours(process.env.NEXT_PUBLIC_CREATOR_AWAKE);
/** Her manual "awake until" (inlined at build time). */
export const CREATOR_AWAKE_UNTIL: Date | null = parseAwakeUntil(process.env.NEXT_PUBLIC_CREATOR_AWAKE_UNTIL);
