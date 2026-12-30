import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAYOUT_PREFERENCES,
  LAYOUT_PREFERENCE_KEY,
  LEGACY_LAYOUT_PREFERENCE_KEY,
  loadLayoutPreferences,
  saveLayoutPreferences
} from "../../src/ui/layout-preferences";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); }
  };
}

describe("interface layout preferences", () => {
  it("starts with core controls available while keeping the minimap and map hint out of the way", () => {
    expect(loadLayoutPreferences(null)).toEqual(DEFAULT_LAYOUT_PREFERENCES);
    expect(DEFAULT_LAYOUT_PREFERENCES).toMatchObject({
      stats: true,
      mapTools: true,
      mapLayers: true,
      activity: true,
      events: true,
      minimap: false,
      playback: true,
      mapHint: false,
      inspector: true
    });
  });

  it("loads only known boolean settings and preserves defaults for newer options", () => {
    const storage = memoryStorage();
    storage.setItem(LAYOUT_PREFERENCE_KEY, JSON.stringify({
      activity: false,
      minimap: "off",
      unknownSetting: false
    }));
    expect(loadLayoutPreferences(storage)).toEqual({
      ...DEFAULT_LAYOUT_PREFERENCES,
      activity: false
    });
  });

  it("migrates existing v1 preferences when no v2 settings exist", () => {
    const storage = memoryStorage();
    storage.setItem(LEGACY_LAYOUT_PREFERENCE_KEY, JSON.stringify({
      activity: false,
      minimap: false,
      playback: true
    }));
    expect(loadLayoutPreferences(storage)).toEqual({
      ...DEFAULT_LAYOUT_PREFERENCES,
      activity: false,
      minimap: false
    });
  });

  it("prefers v2 settings over the legacy v1 record", () => {
    const storage = memoryStorage();
    storage.setItem(LEGACY_LAYOUT_PREFERENCE_KEY, JSON.stringify({ activity: false }));
    storage.setItem(LAYOUT_PREFERENCE_KEY, JSON.stringify({ activity: true }));
    expect(loadLayoutPreferences(storage).activity).toBe(true);
  });

  it("persists independent visibility choices using the current key", () => {
    const storage = memoryStorage();
    const preferences = { ...DEFAULT_LAYOUT_PREFERENCES, activity: false, events: false, minimap: false };
    saveLayoutPreferences(storage, preferences);
    expect(JSON.parse(storage.getItem(LAYOUT_PREFERENCE_KEY) ?? "{}")).toEqual(preferences);
    expect(loadLayoutPreferences(storage)).toEqual(preferences);
  });

  it("recovers safely from malformed stored settings", () => {
    const storage = memoryStorage();
    storage.setItem(LAYOUT_PREFERENCE_KEY, "{not valid");
    expect(loadLayoutPreferences(storage)).toEqual(DEFAULT_LAYOUT_PREFERENCES);
  });
});
