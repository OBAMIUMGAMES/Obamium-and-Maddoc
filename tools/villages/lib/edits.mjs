// The importer's edits (tools/villages/README.md, "Edits"): what a village's source gets wrong, put right before
// anything is made of it - a part moved, stretched about a point (a stair lengthened from its head) or dropped, or a
// box added in each of the matched nodes' own frames (a doorway too small for a Toa shut by a door leaf).
import { normalMatrix } from './source.mjs';

/**
 * Apply a configuration's `edits` to the source's parts, in order, in place.
 * Each edit names its parts by a pattern of their node names (`match`) and does one thing: `move` [x, y, z] metres,
 * `scale` [x, y, z] about the point `about` (default the origin; normals follow, by the inverse of the stretch),
 * `remove`, or `add` a box: { part, box [w, h, d] m, at [x, y, z] its middle, material (a name), uv (texture repeats
 * a metre, default 1) } in each matched node's own frame (its `matrix`: moved, turned and sized with it), one a node,
 * as a new part named "<node> · <part>". An edit that matches nothing is an error: the source changed under it.
 * @param {object[]} parts the source's parts (lib/source.mjs readSource): { node, position, normal, matrix, ... }
 * @param {object[]} edits [{ name?, match, move? | scale?, about? | remove? | add? }]
 * @param {object[]} [materials] the source's materials ({ name }): what an `add` names its material from
 * @param {{cell?: number}} [o] `cell`: the collision's column spacing (m). An added box thinner in plan than cell x √2
 *   (its node's size counted) is an error: the columns, a point cast down every `cell` m, would catch it only here and
 *   there - a dotted line a body walks through (lib/columns.mjs; Ta-Koro's first door leaves, TAKORO-CHECKPOINT TK 6)
 * @returns {string[]} one line a edit: what it did to how many parts
 */
export function applyEdits(parts, edits, materials = [], o = {}) {
  const done = [];
  for (const E of edits || []) {
    const label = E.name || E.match, re = new RegExp(E.match), hit = parts.filter((p) => re.test(p.node));
    if (!hit.length) throw new Error(`edits: "${label}" matches no part of the source`);
    let did;
    if (E.remove) {
      for (const p of hit) parts.splice(parts.indexOf(p), 1);
      did = 'removed';
    } else if (E.move) {
      const [dx, dy, dz] = E.move;
      for (const p of hit) for (let i = 0; i < p.position.length; i += 3) { p.position[i] += dx; p.position[i + 1] += dy; p.position[i + 2] += dz; }
      did = `moved by ${E.move.join(', ')} m`;
    } else if (E.scale) {
      const s = E.scale, o = E.about || [0, 0, 0];
      if (s.some((v) => !(v > 0))) throw new Error(`edits: "${label}" scales by ${s.join(', ')}: each must be over 0`);
      for (const p of hit) {
        for (let i = 0; i < p.position.length; i += 3) for (let a = 0; a < 3; a++) p.position[i + a] = o[a] + (p.position[i + a] - o[a]) * s[a];
        const n = p.normal;
        if (n) for (let i = 0; i < n.length; i += 3) {
          const x = n[i] / s[0], y = n[i + 1] / s[1], z = n[i + 2] / s[2], l = Math.hypot(x, y, z) || 1;
          n[i] = x / l; n[i + 1] = y / l; n[i + 2] = z / l;
        }
      }
      did = `scaled by ${s.join(', ')} about ${o.join(', ')}`;
    } else if (E.add) {
      const A = E.add, mi = materials.findIndex((m) => m.name === A.material);
      if (mi < 0) throw new Error(`edits: "${label}" adds a ${A.part} in material "${A.material}", which the source has not`);
      if (!(A.box && A.box.length === 3 && A.box.every((v) => v > 0) && A.at && A.at.length === 3)) throw new Error(`edits: "${label}": a box needs 3 sizes over 0 and its middle`);
      const nodes = [...new Map(hit.map((p) => [p.node, p])).values()];
      for (const p of nodes) {
        if (!p.matrix) throw new Error(`edits: "${label}": ${p.node} has no frame (matrix) to add a ${A.part} in`);
        if (o.cell) {
          // its sides in plan: its own x and z through the node's frame (sized and turned with it)
          const M = p.matrix, thin = Math.min(A.box[0] * Math.hypot(M[0], M[2]), A.box[2] * Math.hypot(M[8], M[10])), least = o.cell * Math.SQRT2;
          if (thin < least - 1e-9) {
            throw new Error(`edits: "${label}": the ${A.part} added to ${p.node} is ${thin.toFixed(2)} m thick in plan, and the collision's columns `
              + `${o.cell} m apart would make a dotted line of it (a body walks through): at least ${least.toFixed(2)} m there`);
          }
        }
        parts.push(boxPart(`${p.node} · ${A.part}`, p.matrix, A.box, A.at, mi, A.uv ?? 1));
      }
      done.push(`edit "${label}": ${A.part} added to ${nodes.length} nodes (${A.box.join(' x ')} m, ${A.material})`);
      continue;
    } else throw new Error(`edits: "${label}" neither moves, scales, removes nor adds`);
    done.push(`edit "${label}": ${hit.length} primitives ${did}`);
  }
  return done;
}

// a box's six faces in its own frame: four corners each (as [x, y, z] of 0 = low, 1 = high), counter-clockwise seen
// from outside, the outward normal, and which of the corner's own axes (sign, axis) its texture's u and v follow
const FACES = [
  { c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], n: [0, 0, 1], u: [1, 0], v: [1, 1] },
  { c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], n: [0, 0, -1], u: [-1, 0], v: [1, 1] },
  { c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], n: [1, 0, 0], u: [-1, 2], v: [1, 1] },
  { c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], n: [-1, 0, 0], u: [1, 2], v: [1, 1] },
  { c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], n: [0, 1, 0], u: [1, 0], v: [-1, 2] },
  { c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], n: [0, -1, 0], u: [1, 0], v: [1, 2] },
];

/**
 * A box as a part: `size` [w, h, d] about `at` in a node's own frame, put in the file's by its column-major `matrix`
 * (normals by its inverse-transpose; the winding turned if it mirrors), its texture at `uv` repeats a metre of its own.
 */
function boxPart(node, matrix, size, at, material, uv) {
  const M = matrix, { n: N, flip } = normalMatrix(M);
  const position = new Float32Array(72), normal = new Float32Array(72), tex = new Float32Array(48), index = new Uint32Array(36);
  FACES.forEach((F, f) => {
    let nx = N[0] * F.n[0] + N[1] * F.n[1] + N[2] * F.n[2], ny = N[3] * F.n[0] + N[4] * F.n[1] + N[5] * F.n[2], nz = N[6] * F.n[0] + N[7] * F.n[1] + N[8] * F.n[2];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    F.c.forEach((c, k) => {
      const v = f * 4 + k, L = c.map((s, a) => at[a] + (s - 0.5) * size[a]);
      for (let r = 0; r < 3; r++) position[v * 3 + r] = M[r] * L[0] + M[4 + r] * L[1] + M[8 + r] * L[2] + M[12 + r];
      normal[v * 3] = nx; normal[v * 3 + 1] = ny; normal[v * 3 + 2] = nz;
      tex[v * 2] = F.u[0] * L[F.u[1]] * uv; tex[v * 2 + 1] = F.v[0] * L[F.v[1]] * uv;
    });
    const q = f * 4;
    index.set(flip ? [q, q + 2, q + 1, q, q + 3, q + 2] : [q, q + 1, q + 2, q, q + 2, q + 3], f * 6);
  });
  return { node, mesh: -1, prim: 0, material, position, normal, uv: tex, index, hasNormal: true, hasUv: true, matrix: M };
}
