export type LayoutPreferenceKey = "stats" | "mapTools" | "mapLayers" | "activity" | "events" | "minimap" | "playback" | "mapHint" | "inspector";
export type LayoutPreferences = Record<LayoutPreferenceKey, boolean>;
export interface PreferenceStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; }

export const LAYOUT_PREFERENCE_KEY = "gloomd-interface-layout-v2";
export const LEGACY_LAYOUT_PREFERENCE_KEY = "gloomd-interface-layout-v1";

export const DEFAULT_LAYOUT_PREFERENCES: Readonly<LayoutPreferences> = {
  stats: true,
  mapTools: true,
  mapLayers: true,
  activity: true,
  events: true,
  minimap: false,
  playback: true,
  mapHint: false,
  inspector: true
};

function readPreferences(raw: string | null): LayoutPreferences | null {
  if (!raw) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const saved = parsed as Record<string, unknown>;
  const result: LayoutPreferences = { ...DEFAULT_LAYOUT_PREFERENCES };
  for (const key of Object.keys(result) as LayoutPreferenceKey[]) {
    if (typeof saved[key] === "boolean") result[key] = saved[key];
  }
  return result;
}

export function loadLayoutPreferences(storage: PreferenceStorage | null): LayoutPreferences {
  const defaults: LayoutPreferences = { ...DEFAULT_LAYOUT_PREFERENCES };
  if (!storage) return defaults;
  try {
    const current = readPreferences(storage.getItem(LAYOUT_PREFERENCE_KEY));
    if (current) return current;
    return readPreferences(storage.getItem(LEGACY_LAYOUT_PREFERENCE_KEY)) ?? defaults;
  } catch {
    return defaults;
  }
}

export function saveLayoutPreferences(storage: PreferenceStorage | null, preferences: LayoutPreferences): void {
  if (!storage) return;
  try {
    storage.setItem(LAYOUT_PREFERENCE_KEY, JSON.stringify(preferences));
  } catch {
    // Preferences must never block the simulation.
  }
}
