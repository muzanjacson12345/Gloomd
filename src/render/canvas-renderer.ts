import type { Agent, AgentGoal, AgentRole, Building, FarmPlot, GridPoint, ResourceKind, ResourceNode, Stockpile, Tile, WorldState } from "../core/types";
import { getCappedPixelRatio, getVisibleWorldBounds } from "./geometry";
import type { WorldBounds } from "./geometry";
import type { Camera, ViewportSize } from "./camera";
import { computeVisibleTiles } from "../core/vision";
import type { WorldSelectionRect } from "../ui/selection";
import type { AgentMotionAnimator } from "./motion";
import { getTerrainBaseColour, terrainVariation } from "./terrain-style";
import { ROLE_VISUALS } from "../core/role-visuals";
import { getAgentAppearance, getBuildingAppearance } from "./appearance";
import type { AgentAppearance } from "./appearance";
import { getAgentVisualPosition } from "../core/movement";
import { getGoalLineColour } from "./goal-colours";
import { getChangedTerrainDetailChunkKeys } from "./terrain-cache";
import { getKnowledgeOverlayPaint } from "./knowledge-overlay";

export interface RenderLayers {
  terrain?: boolean;
  resources?: boolean;
  agents?: boolean;
  buildings?: boolean;
  stockpile?: boolean;
  farms?: boolean;
  resourceDensity?: boolean;
  activities?: boolean;
  knowledge?: boolean;
  startingPoint?: GridPoint;
  selectedAgentId?: string | null;
  selectedAgentIds?: readonly string[];
  motion?: AgentMotionAnimator;
  showRoutes?: boolean;
  showTrails?: boolean;
  showVision?: boolean;
  showTargets?: boolean;
  selectionRect?: WorldSelectionRect | null;
}

function clampBounds(bounds: WorldBounds, world: WorldState): WorldBounds {
  return {
    left: Math.max(0, bounds.left - 1),
    top: Math.max(0, bounds.top - 1),
    right: Math.min(world.width, bounds.right + 1),
    bottom: Math.min(world.height, bounds.bottom + 1)
  };
}

function isInsideBounds(x: number, y: number, bounds: WorldBounds): boolean {
  return x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom;
}

function drawForestTree(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  variation: number,
  scale: number,
  detailed: boolean
): void {
  const centreX = x + 0.5 + (variation - 0.5) * 0.12;
  const centreY = y + 0.46 + (terrainVariation(x, y, 23) - 0.5) * 0.1;
  const canopy = Math.max(0.58, Math.min(1, scale));

  context.save();
  context.fillStyle = "#182d22";
  context.beginPath();
  context.ellipse(centreX + 0.05, y + 0.84, 0.34 * canopy, 0.105, -0.08, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#755b3c";
  context.fillRect(centreX - 0.045, centreY + 0.13, 0.09, 0.31);
  context.fillStyle = "#ad8b5d";
  context.fillRect(centreX - 0.018, centreY + 0.15, 0.035, 0.24);

  if (!detailed) {
    context.fillStyle = variation < 0.58 ? "#365c3e" : "#365a3d";
    context.beginPath();
    if (variation < 0.58) {
      context.ellipse(centreX, centreY - 0.055, 0.3 * canopy, 0.23 * canopy, 0, 0, Math.PI * 2);
    } else {
      context.moveTo(centreX, y + 0.17);
      context.lineTo(centreX - 0.32 * canopy, y + 0.77);
      context.lineTo(centreX + 0.32 * canopy, y + 0.77);
      context.closePath();
    }
    context.fill();
    context.fillStyle = "#52774a";
    context.beginPath();
    if (variation < 0.58) {
      context.ellipse(centreX - 0.1 * canopy, centreY - 0.14, 0.17 * canopy, 0.14 * canopy, -0.2, 0, Math.PI * 2);
    } else {
      context.moveTo(centreX, y + 0.31);
      context.lineTo(centreX - 0.21 * canopy, y + 0.62);
      context.lineTo(centreX + 0.21 * canopy, y + 0.62);
      context.closePath();
    }
    context.fill();
    context.restore();
    return;
  }

  if (variation < 0.58) {
    context.fillStyle = "#263f2e";
    context.beginPath();
    context.ellipse(centreX, centreY - 0.035, 0.32 * canopy, 0.25 * canopy, -0.08, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "#365c3e";
    context.beginPath();
    context.ellipse(centreX - 0.13 * canopy, centreY - 0.12 * canopy, 0.2 * canopy, 0.17 * canopy, -0.25, 0, Math.PI * 2);
    context.ellipse(centreX + 0.13 * canopy, centreY - 0.02, 0.19 * canopy, 0.16 * canopy, 0.22, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "#52774a";
    context.beginPath();
    context.ellipse(centreX - 0.07 * canopy, centreY - 0.19 * canopy, 0.15 * canopy, 0.115 * canopy, -0.2, 0, Math.PI * 2);
    context.ellipse(centreX + 0.15 * canopy, centreY - 0.12 * canopy, 0.12 * canopy, 0.105 * canopy, 0.25, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "#8ca363";
    context.beginPath();
    context.arc(centreX - 0.12 * canopy, centreY - 0.21 * canopy, 0.035 * canopy, 0, Math.PI * 2);
    context.arc(centreX + 0.13 * canopy, centreY - 0.055 * canopy, 0.025 * canopy, 0, Math.PI * 2);
    context.fill();
  } else {
    context.fillStyle = "#223c2c";
    context.beginPath();
    context.moveTo(centreX, y + 0.1);
    context.lineTo(centreX - 0.35 * canopy, y + 0.78);
    context.lineTo(centreX + 0.35 * canopy, y + 0.78);
    context.closePath();
    context.fill();

    context.fillStyle = "#365a3d";
    context.beginPath();
    context.moveTo(centreX, y + 0.22);
    context.lineTo(centreX - 0.29 * canopy, y + 0.66);
    context.lineTo(centreX + 0.29 * canopy, y + 0.66);
    context.closePath();
    context.fill();

    context.fillStyle = "#507247";
    context.beginPath();
    context.moveTo(centreX, y + 0.34);
    context.lineTo(centreX - 0.21 * canopy, y + 0.55);
    context.lineTo(centreX + 0.21 * canopy, y + 0.55);
    context.closePath();
    context.fill();

    context.strokeStyle = "#77935a";
    context.lineWidth = 0.035;
    context.beginPath();
    context.moveTo(centreX - 0.16 * canopy, y + 0.62);
    context.lineTo(centreX - 0.27 * canopy, y + 0.62);
    context.moveTo(centreX + 0.16 * canopy, y + 0.62);
    context.lineTo(centreX + 0.27 * canopy, y + 0.62);
    context.stroke();
  }
  context.restore();
}

function drawForestTile(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  stock: number | undefined,
  zoom: number
): void {
  if (stock === 0) {
    context.save();
    context.fillStyle = "#5f6147";
    context.beginPath();
    context.ellipse(x + 0.5, y + 0.76, 0.38, 0.14, -0.12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#715539";
    context.fillRect(x + 0.2, y + 0.68, 0.6, 0.16);
    context.fillStyle = "#a98d61";
    context.fillRect(x + 0.37, y + 0.58, 0.26, 0.16);
    context.fillStyle = "#d1b17c";
    context.fillRect(x + 0.4, y + 0.57, 0.18, 0.04);
    context.restore();
    return;
  }

  if (stock !== undefined && stock <= 2) {
    context.save();
    context.fillStyle = "#263b2a";
    context.beginPath();
    context.ellipse(x + 0.5, y + 0.81, 0.22, 0.07, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#806447";
    context.fillRect(x + 0.47, y + 0.58, 0.06, 0.25);
    context.fillStyle = "#416747";
    context.beginPath();
    context.ellipse(x + 0.5, y + 0.48, 0.14, 0.13, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#789255";
    context.beginPath();
    context.arc(x + 0.46, y + 0.43, 0.06, 0, Math.PI * 2);
    context.fill();
    context.restore();
    return;
  }

  const variation = terrainVariation(x, y, 5);
  const canopyScale = stock === undefined ? 1 : Math.min(1, 0.58 + stock * 0.07);
  drawForestTree(context, x, y, variation, canopyScale * (zoom < 7 ? 0.85 : 1), zoom >= 8);
}

function drawGrassTexture(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: Tile
): void {
  const variation = terrainVariation(x, y, 9);
  if (variation > 0.72) return;

  context.save();
  context.globalAlpha = 0.18 + Math.min(0.16, tile.moisture * 0.14);
  context.strokeStyle = tile.moisture < 0.32 ? "#d6c18b" : "#b6c792";
  context.lineWidth = 0.035;
  const startX = x + 0.18 + terrainVariation(x, y, 11) * 0.52;
  const startY = y + 0.34 + terrainVariation(x, y, 13) * 0.38;
  context.beginPath();
  context.moveTo(startX, startY + 0.08);
  context.lineTo(startX - 0.035, startY - 0.05);
  context.moveTo(startX, startY + 0.08);
  context.lineTo(startX + 0.055, startY - 0.04);
  context.moveTo(startX + 0.2, startY + 0.1);
  context.lineTo(startX + 0.18, startY - 0.01);
  context.moveTo(startX + 0.2, startY + 0.1);
  context.lineTo(startX + 0.25, startY + 0.015);
  context.stroke();

  if (variation < 0.22) {
    context.fillStyle = "#e0c77d";
    context.beginPath();
    context.arc(x + 0.72, y + 0.3, 0.025, 0, Math.PI * 2);
    context.arc(x + 0.75, y + 0.33, 0.022, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawBeachTexture(
  context: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  if (terrainVariation(x, y, 31) > 0.68) return;
  context.save();
  context.globalAlpha = 0.34;
  context.fillStyle = "#eadbb5";
  context.beginPath();
  context.arc(x + 0.24 + terrainVariation(x, y, 33) * 0.46, y + 0.28 + terrainVariation(x, y, 35) * 0.48, 0.035, 0, Math.PI * 2);
  context.arc(x + 0.67, y + 0.72, 0.025, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#8e8b70";
  context.beginPath();
  context.ellipse(x + 0.74, y + 0.28, 0.045, 0.022, 0.4, 0, Math.PI * 2);
  context.ellipse(x + 0.31, y + 0.78, 0.03, 0.018, -0.3, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawHillContours(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  elevation: number
): void {
  context.save();
  context.globalAlpha = 0.26;
  context.strokeStyle = "#d0c59a";
  context.lineWidth = 0.035;
  context.beginPath();
  context.moveTo(x + 0.08, y + 0.7);
  context.lineTo(x + 0.27, y + 0.55);
  context.lineTo(x + 0.72, y + 0.55);
  context.lineTo(x + 0.92, y + 0.7);
  if (elevation > 0.74) {
    context.moveTo(x + 0.17, y + 0.83);
    context.lineTo(x + 0.36, y + 0.7);
    context.lineTo(x + 0.66, y + 0.7);
    context.lineTo(x + 0.84, y + 0.83);
  }
  context.stroke();
  context.restore();
}

function drawMountainPeak(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  elevation: number
): void {
  const peakX = x + 0.48 + (terrainVariation(x, y, 41) - 0.5) * 0.12;
  const peakY = y + 0.12 + (1 - elevation) * 0.35;
  context.fillStyle = "#505b56";
  context.beginPath();
  context.moveTo(peakX - 0.38, y + 0.84);
  context.lineTo(peakX, peakY);
  context.lineTo(peakX + 0.39, y + 0.84);
  context.closePath();
  context.fill();
  context.fillStyle = "#9fa69e";
  context.beginPath();
  context.moveTo(peakX - 0.18, y + 0.56);
  context.lineTo(peakX, peakY);
  context.lineTo(peakX + 0.2, y + 0.58);
  context.lineTo(peakX + 0.06, y + 0.55);
  context.closePath();
  context.fill();

  if (elevation > 0.9) {
    context.fillStyle = "#d8ddd3";
    context.beginPath();
    context.moveTo(peakX - 0.1, peakY + 0.17);
    context.lineTo(peakX, peakY);
    context.lineTo(peakX + 0.12, peakY + 0.18);
    context.lineTo(peakX + 0.035, peakY + 0.13);
    context.closePath();
    context.fill();
  }
}

function drawShoreline(
  context: CanvasRenderingContext2D,
  world: WorldState,
  x: number,
  y: number,
  zoom: number
): void {
  if (zoom < 11.5) return;
  const edges = [
    { neighbor: world.tiles[y - 1]?.[x], x1: x, y1: y, x2: x + 1, y2: y },
    { neighbor: world.tiles[y]?.[x + 1], x1: x + 1, y1: y, x2: x + 1, y2: y + 1 },
    { neighbor: world.tiles[y + 1]?.[x], x1: x, y1: y + 1, x2: x + 1, y2: y + 1 },
    { neighbor: world.tiles[y]?.[x - 1], x1: x, y1: y, x2: x, y2: y + 1 }
  ];
  if (!edges.some((edge) => edge.neighbor?.waterKind === "none")) return;

  context.save();
  context.globalAlpha = 0.42;
  context.strokeStyle = "#b5cbbb";
  context.lineWidth = 0.065;
  for (const edge of edges) {
    if (edge.neighbor?.waterKind !== "none") continue;
    context.beginPath();
    context.moveTo(edge.x1, edge.y1);
    context.lineTo(edge.x2, edge.y2);
    context.stroke();
  }
  context.restore();
}

function drawWaterTexture(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: Tile,
  zoom: number
): void {
  if (zoom < 11.5 || terrainVariation(x, y, 53) > 0.62) return;
  const offset = terrainVariation(x, y, 59) * 0.48;
  context.save();
  context.globalAlpha = tile.waterKind === "ocean" ? 0.19 : 0.26;
  context.strokeStyle = "#b9d8d2";
  context.lineWidth = 0.035;
  context.beginPath();
  context.moveTo(x + 0.12 + offset, y + 0.31);
  context.lineTo(x + 0.45 + offset, y + 0.31);
  context.moveTo(x + 0.23, y + 0.68 - offset * 0.25);
  context.lineTo(x + 0.53, y + 0.68 - offset * 0.25);
  context.moveTo(x + 0.59 - offset * 0.2, y + 0.47);
  context.lineTo(x + 0.83 - offset * 0.2, y + 0.47);
  context.stroke();
  context.restore();
}

function drawTerrainDetails(
  context: CanvasRenderingContext2D,
  world: WorldState,
  bounds: WorldBounds,
  zoom: number,
  woodQuantities: ReadonlyMap<string, number>
): void {
  for (let y = bounds.top; y < bounds.bottom; y += 1) {
    const row = world.tiles[y];
    if (!row) continue;
    for (let x = bounds.left; x < bounds.right; x += 1) {
      const tile = row[x];
      if (!tile) continue;
      if (tile.waterKind !== "none") {
        drawShoreline(context, world, x, y, zoom);
        drawWaterTexture(context, x, y, tile, zoom);
        continue;
      }
      if (zoom < 4) continue;

      if (tile.terrain === "forest") {
        drawForestTile(context, x, y, woodQuantities.get(`${x}:${y}`), zoom);
        continue;
      }
      if (zoom < 11.5) continue;

      switch (tile.terrain) {
        case "grassland": drawGrassTexture(context, x, y, tile); break;
        case "beach": drawBeachTexture(context, x, y); break;
        case "hill": drawHillContours(context, x, y, tile.elevation); break;
        case "mountain": drawMountainPeak(context, x, y, tile.elevation); break;
        case "water":
        case "river": break;
      }
    }
  }
}

function drawTerrain(
  context: CanvasRenderingContext2D,
  world: WorldState,
  bounds: WorldBounds,
  zoom: number,
  woodQuantities: ReadonlyMap<string, number>
): void {
  for (let y = bounds.top; y < bounds.bottom; y += 1) {
    const row = world.tiles[y];
    if (!row) continue;
    for (let x = bounds.left; x < bounds.right; x += 1) {
      const tile = row[x];
      if (!tile) continue;
      context.fillStyle = getTerrainBaseColour(tile, x, y);
      context.fillRect(x, y, 1.01, 1.01);
    }
  }
  drawTerrainDetails(context, world, bounds, zoom, woodQuantities);
}

function drawFood(context: CanvasRenderingContext2D, x: number, y: number): void {
  context.save();
  context.fillStyle = "#293b27";
  context.beginPath();
  context.ellipse(x + 0.5, y + 0.76, 0.31, 0.09, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#426b3d";
  context.beginPath();
  context.ellipse(x + 0.37, y + 0.58, 0.19, 0.16, -0.35, 0, Math.PI * 2);
  context.ellipse(x + 0.59, y + 0.55, 0.18, 0.17, 0.3, 0, Math.PI * 2);
  context.ellipse(x + 0.49, y + 0.43, 0.17, 0.15, 0.05, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#7c9a53";
  context.beginPath();
  context.ellipse(x + 0.38, y + 0.49, 0.11, 0.08, -0.55, 0, Math.PI * 2);
  context.ellipse(x + 0.61, y + 0.48, 0.1, 0.07, 0.5, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#c85f50";
  for (const [dx, dy] of [[0.33, 0.57], [0.51, 0.39], [0.65, 0.59], [0.46, 0.65]] as const) {
    context.beginPath();
    context.arc(x + dx, y + dy, 0.055, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = "#efb27a";
  context.beginPath();
  context.arc(x + 0.49, y + 0.38, 0.018, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawFish(context: CanvasRenderingContext2D, x: number, y: number): void {
  context.save();
  context.fillStyle = "#426d72";
  context.beginPath();
  context.moveTo(x + 0.22, y + 0.5);
  context.lineTo(x + 0.07, y + 0.34);
  context.lineTo(x + 0.1, y + 0.51);
  context.lineTo(x + 0.07, y + 0.67);
  context.closePath();
  context.fill();

  context.fillStyle = "#75aeb0";
  context.beginPath();
  context.ellipse(x + 0.48, y + 0.51, 0.27, 0.15, -0.08, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#9bc2b9";
  context.beginPath();
  context.moveTo(x + 0.4, y + 0.39);
  context.lineTo(x + 0.49, y + 0.27);
  context.lineTo(x + 0.56, y + 0.4);
  context.closePath();
  context.fill();

  context.strokeStyle = "#477d83";
  context.lineWidth = 0.025;
  context.beginPath();
  context.moveTo(x + 0.49, y + 0.41);
  context.lineTo(x + 0.48, y + 0.62);
  context.moveTo(x + 0.63, y + 0.45);
  context.lineTo(x + 0.66, y + 0.56);
  context.stroke();

  context.fillStyle = "#e8dfc3";
  context.beginPath();
  context.arc(x + 0.66, y + 0.47, 0.027, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#273b38";
  context.beginPath();
  context.arc(x + 0.67, y + 0.47, 0.012, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawWood(context: CanvasRenderingContext2D, x: number, y: number): void {
  context.save();
  context.fillStyle = "#263126";
  context.beginPath();
  context.ellipse(x + 0.5, y + 0.78, 0.37, 0.08, 0, 0, Math.PI * 2);
  context.fill();

  const logs = [
    { x1: x + 0.19, y1: y + 0.62, x2: x + 0.73, y2: y + 0.35, colour: "#98714b" },
    { x1: x + 0.26, y1: y + 0.72, x2: x + 0.78, y2: y + 0.48, colour: "#b18a5d" },
    { x1: x + 0.28, y1: y + 0.47, x2: x + 0.59, y2: y + 0.7, colour: "#8b6848" }
  ];
  for (const log of logs) {
    context.strokeStyle = "#4a3929";
    context.lineWidth = 0.16;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(log.x1, log.y1);
    context.lineTo(log.x2, log.y2);
    context.stroke();

    context.strokeStyle = log.colour;
    context.lineWidth = 0.105;
    context.beginPath();
    context.moveTo(log.x1, log.y1);
    context.lineTo(log.x2, log.y2);
    context.stroke();

    context.fillStyle = "#d0b58a";
    context.beginPath();
    context.arc(log.x1, log.y1, 0.053, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#6a5139";
    context.lineWidth = 0.025;
    context.beginPath();
    context.arc(log.x1, log.y1, 0.026, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}

function drawStone(context: CanvasRenderingContext2D, x: number, y: number): void {
  context.save();
  context.fillStyle = "#222d2d";
  context.beginPath();
  context.ellipse(x + 0.51, y + 0.78, 0.38, 0.08, 0, 0, Math.PI * 2);
  context.fill();

  type RockPoint = readonly [number, number];
  const rocks: Array<{ points: readonly RockPoint[]; fill: string; light: string }> = [
    { points: [[0.19,0.66],[0.27,0.4],[0.48,0.31],[0.59,0.58],[0.48,0.77],[0.27,0.76]], fill: "#858e89", light: "#c1c8bd" },
    { points: [[0.47,0.68],[0.57,0.42],[0.78,0.38],[0.86,0.62],[0.72,0.78],[0.53,0.76]], fill: "#697775", light: "#aab4ac" }
  ];
  for (const rock of rocks) {
    const [front, upper, ridge] = rock.points;
    if (!front || !upper || !ridge) continue;
    context.fillStyle = rock.fill;
    context.beginPath();
    rock.points.forEach(([px, py], index) => {
      if (index === 0) context.moveTo(x + px, y + py);
      else context.lineTo(x + px, y + py);
    });
    context.closePath();
    context.fill();
    context.strokeStyle = "#46534f";
    context.lineWidth = 0.035;
    context.stroke();
    context.fillStyle = rock.light;
    context.beginPath();
    context.moveTo(x + front[0] + 0.06, y + front[1] - 0.03);
    context.lineTo(x + upper[0] + 0.04, y + upper[1] + 0.03);
    context.lineTo(x + ridge[0] - 0.02, y + ridge[1] + 0.04);
    context.closePath();
    context.fill();
  }
  context.restore();
}

function drawResources(
  context: CanvasRenderingContext2D,
  resources: readonly ResourceNode[],
  bounds: WorldBounds,
  zoom: number
): void {
  if (zoom < 2.2) return;

  for (const resource of resources) {
    if (!isInsideBounds(resource.x, resource.y, bounds)) continue;
    if (resource.kind === "wood" && resource.forestRegrowth === true &&
        resource.forestGrowthStage !== undefined && resource.forestGrowthStage !== "mature") {
      if (zoom < 11.5) {
        context.save();
        context.fillStyle = resource.forestGrowthStage === "clearcut" ? "#756b4c" : "#6e704b";
        context.beginPath();
        context.ellipse(resource.x + 0.5, resource.y + 0.75, 0.36, 0.16, 0, 0, Math.PI * 2);
        context.fill();
        if (resource.forestGrowthStage === "clearcut") {
          context.fillStyle = "#927b56";
          context.fillRect(resource.x + 0.39, resource.y + 0.57, 0.22, 0.17);
        } else {
          context.fillStyle = "#8b7958";
          context.fillRect(resource.x + 0.47, resource.y + 0.56, 0.06, 0.2);
          context.fillStyle = "#64824e";
          context.beginPath();
          context.arc(resource.x + 0.5, resource.y + 0.54, 0.13, 0, Math.PI * 2);
          context.fill();
        }
        context.restore();
      }
      if (resource.forestGrowthStage === "sapling") continue;
    }
    if (resource.quantity <= 0) continue;

    if (zoom < 4) {
      const markerColours: Record<ResourceKind, string> = {
        wild_food: "#c9856c", fish: "#73aeb0", wood: "#91ad78", stone: "#c0c6c0"
      };
      context.fillStyle = markerColours[resource.kind];
      context.beginPath();
      context.arc(resource.x + 0.5, resource.y + 0.5, 0.16, 0, Math.PI * 2);
      context.fill();
      continue;
    }

    switch (resource.kind) {
      case "wild_food":
        drawFood(context, resource.x, resource.y);
        break;
      case "fish":
        drawFish(context, resource.x, resource.y);
        break;
      case "wood":
        drawWood(context, resource.x, resource.y);
        break;
      case "stone":
        drawStone(context, resource.x, resource.y);
        break;
    }
  }
}


const RESOURCE_DENSITY_COLOURS: Record<ResourceKind, string> = {
  wild_food: "#c9856c",
  fish: "#73aeb0",
  wood: "#91ad78",
  stone: "#afb4b0"
};

/** Shows the remaining stock at real resource nodes; it does not invent influence zones. */
function drawResourceDensity(
  context: CanvasRenderingContext2D,
  resources: readonly ResourceNode[],
  bounds: WorldBounds,
  zoom: number
): void {
  if (zoom < 2) return;

  const cells = new Map<string, {
    x: number;
    y: number;
    quantity: number;
    capacity: number;
    byKind: Map<ResourceKind, number>;
  }>();

  for (const resource of resources) {
    if (resource.quantity <= 0 || !isInsideBounds(resource.x, resource.y, bounds)) continue;
    const key = `${resource.x}:${resource.y}`;
    const cell = cells.get(key) ?? {
      x: resource.x,
      y: resource.y,
      quantity: 0,
      capacity: 0,
      byKind: new Map<ResourceKind, number>()
    };
    cell.quantity += resource.quantity;
    cell.capacity += Math.max(resource.quantity, resource.maxQuantity);
    cell.byKind.set(resource.kind, (cell.byKind.get(resource.kind) ?? 0) + resource.quantity);
    cells.set(key, cell);
  }

  for (const cell of cells.values()) {
    if (cell.capacity <= 0) continue;
    let dominantKind: ResourceKind = "wild_food";
    let dominantQuantity = -1;
    for (const [kind, quantity] of cell.byKind) {
      if (quantity > dominantQuantity) {
        dominantKind = kind;
        dominantQuantity = quantity;
      }
    }
    const remainingRatio = Math.max(0, Math.min(1, cell.quantity / cell.capacity));
    context.save();
    context.globalAlpha = 0.06 + remainingRatio * 0.27;
    context.fillStyle = RESOURCE_DENSITY_COLOURS[dominantKind];
    context.fillRect(cell.x + 0.04, cell.y + 0.04, 0.92, 0.92);
    context.restore();
  }
}


function drawFarmPlots(
  context: CanvasRenderingContext2D,
  farmPlots: readonly FarmPlot[],
  bounds: WorldBounds,
  zoom: number
): void {
  if (zoom < 2) return;
  for (const plot of farmPlots) {
    if (!isInsideBounds(plot.x, plot.y, bounds)) continue;
    const x = plot.x, y = plot.y;
    if (zoom < 4) {
      context.fillStyle = plot.stage === "ready" ? "#d0ae65"
        : plot.stage === "growing" ? "#789a67"
          : plot.stage === "withered" ? "#66513d" : "#8a7657";
      context.globalAlpha = 0.88;
      context.fillRect(x + 0.18, y + 0.2, 0.64, 0.6);
      context.globalAlpha = 1;
      continue;
    }

    context.save();
    context.fillStyle = "#263227";
    context.beginPath();
    context.ellipse(x + 0.5, y + 0.83, 0.43, 0.1, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#725d40";
    context.fillRect(x + 0.08, y + 0.14, 0.84, 0.68);
    context.fillStyle = "#8b7652";
    context.fillRect(x + 0.1, y + 0.16, 0.8, 0.05);
    context.strokeStyle = "#4e412f";
    context.lineWidth = 0.045;
    for (let row = 0; row < 3; row += 1) {
      const lineY = y + 0.32 + row * 0.18;
      context.beginPath();
      context.moveTo(x + 0.15, lineY);
      context.lineTo(x + 0.85, lineY);
      context.stroke();
    }
    context.strokeStyle = "#a48b60";
    context.lineWidth = 0.025;
    for (let row = 0; row < 3; row += 1) {
      const lineY = y + 0.35 + row * 0.18;
      context.beginPath();
      context.moveTo(x + 0.17, lineY);
      context.lineTo(x + 0.83, lineY);
      context.stroke();
    }

    if (plot.stage !== "prepared") {
      const ready = plot.stage === "ready";
      const withered = plot.stage === "withered";
      context.strokeStyle = withered ? "#927252" : ready ? "#d6b45e" : "#83a76d";
      context.fillStyle = withered ? "#a08459" : ready ? "#e0c36e" : "#7d9d62";
      context.lineWidth = 0.045;
      for (let row = 0; row < 3; row += 1) {
        for (let column = 0; column < 3; column += 1) {
          const stemX = x + 0.25 + column * 0.25 + (terrainVariation(x + column, y + row, 3) - 0.5) * 0.025;
          const stemY = y + 0.27 + row * 0.18;
          const height = ready ? 0.15 : withered ? 0.025 : 0.08;
          context.beginPath();
          context.moveTo(stemX, stemY + 0.1);
          context.lineTo(stemX - 0.025, stemY - height);
          context.moveTo(stemX, stemY + 0.06);
          context.lineTo(stemX + (withered ? -0.035 : 0.055), stemY - (withered ? 0.015 : 0.02));
          context.stroke();
          if (!withered) {
            context.beginPath();
            context.ellipse(stemX - 0.035, stemY + 0.015, 0.045, 0.022, -0.55, 0, Math.PI * 2);
            context.ellipse(stemX + 0.04, stemY + 0.035, 0.04, 0.02, 0.55, 0, Math.PI * 2);
            context.fill();
          }
          if (ready) {
            context.beginPath();
            context.arc(stemX - 0.025, stemY - height, 0.04, 0, Math.PI * 2);
            context.fill();
          }
        }
      }
    }
    context.restore();
  }
}

function drawBuildings(
  context: CanvasRenderingContext2D,
  buildings: readonly Building[],
  bounds: WorldBounds,
  zoom: number
): void {
  for (const building of buildings) {
    if (!isInsideBounds(building.x, building.y, bounds)) continue;

    const x = building.x;
    const y = building.y;
    const complete = building.status === "complete";
    const progress = Math.max(0, Math.min(1, building.workDone / Math.max(1, building.workRequired)));
    const appearance = getBuildingAppearance(building.id);
    const roundhouse = appearance.style === "roundhouse";
    const longhouse = appearance.style === "longhouse";

    if (zoom < 4) {
      context.save();
      context.fillStyle = "#1d2a23";
      context.beginPath();
      context.ellipse(x + 0.5, y + 0.8, 0.38, 0.1, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = complete ? appearance.roof : appearance.timber;
      context.beginPath();
      if (roundhouse) {
        context.ellipse(x + 0.5, y + 0.54, 0.34, 0.27, 0, Math.PI, Math.PI * 2);
        context.lineTo(x + 0.84, y + 0.66);
        context.lineTo(x + 0.16, y + 0.66);
      } else {
        context.moveTo(x + (longhouse ? 0.07 : 0.16), y + 0.62);
        context.lineTo(x + 0.5, y + 0.23);
        context.lineTo(x + (longhouse ? 0.93 : 0.84), y + 0.62);
        context.lineTo(x + 0.74, y + 0.78);
        context.lineTo(x + 0.26, y + 0.78);
      }
      context.closePath();
      context.fill();
      context.restore();
      continue;
    }

    context.save();
    context.fillStyle = "#1d2a23";
    context.beginPath();
    context.ellipse(x + 0.51, y + 0.86, 0.43, 0.12, -0.03, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "#88765a";
    context.beginPath();
    context.moveTo(x + (longhouse ? 0.13 : 0.19), y + 0.61);
    context.lineTo(x + (longhouse ? 0.82 : 0.78), y + 0.57);
    context.lineTo(x + 0.9, y + 0.76);
    context.lineTo(x + (longhouse ? 0.2 : 0.29), y + 0.88);
    context.closePath();
    context.fill();

    if (!complete) {
      const leftPost = longhouse ? 0.16 : roundhouse ? 0.22 : 0.23;
      const rightPost = longhouse ? 0.84 : roundhouse ? 0.78 : 0.75;
      context.strokeStyle = "#4a3626";
      context.lineWidth = 0.095;
      context.lineCap = "round";
      context.beginPath();
      if (roundhouse) {
        context.ellipse(x + 0.5, y + 0.62, 0.29, 0.22, 0, Math.PI, Math.PI * 2);
        context.moveTo(x + 0.21, y + 0.62);
        context.lineTo(x + 0.21, y + 0.82);
        context.moveTo(x + 0.79, y + 0.62);
        context.lineTo(x + 0.79, y + 0.82);
      } else {
        context.moveTo(x + leftPost, y + 0.83);
        context.lineTo(x + leftPost, y + 0.36 - progress * 0.12);
        context.moveTo(x + rightPost, y + 0.82);
        context.lineTo(x + rightPost, y + 0.36 - progress * 0.12);
        context.moveTo(x + 0.5, y + 0.78);
        context.lineTo(x + 0.5, y + 0.25);
      }
      context.moveTo(x + leftPost, y + 0.54);
      context.lineTo(x + rightPost, y + 0.54);
      context.moveTo(x + leftPost, y + 0.82);
      context.lineTo(x + 0.5, y + 0.54);
      context.moveTo(x + rightPost, y + 0.82);
      context.lineTo(x + 0.5, y + 0.54);
      context.stroke();

      if (progress > 0.3) {
        context.fillStyle = appearance.wallShadow;
        if (roundhouse) {
          context.beginPath();
          context.ellipse(x + 0.5, y + 0.66, 0.24 * progress, 0.18, 0, 0, Math.PI * 2);
          context.fill();
        } else {
          context.fillRect(x + leftPost + 0.06, y + 0.56, (rightPost - leftPost - 0.12) * progress, 0.23);
        }
      }
      if (progress > 0.6) {
        context.fillStyle = appearance.roof;
        context.beginPath();
        if (roundhouse) {
          context.ellipse(x + 0.5, y + 0.53, 0.39, 0.34, 0, Math.PI, Math.PI * 2);
          context.lineTo(x + 0.89, y + 0.54);
          context.lineTo(x + 0.11, y + 0.54);
        } else {
          context.moveTo(x + (longhouse ? 0.06 : 0.12), y + 0.44);
          context.lineTo(x + 0.5, y + 0.15);
          context.lineTo(x + 0.5, y + 0.46);
        }
        context.closePath();
        context.fill();
      }
      context.strokeStyle = appearance.timberLight;
      context.lineWidth = 0.035;
      context.beginPath();
      context.moveTo(x + (longhouse ? 0.11 : 0.17), y + 0.44);
      context.lineTo(x + (longhouse ? 0.89 : 0.82), y + 0.44);
      context.moveTo(x + 0.29, y + 0.56);
      context.lineTo(x + 0.29, y + 0.79);
      context.stroke();

      context.fillStyle = "#9b7952";
      context.fillRect(x + 0.78, y + 0.73, 0.13, 0.08);
      context.fillStyle = "#c1a071";
      context.fillRect(x + 0.8, y + 0.7, 0.1, 0.035);
      context.restore();
      continue;
    }

    // Walls and their side faces give each shelter a different footprint.
    context.fillStyle = appearance.wallShadow;
    if (roundhouse) {
      context.beginPath();
      context.ellipse(x + 0.5, y + 0.67, 0.29, 0.22, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = appearance.wall;
      context.beginPath();
      context.ellipse(x + 0.49, y + 0.64, 0.27, 0.2, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = appearance.wallShadow;
      context.beginPath();
      context.ellipse(x + 0.73, y + 0.66, 0.07, 0.18, 0, -Math.PI / 2, Math.PI / 2);
      context.fill();
    } else {
      const wallLeft = longhouse ? 0.17 : 0.25;
      const wallWidth = longhouse ? 0.6 : 0.46;
      context.fillRect(x + wallLeft, y + 0.47, wallWidth + 0.07, 0.37);
      context.fillStyle = appearance.wall;
      context.fillRect(x + wallLeft, y + 0.46, wallWidth, 0.34);
      context.fillStyle = "#9b8968";
      context.beginPath();
      context.moveTo(x + wallLeft + wallWidth, y + 0.48);
      context.lineTo(x + wallLeft + wallWidth + 0.12, y + 0.56);
      context.lineTo(x + wallLeft + wallWidth + 0.12, y + 0.78);
      context.lineTo(x + wallLeft + wallWidth, y + 0.8);
      context.closePath();
      context.fill();
    }

    context.fillStyle = appearance.timber;
    context.fillRect(x + (longhouse ? 0.13 : 0.22), y + 0.76, longhouse ? 0.74 : 0.57, 0.075);
    context.fillStyle = appearance.timberLight;
    context.fillRect(x + (longhouse ? 0.15 : 0.24), y + 0.76, longhouse ? 0.7 : 0.53, 0.025);

    // The roof profile is selected per house, not copied for every household.
    context.fillStyle = appearance.roofShadow;
    context.beginPath();
    if (roundhouse) {
      context.ellipse(x + 0.5, y + 0.52, 0.44, 0.39, 0, Math.PI, Math.PI * 2);
      context.lineTo(x + 0.94, y + 0.54);
      context.lineTo(x + 0.06, y + 0.54);
    } else {
      context.moveTo(x + (longhouse ? 0.04 : 0.08), y + 0.47);
      context.lineTo(x + 0.49, y + 0.1);
      context.lineTo(x + (longhouse ? 0.96 : 0.93), y + 0.44);
      context.lineTo(x + (longhouse ? 0.88 : 0.79), y + 0.66);
      context.lineTo(x + 0.5, y + 0.48);
      context.lineTo(x + (longhouse ? 0.13 : 0.22), y + 0.67);
    }
    context.closePath();
    context.fill();

    context.fillStyle = appearance.roof;
    context.beginPath();
    if (roundhouse) {
      context.ellipse(x + 0.49, y + 0.52, 0.4, 0.34, 0, Math.PI, Math.PI * 2);
      context.lineTo(x + 0.89, y + 0.53);
      context.lineTo(x + 0.09, y + 0.53);
    } else {
      context.moveTo(x + (longhouse ? 0.08 : 0.1), y + 0.45);
      context.lineTo(x + 0.49, y + 0.13);
      context.lineTo(x + 0.5, y + 0.52);
      context.lineTo(x + (longhouse ? 0.18 : 0.24), y + 0.67);
    }
    context.closePath();
    context.fill();

    context.fillStyle = appearance.roofLight;
    context.beginPath();
    if (roundhouse) {
      context.ellipse(x + 0.51, y + 0.52, 0.4, 0.34, 0, Math.PI, Math.PI * 2);
      context.lineTo(x + 0.91, y + 0.53);
      context.lineTo(x + 0.11, y + 0.53);
    } else {
      context.moveTo(x + 0.49, y + 0.13);
      context.lineTo(x + (longhouse ? 0.96 : 0.91), y + 0.45);
      context.lineTo(x + (longhouse ? 0.82 : 0.78), y + 0.67);
      context.lineTo(x + 0.5, y + 0.52);
    }
    context.closePath();
    context.fill();

    context.strokeStyle = appearance.roofShadow;
    context.lineWidth = 0.035;
    for (let row = 0; row < 4; row += 1) {
      const roofY = y + 0.27 + row * 0.075;
      context.beginPath();
      if (roundhouse) {
        context.ellipse(x + 0.5, y + 0.52, 0.16 + row * 0.065, 0.12 + row * 0.055, 0, Math.PI, Math.PI * 2);
      } else {
        context.moveTo(x + 0.19 + row * 0.025, roofY);
        context.lineTo(x + 0.44, roofY + 0.14);
        context.moveTo(x + 0.55, roofY + 0.14);
        context.lineTo(x + 0.83 - row * 0.025, roofY);
      }
      context.stroke();
    }
    context.strokeStyle = appearance.roofLight;
    context.lineWidth = 0.045;
    context.beginPath();
    context.moveTo(x + 0.49, y + 0.14);
    context.lineTo(x + 0.5, y + 0.51);
    context.stroke();

    // The door and window sit on the front plane; longhouses have a second window.
    const doorX = roundhouse ? 0.42 : longhouse ? 0.44 : 0.47;
    context.fillStyle = appearance.timber;
    context.fillRect(x + doorX - 0.02, y + 0.62, 0.17, 0.19);
    context.fillStyle = appearance.door;
    context.fillRect(x + doorX, y + 0.64, 0.13, 0.17);
    context.fillStyle = "#d8c291";
    context.beginPath();
    context.arc(x + doorX + 0.1, y + 0.73, 0.012, 0, Math.PI * 2);
    context.fill();

    const windowPositions = longhouse ? [0.25, 0.66] : [roundhouse ? 0.28 : 0.29];
    for (const windowX of windowPositions) {
      context.fillStyle = "#48534a";
      context.fillRect(x + windowX, y + 0.56, 0.11, 0.11);
      context.fillStyle = "#b9c5ab";
      context.fillRect(x + windowX + 0.02, y + 0.58, 0.07, 0.07);
      context.strokeStyle = appearance.timber;
      context.lineWidth = 0.035;
      context.beginPath();
      context.moveTo(x + windowX + 0.055, y + 0.57);
      context.lineTo(x + windowX + 0.055, y + 0.66);
      context.moveTo(x + windowX + 0.01, y + 0.615);
      context.lineTo(x + windowX + 0.1, y + 0.615);
      context.stroke();
    }

    if (!roundhouse) {
      context.fillStyle = appearance.chimney;
      context.fillRect(x + 0.68, y + 0.22, 0.11, 0.21);
      context.fillStyle = "#c4b9a1";
      context.fillRect(x + 0.66, y + 0.2, 0.15, 0.045);
      context.fillStyle = "#5a5042";
      context.fillRect(x + 0.7, y + 0.22, 0.07, 0.045);
    } else {
      context.fillStyle = appearance.chimney;
      context.fillRect(x + 0.69, y + 0.27, 0.09, 0.17);
    }

    context.strokeStyle = appearance.timber;
    context.lineWidth = 0.045;
    context.beginPath();
    if (roundhouse) {
      context.ellipse(x + 0.5, y + 0.66, 0.27, 0.19, 0, Math.PI * 0.12, Math.PI * 0.88);
    } else {
      context.moveTo(x + (longhouse ? 0.18 : 0.24), y + 0.49);
      context.lineTo(x + (longhouse ? 0.18 : 0.24), y + 0.83);
      context.moveTo(x + (longhouse ? 0.8 : 0.71), y + 0.5);
      context.lineTo(x + (longhouse ? 0.8 : 0.71), y + 0.81);
    }
    context.stroke();
    context.restore();
  }
}

function drawStockpile(
  context: CanvasRenderingContext2D,
  stockpile: Stockpile,
  bounds: WorldBounds,
  zoom: number
): void {
  if (!isInsideBounds(stockpile.x, stockpile.y, bounds)) return;

  const x = stockpile.x;
  const y = stockpile.y;

  if (zoom < 4) {
    context.fillStyle = "#a98a5d";
    context.fillRect(x + 0.24, y + 0.24, 0.52, 0.52);
    context.fillStyle = "#382f22";
    context.fillRect(x + 0.32, y + 0.32, 0.36, 0.36);
    if (stockpile.inventory.food > 0) {
      context.fillStyle = "#c9856c";
      context.fillRect(x + 0.25, y + 0.26, 0.12, 0.12);
    }
    if (stockpile.inventory.fish > 0) {
      context.fillStyle = "#73aeb0";
      context.fillRect(x + 0.63, y + 0.26, 0.12, 0.12);
    }
    return;
  }

  context.save();
  // A low timber platform lifts stores off the ground and anchors the pile.
  context.fillStyle = "#17231c";
  context.beginPath();
  context.ellipse(x + 0.5, y + 0.84, 0.43, 0.09, -0.04, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#63492f";
  context.beginPath();
  context.moveTo(x + 0.12, y + 0.7);
  context.lineTo(x + 0.78, y + 0.7);
  context.lineTo(x + 0.9, y + 0.82);
  context.lineTo(x + 0.22, y + 0.86);
  context.closePath();
  context.fill();
  context.fillStyle = "#a17b4e";
  context.beginPath();
  context.moveTo(x + 0.12, y + 0.66);
  context.lineTo(x + 0.77, y + 0.66);
  context.lineTo(x + 0.89, y + 0.77);
  context.lineTo(x + 0.22, y + 0.81);
  context.closePath();
  context.fill();
  context.strokeStyle = "#4b3928";
  context.lineWidth = 0.035;
  context.beginPath();
  context.moveTo(x + 0.2, y + 0.72);
  context.lineTo(x + 0.85, y + 0.72);
  context.moveTo(x + 0.25, y + 0.78);
  context.lineTo(x + 0.82, y + 0.76);
  context.stroke();

  // Two separate crates have dark side faces, lighter lids, and timber grain.
  context.fillStyle = "#5d452f";
  context.beginPath();
  context.moveTo(x + 0.17, y + 0.43);
  context.lineTo(x + 0.42, y + 0.4);
  context.lineTo(x + 0.42, y + 0.72);
  context.lineTo(x + 0.17, y + 0.74);
  context.closePath();
  context.fill();
  context.fillStyle = "#8a6742";
  context.fillRect(x + 0.17, y + 0.43, 0.25, 0.3);
  context.fillStyle = "#b99764";
  context.beginPath();
  context.moveTo(x + 0.17, y + 0.43);
  context.lineTo(x + 0.26, y + 0.36);
  context.lineTo(x + 0.51, y + 0.35);
  context.lineTo(x + 0.42, y + 0.43);
  context.closePath();
  context.fill();

  context.fillStyle = "#5a422c";
  context.beginPath();
  context.moveTo(x + 0.51, y + 0.37);
  context.lineTo(x + 0.79, y + 0.4);
  context.lineTo(x + 0.79, y + 0.73);
  context.lineTo(x + 0.51, y + 0.7);
  context.closePath();
  context.fill();
  context.fillStyle = "#9a7448";
  context.fillRect(x + 0.51, y + 0.4, 0.28, 0.31);
  context.fillStyle = "#c2a16d";
  context.beginPath();
  context.moveTo(x + 0.51, y + 0.4);
  context.lineTo(x + 0.59, y + 0.33);
  context.lineTo(x + 0.87, y + 0.35);
  context.lineTo(x + 0.79, y + 0.42);
  context.closePath();
  context.fill();

  context.strokeStyle = "#4b3828";
  context.lineWidth = 0.03;
  context.strokeRect(x + 0.17, y + 0.43, 0.25, 0.3);
  context.strokeRect(x + 0.51, y + 0.4, 0.28, 0.31);
  context.beginPath();
  context.moveTo(x + 0.29, y + 0.43);
  context.lineTo(x + 0.29, y + 0.73);
  context.moveTo(x + 0.64, y + 0.4);
  context.lineTo(x + 0.64, y + 0.72);
  context.moveTo(x + 0.51, y + 0.55);
  context.lineTo(x + 0.79, y + 0.55);
  context.stroke();

  // Inventory appears as small sacks, a log bundle, and stones rather than UI badges.
  if (stockpile.inventory.food > 0) {
    context.fillStyle = "#49352b";
    context.beginPath();
    context.ellipse(x + 0.3, y + 0.31, 0.105, 0.11, -0.12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#c9856c";
    context.beginPath();
    context.ellipse(x + 0.3, y + 0.3, 0.09, 0.095, -0.12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#f2c08a";
    context.fillRect(x + 0.27, y + 0.23, 0.06, 0.035);
  }
  if (stockpile.inventory.fish > 0) {
    context.fillStyle = "#426d72";
    context.beginPath();
    context.ellipse(x + 0.68, y + 0.28, 0.1, 0.065, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#75aeb0";
    context.beginPath();
    context.ellipse(x + 0.67, y + 0.25, 0.07, 0.045, -0.1, 0, Math.PI * 2);
    context.fill();
  }
  if (stockpile.inventory.wood > 0) {
    context.strokeStyle = "#6b5136";
    context.lineWidth = 0.075;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(x + 0.24, y + 0.53);
    context.lineTo(x + 0.41, y + 0.48);
    context.moveTo(x + 0.24, y + 0.59);
    context.lineTo(x + 0.41, y + 0.54);
    context.stroke();
    context.strokeStyle = "#c5a275";
    context.lineWidth = 0.025;
    context.beginPath();
    context.arc(x + 0.24, y + 0.53, 0.035, 0, Math.PI * 2);
    context.stroke();
  }
  if (stockpile.inventory.stone > 0) {
    context.fillStyle = "#aeb8b0";
    context.beginPath();
    context.ellipse(x + 0.69, y + 0.57, 0.075, 0.06, -0.2, 0, Math.PI * 2);
    context.ellipse(x + 0.77, y + 0.62, 0.065, 0.055, 0.1, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

/**
 * Small neutral headwear gives close-zoom specialists a second silhouette cue.
 * It deliberately uses the same restrained material palette across jobs:
 * no floating labels, bright role uniforms or extra wide-view detail.
 */
function drawRoleHeadwear(context: CanvasRenderingContext2D, role: AgentRole, bob: number, appearance: AgentAppearance): void {
  if (role === "generalist") return;

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = 0.045;
  context.fillStyle = role === "farmer" ? "#c5a15e" : role === "builder" ? "#c1a56d" : appearance.hair;
  context.strokeStyle = "#514333";

  switch (role) {
    case "forager":
      // A soft tied head-wrap, with a short knot tail at the back.
      context.beginPath();
      context.moveTo(-0.14, -0.40 - bob);
      context.lineTo(0, -0.49 - bob);
      context.lineTo(0.14, -0.40 - bob);
      context.moveTo(0.11, -0.43 - bob);
      context.lineTo(0.19, -0.48 - bob);
      context.stroke();
      break;
    case "fisher":
      // A compact rounded cap and short brim.
      context.beginPath();
      context.ellipse(0, -0.445 - bob, 0.13, 0.07, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.beginPath();
      context.moveTo(-0.15, -0.405 - bob);
      context.lineTo(0.15, -0.405 - bob);
      context.stroke();
      break;
    case "farmer":
      // A wide sun-hat brim is the farmer's most recognisable cue.
      context.beginPath();
      context.ellipse(0, -0.405 - bob, 0.235, 0.035, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.beginPath();
      context.ellipse(0, -0.46 - bob, 0.13, 0.075, 0, Math.PI, Math.PI * 2);
      context.fill();
      context.stroke();
      break;
    case "hauler":
      // A low work cap with a forward visor.
      context.fillRect(-0.13, -0.47 - bob, 0.25, 0.075);
      context.strokeRect(-0.13, -0.47 - bob, 0.25, 0.075);
      context.fillRect(0.03, -0.405 - bob, 0.16, 0.035);
      context.strokeRect(0.03, -0.405 - bob, 0.16, 0.035);
      break;
    case "builder":
      // A shallow hardhat dome, reinforced by a visible front brim and ridge.
      context.beginPath();
      context.ellipse(0, -0.455 - bob, 0.145, 0.08, 0, Math.PI, Math.PI * 2);
      context.fill();
      context.stroke();
      context.strokeRect(-0.17, -0.415 - bob, 0.34, 0.045);
      context.beginPath();
      context.moveTo(0, -0.53 - bob);
      context.lineTo(0, -0.48 - bob);
      context.stroke();
      break;
  }

  context.restore();
}

function drawRoleTool(context: CanvasRenderingContext2D, role: AgentRole, bob: number): void {
  if (role === "generalist") return;

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = 0.055;
  context.strokeStyle = "#5b4a34";
  context.fillStyle = "#a58a5d";

  switch (role) {
    case "forager":
      context.fillRect(0.22, 0.08 - bob, 0.2, 0.16);
      context.strokeRect(0.22, 0.08 - bob, 0.2, 0.16);
      context.beginPath();
      context.moveTo(0.22, 0.13 - bob);
      context.lineTo(0.42, 0.13 - bob);
      context.moveTo(0.27, 0.17 - bob);
      context.lineTo(0.27, 0.23 - bob);
      context.moveTo(0.36, 0.17 - bob);
      context.lineTo(0.36, 0.23 - bob);
      context.stroke();
      break;
    case "fisher":
      context.beginPath();
      context.moveTo(0.16, 0.18 - bob);
      context.lineTo(0.32, -0.13 - bob);
      context.lineTo(0.46, -0.43 - bob);
      context.lineTo(0.43, -0.19 - bob);
      context.stroke();
      context.strokeStyle = "#a9b9b0";
      context.lineWidth = 0.025;
      context.beginPath();
      context.moveTo(0.46, -0.43 - bob);
      context.lineTo(0.48, -0.12 - bob);
      context.stroke();
      break;
    case "farmer":
      context.beginPath();
      context.moveTo(0.16, 0.18 - bob);
      context.lineTo(0.38, -0.25 - bob);
      context.moveTo(0.27, -0.27 - bob);
      context.lineTo(0.48, -0.23 - bob);
      context.stroke();
      break;
    case "hauler":
      context.strokeRect(0.22, 0.02 - bob, 0.23, 0.17);
      context.beginPath();
      context.moveTo(0.16, 0.19 - bob);
      context.lineTo(0.48, 0.23 - bob);
      context.moveTo(0.25, 0.19 - bob);
      context.lineTo(0.23, 0.29 - bob);
      context.moveTo(0.43, 0.19 - bob);
      context.lineTo(0.45, 0.29 - bob);
      context.arc(0.45, 0.32 - bob, 0.055, 0, Math.PI * 2);
      context.stroke();
      break;
    case "builder":
      context.beginPath();
      context.moveTo(0.16, 0.18 - bob);
      context.lineTo(0.38, -0.13 - bob);
      context.stroke();
      context.strokeStyle = "#b7b9af";
      context.lineWidth = 0.09;
      context.beginPath();
      context.moveTo(0.32, -0.17 - bob);
      context.lineTo(0.48, -0.10 - bob);
      context.stroke();
      break;
  }

  context.restore();
}

function drawAgentSprite(
  context: CanvasRenderingContext2D,
  position: GridPoint,
  selected: boolean,
  moving: boolean,
  walkPhase: number,
  facing: GridPoint,
  cargoColour: string | null,
  role: AgentRole,
  appearanceId: string,
  ageYears: number,
  zoom: number
): void {
  const appearance = getAgentAppearance(appearanceId);
  const bob = moving ? Math.abs(walkPhase) * 0.035 : 0;
  const legSwing = moving ? walkPhase * 0.12 : 0;
  const bodyScale = ageYears < 14 ? 0.76 : ageYears < 18 ? 0.9 : 1;
  const angle = Math.atan2(facing.x, -facing.y);

  context.save();
  context.translate(position.x + 0.5, position.y + 0.5);
  context.rotate(angle);

  context.fillStyle = "#17231ca8";
  context.beginPath();
  context.ellipse(0.025, 0.3, 0.27, 0.105, -0.08, 0, Math.PI * 2);
  context.fill();

  if (selected) {
    context.strokeStyle = "#f0d99f";
    context.lineWidth = 0.045;
    context.setLineDash([0.07, 0.07]);
    context.beginPath();
    context.ellipse(0, 0.15, 0.37, 0.23, 0, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
  }

  context.scale(bodyScale, bodyScale);

  // A small pack is drawn first so it sits behind the shoulders.
  if (cargoColour || role === "hauler") {
    context.fillStyle = "#3e3529";
    context.beginPath();
    context.ellipse(0, 0.04 - bob, 0.17, 0.2, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = appearance.pack;
    context.fillRect(-0.11, -0.045 - bob, 0.22, 0.17);
    if (cargoColour) {
      context.fillStyle = cargoColour;
      context.fillRect(-0.065, -0.025 - bob, 0.13, 0.065);
    }
    context.strokeStyle = "#53432e";
    context.lineWidth = 0.035;
    context.strokeRect(-0.11, -0.045 - bob, 0.22, 0.17);
    context.strokeStyle = "#d6bc8a";
    context.beginPath();
    context.moveTo(-0.08, -0.015 - bob);
    context.lineTo(0.08, -0.015 - bob);
    context.stroke();
  }

  // Trousers and boots anchor the sprite to the ground.
  context.strokeStyle = appearance.trousers;
  context.lineWidth = 0.09;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(-0.065, 0.12 - bob);
  context.lineTo(-0.08 - legSwing, 0.28);
  context.moveTo(0.065, 0.12 - bob);
  context.lineTo(0.08 + legSwing, 0.28);
  context.stroke();

  context.fillStyle = appearance.shoes;
  context.beginPath();
  context.ellipse(-0.09 - legSwing, 0.29, 0.075, 0.045, -0.15, 0, Math.PI * 2);
  context.ellipse(0.09 + legSwing, 0.29, 0.075, 0.045, 0.15, 0, Math.PI * 2);
  context.fill();

  // Tunic has shoulders, a waist, a hem, and a dark edge so it reads at map scale.
  context.fillStyle = "#29372d";
  context.beginPath();
  context.moveTo(-0.18, -0.12 - bob);
  context.lineTo(-0.11, -0.17 - bob);
  context.lineTo(0.11, -0.17 - bob);
  context.lineTo(0.18, -0.12 - bob);
  context.lineTo(0.15, 0.12 - bob);
  context.lineTo(0.1, 0.16 - bob);
  context.lineTo(-0.1, 0.16 - bob);
  context.lineTo(-0.15, 0.12 - bob);
  context.closePath();
  context.fill();

  context.fillStyle = appearance.tunic;
  context.beginPath();
  context.moveTo(-0.15, -0.12 - bob);
  context.lineTo(-0.105, -0.145 - bob);
  context.lineTo(0.105, -0.145 - bob);
  context.lineTo(0.15, -0.12 - bob);
  context.lineTo(0.125, 0.105 - bob);
  context.lineTo(0.09, 0.125 - bob);
  context.lineTo(-0.09, 0.125 - bob);
  context.lineTo(-0.125, 0.105 - bob);
  context.closePath();
  context.fill();

  // Sleeves and hands are layered over the tunic.
  context.strokeStyle = appearance.skin;
  context.lineWidth = 0.075;
  context.beginPath();
  context.moveTo(-0.13, -0.09 - bob);
  context.lineTo(-0.2, 0.045 - bob);
  context.moveTo(0.13, -0.09 - bob);
  context.lineTo(0.2, 0.045 - bob);
  context.stroke();

  context.strokeStyle = "#29372d";
  context.lineWidth = 0.035;
  context.beginPath();
  context.moveTo(-0.115, 0.055 - bob);
  context.lineTo(0.115, 0.055 - bob);
  context.stroke();

  // A small job-coloured seam replaces the old ring around every villager.
  if (role !== "generalist") {
    context.strokeStyle = ROLE_VISUALS[role].markerColor;
    context.lineWidth = 0.045;
    context.beginPath();
    context.moveTo(-0.085, -0.095 - bob);
    context.lineTo(0.085, -0.04 - bob);
    context.stroke();
  }

  context.fillStyle = appearance.skin;
  context.beginPath();
  context.ellipse(0, -0.235 - bob, 0.115, 0.125, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = appearance.hair;
  context.beginPath();
  if (appearance.hairStyle === "long") {
    context.ellipse(0, -0.292 - bob, 0.12, 0.07, 0, Math.PI, Math.PI * 2);
    context.ellipse(-0.102, -0.205 - bob, 0.04, 0.14, -0.08, 0, Math.PI * 2);
    context.ellipse(0.102, -0.205 - bob, 0.04, 0.14, 0.08, 0, Math.PI * 2);
  } else if (appearance.hairStyle === "tied") {
    context.ellipse(0, -0.292 - bob, 0.12, 0.07, 0, Math.PI, Math.PI * 2);
    context.ellipse(-0.12, -0.3 - bob, 0.055, 0.06, 0, 0, Math.PI * 2);
    context.ellipse(0.095, -0.225 - bob, 0.035, 0.085, 0, -Math.PI * 0.5, Math.PI * 0.5);
  } else if (appearance.hairStyle === "cropped") {
    context.ellipse(0, -0.3 - bob, 0.108, 0.048, 0, Math.PI, Math.PI * 2);
    context.ellipse(-0.095, -0.255 - bob, 0.027, 0.045, 0, Math.PI * 0.5, Math.PI * 1.5);
    context.ellipse(0.095, -0.255 - bob, 0.027, 0.045, 0, -Math.PI * 0.5, Math.PI * 0.5);
  } else {
    context.ellipse(0, -0.292 - bob, 0.12, 0.07, 0, Math.PI, Math.PI * 2);
    context.ellipse(-0.095, -0.235 - bob, 0.035, 0.075, 0, Math.PI * 0.5, Math.PI * 1.5);
    context.ellipse(0.095, -0.235 - bob, 0.035, 0.075, 0, -Math.PI * 0.5, Math.PI * 0.5);
  }
  context.fill();

  if (zoom >= 9) {
    context.fillStyle = "#2c3029";
    context.beginPath();
    context.arc(-0.04, -0.225 - bob, 0.012, 0, Math.PI * 2);
    context.arc(0.04, -0.225 - bob, 0.012, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = appearance.trim;
    context.lineWidth = 0.025;
    context.beginPath();
    context.moveTo(-0.045, -0.16 - bob);
    context.lineTo(0.045, -0.16 - bob);
    context.stroke();
  }

  if (zoom >= 6) drawRoleTool(context, role, bob);
  if (zoom >= 8) drawRoleHeadwear(context, role, bob, appearance);

  context.restore();
}

function getCargoColour(agent: Agent): string | null {
  if (agent.inventory.wood > 0 || agent.inventory.stone > 0) return "#b69a68";
  if (agent.inventory.fish > 0) return "#6faeb0";
  if (agent.inventory.food > 0) return "#c98267";
  return null;
}


function drawAgentClusters(
  context: CanvasRenderingContext2D,
  world: WorldState,
  agents: readonly Agent[],
  selectedIds: ReadonlySet<string>,
  motion?: AgentMotionAnimator
): void {
  const clusters = new Map<string, Array<{ agent: Agent; position: GridPoint }>>();

  for (const agent of agents) {
    if (!agent.alive) continue;
    const position = getAgentVisualPosition(world, agent, motion?.getPosition(agent.id, agent) ?? agent);
    const cellX = Math.floor(position.x / 6);
    const cellY = Math.floor(position.y / 6);
    const key = `${cellX}:${cellY}`;
    const cluster = clusters.get(key) ?? [];
    cluster.push({ agent, position });
    clusters.set(key, cluster);
  }

  for (const cluster of clusters.values()) {
    const centerX = cluster.reduce((sum, entry) => sum + entry.position.x + 0.5, 0) / cluster.length;
    const centerY = cluster.reduce((sum, entry) => sum + entry.position.y + 0.5, 0) / cluster.length;
    const selected = cluster.some((entry) => selectedIds.has(entry.agent.id));

    if (cluster.length === 1) {
      context.fillStyle = selected ? "#e5d5a3" : "#b9b39b";
      context.beginPath();
      context.arc(centerX, centerY, 0.32, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = "#1c2921";
      context.beginPath();
      context.arc(centerX, centerY, 0.32, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = selected ? "#e5d5a3" : "#b9b39b";
      context.lineWidth = 0.13;
      context.beginPath();
      context.arc(centerX, centerY, 0.38, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = "#e5e7d9";
      context.font = "bold 0.3px sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(String(cluster.length), centerX, centerY + 0.01);
    }
  }
}


function drawStartingPoint(
  context: CanvasRenderingContext2D,
  point: GridPoint,
  bounds: WorldBounds
): void {
  if (!isInsideBounds(point.x, point.y, bounds)) return;

  context.strokeStyle = "#f0d38e";
  context.lineWidth = 0.1;
  context.beginPath();
  context.arc(point.x + 0.5, point.y + 0.5, 0.62, 0, Math.PI * 2);
  context.stroke();

  context.beginPath();
  context.moveTo(point.x + 0.5, point.y + 0.15);
  context.lineTo(point.x + 0.5, point.y + 0.85);
  context.moveTo(point.x + 0.15, point.y + 0.5);
  context.lineTo(point.x + 0.85, point.y + 0.5);
  context.stroke();
}

function drawAgents(
  context: CanvasRenderingContext2D,
  world: WorldState,
  agents: readonly Agent[],
  bounds: WorldBounds,
  zoom: number,
  selectedIds: ReadonlySet<string>,
  motion?: AgentMotionAnimator
): void {
  const visible = agents.filter((agent) => {
    if (!agent.alive) return false;
    const position = getAgentVisualPosition(world, agent, motion?.getPosition(agent.id, agent) ?? agent);
    return isInsideBounds(position.x, position.y, bounds);
  });

  if (zoom < 5) {
    drawAgentClusters(context, world, visible, selectedIds, motion);
    return;
  }

  const positions = new Map<Agent, GridPoint>();
  const occupantsByTile = new Map<string, Agent[]>();
  for (const agent of visible) {
    const position = getAgentVisualPosition(world, agent, motion?.getPosition(agent.id, agent) ?? agent);
    positions.set(agent, position);
    const key = Math.floor(position.x) + ":" + Math.floor(position.y);
    const occupants = occupantsByTile.get(key) ?? [];
    occupants.push(agent);
    occupantsByTile.set(key, occupants);
  }

  for (const agent of visible) {
    const position = positions.get(agent) ?? getAgentVisualPosition(world, agent);
    const key = Math.floor(position.x) + ":" + Math.floor(position.y);
    const group = occupantsByTile.get(key) ?? [];
    let renderPosition = position;
    if (group.length > 1) {
      const index = group.indexOf(agent);
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / group.length;
      const radius = Math.min(0.18, 0.09 + group.length * 0.018);
      renderPosition = {
        x: position.x + Math.cos(angle) * radius,
        y: position.y + Math.sin(angle) * radius
      };
    }
    drawAgentSprite(
      context,
      renderPosition,
      selectedIds.has(agent.id),
      (motion?.isMoving(agent.id) ?? false) || (agent.movementProgress ?? 0) > 0,
      motion?.getWalkCycle(agent.id) ?? Math.sin((agent.movementProgress ?? 0) * Math.PI),
      motion?.getFacing(agent.id) ?? { x: 0, y: -1 },
      getCargoColour(agent),
      agent.role,
      agent.id,
      agent.ageYears,
      zoom
    );
  }
}


const EMPTY_EXPLORATION: number[] = [];
const SHARED_KNOWLEDGE_PAINT = getKnowledgeOverlayPaint("shared");
const PERSONAL_KNOWLEDGE_PAINT = getKnowledgeOverlayPaint("personal");

const ACTIVITY_LABELS: Record<AgentGoal, string> = {
  seek_food: "FINDING FOOD",
  seek_fish: "FINDING FISH",
  fish: "FISHING",
  gather: "GATHERING FOOD",
  eat: "EATING",
  seek_water: "FINDING WATER",
  drink: "DRINKING",
  rest: "RESTING",
  explore: "EXPLORING",
  gather_wood: "CUTTING WOOD",
  gather_stone: "GATHERING STONE",
  deliver_resources: "HAULING MATERIALS",
  deliver_food: "DELIVERING FOOD",
  seek_shared_food: "GOING FOR FOOD",
  collect_ration: "COLLECTING FOOD",
  search_resources: "FINDING MATERIALS",
  wait_for_materials: "NEEDS MATERIALS",
  find_build_site: "CHOOSING BUILD SITE",
  build_shelter: "BUILDING SHELTER",
  prepare_field: "PREPARING FIELD",
  plant_crop: "PLANTING CROPS",
  tend_crop: "TENDING CROPS",
  harvest_crop: "HARVESTING CROPS",
  clear_failed_field: "CLEARING FIELD",
  wait_for_crops: "WAITING FOR CROPS",
  wait: "IDLE"
};

export function getAgentActivityMapLabel(goal: AgentGoal): string {
  return ACTIVITY_LABELS[goal];
}

const ACTIVITY_COLOURS: Record<AgentGoal, string> = {
  seek_food: "#c9856c",
  seek_fish: "#73aeb0",
  fish: "#73aeb0",
  gather: "#c9856c",
  eat: "#c6a4b5",
  seek_water: "#74a9c0",
  drink: "#74a9c0",
  rest: "#b1a4bf",
  explore: "#a5ad9c",
  gather_wood: "#91ad78",
  gather_stone: "#afb4b0",
  deliver_resources: "#c2b07d",
  deliver_food: "#c9856c",
  seek_shared_food: "#c6a4b5",
  collect_ration: "#c6a4b5",
  search_resources: "#a2ad8d",
  wait_for_materials: "#a2ad8d",
  find_build_site: "#d2a46f",
  build_shelter: "#d28e69",
  prepare_field: "#987d54",
  plant_crop: "#86a96d",
  tend_crop: "#9bb77a",
  harvest_crop: "#d1b05f",
  clear_failed_field: "#806b53",
  wait_for_crops: "#9b9d83",
  wait: "#9b9d83"
};

function drawAgentActivities(
  context: CanvasRenderingContext2D,
  world: WorldState,
  agents: readonly Agent[],
  bounds: WorldBounds,
  zoom: number,
  selectedIds: ReadonlySet<string>,
  motion?: AgentMotionAnimator
): void {
  const visible = agents.filter((agent) => {
    if (!agent.alive) return false;
    const position = getAgentVisualPosition(world, agent, motion?.getPosition(agent.id, agent) ?? agent);
    return isInsideBounds(position.x, position.y, bounds);
  });

  if (zoom < 5) {
    const buckets = new Map<string, {
      x: number;
      y: number;
      count: number;
      goals: Map<AgentGoal, number>;
    }>();
    for (const agent of visible) {
      const position = getAgentVisualPosition(world, agent, motion?.getPosition(agent.id, agent) ?? agent);
      const key = `${Math.floor(position.x / 6)}:${Math.floor(position.y / 6)}`;
      const bucket = buckets.get(key) ?? { x: 0, y: 0, count: 0, goals: new Map<AgentGoal, number>() };
      bucket.x += position.x + 0.5;
      bucket.y += position.y + 0.5;
      bucket.count += 1;
      bucket.goals.set(agent.currentGoal, (bucket.goals.get(agent.currentGoal) ?? 0) + 1);
      buckets.set(key, bucket);
    }

    for (const bucket of buckets.values()) {
      let dominantGoal: AgentGoal = "explore";
      let dominantCount = -1;
      for (const [goal, count] of bucket.goals) {
        if (count > dominantCount) {
          dominantGoal = goal;
          dominantCount = count;
        }
      }
      const x = bucket.x / bucket.count;
      const y = bucket.y / bucket.count;
      context.save();
      context.fillStyle = ACTIVITY_COLOURS[dominantGoal];
      context.globalAlpha = 0.78;
      context.beginPath();
      context.arc(x, y, 0.24 + Math.min(0.1, bucket.count * 0.015), 0, Math.PI * 2);
      context.fill();
      if (bucket.count > 1) {
        context.globalAlpha = 1;
        context.fillStyle = "#17221c";
        context.font = "0.3px sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(String(bucket.count), x, y + 0.01);
      }
      context.restore();
    }
    return;
  }

  const showEveryLabel = zoom >= 12 && visible.length <= 24;
  for (const agent of visible) {
    const position = getAgentVisualPosition(world, agent, motion?.getPosition(agent.id, agent) ?? agent);
    context.save();
    context.strokeStyle = ACTIVITY_COLOURS[agent.currentGoal];
    context.globalAlpha = 0.9;
    context.lineWidth = 0.055;
    context.beginPath();
    context.arc(position.x + 0.5, position.y + 0.5, 0.29, 0, Math.PI * 2);
    context.stroke();
    context.restore();

    // Keep the map quiet at normal zoom. Close-up views label a small
    // settlement; selected people remain labelled even in a larger crowd.
    if (zoom >= 9 && (showEveryLabel || selectedIds.has(agent.id))) {
      const label = getAgentActivityMapLabel(agent.currentGoal);
      const width = Math.min(5.6, Math.max(1.6, label.length * 0.255 + 0.35));
      const left = position.x + 0.5 - width / 2;
      const top = position.y - 0.28;
      context.save();
      context.globalAlpha = 0.94;
      context.fillStyle = "#17221c";
      context.fillRect(left, top, width, 0.68);
      context.strokeStyle = ACTIVITY_COLOURS[agent.currentGoal];
      context.lineWidth = 0.045;
      context.strokeRect(left, top, width, 0.68);
      context.fillStyle = "#f0ead9";
      context.font = "bold 0.42px sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(label, position.x + 0.5, top + 0.34);
      context.restore();
    }
  }
}


const AGENT_OVERLAY_COLOURS = [
  "#e5c58a",
  "#88b4a3",
  "#c69dc2",
  "#d48f75",
  "#8ba8cf",
  "#b5bd7c",
  "#c6a27d",
  "#83b9bf"
] as const;

function getAgentOverlayColour(agentId: string): string {
  let hash = 0;
  for (let index = 0; index < agentId.length; index += 1) {
    hash = (Math.imul(hash, 31) + agentId.charCodeAt(index)) | 0;
  }
  return AGENT_OVERLAY_COLOURS[Math.abs(hash) % AGENT_OVERLAY_COLOURS.length] ?? "#e5c58a";
}

function drawAgentOverlays(
  context: CanvasRenderingContext2D,
  world: WorldState,
  selectedAgents: readonly Agent[],
  bounds: WorldBounds,
  layers: RenderLayers,
  visibilityCache: Map<string, { key: string; tiles: GridPoint[] }>,
  zoom: number
): void {
  const motion = layers.motion;
  if (layers.showVision && zoom >= 5) {
    for (const agent of selectedAgents) {
      const buildingSignature = world.buildings.map((building) => `${building.x},${building.y}`).join(";");
      const key = `${agent.x}:${agent.y}:${agent.sightRadius ?? 7}:${buildingSignature}`;
      const cached = visibilityCache.get(agent.id);
      let visible = cached?.key === key ? cached.tiles : null;
      if (!visible) {
        visible = computeVisibleTiles(
          world,
          { x: agent.x, y: agent.y },
          agent.sightRadius ?? 7
        );
        visibilityCache.set(agent.id, { key, tiles: visible });
      }

      context.save();
      context.fillStyle = getAgentOverlayColour(agent.id);
      context.globalAlpha = 0.14;
      for (const point of visible) {
        if (isInsideBounds(point.x, point.y, bounds)) {
          context.fillRect(point.x + 0.08, point.y + 0.08, 0.84, 0.84);
        }
      }
      context.restore();
    }
  }

  for (const agent of selectedAgents) {
    const visual = getAgentVisualPosition(world, agent, motion?.getPosition(agent.id, agent) ?? agent);
    const startX = visual.x + 0.5;
    const startY = visual.y + 0.5;

    const taskColour = getGoalLineColour(agent.currentGoal);

    if (layers.showTrails && motion && zoom >= 3) {
      const trail = motion.getTrail(agent.id);
      if (trail.length > 1) {
        context.save();
        context.globalAlpha = 0.48;
        context.strokeStyle = taskColour;
        context.lineWidth = 0.06;
        context.lineCap = "round";
        context.lineJoin = "round";
        context.setLineDash([0.08, 0.24]);
        context.beginPath();
        const first = trail[0];
        if (first) context.moveTo(first.x + 0.5, first.y + 0.5);
        for (let index = 1; index < trail.length; index += 1) {
          const point = trail[index];
          if (point) context.lineTo(point.x + 0.5, point.y + 0.5);
        }
        context.stroke();
        context.restore();
      }
    }

    if (layers.showRoutes && zoom >= 2) {
      const nextStep = agent.plannedPath?.[0];
      if (nextStep) {
        const endX = nextStep.x + 0.5;
        const endY = nextStep.y + 0.5;
        const deltaX = endX - startX;
        const deltaY = endY - startY;
        const length = Math.hypot(deltaX, deltaY);
        if (length > 0.05) {
          const unitX = deltaX / length;
          const unitY = deltaY / length;
          const headLength = Math.min(0.2, length * 0.45);
          const baseX = endX - unitX * headLength;
          const baseY = endY - unitY * headLength;
          const wingX = -unitY * headLength * 0.62;
          const wingY = unitX * headLength * 0.62;

          // SOLID: the next committed movement step only. Its pale centre and
          // dark outline distinguish the immediate leg from the full dashed
          // route and dotted history without drawing through obstacles to the
          // final destination.
          context.save();
          context.lineCap = "round";
          context.lineJoin = "round";
          context.setLineDash([]);
          context.globalAlpha = 1;
          context.strokeStyle = "#17231c";
          context.lineWidth = 0.2;
          context.beginPath();
          context.moveTo(startX, startY);
          context.lineTo(endX, endY);
          context.moveTo(baseX + wingX, baseY + wingY);
          context.lineTo(endX, endY);
          context.lineTo(baseX - wingX, baseY - wingY);
          context.stroke();

          context.strokeStyle = "#f3e7c1";
          context.lineWidth = 0.085;
          context.beginPath();
          context.moveTo(startX, startY);
          context.lineTo(endX, endY);
          context.moveTo(baseX + wingX, baseY + wingY);
          context.lineTo(endX, endY);
          context.lineTo(baseX - wingX, baseY - wingY);
          context.stroke();
          context.restore();
        }
      }

      // DASHED: the actual planned walkable route around terrain and structures.
      if (agent.plannedPath && agent.plannedPath.length > 0) {
        context.save();
        context.strokeStyle = taskColour;
        context.globalAlpha = 0.9;
        context.lineWidth = 0.085;
        context.lineCap = "round";
        context.lineJoin = "round";
        context.setLineDash([0.28, 0.18]);
        context.beginPath();
        context.moveTo(startX, startY);
        for (const point of agent.plannedPath) {
          context.lineTo(point.x + 0.5, point.y + 0.5);
        }
        context.stroke();
        context.restore();
      }
    }

    if (layers.showTargets && zoom >= 2 && agent.destination) {
      const target = agent.destination;
      context.save();
      const destinationColour = getGoalLineColour(agent.currentGoal);
      context.strokeStyle = destinationColour;
      context.fillStyle = destinationColour;
      context.lineWidth = 0.085;
      context.beginPath();
      context.arc(target.x + 0.5, target.y + 0.5, 0.34, 0, Math.PI * 2);
      context.globalAlpha = 0.16;
      context.fill();
      context.globalAlpha = 0.9;
      context.stroke();
      context.beginPath();
      context.moveTo(target.x + 0.5, target.y + 0.05);
      context.lineTo(target.x + 0.5, target.y + 0.95);
      context.moveTo(target.x + 0.05, target.y + 0.5);
      context.lineTo(target.x + 0.95, target.y + 0.5);
      context.stroke();
      context.restore();
    }
  }

  if (layers.selectionRect) {
    const rect = layers.selectionRect;
    context.save();
    context.fillStyle = "rgba(212, 188, 131, 0.11)";
    context.strokeStyle = "rgba(241, 214, 155, 0.92)";
    context.lineWidth = 0.065;
    context.setLineDash([0.22, 0.14]);
    context.fillRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
    context.strokeRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
    context.restore();
  }
}

/** A lightweight, read-only Canvas 2D renderer for the authoritative world state. */
export class CanvasWorldRenderer {
  private readonly visibilityCache = new Map<string, { key: string; tiles: GridPoint[] }>();
  private woodLookupTick = -1;
  private woodQuantities = new Map<string, number>();
  private terrainTiles: Tile[][] | null = null;
  private baseTerrainCanvas: HTMLCanvasElement | null = null;
  private readonly terrainDetailChunks = new Map<string, HTMLCanvasElement>();
  private knowledgeWorld: WorldState | null = null;
  private knowledgeSharedSource: number[] | null = null;
  private knowledgeSharedLength = -1;
  private knowledgeAgentSources: Array<{ agent: Agent; source: number[] | undefined; length: number }> = [];
  private knowledgeCanvas: HTMLCanvasElement | null = null;
  private knowledgeContext: CanvasRenderingContext2D | null = null;
  private knowledgeSharedTiles = new Set<number>();
  private knowledgePersonalTiles = new Set<number>();

  private paintKnowledgeTile(index: number, fill: string): void {
    const context = this.knowledgeContext;
    const world = this.knowledgeWorld;
    if (!context || !world || !Number.isInteger(index) || index < 0 || index >= world.width * world.height) return;
    const x = index % world.width;
    const y = Math.floor(index / world.width);
    // A tile may change from private amber to shared green. Clear its old
    // pixel first so successive colours never accumulate into a muddy block.
    context.clearRect(x, y, 1, 1);
    context.fillStyle = fill;
    context.fillRect(x, y, 1, 1);
  }

  private ensureKnowledgeOverlay(world: WorldState): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;
    const sharedSource = world.exploredTiles ?? EMPTY_EXPLORATION;
    const livingAgents = world.agents.filter((agent) => agent.alive);
    const structureMatches = this.knowledgeWorld === world &&
      this.knowledgeSharedSource === sharedSource &&
      this.knowledgeAgentSources.length === livingAgents.length &&
      livingAgents.every((agent, index) => {
        const prior = this.knowledgeAgentSources[index];
        return prior?.agent === agent && prior.source === agent.exploredTiles;
      });
    const lengthsOnlyGrew = this.knowledgeSharedLength <= sharedSource.length &&
      this.knowledgeAgentSources.every((prior, index) =>
        prior.length <= (livingAgents[index]?.exploredTiles?.length ?? 0)
      );

    // Exploration arrays are append-only during play. Paint only newly discovered
    // pixels instead of rebuilding a full-world ImageData every time somebody moves.
    if (
      structureMatches &&
      lengthsOnlyGrew &&
      this.knowledgeCanvas &&
      this.knowledgeContext
    ) {
      for (let offset = this.knowledgeSharedLength; offset < sharedSource.length; offset += 1) {
        const index = sharedSource[offset];
        if (index === undefined || this.knowledgeSharedTiles.has(index)) continue;
        this.knowledgeSharedTiles.add(index);
        this.knowledgePersonalTiles.delete(index);
        this.paintKnowledgeTile(index, SHARED_KNOWLEDGE_PAINT.fill);
      }

      for (let agentIndex = 0; agentIndex < livingAgents.length; agentIndex += 1) {
        const agent = livingAgents[agentIndex];
        const prior = this.knowledgeAgentSources[agentIndex];
        if (!agent || !prior) continue;
        const source = agent.exploredTiles ?? [];
        for (let offset = prior.length; offset < source.length; offset += 1) {
          const index = source[offset];
          if (
            index === undefined ||
            this.knowledgeSharedTiles.has(index) ||
            this.knowledgePersonalTiles.has(index)
          ) continue;
          this.knowledgePersonalTiles.add(index);
          this.paintKnowledgeTile(index, PERSONAL_KNOWLEDGE_PAINT.fill);
        }
        prior.length = source.length;
      }
      this.knowledgeSharedLength = sharedSource.length;
      return this.knowledgeCanvas;
    }

    // A new world, changed source array, removed inhabitant or shortened memory
    // requires one complete rebuild so obsolete private discoveries can disappear.
    const canvas = document.createElement("canvas");
    canvas.width = world.width;
    canvas.height = world.height;
    const offscreen = canvas.getContext("2d");
    if (!offscreen) return null;

    const shared = new Set(sharedSource.filter((index) =>
      Number.isInteger(index) && index >= 0 && index < world.width * world.height
    ));
    const personal = new Set<number>();
    const agentSources = livingAgents.map((agent) => ({
      agent,
      source: agent.exploredTiles,
      length: agent.exploredTiles?.length ?? 0
    }));
    for (const agent of livingAgents) {
      for (const index of agent.exploredTiles ?? []) {
        if (
          Number.isInteger(index) &&
          index >= 0 &&
          index < world.width * world.height &&
          !shared.has(index)
        ) personal.add(index);
      }
    }

    const image = offscreen.createImageData(world.width, world.height);
    for (let index = 0; index < world.width * world.height; index += 1) {
      const offset = index * 4;
      if (shared.has(index)) {
        image.data[offset] = SHARED_KNOWLEDGE_PAINT.red;
        image.data[offset + 1] = SHARED_KNOWLEDGE_PAINT.green;
        image.data[offset + 2] = SHARED_KNOWLEDGE_PAINT.blue;
        image.data[offset + 3] = SHARED_KNOWLEDGE_PAINT.alpha;
      } else if (personal.has(index)) {
        image.data[offset] = PERSONAL_KNOWLEDGE_PAINT.red;
        image.data[offset + 1] = PERSONAL_KNOWLEDGE_PAINT.green;
        image.data[offset + 2] = PERSONAL_KNOWLEDGE_PAINT.blue;
        image.data[offset + 3] = PERSONAL_KNOWLEDGE_PAINT.alpha;
      }
      // Unknown terrain remains transparent: the land itself is still visible.
    }
    offscreen.putImageData(image, 0, 0);
    this.knowledgeWorld = world;
    this.knowledgeSharedSource = sharedSource;
    this.knowledgeSharedLength = sharedSource.length;
    this.knowledgeAgentSources = agentSources;
    this.knowledgeSharedTiles = shared;
    this.knowledgePersonalTiles = personal;
    this.knowledgeCanvas = canvas;
    this.knowledgeContext = offscreen;
    return canvas;
  }

  private drawKnowledgeOverlay(world: WorldState, context: CanvasRenderingContext2D): void {
    const overlay = this.ensureKnowledgeOverlay(world);
    if (!overlay || typeof context.drawImage !== "function") return;
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(overlay, 0, 0);
    context.restore();
  }

  private getWoodQuantities(world: WorldState): ReadonlyMap<string, number> {
    if (this.woodLookupTick !== world.tick) {
      const nextQuantities = new Map<string, number>();
      for (const resource of world.resources) {
        if (resource.kind !== "wood") continue;
        const key = `${resource.x}:${resource.y}`;
        nextQuantities.set(key, (nextQuantities.get(key) ?? 0) + resource.quantity);
      }

      // A changed tree only affects its own 16×16 detail chunk. Keeping all
      // other chunks avoids rebuilding the visible forest on every harvest.
      for (const chunkKey of getChangedTerrainDetailChunkKeys(this.woodQuantities, nextQuantities)) {
        this.terrainDetailChunks.delete(chunkKey);
      }
      this.woodQuantities = nextQuantities;
      this.woodLookupTick = world.tick;
    }
    return this.woodQuantities;
  }

  private ensureBaseTerrain(world: WorldState): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;
    if (this.terrainTiles !== world.tiles) {
      this.terrainTiles = world.tiles;
      this.baseTerrainCanvas = null;
      this.terrainDetailChunks.clear();
    }
    if (this.baseTerrainCanvas) return this.baseTerrainCanvas;

    const canvas = document.createElement("canvas");
    canvas.width = world.width;
    canvas.height = world.height;
    const offscreen = canvas.getContext("2d", { alpha: false });
    if (!offscreen) return null;

    const image = offscreen.createImageData(world.width, world.height);
    for (let y = 0; y < world.height; y += 1) {
      const row = world.tiles[y];
      if (!row) continue;
      for (let x = 0; x < world.width; x += 1) {
        const tile = row[x];
        if (!tile) continue;
        const colour = getTerrainBaseColour(tile, x, y);
        const offset = (y * world.width + x) * 4;
        image.data[offset] = Number.parseInt(colour.slice(1, 3), 16);
        image.data[offset + 1] = Number.parseInt(colour.slice(3, 5), 16);
        image.data[offset + 2] = Number.parseInt(colour.slice(5, 7), 16);
        image.data[offset + 3] = 255;
      }
    }
    offscreen.putImageData(image, 0, 0);
    this.baseTerrainCanvas = canvas;
    return canvas;
  }

  private getTerrainDetailChunk(
    world: WorldState,
    chunkX: number,
    chunkY: number,
    woodQuantities: ReadonlyMap<string, number>
  ): HTMLCanvasElement | null {
    const chunkSize = 16;
    const pixelsPerTile = 8;
    const key = `${chunkX}:${chunkY}`;
    const cached = this.terrainDetailChunks.get(key);
    if (cached) return cached;
    const left = chunkX * chunkSize;
    const top = chunkY * chunkSize;
    const width = Math.min(chunkSize, world.width - left);
    const height = Math.min(chunkSize, world.height - top);
    if (width <= 0 || height <= 0 || typeof document === "undefined") return null;

    const canvas = document.createElement("canvas");
    canvas.width = width * pixelsPerTile;
    canvas.height = height * pixelsPerTile;
    const detail = canvas.getContext("2d");
    if (!detail) return null;
    detail.scale(pixelsPerTile, pixelsPerTile);
    drawTerrainDetails(detail, world, {
      left, top, right: left + width, bottom: top + height
    }, 12, woodQuantities);
    this.terrainDetailChunks.set(key, canvas);
    return canvas;
  }

  private drawCachedTerrain(
    world: WorldState,
    context: CanvasRenderingContext2D,
    bounds: WorldBounds,
    zoom: number,
    woodQuantities: ReadonlyMap<string, number>
  ): boolean {
    const base = this.ensureBaseTerrain(world);
    if (!base || typeof context.drawImage !== "function") return false;
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(base, 0, 0);
    if (zoom >= 11.5) {
      const chunkSize = 16;
      const firstX = Math.max(0, Math.floor(bounds.left / chunkSize));
      const firstY = Math.max(0, Math.floor(bounds.top / chunkSize));
      const lastX = Math.min(Math.ceil(world.width / chunkSize) - 1, Math.floor((bounds.right - 1) / chunkSize));
      const lastY = Math.min(Math.ceil(world.height / chunkSize) - 1, Math.floor((bounds.bottom - 1) / chunkSize));
      for (let chunkY = firstY; chunkY <= lastY; chunkY += 1) {
        for (let chunkX = firstX; chunkX <= lastX; chunkX += 1) {
          const chunk = this.getTerrainDetailChunk(world, chunkX, chunkY, woodQuantities);
          if (chunk) context.drawImage(chunk, chunkX * chunkSize, chunkY * chunkSize, chunk.width / 8, chunk.height / 8);
        }
      }
    }
    context.restore();
    return true;
  }

  render(
    world: WorldState,
    camera: Camera,
    context: CanvasRenderingContext2D,
    viewport: ViewportSize,
    layers: RenderLayers = {}
  ): void {
    if (viewport.width <= 0 || viewport.height <= 0) return;

    const ratio = getCappedPixelRatio(
      Math.max(1, context.canvas.width / viewport.width)
    );

    context.save();
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, viewport.width, viewport.height);
    context.fillStyle = "#19251f";
    context.fillRect(0, 0, viewport.width, viewport.height);

    context.translate(
      viewport.width / 2 - camera.centerX * camera.zoom,
      viewport.height / 2 - camera.centerY * camera.zoom
    );
    context.scale(camera.zoom, camera.zoom);

    const bounds = clampBounds(getVisibleWorldBounds(camera, viewport), world);

    if (layers.terrain !== false) {
      const woodQuantities = this.getWoodQuantities(world);
      if (!this.drawCachedTerrain(world, context, bounds, camera.zoom, woodQuantities)) {
        drawTerrain(context, world, bounds, camera.zoom, woodQuantities);
      }
    }

    if (layers.resourceDensity) {
      drawResourceDensity(context, world.resources, bounds, camera.zoom);
    }

    if (layers.resources !== false) {
      drawResources(context, world.resources, bounds, camera.zoom);
    }

    if (layers.farms !== false) drawFarmPlots(context, world.farmPlots ?? [], bounds, camera.zoom);
    if (layers.knowledge) this.drawKnowledgeOverlay(world, context);

    if (layers.buildings !== false) {
      drawBuildings(context, world.buildings, bounds, camera.zoom);
    }

    if (layers.stockpile !== false) {
      drawStockpile(context, world.stockpile, bounds, camera.zoom);
    }

    if (layers.startingPoint) {
      drawStartingPoint(context, layers.startingPoint, bounds);
    }

    const selectedIds = new Set(layers.selectedAgentIds ?? []);
    if (layers.selectedAgentId) selectedIds.add(layers.selectedAgentId);
    const selectedAgents = world.agents.filter((agent) => agent.alive && selectedIds.has(agent.id));

    if (selectedAgents.length > 0 || layers.selectionRect) {
      drawAgentOverlays(context, world, selectedAgents, bounds, layers, this.visibilityCache, camera.zoom);
    }

    if (layers.agents !== false) {
      drawAgents(context, world, world.agents, bounds, camera.zoom, selectedIds, layers.motion);
    }

    if (layers.activities) {
      drawAgentActivities(context, world, world.agents, bounds, camera.zoom, selectedIds, layers.motion);
    }

    context.restore();
  }
}

/** Configure a canvas backing store without allowing extreme high-DPI allocations. */
export function resizeCanvas(
  canvas: HTMLCanvasElement,
  viewport: ViewportSize,
  devicePixelRatio = 1
): number {
  if (
    !Number.isFinite(viewport.width) ||
    !Number.isFinite(viewport.height) ||
    viewport.width <= 0 ||
    viewport.height <= 0
  ) {
    throw new RangeError("Canvas viewport dimensions must be positive finite numbers.");
  }

  const ratio = getCappedPixelRatio(devicePixelRatio);
  const width = Math.max(1, Math.round(viewport.width * ratio));
  const height = Math.max(1, Math.round(viewport.height * ratio));

  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return ratio;
}
