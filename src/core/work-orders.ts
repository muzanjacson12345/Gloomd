import type { AgentGoal, WorkReservationKind } from "./types";

export type WorkOrderKind = "food" | "fish" | "wood" | "stone" | "farm";

export interface WorkOrderCandidate {
  agentId: string;
  targetId: string;
  targetX: number;
  targetY: number;
  path?: { x: number; y: number }[];
  reservationKind?: WorkReservationKind;
  kind: WorkOrderKind;
  goal: AgentGoal;
  /** Settlement urgency on a 0–100 scale. Urgency intentionally dominates other preferences. */
  priority: number;
  requestedUnits: number;
  reason: string;
  /** Estimated walkable path length in tiles. */
  distance: number;
  /** Relevant learned skill on a 0–100 scale. */
  skill: number;
  /** Agent diligence on a 0–1 scale. */
  diligence: number;
  /** Suitability of the agent's learned occupation for this order, 0–1. */
  roleAffinity: number;
  /** 1 when continuing a valid existing task, 0 when starting a new one. */
  continuity: number;
  /** Recency-weighted evidence from the agent's own successful work memories. */
  recentExperience?: number;
  /** Share of the agent's latest work memories spent on this same work category. */
  recentRepetition?: number;
  /** Curiosity encourages learning unfamiliar work when urgency is comparable. */
  curiosity?: number;
  /** Actual quantity/yield available at the target, used to avoid poor-value trips. */
  targetYield?: number;
}

export interface AssignedWorkOrder extends WorkOrderCandidate {
  score: number;
}

function bounded(value: number, minimum: number, maximum: number): number {
  if (!Number.isFinite(value)) return minimum;
  return Math.max(minimum, Math.min(maximum, value));
}

function normalise(candidate: WorkOrderCandidate): WorkOrderCandidate | null {
  if (!candidate.agentId.trim() || !candidate.targetId.trim() ||
      !Number.isFinite(candidate.targetX) || !Number.isFinite(candidate.targetY)) {
    return null;
  }
  return {
    ...candidate,
    targetX: Math.floor(candidate.targetX),
    targetY: Math.floor(candidate.targetY),
    priority: bounded(candidate.priority, 0, 100),
    requestedUnits: Math.floor(bounded(candidate.requestedUnits, 0, 1_000_000)),
    distance: bounded(candidate.distance, 0, 100_000),
    skill: bounded(candidate.skill, 0, 100),
    diligence: bounded(candidate.diligence, 0, 1),
    roleAffinity: bounded(candidate.roleAffinity, 0, 1),
    continuity: bounded(candidate.continuity, 0, 1),
    recentExperience: bounded(candidate.recentExperience ?? 0, 0, 100),
    recentRepetition: bounded(candidate.recentRepetition ?? 0, 0, 1),
    curiosity: bounded(candidate.curiosity ?? 0, 0, 1),
    targetYield: bounded(candidate.targetYield ?? 0, 0, 1_000_000)
  };
}

/**
 * Urgency dominates worker preference. Skill, diligence, role fit and
 * continuity choose between similarly urgent jobs; distance discourages
 * wasteful travel without allowing a minor route difference to defeat need.
 */
export function scoreWorkOrderCandidate(candidate: WorkOrderCandidate): number {
  const orderUrgency = bounded(candidate.priority, 0, 100) * 10_000;
  const skillFit = bounded(candidate.skill, 0, 100) * 4;
  const diligenceFit = bounded(candidate.diligence, 0, 1) * 80;
  const roleFit = bounded(candidate.roleAffinity, 0, 1) * 100;
  const continuityBonus = bounded(candidate.continuity, 0, 1) * 120;
  const experienceBonus = bounded(candidate.recentExperience ?? 0, 0, 100) * 2.5;
  const curiosityBonus = bounded(candidate.curiosity ?? 0, 0, 1) *
    (1 - bounded(candidate.recentExperience ?? 0, 0, 100) / 100) * 60;
  const repetitionPenalty = bounded(candidate.recentRepetition ?? 0, 0, 1) * 80;
  const targetValueBonus = Math.log2(1 + bounded(candidate.targetYield ?? 0, 0, 1_000_000)) * 18;
  const travelPenalty = bounded(candidate.distance, 0, 100_000) * 8;
  return orderUrgency + skillFit + diligenceFit + roleFit + continuityBonus +
    experienceBonus + curiosityBonus + targetValueBonus - repetitionPenalty - travelPenalty;
}

/**
 * Deterministic greedy matching. Each inhabitant receives at most one order,
 * and each exclusive target can be claimed by at most one inhabitant.
 */
export interface WorkOrderLimits {
  byKind?: Partial<Record<WorkOrderKind, number>>;
  maxTotal?: number;
}

export function assignWorkOrders(
  candidates: readonly WorkOrderCandidate[],
  limits: WorkOrderLimits = {}
): AssignedWorkOrder[] {
  const ranked = candidates
    .map(normalise)
    .filter((candidate): candidate is WorkOrderCandidate => candidate !== null)
    .filter((candidate) => candidate.requestedUnits > 0)
    .map((candidate) => ({ ...candidate, score: scoreWorkOrderCandidate(candidate) }))
    .sort((left, right) =>
      right.score - left.score ||
      left.agentId.localeCompare(right.agentId) ||
      left.targetId.localeCompare(right.targetId) ||
      left.kind.localeCompare(right.kind)
    );

  const assignedAgents = new Set<string>();
  const assignedTargets = new Set<string>();
  const assignedKinds = new Map<WorkOrderKind, number>();
  const assignments: AssignedWorkOrder[] = [];
  const maxTotal = Number.isFinite(limits.maxTotal)
    ? Math.max(0, Math.floor(limits.maxTotal as number))
    : Number.POSITIVE_INFINITY;

  for (const candidate of ranked) {
    if (assignments.length >= maxTotal) break;
    const targetKey = candidate.kind + "\\u0000" + candidate.targetId;
    const kindLimit = limits.byKind?.[candidate.kind];
    if (assignedAgents.has(candidate.agentId) || assignedTargets.has(targetKey) ||
        (kindLimit !== undefined &&
          (assignedKinds.get(candidate.kind) ?? 0) >= Math.max(0, Math.floor(kindLimit)))) {
      continue;
    }
    assignedAgents.add(candidate.agentId);
    assignedTargets.add(targetKey);
    assignedKinds.set(candidate.kind, (assignedKinds.get(candidate.kind) ?? 0) + 1);
    assignments.push(candidate);
  }

  return assignments;
}
