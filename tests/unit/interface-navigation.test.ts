import { describe, expect, it } from "vitest";
import {
  closeDrawer,
  createInterfaceNavigationState,
  DRAWER_VIEWS,
  isDrawerView,
  openDrawerView
} from "../../src/ui/interface-navigation";

describe("map-first interface navigation", () => {
  it("opens the People view by default", () => {
    expect(createInterfaceNavigationState()).toEqual({
      drawerOpen: true,
      activeView: "people"
    });
  });

  it("recognises only the supported drawer views", () => {
    expect(DRAWER_VIEWS).toEqual(["people", "selection", "world", "layers", "settings"]);
    expect(isDrawerView("world")).toBe(true);
    expect(isDrawerView("debug")).toBe(false);
    expect(isDrawerView(null)).toBe(false);
  });

  it("opens the requested view in the shared drawer", () => {
    const state = createInterfaceNavigationState();
    expect(openDrawerView(state, "selection")).toEqual({
      drawerOpen: true,
      activeView: "selection"
    });
  });

  it("closes without forgetting the last selected view", () => {
    const state = openDrawerView(createInterfaceNavigationState(), "layers");
    expect(closeDrawer(state)).toEqual({ drawerOpen: false, activeView: "layers" });
    expect(openDrawerView(closeDrawer(state), "layers")).toEqual(state);
  });

  it("does not allocate a new state when the drawer is already closed", () => {
    const state = closeDrawer(createInterfaceNavigationState("world"));
    expect(closeDrawer(state)).toBe(state);
  });
});
