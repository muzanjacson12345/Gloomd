import { describe, expect, it } from "vitest";
import { getAgentAppearance, getBuildingAppearance } from "../../src/render/appearance";

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

describe("deterministic world-art palettes", () => {
  it("returns the same villager appearance for the same stable ID", () => {
    expect(getAgentAppearance("villager-17")).toEqual(getAgentAppearance("villager-17"));
  });

  it("gives different villagers a varied clothing and hair palette", () => {
    const appearances = ["villager-1", "villager-2", "villager-3", "villager-4", "villager-5", "villager-6"]
      .map(getAgentAppearance);
    expect(new Set(appearances.map((appearance) => appearance.tunic)).size).toBeGreaterThan(1);
    expect(new Set(appearances.map((appearance) => appearance.hair)).size).toBeGreaterThan(1);
    for (const appearance of appearances) {
      for (const colour of [appearance.skin, appearance.hair, appearance.tunic, appearance.trim, appearance.trousers, appearance.shoes, appearance.pack]) {
        expect(colour).toMatch(HEX_COLOUR);
      }
    }
    expect(new Set(appearances.map((appearance) => appearance.hairStyle)).size).toBeGreaterThan(1);
  });

  it("returns stable but varied roof and wall colours for different homes", () => {
    const homes = ["home-a", "home-b", "home-c", "home-d", "home-e"]
      .map(getBuildingAppearance);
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
