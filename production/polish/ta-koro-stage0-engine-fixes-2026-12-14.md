# Ta-Koro recovery, Stage 0: the engine plan for the diagnostic build that changes no picture

| | |
|---|---|
| Date | 2026-12-14 |
| Author | `engine-programmer`, `/team-polish` Phase 2 planning |
| Scope | Stage 0 of `production/polish/perf-recovery-report-2026-12-14.md` §11.3, as the owner approved it |
| Base | HEAD `41cc3a9`. Per the report, `src/` is 0.31.1's (`41f4edb`) plus docs/config. Check this with `git diff --stat 41f4edb HEAD -- src tools android` (it should print nothing) before building the reference. |
| three.js | `node_modules/three` is **0.170.0 (r170)**. That is older than the engine-reference pin (r186) and inside the model's training range. `docs/engine-reference/web/threejs.md` covers only r177–r186, so it says nothing about r170. Every three.js internal below marked **"r170, not verified"** must be checked in `node_modules/three/src` before coding. |
| Status | **Plan only.** No source, config, test or tool file was edited. Nothing was built into `dist/` and no APK was built. |

How to read the anchors: `file:line` points to HEAD `41cc3a9`. **verified** means I read that code in this session. **not verified** means I did not reach it: it is a proposal to confirm while implementing.

---

## 0. The two gates, and what "off" guarantees

1. **Compile-time gate `__DIAG__`.** `tools/build-web.mjs` defines it from `DIAG=1` (default `false`). A build without it contains none of the probe code: esbuild folds `if (__DIAG__ && …)` to `if (false)` and drops it. `npm run build:web` and `tools/build-apk.sh` stay exactly as today. My recommendation and its reasons are in §4.3.
2. **Runtime gate: one switch object `D`** (`src/js/perf/diag.js`). Every switch starts off, and only the MSAA switch is persisted (§3.1). Each hook in the frame reads one boolean: `D.draw` in `renderFrame`, `D.measure` in `frame`, `D.marks` in the render wrappers.

With every switch off, the diag build guarantees the following. §6 checks each item.

| Guarantee | How it is kept |
|---|---|
| No extra GL call or state | Off, no hook issues a GL call. GL wraps, scissor, `RASTERIZER_DISCARD`, the override material and the probe scene exist only while their switch is on. |
| No per-frame allocation | The off path is boolean reads only. Overlay strings, marks and observer entries are built only while their switch is on. |
| No extra scene traversal | Kind discovery, the texture census, the shadow-light lookup and material walks run only when a switch is turned on or a button is pressed, never per frame. |
| No program cache-key change | No `onBeforeCompile`, define, `customProgramCacheKey` or `needsUpdate` is ever added to a game material. The flat and one-triangle materials are new materials, created lazily and disposed when switched off. |
| Same picture | The identity check (§6) compares full-frame hashes, counts, per-method GL call counts and program keys at the four lab stops. |

---

## 1. File list

| File | New / changed | Purpose | ~Lines | Owner |
|---|---|---|---|---|
| `src/js/perf/diag.js` | new | Pure switch registry and state `D`: ids, groups, exclusivity, `set/get/reset/snapshot/describe/ab`, `onChange`, the MSAA flag read/write, quarter-scissor rect math, the water-child classifier. No DOM, no THREE. | 230 | engine |
| `src/js/perf/diagCounters.js` | new | Fixed counters with a rolling window; GL instance-method counting with an `undo` (capAnisotropy pattern); `LongTaskRing`, `StallRing`, `matchStalls()`. Pure (takes a `gl`-like object). | 160 | engine |
| `src/js/perf/traceMarks.js` | new | `performance.measure` spans with reused option objects, fixed span ids and periodic `clearMeasures`. Pure (takes a `performance`-like object). | 70 | engine |
| `src/js/perf/texBytes.js` | new | Bytes of a texture from a plain descriptor (format, size, layers, levels, block size) and a per-format tally. Pure. | 130 | engine |
| `src/js/perf/diagHost.js` | new | The game side. It applies `D` to the renderer, scene and map: kind hiding, frame probes, shadows, HUD, hour hold, pace and freeze through `pm`, GL counters, long-task observer, trace, texture census, overlay lines, and the lab's extra `ab` views. Its context (`renderer, scene, camera, getMap, getPlayer, pm, device, benchHost, applyLevels, resetCounts, cfg`) is injected. | 380 | engine |
| `src/js/diagPanel.js` | new | The tablet DIAG panel and the `window.__diag` console facade, created only in `__DIAG__` builds. Built on diagHost's API. | 240 | tools/ui-programmer (engine hooks: me) |
| `src/js/main.js` | changed | Hooks only, at the anchors in §2/§3 (renderer attributes, render wrappers, `resize`, `applyLevels`, overlay lines, `worldTextures` error, `updateHud` span, `frame`, `renderFrame`, `benchHost.ab` default, `endBench` store key and header, `__game.diag`). | +75 / −5 | engine |
| `src/js/perf/perfManager.js` | changed | `setForcedPace(fps)`, `freezeAt(n)`, getters `forcedPace` and `heldAt`; `setBenchmark` keeps a diag freeze; `displayRateFor` split into `displayRateForFps` (same behaviour). | +50 | engine |
| `src/js/perf/pacer.js` | changed | Getters `measuredRate` (the existing `_est`), `hostRate`, and `callbackMedianMs()` (allocation-free, uses `scratch`). | +15 | engine |
| `src/js/perfOverlay.js` | changed | Prints `p50` on the first line (already computed: `frameStats.js:174`). | +2 | engine |
| `src/js/world/daynight.js` | changed | `hold(h)` / `hold(null)` and a `held` getter. While held: no advance, no save, and `save()` writes the un-held hour. | +25 | engine |
| `src/js/config.js` | changed | New `CONFIG.perf.diag` block (§3.7), inserted after `bench` (~1777) and before `sim` (1780). | +45 | engine |
| `src/js/world/terrainTiles.js` | changed (**not verified**) | One integer `built++` at the tile build, unless an existing stat already counts builds. | +2 | engine |
| `tools/build-web.mjs` | changed | `define.__DIAG__` from `DIAG=1`; `BUILD_TAG` env appended to `__BUILD__` (`0.31.1+diag.1`). Defaults give today's output. | +4 | **devops-engineer** |
| `tools/build-diag-apks.sh` | new | Packages the diag build and the 0.30.0 / 0.31.0 / 0.31.1 payloads with distinct ids into `build/diag/apk/` (§5). | 150 | **devops-engineer** |
| `tools/matanui/identity.cjs` | new | Headless identity and restore check (§6). | 300 | qa-tester / tools-programmer (design: me) |
| `tests/unit/perf/diag-state.test.mjs` | new | §7 | 200 | engine |
| `tests/unit/perf/perf-manager-diag.test.mjs` | new | §7 | 180 | engine |
| `tests/unit/perf/diag-counters.test.mjs` | new | §7 | 140 | engine |
| `tests/unit/perf/long-tasks.test.mjs` | new | §7 | 100 | engine |
| `tests/unit/perf/trace-marks.test.mjs` | new | §7 | 90 | engine |
| `tests/unit/perf/tex-bytes.test.mjs` | new | §7 | 130 | engine |
| `tests/unit/perf/diag-kinds.test.mjs` | new | §7 | 90 | engine |
| `tests/unit/perf/day-hold.test.mjs` | new | §7 (in `perf/` so that R2's perf subset covers all of Stage 0) | 110 | engine |
| `tests/unit/perf/pacer.test.mjs` | changed | §7 | +30 | engine |

Not touched: `android/` (staged copies only), `src/index.html`, `src/style.css` (the panel injects its own DOM and style in diag builds), every asset, `builds/`, `dist/`.

---

## 2. Every probe and switch

The off-cost column describes the **diag** build. A non-diag build has none of this code.

| Switch (id) | Implementation | Hook | Cost when off | Exact restore | Lab `ab()` relation |
|---|---|---|---|---|---|
| **Overlay additions** (`lines`) | See §3.6. diagHost builds extra lines for the existing `lines` callback. | `main.js:1517–1530` (lines callback, verified); `perfOverlay.js:106` (p50) | The `D.lines` branch inside a callback that runs every 500 ms only while PERF is on. p50 is the only always-on addition, and it is a DOM text change when PERF is on. | Turning it off stops adding lines. | none |
| **Fixed hour** (`hour`) | `day.hold(CONFIG.perf.diag.hour)` (§3.3) | `daynight.js:154` `update` and `:118` `save` (verified); reached via `G.map.day` (`matanui.js:268`, verified) | `held === null`: one comparison per island update | `hold(null)` puts back the hour from when the hold started; `paused`, `speed` and the saved record are untouched | The labs do not fix the hour today (report §14.2). The new DIAG LABs hold it for their run. The TA-KORO LAB is unchanged. |
| **Fixed cameras** (`GO` buttons) | `benchHost.place(stop)` then `benchHost.view(yaw)` with the stops from `CONFIG.perf.bench.lab.stops`; also sets the hour hold and auto-freezes the ladder | `main.js:2428–2435` (verified) | An action, not a switch | – | **Reuses** the lab's own placement and stops |
| **Kinds**: terrain, village, plants, props, structures, water, lava, falls, particles, sky, fighters | diagHost resolves each kind to root objects once, when switched on. It records their `visible`, then re-hides them every frame after the island's update. This is the `labHidden` pattern with its own map `diagHidden`. Hiding removes main **and** shadow draws; CPU updates keep running. | Re-hide added after `main.js:2672` (verified) under `if (D.draw)` | One boolean | Each object gets its own recorded `visible` back | terrain → same objects as **`terrain`** (`m.tiles.group`); village → **`village`**; props → **`props`** (here restored to the prior value, not forced `true`); plants → `m.cover.group` (perflab's object; the lab's **`cover`** uses `setVisible`, which may also stop updates, **not verified**); structures → **`structures`**. water and lava split the lab's **`water`** by perflab's rule (`perflab.cjs:177–185`, verified code): sea = first child, fresh = `aFlow` with `renderOrder −19`, lava = other `aFlow`. falls = villages' `fx.falls` (as in **`villagefx`**) plus the island's waterfall meshes (**not verified**: confirm by listing `map.water.group` children; perflab lumps the rest as "water-particles"). particles = villages' `fx.flames`, `fx.smoke.mesh` (**`villagefx`**), the water-particles bucket, and the roots of `fx`/`fire`/`elements` (**not verified**). sky = `map.atmosphere.sky` (perflab, verified code). fighters = `G.player.root`, enemies' and VS fighters' roots (player verified in perflab; the others **not verified**). The first discovery writes the object count per kind into the DIAG report, so the owner can see what each kind hid. |
| **HUD hidden** (`hud`) | `body.classList.add('diag-hud-off')`, with an injected rule `#hud > :not(#btn-pause) { display:none !important }`. The game's own inline styles are untouched. | DOM only | none | Removing the class | **New**. Lab view `k:hud`. Assumes `#btn-pause` and the touch controls sit in `#hud` (**not verified**); Android back is the second way back to the panel. |
| **Shadow pass skipped** (`shadows='pass'`) | Same path as `benchNoShadow`: `sm.autoUpdate = sm.needsUpdate = false` (the last map is still sampled) | `main.js:2667` condition becomes `benchNoShadow \|\| (__DIAG__ && D.shadowPass)` (verified line) | One boolean | `autoUpdate` goes back through the existing `else` branches (2668–2671) on the next frame | **Reuses `shadowpass`** (this is what the brief calls "shadow pass only") |
| **Shadows off** (`shadows='off'`) | Find the shadow-casting light(s) once (traversal when toggled: `isDirectionalLight && castShadow`) and set `castShadow = false`. There is then no shadow pass and no `USE_SHADOWMAP` sampling. **Recompiles every lit program on toggle (r170, not verified: the WebGLLights hash includes the shadow count, so the programs change without `needsUpdate`).** | diagHost on toggle | none | `castShadow = true`. The programs recompile to the **same cache keys**; §6 checks the key set. | **New.** Lab view `s:off`, with `abSettle` 2 s for the compile. |
| **Flat colour** (`probe='flat'`) | `scene.overrideMaterial = flat` (a lazily made opaque `MeshBasicMaterial`, colour from config) for the main pass only, then back to the saved previous value | `renderFrame` before and after `main.js:2675` | One boolean | Previous `overrideMaterial` (null) restored; `flat.dispose()` on off releases its programs | **New**, `p:flat`. **Caveat:** vertex-displacing `onBeforeCompile` shaders (terrain, water, grass, if any are, **not verified**) draw undisplaced, and transparent objects draw opaque. Read it as "fragment shading removed, rasterised area about the same". r170: the shadow pass ignores `overrideMaterial` (**not verified**). |
| **Rasterizer discard** (`probe='discard'`) | `gl.enable(gl.RASTERIZER_DISCARD)` between the shadow pass and the main pass, `disable` right after. Armed only around the main render (`D.discardArmed`), so `ultimates.postRender`, `orbit` and compiles are never discarded. GLES 3.0 also ignores `clear` under discard. three never touches this cap, so its state cache stays true. | End of the `sm.render` wrapper `main.js:118–122` (enable) and the `renderer.render` wrapper `:123–127` (disable) (verified). r170 calls `shadowMap.render` on every `render()` (**not verified**). | One boolean per wrapper | `disable`; the cap is never left on | **New**, `p:discard`. It measures "CPU submission + driver + whatever vertex/binning work the driver keeps". If it reads about the same as clear-only, the driver dropped the draws. |
| **Quarter scissor** (`probe='quarter'`) | Save `renderer.getScissor(v)` and `getScissorTest()`, then `setScissorTest(true)` and `setScissor(centred box, sides × CONFIG.perf.diag.scissor)` around the main render. r170 applies the renderer scissor only to the default framebuffer, not to the shadow map's target (**not verified**). | `renderFrame` around `main.js:2675` | One boolean | Saved rect and test restored through three's API, so its state cache stays true | **New**, `p:quarter`. Mali may still bin primitives outside the box. |
| **Clear-only frame** (`probe='clear'`) | Instead of `renderer.render`: `setRenderTarget(null)`, `renderer.clear(true,true,true)`, and reset `renderer.info` and `shadowInfo` through the injected `resetCounts` (the overlay then reads 0). The update still runs. | Replaces `main.js:2675` under `if (D.draw && D.probeDraw)` | One boolean | Nothing is left behind | **New**, `p:clear`. The floor: rAF, pacer, JS update, clear, swap, compositor. |
| **One-triangle frame** (`probe='tri'`) | Render a lazily made `Scene` holding one full-screen triangle (clip-space `(-1,-1),(3,-1),(-1,3)`, `OrthographicCamera`, opaque flat `MeshBasicMaterial`). It has no lights, so there is no shadow pass. Counts read 1 call and 1 triangle. | Same | One boolean | Geometry and material disposed on off; programs released | **New**, `p:tri`. One shaded fragment per pixel: the per-pixel floor at the current buffer size. |
| **MSAA** (`msaa`) | §3.1: persisted flag, read at context creation, reload | `main.js:102` (verified) | One `localStorage` read at boot. The flag is absent, so `antialias: true` exactly as today. | Flag removed + reload | **New.** It cannot be a lab view (needs a reload). |
| **Forced pace** (`pace`) | `pm.setForcedPace(n)` (§3.2) | `perfManager.js:69` `apply` (verified) | `forced === 0`: one comparison inside `apply()`, which only runs on mode, thermal or rung events | `setForcedPace(0)` → `apply()` gives the same pacer target and display request as before | none (the labs pace every refresh on purpose) |
| **Ladder frozen at n** (`freeze`) | `pm.freezeAt(n)` then `applyLevels()` (§3.2) | `perfManager.js:106` (verified) | `held === null` | `freezeAt(null)` brings back the level from before the freeze, unfrozen, with grace | The labs' `setBenchmark` freeze at 0 is kept and coexists |
| **Auto-freeze** | Turning on any kind, probe, shadows or pace switch freezes the ladder at the current rung (if it is free) until all of them are off (`CONFIG.perf.diag.autoFreeze`) | diagHost | – | Released when the last switch goes off | Meets the brief's "adaptive quality frozen during controlled comparisons" |
| **Counters** (`counters`) | §3.4 | `main.js:135` `resize`, `:2403` `applyLevels` (verified); GL instance wraps; `ladder.changes` (`qualityLadder.js:192`, verified, already counted) | Two integer increments on rare paths (`if (__DIAG__)`); no wraps installed | Wraps removed (own property deleted or restored, as `anisoCap.js:277–280`) | none |
| **Long tasks** (`longTasks`) | §3.4 | `frame` after `main.js:2648` (stall feed) | One boolean | Observer disconnected, rings cleared | none |
| **Trace marks** (`marks`) | §3.5 | §3.5 | One boolean per span site | `clearMeasures()` | none |

**Exclusive groups:** at most one `probe` at a time (`flat | discard | quarter | clear | tri | null`); `shadows` is one of `on | pass | off`. Kinds can be combined with each other and with a probe.

**Cinematics:** while `ultimates.view()` returns a scene (`main.js:2660`), `beforeDraw` and the probe step aside and the frame is drawn normally. The probes apply only to the island and arena scene.

### 2.1 The DIAG LABs: the new views run by the existing lab machinery

`startBench('lab', over)` already merges `over` into the lab config (`main.js:2559–2562`, verified). Two DIAG LABs therefore need no new sequencing code:

- **COST LAB**: `ab: ['base','p:clear','p:tri','p:discard','p:quarter','p:flat','k:hud','shadowpass','s:off','res60']`. Rebase is on; 4 stops × (3 s + 11 views × 5 s) ≈ 232 s.
- **KIND LAB**: `ab: ['base','terrain','village','cover','props','k:water','k:lava','k:falls','k:particles','k:sky','k:fighters']` ≈ 252 s.

Supporting changes:

- `benchHost.ab`'s `default:` (`main.js:2464`) becomes `return __DIAG__ && diagHost ? diagHost.ab(name, on) : false`. The existing labs never reach it, because all their names are handled above it.
- `diag.ab(name, on)` remembers the switch's prior value and puts it back on `false`, so a switch the owner had already set survives the lab.
- `endBench` stores under `benchOver.storeKey || labCfg.storeKey` (line 2600) and titles the result `DIAG LAB` (2601). The TA-KORO LAB's `bib.lab.last` is never overwritten.
- The DIAG LABs hold the hour for their run.
- `abSettle` is 2 s (for `s:off`).

---

## 3. Specific designs

### 3.1 MSAA reload

- **Where the flag lives:** `localStorage[CONFIG.perf.diag.msaaKey]` (`'bib.diag.msaa'`). The value is `'off'` or absent. This is the only persisted diag switch.
- **Creation:** `main.js:102` becomes `new THREE.WebGLRenderer({ canvas, antialias: !(__DIAG__ && !msaaWanted(localStorage, cfg.perf.diag.msaaKey)), powerPreference: 'high-performance' })`. `msaaWanted(store, key)` (in `diag.js`) returns `false` only for `'off'`, and `true` on absence or if storage throws. With the flag absent the context attributes are byte-for-byte today's.
- **Reload path:** the panel's MSAA button (or `__diag.msaa(false)`) shows a confirm ("the game reloads to the title"). It then calls `saveJourney()` (exists), writes the key, and calls `location.reload()`. A query string is avoided because Android WebView's handling of `file:///android_asset/…?x` is **not verified**. Turning MSAA back on removes the key and reloads. **RESET ALL** reloads only if the live context differs from the wanted one.
- **What the overlay reports:** `MSAA on 4x` or `MSAA OFF (diag)`.
  - *requested*: the flag.
  - *granted*: `gl.getContextAttributes().antialias` (a cached object, no GL round trip).
  - *samples*: `gl.getParameter(gl.SAMPLES)`, read **once, lazily** the first time the DIAG lines are shown, only when `renderer.getRenderTarget() === null`; otherwise it shows `?`.
- **Reports:** in diag builds the lab and bench report header gets `context: MSAA 4x (antialias true)`, so no run can be misattributed. The DIAG panel's top line always shows the MSAA state, because the switch survives restarts.

### 3.2 Forced pace and the frozen rung (`perfManager.js`)

New API, unit-tested first (§7):

```js
/**
 * Diagnostic pace (CONFIG.perf.diag.paces): 0 releases; n > 0 paces n FPS on whole refreshes (the display asked for the
 * lowest rate that n divides, e.g. 60 Hz for 20); 'max' every refresh (the display at its highest, as startBench does).
 * A thermal cap still wins when lower. Returns the pace now in force.
 * @example pm.setForcedPace(20); // 20 FPS = every 3rd refresh of 60 Hz
 */
setForcedPace(fps) {}
/**
 * Diagnostic freeze: hold the ladder at rung n (0..RUNGS.length) until freezeAt(null), which brings back the level from
 * before the freeze. The benchmark's own hold (setBenchmark) works on top of it and gives it back when it ends.
 * @example pm.freezeAt(10); applyLevels(); // the owner's last rung, held
 */
freezeAt(n) {}
get forcedPace() {}   // 0 | n | 'max'
get heldAt() {}       // null | n
```

- **`apply()` order:** benchmark, then forced, then the mode (today's path, unchanged). The forced branch computes `want = min(forced, thermal-cap fps)`. It asks the bridge for `displayRateForFps(want)`, the existing `displayRateFor` loop taken out with the same results, and calls `pacer.setTarget(want)`.
  - On a 90 Hz panel, 20 asks for 60 Hz and paces exactly 20.
  - If the host refuses, `paceRate(90, 20)` gives 18 FPS (every 5th) and the overlay says so.
- **`setBenchmark(on)`:** `ladder.frozen = benchmark || held !== null`. On off, `ladder.level = held ?? ladder.level` (today the level stays at 0, unchanged when not held).
- **Data:** `CONFIG.perf.diag.paces: [0, 20, 30, 'max']` is the panel's cycle. Any number works from the console.
- **The pace-cliff experiment** (Stage 1): `freezeAt(10)`, then pace 30 against pace 20, at TK COURT. Compare p50, p95 and late frames. If the true cost is 30–38 ms (report §3.4), pace 20 shows a steady 50 ms with few late frames, and pace 30 shows the 40–42 ms blend.

### 3.3 The fixed hour (`daynight.js`)

`hold(h)` instead of the existing `pause()` and `setHour()`, because both of those call `save()`. A diag hold would then leak into the player's saved clock: the report already warns that "the pause is saved too".

```js
/** Diagnostic: hold the clock at hour h, no advance and no save, until hold(null), which puts back the hour from
 *  before the hold. The saved record never holds a held hour. @example day.hold(10); … day.hold(null); */
hold(h) {}
get held() {}
```

- **`update(dt)`:** with a hold set, it calls `place()` and returns `false`, with no advance and no save countdown. `place()` already runs every update today.
- **`save()`:** writes `held !== null ? heldFrom : state.hour`. The journey's own save (`main.js:1939`) therefore never stores 10:00.
- **`setHour`/`shift` while held** (F7, TIME): they move the held hour without saving.
- **Snap and events:** hold and release both set `snap`, so the island takes the light at once (`matanui.js:206`). `phase` and `hour` events fire as they do for `setHour`.
- **The hour:** `CONFIG.perf.diag.hour = 10`, the census hour (report §14.2).

### 3.4 The counters

| Counter | Source | Cost when off |
|---|---|---|
| Rung changes | `pm.ladder.changes` and `lastChange` (exist: `qualityLadder.js:192, 238, 244`) | zero (already counted) |
| `resize()` calls, and **drawing-buffer reallocations** | `main.js:135`: `diagCounts.resize++`; compare `domElement.width/height` before and after `setSize`, and `diagCounts.realloc++` if either changed. three's `setSize` assigns `canvas.width` on every call; whether Chromium reallocates the buffer for an unchanged size is **not verified**, hence the two counters. | an integer increment on a rare path |
| `applyLevels()` calls | `main.js:2403`: `diagCounts.applyLevels++` | same |
| **Render-target allocations** | No global patch of three or of `WebGL2RenderingContext.prototype`. While `counters` is on, `countGlCalls(gl, names, counts)` puts counting wrappers as **own properties on the renderer's context instance**, the same mechanism `capAnisotropy` already ships for `texParameterf` (`anisoCap.js:267–281`, `main.js:2395–2398`). It returns an `undo` that deletes or restores exactly what it added. Names (config): `createFramebuffer`, `createRenderbuffer`, `renderbufferStorage`, `renderbufferStorageMultisample`. Each framebuffer is a render-target setup; each renderbuffer storage is a depth or MSAA buffer (re)allocation. The same wraps also count `createTexture`, `createBuffer` and **`linkProgram`** (shader compiles in play: headless ruled these out, but the device has never been checked). Wrappers use `orig.apply(this, arguments)` so that overloads chosen by argument count (`texImage2D`) are never disturbed; `texParameterf` is never wrapped. That r170 calls these methods on the context object is **not verified** (the `texParameterf` precedent is verified). | zero: nothing installed |
| Three's own | Windowed deltas of `renderer.info.memory.textures/geometries` (not reset by `info.reset()`) | zero (read at overlay time) |
| Tile builds | An existing stat on `map.tiles` if there is one, else `built++` at the build site in `terrainTiles.js` (**not verified**) | an integer increment on a rare path |
| **Long tasks** | `new PerformanceObserver(cb).observe({ type: 'longtask' })` created on on and `disconnect()`ed on off; entries go into a fixed `LongTaskRing` (`Float64Array` start and duration, 256). `frame()` pushes every frame of `ms ≥ stallMs` into a `StallRing` (`[now − ms, now]`, the same timebase). At overlay time, 2 Hz, `matchStalls` splits the stalls into *with* and *without* an overlapping long task. Correlation is deferred because entries arrive after their task. A stall without a long task points off the main thread (GPU process, compositor, pacing). With one, it is main-thread work: JS, GC inside the task, or style. Where `PerformanceObserver.supportedEntryTypes` lists `long-animation-frame`, a LoAF observer adds `blockingDuration` and the script/render split (optional). Chrome-only `performance.memory.usedJSHeapSize`, sampled at 1 Hz, shows the GC sawtooth (coarse). | zero: no observer |

Overlay line (10 s window and totals): `rungs 7 · resize 3 (realloc 3) · levels 9 · fb +0 rb +0 tex +0 buf +46 link 0 · tiles 4 · long 2 (max 87) · stalls 12: 2 main / 10 off-main · heap 96 MB`.

### 3.5 `performance.measure` spans

Measures use `performance.measure(name, opts)`, with two reused `{start, end}` objects per span id. The browser allocates the entry; the code adds nothing. `performance.clearMeasures()` runs every `CONFIG.perf.diag.marks.clearEvery` frames (120). Names carry the `bib:` prefix.

| Span | Where (HEAD anchors) |
|---|---|
| `bib:frame` | `t0` (`main.js:2622`) to after `perf.frame` (2648): the whole paced callback |
| `bib:update` | around `stepMode(dt, inp)` (2641) |
| `bib:hud` | around `updateHud(dt)` (2355, inside `stepGame`): the HUD's JS. The browser's style, layout and paint after the callback are already on DevTools' own tracks. |
| `bib:render` | around the main `renderer.render` (2675): shadow and main submission on the CPU |
| `bib:shadow` | inside the `sm.render` wrapper (118–122). The main pass's submission is `render − shadow`. |

All five are guarded by `if (__DIAG__ && D.marks)`. They show in the DevTools Performance panel's **Timings** track over USB (the APK is debuggable). In a **Perfetto system trace** they appear only if the WebView's Chromium track events with category `blink.user_timing` are captured. Whether that works for a debuggable WebView app on the tablet is **not verified**; the DevTools trace is the dependable reader. No Java `Trace.beginSection` bridge: the bridge call costs a cross-thread round trip and its sections would land on the JavaBridge thread, not the renderer's.

### 3.6 The overlay additions

| Field | Fed by |
|---|---|
| **p50** | `FrameStats.summary().p50` (computed and never printed: `frameStats.js:174`), added to the first line (`perfOverlay.js:106`) |
| **Panel's measured refresh** | `pacer.measuredRate`: the existing estimate `_est` (10th percentile of rAF callback intervals, snapped; `pacer.js:134–142`). Next to it: `1000 / callbackMedianMs()` unsnapped, the host's `device.refreshRate()` (what the pacer uses: `pacer.hostHz`) and `device.refreshRates()` on offer. Example: `panel host 90 · rAF 90.0 (p10 90) · offers 60/90`. |
| **Pace in force** | `pm.pacer.fps`, `.every`, `.interval`; the late threshold `interval + vsync/2`; `pm.effectiveMode` against `pm.mode`; `pm.benchmark`; `pm.forcedPace`; `pm.thermal.cap`. Example: `pace 30 = every 3rd of 90 Hz · late > 38.9 ms · BALANCED`. |
| **Rung** | Existing ladder line plus `HELD` (`pm.heldAt`), `changes N`, `lastLate` |
| **ASTC yes/no** | `G.worldTextures.kind` and `.mb` (`main.js:1782`, `:1807`, verified); `cfg.matanui.textures.gpu`; `supportsAstc(renderer)` (lazy; the game already called it at load when the pack is allowed); the fallback reason, newly kept as `G.worldTexturesError` in the catch at `main.js:1784–1787`. Example: `ASTC used (pack 81.2 MB)`, `ASTC supported, not used: <error>`, or `ASTC not supported: RGBA8`. |
| **Resident texture bytes by format** | The texture census, below |
| **MSAA** | §3.1 |
| **Buffer in px** | Already printed: `c.width × c.height`, MP and ratio (`perfOverlay.js:108`), plus the full-quality buffer and CSS screen (`main.js:1523–1524`). Reused unchanged. |
| **Counters, long tasks** | §3.4 |
| **Diag state** | `D.describe()`: `DIAG: village hidden · probe flat · pace 20 · held 10` (or `DIAG: all off`) |

**Texture census** (on demand only: DIAG lines turned on, world load completed, the COUNT TEXTURES button, `__diag.textures()`):

- Walk the scene's materials and their `uniforms` / `userData.uniforms`, plus the villages', props' and cover's shader-only uniforms. This is the same reach as `anisoTextures()` (`main.js:2491–2506`) but **without** its anisotropy filter. The function is duplicated in diagHost so that 0.31.1's `setAniso` path stays byte-identical; Stage 2's cached texture list can merge the two.
- Keep every texture with `renderer.properties.get(t).__webglTexture` (the field this codebase already reads under r170).
- `describeTexture(t)` maps it to a plain descriptor:
  - compressed or compressed-array: the format constant becomes ASTC block (4×4, 5×5, 6×6, 8×8…, 16 B per block), ETC2 or S3TC; levels from `t.mipmaps[*].width/height`, which survive even when the data was freed after upload (**not verified** for `gpuTextures.js`); layers from `t.image.depth`;
  - data and data-array: `image.width/height/depth`;
  - image and bitmap: `image.width/height`;
  - `format`, `type` and `colorSpace` give bytes per pixel (RGB is stored as RGBA8);
  - mips when `generateMipmaps` and the min filter is mipmapped.
- `texBytes.textureBytes(desc)` sums the levels exactly (ceil to blocks; `max(1, w >> l)`). `tally()` groups by format name.
- Plus two estimated lines:
  - **render targets**: each shadow-casting light's `shadow.map` (size and texture format; depth assumed 4 B/px, **not verified** for r170's shadow target);
  - **default framebuffer**: `w × h × 8 × max(1, samples)` + resolve `w × h × 4` when `samples > 0`.

Coverage is printed against three's own count: `census 269 of 281 textures`. The gap is render targets, PMREM env maps and the planet scene. Example: `tex ASTC4x4 71.0 MB (180) · ASTC6x6 10.2 MB (32) · RGBA8 23.4 MB (57) · RT 8.0 MB est · FB 5.3 MB est · 12 s ago`. The ASTC total is cross-checked against `G.worldTextures.mb`. These are estimates from three's descriptions: GPU padding and driver layouts are not visible to WebGL, which has no texture-size query.

### 3.7 `CONFIG.perf.diag` (new, data-driven; every value below is read only when a switch is on)

```js
diag: {
  hour: 10,                                   // the fixed hour (the census's; report §14.2)
  paces: [0, 20, 30, 'max'],                  // the panel's PACE cycle (0: the mode's own)
  autoFreeze: true,                           // a probe, kind, shadows or pace switch holds the ladder where it is until all are off
  scissor: 0.5,                               // the quarter probe: a centred box, its sides x this (a quarter of the pixels)
  flatColor: 0x808080,                        // the flat-colour and one-triangle probes' colour
  msaaKey: 'bib.diag.msaa',                   // the one persisted switch ('off')
  counters: { window: 10, gl: ['createFramebuffer', 'createRenderbuffer', 'renderbufferStorage',
    'renderbufferStorageMultisample', 'createTexture', 'createBuffer', 'linkProgram'] },
  longTasks: { ring: 256, stalls: 256, loaf: true },
  marks: { clearEvery: 120 },
  heapEvery: 1,                               // s between performance.memory samples (Chrome only)
  labs: {                                     // run by the lab machinery (startBench 'lab' with these over the lab's own)
    cost: { ab: ['base', 'p:clear', 'p:tri', 'p:discard', 'p:quarter', 'p:flat', 'k:hud', 'shadowpass', 's:off', 'res60'], abSettle: 2, storeKey: 'bib.diaglab.cost' },
    kinds: { ab: ['base', 'terrain', 'village', 'cover', 'props', 'k:water', 'k:lava', 'k:falls', 'k:particles', 'k:sky', 'k:fighters'], abSettle: 2, storeKey: 'bib.diaglab.kinds' },
  },
},
```

---

## 4. Driving it: the tablet panel, the console, and the build flag

### 4.1 The DIAG panel (no keyboard)

In `__DIAG__` builds only, a **DIAG** button is inserted after `#btn-lab` in the pause menu, copying `#btn-perf`'s class (pause-menu markup **not verified**). It opens a full-screen panel, built by JS like the PERF overlay's element, with large buttons in rows:

1. **State line**: `build 0.31.1+diag.1 · MSAA 4x · DIAG: all off` (red while anything is on).
2. **VIEW**: GO TK ARRIVAL · GO TK COURT · GO TK LAVA FALLS · GO BEACH TO TK (each places, holds the hour and auto-freezes the ladder), and HOUR FREE / FIXED 10:00.
3. **KINDS** (toggles): TERRAIN · VILLAGE · PLANTS · PROPS · STRUCTURES · WATER · LAVA · FALLS · PARTICLES · SKY · FIGHTERS · HUD.
4. **SHADOWS**: ON / PASS SKIPPED / OFF ("recompiles: wait 3 s").
5. **PROBE** (one at a time): NONE · FLAT · NO RASTER · QUARTER · CLEAR ONLY · ONE TRIANGLE.
6. **PACE / LADDER**: PACE MODE/20/30/MAX; LADDER FREE / HOLD with − and + (0–10, the rung names shown).
7. **MSAA**: ON/OFF (confirm, reloads to the title).
8. **MEASURE**: DIAG LINES (also turns PERF on), COUNTERS, LONG TASKS, TRACE MARKS, COUNT TEXTURES NOW.
9. **RUN**: COST LAB · KIND LAB (results on the existing result screen with SHARE and COPY).
10. **REPORT**: COPY / SHARE DIAG REPORT (build, device, display, switches, overlay summary, counters, census, kind object counts) through `device.share`, else the clipboard (the existing bench-result pattern).
11. **RESET ALL**.

The workflow for a free-play reading:

1. Pause, then DIAG.
2. GO TK COURT, then e.g. VILLAGE.
3. Resume and wait 20 s.
4. Screenshot the overlay (DIAG lines on).
5. Pause, then DIAG, then the next switch.

The panel lives outside `#hud`. The HUD switch keeps `#btn-pause` visible; the Android back key (`MainActivity.onBackPressed` → `__backPressed`, whose game handler is **not verified**) is the fallback.

### 4.2 The console API (Chrome remote debugging)

The console object is `window.__diag`, also exposed as `__game.diag`, in diag builds only. Each method gets a doc comment with an example, as the coding standard requires.

```js
__diag.state()                       // every switch, the pace and rung in force, MSAA requested/granted/samples
__diag.set('village', true)          // any switch id (kinds, 'hud', 'lines', 'counters', 'longTasks', 'marks')
__diag.probe('flat')                 // 'flat'|'discard'|'quarter'|'clear'|'tri'|null
__diag.shadows('off')                // 'on'|'pass'|'off'
__diag.hour(10); __diag.hour(null)   // hold / release
__diag.go('TK COURT')                // a lab stop by name or index
__diag.pace(20); __diag.pace(0)      // n | 'max' | 0
__diag.freeze(10); __diag.freeze(null)
__diag.msaa(false)                   // writes the flag and reloads
__diag.textures()                    // { byFormat, total, covered, of, rt, fb }
__diag.counters()                    // the counters' totals and last window
__diag.lab('cost'); __diag.lab('kinds')
__diag.report()                      // the DIAG report text
__diag.reset()
```

### 4.3 Build flag or always present: **recommend the build flag** (`DIAG=1`)

Why:

1. `npm run build:web` and `build-apk.sh`, the path to the eventual release, stay byte-for-byte today's. A player build can never carry MSAA-off, kind hiding or a persisted diag flag. The release step (C12) has nothing to remember to remove.
2. "Costs nothing when off" becomes "does not exist" outside diagnostic builds.
3. The existing harnesses (perflab, the specs, `budget.cjs`) keep running against non-diag bundles, untouched.

The costs:

- Two bundle variants exist.
- The exit identity check must run on the **`DIAG=1`** bundle, the one the owner installs; §6 does that and also checks `DIAG=0`.
- Every later stage's device build needs `DIAG=1`. `build-diag-apks.sh` always sets it.

The counter-argument is precedent: PERF, BENCHMARK, LAB, TIME and COLLISION ship in every build, and 0.31.1 itself is the debuggable lab build. That precedent is why this needs the owner's yes. If the owner prefers "always present", nothing else in this plan changes: define `__DIAG__` true by default.

---

## 5. Packaging: `tools/build-diag-apks.sh` (devops-engineer to own; design here)

**Never** calls `tools/build-apk.sh`, never writes `dist/` or `builds/`, never edits `android/`. Outputs go to `build/diag/`. At start the script checks `git check-ignore -q build/diag` and refuses if that path is not ignored (**not verified** that `build/` is ignored).

| Id | Package | Label (`app_name`) | versionName / code | Payload |
|---|---|---|---|---|
| `diag` | `com.obamium.toaku.diag` | `BIB DIAG 0.31.1` | `0.31.1-diag.1` / 42 | `DIAG=1 BUILD_TAG=diag.1 OUT=build/diag/www/diag node tools/build-web.mjs` from the working tree (clean tree required, R0) |
| `v0311` | `com.obamium.toaku.v0311` | `BIB 0.31.1` | `0.31.1-side` / 42 | `assets/www/` unzipped **read-only** from the tracked `builds/toaku-desert-brawl.apk`: the owner's exact bytes, packaged with a fresh data directory |
| `v0310` | `com.obamium.toaku.v0310` | `BIB 0.31.0` | `0.31.0-side` / 41 | Payload of `0077c88` (below) |
| `v0300` | `com.obamium.toaku.v0300` | `BIB 0.30.0` | `0.30.0-side` / 40 | Payload of `2541464` (below) |

**Historical payloads:**

- **Preferred:** the APK blob committed at or before the commit, `git rev-list -1 <sha> -- builds/toaku-desert-brawl.apk`, then `git show <c>:builds/… > build/diag/src/<id>.apk`. Accept it only if `aapt dump badging` reads versionName 0.30.0 / 0.31.0. Then unzip `assets/www/*`. These are the shipped bytes. That such blobs exist is **not verified**.
- **Fallback:** `git archive <sha> | tar -x -C build/diag/src/<id>` (no worktree, so no `.git/worktrees` metadata), symlink `node_modules` only if `package-lock.json` is byte-identical (else `npm ci` there), then `OUT=… node tools/build-web.mjs` in that tree.
- **Guard:** that build's `optional:` imports turn a missing asset into **empty data silently** (`build-web.mjs:31–41`). The script therefore lists `git grep -n "optional:" <sha> -- src` and refuses if any target is absent from the archive. It also prints each `world/*.js` size for comparison with the report's census of A and B.

**Per variant:**

1. `stage=build/diag/stage/<id>`.
2. Copy `android/res` into it and rewrite `res/values/strings.xml`'s `app_name` with the label. Copy `android/AndroidManifest.xml` into it unchanged.
3. Put the payload in `stage/assets/www/`.
4. Run aapt:
   ```sh
   aapt package -f -m -J $stage/gen -M $stage/AndroidManifest.xml -S $stage/res -A $stage/assets -I tools/.cache/android-33.jar \
     --rename-manifest-package com.obamium.toaku.<suffix> --version-code <n> --version-name <name> --replace-version \
     -F $stage/app.unaligned.apk
   ```
   These flags were checked against this machine's aapt v0.2-debian `--help`: the rename turns the relative `.MainActivity` into `com.obamium.toaku.MainActivity` ("with the old package so that the code does not need to change"). The Java sources use no `R.` reference (checked by grep), so the R package does not matter.
5. Same Java steps as `build-apk.sh:94–97`: `javac` → `dalvik-exchange` → `aapt add`.
6. `zipalign -f -p 4`.
7. `apksigner sign --ks tools/.cache/debug.keystore --ks-pass pass:android --key-pass pass:android --min-sdk-version 24 --out build/diag/apk/BIB-<id>.apk`.
8. `apksigner verify --print-certs` (the cert digest is public; R15 expects `cbb7057b…`).
9. `aapt dump badging`: assert package, label and version.

**Keystore rules:** the script **refuses to run without the existing keystore** and never generates one, unlike `build-apk.sh:101–104`. It never copies the keystore, `cat`s it or runs under `set -x`.

**Outputs:**

- `build/diag/apk/BIB-diag.apk`, `BIB-v0311.apk`, `BIB-v0310.apk`, `BIB-v0300.apk`
- `build/diag/apk/MANIFEST.txt`: per APK, the package, label, version, payload source (commit or APK blob), SHA-256 of the APK and of `game.js`, and the cert digest
- Not committed

**Install:** `adb install BIB-*.apk` (four new packages; the owner's `com.obamium.toaku` is untouched).

**Stage 1 must note** that each package has its **own WebView storage**:

- a fresh save; the island clock starts at 14:48;
- mode Balanced, PERF off;
- each is a separate entry in `chrome://inspect`.

---

## 6. The headless identity check: `tools/matanui/identity.cjs`

**Inputs:**

- reference = `assets/www` unzipped from `builds/toaku-desert-brawl.apk` (the owner's 0.31.1);
- candidate = `build/diag/www/diag` (`DIAG=1`) and, as a second candidate, a `DIAG=0` build.

Before frames, the tool checks:

- `world/*.js` byte-identical between reference and candidate. A mismatch means a toolchain difference, so it stops.
- The `DIAG=0` `game.js` contains none of the diag marker strings (e.g. `bib.diag.msaa`). This proves esbuild dropped the gated code.

**Procedure** (the same Chromium binary, flags and machine for both; perflab's launch args):

1. Fresh context per build, viewport **1316×823, deviceScaleFactor 1**, so the game's own `drawRatio` gives the tablet's 1027×642. `addInitScript` installs, identically in both builds:
   - a seeded `Math.random` (mulberry32, seed 1);
   - a virtual clock for `performance.now`/`Date.now`, advanced only by the harness (1000/60 per step).

   Without these, camera shake, particles and any time uniform make two runs differ.
2. `__game.manual = true`, then `enterWorld('toaku','ta_beach')`. Then `map.sky.setHour(10, true)` and `map.day.pause(true)`; both exist in 0.31.1 and the profile is fresh, so nothing persists. Hide `#hud` (the canvas hash ignores the DOM anyway).
3. At each lab stop (`CONFIG.perf.bench.lab.stops`):
   1. `perfManager.benchHost.place(stop)`, then `view(yaw)` (both builds expose them: `main.js:2687`).
   2. Exactly **N = 150** `step(1)` calls.
   3. `renderOnly()`, then `gl.readPixels(0,0,w,h,RGBA,UNSIGNED_BYTE)` **in the same task** (the default framebuffer is valid until it is presented); SHA-256 in Node; keep a PNG (sharp).
   4. `renderOnly()` again: it must hash the same (render purity).
4. Per stop, record:
   - `renderStats()`: calls, triangles, shadow calls and triangles, programs, geometries, textures;
   - the sorted `__game.programs()` cache keys;
   - **per-method GL call counts for one frame**: the harness wraps every function on the context instance identically in both builds, then unwraps.
5. Run the same at the ladder's floor: `pm.ladder.frozen = true; pm.ladder.level = 9; perfManager.applyLevels()` (exists in both, as perflab does) gives 616×385.
6. **Determinism baseline:** the reference run twice must give equal hashes, or the check is declared invalid for that stop.
7. **Pass:**
   - every hash equal;
   - counts, GL calls per method and program keys equal;
   - if a hash differs: the count of pixels over 8 levels and the maximum difference, against a threshold written *before* the run (R12).
8. **Restore test (candidate only):** at each stop, for every switch in §2, using `renderOnly()` only so the scene state does not move:
   1. note the hash, counts and program keys;
   2. switch on and render two frames;
   3. switch off and render;
   4. the hash, counts and **program key set** must equal those before.

   This catches a scissor left on, a stray `overrideMaterial`, objects left hidden, a lingering `RASTERIZER_DISCARD`, and programs not returning after `s:off`/`p:flat`. `hold(10)`/`hold(null)` is checked on `state.hour` and on the stored record.
9. **Advisory:** JS heap growth over 100 steps with `--js-flags=--expose-gc`, both builds equal within noise ("no extra allocation", not a proof of none).

Evidence goes to `production/qa/evidence/perf-recovery-stage0/identity/` (PNGs and JSON), hashed with `review-receipts.sh` (R13).

**What it cannot prove:**

- that the Mali draws the same pixels (the driver, ASTC — SwiftShader has no ASTC, so headless takes the **RGBA8** path — and the device's MSAA resolve);
- that frame **time** on the device is unchanged with switches off. That needs an **A B B A lab pair on the tablet**: the owner's app against `BIB-diag`, all off, inside R11's 10 % noise floor;
- the paced loop: manual stepping bypasses `pm.tick`/`frameDone`; the pure modules' unit tests cover it, plus a 10 s unpaced headless smoke with all switches off comparing the counters;
- the WebView, the compositor and the renamed shell;
- that a switch's on-state measures what its name says (that is interpretation: §8);
- that the long-task observer and the marks cost nothing *when on*.

---

## 7. Unit tests to write first (`node --test tests/unit/perf/`; 1,188 pass today, R1/R2)

| File | Cases |
|---|---|
| `diag-state.test.mjs` | Every switch is off at creation; `draw`, `measure`, `marks` false. Each kind on/off flips `draw` and the last off clears it. Probes are exclusive (setting `tri` replaces `flat`). Shadows takes only on/pass/off. An unknown id is rejected. `ab(name,on)` / `ab(name,false)` restores the prior value, including one the user already set. `reset()` clears all. `snapshot()`/`describe()` say `all off` when off. Auto-freeze bookkeeping: on with the first switch, off after the last, never when already frozen by the user. `msaaWanted`: absent gives true, `'off'` gives false, a throwing store gives true. `quarterRect(w,h,0.5)`: centred integers, odd sizes, at least 1 px. |
| `perf-manager-diag.test.mjs` | (Fake bridge, as the existing tests.) `setForcedPace(20)` at 60 Hz gives fps 20, every 3. At 90 Hz with 60 on offer: the bridge asked for 60 and fps 20. At 90 Hz alone: 18, every 5. `'max'`: every refresh, the highest rate asked. A thermal cap lower than forced wins. `setForcedPace(0)` gives back the exact prior pacer fps, target and display request. `freezeAt(7)`: level 7 and frozen, `frame()` never moves it, `levels()` matches rung 7. `freezeAt(10)` lowers `effectiveMode` and `apply()` runs. `freezeAt(null)` restores the pre-freeze level, unfrozen, grace set. Benchmark on then off during a freeze restores level `n` and the freeze. Out-of-range values clamp. The existing `displayRateFor` cases still pass after the split. |
| `pacer.test.mjs` (+) | `measuredRate` equals the callback estimate while `hostHz` is set. `callbackMedianMs()` on a fixed series, with no allocation (the same scratch). |
| `diag-counters.test.mjs` | With a fake `gl`: counts per name; arguments, `this` and return values pass through; `undo()` deletes own wrappers of inherited methods and restores pre-existing own ones (the `capAnisotropy` precedent's two cases); a double install is guarded; a method not on the object is skipped; window totals roll correctly. |
| `long-tasks.test.mjs` | Ring overwrite order; `overlaps(t0,t1)` with touching and nested intervals; `matchStalls` with tasks arriving after the stall; an empty ring; 256+ entries. |
| `trace-marks.test.mjs` | With a fake `performance`: off means zero calls; begin/end gives `measure('bib:x', {start, end})` with the right numbers; the same options object on every call (no allocation); an unmatched `end` is ignored; `clearMeasures` every N frames. |
| `tex-bytes.test.mjs` | RGBA8 2D with and without mips (exact level sum); a 2D array × layers; ASTC 4×4 / 6×6 / 8×8 on non-multiple sizes (ceil); a compressed array; ETC2 RGB and RGBA; half and float; an unknown format counted as `unknown` with its count; `tally` grouping and totals. |
| `diag-kinds.test.mjs` | The water classifier on fake children (first is sea; `aFlow` with `renderOrder −19` is fresh water; other `aFlow` is lava; the rest are particles), matching perflab's rule. Kind resolution with missing map parts gives an empty list, not an error. |
| `day-hold.test.mjs` | `hold(10)`: hour 10 through `update(60)`, and `storage.setItem` never called. `save()` while held writes the pre-hold hour. `setHour` while held moves the held hour without saving. `hold(null)` brings back the pre-hold hour with paused and speed unchanged. `snap` is set on hold and release. Phase events still fire. |

Integration (`main.js` hooks, the panel) is proven by §6's restore test and one tablet screenshot per panel screen in `production/qa/evidence/perf-recovery-stage0/` (UI evidence rule).

---

## 8. Risks, and what I could not settle

**Risks**

1. **r170 internals are not verified this session**: `overrideMaterial`'s scope, `shadowMap.render` being called on every `render()`, the scissor reaching only the default framebuffer, `castShadow` changing programs without `needsUpdate`, and r170 calling `createFramebuffer` etc. on the context object. Each is a 10-minute read in `node_modules/three/src` before coding. The restore test (§6.8) catches any I got wrong.
2. **Readings, not proofs:**
   - FLAT loses vertex displacement and transparency;
   - NO RASTER may be optimised away by the driver (compare with CLEAR);
   - QUARTER may still bin all primitives on Mali;
   - SHADOWS OFF recompiles every lit program on toggle (seconds of hitch on Mali, twice per use).

   Each switch's label in the panel and in the DIAG report says what it removes and what it does not.
3. **Persisted state:** only MSAA. The state line, overlay and report headers print it, and RESET ALL clears it. The hour hold never saves; freeze and pace are memory only.
4. **Kind discovery:** falls, particles and the non-player fighters are **not verified**. A wrong bucket misattributes cost. The first discovery's object counts in the report expose it.
5. **The HUD switch** may hide touch controls or the pause button if the markup differs (**not verified**).
6. **Measurement perturbation while on:** the overlay's DOM writes (2 Hz), marks, the observer and GL wraps. Stage 1 should read costs with only the switch under test on, and with PERF off in the labs (report §14.2).
7. **Historical payload fidelity:** rebuilt payloads can silently lose `optional:` assets; the guard in §5 refuses, and the preferred source is the shipped APK blob.
8. **Side-by-side apps start fresh** (clock, mode, PERF, save). The procedure must equalise them, and the hour hold helps.
9. **The identity check is SwiftShader-only.** Device-time neutrality needs the A B B A pair on the tablet (§6).

**What I could not settle**

1. **"Shadow pass only".** I planned it as the existing `shadowpass` view: the redraw skipped and the last map still sampled. A separate SHADOWS OFF removes pass and sampling. If the owner meant "draw *only* the shadow pass", r170 filters shadow casters by the *main* camera's layers (**not verified**), so it needs another mechanism. I would not do it without the owner's answer.
2. **Build flag against always present** (§4.3): needs the owner's yes.
3. **Ownership** (agent rules): `build-web.mjs`'s flags and the packaging script are devops-engineer's. The panel's screens are tools-programmer's or ui-programmer's; the engine hooks and console framework are mine. The identity harness is QA's.
4. **Not verified:**
   - whether committed APK blobs exist for 0.30.0 and 0.31.0;
   - whether `build/` is git-ignored;
   - the tile-build site;
   - the pause-menu markup;
   - whether Perfetto captures WebView user timing;
   - whether Chromium reallocates the drawing buffer on a same-size `setSize`;
   - the Playwright version (the harness uses its own init script, not `page.clock`).

---

## 9. Order of work, exit, rollback

1. Unit tests (§7) red, then the pure modules (`diag.js`, `diagCounters.js`, `traceMarks.js`, `texBytes.js`, the `perfManager`/`pacer`/`daynight` additions) green. **One commit per module** (`feat(perf): …`, body `Story: perf-recovery stage 0`).
2. `config.js` block, then the `main.js` hooks and `diagHost.js` (with the r170 checks of §8.R1 first). Then the panel and the console (tools/ui-programmer).
3. devops-engineer: `build-web.mjs` flags and `build-diag-apks.sh`.
4. `identity.cjs` with the reference, both candidates and the restore test. R1, R2, and R4–R7 run against the `DIAG=1` and `DIAG=0` dists, given with `--dist`, never `dist/`.
5. Package, then hand to the owner: install next to the current app; the A B B A lab pair (diag all off against the owner's 0.31.1); a screenshot per panel screen.
6. **Exit:**
   - §6 passes;
   - the APKs install side by side;
   - the device pair is within noise;
   - the owner approves.

   Then the tag **`checkpoint/perf-recovery-stage-0`**. Each commit can be reverted alone. The tag `checkpoint/pre-perf-recovery-0.31.1` stays the full rollback.

## 10. Implementation log, part A (pure modules)

2026-12-14, engine-programmer. Tests first: the nine new test files and the two new pacer cases were run red (26 failures: missing modules and methods), then the modules were written until they passed. `npm test`: **1,260 pass, 0 fail** (1,188 before + 72 new). No existing expectation was changed.

### 10.1 Interface for part B

**`src/js/perf/diag.js`** (pure: no DOM, no THREE)
- `KINDS`: terrain, village, plants, props, structures, water, lava, falls, particles, sky, fighters, hud. `KIND_STATES`: off | both | main | shadow (hud takes off | both only). `PROBES`: flat, noise, discard, q0, q1, q2, q3, clear, tri, shadowonly. `SHADOWS`: on | pass | off. `DIAG_DEFAULTS`: `{ autoFreeze: true, paces: [0, 20, 30, 'max'], hour: 10 }`.
- `createDiag({ autoFreeze, freezer, msaa, paces, hour }) → D`.
  - `freezer = { hold(): boolean, release(): void }`. `hold` returns false when the ladder is not free (the benchmark runs, or `pm.heldAt !== null`); nothing is released later in that case.
  - `msaa`: the `msaaWanted()` reading taken at boot.
- Switch ids:
  - the 12 kinds, which also take `true`/`false` for both/off;
  - `probe`: null | a PROBES entry; 'off' means null;
  - `shadows`;
  - `pace`: 0, a number ≥ 0, or 'max';
  - `freeze`: null or a rung, rounded (pm clamps it);
  - `hour`: null or a number, wrapped into 0..24;
  - `msaa`, `counters`, `longTasks`, `marks`, `lines`: booleans only.
- `D.set(id, value) → boolean`: false, with nothing changed, for an unknown id or a value the switch does not take. Listeners hear real changes only.
- `D.get(id)`: the value, or undefined for an unknown id.
- `D.cycle(id)`: the next value in the switch's cycle. Covers kinds; probe (null included); shadows; pace (through `paces`); hour (null ↔ `hour`); booleans. Returns undefined for `freeze` and unknown ids.
- `D.ab(name, on) → boolean`. Names: `p:<probe>`, `s:pass`, `s:off`, `k:<kind>` (both passes), `k:<kind>:main`, `k:<kind>:shadow`.
  - On remembers the switch's prior value under that name; off restores it.
  - Any other name returns false, so `benchHost.ab`'s default still answers false for unknown views.
- `D.reset()`: every switch off except `msaa` (persisted; changing it needs a reload). Releases the automatic hold. Listeners hear each change.
- `D.onChange(fn(id, value, previous)) → stop`.
- `D.snapshot()`: plain data `{ allOff, kinds (non-off only), probe, shadows, pace, freeze, hour, msaa, counters, longTasks, marks, lines, autoHeld }`.
- `D.describe()`: `DIAG: all off`, or for example `DIAG: village hidden · water hidden (main) · probe flat · pace 20 · rung held 10 · hour 10 · long tasks`.
  - `rung auto-held` appears while the automatic hold is on; `msaa off` when MSAA is off.
  - `lines` is not listed.
- Frame fields. They are plain data properties, recomputed on every change; never assign them.
  - `draw`: a kind other than hud is on, or any probe.
  - `probeDraw`: the probe is clear, tri or shadowonly.
  - `discard`; `quadrant` (0..3, or -1); `twin` ('flat' | 'noise' | null).
  - `shadowPass`, `shadowsOff`, `hud`.
  - `measure`: longTasks or counters.
  - `marks`, `lines`.
  - `hideMain`, `hideShadow`: kind ids in KINDS order; the arrays are mutated in place.
  - `comparing`, `autoHeld`.
  - `discardArmed` is a free flag for the host's render wrappers.
- Auto-freeze:
  - Hold on the first comparison switch (any kind, hud included; any probe; shadows not on; pace not 0), when `autoFreeze` is set and `freeze === null`.
  - Release after the last comparison switch goes off, only if the hold is still the automatic one.
  - Setting `freeze` to a rung makes the hold the owner's.
- `msaaWanted(store, key) → boolean`: false only for 'off'. True when the key is absent, when storage throws, or with no store.
- `writeMsaa(store, key, wanted) → boolean`. Wanted: `removeItem`, so the context is made as today. Not wanted: `setItem(key, 'off')`. Returns false if storage throws.
- `quadrantRect(w, h, i, out?) → {x, y, width, height}`.
  - Whole buffer pixels, with GL's origin at the bottom left. q0 is top-left, q1 top-right, q2 bottom-left, q3 bottom-right.
  - The four tile the buffer exactly; for an odd side the right column or the top row is a pixel larger. Each has at least 1 px when w and h are at least 2.
  - three's `setScissor` takes CSS px and multiplies by the pixel ratio: divide by the ratio before passing these.
- `classifyWater(children, out?) → {sea, fresh, lava, particles}`: perflab's rule. aFlow is tested first (render order -19 is fresh, any other is lava); otherwise the first child is the sea and the rest are particles.
- `resolveKind(kind, world) → object[]`, with `world = { map: G.map, player, enemies, fighters, effects }`.
  - No nulls and no duplicates. Missing parts, hud and unknown kinds give [].
  - terrain: `map.tiles.group`. village: each `v.group`. plants: `map.cover.group`. props: `map.props.group`. structures: `map.structures.group`.
  - water: the sea and the fresh water. lava: the lava surfaces. falls: each village's `fx.falls`.
  - particles: `fx.flames`, `fx.smoke.mesh`, the water particles, and `effects`.
  - sky: `map.atmosphere.sky`.
  - fighters: `root || group || mesh` of the player, the enemies and the fighters.

**`src/js/perf/diagCounters.js`**
- `GL_COUNTED`: the §3.7 list. `createCounts(names) → { name: 0 }`.
- `countGlCalls(gl, names, counts) → undo`.
  - Each wrapper is an own property on the context: `counts[name]++; return orig.apply(this, arguments)`.
  - Skipped: a name the context lacks, `texParameterf`, and a method already counted (a second install adds nothing).
  - undo deletes the wrappers of inherited methods and restores the context's own methods. It is idempotent, and leaves a method alone if something wrapped it after.
- `class CounterWindow(names, { window = 10, slots = 64 })`: `sample(counts, tSeconds)`, `total(name)`, `delta(name)`.
  - `delta` is the growth over the last `window` s, measured from the newest sample at or before latest − window. With a shorter history it is measured from the oldest sample held.
  - Sampling allocates nothing.
- `class LongTaskRing(size = 256)`. Accessors take k = 0 for the oldest entry held.
  - `push(start, duration, blocking = 0)`, `count`, `pushed`.
  - `startAt(k)`, `endAt(k)`, `durationAt(k)`, `blockingAt(k)`.
  - `overlaps(a, b)`: strict; intervals that only touch do not overlap.
  - `maxDuration(since?)`, `countSince(since)`, `clear()`.
- `class StallRing(size = 256)`: `push(t0, t1)`, with the same accessors, `overlaps` and `clear`.
- `matchStalls(stalls, tasks, since = -Infinity, out?) → {stalls, main, offMain}`: stateless, re-evaluated at overlay time, so a task delivered after its stall matches on the next call.
- `observeLongTasks(PerformanceObserver, ring, loafRing = null) → stop | null`.
  - 'longtask' entries go into `ring`; 'long-animation-frame' entries, with blockingDuration, go into `loafRing` where `supportedEntryTypes` lists the type.
  - Returns null when nothing could be observed.

**`src/js/perf/traceMarks.js`**
- `SPANS`: frame, update, hud, render, shadow.
- `createTraceMarks(performance, { prefix = 'bib:', clearEvery = 120, spans }) → marks`.
- `marks.available`, `marks.on`.
- `marks.setOn(on) → on`. Off clears the game's measures and drops open spans. It cannot be turned on without `performance.measure`.
- `marks.begin(id, t?)`, `marks.end(id, t?)`.
  - Each pair makes one `measure('bib:<id>', opts)`, reusing one options object per span.
  - An unmatched end and an unknown id are ignored. A throwing `measure` is swallowed.
- `marks.frame()`: clears the measures by name every `clearEvery` frames.
- While off, nothing is called on `performance`.

**`src/js/perf/texBytes.js`** (imports `mipChain` and `astcBytes` from `gpuTextures.js`)
- `formatInfo(name) → {block, blockBytes} | {bpp} | null`.
- `textureBytes(desc) → bytes`; 0 for an unknown name.
  - desc: `{ name, width, height, levels = 1 (Infinity: the full chain) | sizes: [[w, h], ...], layers = 1, faces = 1, depth3d = false }`.
  - Block names: `ASTC4x4` … `ASTC12x12` at 16 B a block. ETC1, ETC2_RGB, DXT1 and RGTC1 at 8 B a 4x4 block. ETC2_RGBA, DXT3, DXT5, BPTC and RGTC2 at 16 B.
  - Texel names: RGBA8, RGB8 (counted as 4 B), RG8, R8, A8, L8 and LA8, each with 16, 16F, 32 and 32F variants. Also RGBA4, RGB5A1, RGB9E5, DEPTH16, DEPTH24, DEPTH32F, DEPTH24_8 and DEPTH32F_8.
- `describeTexture(t) → desc`.
  - Compressed: levels from `mipmaps[*].width/height`, with `mipChain` sizes where a level lacks them. Layers from `image.depth`. A cube has 6 faces.
  - Uncompressed: the name from format and type. Mips when supplied, or when `generateMipmaps` is set with a mipmapped minFilter.
  - 'unknown' for an unmapped format or a texture with no image.
- `tally(descs) → { byFormat: { name: { bytes, count } }, bytes, count }`: unknown formats are grouped as 'unknown' with 0 bytes.
- `formatTally(tally, unit = 1048576) → string`: largest first, unknown last. MB means MiB, the divisor `G.worldTextures.mb` uses.
- `framebufferBytes(w, h, samples = 0)`: w·h·8·max(1, samples), plus a w·h·4 resolve under MSAA.
- `renderTargetBytes({ width, height, colorBpp = 4, depthBpp = 4, samples = 0, layers = 1 })`: colour × samples × layers, plus depth × samples, plus a resolve under MSAA. A 1024² shadow map gives 8 MiB.

**`src/js/perf/diagFlat.js`** (imports `Material`, `ShaderMaterial`, `RawShaderMaterial` and `GLSL3` from three)
- `PROBE_MODES`: flat, noise.
- `probeUniforms() → { uProbeFrame: { value: 0 } }`: one object for every twin. Increment `value` once a frame while noise is on.
- `flatten(src, mode, { rgb = 0x808080, alpha = 1, glsl3 = true }) → string | null`.
  - Renames every `void main(` outside comments to `void probeMain(`.
  - Appends `PROBE_RGB` and `PROBE_A`, each guarded by `#ifndef`, then `void main() { probeMain(); <out> = vec4(PROBE_RGB, PROBE_A); }`. `<out>` is the shader's own `out vec4` if it declares one, else `gl_FragColor`.
  - noise adds `uniform float uProbeFrame;` and a uint hash of `uvec2(gl_FragCoord.xy)` and the frame; with `glsl3: false` the hash is a float one.
  - Returns null when there is no main; throws RangeError for any other mode.
- `makeTwin(orig, mode, uniforms = null, { rgb = 0x808080, alpha }) → Material | null`.
  - `alpha` defaults to 1, or 0.5 for a transparent original.
  - Returns null for a mode that is not a twin probe, a ShaderMaterial without main, or a copy that throws.
  - Ordinary material: `clone()` with the original's userData swapped for `{}` meanwhile; the twin gets `userData = { ...orig.userData }` and a copy of `defines`.
  - Its `onBeforeCompile` is wrapped: the original's step first, then `flatten`. For noise, `uProbeFrame` is added to `s.uniforms`.
  - `onBeforeRender` is forwarded only if the original has its own.
  - ShaderMaterial: built as decision 2 says, and flattened at once. If the original has its own `onBeforeCompile`, it is wrapped as for an ordinary material instead.
  - `customProgramCacheKey = orig.customProgramCacheKey() + '|probe-' + mode + '-' + rgbHex + '-' + alpha + '-1'`.
- `syncTwin(twin, orig) → boolean`.
  - Copies visible, opacity, alphaTest, map, alphaMap, side, transparent, blending, depthWrite, depthTest and colorWrite. Only values that differ are assigned; nothing is allocated.
  - **Returns true when the twin must be rebuilt**: `orig.version` moved since `makeTwin`, or `twin` is not a twin made here. Otherwise false.
- `twinInfo(twin) → { orig, mode, version, flattened } | null`.
  - `flattened` is null before the first compile, then true or false.
  - false means no main was left after the original's `onBeforeCompile`. The twin then draws as the original's step left it; report that material.

**`src/js/perf/perfManager.js`** (additions)
- `pm.setForcedPace(fps) → 0 | n | 'max'`. Any other value means 0, which releases the pace.
  - `apply()` order: benchmark, then forced, then the mode.
  - Forced: `want = min(n, the thermal cap's fps)`. 'max' means the cap's fps if there is a cap, else every refresh.
  - The display is asked for `displayRateForFps(want)`, or for the highest offered rate under 'max'. `displayRateFor(m)` is now `displayRateForFps(wantOf(m))`.
  - While forced, the ladder's framerate rung is ignored.
- `pm.freezeAt(n) → rung | null`.
  - Clamps to 0..RUNGS.length and rounds. A non-number leaves the hold as it is.
  - A second freeze keeps the level from before the first.
  - `freezeAt(null)` restores that level, unfrozen (unless the benchmark runs), with grace, and applies.
- Getters `pm.forcedPace`, `pm.heldAt`.
- `setBenchmark(on)`: `ladder.frozen = benchmark || held !== null`. When it ends, `ladder.level = held` if a freeze is on.
- `setMode(m)` during a freeze: the ladder resets as today, then the held rung is put back. The level to return to becomes 0.

**`src/js/perf/pacer.js`**
- `pacer.measuredRate`: `_est`, the snapped p10 estimate, kept even under the host's word.
- `pacer.hostRate`: `hostHz`.
- `pacer.callbackMedianMs()`: the median of the callback intervals held. With an even count, the mean of the two middle values; 0 before any interval. It works in `scratch` and leaves the ring as it is.

**`src/js/world/daynight.js`**
- `day.hold(h) → hour | null`.
  - A number holds the clock there, wrapped into 0..24. null or undefined releases it, back to the hour from before the hold. Anything else is ignored.
  - Hold and release both set snap and call `place()`, so 'phase' events fire.
- `day.held`: null, or the hour held.
- While held:
  - `update()` calls `place()` and returns false: no advance, no save countdown.
  - `setHour` and `shift` move the held hour without saving.
  - `save()` writes the hour from before the hold.

### 10.2 Deviations from the plan
1. Probes follow the merge. `q0`..`q3` (`quadrantRect`) replace `quarter`, and `noise` and `shadowonly` are added. §3.7's `scissor: 0.5` is now unused. The cost lab's `'p:quarter'` must become `'p:q0'`..`'p:q3'`: an unknown view returns false.
2. hud is a kind but takes only off | both, since it has no passes. It does not set `draw` (it is DOM only), but it does start the auto-freeze.
3. `describe()` writes `rung held N` for the freeze and `hour N` for the hour, because §3.6's `held 10` could mean either. It leaves out `lines`.
4. `D.measure` is longTasks or counters; the plan names only the stall feed.
5. Trace marks reuse one options object per span, not two: `measure()` reads the numbers during the call. They clear the measures by their 'bib:' names, not with a bare `clearMeasures()`, so no other code's measures are removed.
6. The twin's program key carries the colour and alpha: `|probe-<mode>-<rgb>-<alpha>-1`, not `|probe-<mode>-1`. PROBE_RGB and PROBE_A are baked into the source. Two twins under one original key with different alpha, or a changed flatColor, would otherwise share one program.
7. Ordinary twins also copy `orig.defines`. r170's `MeshStandardMaterial.copy` resets defines to `{ STANDARD: '' }` (checked), so a plain clone loses a game material's own defines and compiles a different program.
8. A ShaderMaterial with its own `onBeforeCompile` is flattened inside a wrapped `onBeforeCompile`, after the original's step, not at build time; a step that edits `void main()` still finds it. A constructor that needs arguments falls back to ShaderMaterial or RawShaderMaterial.
9. noise in a GLSL ES 1.00 raw shader uses a float hash, since that version has no uint. `uProbeFrame` is a float uniform.
10. `setMode` during a freeze keeps the held rung. This is not in the plan; without it, a mode change set the frozen ladder's level to 0.

### 10.3 three r170 facts verified (node_modules/three 0.170.0)
- `Material.copy` deep-copies userData through JSON (Material.js:518). `customProgramCacheKey()` defaults to `this.onBeforeCompile.toString()` (:122–124).
- `getProgram` runs `onBeforeCompile(parameters, renderer)` only for a program key not yet compiled for that material, right after `parameters.uniforms = getUniforms(material)` (WebGLRenderer.js:1687–1689).
  - `getUniforms` gives a clone of ShaderLib's uniforms for built-in materials, and `material.uniforms` for ShaderMaterials.
  - The key includes `material.customProgramCacheKey()` (WebGLPrograms.js:361, 411).
- WebGLProgram, non-raw shaders (:858–874): `#version 300 es` is added. `pc_fragColor` and `#define gl_FragColor pc_fragColor` are added unless glslVersion is GLSL3.
- WebGLProgram, raw shaders (:498): the `#version` line comes from glslVersion only.
- `ShaderMaterial.copy` clones the uniforms, textures included.
- `MeshStandardMaterial.clone()` drops custom defines (checked in node).
- `CompressedArrayTexture.image` is `{width, height, depth}`. `DataArrayTexture` defaults to no generated mips. A plain `Texture` defaults to generateMipmaps with LinearMipmapLinearFilter.
- Drawing a transparent DoubleSide material adds 2 to its `version` per draw (three's two-pass side flip); measured in headless Chrome.

### 10.4 Verification beyond the unit tests (headless Chrome, SwiftShader WebGL2, three r170)
- 22 twins were compiled, in flat and noise. Originals:
  - MeshStandardMaterial with a sway `onBeforeCompile` and its own define;
  - MeshLambertMaterial, transparent DoubleSide;
  - MeshBasicMaterial, MeshPhongMaterial, MeshPhysicalMaterial;
  - ShaderMaterial in GLSL 1 style, with fog;
  - ShaderMaterial GLSL3 with its own `out`;
  - RawShaderMaterial GLSL1 and GLSL3;
  - SpriteMaterial, PointsMaterial.
- All 22 compiled, linked and ran, and all were flattened.
- The flat twin's pixel reads exactly 128,128,128. Tone mapping and the colour-space step run inside probeMain, so their result is overwritten.
- Noise differs per pixel and per `uProbeFrame`.
- Making the twins changed no original's `version`. The originals' programs stayed the same: 14 programs, the same cache keys. §0's "no program cache-key change" holds for diagFlat.
- The five modules bundle with esbuild at the web build's target (chrome80).

### 10.5 Notes for part B
- Rebuild churn. Suppose an original is drawn anywhere while its twin is in use: another render call that frame, or a scene outside the swap. If it is transparent DoubleSide, its version moves by 2 per draw, and `syncTwin` asks for a rebuild every frame. Swap it in every pass that draws it, or rate-limit the rebuilds.
- Per-pass hiding needs two seams: hide `hideShadow` around `sm.render`, and `hideMain` around the main pass. Kinds overlap: a village's group holds its falls and flames.
- The island's waterfalls are faces of the fresh-water and lava flow meshes (water.js header), not objects of their own.
  - `falls` is therefore only the villages' `fx.falls`.
  - The falls' spray sprites (water.js:924) are in `particles`.
- The effect systems' roots (`fx`, `fire`, `elements`; main.js:150–152) are not resolved here. Pass their scene roots in `world.effects`.

## 11. Implementation log, part B1 (host, console, hooks)

2026-12-14, engine-programmer. New: `src/js/perf/diagHost.js`. Changed: `src/js/main.js` (hooks only), `src/js/config.js` (`CONFIG.perf.diag`), `tools/build-web.mjs` (`__DIAG__`, `BUILD_TAG`). Part A's files are unchanged. `src/js/diagPanel.js` (B2) can sit on `diagHost.console`, `diagHost.D.onChange`, `diagHost.lines(r)` and `diagHost.refused`.

### 11.1 What is where
- **build-web.mjs**: the main bundle's define gets `__DIAG__` (`'true'` only with `DIAG=1`) and `__BUILD__` = version + `+${BUILD_TAG}` when set. The world-data builds are untouched.
- **config.js**: `const DIAG = typeof __DIAG__ !== 'undefined' && __DIAG__` is the module's first statement. `perf.diag: DIAG ? {...} : null` sits after `bench` and before `sim`. It holds §3.7's keys without `scissor`, plus `twinRebuildEvery`, `longTasks.heap`, `burst {frames, settle, max}` and `labs {cost, kinds, passes, burst}`. Every value carries a comment.
- **main.js**: every hook is `if (__DIAG__ ...)`.
  - The renderer's `antialias: !(__DIAG__ && !msaaWanted(journeyStore(), msaaKey))`.
  - Counters from boot (`resize`, `realloc`, `applyLevels`).
  - Seam B in the `sm.render` wrapper, guarded by `diagSeam && a[1] === scene`.
  - The effect systems' scene objects, lights left out.
  - The overlay's `lines` spread.
  - `G.worldTexturesError`.
  - The `bib:hud`, `bib:update` and `bib:frame` spans, and the per-frame `frameHook` (stalls, heap, BURST LAB).
  - Seam A, `renderMain` and the `finally` in `renderFrame`.
  - `benchHost.ab`'s default.
  - `benchOver`: `endBench` stores under `benchOver.storeKey || labCfg.storeKey`, titles the screen `DIAG LAB`, adds the context header line, and calls `labEnded`.
  - `__game.diag`, `window.__diag`.
- **diagHost.js**: seams A and B; the kinds, probes, shadows, hour, GO, pace, freeze and auto-freeze freezer; MSAA; counters; long tasks; marks; texture census; `burst(n)`; the DIAG LABs; overlay lines; report; the console.
  - `state()` has exactly the promised shape.
  - Startup assert `listsOk`: `renderLists.get`, `properties.has/get`, `info.programs`. Without it, flat, noise, shadowonly and shadows off refuse, and the overlay shows why.

### 11.2 Deviations and decisions
1. **main.js uses `__DIAG__` bare, not `const DIAG`.** esbuild 0.24 inlines a top-level `const` only while it is in the module's leading run of declarations. An import, or any earlier non-declaration statement, ends that run. Measured: with `const DIAG` after main.js's imports, the DIAG=0 bundle kept all the diag code behind `var En=!1`. Only build-web.mjs bundles main.js, and it always defines `__DIAG__`. config.js, which Node imports, keeps the guarded const as its first statement, which folds to `diag:null`.
2. **shadows 'off' = `castShadow = false`** on the lights that cast (the coordinator's correction; `shadowMap.enabled` is left alone). The restore is exact:
   - (a) Every material drawn while off is noted at seam B, with its program keys as they were before that frame's draw, plus the start set of programs. On restore, each entry not in both is deleted and released as `WebGLPrograms.releaseProgram` does. A material whose current program was released gets `__version = -1`, so its next draw takes a program again.
   - (b) Then one render with the pass skipped and `RASTERIZER_DISCARD` on, which draws nothing. three sets up a frame's lights after its shadow pass. Without this render, the first pass after the restore drew the depth materials under the no-shadow light state and compiled 2 depth programs that 0.31.1 never makes. Measured at TK COURT: programs 91 → 98 → 93 without it, 91 → 98 → 91 with it. No game object or material hooks `onBeforeRender`/`onAfterRender` (grep), so this render moves nothing.
3. **The freezer refuses** when `pm.ladder.frozen` is already set by anything: the benchmark, the owner, or a harness (identity.cjs's floor size freezes it directly). Otherwise the release would have unfrozen a ladder it never froze.
4. **GO** holds the hour and sets the owner's freeze at the current rung. `freeze(null)` or `reset()` releases it. It does not use the automatic hold.
5. **The BURST LAB runs on the lab machinery.** `burst()` runs at the first frame of each view's measure step (abMeasure 1 s). The lab's interval figures for that view include the burst; the report's burst table is the result.
6. **Kinds:**
   - A root that is or holds a light is left out and counted in the report. Hiding it would change three's light hash and recompile every lit program.
   - 'both' uses the lab's pattern: the visibility is recorded once and the hide is re-asserted at seam A every frame. If the lab hides the same object, the record comes from the lab's record, and a release while the lab still hides it updates the lab's record. Whichever releases last puts back the original visibility.
   - 'main' and 'shadow' hide only around their pass, then put back the value the island set that frame.
   - Seam B acts once a frame.
   - A kind's roots are resolved the first time it is switched on and cached until the map changes. 'fighters' therefore misses anything spawned later on the same map. 'particles' is the effect systems' scene objects captured at boot (fx, fire, Bohrok elements; lights left out), so transient effect objects created later are not in it.
7. **Scissor:** each side is passed as `(px + 0.25) / pixelRatio`. three rounds at `setScissor` and floors at `setRenderTarget(null)`, and both land on part A's integer box. Checked once against `SCISSOR_BOX`: exact at 1027x642. Restored through `setScissor`, `setScissorTest` and `setRenderTarget(current)`.
8. **Part A's dead data in the DIAG=0 bundle.** esbuild keeps a module's impure top-level statements (`Object.freeze`, `new Set`, `Symbol`, `WeakMap`, the format tables) even when nothing calls the module. Part A's initialisers therefore stay in the DIAG=0 `game.js`: about 2.2 KB, no behaviour, none of B1's markers. As a result, DIAG=0 `game.js` is not byte-identical to a HEAD build (13,112,476 vs 13,110,310 B). diagHost.js's own top level is literal-only for this reason; a template literal `${HUD_CLASS}` also counted as impure.
9. **Markers:** `'bib:frame'` is a literal in neither build (traceMarks joins `'bib:'` and the span id at run time), so `'bib:'` is used.
10. **Not in the overlay:** the tile-build counter (terrainTiles.js is out of scope).

### 11.3 three r170 internals relied on (all behind `listsOk`)
- `renderLists.get(scene, 0)`: opaque, transmissive and transparent lists.
- `properties.get(m)`: `.programs` (key → program), `.currentProgram`, `.__version`.
- `info.programs` is `programCache.programs`; a program's `usedTimes` and `destroy()`.
- The order inside `render()`: projectObject, then `shadowMap.render(lights, scene, camera)`, then `setupLights`, then the passes.
- `state.enable/disable` is a cached capability switch.
- `setScissor` rounds; `setRenderTarget` floors.

### 11.4 Proofs
- **`npm test`**: 1,260 pass, 0 fail.
- **Builds:**
  - `DIAG=1 BUILD_TAG=diag.1 OUT=build/diag/www/diag-b1`: `0.31.1+diag.1`, game.js 13,150,478 B.
  - `OUT=build/diag/www/diag0-b1` (DIAG=0): game.js 13,112,476 B. Its world/*.js (matanui.js, matanui-tex.js, matanui-gpu.js), index.html, style.css and ui/* are byte-identical to 0.31.1's (build/diag/www/ref; the harness's file table).
- **Markers.** Absent from the DIAG=0 `game.js`, present in DIAG=1: `bib.diag.msaa`, `bib.diaglab`, `__diag`, `DIAG LAB`, `DIAG report`, `twinRebuildEvery`, `worldTexturesError`, `labHeader`, `labEnded`, `seamA`, `postShadow`, `renderMain`, `probeMain`, `RASTERIZER_DISCARD`, `bib:`, `context: MSAA`, `program uses released`, `left as is`, `diag-hud-off`.
- **Probes headless at TK COURT** (1027x642; evidence `production/qa/evidence/perf-recovery-stage0/probes/tk-court-*.png`, 25 files).
  - Each item was switched on, drawn twice, and switched off. Every item came back to the base hash, calls and program count (base: 159 calls, 24 shadow, 91 programs).
  - On:
    - flat and noise: 111 programs, 28 originals twinned, none left as is, no rebuilds.
    - clear: 0/0. tri: 1 call, 1 triangle. shadowonly: 0 main, 24 shadow.
    - q0–q3: the four quadrants; the scissor is exact.
    - village: 135 calls, 3 shadow.
    - props: 102 calls. terrain: 118 calls.
    - particles: 121 roots / 132 drawables.
    - Observation, not acted on: with plants, structures or water set to 'both', the full-frame hash equals the base frame. Plants are not drawn at this stop. Water drops 12 calls (159 → 147) and structures drop 2 (→ 157) without changing a pixel of the 1027x642 frame.
    - shadows pass: 0 shadow calls.
    - shadows off: 4 lights, 98 programs while on, back to 91.
  - Also checked: `burst(10)`, `textures()`, `counters()` and `report()`; `reset()` gives back the base frame; `lab('nope')` returns false.
- **Identity (tools/matanui/identity.cjs)** against build/diag/www/ref (0.31.1, the APK's assets/www; two reference runs), at the full and floor sizes and the four stops. `<scratch>` = `/tmp/claude-0/-home-user-Obamium-and-Maddoc/bd6aa516-b9cf-5f2e-b4f4-d0cb77bc8621/scratchpad`. The markers file holds the 19 strings above.
  - **DIAG=0: PASS** (exit 0). Command: `node tools/matanui/identity.cjs --cand build/diag/www/diag0-b1 --label diag0 --markers <scratch>/markers.txt --markers-live build/diag/www/diag-b1 --out <scratch>/id-diag0` (log `<scratch>/id-diag0.log`, report `<scratch>/id-diag0/identity-diag0.json`).
    ```
    markers (19 from <scratch>/markers.txt): none in diag0/game.js; all present in build/diag/www/diag-b1/game.js
      [full] buffer: ref#1 1027x642, ref#2 1027x642, diag0 1027x642 (the plan expects 1027x642: as expected)
      [full] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag0 91
      [full] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [full] TK COURT       PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [full] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [full] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] buffer: ref#1 616x385, ref#2 616x385, diag0 616x385 (the plan expects 616x385: as expected)
      [floor] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag0 91
      [floor] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] TK COURT       PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
    VERDICT PASS: every hash equal; renderStats, GL calls per method, program keys, buffer sizes and program counts equal (1438.8 s)
    ```
  - **DIAG=1 with `--restore`: incomplete. A container restart at about 00:16 UTC killed it; by the coordinator's instruction it was not re-run.** Command: `node tools/matanui/identity.cjs --cand build/diag/www/diag-b1 --label diag1 --restore --out <scratch>/id-diag1`. Log: `<scratch>/id-diag1.log`. The run died at log line 308 with `page.evaluate: Target page, context or browser has been closed` (identity.cjs:397 `snap`, in `restorePass`) and wrote no JSON.
    - **Full size: PASS.** The harness's verdict lines are log lines 232–237. All four stops PASS (`ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=`), the buffers are 1027x642 as expected, and programs.length after the run is 91 in all three runs.
    - **Floor size: no verdict.** At all four stops, diag1's values equal ref#1's and ref#2's (log lines 242–255): hash, calls, triangles, shadow, programs 91, geo, tex, GL calls and methods, and the random count. The floor PASS lines and the VERDICT come after the restore pass, so they were never printed.
    - **Restore: 255 of 255 items `restored`, 0 NOT RESTORED, no notes.** That is 51 items a stop (4 switches; 34 kind states, 11 kinds × both/main/shadow plus hud × both; 10 probes; shadows pass and off; hour 10), at 5 of the 8 stop-size pairs: the four full-size stops and the floor size's TK ARRIVAL. The floor restore at TK COURT, TK LAVA FALLS and BEACH TO TK did not run. The full DIAG=1 identity with `--restore` is a proof for part B2's final build, which QA re-runs on the final source.

## 12. Implementation log, part B2 (the DIAG panel)

2026-12-15, engine-programmer. New: `src/js/diagPanel.js`. Changed: `src/js/main.js` (one import beside B1's, one DIAG-guarded wiring block after the host's, a DIAG-guarded first line in `window.__backPressed`) and `src/js/perf/diagHost.js` (the review fix F1 below, nothing else). The rest of diagHost.js, part A's modules, index.html and style.css are unchanged: the panel injects its own DOM and one `<style>`.

### 12.1 What is where
- **diagPanel.js**, `createDiagPanel(o)`: a view over `diagHost.console`. Every tap calls console methods, then `draw()` repaints every button and note from `state()` (the state line also from `D.describe()` and `D.snapshot()`).
  - At start (DIAG builds only): `button#btn-diag.chip-btn` after `#btn-lab`. It reads `DIAG: OFF`, or `DIAG: ON` in red while `D.snapshot()` is not all off or the DIAG lines are on.
  - Also at start: one `<style id="diag-panel-style">`, every rule under `#diag` or `#btn-diag`; one `D.onChange` listener, which sets that label and nothing else. No rAF, timer or observer; nothing three.js.
  - On the first open: `div.screen#diag` appended to body. `setScreen('diag')` opens it; CLOSE and `back()` call `setScreen('pause')`.
  - Layout: rows 1–11 of §4.1; z-index 9002, over the PERF overlay (9000) and the bench banner (9001); scrolls (`touch-action: pan-y`); buttons ≥ 48 px; one column under 760 px wide.
  - Buttons carry `data-act` / `data-arg`, rows `data-row`; the evidence script clicks by them.
- **main.js**: `const diagPanel = __DIAG__ ? createDiagPanel({...}) : null;`. It is given the console, `D`, `refused`, the lab stops, `CONFIG.perf.diag`, `RUNGS`, `rung()` (`pm.ladder.level`) and `island()` (`G.openWorld`, `map.openWorld`, `G.player`). It also gets `setScreen`, the PERF button's own path (`perf.toggle(); perfLabel()`), `device.share` and `navigator.clipboard.writeText`. `__backPressed` asks `diagPanel.back()` first.
- **diagHost.js, review fix F1.** `offRestore()` sets `relightDue` instead of calling `lightsNow()`. `recompute()` keeps `hook` on while it is set, and `seamA()` begins with the relight. The discarded render now shares the task of the next main-scene frame's own render. A tap (SHADOWS OFF → ON, RESET ALL) therefore no longer leaves an implicitly cleared buffer to be presented when no frame follows at once: the pacer skips a refresh, or the paused scene is clean.

### 12.2 Decisions
1. **Kind labels.** off `TERRAIN`; both `TERRAIN: HIDDEN`; main `TERRAIN: MAIN ONLY`; shadow `TERRAIN: SHADOW ONLY`. 'main' and 'shadow' name the pass the kind is hidden from, as diag.js does. `: HIDDEN` was added so that off and both differ in words, not only in colour. The row's note spells out the cycle.
2. **Colours.** Red means not as 0.31.1: a kind, a probe, shadows other than ON, a pace, a hold, the hour, a measure, MSAA off. Cyan marks the default when it is selected: NONE, ON, PACE MODE, LADDER FREE, HOUR FREE, MSAA ON.
3. **DIAG: ON counts the DIAG lines too.** `describe()` does not list them, so the state line adds `· lines`.
4. **LADDER.** HOLD holds the current rung, or the held one. − and + step from the held rung, or from the current one when free, within 0..10. The note names the rung (0 FULL, n `RUNGS[n−1]`) and says whether it is free, held or auto-held.
5. **MSAA.** The first tap arms the button (`TAP AGAIN TO RELOAD`, with a red note); the second calls `msaa(on)`. Any other tap, CLOSE or reopening cancels. There is no timer.
6. **GO and RUN** are disabled unless the island is loaded; the reason is in the row's note. HOUR stays enabled.
7. **REPORT.** SHARE uses `device.share`, else the clipboard; COPY uses the clipboard. The promise's outcome is shown: COPIED or COPY FAILED.
8. **Errors.** A console call that throws shows `ERROR (<act>): …` under the state line, because the tablet has no remote debugging.
9. **diagPanel.js's top level is functions only.** The CSS comes from a function, so esbuild drops the whole module from DIAG=0 (as §11.2 item 8 found for top-level statements).

### 12.3 Proofs
- **`npm test`**: 1,260 pass, 0 fail.
- **Builds** (the final source):
  - `DIAG=1 BUILD_TAG=diag.1 OUT=build/diag/www/diag-b2`: `0.31.1+diag.1`, game.js 13,163,561 B, SHA-256 `529c4b63f9ef49a09143ba7d526606b6142c13ebbceedbc74ce90890d26edc32`.
  - `OUT=build/diag/www/diag0-b2` (DIAG=0): game.js 13,112,476 B, SHA-256 `936c679cf5c450972d6ff9936ba7a4b6e2a7d70236ac23f490b1dcccb5a0766a`. It is byte-identical (`cmp`) to B1's `diag0-b1/game.js`, so nothing of part B2 is in it.
- **Markers.** 32 in one file: B1's 19 and B2's 13 (`btn-diag`, `diag-panel`, `TAP AGAIN TO RELOAD`, `COUNT TEXTURES NOW`, `SHARE DIAG REPORT`, `COPY DIAG REPORT`, `PASS SKIPPED`, `ONE TRIANGLE`, `NO RASTER`, `RESET ALL`, `recompiles: wait 3 s`, `DIAG: OFF`, `dg-row`). None is in diag0-b2's game.js; all are in diag-b2's (`grep -F`).
- **Identity (tools/matanui/identity.cjs)** against build/diag/www/ref (0.31.1, the APK's assets/www; two reference runs), at both sizes and the four stops, no `--only`, on the two builds above. `<scratch>` is as in §11.4.
  - Both runs were one background job, run one after the other from 00:38 to 01:40 UTC.
  - Copied into `production/qa/evidence/perf-recovery-stage0/identity/`: `identity-ref-vs-diag1.txt/.json`, `identity-ref-vs-diag0.txt/.json` and `diag-markers.txt` (the 32 markers). Each .txt is the harness's output as logged.
  - **DIAG=1 with `--restore`: PASS** (exit 0). Command: `node tools/matanui/identity.cjs --cand build/diag/www/diag-b2 --label diag1 --restore --png none --out <scratch>/id-b2-diag1`.
    ```
      [full] buffer: ref#1 1027x642, ref#2 1027x642, diag1 1027x642 (the plan expects 1027x642: as expected)
      [full] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag1 91
      [full] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [full] TK COURT       PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [full] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [full] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [floor] buffer: ref#1 616x385, ref#2 616x385, diag1 616x385 (the plan expects 616x385: as expected)
      [floor] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag1 91
      [floor] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [floor] TK COURT       PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [floor] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [floor] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
    VERDICT PASS: every hash equal; renderStats, GL calls per method, program keys, buffer sizes and program counts equal (2358.0 s)
    ```
  - **Restore: 408 of 408 items `restored`**, 0 NOT RESTORED, none with a note. That is 51 items a stop at all 8 stop-size pairs: the 4 switches, 34 kind states, 10 probes, shadows pass and off, hour 10. Shadows off -> on, now drawn through the deferred relight (F1), is `restored` at all 8 stop-size pairs.
  - **DIAG=0 with the markers: PASS** (exit 0). Command: `node tools/matanui/identity.cjs --cand build/diag/www/diag0-b2 --label diag0 --png none --markers <scratch>/b2-markers.txt --markers-live build/diag/www/diag-b2 --out <scratch>/id-b2-diag0`.
    ```
    markers (32 from <scratch>/b2-markers.txt): none in diag0/game.js; all present in build/diag/www/diag-b2/game.js
      [full] buffer: ref#1 1027x642, ref#2 1027x642, diag0 1027x642 (the plan expects 1027x642: as expected)
      [full] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag0 91
      [full] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [full] TK COURT       PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [full] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [full] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] buffer: ref#1 616x385, ref#2 616x385, diag0 616x385 (the plan expects 616x385: as expected)
      [floor] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag0 91
      [floor] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] TK COURT       PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
    VERDICT PASS: every hash equal; renderStats, GL calls per method, program keys, buffer sizes and program counts equal (1307.2 s)
    ```
  - **No closing `NOTE (reported, not judged)` line** in either run: both JSON verdicts have `reasons: []` and `notes: []`.
  - Every build, the references included, logged 5 console warnings at each size, all SwiftShader's `GPU stall due to ReadPixels`.
- **Panel evidence.** Script `<scratch>/panel.cjs` on build/diag/www/diag-b2: headless Chromium, SwiftShader, the real game loop. Log `<scratch>/panel-drive.log`. 19 PNGs are in `production/qa/evidence/perf-recovery-stage0/panel/`:
  - at both 1316x823 and 915x412:
    - `pause-diag-off-*` and `pause-diag-on-*`;
    - `panel-all-off-*` (the top) and `panel-all-off-end-*` (scrolled to the end);
    - `panel-kind-on-*` (TERRAIN: HIDDEN, the state line red);
    - `panel-probe-flat-*`, `panel-msaa-confirm-*`, `panel-census-*`;
  - at 1316x823 only:
    - `panel-msaa-off-1316x823.png` (after the reload);
    - `lab-result-kind-lab-1316x823.png`;
    - `panel-arena-go-disabled-1316x823.png`.
  - The lab result is a short KIND LAB: the script cut its views to `base, k:sky` (4 stops, 82 s). The screen is titled DIAG LAB.
  - There are 55 buttons; the shortest is 48.0 px tall. The content is 1,011 px tall in 823 px and 1,085 px in 412 px, so the panel scrolls at both sizes.
- **Every row by DOM clicks** (Playwright's pointer clicks, `state()` read after each): all passed, with 0 page errors.
  - VIEW: GO TK COURT gives hour 10 and freeze 10 (the headless ladder sat at rung 10). HOUR FREE gives null and HOUR FIXED 10:00 gives 10; LADDER FREE gives freeze null.
  - KINDS: all 12 go through their cycles. For example TERRAIN: HIDDEN (both), then MAIN ONLY (main), SHADOW ONLY (shadow), TERRAIN (off). HUD: HIDDEN, then HUD.
  - SHADOWS: off, pass, on, off, on.
  - PROBE: all 10 by their labels, then NONE gives null.
  - PACE 20, 30, MAX and MODE give 20, 30, 'max' and 0.
  - LADDER: HOLD gives 10, − gives 9 (`HOLD 9: RESOLUTION3`), + gives 10 again (+ is disabled at 10), FREE gives null.
  - MEASURE:
    - DIAG LINES turns lines on; the PERF button reads PERF: ON and the overlay is there.
    - COUNTERS, LONG TASKS and TRACE MARKS each go true.
    - COUNT TEXTURES NOW shows `census now: tex RGBA8 72.8 MB (24) · ASTC6x6 24.7 MB (9) · …`.
  - REPORT:
    - COPY says `COPIED: the DIAG report, 21 lines`; the clipboard starts `BIONICLE ITALIA: BRAWLERS - DIAG report - build 0.31.1+diag.1`.
    - SHARE in a browser (no device.share) says `no share sheet here; COPIED: …`. This was checked by `<scratch>/share-check.cjs`, because the drive's own wait matched the interim note.
  - RESET ALL:
    - Before it: village both, probe q2, shadows off, pace 30, hour 10 and all four measures on.
    - After it: every kind off, probe null, shadows on, hour null, pace 0, freeze null, every switch false; `snapshot().allOff` is true.
    - The state line reads `DIAG: all off` and the button DIAG: OFF.
  - Back key: `__backPressed()` with the panel open returns true and shows the pause menu; the mode stays `paused`.
  - MSAA:
    - One tap: TAP AGAIN TO RELOAD, still requested on.
    - Two taps: reload to the title with `{requested false, granted false, samples 0}` and the store `off`. The state line reads `MSAA OFF · DIAG: msaa off`, and the pause menu DIAG: ON.
    - Two taps on ON: reload with `{true, true, samples 4}`, and the key removed.
  - After the lab's CLOSE everything is off again.
  - In the arena, GO ×4 and the labs ×4 are disabled, with the note `GO: the island only (the open world): it is not loaded now`.
