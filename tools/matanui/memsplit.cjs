// Memory at the beach start, split, for the report's memory section (observations only):
// 1. textures: every texture the scene's materials refer to, sized as perfscenes.cjs sizes them (its textureMB), and
//    also those a material hands its shader only when it is compiled (onBeforeCompile, called here on a stand-in
//    shader at the very end, since it may keep a reference to the shader it was given);
// 2. array buffers: CDP's total of backing stores after a full collection (as perfscenes.cjs), and the buffers
//    reachable through the island object's own fields (G.map; data properties only, never `parent`), each buffer
//    given to the first field that reaches it. What only closures hold is not reachable this way.
//
//   node tools/matanui/memsplit.cjs <dist> > memsplit.json
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const dist = path.resolve(process.argv[2]);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const page = await (await browser.newContext({ viewport: { width: 1170, height: 540 }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e).slice(0, 300)));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const ok = await page.evaluate(async () => { const g = window.__game; g.manual = true; const r = await g.enterWorld('toaku', 'ta_beach'); for (let i = 0; i < 150; i++) g.step(1); return r; });
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(async () => { if (window.gc) for (let i = 0; i < 3; i++) { window.gc(); await new Promise((r) => setTimeout(r, 200)); } });
  const u = await cdp.send('Runtime.getHeapUsage');
  const heap = { heapMB: +(u.usedSize / 1048576).toFixed(1), buffersMB: +((u.backingStorageSize || 0) / 1048576).toFixed(1) };

  const buffers = await page.evaluate(() => {
    const g = window.__game, map = g.G.map;
    const seenObj = new Set(), seenBuf = new Set();
    const skip = (v) => (typeof Node !== 'undefined' && v instanceof Node) || (typeof ImageBitmap !== 'undefined' && v instanceof ImageBitmap)
      || (typeof HTMLElement !== 'undefined' && v instanceof HTMLElement) || /^WebGL/.test((v.constructor && v.constructor.name) || '');
    const walk = (root) => {
      const stack = [root];
      let bytes = 0;
      while (stack.length) {
        const v = stack.pop();
        if (v === null || typeof v !== 'object' || seenObj.has(v)) continue;
        seenObj.add(v);
        if (ArrayBuffer.isView(v)) { const b = v.buffer; if (!seenBuf.has(b)) { seenBuf.add(b); bytes += b.byteLength; } continue; }
        if (v instanceof ArrayBuffer) { if (!seenBuf.has(v)) { seenBuf.add(v); bytes += v.byteLength; } continue; }
        if (skip(v)) continue;
        if (v instanceof Map) { for (const [k, x] of v) { stack.push(k); stack.push(x); } continue; }
        if (v instanceof Set) { for (const x of v) stack.push(x); continue; }
        if (Array.isArray(v)) { for (const x of v) if (x && typeof x === 'object') stack.push(x); continue; }
        let ds;
        try { ds = Object.getOwnPropertyDescriptors(v); } catch (e) { continue; }
        for (const k in ds) {
          if (k === 'parent' || !('value' in ds[k])) continue;
          const x = ds[k].value;
          if (x && typeof x === 'object') stack.push(x);
        }
      }
      return bytes;
    };
    const MB = (b) => +(b / 1048576).toFixed(2);
    const out = [];
    const DETAIL = new Set(['world', 'props', 'ground', 'tiles']);
    seenObj.add(map);
    const ds = Object.getOwnPropertyDescriptors(map);
    // the island's data first, so that what everything else shares with it is counted there
    const keys = Object.keys(ds).sort((a, b) => (a === 'world' ? -1 : b === 'world' ? 1 : 0));
    for (const k of keys) {
      if (!('value' in ds[k])) continue;
      const v = ds[k].value;
      if (!v || typeof v !== 'object') continue;
      if (DETAIL.has(k)) {
        seenObj.add(v);
        let d2;
        try { d2 = Object.getOwnPropertyDescriptors(v); } catch (e) { d2 = {}; }
        for (const k2 in d2) {
          if (!('value' in d2[k2])) continue;
          const b = walk(d2[k2].value);
          if (b > 0) out.push({ field: `${k}.${k2}`, MB: MB(b) });
        }
      } else {
        const b = walk(v);
        if (b > 0) out.push({ field: k, MB: MB(b) });
      }
    }
    const island = out.reduce((s, x) => s + x.MB, 0);
    // then the rest of the game's state, for comparison (the fighters, the HUD's data, ...)
    const rest = walk(g.G);
    out.sort((a, b) => b.MB - a.MB);
    return { islandMB: +island.toFixed(1), restOfGameMB: MB(rest), fields: out };
  });

  const textures = await page.evaluate(() => {
    const g = window.__game, scene = g.scene;
    const seen = new Map();
    const size = (t) => {
      const faces = Array.isArray(t.image) ? t.image : [t.image];
      let b = 0, dims = '';
      for (const im of faces) { if (!im) continue; const w = im.width || 0, h = im.height || 0, d = im.depth || 1; dims = `${w}x${h}${d > 1 ? 'x' + d : ''}`; b += im.data && im.data.byteLength ? im.data.byteLength : w * h * d * 4; }
      if (t.generateMipmaps && [1004, 1005, 1007, 1008].includes(t.minFilter)) b *= 4 / 3;
      return { dims, b };
    };
    const add = (t, where, how) => {
      if (!t || !t.isTexture) return;
      if (seen.has(t)) { const e = seen.get(t); if (e.where.size < 3) e.where.add(where); if (how === 'own') e.how = 'own'; return; }
      if (t.isCompressedTexture) { seen.set(t, { dims: 'compressed', b: (t.mipmaps || []).reduce((s, m) => s + (m.data ? m.data.byteLength : 0), 0), how, where: new Set([where]) }); return; }
      const { dims, b } = size(t);
      seen.set(t, { dims, b, how, where: new Set([where]) });
    };
    const fromU = (us, where, how) => { if (us) for (const [k, q] of Object.entries(us)) { const v = q && q.value; if (v && v.isTexture) add(v, `${where}.${k}`, how); else if (Array.isArray(v)) v.forEach((x) => add(x, `${where}.${k}`, how)); } };
    const mats = new Set();
    scene.traverse((o) => {
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) mats.add([m, o]);
      if (o.customDepthMaterial) mats.add([o.customDepthMaterial, o]);
      if (o.customDistanceMaterial) mats.add([o.customDistanceMaterial, o]);
      if (o.isLight && o.shadow && o.shadow.map) add(o.shadow.map.texture, 'shadow:' + (o.name || o.type), 'own');
    });
    // perfscenes.cjs's rule: the material's own maps, its uniforms, its userData uniforms
    for (const [m, o] of mats) {
      const where = `${o.name || o.type}:${m.name || m.type}`;
      for (const k in m) { const v = m[k]; if (v && v.isTexture) add(v, `${where}.${k}`, 'own'); }
      fromU(m.uniforms, where, 'own');
      fromU(m.userData && m.userData.uniforms, where, 'own');
    }
    if (scene.background && scene.background.isTexture) add(scene.background, 'background', 'own');
    if (scene.environment) add(scene.environment, 'environment', 'own');
    // then what the materials add when compiled
    const done = new Set();
    for (const [m, o] of mats) {
      if (done.has(m) || typeof m.onBeforeCompile !== 'function') continue;
      done.add(m);
      const stand = { uniforms: {}, defines: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n', fragmentShader: '#include <common>\n', shaderName: '' };
      try { m.onBeforeCompile(stand, {}); } catch (e) { /* (a hook that needs the real renderer: skipped) */ }
      fromU(stand.uniforms, `${o.name || o.type}:${m.name || m.type} (compiled)`, 'compiled');
    }
    const list = [...seen.values()].map((e) => ({ MB: +(e.b / 1048576).toFixed(2), dims: e.dims, how: e.how, where: [...e.where].join(' | ').slice(0, 160) }));
    const sum = (f) => +list.filter(f).reduce((s, e) => s + e.MB, 0).toFixed(1);
    return { ownMB: sum((e) => e.how === 'own'), compiledOnlyMB: sum((e) => e.how === 'compiled'), allMB: sum(() => true), count: list.length,
      compiledOnly: list.filter((e) => e.how === 'compiled').sort((a, b) => b.MB - a.MB), own: list.filter((e) => e.how === 'own').sort((a, b) => b.MB - a.MB).slice(0, 14) };
  });
  console.log(JSON.stringify({ build: dist, entered: ok, heap, buffers, textures, problems }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
