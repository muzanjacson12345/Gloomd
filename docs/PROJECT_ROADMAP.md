# GLOOMD — project roadmap and durable decisions

**Last reviewed:** 2026-12-30  
**Status:** Living project plan; update as milestones are delivered.  
**Main repository:** https://github.com/muzanjacson12345/Gloomd  
**Live site:** https://muzanjacson12345.github.io/Gloomd/

This file exists so future sessions do not forget the user's approved direction. Read it before proposing changes. The current code and tests determine what is actually implemented; this roadmap describes the intended future.



### Work-order coordination — next simulation milestone

The settlement demand snapshot is in place. The next simulation milestone is target-based work-order matching: each villager should receive at most one concrete, reachable task; each exclusive worksite should have at most one worker; priority should consider urgency, skill, diligence, travel cost, continuity, successful experience, curiosity, work variety and target yield. Existing survival, delivery, pathfinding and resource-execution code remains authoritative. Work orders are transient and rebuilt after loading a save. The plan is in `docs/superpowers/plans/2026-12-30-work-order-scheduler-plan.md`.


- [x] **Map-first drawer foundation (0.1.23):** Inhabitants, Selection, World, Layers and Settings now share one contextual drawer; old layout preferences migrate from v1; the map remains the full-window surface. Manual responsive visual verification remains outstanding.
- [x] **First target-based resource work orders (0.1.24):** deterministic matching now assigns reachable food, fish, wood and stone targets, limits work by real demand, reserves exclusive targets and offers alternate patches when several workers compete for one nearest site. Farming work orders and construction scheduling remain to be integrated.


- [x] **Map-first interface v0.1.25:** unified contextual drawer with Inhabitants, Selection, World, Layers and Settings; settings entry points; people rows separately display current task, destination and carried goods. Responsive CSS is implemented; manual viewport verification remains outstanding.


- [x] **Farm-plot work orders (0.1.26):** harvest, planting, tending and failed-field clearing now create target-specific claims; farmers honour their own claimed plot and competing workers can be offered alternate fields. Shelter project ownership remains on the existing construction path.


- [x] **Work-order explanations (0.1.27):** resource and farm reservations now carry a short reason, priority and requested quantity. The Inhabitants list and selected-inhabitant inspector can display why a villager has a particular reserved task; destination and carrying remain separately visible.


- [x] **Long-run work-order safety (0.1.28):** added multi-tick regression coverage for unique worksite/worker claims, live targets and non-negative resource/inventory quantities, plus a reserve-satisfied scenario that must not create food/material gathering claims.
- [x] **Experience-led work selection (0.1.29):** successful personal work memories now influence matching; recent repetition gently encourages task variety, curiosity helps inhabitants try unfamiliar work, and resource/field yield helps avoid low-value trips. Urgent settlement demand still dominates these preferences. This is a local deterministic learning layer, not a remote or generative AI service.

### Interface redesign — active direction

The UI is part of the rebuild, not a final polish task. Keep the map full-screen and replace the separate floating activity and inspector panels with one contextual right-side drawer and a compact navigation rail. The drawer will host People, selected villager/object, and World views; map layers, settings and save controls open on demand. Keep the top status strip slim, playback accessible at the bottom, and events as a compact ticker. Use native TypeScript/DOM/CSS and Canvas 2D only; do not add a UI framework. Design for wide desktop first while preserving laptop, tablet and narrow-screen usability. The full design is recorded in `docs/superpowers/specs/2026-12-30-gloomd-rebuild-design.md`.

## Product vision

Build a believable artificial civilization that can be watched at world, settlement and individual scale. The user is an observer of an autonomous world. The world should change because agents act within it: they find resources, travel, gather, carry, eat, build, cooperate, exhaust local supplies, adapt, migrate and establish new settlements.

The visual style should take strong inspiration from the compact, map-first presentation of @AgentArenaAI: restrained top-down 2D geography, small readable agents and structures, a large uninterrupted map, meaningful movement, and only enough interface to understand what is happening. Keep the simulation much deeper than the graphics suggest.

## User-approved experience

### Map and observation

- Full-window top-down 2D map is the main experience.
- Smooth pan and zoom; no dashboard-first layout or small map in a giant panel.
- World zoom: geography, resource regions, camps and population clusters.
- Settlement zoom: buildings, paths, groups, local resources and work activity.
- Close zoom: individual NPCs, smooth movement, carrying, gathering, working and resting.
- Camera controls should include fit-world, focus-settlement, focus-agent and follow-agent.
- Offer a hide-interface/cinematic observation mode. It should hide panels while leaving an easy way to restore them.
- Provide a small minimap with the current camera rectangle and click-to-jump navigation.
- Keep a compact event ticker for important actual world events.
- Map layers should be optional and should remember their preferences.

### Movement and selection

- NPCs must visibly travel between tile centres; do not teleport from tile to tile.
- Keep grid pathfinding/collision as the authoritative movement system. Interpolate the visual position between grid steps.
- Walking, carrying a load, working and resting should have recognisable but lightweight animation. Carrying weight, fatigue and difficult terrain may slow movement.
- Smooth visuals must not allow an NPC to cross blocked tiles, collect resources before arrival or bypass world rules.
- Default map interaction is OBSERVE: clicking selects/inspects one NPC; dragging pans the camera.
- Group selection is a separate, explicit SELECT INHABITANTS mode, activated by a visible button. In that mode, dragging a rectangle selects all living NPCs in the area. Escape or toggling the button exits selection mode. Normal clicks and camera panning must not be accidentally hijacked.
- Support individual, multiple-agent and selected-area observation. An area selection can be used to inspect the people and activities contained in that area.
- Optional overlays, filterable by selected NPCs, group, area, settlement or all NPCs:
  - planned route to current destination;
  - recent travel trail;
  - vision / line of sight;
  - current destination/target;
  - work/activity area;
  - later settlement boundaries and territories.
- Distinguish actual line-of-sight from the larger radius used to search for resources. Obstacles should block vision when that system is implemented.
- Overlay layers should be disabled by default unless the user enables them. Avoid drawing every agent's path at once.

### Survival and ecology

- Hunger, thirst, energy, health, exposure and shelter should have real consequences.
- Starvation/dehydration should damage health over time and can eventually cause death; death must have a recorded cause.
- Age should advance. Birth and population growth should only occur when social conditions and resources support it.
- Resources exist at locations and have actual quantities. Wild-food and forest-timber patches now use independent recovery timers that restart after harvesting; stone remains non-renewable in this version.
- Forests should be reduced by harvesting and recover through slow regrowth. Wood must not simply reappear immediately.
- Wild food/plants are seasonal or habitat-dependent.
- Fish populations and wildlife herds should reproduce, migrate and decline under overharvesting.
- Stone, clay and ores are finite deposits.
- Seasons, weather, soil, moisture and climate should influence production and travel.
- Local depletion should force longer journeys, changing jobs, trade, migration or settlement splits.

### Economy and work

Every resource should follow a real lifecycle:

**Natural source → harvesting → carrying → storage → processing → production → consumption or construction.**

Planned systems include:
- farming, planting, crop growth, harvesting and storage;
- hunting and fishing with real populations;
- cooking and food preservation/spoilage;
- wood processing, planks, tools, clay processing and crafting;
- carrying capacities, transport time and multiple stockpiles;
- storage capacity, food spoilage and stock management;
- trading between people and settlements;
- tools that wear out and improve productivity.

Jobs should not be arbitrary permanent labels. Agents should develop skills through experience and adapt work when the settlement needs something different.

### Social life and civilization

Build progressively toward:
- individual memory grounded in observed events;
- relationships, families and households;
- cooperation, food sharing, teaching and communication;
- migration, camp founding and settlement splits;
- trade, leadership, shared rules and conflict;
- technology, traditions and culture.

These should emerge from needs, knowledge, geography, resource pressure and relationships. Do not simulate social complexity with fake labels or scripted events disconnected from world state.

## Technical constraints and architecture

- TypeScript + Vite, with native Canvas 2D as the current renderer.
- Browser executes the simulation locally. GitHub Pages only serves static files.
- No continuously running external server, paid AI/API, paid database or cloud simulation worker.
- Simulation advances only while app is open/active. No offline catch-up.
- Separate fixed simulation time from visual frame rendering.
- Save/load/autosave should use versioned browser-local storage (IndexedDB recommended) and validated portable export/import.
- Offline-first PWA should cache the app after first successful online visit.
- Render only visible map regions; use zoom-based detail, simple sprites and bounded overlays.
- Start with 30–50 meaningful agents. Increase toward 100–200 only after measurements on the user's actual PC. Never promise millions without benchmark evidence.
- No external remote assets required for normal play.

## Current implementation baseline (verified by source audit on 2026-11-28)

Already implemented:
- deterministic seeded terrain generation and configurable map sizes;
- coast, ocean, freshwater, lakes, rivers, grassland, forests, hills and mountains;
- moisture/elevation-informed deterministic terrain palette, zoom-gated shore/grass/forest/hill/mountain detail, shared main-map/minimap colours and resource/person/building key;
- four-direction grid pathfinding and blocked terrain/buildings;
- agents with hunger, thirst, energy, health, traits, inventories and simple forager/fisher/farmer/hauler/builder roles;
- wild food gathering/eating, fishing and fish consumption, freshwater drinking and resting;
- finite wood/stone resource nodes, wild-food recovery, and local fish patches on freshwater banks;
- haulers that physically gather wood/stone and deliver them to one communal stockpile;
- one shelter recipe (5 wood + 2 stone) and construction work over 12 ticks;
- full-window Canvas 2D map, camera pan/zoom, zoom-dependent map detail and visible-region drawing;
- terrain/resource/people/buildings/stockpile layers, dismissible map field guide, terrain composition preview and nearby start-area resource/water context;
- minimap markers for settlement buildings;
- cached Canvas terrain: one static raster image per generated map plus lazily cached close-zoom detail chunks, with active redraws capped at 30 fps and no continuous map redraw while paused;
- restrained individual/cluster sprites without permanent job letters, icons or role-coloured clothing; close-zoom specialists carry small muted tool silhouettes, while current occupation/task and a compact workforce count summary remain readable in the Inhabitants panel;
- line-of-sight exploration memory per inhabitant plus settlement-wide shared discovery, population-scaled frontier scouting with distinct claims and return trips based only on genuinely new-to-settlement discoveries, rather than a fixed home radius; mapped remote resources are reachable only along explored or locally visible routes;
- farm plots are shared settlement assets available to any living farmer, rather than owned by the first farmer to create them.
- individual NPC click/inspector, follow mode and live activity roster;
- pause, 1x/2x/4x speed and stop simulation time when the tab is hidden;
- GitHub Pages static hosting.

Implemented in source and verified by GitHub Actions on 2026-11-28 (manual browser review still pending):
- smooth visual interpolation between authoritative grid steps and lightweight walking bob/leg motion;
- button-activated SELECT INHABITANTS mode, rectangle selection, group highlights and Escape-to-exit;
- optional selected-agent planned-route, recent-trail, destination and obstacle-aware line-of-sight overlays;
- separate sightRadius and resource-search perceptionRadius;
- minimap with camera viewport, click-to-jump, fit-world and a wider opening zoom;
- Hide UI / restore interface mode;
- versioned world-save format v1, validated JSON export/import, IndexedDB rolling autosave, 15-second active-tab checkpoints, save on pause/hidden, and auto-resume on startup;
- web-app manifest, SVG icon and service worker for offline app-shell caching;
- adaptive workforce reviews that reassign available inhabitants in response to food and shelter shortages, with job-change events and initial experience growth for foraging, fishing, farming, hauling and building;
- a first autonomous crop-farming cycle: farmers prepare suitable grassland near the stockpile, use a finite starter seed reserve, plant, tend, wait for moisture-weighted growth and harvest four food units while recycling one seed.

Still not implemented:
- distinct carrying/work/rest animations and richer gait states; basic movement speed changes for heavy loads and difficult terrain are implemented;
- work/activity-area overlays, resource density view, settlement boundaries and territory overlays;
- named save slots, save history and schema migrations beyond version 1; the PWA offline cache is in source but still needs browser verification;
- broader family-life presentation and balancing; core relationships, households, pregnancy, birth, dependent feeding, age progression and natural mortality are now implemented.
- full forest ecology with visible tree/sapling populations and wildlife herds; individual timber stands now show clearcut → protected sapling → harvestable stages, but forest-wide biomass is not yet modelled. Fish are still local patches (with recovery scaled by adjacent freshwater), not full animal populations;
- hunting, farming, cooking, crafting, food preservation/spoilage and multi-stage production;
- deeper skill specialisation, reflection and more expressive social learning. Bounded event memories, map-knowledge sharing, mentorship, partnerships and households exist; family-history presentation and learning from remembered outcomes remain incomplete;
- multiple settlements, stockpiles, migration/splitting, trade, governance, conflict, technology or culture.

## Development order

### Stage 0.5 — map geography and field guide

**Verification:** CI run [46138806777](https://github.com/muzanjacson12345/Gloomd/actions/runs/46138806777) passed tests, type-check and production build. Pages deployment [46138806333](https://github.com/muzanjacson12345/Gloomd/actions/runs/46138806333) succeeded. Manual browser inspection is still outstanding.

**Progress:** map readability and observer-context pass implemented on 2026-11-28. GitHub Actions tests, type-check, production build and the matching Pages deployment all passed; live-browser visual review remains pending.

1. [x] Derive stable terrain colours from existing moisture/elevation data; distinguish ocean, freshwater and river surfaces.
2. [x] Add zoom-gated surface detail for shorelines, grass, sand, forest canopies, hill contours, water ripples and mountain peaks.
3. [x] Add a dismissible map key for geography, resources, inhabitants, buildings and the stockpile.
4. [x] Show actual land/water/forest/highland percentages and selected-start resource/freshwater context in world creation.
5. [x] Use the shared terrain palette and show buildings on the minimap.
6. [ ] Inspect the live map at world, settlement and close zoom; tune decoration density and check that observation panels never obstruct the map.

**Acceptance:** map geography is understandable at multiple zoom levels; the key explains terrain and symbols; starting-area details reflect actual world data; rendering remains deterministic and leaves simulation state unchanged.

### Stage 1 — observer experience and movement

**Progress:** weighted movement, task-coloured route overlays, persistent personal memories and bounded neighbour-to-neighbour experience sharing committed on 2026-12-07. The memory feature is undergoing fresh GitHub Actions verification; actual browser/PC review remains pending.

1. [x] Smooth visual interpolation between authoritative grid steps and lightweight walking motion.
   - [x] Replace per-tile stop-start easing with constant-speed travel and gradual facing changes.
   - [x] Use weighted eight-direction routes (cardinal 1, diagonal √2), with terrain and carried-load modifiers shared between route planning and actual movement.
   - [x] Accumulate movement work before committing diagonal, forest, hill or loaded steps; persist partial progress through saves and display validated partial-step previews without changing grid coordinates.
   - [x] Allow inhabitants to pass through one another instead of blocking work routes; terrain/buildings remain blockers, and shared-tile sprites are visually separated.
   - [x] Colour planned routes and destination markers by current task, with a visible colour key in the overlay panel.
2. [x] Button-activated rectangle selection, group highlight and Escape-to-exit.
3. [x] Selective routes, trails, destination markers and obstacle-aware vision overlay for selected agents.
4. [x] Minimap, fit-world, wider opening zoom and cinematic hide-UI mode.
5. [ ] Verify at 1x/2x/4x and ensure animation does not skip or desynchronise when multiple simulation ticks run in one display frame.
6. [ ] Add distinct carrying posture and more expressive work/rest gait states; basic load/terrain speed effects are now implemented.

**Acceptance:** inhabitants use weighted eight-direction routes without cutting blocked corners; travel time accounts for diagonal distance, terrain and carried load; visual position previews never change authoritative grid coordinates or enter blocked terrain/buildings; other inhabitants do not block steps; planned routes and destination markers are coloured by work category. Verify at 1x/2x/4x and confirm no crowd blocking or rendering regression on the user's actual PC. The user can select one or a group without interfering with normal panning; switch overlays on/off; inspect routes and vision; navigate between whole-world and local views; hide the UI. Do not mark complete until browser testing confirms it.

### Stage 2 — reliable world persistence

**Progress:** initial implementation added to source on 2026-11-27; fresh GitHub Actions and browser verification pending.

1. [x] Versioned save model and JSON round-trip tests added.
2. [x] IndexedDB rolling autosave, 15-second active-tab checkpoints, save-on-pause/hidden, and auto-resume added.
3. [x] Manual Save Now / Load Last Save controls added.
4. [x] Portable JSON export/import with schema validation and a 50 MB import limit added.
5. [ ] Named save slots, save management and future schema migrations beyond version 1.
6. [ ] PWA shell caching and safe update behaviour.

**Acceptance:** close/reopen the app and restore the same world, time, map, agents, needs, inventories, buildings, resource quantities, events and starting point. Export/import reproduces the same world. Confirm this in an actual browser and verify all checks before marking this stage complete.

### Stage 3 — survival pressure and resource ecology

**Progress:** survival damage, death records and local recovery already existed. The 2026-12-05 maintenance pass also adds emergency bounded searches when critically hungry/thirsty inhabitants have no known nearby supply and pathing to freshwater already recorded on the map. Tests, type-check, production build and Pages deployment passed; full survival balancing and actual-PC observation remain outstanding.

1. [x] Critical hunger/thirst tracking, grace periods and health damage.
2. [x] Death events identify starvation or dehydration; carried inventory is dropped at the death location.
3. [x] Food patches recover slowly after harvest; timber recovers on a multi-day schedule; stone is finite.
4. [ ] Full per-agent daily nutrition/water budgets, illness, shelter exposure and recovery.
   - [x] Completed shelters act as shared rest refuges: exhausted inhabitants travel to an accessible shelter, recover energy faster there, and regain health more quickly while sheltered.
5. [ ] Full forest biomass, fish populations, wildlife herds, carrying capacity and habitat.
   - [x] Individual timber stands now progress through clearcut → protected sapling → harvestable forest.
   - [x] Fish-patch recovery now scales with the number of adjacent freshwater tiles.
   - [ ] Replace independent fish patches with connected populations, movement, reproduction and collapse/recovery across whole lakes; add wildlife herds.
6. [ ] Seasonal/weather influence and local resource depletion tests.
   - [x] Added a repeating 30-day spring/summer/autumn/winter calendar, seasonal crop-growth multipliers, a dry-summer growth penalty, season-change events and a HUD season indicator.
7. [ ] Tune survival and resource rates against actual population scenarios.
   - [x] When no known food or freshwater target exists, critically hungry/thirsty agents initiate bounded emergency scouting while normal survival damage continues. Verify long-running settlement survival and search success at multiple map/population settings.

**Acceptance:** controlled tests prove that empty settlements deteriorate, agents can die for understandable reasons, overharvesting affects local resources, and natural regeneration is slow and habitat-dependent rather than a fixed global timer.

### Stage 4 — jobs, logistics and production chains

**Progress:** fishing, adaptive worker/skill systems, autonomous farming, freshness-preserving food transport and perishable communal stores remain implemented. The 2026-12-05 maintenance pass adds real-task fallback for workers whose main job has no target, a bounded multi-scout party with distinct frontier claims, recipe-aware builder staffing, no material demand after housing is covered, farmer fallback during crop growth and adoption of abandoned shelter projects. The 2026-12-07 movement/observation follow-up caps routine scouts at one per five inhabitants (maximum eight), repairs stale work paths after new obstacles, distinguishes the immediate movement leg from the full route and uses matching low-opacity personal/shared map tints on first render and incremental updates. Live browser/PC behaviour still needs user-side observation.

1. [x] Freshwater-bank fish patches with limited quantities and local recovery.
2. [x] Fisher role; agents can travel, catch fish, carry them and eat them.
3. [x] Periodic workforce reviews reassign available inhabitants according to food reserves and shelter needs; tenure prevents constant job switching.
   - [x] **Settlement demand snapshot (2026-12-30):** workforce review now consumes one `buildSettlementWorkPlan` for food, material, farming and housing demand. Living inventories count toward committed reserves; depleted/expired nodes do not count as worksites; fisher, farmer, hauler and builder slots are capped by their real inputs. This is the planning foundation only: roles still exist, and target-specific work orders and per-agent utility decisions remain to be built.
   - [x] If a role's primary task has no actionable target, the planner falls back to other existing food/material work or bounded scouting rather than waiting under an inactive job label.
   - [x] A population-scaled scout party claims distinct reachable frontiers; claimed frontiers do not make another agent falsely mark the map complete. Routine outbound scouts are limited to about one per five living inhabitants (maximum eight), leaving more inhabitants available for nearby food and material work.
   - [x] Workforce reviews leave outbound and returning scouts in their current role until the active expedition returns, preventing reassignment from discarding an in-progress frontier.
   - [x] Food workers reuse their claimed resource and remaining route while it stays valid, avoiding repeated whole-map route searches and target switching; a blocked next step or exhausted patch releases the claim and triggers a fresh search.
   - [x] Material haulers now reuse their reserved wood/stone route, but abandon it if the next tile blocks or the settlement's material reserve is already satisfied.
   - [x] Thirsty inhabitants reuse a still-valid freshwater-bank route rather than running a new search every minute; if the bank or next route step becomes invalid, they immediately search for another source.
   - [x] Farmers retain a valid reservation for the current eligible field instead of switching to a newly appeared closer plot; if that field changes stage, the existing priority order still applies, and blocked routes are repaired or released.
   - [x] Material demand and builder staffing follow outstanding housing demand, active projects and complete stored shelter recipes; unfinished projects can be resumed when their previous builder is no longer alive.
   - [x] Farmers can help with other existing settlement work while crops mature; specialists can use mapped remote resources and freshwater when the route is known.
4. [x] Initial experience growth and work-skill scoring for foraging, fishing, hauling and building.
5. [x] Add the first autonomous farming loop with finite seeds, prepared grassland plots, moisture-weighted crop growth, periodic tending, real harvest inventory and recycled seed.
6. [ ] Expand farms with irrigation, crop rotation and pest pressure.
   - [x] Fields now track their own water balance; seasons change moisture, nearby freshwater recharges it, and a crop can wither after twelve consecutive dry hours with its seed lost.
   - [x] Repeated grain harvests deplete soil fertility and reduce food yield; fallow fields recover nutrients at season-dependent rates and cannot be replanted while exhausted.
   - [x] Added grain and legume strategies: grain yields more and depletes nutrients; legumes produce less and improve fertility, so farmers favour them on poorer fields.
   - [ ] Add player-built irrigation, additional crop varieties and pests.
   - [x] Crop maturation now spans several simulated days and responds to the four-season calendar and local soil moisture.
7. [ ] Hunting and wildlife-based food production.
8. [ ] Food storage, cooking, spoilage and preservation.
   - [x] Freshness follows meals carried by inhabitants and stored in the communal stockpile; older rations are used first and spoiled food is discarded.
   - [ ] Cooking, drying/smoking/salting, sealed storage and larger-scale preservation.
9. [ ] Crafting and tool durability.
10. [ ] Multiple stockpiles, transport routes and storage capacity.

**Acceptance:** every input/output can be accounted for; production only occurs with materials and labour; the settlement's work priorities respond to shortages.

### Stage 5 — society and emergent settlements
1. Deeper experience-based specialisation and personal memory.
2. [x] First family-life foundation: social bonds, partners, household records, eligibility-based conception, pregnancies, births, inherited traits/skills, dependants fed from real food stores, age progression and natural mortality. Family-focused UI, richer care routines and long-run demographic balancing remain outstanding.
3. Information sharing, teaching and trade.
   - [x] First knowledge-sharing step: nearby inhabitants periodically exchange a bounded amount of private map knowledge when they can see one another; notes remain local until one participant returns and publishes them to the settlement map.
   - [x] First mentorship step: one nearby inhabitant with a 10-point work-skill advantage can teach one neighbour per encounter interval, granting a small skill gain; experience is not copied wholesale.
   - [x] Record meaningful agent-linked world events in a persistent, bounded personal memory (24 entries per inhabitant), including event location.
   - [x] Let nearby visible neighbours exchange one recent practical experience in each direction; memories retain the source person and cannot cascade through conversations in one interval.
   - [ ] Use remembered resource/work outcomes to influence future choices and deepen experience-based teaching.
4. New camps, migration and settlement splits.
5. Leadership, collective rules, conflict, technology and culture.

**Acceptance:** scenarios with resource pressure can produce believable adaptation, cooperation or migration without hard-coded outcomes.

### Stage 6 — performance, balancing and release quality
1. Measure frame rate, simulation ticks per second, memory and input latency on the live cached terrain renderer; code-level caching is implemented, but hardware benchmarking is not yet complete.
2. Optimise using spatial indexing, update scheduling, culling and level-of-detail.
   - [x] Resource lookup now uses one nearest-target breadth-first traversal per agent instead of running a full A* route search for every matching resource node; route knowledge and deterministic resource-ID tie-breaking are preserved. Actual-device benchmarking remains outstanding.
   - [x] Inhabitants use compact rounded organism tokens rather than human-shaped sprites: stable asymmetric silhouettes, no heads/limbs/clothes/tools/job accessories, no ground ring; task identity stays in the observer UI.
   - [x] Workforce reviews now resolve reachable fisher candidates only during a food shortage and reuse each result for assignment, avoiding redundant route searches when fishers are not needed.
   - [x] Food-search workers now immediately release an old resource claim when the current patch has no valid known route, preventing a stale claim from blocking another worker for the rest of the tick.
   - [x] The minimap terrain raster is now cached per world/map size; routine minimap updates redraw only moving resource, inhabitant and camera markers rather than resampling every terrain pixel.
   - [x] Terrain-detail cache invalidation is now local to changed 16×16 forest chunks; personal/shared exploration overlays paint only newly discovered tiles rather than rebuilding a whole-world image on every discovery. Full-image and incremental map-knowledge paints share the same low-opacity palette, so initial reveals do not hide terrain.
   - [x] NPC searches reuse generation-stamped pathfinding buffers; building and reservation checks are indexed; line-of-sight results are cached within a bounded LRU; valid shelter and stockpile journeys reuse their planned paths; mixed resource lists are indexed by kind. Work journeys now replan when a newly added building blocks their next step. Other inhabitants remain pass-through rather than hard collision obstacles.
3. Benchmark on the user's modest PC.
4. Tune resource rates, need rates, population and production cycles.
5. Test saves, offline operation, browser resize, pause and high simulation speed.

## Development protocol

- Keep this roadmap current and record major decisions in Git.
- Before each new feature, inspect the code and relevant design spec.
- Write tests before implementation for simulation logic, movement, selection, overlays and persistence.
- Only describe features as implemented when code and tests demonstrate them.
- When research is incomplete, label assumptions and recommendations instead of pretending they were verified.


- [x] **Family observation panel:** selected inhabitants now show life stage, age, partner, parents, children, household occupancy/shelter status and pregnancy progress from saved relationships. The panel is read-only and reuses the existing inspector update cadence.
- [x] **Non-human life-form terminology:** map-facing navigation and selection copy now calls the species Inhabitants rather than People/Villagers.


- [x] **Settlement life-stage overview:** the Inhabitants dashboard summarizes infant, child, adolescent, adult and elder headcounts/percentages plus active pregnancies, excluding deceased inhabitants.


- [x] **Directional gaze at every map scale:** isolated inhabitants retain their asymmetric organism sprite and facing eyes at far zoom; multi-inhabitant groups remain count markers. Eye size scales gently with map zoom.
- [x] **Building containment and facade clarity:** each completed or unfinished building remains clipped to its own tile; roof eaves stop above the front-wall band so doors and windows read clearly without overlapping neighbouring tiles.


### World systems and observer refinement — active work (2026-12-30)

- Shelter capacity is two adults plus one dependent child; a dependent who reaches 18 leaves the parental household and needs a separate home. Building inspection lists actual resident names and displays adult/dependent slots separately.
- Only reproductive-compatible pairs form reproductive partnerships. Food, health and home-slot checks remain mandatory; births are visible and gradual.
- Gathering, fishing and farming actions take multiple world ticks and energy, with progress held by transient worksite reservations. Arrival never completes work immediately.
- Default resource abundance is reduced, and custom map dimensions/resource density are added within the 65,536-tile budget.
- Deterministic decorative trees appear in every terrestrial biome without becoming resources, blocking movement or bypassing the existing terrain detail cache.
- House sprites and the observer UI are being refined from the current live build; the map remains dominant and a single right drawer owns contextual panels.

Design: `docs/superpowers/specs/2026-12-30-gloomd-world-systems-and-observer-refinement-design.md`. Plan: `docs/superpowers/plans/2026-12-30-gloomd-world-systems-and-observer-refinement-plan.md`.
