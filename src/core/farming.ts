import type { FarmCropType, FarmPlot, GridPoint, WorldState } from "./types";
import { getSeasonForTick, getSeasonGrowthMultiplier } from "./calendar";

export const INITIAL_FARM_SEEDS = 6;
export const MAX_FARM_SEEDS = 24;
export const MAX_FARM_PLOTS = 8;
export const CROP_GROWTH_TICKS = 8_640;
export const CROP_FOOD_YIELD = 4;
export const FARM_TEND_INTERVAL_TICKS = 90;
export const FARM_TEND_GROWTH_BONUS = 24;
export const FARM_CROP_DROUGHT_TICKS = 720;
export const FARM_SOIL_FERTILITY_PLANTING_THRESHOLD = 0.2;
export const FARM_SOIL_FERTILITY_LOSS_PER_HARVEST = 0.22;
export const FARM_LEGUME_FERTILITY_GAIN_PER_HARVEST = 0.12;
export const FARM_LEGUME_SELECTION_THRESHOLD = 0.6;
const SOIL_DROUGHT_THRESHOLD = 0.12;
const FRESHWATER_RECHARGE_PER_NEIGHBOR = 0.00002;

export function getFarmPlots(world: WorldState): FarmPlot[] {
  if (!world.farmPlots) world.farmPlots = [];
  return world.farmPlots;
}

export function getFarmSeedBank(world: WorldState): number {
  if (!Number.isFinite(world.farmSeedBank) || (world.farmSeedBank ?? 0) < 0) {
    world.farmSeedBank = 0;
  }
  return world.farmSeedBank ?? 0;
}

export function canPrepareFarmPlot(world: WorldState, point: GridPoint, workingAgentId?: string): boolean {
  if (!Number.isInteger(point.x) || !Number.isInteger(point.y) ||
      point.x < 0 || point.y < 0 || point.x >= world.width || point.y >= world.height) return false;
  const tile = world.tiles[point.y]?.[point.x];
  if (!tile?.walkable || tile.terrain !== "grassland" || tile.moisture < 0.25) return false;
  if (world.stockpile.x === point.x && world.stockpile.y === point.y) return false;
  if (world.buildings.some((b) => b.x === point.x && b.y === point.y)) return false;
  if (world.resources.some((r) => r.quantity > 0 && r.x === point.x && r.y === point.y)) return false;
  if (getFarmPlots(world).some((p) => p.x === point.x && p.y === point.y)) return false;
  if (world.agents.some((a) => a.alive && a.id !== workingAgentId && a.x === point.x && a.y === point.y)) return false;
  return true;
}

export function prepareFarmPlot(world: WorldState, point: GridPoint, workingAgentId?: string): FarmPlot | null {
  if (!canPrepareFarmPlot(world, point, workingAgentId)) return null;
  const plot: FarmPlot = {
    id: `farm-${point.x}-${point.y}-${world.tick}`,
    x: point.x,
    y: point.y,
    stage: "prepared",
    growthProgress: 0,
    lastTendedTick: world.tick,
    soilMoisture: Math.max(0, Math.min(1, world.tiles[point.y]?.[point.x]?.moisture ?? 0.4)),
    dryStressTicks: 0,
    soilFertility: 1
  };
  getFarmPlots(world).push(plot);
  return plot;
}

export function plantFarmPlot(
  world: WorldState,
  plotId: string,
  cropType: FarmCropType = "grain"
): boolean {
  const plot = getFarmPlots(world).find((p) => p.id === plotId);
  if (!plot || plot.stage !== "prepared" || getFarmSeedBank(world) < 1 ||
      (plot.soilMoisture ?? world.tiles[plot.y]?.[plot.x]?.moisture ?? 0.4) < 0.25 ||
      (plot.soilFertility ?? 1) < FARM_SOIL_FERTILITY_PLANTING_THRESHOLD) return false;
  world.farmSeedBank = getFarmSeedBank(world) - 1;
  plot.stage = "growing";
  plot.cropType = cropType;
  plot.growthProgress = 0;
  plot.lastTendedTick = world.tick;
  return true;
}

export interface FarmAdvanceResult {
  newlyReady: FarmPlot[];
  newlyWithered: FarmPlot[];
}

function adjacentFreshwaterCount(world: WorldState, plot: FarmPlot): number {
  return [
    world.tiles[plot.y - 1]?.[plot.x],
    world.tiles[plot.y + 1]?.[plot.x],
    world.tiles[plot.y]?.[plot.x - 1],
    world.tiles[plot.y]?.[plot.x + 1]
  ].filter((tile) => tile?.waterKind === "freshwater").length;
}

function seasonalSoilWaterChange(season: ReturnType<typeof getSeasonForTick>): number {
  switch (season) {
    case "spring": return 0.000025;
    case "summer": return -0.000035;
    case "autumn": return 0.000018;
    case "winter": return -0.000008;
  }
}

function seasonalFertilityRecovery(season: ReturnType<typeof getSeasonForTick>): number {
  switch (season) {
    case "spring": return 0.000035;
    case "summer": return 0.000012;
    case "autumn": return 0.000025;
    case "winter": return 0.000008;
  }
}

export function getFarmHarvestYield(plot: FarmPlot): number {
  const fertility = Math.max(0, Math.min(1, plot.soilFertility ?? 1));
  const baseYield = plot.cropType === "legume" ? 3 : CROP_FOOD_YIELD;
  return Math.max(1, Math.round(baseYield * fertility));
}

export function advanceFarmPlots(world: WorldState): FarmAdvanceResult {
  const newlyReady: FarmPlot[] = [];
  const newlyWithered: FarmPlot[] = [];
  const season = getSeasonForTick(world.tick);

  for (const plot of getFarmPlots(world)) {
    if (plot.stage !== "growing" && plot.stage !== "prepared") continue;

    const tile = world.tiles[plot.y]?.[plot.x];
    const freshwaterNeighbours = adjacentFreshwaterCount(world, plot);
    const startingMoisture = Math.max(0, Math.min(
      1,
      plot.soilMoisture ?? tile?.moisture ?? 0.4
    ));
    const moistureChange = seasonalSoilWaterChange(season) +
      freshwaterNeighbours * FRESHWATER_RECHARGE_PER_NEIGHBOR;
    const moisture = Math.max(0, Math.min(1, startingMoisture + moistureChange));
    plot.soilMoisture = moisture;

    // Prepared ground can recover between failed planting attempts.
    if (plot.stage === "prepared") {
      plot.dryStressTicks = 0;
      const fertility = Math.max(0, Math.min(1, plot.soilFertility ?? 1));
      plot.soilFertility = Math.min(1, fertility + seasonalFertilityRecovery(season));
      continue;
    }

    const previousDryStress = Math.max(0, Math.floor(plot.dryStressTicks ?? 0));
    plot.dryStressTicks = moisture < SOIL_DROUGHT_THRESHOLD && freshwaterNeighbours === 0
      ? previousDryStress + 1
      : Math.max(0, previousDryStress - 2);

    if (plot.dryStressTicks >= FARM_CROP_DROUGHT_TICKS) {
      plot.stage = "withered";
      plot.growthProgress = 0;
      newlyWithered.push(plot);
      continue;
    }

    const seasonalGrowth = getSeasonGrowthMultiplier(season);
    const drySummerPenalty = season === "summer" && moisture < 0.3 ? 0.65 : 1;
    const moistureGrowth = 0.65 + moisture * 0.7;
    const fertility = Math.max(0, Math.min(1, plot.soilFertility ?? 1));
    const fertilityGrowth = 0.65 + fertility * 0.35;
    const cropGrowthFactor = plot.cropType === "legume" ? 0.92 : 1;
    plot.growthProgress = Math.min(
      CROP_GROWTH_TICKS,
      plot.growthProgress + moistureGrowth * seasonalGrowth * drySummerPenalty * fertilityGrowth * cropGrowthFactor
    );
    if (plot.growthProgress >= CROP_GROWTH_TICKS) {
      plot.stage = "ready";
      newlyReady.push(plot);
    }
  }

  return { newlyReady, newlyWithered };
}

export function clearWitheredFarmPlot(world: WorldState, plotId: string): boolean {
  const plot = getFarmPlots(world).find((candidate) => candidate.id === plotId);
  if (!plot || plot.stage !== "withered") return false;
  plot.stage = "prepared";
  plot.growthProgress = 0;
  plot.dryStressTicks = 0;
  delete plot.cropType;
  plot.lastTendedTick = world.tick;
  return true;
}

export function tendFarmPlot(world: WorldState, plotId: string): boolean {
  const plot = getFarmPlots(world).find((p) => p.id === plotId);
  if (!plot || plot.stage !== "growing" ||
      world.tick - plot.lastTendedTick < FARM_TEND_INTERVAL_TICKS) return false;
  plot.lastTendedTick = world.tick;
  plot.growthProgress = Math.min(CROP_GROWTH_TICKS, plot.growthProgress + FARM_TEND_GROWTH_BONUS);
  if (plot.growthProgress >= CROP_GROWTH_TICKS) plot.stage = "ready";
  return true;
}

export function harvestFarmPlot(world: WorldState, plotId: string): number {
  const plot = getFarmPlots(world).find((p) => p.id === plotId);
  if (!plot || plot.stage !== "ready") return 0;
  plot.stage = "prepared";
  plot.growthProgress = 0;
  plot.lastTendedTick = world.tick;
  plot.dryStressTicks = 0;
  const harvested = getFarmHarvestYield(plot);
  const fertility = Math.max(0, Math.min(1, plot.soilFertility ?? 1));
  plot.soilFertility = plot.cropType === "legume"
    ? Math.min(1, fertility + FARM_LEGUME_FERTILITY_GAIN_PER_HARVEST)
    : Math.max(0, fertility - FARM_SOIL_FERTILITY_LOSS_PER_HARVEST);
  delete plot.cropType;
  world.farmSeedBank = Math.min(MAX_FARM_SEEDS, getFarmSeedBank(world) + 1);
  return harvested;
}
