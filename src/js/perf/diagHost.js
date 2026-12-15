/**
 * THE DIAGNOSTIC HOST (Stage 0 of the Ta-Koro recovery, part B1: production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md
 * §2, §3 and §11; production/polish/ta-koro-stage0-render-notes-2026-12-14.md §2). The game side of the switches in
 * diag.js: it applies them to the renderer, the scene and the map at the two seams main.js gives it, measures, runs the
 * DIAG LABs on the lab machinery, and answers the console (window.__diag, `console` below).
 *
 * Only a DIAG=1 build has this module: tools/build-web.mjs defines __DIAG__, and main.js reaches it only inside
 * `if (DIAG ...)`, so esbuild leaves it out of every other build.
 *
 * Off costs nothing. main.js's hooks read one boolean each (`hook`, `frameHook`, `D.marks`, `D.lines`). Until a switch
 * goes on, nothing here issues a GL call, allocates in the frame, traverses the scene or touches a game material; no
 * onBeforeCompile, define, customProgramCacheKey or needsUpdate is ever put on a game material. Every switch, on and then
 * off, leaves things as it found them (the identity harness's --restore checks it: tools/matanui/identity.cjs).
 *
 * The seams (main.js):
 *   seam A  renderFrame, after the island's beforeRender, the shadow-rung logic and the lab's hides, before the main
 *           render: seamA() (kinds hidden, the shadow pass forced or skipped, the scissor), renderMain() in place of
 *           renderer.render, then afterRender() in a finally: every GL state a probe set is undone there.
 *   seam B  the shadowMap.render wrapper, for the main scene's render only (renderFrame arms it): preShadow() before
 *           the original call, postShadow() after it and after the shadow accounting. The main list is final there.
 *   shadows off, and only then: own-property wrappers on renderer.compile and renderer.shadowMap.render note every
 *           main-scene material given a program outside seam B (a compile, a render outside the seam: the log's §13),
 *           and are taken off again, exactly, at the restore.
 *
 * Depends on three r170 internals (checked at start, `listsOk`): renderer.renderLists.get(scene, 0), the frame's list
 * (opaque, transmissive, transparent; refilled every frame); renderer.properties.get(material).programs, the per-material
 * program cache; renderer.info.programs, the program cache's own array. Without them the probes that need them refuse
 * with a visible reason (`refused`), never drawing something else.
 *
 * Not thread-safe: the main thread only.
 */
import { Scene, Mesh, BufferGeometry, BufferAttribute, MeshBasicMaterial, OrthographicCamera, Vector4 } from 'three';
import { createDiag, msaaWanted, writeMsaa, quadrantRect, resolveKind, KINDS, KIND_STATES, PROBES, SHADOWS } from './diag.js';
import { countGlCalls, CounterWindow, LongTaskRing, StallRing, matchStalls, observeLongTasks } from './diagCounters.js';
import { createTraceMarks } from './traceMarks.js';
import { describeTexture, tally, formatTally, framebufferBytes, renderTargetBytes } from './texBytes.js';
import { makeTwin, syncTwin, twinInfo, probeUniforms } from './diagFlat.js';
import { supportsAstc } from '../world/gpuTextures.js';

// (Only literals and functions at the top level: esbuild keeps a module's impure top-level statements, a `new Set(...)`
// for one, even in a build that never calls into it. The Sets are made in createDiagHost.)
const MB = 1048576;
const HUD_STATES = ['off', 'both'];
const HUD_CLASS = 'diag-hud-off';
// (the HUD hidden, the pause button kept: it sits at #hud > #score-panel > #btn-pause, src/index.html)
// (a plain literal: a template with ${HUD_CLASS} in it counts as impure for esbuild, and would stay in every build)
const HUD_CSS = 'body.diag-hud-off #hud > :not(#score-panel), body.diag-hud-off #score-panel > :not(#btn-pause) { display: none !important; }';
const GL_SHORT = { createFramebuffer: 'fb', createRenderbuffer: 'rb', renderbufferStorage: 'rbs', renderbufferStorageMultisample: 'rbms', createTexture: 'gltex', createBuffer: 'buf', linkProgram: 'link' };
const r2 = (v) => Math.round(v * 100) / 100;

/** Median, p90, min and max of a list of ms (a sorted copy; nothing else is changed). */
function spread(a) {
  const s = Float64Array.from(a).sort();
  const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
  return { median: r2(q(0.5)), p90: r2(q(0.9)), min: r2(s[0]), max: r2(s[s.length - 1]) };
}

/**
 * The host. Made once, in a DIAG build, before the first frame (main.js).
 * @param {object} ctx what main.js gives it:
 *   renderer, scene, cfg (CONFIG), G, pm (the performance manager), device (device.js), benchHost, applyLevels,
 *   labHidden (the lab's Map of hidden objects), resetCounts() (renderer.info and shadowInfo zeroed, the render wrapper's
 *   own reset), counts (createCounts: resize, realloc, applyLevels, counted from boot), effects (the effect systems'
 *   scene objects, lights left out), world() ({map, player, enemies, fighters, effects} for resolveKind), renderFrame,
 *   bench() (the benchmark running or last run), startBench(which, over), saveJourney(), store (localStorage or null),
 *   build, gpuName, screenLine(), stallMs, win (window)
 * @returns {object} the host: `D`, `marks`, the seams, `lines(r)`, the lab's `ab`, and `console` (window.__diag)
 * @example
 *   diagHost = createDiagHost({ renderer, scene, cfg: CONFIG, G, pm, device, benchHost, applyLevels, labHidden, ... });
 *   // renderFrame:  if (DIAG) diagSeam = !v && diagHost.hook && diagHost.seamA();
 *   //               if (DIAG && diagSeam) { try { diagHost.renderMain(scene, camera); } finally { diagSeam = false; diagHost.afterRender(); } }
 *   window.__diag = diagHost.console;  // __diag.probe('flat'); __diag.state(); __diag.reset();
 */
export function createDiagHost(ctx) {
  const { renderer, scene, cfg, G, pm, device, benchHost, applyLevels, labHidden } = ctx;
  const dcfg = cfg.perf.diag;
  const gl = renderer.getContext();
  const win = ctx.win || globalThis;
  const doc = win.document || null;
  const now = () => win.performance.now();
  const store = ctx.store || null;
  const counts = ctx.counts;
  const KIND_SET = new Set(KINDS);
  const NEEDS_LISTS = new Set(['flat', 'noise', 'shadowonly']);   // (the probes that work on three's render list)

  // the startup assert: the r170 internals the list probes and the exact shadows-off restore stand on
  const listsOk = !!(renderer.renderLists && typeof renderer.renderLists.get === 'function'
    && renderer.properties && typeof renderer.properties.get === 'function' && typeof renderer.properties.has === 'function'
    && Array.isArray(renderer.info.programs));
  const refused = [];
  if (!listsOk) refused.push('three has no renderLists.get / properties.has / info.programs (not r170?): flat, noise, shadowonly and shadows off refuse');

  // ---------- the switches ----------
  const freezer = {
    hold() {
      if (pm.benchmark || pm.heldAt !== null || pm.ladder.frozen) return false;   // (not free: the bench, the owner, a harness)
      pm.freezeAt(pm.ladder.level);                                             // (where it is: no level change to apply)
      return true;
    },
    release() {
      const was = pm.ladder.level;
      pm.freezeAt(null);
      if (pm.ladder.level !== was) applyLevels();
    },
  };
  const D = createDiag({ autoFreeze: dcfg.autoFreeze, paces: dcfg.paces, hour: dcfg.hour, msaa: msaaWanted(store, dcfg.msaaKey), freezer });
  const marks = createTraceMarks(win.performance, { clearEvery: dcfg.marks.clearEvery });

  let frameNo = 0;
  let mapNow = G.map || null;

  // ---------- kinds ----------
  const kindRoots = new Map();     // kind -> its roots, resolved once per map when first on
  const kindCounts = {};           // kind -> { roots, drawables, lights } (the report)
  const diagHidden = new Map();    // hidden from both passes: object -> its visibility before (the lab's pattern)
  const bothList = [], mainList = [], shadowList = [];
  let mainVal = [], shadowVal = [];
  let mainHidden = false, shadowHidden = false, inShadow = false, seamUsed = false, forcePass = false, listWork = false;

  function rootsOf(k) {
    let r = kindRoots.get(k);
    if (r) return r;
    r = [];
    let drawables = 0, lights = 0;
    for (const o of resolveKind(k, ctx.world())) {
      // (a light hidden would change three's light hash, and every lit program with it: never hidden here)
      let lit = false;
      o.traverse((c) => { if (c.isLight) lit = true; });
      if (lit) { lights++; continue; }
      r.push(o);
      o.traverse((c) => { if (c.isMesh || c.isPoints || c.isSprite || c.isLine) drawables++; });
    }
    kindRoots.set(k, r);
    kindCounts[k] = { roots: r.length, drawables, lights };
    return r;
  }
  // an object hidden from both passes shown again: the lab's record takes our value if the lab hides it too
  function unhide(o, rec) { if (labHidden.has(o)) labHidden.set(o, rec); else o.visible = rec; }
  function replan() {
    checkMap();
    const main = new Set(), shadow = new Set();
    for (const k of KINDS) {
      const s = D.kinds[k];
      if (k === 'hud' || s === 'off') continue;
      for (const o of rootsOf(k)) {
        if (s !== 'shadow') main.add(o);
        if (s !== 'main') shadow.add(o);
      }
    }
    for (const [o, rec] of diagHidden) if (!(main.has(o) && shadow.has(o))) { unhide(o, rec); diagHidden.delete(o); }
    for (const o of main) {
      if (!shadow.has(o) || diagHidden.has(o)) continue;
      diagHidden.set(o, labHidden.has(o) ? labHidden.get(o) : o.visible);
      o.visible = false;
    }
    bothList.length = 0;
    for (const o of diagHidden.keys()) bothList.push(o);
    mainList.length = 0;
    for (const o of main) if (!shadow.has(o)) mainList.push(o);
    shadowList.length = 0;
    for (const o of shadow) if (!main.has(o)) shadowList.push(o);
    mainVal = mainList.map(() => true);
    shadowVal = shadowList.map(() => true);
  }
  let hudStyle = null;
  function applyHud() {
    if (!doc || !doc.body) return;
    if (D.hud) {
      if (!hudStyle) { hudStyle = doc.createElement('style'); hudStyle.textContent = HUD_CSS; doc.head.appendChild(hudStyle); }
      doc.body.classList.add(HUD_CLASS);
    } else {
      doc.body.classList.remove(HUD_CLASS);
      if (hudStyle) { hudStyle.remove(); hudStyle = null; }
    }
  }

  // ---------- probes ----------
  const twins = new Map();         // original material -> its twin (null: left as is)
  const rebuiltAt = new Map();     // original -> the frame its twin was last made
  const pu = probeUniforms();
  let rebuilds = 0, heldBack = 0;
  function swapItems(arr) {
    for (let i = 0; i < arr.length; i++) {
      const it = arr[i], m = it.material;
      let t = twins.get(m);
      if (t === undefined) {
        t = makeTwin(m, D.twin, pu, { rgb: dcfg.flatColor });
        twins.set(m, t);
        rebuiltAt.set(m, frameNo);
      } else if (t !== null && syncTwin(t, m)) {
        // (the original took a needsUpdate. A transparent DoubleSide one drawn elsewhere moves every draw: rate-limited)
        if (frameNo - rebuiltAt.get(m) >= dcfg.twinRebuildEvery) {
          t.dispose();
          t = makeTwin(m, D.twin, pu, { rgb: dcfg.flatColor });
          twins.set(m, t);
          rebuiltAt.set(m, frameNo);
          rebuilds++;
        } else heldBack++;
      }
      if (t) it.material = t;
    }
  }
  function disposeTwins() {
    for (const t of twins.values()) if (t) t.dispose();   // (their programs released with them)
    twins.clear(); rebuiltAt.clear();
  }
  function leftAsIs() {
    let n = 0;
    for (const t of twins.values()) { const inf = t && twinInfo(t); if (!t || (inf && inf.flattened === false)) n++; }
    return n;
  }
  let tri = null;
  function triProbe() {
    if (!tri) {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const mat = new MeshBasicMaterial({ color: dcfg.flatColor });
      const mesh = new Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.position.z = -0.5;
      const sc = new Scene();
      sc.add(mesh);
      tri = { scene: sc, camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1), geo, mat };
    }
    return tri;
  }
  function disposeTri() { if (tri) { tri.geo.dispose(); tri.mat.dispose(); tri = null; } }

  const scissorWas = new Vector4(), scissorRect = { x: 0, y: 0, width: 0, height: 0 };
  let scissorSet = false, scissorTestWas = false, scissorChecked = false, scissorNote = '';
  function scissorOn() {
    renderer.getScissor(scissorWas);
    scissorTestWas = renderer.getScissorTest();
    const r = quadrantRect(gl.drawingBufferWidth, gl.drawingBufferHeight, D.quadrant, scissorRect), pr = renderer.getPixelRatio();
    // (+0.25 px: three rounds the box at setScissor and floors it when the canvas is bound again; both land on r)
    renderer.setScissor((r.x + 0.25) / pr, (r.y + 0.25) / pr, (r.width + 0.25) / pr, (r.height + 0.25) / pr);
    renderer.setScissorTest(true);
    scissorSet = true;
  }
  function scissorOff() {
    if (!scissorChecked) {
      scissorChecked = true;
      const b = gl.getParameter(gl.SCISSOR_BOX), r = scissorRect;
      const ok = b && b[0] === r.x && b[1] === r.y && b[2] === r.width && b[3] === r.height;
      scissorNote = `scissor q${D.quadrant}: wanted ${r.x},${r.y} ${r.width}x${r.height}, GL ${b ? `${b[0]},${b[1]} ${b[2]}x${b[3]}` : '?'}${ok ? ' (exact)' : ' (DIFFERS)'}`;
      console.info(`DIAG ${scissorNote}`);
    }
    renderer.setScissorTest(scissorTestWas);
    renderer.setScissor(scissorWas);
    renderer.setRenderTarget(renderer.getRenderTarget());   // (three's own floor path, as the shadow pass leaves it)
    scissorSet = false;
  }

  // ---------- shadows off: the casting lights out, and exactly the programs that compiled for it released ----------
  const offLights = [];
  // (relightDue: the restore's lightsNow(), owed to the next main-scene frame's seam A, so it shares that frame's task.
  // Drawn from a tap instead, its implicit clear would be presented when no frame followed at once: a transparent flash.)
  let offStart = null, offSeen = null, offAt = -Infinity, offReleased = 0, relightDue = false;
  const NO_KEYS = new Set();
  function offApply() {
    offLights.length = 0;
    scene.traverse((o) => { if (o.isLight && o.castShadow === true) offLights.push(o); });
    offStart = new Set(renderer.info.programs);
    offSeen = new Map();
    for (const l of offLights) l.castShadow = false;
    offAt = now();
    hookOff();
  }
  // a material noted while off, with its program keys as they are now (the first note of it is kept)
  function seeMaterial(m) {
    if (offSeen.has(m)) return;
    const p = renderer.properties.has(m) ? renderer.properties.get(m) : null;
    offSeen.set(m, p && p.programs ? new Set(p.programs.keys()) : NO_KEYS);
  }
  // (seam B, while off: each material drawn, with its program keys as they were before this frame's draw)
  function collectOff(arr) { for (let i = 0; i < arr.length; i++) seeMaterial(arr[i].material); }
  // While off, the main scene's materials are noted wherever three gives them a program, not only at seam B (I-2, §13):
  // - renderer.compile (and compileAsync, which calls this.compile) prepares every material under scene.traverse, shown
  //   or not (WebGLRenderer.compile, r170), and every non-raw key carries the shadow state (WebGLPrograms). Fast travel's
  //   arrival, the world entry and warmUltimates compile the main scene (main.js);
  // - a render of the main scene outside the seam (warmShadowPass, the location previews, a harness) draws its own list.
  // Both wrappers are own properties put on at offApply and taken off at offRestore, so nothing is added to a frame's
  // path while the shadows are on. Each wraps what is there (a harness's own wrapper included) and gives back exactly it.
  const offHooks = [];
  let seamCollects = 0;   // seam B's collects: a render that had one is not collected again by the shadow-map wrapper
  function wrapOff(obj, name, make) {
    const h = { obj, name, was: obj[name], own: Object.prototype.hasOwnProperty.call(obj, name), on: true, fn: null };
    h.fn = make(h);
    obj[name] = h.fn;
    offHooks.push(h);
  }
  function hookOff() {
    if (offHooks.length) return;
    // (the materials a compile under the main scene's lights prepared: the Set it returns, with their keys after it. The
    // keep rule makes that the same as before it for every key that carries the shadow state; a RawShaderMaterial's key
    // does not, and one acquired here is one 0.31.1 acquires too, so after is the right side. The game has none.)
    wrapOff(renderer, 'compile', (h) => function compileWhileOff(sc, cam, target) {
      const mats = h.was.apply(this, arguments);
      if (h.on && offSeen && (target || sc) === scene && mats && typeof mats.forEach === 'function') mats.forEach(seeMaterial);
      return mats;
    });
    // (a main-scene render outside the seam: its list as it will be drawn, taken at its shadow pass as seam B takes it)
    wrapOff(renderer.shadowMap, 'render', (h) => function shadowMapWhileOff(lights, sc) {
      const n = seamCollects;
      h.was.apply(this, arguments);
      if (h.on && offSeen && sc === scene && n === seamCollects) {
        const list = renderer.renderLists.get(scene, 0);
        collectOff(list.opaque); collectOff(list.transmissive); collectOff(list.transparent);
      }
    });
  }
  function unhookOff() {
    for (let i = offHooks.length - 1; i >= 0; i--) {
      const h = offHooks[i];
      h.on = false;
      // (exactly the function replaced; one wrapped over since keeps this one in its chain, passing straight through)
      if (h.obj[h.name] === h.fn) { if (h.own) h.obj[h.name] = h.was; else delete h.obj[h.name]; }
    }
    offHooks.length = 0;
  }
  // as WebGLPrograms.releaseProgram (r170): one use less; at none, out of the cache's array and destroyed
  function releaseProgram(prog) {
    if (--prog.usedTimes === 0) {
      const list = renderer.info.programs, i = list.indexOf(prog);
      if (i >= 0) { list[i] = list[list.length - 1]; list.pop(); }
      prog.destroy();
    }
  }
  // three sets a frame's lights up after its shadow pass (WebGLRenderer.render, r170), so the first pass after the restore
  // would draw the depth materials under the no-shadow light state and compile variants 0.31.1 never makes. One render
  // with the pass skipped and the rasterizer discarding (nothing drawn) sets the lights up first. No game object or
  // material hooks onBeforeRender/onAfterRender (checked), so it moves nothing.
  function lightsNow() {
    const sm = renderer.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate;
    sm.autoUpdate = false; sm.needsUpdate = false;
    renderer.state.enable(gl.RASTERIZER_DISCARD);
    try { renderer.render(scene, ctx.camera); } finally { renderer.state.disable(gl.RASTERIZER_DISCARD); sm.autoUpdate = au; sm.needsUpdate = nu; }
  }
  function offRestore() {
    unhookOff();
    for (const l of offLights) l.castShadow = true;
    const relight = offLights.length > 0;
    offLights.length = 0;
    if (offSeen) {
      for (const [m, keys] of offSeen) {
        if (!renderer.properties.has(m)) continue;
        const p = renderer.properties.get(m), progs = p.programs;
        if (!progs) continue;
        for (const [key, prog] of progs) {
          if (keys.has(key) && offStart.has(prog)) continue;
          progs.delete(key);
          if (p.currentProgram === prog) p.__version = -1;   // (its next draw takes its program again: getProgram)
          releaseProgram(prog);
          offReleased++;
        }
      }
    }
    offSeen = null; offStart = null;
    if (relight) relightDue = true;   // (lightsNow() at the next seamA)
  }

  // ---------- the hour ----------
  let heldDay = null;
  function applyHour() {
    const day = (G.map && G.map.day) || null;
    if (heldDay && (heldDay !== day || D.hour === null)) { heldDay.hold(null); heldDay = null; }
    if (D.hour !== null && day) { day.hold(D.hour); heldDay = day; }
  }

  // ---------- measurements ----------
  const GLN = dcfg.counters.gl.slice();
  const WIN_NAMES = ['resize', 'realloc', 'applyLevels', 'rungs', 'textures', 'geometries', ...GLN];
  for (const n of WIN_NAMES) if (typeof counts[n] !== 'number') counts[n] = 0;
  let undoGl = null, cwin = null;
  function applyCounters(on) {
    if (on) {
      if (!undoGl) undoGl = countGlCalls(gl, GLN, counts);
      if (!cwin) cwin = new CounterWindow(WIN_NAMES, { window: dcfg.counters.window });
    } else if (undoGl) { undoGl(); undoGl = null; }
  }
  function sampleCounters(t) {
    counts.rungs = pm.ladder.changes || 0;
    counts.textures = renderer.info.memory.textures;
    counts.geometries = renderer.info.memory.geometries;
    cwin.sample(counts, t / 1000);
  }
  const LT = dcfg.longTasks;
  let tasks = null, loafs = null, stalls = null, stopObs = null, heap = null, heapN = 0, heapAt = -Infinity;
  const matched = { stalls: 0, main: 0, offMain: 0 };
  function applyLongTasks(on) {
    if (on) {
      if (!tasks) {
        tasks = new LongTaskRing(LT.ring);
        stalls = new StallRing(LT.stalls);
        if (LT.loaf) loafs = new LongTaskRing(LT.ring);
        heap = new Float64Array(LT.heap);
      }
      if (!stopObs) stopObs = observeLongTasks(win.PerformanceObserver, tasks, loafs);
    } else {
      if (stopObs) { stopObs(); stopObs = null; }
      if (tasks) { tasks.clear(); stalls.clear(); if (loafs) loafs.clear(); }
      heapN = 0; heapAt = -Infinity;
    }
  }

  // ---------- the texture census (on demand; the reach of main.js's anisoTextures, without its filter) ----------
  let census = null;
  function takeCensus() {
    const seen = new Set(), props = renderer.properties;
    const take = (t) => { if (t && t.isTexture && !seen.has(t) && props.has(t) && props.get(t).__webglTexture) seen.add(t); };
    const takeAll = (u) => { if (u) for (const k in u) take(u[k] && u[k].value); };
    let rt = 0;
    scene.traverse((o) => {
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const mat of ms) { for (const k in mat) take(mat[k]); takeAll(mat.uniforms); takeAll(mat.userData && mat.userData.uniforms); }
      if (o.isLight && o.castShadow && o.shadow && o.shadow.map) rt += renderTargetBytes({ width: o.shadow.map.width, height: o.shadow.map.height });
    });
    const m = G.map;
    if (m) { for (const v of m.villages || []) takeAll(v.uniforms); takeAll(m.props && m.props.uniforms); takeAll(m.cover && m.cover.uniforms); }
    const list = [...seen], t = tally(list.map(describeTexture));
    let astc = 0;
    for (const n of Object.keys(t.byFormat)) if (n.startsWith('ASTC')) astc += t.byFormat[n].bytes;
    const fb = framebufferBytes(gl.drawingBufferWidth, gl.drawingBufferHeight, msaaState().samples || 0), of = renderer.info.memory.textures;
    const pack = G.worldTextures && G.worldTextures.mb;
    census = {
      at: now(), map: G.map || null, count: list.length, of, bytes: t.bytes, astcMB: r2(astc / MB), rtMB: r2(rt / MB), fbMB: r2(fb / MB),
      text: `tex ${formatTally(t)} · RT ${(rt / MB).toFixed(1)} MB est · FB ${(fb / MB).toFixed(1)} MB est · census ${list.length} of ${of}${pack ? ` · ASTC ${(astc / MB).toFixed(1)} MB vs pack ${pack} MB` : ''}`,
    };
    return census;
  }

  // ---------- MSAA: what was asked, what was granted (read once, lazily) ----------
  let msaaInfo = null;
  function msaaState() {
    if (!msaaInfo) {
      const a = gl.getContextAttributes();
      let name = '';
      try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (_) { /* refused */ }
      msaaInfo = { requested: D.msaa, granted: !!(a && a.antialias), samples: null, renderer: String(name || ''), mrtt: !!renderer.extensions.has('WEBGL_multisampled_render_to_texture') };
    }
    // (SAMPLES of the default framebuffer: only while it is bound)
    if (msaaInfo.samples === null && renderer.getRenderTarget() === null) msaaInfo.samples = gl.getParameter(gl.SAMPLES);
    msaaInfo.requested = D.msaa;
    return msaaInfo;
  }
  function contextLine() {
    const s = msaaState();
    return `context: MSAA ${s.granted ? (s.samples ? `${s.samples}x` : 'on') : 'OFF'}${s.requested ? '' : ' (diag)'} (antialias ${s.granted})`;
  }
  let astcOk;
  function astcLine() {
    const w = G.worldTextures;
    if (!cfg.matanui.textures.gpu) return `ASTC off in config${w ? `: ${w.kind.toUpperCase()}` : ''}`;
    if (astcOk === undefined) astcOk = !!supportsAstc(renderer);
    if (w && w.kind === 'astc') return `ASTC used (pack ${w.mb} MB)`;
    if (!astcOk) return `ASTC not supported${w ? `: ${w.kind.toUpperCase()}` : ''}`;
    return `ASTC supported, not used${G.worldTexturesError ? `: ${G.worldTexturesError}` : w ? '' : ' (no island loaded)'}`;
  }

  // ---------- the synced burst ----------
  const BURST = dcfg.burst;
  let lastBurst = null, goName = '';
  const px = new Uint8Array(4);
  function readOne() { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  function burst(n) {
    n = Math.max(1, Math.min(BURST.max, Math.round(typeof n === 'number' && Number.isFinite(n) ? n : BURST.frames)));
    const wall = new Float64Array(n), cpu = new Float64Array(n);
    for (let i = 0; i < BURST.settle; i++) { ctx.renderFrame(); readOne(); }
    for (let i = 0; i < n; i++) {
      const t0 = now();
      ctx.renderFrame();
      const t1 = now();
      readOne();
      const t2 = now();
      cpu[i] = t1 - t0; wall[i] = t2 - t0;
    }
    lastBurst = { frames: n, settle: BURST.settle, ms: spread(wall), cpu: spread(cpu), buffer: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`, at: goName, view: D.describe() };
    return lastBurst;
  }

  // ---------- the DIAG LABs (the lab machinery: startBench('lab', over)) ----------
  let runLab = null;
  function lab(id) {
    const L = dcfg.labs[id];
    if (!L || runLab || ctx.bench().running) return false;
    const views = (L.from ? dcfg.labs[L.from].ab : L.ab).slice();
    const over = { ab: views, abSettle: L.abSettle, storeKey: L.storeKey };
    if (L.abMeasure) over.abMeasure = L.abMeasure;
    const heldHour = D.hour === null;
    if (heldHour) D.set('hour', dcfg.hour);
    runLab = { id, views, storeKey: L.storeKey, heldHour, burst: L.burst ? { n: BURST.frames, rows: [], last: -1 } : null };
    recompute();
    ctx.startBench('lab', over);
    if (!ctx.bench().running) { labEnded(); return false; }
    return true;
  }
  function labBurst() {
    const b = runLab.burst, bench = ctx.bench();
    if (!bench.running) return;
    const w = bench.where;
    if (w.kind !== 'measure' || w.index === b.last) return;
    b.last = w.index;
    goName = w.stop;
    const r = burst(b.n);
    b.rows.push({ stop: w.stop, view: w.name, ms: r.ms, cpu: r.cpu });
  }
  function labHeader() {
    const out = [contextLine()];
    if (!runLab) return out;
    out.push(`DIAG LAB ${runLab.id} (stored under ${runLab.storeKey}): ${runLab.views.join(', ')}; the hour held at ${D.hour}`);
    const b = runLab.burst;
    if (b) {
      out.push(`burst: ${b.n} frames a view after ${BURST.settle} untimed, each with a 1x1 readPixels; ms = wall a frame, cpu = renderFrame's own (median / p90)`);
      for (const row of b.rows) out.push(`  ${String(row.stop).padEnd(14)} ${String(row.view).padEnd(14)} ms ${row.ms.median.toFixed(1)} / ${row.ms.p90.toFixed(1)}  cpu ${row.cpu.median.toFixed(1)} / ${row.cpu.p90.toFixed(1)}`);
    }
    return out;
  }
  function labEnded() {
    if (!runLab) return;
    const L = runLab;
    runLab = null;
    if (L.burst && L.burst.rows.length) lastLab = L;
    if (L.heldHour && D.hour !== null) D.set('hour', null);
    recompute();
  }
  let lastLab = null;

  // ---------- applying a change ----------
  function checkMap() {
    const m = G.map || null;
    if (m === mapNow) return;
    mapNow = m;
    // the map changed: the old one's hidden objects shown again, its kinds forgotten, the twins let go
    for (const [o, rec] of diagHidden) unhide(o, rec);
    diagHidden.clear();
    bothList.length = 0; mainList.length = 0; shadowList.length = 0;
    kindRoots.clear();
    disposeTwins();
    if (offSeen) { offRestore(); offApply(); }
    applyHour();
    replan();
  }
  function recompute() {
    forcePass = mainList.length > 0 || shadowList.length > 0 || D.probe === 'shadowonly';
    listWork = listsOk && (offSeen !== null || D.twin !== null || D.probe === 'shadowonly');
    host.hook = D.draw || D.shadows !== 'on' || D.marks || D.hour !== null || relightDue;
    host.frameHook = D.measure || !!(runLab && runLab.burst);
  }
  function refuse(what) {
    const why = `${what} refused: three's renderLists / program cache are not as in r170`;
    if (!refused.includes(why)) refused.push(why);
    console.warn(`DIAG ${why}`);
  }
  D.onChange((id, v, was) => {
    if (KIND_SET.has(id)) { if (id === 'hud') applyHud(); else replan(); }
    else {
      switch (id) {
        case 'probe':
          if (v !== null && NEEDS_LISTS.has(v) && !listsOk) { refuse(`probe ${v}`); D.set('probe', was); return; }
          if (was === 'flat' || was === 'noise') disposeTwins();
          if (was === 'tri') disposeTri();
          break;
        case 'shadows':
          if (v === 'off' && !listsOk) { refuse('shadows off'); D.set('shadows', was); return; }
          if (was === 'off') offRestore();
          if (v === 'off') offApply();
          break;
        case 'pace': pm.setForcedPace(v); break;
        case 'freeze': pm.freezeAt(v); applyLevels(); break;
        case 'hour': applyHour(); break;
        case 'counters': applyCounters(v); break;
        case 'longTasks': applyLongTasks(v); break;
        case 'marks': marks.setOn(v); break;
        case 'lines': if (v) census = null; break;   // (a census at the next overlay line)
        default: break;
      }
    }
    recompute();
  });

  // ---------- the seams ----------
  /** Seam A (renderFrame, before the main render; armed while `hook`): returns true, so the frame's seam B acts. */
  function seamA() {
    if (relightDue) { relightDue = false; lightsNow(); recompute(); }   // (the restore's lights render, before the main one)
    if ((G.map || null) !== mapNow) checkMap();
    frameNo++;
    seamUsed = false;
    const sm = renderer.shadowMap;
    if (forcePass) sm.needsUpdate = true;                                  // (main/shadow kinds, shadowonly: the pass runs)
    if (D.shadowPass) { sm.autoUpdate = false; sm.needsUpdate = false; }   // (shadows 'pass': the lab's shadowpass path)
    for (let i = 0; i < bothList.length; i++) bothList[i].visible = false;
    for (let i = 0; i < mainList.length; i++) { const o = mainList[i]; mainVal[i] = o.visible; o.visible = false; }
    mainHidden = mainList.length > 0;
    if (D.quadrant >= 0) scissorOn();
    if (D.twin === 'noise') pu.uProbeFrame.value++;
    return true;
  }
  /** The main render, or what a probe draws instead (clear-only, one triangle), timed by the 'render' span. */
  function renderMain(sc, cam) {
    if (D.marks) marks.begin('render');
    if (D.probe === 'clear') { renderer.setRenderTarget(null); ctx.resetCounts(); renderer.clear(true, true, true); }
    else if (D.probe === 'tri') { const t = triProbe(); renderer.render(t.scene, t.camera); }
    else renderer.render(sc, cam);
    if (D.marks) marks.end('render');
  }
  /** The finally after the main render: the rasterizer discard and the scissor undone, the main-only kinds shown. */
  function afterRender() {
    if (D.discardArmed) { renderer.state.disable(gl.RASTERIZER_DISCARD); D.discardArmed = false; }
    if (scissorSet) scissorOff();
    if (inShadow) { inShadow = false; if (D.marks) marks.end('shadow'); }
    if (shadowHidden) { for (let i = 0; i < shadowList.length; i++) shadowList[i].visible = shadowVal[i]; shadowHidden = false; }
    if (mainHidden) { for (let i = 0; i < mainList.length; i++) mainList[i].visible = mainVal[i]; mainHidden = false; }
  }
  /** Seam B, before the shadow pass (the main scene's render only; once a frame). */
  function preShadow() {
    if (seamUsed || inShadow) return;
    inShadow = true;
    if (D.marks) marks.begin('shadow');
    for (let i = 0; i < mainList.length; i++) mainList[i].visible = mainVal[i];
    for (let i = 0; i < shadowList.length; i++) { const o = shadowList[i]; shadowVal[i] = o.visible; o.visible = false; }
    shadowHidden = shadowList.length > 0;
  }
  /** Seam B, after the shadow pass and its accounting: the main list as it will be drawn. */
  function postShadow() {
    if (seamUsed || !inShadow) return;
    inShadow = false;
    seamUsed = true;
    if (shadowHidden) { for (let i = 0; i < shadowList.length; i++) shadowList[i].visible = shadowVal[i]; shadowHidden = false; }
    for (let i = 0; i < mainList.length; i++) mainList[i].visible = false;
    if (D.marks) marks.end('shadow');
    if (listWork) {
      const list = renderer.renderLists.get(scene, 0);
      if (offSeen) { collectOff(list.opaque); collectOff(list.transmissive); collectOff(list.transparent); seamCollects++; }
      if (D.twin) { swapItems(list.opaque); swapItems(list.transmissive); swapItems(list.transparent); }
      if (D.probe === 'shadowonly') { list.opaque.length = 0; list.transmissive.length = 0; list.transparent.length = 0; }
    }
    if (D.discard) { renderer.state.enable(gl.RASTERIZER_DISCARD); D.discardArmed = true; }
  }
  /** Once a frame of play, while `frameHook`: the stall feed, the heap sample, the BURST LAB. */
  function frame(t, ms) {
    if (D.longTasks && tasks) {
      if (ms >= ctx.stallMs) stalls.push(t - ms, t);
      const mem = win.performance.memory;
      if (mem && t - heapAt >= dcfg.heapEvery * 1000) { heapAt = t; heap[heapN % heap.length] = mem.usedJSHeapSize; heapN++; }
    }
    if (runLab && runLab.burst) labBurst();
  }

  // ---------- the overlay's DIAG lines (PERF overlay on, `lines` on; 2 Hz) ----------
  function longLine(t) {
    const since = t - dcfg.counters.window * 1000;
    matchStalls(stalls, tasks, since, matched);
    let s = `long ${tasks.countSince(since)} (max ${tasks.maxDuration(since).toFixed(0)} ms) · stalls ${matched.stalls}: ${matched.main} main / ${matched.offMain} off-main`;
    if (loafs) {
      let b = 0;
      for (let k = 0; k < loafs.count; k++) if (loafs.endAt(k) >= since) b = Math.max(b, loafs.blockingAt(k));
      s += ` · LoAF ${loafs.countSince(since)} (blocking max ${b.toFixed(0)} ms)`;
    }
    if (heapN) {
      const k = Math.min(heapN, heap.length);
      let lo = Infinity, hi = 0;
      for (let i = 0; i < k; i++) { lo = Math.min(lo, heap[i]); hi = Math.max(hi, heap[i]); }
      s += ` · heap ${(heap[(heapN - 1) % heap.length] / MB).toFixed(0)} MB (${(lo / MB).toFixed(0)}-${(hi / MB).toFixed(0)})`;
    }
    return stopObs ? s : `${s} (no long-task observer here)`;
  }
  function countersLine() {
    const d = (n) => cwin.delta(n), tt = (n) => cwin.total(n), sg = (v) => (v > 0 ? `+${v}` : `${v}`);
    return `${dcfg.counters.window} s: rungs ${d('rungs')} (${tt('rungs')}) · resize ${d('resize')} (${tt('resize')}) realloc ${d('realloc')} (${tt('realloc')}) · levels ${d('applyLevels')} (${tt('applyLevels')}) · `
      + `${GLN.map((n) => `${GL_SHORT[n] || n} ${sg(d(n))}`).join(' ')} · three tex ${sg(d('textures'))} geo ${sg(d('geometries'))}`;
  }
  /**
   * The DIAG lines the PERF overlay appends (main.js's `lines` callback) while `D.lines` is on.
   * @param {object|null} r the overlay's FrameStats summary (p50), or null
   * @returns {string[]}
   * @example lines: (r) => [...today, ...(DIAG && diagHost.D.lines ? diagHost.lines(r) : [])]
   */
  function lines(r) {
    const out = [], t = now(), pc = pm.pacer, modes = cfg.perf.modes, eff = pm.effectiveMode;
    const med = pc.callbackMedianMs(), offers = device.available ? device.refreshRates() : [];
    out.push(`p50 ${r && r.p50 !== undefined ? r.p50.toFixed(1) : '-'} ms  panel host ${pc.hostRate || '-'}  rAF ${med > 0 ? (1000 / med).toFixed(1) : '-'} (p10 ${pc.measuredRate ? Math.round(pc.measuredRate) : '-'})${offers.length ? `  offers ${offers.join('/')}` : ''}`);
    out.push(`pace ${pc.fps.toFixed(0)} = every ${pc.every} of ${pc.refreshRate.toFixed(0)} Hz  late > ${(pc.interval + pc.vsync / 2).toFixed(1)} ms  ${modes[eff].label}${eff !== pm.mode ? ` (mode ${modes[pm.mode].label})` : ''}${pm.benchmark ? ' BENCH' : ''}${pm.forcedPace ? ` forced ${pm.forcedPace}` : ''}${pm.thermal.cap ? ' heat cap' : ''}`);
    out.push(`rung ${pm.ladder.level}${pm.heldAt !== null ? ` HELD at ${pm.heldAt}` : pm.ladder.frozen ? ' frozen' : ''}  changes ${pm.ladder.changes || 0}`);
    out.push(astcLine());
    if (!census || census.map !== (G.map || null)) takeCensus();
    out.push(`${census.text} · ${Math.round((t - census.at) / 1000)} s ago`);
    const ms = msaaState();
    out.push(`${contextLine()} · samples ${ms.samples === null ? '?' : ms.samples} · multisampled RTT ${ms.mrtt ? 'yes' : 'no'} · ${ms.renderer}`);
    if (D.counters && cwin) { sampleCounters(t); out.push(countersLine()); }
    if (D.longTasks && tasks) out.push(longLine(t));
    if (D.twin) out.push(`${D.twin}: ${leftAsIs()} materials left as is · ${twins.size} originals · rebuilds ${rebuilds}${heldBack ? ` (${heldBack} held back)` : ''}`);
    if (D.shadowsOff) out.push(`shadows off: ${offLights.length} light(s) not casting${t - offAt < dcfg.labs.cost.abSettle * 1000 ? ' · recompiling' : ''}${offSeen ? ` · ${offSeen.size} materials seen` : ''}`);
    if (offReleased) out.push(`shadows off restored: ${offReleased} program uses released`);
    const kk = KINDS.filter((k) => k !== 'hud' && D.kinds[k] !== 'off' && kindCounts[k]).map((k) => `${k} ${kindCounts[k].roots}/${kindCounts[k].drawables}`);
    if (kk.length) out.push(`kinds (roots/drawables): ${kk.join(' · ')}`);
    if (scissorNote && D.quadrant >= 0) out.push(scissorNote);
    if (runLab) out.push(`DIAG LAB ${runLab.id} running`);
    if (lastBurst) out.push(`burst ${lastBurst.frames}: ${lastBurst.ms.median} / ${lastBurst.ms.p90} ms (cpu ${lastBurst.cpu.median}) ${lastBurst.view}`);
    for (const why of refused) out.push(`REFUSED: ${why}`);
    out.push(D.describe());
    return out;
  }

  // ---------- the console ----------
  /**
   * Everything the QA harness needs to drive and check the switches (tools/matanui/identity.cjs --restore): plain data.
   * @returns {object} { build, switches: {lines, counters, longTasks, marks}, kinds, kindStates, kindStatesFor, probe,
   *   probes, shadows, shadowModes, hour, pace, freeze, msaa: {requested, granted, samples, renderer, mrtt} }
   * @example JSON.stringify(__diag.state());
   */
  function state() {
    const ms = msaaState(), kinds = {};
    for (const k of KINDS) kinds[k] = D.kinds[k];
    return {
      build: ctx.build,
      switches: { lines: D.lines, counters: D.counters, longTasks: D.longTasks, marks: D.marks },
      kinds, kindStates: KIND_STATES.slice(), kindStatesFor: { hud: HUD_STATES.slice() },
      probe: D.probe, probes: PROBES.slice(), shadows: D.shadows, shadowModes: SHADOWS.slice(),
      hour: D.hour, pace: D.pace, freeze: D.freeze,
      msaa: { requested: ms.requested, granted: ms.granted, samples: ms.samples, renderer: ms.renderer, mrtt: ms.mrtt },
    };
  }
  /**
   * Set any switch by id (diag.js's ids: a kind, probe, shadows, pace, freeze, hour, counters, longTasks, marks, lines;
   * 'msaa' goes through msaa(), which reloads). Returns false, changing nothing, for an unknown id or value.
   * @example __diag.set('counters', true); __diag.set('lines', false);
   */
  function set(id, value) { return id === 'msaa' ? msaa(value) : D.set(id, value); }
  /**
   * Hide kind `id` from 'both' passes, the 'main' or the 'shadow' pass only, or show it ('off'). hud takes off | both.
   * @example __diag.kind('village', 'main'); __diag.kind('village', 'off');
   */
  function kind(id, s) { return KIND_SET.has(id) ? D.set(id, s) : false; }
  /**
   * One probe at a time: flat | noise | discard | q0..q3 | clear | tri | shadowonly, or null for none.
   * @example __diag.probe('q2'); __diag.probe(null);
   */
  function probe(id) { return D.set('probe', id === undefined ? null : id); }
  /**
   * The shadows: 'on', 'pass' (the map not redrawn) or 'off' (no light casts; exact programs restored on 'on').
   * @example __diag.shadows('off'); __diag.shadows('on');
   */
  function shadows(mode) { return D.set('shadows', mode); }
  /**
   * Hold the island's clock at hour h (no advance, no save), or release it (null).
   * @example __diag.hour(10); __diag.hour(null);
   */
  function hour(h) { return D.set('hour', h === undefined ? null : h); }
  /**
   * Go to a lab stop (CONFIG.perf.bench.lab.stops, by name or index): placed and viewed as the lab does; the hour held
   * and the ladder frozen where it is (the owner's freeze: freeze(null) or reset() release it).
   * @example __diag.go('TK COURT'); __diag.go(1);
   */
  function go(stop) {
    const stops = cfg.perf.bench.lab.stops;
    const s = typeof stop === 'number' ? stops[stop] : stops.find((x) => x.name.toLowerCase() === String(stop).toLowerCase());
    if (!s || !G.map || !G.map.openWorld || !G.player || !benchHost.place(s)) return false;
    benchHost.view(benchHost.yaw() + (s.yaw || 0));
    if (D.hour === null) D.set('hour', dcfg.hour);
    if (D.freeze === null && !pm.benchmark && pm.heldAt === null && !pm.ladder.frozen) D.set('freeze', pm.ladder.level);
    goName = s.name;
    return true;
  }
  /**
   * Pace the frames: n FPS on whole refreshes, 'max' every refresh, 0 the mode's own.
   * @example __diag.pace(20); __diag.pace(0);
   */
  function pace(n) { return D.set('pace', n === undefined ? 0 : n); }
  /**
   * Freeze the quality ladder at rung n (then applied), or release it (null).
   * @example __diag.freeze(10); __diag.freeze(null);
   */
  function freeze(n) { return D.set('freeze', n === undefined ? null : n); }
  /**
   * MSAA on or off for the next context: writes (off) or removes (on) the persisted flag, saves the journey and reloads.
   * Returns whether it reloads (false: already so, or storage refused).
   * @example __diag.msaa(false); // reloads to the title with antialias false
   */
  function msaa(on) {
    on = !!on;
    if (on === D.msaa && on === msaaState().granted) return false;
    if (!writeMsaa(store, dcfg.msaaKey, on)) return false;
    D.set('msaa', on);
    try { ctx.saveJourney(); } catch (_) { /* (the reload goes on) */ }
    win.location.reload();
    return true;
  }
  /**
   * The texture census now (the overlay shows the last one): bytes by format, render targets, the framebuffer.
   * @example __diag.textures().text;
   */
  function textures() { return takeCensus(); }
  /**
   * The counters: resize, realloc and applyLevels from boot; with the counters switch on, the GL calls counted and the
   * windowed deltas too.
   * @example __diag.set('counters', true); ... __diag.counters();
   */
  function countersNow() {
    const o = { resize: counts.resize, realloc: counts.realloc, applyLevels: counts.applyLevels, rungs: pm.ladder.changes || 0, gl: null, window: null };
    if (D.counters && cwin) {
      sampleCounters(now());
      o.gl = {};
      for (const n of GLN) o.gl[n] = counts[n];
      o.window = { seconds: dcfg.counters.window };
      for (const n of WIN_NAMES) o.window[n] = cwin.delta(n);
    }
    return o;
  }
  /**
   * The current view drawn n times back to back (no game update between: the ladder and the hour do not move), each
   * frame followed by a 1x1 readPixels of the default framebuffer: wall ms a frame and the CPU's part (median, p90).
   * @example __diag.go('TK COURT'); __diag.burst(60).ms.median;
   */
  function burstNow(n) { return burst(n); }
  /**
   * Run a DIAG LAB (CONFIG.perf.diag.labs: cost, kinds, passes, burst) on the lab machinery, from the pause menu's
   * island. It holds the hour for its run and stores its result under its own key. Returns whether it started.
   * @example __diag.lab('cost'); // localStorage['bib.diaglab.cost'] when it ends
   */
  function labNow(id) { return lab(id); }
  /**
   * The DIAG report: build, device, display, every switch, the overlay's lines, counters, census, kinds, bursts.
   * @example copy(__diag.report());
   */
  function report() {
    const info = device.available ? device.deviceInfo() : null, ms = msaaState();
    const out = [
      `BIONICLE ITALIA: BRAWLERS - DIAG report - build ${ctx.build}`,
      info ? `phone: ${info.manufacturer} ${info.model} (${info.socManufacturer || ''} ${info.socModel || info.hardware || ''}) Android ${info.release} (SDK ${info.sdk})` : `browser: ${win.navigator ? win.navigator.userAgent : '?'}`,
      `GPU: ${ctx.gpuName} · ${ms.renderer}`,
      `${contextLine()} · samples ${ms.samples === null ? '?' : ms.samples} · multisampled RTT ${ms.mrtt ? 'yes' : 'no'}`,
      `display: ${ctx.screenLine()}`,
      `switches: ${D.describe()}`,
      `state: ${JSON.stringify(D.snapshot())}`,
      ...lines(null).map((l) => `overlay: ${l}`),
      `counters: ${JSON.stringify(countersNow())}`,
      `census: ${(census || takeCensus()).text}`,
      `kinds (roots/drawables/lights left out): ${KINDS.filter((k) => kindCounts[k]).map((k) => `${k} ${kindCounts[k].roots}/${kindCounts[k].drawables}/${kindCounts[k].lights}`).join(' · ') || 'none resolved yet'}`,
      `burst: ${lastBurst ? JSON.stringify(lastBurst) : 'none'}`,
    ];
    if (lastLab) for (const row of lastLab.burst.rows) out.push(`burst lab ${row.stop} ${row.view}: ${row.ms.median} / ${row.ms.p90} ms (cpu ${row.cpu.median})`);
    return out.join('\n');
  }
  /**
   * Every switch off, and everything they changed as it was (MSAA excepted: it is persisted; msaa(true) brings it back).
   * @example __diag.reset();
   */
  function reset() {
    D.reset();
    disposeTwins(); disposeTri();
    if (offSeen) offRestore();
    for (const [o, rec] of diagHidden) unhide(o, rec);
    diagHidden.clear(); bothList.length = 0; mainList.length = 0; shadowList.length = 0;
    applyHud(); applyHour();
    recompute();
    return true;
  }
  const api = { state, set, kind, probe, shadows, hour, go, pace, freeze, msaa, textures, counters: countersNow, burst: burstNow, lab: labNow, report, reset };

  const host = {
    /** The switches (diag.js): read the frame's fields, change them through the console. */
    D,
    /** The trace spans (traceMarks.js). */
    marks,
    /** The counters main.js increments (resize, realloc, applyLevels). */
    counts,
    /** Whether renderFrame's seam A runs (recomputed on every change). */
    hook: false,
    /** Whether frame() runs once a frame of play (recomputed on every change). */
    frameHook: false,
    /** Whether three's internals are as r170 (the startup assert). */
    listsOk,
    seamA, renderMain, afterRender, preShadow, postShadow, frame, lines, contextLine, labHeader, labEnded,
    /**
     * The lab's A/B for the diag views (benchHost.ab's default): 'p:<probe>', 's:pass' | 's:off', 'k:<kind>[:main|:shadow]'.
     * @example benchHost.ab('p:clear', true);
     */
    ab: (name, on) => D.ab(name, on),
    /** The reasons a probe refused, shown in the overlay and the report. */
    get refused() { return refused.slice(); },
    /** window.__diag. */
    console: api,
  };
  recompute();
  return host;
}
