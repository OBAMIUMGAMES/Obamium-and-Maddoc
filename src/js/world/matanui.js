/**
 * MATA NUI - the open world (design/mata-nui/MATA_NUI_WORLD_BIBLE.md): the whole island as one map, in the
 * interface every map of the game implements (arena.js, terraces.js, glatorian.js), so the fighters, the
 * camera, the effects and the cinematics run on it unchanged.
 *
 * It is assembled from the island's data (worldData.js) and its own modules: the ground rules (ground.js), the
 * streamed terrain (terrainTiles.js, terrainMaterial.js), the air and light (atmosphere.js), the sea, the fresh
 * water and the lava (water.js), what grows and lies on it (props.js), what is built on it (structures.js), and
 * the day and night (daynight.js: the clock, the sun and the moon; horizon.js: the island's shadows wherever they are).
 * Nothing here knows about a fight: main.js decides what happens on the island.
 */
import * as THREE from 'three';
import { Ground, footAt, nearestStand, deckTop } from './ground.js';
import { TerrainTiles } from './terrainTiles.js';
import { createTerrainMaterial, layerTexture, layerMeans, placeholderLayers, materialTiles } from './terrainMaterial.js';
import { createGroundCover } from './groundCover.js';
import { followQuality } from './groundCoverData.js';
import { createAtmosphere } from './atmosphere.js';
import { createWater } from './water.js';
import { FLUID, regionAt } from './worldData.js';
import { sampleChannel } from './heightfield.js';
import { parseProps, parseKit } from './propsData.js';
import { createProps } from './props.js';
import { createStructures } from './structures.js';
import { createOcclusion } from './occlusion.js';
import { createLandmarks } from './landmarks.js';
import { Lift } from './lift.js';
import { createCliffs } from './cliffs.js';
import { createHorizon, horizonFallback } from './horizon.js';
import { createDay } from './daynight.js';
import { setGrade, clearGrade, STYLE_GRADE } from './nightGrade.js';
import { createStyle } from './style.js';

const TAU = Math.PI * 2;

/**
 * @param {object} world decodeWorld()'s result
 * @param {object} cfg CONFIG.matanui
 * @param {{surface?:THREE.Texture, layers?:{data?:Uint8Array, texture?:THREE.Texture, means?:number[][], size:number, count:number, medium?:number}, maxAnisotropy?:number,
 *   props?:Uint8Array, kits?:Object<string, Uint8Array>, flora?:object, rock?:object, cover?:object, storage?:{getItem:Function, setItem:Function}}} [assets]
 *   surface: the island's far-view colour and the canopy's shade (surface.png); layers: the ground materials'
 *   textures (ground.webp): their RGBA layers (loader.js groundLayers), or the GPU texture pack's array texture with
 *   the layers' mean colours (loader.js packedTextures); props and kits: what stands on the island and the models it is made of; flora: the
 *   flora kit's pictures (loader.js floraTextures); cover: the ground cover (its kit's bytes, listing, masks and atlas:
 *   groundCover.js); landmarks, landmarkTextures: the landmarks' data and pictures (landmarks.js; loader.js
 *   landmarkTextures); storage: where the hour is kept between visits (the journey's:
 *   localStorage), none to start at the configured hour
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
  const medium = Number.isInteger(L.medium) ? L.medium : -1;
  // (the GPU texture pack brings its array texture and the layers' mean colours made; the originals' layers are
  // uploaded here, and their means measured once)
  const layers = L.texture || layerTexture(L.data, L.size, L.count + (medium >= 0 ? 1 : 0), Math.min(cfg.terrain.anisotropy, assets.maxAnisotropy || 1));
  const meanList = L.means || layerMeans(L.data, L.size, L.count);
  const means = meanList.map((c) => new THREE.Vector3(c[0], c[1], c[2]));
  // metres one repeat of each material's texture covers (its scan's own size): the ground, the rocks and the villages'
  // stone read each at its true size
  const texMetres = materialTiles(meta.materials, cfg.terrain.tileMeters);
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
  // the day and night: the clock, and the island's horizon toward wherever its light is (the shadows of the
  // mountains and of what is built, for the ground, what grows, the villages and the water alike)
  const dn = cfg.daynight;
  const day = dn ? createDay(dn, assets.storage || null) : null;
  // the night grade's tint (linear) and how strongly the fighters reflect their daytime reflection maps now
  const gradeTint = dn && dn.grade ? new THREE.Color().setHex(dn.grade.tint, THREE.SRGBColorSpace).toArray() : [1, 1, 1];
  let reflect = 1;
  const horizon = (dn && createHorizon(world, dn.horizon)) || horizonFallback();
  if (day) horizon.setLight(day.state.lightAz, day.state.lightEl);
  // the semi-stylized look's switch (style.js; the proof of concept, design/mata-nui/STYLIZED_POC.md): level 0 is the
  // game as released
  const style = createStyle(cfg.style || {}, assets.storage || null, STYLE_GRADE);
  const groundLook = { style, layers, surface, means, materials: meta.materials, medium, grid: g, tileMeters: cfg.terrain.tileMeters, bump: cfg.terrain.bump, far: cfg.terrain.far, fill: cfg.terrain.fill, antiTile: cfg.terrain.antiTile, look: cfg.terrain.look, canopy, holes, horizon, wet: cfg.water.shore };
  const material = createTerrainMaterial(groundLook);

  // --- the pieces ---
  const tiles = new TerrainTiles({ field: world.field, mat: world.mat, material, split: cfg.terrain.split, levels: cfg.terrain.levels, seaFloor: cfg.terrain.seaFloor });
  group.add(tiles.group);
  const atmosphere = createAtmosphere({ sun: meta.sun, regions: world.regions.order, cfg: cfg.atmosphere, day, sky: dn && dn.sky });
  group.add(atmosphere.group);
  const water = createWater({ world, surface, cfg: cfg.water, horizon, volcano: meta.mangai, currents: assets.currents || null });
  group.add(water.group);
  // the kits' models: what stands on the ground is made of them (a kit is read when something first asks for it)
  // (`once`: the caller has no other use for the files: a kit's is let go of when it has been read)
  const kitCache = new Map(), takeKit = (name) => {
    const bytes = assets.kits && assets.kits[name];
    if (!bytes) return null;
    if (assets.once) assets.kits[name] = null;
    return parseKit(bytes);
  };
  const kits = { get(name) { if (!kitCache.has(name)) kitCache.set(name, takeKit(name)); return kitCache.get(name); } };
  // villages and landmarks (absent until the pipeline has laid them out)
  const structures = meta.structures ? createStructures({ world, data: meta.structures, kits, ground, layers, means: meanList, tiles: texMetres, cfg: cfg.structures, water: water.textures, horizon }) : null;
  if (structures) group.add(structures.group);
  // the cliffs (absent until tools/matanui/01b_cliffs.py has stood them)
  const cliffKit = meta.cliffs && meta.cliffs.length && cfg.cliffs && cfg.cliffs.on ? kits.get('cliffs') : null;
  const stoneOf = new Map();
  const cliffMaterial = (ground, moss = 0) => createTerrainMaterial({ ...groundLook, holes: [], cliff: ground, moss, share: material.userData.uniforms });
  const groundMaterial = (name, moss = 0) => {
    const key = `${name} ${moss}`;
    if (!stoneOf.has(key)) stoneOf.set(key, cliffMaterial(Math.max(0, meta.materials.findIndex((m) => m.name === name)), moss));
    return stoneOf.get(key);
  };
  const cliffs = cliffKit ? createCliffs({ sites: meta.cliffs, kit: cliffKit, material: cliffMaterial(true), ground, cfg: cfg.cliffs }) : null;
  if (cliffs) group.add(cliffs.group);
  // the landmarks: the stone Toa head, the Great Telescope (absent until tools/landmarks/game_export.mjs has made them)
  // (a village's baked houses are landmarks standing many times: the structures' pieces `lm/<id>` say where)
  const copies = new Map();
  for (const st of (meta.structures && meta.structures.sites) || []) {
    for (const p of st.pieces) {
      if (!p.m.startsWith('lm/')) continue;
      const id = p.m.slice(3);
      if (!copies.has(id)) copies.set(id, []);
      copies.get(id).push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, s: p.s || 1, ...(p.p ? { p: p.p } : {}), ...(p.sz ? { sz: p.sz } : {}), ...(p.air ? { air: true } : {}) });
    }
  }
  const landmarks = assets.landmarks && cfg.landmarks && cfg.landmarks.on ? createLandmarks({ data: assets.landmarks, textures: assets.landmarkTextures, stream: assets.landmarkStream || null, ground, cfg: cfg.landmarks, horizon, copies, afloat: water.afloat, spout: water.spout, groundMaterial, windows: dn && dn.windows }) : null;
  if (landmarks) group.add(landmarks.group);
  // a village's lift (Le-Koro's pod): its cage and rope are landmark pieces that move
  const lifted = ((meta.structures && meta.structures.sites) || []).find((st) => st.lift);
  const lift = lifted && landmarks && landmarks.movers.cage ? new Lift(landmarks.movers, lifted.lift, ground, cfg.lift) : null;
  // rocks, trees, large plants (absent until the pipeline has placed them)
  let props = null;
  if (assets.props && meta.props) {
    const canopyAt = canopy ? (x, z) => sampleChannel(world.regions.bytes, rg, canopyChannel, x, z) : null;
    const sun = [atmosphere.sunDir.x, atmosphere.sunDir.y, atmosphere.sunDir.z];
    props = createProps({ style, world, store: parseProps(assets.props, meta.props, g), kits, ground, layers, means: meanList, tiles: texMetres, terrain: tiles, surface, sun, cfg: cfg.props,
      canopyAt, canopyShade: canopy ? canopy.shade : 0, shadowHalf: cfg.atmosphere.shadow.half + cfg.atmosphere.shadow.cache.lead, horizon, flora: assets.flora || null, rock: assets.rock || null });
    group.add(props.group);
    if (props.tops) water.addRocks(props.store, props.tops);
  }

  // grass and ferns (the geology overhaul): absent until the cover kit and the cover masks have been made
  let cover = null;
  if (assets.cover && meta.cover && cfg.cover) {
    const cg = { nx: meta.cover.nx, nz: meta.cover.nz, x0: g.x0, z0: g.z0, cell: meta.cover.cell };
    if (assets.cover.masks.length === cg.nx * cg.nz * meta.cover.channels.length) {
      cover = createGroundCover({ style, world, ground, masks: { bytes: assets.cover.masks, grid: cg }, kit: parseKit(assets.cover.kit), listing: assets.cover.listing, atlas: assets.cover.atlas,
        surface, horizon, cfg: cfg.cover, fill: cfg.terrain.fill, materials: meta.materials.map((m) => m.name) });
      group.add(cover.group);
    }
  }
  // the draw order of the opaque world (perf overhaul phase 2, audit 04 B3; cfg.drawOrder): grass, then rocks, trees
  // and plants, before the terrain, so that the ground's costly pixels under them fail the depth test instead of
  // being shaded and then covered (three sorts a group's renderOrder first). 0 and 0: three's own order
  const setDrawOrder = (on) => {
    const o = on && cfg.drawOrder ? cfg.drawOrder : { cover: 0, props: 0 };
    if (cover) cover.group.renderOrder = o.cover;
    if (props) props.group.renderOrder = o.props;
  };
  setDrawOrder(true);

  // the adaptive quality (cfg.quality): the performance manager's ladder sets what it should be (setPerf), the quality
  // drifts there; what follows it are distances inside shaders. `want` stays 1 while a test steps the game.
  const quality = { q: 1, want: 1 };
  const detail0 = material.userData.uniforms.uDetail.value.clone();

  // --- state that follows the viewer ---
  const occlusion = cfg.occlusion ? createOcclusion(world.field, cfg.occlusion) : null;
  const eye = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const weights = world.regions.order.map(() => 0);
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
    // the clock runs (a jump of it is a snap: the light is taken at once), and the horizon faces its light
    if (day) {
      day.update(dt);
      if (day.takeSnap()) snap = true;
      horizon.setLight(day.state.lightAz, day.state.lightEl);
    }
    focus.set(at.x, at.y ?? ground.terrain(at.x, at.z), at.z);
    ground.focusY = focus.y;
    ground.dt = dt || 1 / 60;
    tiles.update(focus.x, focus.z, snap ? 1e9 : cfg.terrain.budgetMs);
    world.regionWeights(focus.x, focus.z, weights);
    const shade = horizon.visAt(focus.x, focus.z);                // (the viewer behind a mountain from the light: in its shadow)
    // under the ground: how far from daylight the viewer's cave floor says he is, and the lamps' light where he stands
    const cave = ground.caveAt(focus.x, focus.z, focus.y);
    atmosphere.update(dt, focus, weights, shade, cave ? cave.dark : 0, snap, cave && structures ? structures.lightAt(focus.x, focus.y + camera.eye, focus.z) : 0);
    // deep in a cave nothing of the open air is drawn: no ground, no water, no sky, nothing that stands on the island
    const deep = !!cave && cave.dark >= 1 && atmosphere.dark >= cfg.atmosphere.underground.hide;
    if (deep !== under.deep) {
      under.deep = deep;
      tiles.group.visible = water.group.visible = atmosphere.sky.visible = !deep;
      if (props) props.group.visible = !deep;
      if (cover) cover.setVisible(!deep);
    }
    under.cave = cave;
    // the night grade: as far as the hour says, and nothing under the ground (Onu-Koro keeps its own light)
    if (day) {
      const look = day.state.look, open = 1 - atmosphere.dark;
      setGrade(look.grade * open, look.lift * open, dn.grade.keep, gradeTint);
      reflect = 1 + (look.reflect - 1) * open;
    }
    style.showGrade(true);                                        // (the stylized grade: on while the island is drawn)
    material.userData.uniforms.uSunComp.value = atmosphere.sunCompensation;
    water.update(dt, focus, atmosphere.air, atmosphere.sunDir, 1 / atmosphere.sunCompensation);
    if (props) props.update(dt, focus, atmosphere.sunCompensation, snap, atmosphere.lighting);
    if (cfg.quality) followQuality(quality, quality.want, dt, cfg.quality);
    if (cover) cover.update(dt, focus, atmosphere.sunCompensation, snap, quality.q);
    if (cfg.quality) {
      // (the ground's textures keep their grain to a shorter distance at a lower quality: a fade's two ends, scaled)
      const k = 1 - (1 - cfg.quality.detail) * (1 - quality.q) / Math.max(1e-6, 1 - cfg.quality.min);
      material.userData.uniforms.uDetail.value.x = detail0.x * k;
      material.userData.uniforms.uDetail.value.y = detail0.y * k;
    }
    // (the villages of the open air are not drawn from the tunnel's dark stretches either)
    if (structures) structures.update(dt, focus, atmosphere.sunCompensation, !!cave, deep || (!!cave && cave.dark >= 0.5), atmosphere.glow);
    if (cliffs) cliffs.update(focus, deep || (!!cave && cave.dark >= 0.5));
    if (landmarks) landmarks.update(focus, atmosphere.sunCompensation, deep || (!!cave && cave.dark >= 0.5), reflect, day ? day.hour : null);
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
    world, ground, tiles, atmosphere, water, material, props, structures, landmarks, lift, cliffs, horizon, cover, style,
    /** The island's clock (daynight.js createDay: hour, setHour, shift, pause, hurry, clock, on): null without a day. */
    day,
    /**
     * The sky's controls (the developer's keys, the pictures): `setHour(h, snap)` sets the clock (snap: the light at
     * once, default), `hour` reads it; null without a day.
     */
    sky: day ? { get hour() { return day.hour; }, setHour: (h, snap = true) => day.setHour(h, snap), get phase() { return day.state.phase; } } : null,
    clip: cfg.clip,
    env: cfg.env,
    get start() { return start(); },
    showcase: null,
    /** How strongly the fighters reflect their reflection maps now (made from daytime skies): 1 by day, less at night. */
    get reflect() { return reflect; },
    activate(scene) { scene.fog = atmosphere.fog; scene.background = atmosphere.fog.color; group.visible = true; },
    /**
     * The performance manager's quality levels (perf/perfManager.js levels()), from the game's own loop when its ladder
     * steps: the island's quality drifts to `q` (cfg.quality). Not called while a test steps the game: the quality then
     * stays full, and a picture does not depend on the machine.
     */
    setPerf(lv) {
      quality.want = lv.q;
      if (props) props.setDetail(lv.lod ?? 1);
      if (water && water.setPerf) water.setPerf(lv);
    },
    /** The draw order of the opaque world (cfg.drawOrder) on, or three's own (the benchmark's A/B 'order'). */
    setDrawOrder,
    /** The adaptive quality now: { q: 0..1 drawn, want: the ladder's } (the developer's overlay). */
    quality,
    /** Called before a frame is drawn, with the camera it is drawn from: what stands on the island follows it. */
    beforeRender(camera) {
      if (props && !under.deep) props.view(camera);
      if (cover && !under.deep) cover.view(camera);
      // what stands behind the ground is left out (occlusion.js), and what stands beside the view
      camera.updateMatrixWorld();
      if (occlusion) {
        occlusion.stats.tested = occlusion.stats.hidden = 0;
        occlusion.look(camera.getWorldPosition(eye));
        occlusion.apply(tiles.group);
        occlusion.apply(water.group, cfg.occlusion.swell);
        if (props) occlusion.apply(props.group, cfg.occlusion.sway);
        if (structures) occlusion.apply(structures.group, cfg.occlusion.sway);
        if (cliffs) cliffs.view(occlusion);
      }
      if (landmarks) landmarks.view(camera, occlusion, { at: focus, light: atmosphere.sunDir, half: cfg.atmosphere.shadow.half + cfg.atmosphere.shadow.cache.lead });
    },
    occlusion,
    /** The light whose shadow map is kept (perf/shadowCache.js): everything under `group` that casts stands still. */
    keptSun: cfg.atmosphere.shadow.cache.on ? atmosphere.sun : null,
    deactivate() { group.visible = false; clearGrade(); style.showGrade(false); reflect = 1; },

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
    /**
     * The lowest the camera may be over (x, z): clear of the ground and of any water. `y`: where it would be - a deck over
     * that (a stair's next turn, a bridge over his head) is a ceiling to it, not a floor to be lifted onto.
     */
    cameraFloor(x, z, at = Infinity) {
      // in a cave: its floor there; where the camera's place is not over the floor, the viewer's own
      const c = ground.caveAt(x, z, focus.y + 0.3);
      if (c) return deckTop(c, x, z) + camera.margin;
      if (under.cave && ground.terrain(x, z) > focus.y + camera.clearance) return focus.y + camera.margin;
      const from = Math.min(focus.y + camera.clearance, at);
      const y = ground.height(x, z, from);
      const f = ground.fluidAt(x, z, from);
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
    /**
     * How far (m, at most maxD) the camera's arm is free from (px, py, pz) toward `yaw` at the elevation `elev`: of the
     * ground, of what stands on it, of a cave's rock and of every deck - his own floor under it, a stair's next turn or
     * a bridge over it (a deck solid to the ground from its top down).
     */
    cameraClear(px, py, pz, yaw, elev, maxD) {
      const sx = Math.sin(yaw) * Math.cos(elev), sz = Math.cos(yaw) * Math.cos(elev), sy = Math.sin(elev);
      // (looking across or down at him the arm may graze a rise, the camera is lifted over it; looking up it stays clear)
      const slack = camera.slack - (camera.slack + camera.over) * Math.max(0, Math.min(1, 1 - elev / 0.2));
      let d = 0;
      for (const step of [1, 0.25]) {
        while (d + step <= maxD) {
          const k = d + step, x = px + sx * k, z = pz + sz * k, y = py + sy * k;
          const c = ground.caveAt(x, z, focus.y + 0.3);
          if (c ? y > deckTop(c, x, z) + c.roof - camera.roofMargin : ground.terrain(x, z) > y + slack) break;
          if (ground.obstacleTop(x, z, y) > y) break;
          if (!c && ground.slabAt(x, z, y, camera.under, camera.over)) break;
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
    /** The pictures of what stands near the viewer are whole (behind the loading screen, after `prepare`). */
    async settle() { if (landmarks && landmarks.stream) await landmarks.stream.settle(); },
    /** The nearest ground to (x, z) a fighter can stand on: { x, y, z }, or null within `reach` m. */
    standNear(x, z, y, reach = 200) { return nearestStand(ground, x, z, 1.4, reach, y); },
    /** (x, z) itself as a fighter's foot, however steep its ground (ground.js footAt): { x, y, z }, or null in a solid. */
    standAt(x, z, y) { return footAt(ground, x, z, y); },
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
    dispose() { clearGrade(); style.showGrade(false); tiles.dispose(); water.dispose(); atmosphere.dispose(); horizon.dispose(); if (day) day.save(); if (props) props.dispose(); if (structures) structures.dispose(); if (landmarks) landmarks.dispose(); if (cliffs) cliffs.dispose(); layers.dispose(); material.dispose(); if (canopy) canopy.texture.dispose(); },
  };
  group.visible = false;
  return map;
}
