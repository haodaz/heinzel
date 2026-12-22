// The sign-ups made on this device (kept in localStorage as a JSON list, newest last).

import { canSignUp } from "./courses";
import { slotById } from "./data";

export const SIGNUPS_KEY = "afterschool.signups";

export interface Signup {
  id: string;
  slotId: string;
  child: string;
  grade: number;
  /** When it was made, ISO 8601. */
  at: string;
}

/** The stored list; anything malformed is left out. */
export function parseSignups(value: string | null): Signup[] {
  if (value === null) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Signup =>
        typeof item === "object" &&
        item !== null &&
        typeof item.id === "string" &&
        typeof item.slotId === "string" &&
        typeof item.child === "string" &&
        typeof item.grade === "number" &&
        typeof item.at === "string",
    );
  } catch {
    return [];
  }
}

export function cleanChildName(name: string): string {
  return name.replaceAll(/\s+/g, " ").trim().slice(0, 30);
}

/** Adds a sign-up; refuses the same child in the same slot twice. */
export function addSignup(list: readonly Signup[], signup: Signup): Signup[] | null {
  const found = slotById(signup.slotId);
  if (found && !canSignUp(found.slot)) return null;
  const duplicate = list.some((item) => item.slotId === signup.slotId && item.child === signup.child);
  return duplicate ? null : [...list, signup];
}

/** The sign-ups as "my sign-ups" shows them: by weekday, then start time. */
export function sortSignups(list: readonly Signup[]): Signup[] {
  const key = (signup: Signup) => {
    const found = slotById(signup.slotId);
    return found ? `${found.slot.weekday}${found.slot.start}` : "9";
  };
  return [...list].sort((a, b) => key(a).localeCompare(key(b)));
}

/** Cancels the sign-up at a position of the list as shown. */
export function cancelSignup(list: readonly Signup[], index: number): Signup[] {
  return list.filter((_, position) => position !== index);
}
