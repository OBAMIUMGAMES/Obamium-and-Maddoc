# Mata Nui environment overhaul: progress checkpoint

The persistent record of the overhaul (the owner's 21-section specification, "COMPLETE MATA NUI ENVIRONMENTAL
OVERHAUL"), committed at every milestone so that work resumes from here after a context or usage limit. The final
report is `design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`. The session's own scratch checkpoint is
`production/session-state/active.md` (git-ignored).

## Baseline

- **Baseline commit: `f18c533`** (build 0.25.0, versionCode 29): the island, traversal and fights as they were before
  the overhaul. To rebuild it: `git worktree add /tmp/base f18c533`, copy `node_modules` in, `npm run build:web` there.
- Baseline APK: 15,768,261 bytes (`builds/toaku-desert-brawl.apk` at f18c533).
- Before pictures and numbers: `node tools/matanui/envshots.cjs --dist=<baseline dist> --out=<dir>` (21 fixed cameras:
  six Wahi and Kini-Nui x ground, distant, dense vegetation). Kept in `production/qa/evidence/env-overhaul/before/`.

## Stages (specification section 19)

| # | Stage | Status | Notes |
|---|---|---|---|
| 1 | Baseline measurements and checkpoint | done | before pictures + numbers: `production/qa/evidence/env-overhaul/before/` (21 cameras) |
| 2 | External asset acquisition | done | tools/envassets (catalog.json, fetch.py, manifest.json: source, page, licence, authors, every file's URL and size; the MD5 is checked at download, not stored). Every source behind a shipped derivative is in the manifest (rock sources checked against rockdetail.json: none missing); the derivative -> source table goes in the final report |
| 3 | Optimisation and LODs | done (flora, rocks) | `flora_kit.py` -> `flora.glb` (6 giants, isle trees, palms, quiver trees, firs, logs, shrubs, ferns, broadleaf, grass, moss; LOD budgets of spec 7) + `foliage.webp/json` + `barkdetail-*`; `scan_rocks.py` -> `scan_rocks.glb` (11 cliffs, 7 boulders, 3 shelves, 2 basalt, 2 stumps, 1 stone, 12 moss rocks: 38 models; 149,647 / 54,967 / 14,919 / 3,643 triangles a set by level) + `rockdetail-n/c.jpg` + `rockdetail.json`. `kits/check.py --strict` passes. Known: lod3 holes on moss_rock_c, boulder_coast_a, stump_a (seen only far away; in the report's limitations); the open backs of cliffs go into the face (06_scatter turns each cliff's front down the slope) |
| 4 | Terrain materials and blending | done | 05_textures.py: 31 of 32 grounds are photographed CC0 scans (PHOTO table; paving still drawn). Ko-Wahi fixed: snow now its own scan's height (the drawn wind-cut layers drew contour lines), glacier ice half drawn / half scan with its plates evened, snow-over-rock at its scan's scale |
| 5 | Rock and cliff overhaul | done | props.js `scan` material (rockdetail atlas, triplanar region stone, own-colour mix, caps); outline (convex hull) colliders for big scanned rocks, the same outline in routecheck.mjs / 10_routes.mjs; rocks with an outline seated at the lowest ground under them (propsData `seatOf`). 06_scatter: cliffs on and about steep faces (downhill-facing, rise test), thinned to 1,043 and gathered into formations for the triangle budget (stage 15), 47 shore shelves, region boulders, 454 coast boulders, 1,172 moss rocks, 592 basalt, 126 stumps (the final scatter); big rocks claim ground before trees |
| 6 | Vegetation and distribution | done | 06_scatter.py rewritten: seeded clusters, hierarchy (giants, trees, young, bushes, ferns, grass, moss, logs), glades, moisture / slope / geology masks, route and entrance protection; 78,917 instances (props.bin MD5 24591d91ca8338370fdd5719ebaa509c), canopy over 20.8 % of the land. props.js: `card` + `scanbark` kinds, plant tail per cell (`smallFrom`) so rings and shadows skip plants beyond their reach |
| 7 | Regional refinement | done | per-region layers in 06_scatter (Ta sparse charred, Ga palms + harakeke + bamboo, Po quiver + scrub, Le giants + ferns + broadleaf + logs, Ko firs + conifers, Kini moss + broadleaf); Ko snow / ice fixed (stage 4) |
| 8 | Climbing routes | done | re-placed after the cliff thinning: 61 routes (ta 8, ga 6, po 13, le 9, ko 18, onu 4, kini 3), every one inside the spec's per-region range, all pass x3 fighters (routecheck.mjs). `design/mata-nui/env-overhaul/ROUTES.md`; re-run `node tools/matanui/10_routes.mjs` whenever props.bin changes |
| 9 | Vault obstacles | done | 73 vaults (ta 10, ga 10, po 14, le 16, ko 12, onu 7, kini 4: ridges, boulders, driftwood, ice, roots, logs, debris) in the same registry; Ko-Wahi's ten more on its ridges and boulders (10_routes.mjs) |
| 10 | Traversal composition | done | 10_routes.mjs purposes (plateau, overlook, waterview, shortcut ...), sites.js natural rock modules |
| 11 | Water, falls and lava | done | water.js + spray.js: falls streaks, lip and boil foam, mist over water falls and steam over lava, distinct ocean / fresh / underground water, a wet shore band (sea), lava crust toward the banks; evidence (24 pictures) in `production/qa/evidence/env-overhaul/water/`. Known: the lava fall blocky up close, a foam band at Naho, the wet band at the sea only |
| 12 | Day/night cycle | done (night retune included) | see "Day and night" below |
| 13 | Remove test geometry | done | trial courses moved to TRAVERSAL_TEST_ROUTES (CONFIG.traversal.network.testCourses, off) |
| 14 | Collision and traversal validation | done | On the final build (`dist-final`, from b98cd87): unit tests 759 pass / 0 fail; `routecheck.mjs` 61 routes and 73 vaults pass for each of the three fighters; network checks 24/24 x3; the 0.25.0 location checks 20/20 x3; other modes 6/6; developer map ok; collision audit: the same 10 village places as the baseline, none new; placed props standing off what is drawn (2+ samples over 0.35 m) 5,746 -> 1,608 (see "Prop solids" below). Lateral climbing (climbing.js `sideStick`, CONFIG.traversal.climb.side) and its check `network-lateral`. Evidence `production/qa/evidence/env-overhaul/routes/`; results in the report's "Regression test results". Again on 0.26.2 (58cfac5): unit tests 771 pass / 0 fail; `routecheck.mjs` all pass; the sites audit's json and the placed audit identical to 0.26.1's (apart from times). Again on 0.26.3 (d45ee52, `$SP/codecheck263.sh`): unit tests 773 pass / 0 fail; routes, the sites audit's json and the placed audit identical to 0.26.2's; the strict kit check passes scan_rocks, flora and ga. Again on 0.26.4 (9646820, `$SP/codecheck264.sh`), and on its final commit at strength 0.7 (1231f0c, 15:09): unit tests 776 pass / 0 fail (`$SP/i11/unit.log`, from the rebuild's run); routes 134 PASS / 0 FAIL, the sites audit's json and the placed audit identical to 0.26.3's; no kit changed since 0.26.3. The in-game checks on 0.26.4 (`$SP/integ12.sh`, from 17:23:12 after the perf runs, two browsers: network and the 0.25.0 list per fighter, logs `$SP/i12/net264-<f>.log`, `old264-<f>.log`, pictures `$SP/i12/routes`): see "In-game checks on 0.26.4" below |
| 15 | Performance | done (0.26.4 against 0.25.0, each run alone on the same day: perf-new 2,677 s, ended 17:23:12, perf-base 1,695 s; memory split on both builds; evidence `production/qa/evidence/env-overhaul/perf/` (a593b38): perf-final.jsonl, perf-base.jsonl, memsplit-final.json, memsplit-base.json; `tools/matanui/memsplit.cjs`; summary `report-src/perf_summary.md`, regenerated from those files byte for byte) | frame triangles (SwiftShader counts: exact; its times are not a phone's): ta-ground 1,017,392 at 368f7ab -> 608,099, ko-ground 792,286 -> 504,799 (f18c533: 457,218 / 293,496). Methods: far cap by on-screen face size (`farFaces`); merged blocks cut to their draw range (`byReach`, `cutBlocks`) with collapsing edges (`fadeEdges`); the mid ring by `midFaces`; a clustered horizon level for scanned rocks (`coarserLevel`, `horizonFaces`); route chunks with clustered far levels judged from their nearest point (sites.js `BoxLOD`, `farFrom` / `farCell`) |
| 16 | Final APK | done: 0.26.4, versionCode 34 (`d929e51`), 34,351,813 B; signature v2+v3 verifies, same signing certificate as 0.25.0 (installs as an update); its web build equals `dist-264` byte for byte (the measured build). Sent to the owner for the Galaxy S24. Phone FPS not measured. | 0.26.3, versionCode 33 (83a757a; version set in b8eaa17): 34,351,813 B, 49,307,058 B in 34 files; its web build is `dist-263` byte for byte (`diff -rq`), the build the after pictures and the performance are taken on. 0.26.2, versionCode 32 (f4f5ca6): 34,347,717 B, 49,305,561 B in 34 files, its web build `dist-262`; it lit Ga-Wahi's flax and bamboo dark (fixed in 0.26.3). 0.26.0, versionCode 30 (a251ac2) drew every scanned rock past its near levels white (fixed in 1bdf39c); 0.26.0 and 0.26.1 (versionCode 31, 391d93e) drew the palms near-black and the far trees dark (fixed in cafbb6a, 612767a, 58cfac5) |

## The far rocks drawn white in 0.26.0 (stages 5, 14 and 15)

- **Seen:** the 0.26.0 after pictures showed pale and white rocks and blocks past the ground (Ta-Wahi, Ga-Wahi; in
  every distant view). **Cause:** the merged rings (mid, far, horizon) colour a scanned rock with its detail cell's mean;
  `rockdetail.json` keeps the means as bytes and `props.js` read them as 0..1 sRGB, so every one clamped to white. The
  near instanced levels were right (their shader reads the picture). Came in with 368f7ab.
- **Fixed in 1bdf39c:** `sheetMeans(cells, SHEET_FULL.rock | .bark)` in `src/js/world/propsData.js`; three regression
  tests in `tests/unit/world/props.test.mjs`, the units one watched failing on the old reading. 762 unit tests pass.
  The web build differs from 0.26.0's only in `game.js` (125 B); the world module is byte for byte the same.
- **Taken again on 0.26.1 (`OUT=dist-fix npm run build:web`):** the 35 after pictures (21 by day, 14 at night) with
  `envshots.cjs --night --shotTimeout=900`, the comparison sheets (`envcompare.py`), Horde and VS
  (`other-modes.spec.cjs`), the developer map (`devmapshots.cjs`), the memory split at the beach start, the performance
  scenes of both builds (`perfscenes.cjs --run`; the baseline's in full), then the APK. The in-game route and location
  checks stay as run on 0.26.0: nothing they check reads the rings' colours.

## The palms and far trees drawn black in 0.26.0 and 0.26.1 (stages 7, 14 and 15)

- **Seen:** in the 0.26.1 after pictures both palms' fronds were near-black at every distance in daylight (Ga-Wahi's
  shore and dunes most of all); far trees (220-400 m, every model) drew near-black from some sides; past 400 m the
  horizon sheet drew the dunes' palms and every tree standing alone as black pyramids.
- **Cause 1, the palms' cards (the flora kit, not the game):** `tools/envassets/flora_kit.py` lit a palm's fronds
  outward from the flat crown's own centre, which turned every drooping frond's normal to the ground; the game lights
  a card by its normal from either side, so they were lit from below only, and they took the crown's darkest occlusion
  (dark 0.55, low 0.3) on top. The kit's crown colour, which the horizon sheet draws a crown with, came out as dark
  (luminance 0.022).
- **Fixed in cafbb6a:** the fronds lit outward from a point 0.6 crown radii under the crown (`PALM_LIGHT_DROP`), with
  the other trees' occlusion (`PALM_AO`); the kit rebuilt (only palm_a and palm_b differ in `flora.glb`), their views
  redrawn in `foliage.webp` (`flora_kit.py impostors --only=palm_a,palm_b`), their crown colour exported again
  (`island.json`, `regions.bin`). Noon light on the palms' cards 0.084-0.120 -> 0.454-0.472 (the other models' lowest
  0.251); crown luminance 0.022 -> 0.038. Two regression tests in `tests/unit/world/props.test.mjs`, both watched
  failing on the old kit.
- **Cause 2, every tree's far level (lod3, the impostor: two or three crossed upright cards):** (a) the cards'
  normals leaned to the one side each card faces (+z, +x; blended half way to it): a card is seen and lit from both
  sides, and with the sun on the other side the tree took none of it (mean max(n.L, 0) 0.00 against 0.53 with the
  sun 20 degrees up; 0.13 of the best side at 45); (b) its pictures were rendered lit, under Blender's white sky,
  over cards whose colour already holds their occlusion: the occlusion twice, 2-5 times too dark (isle trees 0.019
  against their cards' 0.046 from the side). (c) Past 400 m every crowned tree became the sheet, which raises a
  dark pyramid over a tree whose crown touches no other.
- **Fixed in 612767a (0.26.2):** (a) the impostor cards' normals are the crown's outward directions only
  (`impostor()`, `quad(normals=)`): min/max over the sun's azimuth 0.88-1.00; (b) the impostor views rendered unlit
  (`flora_sprites.py` `"unlit": true`: an emission of the colour, no light), 1.3-2.6 times brighter, equal to the
  cards' own colour seen from the side (firs 0.051 against 0.050); (c) a crowned tree where the canopy at its foot
  closes less than 0.6 of the sky, and every palm, is `KIND.LONE` (`propsData.js instanceKind`,
  `CONFIG.matanui.props.sheet.canopy/apart`): no part of the sheet, it keeps its far picture out to its reach in the
  horizon ring (a card material there); 97% of the trees touching no other crown, 18% of those touching five or more.
  `flora.glb`: only the lod3 cards' normals (and windings, which follow them; the cards are two-sided) differ;
  `foliage.webp`: only the impostor views differ beyond re-encode noise (outside them mean 1.9, max 18 of 255, a
  plain re-encode 2.0 and 22; alpha identical); the island's data unchanged. Five regression tests, each watched
  failing on the old kit or code.
- **Checked in the game (`black2.cjs` on the 612767a build, `$SP/palm/b4` against `b3`):** Ga-Wahi's ground and
  distant cameras: the dune ridge's black blob is lit palms, the shore palms green, no pyramid on the horizon;
  no dark vertex in view in any ring (7 out of view in the distant camera's mid ring, as on 0.26.1); Ta-Wahi's ground camera 604,461 triangles / 217 draw calls (608,099 / 204 on 0.26.1),
  Ga-Wahi's ground 244,148 / 148 (231,390 / 141), distant 370,610 / 191 (356,583 / 186): the lone trees' far
  pictures in the horizon ring, in blocks of their own.
- **Zero normals (this commit):** the probe also counted vertices with a zero normal in the horizon ring (1,344 at
  Ga-Wahi's ground camera, 0 on 0.26.1): the island's snow conifers (`ko.glb` conifer_a/b) carry 2 at their far
  level, on no face, so they draw nothing, and they now stand in the horizon ring when alone. One real case:
  `isle_tree_b`'s bark has one at its three nearest levels, a corner of one face, lit NaN (black) by the rings'
  vertex shader (`normalize(0)`). `parseKit` now gives such a vertex the up direction (`mendNormals`); two
  regression tests (`props.test.mjs`), watched failing (11 levels in 2 kits) before the fix. 771 unit tests pass.
- **0.26.2 (`dist-262`, with the zero-normal guard):** the unit tests, the route validation and the collision
  audits ran, and the APK was built (f4f5ca6). Its after pictures were stopped part way (`$SP/i10-262/`) when the
  kit check found Ga-Wahi's flax and bamboo (next section); everything is taken on 0.26.3 instead.

## Ga-Wahi's flax and bamboo drawn dark (0.26.3)

- **Found:** `check.py` over every kit (once the far cards' side-on normals were no longer counted as turned:
  `SIDE_ON`, `check_test.py`): the turned faces were all `ga.glb` leaves, 250 of the flax's 302 triangles and 122 of
  the bamboo's 930; nearest level 178/192 (flax) and 96/140 (bamboo). Six tiny faces elsewhere (`spire_a` 3,
  `slab_a` 2, `charred_stump` 1). Only `harakeke_a` (2,478 placed) and `bamboo_a` (1,001) of the placed models have
  `leaf` parts; `le.glb` (giants, trees, palm) is bundled with no instance.
- **Cause:** (a) `kitlib.leaves()` leaned normals out from the crown's middle but kept each blade's winding, and
  the game lit a leaf's back with its normal turned round (three.js DoubleSide): a blade wound against its normals
  was lit as facing away from either side. (b) The flax's middle 0.8 m up: 41 % of its nearest level's normals
  faced down (lowest -0.88). Rewinding alone (`$SP/gafix/probe263`, `am263`) drew it DARKER (0.69x at 14:48).
- **Fix (`be50985`):** `CROWN_LIT = {card, leaf}` and `backNormal(kind)` in `propsData.js`;
  `props.js` defines `MN_CROWNLIT` for those kinds (no flip on the back) and the rings' back copies of a leaf keep
  its normal. `kit_ga.py`: the flax's middle at (0, -0.1, 0), its foot (normals' y: least 0.50, mean 0.83). The
  bamboo keeps (0, 5.5, 0). `kitlib.leaves()` winds each triangle the way its normals lean (ga 380, le 2,713
  triangles). Tests: `props.test.mjs` (CROWN_LIT/backNormal; flax normals y > 0.3), both watched failing (132 of
  288 at or under 0.3); `kitlib_test.py` (3); `check_test.py` (3). 773 unit tests pass; route validation and both
  collision audits identical to 0.26.2's (`$SP/codecheck263.sh` -> `$SP/i10`).
- **Seen (`$SP/gafix`):** ga-dense at 14:48, the flax's changed pixels 2.8x brighter (0.030 -> 0.083 luminance; the
  darkest tenth 0.005 -> 0.024); ga-ground has no flax or bamboo in view (byte-identical). Counts identical at
  both cameras. At 10:30 (sun behind the camera; `fixam263` vs `am262`): 2.7x (0.036 -> 0.099; darkest tenth
  0.0036 -> 0.023). Still to see: the bamboo stand at (685, -425) from east and west
  (`bamboo-<262|263>-<14.8|10.5>`, `bambooshots.cjs`), for `@@BAMBOO@@` in part3.
- **Next:** judge the bamboo; `$SP/integ10.sh pics dist-263` (bg), then `perf dist-263` ALONE; `$SP/file263.sh`;
  perf summary; the APK 0.26.3 (`npm run build:apk`, dist == dist-263, `git add -f` the APK); the fix sheets
  (`fixes/black-palms.jpg`, `fixes/flax.jpg`) and `extra.json` (`flax_commit`, `flax_sheet`, `fix2_sheet`, `apk*`);
  assemble the report (`assemble.py ... $SP/i5 $SP/i9 $SP/i10 ...`); replace `@@BAMBOO@@` in part3. `flax_commit` is
  in `extra.json`. `dist-263` was built from `be50985`'s tree (ga.glb and le.glb rebuild byte for byte).

## Le-Wahi's canopy drawn near-black from below (0.26.4)

- **Found:** 0.26.3's after picture `le-ground.jpg`, brightened 3x: the dark mass over the fighter is a crown full of
  leaves, lit only where it faces the sun (the canopy band's non-sky pixels: sRGB (13, 16, 6) on 0.26.3, (8, 18, 3)
  but with sky between the crowns on 0.25.0).
- **Cause:** a crown is lit by its normal (`MN_CROWNLIT`), which leans out from its middle; the sun lit a leaf by
  max(n . sun, 0), so the underside and the side away from the sun took only the hemisphere's ground light (Le-Wahi:
  ground 0.16, sky 0.95, sun 1.75 in luminance; a leaf facing the ground got 0.06 of a sunlit top's light).
- **Fix (`41024cc`):** `sunOn(nl, kind, through)` and `ringNormalLength(kind)` in `propsData.js`;
  `CONFIG.matanui.props.through` 0.5 (0.7 since `1231f0c`); `props.js` FRAG_LIGHT adds `uThrough` x the sun on the far side for
  `MN_CROWNLIT` (not through the shadow map), the rings store a crown's normals at half length and light them through
  (`dot(normal, normal) < 0.5`); cache keys prop-8 / ring-7. Tests: 3 in `props.test.mjs`, watched failing (0.116 <
  0.2 in the sea region, sunOn 0 for a leaf from behind, no crown flag). Version 0.26.4 / versionCode 34 (`264bab8`);
  `dist-264` from `b0b4393` (game.js +948 B; world/matanui.js identical in size).
- **Strength probe** (`$SP/canopy/through.cjs`, uThrough set live on `dist-264`, 0.26.3 from `dist-263`; measured
  by `$SP/canopy/measure2.py`: the top 35 %'s non-sky pixels, linear luminance; sky = blue above green, above red
  by more than 20 and above 64, or luminance above 0.35 with blue >= red. The first mask, `measure.py`, missed half
  the baseline's sky): le-ground median 0.0015 on 0.26.3, 0.0028 / 0.0035 / 0.0044 at 0.35 / 0.5 / 0.7, the
  baseline 0.0041 (p25: 0.0006, 0.0015, 0.0018, 0.0022; baseline 0.0025; 459b383's committed after picture: median
  0.0015, p25 0.0007); le-ground-up 0.0024 on 0.26.3, 0.0033 / 0.0037 / 0.0041 at 0.35 / 0.5 / 0.7 (mean sRGB
  (12, 16, 5) -> (16, 20, 6)). Rule set before the look-up pictures: 0.7 if it does not make the undersides glow
  looking up (`le-ground-up`), since it gives the forest floor's ceiling the baseline's light; else 0.5.
- **Decided: 0.7** (`1231f0c`): looking up at 0.7 the undersides are a deep green with the leaves' structure, no
  glow (`$SP/canopy/grid-up.jpg`); Ga-Wahi's bamboo against the sun at 0 / 0.5 / 0.7 (`$SP/canopy/t264g`,
  `bamboo-0-07.jpg`) unchanged, no glow. Unit tests 776 pass (`$SP/i11/unit-07.log`). The probe's le-dense camera is
  a palm beach (no canopy): stopped before its 0.35-0.7 pictures; the fix sheet uses le-ground and le-ground-up.
- **Done:** the chain (rebuild, code checks, pictures, perf) ended 17:23:12; the APK (d929e51), the fix sheet,
  extra.json, the evidence and the performance summary are committed (8193607, a593b38).

## In-game checks on 0.26.4 (stage 14, the last step)

- **Running** (`$SP/integ12.sh`, from 17:23:12; steps in `$SP/i5/summary.log`, each skipped on a re-run if
  `$SP/i12/ok-<step>` exists): `net264-<fighter>` (`--only=network --shots=$SP/i12/routes`) beside `old264-<fighter>`
  (the 0.25.0 list, 19 checks + no page error), for toaku, tahu, dreadnought. Last run on 0.26.0: 24/24 and 20/20 x3.
- **Queued after it** (`$SP/integ13.sh`, detached, starts when integ12 ends; logs `$SP/i13/`): the older world checks,
  last run on 0.23.0 / 0.24.0 and never on the overhaul: `smokecheck.cjs` (horde, VS, island run, map, PERF
  overlay) then `combatcheck.cjs` (every fighter's moves and ultimate, the camera never in rock), beside
  `popin.spec.cjs --dist=dist-264`. `dist` equals `dist-264` (checked). `collision.spec.mjs` (no browser) ran at once:
  `$SP/i13/collision-spec.log`. Their results go into the report's regression table and the evidence.
- **Result (18:12):** network 24/24 and the 0.25.0 list 20/20 for each of the three fighters; collision spec 6/6.
  Filed in `production/qa/evidence/env-overhaul/checks-264/` as `.txt` (the repository ignores `*.log`) with one
  contact sheet per fighter (cd93393 and the next commit).
- **integ13 result (18:43):** pop-in 13/13; smoke 2 PROBLEMs (map mark), combat 17 (12 x "a punch took nothing",
  toaku tunnel "ultimate did not start", toaku temple camera "in something built" 3/322, 3 light changes).
- **Classified (integ14, `$SP/integ14.sh`, logs `$SP/i14/`):** the same two scripts (unchanged since f18c533) on
  0.25.0 (`$SP/base`): smoke250 the same 2 map problems; combat250 the same punch, tunnel-ultimate and temple-camera
  problems; no light problems (no day there). Causes: map = he coasts 0.89 m after the map closes (traversal) and the
  check read his position after; punch = enemies appear 3.2 m away the frame the punch is pressed, fight keys ignored
  until an enemy is within 24 m (TRAVERSAL_SYSTEM.md "The two HUDs"); tunnel ultimate = a dodge turned him to the wall,
  enemies put down beyond the wall, on the surface 37-41 m up (`$SP/diag/tunneldiag.log`: the dodge turned him -1.57 -> 2.35 rad), fight HUD gone; amended run: the ultimate starts; lights = the island's clock ran during the 26 min run.
- **Checks amended (505fa93, 9242144 and the next commit):** smokecheck map compares the mark with where he stood
  while the map was open (`markOff`, `ranOnAfterClosing`); combatcheck holds the clock (`map.day.pause`), puts enemies
  down along `face0`, steps one frame in `fresh()`, prints the hour and notes. map264-amended and map250-amended: no
  problems. **combat264-amended (19:20, 1610 s): no problems**, 12 runs; 3 notes of one enemy put down >2 m off his
  feet (toaku tunnel, dreadnought temple and tunnel).
- **Kini-Nui camera (camdiag3, `$SP/diag/make_camdiag3.py` -> `camdiag3.cjs`, log `camdiag3-temple.log`, frames
  `$SP/diag/shots3/`):** the 3 samples are inside Kini-Nui's solid 9 (8 corners, top 67.7, the strip along the
  platform's south side) while the stone drawn under the camera is the platform's sloped side at 63.8-64.2 m: the
  camera is 3.3-3.9 m above anything drawn (also `$SP/diag/kinidrawn.log`, ray cast after the fact). A check
  artifact (it reads solids, not what is drawn). The earlier camdiag hung on `page.screenshot` inside
  `page.evaluate` (fixed: the frame is read from the canvas with `toDataURL` in the same task as `renderOnly`).
- **Report:** `assemble.py` writes the tunnel cause, the camera cause (`cam_diag` from `kini-nui-camera.txt`), the
  light drift with the clock held (`held_light_drift`) and the summary (`older_summary`) from the filed logs.
- **Done (19:30):** `bash $SP/file-checks264.sh` filed every log as .txt, the diagnostics (`kini-nui-camera.txt`,
  its three frames and its script as `kini-nui-camera.cjs.txt`; `tunnel-enemies.txt` and `tunnel-enemies.cjs.txt`),
  the sheets, the smoke pictures and the README. The report was assembled with no `{{` left and committed: it had
  been assembled locally only until now, and is in the repository from this commit on. `npm test` 776/776;
  `tools/matanui/checksheet_test.py` passes; every local link in the report resolves to a tracked file.
- **Not verified here (to tell the owner):** the frame rate on a phone; a phone's GPU and Android's WebView (every
  picture and time is SwiftShader's); the APK installed and started on a device (its signature and certificate are
  verified, its web build is the one measured); memory on the phone (no heap snapshot). The combat check's camera test
  reads the solids, not what is drawn.
- **To regenerate the report:** `python3 production/env-overhaul/report-src/assemble.py .
  production/qa/evidence/env-overhaul/checks-264 $SP/i9 $SP/i10 $SP/i11 design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`
  (`$SP/i9` to `$SP/i11` are scratch folders of this session: the report's "How to regenerate, and how to resume"
  says what each holds).

## Decisions so far

- Network: the session's environment allows api.polyhaven.com, dl.polyhaven.org, opengameart.org, ambientcg.com and
  acg-download.struffelproductions.com. Requests use a generic User-Agent (no personal or project details).
- Source assets live in `tools/envassets/cache/` (git-ignored); only optimised derivatives enter `assets/`.
- Optional conifers: `pine_tree_01` (914 MB of source) and `pine_sapling_medium` (255 MB) skipped as too heavy;
  `fir_sapling_medium` (74 MB) fetched for Ko-Wahi.

## How to resume

1. Read this file, then `production/session-state/active.md` if it exists.
2. `git log --oneline f18c533..HEAD` shows what the overhaul has committed.
3. `python3 -I tools/envassets/fetch.py` restores the asset cache (skips what is there).
4. Continue at the first stage not marked done.
