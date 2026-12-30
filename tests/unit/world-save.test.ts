import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { createStarterAgents } from "../../src/core/agents";
import type { WorldState } from "../../src/core/types";
import { addFood } from "../../src/core/food";
import {
  createWorldSave,
  parseWorldSave,
  serializeWorldSave
} from "../../src/persistence/world-save";

function makeSavedWorld() {
  const world = createWorld(20261127, { width: 16, height: 16 });
  let start = { x: 0, y: 0 };
  for (let y = 0; y < world.height; y += 1) {
    for (let x = 0; x < world.width; x += 1) {
      if (world.tiles[y]?.[x]?.walkable) {
        start = { x, y };
        break;
      }
    }
    if (world.tiles[start.y]?.[start.x]?.walkable) break;
  }
  return { world, start };
}

describe("versioned world saves", () => {
  it("migrates version-nine worlds through v10 roots to version eleven without changing their existing state", () => {
    const { world, start } = makeSavedWorld();
    const legacy = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as {
      schemaVersion: number;
      world: WorldState;
    };
    legacy.schemaVersion = 9;
    legacy.world.resources = legacy.world.resources.filter(resource => resource.kind !== "roots");

    const restored = parseWorldSave(JSON.stringify(legacy));
    expect(restored.schemaVersion).toBe(12);
    expect(restored.world.seed).toBe(world.seed);
    expect(restored.world.stockpile.inventory).toEqual(world.stockpile.inventory);
    expect(restored.world.resources.some(resource => resource.kind === "roots")).toBe(false);
  });

  it("migrates version-ten root worlds to version eleven with a default life-cycle speed", () => {
    const { world, start } = makeSavedWorld();
    const legacy = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as {
      schemaVersion: number;
      world: WorldState;
    };
    legacy.schemaVersion = 10;
    delete (legacy.world as unknown as { lifeCycleRate?: number }).lifeCycleRate;

    const restored = parseWorldSave(JSON.stringify(legacy));
    const restoredWorld = restored.world as unknown as { lifeCycleRate: number };
    expect(restored.schemaVersion).toBe(12);
    expect(restoredWorld.lifeCycleRate).toBe(1);
  });

  it("round-trips a dormant root patch with its remaining recovery time", () => {
    const { world, start } = makeSavedWorld();
    const tile = world.tiles.flatMap((row, y) => row.map((cell, x) => ({ cell, x, y })))
      .find(({ cell }) => cell.walkable);
    if (!tile) throw new Error("Test world has no walkable tile");
    world.resources.push({
      id: "save-root",
      kind: "roots",
      x: tile.x,
      y: tile.y,
      quantity: 0,
      maxQuantity: 3,
      regrowEveryTicks: 10_080,
      rootGrowthStage: "recovering",
      nextRegrowTick: world.tick + 4_000
    });
    const restored = parseWorldSave(serializeWorldSave(createWorldSave(world, start, 1000)));
    expect(restored.world.resources.find(resource => resource.id === "save-root")).toMatchObject({
      kind: "roots",
      quantity: 0,
      maxQuantity: 3,
      rootGrowthStage: "recovering",
      nextRegrowTick: 4_000
    });
  });

  it("round-trips the complete world and starting point through portable JSON", () => {
    const { world, start } = makeSavedWorld();
    world.tick = 1234;
    const save = createWorldSave(world, start, 1000);
    const restored = parseWorldSave(serializeWorldSave(save));

    expect(restored.schemaVersion).toBe(12);
    expect(restored.savedAt).toBe(1000);
    expect(restored.startingPoint).toEqual(start);
    expect(restored.world).toEqual(world);
  });

  it("creates an independent snapshot rather than retaining mutable world references", () => {
    const { world, start } = makeSavedWorld();
    const save = createWorldSave(world, start, 1000);
    const originalSeed = save.world.seed;

    world.tick += 10;
    world.resources[0]!.quantity += 1;

    expect(save.world.tick).toBe(0);
    expect(save.world.seed).toBe(originalSeed);
    expect(save.world.resources[0]!.quantity).not.toBe(world.resources[0]!.quantity);
  });

  it("rejects unsupported save versions", () => {
    const { world, start } = makeSavedWorld();
    const save = createWorldSave(world, start, 1000);
    const unsupported = { ...save, schemaVersion: 99 };

    expect(() => parseWorldSave(JSON.stringify(unsupported))).toThrow(/version/i);
  });

  it("rejects corrupted or out-of-bounds world data", () => {
    const { world, start } = makeSavedWorld();
    const save = createWorldSave(world, start, 1000);
    const corrupted = {
      ...save,
      startingPoint: { x: world.width + 10, y: 0 }
    };

    expect(() => parseWorldSave(JSON.stringify(corrupted))).toThrow(/starting point/i);
    expect(() => parseWorldSave("{not json")).toThrow();
  });
  it("round-trips each inhabitant's explored ground and current frontier", () => {
    const { world, start } = makeSavedWorld();
    world.agents = createStarterAgents(world, 1);
    const agent = world.agents[0];
    if (!agent) throw new Error("Test scout was not created");
    agent.exploredTiles = [start.y * world.width + start.x, agent.y * world.width + agent.x];
    agent.explorationTarget = { ...start };
    agent.explorationComplete = false;
    agent.explorationRecordIndex = agent.y * world.width + agent.x;
    agent.explorationPublishedCount = 1;
    agent.explorationPhase = "returning";

    agent.movementProgress = 0.375;
    agent.memories = [{
      id: "event-memory-1", tick: 12, kind: "gather_food",
      summary: "Ari gathered wild food near the river.", x: start.x, y: start.y
    }];
    const restored = parseWorldSave(serializeWorldSave(createWorldSave(world, start, 1000)));
    expect(restored.world.agents[0]?.movementProgress).toBe(0.375);
    expect(restored.world.agents[0]?.memories).toEqual(agent.memories);
    expect(restored.world.agents[0]?.exploredTiles).toEqual(agent.exploredTiles);
    expect(restored.world.agents[0]?.explorationTarget).toEqual(agent.explorationTarget);
    expect(restored.world.agents[0]?.explorationComplete).toBe(false);
    expect(restored.world.agents[0]?.explorationRecordIndex).toBe(agent.explorationRecordIndex);
    expect(restored.world.agents[0]?.explorationPublishedCount).toBe(1);
    expect(restored.world.agents[0]?.explorationPhase).toBe("returning");
    world.exploredTiles = [start.y * world.width + start.x];
    const withSharedMap = parseWorldSave(serializeWorldSave(createWorldSave(world, start, 1001)));
    expect(withSharedMap.world.exploredTiles).toEqual(world.exploredTiles);
  });

  it("does not persist temporary worksite reservations", () => {
    const { world, start } = makeSavedWorld();
    world.agents = createStarterAgents(world, 1);
    const agent = world.agents[0];
    if (!agent) throw new Error("Test worker was not created");
    world.workReservations = [{
      id: "resource:wood-node",
      agentId: agent.id,
      kind: "resource",
      targetId: "wood-node",
      x: 3,
      y: 4
    }];

    const save = createWorldSave(world, start, 1000);
    expect(save.world.workReservations).toBeUndefined();
    const restored = parseWorldSave(serializeWorldSave(save));
    expect(restored.world.workReservations).toBeUndefined();
  });

  it("round-trips prepared and growing fields plus the remaining seed reserve", () => {
    const { world, start } = makeSavedWorld();
    world.farmPlots = [{
      id: "farm-save-test",
      x: start.x,
      y: start.y,
      stage: "growing",
      growthProgress: 123,
      lastTendedTick: 456,
      soilMoisture: world.tiles[start.y]?.[start.x]?.moisture ?? 0.4,
      dryStressTicks: 0,
      soilFertility: 0.63,
      cropType: "legume"
    }];
    world.farmSeedBank = 5;

    const restored = parseWorldSave(serializeWorldSave(createWorldSave(world, start, 1000)));
    expect(restored.world.farmPlots).toEqual(world.farmPlots);
    expect(restored.world.farmSeedBank).toBe(5);
  });

  it("round-trips fisher roles and fish in resource nodes and agent inventories", () => {
    const { world, start } = makeSavedWorld();
    world.agents = createStarterAgents(world, 1);
    const fisher = world.agents[0];
    if (!fisher) throw new Error("Test fisher was not created");
    fisher.role = "fisher";
    addFood(fisher, "fish", 2, world.tick);
    world.resources.push({
      id: "save-fish",
      kind: "fish",
      x: start.x,
      y: start.y,
      quantity: 4,
      maxQuantity: 6,
      regrowEveryTicks: 720,
      nextRegrowTick: 900
    });

    const restored = parseWorldSave(serializeWorldSave(createWorldSave(world, start, 1000)));

    expect(restored.world.agents[0]?.role).toBe("fisher");
    expect(restored.world.agents[0]?.inventory.fish).toBe(2);
    expect(restored.world.resources.at(-1)).toMatchObject({
      kind: "fish",
      quantity: 4,
      nextRegrowTick: 900
    });
  });

  it("upgrades older version-one saves that predate fish inventory", () => {
    const { world, start } = makeSavedWorld();
    world.agents = createStarterAgents(world, 2);
    const legacy = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as {
      schemaVersion: number;
      world: WorldState;
    };
    legacy.schemaVersion = 1;
    for (const agent of legacy.world.agents) {
      delete agent.movementProgress;
      delete agent.memories;
      delete (agent.inventory as Partial<typeof agent.inventory>).fish;
      delete agent.foodFreshness;
    }
    delete legacy.world.stockpile.foodFreshness;
    for (const resource of legacy.world.resources) {
      delete resource.forestRegrowth;
      delete resource.forestGrowthStage;
    }
    delete (legacy.world.stockpile.inventory as Partial<typeof legacy.world.stockpile.inventory>).food;
    delete (legacy.world.stockpile.inventory as Partial<typeof legacy.world.stockpile.inventory>).fish;
    delete legacy.world.farmPlots;
    delete legacy.world.farmSeedBank;
    for (const agent of legacy.world.agents) {
      if (agent.skills) delete (agent.skills as Partial<typeof agent.skills>).farming;
      delete agent.exploredTiles;
      delete agent.explorationTarget;
      delete agent.explorationComplete;
      delete agent.explorationRecordIndex;
    }

    const restored = parseWorldSave(JSON.stringify(legacy));

    expect(restored.world.agents).toHaveLength(2);
    expect(restored.world.agents.every((agent) => agent.inventory.fish === 0)).toBe(true);
    expect(restored.world.stockpile.inventory.food).toBe(0);
    expect(restored.world.stockpile.inventory.fish).toBe(0);
    expect(restored.world.stockpile.foodFreshness).toMatchObject({ food: [], fish: [] });
    expect(restored.world.agents.every((agent) =>
      agent.foodFreshness?.food.length === agent.inventory.food &&
      agent.foodFreshness?.fish.length === agent.inventory.fish
    )).toBe(true);
    expect(restored.world.farmPlots).toEqual([]);
    expect(restored.world.farmSeedBank).toBe(6);
    expect(restored.world.agents.every((agent) => agent.skills?.farming === 0)).toBe(true);
    expect(restored.world.agents.every((agent) => agent.exploredTiles?.length === 0)).toBe(true);
    expect(restored.world.agents.every((agent) => agent.explorationTarget === null)).toBe(true);
    expect(restored.world.agents.every((agent) => agent.explorationComplete === false)).toBe(true);
    expect(restored.world.agents.every((agent) => agent.explorationRecordIndex === -1)).toBe(true);
    expect(restored.world.agents.every((agent) => agent.explorationPublishedCount === 0)).toBe(true);
    expect(restored.world.agents.every((agent) => agent.explorationPhase === "idle")).toBe(true);
    expect(restored.world.agents.every((agent) => agent.movementProgress === 0)).toBe(true);
    expect(restored.world.agents.every((agent) => agent.memories?.length === 0)).toBe(true);
    expect(restored.world.exploredTiles).toEqual([]);
  });


  it("migrates version-two wood nodes into persistent forest growth stages", () => {
    const { world, start } = makeSavedWorld();
    const tile = world.tiles[start.y]?.[start.x];
    if (!tile) throw new Error("Save test tile missing");
    tile.terrain = "forest";
    world.resources.push({
      id: "old-forest-stand",
      kind: "wood",
      x: start.x,
      y: start.y,
      quantity: 0,
      maxQuantity: 4,
      regrowEveryTicks: 7_200,
      nextRegrowTick: 7_300
    });
    const versionTwo = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as {
      schemaVersion: number;
      world: WorldState;
    };
    versionTwo.schemaVersion = 2;
    for (const resource of versionTwo.world.resources) {
      delete resource.forestRegrowth;
      delete resource.forestGrowthStage;
    }
    versionTwo.world.stockpile.inventory.food = 2;
    versionTwo.world.stockpile.inventory.fish = 1;
    delete versionTwo.world.stockpile.foodFreshness;
    for (const agent of versionTwo.world.agents) delete agent.foodFreshness;

    const restored = parseWorldSave(JSON.stringify(versionTwo));
    const migratedStand = restored.world.resources.find((resource) => resource.id === "old-forest-stand");
    expect(restored.schemaVersion).toBe(12);
    expect(restored.world.stockpile.foodFreshness?.food).toHaveLength(2);
    expect(restored.world.stockpile.foodFreshness?.fish).toHaveLength(1);
    expect(migratedStand).toMatchObject({
      forestRegrowth: true,
      forestGrowthStage: "clearcut",
      quantity: 0
    });
  });


  it("migrates v5 fields into a local soil-fertility baseline", () => {
    const { world, start } = makeSavedWorld();
    world.farmPlots = [{
      id: "legacy-farm",
      x: start.x,
      y: start.y,
      stage: "growing",
      growthProgress: 200,
      lastTendedTick: world.tick
    }];
    const versionFive = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as {
      schemaVersion: number;
      world: WorldState;
    };
    versionFive.schemaVersion = 5;
    versionFive.world.farmPlots![0]!.soilMoisture = 0.55;
    versionFive.world.farmPlots![0]!.dryStressTicks = 12;
    delete versionFive.world.farmPlots?.[0]?.soilFertility;

    const restored = parseWorldSave(JSON.stringify(versionFive));
    expect(restored.schemaVersion).toBe(12);
    expect(restored.world.farmPlots?.[0]).toMatchObject({
      id: "legacy-farm",
      soilMoisture: 0.55,
      dryStressTicks: 12,
      soilFertility: 1
    });
  });


  it("migrates v6 growing fields to grain when crop type did not exist", () => {
    const { world, start } = makeSavedWorld();
    world.farmPlots = [{
      id: "v6-grain-field",
      x: start.x,
      y: start.y,
      stage: "growing",
      growthProgress: 500,
      lastTendedTick: world.tick,
      soilMoisture: 0.55,
      dryStressTicks: 12,
      soilFertility: 0.5
    }];
    const versionSix = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as {
      schemaVersion: number;
      world: WorldState;
    };
    versionSix.schemaVersion = 6;
    delete versionSix.world.farmPlots?.[0]?.cropType;

    const restored = parseWorldSave(JSON.stringify(versionSix));
    expect(restored.schemaVersion).toBe(12);
    expect(restored.world.farmPlots?.[0]).toMatchObject({
      id: "v6-grain-field",
      stage: "growing",
      soilFertility: 0.5,
      cropType: "grain"
    });
  });

  it("rejects fractional carried inventory instead of treating a fraction as a meal", () => {
    const { world, start } = makeSavedWorld();
    world.agents = createStarterAgents(world, 1);
    const serialized = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as {
      world: WorldState;
    };
    const agent = serialized.world.agents[0];
    if (!agent) throw new Error("Test inhabitant was not created");
    agent.inventory.food = 0.5;
    expect(() => parseWorldSave(JSON.stringify({
      format: "gloomd-world-save",
      schemaVersion: 7,
      savedAt: 1000,
      startingPoint: start,
      world: serialized.world
    }))).toThrow(/invalid world data/i);
  });

  it("rejects fractional communal inventory and resource quantities", () => {
    const { world, start } = makeSavedWorld();
    const stockpileSave = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as {
      format: string; schemaVersion: number; savedAt: number; startingPoint: typeof start; world: WorldState;
    };
    stockpileSave.world.stockpile.inventory.food = 0.5;
    expect(() => parseWorldSave(JSON.stringify(stockpileSave))).toThrow(/invalid world data/i);

    const { world: resourceWorld, start: resourceStart } = makeSavedWorld();
    const resourceSave = JSON.parse(serializeWorldSave(createWorldSave(resourceWorld, resourceStart, 1000))) as {
      format: string; schemaVersion: number; savedAt: number; startingPoint: typeof start; world: WorldState;
    };
    const resource = resourceSave.world.resources[0];
    if (!resource) throw new Error("Test resource was not created");
    resource.quantity = 0.5;
    expect(() => parseWorldSave(JSON.stringify(resourceSave))).toThrow(/invalid world data/i);
  });

  it("migrates v11 five-person shelter capacity to two adults and one dependent and clears unsafe assignments", () => {
    const { world, start } = makeSavedWorld();
    const parentA = createStarterAgents(world, 1)[0]!;
    const parentB = { ...parentA, id: "parent-b", name: "Parent B", parentIds: [], childIds: [] };
    const child = { ...parentA, id: "child", name: "Child", ageYears: 8, parentIds: [parentA.id], childIds: [] };
    parentA.householdId = "old-family";
    parentB.householdId = "old-family";
    child.householdId = "old-family";
    world.agents = [parentA, parentB, child];
    world.buildings = [{
      id: "old-home", kind: "shelter", x: start.x, y: start.y,
      status: "complete", workDone: 12, workRequired: 12, builderId: parentA.id, capacity: 5
    }];
    parentA.homeId = "old-home";
    parentB.homeId = "old-home";
    child.homeId = "old-home";
    world.households = [{
      id: "old-family", memberIds: [parentA.id, parentB.id, child.id],
      guardianIds: [parentA.id, parentB.id], homeBuildingId: "old-home"
    }];
    parentA.partnerId = parentB.id;
    parentB.partnerId = parentA.id;
    world.relationships = [{
      id: "old-partnership", firstAgentId: parentA.id, secondAgentId: parentB.id,
      kind: "partner", strength: 100, formedAtTick: 1, lastContactTick: 1
    }];
    const save = createWorldSave(world, start, 1000);
    const legacy = { ...save, schemaVersion: 11 };
    const restored = parseWorldSave(JSON.stringify(legacy));

    expect(restored.schemaVersion).toBe(12);
    expect(restored.world.buildings[0]).toMatchObject({ capacity: 2, dependentCapacity: 1 });
    expect(restored.world.agents.filter(agent => agent.alive && agent.homeId === "old-home"))
      .toHaveLength(3);
  });

});


  it("migrates v8 saves by adding empty personal memories", () => {
    const { world, start } = makeSavedWorld();
    world.agents = createStarterAgents(world, 1);
    const agent = world.agents[0];
    if (!agent) throw new Error("Test inhabitant missing");
    agent.memories = [{ id: "old-memory", tick: 44, kind: "fish", summary: "Caught fish.", x: agent.x, y: agent.y }];
    const versionEight = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as {
      schemaVersion: number; world: WorldState;
    };
    versionEight.schemaVersion = 8;
    delete versionEight.world.agents[0]?.memories;
    const restored = parseWorldSave(JSON.stringify(versionEight));
    expect(restored.schemaVersion).toBe(12);
    expect(restored.world.agents[0]?.memories).toEqual([]);
    expect(restored.world.tick).toBe(world.tick);
  });

  it("rejects personal memories with invalid coordinates", () => {
    const { world, start } = makeSavedWorld();
    world.agents = createStarterAgents(world, 1);
    const serialized = JSON.parse(serializeWorldSave(createWorldSave(world, start, 1000))) as { world: WorldState };
    const agent = serialized.world.agents[0];
    if (!agent) throw new Error("Test inhabitant missing");
    agent.memories = [{ id: "invalid-memory", tick: 5, kind: "gather_food",
      summary: "Out of bounds.", x: world.width + 1, y: 0 }];
    expect(() => parseWorldSave(JSON.stringify({
      format: "gloomd-world-save", schemaVersion: 9, savedAt: 1000,
      startingPoint: start, world: serialized.world
    }))).toThrow(/invalid world data/i);
  });
