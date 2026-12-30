# GLOOMD — balanced settlement work, family homes and map-first observation

**Date:** 2026-12-30  
**Repository:** muzanjacson12345/Gloomd  
**Baseline:** main at 344f1b8b4d31fdb8c74a13501db5c7bde96eaa53 (application version 0.1.35)  
**Save schema:** version 11  
**Status:** Proposed design — awaiting the project owner's approval before implementation planning.  
**Scope:** Simulation integration, building artwork and map observation. No gameplay code is changed by this document.

## 1. Intent

Gloomd should feel like a living settlement rather than a collection of coloured organisms whose labels often say IDLE. Healthy adult inhabitants should take useful work when useful work exists; they should respond to hunger, thirst and fatigue before work; families should actually share a home; and a completed shelter should be used by the people assigned to it. The map should remain the main attraction, with buildings that read clearly and information that appears when the observer asks for it.

The purpose is not to force every inhabitant to perform pointless activity. It is to remove avoidable idling, make the work and housing rules coherent, and make genuine downtime understandable. A person should not gather unlimited resources merely to look busy, nor should an exhausted person keep working. When the settlement has no useful reachable work and its reserves are adequate, a short pause is honest; an idle state while an actionable task exists is not.

## 2. User-confirmed direction

The project owner selected these four directions:

1. **Balanced work:** prioritise real settlement needs and productive tasks, without forcing endless gathering or overstocking.
2. **Family-first housing:** partners and their dependent children should share a household home; inhabitants should sleep at their assigned home.
3. **Clear roof and front facade:** retain varied house styles, but separate roof, walls, door and windows so that the building reads clearly at settlement zoom.
4. **Map-first interface:** keep the map dominant, remove noisy floating activity labels, and reveal concise object information after a deliberate hover.

These decisions govern the design below. Engineering choices not specified by the owner are identified as implementation calls.

## 3. Current implementation and confirmed findings

The source was reviewed on main at the baseline above.

### 3.1 Work and idle states

- The simulation already has real work loops for food, fish, wood, stone, farming, hauling, building and exploration.
- Workforce review runs every 30 world ticks. It uses a settlement work plan, worksite reservations, role tenure and unique-target work-order matching.
- A worker with no assigned work falls through the flexible-work path: it tries useful material or food work, helps an existing farm, and then attempts a bounded scouting trip.
- Scouting is limited by a population-scaled cap. When all outbound slots are full, the fallback can set the agent's goal to wait. Thus an adult can be labelled IDLE even though the wider settlement still has people and activity; the person simply has no assigned worksite or scout slot.
- Material demand is currently based mainly on total population rather than the exact remaining housing need. This can create unnecessary collection or poor alignment between the number of planned shelters and the number of people still unhoused.
- The map renderer displays every visible inhabitant's activity label at close zoom when the visible population is small enough. This is why the screenshot shows many IDLE labels over the settlement.

### 3.2 Rest, homes and households

- Energy is currently recovered through the rest goal. Rest begins when energy is at or below 20 and continues until the recovery target of 65.
- The current shelter-rest search chooses an adjacent tile beside any completed shelter. It does not require the shelter to match the inhabitant's homeId. The simulation therefore has no reliable concept of sleeping at one's assigned family home.
- Completing a shelter assigns homeId to the builder, but does not set the household's homeBuildingId or assign the builder's partner and dependent children to that shelter.
- Household creation currently merges entire existing household records when two partnered adults came from different households. This can accidentally combine parents and siblings with a new couple instead of creating a household for the couple and their dependants.
- The family and reproduction foundations already exist: relationships, household records, reproductive profiles, pregnancy, birth, ageing, guardian references and a family inspector are implemented.
- Conception is intentionally conditional: eligible adult partners need adequate health, a shared completed household home with spare capacity, at least two days of food cover, no active pregnancy or birth cooldown, and population below the cap. Eligible pairs are considered once per simulated day with the existing deterministic 5% chance. Gestation is 0.75 simulated years, approximately 90 simulated days at the normal lifecycle rate.
- Because completed homes are not linked back to households, the housing requirement can block conception even when a builder has a visible completed shelter. Relationship formation still requires repeated real, visible encounters; this design does not auto-pair adults or change attraction/conception probability. The slow daily chance and long gestation also mean births should not be expected during a short experiment.

### 3.3 Buildings and object information

- Buildings are drawn by the Canvas 2D renderer, not as HTML elements. Each sprite already uses a saved canvas state and a one-tile clipping path.
- The screenshot's remaining building problem is visual geometry: the roof, eaves and wall/facade compete for the same vertical space, so the front of the house is hard to read. This is not primarily a CSS overflow problem.
- The world inspector already exposes useful farm data: growth percentage, crop stage, soil moisture, soil fertility, expected harvest and worksite reservation. The selected-object inspector is click-driven; there is no delayed hover inspection yet.

### 3.4 Existing UI foundation

- Gloomd already has a full-window map, a compact navigation rail, a contextual drawer, selection, layers, a minimap, activity summaries and object inspectors.
- The design should refine these systems rather than replace them with a dashboard-first layout or a new rendering framework.

## 4. Approaches considered

### A. Workforce: fixed roster versus demand-driven work cycle

**Fixed roster:** allocate a fixed number of people to each job and raise the number of explorers. This is easy to understand but can leave workers assigned to jobs with no available target, and it can encourage overproduction.

**Demand-driven work cycle — selected:** retain the current work planner and unique worksite reservations, but make housing demand capacity-aware, let unassigned adults use spare reachable exploration opportunities, and only report no-work when no useful safe task is available. Existing food/farm/material/building priorities remain authoritative. This is selected because Gloomd already has the foundations; the defect is the gaps between them, not the absence of a job system.

### B. Housing: individual, nearest shelter or family-first

**Individual housing:** each person has a separate home. This is simple but does not represent family life.

**Nearest shelter:** anyone may rest at the closest completed building. This is convenient but can put partners and children in different homes and ignores household capacity.

**Family-first housing — selected:** partners and dependants share one completed household home; personal home assignments agree with the household's shared home. Capacity is enforced. Adult partners who leave their former household do not take the entire former household with them. This is selected because it matches the user's family and reproduction goals.

### C. Buildings: small visual adjustment or facade redesign

**Minor adjustment:** shrink the current roof a little. This is low-risk but leaves the front plane difficult to read.

**Clear facade geometry — selected:** keep the current illustrated shelter variants and Canvas renderer, but define distinct roof, eaves, front wall, door and window regions at close zoom. Keep a simplified coherent silhouette at lower zoom. This is selected because it fixes the observed problem without introducing image assets or a new renderer.

### D. Object information: click-only inspector, canvas labels or delayed DOM tooltip

**Click-only inspector:** keep all detail in the side drawer. This hides information until a click and makes repeated field checks slow.

**Always-on map labels:** put percentages and status text over objects. This would recreate the map clutter visible in the screenshot.

**Delayed DOM tooltip — selected:** after approximately 550 ms over a supported object, show a small pointer-following summary outside the canvas, using the existing world data and inspector rules. Clicking still opens the full inspector. This gives quick information without filling the map with permanent labels.

## 5. Goals

1. No healthy adult who is eligible for workforce review should remain in a generic wait state while a suitable, reachable and unreserved priority task exists. Respect the existing 90-tick minimum role tenure and keep agents with valid active reservations on their current task.
2. Food and material work must stop at meaningful settlement reserve targets; busywork and infinite stockpiles are not acceptable.
3. Urgent hunger and thirst remain ahead of ordinary work. Energy recovery begins at the existing threshold and continues to the existing recovery target.
4. Partners and their dependent children should have a coherent shared household home, and every assigned home must be a completed shelter within capacity.
5. Inhabitants should recover at their assigned home when they have one, with a clear distinction between sleeping at home and resting outdoors.
6. Reproduction should work when all real eligibility conditions are satisfied, and the inspector should make unmet conditions understandable.
7. Shelter artwork should have a readable front facade and must remain within its own tile.
8. The map should no longer be covered with IDLE labels. Object summaries should appear only when the pointer deliberately rests over an object.
9. Keep the existing local-first, deterministic, lightweight browser simulation and save system.

## 6. Non-goals and anti-goals

- Do not make every inhabitant gather indefinitely just to eliminate the word IDLE.
- Do not allow food, wood or stone to accumulate without a real reserve, project or storage need.
- Do not lower NPC pathfinding quality, movement continuity or work-order correctness to improve performance.
- Do not make exhausted inhabitants work, or make children perform adult jobs.
- Do not force every partnership to produce a child; preserve the existing health, food, housing, age, cooldown and population conditions.
- Do not create unlimited population growth or silently exceed shelter capacity.
- Do not replace the current map-first layout with a dashboard-first RTS interface.
- Do not add 3D graphics, external image downloads, game-engine dependencies, paid APIs, cloud simulation or background/offline world progression.
- Do not fix the house appearance by removing tile clipping or allowing buildings to paint over neighbouring tiles.

## 7. Design details

### 7.1 Balanced productive work

The work cycle remains demand-driven and reservation-based.

**Priority order**

1. Resolve urgent thirst and hunger using existing real water and food sources.
2. Continue a valid reserved task or finish an active construction project, unless a survival need interrupts it.
3. Deliver carried food and materials to the stockpile when storage has room.
4. Fill a real food deficit using reachable wild food, fish, roots or farm work.
5. Maintain existing farms and prepare/plant new fields only when seed, soil and food demand justify the work.
6. Gather wood and stone only for the remaining planned shelter demand or another real project.
7. Assign spare adults to bounded exploration while reachable unmapped frontiers exist and higher-priority work is covered.
8. Use existing household care and knowledge-sharing opportunities when relevant. Do not create decorative tasks that consume no useful world action.

The work planner must calculate shelter demand by packing pending housing groups into real free capacity: each family household is one group that must fit together, while each unpartnered resident without a home is a one-person group. Existing housemates from other households count toward occupancy but do not merge into the family group. Use effective shelter capacity, funded stock, material already carried by workers and active construction. Do not use total population alone as a proxy for the exact number of houses still needed. Food remains bounded by the existing per-capita reserve and stockpile capacity.

Worksite claims remain exclusive. Two farmers must not be assigned to the same plot, and two workers must not be given the same finite resource patch. If an assignment becomes invalid, release it and find another reachable task.

The scout limit may expand when the settlement has surplus adults and no higher-priority work, but it remains population-bounded. Exploration should not take workers away from urgent food, building or farm shortages. If all reachable ground is mapped and all useful reserves are satisfied, the simulation may show a genuine no-work state rather than inventing jobs.

**Meaning of waiting**

- “Waiting for crops” is a crop-cycle state, not generic idling.
- “Sleeping” is recovery at a person's assigned home.
- “Resting outdoors” is recovery for a person without an accessible assigned home.
- “No reachable work” is a legitimate fallback only after the work planner has checked current tasks, reservations, reserves and reachable exploration.

The activity dashboard should distinguish working, travelling, survival needs, sleeping/resting, dependent and genuinely unassigned inhabitants. The selected-person inspector should explain the immediate reason when someone has no reserved worksite.

### 7.2 Family-first household homes

The existing fields remain the source of truth:
- Agent.homeId identifies the completed shelter assigned to that inhabitant.
- Household.homeBuildingId identifies the shared home for that household.
- Household.memberIds and guardianIds describe the family group.
- Building.capacity determines how many living residents may occupy the shelter; legacy shelters use the existing default capacity of five.

**Housing allocation before construction**
- Before funding or starting a new shelter, search completed shelters for enough genuinely free capacity for the whole unassigned housing group.
- Prefer the shelter with the shortest walkable approach; use stable building ID as a tie-break. Count every living resident already assigned to that shelter.
- A building may host more than one household as housemates, but each household's memberIds and guardianIds remain separate. Every member of one family household must still share that household's homeBuildingId.
- Start a new shelter only when no completed shelter can accommodate the entire group. Do not split a family across buildings merely to consume leftover spaces.

**When a shelter is completed**
- Set the builder's homeId to the completed shelter.
- If the builder belongs to a household, set that household's homeBuildingId and assign the living household members to the same home, provided the whole group fits within capacity.
- If the builder has no household, the completed shelter remains that person's individual home; do not group unrelated single residents into a family household merely to fill empty capacity.
- A shelter may house several residents or separate households as housemates up to its capacity. Sharing a building must never merge household membership or family links. Each family household still needs all of its own members assigned to the same shared home.
- If a household cannot fit in the available shelter, leave its shared home unresolved and keep it as a real housing need for the work planner.

**When a partnership forms**
- Create a household for the new couple and their dependent children.
- Move the partners out of their prior household memberships without absorbing the partners' parents, siblings or other unrelated members. Move with them only the living dependent children who belong to either partner's former household and for whom that partner is a guardian; other members stay with the former household.
- Preserve biological parent/child links and living guardian links even when household membership changes. A living co-parent may remain a guardian without becoming a member of the new couple's household.
- A completed home may be reused when it has enough free capacity for the whole new household without evicting or changing the assignments of existing residents. If both partners have separate one-person homes, prefer the option that fits the whole household and leaves the most capacity; use a stable building-ID tie-break and release any now-empty former home for reuse. If neither home has enough room, the couple remains unhoused together and the housing planner creates a real new shelter need.
- Unpartnered residents may share physical shelter capacity as housemates, but their household records remain separate. A couple's Household.homeBuildingId points to the shelter shared by that couple and its dependants.
- When both partners share a completed home, Household.homeBuildingId must point to that building.

**Existing saves**
A deterministic, idempotent housing-reconciliation pass should repair clear missing links in already-saved worlds. If a household has no homeBuildingId but its members clearly share one completed shelter and fit within capacity, restore the household reference. If a household has a single suitable existing shelter occupied by one of its members and enough free capacity for the household, assign the remaining household members. Do not guess when members occupy conflicting homes or when another household would be displaced; leave the home unresolved and let the normal housing system build or assign a safe home. Do not auto-split ambiguous legacy household memberships during this repair pass; preserve their recorded family history and only apply the corrected household-boundary rules to new partnerships.

### 7.3 Sleeping at home and recovery

Keep the established energy thresholds: recovery starts at 20 or below and continues until 65. Do not alter ordinary need rates as part of this change.

- An inhabitant with a valid homeId should pathfind to a walkable tile adjacent to that exact completed shelter.
- At home, use an explicit sleeping activity so the roster and inspector can say “Sleeping at home”, not merely “Idle” or “Resting”. Add a sleep goal to AgentGoal and update every exhaustive goal label, activity label, goal-colour and activity-colour table, along with scout eligibility and relevant tests. Existing saves already persist currentGoal as a string, so this alone does not require a save-version bump.
- Sleeping recovers energy at the current sheltered rate.
- An inhabitant with no valid or reachable assigned home may rest outdoors at the current slower rate.
- Do not send someone to a stranger's shelter just because it is closer.
- The selected-person inspector and building tooltip should show the assigned home and living/sleeping occupancy. Avoid permanent floating sleep labels on the map.

### 7.4 Reproduction and family feedback

Keep the existing reproduction rules initially rather than increasing birth probability blindly:
- daily deterministic conception review and existing 5% eligible-pair chance;
- eligible reproductive ages and compatible private reproductive profiles;
- mutual partnership and close-relative exclusion;
- health at or above the current eligibility threshold;
- stable food cover, available shelter capacity, no active pregnancy/cooldown and population below the cap;
- approximately 90 simulated days of gestation at the default lifecycle rate.

The family inspector should show a concise readiness state and the first real blocking reason, such as no partner, no shared completed home, home full, food reserve too low, health below threshold, cooldown active or population limit reached. Implement one shared conception-eligibility function and use it from both tryConceive and the inspector model so the displayed blocker can never drift from the simulation rule. It must not expose private reproductive-profile labels as visible identity.

A successful conception sets one pregnancy record. A successful birth creates one child with both parents, inherited traits, guardian/household membership and the household home. Births must remain one-time events across save/load. Children remain dependants and are not assigned ordinary adult work.

### 7.5 Clear roof and front facade

Keep the current Canvas 2D renderer, illustrated materials and deterministic building variants.

At close zoom, the building should read in clear layers:
1. ground shadow/foundation;
2. rear roof mass and ridge;
3. narrow eaves/fascia that define the roof edge without covering the front wall;
4. front wall and side plane;
5. door and one or two windows placed wholly on the visible facade;
6. restrained material highlights.

The main roof should occupy the upper part of the tile. The wall/facade should occupy the lower part. Door and window positions must not collide with the front eaves. Roundhouse and longhouse variants may retain different silhouettes, but both must obey the same visual separation.

At medium and low zoom, simplify detail while preserving the same roof/front-wall read. Construction art should still show a recognisable frame and progress. Every zoom tier must retain the existing one-tile clip and save/restore scope. Art must not change building collision, pathfinding footprint or world state.

### 7.6 Map-first interface and delayed hover summaries

The map remains the dominant surface. Keep the current navigation rail, HUD, drawer, minimap and playback controls.

**Reduce map clutter**
- Remove automatic activity text over every inhabitant at close zoom.
- Keep labels for selected inhabitants or an explicitly focused inspection target only.
- Retain task colours/optional observation overlays as the map's secondary activity cue.
- Keep full task, reason and need information in the drawer and Inhabitants list.
- Do not leave an empty Selected Details panel open when there is no selected item. The drawer should open for an actual selection or when the user explicitly chooses a view.

**Delayed tooltip**
- Start hover inspection only when the pointer is not dragging or drawing a selection rectangle.
- Wait approximately 550 ms before showing a tooltip.
- Moving onto another object, leaving the map, beginning a drag, changing selection mode or hiding the UI cancels the pending tooltip.
- Position the tooltip just above/right of the pointer where possible and clamp it inside the viewport.
- The tooltip is a lightweight DOM overlay with pointer-events disabled; it must not intercept map input.
- Refresh an open tooltip from current world data at the existing low UI refresh cadence, not every animation frame.

Supported summaries:
- **Farm:** crop stage/type, growth percentage, soil moisture, soil fertility, expected harvest, assigned worker/reservation and drought condition.
- **Building:** complete/construction status, construction percentage, builder, living occupancy/capacity and sleeping residents.
- **Resource:** remaining quantity, harvestability, depleted/recovery status, next recovery where supported and current worker reservation.
- **Stockpile:** stored food/fish/wood/stone against capacity and any relevant expiry information.

The tooltip must use the same authoritative calculations as the click inspector. A click continues to open the full detailed inspector; hover is only a concise preview. Empty terrain should not produce a large tooltip.

Illustrative map hierarchy:

    [compact navigation rail]       [full-screen world map]       [minimap]
    [small event summary]             [delayed hover card]
                                      [compact playback controls]

Example hover card:

    FARM PLOT · GROWING
    GROWTH  68%   [progress]
    MOISTURE 72%   FERTILITY 84%
    CROP: GRAIN · HARVEST: 6 FOOD

The values above are a layout example only; the tooltip must display the selected object's actual values.

### 7.7 Performance and compatibility

- Continue using the existing Canvas 2D map and local DOM interface; no new runtime dependencies.
- Hit-test only the tile/object under the pointer. Do not scan the whole world on every pointer event.
- The hover timer exists only while the pointer is over the map; it is cleared on pointer leave and detach.
- Tooltip refresh is limited to the current HUD cadence while a tooltip is visible.
- Preserve 30 FPS render throttling, cached terrain, camera motion, continuous inhabitant movement, selection, overlays and minimap behaviour.
- Do not add a new persistent state field unless implementation proves one is necessary. Prefer deriving tooltip and household readiness data from existing world state. If no new persistent fields are introduced, keep save schema version 11. Any added persistent field requires an explicit migration and round-trip tests.

## 8. Implementation work packages and order

These packages are connected but independently testable. The implementation plan should separate them into focused tasks.

1. **Household/home invariants:** household formation, membership separation, capacity-aware home reconciliation, completed-shelter assignment and repair of unambiguous existing saves.
2. **Sleep and family feedback:** assigned-home sleep routing, explicit sleeping activity, occupancy/readiness summaries and reproduction-blocker reporting.
3. **Balanced work cycle:** capacity-aware housing material targets, task fallback when scout slots are full, idle-reason reporting and no-overstock safeguards.
4. **Building facade pass:** close-zoom roof/wall separation, coherent zoom tiers and regression tests for clipping and door/window placement.
5. **Map-first observation:** remove automatic labels, implement delayed hover hit-testing and tooltip models/rendering, retain click-to-inspect behaviour.

Each package must use test-first development: write a focused regression test, run it and observe the intended failure, implement the smallest change, rerun the focused test, then run the full suite. Do not merge or publish a partially verified package as a completed release.

## 9. Acceptance criteria

### Work and productivity
- When an adult is healthy and has a suitable reachable unreserved task, the work planner assigns or continues that task instead of leaving the agent in generic wait.
- When food/material reserves are met, workers do not continue gathering beyond the target.
- Farm plots and finite resources retain exclusive reservations.
- Active scout count remains bounded and increases only when spare workers and unmapped reachable frontiers justify it.
- No-work states have a real reason; no decorative or infinite task is introduced.
- Rest begins only at the existing energy threshold and continues to the existing recovery target.

### Homes, sleep and reproduction
- A household is assigned to an existing completed shelter with enough free capacity before new construction is funded; a family group is never split to fill leftover spaces.
- Completing a shelter assigns its builder and eligible household members to that shared completed home within capacity, and sets Household.homeBuildingId.
- Household occupancy never exceeds Building.capacity.
- Creating a couple household does not absorb their former parents' or siblings' memberships; family links remain intact.
- A household with one unambiguous existing completed home is repaired after loading an older save.
- An inhabitant with a home rests beside that exact assigned shelter and is shown as sleeping there; an unhoused inhabitant may rest outdoors.
- A compatible, healthy, partnered couple with sufficient food and a shared home with space can conceive and give birth through the existing deterministic lifecycle.
- Reproduction blockers are visible and accurate; ineligible couples do not conceive.
- Saving/reloading during a relationship, pregnancy, home assignment or birth does not duplicate or lose family state.

### Buildings and interface
- Roof and front facade read as separate layers at close zoom; doors and windows remain visible and correctly positioned.
- No building paints outside its tile at any zoom; neighbouring buildings remain independent.
- At close zoom, unselected inhabitants do not all display floating activity text.
- Hovering a farm/building/resource for approximately 550 ms displays a concise summary; moving away, dragging or changing selection cancels it.
- Tooltip values match the click inspector and update when the world changes.
- Click selection, pan, zoom, rectangle selection, overlays, minimap and touch-compatible input continue to work.

### Verification
- Focused tests cover home assignment, household splitting, capacity, sleeping, work fallback, material reserve limits, tooltip timing/cancellation and building geometry. Add an exhaustive-goal test or compile-time check so the new sleep goal cannot be omitted from a UI label or colour map.
- Existing family, lifecycle, work-order, simulation, save migration, renderer and map-input tests remain green.
- Run the full test suite, TypeScript type-check and production build before any release.
- Test several deterministic seeds, including a settlement with scarce food, a healthy well-supplied settlement, crowded households, a full shelter, a world with no remaining frontier, and saves created before this design.

## 10. Constraints and implementation calls

- **Platform:** continue with the existing TypeScript/Vite application and Canvas 2D renderer.
- **Dependencies:** add none.
- **Simulation authority:** world state remains authoritative; rendering and tooltips are read-only.
- **Determinism:** any new simulation decision must use the existing world-seeded deterministic randomness, not frame timing or unseeded visual randomness.
- **Save compatibility:** preserve schema version 11 unless new persistent data is demonstrably required.
- **Rest rule:** preserve 20-to-65 energy thresholds.
- **Reproduction tuning:** preserve the current 5% daily eligible-pair chance and 0.75-year gestation for the first pass; evaluate through long-run seeded simulation before changing balance.
- **Tooltip delay:** 550 ms is the initial UX value; implementation may make it a named constant but should not add a user setting in this pass.
- **No-work policy:** the builder may tune the precise surplus-scout cap using deterministic simulation tests, but must not remove the population bound or let exploration supersede urgent work.
- **Household policy:** default shelter capacity remains five. An implementation may improve the reconciliation algorithm, but may not exceed capacity or merge whole prior families into a newly formed couple household.

## 11. Approval gate

This document records the selected direction and the code findings. It is not permission to implement yet. After approval, create the implementation plan(s) from these work packages, then proceed test-first. The live main branch remains unchanged while this design is reviewed.
