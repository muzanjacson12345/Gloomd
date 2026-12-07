import { describe, expect, it } from "vitest";
import { advanceAgentOneStep, getAgentMovementPreview, getAgentVisualPosition, getCarriedLoadMultiplier, getMovementStepCost, repairBlockedMovementPath } from "../../src/core/movement";
import type { Agent, Tile, WorldState } from "../../src/core/types";
function makeWorld(): WorldState {
  const tiles: Tile[][] = Array.from({ length: 4 }, () =>
    Array.from({ length: 4 }, () => ({ terrain: "grassland", elevation: 0.4, moisture: 0.4, waterKind: "none", walkable: true }))
  );
  return { seed: 1, randomState: 1, width: 4, height: 4, tiles, resources: [],
    stockpile: { id: "store", x: 3, y: 3, inventory: { food: 0, fish: 0, wood: 0, stone: 0 }, capacityPerResource: 120 },
    buildings: [], agents: [], tick: 0, events: [] };
}
function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return { id: "walker", name: "Ari", ageYears: 25, x: 0, y: 0,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 0, thirst: 0, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "generalist", currentGoal: "explore", perceptionRadius: 8,
    alive: true, homeId: null, buildingId: null, movementProgress: 0, ...overrides };
}
describe("authoritative movement cost", () => {
  it("takes longer to move diagonally than cardinally", () => {
    const world = makeWorld(), agent = makeAgent();
    expect(getMovementStepCost(world, agent, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(1);
    expect(getMovementStepCost(world, agent, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeCloseTo(Math.SQRT2, 8);
  });
  it("accumulates movement work before committing a diagonal grid step", () => {
    const world = makeWorld(), agent = makeAgent();
    expect(advanceAgentOneStep(world, agent, { x: 1, y: 1 })).toBe(false);
    expect(agent.x).toBe(0); expect(agent.y).toBe(0); expect(agent.movementProgress).toBe(1);
    expect(advanceAgentOneStep(world, agent, { x: 1, y: 1 })).toBe(true);
    expect(agent.x).toBe(1); expect(agent.y).toBe(1);
    expect(agent.lastMovementCost).toBeCloseTo(Math.SQRT2, 8);
    expect(agent.movementProgress).toBeCloseTo(2 - Math.SQRT2, 8);
  });
  it("renders a partial step while leaving authoritative grid coordinates unchanged", () => {
    const world = makeWorld(), agent = makeAgent();
    agent.plannedPath = [{ x: 1, y: 1 }];
    expect(advanceAgentOneStep(world, agent, { x: 1, y: 1 })).toBe(false);
    const preview = getAgentMovementPreview(world, agent);
    expect(agent.x).toBe(0);
    expect(agent.y).toBe(0);
    expect(preview?.x).toBeCloseTo(1 / Math.SQRT2, 8);
    expect(preview?.y).toBeCloseTo(1 / Math.SQRT2, 8);
  });

  it("shows and commits movement into a tile currently occupied by another villager", () => {
    const world = makeWorld();
    const blocker = makeAgent({ id: "blocker", x: 1, y: 0 });
    const mover = makeAgent({
      id: "mover", x: 0, y: 0,
      plannedPath: [{ x: 1, y: 0 }],
      movementProgress: 0.5
    });
    world.agents = [blocker, mover];

    expect(getAgentMovementPreview(world, mover)).not.toBeNull();
    expect(advanceAgentOneStep(world, mover, { x: 1, y: 0 })).toBe(true);
    expect(mover.x).toBe(blocker.x);
    expect(mover.y).toBe(blocker.y);
  });

  it("does not replace an in-flight committed-step animation with the next-step preview", () => {
    const world = makeWorld(), agent = makeAgent();
    agent.plannedPath = [{ x: 1, y: 1 }];
    agent.movementProgress = 1;
    const animated = { x: 0.25, y: 0.25 };
    expect(getAgentVisualPosition(world, agent, animated)).toEqual(animated);
  });


  it("replans around a building that appears on an already-planned route", () => {
    const world = makeWorld();
    const agent = makeAgent({ x: 0, y: 0 });
    const original = [{ x: 1, y: 0 }, { x: 2, y: 0 }];
    world.buildings.push({
      id: "new-obstacle",
      kind: "shelter",
      x: 1,
      y: 0,
      status: "complete",
      workDone: 12,
      workRequired: 12,
      builderId: "builder"
    });

    const repaired = repairBlockedMovementPath(world, agent, { x: 2, y: 0 }, original);

    expect(repaired).not.toBeNull();
    expect(repaired?.[0]).not.toEqual({ x: 1, y: 0 });
    expect(repaired?.at(-1)).toEqual({ x: 2, y: 0 });
  });

  it("slows travel through forests and hills", () => {
    const world = makeWorld(), agent = makeAgent();
    const grass = getMovementStepCost(world, agent, { x: 0, y: 0 }, { x: 1, y: 0 });
    world.tiles[0]![1]!.terrain = "forest";
    const forest = getMovementStepCost(world, agent, { x: 0, y: 0 }, { x: 1, y: 0 });
    world.tiles[0]![1]!.terrain = "hill";
    const hill = getMovementStepCost(world, agent, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(forest).toBeGreaterThan(grass); expect(hill).toBeGreaterThan(forest);
  });
  it("slows loaded inhabitants", () => {
    const world = makeWorld(), empty = makeAgent();
    const loaded = makeAgent({ inventory: { food: 2, fish: 1, wood: 3, stone: 2 } });
    expect(getCarriedLoadMultiplier(empty)).toBe(1);
    expect(getMovementStepCost(world, loaded, { x: 0, y: 0 }, { x: 1, y: 0 }))
      .toBeGreaterThan(getMovementStepCost(world, empty, { x: 0, y: 0 }, { x: 1, y: 0 }));
  });
});
