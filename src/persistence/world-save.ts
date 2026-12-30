import type { Agent, AgentMemory, AgentSkills, FarmPlot, GridPoint, ResourceNode, Tile, WorldState } from "../core/types";
import { MAX_AGENT_MEMORIES } from "../core/memory";
import { FISH_SHELF_LIFE_TICKS, FOOD_SHELF_LIFE_TICKS } from "../core/food";
import { CROP_GROWTH_TICKS } from "../core/farming";
import { getInitialReproductiveProfile } from "../core/relationships";
import { processAdultHouseholdTransitions, reconcileHouseholdHomes, repairLegacyHouseholdMemberships } from "../core/households";

export const WORLD_SAVE_FORMAT = "gloomd-world-save" as const;
export const WORLD_SAVE_VERSION = 12 as const;

export interface WorldSave {
  format: typeof WORLD_SAVE_FORMAT;
  schemaVersion: typeof WORLD_SAVE_VERSION;
  savedAt: number;
  startingPoint: GridPoint;
  world: WorldState;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isInteger(value: unknown): value is number {
  return Number.isSafeInteger(value);
}

function isPoint(value: unknown): value is GridPoint {
  return isRecord(value) && isInteger(value.x) && isInteger(value.y);
}

function isStockpileInventory(value: unknown): value is Record<string, unknown> {
  return isRecord(value) &&
    isInteger(value.wood) && value.wood >= 0 &&
    isInteger(value.stone) && value.stone >= 0 &&
    isInteger(value.food) && value.food >= 0 &&
    isInteger(value.fish) && value.fish >= 0;
}

function isFoodFreshness(value: unknown, inventory: Record<string, unknown>): boolean {
  if (value === undefined) return true;
  if (!isRecord(value)) return false;
  return (["food", "fish"] as const).every((kind) =>
    Array.isArray(value[kind]) &&
    value[kind].length === Math.max(0, Math.floor(Number(inventory[kind]) || 0)) &&
    value[kind].every((expiry) => isInteger(expiry) && expiry >= 0)
  );
}

function migrateFoodFreshness(holder: unknown, currentTick: number): void {
  if (!isRecord(holder) || !isRecord(holder.inventory)) return;
  const previous = isRecord(holder.foodFreshness) ? holder.foodFreshness : {};
  const next: { food: number[]; fish: number[] } = { food: [], fish: [] };
  for (const kind of ["food", "fish"] as const) {
    const life = kind === "food" ? FOOD_SHELF_LIFE_TICKS : FISH_SHELF_LIFE_TICKS;
    const count = Math.max(0, Math.floor(Number(holder.inventory[kind]) || 0));
    const stored = Array.isArray(previous[kind])
      ? previous[kind].filter((expiry): expiry is number => isInteger(expiry) && expiry >= 0)
      : [];
    while (stored.length < count) stored.push(currentTick + life);
    stored.sort((a, b) => a - b);
    next[kind] = stored.slice(0, count);
  }
  holder.foodFreshness = next;
}

function isTile(value: unknown): value is Tile {
  if (!isRecord(value)) return false;
  const terrain = ["water", "beach", "grassland", "forest", "hill", "mountain", "river"];
  return terrain.includes(String(value.terrain)) &&
    ["none", "ocean", "freshwater"].includes(String(value.waterKind)) &&
    isFiniteNumber(value.elevation) &&
    isFiniteNumber(value.moisture) &&
    typeof value.walkable === "boolean";
}

function isResource(value: unknown, width: number, height: number): value is ResourceNode {
  if (!isRecord(value)) return false;
  return typeof value.id === "string" &&
    ["wild_food", "fish", "wood", "stone", "roots"].includes(String(value.kind)) &&
    isInteger(value.x) && value.x >= 0 && value.x < width &&
    isInteger(value.y) && value.y >= 0 && value.y < height &&
    isInteger(value.quantity) && value.quantity >= 0 &&
    isInteger(value.maxQuantity) && value.maxQuantity >= value.quantity &&
    (value.regrowEveryTicks === null ||
      (isFiniteNumber(value.regrowEveryTicks) && value.regrowEveryTicks > 0)) &&
    (value.nextRegrowTick === undefined || value.nextRegrowTick === null ||
      (isInteger(value.nextRegrowTick) && value.nextRegrowTick >= 0)) &&
    (value.expiresAtTick === undefined || value.expiresAtTick === null ||
      (isInteger(value.expiresAtTick) && value.expiresAtTick >= 0)) &&
    (value.forestRegrowth === undefined || typeof value.forestRegrowth === "boolean") &&
    (value.forestGrowthStage === undefined ||
      ["clearcut", "sapling", "mature"].includes(String(value.forestGrowthStage))) &&
    (value.forestGrowthStage === undefined ||
      (value.kind === "wood" && value.forestRegrowth === true)) &&
    (value.kind === "roots"
      ? ["mature", "recovering"].includes(String(value.rootGrowthStage)) &&
        (value.rootGrowthStage !== "recovering" ||
          (value.quantity === 0 && isInteger(value.nextRegrowTick) && value.nextRegrowTick >= 0))
      : value.rootGrowthStage === undefined);
}

function isAgentMemory(value: unknown, width: number, height: number): value is AgentMemory {
  if (!isRecord(value)) return false;
  return typeof value.id === "string" && value.id.length > 0 && value.id.length <= 180 &&
    isInteger(value.tick) && value.tick >= 0 &&
    typeof value.kind === "string" && value.kind.length > 0 && value.kind.length <= 48 &&
    typeof value.summary === "string" && value.summary.length > 0 && value.summary.length <= 240 &&
    isInteger(value.x) && value.x >= 0 && value.x < width &&
    isInteger(value.y) && value.y >= 0 && value.y < height &&
    (value.sourceAgentId === undefined || (typeof value.sourceAgentId === "string" && value.sourceAgentId.length <= 128)) &&
    (value.sourceAgentName === undefined || (typeof value.sourceAgentName === "string" && value.sourceAgentName.length <= 128)) &&
    (value.learnedAtTick === undefined || (isInteger(value.learnedAtTick) && value.learnedAtTick >= 0));
}

function isAgent(value: unknown, width: number, height: number): value is Agent {
  if (!isRecord(value) || !isRecord(value.needs) || !isRecord(value.inventory) ||
      !isRecord(value.traits)) return false;

  const needs = value.needs;
  const inventory = value.inventory;
  const traits = value.traits;
  const skills = value.skills;
  const needNames = ["hunger", "thirst", "energy", "health"] as const;
  const inventoryNames = ["food", "fish", "wood", "stone"] as const;
  const traitNames = ["curiosity", "diligence", "sociability"] as const;
  const skillNames = ["foraging", "fishing", "hauling", "building", "farming"] as const;

  return typeof value.id === "string" &&
    typeof value.name === "string" &&
    isFiniteNumber(value.ageYears) && value.ageYears >= 0 &&
    isInteger(value.x) && value.x >= 0 && value.x < width &&
    isInteger(value.y) && value.y >= 0 && value.y < height &&
    needNames.every((name) => isFiniteNumber(needs[name]) && needs[name] >= 0 && needs[name] <= 100) &&
    inventoryNames.every((name) => isInteger(inventory[name]) && inventory[name] >= 0) &&
    isFoodFreshness(value.foodFreshness, inventory) &&
    traitNames.every((name) => isFiniteNumber(traits[name]) && traits[name] >= 0 && traits[name] <= 1) &&
    isRecord(skills) && skillNames.every((name) => isFiniteNumber(skills[name]) && skills[name] >= 0 && skills[name] <= 100) &&
    (value.memories === undefined ||
      (Array.isArray(value.memories) && value.memories.length <= MAX_AGENT_MEMORIES &&
        value.memories.every((memory) => isAgentMemory(memory, width, height)))) &&
    (value.roleChangedTick === undefined || (isInteger(value.roleChangedTick) && value.roleChangedTick >= 0)) &&
    ["forager", "fisher", "farmer", "hauler", "builder", "generalist"].includes(String(value.role)) &&
    typeof value.currentGoal === "string" &&
    isFiniteNumber(value.perceptionRadius) && value.perceptionRadius >= 0 &&
    (value.sightRadius === undefined || (isFiniteNumber(value.sightRadius) && value.sightRadius >= 0)) &&
    (value.destination === undefined || value.destination === null ||
      (isPoint(value.destination) && value.destination.x >= 0 && value.destination.x < width &&
        value.destination.y >= 0 && value.destination.y < height)) &&
    (value.plannedPath === undefined ||
      (Array.isArray(value.plannedPath) && value.plannedPath.every((point) =>
        isPoint(point) && point.x >= 0 && point.x < width && point.y >= 0 && point.y < height))) &&
    (value.exploredTiles === undefined ||
      (Array.isArray(value.exploredTiles) && value.exploredTiles.length <= width * height &&
        value.exploredTiles.every((index) => isInteger(index) && index >= 0 && index < width * height))) &&
    (value.explorationTarget === undefined || value.explorationTarget === null ||
      (isPoint(value.explorationTarget) && value.explorationTarget.x >= 0 && value.explorationTarget.x < width &&
        value.explorationTarget.y >= 0 && value.explorationTarget.y < height)) &&
    (value.explorationComplete === undefined || typeof value.explorationComplete === "boolean") &&
    (value.explorationRecordIndex === undefined ||
      (isInteger(value.explorationRecordIndex) && value.explorationRecordIndex >= -1 &&
        value.explorationRecordIndex < width * height)) &&
    (value.explorationPublishedCount === undefined ||
      (isInteger(value.explorationPublishedCount) && value.explorationPublishedCount >= 0 &&
        (!Array.isArray(value.exploredTiles) || value.explorationPublishedCount <= value.exploredTiles.length))) &&
    (value.explorationPhase === undefined ||
      ["idle", "outbound", "returning"].includes(String(value.explorationPhase))) &&
    (value.starvationTicks === undefined || (isInteger(value.starvationTicks) && value.starvationTicks >= 0)) &&
    (value.dehydrationTicks === undefined || (isInteger(value.dehydrationTicks) && value.dehydrationTicks >= 0)) &&
    (value.parentIds === undefined || (Array.isArray(value.parentIds) && value.parentIds.every(id => typeof id === "string"))) &&
    (value.childIds === undefined || (Array.isArray(value.childIds) && value.childIds.every(id => typeof id === "string"))) &&
    (value.partnerId === undefined || value.partnerId === null || typeof value.partnerId === "string") &&
    (value.householdId === undefined || value.householdId === null || typeof value.householdId === "string") &&
    (value.reproductiveProfile === undefined ||
      ["gestational", "fertilising", "none"].includes(String(value.reproductiveProfile))) &&
    (value.pregnancy === undefined || value.pregnancy === null ||
      (isRecord(value.pregnancy) && typeof value.pregnancy.partnerId === "string" &&
        isInteger(value.pregnancy.conceivedAtTick) && value.pregnancy.conceivedAtTick >= 0 &&
        isFiniteNumber(value.pregnancy.progressYears) && value.pregnancy.progressYears >= 0 &&
        value.pregnancy.progressYears <= 0.75)) &&
    (value.lastBirthTick === undefined || value.lastBirthTick === null ||
      (isInteger(value.lastBirthTick) && value.lastBirthTick >= 0)) &&
    (value.movementProgress === undefined ||
      (isFiniteNumber(value.movementProgress) && value.movementProgress >= 0 && value.movementProgress <= 3)) &&
    typeof value.alive === "boolean" &&
    (value.homeId === null || typeof value.homeId === "string") &&
    (value.buildingId === null || typeof value.buildingId === "string");
}

function isFarmPlot(value: unknown, width: number, height: number): value is FarmPlot {
  if (!isRecord(value)) return false;
  return typeof value.id === "string" &&
    isInteger(value.x) && value.x >= 0 && value.x < width &&
    isInteger(value.y) && value.y >= 0 && value.y < height &&
    ["prepared", "growing", "ready", "withered"].includes(String(value.stage)) &&
    isFiniteNumber(value.growthProgress) && value.growthProgress >= 0 && value.growthProgress <= CROP_GROWTH_TICKS &&
    isInteger(value.lastTendedTick) && value.lastTendedTick >= 0 &&
    (value.soilMoisture === undefined ||
      (isFiniteNumber(value.soilMoisture) && value.soilMoisture >= 0 && value.soilMoisture <= 1)) &&
    (value.dryStressTicks === undefined ||
      (isInteger(value.dryStressTicks) && value.dryStressTicks >= 0)) &&
    (value.soilFertility === undefined ||
      (isFiniteNumber(value.soilFertility) && value.soilFertility >= 0 && value.soilFertility <= 1)) &&
    (value.cropType === undefined || value.cropType === "grain" || value.cropType === "legume");
}

function isWorldState(value: unknown): value is WorldState {
  if (!isRecord(value)) return false;
  const width = value.width;
  const height = value.height;
  if (!isInteger(width) || !isInteger(height) ||
      width < 16 || height < 16 || width > 512 || height > 512 ||
      width * height > 65_536) return false;

  if (!Array.isArray(value.tiles) || value.tiles.length !== height ||
      !value.tiles.every((row) => Array.isArray(row) && row.length === width && row.every(isTile))) {
    return false;
  }

  if (!Array.isArray(value.resources) ||
      !value.resources.every((resource) => isResource(resource, width, height))) return false;

  if (!Array.isArray(value.agents) ||
      !value.agents.every((agent) => isAgent(agent, width, height))) return false;
  const knownAgentIds = new Set((value.agents as Agent[]).map(agent => agent.id));
  if (value.relationships !== undefined && (!Array.isArray(value.relationships) ||
      !value.relationships.every(relationship => isRecord(relationship) &&
        typeof relationship.id === "string" &&
        typeof relationship.firstAgentId === "string" && knownAgentIds.has(relationship.firstAgentId) &&
        typeof relationship.secondAgentId === "string" && knownAgentIds.has(relationship.secondAgentId) &&
        relationship.firstAgentId !== relationship.secondAgentId &&
        ["bond", "partner"].includes(String(relationship.kind)) &&
        isFiniteNumber(relationship.strength) && relationship.strength >= 0 && relationship.strength <= 100 &&
        isInteger(relationship.formedAtTick) && relationship.formedAtTick >= 0 &&
        isInteger(relationship.lastContactTick) && relationship.lastContactTick >= relationship.formedAtTick
      ))) return false;
  if (value.households !== undefined && (!Array.isArray(value.households) ||
      !value.households.every(household => isRecord(household) &&
        typeof household.id === "string" &&
        Array.isArray(household.memberIds) && household.memberIds.every(id => typeof id === "string" && knownAgentIds.has(id)) &&
        Array.isArray(household.guardianIds) && household.guardianIds.every(id => typeof id === "string" && knownAgentIds.has(id)) &&
        (household.homeBuildingId === null || typeof household.homeBuildingId === "string")
      ))) return false;
  if (value.farmPlots !== undefined &&
      (!Array.isArray(value.farmPlots) || !value.farmPlots.every((plot) => isFarmPlot(plot, width, height)))) return false;
  if (value.farmSeedBank !== undefined &&
      (!isInteger(value.farmSeedBank) || value.farmSeedBank < 0 || value.farmSeedBank > 24)) return false;
  if (value.exploredTiles !== undefined &&
      (!Array.isArray(value.exploredTiles) || value.exploredTiles.length > width * height ||
        !value.exploredTiles.every((index) => isInteger(index) && index >= 0 && index < width * height))) return false;

  if (!Array.isArray(value.buildings) || !value.buildings.every((building) => {
    if (!isRecord(building)) return false;
    return typeof building.id === "string" &&
      building.kind === "shelter" &&
      isInteger(building.x) && building.x >= 0 && building.x < width &&
      isInteger(building.y) && building.y >= 0 && building.y < height &&
      ["under_construction", "complete"].includes(String(building.status)) &&
      isFiniteNumber(building.workDone) && building.workDone >= 0 &&
      isFiniteNumber(building.workRequired) && building.workRequired > 0 &&
      typeof building.builderId === "string" &&
      (building.capacity === undefined || (isInteger(building.capacity) && building.capacity >= 0)) &&
      (building.dependentCapacity === undefined ||
        (isInteger(building.dependentCapacity) && building.dependentCapacity >= 0));
  })) return false;

  if (!isRecord(value.stockpile) ||
      typeof value.stockpile.id !== "string" ||
      !isInteger(value.stockpile.x) || value.stockpile.x < 0 || value.stockpile.x >= width ||
      !isInteger(value.stockpile.y) || value.stockpile.y < 0 || value.stockpile.y >= height ||
      !isStockpileInventory(value.stockpile.inventory) ||
      !isFoodFreshness(value.stockpile.foodFreshness, value.stockpile.inventory) ||
      !isFiniteNumber(value.stockpile.capacityPerResource) ||
      value.stockpile.capacityPerResource <= 0) return false;

  if (!isInteger(value.seed) || !isInteger(value.randomState) ||
      !isInteger(value.tick) || value.tick < 0 ||
      (value.lifeCycleRate !== 0.5 && value.lifeCycleRate !== 1 &&
        value.lifeCycleRate !== 2 && value.lifeCycleRate !== 4)) return false;

  if (!Array.isArray(value.events) || !value.events.every((event) => {
    if (!isRecord(event)) return false;
    return typeof event.id === "string" &&
      isInteger(event.tick) && event.tick >= 0 &&
      (event.agentId === null || typeof event.agentId === "string") &&
      typeof event.kind === "string" &&
      typeof event.message === "string";
  })) return false;

  return true;
}

function cloneWorld(world: WorldState): WorldState {
  const snapshot = JSON.parse(JSON.stringify(world)) as WorldState;
  // Worksite reservations and rendered movement costs are transient.
  delete snapshot.workReservations;
  for (const agent of snapshot.agents) delete agent.lastMovementCost;
  return snapshot;
}

export function createWorldSave(
  world: WorldState,
  startingPoint: GridPoint,
  savedAt = Date.now()
): WorldSave {
  if (!isFiniteNumber(savedAt) || savedAt < 0) {
    throw new RangeError("Save timestamp must be a non-negative finite number.");
  }
  if (!isPoint(startingPoint) ||
      startingPoint.x < 0 || startingPoint.x >= world.width ||
      startingPoint.y < 0 || startingPoint.y >= world.height ||
      !world.tiles[startingPoint.y]?.[startingPoint.x]?.walkable) {
    throw new RangeError("The starting point must be a walkable tile inside the world.");
  }

  const snapshot = cloneWorld(world);
  if (!isWorldState(snapshot)) {
    throw new TypeError("The current world contains invalid state and cannot be saved.");
  }

  return {
    format: WORLD_SAVE_FORMAT,
    schemaVersion: WORLD_SAVE_VERSION,
    savedAt,
    startingPoint: { ...startingPoint },
    world: snapshot
  };
}

export function serializeWorldSave(save: WorldSave): string {
  return JSON.stringify(save);
}

function migrateWorldSave(parsed: unknown): unknown {
  // Version-one saves created before fish and shared meals used smaller
  // inventories. Add zero-valued fields without changing their world state.
  const migrated = JSON.parse(JSON.stringify(parsed)) as unknown;
  if (!isRecord(migrated) || !isRecord(migrated.world)) return migrated;
  const sourceVersion = migrated.schemaVersion;
  if (typeof sourceVersion === "number" && sourceVersion < 12 && Array.isArray(migrated.world.buildings)) {
    for (const building of migrated.world.buildings) {
      if (!isRecord(building) || building.kind !== "shelter") continue;
      building.capacity = 2;
      building.dependentCapacity = 1;
    }
    // Old five-person assignments cannot be trusted under the new two-slot
    // model. Preserve family links, then let the shared allocator re-house
    // complete families after validation.
    if (Array.isArray(migrated.world.agents)) {
      for (const agent of migrated.world.agents) if (isRecord(agent)) agent.homeId = null;
    }
    if (Array.isArray(migrated.world.households)) {
      for (const household of migrated.world.households) {
        if (isRecord(household)) household.homeBuildingId = null;
      }
    }
  }
  if (migrated.world.lifeCycleRate !== 0.5 && migrated.world.lifeCycleRate !== 1 &&
      migrated.world.lifeCycleRate !== 2 && migrated.world.lifeCycleRate !== 4) {
    migrated.world.lifeCycleRate = 1;
  }

  if (!Array.isArray(migrated.world.farmPlots)) migrated.world.farmPlots = [];
  if (!isInteger(migrated.world.farmSeedBank) || migrated.world.farmSeedBank < 0) migrated.world.farmSeedBank = 6;
  if (!Array.isArray(migrated.world.exploredTiles)) migrated.world.exploredTiles = [];
  if (!Array.isArray(migrated.world.relationships)) migrated.world.relationships = [];
  if (!Array.isArray(migrated.world.households)) migrated.world.households = [];


  // Older saves did not track local field moisture or cumulative drought stress.
  if (Array.isArray(migrated.world.farmPlots) && Array.isArray(migrated.world.tiles)) {
    for (const plot of migrated.world.farmPlots) {
      if (!isRecord(plot)) continue;
      const row = Number.isInteger(plot.y) && Array.isArray(migrated.world.tiles[plot.y as number])
        ? migrated.world.tiles[plot.y as number] as unknown[]
        : [];
      const tile = Number.isInteger(plot.x) ? row[plot.x as number] : undefined;
      if (!isFiniteNumber(plot.soilMoisture)) {
        plot.soilMoisture = isRecord(tile) && isFiniteNumber(tile.moisture) ? tile.moisture : 0.4;
      }
      if (!isInteger(plot.dryStressTicks) || plot.dryStressTicks < 0) plot.dryStressTicks = 0;
      if (!isFiniteNumber(plot.soilFertility) || plot.soilFertility < 0 || plot.soilFertility > 1) {
        plot.soilFertility = 1;
      }
      if ((plot.stage === "growing" || plot.stage === "ready") &&
          plot.cropType !== "grain" && plot.cropType !== "legume") {
        plot.cropType = "grain";
      }
    }
  }

  // Version-one and version-two worlds stored timber quantities but not the forest recovery stage.
  if (Array.isArray(migrated.world.resources) && Array.isArray(migrated.world.tiles)) {
    for (const resource of migrated.world.resources) {
      if (!isRecord(resource) || resource.kind !== "wood") continue;
      const y = resource.y;
      const x = resource.x;
      const row = Number.isInteger(y) && Array.isArray(migrated.world.tiles[y as number])
        ? migrated.world.tiles[y as number] as unknown[]
        : [];
      const tile = Number.isInteger(x) ? row[x as number] : undefined;
      if (resource.forestRegrowth === undefined) {
        resource.forestRegrowth = isRecord(tile) && tile.terrain === "forest";
      }
      if (resource.forestRegrowth === true) {
        if (!["clearcut", "sapling", "mature"].includes(String(resource.forestGrowthStage))) {
          resource.forestGrowthStage =
            typeof resource.quantity === "number" && resource.quantity <= 0 ? "clearcut" : "mature";
        }
      } else {
        delete resource.forestGrowthStage;
      }
    }
  }

  const stockpile = migrated.world.stockpile;
  const currentTick = isInteger(migrated.world.tick) ? migrated.world.tick : 0;
  if (isRecord(stockpile) && isRecord(stockpile.inventory)) {
    if (stockpile.inventory.food === undefined) stockpile.inventory.food = 0;
    if (stockpile.inventory.fish === undefined) stockpile.inventory.fish = 0;
    migrateFoodFreshness(stockpile, currentTick);
  }

  if (Array.isArray(migrated.world.agents)) {
    for (const agent of migrated.world.agents) {
      if (!isRecord(agent) || !isRecord(agent.inventory)) continue;
      const validAgentIds = new Set((migrated.world.agents as unknown[]).filter(isRecord)
        .map(candidate => typeof candidate.id === "string" ? candidate.id : "")
        .filter(Boolean));
      const parentIds: unknown[] = Array.isArray(agent.parentIds) ? agent.parentIds : [];
      const childIds: unknown[] = Array.isArray(agent.childIds) ? agent.childIds : [];
      agent.parentIds = parentIds.filter((id: unknown): id is string =>
        typeof id === "string" && validAgentIds.has(id)
      );
      agent.childIds = childIds.filter((id: unknown): id is string =>
        typeof id === "string" && validAgentIds.has(id)
      );
      if (agent.partnerId !== null && (typeof agent.partnerId !== "string" || !validAgentIds.has(agent.partnerId))) {
        agent.partnerId = null;
      }
      if (agent.householdId !== null && typeof agent.householdId !== "string") agent.householdId = null;
      if (!["gestational", "fertilising", "none"].includes(String(agent.reproductiveProfile))) {
        agent.reproductiveProfile = getInitialReproductiveProfile(
          isInteger(migrated.world.seed) ? migrated.world.seed : 1,
          typeof agent.id === "string" ? agent.id : "legacy-agent"
        );
      }
      if (agent.pregnancy !== null && (!isRecord(agent.pregnancy) ||
          typeof agent.pregnancy.partnerId !== "string" ||
          !validAgentIds.has(agent.pregnancy.partnerId) ||
          !isInteger(agent.pregnancy.conceivedAtTick) || agent.pregnancy.conceivedAtTick < 0 ||
          !isFiniteNumber(agent.pregnancy.progressYears) || agent.pregnancy.progressYears < 0 ||
          agent.pregnancy.progressYears > 0.75)) agent.pregnancy = null;
      if (agent.lastBirthTick !== null && (!isInteger(agent.lastBirthTick) || agent.lastBirthTick < 0)) {
        agent.lastBirthTick = null;
      }
      if (agent.inventory.fish === undefined) agent.inventory.fish = 0;
      if (!Array.isArray(agent.memories)) agent.memories = [];
      if (isRecord(agent.skills) && agent.skills.farming === undefined) agent.skills.farming = 0;
      if (!isRecord(agent.skills)) {
        const skills: AgentSkills = { foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 0 };
        const roleSkill: keyof AgentSkills | undefined = agent.role === "forager"
          ? "foraging"
          : agent.role === "fisher"
            ? "fishing"
            : agent.role === "hauler"
              ? "hauling"
              : agent.role === "builder"
                ? "building"
                : agent.role === "farmer"
                  ? "farming"
                  : undefined;
        if (roleSkill) skills[roleSkill] = 18;
        agent.skills = skills;
      }
      const exploredTileList = Array.isArray(agent.exploredTiles) ? agent.exploredTiles : [];
      if (!Array.isArray(agent.exploredTiles)) agent.exploredTiles = exploredTileList;
      if (agent.explorationTarget === undefined) agent.explorationTarget = null;
      if (typeof agent.explorationComplete !== "boolean") agent.explorationComplete = false;
      if (!isInteger(agent.explorationRecordIndex) || agent.explorationRecordIndex < -1) {
        agent.explorationRecordIndex = -1;
      }
      if (!isInteger(agent.explorationPublishedCount) || agent.explorationPublishedCount < 0) {
        // Version-one exploration was already shared immediately.
        agent.explorationPublishedCount = sourceVersion === 1 ? exploredTileList.length : 0;
      }
      if (!["idle", "outbound", "returning"].includes(String(agent.explorationPhase))) {
        agent.explorationPhase = "idle";
      }
      if (!isInteger(agent.roleChangedTick) || agent.roleChangedTick < 0) agent.roleChangedTick = 0;
      if (!isFiniteNumber(agent.movementProgress) ||
          agent.movementProgress < 0 || agent.movementProgress > 3) agent.movementProgress = 0;
      delete agent.lastMovementCost;
      migrateFoodFreshness(agent, currentTick);
    }
  }

  delete migrated.world.workReservations;
  migrated.schemaVersion = WORLD_SAVE_VERSION;
  return migrated;
}

export function parseWorldSave(serialized: string): WorldSave {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized) as unknown;
  } catch {
    throw new TypeError("The selected save file is not valid JSON.");
  }

  if (!isRecord(parsed) || parsed.format !== WORLD_SAVE_FORMAT) {
    throw new TypeError("This file is not a GLOOMD world save.");
  }
  if (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2 &&
      parsed.schemaVersion !== 3 && parsed.schemaVersion !== 4 &&
      parsed.schemaVersion !== 5 && parsed.schemaVersion !== 6 &&
      parsed.schemaVersion !== 7 && parsed.schemaVersion !== 8 &&
      parsed.schemaVersion !== 9 && parsed.schemaVersion !== 10 &&
      parsed.schemaVersion !== 11 && parsed.schemaVersion !== WORLD_SAVE_VERSION) {
    throw new Error(`Unsupported GLOOMD save version: ${String(parsed.schemaVersion)}.`);
  }

  parsed = migrateWorldSave(parsed);
  if (!isRecord(parsed) ||
      !isFiniteNumber(parsed.savedAt) || parsed.savedAt < 0 ||
      !isPoint(parsed.startingPoint) || !isWorldState(parsed.world)) {
    throw new TypeError("The GLOOMD save is incomplete or contains invalid world data.");
  }

  const world = parsed.world;
  repairLegacyHouseholdMemberships(world);
  processAdultHouseholdTransitions(world);
  reconcileHouseholdHomes(world);
  const start = parsed.startingPoint;
  if (
    start.x < 0 || start.x >= world.width ||
    start.y < 0 || start.y >= world.height ||
    !world.tiles[start.y]?.[start.x]?.walkable
  ) {
    throw new TypeError("The saved starting point is not a walkable tile inside the world.");
  }

  return parsed as unknown as WorldSave;
}
