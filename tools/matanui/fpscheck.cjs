// FPS CHECK: the same moves stepped at 60, 40 and 30 FPS in the built game (the harness steps at 1/fps). Per fighter, in
// the Glatorian Arena: Toaku's jump apex and air time, and the distance run in the first second from standing. The
// arena's wave spawns Bohrok at random spots that can stand in the run's way, so the enemies are cleared before every
// tick, and the whole set runs twice (identical runs must repeat exactly). Super Tahu and Dreadnought make no jump on
// this input here (0 m).
// Observations only.
//
//   node tools/matanui/fpscheck.cjs [dist]
//
// The distances and heights are the game's own, the same on any device.
const { chromium } = require('playwright');
const path = require('path');
const dist = path.resolve(process.argv[2] || 'dist');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 320, height: 180 }, deviceScaleFactor: 1 })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 600)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  for (let rep = 0; rep < 2; rep++) for (const fighter of ['toaku', 'tahu', 'dreadnought']) {
    for (const fps of [60, 40, 30]) {
      const r = await page.evaluate(async ({ fighter, fps }) => {
        const g = window.__game, G = g.G;
        g.manual = true;
        g.newGame(fighter, 'glatorian'); g.skipIntro();
        G.enemies && G.enemies.length && (G.enemies.length = 0);
        g.step(Math.round(fps * 1.0), {}, fps);                         // settle 1 s
        const clear = () => { if (G.enemies) G.enemies.length = 0; };
        const st = (n, inp) => { for (let k = 0; k < n; k++) { clear(); g.step(1, inp, fps); } };
        const p = G.player, y0 = p.pos.y;
        let apex = y0, t = 0, air = 0, left = false;
        st(1, { jump: true }); t += 1 / fps;
        for (let i = 0; i < fps * 3; i++) {
          const y = p.pos.y;
          if (y > apex) apex = y;
          if (y > y0 + 0.02) left = true;
          if (left && y <= y0 + 0.02) { air = t; break; }
          st(1, {}); t += 1 / fps;
        }
        st(Math.round(fps * 1.0), {});                                  // land and settle
        const x0 = p.pos.x, z0 = p.pos.z;
        st(Math.round(fps * 1.0), { moveY: 1 });
        const run = Math.hypot(p.pos.x - x0, p.pos.z - z0);
        return { apex: +(apex - y0).toFixed(3), air: +air.toFixed(3), run: +run.toFixed(2) };
      }, { fighter, fps });
      console.log(`${fighter.padEnd(12)} ${String(fps).padStart(2)} FPS  jump apex ${r.apex} m  air ${r.air} s  run 1 s ${r.run} m`);
    }
  }
  if (errs.length) console.log('ERRORS', errs);
  await browser.close();
})();
