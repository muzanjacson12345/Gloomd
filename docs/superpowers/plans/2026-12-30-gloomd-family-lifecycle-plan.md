# GLOOMD Family and Life-Cycle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Add persistent family relationships, pregnancy, births, child care, life stages and ageing with an independently adjustable life-cycle pace.

**Architecture:** Add focused lifecycle and relationship modules. Keep WorldState authoritative, use seeded world randomness for deterministic transitions, and migrate v9 saves before new family state can be created. Relationship scoring runs on bounded contact intervals, not every agent pair every tick.

**Tech Stack:** TypeScript 7.0.2, existing simulation/calendar/random modules, IndexedDB/JSON world saves, Vitest.

**Spec:** docs/superpowers/specs/2026-12-30-gloomd-world-art-ecology-families-design.md

## Global Constraints

- One simulated year equals 120 current calendar days (four 30-day seasons).
- Life-cycle speed is stored in world state and defaults to 1×; options are 0.5×, 1×, 2× and 4×.
- Life-cycle speed affects age, pregnancy and child growth only; it does not speed hunger, thirst, farming, resource regeneration or ordinary work.
- Relationships, conception, births, inherited traits and natural mortality use deterministic world randomness.
- Existing v9 saves remain loadable and preserve existing people/world state.
- Children are dependants, do not receive adult work orders and consume real food at a reduced life-stage rate.
- No visible reproductive/gender label is added to villager sprites or dashboards.

## Review Focus

1. Legacy v9 agents have no family fields — test deterministic safe initialization during migration.
2. A save can load during pregnancy without resetting or repeating birth — test gestation progress round-trip and one birth event.
3. A parent/child or sibling pair must never become partners for reproduction — test close-relative exclusion.
4. Children cannot be assigned adult food/material/build tasks and cannot receive free food — test work-order eligibility and caregiver food transfer.
5. Life-cycle speed changes must not change hunger, crop growth, resource regrowth or ordinary task completion — test speed-isolation.

---

### Task 1: Life-stage model and persisted lifecycle settings

**Files:**
- Create: src/core/lifecycle.ts
- Modify: src/core/types.ts
- Modify: src/persistence/world-save.ts
- Test: tests/unit/lifecycle.test.ts
- Test: tests/unit/world-save.test.ts

**Interfaces:**
- Produces: getLifeStage(ageYears: number): LifeStage.
- Produces: advanceAge(world: WorldState, ticks?: number): void.
- Produces: setLifeCycleRate(world: WorldState, rate: LifeCycleRate): void.
- Adds WorldState.lifeCycleRate with default 1; Agent gains optional migration-safe family/lifecycle fields.
- LifeCycleRate = 0.5 | 1 | 2 | 4; LifeStage = infant | child | adolescent | adult | elder.

- [ ] **Step 1: Write failing tests** for 0–2 infant, 2–12 child, 12–18 adolescent, 18–65 adult, 65+ elder; fractional age progression at each rate; and proof that age only advances with simulation ticks.
- [ ] **Step 2: Run focused test** — npm test -- tests/unit/lifecycle.test.ts. Expected: FAIL because the lifecycle module does not exist.
- [ ] **Step 3: Implement pure life-stage classification and deterministic fractional age advancement** using current year duration of 120 × 1,440 world ticks. Store fractional age without rounding to whole years.
- [ ] **Step 4: Add lifeCycleRate to WorldState and v10 save migration**, defaulting v9 worlds to 1×. Do not modify need/resource/crop rates.
- [ ] **Step 5: Run focused tests** — npm test -- tests/unit/lifecycle.test.ts tests/unit/world-save.test.ts. Expected: PASS, including v9 migration.
- [ ] **Step 6: Commit** — git add src/core/lifecycle.ts src/core/types.ts src/persistence/world-save.ts tests/unit/lifecycle.test.ts tests/unit/world-save.test.ts && git commit -m "feat: add age and life-stage progression".

### Task 2: Relationship and household model

**Files:**
- Create: src/core/relationships.ts
- Modify: src/core/types.ts
- Modify: src/core/simulation.ts
- Modify: src/core/work-planning.ts
- Modify: src/core/work-orders.ts
- Test: tests/unit/relationships.test.ts
- Test: tests/unit/work-order-simulation.test.ts

**Interfaces:**
- Produces: updateRelationships(world: WorldState, emitted: WorldEvent[]): void.
- Produces: areCloseRelatives(world: WorldState, firstAgentId: string, secondAgentId: string): boolean.
- Adds persistent SocialRelationship records with stable pair IDs, strength, formation and last-contact ticks; adds Household records with members, guardians and optional home building.
- Adds Agent fields for parent IDs, child IDs, partner ID, household ID and internal reproductive profile.

- [ ] **Step 1: Write failing tests** for proximity/contact accumulation, mutual partnership threshold, deterministic tie-breaking, close-relative detection and no partnership for dead/dependent inhabitants.
- [ ] **Step 2: Run focused test** — npm test -- tests/unit/relationships.test.ts. Expected: FAIL because the relationship model does not exist.
- [ ] **Step 3: Implement bounded social-contact updates** using nearby-agent iteration and an interval; do not scan every pair every tick. Partnership requires both living adults and mutual relationship strength.
- [ ] **Step 4: Add household membership and shelter capacity accounting.** A shelter's capacity defaults to five occupants; family members/children count toward capacity. Existing residents and v9 shelters receive safe defaults.
- [ ] **Step 5: Exclude parent/child and sibling relationships from reproductive partnership/conception**, including after one parent has died.
- [ ] **Step 6: Run focused tests** — npm test -- tests/unit/relationships.test.ts tests/unit/work-order-simulation.test.ts. Expected: PASS with existing adult work orders unchanged.
- [ ] **Step 7: Commit** — git add src/core/relationships.ts src/core/types.ts src/core/simulation.ts src/core/work-planning.ts src/core/work-orders.ts tests/unit/relationships.test.ts tests/unit/work-order-simulation.test.ts && git commit -m "feat: form persistent family and household relationships".

### Task 3: Pregnancy, birth and trait inheritance

**Files:**
- Modify: src/core/lifecycle.ts
- Modify: src/core/relationships.ts
- Modify: src/core/agents.ts
- Modify: src/core/types.ts
- Modify: src/persistence/world-save.ts
- Test: tests/unit/lifecycle.test.ts
- Test: tests/unit/world-save.test.ts

**Interfaces:**
- Produces: advancePregnancies(world: WorldState, emitted: WorldEvent[]): void.
- Produces: tryConceive(world: WorldState, gestationalAgentId: string, partnerId: string): boolean.
- Pregnancy state stores partner ID, conception tick and fractional gestation progress.
- Child creation uses combined parent traits/skills plus bounded deterministic variation and a stable unique ID.

- [ ] **Step 1: Write failing tests** for conception eligibility, one pregnancy at a time, 0.75-year gestation at 1×, speed multiplier isolation, parent death during pregnancy, one birth only and inherited trait bounds.
- [ ] **Step 2: Run focused test** — npm test -- tests/unit/lifecycle.test.ts. Expected: FAIL because pregnancy/birth behavior does not exist.
- [ ] **Step 3: Implement conception checks**: gestational adult in safe age range, compatible living adult partner, health >= 70, no close relative, stable food cover, available household capacity and population below soft cap.
- [ ] **Step 4: Implement deterministic gestation and birth** using world random state. Record one conception and one birth event; assign parent/child/household links and birth location safely.
- [ ] **Step 5: Add save validation/migration for pregnancy and family references.** Clear invalid/impossible references; never duplicate a due birth after loading.
- [ ] **Step 6: Run focused tests** — npm test -- tests/unit/lifecycle.test.ts tests/unit/world-save.test.ts. Expected: PASS.
- [ ] **Step 7: Commit** — git add src/core/lifecycle.ts src/core/relationships.ts src/core/agents.ts src/core/types.ts src/persistence/world-save.ts tests/unit/lifecycle.test.ts tests/unit/world-save.test.ts && git commit -m "feat: add deterministic pregnancy and births".

### Task 4: Child care, needs and age-appropriate work

**Files:**
- Modify: src/core/lifecycle.ts
- Modify: src/core/simulation.ts
- Modify: src/core/work-planning.ts
- Modify: src/core/work-orders.ts
- Modify: src/ui/agent-activity.ts
- Test: tests/unit/lifecycle.test.ts
- Test: tests/unit/survival.test.ts
- Test: tests/unit/work-order-simulation.test.ts

**Interfaces:**
- Produces: getLifeStageFoodMultiplier(stage: LifeStage): number.
- Produces: careForDependants(world: WorldState, caregiver: Agent, emitted: WorldEvent[]): void.
- Consumes: existing food freshness, inventory and stockpile transfer functions.

- [ ] **Step 1: Write failing tests** proving infant/child needs use a reduced food rate, children receive food only through real caregiver/household transfer, dependants do not receive adult work orders, and orphaned children are at risk instead of receiving free food.
- [ ] **Step 2: Run focused test** — npm test -- tests/unit/lifecycle.test.ts tests/unit/survival.test.ts tests/unit/work-order-simulation.test.ts. Expected: FAIL because child needs/care/eligibility are not implemented.
- [ ] **Step 3: Implement age-appropriate needs and work eligibility**; adolescents may learn and contribute to safe low-capacity tasks, while adult work eligibility starts at 18.
- [ ] **Step 4: Implement caregiver food transfer** through actual food units and freshness metadata, prioritising dependent children when caregiver inventory/reserves allow.
- [ ] **Step 5: Add parent/guardian loss handling** so another living household adult can assume care; otherwise the child is visibly at risk and remains subject to real survival needs.
- [ ] **Step 6: Run focused tests** — same focused command. Expected: PASS.
- [ ] **Step 7: Commit** — git add src/core/lifecycle.ts src/core/simulation.ts src/core/work-planning.ts src/core/work-orders.ts src/ui/agent-activity.ts tests/unit/lifecycle.test.ts tests/unit/survival.test.ts tests/unit/work-order-simulation.test.ts && git commit -m "feat: add dependent care and age-aware work".

### Task 5: Life-cycle settings and natural mortality

**Files:**
- Modify: src/ui/app-shell.ts
- Modify: src/app/app.ts
- Modify: src/core/lifecycle.ts
- Modify: src/core/simulation.ts
- Modify: src/styles.css
- Test: tests/unit/lifecycle.test.ts
- Test: tests/unit/world-setup.test.ts

**Interfaces:**
- Consumes: setLifeCycleRate(world, rate) and existing Settings drawer.
- Produces: a life-cycle rate setting with 0.5×, 1×, 2× and 4× choices, saved with the world.
- Natural mortality records a distinct natural_death cause and event.

- [ ] **Step 1: Write failing tests** for setting persistence, independent age/pregnancy speed, unchanged hunger/crop/resource rates, natural-death event cause and no repeated deaths.
- [ ] **Step 2: Run focused tests** — npm test -- tests/unit/lifecycle.test.ts tests/unit/world-save.test.ts. Expected: FAIL for setting UI and natural death.
- [ ] **Step 3: Add the lifecycle-rate selector** to the existing Settings drawer and route changes to current world state; do not alter the 1×/2×/4× simulation playback selector.
- [ ] **Step 4: Implement bounded elder mortality** with a gradual deterministic hazard after 65 and an upper age of 90; emit one natural-death event and preserve family history.
- [ ] **Step 5: Run full tests/type-check/build** — npm test && npm run typecheck && npm run build. Expected: all exit 0.
- [ ] **Step 6: Commit** — git add src/ui/app-shell.ts src/app/app.ts src/core/lifecycle.ts src/core/simulation.ts src/styles.css tests/unit/lifecycle.test.ts tests/unit/world-setup.test.ts docs/PROJECT_ROADMAP.md && git commit -m "feat: add adjustable life-cycle and natural ageing".

### Task 6: Family and life-stage observation panel

**Files:**
- Create: src/ui/family-inspector.ts
- Modify: src/ui/agent-inspector.ts
- Modify: src/ui/app-shell.ts
- Modify: src/app/app.ts
- Modify: src/styles.css
- Test: tests/unit/family-inspector.test.ts

**Interfaces:**
- Produces: buildFamilyInspectorModel(agent, worldContext) and renderFamilyInspector(target, model).
- Consumes: existing Agent parent/child/partner/pregnancy fields, WorldState.households and Building.capacity.
- Does not modify simulation, relationship creation, pregnancy, food or lifecycle clocks.

- [x] **Step 1: Write failing tests** for real family-name resolution, deceased/missing relatives, life stages, living household occupancy, legacy shelter capacity and clamped pregnancy progress.
- [x] **Step 2: Confirm RED** — the new family-inspector module was missing; all previous 418 tests passed.
- [x] **Step 3: Build a read-only family model** that resolves IDs to display names and never invents relationships or displays internal IDs.
- [x] **Step 4: Add the compact LIFE & FAMILY section** to the selected-inhabitant inspector: life stage/age, partner, parents, children, household occupancy/shelter state and pregnancy/co-parent/progress when present.
- [x] **Step 5: Reuse the existing inspector refresh cadence** and current WorldState references; no new timer, simulation pass or background service.
- [x] **Step 6: Rename user-facing People/Villager labels to Inhabitants** where they refer to the map species, while retaining internal IDs and model terminology.
- [x] **Step 7: Run full tests, type-check and production build**, then inspect the merged Pages deployment. PR validation passed 55 files / 423 tests; main CI and GitHub Pages deployment for v0.1.32 succeeded.
- [x] **Step 8: Commit** — family panel, copy and documentation merged as main commit 10004a83c45dc8ced33e9f0a9a7bc5b383b6ed8b.


### Task 7: Settlement life-stage and pregnancy overview

**Files:**
- Modify: src/ui/workforce-dashboard.ts
- Modify: src/ui/workforce-dashboard-view.ts
- Modify: src/styles.css
- Test: tests/unit/workforce-dashboard.test.ts

**Interfaces:**
- Adds lifeStages: LifeStageMetric[] and pregnantCount to WorkforceDashboardModel.
- Counts are derived from the current living-agent list; no new saved state or timer.

- [x] **Step 1: Write failing tests** for all five life stages, percentages based on living population, exclusion of dead inhabitants and active pregnancy counts.
- [x] **Step 2: Confirm RED** — two new assertions failed while the previous 422 tests passed.
- [x] **Step 3: Calculate life-stage counts and pregnancies** in the existing workforce dashboard model, using getLifeStage and current Agent.pregnancy values.
- [x] **Step 4: Render the compact LIFE STAGES section** with count/percentage progress bars and an ACTIVE PREGNANCIES count.
- [x] **Step 5: Run tests, type-check and build** — 55 test files / 424 tests passed; TypeScript type-check and Vite production build passed on the feature branch.
- [ ] **Step 6: Release and verify GitHub Pages** as the next app version.


## Verification

- Focused lifecycle/relationship/save tests, npm run typecheck, full npm test and npm run build.
- Simulate at 0.5×, 1×, 2× and 4× and prove only lifecycle progression changes.
- Test save/reload during relationship formation, pregnancy, birth and caregiving.


## Persistent data interfaces pinned for implementation

The following shapes are part of this plan so the migration and runtime tasks share one contract:

- LifeCycleRate is exactly 0.5 | 1 | 2 | 4. WorldState.lifeCycleRate defaults to 1.
- LifeStage is exactly "infant" | "child" | "adolescent" | "adult" | "elder"; getLifeStage derives it from fractional Agent.ageYears using boundaries 2, 12, 18 and 65.
- ReproductiveProfile is exactly "gestational" | "fertilising" | "none". It is internal simulation data and must not appear in person sprites, role visuals or ordinary workforce dashboards. Starter profiles are seeded; legacy profiles are derived deterministically from the world seed and agent ID.
- Pregnancy is { partnerId: string; conceivedAtTick: number; progressYears: number }. At the default 1× rate, gestation completes at 0.75 progress-years. Changing the lifecycle rate changes progress only on subsequent simulation ticks.
- SocialRelationship is { id: string; firstAgentId: string; secondAgentId: string; kind: "partner"; strength: number; formedAtTick: number; lastContactTick: number }. Pair ordering is stable and strength is bounded 0–100.
- Household is { id: string; memberIds: string[]; guardianIds: string[]; homeBuildingId: string | null }. Membership IDs must refer to existing agents; a dead adult may remain in family history but is removed from guardian eligibility.
- Agent family fields are parentIds: string[], childIds: string[], partnerId: string | null, householdId: string | null, pregnancy: Pregnancy | null and reproductiveProfile: ReproductiveProfile.
- WorldState stores relationships: SocialRelationship[] and households: Household[].
- Building gains a persisted capacity field. Legacy shelters migrate to capacity 5. Occupancy is calculated from living inhabitants whose homeId points to the building; it is not a second independently maintained count.

Save-version rule: root ecology is schema v10. This family/lifecycle stage starts from v10 and raises WORLD_SAVE_VERSION to 11. The migration tests must cover v9 -> v10 -> v11 and direct loading of old IndexedDB/JSON saves.
