# GLOOMD Movement Navigation Upgrade Plan

**Status:** Weighted movement, persisted fractional progress and task-coloured overlays implemented on `main` on 2026-12-07. The 287-test suite, type-check, production build and Pages build/upload passed for commit `d08876d6129e3ff0526de979ba70620022984fb4`. Actual-PC review remains pending.

## Scope

- Add eight-direction tile movement to ordinary pathfinding, resource search, freshwater-bank travel and frontier exploration.
- Enforce strict no-corner-cutting for every diagonal transition.
- Prevent living inhabitants from occupying each other's grid tile; re-route around a moving blocker when possible.
- Remove per-tile stop-start easing; use steady visual travel and smoother facing.
- Preserve the local-first TypeScript/Canvas 2D architecture and authoritative integer simulation coordinates.

## Tests

- Shortest diagonal path on open ground.
- Rejection of a diagonal step with blocked side cells.
- Detour around a dynamic obstacle supplied to the pathfinder.
- Simulation invariant: no two living villagers occupy one tile after a step in a blocked-route scenario.
- Linear interpolation and progressive turning.
- Full tests, type-check and production build through fresh GitHub Actions.

## Explicitly out of scope for this pass

- Free-form continuous simulation coordinates and sub-tile collision.
- Steering forces, boids or reciprocal-velocity-obstacle solvers.
- Terrain/load speed modifiers.
- Actual-PC benchmarking and live browser visual confirmation.


## Follow-up implementation tasks

- [x] Replace equal-cost multi-target BFS with weighted Dijkstra; use octile A* for point-to-point routes.
- [x] Share one movement-cost function between path planning, authoritative step commitment and visual interpolation.
- [x] Accumulate and save fractional movement work so diagonal, difficult-terrain and loaded steps take proportionally longer.
- [x] Show validated render-only partial-step progress while keeping grid coordinates authoritative; make selection and follow-camera use the same display position.
- [x] Apply weighted target search to food, freshwater and exploration; keep scouting on known ground and avoid occupied tiles.
- [x] Colour planned routes and destination markers by current work category; add an in-panel legend.
- [x] Add tests for weighted detours, target choice, diagonal progress, terrain/load costs, save migration, visual previews and colour grouping.
- [ ] Review animation and crowd flow in a real browser at 1x/2x/4x on the user's PC.
