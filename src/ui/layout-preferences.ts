export type LayoutPreferenceKey = "stats" | "mapTools" | "mapLayers" | "activity" | "events" | "minimap" | "playback" | "mapHint" | "inspector";
export type LayoutPreferences = Record<LayoutPreferenceKey, boolean>;
export interface PreferenceStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; }
export const LAYOUT_PREFERENCE_KEY = "gloomd-interface-layout-v1";
export const DEFAULT_LAYOUT_PREFERENCES: Readonly<LayoutPreferences> = {
  stats: true, mapTools: true, mapLayers: true, activity: true, events: true,
  minimap: true, playback: true, mapHint: true, inspector: true
};
export function loadLayoutPreferences(storage: PreferenceStorage | null): LayoutPreferences {
  const defaults: LayoutPreferences = { ...DEFAULT_LAYOUT_PREFERENCES };
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(LAYOUT_PREFERENCE_KEY);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaults;
    const saved = parsed as Record<string, unknown>;
    for (const key of Object.keys(defaults) as LayoutPreferenceKey[]) {
      if (typeof saved[key] === "boolean") defaults[key] = saved[key];
    }
    return defaults;
  } catch { return defaults; }
}
export function saveLayoutPreferences(storage: PreferenceStorage | null, preferences: LayoutPreferences): void {
  if (!storage) return;
  try { storage.setItem(LAYOUT_PREFERENCE_KEY, JSON.stringify(preferences)); }
  catch { /* Preferences must never block the simulation. */ }
}
