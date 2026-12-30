import { describe, expect, it } from "vitest";
import { stepWorld } from "../../src/core/simulation";
import { createWorld } from "../../src/core/world-generation";
import {
  advanceFarmPlots,
  canPrepareFarmPlot,
  clearWitheredFarmPlot,
  FARM_CROP_DROUGHT_TICKS,
  FARM_SOIL_FERTILITY_PLANTING_THRESHOLD,
  FARM_SOIL_FERTILITY_LOSS_PER_HARVEST,
  FARM_LEGUME_FERTILITY_GAIN_PER_HARVEST,
  CROP_GROWTH_TICKS,
  getFarmPlots,
  harvestFarmPlot,
  plantFarmPlot,
  prepareFarmPlot,
  tendFarmPlot
} from "../../src/core/farming";
import type { Agent } from "../../src/core/types";
import { TICKS_PER_SEASON } from "../../src/core/calendar";

function makeFarmWorld() {
  const world = createWorld(321, { width: 32, height: 32 });
  for (const row of world.tiles) {
    for (const tile of row) {
      tile.terrain = "grassland";
      tile.walkable = true;
      tile.waterKind = "none";
      tile.moisture = 0.5;
    }
  }
  world.resources = [];
  world.buildings = [];
  world.farmPlots = [];
  world.farmSeedBank = 2;
  world.agents = [];
  world.stockpile.x = 16;
  world.stockpile.y = 16;
  world.stockpile.inventory = { wood: 0, stone: 0, food: 0, fish: 0 };
  return world;
}

function makeFarmer(point: { x: number; y: number } = { x: 8, y: 8 }): Agent {
  return {
    id: "farmer-test",
    name: "Ari",
    ageYears: 24,
    x: point.x,
    y: point.y,
    traits: { curiosity: 0.5, diligence: 0.8, sociability: 0.5 },
    needs: { hunger: 0, thirst: 0, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "farmer",
    skills: { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 20 },
    roleChangedTick: 0,
    currentGoal: "explore",
    perceptionRadius: 16,
    sightRadius: 7,
    destination: null,
    plannedPath: [],
    starvationTicks: 0,
    dehydrationTicks: 0,
    alive: true,
    homeId: null,
    buildingId: null
  };
}

describe("real crop farming", () => {
  it("prepares only empty, walkable, moist grassland and never clears a live resource", () => {
    const world = makeFarmWorld();
    const field = { x: 4, y: 4 };
    expect(canPrepareFarmPlot(world, field)).toBe(true);
    world.tiles[field.y]![field.x]!.terrain = "forest";
    expect(canPrepareFarmPlot(world, field)).toBe(false);
    world.tiles[field.y]![field.x]!.terrain = "grassland";
    world.tiles[field.y]![field.x]!.moisture = 0.1;
    expect(canPrepareFarmPlot(world, field)).toBe(false);
    world.tiles[field.y]![field.x]!.moisture = 0.5;
    world.resources.push({
      id: "berries-on-field",
      kind: "wild_food",
      x: field.x,
      y: field.y,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: null
    });
    expect(canPrepareFarmPlot(world, field)).toBe(false);
  });

  it("uses one seed to plant and grows crops gradually from actual soil moisture", () => {
    const world = makeFarmWorld();
    const plot = prepareFarmPlot(world, { x: 4, y: 4 });
    expect(plot?.stage).toBe("prepared");
    expect(world.farmSeedBank).toBe(2);
    expect(plantFarmPlot(world, plot!.id)).toBe(true);
    expect(world.farmSeedBank).toBe(1);
    expect(plot?.stage).toBe("growing");
    for (let tick = 0; tick < 120; tick += 1) {
      expect(advanceFarmPlots(world).newlyReady).toHaveLength(0);
    }
    expect(plot?.stage).toBe("growing");
    let newlyReady = [] as ReturnType<typeof getFarmPlots>;
    for (let tick = 0; tick < CROP_GROWTH_TICKS * 2 && plot?.stage === "growing"; tick += 1) {
      newlyReady = advanceFarmPlots(world).newlyReady;
    }
    expect(plot?.stage).toBe("ready");
    expect(newlyReady).toContain(plot);
    expect(plot?.stage).toBe("ready");
  });

  it("allows tending only after its work interval and adds a limited growth bonus", () => {
    const world = makeFarmWorld();
    const plot = prepareFarmPlot(world, { x: 5, y: 5 });
    expect(plot).not.toBeNull();
    if (!plot) return;
    expect(plantFarmPlot(world, plot.id)).toBe(true);
    expect(tendFarmPlot(world, plot.id)).toBe(false);
    world.tick += 90;
    const before = plot.growthProgress;
    expect(tendFarmPlot(world, plot.id)).toBe(true);
    expect(plot.growthProgress).toBe(before + 24);
    expect(plot.stage).toBe("growing");
  });

  it("harvests only ripe crops, returns food and recycles exactly one seed", () => {
    const world = makeFarmWorld();
    const plot = prepareFarmPlot(world, { x: 6, y: 6 });
    expect(plot).not.toBeNull();
    if (!plot) return;
    expect(plantFarmPlot(world, plot.id)).toBe(true);
    expect(harvestFarmPlot(world, plot.id)).toBe(0);
    for (let tick = 0; tick < CROP_GROWTH_TICKS; tick += 1) advanceFarmPlots(world);
    expect(harvestFarmPlot(world, plot.id)).toBe(4);
    expect(plot.stage).toBe("prepared");
    expect(plot.soilFertility).toBeCloseTo(1 - FARM_SOIL_FERTILITY_LOSS_PER_HARVEST, 6);
    expect(world.farmSeedBank).toBe(2);
    expect(harvestFarmPlot(world, plot.id)).toBe(0);
    expect(plantFarmPlot(world, plot.id)).toBe(true);
    expect(world.farmSeedBank).toBe(1);
  });

  it("lets a replacement farmer reach a field after its original farmer dies", () => {
    const world = makeFarmWorld();
    const originalFarmer = makeFarmer();
    originalFarmer.id = "farmer-who-died";
    originalFarmer.alive = false;
    const replacement = makeFarmer({ x: 2, y: 2 });
    replacement.id = "replacement-farmer";
    replacement.perceptionRadius = 1;
    world.agents.push(originalFarmer, replacement);
    const plot = prepareFarmPlot(world, { x: 5, y: 5 }, originalFarmer.id);
    expect(plot).not.toBeNull();
    if (!plot) return;
    plot.stage = "ready";
    plot.growthProgress = CROP_GROWTH_TICKS;

    stepWorld(world, 10);

    expect(replacement.inventory.food).toBe(4);
    expect(plot.stage).toBe("prepared");
    expect(world.events.some((event) =>
      event.kind === "crop_harvested" && event.agentId === replacement.id
    )).toBe(true);
  });

  it("reserves a shared farm plot while the first farmer is travelling to it", () => {
    const world = makeFarmWorld();
    world.farmSeedBank = 0;
    const first = makeFarmer({ x: 2, y: 2 });
    first.id = "farmer-a";
    const second = makeFarmer({ x: 7, y: 9 });
    second.id = "farmer-b";
    second.name = "Bo";
    world.agents.push(first, second);
    const plot = prepareFarmPlot(world, { x: 8, y: 8 });
    expect(plot).not.toBeNull();
    if (!plot) return;
    plot.stage = "ready";
    plot.growthProgress = CROP_GROWTH_TICKS;

    stepWorld(world);

    expect(world.workReservations?.filter((claim) =>
      claim.kind === "farm_plot" && claim.targetId === plot.id
    )).toHaveLength(1);
    expect(first.currentGoal).toBe("harvest_crop");
    expect(second.currentGoal).toBe("explore");
    expect(second.x === plot.x && second.y === plot.y).toBe(false);
  });

  it("keeps a farmer on its claimed ripe field when a closer field appears", () => {
    const world = makeFarmWorld();
    world.farmSeedBank = 0;
    const farmer = makeFarmer({ x: 2, y: 2 });
    world.agents.push(farmer);

    const originalPlot = prepareFarmPlot(world, { x: 8, y: 8 }, farmer.id);
    expect(originalPlot).not.toBeNull();
    if (!originalPlot) return;
    originalPlot.stage = "ready";
    originalPlot.growthProgress = CROP_GROWTH_TICKS;

    stepWorld(world);
    expect(farmer.destination).toEqual({ x: 8, y: 8 });
    expect(world.workReservations?.some((reservation) =>
      reservation.agentId === farmer.id && reservation.targetId === originalPlot.id
    )).toBe(true);

    const nearerPlot = prepareFarmPlot(world, { x: 3, y: 4 }, farmer.id);
    expect(nearerPlot).not.toBeNull();
    if (!nearerPlot) return;
    nearerPlot.stage = "ready";
    nearerPlot.growthProgress = CROP_GROWTH_TICKS;

    stepWorld(world);

    expect(farmer.destination).toEqual({ x: 8, y: 8 });
    expect(world.workReservations?.some((reservation) =>
      reservation.agentId === farmer.id && reservation.targetId === originalPlot.id
    )).toBe(true);
    expect(world.workReservations?.some((reservation) =>
      reservation.agentId === farmer.id && reservation.targetId === nearerPlot.id
    )).toBe(false);
  });

  it("lets an autonomous farmer harvest a ripe field into carried food", () => {
    const world = makeFarmWorld();
    const farmer = makeFarmer();
    world.agents.push(farmer);
    const plot = prepareFarmPlot(world, { x: farmer.x, y: farmer.y }, farmer.id);
    expect(plot).not.toBeNull();
    if (!plot) return;
    plot.stage = "ready";
    plot.growthProgress = CROP_GROWTH_TICKS;
    stepWorld(world, 5);
    expect(farmer.inventory.food).toBe(4);
    expect(plot.stage).toBe("prepared");
    expect(world.farmSeedBank).toBe(3);
    expect(world.events.some((event) => event.kind === "crop_harvested")).toBe(true);
    expect(getFarmPlots(world)).toHaveLength(1);
  });

  it("grows crops at different rates through spring, summer, autumn and winter", () => {
    const growthAt = (tick: number, moisture = 0.5): number => {
      const world = makeFarmWorld();
      const plot = prepareFarmPlot(world, { x: 4, y: 4 });
      if (!plot) throw new Error("Could not prepare seasonal test plot");
      expect(plantFarmPlot(world, plot.id)).toBe(true);
      plot.soilMoisture = moisture;
      for (const neighbor of [
        world.tiles[3]?.[4], world.tiles[5]?.[4],
        world.tiles[4]?.[3], world.tiles[4]?.[5]
      ]) if (neighbor) neighbor.waterKind = "none";
      world.tick = tick;
      advanceFarmPlots(world);
      return plot.growthProgress;
    };

    const spring = growthAt(0);
    const summer = growthAt(TICKS_PER_SEASON);
    const autumn = growthAt(TICKS_PER_SEASON * 2);
    const winter = growthAt(TICKS_PER_SEASON * 3);

    expect(spring).toBeGreaterThan(summer);
    expect(summer).toBeGreaterThan(autumn);
    expect(autumn).toBeGreaterThan(winter);
  });

  it("penalizes dry summer fields more than moist summer fields", () => {
    const wetSummer = makeFarmWorld();
    const drySummer = makeFarmWorld();
    for (const world of [wetSummer, drySummer]) {
      const plot = prepareFarmPlot(world, { x: 5, y: 5 });
      if (!plot) throw new Error("Could not prepare summer test plot");
      expect(plantFarmPlot(world, plot.id)).toBe(true);
      world.tick = TICKS_PER_SEASON;
    }
    wetSummer.farmPlots![0]!.soilMoisture = 0.65;
    drySummer.farmPlots![0]!.soilMoisture = 0.2;
    const wet = advanceFarmPlots(wetSummer).newlyReady[0];
    const dry = advanceFarmPlots(drySummer).newlyReady[0];
    expect(wetSummer.farmPlots?.[0]?.growthProgress).toBeGreaterThan(
      drySummer.farmPlots?.[0]?.growthProgress ?? 0
    );
    expect(wet).toBeUndefined();
    expect(dry).toBeUndefined();
  });


  it("withers a crop after twelve hours of severe drought and does not refund its seed", () => {
    const world = makeFarmWorld();
    const plot = prepareFarmPlot(world, { x: 10, y: 10 });
    if (!plot) throw new Error("Could not prepare drought test field");
    expect(plantFarmPlot(world, plot.id)).toBe(true);
    plot.soilMoisture = 0.1;
    plot.dryStressTicks = FARM_CROP_DROUGHT_TICKS - 1;
    world.tick = TICKS_PER_SEASON;
    for (const neighbor of [
      world.tiles[9]?.[10], world.tiles[11]?.[10],
      world.tiles[10]?.[9], world.tiles[10]?.[11]
    ]) if (neighbor) neighbor.waterKind = "none";

    const result = advanceFarmPlots(world);
    expect(result.newlyWithered).toEqual([plot]);
    expect(result.newlyReady).toHaveLength(0);
    expect(plot.stage).toBe("withered");
    expect(world.farmSeedBank).toBe(1);

    expect(clearWitheredFarmPlot(world, plot.id)).toBe(true);
    expect(plot.stage).toBe("prepared");
    expect(plot.dryStressTicks).toBe(0);
    expect(world.farmSeedBank).toBe(1);
  });

  it("recharges a field beside freshwater and relieves accumulated drought stress", () => {
    const world = makeFarmWorld();
    const plot = prepareFarmPlot(world, { x: 12, y: 12 });
    if (!plot) throw new Error("Could not prepare freshwater test field");
    expect(plantFarmPlot(world, plot.id)).toBe(true);
    plot.soilMoisture = 0.1;
    plot.dryStressTicks = 100;
    world.tick = TICKS_PER_SEASON;
    world.tiles[11]![12]!.waterKind = "freshwater";
    world.tiles[13]![12]!.waterKind = "freshwater";
    world.tiles[12]![11]!.waterKind = "freshwater";
    world.tiles[12]![13]!.waterKind = "freshwater";

    const result = advanceFarmPlots(world);
    expect(result.newlyWithered).toHaveLength(0);
    expect(plot.soilMoisture).toBeGreaterThan(0.1);
    expect(plot.dryStressTicks).toBe(98);
    expect(plot.stage).toBe("growing");
  });


  it("reduces yield after repeated harvests and forces exhausted fields to rest", () => {
    const world = makeFarmWorld();
    const plot = prepareFarmPlot(world, { x: 7, y: 7 });
    if (!plot) throw new Error("Could not prepare fertility test field");

    const yields: number[] = [];
    for (let harvest = 0; harvest < 4; harvest += 1) {
      expect(plantFarmPlot(world, plot.id)).toBe(true);
      plot.stage = "ready";
      plot.growthProgress = CROP_GROWTH_TICKS;
      yields.push(harvestFarmPlot(world, plot.id));
    }

    expect(yields).toEqual([4, 3, 2, 1]);
    expect(plot.soilFertility).toBeCloseTo(0.12, 6);
    expect(plot.soilFertility).toBeLessThan(FARM_SOIL_FERTILITY_PLANTING_THRESHOLD);
    expect(plantFarmPlot(world, plot.id)).toBe(false);

    for (let tick = 0; tick < 2_400; tick += 1) advanceFarmPlots(world);
    expect(plot.soilFertility).toBeGreaterThanOrEqual(FARM_SOIL_FERTILITY_PLANTING_THRESHOLD);
    expect(plantFarmPlot(world, plot.id)).toBe(true);
  });

  it("restores fallow soil fertility more slowly in winter than in spring", () => {
    const springWorld = makeFarmWorld();
    const winterWorld = makeFarmWorld();
    const springPlot = prepareFarmPlot(springWorld, { x: 8, y: 8 });
    const winterPlot = prepareFarmPlot(winterWorld, { x: 8, y: 8 });
    if (!springPlot || !winterPlot) throw new Error("Could not prepare seasonal fallow test fields");
    springPlot.soilFertility = 0.4;
    winterPlot.soilFertility = 0.4;
    winterWorld.tick = TICKS_PER_SEASON * 3;

    for (let tick = 0; tick < 1_000; tick += 1) {
      advanceFarmPlots(springWorld);
      advanceFarmPlots(winterWorld);
    }

    expect(springPlot.soilFertility).toBeGreaterThan(winterPlot.soilFertility ?? 0);
    expect(springPlot.soilFertility).toBeGreaterThan(0.4);
    expect(winterPlot.soilFertility).toBeGreaterThan(0.4);
  });


  it("lets legumes produce a smaller harvest while restoring depleted soil", () => {
    const world = makeFarmWorld();
    const plot = prepareFarmPlot(world, { x: 9, y: 9 });
    if (!plot) throw new Error("Could not prepare legume test field");
    plot.soilFertility = 0.5;

    expect(plantFarmPlot(world, plot.id, "legume")).toBe(true);
    expect(plot.cropType).toBe("legume");
    plot.stage = "ready";
    plot.growthProgress = CROP_GROWTH_TICKS;

    expect(harvestFarmPlot(world, plot.id)).toBe(2);
    expect(plot.soilFertility).toBeCloseTo(0.5 + FARM_LEGUME_FERTILITY_GAIN_PER_HARVEST, 6);
    expect(plot.cropType).toBeUndefined();
  });

  it("automatically chooses legumes for a lower-fertility field", () => {
    const world = makeFarmWorld();
    const farmer = makeFarmer({ x: 10, y: 10 });
    world.agents.push(farmer);
    const plot = prepareFarmPlot(world, { x: farmer.x, y: farmer.y }, farmer.id);
    if (!plot) throw new Error("Could not prepare adaptive crop test field");
    plot.soilFertility = 0.4;

    stepWorld(world, 5);

    expect(plot.stage).toBe("growing");
    expect(plot.cropType).toBe("legume");
  });

  it("lets a farmer help replenish food while all existing crops are still growing", () => {
    const world = makeFarmWorld();
    world.farmSeedBank = 0;
    const farmer = makeFarmer({ x: 8, y: 8 });
    world.agents.push(farmer);
    world.farmPlots = [{
      id: "slow-growing-field",
      x: 10,
      y: 10,
      stage: "growing",
      growthProgress: 100,
      lastTendedTick: 1,
      soilMoisture: 0.5,
      dryStressTicks: 0,
      soilFertility: 1,
      cropType: "grain"
    }];
    world.resources.push({
      id: "food-for-helper",
      kind: "wild_food",
      x: 9,
      y: 8,
      quantity: 2,
      maxQuantity: 2,
      regrowEveryTicks: null
    });

    stepWorld(world, 7);

    expect(farmer.inventory.food).toBe(1);
    expect(farmer.currentGoal).toBe("gather");
  });

});
