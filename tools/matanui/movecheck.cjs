// The camera on the move (design/mata-nui/OPEN_WORLD_OPTIMISATION.md): flown over the island step by step, each step is
// drawn as the game draws it and again with nothing hidden and the pictures all whole; what differs is what popped.
//   node tools/matanui/movecheck.cjs [--dist=dist] [--steps=40] [--size=480x270] [--only=NAME,..] [--save=DIR]
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [W, H] = arg('size', '480x270').split('x').map(Number), steps = +arg('steps', 40), only = arg('only', ''), save = arg('save', '');
// [name, from landmark, to landmark, height over the ground m, m a step]
const WAYS = [['ga-po', 'ga_koro', 'po_koro', 3, 14], ['ta-mangai', 'ta_koro', 'kini_nui', 4, 14], ['le-kini', 'le_koro', 'kini_nui', 4, 14], ['ko-kini', 'ko_koro', 'kini_nui', 6, 14]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
  p.on('pageerror', (e) => console.log('ERROR', String(e).slice(0, 300)));
  await p.goto('file://' + path.resolve(arg('dist', 'dist')) + '/index.html');
  await p.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 });
  await p.evaluate(async () => { const g = window.__game; g.manual = true; await g.enterWorld('toaku', 'ta_beach'); });
  for (const [name, a, z, up, step] of WAYS) {
    if (only && !only.split(',').includes(name)) continue;
    const r = await p.evaluate(async ({ a, z, up, step, steps, save }) => {
      const g = window.__game, m = g.G.map, F = m.world.field, R = g.renderer, gl = R.getContext(), scene = g.scene, cam = g.camera.clone();
      const A = m.world.landmark(a).at, Z = m.world.landmark(z).at, d = Math.hypot(Z[0] - A[0], Z[1] - A[1]), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const grab = () => { m.beforeRender(cam); R.render(scene, cam); const o = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); return o; };
      const out = { steps: 0, worst: 0, at: null, bad: 0, late: 0, loads: 0, picture: null };
      const l0 = m.landmarks.stream.stats.loads;
      for (let i = 0; i < steps; i++) {
        const t = i * step; if (t > d) break;
        const x = A[0] + (Z[0] - A[0]) * t / d, zz = A[1] + (Z[1] - A[1]) * t / d, y = Math.max(F.height(x, zz), m.waterLevel ? m.waterLevel(x, zz) || 0 : 0) + up;
        cam.position.set(x, y, zz); const yaw = Math.atan2(Z[0] - A[0], Z[1] - A[1]) + Math.sin(i / 5) * 1.2;
        cam.lookAt(x + Math.sin(yaw) * 10, y - 0.4, zz + Math.cos(yaw) * 10); cam.updateMatrixWorld(true);
        m.update(1 / 60, cam.position); await new Promise((q) => setTimeout(q, 30));
        const game = grab();                                        // (as the player sees it, whatever has come in so far)
        if (m.landmarks.stream.waiting) out.late++;
        await m.settle(); m.occlusion.enable(false);
        const all = grab(); m.occlusion.enable(true);
        let n = 0; for (let k = 0; k < all.length; k += 4) if (Math.abs(all[k] - game[k]) + Math.abs(all[k + 1] - game[k + 1]) + Math.abs(all[k + 2] - game[k + 2]) > 36) n++;
        out.steps++; if (n > 40) out.bad++;
        if (n > out.worst) { out.worst = n; out.at = [i, Math.round(x), Math.round(y), Math.round(zz)]; if (save) out.picture = [game, all].map((q) => { let s = ''; for (let k = 0; k < q.length; k += 8192) s += String.fromCharCode(...q.subarray(k, k + 8192)); return btoa(s); }); out.size = [w, h]; }
      }
      out.loads = m.landmarks.stream.stats.loads - l0;
      return out;
    }, { a, z, up, step, steps, save: !!save });
    if (save && r.picture) { fs.mkdirSync(save, { recursive: true }); r.picture.forEach((t, k) => fs.writeFileSync(`${save}/${name}-${k ? 'all' : 'game'}.rgba`, Buffer.from(t, 'base64'))); }
    delete r.picture;
    console.log(name, JSON.stringify(r));
  }
  await b.close();
})();
