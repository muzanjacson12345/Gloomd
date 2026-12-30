import type { Agent, AgentRole, FarmPlot, FarmPlotStage, AgentGoal, LifeStage } from "../core/types";
import { getLifeStage } from "../core/lifecycle";
import { ROLE_VISUALS } from "../core/role-visuals";
import { getNeedCondition, type ConditionLevel, type NeedKind } from "./condition-metrics";

export interface ConditionCounts {
  healthy: number;
  strained: number;
  critical: number;
}

export interface OccupationMetric {
  role: AgentRole;
  label: string;
  count: number;
  percentage: number;
}

export interface LifeStageMetric {
  stage: LifeStage;
  count: number;
  percentage: number;
}

export interface ActivityMetric {
  goal: AgentGoal;
  count: number;
  percentage: number;
}

export interface WorkforceDashboardModel {
  livingCount: number;
  occupations: OccupationMetric[];
  lifeStages: LifeStageMetric[];
  pregnantCount: number;
  overall: Record<NeedKind, ConditionCounts>;
  farmers: {
    count: number;
    percentage: number;
    health: ConditionCounts;
    hunger: ConditionCounts;
    thirst: ConditionCounts;
    energy: ConditionCounts;
    working: number;
    travelling: number;
    sleeping: number;
    resting: number;
    waitingForCrops: number;
    idle: number;
  };
  activities: ActivityMetric[];
  farmStages: Record<FarmPlotStage, number>;
  seedBank: number;
}

const ROLES: readonly AgentRole[] = [
  "forager", "fisher", "farmer", "hauler", "builder", "generalist"
];

const NEEDS: readonly NeedKind[] = ["health", "hunger", "thirst", "energy"];
const LIFE_STAGES: readonly LifeStage[] = ["infant", "child", "adolescent", "adult", "elder"];

function emptyConditions(): ConditionCounts {
  return { healthy: 0, strained: 0, critical: 0 };
}

function summariseCondition(agents: readonly Agent[], need: NeedKind): ConditionCounts {
  const counts = emptyConditions();
  for (const agent of agents) {
    const level: ConditionLevel = getNeedCondition(need, agent.needs[need]);
    counts[level] += 1;
  }
  return counts;
}

function percentage(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 100) : 0;
}

function emptyFarmStages(): Record<FarmPlotStage, number> {
  return { prepared: 0, growing: 0, ready: 0, withered: 0 };
}

export function buildWorkforceDashboard(
  agents: readonly Agent[],
  farmPlots: readonly FarmPlot[] = [],
  farmSeedBank = 0
): WorkforceDashboardModel {
  const living = agents.filter(agent => agent.alive);
  const livingCount = living.length;
  const farmers = living.filter(agent => agent.role === "farmer");
  const lifeStageCounts: Record<LifeStage, number> = {
    infant: 0,
    child: 0,
    adolescent: 0,
    adult: 0,
    elder: 0
  };
  let pregnantCount = 0;
  for (const agent of living) {
    const age = Number.isFinite(agent.ageYears) ? Math.max(0, agent.ageYears) : 0;
    lifeStageCounts[getLifeStage(age)] += 1;
    if (agent.pregnancy) pregnantCount += 1;
  }
  const lifeStages: LifeStageMetric[] = LIFE_STAGES.map(stage => ({
    stage,
    count: lifeStageCounts[stage],
    percentage: percentage(lifeStageCounts[stage], livingCount)
  }));
  const occupations: OccupationMetric[] = ROLES.map(role => {
    const count = living.filter(agent => agent.role === role).length;
    return { role, label: ROLE_VISUALS[role].label, count, percentage: percentage(count, livingCount) };
  });

  const overall = Object.fromEntries(
    NEEDS.map(need => [need, summariseCondition(living, need)])
  ) as Record<NeedKind, ConditionCounts>;

  const activitiesByGoal = new Map<AgentGoal, number>();
  for (const agent of living) {
    activitiesByGoal.set(agent.currentGoal, (activitiesByGoal.get(agent.currentGoal) ?? 0) + 1);
  }
  const activities: ActivityMetric[] = [...activitiesByGoal.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, 5)
    .map(([goal, count]) => ({ goal, count, percentage: percentage(count, livingCount) }));

  const farmStages = emptyFarmStages();
  for (const plot of farmPlots) farmStages[plot.stage] += 1;

  let working = 0;
  let travelling = 0;
  let sleeping = 0;
  let resting = 0;
  let waitingForCrops = 0;
  let idle = 0;
  for (const farmer of farmers) {
    if (farmer.currentGoal === "sleep") sleeping += 1;
    else if (farmer.currentGoal === "rest") resting += 1;
    else if (farmer.currentGoal === "wait_for_crops") waitingForCrops += 1;
    else if (farmer.currentGoal === "wait") idle += 1;
    else if (farmer.destination) travelling += 1;
    else working += 1;
  }

  return {
    livingCount,
    occupations,
    lifeStages,
    pregnantCount,
    overall,
    farmers: {
      count: farmers.length,
      percentage: percentage(farmers.length, livingCount),
      health: summariseCondition(farmers, "health"),
      hunger: summariseCondition(farmers, "hunger"),
      thirst: summariseCondition(farmers, "thirst"),
      energy: summariseCondition(farmers, "energy"),
      working,
      travelling,
      sleeping,
      resting,
      waitingForCrops,
      idle
    },
    activities,
    farmStages,
    seedBank: Number.isFinite(farmSeedBank) ? Math.max(0, Math.floor(farmSeedBank)) : 0
  };
}
