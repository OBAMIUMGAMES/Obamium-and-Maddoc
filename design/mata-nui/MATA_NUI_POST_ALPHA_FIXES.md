# MATA NUI - post-alpha fixes (0.24.0)

**Build:** 0.24.0 (versionCode 28), 2026-12-04. `builds/toaku-desert-brawl.apk`, debug-signed, Android 7.0 and later.
**Why:** the first Android build with the island in it (0.23.0) was played on phones. The testers found objects
popping in, ordinary water standing still (the lava moved), and invisible walls at Ga-Koro's lily pads and walkways,
on the bridge into Ta-Koro and on Le-Koro's platforms and bridges. This build fixes those, audits every village and
landmark for the same fault, adds a developer view of what stops a body, and measures the cost.
**Reads with:** `MATA_NUI_REMAINING_WORK.md` (what is still unfinished), `MATA_NUI_DEVELOPMENT_REPORT.md` (4.4, the
defects found and fixed; 10, the change log).
**Not changed:** the island's ground and where its water and lava lie (how the water is drawn did change: section
2), the villages' layouts and every piece in them, the kits' shapes (Onu-Koro's stream has a material of its own,
and normals that carry the way it runs: its positions, colours and indices are as they were), the fighters and
combat. The island was not regenerated: re-running the layout step
(09) leaves every piece where it was (checked against the previous `structures.json`); what changed in the island's
data is the solid things the ground rules hold and the floors of Ga-Koro's walkways.

| # | Issue | Root cause (in short) | Fix | Checked by | Before | After |
|---|---|---|---|---|---|---|
| 1 | Objects pop in | Levels switched all at once when the near ring was refilled; plants cut at 60 m; only the finest level cast a shadow; nothing built ahead of a running viewer | One schedule of dithered crossfades by each thing's own distance, every frame; plants carried into the mid ring; shadows from both levels round the viewer; rings built toward where he is going | `tests/integration/world/popin.spec.cjs` (13 checks) | 13 FAIL | 13 PASS, 0 px |
| 2 | Water looks static | Ripples drifting at 0.2 and 0.09 m/s; rivers' pattern sheared by its own flow; falls only on faces over 60 degrees (Naho Falls is 40); the sea one flat plane; Onu-Koro's stream drawn as a lamp's glow | Faster two-layer ripples by kind, a flow-carried crossfade on rivers, falls from 23 degrees, a swell and surf on a sea grid about the viewer, the stream in a water material of its own | Two frames 0.4 s apart from one camera; the river at half an hour (section 2.3) | sea 0.7 %, lake 10.8 %, stream 0.9 % of their pixels changing; the river shears into stripes | 18.5 %, 39.8 %, 9.4 %; no shear |
| 3 | Invisible walls | Every solid was the circle or box typed into the layout, up to 2.83 m wider than what is drawn; Ga-Koro's walkways were straight strips narrower than their leaves | Solids fitted to what is drawn, per floor height; walkway floors traced from the leaves | `tests/integration/world/collision.spec.mjs` (audit + walk check) | 1 188 places; 1 of 6 checks pass | 9 places (+ 1 accepted); 6 of 6 pass |
| 4 | Audit; collision view | - | An audit of every site for every body size; a developer view (F4 or pause, COLLISION) | `tests/unit/world/collision-audit.test.mjs`, `collision-view.test.mjs` | - | - |
| 5 | Cost | - | Measured on the same scenes and runs in both builds | `tools/matanui/perfscenes.cjs` (section 5) | 2 414 000 triangles over 12 scenes; streaming's worst frame 4.5 ms | 2 832 000 (+17 %); 10.7 ms (an ordinary frame unchanged) |

Commits: 200b86f (pop-in), 78e9e45 (water; shadows follow the drawn level), 4e4d86d (the audit and convex solids in
the ground rules), d39fed9 (solids fitted to what is drawn), ddc36de (the collision view), 959fd2e (Ga-Koro's
walkways; a knee's margin), d71e237 (Onu-Koro's stream), ed7e40d (the collision view at the bridge into Ta-Koro),
and the release commit with this document and the APK.

## 1. Object pop-in

### 1.1 What was wrong

What stands on the island (rocks, trees, large plants: `src/js/world/props.js`) is drawn in up to five ways
outward from the camera: the finest level and the middle level as GPU instances, then merged blocks of the mid
ring, the far ring and the horizon. In 0.23.0:

1. **Levels switched all at once.** The near ring chose each instance's level (finest, middle, or gone to the mid
   ring) only when it was refilled, after the camera had moved 6 m (`nearLevel`). Every thing whose distance had
   crossed a line since the last refill changed in the same frame: at a run (7 m/s) a batch of trees and rocks
   switched about every 0.9 s, in plain view.
2. **Plants vanished at 60 m.** A plant was only ever an instance: past the near ring's reach (60 m for every plant
   but the largest) it was simply not drawn.
3. **Shadows came and went.** Only the finest level cast a shadow (`castShadow = lod === 0`), so a tree lost its
   shadow when it passed to its middle level 10 to 36 m out; and the near ring filled in only what lay in the
   camera's wedge, so turning the camera brought shadows of things beside and behind it into being.
4. **Nothing was built ahead.** The rings built the nearest missing block about the viewer, one a frame; running,
   the blocks ahead of him came in late.
5. **Merged leaves had one side.** Open fronds and blades (palms, harakeke, bamboo) merged into the rings were
   missing when seen from behind.

### 1.2 What changed (200b86f, 78e9e45)

- **One schedule** (`propsData.js fadeEdges`): for a thing of a given size, the five ranges of distance and the
  edges between them, shared by the instances and the merged rings, so nothing is ever drawn by neither or by both.
  At every edge the two neighbours hand over by a complementary dithered crossfade (`fade.band`: a fifth of the
  distance, 3 to 60 m wide). Each instance decides its own share every frame by its own distance from the camera;
  each merged vertex carries its thing's foot and its two edges, so a thing fades as one.
- **Plants** go on into the mid ring, as far as 50 m per metre of their size (`fade.plantReach`), and fade out
  there. **Large rocks** stand on to the horizon at their far level. **Open leaves** are merged with their backs.
- **Shadows:** both instance levels cast them; every instance that can throw one into the sun's shadow map about the
  viewer is filled in, whichever way the camera faces; and the shadow is drawn from the same level as the thing,
  with the same crossfade (`propDepthMaterial`), so a shadow never changes on its own.
- **Building ahead:** the rings build the missing blocks nearest to where the viewer will be in 2.5 s (at most
  160 m ahead; `fade.lead`) for up to 3 ms a frame (`fade.buildMs`), always at least one block when one is wanted.
  A block is kept until it is 1.25 times its ring's reach away (`keep`, as before): a viewer pacing about one spot
  does not rebuild the rim at every turn.
- **Not** by drawing more: the rings reach as far as they did (instances to 36 and 240 m by size, the mid ring to
  220 m, the far ring to 400 m, the horizon to 1 700 m). What it costs is in section 5.

### 1.3 Checked

`node tests/integration/world/popin.spec.cjs` (headless Chromium, the game's own code driven frame by frame, at
585 x 270). Runs: the viewer moves in a straight line at 7 m/s (his run) and at 14 and 28 m/s (sprints to come);
at every frame the props alone are drawn twice from the same camera, before and after the island's update for the
next frame: a pixel that differs is something that appeared, vanished or changed level at once. Turns: the camera
swings round a standing viewer at 180 and 720 degrees a second; each frame is compared with the same frame drawn
with the near ring filled in every direction. A check fails when one frame differs in more than 12 pixels.

| Check | 0.23.0 | 0.24.0 |
|---|---|---|
| Le-Wahi's forest, running at 7 / 14 / 28 m/s | FAIL: 24 / 24 / 23 frames with pops, worst 3 570 / 3 692 / 3 873 px | PASS: 0 px |
| Ga-Wahi's harakeke toward Ga-Koro, 7 / 14 / 28 m/s | FAIL: 24 / 24 / 23 frames, worst 9 277 / 8 348 / 12 210 px | PASS: 0 px |
| The rocky slope above Ta-Wahi beach, 7 / 14 / 28 m/s | FAIL: 13 / 13 / 14 frames over the limit, worst 194 / 202 / 214 px | PASS: 0 px |
| Le-Wahi's forest, camera swinging 180 / 720 degrees a second | FAIL: 31 of 60 / 6 of 15 frames with things missing, worst 15 486 / 8 102 px | PASS: 0 px |
| Ta-Wahi beach, camera swinging 180 / 720 degrees a second | FAIL: 6 of 60 / 1 of 15 frames, worst 129 px | PASS: 0 px |

Evidence 317. The spec was watched failing on 0.23.0 before the fix was trusted.

**Tuning knobs** (`CONFIG.matanui.props`): `fade.band`, `fade.unit` (edges in steps of 2 m), `fade.plantReach`,
`fade.lead`, `fade.buildMs`, and as before `detail`, `mid`, `far`, `reach`, `keep`.

## 2. Water

### 2.1 What was wrong

The lava's crust creeps visibly, and the water had the same machinery, but in 0.23.0 it read as still:

1. **The ripples were too slow to see.** Two layers of ripples drifted at about 0.2 and 0.09 m/s: from a fighter's
   camera, a still texture.
2. **Rivers smeared.** A river's pattern was shifted by its flow times the time since the start. The flow differs
   from point to point, so the pattern sheared a little more every second and became streaks; the offset also grew
   without end, which a phone's shader precision does not keep for long.
3. **Falls never fell.** Water fell (threads running down) only where its surface was steeper than 60 degrees, all
   of it at 80. Naho Falls runs down a face of 40 degrees: it was drawn as a lake surface tilted on its side.
4. **The sea was one flat plane** at sea level: no swell, no surf.
5. **Onu-Koro's stream**, the one water under the ground, was drawn in the kit's lamp-lit `glow` material: a band
   of still light.

### 2.2 What changed (78e9e45, d71e237)

Everything moves in the shaders, by their time uniform alone: no mesh is updated on the CPU, nothing is simulated.
Every offset that grows with time is taken modulo its pattern's repeat, so the precision never runs out. No
reflections were added, no new transparency (the water was already blended) and no post-processing.

| Water | How it moves now (`CONFIG.map.water`, `CONFIG.matanui.structures.stream`) |
|---|---|
| **Sea** | Two layers of ripples, 14 m and 4.5 m to a repeat, blown two ways at 0.59 and 0.69 m/s (`anim.wind`). A swell 0.14 m high whose crests come in 1.4 m of depth apart, 0.1 a second (`anim.swell`): none where the sea is under a metre deep, so the shoreline stays where the land meets the sea, all of it from 4 m, died away by 76 m from the viewer; surf where it breaks. The sea is a grid fine about the viewer (4 m cells to 80 m, coarser to the horizon) so the swell has vertices to move. The sun glitters on the smallest ripples (`anim.glint`) |
| **Lakes** | The same two layers, gentler (`fresh.ripple`: strength 0.62, 9 m and 3.2 m to a repeat), and the glint |
| **Rivers** | The ripples, carried downstream as well at 1.4 m/s where the river runs at flow 1 (a slope of about 8 %; `anim.flow`), in two copies of the pattern 3 s apart, each laid down again when the other is at its full: it never smears. White water where it tumbles |
| **Waterfalls** (Naho Falls, the falls of the rivers off the hills) | Where the surface is steeper than 23 degrees it begins to fall, all of it from 37 (`anim.fall`): white threads 0.9 m wide drawn out downward and running down at 7.5 m/s |
| **Under the ground** (Onu-Koro's stream) | Its own light (nothing lights water under the ground), broken by the same ripple patterns, 1.1 m to a repeat, carried downstream at 0.6 m/s in two copies 2.5 s apart; the lamps' light catches the highest crests (`stream.fleck`). Its kit's normals carry the way it runs (`kits/kit_koro_onu.py stream()`) |
| **Lava** | Unchanged |

### 2.3 Checked

The built game in headless Chromium, both builds seen from the same camera, the fighter hidden and the lamps'
flicker held still, two frames 0.4 s apart (evidence 318 and 320; the numbers, 321). The share of the water's
pixels that change by more than 6 levels (of 255), and their mean change:

| Water | 0.23.0 | 0.24.0 |
|---|---|---|
| The sea, from Ta-Wahi's shore | 0.7 % (0.66) | 18.5 % (3.55) |
| Ga-Koro's lake | 10.8 % (2.60) | 39.8 % (8.46) |
| Naho Falls and its pool | 27.5 % (6.14) | 47.7 % (10.04) |
| A river's steepest stretch (white water) | 69.9 % (52.4) | 74.9 % (50.3) |
| Onu-Koro's stream (at 1170 x 540) | 0.9 % (0.25) | 9.4 % (2.87) |

The rest of the picture: at most 0.15 % of its pixels in any of them, in either build. The sea, the lake and the
stream were all but still. Naho Falls' face moved as a lake's ripples tilted on their side, blocks drifting
sideways; now threads run down it. The river's white water moved before as it does now: its fault was what time
did to it. With the water's clock set to half an hour (evidence 319), 0.23.0's river has sheared into fine
stripes; 0.24.0's looks as it did at the first second. The sea's grid is covered by
`tests/unit/world/water.test.mjs` (its lines, fine about the viewer, world-aligned as he moves, a 16-bit index).

## 3. Invisible walls and incorrect collisions

### 3.1 What was wrong

The ground rules (`src/js/world/ground.js`) stop a body with solid things (outlines on the ground with a height
range), floors over the ground (decks: pads, walkways, bridges, platforms, ramps, stairs), deep water and lava.

1. **Every solid thing was the shape typed into the layout.** Each hut, wall, tower, trunk and stone kept the
   circle or box written for it when the village was laid out (738 of them on the island). Those were up to metres
   wider than what is drawn, or stood where nothing is drawn at a body's height (a wall's footing, eaves). The
   audit (section 4) found 1 188 places round the villages and landmarks where a body was stopped with nothing
   drawn within 0.35 m of it: the widest 2.83 m, on Ga-Koro's pads.
2. **Ga-Koro's walkways were straight strips** 6.0 m wide under leaves 6.9 m across at their middles and 5.5 m
   where they meet: a body was held back over drawn leaf (up to 1.2 m) and could stand on water at the joins.
3. **A kerb is not a wall.** Once solids were fitted to what is drawn (below), things that reach into a body's
   height by a hair - Kini-Nui's plinth kerb at exactly 0.30 m, a Le-Koro root tip at 0.315 m - became walls a body
   could not step over. Fitting needs a knee's margin.

### 3.2 What changed (4e4d86d, d39fed9, 959fd2e)

- **Solids fitted to what is drawn** (`tools/matanui/solids.py`, the last step of `09_structures.py`): for each
  solid, what its pieces draw at their finest level between 0.3 and 1.8 m over the feet of a body standing there,
  on a 0.1 m raster; what a body cannot reach from outside is filled; the shape is split into convex outlines
  (0.2 m tolerance), one set per floor height (a trunk is fitted at the ground and again at each platform it
  passes); floors are left out; what reaches into the band by less than 0.05 m is not a wall (`KNEE`). Kept within
  the old shape and half a metre except over the solid's own piece (a Le-Koro trunk's root fins are followed in
  full). 738 shapes became 4 349 outlines.
- **The ground rules** (`ground.js`): a solid may be a convex outline (`'poly'`), and may hold only feet in a range
  of heights (`f0`, `f1`): the trunk beside a platform 24 m up does not stop a body on the ground under it.
  `whyBarred` says why a step is refused: `outside`, `wall`, `side` (a deck's side), `fluid`, `rail`.
- **Ga-Koro's walkways** are traced from the drawn leaves every 0.1 m along their run (`solids.walk_outline`,
  simplified to 0.03 m) and laid as railed floors of that outline (22 walkways).
- The baked shadows still come from the laid-out shapes (`03_export.py`): nothing drawn changed.

### 3.3 The three places the testers named

| Place | 0.23.0 | 0.24.0 |
|---|---|---|
| **Ga-Koro's lily pads and walkways** | 43 places at Ga-Koro, the widest 2.83 m (a hut on a pad); walkways narrower than their leaves | 1 place, 0.42 m, on the shore path (not on the pads), for a Bohrok's size only; walkways follow their leaves |
| **The bridge into Ta-Koro** | 43 places at Ta-Koro, the widest 0.48 m; those at the bridge are at its two ends: the gate's passage (0.38 m) and round the bridge head on the shore, its towers and the winch house (to 0.48 m) | 0 places |
| **Le-Koro's platforms and bridges** | 18 places up on the platforms and the upper ramp, the widest 1.36 m (a trunk's circle, one size from its roots to its crown: 1.36 m wider than the trunk where bridge 3 meets it) | 1 place, 0.41 m, near the top of the ramp, for a villager's size only |

The bridge into Ta-Koro: its walkway is 9 m wide, on stone platforms 10.8 m wide with low kerb stones along both
sides. A body crosses it end to end and stops at its sides where the walkway ends over the lava; the step is refused
because lava is there (it is not a wall), and the body's own width then reaches the platform's drawn edge.

**In the built game** (`node tools/matanui/walkshots.cjs`, the game's own input and chase camera, headless
Chromium), each fighter walks the named walkways and bridges end to end with the stick held forward:

| Walk | Length | Toaku (radius 0.9 m) | Super Tahu (0.75 m) | Dreadnought (1.35 m) |
|---|---|---|---|---|
| Ga-Koro: the great pad to pad 1 (walkway 0-1) | 44.1 m | to the end | to the end | to the end |
| Ga-Koro: the great pad to pad 6 (walkway 0-6) | 42.6 m | to the end | to the end | to the end |
| Ga-Koro: pad 1 to pad 11 (walkway 1-11) | 43.5 m | to the end | to the end | to the end |
| The bridge into Ta-Koro, its outer end to the gate | 75.2 m | to the end | to the end | to the end |
| Le-Koro: the ramp's landing to the plaza | 38.2 m | to the end | to the end | to the end |
| Le-Koro: the plaza to deck 3 (bridge 3) | 43.0 m | to the end | to the end | to the end |
| Le-Koro: the plaza to deck 1 (bridge 1) | 40.0 m | to the end | to the end | to the end |

The feet stayed on the floor all the way: 0.00 m off it everywhere but the bridge into Ta-Koro, 0.05 m (the
seams between its platforms). Then from the middle of a floor straight at its edge, how far each went before the
next step was refused, and why:

| Edge | Toaku | Super Tahu | Dreadnought | Refused because |
|---|---|---|---|---|
| Ga-Koro: walkway 0-6 where it leaves the great pad (a corner the audit found) | 4.09 m | 4.06 m | 4.07 m | deep water |
| Ga-Koro: walkway 0-1, its west side | 3.21 m | 3.22 m | 3.22 m | deep water |
| Ga-Koro: walkway 0-1, its east side | 3.45 m | 3.44 m | 3.41 m | deep water |
| The bridge into Ta-Koro, its west side | 4.49 m | 4.49 m | 4.49 m | lava |
| The bridge into Ta-Koro, its east side | 4.50 m | 4.50 m | 4.50 m | lava |
| Le-Koro: bridge 3, its north side | 3.00 m | 2.99 m | 2.94 m | its railing |

Every body stopped with its middle at the floor's own end (at most 0.06 m of floor left ahead of it): nothing
solid held any of them short of it, whatever its size.

The collision view's pictures at the three places, for each fighter: evidence 324; the walks' own lines, 325.

### 3.4 What remains, and what is accepted

`collision.spec.mjs` holds the island to these limits: no body held more than 0.5 m short of what is drawn at the
three named places, 0.75 m anywhere, and at most 12 such places on the island. Today: 9, and one accepted place.

| Where | Gap | Why it is left |
|---|---|---|
| Kini-Nui's summit (accepted) | 1.2 m | The summit's floor is the temple's drawn top, railed. The audit follows a drawn face as floor while it is no steeper than 53 degrees and has dropped less than 0.9 m, so it sees the floor go on 1.2 m down the temple's 43 degree sides, which no body may walk |
| Le-Koro, the ground among the trunks (3) | 0.68 to 0.74 m | Root tips on sloping ground: drawn, but lower than a knee over the feet of a large body standing uphill (Toaku, Dreadnought); a solid stops feet of every height alike, so it holds that body as it holds one coming from downhill, whose shins it would meet |
| Le-Koro, near the top of the ramp (1) | 0.41 m | A villager's size only: a corner where two drawn surfaces meet |
| Kini-Nui's summit (2) | 0.48, 0.53 m | Two solids on the summit, fitted a little wide at corners |
| Onu-Koro's gate (2) | 0.45, 0.46 m | New with the fit (0.23.0 had none here): two of the cavern's fitted outlines at its mouth inside the gate, a little wide at their corners |
| Ga-Koro's shore path (1) | 0.42 m | The same, for a Bohrok's size |

The audit's own ruler (a 0.35 m tolerance, samples 0.25 m apart round each body, what is drawn 0.3 to 1.8 m over
its feet) leaves a little over that tolerance where two drawn surfaces meet at a corner. Of the nine, one is on a
floor the testers named: near the top of Le-Koro's ramp, 0.41 m, for a villager.

### 3.5 Deep water: a barrier for now, for swimming later

There is no swimming yet. A body may wade into water up to 1.0 m deep (`CONFIG.matanui.ground.wade`) and no
deeper: everywhere on the island, the edge of deep water is a barrier. At Ga-Koro that is the edges of the pads
and walkways over the lake and the lake's shores: 181 stretches, about 914.5 m of edge (135 stretches, 931 m in
0.23.0: the traced walkways moved them). They are kept on purpose and listed apart by the audit ("deep-water
barriers"), and the collision view draws them in blue ("deep water - no swimming yet").

**When swimming comes:** the one rule is `Ground.whyBarred`'s `fluid` refusal (`ground.js`, `_excess`: water
deeper than `wade`); lava stays a barrier (`lavaDepth`). The audit's deep-water list is then the list of edges to
check; the walkways' and pads' floors already follow what is drawn, so a body climbing out of the lake meets them
where they are.

### 3.6 Barriers kept on purpose

- **Lava**: any lava deeper than 0.05 m (Ta-Koro's lake: 651 stops along the bridge and the shore).
- **Railed edges over a drop**: Le-Koro's platforms, bridges and ramp 28.7 m up (84 places, 80 of them where a
  railing or a parapet is drawn), Ko-Koro (22), Onu-Koro (20), Ta-Koro (11), Ga-Koro (3), Kini-Nui (2). A body does
  not step off a high floor by walking; where nothing is drawn at such an edge it is the floor's own lip.
- **Walls** (ground more than a step higher), the **side of a deck** too high to step onto and too low to pass
  under, and the island's **edge**.
- Every solid that stands where something is drawn at a body's height.

### 3.7 Checked

`node tests/integration/world/collision.spec.mjs` runs the audit and the walk check on the island as exported:

| Check | 0.23.0's island | 0.24.0's island |
|---|---|---|
| Crossing the bridge into Ta-Koro nothing undrawn stops a body (any place at Ta-Koro counts) | FAIL (43 places; the widest 0.48 m, at the bridge head on the shore) | PASS (0) |
| On Ga-Koro's lily pads and walkways no body is held more than 0.5 m short | FAIL (2.83 m) | PASS (0.42 m) |
| On Le-Koro's platforms, bridges and upper ramp, the same | FAIL (1.36 m) | PASS (0.41 m) |
| Round every village and landmark no body is held more than 0.75 m short | FAIL (2.83 m) | PASS (0.74 m) |
| The whole island has at most 12 such places | FAIL (1 188) | PASS (9, and 1 accepted) |
| Every body still walks into every village by its ways, climbs every stair and ramp, and leaves only by its ways out | PASS | PASS |

Bodies, by radius: a villager (0.45 m), a Bohrok (0.62), Super Tahu (0.75), Toaku (0.9) and Dreadnought (1.35).
Evidence 322 (the spec on both islands) and 323 (the audit by site).

## 4. The island's audit, and the developer collision view

**The audit** (`src/js/world/collisionAudit.js`, pure; `tools/matanui/collisionaudit.mjs` runs it on the island):
at every village and landmark it stands a body of each size at every place one can stand (every 0.25 m, on the
ground and on every floor a body can walk to) and steps it 0.3 m in 16 directions with the ground rules' own step.
Each stop is set against the triangles the site draws: a body held by a solid with nothing drawn within 0.35 m at
its height is an invisible wall; a body refused at a deck's side, at deep water or lava, or at a railed edge, with a
floor drawn going on beyond, is one too. It also checks every floor against what is drawn under it (walking on air,
sunk, the ground rising through it) and walks round every solid. Deep-water edges are listed apart.

    node tools/matanui/collisionaudit.mjs [--json=report.json] [--list=8] [--dir=assets/world/matanui]

| Site | 0.23.0: places (widest) | 0.24.0: places (widest) |
|---|---|---|
| Ta-Koro | 43 (0.48 m) | 0 |
| Ga-Koro | 43 (2.83 m) | 1 (0.42 m) |
| Po-Koro | 352 (2.34 m) | 0 |
| Ko-Koro | 291 (1.83 m) | 0 |
| Le-Koro | 24 (1.36 m) | 4 (0.74 m) |
| Kini-Nui | 21 (1.89 m), and the accepted summit edge | 2 (0.53 m), and the accepted summit edge |
| Onu-Koro's gate | 0 | 2 (0.46 m) |
| Onu-Koro | 414 (2.04 m) | 0 |
| **Island** | **1 188** | **9** |

(0.23.0's island measured with today's audit, so that the two columns are measured alike.)

**The collision view** (`src/js/world/collisionView.js`): a developer tool, off at every start and not remembered;
F4, or the pause menu's COLLISION (a phone has no F4: it sits by PERF for the device tests). It draws over
everything, round the player within 30 m:

- red: solid things that stop feet at the player's height, from the ground to a body's height;
- green: walkable floors over the ground (decks) at their tops;
- yellow: a railed floor's edges (no stepping off), a rail's height over it;
- blue: deep water's edge (no swimming yet); orange: lava's edge - at the fluid's surface, or at the top of a floor
  standing over it (a bridge), where a body on it is stopped.

The lines are worked out again when the player has gone 4 m or a level up or down; off, it costs nothing. Long
lines are drawn in pieces of at most 2 m: drawn whole, the bridge into Ta-Koro's 75 m edges were lost when one end
was behind the camera (ed7e40d; evidence 326, the same frame drawn both ways). Settings:
`CONFIG.matanui.collisionView`. Tests: `tests/unit/world/collision-view.test.mjs` (10).

## 5. Performance, before and after

**How it was measured.** `node tools/matanui/perfscenes.cjs --run`, on 0.23.0's build and on this one, one after
the other in the same container with nothing else running: headless Chromium with SwiftShader (software rendering on
a desktop processor), the canvas 1170 x 540. Twelve scenes: the fighter at a fixed place facing a fixed way, 150
frames for everything to stream in round the game's chase camera, then a frame drawn and counted. Six runs: the
island streamed past a viewer moving 420 m in a straight line through Le-Wahi's forest and from Ga-Wahi's harakeke
into Ga-Koro, at 7 m/s (the run) and at 14 and 28 m/s, 30 updates a second, the chase camera behind him; for every
frame, the processor time of the island's update and of its pass for the camera, and what was built. Every number,
and the raw lines of both builds, is in evidence 327.

**What it cannot say: frames a second on a phone.** No phone was available. SwiftShader draws on the processor:
issuing a frame takes 0.4 to 1.3 ms here in both builds, and that says nothing about a phone's graphics chip. What
carries over to a phone is what is asked of it: triangles, draw calls, shader programs, memory, and the processor
time of the island's own work in a frame. Whether 0.24.0 holds 30 frames a second on Android is unmeasured, as
0.23.0's was (`MATA_NUI_REMAINING_WORK.md` 1); the overlay for that test is in the build (pause, PERF).

**The scenes** (triangles a frame; draw calls, shader programs and the geometry the island holds, 0.23.0 / 0.24.0):

| Scene | 0.23.0 | 0.24.0 | Draw calls | Programs | Island geometry (MB) |
|---|---|---|---|---|---|
| Ta-Wahi beach, where the island is entered | 355 822 | 412 757 (+16 %) | 162 / 166 | 66 / 68 | 24.2 / 27.8 |
| Ga-Koro's great pad | 315 037 | 388 628 (+23 %) | 162 / 165 | 74 / 76 | 31.9 / 36.9 |
| Ga-Koro, a shore walkway | 168 140 | 206 858 (+23 %) | 90 / 98 | 74 / 78 | 27.1 / 32.2 |
| The bridge into Ta-Koro | 301 809 | 328 068 (+9 %) | 126 / 129 | 74 / 78 | 34.3 / 38.2 |
| Ta-Koro's court | 142 743 | 166 199 (+16 %) | 74 / 81 | 74 / 78 | 29.3 / 33.0 |
| Po-Koro | 113 949 | 128 769 (+13 %) | 62 / 69 | 74 / 78 | 34.2 / 36.9 |
| Ko-Koro's plaza | 152 376 | 177 438 (+16 %) | 75 / 82 | 74 / 78 | 33.9 / 37.6 |
| Le-Koro's plaza | 318 754 | 341 818 (+7 %) | 92 / 92 | 74 / 78 | 39.6 / 43.4 |
| Deep in Le-Wahi's forest | 140 960 | 191 020 (+36 %) | 64 / 66 | 74 / 78 | 31.2 / 34.6 |
| Ga-Wahi's harakeke | 169 811 | 223 753 (+32 %) | 97 / 111 | 75 / 78 | 34.2 / 39.0 |
| Kini-Nui's platform | 173 673 | 206 057 (+19 %) | 110 / 121 | 75 / 78 | 37.0 / 40.5 |
| Onu-Koro's plaza (under the ground) | 60 775 | 60 775 (0 %) | 15 / 16 | 76 / 80 | 41.3 / 44.2 |

Over the twelve scenes, 17 % more triangles (2 414 000 to 2 832 000); up to 14 more draw calls; 2 to 4 more shader
programs (the materials that are new: the sea's, the stream's, the props' shadows with their crossfade); 2.7 to
5.1 MB more geometry.
The villages, the terrain and the fresh water and lava draw what they drew (the same triangles in every scene). The
difference is what stands on the island, and the sea:

- **Large rocks stand on to the horizon** at their far level, where they used to end with the far ring at 400 m
  (and popped there): about 31 000 triangles more in the horizon ring at every place on the surface.
- **Plants go on past 60 m**, into the mid ring: up to 58 000 triangles more in that ring where they grow thickest
  (Ga-Koro's shore, Ga-Wahi's harakeke), none at Po-Koro.
- **The sea's grid** (8 192 triangles) for the swell; **shadows** from both instance levels, round the viewer in
  every direction; and inside a crossfade's band a thing is drawn at both its levels, each in part.

(The rings' figures are what they hold; how much of it a frame draws depends on where the camera looks.)

**Streaming** (processor time of the island's work in a frame, ms: the median, the 95th percentile and the worst of
the run; 0.23.0 -> 0.24.0):

| Run | Speed | Island update: median / 95th / worst | Camera pass: 95th / worst | Blocks built | Terrain tiles built |
|---|---|---|---|---|---|
| Through Le-Wahi's forest | 7 m/s | 0 / 0.1 / 3.7 -> 0 / 0.1 / 3.3 | 0 / 0.8 -> 0 / 2.2 | 7 -> 7 | 28 -> 28 |
| | 14 m/s | 0 / 0.1 / 4.0 -> 0 / 0.1 / 3.9 | 0.1 / 0.3 -> 0.3 / 0.7 | 6 -> 6 | 17 -> 17 |
| | 28 m/s | 0 / 0.1 / 3.5 -> 0 / 0.1 / 4.5 | 0.1 / 0.4 -> 0.5 / 0.7 | 6 -> 6 | 13 -> 13 |
| Ga-Wahi's harakeke into Ga-Koro | 7 m/s | 0 / 0.1 / 4.1 -> 0 / 0.1 / 6.6 | 0 / 0.6 -> 0 / 0.7 | 23 -> 23 | 45 -> 45 |
| | 14 m/s | 0 / 0.2 / 4.5 -> 0 / 0.1 / 7.2 | 0.1 / 0.3 -> 0.1 / 0.3 | 21 -> 21 | 37 -> 37 |
| | 28 m/s | 0 / 0.6 / 4.5 -> 0 / 1.1 / 10.7 | 0.1 / 0.3 -> 0.3 / 0.8 | 21 -> 23 | 37 -> 37 |

(The browser's clock here counts in tenths of a millisecond: 0 is under 0.1 ms.) An ordinary frame costs what it
did: the island's update takes 0.1 ms or less in 95 frames of 100 at a run, in both builds. The camera pass, where every
instance now finds its own share of each level every frame, takes up to 0.5 ms at the 95th percentile. The worst
frame is the one in which a block is built: through Ga-Wahi's harakeke into Ga-Koro it went from 4.1 to 6.6 ms at a
run and from 4.5 to 10.7 ms at 28 m/s, because the mid ring's blocks there now carry the plants and a block is built
in one frame, however long that takes; through Le-Wahi's forest it stayed 3.3 to 4.5 ms. That is the cost most likely
to show on a phone, as a hitch about once every two or three seconds of running there.

**Other costs:**

| | 0.23.0 | 0.24.0 |
|---|---|---|
| The island's data (`dist/world/matanui.js`) | 8.85 MB | 9.74 MB (the fitted outlines: 738 shapes became 4 349) |
| The game's script (`dist/game.js`) | 12.77 MB | 12.79 MB |
| The APK | 15 055 557 bytes | 15 227 589 bytes |
| Entering the island: its data loaded and built (median of five fresh pages) | 876 ms | 978 ms |
| Arriving: the fighter placed, every shader compiled, the first frame (median of five) | 523 ms | 676 ms |
| The script heap after entering (median of five) | 178 MB | 204 MB |
| The ground rules: a body's step round the villages (mean of 360 000; the slowest site) | 0.90 microseconds (1.9) | 1.48 microseconds (2.8) |

A body's step costs more because a solid is now several convex outlines (6 times as many shapes); with a few bodies
moving it is still a few thousandths of a millisecond a frame.

**If a phone needs it**, the cheapest levers are settings: `CONFIG.matanui.props.fade.plantReach` (how far plants
go, 50 m per metre of a plant's size: less draws fewer plants in the mid ring and makes its blocks lighter to
build), `reach` (how far a thing stands by its size, which carries large rocks to the horizon), `fade.band` (a
narrower band draws fewer things at two levels at once), `CONFIG.map.water.anim.grid` (the sea's fine cells), and
those of `MATA_NUI_REMAINING_WORK.md` 4. Each gives back a little of what the testers saw; the device test says
which is needed.

## 6. Regression tests, and how to run them

| What | Command | Watched failing on |
|---|---|---|
| Pop-in: runs at 7, 14, 28 m/s and camera turns, the props drawn twice from the same camera | `node tests/integration/world/popin.spec.cjs [--dist=dist]` (after `npm run build:web`) | 0.23.0's build: 13 of 13 |
| Collisions: the audit's limits at the named places and on the whole island, and the walk check | `node tests/integration/world/collision.spec.mjs [--dir=assets/world/matanui]` | 0.23.0's island: 5 of 6 |
| The audit itself, on small made-up sites | `node --test tests/unit/world/collision-audit.test.mjs` | - |
| The ground rules: convex solids, feet ranges, why a step is refused | `node --test tests/unit/world/ground.test.mjs` | - |
| The collision view's lines (10, two of them for the bridge into Ta-Koro) | `node --test tests/unit/world/collision-view.test.mjs` | the view before ed7e40d: 2 of 2 |
| The crossfade schedule, building ahead | `node --test tests/unit/world/props.test.mjs` | - |
| The sea's grid | `node --test tests/unit/world/water.test.mjs` | - |
| Everything | `npm test` (612) | - |

Tools that observe and judge nothing: `tools/matanui/walkshots.cjs` (the fighters walk the named places, pictures
with the collision view on), `tools/matanui/walkcheck.mjs`, `tools/matanui/perfscenes.cjs`.

## 7. Remaining limitations

- **No phone has run this build.** Every number here comes from headless software rendering. Whether the island
  holds 30 frames a second on a phone is still unmeasured (`MATA_NUI_REMAINING_WORK.md` 1).
- **The fixes cost something** (section 5): 7 to 36 % more triangles a frame above the ground (none in Onu-Koro's
  cavern), and a heavier worst frame where a block full of plants is built (6.6 ms at a run into Ga-Koro, 4.1 ms
  before, on a desktop processor). A block is still built in one frame; building one over several is the code-side
  fix if a phone shows the hitch.
- **Deep water is a barrier** everywhere until swimming exists (3.5).
- **Nine small gaps** remain where a body is held up to 0.74 m short of what is drawn (3.4), and the accepted
  summit edge on Kini-Nui.
- **The kerb stones of the bridge into Ta-Koro are not solid** (0.35 to 0.6 m high, along the walkway's edges): a
  body at the edge stands partly over them. The walkway stops a body's middle where it ends over the lava, so a large
  body (Dreadnought) overhangs the platform's edge by up to 0.45 m. Small floors not drawn: the 0.5 m seams between the
  bridge's platforms and their cut corners are walkway (136 of 2 964 samples).
- **The collision view's lines** are sampled every metre for water and lava, so those edges are stepped; it is in
  the pause menu of every build (with PERF) until there is a release build.
- **Water:** no reflections, no spray or mist at the falls, no wakes; the falls' threads are a texture, not geometry.
  The far lakes and the lava are meshed at the full grid at every distance (`MATA_NUI_REMAINING_WORK.md` 4.1).
- **Pop-in:** the villages switch level at distance lines with a slack (`CONFIG.matanui.structures`), not by a
  crossfade; the terrain's tiles switch level by distance as before. Neither was named by the testers; neither was
  measured by the pop-in spec, which covers what stands on the island.
