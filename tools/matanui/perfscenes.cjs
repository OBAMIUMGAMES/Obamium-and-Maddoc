// MATA NUI - the same scenes measured in a build, so that two builds can be compared (headless Chromium,
// SwiftShader: counts and CPU times, not a phone's frame rate).
//
//   node tools/matanui/perfscenes.cjs [--dist=dist] [--size=1170x540] [--only=name,...] [--run] [--speeds=7,14,28]
//
// Each scene puts the fighter at a fixed place facing a fixed way, lets the island settle around him with the game's
// own chase camera (everything that streams is built), then draws `frames` frames and reports: triangles, draw
// calls, programs, what the island holds in geometry buffers (MB), the textures the scene refers to (MB, an estimate
// of what the GPU holds for them), the JS heap, the props rings and near ring, the villages, the water and the
// terrain tiles. First, the load times and the JS heap after a full collection, at the menu and in the world.
// `--run`: the island streamed past a viewer moving in a straight line at each speed (m/s) for `seconds` s at 30
// frames a second, the camera behind him: per frame the CPU time of the island's update and of its camera pass, and
// what was built - the cost of streaming at that speed.
// Observations only: it prints numbers and judges nothing.
const { chromium } = require('playwright');
const path = require('path');

// places in a site's frame ([out, side] from its middle along its way out), as tools/matanui/koroshots.cjs gives them
const SCENES = [
  { name: 'ta-wahi-beach-start', landmark: 'ta_beach', facing: -Math.PI / 2 },
  { name: 'ga-koro-great-pad', site: 'ga_koro', player: [5, -3], look: [44, 0] },
  { name: 'ga-koro-shore-walkway', site: 'ga_koro', player: [86, 0], look: [44, 0] },
  { name: 'ta-koro-bridge', site: 'ta_koro', player: [128, 0], look: [70, 0] },
  { name: 'ta-koro-court', site: 'ta_koro', player: [6, 2], look: [40, 14] },
  { name: 'po-koro-middle', site: 'po_koro', player: [16, 1], look: [-40, 0] },
  { name: 'ko-koro-plaza', site: 'ko_koro', player: [4, 3], look: [-40, 0] },
  { name: 'le-koro-plaza', site: 'le_koro', player: [4, 3], look: [-40, 0] },
  { name: 'le-wahi-forest-deep', at: [736, 1072], facing: 0.35 },      // (the densest 64 m cell of Le-Wahi's trees)
  { name: 'ga-wahi-harakeke', at: [608, -528], facing: -2.38 },        // (the densest cell of harakeke, toward Ga-Koro)
  { name: 'kini-nui-platform', site: 'kini_nui', player: [3, 2], look: [-30, 0] },
];
// the straight runs of --run: [start x, z], heading (rad, 0 = +z), metres
const RUNS = [
  { name: 'through-le-wahi', from: [600, 760], heading: 0.41, metres: 420 },
  { name: 'ga-wahi-to-ga-koro', from: [700, -380], heading: -2.475, metres: 420 },
];

(async () => {
  const args = process.argv.slice(2), flags = {};
  args.forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '1170x540').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.type()}: ${m.text().slice(0, 500)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  // (--query=class=low: the page's own URL parameters, e.g. the device class main.js would pick on a phone)
  await page.goto('file://' + dist + '/index.html' + (flags.query ? '?' + flags.query : ''));
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  // the JS heap after a full collection, at the menu and once the island has settled round him at the beach: V8's
  // own heap (code, strings, objects) and the array buffers' backing stores (geometry kept on the CPU side, decoded
  // kits and island data) apart
  const cdp = await page.context().newCDPSession(page);
  const memory = async () => {
    await page.evaluate(async () => { if (window.gc) for (let i = 0; i < 3; i++) { window.gc(); await new Promise((r) => setTimeout(r, 200)); } });
    const u = await cdp.send('Runtime.getHeapUsage');
    return { heapMB: +(u.usedSize / 1048576).toFixed(1), buffersMB: +((u.backingStorageSize || 0) / 1048576).toFixed(1) };
  };
  const atMenu = await memory();
  const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; return { ok: await g.enterWorld('toaku', 'ta_beach'), loadMs: g.G.worldLoadMs, enterMs: g.G.worldEnterMs }; });
  if (entered.ok) await page.evaluate(() => { for (let i = 0; i < 150; i++) window.__game.step(1); });
  console.log(JSON.stringify({ build: dist, size: `${w}x${h}`, entered, memory: { menu: atMenu, world: entered.ok ? await memory() : null } }));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }

  await page.evaluate(() => {
    const g = window.__game, map = g.G.map, meta = map.world.meta;
    document.getElementById('hud').style.display = 'none';
    const siteAt = (id, q) => {
      const s = meta.structures.sites.find((m) => m.id === id), c = s.at, out = s.out || [0, -1], side = [-out[1], out[0]];
      return [c[0] + out[0] * q[0] + side[0] * q[1], c[1] + out[1] * q[0] + side[1] * q[1]];
    };
    // bytes of every geometry the island holds (its attributes and indices), once each
    const held = () => {
      const seen = new Set();
      let bytes = 0;
      map.group.traverse((o) => {
        if (!o.geometry || seen.has(o.geometry)) return;
        seen.add(o.geometry);
        // (by their count: landmarks let go of their numbers once they are on the GPU, gpuOnly.js)
        for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) if (a) bytes += a.count * a.itemSize * a.array.BYTES_PER_ELEMENT;
        if (o.isInstancedMesh) bytes += o.instanceMatrix.array.byteLength;
      });
      return bytes;
    };
    // bytes of the textures the scene's materials (own maps, uniforms, userData uniforms), lights' shadow maps and
    // background refer to, once each, as the GPU holds them (no GPU
    // compression in this game: an image is width x height x 4, a data texture its own bytes, a cube six faces, a
    // third more for mipmaps); an estimate: textures loaded but held by nothing in the scene are not counted
    const tex = () => {
      const seen = new Set(), scene = g.scene;
      let bytes = 0;
      const add = (t) => {
        if (!t || !t.isTexture || seen.has(t)) return;
        seen.add(t);
        if (t.isCompressedTexture) { for (const m of t.mipmaps || []) bytes += m.data ? m.data.byteLength : 0; return; }
        const faces = Array.isArray(t.image) ? t.image : [t.image];
        let b = 0;
        for (const im of faces) {
          if (!im) continue;
          const w = im.width || 0, h = im.height || 0, d = im.depth || 1;
          b += im.data && im.data.byteLength ? im.data.byteLength : w * h * d * 4;
        }
        if (t.generateMipmaps && [1004, 1005, 1007, 1008].includes(t.minFilter)) b *= 4 / 3;
        bytes += b;
      };
      const fromUniforms = (us) => {
        if (us) for (const u of Object.values(us)) {
          const v = u && u.value;
          if (v && v.isTexture) add(v); else if (Array.isArray(v)) v.forEach((q) => add(q));
        }
      };
      const fromMaterial = (m) => {
        for (const k in m) { const v = m[k]; if (v && v.isTexture) add(v); }
        fromUniforms(m.uniforms);
        fromUniforms(m.userData && m.userData.uniforms);       // (the island's own shaders keep theirs here)
      };
      scene.traverse((o) => {
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        ms.forEach(fromMaterial);
        if (o.customDepthMaterial) fromMaterial(o.customDepthMaterial);
        if (o.isLight && o.shadow && o.shadow.map) add(o.shadow.map.texture);
      });
      if (scene.background && scene.background.isTexture) add(scene.background);
      if (scene.environment) add(scene.environment);
      return bytes;
    };
    window.__perf = { siteAt, held, tex };
  });

  const results = [];
  for (const s of SCENES) {
    if (only && !only.includes(s.name)) continue;
    const r = await page.evaluate(async (s) => {
      const g = window.__game, G = g.G, map = G.map, P = window.__perf, meta = map.world.meta;
      let at, facing, y;
      if (s.landmark) { const m = map.world.landmark(s.landmark); at = m.stand || m.at; facing = s.facing; }
      else if (s.at) { at = s.at; facing = s.facing; }
      else if (s.cave) {
        const d = meta.structures.sites.find((q) => q.id === 'onu_koro');
        at = [d.at[0] + s.cave[0], d.at[1] + s.cave[1]]; const look = [d.at[0] + s.look[0], d.at[1] + s.look[1]];
        facing = Math.atan2(look[0] - at[0], look[1] - at[1]); y = d.floor + 0.1;
      } else { at = P.siteAt(s.site, s.player); const look = P.siteAt(s.site, s.look); facing = Math.atan2(look[0] - at[0], look[1] - at[1]); }
      g.stage.clear();
      g.travel({ x: at[0], z: at[1], y, facing });
      for (let i = 0; i < 150; i++) g.step(1);                         // (stand still: the camera settles, every ring is built)
      const times = [];
      let info = null;
      for (let i = 0; i < 8; i++) {
        g.finishGL();
        const t = performance.now(); g.renderOnly(); g.finishGL(); times.push(performance.now() - t);
        info = g.renderStats();
      }
      times.sort((a, b) => a - b);
      const p = G.player, ps = map.props ? map.props.stats : {}, ss = map.structures ? map.structures.stats : {}, ws = map.water.stats, ts = map.tiles.stats;
      return {
        scene: s.name, at: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(1), +p.pos.z.toFixed(1)],
        triangles: info.triangles, calls: info.calls, programs: info.programs, geometries: info.geometries, textures: info.textures,
        renderMsMedian: +times[4].toFixed(1),
        islandGeometryMB: +(P.held() / 1048576).toFixed(2),
        textureMB: +(P.tex() / 1048576).toFixed(1),
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
        props: { near: ps.near, fine: ps.fine, midBlocks: ps.midBlocks, midTris: ps.midTriangles, farBlocks: ps.farBlocks, farTris: ps.farTriangles, horizonBlocks: ps.horizonBlocks, horizonTris: ps.horizonTriangles, built: ps.built, refills: ps.refills },
        villages: { drawn: ss.drawn, triangles: ss.triangles },
        water: { waterTris: ws.waterTriangles, lavaTris: ws.lavaTriangles },
        tiles: { shown: ts.shown, live: ts.live },
      };
    }, s);
    results.push(r);
    console.log(JSON.stringify(r));
  }

  if (flags.run) {
    const speeds = (flags.speeds || '7,14,28').split(',').map(Number);
    for (const run of RUNS) for (const v of speeds) {
      const r = await page.evaluate(async ({ run, v }) => {
        const g = window.__game, G = g.G, map = G.map, cam = g.camera;
        g.stage.clear();
        g.travel({ x: run.from[0], z: run.from[1], facing: run.heading });
        for (let i = 0; i < 60; i++) g.step(1);
        const dt = 1 / 30, steps = Math.round(run.metres / v / dt), sx = Math.sin(run.heading), sz = Math.cos(run.heading);
        const ps = map.props ? map.props.stats : { built: 0, refills: 0 }, ts = map.tiles.stats;
        const upd = [], view = [], built = [], tiles = [];
        let x = run.from[0], z = run.from[1];
        for (let i = 0; i < steps; i++) {
          x += sx * v * dt; z += sz * v * dt;
          const y = map.ground.height(x, z);
          const b0 = ps.built, t0b = ts.built;
          let t = performance.now();
          map.update(dt, { x, y, z });
          upd.push(performance.now() - t);
          // the chase camera behind him
          cam.position.set(x - sx * 9.5, y + 4.6, z - sz * 9.5);
          cam.lookAt(x, y + 2.2, z);
          cam.updateMatrixWorld();
          t = performance.now();
          map.beforeRender(cam);
          view.push(performance.now() - t);
          built.push(ps.built - b0); tiles.push(ts.built - t0b);
        }
        const q = (a, f) => { const s = [...a].sort((m, n) => m - n); return +s[Math.min(s.length - 1, Math.floor(s.length * f))].toFixed(2); };
        return {
          run: run.name, speed: v, frames: steps,
          updateMs: { p50: q(upd, 0.5), p95: q(upd, 0.95), max: q(upd, 1) },
          viewMs: { p50: q(view, 0.5), p95: q(view, 0.95), max: q(view, 1) },
          blocksBuilt: built.reduce((a, b) => a + b, 0), framesBuilding: built.filter((b) => b > 0).length,
          tilesBuilt: tiles.reduce((a, b) => a + b, 0), refills: ps.refills,
        };
      }, { run, v });
      console.log(JSON.stringify(r));
    }
  }
  if (problems.length) console.log('PROBLEMS\n' + problems.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
