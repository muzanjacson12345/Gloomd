import { advanceAge, advancePregnancies, careForDependants, getLifeStage, getLifeStageFoodMultiplier, resolveNaturalDeaths, reviewConceptions } from "./lifecycle";
import { updateRelationships } from "./relationships";
import { assignHouseholdHome, processAdultHouseholdTransitions, reconcileHouseholdHomes } from "./households";
import { createRandom } from "./random";
import { getSeasonForTick, TICKS_PER_SEASON } from "./calendar";
import { advanceFarmPlots, canPrepareFarmPlot, clearWitheredFarmPlot, FARM_LEGUME_SELECTION_THRESHOLD, FARM_SOIL_FERTILITY_PLANTING_THRESHOLD, FARM_TEND_INTERVAL_TICKS, getFarmPlots, getFarmSeedBank, harvestFarmPlot, MAX_FARM_PLOTS, plantFarmPlot, prepareFarmPlot, tendFarmPlot } from "./farming";
import { isResourceHarvestable, takeResource } from "./resources";
import { advanceRootPatchRecovery, uprootRootPatch } from "./root-foraging";
import { FOOD_HUNGER_GAIN_PER_MINUTE, FOOD_HUNGER_RESTORE } from "./food-economy";
import { buildSettlementWorkPlan, FOOD_BUFFER_PER_INHABITANT, SHELTER_MATERIALS } from "./work-planning";
import { getAgentWorkLearning } from "./agent-brain";
import { assignWorkOrders } from "./work-orders";
import type { WorkOrderCandidate, WorkOrderKind } from "./work-orders";
import { depositToStockpile, withdrawMaterialBundle } from "./stockpile";
import {
  addFood,
  consumeOldestMeal,
  oldestFoodKind,
  removeFoodBatches,
  spoilExpiredFood,
  transferFood
} from "./food";
import {
  canStepBetweenWalkableTiles,
  findNearestPathToAnyTile,
  findPath,
  isWalkableTile
} from "./pathfinding";
import { findNearestUnexploredRoute, hasExploredTile, publishAgentExploration, recordAgentExploration } from "./exploration";
import { computeVisibleTiles } from "./vision";
import { exchangeNearbyMapKnowledge } from "./social";
import { addAgentMemory, rememberAgentEvent } from "./memory";
import { advanceAgentOneStep, getMovementStepCost, repairBlockedMovementPath } from "./movement";
import { advanceWorkReservation, isWorksiteReserved, pruneWorksiteReservations, releaseAgentWorksites, releaseWorksite, reserveWorksite } from "./reservations";
import type {
  Agent,
  AgentRole,
  AgentSkills,
  Building,
  FarmPlot,
  GridPoint,
  ResourceKind,
  ResourceNode,
  WorldEvent,
  WorldState
} from "./types";

const NEED_THRESHOLD = 65;
const HUNGER_PER_MINUTE = FOOD_HUNGER_GAIN_PER_MINUTE;
const THIRST_PER_MINUTE = 0.12;
const CRITICAL_HUNGER_THRESHOLD = 90;
const CRITICAL_THIRST_THRESHOLD = 90;
const STARVATION_GRACE_TICKS = 30;
const DEHYDRATION_GRACE_TICKS = 20;
const STARVATION_DAMAGE_PER_TICK = 1;
const DEHYDRATION_DAMAGE_PER_TICK = 1.5;
const FOOD_RESTORE = FOOD_HUNGER_RESTORE;
const WATER_RESTORE = 45;
const OUTDOOR_REST_RECOVERY = 2;
const SHELTER_REST_RECOVERY = 4;
const REST_RECOVERY_TARGET = 65;
const SHELTER_WORK_TICKS = 12;
const HAULER_LOAD_CAPACITY = 3;
const JOB_REVIEW_INTERVAL_TICKS = 30;
const MINIMUM_JOB_TENURE_TICKS = 90;
const MAX_STORED_EVENTS = 120;
const MAX_FARMING_DISTANCE_FROM_STOCKPILE = 18;
const SHELTER_SITE_SEARCH_RADIUS = 14;
const SCOUT_MAX_NEW_TILES_PER_TRIP = 640;
const SOCIAL_KNOWLEDGE_INTERVAL_TICKS = 30;
const SCOUT_ELIGIBLE_GOALS = new Set([
  "wait", "explore", "wait_for_materials", "wait_for_crops", "find_build_site"
]);

export interface Target {
  point: GridPoint;
  path: GridPoint[];
  resource?: ResourceNode;
}

function distance(a: GridPoint, b: GridPoint): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function emit(
  world: WorldState,
  emitted: WorldEvent[],
  agent: Agent | null,
  kind: string,
  message: string
): WorldEvent {
  const event: WorldEvent = {
    id: `event-${world.tick}-${agent?.id ?? "world"}-${kind}-${emitted.length}`,
    tick: world.tick,
    agentId: agent?.id ?? null,
    kind,
    message
  };

  world.events.push(event);
  emitted.push(event);
  if (agent) rememberAgentEvent(agent, event.id, event.tick, event.kind, event.message);
  if (world.events.length > MAX_STORED_EVENTS) {
    world.events.splice(0, world.events.length - MAX_STORED_EVENTS);
  }
  return event;
}

function recoverHealth(agent: Agent, sheltered: boolean): void {
  if (
    agent.alive &&
    agent.needs.health > 0 &&
    agent.needs.hunger < 55 &&
    agent.needs.thirst < 55 &&
    agent.needs.energy > 35
  ) {
    // Shelter provides a safer place to recover once food, water and rest are adequate.
    agent.needs.health = Math.min(100, agent.needs.health + (sheltered ? 0.4 : 0.25));
  }
}

function updateCriticalNeedTimers(agent: Agent): void {
  // A carried meal is a genuine reserve; it prevents starvation damage until
  // the agent can consume it. Thirst still requires reaching freshwater.
  agent.starvationTicks =
    agent.needs.hunger >= CRITICAL_HUNGER_THRESHOLD &&
      agent.inventory.food <= 0 && agent.inventory.fish <= 0
      ? (agent.starvationTicks ?? 0) + 1
      : 0;
  agent.dehydrationTicks =
    agent.needs.thirst >= CRITICAL_THIRST_THRESHOLD
      ? (agent.dehydrationTicks ?? 0) + 1
      : 0;
}

function dropInventoryAtDeath(world: WorldState, agent: Agent): void {
  const materialDrops: readonly { kind: "wood" | "stone"; quantity: number }[] = [
    { kind: "wood", quantity: agent.inventory.wood },
    { kind: "stone", quantity: agent.inventory.stone }
  ];

  for (const drop of materialDrops) {
    if (drop.quantity <= 0) continue;
    world.resources.push({
      id: `dropped-${agent.id}-${drop.kind}-${world.tick}`,
      kind: drop.kind,
      x: agent.x,
      y: agent.y,
      quantity: drop.quantity,
      maxQuantity: drop.quantity,
      regrowEveryTicks: null
    });
  }

  for (const [storedKind, resourceKind] of [
    ["food", "wild_food"],
    ["fish", "fish"]
  ] as const) {
    const batches = removeFoodBatches(agent, storedKind, world.tick);
    batches.forEach((batch, index) => {
      world.resources.push({
        id: `dropped-${agent.id}-${resourceKind}-${world.tick}-${index}`,
        kind: resourceKind,
        x: agent.x,
        y: agent.y,
        quantity: batch.quantity,
        maxQuantity: batch.quantity,
        regrowEveryTicks: null,
        expiresAtTick: batch.expiresAtTick
      });
    });
  }

  agent.inventory.wood = 0;
  agent.inventory.stone = 0;
}

function applySurvivalDamage(
  world: WorldState,
  agent: Agent,
  emitted: WorldEvent[]
): boolean {
  let cause: "starvation" | "dehydration" | null = null;

  if (
    agent.needs.hunger < CRITICAL_HUNGER_THRESHOLD ||
    agent.inventory.food > 0 ||
    agent.inventory.fish > 0
  ) {
    agent.starvationTicks = 0;
  }
  if (agent.needs.thirst < CRITICAL_THIRST_THRESHOLD) {
    agent.dehydrationTicks = 0;
  }

  if ((agent.starvationTicks ?? 0) > STARVATION_GRACE_TICKS) {
    agent.needs.health = Math.max(0, agent.needs.health - STARVATION_DAMAGE_PER_TICK);
    cause = "starvation";
  }

  if ((agent.dehydrationTicks ?? 0) > DEHYDRATION_GRACE_TICKS) {
    agent.needs.health = Math.max(0, agent.needs.health - DEHYDRATION_DAMAGE_PER_TICK);
    cause = "dehydration";
  }

  if (agent.needs.health > 0 || cause === null) return false;

  agent.alive = false;
  releaseAgentWorksites(world, agent.id);
  agent.needs.health = 0;
  agent.destination = null;
  agent.plannedPath = [];
  dropInventoryAtDeath(world, agent);
  emit(
    world,
    emitted,
    agent,
    `death_${cause}`,
    `${agent.name} died from ${cause} after prolonged deprivation.`
  );
  return true;
}

const visibleIndexSets = new WeakMap<GridPoint[], Set<number>>();
function getLocallyVisibleTileIndices(world: WorldState, agent: Agent): Set<number> {
  const sightRadius = agent.sightRadius === undefined || !Number.isFinite(agent.sightRadius)
    ? 7
    : Math.max(0, Math.floor(agent.sightRadius));
  const visible = computeVisibleTiles(world, agent, sightRadius);
  let indices = visibleIndexSets.get(visible);
  if (!indices) {
    indices = new Set(visible.map((point) => point.y * world.width + point.x));
    visibleIndexSets.set(visible, indices);
  }
  return indices;
}

interface ResourceKindIndex {
  source: ResourceNode[];
  length: number;
  byKind: Record<ResourceKind, ResourceNode[]>;
}
const resourceKindIndexes = new WeakMap<WorldState, ResourceKindIndex>();
function getResourcesOfKind(world: WorldState, kind: ResourceKind): readonly ResourceNode[] {
  const existing = resourceKindIndexes.get(world);
  if (existing && existing.source === world.resources && existing.length === world.resources.length) {
    return existing.byKind[kind];
  }
  const byKind: Record<ResourceKind, ResourceNode[]> = {
    wild_food: [], fish: [], wood: [], stone: [], roots: []
  };
  for (const resource of world.resources) byKind[resource.kind].push(resource);
  resourceKindIndexes.set(world, { source: world.resources, length: world.resources.length, byKind });
  return byKind[kind];
}

function nearestResource(
  world: WorldState,
  agent: Agent,
  kind: ResourceKind,
  includeKnownRemote = false,
  excludedResourceIds: ReadonlySet<string> = new Set()
): Target | null {
  const visibleTiles = getLocallyVisibleTileIndices(world, agent);
  const candidates = new Map<number, ResourceNode>();

  for (const resource of getResourcesOfKind(world, kind)) {
    if (!isResourceHarvestable(resource) || excludedResourceIds.has(resource.id) ||
        isWorksiteReserved(world, "resource", resource.id, agent.id)) continue;

    const point = { x: resource.x, y: resource.y };
    const resourceDistance = distance(agent, point);
    const resourceIndex = resource.y * world.width + resource.x;
    if (resourceDistance > agent.perceptionRadius &&
        (!includeKnownRemote || !hasExploredTile(agent, resourceIndex, world))) continue;

    // Multiple drops can share a tile. Keep the same stable ID tie-break used
    // by the previous exhaustive per-resource search.
    const previous = candidates.get(resourceIndex);
    if (!previous || resource.id.localeCompare(previous.id) < 0) {
      candidates.set(resourceIndex, resource);
    }
  }

  if (candidates.size === 0) return null;

  const route = findNearestPathToAnyTile(
    world,
    agent,
    new Set(candidates.keys()),
    (routePoint) => {
      const routeIndex = routePoint.y * world.width + routePoint.x;
      return visibleTiles.has(routeIndex) || hasExploredTile(agent, routeIndex, world);
    },
    (leftIndex, rightIndex) =>
      candidates.get(leftIndex)!.id.localeCompare(candidates.get(rightIndex)!.id),
    (from, to) => getMovementStepCost(world, agent, from, to)
  );
  if (!route) return null;

  const resourceIndex = route.point.y * world.width + route.point.x;
  const resource = candidates.get(resourceIndex);
  return resource ? { ...route, resource } : null;
}

function nearestFood(
  world: WorldState,
  agent: Agent,
  includeKnownRemote = false,
  excludedResourceIds?: ReadonlySet<string>
): Target | null {
  const ordinaryFood = nearestResource(world, agent, "wild_food", includeKnownRemote, excludedResourceIds);
  // Uprooting roots is a destructive fallback: prefer an available wild-food patch first.
  return ordinaryFood ?? nearestResource(world, agent, "roots", includeKnownRemote, excludedResourceIds);
}

function nearestFish(
  world: WorldState,
  agent: Agent,
  includeKnownRemote = false,
  excludedResourceIds?: ReadonlySet<string>
): Target | null {
  return nearestResource(world, agent, "fish", includeKnownRemote, excludedResourceIds);
}

/**
 * Finds the shortest walkable route to a tile beside freshwater.
 * The search is local to the agent's perception radius and visits each
 * reachable tile at most once. Buildings block movement just like terrain.
 */
export function findNearestFreshwaterBank(
  world: WorldState,
  start: GridPoint,
  perceptionRadius: number,
  agent?: Agent
): GridPoint[] | null {
  if (!Number.isFinite(perceptionRadius) || perceptionRadius < 0 || !isWalkableTile(world, start)) return null;
  const visibleTiles = agent ? getLocallyVisibleTileIndices(world, agent) : null;
  const waterDirections: readonly GridPoint[] = [
    { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }
  ];
  const candidateWaterTiles = new Set<number>();

  // Search the local perception square, not the entire world array. Known map
  // notes are added separately so mapped remote water remains reachable.
  const localRadius = Math.ceil(perceptionRadius);
  for (let y = Math.max(0, start.y - localRadius); y <= Math.min(world.height - 1, start.y + localRadius); y += 1) {
    for (let x = Math.max(0, start.x - localRadius); x <= Math.min(world.width - 1, start.x + localRadius); x += 1) {
      const distanceToWater = Math.abs(x - start.x) + Math.abs(y - start.y);
      if (distanceToWater <= perceptionRadius) candidateWaterTiles.add(y * world.width + x);
    }
  }
  if (agent) {
    for (const tileIndex of visibleTiles ?? []) candidateWaterTiles.add(tileIndex);
    for (const tileIndex of agent.exploredTiles ?? []) candidateWaterTiles.add(tileIndex);
    for (const tileIndex of world.exploredTiles ?? []) candidateWaterTiles.add(tileIndex);
  }

  const targets = new Set<number>();
  for (const waterIndex of candidateWaterTiles) {
    if (waterIndex < 0 || waterIndex >= world.width * world.height) continue;
    const waterX = waterIndex % world.width;
    const waterY = Math.floor(waterIndex / world.width);
    if (world.tiles[waterY]?.[waterX]?.waterKind !== "freshwater") continue;

    for (const direction of waterDirections) {
      const point = { x: waterX - direction.x, y: waterY - direction.y };
      if (!isWalkableTile(world, point)) continue;
      targets.add(point.y * world.width + point.x);
    }
  }
  if (targets.size === 0) return null;
  const canTraverse = agent
    ? (point: GridPoint) => {
        const index = point.y * world.width + point.x;
        return Boolean(visibleTiles?.has(index)) || hasExploredTile(agent, index, world);
      }
    : (point: GridPoint) => distance(point, start) <= perceptionRadius;
  const route = findNearestPathToAnyTile(world, start, targets, canTraverse, undefined,
    (from, to) => getMovementStepCost(world, agent, from, to));
  return route?.path ?? null;
}
function getCurrentFreshwaterTarget(world: WorldState, agent: Agent): Target | null {
  if (agent.currentGoal !== "seek_water" || !agent.destination) return null;

  const point = { ...agent.destination };
  const path = agent.plannedPath ?? [];
  const hasFreshwaterAccess = [
    { x: point.x, y: point.y - 1 },
    { x: point.x + 1, y: point.y },
    { x: point.x, y: point.y + 1 },
    { x: point.x - 1, y: point.y }
  ].some((waterPoint) =>
    world.tiles[waterPoint.y]?.[waterPoint.x]?.waterKind === "freshwater"
  );
  const atTarget = agent.x === point.x && agent.y === point.y;
  const nextStepIsValid = path.length > 0
    ? isWalkableTile(world, path[0]!)
    : atTarget;

  if (!isWalkableTile(world, point) || !hasFreshwaterAccess || !nextStepIsValid) {
    agent.destination = null;
    agent.plannedPath = [];
    return null;
  }

  return {
    point,
    path: path.map((pathPoint) => ({ ...pathPoint }))
  };
}

function nearestFreshwaterBank(world: WorldState, agent: Agent): Target | null {
  const path = findNearestFreshwaterBank(world, agent, agent.perceptionRadius, agent);
  if (path === null) return null;

  return {
    point: path.at(-1) ?? { x: agent.x, y: agent.y },
    path
  };
}

function isSheltered(world: WorldState, agent: Agent): boolean {
  if (!agent.homeId) return false;
  const home = world.buildings.find(building =>
    building.id === agent.homeId && building.status === "complete"
  );
  return Boolean(home && distance(agent, home) <= 1);
}

function getReusableAdjacentPath(
  world: WorldState,
  agent: Agent,
  isValidDestination: (point: GridPoint) => boolean
): Target | null {
  const point = agent.destination;
  if (!point || !isWalkableTile(world, point) || !isValidDestination(point)) return null;
  const path = agent.plannedPath ?? [];
  if (path.length === 0) {
    if (agent.x !== point.x || agent.y !== point.y) return null;
  } else if (!isWalkableTile(world, path[0]!)) {
    return null;
  }
  return { point: { x: point.x, y: point.y }, path };
}

export function nearestShelterRestTarget(world: WorldState, agent: Agent): Target | null {
  if (!agent.homeId) return null;
  const home = world.buildings.find(building =>
    building.id === agent.homeId && building.status === "complete"
  );
  if (!home) return null;

  if (agent.currentGoal === "sleep" || agent.currentGoal === "rest") {
    const stored = getReusableAdjacentPath(world, agent, point =>
      Math.abs(point.x - home.x) + Math.abs(point.y - home.y) === 1
    );
    if (stored) return stored;
  }

  const approaches = [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 }
  ];
  let best: Target | null = null;
  for (const offset of approaches) {
    const point = { x: home.x + offset.x, y: home.y + offset.y };
    if (!isWalkableTile(world, point)) continue;
    const path = findPath(world, agent, point, undefined,
      (from, to) => getMovementStepCost(world, agent, from, to));
    if (path === null || path.length === 0) continue;
    if (!best || path.length < best.path.length) best = { point, path };
  }
  return best;
}

function moveToward(world: WorldState, agent: Agent, target: Target): boolean {
  const path = repairBlockedMovementPath(world, agent, target.point, target.path);
  if (path === null) {
    agent.destination = null;
    agent.plannedPath = [];
    agent.movementProgress = 0;
    return false;
  }
  agent.destination = { ...target.point };
  agent.plannedPath = path.map((point) => ({ ...point }));
  const next = path[0];
  if (!next) return true;

  // Villagers can pass through one another. Only terrain and structures block a step.
  if (!canStepBetweenWalkableTiles(world, agent, next)) return false;
  if (!advanceAgentOneStep(world, agent, next)) return false;
  agent.plannedPath = path.slice(1).map((point) => ({ ...point }));
  return false;
}

function moveAlongExplorationRoute(world: WorldState, agent: Agent): boolean {
  let path = agent.plannedPath ?? [];
  let next = path[0];
  const target = agent.explorationTarget;
  const canTraverse = (point: GridPoint) => {
    const frontier = Boolean(target && point.x === target.x && point.y === target.y);
    const index = point.y * world.width + point.x;
    return frontier || hasExploredTile(agent, index, world);
  };
  const stepIsValid = (point: GridPoint) =>
    canTraverse(point) && canStepBetweenWalkableTiles(world, agent, point, canTraverse);
  if (next && !stepIsValid(next)) {
    const repaired = target ? findPath(world, agent, target, canTraverse,
      (from, to) => getMovementStepCost(world, agent, from, to)) : null;
    if (repaired === null || repaired.length === 0) return false;
    path = repaired;
    agent.plannedPath = repaired.map((point) => ({ ...point }));
    next = path[0];
  }
  if (!next || !stepIsValid(next)) return false;
  if (!advanceAgentOneStep(world, agent, next)) return true;
  agent.plannedPath = path.slice(1).map((point) => ({ ...point }));
  if (target && agent.x === target.x && agent.y === target.y) {
    agent.explorationTarget = null;
    agent.destination = null;
    agent.plannedPath = [];
  }
  return true;
}

/** A small number of inhabitants scout in bounded trips and publish discoveries on return. */
function runSettlementScout(
  world: WorldState,
  agent: Agent,
  emitted: WorldEvent[],
  urgent = false,
  allowSurplus = false
): boolean {
  const alreadyOnTrip = agent.explorationPhase === "outbound" || agent.explorationPhase === "returning";
  const livingPopulation = world.agents.filter((candidate) => candidate.alive).length;
  // Keep exploration visible without sending the whole settlement wandering.
  // Returning scouts are heading home, so they do not occupy an outbound slot.
  const routineScoutLimit = Math.min(8, Math.max(1, Math.ceil(livingPopulation / 5)));
  // A spare adult may use an additional scout slot only after flexible work has
  // exhausted food, material and existing-farm tasks. Keep the combined cap
  // bounded at 30% of the living population and at twelve scouts.
  const scoutLimit = allowSurplus
    ? Math.min(livingPopulation, 12, Math.max(routineScoutLimit, Math.ceil(livingPopulation * 0.3)))
    : routineScoutLimit;
  const activeScouts = world.agents.filter((candidate) =>
    candidate.alive && candidate.explorationPhase === "outbound"
  ).length;
  const eligibleScouts = world.agents
    .filter((candidate) =>
      candidate.alive &&
      candidate.explorationPhase !== "outbound" &&
      candidate.explorationPhase !== "returning" &&
      !candidate.explorationComplete &&
      SCOUT_ELIGIBLE_GOALS.has(candidate.currentGoal)
    )
    .sort((left, right) =>
      (left.explorationPublishedCount ?? 0) - (right.explorationPublishedCount ?? 0) ||
      right.traits.curiosity - left.traits.curiosity ||
      right.traits.diligence - left.traits.diligence ||
      left.id.localeCompare(right.id)
    );
  const scoutRank = eligibleScouts.findIndex((candidate) => candidate.id === agent.id);
  const openScoutSlots = scoutLimit - activeScouts;

  // Rotate opportunities toward villagers who have contributed less to the map.
  // This prevents the first few people in the agent list from scouting forever.
  if (!urgent && !alreadyOnTrip &&
      (openScoutSlots <= 0 || scoutRank < 0 || scoutRank >= openScoutSlots)) {
    agent.currentGoal = "wait";
    agent.destination = null;
    agent.plannedPath = [];
    return false;
  }
  if (agent.explorationComplete && !alreadyOnTrip && agent.explorationPhase !== "returning") {
    agent.currentGoal = "wait";
    agent.destination = null;
    agent.plannedPath = [];
    return false;
  }
  if (agent.explorationComplete && agent.explorationPhase === "outbound") {
    agent.explorationPhase = "returning";
    agent.explorationTarget = null;
    agent.destination = null;
    agent.plannedPath = [];
  }

  const newTilesSinceReturn = Math.max(
    0,
    (agent.exploredTiles?.length ?? 0) - (agent.explorationPublishedCount ?? 0)
  );
  if (agent.explorationPhase === "outbound" &&
      newTilesSinceReturn >= SCOUT_MAX_NEW_TILES_PER_TRIP) {
    agent.explorationPhase = "returning";
    agent.explorationTarget = null;
    agent.destination = null;
    agent.plannedPath = [];
  }

  if (agent.explorationPhase === "returning") {
    agent.explorationPhase = "returning";
    agent.currentGoal = "explore";
    agent.explorationTarget = null;
    const home = nearestStockpileAccess(world, agent);
    if (!home) {
      agent.currentGoal = "wait";
      agent.destination = null;
      agent.plannedPath = [];
      return true;
    }
    if (!moveToward(world, agent, home)) return true;
    const published = publishAgentExploration(world, agent);
    agent.explorationPhase = "idle";
    agent.explorationTarget = null;
    agent.destination = null;
    agent.plannedPath = [];
    releaseAgentWorksites(world, agent.id);
    if (published > 0) emit(world, emitted, agent, "map_shared",
      agent.name + " returned with " + published + " newly mapped tiles for the settlement.");
    return true;
  }

  agent.explorationPhase = "outbound";
  agent.currentGoal = "explore";
  if (agent.explorationTarget) {
    const index = agent.explorationTarget.y * world.width + agent.explorationTarget.x;
    if (!hasExploredTile(agent, index, world) && agent.plannedPath?.length) {
      if (moveAlongExplorationRoute(world, agent)) return true;
    }
    agent.explorationTarget = null;
    agent.destination = null;
    agent.plannedPath = [];
  }

  const reservedFrontiers = new Set<number>();
  for (const other of world.agents) {
    if (!other.alive || other.id === agent.id ||
        other.explorationPhase !== "outbound" || !other.explorationTarget) continue;
    reservedFrontiers.add(other.explorationTarget.y * world.width + other.explorationTarget.x);
  }
  const route = findNearestUnexploredRoute(world, agent, reservedFrontiers);
  if (!route) {
    if (agent.explorationComplete) {
      agent.explorationPhase = "returning";
      agent.currentGoal = "explore";
    } else {
      // Every reachable frontier is currently claimed by another scout.
      // Retry later rather than declaring the settlement fully mapped.
      agent.currentGoal = "wait";
    }
    agent.destination = null;
    agent.plannedPath = [];
    return true;
  }

  agent.explorationTarget = { ...route.point };
  agent.destination = { ...route.point };
  agent.plannedPath = route.path.map((point) => ({ ...point }));
  moveAlongExplorationRoute(world, agent);
  return true;
}

function runFlexibleWork(world: WorldState, agent: Agent, emitted: WorldEvent[]): void {
  // A concrete material order outranks opportunistic fallback gathering. Survival
  // and delivery have already been handled by stepAgent before reaching here.
  const reservedMaterial = getReservedMaterialTarget(world, agent);
  if (reservedMaterial) {
    gatherHaulerMaterial(world, agent, reservedMaterial.kind, emitted);
    return;
  }

  const foodNeeded = committedFoodUnits(world) < sharedFoodReserveTarget(world);
  if (foodNeeded && gatherMealUnit(world, agent, emitted)) return;

  const material = materialNeededBySettlement(world);
  if (material && gatherHaulerMaterial(world, agent, material, emitted)) return;

  // Any worker may help with an existing field that needs attention. Only
  // assigned farmers may create new plots, preventing uncontrolled expansion.
  if (workOnFarm(world, agent, emitted, false)) return;

  // If no existing production or settlement task is actionable, take a bounded
  // frontier trip instead of remaining parked under an inactive job label.
  agent.currentGoal = "wait";
  runSettlementScout(world, agent, emitted, false, true);
}

function committedMaterialCount(world: WorldState, kind: "wood" | "stone"): number {
  return world.stockpile.inventory[kind] + world.agents.reduce(
    (total, agent) => total + (agent.alive ? agent.inventory[kind] : 0),
    0
  );
}

const shelterMaterialTargetCache = new WeakMap<
  WorldState,
  { tick: number; target: { wood: number; stone: number } }
>();

function invalidateShelterMaterialTarget(world: WorldState): void {
  shelterMaterialTargetCache.delete(world);
}

function shelterMaterialReserveTarget(world: WorldState): { wood: number; stone: number } {
  const cached = shelterMaterialTargetCache.get(world);
  if (cached?.tick === world.tick) return cached.target;

  // The work planner is the single source of truth for housing demand.
  // Cache the full plan-derived target once per world tick because flexible
  // work can be considered for many inhabitants during the same simulation step.
  // Inventory is still checked live by materialNeededBySettlement().
  const plan = buildSettlementWorkPlan(world, {
    actionableFarmWorksites: 0,
    reachableFisherCount: 0
  });
  const target = {
    wood: plan.materials.wood.targetUnits,
    stone: plan.materials.stone.targetUnits
  };
  shelterMaterialTargetCache.set(world, { tick: world.tick, target });
  return target;
}

/** Returns a material need only while an actual housing/project deficit exists. */
function materialNeededBySettlement(world: WorldState): "wood" | "stone" | null {
  const target = shelterMaterialReserveTarget(world);
  if (target.wood === 0 || target.stone === 0) return null;

  const wood = committedMaterialCount(world, "wood");
  const stone = committedMaterialCount(world, "stone");
  if (wood >= target.wood && stone >= target.stone) return null;
  if (wood >= target.wood) return "stone";
  if (stone >= target.stone) return "wood";
  return wood * SHELTER_MATERIALS.stone <= stone * SHELTER_MATERIALS.wood
    ? "wood"
    : "stone";
}

function getReservedMaterialTarget(
  world: WorldState,
  agent: Agent
): { kind: "wood" | "stone"; target: Target & { resource: ResourceNode } } | null {
  if (agent.currentGoal !== "gather_wood" && agent.currentGoal !== "gather_stone") return null;

  const reservation = (world.workReservations ?? []).find((candidate) =>
    candidate.agentId === agent.id && candidate.kind === "resource"
  );
  if (!reservation) return null;

  const resource = world.resources.find((candidate) => candidate.id === reservation.targetId);
  const kind = resource?.kind === "wood" || resource?.kind === "stone" ? resource.kind : null;
  const path = agent.plannedPath ?? [];
  const atTarget = Boolean(resource && agent.x === resource.x && agent.y === resource.y);
  const destinationMatches = resource !== undefined &&
    agent.destination?.x === resource.x &&
    agent.destination?.y === resource.y &&
    reservation.x === resource.x &&
    reservation.y === resource.y;
  const nextStepIsValid = path.length > 0
    ? isWalkableTile(world, path[0]!)
    : atTarget;

  if (!resource || !kind || !isResourceHarvestable(resource) ||
      !destinationMatches || !nextStepIsValid) {
    releaseAgentWorksites(world, agent.id);
    agent.currentGoal = "wait_for_materials";
    agent.destination = null;
    agent.plannedPath = [];
    return null;
  }

  // A different hauler may have filled this material reserve while this one
  // was travelling. Do not gather beyond the settlement's actual requirement.
  const reserve = shelterMaterialReserveTarget(world)[kind];
  const committed = committedMaterialCount(world, kind);
  if (committed >= reserve || committed >= world.stockpile.capacityPerResource) {
    releaseAgentWorksites(world, agent.id);
    agent.currentGoal = "wait_for_materials";
    agent.destination = null;
    agent.plannedPath = [];
    return null;
  }

  return {
    kind,
    target: {
      point: { x: resource.x, y: resource.y },
      path: path.map((point) => ({ ...point })),
      resource
    }
  };
}

function findNeededMaterialTarget(
  world: WorldState,
  agent: Agent,
  preferredKind: "wood" | "stone"
): { kind: "wood" | "stone"; target: Target & { resource: ResourceNode } } | null {
  const reserved = getReservedMaterialTarget(world, agent);
  if (reserved) return reserved;

  const reserve = shelterMaterialReserveTarget(world);
  const kinds: readonly ("wood" | "stone")[] = [
    preferredKind,
    preferredKind === "wood" ? "stone" : "wood"
  ];

  for (const kind of kinds) {
    const committed = committedMaterialCount(world, kind);
    if (committed >= reserve[kind] ||
        committed >= world.stockpile.capacityPerResource) continue;
    const target = nearestResource(world, agent, kind, true);
    if (target?.resource) return { kind, target: { ...target, resource: target.resource } };
  }
  return null;
}

function gatherHaulerMaterial(
  world: WorldState,
  agent: Agent,
  preferredKind: "wood" | "stone",
  emitted: WorldEvent[]
): boolean {
  const assignment = findNeededMaterialTarget(world, agent, preferredKind);
  if (!assignment) {
    agent.currentGoal = "wait_for_materials";
    agent.destination = null;
    agent.plannedPath = [];
    releaseAgentWorksites(world, agent.id);
    return false;
  }

  const { kind, target } = assignment;
  agent.currentGoal = kind === "wood" ? "gather_wood" : "gather_stone";
  const skillLevel = agent.skills?.hauling ?? 0;
  const requiredTicks = getWorkDuration(kind === "wood" ? 7 : 8, skillLevel);
  if (!reserveWorksite(world, agent.id, "resource", target.resource.id, target.point.x, target.point.y, {
    workRequiredTicks: requiredTicks,
    reason: "Gathering " + kind + " for the settlement"
  })) return true;
  if (!moveToward(world, agent, target)) return true;
  const progress = advanceWorkReservation(world, agent.id, "resource", target.resource.id, 0.45);
  if (!progress?.completed) return true;

  const committed = committedMaterialCount(world, kind);
  const targetReserve = shelterMaterialReserveTarget(world)[kind];
  const remainingForReserve = Math.max(0, targetReserve - committed);
  const availableCapacity = Math.max(0, world.stockpile.capacityPerResource - committed);
  const loadAmount = Math.min(HAULER_LOAD_CAPACITY, remainingForReserve, availableCapacity);
  const gathered = takeResource(world, target.resource.id, loadAmount);
  releaseWorksite(world, agent.id, "resource", target.resource.id);
  if (gathered <= 0) {
    agent.currentGoal = "wait_for_materials";
    agent.destination = null;
    agent.plannedPath = [];
    return true;
  }

  agent.inventory[kind] += gathered;
  increaseSkill(agent, "hauling", 0.25);
  emit(
    world,
    emitted,
    agent,
    kind === "wood" ? "gather_wood" : "gather_stone",
    `${agent.name} gathered ${gathered} ${kind} for the settlement.`
  );
  if (target.resource.quantity === 0) {
    const resourceLabel = kind === "wood" ? "forest timber" : "stone";
    emit(
      world,
      emitted,
      null,
      "resource_depleted",
      `A nearby ${resourceLabel} patch has been exhausted.`
    );
  }
  return true;
}

export function nearestStockpileAccess(world: WorldState, agent: Agent): Target | null {
  const store = world.stockpile;
  if (
    agent.currentGoal === "deliver_food" ||
    agent.currentGoal === "deliver_resources" ||
    agent.currentGoal === "seek_shared_food" ||
    agent.explorationPhase === "returning"
  ) {
    const stored = getReusableAdjacentPath(world, agent, (point) =>
      Math.abs(point.x - store.x) + Math.abs(point.y - store.y) === 1
    );
    if (stored) return stored;
  }
  // Fixed order gives stable tie-breaking for adjacent delivery tiles.
  const accessTiles: readonly GridPoint[] = [
    { x: store.x + 1, y: store.y },
    { x: store.x, y: store.y + 1 },
    { x: store.x - 1, y: store.y },
    { x: store.x, y: store.y - 1 }
  ];
  let best: Target | null = null;

  for (const point of accessTiles) {
    if (!isWalkableTile(world, point)) continue;
    const path = findPath(
      world,
      agent,
      point,
      undefined,
      (from, to) => getMovementStepCost(world, agent, from, to)
    );
    if (path === null) continue;
    if (!best || path.length < best.path.length) {
      best = { point, path };
    }
  }

  return best;
}

function deliverCarriedMaterials(
  world: WorldState,
  agent: Agent,
  emitted: WorldEvent[]
): void {
  if (agent.inventory.wood <= 0 && agent.inventory.stone <= 0) return;
  agent.currentGoal = "deliver_resources";

  const target = nearestStockpileAccess(world, agent);
  if (!target) {
    agent.currentGoal = "deliver_resources";
    return;
  }

  agent.currentGoal = "deliver_resources";
  if (!moveToward(world, agent, target)) return;

  const wood = depositToStockpile(world, "wood", agent.inventory.wood);
  const stone = depositToStockpile(world, "stone", agent.inventory.stone);
  agent.inventory.wood -= wood;
  agent.inventory.stone -= stone;

  if (wood > 0 || stone > 0) {
    increaseSkill(agent, "hauling", 0.2);
    const details = [
      ...(wood > 0 ? [`${wood} wood`] : []),
      ...(stone > 0 ? [`${stone} stone`] : [])
    ].join(" and ");
    emit(
      world,
      emitted,
      agent,
      "deliver_resources",
      `${agent.name} delivered ${details} to the communal stockpile.`
    );
  }
}

function sharedFoodUnits(world: WorldState): number {
  return world.stockpile.inventory.food + world.stockpile.inventory.fish;
}

function committedFoodUnits(world: WorldState): number {
  return sharedFoodUnits(world) + world.agents.reduce(
    (total, agent) => total + (agent.alive ? agent.inventory.food + agent.inventory.fish : 0),
    0
  );
}

function sharedFoodReserveTarget(world: WorldState): number {
  const livingPopulation = world.agents.filter((agent) => agent.alive).length;
  return Math.min(world.stockpile.capacityPerResource, livingPopulation * FOOD_BUFFER_PER_INHABITANT);
}

/**
 * Reuse the resource and remaining route already claimed by a food worker.
 * Re-planning every minute makes workers churn between nearby patches and
 * repeats a full map search while their current route is still valid.
 */
function getReservedMealTarget(world: WorldState, agent: Agent): Target | null {
  if (agent.currentGoal !== "seek_food" && agent.currentGoal !== "seek_fish") return null;

  const reservation = (world.workReservations ?? []).find((candidate) =>
    candidate.agentId === agent.id && candidate.kind === "resource"
  );
  if (!reservation) return null;

  const resource = world.resources.find((candidate) => candidate.id === reservation.targetId);
  const isMealResource = resource?.kind === "wild_food" || resource?.kind === "fish" || resource?.kind === "roots";
  const atTarget = Boolean(resource && agent.x === resource.x && agent.y === resource.y);
  const path = agent.plannedPath ?? [];
  const destinationMatches = resource !== undefined &&
    agent.destination?.x === resource.x &&
    agent.destination?.y === resource.y &&
    reservation.x === resource.x &&
    reservation.y === resource.y;
  const nextStepIsValid = path.length > 0
    ? isWalkableTile(world, path[0]!)
    : atTarget;

  if (!resource || !isMealResource || !isResourceHarvestable(resource) ||
      !destinationMatches || !nextStepIsValid) {
    // The resource may have depleted or the world may have changed since the
    // route was claimed. Release it now and let the worker select a new patch.
    releaseAgentWorksites(world, agent.id);
    agent.currentGoal = "wait";
    agent.destination = null;
    agent.plannedPath = [];
    return null;
  }

  return {
    point: { x: resource.x, y: resource.y },
    path: path.map((point) => ({ ...point })),
    resource
  };
}

/** Gather one real meal unit. A true result means the agent acted or is travelling. */
function gatherMealUnit(
  world: WorldState,
  agent: Agent,
  emitted: WorldEvent[]
): boolean {
  const reservedTarget = getReservedMealTarget(world, agent);
  const fishTarget = reservedTarget ??
    (agent.role === "fisher" ? nearestFish(world, agent, true) : null);
  const target = fishTarget ?? nearestFood(world, agent, true);
  if (!target?.resource) {
    // A previously claimed patch can become unreachable after the map changes.
    // Release that stale claim immediately so a later worker in this tick can
    // still use it if the route is valid from their own explored territory.
    if (agent.currentGoal === "seek_food" || agent.currentGoal === "seek_fish") {
      releaseAgentWorksites(world, agent.id);
      agent.currentGoal = "wait";
      agent.destination = null;
      agent.plannedPath = [];
    }
    return false;
  }

  const caughtFish = target.resource.kind === "fish";
  const uprootsRoots = target.resource.kind === "roots";
  agent.currentGoal = caughtFish ? "seek_fish" : "seek_food";
  const skillLevel = caughtFish ? (agent.skills?.fishing ?? 0) : (agent.skills?.foraging ?? 0);
  const requiredTicks = getWorkDuration(caughtFish ? 6 : uprootsRoots ? 7 : 5, skillLevel);
  if (!reserveWorksite(world, agent.id, "resource", target.resource.id, target.point.x, target.point.y, {
    workRequiredTicks: requiredTicks,
    reason: caughtFish ? "Fishing" : uprootsRoots ? "Uprooting roots" : "Gathering wild food"
  })) {
    agent.currentGoal = "wait";
    return false;
  }
  if (!moveToward(world, agent, target)) return true;
  const progress = advanceWorkReservation(world, agent.id, "resource", target.resource.id, caughtFish ? 0.5 : 0.4);
  if (!progress?.completed) return true;

  const harvestAmount = Math.min(3, 1 + Math.floor(skillLevel / 30));
  const gathered = uprootsRoots
    ? uprootRootPatch(world, target.resource.id)
    : takeResource(world, target.resource.id, harvestAmount);
  releaseWorksite(world, agent.id, "resource", target.resource.id);
  if (gathered <= 0) {
    agent.currentGoal = "wait";
    agent.destination = null;
    agent.plannedPath = [];
    return true;
  }

  increaseSkill(agent, caughtFish ? "fishing" : "foraging", 1);
  if (caughtFish) {
    addFood(agent, "fish", gathered, world.tick, target.resource.expiresAtTick ?? undefined);
    agent.currentGoal = "fish";
    emit(world, emitted, agent, "fish", agent.name + " caught " + gathered + " fish for the settlement.");
  } else if (uprootsRoots) {
    addFood(agent, "food", gathered, world.tick);
    agent.currentGoal = "gather";
    emit(world, emitted, agent, "gather_roots", agent.name + " uprooted " + gathered + " edible roots. The plant is dormant while it regrows.");
  } else {
    addFood(agent, "food", gathered, world.tick, target.resource.expiresAtTick ?? undefined);
    agent.currentGoal = "gather";
    emit(world, emitted, agent, "gather_food", agent.name + " gathered " + gathered + " wild food for the settlement.");
  }
  agent.destination = { x: agent.x, y: agent.y };
  agent.plannedPath = [];

  if (target.resource.quantity === 0) {
    const label = caughtFish ? "local fish" : uprootsRoots ? "root" : "wild-food";
    emit(world, emitted, null, "resource_depleted", "A " + label + " patch has been exhausted and must recover before it can be harvested again.");
  }
  return true;
}

function deliverCarriedFood(world: WorldState, agent: Agent, emitted: WorldEvent[]): void {
  if (agent.inventory.food <= 0 && agent.inventory.fish <= 0) return;
  const hasFood = agent.inventory.food > 0 && world.stockpile.inventory.food < world.stockpile.capacityPerResource;
  const hasFish = agent.inventory.fish > 0 && world.stockpile.inventory.fish < world.stockpile.capacityPerResource;
  agent.currentGoal = "deliver_food";
  if (!hasFood && !hasFish) {
    agent.destination = null;
    agent.plannedPath = [];
    return;
  }

  const target = nearestStockpileAccess(world, agent);
  if (!target) {
    agent.currentGoal = "deliver_food";
    return;
  }
  agent.currentGoal = "deliver_food";
  if (!moveToward(world, agent, target)) return;

  const food = transferFood(
    agent, world.stockpile, "food", agent.inventory.food, world.tick,
    world.stockpile.capacityPerResource
  );
  const fish = transferFood(
    agent, world.stockpile, "fish", agent.inventory.fish, world.tick,
    world.stockpile.capacityPerResource
  );

  if (food > 0 || fish > 0) {
    increaseSkill(agent, "hauling", 0.15);
    const details = [
      ...(food > 0 ? [food + " food"] : []),
      ...(fish > 0 ? [fish + " fish"] : [])
    ].join(" and ");
    emit(world, emitted, agent, "deliver_food", agent.name + " stored " + details + " in the communal food reserve.");
  }
}

/** Walk to shared storage and withdraw exactly one meal when stock exists. */
function collectSharedRation(world: WorldState, agent: Agent, emitted: WorldEvent[]): boolean {
  if (sharedFoodUnits(world) <= 0) return false;
  const target = nearestStockpileAccess(world, agent);
  if (!target) return false;

  agent.currentGoal = "seek_shared_food";
  if (!moveToward(world, agent, target)) return true;

  const kind = oldestFoodKind(world.stockpile, world.tick);
  if (!kind) return false;
  const collected = transferFood(world.stockpile, agent, kind, 1, world.tick);
  if (collected <= 0) return false;
  agent.currentGoal = "collect_ration";
  agent.destination = null;
  agent.plannedPath = [];
  emit(world, emitted, agent, "collect_ration", agent.name + " collected one " + kind + " ration from the communal stockpile.");
  return true;
}

function nearestFarmPlot(
  world: WorldState,
  agent: Agent,
  stage: FarmPlot["stage"],
  tendingOnly = false,
  excludedPlotIds: ReadonlySet<string> = new Set()
): (Target & { farmPlot: FarmPlot }) | null {
  const plots = getFarmPlots(world);
  const ownReservation = (world.workReservations ?? []).find((reservation) =>
    reservation.agentId === agent.id && reservation.kind === "farm_plot"
  );

  // Keep an existing field assignment when that field is still eligible for
  // the current priority stage. New, closer fields should not make a farmer
  // abandon a route they have already started.
  if (ownReservation) {
    const reservedPlot = plots.find((plot) => plot.id === ownReservation.targetId);
    const eligible = reservedPlot?.stage === stage &&
      !(stage === "prepared" &&
        ((reservedPlot.soilMoisture ?? world.tiles[reservedPlot.y]?.[reservedPlot.x]?.moisture ?? 0.4) < 0.25 ||
         (reservedPlot.soilFertility ?? 1) < FARM_SOIL_FERTILITY_PLANTING_THRESHOLD)) &&
      !(tendingOnly && world.tick - (reservedPlot?.lastTendedTick ?? world.tick) < FARM_TEND_INTERVAL_TICKS);

    if (reservedPlot && !excludedPlotIds.has(reservedPlot.id) && eligible) {
      const point = { x: reservedPlot.x, y: reservedPlot.y };
      const remainingPath = agent.plannedPath ?? [];
      const destinationMatches = agent.destination?.x === point.x && agent.destination?.y === point.y;
      const routeStillValid = destinationMatches &&
        (remainingPath.length > 0
          ? isWalkableTile(world, remainingPath[0]!)
          : agent.x === point.x && agent.y === point.y);
      if (routeStillValid) {
        return {
          point,
          path: remainingPath.map((step) => ({ ...step })),
          farmPlot: reservedPlot
        };
      }

      // If a new obstacle invalidated the stored route, try the same claimed
      // field again before releasing it and looking for another one.
      const repairedPath = findPath(world, agent, point, undefined,
      (from, to) => getMovementStepCost(world, agent, from, to));
      if (repairedPath !== null) {
        return { point, path: repairedPath, farmPlot: reservedPlot };
      }

      releaseWorksite(world, agent.id, "farm_plot", reservedPlot.id);
      agent.destination = null;
      agent.plannedPath = [];
    }
  }

  let best: (Target & { farmPlot: FarmPlot }) | null = null;
  for (const farmPlot of plots) {
    if (farmPlot.stage !== stage || excludedPlotIds.has(farmPlot.id) || isWorksiteReserved(world, "farm_plot", farmPlot.id, agent.id)) continue;
    if (stage === "prepared" &&
        ((farmPlot.soilMoisture ?? world.tiles[farmPlot.y]?.[farmPlot.x]?.moisture ?? 0.4) < 0.25 ||
         (farmPlot.soilFertility ?? 1) < FARM_SOIL_FERTILITY_PLANTING_THRESHOLD)) continue;
    if (tendingOnly && world.tick - farmPlot.lastTendedTick < FARM_TEND_INTERVAL_TICKS) continue;
    const point = { x: farmPlot.x, y: farmPlot.y };
    // Fields are shared settlement assets, not privately owned by their first farmer.
    const path = findPath(world, agent, point, undefined,
      (from, to) => getMovementStepCost(world, agent, from, to));
    if (path === null) continue;
    if (!best || path.length < best.path.length ||
        (path.length === best.path.length && farmPlot.id.localeCompare(best.farmPlot.id) < 0)) {
      best = { point, path, farmPlot };
    }
  }
  return best;
}

function nearestFarmableTile(world: WorldState, agent: Agent): Target | null {
  const candidates: GridPoint[] = [];
  for (let y = Math.max(0, world.stockpile.y - MAX_FARMING_DISTANCE_FROM_STOCKPILE);
       y <= Math.min(world.height - 1, world.stockpile.y + MAX_FARMING_DISTANCE_FROM_STOCKPILE); y += 1) {
    for (let x = Math.max(0, world.stockpile.x - MAX_FARMING_DISTANCE_FROM_STOCKPILE);
         x <= Math.min(world.width - 1, world.stockpile.x + MAX_FARMING_DISTANCE_FROM_STOCKPILE); x += 1) {
      const point = { x, y };
      if (distance(point, world.stockpile) > MAX_FARMING_DISTANCE_FROM_STOCKPILE ||
          distance(point, agent) > agent.perceptionRadius) continue;
      const siteId = `${point.x}:${point.y}`;
      if (!isWorksiteReserved(world, "farm_site", siteId, agent.id) && canPrepareFarmPlot(world, point, agent.id)) candidates.push(point);
    }
  }
  candidates.sort((a, b) =>
    distance(agent, a) - distance(agent, b) ||
    distance(a, world.stockpile) - distance(b, world.stockpile) ||
    a.y - b.y || a.x - b.x
  );
  for (const point of candidates) {
    const path = findPath(world, agent, point, undefined,
      (from, to) => getMovementStepCost(world, agent, from, to));
    if (path !== null) return { point, path };
  }
  return null;
}

function performFarmPlotWork(
  world: WorldState,
  agent: Agent,
  target: Target & { farmPlot: FarmPlot },
  emitted: WorldEvent[]
): boolean {
  const plot = target.farmPlot;
  if (plot.stage === "withered") {
    agent.currentGoal = "clear_failed_field";
    const requiredTicks = getWorkDuration(4, agent.skills?.farming ?? 0);
    if (!reserveWorksite(world, agent.id, "farm_plot", plot.id, target.point.x, target.point.y, {
      workRequiredTicks: requiredTicks,
      reason: "Clearing a failed field"
    })) return false;
    if (!moveToward(world, agent, target)) return true;
    const progress = advanceWorkReservation(world, agent.id, "farm_plot", plot.id, 0.35);
    if (!progress?.completed) return true;
    if (clearWitheredFarmPlot(world, plot.id)) {
      emit(world, emitted, agent, "field_cleared",
        `${agent.name} cleared a withered field. The drought destroyed the planted seed.`);
    }
    releaseWorksite(world, agent.id, "farm_plot", plot.id);
    return true;
  }

  if (plot.stage === "ready") {
    if (committedFoodUnits(world) >= sharedFoodReserveTarget(world)) return false;
    agent.currentGoal = "harvest_crop";
    const requiredTicks = getWorkDuration(5, agent.skills?.farming ?? 0);
    if (!reserveWorksite(world, agent.id, "farm_plot", plot.id, target.point.x, target.point.y, {
      workRequiredTicks: requiredTicks,
      reason: "Harvesting the field"
    })) return false;
    if (!moveToward(world, agent, target)) return true;
    const progress = advanceWorkReservation(world, agent.id, "farm_plot", plot.id, 0.45);
    if (!progress?.completed) return true;
    const harvested = harvestFarmPlot(world, plot.id);
    releaseWorksite(world, agent.id, "farm_plot", plot.id);
    if (harvested > 0) {
      addFood(agent, "food", harvested, world.tick);
      increaseSkill(agent, "farming", 0.5);
      emit(world, emitted, agent, "crop_harvested",
        `${agent.name} harvested ${harvested} meals from the field and saved a seed for the next planting.`);
    }
    return true;
  }

  if (plot.stage === "prepared") {
    if (getFarmSeedBank(world) <= 0) return false;
    agent.currentGoal = "plant_crop";
    const requiredTicks = getWorkDuration(4, agent.skills?.farming ?? 0);
    if (!reserveWorksite(world, agent.id, "farm_plot", plot.id, target.point.x, target.point.y, {
      workRequiredTicks: requiredTicks,
      reason: "Planting crops in the prepared field"
    })) return false;
    if (!moveToward(world, agent, target)) return true;
    const progress = advanceWorkReservation(world, agent.id, "farm_plot", plot.id, 0.4);
    if (!progress?.completed) return true;
    const selectedCrop = (plot.soilFertility ?? 1) < FARM_LEGUME_SELECTION_THRESHOLD
      ? "legume"
      : "grain";
    if (plantFarmPlot(world, plot.id, selectedCrop)) {
      increaseSkill(agent, "farming", 0.25);
      emit(world, emitted, agent, "crop_planted", `${agent.name} planted a crop in a prepared field.`);
    }
    releaseWorksite(world, agent.id, "farm_plot", plot.id);
    return true;
  }

  if (plot.stage === "growing") {
    if (world.tick - plot.lastTendedTick < FARM_TEND_INTERVAL_TICKS) return false;
    agent.currentGoal = "tend_crop";
    const requiredTicks = getWorkDuration(3, agent.skills?.farming ?? 0);
    if (!reserveWorksite(world, agent.id, "farm_plot", plot.id, target.point.x, target.point.y, {
      workRequiredTicks: requiredTicks,
      reason: "Tending a growing field"
    })) return false;
    if (!moveToward(world, agent, target)) return true;
    const progress = advanceWorkReservation(world, agent.id, "farm_plot", plot.id, 0.35);
    if (!progress?.completed) return true;
    if (tendFarmPlot(world, plot.id)) {
      increaseSkill(agent, "farming", 0.15);
      const updatedPlot = getFarmPlots(world).find((candidate) => candidate.id === plot.id);
      if (updatedPlot?.stage === "ready") {
        emit(world, emitted, null, "crop_ready", "A tended crop is ready to harvest.");
      } else {
        emit(world, emitted, agent, "crop_tended", `${agent.name} tended a growing field.`);
      }
    }
    releaseWorksite(world, agent.id, "farm_plot", plot.id);
    return true;
  }

  return false;
}

function workOnFarm(
  world: WorldState,
  agent: Agent,
  emitted: WorldEvent[],
  allowFieldPreparation = true
): boolean {
  // An assigned farm order is authoritative. Do not silently switch a worker
  // to a different plot just because another stage has a higher generic priority.
  const ownReservation = (world.workReservations ?? []).find((reservation) =>
    reservation.agentId === agent.id && reservation.kind === "farm_plot"
  );
  if (ownReservation) {
    const plot = getFarmPlots(world).find((candidate) => candidate.id === ownReservation.targetId);
    if (plot) {
      const reservedTarget = nearestFarmPlot(world, agent, plot.stage, plot.stage === "growing");
      if (reservedTarget?.farmPlot.id === plot.id &&
          performFarmPlotWork(world, agent, reservedTarget, emitted)) return true;
    }
  }

  const withered = nearestFarmPlot(world, agent, "withered");
  if (withered && performFarmPlotWork(world, agent, withered, emitted)) return true;

  const foodNeeded = committedFoodUnits(world) < sharedFoodReserveTarget(world);
  const ready = foodNeeded ? nearestFarmPlot(world, agent, "ready") : null;
  if (ready && performFarmPlotWork(world, agent, ready, emitted)) return true;

  const prepared = getFarmSeedBank(world) > 0 ? nearestFarmPlot(world, agent, "prepared") : null;
  if (prepared && performFarmPlotWork(world, agent, prepared, emitted)) return true;

  const growing = nearestFarmPlot(world, agent, "growing", true);
  if (growing && performFarmPlotWork(world, agent, growing, emitted)) return true;

  if (allowFieldPreparation && getFarmSeedBank(world) > 0 && getFarmPlots(world).length < MAX_FARM_PLOTS) {
    const site = nearestFarmableTile(world, agent);
    if (site) {
      agent.currentGoal = "prepare_field";
      const siteId = `${site.point.x}:${site.point.y}`;
      const requiredTicks = getWorkDuration(5, agent.skills?.farming ?? 0);
      if (!reserveWorksite(world, agent.id, "farm_site", siteId, site.point.x, site.point.y, {
        workRequiredTicks: requiredTicks,
        reason: "Preparing new farmland"
      })) return false;
      if (!moveToward(world, agent, site)) return true;
      const progress = advanceWorkReservation(world, agent.id, "farm_site", siteId, 0.45);
      if (!progress?.completed) return true;
      const plot = prepareFarmPlot(world, site.point, agent.id);
      releaseWorksite(world, agent.id, "farm_site", siteId);
      if (plot) {
        increaseSkill(agent, "farming", 0.25);
        emit(world, emitted, agent, "field_prepared", `${agent.name} prepared a patch of grassland for planting.`);
      }
      return true;
    }
  }

  agent.currentGoal = "wait_for_crops";
  agent.destination = null;
  agent.plannedPath = [];
  releaseAgentWorksites(world, agent.id);
  return false;
}

function findShelterSite(world: WorldState, agent: Agent): GridPoint | null {
  const startIndex = agent.y * world.width + agent.x;
  const total = world.width * world.height;
  const queue = new Int32Array(total);
  const visited = new Uint8Array(total);
  let tail = 0;
  queue[tail++] = startIndex;
  visited[startIndex] = 1;

  const directions: readonly GridPoint[] = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 0, y: -1 }
  ];

  const isClearSite = (point: GridPoint): boolean => {
    if (!isWalkableTile(world, point)) return false;
    if (world.resources.some((resource) =>
      resource.quantity > 0 && resource.x === point.x && resource.y === point.y
    )) return false;
    if (world.farmPlots?.some((plot) => plot.x === point.x && plot.y === point.y)) return false;
    if (world.agents.some((other) =>
      other.alive && other.x === point.x && other.y === point.y
    )) return false;
    return true;
  };

  // Breadth-first search finds the nearest safe site within the settlement area.
  for (let head = 0; head < tail; head += 1) {
    const currentIndex = queue[head]!;
    const current = { x: currentIndex % world.width, y: Math.floor(currentIndex / world.width) };

    if (distance(agent, current) <= SHELTER_SITE_SEARCH_RADIUS) {
      for (const direction of directions) {
        const site = { x: current.x + direction.x, y: current.y + direction.y };
        if (isClearSite(site)) return site;
      }
    }

    for (const direction of directions) {
      const next = { x: current.x + direction.x, y: current.y + direction.y };
      if (!isWalkableTile(world, next)) continue;
      const nextIndex = next.y * world.width + next.x;
      if (visited[nextIndex] === 1) continue;
      visited[nextIndex] = 1;
      queue[tail++] = nextIndex;
    }
  }

  return null;
}

function hasShelterMaterials(world: WorldState): boolean {
  return (
    world.stockpile.inventory.wood >= SHELTER_MATERIALS.wood &&
    world.stockpile.inventory.stone >= SHELTER_MATERIALS.stone
  );
}

type WorkSkill = keyof AgentSkills;

function getWorkDuration(baseTicks: number, skillLevel: number): number {
  // Experience makes people more efficient, but every physical job still takes
  // at least three world minutes; arriving at a worksite never completes it.
  return Math.max(3, Math.floor(baseTicks - Math.floor(Math.max(0, Math.min(100, skillLevel)) / 40)));
}

function increaseSkill(agent: Agent, skill: WorkSkill, amount: number): void {
  const skills = agent.skills ?? { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 0 };
  skills[skill] = Math.max(0, Math.min(100, (skills[skill] ?? 0) + amount));
  agent.skills = skills;
}

function skillForRole(role: AgentRole): WorkSkill | null {
  switch (role) {
    case "forager": return "foraging";
    case "fisher": return "fishing";
    case "hauler": return "hauling";
    case "builder": return "building";
    case "farmer": return "farming";
    case "generalist": return null;
  }
}

function workScore(agent: Agent, role: AgentRole): number {
  const skill = skillForRole(role);
  const experience = skill ? (agent.skills?.[skill] ?? 0) : 0;
  const incumbentBonus = agent.role === role ? 16 : 0;
  return experience + agent.traits.diligence * 12 + agent.traits.curiosity * 3 + incumbentBonus;
}

function assignRole(
  world: WorldState,
  agent: Agent,
  role: AgentRole,
  reason: string,
  emitted: WorldEvent[]
): void {
  if (agent.role === role) return;
  releaseAgentWorksites(world, agent.id);
  const previous = agent.role;
  agent.role = role;
  agent.roleChangedTick = world.tick;
  agent.currentGoal = "wait";
  agent.explorationPhase = "idle";
  agent.destination = null;
  agent.plannedPath = [];
  agent.explorationTarget = null;
  emit(
    world,
    emitted,
    agent,
    "job_changed",
    agent.name + " changed from " + previous + " to " + role + " because " + reason + "."
  );
}

function hasUsefulWorkReservation(world: WorldState, agent: Agent): boolean {
  const reservation = (world.workReservations ?? []).find((candidate) => candidate.agentId === agent.id);
  if (!reservation) return false;

  if (reservation.kind === "resource") {
    const resource = world.resources.find((candidate) => candidate.id === reservation.targetId);
    if (!resource || !isResourceHarvestable(resource)) return false;
    if (resource.kind === "wild_food" || resource.kind === "fish" || resource.kind === "roots") {
      return committedFoodUnits(world) < sharedFoodReserveTarget(world);
    }
    return committedMaterialCount(world, resource.kind) <
      shelterMaterialReserveTarget(world)[resource.kind];
  }

  if (reservation.kind === "farm_plot") {
    const plot = getFarmPlots(world).find((candidate) => candidate.id === reservation.targetId);
    const foodNeeded = committedFoodUnits(world) < sharedFoodReserveTarget(world);
    return Boolean(plot && (
      (agent.currentGoal === "clear_failed_field" && plot.stage === "withered") ||
      (agent.currentGoal === "harvest_crop" && plot.stage === "ready" && foodNeeded) ||
      (agent.currentGoal === "plant_crop" && plot.stage === "prepared" && getFarmSeedBank(world) > 0) ||
      (agent.currentGoal === "tend_crop" &&
        ((plot.stage === "growing" && world.tick - plot.lastTendedTick >= FARM_TEND_INTERVAL_TICKS) ||
         (plot.stage === "ready" && foodNeeded)))
    ));
  }

  return agent.currentGoal === "prepare_field" &&
    canPrepareFarmPlot(world, { x: reservation.x, y: reservation.y }, agent.id);
}

/** Count distinct pieces of farm work so staffing cannot exceed actual jobs. */
function countActionableFarmWorksites(world: WorldState): number {
  const plots = getFarmPlots(world);
  const foodNeeded = committedFoodUnits(world) < sharedFoodReserveTarget(world);
  let count = plots.filter((plot) =>
    plot.stage === "withered" ||
    (foodNeeded && plot.stage === "ready") ||
    (plot.stage === "growing" && world.tick - plot.lastTendedTick >= FARM_TEND_INTERVAL_TICKS) ||
    (getFarmSeedBank(world) > 0 && plot.stage === "prepared" &&
      (plot.soilMoisture ?? world.tiles[plot.y]?.[plot.x]?.moisture ?? 0.4) >= 0.25 &&
      (plot.soilFertility ?? 1) >= FARM_SOIL_FERTILITY_PLANTING_THRESHOLD)
  ).length;

  if (count >= 2 || getFarmSeedBank(world) <= 0 || plots.length >= MAX_FARM_PLOTS) {
    return Math.min(2, count);
  }

  // Preparing one new field is one job, not an invitation for every farmer
  // to claim the same empty tile.
  for (let y = Math.max(0, world.stockpile.y - MAX_FARMING_DISTANCE_FROM_STOCKPILE);
       y <= Math.min(world.height - 1, world.stockpile.y + MAX_FARMING_DISTANCE_FROM_STOCKPILE); y += 1) {
    for (let x = Math.max(0, world.stockpile.x - MAX_FARMING_DISTANCE_FROM_STOCKPILE);
         x <= Math.min(world.width - 1, world.stockpile.x + MAX_FARMING_DISTANCE_FROM_STOCKPILE); x += 1) {
      const point = { x, y };
      if (distance(point, world.stockpile) <= MAX_FARMING_DISTANCE_FROM_STOCKPILE &&
          canPrepareFarmPlot(world, point)) return Math.min(2, count + 1);
    }
  }
  return Math.min(2, count);
}

/** Reallocate available workers from real shortages, while active projects stay assigned. */
function reviewWorkforce(world: WorldState, emitted: WorldEvent[]): void {
  if (world.tick % JOB_REVIEW_INTERVAL_TICKS !== 0) return;

  const living = world.agents.filter((agent) => agent.alive);
  if (living.length === 0) return;

  const available = living.filter((agent) =>
    agent.buildingId === null &&
    agent.explorationPhase !== "outbound" &&
    agent.explorationPhase !== "returning" &&
    !hasUsefulWorkReservation(world, agent) &&
    world.tick - (agent.roleChangedTick ?? 0) >= MINIMUM_JOB_TENURE_TICKS
  );
  const remaining = new Set(available);
  const locked = living.filter((agent) => !remaining.has(agent));

  const actionableFarmWorksites = countActionableFarmWorksites(world);
  const basePlan = buildSettlementWorkPlan(world, {
    actionableFarmWorksites,
    reachableFisherCount: 0
  });
  const reachableFisherCandidates = basePlan.food.desiredWorkers > 0
    ? living.filter((agent) => nearestFish(world, agent, true) !== null)
    : [];
  const plan = buildSettlementWorkPlan(world, {
    actionableFarmWorksites,
    reachableFisherCount: reachableFisherCandidates.length
  });

  const lockedForagers = locked.filter((agent) => agent.role === "forager").length;
  const lockedFishers = locked.filter((agent) => agent.role === "fisher").length;
  const lockedHaulers = locked.filter((agent) => agent.role === "hauler").length;
  const lockedFarmers = locked.filter((agent) => agent.role === "farmer" ||
    (world.workReservations ?? []).some((reservation) => reservation.agentId === agent.id &&
      (reservation.kind === "farm_plot" || reservation.kind === "farm_site"))).length;
  const lockedBuilders = locked.filter((agent) => agent.role === "builder").length;
  const foodSlots = Math.max(0, plan.staffing.foragerWorkers - lockedForagers);
  const fishSlots = Math.max(0, plan.staffing.fisherWorkers - lockedFishers);
  const materialSlots = Math.max(0, plan.staffing.haulerWorkers - lockedHaulers);
  const farmSlots = Math.max(0, plan.staffing.farmerWorkers - lockedFarmers);
  const limits = {
    byKind: { food: foodSlots, fish: fishSlots, wood: materialSlots, stone: materialSlots, farm: farmSlots },
    maxTotal: foodSlots + fishSlots + materialSlots + farmSlots
  };

  const roleAffinity = (agent: Agent, role: AgentRole): number => {
    if (agent.role === role) return 1;
    if (agent.role === "generalist") return 0.45;
    return 0.2;
  };
  const candidates: WorkOrderCandidate[] = [];
  const addCandidate = (
    agent: Agent,
    kind: WorkOrderKind,
    target: Target & { resource?: ResourceNode },
    goal: Agent["currentGoal"],
    role: AgentRole,
    priority: number,
    requestedUnits: number,
    reason: string,
    skill: number
  ): void => {
    if (!target.resource) return;
    const learning = getAgentWorkLearning(agent, kind, world.tick);
    candidates.push({
      agentId: agent.id,
      targetId: target.resource.id,
      targetX: target.point.x,
      targetY: target.point.y,
      path: target.path.map((point) => ({ ...point })),
      kind,
      goal,
      priority,
      requestedUnits,
      reason,
      distance: target.path.length,
      skill,
      diligence: agent.traits.diligence,
      roleAffinity: roleAffinity(agent, role),
      continuity: agent.currentGoal === goal ? 1 : 0,
      recentExperience: learning.experience,
      recentRepetition: learning.repetition,
      curiosity: learning.curiosity,
      targetYield: target.resource.quantity
    });
  };

  for (const agent of available) {
    if (foodSlots > 0 && plan.food.deficitUnits > 0) {
      const target = nearestFood(world, agent, true);
      if (target) addCandidate(agent, "food", target, "seek_food", "forager", 100,
        plan.food.deficitUnits, "the settlement food reserve is below its target",
        agent.skills?.foraging ?? 0);
    }
    if (fishSlots > 0 && plan.food.deficitUnits > 0) {
      const target = nearestFish(world, agent, true);
      if (target) addCandidate(agent, "fish", target, "seek_fish", "fisher", 96,
        plan.food.deficitUnits, "reachable fishing grounds can help restore the food reserve",
        agent.skills?.fishing ?? 0);
    }
    if (farmSlots > 0) {
      const farmStages: readonly {
        stage: FarmPlot["stage"];
        goal: Agent["currentGoal"];
        priority: number;
        reason: string;
      }[] = [
        { stage: "ready", goal: "harvest_crop", priority: 88, reason: "ready crops can restore the settlement food reserve" },
        { stage: "withered", goal: "clear_failed_field", priority: 70, reason: "a failed field must be cleared before it can be reused" },
        { stage: "prepared", goal: "plant_crop", priority: 68, reason: "prepared farmland and seed are ready for planting" },
        { stage: "growing", goal: "tend_crop", priority: 48, reason: "growing crops need tending to avoid a failed harvest" }
      ];
      for (const stage of farmStages) {
        const target = nearestFarmPlot(world, agent, stage.stage, stage.stage === "growing");
        if (!target) continue;
        const learning = getAgentWorkLearning(agent, "farm", world.tick);
        candidates.push({
          agentId: agent.id,
          targetId: target.farmPlot.id,
          targetX: target.point.x,
          targetY: target.point.y,
          path: target.path.map((point) => ({ ...point })),
          reservationKind: "farm_plot",
          kind: "farm",
          goal: stage.goal,
          priority: stage.priority,
          requestedUnits: 1,
          reason: stage.reason,
          distance: target.path.length,
          skill: agent.skills?.farming ?? 0,
          diligence: agent.traits.diligence,
          roleAffinity: roleAffinity(agent, "farmer"),
          continuity: agent.currentGoal === stage.goal ? 1 : 0,
          recentExperience: learning.experience,
          recentRepetition: learning.repetition,
          curiosity: learning.curiosity,
          targetYield: stage.stage === "ready" ? 4 : 1
        });
      }
    }

    const preferredMaterial = plan.materials.preferredKind;
    if (materialSlots > 0 && preferredMaterial) {
      const preferredTarget = nearestResource(world, agent, preferredMaterial, true);
      if (preferredTarget) {
        addCandidate(agent, preferredMaterial, preferredTarget,
          preferredMaterial === "wood" ? "gather_wood" : "gather_stone",
          "hauler", 65, plan.materials[preferredMaterial].deficitUnits,
          "the settlement needs " + preferredMaterial + " for its building reserve",
          agent.skills?.hauling ?? 0);
      } else {
        const alternate = preferredMaterial === "wood" ? "stone" : "wood";
        const alternateTarget = nearestResource(world, agent, alternate, true);
        if (alternateTarget && plan.materials[alternate].deficitUnits > 0) {
          addCandidate(agent, alternate, alternateTarget,
            alternate === "wood" ? "gather_wood" : "gather_stone",
            "hauler", 60, plan.materials[alternate].deficitUnits,
            "the preferred material is not reachable; the settlement still needs " + alternate,
            agent.skills?.hauling ?? 0);
        }
      }
    }
  }

  // If several workers see the same nearest patch, give each competing
  // worker a small number of alternate targets before matching. This prevents
  // a single popular patch from leaving other reachable work unused.
  const firstTargetGroups = new Map<WorkOrderKind, Map<string, WorkOrderCandidate[]>>();
  for (const candidate of candidates) {
    const groups = firstTargetGroups.get(candidate.kind) ?? new Map<string, WorkOrderCandidate[]>();
    const matches = groups.get(candidate.targetId) ?? [];
    matches.push(candidate);
    groups.set(candidate.targetId, matches);
    firstTargetGroups.set(candidate.kind, groups);
  }
  for (const [kind, groups] of firstTargetGroups) {
    if (kind === "farm") {
      for (const [targetId, competing] of groups) {
        if (competing.length < 2) continue;
        const excluded = new Set(groups.keys());
        excluded.add(targetId);
        for (const original of competing) {
          const agent = available.find((candidate) => candidate.id === original.agentId);
          if (!agent) continue;
          const stage = original.goal === "harvest_crop" ? "ready"
            : original.goal === "clear_failed_field" ? "withered"
              : original.goal === "plant_crop" ? "prepared" : "growing";
          const alternate = nearestFarmPlot(world, agent, stage, stage === "growing", excluded);
          if (alternate) candidates.push({
            ...original,
            targetId: alternate.farmPlot.id,
            targetX: alternate.point.x,
            targetY: alternate.point.y,
            path: alternate.path.map((point) => ({ ...point })),
            distance: alternate.path.length,
            reason: original.reason + " (alternate field)"
          });
        }
      }
      continue;
    }
    for (const [targetId, competing] of groups) {
      if (competing.length < 2) continue;
      const firstTarget = world.resources.find(resource => resource.id === targetId);
      const resourceKind: ResourceKind = kind === "food"
        ? firstTarget?.kind === "roots" ? "roots" : "wild_food"
        : kind === "fish" ? "fish" : kind;
      const firstTargets = new Set([...groups.keys()]);
      firstTargets.add(targetId);
      for (const original of competing) {
        const agent = available.find((candidate) => candidate.id === original.agentId);
        if (!agent) continue;
        const excluded = new Set(firstTargets);
        for (let alternativeIndex = 0; alternativeIndex < 2; alternativeIndex += 1) {
          const alternative = nearestResource(world, agent, resourceKind, true, excluded);
          if (!alternative?.resource) break;
          excluded.add(alternative.resource.id);
          candidates.push({
            ...original,
            targetId: alternative.resource.id,
            targetX: alternative.point.x,
            targetY: alternative.point.y,
            path: alternative.path.map((point) => ({ ...point })),
            distance: alternative.path.length,
            reason: original.reason + " (alternate reachable worksite)"
          });
        }
        if ((kind === "wood" || kind === "stone") &&
            !candidates.some((candidate) => candidate.agentId === original.agentId &&
              candidate.kind === (kind === "wood" ? "stone" : "wood"))) {
          const alternateKind: ResourceKind = kind === "wood" ? "stone" : "wood";
          const alternate = nearestResource(world, agent, alternateKind, true);
          if (alternate?.resource && plan.materials[alternateKind].deficitUnits > 0) {
            candidates.push({
              ...original,
              kind: alternateKind,
              targetId: alternate.resource.id,
              targetX: alternate.point.x,
              targetY: alternate.point.y,
              path: alternate.path.map((point) => ({ ...point })),
              goal: alternateKind === "wood" ? "gather_wood" : "gather_stone",
              priority: Math.max(0, original.priority - 5),
              requestedUnits: plan.materials[alternateKind].deficitUnits,
              distance: alternate.path.length,
              reason: "the preferred material worksite is contested; gather " + alternateKind + " instead"
            });
          }
        }
      }
    }
  }

  const assignments = assignWorkOrders(candidates, limits);
  for (const assignment of assignments) {
    const agent = available.find((candidate) => candidate.id === assignment.agentId);
    if (!agent) continue;
    const role: AgentRole = assignment.kind === "food" ? "forager"
      : assignment.kind === "fish" ? "fisher"
        : assignment.kind === "farm" ? "farmer"
          : "hauler";
    assignRole(world, agent, role, assignment.reason, emitted);
    const reservationKind = assignment.reservationKind ??
      (assignment.kind === "farm" ? "farm_plot" : "resource");
    if (!reserveWorksite(world, agent.id, reservationKind, assignment.targetId,
      assignment.targetX, assignment.targetY, {
        reason: assignment.reason,
        priority: assignment.priority,
        requestedUnits: assignment.requestedUnits
      })) continue;
    agent.currentGoal = assignment.goal;
    agent.destination = { x: assignment.targetX, y: assignment.targetY };
    agent.plannedPath = (assignment.path ?? []).map((point) => ({ ...point }));
    remaining.delete(agent);
  }

  const fillRole = (role: AgentRole, targetCount: number, reason: string): void => {
    const lockedCount = role === "forager" ? lockedForagers
      : role === "fisher" ? lockedFishers
        : role === "hauler" ? lockedHaulers
          : role === "farmer" ? lockedFarmers
            : lockedBuilders;
    const slots = Math.max(0, targetCount - lockedCount);
    if (slots === 0) return;
    const roleCandidates = [...remaining].sort((left, right) =>
      workScore(right, role) - workScore(left, role) || left.id.localeCompare(right.id)
    );
    for (const agent of roleCandidates.slice(0, slots)) {
      assignRole(world, agent, role, reason, emitted);
      remaining.delete(agent);
    }
  };

  fillRole("forager", plan.staffing.foragerWorkers,
    "the settlement needs a bounded food scout because no known food patch is currently actionable");
  const assignedFarmers = assignments.filter((assignment) => assignment.kind === "farm").length;
  fillRole("farmer", Math.max(0, plan.staffing.farmerWorkers - assignedFarmers),
    "the settlement has field preparation work or growing food needs");
  fillRole("builder", plan.staffing.builderWorkers,
    "stored materials and unhoused residents make shelter building possible");

  for (const agent of remaining) {
    assignRole(world, agent, "generalist", "no higher-priority reachable work order is available", emitted);
  }
}

function startShelter(
  world: WorldState,
  agent: Agent,
  emitted: WorldEvent[]
): boolean {
  if (agent.homeId !== null || agent.buildingId !== null) {
    return false;
  }

  const point = findShelterSite(world, agent);
  if (!point || !withdrawMaterialBundle(world, SHELTER_MATERIALS)) return false;

  const building: Building = {
    id: `shelter-${agent.id}`,
    kind: "shelter",
    x: point.x,
    y: point.y,
    status: "under_construction",
    workDone: 0,
    workRequired: SHELTER_WORK_TICKS,
    builderId: agent.id,
    capacity: 2,
    dependentCapacity: 1
  };

  // The shared material bundle is withdrawn atomically after a safe site is found.
  agent.buildingId = building.id;
  agent.currentGoal = "build_shelter";
  world.buildings.push(building);
  invalidateShelterMaterialTarget(world);

  emit(
    world,
    emitted,
    agent,
    "shelter_started",
    `${agent.name} started building a shelter.`
  );
  return true;
}

function nearestShelterWorkTarget(
  world: WorldState,
  agent: Agent,
  building: Building
): Target | null {
  if (distance(agent, building) === 1 && isWalkableTile(world, agent)) {
    return { point: { x: agent.x, y: agent.y }, path: [] };
  }

  const positions: readonly GridPoint[] = [
    { x: building.x + 1, y: building.y },
    { x: building.x, y: building.y + 1 },
    { x: building.x - 1, y: building.y },
    { x: building.x, y: building.y - 1 }
  ];
  let best: Target | null = null;

  for (const point of positions) {
    if (!isWalkableTile(world, point)) continue;
    const path = findPath(world, agent, point, undefined,
      (from, to) => getMovementStepCost(world, agent, from, to));
    if (path === null) continue;
    if (!best || path.length < best.path.length) {
      best = { point, path };
    }
  }

  return best;
}

function workOnShelter(
  world: WorldState,
  agent: Agent,
  building: Building,
  emitted: WorldEvent[]
): void {
  const target = nearestShelterWorkTarget(world, agent, building);
  if (!target) {
    agent.currentGoal = "build_shelter";
    agent.destination = null;
    agent.plannedPath = [];
    return;
  }

  agent.currentGoal = "build_shelter";
  if (!moveToward(world, agent, target)) return;

  building.workDone = Math.min(building.workRequired, building.workDone + 1);
  increaseSkill(agent, "building", 0.25);
  agent.needs.energy = Math.max(0, agent.needs.energy - 1);

  if (building.workDone >= building.workRequired) {
    building.status = "complete";
    if (agent.householdId) {
      // A completed family shelter belongs to the whole household, not just
      // the builder. Leave it unresolved if the whole family cannot fit.
      assignHouseholdHome(world, agent.householdId, building.id);
    } else {
      agent.homeId = building.id;
    }
    agent.buildingId = null;
    invalidateShelterMaterialTarget(world);
    emit(
      world,
      emitted,
      agent,
      "shelter_complete",
      `${agent.name} finished a shelter and made it home.`
    );
  }
}

function stepAgent(
  world: WorldState,
  agent: Agent,
  emitted: WorldEvent[]
): void {
  if (!agent.alive) return;
  const sheltered = isSheltered(world, agent);
  recordAgentExploration(world, agent);
  if (distance(agent, world.stockpile) <= 1) {
    const published = publishAgentExploration(world, agent);
    if (published > 0) emit(world, emitted, agent, "map_shared", agent.name + " returned with " + published + " newly mapped tiles for the settlement.");
    if (agent.explorationPhase === "returning") {
      agent.explorationPhase = "idle";
      agent.explorationTarget = null;
      agent.destination = null;
      agent.plannedPath = [];
    }
  }

  // One simulation tick is one displayed world minute. Needs rise gradually
  // across several world-hours, rather than a full percentage point each minute.
  const foodNeedRate = getLifeStageFoodMultiplier(getLifeStage(agent.ageYears));
  agent.needs.hunger = Math.min(100, agent.needs.hunger + HUNGER_PER_MINUTE * foodNeedRate);
  agent.needs.thirst = Math.min(100, agent.needs.thirst + THIRST_PER_MINUTE * foodNeedRate);
  updateCriticalNeedTimers(agent);
  recoverHealth(agent, sheltered);

  // Survival always outranks resource work and construction. Deprivation
  // damages health only after a grace period and only when no usable reserve
  // can resolve the immediate need.
  if (agent.needs.thirst >= NEED_THRESHOLD) {
    const currentWaterTarget = getCurrentFreshwaterTarget(world, agent);
    releaseAgentWorksites(world, agent.id);
    agent.currentGoal = "seek_water";
    const target = currentWaterTarget ?? nearestFreshwaterBank(world, agent);

    if (!target) {
      // No water is visible nearby: use an emergency, bounded scouting trip
      // to reveal another reachable area instead of standing still.
      runSettlementScout(world, agent, emitted, true);
      applySurvivalDamage(world, agent, emitted);
      return;
    }

    if (moveToward(world, agent, target)) {
      agent.currentGoal = "drink";
      agent.destination = { x: agent.x, y: agent.y };
      agent.plannedPath = [];
      agent.needs.thirst = Math.max(0, agent.needs.thirst - WATER_RESTORE);
      agent.dehydrationTicks = 0;
      emit(world, emitted, agent, "drink", `${agent.name} drank from a freshwater source.`);
    }
    if (applySurvivalDamage(world, agent, emitted)) return;
    return;
  }

  if (agent.needs.hunger >= NEED_THRESHOLD &&
      (agent.inventory.food > 0 || agent.inventory.fish > 0)) {
    releaseAgentWorksites(world, agent.id);
    agent.currentGoal = "eat";
    agent.destination = null;
    agent.plannedPath = [];
    const mealKind = consumeOldestMeal(agent, world.tick);
    if (mealKind === "food") {
      emit(world, emitted, agent, "eat", `${agent.name} ate gathered food.`);
    } else if (mealKind === "fish") {
      emit(world, emitted, agent, "eat_fish", `${agent.name} ate a fish.`);
    } else {
      return;
    }
    agent.needs.hunger = Math.max(0, agent.needs.hunger - FOOD_RESTORE);
    agent.starvationTicks = 0;
    return;
  }

  const lifeStage = getLifeStage(agent.ageYears);
  const isDependent = lifeStage === "infant" || lifeStage === "child";
  if (isDependent && agent.needs.hunger >= NEED_THRESHOLD &&
      agent.inventory.food + agent.inventory.fish <= 0) {
    applySurvivalDamage(world, agent, emitted);
    agent.currentGoal = "wait";
    agent.destination = null;
    agent.plannedPath = [];
    return;
  }

  if (agent.needs.hunger >= NEED_THRESHOLD) {
    // Keep a valid food/fish claim while its owner is still travelling to it.
    // Clear unrelated work only when switching into meal seeking; a successful
    // communal-ration trip always supersedes and releases the old resource claim.
    if (agent.currentGoal !== "seek_food" && agent.currentGoal !== "seek_fish") {
      releaseAgentWorksites(world, agent.id);
    }
    if (collectSharedRation(world, agent, emitted)) {
      releaseAgentWorksites(world, agent.id);
      // Walking to communal food does not itself protect an inhabitant from starvation.
      // Damage is applied during the journey, then naturally stops once a ration is carried.
      applySurvivalDamage(world, agent, emitted);
      return;
    }
    if (!gatherMealUnit(world, agent, emitted)) {
      // A hungry inhabitant with no known meal source must search for one,
      // while still taking the normal starvation consequences during the trip.
      runSettlementScout(world, agent, emitted, true);
      applySurvivalDamage(world, agent, emitted);
      return;
    }
    if (applySurvivalDamage(world, agent, emitted)) return;
    return;
  }

  if (agent.needs.energy <= 20 ||
      ((agent.currentGoal === "rest" || agent.currentGoal === "sleep") &&
        agent.needs.energy < REST_RECOVERY_TARGET)) {
    releaseAgentWorksites(world, agent.id);
    const hasAssignedHome = Boolean(agent.homeId && world.buildings.some(building =>
      building.id === agent.homeId && building.status === "complete"
    ));
    if (hasAssignedHome && !sheltered) {
      agent.currentGoal = "sleep";
      const homeTarget = nearestShelterRestTarget(world, agent);
      if (homeTarget) {
        moveToward(world, agent, homeTarget);
        return;
      }
      // A blocked or unreachable assigned home does not send the inhabitant to
      // a different household's shelter. Recover outdoors until it is reachable.
      agent.currentGoal = "rest";
    } else {
      agent.currentGoal = sheltered ? "sleep" : "rest";
    }

    agent.destination = null;
    agent.plannedPath = [];
    const before = agent.needs.energy;
    const recovery = sheltered ? SHELTER_REST_RECOVERY : OUTDOOR_REST_RECOVERY;
    agent.needs.energy = Math.min(100, agent.needs.energy + recovery);
    if (agent.needs.energy > before) {
      emit(
        world,
        emitted,
        agent,
        sheltered ? "sleep" : "rest",
        sheltered
          ? `${agent.name} slept at their assigned home and recovered energy.`
          : `${agent.name} rested outdoors and slowly recovered energy.`
      );
    }
    return;
  }

  // Carried food and materials are physical goods and return to shared storage before new work.
  if (agent.inventory.food > 0 || agent.inventory.fish > 0) {
    deliverCarriedFood(world, agent, emitted);
    if (agent.currentGoal === "deliver_food") return;
  }
  if (agent.inventory.wood > 0 || agent.inventory.stone > 0) {
    deliverCarriedMaterials(world, agent, emitted);
    return;
  }

  if (agent.role === "builder") {
    const currentProject = world.buildings.find((building) => building.id === agent.buildingId);
    if (currentProject?.status === "under_construction") {
      workOnShelter(world, agent, currentProject, emitted);
      return;
    }
    if (currentProject?.status === "complete") {
      if (agent.householdId) assignHouseholdHome(world, agent.householdId, currentProject.id);
      else agent.homeId = currentProject.id;
      agent.buildingId = null;
      invalidateShelterMaterialTarget(world);
    } else if (agent.buildingId !== null) {
      agent.buildingId = null;
    }

    if (agent.homeId === null) {
      const abandonedProject = world.buildings.find((building) =>
        building.status === "under_construction" &&
        !world.agents.some((other) => other.alive && other.buildingId === building.id)
      );
      if (abandonedProject) {
        abandonedProject.builderId = agent.id;
        agent.buildingId = abandonedProject.id;
        workOnShelter(world, agent, abandonedProject, emitted);
        return;
      }

      if (hasShelterMaterials(world)) {
        if (!startShelter(world, agent, emitted)) {
          agent.currentGoal = "find_build_site";
          agent.destination = null;
          agent.plannedPath = [];
          runSettlementScout(world, agent, emitted);
        }
        return;
      }
    }
    runFlexibleWork(world, agent, emitted);
    return;
  }

  if (lifeStage !== "adult" && lifeStage !== "elder") {
    agent.currentGoal = "wait";
    agent.destination = null;
    agent.plannedPath = [];
    return;
  }

  if (agent.role === "farmer" && workOnFarm(world, agent, emitted)) return;

  runFlexibleWork(world, agent, emitted);
}

export function stepWorld(world: WorldState, ticks = 1): WorldEvent[] {
  if (!Number.isInteger(ticks) || ticks < 0) {
    throw new RangeError("Simulation steps must be a non-negative whole number.");
  }

  const emitted: WorldEvent[] = [];
  const random = createRandom(world.randomState);

  for (let index = 0; index < ticks; index += 1) {
    world.tick += 1;
    advanceAge(world, 1);
    processAdultHouseholdTransitions(world);

    if (world.tick > 0 && world.tick % TICKS_PER_SEASON === 0) {
      const season = getSeasonForTick(world.tick);
      emit(world, emitted, null, "season_changed",
        `The season has turned to ${season}. Crop growth conditions have changed.`);
    }

    const spoiledStock = spoilExpiredFood(world.stockpile, world.tick);
    if (spoiledStock.food > 0 || spoiledStock.fish > 0) {
      const details = [
        ...(spoiledStock.food > 0 ? [spoiledStock.food + " food"] : []),
        ...(spoiledStock.fish > 0 ? [spoiledStock.fish + " fish"] : [])
      ].join(" and ");
      emit(world, emitted, null, "stockpile_food_spoiled",
        details + " spoiled in the communal stockpile and had to be discarded.");
    }
    for (const agent of world.agents) {
      const spoiled = spoilExpiredFood(agent, world.tick);
      if (spoiled.food > 0 || spoiled.fish > 0) {
        const details = [
          ...(spoiled.food > 0 ? [spoiled.food + " food"] : []),
          ...(spoiled.fish > 0 ? [spoiled.fish + " fish"] : [])
        ].join(" and ");
        emit(world, emitted, agent, "food_spoiled",
          agent.name + " lost " + details + " after it spoiled while being carried.");
      }
    }
    reviewWorkforce(world, emitted);
    if (world.tick % JOB_REVIEW_INTERVAL_TICKS === 0) reconcileHouseholdHomes(world);
    const formedRelationships = updateRelationships(world);
    for (const relationship of formedRelationships) {
      const first = world.agents.find(agent => agent.id === relationship.firstAgentId);
      const second = world.agents.find(agent => agent.id === relationship.secondAgentId);
      if (first && second) {
        emit(world, emitted, first, "partner_formed",
          first.name + " and " + second.name + " have become partners after spending time together.");
      }
    }
    if (formedRelationships.length > 0) reconcileHouseholdHomes(world);
    reviewConceptions(world, emitted);
    advancePregnancies(world, emitted, 1);
    resolveNaturalDeaths(world, emitted);
    careForDependants(world, emitted);
    pruneWorksiteReservations(world);

    const recoveredRootPatches = advanceRootPatchRecovery(world);
    for (const patch of recoveredRootPatches) {
      emit(world, emitted, null, "roots_regrown",
        "A root plant at " + (patch.x + 1) + ", " + (patch.y + 1) + " has fully regrown and can be uprooted again.");
    }

    for (const resource of world.resources) {
      if (resource.quantity > 0 && resource.expiresAtTick !== undefined &&
          resource.expiresAtTick !== null && world.tick >= resource.expiresAtTick) {
        resource.quantity = 0;
        emit(world, emitted, null, "food_spoiled",
          "Food dropped on the ground spoiled before anyone recovered it.");
        continue;
      }

      // Root plants recover as a single mature patch, never as individually harvestable units.
      if (resource.kind === "roots") continue;

      if (
        resource.regrowEveryTicks === null ||
        resource.regrowEveryTicks <= 0 ||
        resource.quantity >= resource.maxQuantity
      ) {
        continue;
      }

      // Older saves and depleted test fixtures without a scheduled recovery
      // start a fresh interval; a patch never regrows immediately on load.
      if (resource.nextRegrowTick === undefined || resource.nextRegrowTick === null) {
        resource.nextRegrowTick = world.tick + resource.regrowEveryTicks;
        continue;
      }

      if (world.tick >= resource.nextRegrowTick) {
        const wasEmpty = resource.quantity === 0;
        const previousForestStage = resource.forestGrowthStage;
        resource.quantity = Math.min(resource.maxQuantity, resource.quantity + 1);
        resource.nextRegrowTick = resource.quantity < resource.maxQuantity
          ? world.tick + resource.regrowEveryTicks
          : null;
        if (resource.kind === "wood" && resource.forestRegrowth === true) {
          const matureAt = resource.maxQuantity <= 1 ? 1 : Math.max(2, Math.ceil(resource.maxQuantity * 0.6));
          if (resource.quantity >= matureAt) {
            resource.forestGrowthStage = "mature";
            if (previousForestStage !== "mature") {
              emit(world, emitted, null, "forest_regrown",
                "A cut forest stand has grown back enough to be harvested again.");
            }
          } else {
            resource.forestGrowthStage = "sapling";
            if (wasEmpty || previousForestStage === "clearcut") {
              emit(world, emitted, null, "forest_sapling",
                "A sapling has appeared in a harvested forest clearing; it is protected while it grows.");
            }
          }
        } else if (wasEmpty && resource.quantity > 0) {
          const resourceLabel = resource.kind === "wild_food" ? "wild food"
            : resource.kind === "fish" ? "local fish" : "stone";
          emit(world, emitted, null, "resource_regrown",
            `A ${resourceLabel} patch has begun to recover.`);
        }
      }
    }

    const farmAdvance = advanceFarmPlots(world);
    for (const plot of farmAdvance.newlyWithered) {
      emit(world, emitted, null, "crop_failed",
        `A crop at ${plot.x + 1}, ${plot.y + 1} withered after prolonged drought. Its seed was lost.`);
    }
    for (const plot of farmAdvance.newlyReady) {
      emit(world, emitted, null, "crop_ready", `A field at ${plot.x + 1}, ${plot.y + 1} is ready to harvest.`);
    }

    for (const agent of world.agents) {
      agent.lastMovementCost = undefined;
      stepAgent(world, agent, emitted);
    }

    if (world.tick % SOCIAL_KNOWLEDGE_INTERVAL_TICKS === 0) {
      const exchanges = exchangeNearbyMapKnowledge(world);
      const agentsById = new Map(world.agents.map((agent) => [agent.id, agent]));
      for (const exchange of exchanges) {
        const first = agentsById.get(exchange.firstAgentId);
        const second = agentsById.get(exchange.secondAgentId);
        if (!first || !second) continue;
        if (exchange.sharedTileCount > 0 || exchange.sharedMemoryCount > 0) {
          const details = [
            ...(exchange.sharedTileCount > 0 ? [`${exchange.sharedTileCount} map discoveries`] : []),
            ...(exchange.sharedMemoryCount > 0 ? [`${exchange.sharedMemoryCount} recent work experiences`] : [])
          ];
          const message = `${first.name} and ${second.name} compared notes, sharing ${details.join(" and ")}.`;
          const event = emit(world, emitted, first, "knowledge_shared", message);
          if (exchange.sharedMemoryCount > 0) {
            addAgentMemory(second, {
              id: `${event.id}-heard-by-${second.id}`, tick: world.tick,
              kind: "knowledge_shared", summary: message, x: second.x, y: second.y,
              sourceAgentId: first.id, sourceAgentName: first.name, learnedAtTick: world.tick
            });
          }
        }
        if (exchange.teacherId && exchange.learnerId && exchange.taughtSkill) {
          const teacher = agentsById.get(exchange.teacherId);
          const learner = agentsById.get(exchange.learnerId);
          if (teacher && learner) {
            const skillVerbs = {
              foraging: "forage",
              fishing: "fish",
              hauling: "haul materials",
              building: "build",
              farming: "farm"
            } as const;
            const lesson = `${teacher.name} showed ${learner.name} how to ${skillVerbs[exchange.taughtSkill]}; ${learner.name}'s ${exchange.taughtSkill} skill improved slightly.`;
            const event = emit(world, emitted, teacher, "skill_taught", lesson);
            addAgentMemory(learner, {
              id: `${event.id}-learned-by-${learner.id}`, tick: world.tick,
              kind: "skill_learned",
              summary: `${learner.name} learned how to ${skillVerbs[exchange.taughtSkill]} from ${teacher.name}.`,
              x: learner.x, y: learner.y,
              sourceAgentId: teacher.id, sourceAgentName: teacher.name, learnedAtTick: world.tick
            });
          }
        }
      }
    }
  }

  world.randomState = random.getState();
  return emitted;
}
