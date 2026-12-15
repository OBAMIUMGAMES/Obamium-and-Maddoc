// WALK CENSUS - what each frame of a RUN through the village asks of WebGL, one row per frame (hardware independent
// counts; the milliseconds are this machine's JS time for the step, NOT a phone's). It answers one question the standing
// census cannot: while the fighter moves, which frames carry first-sight work (a buffer or texture created, bytes
// uploaded, a shader compiled, a ground tile built) and are those the slow ones? Observations only.
//
//   node census-walk.cjs --dist=<web build folder> [--size=1316x823] [--ratio=0.12] [--steps=600] [--route=bridge|beach]
//        [--json=out.jsonl] [--rows=out-rows.jsonl]
//
// Same GL wrapper as census.cjs. Each step is g.step(1, {moveY: 1}) = one 1/60 s tick of the game plus one render.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const VILLAGE = JSON.parse(fs.readFileSync('/home/user/Obamium-and-Maddoc/tools/villages/ta_koro.json', 'utf8')).place;
const world = (x, z) => [VILLAGE.at[0] + x * Math.cos(VILLAGE.yaw) + z * Math.sin(VILLAGE.yaw), VILLAGE.at[1] - x * Math.sin(VILLAGE.yaw) + z * Math.cos(VILLAGE.yaw)];
const facingTo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);

const ROUTES = {
  // the bridge to the court and past it: 22 m east of the village's axis, 150 m out, running at the gate
  bridge: { player: [22, 150], look: [22, 60] },
  // from the beach at the foot of the approach, running at the village
  beach: { landmark: 'ta_beach', lookWorld: VILLAGE.at },
  // the court to the lava falls
  court: { player: [5, 20], look: [20, -92] },
};

const INIT = () => {
  const S = (window.__glc = { on: false, c: Object.create(null), bytes: Object.create(null), draws: 0, tris: 0 });
  const triCount = (mode, count) => (mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0);
  const bytesOf = (a) => { for (let i = a.length - 1; i >= 0; i--) { const v = a[i]; if (v && typeof v === 'object' && typeof v.byteLength === 'number') return v.byteLength; } return 0; };
  const hook = (name, a) => {
    switch (name) {
      case 'drawElements': S.draws++; S.tris += triCount(a[0], a[1]); break;
      case 'drawArrays': S.draws++; S.tris += triCount(a[0], a[2]); break;
      case 'drawElementsInstanced': S.draws++; S.tris += triCount(a[0], a[1]) * a[4]; break;
      case 'drawArraysInstanced': S.draws++; S.tris += triCount(a[0], a[2]) * a[3]; break;
      case 'bufferData': S.bytes.bufferData = (S.bytes.bufferData || 0) + (typeof a[1] === 'number' ? a[1] : bytesOf(a)); break;
      case 'bufferSubData': S.bytes.bufferSubData = (S.bytes.bufferSubData || 0) + bytesOf(a); break;
      case 'texImage2D': case 'texSubImage2D': case 'texImage3D': case 'texSubImage3D':
      case 'compressedTexImage2D': case 'compressedTexImage3D': case 'compressedTexSubImage2D': case 'compressedTexSubImage3D': {
        let b = bytesOf(a);
        if (!b) { const s = a.find((v) => v && typeof v === 'object' && v.width > 0 && v.height > 0); if (s) b = s.width * s.height * 4; }
        S.bytes.tex = (S.bytes.tex || 0) + b; break;
      }
      default:
    }
  };
  const proto = WebGL2RenderingContext.prototype;
  for (const name of Object.getOwnPropertyNames(proto)) {
    const d = Object.getOwnPropertyDescriptor(proto, name);
    if (!d || typeof d.value !== 'function' || name === 'constructor') continue;
    const orig = d.value;
    proto[name] = function (...a) {
      if (S.on) { S.c[name] = (S.c[name] || 0) + 1; hook(name, a); }
      return orig.apply(this, a);
    };
  }
};

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '1316x823').split('x').map(Number);
  const ratio = Number(flags.ratio || 0.12), steps = Number(flags.steps || 600);
  const routeName = flags.route || 'bridge', R0 = ROUTES[routeName];
  const dist = path.resolve(flags.dist);
  const out = flags.json ? fs.createWriteStream(flags.json) : null;
  const rowsOut = flags.rows ? fs.createWriteStream(flags.rows) : null;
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
  await page.evaluate(() => { document.getElementById('hud').style.display = 'none'; window.__game.G.map.sky && window.__game.G.map.sky.setHour(10, true); });

  let at, facing;
  if (R0.landmark) at = null; else { at = world(...R0.player); facing = facingTo(at, world(...R0.look)); }
  const res = await page.evaluate(async ({ R0, at, facing, ratio, steps }) => {
    const g = window.__game, G = g.G, map = G.map, R = g.renderer, S = window.__glc;
    g.stage.clear();
    const c = R.domElement, cw = c.clientWidth, ch = c.clientHeight;
    R.setPixelRatio(ratio); R.setSize(cw, ch, false);
    if (R0.landmark) {
      const m = map.world.landmark(R0.landmark);
      at = m.stand || m.at;
      facing = Math.atan2(R0.lookWorld[0] - at[0], R0.lookWorld[1] - at[1]);
    }
    // arrive as the game does: a travel, then the settling frames (tiles and props stream in standing still)
    g.travel({ x: at[0], z: at[1], y: Infinity, facing });
    for (let i = 0; i < 150; i++) g.step(1);
    const rows = [];
    const snap = () => ({ c: { ...S.c }, b: { ...S.bytes }, d: S.draws, t: S.tris });
    const n = (o, k) => o[k] || 0;
    let prev = null;
    S.on = true;
    prev = snap();
    const tiles0 = map.tiles && map.tiles.stats ? map.tiles.stats.built : 0;
    let tilesPrev = tiles0;
    for (let i = 0; i < steps; i++) {
      const t0 = performance.now();
      g.step(1, { moveY: 1 });
      const ms = performance.now() - t0;
      const cur = snap();
      const d = (k) => n(cur.c, k) - n(prev.c, k);
      const tb = map.tiles && map.tiles.stats ? map.tiles.stats.built : 0;
      rows.push({
        i, ms: +ms.toFixed(2),
        x: +G.player.pos.x.toFixed(1), z: +G.player.pos.z.toFixed(1),
        draws: cur.d - prev.d, tris: cur.t - prev.t,
        bufData: (n(cur.b, 'bufferData') - n(prev.b, 'bufferData')), bufSub: (n(cur.b, 'bufferSubData') - n(prev.b, 'bufferSubData')), tex: (n(cur.b, 'tex') - n(prev.b, 'tex')),
        createBuf: d('createBuffer'), createTex: d('createTexture'), createVao: d('createVertexArray'), createFbo: d('createFramebuffer'),
        delBuf: d('deleteBuffer'), delTex: d('deleteTexture'),
        progs: d('linkProgram'), shaders: d('compileShader'),
        sync: d('getError') + d('readPixels') + d('finish') + d('getParameter') + d('getProgramParameter') + d('getShaderParameter') + d('getUniformLocation') + d('getActiveUniform'),
        tilesBuilt: tb - tilesPrev,
      });
      tilesPrev = tb; prev = cur;
    }
    S.on = false;
    const info = g.renderStats();
    return { rows, info, end: [G.player.pos.x, G.player.pos.y, G.player.pos.z].map((v) => +v.toFixed(1)) };
  }, { R0, at, facing, ratio, steps });

  const rows = res.rows;
  if (rowsOut) { for (const r of rows) rowsOut.write(JSON.stringify(r) + '\n'); rowsOut.end(); }
  const q = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };
  const ms = rows.map((r) => r.ms);
  const p50 = q(ms, 0.5);
  const slow = rows.filter((r) => r.ms > Math.max(3 * p50, p50 + 3));
  const withEvent = (r) => r.createBuf + r.createTex + r.createVao + r.createFbo + r.progs + r.shaders + r.tilesBuilt > 0 || r.bufData > 0 || r.tex > 0;
  const summary = {
    route: routeName, steps, ratio, end: res.end, info: res.info,
    ms: { p50, p90: q(ms, 0.9), p95: q(ms, 0.95), p99: q(ms, 0.99), max: Math.max(...ms), mean: +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(2) },
    slowFrames: slow.length, slowThresholdMs: +Math.max(3 * p50, p50 + 3).toFixed(2),
    slowWithEvent: slow.filter(withEvent).length,
    framesWithBufferCreate: rows.filter((r) => r.createBuf > 0).length, framesWithTextureCreate: rows.filter((r) => r.createTex > 0).length,
    framesWithProgramLink: rows.filter((r) => r.progs > 0).length, framesWithTileBuilt: rows.filter((r) => r.tilesBuilt > 0).length,
    framesWithBufferData: rows.filter((r) => r.bufData > 0).length,
    framesWithBigUpload: rows.filter((r) => r.bufData + r.bufSub + r.tex > 256 * 1024).length,
    uploadBytesTotal: { bufferData: rows.reduce((a, r) => a + r.bufData, 0), bufferSubData: rows.reduce((a, r) => a + r.bufSub, 0), tex: rows.reduce((a, r) => a + r.tex, 0) },
    uploadBytesPerFrameP50: q(rows.map((r) => r.bufData + r.bufSub + r.tex), 0.5), uploadBytesPerFrameP95: q(rows.map((r) => r.bufData + r.bufSub + r.tex), 0.95), uploadBytesPerFrameMax: Math.max(...rows.map((r) => r.bufData + r.bufSub + r.tex)),
    syncFrames: rows.filter((r) => r.sync > 0).length,
    drawsP50: q(rows.map((r) => r.draws), 0.5), drawsMin: Math.min(...rows.map((r) => r.draws)), drawsMax: Math.max(...rows.map((r) => r.draws)),
    trisP50: q(rows.map((r) => r.tris), 0.5), trisMin: Math.min(...rows.map((r) => r.tris)), trisMax: Math.max(...rows.map((r) => r.tris)),
    worst: [...rows].sort((a, b) => b.ms - a.ms).slice(0, 12),
    eventFrames: rows.filter(withEvent).slice(0, 40),
  };
  emit(summary);
  if (problems.length) emit({ problems });
  if (out) out.end();
  await browser.close();
})().catch((e) => { console.error(String(e.stack || e).slice(0, 2500)); process.exit(1); });
