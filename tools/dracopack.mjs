/**
 * Exact packing of the landmarks' models and the underworld's geometry for the world data scripts (tools/build-web.mjs),
 * with Google's Draco (Apache 2.0; npm draco3dgltf), unpacked in the game by src/js/world/data/dracomesh.js.
 *
 * tools/landmarks/game_export.mjs writes a landmark's numbers on exact grids (positions to 1/2048 m, normals to 1/512,
 * picture coordinates to 1/4096: GRID), and the underworld's are whole numbers to begin with. So they are coded as the
 * whole numbers they are: NOTHING IS ROUNDED, each corner comes back as the very number it was. What may differ is the
 * order of the corners and of the triangles, and triangles with no area at all are left out. A number that is on no such
 * grid stops the build. `sameTriangles` is the proof the build and the tests ask for.
 *
 * The packed form: 'DMP1', u32 length of the listing, the listing (JSON: {meshes:[{name?, at, size, attrs:[{k, n, t, div}]}]}), then
 * the Draco meshes. Two meshes that are the same are stored once. `t`: what the game reads it as; `dir`: a landmark's normals, 1/512ths times 63 in 16 bits - the same direction in two thirds of the memory.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import draco from 'draco3dgltf';
import { unpackMeshes } from '../src/js/world/data/dracomesh.js';

/** Steps to the metre (or to 1) of a landmark's floats, as game_export.mjs rounds them. */
export const GRID = { POSITION: 2048, NORMAL: 512, TEXCOORD_0: 4096 };
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const SHORT = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', COLOR_0: 'color' };
const MAGIC = 0x31504d44; // 'DMP1'
const VERSION = 3;        // (of this packer: part of the cache's key)
const CACHE = 'tools/.cache/draco';

let encoder = null, decoder = null;
const modules = async () => { encoder ||= await draco.createEncoderModule({}); decoder ||= await draco.createDecoderModule({}); };

/** One mesh of whole numbers as Draco: `attrs` [{k, n, ints}], `index` a Uint32Array. */
function encodeMesh(attrs, index, corners) {
  const E = encoder, enc = new E.Encoder(), mb = new E.MeshBuilder(), mesh = new E.Mesh(), out = new E.DracoInt8Array();
  mb.AddFacesToMesh(mesh, index.length / 3, index);
  for (const a of attrs) mb.AddInt32Attribute(mesh, a.k === 'position' ? E.POSITION : E.GENERIC, corners, a.n, a.ints);
  enc.SetSpeedOptions(5, 5);                                             // (a hundredth larger than the slowest, unpacked in two thirds of the time)
  enc.SetEncodingMethod(E.MESH_EDGEBREAKER_ENCODING);
  const n = enc.EncodeMeshToDracoBuffer(mesh, out), bytes = new Uint8Array(n);
  for (let i = 0; i < n; i++) bytes[i] = out.GetValue(i);
  for (const x of [out, mesh, mb, enc]) E.destroy(x);
  if (!n) throw new Error('draco: a mesh could not be encoded');
  return bytes;
}

function assemble(meshes) {
  const seen = new Map(), chunks = [], listing = [];
  let at = 0;
  for (const m of meshes) {
    const h = createHash('md5').update(m.bytes).digest('hex');
    if (!seen.has(h)) { seen.set(h, at); chunks.push(m.bytes); at += m.bytes.length; }
    listing.push({ ...m.entry, at: seen.get(h), size: m.bytes.length });
  }
  const table = new TextEncoder().encode(JSON.stringify({ meshes: listing })), out = new Uint8Array(8 + table.length + at), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, table.length, true);
  out.set(table, 8);
  let o = 8 + table.length;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/** What `make` returns for these inputs, kept in tools/.cache/draco/ (the encoder takes about half a minute for all of them). */
async function cached(inputs, make) {
  const h = createHash('sha256').update(`v${VERSION}`);
  for (const i of inputs) h.update(i);
  const file = `${CACHE}/${h.digest('hex').slice(0, 24)}.bin`;
  if (existsSync(file)) return new Uint8Array(readFileSync(file));
  await modules();
  const bytes = make();
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, bytes);
  return bytes;
}

/** A landmark's file as [{name, position, normal, uv?, color?, index}], as the game's reader reads it (landmarksData.js). */
export function landmarkMeshes(glb) {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), len = dv.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + len))), bin = 28 + len;
  const read = (i) => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], T = TYPES[a.componentType], o = bin + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new T(glb.slice(o, o + a.count * WIDTH[a.type] * T.BYTES_PER_ELEMENT).buffer);
  };
  const out = [];
  for (const node of doc.nodes) {
    if (node.mesh === undefined || !/__lod\d$/.test(node.name || '')) continue;
    const p = doc.meshes[node.mesh].primitives[0], m = { name: node.name, index: read(p.indices), widths: {} };
    for (const [k, i] of Object.entries(p.attributes)) { m[SHORT[k]] = read(i); m.widths[SHORT[k]] = WIDTH[doc.accessors[i].type]; }
    out.push(m);
  }
  return out;
}

/** Whether the picture coordinates of a landmark's material are drawn with (landmarks.js materialOf): else they stay out. */
export function drawsUv(def, name) {
  if (/_solid$/.test(name)) return false;
  if (!def) return true;
  return !!def.fall || (!!(def.colour || def.shared) && !def.tri && !def.ground);
}

/** Whether a landmark's normals go to the lit shaders as they are (landmarks.js litMaterial, triMaterial: both make them one long). */
const DIR = 63;
const litOnly = (def) => !(def && (def.ground || def.fall));

/**
 * @param {Uint8Array} glb a landmark's file
 * @param {object} [materials] its materials in landmarks.json
 * @returns {Promise<Uint8Array>} packed
 */
export function packLandmark(glb, materials = {}) {
  return cached([glb, JSON.stringify(materials)], () => {
    const want = [], packed = assemble(landmarkMeshes(glb).map((m) => {
      const attrs = [], n = m.position.length / 3, part = m.name.replace(/__lod\d$/, ''), keep = { ...m };
      if (!drawsUv(materials[part], part)) delete keep.uv;
      if (/_solid$/.test(part)) { delete keep.normal; delete keep.color; }      // (never drawn: a shape to stand against)
      for (const [K, k] of Object.entries(SHORT)) {
        if (!keep[k]) continue;
        const div = keep[k] instanceof Float32Array ? GRID[K] : 1, ints = new Int32Array(keep[k].length);
        for (let i = 0; i < ints.length; i++) {
          ints[i] = Math.round(keep[k][i] * div);
          if (Math.fround(ints[i] / div) !== keep[k][i] && keep[k][i] !== 0) throw new Error(`${m.name}: ${k} ${keep[k][i]} is not on its grid (1/${div})`);
        }
        attrs.push({ k, n: m.widths[k], ints, div, t: k === 'normal' && litOnly(materials[part]) ? 'dir' : div === 1 ? 'u8' : 'f32' });
      }
      const dir = attrs.find((a) => a.t === 'dir');
      if (dir) { const q = keep.normal = new Int16Array(n * 4); for (let i = 0; i < n * 3; i++) q[Math.floor(i / 3) * 4 + (i % 3)] = dir.ints[i] * DIR; }
      want.push(keep);
      return { bytes: encodeMesh(attrs, Uint32Array.from(m.index), n), entry: { name: m.name, attrs: attrs.map(({ k, n: w, t, div }) => ({ k, n: w, t, ...(t === 'dir' ? { times: DIR } : div > 1 ? { div } : {}) })) } };
    }));
    unpackMeshes(decoder, packed).forEach((g, i) => sameTriangles(want[i], g, want[i].name));
    return packed;
  });
}

/**
 * The underworld's geometry (assets/world/onu/geo.bin): each primitive's corners as the floats and bytes parseGeo gives.
 * @param {Uint8Array} bytes geo.bin
 * @param {{primitives:object[]}} listing
 */
export function packUnderworld(bytes, listing) {
  return cached([bytes, JSON.stringify(listing)], () => {
    const view = (T, [o, n]) => new T(bytes.slice(o, o + n).buffer), want = [];
    const packed = assemble(listing.primitives.map((p) => {
      const m = { position: view(Uint16Array, p.position), normal: view(Int8Array, p.normal), uv: view(Int16Array, p.uv), light: view(Uint8Array, p.light),
        index: p.vertices < 65536 ? view(Uint16Array, p.index) : view(Uint32Array, p.index) };
      const attrs = [{ k: 'position', n: 3, t: 'u16' }, { k: 'normal', n: 3, t: 'i8' }, { k: 'uv', n: 2, t: 'i16' }, { k: 'light', n: 3, t: 'u8' }];
      want.push(m);
      return { bytes: encodeMesh(attrs.map((a) => ({ ...a, ints: Int32Array.from(m[a.k]) })), Uint32Array.from(m.index), p.vertices), entry: { attrs } };
    }));
    unpackMeshes(decoder, packed).forEach((g, i) => sameTriangles(want[i], g, `underworld ${i}`));
    return packed;
  });
}

/**
 * Throws unless mesh `b` draws the very triangles of `a`: every corner's every number the same, each triangle turned the
 * same way round, as many times as in `a`; only triangles without any area may be missing from `b`.
 */
export function sameTriangles(a, b, name = 'mesh') {
  const keys = ['position', 'normal', 'uv', 'color', 'light'].filter((k) => a[k]);
  for (const k of ['position', 'normal', 'uv', 'color', 'light']) if (!!a[k] !== !!b[k]) throw new Error(`${name}: ${k} is only in one of the two`);
  const ids = new Map();
  const corners = (m) => {
    const n = m.position.length / 3, w = keys.map((k) => m[k].length / n), out = new Uint32Array(n);
    for (let v = 0; v < n; v++) {
      let s = '';
      keys.forEach((k, j) => { for (let c = 0; c < w[j]; c++) s += (m[k][v * w[j] + c] + 0) + ','; });
      let id = ids.get(s);
      if (id === undefined) ids.set(s, id = ids.size);
      out[v] = id;
    }
    return out;
  };
  const count = new Map(), P = [corners(a), corners(b)];
  const tri = (C, I, t) => { const x = C[I[t]], y = C[I[t + 1]], z = C[I[t + 2]]; return x <= y && x <= z ? `${x},${y},${z}` : y <= x && y <= z ? `${y},${z},${x}` : `${z},${x},${y}`; };
  for (let t = 0; t < a.index.length; t += 3) { const k = tri(P[0], a.index, t); count.set(k, (count.get(k) || 0) + 1); }
  for (let t = 0; t < b.index.length; t += 3) { const k = tri(P[1], b.index, t), n = count.get(k); if (!n) throw new Error(`${name}: a triangle that was not there`); if (n === 1) count.delete(k); else count.set(k, n - 1); }
  if (!count.size) return;
  const p = a.position, flat = (t) => {
    const [i, j, k] = [a.index[t] * 3, a.index[t + 1] * 3, a.index[t + 2] * 3], e = [0, 1, 2].map((c) => p[j + c] - p[i + c]), f = [0, 1, 2].map((c) => p[k + c] - p[i + c]);
    return e[1] * f[2] === e[2] * f[1] && e[2] * f[0] === e[0] * f[2] && e[0] * f[1] === e[1] * f[0];
  };
  for (let t = 0; t < a.index.length; t += 3) if (count.has(tri(P[0], a.index, t)) && !flat(t)) throw new Error(`${name}: a triangle is missing`);
}
