import type { Tile } from "../core/types";

export interface MapLegendItem {
  label: string;
  color: string;
}

export const TERRAIN_LEGEND_ITEMS: readonly MapLegendItem[] = [
  { label: "OCEAN", color: "#254a57" },
  { label: "FRESHWATER", color: "#3e7180" },
  { label: "RIVER", color: "#4a8190" },
  { label: "COAST / BEACH", color: "#b7a078" },
  { label: "GRASSLAND", color: "#6f8b58" },
  { label: "FOREST", color: "#3f5f42" },
  { label: "HILLS", color: "#858258" },
  { label: "MOUNTAINS", color: "#88938e" }
] as const;

export const MAP_SYMBOL_LEGEND_ITEMS: readonly (MapLegendItem & { shape: "dot" | "square" })[] = [
  { label: "WILD FOOD", color: "#c57d65", shape: "dot" },
  { label: "FISH", color: "#77aeb0", shape: "dot" },
  { label: "WOOD", color: "#b19770", shape: "dot" },
  { label: "STONE", color: "#a5aaa5", shape: "dot" },
  { label: "PEOPLE", color: "#d0b88b", shape: "dot" },
  { label: "BUILDINGS", color: "#b5a17a", shape: "square" },
  { label: "STOCKPILE", color: "#806342", shape: "square" }
] as const;

/** Stable coordinate noise for decoration; it never consumes simulation randomness. */
export function terrainVariation(x: number, y: number, salt = 0): number {
  let hash = Math.imul((x + salt) | 0, 0x45d9f3b);
  hash = Math.imul(hash ^ Math.imul((y - salt) | 0, 0x27d4eb2d), 0x45d9f3b);
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x45d9f3b);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 0xffff_ffff;
}

export type BiomeTreeKind = "broadleaf" | "conifer" | "coastal";

export function getBiomeTreeKind(terrain: Tile["terrain"], x: number, y: number): BiomeTreeKind | null {
  const chance = terrainVariation(x, y, 61);
  switch (terrain) {
    case "grassland": return chance > 0.94 ? "broadleaf" : null;
    case "hill": return chance > 0.84 ? "conifer" : null;
    case "mountain": return chance > 0.76 ? "conifer" : null;
    case "beach": return chance > 0.975 ? "coastal" : null;
    case "forest":
    case "water":
    case "river":
      return null;
  }
}

function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function mixHex(from: string, to: string, amount: number): string {
  const ratio = clamp(amount);
  const fromValue = Number.parseInt(from.slice(1), 16);
  const toValue = Number.parseInt(to.slice(1), 16);
  const channels = [16, 8, 0].map((shift) => {
    const a = (fromValue >> shift) & 0xff;
    const b = (toValue >> shift) & 0xff;
    return Math.round(a + (b - a) * ratio).toString(16).padStart(2, "0");
  });
  return "#" + channels.join("");
}

function shade(hex: string, amount: number): string {
  return amount >= 0
    ? mixHex(hex, "#ffffff", amount)
    : mixHex(hex, "#000000", -amount);
}

/** The same base palette is used by the main map and the minimap. */
const terrainColourCache = new WeakMap<Tile, Map<string, { signature: string; colour: string }>>();

export function getTerrainBaseColour(tile: Tile, x: number, y: number): string {
  const positionKey = `${x}:${y}`;
  const signature = `${tile.terrain}|${tile.waterKind}|${tile.moisture}|${tile.elevation}`;
  let tileCache = terrainColourCache.get(tile);
  const cached = tileCache?.get(positionKey);
  if (cached?.signature === signature) return cached.colour;

  const moisture = clamp(tile.moisture);
  const elevation = clamp(tile.elevation);
  let base: string;

  switch (tile.terrain) {
    case "water":
      base = tile.waterKind === "ocean" ? "#254a57" : "#3e7180";
      break;
    case "river":
      base = "#4a8190";
      break;
    case "beach":
      base = "#b7a078";
      break;
    case "grassland":
      if (moisture < 0.32) {
        base = mixHex("#aa9568", "#8c8b58", moisture / 0.32);
      } else if (moisture > 0.72) {
        base = mixHex("#6a865a", "#4b7951", (moisture - 0.72) / 0.28);
      } else {
        base = mixHex("#6f8b58", "#657c50", (moisture - 0.32) / 0.4);
      }
      break;
    case "forest":
      base = mixHex("#35533b", "#56794a", (moisture - 0.42) / 0.58);
      break;
    case "hill":
      base = mixHex("#7b7b56", "#9b946e", (elevation - 0.69) / 0.13);
      break;
    case "mountain":
      base = mixHex("#6b7770", "#b8beb2", (elevation - 0.82) / 0.18);
      break;
  }

  const variation = (terrainVariation(x, y, 17) - 0.5) * 0.085;
  const colour = shade(base, variation);
  if (!tileCache) {
    tileCache = new Map<string, { signature: string; colour: string }>();
    terrainColourCache.set(tile, tileCache);
  }
  tileCache.set(positionKey, { signature, colour });
  return colour;
}
