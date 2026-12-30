import type { Agent, Building, WorldState } from "./types";

export const DEFAULT_ADULT_SHELTER_CAPACITY = 2;
export const DEFAULT_DEPENDENT_SHELTER_CAPACITY = 1;

/** Legacy Building.capacity is now the number of adult spaces. */
export function getAdultShelterCapacity(building: Building): number {
  const value = building.capacity;
  return Number.isInteger(value) && (value ?? 0) >= 0
    ? Math.floor(value as number)
    : DEFAULT_ADULT_SHELTER_CAPACITY;
}

export function getDependentShelterCapacity(building: Building): number {
  const value = building.dependentCapacity;
  return Number.isInteger(value) && (value ?? 0) >= 0
    ? Math.floor(value as number)
    : DEFAULT_DEPENDENT_SHELTER_CAPACITY;
}

export interface ShelterOccupancy {
  adults: number;
  dependants: number;
  adultIds: string[];
  dependentIds: string[];
  adultNames: string[];
  dependentNames: string[];
}

export function countHouseholdSlots(members: readonly Agent[]): { adults: number; dependants: number } {
  let adults = 0;
  let dependants = 0;
  for (const member of members) {
    if (!member.alive) continue;
    if (member.ageYears >= 18) adults += 1;
    else dependants += 1;
  }
  return { adults, dependants };
}

/** Occupancy is split by age; the one dependent slot is not an extra adult bed. */
export function getShelterOccupancy(
  world: WorldState,
  buildingId: string,
  excludeIds: ReadonlySet<string> = new Set()
): ShelterOccupancy {
  const residents = world.agents
    .filter(agent => agent.alive && agent.homeId === buildingId && !excludeIds.has(agent.id))
    .sort((left, right) => left.id.localeCompare(right.id));
  const adultResidents = residents.filter(agent => agent.ageYears >= 18);
  const dependentResidents = residents.filter(agent => agent.ageYears < 18);
  return {
    adults: adultResidents.length,
    dependants: dependentResidents.length,
    adultIds: adultResidents.map(agent => agent.id),
    dependentIds: dependentResidents.map(agent => agent.id),
    adultNames: adultResidents.map(agent => agent.name),
    dependentNames: dependentResidents.map(agent => agent.name)
  };
}

/** Tests whether the complete incoming group fits after excluding its current occupancy. */
export function canFitShelterMembers(
  world: WorldState,
  building: Building,
  members: readonly Agent[],
  excludeIds: ReadonlySet<string> = new Set(members.map(member => member.id))
): boolean {
  const current = getShelterOccupancy(world, building.id, excludeIds);
  const incoming = countHouseholdSlots(members);
  return current.adults + incoming.adults <= getAdultShelterCapacity(building) &&
    current.dependants + incoming.dependants <= getDependentShelterCapacity(building);
}
