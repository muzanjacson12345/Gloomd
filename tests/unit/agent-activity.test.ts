import { describe, expect, it } from "vitest";
import { formatAgentGoal, formatJobDistribution } from "../../src/ui/agent-activity";
import type { AgentGoal } from "../../src/core/types";

describe("readable inhabitant activity", () => {
  const cases: readonly [AgentGoal, string][] = [
    ["seek_food", "Searching for food"],
    ["gather", "Gathering food"],
    ["eat", "Eating"],
    ["seek_water", "Finding water"],
    ["drink", "Drinking"],
    ["rest", "Resting"],
    ["explore", "Exploring"],
    ["gather_wood", "Gathering wood"],
    ["gather_stone", "Gathering stone"],
    ["deliver_resources", "Hauling to stockpile"],
    ["deliver_food", "Delivering food to storage"],
    ["seek_shared_food", "Walking to communal food"],
    ["collect_ration", "Collecting a meal"],
    ["build_shelter", "Building a shelter"],
    ["search_resources", "Searching for building materials"],
    ["wait_for_materials", "Looking for available wood or stone"],
    ["find_build_site", "Finding a building site"],
    ["prepare_field", "Preparing a field"],
    ["plant_crop", "Planting crops"],
    ["tend_crop", "Tending crops"],
    ["harvest_crop", "Harvesting crops"],
    ["wait_for_crops", "Waiting for crops to grow"],
    ["wait", "Idle — no useful task available nearby"]
  ];

  it.each(cases)("translates %s into a clear current activity", (goal, label) => {
    expect(formatAgentGoal(goal)).toBe(label);
  });

  it("summarises visible occupations and excludes dead inhabitants", () => {
    const makeAgent = (id: string, role: import("../../src/core/types").AgentRole, alive = true) => ({
      id,
      name: id,
      ageYears: 30,
      x: 1,
      y: 1,
      traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
      needs: { hunger: 0, thirst: 0, energy: 100, health: 100 },
      inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
      role,
      currentGoal: "wait" as const,
      perceptionRadius: 12,
      alive,
      homeId: null,
      buildingId: null
    });

    expect(formatJobDistribution([
      makeAgent("one", "forager"),
      makeAgent("two", "forager"),
      makeAgent("three", "farmer"),
      makeAgent("four", "hauler"),
      makeAgent("five", "builder", false)
    ])).toBe("FORAGER 2 · FARMER 1 · HAULER 1");
    expect(formatJobDistribution([])).toBe("NO ACTIVE JOBS");
  });

});
