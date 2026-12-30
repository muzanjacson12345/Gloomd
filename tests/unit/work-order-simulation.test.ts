import { describe, expect, it } from "vitest";
import { createStarterAgents } from "../../src/core/agents";
import { stepWorld } from "../../src/core/simulation";
import { createWorld } from "../../src/core/world-generation";

describe("long-run work-order coordination", () => {
  it("keeps exclusive claims unique and resource quantities valid across many ticks", () => {
    const world = createWorld(606, { width: 24, height: 24 });
    world.agents = createStarterAgents(world, 6);
    world.tick = 89;

    for (let tick = 0; tick < 240; tick += 1) {
      stepWorld(world);
      const reservations = world.workReservations ?? [];
      const targetKeys = reservations.map((claim) => claim.kind + ":" + claim.targetId);
      const agentIds = reservations.map((claim) => claim.agentId);

      expect(new Set(targetKeys).size).toBe(targetKeys.length);
      expect(new Set(agentIds).size).toBe(agentIds.length);
      for (const claim of reservations) {
        expect(world.agents.some((agent) => agent.id === claim.agentId && agent.alive)).toBe(true);
        if (claim.kind === "resource") {
          expect(world.resources.some((resource) => resource.id === claim.targetId && resource.quantity > 0)).toBe(true);
        }
        if (claim.kind === "farm_plot") {
          expect((world.farmPlots ?? []).some((plot) => plot.id === claim.targetId)).toBe(true);
        }
      }

      for (const resource of world.resources) expect(resource.quantity).toBeGreaterThanOrEqual(0);
      for (const agent of world.agents) {
        expect(agent.inventory.food).toBeGreaterThanOrEqual(0);
        expect(agent.inventory.fish).toBeGreaterThanOrEqual(0);
        expect(agent.inventory.wood).toBeGreaterThanOrEqual(0);
        expect(agent.inventory.stone).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("does not create food or material work orders when reserves are already satisfied", () => {
    const world = createWorld(607, { width: 24, height: 24 });
    world.agents = createStarterAgents(world, 6);
    for (const agent of world.agents) agent.homeId = "existing-home";
    world.stockpile.inventory = { food: 120, fish: 0, wood: 120, stone: 120 };
    world.tick = 119;

    stepWorld(world);

    expect((world.workReservations ?? []).filter((claim) => claim.kind === "resource")).toEqual([]);
  });
  it("assigns a hungry villager to uproot roots when no ordinary wild food remains", () => {
    const world = createWorld(20261231, { width: 64, height: 48 });
    const agent = createStarterAgents(world, 1)[0];
    if (!agent) throw new Error("A starter villager was not created");
    const site = world.tiles.flatMap((row, y) => row.map((tile, x) => ({ tile, x, y })))
      .find(({ tile, x, y }) =>
        tile.walkable &&
        (tile.terrain === "grassland" || tile.terrain === "forest") &&
        (x !== world.stockpile.x || y !== world.stockpile.y)
      );
    if (!site) throw new Error("The test world has no suitable root-growing land");

    agent.x = site.x;
    agent.y = site.y;
    agent.currentGoal = "wait";
    agent.destination = null;
    agent.plannedPath = [];
    agent.roleChangedTick = 0;
    agent.needs.hunger = 65;
    agent.needs.thirst = 10;
    agent.needs.energy = 100;
    agent.inventory.food = 0;
    agent.inventory.fish = 0;
    agent.exploredTiles = [site.y * world.width + site.x];
    world.agents = [agent];
    world.exploredTiles = [site.y * world.width + site.x];
    world.stockpile.inventory.food = 0;
    world.stockpile.inventory.fish = 0;
    world.resources = [{
      id: "only-root-patch",
      kind: "roots",
      x: site.x,
      y: site.y,
      quantity: 3,
      maxQuantity: 3,
      regrowEveryTicks: 10_080,
      rootGrowthStage: "mature"
    }];
    world.tick = 149;

    const events = stepWorld(world);

    expect(events.some(event => event.kind === "gather_roots")).toBe(true);
    expect(agent.inventory.food).toBe(3);
    expect(world.resources[0]).toMatchObject({
      kind: "roots",
      quantity: 0,
      rootGrowthStage: "recovering",
      nextRegrowTick: world.tick + 10_080
    });
  });

});
