// MATA NUI - the scale study: the playable characters beside things of known size, in the game itself (the built
// dist/, headless Chromium + SwiftShader).
//
//   node tools/matanui/scale.cjs <out-dir> [--size=1280x720] [--only=name,name]
//
// Every shape it adds is a MOCK-UP for judging size (a plain dome for a dwelling, posts and a line for a
// village's ground, a banded pole as a ruler): none of it is in the game, none of it is a finished asset.
// Figures: Toaku (3.6 m), Dreadnought (5.2 m), and the small robot Tonua (1.75 m) standing in for a villager.
// Prints one JSON line per picture (where, ground height, what was measured) - observations only.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

// The pictures. `at`: where Toaku stands (world metres); `scene`: what is staged around him, as a function of
// that place run in the page (g: the harness; o: the place's ground height and helpers); `eye` / `target`: the
// camera, relative to `at` (metres east, up, south).
const SHOTS = [
  {
    name: 'scale-01-figures-and-dwellings', site: 'ta_koro', note: 'on Ta-Koro\'s rock: Toaku 3.6 m, Dreadnought 5.2 m, a villager-sized robot 1.75 m; dwellings 6.5 and 8 m wide; a gate 6 x 7.5 m clear; the pole is banded every metre (10 m)',
    eye: [-4, 3.2, 24], target: [2, 3.4, 0], stage: 'village',
  },
  {
    name: 'scale-02-ta-koro-building-ground', site: 'ta_koro', note: 'the same scene from 95 m up: the white line is the 180 x 150 m ground to build on, posts every 15 degrees',
    eye: [-150, 95, 165], target: [0, 0, 0], stage: 'village', fog: 20000,
  },
  {
    name: 'scale-03-ta-koro-from-the-shore', site: 'ta_koro', note: 'from the lake\'s rim on the bridge side: the rock across the lava, with the same dwellings on it',
    eye: [48, 9, -196], target: [0, 8, 0], stage: 'village', fog: 20000, playerAt: [42, -176],
  },
  {
    name: 'scale-04-trees', at: [-227, 887], note: 'Le-Wahi, on the way from Kini-Nui to Le-Koro: a giant of 41.3 m (at -237, 886) with an ordinary tree of 20.0 m, the tallest of its kind, beside it (sizes from the scatter data); the two fighters, the villager and the 10 m pole at its foot',
    eye: [-8.6, 4, -53.4], target: [-8, 19, 0], stage: 'pair',
  },
  {
    name: 'scale-04b-at-the-giants-foot', at: [-227, 887], note: 'the same giant from 20 m: its buttressed foot against the fighters',
    eye: [12, 3.2, -16], target: [-6, 6.5, 1], stage: 'pair',
  },
  {
    name: 'scale-05-po-koro-building-ground', site: 'po_koro', note: 'Po-Koro\'s ground from above: the line is 250 x 200 m; the same dwellings and figures at its middle',
    eye: [-170, 120, 200], target: [0, 0, 0], stage: 'village', fog: 20000,
  },
  {
    name: 'scale-06-kini-nui-ground', site: 'kini_nui', note: 'Kini-Nui\'s ground: the line is 120 x 120 m',
    eye: [-60, 135, 95], target: [0, 0, 0], stage: 'village', fog: 20000,
  },
  {
    name: 'scale-07-ko-koro-ground', site: 'ko_koro', note: 'Ko-Koro\'s ground in its hollow: the line is 180 x 150 m',
    eye: [150, 90, 150], target: [0, 0, 0], stage: 'village', fog: 20000,
  },
  {
    name: 'scale-08-island', site: 'kini_nui', note: 'the whole island from the south at 3 km up: 3978 x 2364 m of mainland',
    eyeAbs: [0, 3000, 3600], targetAbs: [0, 0, -150], stage: 'none', fog: 60000,
  },
];

(async () => {
  const args = process.argv.slice(2), flags = {};
  const pos = args.filter((a) => { const m = /^--(\w+)=(.*)$/.exec(a); if (m) flags[m[1]] = m[2]; return !m; });
  const outDir = pos[0];
  if (!outDir) { console.error('usage: node tools/matanui/scale.cjs <out-dir> [--size=WxH] [--only=name,...]'); process.exit(2); }
  const [w, h] = (flags.size || '1280x720').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  fs.mkdirSync(outDir, { recursive: true });
  const dist = path.resolve(__dirname, '../../dist');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.type()}: ${m.text().slice(0, 500)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; return { ok: await g.enterWorld('toaku', 'ta_beach'), loadMs: g.G.worldLoadMs, enterMs: g.G.worldEnterMs }; });
  console.log(JSON.stringify({ entered }));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }

  for (const shot of SHOTS) {
    if (only && !only.includes(shot.name)) continue;
    const info = await page.evaluate((s) => {
      const g = window.__game, G = g.G, map = G.map, T = g.THREE, meta = map.world.meta;
      g.stage.clear();
      document.getElementById('hud').style.display = 'none';
      const site = s.site ? meta.sites[s.site] : null;
      const centre = site ? site.at : s.at;
      const size = site ? (s.site === 'ta_koro' ? meta.lakeOfFire.usable : site.size) : null;
      const axis = site && site.axis ? site.axis : [1, 0];
      const al = Math.hypot(axis[0], axis[1]), e1 = [axis[0] / al, axis[1] / al], e2 = [-e1[1], e1[0]];
      const at = (a, b) => [centre[0] + e1[0] * a + e2[0] * b, centre[1] + e1[1] * a + e2[1] * b];   // metres along / across the site
      const y0 = map.groundHeight(centre[0], centre[1]);
      const lambert = (c) => new T.MeshLambertMaterial({ color: c });
      const stand = (obj, x, z, lift = 0) => { obj.position.set(x, map.groundHeight(x, z) + lift, z); return g.stage.add(obj); };

      /** A pole banded every metre (white / dark), `metres` tall: the ruler. */
      const ruler = (x, z, metres = 10) => {
        const grp = new T.Group();
        for (let i = 0; i < metres; i++) { const m = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 1, 10), lambert(i % 2 ? 0x1c1c1c : 0xf2f2f2)); m.position.y = i + 0.5; grp.add(m); }
        return stand(grp, x, z);
      };
      /** A plain domed dwelling `wide` m across with a doorway for a villager (2.4 m): a size mock-up, not an asset. */
      const dwelling = (x, z, wide, colour, face) => {
        const grp = new T.Group(), r = wide / 2, wallH = wide * 0.3;
        const wall = new T.Mesh(new T.CylinderGeometry(r, r * 1.04, wallH, 28), lambert(colour)); wall.position.y = wallH / 2; grp.add(wall);
        const dome = new T.Mesh(new T.SphereGeometry(r, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), lambert(colour)); dome.position.y = wallH; dome.scale.y = 0.72; grp.add(dome);
        const door = new T.Mesh(new T.BoxGeometry(1.5, 2.4, 0.5), lambert(0x120d0a)); door.position.set(0, 1.2, r * 1.01); grp.add(door);
        grp.rotation.y = face;
        grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        return stand(grp, x, z);
      };
      /** A gateway with a clear opening `wide` x `high` m (for the fighters, not the villagers). */
      const gate = (x, z, wide, high, colour, face) => {
        const grp = new T.Group();
        for (const sx of [-1, 1]) { const p = new T.Mesh(new T.BoxGeometry(2.2, high + 2, 2.6), lambert(colour)); p.position.set(sx * (wide / 2 + 1.1), (high + 2) / 2, 0); grp.add(p); }
        const top = new T.Mesh(new T.BoxGeometry(wide + 4.4, 2, 2.6), lambert(colour)); top.position.y = high + 1; grp.add(top);
        grp.rotation.y = face;
        grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        return stand(grp, x, z);
      };
      /** The ground to build on: a line round the oval, a post every 15 degrees. */
      const outline = (a, b) => {
        const pts = [];
        for (let i = 0; i <= 96; i++) { const t = i / 96 * Math.PI * 2, p = at(Math.cos(t) * a, Math.sin(t) * b); pts.push(new T.Vector3(p[0], map.groundHeight(p[0], p[1]) + 0.6, p[1])); }
        g.stage.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0xffffff })));
        for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2, p = at(Math.cos(t) * a, Math.sin(t) * b); const post = new T.Mesh(new T.CylinderGeometry(0.35, 0.35, 6, 8), lambert(0xfff4c0)); stand(post, p[0], p[1], 3); }
      };

      // Toaku: at the place (or where the shot puts him)
      const pa = s.playerAt ? [centre[0] + s.playerAt[0], centre[1] + s.playerAt[1]] : centre;
      g.travel({ x: pa[0], z: pa[1], facing: 0 });
      const p = G.player, face = Math.atan2((s.eye ? s.eye[0] : 0), (s.eye ? s.eye[2] : 1));   // the figures look toward the camera
      p.facing = face; p.sync();
      const out = { name: s.name, note: s.note, ground: +y0.toFixed(1), toaku: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(1), +p.pos.z.toFixed(1)] };
      if (s.stage === 'village' || s.stage === 'pair') {
        const base = s.playerAt ? centre : [p.pos.x, p.pos.z];
        const d = g.stage.figure('dreadnought', base[0] - 5.5 * Math.cos(face), base[1] + 5.5 * Math.sin(face), face);
        const v = g.stage.figure('tonua', base[0] + 4.0 * Math.cos(face), base[1] - 4.0 * Math.sin(face), face);
        ruler(base[0] + 7.5 * Math.cos(face), base[1] - 7.5 * Math.sin(face), 10);
        if (s.playerAt) g.stage.figure('toaku', base[0], base[1], face);
        out.heights = { toaku: g.CONFIG.toaku.height, dreadnought: g.CONFIG.dreadnought.height, villager: g.CONFIG.tonua.height };
        void d; void v;
      }
      if (s.stage === 'village') {
        const c = { ta_koro: 0x2b2725, po_koro: 0xb98a55, ko_koro: 0xcfe0ec, kini_nui: 0x9c9072 }[s.site] || 0x8a7a66;
        const [h1, h2, h3, gp] = [at(-12, -16), at(4, -19), at(22, -13), at(-34, 2)];
        dwelling(h1[0], h1[1], 6.5, c, face); dwelling(h2[0], h2[1], 8.0, c, face); dwelling(h3[0], h3[1], 5.0, c, face);
        gate(gp[0], gp[1], 6, 7.5, c, face + Math.PI / 2);
        outline(size[0] / 2, size[1] / 2);
        out.building = size;
        // what the ground is like inside the line: its highest and lowest point
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < 400; i++) { const t = i / 400 * Math.PI * 2, r = Math.sqrt((i * 0.618) % 1), q = at(Math.cos(t) * size[0] / 2 * r, Math.sin(t) * size[1] / 2 * r); const yy = map.groundHeight(q[0], q[1]); lo = Math.min(lo, yy); hi = Math.max(hi, yy); }
        out.groundRange = [+lo.toFixed(1), +hi.toFixed(1)];
      }
      for (let i = 0; i < 20; i++) g.step(1);
      p.facing = face; p.sync();
      const c = g.camera, cx = s.eyeAbs ? 0 : centre[0], cz = s.eyeAbs ? 0 : centre[1], cy = s.eyeAbs ? 0 : y0;
      const e = s.eyeAbs || s.eye, t = s.targetAbs || s.target;
      c.position.set(cx + e[0], cy + e[1], cz + e[2]); c.lookAt(cx + t[0], cy + t[1], cz + t[2]);
      map.update(0, { x: c.position.x, y: p.pos.y, z: c.position.z }, true);
      if (s.fog) map.atmosphere.fog.far = s.fog;
      g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
      out.stats = g.renderStats();
      return out;
    }, shot);
    await page.screenshot({ path: path.join(outDir, `${shot.name}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
    console.log(JSON.stringify(info));
  }
  if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 20).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
