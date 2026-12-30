import type { WorkReservation, WorkReservationKind, WorldState } from "./types";

const RESOURCE_GOALS = new Set(["seek_food", "seek_fish", "gather_wood", "gather_stone"]);
const FARM_GOALS = new Set(["plant_crop", "tend_crop", "harvest_crop", "clear_failed_field"]);

interface ReservationLookup {
  tick: number;
  source: WorkReservation[] | undefined;
  length: number;
  agents: WorldState["agents"];
  agentCount: number;
  byTarget: Map<string, WorkReservation[]>;
}
const reservationLookups = new WeakMap<WorldState, ReservationLookup>();
function reservationKey(kind: WorkReservationKind, targetId: string): string {
  return kind + "\\u0000" + targetId;
}
function getReservationLookup(world: WorldState): ReservationLookup {
  const source = world.workReservations;
  const length = source?.length ?? 0;
  const existing = reservationLookups.get(world);
  if (existing && existing.tick === world.tick && existing.source === source &&
      existing.length === length && existing.agents === world.agents &&
      existing.agentCount === world.agents.length) return existing;

  const livingAgentIds = new Set(world.agents.filter((agent) => agent.alive).map((agent) => agent.id));
  const byTarget = new Map<string, WorkReservation[]>();
  for (const reservation of source ?? []) {
    if (!livingAgentIds.has(reservation.agentId)) continue;
    const key = reservationKey(reservation.kind, reservation.targetId);
    const matches = byTarget.get(key) ?? [];
    matches.push(reservation);
    byTarget.set(key, matches);
  }
  const refreshed = { tick: world.tick, source, length, agents: world.agents,
    agentCount: world.agents.length, byTarget };
  reservationLookups.set(world, refreshed);
  return refreshed;
}

export function isWorksiteReserved(
  world: WorldState,
  kind: WorkReservationKind,
  targetId: string,
  exceptAgentId?: string
): boolean {
  const matches = getReservationLookup(world).byTarget.get(reservationKey(kind, targetId));
  return Boolean(matches?.some((reservation) => reservation.agentId !== exceptAgentId));
}

export interface WorkReservationDetails {
  reason?: string;
  priority?: number;
  requestedUnits?: number;
  workRequiredTicks?: number;
}

export function reserveWorksite(
  world: WorldState,
  agentId: string,
  kind: WorkReservationKind,
  targetId: string,
  x: number,
  y: number,
  details?: WorkReservationDetails
): boolean {
  const agent = world.agents.find((candidate) => candidate.id === agentId && candidate.alive);
  if (!agent || isWorksiteReserved(world, kind, targetId, agentId)) return false;
  const existing = (world.workReservations ?? []).find((reservation) => reservation.agentId === agentId &&
    reservation.kind === kind && reservation.targetId === targetId);
  if (existing) {
    if (details?.reason !== undefined) existing.reason = details.reason;
    if (details?.priority !== undefined) existing.priority = details.priority;
    if (details?.requestedUnits !== undefined) existing.requestedUnits = details.requestedUnits;
    if (details?.workRequiredTicks !== undefined) {
      existing.workRequiredTicks = Math.max(3, Math.floor(details.workRequiredTicks));
      existing.workProgressTicks = Math.min(existing.workProgressTicks ?? 0, existing.workRequiredTicks);
    }
    return true;
  }
  // releaseAgentWorksites replaces the array, so obtain the active reference only after release.
  releaseAgentWorksites(world, agentId);
  const reservations = world.workReservations ?? (world.workReservations = []);
  reservations.push({
    id: kind + ":" + targetId, agentId, kind, targetId, x, y,
    ...(details?.reason === undefined ? {} : { reason: details.reason }),
    ...(details?.priority === undefined ? {} : { priority: details.priority }),
    ...(details?.requestedUnits === undefined ? {} : { requestedUnits: details.requestedUnits }),
    workProgressTicks: 0,
    workRequiredTicks: Math.max(3, Math.floor(details?.workRequiredTicks ?? 3))
  });
  return true;
}

export interface WorkReservationProgress {
  progressTicks: number;
  requiredTicks: number;
  completed: boolean;
}

/** Advance a claimed action by one work minute and charge the worker's stamina. */
export function advanceWorkReservation(
  world: WorldState,
  agentId: string,
  kind: WorkReservationKind,
  targetId: string,
  energyCost: number
): WorkReservationProgress | null {
  const reservation = (world.workReservations ?? []).find(candidate =>
    candidate.agentId === agentId && candidate.kind === kind && candidate.targetId === targetId
  );
  const agent = world.agents.find(candidate => candidate.id === agentId && candidate.alive);
  if (!reservation || !agent) return null;
  const requiredTicks = Math.max(3, Math.floor(reservation.workRequiredTicks ?? 3));
  const progressTicks = Math.min(requiredTicks, Math.max(0, reservation.workProgressTicks ?? 0) + 1);
  reservation.workRequiredTicks = requiredTicks;
  reservation.workProgressTicks = progressTicks;
  agent.needs.energy = Math.max(0, agent.needs.energy - Math.max(0, energyCost));
  return { progressTicks, requiredTicks, completed: progressTicks >= requiredTicks };
}

export function getWorkReservation(
  world: WorldState,
  kind: WorkReservationKind,
  targetId: string
): { agentId: string; x: number; y: number; workProgressTicks?: number; workRequiredTicks?: number } | undefined {
  const match = getReservationLookup(world).byTarget.get(reservationKey(kind, targetId))?.[0];
  return match ? {
    agentId: match.agentId,
    x: match.x,
    y: match.y,
    workProgressTicks: match.workProgressTicks,
    workRequiredTicks: match.workRequiredTicks
  } : undefined;
}

export function getAgentWorkReservation(
  world: WorldState,
  agentId: string
): WorkReservation | undefined {
  const match = (world.workReservations ?? []).find((reservation) => reservation.agentId === agentId);
  return match ? { ...match } : undefined;
}

export function releaseAgentWorksites(world: WorldState, agentId: string): void {
  if (!world.workReservations) return;
  world.workReservations = world.workReservations.filter((reservation) => reservation.agentId !== agentId);
}

export function releaseWorksite(
  world: WorldState,
  agentId: string,
  kind: WorkReservationKind,
  targetId: string
): void {
  if (!world.workReservations) return;
  world.workReservations = world.workReservations.filter((reservation) =>
    !(reservation.agentId === agentId && reservation.kind === kind && reservation.targetId === targetId)
  );
}

/** Remove claims held by dead, reassigned, or no-longer-working inhabitants. */
export function pruneWorksiteReservations(world: WorldState): void {
  if (!world.workReservations?.length) return;
  const livingAgents = new Map(world.agents.filter((agent) => agent.alive).map((agent) => [agent.id, agent]));
  world.workReservations = world.workReservations.filter((reservation) => {
    const agent = livingAgents.get(reservation.agentId);
    if (!agent) return false;
    if (reservation.kind === "resource") {
      return RESOURCE_GOALS.has(agent.currentGoal) &&
        world.resources.some((resource) => resource.id === reservation.targetId && resource.quantity > 0);
    }
    if (reservation.kind === "farm_plot") {
      return FARM_GOALS.has(agent.currentGoal) &&
        (world.farmPlots ?? []).some((plot) => plot.id === reservation.targetId);
    }
    const tile = world.tiles[reservation.y]?.[reservation.x];
    const siteStillOpen = Boolean(tile?.walkable && tile.terrain === "grassland" && tile.moisture >= 0.25) &&
      !(world.farmPlots ?? []).some((plot) => plot.x === reservation.x && plot.y === reservation.y) &&
      !world.resources.some((resource) => resource.quantity > 0 && resource.x === reservation.x && resource.y === reservation.y) &&
      !world.buildings.some((building) => building.x === reservation.x && building.y === reservation.y);
    return agent.currentGoal === "prepare_field" && siteStillOpen;
  });
}
