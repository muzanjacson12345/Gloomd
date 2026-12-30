# Gloomd Building Facade and Zoom-Tier Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make shelters read as complete buildings with a clearly separated roof and front facade at settlement zoom, without painting outside their one-tile footprints.

**Architecture:** Keep the deterministic Canvas 2D sprite renderer and current house variants. Recompose roof planes, eaves, wall band, windows and doors into non-overlapping vertical zones; simplify the same silhouette at far zoom and preserve unfinished construction progress.

**Tech Stack:** TypeScript 7, Canvas 2D, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-12-30-gloomd-balanced-settlement-homes-map-first-design.md`

## Global Constraints
- Each building remains clipped to its own 1×1 tile inside balanced Canvas save/restore scopes.
- Building art does not change pathfinding or the blocking tile.
- House variants remain deterministic from stable building identity.
- Construction-stage art remains recognisable and progressive.
- No new sprite library, downloaded art or rendering dependency.

## Review Focus
- Roundhouse and longhouse variants must both retain a visible door and front wall; tests cover both styles.
- Neighbouring buildings must not bleed into each other; existing clip-balance tests remain green and geometry tests verify each tile clip.
- Partial construction must not look completed or lose its progress cue; add coverage at early/mid/late progress.
- Far zoom must keep a coherent house symbol without tiny noisy facade details; tests cover low/medium/close zoom tiers.
- Repeated renders must not change building appearance; existing deterministic appearance tests remain green.

---

### Task 1: Geometry regression coverage and facade composition

**Files:**
- Modify: `src/render/canvas-renderer.ts`
- Modify: `src/render/building-appearance.ts` only if current appearance metadata needs a stable facade variant
- Test: `tests/unit/canvas-renderer.test.ts`
- Test: `tests/unit/appearance.test.ts`

**Interfaces:**
- Keep `CanvasWorldRenderer.render(...)` and the building renderer internal.
- Preserve the current building one-tile footprint and appearance selection.
- Keep zoom tiers: below 4 (far), 4–12 (settlement), and above 12 (close) unless tests expose an existing renderer boundary that must remain exactly unchanged.

- [ ] **Step 1: Write failing tests**
  - `draws the completed longhouse roof entirely above its front window and doorway`.
  - `draws the roundhouse entrance on the visible front wall below its roof edge`.
  - `keeps unfinished shelter frame and wall progress visible without drawing a completed facade`.
  - `balances canvas save and restore for adjacent complete and unfinished shelters at every zoom tier`.

- [ ] **Step 2: Run focused RED**
  - Run: `npm test -- tests/unit/canvas-renderer.test.ts tests/unit/appearance.test.ts`
  - Expected: facade geometry assertions fail because the current roof/eaves overlap the front-wall band.

- [ ] **Step 3: Recompose the close-zoom sprite**
  - Reserve the lower facade band for wall, door and window. Move the eave and lower roof edge above that band.
  - Keep a distinct side plane and foundation shadow.
  - Place longhouse windows away from the door; keep roundhouse entrance readable and centered.
  - Use fewer roof texture strokes in the facade band; do not add another outline where it obscures the wall.

- [ ] **Step 4: Align construction and zoom tiers**
  - Preserve the existing frame/progress branch for incomplete buildings.
  - At far zoom, draw a compact silhouette that still distinguishes roof from wall.
  - Keep all paths inside the existing one-tile clip.

- [ ] **Step 5: Run focused GREEN**
  - Run: `npm test -- tests/unit/canvas-renderer.test.ts tests/unit/appearance.test.ts`
  - Expected: all building renderer tests pass.

- [ ] **Step 6: Commit**
  - `fix: separate shelter roof and front facade`

## Verification
- `npm test -- tests/unit/canvas-renderer.test.ts tests/unit/appearance.test.ts`
- `npm run typecheck`
- `npm run build`
- Full `npm test` before release.
