import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import {
  clampStartingPopulation,
  clampResourceAbundance,
  clampWaterCoverage,
  clampWorldDimensions,
  createRandomWorldSeed,
  describeStartingArea,
  getWorldTerrainSummary,
  WORLD_SIZE_PRESETS
} from "../../src/ui/world-setup";

describe("world setup population selection", () => {
  it("clamps low and high values to the supported population range", () => {
    expect(clampStartingPopulation(0)).toBe(5);
    expect(clampStartingPopulation(5)).toBe(5);
    expect(clampStartingPopulation(30)).toBe(30);
    expect(clampStartingPopulation(100)).toBe(30);
  });

  it("rounds fractional values to a whole person", () => {
    expect(clampStartingPopulation(12.2)).toBe(12);
    expect(clampStartingPopulation(12.8)).toBe(13);
  });

  it("uses the default population for non-finite values", () => {
    expect(clampStartingPopulation(Number.NaN)).toBe(12);
    expect(clampStartingPopulation(Number.POSITIVE_INFINITY)).toBe(12);
  });
  it("offers tested map sizes from Small through Huge", () => {
    expect(WORLD_SIZE_PRESETS).toEqual([
      { id: "small", label: "SMALL · 64 × 48", width: 64, height: 48 },
      { id: "standard", label: "STANDARD · 128 × 96", width: 128, height: 96 },
      { id: "large", label: "LARGE · 192 × 144", width: 192, height: 144 },
      { id: "huge", label: "HUGE · 256 × 192", width: 256, height: 192 }
    ]);
  });

  it("offers custom map dimensions within the 65,536 tile budget", () => {
    expect(clampWorldDimensions(16, 16)).toEqual({ width: 16, height: 16 });
    expect(clampWorldDimensions(512, 512)).toEqual({ width: 256, height: 256 });
    const custom = clampWorldDimensions(500, 120);
    expect(custom.width * custom.height).toBeLessThanOrEqual(65_536);
    expect(custom.width).toBeGreaterThanOrEqual(16);
    expect(custom.height).toBeGreaterThanOrEqual(16);
  });

  it("clamps resource abundance and defaults invalid values", () => {
    expect(clampResourceAbundance(0)).toBe(0.15);
    expect(clampResourceAbundance(0.55)).toBe(0.55);
    expect(clampResourceAbundance(2)).toBe(1);
    expect(clampResourceAbundance(Number.NaN)).toBe(0.55);
  });

  it("generates a fresh seed in the reproducible numeric range for a new experiment", () => {
    const seed = createRandomWorldSeed(42);
    expect(Number.isSafeInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(1);
    expect(seed).toBeLessThanOrEqual(2_147_483_647);
    expect(seed).not.toBe(42);
  });

  it("clamps water coverage to the supported range and defaults invalid values", () => {
    expect(clampWaterCoverage(0)).toBe(0.25);
    expect(clampWaterCoverage(0.25)).toBe(0.25);
    expect(clampWaterCoverage(0.55)).toBe(0.55);
    expect(clampWaterCoverage(0.9)).toBe(0.55);
    expect(clampWaterCoverage(Number.NaN)).toBe(0.38);
  });

  it("summarizes land, water, forest and highland coverage from generated tiles", () => {
    const world = createWorld(20261128, { width: 64, height: 48 });
    for (const row of world.tiles) {
      for (const tile of row) {
        tile.terrain = "grassland";
        tile.waterKind = "none";
        tile.walkable = true;
      }
    }
    for (let x = 0; x < 16; x += 1) {
      const ocean = world.tiles[0]?.[x];
      if (ocean) {
        ocean.terrain = "water";
        ocean.waterKind = "ocean";
        ocean.walkable = false;
      }
      const lake = world.tiles[0]?.[x + 16];
      if (lake) {
        lake.terrain = "water";
        lake.waterKind = "freshwater";
        lake.walkable = false;
      }
      const river = world.tiles[0]?.[x + 32];
      if (river) {
        river.terrain = "river";
        river.waterKind = "freshwater";
        river.walkable = false;
      }
      const forest = world.tiles[1]?.[x];
      if (forest) forest.terrain = "forest";
      const hill = world.tiles[2]?.[x];
      if (hill) {
        hill.terrain = "hill";
        hill.elevation = 0.82;
      }
    }

    const summary = getWorldTerrainSummary(world);
    expect(summary.landPercent + summary.waterPercent).toBe(100);
    expect(summary.oceanPercent).toBeGreaterThan(0);
    expect(summary.freshwaterPercent).toBeGreaterThan(0);
    expect(summary.forestPercent).toBeGreaterThan(0);
    expect(summary.highlandPercent).toBeGreaterThan(0);
    expect(summary.riverPercent).toBeGreaterThan(0);
    expect(summary.riverPercent).toBeLessThanOrEqual(summary.freshwaterPercent);
  });

  it("describes a selected start area using nearby resources and freshwater distance", () => {
    const world = createWorld(20261128, { width: 64, height: 48 });
    const start = { x: Math.floor(world.width / 2), y: Math.floor(world.height / 2) };
    const description = describeStartingArea(world, start);

    expect(description).toMatch(/resource patches within 8 tiles/);
    expect(description).toMatch(/freshwater (\d+ tiles away|no freshwater found)/);
  });
});
