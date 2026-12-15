// MATA NUI - FAST TRAVEL through the island's map, in the built game (the owner's Ta-Koro brief, "ADDITIONAL
// REQUIREMENT - FAST TRAVEL SYSTEM"; design/mata-nui/FAST_TRAVEL.md; src/js/world/fastTravel.js, worldMap.js,
// main.js fastTravel).
//
//   node tests/integration/world/fast-travel.spec.cjs [--dist=dist] [--size=844x390] [--shots=<dir>]
//
// Headless Chromium (SwiftShader), the game's own code; the map is worked through its own controls (a tap on a
// mark, the card's FAST TRAVEL / CONFIRM: worldMap.js tapAt, pressTravel). In order, on a fresh journey:
//   locked     every destination locked; Ta-Koro's card says so and offers no travel
//   unlock     walking into Ta-Koro unlocks it, he is told, and the record is in the page's storage
//   offer      from Ga-Koro, 600 m away, Ta-Koro's card offers FAST TRAVEL; the first press asks (CONFIRM)
//   travel     CONFIRM: black, then he stands at Ta-Koro's arrival place on the bridge, on its deck, facing the gate;
//              his health, fighter and meter as they were; the island says he is at Ta-Koro; what he sees was
//              built before the black cleared (the first frame shown draws what the same frame draws 2 s later)
//              and he stands there 3 s without falling
//   blocked    with an enemy at hand the card says why and offers no travel; the travel itself refuses
//   kept       after a reload, the destinations unlocked are still unlocked
// Each check prints one line, its scenario and expected result in plain words, PASS or FAIL, and its numbers.
// Exit code 1 on any FAIL. --shots: the map's card at each step, the black, the arrival (JPEG).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const KEY = 'toaku.travel.matanui';           // fastTravel.js travelRecord.key('matanui')
const SAME_FRAME = 0.1;                       // the first frame shown and the same view 2 s later: triangles within 10 %
const NEAR_ARRIVAL = 3;                       // m: where he is put, from the configured arrival place

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '844x390').split('x').map(Number);
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../../dist'));
  const shots = typeof flags.shots === 'string' ? path.resolve(flags.shots) : null;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true });
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  let failed = 0, passed = 0;
  const check = (name, ok, numbers) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(numbers)}`); if (ok) passed++; else failed++; };
  const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, `fast-travel-${name}.jpg`), type: 'jpeg', quality: 88, timeout: 240000 }); };   // SwiftShader: a frame of the island can take a minute
  const boot = async (fresh) => {
    await page.goto('file://' + dist + '/index.html');
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
    return page.evaluate(async ({ fresh, KEY }) => {
      if (fresh) localStorage.removeItem(KEY);
      const g = window.__game; g.manual = true;
      const ok = await g.enterWorld('toaku', 'ta_beach');
      for (let i = 0; i < 10; i++) g.step(1);
      return ok;
    }, { fresh, KEY });
  };
  // the map, opened on the player; a destination's mark tapped (the view centred on it); what its card says
  const card = (id) => page.evaluate((id) => {
    const g = window.__game, m = g.worldMap;
    if (!m.isOpen) g.openMap();
    const t = g.G.map.world.meta.landmarks.find((l) => l.id === id);
    m.setLayer(t.layer === 'under' ? 'under' : 'surface');
    m.lookAt(t.at[0], t.at[1], 900); m.redraw();
    const v = m.state().viewport; m.tapAt(v.w / 2, v.h / 2); m.redraw();
    const s = m.state();
    return { picked: s.picked, travel: s.travel };
  }, id);

  try {
    // ---- locked: a fresh journey ----
    const entered = await boot(true);
    console.log(JSON.stringify({ build: dist, size: `${w}x${h}`, entered }));
    if (!entered) throw new Error('could not enter the island');
    const book0 = await page.evaluate(() => { const b = window.__game.travelBook; return b.list.map((d) => ({ id: d.id, state: b.state(d.id) })); });
    check('on a fresh journey every fast-travel destination is locked', book0.length > 0 && book0.every((d) => d.state === 'locked'), { destinations: book0.map((d) => `${d.id}:${d.state}`) });
    let c = await card('ta_koro');
    await page.waitForTimeout(500); await page.evaluate(() => window.__game.worldMap.redraw()); await shot('1-locked');
    const mark = c.travel && c.travel.marks.find((q) => q.id === 'ta_koro');
    check('the map draws Ta-Koro locked, its card says so and offers no travel', c.picked === 'ta_koro' && !!mark && mark.state === 'locked' && /LOCKED/.test(c.travel.card) && c.travel.button === null, { card: c.travel && c.travel.card, button: c.travel && c.travel.button, mark });
    await page.evaluate(() => window.__game.closeMap());

    // ---- unlock: into Ta-Koro, on foot from its bridge ----
    const unlocked = await page.evaluate(async (KEY) => {
      const g = window.__game, T = g.CONFIG.matanui.travel;
      g.travel({ x: 858.5, z: 14.8, facing: -0.252 });
      g.step(30);
      const st = g.travelBook.state('ta_koro');
      let banner = '';
      for (let i = 0; i < Math.ceil(T.newsAfter * 60) + 20 && !/UNLOCKED/.test(banner); i++) { g.step(1); banner = document.getElementById('banner').textContent; }
      return { state: st, banner, record: localStorage.getItem(KEY), place: g.G.map.place.landmark && g.G.map.place.landmark.id };
    }, KEY);
    await shot('2-unlocked');
    check('walking into Ta-Koro unlocks it, tells him, and keeps it in the page\'s storage', unlocked.state === 'open' && /UNLOCKED/.test(unlocked.banner) && /ta_koro/.test(unlocked.record || ''), unlocked);

    // ---- offer: from Ga-Koro ----
    const before = await page.evaluate(() => {
      const g = window.__game, p = g.G.player;
      g.travel('ga_koro'); g.step(30);
      p.hp = Math.round(p.maxHp * 0.63);                        // (hurt earlier, not now: he travels as he is)
      if ('meter' in p) p.meter = Math.min(p.meterMax || 100, 37);
      return { at: [p.pos.x, p.pos.z].map((v) => +v.toFixed(1)), hp: p.hp, meter: p.meter, fighter: g.G.charId, place: g.G.map.place.landmark && g.G.map.place.landmark.id };
    });
    c = await card('ta_koro');
    await page.waitForTimeout(400); await page.evaluate(() => window.__game.worldMap.redraw()); await shot('3-offer');
    check('from Ga-Koro, Ta-Koro\'s card offers FAST TRAVEL', c.travel && c.travel.button === 'FAST TRAVEL' && !c.travel.card.includes('LOCKED'), { from: before.place, card: c.travel && c.travel.card, button: c.travel && c.travel.button });
    const asked = await page.evaluate(() => { const m = window.__game.worldMap; m.pressTravel(); return m.state().travel; });
    await shot('4-confirm');
    check('the first press asks first: TRAVEL TO TA-KORO? with CONFIRM, and nothing moves yet', asked.button === 'CONFIRM' && /TRAVEL TO TA-KORO\?/.test(asked.card) && asked.confirm === 'ta_koro', { card: asked.card, button: asked.button });

    // ---- travel ----
    const black = await page.evaluate(async () => {
      const g = window.__game, m = g.worldMap;
      m.pressTravel();                                           // CONFIRM
      await new Promise((r) => setTimeout(r, g.CONFIG.matanui.travel.fade * 1000 + 60));
      const veil = document.getElementById('travel-veil');
      return { mapOpen: m.isOpen, veil: veil.classList.contains('on'), name: document.getElementById('tv-name').textContent, travelling: !!g.G.travelling };
    });
    await shot('5-black');
    await page.waitForFunction(() => !window.__game.G.travelling, null, { timeout: 240000 });
    const after = await page.evaluate(() => {
      const g = window.__game, G = g.G, p = G.player, map = G.map, a = g.CONFIG.matanui.travel.places.find((q) => q.id === 'ta_koro');
      g.renderOnly();
      const first = g.renderStats ? g.renderStats() : null;
      const under = map.ground.height(p.pos.x, p.pos.z, p.pos.y + 1);
      const r = { at: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(2)), off: +Math.hypot(p.pos.x - a.arrive[0], p.pos.z - a.arrive[1]).toFixed(2), facing: +p.facing.toFixed(3),
        ground: +under.toFixed(2), hp: p.hp, meter: p.meter, fighter: G.charId, alive: p.alive, place: map.place.landmark && map.place.landmark.id, mode: G.mode, travelMs: G.travelMs, first };
      return r;
    });
    await shot('6-arrived');
    const later = await page.evaluate(() => {
      const g = window.__game, p = g.G.player;
      let low = Infinity;
      for (let i = 0; i < 180; i++) { g.step(1); low = Math.min(low, p.pos.y); }
      g.renderOnly();
      return { y: +p.pos.y.toFixed(2), low: +low.toFixed(2), alive: p.alive, stats: g.renderStats ? g.renderStats() : null };
    });
    await shot('7-three-seconds-later');
    check('CONFIRM closes the map and goes to black, naming the destination', !black.mapOpen && black.veil && black.name === 'TA-KORO', black);
    check(`he stands at Ta-Koro's arrival place (within ${NEAR_ARRIVAL} m), on the bridge's deck, facing the gate, and the island says he is at Ta-Koro`,
      after.off <= NEAR_ARRIVAL && Math.abs(after.at[1] - after.ground) < 0.3 && after.at[1] > 20 && Math.abs(after.facing + 0.252) < 0.05 && after.place === 'ta_koro' && after.mode === 'playing',
      { at: after.at, off: after.off, ground: after.ground, facing: after.facing, place: after.place, mode: after.mode, travelMs: after.travelMs });
    check('his health, fighter and meter are as they were', after.hp === before.hp && after.fighter === before.fighter && after.meter === before.meter && after.alive,
      { hp: [before.hp, after.hp], meter: [before.meter, after.meter], fighter: [before.fighter, after.fighter] });
    const tri0 = after.first && after.first.triangles, tri1 = later.stats && later.stats.triangles;
    check(`what he sees was built before the black cleared (the first frame within ${SAME_FRAME * 100} % of its triangles 3 s later)`, !!tri0 && !!tri1 && Math.abs(tri1 - tri0) / tri1 <= SAME_FRAME, { first: after.first, later: later.stats });
    check('he stands there 3 s without falling through or off', later.alive && later.low > after.at[1] - 0.5, { y: later.y, lowest: later.low, arrived: after.at[1] });

    // ---- blocked: an enemy at hand ----
    const blocked = await page.evaluate(async () => {
      const g = window.__game;
      g.spawnTonua(); g.step(20);
      const why = g.travelBlockNow();
      return { why, enemies: g.G.enemies.filter((e) => e.alive).length };
    });
    c = await card('ga_koro');
    await page.waitForTimeout(400); await page.evaluate(() => window.__game.worldMap.redraw()); await shot('8-blocked');
    const refused = await page.evaluate(async () => { const g = window.__game; g.closeMap(); const p = g.G.player, x = p.pos.x; const ok = await g.fastTravel('ga_koro'); return { ok, moved: Math.abs(g.G.player.pos.x - x) > 1 }; });
    check('with an enemy at hand, Ga-Koro\'s card says why and offers no travel, and travel refuses', !!blocked.why && c.travel && c.travel.button === null && /ENEMIES|FIGHT/.test(c.travel.card) && !refused.ok && !refused.moved,
      { why: blocked.why, card: c.travel && c.travel.card, refused });

    // ---- kept: a reload ----
    const kept = await boot(false) && await page.evaluate(() => { const b = window.__game.travelBook; return b.list.filter((d) => b.isOpen(d.id)).map((d) => d.id); });
    check('after a reload, the destinations unlocked are still unlocked', Array.isArray(kept) && kept.includes('ta_koro') && kept.includes('ga_koro'), { open: kept });
  } catch (e) {
    check('the run went through', false, { error: String(e && e.stack || e).slice(0, 600) });
  } finally {
    if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 12).join('\n'));
    await browser.close();
  }
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
