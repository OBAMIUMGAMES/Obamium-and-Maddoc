
---

## Performance

**Method.** The final build (0.26.4) and the baseline (`f18c533`, 0.25.0) were measured on the same machine on the
same day, with the same scripts and the same fixed cameras. The timed runs (`perfscenes.cjs`) ran alone, one build
after the other. The pictures were taken two runs at a time, which changes none of their counts; their times are not
compared. Headless Chromium draws with SwiftShader, its software WebGL2, at 1170 × 540 CSS pixels and a pixel ratio
of 1.

- **Exact counts:** the frame's triangles and draw calls, and what the scene holds: its textures and their memory,
  and the island's geometry buffers. A camera taken first in a session gave the same counts twice. A camera taken
  after other places can differ a little, because the island may still hold some of what it streamed for the place
  before: Ko-Wahi's ground camera on 0.25.0 gave 293,496 and 295,087 triangles in two runs (0.5 %).
- **The JS heap**, measured after a full collection. The number of live shader programs is not compared: it depends
  on what the session drew before (the same camera gave 77 and 85 in two runs).
- **CPU times**, which only compare the two builds on the same frames. They are not a phone's frame times, and no
  frame rate on Android is claimed from them.

The scripts:

- `tools/matanui/envshots.cjs`: the 21 cameras of the before-and-after pictures (ground third-person, distant and
  dense vegetation, in each Wahi and at Kini-Nui), at 14.8 h, where the old fixed sun stood.
- `tools/matanui/perfscenes.cjs`: 12 scenes in the villages and the densest places, two straight runs at 7, 14 and
  28 m/s, the load times and the heap.

The raw results are in `production/qa/evidence/env-overhaul/perf/` (`perf-final.jsonl`, `perf-base.jsonl`) and in
the two `envshots.json` files, in `before/` and `after/`.

### In short

{{PERF_SUMMARY}}

### At the 21 cameras

Triangles and draw calls of the frame, the textures that the scene's materials refer to (MB) and the island's
geometry (MB). The texture figure leaves out the four detail textures that only the compiled rock and bark shaders
refer to, 50.7 MB on 0.26.4 (see [Loading and memory](#loading-and-memory)). Before is 0.25.0, after is 0.26.4.

{{SHOTS_TABLE}}

### At the 12 scenes

Each scene stands Toaku at a fixed place with the game's own chase camera, lets the island settle round
him, then draws. *Render ms* is the median of eight timings of one frame's draw followed by `gl.finish()`, on the
page's thread, with SwiftShader. It compares the two builds on this machine and says nothing about a phone.

{{PERF_TABLE}}

### Streaming at speed

A viewer moves in a straight line at 30 frames a second, with the chase camera behind him. *Update* is the island's
own work in a frame: streaming, building rings and blocks, terrain tiles and solids. *View* is the camera pass before
drawing: culling and the choice of levels. Times are p50 / p95 / max in ms, CPU.

{{RUNS_TABLE}}

**Prop solids.** These were measured in Node on the same machine (the scratch script `streamsim.mjs`, with the game's
`propsData.js`). On a tour of the densest rock fields at 12 m/s:

- p99 0.35 ms a step;
- at most 13,957 obstacles held at once;
- +5.6 MB of heap.

The heaviest single instance, a coast cliff, is made in 2.7 ms warm, in one go.

### Loading and memory

Load is reading and decoding the island's data; enter is building the island round the start, up to the first
frame. The JS heap is measured after a full collection, at the menu and once the island has settled round the
fighter at the beach start. It is split into V8's own heap (code, strings and objects) and the array buffers
(geometry kept on the CPU side, decoded kits and island data).

{{LOAD_TABLE}}

**Where the extra memory goes** (`tools/matanui/memsplit.cjs` at the beach start, on both builds the same day; its output is in
`production/qa/evidence/env-overhaul/perf/memsplit-final.json` and `memsplit-base.json`):

- **Textures:** 117.9 MB to 213.9 MB, all uncompressed (RGBA8 with mipmaps). The tables' texture figure (117.9 to
  163.3 MB) counts the textures that the scene's materials refer to. The rock and bark shaders also take four detail
  textures that only their compiled programs refer to, and these add 50.7 MB:
  - the ground layers, an array of 512 px layers, went from 17 to 32 layers: 22.7 MB to 42.7 MB;
  - the foliage atlas, 2048 px, is new: 21.3 MB;
  - the horizon data for the moving sun is new: 4.1 MB;
  - the scanned rocks' detail normals (4096 × 1536, 32 MB) and detail colour (2048 × 768, 8 MB), and the bark's
    colour and normals (2048 × 512, 5.3 MB each), are new: 50.7 MB.

  The rest is unchanged: the fighters, the villages' atlas, the surface masks and the shadow maps.
- **Array buffers:** 127.0 MB to 228.3 MB. The geometry that the scene keeps on the CPU side after upload (the rock and
  flora kits and the merged blocks of the rings) went from 47.3 MB to 87.8 MB. The decoded horizon data (`sky.bin`,
  3.1 MB) and the props' store (1.1 MB) are new. About 56 MB more is held where the island object's own fields do not
  reach, so this split does not say what it is.
- **V8 heap:** 47.2 MB to 89.9 MB in the world. At the menu both builds hold 24 MB. The world module, loaded on the
  way in, is larger: `world/matanui.js` carries the kits and textures as embedded data, 35.4 MB against 10.4 MB. No
  heap snapshot was taken, so how much of the growth that module accounts for is not measured.

### Package sizes

| File | 0.25.0 | 0.26.4 |
|---|---|---|
| `game.js` | 12,870,388 B | 12,941,303 B |
| `world/matanui.js` | 10,412,061 B | 35,395,534 B |
| Web build, all files | 23,913,337 B | 48,968,600 B |
| APK | 15,768,261 B | {{APK}} |

The APK carries the web build zip-compressed: {{APK_FILES}} of files in {{APK}} for 0.26.4, against 24,252,743 B in
15,768,261 B for 0.25.0. Its web build is byte for byte the `dist-264` build that the after pictures, the
performance scenes and the memory split were taken on. The 0.26.0 and 0.26.1 APKs were 34,364,101 B each and the
0.26.2 APK 34,347,717 B. The 0.26.3 APK was 34,351,813 B too: 0.26.4's `game.js` compresses to 346 bytes more, and
the signer pads the files to a 4 KiB boundary before its signing block.

### How the triangle count was brought down

The Ta-Wahi ground camera is the clearest record. The baseline drew 457,218 triangles there.

1. **First integration.** The scatter laid 1,537 cliffs evenly over every steep face, and the scanned cliffs'
   coarsest level was drawn out to about 2 km, at faces smaller than a pixel. The result was about 1.25 M triangles,
   2.7 times the baseline.
2. **`368f7ab`:** 1,017,392 triangles. Two changes:
   - a far cap by on-screen face size (`CONFIG.matanui.props.farFaces`): a rock is drawn only as far as its
     coarsest faces still cover 3 px² each;
   - the cliffs thinned to 1,043 and gathered into formations.
3. **`e0d63ae`:** 608,099 triangles. Ko-Wahi's ground camera went from 792,286 to 504,799, against 293,496 at the
   baseline. The changes:
   - merged blocks cut to their draw range, with collapsing edges (`cutBlocks`, `fadeEdges`);
   - the mid ring judged by face size (`midFaces`);
   - a clustered horizon level for scanned rocks (`horizonFaces`);
   - route chunks with clustered far levels (`BoxLOD`).
4. **`b98cd87`:** the fitted solids. Nothing drawn changed.
5. **`612767a`:** {{TA_GROUND}}. Lone trees and palms leave the horizon sheet and are drawn past 400 m by
   their far pictures.

The tables above are the final build.

### For the phone

The 0.25.0 APK ran at about 60 FPS on the owner's Samsung Galaxy S24. The 0.26.4 build draws more, holds more and
loads more, so **whether it keeps 60 FPS, or at least 30, has to be checked on the phone**:

1. Install the 0.26.4 APK.
2. Turn on the PERF overlay (pause → PERF, or F3).
3. Stand where the 21 cameras stand. The developer map's **GO THERE** reaches any route or vault nearby.

If a place falls short, the levers are in `src/js/config.js`, under `CONFIG.matanui.props`. Each one cuts triangles
without touching what is near the fighter:

- `farFaces` (raise its second number);
- `midFaces`;
- `horizonFaces`;
- `far` (the horizon's reach, 1,700 m);
- `mid` (220 m);
- `fade.plantReach` (50 m).

For the route chunks, the lever is `CONFIG.traversal.network.drawDistance` (1,100 m).

---

## Regression test results

Every suite below ran on 0.26.4, the build in the APK (`dist-264`, built at `1231f0c`), except where its row says
otherwise. The route and location checks drive the game in the browser through its own debug interface
(`window.__game`), with teleport. They had run before on 0.26.0 (`dist-final`, built from `b98cd87`), before the fixes
for the white far rocks, the black palms, the dark flax and bamboo and the dark canopy, and were run again on 0.26.4
after its performance runs, two browsers at a time. The collision and walking spec, the smoke check, the pop-in spec
and the check of the moves and ultimates on the island had last run on 0.23.0 and 0.24.0, before the overhaul
(evidence 314, 315, 317 and 322 in `production/qa/evidence/`), and ran on 0.26.4 too.

| Suite | What it covers | Build | Result |
|---|---|---|---|
| Unit tests (`npm test`) | every system's rules, including traversal, the network, solids, day and night, water, terrain material, the developer map and the collision view | 0.26.4 | {{UNIT}} |
| Route validation (`tools/matanui/routecheck.mjs`) | every route and vault, per fighter, on the real ground with the game's own traversal controller: each route up to standing on its mantle destination, then the way back down over the edge (tried and recorded), each vault from both sides | 0.26.4 | 61/61 routes and 73/73 vaults for each of Toaku, Super Tahu and Dreadnought |
| Network checks in the game (`locations.spec.cjs --only=network`) | per fighter: 13 routes (two in each Wahi, one at Kini-Nui) climbed to their tops, 8 vaults, lateral climbing, the debug view and the route-list teleport, and no page error | 0.26.4 | {{NET}} |
| Location checks in the game (`locations.spec.cjs`, the 0.25.0 list) | per fighter: both HUDs and their switching, touches on hidden buttons, swimming, the automatic dive and the climb out at Ga-Koro, lava and the moat and bridge at Ta-Koro, the walls and ledge in Po-, Ko- and Le-Wahi, the hard landing, the slope slide, the vine ladder, the mine ladder, and no page error | 0.26.4 | {{OLD}} |
| Other modes (`other-modes.spec.cjs`) | Horde and VS Mode on the overhaul's build | 0.26.4 | {{OTHER}} |
| Developer map (`tools/matanui/devmapshots.cjs`) | the developer layer on the world map, its cards and GO THERE | 0.26.4 | {{DEVMAP}} |
| Collision and walking (`tests/integration/world/collision.spec.mjs`) | the island as exported, without a browser: the collision audit round every village and landmark, with a limit on each, and every body walking into every village by its ways, up every stair and ramp, and out only by its ways out | 0.26.4 | {{COLLSPEC}} |
| Smoke check (`tools/matanui/smokecheck.cjs`) | a Horde game, a CPU-against-CPU VS duel, a run across the island with jumps and a visit to every site, the map on the surface and under the ground, the PERF overlay on and off | 0.26.4 | {{SMOKE}} |
| Pop-in (`tests/integration/world/popin.spec.cjs`) | running at 7, 14 and 28 m/s through Le-Wahi's forest, Ga-Wahi's harakeke and up from Ta-Wahi's beach, nothing appears, vanishes or changes its level of detail at once; swinging the camera round, nothing is missing at the edges | 0.26.4 | {{POPIN}} |
| Moves and ultimates on the island (`tools/matanui/combatcheck.cjs`) | every fighter's moves and cinematic ultimate at the beach, Kini-Nui's platform, Onu-Koro's plaza and the tunnel: what the moves did, and whether the camera was ever under the ground, in rock, over a cave's roof or in something built | 0.26.4 | {{COMBAT}} |
| Collision audit, sites (`collisionaudit.mjs --props --strict`) | every village's and landmark's solids, against what is drawn, with every fighter's body | 0.26.4 (its report is the same as that of every build since 0.26.0, byte for byte) | 10 places where a body is stopped by nothing drawn: Ga-Koro 1, Le-Koro 4, Kini-Nui 3, the Onu-Koro gate 2. All 10 are the same as at the baseline, and none is new. |
| Collision audit, props models (the same run's `--props`) | each tree's and rock's solid against its model, on level ground, at its smallest, middle and largest size | 0.26.4 (the same as on 0.26.3, line for line) | 33 of the models stand off what is drawn by more than 0.35 m in some sample at some size. Mostly these are hollow or overhanging models, such as `boulder_coast_a`, `isle_tree_c`, the giants' buttresses and `bamboo_a`. |
| Collision audit, placed props (`collisionaudit.mjs --placed`) | every placed rock and giant, on its own ground | {{PLACED_BUILD}} | 1,608 placed props have 2 or more samples standing off by more than 0.35 m, against 5,746 with the outline solids. Open samples: 2.85 %, against 26.8 %. |

The per-fighter results:

{{CHECKS_TABLE}}

The logs and pictures:

- **Route checks:** the logs of the runs on 0.26.4 are in `production/qa/evidence/env-overhaul/checks-264/`.
  `production/qa/evidence/env-overhaul/routes/` keeps the pictures of the run on 0.26.0: each route climbed, its shelf
  and its top, for each fighter. In those a scanned rock far behind a route is white and a palm near-black; the same
  pictures taken on 0.26.4 are in `checks-264/` as one contact sheet per fighter.
- **Developer map:** `production/qa/evidence/env-overhaul/devmap/`.
- **Water:** `production/qa/evidence/env-overhaul/water/`.

### What the older checks found

The smoke check and the check of the moves and ultimates found problems on 0.26.4 that the in-game checks did not. To
tell what the overhaul brought from what was there before it, both were run again, as they stood, on 0.25.0: the
baseline's own build, from the same scripts (neither had changed since 0.25.0). Both had passed on 0.23.0, before the
traversal.

{{OLDER_TABLE}}

{{OLDER_SUMMARY}}

**The checks as amended for 0.26.4.** Nothing they judge was loosened: the moves, the samples and the limits are the
same.

- **The smoke check, the map:** the mark is held against where he stood while the map was open, not against where
  he was two steps after it closed. The log gives both (`markOff`, `ranOnAfterClosing`).
- **The combat check:** the island's clock is held for the check (`map.day.pause`, at 14.8 h). The enemies are put
  down before him as he stood at the start of the run, and he is turned back to that way first. A frame passes after
  they appear, for the fight to begin. The log gives the hour, and notes any enemy put down more than 2 m above or
  below his feet.

The logs are in `production/qa/evidence/env-overhaul/checks-264/`:

- **The first runs:** `smoke264.txt` and `combat264.txt`.
- **0.25.0:** `smoke250.txt` and `combat250.txt`.
- **As amended:** `map264-amended.txt` and `map250-amended.txt` (the map section, on each build), and
  `combat264-amended.txt`.
- **The diagnostic runs:** `kini-nui-camera.txt` and its pictures, and `tunnel-enemies.txt`.

### Section 20's list, and what checks each item

| Specification item | Checked by |
|---|---|
| Walk, run, sprint, jump, fall | `locomotion.test.mjs` (each fighter's speeds, sprint toggle, jump, fall damage); every check in the game walks and runs to its place |
| Hard and rolling landings | `locomotion.test.mjs` (the landing chosen by the impact: squash, normal, hard, and a roll only with momentum and room); `ko-wahi-wall:off` (a hard landing off an 8 m top) |
| Climb, descend, mantle | the 61 routes × 3 fighters in `routecheck.mjs` (up to standing on the top, then lowered over the edge and down the face: found for every route and fighter but one, below); 13 routes × 3 in the game; the old walls |
| Lateral climb, shimmy | `climbing.test.mjs`; `network-lateral` (11 m across `ko_r09`); `po-wahi-ledge` (a ledge caught in the air) |
| Vault | the 73 vaults × 3 × both sides in `routecheck.mjs`; 8 vaults × 3 in the game; `po-wahi-vault` (vault, jump, refusal) |
| Slope slide | `moves.test.mjs`; `ko-wahi-slope` (69.99 m slid, never over 15 m/s) |
| Swim, automatic dive, water exits | `water.test.mjs`; `ga-koro-swim`, `ga-koro-dive` (off a pad, unhurt, CLIMB back out onto it) |
| Lava | `lava.test.mjs`; `ta-wahi-lava`, `ta-koro-moat`, `ta-koro-bridge` |
| Camera, exploration HUD and combat HUD | `mode-switch.test.mjs`; `hud-exploring`, `hud-fight`, `hud-back`, `hud-hidden`, `hud-touch` |
| Every route and its mantle destination | `routecheck.mjs`, which every `npm test` run cross-checks against the registry (`network.test.mjs`) |
| Invisible walls, incorrect collision | the collision audits above; the solids' fit tests (`props-solids.test.mjs`) |
| Floating rocks and vegetation, terrain intersections | seating at the lowest ground under a fitted rock (`propsData seatOf`); the kit check (`kits/check.py --strict`); the 21 cameras and the route pictures, looked at |
| Blocked village entrances | the scatter's and the placer's exclusions (village pads, `clear` radii, `keep` zones, travel paths); the old location checks, which reach Ga-Koro's pads, Ta-Koro's bridge, a Le-Koro platform and Onu-Koro's terrace |
| Unsafe mantles, invalid vault landings, unreachable exits | `routecheck.mjs`: a mantle must stand him on the top, within 0.35 m of the ledge's height and past its edge; a vault must land him on the ground past the far side; the way back down is tried for every route (one route has none for one fighter, below) |
| Animation misalignment | the route pictures (hands at the ledge, feet on the face); the clips' tests (`clips.test.mjs`) |
| Navigation obstructions | the placer rejects any module or vault within 7 m of a travel path; the scatter's path margins |
| Severe pop-in | dithered crossfades at every change of level; the runs above (blocks built ahead of the viewer); the 21 cameras |
| Developer map with visualisation and teleport | `devmapshots.cjs`; `network-debug` |
| Performance against the baseline with identical cameras | [Performance](#performance) |

---

## The far rocks drawn white in 0.26.0

The 0.26.0 after pictures showed pale, almost white rocks past the ground: blobs among the burnt trees at Ta-Wahi's
ground camera, white blocks along Ga-Wahi's shore. Close up, the same rocks were right.

- **Cause.** Past its near levels of detail, a scanned rock is drawn by the merged rings (mid, far and horizon). The
  rings colour each vertex with the mean colour of the rock's detail cell instead of sampling its picture. The rock
  sheet (`rockdetail.json`, written by `tools/envassets/scan_rocks.py`) keeps those means as bytes, 0 to 255.
  `props.js` read them as fractions, which are the bark sheet's units, and converted them from sRGB: a byte of 99
  became about 54,000, and every channel was clamped to white. The near levels sample the picture in their shader,
  so they were never wrong. The defect came in with `368f7ab`, the commit that drew the scanned rocks.
- **How it was found.** Crops of the after pictures came first. Then the same camera was drawn again with each group
  hidden in turn: the route sites, the merged rings, the near levels, and all props. The white went with the rings,
  and the two sheets' different units explained why.
- **Fix (`1bdf39c`).** `sheetMeans(cells, full)` in `src/js/world/propsData.js` reads each sheet's means in its own
  units (`SHEET_FULL`: 255 for the rocks, 1 for the bark) and holds them to their range. There are three regression
  tests in `tests/unit/world/props.test.mjs`. The units test was run against the old reading first, and failed on it
  ("rockdetail cell 0: 54237.2"); it passes with the fix.
- **What it changes.** Only the colour values of the rings' vertices. `game.js` grows by 125 bytes. The world module,
  the geometry, the draw calls and the collision are unchanged. {{FIX_COUNTS}}
- **What was checked on 0.26.1:** 16 of the 21 cameras by day, against the same cameras on 0.26.0 (above), the
  unit tests, the route validation and the collision audits, and the APK was built. Those 16 pictures showed the
  black palms (next section), so the pictures and the performance were taken on the final build instead.

{{FIX_SHEET}}

---

## The palms and far trees drawn black in 0.26.0 and 0.26.1

With the rocks in their own colour, the 0.26.1 after pictures showed three more faults far from the fighter, all in
full daylight. Both palms' fronds were near-black at every distance, most of all along Ga-Wahi's shore and dunes. The
far trees, 220 to 400 m away, were dark or black from some sides. Past 400 m, palms and lone trees stood on the
horizon as black pyramids.

- **How it was found.** The probe of the white rocks again (`black2.cjs`). Ga-Wahi's ground and distant cameras were
  drawn again with each ring hidden in turn (near, mid, far, horizon) and with the horizon sheet alone. Each ring's
  vertices were also counted by the light they take. That put the black in three places: the palms' own cards, the
  far ring's pictures, and the horizon sheet. Then the kit's models were measured outside the game:
  - the light each card takes from a sun 20, 45 and 70 degrees up, from eight bearings;
  - each far picture's brightness, against the same model's cards seen from the side.
- **Cause 1, the palms' cards.** The game lights a foliage card by its normal, from either side, and
  `tools/envassets/flora_kit.py` sets those normals. For the palms it pointed them outward from the flat crown's own
  centre, which turns every drooping frond's normal to the ground: the fronds took light from below only, and the
  crown's darkest occlusion on top. Their crown colour, which the horizon sheet draws, came out near-black too
  (luminance 0.022).
- **Fix 1 (`cafbb6a`).** The fronds are lit outward from a point 0.6 crown radii under the crown, with the other
  trees' occlusion. At noon the palms' cards take 0.454 to 0.472 of the light, against 0.084 to 0.120 before; the
  other models' lowest is 0.251. Only `palm_a` and `palm_b` changed in `flora.glb`, their far views in
  `foliage.webp`, and their crown colour in the island's data. Two regression tests, both watched failing on the old
  kit.
- **Cause 2, every tree's far picture.** From 220 to 400 m a tree is its impostor: two or three crossed upright
  cards carrying pictures of the tree. Three things were wrong with it:
  - **Normals.** The cards' normals leaned to the side each card faces. A card is seen and lit from both sides, so
    with the sun on the other side the tree took none of it: 0.00 of the sun's light against 0.53 from the best
    side, with the sun 20 degrees up.
  - **Pictures.** They were rendered lit, under a white sky, from cards whose colour already holds their occlusion.
    The occlusion counted twice, and the pictures came out 2 to 5 times too dark.
  - **The sheet.** Past 400 m every crowned tree joined the horizon sheet, which raises a dark pyramid over a tree
    whose crown touches no other.
- **Fix 2 (`612767a`).**
  - The cards' normals point straight out from the crown. The light a far tree takes now varies by no more than
    12 % with the sun's bearing.
  - The pictures are rendered unlit, in the cards' own colour. They are 1.3 to 2.6 times brighter, as bright as the
    same tree's cards seen from the side.
  - A tree standing where the canopy at its foot closes less than 0.6 of the sky, and every palm, is drawn on its own
    (`KIND.LONE`). It is no part of the sheet, and keeps its far picture out to its own reach in the horizon ring
    (`CONFIG.matanui.props.sheet`: `canopy`, `apart`). That is 97 % of the trees whose crowns touch no other, and
    18 % of those touching five or more.
  - Five regression tests in `tests/unit/world/props.test.mjs`, each watched failing on the old kit or code.
  - The kit check (`tools/matanui/kits/check.py --strict`) counted those cards as turned, because their normals
    lie in the card's own plane, and failed 12 flora models. It now counts a normal within 0.05 (cosine) of the
    face's plane as side-on, not turned (with the next section's fix, {{FLAX_COMMIT}}). It has three tests in
    `tools/matanui/kits/check_test.py`; the side-on test was watched failing on the old check.
- **A smaller fault, found by the same probe (`58cfac5`).** The probe also counted the rings' vertices that have no
  normal at all. The snow conifers (`conifer_a` and `conifer_b` in `ko.glb`) carry two at their far level. Those
  two are on no face, so they draw nothing. They reached the horizon ring only once lone trees were drawn there.
  One case is real: `isle_tree_b`'s bark has one at its three nearest levels, the corner of one face. The rings'
  vertex shader normalises a zero vector there, gets NaN, and draws that face black. `parseKit` in
  `src/js/world/propsData.js` now gives such a vertex the up direction (`mendNormals`). There are two regression
  tests in `props.test.mjs`, both watched failing on the old code (11 levels in 2 kits).
- **What it changes.** In the flora kit, only the far cards' normals in `flora.glb` and only the far views in
  `foliage.webp`. In the game, the lone trees leave the sheet and are drawn past 400 m by their far pictures, in
  blocks of their own. {{FIX2_COUNTS}}
- **What was checked on 0.26.2:** the unit tests, the route validation and the collision audits, and the APK was
  built. Its after pictures were stopped part way when the kit check found Ga-Wahi's flax and bamboo (next
  section). The pictures, the performance and the memory split were taken on the final build, 0.26.4.

{{FIX2_SHEET}}

---

## Ga-Wahi's flax and bamboo drawn dark

Every build up to 0.26.2, the baseline 0.25.0 included, drew Ga-Wahi's flax (`harakeke_a`, 2,478 on the island) and
bamboo (`bamboo_a`, 1,001) dark by day, the flax most of all. Both models are in `ga.glb`, a kit from before the
overhaul that the overhaul kept. They are the only placed models whose leaves are blades of material `leaf`; the
overhaul's own plants are foliage cards.

- **How it was found.** With the side-on cards no longer counted (above), the kit check was run over every kit file,
  not only the overhaul's. Apart from six small faces (listed under the fix), the turned faces were all in `ga.glb`,
  and all were leaves: 250 of the flax's 302 triangles and 122 of the bamboo's 930. At the nearest level, 178 of the
  flax's 192 leaf triangles (93 %) and 96 of the bamboo's 140 (69 %) were wound against their normals.
- **Cause.** Two things together:
  - `leaves()` in `tools/matanui/kits/kitlib.py` leans every blade's normals out from the plant's middle, so that
    a bush is shaded as one soft mass, as a tree's crown is. It left each blade wound the way it was built, and most
    of the flax's strap leaves and many of the bamboo's blades are built facing in. The game drew a leaf from both
    sides and lit its back with its normal turned round, as three.js lights a two-sided face. A blade wound against
    its normals was therefore lit as if it faced away from the viewer, from whichever side it was seen.
  - The flax's middle was set 0.8 m up a bush whose blades rise from the ground. The lower half of every blade
    leaned its normals down: 79 of the nearest level's 192 vertices (41 %), the lowest at -0.88, nearly straight at
    the ground.
- **Fix ({{FLAX_COMMIT}}).**
  - A leaf is lit by its crown's normal from either side, as the overhaul's foliage cards are: the instances' shader
    keeps the normal on a leaf's back (`MN_CROWNLIT` in `src/js/world/props.js`), and so do the back faces that the
    merged rings add for a leaf (`CROWN_LIT` and `backNormal` in `src/js/world/propsData.js`). A bush is lit as one
    mass from wherever it is seen: bright on its sunny side, in shade on the other.
  - The flax is lit as a fan rising from its foot: its middle is set 0.1 m under the ground, where its blades begin
    (`tools/matanui/kits/kit_ga.py`). Every leaf normal now leans up, by 0.50 at the least and 0.83 on average (the
    flora kit's grass and broadleaf plants: 0.80 and 0.86). The bamboo keeps its middle in its plume, 5.5 m up, as a
    crowned tree does.
  - `leaves()` winds each triangle to face the way its normals lean, so that a one-sided draw shows the side its
    normal lights. `le.glb` was rebuilt the same way (2,713 triangles turned round), though nothing on the island is
    drawn from it. The strict kit check now passes `ga.glb` as it does the overhaul's kits. Over every kit file, six
    faces are still counted as turned, too small to see: three slivers on `spire_a` (0.0014 m² of its 33 m²), two on
    `slab_a` (not placed), and one face of `charred_stump`'s third level (0.05 m² of its 2.8 m²).
  - Regression tests, each watched failing first: two in `tests/unit/world/props.test.mjs` (a leaf lit by its
    crown's normal from either side, which failed on `leaf`; no blade of the flax facing the ground, which failed with
    132 of its 288 leaf normals at or under 0.3) and one in `tools/matanui/kits/kitlib_test.py` (a blade wound
    against its normals is turned round, which failed on the old `leaves()`).
- **What it changes.** Only how the flax and bamboo are lit. In `ga.glb`, the flax's leaf normals and the order of the
  flax's and bamboo's leaf corners changed. The vertices, colours and triangle counts did not. `game.js` grows by 105
  bytes and `world/matanui.js` by 1,392. Ga-Wahi's ground and dense cameras count the same on 0.26.3 as on 0.26.2,
  in everything. The unit tests, the route validation and both collision audits give the same results as on 0.26.2,
  with two more unit tests. In the dense camera's picture at 14:48, with the sun ahead of the camera, the pixels where
  the two builds differ are the flax's. Over them the leaves are 2.8 times as bright on average (luminance 0.083
  against 0.030) and the darkest tenth 5 times (0.024 against 0.005); the sunlit grass beside them is 0.17. At 10:30,
  with the sun behind the camera, they are 2.7 times as bright (0.099 against 0.036) and the darkest tenth 6 times
  (0.023 against 0.0036); the grass is 0.22. The ground camera sees no flax and no bamboo: its pictures are the same
  byte for byte. Turning the blades round alone, with the old lighting, was tried first and not kept: it drew the
  flax darker still at 14:48 (0.69 times 0.26.2's) and about the same at 10:30 (1.12 times). Every blade was then lit
  as if it faced the viewer, so with the sun ahead of the camera all of them were in shade, and the lower halves were
  lit as if they faced the ground.
- **The bamboo.** It is lit the same way, as one mass about its plume. A stand of it (44 clumps within 20 m of
  (685, -425)) was taken from its east and its west side on both builds, at 14:48 and at 10:30, with the same counts
  on both builds. In three of the four views its leaves are brighter than on 0.26.2: 1.8 times from the west at
  14:48, with the sun behind the camera (luminance 0.159 against 0.090; the darkest tenth 0.027 against 0.006), 2.1
  times from the east at 10:30, the sun again behind the camera (0.118 against 0.055), and 1.6 times from the west at
  10:30, with the sun high, ahead and to the right (0.140 against 0.089). In the fourth, from the east at 14:48, the
  camera looks at the stand's shaded side with the sun low behind it, and its leaves are darker: 0.64 times (0.057
  against 0.089; the darkest tenth the same, 0.010). 0.26.3 draws that side in shade, as it draws every other plant;
  0.26.2 lit most of the bamboo's blades as if they faced away from the viewer, toward the sun there. The flax in the
  same pictures is 2.4 to 3.6 times as bright.

{{FLAX_SHEET}}

---

## Le-Wahi's canopy drawn near-black from below

Every build of the overhaul up to 0.26.3 lit a crown's underside, and its side away from the sun, with the ground's
light alone (the baseline lit a leaf by its own normal). Seen from the forest floor, Le-Wahi's rainforest had a
near-black ceiling. In the top 35 % of 0.26.3's picture from the ground camera at 14:48 (`459b383`), the pixels that
are not sky came to sRGB (12, 15, 5) on average, and half of them were darker than 0.0015 in linear luminance (0 to
1). The baseline's trees there are thinner, with more sky between the crowns (17 % of that band against 6 %), and its
pixels came to (11, 22, 4), half of them darker than 0.0041. (A pixel is sky here if its blue is above its green,
above its red by more than 20 and above 64, in sRGB from 0 to 255, or if its luminance is above 0.35 and its blue at
least its red.)

- **How it was found.** In 0.26.3's after picture of Le-Wahi's ground camera, brightened three times, the dark mass
  over the fighter was a crown full of leaves, lit only where it faced the sun.
- **Cause.** A crown is lit by its normal, which leans out from its middle (`MN_CROWNLIT`, as the flax and bamboo
  are since 0.26.3): its underside faces the ground. The sun lit a leaf by max(n · sun, 0) alone, so the underside
  and the shaded side took no sun at all, and the hemisphere light from below is the ground's, dark under a forest
  (in Le-Wahi, the ground light is 0.16 of a white surface's luminance, the sky light 0.95, the sun 1.75). By that
  measure a leaf facing the ground took 0.06 of a sunlit top's light at 14:48 in Le-Wahi, and 0.04 in Ta-Wahi.
- **Fix ({{CANOPY_COMMIT}}).** A leaf is thin: {{THROUGH}} of the sun on its far side shows through it (`sunOn` in
  `src/js/world/propsData.js`, `through` in `CONFIG.matanui.props`). The instances' shader adds it for a crown's
  parts (`FRAG_LIGHT` in `src/js/world/props.js`), in the horizon's shade (and, low down, the canopy's) as the sun's
  own light is, and not through the shadow map: a crown's own leaves shadow all of its underside from the sun, and
  the kit's occlusion tint already darkens a crown's inside. The merged rings store a crown's normals at half length
  (`ringNormalLength`), and their shader lets the sun through a vertex so marked. A crown's sunlit side is lit as it
  was, and nothing that is not a leaf is lit from behind. Three regression tests in `props.test.mjs`, each watched
  failing first: a crown's underside gets at least a fifth of the light of its top in every region at 14:48, the sun
  shows through a leaf from behind and through nothing else, and a merged ring tells a crown's vertex by its normal's
  length after the byte rounding.
- **What it changes.** How the leaves of every plant are lit on their shaded side; their sunlit side, every other
  material and the geometry are as they were. `game.js` grows by 948 bytes, and `world/matanui.js` is unchanged.
  The unit tests, the route validation and both collision audits give the same results as on 0.26.3, with three
  more unit tests. {{CANOPY_COUNTS}} {{CANOPY_LUM}}

{{CANOPY_SHEET}}

---

## Before and after

`production/qa/evidence/env-overhaul/compare/` holds one sheet per camera. Each sheet shows the 0.25.0 picture and
the 0.26.4 picture from the same camera at the same hour (14.8 h). The ground and distant cameras' sheets add the
same camera at night (22:30). They were made by `tools/matanui/envcompare.py` from:

- `before/` (21 pictures and `envshots.json`, from the baseline build);
- `after/` (21 day pictures, 14 night pictures and `envshots.json`), taken on 0.26.4 by two runs of the script side
  by side, as `envshots.json` records under `runs`: one took Ta-, Ga-, Po- and Le-Wahi, the other Ko-, Onu-Wahi and
  Kini-Nui. Every screenshot was allowed 900 s (`--shotTimeout=900`), because Le-Wahi's ground camera had taken
  longer than the script's default 240 s while another run ran beside it.

`compare/numbers.md` has the counts of each camera. Its render times are not a comparison: the after pictures were
taken two at a time.

The cameras are the baseline's, kept where they were so that the pictures compare. Two of them have something close
to the lens on both builds: Ta-Wahi's dense camera stands behind a charred trunk, which fills the right half of its
picture, and a long slab crosses the foreground of Po-Wahi's ground camera. Both are in 0.25.0's pictures too.

{{COMPARE_TABLE}}

### A second dense camera in each region

The dense cameras above are the baseline's, placed by hand on 0.25.0's island. On the overhaul's island some of them
look at little: Le-Wahi's stands among palms in a glade by the coast, Po-Wahi's on a bare dune, and Onu-Wahi's on open
rocky ground with a few bushes. A second dense camera
for each Wahi and for Kini-Nui was therefore chosen by one fixed rule on the island's own data, not by eye
(`tools/matanui/densecams.py`; envshots.cjs's set `dense-new`):

- **Where it may stand:** every 8 m of dry, walkable ground (no water or lava under it, slope under 0.35) well inside
  the region (its weight at least 0.85; for Kini-Nui, 100 to 300 m from the temple), at least 90 m from a village's
  centre, with no prop within 3 m of the stand or 2.5 m of the camera.
- **What it scores:** the dense camera's view, 6.5 m behind the stand and 2.4 m up: the trees in a cone of ±45° from
  the camera, 3 to 60 m out, plus a fifth of the plants. Where a region has no other trees (Ta-Wahi), its charred
  snags and logs count half.
- **The pick:** the best of 16 facings at the 40 stands with the most within 30 m.

They were taken on both builds at 14:48, as the other cameras are. Po-Wahi and Onu-Wahi have the fewest plants in
any view (23 and 19, and no tree): the rule finds their densest places, and they are still open ground. On 0.26.4,
Le-Wahi's camera looks through leaves that hide the fighter down to his knees: the rule keeps where each plant stands
2.5 m from the camera, not its leaves.

{{DENSE_TABLE}}

The water and lava pass has its own 24 pictures, in `production/qa/evidence/env-overhaul/water/`.

---

## Remaining limitations

**Not measured or not verified here**

- **The phone's frame rate.** No phone was available. [For the phone](#for-the-phone) says how to check it on the
  Galaxy S24.
- **A phone's GPU.** Every picture and every time in this report was drawn by SwiftShader, a software renderer, in
  headless Chromium. Nothing was drawn by a phone's GPU or in Android's WebView, so differences there (shader
  precision, texture limits, the driver) were not looked for.
- **The APK on a device.** Its signature verifies (schemes v2 and v3), it is signed with the same certificate as
  0.25.0 so it installs over it, and its web build is byte for byte the build measured here. It was not installed or
  started on a phone or an emulator.
- **Memory on the phone.** The memory figures are desktop Chromium's. No heap snapshot was taken, so how much of the
  V8 heap's growth the larger world module accounts for is not measured, and about 56 MB of array buffers is held
  where the island object's own fields do not reach.

**Look**

- **Lava fall:** blocky up close.
- **Naho:** the foam at the falls' foot shows as a band.
- **Wet band:** only at the sea, not at the lakes or rivers.
- **Route modules:** procedural rock built from rounded boxes, so they read as blocky up close. The registry would
  take sculpted or scanned rock with explicit faces instead.
- **Rock models:** three scanned rocks, `moss_rock_c`, `boulder_coast_a` and `stump_a`, have holes in their coarsest
  level, which is seen only far away.
- **Leaf colour:** the near and mid trees keep the leaf colour of their source textures, which is a dark olive for
  some of them. The 0.26.2 and 0.26.4 fixes changed how the trees are lit, not their colour. A lighter leaf grade
  would be an art pass.
- **Light through the leaves:** {{THROUGH}} of the sun on a leaf's far side shows through it whatever stands between
  the leaf and the sun. The island's horizon shades it, and low down the canopy does, but the shadow map does not: a
  crown in the shadow of a scanned rock or of a taller tree still shows the sun through its far side.

**Specification section 10, not made**

- Icicles.
- New stalactites, stalagmites and pillars.
- Aquatic vegetation.
- Crystal formations beyond Onu-Koro's existing lightstones.
- Glaciers and ice walls in Ko-Wahi: these are the island's own ice blocks and the photographed ice and snow grounds,
  not new models.

**Underground**

- **Onu-Wahi's geometry is unchanged:** the cavern, the tunnels and the mine. Only the cavern rock's texture is new
  (photographed `rock_brown`).

**Cost**

- **More is drawn and held than at 0.25.0:** triangles, draw calls, textures, geometry, heap, load time, and the APK
  size. See [Performance](#performance).
- **No GPU texture compression.** The textures ship as WebP and JPEG and are held uncompressed on the GPU.
- **Lone trees past 400 m:** since 0.26.2, the trees standing apart and every palm keep their own far pictures out
  to the horizon instead of joining the sheet. That adds draw calls where many of them are in view: see
  [The palms and far trees drawn black in 0.26.0 and 0.26.1](#the-palms-and-far-trees-drawn-black-in-0260-and-0261).
- **Streaming:** the runs show occasional frames of several milliseconds. These come from a collection or from
  building the heaviest instance.

**Collision**

- **Fitted solids:** 2.85 % of the placed props' samples still stand off what is drawn by more than 0.35 m, and 33
  models are flagged at some size.
- **Villages:** the 10 places at Ga-Koro, Le-Koro, Kini-Nui and the Onu-Koro gate where a body is stopped by nothing
  drawn are those of 0.25.0. Villages were not to be redesigned, so they are left for the village overhaul.

**Network**

- **`keepClear` is not read by the scatter.** The placer avoids every prop that has a solid. Plants without solids
  (ferns, grass, small bushes) may still stand inside a module's or a vault's footprint.
- **`ta_r06`:** Super Tahu climbs it and stands on its top, but the check finds no way back down its face for him.
  The way down is recorded, not required, so the route passes. It is the only route without one for a fighter.
- **Vault targets:** two regions fall short: Ta-Wahi has 10 of 12 and Onu-Wahi 7 of 8.
- **Lateral climbing** uses the braced shimmy clip, because the pack has no climbing-sideways clip.

**Sources**

- **18 of the 84 sources are not in the game:**
  - 13 downloaded but not used, kept in the cache for later work;
  - 3 rejected after inspection;
  - 2 skipped as too heavy (`pine_tree_01`, 914 MB, and `pine_sapling_medium`, 255 MB).

---

## Recommendations for the village architecture overhaul

1. **Start from the 10 places the audit lists.** Run `collisionaudit.mjs --props --strict`. It gives each place's
   solid and coordinates:
   - Ga-Koro: 1 place, at solid #2;
   - Le-Koro: 4 places, at solids #439, #375 (two places) and #321;
   - Kini-Nui: 3 places, at solids #129 and #173 and at a rail where the drawn floor goes on 1.2 m past it;
   - the Onu-Koro gate: 2 places, at Onu-Koro's solids #0 and #3.

   Fix them in the kits (`tools/matanui/kits/kit_koro_*.py`) and the layout (`09_structures.py`), not with extra
   walls.
2. **Fit the villages' solids the way the props' are fitted:** convex pieces in tiers, from what is drawn
   (`solids.py fit_prop`). Po-Koro has 41 solids and Ko-Koro 18 that stand off what is drawn by more than 0.35 m.
3. **Mend the decks the audit flags:**
   - Le-Koro's ramp, where the terrain comes through;
   - Ga-Koro's pad rims, up to 0.25 m off;
   - Ko-Koro's lower stair, where the terrain comes through.
4. **Use the photographed library.** The villages' stone still takes the kits' drawn colours over the ground
   textures. Give it the same photographed layers and the scanned rock atlas, with the anti-tiling and side mapping
   the terrain uses, so that villages and wilderness match.
5. **Keep the traversal contract.** A village wall is climbable only if it is registered as a route, with the cue
   language. Keep entrances, decks and paths inside the villages' pad masks, `clear` radii and `keep` zones. Then
   re-run, in this order:
   - `06_scatter.py`;
   - `10_routes.mjs`;
   - `routecheck.mjs`;
   - the location checks.

   The scatter and the placer read those zones, so a changed footprint moves the forest and the network with it.
6. **Light the villages for the night.** Their lights already brighten after dark (`structures.night`). New kits
   should carry their own lanterns and lightstones with halos. The clock's `phase` and `hour` events are there for
   villager schedules.
7. **Mind the budget.** Villages are drawn whole at three levels: 220, 560 and 2,500 m. At the beach start, seven of
   them draw 51,182 triangles. The village overhaul should:
   - atlas its textures;
   - merge each village's pieces into few draw calls;
   - give distant villages a silhouette level.

   Measure with `perfscenes.cjs` (its village scenes) and `envshots.cjs` against this build.

---

## How to regenerate, and how to resume

The pipeline, in order. Each step reads what the step before it wrote.

```
python3 -I tools/envassets/fetch.py                       # the source cache (git-ignored), from catalog.json; checks every file
python3 tools/envassets/flora_kit.py all                  # flora.glb, foliage.webp/json, barkdetail-* (Blender for the sprites)
blender -b --factory-startup --python tools/envassets/scan_rocks.py -- --stage all   # scan_rocks.glb, rockdetail-*
python3 tools/matanui/kits/check.py assets/world/kits/scan_rocks.glb assets/world/kits/flora.glb --strict
python3 tools/matanui/kits/check_test.py                 # the kit check's own regression tests
python3 tools/matanui/02_surface.py                       # ground materials per cell
python3 tools/matanui/06_scatter.py                       # props.bin, the fitted solids, the canopy
python3 tools/matanui/05_textures.py                      # ground.webp
python3 tools/matanui/03_export.py                        # assets/world/matanui/ (island.json, sky.bin, ...)
node tools/matanui/10_routes.mjs                          # routes.json and ROUTES.md's registry
node tools/matanui/routecheck.mjs                         # every route and vault, per fighter
node tools/matanui/collisionaudit.mjs --props --strict    # and --placed
npm test
```

With the kits and `06_scatter.py` unchanged, `props.bin` must come out with MD5
`24591d91ca8338370fdd5719ebaa509c`.

The checks in the game:

- `node tests/integration/traversal/locations.spec.cjs --dist=<dist> --fighter=<id> [--only=network]`
- `node tests/integration/traversal/other-modes.spec.cjs --dist=<dist>`
- `node tools/matanui/envshots.cjs --dist=<dist> --out=<dir> --night` (`--only=` some cameras, `--nightonly` only
  their night pictures, `--shotTimeout=` a longer screenshot limit in seconds). The second dense cameras (set
  `dense-new`) are taken only when `--only=` names them; `python3 tools/matanui/densecams.py` chooses them again.
- `node tools/matanui/perfscenes.cjs --dist=<dist> --run`
- The older world checks, which read `dist`: `node tools/matanui/smokecheck.cjs` (`--only=` some of
  `horde,vs,island,map,perf`) and `node tools/matanui/combatcheck.cjs` (`--fighters=`, `--places=`). Both were
  amended for 0.26.4: see [What the older checks found](#what-the-older-checks-found).

Build a separate output folder for checks with `OUT=dist-<name> node tools/build-web.mjs`.

This report is assembled from `production/env-overhaul/report-src/` (the written parts, the generated tables and the
last runs' results): its `README.md` gives the commands.

**To resume work:** read `production/env-overhaul/CHECKPOINT.md`. It records each stage of section 19, its status
and its notes.
