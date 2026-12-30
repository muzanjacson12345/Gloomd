# Gloomd Household Homes and Sleeping Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make couple households, dependent children, completed shelter assignments and sleeping-at-home behavior agree with one capacity-safe source of truth.

**Architecture:** Add focused household allocation/reconciliation helpers and reuse them from partnership formation and shelter completion. Preserve biological/guardian links, repair only unambiguous legacy homes, and make the current rest path target the assigned home. Keep the existing energy thresholds and lifecycle cadence.

**Tech Stack:** TypeScript 7, Vitest 5, existing local world simulation and save schema v11.

**Spec:** `docs/superpowers/specs/2026-12-30-gloomd-balanced-settlement-homes-map-first-design.md`

## Global Constraints
- Household membership and family links must remain separate concepts.
- Default shelter capacity is five; no household or building may exceed capacity.
- Partners and their dependent children form the new household; unrelated parents/siblings stay in their original households.
- Existing completed shelter capacity is reused before new construction.
- An inhabitant with a home recovers beside that exact home; unhoused inhabitants may rest outdoors.
- Preserve the 20-energy rest start and 65-energy recovery target.
- Preserve the existing 5% daily eligible-pair conception chance and 0.75-year gestation.
- No new persistent field is required; keep save schema v11 unless implementation proves otherwise.

## Review Focus
- A partner pair drawn from two large former households must not absorb parents/siblings; tests cover relationship household creation.
- A family larger than remaining shelter capacity must not be split or overfill a building; tests cover allocation and household home assignment.
- An invalid/missing home or conflicting legacy home must not cause arbitrary reassignment; tests cover deterministic idempotent reconciliation.
- A dead partner or guardian must remain in family history but must not count as a living occupant/caregiver; tests cover membership and occupancy.
- A housed resident must never sleep at a stranger's nearer shelter; tests cover the selected-home path.

---

### Task 1: Couple household boundaries and dependants

**Files:**
- Modify: `src/core/relationships.ts`
- Modify: `src/core/types.ts` only if types need a small contract correction
- Test: `tests/unit/relationships.test.ts`

**Interfaces:**
- Keep `updateRelationships(world: WorldState): SocialRelationship[]`.
- Replace the current whole-household merge behavior inside `ensureHouseholdForPartners`.
- Couple membership consists of both partners plus living dependent children linked to either partner and already recorded in that partner's former household.
- Existing non-dependent members remain in their former household. Biological parent/child links are not rewritten.

- [x] **Step 1: Write failing tests**
  - `forms a couple household without absorbing either partner's parents or siblings`: give both adults distinct household records with parents/siblings; form a partnership; assert only the partners are in the new couple household and the prior households retain unrelated members.
  - `moves shared dependent children with their new guardian household while preserving co-parent links`: add children linked by parentIds/childIds and guardianIds; assert dependent children become new members, family links stay intact, and a non-member co-parent can remain in guardianIds.
  - `keeps an existing couple household stable when the same pair is reviewed again`: assert the household ID and memberships do not duplicate on later relationship reviews.

- [x] **Step 2: Run focused RED**
  - Run: `npm test -- tests/unit/relationships.test.ts`
  - Expected: the first two tests fail because the current function merges every member of the second household and deletes its record.

- [x] **Step 3: Implement deterministic household splitting**
  - Build the new member set from the couple and their linked dependent children only.
  - Remove moved members from old households without deleting those records while unrelated members remain.
  - Preserve existing parentIds, childIds and guardianIds. Do not move unrelated adults.
  - Retain stable, deterministic household IDs and sorted/deduplicated member/guardian IDs.

- [x] **Step 4: Run focused GREEN**
  - Run: `npm test -- tests/unit/relationships.test.ts`
  - Expected: all relationship tests pass.

- [x] **Step 5: Commit**
  - `fix: keep couple household membership separate from extended family`

### Task 2: Capacity-safe home assignment and legacy reconciliation

**Files:**
- Create: `src/core/households.ts`
- Modify: `src/core/simulation.ts`
- Modify: `src/core/lifecycle.ts`
- Test: `tests/unit/households.test.ts` (new)
- Test: `tests/unit/lifecycle.test.ts`
- Test: `tests/unit/simulation.test.ts`

**Interfaces:**
- Produce `assignHouseholdHome(world: WorldState, householdId: string, buildingId: string): boolean`.
- Produce `reconcileHouseholdHomes(world: WorldState): void`; it must be deterministic and idempotent.
- Produce `findShelterForHousehold(world: WorldState, householdId: string): Building | null`; prefer the shortest reachable/simple Manhattan approach, then stable building ID, and return only a completed shelter with room for the entire household.
- Produce `getUnhousedHousingGroups(world: WorldState): HousingGroup[]`; each living household is one atomic group, while each unpartnered/unhoused resident without a household is a one-person group. A group includes stable ID, member IDs and required capacity.
- Reuse `DEFAULT_SHELTER_CAPACITY` from `src/core/lifecycle.ts`; occupancy counts all living agents whose homeId is the candidate building, including housemates from other households.

- [x] **Step 1: Write failing tests**
  - `assigns all living household members to a completed shelter without exceeding capacity`.
  - `refuses to split a family across two shelters when no one shelter can fit the group`.
  - `reuses free completed shelter capacity before reporting a new housing need`.
  - `keeps separate households separate when they share one physical shelter`.
  - `repairs a missing household home link from one unambiguous shared completed home`.
  - `does not guess when legacy members occupy conflicting homes`.
  - `reconciliation is idempotent and does not reassign a shelter owned by an unrelated group`.
  - Extend the shelter-completion simulation test: completing a shelter for a household assigns its builder and all eligible living members and sets Household.homeBuildingId.

- [x] **Step 2: Run focused RED**
  - Run: `npm test -- tests/unit/households.test.ts tests/unit/simulation.test.ts tests/unit/lifecycle.test.ts`
  - Expected: the new household helper imports fail or the new assertions fail because the module/assignment behavior does not exist.

- [x] **Step 3: Implement household home allocation**
  - Count current living occupants, excluding members of the group being reassigned when computing post-move occupancy.
  - Allocate the whole family group to an existing completed shelter only when all members fit; never evict unrelated residents.
  - If no existing building fits, leave the household home unresolved and let the normal builder work create a shelter need.
  - On shelter completion, call the shared assignment helper; a builder with no household receives an individual home without creating a fake household.
  - Allow physical housemates from different households, but keep each Household.homeBuildingId and member list independent.

- [x] **Step 4: Add safe reconciliation**
  - Repair only clear cases: members demonstrably share one completed home and fit, or one member has a valid home that can fit the whole group.
  - Leave conflicting/missing/over-capacity cases unresolved. Do not rewrite family membership during load repair.

- [x] **Step 5: Run focused GREEN**
  - Run: `npm test -- tests/unit/households.test.ts tests/unit/simulation.test.ts tests/unit/lifecycle.test.ts`
  - Expected: all focused household, shelter and lifecycle tests pass.

- [x] **Step 6: Commit**
  - `fix: assign complete households to capacity-safe shelters`

### Task 3: Sleeping at assigned homes and truthful conception readiness

**Files:**
- Modify: `src/core/types.ts`
- Modify: `src/core/simulation.ts`
- Modify: `src/core/lifecycle.ts`
- Modify: `src/ui/agent-activity.ts`
- Modify: `src/render/canvas-renderer.ts`
- Modify: `src/ui/family-inspector.ts`
- Test: `tests/unit/simulation.test.ts`
- Test: `tests/unit/lifecycle.test.ts`
- Test: `tests/unit/agent-activity.test.ts`
- Test: `tests/unit/goal-colours.test.ts`
- Test: `tests/unit/family-inspector.test.ts`

**Interfaces:**
- Add `"sleep"` to `AgentGoal`; update every exhaustive goal label, map label and colour table.
- Keep `nearestShelterRestTarget(world, agent)` exported for existing callers, but it must prefer the agent's valid assigned home and never select an unrelated home when homeId exists.
- Add one pure conception-readiness helper in `src/core/lifecycle.ts`; `tryConceive` and the family inspector must consume the same eligibility result.

- [ ] **Step 1: Write failing tests**
  - `routes a housed sleeper only to an adjacent tile of their assigned home`: place a nearer unrelated shelter and assert the assigned home wins.
  - `allows an unhoused inhabitant to rest outdoors when no home is assigned`.
  - `continues energy recovery to 65 before resuming normal work`.
  - `reports the same first conception blocker to the inspector and tryConceive` for no partner, no household home, full shelter, insufficient food, low health, cooldown and population cap.
  - Add table-driven coverage for the new sleep goal in activity labels and route colours.

- [ ] **Step 2: Run focused RED**
  - Run: `npm test -- tests/unit/simulation.test.ts tests/unit/lifecycle.test.ts tests/unit/agent-activity.test.ts tests/unit/goal-colours.test.ts tests/unit/family-inspector.test.ts`
  - Expected: the sleep goal is missing from types/labels and the assigned-home/readiness assertions fail.

- [ ] **Step 3: Implement assigned-home sleeping**
  - Route homeId residents to a walkable adjacent tile of their exact completed shelter.
  - Use `sleep` only while recovering at the assigned home; retain outdoor `rest` for genuinely unhoused residents.
  - Keep start/recovery energy thresholds unchanged; do not let a sleeping adult take a work order before energy reaches the existing target.
  - Preserve path repair and pass-through movement rules.

- [ ] **Step 4: Implement shared conception readiness**
  - Return a typed eligibility result with one stable blocker reason and a ready state.
  - Keep `tryConceive` boolean behavior by consuming the shared result.
  - Render the same result in the family inspector without exposing reproductiveProfile.

- [ ] **Step 5: Run focused GREEN**
  - Run the focused command from Step 2.
  - Expected: all sleep, family inspector and goal-mapping tests pass.

- [ ] **Step 6: Commit**
  - `fix: make household sleep and conception readiness consistent`

## Verification
- `npm test -- tests/unit/relationships.test.ts tests/unit/households.test.ts tests/unit/simulation.test.ts tests/unit/lifecycle.test.ts`
- `npm run typecheck`
- `npm run build`
- Full `npm test` before release.
