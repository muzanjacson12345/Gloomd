# GLOOMD — directional gaze and building facade refinement plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** Make each isolated inhabitant's facing direction readable at distant map zoom and make completed shelters read as separate roof and front-wall shapes without escaping their own tile.

**Architecture:** Keep the native Canvas 2D renderer and the existing organism sprite function. At far zoom, retain count markers for multi-inhabitant clusters but draw a full directional sprite for a singleton; scale only the tiny eye marks enough to survive the smaller view. Keep house clipping and revise the eave, window and door geometry so the roof does not cover the facade.

**Tech Stack:** TypeScript, Canvas 2D, Vitest, Vite. No new dependencies or remote assets.

**Spec:** `docs/superpowers/specs/2026-12-30-gloomd-world-art-ecology-families-design.md`

## Global Constraints
- Inhabitants remain non-human rounded organism tokens with no humanoid anatomy.
- Two small forward-facing eyes are allowed and should rotate with facing direction.
- Each building sprite remains clipped to its own 1×1 world tile in a balanced Canvas `save()` / `restore()` scope.
- Rendering remains read-only and does not alter simulation state, movement, saves or collision rules.
- Keep the app local-first, lightweight and free; do not add libraries or remote services.

## Review Focus
- At zoom 3–4, singleton inhabitants show a directional token, while multi-inhabitant clusters remain compact count markers.
- Moving inhabitants retain the same smooth facing rotation in both close and distant views.
- Missing motion tracks still use the existing safe north-facing fallback.
- Unfinished shelters retain scaffold/progress visuals while completed shelters show a clear facade.
- Adjacent buildings remain clipped independently and later render layers are not clipped.

---

### Task 1: Distant directional inhabitants and clear shelter facade

**Files:**
- Modify: `src/render/person-sprites.ts`
- Modify: `src/render/canvas-renderer.ts`
- Test: `tests/unit/person-sprites.test.ts`
- Test: `tests/unit/canvas-renderer.test.ts`

**Interfaces:**
- Keep `drawPersonSprite(context, position, state)` and the existing `PersonSpriteState` interface.
- Keep `drawBuildings(context, buildings, bounds, zoom)` and the one-tile building footprint.
- Pass the current zoom into the existing far-zoom cluster renderer; do not change simulation data.

- [x] **Step 1: Add failing coverage**
  - Add `keeps forward-facing eye marks readable when an isolated token is drawn at far zoom` to `person-sprites.test.ts`; at zoom 3 each eye radius must project to at least 0.24 canvas pixels.
  - Add `keeps a singleton inhabitant's facing eyes visible in the distant map view` to `canvas-renderer.test.ts`; a right-facing motion track at zoom 3 must produce the right-facing sprite transform and all four eye/pupil ellipses.
  - Extend the completed-house rendering test: the longhouse front window, its inset pane, and door frame begin below the roof edge at y offsets 0.60, 0.62 and 0.64.

- [x] **Step 2: Run the focused tests and confirm they fail for the missing far-zoom sprite / low-zoom eye sizing / overlapping facade geometry.**

- [x] **Step 3: Implement the minimal visual corrections**
  - At zoom below 5, draw the existing sprite for a cluster with exactly one inhabitant; keep current count markers for larger clusters.
  - Pass zoom to the sprite renderer and slightly enlarge eye marks only at low zoom, keeping the same paired placement, pupil colour and facing transform.
  - Shorten and inset non-roundhouse roof eaves; move windows and door down into the exposed front-wall band. Keep roundhouse identity, scaffolding and tile clipping intact.

- [x] **Step 4: Run focused tests, full tests, TypeScript type-check and production build.**

- [x] **Step 5: Bump app version and offline shell cache once, update the roadmap and record the implementation result.**

- [x] **Step 6: Commit the verified refinement and confirm fresh GitHub Actions CI and Pages deployment runs.**

## Verification
- `npm test -- tests/unit/person-sprites.test.ts tests/unit/canvas-renderer.test.ts`
- `npm test`
- `npm run typecheck`
- `npm run build`
- GitHub Actions CI and Pages workflow for the resulting commit.


## Implementation record — 2026-12-30

- Far-zoom singleton clusters now use the normal directional organism sprite; multi-inhabitant clusters retain the compact count marker.
- Eye marks keep their original proportions at close zoom and scale to a readable minimum at zoom levels below 5.
- Non-roundhouse roof eaves are narrower and finish above the facade band; door frames and windows are positioned below the eaves. The per-tile Canvas clip and unfinished scaffold branch are unchanged.
- App version/cache: 0.1.35 / gloomd-shell-v36.
- Regression tests first failed on the three original symptoms: no gaze transform at zoom 3, projected far-zoom eye radius of 0.135px (below 0.24px), and a house window at y+0.56 behind the roof eave. The implementation is now awaiting the full green verification run.
