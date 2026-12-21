// The read-receipt chase list: which parents of a class have not read a notice yet. The data only holds counts, so
// the demo picks seat numbers deterministically from the notice and class (the same people every time).

import { SURNAMES } from "./glossary";

export interface UnreadParent {
  /** The pupil's seat number in the class, from 1. */
  seat: number;
  surname: { zh: string; en: string };
}

/** FNV-1a: a small, stable string hash. */
export function stableHash(text: string): number {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** A seeded number sequence (mulberry32), so the shuffle is the same on every render. */
function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** The parents of a class who have not confirmed a notice, by seat number. */
export function unreadParents(noticeId: string, classCode: string, parents: number, unread: number): UnreadParent[] {
  const count = Math.max(0, Math.min(unread, parents));
  const next = sequence(stableHash(`${noticeId}:${classCode}`));
  const seats = Array.from({ length: parents }, (_, index) => index + 1);
  for (let index = seats.length - 1; index > 0; index--) {
    const other = Math.floor(next() * (index + 1));
    [seats[index], seats[other]] = [seats[other], seats[index]];
  }
  return seats
    .slice(0, count)
    .sort((a, b) => a - b)
    .map((seat) => {
      const [zh, en] = SURNAMES[stableHash(`${classCode}#${seat}`) % SURNAMES.length];
      return { seat, surname: { zh, en } };
    });
}

/** The seat number with two digits, as on a class list: 07. */
export function seatLabel(seat: number): string {
  return String(seat).padStart(2, "0");
}
