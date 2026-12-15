// MATA NUI - where a frame's work goes (the geology overhaul, section 13: "measure the existing rendering costs before
// allocating new budgets"). For each scene the island is settled round the fighter with the game's own camera, and the
// frame is drawn whole, then without the sun's shadow pass, then with each kind of thing hidden in turn: what a kind
// costs is what the frame loses without it - triangles and draw calls (exact: the renderer's own counters, the shadow
// pass included) and milliseconds on this machine's software rasteriser (relative only: SwiftShader on a desktop CPU
// is not a phone's GPU; it says which kind fills the most pixels, not how fast a phone draws it).
//
//   node tools/matanui/budget.cjs [--dist=dist] [--size=1170x540] [--only=name,...] [--kinds=terrain,props-near,...]
//        [--frames=3] [--settle=150] [--md=out.md]
//
// Observations only: it prints numbers and judges nothing.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const SCENES = [
  { name: 'ta-wahi-beach-start', landmark: 'ta_beach', facing: -Math.PI / 2 },
  { name: 'charred-forest', at: [600, 70], facing: 2.2 },
  { name: 'ga-wahi-meadow', at: [400, -470], facing: 0.6 },
  { name: 'ga-wahi-harakeke', at: [608, -528], facing: -2.38 },
  { name: 'hura-mafa-bank', at: [262, -436], facing: 1.9 },
  { name: 'le-wahi-forest-deep', at: [736, 1072], facing: 0.35 },
  { name: 'le-wahi-undergrowth', at: [520, 900], facing: 4.2 },
  { name: 'le-koro-plaza', site: 'le_koro', player: [4, 3], look: [-40, 0] },
  { name: 'ihu-rocks', at: [150, -432], facing: -0.63 },
  { name: 'ihu-summit-panorama', at: [-258, -96], facing: 3.6 },
  { name: 'ko-koro-plaza', site: 'ko_koro', player: [4, 3], look: [-40, 0] },
  { name: 'po-koro-middle', site: 'po_koro', player: [4, 3], look: [-40, 0] },
  { name: 'ga-koro-great-pad', site: 'ga_koro', player: [5, -3], look: [44, 0] },
  { name: 'kini-nui-platform', site: 'kini_nui', player: [3, 2], look: [-30, 0] },
  { name: 'ta-koro-yard', site: 'ta_koro', player: [20, -5], look: [-30, 0] },   // (the new Ta-Koro's lower court, toward the sanctum)
];
// the kinds a frame is split into (each a way to find its objects under the island's group)
const KINDS = ['terrain', 'props near', 'props far', 'cover', 'villages', 'water', 'sky'];

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '1170x540').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null, frames = Number(flags.frames || 3), settle = Number(flags.settle || 150);
  const kinds = flags.kinds ? KINDS.filter((k) => flags.kinds.split(',').includes(k.replace(' ', '-'))) : KINDS;
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; return await g.enterWorld('toaku', 'ta_beach'); });
  if (!entered) { console.error('the island did not open'); await browser.close(); process.exit(1); }
  if (!(await page.evaluate(() => !!window.__game.renderer))) { console.error('this build has no renderer hook (made before budget.cjs)'); await browser.close(); process.exit(1); }
  const rows = [];
  for (const s of SCENES) {
    if (only && !only.includes(s.name)) continue;
    const r = await page.evaluate(async ({ s, KINDS, frames, settle }) => {
      const g = window.__game, G = g.G, map = G.map, meta = map.world.meta, R = g.renderer;
      document.getElementById('hud').style.display = 'none';
      const siteAt = (id, q) => {
        const d = meta.structures.sites.find((m) => m.id === id), c = d.at, out = d.out || [0, -1], side = [-out[1], out[0]];
        return [c[0] + out[0] * q[0] + side[0] * q[1], c[1] + out[1] * q[0] + side[1] * q[1]];
      };
      let at, facing;
      if (s.landmark) { const m = map.world.landmark(s.landmark); at = m.stand || m.at; facing = s.facing; }
      else if (s.at) { at = s.at; facing = s.facing; }
      else { at = siteAt(s.site, s.player); const look = siteAt(s.site, s.look); facing = Math.atan2(look[0] - at[0], look[1] - at[1]); }
      g.stage.clear();
      g.travel({ x: at[0], z: at[1], facing });
      for (let i = 0; i < settle; i++) g.step(1);
      const groups = {
        terrain: [map.tiles.group], cover: map.cover ? [map.cover.group] : [], villages: map.structures ? [map.structures.group] : [],
        water: [map.water.group], sky: [map.atmosphere.sky], 'props near': [], 'props far': [],
      };
      // (the rocks' instanced meshes hang in a group of their own inside the props' from 0.31.1: props.js)
      if (map.props) for (const o of map.props.group.children.flatMap((c) => (c === map.props.rocks ? c.children : [c]))) (o.isInstancedMesh ? groups['props near'] : groups['props far']).push(o);
      // (one pixel read back after each frame: the rasteriser has then really drawn it - finish() alone returns at once here)
      const gl = R.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const draw = () => {
        const t = [];
        let info = null;
        for (let i = 0; i < frames; i++) { sync(); const t0 = performance.now(); g.renderOnly(); sync(); t.push(performance.now() - t0); info = g.renderStats(); }
        t.sort((a, b) => a - b);
        // (since the performance manager, renderer.info.render is the main pass alone and the shadow pass is counted
        //  apart: put it back, so that a frame is still the whole frame and what it loses without its shadow pass is that)
        return { tris: info.triangles + (info.shadowTriangles || 0), calls: info.calls + (info.shadowCalls || 0), sTris: info.shadowTriangles || 0, sCalls: info.shadowCalls || 0, ms: t[Math.floor(frames / 2)] };
      };
      g.renderOnly(); g.renderOnly();
      const whole = draw();
      // (the frame without its shadow pass, for the time alone: the game's renderFrame sets shadowMap.autoUpdate itself
      //  every frame, so the pass is skipped by standing in for shadowMap.render; its triangles and calls are counted apart)
      const shadowRender = R.shadowMap.render;
      R.shadowMap.render = () => {};
      const unshadowed = draw();
      R.shadowMap.render = shadowRender;
      const out = { scene: s.name, at: [G.player.pos.x, G.player.pos.y, G.player.pos.z].map((v) => +v.toFixed(1)), whole, shadowPass: { tris: whole.sTris, calls: whole.sCalls, ms: +(whole.ms - unshadowed.ms).toFixed(1) }, kinds: {}, programs: g.renderStats().programs };
      for (const k of KINDS) {
        const list = groups[k].filter((o) => o.visible);
        for (const o of list) o.visible = false;
        const a = draw();
        for (const o of list) o.visible = true;
        out.kinds[k] = {
          tris: whole.tris - a.tris, calls: whole.calls - a.calls, ms: +(whole.ms - a.ms).toFixed(1),
          shadowTris: whole.sTris - a.sTris, shadowCalls: whole.sCalls - a.sCalls,
        };
      }
      const sum = Object.values(out.kinds).reduce((n, v) => n + v.tris, 0), calls = Object.values(out.kinds).reduce((n, v) => n + v.calls, 0);
      out.rest = { tris: whole.tris - sum, calls: whole.calls - calls };     // (the fighter, his shadow, effects)
      out.whole.ms = +whole.ms.toFixed(1);
      out.cover = map.cover ? { ...map.cover.stats } : null;
      const ps = map.props ? map.props.stats : {};
      out.props = { near: ps.near, fine: ps.fine, shadows: ps.shadows };
      return out;
    }, { s, KINDS: kinds, frames, settle });
    rows.push(r);
    console.log(JSON.stringify(r));
  }
  if (flags.md) {
    const k = (n) => (n / 1000).toFixed(0), L = [];
    L.push(`Triangles (thousands) and draw calls a frame, by kind, at ${w} x ${h}; each kind's share of the sun's shadow pass in brackets.`, '');
    L.push(`| scene | whole frame | shadow pass | ${kinds.join(' | ')} | rest |`, `|---|---|---|${kinds.map(() => '---').join('|')}|---|`);
    for (const r of rows) L.push(`| ${r.scene} | ${k(r.whole.tris)} K / ${r.whole.calls} | ${k(r.shadowPass.tris)} K / ${r.shadowPass.calls} | ${kinds.map((n) => `${k(r.kinds[n].tris)} K / ${r.kinds[n].calls}${r.kinds[n].shadowTris ? ` (${k(r.kinds[n].shadowTris)} K)` : ''}`).join(' | ')} | ${k(r.rest.tris)} K / ${r.rest.calls} |`);
    L.push('', 'Milliseconds a frame on the software rasteriser (relative only; not a phone): the whole frame, and what it loses without each kind.', '');
    L.push(`| scene | whole | shadow pass | ${kinds.join(' | ')} |`, `|---|---|---|${kinds.map(() => '---').join('|')}|`);
    for (const r of rows) L.push(`| ${r.scene} | ${r.whole.ms} | ${r.shadowPass.ms} | ${kinds.map((n) => r.kinds[n].ms).join(' | ')} |`);
    fs.writeFileSync(flags.md, L.join('\n') + '\n');
  }
  if (problems.length) console.log(problems.join('\n'));
  await browser.close();
})().catch((e) => { console.error(String(e.stack || e).slice(0, 2000)); process.exit(1); });
