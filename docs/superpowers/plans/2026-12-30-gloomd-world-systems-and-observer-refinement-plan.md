# Gloomd World Systems and Observer Refinement Implementation Plan

> **For agentic workers:** Use Superpowers test-driven development and verification-before-completion. Run focused regressions first, then full tests, type-check and production build. The user's explicit preference is direct work on `main`.

**Goal:** Fix the interconnected simulation and UI problems reported on 2026-12-30, using the design in `docs/superpowers/specs/2026-12-30-gloomd-world-systems-and-observer-refinement-design.md`.

**Architecture:** Keep the current TypeScript/Vite/Canvas2D architecture. Put household slot calculations in the shared household domain module; put multi-tick work state in transient work reservations; use deterministic coordinate-based vegetation and existing cached detail chunks; keep the map shell as one drawer/rail rather than stacking floating panels.

## Task 1 — Shelter slots, legacy migration and names

Files: `src/core/types.ts`, `src/core/lifecycle.ts`, `src/core/households.ts`, `src/core/work-planning.ts`, `src/core/simulation.ts`, `src/persistence/world-save.ts`, `src/ui/world-inspector.ts`, `src/ui/family-inspector.ts`, relevant household/lifecycle/save/work-planning tests.

- [ ] Add explicit `adultCapacity` and `dependentCapacity` to buildings; defaults are 2 and 1. Replace raw occupancy with shared slot counts by life stage.
- [ ] Make housing groups report adult and dependent requirements. Existing completed homes and active/planned projects pack whole groups using both slot types.
- [ ] Move age-18 children out of parental household/home and into a stable one-person household while preserving parent/child links. Call the transition after age advancement and during migration of old saves.
- [ ] Update conception readiness to require an available dependent slot after counting dependent occupants, not a fifth generic head-count slot.
- [ ] Add names of living resident occupants to building hover and click inspector and separate adult/dependent counts in both inspectors.
- [ ] Migrate schema v11 and earlier to v12 with new shelter capacities and safe reallocation; add tests for v11 five-person shelter and oversized legacy households.

RED command: `npm test -- tests/unit/households.test.ts tests/unit/lifecycle.test.ts tests/unit/world-save.test.ts tests/unit/work-planning.test.ts tests/unit/world-hover.test.ts`  
GREEN: same focused command.

## Task 2 — Compatible partnerships and visible family growth

Files: `src/core/relationships.ts`, `src/core/lifecycle.ts`, relationship/lifecycle/family-inspector tests.

- [ ] Add one compatibility predicate for gestational + fertilising profiles. Non-compatible pairs accumulate ordinary bonds but do not become reproductive partners.
- [ ] Demote legacy incompatible partner links to bonds without deleting relationship history or parent links.
- [ ] Increase deterministic daily conception probability from 5% to 8%, after all eligibility rules; retain food, health, cooldown, population and dependent-slot safeguards.
- [ ] Test that compatible adults can become partners, incompatible pairs cannot falsely become partners, and the same readiness blocker is visible in the inspector.
- [ ] Test that pregnancy and birth occur and that one dependent child joins the couple household.

RED command: `npm test -- tests/unit/relationships.test.ts tests/unit/lifecycle.test.ts tests/unit/family-inspector.test.ts`  
GREEN: same focused command.

## Task 3 — Multi-tick work and stamina

Files: `src/core/types.ts`, `src/core/reservations.ts`, `src/core/simulation.ts`, `src/ui/agent-activity.ts`, `src/ui/world-inspector.ts`, relevant simulation/reservation/dashboard tests.

- [ ] Add transient work progress/required ticks to exclusive work reservations.
- [ ] Make food, fish, wood, stone, roots, and farm preparation/plant/tend/harvest work progress over several ticks at the target. Skills reduce duration slightly but never below 3 ticks.
- [ ] Apply modest energy costs on work ticks. Survival interrupts work and preserves a valid reservation/progress; a stale/removed target releases it.
- [ ] Resource and crop quantity changes occur only at completion, never on arrival.
- [ ] Display action progress on the selected inhabitant and in object inspection.
- [ ] Increase construction duration and builder stamina cost, retaining resume-after-survival logic.
- [ ] Test exact progress timing, resource quantities, energy, interruption, stale reservations and two workers not duplicating one resource.

RED command: `npm test -- tests/unit/simulation.test.ts tests/unit/work-order-simulation.test.ts tests/unit/adaptive-jobs.test.ts tests/unit/world-hover.test.ts`  
GREEN: same focused command.

## Task 4 — Scarcer resources and more capable world creation

Files: `src/core/types.ts`, `src/core/world-generation.ts`, `src/ui/world-setup.ts`, `src/styles.css`, world generation/setup/ecology tests and roadmap.

- [ ] Add validated `resourceAbundance` to `WorldOptions`, default 0.55, and scale both spawn probability and initial patch quantity deterministically.
- [ ] Add abundance slider and custom width/height controls to world creation. Retain the 65,536-tile hard budget and deterministic preview.
- [ ] Allow a wider safe water-coverage range and show terrain/resource summary at selected starting area.
- [ ] Ensure low-abundance worlds remain viable: each required resource kind has at least one valid source, but no large fallback deposits are injected.
- [ ] Test same-seed determinism, sparse vs abundant ordering, dimension bounds, water bounds and resource viability.

RED command: `npm test -- tests/unit/world-generation.test.ts tests/unit/world-setup.test.ts tests/unit/ecology.test.ts`  
GREEN: same focused command.

## Task 5 — Biome vegetation and rebuilt house sprites

Files: `src/render/canvas-renderer.ts`, `src/render/terrain-style.ts`, `src/render/appearance.ts`, renderer/style tests.

- [ ] Add pure coordinate-seeded vegetation selection for forest, grassland, hill, mountain and beach. No state writes, no resource nodes, no path blockage.
- [ ] Render simple silhouette tiers at standard zoom and deterministic detailed trees at close zoom using existing 16×16 terrain chunk cache. Keep far zoom extremely cheap.
- [ ] Rebuild cottage, longhouse and roundhouse with non-overlapping foundation/walls/roof/facade. Ensure all have a readable door and windows; construction stages are progressive.
- [ ] Test tree determinism/biome coverage, unchanged resource/path state, close/far silhouettes, style distinctions and balanced Canvas save/restore/clipping.

RED command: `npm test -- tests/unit/canvas-renderer.test.ts tests/unit/appearance.test.ts`  
GREEN: same focused command.

## Task 6 — Single coherent observer interface

Files: `src/ui/app-shell.ts`, `src/styles.css`, `src/ui/interface-navigation.ts`, `src/app/app.ts`, interface tests.

- [ ] Keep the map full-window and move all people/selection/world/layers/settings content into the one right drawer.
- [ ] Remove redundant standalone activity/inspector positioning, duplicate responsive rules and floating panels that compete with the map.
- [ ] Keep the left rail compact, top readouts slim and playback centered at the bottom. Put event feed in a compact low-priority ticker and minimise minimap footprint.
- [ ] Provide explicit wide-desktop/laptop/mobile rules and keyboard focus/ARIA behavior. Do not remove useful features or leave inert toggles.
- [ ] Test one drawer, no duplicate panels, navigation state and key responsive CSS structure.

RED command: `npm test -- tests/unit/interface-navigation.test.ts tests/unit/app-shell.test.ts`  
GREEN: same focused command.

## Final verification and release

- [ ] Full `npm test`
- [ ] `npm run typecheck`
- [ ] `npm run build`
- [ ] Review diff for save migration, no unbounded loops, no per-frame world scans and no non-authoritative rendering state.
- [ ] Bump application/service-worker cache version only after successful full verification.
- [ ] Push to GitHub `main`, inspect fresh post-push CI and Pages deployment. Do not claim visual verification beyond the browser/CI evidence actually available.
