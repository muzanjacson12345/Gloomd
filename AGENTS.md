# GLOOMD — instructions for future contributors

Before changing this project, read these files in this order:

1. [Project roadmap](docs/PROJECT_ROADMAP.md) — enduring goals, constraints and stage order.
2. [AgentArenaAI reference research](docs/research/AGENTARENAAI_REFERENCE.md) — source-checked inspiration and evidence limits.
3. The most recent relevant design in [docs/superpowers/specs](docs/superpowers/specs/).
4. The implementation plan that matches the task in [docs/superpowers/plans](docs/superpowers/plans/).

These documents are the durable source of truth for GLOOMD. Update them when the user changes direction or a feature is delivered. Do not silently replace the project's vision with a generic game template.

## Product identity

GLOOMD is a minimalist, top-down 2D artificial-life/civilization simulation. It should feel like observing a living world, not operating a dashboard or controlling a conventional RTS army. The map must dominate the screen. Keep UI compact, legible and hidden until useful. Prioritise coherent world behaviour and visible consequences over decorative effects.

Use AgentArenaAI as the main visual and simulation reference, but distinguish channel-confirmed facts from our interpretations and recommendations. Do not invent claims about what the creator implemented.

## Non-negotiable constraints

- Keep the app browser-based, local-first and free to host/use.
- The simulation runs only while the app is open and active; hidden/closed tabs do not accrue simulation time.
- Do not add paid APIs, subscriptions, cloud simulation servers, paid databases or features that require a credit card.
- The user's PC is modest. Measure before increasing agent counts or switching renderers.
- Prefer TypeScript, Vite and the existing native Canvas 2D renderer unless profiling demonstrates a real need to change.
- Preserve the full-window map, pan/zoom and unobtrusive inspection.
- Simulation state is authoritative. Rendering may interpolate visuals, but must not invent movement, resources or actions.
- Eight-direction grid pathfinding remains authoritative: diagonal steps require both adjacent side tiles to be walkable, and terrain/structures block movement. Villagers do not block one another; they can pass through and share a tile during crossing so crowds cannot deadlock work routes. At close zoom, co-located sprites receive small render-only offsets so both remain visible. Movement uses octile distance, terrain and carried-load costs, and persisted fractional movement progress; route selection and actual step timing use the same cost function. Rebuild a stale work route when a new structure blocks its next step.
- Optional route and destination overlays use task-category colours (food, water, fishing, wood, stone, farming, building, exploration, delivery and rest); the observation panel displays their colour key. Travel trails retain per-inhabitant colours.
- All actions that gather, consume, carry, craft or build must update actual world quantities.
- Save/load must preserve the complete simulation state. Save format v1 and IndexedDB autosave are now in source; do not claim they are verified until fresh tests and browser checks pass.
- The web-app manifest and offline service worker are now in source; do not claim offline behaviour is verified until tested after a successful first online visit.
- Survival timers, starvation/dehydration damage, gradual health recovery, death records, inventory drops, local resource recovery timers, visible forest clearings/saplings and the initial freshwater-bank fishing loop are now in source; keep tuning evidence-based and test all state changes.
- One simulation tick is one displayed world minute. Current initial need rates are hunger +0.08/minute and thirst +0.12/minute; these are tuning values, not universal truths.
- Fish resources are local patches, not full moving animal populations. Fishing/catching/eating is implemented; cooking, boats, fisheries management and ecosystem reproduction remain future work.
- Adaptive workforce reviews reassign available workers for food and shelter shortages on a calm interval; minimum tenure reduces churn. First skill growth exists for foraging, fishing, farming, hauling and building. The existing farm loop uses real field state, limited seeds, gradual moisture-weighted growth, tending and harvest, with seasonal moisture, drought stress, soil fertility and grain/legume strategies; irrigation and additional crop varieties remain future work. Plots are shared assets. Do not mistake this for the future full occupation/economy system.
- The existing task planner must not strand a villager merely because its current role has no immediate target. Try real food/material work first, then let idle workers help with existing prepared/growing farm plots (but only farmers prepare new plots), then use bounded exploration. The scout party is roughly one outbound scout per five living inhabitants, capped at eight; returning scouts do not occupy outbound slots, and distinct frontier claims prevent duplication. Do not impose a fixed radius around the stockpile: an expedition returns after a substantial batch of new discoveries, publishes them, then starts another trip toward the next reachable frontier. Mapped remote resources and freshwater can be used only when the full route is locally visible or already explored by the agent/settlement; a known destination does not permit travel through unknown tiles. Maintain a reserve of one complete shelter-material bundle per five living inhabitants, counting stockpile and carried goods, so wood/stone gathering continues after residents have homes. Emergency hunger/thirst searches can bypass the ordinary scout quota. Builders can adopt unfinished shelters whose assigned builder is no longer alive. Waiting is valid only when no actionable task remains, no unclaimed reachable frontier exists, or the outbound scouting limit is occupied.
- `src/core/role-visuals.ts` supplies occupation labels and work-tool descriptions for the People roster, selected-person profile and map key; the People panel also shows live counts by occupation. At close zoom, specialist sprites carry a small muted basket, rod, hoe, hand cart or hammer and have simple neutral job-shaped headwear; keep wide views quiet and do not add floating job badges or role-coloured clothing.
- NPC performance must be improved without reducing decision quality or turning inhabitants into scripted actors. `src/core/pathfinding.ts` uses generation-stamped reusable work buffers; occupied tiles are indexed once per tick and updated on each committed move; building coordinates and work reservations are indexed; `src/core/vision.ts` has a bounded cache by origin/radius and invalidates it when tiles/buildings are replaced or new buildings are added. Still-valid shelter and stockpile routes should be reused and repaired only when their next step becomes invalid. Resource searches may use kind-indexed lists but must preserve harvestability, reservation, visibility/knowledge and deterministic tie-breaking. Do not change needs, work priorities, learning, skills, terrain/load movement costs or collision rules to hide lag.
- `src/render/canvas-renderer.ts` caches the static terrain raster and lazily caches close-zoom decoration chunks. Do not rebuild these per animation frame. Invalidate the base image only when the tile grid changes and clear only the 16×16 detail chunk containing a timber quantity change. Personal/shared exploration overlays must append newly discovered pixels incrementally; rebuild the full image only when the world or source arrays are replaced, shortened, or inhabitants leave the living set. Full and incremental knowledge paints must use the same subtle opacity values so initial reveals never obscure terrain. The minimap caches its static terrain raster per world and size; routine updates should only redraw dynamic markers and the camera box. The app caps active redraws at 30 fps and should not spin map redraws while paused. Confirm performance on real hardware rather than promising a particular FPS.
- Exploration uses line-of-sight discovery in `src/core/exploration.ts`. Agent-level explored tile lists and settlement-wide `WorldState.exploredTiles` are saved. Scouting should target unknown reachable frontiers, not wander randomly over known ground. The saved map knowledge and legacy-save defaults are covered by tests. Nearby inhabitants can exchange private map discoveries, recent practical work memories and, when one has at least a 10-point work-skill lead, provide a small bounded mentorship gain to one neighbour per encounter interval. Each inhabitant keeps at most 24 meaningful event memories; shared stories retain the source person and are not re-shared as original experience in the same interval.

## Development rules

- Inspect the relevant files and current implementation before editing.
- Use test-driven development for behaviour changes: write a test, verify it fails for the intended reason, implement, then run the focused test and full suite.
- Keep changes small enough to review. Use the existing GitHub Actions checks for typecheck, tests and build; do not claim they passed without inspecting a fresh run.
- Never add UI toggles that do nothing. Clearly mark planned features as planned, not implemented.
- Preserve the user's explicit preference to work directly on the repository's `main` branch. Do not change visibility, Pages settings, billing or external account settings.
- Keep docs/research and docs/roadmap in sync with the actual implementation.
- Never expose keys, tokens, private user data or other credentials.
- Explain progress in simple language. The user does not need to edit source code manually.

## Current development priority

See [docs/PROJECT_ROADMAP.md](docs/PROJECT_ROADMAP.md). The observer, local persistence, PWA app shell, first survival/resource-pressure mechanics and initial adaptive work/skills now have implementations; verify them before extending them. The 2026-11-28 map-geography pass adds deterministic terrain presentation, a dismissible map key, richer world-creation context and minimap building markers. A follow-up performance/occupation/exploration pass adds cached static terrain, understated sprites with occupation labels in the roster/profile (no role badges or job-coloured clothing), shared farm access and spatial exploration memory. The 2026-12-05 maintenance pass adds flexible existing-task fallback, bounded multi-scout frontier reservations, emergency survival searches, distant mapped-resource navigation and recovery of abandoned shelter projects. Inspect behaviour at world and settlement scale; benchmark the renderer on the user's actual PC before increasing visual density or population.
