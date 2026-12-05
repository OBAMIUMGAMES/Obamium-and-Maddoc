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
| 14 | Collision and traversal validation | done | On the final build (`dist-final`, from b98cd87): unit tests 759 pass / 0 fail; `routecheck.mjs` 61 routes and 73 vaults pass for each of the three fighters; network checks 24/24 x3; the 0.25.0 location checks 20/20 x3; other modes 6/6; developer map ok; collision audit: the same 10 village places as the baseline, none new; placed props standing off what is drawn (2+ samples over 0.35 m) 5,746 -> 1,608 (see "Prop solids" below). Lateral climbing (climbing.js `sideStick`, CONFIG.traversal.climb.side) and its check `network-lateral`. Evidence `production/qa/evidence/env-overhaul/routes/`; results in the report's "Regression test results". Again on 0.26.2 (58cfac5): unit tests 771 pass / 0 fail; `routecheck.mjs` all pass; the sites audit's json and the placed audit identical to 0.26.1's (apart from times). Again on 0.26.3 (d45ee52, `$SP/codecheck263.sh`): unit tests 773 pass / 0 fail; routes, the sites audit's json and the placed audit identical to 0.26.2's; the strict kit check passes scan_rocks, flora and ga. Again on 0.26.4 (9646820, `$SP/codecheck264.sh`), and on its final commit at strength 0.7 (1231f0c, 15:09): unit tests 776 pass / 0 fail (`$SP/i11/unit.log`, from the rebuild's run); routes 134 PASS / 0 FAIL, the sites audit's json and the placed audit identical to 0.26.3's; no kit changed since 0.26.3 |
| 15 | Performance | in progress (0.26.4 at through 0.7, `dist-264` rebuilt by `$SP/chain264.sh rebuild` (15:05), then `$SP/integ11.sh pics dist-264` (35 cameras, with the 7 second dense cameras on both builds in the same two streams), `perf` ALONE (other modes, developer map, memory split on both builds, the new build's scenes); the baseline's scenes are integ10's (`$SP/i10/perf-base.log`, 0.25.0, done 14:26). Then `$SP/file264.sh` and `$SP/filedense.sh`) | frame triangles (SwiftShader counts: exact; its times are not a phone's): ta-ground 1,017,392 at 368f7ab -> 608,099, ko-ground 792,286 -> 504,799 (f18c533: 457,218 / 293,496). Methods: far cap by on-screen face size (`farFaces`); merged blocks cut to their draw range (`byReach`, `cutBlocks`) with collapsing edges (`fadeEdges`); the mid ring by `midFaces`; a clustered horizon level for scanned rocks (`coarserLevel`, `horizonFaces`); route chunks with clustered far levels judged from their nearest point (sites.js `BoxLOD`, `farFrom` / `farCell`) |
| 16 | Final APK | in progress (0.26.4: version set in 264bab8, strength 0.7 in 1231f0c; the APK rebuilt by `$SP/rebuild264.sh`, its web build to equal `dist-264`; the APK built at 0.5, superseded, is in `$SP/apk264-t05/`) | 0.26.3, versionCode 33 (83a757a; version set in b8eaa17): 34,351,813 B, 49,307,058 B in 34 files; its web build is `dist-263` byte for byte (`diff -rq`), the build the after pictures and the performance are taken on. 0.26.2, versionCode 32 (f4f5ca6): 34,347,717 B, 49,305,561 B in 34 files, its web build `dist-262`; it lit Ga-Wahi's flax and bamboo dark (fixed in 0.26.3). 0.26.0, versionCode 30 (a251ac2) drew every scanned rock past its near levels white (fixed in 1bdf39c); 0.26.0 and 0.26.1 (versionCode 31, 391d93e) drew the palms near-black and the far trees dark (fixed in cafbb6a, 612767a, 58cfac5) |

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
- **Running** (15:05, detached: `setsid nohup bash $SP/chain264.sh rebuild`, log `$SP/i11/chain.log`, steps in
  `$SP/i5/summary.log`): `rebuild264.sh` (tests, dist-264 at 0.7, APK, dist == dist-264: `$SP/i11/rebuild.log`), the
  code checks (`codecheck264.sh`), `integ11.sh pics` (f1 then the dense cameras on 0.25.0, beside f2 then the dense
  cameras on 0.26.4), `dense` (skipped: both steps pass in pics), `perf` ALONE. To resume after a stop: run
  `bash $SP/chain264.sh` again (no `rebuild` if `$SP/i11/rebuild.log` says dist == dist-264); each integ11 step with
  an `ok-<step>` file in `$SP/i11` is skipped.
- **Next:** commit the APK (`git add -f builds/...`) once rebuild.log says dist == dist-264; the fix sheet
  (`python3 -I $SP/canopy/sheet.py $SP/canopy/t263 $SP/canopy/t264 0.7 production/qa/evidence/env-overhaul/fixes/canopy.jpg le-ground:0.62,le-ground-up:0.75`);
  extra.json (`$SP/doc/canopy_extra.py`, "70 %", the lum text from `$SP/doc/canopy_lum.txt` with the after
  picture's numbers); after the chain: `$SP/file264.sh`, `$SP/filedense.sh`, the evidence commit, perf_summary.md,
  tables.md, the memory figures, assemble the report.

## Day and night (stage 12)

- `src/js/world/daynight.js`: the clock (48 real minutes a day, CONFIG.matanui.daynight), the sun on the equinox
  path at latitude 23 N (east at 6:00, 67 degrees south at noon, west at 18:00), the full moon 12 h behind, the six
  phases with 'phase' / 'hour' events, the look of each hour blended from keys (15:00 bends nothing: the designed
  look), pause / set / hurry, the hour kept in localStorage with the journey (`matanui.daynight`).
- `src/js/world/horizon.js` + `assets/world/matanui/sky.bin` (03_export.py "THE HORIZON"): the island's horizon at 8
  bearings for a 6 m grid; every lit shader (ground, props, structures, water) shades by the light's real bearing and
  height (`mnSky`), the CPU reads the same numbers. surface.png alpha is now the canopy's shade only.
- `atmosphere.js`: `bendAir` (the region's air bent by the hour; nothing underground, so Onu-Koro keeps its light),
  sun/moon discs, twilight glow, stars, the light's colour and power, `lighting` for the props rings (now lit per
  vertex on the GPU), shadow casters picked along the current light (refill when it turns more than 2 degrees).
- Villages' own lights (structures `glow` / halo) shine `night` [0.35, 1.6] more after dark.
- HUD clock under the place name; developer keys F7 / Shift+F7 (an hour on / back), F8 (stop / run the clock), F9
  (speed 1 / 10 / 60); pause menu chip TIME (+3 h). Tests: `tests/unit/world/daynight.test.mjs` (14).
- `tools/matanui/envshots.cjs` takes its plain shots at 14.8 (where the old fixed sun stood) and `--night` at 22:30.
- Night retune (after the first night shots: sand warm and bright, water turquoise, fighters daylit, Le-Wahi floor
  black in the filmic curve's toe): `src/js/world/nightGrade.js` - a grade on three.js's tone-mapping step (every
  built-in material shares one uniform; water.js asks for it): colours toward moonlit blue by the hour's `grade`,
  bright lights keep their colour, blacks lift by `lift`. The fighters' reflection maps (daytime skies) scale by the
  hour's `reflect` (main.js `syncReflections`). Night keys: ambient 0.8, moon 0.22, water 0.16, grade 0.62.
- Builds for checks while another check runs from dist/: `OUT=dist-probe node tools/build-web.mjs`.

## Prop solids (stages 5 and 14)

- What stops a body at a rock or a giant tree is fitted to what is drawn at a body's height (`tools/matanui/solids.py
  fit_prop`, run by 06_scatter `fitted_parts`; props.json `parts` + `tiers`): convex pieces in tiers up its sides, so
  where a slope has buried a rock to its shoulder a body meets its shoulder, not its foot. FIT per kind in 06_scatter
  (step, agree, tol, cap): rock 0.2 / 0.12, cliff 0.75 / 0.25 / 0.3, shelf 0.3 / 0.15 / 0.3, giant 0.5 / 0.2 / 0.25 up
  to 4.5 m; a rock less than a step tall is fitted at thirds of its height. 2,537 pieces in all.
- In the game (propsData `propObstacles`, `pieceNear`): only the tiers the ground (or a deck: a village's floor, a route
  module) just outside a piece brings a body to; the last `stepOver` 0.3 m under a top is stepped over.
- Streamed (propsData `solidStream`, CONFIG.matanui.props.solid { reach 150, release 225, ms 1.5, now 48 }): a cell's
  solids are made nearest cell first within 1.5 ms a frame (at once within 48 m), and taken back from the ground
  (ground.js `removeObstacle`, O(1)) once he is 225 m from it. Tour of the densest rock fields at 12 m/s (node, this
  machine; scratch `streamsim.mjs`): p99 0.35 ms a step, at most 13,957 obstacles held, +5.6 MB heap; the heaviest
  instance (a coast cliff) 2.7 ms warm, made in one go.
- `node tools/matanui/collisionaudit.mjs --placed`: placed props with 2 or more samples standing off what is drawn by
  more than 0.35 m: 5,746 with the outline (convex hull) solids, 4,713 with the first one-tier fit, 1,608 now (open
  samples 26.8 % -> 2.85 %). Worst left: boulder_coast_a (13.8 %, its hollow sides), cliff_namaqua_a/b, moss_rock_d/e/j
  (7-10 %).
- After any change to the kits or 06_scatter: re-run 06_scatter (props.bin md5 must stay
  `24591d91ca8338370fdd5719ebaa509c` unless the placement is meant to change), then 03_export.py (or copy
  `tools/matanui/out/props.json` into island.json's `props`, which is all it changes), then `routecheck.mjs`, the two
  audits and `npm test`.

## Developer route map (spec section 20)

- Pause menu chip TRAVERSAL (or F6) turns on the traversal debug view; the world map then shows the developer layer:
  every route (triangle, line to its mantle top), vault (diamond) and ladder (bar with rungs) on its layer (surface or
  underground), coloured by validation status, with a legend of counts. Tap a mark for its card (region, kind, id,
  purpose, tiers, height, status, distance and bearing); GO THERE teleports to it (routes and vaults by
  `trav.teleport(id)`, ladders to their foot).
- Code: `mapView.js` devMarks / devCounts (tested), `worldMap.js` setDev and the layer, `main.js` mapDevLayer /
  toggleTravDebug, CONFIG.matanui.map.dev. Check: `node tools/matanui/devmapshots.cjs --dist=<dist>` (pictures to
  `production/qa/evidence/env-overhaul/devmap/`).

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
