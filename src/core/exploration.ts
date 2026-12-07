import { computeVisibleTiles } from "./vision";
import { findNearestPathToAnyTile, isOccupiedByOtherAgent } from "./pathfinding";
import { getMovementStepCost } from "./movement";
import type { Agent, GridPoint, WorldState } from "./types";

export interface ExplorationRoute {
  point: GridPoint;
  path: GridPoint[];
}

interface KnownTileCache {
  source: number[];
  size: number;
  values: Set<number>;
}

const agentKnowledge = new WeakMap<Agent, KnownTileCache>();
const settlementKnowledge = new WeakMap<WorldState, KnownTileCache>();

function getKnownTiles<T extends Agent | WorldState>(
  owner: T,
  source: number[],
  cache: WeakMap<T, KnownTileCache>
): KnownTileCache {
  const existing = cache.get(owner);
  if (existing && existing.source === source && existing.size === source.length) return existing;
  const refreshed = { source, size: source.length, values: new Set(source) };
  cache.set(owner, refreshed);
  return refreshed;
}

export function hasExploredTile(agent: Agent, tileIndex: number, world?: WorldState): boolean {
  const personal = getKnownTiles(agent, agent.exploredTiles ?? (agent.exploredTiles = []), agentKnowledge);
  if (personal.values.has(tileIndex)) return true;
  if (!world) return false;
  const shared = getKnownTiles(world, world.exploredTiles ?? (world.exploredTiles = []), settlementKnowledge);
  return shared.values.has(tileIndex);
}

/** Add only tiles the inhabitant could actually see from its current location. */
export function recordAgentExploration(world: WorldState, agent: Agent): boolean {
  const originIndex = agent.y * world.width + agent.x;
  if (agent.explorationRecordIndex === originIndex) return false;

  const radius = Math.max(0, Math.floor(agent.sightRadius ?? 7));
  const visible = computeVisibleTiles(world, { x: agent.x, y: agent.y }, radius);
  const personalList = agent.exploredTiles ?? (agent.exploredTiles = []);
  const personal = getKnownTiles(agent, personalList, agentKnowledge);
  const sharedList = world.exploredTiles ?? (world.exploredTiles = []);
  const shared = getKnownTiles(world, sharedList, settlementKnowledge);
  let discovered = false;
  for (const point of visible) {
    const index = point.y * world.width + point.x;
    // A tile already on the settlement map is not a new personal discovery.
    // This keeps expedition budgets focused on genuinely unknown territory.
    if (!personal.values.has(index) && !shared.values.has(index)) {
      personal.values.add(index);
      personalList.push(index);
      personal.size = personalList.length;
      discovered = true;
    }
  }
  agent.explorationRecordIndex = originIndex;
  if (discovered) agent.explorationComplete = false;
  return discovered;
}

/** Publish private field notes to the settlement map when the inhabitant returns home. */
export function publishAgentExploration(world: WorldState, agent: Agent): number {
  const personalList = agent.exploredTiles ?? (agent.exploredTiles = []);
  const settlementList = world.exploredTiles ?? (world.exploredTiles = []);
  const shared = getKnownTiles(world, settlementList, settlementKnowledge);
  const start = Math.min(personalList.length, Math.max(0, agent.explorationPublishedCount ?? 0));
  let published = 0;
  for (let index = start; index < personalList.length; index += 1) {
    const tileIndex = personalList[index];
    if (tileIndex === undefined || shared.values.has(tileIndex)) continue;
    shared.values.add(tileIndex);
    settlementList.push(tileIndex);
    shared.size = settlementList.length;
    published += 1;
  }
  agent.explorationPublishedCount = personalList.length;
  return published;
}

/** Find the closest walkable tile outside this agent's remembered line of sight. */
export function findNearestUnexploredRoute(
  world: WorldState,
  agent: Agent,
  reservedTileIndices: ReadonlySet<number> = new Set<number>()
): ExplorationRoute | null {
  if (agent.explorationComplete) return null;
  const total = world.width * world.height;
  const personal = getKnownTiles(agent, agent.exploredTiles ?? (agent.exploredTiles = []), agentKnowledge);
  const shared = getKnownTiles(world, world.exploredTiles ?? (world.exploredTiles = []), settlementKnowledge);
  const isKnown = (index: number): boolean => personal.values.has(index) || shared.values.has(index);
  const available = new Set<number>(), claimed = new Set<number>();
  for (let index = 0; index < total; index += 1) {
    const point = { x: index % world.width, y: Math.floor(index / world.width) };
    if (isKnown(index) || !world.tiles[point.y]?.[point.x]?.walkable ||
        isOccupiedByOtherAgent(world, agent.id, point)) continue;
    if (reservedTileIndices.has(index)) claimed.add(index);
    else available.add(index);
  }
  const canTraverse = (point: GridPoint) => {
    const index = point.y * world.width + point.x;
    return !isOccupiedByOtherAgent(world, agent.id, point) && isKnown(index);
  };
  const stepCost = (from: GridPoint, to: GridPoint) => getMovementStepCost(world, agent, from, to);
  const route = findNearestPathToAnyTile(world, agent, available, canTraverse, undefined, stepCost);
  if (route) return route;
  const claimedRoute = findNearestPathToAnyTile(world, agent, claimed, canTraverse, undefined, stepCost);
  agent.explorationComplete = claimedRoute === null;
  agent.explorationTarget = null;
  return null;
}
export type TileKnowledgeState = "unknown" | "personal" | "shared";

/** The settlement's public map, with private discoveries shown separately. */
export function getTileKnowledgeState(world: WorldState, tileIndex: number): TileKnowledgeState {
  if (getKnownTiles(world, world.exploredTiles ?? (world.exploredTiles = []), settlementKnowledge).values.has(tileIndex)) {
    return "shared";
  }
  for (const agent of world.agents) {
    if (!agent.alive) continue;
    if (getKnownTiles(agent, agent.exploredTiles ?? (agent.exploredTiles = []), agentKnowledge).values.has(tileIndex)) {
      return "personal";
    }
  }
  return "unknown";
}
