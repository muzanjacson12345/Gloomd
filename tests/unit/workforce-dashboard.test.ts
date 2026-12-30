import { describe, expect, it } from "vitest";
import { buildWorkforceDashboard } from "../../src/ui/workforce-dashboard";
import type { Agent, FarmPlot } from "../../src/core/types";

function makeAgent(
  id: string,
  role: Agent["role"],
  needs: Agent["needs"],
  options: { alive?: boolean; currentGoal?: Agent["currentGoal"]; destination?: Agent["destination"]; ageYears?: number; pregnancy?: Agent["pregnancy"] } = {}
): Agent {
  return {
    id,
    name: id,
    ageYears: options.ageYears ?? 30,
    x: 1,
    y: 1,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs,
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role,
    currentGoal: options.currentGoal ?? "wait",
    perceptionRadius: 12,
    destination: options.destination ?? null,
    alive: options.alive ?? true,
    homeId: null,
    buildingId: null,
    ...(options.pregnancy !== undefined ? { pregnancy: options.pregnancy } : {})
  };
}

const healthyNeeds: Agent["needs"] = { hunger: 10, thirst: 10, energy: 90, health: 95 };

describe("workforce dashboard model", () => {
  it("counts only living workers and calculates occupation percentages", () => {
    const model = buildWorkforceDashboard([
      makeAgent("a", "forager", healthyNeeds),
      makeAgent("b", "farmer", healthyNeeds),
      makeAgent("c", "hauler", healthyNeeds),
      makeAgent("dead", "farmer", { hunger: 100, thirst: 100, energy: 0, health: 0 }, { alive: false })
    ], [], 6);

    expect(model.livingCount).toBe(3);
    expect(model.occupations.find(item => item.role === "forager")).toMatchObject({ count: 1, percentage: 33 });
    expect(model.occupations.find(item => item.role === "farmer")).toMatchObject({ count: 1, percentage: 33 });
    expect(model.farmers.count).toBe(1);
    expect(model.farmers.percentage).toBe(33);
    expect(model.overall.health.healthy).toBe(3);
  });

  it("summarises farmer health, hunger and energy separately from the whole population", () => {
    const model = buildWorkforceDashboard([
      makeAgent("farmer-a", "farmer", { health: 50, hunger: 70, thirst: 20, energy: 15 }, { currentGoal: "tend_crop" }),
      makeAgent("farmer-b", "farmer", { health: 90, hunger: 20, thirst: 10, energy: 80 }, { currentGoal: "harvest_crop" }),
      makeAgent("forager", "forager", healthyNeeds)
    ], [], 4);

    expect(model.farmers.health).toEqual({ healthy: 1, strained: 1, critical: 0 });
    expect(model.farmers.hunger).toEqual({ healthy: 1, strained: 0, critical: 1 });
    expect(model.farmers.energy).toEqual({ healthy: 1, strained: 0, critical: 1 });
    expect(model.farmers.working).toBe(2);
    expect(model.farmers.idle).toBe(0);
  });

  it("shows travelling and idle farmers without treating waiting for crops as active field work", () => {
    const model = buildWorkforceDashboard([
      makeAgent("traveller", "farmer", healthyNeeds, { currentGoal: "tend_crop", destination: { x: 6, y: 4 } }),
      makeAgent("waiting", "farmer", healthyNeeds, { currentGoal: "wait_for_crops" }),
      makeAgent("idle", "farmer", healthyNeeds, { currentGoal: "wait" })
    ], [], 0);

    expect(model.farmers.travelling).toBe(1);
    expect(model.farmers.working).toBe(0);
    expect(model.farmers.waitingForCrops).toBe(1);
    expect(model.farmers.idle).toBe(1);
  });

  it("reports sleeping, resting, waiting for crops and genuine no-task separately", () => {
    const model = buildWorkforceDashboard([
      makeAgent("sleeping", "farmer", healthyNeeds, { currentGoal: "sleep" }),
      makeAgent("resting", "farmer", healthyNeeds, { currentGoal: "rest" }),
      makeAgent("waiting-crops", "farmer", healthyNeeds, { currentGoal: "wait_for_crops" }),
      makeAgent("no-task", "farmer", healthyNeeds, { currentGoal: "wait" }),
      makeAgent("working", "farmer", healthyNeeds, { currentGoal: "tend_crop" })
    ]);

    expect(model.farmers).toMatchObject({
      working: 1,
      travelling: 0,
      sleeping: 1,
      resting: 1,
      waitingForCrops: 1,
      idle: 1
    });
  });

  it("counts all farm stages and clamps invalid seed-bank values", () => {
    const plots: FarmPlot[] = [
      { id: "a", x: 1, y: 1, stage: "prepared", growthProgress: 0, lastTendedTick: 0 },
      { id: "b", x: 2, y: 1, stage: "growing", growthProgress: 40, lastTendedTick: 0 },
      { id: "c", x: 3, y: 1, stage: "ready", growthProgress: 100, lastTendedTick: 0 },
      { id: "d", x: 4, y: 1, stage: "withered", growthProgress: 0, lastTendedTick: 0 }
    ];
    const model = buildWorkforceDashboard([makeAgent("farmer", "farmer", healthyNeeds)], plots, -2);
    expect(model.farmStages).toEqual({ prepared: 1, growing: 1, ready: 1, withered: 1 });
    expect(model.seedBank).toBe(0);
  });

  it("shows the age-stage distribution and counts pregnancies only among living inhabitants", () => {
    const model = buildWorkforceDashboard([
      makeAgent("infant", "generalist", healthyNeeds, { ageYears: 1 }),
      makeAgent("child", "generalist", healthyNeeds, { ageYears: 7 }),
      makeAgent("adolescent", "generalist", healthyNeeds, { ageYears: 15 }),
      makeAgent("adult", "generalist", healthyNeeds, {
        ageYears: 30,
        pregnancy: { partnerId: "partner", conceivedAtTick: 10, progressYears: 0.2 }
      }),
      makeAgent("elder", "generalist", healthyNeeds, { ageYears: 72 }),
      makeAgent("dead-pregnant", "generalist", healthyNeeds, {
        alive: false,
        ageYears: 30,
        pregnancy: { partnerId: "partner", conceivedAtTick: 10, progressYears: 0.2 }
      })
    ]);

    expect(model.lifeStages).toEqual([
      { stage: "infant", count: 1, percentage: 20 },
      { stage: "child", count: 1, percentage: 20 },
      { stage: "adolescent", count: 1, percentage: 20 },
      { stage: "adult", count: 1, percentage: 20 },
      { stage: "elder", count: 1, percentage: 20 }
    ]);
    expect(model.pregnantCount).toBe(1);
  });

  it("returns finite zero percentages and stable summaries for an empty settlement", () => {
    const model = buildWorkforceDashboard([], [], Number.NaN);
    expect(model.livingCount).toBe(0);
    expect(model.farmers).toMatchObject({ count: 0, percentage: 0, working: 0, travelling: 0, sleeping: 0, resting: 0, waitingForCrops: 0, idle: 0 });
    expect(model.occupations.every(item => item.percentage === 0)).toBe(true);
    expect(model.seedBank).toBe(0);
    expect(model.pregnantCount).toBe(0);
    expect(model.lifeStages.every(stage => stage.count === 0 && stage.percentage === 0)).toBe(true);
  });
});
