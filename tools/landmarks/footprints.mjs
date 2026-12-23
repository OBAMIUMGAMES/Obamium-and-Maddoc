#!/usr/bin/env node
/**
 * THE LANDMARKS' FOOTPRINTS, FOR THE ISLAND'S PIPELINE (production/landmarks/README.md): each landmark's walkable
 * top (the same height-grid mound the game stands bodies on, landmarksData.js landmarkMound) resampled onto a world
 * grid of 1 m, as heights over the sea. tools/matanui reads it: 06_scatter.py keeps rocks and plants out of a
 * landmark's solid, 01_terrain.py beds the ground against it. Run after game_export.mjs (it reads its output):
 *
 *     node tools/landmarks/footprints.mjs
 *
 * Writes tools/matanui/data/landmarks.json: per landmark its id, where it stands (`at`, `yaw`), and `grid`
 * {x0, z0, cell, nx, nz, top}: `top` is base64 little-endian int16 centimetres over the sea, row by row from z0
 * (-32768 where the landmark has no top).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseLandmark, landmarkMound, toLocal, toGame } from '../../src/js/world/landmarksData.js';
import { moundHeight } from '../../src/js/world/ground.js';
import { cliffGrid } from '../../src/js/world/cliffs.js';
import { parseKit } from '../../src/js/world/propsData.js';
import { CONFIG } from '../../src/js/config.js';

const LM = 'assets/world/landmarks';
const OUT = 'tools/matanui/data/landmarks.json';
const CELL = 1.0;
const NONE = -32768;

function main() {
  const list = JSON.parse(readFileSync(`${LM}/landmarks.json`, 'utf8'));
  const out = { note: 'made by tools/landmarks/footprints.mjs from assets/world/landmarks: do not edit', landmarks: [] };
  const kit = parseKit(new Uint8Array(readFileSync('assets/world/kits/cliffs.glb')));
  for (const L of list.landmarks) {
    if (L.copies) continue;      // (a house standing many times: the structures' pieces, fitted by tools/matanui/solids.py)
    const m = landmarkMound(parseLandmark(new Uint8Array(readFileSync(`${LM}/${L.id}.glb`))), 0.4, L.clear || [], L.seam);
    // (with the rock it stands in: the cliff kit's module at its threshold, 01b_cliffs.py)
    const own = (L.rock || []).filter((r) => r.y !== undefined).map((r) => ({ r, g: cliffGrid(kit, r.m, CONFIG.matanui.cliffs) }));
    // the mounds' corners in the world: the grid's box
    const xs = [], zs = [];
    for (const [g, s, bx, by] of [...(m ? [[m, 1, 0, 0]] : []), ...own.map((o) => [o.g, o.r.s, o.r.b[0], o.r.b[1]])]) {
      for (const lx of [g.x0, g.x0 + (g.nx - 1) * g.cell]) for (const lz of [g.z0, g.z0 + (g.nz - 1) * g.cell]) {
        const [x, z] = toGame(L, bx + lx * s, -by + lz * s);
        xs.push(x); zs.push(z);
      }
    }
    const x0 = Math.floor(Math.min(...xs)), z0 = Math.floor(Math.min(...zs));
    const nx = Math.ceil(Math.max(...xs)) - x0 + 1, nz = Math.ceil(Math.max(...zs)) - z0 + 1;
    const top = new Int16Array(nx * nz).fill(NONE);
    let cells = 0;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const [lx, lz] = toLocal(L, x0 + i * CELL, z0 + k * CELL);
      let h = m ? moundHeight(m, lx, lz) : NaN;
      for (const o of own) {
        const q = moundHeight(o.g, (lx - o.r.b[0]) / o.r.s, (lz + o.r.b[1]) / o.r.s) * o.r.s + o.r.y;
        if (q === q && !(h >= q)) h = q;
      }
      if (h === h) { top[k * nx + i] = Math.round((L.at[1] + h) * 100); cells++; }
    }
    out.landmarks.push({ id: L.id, at: L.at, yaw: L.yaw, ...(L.rock ? { rock: L.rock } : {}), grid: { x0, z0, cell: CELL, nx, nz, top: Buffer.from(top.buffer).toString('base64') } });
    console.log(`${L.id}: ${nx} x ${nz} m, ${cells} cells with a top`);
  }
  writeFileSync(OUT, JSON.stringify(out) + '\n');
}

main();
