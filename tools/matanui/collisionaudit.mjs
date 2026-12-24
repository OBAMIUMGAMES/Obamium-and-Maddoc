// MATA NUI - collision audit: does what stops a body match what is drawn? (post-alpha device test, issue 3: invisible
// walls and wrong collisions.) The game's own ground rules (src/js/world/ground.js) and the island's own kits, as
// exported (assets/world), without a browser: src/js/world/collisionAudit.js does the measuring.
//
//   node tools/matanui/collisionaudit.mjs [--site=id[,id]] [--props] [--json=out.json] [--strict] [--list=n] [--dir=path]
//
// For every site of island.json `structures` (its pieces drawn at their finest level, its solid things and decks
// handed to the ground rules as the game hands them, and every other site's too):
//   stops     bodies of each size (a villager, a Bohrok, Super Tahu, Toaku, Dreadnought) stood at every place about
//             what is drawn and stepped every way: the stops nothing drawn accounts for (INVISIBLE: a solid thing
//             that holds a body short of anything drawn, a deck's side where nothing is drawn, a deck's railed edge
//             or deep water where the drawn floor goes on), and the deep-water barriers (water or an edge over it a
//             body may not go into: there is no swimming yet) apart
//   decks     each deck against the drawn floor under it: walked on air, floating over it or sunk in it, the
//             terrain rising through it
//   solids    each solid thing's outline against what is drawn
// With --props, each tree's and rock's solid (its fitted pieces, or its circle) against its drawn model on level
// ground (at its smallest, usual and largest size). With --placed[=model,...], every placed rock and giant (every
// prop with fitted pieces, and every rock) against its own drawn model and its neighbours' where it stands: on the
// island's ground, beside the other solids, out of deep water. Observations, one block per site; --json writes them
// all. With --strict it exits 1 if anything INVISIBLE was found.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { groundObstacle, groundDeck, mergeSite } from '../../src/js/world/structuresData.js';
import { parseKit, parseProps, forEachNear, propSolids, propTiers, propSeat, propObstacles, propReach, pieceNear } from '../../src/js/world/propsData.js';
import { parseLandmark, drawnParts } from '../../src/js/world/landmarksData.js';
import { Drawn, trianglesOf, probeSite, reachable, cluster, checkDecks, checkObstacles, checkPlaced, holders, AUDIT } from '../../src/js/world/collisionAudit.js';
import { CONFIG } from '../../src/js/config.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
// (--dir: an island exported elsewhere, a candidate checked before it replaces the one the game loads)
const dir = typeof flags.dir === 'string' ? resolve(flags.dir) : resolve(root, 'assets/world/matanui');
const only = typeof flags.site === 'string' ? flags.site.split(',') : null;
const LIST = Number(flags.list || 8);

/** The island as the game builds it: its ground rules with every site's decks and solid things. */
export function loadIsland() {
  const meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8'));
  const file = (name) => new Uint8Array(readFileSync(`${dir}/${name}.bin`));
  const world = decodeWorld(meta, { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions'), sky: file('sky') });
  const ground = new Ground(world, CONFIG.matanui.ground);
  const owner = new Map();             // a stored deck or solid thing -> { site, kind, i, src }
  const sites = meta.structures.sites.map((s) => {
    const obstacles = (s.obstacles || []).map((o, i) => { const k = ground.addObstacle(groundObstacle(o, ground.terrain(o.x, o.z))); owner.set(k, { site: s.id, kind: 'solid', i, src: o }); return k; });
    const decks = [];
    (s.decks || []).forEach((d, i) => { const k = ground.addDeck(groundDeck(d)); for (const one of [].concat(k)) { owner.set(one, { site: s.id, kind: 'deck', i, src: d }); decks.push(one); } });
    return { def: s, obstacles, decks };
  });
  const kits = new Map();
  for (const name of meta.structures.kits) if (name !== 'lm') kits.set(name, parseKit(new Uint8Array(readFileSync(resolve(root, `assets/world/kits/${name}.glb`)))));
  // (`lm`: the landmarks, a file each, read when a piece first asks for it)
  const lm = new Map();
  kits.set('lm', { get(id) {
    if (!lm.has(id)) lm.set(id, { lods: [[...drawnParts(parseLandmark(new Uint8Array(readFileSync(resolve(root, `assets/world/landmarks/${id}.glb`)))))].filter(([, e]) => e.lods[0]).map(([material, e]) => ({ material, color: new Uint8Array(e.lods[0].position.length / 3 * 4), ...e.lods[0] }))] });
    return lm.get(id);
  } });
  return { meta, world, ground, sites, kits, owner };
}

/**
 * What is drawn of a site: its pieces at their finest level, in the world (the halo of a lamp is light, not a thing),
 * with `others` (pieces of the sites beside it that stand in its ground: the cavern's mouth inside the gate's).
 */
export function drawnOf(site, kits, others = []) {
  const byKit = new Map();
  for (const p of site.pieces.concat(others)) {
    const kit = p.m.slice(0, p.m.indexOf('/'));
    if (!byKit.has(kit)) byKit.set(kit, []);
    byKit.get(kit).push({ ...p, m: p.m.slice(kit.length + 1) });
  }
  const parts = [];
  for (const [kitName, pieces] of byKit) {
    const kit = kits.get(kitName);
    if (!kit) continue;
    const merged = mergeSite(pieces, (name) => { const m = kit.get(name); return (m && m.lods[0]) || null; });
    for (const [material, a] of merged) if (material !== 'halo') parts.push(a);
  }
  return new Drawn(trianglesOf(parts));
}

const BODIES = [['villager', CONFIG.tonua.radius], ['bohrok', 0.62], ['super tahu', CONFIG.tahu.radius], ['toaku', CONFIG.toaku.radius], ['dreadnought', CONFIG.dreadnought.radius]];
const bodyOf = (r) => (BODIES.find((b) => b[1] === r) || ['?'])[0];
const f1 = (v) => v.toFixed(1), f2 = (v) => v.toFixed(2);

function main() {
  const t0 = Date.now();
  const island = loadIsland();
  const { ground, sites, kits, owner } = island;
  const radii = BODIES.map((b) => b[1]);
  const report = { sites: [], props: [] };
  let invisibleTotal = 0;
  const marks = JSON.parse(readFileSync(resolve(root, 'assets/world/landmarks/landmarks.json'), 'utf8')).landmarks;
  for (const site of sites) {
    const s = site.def;
    if (only && !only.includes(s.id)) continue;
    // (its own trees, drawn with the island's plants, and the landmarks that stand in it by themselves)
    if (s.trees && s.trees.length && !kits.has('flora')) kits.set('flora', parseKit(new Uint8Array(readFileSync(resolve(root, 'assets/world/kits/flora.glb')))));
    const trees = (s.trees || []).map((q) => {
      const m = island.meta.props.models.find((e) => e.name === q.m), k = m.scale[0] + (m.scale[1] - m.scale[0]) * q.size;
      return { m: `flora/${q.m}`, x: q.x, z: q.z, y: propSeat(m, q.x, q.z, k, q.yaw, (x, z) => ground.terrain(x, z), ground.world?.field) + (q.up || 0), yaw: q.yaw, s: k };
    }).concat(marks.filter((l) => l.at && Math.hypot(l.at[0] - s.at[0], l.at[2] - s.at[1]) < s.radius).map((l) => ({ m: `lm/${l.id}`, x: l.at[0], y: l.at[1], z: l.at[2], yaw: l.yaw || 0 })));
    let drawn = drawnOf(s, kits, trees);
    const b = drawn.bounds, area = { x0: b.x0 - 3, z0: b.z0 - 3, x1: b.x1 + 3, z1: b.z1 + 3 };
    // what other sites draw in its ground is drawn too: their solids stop bodies here, fitted to their own pieces
    const others = sites.filter((o) => o !== site).flatMap((o) => o.def.pieces)
      .filter((p) => p.x > area.x0 - 20 && p.x < area.x1 + 20 && p.z > area.z0 - 20 && p.z < area.z1 + 20);
    if (others.length) drawn = drawnOf(s, kits, trees.concat(others));
    const known = reachable(ground, area, AUDIT.grid, s.decks.map((d) => [d.x, d.z]));                            // (where a body can get to: probed, and outlines checked, only there)
    const { tried, stops } = probeSite(ground, drawn, area, radii, { known });
    const label = (o) => { const w = owner.get(o); return w ? `${w.site === s.id ? '' : `${w.site} `}${w.kind} #${w.i}${w.src.id ? ` ${w.src.id}` : ''}` : 'a tree or rock'; };
    // the invisible stops, gathered: a held body by what held it, a step by why
    const invisible = stops.filter((q) => q.invisible);
    const clusters = cluster(invisible, (q) => (q.why === 'held' ? `held by ${q.holders.map(label).join(' + ') || '?'}` : q.why), 1.2);
    invisibleTotal += clusters.length;
    const water = cluster(stops.filter((q) => !q.invisible && q.under === 'deep-water'), (q) => q.why, 1.2);
    const lava = stops.filter((q) => !q.invisible && q.under === 'lava').length;
    const drop = cluster(stops.filter((q) => !q.invisible && q.under === 'drop'), (q) => `${q.why}${q.marked ? ' (marked)' : ''}`, 1.2);
    const decks = checkDecks(ground, drawn, site.decks);
    const solids = checkObstacles(ground, drawn, site.obstacles, { known });
    console.log(`\n${s.id}: ${s.pieces.length} pieces (${drawn.count} triangles drawn), ${site.obstacles.length} solid things, ${site.decks.length} deck stretches; ${tried} steps tried, ${stops.length} stopped`);
    console.log(`  INVISIBLE: ${clusters.length} place(s) where a body is stopped by nothing drawn`);
    for (const c of clusters.slice(0, LIST)) {
      const q = c.items, bodies = [...new Set(q.map((r) => bodyOf(r.radius)).filter((n) => n !== '?'))];
      const worst = q.reduce((m, r) => Math.max(m, r.why === 'held' ? r.gap : r.run || 0), 0);
      console.log(`    ${c.key.padEnd(44)} ${String(c.n).padStart(4)} stops about (${f1(c.x)}, ${f1(c.z)}) feet ${f2(c.y)} m, over ${f1(Math.max(c.x1 - c.x0, c.z1 - c.z0))} m; ${q[0].why === 'held' ? `gap up to ${f2(worst)} m` : `drawn floor goes on ${f2(worst)} m`}${bodies.length ? `; ${bodies.join(', ')}` : ''}`);
    }
    if (clusters.length > LIST) console.log(`    ... and ${clusters.length - LIST} more`);
    const edge = (cs) => cs.reduce((t, c) => t + Math.max(c.x1 - c.x0, c.z1 - c.z0, 0.5), 0);
    console.log(`  deep-water barriers (real: no swimming yet): ${water.length} stretch(es), about ${f1(edge(water))} m of edge${water.length ? `; ${water.slice(0, 4).map((c) => `${c.key} at (${f1(c.x)}, ${f1(c.z)})`).join('; ')}` : ''}`);
    console.log(`  other edges kept: ${drop.length} over a drop (${drop.filter((c) => c.key.includes('marked')).length} with something drawn at them), ${lava} stops at lava`);
    const badDecks = decks.filter((d) => d.air || d.off || d.through);
    console.log(`  decks: ${decks.length} checked, ${badDecks.length} with samples on air, off the drawn floor by more than ${AUDIT.deckTol} m (${AUDIT.deckTol * 2} sloping) or under the terrain`);
    for (const d of badDecks.slice(0, LIST)) {
      const k = d.deck;
      console.log(`    ${label(k).padEnd(34)} ${k.shape.padEnd(5)} ${String(d.n).padStart(4)} samples: on air ${String(d.air).padStart(4)}, off ${String(d.off).padStart(4)}, terrain through ${String(d.through).padStart(4)}; worst ${d.worst >= 0 ? '+' : ''}${f2(d.worst)} m${d.at ? ` at (${f1(d.at[0])}, ${f1(d.at[1])})` : ''}`);
    }
    const badSolids = solids.filter((o) => o.open);
    console.log(`  solid things: ${solids.length} walked round, ${badSolids.length} stand off what is drawn by more than ${AUDIT.tol} m somewhere`);
    for (const o of badSolids.sort((p, q) => q.open - p.open).slice(0, LIST)) {
      const k = o.obstacle, size = k.shape === 'circle' ? `r ${f2(k.r)}`
        : k.shape === 'poly' ? `${f2(Math.max(...k.px) - Math.min(...k.px))} x ${f2(Math.max(...k.pz) - Math.min(...k.pz))}`   // (its outline's extent)
          : `${f2(k.hx * 2)} x ${f2(k.hz * 2)}`;
      console.log(`    ${label(k).padEnd(34)} ${k.shape.padEnd(6)} ${size.padEnd(12)} at (${f1(k.x)}, ${f1(k.z)}): ${o.open} of ${o.n} samples open, widest ${f2(o.worst)} m${o.at ? ` at (${f1(o.at[0])}, ${f1(o.at[1])}) feet ${f2(o.at[2])}` : ''}`);
    }
    report.sites.push({
      id: s.id, tried, stopped: stops.length,
      // (worst: a held body's widest gap to what is drawn, or how far the drawn floor goes on past a barred step)
      invisible: clusters.map((c) => ({ key: c.key, why: c.items[0].why, n: c.n, at: [c.x, c.y, c.z], box: [c.x0, c.z0, c.x1, c.z1], bodies: [...new Set(c.items.map((r) => bodyOf(r.radius)))],
        worst: c.items.reduce((m, r) => Math.max(m, r.why === 'held' ? r.gap : r.run || 0), 0) })),
      water: water.map((c) => ({ key: c.key, n: c.n, at: [c.x, c.y, c.z], box: [c.x0, c.z0, c.x1, c.z1] })),
      decks: badDecks.map((d) => ({ deck: label(d.deck), n: d.n, air: d.air, off: d.off, through: d.through, worst: d.worst, at: d.at })),
      solids: badSolids.map((o) => ({ solid: label(o.obstacle), n: o.n, open: o.open, worst: o.worst, at: o.at })),
    });
  }
  // the kits' models at their finest level, drawn in their own frame at size 1 (once each)
  const propKits = new Map(), drawnModels = new Map();
  const drawnModel = (m) => {
    const key = `${m.kit}/${m.name}`;
    if (!drawnModels.has(key)) {
      if (!propKits.has(m.kit)) propKits.set(m.kit, parseKit(new Uint8Array(readFileSync(resolve(root, `assets/world/kits/${m.kit}.glb`)))));
      const model = propKits.get(m.kit).get(m.name);
      let d = null;
      if (model) {
        const tri = trianglesOf(model.lods[0]);
        d = new Drawn(tri, 1);
        d.top = 0;                                                   // (its height: props.js takes the kit's, modelExtent)
        for (let k = 1; k < tri.length; k += 3) d.top = Math.max(d.top, tri[k]);
      }
      drawnModels.set(key, d);
    }
    return drawnModels.get(key);
  };
  /** Prop obstacles as checkPlaced's pieces: each outline (a circle as a 32-gon; the ground keeps a poly's as px, pz) with the feet it stops. */
  const asPieces = (obstacles) => obstacles.map((o) => ({
    points: o.shape !== 'poly' ? Array.from({ length: 32 }, (_, i) => { const a = -(i / 32) * Math.PI * 2; return [o.x + Math.sin(a) * o.r, o.z + Math.cos(a) * o.r]; })
      : o.points || Array.from(o.px, (x, i) => [x, o.pz[i]]),
    f0: o.f0 === undefined ? -Infinity : o.f0, f1: o.f1 === undefined ? Infinity : o.f1,
  }));
  if (flags.props) {
    console.log("\nprops: each tree's and rock's solid (its pieces, or its circle) against its model on level ground (size: smallest, middle, largest)");
    const flat = () => 0, nowhere = () => false;
    for (const m of island.meta.props.models) {
      if (!m.collider) continue;
      const drawn = drawnModel(m);
      if (!drawn) { console.log(`  ${m.kit}/${m.name}: no model`); continue; }
      const mid = m.scale[0] <= 1 && m.scale[1] >= 1 ? 1 : (m.scale[0] + m.scale[1]) / 2;
      const at = [m.scale[0], mid, m.scale[1]].map((s) => {
        const pieces = asPieces(propObstacles(m, 0, 0, s, 0, 0, drawn.top, CONFIG.matanui.props.stepOver));
        const r = checkPlaced(drawn, pieces, { x: 0, z: 0, s, yaw: 0, y: 0, top: drawn.top, stepOver: CONFIG.matanui.props.stepOver }, flat, nowhere);
        return { s, max: r.max, open: r.open, n: r.n };
      });
      const open = at.some((a) => a.open);
      const tiers = propTiers(m), n = tiers ? tiers.reduce((t, q) => t + q.parts.length, 0) : 0;
      const kind = tiers ? `${n} piece${n > 1 ? 's' : ''}${tiers.length > 1 ? `/${tiers.length}` : ''}` : `circle ${f2(m.collider)}`;
      console.log(`  ${`${m.kit}/${m.name}`.padEnd(26)} ${kind.padEnd(12)}: ${at.map((a) => `x${f2(a.s)} gap max ${f2(a.max)}${a.open ? ` (${a.open}/${a.n} open)` : ''}`).join(' | ')}${open ? '  <- stands off its model' : ''}`);
      report.props.push({ model: `${m.kit}/${m.name}`, solid: kind, at });
      if (open) invisibleTotal++;
    }
  }
  if (flags.placed) {
    const want = typeof flags.placed === 'string' ? flags.placed.split(',') : null;
    const models = island.meta.props.models;
    const P = parseProps(new Uint8Array(readFileSync(`${dir}/props.bin`)), island.meta.props, island.meta.grid);
    const height = (x, z) => ground.terrain(x, z), near = pieceNear(height, { decks: (x, z, lo, hi) => ground.deckBetween(x, z, lo, hi) });
    // every collidable prop solid in the ground, as the game makes them (props.js "solid": propsData propObstacles)
    const own = new Map();
    for (let i = 0; i < P.count; i++) {
      const m = models[P.model(i)];
      if (!m || !m.collider) continue;
      const x = P.x(i), z = P.z(i), s = P.size(i), yaw = P.yaw(i), y = propSeat(m, x, z, s, yaw, height, ground.field) + P.lift(i);
      const d = drawnModel(m);
      own.set(i, { y, obstacles: new Set(propObstacles(m, x, z, s, yaw, y, d ? d.top : m.top || 6, CONFIG.matanui.props.stepOver, near).map((o) => ground.addObstacle(o))) });
    }
    const checked = (m) => (want ? want.some((w) => `${m.kit}/${m.name}`.includes(w)) : propSolids(m) || m.class === 'rock');
    const most = Math.max(...models.filter((m) => m.collider).map((m) => propReach(m) * m.scale[1]));
    const per = new Map();
    let walls = 0;
    console.log(`\nplaced props: each rock's and giant's solid where it stands, against what is drawn there (open: no drawn thing within ${AUDIT.tol} m of a body's band)`);
    for (const [i, me] of own) {
      const m = models[P.model(i)];
      if (!checked(m)) continue;
      const drawn = drawnModel(m);
      if (!drawn) continue;
      const x = P.x(i), z = P.z(i), s = P.size(i), yaw = P.yaw(i);
      const skip = (px, pz, feet) => ground._wet(px, pz, feet + 0.01) || holders(ground, px, pz, 0.01, feet).some((o) => !me.obstacles.has(o));
      // the drawn neighbours: their own models where they stand (a cliff of a formation, the boulder at its foot)
      const others = (px, pz, y0, y1, reach) => {
        let best = Infinity;
        forEachNear(P, px, pz, reach + most, (j) => {
          if (j === i || best === 0) return;
          const n = models[P.model(j)], d = n && n.collider ? drawnModel(n) : null, them = own.get(j);
          if (!d || !them) return;
          const sj = P.size(j), c = Math.cos(P.yaw(j)), sn = Math.sin(P.yaw(j));
          const wx = (px - P.x(j)) / sj, wz = (pz - P.z(j)) / sj, lx = wx * c - wz * sn, lz = wx * sn + wz * c;
          const m0 = (y0 - them.y) / sj, m1 = (y1 - them.y) / sj;
          const g = d.covered(lx, lz, m0, m1 + 1 / sj) ? 0 : d.gap(lx, lz, m0, m1, reach / sj) * sj;
          if (g < best) best = g;
        });
        return best;
      };
      const r = checkPlaced(drawn, asPieces([...me.obstacles]), { x, z, s, yaw, y: me.y, top: drawn.top, stepOver: CONFIG.matanui.props.stepOver }, height, skip, others);
      const key = `${m.kit}/${m.name}`;
      if (!per.has(key)) per.set(key, { n: 0, samples: 0, open: 0, walls: 0, worst: [] });
      const q = per.get(key);
      q.n++; q.samples += r.n; q.open += r.open;
      if (r.open >= 2) { q.walls++; walls++; q.worst.push({ x, z, s, open: r.open, n: r.n, max: r.max, at: r.at }); }
    }
    for (const [key, q] of per) {
      q.worst.sort((a, b) => b.open - a.open || b.max - a.max);
      console.log(`  ${key.padEnd(26)} ${String(q.n).padStart(5)} placed: ${String(q.open).padStart(5)} of ${String(q.samples).padStart(6)} samples open (${f1((100 * q.open) / Math.max(1, q.samples))}%), ${q.walls} with 2 or more${q.worst.length ? `; worst at (${f1(q.worst[0].x)}, ${f1(q.worst[0].z)}) x${f2(q.worst[0].s)}: ${q.worst[0].open}/${q.worst[0].n} open, widest ${f2(q.worst[0].max)} m` : ''}`);
      report.placed = report.placed || [];
      report.placed.push({ model: key, placed: q.n, samples: q.samples, open: q.open, walls: q.walls, worst: q.worst.slice(0, 5) });
    }
    console.log(`  ${walls} placed prop(s) with 2 or more open samples`);
  }
  if (flags.json) writeFileSync(flags.json, JSON.stringify(report, null, 1));
  console.log(`\n${invisibleTotal} invisible place(s) in all; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (flags.strict && invisibleTotal) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
