import type {
  Agent,
  Household,
  ReproductiveProfile,
  SocialRelationship,
  WorldState
} from "./types";
import { getLifeStage } from "./lifecycle";
import { computeVisibleTiles } from "./vision";

export const RELATIONSHIP_REVIEW_INTERVAL_TICKS = 60;
export const SOCIAL_CONTACT_RADIUS = 3;
export const PARTNERSHIP_THRESHOLD = 60;
const BOND_GAIN_MIN = 4;
const BOND_GAIN_MAX = 7;

function stableHash(seed: number, value: string): number {
  let hash = (seed >>> 0) ^ 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Reproductive capability is private simulation state. It is deterministic
 * from the world's seed and identity, and is never part of visual styling.
 */
export function getInitialReproductiveProfile(seed: number, agentId: string): ReproductiveProfile {
  const suffix = /(\d+)$/.exec(agentId);
  const bucket = suffix
    ? (Math.abs(seed) + Number(suffix[1])) % 10
    : stableHash(seed, agentId) % 10;
  if (bucket === 0) return "none";
  return bucket % 2 === 0 ? "gestational" : "fertilising";
}

function pairKey(firstId: string, secondId: string): string {
  const [first, second] = [firstId, secondId].sort((left, right) => left.localeCompare(right));
  return `${first}|${second}`;
}

function isRelationshipAgeEligible(agent: Agent): boolean {
  const stage = getLifeStage(agent.ageYears);
  return agent.alive && (stage === "adult" || stage === "elder");
}

export function areCloseRelatives(
  world: WorldState,
  firstAgentId: string,
  secondAgentId: string
): boolean {
  if (firstAgentId === secondAgentId) return true;
  const first = world.agents.find(agent => agent.id === firstAgentId);
  const second = world.agents.find(agent => agent.id === secondAgentId);
  if (!first || !second) return false;

  const firstParents = new Set(first.parentIds ?? []);
  const secondParents = new Set(second.parentIds ?? []);
  if (firstParents.has(second.id) || secondParents.has(first.id)) return true;
  if ((first.childIds ?? []).includes(second.id) || (second.childIds ?? []).includes(first.id)) return true;

  for (const parentId of firstParents) {
    if (secondParents.has(parentId)) return true;
  }
  return false;
}

function ensureHouseholdForPartners(
  world: WorldState,
  first: Agent,
  second: Agent
): Household {
  const households = world.households ?? (world.households = []);
  const firstHousehold = households.find(household => household.id === first.householdId);
  const secondHousehold = households.find(household => household.id === second.householdId);
  let household = firstHousehold ?? secondHousehold;

  if (!household) {
    household = {
      id: `household-${pairKey(first.id, second.id)}`,
      memberIds: [],
      guardianIds: [],
      homeBuildingId: first.homeId !== null && first.homeId === second.homeId ? first.homeId : null
    };
    households.push(household);
  }

  if (firstHousehold && secondHousehold && firstHousehold.id !== secondHousehold.id) {
    for (const memberId of secondHousehold.memberIds) {
      if (!household.memberIds.includes(memberId)) household.memberIds.push(memberId);
      const member = world.agents.find(candidate => candidate.id === memberId);
      if (member) member.householdId = household.id;
    }
    for (const guardianId of secondHousehold.guardianIds) {
      if (!household.guardianIds.includes(guardianId)) household.guardianIds.push(guardianId);
    }
    households.splice(households.indexOf(secondHousehold), 1);
  }

  for (const member of [first, second]) {
    if (!household.memberIds.includes(member.id)) household.memberIds.push(member.id);
    if (member.alive && !household.guardianIds.includes(member.id)) household.guardianIds.push(member.id);
    member.householdId = household.id;
  }
  return household;
}

/**
 * Bonds grow only when two living adults can actually see one another nearby.
 * Evaluation is throttled to once per simulated hour; it is independent of
 * rendering frames and never scans every pair every frame.
 */
export function updateRelationships(world: WorldState): SocialRelationship[] {
  if (world.tick <= 0 || world.tick % RELATIONSHIP_REVIEW_INTERVAL_TICKS !== 0) return [];

  const relationships = world.relationships ?? (world.relationships = []);
  const eligible = world.agents.filter(isRelationshipAgeEligible);
  const visibleByAgent = new Map<string, Set<string>>();
  const visibleKeys = (agent: Agent): Set<string> => {
    const cached = visibleByAgent.get(agent.id);
    if (cached) return cached;
    const keys = new Set(computeVisibleTiles(world, agent, SOCIAL_CONTACT_RADIUS)
      .map(point => `${point.x}:${point.y}`));
    visibleByAgent.set(agent.id, keys);
    return keys;
  };
  const existingByPair = new Map(
    relationships.map(relationship => [
      pairKey(relationship.firstAgentId, relationship.secondAgentId),
      relationship
    ] as const)
  );
  const formed: SocialRelationship[] = [];

  for (let firstIndex = 0; firstIndex < eligible.length; firstIndex += 1) {
    const first = eligible[firstIndex];
    if (!first) continue;
    for (let secondIndex = firstIndex + 1; secondIndex < eligible.length; secondIndex += 1) {
      const second = eligible[secondIndex];
      if (!second || (first.partnerId && first.partnerId !== second.id) ||
          (second.partnerId && second.partnerId !== first.id)) continue;
      if (areCloseRelatives(world, first.id, second.id)) continue;

      const dx = first.x - second.x;
      const dy = first.y - second.y;
      if (dx * dx + dy * dy > SOCIAL_CONTACT_RADIUS * SOCIAL_CONTACT_RADIUS) continue;
      if (!visibleKeys(first).has(`${second.x}:${second.y}`) ||
          !visibleKeys(second).has(`${first.x}:${first.y}`)) continue;

      const key = pairKey(first.id, second.id);
      const existing = existingByPair.get(key);
      let relationship: SocialRelationship;
      if (existing) {
        relationship = existing;
      } else {
        const orderedIds = [first.id, second.id].sort((left, right) => left.localeCompare(right));
        const firstAgentId = orderedIds[0] ?? first.id;
        const secondAgentId = orderedIds[1] ?? second.id;
        const created: SocialRelationship = {
          id: `relationship-${firstAgentId}-${secondAgentId}`,
          firstAgentId,
          secondAgentId,
          kind: "bond",
          strength: 0,
          formedAtTick: world.tick,
          lastContactTick: world.tick
        };
        relationship = created;
        relationships.push(created);
        existingByPair.set(key, created);
      }

      if (relationship.kind === "partner") continue;
      const sociability = Math.max(0, Math.min(1,
        ((first.traits?.sociability ?? 0.5) + (second.traits?.sociability ?? 0.5)) / 2
      ));
      const gain = BOND_GAIN_MIN + sociability * (BOND_GAIN_MAX - BOND_GAIN_MIN);
      relationship.strength = Math.min(100, relationship.strength + gain);
      relationship.lastContactTick = world.tick;

      if (relationship.strength < PARTNERSHIP_THRESHOLD) continue;
      if ((first.partnerId && first.partnerId !== second.id) ||
          (second.partnerId && second.partnerId !== first.id)) continue;

      relationship.kind = "partner";
      relationship.formedAtTick = world.tick;
      first.partnerId = second.id;
      second.partnerId = first.id;
      ensureHouseholdForPartners(world, first, second);
      formed.push(relationship);
    }
  }

  return formed;
}
