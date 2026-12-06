# Implementation plan — Local Knowledge Exchange

**Date:** 2026-12-06

- [x] Add a small social-exchange module that transfers only existing private map notes.
- [x] Make interaction distance depend on both participants' sociability and require mutual line of sight.
- [x] Bound the amount transferred and prevent same-interval chain forwarding.
- [x] Run exchanges every 30 world ticks and record a readable event only when information changed hands.
- [x] Reuse the existing per-agent map-memory and return-to-settlement publishing path; no save-schema change is required.
- [x] Add tests for two-way exchange, privacy until return, distance, blocking terrain and simulation integration.
- [ ] Confirm the fresh GitHub Actions CI and Pages deployment complete successfully.
- [ ] Inspect the live app at normal speed and confirm events remain readable without overwhelming the event log.
