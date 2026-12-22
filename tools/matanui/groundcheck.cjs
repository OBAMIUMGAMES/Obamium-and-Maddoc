/**
 * Is the ground there? Goes round the island as a player does - place after place, long enough in each that tiles are
 * freed and their arrays used again for the next - and at each compares the picture with one drawn with nothing left out
 * as hidden (occlusion.js). A fresh start in one place, which is what the other checks look at, never uses a tile twice:
 * 0.48.0 went out with the ground missing underfoot after the first long walk.
 *   node tools/matanui/groundcheck.cjs [dist] [--from=0] [--n=6] [--save=DIR]     (about 10 s a place; RC 1 on a hole)
 */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split('=')[1];
const dist = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'dist', save = arg('save', '');
const PLACES = [[736, 1072, 0.35, 'le-forest'], [699, -381, 0, 'ga'], [894, -145, 1, 'ta'], [300, 1100, 2, 'le-west'], [699, -381, 2, 'ga-again'], [736, 1072, 3, 'le-again'], [894, -145, 4, 'ta-again']];
const LIMIT = 12;   // px of 640 x 400 that may differ
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 640, height: 400 } })).newPage();
  await p.goto('file://' + path.resolve(dist, 'index.html')); await p.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 });
  await p.evaluate(async () => { const g = window.__game; g.manual = true; await g.enterWorld('toaku', 'ta_beach'); });
  const from = +arg('from', 0), list = PLACES.slice(from, from + +arg('n', 9)); let bad = 0;
  for (const [x, z, facing, name] of list) {
    const r = await p.evaluate(([x, z, facing]) => {
      const g = window.__game, map = g.G.map, cv = document.querySelector('canvas'), gl = cv.getContext('webgl2');
      const read = () => { const a = new Uint8Array(cv.width * cv.height * 4); gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      g.travel({ x, z, facing });
      for (let i = 0; i < 400; i++) map.update(1 / 60, g.G.player.pos);
      g.step(2);
      g.renderOnly(); const png = cv.toDataURL('image/jpeg', 0.85); const on = read(), hidden = map.group.getObjectByName('terrain').children.filter((m) => m.visible && !m.layers.mask).length;
      map.occlusion.enable(false); g.renderOnly(); const off = read(); map.occlusion.enable(true);
      let px = 0; for (let i = 0; i < on.length; i += 4) if (Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]) > 24) px++;
      return { px, hidden, png };
    }, [x, z, facing]);
    const fail = r.px > LIMIT; if (fail) bad++;
    console.log(fail ? 'FAIL' : 'PASS', name, `${r.px} px differ with nothing left out; ${r.hidden} ground tiles hidden`);
    if (save) { fs.mkdirSync(save, { recursive: true }); fs.writeFileSync(path.join(save, name + '.jpg'), Buffer.from(r.png.split(',')[1], 'base64')); }
  }
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
