import type { Agent, Building, Household, WorldState } from "./types";
import { DEFAULT_SHELTER_CAPACITY } from "./lifecycle";

export interface HousingGroup {
  id: string;
  householdId: string | null;
  memberIds: string[];
  requiredCapacity: number;
}

function livingMembers(world: WorldState, household: Household): Agent[] {
  const memberIds = new Set(household.memberIds);
  return world.agents
    .filter(agent => agent.alive && memberIds.has(agent.id))
    .sort((left, right) => left.id.localeCompare(right.id));
}

function shelterCapacity(building: Building): number {
  const value = building.capacity;
  return Number.isInteger(value) && (value ?? 0) > 0
    ? Math.floor(value as number)
    : DEFAULT_SHELTER_CAPACITY;
}

function getOccupancy(world: WorldState, buildingId: string, excludeIds: ReadonlySet<string> = new Set()): number {
  return world.agents.filter(agent =>
    agent.alive && agent.homeId === buildingId && !excludeIds.has(agent.id)
  ).length;
}

function isCompletedShelter(world: WorldState, buildingId: string | null | undefined): Building | null {
  if (!buildingId) return null;
  const building = world.buildings.find(candidate => candidate.id === buildingId);
  return building?.status === "complete" ? building : null;
}

function groupIsAssigned(world: WorldState, members: readonly Agent[], homeBuildingId: string | null): boolean {
  if (members.length === 0) return true;
  const commonHome = homeBuildingId ??
    (members.every(member => member.homeId === members[0]?.homeId) ? members[0]?.homeId ?? null : null);
  const building = isCompletedShelter(world, commonHome);
  if (!building || !members.every(member => member.homeId === building.id)) return false;
  const memberIds = new Set(members.map(member => member.id));
  return getOccupancy(world, building.id) <= shelterCapacity(building) &&
    members.length <= shelterCapacity(building) &&
    getOccupancy(world, building.id, memberIds) + members.length <= shelterCapacity(building);
}

function getHousehold(world: WorldState, householdId: string): Household | undefined {
  return world.households?.find(household => household.id === householdId);
}

function getHouseholdGroup(world: WorldState, household: Household): HousingGroup | null {
  const members = livingMembers(world, household);
  if (members.length === 0) return null;
  const memberIds = members.map(member => member.id);
  return {
    id: household.id,
    householdId: household.id,
    memberIds,
    requiredCapacity: memberIds.length
  };
}

function getSingleMemberGroups(world: WorldState, groupedIds: ReadonlySet<string>): HousingGroup[] {
  return world.agents
    .filter(agent => agent.alive && !groupedIds.has(agent.id) &&
      (!agent.householdId || !world.households?.some(household => household.id === agent.householdId)) &&
      !isCompletedShelter(world, agent.homeId))
    .sort((left, right) => left.id.localeCompare(right.id))
    .map(agent => ({
      id: agent.id,
      householdId: null,
      memberIds: [agent.id],
      requiredCapacity: 1
    }));
}

function approachDistance(members: readonly Agent[], building: Building): number {
  if (members.length === 0) return Number.POSITIVE_INFINITY;
  return Math.min(...members.map(member =>
    Math.abs(member.x - building.x) + Math.abs(member.y - building.y)
  ));
}

/** Returns stable atomic housing groups: a family is never split into individuals. */
export function getUnhousedHousingGroups(world: WorldState): HousingGroup[] {
  const groups: HousingGroup[] = [];
  const groupedIds = new Set<string>();

  for (const household of [...(world.households ?? [])].sort((left, right) => left.id.localeCompare(right.id))) {
    const members = livingMembers(world, household);
    for (const member of members) groupedIds.add(member.id);
    if (members.length === 0 || groupIsAssigned(world, members, household.homeBuildingId)) continue;
    const group = getHouseholdGroup(world, household);
    if (group) groups.push(group);
  }

  groups.push(...getSingleMemberGroups(world, groupedIds));
  return groups.sort((left, right) => left.id.localeCompare(right.id));
}

/** Finds a completed shelter with enough free beds for the entire household. */
export function findShelterForHousehold(world: WorldState, householdId: string): Building | null {
  const household = getHousehold(world, householdId);
  if (!household) return null;
  const members = livingMembers(world, household);
  if (members.length === 0) return null;

  const memberIds = new Set(members.map(member => member.id));
  return world.buildings
    .filter(building => {
      if (building.status !== "complete") return false;
      const capacity = shelterCapacity(building);
      return getOccupancy(world, building.id, memberIds) + members.length <= capacity;
    })
    .sort((left, right) =>
      approachDistance(members, left) - approachDistance(members, right) ||
      left.id.localeCompare(right.id)
    )[0] ?? null;
}

/** Assigns every living member together; physical housemates do not merge family records. */
export function assignHouseholdHome(
  world: WorldState,
  householdId: string,
  buildingId: string
): boolean {
  const household = getHousehold(world, householdId);
  const building = isCompletedShelter(world, buildingId);
  if (!household || !building) return false;

  const members = livingMembers(world, household);
  if (members.length === 0) return false;
  const memberIds = new Set(members.map(member => member.id));
  if (getOccupancy(world, building.id, memberIds) + members.length > shelterCapacity(building)) {
    return false;
  }

  household.memberIds = [...new Set(household.memberIds)].sort((left, right) => left.localeCompare(right));
  household.homeBuildingId = building.id;
  for (const member of members) member.homeId = building.id;
  return true;
}

/** Reconciles only unambiguous saved household assignments; conflicting homes are left untouched. */
export function reconcileHouseholdHomes(world: WorldState): void {
  const households = [...(world.households ?? [])]
    .sort((left, right) => left.id.localeCompare(right.id));

  for (const household of households) {
    const members = livingMembers(world, household);
    if (members.length === 0) continue;

    if (household.homeBuildingId) {
      const home = isCompletedShelter(world, household.homeBuildingId);
      if (home) assignHouseholdHome(world, household.id, home.id);
      continue;
    }

    const existingHomeIds = [...new Set(
      members.map(member => member.homeId).filter((id): id is string => typeof id === "string" && id.length > 0)
    )].sort((left, right) => left.localeCompare(right));

    if (existingHomeIds.length > 1) {
      // Do not choose between conflicting legacy assignments or move the family arbitrarily.
      continue;
    }

    if (existingHomeIds.length === 1) {
      const home = isCompletedShelter(world, existingHomeIds[0]);
      if (home) assignHouseholdHome(world, household.id, home.id);
      continue;
    }

    const available = findShelterForHousehold(world, household.id);
    if (available) assignHouseholdHome(world, household.id, available.id);
  }

  // Unpartnered residents can share spare physical beds without becoming one family.
  const knownHouseholdIds = new Set(households.map(household => household.id));
  const assignedHomes = new Set(
    world.agents.filter(agent => agent.alive && agent.homeId !== null).map(agent => agent.homeId as string)
  );
  const singles = world.agents
    .filter(agent => agent.alive && agent.homeId === null &&
      (!agent.householdId || !knownHouseholdIds.has(agent.householdId)))
    .sort((left, right) => left.id.localeCompare(right.id));

  for (const agent of singles) {
    const candidates = world.buildings
      .filter(building => building.status === "complete" &&
        getOccupancy(world, building.id) < shelterCapacity(building))
      .sort((left, right) =>
        (Math.abs(agent.x - left.x) + Math.abs(agent.y - left.y)) -
          (Math.abs(agent.x - right.x) + Math.abs(agent.y - right.y)) ||
        left.id.localeCompare(right.id)
      );
    const home = candidates[0];
    if (!home) continue;
    agent.homeId = home.id;
    assignedHomes.add(home.id);
  }
}
