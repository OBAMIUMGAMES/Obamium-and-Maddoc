// What a village draws, as triangles of the world: for the checks that look at all of it (gapcheck.mjs, loosecheck.mjs).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), A = resolve(here, '../../assets/world');

// ---- what is drawn, as triangles of the world
/** Every triangle of a village at its finest level: {tris, own (its part), names, centre, radius}. `trees`: the site's own trees with it. */
export async function gather(flags, SKIP, trees = false) {
  const { decodeWorld } = await import('../../src/js/world/worldData.js');
  const { Ground } = await import('../../src/js/world/ground.js');
  const { CONFIG } = await import('../../src/js/config.js');
  const { parseLandmark, drawnParts } = await import('../../src/js/world/landmarksData.js');
  const { parseKit, propSeat } = await import('../../src/js/world/propsData.js');
  const tris = [], own = [], names = [];
  let lo = [1e9, 1e9], hi = [-1e9, -1e9];
  const add = (name, position, index, p) => {
    const k = p.s || 1, c = Math.cos(p.yaw || 0) * k, s = Math.sin(p.yaw || 0) * k, id = names.length;
    names.push({ name, p });
    const at = (i) => { const x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2]; return [p.x + x * c + z * s, p.y + y * k, p.z - x * s + z * c]; };
    for (let j = 0; j < index.length; j += 3) { tris.push(...at(index[j]), ...at(index[j + 1]), ...at(index[j + 2])); own.push(id); }
  };
  let centre, radius;
  if (flags.site === 'onu_koro' || flags.site === 'onu') {
    const { parseGeo } = await import('../../src/js/world/underworld.js');
    const { unzlibSync } = await import('three/examples/jsm/libs/fflate.module.js');
    const meta = JSON.parse(readFileSync(`${A}/onu/onu.json`, 'utf8')), raw = new Uint8Array(readFileSync(`${A}/onu/geo.bin`));
    const bytes = raw[0] === 0x78 ? unzlibSync(raw) : raw;
    for (const g of parseGeo(bytes, meta.underground.geo)) if (g.level === 0 && !SKIP.test(g.material)) add(`${g.material} ${g.cell.join(',')}`, g.geometry.attributes.position.array, g.geometry.index.array, { x: 0, y: 0, z: 0 });
    centre = [0, 0]; radius = 64;
  } else {
    const dir = `${A}/matanui`, meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8')), file = (n) => new Uint8Array(readFileSync(`${dir}/${n}.bin`));
    const ground = new Ground(decodeWorld(meta, { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions'), sky: file('sky') }), CONFIG.matanui.ground);
    const list = JSON.parse(readFileSync(`${A}/landmarks/landmarks.json`, 'utf8')).landmarks, site = meta.structures.sites.find((s) => s.id === flags.site);
    const kits = new Map(), parts = new Map();
    const partsOf = (m) => {
      if (parts.has(m)) return parts.get(m);
      const [kit, id] = m.split('/');
      let q = [];
      if (kit === 'lm') q = [...drawnParts(parseLandmark(new Uint8Array(readFileSync(`${A}/landmarks/${id}.glb`))))].filter(([, e]) => e.lods[0]).map(([material, e]) => ({ material, ...e.lods[0] }));
      else { if (!kits.has(kit)) kits.set(kit, parseKit(new Uint8Array(readFileSync(`${A}/kits/${kit}.glb`)))); q = kits.get(kit).get(id)?.lods[0] || []; }
      q = q.filter((e) => !SKIP.test(e.material));
      parts.set(m, q);
      return q;
    };
    let put;
    if (flags.landmark) {
      const l = list.find((q) => q.id === flags.landmark);
      if (!l || !l.at) throw new Error(`no landmark ${flags.landmark} with a place of its own`);
      put = [{ m: `lm/${l.id}`, x: l.at[0], y: l.at[1], z: l.at[2], yaw: l.yaw }];
    } else {
      if (!site) throw new Error(`--site= one of: ${meta.structures.sites.map((s) => s.id).join(', ')}, onu_koro`);
      put = [...site.pieces, ...list.filter((l) => l.at && Math.hypot(l.at[0] - site.at[0], l.at[2] - site.at[1]) < site.radius).map((l) => ({ m: `lm/${l.id}`, x: l.at[0], y: l.at[1], z: l.at[2], yaw: l.yaw }))];
    }
    if (trees) for (const q of site?.trees || []) {
      const m = meta.props.models.find((e) => e.name === q.m), s = m.scale[0] + (m.scale[1] - m.scale[0]) * q.size;
      put.push({ m: `flora/${q.m}`, x: q.x, z: q.z, y: propSeat(m, q.x, q.z, s, q.yaw, (x, z) => ground.terrain(x, z), ground.world?.field) + (q.up || 0), yaw: q.yaw, s });
    }
    put.forEach((p, i) => { for (const e of partsOf(p.m)) add(`${p.m.replace('lm/', '')}#${i} ${e.material}`, e.position, e.index, p); });
    if (site) {                                                                    // (the cliffs' modules it stands on or among: cliffs.js)
      const K = parseKit(new Uint8Array(readFileSync(`${A}/kits/cliffs.glb`)));
      for (const q of (meta.cliffs || []).flatMap((e) => e.pieces)) {
        if (Math.hypot(q.x - site.at[0], q.z - site.at[1]) > site.radius + 20) continue;
        for (const e of K.get(`cliff_${q.m}`)?.lods[Number(flags.cliffs || 0)] || []) add(`cliff ${q.m}`, e.position, e.index, q);
      }
    }
    centre = site ? site.at : [put[0].x, put[0].z]; radius = site ? site.radius : 90;
    for (let i = 0; i < tris.length; i += 3) { lo = [Math.min(lo[0], tris[i]), Math.min(lo[1], tris[i + 2])]; hi = [Math.max(hi[0], tris[i]), Math.max(hi[1], tris[i + 2])]; }
    const c = 2, id = names.length, h = (x, z) => ground.terrain(x, z);
    names.push({ name: 'the island\'s ground', p: { x: 0, y: 0, z: 0 } });
    for (let x = lo[0] - 20; x < hi[0] + 20; x += c) for (let z = lo[1] - 20; z < hi[1] + 20; z += c) {
      const a = [x, h(x, z), z], b = [x + c, h(x + c, z), z], d = [x, h(x, z + c), z + c], e = [x + c, h(x + c, z + c), z + c];
      tris.push(...a, ...d, ...e, ...a, ...e, ...b); own.push(id, id);
    }
  }
  if (flags.at) centre = flags.at.split(',').map(Number);
  if (flags.radius) radius = Number(flags.radius);
  return { tris, own, names, centre, radius };
}
