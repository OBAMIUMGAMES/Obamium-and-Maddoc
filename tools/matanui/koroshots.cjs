// MATA NUI - a village in the built game (dist/, headless Chromium + SwiftShader): pictures of it from set places,
// and a walk through it on the game's own controls.
//
//   node tools/matanui/koroshots.cjs <out-dir> [--site=ta_koro] [--size=1280x720] [--only=name,...] [--walk] [--fighter=toaku]
//
// Places are given in the site's own frame, so that a village moved or resized by the pipeline is still found:
// metres `out` from its middle along its way out (toward its gate and bridge), `side` across that, `up` above its
// ground. Prints one JSON line per picture (what is drawn, at which level of detail, how many triangles) and, with
// --walk, where the fighter was every half second - observations only.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

// per site: its pictures. `player`: where the fighter stands [out, side] and what he looks at [out, side];
// `eye` / `target`: the camera [out, side, up] (absent: the game's own chase camera); `figures`: also Dreadnought
// and the villager-sized robot beside him; `far`: metres to which the haze is pushed back for the picture.
const SITES = {
  ta_koro: {
    shots: [
      { name: 'approach-from-the-shore', player: [172, 0], look: [80, 0], eye: [190, -9, 8], target: [70, 2, 10] },
      { name: 'on-the-bridge', player: [128, 0], look: [70, 0] },
      { name: 'at-the-gate', player: [86, 0], look: [60, 0], eye: [101, 6.5, 4.2], target: [72, -1, 9.5], figures: true },
      { name: 'in-the-gateway', player: [74, 0], look: [40, 0] },
      { name: 'the-court', player: [6, 2], look: [40, 14], eye: [30, 10, 6.5], target: [-26, -8, 4], figures: true },
      { name: 'a-dwelling-in-the-wall', piece: 'koro_ta/wall_b', eye: [0, -17, 4.2], target: [0, 0, 4.5], figures: true },
      { name: 'huts', piece: 'koro_ta/hut_b', eye: [9, -15, 3.6], target: [0, 0, 2.6], figures: true },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [185, -150, 150], target: [20, 0, 0], far: 20000 },
      { name: 'from-the-lake-rim', player: [150, 0], look: [80, 0], eye: [150, 150, 26], target: [10, 0, 6], far: 20000 },
      { name: 'from-600-m', player: [150, 0], look: [80, 0], eyeAway: 600, up: 60, far: 30000 },
      { name: 'from-1600-m', player: [150, 0], look: [80, 0], eyeAway: 1600, up: 160, far: 60000, lens: 28 },
    ],
    // the walk: from outside the bridge head, straight in until the court; then into the wall; then off the bridge's side
    walk: { from: [182, 0], until: 12, wall: [0, 1], bridge: [112, 0] },
  },
};

(async () => {
  const args = process.argv.slice(2), flags = {};
  const pos = args.filter((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; return !m; });
  const outDir = pos[0];
  if (!outDir) { console.error('usage: node tools/matanui/koroshots.cjs <out-dir> [--site=ta_koro] [--size=WxH] [--only=name,...] [--walk] [--fighter=toaku]'); process.exit(2); }
  const siteId = flags.site || 'ta_koro', plan = SITES[siteId];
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

  // the site's frame in the page: its middle, its way out, helpers
  await page.evaluate((id) => {
    const g = window.__game, map = g.G.map, meta = map.world.meta;
    const s = meta.structures.sites.find((q) => q.id === id), c = s.at;
    const deck = (s.decks || [])[0];
    let out = [0, -1];
    if (deck) { const a = deck.points[0], b = deck.points[deck.points.length - 1], l = Math.hypot(b.x - a.x, b.z - a.z); out = [(b.x - a.x) / l, (b.z - a.z) / l]; }
    const side = [-out[1], out[0]];
    const y0 = map.ground.terrain(c[0], c[1]);
    window.__koro = {
      site: s, c, out, side, y0,
      at: (o, d) => [c[0] + out[0] * o + side[0] * d, c[1] + out[1] * o + side[1] * d],
      frame: (x, z) => [(x - c[0]) * out[0] + (z - c[1]) * out[1], (x - c[0]) * side[0] + (z - c[1]) * side[1]],
    };
    document.getElementById('hud').style.display = 'none';
  }, siteId);

  for (const shot of plan.shots) {
    if (flags.walk && !only) break;                                // (--walk alone: the walk only; with --only: those pictures, then the walk)
    if (only && !only.includes(shot.name)) continue;
    const info = await page.evaluate((s) => {
      const g = window.__game, G = g.G, map = G.map, K = window.__koro, T = g.THREE;
      g.stage.clear();
      let base = s.player ? K.at(s.player[0], s.player[1]) : null, yaw = 0, frameAt = [0, 0, 0];
      if (s.piece) {
        // in front of the first piece of that kind: the picture's frame is the piece's own (its -z is its front)
        const p = K.site.pieces.find((q) => q.m === s.piece);
        yaw = p.yaw;
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        const local = (lx, lz) => [p.x + lx * c + lz * sn, p.z - lx * sn + lz * c];
        base = local(-3.5, -11);
        frameAt = (lx, ly, lz) => { const q = local(lx, lz); return [q[0], p.y + ly, q[1]]; };
      }
      const look = s.look ? K.at(s.look[0], s.look[1]) : s.piece ? [K.site.pieces.find((q) => q.m === s.piece).x, K.site.pieces.find((q) => q.m === s.piece).z] : K.c;
      const facing = Math.atan2(look[0] - base[0], look[1] - base[1]);
      g.travel({ x: base[0], z: base[1], facing });
      const p = G.player;
      const out = { name: s.name, player: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], frame: K.frame(p.pos.x, p.pos.z).map((v) => +v.toFixed(1)) };
      if (s.figures) {
        const fx = Math.cos(facing), fz = -Math.sin(facing);                 // to his right
        g.stage.figure('dreadnought', p.pos.x - fx * 5.0, p.pos.z - fz * 5.0, facing);
        g.stage.figure('tonua', p.pos.x + fx * 3.6, p.pos.z + fz * 3.6, facing);
      }
      for (let i = 0; i < 24; i++) g.step(1);
      const c = g.camera;
      if (s.lens) { c.fov = s.lens; c.updateProjectionMatrix(); }
      if (s.eyeAway) {
        // from far off, on the side its way out leaves by, a little to one side
        const e = K.at(s.eyeAway * 0.94, s.eyeAway * 0.34);
        c.position.set(e[0], Math.max(map.ground.terrain(e[0], e[1]) + 12, K.y0 + s.up), e[1]);
        c.lookAt(K.c[0], K.y0 + 8, K.c[1]);
      } else if (s.eye) {
        if (s.piece) { const e = frameAt(s.eye[0], s.eye[2], s.eye[1]), t = frameAt(s.target[0], s.target[2], s.target[1]); c.position.set(e[0], e[1], e[2]); c.lookAt(t[0], t[1], t[2]); } else {
          const e = K.at(s.eye[0], s.eye[1]), t = K.at(s.target[0], s.target[1]);
          c.position.set(e[0], K.y0 + s.eye[2], e[1]); c.lookAt(t[0], K.y0 + s.target[2], t[1]);
        }
      }
      if (s.eye || s.eyeAway) map.update(0, { x: c.position.x, y: p.pos.y, z: c.position.z }, true);
      if (s.far) map.atmosphere.fog.far = s.far;
      g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
      const st = map.structures;
      out.camera = [+c.position.x.toFixed(1), +c.position.y.toFixed(1), +c.position.z.toFixed(1)];
      out.away = +Math.hypot(c.position.x - K.c[0], c.position.z - K.c[1]).toFixed(0);
      out.structures = { ...st.stats, levels: st.sites.map((q) => q.level) };
      out.frameStats = g.renderStats();
      return out;
    }, shot);
    await page.screenshot({ path: path.join(outDir, `${siteId}-${shot.name}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
    console.log(JSON.stringify(info));
  }

  if (flags.walk && plan.walk) {
    const walk = async (label, from, look, seconds, stopInside) => {
      const trace = await page.evaluate(({ from, look, seconds, stopInside }) => {
        const g = window.__game, G = g.G, map = G.map, K = window.__koro, p = G.player;
        g.stage.clear();
        const a = K.at(from[0], from[1]), b = K.at(look[0], look[1]);
        g.travel({ x: a[0], z: a[1], facing: Math.atan2(b[0] - a[0], b[1] - a[1]) });
        const rows = [], radius = p.radius || (p.cfg && p.cfg.radius) || 0;
        const row = (t) => {
          const f = K.frame(p.pos.x, p.pos.z), fl = map.fluidKind(p.pos);
          rows.push({ t: +t.toFixed(1), out: +f[0].toFixed(1), side: +f[1].toFixed(1), y: +p.pos.y.toFixed(2), terrain: +map.ground.terrain(p.pos.x, p.pos.z).toFixed(2), fluid: fl, hp: Math.round(p.health ?? p.hp ?? -1) });
        };
        row(0);
        for (let i = 1; i <= seconds * 2; i++) {
          g.step(30, { moveY: 1 });
          row(i / 2);
          if (stopInside !== null && K.frame(p.pos.x, p.pos.z)[0] < stopInside) break;
        }
        return { radius, rows };
      }, { from, look, seconds, stopInside });
      console.log(JSON.stringify({ walk: label, radius: trace.radius, steps: trace.rows.length }));
      for (const r of trace.rows) console.log('  ' + JSON.stringify(r));
      return trace.rows;
    };
    const W = plan.walk;
    await walk('from the shore through the gate into the court', W.from, [0, 0], 60, W.until);
    await page.screenshot({ path: path.join(outDir, `${siteId}-walk-arrived.jpg`), type: 'jpeg', quality: 88, timeout: 240000 });
    await walk('from the court straight at the wall', [0, 0], [W.wall[0] * 400, W.wall[1] * 400], 40, null);
    await page.screenshot({ path: path.join(outDir, `${siteId}-walk-at-the-wall.jpg`), type: 'jpeg', quality: 88, timeout: 240000 });
    await walk('on the bridge, straight at its side', W.bridge, [W.bridge[0], 400], 8, null);
    await page.screenshot({ path: path.join(outDir, `${siteId}-walk-bridge-side.jpg`), type: 'jpeg', quality: 88, timeout: 240000 });
  }
  if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 20).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
