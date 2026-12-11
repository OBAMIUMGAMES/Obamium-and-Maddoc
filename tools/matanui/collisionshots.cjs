// MATA NUI - the same rocks, logs and stumps with the developer collision view on (world/collisionView.js, F4), taken
// in two builds so that what holds a body can be set against what is drawn, before and after the corrective pass
// (its spec section 5: collision matches the visible form; production/qa/evidence/corrective/collision/).
//
//   node tools/matanui/collisionshots.cjs --dist=<dist folder> --out=<folder> [--size=960x540] [--only=name,...]
//
// Each SHOT names an instance of the island's props that stands at the same place, the same size and turn in 0.26.4's
// props and the corrective pass's (found with the props of both: the scatter keeps a rock's place unless its rules
// changed). The boulder and the cliff were chosen again after the pass's rock placing (boulder groups, cliffs set into
// their hills) moved the first ones: the boulder from the slab layer's, the cliff from those the pass left in place,
// one whose face and top stand in the open (the first, cliff_namaqua_b, showed only the hill it is set into). The
// fighter is stood `d` m from it on the side where the ground is lowest, facing it, the camera behind and above him
// looking at it, the view on. Before the pass a rock is a solid (red: an outline from the ground under it to a body's
// height, its hull's); after it, ground (cyan: its top, as a body meets it). Writes <out>/<name>.jpg and
// <out>/collisionshots.json (per shot: where, the lines drawn by kind). Headless Chromium, SwiftShader.
// Observations only: it prints what it drew and judges nothing.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

// at: [x, z] the instance (the island's frame); d: m from it to where the fighter stands; look: m over the ground
// under it the camera looks at; back / up: the camera, m behind the fighter and over the ground under him; side: m to
// one side of him (SIDE unless given), so that he stands beside the rock in the picture rather than in front of it
const SIDE = 2.6;
const SHOTS = [
  { name: 'boulder', what: 'boulder_namaqua_a x2.39 (Po-Wahi)', at: [227.44, -981.6], d: 7.5, look: 1.4, back: 3.5, up: 3.6 },
  { name: 'mossrock', what: 'moss_rock_a x1.97 (Ko-Wahi foothills)', at: [-388.32, 271.2], d: 5, look: 0.8, back: 3, up: 3.2 },
  { name: 'log', what: 'log_a x0.86 (Le-Wahi)', at: [-915.36, 381.84], d: 4.5, look: 0.4, back: 3, up: 3.0 },
  { name: 'stump', what: 'stump_b x1.36 (Le-Wahi)', at: [-814, 338.56], d: 4.5, look: 0.6, back: 3, up: 3.0 },
  { name: 'cliff', what: 'cliff_coast_e x1.16 (Po-Wahi)', at: [260.56, -1403.2], d: 10, look: 3, back: 8, up: 9 },
];

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '960x540').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const out = path.resolve(flags.out || 'collisionshots-out');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
  const head = { build: dist, size: `${w}x${h}`, entered };
  console.log(JSON.stringify(head));
  if (!entered) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }

  const results = [];
  for (const s of SHOTS) {
    if (only && !only.includes(s.name)) continue;
    const r = await page.evaluate(async (s) => {
      const g = window.__game, G = g.G, map = G.map, ground = map.ground, cam = g.camera;
      document.getElementById('hud').style.display = 'none';
      if (map.sky && map.sky.setHour) map.sky.setHour(14.8, true);
      g.stage.clear();
      // the side where the ground is lowest, d m off
      let best = null;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, x = s.at[0] + Math.sin(a) * s.d, z = s.at[1] + Math.cos(a) * s.d, t = ground.terrain(x, z);
        if (!best || t < best.t) best = { a, x, z, t };
      }
      const facing = best.a + Math.PI;
      if (!g.travel({ x: best.x, z: best.z, facing })) return { shot: s.name, error: 'no ground to stand on' };
      for (let i = 0; i < 120; i++) g.step(1);
      const p = G.player, fx = Math.sin(facing), fz = Math.cos(facing), side = s.side ?? s.SIDE;
      const ty = Math.max(ground.terrain(p.pos.x, p.pos.z), p.pos.y);
      cam.position.set(p.pos.x - fx * s.back + fz * side, ty + s.up, p.pos.z - fz * s.back - fx * side);
      cam.lookAt(s.at[0], ground.terrain(s.at[0], s.at[1]) + s.look, s.at[1]);
      cam.updateMatrixWorld();
      g.collisionView.set(true);
      for (let i = 0; i < 6; i++) { map.update(0, { x: p.pos.x, y: p.pos.y, z: p.pos.z }); g.collisionView.update(ground, p.pos); g.renderOnly(); }
      // what the view drew, by kind (its own lines, worked out as it draws them)
      let lines = null;
      g.scene.traverse((o) => { if (o.isLineSegments && o.renderOrder === 9999) lines = o; });
      return {
        shot: s.name, what: s.what, at: s.at, stand: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], facing: +facing.toFixed(3),
        mounds: ground.mounds ? ground.mounds.length : null, segments: g.collisionView.segments, drawn: !!lines,
      };
    }, { ...s, SIDE });
    if (!r.error) await page.screenshot({ path: path.join(out, `${s.name}.jpg`), type: 'jpeg', quality: 85, timeout: 240000 });
    await page.evaluate(() => window.__game.collisionView.set(false));
    console.log(JSON.stringify(r));
    results.push(r);
  }
  fs.writeFileSync(path.join(out, 'collisionshots.json'), JSON.stringify({ ...head, results, problems }, null, 1));
  if (problems.length) console.log('PROBLEMS\n' + problems.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
