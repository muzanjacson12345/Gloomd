import type { Tile, WorldState } from "../core/types";
import type { Camera, ViewportSize } from "./camera";
import { getTerrainBaseColour } from "./terrain-style";
import { ROLE_VISUALS } from "../core/role-visuals";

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


const terrainRasterCache = new WeakMap<Tile[][], Map<string, HTMLCanvasElement>>();

function createCachedTerrainRaster(
  world: WorldState,
  width: number,
  height: number,
  scale: number
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  let worldCache = terrainRasterCache.get(world.tiles);
  if (!worldCache) {
    worldCache = new Map<string, HTMLCanvasElement>();
    terrainRasterCache.set(world.tiles, worldCache);
  }
  const key = `${width}x${height}`;
  const cached = worldCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const raster = canvas.getContext("2d");
  if (!raster) return null;

  const image = raster.createImageData(width, height);
  for (let pixelY = 0; pixelY < height; pixelY += 1) {
    const worldY = Math.min(world.height - 1, Math.floor(pixelY / scale));
    const row = world.tiles[worldY];
    if (!row) continue;
    for (let pixelX = 0; pixelX < width; pixelX += 1) {
      const worldX = Math.min(world.width - 1, Math.floor(pixelX / scale));
      const tile = row[worldX];
      if (!tile) continue;
      const colour = getTerrainBaseColour(tile, worldX, worldY);
      const offset = (pixelY * width + pixelX) * 4;
      image.data[offset] = Number.parseInt(colour.slice(1, 3), 16);
      image.data[offset + 1] = Number.parseInt(colour.slice(3, 5), 16);
      image.data[offset + 2] = Number.parseInt(colour.slice(5, 7), 16);
      image.data[offset + 3] = 255;
    }
  }
  raster.putImageData(image, 0, 0);
  worldCache.set(key, canvas);
  return canvas;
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

  // Terrain is static for a generated world, so rasterize it once per minimap
  // size and reuse a single image blit while only people/resources/view box move.
  const mapPixelWidth = Math.min(width, Math.ceil(world.width * transform.scale));
  const mapPixelHeight = Math.min(height, Math.ceil(world.height * transform.scale));
  const terrainRaster = createCachedTerrainRaster(
    world,
    mapPixelWidth,
    mapPixelHeight,
    transform.scale
  );
  if (terrainRaster && typeof context.drawImage === "function") {
    context.drawImage(terrainRaster, transform.offsetX, transform.offsetY);
  } else {
    // Keep the renderer usable in non-browser/test contexts without offscreen canvases.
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

  for (const agent of world.agents) {
    if (!agent.alive) continue;
    const point = worldToMiniMap({ x: agent.x + 0.5, y: agent.y + 0.5 }, world, { width, height });
    context.fillStyle = ROLE_VISUALS[agent.role].markerColor;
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
