/**
 * MATA NUI - the open world (design/mata-nui/MATA_NUI_WORLD_BIBLE.md): the whole island as one map, in the
 * interface every map of the game implements (arena.js, terraces.js, glatorian.js), so the fighters, the
 * camera, the effects and the cinematics run on it unchanged.
 *
 * It is assembled from the island's data (worldData.js) and its own modules: the ground rules (ground.js), the
 * streamed terrain (terrainTiles.js, terrainMaterial.js), the air and light (atmosphere.js), the sea, the fresh
 * water and the lava (water.js), what grows and lies on it (props.js), what is built on it (structures.js).
 * Nothing here knows about a fight: main.js decides what happens on the island.
 */
import * as THREE from 'three';
import { Ground, nearestStand, deckTop } from './ground.js';
import { TerrainTiles } from './terrainTiles.js';
import { createTerrainMaterial, layerTexture, layerMeans, placeholderLayers } from './terrainMaterial.js';
import { createAtmosphere } from './atmosphere.js';
import { createWater } from './water.js';
import { FLUID, regionAt } from './worldData.js';
import { sampleChannel } from './heightfield.js';
import { parseProps, parseKit } from './propsData.js';
import { createProps } from './props.js';
import { createStructures } from './structures.js';

const TAU = Math.PI * 2;

/**
 * @param {object} world decodeWorld()'s result
 * @param {object} cfg CONFIG.matanui
 * @param {{surface?:THREE.Texture, layers?:{data:Uint8Array, size:number, count:number}, maxAnisotropy?:number,
 *   props?:Uint8Array, kits?:Object<string, Uint8Array>}} [assets]
 *   surface: the island's far-view colour and baked shade (surface.png); layers: the ground materials' textures
 *   (ground.webp); props and kits: what stands on the island and the models it is made of
 */
export function buildMataNui(world, cfg, assets = {}) {
  const meta = world.meta, g = world.grid;
  const group = new THREE.Group();
  group.name = 'matanui';
  const ground = new Ground(world, cfg.ground);

  // --- textures ---
  let surface = assets.surface;
  if (!surface) {   // (no baked surface: a neutral ground colour, no baked shadow)
    surface = new THREE.DataTexture(new Uint8Array([150, 140, 120, 255]), 1, 1, THREE.RGBAFormat);
    surface.needsUpdate = true;
  }
  const L = assets.layers || placeholderLayers(meta.materials, 128);
  const layers = layerTexture(L.data, L.size, L.count, Math.min(cfg.terrain.anisotropy, assets.maxAnisotropy || 1));
  const means = layerMeans(L.data, L.size, L.count).map((c) => new THREE.Vector3(c[0], c[1], c[2]));
  // what rides with the region weights on their coarse grid: the open sky's shade, the canopy from above
  const rg = world.regions.grid, rn = rg.nx * rg.nz, extras = meta.regions.extra || [];
  const riding = (name) => { const i = extras.indexOf(name); return i < 0 ? -1 : world.regions.order.length + i; };
  let canopy = null;
  const canopyChannel = riding('canopy');
  if (canopyChannel >= 0 && world.regions.bytes.length >= (canopyChannel + 1) * rn) {
    const px = new Uint8Array(rn * 4), from = ['canopyR', 'canopyG', 'canopyB', 'canopy'].map(riding);
    for (let c = 0; c < 4; c++) for (let i = 0; i < rn; i++) px[i * 4 + c] = world.regions.bytes[from[c] * rn + i];
    const texture = new THREE.DataTexture(px, rg.nx, rg.nz, THREE.RGBAFormat);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    canopy = { texture, grid: rg, cover: meta.surface.canopyCover ?? 0.85, shade: meta.surface.canopyShade ?? 0.5 };
  }
  // where a cave's mouth opens, the ground is cut away (the sites' `holes`)
  const holes = [];
  for (const st of (meta.structures && meta.structures.sites) || []) for (const q of st.holes || []) holes.push(q);
  const material = createTerrainMaterial({ layers, surface, means, grid: g, tileMeters: cfg.terrain.tileMeters, bump: cfg.terrain.bump, far: cfg.terrain.far, fill: cfg.terrain.fill, canopy, holes });

  // --- the pieces ---
  const tiles = new TerrainTiles({ field: world.field, mat: world.mat, material, split: cfg.terrain.split, levels: cfg.terrain.levels, seaFloor: cfg.terrain.seaFloor });
  group.add(tiles.group);
  const atmosphere = createAtmosphere({ sun: meta.sun, regions: world.regions.order, cfg: cfg.atmosphere });
  group.add(atmosphere.group);
  const water = createWater({ world, surface, cfg: cfg.water });
  group.add(water.group);
  // the kits' models: what stands on the ground is made of them (a kit is read when something first asks for it)
  const kitCache = new Map();
  const kits = { get(name) { if (!kitCache.has(name)) kitCache.set(name, assets.kits && assets.kits[name] ? parseKit(assets.kits[name]) : null); return kitCache.get(name); } };
  // villages and landmarks (absent until the pipeline has laid them out)
  const structures = meta.structures ? createStructures({ world, data: meta.structures, kits, ground, layers, means: layerMeans(L.data, L.size, L.count), cfg: cfg.structures, water: water.textures }) : null;
  if (structures) group.add(structures.group);
  // rocks, trees, large plants (absent until the pipeline has placed them)
  let props = null;
  if (assets.props && meta.props) {
    // the light of a place, as the scene's own lights would give it there (what is lit once, far away, matches what is lit live)
    const airW = world.regions.order.map(() => 0), airOut = {};
    const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const air = (x, z) => {
      world.regionWeights(x, z, airW);
      const a = atmosphere.airAt(airW, airOut);
      return { sun: a.sun.map((v) => lin(v) * a.sunPower / Math.PI), sky: a.skyLight.map((v) => lin(v) * a.ambientPower / Math.PI), ground: a.groundLight.map((v) => lin(v) * a.ambientPower / Math.PI) };
    };
    const canopyAt = canopy ? (x, z) => sampleChannel(world.regions.bytes, rg, canopyChannel, x, z) : () => 0;
    props = createProps({ world, store: parseProps(assets.props, meta.props, g), kits, ground, layers, means: layerMeans(L.data, L.size, L.count), surface, sun: meta.sun, cfg: cfg.props,
      air, canopyAt, canopyShade: canopy ? canopy.shade : 0, shadowHalf: cfg.atmosphere.shadow.half });
    group.add(props.group);
  }

  // --- state that follows the viewer ---
  const focus = new THREE.Vector3();
  const weights = world.regions.order.map(() => 0);
  const shadeChannel = world.regions.order.length;            // the coarse baked shade rides with the region weights
  const hasShade = world.regions.bytes.length >= (shadeChannel + 1) * world.regions.grid.nx * world.regions.grid.nz;
  const safe = { x: 0, y: 0, z: 0, set: false, t: 0 };
  /** No lava, and no water deeper than a body wades, within `cfg.safeClear` m of (x, z): a place to be put back on. */
  const dryAround = (x, z, y) => {
    const r = cfg.safeClear ?? 1.6, f = {};
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, k = ground.fluidAt(x + Math.cos(a) * r, z + Math.sin(a) * r, y + 0.3, f);
      if (k.kind === FLUID.LAVA || (k.kind && k.depth > cfg.ground.wade)) return false;
    }
    return true;
  };
  const place = { region: -1, id: null, name: '', landmark: null };
  const camera = cfg.camera;
  const under = { cave: null, deep: false };                  // the cave the viewer stands in, and whether the open air is hidden

  /** The region and the nearest named place at (x, z). */
  function whereIs(x, z, out = {}) {
    const r = regionAt(world, x, z);
    out.region = r;
    out.id = r >= 0 ? world.regions.order[r] : null;
    out.name = r >= 0 ? world.regions.names[out.id] : cfg.seaName;
    let best = null, bd = Infinity;
    for (const m of meta.landmarks) {
      const d = Math.hypot(m.at[0] - x, m.at[1] - z);
      if (d < (m.reach || cfg.landmarkReach) && d < bd) { bd = d; best = m; }
    }
    out.landmark = best;
    return out;
  }

  function start() {
    const m = world.landmark(cfg.start.landmark);
    const at = m ? m.stand || m.at : [0, 0];
    const s = nearestStand(ground, at[0] + (cfg.start.offset ? cfg.start.offset[0] : 0), at[1] + (cfg.start.offset ? cfg.start.offset[1] : 0), 1.4, 200) || { x: at[0], z: at[1] };
    return { x: s.x, z: s.z, facing: cfg.start.facing };
  }

  function update(dt, at, snap = false) {
    focus.set(at.x, at.y ?? ground.terrain(at.x, at.z), at.z);
    ground.focusY = focus.y;
    ground.dt = dt || 1 / 60;
    tiles.update(focus.x, focus.z, snap ? 1e9 : cfg.terrain.budgetMs);
    world.regionWeights(focus.x, focus.z, weights);
    const shade = hasShade ? sampleChannel(world.regions.bytes, world.regions.grid, shadeChannel, focus.x, focus.z) : 1;
    // under the ground: how far from daylight the viewer's cave floor says he is, and the lamps' light where he stands
    const cave = ground.caveAt(focus.x, focus.z, focus.y);
    atmosphere.update(dt, focus, weights, shade, cave ? cave.dark : 0, snap, cave && structures ? structures.lightAt(focus.x, focus.y + camera.eye, focus.z) : 0);
    // deep in a cave nothing of the open air is drawn: no ground, no water, no sky, nothing that stands on the island
    const deep = !!cave && cave.dark >= 1 && atmosphere.dark >= cfg.atmosphere.underground.hide;
    if (deep !== under.deep) {
      under.deep = deep;
      tiles.group.visible = water.group.visible = atmosphere.sky.visible = !deep;
      if (props) props.group.visible = !deep;
    }
    under.cave = cave;
    material.userData.uniforms.uSunComp.value = atmosphere.sunCompensation;
    water.update(dt, focus, atmosphere.air, atmosphere.sunDir, 1 / atmosphere.sunCompensation);
    if (props) props.update(dt, focus, atmosphere.sunCompensation, snap);
    // (the villages of the open air are not drawn from the tunnel's dark stretches either)
    if (structures) structures.update(dt, focus, atmosphere.sunCompensation, !!cave, deep || (!!cave && cave.dark >= 0.5));
    // the last place a body could stand (the way back from deep water, lava or a fall out of the world)
    safe.t -= dt;
    if (safe.t <= 0) {
      safe.t = 0.4;
      if (Math.abs(focus.y - ground.height(focus.x, focus.z, focus.y)) < 0.3 && ground.standable(focus.x, focus.z, 1.0, focus.y) && dryAround(focus.x, focus.z, focus.y)) { safe.x = focus.x; safe.y = focus.y; safe.z = focus.z; safe.set = true; }
      whereIs(focus.x, focus.z, place);
    }
  }

  const map = {
    id: 'matanui',
    name: meta.name,
    openWorld: true,
    group, sun: atmosphere.sun, snapDown: cfg.ground.snapDown,
    world, ground, tiles, atmosphere, water, material, props, structures,
    clip: cfg.clip,
    env: cfg.env,
    get start() { return start(); },
    showcase: null,
    activate(scene) { scene.fog = atmosphere.fog; scene.background = atmosphere.fog.color; group.visible = true; },
    /** Called before a frame is drawn, with the camera it is drawn from: what stands on the island follows it. */
    beforeRender(camera) { if (props && !under.deep) props.view(camera); },
    deactivate() { group.visible = false; },

    /** The ground under a body at (x, z); `y`: its feet (which of two levels at one spot), default the viewer's. */
    groundHeight: (x, z, y) => ground.height(x, z, y),
    /** What the ground is made of (src/js/groundImpact.js): by its material at the nearest height sample. */
    surfaceAt(x, z) { return world.field.inside(x, z) ? cfg.surfaces[world.mat[world.field.index(x, z)]] || 'sand' : 'sand'; },
    /** Where a body moving from (px, pz) toward (nx, nz) ends up (ground.js resolve; `rules`: the traversal's). */
    resolve: (px, pz, nx, nz, radius, y, ground0, rules) => ground.resolve(px, pz, nx, nz, radius, y, ground0, rules),
    waypoint: (from, to) => to,
    /** Two bodies can reach each other: on ground that differs by no more than a walkable slope between them. */
    sameLevel(a, b) {
      const ha = a.y !== undefined ? ground.height(a.x, a.z, a.y) : ground.height(a.x, a.z);
      const hb = b.y !== undefined ? ground.height(b.x, b.z, b.y) : ground.height(b.x, b.z);
      return Math.abs(ha - hb) < 1.2 + cfg.ground.maxClimb * Math.hypot(a.x - b.x, a.z - b.z);
    },
    /** The lowest the camera may be over (x, z): clear of the ground and of any water. */
    cameraFloor(x, z) {
      // in a cave: its floor there; where the camera's place is not over the floor, the viewer's own
      const c = ground.caveAt(x, z, focus.y + 0.3);
      if (c) return deckTop(c, x, z) + camera.margin;
      if (under.cave && ground.terrain(x, z) > focus.y + camera.clearance) return focus.y + camera.margin;
      const y = ground.height(x, z, focus.y + camera.clearance);
      const f = ground.fluidAt(x, z, focus.y + camera.clearance);
      return Math.max(y, f.kind ? (f.kind === FLUID.SEA ? 0 : f.level) : -Infinity) + camera.margin;
    },
    /**
     * The highest the camera may be over (x, z): under a cave's roof where the viewer is in one; no limit in the
     * open air.
     */
    cameraCeiling(x, z) {
      const c = ground.caveAt(x, z, focus.y + 0.3);
      if (c) return deckTop(c, x, z) + c.roof - camera.roofMargin;
      // (the camera's place is in the rock beside the viewer's cave: his own roof)
      if (under.cave && ground.terrain(x, z) > focus.y + camera.clearance) return focus.y + under.cave.roof - camera.roofMargin;
      return Infinity;
    },
    /** Keep a cinematic's camera in the cave its subject stands in (ground.js confineToCave); in the open air it is left alone. */
    confineCamera(pos, look) { return ground.confineToCave(pos, look, focus.y, camera.roofMargin, camera.margin, focus); },
    /**
     * How far the camera's arm reaches from (px, pz) toward yaw before the ground or something standing on it
     * comes between the fighter and the camera (the line from his chest to where the camera would be). In a
     * cave the line stays over its floor and under its roof: the rock is wherever the floor is not.
     */
    cameraReach(px, pz, yaw, maxD) {
      const sx = Math.sin(yaw), sz = Math.cos(yaw);
      const y0 = focus.y + camera.eye, rise = (camera.top - camera.eye) / Math.max(1, maxD);
      let d = 0;
      for (const step of [2, 0.5]) {
        while (d + step <= maxD) {
          const k = d + step, x = px + sx * k, z = pz + sz * k, y = y0 + rise * k;
          const c = ground.caveAt(x, z, focus.y + 0.3);
          if (c ? y > deckTop(c, x, z) + c.roof - camera.roofMargin : ground.terrain(x, z) > y + camera.slack) break;
          if (ground.obstacleTop(x, z, y) > y) break;
          d = k;
        }
      }
      return d;
    },
    /** The "arena" of an island without one: the ground around the viewer (cinematic framing, arena-wide effects). */
    bounds: () => ({ x: focus.x, y: ground.height(focus.x, focus.z, focus.y), z: focus.z, radius: cfg.arena.radius, top: cfg.arena.top }),
    /** A place for someone to appear: minD..maxD m from `near`, on ground a body can stand on, near its level. */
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
    /** Scenery fire columns for specials: rings around the viewer, on ground he could stand on. */
    fireSpots() {
      const spots = [];
      for (const [r, n] of cfg.arena.fireRings) for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + r * 0.1, x = focus.x + Math.sin(a) * r, z = focus.z + Math.cos(a) * r;
        if (ground.standable(x, z, 0.5, focus.y + 4)) spots.push({ x, z, y: ground.height(x, z, focus.y + 4) });
      }
      return spots;
    },
    update,

    // ---- the open world's own ----
    /**
     * Build everything the viewer would see from (x, z) now (behind the loading screen, or a cut), and set the
     * air for it. `y`: his feet, where two levels share the spot (default: the top one).
     */
    prepare(x, z, y) { update(0, { x, y: ground.height(x, z, y === undefined ? Infinity : y + cfg.ground.stepUp), z }, true); },
    /** The nearest ground to (x, z) a fighter can stand on: { x, y, z }, or null within `reach` m. */
    standNear(x, z, y, reach = 200) { return nearestStand(ground, x, z, 1.4, reach, y); },
    /** The fluid a body at `pos` is in: 'lava', 'water', 'sea', or null. */
    fluidKind(pos) { const k = ground.fluidAt(pos.x, pos.z, pos.y).kind; return k === FLUID.LAVA ? 'lava' : k === FLUID.WATER ? 'water' : k === FLUID.SEA ? 'sea' : null; },
    /** Where the viewer is: { region (index), id, name, landmark }. */
    get place() { return place; },
    whereIs,
    /** The last place the viewer stood safely, or the nearest standable ground to (x, z). */
    safePoint(x = focus.x, z = focus.z) {
      if (safe.set) return { x: safe.x, y: safe.y, z: safe.z };
      return nearestStand(ground, x, z, 1.4, 300) || { x, z, y: ground.terrain(x, z) };
    },
    /**
     * Whether a body at `pos` is somewhere it cannot be: in fluid deeper than it may wade (thrown, knocked or
     * carried there), or off the world. `fluids` false: a body that swims and is brought out of lava by its own
     * traversal (src/js/traversal/) - only off the world is lost.
     */
    lost(pos, fluids = true) {
      if (!world.field.inside(pos.x, pos.z)) return true;
      if (!fluids) return false;
      if (pos.y > ground.height(pos.x, pos.z, pos.y) + 0.5) return false;       // still in the air
      const f = ground.fluidAt(pos.x, pos.z, pos.y);
      return f.kind === FLUID.LAVA ? f.depth > cfg.ground.lavaDepth + 0.15 : f.kind ? f.depth > cfg.ground.wade + 0.4 : false;
    },
    dispose() { tiles.dispose(); water.dispose(); atmosphere.dispose(); if (props) props.dispose(); if (structures) structures.dispose(); layers.dispose(); material.dispose(); if (canopy) canopy.texture.dispose(); },
  };
  group.visible = false;
  return map;
}
