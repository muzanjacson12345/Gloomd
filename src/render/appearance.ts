export type AgentOrganismShape = "round" | "oval" | "drop";

export interface AgentAppearance {
  bodyColour: string;
  accentColour: string;
  shape: AgentOrganismShape;
}

export type BuildingStyle = "cottage" | "longhouse" | "roundhouse";

export interface BuildingAppearance {
  style: BuildingStyle;
  roof: string;
  roofLight: string;
  roofShadow: string;
  wall: string;
  wallShadow: string;
  timber: string;
  timberLight: string;
  door: string;
  chimney: string;
}

const ORGANISM_BODY_COLOURS = [
  "#789477", "#87966f", "#718d91", "#a08770",
  "#8d8298", "#9b786f", "#80929b", "#929a7b",
  "#6f8b79", "#a09279"
] as const;
const ORGANISM_ACCENT_COLOURS = [
  "#405b47", "#4b5b5d", "#665442", "#5a4d67",
  "#684b47", "#435964", "#596247", "#5c5149"
] as const;
const ORGANISM_SHAPES = ["round", "oval", "drop"] as const;

const ROOF_COLOURS = ["#856348", "#9a744e", "#75604a", "#9b7658", "#806249", "#a17b54"] as const;
const WALL_COLOURS = ["#c9b38a", "#d2bd94", "#bba984", "#d4c19d", "#c2ad88"] as const;
const TIMBER_COLOURS = ["#745237", "#805b3b", "#69513a", "#8b6542", "#775a40"] as const;

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

function choose<T extends string>(palette: readonly T[], seed: string, feature: string): T {
  const index = stableHash(seed + ":" + feature) % palette.length;
  return palette[index] ?? palette[0]!;
}

/** Stable visual identity only; this never reads or changes simulation randomness. */
export function getAgentAppearance(id: string): AgentAppearance {
  return {
    bodyColour: choose(ORGANISM_BODY_COLOURS, id, "organism-body"),
    accentColour: choose(ORGANISM_ACCENT_COLOURS, id, "organism-accent"),
    shape: choose(ORGANISM_SHAPES, id, "organism-shape")
  };
}

/** Homes retain their material palette across redraws and save/load cycles. */
export function getBuildingAppearance(id: string): BuildingAppearance {
  const roof = choose(ROOF_COLOURS, id, "roof");
  const wall = choose(WALL_COLOURS, id, "wall");
  const timber = choose(TIMBER_COLOURS, id, "timber");
  return {
    style: choose(["cottage", "longhouse", "roundhouse"], id, "style"),
    roof,
    roofLight: choose(["#b28a60", "#c09a69", "#a9855e", "#c5a071"], id, "roof-light"),
    roofShadow: choose(["#493b2d", "#51402e", "#47382a"], id, "roof-shadow"),
    wall,
    wallShadow: choose(["#88775d", "#958365", "#7f735c"], id, "wall-shadow"),
    timber,
    timberLight: choose(["#b18a5a", "#c09b68", "#a98455"], id, "timber-light"),
    door: choose(["#5a3d2d", "#694832", "#4c392d"], id, "door"),
    chimney: choose(["#8d8575", "#a29883", "#77796d"], id, "chimney")
  };
}
