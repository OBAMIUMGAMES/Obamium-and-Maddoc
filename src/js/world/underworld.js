/**
 * ONU-KORO, THE GREAT MINE AND THEIR TUNNELS: the underworld, a map of its own (design/mata-nui/ONU_KORO_UNDERWORLD.md).
 * Entered from the island through the tunnels' mouths, left through them (main.js travelBetween); its data is the world
 * `onu` (src/js/world/data/onuData.js), made by tools/onu/city/.
 *
 * What is drawn: cells of geometry (geo.bin) at three levels, the finest near the viewer; each material's texture times
 * the light baked into its vertices (underworldMats.js). No sun, no sky, no day: the fighters are lit by a dim fill and
 * by the few lamps nearest the viewer, as point lights.
 *
 * What is walked: floors one over another (layers.bin, layeredGround.js), half a metre a cell; the camera keeps in the
 * hollows of a coarser grid (roof.bin). What moves: the mine's lift (lift.js) and the Ussals of the stables (ussals.js).
 */
import { onGpuOnly } from './gpuOnly.js';
import * as THREE from 'three';
import { footAt, nearestStand } from './ground.js';
import { LayeredGround, hollows, readLayers } from './layeredGround.js';
import { underworldMaterials } from './underworldMats.js';
import { Lift } from './lift.js';
import { Ussals } from './ussals.js';
import { FLUID } from './worldData.js';

const TAU = Math.PI * 2;
/**
 * The geometry's primitives (export.py geo.bin / geo.json) as buffer geometries: positions and uvs decoded to floats,
 * normals as normalized bytes, the baked light as normalized bytes (`light`: the square root of the light; the
 * material squares it).
 * @param {Uint8Array|object[]} bytes geo.bin, or its primitives as the game's own packing gives them (data/dracomesh.js)
 * @param {{primitives:object[]}} listing geo.json
 * @returns {{level:number, cell:number[], material:string, geometry:THREE.BufferGeometry, centre:number[], radius:number}[]}
 */
export function parseGeo(bytes, listing) {
  const out = [], meshes = Array.isArray(bytes) ? bytes : null;
  const view = (T, [off, len]) => new T(bytes.buffer.slice(bytes.byteOffset + off, bytes.byteOffset + off + len));
  listing.primitives.forEach((p, k) => {
    const m = meshes ? meshes[k] : { position: view(Uint16Array, p.position), uv: view(Int16Array, p.uv), normal: view(Int8Array, p.normal), light: view(Uint8Array, p.light),
      index: p.vertices < 65536 ? view(Uint16Array, p.index) : view(Uint32Array, p.index) };
    if (meshes) meshes[k] = null;                   // (read once)
    const q = m.position, pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i += 3) {
      pos[i] = p.min[0] + q[i] * p.step; pos[i + 1] = p.min[1] + q[i + 1] * p.step; pos[i + 2] = p.min[2] + q[i + 2] * p.step;
    }
    const qu = m.uv, uv = new Float32Array(qu.length);
    for (let i = 0; i < qu.length; i++) uv[i] = qu[i] / 512;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(m.light, 3, true));
    g.setIndex(new THREE.BufferAttribute(m.index, 1));
    g.computeBoundingSphere();
    if (meshes && !p.part) onGpuOnly(g);            // (what moves keeps its numbers: the lift's rope is woven anew)
    const c = [(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2];
    out.push({ level: p.level, cell: p.cell, material: p.material, part: p.part || null, geometry: g, centre: c, radius: Math.hypot(p.max[0] - c[0], p.max[1] - c[1], p.max[2] - c[2]) });
  });
  return out;
}

let caveEnvTex = null;
/**
 * What a metal in the cavern reflects, as a small equirectangular picture (linear, about 1 on average: it multiplies the
 * metal's lit colour): a dark roof, the warm band of the lightstones round the walls, the dim floor.
 */
export function caveEnv() {
  if (caveEnvTex) return caveEnvTex;
  const w = 64, h = 32, d = new Float32Array(w * h * 4);
  const stops = [[0, [0.35, 0.30, 0.26]], [0.38, [0.9, 0.72, 0.5]], [0.5, [2.1, 1.65, 1.05]], [0.6, [1.0, 0.78, 0.55]], [1, [0.3, 0.25, 0.2]]];
  for (let y = 0; y < h; y++) {
    const t = (y + 0.5) / h;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, a] = stops[k], [t1, b] = stops[k + 1], f = (t - t0) / (t1 - t0);
    for (let x = 0; x < w; x++) {
      const lamp = 1 + 0.35 * Math.max(0, Math.cos((x / w) * Math.PI * 12)) * Math.exp(-(((t - 0.5) / 0.08) ** 2));   // lightstones round the walls
      for (let c = 0; c < 3; c++) d[(y * w + x) * 4 + c] = (a[c] + (b[c] - a[c]) * f) * lamp;
      d[(y * w + x) * 4 + 3] = 1;
    }
  }
  caveEnvTex = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType);
  caveEnvTex.mapping = THREE.EquirectangularReflectionMapping;
  caveEnvTex.magFilter = caveEnvTex.minFilter = THREE.LinearFilter;
  caveEnvTex.colorSpace = THREE.LinearSRGBColorSpace;
  caveEnvTex.flipY = true;
  caveEnvTex.needsUpdate = true;
  return caveEnvTex;
}

/**
 * Build the underworld.
 * @param {object} world decodeWorld()'s result for the world `onu`
 * @param {object} cfg CONFIG.onu
 * @param {{files:{floor:Uint8Array, roof:Uint8Array, geo:Uint8Array}, textures:Object<string,{colour:THREE.Texture, normal:THREE.Texture}>}} assets
 * @param {object} groundCfg CONFIG.matanui.ground (the island's ground rules: a body steps and slides alike)
 */
export function buildUnderworld(world, cfg, assets, groundCfg) {
  const meta = world.meta, U = meta.underground;
  const group = new THREE.Group();
  group.name = 'onu';
  const FL = U.floor, RF = U.roof;
  const floor = new Uint16Array(assets.files.floor.buffer.slice(assets.files.floor.byteOffset, assets.files.floor.byteOffset + assets.files.floor.byteLength));
  // (no sea underground: a tunnel below 0 is dry)
  const ground = new LayeredGround({ ...world, sea: false }, groundCfg, { grid: floor, F: FL, layers: readLayers(assets.files.layers), rock: U.rock });
  const hollow = hollows(readLayers(assets.files.roof), RF);

  // --- what is drawn ---
  const mats = underworldMaterials(assets.textures || {}, { ...cfg, max: U.max }, caveEnv);
  const prims = parseGeo(assets.files.geo, U.geo);
  const C1 = U.geo.cell[0], LEVELS = cfg.levels.length + 1;
  // the cells: each holds its meshes at every level, one level shown at a time; what moves (the lift) is on its own
  const cells = new Map(), parts = {};
  let totalTris = 0;
  for (const p of prims) {
    const mesh = new THREE.Mesh(p.geometry, mats.of(p.material));
    mesh.name = `onu:${p.part || p.material}:${p.level}:${p.cell.join(',')}`;
    if (p.material === 'water' || p.material === 'fall') mesh.renderOrder = 2;
    if (p.part) { (parts[p.part] || (parts[p.part] = new THREE.Group())).add(mesh); continue; }
    mesh.matrixAutoUpdate = false;
    const key = p.cell.join(',');
    if (!cells.has(key)) {
      const c = { at: Array.from({ length: LEVELS }, () => new THREE.Group()), cx: p.cell[0], cz: p.cell[1], y0: Infinity, y1: -Infinity, level: -1, tris: new Array(LEVELS).fill(0) };
      for (const g of c.at) { g.visible = false; g.matrixAutoUpdate = false; group.add(g); }
      cells.set(key, c);
    }
    const c = cells.get(key), n = p.geometry.index.count / 3;
    c.at[p.level].add(mesh);
    c.tris[p.level] += n; totalTris += n;
    c.y0 = Math.min(c.y0, p.centre[1] - p.radius); c.y1 = Math.max(c.y1, p.centre[1] + p.radius);
  }
  for (const [k, g] of Object.entries(parts)) { g.name = `onu:${k}`; group.add(g); }
  const lift = U.lift && parts.cage ? new Lift(parts, U.lift, ground, cfg.lift) : null;
  const ussals = assets.ussal ? new Ussals(assets.ussal, U.crabs, cfg.ussal, ground) : null;
  if (ussals) group.add(ussals.group);

  // the mouths: daylight past each one's opening. Seen through it, the island outside that mouth (0.40.0: its view,
  // drawn in the game from just outside the surface mouth - tools/onu/mouthviews.cjs - where there is one; else a
  // plain sky over sunlit ground). Drawn
  // without light or fog; the day it lets in lies in the rock's own baked light (tools/onu/city/land_in.py day()).
  // (No glowing haze across the opening: the
  // owner, 0.39.6: "make the exits of the tunnels more realistic and not glowing white light".)
  const veilMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
  const day = new THREE.Color(cfg.daylight);
  const shade = (geo, f) => {          // vertex colours from f(u, v) -> [r, g, b] over the plane's uv
    const uv = geo.attributes.uv;
    const c = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) c.set(f(uv.getX(i), uv.getY(i)), i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return geo;
  };
  const sky = [0.3, 0.42, 0.6], sun = [day.r * 0.62, day.g * 0.58, day.b * 0.46], field = [0.14, 0.2, 0.1];
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const views = (assets.files && assets.files.views) || {};
  for (const m of U.mouths) {
    const [vw, vh] = cfg.veil;
    const yaw = Math.atan2(-m.out[0], -m.out[1]);      // (a plane faces +z: turn it to face into the tunnel)
    const view = new THREE.Mesh(shade(new THREE.PlaneGeometry(vw, vh, 1, 6), (u, v) =>
      v > 0.22 ? mix(sun, sky, Math.min(1, (v - 0.22) / 0.45)) : mix(field, sun, Math.pow(v / 0.22, 1.4))), veilMat);
    view.position.set(m.at[0] + m.out[0] * 6, m.y + cfg.veilRise, m.at[1] + m.out[1] * 6);
    view.rotation.set(0, yaw, 0);
    view.name = `onu:daylight:${m.id}`;
    group.add(view);
    const bytes = views[m.to];
    if (bytes && typeof createImageBitmap === 'function') {
      createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }), { imageOrientation: 'flipY' }).then((bmp) => {
        const tex = new THREE.Texture(bmp);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.flipY = false;                 // (flipped as it was decoded: a bitmap cannot be flipped on upload everywhere)
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.needsUpdate = true;
        view.material = new THREE.MeshBasicMaterial({ map: tex, fog: false, toneMapped: false, color: new THREE.Color(cfg.viewGain, cfg.viewGain, cfg.viewGain) });
      }).catch(() => {});
    }
  }

  // the fighters' light: a dim fill, and the lamps nearest the viewer
  const fill = new THREE.HemisphereLight(cfg.fill.sky, cfg.fill.ground, cfg.fill.intensity);
  group.add(fill);
  const lamps = [];
  for (let i = 0; i < cfg.lamps.count; i++) {
    const l = new THREE.PointLight(0xffc080, 0, 20, 2);
    l.castShadow = false;
    group.add(l);
    lamps.push(l);
  }
  const fog = new THREE.Fog(cfg.fog.colour, cfg.fog.near, cfg.fog.far);
  const background = new THREE.Color(cfg.fog.colour);

  // --- state that follows the viewer ---
  const focus = new THREE.Vector3();
  const safe = { x: 0, y: 0, z: 0, set: false, t: 0 };
  const place = { region: 0, id: 'onu', name: meta.regions.names.onu, landmark: null };
  const camera = cfg.camera;
  const stats = { drawn: 0, triangles: 0, cells: cells.size, total: totalTris };
  let lampT = 0, clock = 0;
  let nearK = 1;   // the performance ladder's lod rung (setPerf): the fine cells' reach scaled

  function whereIs(x, z, out = {}) {
    out.region = 0; out.id = 'onu'; out.name = meta.regions.names.onu;
    let best = null, bd = Infinity;
    for (const m of meta.landmarks) {
      const d = Math.hypot(m.at[0] - x, m.at[1] - z) / (m.reach || 50);
      if (d < 1 && d < bd) { bd = d; best = m; }
    }
    out.landmark = best;
    return out;
  }

  function placeLamps() {
    const near = [];
    for (const L of U.lights) {
      const d = (L.at[0] - focus.x) ** 2 + (L.at[1] - focus.y) ** 2 + (L.at[2] - focus.z) ** 2;
      if (d < cfg.lamps.reach * cfg.lamps.reach) near.push([d, L]);
    }
    near.sort((a, b) => a[0] - b[0]);
    lamps.forEach((l, i) => {
      const e = near[i];
      if (!e) { l.intensity = 0; return; }
      const L = e[1];
      l.position.set(L.at[0], L.at[1], L.at[2]);
      l.color.setRGB(L.colour[0], L.colour[1], L.colour[2]);
      l.distance = L.reach * cfg.lamps.range;
      l.intensity = L.power * cfg.lamps.gain;
    });
  }

  function update(dt, at, snap = false) {
    focus.set(at.x, at.y ?? ground.height(at.x, at.z), at.z);
    ground.focusY = focus.y;
    ground.dt = dt || 1 / 60;
    // the cells: the finest level nearest the viewer, coarser ones out to `far`, none past it
    let drawn = 0, triangles = 0;
    for (const c of cells.values()) {
      const x0 = c.cx * C1, z0 = c.cz * C1;
      const dx = Math.max(x0 - focus.x, 0, focus.x - x0 - C1), dz = Math.max(z0 - focus.z, 0, focus.z - z0 - C1), d = Math.hypot(dx, dz);
      let level = 0;
      while (level < LEVELS - 1 && d > cfg.levels[level] * nearK + (c.level >= 0 && c.level <= level ? cfg.lodSlack : 0)) level++;
      if (d > cfg.far) level = -1;
      if (level !== c.level) {
        if (c.level >= 0) c.at[c.level].visible = false;
        if (level >= 0) c.at[level].visible = true;
        c.level = level;
      }
      if (level >= 0) { drawn += c.at[level].children.length; triangles += c.tris[level]; }
    }
    mats.update(clock = (clock + (dt || 0)) % 3600);
    stats.drawn = drawn; stats.triangles = triangles;
    if ((lampT -= dt) <= 0 || snap) { lampT = 0.25; placeLamps(); }
    safe.t -= dt;
    if (safe.t <= 0) {
      safe.t = 0.4;
      if (Math.abs(focus.y - ground.height(focus.x, focus.z, focus.y)) < 0.3 && ground.standable(focus.x, focus.z, 1.0, focus.y) && ground.fluidAt(focus.x, focus.z, focus.y).depth < 0.3) {
        safe.x = focus.x; safe.y = focus.y; safe.z = focus.z; safe.set = true;
      }
      whereIs(focus.x, focus.z, place);
    }
  }

  /** The mouth a body at `pos` has walked out of, or null (main.js takes him up to where it leads). */
  function mouthAt(pos) {
    for (const m of U.mouths) {
      const dx = pos.x - m.at[0], dz = pos.z - m.at[1];
      // past the line `leave` m in from the opening, within its width
      const along = dx * m.out[0] + dz * m.out[1], side = Math.abs(-dx * m.out[1] + dz * m.out[0]);
      if (along > -m.leave && side < cfg.mouthWidth && Math.abs(pos.y - m.y) < 4) return m;
    }
    return null;
  }

  /** How far (m, up to maxD) a line from (px, py, pz) along (sx, sy, sz) stays in the open. */
  function arm(px, py, pz, sx, sy, sz, maxD, low) {
    let d = 0;
    for (const step of [1, 0.25]) {
      while (d + step <= maxD) {
        const k = d + step, y = py + sy * k, h = hollow(px + sx * k, pz + sz * k, y);
        if (!h || y > h.roof - camera.roofMargin || y < h.floor + low) break;
        d = k;
      }
    }
    return d;
  }

  const startMouth = () => U.mouths.find((m) => m.id === U.start) || U.mouths[0];

  const map = {
    id: 'onu',
    name: meta.name,
    openWorld: true,
    underworld: true,
    enclosed: true,                         // (rock all round: the smoothed camera is kept out of it too, main.js)
    group, snapDown: groundCfg.snapDown,
    world, ground, stats,
    day: null, sky: null,
    clip: cfg.clip,
    get start() { const m = startMouth(); return { x: m.arrive[0], z: m.arrive[1], facing: m.facing }; },
    showcase: null,
    reflect: cfg.reflect,
    activate(scene) { scene.fog = fog; scene.background = background; group.visible = true; },
    /**
     * The performance manager's levels (perf/perfManager.js levels()): the fine cells' reach follows the lod rung, as
     * the island's props do. The lamps stay (a change in the count of lights recompiles every lit program: a stall).
     */
    setPerf(lv) { nearK = Math.max(0.5, Math.min(1, lv && lv.lod != null ? lv.lod : 1)); },
    setDrawOrder() {},
    quality: { q: 1, want: 1 },
    beforeRender() {},
    deactivate() { group.visible = false; },
    mouthAt, lift, ussals,
    /** The mouth `id` (where one arrives from the island: { x, z, facing }), or null. */
    arrival(id) { const m = U.mouths.find((q) => q.id === id || q.to === id); return m ? { x: m.arrive[0], z: m.arrive[1], facing: m.facing } : null; },
    groundHeight: (x, z, y) => ground.height(x, z, y),
    surfaceAt: () => 'stone',
    resolve: (px, pz, nx, nz, radius, y, ground0, rules) => ground.resolve(px, pz, nx, nz, radius, y, ground0, rules),
    waypoint: (from, to) => to,
    sameLevel(a, b) {
      const ha = ground.height(a.x, a.z, a.y), hb = ground.height(b.x, b.z, b.y);
      return Math.abs(ha - hb) < 1.2 + groundCfg.maxClimb * Math.hypot(a.x - b.x, a.z - b.z);
    },
cameraFloor(x, z) {
      const h = hollow(x, z, focus.y + camera.eye);
      if (!h) return focus.y + camera.margin;
      const w = ground.fluidAt(x, z, h.floor + 0.1);
      return Math.max(h.floor, w.kind ? w.level : -Infinity) + camera.margin;
    },
    cameraCeiling(x, z) {
      const h = hollow(x, z, focus.y + camera.eye);
      return h ? Math.max(h.roof - camera.roofMargin, focus.y + camera.margin + 0.2) : focus.y + camera.eye + 0.4;
    },
    confineCamera(pos, look) {
      // back along the line from the subject to the last point over the floor and under the roof
      const dx = pos.x - look.x, dz = pos.z - look.z, d = Math.hypot(dx, dz), y0 = focus.y + camera.eye;
      let k = 0;
      for (let s = 0.5; s <= d; s += 0.5) {
        const h = hollow(look.x + dx * s / d, look.z + dz * s / d, y0 + (pos.y - y0) * s / d);
        if (!h || h.roof - h.floor < camera.margin + camera.roofMargin) break;
        k = s;
      }
      if (d > 0 && k < d) { pos.x = look.x + dx * k / d; pos.z = look.z + dz * k / d; }
      const h = hollow(pos.x, pos.z, pos.y);
      if (h) pos.y = Math.min(Math.max(pos.y, h.floor + camera.margin), h.roof - camera.roofMargin);
      return pos;
    },
    cameraReach(px, pz, yaw, maxD) {
      const rise = (camera.top - camera.eye) / Math.max(1, maxD);
      return arm(px, focus.y + camera.eye, pz, Math.sin(yaw), rise, Math.cos(yaw), maxD, 0.2);
    },
    /** How far (m) the camera's arm is free from (px, py, pz) toward `yaw` at the elevation `elev` (matanui.js cameraClear). */
    cameraClear(px, py, pz, yaw, elev, maxD) {
      return arm(px, py, pz, Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev), maxD, 0.4);
    },
    bounds: () => ({ x: focus.x, y: ground.height(focus.x, focus.z, focus.y), z: focus.z, radius: cfg.arena.radius, top: cfg.arena.top }),
    spawnPoint(near, minD = cfg.arena.spawn[0], maxD = cfg.arena.spawn[1], rnd = Math.random) {
      const y0 = ground.height(near.x, near.z, near.y ?? focus.y);
      for (let tries = 0; tries < 48; tries++) {
        const a = rnd() * TAU, d = minD + rnd() * (maxD - minD);
        const x = near.x + Math.sin(a) * d, z = near.z + Math.cos(a) * d;
        if (!ground.standable(x, z, 1.4, y0 + 4)) continue;
        if (Math.abs(ground.height(x, z, y0 + 4) - y0) > cfg.arena.spawnRise) continue;
        return { x, z };
      }
      return { x: near.x, z: near.z };
    },
    fireSpots() {
      const spots = [];
      for (const [r, n] of cfg.arena.fireRings) for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + r * 0.1, x = focus.x + Math.sin(a) * r, z = focus.z + Math.cos(a) * r;
        if (ground.standable(x, z, 0.5, focus.y + 4)) spots.push({ x, z, y: ground.height(x, z, focus.y + 4) });
      }
      return spots;
    },
    update,
    prepare(x, z, y) { update(0, { x, y: ground.height(x, z, y === undefined ? Infinity : y + groundCfg.stepUp), z }, true); },
    standNear(x, z, y, reach = 60) { return nearestStand(ground, x, z, 1.4, reach, y); },
    standAt(x, z, y) { return footAt(ground, x, z, y); },
    fluidKind(pos) { const k = ground.fluidAt(pos.x, pos.z, pos.y).kind; return k === FLUID.LAVA ? 'lava' : k === FLUID.WATER ? 'water' : null; },
    get place() { return place; },
    whereIs,
    safePoint(x = focus.x, z = focus.z) {
      if (safe.set) return { x: safe.x, y: safe.y, z: safe.z };
      return nearestStand(ground, x, z, 1.4, 120) || (() => { const m = startMouth(); return { x: m.arrive[0], y: m.y, z: m.arrive[1] }; })();
    },
    lost(pos, fluids = true) {
      if (!world.field.inside(pos.x, pos.z)) return true;
      if (pos.y < ground.height(pos.x, pos.z, pos.y) - 2) return true;
      if (!fluids) return false;
      if (pos.y > ground.height(pos.x, pos.z, pos.y) + 0.5) return false;
      const f = ground.fluidAt(pos.x, pos.z, pos.y);
      return f.kind ? f.depth > groundCfg.wade + 0.4 : false;
    },
    dispose() {
      // (its pictures too: they were made for it alone, main.js loadOnu; a world let go is let go whole)
      for (const t of Object.values((assets && assets.textures) || {})) for (const x of Object.values(t || {})) if (x && x.isTexture) x.dispose();
      for (const p of prims) p.geometry.dispose();
      mats.dispose();
      veilMat.dispose();
    },
  };
  group.visible = false;
  return map;
}
