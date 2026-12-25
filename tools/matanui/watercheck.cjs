// MATA NUI - what the water costs, view by view, so that two builds can be compared (headless Chromium, SwiftShader:
// counts are exact; the times are a desktop CPU drawing in software, never a phone's GPU - they compare the shaders'
// work between two builds on one machine, nothing more).
//
//   node tools/matanui/watercheck.cjs --dist=<dist folder> --shots=<shots.json> [--only=name,...] [--size=960x540] [--frames=7]
//
// The shots are freecam.cjs's ({ name, cam: [x, y, z], look: [x, y, z] }). Per view, the frame as it is and with the
// water's group hidden: triangles, draw calls, ms a frame (the median; a pixel is read back so that the drawing is
// done), and so the water's own share. First, once: the water's meshes, triangles, geometry bytes and textures.
// Observations only: it prints numbers and judges nothing.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v === undefined ? true : v]; }));
const [w, h] = String(flags.size || '960x540').split('x').map(Number);
const frames = Number(flags.frames || 7);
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
  const ok = await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
  if (!ok) { console.log('could not enter the world\n' + problems.join('\n')); await browser.close(); process.exit(1); }
  console.log(JSON.stringify(await page.evaluate(() => {
    document.getElementById('hud').style.display = 'none';
    const W = window.__game.G.map.water, seen = new Set(), tex = new Map();
    let meshes = 0, geometry = 0, triangles = 0;
    W.group.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      if (!seen.has(o.geometry)) {
        seen.add(o.geometry);
        for (const a of Object.values(o.geometry.attributes)) geometry += a.count * a.itemSize * a.array.BYTES_PER_ELEMENT;
        if (o.geometry.index) { geometry += o.geometry.index.count * o.geometry.index.array.BYTES_PER_ELEMENT; triangles += o.geometry.index.count / 3 * (o.geometry.instanceCount && isFinite(o.geometry.instanceCount) ? o.geometry.instanceCount : 1); }
      }
      for (const u of Object.values(o.material.uniforms || {})) {
        const t = u.value;
        if (!t || !t.isTexture || tex.has(t.uuid)) continue;
        const im = t.image || {}, b = t.isCompressedTexture ? t.mipmaps.reduce((s, m) => s + m.data.byteLength, 0) : (im.data ? im.data.byteLength : (im.width || 0) * (im.height || 0) * 4) * (t.generateMipmaps ? 4 / 3 : 1);
        tex.set(t.uuid, { size: `${im.width}x${im.height}`, KB: Math.round(b / 1024) });
      }
    });
    return { water: { meshes, triangles, geometryKB: Math.round(geometry / 1024), textures: [...tex.values()], textureKB: [...tex.values()].reduce((s, t) => s + t.KB, 0), terrainTiles: window.__game.G.map.tiles.group.children.length } };
  })));
  for (const s of shots) {
    const r = await page.evaluate(async ({ s, frames }) => {
      const g = window.__game, G = g.G, map = G.map, cam = g.camera, gl = document.querySelector('canvas').getContext('webgl2');
      if (map.sky && map.sky.setHour) map.sky.setHour(14.8, true);
      g.stage.clear();
      if (!g.travel({ x: s.look[0], z: s.look[2], facing: 0 })) return { shot: s.name, error: 'no ground there' };
      for (let i = 0; i < 10; i++) g.step(1);
      G.player.root.visible = false;
      const at = { x: s.cam[0], y: s.cam[1], z: s.cam[2] }, px = new Uint8Array(4);
      cam.position.set(...s.cam); cam.lookAt(...s.look); cam.updateMatrixWorld();
      for (let i = 0; i < 8; i++) { map.update(0, at, true); await new Promise((q) => setTimeout(q, 250)); }
      const draw = () => {
        const ms = [];
        for (let i = 0; i < frames; i++) { const t = performance.now(); g.renderOnly(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); }
        const st = g.renderStats();
        return { triangles: st.triangles, calls: st.calls, ms: +ms.sort((a, b) => a - b)[frames >> 1].toFixed(1) };
      };
      draw();
      const all = draw();
      const shown = map.water.group.visible;
      map.water.group.visible = false;
      draw();
      const dry = draw();
      map.water.group.visible = shown;
      G.player.root.visible = true;
      return { shot: s.name, frame: all, water: { triangles: all.triangles - dry.triangles, calls: all.calls - dry.calls, ms: +(all.ms - dry.ms).toFixed(1) } };
    }, { s, frames });
    console.log(JSON.stringify(r));
  }
  if (problems.length) console.log('problems:\n' + problems.slice(0, 10).join('\n'));
  await browser.close();
})();
