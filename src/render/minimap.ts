import type { WorldState } from "../core/types";
import type { Camera, ViewportSize } from "./camera";
import { getTerrainBaseColour } from "./terrain-style";

export interface MiniMapPoint { x: number; y: number; }
export interface MiniMapWorldSize { width: number; height: number; }

interface MiniMapTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

function getTransform(world: MiniMapWorldSize, viewport: ViewportSize): MiniMapTransform {
  if (
    !Number.isFinite(world.width) || !Number.isFinite(world.height) ||
    world.width <= 0 || world.height <= 0 ||
    !Number.isFinite(viewport.width) || !Number.isFinite(viewport.height) ||
    viewport.width <= 0 || viewport.height <= 0
  ) {
    throw new RangeError("Minimap world and viewport sizes must be positive and finite.");
  }

  const scale = Math.min(viewport.width / world.width, viewport.height / world.height);
  return {
    scale,
    offsetX: (viewport.width - world.width * scale) / 2,
    offsetY: (viewport.height - world.height * scale) / 2
  };
}

export function worldToMiniMap(
  point: MiniMapPoint,
  world: MiniMapWorldSize,
  viewport: ViewportSize
): MiniMapPoint {
  const transform = getTransform(world, viewport);
  return {
    x: transform.offsetX + point.x * transform.scale,
    y: transform.offsetY + point.y * transform.scale
  };
}

export function miniMapToWorld(
  point: MiniMapPoint,
  world: MiniMapWorldSize,
  viewport: ViewportSize
): MiniMapPoint {
  const transform = getTransform(world, viewport);
  return {
    x: Math.max(0, Math.min(world.width, (point.x - transform.offsetX) / transform.scale)),
    y: Math.max(0, Math.min(world.height, (point.y - transform.offsetY) / transform.scale))
  };
}

/** Draw a sampled terrain overview and the current camera rectangle. */
export function drawMiniMap(
  context: CanvasRenderingContext2D,
  world: WorldState,
  camera: Camera
): void {
  const width = context.canvas.width;
  const height = context.canvas.height;
  if (width <= 0 || height <= 0) return;

  const transform = getTransform(world, { width, height });
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#101a15";
  context.fillRect(0, 0, width, height);

  // Sample terrain at minimap-pixel resolution instead of drawing every world tile.
  // This bounds minimap work to its small canvas even for the largest supported map.
  const mapPixelWidth = Math.min(width, Math.ceil(world.width * transform.scale));
  const mapPixelHeight = Math.min(height, Math.ceil(world.height * transform.scale));
  for (let pixelY = 0; pixelY < mapPixelHeight; pixelY += 1) {
    const worldY = Math.min(world.height - 1, Math.floor(pixelY / transform.scale));
    const row = world.tiles[worldY];
    if (!row) continue;
    for (let pixelX = 0; pixelX < mapPixelWidth; pixelX += 1) {
      const worldX = Math.min(world.width - 1, Math.floor(pixelX / transform.scale));
      const tile = row[worldX];
      if (!tile) continue;
      context.fillStyle = getTerrainBaseColour(tile, worldX, worldY);
      context.fillRect(transform.offsetX + pixelX, transform.offsetY + pixelY, 1, 1);
    }
  }

  const resourceColours: Record<string, string> = {
    wood: "#91ad78", stone: "#c0c6c0", wild_food: "#c9856c", fish: "#73b0b5"
  };
  for (const resource of world.resources) {
    if (resource.quantity <= 0) continue;
    const point = worldToMiniMap({ x: resource.x + 0.5, y: resource.y + 0.5 }, world, { width, height });
    context.fillStyle = resourceColours[resource.kind] ?? "#d0c8ad";
    context.beginPath();
    context.arc(point.x, point.y, 1.05, 0, Math.PI * 2);
    context.fill();
  }

  for (const building of world.buildings) {
    const point = worldToMiniMap({ x: building.x + 0.5, y: building.y + 0.5 }, world, { width, height });
    context.fillStyle = building.status === "complete" ? "#e0cea0" : "#a98a6b";
    context.fillRect(point.x - 1.15, point.y - 1.15, 2.3, 2.3);
  }

  const roleColours: Record<string, string> = {
    forager: "#d2a16e", fisher: "#79b8c0", farmer: "#91b879",
    hauler: "#c0a16c", builder: "#c58d72", generalist: "#a9b3a4"
  };
  for (const agent of world.agents) {
    if (!agent.alive) continue;
    const point = worldToMiniMap({ x: agent.x + 0.5, y: agent.y + 0.5 }, world, { width, height });
    context.fillStyle = roleColours[agent.role] ?? "#d2bd8b";
    context.beginPath();
    context.arc(point.x, point.y, 1.45, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#17231c";
    context.lineWidth = 0.55;
    context.stroke();
  }

  const halfWidth = width / (2 * camera.zoom);
  const halfHeight = height / (2 * camera.zoom);
  const topLeft = worldToMiniMap({
    x: camera.centerX - halfWidth,
    y: camera.centerY - halfHeight
  }, world, { width, height });
  const bottomRight = worldToMiniMap({
    x: camera.centerX + halfWidth,
    y: camera.centerY + halfHeight
  }, world, { width, height });

  context.strokeStyle = "#f1d69b";
  context.lineWidth = 1.5;
  context.strokeRect(
    topLeft.x,
    topLeft.y,
    Math.max(2, bottomRight.x - topLeft.x),
    Math.max(2, bottomRight.y - topLeft.y)
  );

  context.fillStyle = "#f1d69b";
  const store = worldToMiniMap({ x: world.stockpile.x + 0.5, y: world.stockpile.y + 0.5 }, world, { width, height });
  context.fillRect(store.x - 2, store.y - 2, 4, 4);
}
