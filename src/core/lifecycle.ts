import type {
  Agent,
  AgentSkills,
  Household,
  LifeCycleRate,
  LifeStage,
  PregnancyState,
  ReproductiveProfile,
  WorldEvent,
  WorldState
} from "./types";
import { getFoodDaysOfCover } from "./food-economy";
import { FOOD_SHELF_LIFE_TICKS, FISH_SHELF_LIFE_TICKS } from "./food";
import { getInitialReproductiveProfile } from "./relationships";
import { countHouseholdSlots, getAdultShelterCapacity, getDependentShelterCapacity } from "./shelter-capacity";

export const TICKS_PER_SIMULATED_YEAR = 4 * 30 * 1_440;
export const GESTATION_YEARS = 0.75;
export const DEFAULT_LIFE_CYCLE_RATE: LifeCycleRate = 1;
export const LIFE_CYCLE_RATES = [0.5, 1, 2, 4] as const satisfies readonly LifeCycleRate[];
export const DEFAULT_SHELTER_CAPACITY = 2;
export const MAX_LIVING_POPULATION = 100;
export const MIN_FOOD_COVER_FOR_CONCEPTION_DAYS = 2;
export const MIN_BIRTH_INTERVAL_TICKS = TICKS_PER_SIMULATED_YEAR;

export function getLifeStage(ageYears: number): LifeStage {
  const age = Number.isFinite(ageYears) ? Math.max(0, ageYears) : 0;
  if (age < 2) return "infant";
  if (age < 12) return "child";
  if (age < 18) return "adolescent";
  if (age < 65) return "adult";
  return "elder";
}

export function getLifeStageFoodMultiplier(stage: LifeStage): number {
  switch (stage) {
    case "infant": return 0.25;
    case "child": return 0.5;
    case "adolescent": return 0.8;
    case "adult":
    case "elder": return 1;
  }
}

export function isLifeCycleRate(value: unknown): value is LifeCycleRate {
  return LIFE_CYCLE_RATES.some(rate => rate === value);
}

export function setLifeCycleRate(world: WorldState, rate: LifeCycleRate): void {
  if (!isLifeCycleRate(rate)) {
    throw new RangeError("Life-cycle speed must be 0.5×, 1×, 2× or 4×.");
  }
  world.lifeCycleRate = rate;
}

function currentRate(world: WorldState): LifeCycleRate {
  return isLifeCycleRate(world.lifeCycleRate)
    ? world.lifeCycleRate
    : DEFAULT_LIFE_CYCLE_RATE;
}

/** Advances age only; ordinary needs, farming, resources and work use their normal tick rates. */
export function advanceAge(world: WorldState, ticks = 1): void {
  if (!Number.isSafeInteger(ticks) || ticks < 0) {
    throw new RangeError("Age advancement requires a non-negative whole number of simulation ticks.");
  }
  if (ticks === 0) return;
  const years = (ticks * currentRate(world)) / TICKS_PER_SIMULATED_YEAR;
  if (years <= 0) return;
  for (const agent of world.agents) {
    if (!agent.alive) continue;
    const currentAge = Number.isFinite(agent.ageYears) ? Math.max(0, agent.ageYears) : 0;
    agent.ageYears = currentAge + years;
  }
}

function emitLifecycleEvent(
  world: WorldState,
  emitted: WorldEvent[],
  agent: Agent,
  kind: string,
  message: string
): void {
  emitted.push({
    id: `event-${kind}-${agent.id}-${world.tick}-${emitted.length}`,
    tick: world.tick,
    agentId: agent.id,
    kind,
    message
  });
}

function isCloseRelative(first: Agent, second: Agent): boolean {
  if (first.id === second.id) return true;
  const firstParents = new Set(first.parentIds ?? []);
  const secondParents = new Set(second.parentIds ?? []);
  return firstParents.has(second.id) ||
    secondParents.has(first.id) ||
    (first.childIds ?? []).includes(second.id) ||
    (second.childIds ?? []).includes(first.id) ||
    [...firstParents].some(parentId => secondParents.has(parentId));
}

function getPartnerRelationship(world: WorldState, firstId: string, secondId: string): boolean {
  return (world.relationships ?? []).some(relationship =>
    relationship.kind === "partner" &&
    ((relationship.firstAgentId === firstId && relationship.secondAgentId === secondId) ||
      (relationship.firstAgentId === secondId && relationship.secondAgentId === firstId))
  );
}

function getHousehold(world: WorldState, agent: Agent): Household | null {
  return (world.households ?? []).find(household => household.id === agent.householdId) ?? null;
}

function getHomeForConception(world: WorldState, household: Household) {
  if (!household.homeBuildingId) return null;
  return world.buildings.find(building =>
    building.id === household.homeBuildingId && building.status === "complete"
  ) ?? null;
}

export type ConceptionBlocker =
  | "inhabitant-unavailable"
  | "partner-unavailable"
  | "no-partner"
  | "eligible-age"
  | "incompatible-pair"
  | "not-partnered"
  | "close-relatives"
  | "health-too-low"
  | "pregnancy-active"
  | "birth-cooldown"
  | "population-limit"
  | "food-reserves"
  | "no-household"
  | "different-household"
  | "household-membership"
  | "no-shared-home"
  | "shelter-full";

export interface ConceptionReadiness {
  eligible: boolean;
  blocker: ConceptionBlocker | null;
  message: string;
}

const CONCEPTION_BLOCKER_MESSAGES: Record<ConceptionBlocker, string> = {
  "inhabitant-unavailable": "This inhabitant is not available for family planning.",
  "partner-unavailable": "The recorded partner is not currently available.",
  "no-partner": "No partner is recorded.",
  "eligible-age": "The partners are outside the eligible age range.",
  "incompatible-pair": "The couple does not currently meet the biological eligibility requirements.",
  "not-partnered": "A mutual partnership is required before conception.",
  "close-relatives": "Close relatives cannot conceive together.",
  "health-too-low": "Both partners need health of at least 70.",
  "pregnancy-active": "A pregnancy is already in progress.",
  "birth-cooldown": "The household is still in the recovery period after a birth.",
  "population-limit": "The settlement has reached its safe population limit.",
  "food-reserves": "Food reserves are not stable enough yet.",
  "no-household": "A shared household is required.",
  "different-household": "Both partners must belong to the same household.",
  "household-membership": "Both partners must be recorded as members of their household.",
  "no-shared-home": "A completed shared household shelter is required.",
  "shelter-full": "The shared shelter has no room for another child."
};

function conceptionBlocked(blocker: ConceptionBlocker): ConceptionReadiness {
  return {
    eligible: false,
    blocker,
    message: CONCEPTION_BLOCKER_MESSAGES[blocker]
  };
}

function conceptionReady(): ConceptionReadiness {
  return {
    eligible: true,
    blocker: null,
    message: "Current health, food and household conditions allow conception."
  };
}

/** One authoritative, side-effect-free evaluation shared by simulation and inspection. */
export function getConceptionReadiness(
  world: WorldState,
  gestationalAgentId: string,
  partnerId: string
): ConceptionReadiness {
  const gestational = world.agents.find(agent => agent.id === gestationalAgentId);
  const partner = world.agents.find(agent => agent.id === partnerId);
  if (!gestational || !gestational.alive) return conceptionBlocked("inhabitant-unavailable");
  if (!partner || !partner.alive || gestational.id === partner.id) {
    return conceptionBlocked("partner-unavailable");
  }

  if (getLifeStage(gestational.ageYears) !== "adult" ||
      gestational.ageYears > 45 ||
      partner.ageYears < 18 || partner.ageYears > 80 ||
      getLifeStage(partner.ageYears) === "infant" ||
      getLifeStage(partner.ageYears) === "child" ||
      getLifeStage(partner.ageYears) === "adolescent") {
    return conceptionBlocked("eligible-age");
  }

  if (gestational.reproductiveProfile !== "gestational" ||
      partner.reproductiveProfile !== "fertilising") {
    return conceptionBlocked("incompatible-pair");
  }

  if (gestational.partnerId !== partner.id || partner.partnerId !== gestational.id ||
      !getPartnerRelationship(world, gestational.id, partner.id)) {
    return conceptionBlocked("not-partnered");
  }
  if (isCloseRelative(gestational, partner)) return conceptionBlocked("close-relatives");

  if (gestational.needs.health < 70 || partner.needs.health < 70) {
    return conceptionBlocked("health-too-low");
  }
  if (gestational.pregnancy || partner.pregnancy) {
    return conceptionBlocked("pregnancy-active");
  }
  if ((gestational.lastBirthTick ?? -MIN_BIRTH_INTERVAL_TICKS) + MIN_BIRTH_INTERVAL_TICKS > world.tick) {
    return conceptionBlocked("birth-cooldown");
  }
  if (world.agents.filter(agent => agent.alive).length >= MAX_LIVING_POPULATION) {
    return conceptionBlocked("population-limit");
  }
  if (getFoodDaysOfCover(world) < MIN_FOOD_COVER_FOR_CONCEPTION_DAYS) {
    return conceptionBlocked("food-reserves");
  }

  const household = getHousehold(world, gestational);
  if (!household) return conceptionBlocked("no-household");
  if (household.id !== partner.householdId) return conceptionBlocked("different-household");
  if (!household.memberIds.includes(gestational.id) ||
      !household.memberIds.includes(partner.id)) {
    return conceptionBlocked("household-membership");
  }

  const home = getHomeForConception(world, household);
  if (!home) return conceptionBlocked("no-shared-home");
  const householdMembers = new Set(household.memberIds);
  const residents = world.agents.filter(agent =>
    agent.alive && (agent.homeId === home.id || householdMembers.has(agent.id))
  );
  const occupied = countHouseholdSlots([...new Map(residents.map(agent => [agent.id, agent])).values()]);
  if (occupied.adults > getAdultShelterCapacity(home) ||
      occupied.dependants >= getDependentShelterCapacity(home)) {
    return conceptionBlocked("shelter-full");
  }

  return conceptionReady();
}

/** Resolves the eligible pair for a selected person without displaying private biological capabilities. */
export function getConceptionReadinessForAgent(
  world: WorldState,
  agentId: string
): ConceptionReadiness {
  const agent = world.agents.find(candidate => candidate.id === agentId);
  if (!agent || !agent.alive) return conceptionBlocked("inhabitant-unavailable");
  if (!agent.partnerId) return conceptionBlocked("no-partner");
  const recordedPartner = world.agents.find(candidate => candidate.id === agent.partnerId);
  if (!recordedPartner || !recordedPartner.alive) return conceptionBlocked("partner-unavailable");

  const gestational = agent.reproductiveProfile === "gestational"
    ? agent
    : recordedPartner.reproductiveProfile === "gestational"
      ? recordedPartner
      : null;
  const fertilising = agent.reproductiveProfile === "fertilising"
    ? agent
    : recordedPartner.reproductiveProfile === "fertilising"
      ? recordedPartner
      : null;
  if (!gestational || !fertilising || gestational.id === fertilising.id) {
    return conceptionBlocked("incompatible-pair");
  }
  return getConceptionReadiness(world, gestational.id, fertilising.id);
}

/** Starts one pregnancy only when the shared eligibility evaluator says conditions are safe. */
export function tryConceive(
  world: WorldState,
  gestationalAgentId: string,
  partnerId: string
): boolean {
  const readiness = getConceptionReadiness(world, gestationalAgentId, partnerId);
  if (!readiness.eligible) return false;
  const gestational = world.agents.find(agent => agent.id === gestationalAgentId);
  const partner = world.agents.find(agent => agent.id === partnerId);
  if (!gestational || !partner) return false;

  gestational.pregnancy = {
    partnerId: partner.id,
    conceivedAtTick: world.tick,
    progressYears: 0
  };
  return true;
}
/** Consider conception once per simulated day; randomness is derived from the world seed and pair. */
export function reviewConceptions(world: WorldState, emitted: WorldEvent[]): Agent[] {
  if (world.tick <= 0 || world.tick % 1_440 !== 0) return [];
  const started: Agent[] = [];
  const relationships = (world.relationships ?? []).filter(item => item.kind === "partner");
  for (const relationship of relationships) {
    const first = world.agents.find(agent => agent.id === relationship.firstAgentId);
    const second = world.agents.find(agent => agent.id === relationship.secondAgentId);
    if (!first || !second) continue;
    const pair = [first, second];
    const gestational = pair.find(agent => agent.reproductiveProfile === "gestational");
    const partner = pair.find(agent => agent.reproductiveProfile === "fertilising");
    if (!gestational || !partner) continue;
    const hash = stableHash(world.seed, `${world.tick}:${gestational.id}:${partner.id}`);
    // 8% daily chance after all eligibility checks: slow enough to avoid instant baby booms.
    if (hash % 100 < 8 && tryConceive(world, gestational.id, partner.id)) {
      started.push(gestational);
      emitLifecycleEvent(world, emitted, gestational, "pregnancy_started",
        gestational.name + " is expecting a child with " + partner.name + ".");
    }
  }
  return started;
}

function stableHash(seed: number, value: string): number {
  let hash = (seed >>> 0) ^ 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function boundedTrait(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function inheritedTrait(world: WorldState, childId: string, key: string, first: number, second: number): number {
  const mutation = ((stableHash(world.seed, childId + ":" + key) % 2_001) / 10_000) - 0.1;
  return boundedTrait((first + second) / 2 + mutation);
}

function inheritedSkill(childId: string, key: keyof AgentSkills, first?: AgentSkills, second?: AgentSkills): number {
  const a = first?.[key] ?? 0;
  const b = second?.[key] ?? 0;
  const variation = ((stableHash(17, childId + ":" + key) % 1_001) / 100) - 5;
  return Math.max(0, Math.min(100, Math.round((a + b) / 2 + variation)));
}

function makeChild(world: WorldState, gestational: Agent, partner: Agent): Agent | null {
  const household = getHousehold(world, gestational);
  if (!household) return null;
  const childId = `child-${gestational.id}-${partner.id}-${world.tick}`;
  if (world.agents.some(agent => agent.id === childId)) return null;
  const x = gestational.x;
  const y = gestational.y;
  const traits = {
    curiosity: inheritedTrait(world, childId, "curiosity", gestational.traits.curiosity, partner.traits.curiosity),
    diligence: inheritedTrait(world, childId, "diligence", gestational.traits.diligence, partner.traits.diligence),
    sociability: inheritedTrait(world, childId, "sociability", gestational.traits.sociability, partner.traits.sociability)
  };
  const skills: AgentSkills = {
    foraging: inheritedSkill(childId, "foraging", gestational.skills, partner.skills),
    fishing: inheritedSkill(childId, "fishing", gestational.skills, partner.skills),
    hauling: inheritedSkill(childId, "hauling", gestational.skills, partner.skills),
    building: inheritedSkill(childId, "building", gestational.skills, partner.skills),
    farming: inheritedSkill(childId, "farming", gestational.skills, partner.skills)
  };
  const reproductiveProfile: ReproductiveProfile = getInitialReproductiveProfile(world.seed, childId);
  const child: Agent = {
    id: childId,
    name: `Child ${world.agents.length + 1}`,
    ageYears: 0,
    x,
    y,
    traits,
    needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    foodFreshness: { food: [], fish: [] },
    role: "generalist",
    memories: [],
    skills,
    roleChangedTick: world.tick,
    reproductiveProfile,
    parentIds: [gestational.id, partner.id],
    childIds: [],
    partnerId: null,
    householdId: household.id,
    pregnancy: null,
    lastBirthTick: null,
    currentGoal: "wait",
    perceptionRadius: 6,
    sightRadius: 4,
    destination: null,
    plannedPath: [],
    movementProgress: 0,
    exploredTiles: [],
    explorationTarget: null,
    explorationComplete: false,
    explorationRecordIndex: -1,
    explorationPublishedCount: 0,
    explorationPhase: "idle",
    starvationTicks: 0,
    dehydrationTicks: 0,
    alive: true,
    homeId: household.homeBuildingId,
    buildingId: null
  };
  world.agents.push(child);
  if (!gestational.childIds) gestational.childIds = [];
  if (!partner.childIds) partner.childIds = [];
  gestational.childIds.push(childId);
  partner.childIds.push(childId);
  if (!household.memberIds.includes(childId)) household.memberIds.push(childId);
  for (const guardian of [gestational, partner]) {
    if (guardian.alive && !household.guardianIds.includes(guardian.id)) household.guardianIds.push(guardian.id);
  }
  gestational.lastBirthTick = world.tick;
  partner.lastBirthTick = world.tick;
  return child;
}

/** Advance gestation only. A birth clears the pregnancy before emitting its one-time event. */
export function advancePregnancies(
  world: WorldState,
  emitted: WorldEvent[],
  ticks = 1
): Agent[] {
  if (!Number.isSafeInteger(ticks) || ticks < 0) {
    throw new RangeError("Pregnancy advancement requires a non-negative whole number of simulation ticks.");
  }
  if (ticks === 0) return [];
  const rate = currentRate(world);
  const progress = (ticks * rate) / TICKS_PER_SIMULATED_YEAR;
  const births: Agent[] = [];
  for (const gestational of [...world.agents]) {
    const pregnancy: PregnancyState | null | undefined = gestational.pregnancy;
    if (!pregnancy) continue;
    if (!gestational.alive) {
      gestational.pregnancy = null;
      continue;
    }
    pregnancy.progressYears = Math.min(GESTATION_YEARS, pregnancy.progressYears + progress);
    if (pregnancy.progressYears < GESTATION_YEARS) continue;
    const partner = world.agents.find(agent => agent.id === pregnancy.partnerId);
    gestational.pregnancy = null;
    if (!partner) continue;
    const child = makeChild(world, gestational, partner);
    if (!child) continue;
    births.push(child);
    emitLifecycleEvent(world, emitted, gestational, "birth",
      gestational.name + " gave birth to " + child.name + ". " + partner.name + " is the other parent.");
  }
  return births;
}

function moveMeal(source: Agent | WorldState["stockpile"], target: Agent, kind: "food" | "fish", tick: number): boolean {
  if (source.inventory[kind] <= 0) return false;
  source.inventory[kind] -= 1;
  target.inventory[kind] += 1;
  source.foodFreshness ??= { food: [], fish: [] };
  target.foodFreshness ??= { food: [], fish: [] };
  const fallbackExpiry = tick + (kind === "food" ? FOOD_SHELF_LIFE_TICKS : FISH_SHELF_LIFE_TICKS);
  const expiry = source.foodFreshness[kind].shift() ?? fallbackExpiry;
  target.foodFreshness[kind].push(expiry);
  target.foodFreshness[kind].sort((left, right) => left - right);
  return true;
}

/** Guardians pass real carried/stored meals to dependent children; shortages are never hidden. */
export function careForDependants(world: WorldState, emitted: WorldEvent[]): number {
  let transfers = 0;
  for (const household of world.households ?? []) {
    const dependants = household.memberIds
      .map(id => world.agents.find(agent => agent.id === id))
      .filter((agent): agent is Agent => Boolean(agent && agent.alive && agent.ageYears < 18 &&
        agent.needs.hunger >= 45 && agent.inventory.food + agent.inventory.fish === 0));
    for (const child of dependants) {
      const guardians = household.guardianIds
        .map(id => world.agents.find(agent => agent.id === id))
        .filter((agent): agent is Agent => Boolean(agent && agent.alive && agent.ageYears >= 18));
      const guardian = guardians
        .filter(candidate => Math.max(Math.abs(candidate.x - child.x), Math.abs(candidate.y - child.y)) <= 4 ||
          (candidate.homeId !== null && candidate.homeId === child.homeId))
        .sort((a, b) =>
          Math.hypot(a.x - child.x, a.y - child.y) - Math.hypot(b.x - child.x, b.y - child.y)
        )[0];
      let moved = false;
      if (guardian) {
        moved = moveMeal(guardian, child, "food", world.tick) ||
          moveMeal(guardian, child, "fish", world.tick);
      }
      if (!moved && guardian &&
          Math.max(Math.abs(guardian.x - world.stockpile.x), Math.abs(guardian.y - world.stockpile.y)) <= 2) {
        moved = moveMeal(world.stockpile, child, "food", world.tick) ||
          moveMeal(world.stockpile, child, "fish", world.tick);
      }
      if (moved) {
        transfers += 1;
        emitLifecycleEvent(world, emitted, guardian ?? child, "child_fed",
          (guardian?.name ?? "The household") + " gave " + child.name + " a stored meal.");
      }
    }
  }
  return transfers;
}

/** Natural mortality rises gradually after 65 and is certain at 90; one deterministic check per day. */
export function resolveNaturalDeaths(world: WorldState, emitted: WorldEvent[]): Agent[] {
  if (world.tick <= 0 || world.tick % 1_440 !== 0) return [];
  const deaths: Agent[] = [];
  for (const agent of world.agents) {
    if (!agent.alive || agent.ageYears < 65) continue;
    const hazard = agent.ageYears >= 90
      ? 1
      : Math.min(0.02, 0.000005 * (agent.ageYears - 65) ** 2);
    const roll = stableHash(world.seed, `natural-death:${agent.id}:${world.tick}`) / 0xffffffff;
    if (roll >= hazard) continue;
    agent.alive = false;
    agent.needs.health = 0;
    for (const household of world.households ?? []) {
      household.guardianIds = household.guardianIds.filter(id => id !== agent.id);
    }
    deaths.push(agent);
    emitLifecycleEvent(world, emitted, agent, "natural_death",
      agent.name + " died of natural causes at age " + Math.floor(agent.ageYears) + ".");
  }
  return deaths;
}
