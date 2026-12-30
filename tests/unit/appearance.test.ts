import { describe, expect, it } from "vitest";
import { getAgentAppearance, getBuildingAppearance } from "../../src/render/appearance";

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

describe("deterministic world-art palettes", () => {
  it("returns the same organism appearance for the same stable ID", () => {
    expect(getAgentAppearance("villager-17")).toEqual(getAgentAppearance("villager-17"));
  });

  it("varies soft organism colours and silhouettes without human-specific features", () => {
    const appearances = Array.from({ length: 12 }, (_, index) => getAgentAppearance("villager-" + (index + 1)));
    expect(new Set(appearances.map((appearance) => appearance.bodyColour)).size).toBeGreaterThan(1);
    expect(new Set(appearances.map((appearance) => appearance.shape)).size).toBeGreaterThan(1);
    for (const appearance of appearances) {
      expect(appearance.bodyColour).toMatch(HEX_COLOUR);
      expect(appearance.accentColour).toMatch(HEX_COLOUR);
      expect(["round", "oval", "drop"]).toContain(appearance.shape);
    }
  });

  it("returns stable but varied roof and wall colours for different homes", () => {
    const homes = ["home-a", "home-b", "home-c", "home-d", "home-e"].map(getBuildingAppearance);
    expect(getBuildingAppearance("home-a")).toEqual(getBuildingAppearance("home-a"));
    expect(new Set(homes.map((appearance) => appearance.roof)).size).toBeGreaterThan(1);
    expect(new Set(homes.map((appearance) => appearance.style)).size).toBeGreaterThan(1);
    for (const appearance of homes) {
      for (const colour of [appearance.roof, appearance.roofLight, appearance.roofShadow, appearance.wall, appearance.wallShadow, appearance.timber, appearance.timberLight, appearance.door, appearance.chimney]) {
        expect(colour).toMatch(HEX_COLOUR);
      }
    }
  });
});
