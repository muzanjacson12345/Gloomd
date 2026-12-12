import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT_PREFERENCES, LAYOUT_PREFERENCE_KEY, loadLayoutPreferences, saveLayoutPreferences } from "../../src/ui/layout-preferences";
function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); }
  };
}
describe("interface layout preferences", () => {
  it("starts with every display section available", () => {
    expect(loadLayoutPreferences(null)).toEqual(DEFAULT_LAYOUT_PREFERENCES);
  });
  it("loads only known boolean settings and preserves defaults for newer options", () => {
    const storage = memoryStorage();
    storage.setItem(LAYOUT_PREFERENCE_KEY, JSON.stringify({ activity: false, minimap: "off", unknownSetting: false }));
    expect(loadLayoutPreferences(storage)).toEqual({ ...DEFAULT_LAYOUT_PREFERENCES, activity: false });
  });
  it("persists independent visibility choices", () => {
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
