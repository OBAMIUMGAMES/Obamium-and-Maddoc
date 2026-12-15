// QA harness (scratch, not part of the repo): runs gpu_probe.js against the shipped dist/ in headless Chromium (SwiftShader)
// with tiny settings, to check that it runs, returns numbers, and puts the game's state back. Read-only on the repo.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const HERE = __dirname;
(async () => {
  const dist = '/home/user/Obamium-and-Maddoc/dist';
  const src = fs.readFileSync(path.join(HERE, 'gpu_probe.js'), 'utf8');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1316, height: 823 }, deviceScaleFactor: 1.75, hasTouch: true })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + String(e.stack || e).slice(0, 500)));
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console.error: ' + m.text().slice(0, 300)); });
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async () => window.__game.enterWorld('toaku', 'ta_beach'));
  console.log('entered', entered);
  const sig = () => page.evaluate(() => {
    const g = window.__game, P = g.perfManager, m = g.G.map, R = g.renderer;
    return { manual: g.manual, benchmark: P.pm.benchmark, ladderFrozen: P.pm.ladder.frozen, ladderLevel: P.pm.ladder.level, canvas: [R.domElement.width, R.domElement.height],
      pixelRatio: +R.getPixelRatio().toFixed(4), villageVisible: m.villages.map((v) => v.group.visible), tiles: m.tiles.group.visible, props: m.props.group.visible, cover: m.cover ? m.cover.group.visible : null,
      water: m.water.group.visible, shadowAuto: R.shadowMap.autoUpdate, detail: m.lab ? m.lab.detail : null, mapQ: m.quality ? [m.quality.q, m.quality.want] : null };
  });
  // let the game's own loop run a moment, as in play
  await page.waitForTimeout(3000);
  const before = await sig();
  console.log('BEFORE', JSON.stringify(before));
  await page.evaluate(() => { window.__PROBE_OVERRIDE = { N: 2, settleMs: 1500, views: ['res60', 'shadowpass', 'terrain', 'village', 'hwlayer', 'nosuchview', 'aniso', 'order'], stops: [{ name: 'TK COURT', place: 'ta_koro', facing: -0.152 }, { name: 'TK ARRIVAL', x: 858.5, z: 14.8, facing: -0.252 }] }; });
  const t0 = Date.now();
  const res = await page.evaluate(src);
  console.log('probe seconds', ((Date.now() - t0) / 1000).toFixed(1));
  const out = JSON.parse(res);
  for (const s of out.stops) {
    console.log(s.name, 'placed', s.placed, 'buffer', s.buffer, 'calls', s.calls, 'tris', s.tris, 'base0', JSON.stringify(s.base0), 'base1', JSON.stringify(s.base1));
    for (const [k, v] of Object.entries(s.views || {})) console.log('   ', k.padEnd(14), v ? JSON.stringify(v) : 'skipped (not available)');
  }
  console.log('restoreError', out.restoreError || null);
  await page.waitForTimeout(500);
  const after = await sig();
  console.log('AFTER ', JSON.stringify(after));
  const diff = Object.keys(before).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  console.log('STATE DIFFERENCES (before vs after):', diff.length ? diff.map((k) => `${k}: ${JSON.stringify(before[k])} -> ${JSON.stringify(after[k])}`) : 'none');
  console.log('page problems', JSON.stringify(problems));
  await browser.close();
})().catch((e) => { console.error('HARNESS ERROR', String(e.stack || e).slice(0, 1500)); process.exit(1); });
