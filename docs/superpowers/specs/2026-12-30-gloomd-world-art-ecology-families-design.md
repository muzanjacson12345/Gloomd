> **Current approved revision (2026-12-30):** Main baseline 10004a83c45dc8ced33e9f0a9a7bc5b383b6ed8b, application version 0.1.32 before this visual correction, save schema v11. This design is approved and implementation is underway. The inhabitant visual correction below supersedes the earlier humanoid silhouette wording.

# GLOOMD — world art, food ecology and family-life redesign

**Date:** 2026-12-30  
**Repository:** \`muzanjacson12345/Gloomd\`  
**Baseline:** \`main\` at \`31ed542ec16f959a4733c6a576980c6232744744\` (application version 0.1.29)  
**Save baseline:** \`WORLD_SAVE_VERSION = 9\`  
**Status:** Proposed design based on the user's completed redesign questionnaire; awaiting approval before implementation plans and gameplay-code changes.

## 1. Intent

GLOOMD should look and feel like a small, coherent living world. The map remains the main thing on screen, but the inhabitants, homes, plants and resources shown on it must look like they belong together. Information should be visual and useful at a glance, not a stack of plain text rows.

The simulation must also have meaningful pressure. Food should not appear faster than the population can consume it. Villagers should have to gather, farm, fish and sometimes dig for roots. Uprooting a root plant should remove that patch for a long recovery period. The population should have a real life cycle: inhabitants form relationships, become partners, have children when conditions allow, raise those children, grow old and eventually die.

The selected direction is a combined, staged rebuild: improve the world's appearance and observation dashboards while strengthening the underlying economy and life simulation in independent, verifiable slices. Retain the working map, save system, movement, pathfinding and local-first architecture.

## 2. User-confirmed direction

The following decisions came directly from the user's questionnaire:

- **Implementation approach:** Combined stages.
- **Overall art direction:** Modern flat illustrated style.
- **Villagers:** Minimal rounded organism/species tokens, with no human anatomy.
- **Houses and buildings:** Detailed but simple top-down building sprites.
- **Information panels:** Visual dashboards with percentages, health colours and progress bars.
- **Food scarcity:** Balanced but genuinely scarce.
- **Root gathering:** Uprooting destroys the patch; recovery is slow.
- **Reproduction:** Families, relationships, pregnancy, children and ageing.
- **Life-cycle pace:** Adjustable in the game.
- **Additional notes:** None.

These choices supersede earlier art-direction assumptions that favoured circular role markers, job-shaped headwear and prominent specialist tools. They do not replace the already accepted map-first drawer layout.

## 3. Current implementation findings

The following baseline was checked against the current \`main\` source:

- The project is a TypeScript/Vite browser application using its own Canvas 2D renderer. The simulation runs locally in the browser; GitHub Pages serves static files.
- The map-first navigation rail and contextual drawer already exist. The layout is not being redesigned again in this project.
- People are currently drawn as small human figures with a circular ground marker, clothing, specialist tools and role-related headwear. The selected-person header still contains a circular avatar placeholder.
- Buildings are currently simple wall-and-triangle shapes for shelters. They occupy one blocking tile.
- The selected-world-object inspector builds most details as plain text rows. The Inhabitants view shows occupation counts and task summaries, but it does not provide a full workforce/health dashboard with percentages.
- Each agent has hunger, thirst, energy and health values, but no implemented family links, relationship records, pregnancy, births or life-stage progression. Starter ages are assigned once; the current simulation does not advance age.
- Food resources are generated on approximately 3.5% of eligible grassland, forest and beach tiles, generally at 2–5 units per patch. A depleted wild-food node can recover one unit every 240 world ticks (four in-game hours). Fish also uses local resource patches with relatively short recovery intervals.
- The existing season calendar has four seasons of 30 simulated days each. One simulated year is therefore 120 world days at the current calendar scale.
- The current save format is version 9. New persistent family and life-cycle state must be validated and migrated; silently breaking existing saves is not acceptable.

The implementation must preserve existing grid movement and collision rules, pathfinding, cached terrain rendering, local saves, autosave, and the current interface navigation.

## 4. Approaches considered

### A. Visual-first rebuild

Replace the people/building art and redesign the panels before touching ecology or reproduction.

**Advantage:** The visual change is immediately noticeable.  
**Trade-off:** Food abundance and missing family life remain unresolved until a later project.

### B. Simulation-first rebuild

Change food supply, root harvesting and population mechanics first, leaving the visuals mostly unchanged.

**Advantage:** The world becomes mechanically deeper sooner.  
**Trade-off:** The biggest visible complaints remain while the simulation work is underway.

### C. Combined staged rebuild — selected

Build a consistent visual foundation and useful dashboards, then connect those views to the food ecology and family systems as each is delivered. The art, dashboard and simulation changes remain separate modules with their own tests, but are sequenced so the interface can show the real state as soon as it exists.

**Why this is selected:** It addresses both problems without a risky all-at-once rewrite. The current Canvas and UI foundations can be improved without introducing a game engine, a heavy rendering framework or a paid dependency.

## 5. Product goals

1. Make people, buildings, plants and resources look like parts of one modern flat illustrated world.
2. Remove portrait-style and avatar-like presentation from the selected-person interface.
3. Show occupation shares, farmer counts, population condition and farm progress visually.
4. Make food supply depend on actual regeneration, harvesting, storage, spoilage, farming and consumption.
5. Add root harvesting as a distinct, consequential fallback food source.
6. Add persistent relationships, partners, pregnancies, births, children, parent/guardian relationships and ageing.
7. Let the user adjust the pace of population life-cycle progression separately from normal simulation playback speed.
8. Keep simulation outcomes deterministic for a given seed and sequence of events.
9. Keep rendering and simulation work affordable for a modest PC.
10. Migrate saved worlds safely and test whole-world behaviour over long simulated periods.

## 6. Non-goals and anti-goals

- Do not redesign the whole map-first layout or replace its current navigation rail and drawer.
- Do not turn GLOOMD into a dashboard-first RTS or add micromanagement controls for every villager.
- Do not use 3D graphics, photorealism, heavy particle effects, or a large external art/runtime framework.
- Do not add portrait avatars, circular character bases, permanent job badges, or loud role-coloured clothing.
- Do not create fake births, fake resource totals, instant food, or visual actions that do not change authoritative world state.
- Do not let a family or reproduction system create unlimited population growth.
- Do not make starvation the default outcome. A well-managed settlement with sufficient work, safe water and reasonable habitat should be able to sustain itself.
- Do not reduce NPC intelligence, movement quality or work-order correctness to hide rendering or simulation lag.
- Do not add paid APIs, online AI services, paid databases, credit-card requirements or an external simulation server.
- Do not introduce background/offline simulation. The world advances only while the app is open and active.

## 7. Visual direction

### 7.1 World art language

Use a modern flat illustrated style with a restrained palette that is compatible with the existing terrain colours. The view remains top-down and grid-aligned, not isometric.

The art should use:
- clean silhouettes and readable large shapes;
- controlled outlines and very subtle ground shadows;
- a small, consistent palette for skin, clothing, wood, stone, foliage and roof materials;
- a small number of distinct shape details rather than noisy textures;
- zoom-dependent detail, so the world remains legible when zoomed out;
- vector-like Canvas drawing or lightweight local sprite assets only.

No external asset download should be required for ordinary play. Prefer the existing Canvas drawing system and static/detail caches. A small visual change must not invalidate the entire terrain raster.

### 7.2 Inhabitants

Inhabitants are stylised non-human life-forms. At map scale, they should read as small living organisms, not miniature human characters or arbitrary perfect dots.

- Draw one compact, soft-edged, asymmetrical rounded shape per inhabitant: a pebble/blob/soft capsule silhouette rather than a mathematically perfect circle.
- Use a few stable silhouette variants (rounded, oval and gently tapered/drop-like) and a restrained deterministic palette keyed to the agent's stable ID. Variation is visual only; do not invent species biology or mutate simulation state.
- Do not draw heads, mouths, noses, hair, clothing, torsos, arms, legs, footwear, backpacks, hats, tools or role letters. Two tiny eyes are allowed and preferred: place them on the forward side of the organism and rotate them with its facing direction; keep them as simple eye marks, not a human face.
- Do not draw a circular ground base or permanent ring. The organism itself is the rounded silhouette.
- Facing is communicated by orienting the asymmetric shape and its two small forward-facing eyes. Eye marks must rotate with the organism so gaze direction remains readable. Movement uses a very subtle squash/stretch only; do not animate limbs or human walking poses.
- A tiny separate trailing fleck may appear only when the inhabitant is actually carrying something. It must not resemble a backpack or body attachment.
- Selection uses the existing restrained corner brackets. The normal unselected organism has no ring or halo.
- Occupation, health, hunger, energy, age, family and current task remain available through the Inhabitants dashboard and selected-agent inspector, not as character clothing or floating labels.
- At wide zoom, keep the shape quiet and compact; at settlement/close zoom, make the silhouette variation readable without adding face or anatomy detail.

Visual rendering must remain read-only. Preserve authoritative tile positions, crowd offsets, movement direction, age-based scale, culling, selection state, and pass-through movement/collision behaviour.

### 7.3 Houses and buildings

- Each building sprite must be clipped to its own one-tile grid cell at every zoom level. Establish the clip inside a matching save/restore scope so roofs, eaves, chimneys, shadows and outlines cannot paint over neighbouring tiles or leave a stale clip for later layers.

Replace the current flat wall-and-triangle shelter with detailed but simple top-down building sprites:

- A recognisable roof shape, eaves, door, one or two windows, building shadow and clear material colours.
- Different roof/material variants using a deterministic seed or stable building identity, not random changes every frame.
- Construction-stage art that visibly changes as a shelter is built: foundation/frame first, then walls and roof.
- A completed shelter should read clearly at settlement zoom while remaining a compact tile-scale illustration.
- The current one-tile blocking footprint remains unchanged. Art may use a small visual overhang, but must not silently block neighbouring pathfinding tiles.
- Render buildings in a stable depth order so sprites do not pop over villagers or other map features.

New building types are not required in the first art pass. The first target is to make the existing shelter look finished and coherent.

### 7.4 Plants and natural resources

Bring resource art into the same illustration language:
- Wild-food patches should read as plants/berries rather than arbitrary coloured dots.
- Trees and forest regrowth stages should remain visually distinct.
- Root patches should have a recognisable edible-plant appearance when mature and a visibly cleared/dormant appearance after uprooting.
- Stone, fish and farm plots should use compact silhouettes and clear status changes.
- Resource density should be visible through real node quantities only. Do not draw fictitious resource influence circles.

Use zoom tiers: a small symbol at world scale, a recognisable flat illustration at settlement scale and a few restrained details close up. Avoid drawing every decorative detail at every zoom level.

## 8. Visual information and dashboards

The current drawer layout stays. The work changes the information hierarchy and data visualisation inside its existing views.

### 8.1 Inhabitants and workforce overview

The Inhabitants view should show:
- total living population;
- each occupation as a horizontal distribution bar;
- headcount and percentage of living population for each occupation;
- current activity distribution;
- an easy way to filter to farmers, builders, foragers, fishers and other current roles;
- a compact overall health/condition summary;
- a five-stage life distribution (infants, children, adolescents, adults and elders), with living headcount and percentage;
- the number of active pregnancies.

Percentages must be computed from living inhabitants, not the original starting population or dead inhabitants. The sum of occupation counts and life-stage counts must equal the living population; displayed percentages should sum to approximately 100% after rounding. Pregnancy counts include only living inhabitants with an active pregnancy.

### 8.2 Farmer dashboard

Selecting the Farmer filter or farming workforce view should show:
- number of living farmers and their share of the living population;
- health condition distribution among farmers;
- hunger/thirst risk distribution among farmers;
- how many farmers are working, travelling, waiting for a crop stage, or idle;
- farm plots grouped by prepared, growing, ready and withered stages;
- crop growth, soil moisture, soil fertility and drought status as compact progress/condition bars;
- available seed count and expected harvest yield where the state supports them.

Example layout (illustrative hierarchy, not final pixel sizing):

\`\`\`text
FARMERS                         3 / 12  ·  25%
HEALTH       Healthy 2  |  Strained 1  |  Critical 0
FOOD NEED    Stable 2   |  Hungry 1
WORK         Working 2  |  Travelling 1  |  Idle 0

FIELDS       2 growing  ·  1 ready  ·  1 prepared
GROWTH       [████████░░] 78%
SOIL         [███████░░░] 71%
\`\`\`

### 8.3 Individual condition and health colours

The selected-person view should lead with a compact identity line and useful visual condition bars, without a portrait avatar.

Use consistent semantic states:
- Health: green = healthy, amber = strained, red = critical.
- Hunger and thirst: green = low need, amber = rising need, red = urgent need.
- Energy: green = rested, amber = tiring, red = exhausted.

Suggested visual thresholds are presentation defaults, not new simulation rules:
- Health: green at 70–100, amber at 40–69, red below 40.
- Hunger/thirst: green below 35, amber 35–64, red at 65 or above (aligned with the current urgent-need threshold).
- Energy: green at 65 or above, amber 30–64, red below 30.

The displayed category must be derived from the real numeric state. If a future illness/injury mechanic is added, it must have its own authoritative state and should not be inferred from colour alone. This design does not add a fake diagnosis system.

### 8.4 Farm/object inspector

The selected farm plot should use compact metric cards and progress bars instead of a long list of plain text rows. Clicking a plant/resource should show its current quantity, growth/recovery stage, harvestability, reservation/worker and recovery time only when those values are present.

Dashboards are read-only views. They may format and aggregate authoritative state but must never invent statistics or directly change simulation values.

## 9. Food economy and ecology

### 9.1 Design principle

Balance every food source against actual population consumption. Do not only lower wild-food generation while leaving fish or regeneration capable of producing unlimited surplus.

The current needs settings provide a measurable starting point: hunger rises by 0.08 per world minute and the current food action restores 35 hunger points. This is roughly 3.3 food units per adult per simulated day after the initial starting-need offset. The exact observed consumption should be measured in simulation tests rather than hard-coded as a universal constant.

The settlement should normally have to maintain several complementary activities:
- forage nearby seasonal wild food;
- fish where habitat supports it;
- cultivate crops and protect soil;
- dig roots when other sources or reserves are inadequate;
- carry and store food before it spoils.

### 9.2 Scarcity target

The intended balance is **sustainable but not abundant**:
- Local patches should be depleted when harvested.
- Recovery must take long enough for overharvesting to move foragers elsewhere.
- A settlement with active farming/foraging/fishing and a suitable location should usually sustain itself, but may have short low-reserve periods.
- A settlement that ignores food work, overharvests its habitat or suffers an extended bad season should face genuine hunger and possibly deaths.
- There should be no guaranteed infinite supply and no arbitrary starvation event.

Use per-capita food demand, days of food cover, actual harvested units, stored/carrying inventory, spoiled quantity, crop output and household child consumption to tune the system.

As an initial tuning hypothesis for test runs, not a final promise:
- reduce wild-food placement from the current 3.5% of eligible tiles to approximately 1.0–1.2%;
- start patches at roughly 1–3 units rather than 2–5;
- test an initial recovery interval around one unit per 1–2 simulated days rather than every four hours;
- audit fish-patch density and recovery against the same food-demand model;
- keep wood and stone finite/limited by real construction and storage demand, with no unlimited gathering orders.

These values must be calibrated across multiple deterministic seeds and map sizes. They should not be accepted merely because a unit test passes.

### 9.3 Root gathering

Add roots as a distinct natural resource and food-gathering action.

Rules:
1. Root patches spawn only on suitable land/habitat and at a lower density than ordinary wild-food patches.
2. A mature patch contains a small finite harvest quantity.
3. A villager must reach the patch and perform a real digging/harvesting action.
4. Uprooting harvests the patch's remaining edible roots and removes the living plant.
5. The patch becomes visibly cleared/dormant and cannot be harvested again while recovering.
6. Recovery takes a long period measured in simulated days, is not instant and may be influenced by habitat/season if the existing model supports it.
7. When recovery completes, a new plant returns and becomes harvestable again.
8. Root gathering is a real food work order and uses the existing carry, inventory, storage and consumption lifecycle.

Work planning should prefer ordinary available food where appropriate and use roots as a deliberate fallback or shortage response. It must not send the entire population to destroy every root patch while other food is readily available. Root harvest, recovery and work reservations need explicit tests.

### 9.4 Food and material accounting

The demand snapshot should count:
- food and fish stored in the stockpile;
- edible inventory carried by living inhabitants;
- actual food in reachable resource nodes only when the relevant worker has valid knowledge/routes;
- crops that are genuinely ready or expected to mature, without counting them as already harvested food;
- food lost to spoilage;
- household dependants' needs once children exist.

A work order must stop when its reserve target is met. Resource quantities and inventories must never become negative. Food must not be double-counted between a patch, a carrier and the stockpile.

## 10. Family life, reproduction and ageing

### 10.1 Persistent life history

Each inhabitant should have persistent identity and relationships:
- age and life-stage progress;
- a simulation-only reproductive capability profile;
- partner relationship, where one exists;
- parent IDs and child IDs;
- household/home assignment;
- pregnancy state while pregnant;
- caregiver/guardian assignment for dependent children;
- relevant family memories and life events.

Relationships are real world data, not decorative names. Dead parents/partners remain in family history but are not treated as living caregivers or active partners. Missing or invalid links must be handled safely after save loading.

### 10.2 Social relationships and partners

- Relationships form through repeated social contact and compatible shared experience, not an instant random pairing.
- Relationship strength changes gradually and is stored deterministically.
- Adults may form partnerships when mutual relationship conditions are sufficient.
- Social partnership and biological reproductive compatibility are separate concepts. The simulation should use private reproductive-capability data for pregnancy rules; it should not display these mechanics as a visible gender badge or occupation.
- Close-family pairings (parent/child and siblings) are excluded from reproduction.
- A partnership should not force pregnancy. Partners may remain childless because of choice represented by world conditions, age, health, housing or food stability.

### 10.3 Pregnancy and births

Proposed baseline rules for implementation tuning:
- Pregnancy is possible only for adult inhabitants in the eligible age range, with a compatible partner relationship.
- Conception is only considered when health is adequate, the household has space, food reserves are stable and settlement population is below its safety cap.
- Gestation lasts approximately 0.75 simulated years before the birth event.
- A partner/couple has a minimum recovery interval between births; no back-to-back pregnancies.
- Pregnancy progress is deterministic, saved and visible in the selected-person/family information.
- Birth creates a new child agent with a unique stable ID, linked biological parents and initial traits derived from both parents with bounded random variation/mutation.
- Birth events are recorded once. Reloading a save must not repeat or duplicate a birth.

The reproductive system should not create a baby merely because two adults are near one another. All conditions must be checked at conception and remain coherent through pregnancy, parent death, household changes and save/load.

### 10.4 Children, care and growth

Life stages:
- **Infant:** dependent; cannot work or travel independently.
- **Child:** can move around safely with limits and remains dependent on adult care.
- **Adolescent:** can learn and contribute to simple, safe tasks with reduced capacity.
- **Adult:** joins the normal work system.
- **Elder:** contributes according to health/skills but has increasing age-related mortality risk.

Proposed age boundaries are infant 0–2, child 2–12, adolescent 12–18, adult 18–65 and elder 65+. These are balancing defaults and should be kept in one shared lifecycle module rather than scattered conditionals.

Children consume food according to their life stage at a reduced rate. Parents/guardians must be able to care for children and respond to urgent hunger. A family should not require every child to independently find food, water or work. If a parent dies, another living parent or designated adult guardian in the same household can assume care. A child without available care must be represented as at risk; it must not silently receive free food.

Adolescents may gain skills through learning and suitable work, but must not displace adults from critical survival jobs. Full adult work eligibility begins at adulthood.

### 10.5 Ageing and natural death

- Age progresses in simulated time; the current calendar defines one year as four 30-day seasons (120 world days).
- The user can adjust life-cycle pace independently of the normal 1×/2×/4× simulation playback control.
- Default life-cycle rate is 1×, with proposed options 0.5×, 1×, 2× and 4×.
- The rate changes age, pregnancy and growth progress, not hunger, thirst, crop growth or ordinary work speed.
- Ageing should be deterministic and saved, including fractional progress between year boundaries.
- Elders have a gradually increasing chance of natural death, with a sensible upper age bound (proposed 90 years). Natural death is recorded distinctly from starvation/dehydration.
- Ageing and reproduction must not cause children to become adults instantly or allow pregnancy to skip its full gestation period when a save is loaded.

### 10.6 Population and household limits

The system must not explode in population:
- conception is suppressed when the settlement lacks stable food or shelter;
- homes need real capacity/occupancy and children count toward it;
- a family should not create a pregnancy if there is no reasonable child-care/home capacity;
- couples have a birth cooldown;
- a soft natural-population ceiling of 100 living inhabitants is proposed until performance is measured on the user's actual PC;
- raising the ceiling requires profiling, not assumption.

The existing starting population controls remain unchanged (5–30 starting people, 12 by default) unless the user requests a separate change.

## 11. Technical architecture and compatibility

### 11.1 Keep the current foundation

- TypeScript and Vite.
- Native DOM/CSS for panels.
- Canvas 2D for the world.
- Existing camera, pathfinding, movement interpolation, terrain caches, minimap, world setup, local IndexedDB saves and GitHub Pages deployment.
- No new required runtime services or paid dependencies.

Context7 was used to check current TypeScript, Vite and browser Canvas guidance. Persisted state should use explicit typed models plus runtime validation at the save boundary. New world drawing should use cached/static layers where applicable and keep per-frame work bounded.

### 11.2 Suggested module boundaries

Keep large orchestration files from absorbing every new system. New behaviour should be organised around focused modules such as:
- \`src/render/person-sprites.ts\` and \`src/render/building-sprites.ts\` for consistent Canvas drawing primitives, invoked from the existing renderer;
- \`src/ui/workforce-dashboard.ts\` and \`src/ui/condition-metrics.ts\` for computed dashboard models and DOM rendering;
- \`src/core/root-foraging.ts\` (or a focused extension of resource actions) for root-patch harvesting and recovery;
- \`src/core/relationships.ts\` for relationship progression and family linking;
- \`src/core/lifecycle.ts\` for age, pregnancy, birth and life-stage transitions.

These are intended responsibilities. Exact file names may be adjusted to fit current import patterns, but visual code must not own simulation logic and UI code must not change authoritative state.

### 11.3 Save migration

The current world save format is version 9. The persisted root-resource kind and recovery stage require the food/root stage to migrate save version 9 to version 10. Family, household and pregnancy state then require a separate version 10 to version 11 migration. Every version must preserve the prior world and use the same migration path for IndexedDB autosaves and portable JSON imports.

Migration requirements:
- Existing v9 saves remain loadable.
- Existing villagers keep their names, ages, traits, skills, memories, inventories, locations, jobs and homes.
- Missing family fields are initialised safely and deterministically.
- New root-resource fields and resource kinds are validated.
- Relationship, family and pregnancy references must point to valid IDs or be safely normalised.
- Invalid, duplicate, self-referential or impossible pregnancy/family links are rejected or cleared safely.
- Portable JSON import and IndexedDB autosave use the same migration path.
- Save round-trip tests cover a world containing adults, children, parents, partners, a pregnancy, roots in multiple recovery stages and a dead family member.

### 11.4 Determinism and rendering separation

- Randomness for relationships, conception, birth traits and natural mortality must use the world's deterministic random source.
- A display frame must never advance age, pregnancy, food, crops or resources. Only simulation ticks do.
- The life-cycle multiplier is stored in the world and advances only on simulation ticks.
- Canvas rendering remains read-only and cannot mutate agents or resources.
- Visual interpolation cannot move a person through blocked terrain or trigger actions before arrival.

## 12. Performance requirements

- Retain visible-region culling.
- Use one coherent drawing path and stable caching for buildings/resources; avoid reconstructing expensive sprite assets every frame.
- Do not draw zoom-in-only details at whole-world zoom.
- Do not rebuild the full terrain raster because a person moves or a single resource changes.
- Do not run relationship scoring or reproduction checks for every pair every simulation tick. Use bounded contact intervals and small nearby-neighbour sets.
- Avoid unbounded relationship-history growth; retain only meaningful recent/important memories.
- Keep simulation running only while the app is visible and active.
- Verify on the user's actual modest PC before increasing the 100-person safety ceiling.

## 13. Delivery stages and plan split

The work is intentionally split into independent plans so each deliverable can be tested before it becomes the foundation for the next one.

### Stage 1 — modern flat world-art pass

Deliver:
- minimalist rounded organism tokens with no circular base ring, portrait or human anatomy;
- coherent close/medium/far zoom styling;
- recognisable top-down shelter sprites and visible construction stages;
- flat illustrated plant, root-patch, tree, fish and stone art;
- rendering/caching tests and a visual inspection checklist.

### Stage 2 — workforce and farm dashboards

Deliver:
- occupation headcount and percentage bars;
- farmer-focused dashboard;
- health, hunger, thirst and energy condition summaries;
- visual farm growth/soil/moisture indicators;
- no portrait/avatar in the selected-person view;
- dashboard calculations tested against dead agents, empty populations, changing roles and rounding.

### Stage 3 — food scarcity and root ecology

Deliver:
- measured per-capita food demand and days-of-cover metrics;
- tuned wild-food and fish density/regrowth;
- root resource generation, destructive harvest, dormant visual stage and slow recovery;
- work-order integration and starvation/survival regression tests;
- multi-seed long-run economy tests.

### Stage 4 — relationships and family life

Deliver:
- relationship progression and compatible partnerships;
- persistent reproductive state, pregnancy and births;
- child/teen/adult/elder life stages, child needs and caregiving;
- parent/partner/guardian links and household capacity;
- adjustable life-cycle pace;
- v9-to-v10 save migration and family-state persistence tests.

### Stage 5 — integrated settlement calibration

Deliver:
- multi-month economy and population scenarios;
- stable-population and growth-pressure checks;
- food shortage, bad-season, child-care, parent-death and overcrowded-home cases;
- regression checks for resource accounting, worksite claims, movement, rendering performance and old saves;
- actual-browser review of the updated art and dashboards.

### Intended implementation-plan files after design approval

1. \`docs/superpowers/plans/2026-12-30-gloomd-world-art-plan.md\`
2. \`docs/superpowers/plans/2026-12-30-gloomd-workforce-dashboards-plan.md\`
3. \`docs/superpowers/plans/2026-12-30-gloomd-food-ecology-roots-plan.md\`
4. \`docs/superpowers/plans/2026-12-30-gloomd-family-lifecycle-plan.md\`
5. \`docs/superpowers/plans/2026-12-30-gloomd-integration-calibration-plan.md\`

The plans will specify exact files, public interfaces, test names, expected failures/passes and commit-sized steps. Plans will be ordered so the food/lifecycle systems can reuse the new dashboards and the family system can reuse the tested food-demand model.

## 14. Verification and acceptance criteria

### Visual acceptance
- Inhabitants read as soft rounded non-human organisms, not human portraits or arbitrary perfect dots.
- Selection remains visually obvious without drawing a permanent ring under every villager.
- Shelters look like recognisable small top-down buildings and have distinct unfinished/completed states.
- Plants, trees, roots, farm plots, fish and stone share one visual language.
- Each zoom level reveals only the detail appropriate for that scale.
- Draw order, overlaps and sprites remain stable while moving/panning/zooming.
- No large performance regression on the user's PC; paused worlds do not keep rendering continuously.

### Dashboard acceptance
- Farmer percentage is derived from current living population.
- Dead villagers are excluded from active workforce and health summaries.
- Farmer condition bands agree with individual agent health/need values.
- Farm progress and soil indicators match the selected plot's actual state.
- Empty populations, missing plots, legacy saves and role changes render without errors.
- The selected-person profile has no avatar placeholder.

### Ecology acceptance
- Wild food no longer regenerates fast enough to provide effortless unlimited surplus.
- Fish, wild food, roots and crops are all included in real food accounting.
- Root harvest removes the patch, records the gathered food and prevents re-harvest during dormancy.
- Root patches recover only after their configured long recovery interval.
- Resource and inventory quantities remain non-negative.
- A settlement that performs useful work and has viable habitat can sustain itself through a representative multi-month run.
- A settlement that stops food work or experiences a prolonged shortage can suffer hunger and starvation; the system must not grant free food to hide it.
- Tests use more than one deterministic map seed and include different population levels.

### Family acceptance
- Relationships form gradually; close relatives cannot conceive.
- A pregnancy has one conception event and one birth event, and both survive save/load without duplication.
- Newborns have valid parents, inherited traits with bounded variation and a household/guardian.
- Children do not receive adult work orders.
- Caregivers respond to dependent-child needs using real food and time.
- Pregnancy is prevented when food, health, housing, age or population conditions are unsuitable.
- Life-cycle speed changes ageing/pregnancy/child growth but does not accelerate hunger, farming or ordinary work.
- Natural death is recorded separately from starvation/dehydration.
- Population growth remains bounded by real resources, housing capacity and the safety ceiling.

### Integration acceptance
- All existing tests continue to pass.
- Type-check and production build pass.
- Save migration tests validate v9 worlds.
- Work-order assignment, movement, exploration and existing survival systems do not regress.
- Browser review is completed at world, settlement and close zoom and at the main dashboard views before the visual work is marked complete.

## 15. Implementation calls proposed for approval

These defaults make the specification implementable without reopening every detail, but they remain proposals the user may correct:

1. Keep the current UI shell and redesign only its dashboard content and on-map art.
2. Use the current four-season calendar: one simulated year equals 120 simulated days.
3. Use a separate life-cycle rate setting (0.5×, 1×, 2×, 4×), default 1×; this does not alter ordinary needs, crop growth or work speed.
4. Use internal reproductive-capability data rather than visible gender labels; social partners and reproductive compatibility remain separate.
5. Use a long gestation of roughly 0.75 simulated years and a natural-population safety ceiling of 100 until the actual PC is benchmarked.
6. Treat suggested food density/regrowth values as hypotheses; choose final values from multi-seed consumption and survival measurements.
7. Add no new building types in the first art pass; improve the current shelter first.
8. Keep the existing initial population options and default (12).

## 16. Builder self-review

- The selected approach matches the user's explicit combined-stages choice.
- Art, DOM dashboards, ecology and family systems are separate workstreams and can each deliver a testable result.
- Existing code confirms that the person marker/avatar, basic shelter art, text-first inspector, rapid wild-food regrowth and missing ageing/family state are real gaps.
- The save format and migration work are explicitly included before new persistent fields ship.
- Root gathering is integrated with the real food inventory/consumption system and work-order reservations rather than being a cosmetic plant interaction.
- Performance constraints protect the current terrain caches and bound social calculations.
- The five implementation plans cover every requested goal and the integration tests cover cross-system risks.
- No product code, schema, version number, service worker cache or gameplay behaviour is changed by this design document.

---

**Review requested:** Does this design capture the GLOOMD direction you selected? In particular, please check the proposed life-cycle defaults and the invisible reproductive-capability model. After approval, the five detailed implementation plans will be written before any gameplay code is changed.
