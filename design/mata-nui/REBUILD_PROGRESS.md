# Mata Nui semi-stylized overhaul — progress log

Plan: `MATA_NUI_REBUILD_PLAN.md`. Newest first.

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
