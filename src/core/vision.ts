import type { GridPoint, Tile, WorldState } from "./types";

interface VisibilityCache {
  tiles: Tile[][];
  buildings: WorldState["buildings"];
  buildingCount: number;
  values: Map<string, GridPoint[]>;
}
const visibilityCaches = new WeakMap<WorldState, VisibilityCache>();
const MAX_CACHED_VISIBILITY_ORIGINS = 128;
function getVisibilityCache(world: WorldState): VisibilityCache {
  const existing = visibilityCaches.get(world);
  if (existing && existing.tiles === world.tiles &&
      existing.buildings === world.buildings &&
      existing.buildingCount === world.buildings.length) return existing;
  const refreshed: VisibilityCache = {
    tiles: world.tiles, buildings: world.buildings,
    buildingCount: world.buildings.length, values: new Map()
  };
  visibilityCaches.set(world, refreshed);
  return refreshed;
}

function blocksSight(world: WorldState, point: GridPoint, buildingIndices: ReadonlySet<number>): boolean {
  const tile = world.tiles[point.y]?.[point.x];
  if (!tile) return true;
  if (
    !tile.walkable ||
    tile.terrain === "mountain" ||
    tile.terrain === "forest" ||
    tile.waterKind !== "none"
  ) return true;
  return buildingIndices.has(point.y * world.width + point.x);
}

/** Returns visible tile coordinates within radius, including the blocking edge tile. */
export function computeVisibleTiles(
  world: WorldState,
  origin: GridPoint,
  radius: number
): GridPoint[] {
  if (!Number.isFinite(radius) || radius < 0 || !Number.isInteger(radius)) {
    throw new RangeError("Vision radius must be a non-negative whole number.");
  }
  if (
    !Number.isInteger(origin.x) || !Number.isInteger(origin.y) ||
    origin.x < 0 || origin.y < 0 || origin.x >= world.width || origin.y >= world.height
  ) {
    return [];
  }

  const cache = getVisibilityCache(world);
  const cacheKey = `${origin.x}:${origin.y}:${radius}`;
  const cached = cache.values.get(cacheKey);
  if (cached) {
    cache.values.delete(cacheKey);
    cache.values.set(cacheKey, cached);
    return cached;
  }
  const buildingIndices = new Set(world.buildings.map((building) => building.y * world.width + building.x));
  const visible = new Map<string, GridPoint[] extends never ? never : GridPoint>();
  const add = (point: GridPoint) => visible.set(`${point.x}:${point.y}`, point);

  const hasLineOfSight = (target: GridPoint): boolean => {
    let x = origin.x;
    let y = origin.y;
    const dx = Math.abs(target.x - origin.x);
    const dy = Math.abs(target.y - origin.y);
    const sx = origin.x < target.x ? 1 : -1;
    const sy = origin.y < target.y ? 1 : -1;
    let error = dx - dy;

    while (x !== target.x || y !== target.y) {
      const doubled = 2 * error;
      if (doubled > -dy) {
        error -= dy;
        x += sx;
      }
      if (doubled < dx) {
        error += dx;
        y += sy;
      }

      if (x === target.x && y === target.y) return true;
      if (blocksSight(world, { x, y }, buildingIndices)) return false;
    }
    return true;
  };

  for (let y = Math.max(0, origin.y - radius); y <= Math.min(world.height - 1, origin.y + radius); y += 1) {
    for (let x = Math.max(0, origin.x - radius); x <= Math.min(world.width - 1, origin.x + radius); x += 1) {
      const distanceX = x - origin.x;
      const distanceY = y - origin.y;
      if (distanceX * distanceX + distanceY * distanceY > radius * radius) continue;
      const target = { x, y };
      if (hasLineOfSight(target)) add(target);
    }
  }

  const result = [...visible.values()];
  cache.values.set(cacheKey, result);
  if (cache.values.size > MAX_CACHED_VISIBILITY_ORIGINS) {
    const oldest = cache.values.keys().next().value as string | undefined;
    if (oldest !== undefined) cache.values.delete(oldest);
  }
  return result;
}
