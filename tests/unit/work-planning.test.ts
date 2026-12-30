import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import type { Agent, AgentRole, ResourceKind, WorldState } from "../../src/core/types";
import { buildSettlementWorkPlan } from "../../src/core/work-planning";

function makeWorld(): WorldState {
  const world = createWorld(31, { width: 32, height: 32 });
  world.agents = [];
  world.resources = [];
  world.buildings = [];
  world.stockpile.inventory = { wood: 0, stone: 0, food: 0, fish: 0 };
  world.stockpile.capacityPerResource = 120;
  return world;
}

function makeAgent(id: string, alive = true): Agent {
  return {
    id,
    name: id,
    ageYears: 28,
    x: 2,
    y: 2,
    traits: { curiosity: 0.5, diligence: 0.7, sociability: 0.5 },
    needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "generalist" satisfies AgentRole,
    currentGoal: "wait",
    perceptionRadius: 12,
    alive,
    homeId: null,
    buildingId: null
  };
}

function addResource(
  world: WorldState,
  id: string,
  kind: ResourceKind,
  quantity: number,
  expiresAtTick?: number
): void {
  world.resources.push({
    id,
    kind,
    x: 4 + world.resources.length,
    y: 4,
    quantity,
    maxQuantity: Math.max(0, quantity),
    regrowEveryTicks: null,
    ...(expiresAtTick === undefined ? {} : { expiresAtTick })
  });
}

const noReachableFarmOrFish = {
  actionableFarmWorksites: 0,
  reachableFisherCount: 0
};

describe("settlement work planning", () => {
  it("counts only living inventories as committed food and materials", () => {
    const world = makeWorld();
    const living = makeAgent("living");
    living.inventory = { food: 2, fish: 1, wood: 1, stone: 1 };
    const dead = makeAgent("dead", false);
    dead.inventory = { food: 50, fish: 50, wood: 50, stone: 50 };
    world.agents.push(living, dead);

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.population).toBe(1);
    expect(plan.food.committedUnits).toBe(3);
    expect(plan.food.deficitUnits).toBe(1);
    expect(plan.materials.wood.committedUnits).toBe(1);
    expect(plan.materials.stone.committedUnits).toBe(1);
    expect(plan.staffing.foodWorkers).toBe(1);
  });

  it("returns no worker slots for an empty settlement", () => {
    const world = makeWorld();
    addResource(world, "food-patch", "wild_food", 4);
    addResource(world, "wood-patch", "wood", 4);

    const plan = buildSettlementWorkPlan(world, {
      actionableFarmWorksites: 4,
      reachableFisherCount: 4
    });

    expect(plan.population).toBe(0);
    expect(plan.staffing).toEqual({
      foodWorkers: 0,
      fisherWorkers: 0,
      foragerWorkers: 0,
      farmerWorkers: 0,
      haulerWorkers: 0,
      builderWorkers: 0
    });
  });

  it("ignores depleted and expired resource nodes when counting worksites", () => {
    const world = makeWorld();
    world.tick = 20;
    world.agents.push(makeAgent("worker"));
    addResource(world, "expired-food", "wild_food", 3, 20);
    addResource(world, "depleted-food", "wild_food", 0);
    addResource(world, "live-fish", "fish", 2, 21);
    addResource(world, "live-wood", "wood", 3);

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.food.wildFoodWorksites).toBe(0);
    expect(plan.food.fishWorksites).toBe(1);
    expect(plan.materials.wood.worksiteCount).toBe(1);
  });

  it("does not allocate fishers when no reachable fisher candidate exists", () => {
    const world = makeWorld();
    world.agents.push(...Array.from({ length: 5 }, (_, index) => makeAgent("worker-" + index)));
    addResource(world, "fish-patch", "fish", 20);

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.food.deficitUnits).toBeGreaterThan(0);
    expect(plan.staffing.fisherWorkers).toBe(0);
    expect(plan.staffing.foragerWorkers).toBe(1);
  });

  it("limits builder slots to unhoused inhabitants and funded work", () => {
    const world = makeWorld();
    world.agents.push(makeAgent("one"), makeAgent("two"));
    world.stockpile.inventory.wood = 25;
    world.stockpile.inventory.stone = 10;
    world.buildings.push(
      { id: "project-a", kind: "shelter", x: 5, y: 5, status: "under_construction", workDone: 0, workRequired: 12, builderId: "gone-a" },
      { id: "project-b", kind: "shelter", x: 6, y: 5, status: "under_construction", workDone: 0, workRequired: 12, builderId: "gone-b" },
      { id: "project-c", kind: "shelter", x: 7, y: 5, status: "under_construction", workDone: 0, workRequired: 12, builderId: "gone-c" }
    );

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.housing.fundedShelterBundles).toBe(5);
    expect(plan.housing.activeProjects).toBe(3);
    expect(plan.housing.desiredBuilders).toBe(2);
    expect(plan.staffing.builderWorkers).toBe(2);
  });

  it("does not request shelter materials for a fully housed settlement", () => {
    const world = makeWorld();
    const housed = Array.from({ length: 12 }, (_, index) => {
      const agent = makeAgent("housed-" + index);
      agent.homeId = "home";
      return agent;
    });
    world.agents.push(...housed);
    world.buildings.push({
      id: "home",
      kind: "shelter",
      x: 10,
      y: 10,
      status: "complete",
      workDone: 12,
      workRequired: 12,
      builderId: "builder",
      capacity: 20
    });
    addResource(world, "wood", "wood", 30);
    addResource(world, "stone", "stone", 20);

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.housing.unhoused).toBe(0);
    expect(plan.housing.requiredShelterBundles).toBe(0);
    expect(plan.materials.wood.targetUnits).toBe(0);
    expect(plan.materials.stone.targetUnits).toBe(0);
    expect(plan.staffing.haulerWorkers).toBe(0);
  });

  it("does not request another material bundle when spare completed shelter capacity fits the whole family", () => {
    const world = makeWorld();
    const family = Array.from({ length: 3 }, (_, index) => {
      const agent = makeAgent("family-" + index);
      agent.householdId = "family";
      return agent;
    });
    const housemates = Array.from({ length: 2 }, (_, index) => {
      const agent = makeAgent("housemate-" + index);
      agent.homeId = "shared-home";
      return agent;
    });
    world.agents.push(...family, ...housemates);
    world.households = [{
      id: "family",
      memberIds: family.map(agent => agent.id),
      guardianIds: family.slice(0, 2).map(agent => agent.id),
      homeBuildingId: null
    }];
    world.buildings.push({
      id: "shared-home",
      kind: "shelter",
      x: 10,
      y: 10,
      status: "complete",
      workDone: 12,
      workRequired: 12,
      builderId: "builder",
      capacity: 5
    });

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.housing.unhoused).toBe(3);
    expect(plan.housing.requiredShelterBundles).toBe(0);
    expect(plan.materials.wood.targetUnits).toBe(0);
    expect(plan.materials.stone.targetUnits).toBe(0);
    expect(plan.staffing.builderWorkers).toBe(0);
  });

  it("plans a complete material bundle when no single existing shelter can fit the family", () => {
    const world = makeWorld();
    const family = Array.from({ length: 3 }, (_, index) => {
      const agent = makeAgent("family-" + index);
      agent.householdId = "family";
      return agent;
    });
    const housemates = Array.from({ length: 2 }, (_, index) => {
      const agent = makeAgent("housemate-" + index);
      agent.homeId = "full-home";
      return agent;
    });
    world.agents.push(...family, ...housemates);
    world.households = [{
      id: "family",
      memberIds: family.map(agent => agent.id),
      guardianIds: family.slice(0, 2).map(agent => agent.id),
      homeBuildingId: null
    }];
    world.buildings.push({
      id: "full-home",
      kind: "shelter",
      x: 10,
      y: 10,
      status: "complete",
      workDone: 12,
      workRequired: 12,
      builderId: "builder",
      capacity: 4
    });
    addResource(world, "wood", "wood", 10);
    addResource(world, "stone", "stone", 4);

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.housing.unhoused).toBe(3);
    expect(plan.housing.requiredShelterBundles).toBe(1);
    expect(plan.materials.wood.targetUnits).toBe(5);
    expect(plan.materials.stone.targetUnits).toBe(2);
    expect(plan.staffing.builderWorkers).toBe(0);
    expect(plan.staffing.haulerWorkers).toBeGreaterThan(0);
  });

  it("counts active construction capacity before asking for another shelter bundle", () => {
    const world = makeWorld();
    const family = Array.from({ length: 3 }, (_, index) => {
      const agent = makeAgent("family-" + index);
      agent.householdId = "family";
      return agent;
    });
    world.agents.push(...family);
    world.households = [{
      id: "family",
      memberIds: family.map(agent => agent.id),
      guardianIds: family.slice(0, 2).map(agent => agent.id),
      homeBuildingId: null
    }];
    world.buildings.push({
      id: "active-project",
      kind: "shelter",
      x: 10,
      y: 10,
      status: "under_construction",
      workDone: 4,
      workRequired: 12,
      builderId: "builder",
      capacity: 5
    });

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.housing.activeProjects).toBe(1);
    expect(plan.housing.requiredShelterBundles).toBe(0);
    expect(plan.materials.wood.targetUnits).toBe(0);
    expect(plan.materials.stone.targetUnits).toBe(0);
    expect(plan.staffing.builderWorkers).toBe(1);
  });

  it("keeps material reserve targets within stockpile capacity", () => {
    const world = makeWorld();
    world.stockpile.capacityPerResource = 4;
    world.agents.push(...Array.from({ length: 5 }, (_, index) => makeAgent("worker-" + index)));
    addResource(world, "wood-patch", "wood", 5);
    addResource(world, "stone-patch", "stone", 5);

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.materials.wood.targetUnits).toBe(0);
    expect(plan.materials.stone.targetUnits).toBe(0);
    expect(plan.materials.preferredKind).toBeNull();
    expect(plan.staffing.haulerWorkers).toBe(0);
  });

  it("packs ten unpartnered unhoused residents into two planned shelter bundles", () => {
    const world = makeWorld();
    world.agents.push(...Array.from({ length: 10 }, (_, index) => makeAgent("single-" + index)));

    const plan = buildSettlementWorkPlan(world, noReachableFarmOrFish);

    expect(plan.housing.unhoused).toBe(10);
    expect(plan.housing.requiredShelterBundles).toBe(2);
    expect(plan.materials.wood.targetUnits).toBe(10);
    expect(plan.materials.stone.targetUnits).toBe(4);
  });

  it("returns the same plan for the same world state", () => {
    const world = makeWorld();
    world.agents.push(...Array.from({ length: 3 }, (_, index) => makeAgent("worker-" + index)));
    addResource(world, "food", "wild_food", 3);
    addResource(world, "wood", "wood", 5);

    const first = buildSettlementWorkPlan(world, { actionableFarmWorksites: 1, reachableFisherCount: 0 });
    const second = buildSettlementWorkPlan(world, { actionableFarmWorksites: 1, reachableFisherCount: 0 });

    expect(second).toEqual(first);
  });
});
