# Gloomd execution ledger

**Plan branch:** `implementation/balanced-settlement-map-first`  
**Baseline:** `344f1b8b4d31fdb8c74a13501db5c7bde96eaa53` (main, v0.1.35)  
**Design authority:** `docs/superpowers/specs/2026-12-30-gloomd-balanced-settlement-homes-map-first-design.md`  
**Execution mode:** Native inline execution. No Superpowers subagent tool is exposed in this workspace, so the final whole-branch review will be a separate self-review and must be identified as such.

## Plans
- `docs/superpowers/plans/2026-12-30-gloomd-household-home-sleep.md`
- `docs/superpowers/plans/2026-12-30-gloomd-balanced-workforce.md`
- `docs/superpowers/plans/2026-12-30-gloomd-building-facade.md`
- `docs/superpowers/plans/2026-12-30-gloomd-map-first-hover-observation.md`

## Pre-flight
- Household plan produces `getUnhousedHousingGroups(world)`; workforce plan consumes the same type and must not derive a second definition of housing demand.
- Household plan produces completed-home assignments and an explicit `sleep` goal; workforce task classification and UI colour/label maps must include `sleep`.
- Household/sleep task and map hover both read `Agent.currentGoal`; no work is permitted to rewrite an agent's sleep state during rendering.
- Building artwork and hover inspect the same tile coordinate system; building hit testing remains one tile and visual overhang is clipped, so tooltip picking does not need sprite geometry hit paths.
- Pointer hover runs only outside drag/capture; map-input callbacks must cancel pending hover before pan/selection, and tooltip DOM must not capture pointer events.

## Rulings
None recorded. The RED fixture was corrected to initialize each relative's prior householdId; production logic was not changed to satisfy an uninitialized test field.

## Task status
- Household/home/sleep — Task 1 couple-household boundaries: complete; regression test was RED on the original implementation (new couple household absorbed parent-a, parent-b, sibling-a and sibling-b), then GREEN after the membership-boundary fix. Commit range: 35917c7..7e7ce9f. CI run 52796309055: full tests/typecheck/build success.
- Household/home/sleep — Task 2 capacity-safe allocation and reconciliation: complete. RED: new module missing plus shelter completion left Household.homeBuildingId null (430 tests: 429 passed, 1 failing behavior plus missing module suite); GREEN: CI run 52797036672 (56 files / 438 tests, typecheck and production build passed). Implementation commits: 65a46f4, 8cef203, 210fd27.
- Household/home/sleep — Task 3 assigned-home sleeping and shared conception readiness: complete. Tests covered home-only routes, unhoused outdoor recovery, sleep activity/colour maps, and shared conception blockers in both simulation and family inspector. CI run 52798299527: 56 files / 450 tests, typecheck and production build passed. Key implementation commits: 8023f03, 20905c4, b71bdc1.
- Balanced workforce — Task 1 capacity-aware housing material demand: complete. Added whole-family/single-resident capacity packing across completed shelters, active projects and planned five-bed homes; added `requiredShelterBundles`; flexible haulers now share planner targets. Updated tests to stop permanent wood/stone reserves after housing is satisfied. CI run 52799897225: 56 files / 455 tests, typecheck and production build passed.
- Balanced workforce — Task 2 useful spare work and exploration fallback: complete. Routine scout limit retained at 20%; after flexible food/material/farm work finds no task, an extra bounded scout tier permits up to 30% of living population (max 12). Frontier reservations remain unique. Genuine no-work labels now read “No useful work reachable”; farmer dashboard separates sleeping/resting/crop waiting/no-task. CI run 52801239930: 56 files / 456 tests plus typecheck/build; follow-up dashboard CI run 52802113785: 56 files / 462 tests plus typecheck/build. Key implementation commit: 5b010873; dashboard commits include 99ad625 and 335f325.
- Building facade: complete. Rebuilt far/close zoom house silhouette with distinct wall/facade and raised pitched roof edges to ~0.53 tile units. Kept construction stages, three deterministic styles, tile clipping and balanced save/restore. Added geometry regression tests for all styles, progressive frames and far zoom. CI run 52802113785: 56 files / 462 tests plus typecheck/build. Implementation commits: 1b994c9, 335f325.
- Building facade: pending
- Map-first hover: complete. Added pure shared object summaries, 550 ms delayed tooltip, cancellation/stale-object safeguards, pointer-transparent DOM, progress bars, selected-only map labels and per-tile hit-test caching. Tooltip summaries refresh at the existing four-tick cadence. No persistent fields or save migration were added.
- Release metadata: app 0.1.36; service-worker cache `gloomd-shell-v37`; save schema remains v11.
- Final release verification: 57 test files / 479 tests, TypeScript type-check and production build passed on implementation head `ffd024604d2b68a31e07c76355becee2e210c0a5` before version-only metadata updates; a new run is required for the final release head.
- Final whole-branch review: in progress.

## Verification record
Record each test-first RED result, GREEN result, CI run, and commit SHA here as work proceeds. A task is complete only after its focused tests pass and its completion command is recorded.
