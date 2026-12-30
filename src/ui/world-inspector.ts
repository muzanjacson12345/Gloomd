import {
  CROP_GROWTH_TICKS,
  FARM_LEGUME_SELECTION_THRESHOLD,
  FARM_SOIL_FERTILITY_PLANTING_THRESHOLD,
  getFarmHarvestYield
} from "../core/farming";
import { getSeasonForTick, getSeasonGrowthMultiplier } from "../core/calendar";
import { getTileKnowledgeState } from "../core/exploration";
import { isResourceHarvestable } from "../core/resources";
import { foodExpiringWithin } from "../core/food";
import { getWorkReservation } from "../core/reservations";
import type { Building, FarmPlot, ResourceNode, WorldState } from "../core/types";
import { getAdultShelterCapacity, getDependentShelterCapacity, getShelterOccupancy } from "../core/shelter-capacity";
import type { AppShell } from "./app-shell";

export type WorldObjectSelection =
  | { kind: "resource"; id: string }
  | { kind: "farm_plot"; id: string }
  | { kind: "building"; id: string }
  | { kind: "stockpile" }
  | { kind: "tile"; x: number; y: number };

export interface WorldObjectSummaryRow {
  label: string;
  value: string;
  section?: boolean;
}

export interface WorldObjectSummary {
  kind: Exclude<WorldObjectSelection["kind"], "tile">;
  title: string;
  meta: string;
  rows: WorldObjectSummaryRow[];
}

const RESOURCE_NAMES: Record<ResourceNode["kind"], string> = {
  wild_food: "Wild food patch",
  fish: "Fishing ground",
  wood: "Timber stand",
  stone: "Stone outcrop",
  roots: "Wild root patch"
};

function createRow(label: string, value: string): HTMLElement {
  const row = document.createElement("div");
  const caption = document.createElement("span");
  const reading = document.createElement("strong");
  row.className = "inspector-detail-row";
  caption.textContent = label;
  reading.textContent = value;
  row.append(caption, reading);
  return row;
}

function appendSection(target: HTMLElement, title: string): void {
  const heading = document.createElement("div");
  heading.className = "inspector-detail-heading";
  heading.textContent = title;
  target.append(heading);
}

function summaryRow(label: string, value: string): WorldObjectSummaryRow {
  return { label, value };
}

function appendSummarySection(target: WorldObjectSummaryRow[], title: string): void {
  target.push({ label: title, value: "", section: true });
}


function appendReservation(
  target: WorldObjectSummaryRow[],
  world: WorldState,
  kind: "resource" | "farm_plot",
  id: string
): void {
  const reservation = getWorkReservation(world, kind, id);
  const agent = reservation
    ? world.agents.find((candidate) => candidate.id === reservation.agentId && candidate.alive)
    : null;
  target.push(summaryRow("WORKSITE", agent ? "IN USE · " + agent.name : "AVAILABLE"));
  if (reservation && reservation.workRequiredTicks !== undefined) {
    target.push(summaryRow("WORK PROGRESS",
      Math.min(reservation.workProgressTicks ?? 0, reservation.workRequiredTicks) +
      " / " + reservation.workRequiredTicks + " WORLD MIN"));
  }
}

function describeResource(resource: ResourceNode, world: WorldState, target: WorldObjectSummaryRow[]): void {
  target.push(summaryRow("RESOURCE", RESOURCE_NAMES[resource.kind]));
  target.push(summaryRow("REMAINING", resource.quantity + " / " + resource.maxQuantity));
  const status = resource.quantity > 0
    ? isResourceHarvestable(resource) ? "AVAILABLE" : "GROWING · PROTECTED"
    : resource.regrowEveryTicks === null
      ? "DEPLETED · FINITE"
      : "DEPLETED · RECOVERING";
  target.push(summaryRow("STATUS", status));
  if (resource.expiresAtTick !== undefined && resource.expiresAtTick !== null) {
    const remaining = resource.expiresAtTick - world.tick;
    target.push(summaryRow("SPOILS IN", remaining > 0
      ? Math.ceil(remaining / 60) + " WORLD HOURS"
      : "SPOILED"));
  }
  if (resource.kind === "wood" && resource.forestRegrowth === true) {
    const stage = resource.forestGrowthStage ?? "mature";
    target.push(summaryRow("FOREST GROWTH", stage.toUpperCase()));
    if (stage === "sapling") target.push(summaryRow("HARVEST", "PROTECTED UNTIL MATURE"));
  }
  if (resource.kind === "roots") {
    const stage = resource.rootGrowthStage ?? "mature";
    target.push(summaryRow("PLANT STAGE", stage.toUpperCase()));
    if (stage === "recovering") target.push(summaryRow("HARVEST", "PROTECTED UNTIL FULLY REGROWN"));
  }
  if (resource.kind === "fish" && resource.regrowEveryTicks !== null) {
    const cycleHours = Math.round(resource.regrowEveryTicks / 60);
    const habitat = cycleHours <= 12 ? "GOOD" : cycleHours <= 24 ? "LIMITED" : "FRAGILE";
    target.push(summaryRow("WATER HABITAT", habitat + " · " + cycleHours + "H PER FISH"));
  }
  if (resource.regrowEveryTicks !== null) {
    const timeRemaining = resource.nextRegrowTick !== undefined && resource.nextRegrowTick !== null
      ? Math.max(0, resource.nextRegrowTick - world.tick)
      : resource.quantity < resource.maxQuantity
        ? resource.regrowEveryTicks
        : 0;
    target.push(summaryRow("RECOVERY", timeRemaining > 0
      ? timeRemaining + " WORLD MIN"
      : resource.quantity >= resource.maxQuantity ? "FULL" : "NEXT CYCLE"));
  }
  appendReservation(target, world, "resource", resource.id);
}

function describeFarmPlot(plot: FarmPlot, world: WorldState, target: WorldObjectSummaryRow[]): void {
  const progress = plot.stage === "ready" ? 100
    : plot.stage === "prepared" || plot.stage === "withered" ? 0
      : Math.round(Math.min(1, plot.growthProgress / CROP_GROWTH_TICKS) * 100);
  target.push(summaryRow("WORKSITE", "Farm plot"));
  target.push(summaryRow("CROP STAGE", plot.stage.toUpperCase()));
  if (plot.cropType) target.push(summaryRow("CROP TYPE", plot.cropType.toUpperCase()));
  const season = getSeasonForTick(world.tick);
  const soilMoisture = plot.soilMoisture ?? world.tiles[plot.y]?.[plot.x]?.moisture ?? 0;
  const seasonRate = getSeasonGrowthMultiplier(season);
  target.push(summaryRow("GROWTH", progress + "%"));
  target.push(summaryRow("SEASON", season.toUpperCase() + " · " + seasonRate.toFixed(2) + "×"));
  const soilFertility = Math.max(0, Math.min(1, plot.soilFertility ?? 1));
  target.push(summaryRow("SOIL MOISTURE", Math.round(soilMoisture * 100) + "%"));
  target.push(summaryRow("SOIL FERTILITY", Math.round(soilFertility * 100) + "%"));
  target.push(summaryRow("FIELD CONDITION",
    soilFertility < FARM_SOIL_FERTILITY_PLANTING_THRESHOLD
      ? "FALLOW · REBUILDING NUTRIENTS"
      : soilFertility < 0.45 ? "LOW · NEEDS REST" : "FERTILE"));
  if (plot.stage === "prepared") {
    target.push(summaryRow("NEXT CROP", soilFertility < FARM_LEGUME_SELECTION_THRESHOLD
      ? "LEGUMES · RESTORE NUTRIENTS" : "GRAIN · HIGHER FOOD YIELD"));
  }
  if (plot.stage === "growing" || plot.stage === "withered") {
    target.push(summaryRow("DROUGHT STRESS", Math.ceil((plot.dryStressTicks ?? 0) / 60) + " / 12 WORLD HOURS"));
  }
  target.push(summaryRow("HARVEST", plot.stage === "ready"
    ? getFarmHarvestYield(plot) + " food units ready"
    : plot.stage === "withered" ? "FAILED · SEED LOST" : "Not ready"));
  target.push(summaryRow("SEED BANK", String(world.farmSeedBank ?? 0)));
  appendReservation(target, world, "farm_plot", plot.id);
}

function describeBuilding(building: Building, world: WorldState, target: WorldObjectSummaryRow[]): void {
  target.push(summaryRow("STRUCTURE", "Shelter"));
  target.push(summaryRow("STATUS", building.status === "complete" ? "COMPLETE" : "UNDER CONSTRUCTION"));
  target.push(summaryRow("BUILD PROGRESS", Math.round(Math.min(1, building.workDone / building.workRequired) * 100) + "%"));
  target.push(summaryRow("WORK", building.workDone + " / " + building.workRequired));
  const builder = world.agents.find((agent) => agent.id === building.builderId && agent.alive);
  target.push(summaryRow("BUILDER", builder?.name ?? "NONE"));
  const occupancy = getShelterOccupancy(world, building.id);
  target.push(summaryRow("ADULTS",
    occupancy.adults + " / " + getAdultShelterCapacity(building) +
    (occupancy.adultNames.length ? " · " + occupancy.adultNames.join(", ") : "")));
  target.push(summaryRow("DEPENDANTS",
    occupancy.dependants + " / " + getDependentShelterCapacity(building) +
    (occupancy.dependentNames.length ? " · " + occupancy.dependentNames.join(", ") : "")));
  target.push(summaryRow("SLEEPING", String(
    world.agents.filter(agent => agent.alive && agent.homeId === building.id && agent.currentGoal === "sleep").length
  )));
}

function describeStockpile(world: WorldState, target: WorldObjectSummaryRow[]): void {
  target.push(summaryRow("STORAGE", "Communal stockpile"));
  target.push(summaryRow("CAPACITY / RESOURCE", String(world.stockpile.capacityPerResource)));
  appendSummarySection(target, "STORED RESOURCES");
  for (const kind of ["food", "fish", "wood", "stone"] as const) {
    target.push(summaryRow(kind.toUpperCase(), world.stockpile.inventory[kind] + " / " + world.stockpile.capacityPerResource));
    if (kind === "food" || kind === "fish") {
      const expiring = foodExpiringWithin(world.stockpile, kind, world.tick);
      target.push(summaryRow(kind.toUpperCase() + " EXPIRING <24H", expiring > 0 ? String(expiring) : "NONE"));
    }
  }
}



/** Reuses the click-inspector description functions so hover data cannot drift. */
export function buildWorldObjectSummary(
  world: WorldState,
  selection: WorldObjectSelection
): WorldObjectSummary | null {
  if (selection.kind === "tile") return null;

  const rows: WorldObjectSummaryRow[] = [];
  let title = "";
  let meta = "";

  if (selection.kind === "resource") {
    const resource = world.resources.find(candidate => candidate.id === selection.id);
    if (!resource) return null;
    title = RESOURCE_NAMES[resource.kind];
    meta = "NATURAL RESOURCE · " + (resource.x + 1) + ", " + (resource.y + 1);
    describeResource(resource, world, rows);
  } else if (selection.kind === "farm_plot") {
    const plot = (world.farmPlots ?? []).find(candidate => candidate.id === selection.id);
    if (!plot) return null;
    title = "Farm plot";
    meta = "SETTLEMENT WORKSITE · " + (plot.x + 1) + ", " + (plot.y + 1);
    describeFarmPlot(plot, world, rows);
  } else if (selection.kind === "building") {
    const building = world.buildings.find(candidate => candidate.id === selection.id);
    if (!building) return null;
    title = "Shelter";
    meta = "BUILDING · " + (building.x + 1) + ", " + (building.y + 1);
    describeBuilding(building, world, rows);
  } else {
    title = "Stockpile";
    meta = "SETTLEMENT STORAGE · " + (world.stockpile.x + 1) + ", " + (world.stockpile.y + 1);
    describeStockpile(world, rows);
  }

  return {
    kind: selection.kind,
    title,
    meta,
    rows
  };
}

export function findWorldObjectAtPoint(world: WorldState, point: { x: number; y: number }): WorldObjectSelection {
  const x = Math.floor(point.x);
  const y = Math.floor(point.y);
  const stockpile = world.stockpile;
  if (stockpile.x === x && stockpile.y === y) return { kind: "stockpile" };

  const resource = world.resources
    .filter((candidate) => candidate.x === x && candidate.y === y)
    .sort((left, right) => Number(right.quantity > 0) - Number(left.quantity > 0))[0];
  if (resource) return { kind: "resource", id: resource.id };

  const plot = (world.farmPlots ?? []).find((candidate) => candidate.x === x && candidate.y === y);
  if (plot) return { kind: "farm_plot", id: plot.id };

  const building = world.buildings.find((candidate) => candidate.x === x && candidate.y === y);
  if (building) return { kind: "building", id: building.id };
  return { kind: "tile", x, y };
}

export function renderWorldObjectInspector(
  shell: AppShell,
  world: WorldState,
  selection: WorldObjectSelection
): void {
  shell.inspector.hidden = false;
  shell.inspectorAgentContent.hidden = true;
  shell.inspectorDetails.hidden = false;
  shell.inspectorDetails.replaceChildren();

  if (selection.kind !== "tile") {
    const summary = buildWorldObjectSummary(world, selection);
    if (!summary) {
      shell.inspector.hidden = true;
      return;
    }
    for (const row of summary.rows) {
      if (row.section) appendSection(shell.inspectorDetails, row.label);
      else shell.inspectorDetails.append(createRow(row.label, row.value));
    }
    shell.inspectorName.textContent = summary.title;
    shell.inspectorMeta.textContent = summary.meta;
    return;
  }

  const tile = world.tiles[selection.y]?.[selection.x];
  if (!tile) {
    shell.inspector.hidden = true;
    return;
  }
  const details = shell.inspectorDetails;
  const water = tile.waterKind === "freshwater" ? "FRESHWATER"
    : tile.waterKind === "ocean" ? "OCEAN" : "NONE";
  const title = tile.terrain.replaceAll("_", " ");
  const meta = "TERRAIN · " + (selection.x + 1) + ", " + (selection.y + 1);

  details.append(createRow("WALKABLE", tile.walkable ? "YES" : "NO"));
  details.append(createRow("ELEVATION", tile.elevation.toFixed(2)));
  details.append(createRow("SOIL MOISTURE", Math.round(tile.moisture * 100) + "%"));
  details.append(createRow("WATER", water));
  const knowledge = getTileKnowledgeState(world, selection.y * world.width + selection.x);
  details.append(createRow("MAP STATUS", knowledge === "shared"
    ? "SHARED WITH SETTLEMENT"
    : knowledge === "personal"
      ? "PERSONAL NOTES"
      : "UNKNOWN"));
  const siteReservation = getWorkReservation(world, "farm_site", selection.x + ":" + selection.y);
  if (siteReservation) {
    const worker = world.agents.find(agent => agent.id === siteReservation.agentId && agent.alive);
    details.append(createRow("FARMING SITE", "IN USE · " + (worker?.name ?? "WORKER")));
  }

  shell.inspectorName.textContent = title;
  shell.inspectorMeta.textContent = meta;
}
