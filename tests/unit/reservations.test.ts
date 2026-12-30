import { describe, expect, it } from "vitest";
import { createStarterAgents } from "../../src/core/agents";
import { createWorld } from "../../src/core/world-generation";
import { advanceWorkReservation, getAgentWorkReservation, isWorksiteReserved, pruneWorksiteReservations, releaseAgentWorksites, reserveWorksite } from "../../src/core/reservations";

describe("temporary worksite reservations", () => {
  it("prevents a second worker claiming a resource that is already reserved en route", () => {
    const world = createWorld(401, { width: 24, height: 24 });
    world.agents = createStarterAgents(world, 2);
    const first = world.agents[0];
    const second = world.agents[1];
    if (!first || !second) throw new Error("Test workers were not created");
    first.currentGoal = "gather_wood";
    second.currentGoal = "gather_wood";
    world.resources.push({
      id: "wood-patch", kind: "wood", x: 7, y: 8,
      quantity: 1, maxQuantity: 1, regrowEveryTicks: null
    });

    expect(reserveWorksite(world, first.id, "resource", "wood-patch", 7, 8)).toBe(true);
    expect(isWorksiteReserved(world, "resource", "wood-patch", second.id)).toBe(true);
    expect(reserveWorksite(world, second.id, "resource", "wood-patch", 7, 8)).toBe(false);
    expect(world.workReservations).toHaveLength(1);
  });

  it("releases a worker's old claim before assigning it a new worksite", () => {
    const world = createWorld(402, { width: 24, height: 24 });
    world.agents = createStarterAgents(world, 2);
    const first = world.agents[0];
    const second = world.agents[1];
    if (!first || !second) throw new Error("Test workers were not created");
    first.currentGoal = "gather_wood";
    world.resources.push(
      { id: "wood-a", kind: "wood", x: 4, y: 4, quantity: 1, maxQuantity: 1, regrowEveryTicks: null },
      { id: "wood-b", kind: "wood", x: 5, y: 5, quantity: 1, maxQuantity: 1, regrowEveryTicks: null }
    );
    expect(reserveWorksite(world, first.id, "resource", "wood-a", 4, 4)).toBe(true);
    expect(reserveWorksite(world, first.id, "resource", "wood-b", 5, 5)).toBe(true);
    expect(world.workReservations).toHaveLength(1);
    expect(world.workReservations?.[0]?.targetId).toBe("wood-b");
    releaseAgentWorksites(world, first.id);
    expect(reserveWorksite(world, second.id, "resource", "wood-a", 4, 4)).toBe(true);
  });

  it("stores and updates the reason and priority for an active work claim", () => {
    const world = createWorld(405, { width: 24, height: 24 });
    world.agents = createStarterAgents(world, 1);
    const agent = world.agents[0];
    if (!agent) throw new Error("Test worker was not created");
    world.resources.push({
      id: "wood-for-shelter", kind: "wood", x: 7, y: 7,
      quantity: 8, maxQuantity: 8, regrowEveryTicks: null
    });

    expect(reserveWorksite(world, agent.id, "resource", "wood-for-shelter", 7, 7, {
      reason: "The settlement needs wood for shelter.",
      priority: 65,
      requestedUnits: 5
    })).toBe(true);
    expect(getAgentWorkReservation(world, agent.id)).toMatchObject({
      targetId: "wood-for-shelter",
      reason: "The settlement needs wood for shelter.",
      priority: 65,
      requestedUnits: 5
    });

    expect(reserveWorksite(world, agent.id, "resource", "wood-for-shelter", 7, 7, {
      reason: "The settlement now needs more wood.",
      priority: 70
    })).toBe(true);
    expect(getAgentWorkReservation(world, agent.id)).toMatchObject({
      reason: "The settlement now needs more wood.",
      priority: 70,
      requestedUnits: 5
    });
  });

  it("tracks several work ticks and charges energy before the resource is ready", () => {
    const world = createWorld(406, { width: 24, height: 24 });
    world.agents = createStarterAgents(world, 1);
    const agent = world.agents[0];
    if (!agent) throw new Error("Test worker was not created");
    agent.needs.energy = 100;
    agent.currentGoal = "gather_wood";
    world.resources.push({
      id: "timber",
      kind: "wood",
      x: 7,
      y: 7,
      quantity: 8,
      maxQuantity: 8,
      regrowEveryTicks: null
    });
    expect(reserveWorksite(world, agent.id, "resource", "timber", 7, 7, { workRequiredTicks: 4 })).toBe(true);

    expect(advanceWorkReservation(world, agent.id, "resource", "timber", 0.5)).toMatchObject({
      progressTicks: 1,
      requiredTicks: 4,
      completed: false
    });
    expect(advanceWorkReservation(world, agent.id, "resource", "timber", 0.5)).toMatchObject({
      progressTicks: 2,
      requiredTicks: 4,
      completed: false
    });
    expect(agent.needs.energy).toBe(99);
    expect(getAgentWorkReservation(world, agent.id)).toMatchObject({
      workProgressTicks: 2,
      workRequiredTicks: 4
    });

    expect(advanceWorkReservation(world, agent.id, "resource", "timber", 0.5)).toMatchObject({
      progressTicks: 3,
      requiredTicks: 4,
      completed: false
    });
    expect(advanceWorkReservation(world, agent.id, "resource", "timber", 0.5)).toMatchObject({
      progressTicks: 4,
      requiredTicks: 4,
      completed: true
    });
  });

  it("does not restart progress when the same agent refreshes its existing worksite claim", () => {
    const world = createWorld(407, { width: 24, height: 24 });
    world.agents = createStarterAgents(world, 1);
    const agent = world.agents[0];
    if (!agent) throw new Error("Test worker was not created");
    expect(reserveWorksite(world, agent.id, "resource", "wood", 4, 4, { workRequiredTicks: 5 })).toBe(true);
    advanceWorkReservation(world, agent.id, "resource", "wood", 0.4);
    advanceWorkReservation(world, agent.id, "resource", "wood", 0.4);
    expect(reserveWorksite(world, agent.id, "resource", "wood", 4, 4, { workRequiredTicks: 5 })).toBe(true);
    expect(getAgentWorkReservation(world, agent.id)).toMatchObject({
      workProgressTicks: 2,
      workRequiredTicks: 5
    });
  });

  it("clears claims held by dead, reassigned, or depleted-node workers", () => {
    const world = createWorld(403, { width: 24, height: 24 });
    world.agents = createStarterAgents(world, 2);
    const first = world.agents[0];
    const second = world.agents[1];
    if (!first || !second) throw new Error("Test workers were not created");
    first.currentGoal = "gather_wood";
    second.currentGoal = "plant_crop";
    world.resources.push({
      id: "wood-a", kind: "wood", x: 4, y: 4,
      quantity: 1, maxQuantity: 1, regrowEveryTicks: null
    });
    world.farmPlots = [{
      id: "plot-a", x: 5, y: 5, stage: "growing", growthProgress: 20, lastTendedTick: 0
    }];
    expect(reserveWorksite(world, first.id, "resource", "wood-a", 4, 4)).toBe(true);
    expect(reserveWorksite(world, second.id, "farm_plot", "plot-a", 5, 5)).toBe(true);

    const woodNode = world.resources.find((resource) => resource.id === "wood-a");
    if (!woodNode) throw new Error("Test wood node is missing");
    woodNode.quantity = 0;
    first.alive = false;
    second.currentGoal = "wait";
    pruneWorksiteReservations(world);

    expect(world.workReservations).toHaveLength(0);
  });
  it("keeps a failed-field cleanup claim while the farmer is travelling, then releases it when interrupted", () => {
    const world = createWorld(404, { width: 24, height: 24 });
    world.agents = createStarterAgents(world, 1);
    const farmer = world.agents[0];
    if (!farmer) throw new Error("Test farmer was not created");
    farmer.currentGoal = "clear_failed_field";
    world.farmPlots = [{
      id: "withered-field",
      x: 5,
      y: 5,
      stage: "withered",
      growthProgress: 0,
      lastTendedTick: 0
    }];

    expect(reserveWorksite(world, farmer.id, "farm_plot", "withered-field", 5, 5)).toBe(true);
    pruneWorksiteReservations(world);

    expect(world.workReservations).toHaveLength(1);
    expect(world.workReservations?.[0]?.targetId).toBe("withered-field");

    farmer.currentGoal = "wait";
    pruneWorksiteReservations(world);
    expect(world.workReservations).toHaveLength(0);
  });

});
