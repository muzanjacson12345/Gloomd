import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { CROP_GROWTH_TICKS } from "../../src/core/farming";
import type { Agent } from "../../src/core/types";
import { buildWorldObjectSummary } from "../../src/ui/world-inspector";
import {
  createDelayedWorldHover,
  getWorldHoverPosition,
  WORLD_HOVER_DELAY_MS
} from "../../src/ui/world-hover";

function makeAgent(id: string, homeId: string | null, currentGoal: Agent["currentGoal"] = "wait"): Agent {
  return {
    id,
    name: id,
    ageYears: 28,
    x: 2,
    y: 2,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 10, thirst: 10, energy: 90, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "generalist",
    currentGoal,
    perceptionRadius: 8,
    alive: true,
    homeId,
    buildingId: null,
    parentIds: [],
    childIds: [],
    partnerId: null,
    householdId: null
  };
}

describe("world object hover summaries", () => {
  it("builds farm growth, crop, soil and worksite details from current world data", () => {
    const world = createWorld(701, { width: 24, height: 24 });
    world.farmPlots = [{
      id: "field-1",
      x: 4,
      y: 5,
      stage: "growing",
      growthProgress: CROP_GROWTH_TICKS / 2,
      lastTendedTick: 0,
      soilMoisture: 0.72,
      soilFertility: 0.84,
      cropType: "grain"
    }];
    world.workReservations = [{
      id: "field-reservation",
      agentId: "farmer",
      kind: "farm_plot",
      targetId: "field-1",
      x: 4,
      y: 5,
      reason: "tend a growing field"
    }];
    world.agents = [makeAgent("farmer", null, "tend_crop")];

    const summary = buildWorldObjectSummary(world, { kind: "farm_plot", id: "field-1" });

    expect(summary).toMatchObject({ title: "Farm plot", kind: "farm_plot" });
    expect(summary?.rows).toEqual(expect.arrayContaining([
      { label: "CROP STAGE", value: "GROWING" },
      { label: "CROP TYPE", value: "GRAIN" },
      { label: "GROWTH", value: "50%" },
      { label: "SOIL MOISTURE", value: "72%" },
      { label: "SOIL FERTILITY", value: "84%" },
      { label: "WORKSITE", value: "IN USE · farmer" }
    ]));
  });

  it("builds resource quantity, recovery and active worksite information", () => {
    const world = createWorld(702, { width: 24, height: 24 });
    world.resources.push({
      id: "wood-1",
      kind: "wood",
      x: 5,
      y: 6,
      quantity: 2,
      maxQuantity: 5,
      regrowEveryTicks: 120,
      nextRegrowTick: 80,
      forestRegrowth: true,
      forestGrowthStage: "mature"
    });
    world.tick = 20;
    world.agents = [makeAgent("hauler", null, "gather_wood")];
    world.workReservations = [{
      id: "wood-reservation",
      agentId: "hauler",
      kind: "resource",
      targetId: "wood-1",
      x: 5,
      y: 6
    }];

    const summary = buildWorldObjectSummary(world, { kind: "resource", id: "wood-1" });

    expect(summary?.rows).toEqual(expect.arrayContaining([
      { label: "REMAINING", value: "2 / 5" },
      { label: "STATUS", value: "AVAILABLE" },
      { label: "RECOVERY", value: "60 WORLD MIN" },
      { label: "WORKSITE", value: "IN USE · hauler" }
    ]));
  });

  it("shows building construction, occupancy, capacity and sleeping residents", () => {
    const world = createWorld(703, { width: 24, height: 24 });
    world.buildings.push({
      id: "home",
      kind: "shelter",
      x: 6,
      y: 6,
      status: "complete",
      workDone: 12,
      workRequired: 12,
      builderId: "builder",
      capacity: 2,
      dependentCapacity: 1
    });
    const residentA = makeAgent("resident-a", "home", "sleep");
    const residentB = makeAgent("resident-b", "home", "rest");
    const residentChild = makeAgent("resident-child", "home", "wait");
    residentChild.ageYears = 8;
    world.agents = [residentA, residentB, residentChild, makeAgent("resident-c", null)];

    const summary = buildWorldObjectSummary(world, { kind: "building", id: "home" });

    expect(summary?.rows).toEqual(expect.arrayContaining([
      { label: "STATUS", value: "COMPLETE" },
      { label: "BUILD PROGRESS", value: "100%" },
      { label: "ADULTS", value: "2 / 2 · resident-a, resident-b" },
      { label: "DEPENDANTS", value: "1 / 1 · resident-child" },
      { label: "SLEEPING", value: "1" }
    ]));
  });

  it("shows stockpile quantities against the actual storage capacity", () => {
    const world = createWorld(704, { width: 24, height: 24 });
    world.stockpile.capacityPerResource = 40;
    world.stockpile.inventory = { food: 12, fish: 3, wood: 8, stone: 4 };

    const summary = buildWorldObjectSummary(world, { kind: "stockpile" });

    expect(summary?.rows).toEqual(expect.arrayContaining([
      { label: "FOOD", value: "12 / 40" },
      { label: "FISH", value: "3 / 40" },
      { label: "WOOD", value: "8 / 40" },
      { label: "STONE", value: "4 / 40" }
    ]));
  });

  it("does not create a hover summary for ordinary terrain or a missing object", () => {
    const world = createWorld(705, { width: 24, height: 24 });
    expect(buildWorldObjectSummary(world, { kind: "tile", x: 2, y: 2 })).toBeNull();
    expect(buildWorldObjectSummary(world, { kind: "building", id: "missing" })).toBeNull();
  });
});

describe("delayed world hover timing", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows an object only after the full 550 ms delay", () => {
    const shown: string[] = [];
    const hover = createDelayedWorldHover<string>({
      onShow(value) { shown.push(value); },
      onMove() {},
      onHide() {}
    });
    hover.schedule("farm:field-1", { x: 10, y: 20 }, () => "Farm");

    vi.advanceTimersByTime(WORLD_HOVER_DELAY_MS - 1);
    expect(shown).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(shown).toEqual(["Farm"]);
  });

  it("does not restart the delay when the pointer moves within the same object", () => {
    const shown: Array<{ value: string; point: { x: number; y: number } }> = [];
    const hover = createDelayedWorldHover<string>({
      onShow(value, point) { shown.push({ value, point }); },
      onMove() {},
      onHide() {}
    });
    hover.schedule("farm:field-1", { x: 10, y: 20 }, () => "Farm");
    vi.advanceTimersByTime(400);
    hover.schedule("farm:field-1", { x: 14, y: 24 }, () => "Farm");

    vi.advanceTimersByTime(150);
    expect(shown).toEqual([{ value: "Farm", point: { x: 14, y: 24 } }]);
  });

  it("resets the delay when the pointer moves to a different object", () => {
    const shown: string[] = [];
    const hover = createDelayedWorldHover<string>({
      onShow(value) { shown.push(value); },
      onMove() {},
      onHide() {}
    });
    hover.schedule("farm:field-1", { x: 10, y: 20 }, () => "Farm");
    vi.advanceTimersByTime(400);
    hover.schedule("building:home", { x: 20, y: 30 }, () => "House");
    vi.advanceTimersByTime(WORLD_HOVER_DELAY_MS - 1);
    expect(shown).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(shown).toEqual(["House"]);
  });

  it("cancels pending display when the pointer leaves or begins a drag", () => {
    const shown: string[] = [];
    const hidden: number[] = [];
    const hover = createDelayedWorldHover<string>({
      onShow(value) { shown.push(value); },
      onMove() {},
      onHide() { hidden.push(1); }
    });
    hover.schedule("resource:wood-1", { x: 10, y: 20 }, () => "Wood");
    hover.cancel();
    vi.advanceTimersByTime(WORLD_HOVER_DELAY_MS);
    expect(shown).toEqual([]);
    expect(hidden).toHaveLength(1);
  });

  it("does not show stale data when an object disappears before the timer fires", () => {
    const shown: string[] = [];
    let exists = true;
    const hover = createDelayedWorldHover<string>({
      onShow(value) { shown.push(value); },
      onMove() {},
      onHide() {}
    });
    hover.schedule("farm:field-1", { x: 10, y: 20 }, () => exists ? "Farm" : null);
    vi.advanceTimersByTime(300);
    exists = false;
    vi.advanceTimersByTime(WORLD_HOVER_DELAY_MS);
    expect(shown).toEqual([]);
  });

  it("refreshes visible data and hides when its object no longer exists", () => {
    const shown: string[] = [];
    let value: string | null = "Farm 50%";
    const hover = createDelayedWorldHover<string>({
      onShow(next) { shown.push(next); },
      onMove() {},
      onHide() { shown.push("HIDDEN"); }
    });
    hover.schedule("farm:field-1", { x: 10, y: 20 }, () => value);
    vi.advanceTimersByTime(WORLD_HOVER_DELAY_MS);
    value = "Farm 60%";
    hover.refresh();
    value = null;
    hover.refresh();
    expect(shown).toEqual(["Farm 50%", "Farm 60%", "HIDDEN"]);
  });
});

describe("world hover tooltip positioning", () => {
  it("flips and clamps away from all four viewport edges", () => {
    expect(getWorldHoverPosition({ x: 4, y: 4 }, { width: 240, height: 150 }, { width: 1000, height: 700 }))
      .toMatchObject({ x: 12, y: 12 });
    expect(getWorldHoverPosition({ x: 990, y: 690 }, { width: 240, height: 150 }, { width: 1000, height: 700 }))
      .toMatchObject({ x: 742, y: 532 });
  });
});
