// MATA NUI - Onu-Koro from set places, in the built game (headless Chromium), and a walk in from the canyon on
// the game's own controls. The surface villages have koroshots.cjs; a cave is placed by other things (a floor
// under the ground, a mouth on it), so it has this.
//
//   node tools/matanui/caveshots.cjs <out-dir> [--only=name,...] [--walk] [--size=1280x720] [--fighter=toaku]
//
// A shot's places are metres in the cavern's own frame (x east, z south, from its middle; tools/matanui/kits/
// plan_onu.py), or { gate: [out, side] } from the porch's threshold (out: east, into the canyon). `eye`/`target`
// [x, y, z]: the camera, y over the floor (absent: the game's own camera behind the fighter); `figures`:
// Dreadnought and the villager-sized robot beside him. For each picture it prints what was drawn.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const SHOTS = [
  { name: 'the-way-in-from-tiro-canyon', at: { gate: [24, 3] }, look: { gate: [0, 0] }, figures: true, surface: true },
  { name: 'in-the-porch-looking-out', at: { gate: [-9, 0] }, look: { gate: [30, 0] } },
  { name: 'in-the-tunnel', at: { gate: [-58, 0] }, look: { gate: [-120, 0] } },
  { name: 'coming-into-the-cavern', at: [33, -84], look: [8, -20] },
  { name: 'the-plaza', at: [4, 16], look: [-30, 4], eye: [22, 7.5, 34], target: [-14, 2.5, 2], figures: true },
  { name: 'dwellings-by-the-east-way', at: [56, 9], look: [80, 14], eye: [44, 4.2, 1], target: [72, 2.2, 14], figures: true },
  { name: 'the-turagas-hut-over-the-stream', at: [-3, 60], look: [-2, 86], eye: [10, 5.5, 44], target: [-3, 2.5, 82] },
  { name: 'the-cavern-from-under-its-roof', at: [0, 12], look: [40, 12], eye: [-86, 14.5, -44], target: [30, 0, 30] },
  { name: 'the-great-mine', at: [163, 16], look: [182, 10], eye: [160.5, 6.5, 27], target: [186, -4, 6], figures: true },
  { name: 'on-the-mine-ring-game-camera', at: [176, -9], look: [196, 0] },
  { name: 'the-tunnel-to-the-mine', at: [128, 10], look: [160, 10] },
];

(async () => {
  const args = process.argv.slice(2), flags = {};
  const pos = args.filter((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; return !m; });
  const outDir = pos[0];
  if (!outDir) { console.error('usage: node tools/matanui/caveshots.cjs <out-dir> [--only=name,...] [--walk] [--size=WxH] [--fighter=toaku]'); process.exit(2); }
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
  const entered = await page.evaluate(async (fighter) => { const g = window.__game; g.manual = true; return { ok: await g.enterWorld(fighter, 'ta_beach'), loadMs: g.G.worldLoadMs }; }, flags.fighter || 'toaku');
  console.log(JSON.stringify({ entered }));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }
  await page.evaluate(() => {
    const g = window.__game, meta = g.G.map.world.meta;
    const deep = meta.structures.sites.find((q) => q.id === 'onu_koro'), gate = meta.structures.sites.find((q) => q.id === 'onu_gate');
    window.__cave = {
      deep, gate, floor: deep.floor,
      place: (q) => (Array.isArray(q) ? [deep.at[0] + q[0], deep.at[1] + q[1]] : [gate.at[0] + q.gate[0], gate.at[1] + q.gate[1]]),
    };
    document.getElementById('hud').style.display = 'none';
  });

  for (const shot of SHOTS) {
    if (flags.walk && !only) break;
    if (only && !only.includes(shot.name)) continue;
    const info = await page.evaluate((s) => {
      const g = window.__game, G = g.G, map = G.map, K = window.__cave;
      g.stage.clear();
      const at = K.place(s.at), look = K.place(s.look), facing = Math.atan2(look[0] - at[0], look[1] - at[1]);
      const ok = g.travel({ x: at[0], z: at[1], y: s.surface ? undefined : K.floor + 0.1, facing });
      const p = G.player;
      for (let i = 0; i < 4; i++) g.step(1);
      if (s.figures) {
        const fx = Math.cos(facing), fz = -Math.sin(facing);
        g.stage.figure('dreadnought', p.pos.x - fx * 5.0, p.pos.z - fz * 5.0, facing);
        g.stage.figure('tonua', p.pos.x + fx * 3.6, p.pos.z + fz * 3.6, facing);
      }
      for (let i = 0; i < 150; i++) g.step(1);                         // (the air and the light ease in over a few seconds)
      const c = g.camera;
      if (s.eye) {
        const e = K.place([s.eye[0], s.eye[2]]), t = K.place([s.target[0], s.target[2]]);
        c.position.set(e[0], K.floor + s.eye[1], e[1]);
        c.lookAt(t[0], K.floor + s.target[1], t[1]);
      }
      g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
      const st = map.structures, cave = map.ground.caveAt(p.pos.x, p.pos.z, p.pos.y);
      return {
        name: s.name, ok, player: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], cave: cave ? cave.id : null, dark: +map.atmosphere.dark.toFixed(2),
        surfaceDrawn: map.tiles.group.visible, camera: [+c.position.x.toFixed(1), +c.position.y.toFixed(1), +c.position.z.toFixed(1)],
        structures: { drawn: st.stats.drawn, triangles: st.stats.triangles }, frameStats: g.renderStats(),
      };
    }, shot);
    await page.screenshot({ path: path.join(outDir, `onu_koro-${shot.name}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
    console.log(JSON.stringify(info));
  }

  if (flags.walk) {
    // from the canyon's floor into the porch and down the tunnel, the stick held forward: where he is, what he stands
    // on, how dark it is and whether the surface is still drawn, every half second; then the same back out
    const legs = [
      { label: 'from the canyon into the tunnel', from: { gate: [26, 0] }, look: { gate: [-200, 0] }, seconds: 24, shot: 'walk-into-the-tunnel' },
      { label: 'in the cavern from the door to the plaza', from: [33, -88], look: [4, 6], seconds: 18, shot: 'walk-to-the-plaza' },
      { label: 'in the cavern straight at its wall', from: [0, -40], look: [0, -400], seconds: 12, shot: 'walk-at-the-cavern-wall' },
      { label: 'on the mine ring straight at the shaft', from: [176, -11], look: [182, 10], seconds: 5, shot: 'walk-at-the-shaft' },
      { label: 'from the tunnel back out into the canyon', from: { gate: [-40, 0] }, look: { gate: [200, 0] }, seconds: 12, shot: 'walk-out-into-the-canyon' },
    ];
    for (const leg of legs) {
      const trace = await page.evaluate((L) => {
        const g = window.__game, G = g.G, map = G.map, K = window.__cave;
        g.stage.clear();
        const at = K.place(L.from), look = K.place(L.look), facing = Math.atan2(look[0] - at[0], look[1] - at[1]);
        g.travel({ x: at[0], z: at[1], y: L.from.gate && L.from.gate[0] > 0 ? undefined : K.floor + 0.1, facing });
        const p = G.player, rows = [];
        for (let i = 0; i < 30; i++) g.step(1);
        const cam = () => { const c = g.camera, k = map.ground.caveAt(c.position.x, c.position.z, p.pos.y + 0.3); return { over: k ? +(c.position.y - K.floor).toFixed(1) : null, inRock: !k && map.ground.terrain(c.position.x, c.position.z) > c.position.y + 1 }; };
        for (let t = 0; t <= L.seconds + 1e-6; t += 0.5) {
          const k = map.ground.caveAt(p.pos.x, p.pos.z, p.pos.y), c = cam();
          rows.push({ t: +t.toFixed(1), x: +(p.pos.x - K.gate.at[0]).toFixed(1), z: +(p.pos.z - K.gate.at[1]).toFixed(1), y: +p.pos.y.toFixed(2), on: k ? k.id : 'open ground', dark: +map.atmosphere.dark.toFixed(2),
            surface: map.tiles.group.visible, camOverFloor: c.over, camInRock: c.inRock, hp: Math.round(p.health ?? p.hp ?? -1) });
          if (t < L.seconds) g.step(30, { moveY: 1 });
        }
        g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
        return rows;
      }, leg);
      console.log(JSON.stringify({ walk: leg.label, steps: trace.length }));
      for (const r of trace) console.log('  ' + JSON.stringify(r));
      await page.screenshot({ path: path.join(outDir, `onu_koro-${leg.shot}.jpg`), type: 'jpeg', quality: 88, timeout: 240000 });
    }
  }
  if (problems.length) console.log('PROBLEMS\n' + problems.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
