import { isResourceHarvestable } from "./resources";
import { getUnhousedHousingGroups, getShelterCapacity } from "./households";
import { DEFAULT_SHELTER_CAPACITY } from "./lifecycle";
import type { ResourceKind, WorldState } from "./types";

/** Food reserve target used by the settlement planner, in whole meal units per living inhabitant. */
export const FOOD_BUFFER_PER_INHABITANT = 4;

/** One shelter consumes this many stored building materials. */
export const SHELTER_MATERIALS = Object.freeze({ wood: 5, stone: 2 });

export interface WorkPlanningInputs {
  /** Distinct farm plots or sites that can be worked right now. */
  actionableFarmWorksites: number;
  /** Living inhabitants with at least one reachable fish patch. */
  reachableFisherCount: number;
}

export interface QuantityDemand {
  targetUnits: number;
  committedUnits: number;
  deficitUnits: number;
  worksiteCount: number;
}

export interface SettlementWorkPlan {
  population: number;
  food: QuantityDemand & {
    wildFoodWorksites: number;
    rootWorksites: number;
    fishWorksites: number;
    desiredWorkers: number;
  };
  materials: {
    wood: QuantityDemand;
    stone: QuantityDemand;
    preferredKind: "wood" | "stone" | null;
    desiredHaulers: number;
  };
  farming: {
    actionableWorksites: number;
    desiredFarmers: number;
  };
  housing: {
    unhoused: number;
    activeProjects: number;
    fundedShelterBundles: number;
    requiredShelterBundles: number;
    desiredBuilders: number;
  };
  staffing: {
    foodWorkers: number;
    fisherWorkers: number;
    foragerWorkers: number;
    farmerWorkers: number;
    haulerWorkers: number;
    builderWorkers: number;
  };
}

function wholeNonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function countWorksites(world: WorldState, kinds: readonly ResourceKind[]): number {
  return world.resources.filter((resource) =>
    kinds.includes(resource.kind) &&
    isResourceHarvestable(resource) &&
    (resource.expiresAtTick == null || resource.expiresAtTick > world.tick)
  ).length;
}

function committedFoodUnits(world: WorldState): number {
  return world.stockpile.inventory.food + world.stockpile.inventory.fish +
    world.agents.reduce((total, agent) => agent.alive
      ? total + agent.inventory.food + agent.inventory.fish
      : total, 0);
}

function committedMaterialUnits(world: WorldState, kind: "wood" | "stone"): number {
  return world.stockpile.inventory[kind] + world.agents.reduce((total, agent) =>
    agent.alive ? total + agent.inventory[kind] : total, 0);
}

/**
 * Build a deterministic snapshot of what the settlement needs and how many
 * workers can usefully be assigned. This module calculates demand only; the
 * simulation remains responsible for agent-specific reachability and actions.
 */
export function buildSettlementWorkPlan(
  world: WorldState,
  inputs: WorkPlanningInputs
): SettlementWorkPlan {
  const living = world.agents.filter((agent) => agent.alive);
  const population = living.length;
  const capacity = wholeNonNegative(world.stockpile.capacityPerResource);
  const wildFoodWorksites = countWorksites(world, ["wild_food"]);
  const rootWorksites = countWorksites(world, ["roots"]);
  const fishWorksites = countWorksites(world, ["fish"]);
  const woodWorksites = countWorksites(world, ["wood"]);
  const stoneWorksites = countWorksites(world, ["stone"]);
  const foodTarget = Math.min(capacity, population * FOOD_BUFFER_PER_INHABITANT);
  const foodCommitted = committedFoodUnits(world);
  const foodDeficit = Math.max(0, foodTarget - foodCommitted);
  const desiredFoodWorkers = population > 0 && foodDeficit > 0
    ? Math.min(
        Math.ceil(population / 2),
        Math.max(1, Math.ceil(foodDeficit / 6), Math.ceil(population * 0.3))
      )
    : 0;

  const maximumShelterBundles = Math.max(0, Math.min(
    Math.floor(capacity / SHELTER_MATERIALS.wood),
    Math.floor(capacity / SHELTER_MATERIALS.stone)
  ));

  // Housing demand is based on whole family groups, not raw population.
  // Existing beds and already-started projects are packed first; families
  // remain atomic and are never divided between buildings.
  const housingGroups = getUnhousedHousingGroups(world);
  const pendingMemberIds = new Set(housingGroups.flatMap(group => group.memberIds));
  const housingSpaces = world.buildings
    .filter(building => building.status === "complete" || building.status === "under_construction")
    .map(building => {
      const isComplete = building.status === "complete";
      const occupied = isComplete
        ? living.filter(agent => agent.homeId === building.id && !pendingMemberIds.has(agent.id)).length
        : 0;
      return {
        id: building.id,
        kind: isComplete ? 0 : 1,
        remaining: Math.max(0, getShelterCapacity(building) - occupied)
      };
    })
    .filter(space => space.remaining > 0);

  housingSpaces.sort((left, right) =>
    left.kind - right.kind || right.remaining - left.remaining || left.id.localeCompare(right.id)
  );
  const orderedGroups = [...housingGroups].sort((left, right) =>
    right.requiredCapacity - left.requiredCapacity || left.id.localeCompare(right.id)
  );
  let requiredShelterBundles = 0;
  for (const group of orderedGroups) {
    const space = housingSpaces
      .filter(candidate => candidate.remaining >= group.requiredCapacity)
      .sort((left, right) =>
        left.kind - right.kind ||
        (left.remaining - group.requiredCapacity) - (right.remaining - group.requiredCapacity) ||
        left.id.localeCompare(right.id)
      )[0];
    if (space) {
      space.remaining -= group.requiredCapacity;
    } else {
      // A planned house can accommodate up to the default shelter capacity.
      // This lets unrelated unpartnered residents share physical beds without
      // merging their household records or creating one house per person.
      requiredShelterBundles += 1;
      const plannedCapacity = DEFAULT_SHELTER_CAPACITY;
      if (group.requiredCapacity <= plannedCapacity) {
        housingSpaces.push({
          id: "planned-" + requiredShelterBundles,
          kind: 2,
          remaining: plannedCapacity - group.requiredCapacity
        });
      }
    }
  }

  const desiredShelterBundles = Math.min(maximumShelterBundles, requiredShelterBundles);
  const woodTarget = desiredShelterBundles * SHELTER_MATERIALS.wood;
  const stoneTarget = desiredShelterBundles * SHELTER_MATERIALS.stone;
  const woodCommitted = committedMaterialUnits(world, "wood");
  const stoneCommitted = committedMaterialUnits(world, "stone");
  const woodDeficit = Math.max(0, woodTarget - woodCommitted);
  const stoneDeficit = Math.max(0, stoneTarget - stoneCommitted);

  let preferredKind: "wood" | "stone" | null = null;
  if (woodTarget > 0 || stoneTarget > 0) {
    if (woodDeficit > 0 && stoneDeficit <= 0) preferredKind = "wood";
    else if (stoneDeficit > 0 && woodDeficit <= 0) preferredKind = "stone";
    else if (woodDeficit > 0 && stoneDeficit > 0) {
      preferredKind = woodCommitted * SHELTER_MATERIALS.stone <=
        stoneCommitted * SHELTER_MATERIALS.wood ? "wood" : "stone";
    }
  }

  const totalMaterialWorksites = woodWorksites + stoneWorksites;
  const desiredHaulers = population > 0 && preferredKind !== null
    ? Math.min(totalMaterialWorksites, 4, Math.max(1, Math.ceil(population / 12)))
    : 0;

  const actionableFarmWorksites = wholeNonNegative(inputs.actionableFarmWorksites);
  const desiredFarmers = population > 0
    ? Math.min(actionableFarmWorksites, Math.max(1, Math.ceil(population / 18)))
    : 0;

  const unhoused = housingGroups.reduce((total, group) => total + group.memberIds.length, 0);
  const activeProjects = world.buildings.filter((building) =>
    building.status === "under_construction"
  ).length;
  const fundedShelterBundles = Math.min(
    Math.floor(world.stockpile.inventory.wood / SHELTER_MATERIALS.wood),
    Math.floor(world.stockpile.inventory.stone / SHELTER_MATERIALS.stone)
  );
  const desiredBuilders = Math.min(housingGroups.length, activeProjects + fundedShelterBundles);

  const reachableFisherCount = Math.min(
    population,
    wholeNonNegative(inputs.reachableFisherCount)
  );
  const fisherWorkers = desiredFoodWorkers > 0
    ? Math.min(
        reachableFisherCount,
        fishWorksites,
        Math.max(1, Math.ceil(desiredFoodWorkers / 4))
      )
    : 0;
  // One forager may take a bounded scouting trip when no known wild-food patch
  // remains; additional foragers need distinct live food worksites.
  const foragerWorkers = Math.min(
    Math.max(1, wildFoodWorksites + rootWorksites),
    Math.max(0, desiredFoodWorkers - fisherWorkers)
  );

  return {
    population,
    food: {
      targetUnits: foodTarget,
      committedUnits: foodCommitted,
      deficitUnits: foodDeficit,
      worksiteCount: wildFoodWorksites + rootWorksites + fishWorksites,
      wildFoodWorksites,
      rootWorksites,
      fishWorksites,
      desiredWorkers: desiredFoodWorkers
    },
    materials: {
      wood: {
        targetUnits: woodTarget,
        committedUnits: woodCommitted,
        deficitUnits: woodDeficit,
        worksiteCount: woodWorksites
      },
      stone: {
        targetUnits: stoneTarget,
        committedUnits: stoneCommitted,
        deficitUnits: stoneDeficit,
        worksiteCount: stoneWorksites
      },
      preferredKind,
      desiredHaulers
    },
    farming: {
      actionableWorksites: actionableFarmWorksites,
      desiredFarmers
    },
    housing: {
      unhoused,
      activeProjects,
      fundedShelterBundles,
      requiredShelterBundles,
      desiredBuilders
    },
    staffing: {
      foodWorkers: desiredFoodWorkers,
      fisherWorkers,
      foragerWorkers,
      farmerWorkers: desiredFarmers,
      haulerWorkers: desiredHaulers,
      builderWorkers: desiredBuilders
    }
  };
}
