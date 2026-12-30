import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { estimateDailyFoodDemand, getFoodDaysOfCover } from "../../src/core/food-economy";
import type { Agent } from "../../src/core/types";

function makeAgent(id: string, alive = true): Agent {
  return {
    id,
    name: id,
    ageYears: 30,
    x: 1,
    y: 1,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "forager",
    currentGoal: "wait",
    perceptionRadius: 12,
    alive,
    homeId: null,
    buildingId: null
  };
}

describe("food demand and days of cover", () => {
  it("estimates demand from the current hunger gain and meal restoration", () => {
    expect(estimateDailyFoodDemand([makeAgent("a")])).toBeCloseTo((0.08 * 1_440) / 35);
    expect(estimateDailyFoodDemand([makeAgent("a"), makeAgent("b")])).toBeCloseTo((0.08 * 1_440 * 2) / 35);
  });

  it("excludes dead people from daily food demand", () => {
    expect(estimateDailyFoodDemand([makeAgent("living"), makeAgent("dead", false)]))
      .toBeCloseTo((0.08 * 1_440) / 35);
  });

  it("counts stored and carried meals but not unharvested wild food, roots or crops", () => {
    const world = createWorld(405, { width: 16, height: 16 });
    world.agents = [makeAgent("a")];
    world.stockpile.inventory.food = 7;
    world.stockpile.inventory.fish = 3;
    world.agents[0]!.inventory.food = 2;
    world.resources.push({
      id: "unharvested-roots",
      kind: "roots" as never,
      x: 2,
      y: 2,
      quantity: 50,
      maxQuantity: 50,
      regrowEveryTicks: 10_080,
      rootGrowthStage: "mature"
    } as never);
    expect(getFoodDaysOfCover(world)).toBeCloseTo(12 / ((0.08 * 1_440) / 35));
  });

  it("returns zero days of cover for an empty settlement", () => {
    const world = createWorld(406, { width: 16, height: 16 });
    expect(getFoodDaysOfCover(world)).toBe(0);
  });

  it("returns zero when there are no living consumers", () => {
    const world = createWorld(407, { width: 16, height: 16 });
    world.agents = [makeAgent("dead", false)];
    world.stockpile.inventory.food = 50;
    expect(getFoodDaysOfCover(world)).toBe(0);
  });
});
