# MATA NUI — Village import and NPC budget (performance overhaul, phases 8-9)

What a village costs to draw today, the budget an imported village and its villagers (NPCs) must fit on the phone,
the import pipeline and its validator, and the NPC and mission groundwork in `src/js/perf/`.

**Status.**
- Phase 8 ("an imported village cannot blow the phone budget") delivers:
  - the budget (section 4);
  - the pipeline rules (section 5);
  - the validator `tools/matanui/villagecheck.mjs` and its tests (section 6).
  - Cutting villages into cells at run time is **not** done: `structures.js` still merges a whole site (section 3).
- Phase 9 delivers the NPC and mission infrastructure (section 7): an update scheduler, animation level of detail and
  an object pool. All three are pure, configured by `CONFIG.perf.sim` and unit-tested. **Nothing in the game uses them
  yet.** Section 7.4 says how a future NPC system plugs in.

**How to read the numbers.**
- Triangles and draw calls are counts. They are exact on any device: the game's own counters (`budget.cjs`) or the
  game's own merge functions run on the shipped data (`villagecost.mjs`).
- Times from headless Chromium (SwiftShader, a software rasteriser) compare two frames on the same machine and
  nothing more. **No number in this document is a phone frame rate or a phone frame time.**

Related:
- `design/mata-nui/MATA_NUI_ASSET_CREATION_GUIDELINES.md`: the kit contract, units and axes, LOD distances,
  Blender steps. This document extends its section 7 for imported assets.
- `production/perf-overhaul/audit/04-props-vegetation-shadows.md` B9: villages culled as one 80-174 m sphere.
- `production/perf-overhaul/audit/05-assets-textures-cpu.md`: texture memory, per-frame CPU.

---

## 1. Targets and how a frame is counted

**The phone targets (the overhaul's brief):**
- **Frame rate:** 30 FPS at least, a paced 40 normally, 60 where the phone's heat allows. Keep 25-35% of each frame as
  headroom.
- **Draw calls:** 100-150 in a typical frame; under 200 in a complex one.
- **Triangles:** 150k-300k a frame.
- **No stalls** of 50-100 ms.
- **The project ceiling** (`AGENTS.md`): 1.05 M triangles and 304 calls. The S24 ran a view of that size at 50-60 FPS
  in 0.26.4.

**Convention used here.** The overlay and `renderer.info.render` count the **main pass**; the sun's shadow pass is
counted apart (phase 1, `main.js`). In this document:
- the brief's "under 200 calls, 150-300k triangles" apply to the **main pass**;
- the shadow pass has its own allowance: **≤ 40 calls and ≤ 80k triangles** in a complex frame.
  - Le-Koro's shadow pass today is 22 calls / 47k triangles (section 2.2).
  - Fau Swamp's, the island's worst, is 56 / 231k (`PERF-CHECKPOINT.md`).

**A village frame is a complex frame.** In it the fighter stands in or near a village, so its whole lod0 is within
220 m.

---

## 2. What each village costs today

### 2.1 From the data (`node --no-warnings tools/matanui/villagecost.mjs`)

**How the game draws a village** (`structures.js`):
- **Merging.** A site is merged into one mesh per kit per material. That mesh is drawn at the level its distance is
  worth: lod0 within 220 m, lod1 to 560 m, lod2 to 2,500 m, with 1.12× hysteresis.
- **Shadows.** The lit materials (stone, fibre, earth, paint) receive the sun's shadow and **cast only at lod0**.
- **Unlit materials.** Glow, halo, water and cave are unlit.

**What the tool does.** `villagecost.mjs` rebuilds those meshes with the game's own `parseKit` and `mergeSite`, then
counts them.

| site | pieces (models) | lod0 calls / tris / verts / KB | shadow casters lod0 | lod1 calls / tris | lod2 calls / tris | materials (programs) | size x / y / z m | largest mesh sphere r m | obstacles (points) / decks |
|---|---|---|---|---|---|---|---|---|---|
| ta_koro | 119 (16) | 4 / 27.4 K / 82.2 K / 2408 | 2 / 22.3 K | 4 / 18.6 K | 4 / 9,497 | glow halo paint stone (4) | 178.9 / 35 / 245 | 126.4 | 825 (7,166) / 1 |
| ga_koro | 362 (15) | 3 / 21.2 K / 63.7 K / 1867 | 3 / 21.2 K | 3 / 9,234 | 3 / 1,263 | fibre paint stone (2) | 184.2 / 27.3 / 197.1 | 108.1 | 164 (1,373) / 34 |
| po_koro | 250 (12) | 4 / 31.2 K / 93.5 K / 2740 | 4 / 31.2 K | 4 / 16.4 K | 3 / 8,615 | earth fibre paint stone (2) | 265.8 / 37.4 / 218.3 | 135.6 | 1,382 (13,398) / 0 |
| ko_koro | 102 (14) | 2 / 14.9 K / 44.7 K / 1311 | 2 / 14.9 K | 2 / 7,042 | 2 / 3,547 | earth paint (2) | 193.2 / 41.5 / 168.8 | 99.0 | 885 (7,662) / 3 |
| le_koro | 225 (16) | 2 / 22.6 K / 67.9 K / 2121 | 2 / 22.6 K | 2 / 9,832 | 2 / 1,736 | fibre paint (2) | 144.3 / 75.5 / 136.9 | 79.8 | 477 (4,573) / 16 |
| kini_nui | 9 (5) | 2 / 530 / 1,590 / 47 | 2 / 530 | 2 / 364 | 1 / 186 | paint stone (2) | 50.6 / 31.7 / 80.6 | 48.0 | 179 (1,079) / 3 |
| onu_gate (mouth) | 31 (7) | 4 / 4,602 / 13.8 K / 404 | 1 / 148 | 2 / 86 | 2 / 66 | cave glow halo stone (4) | 153.2 / 11.1 / 39.7 | 72.7 | 16 (101) / 4 |
| onu_koro (deep) | 282 (28) | 4 / 48.5 K / 145.6 K / 4452 | 0 / 0 | 0 / 0 | 0 / 0 | cave glow halo water (4) | 342 / 58.2 / 200 | 174.1 | 405 (3,989) / 6 |

**Notes on the columns.**
- **Geometry bytes** are position, normal, colour and index as uploaded.
- **No village has a texture of its own.** The kit reader reads no images (guidelines §7.2). Stone, fibre, earth and
  cave sample the ground's own layer textures (`structures.js`), which are loaded for the terrain and counted there.
- **lod1 and lod2 count only what is drawn.** A model without that level is not drawn from that far. The guidelines'
  §4 table instead counts such a model at its coarsest level, so its Ga, Le and Onu lod2 sums are larger.
- **lod1 / lod0 ratio:** Ta 0.68, Ga 0.43, Po 0.53, Ko 0.47, Le 0.43, Kini 0.69. The median is 0.50.
- **lod2 / lod0 ratio:** 0.35, 0.06, 0.28, 0.24, 0.08, 0.35.

### 2.2 In the frame (`budget.cjs`, headless, 780 × 360)

Each village camera (`budget.cjs` SCENES) is measured as below:
- the whole frame;
- the same frame without each kind of object (terrain, props near and far, ground cover, villages, water, sky);
- that kind's share of the sun's shadow pass, from the renderer's own shadow counters (`renderStats().shadowCalls`,
  `shadowTriangles`).

Two corrections to `budget.cjs` were made in this phase:
- **The shadow pass was missing.** Since phase 1, `renderer.info.render` holds the main pass alone. `budget.cjs` now
  adds the shadow pass back, so "whole frame" means main + shadow again.
- **Skipping the shadow pass for the A/B did not work.** The game's `renderFrame` sets `shadowMap.autoUpdate` itself
  every frame, which undid the tool's own setting. The tool now stands in for `shadowMap.render` instead.

A Ta-Koro camera (`ta-koro-yard`) was added.

The six village cameras, measured on this branch's build (`--size=780x360`; triangles / draw calls a frame).
- "villages" is everything under `structures.group`: the site the camera stands in, at lod0, **plus any neighbouring
  site in range at lod1 or lod2** (Ko-Koro, Ga-Koro, Kini-Nui and Ta-Koro see one).
- The shadow share is the shadow pass's loss when that kind is hidden; "props near" shows its shadow share in
  brackets. Terrain, props far, cover, water and sky cast nothing.
- "rest" is what `budget.cjs` does not class: the fighter, effects and the island's other groups.

| scene | whole frame (main + shadow) | main pass | shadow pass | villages: main | villages: shadow | village share of main / shadow | terrain | props near (shadow) | props far | ground cover | water | sky | rest | programs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| le-koro-plaza | 444.9k / 194 | 398.2k / 172 | 46.7k / 22 | 22.6k / 2 | 22.6k / 2 | 5.7% / 48% | 80.6k / 35 | 141.5k / 45 (18.8k / 17) | 142.3k / 79 | 720 / 6 | 22.1k / 7 | 960 / 1 | 11.4k / 17 | 88 |
| ko-koro-plaza | 386.2k / 142 | 362.1k / 133 | 24.0k / 9 | 23.6k / 7 | 14.9k / 2 | 6.5% / 62% | 78.3k / 34 | 149.7k / 23 (3,892 / 4) | 90.4k / 50 | 0 / 0 | 9,282 / 2 | 960 / 1 | 18.9k / 23 | 88 |
| po-koro-middle | 279.7k / 101 | 243.3k / 94 | 36.4k / 7 | 31.2k / 4 | 31.2k / 4 | 12.8% / 86% | 64.5k / 28 | 89.2k / 11 (0 / 0) | 34.6k / 21 | 0 / 0 | 8,192 / 1 | 960 / 1 | 19.9k / 31 | 88 |
| ga-koro-great-pad | 425.9k / 209 | 399.6k / 204 | 26.4k / 5 | 32.8k / 11 | 21.1k / 2 | 8.2% / 80% | 122.1k / 53 | 8,582 / 2 (0 / 0) | 125.4k / 64 | 0 / 0 | 72.3k / 46 | 960 / 1 | 42.7k / 30 | 88 |
| kini-nui-platform | 524.8k / 188 | 517.1k / 179 | 7,701 / 9 | 10.5k / 10 | 530 / 2 | 2.0% / 7% | 103.7k / 45 | 217.2k / 47 (1,930 / 4) | 141.3k / 51 | 174 / 2 | 19.1k / 12 | 960 / 1 | 31.3k / 18 | 88 |
| ta-koro-yard | 353.1k / 165 | 325.6k / 160 | 27.5k / 5 | 31.6k / 7 | 22.3k / 2 | 9.7% / 81% | 112.9k / 49 | 13.7k / 4 (0 / 0) | 63.1k / 35 | 0 / 0 | 59.5k / 30 | 960 / 1 | 49.1k / 37 | 88 |

**The times were not used.** The tool also records SwiftShader milliseconds per frame and per kind. On this run they
were too noisy to read: several kinds "saved" a negative time, and other agents' browsers shared the CPU. They are
left in the tool's output and are not quoted here. They would not be phone times in any case.

**What it shows** (counts; they hold on any device):
- **Each village is drawn whole at lod0 and casts whole at lod0,** whatever part of it is in view and however small the
  60 m shadow square is.
  - Le-Koro: all 22,632 lod0 triangles are in the main pass and again in the shadow pass.
  - Ta-, Po- and Ko-Koro cast exactly their lit lod0 meshes (22,307, 31,170 and 14,916 triangles; section 2.1).
  - Ga-Koro casts 21,146 of its 21,240: one 94-triangle mesh falls outside the shadow camera.

  This is audit 04 B9 measured: each large mesh's bounding sphere has a radius of 80-174 m, so the frustum and the
  shadow camera always meet it.
- **A village is 6-13% of today's main pass, but 48-86% of the shadow pass**, at the five village cameras. Kini-Nui,
  a 530-triangle platform, is 2% and 7%. The shadow pass is where whole-site casting costs most, and cells
  (section 3) help most.
- **The dominant costs of a village frame are not the village.** They are the props (near and far rings: 77-359k
  triangles), the terrain (65-122k) and, at Ga-Koro and Ta-Koro, the water and lava (60-72k, 30-46 calls). Cutting
  those is the work of phases 2-6, not this one's.
- **Five of the six village frames are over the brief today, before any NPC.**
  - Their main pass is 326-517k triangles against the brief's 300k.
  - Ga-Koro's is also 204 calls, against 200.
  - Only Po-Koro fits (243k / 94).

  Section 4's budget assumes those other phases bring props, terrain and water back to their share.

---

## 3. Cutting a village into cells (estimate; not built)

Audit 04 B9 asks for sites cut into 32-64 m cells, each a mesh per material, so that the frustum and the shadow camera
cull by cell.

**How the estimate is made** (`villagecost.mjs`):
- Each piece goes in the cell of its origin, in plan.
- The view is the game camera's horizontal angle at 1170 × 540 (58° vertical, about 50° each side).
- The shadow square is 2 × `CONFIG.matanui.atmosphere.shadow.half` = 60 m around the fighter.
- Heights and occlusion are ignored, so the estimate errs toward drawing more.

| site | camera | whole site today: view | shadow | 32 m: cells, calls in all | view | shadow | 64 m: cells, calls in all | view | shadow |
|---|---|---|---|---|---|---|---|---|---|
| ta_koro | ta-koro-yard | 4 / 27.4 K | 2 / 22.3 K | 35, 71 | 30 / 14.4 K | 8 / 2,484 | 13, 28 | 16 / 20.1 K | 8 / 12.7 K |
| ga_koro | ga-koro-great-pad | 3 / 21.2 K | 3 / 21.2 K | 28, 38 | 17 / 9,932 | 12 / 10.5 K | 11, 19 | 9 / 16.4 K | 5 / 14.2 K |
| po_koro | po-koro-middle | 4 / 31.2 K | 4 / 31.2 K | 52, 92 | 39 / 12.7 K | 14 / 5,835 | 17, 39 | 23 / 18.0 K | 6 / 10.1 K |
| ko_koro | ko-koro-plaza | 2 / 14.9 K | 2 / 14.9 K | 31, 44 | 16 / 6,340 | 5 / 384 | 12, 17 | 10 / 9,660 | 7 / 6,600 |
| le_koro | le-koro-plaza | 2 / 22.6 K | 2 / 22.6 K | 11, 19 | 11 / 18.1 K | 14 / 22.1 K | 4, 8 | 6 / 22.6 K | 7 / 22.6 K |
| kini_nui | kini-nui-platform | 2 / 530 | 2 / 530 | 5, 9 | 5 / 382 | 9 / 530 | 4, 8 | 5 / 502 | 8 / 530 |
| onu_koro | (none) | 4 / 48.5 K | 0 / 0 | 51, 54 | | | 20, 23 | | |

**The rule that makes it pay — "hybrid" cutting.**
- Only the materials that carry the triangles and the shadow are cut: the lit ones, plus cave rock.
- Glow, halo, water and any alpha-blended material stay **one mesh for the whole site**. They are few triangles,
  cast no shadow, and cutting them would multiply calls for nothing.
- At 64 m this adds 3-35 calls a site **in all**. The view draws about half of them.

**What 64 m cells would buy** (main pass / shadow pass, at the village cameras):

| Site | Shadow triangles, today → 64 m cells | Main-pass triangles, today → 64 m cells | Extra calls in the view |
|---|---|---|---|
| Ta-Koro | 22.3k → 12.7k | 27.4k → 20.1k | +12 |
| Po-Koro | 31.2k → 10.1k | 31.2k → 18.0k | +19 |
| Ga-Koro | 21.2k → 14.2k | 21.2k → 16.4k | +6 |
| Ko-Koro | 14.9k → 6.6k | 14.9k → 9.7k | +8 |
| Le-Koro | 22.6k → 22.6k | 22.6k → 22.6k | +4 |

- **32 m cells** save more triangles but cost up to 92 calls a site (Po-Koro; 38-92 for the four largest). That is too
  many under a 200-call frame.
- **Le-Koro gains nothing.** Its trees (`tree_a`, `tree_b`: 770 triangles each, reaching 24-27 m from their origin)
  and its platforms span cells. Each tree sits in its home cell and that cell's bounds grow to hold it. A village of
  pieces wider than a cell cannot be culled by cell, which is why section 4 limits a piece to 64 m.

**Decision recorded for the pipeline:**
- cells of **64 m** (`CONFIG.perf.imports.cell`);
- hybrid cutting;
- a piece belongs to the cell of its origin;
- a cell's bounds are the union of its pieces' bounds, not the cell square.

The runtime change, in `structures.js` (merge per cell per material, the same LOD switching per site, one bounding
sphere per cell), is **future work**. It was not made in this phase.

---

## 4. The budget an imported village and its NPCs must fit

### 4.1 The frame, split

These shares are targets for a complex village frame. They are not measurements. Today the props are far above their
share, and so are the terrain and water at the shore villages (section 2.2). Cutting those is the work of phases 2-6.

| Main pass (≤ 200 calls, ≤ 300k triangles) | Calls | Triangles | Basis |
|---|---|---|---|
| Terrain | 35 | 80k | measured at Le-Koro and Ko-Koro: 34-35 calls, 78-81k (28-53 calls, 65-122k over the six) |
| Props, near and far rings | 60 | 90k | phase 2's target (today 32-124 calls, 77-359k) |
| **The village** (64 m cells, about half in view) | 24 | **45k** | 15%: section 4.2 |
| **Its NPCs** (6 near, 10 mid, 24 far) | 18 | **52k** | section 4.4 (worst case, every tier full) |
| Water | 7 | 22k | measured at Le-Koro (Ga-Koro and Ta-Koro, with lava: 30-46 calls, 60-72k) |
| Ground cover | 6 | 1k | measured at Le-Koro |
| Sky, the fighter, effects, HUD-in-scene | 18 | 12k | measured "rest" at Le-Koro, 17 calls, 11k (17-37 calls, 11-49k over the six) |
| **Sum** | **168** | **302k** | 32 calls of headroom under 200 |

| Shadow pass (≤ 40 calls, ≤ 80k triangles) | Calls | Triangles | Basis |
|---|---|---|---|
| The village: lit materials, ≤ 4 cells meet the 60 m square | ≤ 16 | ≤ 24k | 4 cells × `cellTris` 6,000; 4 lit materials |
| Its NPCs: the near tier casts, nothing else | 6 | 30k | 6 × 5,000 (lod0) |
| Props near (today at Le-Koro) | 17 | 19k | measured |
| The fighter | 1-2 | 5k | Toaku 5,145 |
| **Sum** | **≤ 41** | **≤ 78k** | one call over in the worst case only |

The worst case has every cell in the square with four lit materials. Each lit material is one shadow call per cell, so
an import should keep to the two or three lit materials today's villages use.

### 4.2 A village (`CONFIG.perf.imports.budgets.village`, per file)

| Item | Limit | How it was derived |
|---|---|---|
| Triangles lod0 | **45,000** | 15% of a 300k main pass, with the whole village in view: the worst case at lod0. Today's surface villages are 14.9k-31.2k. Guidelines §7.2's 55,000 is the range the game had been checked at; this is the frame-share number, and it is the one imports are held to. |
| Triangles lod1 (≤ 560 m) | **22,500** | 0.5 × lod0. The kits' lod1/lod0 runs 0.43-0.69 with a median of 0.50. Neighbouring surface villages are 314-506 m apart edge to edge, so standing in one, the next can be at lod1: the two together then cost ≤ 67.5k, and with cells the near one's view half brings that back near 45k. |
| Triangles lod2 (≤ 2,500 m) | **9,000** | A high view (Mount Ihu) can hold the five surface villages at lod2 at once, and 5 × 9,000 = 45,000, one village's lod0 share. Today: Ta 9,497 (over by 5.5%), Po 8,615, the rest 186-3,547. |
| Levels | ≥ 3 | lod0, lod1, lod2: the switching in `structures.js`. |
| Draw calls merged by material | ≤ 8 | Guidelines §7.2: the merge is per material. Today 2-4. |
| Draw calls in 64 m cells, all cells | ≤ 40 | The view draws about half of them, so ≤ 24 in view (4.1). Today 8-39. |
| Triangles in the fullest cell | ≤ 6,000 | The 60 m shadow square meets at most 4 cells of 64 m, so the village's shadow stays ≤ 24k. Today's surface villages: 2,100-6,588 (Le-Koro is over, by its trees). |
| Largest mesh across | ≤ 64 m | A piece no wider than a cell, or the cell cannot be culled (Le-Koro, section 3). The Onu cavern (265 m) is the exception the budget is not for: it is shown only once the viewer is under the ground and casts nothing. |
| Across in plan | ≤ 400 m | The largest site today is 342 m (Onu, underground) and 266 m on the surface. |
| Materials | ≤ 8 | One program each at most. Every new material name is a new program to compile and link: a stall on first sight. |
| Alpha-blended / alpha-tested materials | ≤ 1 / ≤ 1 | Blended surfaces are sorted and drawn back to front, never batched. Tested ones discard in every depth pass (audit 04 B2). |
| Textures | ≤ 4, ≤ 2048², ≤ 6 MB GPU | See 4.5. |
| Collision proxies | ≥ 1 | See 4.6. |

### 4.3 One building or piece (`budgets.building`, per model; the default for a kit file)

| Item | Limit | Derivation |
|---|---|---|
| Triangles lod0 / lod1 / lod2 | 1,100 / 660 / 330 | Guidelines §7.2: the landmark limit (Ta-Koro gate 1,080), × 0.6 and × 0.3. |
| Materials, calls merged | ≤ 8 | As the village. |
| Largest model across | ≤ 64 m | One cell. |
| Textures | ≤ 2, ≤ 1024², ≤ 2 MB | A piece shares its village's atlas (5.5); its own textures are exceptions. |

### 4.4 NPCs (`budgets.npc` per model; `CONFIG.perf.sim.npc` per village)

**Screen size decides the tiers.** A villager's height on screen (`screenPx` in `animLod.js`): a 1.75 m villager on a
540 px-tall buffer with the 58° camera is about 487 × 1.75 / d px.
- 25 m: 34 px. Most of the near tier lies inside the 60 m shadow square (± 30 m round the fighter).
- 60 m: 14 px.
- 120 m: 7 px, a speck.

These distances are the tiers (`CONFIG.perf.sim.tiers`).

| Tier | Distance | At most | Model level | Calls | Triangles | Shadow | Updated (scheduler) | Animated (anim LOD) |
|---|---|---|---|---|---|---|---|---|
| near | < 25 m | **6** | lod0 ≤ 5,000 | 6 | ≤ 30k | casts (6 calls, ≤ 30k) | every frame | every frame above 80 px (about 11 m), else every 2nd |
| mid | 25-60 m | **10** | lod1 ≤ 1,500 | 10 | ≤ 15k | none | every 2nd frame | every 2nd (≥ 30 px) or 4th |
| far | 60-120 m | **24** | lod2 ≤ 300, instanced | 1-2 | ≤ 7.2k | none | every 4th frame | every 8th, or a fixed pose |
| dormant | > 120 m | data only | not drawn | 0 | 0 | none | every 30th frame (0.5-1 s) | frozen |

**Why these counts.**
- **Near: 6 full skinned figures.** Each is one draw and one skeleton. 6 × 5k = 30k main and 30k shadow.
- **Mid: 10.** They are small, so lod1 is enough; no shadow (at 25-60 m they are mostly outside the shadow square).
- **Far: 24.** One `InstancedMesh` per material of a lod2 stand-in, posed rigidly or with a few baked pose frames.
  Twenty-four specks cost one call.
- **Worst case.** Total main pass 18 calls / 52k triangles (4.1). A village that wants more people puts them in the
  mid and far tiers: that is where they cost least.

| Per model | Limit | Derivation |
|---|---|---|
| Triangles lod0 / lod1 / lod2 | 5,000 / 1,500 / 300 | lod0 at about Toaku's 5,145 (the playable fighter, the best-looking figure on screen); lod1 = 0.3× for 14-34 px; lod2 a silhouette. |
| Materials / calls merged | ≤ 2 | One body, at most one alpha-tested part (hair, cloth fringe). |
| Joints in a skin | ≤ 48 | Toaku and Dreadnought have 66, Sidorak 36, the Bohrok 23-25. 48 is a full body rig with simplified hands, and keeps the near tier's bone work at ≤ 288 matrices a frame (below). |
| Textures | ≤ 2, ≤ 1024², ≤ 1.5 MB | KTX2 (4.5). Toaku's one 1024² WebP is 5.3 MB as RGBA8 with mips; as ASTC/ETC2 it would be 1.3 MB. |
| Across | ≤ 6 m | A person, or a Rahi the size of a Bohrok (2.6-2.8 m). |

**Animation cost (CPU).** The unit is bone matrices recomputed per frame. Each one is a matrix product in
`skeleton.update()`, plus a bone-texture upload per skeleton. The mixer evaluates about three tracks per joint per
playing action. Worst case for a full village (48 joints each):

| Tier | Figures | Rate | Bone matrices / frame |
|---|---|---|---|
| near | 6 | 1 (≥ 80 px), else 1/2 | ≤ 288 |
| mid | 10 | 1/2 or 1/4 | ≤ 240 |
| far | 24 | instanced, no skeleton | 0 |
| **Sum** | | | **≤ 528** |

For comparison, a horde fight with Toaku (66) and six Bohrok (about 24 each) is 210 a frame. The scheduler's
per-frame budget (7.1) also bounds the NPC logic: 6% of the paced interval, 1.0 / 1.5 / 2.0 ms at 60 / 40 / 30 FPS,
clamped to 0.5-2.5 ms. That is measured on the device itself by `performance.now`, so it holds on any phone.

### 4.5 Textures

| Rule | Value | Why |
|---|---|---|
| Format | **KTX2** (Basis Universal), transcoded on the device to **ASTC 4x4** where the GPU has it (the S24 does), else **ETC2 RGBA** (every WebGL 2 device has ETC2) | 1 byte a texel either way, against 4 for PNG, JPEG or WebP decoded to RGBA8. A JPEG's missing alpha saves nothing on the GPU (audit 05 §5.3). The KTX2 loader and its fallback are phase 7's plan. |
| Mode | UASTC for normal and detail maps; ETC1S for colour | UASTC keeps normals clean; ETC1S is the smaller file. |
| Size | ≤ 2048² for a village atlas, ≤ 1024² for a piece or an NPC; power of two | A full mip chain (4/3) and no resize at upload. |
| Count | ≤ 4 a village, ≤ 2 an NPC model | Each is a bind and a sampler slot. |
| GPU memory (estimate, with mips) | ≤ 6 MB a village; ≤ 1.5 MB an NPC model | 4 × 1024² KTX2 is 5.3 MB, and so is one 2048² atlas; 6 villages at the limit hold ≤ 36 MB. |
| Until phase 7 lands | a texture is uploaded as RGBA8: **4×** the estimate | `villagecheck` prints the estimate for the file as it is, and "textures not KTX2" as a line of its own. |

### 4.6 Collision

The island's collision is not mesh collision. It is:
- plan polygons (obstacles);
- walkable tops (decks);
- the ground's height grids (`09_structures.py` lays them out from each piece's shape).

So an imported piece brings **proxies**, which the pipeline converts:
- a box or convex hull per solid part, named `<model>__col` or `<model>__col<n>` (Unreal's `UCX_`, `UBX_` and Godot's
  `-col` are also recognised);
- ≤ 64 triangles a proxy;
- never drawn.

**Budget per village:**
- ≤ 1,500 obstacles and ≤ 15,000 polygon points (today's largest: Po-Koro, 1,382 and 13,398);
- ≤ 40 decks (today's most: Ga-Koro, 34).

`villagecheck` checks that proxies exist and counts their triangles. The conversion to obstacles and decks, and their
count, is the layout script's to check. Today's kits carry no proxies on purpose: their collision is laid out from
the plan by `09_structures.py` (guidelines §11). So the "collision proxies" line reads OVER for them (section 6).
That line is aimed at imports.

### 4.7 Shadow casters

- Only the lit materials at lod0 cast. Glow, halo, water, cave and alpha-blended never do.
- After cells: a village casts at most what 4 cells hold (≤ 24k).
- NPCs: only the near tier casts. Mid and far never do; turn the flag off when the tier changes.
- A skinned caster's shadow costs a second skinning pass in the vertex shader. It is the near tier's 30k in 4.1, and
  the reason mid does not cast.

### 4.8 After Ta-Koro (0.31.1)

The first imported village, Ta-Koro (0.31.0), is over this section's import budget (`TA_KORO_OVERHAUL.md`, section
3.4). Beside it, the owner's Galaxy Tab S9 FE ran at 7-10 FPS. `TA_KORO_PERFORMANCE_REGRESSION.md` found why and set
the rules below, on top of 4.1-4.7.

The tablet's own triangle and draw limits are not measured yet; the TA-KORO LAB's `village` and `villagelod` views
measure them. Until they are, a new village may not exceed Ta-Koro's measured worst cases (report, section 12):

| Budget | Value | Source |
|---|---|---|
| The drawing buffer at full quality | 0.66 MP (`CONFIG.perf.resolution.budget`); the resolution rungs scale its sides by 0.85, 0.72 and 0.6, never under 360 px on the short side | the S24's own buffer (1170 x 540); the tablet drew 1.08-2.44 MP |
| An imported village in view | at most 100,000 triangles and 30 draws at full quality | Ta-Koro's worst, at its gate: 99,732 and 30 |
| A level-0 cell | at most 10,000 triangles | Ta-Koro's fullest cell, 9,379 |
| Materials | one lit material and program a village, plus one per effect | Ta-Koro |
| Draw order | the village's opaque meshes before the terrain (`CONFIG.matanui.drawOrder`); each nested `THREE.Group` given its parent's order | the terrain shaded under the village was 0.31.0's largest cost |
| Levels | four (60, 180, 500 m and far), 8 % hysteresis, on the ladder's `lod` rung | Ta-Koro |
| Shadow casters | level 0 only | Ta-Koro |

**Rules for the next village:**
1. Import it with `tools/villages/import.mjs` into 32 m cells: never one mesh, never a draw per stone.
2. Check it with `node tools/matanui/villagecheck.mjs`. A budget may be exceeded only with the reason written down and
   the owner's agreement.
3. Give its opaque meshes the village draw order. Copy the order checks in
   `tests/integration/world/ta-koro-perf.spec.cjs` for it.
4. Time it with `node tools/matanui/perflab.cjs --ratio=1 --size=1316x823` (the tablet's screen) against the build
   before it. Ship it only when it is within noise of that build, or with its cost written down.
5. Add its stops to the TA-KORO LAB (`CONFIG.perf.bench.lab.stops`), so it can be measured on the device.
6. Never raise `CONFIG.perf.resolution.budget` without a measurement on the slowest target device.

---

## 5. The import pipeline

### 5.1 Units, axes, origin

As guidelines §2:
- 1 unit = 1 metre;
- Blender Z-up becomes game +y up through the glTF exporter's "+Y Up";
- north is −z, east is +x, a yaw ψ is about +y.

There are two file layouts. `villagecheck` tells them apart: in a kit no node is moved and at least half the models
stand over their own origin (a ramp may hang off its pivot); anything else is placed.

| Layout | Origin | Use |
|---|---|---|
| **Kit** (recommended: guidelines §10) | each model at its own origin, its base on y = 0 at the ground contact, its front +z | The island places the pieces (`09_structures.py`, `placePoint`): one model used 12 times is stored once, and the layout follows the ground. |
| **Placed village** | the site's middle (island.json `structures.sites[].centre`) at the anchor's ground height; pieces translated to where they stand | A layout made elsewhere. It is checked as a whole (`--budget=village`) and then converted to a kit plus a layout. |

`villagecheck --site=<id>` places a kit exactly as the island does. It uses the site's pieces from island.json, put
through the `placePoint` formula. This checks the village the kit makes, not just the kit.

### 5.2 Naming

| What | Name | Read by |
|---|---|---|
| A model's level | `<model>__lod<n>`, n = 0, 1, 2 (the kit contract). `_LOD<n>`, `_lod<n>`, `-lod<n>` are also accepted. | `parseKit` (`propsData.js`); `LOD_NAME` in `villagecheck-lib.mjs` |
| A collision proxy | `<model>__col`, `<model>__col<n>` (also `UCX_`, `UBX_`, `UCP_`, `USP_` prefixes; `-col`, `-colonly` suffixes) | `COLLISION_NAME` |
| Model names | lower case, `a-z 0-9 _`, unique in the file | the layout script's piece lists |
| Material names | the kit's set: `stone fibre earth paint glow halo water cave` (guidelines §3.1). The name chooses the shader; a new name is a code change. | `structures.js` |

A name without a level suffix is level 0.

### 5.3 Levels of detail

- Three levels. Each one covers the same outline (`check.py` prints the drift) and uses the same materials.
- lod1 ≤ 0.5× and lod2 ≤ 0.2× of the village's lod0 in sum (4.2). Per model, guidelines §7.2: lod1 ≤ 0.6×, lod2 ≤ 0.3×.
- A model may lack lod2. It is then not drawn beyond 560 m: right for small things.
- No level may be richer than the one before it. The validator flags it.

### 5.4 Materials and atlases

- ≤ 8 materials a village, from the kit set (5.2).
- Vertex colour carries the tint, as the kits do (COLOR_0, sRGB, uint8; guidelines §3.1). That is why today's villages
  need no textures.
- **If an import must be textured:**
  - one **atlas** per material family, shared by every piece of the village, ≤ 2048²;
  - pieces never get their own textures, so the per-material merge (and later the per-cell merge) stays one call per
    material per cell;
  - UVs in the atlas's space; no texture arrays.
- ≤ 1 alpha-blended and ≤ 1 alpha-tested material. Prefer neither.
- Double-sided only where a surface is seen from both sides (fibre screens, leaves).
- **Today the kit reader reads no images.** A textured import needs phase 7's KTX2 loader and a change in
  `structures.js` to sample the atlas. Until then imports must be vertex-coloured.

### 5.5 Textures

KTX2 (Basis), transcoded to ASTC 4x4, else ETC2 (4.5). Make power-of-two sizes and full mip chains. The validator
reports every texture's size and format, the GPU estimate, and any texture that is not KTX2.

### 5.6 Cells

Cell size is 64 m (`CONFIG.perf.imports.cell`), with the hybrid rule of section 3:
- **Cut:** the lit materials and cave rock, per cell, by each piece's origin in plan.
- **Whole:** glow, halo, water and blended materials, for the whole site.

What this asks of an import:
- No piece wider than a cell (`meshExtent` ≤ 64 m).
- ≤ 6,000 lod0 triangles in any cell.
- ≤ 40 calls over all cells.

The validator computes all three. A placed file is cut by its node middles, and a kit is placed first with `--site`.
The runtime cut is future work (section 3).

### 5.7 Steps

1. Model in Blender to guidelines §5. Units metric, scale 1.0.
2. Name every object to 5.2. Make lod1 and lod2. Add `__col` proxies.
3. Export glTF binary, "+Y Up", no cameras or lights. Use Draco or meshopt if the file is large; `villagecheck` reads both.
4. `node tools/matanui/villagecheck.mjs <file.glb> [--budget=village|building|npc] [--site=<id>] --strict`. Fix
   every OVER line, or measure it in the game and record why it stays.
5. For a kit: run `check.py` (outline drift) and the layout script, then `villagecheck --site=<id>` on the result.
6. In the game: `node tools/matanui/budget.cjs --only=<village camera>` before and after (`AGENTS.md`: "No
   regressions").

---

## 6. The validator (`tools/matanui/villagecheck.mjs`)

**Run:**
```
node tools/matanui/villagecheck.mjs <file.glb> [more.glb ...] [--budget=village|building|npc|<budget.json>]
     [--site=<id>|all] [--cell=64] [--md=out.md] [--json] [--strict]
```

**How it reads a file.** It reads any glTF 2.0 binary through `@gltf-transform/core`, with every extension
registered: Draco, meshopt, quantized positions, KTX2 and WebP.
- Bounds are taken in world space through the node transforms.
- For a skinned mesh, bounds are taken in its bind pose, which also undoes quantization.

**What it checks.** The counting is in `villagecheck-lib.mjs`: pure functions, unit-tested in
`tests/unit/perf/villagecheck.test.mjs`.
- **Triangles per level of detail** by the naming rule 5.2:
  - per file (`village`), or for the largest model (`building`, `npc`, and any kit);
  - plus "levels ≥ 3" and "no level richer than the one before".
- **Meshes.** Nodes, primitives as authored, and draw calls if merged by material.
- **Cells** (placed files). Cells, calls over all cells, the fullest cell, the widest mesh.
- **Size.** Bounds and size in metres; across in plan.
- **Materials.** Count, alpha-blended, alpha-tested, double-sided.
- **Textures.** Count, size and format, GPU estimate with mips (KTX2 at 1 byte a texel, anything else at 4), and
  "not KTX2".
- **Skins and animations.** Most joints in a skin; animations and their keys.
- **Collision.** Proxies present (and their triangles, never counted as drawn).
- **The verdict.** Each budget line prints its value, its limit and `ok` or `OVER`. The tool exits 0 whatever it finds;
  `--strict` exits 1 if any line is over.

**Budgets** are read from `CONFIG.perf.imports.budgets`, or from a JSON file of the same shape. The default is `npc`
for a file with a skin, `building` for a kit and `village` for a placed file.

### 6.1 Today's kits, placed as the island places them (`--site=all`, budget `village`)

| file | triangles lod0 | triangles lod1 | triangles lod2 | levels | calls merged (lod0) | calls in 64 m cells | fullest 64 m cell | largest mesh across (m) | across in plan (m) | materials | blend | mask | textures | GPU MB | collision proxies |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| koro_ta.glb @ ta_koro | 27,398 | 18,562 | 9,497 **OVER** | 3 | 4 | 28 | 4,162 | 18.1 | 245 | 4 | 0 | 0 | 0 | 0 | 0 **OVER** |
| koro_ga.glb @ ga_koro | 21,240 | 9,234 | 1,263 | 3 | 3 | 19 | 3,864 | 44.8 | 197.1 | 3 | 0 | 0 | 0 | 0 | 0 **OVER** |
| koro_po.glb @ po_koro | 31,170 | 16,444 | 8,615 | 3 | 4 | 39 | 3,981 | 19.1 | 265.8 | 4 | 0 | 0 | 0 | 0 | 0 **OVER** |
| koro_ko.glb @ ko_koro | 14,916 | 7,042 | 3,547 | 3 | 2 | 17 | 2,100 | 34.4 | 193.2 | 2 | 0 | 0 | 0 | 0 | 0 **OVER** |
| koro_le.glb @ le_koro | 22,632 | 9,832 | 1,736 | 3 | 2 | 8 | 6,588 **OVER** | 52.2 | 144.3 | 2 | 0 | 0 | 0 | 0 | 0 **OVER** |
| koro_onu.glb @ onu_gate | 4,602 | 86 | 66 | 3 | 4 | 9 | 950 | 17 | 153.2 | 5 | 0 | 0 | 0 | 0 | 0 **OVER** |
| koro_onu.glb @ onu_koro | 48,536 **OVER** | none | none | 1 **OVER** | 4 | 22 | 5,900 | 265.3 **OVER** | 342 | 4 | 0 | 0 | 0 | 0 | 0 **OVER** |
| kini_nui.glb @ kini_nui | 530 | 364 | 186 | 3 | 2 | 8 | 298 | 41 | 80.6 | 2 | 0 | 0 | 0 | 0 | 0 **OVER** |

**Reading the OVER lines.**
- **Ta-Koro's lod2** is 5.5% over the summit share. Its far level keeps all four materials and the gate's 252
  triangles.
- **Le-Koro's fullest cell** is over because its great trees stand in one cell. The data estimate in section 3 cuts a
  little differently (cells from the site's own origin, not world 0) and gets 6,111.
- **The Onu-Koro cavern** is underground: one level, a 265 m cavern piece, no shadow casters. It is shown only once the
  viewer is under the ground (guidelines §4). It is the case the village budget does not fit and is not meant to.
- **Collision proxies** are OVER for every kit by design (4.6).
- **Not shown as OVER:** these kits have no textures, so the texture lines are 0. Their calls in 64 m cells are all
  ≤ 40.

### 6.2 The same kits as kits (budget `building`, largest model)

| file | lod0 | lod1 | lod2 | levels | calls merged | largest model across (m) | materials | collision proxies |
|---|---|---|---|---|---|---|---|---|
| koro_ta.glb | 1,080 | 672 **OVER** | 252 | 3 | 4 | 17.3 | 4 | 0 **OVER** |
| koro_ga.glb | 464 | 212 | 94 | 3 | 3 | 44.7 | 3 | 0 **OVER** |
| koro_po.glb | 693 | 277 | 123 | 3 | 4 | 14.7 | 4 | 0 **OVER** |
| koro_ko.glb | 218 | 128 | 75 | 3 | 3 | 30 | 3 | 0 **OVER** |
| koro_le.glb | 798 | 230 | 80 | 3 | 2 | 52.9 | 2 | 0 **OVER** |
| koro_onu.glb | 2,826 **OVER** | 86 | 66 | 3 | 5 | 265.3 **OVER** | 6 | 0 **OVER** |
| kini_nui.glb | 160 | 90 | 24 | 3 | 2 | 41 | 2 | 0 **OVER** |

Ta-Koro's gate has a rich lod1 (0.62×). Onu's cavern is the one-off "whole structure" of guidelines §7.2 (≤ 3,000);
the building budget is the landmark one.

### 6.3 The game's characters against the NPC budget (`--budget=npc`)

| file | lod0 | lod1 | lod2 | levels | calls merged | across (m) | materials | textures | largest side | GPU MB | not KTX2 | joints |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| toaku.glb | 5,145 **OVER** | none | none | 1 **OVER** | 1 | 0.8 | 1 | 1 | 1024 | 5.33 **OVER** | 1 **OVER** | 66 **OVER** |
| tahu.glb | 30,307 **OVER** | none | none | 1 **OVER** | 1 | 1.2 | 1 | 3 **OVER** | 1024 | 16 **OVER** | 3 **OVER** | 32 |
| sidorak.glb | 4,899 | none | none | 1 **OVER** | 2 | 1.7 | 2 | 2 | 256 | 0.67 | 2 **OVER** | 36 |
| dreadnought.glb | 29,529 **OVER** | none | none | 1 **OVER** | 1 | 1.1 | 1 | 3 **OVER** | 1024 | 16 **OVER** | 3 **OVER** | 66 **OVER** |
| lehvak.glb | 2,243 | none | none | 1 **OVER** | 2 | 2.6 | 2 | 2 | 256 | 0.35 | 2 **OVER** | 23 |
| tahnok.glb | 2,387 | none | none | 1 **OVER** | 2 | 2.8 | 2 | 2 | 256 | 0.35 | 2 **OVER** | 24 |

- **These are fighters and enemies, not villagers.** They are here as yardsticks.
- **A Bohrok, as it ships, is the closest to a far- or mid-tier villager.** It would pass with three levels and KTX2
  textures.
- **No character in the game has a lower level today.** Every one is drawn at full detail at any distance, and the
  NPC tiers assume models that have them.
- "Across" is in plan, in the bind pose: Toaku stands 1.7 m tall.

---

## 7. NPCs and missions: the infrastructure (`src/js/perf/`)

All three modules are pure: no three.js, and an injected clock. They allocate nothing per frame and are configured
by `CONFIG.perf.sim`. Their tests live in `tests/unit/perf/`: `sim-scheduler`, `anim-lod` and `pool`, 33 tests with
fake clocks, so they are deterministic.

### 7.1 The update scheduler (`simScheduler.js`)

**Tiers** (`tierFor`):

| Tier | Distance | Updated |
|---|---|---|
| near | < 25 m | every frame |
| mid | < 60 m | every 2nd frame |
| far | < 120 m | every 4th frame |
| dormant | beyond | every 30th frame, or never (`every.dormant: 0`) |

- **Hysteresis.** Moving out, an entity keeps its tier until it is 1.1× past the line.
- **Off screen** it drops one tier, unless within 8 m (`close`), where it can still reach the fighter.

**Spread.** A tier of n entities updated every k frames runs n / k of them a frame, round-robin from a cursor. A
fractional credit carries the remainder:
- 12 far entities at k = 4 run exactly 3 a frame, each once every 4 frames (tested);
- 5 mid entities at k = 2 run 3, 2, 3, 2, ...

There are never 12 on one frame and none on the next three.

**Time.** `frame(gameTime)` hands each update the game seconds since **its own** last update.
- An entity updated every 4th frame at 30 FPS gets dt = 4/30 s. It must integrate that as one step (or sub-step it),
  as the game's frame-rate independence asks (`timestep.js`).
- The scheduler never clamps dt: a dormant entity woken after 20 s is handed 20 s.
- The first frame counts from the first frame, not from clock 0.

**Budget.** `frame(time, budgetMs)` stops starting updates once `budgetMs` of its clock has passed.
- Near always runs. Mid, far and dormant run in that order, so the farthest are deferred first.
- A deferred entity keeps its place at the head of its tier and runs first next frame.
- One that has waited `starve` (4) × its interval runs even over budget, one per tier a frame, so nothing starves.
- `simBudgetMs(intervalMs, cfg)` gives 6% of the paced interval, clamped to 0.5-2.5 ms.

**Safety.**
- An update may add, remove or re-tier entities, itself included. None runs twice in one frame (tested, and the test
  was watched failing without the guard).
- Fixed typed arrays of `capacity` (256). `add` returns -1 and counts `stats.rejected` when the scheduler is full.

**Counters for the overlay** (`stats`), never reallocated:
- `entities`, `perTier[4]`, `ranTier[4]`;
- `ran`, `deferred`, `overdue`;
- `ms`, `budgetMs`, `worstMs`;
- `totalRan`, `totalDeferred`, `rejected`.

### 7.2 Animation level of detail (`animLod.js`)

**What it saves.** Every frame, three.js r170 recomputes a visible skinned mesh's bone matrices and re-uploads its
bone texture (`WebGLObjects.update` → `skeleton.update()`). A mixer evaluates every enabled action's tracks each time
it is updated.

**The rule** (`animInterval`), by projected height (`screenPx`):

| Projected height | Interval |
|---|---|
| ≥ 80 px | every frame |
| ≥ 30 px | every 2nd frame |
| ≥ 12 px | every 4th frame |
| smaller | every 8th frame |

- **Frozen** past 120 m, or after 0.5 s off screen.
- **Just off screen,** no faster than every 4th.

**The clock** (`AnimLodState.tick`). A skipped frame's dt is kept and handed to the next update, so a walk cycle keeps
its real speed at every rate (tested: no time lost).
- Frozen, it keeps at most `catchUp` (1 s), so a returning character resumes near its phase without replaying a long
  one-shot.
- Thawing, it updates at once.

### 7.3 The object pool (`pool.js`)

- **Made up front.** `new Pool(capacity, create, {reset, retire, full})` makes every object at construction (at load:
  a shader compile or an upload there is harmless).
- **No allocation after that.** `acquire` and `release` allocate nothing.
- **When full:**
  - `full: 'drop'` (the default): `acquire` returns null and counts a miss;
  - `full: 'recycle'`: it takes back the object acquired longest ago, right for effects.
- **Bad releases.** Releasing twice, or an object not from the pool, returns false and counts `badRelease`.
- `forEachActive` walks the objects in use; `releaseAll` frees them all.
- **Sizes** (`CONFIG.perf.sim.pools`): mission markers 16, projectiles 64, effects 48.

### 7.4 How a future NPC system plugs in

Nothing below exists yet. It is the contract the modules were built for.

**At load (a village's NPCs streamed in with the village):**
```js
const sim = CONFIG.perf.sim;
const sched = new SimScheduler(sim, { clock: () => performance.now() });
const tanHalf = Math.tan(camera.fov * Math.PI / 360);
for (const npc of npcs) {
  npc.anim = new AnimLodState(); npc.anim.reset();
  npc.id = sched.add(updateNpc, npc, 3);              // its logic: fn(dt, npc, id) - AI, path step, mission state
  // a fixed, generous bounding sphere: three culls a skinned mesh by the sphere of its first pose
  npc.mesh.geometry.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.6);
  // own the bone update: three calls skeleton.update() every frame for every visible skinned mesh
  const update = npc.mesh.skeleton.update.bind(npc.mesh.skeleton);
  npc.mesh.skeleton.update = () => { if (npc.bonesDirty) { npc.bonesDirty = false; update(); } };
}
const markers = new Pool(sim.pools.markers, () => makeMarker(), { retire: (m) => { m.visible = false; } });
```
- **Warm every pool and every NPC material at load,** so no first sight compiles a program mid-play (audit 05).

**Every frame, in the island's update.** This comes after the fighter and the world's streaming and before
`renderFrame()`. It is `main.js`'s loop, which this phase does not touch.
```js
// re-tier a quarter of them a frame (the scheduler's place() is cheap; distance, and the frustum test on the fixed sphere)
for (let i = frameNo & 3; i < npcs.length; i += 4) { const n = npcs[i]; sched.place(n.id, n.dist, n.inView); }
sched.frame(gameTime, simBudgetMs(pacer.intervalMs, sim));
// animation: drawn NPCs only (near and mid; the far tier is instanced, no skeleton)
for (const n of drawnNpcs) {
  const px = screenPx(sim.npc.height, n.dist, tanHalf, bufferHeight);
  const step = n.anim.tick(dt, animInterval(px, n.dist, n.inView, n.offscreenFor, sim.anim), sim.anim);
  if (step > 0) { n.mixer.update(step); n.bonesDirty = true; }
}
```

**Rules for the NPC system:**
- **Tiers drive everything at once.** On a tier change, switch the model level, the shadow flag (near only) and the
  instanced far stand-in in the same step.
- **No per-frame allocation.** Keep vectors and arrays in the NPC; the scheduler's callbacks are stored once.
- **No per-NPC raycasts against meshes.** Read the ground's height grids (`map.ground`, the fighter's own ground
  queries) at the NPC's tier rate, and walk precomputed paths.
- **Missions:**
  - Logic lives on the scheduler in the dormant tier (every 30th frame: 0.5-1 s), or in the near tier while the
    objective is in reach.
  - Markers and projectiles come from the pools. A full pool drops the spawn rather than allocate.
- **The PERF overlay** can show `sched.stats` (ran, deferred, overdue, ms against budgetMs, perTier) and the pools'
  `stats` without any change to them.

---

## 8. What is open

- **Today's village frames are over the brief** (section 2.2). Five of the six main passes are 326-517k triangles,
  and Ga-Koro's is 204 calls. Mostly props, terrain and water; section 4 holds only once phases 2-6 cut them.
- **Cells at run time.** `structures.js` still merges and culls a whole site (B9). Section 3 holds the estimate and
  the rule; the change is not made.
- **Textures in kits.** The kit reader reads no images. A textured import needs phase 7's KTX2 loader (with the
  ETC2 fallback) and an atlas-sampling material. Until then imports are vertex-coloured.
- **Collision conversion.** `villagecheck` checks that proxies exist. Turning them into obstacles and decks is the
  layout script's job and is not written for imports.
- **Ta-Koro's lod2** (9,497) is 5.5% over the summit share. Its far level could drop the halo.
- **No game character has lower levels.** The NPC tiers assume models that do.
- **No phone measurement.** Every count here holds on the S24. No frame time here was measured on it, and none is
  claimed.
