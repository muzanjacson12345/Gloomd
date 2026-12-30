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

export function areReproductiveProfilesCompatible(first: Agent, second: Agent): boolean {
  return (first.reproductiveProfile === "gestational" && second.reproductiveProfile === "fertilising") ||
    (first.reproductiveProfile === "fertilising" && second.reproductiveProfile === "gestational");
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
  const previousHouseholds = [...new Map(
    [first.householdId, second.householdId]
      .filter((id): id is string => Boolean(id))
      .map(id => {
        const household = households.find(candidate => candidate.id === id);
        return household ? [household.id, household] as const : null;
      })
      .filter((entry): entry is readonly [string, Household] => entry !== null)
  ).values()];

  // A new partnership creates a new household boundary. Only living dependent
  // children already belonging to either partner's former household move with
  // the couple; parents, siblings and other adults stay where they are.
  const dependentIds = new Set<string>();
  for (const partner of [first, second]) {
    const former = previousHouseholds.find(household => household.id === partner.householdId);
    if (!former) continue;
    for (const memberId of former.memberIds) {
      if (memberId === first.id || memberId === second.id) continue;
      const member = world.agents.find(candidate => candidate.id === memberId);
      if (!member?.alive) continue;
      const stage = getLifeStage(member.ageYears);
      const isDependent = stage === "infant" || stage === "child" || stage === "adolescent";
      const isLinkedChild = (partner.childIds ?? []).includes(member.id) ||
        (member.parentIds ?? []).includes(partner.id);
      if (isDependent && isLinkedChild) dependentIds.add(member.id);
    }
  }

  const memberIds = [...new Set([first.id, second.id, ...dependentIds])].sort((a, b) => a.localeCompare(b));
  const guardianIds = new Set<string>([first.id, second.id]);
  // A biological co-parent or recorded guardian may remain responsible for a
  // child without being moved into the new couple's household.
  for (const former of previousHouseholds) {
    for (const guardianId of former.guardianIds) {
      const guardian = world.agents.find(candidate => candidate.id === guardianId);
      if (!guardian) continue;
      const remainsGuardian = [...dependentIds].some(childId => {
        const child = world.agents.find(candidate => candidate.id === childId);
        return Boolean(child && (
          (child.parentIds ?? []).includes(guardian.id) ||
          (guardian.childIds ?? []).includes(child.id)
        ));
      });
      if (remainsGuardian) guardianIds.add(guardianId);
    }
  }

  const id = `household-${pairKey(first.id, second.id)}`;
  const sharedHome = first.homeId !== null && first.homeId === second.homeId
    ? first.homeId
    : null;
  const household: Household = {
    id,
    memberIds,
    guardianIds: [...guardianIds].sort((a, b) => a.localeCompare(b)),
    homeBuildingId: sharedHome
  };

  const movedMembers = new Set(memberIds);
  for (const former of previousHouseholds) {
    former.memberIds = former.memberIds.filter(memberId => !movedMembers.has(memberId));
    former.guardianIds = former.guardianIds.filter(guardianId =>
      guardianId !== first.id && guardianId !== second.id
    );
  }
  // Remove only empty former household records. Any remaining parents, siblings
  // or other relatives keep their original household and home assignment.
  world.households = households.filter(former =>
    former.id === id || former.memberIds.length > 0
  );
  const existing = world.households.find(candidate => candidate.id === id);
  if (existing) {
    existing.memberIds = memberIds;
    existing.guardianIds = household.guardianIds;
    existing.homeBuildingId = sharedHome;
  } else {
    world.households.push(household);
  }

  for (const memberId of memberIds) {
    const member = world.agents.find(candidate => candidate.id === memberId);
    if (member) member.householdId = id;
  }
  return existing ?? household;
}
/**
 * Bonds grow only when two living adults can actually see one another nearby.
 * Evaluation is throttled to once per simulated hour; it is independent of
 * rendering frames and never scans every pair every frame.
 */
export function updateRelationships(world: WorldState): SocialRelationship[] {
  if (world.tick <= 0 || world.tick % RELATIONSHIP_REVIEW_INTERVAL_TICKS !== 0) return [];

  const relationships = world.relationships ?? (world.relationships = []);
  // Older saves could have promoted incompatible biological profiles. Preserve
  // their bond history but release the mutual-partner lock so either can form
  // a compatible partnership later.
  for (const relationship of relationships) {
    if (relationship.kind !== "partner") continue;
    const first = world.agents.find(agent => agent.id === relationship.firstAgentId);
    const second = world.agents.find(agent => agent.id === relationship.secondAgentId);
    if (first && second && !areReproductiveProfilesCompatible(first, second)) {
      relationship.kind = "bond";
      if (first.partnerId === second.id) first.partnerId = null;
      if (second.partnerId === first.id) second.partnerId = null;
    }
  }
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
      if (!areReproductiveProfilesCompatible(first, second)) continue;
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
