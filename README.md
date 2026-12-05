# GLOOMD

**A living world, viewed from above.**

GLOOMD is a local-first, browser-based artificial-life simulation. You observe a small population exploring a procedurally generated landscape and making choices that change the world.

## Open the world

The site is published through GitHub Actions and is available at:

<https://muzanjacson12345.github.io/Gloomd/>

GitHub Pages serves the static application files. The simulation itself runs in your browser; it does not run on a server.

## Current playable slice

The first playable build includes:

- Seeded multi-scale procedural landscapes with irregular coastlines, ocean, multiple inland freshwater lakes, branching rivers, beaches, grassland, forests, hills and mountains. Each new experiment gets a new numeric seed; reusing a seed and settings reproduces the same terrain.
- An advanced world-creation screen with a 5–30 person selector (12 by default), map presets (Small 64×48, Standard 128×96, Large 192×144, Huge 256×192), adjustable water coverage (25–55%, default 38%), an editable numeric seed, a clickable terrain preview and a New Terrain action. The same preview world is used when the experiment starts. Starting inhabitants and the communal stockpile are placed close to the selected walkable location. The generated map is limited to 65,536 tiles.
- Deterministic world generation and simulation randomness from the world seed.
- Local perception and reachable movement using grid pathfinding.
- Real gathering, fishing, eating, drinking, resting and exploration actions. Freshwater banks contain limited fish patches, some inhabitants take on the fisher role, and caught fish can be carried and eaten. One simulation tick represents one displayed world minute; hunger rises by 0.08 points and thirst by 0.12 points per minute. Critical thresholds, grace periods, health damage and recorded death causes make prolonged shortages dangerous. Agents can die from prolonged starvation or dehydration; carried food or fish can prevent starvation damage, and carried materials are dropped at the place of death for others to recover. Fresh food keeps for five simulated days and fish for two; freshness follows meals between hands and shared storage, older meals are eaten first, and spoiled stock is discarded with an event. Food carried by an inhabitant or dropped at a death location can also spoil. When no meal or freshwater source is currently known nearby, critically hungry or thirsty inhabitants can begin an emergency bounded search instead of being left stationary.
- Haulers search within a larger local radius, collect up to three units per trip (capped at the exact outstanding shelter recipe), physically return to the nearby communal stockpile and deposit them. Source nodes and carrying inventories update as they go.
- A first autonomous farming loop with a four-season calendar: spring, summer, autumn and winter each last 30 simulated days. Crops mature over a multi-day cycle (rather than a few hours), growth responds to seasonal rainfall/evaporation and its own evolving soil moisture, nearby freshwater can recharge a plot, and prolonged severe drought can destroy a crop and its seed. Farmers clear failed fields before replanting and still prepare nearby moist grassland, plant from a finite six-seed reserve, tend crops after a work interval, harvest variable food yields and recycle one seed. Grain provides the higher food yield but repeated harvests deplete field fertility; legumes yield less while restoring nutrients. Farmers automatically favour legumes on poorer fields, and exhausted ground must lie fallow before it can be replanted. Fields are shared settlement assets: any living farmer can reach and tend or harvest any plot, including when the original farmer has died. The HUD shows the current season and clicking a field reveals its growth conditions.
- A full-window Canvas 2D map with visible-area drawing, zoom-dependent terrain detail, people clusters when zoomed out and individual silhouettes when zoomed in. Terrain colours reflect moisture and elevation; close zoom adds shorelines, grass, forest canopies, hill contours, water ripples and mountain peaks. Static terrain is raster-cached once per world, close-up details are cached in small chunks, and live redraws are capped at 30 frames per second while running; paused worlds do not continuously redraw the map. The map opens focused on the chosen settlement at a close, readable zoom; Reset View returns to that start area.
- A shared supply-and-building loop: the stockpile holds up to 120 wood and 120 stone, and builders withdraw 5 wood + 2 stone to start a shelter. Builders search for a nearby safe site rather than checking only their four neighbouring tiles; active construction can be interrupted for urgent survival needs and resumed by another builder if the original builder dies. Construction takes 12 work ticks and assigns the completed shelter as the builder's home. Shelters and the stockpile occupy map tiles and block movement. A builder is assigned only when there is an actual recipe/project to work on; otherwise it can help with other available work or bounded scouting.
- Camera pan and zoom, Land / Mapped / Resources / People / Homes / Stockpile / Resource Heat / Activity layers, click-to-select, a world-object inspector, and follow mode. Person sprites use a restrained shared palette with no permanent occupation letters, icons or role-coloured clothing; occupation and current task remain readable in the People roster and selected-person profile. The Mapped layer distinguishes unknown ground, an inhabitant's private field notes and territory published to the settlement. Clicking natural resources, fields, buildings, storage or terrain shows the live quantity or status supported by that object's data.
- Continuous visual interpolation between the actual grid steps selected by pathfinding. The world still owns integer tile positions; the renderer animates those real moves and never changes collision or action rules.
- An explicit **SELECT PEOPLE** mode: normal map dragging still pans and ordinary clicks inspect an inhabitant; only while selection mode is active does a drag draw a rectangle to select multiple inhabitants. Escape exits the mode.
- An **OBSERVE** panel with optional route, recent travel trail, vision and destination overlays for selected inhabitants. Vision is calculated separately from resource-search radius and blocked by impassable map tiles and buildings. Overlays are off by default.
- A minimap using the same terrain palette as the main map, with inhabitants, buildings, the stockpile and current camera view; click it to navigate. **Fit world** frames the whole map, and **Hide UI** provides a cinematic view with a restore button.
- A compact **MAP KEY** explaining terrain, resources, people, buildings and the stockpile. The world-creation screen also reports land/water/forest/highland coverage and nearby resource-patch/freshwater context for the selected starting point.
- A versioned local world-save format and IndexedDB autosave. The app checkpoints every 15 seconds while active, saves when paused or hidden, and resumes the last local save on startup. The **WORLD SAVE** menu provides Save Now, Load Last Save, Export File and Import File. Exported JSON includes the seed, complete world state and chosen starting point.
- An installable web-app manifest and a lightweight service worker that caches the self-contained app page, manifest and icon. After the first successful online load and service-worker installation, GLOOMD can reopen offline; saved worlds remain in browser-local IndexedDB.
- Adaptive workforce reviews reassign available inhabitants for real food and shelter shortages, with tenure to avoid constant job switching. When a person's main job has no actionable target, the existing planner can redirect them to another real food/material task or a bounded scouting trip rather than leaving them parked under a job label. Material collection stops when everyone is housed or existing projects already cover the remaining housing need.
- Spatial exploration memory: each inhabitant records only ground they can actually see in private field notes. Returning scouts publish those notes to the settlement map. A small population-scaled scouting party follows distinct reachable frontiers; any worker whose normal task has no useful target may temporarily help scout, while the party limit prevents the whole population from wandering at once. Agents can use food, material and freshwater locations already recorded on the map. A critically hungry or thirsty inhabitant with no known nearby supply can make an emergency bounded search. Exploration stops when reachable ground is known, and claimed frontiers do not make other scouts falsely conclude that the map is complete.
- Pause, 1× / 2× / 4× speed controls, and a simulation clock that pauses when the page is hidden.
- A New World action from the active simulation. The current world is checkpointed before the creation screen opens and remains available in memory; Back to Current World returns to it. Starting a replacement creates a separate world.

The current build is the foundation, not the final civilization simulator. Fishing currently uses local fish patches at freshwater banks, not a full moving/reproducing fish ecosystem. Farming is an initial small-plot crop cycle, not yet a seasonal agricultural economy. Only shelters are buildable so far; there are no advanced building types, roads or multi-store logistics yet. Shared storage and physical hauling are implemented. Spatial map memory is now present, but inhabitants do not yet have personal life histories, reflections, learned ideas, teaching, families, hunting, cooking, production chains, trade, villages, governance or culture.

## Controls

| Action | How |
| --- | --- |
| Pan the map | Drag with the primary mouse button while not in SELECT PEOPLE mode |
| Select multiple inhabitants | Press **SELECT PEOPLE**, then drag a rectangle around them. Press Escape or **DONE SELECTING** to return to observation. |
| Toggle observation overlays | Open **OBSERVE** and select routes, trails, vision or destinations. Overlays are drawn for selected inhabitants only. |
| Understand map symbols and jobs | Open **MAP KEY** for terrain, resources, buildings, stockpile and the unknown / personal / shared map states. |
| Navigate with the minimap | Click a location on the minimap to centre the main camera there. |
| Fit the whole world | Select the fit-world map button (square icon). |
| Hide or restore the interface | Select **HIDE UI** or press Escape / **SHOW INTERFACE**. |
| Save the current world | Open **WORLD SAVE** and select **SAVE NOW**. Autosave also runs every 15 seconds while the world is active. |
| Resume a saved world | Open **WORLD SAVE** and select **LOAD LAST SAVE**. On a later visit, the latest save is restored automatically when available. |
| Back up or move a world | Use **EXPORT FILE** to download a JSON save or **IMPORT FILE** to restore one. |
| Zoom | Mouse wheel or the + / − buttons |
| Reset view | Select the home button to centre on the chosen settlement |
| Create a world | Set the population (5–30, default 12), select Small / Standard / Large / Huge, set water coverage (25–55%), choose or enter a seed, and click the preview to pick the starting area; then select Create World |
| Regenerate terrain | Select **New Terrain** for a new random seed; copy the numeric seed to reproduce that world |
| Change the map | Select a map preset: 64×48, 128×96, 192×144 or 256×192 |
| Create a different world | Select **New World**; select **Back to Current World** to return to the paused in-memory world |
| Observe everyone | Read the live People roster; each living person has a current task label |
| Inspect an inhabitant | Select a person in the roster or click them on the map |
| Follow an inhabitant | Open the inspector and select **Follow** |
| Pause / resume | Use the playback control |
| Change speed | Select 1×, 2× or 4× |
| Show or hide a map layer | Select Land, Mapped, Resources, People, Homes, Stockpile, Resource Heat or Activity. |

## Local development

Requirements: Node.js 22.12 or newer and npm.

```sh
npm install
npm run dev
```

Checks used by continuous integration:

```sh
npm run test
npm run typecheck
npm run build
```

## Runtime and privacy

- The simulation runs locally in the open browser tab.
- It pauses when the page is hidden or closed. There is no offline catch-up.
- No paid APIs, per-agent LLM calls, remote simulation server or cloud database are used.
- The renderer uses the browser's built-in Canvas 2D API. Static terrain and zoomed-in detail chunks are cached instead of redrawing every tile each display frame; normal live redraws are limited to 30 fps, and no idle map redraw runs while paused.
- The production page embeds its JavaScript and CSS directly into the HTML file, avoiding separate entry-script and stylesheet requests on GitHub Pages.
- After opening the hosted site, the app requires no continuously running backend.
- The app displays a readable startup error if its entry module fails or initialization does not complete within 12 seconds. The exact browser-side issue that previously left the loading message on screen could not be reproduced in the connected browser during development.
- The web-app manifest and offline service worker are implemented. After the first successful online visit and service-worker installation, the cached app shell can reopen offline; actual offline restart and update behaviour still need hands-on browser verification. App updates require an internet connection.
- After closing the tab, simulation time does not advance; reopening the hosted site resumes the latest local autosave when browser storage is available.
- Wild-food patches regenerate one unit every four simulated hours after their latest harvest; fish patches recover according to adjacent freshwater habitat (narrow banks recover more slowly than well-watered edges); forest stands become clearcuts when exhausted, return as protected saplings, and become harvestable again after staged regrowth; stone deposits do not regenerate. These are initial tuning values and will be balanced with larger-world tests.
- The latest map/UI implementation on `main` passed GitHub Actions tests, TypeScript type-checking and the production build; the matching GitHub Pages deployment also succeeded on 2026-11-28. The connected browser tools allowed reading tabs but not navigating or interacting with the live canvas, so close/medium/whole-world visual review and offline install/restart behaviour still need a manual browser check.

## Planned work

The approved design includes further stages that are not yet implemented:

1. Measure the cached renderer and input responsiveness in a real browser on the user's PC; tune detail density and responsive desktop panel placement from a real session.
2. More complete agent needs, skills, work roles and daily routines.
3. Personal life memories, reflection, relationships, communication, teaching, families and cooperation. Spatial map discovery is implemented, but it is not yet social or biographical memory.
4. Food sharing, multiple stockpiles, cooperative building, farming, hunting, crafting, production chains and trade.
5. Migration, governance, conflict, technology and culture.
6. Named save slots, save history and schema migrations beyond save format v1.
7. Browser verification of the offline-first PWA cache, installation and safe update behaviour.
8. Performance testing on real hardware before increasing the population beyond the current 30-person cap.
9. Full ecological populations for trees, fish and wildlife, plus seasonal effects.
10. More detailed survival balance, health recovery, ageing and population growth.

These features will only be described as complete after they are built and tested.

## Project notes

- Read [AGENTS.md](AGENTS.md) before changing the project.
- The enduring vision and staged priorities are in [docs/PROJECT_ROADMAP.md](docs/PROJECT_ROADMAP.md).
- The channel evidence and interpretation are recorded in [docs/research/AGENTARENAAI_REFERENCE.md](docs/research/AGENTARENAAI_REFERENCE.md).
- The original world design is in [docs/superpowers/specs/2026-11-27-gloomd-living-world-design.md](docs/superpowers/specs/2026-11-27-gloomd-living-world-design.md).
- Movement and observer controls are specified in [docs/superpowers/specs/2026-11-27-observation-and-movement-design.md](docs/superpowers/specs/2026-11-27-observation-and-movement-design.md).
- Their implementation plan is in [docs/superpowers/plans/2026-11-27-observation-movement-plan.md](docs/superpowers/plans/2026-11-27-observation-movement-plan.md).
- The original playable-world implementation plan is in [docs/superpowers/plans/2026-11-27-first-playable-world.md](docs/superpowers/plans/2026-11-27-first-playable-world.md).
- Work is performed directly on the `main` branch, as requested.

GLOOMD is a free, experimental project. It uses standard GitHub-hosted Actions runners and GitHub Pages for static hosting.
