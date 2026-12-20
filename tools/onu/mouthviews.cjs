// THE VIEW OUT OF EACH TUNNEL (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The mouths"): from inside the underworld a
// mouth shows the island it opens on. This draws that island in the game itself - from each surface mouth's doorway,
// looking out the way it faces, the player hidden - and saves it as the picture the underworld shows past the opening
// (src/js/world/underworld.js, its `views`; one picture per island mouth, named by its id: CONFIG.matanui.onuMouths). Run again whenever the island round a mouth changes.
//
//   node tools/onu/mouthviews.cjs [--dist=<dir>] [--out=assets/world/onu/views] [--size=1000x600]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const flags = Object.fromEntries(process.argv.slice(2).map((a) => /^--(\w+)=(.*)$/.exec(a)).filter(Boolean).map((m) => [m[1], m[2]]));
  const dist = path.resolve(flags.dist || 'dist'), out = path.resolve(flags.out || 'assets/world/onu/views');
  const [w, h] = (flags.size || '1000x600').split('x').map(Number);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  await page.evaluate(async () => { const g = window.__game; g.manual = true; await g.enterWorld('toaku', 'ta_beach'); document.getElementById('hud').style.display = 'none'; });
  const ids = await page.evaluate(() => window.__game.CONFIG.matanui.onuMouths.map((q) => q.id));
  for (const id of ids) {
    const info = await page.evaluate((id) => {
      const g = window.__game, G = g.G, map = G.map, q = g.CONFIG.matanui.onuMouths.find((m) => m.id === id);
      g.travel({ x: q.arrive[0], z: q.arrive[1], facing: q.facing });
      for (let i = 0; i < 30; i++) g.step(1);
      G.player.root.visible = false;
      const fx = Math.sin(q.facing), fz = Math.cos(q.facing);
      // the eye just outside the threshold (`at` is 1.2 m in), at a standing head's height, looking a little down
      const c = g.camera, ex = q.at[0] + fx * 2.0, ez = q.at[1] + fz * 2.0, ey = q.y + 2.4;
      c.fov = 62; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
      c.position.set(ex, ey, ez); c.lookAt(ex + fx * 40, ey - 2.2, ez + fz * 40);
      map.update(0, { x: ex, y: q.y, z: ez }, true);
      g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
      return { id, eye: [+ex.toFixed(1), +ey.toFixed(1), +ez.toFixed(1)] };
    }, id);
    const file = path.join(out, `${id}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
    console.log(JSON.stringify(info), (fs.statSync(file).size / 1024).toFixed(0) + ' KB');
  }
  await browser.close();
})();
