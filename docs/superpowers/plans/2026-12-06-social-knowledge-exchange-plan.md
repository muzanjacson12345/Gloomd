# Implementation plan — Local Knowledge Exchange

**Date:** 2026-12-06

- [x] Add a small social-exchange module that transfers only existing private map notes.
- [x] Make interaction distance depend on both participants' sociability and require mutual line of sight.
- [x] Bound the amount transferred and prevent same-interval chain forwarding.
- [x] Run exchanges every 30 world ticks and record a readable event only when information changed hands.
- [x] Reuse the existing per-agent map-memory and return-to-settlement publishing path; no save-schema change is required.
- [x] Add tests for two-way exchange, privacy until return, distance, blocking terrain and simulation integration.
- [x] Add bounded work-skill mentorship with minimum experience gap, small learning increments, one mentorship per inhabitant per interval and anti-cascade snapshots.
- [x] Add tests for successful mentorship, insufficient experience gap and the per-interval participation limit.
- [x] Confirm GitHub CI, type-check, production build and Pages deployment completed successfully on 2026-12-06.
- [ ] Inspect the live app at normal speed and confirm social events remain readable without overwhelming the event log.
