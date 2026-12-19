#!/usr/bin/env node
/**
 * THE LANDMARKS, PLACED ON THE ISLAND (production/landmarks/README.md, LM-7): what the island's export needs round the
 * landmarks game_export.mjs made. Run after it, and again after the island is exported anew (tools/matanui/03_export.py
 * writes height.bin, mat.bin, props.bin and island.json afresh):
 *
 *   - the gorge under the head's viaduct (the Spiril painting: the bridge spans a ravine between Kini-Nui and the head):
 *     the height field lowered to a floor with steep banks, never raised; its banks and floor given a rock material
 *   - the props (rocks, trees, plants) that would stand inside a landmark's solid, or float over the lowered ground,
 *     taken out of props.bin
 *   - the gazetteer (island.json `landmarks`): the Great Telescope's point moved onto its crater, the head's added
 *
 * Every step is idempotent: a second run changes nothing. What it did is written to landmarks.json (`placed`).
 *
 *     node tools/landmarks/game_place.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseLandmark, landmarkMound, toLocal } from '../../src/js/world/landmarksData.js';
import { moundHeight } from '../../src/js/world/ground.js';

const ISLAND = 'assets/world/matanui';
const LM = 'assets/world/landmarks';

/**
 * The gorges, in game metres: along z from z0 to z1 at x, its floor at `floor` within `half` m of its line, its banks
 * rising `side` m a metre beyond that and `end` m a metre past its two ends (the two combined as a
 * rounded corner) (under the viaduct's abutments).
 */
const GORGES = [{ landmark: 'toa_head', x: -325.6, z0: 430.0, z1: 481.0, floor: 47.0, half: 11.0, side: 1.05, end: 3.2, bank: 'mossy_outcrop', bed: 'gravel' }];
/** The gazetteer's entries (island.json `landmarks`): replaced or added by id. */
const GAZETTEER = [
  { id: 'great_telescope', name: 'GREAT TELESCOPE', kind: 'structure', region: 'ta', ev: 'text', layer: 'surface', at: [1012.0, -86.0], y: 20.0, stand: [1015.0, -84.0, 20.05] },
  { id: 'toa_head', name: 'STONE TOA HEAD', kind: 'structure', region: 'le', ev: 'text', layer: 'surface', at: [-325.6, 499.5], y: 69.9, stand: [-325.6, 507.0, 69.95] },
];
const CLEAR = 2.0;        // m: props are taken out this far round a landmark's solid
const SOLID = 0.3;        // m: a landmark's ground counts as solid where it stands this far over the terrain

function decodeHeights(bytes, nx, nz, min, step) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = new Float32Array(nx * nz);
  for (let k = 0, p = 0; k < nz; k++) { let a = 0; for (let i = 0; i < nx; i++, p++) { a = (a + v.getInt16(p * 2, true)) & 0xffff; out[p] = min + a * step; } }
  return out;
}
function encodeHeights(h, nx, nz, min, step) {
  const out = Buffer.alloc(nx * nz * 2);
  for (let k = 0, p = 0; k < nz; k++) {
    let prev = 0;
    for (let i = 0; i < nx; i++, p++) {
      const q = Math.max(0, Math.min(65535, Math.round((h[p] - min) / step)));
      let d = (q - prev) & 0xffff;
      if (d > 32767) d -= 65536;
      out.writeInt16LE(d, p * 2);
      prev = q;
    }
  }
  return out;
}

function main() {
  const meta = JSON.parse(readFileSync(`${ISLAND}/island.json`, 'utf8'));
  const list = JSON.parse(readFileSync(`${LM}/landmarks.json`, 'utf8'));
  const g = meta.grid, n = g.nx * g.nz;
  const heights = decodeHeights(readFileSync(`${ISLAND}/height.bin`), g.nx, g.nz, meta.height.min, meta.height.step);
  const mat = new Uint8Array(readFileSync(`${ISLAND}/mat.bin`));
  const matId = (name) => { const m = meta.materials.find((x) => x.name === name); if (!m) throw new Error(`no material ${name}`); return m.id; };
  const H = (x, z) => {
    const fx = (x - g.x0) / g.cell, fz = (z - g.z0) / g.cell, i = Math.floor(fx), k = Math.floor(fz), u = fx - i, v = fz - k, p = k * g.nx + i;
    return (heights[p] * (1 - u) + heights[p + 1] * u) * (1 - v) + (heights[p + g.nx] * (1 - u) + heights[p + g.nx + 1] * u) * v;
  };

  // --- the gorges ---
  const lowered = new Float32Array(n);
  const report = {};
  for (const G of GORGES) {
    let cells = 0, most = 0;
    const reach = G.half + 40;
    const i0 = Math.floor((G.x - reach - g.x0) / g.cell), i1 = Math.ceil((G.x + reach - g.x0) / g.cell);
    const k0 = Math.floor((G.z0 - 40 - g.z0) / g.cell), k1 = Math.ceil((G.z1 + 40 - g.z0) / g.cell);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const x = g.x0 + i * g.cell, z = g.z0 + k * g.cell, p = k * g.nx + i;
      const across = Math.max(0, Math.abs(x - G.x) - G.half), along = Math.max(0, G.z0 - z, z - G.z1);
      const want = G.floor + Math.hypot(across * G.side, along * G.end);
      if (want < heights[p] - 0.05) {           // (past the height field's own rounding: a second run lowers nothing)
        const d = heights[p] - want;
        heights[p] = want; lowered[p] = d; cells++; most = Math.max(most, d);
        if (d > 0.8) mat[p] = matId(across < 0.5 && along < 0.5 ? G.bed : G.bank);
      }
    }
    report[G.landmark] = { gorge: { cells, deepest: +most.toFixed(2) } };
  }

  // --- the props in a landmark's solid or over the lowered ground ---
  const props = readFileSync(`${ISLAND}/props.bin`);
  const HEAD = 16, RECORD = 8, cols = props.readUInt16LE(8), rows = props.readUInt16LE(10), count = props.readUInt32LE(12), step = meta.props.step;
  const counts = Array.from({ length: cols * rows }, (_, c) => props.readUInt16LE(HEAD + c * 2));
  const body = HEAD + cols * rows * 2;
  const mounds = list.landmarks.map((L) => ({ L, m: landmarkMound(parseLandmark(new Uint8Array(readFileSync(`${LM}/${L.id}.glb`)))) }));
  const solidAt = (x, z) => {
    for (const { L, m } of mounds) {
      for (const [ox, oz] of [[0, 0], [CLEAR, 0], [-CLEAR, 0], [0, CLEAR], [0, -CLEAR]]) {
        const [lx, lz] = toLocal(L, x + ox, z + oz);
        const h = moundHeight(m, lx, lz);
        if (h === h && L.at[1] + h > H(x + ox, z + oz) + SOLID) return L.id;
      }
    }
    return null;
  };
  const keep = [], newCounts = [];
  let dropped = 0;
  const why = {};
  for (let c = 0, p = 0; c < cols * rows; c++) {
    let kept = 0;
    for (let j = 0; j < counts[c]; j++, p++) {
      const o = body + p * RECORD, x = g.x0 + props.readUInt16LE(o) * step, z = g.z0 + props.readUInt16LE(o + 2) * step;
      const fi = Math.round((x - g.x0) / g.cell), fk = Math.round((z - g.z0) / g.cell);
      const low = lowered[fk * g.nx + fi] > 0.5 ? 'gorge' : null;
      const id = low || solidAt(x, z);
      if (id) { dropped++; why[id] = (why[id] || 0) + 1; continue; }
      keep.push(props.subarray(o, o + RECORD)); kept++;
    }
    newCounts.push(kept);
  }
  if (dropped) {
    const out = Buffer.alloc(body + keep.length * RECORD);
    props.copy(out, 0, 0, HEAD);
    out.writeUInt32LE(keep.length, 12);
    newCounts.forEach((v, c) => out.writeUInt16LE(v, HEAD + c * 2));
    keep.forEach((r, j) => r.copy(out, body + j * RECORD));
    writeFileSync(`${ISLAND}/props.bin`, out);
    meta.props.count = keep.length;
  }
  console.log(`props: ${count} -> ${keep.length} (${JSON.stringify(why)})`);

  // --- the gazetteer ---
  for (const e of GAZETTEER) {
    const i = meta.landmarks.findIndex((m) => m.id === e.id);
    if (i >= 0) meta.landmarks[i] = { ...meta.landmarks[i], ...e }; else meta.landmarks.push(e);
  }

  writeFileSync(`${ISLAND}/height.bin`, encodeHeights(heights, g.nx, g.nz, meta.height.min, meta.height.step));
  writeFileSync(`${ISLAND}/mat.bin`, mat);
  writeFileSync(`${ISLAND}/island.json`, JSON.stringify(meta));
  for (const L of list.landmarks) {
    const r = report[L.id] || {};
    const prev = (L.placed && L.placed.gorge) || null;
    L.placed = { gorge: r.gorge && r.gorge.cells ? r.gorge : prev, propsRemoved: (L.placed ? L.placed.propsRemoved || 0 : 0) + (why[L.id] || 0) + (L.id === 'toa_head' ? why.gorge || 0 : 0) };
  }
  writeFileSync(`${LM}/landmarks.json`, JSON.stringify(list, null, 1) + '\n');
  console.log('placed', JSON.stringify(report));
}

main();
