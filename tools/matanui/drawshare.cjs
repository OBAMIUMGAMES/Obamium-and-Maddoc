// WHAT IS DRAWN, AND BY WHOM: triangles and draw calls of a frame (its shadow pass with it) from each camera of a shot
// list, and each part of the island's share of them (the part hidden, the frame drawn again, the difference) - with the
// terrain occlusion (src/js/world/occlusion.js) on and off, and whether the two pictures differ anywhere: nothing the
// occlusion leaves out may have been in sight.
//
//   node tools/matanui/drawshare.cjs --shots=FILE [--dist=DIR] [--only=a,b] [--size=960x540] [--share] [--save=DIR]
//
// `--share`: each part's share too (a frame more for each part). `--save`: the frames as PNGs, to compare two builds.
//
// Observations: one JSON line a shot. `differ`: pixels that changed when the occlusion was switched off (0 expected).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v === undefined ? true : v]; }));
const [w, h] = String(flags.size || '960x540').split('x').map(Number);
const only = flags.only ? String(flags.only).split(',') : null;
const shots = JSON.parse(fs.readFileSync(path.resolve(flags.shots), 'utf8')).filter((s) => s.cam && (!only || only.includes(s.name)));

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 800)}`));
  await page.goto('file://' + path.resolve(flags.dist || 'dist') + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
  for (const s of shots) {
    const r = await page.evaluate(async ({ s, parts }) => {
      const g = window.__game, G = g.G, map = G.map, cam = g.camera, gl = document.querySelector('canvas').getContext('webgl2');
      document.getElementById('hud').style.display = 'none';
      if (map.sky) map.sky.setHour(14.8, true);
      g.stage.clear();
      if (!g.travel({ x: s.look[0], z: s.look[2], facing: 0 })) return { shot: s.name, error: 'no ground there' };
      for (let i = 0; i < 6; i++) g.step(1);
      G.player.root.visible = false;
      const at = { x: s.cam[0], y: s.cam[1], z: s.cam[2] };
      cam.position.set(...s.cam); cam.lookAt(...s.look); cam.updateMatrixWorld();
      for (let i = 0; i < 4; i++) { map.update(0, at, true); await new Promise((q) => setTimeout(q, 60)); }
      if (map.settle) await map.settle();
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const draw = (keep) => {
        g.renderOnly();
        let px = null;
        if (keep) { px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); }
        const st = g.renderStats();
        return { triangles: st.triangles, calls: st.calls, px };
      };
      draw(); draw();
      const all = draw(true), share = {};
      for (const c of map.group.children) {
        if (!parts || !c.visible) continue;
        c.visible = false;
        const d = draw();
        c.visible = true;
        if (all.triangles !== d.triangles) share[c.name || c.type] = [all.triangles - d.triangles, all.calls - d.calls];
      }
      const out = { shot: s.name, triangles: all.triangles, calls: all.calls, ...(parts ? { share } : {}) };
      if (map.occlusion) {
        out.hidden = { ...map.occlusion.stats };
        map.occlusion.enable(false); draw();
        const open = draw(true);
        map.occlusion.enable(true); draw();
        let differ = 0;
        for (let i = 0; i < all.px.length; i += 4) if (Math.abs(all.px[i] - open.px[i]) + Math.abs(all.px[i + 1] - open.px[i + 1]) + Math.abs(all.px[i + 2] - open.px[i + 2]) > 6) differ++;
        out.without = [open.triangles, open.calls]; out.differ = differ;
      }
      return out;
    }, { s, parts: !!flags.share });
    if (flags.save) { fs.mkdirSync(flags.save, { recursive: true }); await page.evaluate(() => window.__game.renderOnly()); const u = await page.evaluate(() => { const c = document.querySelector('canvas'); window.__game.renderOnly(); return c.toDataURL('image/png'); }); fs.writeFileSync(path.join(flags.save, `${s.name}.png`), Buffer.from(u.slice(22), 'base64')); }
    console.log(JSON.stringify(r));
  }
  if (problems.length) console.log('problems:\n' + problems.slice(0, 10).join('\n'));
  await browser.close();
})();
