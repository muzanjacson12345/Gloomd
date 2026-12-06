# GLOOMD — Local Knowledge Exchange

**Date:** 2026-12-06  
**Status:** Map exchange and bounded mentorship implemented; GitHub CI and Pages deployment passed on 2026-12-06. Live visual review remains pending.

## Purpose

Give inhabitants a first grounded social behaviour: when they meet, they can compare map knowledge they have actually discovered or learned. This should make exploration useful to other people without instantly making every private discovery visible to the whole settlement.

## Rules

- Only living inhabitants participate.
- They must be close enough to interact. The minimum sociability of the pair determines a Manhattan range from one to three tiles.
- Both inhabitants must have line of sight to one another; forests, mountains, water and buildings can block it.
- Each participant can transfer only tile knowledge already present in their own saved exploration memory.
- A recipient gains at most 48 new private map notes during one exchange interval.
- A person's notes are not added to the settlement-wide map just because a conversation happened. They become settlement knowledge when an informed inhabitant returns and publishes them through the existing map-sharing path.
- During the same encounter, a villager may mentor one neighbour in one work skill when their saved experience is at least 10 points higher. A learner gains only 0.2 skill points; skill levels are not copied.
- Each villager can take part in at most one mentorship per interval. Skill comparisons use the values from the start of the interval so teaching cannot cascade through a group in one pass.
- Exchanges are evaluated every 30 world ticks, after agents have taken their normal actions. Events are emitted only when map notes or skill experience actually change hands.

## Scope boundary

This is not yet a full conversation, relationship, or comprehensive teaching system. It transfers map knowledge and a very small amount of real work experience only; it does not transfer resource quantities, beliefs, or memories of life events. More detailed practical teaching and personal conversation memories remain future work.
