// RUNG CENSUS (a variant of census.cjs) - what each quality-ladder rung removes from what one frame asks of WebGL.
// For each scene, the ladder is held at level 0..10 (pm.ladder.level, frozen) and the levels are applied as the game applies
// them (applyLevels); the drawing buffer is then put back to the small counting size. Idle frames only. Counts transfer to
// any device; milliseconds from this tool do not.
// (original header follows)
// GL CENSUS - what one frame asks of WebGL, counted in the page (hardware independent: the counts are the same on any
// device; milliseconds from this tool are NOT a phone's). Wraps every WebGL2RenderingContext method with a counter
// before the game starts, then, per scene, counts over `frames` frames of the game's own update + render
// (window.__game.step(1)): idle, then running forward. Observations only: it prints numbers and judges nothing.
//
//   node census.cjs --dist=<web build folder> [--size=1316x823] [--ratio=0.25] [--frames=40] [--only=a,b]
//        [--json=out.jsonl] [--profile=court,ga-wahi-far]
//
// --ratio: the drawing buffer's scale of the CSS size for the counting windows (counts do not depend on it; a small
// buffer keeps SwiftShader quick). --profile: scenes that also get a CDP sampling heap profile (allocation per frame
// and where) and a CPU profile (self time by function) over a window at a tiny buffer (the GPU process then keeps up
// and the main thread is not held waiting on the software rasteriser).
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const VILLAGE = JSON.parse(fs.readFileSync(path.resolve('/home/user/Obamium-and-Maddoc/tools/villages/ta_koro.json'), 'utf8')).place;
const world = (x, z) => [VILLAGE.at[0] + x * Math.cos(VILLAGE.yaw) + z * Math.sin(VILLAGE.yaw), VILLAGE.at[1] - x * Math.sin(VILLAGE.yaw) + z * Math.cos(VILLAGE.yaw)];
const facingTo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);

const SCENES = [
  { name: 'beach-to-takoro', landmark: 'ta_beach', lookWorld: VILLAGE.at },
  { name: 'bridge', player: [22, 110], look: [22, 60] },
  { name: 'gate', player: [22, 84], look: [22, 50] },
  { name: 'court', player: [5, 20], look: [0, -30] },
  { name: 'lavafalls', player: [20, -20], look: [24, -92] },
  { name: 'lake-of-fire', landmark: 'lake_of_fire', facing: 0 },
  { name: 'charred-forest', landmark: 'charred_forest', facing: 0 },
  { name: 'naho-falls', landmark: 'naho_falls', facing: 0 },
  { name: 'ga-wahi-far', at: [608, -528], facing: -2.38 },
];

const INIT = () => {
  const S = (window.__glc = {
    on: false, c: Object.create(null), draws: 0, instDraws: 0, tris: 0, pts: 0, lines: 0, passes: Object.create(null),
    prog: null, progSwitch: 0, fb: null, fbId: 0, nfb: 0, vp: [0, 0], bytes: Object.create(null), fbBinds: 0, clears: 0,
    reset() {
      this.c = Object.create(null); this.draws = 0; this.instDraws = 0; this.tris = 0; this.pts = 0; this.lines = 0; this.passes = Object.create(null);
      this.progSwitch = 0; this.bytes = Object.create(null); this.fbBinds = 0; this.clears = 0;
    },
  });
  const triCount = (mode, count) => (mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0);
  const bytesOf = (a) => { for (let i = a.length - 1; i >= 0; i--) { const v = a[i]; if (v && typeof v === 'object' && typeof v.byteLength === 'number') return v.byteLength; } return 0; };
  const draw = (mode, count, inst) => {
    S.draws++; if (inst > 1) S.instDraws++;
    const t = triCount(mode, count) * inst;
    S.tris += t; if (mode === 0) S.pts += count * inst; else if (mode >= 1 && mode <= 3) S.lines += count * inst;
    const key = (S.fbId ? 'fbo' + S.fbId : 'main') + ':' + S.vp[0] + 'x' + S.vp[1];
    const p = S.passes[key] || (S.passes[key] = { draws: 0, tris: 0 });
    p.draws++; p.tris += t;
  };
  const hook = (name, a) => {
    switch (name) {
      case 'bindFramebuffer': S.fbBinds++; S.fb = a[1]; S.fbId = a[1] ? (a[1].__id || (a[1].__id = ++S.nfb)) : 0; break;
      case 'viewport': S.vp = [a[2], a[3]]; break;
      case 'useProgram': if (a[0] !== S.prog) { S.progSwitch++; S.prog = a[0]; } break;
      case 'drawElements': draw(a[0], a[1], 1); break;
      case 'drawArrays': draw(a[0], a[2], 1); break;
      case 'drawElementsInstanced': draw(a[0], a[1], a[4]); break;
      case 'drawArraysInstanced': draw(a[0], a[2], a[3]); break;
      case 'drawRangeElements': draw(a[0], a[3], 1); break;
      case 'clear': S.clears++; break;
      case 'bufferData': S.bytes.bufferData = (S.bytes.bufferData || 0) + (typeof a[1] === 'number' ? a[1] : bytesOf(a)); break;
      case 'bufferSubData': S.bytes.bufferSubData = (S.bytes.bufferSubData || 0) + bytesOf(a); break;
      case 'texImage2D': case 'texSubImage2D': case 'texImage3D': case 'texSubImage3D':
      case 'compressedTexImage2D': case 'compressedTexImage3D': case 'compressedTexSubImage2D': case 'compressedTexSubImage3D': {
        let b = bytesOf(a);
        if (!b) { const s = a.find((v) => v && typeof v === 'object' && v.width > 0 && v.height > 0); if (s) b = s.width * s.height * 4; }
        S.bytes[name] = (S.bytes[name] || 0) + b; break;
      }
      default:
    }
  };
  for (const proto of [WebGL2RenderingContext.prototype]) {
    for (const name of Object.getOwnPropertyNames(proto)) {
      const d = Object.getOwnPropertyDescriptor(proto, name);
      if (!d || typeof d.value !== 'function' || name === 'constructor') continue;
      const orig = d.value;
      proto[name] = function (...a) {
        if (S.on) { S.c[name] = (S.c[name] || 0) + 1; hook(name, a); }
        return orig.apply(this, a);
      };
    }
  }
};

const GROUPS = {
  draws: ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements'],
  uniforms: null,   // every uniform*
  textureBinds: ['bindTexture', 'activeTexture', 'bindSampler'],
  buffers: ['bindBuffer', 'bindBufferBase', 'bindBufferRange', 'bindVertexArray', 'vertexAttribPointer', 'enableVertexAttribArray', 'disableVertexAttribArray', 'vertexAttribDivisor', 'vertexAttribIPointer'],
  state: ['enable', 'disable', 'blendFunc', 'blendFuncSeparate', 'blendEquation', 'blendEquationSeparate', 'depthFunc', 'depthMask', 'colorMask', 'cullFace', 'frontFace', 'scissor', 'polygonOffset', 'stencilFunc', 'stencilOp', 'stencilMask', 'clearColor', 'clearDepth', 'clearStencil', 'lineWidth', 'pixelStorei'],
  passes: ['bindFramebuffer', 'framebufferTexture2D', 'framebufferTextureLayer', 'drawBuffers', 'invalidateFramebuffer', 'clear', 'clearBufferfv', 'blitFramebuffer', 'viewport'],
  uploads: ['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'compressedTexImage2D', 'compressedTexImage3D', 'compressedTexSubImage2D', 'compressedTexSubImage3D', 'copyTexSubImage2D', 'generateMipmap', 'texStorage2D', 'texStorage3D'],
  syncLike: ['getError', 'readPixels', 'finish', 'flush', 'getParameter', 'getProgramParameter', 'getShaderParameter', 'getUniformLocation', 'getAttribLocation', 'getActiveUniform', 'getActiveAttrib', 'checkFramebufferStatus', 'getExtension', 'getSupportedExtensions', 'isContextLost', 'getTexParameter', 'getBufferSubData', 'fenceSync', 'clientWaitSync', 'getProgramInfoLog', 'getShaderInfoLog', 'getShaderPrecisionFormat', 'getUniformBlockIndex', 'getActiveUniformBlockParameter'],
  compiles: ['createShader', 'shaderSource', 'compileShader', 'createProgram', 'linkProgram', 'attachShader', 'deleteProgram', 'deleteShader'],
  creates: ['createTexture', 'createBuffer', 'createVertexArray', 'createFramebuffer', 'createRenderbuffer', 'deleteTexture', 'deleteBuffer', 'deleteVertexArray', 'deleteFramebuffer', 'deleteRenderbuffer'],
};

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '1316x823').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  const frames = Number(flags.frames || 40);
  const ratio = Number(flags.ratio || 0.25);
  const profile = flags.profile ? String(flags.profile).split(',') : [];
  const dist = path.resolve(flags.dist);
  const out = flags.json ? fs.createWriteStream(flags.json) : null;
  const emit = (o) => { const s = JSON.stringify(o); console.log(s); if (out) out.write(s + '\n'); };

  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; return await g.enterWorld('toaku', 'ta_beach'); });
  if (!entered) { console.error('the island did not open'); await browser.close(); process.exit(1); }
  const head = await page.evaluate(() => {
    const g = window.__game, R = g.renderer, gl = R.getContext();
    document.getElementById('hud').style.display = 'none';
    g.G.map.sky && g.G.map.sky.setHour(10, true);
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return { build: g.BUILD || null, gl: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), canvas: [R.domElement.width, R.domElement.height], pixelRatio: R.getPixelRatio(),
      shadow: { enabled: R.shadowMap.enabled, type: R.shadowMap.type, autoUpdate: R.shadowMap.autoUpdate } };
  });
  emit({ dist, size: `${w}x${h}`, frames, ratio, groups: Object.keys(GROUPS), ...head });

  let cdp = null;
  if (profile.length) { cdp = await ctx.newCDPSession(page); await cdp.send('HeapProfiler.enable'); await cdp.send('Profiler.enable'); }

  for (const s of SCENES) {
    if (only && !only.includes(s.name)) continue;
    let at, facing;
    if (s.landmark) at = null; else if (s.at) { at = s.at; facing = s.facing; } else { at = world(...s.player); facing = facingTo(at, world(...s.look)); }
    // 1) settle at a small buffer, then the counting windows
    const res = await page.evaluate(async ({ s, at, facing, frames, ratio, GROUPS }) => {
      const g = window.__game, G = g.G, map = G.map, R = g.renderer, S = window.__glc;
      g.stage.clear();
      const setRatio = (k) => { const c = R.domElement, cw = c.clientWidth || c.width / R.getPixelRatio(), ch = c.clientHeight || c.height / R.getPixelRatio(); R.setPixelRatio(k); R.setSize(cw, ch, false); };
      setRatio(ratio);
      if (s.landmark) {
        const m = map.world.landmark(s.landmark);
        at = m.stand || m.at;
        facing = s.lookWorld ? Math.atan2(s.lookWorld[0] - at[0], s.lookWorld[1] - at[1]) : (typeof m.facing === 'number' ? m.facing : s.facing || 0);
      }
      g.travel({ x: at[0], z: at[1], y: Infinity, facing });
      for (let i = 0; i < 150; i++) g.step(1);
      const window1 = (inp) => {
        S.reset(); S.on = true;
        const t0 = performance.now();
        for (let i = 0; i < frames; i++) g.step(1, inp);
        const ms = performance.now() - t0;
        S.on = false;
        const out = { frames, wallMsPerFrame: +(ms / frames).toFixed(1), counts: {}, groups: {}, passes: {}, bytesPerFrame: {}, topCalls: [] };
        const per = (v) => +(v / frames).toFixed(2);
        const names = Object.keys(S.c);
        for (const n of names) out.counts[n] = per(S.c[n]);
        const sum = (list) => per(list.reduce((a, n) => a + (S.c[n] || 0), 0));
        for (const [k, list] of Object.entries(GROUPS)) out.groups[k] = list ? sum(list) : per(names.filter((n) => n.startsWith('uniform')).reduce((a, n) => a + S.c[n], 0));
        out.groups.total = per(names.reduce((a, n) => a + S.c[n], 0));
        out.drawsPerFrame = per(S.draws); out.instancedDraws = per(S.instDraws); out.trianglesPerFrame = Math.round(S.tris / frames);
        out.programSwitches = per(S.progSwitch); out.fbBinds = per(S.fbBinds);
        for (const [k, p] of Object.entries(S.passes)) out.passes[k] = { draws: per(p.draws), tris: Math.round(p.tris / frames) };
        for (const [k, v] of Object.entries(S.bytes)) out.bytesPerFrame[k] = Math.round(v / frames);
        out.topCalls = names.sort((a, b) => S.c[b] - S.c[a]).slice(0, 14).map((n) => `${n} ${per(S.c[n])}`);
        return out;
      };
      const res = { scene: s.name, player: [G.player.pos.x, G.player.pos.y, G.player.pos.z].map((v) => +v.toFixed(1)) };
      res.rungs = [];
      const pm = g.perfManager.pm, lvl = g.perfManager.levels;
      for (let L = 0; L <= 10; L++) {
        pm.ladder.frozen = true; pm.ladder.level = L;
        g.perfManager.applyLevels();
        setRatio(ratio);                                   // (applyLevels put the buffer at its own size)
        for (let i = 0; i < 40; i++) g.step(1);            // (let the levels settle: props, cover, village levels, island quality)
        const w = window1({});
        res.rungs.push({ L, levels: { shadowEvery: lvl.shadowEvery, vegetation: lvl.vegetation, effects: lvl.effects, lod: lvl.lod, falls: lvl.falls, shader: lvl.shader, aniso: lvl.aniso, scale: lvl.scale, q: lvl.q }, draws: w.drawsPerFrame, tris: w.trianglesPerFrame, passes: w.passes, groups: w.groups, programSwitches: w.programSwitches, stats: g.renderStats() });
      }
      pm.ladder.level = 0; g.perfManager.applyLevels();
      res.stats = g.renderStats();
      const c = R.shadowMap;
      res.shadowMap = { size: c.map ? [c.map.width, c.map.height] : null };
      return res;
    }, { s, at, facing, frames, ratio, GROUPS });
    emit(res);

    // 2) allocation and CPU profile at a tiny buffer
    if (false) {
      await page.evaluate((ratio) => { const g = window.__game, R = g.renderer; const c = R.domElement, cw = c.clientWidth, ch = c.clientHeight; R.setPixelRatio(ratio); R.setSize(cw, ch, false); for (let i = 0; i < 20; i++) g.step(1); }, 0.12);
      for (const mode of ['idle', 'run']) {
        await cdp.send('HeapProfiler.collectGarbage');
        await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
        await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
        await cdp.send('Profiler.start');
        const N = 120;
        const timing = await page.evaluate(({ N, mode }) => {
          const g = window.__game, inp = mode === 'run' ? { moveY: 1 } : {};
          const ft = [];
          for (let i = 0; i < N; i++) { const t0 = performance.now(); g.step(1, inp); ft.push(performance.now() - t0); }
          ft.sort((a, b) => a - b);
          return { medianMs: +ft[N >> 1].toFixed(1), p95Ms: +ft[Math.floor(N * 0.95)].toFixed(1), worstMs: +ft[N - 1].toFixed(1) };
        }, { N, mode });
        const { profile: cpu } = await cdp.send('Profiler.stop');
        const { profile: heap } = await cdp.send('HeapProfiler.stopSampling');
        // allocation: sum selfSize by function
        const byFn = new Map(); let total = 0;
        const walkHeap = (n) => { const f = n.callFrame; const key = `${f.functionName || '(anon)'} @${(f.url || '').split('/').pop()}:${f.lineNumber}`; byFn.set(key, (byFn.get(key) || 0) + n.selfSize); total += n.selfSize; for (const c of n.children) walkHeap(c); };
        walkHeap(heap.head);
        const topAlloc = [...byFn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${Math.round(v / N)} B/frame`);
        // cpu: self time by function (microseconds per sample delta)
        const nodes = new Map(cpu.nodes.map((n) => [n.id, n]));
        const self = new Map(); let sumUs = 0;
        for (let i = 0; i < cpu.samples.length; i++) {
          const n = nodes.get(cpu.samples[i]); const dt = cpu.timeDeltas[i] || 0; sumUs += dt;
          const f = n.callFrame; const key = `${f.functionName || '(anon)'} @${(f.url || '').split('/').pop()}:${f.lineNumber}`;
          self.set(key, (self.get(key) || 0) + dt);
        }
        const topCpu = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => `${k} ${(v / 1000 / N).toFixed(2)} ms/frame`);
        emit({ scene: s.name, profile: mode, frames: N, timingAtTinyBuffer: timing, allocBytesPerFrame: Math.round(total / N), topAlloc, cpuMsPerFrame: +(sumUs / 1000 / N).toFixed(2), topCpu });
      }
    }
  }
  if (problems.length) emit({ problems });
  if (out) out.end();
  await browser.close();
})().catch((e) => { console.error(String(e.stack || e).slice(0, 2500)); process.exit(1); });
