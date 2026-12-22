/**
 * The kept shadows (src/js/perf/shadowCache.js): what a frame's shadow pass draws as the player stands, runs and turns,
 * and whether the picture is the one drawn with nothing kept.
 *   node tools/matanui/shadowcheck.cjs [dist] [--class=low|mid] [--at=0..3] [--save=DIR]     RC 1 when a picture differs
 */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split('=')[1];
const dist = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'dist', save = arg('save', '');
const AT = [{ x: 736, z: 1072, facing: 0.35 }, { x: 699, z: -381, facing: 0 }, { x: 894, z: -145, facing: 1 }, { x: 300, z: 1100, facing: 2 }];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 640, height: 400 } })).newPage();
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error' || /GL_INVALID/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
  await p.goto(`file://${path.resolve(dist, 'index.html')}?class=${arg('class', 'low')}`); await p.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 });
  const r = await p.evaluate(async (to) => {
    const g = window.__game; g.manual = true; await g.enterWorld('toaku', 'ta_beach');
    const map = g.G.map, cv = document.querySelector('canvas'), gl = cv.getContext('webgl2'), sun = map.keptSun;
    const read = () => { const a = new Uint8Array(cv.width * cv.height * 4); gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    const differ = (a, c) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]) > 36) n++; return n; };
    g.travel(to); for (let i = 0; i < 300; i++) map.update(1 / 60, g.G.player.pos);
    g.shadowSlices = true;
    const out = {}, tris = () => g.renderStats().shadowTriangles, shots = {};
    const go = (name, n, inp) => { const t = []; for (let i = 0; i < n; i++) { g.step(1, inp); t.push(tris()); } t.sort((x, y) => x - y); out[name] = { mean: Math.round(t.reduce((x, y) => x + y) / n), median: t[n >> 1], worst: t[n - 1] }; };
    go('stand', 24, {});
    const check = (name) => {
      g.renderOnly(); const kept = read(); shots[name] = cv.toDataURL('image/jpeg', 0.9);
      g.shadowSlices = false; g.shadowCache.drop(); g.renderOnly(); const fresh = read(); shots[name + '-fresh'] = cv.toDataURL('image/jpeg', 0.9);   // (a map drawn whole for this very spot)
      out[name + 'Px'] = differ(kept, fresh); g.shadowSlices = true;
    };
    check('stood');
    go('run', 70, { moveY: 1, sprint: true }); check('ran');
    map.keptSun = null; g.renderOnly(); out.all = tris(); map.keptSun = sun;
    out.stats = { ...g.shadowCache.stats }; const q = g.G.player.pos; out.went = +Math.hypot(q.x - to.x, q.z - to.z).toFixed(1);
    return { out, shots };
  }, AT[+arg('at', 0)]);
  console.log(JSON.stringify(r.out));
  const bad = Math.max(r.out.stoodPx, r.out.ranPx) > 1500; if (bad) process.exitCode = 1;   // (0.6% of the picture: the light's last 0.15 degrees)
  if (save) { fs.mkdirSync(save, { recursive: true }); for (const k in r.shots) fs.writeFileSync(path.join(save, `${arg('at', 0)}-${k}.jpg`), Buffer.from(r.shots[k].split(',')[1], 'base64')); }
  await b.close();
})();
