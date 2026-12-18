# Ta-Koro rebuild: evidence

Branch `threejs/reborn` (from 0.30.0, 2541464). Design record: `design/levels/ta-koro.md`.
Every picture was taken in the built game (`node tools/build-web.mjs`, then
`node tools/matanui/koroshots.cjs <out> --site=ta_koro`) in headless Chromium with SwiftShader at 1280 x 720.
**These are not phone measurements: no frame rate on Android is claimed.**

## Files

| File | What it shows |
|---|---|
| `after-*.jpg` (26) | The rebuilt village. Aerial; approach from the shore; the bridge from the lake; on the bridge with Dreadnought and Toaku; the gate; gate court and main stair; plaza and hearth; west ward streets; ramparts; a watchtower; the arena; the forge; the sanctum of Vakama; the foundations on the lake; two lavafalls; masonry and lava close-ups; sunset; night (plaza, from the shore); wireframe; collision views (gate, plaza); LOD at 600 m and 1600 m |
| `before-after-*.jpg` (10) | The same camera on 0.30.0 (left: old village, old Toaku) and on the rebuild (right) |
| `stats-before-after.txt` (structure triangles in view down 2.5k-8.4k, draw calls up 3-9) | Draw calls, triangles, shadow triangles and structure triangles for every camera, before and after |
| `walkcheck-all-sites.txt` | `node tools/matanui/walkcheck.mjs`, all sites, 5 bodies (villager, bohrok, Super Tahu, Toaku, Dreadnought): exit 0 |

## Checks run on the final data

- `walkcheck --site=ta_koro --strict`: every body arrives by the bridge, 0 of 72 directions leave the rock (all by
  the way out), 12 of 12 stairs climbed, `ta_koro_critical_path` 238 m to 23 m, `ta_koro_rampart_front` 82 m and
  `ta_koro_rampart_circuit` 537-540 m to 22 m, for all 5 bodies.
- All-sites walkcheck: exit 0 (file above).
- `traversecheck --write`: 56 climbs (56 pass), 5 places without one, 31 vaults; all pass.
- Unit tests: `node --test $(find tests/unit -name '*.test.mjs')` 1049 / 1049.
- Python: checksheet, envcompare, kits/check, kits/kitlib tests pass.

## Reading the pictures

- **No spikes.** The old village's pointed roofs and spires are gone. The basalt column tiers and clusters that were
  tried round the rock showed as dark points against the terrain's bank and were removed before these were taken.
- **Collision views** (F4 in game): red = solids at body height, yellow = railed edges, green = walkable decks.
- **Known look issues**, listed in the design record section 10: the lavafalls are short sheets on the bank; the forge
  hood's underside is black; the night bridgehead has no lit windows; the dotted sea seam in `after-from-1600-m.jpg`
  is pre-existing (the same in 0.30.0).
