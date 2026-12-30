import { describe, expect, it } from "vitest";
import { getAgentWorkLearning } from "../../src/core/agent-brain";
import type { Agent, AgentMemory } from "../../src/core/types";

function makeAgent(memories: AgentMemory[] = [], curiosity = 0.5): Agent {
  return {
    id: "agent-a",
    name: "Ari",
    traits: { curiosity, diligence: 0.5, sociability: 0.5 },
    memories
  } as Agent;
}

function memory(id: string, tick: number, kind: string): AgentMemory {
  return { id, tick, kind, summary: kind, x: 1, y: 1 };
}

describe("experience-based agent learning", () => {
  it("learns from recent completed work rather than job labels", () => {
    const agent = makeAgent([
      memory("a", 95, "gather_food"),
      memory("b", 98, "gather_food"),
      memory("c", 99, "crop_harvested")
    ]);
    const food = getAgentWorkLearning(agent, "food", 100);
    const farm = getAgentWorkLearning(agent, "farm", 100);

    expect(food.experience).toBeGreaterThan(farm.experience);
    expect(farm.experience).toBeGreaterThan(0);
  });

  it("lets old work memories fade when a villager changes what they do", () => {
    const agent = makeAgent([
      memory("old-a", 10, "gather_wood"),
      memory("old-b", 20, "gather_wood"),
      memory("new-a", 2_870, "gather_food")
    ]);

    expect(getAgentWorkLearning(agent, "wood", 2_880).experience).toBeLessThan(1);
    expect(getAgentWorkLearning(agent, "food", 2_880).experience).toBeGreaterThan(0);
  });

  it("detects repeated recent work so assignments can favour variety", () => {
    const agent = makeAgent([
      memory("a", 91, "gather_food"),
      memory("b", 92, "gather_food"),
      memory("c", 93, "gather_food"),
      memory("d", 94, "fish")
    ]);

    expect(getAgentWorkLearning(agent, "food", 100).repetition).toBe(0.75);
    expect(getAgentWorkLearning(agent, "fish", 100).repetition).toBe(0.25);
  });

  it("credits resource delivery to the actual materials carried", () => {
    const agent = makeAgent([
      memory("mixed-delivery", 99, "deliver_resources")
    ]);
    agent.memories![0]!.summary = "Ari delivered 3 wood and 2 stone to storage.";

    expect(getAgentWorkLearning(agent, "wood", 100).experience).toBeGreaterThan(0);
    expect(getAgentWorkLearning(agent, "stone", 100).experience).toBeGreaterThan(0);
    expect(getAgentWorkLearning(agent, "food", 100).experience).toBe(0);
  });

  it("uses curiosity only as a bounded personality preference", () => {
    expect(getAgentWorkLearning(makeAgent([], 2), "food", 100).curiosity).toBe(1);
    expect(getAgentWorkLearning(makeAgent([], -1), "food", 100).curiosity).toBe(0);
    expect(getAgentWorkLearning(makeAgent([], Number.NaN), "food", 100).curiosity).toBe(0);
  });

  it("does not learn from future events or non-work memories", () => {
    const agent = makeAgent([
      memory("future", 101, "gather_food"),
      memory("social", 99, "knowledge_shared"),
      memory("role", 99, "job_changed")
    ]);

    expect(getAgentWorkLearning(agent, "food", 100)).toMatchObject({
      experience: 0,
      repetition: 0
    });
  });
});
