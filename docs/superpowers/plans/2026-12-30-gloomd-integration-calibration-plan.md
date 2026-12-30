# GLOOMD Integrated Settlement Calibration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Prove that the new art, dashboards, scarcity, roots and family life operate together across long simulated periods and publish a verified static release.

**Architecture:** Build deterministic scenario helpers used by long-run economy and population tests; add cross-system save/reload and performance regressions; then perform a final source review and browser verification before release.

**Tech Stack:** TypeScript 7.0.2, Vitest, Vite 8.4.0, GitHub Actions and GitHub Pages.

**Spec:** docs/superpowers/specs/2026-12-30-gloomd-world-art-ecology-families-design.md

## Global Constraints

- The browser remains the simulation host; no background or cloud simulation is added.
- No paid services, new framework or external runtime art assets.
- A life-cycle multiplier does not affect ordinary work, hunger, resource regrowth or crops.
- Food is scarce but sustainable under useful management; unattended settlements may starve.
- Population growth is limited by food, health, housing capacity and the soft population ceiling.
- Existing v9 saves remain migratable; all new data round-trips through validated saves.

## Review Focus

1. A world with 30 starting inhabitants can experience growth but must not exceed the soft living-population cap — test long-run ceiling.
2. Bad seasons or depleted habitats can create shortages without making all viable seeds collapse — test multiple seeds and habitat profiles.
3. Parent death, pregnancy and save/reload at due date must not duplicate births or orphan-care events — test transition boundaries.
4. UI metrics must agree with exact simulation state after deaths/births/resource changes — test view-model recalculation.
5. Rendering with 100 inhabitants and dense buildings/resources must remain bounded and retain terrain-cache behavior — test performance limits.

---

### Task 1: Deterministic long-run scenario suite

**Files:**
- Create: tests/helpers/living-world-scenarios.ts
- Modify: tests/unit/ecology.test.ts
- Modify: tests/unit/lifecycle.test.ts
- Modify: tests/unit/work-order-simulation.test.ts

**Interfaces:**
- Produces: runLivingWorldScenario(seed: number, population: number, ticks: number, options?: ScenarioOptions): ScenarioResult.
- ScenarioResult reports living/dead population, age stages, food produced/consumed/spoiled, days of food cover, root patches harvested/recovering, births, deaths by cause, household occupancy and work-order integrity.
- Consumes: createWorld, createStarterAgents, stepWorld and food/lifecycle modules.

- [ ] **Step 1: Write failing scenario tests** for 5, 12 and 30 starters, at least 5 seeds, 120-day survival and a multi-year family-life run.
- [ ] **Step 2: Run focused tests** — npm test -- tests/unit/ecology.test.ts tests/unit/lifecycle.test.ts. Expected: FAIL because the common scenario helper/summary is missing.
- [ ] **Step 3: Implement a deterministic scenario runner** that snapshots aggregate metrics at fixed intervals and does not alter simulation randomness.
- [ ] **Step 4: Assert stable bands** for food cover, non-negative inventories, exclusive worksite claims, viable births and bounded population; include a deliberately unattended food-work case that produces starvation.
- [ ] **Step 5: Run focused tests** — same command. Expected: PASS across the seed matrix; adjust only ecology/lifecycle tuning values identified by failures.
- [ ] **Step 6: Commit** — git add tests/helpers/living-world-scenarios.ts tests/unit/ecology.test.ts tests/unit/lifecycle.test.ts tests/unit/work-order-simulation.test.ts && git commit -m "test: simulate long-run settlement survival and families".

### Task 2: Cross-system save, dashboard and renderer regressions

**Files:**
- Modify: tests/unit/world-save.test.ts
- Modify: tests/unit/workforce-dashboard.test.ts
- Modify: tests/unit/canvas-renderer.test.ts
- Modify: tests/unit/npc-performance.test.ts
- Modify: docs/PROJECT_ROADMAP.md

- [ ] **Step 1: Add a v11 save round-trip fixture** containing roots at mature/recovering stages, two partners, a child, one ongoing pregnancy, a dead parent and a non-default life-cycle rate.
- [ ] **Step 2: Verify v9-to-v10-to-v11 migration and round-trip** — npm test -- tests/unit/world-save.test.ts. Expected: PASS and no duplicated relationship/birth state.
- [ ] **Step 3: Add dashboard consistency checks** after a birth/death/role change and verify percentages/counts are recalculated from living agents.
- [ ] **Step 4: Add renderer/performance checks** for 100 people, 20 shelters, roots/berries/trees and all supported zoom tiers; verify static terrain cache is not invalidated by dynamic sprites.
- [ ] **Step 5: Run focused tests** — npm test -- tests/unit/world-save.test.ts tests/unit/workforce-dashboard.test.ts tests/unit/canvas-renderer.test.ts tests/unit/npc-performance.test.ts. Expected: PASS.
- [ ] **Step 6: Commit** — git add tests/unit/world-save.test.ts tests/unit/workforce-dashboard.test.ts tests/unit/canvas-renderer.test.ts tests/unit/npc-performance.test.ts docs/PROJECT_ROADMAP.md && git commit -m "test: cover integrated family food and rendering state".

### Task 3: Final release audit and publish

**Files:**
- Modify: README.md
- Modify: docs/PROJECT_ROADMAP.md
- Modify: src/app/version.ts
- Modify: public/sw.js
- Modify: tests/unit/version.test.ts

- [ ] **Step 1: Audit every user-confirmed design requirement** against source and test evidence; mark only implemented items complete and list genuine deferrals.
- [ ] **Step 2: Run verification before release** — npm test && npm run typecheck && npm run build. Expected: all pass with zero failures.
- [ ] **Step 3: Bump application version and service-worker cache exactly once** for the final integrated release and update README/roadmap claims from verified source only.
- [ ] **Step 4: Run verification again** — npm test && npm run typecheck && npm run build. Expected: all pass.
- [ ] **Step 5: Commit** — git add README.md docs/PROJECT_ROADMAP.md src/app/version.ts public/sw.js tests/unit/version.test.ts && git commit -m "release: publish integrated world and life simulation".
- [ ] **Step 6: Verify GitHub Actions** for tests/typecheck/build and Pages deployment. Expected: all jobs succeed and deployment reports success for the latest main commit.
- [ ] **Step 7: Verify the published site** by opening the Pages URL, refreshing after deployment, testing new-world setup and checking the new visual/dashboard views.

## Verification

- npm test
- npm run typecheck
- npm run build
- GitHub Actions check and Pages deployment for the final commit.
- Manual browser review at world, settlement and close zoom, plus People, farmer, selected villager, farm, root patch and lifecycle settings views.


## Final integration contract

The save-format migration chain is v9 (current baseline) -> v10 (root resource kind/recovery data) -> v11 (relationships, households, pregnancy and lifecycle settings). ScenarioOptions is { disableFoodWork?: boolean; lifeCycleRate?: 0.5 | 1 | 2 | 4; dryHabitat?: boolean; mapSize?: "small" | "standard" | "large" }. ScenarioResult includes population counts, food production/consumption/spoilage, root harvest/recovery counts, birth/death counts by cause, household occupancy and invalid work-claim count. Keep scenarios deterministic and avoid repeating the most expensive multi-year run in every focused test; one bounded CI matrix plus targeted transition tests is sufficient.
