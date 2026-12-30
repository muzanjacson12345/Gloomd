# Gloomd World Art Overhaul Implementation Plan

> **Superseded art detail (2026-12-30):** The original humanoid sprite direction in this historical plan is no longer current. Follow the active world-art ecology/families spec and world-art plan: inhabitants are compact, asymmetrical rounded organism tokens with no human anatomy, clothing, heads, limbs or job accessories. Building-art and environment-art tasks remain useful where they do not conflict with the current specification.


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace prototype-looking villagers, shelters, and environment props with a cohesive, lightweight illustrated top-down world.

**Architecture:** Keep the current Canvas renderer and layer/camera contracts. Add a pure deterministic appearance palette module keyed by stable entity IDs, then improve drawing primitives in the existing renderer. Zoom levels remain the performance boundary between silhouettes and close detail.

**Tech Stack:** TypeScript, browser Canvas 2D, Vitest, Vite.

**Spec:** `docs/superpowers/specs/2026-12-30-gloomd-world-art-direction.md`

## Global Constraints
- No new dependencies or paid/remote assets.
- Visual variation is deterministic and must not touch simulation randomness.
- The world remains top-down and the current UI is not redesigned.
- Preserve existing layers, camera, selection, animation, and save/load behaviour.
- Keep detailed environmental drawing behind the existing close-zoom threshold.

## Review Focus
- Re-rendering the same villager/building ID must not change its appearance.
- Several entities with different IDs must not all receive the same palette.
- Children remain smaller visually without changing age or other simulation values.
- Under-construction shelters remain distinguishable from complete shelters.
- Rendering must not mutate the world or interfere with layers and movement.

---

### Task 1: Deterministic entity palettes

**Files:**
- Create: `src/render/appearance.ts`
- Test: `tests/unit/appearance.test.ts`

**Interfaces:**
- Produces `getAgentAppearance(id: string)` and `getBuildingAppearance(id: string)`, returning readonly colour sets.

- [x] **Step 1: Write failing palette tests** — stable IDs repeat exactly; several IDs produce varied clothing/roof colours; every colour is a valid hex string.
- [x] **Step 2: Run the focused test** — it must fail because the appearance module does not yet exist.
- [x] **Step 3: Implement deterministic hash-based palette selection** — no random calls and no world references.
- [x] **Step 4: Run focused and full tests.**

### Task 2: Villager sprites

**Files:**
- Modify: `src/render/canvas-renderer.ts`
- Modify: `tests/unit/canvas-renderer.test.ts`

**Interfaces:**
- Pass each agent's stable ID and age to the sprite renderer and read its palette from Task 1.

- [x] **Step 1: Add a renderer regression test** — ordinary villagers have no large profession ring; selected villagers retain a clear selection outline; role tools still add readable drawing detail.
- [x] **Step 2: Run the focused test and confirm RED.**
- [x] **Step 3: Draw layered clothing, body/face/hair, feet, shadow, cargo, and role gear; scale children visually only.**
- [x] **Step 4: Run focused renderer tests.**

### Task 3: Homes and environment art

**Files:**
- Modify: `src/render/canvas-renderer.ts`
- Modify: `src/render/terrain-style.ts`
- Modify: `tests/unit/canvas-renderer.test.ts`
- Modify: `tests/unit/terrain-style.test.ts`

**Interfaces:**
- Keep existing world entities and draw function inputs unchanged; only their visual representation changes.

- [x] **Step 1: Add rendering expectations for richer shelter, tree, and resource shapes.**
- [x] **Step 2: Run the focused tests and confirm RED.**
- [x] **Step 3: Draw layered home roofs/walls/scaffolds, tree canopies, crop rows, berry bushes, logs, and stone detail.**
- [x] **Step 4: Keep wide/medium zoom detail bounded and preserve the current close-zoom threshold.**
- [x] **Step 5: Run focused rendering and terrain tests.**

### Task 4: Release metadata and final verification

**Files:**
- Modify: `src/app/version.ts`
- Modify: `tests/unit/version.test.ts`
- Modify: `public/sw.js`

- [x] **Step 1: Bump app version from 0.1.29 to 0.1.30 and service-worker cache from v30 to v31.**
- [x] **Step 2: Run all tests, type-check, and production build.**
- [x] **Step 3: Review the branch diff for accidental simulation/UI changes.**
- [x] **Step 4: Merge only after GitHub CI reports success.**

**Implementation notes:**
- Stable villager clothing, skin, hair colour and four hairstyle silhouettes are derived from agent IDs.
- Three stable shelter profiles (cottage, longhouse, roundhouse) vary roof, wall and timber palettes; unfinished variants remain frame/scaffold-based.
- Forests use simplified silhouettes at medium zoom and richer canopies close up; resource piles, crop stages and stockpile goods have separate silhouettes.
- The full GitHub verification run passed: 371 tests, strict TypeScript type-check and production build. UI and simulation logic were not modified.
