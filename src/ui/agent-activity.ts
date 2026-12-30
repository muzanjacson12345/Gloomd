import type { Agent, AgentGoal, AgentRole, WorkReservation } from "../core/types";
import { ROLE_VISUALS } from "../core/role-visuals";
import type { FarmPlot } from "../core/types";
import { buildWorkforceDashboard } from "./workforce-dashboard";
import { renderWorkforceDashboard } from "./workforce-dashboard-view";
import type { AppShell } from "./app-shell";

const GOAL_LABELS: Record<AgentGoal, string> = {
  seek_food: "Searching for food",
  seek_fish: "Looking for a fishing spot",
  fish: "Fishing",
  gather: "Gathering food",
  eat: "Eating",
  seek_water: "Finding water",
  drink: "Drinking",
  rest: "Resting",
  sleep: "Sleeping at home",
  explore: "Exploring",
  gather_wood: "Gathering wood",
  gather_stone: "Gathering stone",
  deliver_resources: "Hauling to stockpile",
  deliver_food: "Delivering food to storage",
  seek_shared_food: "Walking to communal food",
  collect_ration: "Collecting a meal",
  search_resources: "Searching for building materials",
  wait_for_materials: "Looking for available wood or stone",
  find_build_site: "Finding a building site",
  build_shelter: "Building a shelter",
  prepare_field: "Preparing a field",
  plant_crop: "Planting crops",
  tend_crop: "Tending crops",
  harvest_crop: "Harvesting crops",
  clear_failed_field: "Clearing a failed field",
  wait_for_crops: "Waiting for crops to grow",
  wait: "Idle — no useful task available nearby"
};

export function formatAgentGoal(goal: AgentGoal): string {
  return GOAL_LABELS[goal];
}

export function formatActivityDistribution(agents: readonly Agent[]): string {
  const counts = new Map<string, number>();
  for (const agent of agents) {
    if (agent.alive) {
      const label = formatAgentGoal(agent.currentGoal);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((left, right) =>
    right[1] - left[1] || left[0].localeCompare(right[0])
  ).slice(0, 4).map(([label, count]) => `${label} ${count}`).join(" · ") || "NO CURRENT ACTIVITIES";
}

export function formatAgentWorkReason(reservation?: Pick<WorkReservation, "reason">): string {
  return reservation?.reason ? "WHY " + reservation.reason : "NO RESERVED WORKSITE";
}

export function formatAgentDestination(agent: Pick<Agent, "destination">): string {
  return agent.destination
    ? "DESTINATION " + (agent.destination.x + 1) + ", " + (agent.destination.y + 1)
    : "NO ACTIVE DESTINATION";
}

export function formatAgentLoad(agent: Pick<Agent, "inventory">): string {
  const load = [
    agent.inventory.food > 0 ? agent.inventory.food + " food" : "",
    agent.inventory.fish > 0 ? agent.inventory.fish + " fish" : "",
    agent.inventory.wood > 0 ? agent.inventory.wood + " wood" : "",
    agent.inventory.stone > 0 ? agent.inventory.stone + " stone" : ""
  ].filter(Boolean).join(" · ");
  return load ? "CARRYING " + load : "CARRYING NOTHING";
}

export function formatJobDistribution(agents: readonly Agent[]): string {
  const counts: Record<AgentRole, number> = {
    forager: 0,
    fisher: 0,
    farmer: 0,
    hauler: 0,
    builder: 0,
    generalist: 0
  };
  for (const agent of agents) {
    if (agent.alive) counts[agent.role] += 1;
  }

  return (Object.keys(ROLE_VISUALS) as AgentRole[])
    .filter((role) => counts[role] > 0)
    .map((role) => `${ROLE_VISUALS[role].label} ${counts[role]}`)
    .join(" · ") || "NO ACTIVE JOBS";
}

export function renderAgentActivity(
  shell: AppShell,
  agents: readonly Agent[],
  reservations: readonly WorkReservation[] = [],
  farmPlots: readonly FarmPlot[] = [],
  farmSeedBank = 0
): void {
  const living = agents.filter((agent) => agent.alive);
  shell.activityCount.textContent = `${living.length.toString().padStart(2, "0")} ALIVE`;
  shell.activityJobs.textContent = formatJobDistribution(living);
  shell.activityTasks.textContent = formatActivityDistribution(living);
  renderWorkforceDashboard(shell.workforceDashboard, buildWorkforceDashboard(living, farmPlots, farmSeedBank));
  shell.activityList.replaceChildren();

  if (living.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-event";
    empty.textContent = "No living inhabitants remain.";
    shell.activityList.append(empty);
    return;
  }

  const ordered = [...living].sort((left, right) => left.currentGoal.localeCompare(right.currentGoal) || left.role.localeCompare(right.role) || left.name.localeCompare(right.name));
  const reservationByAgent = new Map(reservations.map((reservation) => [reservation.agentId, reservation]));
  for (const agent of ordered) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const identity = document.createElement("span");
    const name = document.createElement("strong");
    const role = document.createElement("span");
    const task = document.createElement("span");
    const destination = document.createElement("span");
    const carrying = document.createElement("span");
    const reason = document.createElement("span");

    row.className = "activity-item";
    button.className = "activity-row";
    button.type = "button";
    button.dataset.agentId = agent.id;
    button.setAttribute(
      "aria-label",
      `${agent.name}, ${agent.role}, ${formatAgentGoal(agent.currentGoal)}. ${formatAgentDestination(agent)}. ${formatAgentLoad(agent)}. ${formatAgentWorkReason(reservationByAgent.get(agent.id))}. Select to inspect.`
    );
    identity.className = "activity-identity";
    name.className = "activity-name";
    name.textContent = agent.name;
    role.className = "activity-role";
    role.textContent = ROLE_VISUALS[agent.role].label;
    task.className = "activity-task";
    task.textContent = formatAgentGoal(agent.currentGoal);
    task.dataset.goal = agent.currentGoal;
    destination.className = "activity-destination";
    destination.textContent = formatAgentDestination(agent);
    carrying.className = "activity-carrying";
    carrying.textContent = formatAgentLoad(agent);
    reason.className = "activity-reason";
    reason.hidden = !reservationByAgent.get(agent.id)?.reason;
    reason.textContent = formatAgentWorkReason(reservationByAgent.get(agent.id));

    identity.append(name, role);
    const detail = document.createElement("span");
    detail.className = "activity-detail";
    detail.append(task, destination, carrying, reason);
    button.append(identity, detail);
    row.append(button);
    shell.activityList.append(row);
  }
}
