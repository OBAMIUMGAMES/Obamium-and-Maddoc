// SHADER CHECK: shader programs compiled mid-play on the island. Enters MATA NUI at Ta-Wahi's beach (the loading
// screen's warm-up: renderer.compile and main.js warmShadowPass), travels the stops below, walks 1.5 s at each, and
// lists every program that a frame's render compiled - each one a frame frozen on a phone (20-200 ms). Programs
// compiled outside a frame (renderer.compile / compileAsync: the space scene's, in the background where the GPU can
// compile in parallel) are listed apart. Observations only.
//
//   node tools/matanui/shadercheck.cjs [dist] [--strict] [--stops=a,b,x:z:facing]
//   (--strict: exit 1 if any frame compiled a program; --stops: these stops, in this order, instead of the route)
//
// Counts hold on any device; the milliseconds are SwiftShader's (software GL), not a phone's.
const { chromium } = require('playwright');
const path = require('path');

const args = process.argv.slice(2);
const dist = path.resolve(args.find((a) => !a.startsWith('--')) || 'dist');
const strict = args.includes('--strict');
// the benchmark route's places (CONFIG.perf.benchmark) and the two cameras the owner photographed between them
const ROUTE = ['ta_beach', 'lake_of_fire', 'ta_koro', 'charred_forest', 'ga_beach', 'ga_koro', 'naho_falls', { x: 360, z: -430, facing: -2.76 },
  'le_koro', { x: 736, z: 1072, facing: 0.35 }, 'fau_swamp', 'po_koro', 'ko_koro', 'kini_nui', 'mount_ihu', 'onu_tunnel_po'];
const only = args.find((a) => a.startsWith('--stops='));
const STOPS = only ? only.slice(8).split(',').map((t) => (t.includes(':') ? (([x, z, f]) => ({ x: +x, z: +z, facing: +f }))(t.split(':')) : t)) : ROUTE;

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 320, height: 180 }, deviceScaleFactor: 1 })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const base = await page.evaluate(async () => {
    const g = window.__game;
    g.manual = true;
    if (!(await g.enterWorld('toaku', 'ta_beach'))) return -1;
    const R = g.renderer;
    window.__seen = new Set(R.info.programs.map((p) => p.cacheKey));
    window.__inFrame = [];
    // a program that appears during renderer.render was compiled by a frame
    const render = R.render.bind(R);
    R.render = (scene, camera) => {
      const n = R.info.programs.length;
      render(scene, camera);
      for (let i = n; i < R.info.programs.length; i++) window.__inFrame.push(R.info.programs[i].cacheKey);
    };
    return window.__seen.size;
  });
  if (base < 0) { console.log('could not enter MATA NUI', errs); process.exit(2); }
  console.log(`programs after entering the island: ${base}`);
  let inFrame = 0, apart = 0;
  for (const s of STOPS) {
    const r = await page.evaluate((s) => {
      const g = window.__game, R = g.renderer;
      if (!g.travel(s)) return null;
      const who = (p) => {
        let name = '';
        g.scene.traverse((o) => {
          if (name) return;
          for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) {
            if (R.properties.get(m).currentProgram !== p) continue;
            const at = [];
            for (let q = o; q && q !== g.scene && at.length < 3; q = q.parent) if (q.name) at.push(q.name);
            name = `${at.reverse().join('/') || o.type}${m === o.customDepthMaterial ? ' (shadow depth)' : ''}`;
          }
        });
        return `${p.type}${name ? ' <- ' + name : ''}`;
      };
      const out = [];
      for (let i = 0; i < 90; i++) {
        const t0 = performance.now();
        g.step(1, { moveY: i > 30 ? 1 : 0 });
        const ms = Math.round(performance.now() - t0);
        for (const p of R.info.programs) {
          if (window.__seen.has(p.cacheKey)) continue;
          window.__seen.add(p.cacheKey);
          out.push({ frame: i, ms, inFrame: window.__inFrame.includes(p.cacheKey), who: who(p) });
        }
      }
      window.__inFrame.length = 0;
      return out;
    }, s);
    const name = typeof s === 'string' ? s : `${s.x},${s.z}`;
    if (!r) { console.log(`${name}: not reached`); continue; }
    const f = r.filter((o) => o.inFrame), a = r.filter((o) => !o.inFrame);
    inFrame += f.length; apart += a.length;
    console.log(`${name}: ${f.length} compiled by a frame` + (a.length ? `, ${a.length} outside a frame` : ''));
    for (const o of r) console.log(`  ${o.inFrame ? 'FRAME' : 'apart'} f${o.frame} (${o.ms} ms) ${o.who}`);
  }
  console.log(`\ncompiled by a frame after entry: ${inFrame}; outside a frame (compile/compileAsync): ${apart}`);
  if (errs.length) console.log('page errors:', errs);
  await browser.close();
  process.exit(strict && (inFrame > 0 || errs.length) ? 1 : 0);
})();
