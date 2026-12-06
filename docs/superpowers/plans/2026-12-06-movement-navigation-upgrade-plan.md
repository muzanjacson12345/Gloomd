# GLOOMD Movement Navigation Upgrade Plan

**Status:** Implementation committed to `main`; CI tests, type-check, production build and Pages deploy succeeded for commit `42daaffba034fae0cc9b863e75cdd8d27e5e2580` on 2026-12-06. Live browser/PC review remains pending.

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
