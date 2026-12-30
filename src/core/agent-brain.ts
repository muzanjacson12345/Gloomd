import type { Agent, AgentMemory } from "./types";
import type { WorkOrderKind } from "./work-orders";

export interface AgentWorkLearning {
  /** Recency-weighted successful work history, from 0 to 100. */
  experience: number;
  /** Share of recent work memories spent on this category, from 0 to 1. */
  repetition: number;
  /** Stable personality trait, from 0 to 1. */
  curiosity: number;
}

const MEMORY_WINDOW_TICKS = 2_880;
const RECENT_WORK_SAMPLE = 8;
const EXPERIENCE_PER_RECENT_SUCCESS = 24;

const WORK_KIND_BY_EVENT: Readonly<Record<string, WorkOrderKind>> = {
  gather_food: "food",
  gather_roots: "food",
  eat: "food",
  deliver_food: "food",
  collect_ration: "food",
  fish: "fish",
  eat_fish: "fish",
  gather_wood: "wood",
  gather_stone: "stone",
  field_prepared: "farm",
  crop_planted: "farm",
  crop_tended: "farm",
  crop_harvested: "farm",
  field_cleared: "farm"
};

function bounded(value: number, minimum: number, maximum: number): number {
  if (!Number.isFinite(value)) return minimum;
  return Math.max(minimum, Math.min(maximum, value));
}

function memoryMatchesKind(memory: AgentMemory, kind: WorkOrderKind): boolean {
  const mappedKind = WORK_KIND_BY_EVENT[memory.kind];
  if (mappedKind === kind) return true;
  const summary = memory.summary.toLowerCase();
  if (memory.kind === "deliver_resources") {
    return (kind === "wood" && summary.includes("wood")) ||
      (kind === "stone" && summary.includes("stone"));
  }
  if (memory.kind === "deliver_food") {
    return kind === "food" || (kind === "fish" && summary.includes("fish"));
  }
  return false;
}

function isWorkMemory(memory: AgentMemory): boolean {
  return WORK_KIND_BY_EVENT[memory.kind] !== undefined ||
    (memory.kind === "deliver_resources" &&
      (memory.summary.toLowerCase().includes("wood") || memory.summary.toLowerCase().includes("stone")));
}

/**
 * Convert an inhabitant's real event memories into a small learning signal.
 * Only completed actions count as experience. Failed plans and job labels do
 * not, and older experience fades so a villager can adapt to a new life.
 */
export function getAgentWorkLearning(
  agent: Agent,
  kind: WorkOrderKind,
  currentTick: number
): AgentWorkLearning {
  const memories = (agent.memories ?? [])
    .filter((memory) => {
      const age = currentTick - memory.tick;
      return isWorkMemory(memory) &&
        Number.isFinite(memory.tick) &&
        age >= 0 &&
        age <= MEMORY_WINDOW_TICKS;
    })
    .sort((left, right) => left.tick - right.tick || left.id.localeCompare(right.id));

  const recent = memories.slice(-RECENT_WORK_SAMPLE);
  const matching = memories.filter((memory) => memoryMatchesKind(memory, kind));
  const experience = Math.min(100, matching.reduce((total, memory) => {
    const age = currentTick - memory.tick;
    const freshness = 1 - age / MEMORY_WINDOW_TICKS;
    return total + EXPERIENCE_PER_RECENT_SUCCESS * freshness;
  }, 0));
  const repetition = recent.length === 0
    ? 0
    : recent.filter((memory) => memoryMatchesKind(memory, kind)).length / recent.length;

  return {
    experience,
    repetition,
    curiosity: bounded(agent.traits?.curiosity ?? 0, 0, 1)
  };
}
