import { describe, expect, it } from "vitest";
import {
  ELF_ROLES,
  ELF_WORK_STATIONS,
  elfIsWorking,
  MAX_STACK_OFFSETS,
  STATION_IDS,
  STATUS_STATIONS,
  cardsByStation,
  isElfStation,
  stackPlacement,
  stationForStatus,
} from "@/lib/office/stations";
import { REQUEST_STATUSES, type IntakeRequest, type RequestStatus } from "@/lib/types";

function request(requestNumber: number, status: RequestStatus): IntakeRequest {
  return {
    id: `r${requestNumber}`,
    requestNumber,
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:00Z",
    sender: "Ada",
    text: "text",
    language: "en",
    status,
    attachments: [],
  };
}

describe("status → station mapping", () => {
  it("puts each status at its station", () => {
    expect(STATUS_STATIONS).toEqual({
      new: "inbox",
      triaged: "triage",
      fixing: "fixer",
      in_progress: "fixer",
      checking: "checker",
      needs_you: "creator",
      done: "reporter",
    });
  });

  it("maps every known status to a real station", () => {
    for (const status of REQUEST_STATUSES) {
      expect(STATION_IDS).toContain(stationForStatus(status));
    }
  });

  it("waits at the inbox with a status this build does not know yet", () => {
    expect(stationForStatus("analysing")).toBe("inbox");
    expect(stationForStatus("toString")).toBe("inbox");
  });

  it("keeps each elf working while its station has cards, and the triage elf while the in-tray has letters", () => {
    expect(elfIsWorking("fixer", { fixer: 1 })).toBe(true);
    expect(elfIsWorking("fixer", { inbox: 3, triage: 2 })).toBe(false);
    expect(elfIsWorking("triage", { inbox: 1 })).toBe(true);
    expect(elfIsWorking("triage", { triage: 2 })).toBe(true);
    expect(elfIsWorking("triage", { fixer: 4, creator: 1 })).toBe(false);
    expect(ELF_ROLES.every((role) => ELF_WORK_STATIONS[role].includes(role))).toBe(true);
  });

  it("knows which stations have an elf", () => {
    expect(ELF_ROLES.every(isElfStation)).toBe(true);
    expect(isElfStation("inbox")).toBe(false);
    expect(isElfStation("creator")).toBe(false);
  });
});

describe("card stacking", () => {
  it("groups cards by station with the oldest request on top", () => {
    const stacks = cardsByStation([
      request(9, "in_progress"),
      request(3, "in_progress"),
      request(5, "new"),
      request(4, "in_progress"),
      request(1, "done"),
    ]);
    expect(stacks.fixer.map((card) => card.requestNumber)).toEqual([3, 4, 9]);
    expect(stacks.inbox.map((card) => card.requestNumber)).toEqual([5]);
    expect(stacks.reporter.map((card) => card.requestNumber)).toEqual([1]);
    expect(stacks.triage).toEqual([]);
    expect(Object.keys(stacks).sort()).toEqual([...STATION_IDS].sort());
  });

  it("offsets each card slightly and keeps the top card in front", () => {
    const total = 5;
    const placements = Array.from({ length: total }, (_, index) => stackPlacement(index, total));
    expect(placements[0]).toEqual({ dx: -0, dy: -0, z: 5 });
    expect(placements[1]).toEqual({ dx: -4, dy: -4, z: 4 });
    expect(placements.map((p) => p.z)).toEqual([5, 4, 3, 2, 1]);
    // Deeper cards hide under the last visible layer instead of drifting away.
    expect(placements[MAX_STACK_OFFSETS - 1].dx).toBe(placements[total - 1].dx);
  });
});
