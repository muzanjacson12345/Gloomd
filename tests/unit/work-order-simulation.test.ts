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
});
