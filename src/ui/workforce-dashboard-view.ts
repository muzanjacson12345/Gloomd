import type { WorkforceDashboardModel, ConditionCounts, OccupationMetric, ActivityMetric } from "./workforce-dashboard";
import { formatAgentGoal } from "./agent-activity";

function addText(parent: HTMLElement, tag: string, className: string, value: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  parent.append(element);
  return element;
}

function appendConditionCounts(target: HTMLElement, title: string, counts: ConditionCounts): void {
  const section = document.createElement("div");
  section.className = "workforce-condition-group";
  addText(section, "span", "workforce-subheading", title);
  const items: Array<[keyof ConditionCounts, string]> = [
    ["healthy", "HEALTHY"], ["strained", "STRAINED"], ["critical", "CRITICAL"]
  ];
  const values = document.createElement("div");
  values.className = "workforce-condition-values";
  for (const [level, label] of items) {
    const item = document.createElement("span");
    item.className = "workforce-condition-chip";
    item.dataset.condition = level;
    const value = document.createElement("strong");
    value.textContent = String(counts[level]);
    const caption = document.createElement("small");
    caption.textContent = label;
    item.append(value, caption);
    values.append(item);
  }
  section.append(values);
  target.append(section);
}

function appendOccupation(target: HTMLElement, metric: OccupationMetric): void {
  const row = document.createElement("div");
  row.className = "workforce-occupation-row";
  const line = document.createElement("div");
  line.className = "workforce-occupation-line";
  addText(line, "span", "workforce-role-label", metric.label);
  addText(line, "span", "workforce-role-value", `${metric.count} · ${metric.percentage}%`);
  const progress = document.createElement("progress");
  progress.className = "workforce-progress";
  progress.max = 100;
  progress.value = metric.percentage;
  progress.setAttribute("aria-label", `${metric.label}: ${metric.count} of the living population, ${metric.percentage}%`);
  row.append(line, progress);
  target.append(row);
}

function appendActivity(target: HTMLElement, metric: ActivityMetric): void {
  const row = document.createElement("div");
  row.className = "workforce-activity-row";
  addText(row, "span", "workforce-activity-label", formatAgentGoal(metric.goal));
  addText(row, "strong", "workforce-activity-value", String(metric.count));
  target.append(row);
}

/** Renders a compact, read-only summary from current simulation values. */
export function renderWorkforceDashboard(target: HTMLElement, model: WorkforceDashboardModel): void {
  target.replaceChildren();
  target.dataset.population = String(model.livingCount);

  const summary = document.createElement("div");
  summary.className = "workforce-overview";
  const title = document.createElement("div");
  title.className = "workforce-overview-title";
  addText(title, "span", "workforce-eyebrow", "LIVING POPULATION");
  addText(title, "strong", "workforce-population-value", String(model.livingCount));
  summary.append(title);
  appendConditionCounts(summary, "HEALTH CONDITION", model.overall.health);
  target.append(summary);

  const lifeSection = document.createElement("section");
  lifeSection.className = "workforce-section workforce-life-section";
  addText(lifeSection, "h3", "workforce-section-heading", "LIFE STAGES");
  const lifeGrid = document.createElement("div");
  lifeGrid.className = "workforce-life-stages";
  for (const metric of model.lifeStages) {
    const item = document.createElement("div");
    item.className = "workforce-life-stage";
    addText(item, "span", "workforce-life-stage-label", metric.stage.toUpperCase());
    addText(item, "strong", "workforce-life-stage-value", String(metric.count) + " · " + metric.percentage + "%");
    const progress = document.createElement("progress");
    progress.className = "workforce-progress";
    progress.max = 100;
    progress.value = metric.percentage;
    progress.setAttribute("aria-label", metric.stage + ": " + metric.count + " inhabitants (" + metric.percentage + "%)");
    item.append(progress);
    lifeGrid.append(item);
  }
  lifeSection.append(lifeGrid);
  const pregnancyRow = document.createElement("div");
  pregnancyRow.className = "workforce-pregnancy-count";
  addText(pregnancyRow, "span", "workforce-subheading", "ACTIVE PREGNANCIES");
  addText(pregnancyRow, "strong", "workforce-activity-value", String(model.pregnantCount));
  lifeSection.append(pregnancyRow);
  target.append(lifeSection);

  const occupationSection = document.createElement("section");
  occupationSection.className = "workforce-section";
  addText(occupationSection, "h3", "workforce-section-heading", "WORKFORCE");
  for (const metric of model.occupations) appendOccupation(occupationSection, metric);
  target.append(occupationSection);

  const farmerSection = document.createElement("section");
  farmerSection.className = "workforce-section workforce-farmer-section";
  const farmerTitle = addText(
    farmerSection, "div", "workforce-farmer-heading",
    `FARMERS · ${model.farmers.count} / ${model.livingCount} · ${model.farmers.percentage}%`
  );
  farmerTitle.setAttribute("aria-label", `${model.farmers.count} farmers, ${model.farmers.percentage}% of the living population`);
  appendConditionCounts(farmerSection, "FARMER HEALTH", model.farmers.health);
  appendConditionCounts(farmerSection, "FARMER HUNGER", model.farmers.hunger);
  const farmerActivity = document.createElement("div");
  farmerActivity.className = "workforce-farmer-activity";
  for (const [label, value] of [
    ["WORKING", model.farmers.working],
    ["TRAVELLING", model.farmers.travelling],
    ["SLEEPING", model.farmers.sleeping],
    ["RESTING", model.farmers.resting],
    ["WAITING FOR CROPS", model.farmers.waitingForCrops],
    ["NO TASK", model.farmers.idle]
  ] as const) {
    const chip = document.createElement("span");
    addText(chip, "strong", "workforce-activity-value", String(value));
    addText(chip, "small", "workforce-subheading", label);
    farmerActivity.append(chip);
  }
  farmerSection.append(farmerActivity);
  target.append(farmerSection);

  const lower = document.createElement("div");
  lower.className = "workforce-lower-grid";
  const activitySection = document.createElement("section");
  activitySection.className = "workforce-section";
  addText(activitySection, "h3", "workforce-section-heading", "DOING NOW");
  if (model.activities.length === 0) {
    addText(activitySection, "p", "workforce-empty", "No living inhabitants.");
  } else {
    for (const metric of model.activities.slice(0, 4)) appendActivity(activitySection, metric);
  }
  const farmSection = document.createElement("section");
  farmSection.className = "workforce-section";
  addText(farmSection, "h3", "workforce-section-heading", "FIELDS");
  const stageLabels: Array<[keyof typeof model.farmStages, string]> = [
    ["growing", "GROWING"], ["ready", "READY"], ["prepared", "PREPARED"], ["withered", "WITHERED"]
  ];
  const stages = document.createElement("div");
  stages.className = "workforce-farm-stages";
  for (const [stage, label] of stageLabels) {
    const chip = document.createElement("span");
    chip.dataset.stage = stage;
    addText(chip, "strong", "workforce-stage-count", String(model.farmStages[stage]));
    addText(chip, "small", "workforce-subheading", label);
    stages.append(chip);
  }
  farmSection.append(stages);
  addText(farmSection, "p", "workforce-seed-bank", `SEEDS · ${model.seedBank}`);
  lower.append(activitySection, farmSection);
  target.append(lower);
}
