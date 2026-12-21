// When a request moves to another station between two polls, someone carries its card there.

import { isElfStation, stationForStatus, type ElfRole, type StationId } from "../office/stations";
import type { IntakeRequest } from "../types";

export interface Transfer {
  requestId: string;
  requestNumber: number;
  from: StationId;
  to: StationId;
  /** The elf who walks the card over, or null when nobody does (the card simply appears there). */
  carrier: ElfRole | null;
}

/**
 * The elf of the station the card leaves carries it to the next desk. Cards leaving the inbox (which has no elf)
 * are fetched by the elf of the station they go to; with no elf at either end, nobody carries it.
 */
export function carrierFor(from: StationId, to: StationId): ElfRole | null {
  if (isElfStation(from)) {
    return from;
  }
  return isElfStation(to) ? to : null;
}

/** The cards that changed station between the previous list and this one, oldest request first. */
export function planTransfers(previous: readonly IntakeRequest[], next: readonly IntakeRequest[]): Transfer[] {
  const before = new Map(previous.map((request) => [request.id, stationForStatus(request.status)]));
  const transfers: Transfer[] = [];
  for (const request of next) {
    const from = before.get(request.id);
    const to = stationForStatus(request.status);
    if (from !== undefined && from !== to) {
      transfers.push({
        requestId: request.id,
        requestNumber: request.requestNumber,
        from,
        to,
        carrier: carrierFor(from, to),
      });
    }
  }
  return transfers.sort((a, b) => a.requestNumber - b.requestNumber);
}

/** Requests that are new in this list (not in the previous one): their cards drop into the in-tray. */
export function arrivals(previous: readonly IntakeRequest[], next: readonly IntakeRequest[]): IntakeRequest[] {
  const known = new Set(previous.map((request) => request.id));
  return next.filter((request) => !known.has(request.id));
}
