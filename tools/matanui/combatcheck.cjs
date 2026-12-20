// MATA NUI - every fighter's moves and cinematic ultimate, on the island and under it, in the built game
// (headless Chromium, the game's own harness; no gameplay session). For each fighter at each place:
//
//   moves      punch, kick, grab, jump, dodge, special (and Toaku's ENERGY OVERFLOW) against Bohrok that stand
//              still: what the fighter did, what the enemies lost, how far they were knocked
//   ultimate   the cinematic ultimate from its start to its end, sampled every few frames: whether the camera
//              was under the ground, in rock, in something built or over a cave's roof
//   after      what the island is afterwards against what it was before: the mode, what is drawn, the lights,
//              the fog, the solid things and floors of the ground rules, the scene's own objects
//
//   node tools/matanui/combatcheck.cjs [--fighters=toaku,tahu,dreadnought] [--places=beach,temple,plaza,tunnel] [--size=480x270] [--shots=dir]
//
// Observations, one block per run; a line beginning PROBLEM where something is wrong. Exit 1 if any.
//
// Since 0.26.4 the check holds the island's clock (its day runs by itself since 0.26.0), puts the enemies down before
// him as he stood at the start of the run, and lets a frame pass before the first press (the fight's HUD and keys
// come up once an enemy is within 24 m, since 0.25.0): see the notes at `face0`, `fresh` and `map.day.pause`.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const flags = {};
  for (const a of process.argv.slice(2)) { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; }
  const fighters = (flags.fighters || 'toaku,tahu,dreadnought').split(',');
  const places = (flags.places || 'beach,temple').split(',');   // (plaza, tunnel: the old in-world Onu-Koro, gone since 0.38.0)
  const [w, h] = (flags.size || '480x270').split('x').map(Number);
  if (flags.shots) fs.mkdirSync(flags.shots, { recursive: true });
  const dist = path.resolve(__dirname, '../../dist');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e.stack || e).slice(0, 600)));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  let problems = 0;
  const problem = (text) => { problems++; console.log('PROBLEM ' + text); };

  for (const fighter of fighters) {
    for (const place of places) {
      const entered = await page.evaluate(async (f) => { const g = window.__game; g.manual = true; return g.enterWorld(f, 'ta_beach'); }, fighter);
      if (!entered) { problem(`${fighter}: the island could not be entered`); continue; }
      const seen = errors.length;
      const r = await page.evaluate(({ place }) => {
        const g = window.__game, G = g.G, map = G.map, meta = map.world.meta, ground = map.ground, p = G.player;
        const site = (id) => meta.structures.sites.find((q) => q.id === id);
        const onu = site('onu_koro'), gate = site('onu_gate'), kini = site('kini_nui');
        const at = {
          beach: () => null,                                                             // where the island is entered: open sand
          temple: () => ({ x: kini.at[0], z: kini.at[1], y: 80, facing: 0 }),            // on Kini-Nui's platform, between its pillars
          plaza: () => ({ x: onu.at[0] + 2, z: onu.at[1] + 14, y: onu.floor + 0.1, facing: 1.2 }),
          tunnel: () => ({ x: gate.at[0] - 60, z: gate.at[1], y: onu.floor + 0.1, facing: -Math.PI / 2 }),
        }[place]();
        // (the island's day runs by itself since 0.26.0, an hour every two minutes: the clock is held for the check, so
        // "afterwards" sets the light against the light at the same hour - what a move or an ultimate left behind)
        if (map.day) map.day.pause(true);
        if (at) g.travel(at);
        for (let i = 0; i < 12; i++) g.step(10);
        const face0 = p.facing;
        const out = { place, start: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], cave: (ground.caveAt(p.pos.x, p.pos.z, p.pos.y) || {}).id || null, hour: map.day ? +map.day.hour.toFixed(2) : null, moves: {}, notes: [] };

        // ---- what the island is ----
        const snap = () => ({
          mode: G.mode, mapDrawn: map.group.visible, ground: map.tiles.group.visible, water: map.water.group.visible, sky: map.atmosphere.sky.visible,
          sceneObjects: g.scene.children.length, fogFar: Math.round(map.atmosphere.fog.far), sun: +map.atmosphere.sun.intensity.toFixed(3), ambient: +map.atmosphere.hemi.intensity.toFixed(3),
          dark: +map.atmosphere.dark.toFixed(2), solids: ground.obstacles.length, floors: ground.decks.length, sitesDrawn: map.structures.stats.drawn, siteTriangles: map.structures.stats.triangles,
          alive: p.alive, where: [Math.round(p.pos.x), Math.round(p.pos.z)],
        });
        // ---- where the camera is: null when it is in the open, else what it is in ----
        const camIn = () => {
          if (g.ultimates.view && g.ultimates.view()) return null;                       // (a scene of its own: the planet)
          const c = g.camera.position, k = ground.caveAt(c.x, c.z, p.pos.y + 0.3) || ground.caveAt(c.x, c.z, c.y - 0.5);
          const inCave = !!ground.caveAt(p.pos.x, p.pos.z, p.pos.y);
          if (k) { const top = ground.height(c.x, c.z, p.pos.y + 0.3); return c.y > top + k.roof ? 'over the cave roof' : c.y < top + 0.05 ? 'under the cave floor' : null; }
          if (inCave) return ground.terrain(c.x, c.z) > c.y ? 'in rock' : null;
          if (c.y < ground.terrain(c.x, c.z) + 0.05) return 'under the ground';
          return ground.obstacleTop(c.x, c.z, c.y) > c.y ? 'in something built' : null;
        };

        // ---- enemies that stand still, before him ----
        // (before him as he stood at the start of the run, `face0`, and he is turned back to it: a dodge turns him, and
        // in the tunnel it turned him to its wall - the enemies after it were put down beyond the wall, on the island's
        // surface 37 to 41 m over him, out of the fight)
        const put = (kind, a, d) => {
          g.spawnBohrok(kind);
          const e = G.enemies[G.enemies.length - 1];
          if (!e) return null;
          const ang = face0 + a, x = p.pos.x + Math.sin(ang) * d, z = p.pos.z + Math.cos(ang) * d, y = map.groundHeight(x, z, p.pos.y);
          e.pos.set(x, y, z); e.groundY = y; e.spawnY = y; e.facing = Math.atan2(p.pos.x - x, p.pos.z - z);
          e.passive = true; e.targetable = true; if (e.setState) e.setState('idle'); e.sync();
          return e;
        };
        const hpOf = (e) => (e.health ?? e.hp ?? 0);
        // (then one frame, for the fight to begin: since the traversal (0.25.0) the fight's HUD and keys are his once an
        // enemy is within 24 m, and while he explores they are ignored (docs/TRAVERSAL_SYSTEM.md, "The two HUDs"). In
        // play enemies come that near before he can reach them; here they appear 3.2 m from him at once, and a press
        // in that same frame was dropped - the first punch, and an ultimate after the fight's HUD had gone)
        const fresh = () => {
          for (const e of G.enemies) { e.alive = false; e.removed = true; if (e.root && e.root.parent) e.root.parent.remove(e.root); }
          G.enemies.length = 0;
          p.facing = face0;
          const es = [put('lehvak', 0, 3.2), put('tahnok', 0.5, 4.4), put('gahlok', -0.5, 4.4)].filter(Boolean);
          const off = es.filter((e) => Math.abs(e.pos.y - p.pos.y) > 2).length;
          if (off) out.notes.push(`${off} of the enemies put down more than 2 m above or below his feet`);
          g.step(1);
          return es;
        };
        const clip = {};
        const run = (frames, inp) => { g.step(1, inp); for (let i = 1; i < frames; i += 6) { g.step(6); const c = camIn(); if (c) clip[c] = (clip[c] || 0) + 1; } };
        const move = (name, inp, frames, prep) => {
          const es = fresh();
          if (prep) prep();
          const hp0 = es.map(hpOf), at0 = es.map((e) => [e.pos.x, e.pos.z]), y0 = p.pos.y, states = new Set();
          let top = 0, far = 0;
          g.step(1, inp);
          for (let i = 1; i < frames; i += 3) {
            g.step(3, inp.punchHeld ? { punchHeld: i < 12 } : {});
            states.add(p.state); top = Math.max(top, p.pos.y - y0);
            es.forEach((e, k) => { far = Math.max(far, Math.hypot(e.pos.x - at0[k][0], e.pos.z - at0[k][1])); });
            const c = camIn(); if (c) clip[c] = (clip[c] || 0) + 1;
          }
          const lost = es.reduce((s, e, k) => s + Math.max(0, hp0[k] - Math.max(0, hpOf(e))), 0);
          out.moves[name] = { states: [...states].slice(0, 6).join('>'), enemiesLost: Math.round(lost), knocked: +far.toFixed(1), rose: +top.toFixed(2), ok: Number.isFinite(p.pos.x + p.pos.y + p.pos.z) };
          for (let i = 0; i < 4; i++) g.step(10);
        };
        const before = snap();
        const cfg = p.cfg;
        move('punch', { punch: true }, 45);
        move('punch x3', { punch: true }, 30, () => { g.step(1, { punch: true }); g.step(14); g.step(1, { punch: true }); g.step(14); });
        move('kick', { kick: true }, 70);
        move('grab', { grab: true }, 190);
        move('jump', { jump: true }, 80);
        move('dodge', { dodge: true, moveX: 1 }, 60);
        if (p.overflow !== undefined) move('energy overflow', { overflow: true }, 200, () => { p.overflow = cfg.overflow.max; });
        const meterMax = cfg.special ? cfg.special.meterMax : cfg.rage ? cfg.rage.max : 0;
        // ---- the special: for Super Tahu it is his cinematic ultimate; Toaku has one of his own ----
        const cinematic = (name, start) => {
          const es = fresh();
          const hp0 = es.map(hpOf);
          start();
          let frames = 0, ran = false, shots = 0, views = 0;
          const bad = {};
          while (frames < 60 * 70) {
            g.step(4); frames += 4;
            const on = g.ultimates.running;
            if (on) { ran = true; shots++; if (g.ultimates.view && g.ultimates.view()) views++; const c = camIn(); if (c) bad[c] = (bad[c] || 0) + 1; }
            if (ran && !on) break;
            if (!ran && frames > 240) break;
          }
          const lost = es.reduce((s, e, k) => s + Math.max(0, hp0[k] - Math.max(0, hpOf(e))), 0);
          out.moves[name] = { cinematic: ran, seconds: +(frames / 60).toFixed(1), samples: shots, inItsOwnScene: views, cameraIn: bad, enemiesLost: Math.round(lost), modeAfter: G.mode, state: p.state };
          return ran;
        };
        if (cfg.galaxy) {
          move('special', { special: true }, 240, () => { p.meter = meterMax; });
          cinematic('ultimate', () => { p.ultCharge = cfg.galaxy.max; g.step(1, { ultimate: true }); });
        } else if (cfg.special && cfg.special.ultimate) {
          cinematic('ultimate (special)', () => { p.meter = meterMax; g.step(1, { special: true }); });
        } else {
          move('special', { special: true }, 300, () => { p.meter = meterMax; });
        }
        out.camera = clip;
        // ---- afterwards ----
        const modeAfter = G.mode;
        if (G.mode === 'playing') { for (const e of G.enemies) { e.alive = false; e.removed = true; if (e.root && e.root.parent) e.root.parent.remove(e.root); } G.enemies.length = 0; for (let i = 0; i < 40; i++) g.step(10); }
        out.before = before; out.after = snap(); out.modeAfter = modeAfter;
        out.end = [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)];
        out.standing = Math.abs(p.pos.y - ground.height(p.pos.x, p.pos.z, p.pos.y)) < 0.4;
        return out;
      }, { place });
      // ---- the verdict ----
      console.log(`== ${fighter} at ${place}: starts ${JSON.stringify(r.start)}${r.cave ? ' in ' + r.cave : ''}${r.hour !== null ? `, the island's clock held at ${r.hour} h` : ''}`);
      for (const [name, m] of Object.entries(r.moves)) console.log(`   ${name.padEnd(18)} ${JSON.stringify(m)}`);
      for (const n of [...new Set(r.notes)]) console.log(`   note: ${n}`);
      console.log(`   camera during the moves: ${Object.keys(r.camera).length ? JSON.stringify(r.camera) : 'never in anything'}`);
      const diff = Object.keys(r.before).filter((k) => JSON.stringify(r.before[k]) !== JSON.stringify(r.after[k]) && k !== 'where');
      console.log(`   the island afterwards: ${diff.length ? diff.map((k) => `${k} ${JSON.stringify(r.before[k])} -> ${JSON.stringify(r.after[k])}`).join('; ') : 'as it was'}; he ends at ${JSON.stringify(r.end)}, ${r.standing ? 'standing on the ground' : 'NOT on the ground'}`);
      const tag = `${fighter} at ${place}`;
      for (const [name, m] of Object.entries(r.moves)) {
        if (m.ok === false) problem(`${tag}: ${name} left him at a place that is no number`);
        if (m.cameraIn && Object.keys(m.cameraIn).length) problem(`${tag}: ${name}: the camera was ${JSON.stringify(m.cameraIn)} of ${m.samples} samples`);
        if (name.startsWith('ultimate') && !m.cinematic) problem(`${tag}: ${name} did not start`);
      }
      if (Object.keys(r.camera).length) problem(`${tag}: in the moves the camera was ${JSON.stringify(r.camera)}`);
      if (r.moves.punch && r.moves.punch.enemiesLost <= 0) problem(`${tag}: a punch took nothing from an enemy 3.2 m before him`);
      // (`solids` grows as trees come into reach, and under the ground the ambient light is the lamps' at the place he ends: reported, not judged)
      // (an ultimate that ends the session by design - Super Tahu's destroys the planet and shows his victory - is said, not judged:
      // the next entry into the island is the proof that nothing of it was lost, and every run here begins with one)
      const ended = r.modeAfter === 'over';
      if (ended) console.log('   his ultimate ended the session (the victory screen): the island is entered afresh by the next run');
      for (const k of ended ? ['mapDrawn', 'floors', 'alive'] : ['mode', 'mapDrawn', 'ground', 'water', 'sky', 'floors', 'alive', 'sceneObjects']) if (JSON.stringify(r.before[k]) !== JSON.stringify(r.after[k])) problem(`${tag}: afterwards ${k} is ${JSON.stringify(r.after[k])}, was ${JSON.stringify(r.before[k])}`);
      for (const k of r.cave ? ['fogFar', 'sun', 'dark'] : ['fogFar', 'sun', 'ambient', 'dark']) if (Math.abs(r.before[k] - r.after[k]) > Math.max(0.06, Math.abs(r.before[k]) * 0.06)) problem(`${tag}: afterwards ${k} is ${r.after[k]}, was ${r.before[k]}`);
      if (!r.standing) problem(`${tag}: he does not end on the ground`);
      for (const e of errors.slice(seen)) problem(`${tag}: ${e}`);
      if (flags.shots) await page.screenshot({ path: path.join(flags.shots, `${fighter}-${place}-after.jpg`), type: 'jpeg', quality: 85, timeout: 240000 }).catch((e) => console.log('   (no picture: ' + String(e).slice(0, 80) + ')'));
    }
  }
  console.log(problems ? `${problems} problem(s)` : 'no problems');
  await browser.close();
  process.exit(problems ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
