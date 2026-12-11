# Water, coast, waterfalls and lava (src/js/world/water.js, spray.js; generator tools/matanui/01_terrain.py, 03_export.py; gameplay readers in ground.js and src/js/traversal/*)

# Water, coast, waterfalls and lava: subsystem map

I read the code and did not edit the repository. Numbers marked **[data]** come from running the repo's own pure functions (`surveyFluid`, `buildFluidGeometry`, `seaLines`, `decodeWorld`) and numpy on the shipped `assets/world/matanui/*.bin`. The scripts are outside the repo, in `/tmp/claude-0/-home-user-Obamium-and-Maddoc/bd6aa516-b9cf-5f2e-b4f4-d0cb77bc8621/scratchpad/`: `fluidstats.mjs`, `overlap.mjs`, `near.mjs`, `fallverts.mjs`, `coast.py`, `profile.py`, `prof2.py`, `hang.py`, `inland.py`. Anything that depends on GPU time is listed under the open questions at the end.

---

## 1. Files and roles

| File | Role |
|---|---|
| `src/js/world/water.js` | Builds and runs everything here. `surveyFluid` (97-218) finds how far a fall has dropped, the distance to the bank, the boil, the falls' feet and the lava vents. `buildFluidGeometry` (232-294) builds the fresh-water and lava block meshes. `seaLines` (302-309) lays out the sea grid. The shaders are `COMMON_VERT` (311-331), `SWELL` (337-344), `SEA_VERT` (347-384), `WATER_FRAG` (387-519) and `LAVA_FRAG` (521-578). `createWater` (589-721) makes the textures, materials and meshes and runs the per-frame `update` (701-714). |
| `src/js/world/spray.js` | Mist at waterfall feet and steam at lava feet and vents: one instanced quad per kind (`createSpray` 104-151, `nearFeet` 32-40, VERT 42-72, FRAG 74-93). |
| `src/js/world/noise.js` | The 128² procedural RGBA noise (`noiseBytes` 43-50) and ripple normal map (`rippleNormalBytes` 57-66). They are the only textures water, falls, lava and spray own. |
| `src/js/world/horizon.js` | `HORIZON_GLSL`/`mnSky` (23-33): two `sampler2DArray` fetches per water fragment for the mountains' shade. `createHorizon` (63-130) builds the 513×785×2 sky texture, which is shared. |
| `src/js/world/nightGrade.js` | `gradeUniforms` and the patched tone-mapping chunk (26-60) that every water, lava and spray fragment runs. |
| `src/js/world/worldData.js` | `FLUID` = {NONE 0, WATER 1, LAVA 2, SEA 3} (10). The sea is not stored: it is wherever ground < 0. `decodeWorld` (18-45) decodes `fluid.bin` (uint8) and `fluidh.bin` (uint16 → Float32 `fluidLevel`). |
| `src/js/world/heightfield.js` | `cellTriangle` (40-43) splits each 3 m cell into two triangles whose diagonal alternates by (i+k) parity. `height` (71-77). `index` (97-101) returns the nearest sample, which gameplay uses for fluid. |
| `src/js/world/matanui.js` | Calls `createWater` at :93 (after the terrain material at :86). Hides the water group deep in caves (:185). Calls `water.update` per frame (:197). Gameplay helpers: `dryAround` (130-138), the camera floor (261-270), `fluidKind` (340), `lost` (354-360). The adaptive quality (198-205) does **not** touch water. |
| `src/js/world/terrainMaterial.js` | Wet-shore darkening `uWet` (100, 437, 678). It is driven by `CONFIG.matanui.water.shore`. |
| `src/js/world/terrainTiles.js` | The terrain the sea plane cuts. LOD split (199, config [1140, 510, 195]). Tiles wholly below `seaFloor` −9 m are skipped (249). |
| `src/js/world/ground.js` | `fluidAt` (505-515), `_excess` (518-523), `_wet` (562-565): the only gameplay reader of fluid data. |
| `src/js/traversal/probes.js`, `traverser.js`, `swimming.js`, `moves.js` | Swim, wade, dive and exit; lava sink, slow, burn and recover (see §8). |
| `src/js/world/structures.js` | `streamMaterial` (153-191): Onu-Koro's underground stream reuses `water.textures`. It is a kit material, not drawn by water.js. |
| `tools/matanui/01_terrain.py` | Generates the coast (`load_coast` 61-70), the sea floor (359-362), rivers (446-483), lakes (485-495), lava (497-566) and the final land/fluid clamps (621-623). |
| `tools/matanui/03_export.py` | Writes `fluid.bin`/`fluidh.bin` with `SPREAD = 2` (38, 157-174). |
| `src/js/config.js` | `CONFIG.matanui.water` (1164-1174), `.ground` (889), `.clip` (790), `.quality` (887), `.terrain` (835); `CONFIG.traversal.water` (1273-1274) and `.lava` (1282). |

---

## 2. How it works

### At load (`createWater`, water.js:589-686)
1. **Shared textures** (594-601): the ripple normal map (128², seed 11, `RepeatWrapping`, trilinear mips, anisotropy 1) and the noise texture (128², seed 23, same sampler).
2. **Sea depth texture** (603-608): one byte per height sample, 1025×1569 `RedFormat` (R8). Each byte is `round(-h/24·255)`, and **land (h ≥ 0) is clamped to 0**, so the quantum is 0.094 m. Filtering is `LinearFilter` for both mag and min, with **no mips** and the default `ClampToEdge`. `DataTexture` sets `unpackAlignment = 1` (three 0.170 DataTexture.js:16), so the 1025-byte rows upload correctly.
3. **Survey** (612-613): `surveyFluid` runs once per kind. The fall threshold is `steep = tan(acos(1-0.08)) = 0.426` rise/run (23°); a surface is all fall from 0.75 (37°).
   - **[data]** Water: 18,291 samples, 10 feet (6 at Naho Falls, drop 21.7 m; 4 near Kini-Nui, about 11 m).
   - **[data]** Lava: 10,524 samples, 180 landings merged to 102 feet (max drop 222.9 m down the Mangai), 33 vents (17 of them on the Lake of Fire at y = 5).
4. **Materials** (614-629): `waterMaterial(look, sea)` is a `ShaderMaterial` with `transparent: true` and `depthWrite: false`, sharing the uniform objects in `shared`.
5. **Sea mesh** (631-645): a grid from `seaLines(4, 80, 15000, 1.6)`.
   - **[data]** 65 lines per axis: 41 fine lines every 4 m over ±80 m, then 12 per side at 128, 205, 328, 524, 839, 1342, 2147, 3436, 5498, 8796, 14074 and 15000 m.
   - 4,225 vertices and 8,192 triangles, Uint16 index, position only. `renderOrder -20`, `frustumCulled = false`.
6. **Fresh water and lava blocks** (647-676): the grid is walked in blocks of `cfg.block` = 64 samples (192 m). Each block is extended by one sample on every side (`i0-1 … i0+B+1`, line 658), so **neighbouring blocks overlap by 2 cells**.
   - `buildFluidGeometry` emits a cell when all four corners have a surface and at least one corner is wet (286-287). It splits the cell along the diagonal whose corners are closer in height (289-290).
   - A non-fluid sample next to fluid becomes a "ring" vertex at the mean of its wet neighbours, clamped to ground − 0.05 (249-262).
   - Each vertex gets `aDepth` (y − ground), `aFlow` (central-difference downhill vector times `min(2, g·12)`), and `aFall` (steepness `1-1/√(1+g²)`, drop, boil, bank) (268-283).
   - Water meshes get `renderOrder -19`. Lava meshes are opaque with renderOrder 0.
   - **[data]** Water: 34 meshes, 24,510 vertices, 43,224 triangles. Lava: 15 meshes, 13,377 vertices, 24,198 triangles; 3,782 of them have fall > 0 and 2,203 are all fall. **2,078 water and 1,444 lava triangles are emitted twice** because of the block overlap.
7. **Spray** (679-685): mist on the 10 water feet; steam on 102 lava feet plus 33 vents.

### Per frame (`water.update`, water.js:701-714, called from matanui.js:197)
1. `uTime += dt`.
2. Four sky and sun colours are set via `setRGB(…, SRGBColorSpace)`, plus the sun direction, `uSunScale`, `uWaterK` and `uViewer`.
3. The sea is snapped to whole 4 m cells under the viewer (`position.set` and `updateMatrix`).
4. `mist.update` and `steam.update` return immediately unless the viewer has moved 20 m (spray.js:133). When they run, they re-pick the nearest feet and re-upload two small instance buffers of ≤64×4 and ≤48×4 floats.
5. Everything else moves on the GPU from `uTime` alone; no mesh is touched after it is built.

---

## 3. Per-frame CPU work

- **`water.update`** is O(1): a few uniforms and one `updateMatrix`. On a refresh, which happens every 20 m of movement, the spray runs `nearFeet` (spray.js:32-40), a loop over 10 or 135 feet plus a sort, and writes at most 64 instances. This is negligible; it can be confirmed with a CPU profile in Chrome DevTools remote debugging.
- **three.js overhead**, about 50 objects:
  - frustum tests on up to 49 block bounding spheres;
  - `matrixWorld` multiplies for every block, because `matrixAutoUpdate = false` stops only the local recompute (water.js:670);
  - render-list sort: transparent blocks back-to-front, opaque blocks by `material.id`;
  - up to 52 draw submissions with per-object matrix uploads;
  - three program switches (sea, fresh water and lava share programs pairwise; spray adds 1–2). The sea and fresh materials share the same uniform objects (`...shared`, 625).
- **Gameplay**: one `ground.fluidAt` per body per step through `traverser.sense` (traverser.js:176-180), plus probes (probes.js:215-312) and `dryAround`, which makes 8 `fluidAt` calls every 0.4 s (matanui.js:130-138, 210-214). Each call is one nearest-sample lookup plus one triangle height.

---

## 4. Per-frame GPU work

Water, lava and spray draw only in the main colour pass. There is no reflection, refraction or depth pre-pass, and none of these meshes casts shadows (`castShadow` is never set, so it defaults to false). The renderer uses `antialias: true` (MSAA) with pixel ratio ≤ 1.5 (main.js:91-92), ACES tone mapping (main.js:95), and linear fog (atmosphere.js:174).

### Draw list (per frame, while `water.group` is visible)

| Object | Draws | Geometry | Material and state |
|---|---|---|---|
| Sea | 1, always (`frustumCulled=false`) | 4,225 vertices / 8,192 triangles | SEA_VERT + WATER_FRAG (`uSea=1`); blended (SRC_ALPHA, 1−SRC_ALPHA); depthWrite off; renderOrder −20; contains `discard` |
| Fresh water blocks | ≤34, frustum-culled per block | 24,510 vertices / 43,224 triangles | COMMON_VERT + WATER_FRAG (`uSea=0`); blended; depthWrite off; renderOrder −19; `discard` |
| Lava blocks | ≤15, frustum-culled | 13,377 vertices / 24,198 triangles | COMMON_VERT + LAVA_FRAG; **opaque, depthWrite on, with `discard`** (water.js:535) |
| Mist | 0–1 | 1 quad × ≤64 instances (in practice ≤32: 6×4 at Naho + 4×2 at Kini-Nui) | spray VERT/FRAG; blended; depthWrite off; renderOrder 1; `discard` when a < 0.003 |
| Steam | 0–1 | 1 quad × ≤48 instances | same, with lava glow underneath |

- **Worst case**: 52 draws and about 75.6k triangles from this subsystem. The far plane is 9,500 m (config.js:790) and the island is about 3 × 4.7 km, so every block in the frustum is drawn at full 3 m resolution.
- **[data]** Blocks within 1 km of each measured spot:
  - Lake of Fire: 6 water / 7,964 triangles and 15 lava / 24,198 triangles.
  - Ta-Wahi Beach: 7 water / 8,586 and 13 lava / 23,656.
  - Ga-Wahi Beach: 8 water / 7,988 and 11 lava / 22,566.
  - Naho Falls: 8 water / 7,988 and 13 lava / 23,108.

### Sort order (important for overdraw)
three.js sorts opaque objects by groupOrder → renderOrder → **material.id** → z (node_modules/three/src/renderers/webgl/WebGLRenderLists.js:1-23).
- The terrain material is created at matanui.js:86, before the lava material (water.js:649, reached from matanui.js:93), and both have renderOrder 0. So **every terrain tile is drawn before any lava**.
- The bed of the Lake of Fire is carved 2.5 m below the lava (01_terrain.py:550), and its tiles are built (only tiles wholly below −9 m are skipped, terrainTiles.js:249). Every lava pixel is therefore first fully shaded as terrain and then overwritten.

### Sea vertex shader (water.js:347-384)
- Every vertex computes a fade.
- Vertices within `uSwell.w` = 76 m of the viewer (about 1,100 of the 4 m-grid vertices) run `swell()` three times (for height and slope). That is 3 vertex texture fetches of `tDepth` and about 9 `sin`.

### WATER_FRAG cost per fragment (water.js:387-519)

| Path | Texture reads | Heavy math (beyond ~15 smoothsteps, 2 normalizes, 2 reflects) |
|---|---|---|
| Sea | `tDepth` 1 (412), `tSurface` 1 (417), `tSky` 2 (array, via `mnSky`), `tRipple` 2 (429-430), `tNoise` 1 (431), glint `tRipple` 1 (458) = **8** | `pow(·,5)`, `pow(·,180)`, `pow(·,1200)` (450, 460); `exp` (452); 2 `sin` (462, 470) |
| Fresh water | flow-map pairs (437-439): `tRipple` 4, `tNoise` 2; plus `tSurface` 1, `tSky` 2, glint 1 = **10** | same |
| Fall foot (`boil > 0.004`) | +2 `tNoise` (475-476) | + `sin` |
| Waterfall (`fall > 0`) | +4 `tNoise` (489-490; the x- and z-based lookups are both fetched) = up to **16** | + `pow(·,5)`, `pow(·,90)`, `fwidth` (503) |

Every path then runs linear fog, the night grade (`mnGradeIn`), ACES tone mapping and the sRGB encode.

### LAVA_FRAG (521-578)
- 5 `tNoise` reads (546-548), plus 4 more on falls (564-565).
- `fwidth` (552), `sin` (555), tone mapping and grade.
- Opaque, with `discard` at 535.

### Spray FRAG (spray.js:74-93)
- 1 `tNoise` read, `discard` when a < 0.003 (87), fog and tone mapping.
- Quads grow up to about 2.4–2.6 m × 1.5 × 1.2 × 2.2 ≈ 9.5 m (spray.js:56-62) and are blended.
- A puff's alpha is computed per vertex (`vAlpha`, 70), but a quad whose alpha is 0 is still rasterized and shaded everywhere it covers.

### Blending, discard and overdraw
- **Sea**: blended over terrain that was already shaded, from the waterline out to where tiles stop (−9 m). The sea's `discard` (416) never fires, because its depth comes from the texture and is never below 0, and the lift term is at most 0.14 × smoothstep(1, 4, depth).
- **Fresh water**: blended over its shaded bed. The 2-cell block overlaps are **blended twice**.
- **Lava**: opaque over the fully shaded terrain (see the sort order above). The `discard` with depth write blocks early depth update (Adreno LRZ write; Mali early-ZS update).
- **Spray**: stacked blended quads near falls and the Lake of Fire's vents.

---

## 5. Memory

| Item | Size and format | Filter, wrap, mips |
|---|---|---|
| `ripple` (water.js:601) | 128×128 RGBA8, about 87 KB with mips | Linear / LinearMipmapLinear, Repeat, anisotropy 1 |
| `noise` (601) | 128×128 RGBA8, about 87 KB (shared by water, lava and spray; R/G fBm base 4, B fBm base 16, A billowy) | same |
| `depthTex` (604-608) | 1025×1569 R8 = 1.61 MB, 0–24 m in 0.094 m steps, land = 0 | Linear/Linear, **no mips**, ClampToEdge (DataTexture default) |
| `tSurface` (shared; loader.js:117-126) | 1025×1569 RGBA8 + mips ≈ 8.6 MB; water reads `.a` only | trilinear, Clamp |
| `tSky` (shared; horizon.js:65-74) | 513×785×2 RGBA8 array + mips ≈ 4.3 MB | trilinear, Clamp |
| Sea geometry | 4,225 × 12 B + 8,192 × 6 B ≈ 100 KB | – |
| Fresh-water geometry | 40 B per vertex (pos 12, aDepth 4, aFlow 8, aFall 16) → 0.98 MB + index 0.26 MB | – |
| Lava geometry | 0.54 MB + index 0.15 MB | – |
| Spray | 2 × (4 vertices + 64 or 48 × 32 B instance) ≈ 4 KB | – |

The CPU keeps copies after upload: `depthBytes` (1.6 MB) through `DataTexture.image.data`, and all `BufferAttribute` arrays, so the JS heap holds about 1.9 MB of geometry plus 1.8 MB of texture bytes. No texture is compressed.

---

## 6. Existing optimizations and knobs

**Optimizations**
- The sea grid is fine only within ±80 m and grows ×1.6 beyond (`seaLines`). It follows the viewer in whole cells, so the swell does not swim (711).
- The swell runs only within 76 m (`if (fade > 0.0)`, 368) and dies below 1 m of depth (343).
- Ripple strength (`calm`, 442) and glint (459) fade with distance. Cracks and threads are anti-aliased with `fwidth` (503, 552).
- Time offsets use `fract`.
- Fluid meshes are split into 64-sample blocks with frustum culling; `matrixAutoUpdate` is off; indices are Uint16.
- Spray is one instanced draw per kind, refreshed only every 20 m, with reach and count caps, and hidden when empty.
- The whole water group is hidden deep in caves (matanui.js:185).
- `renderer.compile(scene, camera)` runs before entering the world (main.js:1678) and traverses all materials, including the hidden spray.

**Knobs**: `CONFIG.matanui.water`, config.js:1164-1174, current values.

| Knob | Value | Effect |
|---|---|---|
| `seaSize` | 30000 | sea extent |
| `block` | 64 | samples per fluid block |
| `sea` | shallow 0x3cbfb6, deep 0x0b3a6a, foam 0xf4fbff, `clarity` 0.24, `ripple` [1, 14, 4.5] | sea look |
| `fresh` | `clarity` 0.5, `ripple` [0.5, 7, 2.6] | fresh-water look |
| `anim.wind` | [0.55, 0.22, −0.3, 0.62] | ripple drift |
| `anim.flow` | [1.4, 3] | river flow speed and cycle |
| `anim.fall` | [0.08, 0.2, 7.5, 0.9] | fall-start and all-fall steepness, thread speed m/s, thread width m |
| `anim.glint` | [1, 2.2] | glint strength and scale |
| `anim.swell` | [0.14 m, 1.4 m of depth per crest, 0.1 /s, 76 m] | swell |
| `anim.grid` | [4, 80] | sea cell size and fine radius |
| `falls` | keep 0.6, minDrop 3, settle 3, flat 0.12, spacing 4.5, boil [8, 0.4, 3, 8], boilRise 1.5, bankCap 40, look [4, 14, 0.55, 0.85] | fall survey and look |
| `lava` | crust 0x1a0f0c, glow 0xff5a12 × 2.2, core 0xffd45a × 3.0, open [4, 30], fall [5 m/s, 0.9 m], boil 0.45, creepOpen 0.5 | lava look |
| `mist` | max 64, reach 240, refresh 20, size 2.4, grow 2.2, perFoot [5, 4], fade [1.4, 4, 12], opacity 0.27 | mist |
| `steam` | max 48, reach 320, size 2.6, grow 2.0, vent [18, 45, 8], glow 0.12, opacity 0.3 | steam |
| `shore` | [0.9, 0.04, 0.42] | terrain wet band |

**Gameplay knobs**
- `CONFIG.matanui.ground`: wade 1.0, lavaDepth 0.05 (config.js:889).
- `CONFIG.traversal.water`: swim 0.55 H, stand 0.42 H, wade 0.6, dive {…} (1273-1274).
- `CONFIG.traversal.lava`: dps 0.05, sink 0.16 H, sinkMax 0.5, slow 0.55, deep 0.55 H, deepGrace 0.9, … (1282).

**Missing knob**: the adaptive quality (`CONFIG.matanui.quality`, config.js:887; matanui.js:198-205) scales only ground cover reach and terrain detail. **No water or lava cost drops when Q falls to 55%.**

---

## 7. Topic answers

### 7a. How the sea and shore are made, and the exact cause of the staircase coastline

**Root cause: the generator pins y = 0 to a binary 3 m land mask.**
- `load_coast` blurs the reference mask, then **thresholds it at 0.5 onto the 3 m world grid** and opens it morphologically, giving a boolean `land` (01_terrain.py:64-68).
- The shore distances `d` and `off` are Euclidean distance transforms of that boolean mask (299-300, fields.py:120-124).
- The final clamp is `h = np.where(land, np.maximum(h, 0.2), np.minimum(h, sea))` (01_terrain.py:621). It forces every land sample to ≥ +0.20 m and every sea sample to ≤ `sea(off)`. With off ≥ 3 m for the first sea sample (359-361), `sea` is −0.176 m on a beach (G = 1) and −0.74 m under a bluff (G = 0).

**[data] On the shipped `height.bin`:**
- Of 10,042 land→sea 4-neighbour edges, the land side is exactly 0.20 m from the 5th to the 75th percentile.
- The sea side is −0.18 m (median −0.24, and −0.18 for the 75th–95th percentiles) or −0.74 m.
- The zero crossing therefore sits at a **constant 52.6% (beaches) or 21% (bluffs) of every boundary cell**.
- 14,144 of the 20,188 land samples within 3 cells of the sea lie at 0.20–0.21 m, a flat terrace.

The y = 0 contour is therefore the marching-squares outline of a binary raster: straight runs along x or z and 45° chamfers, 3 m (or 4.24 m) per segment.

**How the drawn waterline follows it.**
- The terrain draws exactly these samples as two triangles per cell with alternating diagonals (heightfield.js:40-43; terrainTiles.js:153).
- The sea is a flat plane at y = 0 at the shore, because the swell × smoothstep(1, 4, depth) is 0 below 1 m (water.js:343). Its depth-test intersection with the terrain is that polyline, zig-zagging where the diagonal parity alternates.
- The evidence image `production/qa/evidence/env-overhaul/water/ga-beach-shoreline-after.jpg` shows a straight waterline with a one-cell jog.

**The sea shader's own edge repeats the same lattice.**
- The alpha fade `smoothstep(0, 0.11, wet)` (512) and the foam line `smoothstep(0.09 + 0.09·lap, 0, wet)` (462-463) are both driven by the R8 depth texture. That texture is 0 on land and 0.188 m (byte 2) in 3,340 of the 6,974 first-ring sea samples **[data]**.
- Bilinear filtering of that clamped field gives alpha 0.5 about 29% into the boundary cell. The foam covers about 0–48…96% of it.
- So the alpha and the foam are bilinear patches on the same 3 m lattice, and **the white foam line traces the staircase and makes it legible**.

**Ruled out**
- Not NEAREST sampling: the texture is `LinearFilter`.
- Not the sea mesh resolution: the edge is per-pixel and the plane is flat there.
- Not per-cell fluid triangles: the sea has none.

**Far coast**
- Terrain LOD cells of 6, 12 and 24 m beyond 195, 510 and 1140 m (config.js:835) subsample the step into coarser stairs and can pop at LOD changes.
- With near 0.4 m and far 9,500 m, a 24-bit depth buffer resolves about 0.15 m at 1 km and about 0.6 m at 2 km, against a 0.2 m terrace (computed, not measured on device). The plane versus terrace intersection can crawl far away; alpha 0 on land texels partly masks this.
- `tDepth` has no mips, so the distant foam line aliases.

### 7b. Waves: how they move, and whether the edge moves
- **Swell**: a vertex lift of 0.14 m with a 10 s period (`uSwell.z` 0.1). Near shore the crests follow depth contours 1.4 m of depth apart; further out it is a two-wave cross sea. Its slope feeds the normal (`vTilt`). It exists only within 76 m and where depth > 1 m (SWELL 337-344; SEA_VERT 367-376).
- **Ripples**: two world-space normal-map layers scrolled by wind (424-431). Rivers use a two-phase flow map (433-439).
- **Surf**: foam stripes whose phase runs along the bilinear depth contours (470).
- **Lap**: the inner threshold of the foam band breathes with a period of 1/0.143 ≈ 7 s (462).
- **The visible water edge does not move.** The geometry is fixed at y = 0 at the shore, the alpha edge comes from a static texture, and only the foam band's width changes. The comment at 333-336 says this was deliberate: lifting the sea near the edge would make it follow the 4 m sea cells.
- **Gameplay sea level** is a constant 0 (ground.js:512).

### 7c. Waterfalls and lavafalls: meshing, UVs, and why they look stretched
- **No dedicated meshes.** A fall is the fresh-water or lava heightfield block mesh wherever the per-vertex steepness exceeds 0.08, and it is all fall at 0.2 (464, 536).
  - Steepness comes from central differences of neighbouring surface heights (275-280).
  - The face therefore spans whatever horizontal 3 m cells the drop occupies.
- **Naho Falls** (data profile, x = 297) is a ramp, not a free fall. The water is ground + 0.8 m, rising about 1.7–2.5 m per 3 m sample (31–40°) from y ≈ 1 at z = −591 to about 25 m at z = −549. The drop is 21.7 m; flow is uniformly (0, −1).
- **Ta-Koro lava fall** **[data]**:
  - It is a 44.4 m step inside **one 3 m cell** (x 738→741, z 207). The lip is at 48–49 m and the lake at 5 m.
  - The face is one row of triangles 3 m wide by 44 m tall, following a diagonal staircase across the grid (z 180–207).
- **UVs are world-space**: across is world x or z, blended by `wz = smoothstep(0.3, 0.7, fdir.y²)`; down is world y.

  | Layer | Across | Down | Aspect |
  |---|---|---|---|
  | Water `th` (486-490) | 2.25 m | 27 m | 12:1 |
  | Water `sh` | 1.61 m | 7.2 m | 4.5:1 |
  | Lava `s1` (561-565) | 2.7 m | 23.4 m | 8.7:1 |
  | Lava `s2` | 1.35 m | 8.1 m | 6:1 |

  On Naho's ~35° face the along-face distance is about 1.7× the height, so the on-surface aspect is about 20:1 for `th`.
- **Why it reads as a stretched, streaked sheet:**
  1. The anisotropic UVs above are intentional (comment at 485).
  2. The 128² noise **tiles every 2.25 m (water) or 2.7 m (lava) across the face**, so identical streak columns stand side by side (see `lava-falls-foot-after.jpg` and `naho-falls-close-after.jpg`).
  3. The scroll is a constant 7.5 m/s (×1.4) for water and 5 m/s (×1.3) for lava in world y, with no acceleration with drop.
  4. The geometry is a planar heightfield sheet with no lip curvature and no thickness. A 44 m face is one triangle row with linearly interpolated attributes.
  5. **[data]** On the Ta-Koro face the per-vertex flow direction flips between (1, 0), (0.71, −0.71) and (0, −1) from vertex to vertex along the staircase lip (wz = 0, 0.5, 1). The across coordinate is interpolated between x-based and z-based lookups inside each triangle, which produces the chevrons and diagonal smears seen in the evidence.
  6. The steepness flag is per vertex from central differences. So flat lip and pool vertices next to a step are also fall = 1; for example the lake vertex at (729, 180), y = 5. On those strips world y is constant, so the noise is sampled along a line and smears horizontally.
  7. The noise sampler is isotropic (anisotropy 1). With stretched UVs the mip is chosen by the fast axis, which blurs the long axis.
  8. **Spread over cliffs.** `03_export.py:157-174` carries a level two samples past its mask. At the Ta-Koro fall the stream's 48.2 m level lies over falling cliff ground: vertices (723, 180) and (726, 180) have depth 34.6 and 40.1 m. The lava stands as a **6 m shelf in mid-air**, and its fall face is the Voronoi line between the two carried levels, not the rock lip. **[data]** 276 lava samples sit more than 10 m above their ground (7 clusters, max 42.9 m) and 823 more than 3 m. No water sample exceeds 3 m.
- **Transparency and depth**: water falls inherit fresh-water blending (alpha pushed to ≥ 0.9 on falls, 512) with no depth write. Lava falls are opaque with depth write. There is no transparency sorting within a mesh.

### 7d. Lava animation
- It is not a single scrolling texture. One 128² noise texture is sampled 5 times:
  - `plates` (R) and `fine` (B) in two flow-map copies half a cycle apart, cross-faded over a 20 s cycle (`fract(t·0.05)`) (543-547);
  - `slow` (A) drifting (548).
- Plates repeat every 22.2 m (uv = xz·0.045), fine detail every 6 m, and `slow` every 96.6 m.
- The creep is about 3 m/s at flow 1 (offset `f·ph·3` in uv over 20 s), plus a small constant drift on lakes.
- Crack width comes from the distance to the bank (`vFall.w`) and from flow (540-541, 552-554). Heat pulses with `sin(fract(t·0.2069))` (555). Fall feet are boosted (569). The rim is cooled using `vDepth` (573).
- Colours are crust, glow × 2.2 and core × 3.0 in HDR into ACES. It is unlit (no `mnSky`).
- Falls switch to the stretched two-layer scroll described in 7c.

---

## 8. Gameplay reads, kept apart from visuals

**Single source**: `ground.fluidAt(x, z, y)` (ground.js:505-515).
- Kind comes from `world.fluid` (Uint8, the **nearest** 3 m sample via `Heightfield.index`) and the level from `world.fluidLevel` (Float32, nearest sample).
- Depth is level − the triangle ground height.
- Off the grid, or with no flag and ground < 0, the result is `SEA` with level 0. Depth ≤ 0 becomes NONE. Caves are dry.

**No gameplay code reads** `depthTex`, the swell, the meshes or the survey.

**Readers**
- `probes.fluidHere` and `isWater` (probes.js:33-40).
- `traverser.sense` (176-180), `groundMul` for wading and lava slow (285-291), `holdUp` for the lava floor (493-503), `lavaStep` for burn, deep grace, trapped and recover (510-555).
- `swimming.js`: stepSwim 55-80, splash 44-52, exit 132, dive 181/211/267.
- Dive and exit probes (probes.js:215, 246-279, 312). Vault ban (moves.js:222).
- Ground bars `_excess` and `_wet` (ground.js:518-565).
- The camera floor over water (matanui.js:261-270). Safe spots in `dryAround` (130-138). `lost` and `fluidKind` (340-360), which feed the journey recovery (main.js:1772).
- Grass exclusion (groundCover.js:249). The collision audit and view (collisionAudit.js:254-256; collisionView.js:172-174).

**Consequences for any fix**
- A shader, texture or mesh change to the sea, falls or lava does not change gameplay.
- Changing `height.bin` near the coast moves the gameplay coast too, consistently, since both read `ground < 0`.
- Changing `fluid.bin`/`fluidh.bin` (for example `SPREAD`) changes lava and water visuals **and** gameplay.

---

## 9. Suspected bottlenecks and defects

Ranked by likely impact on a mobile tile-based GPU and on heat.

1. **The terrain is shaded under every lava pixel (Lake of Fire, Ta-Wahi).**
   - Evidence: the opaque sort by `material.id` (WebGLRenderLists.js:11-13); terrain material id < lava material id (matanui.js:86 vs 93); renderOrder 0 for both; the bed 2.5 m below the lava (01_terrain.py:550); tiles built (terrainTiles.js:249). The lava `discard` (water.js:535) also defers depth update.
   - Fix: set lava blocks to `renderOrder = -1` (or a lower groupOrder) so they draw first and early-Z or LRZ rejects the bed. Remove the `discard`: lava under the bank is occluded by the terrain drawn afterwards.
   - Expected: roughly halves the fragment work on lava pixels. Measure with an A/B at the Lake of Fire.
2. **The sea is a large blended pass at the full shader cost.**
   - About 8 fetches (two of them array-texture fetches), `pow(…,1200)`, `pow(…,180)`, Schlick, `exp`, fog, grade and ACES, under MSAA. It is always submitted (water.js:644), not scaled by Q (matanui.js:198-205), and drawn over terrain that was already shaded.
   - Fixes:
     - add a distance LOD inside WATER_FRAG: beyond about 100–150 m use one ripple layer, no glint, surf or foam, and evaluate `mnSky` per vertex or not at all;
     - drop or approximate `pow(·,1200)` on mobile;
     - draw deep water (alpha ≈ 1 beyond about 9 m with clarity 0.24) opaque before the terrain so early-Z culls the sea floor;
     - bind sea detail to `cfg.quality`.
3. **Fluid meshes are 3 m everywhere: up to 49 draws and 67,422 triangles.** Pending task #160 also covers this.
   - Fixes:
     - far LOD or coarse blocks;
     - the flat Lake of Fire (level 5.0) as a few quads with a bank-distance texture instead of per-vertex `vFall.w`;
     - remove the block overlap (water.js:658): 3,522 duplicate triangles.
4. **Coastline staircase (visual).**
   - **Generator fix**, consistent with gameplay: build the shore from a smooth, sub-sample signed distance, for example the continuous blurred mask value or an EDT of an upsampled mask. Give heights a continuous slope through 0 instead of `max(h, 0.2)` / `sea(off)` near the coast (01_terrain.py:621).
   - **Visual-only fix**: export a signed shore-distance field instead of the clamped depth, for example R8 ±16 m or R16F, with mips. Fade alpha and foam out about 1.5 m seaward of the stair contour, so the terrain's wet band hides the stair under a smooth water edge.
5. **Static edge, no run-up.** Draw a time-driven swash (wet film plus a moving foam line along the signed distance) in the terrain material's shore band (terrainMaterial.js:437 region). That adds no extra draw or blending and stays visual-only.
6. **Falls look like stretched sheets.** Two routes:
   - **Dedicated fall ribbons**: a curved lip, a ballistic arc, UV u = arc length along the lip, v = distance along the fall, with a uniform texel density.
   - **Within the current mesh**: bake a per-vertex across coordinate and along-face distance in `buildFluidGeometry`; scroll at a speed proportional to √(2g·drop); use an across period of at least 8 m with decorrelated layers; smooth or derive `fdir` from the survey's `from[]` to stop the wz flips; flag fall by face, not by vertex. Also set anisotropy on `noise`.
   - In both cases fix `SPREAD` over falling ground (03_export.py:161-164) or treat deep spread samples as ring vertices.
7. **Block-overlap seams.** The 2-cell overlap is blended twice for water (a darker or whiter 6 m strip every 192 m). For lava the two copies z-fight with different attributes, because flow uses one-sided differences at the block array edge (water.js:275-276). The fix is the same as 3. The seam's visibility should be confirmed in a capture.
8. **Hanging lava affects gameplay (plausible).** At carried samples, `holdUp` (traverser.js:493-503) could lift a body from about 8 m to about 47.7 m at the foot of the Ta-Koro fall, around (726, 180). `deepGrace` then recovers it. Verify by teleporting there. The fix is the same as the spread fix in 6.
9. **Spray overdraw.** Quads with `vAlpha` = 0 (beyond reach, too near the camera, or at the ends of their life) still fill. Collapse them in VERT by writing `gl_Position` outside the clip volume. Up to 48 steam quads of about 4–9.5 m at the Lake of Fire and Ta-Koro.
10. **Minor**:
    - R8 depth quantum of 0.094 m and C0 bilinear creases kink the surf lines.
    - `tDepth` has no mips.
    - `uTime` grows without bound: a precision loss only after many hours (could wrap on the CPU).
    - The sea `discard` is dead code.
    - A 62-sample dry depression below 0 at (−706, −1037) renders, and plays, as sea **[data]**.
    - The Naho foot boil is per vertex (3 m), so it shows as a band (env-overhaul CHECKPOINT.md:30 lists it as known).

---

## 10. Open questions that need a device measurement

1. **What do the sea, lava and fresh water each cost on the S24?** Measure at the Ta-Wahi Beach, Ga-Wahi Beach, Lake of Fire and Naho camera positions:
   - A/B with `map.water.sea.visible`, the lava block meshes, and `map.water.group.visible` in the PERF overlay (ms and Q);
   - per-draw GPU time with Snapdragon Profiler or Android GPU Inspector;
   - `tools/matanui/budget.cjs` `--kinds=water` for triangles, calls and relative ms (SwiftShader only).
2. **Lava-before-terrain**: how much does drawing the lava first (renderOrder −1, no `discard`) cut GPU ms and power at the Lake of Fire?
3. **Shader cycles**: what do WATER_FRAG (sea, fresh and fall paths) and LAVA_FRAG cost in ALU, texture and varying cycles? Dump the shaders with `WEBGL_debug_shaders` and run them through the Adreno or Mali offline compiler.
4. **Which GPU is in this S24?** Adreno 750 (Snapdragon) or Xclipse 940 (Exynos). This decides how `discard` and blending interact with LRZ, early-ZS or HSR.
5. **Depth buffer**: what is the depth-buffer precision in Android WebView (24-bit?), and does the far coastline crawl at 1–2 km?
6. **Screen coverage**: what fraction of the screen is sea, or lava, at each camera? This sets the fill-rate share.
7. **Spray overdraw**: what does it cost when the camera is near the Naho foot or the Ta-Koro fall? Toggle `mist.mesh` and `steam.mesh`.
8. **The 33 ms worst frame at the Naho viewpoint**: is anything in this subsystem involved? The spray refresh runs every 20 m. A Chrome trace of that frame would tell.
9. **Seams**: are the block-overlap seams visible on device? Capture a river crossing a 192 m block line, at x = −1536 + 192n or z = −2352 + 192n.
10. **Hanging lava**: does `holdUp` lift a body at (726, 180)? A teleport test would confirm or refute it.