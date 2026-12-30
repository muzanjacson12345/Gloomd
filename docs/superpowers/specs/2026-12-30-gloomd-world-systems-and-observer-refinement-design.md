# Gloomd World Systems and Observer Refinement Design

**Date:** 2026-12-30  
**Status:** Approved by the user's request to take ownership of implementation and refinement  
**Scope:** Simulation pacing, household/shelter lifecycle, reproduction, resource abundance and map generation, biome vegetation, building sprites, and observer UI.

## Product constraints

Gloomd remains a local-first, free-to-run, top-down 2D artificial-life world. The map stays dominant. Simulation state is authoritative; renderer-only decorations never block paths, become resources, or change save data. No remote AI, paid dependency, or combat system is added in this pass. The current repository has no attack goal or combat-resolution system; ambiguous speech-to-text about "attacks" is treated as a request about actions feeling instant until the user clarifies otherwise.

## Decisions

### Shelter and household capacity

A shelter supports **two adults and one dependent child**. These are separate slots, not a single raw head-count capacity. A child or adolescent occupies the dependent slot; an adult (age 18+) occupies an adult slot. A dependent who reaches 18 leaves the parental household and parental home and becomes a one-person household while retaining biological parent links. A parent household therefore has room for one dependent child without displacing either adult.

New and migrated shelters use this slot model. Household assignment is atomic: a family is assigned only when all of its living members fit. A couple with one dependent child can share one shelter; a couple with an adult child cannot. House inspection lists actual resident names and displays adult/dependent occupancy separately. The family inspector reports the same capacity model.

### Partnership and reproduction

Only mutually compatible reproductive profiles may create a reproductive partnership. Other adults may form strong social bonds, but an incompatible bond does not become a partnership which can never produce a child. Legacy incompatible partner links are demoted safely without deleting family history. Conception remains conditional on health, food reserves, relationship safety and a free dependent slot. The daily conception probability is increased modestly from 5% to 8%; gestation and the recovery interval remain gradual. Birth creates one child in the dependent slot. Reproduction must be observable through family status and events; private reproductive capability is never displayed.

### Work takes time and energy

Reaching a resource or field is not the same as completing work. Gathering, fishing, preparing/planting/tending/harvesting a field each requires several consecutive work ticks at the target. Each work tick consumes a modest amount of energy. Skill reduces the work time slightly but never to zero. Existing work reservations carry transient progress so another inhabitant cannot duplicate the same action. Survival needs still interrupt work; the worker resumes the same valid task after eating, drinking or resting. Resource quantity changes only when the action completes. House construction remains multi-tick and becomes a longer effort than gathering.

### Resources and world creation

Default resource abundance is reduced to a deliberately scarce but viable level. Spawn probability and starting patch quantity are both scaled by a user-facing abundance setting. Resource regeneration remains slow and local, and no automatic population-based material stockpile is maintained after actual housing/project demand is satisfied. The world creator adds custom width/height controls within the existing 65,536-tile performance budget and a resource-abundance control. Water coverage remains adjustable. The selected map dimensions, water and abundance are passed into deterministic world generation.

### Trees across biomes

Every terrestrial biome gains sparse, deterministic, render-only vegetation: rounded broadleaf trees on grasslands, denser canopy forms in forests, clustered conifers on hills and mountains, and occasional wind-shaped coastal trees on beaches. Placement is derived from tile coordinates and world seed, never from simulation randomness. These objects do not enter the resource list, block paths, or change movement. Existing close-zoom detail chunks are used at every zoom tier where details are visible; far/standard views use lightweight silhouettes, and the static base raster stays cached.

### House artwork

The three existing styles remain distinguishable, but their silhouettes are rebuilt rather than patched with more outlines. Each has a readable footprint, foundation/shadow, side wall, distinct roof plane and front facade with door/window placement. At world zoom, the sprite remains a crisp two-colour roof-and-wall mark; at settlement zoom it reads as a complete roof and wall; close zoom reveals doors, windows and restrained timber/roof details. Every style remains clipped to its one-tile footprint, and unfinished construction has progressive frame/wall/roof stages. Sprite details never affect pathfinding.

### Observer interface

Keep a full-screen map, a slim top status strip, a compact left navigation rail, one contextual right drawer and a compact bottom playback bar. The right drawer owns all people, selected-object/person, world, layer and settings content. Do not retain duplicate floating activity/inspector panels outside it. The event feed becomes a compact ticker; the minimap only appears when enabled and must not compete with the drawer. Remove obsolete/duplicate CSS positioning rules and make breakpoints explicit for wide desktop, laptop and narrow screens. Keep object inspection on click and delayed hover; selection, pan and zoom remain reliable.

## Non-goals

- No new attack/combat system. The current codebase has no attack goal, damage resolution, weapon, or combat state. If combat is introduced later it must be a separate designed system with wind-up, stamina cost, cooldown, target validation and interruption; it is not inferred from a possible transcription of "actions".
- No simulated trees as resources unless a real timber resource node exists. Decorative vegetation is strictly visual.
- No remote AI service, paid hosting/runtime dependency, 3D renderer, or save-incompatible simulation field.

## Save compatibility

Advance the save schema to v12 because shelters gain explicit adult and dependent slot limits. Migration converts existing shelters to 2 adult + 1 dependent slot, clears unsafe legacy house assignments and lets the normal family-aware allocator safely reassign complete households. Transient task progress is not saved; it resets safely on load. No other persistent simulation field is introduced.

## Verification

The implementation is complete only when tests cover: adult/dependent capacity, age-18 household separation, compatible and incompatible partners, actual pregnancy/birth progression, multi-tick work and energy costs, reservation progress/interruption, abundance ordering and seed determinism, custom map constraints, deterministic vegetation in every biome, all building styles at all zoom tiers, drawer structure and responsive shell behavior. Full Vitest, TypeScript type-check, production build and post-merge deployment must pass.
