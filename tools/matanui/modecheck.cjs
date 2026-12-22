// WHAT EACH MODE KEEPS ON THE GPU: the bytes of every buffer and texture alive in WebGL, and three's counts, at the main
// menu, on the island, in the horde after the island, in VS MODE, and back on the island. A mode should hold only what it
// draws (src/js/modeAssets.js).
//
//   node tools/matanui/modecheck.cjs [--dist=DIR]
//
// Observations: a table. It fails (exit 1) only when a step does not run or the page reports an error.
const { chromium } = require('playwright');
const path = require('path');
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v === undefined ? true : v]; }));

/** Counts what WebGL holds: runs in the page before the game. */
function meter() {
  const P = WebGL2RenderingContext.prototype, live = { buf: new Map(), tex: new Map() };
  let buf = {}, tex = {}, unit = 0;
  const bpp = { 0x8058: 4, 0x8C43: 4, 0x8229: 1, 0x822B: 2, 0x8051: 3, 0x881A: 8, 0x8814: 16, 0x822D: 2, 0x822E: 4, 0x822F: 4, 0x8230: 8, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x81A5: 2, 0x8C3A: 4, 0x8059: 4 };
  const wrap = (n, f) => { const o = P[n]; P[n] = function (...a) { f.apply(this, a); return o.apply(this, a); }; };
  const key = (t) => `${unit}:${t >= 0x8515 && t <= 0x851A ? 0x8513 : t}`;
  const add = (t, k, n) => { const x = tex[key(t)]; if (x) { const m = live.tex.get(x) || {}; m[k] = n; live.tex.set(x, m); } };
  wrap('bindBuffer', (t, b) => { buf[t] = b; });
  wrap('bindVertexArray', () => { buf[0x8893] = null; });
  wrap('bufferData', (t, d) => { if (buf[t]) live.buf.set(buf[t], typeof d === 'number' ? d : d ? d.byteLength : 0); });
  wrap('deleteBuffer', (b) => { live.buf.delete(b); });
  wrap('activeTexture', (u) => { unit = u; });
  wrap('bindTexture', (t, x) => { tex[`${unit}:${t}`] = x; });
  wrap('deleteTexture', (x) => { live.tex.delete(x); });
  wrap('texStorage2D', (t, l, f, w, h) => { let n = 0; const b = bpp[f] || (f >= 0x93B0 && f <= 0x93DD ? 0.6 : 4); for (let i = 0; i < l; i++) n += Math.max(1, w >> i) * Math.max(1, h >> i) * b; add(t, 's', n * (t === 0x8513 ? 6 : 1)); });
  wrap('texStorage3D', (t, l, f, w, h, d) => { let n = 0; const b = bpp[f] || (f >= 0x93B0 && f <= 0x93DD ? 0.6 : 4); for (let i = 0; i < l; i++) n += Math.max(1, w >> i) * Math.max(1, h >> i) * d * b; add(t, 's', n); });
  wrap('texImage2D', (t, l, f, w, h) => { if (typeof h === 'number' && typeof w === 'number' && w > 4) add(t, `${t}:${l}`, w * h * (bpp[f] || 4)); });
  window.__glBytes = () => { let b = 0, t = 0; for (const n of live.buf.values()) b += n; for (const m of live.tex.values()) for (const n of Object.values(m)) t += n; return { buffers: Math.round(b / 104857.6) / 10, textures: Math.round(t / 104857.6) / 10 }; };
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 800)}`));
  await page.addInitScript(meter);
  const t0 = Date.now();
  await page.goto('file://' + path.resolve(flags.dist || 'dist') + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  console.log(`ready after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const steps = {
    menu: async () => true,
    island: async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); },
    horde: async () => { const g = window.__game; document.querySelector('#btn-quit').click(); g.showSelect(); g.newGame('toaku', 'desert'); for (let i = 0; i < 240; i++) g.step(1); return g.G.enemies.length > 0; },
    vs: async () => { const g = window.__game; document.querySelector('#btn-quit').click(); g.vs.open(); g.vs.startMatch(['toaku', 'tahu']); for (let i = 0; i < 60; i++) g.step(1); return true; },
    'island again': async () => { const g = window.__game; document.querySelector('#btn-quit').click(); return g.enterWorld('tahu', 'ta_beach'); },
    'horde again': async () => { const g = window.__game; document.querySelector('#btn-quit').click(); g.showSelect(); g.newGame('dreadnought', 'glatorian'); for (let i = 0; i < 240; i++) g.step(1); return g.G.enemies.length > 0; },
  };
  let bad = false;
  for (const [name, f] of Object.entries(steps)) {
    const t = Date.now();
    let ok;
    try { ok = await page.evaluate(f); } catch (e) { ok = String(e).slice(0, 300); }
    const s = (Date.now() - t) / 1000;
    const r = await page.evaluate(async () => {
      const g = window.__game;
      g.renderOnly(); await new Promise((q) => setTimeout(q, 1200)); g.renderOnly();
      for (let i = 0; i < 4; i++) { if (window.gc) window.gc(); await new Promise((q) => setTimeout(q, 150)); }
      const st = g.renderStats();
      return { ...window.__glBytes(), geometries: st.geometries, textureCount: st.textures, heap: Math.round(performance.memory.usedJSHeapSize / 1048576), mode: g.G.mode, map: g.G.map.id };
    });
    if (ok !== true) bad = true;
    console.log(name.padEnd(13), ok === true ? 'ok  ' : `FAILED ${ok}`, JSON.stringify(r), `${s.toFixed(1)} s`);
  }
  if (problems.length) { bad = true; console.log('problems:\n' + problems.slice(0, 10).join('\n')); }
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
