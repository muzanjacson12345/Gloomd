import type { Agent, Building, Household, WorldState } from "./types";
import {
  canFitShelterMembers,
  countHouseholdSlots,
  getAdultShelterCapacity,
  getShelterOccupancy
} from "./shelter-capacity";
export { getShelterOccupancy } from "./shelter-capacity";

export interface HousingGroup {
  id: string;
  householdId: string | null;
  memberIds: string[];
  adultCount: number;
  dependentCount: number;
  requiredCapacity: number;
}

function livingMembers(world: WorldState, household: Household): Agent[] {
  const ids = new Set(household.memberIds);
  return world.agents.filter(agent => agent.alive && ids.has(agent.id))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function getShelterCapacity(building: Building): number {
  return getAdultShelterCapacity(building);
}

function isCompletedShelter(world: WorldState, id: string | null | undefined): Building | null {
  if (!id) return null;
  const building = world.buildings.find(candidate => candidate.id === id);
  return building?.status === "complete" ? building : null;
}

function makeGroup(id: string, householdId: string | null, members: readonly Agent[]): HousingGroup | null {
  if (!members.length) return null;
  const slots = countHouseholdSlots(members);
  return {
    id, householdId, memberIds: members.map(agent => agent.id),
    adultCount: slots.adults, dependentCount: slots.dependants,
    requiredCapacity: members.length
  };
}

function getHousehold(world: WorldState, id: string): Household | undefined {
  return world.households?.find(household => household.id === id);
}

function approachDistance(members: readonly Agent[], building: Building): number {
  return members.length
    ? Math.min(...members.map(member => Math.abs(member.x - building.x) + Math.abs(member.y - building.y)))
    : Number.POSITIVE_INFINITY;
}

function groupIsAssigned(world: WorldState, household: Household, members: readonly Agent[]): boolean {
  if (!members.length) return true;
  const homeId = household.homeBuildingId ??
    (members.every(member => member.homeId === members[0]?.homeId) ? members[0]?.homeId ?? null : null);
  const building = isCompletedShelter(world, homeId);
  return Boolean(building && members.every(member => member.homeId === building.id) &&
    canFitShelterMembers(world, building, members));
}

export function getUnhousedHousingGroups(world: WorldState): HousingGroup[] {
  const groups: HousingGroup[] = [];
  const groupedIds = new Set<string>();
  for (const household of [...(world.households ?? [])].sort((a, b) => a.id.localeCompare(b.id))) {
    const members = livingMembers(world, household);
    for (const member of members) groupedIds.add(member.id);
    if (groupIsAssigned(world, household, members)) continue;
    const group = makeGroup(household.id, household.id, members);
    if (group) groups.push(group);
  }

  const knownHouseholds = new Set((world.households ?? []).map(household => household.id));
  for (const agent of world.agents.filter(agent => agent.alive && !groupedIds.has(agent.id) &&
    (!agent.householdId || !knownHouseholds.has(agent.householdId))).sort((a, b) => a.id.localeCompare(b.id))) {
    const home = isCompletedShelter(world, agent.homeId);
    if (home && canFitShelterMembers(world, home, [agent])) continue;
    const group = makeGroup(agent.id, null, [agent]);
    if (group) groups.push(group);
  }
  return groups.sort((a, b) => a.id.localeCompare(b.id));
}

export function findShelterForHousehold(world: WorldState, householdId: string): Building | null {
  const household = getHousehold(world, householdId);
  if (!household) return null;
  const members = livingMembers(world, household);
  if (!members.length) return null;
  return world.buildings.filter(building => building.status === "complete" &&
    canFitShelterMembers(world, building, members))
    .sort((a, b) => approachDistance(members, a) - approachDistance(members, b) ||
      a.id.localeCompare(b.id))[0] ?? null;
}

export function assignHouseholdHome(world: WorldState, householdId: string, buildingId: string): boolean {
  const household = getHousehold(world, householdId);
  const building = isCompletedShelter(world, buildingId);
  if (!household || !building) return false;
  const members = livingMembers(world, household);
  if (!members.length || !canFitShelterMembers(world, building, members)) return false;
  household.memberIds = [...new Set(household.memberIds)].sort((a, b) => a.localeCompare(b));
  household.homeBuildingId = building.id;
  for (const member of members) member.homeId = building.id;
  return true;
}

/** Repairs old couple households that accidentally included parents and siblings. */
export function repairLegacyHouseholdMemberships(world: WorldState): void {
  const households = world.households ?? (world.households = []);
  for (const relationship of [...(world.relationships ?? [])]
    .filter(item => item.kind === "partner").sort((a, b) => a.id.localeCompare(b.id))) {
    const first = world.agents.find(agent => agent.id === relationship.firstAgentId && agent.alive);
    const second = world.agents.find(agent => agent.id === relationship.secondAgentId && agent.alive);
    if (!first || !second || first.partnerId !== second.id || second.partnerId !== first.id) continue;
    const oldHousehold = households.find(item => item.id === first.householdId && item.id === second.householdId);
    if (!oldHousehold) continue;

    const coupleId = "household-" + [first.id, second.id].sort((a, b) => a.localeCompare(b)).join("|");
    if (oldHousehold.id === coupleId) continue;
    const dependants = oldHousehold.memberIds.filter(id => {
      if (id === first.id || id === second.id) return false;
      const child = world.agents.find(agent => agent.id === id && agent.alive && agent.ageYears < 18);
      return Boolean(child && ((child.parentIds ?? []).includes(first.id) ||
        (child.parentIds ?? []).includes(second.id) || (first.childIds ?? []).includes(id) ||
        (second.childIds ?? []).includes(id)));
    });
    const moved = new Set([first.id, second.id, ...dependants]);
    oldHousehold.memberIds = oldHousehold.memberIds.filter(id => !moved.has(id));
    oldHousehold.guardianIds = oldHousehold.guardianIds.filter(id => !moved.has(id));
    let couple = households.find(item => item.id === coupleId);
    if (!couple) {
      couple = { id: coupleId, memberIds: [], guardianIds: [], homeBuildingId: null };
      households.push(couple);
    }
    couple.memberIds = [...moved].sort((a, b) => a.localeCompare(b));
    const guardians = new Set<string>([first.id, second.id]);
    for (const childId of dependants) {
      const child = world.agents.find(agent => agent.id === childId);
      for (const parentId of child?.parentIds ?? []) guardians.add(parentId);
    }
    couple.guardianIds = [...guardians].sort((a, b) => a.localeCompare(b));
    couple.homeBuildingId = null;
    for (const id of moved) {
      const member = world.agents.find(agent => agent.id === id);
      if (member) { member.householdId = coupleId; member.homeId = null; }
    }
  }
  world.households = households.filter(household => household.memberIds.length > 0);
}

/** A child who becomes an adult leaves the parental home but keeps their parent/child links. */
export function processAdultHouseholdTransitions(world: WorldState): void {
  const households = world.households ?? (world.households = []);
  for (const household of [...households].sort((a, b) => a.id.localeCompare(b.id))) {
    for (const adult of livingMembers(world, household)) {
      if (adult.ageYears < 18 || !(adult.parentIds ?? []).some(parentId =>
        household.memberIds.includes(parentId) ||
        world.agents.some(parent => parent.id === parentId && parent.householdId === household.id)
      )) continue;
      const newId = "household-adult-" + adult.id;
      if (adult.householdId === newId) continue;
      const dependants = household.memberIds.filter(id => {
        const child = world.agents.find(agent => agent.id === id && agent.alive && agent.ageYears < 18);
        return Boolean(child && ((child.parentIds ?? []).includes(adult.id) || (adult.childIds ?? []).includes(id)));
      });
      const moved = new Set([adult.id, ...dependants]);
      household.memberIds = household.memberIds.filter(id => !moved.has(id)).sort((a, b) => a.localeCompare(b));
      household.guardianIds = household.guardianIds.filter(id => !moved.has(id)).sort((a, b) => a.localeCompare(b));
      let newHousehold = households.find(item => item.id === newId);
      if (!newHousehold) {
        newHousehold = { id: newId, memberIds: [], guardianIds: [], homeBuildingId: null };
        households.push(newHousehold);
      }
      newHousehold.memberIds = [...moved].sort((a, b) => a.localeCompare(b));
      const guardians = new Set<string>([adult.id]);
      for (const childId of dependants) {
        const child = world.agents.find(agent => agent.id === childId);
        for (const parentId of child?.parentIds ?? []) guardians.add(parentId);
      }
      newHousehold.guardianIds = [...guardians].sort((a, b) => a.localeCompare(b));
      newHousehold.homeBuildingId = null;
      for (const id of moved) {
        const member = world.agents.find(agent => agent.id === id);
        if (!member) continue;
        member.householdId = newId;
        member.homeId = null;
        member.buildingId = null;
        member.currentGoal = "wait";
        member.destination = null;
        member.plannedPath = [];
      }
    }
  }
  world.households = households.filter(household => household.memberIds.length > 0);
}

function assignSingleResidents(world: WorldState, knownHouseholds: ReadonlySet<string>): void {
  const singles = world.agents.filter(agent => agent.alive && agent.homeId === null &&
    (!agent.householdId || !knownHouseholds.has(agent.householdId))).sort((a, b) => a.id.localeCompare(b.id));
  for (const agent of singles) {
    const home = world.buildings.filter(building => building.status === "complete" &&
      canFitShelterMembers(world, building, [agent]))
      .sort((a, b) => Math.abs(agent.x - a.x) + Math.abs(agent.y - a.y) -
        (Math.abs(agent.x - b.x) + Math.abs(agent.y - b.y)) || a.id.localeCompare(b.id))[0];
    if (home) agent.homeId = home.id;
  }
}

/** Repairs family boundaries, moves newly-adult children out, then reassigns only whole households. */
export function reconcileHouseholdHomes(world: WorldState): void {
  repairLegacyHouseholdMemberships(world);
  processAdultHouseholdTransitions(world);
  for (const household of [...(world.households ?? [])].sort((a, b) => a.id.localeCompare(b.id))) {
    const members = livingMembers(world, household);
    if (!members.length) continue;
    const assigned = household.homeBuildingId ? isCompletedShelter(world, household.homeBuildingId) : null;
    if (assigned && members.every(member => member.homeId === assigned.id) &&
        canFitShelterMembers(world, assigned, members)) continue;

    const legacyIds = [...new Set(members.map(member => member.homeId).filter((id): id is string => Boolean(id)))];
    if (legacyIds.length > 1) continue;
    const legacy = legacyIds.length === 1 ? isCompletedShelter(world, legacyIds[0]) : null;
    if (legacy && members.every(member => member.homeId === legacy.id) && canFitShelterMembers(world, legacy, members)) {
      household.homeBuildingId = legacy.id;
      continue;
    }

    household.homeBuildingId = null;
    for (const member of members) member.homeId = null;
    const available = findShelterForHousehold(world, household.id);
    if (available) assignHouseholdHome(world, household.id, available.id);
  }
  assignSingleResidents(world, new Set((world.households ?? []).map(item => item.id)));
}
