# Settlement Work Planning Implementation Plan

> **For agentic workers:** Implement task-by-task in this plan, test each task before moving on, and review the resulting diff before the final commit.

**Goal:** Create one authoritative, deterministic settlement-demand plan and make adaptive workforce allocation consume it.

**Architecture:** Add a pure `src/core/work-planning.ts` module that calculates population, committed goods, resource deficits, actionable worksites, farm demand and funded housing capacity. The simulation retains pathfinding and target execution, but its workforce review delegates the arithmetic and worker-slot decisions to this plan. This is the first seam toward a later target-based work-order scheduler; it does not claim to replace role-based execution yet.

**Tech Stack:** TypeScript 7.0.2, Vite 8.4.0, Vitest 5.1.2; native browser Canvas simulation remains unchanged.

**Spec:** `docs/superpowers/specs/2026-12-30-gloomd-rebuild-design.md`

## Global Constraints

- Keep Gloomd browser-based, local-first and free to host and use.
- Do not add runtime dependencies, paid services, remote APIs or external assets.
- Preserve deterministic outcomes for identical world state and random seed.
- Count actual goods held by living inhabitants as committed resources; goods held by dead inhabitants do not satisfy settlement demand.
- Do not assign work beyond real demand, reachable/actionable work, storage capacity or unhoused population.
- Keep pathfinding, resource execution, movement and rendering behaviour in their existing modules.
- Keep existing save fields compatible; this slice adds no persisted state.

## Review Focus

- **Dead inhabitants' carried goods:** dead agents must not satisfy food or material demand; test this in Task 1.
- **Empty settlement / zero capacity:** no workers or impossible reserve targets may be produced; test in Task 1.
- **Depleted or expired resources:** these must not inflate actionable worksite counts; test in Task 1.
- **Fish without reachable fishers:** a fish patch alone must not create a fisher assignment; test in Task 1.
- **Builder oversupply:** funded bundles and active projects must never create more builder slots than unhoused inhabitants; test in Task 1.

---

### Task 1: Add the pure settlement work-plan model

**Files:**
- Create: `src/core/work-planning.ts`
- Create: `tests/unit/work-planning.test.ts`

**Interfaces:**
- Consumes: `WorldState` from `src/core/types.ts` and externally measured counts for actionable farm worksites and reachable fisher candidates.
- Produces:
  - `SettlementWorkPlan`
  - `WorkPlanningInputs`
  - `buildSettlementWorkPlan(world: WorldState, inputs: WorkPlanningInputs): SettlementWorkPlan`
  - Recipe constants `SHELTER_MATERIALS` and `FOOD_BUFFER_PER_INHABITANT`, which the simulation will import rather than duplicate.

The plan must expose:
- `population`
- `food`: target, committed, deficit, wild-food worksites, fish worksites, and desired food-worker count
- `materials`: wood/stone targets, committed amounts, deficits, harvestable wood/stone worksite count and preferred material
- `farming`: actionable worksite count and farmer slots
- `housing`: unhoused inhabitants, active projects, funded shelter bundles and builder slots
- `staffing`: food, fisher, forager, farmer, hauler and builder worker counts

- [ ] **Step 1: Write failing tests** in `tests/unit/work-planning.test.ts` for:
  - `counts only living inventories as committed food and materials`
  - `returns no worker slots for an empty settlement`
  - `ignores depleted and expired resource nodes when counting worksites`
  - `does not allocate fishers when no reachable fisher candidate exists`
  - `limits builder slots to unhoused inhabitants and funded work`
  - `keeps material reserve targets within stockpile capacity`
  - `returns the same plan for the same world state`

- [ ] **Step 2: Run the new test file and confirm it fails** because the work-planning module and function do not exist.

Run: `npm test -- tests/unit/work-planning.test.ts`

Expected: FAIL with missing module/export errors.

- [ ] **Step 3: Implement the pure demand calculation** in `src/core/work-planning.ts`.
  - Count only living inhabitants and their carried goods.
  - Food reserve target is population multiplied by `FOOD_BUFFER_PER_INHABITANT`, capped by per-resource storage capacity.
  - Material reserve is the existing population-scaled shelter-recipe reserve, capped by the number of complete recipes the stockpile can hold.
  - Preferred material is the resource furthest behind its recipe-normalised reserve target.
  - Count only positive-quantity resources whose `expiresAtTick` is absent or later than `world.tick`.
  - Preserve existing workforce formulas for this extraction slice, but ensure an empty population produces zero slots.
  - Fisher slots cannot exceed reachable fisher candidates or live fish worksites; builder slots cannot exceed unhoused inhabitants.

- [ ] **Step 4: Run the new tests and confirm they pass.**

Run: `npm test -- tests/unit/work-planning.test.ts`

Expected: PASS.

- [ ] **Step 5: Run TypeScript checking.**

Run: `npm run typecheck`

Expected: PASS with no type errors.

- [ ] **Step 6: Commit the isolated model.**

```bash
git add tests/unit/work-planning.test.ts src/core/work-planning.ts
git commit -m "feat: model settlement work demand"
```

### Task 2: Route adaptive workforce review through the plan

**Files:**
- Modify: `src/core/simulation.ts`
- Modify: `tests/unit/adaptive-jobs.test.ts`
- Test: `tests/unit/work-planning.test.ts`

**Interfaces:**
- Consumes: `buildSettlementWorkPlan(world, inputs)` from Task 1.
- Produces: `reviewWorkforce` uses one demand snapshot for role-slot counts and material preference. Existing per-agent action execution, route selection, reservation rules and emitted event wording remain in the simulation for this task.

- [ ] **Step 1: Add integration regression tests** showing that carried food/materials reduce new staffing demand and that a worker is not assigned to an impossible task when all corresponding resources are expired or depleted.

- [ ] **Step 2: Run the targeted tests and confirm the new assertions fail** against the unintegrated workforce review.

Run: `npm test -- tests/unit/simulation.test.ts tests/unit/work-planning.test.ts`

Expected: new integration assertion(s) fail while existing behaviour tests remain green.

- [ ] **Step 3: Replace duplicated workforce arithmetic** in `reviewWorkforce` with `buildSettlementWorkPlan`.
  - Continue to calculate reachable fisher identities in the simulation because that requires agent-specific perception and pathfinding.
  - Pass reachable fisher count and actionable farm-worksite count into the plan.
  - Use the returned staffing slots for the existing `fillRole` calls.
  - Use the returned preferred material for hauler eligibility and event reason.
  - Import the recipe and food-buffer constants from `work-planning.ts`; remove duplicate local definitions.
  - Remove only helpers made unused by the extraction. Do not alter food execution, material gathering, farm execution or building work in this task.

- [ ] **Step 4: Run targeted simulation tests.**

Run: `npm test -- tests/unit/simulation.test.ts tests/unit/adaptive-jobs.test.ts tests/unit/work-planning.test.ts`

Expected: PASS, including all existing workforce and reservation regressions.

- [ ] **Step 5: Run full test, typecheck and production build.**

Run:
- `npm test`
- `npm run typecheck`
- `npm run build`

Expected: all commands PASS.

- [ ] **Step 6: Commit the integrated planner.**

```bash
git add src/core/simulation.ts tests/unit/simulation.test.ts
git commit -m "refactor: use settlement plan for workforce allocation"
```

### Task 3: Review the first slice and record the next boundary

**Files:**
- Modify: `docs/PROJECT_ROADMAP.md`
- Modify: `docs/superpowers/specs/2026-12-30-gloomd-rebuild-design.md`

- [ ] **Step 1: Review the full diff** for duplicate formulas, circular imports, unintended changes to simulation order and accidental role/goal coupling.
- [ ] **Step 2: Confirm all tests, typecheck and build pass** on the final commit.
- [ ] **Step 3: Update the roadmap** to mark the settlement demand snapshot as implemented, and explicitly leave target-based work orders, individual utility scoring and role/skill separation as remaining work.
- [ ] **Step 4: Commit the documentation update.**

```bash
git add docs/PROJECT_ROADMAP.md docs/superpowers/specs/2026-12-30-gloomd-rebuild-design.md
git commit -m "docs: record settlement planner milestone"
```
