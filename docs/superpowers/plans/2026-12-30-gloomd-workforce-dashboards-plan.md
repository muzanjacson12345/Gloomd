# GLOOMD Workforce and Farm Dashboards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Replace text-heavy workforce/farm summaries with visual dashboards showing occupation share, farmer health, needs and crop/soil progress.

**Architecture:** Calculate immutable dashboard view models from authoritative Agent, FarmPlot and WorldState values, then render those models into the existing People and Selection drawer views. Do not redesign the shell or duplicate simulation state.

**Tech Stack:** TypeScript 7.0.2, native DOM/CSS, semantic HTML progress elements, Vitest.

**Spec:** docs/superpowers/specs/2026-12-30-gloomd-world-art-ecology-families-design.md

## Global Constraints

- Keep the existing map-first drawer, People/Selection views and compact wide-screen layout.
- Dashboard data is derived from living agents and actual farm plots only.
- Dead inhabitants do not count toward workforce percentages or condition summaries.
- Colour is never the only status signal; provide readable labels/values and accessible progress semantics.
- UI is read-only and must not mutate simulation state.
- No UI framework or external chart dependency.

## Review Focus

1. Empty population must not produce NaN percentages or divide-by-zero — test zero living agents.
2. Dead villagers and changing occupations must immediately leave/recompute the correct totals — test role changes/deaths.
3. Rounded occupation percentages must remain coherent when counts do not divide evenly — test 1, 3, 7 and 12 people.
4. Missing farm plots or zero seed bank must render stable empty states — test empty/legacy world data.
5. Numeric conditions at thresholds and out-of-range legacy values must map to correct semantic bands — test boundary and clamped values.

---

### Task 1: Dashboard calculation models

**Files:**
- Create: src/ui/workforce-dashboard.ts
- Create: src/ui/condition-metrics.ts
- Test: tests/unit/workforce-dashboard.test.ts
- Test: tests/unit/condition-metrics.test.ts

**Interfaces:**
- Produces: buildWorkforceDashboard(agents: readonly Agent[], farmPlots: readonly FarmPlot[], farmSeedBank: number): WorkforceDashboardModel.
- Produces: getNeedCondition(need: "health" | "hunger" | "thirst" | "energy", value: number): ConditionLevel.
- WorkforceDashboardModel includes living count, occupation counts/percentages, overall condition counts, farmer count/percentage/condition counts, activity counts and farm-stage counts.
- Consumes: Agent, AgentRole, FarmPlot and FarmPlotStage from src/core/types.ts.

- [ ] **Step 1: Write failing calculation tests** for living/dead filtering, role distribution, farmer share, empty populations, farm-stage totals and health/hunger/thirst/energy threshold boundaries.
- [ ] **Step 2: Run focused tests** — npm test -- tests/unit/workforce-dashboard.test.ts tests/unit/condition-metrics.test.ts. Expected: FAIL because the modules do not exist.
- [ ] **Step 3: Implement pure view-model functions.** Use living people as denominator; percentages are rounded for display while raw counts remain exact. Health bands use 70/40 boundaries; hunger/thirst use 35/65; energy uses 65/30.
- [ ] **Step 4: Run focused tests** — same command. Expected: PASS, including zero-population and non-finite input cases.
- [ ] **Step 5: Commit** — git add src/ui/workforce-dashboard.ts src/ui/condition-metrics.ts tests/unit/workforce-dashboard.test.ts tests/unit/condition-metrics.test.ts && git commit -m "feat: calculate visual workforce dashboard metrics".

### Task 2: People and farmer dashboards

**Files:**
- Modify: src/ui/app-shell.ts
- Modify: src/ui/agent-activity.ts
- Create: src/ui/workforce-dashboard-view.ts
- Modify: src/styles.css
- Modify: src/app/app.ts
- Test: tests/unit/workforce-dashboard-view.test.ts
- Test: tests/unit/agent-activity.test.ts

**Interfaces:**
- Produces: renderWorkforceDashboard(target: HTMLElement, model: WorkforceDashboardModel): void.
- Consumes: buildWorkforceDashboard and existing renderAgentActivity refresh path.
- Produces: an AppShell.workforceDashboard element inside the existing People drawer panel.

- [ ] **Step 1: Write failing DOM tests** for occupation bars with headcount/percent, farmer summary with health distribution, current activity totals and empty-state copy.
- [ ] **Step 2: Run focused test** — npm test -- tests/unit/workforce-dashboard-view.test.ts. Expected: FAIL because the view module and target do not exist.
- [ ] **Step 3: Add a compact workforce dashboard mount point** to the People view without moving the activity list or changing drawer navigation.
- [ ] **Step 4: Implement semantic progress bars** with accessible labels and explicit values; show farmer share, condition bands, tasks and farm-stage totals. Text labels must accompany colours.
- [ ] **Step 5: Pass current FarmPlot and seed-bank state from app.ts** into the People dashboard refresh. Reuse the existing activity refresh cadence; do not add a second polling loop.
- [ ] **Step 6: Run tests** — npm test -- tests/unit/workforce-dashboard-view.test.ts tests/unit/agent-activity.test.ts tests/unit/interface-navigation.test.ts. Expected: PASS and existing navigation remains unchanged.
- [ ] **Step 7: Commit** — git add src/ui/app-shell.ts src/ui/agent-activity.ts src/ui/workforce-dashboard-view.ts src/styles.css src/app/app.ts tests/unit/workforce-dashboard-view.test.ts tests/unit/agent-activity.test.ts && git commit -m "feat: show visual occupation and farmer dashboards".

### Task 3: Visual farm and selected-person condition panels

**Files:**
- Modify: src/ui/world-inspector.ts
- Modify: src/ui/agent-inspector.ts
- Modify: src/ui/app-shell.ts
- Modify: src/styles.css
- Test: tests/unit/world-inspector.test.ts
- Test: tests/unit/agent-inspector.test.ts

**Interfaces:**
- Consumes: getNeedCondition and actual selected Agent, FarmPlot and WorldState.
- Produces: visual metric groups for crop growth, soil moisture, fertility, drought and expected yield; selected-person condition bars use the same semantic thresholds.

- [ ] **Step 1: Write failing DOM tests** for farm metric progress values, empty/ready/withered states and individual condition status labels.
- [ ] **Step 2: Run focused tests** — npm test -- tests/unit/world-inspector.test.ts tests/unit/agent-inspector.test.ts. Expected: FAIL for the new metric elements.
- [ ] **Step 3: Replace plain farm/condition rows with compact visual groups**, preserving coordinates, resource quantities, worksite reservation and other useful factual detail.
- [ ] **Step 4: Replace duplicate per-panel threshold logic** with getNeedCondition in selected-person and workforce views.
- [ ] **Step 5: Run focused and full tests** — npm test -- tests/unit/world-inspector.test.ts tests/unit/agent-inspector.test.ts && npm test. Expected: PASS.
- [ ] **Step 6: Commit** — git add src/ui/world-inspector.ts src/ui/agent-inspector.ts src/ui/app-shell.ts src/styles.css tests/unit/world-inspector.test.ts tests/unit/agent-inspector.test.ts && git commit -m "style: add visual farm and condition inspectors".

## Verification

- Focused dashboard tests, npm run typecheck, npm test and npm run build.
- Browser review: People view at 5, 12 and 30 population; farmer summary; selected person with healthy, strained and critical values; growing/ready/withered farm plots.
