# Gloomd Map-First Interface Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Gloomd's scattered floating panels with a clear, responsive map-first interface that makes villagers, world state and controls easy to understand.

**Architecture:** Keep the existing full-window Canvas 2D renderer. Rebuild the DOM shell around a slim status strip, compact navigation rail, one contextual drawer, a small event ticker and bottom playback controls. Keep UI state in the existing app controller and preference persistence module; keep presentation in focused UI renderers and CSS.

**Tech Stack:** TypeScript 7.0.2, Vite 8.4.0, Vitest 5.1.2, native DOM and CSS, Canvas 2D. Context7 checked the current Vite 8.4 and Vitest 5.1 documentation; no new framework or runtime dependency is required.

**Spec:** `docs/superpowers/specs/2026-12-30-gloomd-rebuild-design.md`

## Global Constraints

- The map remains full-window and dominant.
- No React, Vue, Svelte, UI component framework, heavy animation package or paid service.
- Keep simulation state and Canvas rendering independent from UI panel state.
- Preserve local save/load/export/import and existing saved worlds.
- Keep persisted preferences compatible with existing users.
- Support wide desktop, standard laptop, tablet and narrow mobile widths.
- Respect keyboard focus, reduced-motion settings and accessible labels.
- Keep UI effects lightweight; avoid expensive blur and large continuously animated surfaces.

## Review Focus

- **Old saved preferences:** existing `gloomd-interface-layout-v1` values must migrate safely into the new navigation defaults.
- **Selected villager or object:** switching drawer tabs must not clear the current map selection or lose the inspector's context.
- **Hidden interface:** cinematic mode must hide all drawer/rail/panel surfaces and retain a reachable restore control.
- **Narrow viewport:** drawer and controls must not cover the entire map without a close affordance or overflow off-screen.
- **Large population:** people list rendering must remain bounded/virtualised or capped with explicit filtering; do not rebuild hundreds of DOM rows every simulation tick.

---

### Task 1: Introduce explicit interface navigation state

**Files:**
- Create: `src/ui/interface-navigation.ts`
- Create: `tests/unit/interface-navigation.test.ts`
- Modify: `src/ui/layout-preferences.ts`

**Interfaces:**
- `DrawerView = "people" | "selection" | "world" | "layers" | "settings"`
- `InterfaceNavigationState = { drawerOpen: boolean; activeView: DrawerView }`
- `createInterfaceNavigationState(initialView?: DrawerView): InterfaceNavigationState`
- `openDrawerView(state, view): InterfaceNavigationState`
- `closeDrawer(state): InterfaceNavigationState`

- [x] **Step 1: Write failing tests** for initial state, opening each view, closing the drawer without losing the active view, and invalid persisted preference fallback.
- [x] **Step 2: Run** `npm test -- tests/unit/interface-navigation.test.ts` (5 tests pass).
- [x] **Step 3: Implement** the pure navigation-state helpers in `src/ui/interface-navigation.ts`; do not access DOM or storage in this module.
- [x] **Step 4: Extend layout preference migration** to read v1 booleans and map them to sensible defaults for the new drawer-based interface. Save only the new preference version after successful parse.
- [x] **Step 5: Run** `npm test -- tests/unit/interface-navigation.test.ts tests/unit/layout-preferences.test.ts`.
- [x] **Step 6: Commit** `feat: model map-first interface navigation`.

### Task 2: Rebuild the shell around one contextual drawer

**Files:**
- Modify: `src/ui/app-shell.ts`
- Modify: `src/app/app.ts`
- Modify: `src/ui/agent-activity.ts`
- Modify: `src/ui/agent-inspector.ts`
- Modify: `src/ui/world-inspector.ts`

**Interfaces:**
- `AppShell` exposes the drawer, drawer tabs, people view, selection view, world view, layers view and settings view.
- `app.ts` owns navigation and selection state.
- Existing `renderAgentActivity`, `renderAgentInspector` and `renderWorldObjectInspector` remain presentation functions and render into the matching drawer view.

- [ ] **Step 1: Add shell structure tests** for one drawer, five navigation views, a map canvas, playback controls and restore-UI control. Use the project's existing test environment; if DOM emulation is unavailable, extract and test pure shell configuration instead of adding a dependency.
- [ ] **Step 2: Run targeted shell tests and confirm they fail** against the current scattered-panel shell.
- [x] **Step 3: Update `createAppShell`** to create a compact top status strip, icon rail, single drawer, event ticker and bottom playback controls. Keep all current action IDs represented by typed `AppShell` references.
- [x] **Step 4: Update `app.ts`** so navigation opens one drawer view at a time; selecting a villager/object opens Selection; people-list selection keeps camera focus and switches to Selection; closing the drawer does not clear selection.
- [x] **Step 5: Route existing renderers** into the new view containers and ensure they never change simulation state.
- [ ] **Step 6: Run** `npm test -- tests/unit/interface-navigation.test.ts tests/unit/layout-preferences.test.ts` and `npm run typecheck`.
- [ ] **Step 7: Commit** `refactor: unify Gloomd interface panels`.


**Progress update (2026-12-30):** The navigation state and v1 preference migration are implemented. The shell now has one contextual drawer with People, Selection, World, Layers and Settings views; existing activity, inspector, world readouts, layer controls and save/display controls have been moved into those views. The new responsive CSS is in place and CI build/typecheck pass. A manual visual pass at the plan's viewport sizes remains before marking responsive verification complete.

### Task 3: Reorganise layers, world information and save settings

**Files:**
- Modify: `src/ui/app-shell.ts`
- Modify: `src/app/app.ts`
- Modify: `src/ui/hud.ts`
- Modify: `src/ui/agent-activity.ts`
- Modify: `src/ui/world-inspector.ts`

- [ ] **Step 1: Add tests** for drawer navigation preserving map-layer, overlay and save preferences.
- [ ] **Step 2: Move map layer and observation toggles** into the Layers view while preserving their existing data attributes and render-layer semantics.
- [ ] **Step 3: Move save/load/export/import and display controls** into Settings; preserve all existing actions and status feedback.
- [ ] **Step 4: Keep the top status strip limited** to world time/season, living population, completed homes and compact stockpile summary. Put detailed natural resource totals and settlement statistics in World.
- [ ] **Step 5: Improve People view hierarchy** so current action is primary, role is secondary, and carrying/destination/needs are visible without opening each profile. Keep row rendering bounded.
- [ ] **Step 6: Run** `npm test` and `npm run typecheck`.
- [ ] **Step 7: Commit** `feat: organise world and people information`.


**Progress update (2026-12-30):** The single-drawer shell, five navigation views, old preference migration, people list, world overview, layer controls, settings/save entry points and responsive CSS are implemented. People rows now show destination and carried goods separately, so carrying no longer hides where a villager is going. Automated tests, type-check and build have passed on the prior UI commit. A manual visual pass at the listed viewport sizes is still outstanding.

### Task 4: Implement responsive visual system

**Files:**
- Modify: `src/styles.css`
- Modify: `src/ui/app-shell.ts`

- [ ] **Step 1: Add responsive layout tests** for drawer width and visibility class rules at wide desktop, laptop, tablet and narrow viewport breakpoints.
- [ ] **Step 2: Replace conflicting absolute panel rules** with a consistent layer/z-index system and CSS variables for spacing, surfaces, typography and control sizes.
- [ ] **Step 3: Style the wide desktop layout** with a slim top strip, compact left rail, right drawer and bottom playback; keep the map unobstructed outside those compact regions.
- [ ] **Step 4: Style laptop/tablet layouts** so the drawer overlays the map and can be dismissed; avoid competing side panels.
- [ ] **Step 5: Style narrow layouts** with touch-sized controls and a drawer that has an obvious close/restore affordance.
- [ ] **Step 6: Verify keyboard focus, reduced motion, contrast and overflow** with a browser pass at 1920×1080, 1366×768, 1024×768 and 390×844.
- [ ] **Step 7: Commit** `feat: redesign responsive map-first interface`.

### Task 5: Release and regression verification

**Files:**
- Modify: `src/app/version.ts`
- Modify: `public/sw.js`
- Modify: relevant UI tests

- [ ] **Step 1: Bump app version and service-worker cache** only after the UI code is ready.
- [ ] **Step 2: Run** `npm test`, `npm run typecheck` and `npm run build`.
- [ ] **Step 3: Review** the complete diff for lost actions, inaccessible controls, duplicate panels and unnecessary dependencies.
- [ ] **Step 4: Commit** `chore: release map-first interface redesign`.
- [ ] **Step 5: Verify** GitHub Actions CI and Pages deployment both succeed.
