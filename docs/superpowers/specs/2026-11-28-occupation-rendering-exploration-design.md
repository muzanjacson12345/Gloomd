# GLOOMD — Occupation Clarity, Terrain Performance and Spatial Exploration

**Date:** 2026-11-28  
**Implementation:** direct on main, following the user's request to improve usability and responsiveness.

## Goals

- Keep each inhabitant's current occupation and task visible in the People roster/profile, with small muted work-tool silhouettes and simple neutral profession-shaped headwear on individual sprites at close zoom and a compact live count summary by job; do not add floating badges or role-coloured clothing.
- Reduce terrain-layer cost on ordinary desktop hardware.
- Stop repeated idle redraw work while the simulation is paused.
- Place map controls and information panels in non-overlapping desktop regions.
- Let any active farmer work any field in the shared settlement.
- Replace random exploration steps with persistent spatial discovery, a bounded population-scaled scout party and distinct frontier claims.

## Occupation language

`src/core/role-visuals.ts` supplies occupation labels and matching tool descriptions for the People roster, selected-person profile and map key. The People panel also summarises how many living inhabitants hold each job. Close-zoom sprites show a small held tool (basket, fishing rod, hoe, hand cart or hammer) and neutral headwear silhouettes (head-wrap, cap, sun hat, work cap or hardhat) to reinforce role recognition. There are no floating job badges or role-coloured clothes; wide zoom remains visually quiet.

## Rendering strategy

- Generate a one-pixel-per-tile terrain raster once for each generated tile grid.
- Composite the raster as one canvas image rather than issuing a fill operation for every tile on every display frame.
- At close zoom, lazily render 16×16 terrain-detail chunks into small offscreen canvases and reuse them.
- Clear close-detail chunks when the forest timber visual state changes.
- Invalidate only the 16×16 detail chunk containing a changed wood tile; an isolated harvest must not rebuild the whole visible forest.
- Update the exploration overlay incrementally as private/shared tile lists grow. Rebuild its full-world raster only when the world/source arrays are replaced, shortened, or the living-agent set changes.
- Cache the minimap's sampled terrain raster per tile grid and minimap dimensions; update only resource, inhabitant, stockpile and camera markers during ordinary redraws.
- Limit normal active map redraw to 30 frames per second. While paused, map redraw occurs only in response to user input or other explicit UI changes.
- The NPC simulation uses generation-stamped reusable pathfinding buffers, per-tick occupied-tile indexing, cached building blockers, bounded line-of-sight results, and reservation/resource indexes. Valid routes to stockpiles and shelters are reused until the next step becomes invalid. These changes are intended to reduce duplicate calculation without changing inhabitant needs, priorities, skills, learning or route rules.
- Keep Canvas 2D and avoid new runtime dependencies. This is a rendering optimization, not a claim of a measured frame-rate target; actual PC/browser benchmarking remains outstanding.

## Shared farming

Farm plots are communal settlement assets. Any living agent with the farmer role may path to a prepared, growing or ripe field and perform the corresponding action. No plot is permanently assigned to its creator.

## Spatial map memory

- An agent records the tiles in its actual line of sight after moving to a new tile.
- The settlement also stores a shared explored-tile set so inhabitants do not repeatedly scout ground already discovered by another resident.
- A population-scaled scout party chooses reachable walkable frontiers outside shared known territory and follows a path to those frontiers. It must not stop at a fixed radius around the stockpile; each expedition returns after discovering a substantial batch of new tiles, publishes them, then resumes from the settlement to expand farther.
- Workforce reviews do not reassign an inhabitant during an outbound or returning expedition. The scout publishes discoveries and reaches home before becoming available for another job.
- Each active scout claims its current frontier so other scouts choose a different one. A claimed frontier must not cause another inhabitant to mark exploration complete.
- On return, scouts publish personal discoveries. They return after a 640-tile budget of genuinely new-to-settlement discoveries rather than a home-distance cutoff; map tiles the settlement already knows do not consume that budget. Scouts then take another trip toward the next reachable frontier. Workers whose primary task has no actionable target may join the scout party; those outside its limit wait only while the party is occupied or all reachable ground is known.
- Mapped resource and freshwater locations can be reached only over routes where every traversed tile is locally visible or previously explored by the agent/settlement; mapping the destination alone is insufficient. When critically hungry/thirsty inhabitants have no known nearby supply, an emergency bounded scouting trip can bypass the normal scout cap.
- Personal and shared explored-tile state, current frontier and completion state are preserved by save/load. Old version-one saves receive empty memory fields and continue normally.

This is spatial map knowledge only. Biographical life memories, conversations, ideas, teaching and social learning remain future systems.

## Verification boundary

Tests cover roster role/activity labels, understated sprite rendering, farming take-over by a replacement farmer, line-of-sight memory, shared exploration, reserved frontier selection, flexible idle fallback, emergency food/water search, mapped remote freshwater and abandoned shelter recovery, plus save/load migration. GitHub Actions must pass tests, type-check and production build before the feature is described as ready. Manual canvas visual review and real-device performance measurement remain separate acceptance checks.
