# GLOOMD Movement Navigation Upgrade

**Status:** Implemented on `main`; tests, type-check, production build and both GLOOMD and standard GitHub Pages deployment workflows succeeded for commit `42daaffba034fae0cc9b863e75cdd8d27e5e2580` on 2026-12-06. Visual review on the user's PC remains pending.

## Goal

Make villager travel less grid-like and prevent impossible-looking crowd movement while preserving GLOOMD's deterministic, offline, grid-authoritative simulation.

## Source-confirmed problems

- `findPath`, `findNearestPathToAnyTile`, freshwater-bank search and frontier exploration originally considered only four orthogonal neighbours. Open ground therefore forced axis-aligned routes.
- The renderer used smoothstep easing independently on every one-tile segment. As the simulation commits one move per tick, this caused visible acceleration/deceleration at every tile centre.
- Normal movement and exploration checked terrain/buildings but did not treat another living inhabitant as an occupied tile.
- The animator exposed the active segment direction immediately, so sprite facing snapped at a corner.

## Implemented rules

1. Route searches now use eight neighbouring directions with deterministic tie-breaking.
2. A diagonal step is legal only when the destination and both adjacent orthogonal side tiles are walkable. This forbids squeezing through blocked corners.
3. The same corner rule is used by normal pathfinding, nearest-target BFS, freshwater routing and frontier exploration.
4. Living inhabitants are dynamic obstacles. Occupied resource tiles are not selected as targets; movement tries to repair a blocked route around another inhabitant. If there is no safe route, the villager waits rather than overlap.
5. The simulation still commits integer tile coordinates. Visual motion interpolates linearly between those authoritative states and eases facing through turns. Rendering does not change position, collision or world state.

## Tradeoffs and limits

- Each eight-direction step still costs one simulation tick. A diagonal covers more Euclidean distance than a cardinal move. This is a deliberate first-stage compromise to keep the existing one-step-per-tick simulation and save model intact; exact equal physical speed would require movement progress/distance in authoritative simulation state.
- Agents still travel between tile centres. This pass does not add free-form steering, boids, reciprocal velocity obstacles, acceleration physics or sub-tile collision.
- Dynamic avoidance is deterministic and local. If another inhabitant stands on the destination and no alternate reachable target exists, waiting is safer than pushing through.

## Acceptance checks

- Open ground uses direct diagonal paths.
- A diagonal step between two blocked side tiles is rejected.
- Dynamic blocked tiles cause route detours when possible.
- A living agent never moves into a tile currently occupied by another living agent.
- Motion advances at a constant rate within a segment, and facing rotates progressively.
- The full test suite, type-check and build pass in fresh GitHub Actions; Pages deploy succeeds.
- Live visual review and performance on the user's actual PC remain separate checks.
