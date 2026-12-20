// MATA NUI - the map screen in the built game (dist/, headless Chromium + SwiftShader): pictures of it at phone
// sizes, and what it shows as numbers.
//
//   node tools/matanui/mapshots.cjs <out-dir>
//
// For each picture it prints one JSON line: the layer, the zoom, the places drawn and named, and where the
// player's mark is against where his world position projects (observations only; the arithmetic itself is tested
// in tests/unit/world/map-view.test.mjs).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SCREENS = [
  { tag: 'phone', width: 844, height: 390, scale: 2 },        // a phone held sideways
  { tag: 'tablet', width: 1280, height: 720, scale: 1 },
];
// what is done to the map before each picture (run in the page; m: the map screen, g: the harness)
const SHOTS = [
  { name: 'opens-on-the-player', act: () => {} },
  { name: 'whole-island', act: (m) => { m.fit(); } },
  { name: 'ta-koro-tapped', act: (m, g) => { const t = g.G.map.world.meta.landmarks.find((l) => l.id === 'ta_koro'); m.lookAt(t.at[0], t.at[1], 900); m.redraw(); const s = m.state(), v = s.viewport; m.tapAt(v.w / 2, v.h / 2); } },
  { name: 'le-wahi-close', act: (m, g) => { const t = g.G.map.world.meta.landmarks.find((l) => l.id === 'le_koro'); m.lookAt(t.at[0], t.at[1], 1100); } },
  { name: 'underground-layer', act: (m, g) => { const t = g.G.map.world.meta.landmarks.find((l) => l.id === 'onu_tunnel_po'); m.setLayer('under'); m.lookAt(t.at[0], t.at[1], 1600); } },
];

(async () => {
  const outDir = process.argv[2];
  if (!outDir) { console.error('usage: node tools/matanui/mapshots.cjs <out-dir>'); process.exit(2); }
  fs.mkdirSync(outDir, { recursive: true });
  const dist = path.resolve(__dirname, '../../dist');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const problems = [];
  for (const scr of SCREENS) {
    const page = await (await browser.newContext({ viewport: { width: scr.width, height: scr.height }, deviceScaleFactor: scr.scale, hasTouch: true })).newPage();
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`${scr.tag} ${m.text().slice(0, 300)}`); });
    page.on('pageerror', (e) => problems.push(`${scr.tag} pageerror: ${String(e.stack || e).slice(0, 600)}`));
    await page.goto('file://' + dist + '/index.html');
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
    const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; const ok = await g.enterWorld('toaku', 'ta_beach'); for (let i = 0; i < 10; i++) g.step(1); g.renderOnly(); return ok; });
    if (!entered) { console.log('could not enter the island'); break; }
    // the button on the HUD opens it (a real tap), and the game holds still under it
    await page.locator('#btn-map').tap({ timeout: 60000 });
    await page.waitForFunction(() => window.__game.worldMap.isOpen, null, { timeout: 60000 });
    await page.waitForTimeout(600);                                   // (the chart decodes off the main thread)
    for (const shot of SHOTS) {
      const info = await page.evaluate((src) => {
        const g = window.__game, m = g.worldMap;
        m.setLayer('surface');
        new Function('m', 'g', `(${src})(m, g)`)(m, g);
        m.redraw();
        const s = m.state(), p = g.G.player, c = g.G.map.world.meta.chart;
        // where his world position should be on the screen, worked out here from the chart's frame alone
        const u = (p.pos.x - c.x0) / c.metresPerPixel, v = (p.pos.z - c.z0) / c.metresPerPixel;
        const want = [s.viewport.w / 2 + (u - s.view.u) * s.view.s, s.viewport.h / 2 + (v - s.view.v) * s.view.s];
        return { mode: g.G.mode, layer: s.layer, zoom: +s.zoom.toFixed(2), metresPerPixel: +(c.metresPerPixel / s.view.s).toFixed(2), drawn: s.drawn.length, named: s.named, picked: s.picked,
          player: s.me ? { at: [+s.me.sx.toFixed(1), +s.me.sy.toFixed(1)], expected: [+want[0].toFixed(1), +want[1].toFixed(1)], world: [+p.pos.x.toFixed(1), +p.pos.z.toFixed(1)], facing: +p.facing.toFixed(2) } : null,
          info: document.getElementById('wm-info').hidden ? null : document.getElementById('wm-info').innerText.replace(/\n/g, ' | ') };
      }, shot.act.toString());
      const file = `map-${scr.tag}-${shot.name}.png`;
      await page.screenshot({ path: path.join(outDir, file), timeout: 240000 });
      console.log(JSON.stringify({ shot: file, ...info }));
    }
    // gestures, as a finger would make them: a drag moves the chart, a pinch zooms about the fingers, the buttons work
    const g0 = await page.evaluate(() => { const m = window.__game.worldMap; m.setLayer('surface'); m.fit(); m.redraw(); return m.state().view; });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    const cx = scr.width / 2, cy = scr.height / 2;
    await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]]);
    for (let i = 1; i <= 6; i++) await touch('touchMove', [[cx - 40 - i * 15, cy], [cx + 40 + i * 15, cy]]);
    await touch('touchEnd', []);
    const g1 = await page.evaluate(() => window.__game.worldMap.state().view);
    await touch('touchStart', [[cx, cy]]);
    for (let i = 1; i <= 6; i++) await touch('touchMove', [[cx + i * 12, cy + i * 8]]);
    await touch('touchEnd', []);
    const g2 = await page.evaluate(() => window.__game.worldMap.state().view);
    await page.locator('#wm-me').tap();                                  // (straight after a flick: the press must act, not the click)
    const g3 = await page.evaluate(() => { const m = window.__game.worldMap; m.redraw(); const s = m.state(); return { view: s.view, me: s.me, vp: s.viewport }; });
    await page.locator('#wm-close').tap();
    const closed = await page.evaluate(() => ({ open: window.__game.worldMap.isOpen, mode: window.__game.G.mode, screen: [...document.querySelectorAll('.screen.show')].map((e) => e.id) }));
    console.log(JSON.stringify({ gestures: scr.tag, pinchZoom: +(g1.s / g0.s).toFixed(2), dragMovedChartPx: [+(g2.u - g1.u).toFixed(1), +(g2.v - g1.v).toFixed(1)],
      centredOnPlayer: g3.me ? [+(g3.me.sx - g3.vp.w / 2).toFixed(1), +(g3.me.sy - g3.vp.h / 2).toFixed(1)] : null, afterClose: closed }));
    await page.close();
  }
  if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 20).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
