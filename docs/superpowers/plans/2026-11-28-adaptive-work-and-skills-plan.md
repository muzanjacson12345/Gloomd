# GLOOMD Adaptive Work and Skills Implementation Plan

**Spec:** docs/superpowers/specs/2026-11-28-adaptive-work-and-skills-design.md

## Task 1 — agent data and save migration
- Add persistent foraging, fishing, hauling and building skills with validated 0–100 values.
- Add the tick of the last ordinary job reassignment.
- Give new villagers a seeded specialty advantage based on their starting role.
- Migrate existing version-one saves without losing current roles or world progress.

## Task 2 — measurable skill gain
- Award experience only when gathering, fishing, depositing, or construction work actually succeeds.
- Clamp skill values; do not award skill for movement, waiting, failed actions or exploration.
- Cover deterministic skill progression and caps with tests.

## Task 3 — workforce demand review
- Add a deterministic periodic review using shared food reserve, material commitment, housing demand and reachable resources.
- Keep workers on active building projects.
- Assign food workers while the communal reserve is below target; use fisher only when reachable fish exists.
- Assign haulers for a real shelter-material deficit and builders when the recipe and site are available.
- Preserve useful current assignments to avoid unnecessary churn; emit reasoned job-change events.

## Task 4 — UI and observability
- Keep current occupation visible in the roster and inspector.
- Explain job changes in the event feed.
- Never display a job the simulation cannot perform.

## Task 5 — verification and balancing
- Add scenario tests for shortage response, switching away after a shortage, building/material demand, skill gain, cooldown, survival override and save migration.
- Run full tests, typecheck and production build.
- Measure the review cost with the current 30-person population and keep the allocator bounded for modest PCs.
- Update README and roadmap only after the checks demonstrate the feature.

## Execution order
1. Read latest design and source implementation.
2. Add failing deterministic tests.
3. Implement data/migration and experience.
4. Implement role review and events.
5. Verify on GitHub Actions before browser testing.

## Maintenance follow-up — 2026-12-05

Completed on `main` without adding new jobs or gameplay systems:

- [x] Replaced the single permanently selected scout with a bounded population-scaled scout party and distinct frontier claims.
- [x] Added fallback between existing food/material work and bounded exploration when a villager's primary role has no actionable target.
- [x] Allowed mapped remote resources/freshwater to be used through reachable known routes; emergency hunger/thirst can start a bounded search when no known supply exists.
- [x] Matched builder staffing and material demand to actual recipes, active projects and remaining housing need.
- [x] Allowed an available builder to resume a shelter whose original builder is no longer alive/assigned.
- [x] Let farmers use other existing work while current crops mature.
- [x] Let non-farmers help with existing field tasks when idle, while keeping new-field preparation assigned to farmers.
- [x] Increase the bounded scout party to roughly one outbound scout per five living inhabitants (maximum eight); returning scouts no longer block new outbound trips.
- [x] Replace the 14-tile home-radius cutoff with a 640-new-tile expedition budget so scouts publish discoveries and keep expanding across the full reachable map.
- [x] Maintain a population-scaled wood/stone reserve (one shelter-material bundle per five inhabitants) even when everyone is already housed, and staff haulers against that real reserve demand.
- [x] Count only genuinely new-to-settlement tiles towards each scout's 640-tile discovery budget so already shared map knowledge does not shorten an expedition.
- [x] Show live occupation counts above the People roster while keeping the individual job/task list.
- [x] Constrain mapped remote resource paths to locally visible or previously explored tiles; a known destination alone does not reveal the route.
- [x] Make ordinary job reviews and tenure checks more responsive while retaining a cooldown to prevent assignment flapping.
- [x] Added regression coverage for idle fallback, scout rotation/frontier claims, resource shortages, builder capacity/recovery and urgent survival search.
- [x] Verified tests, type-check, production build and GitHub Pages publishing on the latest maintenance commit.

The wait state remains deliberate only when no actionable existing task is available, reachable unclaimed ground is exhausted, or the bounded scout party is currently occupied. Real-hardware performance and live-browser behaviour remain separate verification tasks.
