// MATA NUI - the developer's layer of the map screen (the owner's specification, section 20: "a developer-only island
// map displaying permanent climbing routes and major traversal locations", and teleport testing) in the built game
// (headless Chromium + SwiftShader).
//
//   node tools/matanui/devmapshots.cjs [--dist=dist] [--out=<dir>] [--route=ko_r01]
//
// The traversal debug view is turned on (as F6 or the pause menu's TRAVERSAL switch would), the map is opened with a
// real tap on its HUD button, and pictures are taken of the layer over the whole island, close over a region, with a
// route picked, and underground; then GO THERE is tapped and where the player stands is measured against the route's
// teleport spot. F6 with the map open takes the layer away and puts it back; without the debug view the map shows
// none of it. One JSON line per step (observations only).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const dist = path.resolve(arg('dist', 'dist'));
const outDir = path.resolve(arg('out', 'production/qa/evidence/env-overhaul/devmap'));
const ROUTE = arg('route', 'ko_r01');

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; const ok = await g.enterWorld('toaku', 'ta_beach'); for (let i = 0; i < 10; i++) g.step(1); g.renderOnly(); return ok; });
  if (!entered) { console.log(JSON.stringify({ error: 'could not enter the island' })); await browser.close(); process.exit(1); }
  const log = (o) => console.log(JSON.stringify(o));
  const openMap = async () => {
    await page.locator('#btn-map').tap({ timeout: 60000 });
    await page.waitForFunction(() => window.__game.worldMap.isOpen, null, { timeout: 60000 });
    await page.waitForTimeout(800);                                    // (the chart decodes off the main thread)
  };

  // without the debug view: no developer layer
  await openMap();
  log({ step: 'map-without-debug-view', dev: await page.evaluate(() => window.__game.worldMap.state().dev) });
  await page.locator('#wm-close').tap();
  await page.waitForTimeout(900);                                      // (the click after a press is swallowed for 600 ms: worldMap.js)

  // the debug view on, the map again: the layer
  await page.evaluate(() => window.__game.trav.debug(true));
  await openMap();
  const shot = async (name, act) => {
    const info = await page.evaluate((src) => {
      const g = window.__game, m = g.worldMap;
      new Function('m', 'g', `(${src})(m, g)`)(m, g);
      m.redraw();
      const s = m.state();
      return { zoom: +s.zoom.toFixed(2), layer: s.layer, counts: s.dev && s.dev.counts, drawn: s.dev ? s.dev.drawn.length : 0,
        idsWritten: s.named.filter((n) => n.startsWith('#')).length, picked: s.dev && s.dev.picked, go: s.dev && s.dev.go,
        card: document.getElementById('wm-info').hidden ? null : document.getElementById('wm-info').innerText.replace(/\n/g, ' | ') };
    }, act.toString());
    const file = `devmap-${name}.png`;
    await page.screenshot({ path: path.join(outDir, file), timeout: 240000 });
    log({ step: name, shot: file, ...info });
    return info;
  };
  await shot('whole-island', (m) => { m.setLayer('surface'); m.fit(); });
  await shot('ko-wahi-close', (m, g) => { const r = g.trav.routeList().find((q) => q.id.startsWith('ko_r')); m.lookAt(r.x, r.z, 700); });
  // a real tap on the route's mark
  const at = await page.evaluate((id) => {
    const g = window.__game, m = g.worldMap, r = g.trav.routeList().find((q) => q.id === id);
    m.lookAt(r.x, r.z, 420); m.redraw();
    const d = m.state().dev.drawn.find((q) => q.id === id), box = document.getElementById('wm-canvas').getBoundingClientRect();
    return d ? { x: box.left + d.sx, y: box.top + d.sy } : null;
  }, ROUTE);
  if (!at) { log({ error: `route ${ROUTE} is not drawn` }); await browser.close(); process.exit(1); }
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(300);
  await shot('route-picked', () => {});
  // F6 with the map open: the layer goes, and comes back
  await page.keyboard.press('F6');
  const off = await page.evaluate(() => ({ dev: window.__game.worldMap.state().dev, label: document.getElementById('btn-trav').textContent }));
  await page.keyboard.press('F6');
  const on = await page.evaluate(() => { const s = window.__game.worldMap.state(); return { dev: !!s.dev, label: document.getElementById('btn-trav').textContent }; });
  log({ step: 'f6-in-the-map', off: off.dev === null, offLabel: off.label, on: on.dev, onLabel: on.label });
  await shot('underground', (m, g) => { const t = g.G.map.world.meta.landmarks.find((l) => l.id === 'onu_tunnel_po'); m.setLayer('under'); m.lookAt(t.at[0], t.at[1], 900); });

  // GO THERE: pick the route again (F6 cleared the pick), tap the button
  const at2 = await page.evaluate((id) => {
    const g = window.__game, m = g.worldMap, r = g.trav.routeList().find((q) => q.id === id);
    m.setLayer('surface'); m.lookAt(r.x, r.z, 420); m.redraw();
    const d = m.state().dev.drawn.find((q) => q.id === id), box = document.getElementById('wm-canvas').getBoundingClientRect();
    return { x: box.left + d.sx, y: box.top + d.sy };
  }, ROUTE);
  await page.touchscreen.tap(at2.x, at2.y);
  await page.waitForTimeout(300);
  await page.locator('#wm-go').tap({ timeout: 30000 });
  const went = await page.evaluate((id) => {
    const g = window.__game, p = g.G.player, R = g.trav.routes, r = g.trav.routeList().find((q) => q.id === id);
    for (let i = 0; i < 30; i++) g.step(1 / 60);
    g.renderOnly();
    const spot = g.trav.spots[id], f = spot && spot.face ? R.faces.find((q) => q.id === spot.face) : null;
    const want = f ? { x: (f.ax + f.bx) / 2 + f.nx * spot.back, z: (f.az + f.bz) / 2 + f.nz * spot.back } : null;
    return { open: g.worldMap.isOpen, mode: g.G.mode, at: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) },
      spot: want && { x: +want.x.toFixed(2), z: +want.z.toFixed(2) }, fromSpot: want ? +Math.hypot(p.pos.x - want.x, p.pos.z - want.z).toFixed(2) : null,
      fromFoot: +Math.hypot(p.pos.x - r.x, p.pos.z - r.z).toFixed(2), onGround: p.onGround, nearest: g.trav.state && g.trav.state.avail };
  }, ROUTE);
  await page.screenshot({ path: path.join(outDir, 'devmap-arrived.png'), timeout: 240000 });
  log({ step: 'go-there', shot: 'devmap-arrived.png', ...went });
  log({ problems });
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
