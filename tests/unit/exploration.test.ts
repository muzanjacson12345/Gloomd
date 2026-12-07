import { describe, expect, it } from "vitest";
import { findNearestUnexploredRoute, getTileKnowledgeState, hasExploredTile, publishAgentExploration, recordAgentExploration } from "../../src/core/exploration";
import { createWorld } from "../../src/core/world-generation";
import type { Agent } from "../../src/core/types";

function makeAgent(x = 8, y = 8): Agent {
  return {
    id: "scout",
    name: "Ari",
    ageYears: 25,
    x,
    y,
    traits: { curiosity: 0.9, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 0, thirst: 0, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "generalist",
    currentGoal: "explore",
    perceptionRadius: 12,
    sightRadius: 2,
    exploredTiles: [],
    explorationTarget: null,
    explorationComplete: false,
    explorationRecordIndex: -1,
    alive: true,
    homeId: null,
    buildingId: null
  };
}

function flatWorld(seed: number) {
  const world = createWorld(seed, { width: 16, height: 16 });
  for (const row of world.tiles) for (const tile of row) {
    tile.terrain = "grassland";
    tile.waterKind = "none";
    tile.walkable = true;
  }
  return world;
}

describe("inhabitant exploration memory", () => {
  it("remembers visible tiles and does not re-record the same position", () => {
    const world = flatWorld(88);
    const agent = makeAgent();
    expect(recordAgentExploration(world, agent)).toBe(true);
    const remembered = agent.exploredTiles ?? [];
    expect(remembered.length).toBeGreaterThan(1);
    expect(hasExploredTile(agent, agent.y * world.width + agent.x)).toBe(true);
    expect(recordAgentExploration(world, agent)).toBe(false);
    expect(agent.exploredTiles).toEqual(remembered);
  });

  it("chooses an unvisited reachable tile and stops when all reachable ground is known", () => {
    const world = flatWorld(89);
    const agent = makeAgent();
    recordAgentExploration(world, agent);
    const route = findNearestUnexploredRoute(world, agent);
    expect(route).not.toBeNull();
    expect(route?.path.length).toBeGreaterThan(0);
    expect(hasExploredTile(agent, route!.point.y * world.width + route!.point.x)).toBe(false);

    agent.exploredTiles = Array.from({ length: world.width * world.height }, (_, index) => index);
    agent.explorationComplete = false;
    expect(findNearestUnexploredRoute(world, agent)).toBeNull();
    expect(agent.explorationComplete).toBe(true);
  });

  it("keeps discoveries private until an inhabitant returns and publishes them", () => {
    const world = flatWorld(91);
    const first = makeAgent(8, 8);
    const second = makeAgent(8, 8);
    world.agents = [first, second];
    recordAgentExploration(world, first);

    const privateIndex = first.exploredTiles?.[0] ?? -1;
    expect(world.exploredTiles).toEqual([]);
    expect(getTileKnowledgeState(world, privateIndex)).toBe("personal");
    expect(hasExploredTile(second, privateIndex, world)).toBe(false);

    const published = publishAgentExploration(world, first);
    expect(published).toBeGreaterThan(1);
    expect(getTileKnowledgeState(world, privateIndex)).toBe("shared");
    expect(hasExploredTile(second, privateIndex, world)).toBe(true);

    const route = findNearestUnexploredRoute(world, second);
    expect(route).not.toBeNull();
    expect(world.exploredTiles).not.toContain(route!.point.y * world.width + route!.point.x);
  });

  it("expands memory after moving into a different area", () => {
    const world = flatWorld(90);
    const agent = makeAgent(3, 3);
    recordAgentExploration(world, agent);
    const before = agent.exploredTiles?.length ?? 0;
    agent.x = 11;
    agent.y = 11;
    expect(recordAgentExploration(world, agent)).toBe(true);
    expect(agent.exploredTiles?.length).toBeGreaterThan(before);
  });
  it("chooses a different reachable frontier when the nearest one is already claimed", () => {
    const world = flatWorld(92);
    const agent = makeAgent();
    recordAgentExploration(world, agent);
    const first = findNearestUnexploredRoute(world, agent);
    expect(first).not.toBeNull();
    if (!first) return;
    const firstIndex = first.point.y * world.width + first.point.x;

    const second = findNearestUnexploredRoute(world, agent, new Set([firstIndex]));
    expect(second).not.toBeNull();
    expect(second?.point).not.toEqual(first.point);
  });


  it("does not count tiles already shared by the settlement as personal discoveries", () => {
    const world = flatWorld(93);
    const first = makeAgent(8, 8);
    recordAgentExploration(world, first);
    publishAgentExploration(world, first);

    const second = makeAgent(9, 8);
    recordAgentExploration(world, second);

    const shared = new Set(world.exploredTiles ?? []);
    expect(second.exploredTiles?.length).toBeGreaterThan(0);
    expect((second.exploredTiles ?? []).every((index) => !shared.has(index))).toBe(true);
    expect((world.exploredTiles ?? []).every((index) => hasExploredTile(second, index, world))).toBe(true);
  });


  it("does not route an expedition through unknown intermediate tiles", () => {
    const world = flatWorld(94), agent = makeAgent(8, 8);
    agent.exploredTiles = [8 * world.width + 8, 8 * world.width + 7];
    const route = findNearestUnexploredRoute(world, agent);
    expect(route).not.toBeNull();
    if (route) expect(route.path.slice(0, -1).every((point) =>
      hasExploredTile(agent, point.y * world.width + point.x, world)
    )).toBe(true);
  });
});