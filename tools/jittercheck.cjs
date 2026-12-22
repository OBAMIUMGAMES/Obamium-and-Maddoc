// THE FIGHTER HELD STILL ON THE SCREEN: does he shake while he walks, runs and falls? In the built game (headless
// Chromium, nothing drawn), the frames stepped by set lengths - even, with a phone's wobble of a millisecond or two, and
// with frames missed - and after each the place of his root and his hips on the screen. `shake` is the RMS of the
// change of that place's speed from frame to frame (px a 60th of a second, at 1080 lines): what is left once the smooth
// part of a movement is taken away. `root` leaves out the clip's own sway, `hips` holds it.
//
//   node tools/jittercheck.cjs [--dist=dist] [--fighter=toaku] [--dump=file.json] [--at=x,z,facing]
//
// Prints one line per case. Observations only.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const F = {};
  for (const a of process.argv.slice(2)) { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) F[m[1]] = m[2] === undefined ? true : m[2]; }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 320, height: 180 }, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', (e) => console.log('pageerror ' + String(e).slice(0, 300)));
  await page.goto('file://' + path.resolve(F.dist || 'dist') + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 200000 });
  const at = (F.at || '').split(',').map(Number);
  const rows = await page.evaluate(async ({ fighter, at }) => {
    const g = window.__game, G = g.G;
    g.manual = true;
    if (!(await g.enterWorld(fighter, 'ta_beach'))) return 'not entered';
    g.renderer.render = () => {};
    const p = G.player, cam = g.camera, V = p.pos.constructor;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cadence = {
      even: () => 1 / 60,
      wobble: () => 1 / 60 + (rnd() - 0.5) * 0.004,                      // +-2 ms: callbacks timed on the main thread
      missed: () => (rnd() < 0.12 ? 2 / 60 : 1 / 60),
    };
    let hips = null; p.root.traverse((o) => { if (!hips && o.isBone && /hip|pelvis/i.test(o.name)) hips = o; });
    const out = [];
    const start = at.length >= 2 ? { x: at[0], z: at[1], facing: at[2] || 0 } : null;
    for (const [mode, inp] of [['walk', { moveY: 0.45 }], ['run', { moveY: 1 }], ['sprint', { moveY: 1, sprint: true }], ['fall', {}]]) {
      for (const [name, dt] of Object.entries(cadence)) {
        g.travel(start || 'ta_beach');
        if (!start) p.facing = Math.PI * 1.5;
        G.camYaw = G.camYawTarget = p.facing + Math.PI;
        if (mode === 'fall') { p.pos.y += 160; p.onGround = false; }
        const tr = [];
        for (let i = 0; i < (mode === 'fall' ? 150 : 210); i++) {
          const h = dt();
          g.step(1, i === 5 ? inp : { ...inp, sprint: false }, 1 / h);
          p.root.updateWorldMatrix(true, true); cam.updateMatrixWorld(true);
          const q = (v) => { v.project(cam); return [v.x * 960, v.y * 540]; };
          const a = q(new V().copy(p.root.position)), b = hips ? q(new V().setFromMatrixPosition(hips.matrixWorld)) : a;
          tr.push([h, ...a, ...b, p.pos.x, p.pos.y, p.pos.z, p.groundY, p.onGround ? 1 : 0, cam.position.x, cam.position.y, cam.position.z]);
        }
        const T = tr.slice(mode === 'fall' ? 30 : 80);
        const rms = (k) => { let s = 0, n = 0; for (let i = 2; i < T.length; i++) { const d = ((T[i][k] - T[i - 1][k]) / T[i][0] - (T[i - 1][k] - T[i - 2][k]) / T[i - 1][0]) / 60; s += d * d; n++; } return Math.sqrt(s / n); };
        out.push({ mode, name, root: [rms(1), rms(2)], hips: [rms(3), rms(4)], speed: Math.hypot(T[T.length - 1][5] - T[0][5], T[T.length - 1][7] - T[0][7]) / T.reduce((a, r) => a + r[0], 0), air: T.filter((r) => !r[9]).length, state: p.state, tr });
      }
    }
    return out;
  }, { fighter: F.fighter || 'toaku', at: at.length >= 2 ? at : [] });
  if (F.dump) fs.writeFileSync(F.dump, JSON.stringify(rows));
  for (const r of rows) console.log(`${r.mode.padEnd(7)}${r.name.padEnd(7)} shake root ${r.root.map((v) => v.toFixed(2)).join(' / ')}  hips ${r.hips.map((v) => v.toFixed(2)).join(' / ')} px (across / up)  ${r.speed.toFixed(1)} m/s, ${r.air} frames in the air, ${r.state}`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
