# Terrain rendering and ground textures (Mata Nui): terrainMaterial.js, terrainTiles.js, ground.js, horizon.js, heightfield.js, noise.js, CONFIG.matanui.terrain, ground.webp pipeline

# Terrain rendering and ground textures: subsystem map

Everything below comes from reading the code and running offline scripts on the repository data (in the scratchpad only; nothing in the repo was changed). Figures marked **(derived)** were computed from repo data on this machine. They are not device measurements.

---

## 1. Files and roles

| File | Role |
|---|---|
| `src/js/world/terrainMaterial.js` | The terrain shader. It patches a `MeshLambertMaterial` through `onBeforeCompile` (706-717): vertex chunks (65-78), fragment pars (79-299), colour stage (300-440), bump (441-446) and light (447-454). It also builds the array texture (`layerTexture` 727-739) and the per-material colour means (`layerMeans` 747-761). Pure helpers mirror the shader (`groundBend` 510, `materialKeys` 539, `antiTileMode` 554, `materialLattice` 568, `latticeBlend` 590, `latticeAt` 611). |
| `src/js/world/terrainTiles.js` | Quadtree LOD tiles (`tileLayout` 25, `selectTiles` 75, `buildTile` 115-176, `TerrainTiles` 183-336). Tiles are non-indexed, with skirts and per-triangle corner material ids. |
| `src/js/world/heightfield.js` | Height grid decode (`decodeHeights` 14) and the two-triangles-per-cell rule shared with the mesh (`cellTriangle` 40, `Heightfield.height` 71, `at` 62). |
| `src/js/world/horizon.js` | `HORIZON_GLSL` `mnSky()`: 2 fetches of a 2-layer horizon array texture (23-33), built in `createHorizon` 63-81. |
| `src/js/world/ground.js` | Not rendering. It holds the CPU collision and ground rules (height, slope, decks, mounds, fluids) and shares `Heightfield` with the mesh. |
| `src/js/world/noise.js` | **Not used by the terrain.** Only `atmosphere.js:22` and `water.js:39` import it. The terrain shader has its own GLSL hash and value noise (`terrainMaterial.js:121-144`). |
| `src/js/world/matanui.js` | Assembly: array texture (54-57), material (86), tiles (89), per-frame update (165-205), adaptive quality hook (200-205, 241). |
| `src/js/world/loader.js` | `groundLayers` (122-146) cuts `ground.webp` into layers. `surfaceTexture` (101-109) loads the macro map. |
| `src/js/world/data/matanuiData.js` | Imports `ground.webp`, `surface.png`, `mat.bin`, `height.bin` and `sky.bin` into the world data script (15-25). |
| `tools/build-web.mjs` | esbuild bundles `dist/world/matanui.js`. `.webp` and `.png` use the `binary` loader (46), which embeds them as base64 in the JS. `.bin` files are deflated at level 9 (38) and inflated at run time by fflate (`matanuiData.js:73`). |
| `tools/matanui/05_textures.py` | Bakes the ground sheet: `PHOTO` table of Poly Haven/ambientCG scans with true sizes (1475-1534), `lay_periodic` (1674), `finish` evening (1800-1811), sheet layout (55-87), wrap gutter (1899-1901). |
| `tools/matanui/02_surface.py` | One material per 3 m sample (`mat.bin`). Ta-Wahi rules are at 231-244 and shores at 304-322. |
| `tools/matanui/03_export.py` | `surface.png`: RGB is the far-view macro colour, A is canopy light transmission (19, 199-214). |
| `src/js/config.js:835-848` | `CONFIG.matanui.terrain`. Also `quality` (887) and `atmosphere.shadow` (921). |

---

## 2. How it works

### 2.1 At load
1. **Bundle unpack.** The world data script decodes the base64 `ground.webp` (5,512,404 B) and `surface.png` (1,348,492 B), then inflates the `.bin` files (`matanuiData.js:70-75`).
2. **Decode** (`main.js:1592-1596`):
   - `groundLayers` decodes the whole 5280x4752 WebP with `createImageBitmap` (`loader.js:123`). That is about 95.7 MiB of transient RGBA.
   - For each of the 43 layers it draws two 512x512 slots into a canvas and reads them back with `getImageData`: the colour slot k and the height slot 42+k (`loader.js:130-141`). Grey goes into alpha.
   - The medium detail is one extra layer: slot 84 RGB plus slot 85 grey as alpha (138).
   - Result: a `Uint8Array` of 512*512*4*43 = 45,088,768 B.
3. **Array texture** (`matanui.js:56` calls `terrainMaterial.js:727-739`):
   - `DataArrayTexture` 512x512x**43** (42 materials + 1 medium), `RGBAFormat`, `UnsignedByteType`, `SRGBColorSpace` (internal format SRGB8_ALPHA8).
   - `generateMipmaps` true (10 levels), `LinearMipmapLinearFilter` min, `LinearFilter` mag.
   - **`RepeatWrapping` on S and T. There is no MirroredRepeat anywhere** in `src/js`. The bake gutter is `np.pad(mode='wrap')` (`05_textures.py:1901`) and the scans are laid with `grid-wrap` (1646, 1681). No anti-tiling mode flips the image.
   - `anisotropy = min(CONFIG 8, renderer max)` (`matanui.js:56`, `main.js:441`).
4. **Material means.** `layerMeans` samples every 4th texel and runs three times: `matanui.js:57`, `99` and `106`.
5. **Material and tiles.** `createTerrainMaterial` (`matanui.js:86`) builds the uniforms (662-705). Defines: `MN_LAYERS` 42, `MN_MED` 42, `MN_HOLES` 1, `MN_ANTI` 1. There is one program; its cache key is at 718. `TerrainTiles` builds the 28 root tiles at once (`terrainTiles.js:219`).
6. **Mesh layout.**
   - Tiles are 32x32 cells at every level. Four levels give cells of 24/12/6/3 m and tiles of 768/384/192/96 m. The roots are 4x7 from origin (-1536, -2688) (derived).
   - Each tile is **non-indexed**: `TILE_VERTS` = 32*32*6 + 4*32*6 = 6,912 vertices, i.e. 2,304 triangles, of which 256 are skirt (`terrainTiles.js:16-18`).
   - Attributes: `position` Float32x3, `normal` Int8x3 normalised, `aMat` Uint8x3 (the triangle's three corner material ids, the same on all three vertices) (`terrainTiles.js:231-240`, 145-148).
   - Normals come from central differences at the tile's own spacing (130-133).
   - **The diagonal alternates per cell by grid parity** (`terrainTiles.js:152-161`, `heightfield.js:40`). This produces a 4-8 ("union-jack") mesh: vertex valence alternates 4 and 8.
   - Skirts drop `step*2.5+0.5` m (164-174).

### 2.2 Per frame (CPU side)
`matanui.update` (`matanui.js:165-205`) does the following:
- `tiles.update(x, z, budgetMs)` (175).
- Writes uniforms: `uSunComp` (196), the horizon light uniforms (170), and `uDetail.x/y` scaled by the adaptive quality, k from 1 down to 0.7 at the q floor of 0.55 (200-205).

### 2.3 The fragment shader, in order (`FRAG_COLOR`, `terrainMaterial.js:300-440`)
1. **Cave-mouth holes:** loop over `MN_HOLES` (=1) and `discard` inside the box (301-307).
2. **Macro colour ("photograph"):** `tSurface` fetch (311), `pow(.,2.2)` (312). The macro map is 1 px per 3 m sample, bilinear, sRGB stored as `NoColorSpace` (`loader.js:104`). It is the 3 m material means times the slow tint, Gaussian-softened (`02_surface.py:384-386`).
3. **Slow variation `mnVar`:** two `mnValue2` octaves at 46 m and 14.8 m (315-316), i.e. 8 `mnHash2` calls.
4. **Slope and rock.** `mnSlope` comes from the interpolated vertex normal (318). `mnRockK = smoothstep(0.7, 1.05, slope - jitter)` (319). Each corner's rock comes from `uMatK.x` (`look.rockOf`); two rocks blend linearly over the triangle (324-329).
5. **Far colour.** Bend `mnBendOf(macro, mean)` (333, 146-152): brightness ratio clamped to [0.6, 1.6], hue clamped to [0.92, 1.08]. `mnEdge` value noise on a 45 degree sheared lattice (336). Far colour = macro mixed toward rock mean times bend (338-339).
6. **Near detail,** only while `mnDetail = 1 - smoothstep(100, 170, dist) > 0` (340-341):
   - Gradients come from `dFdx/dFdy(uvT)`, times `mnBlur = 1 + max(d-100, 0)*0.03` (343-351). `uvT = vWPos.xz / tileMeters(6)`.
   - Side projections: XZ-plane u along the face, v = y, with a slow warp (347-351).
   - Patch selection (352-359), steep and side weights (367-368).
   - Up to five `mnLayer` calls in a loop: three corners plus one or two rocks (371-378).
   - Corners are blended by height with `mnShares` (381-386, 159-164): `w = bary*(0.3+h)`, minus 0.6 times the max, clamped.
   - The result is bent toward the macro (389-390). Rock pushes through by height plus `mnEdge` (391-399). Then `mix(far, near, mnDetail)` (400).
7. **Medium detail:** two `texture()` reads of layer 42 (60 m repeat, and 222 m turned 0.9 rad), at all distances (402-414).
8. **Grading.** Strata on rock (416-419), slow variation (421-423), albedo knee (425-426).
9. **Canopy** past `uFar.x` = 150 m: one fetch (428-433).
10. **Horizon shadow** `mnSky`: 2 fetches (435, `horizon.js:28-32`).
11. **Wet shore** darkening by `vWPos.y` (437).
12. **Bump** (`FRAG_NORMAL` 441-446). There are **no normal maps**. The normal is the interpolated Int8 vertex normal, plus a screen-space bump from `dFdx/dFdy(mnHeight)` (blended layer alpha) times `uBump` 0.2. It fades over hard-coded 24-80 m (443).
13. **Lighting.** three.js per-fragment Lambert with one directional light and one hemisphere light (`atmosphere.js:175-177`). Direct light is scaled by `mnShade` (canopy alpha times horizon) and fill (447-454). Then fog, ACES tone mapping and sRGB output (three chunks).

### 2.4 How a fragment picks and blends grounds
- **Ids.** `aMat` carries the 3 corner ids (from `mat.bin`, one material per 3 m sample, `terrainTiles.js:129`). The vertex shader derives barycentrics from `gl_VertexID % 3` (`terrainMaterial.js:74-75`), which needs non-indexed geometry.
- **Single material.** If all three corner ids match (`mnOne`, 321), only one `mnLayer` call runs.
- **Mixed corners.** Each corner's layer is read and weighted by `mnShares(alpha heights)`: barycentric times (0.3 + h), the top weight minus 0.6 times the max, clamped. The higher grain wins near a border.
- **Rock.** Rock (the region's `rockOf`) is read where slope > 0.7. It pushes through where its height exceeds the blended ground by `mnEdge` noise (397).
- **Coarse LODs.** These subsample `mat` at their vertex spacing (`terrainTiles.js:117-129`), so far ids are every 2nd, 4th or 8th sample.

### 2.5 Anti-tiling modes (`CONFIG.matanui.terrain.antiTile.mode`, `antiTileMode` 554)

**`'patch'` (shipped, `MN_ANTI 1`; 173-181, 251-289, 352-359)**
- Patch index: `mnK = (0.7*value(p/5) + 0.3*value(2.3*p/5 + 17.3)) * levels(4)`, then `i = floor(mnK)` and `pick = fract(mnK)`.
- Reading i:
  - Turn `a_i = (fract(0.618034*i) - 0.5)*2*patchTurn(0.6)`.
  - Uniform scale `1 + (fract(0.414214*i + 0.3) - 0.5)*2*scale(0.1)`.
  - Offset `fract(i*(0.7548777, 0.5698403))`, in 6 m units.
  - Gradients are rotated with the coordinates. **No flips.**
- Reads per fragment: `pick < 0.35` reads patch a only, `pick > 0.65` reads b only, otherwise both, mixed by `smoothstep(0.44, 0.56, pick + (b.a - a.a)*0.09)`. That is 1 or 2 reads.
- **Only 5 distinct readings exist on the whole island** (i = 0..4), all in world space:

  | i | Turn | Scale | Offset |
  |---|---|---|---|
  | 0 | -34.4 deg | 0.960 | (0, 0) |
  | 1 | +8.1 deg | 1.043 | (0.755, 0.570) |
  | 2 | -18.1 deg | 0.926 | (0.510, 0.140) |
  | 3 | +24.3 deg | 1.009 | (0.265, 0.710) |
  | 4 | -1.9 deg | 1.091 | (0.020, 0.279) |

  (derived)
- Side (steep) readings get **no** patch treatment, only the slow warp (264-270).
- The aerial scans (`grass_rock`, `sand_coast`) take a close-range grain reading within 14-45 m (278-286).

**`'hex'` (`MN_ANTI 2`; 183-247)**
- Mikkelsen hex tiling on a skewed lattice, with `cells = 1/size` = 1.28 lattice triangles per material repeat.
- Each of the 3 lattice vertices has a hashed offset in [0,1)^2 (material repeats) and a turn of `atan(t)` with `|t| <= tan(0.45)` (about ±25.8 deg). No scale, no flip.
- Near: the higher-standing grain wins within `band` 0.16, pushed by `lift` 0.34.
- Far (mip lod from -1 to 0.5): smooth barycentric shares with a Heitz-Neyret contrast restore (`keep` 0.8).
- `plain` [16] (paving) is read once. `straight` [1, 27] is shifted but not turned. Side projections are shifted, not turned.
- Cost: 3 reads per projection, 9 per layer on a triplanar blend.

**`'none'` (`MN_ANTI 0`)**
- One plain reading per projection: `uvT * s` with `s = 6/tile`.

### 2.6 Texture fetches per fragment (patch mode, as shipped)

| Situation | tLayers ground | medium (tLayers) | tSurface | tSky | tCanopy | shadow PCFSoft | Total |
|---|---|---|---|---|---|---|---|
| Flat, one material, < 30 m (in the shadow box) | 1 (70%) or 2 (30%) | 2 | 1 | 2 | 0 | 16 (`shadowmap_pars_fragment` PCF_SOFT: 4 + 2x4 + 4) | about 22-23 |
| Same, 30-150 m | 1-2 | 2 | 1 | 2 | 0 | 0 (frustum test) | 6-7 |
| > 170 m (no detail) | 0 | 2 | 1 | 2 | 1 | 0 | 6 |
| Worst: 3 materials, triplanar mid-blend, two rocks, patch seam | up to 5 layers x 4 = 20, plus up to 2 grain = about 22 | 2 | 1 | 2 | 1 (150-170 m) | 16 | about 44-45 |
| Worst in hex mode | 5 x (3x3 + 1) = 50 | 2 | 1 | 2 | 1 | 16 | about 72 |

- All tLayers reads are trilinear with up to 8x anisotropy on uncompressed RGBA8. The medium layer shares the texture, so it also gets 8x aniso.
- Per-fragment ALU besides the fetches:
  - Value-noise hashes: `mnVar` 8, `mnEdge` 4 (computed unconditionally at 336), strata 4, patch noise 8 (near only). Each hash is roughly 10 ops.
  - Runtime `sin/cos` for **both** patch readings even when only one is read (358-359 call 177-178).
  - Two `pow(2.2)` (312, 431).
  - Two `mnBendOf`.
  - A 5-iteration loop with nested branches and `uMatK[int(id)]` dynamic indexing.

### 2.7 Tile, LOD and draw-call structure
- **Split rule.** A tile splits within `split[level]` = [1140, 510, 195] m, with hysteresis x1.12 (`terrainTiles.js:284-287`). The four children must all be built first; until then the parent keeps drawing (288-297).
- **Not built.** Tiles whose highest sample is under -9 m (249).
- **Live tiles** (derived from `height.bin` with the same split rule):

  | Spot | Live tiles | L0 | L1 | L2 | L3 |
  |---|---|---|---|---|---|
  | Ta-Wahi beach | 91 | 13 | 31 | 17 | 30 |
  | Lake of Fire | 93 | | | | |
  | Ga beach | 98 | | | | |
  | Naho Falls | 108 | | | | |

- **Draw calls.** One per frustum-visible tile, one shared material. A crude 100 degree horizontal wedge estimate gives about 52 (Ta beach looking at the Mangai), 32 (Lake of Fire) and 36 (Naho) tiles, which is about 120k, 74k and 83k triangles. **Estimate only:** roughly 15-25% of the owner's 199-243 calls and 432-489k triangles.
- **Vertex cost.** About 52 tiles x 6,912 = 360k vertex shader invocations per main pass, because nothing is indexed.

---

## 3. Per-frame CPU work
- **`TerrainTiles.update`** (`terrainTiles.js:278-325`):
  - Recursive visit over 28 roots, about 110-150 records, with a `Math.hypot` per record. New closures and arrays are allocated every frame (`visit`, `shown`, and `kids` per split tile).
  - Queue sort by distance, then `buildTile` until 3 ms are spent, minimum one tile. A snap uses a budget of 1e9 (`matanui.js:175`).
  - Two loops over all records to set `visible`.
  - `drawnLevels` writes 1,792 squares; on change it re-uploads the 32x56 R8 `levelTexture` used by props.
  - Every 30 frames a sweep over `[...tiles.values()]` frees records unused for 180 frames, into a pool of up to 48.
- **`buildTile`** (115-176): 33x33 samples, each with 5 `field.at` reads, then 6,912 vertex writes. On upload all three attributes are flagged (`needsUpdate`, 250), i.e. 124,416 B per tile. Cost on the phone is unmeasured; `tiles.stats.buildMs` records it.
- **Uniform writes:** `uDetail`, `uSunComp`, the horizon light.
- **three.js work:** frustum culling of about 100 tile meshes, the opaque sort, and one program bind with the material's uniform arrays for the terrain batch (`uMean` 42 vec3, `uMatK` and `uMatA` 42 vec4), then a model matrix per tile.

## 4. Per-frame GPU work
- **Passes.**
  - The terrain is drawn only in the main colour pass: MSAA from `antialias: true`, render 1170x540, pixel ratio capped at 1.5 (`main.js:91-92`).
  - It is not in the shadow pass: tiles only `receiveShadow` (`terrainTiles.js:256`). It does sample the 1024^2 PCFSoft map within ±30 m (`config.js:921`, `atmosphere.js:178-181`).
- **Order.**
  - three r170 sorts opaque objects by **material id first**, then depth (`node_modules/three/src/renderers/webgl/WebGLRenderLists.js` `painterSortStable`).
  - The terrain material is created at `matanui.js:86`, before the structures, props and cover materials (99-117), so the **terrain is drawn before them**. Ground later hidden by trees, rocks and grass is still fully shaded.
  - Tiles are front-to-back among themselves.
- **Blending and discard.**
  - Opaque, no blending.
  - **`discard` is compiled into the island-wide terrain program** because `island.json` has one hole (`onu_gate` at -465, -923.5; `MN_HOLES 1`, `terrainTiles`/`terrainMaterial.js:301-307`). On tile-based GPUs a discard-capable shader usually loses early depth-write and occluder status (Mali FPK, Adreno LRZ). This needs a device check.
- **Overdraw.** Skirts sit behind neighbour tiles (mostly depth-rejected). Self-overdraw on hills is reduced by the front-to-back sort. Ground under props is shaded before the props cover it.
- **Per-fragment texture reads and ALU:** see 2.6.

## 5. Memory

| Resource | Size and format | Mips | Aniso | Filter | Wrap |
|---|---|---|---|---|---|
| `tLayers` (`terrainMaterial.js:727-739`) | 512x512x43 SRGB8_ALPHA8: 43.0 MiB base, about 57.3 MiB with mips (derived). The JS copy (43.0 MiB) is kept in `image.data`. Load transient: 95.7 MiB bitmap plus canvas readbacks | 10 levels, GPU-generated | min(8, device) | trilinear | Repeat (not mirrored) |
| `tSurface` (`loader.js:101-109`) | 1025x1569 RGBA8, NoColorSpace (decoded with `pow` in the shader): 6.1 MiB, about 8.2 MiB with mips | yes | default 1 | trilinear | Clamp |
| `tSky` (`horizon.js:66-74`) | 513x785x2 RGBA8: 3.07 MiB, about 4.1 MiB with mips | yes | 1 | trilinear | Clamp |
| `tCanopy` (`matanui.js:69-71`) | 129x197 RGBA8: 0.1 MiB | no | 1 | Linear | default |

- **Geometry:** 124,416 B per tile (positions 82,944, normals 20,736, `aMat` 20,736). With 91-108 live tiles plus up to 48 pooled, that is about 11-18 MiB of GPU buffers, plus the same again in JS arrays that three.js keeps.
- **Bundle:** `ground.webp` and `surface.png` are embedded as base64 by esbuild's binary loader (`build-web.mjs:46`), about 9.2 MB of JS text.
- **Compression:** none. No ASTC/ETC/KTX2 anywhere in the path.

## 6. Existing optimizations and knobs
- **`CONFIG.matanui.terrain`** (`config.js:835-848`):
  - `levels` 4, `split` [1140, 510, 195], `budgetMs` 3, `seaFloor` -9, `tileMeters` 6, `bump` 0.2, `anisotropy` 8, `far` [150, 320], `fill` 0.3.
  - `sheet` {size 512, cols 10, count 42, gutter 8, medium 2}.
  - `antiTile` {mode 'patch', noise 5, levels 4, patchTurn 0.6, scale 0.1, size 0.78, turn 0.45, band 0.16, lift 0.34, even [-1, 0.5], keep 0.8, plain [16], straight [1, 27], grain 0.9, grainNear [14, 45]}.
  - `look` {detail [100, 170], blur 0.03, bend [0.6, 1.6, 0.92, 1.08], warp 1.5, steep [0.7, 1.05], jitter 0.1, medium {metres 60, far 3.7, turn 0.9, amount 1}, rockOf [42 ids], strata {band 4.5, amount 0.15, wander 2.5, far 700}, vary {noise 46, bright 0.14, colour 0.22, warm 0.05}, knee [0.42, 0.55]}.
- **`CONFIG.matanui.quality`** (887): {window 2.5, slow 33.3, fast 18.5, down 0.06, up 0.03, min 0.55, detail 0.7}.
  - For the terrain it only shrinks `uDetail` to 70% at the floor (`matanui.js:200-205`): textures stop at 119 m instead of 170 m.
  - Anisotropy, anti-tiling mode, medium reads, shadow and resolution are untouched.
- **`CONFIG.matanui.atmosphere.shadow`** {size 1024, half 30} sets the PCF region on the terrain.
- **Built-in optimizations:**
  - Constant-cost LOD tiles.
  - Sea tiles never built.
  - Geometry pool.
  - Nearest-first time-budgeted builds.
  - Bounding-sphere culling.
  - One shared program.
  - Explicit gradients computed once (so mip selection survives offsets and branches).
  - `mnOne` and `want` skip unused layers.
  - Share thresholds skip top or side reads.
  - No texture reads past `detail[1]`.
  - Blur growth past 100 m.
  - Bump only within 80 m.
  - Canopy only past 150 m.
  - Patch mode (1-2 reads) instead of hex (3).
- **Hard-coded, not in CONFIG:**
  - Bump fade 24/80 m (443).
  - Triplanar thresholds 0.25/0.33 and 0.38/0.62 (367-368).
  - Patch seam 0.35/0.65 and 0.44/0.56 (255-259).
  - Shares 0.3/0.6 (160-162).
  - Pixel ratio 1.5 and PCFSoft (`main.js:92-94`).

---

## 7. Ta-Wahi diamond/chevron diagnosis

**Which grounds.** Land within the given radius of the `ta_beach` stand (936, -135), heights above 0 m (derived from `mat.bin` and `height.bin`):

| Radius | Composition |
|---|---|
| 30 m | `sand_dark` 57%, `sand_wet` 38%, `ash` 5% |
| 60 m | `ash` 42%, `sand_dark` 22%, `sand_wet` 22%, `shore_rocks` 12% |
| 120 m | `ash` 41%, `lava_crust` 11%, `sand_dark` 10%, `sand_wet` 9%, `sand_beach` 9%, `crust_cracked` 7%, `basalt` 6% |

The Charred Forest is 69-100% `ash`. The rules are at `02_surface.py:231-244` (ash fills all of Ta-Wahi that is not crust, baked ground, rock, scree or cinder) and 317, 320 (`sand_wet`, `sand_dark`).

**Real tile sizes** (`05_textures.py`):

| Material | Repeat | Source scan | Line |
|---|---|---|---|
| ash | **1.0 m** | `burned_ground_01` | 1489 |
| sand_dark | 2.14 m | `sand_02` | 1523 |
| sand_wet | 1.87 m | `damp_beach_sand_02` | 1502 |
| basalt | 2.42 m | `dark_rock` | 1486 |
| shore_rocks | 4.0 m | | 1503 |
| crust_cracked | 1.5 m | | 1510 |
| lava_crust | 3.0 m | | 1490 |

Each repeat is 512 px, which is 512 px/m for ash.

**Primary cause: the 1 m ash scan with high broad contrast, read by the 4-band patch mode.**

1. **Contrast.** The shipped ash cell has the highest broad contrast of all 42 grounds by the bake's own metric (`broad_contrast`, 40 px blur, `05_textures.py:1828-1831`): **9.8%**. Luminance standard deviation is 35.2 levels, against 4.1 for `sand_dark` and 9.2 for `basalt` (derived).
   - Its dark blotches are 10-30 cm. Those survive exactly at the mip levels (about 4-5, i.e. 16-32 texels per metre) that a 1 m repeat reaches at 10-60 m. The 8x aniso keeps them sharp at grazing angles.
   - `MATA_NUI_TERRAIN_OVERHAUL.md:368` records this exact defect: "Stripes, and a herringbone where two patches of the anti-tiling meet". There the broad contrast was 11.5%, and 0.28.1 cut it to 1.9% with `even` 0.97 and `even_m` 0.1 at m=1.5.
2. **Regression.** Commit `5498de7` (geology checkpoint) changed ash back to `m=1.0, even=0.6, even_m=0.25` and `PHOTO_EVEN` from 0.85 to 0.5. The justification was that "The game now reads every scan on a lattice ... mnHex" (`05_textures.py:1470-1473`, 1487-1489).
   - Commit `aec9b70` then made **`'patch'` the default** (`config.js:836`) without re-baking.
   - So the textures were tuned for hex and ship with patch.
3. **Patch mode cannot hide a 1 m repeat.**
   - There are only 4-5 world-space readings (2.5). At the Ta-Wahi beach, 87% of the ground is in bands 1 and 2 (+8.1 deg/x1.043 and -18.1 deg/x0.926). Bands 0 and 3 take 6.5% and 6.4%. 30% of fragments sit in a two-reading seam (derived by running the shader's hash and value noise over ±100 m).
   - The median band crossing is about 3 m (mean 4.2 m), so each band shows **3-4 perfect repeats of a rotated square lattice**: ash periods of 0.96 m and 1.08 m. In perspective a rotated square lattice reads as diamonds.
   - The golden-ratio turn sequence alternates sign from band to band (-34, +8, -18, +24 deg), so neighbouring bands bend the lattice rows by about 26 deg: a **chevron/herringbone**.
   - The seam is narrow (`smoothstep(0.44, 0.56, ...)`, 259), so the bend is crisp.
   - Band borders are level sets of value noise on an axis-aligned 5 m grid. Those contours are rounded squares and diamonds around lattice points, which makes the layout quasi-regular.
   - The test `tests/unit/world/terrain-lattice.test.mjs:22` locks in the assumption "a patch is no wider than a 2-3 m photograph". Ash is 1 m.
4. **Not the cause.**
   - Mirrored wrapping: none anywhere.
   - Patch flips: none.
   - Mip generation: standard box filter of a wrap-periodic cell.

**Secondary regular mechanisms (6 m and 3.5x7 m lattices):**
- **4-8 triangulation.** Per-vertex data (corner material ids, and the vertex normal that drives `mnRockK`, `mnSteep` and lighting) spreads over diamonds (valence-4 vertices, 6 m diagonal) and squares (valence-8 vertices). `mnShares` draws borders parallel to the triangle edges (159-164). The result is zig-zag or diamond borders on a 6 m period wherever `sand_wet`, `sand_dark`, `ash` and `shore_rocks` meet, and diamond-shaped basalt where ash slopes cross 0.7.
- **`mnEdge`.** It is value noise sampled at `(x - z, y + 0.5(x + z)) * 0.2` (336): a lattice rotated 45 deg with rhombic cells of about 3.5 x 7.1 m in plan. It places the ash and basalt borders on slopes.
- **Medium detail.** A 60 m axis-aligned repeat plus a 222 m repeat turned 51.6 deg (407-409), at ±7% brightness for ash (`med` amount 0.4). Low amplitude, but strictly periodic.

---

## 8. Suspected bottlenecks and defects
Ranked by likely impact on a mobile tile-based GPU and on heat; visual defects are listed after the performance items.

1. **Heavy fragment shader over the largest screen area.**
   - Evidence: 2.6. About 24 hash evaluations, 2 sin/cos pairs, 2 pow and 2 bend calls per terrain pixel; a 5-iteration loop with branches; 3 uniform arrays of 42.
   - Far terrain (> 170 m) still runs `mnVar`, `mnEdge` and strata, and does 2 medium reads.
   - Fix ideas:
     - Bake the slow variation and strata noise into a low-res texture, or replace the hashes with one tiling-noise fetch (`noise.js noiseBytes` already exists).
     - Move `mnEdge` inside `if (mnShow > 0.001)`.
     - Precompute the ≤5 patch matrices as a uniform table.
     - Make `tSurface` and `tCanopy` sRGB textures and drop the `pow`.
     - Add a cheap far path (`mnDetail == 0`) that skips the medium second reading.
2. **Texture bandwidth.**
   - Uncompressed RGBA8 43-layer array, 8x aniso on every read, including the 2 medium reads at all distances.
   - 16 RGBA-packed PCF reads per pixel inside ±30 m.
   - Fix ideas:
     - ASTC (KTX2/Basis into `CompressedArrayTexture`; about 4x less memory and bandwidth).
     - Terrain anisotropy 2-4 (it is CONFIG-only today and not adaptive).
     - Move the medium layer to its own small texture with aniso 1, or bake it into the macro past about 150 m.
     - Tie `anisotropy` and the medium reads to `quality.q`.
3. **Hidden-surface loss.**
   - Terrain is drawn before props, structures and cover (material-id sort), and its program contains `discard` because of one cave mouth.
   - Ground under vegetation is fully shaded. This plausibly contributes at the Naho meadow (34 FPS, q 55%), but is unmeasured.
   - Fix ideas:
     - Cut the onu_gate hole out of the mesh in `buildTile`, or use a separate material for the one or two tiles it overlaps, so `MN_HOLES` is 0 for the rest of the island.
     - Test `renderOrder` so large opaque occluders draw first.
4. **Non-indexed tiles.**
   - 6,912 vertices and 124 KB per tile. About 360k vertex shader invocations per frame, and tile-based binning reads positions twice.
   - Fix ideas:
     - Indexed 33x33 grid (1,089 vertices plus skirts), with material weights from a per-sample material/weight texture instead of `gl_VertexID` barycentrics.
     - Skirts only on edges facing a coarser neighbour.
5. **CPU tile builds.**
   - Up to 3 ms per frame plus 124 KB uploads while moving, and an unbounded build on a snap. These are worst-frame spikes.
   - Per-frame garbage: closures and arrays every frame, an array spread every 30 frames.
   - Fix ideas: build in a worker and transfer the typed arrays; a smaller budget at 60 FPS; reuse arrays.
6. **Memory.**
   - 57 MiB GPU plus a 43 MiB JS copy for `tLayers`; 96 MiB transient at load; `layerMeans` computed 3 times.
   - Fix ideas: release `image.data` after upload, ASTC, compute the means once.

**Visual defects:**

- **V1 (Ta-Wahi herringbone, section 7).**
  - Re-bake ash with `even` 0.97 / `even_m` 0.1 and a ≥ 1.5 m repeat, or a larger source scan.
  - Decorrelate patches: hash a cell id into the reading so readings are not shared island-wide, and use full-circle turns for isotropic grounds.
  - Allow per-material hex: a flag in `uMatA` for ash, mud_leaves (1.3 m) and crust_cracked (1.5 m).
  - Or fade small-repeat grounds' grain earlier, with a detail distance proportional to the tile size. This also saves fetches.
- **V2 (4-8 mesh diamonds at material and slope borders).** World-space noise in `mnShares`, or a bilinear splat-weight texture.
- **V3 (`mnEdge` 45 deg lattice).** Use an unrotated or gradient noise.
- **V4 (side projections are never anti-tiled).** Basalt faces at 2.42 m repeat plainly (264-270). Apply the patch reading to the side UVs.
- **V5 (stale documentation).**
  - `terrainTiles.js:2-4` says 2 m and 16 m cells; they are 3 m and 24 m.
  - `terrainMaterial.js:11-12` says the `surface.png` alpha is baked sun shadow; it is canopy light transmission (`03_export.py:19`).
  - `05_textures.py:1470-1473` says the game reads scans on the hex lattice; it uses patches.
- **V6 (coarse LOD subsamples `mat` and normals).** Far rock colour and medium channel choice can pop at the 195, 510 and 1140 m splits.
- **Cross-subsystem: Ga-Wahi jagged shoreline.** The sea plane cuts the 4-8 triangle mesh, which has 3 m cells near and 6-24 m cells beyond 195 m. Each crossing is straight within a triangle and zig-zags along the alternating diagonals. The water shader would need a smooth heightfield or depth-based shore term to hide it.

---

## 9. Open questions that need a device measurement
1. **Which GPU is in the device:** Xclipse 940 (Exynos) or Adreno 750. Read `WEBGL_debug_renderer_info` in the WebView. It decides how hidden-surface removal, discard and aniso behave.
2. **Terrain share of GPU time.** At fixed cameras after a thermal settle, A/B with the PERF overlay:
   - `tiles.group.visible = false`
   - `antiTile.mode` none / patch / hex
   - `anisotropy` 1 / 2 / 4 / 8
   - `look.medium` null
   - tiles' `receiveShadow` false
   - `MN_HOLES` 0
   
   Or use Android GPU Inspector counters: fragment cycles, texture cycles, external read bytes.
3. **Real terrain calls and triangles:** `renderStats()` (`main.js:2338`) with and without terrain.
4. **Overdraw under the Naho meadow cover,** and whether `renderOrder` changes help.
5. **Shader cycles and registers:** dump the program (`main.js:2340`) and run the Mali or Adreno offline compiler.
6. **Confirm the V1 mechanism on the `t-ta-beach` camera:**
   - `'none'` should show an axis-aligned 1 m grid with no chevrons.
   - `'hex'` should show no pattern.
   - Re-baked ash should show it reduced.
   - A debug tint per band index should line up with the chevrons.
7. **Tile build spikes:** `tiles.stats.buildMs` and `built` during a sprint, using `chrome://inspect` long tasks.
8. **Device capabilities:** the max anisotropy value, and whether `WEBGL_compressed_texture_astc` is exposed (needed for the ASTC plan).
9. **Thermal state over a 10-minute run.** `MainActivity.java` has no thermal bridge today, so this cannot be logged from the game yet.