import { computeVisibleTiles } from "./vision";
import type { Agent, AgentSkills, WorldState } from "./types";

const MAX_MAP_NOTES_PER_PERSON_PER_MEETING = 48;
const MAX_SOCIAL_DISTANCE = 3;
const MIN_MENTORING_SKILL_GAP = 10;
const SKILL_LEARNING_PER_MEETING = 0.2;
const WORK_SKILLS = ["foraging", "fishing", "hauling", "building", "farming"] as const satisfies readonly (keyof AgentSkills)[];

export interface MapKnowledgeExchange {
  firstAgentId: string;
  secondAgentId: string;
  /** Total new map notes received by both participants during this meeting. */
  sharedTileCount: number;
  teacherId?: string;
  learnerId?: string;
  taughtSkill?: keyof AgentSkills;
}

function manhattanDistance(first: Agent, second: Agent): number {
  return Math.abs(first.x - second.x) + Math.abs(first.y - second.y);
}

function socialRange(first: Agent, second: Agent): number {
  const firstSociability = Number.isFinite(first.traits.sociability)
    ? Math.max(0, Math.min(1, first.traits.sociability))
    : 0;
  const secondSociability = Number.isFinite(second.traits.sociability)
    ? Math.max(0, Math.min(1, second.traits.sociability))
    : 0;
  return 1 + Math.floor(Math.min(firstSociability, secondSociability) * 2);
}

/**
 * Nearby inhabitants compare private map notes during a periodic social encounter.
 * Only knowledge already held by one participant can be transferred. Notes remain
 * private to the people who meet until one of them returns and publishes them.
 */
export function exchangeNearbyMapKnowledge(world: WorldState): MapKnowledgeExchange[] {
  const residents = world.agents.filter((agent) => agent.alive);
  if (residents.length < 2) return [];

  const settlementKnowledge = new Set(world.exploredTiles ?? []);
  const snapshots = new Map<Agent, Set<number>>();
  const pendingNotes = new Map<Agent, Set<number>>();
  const visibleTiles = new Map<Agent, Set<number>>();
  const skillSnapshots = new Map<Agent, AgentSkills>();
  const mentoredAgents = new Set<Agent>();

  const notesKnownAtStart = (agent: Agent): Set<number> => {
    let known = snapshots.get(agent);
    if (!known) {
      known = new Set(agent.exploredTiles ?? []);
      snapshots.set(agent, known);
    }
    return known;
  };

  const skillsKnownAtStart = (agent: Agent): AgentSkills => {
    let skills = skillSnapshots.get(agent);
    if (!skills) {
      skills = {
        foraging: agent.skills?.foraging ?? 0,
        fishing: agent.skills?.fishing ?? 0,
        hauling: agent.skills?.hauling ?? 0,
        building: agent.skills?.building ?? 0,
        farming: agent.skills?.farming ?? 0
      };
      skillSnapshots.set(agent, skills);
    }
    return skills;
  };

  const chooseMentorship = (
    first: Agent,
    second: Agent
  ): { teacher: Agent; learner: Agent; skill: keyof AgentSkills } | null => {
    const firstSkills = skillsKnownAtStart(first);
    const secondSkills = skillsKnownAtStart(second);
    let best: { teacher: Agent; learner: Agent; skill: keyof AgentSkills; gap: number } | null = null;
    for (const skill of WORK_SKILLS) {
      const firstGap = firstSkills[skill] - secondSkills[skill];
      if (firstGap >= MIN_MENTORING_SKILL_GAP && (!best || firstGap > best.gap)) {
        best = { teacher: first, learner: second, skill, gap: firstGap };
      }
      const secondGap = secondSkills[skill] - firstSkills[skill];
      if (secondGap >= MIN_MENTORING_SKILL_GAP && (!best || secondGap > best.gap)) {
        best = { teacher: second, learner: first, skill, gap: secondGap };
      }
    }
    return best ? { teacher: best.teacher, learner: best.learner, skill: best.skill } : null;
  };

  const visibleFrom = (agent: Agent): Set<number> => {
    let visible = visibleTiles.get(agent);
    if (!visible) {
      visible = new Set(computeVisibleTiles(world, agent, MAX_SOCIAL_DISTANCE)
        .map((point) => point.y * world.width + point.x));
      visibleTiles.set(agent, visible);
    }
    return visible;
  };

  const notesToShare = (source: Agent, recipient: Agent): number => {
    const sourceNotes = notesKnownAtStart(source);
    const recipientNotes = notesKnownAtStart(recipient);
    let pending = pendingNotes.get(recipient);
    if (!pending) {
      pending = new Set<number>();
      pendingNotes.set(recipient, pending);
    }

    let shared = 0;
    for (const tileIndex of sourceNotes) {
      if (
        settlementKnowledge.has(tileIndex) ||
        recipientNotes.has(tileIndex) ||
        pending.has(tileIndex)
      ) continue;
      if (pending.size >= MAX_MAP_NOTES_PER_PERSON_PER_MEETING) break;
      pending.add(tileIndex);
      shared += 1;
    }
    return shared;
  };

  const exchanges: MapKnowledgeExchange[] = [];
  for (let firstIndex = 0; firstIndex < residents.length; firstIndex += 1) {
    const first = residents[firstIndex];
    if (!first) continue;
    for (let secondIndex = firstIndex + 1; secondIndex < residents.length; secondIndex += 1) {
      const second = residents[secondIndex];
      if (!second) continue;

      const range = socialRange(first, second);
      if (manhattanDistance(first, second) > range) continue;

      const firstTile = first.y * world.width + first.x;
      const secondTile = second.y * world.width + second.x;
      // A conversation requires that both inhabitants can actually see one another.
      if (!visibleFrom(first).has(secondTile) || !visibleFrom(second).has(firstTile)) continue;

      const sharedTileCount =
        notesToShare(first, second) + notesToShare(second, first);
      let mentorship: ReturnType<typeof chooseMentorship> = null;
      if (!mentoredAgents.has(first) && !mentoredAgents.has(second)) {
        mentorship = chooseMentorship(first, second);
      }
      if (mentorship) {
        mentoredAgents.add(mentorship.teacher);
        mentoredAgents.add(mentorship.learner);
        const learnerSkills = mentorship.learner.skills ?? {
          foraging: 0, fishing: 0, hauling: 0, building: 0, farming: 0
        };
        mentorship.learner.skills = { ...learnerSkills };
        mentorship.learner.skills[mentorship.skill] = Math.min(
          100,
          mentorship.learner.skills[mentorship.skill] + SKILL_LEARNING_PER_MEETING
        );
      }
      if (sharedTileCount > 0 || mentorship) {
        exchanges.push({
          firstAgentId: first.id,
          secondAgentId: second.id,
          sharedTileCount,
          ...(mentorship ? {
            teacherId: mentorship.teacher.id,
            learnerId: mentorship.learner.id,
            taughtSkill: mentorship.skill
          } : {})
        });
      }
    }
  }

  // Apply transfers only after all pairs have been considered. A villager cannot
  // pass on newly received notes again during the same encounter interval.
  for (const [agent, notes] of pendingNotes) {
    if (notes.size === 0) continue;
    const memory = agent.exploredTiles ?? (agent.exploredTiles = []);
    for (const tileIndex of notes) memory.push(tileIndex);
    // New information may reveal an unexplored frontier worth visiting.
    agent.explorationComplete = false;
  }

  return exchanges;
}
