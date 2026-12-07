# GLOOMD Movement Navigation Upgrade

**Status:** Weighted movement, fractional progress and task-coloured overlays implemented on `main` on 2026-12-07; 287 tests, type-check, production build and Pages build/upload passed for commit `d08876d6129e3ff0526de979ba70620022984fb4`. Live browser/actual-PC visual review remains pending.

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


## Follow-up: weighted movement and task-coloured routes (2026-12-07)

The first eight-direction pass still treated every adjacent move as one unit of time. Diagonals therefore covered √2 times the distance of cardinal moves, and target selection optimised tile count rather than travel cost.

- Cardinal movement costs 1 and diagonal movement costs √2.
- Terrain multiplies step time: grassland 1.0, beach 1.12, forest 1.25, hill 1.45. A step uses the average of its source/destination terrain factors.
- Carried food/fish/wood/stone adds a bounded load multiplier (maximum 1.4).
- Each inhabitant accrues movement work; grid coordinates change only when enough work exists for the next legal step. Fractional progress is persisted in save format version 8.
- A* uses octile distance with weighted edges; multi-target searches use Dijkstra. The same movement-cost function is used by planning, authoritative step commitment and visual interpolation.
- Rendered partial-step previews use only the next reserved adjacent tile and confirm that the destination and diagonal side tiles are walkable. Other inhabitants do not block movement; shared-tile positions are visually separated only during rendering. The preview does not modify simulation coordinates. Map selection and follow-camera use the same displayed position.
- Resource, freshwater-bank and exploration searches use travel costs; scouting routes are constrained to known intermediate tiles before their frontier destination. Other villagers are pass-through, while terrain and structures remain obstacles.
- Planned routes and destination markers use a task palette: food, water, fishing, wood, stone, farming, building, exploration, delivery and rest/idle. The solid arrow marks only the immediate next movement step; the dashed line shows the full planned walkable route, and the dotted line shows recent travel history. A compact legend appears in the overlay panel. Travel trails retain their per-inhabitant colours.

The system remains grid-authoritative and avoids free-form physics or a heavyweight crowd solver. The next verification is visual review in a real browser under crowding and at 1x/2x/4x on the user's PC.
