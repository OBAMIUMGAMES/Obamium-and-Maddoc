# Ta-Koro Stage 0: the rendering side of the probe design (notes)

| | |
|---|---|
| Date | 2026-12-14 |
| Author | technical-artist, `/team-polish` Phase 3 |
| For | the engine-programmer's Stage 0 plan (`production/polish/perf-recovery-report-2026-12-14.md` §11.3) and the Stage 1 decision memo (§11.3, §14.5) |
| Scope | Notes only. No source, shader, config, asset or tool file was changed. Nothing here is approved. |
| Read | report §0, §1, §3, §6.2 to §6.7, §8.1 to §8.3, §11.1 to §11.3, §14.1 to §14.7; `src/js/main.js` (renderer :102, the `info` and shadow-pass wrappers :111 to :127, `worldTextures` :1776, the lab's A/B views and `labHide`/`setAniso` :2424 to :2540, `renderFrame` :2659); `src/js/world/props.js`, `gpuTextures.js`, a grep of every material in `src/js/world/`; `android/.../MainActivity.java`, `BibHost.java`, `AndroidManifest.xml`; three 0.170.0 in `node_modules/three` (`WebGLRenderer`, `WebGLShadowMap`, `WebGLRenderLists`, `Material`, `ShaderMaterial`, `UniformsUtils`) |

**Labels.** Every claim about Mali hardware, the WebView or three.js carries one:

- **[V]** vendor or standards documentation (Arm Mali GPU Best Practices Guide, Arm Performance Studio docs, Khronos specs, Android/Perfetto/AGI docs). **I did not re-read these documents in this session.** Each [V] names where to check it. If a [V] claim is not there, treat it as [I].
- **[M]** measurement: the owner's device figures, or a headless count (`COUNT`) taken from the recovery report.
- **[A]** arithmetic from stated sizes. It assumes no device rate.
- **[I]** my inference. It has to be tested.
- **[read]** read in this repository's source this session. **[r170 read]** read in `node_modules/three` 0.170.0 this session. **[not verified]** a detail I did not check.

No device number appears here except the owner's ([M]). There is no GPU clock, core count or memory bandwidth for the Tab S9 FE in this document.

---

## 0. Rules that apply to every probe

1. **Two instruments, always both.**
   - (a) The lab's frame interval, with every refresh drawn. It is quantised to the refresh period (11.1 ms at 90 Hz).
   - (b) A GPU-synced burst: QA's `gpu_probe.js` (report §14.3 D), which draws frames back to back with a 1-pixel `readPixels` after each, without vsync or the pacer. (b) adds CPU and GPU time without their overlap, leaves out the compositor, and adds one resolve for the read [I].
   - Reading the pair: a probe that moves (a) but not (b) acts on the compositor or the pacing. A probe that moves (b) but not (a) is hidden by quantisation, or by overlap with another stage.
2. **Read every probe at two buffer sizes:** the lab's base, 1027 × 642, and the owner's last rung, 616 × 385 [M]. A saving that shrinks with the pixels is per-pixel. A saving that stays the same in milliseconds is per-vertex or per-draw.
3. **Freeze the ladder first** (the Stage 0 control). Otherwise a probe that changes the late share also moves the rung, and with it the buffer, `shadowEvery`, the anisotropy cap and the island's quality. At rung ≥ 1 the shadow map is redrawn only every second frame (`main.js:2668–2671` [read]), so shadow savings read at half size there.
4. **Warm-up.** Three probes compile programs the first time they are used: flat, shadows off, and one triangle. Show `renderer.info.programs.length` and start reading only after it has stopped growing for about 2 s. Kind switches and resolution steps can cause first-sight buffer bursts (up to 46 buffers in one frame [M COUNT]), so let them settle too.
5. **Write the thresholds down before measuring** (report R12). Run in A B B A order, with a `base again` row. The device's noise is unknown. SwiftShader pairs differ by 6.1 % on average [M, AGENT], so treat anything under 10 % as not established until `base again` shows the device is quieter.
6. **Savings do not add up.**
   - [V] Mali runs a non-fragment queue (vertex, tiling) and a fragment queue concurrently, and overlaps the fragment work of one render pass with the geometry work of the next. Arm describes this in its Mali architecture material and in Streamline's queue counters.
   - [I] So a frame costs about the longer of the two queues plus whatever cannot overlap. Removing work from the shorter queue saves nothing, and two close queues each show a small saving.

---

## 1. What each probe removes and leaves on a tile-based Mali (Valhall, G68)

### 1.1 The eight cost classes

1. **Vertex / position shading.**
   - [V] Bifrost and Valhall use index-driven vertex shading (IDVS). The position part of the vertex shader runs for every referenced vertex. The varying part runs only for vertices of primitives that survive culling (Arm Best Practices, "Index-driven vertex shading").
   - [M] The density is high: 298–474 k triangles in the main pass and 29–90 k in the shadow pass. Terrain tiles are non-indexed and the village holds 1.70–1.87 vertices per triangle.
   - [I] None of this shrinks with the buffer.
2. **Tiler / binning.**
   - [V] The tiler assembles and culls primitives and writes per-tile primitive lists to main memory; Mali's tiler is hierarchical. The fragment phase reads the lists back tile by tile.
   - [I] Its cost follows the primitive count, and weakly the number of tiles each primitive touches. Post-transform data and the lists are memory traffic that is paid even when the pixels are cheap.
3. **Fragment ALU.**
   - [V-spec] Fragments run in 2 × 2 quads, because derivatives need them.
   - [I] At 1.3–2.0 triangles per pixel [M], many quads are partly helper lanes, so ALU per visible pixel rises as the buffer shrinks.
4. **Texture bandwidth.** This is texture fetches, filtering (ground up to 8× anisotropic [M]) and cache misses to memory.
   - [V] Mali samples ASTC natively.
   - [A] ASTC 6×6 holds 16 B per 36 texels, 3.56 bits per texel, against 32 bits for RGBA8.
5. **Framebuffer bandwidth.**
   - [V] During a pass, colour and depth live in on-chip tile memory. At the end, each tile's colour is written back. Depth and stencil are written back too unless they are invalidated. A pass that does not start with a clear or an invalidate must first load the old contents. MSAA samples are resolved inside tile memory when the multisampled data is not kept (Arm Best Practices, "Efficient render passes", "Multisampling").
   - [V] Transaction Elimination skips writing back a tile whose CRC matches the one in memory. AFBC compresses framebuffers losslessly where the driver enables it (Arm docs on TE and AFBC).
   - [I] So framebuffer bytes depend on what is drawn, not only on its size.
6. **Depth / FPK culling.**
   - [V] Early ZS rejects occluded fragments before shading. Forward Pixel Kill stops in-flight fragments that a later opaque fragment will overwrite. A shader that discards, uses alpha-to-coverage or writes depth needs a late ZS update and cannot occlude early (Arm Best Practices, "Early ZS testing", "Forward pixel kill").
   - [I] This game's discarding materials (prop fades and cards, see-through cuts, cover, ring cards) are therefore costlier per fragment and weaker occluders.
7. **Driver / CPU submission.**
   - [M] 845–1,096 GL calls a frame.
   - [I] That is three's traversal and state calls in JS, Chromium's command-buffer encoding on the renderer thread, decoding on the GPU thread, ANGLE translation where present, and the Mali driver's job building.
   - [M] The overlay's "CPU" sees only the JS part (report §3.6).
8. **WebView compositor.**
   - [I] After the callback, the WebView's compositor draws the canvas texture, stretched 3.74× per side at the last rung [M], and the HTML layers at native resolution into the app's hardware layer. `MainActivity.java:54` sets `LAYER_TYPE_HARDWARE` [read]. Then it draws the layer into the window, and SurfaceFlinger presents. On a tiler each of these is a render pass with full-screen writeback.
   - [A] One RGBA8 pass at 2304 × 1440 writes 13.3 MB. With the hardware layer, a composited frame writes about 27 MB and reads about 13 MB before compression; without it, it writes about 13 MB. The 3D colour buffer at the last rung is 0.95 MB.
   - [I] So at the last rung the compositor may move more bytes than the game's own colour writes. AFBC, TE and overlay planes can change that. Not measured.

### 1.2 The matrix

`R` removed · `r` partly removed · `L` left as is · `+` may increase · `~` changed in kind · `?` up to the driver, unknown.

| Probe | Vertex / position | Tiler / binning | Fragment ALU | Texture BW | Framebuffer BW (resolve, writeback) | Depth / FPK | Driver / CPU | Compositor |
|---|---|---|---|---|---|---|---|---|
| Hide a kind (lab style: main and shadow pass) | R the kind's, both passes | R the kind's, both passes | R its pixels; `+` what it covered is now shaded by what is behind | R / `+` likewise | L bytes (same tiles); `~` content | `~` occluders lost or gained | R its draws and state; R CPU work tied to visibility | L |
| Hide a kind, main pass only | R main | R main | as above | as above | L | `~` | R main draws | L |
| Hide a kind, shadow pass only | R its shadow vertices | R its shadow bins | R its depth-pack fragments | L | L (same map size) | `~` in the map | R its shadow draws | L |
| Shadow pass skipped, lookups kept (existing `shadowpass`) | R shadow pass | R shadow pass | R depth-pack; **L every receiver's lookups** | L (the map is still sampled) | R the 1024² pass's writeback | R shadow pass | R 14–23 draws [M] | L |
| Shadows off (pass and lookups) | as above | as above | R plus the lookups in every receiver | R map sampling | as above | L | as above; other program variants | L |
| Shadow pass only (main pass emptied) | L shadow, R main | L shadow, R main | L shadow (small), R main | R main | L shadow target; L main buffer clear and writeback | n/a | L shadow draws, R main | L |
| Flat override (twins, 2.4) | L, positions exact; `r` varying shading if unused varyings are pruned [I] | L | **R most**; L the code that feeds discards and alpha cuts | R most; L the alpha-cut fetches | L bytes; `~` a flat image compresses and repeats, so it may fall [I] | L (coverage, discards, late ZS kept) | `r` fewer texture binds and uniform uploads [I] | L |
| RASTERIZER_DISCARD (main pass) | `?` may be skipped | `?` most likely skipped [I] | R | R | R content; L the cleared buffer's writeback and resolve | R | **L every draw still submitted** | L |
| Scissor to a quarter | L | L, or `r` about 3/4 if the tiler culls by scissor (unknown) | `r` about 3/4, weighted by what the quarter shows | `r` | `r` (tiles outside hold the browser's clear) [I] | L inside | L | L |
| Clear-only frame | R | R | R | R | L the floor (clear, resolve, writeback; may be fast-pathed) | R | R draws; L the JS update | L |
| One-triangle frame | about R | about R | about R | about R | L the floor, through a real render pass | n/a | about R (one draw) | L |
| HUD hidden | L | L | L | L | L | L | `r` main-thread style, layout and paint of the HUD | R the HUD's raster and its layers' composite |
| MSAA off (reload) | L | L (`+` tile size may grow) [I] | `r` edge fragments, many at 1.3–2.0 tris/px [I] | `r` | R the resolve; R stored samples if the path stores them [I] | per pixel instead of per sample | L | L |
| Forced 20 FPS pace | L per frame | L | L | L | L | L | L | L (shown less often) |
| Resolution steps (exist) | L | `r` (fewer tiles per primitive) | R with pixels; `+` quad overshading per pixel [I] | `r` | R with pixels | with pixels | L | `r` (a smaller texture to stretch) |

The forced pace removes nothing from a frame. It changes when frames are shown and how long the GPU idles (§1.3). The frozen ladder is the control, not a probe.

### 1.3 The traps, probe by probe

**Kind switches**
- **A hidden kind leaves the shadow map too.** WebGLShadowMap's `renderObject` returns on `object.visible === false` [r170 read]. The lab's views (`labHide`, `props.group.visible`, `water.group.visible` [read]) therefore remove the kind from both passes, and the saving mixes main-pass and shadow-pass cost. At the court the shadow pass is 89.5 k triangles, 108 % of the village's main-pass triangles [M COUNT]. Use the main-only and shadow-only variants (§2.2).
- **Camera layers cannot separate the two passes.** The shadow pass tests each object's layers against the *main* camera's layers [r170 read].
- **Revealed pixels.** What the kind covered is now shaded by what is behind it [I]: terrain reveals sky, the village reveals ground, and opaque lava reveals ground (SwiftShader saw negative savings [M SW-MS]). Transparent water and particles reveal nothing new, because the opaque pixels under them were already shaded [I]. The saving is a marginal cost, and kinds do not add up [M, report §6.6].
- **Occlusion changes.** Removing an occluder lets more later-drawn fragments through. Opaque items sort by `groupOrder`, `renderOrder`, `material.id`, depth [r170 read]. The villages-first order fix decides which kind occludes which.
- **CPU side effects.** A hidden object skips three's per-object work and any game work tied to its visibility [I]. For fighters this may include the skeleton update and bone-texture upload; where r170 does that is not verified.
- **The island resets visibility every frame** in `beforeRender` [read, `labHidden` comment]. Hide after it, and restore the island's value, not `true`. `labHidden` already does this.

**Shadow probes**
- **`shadowpass`** (`autoUpdate = false` [read]) keeps sampling a stale map. The receivers' cost is faithful; the picture is slightly wrong (fighters' shadows freeze). That is fine for a probe [I].
- **Shadows off recompiles every lit material** the first time: programs depend on whether shadow maps are on, or on the count of shadow-casting lights [not verified in r170]. Both variants stay cached afterwards. It also changes the props' per-vertex `LEAF_SUN` path, which reads the sun's shadow per vertex for leaves and cards [read].
- **Shadow pass only** still clears, resolves, writes back and composites the main buffer. Subtract the clear-only frame, not zero.
- **Overlap.** On Mali the shadow pass's fragment work can overlap the main pass's geometry work [V queues].
  - (base − pass skipped) is the *marginal* cost: what removing the pass would buy.
  - (pass only − clear-only) is the cost of the pass alone.
  - The gap between the two is the overlap. Report both.

**Flat override**
- **The brief's trap, and a bigger one.** In this game the cut-outs are mostly not three's `alphaTest`:
  - Prop cards are cut by custom fragment code. props.js:370–372 says "a card's drawn material has neither map nor alphaTest" [read].
  - Props crossfade and disappear through fragment discards (`FADE_DISCARD`, `SEE_DISCARD`) [read].
  - A gone instance is thrown out of clip space by vertex code (`GONE_INSTANCE`; in the rings, `gl_Position = vec4(0.0, 0.0, 2.0, 1.0)`) [read].
  - Sway and sink are vertex code [read].
  - Ring cards use `map` + `alphaTest = 0.5`, with an alpha raised by a mip estimate [read].
  - The sky is a `BackSide` sphere with `depthWrite: false` [read].
  - Water, spray and flames are transparent ShaderMaterials; the flames are additive [read].
  - The falls are `DoubleSide` [read]. One structures material is additive, `DoubleSide` and polygon-offset [read].

  `scene.overrideMaterial` drops all of these. Gone instances and both levels of every crossfade would be drawn whole (more triangles, more overdraw). Cards become quads. The sky is culled. Transparent kinds turn opaque and write depth. The errors go in both directions, so nothing could be read from such a probe [I].
- **Discards are what holds these materials to late ZS** [V]. A flat shader without them would gain early ZS and FPK that the real frame does not have [I]. The twin must keep them.
- **It removes more than ALU.** Samplers and uniforms the flattened shader no longer uses are dropped by the compiler [I], and are then not bound or uploaded (if three uploads only active uniforms; not verified). That is a driver/CPU saving mixed into a "fragment" probe. Varyings left unused may be pruned at link, which cuts varying shading [I]. Compare the JS time, and the census's GL-call counts on desktop, flat against base.
- **A flat image compresses (AFBC) and repeats (TE)** far better than the real one [V that both exist; I for the effect]. The flat probe may also cut writeback bytes. Run the `noise` flavour (§2.4) as the control.
- **Compile stall.** There can be up to one twin per distinct program drawn, and the scene holds 91 programs [M COUNT]. The stall on the device has an unknown length. Measure only after warm-up.
- **"Dead code goes away" is an inference about the driver's compiler.** The Mali Offline Compiler can check it per shader (§6).

**RASTERIZER_DISCARD**
- [V-spec, OpenGL ES 3.0, "Discarding primitives before rasterization"; check the wording] Primitives are dropped after vertex processing and transform feedback, before rasterisation. While the switch is on, `Clear` and `ClearBuffer*` are ignored as well.
- **On a tiler it may not isolate geometry at all.** The driver knows at draw time that nothing will be rasterised, and with no transform feedback nothing observable remains. A driver may skip the tiler and even the vertex job [I]. The probe may therefore measure submission only, or submission plus position shading, or plus binning.
  - Read it against the one-triangle frame. If RD ≈ one-triangle on the synced instrument, the driver probably dropped the geometry work, and RD says only whether submission is the limit [I].
- three still counts the submitted triangles, so the overlay looks unchanged [I].
- With the clears ignored, the main pass is not cleared by three. The canvas shows what the browser cleared it to (black, since `alpha` is false). The next normal frame clears as usual [I].
- Run it on the main pass only, so the shadow pass stays. A whole-frame variant adds the shadow pass.

**Scissor to a quarter**
- **It shrinks the set of tiles worked, not only the shading.** Tiles outside the box get no fragments. Their per-tile overhead, list reads and perhaps their writeback go with them [I]. The saving is "everything per tile". Compare it with flat.
- **Whether the tiler culls by scissor at binning is not known.** I did not find it documented. Position shading stays either way, because it comes before culling [I].
- **The screen is not uniform.** The centre (ground, village) costs differently from a corner (sky). Run all four quadrants, then compute the part that does not scale with area: N = (Σ T(quadrant) − T(base)) / 3.
  - Split at 32-px multiples of the buffer so no tile straddles two quadrants [I: the tile size is 16 or 32 px]. At 616 × 385 that is x = 320, y = 192 [A]; weight by the real areas.
- three's own clear respects the scissor [V-spec], so outside the box only the browser's clear applies [I].
- **The shadow pass is untouched:** it turns the scissor test off for its own target [r170 read]. The canvas is still composited at full size [I].

**Clear-only frame**
- **It still pays** the JS update (kept on purpose), the browser's clear, resolve, writeback and swap of the drawing buffer, the compositor (canvas and HUD at native resolution), and the pacer [I].
- **It can read too low.** A pass that only clears can take a driver fast path, and it compresses to almost nothing and repeats [I]. The **one-triangle frame is the honest floor**. A variant with one full-screen triangle and the noise shader gives the floor with incompressible writes.
- `renderer.info` is reset only inside the wrapped `render()` [read]. In clear-only frames the overlay's counts are stale, so print "n/a".
- Issue the clear every frame. A canvas no GL call touched is not dirtied and may not be re-composited [I].

**One-triangle frame**
- Its program compiles on first use, so warm it when the probe turns on.
- Put no light in the probe scene, so there is no shadow pass: WebGLShadowMap returns when there are no shadow lights [r170 read].
- Keep the triangle small (one tile), opaque, with no background.

**HUD hidden**
- The PERF overlay is DOM as well, and its per-frame write is part of what is measured [M, report §3.6]. Read through the lab report, or update the readout at 2 Hz or less.
- Use `display: none`, which removes the layers, not `visibility: hidden` [I]. Settle about 1 s for re-layout.
- The WebView's hardware-layer pass is independent of the HUD. Read the HUD probe together with `hwlayer`.

**MSAA off**
- It changes the picture. It is a probe, not a setting.
- **The reload confounds the comparison.** A fresh heap and fresh programs; the driver's shader disk cache may or may not warm-start [I]; heat keeps building. Each arm needs a fresh reload, the rung frozen again, the camera placed again and a settle, in A B B A order.

**Forced 20 FPS pace**
- It changes no per-frame cost. It changes when frames are shown and how long the GPU idles. DVFS may then lower the clock and make each frame longer [I]. A long run also heats less [I].
- Read the distribution (late share, P95, worst), not the mean.

**Resolution steps (existing)**
- Each step reallocates the drawing buffer and its MSAA storage [M, report §8.3]. Settle after each.
- Quad overshading and MSAA edge fragments per pixel grow as triangles shrink, so the slope under-reads the pixel cost at small buffers [I].

---

## 2. Implementing the probes in three.js r170: identical pixels, and free when off

### 2.1 Two seams, both already present

The order inside `render()` [r170 read]:

1. `scene.onBeforeRender`
2. `projectObject`: builds the main list from visible objects and updates LODs.
3. `currentRenderList.sort`: opaque by `groupOrder`, `renderOrder`, `material.id`, `z`, `id`; transparent by `groupOrder`, `renderOrder`, `z` back to front, `id`.
4. `background.addToRenderList`
5. **`shadowMap.render(shadowsArray, scene, camera)`**: called on every render. It returns at once if `enabled` is false, if `autoUpdate` and `needsUpdate` are both false, or if there is no light.
6. `info.reset` (if `autoReset`), then `background.render` (the clear), then opaque, transmissive and transparent.

`main.js` already wraps both `renderer.render` and `renderer.shadowMap.render` (`main.js:111–127` [read]). So:

- **Seam A**, in `renderFrame`: after `G.map.beforeRender` and the lab's hides, before `renderer.render`. Visibility, the scissor, whole-frame RD, clear-only and one-triangle go here.
- **Seam B**, inside the `shadowMap.render` wrapper, before and after the original call. After it returns, the main list is final and sorted and the shadow map is done. Main-only and shadow-only hides, the flat twins, shadow-pass-only and main-pass RD go here.
  - Guard seam B with `scene === <the main scene>` and a flag set by `renderFrame`. Other renders also pass through the wrapper: the planet scene, and `ultimates.postRender`.
- **Internals this depends on** [r170 read]:
  - `renderer.renderLists` is public (`_this.renderLists = renderLists`).
  - `renderLists.get(scene, 0)` returns this frame's list. Its `opaque`, `transmissive` and `transparent` arrays hold reused render items.
  - The main pass draws `renderItem.material` unless `scene.overrideMaterial` is set (`renderObjects`).
  - `init()` empties the arrays and the items are refilled from `object.material` every frame.
- **Make an upgrade fail loudly.** Add a startup assert, for example `typeof renderer.renderLists?.get === 'function'`, plus a unit test of the ordering. The studio template pins r186, which I did not check.

### 2.2 Kind switches
- **Main and shadow** (as now): `labHidden` and its siblings.
- **Main only:**
  - At seam A, hide the kind.
  - At seam B, before the original call, set `visible` back to the island's value; after it, set it to false again.
  - The list was built before, so the kind is missing from the main pass and present in the map [r170 read: order].
- **Shadow only:** at seam B, hide the kind before the original call and restore it after.
- At rung ≥ 1 the pass does not run every frame. Freeze rung 0, or force the pass for these probes.

### 2.3 Shadow probes
- **Pass skipped:** the existing `benchNoShadow` [read].
- **Shadows off:** set `renderer.shadowMap.enabled = false` at seam A and restore `true`. That also makes `shadowMap.render` return at once [r170 read]. Expect the compile on first use [not verified which parameters trigger it].
- **Pass only:** at seam A, set `sm.needsUpdate = true`. At seam B after the original call, set `list.opaque.length = list.transmissive.length = list.transparent.length = 0`. The main pass then clears and draws nothing. The arrays are refilled next frame, so there is nothing to restore [r170 read].

### 2.4 The flat override: three ways compared

| | `scene.overrideMaterial` | Swap `object.material` | **Swap in the render list (recommended)** |
|---|---|---|---|
| Custom vertex code (sway, sink, gone, waves) | lost | kept (twin) | kept (twin) |
| Custom discards, alpha cuts, `alphaTest` | lost | kept | kept |
| `side`, `transparent`, blending, depth state, polygon offset | one value for everything | kept | kept |
| Shadow pass | untouched, because it reads `object.material` and `customDepthMaterial` [r170 read] | **changed**, because `getDepthMaterial` copies the drawn material's `map`, `alphaTest` and `side` [r170 read] | untouched |
| Draw order | unchanged, because sorting uses the items' own materials | **changed**: sorting uses `material.id`, and twins have new ids | unchanged, because the list is already sorted |
| Restoring | set it back to `null` | put every original back; objects made while on; game code writing `mesh.material.x` hits the twin | **nothing**: the items are rebuilt every frame |
| Cost when off | none | none if restored | one boolean check |

**Building a twin**
- **Render state.** `orig.clone()` copies blending and its factors, `side`, `transparent`, the depth state, stencil, clipping, `shadowSide`, `colorWrite`, polygon offset, `alphaTest`, `alphaHash`, `alphaToCoverage`, `premultipliedAlpha`, `forceSinglePass`, `visible` and `toneMapped` (`Material.copy` [r170 read]). Subclasses copy their `map`, which the alpha test needs [not verified class by class].
- **The callbacks.** `clone()` does **not** carry `onBeforeCompile` or `customProgramCacheKey`; `copy()` never sets them [r170 read]. Set both on the twin:
  - `twin.onBeforeCompile = (s, r) => { orig.onBeforeCompile(s, r); flatten(s); }`
  - `twin.customProgramCacheKey = () => orig.customProgramCacheKey() + '|probe-flat-1'`
  - Before enabling, check that no original `onBeforeCompile` stores the `shader` object it receives. The pattern is common for animating uniforms later. If one does, calling it for the twin would point the original's animation at the twin, and the original would stop animating after the probe.
  - props.js only assigns shared uniform objects and edits strings [read]. `terrainMaterial.js:970`, `village.js:316`, `structures.js` and `groundCover.js:168` were **not read**.
- **`userData`.** `copy()` deep-copies `userData` through JSON [r170 read]. That is safe for `ringMaterial`'s `{ value }` objects [read]. A `userData` that holds three.js objects would throw, or lose identity.
- **ShaderMaterial.** Do not use `clone()`. `copy()` clones the uniforms, textures included (`Texture.clone()`) [r170 read]. That makes a new GPU texture per twin, and the packed ASTC data is freed after upload (`main.js`, comment above `setAniso` [read]), so a cloned compressed texture would upload nothing. Instead:
  - Build `new orig.constructor()`.
  - Apply `Material.prototype.copy` only.
  - Assign `vertexShader`, `fragmentShader`, `defines` (a copy), `extensions`, `glslVersion`, `fog`, `lights`, `clipping` and `wireframe`.
  - Set **`twin.uniforms = { ...orig.uniforms }`**: a new container holding the original's `{ value }` objects. Animated values stay live, no texture is cloned, and the twin can add its own entries without touching the original [I; three looks uniforms up by name].
- **`flatten(shader)`.**
  - Rename `void main(` (tolerating `void main(void)` and whitespace) to `void probeMain(`.
  - Append `void main() { probeMain(); gl_FragColor = vec4(PROBE_RGB, PROBE_A); }`.
  - Every discard and early `return` in the original still applies; in GLSL ES 3.00, `discard` in a called function ends the invocation [V-spec]. Everything that fed only the colour becomes dead code [I].
  - `PROBE_A` is 1.0 when opaque. For blended materials use a constant: the cost of blending does not depend on alpha's value [I]. Keep `gl_FragColor.a` only where `alphaToCoverage` is on; none was found in `src/js/world/` [read, grep].
  - `gl_FragColor` is three's define for the output in WebGL2 [not verified in r170; the game's own ShaderMaterials write it]. A GLSL3 ShaderMaterial with its own `out` variable needs that variable instead (none checked).
- **The noise flavour.** Same as flat, but `rgb = hash(uvec2(gl_FragCoord.xy), uProbeFrame)`, with one shared `uProbeFrame = { value: n }` that increments every frame. It costs a few integer operations [I]. flat − noise measures framebuffer compression (AFBC) and transaction elimination, plus a little ALU.

**Running it**
- **The swap.** At seam B, after the original call: `item.material = twinOf(item.material)` for every item in the three arrays. Keep the twins in a `Map`, not a `WeakMap`, so they can be disposed.
- **Sync each frame while on.** Copy `visible`, `opacity`, `alphaTest`, `map`, `alphaMap`, `side`, `transparent`, `blending`, `depthWrite`, `depthTest` and `colorWrite` from the original. If `orig.version` has moved (the original took a `needsUpdate`, for example a define change), rebuild the twin.
- **`onBeforeRender`.** The main pass calls `material.onBeforeRender` on the material it draws [r170 read], so a twin runs the empty default. If any original uses it, forward the call. I did not grep for it.
- **Transparent `DoubleSide`.** three draws it in two passes by flipping `side` on the drawn material [r170 read]. The twin gets the same draws.
- **When off:** one boolean check. The originals, their programs and their defines are never touched.
- **On reset or map change:** `dispose()` every twin and clear the `Map`.

### 2.5 RASTERIZER_DISCARD
- **Main pass only:** turn it on at seam B, after the original call. **Whole frame:** turn it on at seam A. In both cases turn it off right after `renderer.render`, in a `finally`.
- Use three's state cache: `renderer.state.enable(gl.RASTERIZER_DISCARD)` and `renderer.state.disable(...)` [not verified that r170's `WebGLState.enable` is a generic cached capability switch]. Otherwise use raw `gl` calls, which are safe only if three never touches this capability [not verified].
- Never leave it on across frames: clears are ignored while it is on.

### 2.6 Scissor
- Save `renderer.getScissor(v4)` and `renderer.getScissorTest()`.
- Set `renderer.setScissor(x, y, w, h)` and then `renderer.setScissorTest(true)`, render, then restore both.
- three takes the box in CSS pixels and multiplies it by the pixel ratio [not verified in r170]. Compute the buffer-pixel box and divide by `renderer.getPixelRatio()`. Check the rounding once with `gl.getParameter(gl.SCISSOR_BOX)`.
- The shadow pass turns the test off for its own target [r170 read]. three should restore the renderer's box when it rebinds the canvas [not verified].

### 2.7 Clear-only and one-triangle frames
- **Clear-only:** at seam A, replace `renderer.render(scene, camera)` with `renderer.setRenderTarget(null); renderer.clear(true, true, true)`.
- **One triangle:** at seam A, replace it with `renderer.render(probeScene, camera)`. `probeScene` is one small opaque `MeshBasicMaterial` triangle with `frustumCulled = false` and no light.
- In both, keep the game's update (`stepMode`) running.

### 2.8 HUD
Toggle a class with `display: none` on the HUD root only, never on the canvas.

### 2.9 MSAA
- Read a `localStorage` key before `main.js:102` and pass `antialias: key !== 'off'`. When the key is absent, `antialias` is `true`, the shipped picture. The probe menu sets the key and reloads.
- **Overlay:**
  - `gl.getContextAttributes().antialias`.
  - `gl.getParameter(gl.SAMPLES)` with the canvas bound, so the off arm is confirmed off: a driver may ignore the request [I].
  - The `UNMASKED_RENDERER` string, verbatim. It names ANGLE and its backend where ANGLE is used [I].
  - `renderer.extensions.has('WEBGL_multisampled_render_to_texture')`. three r170 already knows this extension [r170 read, `renderTransmissionPass`].

### 2.10 State to save and restore

| Probe | What it touches | Save | Restore |
|---|---|---|---|
| Kind switches | `object.visible` | `Map` of object to the island's value | after `beforeRender` each frame; the value on off |
| Pass skipped | `sm.autoUpdate`, `sm.needsUpdate` | nothing (`renderFrame` sets them every frame) | next frame |
| Shadows off | `renderer.shadowMap.enabled` | `true` | `true`; both program sets stay cached |
| Pass only, flat | render-list arrays and items | nothing | refilled next frame; dispose twins on reset |
| RD | the GL capability | off | off, in `finally` |
| Scissor | renderer box and test | `getScissor`, `getScissorTest` | `setScissor`, `setScissorTest` |
| Clear-only | render-target binding | nothing | three rebinds on every render |
| HUD | a CSS class | nothing | remove it |
| MSAA | `localStorage` key | nothing | remove the key, reload |

No probe needs `renderer.resetState()`.

### 2.11 Proving "off changes nothing"
- The Stage 0 exit applies: with every switch off, the pixel hash at the four lab stops equals 0.31.1's and the counts are identical [report §11.3].
- Add one check: **`renderer.info.programs.length` after a lab run with probes off equals 0.31.1's.** That proves no twin or variant was compiled while off.

---

## 3. Stage 1 decision table

**Derived quantities**, from the synced burst (S) unless marked as interval (I):

- **F0 = T(one triangle)**: the floor. **W = T(base) − F0**: the work above it.
- **f_flat = (T(base) − T(flat)) / W**: the shading share, minus what feeds discards.
- **f_cmp = (T(noise) − T(flat)) / W**: how much the framebuffer's compression matters.
- **N = (Σ T(quadrant) − T(base)) / 3**: the part that does not scale with screen area, F0 included. **P = T(base) − N.**
- **g_RD = (T(RD) − F0) / W**: what is left when rasterisation is gone: submission, maybe geometry.
- **Δ_MSAA**: MSAA's cost at base, at res60, at F0, and with flat on.

**Thresholds.** These are proposals. Fix them before measuring; the report's own (res60 ≥ 55 % and < 25 %, levers ≥ 10 %) are kept.

| Bound class | Pattern across probes that says so | What contradicts it | Confirm with |
|---|---|---|---|
| **Fragment (ALU or texture)** | P ≫ N; f_flat ≥ 0.5; res60 ≥ 55 % cheaper (report step 2); kind savings shrink at res60; g_RD small | f_flat small while P is large (go to the next row); res60 < 25 % cheaper; kind savings the same in ms at both buffers | `aniso` / `terraindetail` ≥ 10 %: texture side; Streamline: fragment queue ≈ GPU active, arithmetic or texture unit busy; malioc cycles per shader |
| **Bandwidth (framebuffer or texture traffic)** | P large but f_flat small; f_cmp ≥ 0.1; Δ_MSAA at F0 ≥ 10 % of base (samples stored); ASTC not in use; `aniso` ≥ 10 % while f_flat is small | Δ_MSAA at F0 ≈ 0 **and** f_cmp ≈ 0 **and** `aniso` ≈ 0 with ASTC in use | Streamline external read/write bytes; memory-bus frequency in Perfetto if exposed |
| **Vertex / binning** | N ≥ 0.6 × T(base); res60 < 25 % cheaper; quarter scissor and flat save little; kind savings the same in ms at base and res60 and following the kind's triangles; `villagelod` ≥ 10 %; skipping the shadow pass ≥ 10 % | res60 ≥ 55 %; `villagelod` ≈ 0; the quadrants add up to about base + 3 × F0 (so N ≈ F0) | Streamline: non-fragment queue ≥ fragment queue, tiler active; RD cannot confirm alone (§1.3) |
| **Driver / CPU submission** | g_RD ≈ 1: removing rasterisation saves nothing; T(clear-only) ≪ T(RD); S ≈ JS time plus GPU-thread time; kind savings follow draw calls, not triangles; DevTools shows Main or the GPU thread busy through late frames | T(RD) ≈ F0; GPU thread idle; S far above the CPU time | DevTools Performance; Perfetto thread placement and CPU frequency; census GL-call counts per probe |
| **Compositor** | interval(clear-only) ≈ interval(base) while S(clear-only) ≪ S(base); HUD hidden or `hwlayer` off ≥ 10 % or fewer hitches; scene probes move S but not the interval | interval(clear-only) at the refresh period: the empty frame keeps up | Perfetto: the app RenderThread's DrawFrame, GPU completion, the SurfaceFlinger frame timeline; `dumpsys gfxinfo` |
| **Pacing** | The true cost (S or unpaced) sits just over the paced period; the report's model gets the 40.3–42.5 ms mean from 30–38 ms [MODEL]. At a 20 FPS pace the interval is a steady 50 ms, P95 ≈ 50, few late frames. The mean moves with the panel rate as the quantisation table predicts: 50, 44.4, 41.7 ms [MODEL] | Unpaced cost ≥ 50 ms (simply slow); at 20 FPS, P95 and worst still far above 50 ms, so the hitches have their own cause | the lab's printed Hz; Perfetto frame timeline |

**Reading order:**
1. The floors (one triangle, clear-only), on both instruments: is it the render, or the compositor and pacing?
2. Quadrants, flat and noise: pixel or non-pixel; shading or traffic.
3. RD and the kind switches at two buffers: geometry or submission.
4. The three shadow probes.
5. The MSAA reload pair.
6. The 20 FPS pace with a Perfetto trace, for the hitches.

The classes can coexist. A class counts only when its probe moves the frame on both instruments.

---

## 4. MSAA on the WebView's default framebuffer, on Mali

**What the page asks for.** `antialias: true` (`main.js:102` [read]). `preserveDrawingBuffer` is not set, so three's default (false) applies [read]. The browser owns the default framebuffer. How Chromium implements an antialiased one on this device is not visible from JS, and it varies with the Chromium version and backend [I]. It is either:
- an on-tile, implicit resolve (`EXT_multisampled_render_to_texture`, or Vulkan resolve attachments under ANGLE), or
- a multisample renderbuffer resolved by an explicit blit.

**What it is likely to cost.**
- **Arm's guidance** [V, Best Practices "Multisampling"]: 4× MSAA is cheap when the samples are resolved in tile memory and never written out. Arm recommends `EXT_multisampled_render_to_texture` and advises against resolving with `glBlitFramebuffer`.
- **Costs even on the good path** [I]:
  - (1) Depth/stencil tests and blending run per sample.
  - (2) **Edge fragments.** Under multisampling a primitive makes a fragment in every pixel where it covers at least one sample [V-spec rasterisation rule], so a pixel touched by several primitives is shaded several times. At 1.3–2.0 triangles per pixel [M] that is most dense pixels. MSAA multiplies the shading of exactly the geometry already under suspicion: the village, the foliage, distant terrain tiles. Without MSAA, a sub-pixel triangle that misses every pixel centre makes no fragment at all.
  - (3) More tile memory per pixel. Arm describes the tile buffer as fixed per core and the tile size as depending on bytes per pixel [V, general]. The G68's thresholds are not known to me.
- **The bad path** [I for the path; A for bytes]. If samples are stored and blitted, at 616 × 385 each frame moves:
  - 3.8 MB of colour samples written, plus 3.8 MB of depth/stencil if stored;
  - 3.8 MB read by the resolve, and 0.95 MB written.

  That is about 12 MB per frame against about 1 MB without MSAA. At 1027 × 642 it is about 34 MB per frame; at 30 FPS, about 0.4 and 1.0 GB/s. Whether that matters depends on the device's bandwidth headroom, which is not known here.

**Why a reload.**
- `antialias` is a context attribute fixed at creation [V-spec, WebGL].
- three r170 cannot swap the context under a live renderer. A lost and restored context keeps its attributes [I].
- Rebuilding in place would mean re-uploading textures whose data was freed after upload, the ASTC pack included [read].
- A reload is the only clean path, and it makes both arms fresh.

**What to read off it.**
- **Δ_MSAA at the one-triangle frame (S): the cost of the resolve path.**
  - About 0 means the resolve is implicit, on tile.
  - ≥ 10 % of the base frame means samples are stored or blitted [I]. The Stage 3 options are then: draw into a multisampled render target with implicit resolve (if the extension is present) plus one copy; or MSAA off with another antialiasing method. **The look of the antialiasing is the art director's call.**
- **Δ_MSAA at base and res60, per stop: the edge-fragment share.** If it is larger at the village and forest stops than at the beach, the cost is geometry density. The same LOD work that cuts vertex and binning cost would then cut it too.
- **Δ_MSAA with flat on.** If it shrinks sharply, the cost is the shading of edge fragments. If it stays, it is ZS, blending or storage.

---

## 5. Resident texture bytes by format, for the overlay

**Per texture, by type**
- **Compressed** (`CompressedTexture`, `CompressedArrayTexture`; the pack is LDR ASTC [read]).
  - Bytes = Σ over the uploaded levels of ⌈w/bx⌉ · ⌈h/by⌉ · 16 B · max(1, layers) [V-spec: every ASTC block is 128 bits].
  - The uploaded levels are `mipmaps` after `skip` [read, `gpuTexture`].
  - The level data is freed after upload [read]. Compute from the sizes with `mipChain` and `astcBytes` (`gpuTextures.js`, unit-tested), not from `data.byteLength`.
- **Uncompressed.**
  - Bytes = w · h · bytes per texel · layers or depth (× 6 for a cube) · mip factor.
  - Bytes per texel: RGBA8 and SRGB8_A8 4; RG8 2; R8 1; RGBA16F 8; RGBA32F 16; depth 24/8 4. Count RGB8 as 4, since drivers usually pad it [I].
  - Mip factor: the exact sum over `mipChain` when mips exist (generated with a mipmapped `minFilter`, or supplied). That is ≈ 4/3 for a square power of two [A].
- **Render targets.** The shadow map is 1024² RGBA8, 4 MiB, with Nearest filters [r170 read]. Its depth buffer is about 4 MiB [A; the type was not verified]. A multisampled target counts × samples.
- **Outside three: estimate and label separately.** This covers the drawing buffer (colour and depth, × 4 under MSAA, plus a resolve target, × 2–3 swap buffers [I]), the compositor's layer and window buffers (13.3 MB each [A]) and the HUD's raster tiles.

**Which textures.** Count only those three has uploaded: `renderer.properties.get(t).__webglTexture` is set. That is the same test `anisoTextures()` uses [read]. Find them by the same walk: material properties, `uniforms`, `userData.uniforms`, and the shared uniforms of the villages, props and cover. Add the shadow map. Run it on demand, at most once a second, never per frame.

**Overlay line.** `ASTC 6x6 x MB (n) · RGBA8 x MB (n; mips generated x) · half/float x · depth x · targets x · outside three ≈ x (est.) · ASTC ext yes/no · pack in use / fell back`. The pack can fall back to RGBA8 even where the extension exists: `worldTextures`' catch [read]. Show both facts.

**Validate in headless first.** The estimator should reproduce the report's 24.7 MB resident against 101.8 MB uncompressed [M COUNT] before it is trusted on the device.

**Limits of the estimate**
1. Allocation is not payload. Row and level alignment, tiled layouts, AFBC headers and page granularity all add to it [I].
2. The driver or ANGLE may expand formats: RGB8 to RGBA8, padded depth, emulated formats [I].
3. three cannot see whether ASTC is sampled natively or decoded by a translation layer. Native is expected on Mali [V], but not proven in this WebView [I].
4. CPU copies are not GPU residency. Examples are the ImageBitmaps three keeps and Chromium's transfer buffers [I]. The reverse also holds: freed pack data cannot be restored after a context loss [read].
5. Residency is not traffic. Bytes per frame depend on mip choice, anisotropy and cache hits: nine times smaller is not nine times less traffic [I].
6. Textures that were uploaded and not disposed count, even if they leaked across map changes. Textures never drawn do not count [I].
7. **Device cross-check:** `dumpsys meminfo <package>` (Graphics / GL mtrack lines), and Perfetto's per-process GPU memory counter. Each works only if the device's memtrack HAL or kernel driver provides it; that is unknown here [I].

---

## 6. What the probes cannot tell, and what external tools add

**What the probes cannot tell**
- **GPU clock and governor** [I]. The clock follows load. A probe that removes work can let the governor drop the clock, so the frame shrinks less than the work did and savings under-read. Under a 30 FPS pace the GPU may already run below its top clock. The memory bus scales the same way, which matters if the frame is bandwidth-bound.
- **Thermal** [I]. Android's thermal status is coarse, and throttling can begin before it changes. Use cool starts, A B B A order, and run 2 against run 1 (report §14.5 step 8).
- **CPU placement** [I]: which cores, at which clocks, run the JS thread, the GPU thread and the RenderThread.
- **Other load** [I]: system services, other apps, and Samsung's game and performance profiles (Game Booster, the Game Optimizing Service). Whether they class this app as a game is unknown.
- **Which unit is saturated.** A probe is a removal experiment. It shows what the frame needs, not which unit is busy. Overlapping queues hide savings.
- **The driver's choices:** the MSAA path, AFBC and TE use, whether RD skips geometry, the tile size.

**External tools.** The app is debuggable and WebContents debugging is on [read: manifest, `MainActivity`].

- **Chrome remote debugging.**
  - Adds: the Performance panel (Main, GPU thread, Compositor and Raster tracks, Frames), Stage 0's `performance.mark`/`measure`, GC and long tasks. This is the evidence for the driver/CPU and compositor rows.
  - Limits: as in report §14.7. The GPU track shows command decoding and driver waits, not shader-core time.
- **Perfetto system trace.**
  - Adds: scheduling and CPU frequency for every thread (the WebView's threads, the app's RenderThread, SurfaceFlinger), the frame timeline (which frames were late and why), and thermal. Adds GPU frequency if the kernel emits `power/gpu_frequency`, and per-process GPU memory if implemented.
  - Limits: render stages and GPU counters need a vendor producer in the driver [V, Perfetto GPU data-source docs]. That is unknown on this build.
- **Android GPU Inspector.**
  - Adds: the System Profiler, which is Perfetto plus GPU counters and render stages, on devices whose driver supports it [V, AGI docs, supported-device list].
  - Limits: the Frame Profiler is Vulkan only [V], so for WebGL in a WebView the System Profiler is the most to expect. Whether the Tab S9 FE is on the list was not checked.
- **Arm Performance Studio: Streamline with `gatord`.**
  - Adds: Mali hardware counters for a debuggable app without root [V, Arm docs]. These include GPU active cycles, non-fragment against fragment queue activity, tiler activity, external read/write bytes, shader-core use by unit (arithmetic, load/store, varying, texture) and early ZS / FPK / late ZS counts.
  - **This is the only instrument that measures the cost classes this note has to infer.** With it, the cost-class probes become cross-checks.
  - Limits: on a non-rooted Samsung production build the counter set may be limited [M, AGENT: report §14.7].
- **Arm Performance Studio: Mali Offline Compiler (`malioc`).**
  - Adds: static cycle estimates per final shader for Mali-G68 (arithmetic, load/store, varying, texture), register use, and properties such as discard and late ZS [V, Arm docs]. **It needs no device**, so it belongs in Stage 1b.
  - How: extract the 91 programs' final GLSL in headless Chromium and run each one. That gives each material's cost per fragment, shows which materials defeat early ZS, and checks that the flat twins really shed their work.
- **Android shell.** `dumpsys gfxinfo <pkg> framestats`, `dumpsys SurfaceFlinger`, `dumpsys meminfo`, `dumpsys thermalservice` [I: standard tools; their fields vary by device].

---

## 7. Open checks before the code is written

**Not verified in r170 or in the project.** Each needs checking:
- `WebGLState.enable`/`disable` for `RASTERIZER_DISCARD`.
- The units and rounding of `setScissor`, and whether `setRenderTarget(null)` restores the renderer's box.
- Which parameters force a recompile: `shadowMap.enabled`, `castShadow`, `receiveShadow`.
- Whether three uploads only active uniforms.
- Where skeletons are updated.
- The `gl_FragColor` define.
- The PCF-soft tap count (16 per the report).
- The shadow target's depth type.
- Whether r170 uses `invalidateFramebuffer`.
- The `onBeforeCompile` bodies of `terrainMaterial.js:970`, `village.js:316`, `structures.js` and `groundCover.js:168`.
- Any material `onBeforeRender` in the game.

**Coordination.** Flat override, shadow pass only, main-pass RD and the main-only and shadow-only hides all hook the same `shadowMap.render` wrapper (`main.js:111–121`). The engine-programmer owns that seam and should give the probes one ordered post-shadow hook, not five patches.
