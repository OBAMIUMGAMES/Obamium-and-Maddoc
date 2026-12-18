// STYLE A/B: the semi-stylized proof of concept's levels (src/js/world/style.js) timed against each other on the same
// frames. At each camera the fighter is stood and the island settled once; then the levels are drawn in interleaved
// rounds (0,1,2,3, 0,1,2,3, ...) so that the machine's drift falls on every level alike. Each drawn frame is timed to
// its last pixel (gl.finish), with the shadow pass and without it (the pass skipped by standing in for
// shadowMap.render, as budget.cjs does). Counts (triangles, calls, the shadow pass's own) are read from the renderer.
//
//   node tools/matanui/styleab.cjs --dist=<dist> [--only=le-ground,le-forest] [--levels=0,1,2,3] [--rounds=6]
//        [--frames=5] [--size=1170x540] [--settle=150] [--out=<file.json>]
//
// The milliseconds are SwiftShader's (software GL on this machine's CPU): fragment work shows in them roughly in
// proportion, so the ratios between levels mean something; the numbers are never a phone's. Observations only.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const deg = Math.PI / 180;
// the cameras (the same as envshots.cjs's of these names)
const CAMS = {
  'le-ground': { stand: [-498, 711], facing: 30 * deg, cam: [6.5, 2.6], look: [12, 1.6] },
  'le-distant': { stand: [-267, 726], facing: 10 * deg, cam: [10, 18], look: [300, -40] },
  'le-forest': { stand: [503, 907], facing: 5.4978, cam: [6.5, 2.4], look: [14, 3.5] },
  'le-path': { stand: [556, 915], facing: 2.3774, cam: [6.5, 2.6], look: [14, 2.0] },
  'g-le-floor': { stand: [-380, 1060], facing: 1.2, cam: [5.5, 2.0], look: [10, 0.8] },
};

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const dist = path.resolve(flags.dist || 'dist');
  const [w, h] = (flags.size || '1170x540').split('x').map(Number);
  const only = (flags.only || 'le-ground,le-forest').split(',');
  const levels = (flags.levels || '0,1,2,3').split(',').map(Number);
  const rounds = Number(flags.rounds || 6), frames = Number(flags.frames || 5), settle = Number(flags.settle || 150);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 400)); });
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const ok = await page.evaluate(async () => { const g = window.__game; g.manual = true; document.getElementById('hud').style.display = 'none'; return g.enterWorld('toaku', 'ta_beach'); });
  if (!ok) { console.log(JSON.stringify({ error: 'could not enter the world', problems })); await browser.close(); process.exit(1); }
  const results = [];
  for (const name of only) {
    const c = CAMS[name];
    if (!c) { console.log(JSON.stringify({ camera: name, error: 'unknown camera' })); continue; }
    const r = await page.evaluate(async ({ c, levels, rounds, frames, settle }) => {
      const g = window.__game, G = g.G, map = G.map, cam = g.camera, R = g.renderer;
      if (map.sky && map.sky.setHour) map.sky.setHour(14.8, true);
      g.stage.clear();
      if (!g.travel({ x: c.stand[0], z: c.stand[1], facing: c.facing })) return { error: 'no ground to stand on' };
      for (let i = 0; i < settle; i++) g.step(1);
      const p = G.player, fx = Math.sin(c.facing), fz = Math.cos(c.facing);
      const by = Math.max(map.ground.terrain(p.pos.x, p.pos.z), p.pos.y);
      cam.position.set(p.pos.x - fx * c.cam[0], by + c.cam[1], p.pos.z - fz * c.cam[0]);
      cam.lookAt(p.pos.x + fx * c.look[0], by + c.look[1], p.pos.z + fz * c.look[0]);
      cam.updateMatrixWorld();
      for (let i = 0; i < 6; i++) { map.update(0, { x: p.pos.x, y: p.pos.y, z: p.pos.z }); g.renderOnly(); }
      const shadowRender = R.shadowMap.render;
      const per = {};
      levels.forEach((l) => { per[l] = { full: [], noShadow: [], info: null }; });
      const time = () => { g.finishGL(); const t = performance.now(); g.renderOnly(); g.finishGL(); return performance.now() - t; };
      for (let k = 0; k < rounds; k++) {
        for (const l of levels) {
          map.style.set(l);
          for (let i = 0; i < 3; i++) g.renderOnly();          // (the level's programs compiled and warm)
          for (let i = 0; i < frames; i++) per[l].full.push(time());
          per[l].info = g.renderStats();
          R.shadowMap.render = () => {};
          try { for (let i = 0; i < frames; i++) per[l].noShadow.push(time()); } finally { R.shadowMap.render = shadowRender; }
        }
      }
      map.style.set(0);
      const med = (a) => { const s = a.slice().sort((x, y) => x - y); return +s[s.length >> 1].toFixed(2); };
      const out = {};
      for (const l of levels) {
        const q = per[l];
        out[l] = { fullMs: med(q.full), noShadowMs: med(q.noShadow), shadowPassMs: +(med(q.full) - med(q.noShadow)).toFixed(2), samples: q.full.length,
          triangles: q.info.triangles, calls: q.info.calls, shadowCalls: q.info.shadowCalls, shadowTriangles: q.info.shadowTriangles, programs: q.info.programs };
      }
      return { levels: out };
    }, { c, levels, rounds, frames, settle });
    const row = { camera: name, ...r };
    console.log(JSON.stringify(row));
    results.push(row);
  }
  if (flags.out) fs.writeFileSync(path.resolve(flags.out), JSON.stringify({ dist, size: `${w}x${h}`, rounds, frames, results, problems }, null, 1));
  if (problems.length) console.log('PROBLEMS\n' + problems.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
