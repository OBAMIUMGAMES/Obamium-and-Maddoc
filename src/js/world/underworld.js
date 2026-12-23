/**
 * ONU-KORO AND ITS TUNNELS: the underworld, a map of its own (design/mata-nui/ONU_KORO_UNDERWORLD.md). Entered from
 * the island through the tunnels' mouths, left through them (main.js travelBetween); its data is the world `onu`
 * (src/js/world/data/onuData.js, made by tools/onu/: shell, koro, light, fields, export, world, textures).
 *
 * What is drawn: the cavern and the tunnels as cells of geometry (geo.bin; export.py), the finer level near the viewer
 * and the coarser one farther, each material's texture times the light baked into its vertices (light.py: the
 * lightstones, the lamps, the daylight at the mouths). No sun, no sky, no day: the fighters are lit by a dim fill and
 * by the few lamps nearest the viewer, as point lights.
 *
 * What is walked: the floor (0.5 m, fields.py: the first floor up from the bottom, the rock ROCK m high) as mounds on
 * the ground (ground.js addMound): a body's radius is kept off the rock by pushOut, as off a landmark's walls; the
 * height field (1 m) lies just under it. The camera keeps over the floor and under the roof (1 m).
 */
import * as THREE from 'three';
import { Ground, footAt, nearestStand } from './ground.js';
import { FLUID } from './worldData.js';

const TAU = Math.PI * 2;
/** m along each side of one mound of the floor (a body's ring reads a few at most at a time). */
const MOUND = 64;

/**
 * The geometry's primitives (export.py geo.bin / geo.json) as buffer geometries: positions and uvs decoded to floats,
 * normals as normalized bytes, the baked light as normalized bytes (`light`: the square root of the light; the
 * material squares it).
 * @param {Uint8Array} bytes geo.bin
 * @param {{primitives:object[]}} listing geo.json
 * @returns {{level:number, cell:number[], material:string, geometry:THREE.BufferGeometry, centre:number[], radius:number}[]}
 */
export function parseGeo(bytes, listing) {
  const out = [];
  const ab = bytes.buffer, base = bytes.byteOffset;
  const view = (T, [off, len]) => new T(ab.slice(base + off, base + off + len));
  for (const p of listing.primitives) {
    const q = view(Uint16Array, p.position), pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i += 3) {
      pos[i] = p.min[0] + q[i] * p.step; pos[i + 1] = p.min[1] + q[i + 1] * p.step; pos[i + 2] = p.min[2] + q[i + 2] * p.step;
    }
    const qu = view(Int16Array, p.uv), uv = new Float32Array(qu.length);
    for (let i = 0; i < qu.length; i += 2) { uv[i] = p.uvMin[0] + (qu[i] + 32768) * p.uvStep; uv[i + 1] = p.uvMin[1] + (qu[i + 1] + 32768) * p.uvStep; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(view(Int8Array, p.normal), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(view(Uint8Array, p.light), 3, true));
    g.setIndex(new THREE.BufferAttribute(p.vertices < 65536 ? view(Uint16Array, p.index) : view(Uint32Array, p.index), 1));
    g.computeBoundingSphere();
    const c = [(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2];
    out.push({ level: p.level, cell: p.cell, material: p.material, geometry: g, centre: c, radius: Math.hypot(p.max[0] - c[0], p.max[1] - c[1], p.max[2] - c[2]) });
  }
  return out;
}

/**
 * A material of the underworld: its colour texture times the baked light (the vertex colour squared, over the bake's
 * exposure), the normal map's grain read against a fixed light as a little relief; `emissive`: the lightstones, their
 * own picture bright whatever the bake. Fogged.
 */
export function underworldMaterial({ colour, normal, emissive = false, expose = 0.5, gain = 1, relief = 0.35, glow = 2.4, metal = 0 }) {
  const m = new THREE.MeshBasicMaterial({ map: colour || null, color: 0xffffff, vertexColors: !emissive, fog: true });
  if (metal) {   // a metal (the Suva's gold): its lit colour times a reflection of the lamplit cavern, so it shines as it turns
    m.envMap = caveEnv();
    m.combine = THREE.MultiplyOperation;
    m.reflectivity = metal;
  }
  const U = { uGain: { value: gain / expose }, uRelief: { value: normal ? relief : 0 }, uGlow: { value: glow } };
  m.userData.uniforms = U;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    if (normal) s.uniforms.uNormal = { value: normal };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uGain; uniform float uRelief; uniform float uGlow;${normal ? '\nuniform sampler2D uNormal;' : ''}`)
      .replace('#include <color_fragment>', emissive
        ? 'diffuseColor.rgb *= uGlow;'
        : `diffuseColor.rgb *= vColor * vColor * uGain;${normal ? `
        { vec3 nt = texture2D(uNormal, vMapUv).xyz * 2.0 - 1.0;
          float r = dot(normalize(nt), normalize(vec3(0.35, 0.45, 0.82))) / 0.82;
          diffuseColor.rgb *= mix(1.0, clamp(r, 0.55, 1.3), uRelief); }` : ''}`);
  };
  m.customProgramCacheKey = () => `onu:${emissive ? 'e' : 'l'}:${normal ? 'n' : ''}:${metal ? 'm' : ''}`;
  return m;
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

/** The mean colour of a picture (0..1 linear-ish sRGB), from it drawn 8 x 8; null where no canvas can be had. */
function meanColour(bmp) {
  try {
    const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(8, 8) : Object.assign(document.createElement('canvas'), { width: 8, height: 8 });
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data;
    let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4 * 255, lin = (v) => Math.pow(v, 2.2);
    const out = [lin(r / n), lin(gg / n), lin(b / n)];
    const top = Math.max(...out, 1e-3);
    return out.map((v) => v / top);     // (its hue at full strength: the spill's gain sets how bright)
  } catch (e) {
    return null;
  }
}

/**
 * The underworld's floor as mounds on `ground` (ground.js addMound): squares of MOUND m sharing their edge samples, a
 * square that is all rock left out. Rock stands `rock` m over the floor's quantization: walls.
 * @returns {number} how many mounds
 */
export function floorMounds(ground, floor, F, rockHeight) {
  const per = Math.round(MOUND / F.cell);
  let n = 0;
  for (let k0 = 0; k0 < F.nz - 1; k0 += per) {
    for (let i0 = 0; i0 < F.nx - 1; i0 += per) {
      const nx = Math.min(per, F.nx - 1 - i0) + 1, nz = Math.min(per, F.nz - 1 - k0) + 1;
      const h = new Float32Array(nx * nz);
      let open = 0, top = -Infinity;
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
        const v = floor[(k0 + k) * F.nx + i0 + i];
        const y = v === F.rock ? rockHeight : F.min + v * F.step;
        if (v !== F.rock) open++;
        h[k * nx + i] = y;
        if (y > top) top = y;
      }
      if (!open) continue;
      const w = (nx - 1) * F.cell, d = (nz - 1) * F.cell;
      const cx = F.x0 + i0 * F.cell + w / 2, cz = F.z0 + k0 * F.cell + d / 2;
      ground.addMound({ x: cx, z: cz, y: 0, g: { x0: -w / 2, z0: -d / 2, cell: F.cell, nx, nz, h, reach: Math.hypot(w, d) / 2, top }, id: `onu:floor:${i0}:${k0}`, climb: false });
      n++;
    }
  }
  return n;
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
  const ground = new Ground({ ...world, sea: false }, groundCfg);   // (no sea underground: a tunnel below 0 is dry)
  const u16 = (b) => new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const floor = u16(assets.files.floor), roof = u16(assets.files.roof);
  const FL = U.floor, RF = U.roof;
  const mounds = floorMounds(ground, floor, FL, U.rock);

  /** The floor at (x, z) between its four samples, NaN in the rock (or off the grid). */
  function floorAt(x, z) {
    const u = (x - FL.x0) / FL.cell, v = (z - FL.z0) / FL.cell;
    if (!(u >= 0 && v >= 0 && u < FL.nx - 1 && v < FL.nz - 1)) return NaN;
    const i = Math.floor(u), k = Math.floor(v), p = k * FL.nx + i, fu = u - i, fv = v - k;
    const a = floor[p], b = floor[p + 1], c = floor[p + FL.nx], d = floor[p + FL.nx + 1];
    if (a === FL.rock || b === FL.rock || c === FL.rock || d === FL.rock) {
      const near = fv < 0.5 ? (fu < 0.5 ? a : b) : (fu < 0.5 ? c : d);
      return near === FL.rock ? NaN : FL.min + near * FL.step;
    }
    return FL.min + ((a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv) * FL.step;
  }
  /** The roof over (x, z), NaN in the rock. */
  function roofAt(x, z) {
    const i = Math.round((x - RF.x0) / RF.cell), k = Math.round((z - RF.z0) / RF.cell);
    if (i < 0 || k < 0 || i >= RF.nx || k >= RF.nz) return NaN;
    const v = roof[k * RF.nx + i];
    return v ? RF.min + (v - 1) * RF.step : NaN;
  }

  // --- what is drawn ---
  const tex = assets.textures || {};
  const mats = new Map();
  const materialOf = (name) => {
    if (!mats.has(name)) {
      const t = tex[name];
      const emissive = name === 'lightstone' || name === 'window' || name === 'lava';
      mats.set(name, underworldMaterial({ colour: t ? t.colour : null, normal: t && !emissive ? t.normal : null, emissive, expose: U.expose, gain: cfg.gain, relief: cfg.relief, glow: cfg.glow, metal: name === 'suva_gold' ? (cfg.metalReflect ?? 0.9) : 0 }));
      if (!t) mats.get(name).color.set(cfg.plain[name] ?? 0x6b625a);
    }
    return mats.get(name);
  };
  const prims = parseGeo(assets.files.geo, U.geo);
  // the cells: each coarse cell (U.geo.cell[1] m) holds its coarse meshes and the fine meshes of the cells inside it
  const ratio = Math.round(U.geo.cell[1] / U.geo.cell[0]);
  const cells = new Map();
  const cellOf = (key, cx, cz) => {
    if (!cells.has(key)) {
      const c = { fine: new THREE.Group(), coarse: new THREE.Group(), cx, cz, level: -1, tris: [0, 0] };
      c.fine.visible = c.coarse.visible = false;
      group.add(c.fine, c.coarse);
      cells.set(key, c);
    }
    return cells.get(key);
  };
  let totalTris = 0;
  for (const p of prims) {
    const cx = p.level ? p.cell[0] : Math.floor(p.cell[0] / ratio), cz = p.level ? p.cell[1] : Math.floor(p.cell[1] / ratio);
    const c = cellOf(`${cx},${cz}`, cx, cz);
    const mesh = new THREE.Mesh(p.geometry, materialOf(p.material));
    mesh.name = `onu:${p.material}:${p.level}:${p.cell.join(',')}`;
    mesh.matrixAutoUpdate = false;
    (p.level ? c.coarse : c.fine).add(mesh);
    c.tris[p.level] += p.geometry.index.count / 3;
    totalTris += p.geometry.index.count / 3;
  }
  const C1 = U.geo.cell[1];

  // the water: the fluid grid's cells as one surface at their level
  const waterMesh = (() => {
    const g = world.grid, pos = [], idx = [];
    const lvl = world.fluidLevel;
    for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
      const p = k * g.nx + i;
      if (world.fluid[p] !== FLUID.WATER) continue;
      const x = g.x0 + i * g.cell, z = g.z0 + k * g.cell, y = lvl[p], h = g.cell / 2 + 0.05, n = pos.length / 3;
      pos.push(x - h, y, z - h, x + h, y, z - h, x + h, y, z + h, x - h, y, z + h);
      idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
    }
    if (!idx.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cfg.water.colour, transparent: true, opacity: cfg.water.opacity, depthWrite: false, fog: true }));
    m.name = 'onu:water';
    m.renderOrder = 2;
    return m;
  })();
  if (waterMesh) group.add(waterMesh);

  // the mouths: daylight past each one's opening. Seen through it, the island outside that mouth (0.40.0: its view,
  // drawn in the game from just outside the surface mouth - tools/onu/mouthviews.cjs - where there is one; else a
  // plain sky over sunlit ground); on the floor inside, the light it spills, the view's own colour, fading into the
  // dark. Drawn without light or fog; the spill added to what is under it. (No glowing haze across the opening: the
  // owner, 0.39.6: "make the exits of the tunnels more realistic and not glowing white light".)
  const veilMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false });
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
  const spillOf = (geo, tint) => shade(geo, (u, v) => {
    const k = Math.pow(v, 2.2) * (1 - Math.pow(Math.abs(u - 0.5) * 2, 2.5)) * cfg.spillGain;
    return [tint[0] * k, tint[1] * k, tint[2] * k];
  });
  for (const m of U.mouths) {
    const [vw, vh] = cfg.veil;
    const yaw = Math.atan2(-m.out[0], -m.out[1]);      // (a plane faces +z: turn it to face into the tunnel)
    const view = new THREE.Mesh(shade(new THREE.PlaneGeometry(vw, vh, 1, 6), (u, v) =>
      v > 0.22 ? mix(sun, sky, Math.min(1, (v - 0.22) / 0.45)) : mix(field, sun, Math.pow(v / 0.22, 1.4))), veilMat);
    view.position.set(m.at[0] + m.out[0] * 6, m.y + cfg.veilRise, m.at[1] + m.out[1] * 6);
    view.rotation.set(0, yaw, 0);
    view.name = `onu:daylight:${m.id}`;
    group.add(view);
    const reach = cfg.spill;
    const spillGeo = spillOf(new THREE.PlaneGeometry(vw * 0.8, reach, 4, 8), [day.r, day.g, day.b]);
    const spill = new THREE.Mesh(spillGeo, glowMat);
    spill.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
    spill.rotation.y = yaw;              // (its far end, v = 1, at the mouth)
    spill.position.set(m.at[0] - m.out[0] * (reach / 2 - 1.2), m.y + 0.06, m.at[1] - m.out[1] * (reach / 2 - 1.2));
    spill.renderOrder = 3;
    spill.name = `onu:spill:${m.id}`;
    group.add(spill);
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
        // the spill takes the view's own colour (its mean, from a few pixels)
        const tint = meanColour(bmp);
        if (tint) spillOf(spillGeo, tint).attributes.color.needsUpdate = true;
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
  const stats = { drawn: 0, triangles: 0, cells: cells.size, mounds, total: totalTris };
  let lampT = 0;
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
    // the cells: the fine level within `near` m of a coarse cell's square, the coarse one out to `far`, none past it
    let drawn = 0, triangles = 0;
    for (const c of cells.values()) {
      const x0 = c.cx * C1, z0 = c.cz * C1;
      const dx = Math.max(x0 - focus.x, 0, focus.x - x0 - C1), dz = Math.max(z0 - focus.z, 0, focus.z - z0 - C1), d = Math.hypot(dx, dz);
      const slack = c.level === 0 ? cfg.lodSlack : 0;
      const level = d <= cfg.near * nearK + slack ? 0 : d <= cfg.far ? 1 : -1;
      if (level !== c.level) {
        c.fine.visible = level === 0 && c.fine.children.length > 0;
        c.coarse.visible = level === 1 || (level === 0 && !c.fine.children.length);
        c.level = level;
      }
      if (c.fine.visible) { drawn += c.fine.children.length; triangles += c.tris[0]; }
      if (c.coarse.visible) { drawn += c.coarse.children.length; triangles += c.tris[1]; }
    }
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

  const startMouth = () => U.mouths.find((m) => m.id === U.start) || U.mouths[0];

  const map = {
    id: 'onu',
    name: meta.name,
    openWorld: true,
    underworld: true,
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
    floorAt, roofAt, mouthAt,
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
      const f = floorAt(x, z);
      if (f !== f) return focus.y + camera.margin;
      const w = ground.fluidAt(x, z, f + 0.1);
      return Math.max(f, w.kind ? w.level : -Infinity) + camera.margin;
    },
    cameraCeiling(x, z) {
      const r = roofAt(x, z);
      return r === r ? Math.max(r - camera.roofMargin, focus.y + camera.margin + 0.2) : focus.y + camera.eye + 0.4;
    },
    confineCamera(pos, look) {
      // back along the line from the subject to the last point over the floor and under the roof
      const dx = pos.x - look.x, dz = pos.z - look.z, d = Math.hypot(dx, dz);
      let k = 0;
      for (let s = 0.5; s <= d; s += 0.5) {
        const x = look.x + dx * s / d, z = look.z + dz * s / d, f = floorAt(x, z), r = roofAt(x, z);
        if (f !== f || r !== r || r - f < camera.margin + camera.roofMargin) break;
        k = s;
      }
      if (d > 0 && k < d) { pos.x = look.x + dx * k / d; pos.z = look.z + dz * k / d; }
      const f = floorAt(pos.x, pos.z), r = roofAt(pos.x, pos.z);
      if (f === f) pos.y = Math.max(pos.y, f + camera.margin);
      if (r === r) pos.y = Math.min(pos.y, r - camera.roofMargin);
      return pos;
    },
    cameraReach(px, pz, yaw, maxD) {
      const sx = Math.sin(yaw), sz = Math.cos(yaw);
      const y0 = focus.y + camera.eye, rise = (camera.top - camera.eye) / Math.max(1, maxD);
      let d = 0;
      for (const step of [1, 0.25]) {
        while (d + step <= maxD) {
          const k = d + step, x = px + sx * k, z = pz + sz * k, y = y0 + rise * k;
          const f = floorAt(x, z), r = roofAt(x, z);
          if (f !== f || r !== r || y > r - camera.roofMargin || y < f + 0.2) break;
          d = k;
        }
      }
      return d;
    },
    /** How far (m) the camera's arm is free from (px, py, pz) toward `yaw` at the elevation `elev` (matanui.js cameraClear). */
    cameraClear(px, py, pz, yaw, elev, maxD) {
      const sx = Math.sin(yaw) * Math.cos(elev), sz = Math.cos(yaw) * Math.cos(elev), sy = Math.sin(elev);
      let d = 0;
      for (const step of [1, 0.25]) {
        while (d + step <= maxD) {
          const k = d + step, x = px + sx * k, z = pz + sz * k, y = py + sy * k;
          const f = floorAt(x, z), r = roofAt(x, z);
          if (f !== f || r !== r || y > r - camera.roofMargin || y < f + 0.4) break;
          d = k;
        }
      }
      return d;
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
      if (floorAt(pos.x, pos.z) !== floorAt(pos.x, pos.z) && pos.y < ground.height(pos.x, pos.z, pos.y) - 2) return true;
      if (!fluids) return false;
      if (pos.y > ground.height(pos.x, pos.z, pos.y) + 0.5) return false;
      const f = ground.fluidAt(pos.x, pos.z, pos.y);
      return f.kind ? f.depth > groundCfg.wade + 0.4 : false;
    },
    dispose() {
      // (its pictures too: they were made for it alone, main.js loadOnu; a world let go is let go whole)
      for (const t of Object.values((assets && assets.textures) || {})) for (const x of Object.values(t || {})) if (x && x.isTexture) x.dispose();
      for (const p of prims) p.geometry.dispose();
      for (const m of mats.values()) m.dispose();
      veilMat.dispose();
      glowMat.dispose();
      if (waterMesh) { waterMesh.geometry.dispose(); waterMesh.material.dispose(); }
    },
  };
  group.visible = false;
  return map;
}
