import type { ScreenPoint, ViewportSize } from "../render/camera";
import type { WorldObjectSummary } from "./world-inspector";

export const WORLD_HOVER_DELAY_MS = 550;

export interface DelayedWorldHoverHandlers<T> {
  onShow(value: T, point: ScreenPoint): void;
  onMove(point: ScreenPoint): void;
  onHide(): void;
}

export interface DelayedWorldHover<T> {
  schedule(key: string, point: ScreenPoint, resolve: () => T | null): void;
  refresh(): void;
  cancel(): void;
}

/** A cancellable hover delay that keeps one object's timer stable while the pointer moves within it. */
export function createDelayedWorldHover<T>(
  handlers: DelayedWorldHoverHandlers<T>,
  delayMs = WORLD_HOVER_DELAY_MS
): DelayedWorldHover<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let currentKey: string | null = null;
  let currentPoint: ScreenPoint | null = null;
  let currentResolver: (() => T | null) | null = null;
  let visible = false;

  const cancel = (): void => {
    const hadHover = currentKey !== null || visible || timer !== null;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    currentKey = null;
    currentPoint = null;
    currentResolver = null;
    visible = false;
    if (hadHover) handlers.onHide();
  };

  const schedule = (key: string, point: ScreenPoint, resolve: () => T | null): void => {
    if (currentKey === key) {
      currentPoint = { ...point };
      currentResolver = resolve;
      if (visible) handlers.onMove(currentPoint);
      return;
    }

    cancel();
    currentKey = key;
    currentPoint = { ...point };
    currentResolver = resolve;
    timer = setTimeout(() => {
      timer = null;
      const value = currentResolver?.() ?? null;
      if (value === null || currentPoint === null) {
        cancel();
        return;
      }
      visible = true;
      handlers.onShow(value, currentPoint);
    }, Math.max(0, delayMs));
  };

  const refresh = (): void => {
    if (!visible || !currentResolver || !currentPoint) return;
    const value = currentResolver();
    if (value === null) {
      cancel();
      return;
    }
    handlers.onShow(value, currentPoint);
  };

  return { schedule, refresh, cancel };
}

export interface HoverTooltipSize {
  width: number;
  height: number;
}

export function getWorldHoverPosition(
  point: ScreenPoint,
  tooltip: HoverTooltipSize,
  viewport: ViewportSize
): ScreenPoint {
  const margin = 8;
  const offset = 8;
  const maxLeft = Math.max(margin, viewport.width - tooltip.width - margin);
  const maxTop = Math.max(margin, viewport.height - tooltip.height - margin);
  let left = point.x + offset;
  let top = point.y + offset;

  if (left > maxLeft) left = point.x - tooltip.width - offset;
  if (top > maxTop) top = point.y - tooltip.height - offset;

  return {
    x: Math.min(maxLeft, Math.max(margin, left)),
    y: Math.min(maxTop, Math.max(margin, top))
  };
}

function tooltipRows(summary: WorldObjectSummary): Array<{ label: string; value: string }> {
  const priorities: Record<WorldObjectSummary["kind"], readonly string[]> = {
    farm_plot: ["CROP STAGE", "CROP TYPE", "GROWTH", "SOIL MOISTURE", "SOIL FERTILITY", "HARVEST", "WORKSITE"],
    building: ["STATUS", "BUILD PROGRESS", "ADULTS", "DEPENDANTS", "SLEEPING", "BUILDER"],
    resource: ["REMAINING", "STATUS", "RECOVERY", "FOREST GROWTH", "PLANT STAGE", "WORKSITE"],
    stockpile: ["FOOD", "FISH", "WOOD", "STONE", "CAPACITY / RESOURCE"]
  };
  const available = summary.rows.filter(row => !row.section);
  const ordered: Array<{ label: string; value: string }> = [];
  for (const label of priorities[summary.kind]) {
    const row = available.find(candidate => candidate.label === label && !ordered.includes(candidate));
    if (row && !ordered.includes(row)) ordered.push(row);
  }
  return ordered.slice(0, 6);
}

export function positionWorldHoverTooltip(
  element: HTMLElement,
  point: ScreenPoint,
  viewport: ViewportSize
): ScreenPoint {
  const bounds = element.getBoundingClientRect();
  const placement = getWorldHoverPosition(
    point,
    {
      width: bounds.width || 240,
      height: bounds.height || 150
    },
    viewport
  );
  element.style.left = placement.x + "px";
  element.style.top = placement.y + "px";
  return placement;
}

/** Draws a compact, pointer-transparent preview; click selection remains the full inspector path. */
export function renderWorldHoverTooltip(
  element: HTMLElement,
  summary: WorldObjectSummary,
  point: ScreenPoint,
  viewport: ViewportSize
): void {
  const visibleRows = tooltipRows(summary);
  const signature = JSON.stringify([summary.kind, summary.title, summary.meta, visibleRows]);
  if (element.dataset.summarySignature !== signature) {
    element.replaceChildren();
    element.dataset.summarySignature = signature;
    element.dataset.objectKind = summary.kind;

    const heading = document.createElement("div");
    heading.className = "world-hover-heading";
    const title = document.createElement("strong");
    title.className = "world-hover-title";
    title.textContent = summary.title;
    const meta = document.createElement("span");
    meta.className = "world-hover-meta";
    meta.textContent = summary.meta;
    heading.append(title, meta);

    const rows = document.createElement("div");
    rows.className = "world-hover-rows";
    for (const row of visibleRows) {
      const line = document.createElement("div");
      line.className = "world-hover-row";
      const label = document.createElement("span");
      label.textContent = row.label;
      const value = document.createElement("strong");
      value.textContent = row.value;
      line.append(label, value);
      rows.append(line);

      if ((row.label === "GROWTH" || row.label === "BUILD PROGRESS") && row.value.endsWith("%")) {
        const progress = document.createElement("div");
        progress.className = "world-hover-progress";
        progress.setAttribute("aria-hidden", "true");
        const track = document.createElement("div");
        track.className = "world-hover-progress-track";
        const fill = document.createElement("div");
        fill.className = "world-hover-progress-fill";
        fill.style.width = Math.max(0, Math.min(100, Number.parseFloat(row.value) || 0)) + "%";
        track.append(fill);
        progress.append(track);
        rows.append(progress);
      }
    }

    element.append(heading, rows);
  }

  element.hidden = false;
  positionWorldHoverTooltip(element, point, viewport);
}
