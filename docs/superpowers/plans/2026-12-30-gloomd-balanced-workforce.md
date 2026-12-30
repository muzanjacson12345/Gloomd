# Gloomd Balanced Demand-Driven Workforce Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Ensure healthy unassigned adults receive useful reachable work when the settlement needs it, without unlimited gathering, reserve overflow or pointless busywork.

**Architecture:** Preserve the existing settlement planner, candidate scoring and exclusive reservations. Feed it accurate housing-group deficits from the household contract, then improve the flexible-work fallback so spare adults can explore distinct reachable frontiers when useful. Make genuine no-work states explicit and inspectable.

**Tech Stack:** TypeScript 7, Vitest 5, deterministic local simulation.

**Spec:** `docs/superpowers/specs/2026-12-30-gloomd-balanced-settlement-homes-map-first-design.md`

## Global Constraints
- Urgent food and water needs remain ahead of ordinary work.
- Active reservations and the 90-tick minimum role tenure remain respected.
- Food/material work stops at real reserve targets; stockpile capacity and perishability remain authoritative.
- Each finite resource and farm plot remains exclusively reserved.
- Exploration remains population-bounded and cannot override urgent shortages.
- Do not invent tasks merely to hide the IDLE label.

## Review Focus
- A full stockpile must not create new gather orders; test reserve saturation and carried inventory.
- Full scout slots must not strand an otherwise useful spare adult when another reachable frontier exists; test multiple distinct frontier assignments.
- A fully explored, well-supplied world must not create infinite exploration/busywork; test the genuine no-work state.
- A worker with a valid task reservation or within role tenure must not churn into a different role; existing tests and a new regression cover tenure continuity.
- Crowded paths and shared work routes must remain pass-through; existing adaptive-jobs regression remains green.

---

### Task 1: Capacity-aware housing material demand

**Files:**
- Modify: `src/core/work-planning.ts`
- Modify: `src/core/simulation.ts`
- Test: `tests/unit/work-planning.test.ts`
- Test: `tests/unit/work-order-simulation.test.ts`
- Test: `tests/unit/households.test.ts`

**Interfaces:**
- Consume the exact household helper from `src/core/households.ts`: `getUnhousedHousingGroups(world: WorldState): HousingGroup[]`, where a family is one atomic group and an unpartnered resident without a home is a one-person group.
- Change `buildSettlementWorkPlan(world, inputs)` to calculate `housing.unhoused` from unique group member counts and `housing.requiredShelterBundles` from deterministic packing into the free capacity of completed shelters plus active projects. Add this as an explicit field on `SettlementWorkPlan.housing` and test it.
- Keep the rest of the public work-plan inputs stable; do not compute housing demand separately in UI and simulation.
- Keep `shelterMaterialReserveTarget(world)` as the one simulation-side reserve function, now based on the actual number of pending housing groups after reusable completed-shelter capacity and active construction are counted.

- [x] **Step 1: Write failing tests**
  - `does not request another material bundle when completed shelters have enough free capacity`.
  - `plans enough shelter bundles for separate family groups that cannot share a building`.
  - `subtracts active construction and carried material before opening new gather orders`.
  - `does not create wood or stone work orders when food and building reserves are satisfied`.

- [x] **Step 2: Run focused RED**
  - Run: `npm test -- tests/unit/work-planning.test.ts tests/unit/work-order-simulation.test.ts`
  - Expected: new capacity/reserve assertions fail against the current population-proportional shelter target.

- [x] **Step 3: Implement the shared housing demand calculation**
  - Count current occupants and free capacity by completed shelter.
  - Pack whole family groups into free shelter capacity deterministically; never split a family group or merge household records.
  - Include active construction and material already carried by agents when computing missing bundles.
  - Keep reserve targets bounded by stockpile capacity and actual project needs.

- [x] **Step 4: Run focused GREEN**
  - Run: `npm test -- tests/unit/work-planning.test.ts tests/unit/work-order-simulation.test.ts`
  - Expected: all plan and simulation tests pass.

- [x] **Step 5: Commit**
  - `fix: size shelter material demand from real household capacity`

### Task 2: Useful spare work and exploration fallback

**Files:**
- Modify: `src/core/simulation.ts`
- Modify: `src/core/exploration.ts` only if distinct-frontier allocation requires an existing helper to be exposed
- Modify: `src/ui/agent-activity.ts`
- Modify: `src/ui/workforce-dashboard.ts`
- Modify: `src/ui/workforce-dashboard-view.ts`
- Test: `tests/unit/adaptive-jobs.test.ts`
- Test: `tests/unit/work-order-simulation.test.ts`
- Test: `tests/unit/workforce-dashboard.test.ts`

**Interfaces:**
- Keep `runFlexibleWork(world, agent, emitted)` internal.
- Reuse the existing exploration target, pathfinding and knowledge-sharing state; do not add a duplicate exploration system.
- Add a typed no-work reason to activity formatting only if that reason can be derived from authoritative state; do not persist presentation-only state.

- [ ] **Step 1: Write failing tests**
  - `assigns an additional spare adult to a distinct reachable frontier when the current scout cap is full`.
  - `does not assign two scouts the same frontier or path`.
  - `keeps exploration population-bounded while an urgent food shortage exists`.
  - `stops exploration when no reachable unmapped frontier remains`.
  - `shows no reachable work rather than generic idle when reserves are met and every frontier is mapped`.
  - `keeps reserved workers and workers within role tenure on their current task`.

- [ ] **Step 2: Run focused RED**
  - Run: `npm test -- tests/unit/adaptive-jobs.test.ts tests/unit/work-order-simulation.test.ts tests/unit/workforce-dashboard.test.ts`
  - Expected: the scout-cap fallback and truthful no-work-reason assertions fail.

- [ ] **Step 3: Implement bounded spare-worker allocation**
  - Re-evaluate spare adult capacity after urgent food/farm/material/building candidates have been matched.
  - Let additional available agents take distinct reachable exploration frontiers only while higher-priority needs are covered.
  - Keep the scout cap tied to living adults and available frontier count; use deterministic agent/frontier ordering.
  - When all real jobs and frontiers are exhausted, use an explicit no-reachable-work state rather than a repeated failed search loop.

- [ ] **Step 4: Make task status legible**
  - Distinguish working, travelling, survival, sleeping/resting, waiting for crop growth and genuine no-work in the workforce view.
  - Preserve the real currentGoal and reservation reason; never infer productivity from role alone.

- [ ] **Step 5: Run focused GREEN**
  - Run the focused command from Step 2.
  - Expected: spare work, exploration limits and truthful status tests pass.

- [ ] **Step 6: Commit**
  - `fix: allocate spare workers to useful bounded exploration`

## Verification
- `npm test -- tests/unit/adaptive-jobs.test.ts tests/unit/work-planning.test.ts tests/unit/work-order-simulation.test.ts tests/unit/workforce-dashboard.test.ts`
- `npm run typecheck`
- `npm run build`
- Full `npm test` before release.
