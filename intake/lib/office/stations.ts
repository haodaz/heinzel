// The night workshop: which station each request waits at, and which elf works there.

import type { IntakeRequest, RequestStatus } from "../types";

/** Every place in the workshop scene; positions come from public/office/scene.json. */
export const STATION_IDS = ["inbox", "triage", "fixer", "checker", "analyst", "reporter", "creator"] as const;
export type StationId = (typeof STATION_IDS)[number];

/** The five elves, one per working station (the inbox and the Product Creator's chair have none). */
export const ELF_ROLES = ["triage", "fixer", "checker", "analyst", "reporter"] as const;
export type ElfRole = (typeof ELF_ROLES)[number];

/**
 * The one status → station table. When the crew adds a status (e.g. checking → "checker",
 * analysing → "analyst"), add it to REQUEST_STATUSES and here; TypeScript insists on both.
 */
export const STATUS_STATIONS: Record<RequestStatus, StationId> = {
  new: "inbox",
  triaged: "triage",
  fixing: "fixer",
  in_progress: "fixer",
  checking: "checker",
  needs_you: "creator",
  done: "reporter",
};

/** Where a request sits; a status this build does not know yet waits at the inbox. */
export function stationForStatus(status: string): StationId {
  return Object.hasOwn(STATUS_STATIONS, status) ? STATUS_STATIONS[status as RequestStatus] : "inbox";
}

/** The stations whose cards keep an elf busy: the triage elf also fetches the new letters from the in-tray. */
export const ELF_WORK_STATIONS: Readonly<Record<ElfRole, readonly StationId[]>> = {
  triage: ["triage", "inbox"],
  fixer: ["fixer"],
  checker: ["checker"],
  analyst: ["analyst"],
  reporter: ["reporter"],
};

/** Whether an elf has work (and bounces at its desk), from the number of cards at each station. */
export function elfIsWorking(role: ElfRole, counts: Readonly<Partial<Record<StationId, number>>>): boolean {
  return ELF_WORK_STATIONS[role].some((station) => (counts[station] ?? 0) > 0);
}

export function isElfStation(station: StationId): station is ElfRole {
  return (ELF_ROLES as readonly string[]).includes(station);
}

/** How many cards of a stack are drawn at their own offset; the rest hide under the last one. */
export const MAX_STACK_OFFSETS = 3;

/**
 * The cards at each station, top of the stack first. The oldest request (lowest number) is on top:
 * it is the one the station's elf is working on now.
 */
export function cardsByStation(requests: readonly IntakeRequest[]): Record<StationId, IntakeRequest[]> {
  const stacks = Object.fromEntries(STATION_IDS.map((id) => [id, [] as IntakeRequest[]])) as Record<
    StationId,
    IntakeRequest[]
  >;
  for (const request of requests) {
    stacks[stationForStatus(request.status)].push(request);
  }
  for (const id of STATION_IDS) {
    stacks[id].sort((a, b) => a.requestNumber - b.requestNumber);
  }
  return stacks;
}

/** Where one card of a stack is drawn: a small offset per layer (in px) and its stacking order. */
export function stackPlacement(index: number, total: number): { dx: number; dy: number; z: number } {
  const layer = Math.min(index, MAX_STACK_OFFSETS - 1);
  return { dx: -layer * 4, dy: -layer * 4, z: total - index };
}
