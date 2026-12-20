# Mata Nui semi-stylized overhaul — progress log

Plan: `MATA_NUI_REBUILD_PLAN.md`. Newest first.

## 2026-12-20 — LM-10: Onu-Koro and its tunnels as a separate map; the five surface mouths (0.38.0)

The owner's requests:
- Build Onu-Koro and the tunnel system from the modular cave kit, as a **separate map**.
- Put each tunnel's surface entrance where the lore puts it, looking natural in its biome.
- Huts of rough, ancient-looking stone; the owner's Noble Ruru as the face over Whenua's Great Hall.
- After the first review:
  - Onu-Koro has no door of its own on the surface;
  - Ta-Wahi's mouth near Mangai or hidden by the ground;
  - Po-Wahi's mouth in sandstone, from the Drive desert rocks or recoloured Quaternius rocks;
  - Le-Wahi's mouth moved off its slope and covered in Quaternius plants.

**The underworld** (`tools/onu/`, `src/js/world/underworld.js`, `design/mata-nui/ONU_KORO_UNDERWORLD.md`):
- A second world, `onu`, loaded only underground and unloaded on the way out.
- The floor and roof are sampled from the kit's collision meshes. Where there is no cave, the floor rises to the roof
  and becomes wall: no invisible barriers.
- A steep face (the portal skirts, n.z 0.36–0.5) gives way to the floor below it when there is 4.2 m of room under it
  (`fields.py` `floor_at`). This removed a phantom wall in the Po-Wahi tunnel.
- The old in-island Onu-Koro and its kit are removed (`koro_onu.glb`, `kit_koro_onu.py`, `plan_onu.py`).

**The five surface mouths.** Each is a baked landmark (`tools/landmarks/onu_mouths.py`), ~42k / 21k / 7.6k triangles
at LOD0/1/2:

| Mouth | Where | Look |
|---|---|---|
| Po-Wahi | The canyon's east-facing cliff | Kit-bashed from Erroratten's desert rock pack (CC BY 4.0) in sandstone; a squared portal in sandstone blocks; Midak's dome hut |
| Ko-Wahi | The icy mountainside | Granite under snow, the totem and the orb tower |
| Papa Nihu | The sea cliff over the cove | Wet bedded rock, post-and-lintel |
| Ta-Wahi | The head of a narrow ash-and-basalt ravine on Mangai's flank, 246 m from the crater | Columnar basalt; its 15–25 m walls hide it from all but down the ravine |
| Le-Wahi | Level jungle floor west of Le-Koro | A mossy broken hole; a thicket of MegaKit bushes, ferns and broad leaves round it (`06_scatter.py` `thicket`), a 5 m path to the door |

- No surface place is called Onu-Koro: the Po mouth's gazetteer entry and fast-travel stop are now `onu_tunnel_po`,
  `PO-WAHI TUNNEL`.
- **Ko icicles.** The Ko icicles over the bore are short (tips ≥ 4.1 m), so they no longer read as ground and block the
  doorway.
- **Texture fill.** `tools/landmarks/lmfill.py` fills unbaked texels from their nearest baked neighbour. This removes
  black drops at UV seams.

**Checks**
- In the built game, walking into each of the five mouths loads the underworld (`landmarkshots --walk`,
  `mouth-<m>-walk-in`: crossed `onu`).
- Coming out of the Po-Wahi mouth returns to the island before its door.
- Underworld walks pass: Po mouth to the plaza, and the plaza to the Ta fork.
- Traversecheck: 56 climbs, all pass.
- Walkcheck: the same 11 Kini-Nui lines as at 0.37.0.

**Licences.**
- The Noble Ruru is decimated from the owner's `Ruru_HP.obj`. Its source and licence are unknown: the owner should
  confirm it may be redistributed. The OBJ stays out of the repository.
- The Po rock credits Erroratten (CC BY 4.0, root `README.md`). Only the baked model ships.

**Evidence:** `production/qa/evidence/landmarks/onu-0.38.0/`.

**Tests:** 1,085 of 1,086 pass. The one failure, `network.test.mjs` "climbing a boulder of Ta-Wahi…", also fails at
0.37.0. The other three 0.37.0 failures now pass.

## 2026-12-20 — LM-9: Kini-Nui's great temple rebuilt as a landmark, the waterfall's gravel, terrain anti-tiling (0.37.0)

The owner's requests:
- Remove the dark gravel above the Kini waterfall.
- Remove the statues from the Kini platform.
- Research stylized open-world terrain texturing and apply it.
- Fix the asset pipeline (done in c6fb2d0).
- Then: "the new temple is wrong". The first round redesign was rejected. The old model in the owner's render (the
  kit `kit_kini_nui.py` before VIL-1) is in no git ref and on no disk, so it could not be restored.
- The owner asked for a rebuild without statues, after four reference pictures:
  - four tall symmetrical towers;
  - one raised platform joining them;
  - a broad ceremonial stair;
  - at the centre, the Suva-Kaita as a round, raised shrine with a sealed way down;
  - grey-green weathered stone with a few mechanical parts;
  - the surrounding landscape, the bridge and the stone head unchanged.

**The temple** (`tools/landmarks/kini_temple.py`, an original model after the owner's pictures):
- **Platform.** A battered octagonal platform, 5 m high, 36 m across the flats. A 14 m-wide front stair (20 × 0.25 m
  risers on 0.45 m treads) runs down to a paved apron at the viaduct's end. Three 7 m-wide side flights.
- **Towers.** Four cleft twin-slab towers on the diagonals, 30 m tall. Each stands on a stepped base with two arched
  fins, and its chisel tops rise outward. Bronze collars and clamps.
- **Court and Suva.** A court of four low rings. In it the Suva-Kaita: a two-tier podium, a drum with slit windows,
  and a ribbed dome with a bronze crown. Two podium flights run up to it. Between them, under a lintel, is the sealed
  door: a stone disc with a carved swirl, a bronze ring and six latch bars.
- **Materials.** Four, with the viaduct's and the head's recipes: Poly Haven rock_boulder_dry and rock_face_03 (CC0)
  and rusty_metal_02 for the bronze.
- **Size.** LOD0 / LOD1 / LOD2: 19,256 / 10,132 / 5,333 triangles. 1.7 MB of geometry, 7.5 MB of ASTC.
- **Placement.** It is a landmark like the head and the telescope (`game_export.mjs`). Its ground is its drawn top,
  with no decks and no invisible walls. You can jump off any edge.
- **Retired.** The kit temple and its kit (`kit_kini_nui.py`, `assets/world/kits/kini_nui.glb`).
- **Forecourt.** `layout.LANDMARK_GROUNDS` lays the ground under the apron level with the deck.
- **Podium flights.** They have 0.45 m treads and are 2.6 m wide, so Toaku (0.9 m radius) climbs them.
  `landmarksData.planeWay` gives their ground the plane they climb. A 0.38 m tread on the 0.4 m ground grid read as
  a wall to him.

**Checks**
- `walkcheck --site=kini_nui` now loads the landmarks' grounds, as the game does. The villager, bohrok, Tahu and
  Toaku walk the 120 m from the head's viaduct up the front stair and a podium flight to the Suva's podium.
- The dreadnought (1.35 m radius) is held at the stair's foot.
- Toaku's straight "in" lattice search stops at the flight's top turn. That is a limit of its 0.5 m lattice:
  continuous movement climbs it.
- In-game walks pass: up the front stair to the podium, round from the west flight, off the platform edge.

**The waterfall's gravel.** `RIVER_REACHES` kini `bars` 0 removes the shingle bar above the fall.

**Terrain** (`STYLIZED_TERRAIN_TEXTURING.md`):
- Three virtual anti-tiling offsets (`terrainMaterial` v15).
- A height and slope gradient tint (`style` v3).
- The visible change is small: it mostly breaks up the ash repeat in Ta-Wahi. Its GPU cost is not measured.

**Evidence:** `production/qa/evidence/landmarks/kini-0.37.0/`.

**Tests:** 1,075 of 1,079 pass. The 4 failures (406, 407, 410, 413) are the same as before this change.

## 2026-12-19 — LM-8: Kini-Nui river and bridge, the telescope turned to the sea, coast formations (0.36.0)

The owner approved both landmarks and asked for an environmental correction pass. The requests:
- Kini-Nui: one continuous bridge, water under its arches in a natural river valley, natural banks on every river,
  and no creases round the head.
- The Great Telescope: the whole rock arch perpendicular to the shore, out to sea, with the telescope at the
  seaward end. A player coming from the beach turns right, climbs a stair carved in the cliff and reaches the
  platform. Less moss, a rim that belongs to the rock, and the MNOG drawings engraved in the stone.
- Coastal rock formations wherever the coast is empty.

Mid-task the owner added: widen the whole river and its waterfall, as in the Spiril painting.

Everything is made by the pipelines. Nothing in the exported island is patched: `tools/landmarks/game_place.mjs` is
retired, and `tools/landmarks/footprints.mjs` plus `tools/matanui` replace it.

**Kini-Nui**
- **The bridge.** It is the head site's viaduct, extended to 7 arches and 92.4 m (`head_site_frame.py` `NARCH`). It
  runs from the head's landing (z 486.5) to Kini-Nui's forecourt (z 394.1), with one stone, one deck height, one
  parapet and one width. The kit bridge that carried the last stretch is gone (`09_structures.py` `kini_nui`).
- **The river.** The whole Kini stream is wider: `width_mu` 3.75 → 7.0, and its head 7 m lower, so it runs well
  under the arches' springing. Its waterfall is 55 m past the bridge (7.8 m drop, in the forest).
  - Under the viaduct, `layout.RIVER_REACHES` bends it into a broad reach from z 397.5 to 480.5. Water runs under
    all seven arches. The reach eases back to the stream's width over 60 m at each end, and its banks are steeper
    rock.
  - A few gravel bars gather downstream, beside the viaduct (`bar_side`). The terrain step hands the bar mask to
    the surface step (`terrain.npz` `bars`), so a bar is shingle however wide it is. Before that, one bar under the
    head's arches read as a grassy island.
- **The landings.** At both ends the ground stood up to 0.4 m above the 62.4 m deck and showed through the paving.
  `layout.LANDMARK_GROUNDS` now lowers it there, lowering only (`below`), to 0.45 m under the deck.
- **Every river's banks** (`02_surface.py`, `06_scatter.py`):
  - The bank is a band of wandering width, 3–13 m, with a ragged edge. It is gravel and grey cobbles, mud in the
    jungle and Ga-Wahi, and broken stone where the bank is cut steep (Poly Haven mud_forest, rocky_trail, gray_rocks).
  - Rocks lie along the banks (the processed rock kit) and flax grows by the water.
  - After the owner's reference pictures (rounded grey boulders grouped at the water's edge, some in the stream;
    small stones in the grass near it), two more layers of the kit's own boulders (no new models, no new draws):
    `riverstone`, groups straddling the edge, from about 6 m into the water to 4 m up the bank (1,448 stones), and
    `pebble`, the same stones small, scattered in the grass within about 14 m of the water (400).

**The Great Telescope**
- **Orientation.** The local shoreline was fitted (x = 0.431·z + 995.7, ocean normal (0.918, −0.395)). The whole
  formation (cliff, arch, stack, crater) now runs along that normal, out to sea: `at` (1046, 20, −100.6), yaw 0.406.
  The site is mirrored, so from the beach the stair is a right turn. It was walked in the game, not just rotated.
- **The stair** is cut into the cliff, with rock on both sides. Its first tread meets sand laid level with it
  (`LANDMARK_GROUNDS`).
- **The rock** is bare and brown (moss 0.12–0.18), and the crater rim is the stack's own rock.
- **No flat shards.** The owner saw parts of the rock as dark flat triangles. The decimated rock was shaded flat at
  32°, so each facet showed. It is now shaded smooth (75°), its detail in the baked normal map, and it keeps more of
  its triangles (stack 7,000 → 10,000, cliff 9,000 → 13,500).
- **The stair's foot.** Two of the blocks at the cliff's foot stood on the stair's line, a 3 m lump in front of the
  first tread that stopped Toaku walking up from the sand. They are now set into the face, and a unit test keeps
  that ground clear.
- **The drawings.** The MNOG base panels are traced into a relief atlas (`tools/landmarks/mnog_panels.py`) and
  engraved in the bake, in the base's own stone colours. The red stones sit in their sockets.
  - On the first bake the studs sat behind the low-poly face and the socket read as a black pit. They now sit 4 cm
    proud of it.
  - **Rights flag:** this is LEGO/Templar artwork in a public repository (`tools/landmarks/mnog/README.md`).

**Coast formations** (`tools/envassets/coast_formations.py`, procedural, Poly Haven rock_face_03 CC0)
- Two sea stacks and one sea arch, in the same build as the telescope's rock: weathered, with bedding ledges and a
  wave notch. They are added to the scanned-rock kit (`scan_rocks.glb`, 163 nodes; its atlas is now 2048×1536).
- `06_scatter.py` first placed them out in the shallows, 8–45 m off the shore. The owner did not like rock standing
  alone in the water. They now stand on the waterline where the shore carries no other rock: feet in the wash, from
  some 10 m out to a metre or two up the sand, smaller than before, each ringed by the shore's own boulders
  (`stackrock`). They stay away from the telescope, the villages, the routes and Ko-Wahi's ice: 9 of `stack_coast_a`, 2 of `stack_coast_b` and 7 of `arch_coast_a`, with 251 boulders round them. None is
  a copy of the telescope's arch.
- Their build is not byte-reproducible: two runs differ by about 90 bytes.

**Measured** (SwiftShader, 1280×720, the same cameras before and after):
| View | Draw calls | Triangles | Shadow triangles |
|---|---:|---:|---:|
| Kini-Nui aerial | 314 → 313 | 1.28 M → 1.31 M | — |
| Bridge approach | 182 → 181 | 408.6 k → 467.3 k | — |
| Under the arches | 186 → 191 | 517 k → 573 k | — |
| Head terrace | 212 → 209 | 595 k → 674 k | 25.0 k → 13.6 k |

- Most of the added triangles are the new bank stones and pebbles: the island's props went from 34,897 to 37,050.
  They reuse the kit's boulders, so they add no draw calls.
- The telescope moved, so its views cannot be compared with 0.35.0's. Its own cost is the same frame with the
  landmark hidden:
  - aerial: +12 calls, +39 k triangles;
  - beach stair: +12 calls, +39 k triangles, +3.3 k shadow triangles;
  - platform: +10 calls, +19 k triangles, +7.5 k shadow triangles.
- The telescope's triangles are 31,832 / 16,156 / 7,472 per LOD (24,398 / 12,439 / 5,984 before the smoother rock).
- Banks and coast, whole frame:
  - Ga-Wahi river: 191 calls, 504 k triangles;
  - Le-Wahi river: 248 calls, 794 k triangles;
  - sea arch: 77 calls, 200 k triangles;
  - stacks: 60 calls, 97 k triangles.
- SwiftShader counts work, not speed. Nothing here was measured on a phone.

**Walks** (`landmarkshots.cjs --walk`, the real game stepping Toaku):
| Walk | Result | Detail |
|---|---|---|
| Kini-Nui's forecourt over the viaduct to the Amaja circle | ok | 0 jumps |
| Off the viaduct into the river | ok | lands in the water at full health |
| Off the head terrace's edge | ok | |
| Telescope: along the beach, right, up the stair, over the arch to the crater | ok | about 22 s, 0 jumps, ends on the crater floor |
| Off the arch into the sea | ok | |

The stair walk failed twice before it passed:
- Two fallen blocks stood in front of the first tread.
- The stair was 3.0 m wide. With Toaku's 0.9 m radius he had about 1.5 m to stand on, and he caught on its side.

It is now 4.2 m wide, cut 5.8 m high.

**Tests**
- `npm test`: 1,064 tests, 1,060 pass.
- The 4 failures (406, 407, 410 and 413) are the traversal survey's. It was recorded on an older island, and these
  failed before this pass.
- New: the sand before the stair's first tread is clear of rock, and 3.6 m of the stair is level from side to side
  over its whole flight (`tests/unit/world/landmarks-data.test.mjs`).

**Evidence:** `production/qa/evidence/landmarks/correction-0.36.0/` (before/after of the 7 views asked for, plus
the stair, the drawings, the crater, two riverbanks and the coast formations).

**Not done / known**
- The Quaternius MegaKit source archive is not on this machine. The banks use the rock kit already processed from it,
  and the coast formations are procedural.
- The river banks in the reach are steep rock walls. Their stone texture's tiling shows as a grid at grazing angles.
- No device was measured. No FPS is claimed.

## 2026-12-18 — STZ-1: style guide and MegaKit flora pipeline

**Done**
- The stylized look (PoC `6a7728a`, `style.js`) is applied on the 0.30.0 base and is the default (`variant: 3`). The
  pause menu's STYLE button cycles OFF / TERRAIN / +FLORA / +LIGHT for comparison.
- `tools/envassets/stylized_flora.py` builds the flora kit from the Quaternius Stylized Nature MegaKit (CC0). It keeps
  the game's kit contract (node names `name__lodN`, the `card` and `scanbark` materials), so no game code changed for
  the new trees.
  - 33 models: 29 from MegaKit, plus 2 procedural palms and 2 logs with MegaKit bark.
  - Conifer levels keep whole branch units, spread over height bands and directions. Broadleaf levels keep the outer
    clusters first. Rain-tree crowns start at 9 m or higher.
  - Fitted impostors: centred on each tree's true footprint and sized to its width per view. The far-level drift fell
    from 7.45 m (fir, 0.30.0) to about 1 m.
  - The painted bark atlas has 5 cells. Palms use the warm NormalTree bark, not the dark Pine bark, so their far
    picture is not darker than their own cards.
- The island was re-scattered with the new kit's crown colours. Leafless dead trees carry no crown colour. All climbs
  and vaults were re-surveyed: 56 climbs and 31 vaults pass for all three fighters.
- Tests: **1052 / 1052 pass**.
  - Test 940 now measures noon brightness on the painted albedo, not the tint.
  - Test 948 skips leafless trees, and its bar is 0.7 × the cards (painted bark is darker than scanned bark).
- Web build passes: `matanui-gpu.js` is 15.18 MB (17.00 MB before). Assets are 0.63 MB lighter than 0.30.0.
- Docs: `ART_DIRECTION.md`, `ASSET_REGISTRY.json`, `PERFORMANCE_BUDGET.md`, `BIOME_SPECIFICATIONS.md`,
  `WORLD_SCALE_AND_TRAVERSAL.md`, this log. The PoC's design doc and research notes were brought over from `6a7728a`.

**Fixed along the way**
- Stale part files from earlier builds were drawn into the impostors. The models stage now clears them first.
- `06_scatter` crashed on leafless trees (`crownRGB: null`). The report stage now omits the key.
- A git-ignored intermediate (`tools/matanui/out/terrain.npz`, from a later 0.32.x run) would have carried that branch's
  terrain into this one: 265 height samples, up to 1.0 m. The pipeline was re-run from `00_coast`. `height.bin`,
  `mat.bin`, `fluidh.bin` and `props.bin` are now byte-identical to 0.30.0. Only the canopy and crown-colour outputs
  differ (`island.json`, `regions.bin`, `cover.bin`, `surface.png`, `chart.webp`).

**Not done / next (STZ-2)**
- No in-game before/after captures of the new kit yet.
- Rocks are still the 0.30.0 scans.
- Ground cover is still the Poly Haven grass.
- No APK has been built from this branch yet. There is no device measurement, and no FPS claim is made.

## 2026-12-19 — LM-7: the stone Toa head and the Great Telescope in the game (0.35.0)

The owner approved both landmarks and asked for the head to sit "further back in the stones … as if it was carved
from them", for the telescope's arch to look like the sea-arch concept and more natural, and for the drawings on the
base as in the Mata Nui Online Game. Then: "integrate everything into the game". Pipeline and files:
`production/landmarks/README.md`.

**Models**
- Head: set 5 m into a fused, weathered voxel massif with ridges and ledges round the face (`head_site.py`).
- Telescope: the stack, the crater rim, the arch and the cliff are one weathered rock (`lmlib.weather`). The arch is
  thicker, with an arched underside after the owner's sea-arch concept. The base carries 40 carved pictographs in
  the MNOG base's layout (rows on every face, red studs between, frieze lines). The drawings are new, not copies.

**In the game**
- `src/js/world/landmarks.js` and `landmarksData.js` (pure, tested): one mesh per material per LOD, with distance LOD
  and hysteresis, ASTC 6x6 KTX2 maps (JPEG fallback), lit with the terrain's sky and sun, and a shadow-only copy of
  the coarse LOD.
- Ground: each landmark's drawn top is one height-grid mound (0.4 m cells). You walk where it is drawn and can jump
  off anywhere. There are no invisible barriers.
  - The rock hanging over the telescope stair would have stood in the way as an unseen wall (a height grid holds one
    surface per point). A headroom lane (`clear` in `landmarks.json`, `clearClip`) keeps the stair walkable under it.
  - Part of the same flight (0.4 m treads, 0.3 m risers) read as a 45-degree wall to the game's slope rule.
    Its ground inside the lane is a ramp (`rampWay`, a 1.6 m running mean). The global slope rules are unchanged.
  - The stair's head did not reach the arch: a trough 3–5 m deep lay between them. The telescope was re-baked with
    a rock shoulder joining them, level at −1.5 m. On the first such bake the stair cut was lost (the exact
    boolean failed on the weathered rock); the cliff is now remeshed again before its cuts. Its textures were graded as before (stone gain 0.62, arm
    ungraded). The arm's map is byte-identical to the approved bake, and the base's matches it in mean colour.
- Island (`tools/landmarks/game_place.mjs`, run on the 0.34.0 island):
  - the gorge under the head's viaduct: 341 cells, at most 15.9 m deep, starting past the river;
  - a sand landing at the telescope stair's foot: 39 cells raised, at most 2.15 m (the stair began under the sea);
  - 47 props inside the rock removed (39 head, 8 telescope);
  - fast travel: STONE TOA HEAD added, GREAT TELESCOPE moved onto its crater.
- The telescope site moved from (1026, 24) to (1012, −86), where the stack stands in the sea.

**Measured** (SwiftShader, 1280×720, `landmarkshots.cjs --budget`, the same frame with the landmarks shown and
hidden):

| | Draw calls | Triangles | Shadow triangles |
|---|---|---|---|
| Near the head (6 views) | +6 to +8 | +34k to +38k | +0 to +5.8k |
| Near the telescope (6 views) | +12 to +20 | +30k to +44k | +0 to +6.9k |

- Whole frames near the head are 579k–880k triangles and 197–243 calls; with the landmarks hidden they are
  541k–846k and 189–237. The Le-Wahi forest was already over the 300k / 200-call budget there before this work.
- The face view's shadow pass is 94.6k triangles (88.7k without the head), over the 80k budget, also mostly forest.
- Near the telescope: 236k–383k triangles, 130–193 calls.
- GPU textures: 15.5 MB (head) + 11.9 MB (telescope), ASTC.
- No device was measured. No FPS is claimed.

**Walks** (`landmarkshots.cjs --walk`, the real game stepping Toaku):
- Kini-Nui's bridge → viaduct → curved stairs → the Amaja circle: passes.
- Jumping the viaduct's parapet into the gorge: passes (lands at −20.6, fall damage as designed). He climbs out.
- Jumping off the terrace edge: passes.
- Jumping off the arch into the sea: passes.
- Swimming to the landing, up the cliff stair, over the arch into the crater: passes (no jump, no damage, about
  16 s of game time; it ends on the crater floor).

**Tests**
- `tests/unit/world/landmarks-data.test.mjs`: 9 tests, all pass.
- The full suite: 4 failures in `tests/unit/traversal/network.test.mjs` (climb and vault re-survey, survey hash, Ta-Wahi
  boulder lip). They fail the same way on 1c257d3, before any landmark work: they come from the 0.34.x rock kit
  restyle, not from this.

**Not done / known**
- The telescope arm is static: no look-through mechanic.
- The base drawings bake as dark filled shapes rather than fine scratched lines.
- The red studs do not decimate (1,326 triangles at LOD2).
- Licence: the head mesh is the owner's Tripo AI output. A free-plan output is CC BY 4.0 and needs credit.
