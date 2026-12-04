// MATA NUI - the fighters walk the places the device testers named (post-alpha fixes, item 3: invisible walls at
// Ga-Koro's lily pads and walkways, on the bridge into Ta-Koro, on Le-Koro's platforms and bridges), in the built
// game, with the developer collision view on (world/collisionView.js).
//
//   node tools/matanui/walkshots.cjs [--fighters=toaku,tahu,dreadnought] [--shots=dir] [--size=1170x540] [--dist=dist]
//                                    [--only=shots]
//
// For each fighter, with the game's own input and chase camera (headless Chromium, software rendering):
//   walks     straight from one floor to the next along a walkway or bridge: how far it got of the way, where it
//             stopped, whether it stayed on the floor (feet within 0.4 m of the floor's height all the way)
//   edges     from near a floor's edge straight at it (a walkway's side, a pad's rim where a walkway leaves it, a
//             bridge's railing): where it stopped, how far the floor the ground rules hold goes on ahead of its
//             middle (about nothing when it stands at the floor's own end, more when something solid held it
//             short), and why the next step is refused (ground.whyBarred). That floor against what is drawn is
//             the audit's to measure (tools/matanui/collisionaudit.mjs); the pictures show the two together.
// One line of JSON per walk and per edge; --shots: a picture at each named place with the collision view on
// (--only=shots: the pictures alone, no walks).
// Observations: it prints and judges nothing (tests/integration/world/collision.spec.mjs judges the island).
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

// the walks: [from x, z], [to x, z], the floor's height (m), what it is
const WALKS = [
  { name: 'ga-koro great pad to pad 1 (walkway 0-1)', from: [473.6, -669.0], to: [472.23, -624.9], y: 0.6 },
  { name: 'ga-koro great pad to pad 6 (walkway 0-6)', from: [473.6, -669.0], to: [508.84, -645.06], y: 0.6 },
  { name: 'ga-koro pad 1 to pad 11 (walkway 1-11)', from: [472.23, -624.9], to: [505.54, -596.94], y: 0.6 },
  { name: 'ta-koro bridge, outer end to the gate', from: [894.84, -37.78], to: [876.07, 35.04], y: 14.05 },
  { name: 'le-koro landing to the plaza (walk from the ramp)', from: [-250.38, 1050.45], to: [-213.1, 1041.9], y: 28.69 },
  { name: 'le-koro plaza to deck 3 (bridge 3)', from: [-213.1, 1041.9], to: [-170.12, 1040.7], y: 28.69 },
  { name: 'le-koro plaza to deck 1 (bridge 1)', from: [-213.1, 1041.9], to: [-234.06, 1007.83], y: 28.69 },
];
// the edges: from [x, z] heading (rad, 0 = +z) on a floor at y
const EDGES = [
  { name: 'ga-koro walkway 0-6 where it leaves the great pad (a corner the audit found)', from: [487.5, -657.5], heading: Math.atan2(0.38, 0.92), y: 0.6 },
  { name: 'ga-koro walkway 0-1, its west side mid-way', from: [472.9, -646.0], heading: -Math.PI / 2, y: 0.6 },
  { name: 'ga-koro walkway 0-1, its east side mid-way', from: [472.9, -646.0], heading: Math.PI / 2, y: 0.6 },
  { name: 'ta-koro bridge, its west railing mid-way', from: [885.45, -1.37], heading: Math.atan2(-0.968, -0.25), y: 14.05 },
  { name: 'ta-koro bridge, its east railing mid-way', from: [885.45, -1.37], heading: Math.atan2(0.968, 0.25), y: 14.05 },
  { name: 'le-koro bridge 3, its north side', from: [-186.1, 1041.15], heading: Math.PI, y: 28.69 },
];
// the pictures: a fighter's place and the camera's bearing (the camera looks along `look`)
const SHOTS = [
  { name: 'ga-koro-walkway-junction', at: [486.0, -660.0], y: 0.6, look: 0.75 },
  { name: 'ta-koro-bridge', at: [889.0, -15.5], y: 14.05, look: Math.atan2(-0.25, 0.968) },
  { name: 'le-koro-bridge', at: [-200.0, 1041.3], y: 28.69, look: Math.PI / 2 },
];

(async () => {
  const flags = {};
  for (const a of process.argv.slice(2)) { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; }
  const fighters = (flags.fighters || 'toaku,tahu,dreadnought').split(',');
  const [w, h] = (flags.size || '1170x540').split('x').map(Number);
  if (flags.shots) fs.mkdirSync(flags.shots, { recursive: true });
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e.stack || e).slice(0, 600)));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  console.log(JSON.stringify({ build: dist, size: `${w}x${h}`, fighters }));

  for (const who of fighters) {
    const ok = await page.evaluate(async (who) => { const g = window.__game; g.manual = true; return g.enterWorld(who, 'ta_beach'); }, who);
    if (!ok) { console.log(JSON.stringify({ fighter: who, entered: false })); continue; }
    const radius = await page.evaluate(() => window.__game.G.player.radius ?? null);

    // a walk: put the fighter at `from` facing `to`, hold the stick forward, keep the camera behind him
    const walk = (spec) => page.evaluate(({ spec, tmax }) => {
      const g = window.__game, G = g.G, p = G.player, map = G.map, ground = map.ground;
      const [fx, fz] = spec.from, [tx, tz] = spec.to || [fx + Math.sin(spec.heading) * 60, fz + Math.cos(spec.heading) * 60];
      const heading = Math.atan2(tx - fx, tz - fz), len = Math.hypot(tx - fx, tz - fz);
      if (!g.travel({ x: fx, z: fz, y: spec.y + 0.1, facing: heading })) return { placed: false };
      g.step(2);
      let off = 0, t = 0, still = 0, last = [p.pos.x, p.pos.z];
      const x0 = p.pos.x, z0 = p.pos.z;
      for (; t < tmax; t += 4) {
        G.camYaw = G.camYawTarget = heading + Math.PI;           // (the stick's forward stays the walk's way)
        g.step(4, { moveY: 1 });
        off = Math.max(off, Math.abs(p.pos.y - spec.y));
        const along = (p.pos.x - x0) * Math.sin(heading) + (p.pos.z - z0) * Math.cos(heading);
        if (spec.to && along >= len - 0.5) break;
        const moved = Math.hypot(p.pos.x - last[0], p.pos.z - last[1]); last = [p.pos.x, p.pos.z];
        still = moved < 0.02 ? still + 1 : 0;
        if (still >= 8) break;                                      // (it has stopped: 32 frames without moving)
      }
      g.step(10);
      const along = (p.pos.x - x0) * Math.sin(heading) + (p.pos.z - z0) * Math.cos(heading);
      const out = { placed: true, frames: t, walked: +along.toFixed(2), of: spec.to ? +len.toFixed(2) : null, at: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], feetOffFloorMax: +off.toFixed(2) };
      if (!spec.to) {
        // where it stopped against the floor's end: the floor the ground rules hold goes on how far ahead of its middle,
        // and the drawn floor (what is under a point stepped ahead, by the ground's own deck test at the deck's top)?
        let rules = 0;
        for (let d = 0; d < 6; d += 0.02) { const qx = p.pos.x + Math.sin(heading) * d, qz = p.pos.z + Math.cos(heading) * d; if (Math.abs(ground.height(qx, qz, p.pos.y) - p.pos.y) > 0.3) break; rules = d; }
        out.floorAheadOfItsMiddle = +rules.toFixed(2);
        const why = ground.whyBarred ? ground.whyBarred(p.pos.x, p.pos.z, p.pos.x + Math.sin(heading) * 0.25, p.pos.z + Math.cos(heading) * 0.25, p.pos.y) : null;
        out.nextStepRefusedBecause = why;
      }
      return out;
    }, { spec, tmax: spec.to ? 1200 : 400 });

    if (flags.only !== 'shots') {
      for (const s of WALKS) console.log(JSON.stringify({ fighter: who, radius, walk: s.name, ...(await walk(s)) }));
      for (const s of EDGES) console.log(JSON.stringify({ fighter: who, radius, edge: s.name, ...(await walk(s)) }));
    }

    if (flags.shots) {
      for (const s of SHOTS) {
        const r = await page.evaluate(({ s }) => {
          const g = window.__game, G = g.G, p = G.player;
          if (!g.travel({ x: s.at[0], z: s.at[1], y: s.y + 0.1, facing: s.look })) return false;
          document.getElementById('hud').style.display = 'none';
          g.collisionView.set(true);
          for (let i = 0; i < 20; i++) { G.camYaw = G.camYawTarget = s.look + Math.PI; g.step(3); }
          g.renderOnly ? g.renderOnly() : g.step(1);
          return { segments: g.collisionView.segments };
        }, { s });
        await page.screenshot({ path: path.join(flags.shots, `${who}-${s.name}.jpg`), type: 'jpeg', quality: 88, timeout: 240000 }).catch((e) => errors.push(String(e)));
        console.log(JSON.stringify({ fighter: who, shot: s.name, ...r }));
        await page.evaluate(() => { window.__game.collisionView.set(false); document.getElementById('hud').style.display = ''; });
      }
    }
  }
  if (errors.length) console.log(JSON.stringify({ errors: errors.slice(0, 10) }));
  await browser.close();
})();
