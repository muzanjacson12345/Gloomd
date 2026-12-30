import { describe, expect, it } from "vitest";
import { createStarterAgents } from "../../src/core/agents";
import { createWorld } from "../../src/core/world-generation";
import { stepWorld } from "../../src/core/simulation";

function restingScenario(sheltered: boolean) {
  const world = createWorld(20261128, { width: 32, height: 24 });
  const agent = createStarterAgents(world, 1)[0];
  if (!agent) throw new Error("Could not create the survival test inhabitant");
  world.agents = [agent];
  agent.needs.hunger = 0;
  agent.needs.thirst = 0;
  agent.needs.energy = 20;
  agent.needs.health = 100;
  if (sheltered) {
    world.buildings.push({
      id: "safe-shelter",
      kind: "shelter",
      x: agent.x,
      y: agent.y,
      status: "complete",
      workDone: 12,
      workRequired: 12,
      builderId: agent.id
    });
    agent.homeId = "safe-shelter";
  }
  return { world, agent };
}

describe("shelter and recovery", () => {
  it("makes recovery outdoors slower than recovery at a completed shelter", () => {
    const outdoors = restingScenario(false);
    const sheltered = restingScenario(true);

    stepWorld(outdoors.world);
    stepWorld(sheltered.world);

    expect(outdoors.agent.needs.energy).toBe(22);
    expect(sheltered.agent.needs.energy).toBe(24);
    expect(outdoors.world.events.some((event) => event.kind === "rest")).toBe(true);
    expect(sheltered.world.events.some((event) => event.kind === "sleep")).toBe(true);
  });

  it("lets inhabitants recover health faster while resting beside a shelter", () => {
    const outdoors = restingScenario(false);
    const sheltered = restingScenario(true);
    for (const scenario of [outdoors, sheltered]) {
      scenario.agent.needs.energy = 60;
      scenario.agent.needs.health = 50;
      scenario.agent.needs.hunger = 20;
      scenario.agent.needs.thirst = 20;
      scenario.agent.explorationComplete = true;
    }

    stepWorld(outdoors.world);
    stepWorld(sheltered.world);

    expect(outdoors.agent.needs.health).toBeCloseTo(50.25, 5);
    expect(sheltered.agent.needs.health).toBeCloseTo(50.4, 5);
  });
});
