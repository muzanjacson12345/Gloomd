export type TerrainType =
  | "water"
  | "beach"
  | "grassland"
  | "forest"
  | "hill"
  | "mountain"
  | "river";

export type WaterKind = "none" | "ocean" | "freshwater";

export type ResourceKind = "wild_food" | "fish" | "wood" | "stone" | "roots";

export type AgentRole = "forager" | "fisher" | "farmer" | "hauler" | "builder" | "generalist";

export type BuildingStatus = "under_construction" | "complete";

export type BuildingMaterial = "wood" | "stone";

export type LifeCycleRate = 0.5 | 1 | 2 | 4;
export type LifeStage = "infant" | "child" | "adolescent" | "adult" | "elder";
export type ReproductiveProfile = "gestational" | "fertilising" | "none";

export type StoredFoodKind = "food" | "fish";

export interface AgentSkills {
  foraging: number;
  fishing: number;
  hauling: number;
  building: number;
  farming: number;
}
export interface MaterialBundle {
  wood: number;
  stone: number;
}

export interface StockpileInventory extends MaterialBundle {
  food: number;
  fish: number;
}

export interface FoodFreshness {
  /** Absolute world ticks when each carried/stored meal becomes spoiled. */
  food: number[];
  fish: number[];
}

export interface Stockpile {
  id: string;
  x: number;
  y: number;
  inventory: StockpileInventory;
  foodFreshness?: FoodFreshness;
  capacityPerResource: number;
}

export type FarmPlotStage = "prepared" | "growing" | "ready" | "withered";

export type WorkReservationKind = "resource" | "farm_plot" | "farm_site";

export interface WorkReservation {
  id: string;
  agentId: string;
  kind: WorkReservationKind;
  targetId: string;
  x: number;
  y: number;
  reason?: string;
  priority?: number;
  requestedUnits?: number;
  /** Transient progress; work reservations are never persisted in world saves. */
  workProgressTicks?: number;
  workRequiredTicks?: number;
}

export type FarmCropType = "grain" | "legume";

export interface FarmPlot {
  id: string;
  x: number;
  y: number;
  stage: FarmPlotStage;
  growthProgress: number;
  lastTendedTick: number;
  /** Local soil moisture evolves independently of base terrain moisture. */
  soilMoisture?: number;
  /** Consecutive dry world ticks; prolonged drought destroys the planted seed. */
  dryStressTicks?: number;
  /** Soil nutrients, 0 (exhausted) to 1 (fully fertile); recovers while fallow. */
  soilFertility?: number;
  /** The crop growing or ready to harvest; absent on a prepared/fallow field. */
  cropType?: FarmCropType;
}

export interface Building {
  id: string;
  /** Maximum adults who can live in this shelter; v12 default is two. */
  capacity?: number;
  /** Maximum dependent children/adolescents; v12 default is one. */
  dependentCapacity?: number;
  kind: "shelter";
  x: number;
  y: number;
  status: BuildingStatus;
  workDone: number;
  workRequired: number;
  builderId: string;
}

export type AgentGoal =
  | "seek_food"
  | "seek_fish"
  | "fish"
  | "gather"
  | "eat"
  | "seek_water"
  | "drink"
  | "rest"
  | "sleep"
  | "explore"
  | "gather_wood"
  | "gather_stone"
  | "deliver_resources"
  | "deliver_food"
  | "seek_shared_food"
  | "collect_ration"
  | "search_resources"
  | "wait_for_materials"
  | "find_build_site"
  | "build_shelter"
  | "prepare_field"
  | "plant_crop"
  | "tend_crop"
  | "harvest_crop"
  | "clear_failed_field"
  | "wait_for_crops"
  | "wait";

export interface GridPoint {
  x: number;
  y: number;
}

export interface Tile {
  terrain: TerrainType;
  elevation: number;
  moisture: number;
  waterKind: WaterKind;
  walkable: boolean;
}

export interface ResourceNode {
  id: string;
  kind: ResourceKind;
  x: number;
  y: number;
  quantity: number;
  maxQuantity: number;
  regrowEveryTicks: number | null;
  /** Next local recovery time; null means no recovery is currently scheduled. */
  nextRegrowTick?: number | null;
  /** Dropped food can spoil at its original carrying expiry time. */
  expiresAtTick?: number | null;
  /** True when this wood node represents a living forest stand rather than fallback timber. */
  forestRegrowth?: boolean;
  /** A cut stand stays protected as a sapling until enough biomass has returned. */
  forestGrowthStage?: "clearcut" | "sapling" | "mature";
  /** Edible roots can be uprooted once; the whole patch remains dormant while it regrows. */
  rootGrowthStage?: "mature" | "recovering";
}

export interface AgentMemory {
  id: string;
  tick: number;
  kind: string;
  summary: string;
  x: number;
  y: number;
  sourceAgentId?: string;
  sourceAgentName?: string;
  learnedAtTick?: number;
}

export interface Agent {
  /** Internal reproductive capability; never shown as a visual gender/job marker. */
  reproductiveProfile?: ReproductiveProfile;
  parentIds?: string[];
  childIds?: string[];
  partnerId?: string | null;
  householdId?: string | null;
  pregnancy?: PregnancyState | null;
  lastBirthTick?: number | null;
  id: string;
  name: string;
  ageYears: number;
  x: number;
  y: number;
  traits: {
    curiosity: number;
    diligence: number;
    sociability: number;
  };
  needs: {
    hunger: number;
    thirst: number;
    energy: number;
    health: number;
  };
  inventory: {
    food: number;
    fish: number;
    wood: number;
    stone: number;
  };
  /** Per-unit freshness timers follow food as it is carried, stored and eaten. */
  foodFreshness?: FoodFreshness;
  role: AgentRole;
  /** A small, persistent personal history of meaningful actions and heard experiences. */
  memories?: AgentMemory[];
  /** Learned work skills; absent only in legacy or hand-built test agents. */
  skills?: AgentSkills;
  /** World tick at which this agent last changed its ordinary work role. */
  roleChangedTick?: number;
  currentGoal: AgentGoal;
  perceptionRadius: number;
  /** Visual line-of-sight radius; separate from resource-search perception. */
  sightRadius?: number;
  /** Current best-known walk destination, used only for observation overlays. */
  destination?: GridPoint | null;
  /** Remaining grid route to destination, kept aligned with the latest decision. */
  plannedPath?: GridPoint[];
  /** Fractional movement work banked toward the next authoritative grid step. */
  movementProgress?: number;
  /** Transient last-step travel cost for animation timing; never saved. */
  lastMovementCost?: number;
  /** Tile indexes this inhabitant has discovered or learned from another inhabitant. */
  exploredTiles?: number[];
  /** Current frontier tile chosen for purposeful exploration. */
  explorationTarget?: GridPoint | null;
  /** True after every reachable tile has been discovered. */
  explorationComplete?: boolean;
  /** Last tile index whose line-of-sight area was added to memory. */
  explorationRecordIndex?: number;
  /** Number of personal discoveries already published to settlement knowledge. */
  explorationPublishedCount?: number;
  /** Only the settlement scout uses outbound/returning expedition states. */
  explorationPhase?: "idle" | "outbound" | "returning";
  /** Consecutive simulated minutes with critical hunger or dehydration. */
  starvationTicks?: number;
  dehydrationTicks?: number;
  alive: boolean;
  homeId: string | null;
  buildingId: string | null;
}

export interface WorldEvent {
  id: string;
  tick: number;
  agentId: string | null;
  kind: string;
  message: string;
}

export interface PregnancyState {
  partnerId: string;
  conceivedAtTick: number;
  progressYears: number;
}

export interface SocialRelationship {
  id: string;
  firstAgentId: string;
  secondAgentId: string;
  kind: "bond" | "partner";
  strength: number;
  formedAtTick: number;
  lastContactTick: number;
}

export interface Household {
  id: string;
  memberIds: string[];
  guardianIds: string[];
  homeBuildingId: string | null;
}

export interface WorldState {
  seed: number;
  randomState: number;
  width: number;
  height: number;
  tiles: Tile[][];
  resources: ResourceNode[];
  stockpile: Stockpile;
  buildings: Building[];
  agents: Agent[];
  tick: number;
  /** Separate age/pregnancy/child-growth clock; defaults to 1× for new and migrated worlds. */
  lifeCycleRate?: LifeCycleRate;
  relationships?: SocialRelationship[];
  households?: Household[];
  events: WorldEvent[];
  farmPlots?: FarmPlot[];
  farmSeedBank?: number;
  /** Settlement-wide map knowledge shared by all inhabitants. */
  exploredTiles?: number[];
  /** Transient claims on work targets; deliberately excluded from saved worlds. */
  workReservations?: WorkReservation[];
}

export interface WorldOptions {
  width?: number;
  height?: number;
  waterCoverage?: number;
  /** Scales the density and quantity of generated resource patches (0.15–1). */
  resourceAbundance?: number;
}

export interface RandomSource {
  next(): number;
  int(min: number, max: number): number;
}

export interface StatefulRandomSource extends RandomSource {
  getState(): number;
}
