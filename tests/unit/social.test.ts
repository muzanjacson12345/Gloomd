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
      sharedTileCount: 2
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
