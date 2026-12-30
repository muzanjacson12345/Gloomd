# Gloomd — staged living-world redesign

**Date:** 2026-12-30  
**Repository:** `muzanjacson12345/Gloomd`  
**Starting point:** `main` at `ec9f4e3e0725bee2c4b3d80408b0d1805c2b0531` (0.1.21)  
**Status:** Working direction selected by the user; implementation proceeds in small verified slices.

## Intent

Gloomd should feel like watching a small, self-directed society develop inside a believable landscape. The player observes rather than micromanages. Villagers should make understandable decisions, perform physical actions, react to real shortages, learn from experience and one another, and change the world through gathering, consumption, travel, farming and construction.

The current application contains several real systems, but its decision logic has accumulated tightly coupled rules. A villager's role, the settlement's demand, a resource target, and the action being performed can all influence one another. Local fixes to worker counts do not provide a reliable model of why a person chooses a task or when they should abandon it. This redesign separates those responsibilities and verifies behaviour over long simulated periods.

## Product goals

- Make the map the main screen: a full-window, top-down 2D world with smooth camera movement and compact, optional controls.
- Make villagers act continuously and purposefully. Their visible movement, carrying, working, resting and social actions must correspond to authoritative simulation state.
- Make work emerge from real demand: food consumption, water access, material requirements, crop states, available construction and reachable resources.
- Give each worker a concrete, reachable task. Claims must not oversubscribe a resource, farm plot, building project or other exclusive worksite.
- Keep urgent personal needs ahead of ordinary work. A villager can interrupt a task to survive and resume or release the task coherently.
- Make settlement behaviour understandable at a glance: show what a person is doing, where they are going, what they are carrying and why the settlement needs the work.
- Make resource lifecycles consequential. Harvesting, carrying, storing, eating, spoilage, regrowth, soil depletion and construction must change actual quantities.
- Let skill, experience, traits, knowledge and relationships influence behaviour without turning every villager into a permanent job label.
- Test whole-settlement behaviour over long runs, not just isolated helper functions.

## Non-goals and anti-goals

- No 3D conversion, heavy visual effects, dashboard-first interface or real-time strategy command layer.
- No decorative fake actions, fictional resource totals, instant teleporting, or activities that do not change world state.
- No permanent job assignment that forces people to idle when their specialty has no useful task.
- No mass population promises before performance has been measured on the user's modest PC.
- No paid API, paid database, AI subscription, credit-card requirement, cloud simulation server or external runtime asset dependency.
- No offline catch-up: simulation time advances only while the app is open and active.
- Do not replace dependable systems simply to make the code look new.

## Constraints

- Browser-based TypeScript application using Vite and native Canvas 2D.
- Static hosting on GitHub Pages; simulation runs locally in the browser.
- Keep existing seeded world generation, grid pathfinding, save/load foundations, camera and terrain-cache renderer unless tests or profiling show a concrete reason to replace them.
- Keep deterministic simulation outcomes for a given seed and sequence of actions.
- Preserve existing saves where possible; any breaking state-shape change requires an explicit save-version migration or a safe compatibility path.
- Keep CPU and memory bounded. Expensive planning should run at deliberate simulation intervals or only for affected agents; rendering should remain decoupled from simulation ticks.

## Approaches considered

### 1. Continue tuning role counts and individual conditions

This is the smallest change, but it preserves the same tangled decision system. It can reduce one symptom while creating another, and it does not explain why a villager chooses a particular job. It is not sufficient for the requested rebuild.

### 2. Replace the entire application at once

This offers a clean slate, but discards proven world-generation, pathfinding, persistence and rendering work. It would create unnecessary regression risk and delay improvements to actual villager behaviour. It is not the best use of the existing project.

### 3. Rebuild the simulation architecture in stages while retaining proven foundations — selected

Keep the dependable map, renderer, pathfinding, world generation and save infrastructure. Rework the simulation from its decision-making core outward. Each stage must deliver a playable, testable improvement before the next stage begins. This is the best balance of meaningful redesign, low hardware cost and regression safety.

## Target architecture

### 1. World state and ecology

World state remains authoritative. Terrain, resources, farms, stockpiles, buildings and inhabitants are changed only by simulation actions. Natural resources have finite quantities and explicit recovery rules. The ecology stage will make recovery and depletion depend more consistently on habitat, season, pressure and time.

### 2. Individual needs and priorities

Each inhabitant evaluates immediate survival first: thirst, hunger, unsafe exposure and exhaustion. Needs can interrupt ordinary work. Once safe, an inhabitant considers carrying goods to storage, existing commitments, useful settlement work, learning and exploration, social contact, and rest. An inhabitant should wait only when no reasonable action is available.

### 3. Settlement demand

A central demand snapshot describes what the settlement actually lacks. It counts resources in storage and in living inhabitants' inventories, considers population and real consumption, and accounts for funded projects, active projects, available farm work and current resource sites. It must not create demand for unlimited stockpiles or work that cannot be performed.

### 4. Work orders and coordination

The settlement turns demand into specific work orders. A work order identifies the action, target, outstanding quantity, priority and whether the target is exclusive. Assignments consider reachability, travel cost, current commitments, skills, traits and fairness. Exclusive targets receive one live claim. Claims are released when demand disappears, the target is exhausted, the route becomes invalid, the worker dies or a task is abandoned. A worker's occupation is descriptive of learned competence and recent work; it is not a command that overrides current conditions.

### 5. Action execution

Movement, gathering, delivery, eating, drinking, farming and building are separate authoritative actions with explicit preconditions. Resources change only when the worker reaches a valid target and performs the action. Events describe completed or consequential actions, not merely intentions. Work interruption and resumption must preserve carried goods and avoid duplicate spending.

### 6. Memory and social behaviour

Personal memory records observed and experienced events. Shared knowledge must be learned through actual contact, teaching, or settlement communication. Skills improve through doing and can be taught. Relationships, household behaviour, cooperation and later cultural systems should emerge from those mechanisms rather than arbitrary role labels or disconnected scripted events.

### 7. Observation and interface

The renderer remains a read-only view of the world. It must not decide simulation behaviour. Keep the map dominant; use zoom-dependent detail and restrained character/building art. The interface should expose useful current activity, destination, carried goods, needs, skills, settlement demand and important events through compact, optional panels and layers. A user should be able to understand a settlement without individually opening every villager.


## Interface redesign

The interface is a first-class rebuild track, not a cosmetic afterthought. The full-window map remains the dominant surface. The current shell has a full-screen canvas but arranges the status bar, map tools, layer stack, activity list, event feed, and inspector as separately positioned floating panels. This fragments attention and creates overlap pressure as more simulation information is added.

### Chosen layout direction

Keep the full-screen map and replace the collection of floating panels with a consistent map-first control system:

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ GLOOMD     DAY / SEASON      POPULATION      HOMES      STOCK     SAVE     │
│                                                                            │
│ [MAP]                                                        ┌───────────┐ │
│ [PEOPLE]        FULL-WINDOW WORLD MAP                         │ PEOPLE    │ │
│ [LAYERS]                                                        │ list,    │ │
│ [WORLD]         compact map markers, paths and people          │ filters  │ │
│ [SETTINGS]                                                      │          │ │
│                                                              │ selected  │ │
│                                                              │ person /  │ │
│                                                              │ world info│ │
│                                                              └───────────┘ │
│  small event ticker                                                       │
│                         [ PLAY ] [ 1× 2× 4× ]                              │
└────────────────────────────────────────────────────────────────────────────┘
```

- A slim top status strip shows only the most useful world state; secondary statistics live in the World drawer.
- A compact icon rail opens map, people, layers, world and settings views on demand.
- One contextual right-side drawer hosts People, selected villager/object and World information. It replaces competing activity and inspector panels.
- The People view prioritises current action, destination, carried goods, condition and occupation. It should make idle people and blocked tasks easy to notice.
- The Layers view groups geography, resources, people, buildings, farms, knowledge and observation overlays. Map visibility controls remain separate from interface visibility controls.
- The World view exposes settlement demand, population, resources, homes, farms and recent trends as they become available from authoritative simulation state.
- The Settings view holds display preferences, save/load/export/import and map presentation options.
- A compact event ticker surfaces meaningful events without permanently occupying a large corner.
- Playback controls remain reachable at the bottom, with clear pause and speed state.
- Cinematic mode hides the interface but leaves a clear restore affordance.

### Visual and interaction rules

- The map remains visible behind and around the controls; no fixed dashboard grid that shrinks it into a small central panel.
- Use compact icon buttons with tooltips and accessible labels. Do not replace every word with an ambiguous icon; important actions keep text labels in the open drawer.
- Use a restrained, readable type scale, stronger hierarchy, consistent spacing, high contrast and fewer decorative borders.
- Panels must not overlap each other or obscure selected agents and important map activity. On wide displays, the drawer may be wider but must not become a second dashboard.
- At medium widths, drawers overlay the map and can be dismissed. At narrow widths, controls become a bottom sheet or compact full-height drawer with touch-sized targets.
- Respect keyboard navigation, focus-visible states, reduced motion and existing persisted user preferences.
- Keep rendering on Canvas 2D and UI in native TypeScript/DOM/CSS. No new UI framework, heavy animation library or runtime network dependency.
- UI reads authoritative simulation state; it must not own or invent simulation rules.

### UI delivery order

1. Establish the new shell and single-drawer navigation without changing world simulation.
2. Move people, selected entity and world details into clear drawer views with consistent information hierarchy.
3. Reorganise map layers, settings, save controls and playback around the new navigation.
4. Validate widescreen, laptop, tablet and narrow-screen layouts, keyboard use and persisted preferences.
5. Once the new work-order system exists, connect the UI to actual task reasons, worksite claims and settlement shortages.


## Delivery stages

1. **Settlement brain:** consolidate demand calculation; make work allocation target-based and coordinated; separate learned occupation/skill from the task being performed; improve persistence, interruption, and release of work commitments.
2. **Survival and economy:** validate population-level food and water balance, carrying and storage, spoilage, finite materials, farm production, housing and construction over long runs.
3. **Individual life and social systems:** strengthen memory, communication, teaching, cooperation, households, ageing and population changes, with actions grounded in observed world state.
4. **World activity and exploration:** improve useful exploration, knowledge sharing, settlement growth and later migration or multiple settlements without duplicate scouts or impossible journeys.
5. **Observation and presentation:** implement the map-first single-drawer interface redesign in parallel with simulation work; connect people, work-order reasons, selected-agent inspection, map layers, world statistics and controls to authoritative state.
6. **Performance and release hardening:** profile larger maps and populations, reduce expensive repeated searches and redraws, validate persistence and offline behaviour, and run long-duration regression tests.

## First implementation slice

The first slice creates one authoritative settlement-work plan from real world quantities and actionable work. The existing workforce review will consume that plan instead of independently recalculating food, materials, farming and housing demand inside one large function. This is an architectural foundation, not a claim that the whole simulation is already fixed. The next slice will use the plan to produce and assign concrete work orders, rather than treating role counts as the primary coordination mechanism.

The first slice must preserve current player-facing behaviour where it is valid, remain deterministic, and add tests for stock already carried by inhabitants, unmet demand, limited worksite availability, funded building limits and role counts. Whole-settlement behaviour tests will expand as the work-order system is introduced.


**Delivered first slice (2026-12-30):** `src/core/work-planning.ts` now exposes `buildSettlementWorkPlan`, and adaptive workforce review consumes its shared food, material, farming and housing demand snapshot. The planner counts living inventories, caps work to actual input capacity, ignores depleted/expired work sites, and has dedicated unit tests. Role-based execution remains; target-based work orders and individual utility planning are still future steps.

## Success criteria

- No worker is assigned to a category with no unmet demand or actionable target, except a clearly bounded exploration/social fallback.
- Workers do not compete for the same exclusive worksite or spend the same materials twice.
- Useful assignments persist while valid and are released promptly when invalid or no longer needed.
- A villager's role label never causes an indefinite idle loop.
- Resource quantities, inventories, stockpiles, food freshness, needs, construction and event history remain consistent.
- Long-run tests demonstrate that shortages, abundance, local depletion and worker death lead to coherent re-planning.
- Rendering stays decoupled from world rules and meets the target frame budget on modest hardware.
