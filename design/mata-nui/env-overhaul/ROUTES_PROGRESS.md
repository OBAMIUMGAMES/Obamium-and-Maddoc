# Climbing network (spec 12-15, 20): progress note

> **Superseded (corrective integration pass, 0.27.0).** The network this page records - cliff modules and vault
> boxes placed by `tools/matanui/10_routes.mjs` into `routes.json` - was removed from normal play. The island's own
> steep ground and rocks are climbed, and its rocks, logs and stumps vaulted, as they are; see `ROUTES.md`. This page
> is kept as the history of that network.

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

## Status (2026-12-05) - Ko-Wahi vault pass done, handed back
- [x] Network: 61 routes (ta 8, ga 6, po 13, le 9, ko 18, onu 4, kini 3), 73 vaults (ta 10, ga 10, po 14, le 16,
      ko 12, onu 7, kini 4). 10_routes.mjs SPARSE pass for Ko (its own rng, after every other pass): other regions'
      entries byte-identical; Ko: ko_v01 renamed, ko_v03-ko_v12 new, ko_r03 / ko_r15 sequences start with a vault.
- [x] sites.js: Ko obstacles snow-covered; debris uses the region's rock (timber pieces only in Onu-Wahi).
- [ ] Browser checks: the coordinator runs them. Do not launch browser runs from this task.

## If props.bin changes again
node tools/matanui/10_routes.mjs (rewrites routes.json and ROUTES.md registry) -> npm test. Evidence shots name ids,
so a re-placed network needs the network integration checks re-run.
