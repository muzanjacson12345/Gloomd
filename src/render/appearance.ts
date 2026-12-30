export type AgentHairStyle = "short" | "long" | "tied" | "cropped";

export interface AgentAppearance {
  skin: string;
  hair: string;
  hairStyle: AgentHairStyle;
  tunic: string;
  trim: string;
  trousers: string;
  shoes: string;
  pack: string;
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

const SKIN_COLOURS = ["#d9a47e", "#b77b5d", "#e5b88f", "#875a43", "#c88d69", "#f0c9a0", "#9f694f", "#c58b72"] as const;
const HAIR_COLOURS = ["#292723", "#4b3529", "#805b36", "#d0b989", "#874b35", "#354437", "#625047"] as const;
const TUNIC_COLOURS = ["#718b62", "#7e687e", "#a36e58", "#557f91", "#b08b4c", "#8c7959", "#6b8f7b", "#9b7050"] as const;
const TRIM_COLOURS = ["#e2d1a8", "#d3b77d", "#c5d0ac", "#e0bca3", "#b6c8c0"] as const;
const TROUSER_COLOURS = ["#4d5148", "#5c5347", "#50515f", "#655b4c", "#485a5a"] as const;
const SHOE_COLOURS = ["#49372b", "#5a4433", "#3e4039", "#68503b"] as const;
const PACK_COLOURS = ["#8f6745", "#776b4a", "#9b7655", "#6d6550", "#8b5846"] as const;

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
    skin: choose(SKIN_COLOURS, id, "skin"),
    hair: choose(HAIR_COLOURS, id, "hair"),
    hairStyle: choose(["short", "long", "tied", "cropped"], id, "hair-style"),
    tunic: choose(TUNIC_COLOURS, id, "tunic"),
    trim: choose(TRIM_COLOURS, id, "trim"),
    trousers: choose(TROUSER_COLOURS, id, "trousers"),
    shoes: choose(SHOE_COLOURS, id, "shoes"),
    pack: choose(PACK_COLOURS, id, "pack")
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
