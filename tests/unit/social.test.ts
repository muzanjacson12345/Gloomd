import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { publishAgentExploration } from "../../src/core/exploration";
import { exchangeNearbyMapKnowledge } from "../../src/core/social";
import { stepWorld } from "../../src/core/simulation";
import type { Agent, WorldState } from "../../src/core/types";

function makeWorld(): WorldState {
  const world = createWorld(2026, { width: 16, height: 16 });
  for (const row of world.tiles) {
    for (const tile of row) {
      tile.terrain = "grassland";
      tile.waterKind = "none";
      tile.walkable = true;
    }
  }
  world.buildings = [];
  world.agents = [];
  world.exploredTiles = [];
  return world;
}

function makeAgent(
  id: string,
  x: number,
  y: number,
  notes: number[],
  energy = 100
): Agent {
  return {
    id,
    name: id.toUpperCase(),
    ageYears: 25,
    x,
    y,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.9 },
    needs: { hunger: 0, thirst: 0, energy, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "generalist",
    currentGoal: energy <= 20 ? "rest" : "wait",
    perceptionRadius: 12,
    sightRadius: 2,
    exploredTiles: notes,
    explorationComplete: false,
    explorationRecordIndex: -1,
    explorationPublishedCount: 0,
    alive: true,
    homeId: null,
    buildingId: null
  };
}

describe("nearby social map-knowledge exchange", () => {
  it("lets nearby inhabitants exchange private discoveries in both directions", () => {
    const world = makeWorld();
    const firstNote = 2 * world.width + 2;
    const secondNote = 13 * world.width + 13;
    const first = makeAgent("first", 4, 4, [firstNote]);
    const second = makeAgent("second", 6, 4, [secondNote]);
    world.agents.push(first, second);

    const exchanges = exchangeNearbyMapKnowledge(world);

    expect(exchanges).toEqual([{
      firstAgentId: first.id,
      secondAgentId: second.id,
      sharedTileCount: 2,
      sharedMemoryCount: 0
    }]);
    expect(first.exploredTiles).toContain(secondNote);
    expect(second.exploredTiles).toContain(firstNote);
    expect(world.exploredTiles).toEqual([]);
  });

  it("keeps discoveries private until one participant returns and publishes them", () => {
    const world = makeWorld();
    const firstNote = 2 * world.width + 2;
    const first = makeAgent("first", 4, 4, [firstNote]);
    const second = makeAgent("second", 5, 4, []);
    world.agents.push(first, second);

    exchangeNearbyMapKnowledge(world);
    publishAgentExploration(world, second);

    expect(world.exploredTiles).toContain(firstNote);
  });

  it("does not exchange notes between distant inhabitants", () => {
    const world = makeWorld();
    const first = makeAgent("first", 2, 2, [34]);
    const second = makeAgent("second", 12, 12, [180]);
    world.agents.push(first, second);

    expect(exchangeNearbyMapKnowledge(world)).toEqual([]);
    expect(first.exploredTiles).toEqual([34]);
    expect(second.exploredTiles).toEqual([180]);
  });

  it("does not exchange notes through a blocking forest", () => {
    const world = makeWorld();
    const first = makeAgent("first", 4, 4, [34]);
    const second = makeAgent("second", 6, 4, [180]);
    const obstacle = world.tiles[4]?.[5];
    if (!obstacle) throw new Error("Expected a tile between the inhabitants");
    obstacle.terrain = "forest";
    world.agents.push(first, second);

    expect(exchangeNearbyMapKnowledge(world)).toEqual([]);
    expect(first.exploredTiles).toEqual([34]);
    expect(second.exploredTiles).toEqual([180]);
  });

  it("lets a more experienced neighbour teach one real work skill", () => {
    const world = makeWorld();
    const teacher = makeAgent("teacher", 4, 4, [], 0);
    teacher.skills = { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 32 };
    const learner = makeAgent("learner", 5, 4, [], 0);
    learner.skills = { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 10 };
    world.agents.push(teacher, learner);

    const exchanges = exchangeNearbyMapKnowledge(world);

    expect(exchanges).toEqual([{
      firstAgentId: teacher.id,
      secondAgentId: learner.id,
      sharedTileCount: 0,
      sharedMemoryCount: 0,
      teacherId: teacher.id,
      learnerId: learner.id,
      taughtSkill: "farming"
    }]);
    expect(learner.skills?.farming).toBeCloseTo(10.2);
    expect(teacher.skills?.farming).toBe(32);
  });

  it("does not teach skills when the experience gap is too small", () => {
    const world = makeWorld();
    const first = makeAgent("first", 4, 4, []);
    const second = makeAgent("second", 5, 4, []);
    first.skills = { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 19.9 };
    second.skills = { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 10 };
    world.agents.push(first, second);

    expect(exchangeNearbyMapKnowledge(world)).toEqual([]);
    expect(second.skills.farming).toBe(10);
  });

  it("limits each inhabitant to one mentorship per social interval", () => {
    const world = makeWorld();
    const teacher = makeAgent("teacher", 4, 4, []);
    teacher.skills = { foraging: 40, fishing: 0, hauling: 0, building: 0, farming: 0 };
    const firstLearner = makeAgent("learner-a", 5, 4, []);
    const secondLearner = makeAgent("learner-b", 4, 5, []);
    firstLearner.skills = { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 0 };
    secondLearner.skills = { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 0 };
    world.agents.push(teacher, firstLearner, secondLearner);

    const exchanges = exchangeNearbyMapKnowledge(world);
    const lessons = exchanges.filter((exchange) => exchange.teacherId === teacher.id);

    expect(lessons).toHaveLength(1);
    expect((firstLearner.skills?.foraging ?? 0) + (secondLearner.skills?.foraging ?? 0)).toBeCloseTo(0.2);
  });

  it("runs social exchanges on the simulation's calm interval and records a world event", () => {
    const world = makeWorld();
    world.tick = 29;
    const first = makeAgent("first", 4, 4, [34], 0);
    const second = makeAgent("second", 5, 4, [180], 0);
    world.agents.push(first, second);

    stepWorld(world);

    expect(world.events.some((event) =>
      event.kind === "knowledge_shared" &&
      event.message.includes("FIRST") &&
      event.message.includes("SECOND")
    )).toBe(true);
    expect(first.exploredTiles).toContain(180);
    expect(second.exploredTiles).toContain(34);
  });
});


describe("recent personal experiences shared between neighbours", () => {
  it("lets neighbours remember one another's recent practical work", () => {
    const world = makeWorld();
    world.tick = 120;
    const first = makeAgent("first", 4, 4, []);
    const second = makeAgent("second", 5, 4, []);
    first.memories = [{ id: "event-first-food", tick: 110, kind: "gather_food",
      summary: "FIRST gathered 2 wild food for the settlement.", x: 4, y: 4 }];
    second.memories = [{ id: "event-second-fish", tick: 112, kind: "fish",
      summary: "SECOND caught 1 fish for the settlement.", x: 5, y: 4 }];
    world.agents.push(first, second);
    const exchanges = exchangeNearbyMapKnowledge(world);
    expect(exchanges[0]?.sharedMemoryCount).toBe(2);
    expect(second.memories?.some((memory) => memory.id === "event-first-food" && memory.sourceAgentName === first.name)).toBe(true);
    expect(first.memories?.some((memory) => memory.id === "event-second-fish" && memory.sourceAgentName === second.name)).toBe(true);
  });

  it("does not relay a newly heard story through a chain in the same interval", () => {
    const world = makeWorld();
    world.tick = 120;
    const first = makeAgent("first", 4, 4, []);
    const middle = makeAgent("middle", 6, 4, []);
    const last = makeAgent("last", 8, 4, []);
    first.memories = [{ id: "event-private-harvest", tick: 118, kind: "gather_food",
      summary: "FIRST harvested a nearby food patch.", x: 4, y: 4 }];
    world.agents.push(first, middle, last);
    exchangeNearbyMapKnowledge(world);
    expect(middle.memories?.some((memory) => memory.id === "event-private-harvest")).toBe(true);
    expect((last.memories ?? []).some((memory) => memory.id === "event-private-harvest")).toBe(false);
  });

  it("does not repeatedly share an experience the neighbour already knows", () => {
    const world = makeWorld();
    world.tick = 120;
    const first = makeAgent("first", 4, 4, []);
    const second = makeAgent("second", 5, 4, []);
    const memory = { id: "event-old-food", tick: 118, kind: "gather_food", summary: "FIRST gathered food.", x: 4, y: 4 };
    first.memories = [memory];
    second.memories = [{ ...memory, sourceAgentId: first.id, sourceAgentName: first.name, learnedAtTick: 119 }];
    world.agents.push(first, second);
    expect(exchangeNearbyMapKnowledge(world)).toEqual([]);
  });
});
