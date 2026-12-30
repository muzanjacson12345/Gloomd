# GLOOMD Food Ecology and Root Foraging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make food a genuinely worked-for but sustainable resource and add destructive root harvesting with a long visible recovery period.

**Architecture:** Measure population food demand from existing need/meal mechanics, tune wild-food/fish regeneration using deterministic multi-seed tests, then add roots as a new finite resource and explicit work-order action. All gathering continues through existing inventory, spoilage, hauling and consumption paths.

**Tech Stack:** TypeScript 7.0.2, existing simulation/work-order modules, seeded random source, Vitest.

**Spec:** docs/superpowers/specs/2026-12-30-gloomd-world-art-ecology-families-design.md

## Global Constraints

- One simulation tick remains one displayed world minute.
- Survival needs outrank ordinary work, and starvation/dehydration damage remains authoritative.
- Resource quantity, carrying, storage, freshness and consumption must remain real and non-negative.
- Food scarcity target is balanced but genuinely scarce, not guaranteed starvation.
- Root uprooting destroys the patch; recovery is measured in multiple simulated days.
- Keep deterministic world generation and no external simulation service.

## Review Focus

1. A patch with zero quantity or a recovering root must never be reserved for harvest — test reservation candidate generation.
2. Food must not regenerate faster than population demand on large maps — test multiple seeds and map presets.
3. A rich root patch must be harvested in one destructive action, not repeatedly picked while still mature — test partial and full amounts.
4. Old saves with no root stage data must continue loading — test resource validator and migration.
5. Food reserve satisfaction must prevent unnecessary gathering even when wild food/roots are abundant — test settlement demand and work-order planner.

---

### Task 1: Food demand and ecology baselines

**Files:**
- Create: src/core/food-economy.ts
- Modify: src/core/world-generation.ts
- Modify: src/core/simulation.ts
- Test: tests/unit/food-economy.test.ts
- Test: tests/unit/world-generation.test.ts
- Test: tests/unit/ecology.test.ts

**Interfaces:**
- Produces: estimateDailyFoodDemand(agents: readonly Agent[]): number.
- Produces: getFoodDaysOfCover(world: WorldState): number.
- Consumes: current hunger gain, meal restoration, food/fish inventories, freshness, world resource quantities and farm output.

- [ ] **Step 1: Write failing tests** proving a living adult's approximate daily food demand, that cover counts storage/carried edible food but not unharvested crops, and that dead agents do not count. Reserve a life-stage multiplier hook for the lifecycle plan.
- [ ] **Step 2: Run focused test** — npm test -- tests/unit/food-economy.test.ts. Expected: FAIL because the module does not exist.
- [ ] **Step 3: Implement a pure demand model** anchored to current consumption (0.08 hunger points per world minute and 35 points restored per food unit); document it as an estimate and calibrate against actual simulated consumption.
- [ ] **Step 4: Adjust wild-food placement and recovery** toward the spec's initial test hypothesis (about 1.0–1.2% of eligible tiles, 1–3 units per patch, roughly 1–2 days per recovered unit), and audit fish density/recovery against the same demand model.
- [ ] **Step 5: Add seeded economy scenarios** across Small/Standard/Large sizes and at least 5 distinct seeds. Track production, consumption, stock cover, spoiled food and deaths for at least 120 simulated days.
- [ ] **Step 6: Run focused tests** — npm test -- tests/unit/food-economy.test.ts tests/unit/world-generation.test.ts tests/unit/ecology.test.ts tests/unit/survival.test.ts. Expected: PASS with no universal surplus and no universal collapse.
- [ ] **Step 7: Commit** — git add src/core/food-economy.ts src/core/world-generation.ts src/core/simulation.ts tests/unit/food-economy.test.ts tests/unit/world-generation.test.ts tests/unit/ecology.test.ts && git commit -m "balance natural food supply against settlement demand".

### Task 2: Root resource model and destructive uprooting

**Files:**
- Create: src/core/root-foraging.ts
- Modify: src/core/types.ts
- Modify: src/core/resources.ts
- Modify: src/core/world-generation.ts
- Modify: src/persistence/world-save.ts
- Test: tests/unit/root-foraging.test.ts
- Test: tests/unit/world-save.test.ts

**Interfaces:**
- Produces: uprootRootPatch(world: WorldState, resourceId: string): number.
- Adds ResourceKind value roots and ResourceNode.rootGrowthStage values mature | recovering.
- Consumes: existing resource quantity, nextRegrowTick, deterministic world tick and resource validation.

- [ ] **Step 1: Write failing tests** for mature root patch uprooting, zeroed patch quantity, recovering status, failed repeated harvest during recovery and recovery becoming harvestable only after the full patch has returned.
- [ ] **Step 2: Run focused test** — npm test -- tests/unit/root-foraging.test.ts. Expected: FAIL because root resource helpers do not exist.
- [ ] **Step 3: Implement root patch transitions** so uprooting removes the remaining harvest from the patch, records recovery start and protects the dormant patch from repeat collection. Root recovery may accumulate units internally, but the plant remains unavailable until fully restored.
- [ ] **Step 4: Add sparse root-patch generation** only on suitable walkable habitats; use lower density than ordinary wild-food patches and multi-day recovery.
- [ ] **Step 5: Extend save validation and migration** so older worlds without the new resource kind remain valid and new root nodes validate their growth stage.
- [ ] **Step 6: Run focused tests** — npm test -- tests/unit/root-foraging.test.ts tests/unit/world-save.test.ts tests/unit/world-generation.test.ts. Expected: PASS.
- [ ] **Step 7: Commit** — git add src/core/root-foraging.ts src/core/types.ts src/core/resources.ts src/core/world-generation.ts src/persistence/world-save.ts tests/unit/root-foraging.test.ts tests/unit/world-save.test.ts && git commit -m "feat: add finite root patches and destructive harvest".

### Task 3: Root work orders and world observation

**Files:**
- Modify: src/core/work-orders.ts
- Modify: src/core/simulation.ts
- Modify: src/ui/agent-activity.ts
- Modify: src/ui/world-inspector.ts
- Modify: src/render/canvas-renderer.ts
- Test: tests/unit/work-order-simulation.test.ts
- Test: tests/unit/world-inspector.test.ts
- Test: tests/unit/canvas-renderer.test.ts

**Interfaces:**
- Produces: explicit root-seeking and root-gathering goals; root claims use the existing exclusive resource reservation mechanism.
- Consumes: uprootRootPatch, WorkOrderCandidate, current food reserve and current AgentGoal task/action rendering.

- [ ] **Step 1: Write failing simulation tests** showing one hungry worker is assigned to one mature root patch, two workers cannot claim it, uprooting adds food to worker inventory, and the root cannot be harvested again while recovering.
- [ ] **Step 2: Run focused tests** — npm test -- tests/unit/work-order-simulation.test.ts. Expected: FAIL because roots are not included in work selection/execution.
- [ ] **Step 3: Extend work-order kinds and goal/activity labels** for root gathering; root work is a shortage fallback and respects food reserve satisfaction.
- [ ] **Step 4: Execute root gathering only on arrival** and add gathered units to real inventory with freshness metadata, using the same carry/delivery/eating lifecycle as other foods.
- [ ] **Step 5: Draw mature and recovering root patches distinctly** and expose quantity, patch status and next recovery in the object inspector.
- [ ] **Step 6: Run focused tests** — npm test -- tests/unit/work-order-simulation.test.ts tests/unit/world-inspector.test.ts tests/unit/canvas-renderer.test.ts. Expected: PASS.
- [ ] **Step 7: Commit** — git add src/core/work-orders.ts src/core/simulation.ts src/ui/agent-activity.ts src/ui/world-inspector.ts src/render/canvas-renderer.ts tests/unit/work-order-simulation.test.ts tests/unit/world-inspector.test.ts tests/unit/canvas-renderer.test.ts && git commit -m "feat: add autonomous root-foraging work orders".

### Task 4: Long-run food balancing

**Files:**
- Modify: tests/unit/ecology.test.ts
- Modify: tests/unit/survival.test.ts
- Modify: tests/unit/work-order-simulation.test.ts
- Modify: docs/PROJECT_ROADMAP.md

- [ ] **Step 1: Add a 120-day run matrix** for 5, 12 and 30 starting inhabitants across at least 5 seeds, including root use and at least one dry/low-food habitat.
- [ ] **Step 2: Define acceptance bands**: at least one viable management scenario sustains most/all population; an unattended/no-food-work scenario can starve; no resource or inventory becomes negative; stored food cover does not grow without bound.
- [ ] **Step 3: Tune only ecology constants** (wild-food spawn probability, patch quantity, recovery interval and root density/recovery) until the acceptance matrix is met. Do not lower hunger rates or remove survival damage to force a pass.
- [ ] **Step 4: Run focused and full tests** — npm test -- tests/unit/ecology.test.ts tests/unit/survival.test.ts tests/unit/work-order-simulation.test.ts && npm test. Expected: PASS.
- [ ] **Step 5: Commit** — git add tests/unit/ecology.test.ts tests/unit/survival.test.ts tests/unit/work-order-simulation.test.ts docs/PROJECT_ROADMAP.md && git commit -m "test: calibrate sustainable food scarcity across worlds".

## Verification

- Focused root/food tests, npm run typecheck, full npm test and npm run build.
- Inspect economy summaries over multiple seeds; never infer balance from one lucky map.


## Save-version and lifecycle integration rulings

- Root patches introduce a persisted ResourceKind and a recovery-stage field. Their release must bump WORLD_SAVE_VERSION from 9 to 10; simply accepting the new kind inside schema v9 would make newer saves unreadable to older builds without an explicit version boundary.
- The family/lifecycle plan therefore starts from save version 10 and bumps to version 11 when households, relationships and pregnancy state are added. The integration fixtures must cover a v9-to-v10-to-v11 migration chain.
- The lifecycle plan consumes the food-demand API from this plan. Its child food multiplier must be applied through a clearly defined per-agent demand helper, not by changing the existing global hunger rate.
