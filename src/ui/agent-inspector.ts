import type { Agent, WorkReservation } from "../core/types";
import type { AppShell, AgentNeed } from "./app-shell";
import { formatAgentGoal } from "./agent-activity";
import { ROLE_VISUALS } from "../core/role-visuals";
import { getNeedCondition } from "./condition-metrics";
import { buildFamilyInspectorModel, renderFamilyInspector } from "./family-inspector";
import type { FamilyInspectorContext } from "./family-inspector";

const NEEDS: readonly AgentNeed[] = ["hunger", "thirst", "energy", "health"];

export function renderAgentInspector(shell: AppShell, agent: Agent | null, reservation?: WorkReservation | null, familyContext?: FamilyInspectorContext): void {
  shell.inspector.hidden = agent === null;
  shell.inspectorAgentContent.hidden = false;
  shell.inspectorDetails.hidden = true;
  shell.inspectorDetails.replaceChildren();
  renderFamilyInspector(shell.inspectorFamily, agent && familyContext ? buildFamilyInspectorModel(agent, familyContext) : null);
  if (!agent) return;
  shell.inspectorName.textContent = agent.name;
  shell.inspectorMeta.textContent = `AGE ${agent.ageYears} · ${ROLE_VISUALS[agent.role].label}`;
  shell.inspectorGoal.textContent = formatAgentGoal(agent.currentGoal);
  shell.inspectorReason.textContent = reservation?.reason ?? "No exclusive worksite assigned; choosing the next useful action.";
  shell.inspectorLocation.textContent = `${agent.x + 1}, ${agent.y + 1}`;
  shell.inspectorHome.textContent = agent.homeId !== null
    ? "SHELTER"
    : agent.buildingId !== null
      ? "UNDER CONSTRUCTION"
      : "NONE";
  shell.inspectorInventory.textContent = `${agent.inventory.food} food · ${agent.inventory.fish} fish · ${agent.inventory.wood} wood · ${agent.inventory.stone} stone`;
  shell.inspectorMemories.replaceChildren();
  const recentMemories = [...(agent.memories ?? [])]
    .sort((left, right) =>
      (right.learnedAtTick ?? right.tick) - (left.learnedAtTick ?? left.tick) ||
      right.tick - left.tick
    ).slice(0, 5);
  if (recentMemories.length === 0) {
    const empty = document.createElement("li");
    empty.className = "inspector-memory-empty";
    empty.textContent = "No recorded experiences yet.";
    shell.inspectorMemories.append(empty);
  } else {
    for (const memory of recentMemories) {
      const item = document.createElement("li");
      const meta = document.createElement("span");
      const summary = document.createElement("p");
      const when = memory.learnedAtTick ?? memory.tick;
      const day = Math.floor(when / 1_440) + 1;
      const hour = Math.floor((when % 1_440) / 60).toString().padStart(2, "0");
      const minute = (when % 60).toString().padStart(2, "0");
      const source = memory.sourceAgentName ? ` · FROM ${memory.sourceAgentName}` : "";
      item.className = "inspector-memory-item";
      meta.className = "inspector-memory-meta";
      meta.textContent = `DAY ${day} · ${hour}:${minute}${source}`;
      summary.className = "inspector-memory-summary";
      summary.textContent = memory.summary;
      item.append(meta, summary);
      shell.inspectorMemories.append(item);
    }
  }
  for (const need of NEEDS) {
    const value = Math.max(0, Math.min(100, agent.needs[need]));
    shell.needs[need].fill.style.width = `${value}%`;
    shell.needs[need].value.textContent = `${Math.round(value)}%`;
    shell.needs[need].fill.dataset.level = getNeedCondition(need, value);
  }
}
