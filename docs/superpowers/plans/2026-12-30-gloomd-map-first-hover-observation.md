# Gloomd Map-First Hover Observation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Keep the map clear while showing a concise, accurate tooltip when the pointer deliberately hovers over a farm, shelter, resource or stockpile.

**Architecture:** Extend the existing map-input event boundary with a non-drag hover callback. Use a cancellable 550 ms controller and a lightweight DOM overlay with pointer-events disabled. Extract shared object-summary data so hover and click inspection cannot diverge.

**Tech Stack:** TypeScript 7, DOM Pointer Events, Canvas 2D camera transforms, Vitest 5 fake timers.

**Spec:** `docs/superpowers/specs/2026-12-30-gloomd-balanced-settlement-homes-map-first-design.md`

## Global Constraints
- The map remains the primary full-window surface; no permanent activity-label wall.
- Hover delay is 550 ms and no new preference is added.
- Tooltip is DOM-based, pointer-events none, viewport-clamped and read-only.
- Hover must not interfere with pan, zoom, pointer capture, selection rectangle, click inspection or touch.
- Only supported world objects show a tooltip; empty terrain does not.
- Tooltip values come from the same authoritative summary model as the click inspector.
- Use current UI refresh cadence while open; do not redraw the world or rescan every object each frame.

## Review Focus
- Pointer coordinates must remain correct when CSS size and canvas backing-store size differ; test local coordinate mapping.
- Beginning a pan/selection or entering pointer capture cancels hover; test pointerdown and pointercancel paths.
- Leaving the canvas or moving to a different tile cancels the previous timer; use fake timers and assert no stale tooltip appears.
- A tooltip must not intercept clicks/wheel events; verify DOM overlay pointer-events and click selection still works.
- A world object that disappears or changes kind before the timer fires must not display stale content; test re-resolution against current world state.

---

### Task 1: Shared world-object summary model

**Files:**
- Modify: `src/ui/world-inspector.ts`
- Create: `src/ui/world-hover.ts`
- Test: `tests/unit/world-hover.test.ts` (new)
- Add all pure summary-model cases to `tests/unit/world-hover.test.ts`; the repository currently has no separate world-inspector test file.

**Interfaces:**
- Produce `buildWorldObjectSummary(world: WorldState, selection: WorldObjectSelection): WorldObjectSummary | null`.
- `WorldObjectSummary` contains a title, concise meta label, status label and typed rows with label/value strings.
- Use the same summary calculations from both `renderWorldObjectInspector` and the hover tooltip; avoid maintaining separate growth, occupancy, recovery or reservation formulas.
- Tooltip supports farm_plot, building, resource and stockpile only. It returns null for tile.

- [x] **Step 1: Write failing tests**
  - `builds farm progress, soil, expected harvest and reservation from authoritative farm data`.
  - `builds building progress, occupancy and sleeping count from the current world`.
  - `builds resource remaining, recovery state and worksite reservation`.
  - `builds stockpile inventory against capacity without inventing values`.
  - `does not create a tooltip summary for ordinary terrain tiles`.

- [x] **Step 2: Run focused RED**
  - Run: `npm test -- tests/unit/world-hover.test.ts`
  - Expected: the new summary module/function is not present and the tests fail to compile.

- [x] **Step 3: Extract the shared summary model**
  - Move the existing inspector's real values into a pure summary builder.
  - Keep DOM creation separate; the click inspector renders all rows and the hover view renders only its compact subset.
  - Derive building occupancy/sleeping from living Agent.homeId/currentGoal and household data.

- [x] **Step 4: Run focused GREEN**
  - Run: `npm test -- tests/unit/world-hover.test.ts`
  - Expected: all summary tests pass.

- [x] **Step 5: Commit**
  - `refactor: share world object summary data between inspector and hover`

### Task 2: Delayed hover state and map input cancellation

**Files:**
- Modify: `src/ui/map-input.ts`
- Modify: `src/ui/world-hover.ts`
- Modify: `src/app/app.ts`
- Test: `tests/unit/map-input.test.ts`
- Test: `tests/unit/world-hover.test.ts`

**Interfaces:**
- Add optional `onHover(point: ScreenPoint | null): void` to `MapInputHandlers`.
- Emit hover only for non-drag pointer movement when no pointer is captured; emit null on pointerdown, pointercancel, pointerleave and detach.
- Produce a small `DelayedWorldHover<T>` controller with schedule/cancel semantics and a 550 ms delay, tested with Vitest fake timers.
- On timer expiry, convert canvas-local screen point with `screenToWorld`, call `findWorldObjectAtPoint`, and re-resolve the selected object against current world state.

- [x] **Step 1: Write failing tests**
  - `emits a canvas-local hover point while the pointer is not captured`.
  - `clears hover immediately when pan or rectangle selection begins`.
  - `clears hover on pointerleave, pointercancel and detach`.
  - `does not emit hover moves during an active drag`.
  - `shows a tooltip only after 550 ms over the same object`.
  - `cancels the pending tooltip when pointer moves to another object or leaves`.
  - `does not show stale tooltip data if the object is removed before the timer fires`.

- [x] **Step 2: Run focused RED**
  - Run: `npm test -- tests/unit/map-input.test.ts tests/unit/world-hover.test.ts`
  - Expected: hover events/controller are absent and the new tests fail.

- [x] **Step 3: Implement cancellable hover**
  - Use canvas-local CSS-pixel coordinates based on getBoundingClientRect; do not scale by backing store unless a drawing-pixel API is used.
  - Keep the same object identity under the pointer for the entire delay; moving to a different identity resets the timer.
  - Cancel on pointerdown/capture, selection mode, hide UI, pointerleave, pointercancel and detach.

- [x] **Step 4: Run focused GREEN**
  - Run: `npm test -- tests/unit/map-input.test.ts tests/unit/world-hover.test.ts`
  - Expected: all event and timing tests pass.

- [x] **Step 5: Commit**
  - `feat: add delayed non-interactive map object hover`

### Task 3: Map-first presentation and clutter reduction

**Files:**
- Modify: `src/ui/app-shell.ts`
- Modify: `src/ui/app.ts`
- Modify: `src/render/canvas-renderer.ts`
- Modify: `src/styles.css`
- Test: `tests/unit/canvas-renderer.test.ts`
- Test: `tests/unit/interface-navigation.test.ts`
- Test: `tests/unit/map-input.test.ts`

**Interfaces:**
- Keep the current map-first navigation rail and drawer.
- Add one tooltip element to AppShell; it must be aria-live polite only if content changes and pointer-events none.
- Remove automatic labels for unselected inhabitants while retaining activity rings/colour overlays and selected-agent labels.

- [x] **Step 1: Write failing tests**
  - `does not draw automatic activity text over every unselected inhabitant at close zoom`.
  - `continues to label an explicitly selected inhabitant in a crowd`.
  - `keeps click-to-inspect and map navigation available with tooltip visible`.
  - `clamps the tooltip within each viewport edge`.
  - `hides empty Selected Details until a selection or explicit view is opened`.

- [x] **Step 2: Run focused RED**
  - Run: `npm test -- tests/unit/canvas-renderer.test.ts tests/unit/interface-navigation.test.ts tests/unit/map-input.test.ts`
  - Expected: automatic labels are still drawn and tooltip shell/presentation assertions fail.

- [x] **Step 3: Implement map-first hover surface**
  - Add the small DOM tooltip and style it consistently with the existing dark/earthy interface.
  - Position near pointer, flip sides at edges and clamp to viewport.
  - Render concise status/progress rows only; keep the full inspector on click.
  - Cancel and hide on UI hide, view change, selection mode and teardown.

- [x] **Step 4: Remove map clutter**
  - Draw labels only for selected/focused inhabitants; leave activity colour rings and optional route overlays intact.
  - Keep normal selection, click and dragging paths unchanged.

- [x] **Step 5: Run focused GREEN**
  - Run the focused command from Step 2 plus `npm test -- tests/unit/world-hover.test.ts`.
  - Expected: selected labels, navigation and hover all pass.

- [x] **Step 6: Commit**
  - `feat: make map object inspection hover-first and uncluttered`

## Verification
- `npm test -- tests/unit/world-hover.test.ts tests/unit/map-input.test.ts tests/unit/interface-navigation.test.ts tests/unit/canvas-renderer.test.ts`
- `npm run typecheck`
- `npm run build`
- Full `npm test` before release.
