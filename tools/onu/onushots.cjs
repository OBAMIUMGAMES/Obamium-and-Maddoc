// ONU-KORO AND ITS TUNNELS in the built game (dist/, headless Chromium + SwiftShader): pictures from set places and
// walks on the game's own controls - through the tunnels, across the cavern, out of a mouth up onto the island and back.
//
//   node tools/onu/onushots.cjs <out-dir> [--shots] [--walk] [--only=name,...] [--size=1280x720] [--dist=<dir>]
//
// Places in Blender's metres as tools/onu/ builds them ([bx, by, bz]: z up); the game's are (bx, bz, -by). Prints one
// JSON line per picture and per walk - observations only.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const G3 = (b) => [b[0], b[2], -b[1]];
const SHOTS = [
  { name: 'cavern-east', player: [80, 40, null], look: [0, 25], eye: [106, 51, 10.6], target: [-16, 26, 20.1] },
  { name: 'cavern-west', player: [-100, -25, null], look: [0, 0], eye: [-117, -31, 12], target: [21, 7, 17.1] },
  { name: 'plaza', player: [20, -5, null], look: [-8, 6], eye: [45, -18, 6.8], target: [-8, 6, 9.3] },
  { name: 'whenua-hall', player: [-60, 60, null], look: [-79, 76], eye: [-45, 45, 8], target: [-79, 76, 12] },
  { name: 'ta-tunnel', player: [172, 0, null], look: [200, -2], eye: [168, 0, 2.6], target: [200, -2, 2.4] },
  { name: 'po-tunnel', player: [3, 145, null], look: [8, 170], eye: [2, 140, 2.6], target: [8, 170, 4] },
  { name: 'po-mouth', player: [50.4, 245, null], look: [50.4, 257], eye: [50.4, 238, 12.4], target: [50.4, 258, 11.5] },
  { name: 'ko-bridge', player: [-183, -40, null], look: [-183, -70], eye: [-183, -36, 2.4], target: [-183, -70, 1.5] },
  { name: 'mine', player: [150, -75, null], look: [200, -100], eye: [150, -75, 3], target: [200, -100, 2] },
  { name: 'hut-close', player: [64, -11, null], look: [75, -17], eye: [62.7, -6.3, 3.2], target: [75, -17, 3.0] },
  { name: 'tower-close', player: [90, -36, null], look: [96, -52], eye: [82, -40, 8], target: [96, -52, 11] },
  { name: 'hall-close', player: [-74, 64, null], look: [-79, 79], eye: [-71, 58, 14], target: [-79, 79, 13] },
  { name: 'ruru-close', player: [-72, 62, null], look: [-79, 79], eye: [-79, 61, 17.0], target: [-79, 79, 17.8] },
  { name: 'player-cavern', player: [10, 10, null], look: [-20, 30] },
];
// walks: `path` [bx, by] points (the first is where he starts); `to`: the world he should end in
const WALKS = [
  { name: 'po-mouth-to-the-plaza', path: [[50.4, 249], [50.4, 230], [24.5, 183], [6, 165], [0, 140], [0, 110], [-2, 40]], seconds: 160, stride: 10 },
  { name: 'plaza-to-the-ta-fork', path: [[-2, 25], [60, 5], [140, 0], [170, 0], [205, 0], [215, 15], [235, 24]], seconds: 150, stride: 10 },
  { name: 'out-of-the-po-mouth', path: [[50.4, 245], [50.4, 262]], seconds: 20, stride: 5, to: 'matanui' },
];

(async () => {
  const args = process.argv.slice(2), flags = {};
  const pos = args.filter((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; return !m; });
  const outDir = pos[0];
  if (!outDir) { console.error('usage: node tools/onu/onushots.cjs <out-dir> [--shots] [--walk] [--only=a,b] [--size=WxH]'); process.exit(2); }
  const [w, h] = (flags.size || '1280x720').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  const doShots = flags.shots || !flags.walk, doWalk = flags.walk;
  fs.mkdirSync(outDir, { recursive: true });
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async (fighter) => {
    const g = window.__game; g.manual = true;
    const ok = await g.enterWorld(fighter, null, 'onu');
    const m = g.G.map;
    return { ok, map: m.id, loadMs: g.G.onuLoadMs, stats: m.stats, place: m.place && m.place.landmark && m.place.landmark.name };
  }, flags.fighter || 'toaku');
  console.log(JSON.stringify({ entered }));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }
  await page.evaluate(() => { document.getElementById('hud').style.display = 'none'; });

  if (doShots) {
    for (const s of SHOTS) {
      if (only && !only.includes(s.name)) continue;
      const info = await page.evaluate(({ s, at, look, eye, target }) => {
        const g = window.__game, G = g.G, map = G.map;
        const facing = Math.atan2(look[0] - at[0], look[2] - at[2]);
        g.travel({ x: at[0], z: at[2], facing });
        for (let i = 0; i < 24; i++) g.step(1);
        const c = g.camera, p = G.player;
        if (eye) {
          c.position.set(eye[0], eye[1], eye[2]); c.lookAt(target[0], target[1], target[2]);
          map.update(0, { x: c.position.x, y: p.pos.y, z: c.position.z }, true);
        }
        g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
        return { name: s.name, player: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], place: map.place.landmark ? map.place.landmark.name : map.place.name,
          drawn: map.stats.drawn, cellTris: map.stats.triangles, frame: g.renderStats() };
      }, { s, at: G3([s.player[0], s.player[1], 0]), look: G3([s.look[0], s.look[1], 0]), eye: s.eye ? G3(s.eye) : null, target: s.target ? G3(s.target) : null });
      await page.screenshot({ path: path.join(outDir, `${s.name}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
      console.log(JSON.stringify(info));
    }
  }

  if (doWalk) {
    for (const W of WALKS) {
      if (only && !only.includes(W.name)) continue;
      if (await page.evaluate(() => window.__game.G.map.id) !== 'onu') {
        await page.evaluate(async () => { await window.__game.enterWorld(window.__game.G.charId, null, 'onu'); document.getElementById('hud').style.display = 'none'; });
      }
      const pts = W.path.map((q) => G3([q[0], q[1], 0]));
      const r = await page.evaluate(async ({ W, pts }) => {
        const g = window.__game, G = g.G;
        let map = G.map, p = G.player;
        const first = pts[1] || pts[0];
        g.travel({ x: pts[0][0], z: pts[0][2], facing: Math.atan2(first[0] - pts[0][0], first[2] - pts[0][2]) });
        const rows = [];
        let k = 1, t = 0, crossed = null;
        const stride = W.stride || 5, frames = W.seconds * 60;
        for (let f = 0; f < frames; f += stride) {
          if (G.map !== map) { crossed = G.map.id; break; }
          const q = pts[Math.min(k, pts.length - 1)];
          const dx = q[0] - p.pos.x, dz = q[2] - p.pos.z, d = Math.hypot(dx, dz);
          if (d < 1.5 && k < pts.length - 1) k++;
          else if (d < 0.8 && k >= pts.length - 1 && !W.to) break;
          G.camYaw = G.camYawTarget = Math.atan2(dx, dz) + Math.PI;
          g.step(stride, { moveY: 1 });
          t += stride;
          if (t % 60 < stride) rows.push({ t: +(t / 60).toFixed(1), k, x: +p.pos.x.toFixed(1), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(1) });
          if (G.mode === 'loading') { for (let i = 0; i < 600 && G.mode === 'loading'; i++) await new Promise((res) => setTimeout(res, 100)); crossed = G.map.id; break; }
        }
        p = G.player;
        const last = pts[pts.length - 1];
        const off = Math.hypot(last[0] - p.pos.x, last[2] - p.pos.z);
        g.renderOnly();
        return { walk: W.name, map: G.map.id, crossed, off: +off.toFixed(1), at: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], rows, picture: g.renderer.domElement.toDataURL('image/jpeg', 0.88) };
      }, { W, pts });
      const ok = W.to ? r.map === W.to : r.off < 3;
      console.log(JSON.stringify({ walk: r.walk, ok, map: r.map, crossed: r.crossed, off: r.off, at: r.at }));
      for (const row of r.rows) console.log('  ' + JSON.stringify(row));
      fs.writeFileSync(path.join(outDir, `walk-${W.name}.jpg`), Buffer.from(r.picture.split(',')[1], 'base64'));
    }
  }
  if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 20).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
