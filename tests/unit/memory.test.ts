import { describe, expect, it } from "vitest";
import { addAgentMemory, MAX_AGENT_MEMORIES, rememberAgentEvent } from "../../src/core/memory";
import { createWorld } from "../../src/core/world-generation";
import { createStarterAgents } from "../../src/core/agents";
function makeAgent() {
  const world = createWorld(77, { width: 16, height: 16 });
  return createStarterAgents(world, 1)[0]!;
}
describe("bounded personal memories", () => {
  it("records a snapshot of an actual event at the inhabitant's location", () => {
    const agent = makeAgent();
    agent.x = 7; agent.y = 9;
    expect(rememberAgentEvent(agent, "event-a", 14, "gather_food", "Ari gathered food.")).toBe(true);
    expect(agent.memories).toEqual([{ id: "event-a", tick: 14, kind: "gather_food",
      summary: "Ari gathered food.", x: 7, y: 9 }]);
  });
  it("keeps the most recent memories within a fixed bound", () => {
    const agent = makeAgent();
    for (let tick = 0; tick < MAX_AGENT_MEMORIES + 5; tick += 1) {
      rememberAgentEvent(agent, `event-${tick}`, tick * 10, "gather_food", `Action ${tick}`);
    }
    expect(agent.memories).toHaveLength(MAX_AGENT_MEMORIES);
    expect(agent.memories?.[0]?.id).toBe("event-5");
    expect(agent.memories?.at(-1)?.id).toBe(`event-${MAX_AGENT_MEMORIES + 4}`);
  });
  it("does not store the same event identity twice", () => {
    const agent = makeAgent();
    const memory = { id: "shared-story", tick: 10, kind: "fish", summary: "Caught a fish.", x: agent.x, y: agent.y };
    expect(addAgentMemory(agent, memory)).toBe(true);
    expect(addAgentMemory(agent, memory)).toBe(false);
    expect(agent.memories).toHaveLength(1);
  });
  it("reduces duplicate action noise at the same location within three minutes", () => {
    const agent = makeAgent();
    expect(rememberAgentEvent(agent, "gather-1", 10, "gather_food", "Gathered one patch.")).toBe(true);
    expect(rememberAgentEvent(agent, "gather-2", 12, "gather_food", "Gathered one patch.")).toBe(false);
    expect(agent.memories).toHaveLength(1);
  });
  it("limits stored summaries instead of letting imported events grow without bound", () => {
    const agent = makeAgent();
    expect(rememberAgentEvent(agent, "long", 1, "gather_food", "x".repeat(500))).toBe(true);
    expect(agent.memories?.[0]?.summary).toHaveLength(240);
  });
});
