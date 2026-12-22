/**
 * Leaves the models nothing places out of a kit's .glb (tools/build-web.mjs): the kits are made whole (their generators
 * write every module), the game carries only what the island's data or the game's code names. The .glb that comes out
 * has the same layout, with the left-out nodes, their meshes and their bytes gone.
 */

/** Every name the island's listing gives, as a kit's models are called there: `oak`; `koro_ko/hut_a`; `m` of a cliff piece, `cliff_<m>`. */
export function namesIn(value, out = new Set()) {
  if (typeof value === 'string') out.add(value);
  else if (Array.isArray(value)) for (const v of value) namesIn(v, out);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) { out.add(k); if (k === 'm' && typeof v === 'string') out.add(`cliff_${v}`); namesIn(v, out); }
  return out;
}
/** Every quoted name in a source text. */
export function namesQuoted(text, out = new Set()) { for (const m of text.matchAll(/['"`]([\w-]+)['"`]/g)) out.add(m[1]); return out; }

/**
 * @param {Uint8Array} glb a kit: nodes `<model>__lod<k>`, one buffer
 * @param {Set<string>} used the names in use: a model's own, or `<kit>/<model>`
 * @param {string} [id] the kit
 * @returns {{bytes:Uint8Array, dropped:string[]}}
 */
export function pruneKit(glb, used, id = '') {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const jsonLen = dv.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)));
  const bin = glb.subarray(20 + jsonLen + 8), base = (n) => String(n.name).replace(/__lod\d+$/, '');
  const goes = (n) => n.mesh !== undefined && /__lod\d+$/.test(n.name) && !used.has(base(n)) && !used.has(`${id}/${base(n)}`) && !n.children;
  const dropped = [...new Set(doc.nodes.filter(goes).map(base))];
  if (!dropped.length || doc.skins || doc.animations) return { bytes: glb, dropped: [] };
  /** Keep `list`'s entries that `keep` holds; gives old index -> new. */
  const sift = (key, keep) => { const map = new Map(); doc[key] = doc[key].filter((_, i) => keep.has(i) && (map.set(i, map.size), true)); return map; };
  const nodes = sift('nodes', new Set(doc.nodes.map((n, i) => (goes(n) ? -1 : i))));
  for (const list of [...(doc.scenes || []).map((s) => [s, 'nodes']), ...doc.nodes.filter((n) => n.children).map((n) => [n, 'children'])]) list[0][list[1]] = list[0][list[1]].filter((i) => nodes.has(i)).map((i) => nodes.get(i));
  const meshes = sift('meshes', new Set(doc.nodes.map((n) => n.mesh)));
  for (const n of doc.nodes) if (n.mesh !== undefined) n.mesh = meshes.get(n.mesh);
  const prims = doc.meshes.flatMap((m) => m.primitives);
  if (prims.some((p) => p.targets || p.extensions)) return { bytes: glb, dropped: [] };
  const accessors = sift('accessors', new Set(prims.flatMap((p) => [p.indices, ...Object.values(p.attributes)])));
  for (const p of prims) { if (p.indices !== undefined) p.indices = accessors.get(p.indices); for (const k of Object.keys(p.attributes)) p.attributes[k] = accessors.get(p.attributes[k]); }
  const old = doc.bufferViews;
  const views = sift('bufferViews', new Set([...doc.accessors.map((a) => a.bufferView), ...(doc.images || []).map((i) => i.bufferView)]));
  for (const a of [...doc.accessors, ...(doc.images || [])]) if (a.bufferView !== undefined) a.bufferView = views.get(a.bufferView);
  const chunks = []; let at = 0;
  for (const i of views.keys()) {
    const v = old[i], from = v.byteOffset || 0, pad = (4 - (v.byteLength & 3)) & 3;
    chunks.push(bin.subarray(from, from + v.byteLength), new Uint8Array(pad));
    v.byteOffset = at; at += v.byteLength + pad;
  }
  doc.buffers[0].byteLength = at;
  let json = new TextEncoder().encode(JSON.stringify(doc));
  const jpad = (4 - (json.length & 3)) & 3, out = new Uint8Array(20 + json.length + jpad + 8 + at), o = new DataView(out.buffer);
  o.setUint32(0, 0x46546c67, true); o.setUint32(4, 2, true); o.setUint32(8, out.length, true);
  o.setUint32(12, json.length + jpad, true); o.setUint32(16, 0x4e4f534a, true); out.set(json, 20); out.fill(32, 20 + json.length, 20 + json.length + jpad);
  let p = 20 + json.length + jpad; o.setUint32(p, at, true); o.setUint32(p + 4, 0x004e4942, true); p += 8;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return { bytes: out, dropped };
}
