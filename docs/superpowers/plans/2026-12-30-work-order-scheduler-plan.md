# Gloomd Target-Based Work Order Scheduler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace role-count-first coordination with concrete, demand-backed work orders that assign reachable targets to suitable villagers without duplicate claims.

**Architecture:** Add a pure deterministic matching module that ranks agent-to-worksite candidates by urgency, skill, diligence, travel cost and continuity. The simulation remains responsible for generating reachable candidates and executing work. Assigned orders are transient and use the existing reservation system to protect exclusive targets; existing action functions consume the reservation so the change can be introduced without replacing movement or resource execution.

**Tech Stack:** TypeScript 7.0.2, Vitest 5.1.2, existing Vite 8.4.0 browser application. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-30-gloomd-rebuild-design.md`

## Global Constraints

- Survival needs and delivery of carried goods always outrank ordinary work.
- An order must represent real unmet settlement demand and an actionable target.
- One exclusive worksite can have at most one active worker claim.
- An agent can have at most one active ordinary work order.
- Assignments are deterministic for identical world state and candidate inputs.
- A useful order persists while its demand, target and route remain valid.
- Invalid, exhausted, expired, unreachable, completed or no-longer-needed orders are released promptly.
- Work orders are transient and rebuilt after load; do not add them to persistent save payloads.
- Keep existing pathfinding, movement interpolation, resource depletion, farming and building execution.
- Do not make occupation a hard constraint on useful work. Skills and learned roles inform suitability, but current needs and reachable tasks decide the action.
- Keep planning bounded to the existing periodic workforce review interval.

## Review Focus

- **Multiple agents want one patch:** only one receives the exclusive target; other workers receive another useful order or remain unassigned.
- **Critical needs interrupt a task:** the order claim is released or suspended coherently and the worker does not continue ordinary work while thirsty/starving/exhausted.
- **Target expires or depletes en route:** claim is removed and another task can be assigned without waiting for the next full job tenure.
- **Carried goods already satisfy reserve:** no new food/material work order is created for the satisfied resource.
- **Worker has no reachable target:** no assignment is produced even if the settlement has a global shortage.

---

### Task 1: Define the pure work-order matching model

**Files:**
- Create: `src/core/work-orders.ts`
- Create: `tests/unit/work-orders.test.ts`

**Interfaces:**
- `WorkOrderKind = "food" | "fish" | "wood" | "stone" | "farm"`
- `WorkOrderCandidate` includes `agentId`, `targetId`, `targetX`, `targetY`, `kind`, `goal`, `priority`, `requestedUnits`, `reason`, `distance`, `skill`, `diligence`, `roleAffinity`, and `continuity`.
- `AssignedWorkOrder` includes the candidate fields plus `score`.
- `assignWorkOrders(candidates: readonly WorkOrderCandidate[]): AssignedWorkOrder[]` returns at most one order per agent and one assignment per exclusive target.

- [x] **Step 1: Write failing tests** for:
  - one worker receives the highest-utility reachable task;
  - one target is never assigned to two workers;
  - one worker never receives two simultaneous orders;
  - higher urgency wins when utility otherwise ties;
  - skill and role affinity break comparable-priority ties;
  - travel distance penalises remote work;
  - continuity prevents unnecessary reassignment;
  - deterministic tie-breaking by agent and target ID;
  - invalid negative/non-finite values are clamped or rejected consistently.

- [x] **Step 2: Run** `npm test -- tests/unit/work-orders.test.ts`; the initial module was added and the focused tests now pass.

- [x] **Step 3: Implement** deterministic greedy matching in `src/core/work-orders.ts`. Sort all candidate pairs by descending score, then stable agent ID and target ID; accept a pair only when neither its agent nor exclusive target has already been used. Score must be a documented weighted sum with urgency dominant over small skill differences and distance penalised.

- [x] **Step 4: Run** `npm test -- tests/unit/work-orders.test.ts` (12 tests pass).

- [x] **Step 5: Commit** `feat: add deterministic work-order matching` (commit `cbcf2d2`).

### Task 2: Generate reachable work candidates from settlement demand

**Files:**
- Modify: `src/core/simulation.ts`
- Modify: `src/core/reservations.ts`
- Modify: `tests/unit/simulation.test.ts`
- Modify: `tests/unit/adaptive-jobs.test.ts`

**Interfaces:**
- Consumes: `buildSettlementWorkPlan(world, inputs)` and `assignWorkOrders(candidates)`.
- Produces: a private `createWorkOrderCandidates(world, availableAgents, plan)` helper in `simulation.ts`.
- Existing `WorkReservation` remains the authoritative exclusive claim; no duplicate persistent work-order array is added.

- [ ] **Step 1: Add regression tests** for candidate generation:
  - no food order when carried plus stored food meets the reserve;
  - no material order when the reserve is satisfied;
  - no order for depleted or expired resource nodes;
  - no duplicate order for a reserved target;
  - no order for a target outside the worker's known/reachable area;
  - farm candidates represent only actionable plot stages and valid preparation sites.

- [ ] **Step 2: Run targeted simulation tests** and confirm new assertions fail.

- [x] **Step 3: Build candidate pairs** from the settlement plan and existing pathfinding helpers. Include food/fish only when food deficit exists; wood/stone only when the relevant material deficit exists; farm candidates only when actionable. Candidate generation must reuse existing target/path checks and must not scan the entire map for each agent.

- [x] **Step 4: Score candidates** using actual skill level, diligence, current role affinity, route distance, current target continuity and order urgency. Do not assign a worker to a target it cannot reach.

- [x] **Step 5: Run targeted tests**:
  `npm test -- tests/unit/simulation.test.ts tests/unit/adaptive-jobs.test.ts tests/unit/work-orders.test.ts`.

- [ ] **Step 6: Commit** `feat: generate reachable settlement work orders`.


**Progress update (2026-12-30):** The pure deterministic matcher is implemented and tested. The first integration now creates reachable food, fish and material candidate pairs from the settlement demand plan, caps assignment counts, reserves each chosen resource target and passes the exact route into the existing action code. Competing workers are offered alternate patches when their nearest target is contested. Farm work and construction remain on the existing role/plot/project path for the next integration slice; full end-to-end work-order visibility is also still pending.


**Progress update (2026-12-30):** The matching model and first resource-order integration are implemented. The scheduler now creates reachable food/fish/wood/stone candidate pairs, scores them deterministically, applies demand-based staffing limits, claims exclusive targets and offers alternate patches to competing workers. The existing execution functions consume the assigned reservations, and reserved material work is prioritised over opportunistic fallback gathering. The new competing-patch regression and the full suite pass. Farm-plot order execution and construction scheduling remain open.

### Task 3: Apply assignments and execute claimed work

**Files:**
- Modify: `src/core/simulation.ts`
- Modify: `src/core/reservations.ts`
- Modify: `tests/unit/simulation.test.ts`
- Modify: `tests/unit/farming.test.ts`

- [ ] **Step 1: Add integration tests** proving that an assigned food/material/farm target is the target actually used by the agent, not a different nearest target.
- [ ] **Step 2: Add a reservation helper** that updates a worker's existing claim without releasing the claim being renewed, and records the matching goal consistently.
- [ ] **Step 3: Make reserved food and material target lookups authoritative** for the assigned worker while preserving current survival interruption and delivery priority.
- [ ] **Step 4: Make farm work prefer the worker's own assigned plot/site** before searching for other plots; other workers must not take it.
- [ ] **Step 5: Replace the role-count-first resource/farm allocation** in `reviewWorkforce` with the assigned work orders. Keep construction project ownership and existing builder execution stable in this task.
- [ ] **Step 6: Release assignments** when target is depleted/expired, demand is met, route becomes invalid, worker dies, work is interrupted by critical needs, or task completes.
- [ ] **Step 7: Run** `npm test -- tests/unit/simulation.test.ts tests/unit/adaptive-jobs.test.ts tests/unit/farming.test.ts tests/unit/work-orders.test.ts`.
- [ ] **Step 8: Commit** `refactor: execute target-based settlement work orders`.


**Progress update (2026-12-30):** Farm plots now participate in target-based matching alongside food, fish and materials. Candidates are created for harvest-ready, prepared, growing and withered plots; the scheduler claims a specific plot and the farmer prioritises that exact claim instead of silently switching to another field stage. A regression verifies that the assigned prepared field remains claimed. Construction project assignment remains on its existing project-owner path.

### Task 4: Expose current work reason to the interface

**Files:**
- Modify: `src/ui/agent-activity.ts`
- Modify: `src/ui/agent-inspector.ts`
- Modify: `src/ui/world-inspector.ts`
- Modify: `tests/unit/agent-activity.test.ts` (create if no existing activity test exists)

- [ ] **Step 1: Add tests** for displaying actual task, target, carried goods and concise reason without inventing data.
- [ ] **Step 2: Render active reservation/work target** in People and Selected views; show "no assigned task" distinctly from "resting", "exploring" and "waiting".
- [ ] **Step 3: Add settlement demand summary** to the World view using the authoritative `SettlementWorkPlan`; do not recalculate demand in UI.
- [ ] **Step 4: Ensure UI updates are throttled to simulation ticks and do not rebuild the entire people list every animation frame.**
- [ ] **Step 5: Run** `npm test`, `npm run typecheck`, and `npm run build`.
- [ ] **Step 6: Commit** `feat: show work orders and settlement needs`.


**Progress update (2026-12-30):** Active resource/farm reservations now retain a concise reason, priority and requested quantity. The People drawer and selected-villager inspector display the reason alongside current action, destination and inventory. Construction project reasons remain to be connected.


**Progress update (2026-12-30):** Long-run regression coverage now checks claim uniqueness, live resource/farm targets and non-negative inventories over 240 ticks. A separate regression confirms that satisfied food/material reserves do not create new gathering claims. The remaining major scheduler work is construction project assignment, broader long-run economy balancing and more complete UI observation of work reasons.

### Task 5: Long-run coordination regression

**Files:**
- Create: `tests/unit/work-order-simulation.test.ts`
- Modify: `docs/PROJECT_ROADMAP.md`

- [ ] **Step 1: Add seeded multi-day tests** with scarce food, a single fish patch, limited wood/stone, farm plots and competing villagers.
- [ ] **Step 2: Assert** no duplicate target claims, no resource overdraw, no persistent stale assignments, no role-induced idle loops and no new gathering once reserves are met.
- [ ] **Step 3: Run** the full test suite, typecheck and production build.
- [ ] **Step 4: Update roadmap** to distinguish work-order matching from later utility-driven personal decisions and construction scheduling.
- [ ] **Step 5: Commit** `test: verify long-run settlement work coordination`.
