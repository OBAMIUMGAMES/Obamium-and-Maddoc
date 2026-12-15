# Frame loop, timing and quality control

# Frame loop, timing and quality control: audit (read-only)

**Scope.** This covers the rAF loop and timestep, pause/menu/background behaviour, the PERF overlay, the Mata Nui adaptive quality (Q), renderer creation, camera far plane and fog, day/night cost, and the Android host.

**Method.** I read the source and three r170 only. I ran nothing on a device, and every number below that would need a device is marked as such.

**Short answers to the five questions:**
- **Is the frame rate capped?** No. The loop runs once per vsync.
- **Is gameplay decoupled from the render rate?** No. There is one variable step per frame, clamped to 50 ms.
- **Would a 30/40 FPS cap change gameplay?** Real-time speed stays correct and attack windows are not skipped. But jump apex, ragdoll damping, hit-stop length, VS shake and lock-on scan rate all shift.
- **What happens while paused?** The world simulation stops, but the full scene, including the shadow pass, is still rendered at the full display rate.
- **Is there thermal or battery awareness?** None.

---

## 1. Files and roles

| File | Role in this subsystem |
|---|---|
| `src/js/main.js` | Builds the renderer, camera and resize logic (91-106), the PMREM environments (180-205) and the reflection sync (214-232). Holds the shader warm-up (536-596), pause and back-button handling (980-1013), the perf overlay toggle (1471-1475), and world-map open (1505-1515). Loads and enters Mata Nui (1581-1690), runs recovery (1740-1770) and `stepWorld` (1758-1783). The loop itself is `stepGame` (1925-2123), `stepMode` (2126-2137), `frame` (2139-2149) and `renderFrame` (2151-2160). Also contains the test harness `step(frames, inp, fps=60)` (2357-2369). |
| `src/js/perfOverlay.js` | `PerfMeter`, built from rAF intervals over 500 ms windows with a 3 s worst value (14-43). Also `drew()` reading `renderer.info` (72), `tick()` (74-83), and the stored on/off choice `bib.perf` (85). |
| `src/js/world/matanui.js` | The island's per-frame `update` (165-215). Q state `{q:1, ms:16.7}` (122-124), `frameTime` feeding Q (241), `beforeRender` (245), and fog and background setup (236). |
| `src/js/world/groundCoverData.js` | `adaptQuality`, the Q controller (190-208). |
| `src/js/world/groundCover.js` | What Q scales: patch plan (337-357), fern bands (357-383), dirty refill (389-404), shader fade (30-80), and view (409-416). |
| `src/js/world/terrainMaterial.js` | The terrain detail branch scaled by Q via `uDetail` (340-410, 679, 706-716). |
| `src/js/world/atmosphere.js` | Sky shader (24-76) and sky mesh (168-172), the fog object (174), lights and the sun shadow (175-185), `apply` (199-234) and `update` (267-286). |
| `src/js/world/daynight.js` | The 48-minute clock: `place()` (125-141) and `update()` (154-166), which saves every 10 s. |
| `src/js/world/nightGrade.js` | GLSL grade injected into tone mapping for every material (210-241), plus `setGrade` (250-260). |
| `src/js/world/horizon.js` | Horizon-occlusion GLSL with 2 array fetches per lit fragment (23-33), the texture (66-74) and CPU lookups (102-116). |
| `src/js/fireFx.js` | A PointLight that is always in the scene (81-84), driven only during eruptions (158-173). |
| `src/js/fighters.js`, `src/js/ragdoll.js`, `src/js/vsMode.js`, `src/js/input.js` | The places where gameplay depends on dt or on frame count (fighters 127-155; ragdoll 188-196; vsMode 663-671, 692, 763; input 139-149). |
| `src/js/worldMap.js` | The 2D map canvas, redrawn every rAF while open (293-298, 438). |
| `src/style.css`, `src/index.html` | Pause overlay and world-map screens (style.css 594, 868), infinite CSS animations (451-461, 122, 128, 264, 329, 506), and the pause markup (index.html 324-334). |
| `android/src/com/obamium/toaku/MainActivity.java` | WebView host: window flags (24-25), WebView settings (31-37), hardware layer (38), lifecycle (59-75). |
| `android/AndroidManifest.xml` | minSdk 24, targetSdk 33, GLES 2 feature, no `appCategory`, not debuggable. |
| `src/js/config.js` | `CONFIG.matanui.quality` (887), `.clip` (790), `.terrain` (835), `.cover` (870-871), `.atmosphere` (914-921), `.daynight` (950-951), `.props` (1011, 1037, 1042), feel (1499-1503), camera (1506). |
| `tools/matanui/budget.cjs` | Budget tool. Its shadow-pass delta (75-95) is wrong under r170; see defect 8. |
| `tests/unit/world/ground-cover.test.mjs` | `adaptQuality` tests (158-185). |
| `node_modules/three` 0.170.0 | Render order (WebGLRenderer.js 1148, 1218, 1224), shadow map (WebGLShadowMap.js 24, 66, 142), shadow sampling (shadowmap_pars_fragment.glsl.js 76-79, 154ff), PMREM size (PMREMGenerator.js 106/115, 266-273). |

---

## 2. How it works

### At load and on entering the world
1. **Renderer.** Created as `new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })` (main.js:91). Precision is default (highp), and alpha and stencil are defaults.
   - Pixel ratio `min(devicePixelRatio, 1.5)` (main.js:92).
   - `shadowMap.enabled`, `PCFSoftShadowMap` (main.js:93-94).
   - `ACESFilmicToneMapping`, exposure 1.05 (main.js:95-96).
   - `installNightGrade()` (main.js:97).
   - None of these are in CONFIG.
2. **Camera.** `PerspectiveCamera(58, 1, 0.1, 1400)` (main.js:99); fov switches to 70 when aspect < 1.2 (main.js:100-106). `setMap` applies `map.clip`; the island uses near 0.4, far 9500 (main.js:256-266, config.js:790).
3. **Size on the S24.** The CSS viewport is 780x360 at dpr 3. The 1.5 cap gives a 1170x540 drawing buffer, a quarter of native pixels. Chrome's compositor upscales it 2x to 2340x1080.
4. **PMREM.** One environment per palette (main.js:180-205). Each `fromScene` at size 256 is a 768x1024 RGBA16F target, about 6.3 MB (PMREMGenerator.js:106/115, 266-273).
5. **Shader warm-up.** `warmShaders()` compiles every map's materials plus the two-pass transparent variants, and does one real render so the shadow-depth programs exist (main.js:536-596). The fire PointLight stays in the scene permanently so that the light count never changes and nothing recompiles (fireFx.js:81-84).
6. **`loadMataNui`.** Runs from main.js:1581-1610. `smallGpu = maxTextureSize < 4096 || deviceMemory <= 4` (main.js:1593) only picks the rock texture size.
7. **`enterWorld`.** Runs from main.js:1661-1690:
   - `newGame` sets `G.mode='playing'` and runs `map.prepare` synchronously, which calls `update(0, …, snap=true)` with an effectively unlimited tile budget (matanui.js:334).
   - Then `renderer.compile` (1678), `stepGame(0)` (1679) and `renderFrame()`.
   - Then `await nextFrame()`.

### Every frame (main.js:2139-2149)
```js
function frame(now) {
  requestAnimationFrame(frame);
  if (window.__game && window.__game.manual) return;
  perf.tick(now);
  const raw = clock.getDelta(), dt = Math.min(raw, 1 / 20);
  const inp = input.poll();
  if (G.mode === 'title' || G.mode === 'loading') { input.consume(); return; }
  if (G.map && G.map.frameTime) G.map.frameTime(raw);
  stepMode(dt, inp);
  renderFrame();
  input.consume();
}
```
- **Pacing.** rAF only. There is no fixed step, no accumulator and no frame-skip. One simulation step and one render happen per display vsync.
- **The clamp.** `dt` is clamped to 50 ms. Below 20 FPS the game runs in slow motion: each 100 ms hitch at the Naho meadow loses 50 ms of game time.
- **Q gets the unclamped time.** `frameTime(raw)` feeds Q the raw interval (matanui.js:241).
- **`stepMode`** (main.js:2126-2137) dispatches vs / select / location / intro / `stepGame`. `stepGame` returns at once unless `G.mode==='playing'` (main.js:1926). In playing mode it applies hit-stop (`G.hitStop -= dt; dt *= 0.05`, 1928) and then:
  - fighters and AI;
  - body separation (1997);
  - camera follow `lerp(min(1, dt*followLerp + 0.02))` (2093);
  - shake decay (2109);
  - `G.map.update(dt, p.pos)` (2117);
  - `fx`, `fire`, `elements` updates (2118-2120);
  - `stepWorld` (2121);
  - `updateHud` (2122).
- **`renderFrame`** (main.js:2151-2160) runs whatever the mode:
  - `map.beforeRender(camera)`, i.e. `props.view` and `cover.view` (matanui.js:245);
  - `syncReflections`;
  - `renderer.render(scene, camera)`;
  - `perf.drew()`;
  - `ultimates.postRender` only while an ultimate is active.
- **Inside `renderer.render` (r170):**
  - `scene.updateMatrixWorld()` walks the whole graph (WebGLRenderer.js:1148; Object3D.js:586-616).
  - Then light and object projection and culling.
  - Then `shadowMap.render` (WebGLRenderer.js:1218), which runs before `info.reset()` (WebGLRenderer.js:1224).
  - Then the main pass. `shadowMap.autoUpdate` is true by default (WebGLShadowMap.js:66), and nothing in `src/` sets it false, so the shadow map is redrawn every frame.

### Mata Nui `update()` (matanui.js:165-215, every playing frame)
1. `day.update`, which calls `place()` every frame and saves to localStorage every 10 s (daynight.js:125-166).
2. `horizon.setLight`.
3. `tiles.update(focus, cfg.terrain.budgetMs)`.
4. `regionWeights`, `horizon.visAt`, `caveAt`.
5. `atmosphere.update`: blend, eases, `apply`, shadow target snapping, sun position (atmosphere.js:267-286).
6. The deep-cave visibility toggle.
7. `setGrade`, `reflect`, `uSunComp`.
8. `water.update`, `props.update`.
9. `cover.update(…, quality.q)` (199).
10. `uDetail` scaled by Q (200-205).
11. `structures.update`.
12. Safe-point and place lookups every 0.4 s (209-214).

### Adaptive quality (groundCoverData.js:190-208; config.js:887)
```js
quality: { window: 2.5, slow: 33.3, fast: 18.5, down: 0.06, up: 0.03, min: 0.55, detail: 0.7 }
```
- **Smoothing.** An exponential moving average of frame time, with time constant `window` = 2.5 s. Each sample is capped at 250 ms, and the blend factor is `min(1, dt/window)`.
- **Rules:**
  - EMA > 33.3 ms: Q falls by 0.06 per second.
  - EMA < 18.5 ms: Q rises by 0.03 per second.
  - Between the two: Q holds.
  - Floor: 0.55.
- **What Q scales (only these two):**
  - The ground cover's reach: patch planning, the drop distance with hysteresis keep 1.3, fern level bands, and the shader fade (groundCover.js:30-80, 337-383). A refill and buffer upload happen when Q moves by more than 0.02 (389-404).
  - The terrain detail distance: `uDetail.x/y` [100, 170] times `k = 1-(1-detail)(1-q)/(1-min)`, which reaches [70, 119] at Q = 0.55 (matanui.js:200-205).
- **What Q does not touch:** resolution, MSAA, shadows, props rings, water, villages, far plane or frame rate.

### Pause, menus and background
- **`pause(on)`** (main.js:980-985). VS mode delegates to `vsMode.pause`. Otherwise it acts only in playing or paused: it calls `saveJourney`, sets `G.mode='paused'`, and calls `setScreen('pause')`.
- **Hooks.** `window.__pauseGame = () => pause(true)` (1003); `__backPressed` (1005-1013).
- **World map.** `openMap` sets `G.mode='paused'` and shows the opaque `#world-map` (main.js:1505-1515; style.css:868). Its 2D canvas `loop()` redraws every rAF while open (worldMap.js:293-298).
- **Android `onPause`** runs `evaluateJavascript("window.__pauseGame && window.__pauseGame()")` and then `webView.onPause()` (MainActivity.java:59-64). There is no `pauseTimers()`. `onResume` only calls `webView.onResume()` and tells the page nothing (66-70).
- **Audio.** The AudioContext is created or resumed in `unlock` (audio.js:13-14) and is never suspended anywhere.
- **Visibility.** There is no `visibilitychange` handler.

---

## 3. Per-frame CPU work

### Always, in every mode except title and loading
1. `perf.tick`, `clock.getDelta`, `input.poll` (main.js:2142-2145).
2. `G.map.frameTime(raw)`, which runs `adaptQuality`. This happens even while paused or with the world map open (main.js:2147).
3. `renderFrame()` (main.js:2151-2160):
   - **`props.view(camera)`** (props.js:1140-1160) and **`cover.view`** (groundCover.js:409-416): per-frame view refills.
   - **`syncReflections`** allocates a `tpls` array every frame (main.js:216). It writes `envMapIntensity` only when k changes by 0.005 or more.
   - **`renderer.render`**:
     - It walks the whole scene graph for world matrices (Object3D.js:586-616, called from WebGLRenderer.js:1148). Static modules set `matrixAutoUpdate=false` (glatorian x3, atmosphere, groundCover x2, props x2, structures, terrainTiles, water), which skips `updateMatrix`, but every node is still visited.
     - It culls every visible object against the frustum and sorts the render lists.
     - The shadow pass does its own caster culling and draws (WebGLShadowMap).
     - The overlay reports 199-243 main-pass draw calls (owner data); the shadow-pass calls come on top.
4. **CSS.** On the pause screen, the RESUME `.cta` has infinite `cta-glow`/`cta-shine`. Shine animates `left`, which means layout and paint every frame (style.css:451-461). Other infinite shimmers animate `background-position`, which repaints (style.css:122, 128, 264, 329, 506; keyframes 132).

### Additionally while playing on the island (main.js:1925-2123, matanui.js:165-215)
- **Fighters.** Physics (fighters.js:127-155), AI, ragdoll Verlet with 2 substeps (ragdoll.js:188-196), and the animation mixer.
- **Body separation.** Allocates an array every frame (main.js:1997).
- **HUD.** `updateHud` with cached DOM writes (main.js:771-810), and the lock-on scan every 15 frames (main.js:804).
- **`stepWorld`.** Formats `day.clock()` as a string every frame (main.js:1781).
- **Day/night.** `day.update` and `place()` every frame: sun and moon trigonometry, an 11-key lookup, `phaseAt` (daynight.js:125-166). Cheap.
- **Atmosphere.** `atmosphere.update` and `apply`: colour `setRGB` with sRGB conversion, fog far, shadow camera snapping (atmosphere.js:199-234, 267-286). Cheap.
- **Terrain tiles** (terrainTiles.js:278-327):
  - visits the whole quadtree;
  - builds tiles under a 3 ms `performance.now` budget, always at least one;
  - hides every tile mesh and then shows the ones in use;
  - `drawnLevels` may set `levelTexture.needsUpdate`;
  - frees tiles every 30 frames.
- **Ground cover.** `cover.update` runs `patchPlan` (groundCover.js:337-357). A fern refill and upload happen when Q moves by more than 0.02 (389-404). Build budget 1.2 ms (config.js:871).
- **Props.** `props.update`: the solids step (budget 1.5 ms, config.js:1042) and the ring builds (budget 3 ms, config.js:1037) (props.js:1096-1137).
- **Others.** `water.update` (water.js:701-714) and `structures.update` (structures.js:350): uniforms and snapping.
- **Streaming total.** The budgets add up to 3 + 3 + 1.5 + 1.2 = **8.7 ms per frame**, before fighters, culling and draw submission. Each system builds at least one item even when over budget. In three, a new geometry's GPU buffers are created on its first render, so the upload cost lands inside `renderer.render`, outside these timers. That is inferred from three's lazy upload, not measured.
- **Rule violation.** AGENTS.md's "no allocations in the frame loop" is broken at main.js:216, 1997 and 1781.

### While paused, on the world map, or on game over
- `stepGame` returns early (main.js:1926), so the world `update` above stops.
- Everything in "Always" still runs, including the full `renderer.render`.
- With the world map open, the 2D map canvas is also redrawn every rAF (worldMap.js:293-298).

---

## 4. Per-frame GPU work

### Passes on the island (no post-processing)
1. **Shadow pass, every frame.**
   - Target: a 1024² RGBA8 `WebGLRenderTarget` with NearestFilter (WebGLShadowMap.js:142) plus a depth buffer.
   - Casters write packed depth through the RGBA depth-packing material (WebGLShadowMap.js:24). Props use a `customDepthMaterial` (props.js:525, 594); if it alpha-tests, that means `discard` in the shadow pass.
   - Caster selection: props are aimed along the light (props.js:541-550); structures cast at level 0 when lit (structures.js:328-329).
   - Ortho camera: ±30 m (`half`), near 1, far 240 m (`distance*2`) (atmosphere.js:177-185; config.js:921).
   - **Not counted by the PERF overlay** (see defect 8).
2. **Main pass.**
   - Target: the default framebuffer at 1170x540 with `antialias:true`, normally 4x MSAA.
   - **Per lit fragment** (terrain Lambert, props Lambert, structures, fighters' Standard):
     - **Shadow (PCFSoft):** 16 `texture2DCompare`, each an RGBA8 fetch plus `unpackRGBAToDepth`, with no hardware compare (shadowmap_pars_fragment.glsl.js:76-79, 154ff). This runs only inside the shadow frustum, but with a third-person camera that is most of the lower half of the screen.
     - **Point light:** a loop for one PointLight at intensity 0. It still counts in `NUM_POINT_LIGHTS`, `RE_Direct` runs unconditionally, and `getDistanceAttenuation` uses `pow` (fireFx.js:81-82; three lights_fragment_begin; lights_pars_begin 56-67, 120-121).
     - **Horizon:** 2 `texture(tSky)` array fetches (horizon.js:23-33).
     - **Fog:** linear.
     - **Tone mapping and grade:** ACES plus the night grade, a dot, smoothstep and mix, run even at grade 0 (nightGrade.js:210-224).
   - **Terrain, inside the detail distance:** up to 5 `mnLayer` reads, each 2 samples with patch anti-tiling, plus 2 medium reads (terrainMaterial.js:340-410). A near-terrain fragment can therefore approach about 30 texture reads.
   - **Ground cover:** cards are collapsed 4 m under the ground past `reach*q`, but their vertices are still processed and the draw calls remain. The vertex shader samples the shadow map at each plant's foot (groundCover.js:30-80), even though `castShadow` and `receiveShadow` are false.
   - **Sky:**
     - Drawn at the far plane via `xyww`, with `depthWrite false`, `renderOrder 900`, and frustum culling off (atmosphere.js:24-76, 168-172).
     - Sorted last among opaques, so early-z rejects covered pixels.
     - Visible sky pixels cost 2 noise fetches for clouds (when `d.y > 0.015`), star hashes (when stars > 0), twilight, sun disc and moon.
3. **Cinematics only.** `ultimates.postRender` adds passes (main.js:2151-2160).
4. **Chrome compositor.** Upscales the 1170x540 canvas 2x to 2340x1080 and composites it with the DOM HUD.
5. **Android.** `webView.setLayerType(LAYER_TYPE_HARDWARE)` (MainActivity.java:38) probably makes the WebView render into an offscreen layer that is then drawn again: one extra full-screen 2340x1080 read and write per frame. This is likely but unmeasured.

### Blending, discard and overdraw
- Alpha-tested foliage and grass cards, transparent water and the HUD are the overdraw sources (their own subsystem audits apply).
- What matters for this subsystem: every pixel those layers touch also pays the per-fragment lighting stack above (shadow taps, point light, horizon, grade).
- Each transparent layer repeats fog and tone mapping.

---

## 5. Memory (this subsystem's allocations; estimates)

| Item | Size | Source |
|---|---|---|
| MSAA default framebuffer (4x colour + 4x depth/stencil at 1170x540) | ~20 MB if not resolved on-tile | main.js:91-92 |
| Resolved drawing buffer + depth | ~5 MB | main.js:92 |
| Android hardware layer (2340x1080 RGBA8) | ~10 MB | MainActivity.java:38 |
| Shadow map: 1024² RGBA8 colour + depth | ~4 MB + ~4 MB | config.js:921; WebGLShadowMap.js:142 |
| PMREM environments: 3 palettes x 768x1024 RGBA16F | ~18.9 MB | main.js:180-205; PMREMGenerator.js:266-273 |
| Horizon array texture: 513x785x2 RGBA8 + mips | ~4.3 MB | horizon.js:66-74 |
| Sky noise: 128² RGBA + mips | ~87 KB | atmosphere.js:153-156 |

- **PMREM.** All three palette environments are kept although the island uses one at a time. Freeing unused ones is about 12.6 MB.
- **MSAA.** Whether the MSAA cost is real depends on how Chromium implements it on this GPU. See open questions.

---

## 6. Existing optimizations and knobs

### Knobs in CONFIG
| CONFIG path | Value | Effect |
|---|---|---|
| `CONFIG.matanui.quality` (config.js:887) | `{window 2.5, slow 33.3, fast 18.5, down 0.06, up 0.03, min 0.55, detail 0.7}`; `null` fixes Q at full (comment 880-886) | Q controller |
| `CONFIG.matanui.clip` (config.js:790) | near 0.4, far 9500 | Camera planes on the island |
| `CONFIG.matanui.terrain` (config.js:835) | `budgetMs 3`, `split [1140, 510, 195]`, `anisotropy 8`, `far [150, 320]`, `look.detail [100, 170]` | Tile streaming and LOD |
| `CONFIG.matanui.cover.buildMs` (config.js:871) | 1.2 | Cover build budget |
| `CONFIG.matanui.props.fade.buildMs` (config.js:1037) | 3 | Props ring build budget |
| `CONFIG.matanui.props.solid.ms` (config.js:1042) | 1.5 | Props solids budget |
| `CONFIG.matanui.atmosphere` (config.js:914-920) | `ease 0.6`, `shadeFloor 0.3`, `fogReach 2.0`, underground `fogFar 300` | Fog full at `fogReach/density` |
| `CONFIG.matanui.atmosphere.regions` densities | sea .00023, ta .00046, ga .00021, po .00032, le .00049, ko .00051, onu .00038 | Per-region fog |
| `CONFIG.matanui.atmosphere.shadow` (config.js:921) | `size 1024`, `half 30`, `distance 120`, `bias -0.0006`, `normalBias 0.04` | Sun shadow |
| `CONFIG.matanui.daynight` (config.js:950-951) | `dayMinutes 48`, `startHour 14.8`, `saveEvery 10`; hour keys include a fog multiplier of about 0.95-1.3 | Day/night |
| Feel / camera (config.js:1499-1506) | `hitStop 0.05`, `hitStopHeavy 0.11`, `followLerp 6` | Combat feel, camera |
| Ragdoll (config.js:120 / 502) | damping 0.99 / 0.985, substeps 2 | Ragdoll |

### Hardcoded, not in CONFIG
- `antialias:true`, `powerPreference`, pixel-ratio cap 1.5, `PCFSoftShadowMap`, ACES, exposure 1.05, fov 58/70, default camera far 1400 (main.js:91-106).
- The dt clamp of 1/20 (main.js:2144).
- The lock-on scan every 15 frames (main.js:804).
- The `smallGpu` rule (main.js:1593).
- The VS shake decay of 1/60*2.5 per frame (vsMode.js:763).

### Existing optimizations
- Pixel-ratio cap of 1.5, so a quarter of native pixels on the S24 (main.js:92).
- Shader warm-up per map (main.js:536-596), plus the fire light kept permanently to avoid recompiles (fireFx.js:84).
- HUD DOM-write cache (main.js:771-810).
- The reflection write threshold (main.js:214-232).
- The shadow camera snapped to world texels for stability (atmosphere.js:267-286).
- Static matrices (`matrixAutoUpdate=false`) in 11 places.
- Time-budgeted streaming in tiles, props and cover.
- Shader-side Q fade, so nothing pops (groundCover.js:30-80).
- Place lookups every 0.4 s (matanui.js:209-214); day saves every 10 s (daynight.js:154-166).
- Rock texture size chosen by `smallGpu` (main.js:1593).
- The PERF overlay costs nothing while off (perfOverlay.js:85).
- The test harness already takes an `fps` argument (main.js:2357-2369), although every check runs at 60 (AGENTS.md:39).

---

## 7. Suspected bottlenecks and defects, ranked by impact on a mobile GPU and on heat

### 1. No frame-rate policy and no thermal or battery awareness (highest impact on heat)
**Evidence**
- The loop renders once per rAF with no skip or pacing (main.js:2139-2149).
- MainActivity requests no refresh rate (no `preferredRefreshRate` or `Surface.setFrameRate`), registers no thermal listener (`PowerManager.getCurrentThermalStatus` / `getThermalHeadroom`), has no JS bridge (`addJavascriptInterface`), and does not mark the app as a game (MainActivity.java:24-41; AndroidManifest has no `appCategory`).
- In JS there is no `navigator.getBattery` and no `visibilitychange` handler. `deviceMemory` only selects the rock texture size (main.js:1593).
- The owner's steady 16.7 ms readings mean 60 Hz vsync. If the WebView ever runs at 120 Hz, the game will try to render 120 FPS.
- The phone gets hot even at places with headroom (Lake of Fire, 60 FPS): it renders every vsync whether or not 60 is needed.

**Fix**
- Add a performance manager with modes 30, 40 and 60:
  - Pace in rAF by accumulating time and skipping both simulation and render until the target interval minus half a vsync has passed.
  - Pin the display mode from Java: `WindowManager.LayoutParams.preferredRefreshRate` / `preferredDisplayModeId`, or `Surface.setFrameRate` on API 30+.
  - **40 FPS only paces evenly on a 120 Hz mode** (every 3rd vsync). On 60 Hz it alternates 16.7/33.3 ms and judders. So 40 must request 120 Hz, and 30 should request 60 Hz.
- Add a Java thermal bridge: `PowerManager.addThermalStatusListener` (API 29+) and `getThermalHeadroom` (API 30+). Forward them with `evaluateJavascript("window.__thermal(n)")` and step the mode down under thermal pressure.
- Make Q's thresholds follow the chosen mode (see defect 4).

### 2. Full-cost rendering while paused, on the world map and on game over, with the screen kept on
**Evidence**
- `stepGame` returns early (main.js:1926), but `renderFrame()` runs unconditionally (main.js:2148, 2151-2160). Every paused frame redraws the shadow pass and about 450k main-pass triangles of an identical image at the display rate.
- The pause overlay is translucent (style.css:594), so one frame is needed, not 60 a second.
- The world map is opaque (style.css:868), yet the 3D scene is still rendered underneath, and its 2D canvas redraws every rAF (worldMap.js:293-298).
- The RESUME button's `cta-shine` animates `left`, which means layout and paint every frame (style.css:451-461).
- `FLAG_KEEP_SCREEN_ON` (MainActivity.java:24-25) means a player who leaves the game on the pause menu keeps the GPU at full load indefinitely.

**Fix**
- Render one frame on entering pause, then skip `renderFrame` while `G.mode` is paused or over and nothing has changed (camera, resize, `__game` capture).
- With the world map open, skip 3D rendering entirely, and redraw the map canvas only on input or a 1-4 Hz tick for the player marker.
- Replace the `left` animation with `transform`, and stop infinite animations when off screen.
- Optionally clear `FLAG_KEEP_SCREEN_ON` while paused.
- Expected result: close to zero GPU work on menus. Measure with the PERF overlay showing frames per second, plus `dumpsys gfxinfo`.

### 3. Shadow map redrawn every frame, sampled 16 times per lit fragment from a packed RGBA8 target
**Evidence**
- `autoUpdate` is true by default (WebGLShadowMap.js:66) and is never set false in `src/`.
- PCFSoft does 16 `texture2DCompare` calls, each a fetch plus an unpack, with no hardware comparison (shadowmap_pars_fragment.glsl.js:76-79, 154ff).
- The colour target is RGBA8 with NearestFilter (WebGLShadowMap.js:142).
- Props casters may `discard` in the shadow pass (props.js:525, 594).
- The cover vertex shader also samples the shadow map (groundCover.js:30-80).
- The sun moves slowly (48-minute day; daynight.js:154-166), and the shadow box is snapped to texels (atmosphere.js:267-286). So most frames' static-caster shadows are identical to the previous frame's.

**Fix**
- A/B, in order:
  - `PCFShadowMap` or `BasicShadowMap`, or a custom 4-tap chunk.
  - Set `shadowMap.autoUpdate=false` and set `needsUpdate` only when the snapped shadow box moves, the sun moves past a threshold, or a dynamic caster moves. Alternatively update every second frame.
  - Draw the fighters' contact with a blob or a separate small dynamic map so static casters can be cached.
  - A smaller `size` (768) or `half` (24) under low modes.
- How to measure: a frame-time A/B at the Naho meadow with `__game.renderer.shadowMap.autoUpdate=false`, and with the shadow type switched (requires a debuggable build; see open questions).

### 4. The adaptive-quality controller misfires, and controls the wrong costs
**Evidence**
- `down*dt` uses the uncapped `raw` dt, and the sample is capped only at 250 ms (groundCoverData.js:190-208; main.js:2147).
- From a steady 60 FPS, any single frame of about 0.212 s or more pushes the EMA over 33.3 ms. That contradicts the config comment "A single long frame changes nothing" (config.js:885-886):

| Single frame | EMA after it | Q lost | Notes |
|---|---|---|---|
| 1 s | 110 ms | ~0.32 | 0.06 at once, then about 0.26 over 4.3 s while the EMA decays; it then holds until the EMA drops below 18.5 ms about 9.9 s after the hitch, then takes about 10.7 s to climb back |
| about 2 s or more | — | to the floor (0.55) | |
| floor case | — | — | recovery takes about 12 s of EMA decay plus 15 s of climbing, so about 27 s at reduced detail |

- **Triggers:**
  - Return from Android background: rAF stops, and the first frame's `raw` equals the whole background time.
  - `enterWorld`: the synchronous `prepare`, `compile`, `stepGame` and `render` block is fed as one frame (main.js:1676-1690).
  - `recoverInWorld` and teleports (`map.prepare`, main.js:1740-1770).
  - Desktop tab switches.
- `frameTime` is fed while paused and with the world map open (main.js:2147).
- **Dead band.** Between 18.5 and 33.3 ms (30-54 FPS) it never acts. A steady 30 FPS (33.33 ms) sits just over 33.3, so it slowly floors Q.
- **No relief at Naho.** At the Naho meadow (29.4 ms mean, 100 ms worst), Q went to 55% while triangles stayed at 463k (owner data). Q scales only cover reach and terrain detail distance (matanui.js:199-205), not the dominant costs. It can never recover there, because frames never get under 18.5 ms.
- **Tests.** The unit test covers a 200 ms hitch, 25 FPS and 45 FPS only (ground-cover.test.mjs:158-185).
- **Doc drift.** AGENTS.md states the thresholds as 16.67-33.33 ms; the config has 18.5/33.3.

**Fix**
- Ignore samples over about 100-250 ms entirely: do not step Q on them, and clamp the dt used by `down`.
- Reset the EMA and Q-step timers after `prepare`, `enterWorld`, resume and teleport.
- Do not feed Q outside playing mode.
- Express `slow` and `fast` relative to the target frame interval of the mode in use (for example, slow above 1.15x the target and fast below 0.9x).
- Give Q real levers, in order of cost on a mobile GPU: pixel ratio (1.5 to 1.2 to 1.0), shadow taps, size or update rate, props ring distances, terrain detail layer count, and finally the frame-rate mode.
- Add tests for a background return (`raw` 30 s), world entry (`raw` 1.5 s) and steady 30 and 40 FPS.

### 5. An idle PointLight is evaluated in every lit fragment on the island
**Evidence**
- `new THREE.PointLight(0xff7a2a, 0, 70, 1.4); scene.add(light)` is always in the scene (fireFx.js:81-84) and is driven only during eruptions (158-173).
- r170 collects visible lights regardless of intensity (WebGLRenderer.js:1323-1345), and `RE_Direct` plus `pow` attenuation run per fragment for every Lambert and Standard material: terrain, props, structures, fighters.

**Fix**
- On the island, keep the light out of the scene (or `visible=false`) before `warmShaders` compiles the island's programs, so they are compiled with `NUM_POINT_LIGHTS=0`. Add it back only for maps that erupt.
- The recompile risk that fireFx.js:84 guards against is then confined to map changes, which already compile.
- How to measure: an A/B of frame time at the Naho meadow and the Ta-Wahi beach.

### 6. `setLayerType(LAYER_TYPE_HARDWARE)` on the WebView
**Evidence**
- MainActivity.java:38. A hardware layer on a full-screen WebView generally forces an offscreen render target plus an extra composite of 2340x1080 per frame: about 10 MB of memory, and about 20 MB of read and write per frame, roughly 1.2 GB/s at 60 FPS.
- This is inferred, not measured.

**Fix**
- Remove the line and A/B.
- How to measure: `adb shell dumpsys gfxinfo com.obamium.toaku` (frame stats), a Perfetto GPU trace, and battery or temperature over 10 minutes.

### 7. 4x MSAA on the default framebuffer
**Evidence**
- `antialias:true` (main.js:91). The cost depends on the SoC:
  - On a tile-based Adreno 750 with `multisampled_render_to_texture`, the resolve happens on-chip and is cheap.
  - On an Exynos 2400 (Xclipse 940, AMD RDNA-based, not a classic tile-based renderer), 4x MSAA costs real bandwidth and about 20 MB.
- The Italian S24 is most likely the Exynos model, but that needs confirming.

**Fix**
- A/B `antialias:false`. The context attribute cannot change at run time, so make it a boot-time setting stored per device.
- Compare it against lowering the pixel ratio (`setPixelRatio`) as the cheaper quality lever.

### 8. The PERF overlay and the budget tool undercount the shadow pass
**Evidence**
- `shadowMap.render` runs before `info.reset()` (WebGLRenderer.js:1218 vs 1224), so `renderer.info` after `render()` excludes shadow draws and triangles.
- perfOverlay.js:8-10 claims "shadow pass included", which is false.
- tools/matanui/budget.cjs:75-95 computes `shadowPass = whole - (autoUpdate=false)`; both readings exclude the shadow pass, so the triangle and call delta is about 0. Only its milliseconds are real.
- MATA_NUI_GEOLOGY_OVERHAUL.md:523 repeats the claim.
- The overlay times rAF intervals (perfOverlay.js:74-83). "60 FPS" therefore means "meets vsync" and says nothing about GPU headroom or heat.

**Fix**
- Set `renderer.info.autoReset=false` and call `info.reset()` before `render()`, or sum the counts in an `onBeforeShadow`/`onAfterShadow` hook.
- Add a GPU-time reading when `EXT_disjoint_timer_query_webgl2` is available.
- Show the renderer string (`WEBGL_debug_renderer_info`) in the overlay.
- Correct the three documents.

### 9. Hitches from synchronous blocks and streaming (likely sources of the 100 ms worst)
**Evidence**
- Streaming budgets add up to about 8.7 ms a frame, and each system builds at least one item even over budget (terrainTiles.js:278-327; props.js:1096-1137; groundCover.js:389-404; config.js:835, 871, 1037, 1042).
- GPU uploads of new buffers happen inside the next `renderer.render`, outside every budget timer.
- `recoverInWorld` and teleports run `map.prepare` synchronously (main.js:1740-1770).
- Per-frame allocations (main.js:216, 1997, 1781) add GC pressure.

**Fix**
- One shared per-frame streaming budget across tiles, props and cover, scaled by mode (for example, about 3 ms at 60 FPS and 6 ms at 30 FPS), counting the upload cost of the previous frame's builds.
- Spread `prepare` over frames behind a fade.
- Hoist the three allocations.
- How to measure: a DevTools Performance trace at the Naho meadow (needs a debuggable build or the same page in Chrome for Android) to attribute the 100 ms frames to GC, build, upload or compile.

### 10. Gameplay is coupled to the frame rate (must be fixed before shipping a 30/40 mode)
**Evidence (real-time speed is preserved because motion scales by dt; attack windows are 0.10 s or wider and use crossing tests, so no hit is skipped at 30 FPS: toaku.js:675-682, weapons.js:605, dreadnought.js:956, 1125-1126, config.js:41-43)**
- **Jump apex.** Semi-implicit Euler (`vel.y -= g*dt; pos.y += vel.y*dt`, fighters.js:127-155) loses about v0·dt/2. With v0 = 10.5 and g = 26 (config.js:27, 35) the exact apex is 2.12 m:

| Frame rate | Apex |
|---|---|
| 60 | 2.03 m |
| 40 | 1.99 m |
| 30 | 1.94 m |
| 20 | 1.86 m |

  Climb and vault reach thresholds tuned at 60 may fail at 30.
- **Ragdoll.** Damping is applied per substep (ragdoll.js:188-196). The velocity kept per second is about 0.30 at 60 FPS and 0.55 at 30 FPS. Verlet with a varying h also injects velocity error.
- **Hit-stop.** It is granular per frame and overshoots: a 0.05 s hit-stop at 30 FPS becomes 2 frames, about 67 ms (main.js:1928).
- **VS shake.** Decays per frame, so at 30 FPS it lasts twice as long (vsMode.js:763).
- **Lock-on.** The scan runs every 15 frames: 0.25 s at 60, 0.5 s at 30 (main.js:804).
- **Keyboard camera.** Q/R turn the camera ±6 per frame (input.js:146-147; desktop only).
- **Camera follow.** Its +0.02 per frame nearly cancels out (about 7.7/s at 60 vs 7.45/s at 30): minor (main.js:2093).
- **Tests.** Every automated check runs at a fixed 60 Hz (main.js:2357; AGENTS.md:39).

**Fix**
- Either:
  - a 60 Hz fixed-step accumulator for `stepGame` (logic is about 0.7 ms median per frame per the project notes, so 2 steps per 30 FPS frame is affordable), with render-side interpolation of the camera; or
  - targeted fixes: exact kinematics `pos += v*dt - ½g·dt²` (apex independent of dt), damping as `pow(d, dt*60)`, and time-based shake, hit-stop and lock scan.
- Add harness tests at `step(n, inp, 30)` and `(…, 40)` for jump apex, vault and climb reach, and combo timing.

### 11. Background and lifecycle leaks
**Evidence**
- `onPause` pauses the game and the WebView, but there is no `pauseTimers()`; JS timers keep running (MainActivity.java:59-64).
- The AudioContext is never suspended (audio.js:13-14). A running context keeps the audio output stream and thread alive.
- `onResume` does not notify the page (66-70).
- No `visibilitychange` handler.
- Q is floored on return (defect 4).

**Fix**
- `audioCtx.suspend()` on pause and when hidden, and `resume()` on RESUME.
- `webView.pauseTimers()` and `resumeTimers()` in `onPause`/`onResume`.
- `window.__resumeGame` on resume to reset the clock and the Q EMA (no auto-unpause).
- A `visibilitychange` handler for desktop.

### 12. Per-frame scene work that does not depend on need (CPU)
**Evidence**
- `scene.updateMatrixWorld()` visits every node every frame (WebGLRenderer.js:1148; Object3D.js:586-616).
- The tile system hides every tile and then shows the drawn ones every frame (terrainTiles.js:278-327).
- `props.view` and `cover.view` refill every frame (props.js:1140-1160; groundCover.js:409-416).
- `day.place()` runs every frame for a sun that moves 0.125° a second (daynight.js:125-166).

**Fix**
- Throttle `place()` and `atmosphere.apply` to about 5 Hz, or until the hour changes by more than a step.
- Flip visibility only for tiles whose state changed.
- Set `scene.matrixWorldAutoUpdate=false` with manual updates for the dynamic branches, if a CPU profile shows the traversal is significant. That needs a measurement first.

### 13. Fog-hidden geometry is still drawn, and depth precision is poor at range
**Evidence**
- Far plane 9500 m (config.js:790), while the fog is full at `fogReach/density`:

| Region | Fog full at |
|---|---|
| ta | 4348 m |
| le | 4082 m |
| ko | 3922 m |
| onu | 5263 m |
| po | 6250 m |
| sea | 8696 m |
| ga | 9524 m (beyond the far plane) |

- These distances are scaled by the hour's fog key (atmosphere.js:199-234; config.js:914-920, 950-951).
- Nothing culls by fog distance.
- At near 0.4, 24-bit depth resolves about 0.15 m at 1 km and about 2.4 m at 4 km.

**Fix**
- Set `camera.far` each frame to `min(clip.far, fogFull*1.05)`, or skip far tiles past it.
- Caveat: the sky shader is not the fog colour. Fully fogged land shows as a fog-coloured silhouette against the sky, so culling it could change the skyline. Verify with screenshots at Ta-Wahi and Le-Wahi.
- Measure the triangles saved with the corrected overlay.

### 14. Lighting overhead that is always on (smaller)
**Evidence**
- The night grade ALU runs at midday with grade 0 (nightGrade.js:210-224).
- 2 horizon array fetches per lit fragment (horizon.js:23-33).

**Fix**
- Branch on the grade-amount uniform. A uniform branch is coherent and cheap, and avoids a recompile.
- Under a low-quality mode, consider one horizon fetch.

---

## 8. Open questions that need a device measurement

| # | Question | How to measure |
|---|---|---|
| 1 | Display refresh rate while the game runs (60 vs 120 Hz; the S24's adaptive mode) | `adb shell dumpsys SurfaceFlinger \| grep -i refresh` / `dumpsys display` during play |
| 2 | Which SoC and GPU (Exynos 2400 Xclipse 940 vs Snapdragon 8 Gen 3 Adreno 750) and whether ANGLE is on Vulkan | `getParameter(UNMASKED_RENDERER_WEBGL)` via `WEBGL_debug_renderer_info`, shown in the PERF overlay; `adb shell getprop ro.soc.model` |
| 3 | How the default-framebuffer MSAA is implemented and what it costs | A/B `antialias:false` build at the Naho meadow; Perfetto GPU counters (bandwidth) |
| 4 | Cost of the WebView hardware layer | A/B build without MainActivity.java:38; `dumpsys gfxinfo`, Perfetto |
| 5 | Real shadow-pass cost (ms, calls, triangles) | A debuggable APK (`setWebContentsDebuggingEnabled(true)` or `android:debuggable`), then chrome://inspect and `__game.renderer.shadowMap.autoUpdate=false` A/B; the shadow type A/B |
| 6 | GPU time per frame (headroom behind the "60 FPS" readings) | `EXT_disjoint_timer_query_webgl2` if exposed; otherwise Perfetto `gpu.renderstages` |
| 7 | Where the 100 ms worst frames at the Naho meadow come from (GC, tile/props build, upload, shader compile) | DevTools Performance trace over a 30 s Naho route on a debuggable build |
| 8 | `G.worldEnterMs` and Q right after entering the world and after resume from background | Read `G.worldEnterMs` and Q (the PERF note) at 1, 5, 15 and 30 s after entry and after a 10 s background |
| 9 | Thermal throttling curve, and the effect of a 30/40 cap | 15-minute fixed route; `adb shell dumpsys thermalservice` every 30 s plus FPS and frame time, at 60 vs a capped build |
| 10 | Power and heat while on the pause menu or world map | 5 minutes paused; `dumpsys batterystats` / `thermalservice` before and after the render-once fix |
| 11 | Whether the running AudioContext or JS timers keep the CPU awake in the background | `dumpsys batterystats --charged com.obamium.toaku` and `top` while the app is backgrounded |
| 12 | Whether fog-distance culling changes the skyline | Screenshots at Ta-Wahi, Le-Wahi and Ko-Wahi, `camera.far` at 9500 vs the fog-full distance |
| 13 | CPU share of the matrix traversal, tile visibility flips and view refills | DevTools Performance (bottom-up) at the Lake of Fire and the Naho meadow |
