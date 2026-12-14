// MATA NUI - STREAMING AND FAST TRAVEL, in the built game (the performance-regression brief, sections 9 and 10:
// "Verify that the fast travel system does not permanently preload every village, keep unnecessary destination chunks
// active, duplicate world assets, trigger excessive background loading ... or leave obsolete resources resident after
// teleportation"; "Ensure destination terrain and collision geometry are correctly loaded before teleportation").
//
//   node tests/integration/world/streaming.spec.cjs [--dist=dist] [--size=844x390] [--rounds=2]
//
// Headless Chromium (SwiftShader), the game's own code. Every destination is unlocked (the travel book's own visit),
// then the same round of fast travels is made `rounds` times: Ta-Koro, Ga-Koro, Ta-Koro, Le-Koro, Onu-Koro, Ta-Koro,
// Po-Koro (a round ends away from Ta-Koro, so the next begins with a journey). At each arrival the game is read as the black clears, then again after 4 s of standing there
// (240 ticks; the ground lets go of a tile 3 s after it was last wanted). Checks:
//   arrival    he stands on the ground at each destination as the black clears, and the ground there is built
//   no stall   no shader is compiled, and no ground tile built, after the black has cleared (standing still)
//   let go     the ground tiles live 4 s after arriving are fewer than as he arrived (the place he left let go of)
//   no pile    on the second round the GPU's geometries and textures and the JS heap (after a full collection) are
//              no more than on the first at the same places (nothing kept or duplicated per travel)
//   far off    from Ga-Koro and Le-Koro the new Ta-Koro is drawn at its coarsest level only, its fires are off, and
//              its per-frame follow (village.js update) costs under 0.25 ms; under Onu-Koro's rock it is not drawn
// Each check prints one line, PASS or FAIL, and its numbers; then the observations (each travel's hidden work in ms,
// the counts at each stop). Exit code 1 on any FAIL.
const { chromium } = require('playwright');
const path = require('path');

const ROUND = ['ta_koro', 'ga_koro', 'ta_koro', 'le_koro', 'onu_koro', 'ta_koro', 'po_koro'];
const STAND = 240;            // ticks stood at each stop (4 s at 60 per s)
const PILE_GEOMETRIES = 0.05; // the second round's geometries at a place: at most 5 % over the first round's there
const PILE_HEAP = 0.10;       // the second round's heap at a place: at most 10 % over the first round's there
const FAR_UPDATE_MS = 0.25;   // the village's per-frame follow, from far off

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '844x390').split('x').map(Number);
  const rounds = Math.max(2, Number(flags.rounds || 2));
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  let failed = 0, passed = 0;
  const check = (name, ok, numbers) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(numbers)}`); if (ok) passed++; else failed++; };

  try {
    await page.goto('file://' + dist + '/index.html');
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
    const entered = await page.evaluate(async () => {
      const g = window.__game; g.manual = true;
      localStorage.removeItem('toaku.travel.matanui');
      const ok = await g.enterWorld('toaku', 'ta_beach');
      g.step(150);
      for (const d of g.travelBook.list) g.travelBook.visit(d.id);      // (every destination unlocked: the book's own way)
      return ok && g.travelBook.list.every((d) => g.travelBook.isOpen(d.id));
    });
    console.log(JSON.stringify({ build: dist, size: `${w}x${h}`, entered, rounds }));
    if (!entered) throw new Error('could not enter the island and unlock the destinations');

    const stops = [];
    for (let r = 0; r < rounds; r++) {
      for (let k = 0; k < ROUND.length; k++) {
        const id = ROUND[k];
        const s = await page.evaluate(async ({ id, STAND }) => {
          const g = window.__game, G = g.G, map = G.map, p = G.player, v = map.villages[0];
          const read = () => {
            const rs = g.renderStats();
            return { geometries: rs.geometries, textures: rs.textures, programs: rs.programs, tilesLive: map.tiles.stats.live, tilesBuilt: map.tiles.stats.built, settled: map.tiles.settled() };
          };
          const ok = await g.fastTravel(id);
          const arrived = { ...read(), travelMs: G.travelMs, at: [p.pos.x, p.pos.y, p.pos.z].map((q) => +q.toFixed(1)),
            ground: +map.ground.height(p.pos.x, p.pos.z, p.pos.y + 1).toFixed(2), place: map.place.landmark && map.place.landmark.id };
          g.step(STAND);
          const stood = read();
          // the village: what it draws from here, its fires, and what its per-frame follow costs (village.js update)
          const at = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          const t0 = performance.now();
          for (let i = 0; i < 200; i++) v.update(0, at, 1, 0);
          const updateMs = (performance.now() - t0) / 200;
          const village = { shown: v.group.visible, drawn: v.stats.drawn, triangles: v.stats.triangles, calls: v.stats.calls,
            levels: v.cells.map((c) => (c.level < 0 ? '-' : c.level)).join(''), finest: Math.min(...v.cells.map((c) => (c.raw < 0 ? 9 : c.raw))),
            fires: !!(v.fx && v.fx.flames && v.fx.flames.visible), updateMs: +updateMs.toFixed(4) };
          if (window.gc) { window.gc(); window.gc(); }
          const heapMB = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
          return { id, ok, arrived, stood, village, heapMB };
        }, { id, STAND });
        s.round = r; s.k = k;
        stops.push(s);
        console.log(`  r${r} ${id.padEnd(9)} ok=${s.ok} hidden ${s.arrived.travelMs} ms  tiles ${s.arrived.tilesLive} -> ${s.stood.tilesLive}  built +${s.stood.tilesBuilt - s.arrived.tilesBuilt}  programs ${s.arrived.programs} -> ${s.stood.programs}  geo ${s.stood.geometries}  tex ${s.stood.textures}  heap ${s.heapMB} MB  TK ${s.village.shown ? `${s.village.triangles} tris ${s.village.calls} calls fires ${s.village.fires}` : 'hidden'} upd ${s.village.updateMs} ms`);
      }
    }

    const all = stops.filter((s) => s.ok);
    check('every fast travel of every round arrived', all.length === stops.length, { travels: stops.length, arrived: all.length, failed: stops.filter((s) => !s.ok).map((s) => `r${s.round}:${s.id}`) });
    const offGround = all.filter((s) => Math.abs(s.arrived.at[1] - s.arrived.ground) > 0.3 || s.arrived.place !== s.id || !s.arrived.settled);
    check('as the black clears he stands on the ground at the destination, and the ground there is built (nothing queued)', offGround.length === 0,
      { bad: offGround.map((s) => ({ id: s.id, at: s.arrived.at, ground: s.arrived.ground, place: s.arrived.place, settled: s.arrived.settled })) });
    const compiled = all.filter((s) => s.stood.programs !== s.arrived.programs);
    check('no shader is compiled after the black has cleared', compiled.length === 0, { stops: compiled.map((s) => `r${s.round}:${s.id} ${s.arrived.programs}->${s.stood.programs}`) });
    const builtAfter = all.filter((s) => s.stood.tilesBuilt !== s.arrived.tilesBuilt);
    check('no ground tile is built after the black has cleared while he stands there', builtAfter.length === 0, { stops: builtAfter.map((s) => `r${s.round}:${s.id} +${s.stood.tilesBuilt - s.arrived.tilesBuilt}`) });
    const kept = all.filter((s) => s.stood.tilesLive >= s.arrived.tilesLive);
    check('4 s after arriving fewer ground tiles are live than as he arrived (the place left is let go)', kept.length === 0, { stops: all.map((s) => `${s.id} ${s.arrived.tilesLive}->${s.stood.tilesLive}`) });
    const pile = [];
    for (const s of all.filter((q) => q.round === rounds - 1)) {
      const first = all.find((q) => q.round === 0 && q.k === s.k);
      if (!first) continue;
      if (s.stood.geometries > first.stood.geometries * (1 + PILE_GEOMETRIES) || s.stood.textures > first.stood.textures
        || (s.heapMB !== null && first.heapMB !== null && s.heapMB > first.heapMB * (1 + PILE_HEAP))) pile.push({ id: s.id, geo: [first.stood.geometries, s.stood.geometries], tex: [first.stood.textures, s.stood.textures], heap: [first.heapMB, s.heapMB] });
    }
    check(`on round ${rounds} the GPU's geometries (+${PILE_GEOMETRIES * 100} %), textures (+0) and the heap (+${PILE_HEAP * 100} %) are no more than on round 1 at the same places`, pile.length === 0,
      { over: pile, ta_koro: all.filter((s) => s.id === 'ta_koro').map((s) => ({ r: s.round, geo: s.stood.geometries, tex: s.stood.textures, heap: s.heapMB })) });
    const far = all.filter((s) => s.id === 'ga_koro' || s.id === 'le_koro');
    const lod3 = await page.evaluate(() => { const v = window.__game.G.map.villages[0], nl = v.meta.lodFar.length; return { last: nl - 1, tris: v.cells.reduce((a, c) => a + (c.def.lods[nl - 1] || 0), 0) }; });
    const badFar = far.filter((s) => !(s.village.finest >= lod3.last && s.village.triangles <= lod3.tris && !s.village.fires && s.village.updateMs < FAR_UPDATE_MS));
    check(`from Ga-Koro and Le-Koro Ta-Koro is drawn at its coarsest level only (<= ${lod3.tris} triangles), its fires are off, and its follow costs < ${FAR_UPDATE_MS} ms`, far.length > 0 && badFar.length === 0,
      { stops: far.map((s) => ({ id: s.id, finest: s.village.finest, triangles: s.village.triangles, calls: s.village.calls, fires: s.village.fires, updateMs: s.village.updateMs })) });
    const under = all.filter((s) => s.id === 'onu_koro');
    check('under Onu-Koro\'s rock Ta-Koro is not drawn', under.length > 0 && under.every((s) => !s.village.shown), { stops: under.map((s) => ({ shown: s.village.shown })) });
    // the village's geometry as it goes to the GPU when drawn (its arrays are the GPU's: village.js cellMesh), by level
    // and kind - every level is built at load and kept, so this is what stays resident once each level has been drawn
    const vmem = await page.evaluate(() => {
      const v = window.__game.G.map.villages[0], bytes = {}, seen = new Set();
      v.group.traverse((o) => {
        if (!o.isMesh || !o.geometry || seen.has(o.geometry)) return;
        seen.add(o.geometry);
        const geo = o.geometry, parts = (o.name || '').split(':');
        let b = geo.index ? geo.index.array.byteLength : 0;
        for (const k in geo.attributes) b += geo.attributes[k].array.byteLength;
        const key = parts.length >= 4 && parts[1] === 'group' ? `group L${parts[3]}` : parts.length === 3 ? `cell L${parts[2]}` : (o.name || 'other');
        bytes[key] = (bytes[key] || 0) + b;
      });
      const mb = {};
      for (const k of Object.keys(bytes).sort()) mb[k] = +(bytes[k] / 1048576).toFixed(2);
      return { geometryMB: mb, totalMB: +(Object.values(bytes).reduce((a, q) => a + q, 0) / 1048576).toFixed(2) };
    });
    console.log('VILLAGE GEOMETRY ' + JSON.stringify(vmem));
    console.log('OBSERVED ' + JSON.stringify({ hiddenMs: all.map((s) => `${s.id}:${s.arrived.travelMs}`), takoro: all.filter((s) => s.id === 'ta_koro').map((s) => ({ r: s.round, tris: s.village.triangles, calls: s.village.calls, levels: s.village.levels, updateMs: s.village.updateMs })) }));
  } catch (e) {
    check('the run went through', false, { error: String(e && e.stack || e).slice(0, 600) });
  } finally {
    if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 12).join('\n'));
    await browser.close();
  }
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
