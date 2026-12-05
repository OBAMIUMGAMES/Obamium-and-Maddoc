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

## Status (2026-12-05)
- [x] routecheck.mjs  - [x] 10_routes.mjs  - [x] runtime (main.js, matanuiData.js, config, sites.js, debugView.js)
- [x] re-placed after the coordinator's flora-kit props.bin (06_scatter): 63 routes (ta 8, ga 6, po 13, le 9, ko 18,
      onu 5, kini 4), 62 vaults (ta 9, ga 10, po 14, le 16, ko 4, onu 5, kini 4), all pass x3 (toaku, tahu, dreadnought)
- [x] sites.js restyle: lighter palettes, broad patches/streaks, rounder edges (0.4), sides flare outward only
- [x] unit tests: 709 pass (traversal 83); build OK (only the other session's duplicate-key warnings in main.js)
- [x] ROUTES.md written (registry generated), TRAVERSAL_SYSTEM.md updated (Files, Routes, Debug, Permanent routes, Limitations)
- [ ] integration: scratchpad integ.sh running in background (net-<fighter>.log, full-<fighter>.log, other.log,
      integ-summary.log in the session scratchpad); evidence -> production/qa/evidence/env-overhaul/routes/
- [ ] after it: add the evidence results to ROUTES.md (Validation section), final npm test + build:web, report

## If props.bin changes again
node tools/matanui/10_routes.mjs (rewrites routes.json and ROUTES.md registry) -> npm test. Evidence shots name ids,
so a re-placed network may need the network integration checks re-run.
