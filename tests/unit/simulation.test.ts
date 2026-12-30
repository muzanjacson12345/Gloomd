import { describe, expect, it } from "vitest";
import { createStarterAgents } from "../../src/core/agents";
import { stepWorld } from "../../src/core/simulation";
import { takeResource } from "../../src/core/resources";
import { reserveWorksite } from "../../src/core/reservations";
import { createWorld, relocateStockpileNear } from "../../src/core/world-generation";
import type { Agent, Tile, WorldState } from "../../src/core/types";

function makeWorld(): WorldState {
  const width = 16;
  const height = 16;
  const tiles: Tile[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({
      terrain: "grassland",
      elevation: 0.4,
      moisture: 0.4,
      waterKind: "none",
      walkable: true
    }))
  );

  return {
    seed: 12,
    randomState: 12345,
    width,
    height,
    tiles,
    resources: [],
    stockpile: { id: "settlement-stockpile", x: 14, y: 14, inventory: { wood: 0, stone: 0, food: 0, fish: 0 }, capacityPerResource: 120 },
    buildings: [],
    agents: [],
    tick: 0,
    events: []
  };
}

function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: "agent-test",
    name: "Ari",
    ageYears: 24,
    x: 1,
    y: 1,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 90, thirst: 0, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    homeId: null,
    buildingId: null,
    role: "forager",
    currentGoal: "seek_food",
    perceptionRadius: 12,
    alive: true,
    ...overrides
  };
}

function makeBuilder(overrides: Partial<Agent> = {}): Agent & {
  role: "builder";
  homeId: string | null;
  buildingId: string | null;
} {
  const agent = makeAgent({
    needs: { hunger: 0, thirst: 0, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    ...overrides
  });
  return Object.assign(agent, { role: "builder" as const, homeId: null, buildingId: null });
}

function makeHauler(overrides: Partial<Agent> = {}): Agent & {
  role: "hauler";
  homeId: string | null;
  buildingId: string | null;
} {
  const agent = makeAgent({
    needs: { hunger: 0, thirst: 0, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    ...overrides
  });
  return Object.assign(agent, { role: "hauler" as const, homeId: null, buildingId: null });
}

describe("autonomous agents and consequential actions", () => {
  it("keeps resting until energy has recovered instead of restarting work at the first few points", () => {
    const world = makeWorld();
    const agent = makeAgent({
      needs: { hunger: 0, thirst: 0, energy: 20, health: 100 },
      currentGoal: "rest",
      role: "generalist"
    });
    world.agents.push(agent);

    stepWorld(world, 20);

    expect(agent.currentGoal).toBe("rest");
    expect(agent.needs.energy).toBe(60);
  });

  it("sleeps at its assigned shelter and uses the sheltered recovery rate", () => {
    const world = makeWorld();
    world.buildings.push({
      id: "assigned-home",
      kind: "shelter",
      x: 5,
      y: 5,
      status: "complete",
      workDone: 12,
      workRequired: 12,
      builderId: "builder",
      capacity: 5
    });
    const agent = makeAgent({
      x: 5,
      y: 4,
      homeId: "assigned-home",
      needs: { hunger: 0, thirst: 0, energy: 20, health: 100 },
      currentGoal: "wait"
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.currentGoal).toBe("sleep");
    expect(agent.needs.energy).toBe(24);
  });

  it("keeps following its current freshwater bank when another bank appears closer", () => {
    const world = makeWorld();
    const firstWater = world.tiles[1]?.[6];
    if (!firstWater) throw new Error("Expected first freshwater tile to exist");
    firstWater.terrain = "river";
    firstWater.waterKind = "freshwater";
    firstWater.walkable = false;
    const agent = makeAgent({
      currentGoal: "wait",
      needs: { hunger: 0, thirst: 90, energy: 100, health: 100 }
    });
    world.agents.push(agent);

    stepWorld(world);
    expect(agent.destination).toEqual({ x: 5, y: 1 });
    expect(agent.x).toBe(2);
    expect(agent.y).toBe(1);

    const nearerWater = world.tiles[3]?.[2];
    if (!nearerWater) throw new Error("Expected nearer freshwater tile to exist");
    nearerWater.terrain = "river";
    nearerWater.waterKind = "freshwater";
    nearerWater.walkable = false;

    stepWorld(world);

    expect(agent.x).toBe(3);
    expect(agent.y).toBe(1);
    expect(agent.destination).toEqual({ x: 5, y: 1 });
  });

  it("replans a water route immediately when its next tile becomes blocked", () => {
    const world = makeWorld();
    const firstWater = world.tiles[1]?.[6];
    if (!firstWater) throw new Error("Expected first freshwater tile to exist");
    firstWater.terrain = "river";
    firstWater.waterKind = "freshwater";
    firstWater.walkable = false;
    const agent = makeAgent({
      currentGoal: "wait",
      needs: { hunger: 0, thirst: 90, energy: 100, health: 100 }
    });
    world.agents.push(agent);

    stepWorld(world);
    expect(agent.destination).toEqual({ x: 5, y: 1 });

    const blockedNext = world.tiles[1]?.[3];
    if (!blockedNext) throw new Error("Expected next water-route tile to exist");
    blockedNext.terrain = "mountain";
    blockedNext.walkable = false;
    const nearerWater = world.tiles[3]?.[2];
    if (!nearerWater) throw new Error("Expected alternative freshwater tile to exist");
    nearerWater.terrain = "river";
    nearerWater.waterKind = "freshwater";
    nearerWater.walkable = false;

    stepWorld(world, 2);

    expect(agent.x).toBe(2);
    expect(agent.y).toBe(2);
    expect(agent.currentGoal).toBe("drink");
    expect(agent.needs.thirst).toBeLessThan(90);
  });

  it("spawns the requested population on unique walkable tiles", () => {
    const world = createWorld(77, { width: 32, height: 24 });
    const agents = createStarterAgents(world, 30);

    expect(agents).toHaveLength(30);
    expect(agents.filter((agent) => agent.role === "builder")).toHaveLength(5);
    expect(agents.filter((agent) => agent.role === "hauler")).toHaveLength(6);
    expect(agents.filter((agent) => agent.role === "fisher")).toHaveLength(3);
    expect(agents.filter((agent) => agent.role === "farmer")).toHaveLength(3);
    expect(agents.filter((agent) => agent.role === "forager")).toHaveLength(13);
    expect(agents.some((agent) => agent.x === world.stockpile.x && agent.y === world.stockpile.y)).toBe(false);
    expect(new Set(agents.map((agent) => agent.id)).size).toBe(30);
    expect(new Set(agents.map((agent) => `${agent.x},${agent.y}`)).size).toBe(30);
    for (const agent of agents) {
      expect(world.tiles[agent.y]?.[agent.x]?.walkable).toBe(true);
    }
  });

  it("releases a stale food-patch claim immediately when its route is no longer reachable", () => {
    const world = makeWorld();
    const blockedTile = world.tiles[1]?.[4];
    if (!blockedTile) throw new Error("Test resource tile was not created");
    blockedTile.walkable = false;
    blockedTile.terrain = "mountain";
    world.resources.push({
      id: "blocked-food",
      kind: "wild_food",
      x: 4,
      y: 1,
      quantity: 2,
      maxQuantity: 2,
      regrowEveryTicks: null
    });
    const agent = makeAgent({
      currentGoal: "seek_food",
      needs: { hunger: 0, thirst: 0, energy: 100, health: 100 }
    });
    world.agents.push(agent);
    expect(reserveWorksite(world, agent.id, "resource", "blocked-food", 4, 1)).toBe(true);

    stepWorld(world);

    expect(world.workReservations ?? []).toHaveLength(0);
    expect(agent.currentGoal).not.toBe("seek_food");
  });

  it("keeps following its claimed food patch when a nearer patch appears", () => {
    const world = makeWorld();
    world.resources.push({
      id: "original-food",
      kind: "wild_food",
      x: 6,
      y: 1,
      quantity: 3,
      maxQuantity: 3,
      regrowEveryTicks: null
    });
    const agent = makeAgent();
    world.agents.push(agent);

    stepWorld(world);
    expect(agent.destination).toEqual({ x: 6, y: 1 });
    expect(agent.x).toBe(2);
    expect(agent.y).toBe(1);

    world.resources.push({
      id: "new-nearer-food",
      kind: "wild_food",
      x: 2,
      y: 2,
      quantity: 3,
      maxQuantity: 3,
      regrowEveryTicks: null
    });

    stepWorld(world);

    expect(agent.x).toBe(3);
    expect(agent.y).toBe(1);
    expect(agent.destination).toEqual({ x: 6, y: 1 });
    expect(world.workReservations?.some((reservation) =>
      reservation.agentId === agent.id && reservation.targetId === "original-food"
    )).toBe(true);
  });

  it("abandons a claimed food route when its next tile becomes blocked", () => {
    const world = makeWorld();
    world.resources.push({
      id: "blocked-route-food",
      kind: "wild_food",
      x: 6,
      y: 1,
      quantity: 3,
      maxQuantity: 3,
      regrowEveryTicks: null
    });
    const agent = makeAgent();
    world.agents.push(agent);

    stepWorld(world);
    expect(agent.destination).toEqual({ x: 6, y: 1 });

    const nextTile = world.tiles[1]?.[3];
    if (!nextTile) throw new Error("Expected next route tile to exist");
    nextTile.walkable = false;
    nextTile.terrain = "mountain";
    world.resources.push({
      id: "alternative-food",
      kind: "wild_food",
      x: 2,
      y: 2,
      quantity: 2,
      maxQuantity: 2,
      regrowEveryTicks: null
    });

    stepWorld(world, 6);

    expect(world.workReservations?.some((reservation) =>
      reservation.agentId === agent.id && reservation.targetId === "blocked-route-food"
    )).toBe(false);
    expect(agent.inventory.food).toBeGreaterThan(0);
    expect(world.events.some((event) => event.kind === "gather_food")).toBe(true);
  });

  it("gathers only reachable food and transfers the exact quantity to inventory", () => {
    const world = makeWorld();
    world.resources.push({
      id: "food-nearby",
      kind: "wild_food",
      x: 4,
      y: 1,
      quantity: 3,
      maxQuantity: 3,
      regrowEveryTicks: null
    });
    const agent = makeAgent();
    world.agents.push(agent);

    for (let count = 0; count < 12 && agent.inventory.food === 0; count += 1) {
      stepWorld(world);
    }

    const node = world.resources[0];
    expect(node).toBeDefined();
    expect(agent.inventory.food).toBeGreaterThan(0);
    expect(node?.quantity).toBe(3 - agent.inventory.food);
    expect(world.events.some((event) => event.kind === "gather_food")).toBe(true);
  });

  it("eats carried food and reduces hunger by the configured amount", () => {
    const world = makeWorld();
    const agent = makeAgent({
      currentGoal: "eat",
      inventory: { food: 1, fish: 0, wood: 0, stone: 0 }
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.inventory.food).toBe(0);
    expect(agent.needs.hunger).toBeCloseTo(55.08, 5);
    expect(world.events.some((event) => event.kind === "eat")).toBe(true);
  });

  it("drinks only at a reachable freshwater bank without entering water", () => {
    const world = makeWorld();
    const water = world.tiles[1]?.[2];
    if (!water) throw new Error("Test water tile was not created");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;

    const agent = makeAgent({
      x: 1,
      y: 1,
      needs: { hunger: 0, thirst: 90, energy: 100, health: 100 },
      currentGoal: "seek_water"
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.needs.thirst).toBeCloseTo(45.12, 5);
    expect(agent.x).toBe(1);
    expect(agent.y).toBe(1);
    expect(world.events.some((event) => event.kind === "drink")).toBe(true);
  });

  it("does not report drinking when every freshwater bank tile is unreachable", () => {
    const world = makeWorld();
    const water = world.tiles[5]?.[5];
    if (!water) throw new Error("Test water tile was not created");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;

    for (const [x, y] of [[4, 5], [6, 5], [5, 4], [5, 6]] as const) {
      const tile = world.tiles[y]?.[x];
      if (tile) {
        tile.terrain = "mountain";
        tile.walkable = false;
      }
    }

    const agent = makeAgent({
      needs: { hunger: 0, thirst: 90, energy: 100, health: 100 },
      currentGoal: "seek_water"
    });
    world.agents.push(agent);

    for (let count = 0; count < 4; count += 1) stepWorld(world);

    expect(agent.needs.thirst).toBeGreaterThan(45);
    expect(world.events.some((event) => event.kind === "drink")).toBe(false);
  });

  it("prevents two agents from gathering more food than a node contains", () => {
    const world = makeWorld();
    world.resources.push({
      id: "last-berry",
      kind: "wild_food",
      x: 2,
      y: 1,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: null
    });
    const first = makeAgent({ id: "agent-a", name: "Ari" });
    const second = makeAgent({ id: "agent-b", name: "Bo", x: 1, y: 2 });
    world.agents.push(first, second);

    for (let count = 0; count < 10; count += 1) stepWorld(world);

    const totalCarried = first.inventory.food + second.inventory.food;
    expect(totalCarried).toBe(1);
    expect(world.events.filter((event) => event.kind === "gather_food")).toHaveLength(1);
    expect(world.events.filter((event) => event.kind === "resource_depleted")).toHaveLength(1);
    expect(world.resources[0]?.quantity).toBe(1 - totalCarried);
    expect(world.resources[0]?.quantity).toBeGreaterThanOrEqual(0);
  });
  it("does not cross an impassable river to collect unreachable food", () => {
    const world = makeWorld();
    for (let y = 0; y < world.height; y += 1) {
      const barrier = world.tiles[y]?.[2];
      if (barrier) {
        barrier.terrain = "river";
        barrier.waterKind = "freshwater";
        barrier.walkable = false;
      }
    }
    world.resources.push({
      id: "food-across-river",
      kind: "wild_food",
      x: 4,
      y: 1,
      quantity: 3,
      maxQuantity: 3,
      regrowEveryTicks: null
    });
    const agent = makeAgent();
    world.agents.push(agent);

    for (let count = 0; count < 6; count += 1) stepWorld(world);

    expect(agent.x).toBeLessThan(2);
    expect(world.resources[0]?.quantity).toBe(3);
    expect(world.events.some((event) => event.kind === "gather_food")).toBe(false);
  });


  it("keeps a hauler on its claimed wood patch when a nearer patch appears", () => {
    const world = makeWorld();
    world.resources.push({
      id: "original-wood",
      kind: "wood",
      x: 6,
      y: 1,
      quantity: 5,
      maxQuantity: 5,
      regrowEveryTicks: null
    });
    const hauler = makeHauler({ currentGoal: "wait" });
    world.agents.push(hauler);

    stepWorld(world);
    expect(hauler.destination).toEqual({ x: 6, y: 1 });
    expect(hauler.x).toBe(2);
    expect(hauler.y).toBe(1);

    world.resources.push({
      id: "new-nearer-wood",
      kind: "wood",
      x: 2,
      y: 2,
      quantity: 5,
      maxQuantity: 5,
      regrowEveryTicks: null
    });

    stepWorld(world);

    expect(hauler.x).toBe(3);
    expect(hauler.y).toBe(1);
    expect(hauler.destination).toEqual({ x: 6, y: 1 });
    expect(world.workReservations?.some((reservation) =>
      reservation.agentId === hauler.id && reservation.targetId === "original-wood"
    )).toBe(true);
  });

  it("retargets a hauler when its reserved wood route becomes blocked", () => {
    const world = makeWorld();
    world.resources.push({
      id: "blocked-route-wood",
      kind: "wood",
      x: 6,
      y: 1,
      quantity: 5,
      maxQuantity: 5,
      regrowEveryTicks: null
    });
    const hauler = makeHauler({ currentGoal: "wait" });
    world.agents.push(hauler);

    stepWorld(world);
    expect(hauler.destination).toEqual({ x: 6, y: 1 });

    const nextTile = world.tiles[1]?.[3];
    if (!nextTile) throw new Error("Expected next route tile to exist");
    nextTile.walkable = false;
    nextTile.terrain = "mountain";
    world.resources.push({
      id: "alternative-wood",
      kind: "wood",
      x: 2,
      y: 2,
      quantity: 5,
      maxQuantity: 5,
      regrowEveryTicks: null
    });

    stepWorld(world, 8);

    expect(world.workReservations?.some((reservation) =>
      reservation.agentId === hauler.id && reservation.targetId === "blocked-route-wood"
    )).toBe(false);
    expect(hauler.inventory.wood).toBeGreaterThan(0);
    expect(world.events.some((event) => event.kind === "gather_wood")).toBe(true);
  });

  it("lets haulers gather wood and stone and physically return exact amounts to the stockpile", () => {
    const world = makeWorld();
    world.stockpile.x = 4;
    world.stockpile.y = 1;
    world.resources.push(
      {
        id: "wood-nearby",
        kind: "wood",
        x: 2,
        y: 1,
        quantity: 3,
        maxQuantity: 3,
        regrowEveryTicks: null
      },
      {
        id: "stone-nearby",
        kind: "stone",
        x: 2,
        y: 1,
        quantity: 2,
        maxQuantity: 2,
        regrowEveryTicks: null
      }
    );
    const hauler = makeHauler();
    world.agents.push(hauler);

    stepWorld(world, 32);

    expect(hauler.inventory.wood).toBe(0);
    expect(hauler.inventory.stone).toBe(0);
    expect(world.stockpile.inventory).toEqual({ wood: 3, stone: 2, food: 0, fish: 0 });
    expect(world.resources.map((node) => node.quantity)).toEqual([0, 0]);
    expect(world.events.filter((event) => event.kind === "gather_wood")).toHaveLength(1);
    expect(world.events.filter((event) => event.kind === "gather_stone")).toHaveLength(1);
    expect(world.events.filter((event) => event.kind === "deliver_resources")).toHaveLength(2);
    expect(world.events.every((event) => event.kind !== "deliver_resources" || event.message.includes("stockpile"))).toBe(true);
  });

  it("does not let two haulers gather more units than a resource node contains", () => {
    const world = makeWorld();
    world.stockpile.x = 4;
    world.stockpile.y = 1;
    world.resources.push({
      id: "single-log",
      kind: "wood",
      x: 2,
      y: 1,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: null
    });
    const first = makeHauler({ id: "hauler-a", name: "Ari" });
    const second = makeHauler({ id: "hauler-b", name: "Bo", x: 1, y: 2 });
    world.agents.push(first, second);

    stepWorld(world, 20);

    expect(first.inventory.wood + second.inventory.wood + world.stockpile.inventory.wood).toBe(1);
    expect(world.resources[0]?.quantity).toBe(0);
    expect(world.events.filter((event) => event.kind === "gather_wood")).toHaveLength(1);
  });

  it("keeps materials on the hauler when the stockpile cannot be reached", () => {
    const world = makeWorld();
    world.stockpile.x = 4;
    world.stockpile.y = 1;
    for (let y = 0; y < world.height; y += 1) {
      const barrier = world.tiles[y]?.[2];
      if (barrier) {
        barrier.terrain = "mountain";
        barrier.walkable = false;
      }
    }
    const hauler = makeHauler({
      inventory: { food: 0, fish: 0, wood: 2, stone: 1 }
    });
    world.agents.push(hauler);

    stepWorld(world, 4);

    expect(hauler.inventory).toMatchObject({ wood: 2, stone: 1 });
    expect(world.stockpile.inventory).toMatchObject({ wood: 0, stone: 0 });
    expect(world.events.some((event) => event.kind === "deliver_resources")).toBe(false);
  });

  it("lets urgent thirst interrupt a hauler carrying materials without losing the load", () => {
    const world = makeWorld();
    world.stockpile.x = 4;
    world.stockpile.y = 1;
    const water = world.tiles[1]?.[2];
    if (!water) throw new Error("Test freshwater tile was not created");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;

    const hauler = makeHauler({
      inventory: { food: 0, fish: 0, wood: 2, stone: 1 },
      needs: { hunger: 0, thirst: 64.95, energy: 100, health: 100 }
    });
    world.agents.push(hauler);

    const events = stepWorld(world);

    expect(hauler.needs.thirst).toBeCloseTo(20.07, 5);
    expect(hauler.inventory).toMatchObject({ wood: 2, stone: 1 });
    expect(world.stockpile.inventory).toMatchObject({ wood: 0, stone: 0 });
    expect(events.some((event) => event.kind === "drink")).toBe(true);
    expect(events.some((event) => event.kind === "deliver_resources")).toBe(false);
  });

  it("deposits only remaining stockpile capacity and keeps the undelivered load", () => {
    const world = makeWorld();
    world.stockpile.x = 4;
    world.stockpile.y = 1;
    world.stockpile.inventory.wood = 119;
    const hauler = makeHauler({
      x: 3,
      y: 1,
      inventory: { food: 0, fish: 0, wood: 5, stone: 0 }
    });
    world.agents.push(hauler);

    stepWorld(world);

    expect(world.stockpile.inventory.wood).toBe(120);
    expect(hauler.inventory.wood).toBe(4);
    expect(world.events.filter((event) => event.kind === "deliver_resources")).toHaveLength(1);
  });


  it("spends shelter materials once and gives the builder a home after twelve work ticks", () => {
    const world = makeWorld();
    world.stockpile.inventory = { wood: 5, stone: 2, food: 0, fish: 0 };
    const builder = makeBuilder({ currentGoal: "build_shelter" });
    world.agents.push(builder);

    stepWorld(world);

    const site = world.buildings[0];
    expect(site).toMatchObject({
      kind: "shelter",
      x: 2,
      y: 1,
      status: "under_construction",
      workDone: 0,
      workRequired: 12,
      builderId: builder.id
    });
    expect(builder.inventory.wood).toBe(0);
    expect(builder.inventory.stone).toBe(0);
    expect(world.stockpile.inventory).toEqual({ wood: 0, stone: 0, food: 0, fish: 0 });
    expect(builder.buildingId).toBe(site?.id);
    expect(builder.homeId).toBeNull();

    stepWorld(world, 11);
    expect(world.buildings[0]?.status).toBe("under_construction");
    expect(world.buildings[0]?.workDone).toBe(11);

    const completedEvents = stepWorld(world);
    expect(world.buildings[0]?.status).toBe("complete");
    expect(builder.homeId).toBe(site?.id);
    expect(builder.buildingId).toBeNull();
    expect(completedEvents.filter((event) => event.kind === "shelter_complete")).toHaveLength(1);
  });

  it("assigns the completed shelter to the builder's whole family household", () => {
    const world = makeWorld();
    world.stockpile.inventory = { wood: 5, stone: 2, food: 0, fish: 0 };
    const builder = makeBuilder({ currentGoal: "build_shelter" });
    const partner = makeAgent({
      id: "builder-partner",
      name: "Mira",
      x: 3,
      y: 1,
      householdId: "builder-family"
    });
    const child = makeAgent({
      id: "builder-child",
      name: "Nia",
      x: 3,
      y: 2,
      ageYears: 8,
      householdId: "builder-family"
    });
    builder.householdId = "builder-family";
    world.agents.push(builder, partner, child);
    world.households = [{
      id: "builder-family",
      memberIds: [builder.id, partner.id, child.id],
      guardianIds: [builder.id, partner.id],
      homeBuildingId: null
    }];

    stepWorld(world, 13);

    const home = world.buildings[0];
    expect(home?.status).toBe("complete");
    expect(world.households?.[0]?.homeBuildingId).toBe(home?.id);
    expect([builder.homeId, partner.homeId, child.homeId]).toEqual([home?.id, home?.id, home?.id]);
    expect(world.agents.filter(agent => agent.alive && agent.homeId === home?.id)).toHaveLength(3);
  });

  it("does not spend shelter materials when no valid adjacent building tile exists", () => {
    const world = makeWorld();
    for (const [x, y] of [[2, 1], [1, 2], [0, 1], [1, 0]] as const) {
      const tile = world.tiles[y]?.[x];
      if (tile) {
        tile.terrain = "mountain";
        tile.walkable = false;
      }
    }
    world.stockpile.inventory = { wood: 5, stone: 2, food: 0, fish: 0 };
    const builder = makeBuilder({ currentGoal: "build_shelter" });
    world.agents.push(builder);

    stepWorld(world);

    expect(world.buildings).toHaveLength(0);
    expect(builder.inventory.wood).toBe(0);
    expect(builder.inventory.stone).toBe(0);
    expect(world.stockpile.inventory).toEqual({ wood: 5, stone: 2, food: 0, fish: 0 });
    expect(builder.buildingId).toBeNull();
  });

  it("never places a shelter on a live resource or another inhabitant", () => {
    const world = makeWorld();
    world.resources.push({
      id: "resource-east",
      kind: "wood",
      x: 2,
      y: 1,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: null
    });
    world.stockpile.inventory = { wood: 5, stone: 2, food: 0, fish: 0 };
    const builder = makeBuilder({ currentGoal: "build_shelter" });
    const neighbour = makeAgent({ id: "neighbour", name: "Bo", x: 1, y: 2 });
    world.agents.push(builder, neighbour);

    stepWorld(world);

    expect(world.buildings).toHaveLength(1);
    expect(world.buildings[0]).toMatchObject({ x: 0, y: 1, status: "under_construction" });
    expect(world.buildings[0]?.x).not.toBe(2);
    expect(world.buildings[0]?.y).not.toBe(2);
    expect(builder.inventory.wood).toBe(0);
    expect(builder.inventory.stone).toBe(0);
    expect(world.stockpile.inventory).toEqual({ wood: 0, stone: 0, food: 0, fish: 0 });
  });

  it("does not let competing builders spend the same shared shelter recipe twice", () => {
    const world = makeWorld();
    world.stockpile.inventory = { wood: 5, stone: 2, food: 0, fish: 0 };
    const first = makeBuilder({ id: "builder-a", name: "Ari" });
    const second = makeBuilder({ id: "builder-b", name: "Bo", x: 1, y: 2 });
    world.agents.push(first, second);

    stepWorld(world);

    expect(world.buildings).toHaveLength(1);
    expect(world.stockpile.inventory).toEqual({ wood: 0, stone: 0, food: 0, fish: 0 });
    expect(world.events.filter((event) => event.kind === "shelter_started")).toHaveLength(1);
    expect([first.buildingId, second.buildingId].filter((id) => id !== null)).toHaveLength(1);
  });

  it("does not start a shelter when the shared stockpile is missing part of the recipe", () => {
    const world = makeWorld();
    world.stockpile.inventory = { wood: 4, stone: 2, food: 0, fish: 0 };
    world.agents.push(makeBuilder());

    stepWorld(world);

    expect(world.buildings).toHaveLength(0);
    expect(world.stockpile.inventory).toEqual({ wood: 4, stone: 2, food: 0, fish: 0 });
  });

  it("pauses shelter work while urgent thirst is handled, then resumes the same site", () => {
    const world = makeWorld();
    const water = world.tiles[2]?.[1];
    if (!water) throw new Error("Test freshwater tile was not created");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;
    world.stockpile.inventory = { wood: 5, stone: 2, food: 0, fish: 0 };
    const builder = makeBuilder({ currentGoal: "build_shelter" });
    world.agents.push(builder);

    stepWorld(world);
    const site = world.buildings[0];
    expect(site).toBeDefined();

    builder.needs.thirst = 64.95;
    const survivalEvents = stepWorld(world);
    expect(builder.needs.thirst).toBeCloseTo(20.07, 5);
    expect(site?.workDone).toBe(0);
    expect(survivalEvents.some((event) => event.kind === "drink")).toBe(true);

    stepWorld(world);
    expect(site?.workDone).toBe(1);
    expect(world.buildings).toHaveLength(1);
  });

  it("produces the same agent outcomes from the same world seed", () => {
    const firstWorld = createWorld(20261127, { width: 32, height: 24 });
    const secondWorld = createWorld(20261127, { width: 32, height: 24 });
    firstWorld.agents = createStarterAgents(firstWorld, 5);
    secondWorld.agents = createStarterAgents(secondWorld, 5);

    stepWorld(firstWorld, 25);
    stepWorld(secondWorld, 25);

    expect(firstWorld.agents).toEqual(secondWorld.agents);
    expect(firstWorld.resources).toEqual(secondWorld.resources);
    expect(firstWorld.events).toEqual(secondWorld.events);
    expect(firstWorld.randomState).toBe(secondWorld.randomState);
  });


  it("gathers a useful three-unit load from one nearby material node", () => {
    const world = makeWorld();
    world.resources.push({
      id: "wood-bundle",
      kind: "wood",
      x: 4,
      y: 1,
      quantity: 7,
      maxQuantity: 7,
      regrowEveryTicks: null
    });
    const hauler = makeHauler({ x: 1, y: 1 });
    world.agents.push(hauler);
    stepWorld(world, 10);
    expect(hauler.inventory.wood).toBe(3);
    expect(world.resources[0]?.quantity).toBe(4);
  });

  it("lets a builder scout when no material is available for a shelter", () => {
    const world = makeWorld();
    const builder = makeBuilder();
    world.agents.push(builder);
    stepWorld(world);
    expect(builder.currentGoal).toBe("explore");
    expect(builder.buildingId).toBeNull();
    expect(world.buildings).toHaveLength(0);
  });

  it("finds a nearby shelter site when every immediately adjacent tile is occupied", () => {
    const world = makeWorld();
    world.stockpile.inventory = { wood: 5, stone: 2, food: 0, fish: 0 };
    const builder = makeBuilder();
    const blockers = [
      makeAgent({ id: "block-east", x: 2, y: 1, homeId: "home-east", needs: { hunger: 0, thirst: 0, energy: 100, health: 100 } }),
      makeAgent({ id: "block-south", x: 1, y: 2, homeId: "home-south", needs: { hunger: 0, thirst: 0, energy: 100, health: 100 } }),
      makeAgent({ id: "block-west", x: 0, y: 1, homeId: "home-west", needs: { hunger: 0, thirst: 0, energy: 100, health: 100 } }),
      makeAgent({ id: "block-north", x: 1, y: 0, homeId: "home-north", needs: { hunger: 0, thirst: 0, energy: 100, health: 100 } })
    ];
    world.agents.push(builder, ...blockers);

    stepWorld(world);

    expect(builder.buildingId).not.toBeNull();
    expect(world.buildings).toHaveLength(1);
    expect(world.stockpile.inventory).toMatchObject({ wood: 0, stone: 0 });
    const building = world.buildings[0];
    expect(building).toBeDefined();
    expect([[2, 1], [1, 2], [0, 1], [1, 0]]).not.toContainEqual([building?.x, building?.y]);
  });

  it("completes a first shelter from a normal builder and hauler after relocating the stockpile to the chosen start", () => {
    const world = makeWorld();
    relocateStockpileNear(world, { x: 1, y: 1 });
    world.resources.push(
      { id: "wood-near", kind: "wood", x: 5, y: 2, quantity: 5, maxQuantity: 5, regrowEveryTicks: null },
      { id: "stone-near", kind: "stone", x: 6, y: 2, quantity: 4, maxQuantity: 4, regrowEveryTicks: null },
      { id: "food-near", kind: "wild_food", x: 1, y: 4, quantity: 20, maxQuantity: 20, regrowEveryTicks: 20 }
    );
    const water = world.tiles[4]?.[2];
    if (!water) throw new Error("Freshwater test tile missing");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;
    const builder = makeBuilder({ x: 2, y: 2 });
    const hauler = makeHauler({ id: "hauler-live", name: "Bo", x: 3, y: 2, perceptionRadius: 24 });
    world.agents.push(builder, hauler);

    stepWorld(world, 180);

    // Exactly one real housing group required one shelter recipe. The
    // simulation no longer gathers an additional population-based reserve.
    expect(world.stockpile.inventory).toMatchObject({ wood: 0, stone: 0 });
    expect(world.buildings.some(building => building.kind === "shelter" && building.status === "complete")).toBe(true);
    expect(builder.homeId).not.toBeNull();
    expect(world.events.some(event => event.kind === "shelter_complete")).toBe(true);
  });


  it("causes starvation only after a grace period and records death", () => {
    const world = makeWorld();
    const water = world.tiles[1]?.[2];
    if (!water) throw new Error("Test freshwater tile was not created");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;

    const agent = makeAgent({
      needs: { hunger: 100, thirst: 0, energy: 100, health: 100 },
      inventory: { food: 0, fish: 0, wood: 2, stone: 1 }
    });
    world.agents.push(agent);

    stepWorld(world, 130);

    expect(agent.alive).toBe(false);
    expect(agent.needs.health).toBe(0);
    expect(world.events.some((event) =>
      event.agentId === agent.id && event.kind === "death_starvation"
    )).toBe(true);
    expect(world.resources).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "wood", x: agent.x, y: agent.y, quantity: 2 }),
      expect.objectContaining({ kind: "stone", x: agent.x, y: agent.y, quantity: 1 })
    ]));
  });

  it("causes dehydration to become fatal when no freshwater can be reached", () => {
    const world = makeWorld();
    const agent = makeAgent({
      needs: { hunger: 0, thirst: 100, energy: 100, health: 100 }
    });
    world.agents.push(agent);

    stepWorld(world, 90);

    expect(agent.alive).toBe(false);
    expect(agent.needs.health).toBe(0);
    expect(world.events.some((event) =>
      event.agentId === agent.id && event.kind === "death_dehydration"
    )).toBe(true);
  });

  it("lets an agent with carried food avoid starvation damage by eating", () => {
    const world = makeWorld();
    const water = world.tiles[1]?.[2];
    if (!water) throw new Error("Test freshwater tile was not created");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;

    const agent = makeAgent({
      needs: { hunger: 100, thirst: 0, energy: 100, health: 100 },
      inventory: { food: 1, fish: 0, wood: 0, stone: 0 },
      starvationTicks: 40
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.alive).toBe(true);
    expect(agent.needs.hunger).toBeCloseTo(65, 5);
    expect(agent.needs.health).toBe(100);
    expect(agent.starvationTicks).toBe(0);
    expect(world.events.some((event) => event.kind === "eat")).toBe(true);
  });


  it("regrows wild food only after its own four-hour recovery timer", () => {
    const world = makeWorld();
    world.resources.push({
      id: "berry-patch",
      kind: "wild_food",
      x: 3,
      y: 3,
      quantity: 2,
      maxQuantity: 2,
      regrowEveryTicks: 240
    });
    takeResource(world, "berry-patch", 2);

    stepWorld(world, 239);
    expect(world.resources[0]?.quantity).toBe(0);
    stepWorld(world);
    expect(world.resources[0]?.quantity).toBe(1);
    expect(world.events.filter((event) => event.kind === "resource_regrown")).toHaveLength(1);
    stepWorld(world, 240);
    expect(world.resources[0]?.quantity).toBe(2);
    expect(world.resources[0]?.nextRegrowTick).toBeNull();
    stepWorld(world, 240);
    expect(world.resources[0]?.quantity).toBe(2);
  });

  it("allows forest timber to recover slowly while stone deposits remain finite", () => {
    const world = makeWorld();
    world.resources.push(
      {
        id: "forest-timber",
        kind: "wood",
        x: 3,
        y: 3,
        quantity: 2,
        maxQuantity: 2,
        regrowEveryTicks: 7200
      },
      {
        id: "stone-vein",
        kind: "stone",
        x: 4,
        y: 3,
        quantity: 3,
        maxQuantity: 3,
        regrowEveryTicks: null
      }
    );
    takeResource(world, "forest-timber", 2);
    takeResource(world, "stone-vein", 3);

    stepWorld(world, 7199);
    expect(world.resources[0]?.quantity).toBe(0);
    stepWorld(world);
    expect(world.resources[0]?.quantity).toBe(1);
    expect(world.events.filter((event) => event.kind === "resource_regrown")).toHaveLength(1);
    stepWorld(world, 7200);
    expect(world.resources[0]?.quantity).toBe(2);
    expect(world.resources[0]?.nextRegrowTick).toBeNull();
    expect(world.resources[1]?.quantity).toBe(0);
  });

  it("does not reassign an explorer before their current scouting trip returns", () => {
    const world = makeWorld();
    world.tick = 119;
    world.resources.push({
      id: "reachable-fish-during-scout-trip",
      kind: "fish",
      x: 5,
      y: 1,
      quantity: 4,
      maxQuantity: 4,
      regrowEveryTicks: 720
    });
    const scout = makeAgent({
      role: "generalist",
      currentGoal: "explore",
      roleChangedTick: 0,
      explorationPhase: "outbound",
      explorationTarget: { x: 15, y: 15 },
      destination: { x: 15, y: 15 },
      homeId: "existing-home",
      needs: { hunger: 0, thirst: 0, energy: 100, health: 100 }
    });
    world.agents.push(scout);

    // Tick 120 triggers a workforce review. Without the expedition lock, the
    // reachable fish patch would make this generalist a fisher and assignRole
    // would reset their exploration phase and discard the current frontier.
    stepWorld(world);

    expect(scout.role).toBe("generalist");
    expect(scout.roleChangedTick).toBe(0);
    expect(scout.explorationPhase).not.toBe("idle");
  });

  it("does not search for or assign fishers when the shared meal reserve is already full", () => {
    const world = makeWorld();
    world.tick = 119;
    world.stockpile.inventory.food = 5;
    world.resources.push({
      id: "available-fish-with-full-pantry",
      kind: "fish",
      x: 2,
      y: 1,
      quantity: 4,
      maxQuantity: 4,
      regrowEveryTicks: 720
    });
    const worker = makeAgent({
      role: "generalist",
      currentGoal: "wait",
      roleChangedTick: 0,
      homeId: "existing-home",
      needs: { hunger: 0, thirst: 0, energy: 100, health: 100 }
    });
    world.agents.push(worker);

    stepWorld(world);

    expect(worker.role).toBe("generalist");
    expect(world.events.some((event) => event.kind === "job_changed" && event.message.includes("to fisher")))
      .toBe(false);
  });

  it("caps fishers to available fish patches and keeps only one fallback forager", () => {
    const world = makeWorld();
    world.tick = 119;
    world.agents = Array.from({ length: 8 }, (_, index) => makeAgent({
      id: "worker-" + index,
      name: "Worker " + index,
      role: "generalist",
      currentGoal: "wait",
      roleChangedTick: 0,
      needs: { hunger: 0, thirst: 0, energy: 100, health: 100 }
    }));
    world.resources.push({
      id: "single-fish-school",
      kind: "fish",
      x: 3,
      y: 1,
      quantity: 8,
      maxQuantity: 8,
      regrowEveryTicks: 720
    });

    stepWorld(world);

    expect(world.agents.filter((agent) => agent.role === "fisher")).toHaveLength(1);
    expect(world.agents.filter((agent) => agent.role === "forager")).toHaveLength(1);
    expect(world.agents.filter((agent) => agent.role === "generalist")).toHaveLength(6);
  });

  it("assigns a reachable fisher when the shared meal reserve is short", () => {
    const world = makeWorld();
    world.tick = 119;
    world.resources.push({
      id: "fish-for-shortage",
      kind: "fish",
      x: 2,
      y: 1,
      quantity: 4,
      maxQuantity: 4,
      regrowEveryTicks: 720
    });
    const worker = makeAgent({
      role: "generalist",
      currentGoal: "wait",
      roleChangedTick: 0,
      homeId: "existing-home",
      needs: { hunger: 0, thirst: 0, energy: 100, health: 100 }
    });
    world.agents.push(worker);

    stepWorld(world);

    expect(worker.role).toBe("fisher");
    expect(world.events.some((event) => event.kind === "job_changed" && event.message.includes("to fisher")))
      .toBe(true);
  });

  it("lets an experienced fisher bring in a larger catch from a real fish node", () => {
    const world = makeWorld();
    const water = world.tiles[1]?.[3];
    if (!water) throw new Error("Freshwater test tile missing");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;
    world.resources.push({ id: "experienced-fisher-school", kind: "fish", x: 2, y: 1, quantity: 3, maxQuantity: 3, regrowEveryTicks: 720 });
    const fisher = makeAgent({ role: "fisher", currentGoal: "seek_fish", x: 1, y: 1,
      skills: { foraging: 0, fishing: 60, hauling: 0, building: 0, farming: 0 },
      needs: { hunger: 0, thirst: 0, energy: 100, health: 100 } });
    world.agents.push(fisher);
    stepWorld(world, 6);
    expect(fisher.inventory.fish).toBe(3);
    expect(world.resources[0]?.quantity).toBe(0);
  });

  it("lets a fisher travel to a freshwater bank, catch fish and eat the catch", () => {
    const world = makeWorld();
    const water = world.tiles[1]?.[3];
    if (!water) throw new Error("Freshwater test tile missing");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;

    world.resources.push({
      id: "bank-fish",
      kind: "fish",
      x: 2,
      y: 1,
      quantity: 2,
      maxQuantity: 2,
      regrowEveryTicks: 720
    });
    const fisher = makeAgent({
      role: "fisher",
      currentGoal: "seek_fish",
      x: 1,
      y: 1,
      needs: { hunger: 20, thirst: 0, energy: 100, health: 100 }
    });
    world.agents.push(fisher);

    stepWorld(world, 7);

    expect(fisher.x).toBe(2);
    expect(fisher.inventory.fish).toBe(1);
    expect(world.resources[0]?.quantity).toBe(1);
    expect(world.events.some((event) => event.kind === "fish")).toBe(true);

    fisher.needs.hunger = 64.95;
    stepWorld(world);

    expect(fisher.inventory.fish).toBe(0);
    expect(fisher.needs.hunger).toBeLessThan(70);
    expect(world.events.some((event) => event.kind === "eat_fish")).toBe(true);
  });

  it("does not allow two fishers to catch more fish than a bank contains", () => {
    const world = makeWorld();
    const fish = {
      id: "small-school",
      kind: "fish" as const,
      x: 2,
      y: 1,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: 720
    };
    world.resources.push(fish);
    const first = makeAgent({ id: "fisher-a", role: "fisher", x: 1, y: 1 });
    const second = makeAgent({ id: "fisher-b", role: "fisher", x: 1, y: 2 });
    world.agents.push(first, second);

    // Two ticks let the first fisher reach and catch the fish; a third tick
    // would let the hungry fisher eat it before the inventory assertion.
    stepWorld(world, 10);

    expect(first.inventory.fish + second.inventory.fish).toBe(1);
    expect(fish.quantity).toBe(0);
    expect(world.events.filter((event) => event.kind === "fish")).toHaveLength(1);
    expect(world.events.filter((event) => event.kind === "resource_depleted")).toHaveLength(1);
  });

  it("lets a depleted fish patch recover only after twelve simulated hours", () => {
    const world = makeWorld();
    world.resources.push({
      id: "lake-school",
      kind: "fish",
      x: 3,
      y: 3,
      quantity: 1,
      maxQuantity: 2,
      regrowEveryTicks: 720
    });
    takeResource(world, "lake-school", 1);

    stepWorld(world, 719);
    expect(world.resources[0]?.quantity).toBe(0);
    stepWorld(world);
    expect(world.resources[0]?.quantity).toBe(1);
    expect(world.events.filter((event) => event.kind === "resource_regrown")).toHaveLength(1);
  });

  it("slowly restores health when hunger thirst and energy are under control", () => {
    const world = makeWorld();
    const agent = makeAgent({
      needs: { hunger: 20, thirst: 20, energy: 60, health: 50 },
      inventory: { food: 0, fish: 0, wood: 0, stone: 0 }
    });
    world.agents.push(agent);

    stepWorld(world, 20);

    expect(agent.alive).toBe(true);
    expect(agent.needs.health).toBeCloseTo(55, 5);
    expect(agent.needs.hunger).toBeCloseTo(21.6, 5);
    expect(agent.needs.thirst).toBeCloseTo(22.4, 5);
  });


  it("lets foragers physically deliver gathered food to the communal reserve", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 1;
    world.tiles[1]![3]!.walkable = false;
    world.resources.push({
      id: "communal-food",
      kind: "wild_food",
      x: 2,
      y: 1,
      quantity: 2,
      maxQuantity: 2,
      regrowEveryTicks: 240
    });
    const forager = makeAgent({
      x: 1,
      y: 1,
      role: "forager",
      needs: { hunger: 20, thirst: 0, energy: 100, health: 100 }
    });
    world.agents.push(forager);

    stepWorld(world, 8);

    expect(world.stockpile.inventory.food).toBe(1);
    expect(forager.inventory.food).toBe(0);
    expect(world.resources[0]?.quantity).toBe(1);
    expect(world.events.some((event) => event.kind === "gather_food")).toBe(true);
    expect(world.events.some((event) => event.kind === "deliver_food")).toBe(true);
  });

  it("lets a hungry inhabitant collect and eat a ration from the communal stockpile", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 1;
    world.tiles[1]![3]!.walkable = false;
    world.stockpile.inventory.food = 1;
    const agent = makeAgent({
      x: 1,
      y: 1,
      needs: { hunger: 64.95, thirst: 0, energy: 100, health: 100 }
    });
    world.agents.push(agent);

    stepWorld(world, 2);

    expect(agent.x).toBe(2);
    expect(agent.inventory.food).toBe(1);
    expect(world.stockpile.inventory.food).toBe(0);
    expect(world.events.some((event) => event.kind === "collect_ration")).toBe(true);

    stepWorld(world);

    expect(agent.inventory.food).toBe(0);
    expect(agent.needs.hunger).toBeLessThan(35);
    expect(world.events.some((event) => event.kind === "eat")).toBe(true);
  });

  it("keeps freshwater drinking ahead of collecting a communal food ration", () => {
    const world = makeWorld();
    world.stockpile.inventory.food = 1;
    const water = world.tiles[1]?.[2];
    if (!water) throw new Error("Test freshwater tile was not created");
    water.terrain = "river";
    water.waterKind = "freshwater";
    water.walkable = false;
    const agent = makeAgent({
      needs: { hunger: 64.95, thirst: 64.95, energy: 100, health: 100 }
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.needs.thirst).toBeLessThan(25);
    expect(world.stockpile.inventory.food).toBe(1);
    expect(agent.inventory.food).toBe(0);
    expect(world.events.some((event) => event.kind === "drink")).toBe(true);
    expect(world.events.some((event) => event.kind === "collect_ration")).toBe(false);
  });

  it("does not distribute one stored ration to more than one hungry inhabitant", () => {
    const world = makeWorld();
    world.stockpile.x = 3;
    world.stockpile.y = 1;
    world.tiles[1]![3]!.walkable = false;
    world.stockpile.inventory.food = 1;
    const first = makeAgent({
      id: "hungry-a",
      x: 1,
      y: 1,
      needs: { hunger: 64.95, thirst: 0, energy: 100, health: 100 }
    });
    const second = makeAgent({
      id: "hungry-b",
      x: 1,
      y: 2,
      needs: { hunger: 64.95, thirst: 0, energy: 100, health: 100 }
    });
    world.agents.push(first, second);

    stepWorld(world, 2);

    expect(first.inventory.food + second.inventory.food).toBe(1);
    expect(world.stockpile.inventory.food).toBe(0);
    expect(world.events.filter((event) => event.kind === "collect_ration")).toHaveLength(1);
  });
  it("applies starvation damage while an inhabitant is travelling to communal food", () => {
    const world = makeWorld();
    world.stockpile.inventory.food = 1;
    const agent = makeAgent({
      x: 1,
      y: 1,
      needs: { hunger: 100, thirst: 0, energy: 100, health: 100 },
      starvationTicks: 31
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.movementProgress ?? 0).toBeGreaterThan(0);
    expect(agent.inventory.food).toBe(0);
    expect(agent.needs.health).toBe(99);
    expect(agent.alive).toBe(true);
  });

  it("sends a critically hungry inhabitant to scout when no known food remains", () => {
    const world = makeWorld();
    world.stockpile.x = 0;
    world.stockpile.y = 0;
    const agent = makeAgent({
      x: 1,
      y: 1,
      needs: { hunger: 100, thirst: 0, energy: 100, health: 100 },
      starvationTicks: 31
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.currentGoal).toBe("explore");
    expect(agent.explorationTarget).not.toBeNull();
    expect(agent.movementProgress ?? 0).toBeGreaterThan(0);
    expect(agent.needs.health).toBe(99);
  });

  it("sends a critically thirsty inhabitant to scout when no known freshwater bank exists", () => {
    const world = makeWorld();
    world.stockpile.x = 0;
    world.stockpile.y = 0;
    const agent = makeAgent({
      x: 1,
      y: 1,
      needs: { hunger: 0, thirst: 100, energy: 100, health: 100 },
      dehydrationTicks: 21
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.currentGoal).toBe("explore");
    expect(agent.explorationTarget).not.toBeNull();
    expect(agent.movementProgress ?? 0).toBeGreaterThan(0);
    expect(agent.needs.health).toBe(98.5);
  });

  it("lets a replacement builder resume an unfinished shelter after the original builder dies", () => {
    const world = makeWorld();
    world.stockpile.inventory.food = 4;

    const original = makeBuilder();
    original.id = "builder-who-died";
    original.alive = false;
    original.buildingId = "abandoned-shelter";

    const replacement = makeAgent({
      id: "replacement-builder",
      role: "generalist",
      currentGoal: "wait",
      needs: { hunger: 0, thirst: 0, energy: 100, health: 100 }
    });
    world.buildings.push({
      id: "abandoned-shelter",
      kind: "shelter",
      x: 4,
      y: 4,
      status: "under_construction",
      workDone: 4,
      workRequired: 12,
      builderId: original.id
    });
    world.agents.push(original, replacement);
    world.tick = 119;

    stepWorld(world);

    expect(replacement.role).toBe("builder");
    expect(replacement.buildingId).toBe("abandoned-shelter");
    expect(world.buildings[0]?.builderId).toBe(replacement.id);
  });


  it("does not follow a mapped remote food node through an unexplored route", () => {
    const world = makeWorld();
    const agent = makeAgent({
      x: 1,
      y: 1,
      role: "forager",
      currentGoal: "wait",
      perceptionRadius: 1,
      sightRadius: 0,
      explorationRecordIndex: -1,
      exploredTiles: [],
      explorationComplete: false,
      needs: { hunger: 65, thirst: 0, energy: 100, health: 100 }
    });
    const foodIndex = 1 * world.width + 6;
    world.exploredTiles = [foodIndex];
    world.resources.push({
      id: "remote-food-behind-unknown-land",
      kind: "wild_food",
      x: 6,
      y: 1,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: null
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.inventory.food).toBe(0);
    expect(agent.currentGoal).toBe("explore");
    expect(agent.x).toBe(1);
    expect(world.resources[0]?.quantity).toBe(1);
  });

  it("uses a mapped remote food node when every tile along the route is known", () => {
    const world = makeWorld();
    const agent = makeAgent({
      x: 1,
      y: 1,
      role: "forager",
      currentGoal: "wait",
      perceptionRadius: 1,
      sightRadius: 0,
      explorationRecordIndex: -1,
      exploredTiles: [],
      explorationComplete: false,
      needs: { hunger: 65, thirst: 0, energy: 100, health: 100 }
    });
    world.exploredTiles = Array.from({ length: 6 }, (_, offset) => 1 * world.width + offset + 1);
    world.resources.push({
      id: "remote-food-on-mapped-route",
      kind: "wild_food",
      x: 6,
      y: 1,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: null
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.currentGoal).toBe("seek_food");
    expect(agent.x).toBe(2);
    expect(world.resources[0]?.quantity).toBe(1);
  });


  it("does not treat the broader resource-search radius as line of sight", () => {
    const world = makeWorld();
    const agent = makeAgent({
      x: 1,
      y: 1,
      role: "forager",
      currentGoal: "wait",
      perceptionRadius: 12,
      sightRadius: 1,
      explorationRecordIndex: -1,
      exploredTiles: [],
      explorationComplete: false,
      needs: { hunger: 65, thirst: 0, energy: 100, health: 100 }
    });
    const forest = world.tiles[1]?.[3];
    if (!forest) throw new Error("Test forest tile is missing");
    forest.terrain = "forest";
    forest.walkable = true;
    world.resources.push({
      id: "food-behind-unseen-forest",
      kind: "wild_food",
      x: 6,
      y: 1,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: null
    });
    world.agents.push(agent);

    stepWorld(world);

    expect(agent.inventory.food).toBe(0);
    expect(agent.currentGoal).toBe("explore");
    expect(world.resources[0]?.quantity).toBe(1);
  });

  it("lets a villager pass through a tile occupied by another resting villager", () => {
    const world = makeWorld();
    world.resources.push({
      id: "food-behind-crowd",
      kind: "wild_food",
      x: 4,
      y: 1,
      quantity: 3,
      maxQuantity: 3,
      regrowEveryTicks: null
    });
    const seeker = makeAgent({ id: "seeker", x: 1, y: 1 });
    const blocker = makeAgent({
      id: "blocker",
      x: 2,
      y: 1,
      role: "generalist",
      currentGoal: "wait",
      needs: { hunger: 0, thirst: 0, energy: 0, health: 100 }
    });
    world.agents = [seeker, blocker];

    stepWorld(world);
    expect(seeker.x).toBe(blocker.x);
    expect(seeker.y).toBe(blocker.y);

    stepWorld(world, 7);

    expect(world.events.some((event) => event.kind === "gather_food")).toBe(true);
  });

});
