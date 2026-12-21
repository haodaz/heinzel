import { describe, expect, it } from "vitest";
import type { IntakeRequest, RequestStatus } from "@/lib/types";
import { arrivals, carrierFor, planTransfers } from "@/lib/world/transfers";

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

describe("card transfers", () => {
  it("lets the elf of the station a card leaves carry it", () => {
    expect(carrierFor("triage", "fixer")).toBe("triage");
    expect(carrierFor("fixer", "creator")).toBe("fixer");
  });

  it("lets the receiving elf fetch cards from the inbox, and nobody carry when neither end has an elf", () => {
    expect(carrierFor("inbox", "triage")).toBe("triage");
    expect(carrierFor("inbox", "creator")).toBeNull();
  });

  it("lists only the cards that changed station, oldest first", () => {
    const before = [request(3, "triaged"), request(1, "new"), request(2, "in_progress")];
    const after = [request(3, "in_progress"), request(1, "triaged"), request(2, "in_progress"), request(4, "new")];
    expect(planTransfers(before, after)).toEqual([
      { requestId: "r1", requestNumber: 1, from: "inbox", to: "triage", carrier: "triage" },
      { requestId: "r3", requestNumber: 3, from: "triage", to: "fixer", carrier: "triage" },
    ]);
  });

  it("finds the new arrivals", () => {
    expect(arrivals([request(1, "new")], [request(1, "new"), request(2, "new")]).map((r) => r.id)).toEqual(["r2"]);
    expect(arrivals([], [])).toEqual([]);
  });
});
