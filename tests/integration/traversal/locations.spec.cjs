// MATA NUI - the traversal where the island uses it, in the game (docs/TRAVERSAL_SYSTEM.md, "Location checks"), and
// its two HUDs.
//
//   node tests/integration/traversal/locations.spec.cjs [--dist=dist] [--fighter=toaku|tahu|dreadnought]
//                                                       [--size=640x360] [--shots=DIR] [--only=name,...]
//
// Headless Chromium (SwiftShader), the game's own code driven frame by frame (__game.step, 60 frames a second, drawn
// every CHUNK frames). Each place is reached with the traversal's teleport (__game.trav.teleport: the `spots` of
// src/js/traversal/routesData.js). The stick is pushed along a chosen heading (the chase camera turned behind it) and
// the buttons pressed as a player would; the modes he goes through are read from the traversal's own record of them
// (dbg.trail: every mode, also between two drawings).
//
// THE TWO HUDS (at Ta-Wahi's beach, where the journey starts)
//   hud-exploring   exploring: the stick, JUMP, SPRINT, CLIMB, VAULT, the map and pause - no fight buttons, health bar
//                   or portrait; the fight's button sets are inert
//   hud-fight       a Bohrok within `engage` m brings the fight's HUD up at once; health, meters, cooldowns kept as
//                   they were (compared over the frame of the switch)
//   hud-hidden      the set not shown never takes a touch: at each hidden button's place the page hits something
//                   else, both ways round
//   hud-back        with no enemy within `disengage` m the exploration HUD comes back after `exitDelay` s - nothing reset
//   hud-touch       a real touch on the exploration HUD's JUMP jumps (the game's own frame loop and input); touches
//                   where the fight's buttons were reach none of them
// THE PLACES
//   ga-koro-swim    in the deep water between Ga-Koro's pads he swims - no wall - with his hands free
//   ga-koro-dive    running off a pad he dives in by himself, unhurt; swimming back, CLIMB pulls him onto the pad
//   ta-wahi-lava    walking into a lava river burns him by his share (Super Tahu not at all), slows him, raises no
//                   fight; he walks back out on his own
//   ta-koro-moat    dropped into Ta-Koro's moat, having stood on its bank, he is held up near its surface; deep for him
//                   he is put back on that bank (where he last stood safely); shallow for him (Dreadnought) he wades
//                   to the nearest bank - out, or, where it is too steep to climb, put back on that bank
//   ta-koro-bridge  Ta-Koro's bridge carries him over the moat
//   po-wahi-wall    CLIMB is lit before the wall; he climbs it, hangs from its ledge and pulls up onto its top
//   po-wahi-ledge   jumping at the step's ledge, CLIMB in the air catches it; CLIMB again pulls him up onto it
//   po-wahi-vault   VAULT carries him over the box (a jump over for one big enough); the low box is jumped; the tall
//                   one is refused
//   ko-wahi-wall    he climbs the ice wall; walking off its 8 m top he lands hard
//   ko-wahi-slope   the slope too steep to stand on is slid down, never faster than the cap, into a run at the bottom
//   le-wahi-wall    he climbs the mossy wall onto its top
//   le-wahi-vines   the vine ladder takes him up onto a Le-Koro platform
//   onu-koro-ladder a ladder of the mine takes him up to the terrace above - also when he has walked on in under the
//                   leaning ladder up to the wall it rests on (CLIMB still lit there)
// (po-wahi-*, ko-wahi-wall and le-wahi-wall use the old trial courses: the developer's test area, turned on here with
// CONFIG.traversal.network.testCourses before the island loads - never in normal play.)
// THE PERMANENT NETWORK (assets/world/matanui/routes.json; design/mata-nui/env-overhaul/ROUTES.md) - `--only=network`
//   network-route-<id>  a sample of every region's routes (its first, and a two-tier one or an outcrop where it has
//                       one): CLIMB lit before the face; up it (and up the second tier from the resting shelf), onto
//                       the top at its mantle destination's height
//   network-vault-<id>  every region's first vaultable obstacle (and one trunk): VAULT lit walking at it, carried over
//                       it onto the ground beyond - from the side its validation found for this fighter
//   network-lateral     lateral climbing on the widest tall route face: the stick held to the side moves him across
//                       the face (the braced shimmy), at the same height, still climbing; then up onto its top
//   network-debug       the debug view at a route: its climbing volume, anchors and the vault boxes near
//
// Each check prints one line: its name, what should happen, PASS or FAIL, its numbers. With --shots=DIR a picture of
// each place (and of each HUD) is saved there as <fighter>-<check>-<moment>.png. Exit code 1 on any FAIL.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** Frames stepped between two drawings (the trail keeps every mode in between). */
const CHUNK = 6;
/** How close (m) a fighter must stand to the top he climbed to, or the floor a ladder leads to. */
const ON_TOP = 0.35;
/** The modes in which his hands hold on or swim: no weapon in them. */
const HANDS = ['climb', 'hang', 'hangJump', 'ladder', 'swim', 'dive'];
/** The fight's buttons, and the exploration HUD's (index.html). */
const FIGHT_BUTTONS = ['#btn-punch', '#btn-kick', '#btn-grab', '#btn-jump', '#btn-dodge', '#btn-special', '#btn-overflow', '#btn-galaxy', '#btn-lock'];
const EXPLORE_BUTTONS = ['#btn-xjump', '#btn-sprint', '#btn-climb', '#btn-vault'];

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const fighter = flags.fighter || 'toaku';
  if (!FIGHTERS.includes(fighter)) { console.log(`--fighter: one of ${FIGHTERS.join(', ')}`); process.exit(2); }
  const [w, h] = (flags.size || '640x360').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  const shots = flags.shots ? path.resolve(flags.shots) : null;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  // (the old trial courses: the developer's test area, for the po-wahi-*, ko-wahi-wall and le-wahi-wall checks)
  const entered = await page.evaluate(async (f) => { const g = window.__game; g.manual = true; g.CONFIG.traversal.network.testCourses = true; return g.enterWorld(f, 'ta_beach'); }, fighter);
  console.log(JSON.stringify({ build: dist, fighter, size: `${w}x${h}`, entered }));
  if (!entered) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }

  // ---- arrange: the page's helpers ----
  await page.evaluate((CFG) => {
    const g = window.__game, G = g.G;
    const LAVA = 2, HANDS = CFG.HANDS;
    window.__tv = {
      /** To a route spot (routesData.js), its trail cleared; false if there is none. */
      put(id) {
        const ok = g.trav.teleport(id);
        if (G.player.trav) G.player.trav.dbg.trail.length = 0;
        g.step(2);
        return ok;
      },
      /** To (x, z) facing `facing`, standing (journey.travel), its trail cleared. */
      stand(x, z, facing) {
        const ok = g.travel({ x, z, facing });
        if (G.player.trav) { G.player.trav.afterRecover(); G.player.trav.dbg.trail.length = 0; }
        g.step(2);
        return ok;
      },
      /**
       * Step up to `frames` frames with the stick pushed `stick` along heading `aim` (the camera behind it; omitted:
       * as it is) and `side` to the camera's right, the buttons of `press` down on the first frame; stop once `until`
       * (an expression of s, the traversal's state, and p, the player) holds. Returns what was seen on the way.
       */
      run(o) {
        const until = o.until ? new Function('s', 'p', `return (${o.until});`) : null;
        const frames = o.frames || 60, chunk = o.chunk || CFG.CHUNK, p0 = G.player;
        let i = 0, s = g.trav.state;
        const seen = { lowest: s.pos.y, highest: s.pos.y, fastest: 0, hp0: s.hp, minHp: s.hp, inLava: 0, sink: 0, lavaSpeed: 0, weaponOut: false, engaged: false, stopped: false, heat: 0, x0: s.pos.x, z0: s.pos.z };
        while (i < frames) {
          if (o.aim !== undefined) G.camYaw = G.camYawTarget = o.aim + Math.PI;
          const n = Math.min(chunk, frames - i), stick = { moveY: o.stick || 0, moveX: o.side || 0 };
          g.step(n, i === 0 ? { ...stick, ...(o.press || {}) } : stick);
          i += n;
          s = g.trav.state;
          const p = G.player;
          seen.lowest = Math.min(seen.lowest, s.pos.y); seen.highest = Math.max(seen.highest, s.pos.y);
          seen.fastest = Math.max(seen.fastest, Math.hypot(p.vel.x, p.vel.z));
          seen.minHp = Math.min(seen.minHp, s.hp);
          seen.heat = Math.max(seen.heat, s.heat);
          if (s.engaged) seen.engaged = true;
          if (HANDS.includes(s.mode) && s.weaponShown === true) seen.weaponOut = true;
          if (s.fluid.kind === LAVA && s.pos.y <= s.fluid.level + 0.1) {   // (in it: not in the air over it)
            seen.inLava++;
            seen.sink = Math.max(seen.sink, s.fluid.level - s.pos.y);
            seen.depth = Math.max(seen.depth || 0, s.fluid.depth);
            if (s.mode === 'ground') seen.lavaSpeed = Math.max(seen.lavaSpeed, s.speed);
          }
          if (until && until(s, p)) { seen.stopped = true; break; }
        }
        seen.frames = i; seen.state = s; seen.same = G.player === p0;
        return seen;
      },
      /** The traversal's state (with its trail). */
      state() { return g.trav.state; },
      /** A registered feature of the routes: a face, a ladder, a vault box. */
      route(kind, id) { const R = g.trav.routes; const f = R && R[kind].find((q) => q.id === id); return f ? JSON.parse(JSON.stringify(f, (k, v) => (k === 'block' || k === 'ledge' || k === 'face' || k.startsWith('_') ? undefined : v))) : null; },
    };
  }, { CHUNK, HANDS });
  const tv = {
    put: (id) => page.evaluate((id) => window.__tv.put(id), id),
    stand: (x, z, facing) => page.evaluate(([x, z, f]) => window.__tv.stand(x, z, f), [x, z, facing]),
    run: (o) => page.evaluate((o) => window.__tv.run(o), o),
    state: () => page.evaluate(() => window.__tv.state()),
    route: (kind, id) => page.evaluate(([k, i]) => window.__tv.route(k, i), [kind, id]),
  };
  const CFG = await page.evaluate((f) => {
    const C = window.__game.CONFIG, T = C.traversal;
    return { T, prof: { ...T.characters.default, ...T.characters[f] }, height: C[f].height, maxHp: C[f].maxHp, spots: window.__game.trav.spots };
  }, fighter);
  const P = CFG.prof, T = CFG.T;

  const results = [];
  const want = (name) => !only || only.includes(name) || (name.startsWith('network') && only.includes('network'));
  const report = (name, what, pass, numbers) => {
    results.push({ name, pass });
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${what} - ${numbers}`);
  };
  // (a software-rendered frame of the forest can take a while: a generous timeout)
  const shot = async (name, moment) => {
    if (!shots) return;
    // (the cut that hides a put-back fades on the page's clock, not the game's stepped one: let it end first)
    await page.evaluate(() => { const c = document.getElementById('cut'); return c ? Promise.all(c.getAnimations().map((a) => a.finished)) : null; });
    await page.screenshot({ path: path.join(shots, `${fighter}-${name}-${moment}.png`), timeout: 180000 });
  };
  const f2 = (v) => (typeof v === 'number' ? v.toFixed(2) : String(v));
  const trailOf = (r) => r.state.trail.join('>');
  const fresh = async () => {   // health back to full between places (a burn at one place is not the next one's)
    await page.evaluate(() => { const p = window.__game.G.player; p.hp = p.maxHp; window.__game.step(1); });
  };

  // ================================================================ THE TWO HUDS
  // (the fight's values the switch must keep: health, the meters, the cooldowns)
  const values = () => page.evaluate(() => {
    const p = window.__game.G.player;
    return { hp: p.hp, meter: p.meter, overflow: p.overflow ?? null, ultCharge: p.ultCharge ?? null, rage: p.rage ?? null, cool: { ...p.cool }, dodgeCool: p.dodgeCool };
  });
  const sameValues = (a, b, dt) => {
    // over one frame: health exactly as it was, a meter by at most its passive gain, a cooldown by at most the frame
    const out = [];
    if (a.hp !== b.hp) out.push(`hp ${a.hp}->${b.hp}`);
    for (const k of ['meter', 'overflow', 'ultCharge', 'rage']) if (a[k] !== null && Math.abs(b[k] - a[k]) > 0.5) out.push(`${k} ${f2(a[k])}->${f2(b[k])}`);
    for (const k of Object.keys(a.cool)) if (Math.abs((b.cool[k] || 0) - (a.cool[k] - dt)) > dt + 1e-6 && !(a.cool[k] <= dt && !b.cool[k])) out.push(`cool.${k} ${f2(a.cool[k])}->${f2(b.cool[k])}`);
    if (Math.abs(b.dodgeCool - Math.max(0, a.dodgeCool - dt)) > dt + 1e-6 && a.dodgeCool > 0) out.push(`dodgeCool ${f2(a.dodgeCool)}->${f2(b.dodgeCool)}`);
    return out;
  };
  const hudLook = () => page.evaluate(([fightIds, exploreIds]) => {
    const shown = (sel) => { const e = document.querySelector(sel); if (!e) return null; const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && e.getClientRects().length > 0; };
    const rect = (sel) => { const e = document.querySelector(sel); const r = e && e.getBoundingClientRect(); return r && r.width ? { sel, x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };
    return {
      bodyExplore: document.body.classList.contains('explore'), hudExplore: window.__game.trav.state.hudExplore,
      explore: Object.fromEntries([...exploreIds, '#stick', '#btn-map', '#btn-pause'].map((s) => [s, shown(s)])),
      fight: Object.fromEntries([...fightIds, '#player-panel'].map((s) => [s, shown(s)])),
      inert: { buttons: document.querySelector('#buttons').inert, lock: document.querySelector('#lock-ui').inert, explore: document.querySelector('#explore-buttons').inert },
      rects: { fight: fightIds.map(rect).filter(Boolean), explore: exploreIds.map(rect).filter(Boolean) },
    };
  }, [FIGHT_BUTTONS, EXPLORE_BUTTONS]);
  /** What the page hits at each of `rects` (the closest button's id, or the element's tag). */
  const hitsAt = (rects) => page.evaluate((rects) => rects.map((r) => {
    const e = document.elementFromPoint(r.x, r.y), b = e && e.closest('button');
    return { sel: r.sel, hit: b ? '#' + b.id : e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') : null };
  }), rects);

  if (['hud-exploring', 'hud-fight', 'hud-hidden', 'hud-back', 'hud-touch'].some(want)) {
    await page.evaluate(() => window.__game.step(30));
    const look = await hudLook();
    const exploreUp = look.bodyExplore && look.hudExplore && Object.values(look.explore).every(Boolean);
    const fightDown = Object.values(look.fight).every((v) => v === false);
    const inert = look.inert.buttons && look.inert.lock && !look.inert.explore;
    await shot('hud-exploring', 'hud');
    if (want('hud-exploring')) {
      report('hud-exploring', 'exploring, the exploration HUD is up (stick, JUMP, SPRINT, CLIMB, VAULT, map, pause) and nothing of the fight\'s',
        exploreUp && fightDown && inert, `shown ${JSON.stringify(look.explore)}; fight's shown ${Object.entries(look.fight).filter(([, v]) => v).map(([k]) => k).join(',') || 'none'}; inert ${JSON.stringify(look.inert)}`);
    }

    // a Bohrok a little way in front of him: the fight's HUD comes up, his values kept over the frame of the switch
    await page.evaluate(() => {
      const p = window.__game.G.player, c = p.cfg;
      p.hp = Math.round(p.maxHp * 0.8);
      p.meter = c.special.meterMax * 0.4;
      if (p.overflow !== undefined && c.overflow) p.overflow = c.overflow.max * 0.3;
      if (p.ultCharge !== undefined && c.galaxy) p.ultCharge = c.galaxy.max * 0.25;
      if (p.rage !== undefined) p.rage = 30;
      p.cool.kick = 1.2; p.cool.punch = 0.3; p.dodgeCool = 0.5;
      // (the health set here is the test's arrangement, not a blow: the mode switch starts from it)
      window.__game.trav.modeSwitch.reset(p);
      window.__game.step(1);
    });
    const before = await values();
    const engage = T.mode.engage;
    const spawn = await page.evaluate((d) => {
      const g = window.__game, G = g.G, p = G.player;
      const n = G.enemies.length;
      g.spawnBohrok('lehvak');
      const b = G.enemies[n];
      if (!b) return null;
      const x = p.pos.x + Math.sin(p.facing) * d, z = p.pos.z + Math.cos(p.facing) * d;
      b.pos.set(x, G.map.groundHeight(x, z), z); b.sync();
      window.__bohrok = b;
      g.step(1);
      const s = g.trav.state;
      return { d: Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z), engaged: s.engaged, why: s.why, hudExplore: s.hudExplore };
    }, engage - 6);
    const after = await values();
    const kept = sameValues(before, after, 1 / 60);
    const lookFight = await hudLook();
    await shot('hud-fight', 'hud');
    if (want('hud-fight')) {
      const fightUp = !lookFight.bodyExplore && !lookFight.hudExplore && lookFight.fight['#btn-punch'] && lookFight.fight['#player-panel'];
      report('hud-fight', `a Bohrok ${f2(spawn && spawn.d)} m away (within ${engage} m) brings the fight's HUD up at once, health, meters and cooldowns kept`,
        !!spawn && spawn.engaged && spawn.why === 'near' && fightUp && !Object.values(lookFight.explore).slice(0, 4).some(Boolean) && kept.length === 0,
        `engaged ${spawn && spawn.engaged} (${spawn && spawn.why}); kept: ${kept.length ? kept.join(', ') : 'all'} (hp ${after.hp}, meter ${f2(after.meter)}, kick cooldown ${f2(after.cool.kick)} s)`);
    }

    // the set not shown takes no touch: the explore buttons' places while fighting, the fight's places while exploring
    const hitFight = await hitsAt(look.rects.explore);   // (the exploration HUD's places, now that it is hidden)
    const fightRects = lookFight.rects.fight;

    // the enemy gone: the exploration HUD comes back after exitDelay s (in sixtieths), nothing reset on the way
    const delay = T.mode.exitDelay;
    await page.evaluate(() => { const b = window.__bohrok; if (b) { b.alive = false; b.removed = true; } });
    const back = await page.evaluate((max) => {
      const g = window.__game;
      const v = () => { const p = g.G.player; return { hp: p.hp, meter: p.meter, overflow: p.overflow ?? null, ultCharge: p.ultCharge ?? null, rage: p.rage ?? null, cool: { ...p.cool }, dodgeCool: p.dodgeCool }; };
      let prev = v();
      for (let i = 1; i <= max; i++) {
        g.step(1);
        const s = g.trav.state;
        if (s.hudExplore) return { frames: i, before: prev, after: v() };
        prev = v();
      }
      return { frames: null };
    }, Math.round((delay + 2) * 60));
    const keptBack = back.frames ? sameValues(back.before, back.after, 1 / 60) : ['never back'];
    const hitExplore = await hitsAt(fightRects);           // (the fight's places, now that it is hidden)
    await shot('hud-back', 'hud');
    if (want('hud-back')) {
      const t = back.frames ? back.frames / 60 : null;
      report('hud-back', `with no enemy near, the exploration HUD comes back after ${delay} s, nothing reset`,
        t !== null && Math.abs(t - delay) <= 2 / 60 && keptBack.length === 0, `back after ${t === null ? 'never' : f2(t) + ' s'}; kept: ${keptBack.length ? keptBack.join(', ') : 'all'}`);
    }
    if (want('hud-hidden')) {
      const fightIds = new Set(FIGHT_BUTTONS), exploreIds = new Set(EXPLORE_BUTTONS);
      const badE = hitFight.filter((r) => exploreIds.has(r.hit)), badF = hitExplore.filter((r) => fightIds.has(r.hit));
      report('hud-hidden', "a hidden button never takes a touch: at each one's place the page hits something else",
        // (every place of his own fight HUD: Super Tahu's has 5 of these buttons, Dreadnought's 6, Toaku's 9)
        hitFight.length === EXPLORE_BUTTONS.length && hitExplore.length === fightRects.length && fightRects.length >= 4 && badE.length === 0 && badF.length === 0,
        `fighting, at the exploration HUD's ${hitFight.length} places: ${hitFight.map((r) => r.hit).join(' ')}; exploring, at the fight's ${hitExplore.length}: ${hitExplore.map((r) => r.hit).join(' ')}`);
    }

    // a real touch on JUMP, the game's own loop running: he jumps. Touches at the fight's buttons' places reach none.
    if (want('hud-touch')) {
      await page.evaluate(() => {
        window.__touched = [];
        window.addEventListener('touchstart', (e) => { const b = e.target.closest && e.target.closest('button'); window.__touched.push(b ? '#' + b.id : e.target.id ? '#' + e.target.id : e.target.tagName.toLowerCase()); }, { capture: true });
        window.__game.G.player.trav.dbg.trail.length = 0;
        window.__game.manual = false;          // the game's own frame loop and input from here
      });
      await page.waitForTimeout(300);
      for (const r of fightRects) await page.touchscreen.tap(r.x, r.y);
      const fightTouched = await page.evaluate(() => window.__touched.splice(0));
      await page.waitForFunction(() => window.__game.trav.state.mode === 'ground' && window.__game.trav.state.onGround, null, { timeout: 20000 }).catch(() => {});
      await page.evaluate(() => { window.__game.G.player.trav.dbg.trail.length = 0; });
      const jumpAt = look.rects.explore.find((r) => r.sel === '#btn-xjump');
      const y0 = await page.evaluate(() => window.__game.G.player.pos.y);
      await page.touchscreen.tap(jumpAt.x, jumpAt.y);
      const jumped = await page.waitForFunction(() => window.__game.trav.state.trail.includes('air'), null, { timeout: 20000 }).then(() => true).catch(() => false);
      const top = await page.evaluate(async () => { let top = -Infinity; for (let i = 0; i < 20; i++) { top = Math.max(top, window.__game.G.player.pos.y); await new Promise((r) => setTimeout(r, 50)); } return top; });
      const jumpTouched = await page.evaluate(() => window.__touched.splice(0));
      await page.evaluate(() => { window.__game.manual = true; });
      const badT = fightTouched.filter((id) => FIGHT_BUTTONS.includes(id));
      report('hud-touch', 'a touch on the exploration HUD\'s JUMP jumps; touches where the fight\'s buttons were reach none of them',
        jumped && top > y0 + 0.3 && jumpTouched.includes('#btn-xjump') && badT.length === 0,
        `JUMP touched (${jumpTouched.join(' ')}): ${jumped ? 'in the air' : 'stayed'}, up ${f2(top - y0)} m; the fight's ${fightRects.length} places reached ${fightTouched.join(' ')}`);
      await page.evaluate(() => window.__game.step(120));
    }
  }

  // ================================================================ THE PLACES
  // GA-KORO: swim in the deep water; dive off a pad, swim back, climb out
  if (want('ga-koro-swim')) {
    await fresh();
    const ok = await tv.put('ga_swim');
    const s0 = await tv.state();
    const a = await tv.run({ frames: 30 });
    const b = await tv.run({ frames: 150, stick: 1, aim: s0.facing });
    await shot('ga-koro-swim', 'swim');
    const moved = Math.hypot(b.state.pos.x - a.state.pos.x, b.state.pos.z - a.state.pos.z);
    report('ga-koro-swim', 'in the deep water between the pads he swims - no wall - with his hands free',
      ok && a.state.mode === 'swim' && b.state.mode === 'swim' && !b.state.trail.includes('ground') && moved > 2 && !a.weaponOut && !b.weaponOut,
      `modes ${trailOf(b)}; swam ${f2(moved)} m in 2.5 s; depth ${f2(b.state.fluid.depth)} m; weapon ${b.state.weaponShown}`);
  }
  if (want('ga-koro-dive')) {
    await fresh();
    const ok = await tv.put('ga_pad');
    const s0 = await tv.state();
    const dive = await tv.run({ frames: 240, stick: 1, aim: s0.facing, until: 's.mode === "swim"', chunk: 3 });
    await shot('ga-koro-dive', 'in');
    const back = await tv.run({ frames: 900, stick: 1, aim: s0.facing + Math.PI, until: 's.avail.climb' });
    await shot('ga-koro-dive', 'edge');
    const out = await tv.run({ frames: 360, stick: 1, aim: s0.facing + Math.PI, press: { climb: true }, until: 's.mode === "ground" && s.onGround && p.trav.t > 0.2' });
    await shot('ga-koro-dive', 'out');
    const tr = dive.state.trail;
    report('ga-koro-dive', 'running off a pad he dives in by himself, unhurt; swimming back, CLIMB pulls him out onto the pad',
      ok && tr.includes('dive') && tr[tr.length - 1] === 'swim' && dive.minHp === dive.hp0 && back.stopped && out.stopped && out.state.trail.includes('mantle') && out.state.fluid.kind === 0,
      `off the pad: ${trailOf(dive)} (hp ${dive.hp0}->${dive.minHp}); back: CLIMB ${back.stopped ? 'lit' : 'never lit'} after ${f2(back.frames / 60)} s; out: ${trailOf(out)} at y ${f2(out.state.pos.y)} over water at ${f2(dive.state.fluid.level)}`);
  }

  // TA-KORO: a lava river, the moat, the bridge
  if (want('ta-wahi-lava')) {
    await fresh();
    const ok = await tv.put('ta_lava');
    const s0 = await tv.state();
    const rec0 = s0.recovered;
    const into = await tv.run({ frames: 480, stick: 1, aim: s0.facing, until: 's.fluid.kind === 2 && s.fluid.depth > 0.1' });
    await tv.run({ frames: 20, stick: 1, aim: s0.facing });   // (slowing from his run on the bank to his pace in it)
    const wade = await tv.run({ frames: 90, stick: 1, aim: s0.facing });
    await shot('ta-wahi-lava', 'in');
    const outR = await tv.run({ frames: 900, stick: 1, aim: s0.facing + Math.PI, until: 's.fluid.kind === 0 && s.mode === "ground" && p.trav.t > 0.3' });
    await shot('ta-wahi-lava', 'out');
    const lost = (wade.hp0 - wade.minHp) / CFG.maxHp;
    const slowTo = P.run * (P.lavaSlow ?? T.lava.slow);
    const burns = P.lava > 0 ? lost > 0 : lost === 0;
    report('ta-wahi-lava', `walking into a lava river burns him by his share (${P.lava}), slows him to ${f2(slowTo)} m/s, raises no fight; he walks back out on his own`,
      ok && into.stopped && wade.inLava > 0 && burns && wade.lavaSpeed <= slowTo + 0.05 && wade.lavaSpeed > 0 && !wade.engaged && !outR.engaged && outR.stopped && outR.state.recovered === rec0,
      `in after ${f2(into.frames / 60)} s; lost ${f2(lost * 100)} % of his health in 1.5 s; ${f2(wade.lavaSpeed)} m/s in it; heat ${f2(wade.heat)}; fight ${wade.engaged || outR.engaged}; out after ${f2(outR.frames / 60)} s, put back ${outR.state.recovered - rec0} times`);
  }
  if (want('ta-koro-moat')) {
    // dropped in, the stick let go: held up near its surface. Deeper than `deep` H for him (Toaku, Super Tahu) he is put
    // back on safe ground after its grace; shallower (Dreadnought: 2.5 m is under half his height) he wades to the
    // nearest bank and out - or, pushing at a bank too steep to climb, only creeping along it, is put back on safe
    // ground (CONFIG.traversal.lava `trapped`, `trapShare`). Never stuck.
    // Safe ground is the last place he stood safely (the island's safePoint, src/js/world/matanui.js). So first he stands
    // on the moat's nearest dry bank, as a player who walked up to it would have, and must be put back there: the
    // teleport alone would leave that place where the previous check left him, as far off as Ga-Koro.
    await fresh();
    const bank = await page.evaluate(() => {
      // the nearest ground to the drop a body can stand on, dry as the island counts it (no lava, and no water deeper
      // than a wade, within `safeClear` m): 64 headings, out to 40 m
      const g = window.__game, gr = g.G.map.ground, M = g.CONFIG.matanui, S = g.trav.spots.ta_moat, LAVA = 2;
      const dry = (x, z, y) => {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2, k = gr.fluidAt(x + Math.cos(a) * M.safeClear, z + Math.sin(a) * M.safeClear, y + 0.3);
          if (k.kind === LAVA || (k.kind && k.depth > M.ground.wade)) return false;
        }
        return true;
      };
      let best = null;
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        for (let d = 1; d <= 40; d += 0.5) {
          const x = S.x + Math.sin(a) * d, z = S.z + Math.cos(a) * d, y = gr.height(x, z, Infinity);
          if (!gr.fluidAt(x, z, y + 0.3).kind && gr.standable(x, z, 1.4, y + 0.3) && dry(x, z, y)) {
            if (!best || d < best.d) best = { x, z, d, facing: Math.atan2(S.x - x, S.z - z) };
            break;
          }
        }
      }
      return best;
    });
    const stood = !!bank && (await tv.stand(bank.x, bank.z, bank.facing));
    await tv.run({ frames: 30 });   // (the island notes where he stands safely every 0.4 s)
    const kept = await page.evaluate(() => {
      const G = window.__game.G, p = G.player, s = G.map.safePoint();
      return { x: p.pos.x, z: p.pos.z, off: Math.hypot(s.x - p.pos.x, s.z - p.pos.z) };
    });
    const rec0 = (await tv.state()).recovered;
    const ok = stood && kept.off < 0.05 && (await tv.put('ta_moat'));
    const done = `(s.recovered > ${rec0} || (s.fluid.kind === 0 && s.onGround)) && s.mode === "ground" && p.trav.t > 0.2`;
    const fall = await tv.run({ frames: 150, chunk: 2, until: `s.recovered > ${rec0} || (s.fluid.kind === 2 && s.mode === "ground" && p.trav.t > 0.3)` });
    const depth = fall.depth || 0, deep = depth > T.lava.deep * CFG.height;
    let out = null;
    if (deep) out = await tv.run({ frames: 450, chunk: 2, until: done });
    else {
      const aim = await page.evaluate(() => {
        // the nearest dry, standable ground round him: 32 headings, out to 20 m
        const G = window.__game.G, p = G.player, gr = G.map.ground;
        let best = null;
        for (let i = 0; i < 32; i++) {
          const a = (i / 32) * Math.PI * 2;
          for (let d = 1; d <= 20; d += 0.5) {
            const x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d, y = gr.height(x, z, p.pos.y + 2);
            if (!gr.fluidAt(x, z, y + 0.3).kind && gr.standable(x, z, 0.5, y + 0.3)) { if (!best || d < best.d) best = { a, d }; break; }
          }
        }
        return best;
      });
      out = await tv.run({ frames: 600, chunk: 2, stick: 1, aim: aim ? aim.a : fall.state.facing, until: done });
      out.bank = aim;
    }
    await shot('ta-koro-moat', 'back');
    const hold = Math.min(T.lava.sink * CFG.height, T.lava.sinkMax ?? Infinity);
    const sink = Math.max(fall.sink, out.sink), inLava = (fall.inLava + out.inLava) * 2 / 60, s = out.state;
    const back = Math.hypot(s.pos.x - kept.x, s.pos.z - kept.z), putBack = s.recovered > rec0;
    const how = putBack ? `put back on safe ground after ${f2((fall.frames + out.frames) / 60)} s, ${f2(back)} m from where he stood on the bank` : `waded out onto the bank ${f2(out.bank && out.bank.d)} m off after ${f2(out.frames / 60)} s`;
    report('ta-koro-moat', `dropped into the moat from the air over it, having stood on its bank, he is held up within ${f2(hold)} m of its surface; deep for him he is put back on that bank; shallow for him he wades to the nearest bank - out, or put back on that bank where it is too steep to climb`,
      ok && fall.inLava > 0 && sink <= hold + 0.05 && out.stopped && (deep ? putBack : true) && (putBack ? back < 0.5 : true) && s.fluid.kind === 0 && !fall.engaged && !out.engaged,
      `stood first on the bank ${f2(bank && bank.d)} m from the drop (the island kept it as his safe place: ${f2(kept.off)} m off); ${f2(depth)} m deep, ${deep ? 'deep' : 'not deep'} for him (deep: over ${f2(T.lava.deep * CFG.height)} m); in the lava ${f2(inLava)} s, down to ${f2(sink)} m under its surface; ${how} (${trailOf(out)}); hp ${fall.hp0}->${s.hp}`);
  }
  if (want('ta-koro-bridge')) {
    await fresh();
    const ok = await tv.put('ta_bridge');
    const s0 = await tv.state();
    const stand = await tv.run({ frames: 30 });
    const walk = await tv.run({ frames: 150, stick: 1, aim: s0.facing });
    await shot('ta-koro-bridge', 'along');
    const along = Math.hypot(walk.state.pos.x - stand.state.pos.x, walk.state.pos.z - stand.state.pos.z);
    report('ta-koro-bridge', "Ta-Koro's bridge carries him over the lava moat",
      ok && stand.state.onGround && walk.inLava === 0 && walk.lowest > stand.state.pos.y - 1.5 && along > 5 && walk.minHp === walk.hp0,
      `on it at y ${f2(stand.state.pos.y)}; walked ${f2(along)} m along it, never lower than ${f2(walk.lowest)}; in lava ${walk.inLava ? 'yes' : 'never'}`);
  }

  // the climbing walls: CLIMB lit before the wall, up it, onto its top
  const climbWall = async (name, spot, faceId, what) => {
    await fresh();
    const ok = await tv.put(spot);
    const face = await tv.route('faces', faceId);
    const s0 = await tv.state();
    const walk = await tv.run({ frames: 240, stick: 1, aim: s0.facing, until: 's.avail.climb' });
    const up = await tv.run({ frames: 150, stick: 1, aim: s0.facing, press: { climb: true } });
    await shot(name, 'climbing');
    const top = await tv.run({ frames: 2400, stick: 1, aim: s0.facing, until: 's.mode === "ground" && s.onGround && p.trav.t > 0.2' });
    await shot(name, 'top');
    const modes = [...up.state.trail];
    // (a top within his jump's reach - Dreadnought at the 7.5 m mossy wall - is jumped to and hung from: CLIMB's own
    // first choice; a taller one is climbed from its foot)
    const how = modes.includes('climb') ? 'up its face' : modes.includes('hangJump') ? 'a jump to its ledge (within his reach)' : 'neither';
    report(name, what,
      ok && !!face && walk.stopped && how !== 'neither' && top.stopped && top.state.trail.includes('mantle') && Math.abs(top.state.pos.y - face.y1) < ON_TOP && !up.weaponOut && !top.weaponOut,
      `CLIMB ${walk.stopped ? 'lit' : 'never lit'} ${f2(Math.hypot(walk.state.pos.x - walk.x0, walk.state.pos.z - walk.z0))} m on; ${how}: ${trailOf(top)}; on top at y ${f2(top.state.pos.y)} (its top ${f2(face && face.y1)}) after ${f2((up.frames + top.frames) / 60)} s`);
    return { s0, top, face };
  };
  if (want('po-wahi-wall')) {
    await climbWall('po-wahi-wall', 'po_wall', 'po_wall:face', 'CLIMB is lit before the wall; he climbs it, hangs from its ledge and pulls up onto its top');
    if (shots) {   // the debug view, there
      await tv.put('po_wall');
      await page.evaluate(() => { window.__game.trav.debug(true); window.__game.step(2); });
      await shot('po-wahi-wall', 'debug');
      await page.evaluate(() => { window.__game.trav.debug(false); window.__game.step(1); });
    }
  }
  if (want('po-wahi-ledge')) {
    // the step: a ledge only (no face to climb). JUMP before it, CLIMB in the air once it is lit: he catches the ledge;
    // CLIMB again pulls him up onto it
    await fresh();
    const step = await tv.route('ledges', 'po_step:ledge');
    const N = Math.PI;
    await tv.stand(step ? (step.ax + step.bx) / 2 : 431, step ? step.az + 1.6 : -1233.4, N);   // 1.6 m before its face
    const s0 = await tv.state();
    const jump = await tv.run({ frames: 90, aim: N, press: { jump: true }, chunk: 1, until: 's.mode === "air" && s.avail.climb' });
    const grab = await tv.run({ frames: 90, aim: N, press: { climb: true }, chunk: 2, until: 's.mode === "hang"' });
    await shot('po-wahi-ledge', 'hang');
    const pull = await tv.run({ frames: 600, stick: 1, aim: N, press: { climb: true }, until: 's.mode === "ground" && s.onGround && p.trav.t > 0.2' });
    await shot('po-wahi-ledge', 'top');
    report('po-wahi-ledge', 'jumping at the step\'s ledge, CLIMB in the air catches it (CLIMB lit in the air); CLIMB again pulls him up onto it',
      !!step && jump.stopped && grab.stopped && grab.state.trail.includes('hangJump') && pull.stopped && pull.state.trail.includes('mantle') && Math.abs(pull.state.pos.y - step.y) < ON_TOP,
      `from y ${f2(s0.pos.y)}: lit in the air ${jump.stopped ? `${f2(jump.frames / 60)} s after JUMP, ${f2(jump.state.pos.y - s0.pos.y)} m up` : 'never'}; ${trailOf(grab)}, hanging at y ${f2(grab.state.pos.y)}; ${trailOf(pull)} to y ${f2(pull.state.pos.y)} (its ledge ${f2(step && step.y)})`);
  }
  if (want('po-wahi-vault')) {
    await fresh();
    const box = await tv.route('vaults', 'po_box'), low = await tv.route('vaults', 'po_low'), big = await tv.route('vaults', 'po_big');
    const at = CFG.spots.po_vault, N = at.facing;
    const over = async (b) => {
      await tv.stand(b.x, at.z, N);
      const lit = await tv.run({ frames: 240, stick: 1, aim: N, until: 's.avail.vault' });
      const go = await tv.run({ frames: 180, stick: 1, aim: N, press: { vault: true }, chunk: 3, until: `p.trav.dbg.trail.includes('vault') && s.mode === 'ground' && s.pos.z < ${b.z - b.d / 2} - p.radius` });
      return { lit, go };
    };
    const a = await over(box);
    await shot('po-wahi-vault', 'over');
    const l = await over(low);
    // the tall one: VAULT pressed before it does nothing - he stays before it
    await tv.stand(big.x, at.z, N);
    const near = await tv.run({ frames: 240, stick: 1, aim: N, until: `s.pos.z < ${big.z + big.d / 2 + 2.2}` });
    const refused = await tv.run({ frames: 60, stick: 1, aim: N, press: { vault: true } });
    await shot('po-wahi-vault', 'refused');
    // (the move is chosen by the box's height for his: a jump over up to leapMax H, a vault up to vaultMax H)
    const kindFor = (b) => (b.h <= P.leapMax * CFG.height ? 'leap' : 'vault');
    report('po-wahi-vault', `VAULT carries him over the ${box.h} m box (a ${kindFor(box)} for him); the ${low.h} m box is jumped; the ${big.h} m one is refused`,
      a.lit.stopped && a.go.stopped && a.go.state.plan === kindFor(box) && l.go.stopped && l.go.state.plan === kindFor(low) && kindFor(low) === 'leap'
        && near.stopped && !refused.state.trail.includes('vault') && refused.state.pos.z > big.z + big.d / 2,
      `box: ${trailOf(a.go)} (${a.go.state.plan}, feet up to ${f2(a.go.highest - box.base)} m over its foot); low: ${trailOf(l.go)} (${l.go.state.plan}); tall: ${refused.state.plan}, still before it (z ${f2(refused.state.pos.z)}, its near side ${f2(big.z + big.d / 2)})`);
  }

  // KO-WAHI: the ice wall (and walking off its top), the slope
  if (want('ko-wahi-wall')) {
    const r = await climbWall('ko-wahi-wall', 'ko_wall', 'ko_wall:face', 'he climbs the ice wall onto its top');
    // walking off the top, back the way he came: a hard landing (8 m: an impact over `hard`, too slow to roll)
    const off = await tv.run({ frames: 900, stick: 0.45, aim: r.s0.facing + Math.PI, chunk: 2, until: 's.mode === "land" || (p.trav.dbg.trail.includes("air") && s.mode === "ground" && s.onGround)' });
    await shot('ko-wahi-wall', 'landed');
    report('ko-wahi-wall:off', `walking off its ${f2(r.face ? r.face.y1 - r.face.y0 : 0)} m top he lands hard`,
      off.stopped && off.state.land === 'hard',
      `${trailOf(off)}: a ${off.state.land} landing at ${f2(off.state.impact)} m/s (hard from ${T.landing.hard})`);
  }
  if (want('ko-wahi-slope')) {
    await fresh();
    const ok = await tv.put('ko_slope');
    const s0 = await tv.state();
    const into = await tv.run({ frames: 240, stick: 1, aim: s0.facing, until: 's.mode === "slide"' });
    await shot('ko-wahi-slope', 'slide');
    const down = await tv.run({ frames: 2400, stick: 1, aim: s0.facing, chunk: 3, until: 's.mode !== "slide"' });
    const after = await tv.run({ frames: 60, stick: 1, aim: s0.facing });
    await shot('ko-wahi-slope', 'bottom');
    report('ko-wahi-slope', `the slope too steep to stand on is slid down, never faster than ${T.slide.maxSpeed} m/s, into a run at the bottom`,
      ok && into.stopped && down.stopped && down.fastest <= T.slide.maxSpeed + 0.05 && after.state.mode === 'ground' && after.state.onGround,
      `${trailOf(down)} over ${f2(Math.hypot(down.state.pos.x - into.state.pos.x, down.state.pos.z - into.state.pos.z))} m, ${f2(into.state.pos.y - down.state.pos.y)} m down, at most ${f2(down.fastest)} m/s; then ${after.state.mode}`);
  }

  // LE-WAHI: the mossy wall, the vines; ONU-KORO: a ladder of the mine
  if (want('le-wahi-wall')) await climbWall('le-wahi-wall', 'le_wall', 'le_wall:face', 'he climbs the mossy wall onto its top');
  // (walkIn: once CLIMB is lit he walks on, in under the leaning ladder until the wall it rests on stops him - CLIMB
  // must still be lit there, and take him up from there)
  const ladder = async (name, spot, id, what, walkIn = false) => {
    await fresh();
    const ok = await tv.put(spot);
    const lad = await tv.route('ladders', id);
    const s0 = await tv.state();
    const lit = await tv.run({ frames: 120, stick: 1, aim: s0.facing, until: 's.avail.climb' });
    const under = walkIn ? await tv.run({ frames: 150, stick: 1, aim: s0.facing }) : null;
    // (how far past the ladder's foot he stands, along the way it faces)
    const past = under && lad ? (under.state.pos.x - lad.foot.x) * lad.fx + (under.state.pos.z - lad.foot.z) * lad.fz : 0;
    const underOk = !walkIn || (under.state.avail.climb && past > 0.3 && Math.hypot(under.state.pos.x - under.x0, under.state.pos.z - under.z0) < 3.5);
    // (up to half its height, or off it already - a tall body on a short ladder pulls up sooner: the picture of him
    // on it, and the time to the top his own, not a fixed stretch)
    const half = lad ? `(s.mode === "ladder" && s.pos.y > ${lad.foot.y + (lad.exit.y - lad.foot.y) / 2}) || (s.trail.includes("ladder") && s.mode !== "ladder")` : undefined;
    const up = await tv.run({ frames: half ? 1800 : 240, stick: 1, aim: s0.facing, press: { climb: true }, until: half });
    await shot(name, 'climbing');
    const top = await tv.run({ frames: 3600, stick: 1, aim: s0.facing, until: 's.mode === "ground" && s.onGround && p.trav.t > 0.2' });
    await shot(name, 'top');
    report(name, what,
      ok && !!lad && lit.stopped && underOk && up.state.trail.includes('ladder') && top.stopped && Math.abs(top.state.pos.y - lad.exit.y) < ON_TOP && !up.weaponOut && !top.weaponOut,
      `CLIMB ${lit.stopped ? 'lit' : 'never lit'}${walkIn ? `; walked on in under it to the wall, ${f2(past)} m past its foot: CLIMB ${under.state.avail.climb ? 'still lit' : 'OFF'}` : ''}; ${trailOf(top)}; at y ${f2(top.state.pos.y)} (its floor ${f2(lad && lad.exit.y)}, ${f2(lad && lad.exit.y - lad.foot.y)} m up) after ${f2((up.frames + top.frames) / 60)} s`);
  };
  if (want('le-wahi-vines')) await ladder('le-wahi-vines', 'le_vines', 'le_vines', 'the vine ladder takes him up onto a Le-Koro platform');
  if (want('onu-koro-ladder')) await ladder('onu-koro-ladder', 'onu_ladder', 'onu_koro:ladder0', 'a ladder of the mine takes him up to the terrace above, CLIMB lit also from right under it at the wall', true);

  // ================================================================ THE PERMANENT NETWORK
  const NET = await page.evaluate(() => {
    const R = window.__game.trav.routes;
    return { routes: R && R.info ? [...R.info.values()] : [], vaults: R ? R.vaults.filter((v) => v.validation).map((v) => ({ id: v.id, region: v.region, look: v.look })) : [] };
  });
  const REGIONS = ['ta', 'ga', 'po', 'le', 'ko', 'onu', 'kini'];
  const sampleRoutes = [], sampleVaults = [];
  for (const r of REGIONS) {
    const rs = NET.routes.filter((q) => q.region === r).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (rs[0]) sampleRoutes.push(rs[0]);
    const other = rs.find((q) => q !== rs[0] && (q.tiers > 1 || q.form === 'outcrop'));
    if (other) sampleRoutes.push(other);
    const vs = NET.vaults.filter((q) => q.region === r).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (vs[0]) sampleVaults.push(vs[0]);
  }
  const trunk = NET.vaults.find((q) => (q.look === 'log' || q.look === 'driftwood') && !sampleVaults.includes(q));
  if (trunk) sampleVaults.push(trunk);
  const toTop = 's.mode === "ground" && s.onGround && p.trav.t > 0.2';
  for (const info of sampleRoutes) {
    const name = `network-route-${info.id}`;
    if (!want(name)) continue;
    await fresh();
    const ok = await tv.put(info.id);
    const s0 = await tv.state();
    const walk = await tv.run({ frames: 240, stick: 1, aim: s0.facing, until: 's.avail.climb' });
    const up = await tv.run({ frames: 120, stick: 1, aim: s0.facing, press: { climb: true } });
    await shot(name, 'climbing');
    let top = await tv.run({ frames: 2400, stick: 1, aim: s0.facing, until: toTop });
    const modes = [...top.state.trail];
    let lit2 = { stopped: true };
    if (info.tiers > 1 && top.stopped) {
      await shot(name, 'shelf');
      lit2 = await tv.run({ frames: 300, stick: 0.5, aim: s0.facing, until: 's.avail.climb' });
      await tv.run({ frames: 60, stick: 1, aim: s0.facing, press: { climb: true } });
      top = await tv.run({ frames: 2400, stick: 1, aim: s0.facing, until: toTop });
      modes.push('|', ...top.state.trail);
    }
    await shot(name, 'top');
    const last = await tv.route('ledges', `${info.id}_t${info.tiers}:ledge`);
    report(name, `${info.name} (${info.purpose}, ${info.form}, ${info.tiers} tier${info.tiers > 1 ? 's' : ''}): CLIMB lit before its face; up ${info.tiers > 1 ? 'both tiers' : 'it'} onto its top`,
      ok && !!last && walk.stopped && lit2.stopped && top.stopped && Math.abs(top.state.pos.y - last.y) < ON_TOP && !up.weaponOut && !top.weaponOut,
      `CLIMB ${walk.stopped ? 'lit' : 'never lit'}; ${modes.join('>')}; on top at y ${f2(top.state.pos.y)} (its ledge ${f2(last && last.y)}, ${f2(info.h)} m up)`);
  }
  for (const v of sampleVaults) {
    const name = `network-vault-${v.id}`;
    if (!want(name)) continue;
    await fresh();
    const box = await tv.route('vaults', v.id);
    const mine = box && box.validation && box.validation.fighters[fighter];
    const side = mine && !mine.front && mine.back ? -1 : 1;
    const nx = Math.sin(box.yaw) * side, nz = Math.cos(box.yaw) * side, back = box.d / 2 + 4;
    const ok = await tv.stand(box.x + nx * back, box.z + nz * back, Math.atan2(-nx, -nz));
    const s0 = await tv.state();
    const lit = await tv.run({ frames: 240, stick: 1, aim: s0.facing, until: 's.avail.vault' });
    const go = await tv.run({ frames: 120, stick: 1, aim: s0.facing, press: { vault: true }, chunk: 2, until: 's.mode === "vault"' });
    await shot(name, 'vaulting');
    const land = await tv.run({ frames: 240, stick: 1, aim: s0.facing, chunk: 2, until: `p.trav.dbg.trail.includes('vault') && s.mode === 'ground' && s.onGround` });
    const past = (land.state.pos.x - box.x) * -nx + (land.state.pos.z - box.z) * -nz;
    report(name, `${v.id} (${box.look}, ${f2(box.h)} m high, ${f2(box.d)} m deep): VAULT lit walking at it; carried over it onto the ground beyond`,
      ok && lit.stopped && go.stopped && land.stopped && past > box.d / 2 && Math.abs(land.state.pos.y - box.base) < 1.0,
      `VAULT ${lit.stopped ? 'lit' : 'never lit'}; ${land.state.plan}: ${trailOf(land)}; ${f2(past)} m past its middle at y ${f2(land.state.pos.y)} (its foot ${f2(box.base)})`);
  }
  if (want('network-lateral')) {
    // the widest first-tier face at least 9 m tall (climbed from its foot by every fighter, never jumped to its ledge)
    const wide = await page.evaluate(() => window.__game.trav.routes.faces.filter((f) => /_t1:face$/.test(f.id) && f.y1 - f.y0 >= 9)
      .sort((a, b) => b.len - a.len || (b.y1 - b.y0) - (a.y1 - a.y0)).map((f) => f.route)[0] || null);
    await fresh();
    const ok = wide ? await tv.put(wide) : false;
    const face = wide ? await tv.route('faces', `${wide}_t1:face`) : null;
    const s0 = await tv.state();
    const walk = await tv.run({ frames: 240, stick: 1, aim: s0.facing, until: 's.avail.climb' });
    const up = await tv.run({ frames: 75, stick: 1, aim: s0.facing, press: { climb: true } });
    const along = (st) => (face ? (st.pos.x - face.ax) * face.ux + (st.pos.z - face.az) * face.uz : 0);
    const a0 = along(up.state), y0 = up.state.pos.y;
    // across, toward its farther side: the stick to the camera's right moves him along heading (aim - 90 degrees)
    const toB = face ? a0 < face.len / 2 : true;
    const rightAlongU = face ? Math.sin(s0.facing - Math.PI / 2) * face.ux + Math.cos(s0.facing - Math.PI / 2) * face.uz : 1;
    const side = (toB ? 1 : -1) * Math.sign(rightAlongU || 1);
    await shot('network-lateral', 'start');
    const cross = await tv.run({ frames: 75, side, aim: s0.facing });
    await shot('network-lateral', 'across');
    const cross2 = await tv.run({ frames: 75, side, aim: s0.facing });
    const moved = (along(cross2.state) - a0) * (toB ? 1 : -1), rise = cross2.state.pos.y - y0;
    const held = cross.state.mode === 'climb' && cross2.state.mode === 'climb' && Math.min(cross.lowest, cross2.lowest) > y0 - 0.6;
    await shot('network-lateral', 'moved');
    const top = await tv.run({ frames: 2400, stick: 1, aim: s0.facing, until: toTop });
    const last = wide ? await tv.route('ledges', `${wide}_t1:ledge`) : null;
    report('network-lateral', `lateral climbing on ${wide} (its ${f2(face && face.len)} m wide face): the stick to the side moves him across it at the same height, still climbing; then up onto its top`,
      ok && !!face && !!last && walk.stopped && up.state.mode === 'climb' && held && moved >= 1.0 && Math.abs(rise) < 0.6 && top.stopped && top.state.trail.includes('mantle') && Math.abs(top.state.pos.y - last.y) < ON_TOP && !cross2.weaponOut,
      `CLIMB ${walk.stopped ? 'lit' : 'never lit'}; ${up.state.mode} at ${f2(y0 - s0.pos.y)} m up, ${f2(a0)} m along; ${f2(moved)} m across toward ${toB ? 'b' : 'a'} in ${f2((cross.frames + cross2.frames) / 60)} s, height ${rise >= 0 ? '+' : ''}${f2(rise)} m, ${cross2.state.mode}; ${trailOf(top)} to y ${f2(top.state.pos.y)} (its ledge ${f2(last && last.y)})`);
  }
  if (want('network-debug') && shots && sampleRoutes.length) {
    const r = sampleRoutes.find((q) => q.tiers > 1) || sampleRoutes[0];
    await tv.put(r.id);
    await page.evaluate(() => { window.__game.trav.debug(true); window.__game.step(2); });
    await shot('network-debug', r.id);
    const tour = await page.evaluate(() => { const g = window.__game; const L = g.trav.routeList(); const ok = g.trav.teleport(L[L.length - 1].id); g.step(2); return { n: L.length, ok, id: L[L.length - 1].id }; });
    await shot('network-debug', `tour-${tour.id}`);
    await page.evaluate(() => { window.__game.trav.debug(false); window.__game.step(1); });
    report('network-debug', 'the debug view draws the network near him; the route list teleports', tour.ok && tour.n > 0, `${tour.n} entries in the route list; teleported to ${tour.id}`);
  }

  // ---- the page itself ----
  const pageOk = problems.length === 0;
  report('page', 'no error on the page', pageOk, pageOk ? 'none' : problems.slice(0, 4).join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.pass);
  console.log(`${results.length - failed.length}/${results.length} passed${failed.length ? ` - FAILED: ${failed.map((r) => r.name).join(', ')}` : ''}`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
