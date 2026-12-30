> **Superseded:** This historical art-direction note predates the user's 2026-12-30 correction. For current inhabitant art, use rounded, non-human organism/species tokens (pebble/blob/soft-capsule shapes), not head/body/limb humanoid silhouettes. The current rules are in the world-art ecology/families design spec.

# Gloomd World Art Direction

**Date:** 2026-12-30  
**Status:** Approved by the project owner's instruction to proceed with the visual improvement; implementation choices are recorded below.

## Goal

Make the simulated world itself feel like a finished, inhabited 2D sandbox. The interface is already acceptable; the work is confined to the people, homes, terrain, vegetation, crops, and resource props seen on the map.

## Art direction

Keep the existing top-down camera and one-tile world grid. Use a warm, hand-crafted storybook settlement style: soft natural shapes, layered shading, visible material textures, readable silhouettes, and a restrained earthy palette with small areas of richer colour.

### People
- Replace the generic body shapes with miniature villagers that have clear heads, shoulders, arms, clothing, legs, footwear, and a ground shadow.
- Give villagers deterministic variation in skin, hair, clothing, and trim using their stable IDs; the same villager must look the same after reload.
- Make children visibly smaller without changing their simulation data.
- Make jobs readable through actual equipment and headwear (basket, fishing pole, hoe, pack/cart, hammer), not floating job icons or bright uniform colours.
- Keep a selection marker only for selected villagers; ordinary villagers should not all have a large circular ring.

### Homes and settlement props
- Replace the triangle-over-box shelters with layered timber-and-thatch miniatures: foundation, side/front walls, roof planes, ridge/eaves, door, window, and a subtle chimney or beam details.
- Give different homes stable material/roof colour variation based on building IDs.
- Show unfinished homes as recognisable timber frames/scaffolds, with visible progress, rather than a finished-looking placeholder.
- Give stockpiles and resource piles enough shape and material detail to read clearly at normal play zoom.

### Nature and farming
- Build fuller tree silhouettes from overlapping canopy masses, trunk/shadow layers, and highlights; keep conifers distinct from broadleaf trees.
- Improve grass, shore, water, mountain, and hill detail without covering the map with noise.
- Make berry bushes, fish, logs, stone piles, and crop stages more recognisable.
- Detail must scale with zoom: quiet silhouettes when zoomed out, readable forms at medium zoom, and richer texture only when close.

## Technical constraints
- Use the existing Canvas 2D renderer and TypeScript. Do not add libraries, network dependencies, remote image assets, or paid services.
- All visual variation must be deterministic and must not consume or mutate simulation randomness/state.
- Use only lightweight Canvas primitives; avoid per-frame image downloads, filters, or expensive full-map detail passes.
- Preserve current map controls, layers, movement animation, selection, overlays, camera behaviour, save files, and simulation rules.
- Keep reduced-detail rendering at low zoom and only draw detailed environmental textures at close zoom.

## Acceptance checks
- Stable IDs produce stable appearance palettes; different IDs produce visible variation.
- Buildings, trees, people, and resource props have more dimensional silhouettes and material detail.
- Specialist gear remains readable at close zoom, and the selection treatment does not decorate every villager.
- Existing rendering tests continue to pass; rendering must not mutate world state.
- GitHub CI passes the full test suite, TypeScript type-check, and production build before merging.
