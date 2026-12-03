// MATA NUI - captures of the island in the game itself (the built dist/, headless Chromium + SwiftShader).
// usage: node tools/matanui/shots.cjs <out-dir> <shots.json | '[{...}]'> [--size=1280x720] [--fighter=toaku] [--scale=1]
//   a shot: { name, at: "<landmark id>" | {x, z, y?}, facing?: rad, yaw?: rad (camera, default behind him),
//             dist?, height?, look?: m (camera), settle?: frames, hud?: bool, stats?: bool,
//             eye?: {x, y, z}, target?: {x, y, z} (a free camera instead of the chase camera; the fighter stays at `at`),
//             fog?: m (with `eye`: the haze's reach for this shot) }
// Prints one JSON line per shot (place, ground height, renderer counters, frame times) - observations only.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const args = process.argv.slice(2), flags = {};
  const pos = args.filter((a) => { const m = /^--(\w+)=(.*)$/.exec(a); if (m) flags[m[1]] = m[2]; return !m; });
  const [outDir, spec] = pos;
  if (!outDir || !spec) { console.error('usage: node tools/matanui/shots.cjs <out-dir> <shots.json | JSON> [--size=WxH] [--fighter=id] [--scale=n]'); process.exit(2); }
  const shots = JSON.parse(fs.existsSync(spec) ? fs.readFileSync(spec, 'utf8') : spec);
  const [w, h] = (flags.size || '1280x720').split('x').map(Number);
  fs.mkdirSync(outDir, { recursive: true });
  const dist = path.resolve(__dirname, '../../dist');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: Number(flags.scale || 1) })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text().slice(0, 600)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const t0 = Date.now();
  const entered = await page.evaluate(async (fighter) => {
    const g = window.__game;
    g.manual = true;
    const ok = await g.enterWorld(fighter, 'ta_beach');
    return { ok, loadMs: g.G.worldLoadMs, enterMs: g.G.worldEnterMs, mode: g.G.mode, map: g.G.map && g.G.map.id };
  }, flags.fighter || 'toaku');
  console.log(JSON.stringify({ entered, wallMs: Date.now() - t0 }));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }
  for (const s of shots) {
    const info = await page.evaluate((s) => {
      const g = window.__game, G = g.G, map = G.map, p = G.player;
      if (s.at) g.travel(typeof s.at === 'string' ? s.at : { ...s.at, facing: s.facing });
      if (s.facing !== undefined) { p.facing = s.facing; p.sync(); }
      G.camYaw = G.camYawTarget = s.yaw !== undefined ? s.yaw : p.facing + Math.PI;
      G.camArm = -1;
      document.getElementById('hud').style.display = s.hud === false ? 'none' : '';
      G.view = s.view || null;
      const times = [];
      for (let i = 0; i < (s.settle ?? 90); i++) { const t = performance.now(); g.step(1); times.push(performance.now() - t); }
      if (s.eye) {
        const c = g.camera, t = s.target || { x: p.pos.x, y: p.pos.y + 2, z: p.pos.z };
        c.position.set(s.eye.x, s.eye.y, s.eye.z); c.lookAt(t.x, t.y, t.z);
        map.update(0, { x: s.eye.x, y: p.pos.y, z: s.eye.z }, true);
        if (s.fog) map.atmosphere.fog.far = s.fog;      // (an overview from high up: the air's haze would hide the island)
        g.renderOnly();
      }
      g.finishGL();
      const r0 = performance.now(); if (s.eye) g.renderOnly(); else g.step(0); g.finishGL();
      const renderMs = performance.now() - r0;
      times.sort((a, b) => a - b);
      const pl = map.whereIs(p.pos.x, p.pos.z);
      return {
        name: s.name, pos: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], region: pl.id, landmark: pl.landmark && pl.landmark.id,
        stepMedMs: +times[times.length >> 1].toFixed(1), renderMs: +renderMs.toFixed(1), stats: g.renderStats(), tiles: { ...map.tiles.stats },
      };
    }, s);
    await page.screenshot({ path: path.join(outDir, `${s.name}.jpg`), type: 'jpeg', quality: 90, timeout: 180000 });
    console.log(JSON.stringify(info));
  }
  if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 30).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
