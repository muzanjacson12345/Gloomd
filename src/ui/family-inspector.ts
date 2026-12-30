import type { Agent, Building, Household, LifeStage, WorldState } from "../core/types";
import { GESTATION_YEARS, getConceptionReadinessForAgent, getLifeStage, type ConceptionReadiness } from "../core/lifecycle";
import { countHouseholdSlots, getAdultShelterCapacity, getDependentShelterCapacity } from "../core/shelter-capacity";

export interface FamilyInspectorContext {
  agents: readonly Agent[];
  households?: readonly Household[];
  buildings?: readonly Building[];
  world?: WorldState;
}

export interface HouseholdInspectorSummary {
  livingMembers: number;
  capacity: number | null;
  adultMembers: number;
  dependentMembers: number;
  adultCapacity: number | null;
  dependentCapacity: number | null;
  shelterStatus: "shared shelter" | "under construction" | "no shelter" | "unknown shelter" | "not recorded";
  label: string;
}

export interface PregnancyInspectorSummary {
  progressPercent: number;
  partner: string;
}

export interface FamilyInspectorModel {
  lifeStage: LifeStage;
  ageLabel: string;
  partner: string;
  parents: string[];
  children: string[];
  household: HouseholdInspectorSummary;
  pregnancy: PregnancyInspectorSummary | null;
  conception: ConceptionReadiness | null;
}

function personLabel(id: string, agentsById: ReadonlyMap<string, Agent>): string {
  const person = agentsById.get(id);
  if (!person) return "UNKNOWN";
  const name = person.name.trim() || "UNNAMED";
  return person.alive ? name : name + " (DECEASED)";
}

function uniqueIds(ids: readonly string[] | undefined): string[] {
  return [...new Set((ids ?? []).filter((id): id is string => typeof id === "string" && id.length > 0))];
}

function describeHousehold(
  agent: Agent,
  context: FamilyInspectorContext,
  agentsById: ReadonlyMap<string, Agent>
): HouseholdInspectorSummary {
  const household = context.households?.find(item => item.id === agent.householdId);
  if (!household) {
    const label = agent.householdId ? "HOUSEHOLD RECORD UNAVAILABLE" : "NO FAMILY RECORD";
    return {
      livingMembers: 0, capacity: null, adultMembers: 0, dependentMembers: 0,
      adultCapacity: null, dependentCapacity: null, shelterStatus: "not recorded", label
    };
  }
  const memberIds = uniqueIds(household.memberIds);
  const members = memberIds.map(id => agentsById.get(id)).filter((person): person is Agent =>
    Boolean(person?.alive)
  );
  const livingMembers = members.length;
  const slots = countHouseholdSlots(members);

  if (!household.homeBuildingId) {
    return {
      livingMembers, capacity: null,
      adultMembers: slots.adults, dependentMembers: slots.dependants,
      adultCapacity: null, dependentCapacity: null,
      shelterStatus: "no shelter",
      label: slots.adults + " ADULTS · " + slots.dependants + " DEPENDANTS · NO SHARED SHELTER"
    };
  }

  const building = context.buildings?.find(item => item.id === household.homeBuildingId);
  if (!building) {
    return {
      livingMembers, capacity: null,
      adultMembers: slots.adults, dependentMembers: slots.dependants,
      adultCapacity: null, dependentCapacity: null,
      shelterStatus: "unknown shelter", label: "SHELTER RECORD UNAVAILABLE"
    };
  }

  const adultCapacity = getAdultShelterCapacity(building);
  const dependentCapacity = getDependentShelterCapacity(building);
  const shelterStatus = building.status === "complete" ? "shared shelter" : "under construction";
  const suffix = shelterStatus === "shared shelter" ? "SHARED SHELTER" : "UNDER CONSTRUCTION";
  return {
    livingMembers,
    capacity: adultCapacity + dependentCapacity,
    adultMembers: slots.adults,
    dependentMembers: slots.dependants,
    adultCapacity,
    dependentCapacity,
    shelterStatus,
    label: slots.adults + " / " + adultCapacity + " ADULTS · " +
      slots.dependants + " / " + dependentCapacity + " DEPENDANTS · " + suffix
  };
}

/** Resolves only saved family links; it never guesses or creates relatives. */
export function buildFamilyInspectorModel(
  agent: Agent,
  context: FamilyInspectorContext
): FamilyInspectorModel {
  const agentsById = new Map(context.agents.map(person => [person.id, person]));
  const age = Number.isFinite(agent.ageYears) ? Math.max(0, agent.ageYears) : 0;
  const pregnancy = agent.pregnancy ?? null;
  const pregnancyProgress = pregnancy && Number.isFinite(pregnancy.progressYears)
    ? pregnancy.progressYears / GESTATION_YEARS
    : 0;
  const world = context.world ??
    ("tick" in context && "stockpile" in context ? context as WorldState : null);
  const conception = world && !pregnancy && (getLifeStage(age) === "adult" || getLifeStage(age) === "elder")
    ? getConceptionReadinessForAgent(world, agent.id)
    : null;

  return {
    lifeStage: getLifeStage(age),
    ageLabel: Number(age.toFixed(1)) + " YEARS",
    partner: agent.partnerId ? personLabel(agent.partnerId, agentsById) : "NONE RECORDED",
    parents: uniqueIds(agent.parentIds).map(id => personLabel(id, agentsById)),
    children: uniqueIds(agent.childIds).map(id => personLabel(id, agentsById)),
    household: describeHousehold(agent, context, agentsById),
    pregnancy: pregnancy
      ? {
          progressPercent: Math.round(Math.max(0, Math.min(1, pregnancyProgress)) * 100),
          partner: personLabel(pregnancy.partnerId, agentsById)
        }
      : null,
    conception
  };
}

function appendRow(target: HTMLElement, label: string, value: string): void {
  const row = document.createElement("div");
  row.className = "inspector-detail-row";
  const caption = document.createElement("span");
  caption.textContent = label;
  const reading = document.createElement("strong");
  reading.textContent = value;
  row.append(caption, reading);
  target.append(row);
}

/** Renders a compact view from existing world data; no timers or simulation updates. */
export function renderFamilyInspector(target: HTMLElement, model: FamilyInspectorModel | null): void {
  target.replaceChildren();
  target.hidden = model === null;
  if (!model) return;

  const heading = document.createElement("div");
  heading.className = "inspector-detail-heading";
  heading.textContent = "LIFE & FAMILY";
  target.append(heading);

  appendRow(target, "LIFE STAGE", model.lifeStage.toUpperCase() + " · " + model.ageLabel);
  appendRow(target, "PARTNER", model.partner);
  appendRow(target, "PARENTS", model.parents.length > 0 ? model.parents.join(" · ") : "NONE RECORDED");
  appendRow(target, "CHILDREN", model.children.length > 0 ? model.children.join(" · ") : "NONE RECORDED");
  appendRow(target, "HOUSEHOLD", model.household.label);
  if (model.conception) {
    appendRow(target, "FAMILY GROWTH", model.conception.message);
  }

  if (model.pregnancy) {
    const section = document.createElement("div");
    section.className = "inspector-family-progress";
    const line = document.createElement("div");
    line.className = "inspector-detail-row";
    const caption = document.createElement("span");
    caption.textContent = "PREGNANCY";
    const value = document.createElement("strong");
    value.textContent = model.pregnancy.progressPercent + "%";
    line.append(caption, value);

    const partner = document.createElement("div");
    partner.className = "inspector-detail-row";
    const partnerCaption = document.createElement("span");
    partnerCaption.textContent = "CO-PARENT";
    const partnerValue = document.createElement("strong");
    partnerValue.textContent = model.pregnancy.partner;
    partner.append(partnerCaption, partnerValue);

    const progress = document.createElement("progress");
    progress.className = "workforce-progress";
    progress.max = 100;
    progress.value = model.pregnancy.progressPercent;
    progress.setAttribute("aria-label", "Pregnancy progress: " + model.pregnancy.progressPercent + "%");
    section.append(line, progress, partner);
    target.append(section);
  }
}
