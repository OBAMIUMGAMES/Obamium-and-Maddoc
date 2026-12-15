// HORDE AND VS MODE AFTER THE TRAVERSAL (docs/TRAVERSAL_SYSTEM.md, "Regression test results"): the island's traversal
// and its exploration HUD stay on the island. In a Horde wave and in a VS match - and in a Horde wave started after a
// visit to the island - the fight's HUD is up and live, the exploration HUD is hidden and inert, no fighter carries
// the traversal, and a fight still happens.
//
//   horde-<fighter>   Horde, for each fighter: the fight's buttons shown and live (a touch at PUNCH reaches PUNCH);
//                     the exploration HUD hidden, inert; no traversal; his punches hurt a robot
//   island-then-horde from the island (the exploration HUD up) straight into Horde: the fight's HUD back as it was
//   vs-match          a VS match (Toaku against a CPU Dreadnought): the same HUD rules; no traversal on either
//                     fighter; the CPU fights (someone is hurt within 25 s)
//   page              no page errors, no console errors
//
// usage: node tests/integration/traversal/other-modes.spec.cjs [--dist=DIR] [--dump=FILE]
//   --dump: also write the fight HUD's layout (each shown button's place) per mode and fighter, to compare two builds.
// Standalone (Playwright, the pre-installed Chromium on SwiftShader); prints PASS / FAIL per check, exits 1 on a FAIL.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** The fight HUD's buttons (shown or not, per fighter: main.js configureHud). */
const FIGHT_BUTTONS = ['#btn-punch', '#btn-kick', '#btn-grab', '#btn-jump', '#btn-dodge', '#btn-special', '#btn-overflow', '#btn-galaxy', '#btn-lock', '#btn-rage', '#btn-block', '#btn-pickup'];

(async () => {
  const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1, hasTouch: true })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  await page.evaluate(() => { window.__game.manual = true; });
  console.log(JSON.stringify({ build: dist }));

  const results = [];
  const layout = {};
  const report = (name, what, pass, numbers) => {
    results.push({ name, pass });
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${what} - ${numbers}`);
  };

  /** The HUD as a player sees it: which fight buttons are shown (and where), the exploration HUD, the body's classes. */
  const look = () => page.evaluate((ids) => {
    const shown = (e) => { if (!e) return false; const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && e.getClientRects().length > 0; };
    const at = {};
    for (const sel of ids) {
      const e = document.querySelector(sel);
      if (!shown(e)) continue;
      const r = e.getBoundingClientRect();
      at[sel] = [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
    }
    const xb = document.querySelector('#explore-buttons'), bt = document.querySelector('#buttons');
    const p = window.__game.G.player;
    return {
      cls: { explore: document.body.classList.contains('explore'), openWorld: document.body.classList.contains('open-world') },
      buttons: { shown: shown(bt), inert: !!(bt && bt.inert) },
      explore: xb ? { shown: shown(xb), inert: !!xb.inert, kids: [...xb.querySelectorAll('button')].filter(shown).length } : null,
      at, trav: !!(p && p.trav),
    };
  }, FIGHT_BUTTONS);
  /** What a touch at a button's centre reaches (its id), or the element's tag. */
  const hit = (sel) => page.evaluate((sel) => {
    const e = document.querySelector(sel); if (!e) return null;
    const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), b = t && t.closest('button');
    return b ? '#' + b.id : t ? t.tagName.toLowerCase() : null;
  }, sel);
  /** The fight's HUD rules in a mode that is not the island's. */
  const hudOk = (L) => !L.cls.explore && !L.cls.openWorld && L.buttons.shown && !L.buttons.inert && (!L.explore || (!L.explore.shown && L.explore.inert && L.explore.kids === 0)) && !L.trav;
  const hudText = (L, touch) => `explore class ${L.cls.explore}, open-world ${L.cls.openWorld}; fight buttons shown ${L.buttons.shown}, inert ${L.buttons.inert}; exploration HUD ${L.explore ? `shown ${L.explore.shown}, inert ${L.explore.inert}` : 'absent'}; traversal ${L.trav}; touch at PUNCH reaches ${touch}; shown: ${Object.keys(L.at).join(' ')}`;

  /** A Horde wave for `fighter`, a robot in reach: his punches. */
  const horde = async (fighter) => {
    await page.evaluate((f) => {
      const g = window.__game; g.newGame(f, 'desert'); g.skipIntro();
      let n = 0; while (n < 60 * 25 && !g.G.enemies.some((e) => e.alive && e.targetable)) { g.step(10); n += 10; }
      g.step(30);
    }, fighter);
    const L = await look();
    const touch = await hit('#btn-punch');
    const fight = await page.evaluate(() => {
      const g = window.__game, G = g.G, p = G.player;
      const t = G.enemies.find((e) => e.alive && e.targetable);
      if (!t) return { robot: false };
      const yaw = p.facing, d = (p.radius || 1) + (t.radius || 1) + 0.4;   // (in reach: body to body)
      const x = p.pos.x + Math.sin(yaw) * d, z = p.pos.z + Math.cos(yaw) * d;
      t.pos.set(x, G.map.groundHeight(x, z), z); t.vel && t.vel.set(0, 0, 0); t.sync && t.sync();
      const hp0 = t.hp;
      for (let i = 0; i < 12 && t.alive && t.hp === hp0; i++) { g.step(1, { punch: true }); g.step(24); }
      return { robot: true, kind: t.kind, hp0, hp: t.hp, alive: t.alive };
    });
    return { L, touch, fight };
  };

  for (const f of FIGHTERS) {
    const r = await horde(f);
    layout[`horde-${f}`] = r.L.at;
    const hurt = r.fight.robot && (r.fight.hp < r.fight.hp0 || !r.fight.alive);
    report(`horde-${f}`, 'in a Horde wave the fight\'s HUD is up and live, the exploration HUD hidden and inert, no traversal; his punches hurt a robot',
      hudOk(r.L) && r.touch === '#btn-punch' && hurt,
      `${hudText(r.L, r.touch)}; ${r.fight.robot ? `${r.fight.kind} ${Math.round(r.fight.hp0)} -> ${Math.round(r.fight.hp)} hp` : 'no robot came'}`);
  }

  // from the island straight into Horde
  {
    const onIsland = await page.evaluate(async () => { const g = window.__game; const ok = await g.enterWorld('toaku', 'ta_beach'); g.step(30); return ok; });
    const I = await look();
    const islandUp = onIsland && I.cls.explore && I.buttons.inert && I.explore && I.explore.shown && !I.explore.inert;
    const r = await horde('toaku');
    report('island-then-horde', 'leaving the island (its exploration HUD up) for a Horde wave brings the fight\'s HUD back as it was',
      islandUp && hudOk(r.L) && r.touch === '#btn-punch' && JSON.stringify(r.L.at) === JSON.stringify(layout['horde-toaku']),
      `on the island: explore class ${I.cls.explore}, fight buttons inert ${I.buttons.inert}, exploration HUD ${I.explore && I.explore.shown}; then Horde: ${hudText(r.L, r.touch)}; layout ${JSON.stringify(r.L.at) === JSON.stringify(layout['horde-toaku']) ? 'the same as before the island' : 'CHANGED'}`);
  }

  // a VS match
  {
    const ok = await page.evaluate(() => {
      const g = window.__game;
      g.vs.setSeed(3); g.vs.open(); g.vs.chooseType('pvc');
      const ok = g.vs.startMatch(['toaku', 'dreadnought']);
      g.step(20); g.vs.skip(); g.step(30);
      return ok;
    });
    await page.waitForTimeout(3500);   // (the intro's fade is CSS: wall-clock time)
    await page.evaluate(() => window.__game.step(30));
    const L = await look();
    const touch = await hit('#btn-punch');
    const fight = await page.evaluate(() => {
      const g = window.__game, m = g.vs.match, [P, T] = m.fighters;
      const p0 = P.hp, t0 = T.hp;
      let n = 0; while (n < 60 * 25 && P.hp === p0 && T.hp === t0) { g.step(10); n += 10; }
      return { trav: !!(P.trav || T.trav), p0, p: P.hp, t0, t: T.hp, s: n / 60 };
    });
    layout['vs-toaku'] = L.at;
    report('vs-match', 'in a VS match the fight\'s HUD is up and live, the exploration HUD hidden and inert, no traversal on either fighter; the CPU fights',
      ok && hudOk(L) && touch === '#btn-punch' && !fight.trav && (fight.p < fight.p0 || fight.t < fight.t0),
      `${hudText(L, touch)}; traversal on a fighter ${fight.trav}; after ${fight.s.toFixed(2)} s: player ${Math.round(fight.p0)} -> ${Math.round(fight.p)}, CPU ${Math.round(fight.t0)} -> ${Math.round(fight.t)}`);
  }

  report('page', 'no page errors', problems.length === 0, problems.length ? problems.slice(0, 5).join(' | ') : 'none');
  if (flags.dump) fs.writeFileSync(path.resolve(flags.dump), JSON.stringify(layout, null, 1));
  const failed = results.filter((r) => !r.pass);
  console.log(`${results.length - failed.length}/${results.length} passed${failed.length ? ` - failed: ${failed.map((r) => r.name).join(', ')}` : ''}`);
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
