// MATA NUI - check a model meant for the island (an imported village, a building, a villager) against the phone
// budget before it goes in (design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md, sections 4 and 5; the limits are
// CONFIG.perf.imports.budgets). It reads any glTF 2.0 binary - Draco, meshopt, quantized, KTX2 or WebP textures - with
// @gltf-transform/core and prints, per file:
//   - triangles per level of detail (by the naming rule in villagecheck-lib.mjs: `<model>__lod<n>`, `_LOD<n>`, ...),
//     nodes, primitives as authored, draw calls if merged by material, the largest model per level;
//   - the bounds and size in metres, the largest mesh in plan, and the same cut into culling cells
//     (CONFIG.perf.imports.cell m): cells, draw calls per material per cell, the fullest cell;
//   - materials (alpha-blended, alpha-tested, double-sided), textures (size, format, estimated GPU memory), skins and
//     joints, animations, extensions;
//   - collision proxies (`<model>__col`, `UCX_...`, `-col`), and whether any is there;
//   - then each budget line with its value, its limit and OVER or ok.
//
//   node tools/matanui/villagecheck.mjs <file.glb> [more.glb ...] [--budget=village|building|npc|<budget.json>]
//        [--site=<id>|all] [--cell=64] [--md=out.md] [--json] [--strict]
//
// The default budget is `npc` for a file with a skin, `building` for a kit (every model at its own origin, the island
// places them; compared model by model) and `village` for a placed scene. `--site` places a kit as the island places it (island.json
// `structures.sites`, about the site's middle) and checks the village it makes. It reports and exits 0 whatever it
// finds (observations, plus an over/under per line); --strict exits 1 when a line is over.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import { summarize, compare } from './villagecheck-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { CONFIG } = await import(pathToFileURL(`${root}/src/js/config.js`));

const flags = {}, files = [];
for (const a of process.argv.slice(2)) { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; else files.push(a); }
if (!files.length) { console.error('usage: node tools/matanui/villagecheck.mjs <file.glb> [...] [--budget=village|building|npc|<file.json>] [--site=<id>|all] [--cell=64] [--md=out.md] [--json] [--strict]'); process.exit(2); }
const imports = CONFIG.perf.imports;
const cell = Number(flags.cell || imports.cell);

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'draco3d.decoder': await draco3d.createDecoderModule() });

/** a x b, column-major 4x4 (glTF's order). */
function mul4(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let v = 0; for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = v; }
  return o;
}

/**
 * The matrix that takes a node's mesh positions to the scene: its world matrix; for a skinned mesh (whose node
 * transform glTF ignores) the bind pose, joint 0's world matrix times its inverse bind matrix - which also undoes
 * KHR_mesh_quantization's scale, folded there.
 */
function meshMatrix(node) {
  const skin = node.getSkin();
  if (skin && skin.listJoints().length && skin.getInverseBindMatrices()) {
    const ibm = new Array(16);
    skin.getInverseBindMatrices().getElement(0, ibm);
    return mul4(skin.listJoints()[0].getWorldMatrix(), ibm);
  }
  return node.getWorldMatrix();
}

/** Bounds of `node`'s mesh positions after `M`, then after the piece placement `place` ({x,y,z,yaw,s}) if given. */
function boundsOf(node, M, place) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], v = [0, 0, 0];
  const k = place ? place.s || 1 : 1, c = place ? Math.cos(place.yaw) * k : 1, sn = place ? Math.sin(place.yaw) * k : 0;
  for (const p of node.getMesh().listPrimitives()) {
    const pos = p.getAttribute('POSITION');
    if (!pos) continue;
    for (let i = 0, n = pos.getCount(); i < n; i++) {
      pos.getElement(i, v);
      let x = M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], y = M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], z = M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14];
      // (a piece as structuresData.js placePoint stands it)
      if (place) { const px = place.x + x * c + z * sn, pz = place.z - x * sn + z * c; x = px; y = place.y + y * k; z = pz; }
      if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z;
      if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z;
    }
  }
  return lo[0] <= hi[0] ? { lo, hi } : null;
}

/**
 * A file as the plain scene description villagecheck-lib.mjs counts (world bounds from every vertex). With `site`
 * (island.json `structures.sites[]`), a kit is placed as the game places it: each of the site's pieces of this kit
 * becomes nodes `<model>__lod<n>` at the piece's place, about the site's middle.
 */
async function describe(file, site) {
  const doc = await io.read(file), r = doc.getRoot();
  const meshes = r.listMeshes(), materials = r.listMaterials(), textures = r.listTextures();
  const meshIndex = new Map(meshes.map((m, i) => [m, i])), matIndex = new Map(materials.map((m, i) => [m, i])), texIndex = new Map(textures.map((t, i) => [t, i]));
  const scene = { nodes: [], meshes: {}, materials: [], textures: [], skins: [], animations: [], extensions: r.listExtensionsUsed().map((e) => e.extensionName) };
  meshes.forEach((m, i) => {
    scene.meshes[i] = m.listPrimitives().map((p) => {
      const idx = p.getIndices(), pos = p.getAttribute('POSITION');
      return { mode: p.getMode(), count: idx ? idx.getCount() : pos ? pos.getCount() : 0, material: p.getMaterial() ? matIndex.get(p.getMaterial()) : null };
    });
  });
  for (const m of materials) {
    const used = new Set();
    for (const t of [m.getBaseColorTexture(), m.getNormalTexture(), m.getMetallicRoughnessTexture(), m.getOcclusionTexture(), m.getEmissiveTexture()]) if (t) used.add(texIndex.get(t));
    scene.materials.push({ name: m.getName(), alphaMode: m.getAlphaMode(), doubleSided: m.getDoubleSided(), textures: [...used] });
  }
  for (const t of textures) { const s = t.getSize() || [0, 0]; scene.textures.push({ name: t.getName() || t.getURI(), mimeType: t.getMimeType(), width: s[0], height: s[1] }); }
  for (const s of r.listSkins()) scene.skins.push({ joints: s.listJoints().length });
  for (const a of r.listAnimations()) scene.animations.push({ channels: a.listChannels().length, keys: a.listSamplers().reduce((n, s) => n + (s.getInput() ? s.getInput().getCount() : 0), 0) });
  const drawn = r.listNodes().filter((n) => n.getMesh());
  if (!site) {
    for (const node of drawn) {
      const M = meshMatrix(node), mesh = node.getMesh(), W = node.getWorldMatrix();
      scene.nodes.push({ name: node.getName(), meshName: mesh.getName(), mesh: meshIndex.get(mesh), worldBounds: boundsOf(node, M, null),
        translated: Math.abs(W[12]) + Math.abs(W[13]) + Math.abs(W[14]) > 1e-6 });
    }
  } else {
    const kit = basename(file, '.glb'), byModel = new Map();
    for (const node of drawn) { const m = /^(.+)__lod(\d)$/.exec(node.getName()); if (m) { if (!byModel.has(m[1])) byModel.set(m[1], []); byModel.get(m[1]).push(node); } }
    for (const p of site.pieces) {
      if (!p.m.startsWith(`${kit}/`)) continue;
      const place = { x: p.x - site.at[0], y: p.y, z: p.z - site.at[1], yaw: p.yaw, s: p.s || 1 };
      for (const node of byModel.get(p.m.slice(kit.length + 1)) || []) {
        const mesh = node.getMesh();
        scene.nodes.push({ name: node.getName(), meshName: mesh.getName(), mesh: meshIndex.get(mesh), worldBounds: boundsOf(node, node.getWorldMatrix(), place), translated: true });
      }
    }
  }
  scene.nodes = scene.nodes.filter((n) => n.worldBounds);
  return scene;
}

const f1 = (n) => (Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(1));
const results = [];
let anyOver = false;
const island = flags.site ? JSON.parse(readFileSync(`${root}/assets/world/matanui/island.json`, 'utf8')) : null;
for (const file of files) {
  // --site=<id>: the kit placed as that site of the island; --site=all: every site that uses this kit
  const kit = basename(file, '.glb');
  const sites = !island ? [null] : island.structures.sites.filter((s) => (flags.site === 'all' || s.id === flags.site) && s.pieces.some((p) => p.m.startsWith(`${kit}/`)));
  if (island && !sites.length) { console.error(`${file}: no site ${flags.site === 'all' ? 'uses this kit' : `'${flags.site}' uses it`}`); continue; }
  for (const site of sites) {
    const r = summarize(await describe(file, site), { cell });
    // (by default: a skinned file is a character, a kit a set of buildings compared model by model, a placed scene
    //  a village as a whole)
    const bname = flags.budget || (r.skins > 0 ? 'npc' : r.layout === 'kit' ? 'building' : 'village');
    const budget = imports.budgets[bname] || (bname.endsWith('.json') ? JSON.parse(readFileSync(bname, 'utf8')) : null);
    if (!budget) { console.error(`no budget '${bname}' (CONFIG.perf.imports.budgets: ${Object.keys(imports.budgets).join(', ')})`); process.exit(2); }
    const lines = compare(r, budget);
    anyOver = anyOver || lines.some((l) => l.over);
    results.push({ file: basename(file) + (site ? ` @ ${site.id}` : ''), bytes: readFileSync(file).length, budget: bname, report: r, lines });
  }
}

if (flags.json) { console.log(JSON.stringify(results, (k, v) => (v instanceof Set ? [...v] : v), 1)); process.exit(flags.strict && anyOver ? 1 : 0); }

const L = [];
for (const { file, bytes, budget: bname, report: r, lines } of results) {
  L.push(`${file} (${(bytes / 1024).toFixed(0)} KB, ${r.layout === 'kit' ? `a kit: ${r.models} models at their own origins` : `placed: ${r.models} model(s)`}; budget '${bname}')`);
  L.push(`  levels: ${r.lods.map((l) => `lod${l.level} ${l.tris} tris / ${l.nodes} nodes / ${l.primitives} primitives / ${l.callsMerged} calls merged (largest model ${l.maxName} ${l.maxModel})`).join('; ')}`);
  L.push(`  size: ${r.size.map(f1).join(' x ')} m (x, y, z); middle ${r.centre.map(f1).join(', ')}; lowest ${r.bounds ? f1(r.bounds.lo[1]) : '-'} m; largest mesh ${f1(r.maxMesh)} m (${r.maxMeshName}); largest model ${f1(r.maxModelExtent)} m (${r.maxModelExtentName})`);
  if (r.layout !== 'kit') L.push(`  ${r.cell} m cells: ${r.cells.cells} cells, ${r.cells.calls} calls if merged per material per cell, fullest cell ${r.cells.maxTris} tris`);
  L.push(`  materials: ${r.materials} (${r.materialNames.join(', ')}); blend ${r.blend}, mask ${r.mask}, double-sided ${r.doubleSided}`);
  L.push(`  textures: ${r.textures}${r.textureList.map((t) => ` | ${t.width}x${t.height} ${t.format} ${(t.bytes / 1048576).toFixed(2)} MB`).join('')}; GPU estimate ${(r.texBytes / 1048576).toFixed(2)} MB`);
  L.push(`  skins: ${r.skins} (most joints ${r.joints}); animations: ${r.animations} (${r.animKeys} keys); collision proxies: ${r.collision.nodes} (${r.collision.tris} tris); extensions: ${r.extensions.join(', ') || 'none'}`);
  for (const l of lines) L.push(`  ${l.over ? 'OVER' : 'ok  '}  ${l.item}: ${l.value} (limit ${l.limit})`);
  L.push('');
}
process.stdout.write(L.join('\n'));
if (flags.md) {
  // one table: a row per file, the budget's lines as columns (value, and OVER where it is)
  const items = [...new Set(results.flatMap((x) => x.lines.map((l) => l.item)))];
  const M = [`| file | ${items.join(' | ')} |`, `|---|${items.map(() => '---').join('|')}|`];
  for (const x of results) M.push(`| ${x.file} | ${items.map((it) => { const l = x.lines.find((y) => y.item === it); return l ? `${l.value}${l.over ? ' **OVER**' : ''}` : ''; }).join(' | ')} |`);
  writeFileSync(flags.md, M.join('\n') + '\n');
}
process.exit(flags.strict && anyOver ? 1 : 0);
