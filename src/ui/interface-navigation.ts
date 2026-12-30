export const DRAWER_VIEWS = ["people", "selection", "world", "layers", "settings"] as const;

export type DrawerView = typeof DRAWER_VIEWS[number];

export interface InterfaceNavigationState {
  drawerOpen: boolean;
  activeView: DrawerView;
}

export function isDrawerView(value: unknown): value is DrawerView {
  return typeof value === "string" && (DRAWER_VIEWS as readonly string[]).includes(value);
}

/** The people view is the default open panel, matching the existing live activity panel. */
export function createInterfaceNavigationState(
  initialView: DrawerView = "people"
): InterfaceNavigationState {
  return { drawerOpen: true, activeView: isDrawerView(initialView) ? initialView : "people" };
}

/** Opening a view always brings the shared drawer forward. */
export function openDrawerView(
  state: InterfaceNavigationState,
  view: DrawerView
): InterfaceNavigationState {
  return { drawerOpen: true, activeView: isDrawerView(view) ? view : state.activeView };
}

/** Closing the drawer preserves its last view for a quick reopen. */
export function closeDrawer(
  state: InterfaceNavigationState
): InterfaceNavigationState {
  return state.drawerOpen ? { ...state, drawerOpen: false } : state;
}
