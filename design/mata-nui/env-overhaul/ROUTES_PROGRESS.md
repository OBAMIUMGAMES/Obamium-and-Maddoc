# Climbing network (spec 12-15, 20): progress note

Working note for resuming; ROUTES.md is the deliverable.

## Plan (files)
- tools/matanui/routecheck.mjs: loads the island (structures, props), validates routes/vaults by simulating each fighter
  with the unit-test bench (tests/unit/traversal/fixture.mjs); CLI prints the table.
- tools/matanui/10_routes.mjs: seeded placer: scarp scan, block fit, purposes, selection, vaults; writes
  assets/world/matanui/routes.json with validation from routecheck, then ROUTES.md's registry (routesdoc.mjs).
- tools/matanui/routesdoc.mjs: ROUTES.md registry tables from routes.json (--check).
- src/js/traversal/network.js: routes.json -> buildRoutes data, spots, route list.
- routesData.js: trial courses moved to TRAVERSAL_TEST_ROUTES (CONFIG.traversal.network.testCourses, off).
- sites.js: natural rock modules, logs, boulders, ridges, roots, ice; merged per chunk (THREE.LOD cut-off).
- debugView.js: volumes, anchors, vault boxes, nearest-route list, PageUp/PageDown route tour.
- main.js / matanuiData.js / config.js: small edits only.
- tests/unit/traversal/network.test.mjs (8 tests incl. ROUTES.md registry current); locations.spec.cjs network checks;
  evidence in production/qa/evidence/env-overhaul/routes/.

## Status (2026-12-05, 03:15)
- [x] routecheck.mjs, 10_routes.mjs, routesdoc.mjs; runtime (main.js, matanuiData.js, config, network.js, sites.js, debugView.js)
- [x] The coordinator's session changed routecheck/10_routes for the scanned rock kit's hull colliders and network.js
      routeList (name, tiers, top) - keep those edits.
- [x] Re-placed on the props.bin of 03:03: 61 routes (ta 8, ga 6, po 13, le 9, ko 18, onu 4, kini 3), 63 vaults
      (ta 10, ga 10, po 14, le 16, ko 2, onu 7, kini 4), all pass x3. routes.json now records vaultBudgets.
- [x] Unit tests: 716/717 - the one failure is tests/unit/world/water.test.mjs (other session: water.js imports a
      missing ./spray.js). network.test.mjs (8 tests) passes.
- [x] ROUTES.md (registry generated, counts in hand-written text avoided), TRAVERSAL_SYSTEM.md updated.
- [ ] Integration: scratchpad integ3.sh in background - waits for a buildable tree (build fails on ./spray.js), then
      net-<fighter>, old-<fighter>, other steps; summary integ3-summary.log, ok-<step> markers; re-launch to resume.
      Evidence -> production/qa/evidence/env-overhaul/routes/ (old 02:04 shots moved to scratchpad evidence-0204/).
- [ ] Then: final report (SubagentHandback).

## If props.bin changes again
node tools/matanui/10_routes.mjs (rewrites routes.json and ROUTES.md registry) -> npm test. Evidence shots name ids,
so a re-placed network needs the network integration checks re-run.
