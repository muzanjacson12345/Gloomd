import { canStepBetweenWalkableTiles, findPath, updateAgentOccupancyIndex } from "./pathfinding";
import type { Agent, GridPoint, TerrainType, WorldState } from "./types";

export const MOVEMENT_PROGRESS_PER_TICK = 1;
const TERRAIN_MOVEMENT_COST: Record<TerrainType, number> = {
  grassland: 1, beach: 1.12, forest: 1.25, hill: 1.45,
  water: Number.POSITIVE_INFINITY, river: Number.POSITIVE_INFINITY, mountain: Number.POSITIVE_INFINITY
};

export function getTerrainMovementCost(world: WorldState, point: GridPoint): number {
  const terrain = world.tiles[point.y]?.[point.x]?.terrain;
  return terrain ? TERRAIN_MOVEMENT_COST[terrain] : Number.POSITIVE_INFINITY;
}
export function getCarriedLoadMultiplier(agent: Agent | undefined): number {
  const inventory = agent?.inventory;
  if (!inventory) return 1;
  const load = inventory.food * 0.35 + inventory.fish * 0.35 + inventory.wood + inventory.stone * 1.25;
  return 1 + Math.min(0.4, load * 0.04);
}
/** Shared by path planning, authoritative step timing and visual interpolation. */
export function getMovementStepCost(world: WorldState, agent: Agent | undefined, from: GridPoint, to: GridPoint): number {
  const dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y);
  if ((dx === 0 && dy === 0) || Math.max(dx, dy) !== 1) return Number.POSITIVE_INFINITY;
  const fromCost = getTerrainMovementCost(world, from), toCost = getTerrainMovementCost(world, to);
  if (!Number.isFinite(fromCost) || !Number.isFinite(toCost)) return Number.POSITIVE_INFINITY;
  return (dx === 1 && dy === 1 ? Math.SQRT2 : 1) *
    ((fromCost + toCost) / 2) * getCarriedLoadMultiplier(agent);
}
/**
 * Rebuild a stale route when a new structure or terrain change blocks its
 * next step. Other inhabitants are deliberately not movement obstacles.
 */
export function repairBlockedMovementPath(
  world: WorldState,
  agent: Agent,
  destination: GridPoint,
  plannedPath: GridPoint[]
): GridPoint[] | null {
  const next = plannedPath[0];
  if (!next || canStepBetweenWalkableTiles(world, agent, next)) return plannedPath;
  return findPath(
    world,
    agent,
    destination,
    undefined,
    (from, to) => getMovementStepCost(world, agent, from, to)
  );
}

/** Accrue one minute of movement work and commit at most one legal adjacent grid step. */
export function advanceAgentOneStep(world: WorldState, agent: Agent, destination: GridPoint): boolean {
  const from = { x: agent.x, y: agent.y };
  const stepCost = getMovementStepCost(world, agent, from, destination);
  if (!Number.isFinite(stepCost)) return false;
  const accumulated = (agent.movementProgress ?? 0) + MOVEMENT_PROGRESS_PER_TICK;
  if (accumulated + 1e-9 < stepCost) {
    agent.movementProgress = accumulated;
    return false;
  }
  agent.movementProgress = Math.max(0, accumulated - stepCost);
  agent.lastMovementCost = stepCost;
  updateAgentOccupancyIndex(world, agent, from, destination);
  agent.x = destination.x;
  agent.y = destination.y;
  agent.needs.energy = Math.max(0, agent.needs.energy - 0.5);
  return true;
}

/** Render-only position while movement work accumulates toward the next tile. */
export function getAgentMovementPreview(world: WorldState, agent: Agent): GridPoint | null {
  const next = agent.plannedPath?.[0];
  const accumulated = agent.movementProgress ?? 0;
  if (!next || accumulated <= 0) return null;
  if (!canStepBetweenWalkableTiles(world, agent, next)) return null;
  const stepCost = getMovementStepCost(world, agent, agent, next);
  if (!Number.isFinite(stepCost) || stepCost <= 0) return null;
  const progress = Math.max(0, Math.min(1, accumulated / stepCost));
  if (progress <= 0) return null;
  return {
    x: agent.x + (next.x - agent.x) * progress,
    y: agent.y + (next.y - agent.y) * progress
  };
}

/** Prefer a validated partial-step preview, then the animator, then grid state. */
export function getAgentVisualPosition(
  world: WorldState,
  agent: Agent,
  animatedPosition: GridPoint = { x: agent.x, y: agent.y }
): GridPoint {
  // A committed tile is already being interpolated by AgentMotionAnimator.
  // Never replace that in-flight segment with leftover credit for the next step.
  const animationIsInFlight =
    Math.abs(animatedPosition.x - agent.x) > 1e-9 ||
    Math.abs(animatedPosition.y - agent.y) > 1e-9;
  if (animationIsInFlight) return { ...animatedPosition };
  return getAgentMovementPreview(world, agent) ?? { ...animatedPosition };
}
