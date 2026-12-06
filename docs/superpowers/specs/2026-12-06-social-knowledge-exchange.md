# GLOOMD — Local Knowledge Exchange

**Date:** 2026-12-06  
**Status:** First vertical slice implemented; automated verification pending.

## Purpose

Give inhabitants a first grounded social behaviour: when they meet, they can compare map knowledge they have actually discovered or learned. This should make exploration useful to other people without instantly making every private discovery visible to the whole settlement.

## Rules

- Only living inhabitants participate.
- They must be close enough to interact. The minimum sociability of the pair determines a Manhattan range from one to three tiles.
- Both inhabitants must have line of sight to one another; forests, mountains, water and buildings can block it.
- Each participant can transfer only tile knowledge already present in their own saved exploration memory.
- A recipient gains at most 48 new private map notes during one exchange interval.
- A person's notes are not added to the settlement-wide map just because a conversation happened. They become settlement knowledge when an informed inhabitant returns and publishes them through the existing map-sharing path.
- Exchanges are evaluated every 30 world ticks, after agents have taken their normal actions. A world event is emitted only when new knowledge actually changes hands.

## Scope boundary

This is not yet a full conversation, relationship, or teaching system. It transfers map knowledge, not invented facts, resource quantities, skills, beliefs, or memories of life events. Future work can add practical task knowledge and experience-based teaching after those systems have explicit state and tests.
