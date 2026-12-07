import type { Agent, AgentMemory } from "./types";

export const MAX_AGENT_MEMORIES = 24;
export const MAX_SHAREABLE_MEMORY_AGE_TICKS = 2_880;
const MAX_MEMORY_SUMMARY_LENGTH = 240;
const DUPLICATE_MEMORY_WINDOW_TICKS = 3;

export function addAgentMemory(agent: Agent, memory: AgentMemory): boolean {
  const memories = agent.memories ?? (agent.memories = []);
  if (memories.some((entry) => entry.id === memory.id)) return false;
  if (memory.sourceAgentId === undefined) {
    const duplicate = [...memories].reverse().find((entry) =>
      entry.sourceAgentId === undefined && entry.kind === memory.kind &&
      entry.summary === memory.summary && entry.x === memory.x && entry.y === memory.y &&
      memory.tick >= entry.tick && memory.tick - entry.tick <= DUPLICATE_MEMORY_WINDOW_TICKS
    );
    if (duplicate) return false;
  }
  memories.push({ ...memory, summary: memory.summary.slice(0, MAX_MEMORY_SUMMARY_LENGTH) });
  if (memories.length > MAX_AGENT_MEMORIES) memories.splice(0, memories.length - MAX_AGENT_MEMORIES);
  return true;
}

export function rememberAgentEvent(agent: Agent, id: string, tick: number, kind: string, summary: string): boolean {
  return addAgentMemory(agent, { id, tick, kind, summary, x: agent.x, y: agent.y });
}
