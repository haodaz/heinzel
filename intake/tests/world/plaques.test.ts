import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CREATOR_SHEETS, CREATURE_SHEETS, creatorPortraitUrl, creatureSheetBase, portraitFor } from "@/lib/world/manifest";
import { NPC_NAMES, PLAQUE_HEIGHT, ZONE_ICONS, ZONE_NPCS, plaqueSpot, plaqueTip, zoneIcon } from "@/lib/world/plaques";
import { CREATURE_IDS } from "@/lib/world/creatures";
import { HALL_CREW_POSTS, HALL_SIGNS } from "@/lib/world/rooms/hall";
import { PIXEL_ICONS } from "@/lib/ui/pixelIcons";

const POSTS = { ...HALL_CREW_POSTS, creator: { x: 8, z: -2.2 } };

describe("zone plaques instead of floating text", () => {
  it("gives every hall zone a pixel icon from the shared set, the asked-for ones included", () => {
    for (const sign of HALL_SIGNS) expect(PIXEL_ICONS[zoneIcon(sign.id)], sign.id).toBeTruthy();
    expect(ZONE_ICONS).toMatchObject({ report: "quill", inspection: "magnifier", workbench: "gear", reception: "envelope", analysis: "chart", pantry: "teapot", bedroom: "bed" });
    expect(zoneIcon("press")).toBe("door");
  });

  it("hangs each crew zone's plaque right beside its NPC", () => {
    for (const sign of HALL_SIGNS) {
      const npc = ZONE_NPCS[sign.id];
      if (!npc) continue;
      const at = plaqueSpot(sign, POSTS);
      expect(Math.hypot(at.x - POSTS[npc].x, at.z - POSTS[npc].z), sign.id).toBeLessThan(1);
      expect(at.y).toBe(PLAQUE_HEIGHT);
    }
  });

  it("puts the zone's name and one line in the tooltip, in one language", () => {
    const sign = HALL_SIGNS.find((s) => s.id === "report");
    expect(sign && plaqueTip(sign, "zh").title).toBe("晨报编辑部");
    expect(sign && plaqueTip(sign, "en").line.length).toBeGreaterThan(5);
    expect(NPC_NAMES.creator.zh).toBe("好大壮");
  });
});

describe("the new art", () => {
  it("has the creature sheets, 好大壮's sheets and her two portraits", () => {
    for (const id of CREATURE_IDS) {
      for (const ext of [".png", ".json"]) expect(existsSync(`public${creatureSheetBase(id)}${ext}`), id).toBe(true);
    }
    expect(Object.keys(CREATURE_SHEETS).sort()).toEqual([...CREATURE_IDS].sort());
    for (const base of Object.values(CREATOR_SHEETS)) expect(existsSync(`public${base}.json`)).toBe(true);
    expect(existsSync(`public${creatorPortraitUrl(true)}`)).toBe(true);
    expect(existsSync(`public${creatorPortraitUrl(false)}`)).toBe(true);
    expect(portraitFor("creator", false)).toBe("/world/portraits/creator-asleep.png");
    expect(portraitFor("fixer", false)).toBe("/world/portraits/fixer.png");
  });
});
