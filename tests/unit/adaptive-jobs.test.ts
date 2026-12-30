import { describe, expect, it } from "vitest";
import { stepWorld } from "../../src/core/simulation";
import { createWorld } from "../../src/core/world-generation";
import type { Agent, AgentRole, WorldState } from "../../src/core/types";

function makeWorld(size = 32): WorldState {
  const world = createWorld(31, { width: size, height: size });
  for (const row of world.tiles) {
    for (const tile of row) {
      tile.terrain = "grassland";
      tile.waterKind = "none";
      tile.walkable = true;
    }
  }
  world.resources = [];
  world.farmPlots = [];
  world.farmSeedBank = 0;
  world.agents = [];
  world.stockpile.inventory = { wood: 0, stone: 0, food: 0, fish: 0 };
  return world;
}

function makeWorker(id: string, role: AgentRole, homeId: string | null): Agent {
  return {
    id,
    name: id,
    ageYears: 28,
    x: 2,
    y: 2,
    traits: { curiosity: 0.5, diligence: 0.7, sociability: 0.5 },
    needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    skills: { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 0 },
    roleChangedTick: 0,
    role,
    currentGoal: "explore",
    perceptionRadius: 12,
    sightRadius: 7,
    destination: null,
    plannedPath: [],
    starvationTicks: 0,
    dehydrationTicks: 0,
    alive: true,
    homeId,
    buildingId: null
  };
}

describe("adaptive work allocation", () => {
  it("waits for the review interval, then assigns foragers when the shared meal reserve is short", () => {
    const world = makeWorld();
    const first = makeWorker("worker-a", "generalist", "home-a");
    const second = makeWorker("worker-b", "generalist", "home-b");
    world.buildings.push(
      { id: "home-a", kind: "shelter", x: 8, y: 8, status: "complete", workDone: 12, workRequired: 12, builderId: "test", capacity: 2, dependentCapacity: 1 },
      { id: "home-b", kind: "shelter", x: 12, y: 8, status: "complete", workDone: 12, workRequired: 12, builderId: "test", capacity: 2, dependentCapacity: 1 }
    );
    world.buildings.push(
      { id: "home-a", kind: "shelter", x: 8, y: 8, status: "complete", workDone: 12, workRequired: 12, builderId: "test", capacity: 2, dependentCapacity: 1 },
      { id: "home-b", kind: "shelter", x: 12, y: 8, status: "complete", workDone: 12, workRequired: 12, builderId: "test", capacity: 2, dependentCapacity: 1 }
    );
    world.agents.push(first, second);
    world.stockpile.inventory.wood = 5;
    world.stockpile.inventory.stone = 2;
    world.resources.push({
      id: "local-meals",
      kind: "wild_food",
      x: 2,
      y: 2,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: 240
    });

    world.tick = 59;
    stepWorld(world);
    expect(world.agents.every((agent) => agent.role === "generalist")).toBe(true);

    world.tick = 119;
    stepWorld(world);

    expect(world.agents.filter((agent) => agent.role === "forager")).toHaveLength(1);
    expect(world.agents.filter((agent) => agent.role === "generalist")).toHaveLength(1);
    expect(world.events.some((event) => event.kind === "job_changed")).toBe(true);
  });

  it("assigns hauling while shelter materials are missing, then building after the recipe is stored", () => {
    const world = makeWorld();
    const worker = makeWorker("worker-a", "generalist", null);
    world.agents.push(worker);
    world.stockpile.inventory.food = 4;
    world.resources.push({
      id: "reachable-wood-for-hauler",
      kind: "wood",
      x: 3,
      y: 2,
      quantity: 5,
      maxQuantity: 5,
      regrowEveryTicks: null
    });
    world.tick = 119;

    stepWorld(world);
    expect(worker.role).toBe("hauler");
    expect(world.events.some((event) => event.kind === "job_changed" && event.message.includes("reserve"))).toBe(true);

    world.stockpile.inventory.wood = 5;
    world.stockpile.inventory.stone = 2;
    world.stockpile.inventory.food = 20;
    world.tick = 239;
    stepWorld(world);

    expect(worker.role).toBe("builder");
    expect(worker.buildingId).not.toBeNull();
    expect(world.events.some((event) => event.kind === "job_changed" && event.message.includes("building"))).toBe(true);
  });

  it("gains foraging experience when a forager actually gathers a resource", () => {
    const world = makeWorld();
    const worker = makeWorker("worker-a", "forager", "home-a");
    worker.needs.hunger = 65;
    world.agents.push(worker);
    world.resources.push({
      id: "meal-at-feet",
      kind: "wild_food",
      x: worker.x,
      y: worker.y,
      quantity: 2,
      maxQuantity: 2,
      regrowEveryTicks: 240
    });

    stepWorld(world, 5);

    expect(worker.skills?.foraging).toBeGreaterThan(0);
    expect(worker.inventory.food).toBe(1);
    expect(world.events.some((event) => event.kind === "gather_food")).toBe(true);
  });

  it("does not interrupt a recent assignment just because another job becomes slightly more useful", () => {
    const world = makeWorld();
    const worker = makeWorker("worker-a", "builder", "home-a");
    worker.roleChangedTick = 200;
    world.agents.push(worker);
    world.tick = 239;

    stepWorld(world);

    expect(worker.role).toBe("builder");
    expect(world.events.some((event) => event.kind === "job_changed")).toBe(false);
  });
  it("lets a different generalist scout when the first generalist has already mapped its reachable ground", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 2;
    world.stockpile.inventory.food = 2;
    const completed = makeWorker("worker-a", "generalist", "home-a");
    completed.explorationComplete = true;
    completed.explorationRecordIndex = completed.y * world.width + completed.x;
    completed.exploredTiles = [completed.y * world.width + completed.x];
    completed.explorationPublishedCount = 1;
    const available = makeWorker("worker-b", "generalist", "home-b");
    available.x = 8;
    available.y = 8;
    world.agents.push(completed, available);

    stepWorld(world);

    expect(completed.currentGoal).toBe("wait");
    expect(available.currentGoal).toBe("explore");
    expect(available.explorationTarget).not.toBeNull();
  });

  it("lets an unassigned worker gather actual shelter materials instead of waiting", () => {
    const world = makeWorld();
    world.stockpile.inventory.food = 1;
    const worker = makeWorker("worker-a", "generalist", null);
    world.resources.push({
      id: "nearby-wood",
      kind: "wood",
      x: 3,
      y: 2,
      quantity: 5,
      maxQuantity: 5,
      regrowEveryTicks: null
    });
    world.agents.push(worker);

    stepWorld(world, 8);

    expect(worker.currentGoal).toBe("gather_wood");
    expect(worker.inventory.wood).toBe(3);
    expect(world.resources[0]?.quantity).toBe(2);
  });

  it("lets a forager pass through a resting villager on a one-tile-wide food route", () => {
    const world = makeWorld(16);
    world.stockpile.x = 0;
    world.stockpile.y = 0;
    for (let y = 0; y < world.height; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const tile = world.tiles[y]?.[x];
        if (tile) tile.walkable = y === 4;
      }
    }

    const blocker = makeWorker("resting-worker", "generalist", "home-a");
    blocker.x = 3;
    blocker.y = 4;
    blocker.needs.energy = 0;

    const forager = makeWorker("passing-forager", "forager", "home-b");
    forager.x = 2;
    forager.y = 4;
    forager.needs.hunger = 65;

    world.agents.push(blocker, forager);
    world.resources.push({
      id: "food-beyond-resting-worker",
      kind: "wild_food",
      x: 4,
      y: 4,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: 240
    });

    stepWorld(world, 7);

    expect(forager.inventory.food).toBe(1);
    expect(forager.x).toBe(4);
    expect(forager.y).toBe(4);
  });

  it("sends a forager on a bounded resource search when no food is within local perception", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 2;
    const worker = makeWorker("worker-a", "forager", "home-a");
    worker.perceptionRadius = 1;
    const origin = { x: worker.x, y: worker.y };
    world.agents.push(worker);

    stepWorld(world);

    expect(worker.currentGoal).toBe("explore");
    expect(worker.explorationTarget).not.toBeNull();
    expect(worker.x !== origin.x || worker.y !== origin.y).toBe(true);
  });

  it("does not assign more builders than the number of complete shelter recipes in storage", () => {
    const world = makeWorld();
    world.stockpile.inventory = { wood: 5, stone: 2, food: 4, fish: 0 };
    const workers = Array.from({ length: 4 }, (_, index) =>
      makeWorker("worker-" + index, "generalist", null)
    );
    world.agents.push(...workers);
    world.tick = 119;

    stepWorld(world);

    expect(world.agents.filter((agent) => agent.role === "builder")).toHaveLength(1);
    expect(world.buildings.filter((building) => building.status === "under_construction")).toHaveLength(1);
  });

  it("lets an otherwise idle generalist help plant an already prepared shared field", () => {
    const world = makeWorld();
    world.stockpile.inventory.food = 1;
    world.farmSeedBank = 1;
    world.farmPlots = [{
      id: "prepared-field",
      x: 3,
      y: 2,
      stage: "prepared",
      growthProgress: 0,
      lastTendedTick: 0,
      soilMoisture: 0.5,
      dryStressTicks: 0,
      soilFertility: 1
    }];
    const worker = makeWorker("worker-a", "generalist", "home-a");
    world.agents.push(worker);

    stepWorld(world, 5);

    expect(world.farmPlots[0]?.stage).toBe("growing");
    expect(world.farmSeedBank).toBe(0);
    expect(worker.currentGoal).toBe("plant_crop");
    expect(worker.skills?.farming).toBeGreaterThan(0);
  });

  it("does not let flexible non-farmers create new fields", () => {
    const world = makeWorld();
    world.stockpile.inventory.food = 1;
    world.farmSeedBank = 1;
    const worker = makeWorker("worker-a", "generalist", "home-a");
    world.agents.push(worker);

    stepWorld(world);

    expect(world.farmPlots).toHaveLength(0);
    expect(worker.currentGoal).toBe("explore");
  });

  it("opens one additional distinct scout slot when all higher-priority work is covered", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 2;
    world.stockpile.inventory.food = 40;
    world.stockpile.inventory.wood = 20;
    world.stockpile.inventory.stone = 20;
    const homeIds = ["home-a", "home-b", "home-c", "home-d", "home-e"];
    world.buildings.push(...homeIds.map((id, index) => ({
      id,
      kind: "shelter" as const,
      x: 4 + index * 2,
      y: 12,
      status: "complete" as const,
      workDone: 12,
      workRequired: 12,
      builderId: "builder-" + id,
      capacity: 2,
      dependentCapacity: 1
    })));
    const workers = Array.from({ length: 10 }, (_, index) =>
      makeWorker("worker-" + index, "generalist", homeIds[Math.floor(index / 2)] ?? null)
    );
    workers.forEach((worker, index) => {
      worker.x = 8 + (index % 4);
      worker.y = 8 + Math.floor(index / 4);
    });
    world.agents.push(...workers);

    stepWorld(world);

    const scouts = workers.filter(worker => worker.explorationPhase === "outbound");
    expect(scouts).toHaveLength(3);
    expect(new Set(scouts.map(worker => worker.explorationTarget
      ? worker.explorationTarget.y * world.width + worker.explorationTarget.x
      : -1)).size).toBe(3);
    expect(workers.filter(worker => worker.currentGoal === "wait")).toHaveLength(7);
  });

  it("rotates scouting opportunities toward villagers with fewer published discoveries", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 2;
    world.stockpile.inventory.food = 40;
    world.stockpile.inventory.wood = 20;
    world.stockpile.inventory.stone = 20;
    const workers = Array.from({ length: 10 }, (_, index) =>
      makeWorker("worker-" + index, "generalist", "home-" + index)
    );
    workers.forEach((worker, index) => {
      worker.x = 8 + (index % 4);
      worker.y = 8 + Math.floor(index / 4);
    });
    workers[0]!.explorationPublishedCount = 100;
    world.agents.push(...workers);

    stepWorld(world);

    expect(workers[0]?.explorationPhase).not.toBe("outbound");
    expect(workers.slice(1, 4).every((worker) => worker.explorationPhase === "outbound")).toBe(true);
    expect(workers.filter((worker) => worker.explorationPhase === "outbound")).toHaveLength(3);
  });

  it("does not let returning scouts occupy an outbound scouting slot", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 2;
    world.stockpile.inventory.food = 2;
    const returning = makeWorker("worker-a", "generalist", "home-a");
    returning.x = 8;
    returning.y = 8;
    returning.explorationPhase = "returning";
    const nextScout = makeWorker("worker-b", "generalist", "home-b");
    world.agents.push(returning, nextScout);

    stepWorld(world);

    expect(returning.explorationPhase).toBe("returning");
    expect(nextScout.explorationPhase).toBe("outbound");
    expect(nextScout.currentGoal).toBe("explore");
  });

  it("does not gather a permanent wood-and-stone reserve after everyone is housed", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 2;
    world.stockpile.inventory.food = 2;
    const first = makeWorker("worker-a", "generalist", "shared-home");
    const second = makeWorker("worker-b", "generalist", "shared-home");
    second.x = 2;
    second.y = 3;
    world.buildings.push({
      id: "shared-home",
      kind: "shelter",
      x: 8,
      y: 8,
      status: "complete",
      workDone: 12,
      workRequired: 12,
      builderId: "builder",
      capacity: 2
    });
    world.resources.push(
      {
        id: "reserve-wood",
        kind: "wood",
        x: 4,
        y: 2,
        quantity: 5,
        maxQuantity: 5,
        regrowEveryTicks: null
      },
      {
        id: "reserve-stone",
        kind: "stone",
        x: 5,
        y: 2,
        quantity: 2,
        maxQuantity: 2,
        regrowEveryTicks: null
      }
    );
    world.agents.push(first, second);

    stepWorld(world, 80);

    expect(world.stockpile.inventory.wood).toBe(0);
    expect(world.stockpile.inventory.stone).toBe(0);
    expect(world.resources.map(resource => resource.quantity)).toEqual([5, 2]);
    expect(world.events.some((event) => event.kind === "gather_wood")).toBe(false);
    expect(world.events.some((event) => event.kind === "gather_stone")).toBe(false);
  });

  it("switches a worker from hauling to building once the shelter recipe is funded", () => {
    const world = makeWorld();
    world.stockpile.x = 2;
    world.stockpile.y = 2;
    world.stockpile.inventory.food = 8;
    const worker = makeWorker("worker-a", "generalist", null);
    worker.x = 2;
    worker.y = 3;
    world.agents.push(worker);
    world.resources.push({
      id: "reachable-wood-for-review",
      kind: "wood",
      x: 3,
      y: 2,
      quantity: 5,
      maxQuantity: 5,
      regrowEveryTicks: null
    });
    world.tick = 119;

    stepWorld(world);
    expect(worker.role).toBe("hauler");
    expect(world.events.some((event) => event.kind === "job_changed" && event.message.includes("reserve"))).toBe(true);

    world.stockpile.inventory.wood = 5;
    world.stockpile.inventory.stone = 2;
    world.stockpile.inventory.food = 8;
    world.tick = 239;
    stepWorld(world);

    expect(worker.role).toBe("builder");
    expect(worker.buildingId).not.toBeNull();
    expect(world.events.some((event) => event.kind === "job_changed" && event.message.includes("building"))).toBe(true);
  });

  it("reports no useful work when every reachable frontier is already mapped", () => {
    const world = makeWorld();
    world.stockpile.inventory.food = 40;
    const worker = makeWorker("fully-mapped", "generalist", "home");
    world.buildings.push({
      id: "home",
      kind: "shelter",
      x: 8,
      y: 8,
      status: "complete",
      workDone: 12,
      workRequired: 12,
      builderId: "builder",
      capacity: 5
    });
    worker.explorationComplete = true;
    worker.exploredTiles = Array.from({ length: world.width * world.height }, (_, index) => index);
    worker.explorationPublishedCount = worker.exploredTiles.length;
    world.exploredTiles = [...worker.exploredTiles];
    world.agents.push(worker);

    stepWorld(world);

    expect(worker.currentGoal).toBe("wait");
    expect(worker.explorationPhase).not.toBe("outbound");
  });

  it("continues scouting beyond fourteen tiles from the stockpile when the local frontier is explored", () => {
    const world = makeWorld(64);
    world.stockpile.x = 32;
    world.stockpile.y = 32;
    world.stockpile.inventory.food = 1;
    const worker = makeWorker("worker-a", "generalist", "home-a");
    worker.x = 33;
    worker.y = 32;
    worker.sightRadius = 0;
    worker.explorationRecordIndex = -1;
    worker.exploredTiles = [];
    worker.explorationPublishedCount = 0;
    world.agents.push(worker);

    stepWorld(world, 24);

    expect(Math.abs(worker.x - world.stockpile.x) + Math.abs(worker.y - world.stockpile.y)).toBeGreaterThan(14);
    expect(worker.explorationPhase).toBe("outbound");
  });


  it("does not maintain population-proportional material reserves after a ten-person settlement is housed", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 2;
    world.stockpile.inventory.food = 100;
    const homeIds = ["ten-person-home-a", "ten-person-home-b", "ten-person-home-c", "ten-person-home-d", "ten-person-home-e"];
    world.buildings.push(...homeIds.map((id, index) => ({
      id,
      kind: "shelter" as const,
      x: 8 + index * 2,
      y: 8,
      status: "complete" as const,
      workDone: 12,
      workRequired: 12,
      builderId: "builder-" + id,
      capacity: 2,
      dependentCapacity: 1
    })));
    world.resources.push(
      {
        id: "ten-person-wood",
        kind: "wood",
        x: 4,
        y: 2,
        quantity: 10,
        maxQuantity: 10,
        regrowEveryTicks: null
      },
      {
        id: "ten-person-stone",
        kind: "stone",
        x: 5,
        y: 2,
        quantity: 4,
        maxQuantity: 4,
        regrowEveryTicks: null
      }
    );
    world.agents.push(...Array.from({ length: 10 }, (_, index) =>
      makeWorker(
        "reserve-worker-" + index,
        "generalist",
        homeIds[Math.floor(index / 2)] ?? null
      )
    ));
    world.tick = 29;

    stepWorld(world, 400);

    expect(world.stockpile.inventory.wood).toBe(0);
    expect(world.stockpile.inventory.stone).toBe(0);
    expect(world.resources.map(resource => resource.quantity)).toEqual([10, 4]);
    expect(world.events.some((event) => event.kind === "gather_wood")).toBe(false);
    expect(world.events.some((event) => event.kind === "gather_stone")).toBe(false);
  });


  it("gathers available stone when wood is preferred but no reachable wood exists", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 2;
    world.stockpile.inventory.food = 20;
    const worker = makeWorker("worker-a", "generalist", "home-a");
    world.agents.push(worker);
    world.resources.push({
      id: "only-stone",
      kind: "stone",
      x: 4,
      y: 2,
      quantity: 2,
      maxQuantity: 2,
      regrowEveryTicks: null
    });
    world.tick = 89;

    stepWorld(world, 10);

    expect(worker.role).toBe("hauler");
    expect(world.resources[0]?.quantity).toBe(0);
    expect(world.stockpile.inventory.stone + worker.inventory.stone).toBe(2);
    expect(world.events.some((event) => event.kind === "gather_stone")).toBe(true);
  });

  it("does not assign new haulers when neither material has a reachable source", () => {
    const world = makeWorld();
    world.stockpile.inventory.food = 20;
    const worker = makeWorker("worker-a", "generalist", "home-a");
    world.agents.push(worker);
    world.tick = 89;

    stepWorld(world);

    expect(worker.role).toBe("generalist");
    expect(worker.currentGoal).toBe("explore");
    expect(world.events.some((event) => event.kind === "job_changed")).toBe(false);
  });

  it("does not reassign workers when their carried goods already satisfy settlement reserves", () => {
    const world = makeWorld();
    const worker = makeWorker("worker-a", "generalist", "home-a");
    worker.inventory = { food: 4, fish: 0, wood: 5, stone: 2 };
    world.agents.push(worker);
    world.tick = 119;

    stepWorld(world);

    expect(worker.role).toBe("generalist");
    expect(world.events.some((event) => event.kind === "job_changed")).toBe(false);
  });



  it("assigns competing workers to separate reachable food patches", () => {
    const world = makeWorld();
    world.stockpile.inventory.wood = 5;
    world.stockpile.inventory.stone = 2;
    const workers = Array.from({ length: 6 }, (_, index) =>
      makeWorker("worker-" + index, "generalist", "home-" + index)
    );
    workers.forEach((worker) => {
      worker.x = 2;
      worker.y = 2;
    });
    world.agents.push(...workers);
    world.resources.push(
      {
        id: "nearest-food-patch",
        kind: "wild_food",
        x: 4,
        y: 2,
        quantity: 8,
        maxQuantity: 8,
        regrowEveryTicks: 240
      },
      {
        id: "alternate-food-patch",
        kind: "wild_food",
        x: 8,
        y: 2,
        quantity: 8,
        maxQuantity: 8,
        regrowEveryTicks: 240
      }
    );
    world.tick = 89;

    stepWorld(world);

    const foodClaims = (world.workReservations ?? []).filter((claim) =>
      world.resources.find((resource) => resource.id === claim.targetId)?.kind === "wild_food"
    );
    expect(foodClaims).toHaveLength(2);
    expect(new Set(foodClaims.map((claim) => claim.targetId)).size).toBe(2);
  });

  it("assigns a concrete prepared farm plot to a farmer and preserves its claim", () => {
    const world = makeWorld();
    world.farmSeedBank = 1;
    world.farmPlots = [{
      id: "prepared-order-field",
      x: 5,
      y: 2,
      stage: "prepared",
      growthProgress: 0,
      lastTendedTick: 0,
      soilMoisture: 0.5,
      dryStressTicks: 0,
      soilFertility: 1
    }];
    const worker = makeWorker("farm-order-worker", "generalist", "home-a");
    world.agents.push(worker);
    world.tick = 89;

    stepWorld(world);

    expect(worker.role).toBe("farmer");
    expect(worker.currentGoal).toBe("plant_crop");
    expect(world.workReservations?.some((claim) =>
      claim.agentId === worker.id && claim.kind === "farm_plot" &&
      claim.targetId === "prepared-order-field"
    )).toBe(true);
  });

});