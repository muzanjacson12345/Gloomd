# GLOOMD World Art Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Replace marker-like villagers and primitive shelter drawing with a coherent modern flat illustrated style while retaining the map-first experience and low rendering cost.

**Architecture:** Extract small read-only Canvas drawing helpers for people and shelters, then route the existing renderer through them. Movement, tile ownership, collision, selection state and building footprints remain authoritative in the simulation; helpers only draw those states.

**Tech Stack:** TypeScript 7.0.2, Vite 8.4.0, Canvas 2D, Vitest, existing CSS.

**Spec:** docs/superpowers/specs/2026-12-30-gloomd-world-art-ecology-families-design.md

## Global Constraints

- Browser-based TypeScript application using Vite and native Canvas 2D.
- Static hosting on GitHub Pages; simulation runs locally in the browser.
- The current map-first layout and drawer navigation remain unchanged.
- Use no external runtime assets, UI frameworks, game engines or paid services.
- Rendering is read-only; grid pathfinding, collision and movement positions remain authoritative.
- Keep visible-region culling, terrain raster caching and the 30 FPS redraw cap.
- Do not add a circular base under every villager or portrait/avatar UI.

## Review Focus

1. Multiple villagers on one tile must remain individually visible without a permanent circular base — test overlapping sprite offsets.
2. At low zoom, minimalist people/buildings must not become visual noise — test zoom-tier draw calls.
3. Selection and moving/facing/cargo state must remain visible after removing role badges — test selected/moving/carrying variants.
4. Incomplete shelters must show construction progress without changing their one-tile blocking footprint — test build-stage rendering against unchanged geometry.
5. Large maps must not rebuild static terrain when a person or building moves — retain renderer cache regression tests.

---

### Task 1: Organic inhabitant token renderer

**Files:**
- Modify: src/render/person-sprites.ts
- Modify: src/render/appearance.ts
- Modify: src/render/canvas-renderer.ts
- Test: tests/unit/person-sprites.test.ts
- Test: tests/unit/appearance.test.ts
- Test: tests/unit/canvas-renderer.test.ts

**Interfaces:**
- Produces: drawPersonSprite(context: CanvasRenderingContext2D, position: GridPoint, state: PersonSpriteState): void.
- PersonSpriteState contains selected, moving, walkPhase, facing, cargoColour, bodyScale, bodyColour, accentColour, shape and zoom.
- OrganismShape is "round" | "oval" | "drop".
- Consumes: existing visual position, selected ID, motion animator, cargo calculation, stable agent ID and age from canvas-renderer.ts.

- [x] **Step 1: Write failing token tests** — assert one asymmetrical rounded organism path (at least four Bézier curves), no head/torso/limb/circle/backpack primitives, selected-only corner brackets, cargo-only trailing fleck, subtle movement squash and immutable input.
- [x] **Step 2: Run the full PR test job and confirm RED** — the test-only commit failed in the new sprite and organism-palette expectations while the existing suite passed (412 passed, 5 failed).
- [ ] **Step 3: Implement the organic silhouette helper** with three stable variants, muted deterministic colours, one restrained outline, age scale and subtle movement squash/stretch only.
- [ ] **Step 4: Route drawAgentSprite through organism body/accent/shape fields** while preserving existing movement, crowd offsets, culling, selection and cargo inputs.
- [ ] **Step 5: Run focused sprite, palette and renderer tests.** Expected: PASS with the old human anatomy assertions removed and no renderer regressions.
- [ ] **Step 6: Commit** — add the sprite, palette, renderer and regression test files with commit message "feat: render rounded organism inhabitants".

### Task 2: Illustrated top-down shelter sprites

**Files:**
- Create: src/render/building-sprites.ts
- Modify: src/render/canvas-renderer.ts
- Test: tests/unit/building-sprites.test.ts
- Test: tests/unit/canvas-renderer.test.ts

**Interfaces:**
- Produces: drawShelterSprite(context: CanvasRenderingContext2D, building: Building, zoom: number): void.
- Consumes: existing building state and current renderer bounds/culling.

- [ ] **Step 1: Write failing tests** for complete, zero-progress and partially constructed shelters at world, settlement and close zoom. Assert drawings change by status/progress and never mutate a Building.
- [ ] **Step 2: Run focused tests** — npm test -- tests/unit/building-sprites.test.ts. Expected: FAIL because the helper does not exist.
- [ ] **Step 3: Implement clean top-down roof/eaves, shadow, doorway, sparse window highlights and deterministic material variation.** Use construction progress to reveal foundation/frame/wall/roof stages. Keep the visual overhang small and actual collision footprint unchanged.
- [ ] **Step 4: Route drawBuildings through drawShelterSprite** and preserve bounds culling and draw order.
- [ ] **Step 5: Run tests** — npm test -- tests/unit/building-sprites.test.ts tests/unit/canvas-renderer.test.ts. Expected: PASS with original renderer cache and layer tests unchanged.
- [ ] **Step 6: Commit** — git add src/render/building-sprites.ts src/render/canvas-renderer.ts tests/unit/building-sprites.test.ts tests/unit/canvas-renderer.test.ts && git commit -m "feat: draw illustrated top-down shelters".

### Task 3: Remove avatar treatment and align world-art styles

**Files:**
- Modify: src/ui/app-shell.ts
- Modify: src/ui/agent-inspector.ts
- Modify: src/render/canvas-renderer.ts
- Modify: src/styles.css
- Test: tests/unit/agent-inspector.test.ts
- Test: tests/unit/canvas-renderer.test.ts

**Interfaces:**
- Consumes: renderAgentInspector(shell, agent, reservation) and existing inspector DOM shell.
- Produces: an identity header based on name/age/role only; no agent-avatar element.

- [ ] **Step 1: Add failing DOM test** proving selected-person view contains no portrait/avatar placeholder and still renders name, age, occupation, needs and activity.
- [ ] **Step 2: Run focused test** — npm test -- tests/unit/agent-inspector.test.ts. Expected: FAIL while agent-avatar remains.
- [ ] **Step 3: Remove avatar node and CSS**, tighten the identity header and use neutral status accents consistent with flat map palette.
- [ ] **Step 4: Align resource/person decorative details** so people, plants and resource markers use flat shapes and subdued outline/shadow rules; retain current object click targets.
- [ ] **Step 5: Run tests** — npm test -- tests/unit/agent-inspector.test.ts tests/unit/canvas-renderer.test.ts. Expected: PASS.
- [ ] **Step 6: Commit** — git add src/ui/app-shell.ts src/ui/agent-inspector.ts src/render/canvas-renderer.ts src/styles.css tests/unit/agent-inspector.test.ts tests/unit/canvas-renderer.test.ts && git commit -m "style: align people and world sprite language".

### Task 4: Release verification and art review

**Files:**
- Modify: src/app/version.ts
- Modify: public/sw.js
- Modify: tests/unit/version.test.ts
- Modify: docs/PROJECT_ROADMAP.md

- [ ] **Step 1: Run the complete suite** — npm test. Expected: PASS with all existing and new tests.
- [ ] **Step 2: Run type-check and build** — npm run typecheck && npm run build. Expected: both exit 0.
- [ ] **Step 3: Increment app version and service-worker cache once for the final integrated release**, not once per intermediate commit.
- [ ] **Step 4: Commit** — git add src/app/version.ts public/sw.js tests/unit/version.test.ts docs/PROJECT_ROADMAP.md && git commit -m "chore: release flat illustrated world art".

## Verification

- npm test -- tests/unit/person-sprites.test.ts tests/unit/building-sprites.test.ts tests/unit/agent-inspector.test.ts tests/unit/canvas-renderer.test.ts
- npm run typecheck
- npm test
- npm run build
- Manual browser review at world, settlement and close zoom; verify selection, multiple villagers on one tile, complete/incomplete shelter sprites and wide-screen layout.
