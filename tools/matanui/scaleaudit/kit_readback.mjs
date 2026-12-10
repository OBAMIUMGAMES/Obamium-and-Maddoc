// MATA NUI scale audit - read a kit file through the GAME'S OWN reader and site merger, and print what the
// renderer would get (read-only).
//
//     node tools/matanui/scaleaudit/kit_readback.mjs <kit.glb> [model] [x y z yaw scale]
//
// For every model and level: each material's vertex count and the first vertex's colour bytes, as
// src/js/world/propsData.js parseKit reads them. Then it places one piece of [model] (default: the first) at
// (x, y, z, yaw, scale) (default 0 0 0 0 1) through src/js/world/structuresData.js mergeSite, as a village site
// is merged, and prints the merged colour bytes and the piece's placed bounds in world metres.
// Colour bytes are what the shader decodes as sRGB: a COLOR_0 that is not UNSIGNED_BYTE comes out wrong here
// (Blender's own export, uint16 linear, gives other numbers than the colour painted).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const [file, want, ...nums] = process.argv.slice(2);
if (!file) { console.error('usage: node kit_readback.mjs <kit.glb> [model] [x y z yaw scale]'); process.exit(2); }
const { parseKit } = await import(pathToFileURL(`${root}/src/js/world/propsData.js`));
const { mergeSite } = await import(pathToFileURL(`${root}/src/js/world/structuresData.js`));
const kit = parseKit(new Uint8Array(readFileSync(file)));
for (const [name, m] of kit) {
  m.lods.forEach((parts, i) => console.log(`${name} lod${i}: ` + parts.map((p) =>
    `${p.material} ${p.position.length / 3} verts ${p.index.length / 3} tris, COLOR_0 ${p.color.constructor.name} first [${Array.from(p.color.slice(0, 4))}]`).join('; ')));
}
const model = want || kit.keys().next().value;
const [x, y, z, yaw, s] = [0, 0, 0, 0, 1].map((d, i) => (nums[i] !== undefined ? Number(nums[i]) : d));
const merged = mergeSite([{ m: model, x, y, z, yaw, s }], (id) => kit.get(id)?.lods[0] ?? null);
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (const [mat, o] of merged) {
  for (let j = 0; j < o.position.length; j++) { lo[j % 3] = Math.min(lo[j % 3], o.position[j]); hi[j % 3] = Math.max(hi[j % 3], o.position[j]); }
  console.log(`merged ${mat}: first colour bytes [${Array.from(o.color.slice(0, 4))}]`);
}
console.log(`piece ${model} at (${x}, ${y}, ${z}) yaw ${yaw} scale ${s}: world bounds x ${lo[0].toFixed(2)}..${hi[0].toFixed(2)}, y ${lo[1].toFixed(2)}..${hi[1].toFixed(2)}, z ${lo[2].toFixed(2)}..${hi[2].toFixed(2)}`);
