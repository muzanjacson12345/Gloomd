# GLOOMD implementation ledger

Plan: docs/superpowers/plans/2026-12-30-gloomd-world-art-plan.md, docs/superpowers/plans/2026-12-30-gloomd-workforce-dashboards-plan.md, docs/superpowers/plans/2026-12-30-gloomd-food-ecology-roots-plan.md, docs/superpowers/plans/2026-12-30-gloomd-family-lifecycle-plan.md, docs/superpowers/plans/2026-12-30-gloomd-integration-calibration-plan.md

Base: verified main checkpoint 6add3bdbc91e977304057ed29e8cc2843fe67345 (app 0.1.30, save v11). Current visual correction is isolated on feature/organic-agent-tokens.

## Execution notes

- Execution mode: inline in this session through the connected GitHub repository. The user's durable project instruction explicitly prefers main.
- Verification: the environment cannot resolve github.com from the local shell, so local cloning/test execution is unavailable. Use GitHub Actions for actual npm test, typecheck and build results; never claim local verification.
- Context7 checked TypeScript 7.0.2, Vite 8.4.0, MDN Canvas 2D and semantic progress UI docs.
- Superpowers workflows read: brainstorming, writing-plans, executing-plans, TDD, systematic-debugging, verification-before-completion, requesting-code-review.
- Baseline save format is v9. Root resource data adds v10. Family/household/lifecycle data adds v11.
- Planned commit order: world art -> dashboards -> food/root ecology -> family/lifecycle -> integration/release.

## Pre-flight interface scan

- Art tasks consume existing Agent/Building/render state; no simulation behavior contract changes.
- Dashboard tasks share AppShell and agent inspector with the art plan; run them after the art pass and preserve the same drawer/selection contract.
- Root ecology extends ResourceKind, AgentGoal, work-order matching, world inspector, renderer and save migration; run before family work.
- Family work consumes the food-demand and life-stage extension points from root ecology and shares simulation/work-planning/save modules. Use the v10->v11 migration chain.
- Integration tests consume all prior models and must run last.

## Task status

- [ ] World art plan — Task 1 (organic rounded inhabitant tokens) complete and verified; continue shelter/inspector art alignment before marking the overall art plan done.
- [x] Workforce dashboards plan — implemented in source (commit 28fa6023c42e4fb7e86a3cf7f5faf50a38b16b52); re-verify on the integrated release.
- [x] Food ecology and roots plan — finite wild-food supply and whole-patch root recovery implemented; included in the 2026-12-30 verified main checkpoint.
- [x] Family/lifecycle plan — relationship/household foundation, adjustable ageing, pregnancy/birth and dependent food-care implemented; CI and Pages deployment passed for main 6add3bdbc91e977304057ed29e8cc2843fe67345.
- [ ] Integration/calibration plan — incomplete; long-run scarcity/birth balancing and actual-browser/PC inspection remain outstanding.

## 2026-12-30 organism-token correction

- User correction: inhabitants are non-human species, not miniature people. The map sprite is one small asymmetric rounded organism, with stable palette/silhouette variation only; no head, face, body parts, clothes, tools, role badges or circular ground ring.
- TDD RED checkpoint: test-only commit 82cfe2e3b673ee503a95954130c66b70613c0ddc. CI run 52776469254 completed with 412 tests passing and 5 expected failures across the new sprite/palette tests. Those failures showed the old helper still drew human limb/head/body/backpack primitives and lacked organism shape/colour fields.
- Branch: feature/organic-agent-tokens. Pull request: https://github.com/muzanjacson12345/Gloomd/pull/3. This change has not been merged to main.


## 2026-12-30 organic inhabitant token release checkpoint

- Implementation: three deterministic organism silhouettes (round, oval and drop), muted stable palette, one soft Bézier body outline, direction orientation, subtle movement squash, age scaling, selection corner brackets and a single trailing cargo fleck. No humanoid anatomy, skin/hair/clothing palette, base ring, backpack, headwear or role tools.
- Scope: renderer-only; simulation agent records, movement, culling, crowd offsets, tile positions, save schema and building sprites are unchanged. The Canvas renderer differs from the verified main source only in the targeted inhabitant drawing helper; all 32 renderer functions remain present.
- Tests: regression coverage for silhouette drawing, variant geometry, selected/unselected state, cargo, movement squash and immutable render inputs; Canvas renderer mocks cover the Bézier primitive.
- Verification: GitHub Actions run 52777818389 passed all 54 test files / 418 tests, TypeScript type-check and Vite production build. The final release metadata/cache bump is in the current PR and is re-running the same checks.
- Review limitation: no actual-device browser/visual review has been performed in this session. Verify map appearance and performance on the user's PC after the Pages update.


## 2026-12-30 family observation UI

- Branch: feature/family-observation-ui; PR: https://github.com/muzanjacson12345/Gloomd/pull/4.
- Added a read-only family inspector model. It resolves partners, parents and children to names; labels deceased/missing relatives without leaking internal IDs; classifies life stage; counts living household members against actual shelter capacity (legacy fallback five); and clamps pregnancy progress.
- Added a compact LIFE & FAMILY panel to the selected-inhabitant drawer, including life stage/age, partner, parents, children, household/shelter occupancy, pregnancy progress and co-parent.
- The panel uses the selected-inspector's current refresh cadence and current WorldState arrays. No new timer, simulation work, saved field or package dependency.
- User-facing map terminology now says Inhabitants rather than People/Villagers for the species; internal agent/data identifiers remain unchanged.
- TDD RED checkpoint: PR #4 test commit failed because src/ui/family-inspector.ts did not exist; all prior 418 tests passed. A subsequent fixture assertion was corrected after the implementation returned the right life-stage value.
- The implementation checkpoint passed 55 test files / 423 tests, type-check and Vite production build. Final copy/docs/release metadata still requires its own CI and deployment verification.


## 2026-12-30 settlement demographic overview

- Branch: feature/life-stage-dashboard; PR: https://github.com/muzanjacson12345/Gloomd/pull/5.
- WorkforceDashboardModel now derives infant, child, adolescent, adult and elder counts from living inhabitants. Each stage shows a count and percentage of the living population; pregnancy totals exclude deceased inhabitants.
- The new LIFE STAGES section uses a compact two-column grid, narrow progress bars and an active-pregnancy count. It renders inside the existing Inhabitants dashboard and uses its existing refresh.
- The model adds one bounded pass over living agents and uses the shared getLifeStage classifier. No new clock, persistence, simulation pass or dependency.
- TDD RED checkpoint: the test-only PR run failed exactly where lifeStages and pregnantCount were absent; 422 existing tests passed. Implementation CI passed 55 test files / 424 tests, type-check and production build.
- Task 4 of the family/lifecycle plan is still partially open: dependent feeding and minor work exclusion exist, but explicit guardian succession and safe low-capacity adolescent contribution still need review/implementation.
- Release metadata and main deployment are pending for this branch.


## 2026-12-30 directional gaze and building tile clipping

- Branch: fix/organic-facing-and-building-clip; PR: https://github.com/muzanjacson12345/Gloomd/pull/6.
- Inhabitants now have two small forward-facing eyes with dark pupils. The eyes are drawn after the body and rotate with the existing facing transform, making gaze direction readable without adding a human head or facial anatomy.
- House sprites now establish a one-world-tile Canvas clip at both close and distant zoom. The clip is created after save() and is discarded by the matching restore(), preventing roof/eaves/chimney/shadow geometry from painting outside its owning cell and preventing clipping from leaking into later layers.
- The buildings are drawn directly on the world Canvas; there is no per-building HTML element or CSS box. The root cause was missing per-sprite Canvas clipping, not CSS overflow. The surrounding map viewport remains overflow-hidden as intended.
- Regression tests verify eye position and facing rotation, two adjacent building clip rectangles at zoom 12 and zoom 3, and balanced Canvas save/restore calls.
- TDD RED: the eye tests first found no eye ellipses and the building test found zero clip calls. The implementation and corrected building context fixture then passed 55 test files / 425 tests, type-check and production build.
- Release metadata now advances to 0.1.34 / service-worker shell v35; post-merge Pages verification remains pending.
