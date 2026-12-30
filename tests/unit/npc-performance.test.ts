import { describe, expect, it } from "vitest";
import { advanceAgentOneStep } from "../../src/core/movement";
import { isOccupiedByOtherAgent } from "../../src/core/pathfinding";
import { nearestShelterRestTarget, nearestStockpileAccess } from "../../src/core/simulation";
import { isWorksiteReserved, releaseWorksite, reserveWorksite } from "../../src/core/reservations";
import { computeVisibleTiles } from "../../src/core/vision";
import type { Agent, Tile, WorldState } from "../../src/core/types";

function makeWorld(): WorldState {
  const tiles: Tile[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => ({
      terrain: "grassland", elevation: 0.4, moisture: 0.5,
      waterKind: "none", walkable: true
    }))
  );
  return {
    seed: 1, randomState: 1, width: 8, height: 8, tiles, resources: [],
    stockpile: { id: "store", x: 4, y: 4,
      inventory: { wood: 0, stone: 0, food: 0, fish: 0 }, capacityPerResource: 120 },
    buildings: [], agents: [], tick: 1, events: []
  };
}

function makeAgent(id: string, x: number, y: number, overrides: Partial<Agent> = {}): Agent {
  return {
    id, name: id, ageYears: 25, x, y,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 0, thirst: 0, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "generalist", currentGoal: "wait", perceptionRadius: 8,
    alive: true, homeId: null, buildingId: null, ...overrides
  };
}

describe("NPC simulation performance safeguards", () => {
  it("keeps a valid stockpile route instead of searching for the same access tile again", () => {
    const world = makeWorld();
    const savedPath = [{ x: 2, y: 1 }, { x: 3, y: 2 }, { x: 4, y: 3 }];
    const agent = makeAgent("carrier", 1, 1, {
      currentGoal: "deliver_food", destination: { x: 4, y: 3 }, plannedPath: savedPath
    });
    world.agents.push(agent);
    const target = nearestStockpileAccess(world, agent);
    expect(target?.point).toEqual({ x: 4, y: 3 });
    expect(target?.path).toBe(savedPath);
  });

  it("reuses a valid approach to the inhabitant's assigned home during sleep", () => {
    const world = makeWorld();
    world.buildings.push(
      {
        id: "home", kind: "shelter", x: 5, y: 5, status: "complete",
        workDone: 12, workRequired: 12, builderId: "builder"
      },
      {
        id: "stranger-home", kind: "shelter", x: 1, y: 3, status: "complete",
        workDone: 12, workRequired: 12, builderId: "other-builder"
      }
    );
    const savedPath = [{ x: 2, y: 1 }, { x: 3, y: 2 }, { x: 4, y: 3 }, { x: 5, y: 4 }];
    const agent = makeAgent("tired", 1, 1, {
      currentGoal: "sleep",
      homeId: "home",
      destination: { x: 5, y: 4 },
      plannedPath: savedPath
    });
    world.agents.push(agent);
    const target = nearestShelterRestTarget(world, agent);
    expect(target?.point).toEqual({ x: 5, y: 4 });
    expect(target?.path).toBe(savedPath);
  });

  it("does not send an unhoused inhabitant to a stranger's shelter to rest", () => {
    const world = makeWorld();
    world.buildings.push({
      id: "stranger-home", kind: "shelter", x: 2, y: 1, status: "complete",
      workDone: 12, workRequired: 12, builderId: "other-builder"
    });
    const agent = makeAgent("unhoused", 1, 1, { currentGoal: "rest", homeId: null });
    world.agents.push(agent);
    expect(nearestShelterRestTarget(world, agent)).toBeNull();
  });

  it("updates occupied-tile lookup as each inhabitant commits a move", () => {
    const world = makeWorld();
    const walker = makeAgent("walker", 1, 1);
    const blocker = makeAgent("blocker", 2, 1);
    world.agents.push(walker, blocker);
    expect(isOccupiedByOtherAgent(world, walker.id, { x: 2, y: 1 })).toBe(true);
    expect(advanceAgentOneStep(world, blocker, { x: 3, y: 1 })).toBe(true);
    expect(isOccupiedByOtherAgent(world, walker.id, { x: 2, y: 1 })).toBe(false);
    expect(isOccupiedByOtherAgent(world, walker.id, { x: 3, y: 1 })).toBe(true);
  });

  it("reuses line-of-sight results but invalidates them when a new building blocks vision", () => {
    const world = makeWorld();
    const origin = { x: 1, y: 1 };
    const first = computeVisibleTiles(world, origin, 5);
    const repeated = computeVisibleTiles(world, origin, 5);
    expect(repeated).toBe(first);
    expect(first).toContainEqual({ x: 3, y: 1 });
    world.buildings.push({
      id: "vision-blocker", kind: "shelter", x: 2, y: 1, status: "complete",
      workDone: 12, workRequired: 12, builderId: "builder"
    });
    const afterBuilding = computeVisibleTiles(world, origin, 5);
    expect(afterBuilding).not.toBe(first);
    expect(afterBuilding).toContainEqual({ x: 2, y: 1 });
    expect(afterBuilding).not.toContainEqual({ x: 3, y: 1 });
  });

  it("keeps reservation indexes correct when claims are released and reassigned", () => {
    const world = makeWorld();
    const first = makeAgent("first", 1, 1);
    const second = makeAgent("second", 2, 1);
    world.agents.push(first, second);
    expect(reserveWorksite(world, first.id, "resource", "food-patch", 3, 3)).toBe(true);
    expect(isWorksiteReserved(world, "resource", "food-patch", second.id)).toBe(true);
    releaseWorksite(world, first.id, "resource", "food-patch");
    expect(isWorksiteReserved(world, "resource", "food-patch", second.id)).toBe(false);
    expect(reserveWorksite(world, second.id, "resource", "food-patch", 3, 3)).toBe(true);
    expect(isWorksiteReserved(world, "resource", "food-patch", first.id)).toBe(true);
  });
});
