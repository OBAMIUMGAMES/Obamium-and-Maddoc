// The counting half of tools/matanui/villagecheck.mjs: pure functions over a plain description of a glTF scene (no
// gltf-transform, no file access), so that tests can feed them made-up scenes (tests/unit/perf/villagecheck.test.mjs).
// The rules they apply are the import pipeline's (design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md, section 5).
//
// A scene description, as villagecheck.mjs builds it from a file:
//   { nodes: [{ name, mesh, worldBounds: {lo:[x,y,z], hi:[x,y,z]}, translated }],   one per node that draws a mesh
//     meshes: { <mesh>: [{ mode, count, material }] },                            count: indices (or vertices)
//     materials: [{ name, alphaMode, doubleSided, textures: [texture index] }],
//     textures: [{ mimeType, width, height, levels? }],
//     skins: [{ joints }], animations: [{ channels, keys, duration }], extensions: [name] }

/**
 * Level-of-detail naming: `<model>__lod<n>` (the kits' contract, tools/matanui/kits/README.md), and the common
 * exporters' `<model>_LOD<n>` / `<model>_lod<n>` / `<model>-lod<n>`. A name without a suffix is level 0.
 */
export const LOD_NAME = /^(.*?)(?:__lod|_LOD|_lod|-lod)(\d+)$/;

/**
 * Collision proxies: `<model>__col` or `<model>__col<n>` (this project), Unreal's `UCX_` / `UBX_` / `UCP_` / `USP_`
 * prefixes, Godot's `-col` / `-colonly` suffixes. A proxy is never drawn and its triangles are not counted as drawn.
 */
export const COLLISION_NAME = /(^(UCX|UBX|UCP|USP)_)|(__col\d*$)|(-col(only)?$)/i;

/** A node or mesh name's model and level (LOD_NAME). */
export function lodOf(name) {
  const m = LOD_NAME.exec(name || '');
  return m ? { model: m[1], level: Number(m[2]) } : { model: name || '', level: 0 };
}

/** Whether `name` is a collision proxy (COLLISION_NAME). */
export function isCollision(name) { return COLLISION_NAME.test(name || ''); }

/**
 * Triangles a primitive draws.
 * @param {number} mode glTF primitive mode (4 triangles, 5 strip, 6 fan; 0-3 points and lines draw none)
 * @param {number} count its index count, or vertex count when it has no indices
 */
export function primitiveTriangles(mode, count) {
  if (mode === undefined || mode === 4) return Math.floor(count / 3);
  if (mode === 5 || mode === 6) return Math.max(0, count - 2);
  return 0;
}

/**
 * The GPU format a texture ends up in and its bytes a texel: KTX2 (Basis ETC1S or UASTC) is transcoded on the device
 * to ASTC 4x4 or ETC2 RGBA (1 B a texel; phase 7's plan), PNG, JPEG and WebP are uploaded as RGBA8 (4 B a texel: a
 * JPEG's missing alpha does not make it smaller, audit 05 section 5.3).
 */
export function textureFormat(mimeType) {
  if (mimeType === 'image/ktx2') return { format: 'ktx2 (astc 4x4 / etc2)', bpt: 1, compressed: true };
  return { format: `${(mimeType || 'unknown').replace('image/', '')} (rgba8)`, bpt: 4, compressed: false };
}

/**
 * A texture's estimated GPU bytes: width x height x bytes a texel, x 4/3 with a full mip chain.
 * @param {number} width
 * @param {number} height
 * @param {number} bpt bytes a texel (textureFormat)
 * @param {boolean} [mips] a full chain (three.js makes one for every power-of-two texture and on WebGL 2 for any)
 */
export function textureBytes(width, height, bpt, mips = true) {
  return width * height * bpt * (mips ? 4 / 3 : 1);
}

/**
 * Materials that are never cut into cells: few triangles, no shadow, added light (the kits' `glow`, `halo` and
 * `water`; an alpha-blended material of an imported file). They stay one mesh for the whole village, so cutting does
 * not multiply their draw calls.
 */
export function keptWhole(material) {
  return !!material && (material.alphaMode === 'BLEND' || /^(glow|halo|water)$/.test(material.name || ''));
}

/**
 * Cut what is drawn into square cells by each node's middle in plan: the triangles in each cell and the draw calls if
 * each cell were merged by material (structures.js today merges the whole site; audit 04, B9). Materials in `whole`
 * are not cut: one call each for the whole scene.
 * @param {{x:number, z:number, tris:number, materials:Iterable<any>}[]} items one per drawn node
 * @param {number} cell m
 * @param {Set<any>} [whole] materials kept whole (keptWhole)
 * @returns {{cells:number, calls:number, maxTris:number}}
 */
export function cellsOf(items, cell, whole = new Set()) {
  const by = new Map(), kept = new Set();
  for (const it of items) {
    const key = `${Math.floor(it.x / cell)},${Math.floor(it.z / cell)}`;
    let c = by.get(key);
    if (!c) { c = { tris: 0, mats: new Set() }; by.set(key, c); }
    c.tris += it.tris;
    for (const m of it.materials) (whole.has(m) ? kept : c.mats).add(m);
  }
  let calls = kept.size, maxTris = 0;
  for (const c of by.values()) { calls += c.mats.size; maxTris = Math.max(maxTris, c.tris); }
  return { cells: by.size, calls, maxTris };
}

/** The union of boxes ({lo, hi}); null for none. */
export function unionBounds(boxes) {
  let lo = null, hi = null;
  for (const b of boxes) {
    if (!b) continue;
    if (!lo) { lo = b.lo.slice(); hi = b.hi.slice(); continue; }
    for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], b.lo[c]); hi[c] = Math.max(hi[c], b.hi[c]); }
  }
  return lo ? { lo, hi } : null;
}

/**
 * Whether a node stands at its own origin, as a kit's models do: not moved by its node, and its plan footprint (its
 * bounds in x and z, widened by 1 m) covers the origin. A file is a kit when no node is moved and at least half stand
 * at their origin; a village exported with its transforms applied has unmoved nodes too, but its pieces lie away from
 * the origin, so it still reads as placed.
 * @param {{translated:boolean, worldBounds:{lo:number[], hi:number[]}}} n
 */
export function atOrigin(n) {
  const b = n.worldBounds;
  return !n.translated && !!b && b.lo[0] <= 1 && b.hi[0] >= -1 && b.lo[2] <= 1 && b.hi[2] >= -1;
}

/**
 * What a scene costs: everything the budget is compared on.
 * @param {object} scene the description (file header)
 * @param {{cell:number}} o `cell`: m of the culling cells
 * @returns {object} the report (see villagecheck.mjs for how it is printed)
 */
export function summarize(scene, o) {
  const drawn = [], proxies = [];
  for (const n of scene.nodes) (isCollision(n.name) || isCollision(n.meshName) ? proxies : drawn).push(n);
  const levelOf = (n) => lodOf(n.name).level;
  const modelOf = (n) => lodOf(n.name).model;
  const trisOf = (n) => (scene.meshes[n.mesh] || []).reduce((s, p) => s + primitiveTriangles(p.mode, p.count), 0);
  const matsOf = (n) => new Set((scene.meshes[n.mesh] || []).map((p) => p.material));

  // a kit (every model at its own origin, the game places it) or a placed scene (a village as laid out). In a kit
  // a "model" is every node of one name; in a placed scene each node is a piece of its own (twelve huts are twelve).
  const models = new Set(drawn.map(modelOf));
  // (most, not all: a kit's ramp may hang off its pivot - Le-Koro's ramp_a starts 3.6 m out; a baked village has a
  //  piece or two near its middle at most)
  const layout = drawn.length > 0 && drawn.every((n) => !n.translated) && drawn.filter(atOrigin).length * 2 >= drawn.length ? 'kit' : 'placed';
  const pieceOf = layout === 'kit' ? modelOf : (n) => n;
  const pieceName = (k) => (typeof k === 'string' ? k : k.name);

  // per level: triangles, nodes, primitives as authored, calls if merged by material, the largest model or piece
  const levels = [];
  for (const n of drawn) {
    const L = levelOf(n);
    while (levels.length <= L) levels.push({ level: levels.length, tris: 0, nodes: 0, primitives: 0, materials: new Set(), models: new Map() });
    const lv = levels[L], t = trisOf(n);
    lv.tris += t; lv.nodes++; lv.primitives += (scene.meshes[n.mesh] || []).length;
    for (const m of matsOf(n)) lv.materials.add(m);
    lv.models.set(pieceOf(n), (lv.models.get(pieceOf(n)) || 0) + t);
  }
  const lods = levels.map((lv) => {
    let maxModel = 0, maxName = '';
    for (const [k, t] of lv.models) if (t > maxModel) { maxModel = t; maxName = pieceName(k); }
    return { level: lv.level, tris: lv.tris, nodes: lv.nodes, primitives: lv.primitives, callsMerged: lv.materials.size, models: lv.models.size, maxModel, maxName };
  });

  // bounds: of the whole (lod0), and the largest model / mesh in plan
  const lod0 = drawn.filter((n) => levelOf(n) === 0);
  const all = unionBounds(lod0.map((n) => n.worldBounds));
  const plan = (b) => (b ? Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2]) : 0);
  let maxMesh = 0, maxMeshName = '';
  for (const n of lod0) { const e = plan(n.worldBounds); if (e > maxMesh) { maxMesh = e; maxMeshName = n.name; } }
  const byModel = new Map();
  for (const n of lod0) byModel.set(pieceOf(n), unionBounds([byModel.get(pieceOf(n)), n.worldBounds]));
  let maxModelExtent = 0, maxModelExtentName = '';
  for (const [k, b] of byModel) { const e = plan(b); if (e > maxModelExtent) { maxModelExtent = e; maxModelExtentName = pieceName(k); } }

  // cells (lod0, by each node's middle in plan; glow, halo, water and blended materials kept whole)
  const whole = new Set();
  scene.materials.forEach((m, i) => { if (keptWhole(m)) whole.add(i); });
  const cells = cellsOf(lod0.map((n) => ({ x: (n.worldBounds.lo[0] + n.worldBounds.hi[0]) / 2, z: (n.worldBounds.lo[2] + n.worldBounds.hi[2]) / 2, tris: trisOf(n), materials: matsOf(n) })), o.cell, whole);

  // materials actually drawn, their alpha and sides
  const used = new Set();
  for (const n of drawn) for (const m of matsOf(n)) used.add(m);
  const mats = [...used].filter((i) => i !== undefined && i !== null).map((i) => scene.materials[i]).filter(Boolean);
  const blend = mats.filter((m) => m.alphaMode === 'BLEND').length, mask = mats.filter((m) => m.alphaMode === 'MASK').length;
  const doubleSided = mats.filter((m) => m.doubleSided).length;

  // textures (those the file holds; a texture no material uses is still shipped)
  const tex = scene.textures.map((t) => { const f = textureFormat(t.mimeType); return { ...t, ...f, bytes: t.width && t.height ? textureBytes(t.width, t.height, f.bpt) : 0 }; });
  const texBytes = tex.reduce((s, t) => s + t.bytes, 0);
  const texMax = tex.reduce((s, t) => Math.max(s, t.width || 0, t.height || 0), 0);
  const uncompressed = tex.filter((t) => !t.compressed).length;

  const proxyTris = proxies.reduce((s, n) => s + trisOf(n), 0);
  const joints = (scene.skins || []).reduce((s, k) => Math.max(s, k.joints), 0);
  return {
    layout, models: models.size, lods,
    bounds: all, size: all ? [0, 1, 2].map((c) => all.hi[c] - all.lo[c]) : [0, 0, 0],
    centre: all ? [0, 1, 2].map((c) => (all.lo[c] + all.hi[c]) / 2) : [0, 0, 0],
    extent: layout === 'kit' ? maxModelExtent : plan(all), extentName: layout === 'kit' ? maxModelExtentName : '',
    maxModelExtent, maxModelExtentName, maxMesh, maxMeshName,
    cell: o.cell, cells,
    materials: mats.length, materialNames: mats.map((m) => m.name), blend, mask, doubleSided,
    textures: tex.length, textureList: tex, texBytes, texMax, uncompressed,
    collision: { nodes: proxies.length, tris: proxyTris },
    skins: (scene.skins || []).length, joints,
    animations: (scene.animations || []).length, animKeys: (scene.animations || []).reduce((s, a) => s + a.keys, 0),
    extensions: scene.extensions || [],
  };
}

/**
 * The report against a budget: one line per limit, with the value, the limit and whether it is over.
 * @param {object} r summarize()'s report
 * @param {object} b a budget (CONFIG.perf.imports.budgets.*)
 * @returns {{item:string, value:number|string, limit:number|string, over:boolean}[]}
 */
export function compare(r, b) {
  const out = [];
  const line = (item, value, limit, over) => out.push({ item, value, limit, over: !!over });
  const max = (item, value, limit) => { if (limit !== undefined) line(item, value, limit, value > limit); };
  const per = b.per === 'model' || r.layout === 'kit' ? 'model' : 'file';
  (b.tris || []).forEach((limit, L) => {
    const lv = r.lods[L], item = `triangles lod${L}${per === 'model' ? ' (largest model)' : ''}`;
    // (a level the file does not have is not a pass: it is 'none', and the levels line below is what is over)
    if (!lv) { line(item, 'none', limit, false); return; }
    max(item, per === 'model' ? lv.maxModel : lv.tris, limit);
  });
  if (b.lods !== undefined) line('levels of detail', r.lods.length, `>= ${b.lods}`, r.lods.length < b.lods);
  // (each level no richer than the one before it)
  for (let L = 1; L < r.lods.length; L++) if (r.lods[L].tris > r.lods[L - 1].tris) line(`lod${L} not richer than lod${L - 1}`, r.lods[L].tris, `<= ${r.lods[L - 1].tris}`, true);
  max('draw calls merged by material (lod0)', r.lods[0] ? r.lods[0].callsMerged : 0, b.callsMerged);
  if (r.layout !== 'kit') {
    max(`draw calls in ${r.cell} m cells (all cells)`, r.cells.calls, b.callsCells);
    max(`triangles in the fullest ${r.cell} m cell`, r.cells.maxTris, b.cellTris);
    max('largest mesh across (m)', +r.maxMesh.toFixed(1), b.meshExtent);
  }
  max(r.layout === 'kit' ? 'largest model across (m)' : 'across in plan (m)', +r.extent.toFixed(1), b.extent);
  max('materials', r.materials, b.materials);
  max('alpha-blended materials', r.blend, b.blend);
  max('alpha-tested materials', r.mask, b.mask);
  max('textures', r.textures, b.textures);
  max('largest texture side (px)', r.texMax, b.textureSize);
  max('texture GPU MB (estimate, mips)', +(r.texBytes / 1048576).toFixed(2), b.textureMB);
  if (b.textures > 0 && r.textures > 0) line('textures not KTX2', r.uncompressed, 0, r.uncompressed > 0);
  if (b.joints !== undefined) max('joints in a skin', r.joints, b.joints);
  if (b.collision) line('collision proxies', r.collision.nodes, '>= 1', r.collision.nodes === 0);
  return out;
}
