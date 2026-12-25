/**
 * TOAKU: DESERT BRAWL — entry point. Scene, menus, maps, game loop, waves, HUD.
 * Flow: MAIN MENU -> CHARACTER SELECT -> the fighter's intro (DREADNOUGHT rises from his throne) ->
 * SELECT LOCATION -> the fight. VS MODE (vsMode.js): 1v1 duels in the Glatorian Arena. MATA NUI (src/js/world/):
 * the open world - the whole island as one map, entered from the main menu with any fighter.
 * Fighters: TOAKU, SUPER TAHU, DREADNOUGHT; locations: GLATORIAN ARENA (featured), DESERT RUINS,
 * SUNSET TERRACES (locations.js).
 */
import * as THREE from 'three';
import { orbitPose, clampPitch, tiltLift, duckUnder, clearSide } from './cameraOrbit.js';
import { CONFIG } from './config.js';
import { clearArrival } from './world/landmarksData.js';
import { buildArena } from './arena.js';
import { buildTerraces } from './terraces.js';
import { createFx } from './fx.js';
import { createFireFx } from './fireFx.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { ToakuClassic, Tonua } from './fighters.js';
import { Toaku } from './toaku.js';
import { SuperTahu } from './tahu.js';
import { Dreadnought } from './dreadnought.js';
import { WeaponGizmos } from './weaponDebug.js';
import { buildGlatorian, GLATORIAN_ENV } from './glatorian.js';
import { buildThrone } from './throne.js';
import { SelectCinematic, defaultCinematic } from './selectCinematic.js';
import { freeGpu, inUse } from './modeAssets.js';
import { LOCATIONS, availableLocations, defaultLocation, stepLocation } from './locations.js';
import { waveComposition, killScore, waveClearHp, angleDiff } from './combat.js';
import { LockOn, LockReticle, lockFraming, approachAngle } from './lockOn.js';
import { shadowLag } from './perf/shadowLag.js';
import { createShadowCache } from './perf/shadowCache.js';
import { frames, slowedTime, slowClock, everyPeriod, setFrameClock, rateLerp, follow } from './timestep.js';
import { loadCharacterTemplate, buildCharacterInstance, loadWeaponTemplate, buildWeaponProp, glowSprite, parseModel } from './characterModel.js';
import { Weapon, WeaponPickup, BladeTrail, pickManifestSpot } from './weapons.js';
import { WeaponManifestation, WeaponPickupScene } from './weaponEvent.js';
import { ROSTER, nextSelectable, fighterStats } from './characters.js';
import { createVsMode } from './vsMode.js';
import { updateCooldownButtons } from './cooldownHud.js';
import { PortraitStudio, cardBackdrop } from './portraits.js';
import toakuGlb from '../../assets/models/toaku.glb'; // bundled as bytes (esbuild binary loader)
import tahuGlb from '../../assets/models/tahu.glb';
import dreadnoughtGlb from '../../assets/models/dreadnought.glb'; // tools/build-character.mjs (Mixamo exports)
import greatswordGlb from '../../assets/models/greatsword.glb';   // tools/build-weapon.mjs: DREADNOUGHT's greatsword
import glatorianGlb from '../../assets/models/glatorian.glb';     // tools/build-arena.mjs
import glatorianLayout from '../../assets/models/glatorian-layout.json';
// Bohrok models, built by tools/build-bohrok.mjs (all six share one rig layout and animation set)
import lehvakGlb from '../../assets/models/bohrok/lehvak.glb';
import tahnokGlb from '../../assets/models/bohrok/tahnok.glb';
import gahlokGlb from '../../assets/models/bohrok/gahlok.glb';
import pahrakGlb from '../../assets/models/bohrok/pahrak.glb';
import nuhvokGlb from '../../assets/models/bohrok/nuhvok.glb';
import kohrakGlb from '../../assets/models/bohrok/kohrak.glb';
import { Bohrok, loadBohrokTemplate, bohrokConfig } from './bohrok.js';
import { createBohrokElements } from './bohrokElements.js';
import sidorakGlb from '../../assets/models/sidorak.glb';
import energyArmsGlb from '../../assets/models/energy-arms.glb'; // tools/energyarms/bake.mjs: TOAKU's own arms, for the energy arms
import rhotukaGlb from '../../assets/models/rhotuka.glb';
import sidorakRunFast from '../../assets/models/sidorak-runfast.json'; // captured run for the charge (motion only)
import { Sidorak, loadSidorakTemplate } from './sidorak.js';
import { createSidorakFx, paintRhotuka } from './sidorakFx.js';
import { BossEncounter } from './bossEncounter.js';
import { UltimateSystem } from './ultimate/ultimateSystem.js';
import { createUltimateKit, arenaBounds } from './ultimate/hostKit.js';
import { registerCineFx } from './ultimate/cineFx.js';
import { registerGalaxyFx } from './ultimate/galaxyFx.js';
import { createPerfOverlay } from './perfOverlay.js';
import { createCollisionView } from './world/collisionView.js';
import { useArmMesh } from './energyArms.js';
import { buildPlanetScene } from './ultimate/planetScene.js';
import { registerSpaceVictory } from './ultimate/spaceVictory.js';
import { animateOnly as ultAnimateOnly, react as ultReact, boneOf as ultBoneOf, weaponOf as ultWeaponOf } from './ultimate/bodies.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodeWorld } from './world/worldData.js';
import { installNightGrade } from './world/nightGrade.js';
import { buildMataNui } from './world/matanui.js';
import { buildUnderworld } from './world/underworld.js';
import { STYLE_NAMES, nextStyle } from './world/style.js';
import { loadWorldScript, forgetWorldScript, surfaceTexture, groundLayers, floraTextures, rockTextures, coverTexture, packedTextures, landmarkTextures, onuTextures } from './world/loader.js';
import { decodeMeshes } from './world/meshDecoder.js';
import { supportsAstc } from './world/gpuTextures.js';
import { createWorldMap } from './world/worldMap.js';
import { devMarks } from './world/mapView.js';
import { PlaceWatch, readPlace, placeRecord } from './world/journey.js';
import { parseTraversal } from './traversal/clips.js';
import { Traverser } from './traversal/traverser.js';
import { buildRoutes } from './traversal/routes.js';
import { TRAVERSAL_ROUTES, TRAVERSAL_TEST_ROUTES } from './traversal/routesData.js';
import { buildRouteSites } from './traversal/sites.js';
import { networkData, networkSpots, routeList } from './traversal/network.js';
import { fluidHere } from './traversal/probes.js';
import { ModeSwitch } from './traversal/modeSwitch.js';
import { createTraversalDebug } from './traversal/debugView.js';
import { createPerfManager } from './perf/perfManager.js';
import { createDeviceBridge } from './perf/device.js';
import { createGpuTimer, rendererName } from './perf/gpuTimer.js';
import { deviceClass, CLASSES as DEVICE_CLASSES } from './perf/deviceClass.js';
import { setHardLod, setLowProps } from './world/props.js';
import { applyLowShaders, applyShadowEdge, capPointSprites } from './perf/lowShaders.js';
import { setTerrainLite } from './world/terrainMaterial.js';
import { RUNGS } from './perf/qualityLadder.js';
import { boundBy } from './perf/frameStats.js';
import { createBenchmark, benchSeconds } from './perf/benchmark.js';

const $ = (s) => document.querySelector(s);
const cfg = CONFIG;

// ---------- renderer / scene ----------
const canvas = $('#game');
// the device's class (perf/deviceClass.js), judged before the renderer exists: MSAA and the shadow filter cannot change
// without a new renderer. The GPU's name comes from a throwaway context, let go at once.
const DEVICE = (() => {
  let gpu = '';
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    if (gl) { gpu = rendererName(gl); const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
  } catch (_) { /* no context: an unknown GPU */ }
  // (?class=low|mid|high: a class forced, to see and measure a class on another machine - the developer's checks)
  const forced = /[?&]class=(low|mid|high)\b/.exec(location.search);
  if (forced) return { ...deviceClass({}), ...DEVICE_CLASSES[forced[1]], name: forced[1], why: 'forced (?class=)' };
  return deviceClass({ gpu, memory: navigator.deviceMemory || 0, cores: navigator.hardwareConcurrency || 0 });
})();
setHardLod(DEVICE.name === 'low');
setLowProps(DEVICE.name === 'low');   // (the props' low-class detail and shadow casters; world/props.js)
if (DEVICE.name === 'low') applyLowShaders();   // (the sun's shadow read 4 times a pixel, not 17; perf/lowShaders.js)
applyShadowEdge();   // (no shadow ends in a straight line at its map's edge)
capPointSprites(CONFIG.perf.pointSpriteMost);   // (no dust mote drawn over the screen as it passes the camera)   // (the props' hard level switch: no discard in their shaders; world/props.js)
setTerrainLite(DEVICE.name === 'low');   // (the ground's cheaper shader variant; world/terrainMaterial.js)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: DEVICE.msaa, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.perf.pixelRatio));
renderer.shadowMap.enabled = true;
// the sun's shadow pass counted apart (the PERF overlay, the benchmark: perf overhaul, audit 02 defect 8). three resets
// its counters after the shadow pass, so they never held it: here they are reset before each render instead, the
// shadow pass is taken out of them afterwards into `shadowInfo`, and `renderer.info.render` keeps meaning the main
// pass alone, as the budget tools have always read it.
renderer.info.autoReset = false;
const shadowInfo = { calls: 0, triangles: 0 };
// the island's still shadows kept between frames (perf/shadowCache.js); `shadowWarm`: warmShadowPass draws them all itself
let shadowWarm = false;
const shadowCache = createShadowCache(renderer, renderer.shadowMap.render.bind(renderer.shadowMap), CONFIG.matanui.atmosphere.shadow);
{
  const sm = renderer.shadowMap, shadowRender = sm.render.bind(sm), info = renderer.info, render = renderer.render;
  sm.render = function (...a) {
    const r = info.render, c = r.calls, t = r.triangles, kept = !shadowWarm && G.map && G.map.keptSun;
    if (kept && (sm.autoUpdate || sm.needsUpdate) && shadowCache.serves(a[0], kept)) {
      const auto = sm.autoUpdate;
      sm.autoUpdate = false;
      try { shadowCache.render(kept, G.map.group, a[1], a[2], { once: !!(window.__game && window.__game.manual && !window.__game.shadowSlices) }); } finally { sm.autoUpdate = auto; }
    } else shadowRender.apply(this, a);
    shadowInfo.calls += r.calls - c; shadowInfo.triangles += r.triangles - t;
  };
  renderer.render = function (sc, cam) {
    info.reset(); shadowInfo.calls = 0; shadowInfo.triangles = 0;
    render.call(this, sc, cam);
    info.render.calls -= shadowInfo.calls; info.render.triangles -= shadowInfo.triangles;
  };
}
renderer.shadowMap.type = DEVICE.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;   // (the low class: one filtered tap)
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
installNightGrade(); // (before the first material compiles: the island's night grade rides the tone-mapping step; zero elsewhere)
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1400);
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 1.2 ? 70 : 58; // portrait fallback
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------- maps ----------
const maps = { desert: buildArena(cfg.arena), terraces: buildTerraces() };
for (const m of Object.values(maps)) scene.add(m.group);
const fx = createFx(scene, camera, $('#numbers'));
const fire = createFireFx(scene, fx);
const elements = createBohrokElements(scene, cfg.bohrok.elements); // Bohrok specials (pooled)
// TARGET LOCK-ON (lockOn.js): the horde's lock state, and the reticle every mode shares
const lockOn = new LockOn(cfg.lockOn);
const reticle = new LockReticle(scene, cfg.lockOn.reticle);
let bossFx = null;      // Sidorak's projectiles and shockwave (pooled; created once the Rhotuka model is in)
let sidorakTpl = null;  // the boss template (clips baked once)
let encounter = null;   // the running boss encounter (warning, cinematic, fight, defeat)
const audio = createAudio();
const input = createInput(document.body, { walkKey: cfg.traversal.stick.walkKey });

// ---------- CINEMATIC ULTIMATES (src/js/ultimate/, design/ultimates.md) ----------
// One framework for every mode: the horde and VS MODE each give it their host; one cinematic at a time owns
// the frame (its attacker animates, everyone else stands frozen), the camera and the screen.
const ultimates = new UltimateSystem(cfg.ultimates);
const ultKit = createUltimateKit({ scene, camera, renderer, audio, reticle });
registerCineFx(ultimates, { scene, camera, renderer, fx, fire, map: () => G.map, bounds: () => arenaBounds(G.map) });
// TOAKU's SUPER GALAXY MACHINEGUN IMPACT: its own effects (the green impacts, the barrage, the pillar of light), and
// its four energy arms' mesh - his own arms (shoulder armour, upper arm, forearm, fist) baked from his model
useArmMesh(energyArmsGlb);
registerGalaxyFx(ultimates, { scene, fx, fire, map: () => G.map, bounds: () => arenaBounds(G.map), sound: (n, p) => audio.cine(n, p), armsCfg: () => cfg.toaku.galaxy.arms });
/**
 * The space scene (INFERNO SLAM's planet; SUPER GALAXY MACHINEGUN IMPACT shows the same planet, intact): built when a
 * match that can use it starts (or at the ultimate), kept between uses within the match, freed when the match ends.
 */
let planetView = null;
function planetScene() {
  if (!planetView) {
    const v = buildPlanetScene({ renderer });
    const free = v.dispose;
    // (its shaders compile in the background - three.js polls each program until it is ready: a scene freed under
    // that poll leaves it reading a program that is gone, an uncaught error. A match left that soon frees it after.)
    let warming = v.decode.then(() => v.compile(renderer)).catch(() => {}).then(() => { warming = null; });
    v.dispose = () => { if (planetView === v) planetView = null; if (warming) warming.then(free); else free(); };
    planetView = v;
  }
  return planetView;
}
ultimates.registerScene('planet', Object.assign(() => { const v = planetScene(); v.reset(); return v; }, { preload: () => { planetScene(); } }));
/** Free the space scene unless a cinematic or its result is still showing it. */
function releasePlanet() { if (planetView && !ultimates.running) planetView.dispose(); }
/** The match is over: the space scene and the fighters' auras freed. */
function releaseUltimates() { releasePlanet(); if (!ultimates.running) ultKit.releaseAuras(); }
/**
 * Fighters who can use a cinematic ultimate entered play (Super Tahu): everything it will show is built and its
 * shaders compiled now, while the match starts - the effects, his aura, the fire columns, the space scene - so
 * the cinematic never stalls on a compile. No light is added during a cinematic (that would recompile every
 * lit material). Returns whether anything was warmed.
 */
function warmUltimates(fighters) {
  const able = fighters.filter((f) => f && ultimates.available(f).length);
  if (!able.length) return false;
  for (const f of able) ultimates.prepare(f);
  const show = [...(ultimates.warmEffects ? ultimates.warmEffects() : []), ...(ultimates.warmGalaxy ? ultimates.warmGalaxy() : []), fire.warmTarget(), ...able.flatMap((f) => ultKit.warmAura(f)), ...able.flatMap((f) => (f.warmGalaxy ? f.warmGalaxy() : []))];
  for (const o of show) o.visible = true;
  try { renderer.compile(scene, camera); } catch (e) { console.warn('[ultimate] warm-up', e); }
  for (const o of show) o.visible = false;
  return true;
}
registerSpaceVictory(ultimates, { sound: (n) => audio.cine(n), nameOf: (f) => ((rosterOf(f.kind) || {}).name || String(f.kind).toUpperCase()) });

/**
 * Reflection environment from a map palette so the fighters' metal picks up its light. One texture
 * per palette: every model lit by the same map shares it.
 */
const envCache = new Map();
function makeEnv(p) {
  const key = JSON.stringify(p);
  if (envCache.has(key)) return envCache.get(key);
  const envScene = new THREE.Scene();
  const v3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join(',')})`;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP;
      void main() {
        float h = vP.y;
        vec3 sky = mix(${v3(p.top)}, ${v3(p.horizon)}, smoothstep(0.0, 0.9, h));
        vec3 ground = mix(${v3(p.ground)}, ${v3(p.deep)}, smoothstep(0.0, -0.7, h));
        vec3 c = h > 0.0 ? sky : ground;
        c += vec3(1.6, 1.3, 0.9) * pow(max(dot(vP, normalize(${v3(p.sun)})), 0.0), 64.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(envScene, 0.02).texture;
  pmrem.dispose();
  mat.dispose(); envScene.children[0].geometry.dispose();
  envCache.set(key, tex);
  return tex;
}

/**
 * The fighters' reflections follow the island's hour (their reflection maps were made from daytime skies, so at
 * night they would shine as if the sun were up): every material with a reflection map among the loaded models
 * (shared by every fighter made from them) is scaled by `k`, 1 as loaded. Nothing is touched while `k` holds.
 */
const reflective = [];
let reflectK = 1, reflectSeen = -1;
function syncReflections(k) {
  if (!Number.isFinite(k)) k = 1;
  const tpls = [toakuTpl, tahuTpl, dreadTpl, sidorakTpl, ...Object.values(weaponTpl), ...Object.values(bohrokTpl)].filter(Boolean);
  if (tpls.length !== reflectSeen) {             // (a model loaded since: gather its materials)
    reflectSeen = tpls.length;
    for (const t of tpls) t.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || !m.envMap || reflective.includes(m)) continue;
        m.userData.envBase = m.envMapIntensity;
        reflective.push(m);
      }
    });
    reflectK = NaN;
  }
  if (Math.abs(k - reflectK) < 0.005) return;
  reflectK = k;
  for (const m of reflective) m.envMapIntensity = m.userData.envBase * k;
}

// ---------- game state ----------
const G = {
  gameCam: new THREE.Vector3(), // the smoothed gameplay camera (scripted shots blend over it)
  bossZoom: 0,
  bossRef: null,
  mode: 'title', // title | select | intro | location | playing | paused | over | vs (VS MODE runs its own states)
  // THE GREATSWORD in the horde (src/js/weaponEvent.js): its manifestation director, the sword standing in
  // the arena (a WeaponPickup), the pickup cinematic, whether it manifested this run, a boss intro waiting
  // for the manifestation to end, and whether the PICK UP button is up this frame
  weaponEvent: null, pickup: null, pickupScene: null, manifested: false, bossPending: false, canPick: false,
  charId: 'toaku',
  sel: 0,
  locSel: 0,          // focused card on SELECT LOCATION (it opens on the featured one)
  mapId: null,        // the map of the current / last fight (FIGHT AGAIN replays it)
  showMap: null,      // the map the menus show the fighter on
  introSeen: new Set(), // fighters whose selection cinematic played on this visit to the menus (not replayed while browsing)
  camArm: -1,         // the spring-arm length of the gameplay camera (maps with cameraReach)
  camFrom: null,      // menus: the camera eases from this shot (the end of an intro) into the menu's
  map: null,
  wave: 0, score: 0, kills: 0, bestCombo: 0,
  toSpawn: [], spawnT: 0, breakT: 0, waveActive: false,
  hitStop: 0, shake: 0, camYaw: 0, camYawTarget: 0, specialCam: 0, camLift: 0,
  camPitch: 0, camPitchTarget: 0, camHold: 0, camDuck: 0, camRise: 0, camTight: 0,   // the free look and the low ceilings (cameraOrbit.js)
 
  // the lock-on camera's framing, blended in and out (lockW 0..1): how far to pull back, how far toward the
  // target to look, and the (smoothed) point on the target it looks toward; which side of the target's line
  // the camera keeps (lockSide, chosen per target: lockFor) and its eased turn off that line (lockOff), which
  // the stick's frame leaves out
  lockW: 0, lockPull: 1, lockLook: 0, lockFocus: new THREE.Vector3(), lockSide: 1, lockFor: null, lockOff: 0,
  enemies: [],
  player: null,
  tonuaRef: null,
};

const ARENA_CLIP = { near: camera.near, far: camera.far };
let levelsNow = null;   // the quality ladder's levels in force (applyLevels): a world entered later starts at them
function setMap(id) {
  if (G.map && G.map.id === id) return;
  for (const m of Object.values(maps)) m.deactivate();
  G.map = maps[id];
  if (!G.map.group.parent) scene.add(G.map.group);     // (an arena taken out of the scene while the island was played)
  G.map.activate(scene);
  if (levelsNow && G.map.setPerf) G.map.setPerf(levelsNow);
  // an open world sees as far as its horizon (its own clip planes); an arena keeps the game's
  const clip = G.map.clip || ARENA_CLIP;
  if (camera.near !== clip.near || camera.far !== clip.far) { camera.near = clip.near; camera.far = clip.far; camera.updateProjectionMatrix(); }
  fx.setGround((x, z) => G.map.groundHeight(x, z));
}
setMap('desert');

const hitPos = new THREE.Vector3(); // scratch: hits used to allocate a vector each
/** The world facade fighters talk to (dependency-injected, no globals inside fighters). */
const world = {
  cfg,
  fx,
  audio,
  elements,
  get bossFx() { return bossFx; },
  get map() { return G.map; },
  get player() { return G.player; },
  get enemies() { return G.enemies; },
  /** The cinematic ultimate framework (SUPER TAHU's INFERNO SLAM asks it in startSpecial). */
  get ultimates() { return ultimates; },
  shake(a) { G.shake = Math.min(1.2, Math.max(G.shake, a)); },
  hitStop(t) { G.hitStop = Math.max(G.hitStop, t); },
  /** A scripted sequence holds the fight (boss warning, cinematic, defeat focus, a weapon's manifestation or pickup): the player cannot act. */
  cinematic() { return !!((encounter && encounter.active && encounter.lockInput) || (G.weaponEvent && G.weaponEvent.active) || (G.pickupScene && G.pickupScene.active) || (G.map && G.map.lift && G.map.lift.riding)); },
  /** A fighter took or lost a weapon: the player's buttons follow (SWORD for PUNCH, no GRAB). */
  onWeapon(f) { if (f === G.player) applyWeaponHud(f); },
  attackersActive() { let n = 0; for (const e of G.enemies) if (e.alive && e.attacking) n++; return n; },
  hitEnemy(e, dmg, dx, dz, knock, lift, stun, heavy, rapid = false) {
    if (ultimates.suppressHits(G.player)) return 0; // a cinematic ultimate plays: only its own damage events land
    const c = e.center(hitPos);
    // (`rapid` true: one of a rapid volley; an object carries a blow's options - VS's unblockable / forceLaunch - and
    // is an ordinary blow here. A cinematic ultimate's blow brings its own sparks (`ownSparks`) and feeds no meter of
    // the fighter's (`noCredit`: its damage is its own, not ENERGY OVERFLOW's or WARLORD RAGE's))
    const quick = rapid === true, opt = rapid && typeof rapid === 'object' ? rapid : null;
    const killed = e.receiveHit(dmg, dx, dz, knock, lift, stun, world, quick);
    if (!(opt && opt.ownSparks)) fx.sparks(c, quick ? 4 : heavy ? 22 : 12, quick ? 0xc8ffd0 : 0xffd27a, heavy ? 12 : 8);
    // a boss shows what it really took (one hit is capped)
    const dealt = e.boss ? e.lastHitDamage : dmg;
    fx.damageNumber(c.setY(c.y + 0.6), dealt >= 999 ? 'BURN' : dealt, heavy ? 'big' : quick ? 'small' : '');
    if (!(opt && opt.noCredit) && G.player && G.player.onDealtDamage) G.player.onDealtDamage(Math.min(dealt, 999)); // DREADNOUGHT's WARLORD RAGE meter
    // (a blow that gives its own hit-stop, shake and sound - the greatsword's swings and shockwave: `ownFeedback` -
    // gets none from here: each blow's hit-stop is its own, never doubled)
    if (!quick && !(rapid && rapid.ownFeedback)) {
      audio.hit(heavy);
      world.hitStop(heavy ? cfg.feel.hitStopHeavy : cfg.feel.hitStop);
      world.shake(heavy ? cfg.feel.shakeHeavy * 0.6 : cfg.feel.shakeLight);
    }
    if (killed) onKill(e);
    return dealt;
  },
  /** SUPER GALAXY MACHINEGUN IMPACT was pressed with nobody in reach: a word on the screen (nothing was spent). */
  onUltimateRefused(f, why) { if (f === G.player && (why === 'range' || why === 'answered')) banner('NO TARGET IN RANGE', 'info'); },
  onCombo(n) {
    G.bestCombo = Math.max(G.bestCombo, n);
    const el = $('#combo');
    if (n >= 2) {
      el.innerHTML = `<b>${n}</b><em>HITS</em>`;
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
      el.style.opacity = 1;
    }
  },
  onSpecial(name, kind = 'special') {
    banner(`${name}!!`, kind);
    if (kind === 'fire') audio.inferno(); else audio.special();
    G.specialCam = kind === 'fire' ? 3.2 : 2.3;
    world.hitStop(0.12);
    const f = $('#flash');
    f.className = kind === 'fire' ? 'fire' : '';
    void f.offsetWidth;
    f.classList.add('go');
  },
  /** INFERNO SLAM: the eruption front races outward; every enemy gets a fire column under its feet. */
  onSpecialImpact(p) {
    if (ultimates.owns(p)) { ultimates.signal(p, 'impact'); return; } // the cinematic owns what happens now
    const S = p.cfg.special, map = G.map;
    const o = p.pos;
    world.shake(1.0);
    world.hitStop(0.08);
    audio.slam();
    fx.shockwave(o, 9, 0xff8a2a);
    fx.crack(o, 3, p.facing);
    // a crown of fire around Tahu — open on the camera side so the player still sees him
    for (let i = 0; i < 5; i++) {
      const a = p.facing + (i - 2) * 0.62;
      const x = o.x + Math.sin(a) * 4.4, z = o.z + Math.cos(a) * 4.4;
      fire.erupt({ x, y: map.groundHeight(x, z), z, delay: 0.03 * Math.abs(i - 2), radius: 0.7, height: 7 });
    }
    for (const e of G.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - o.x, e.pos.z - o.z);
      const delay = 0.12 + d / S.waveSpeed;
      e.stun = delay + 0.3; // rooted to the spot by the heat until their column hits
      if (e.targetable && e.state !== 'spawn') e.setState('hurt');
      fire.erupt({
        x: e.pos.x, y: map.groundHeight(e.pos.x, e.pos.z), z: e.pos.z, delay, radius: 1.35, height: 12.5,
        onErupt: () => { if (e.alive) { e.targetable = true; world.hitEnemy(e, S.columnDamage, 0, 0, 0, 15, 1, true); } audio.fireColumn(); },
      });
    }
    for (const s of map.fireSpots()) {
      const d = Math.hypot(s.x - o.x, s.z - o.z);
      fire.erupt({ x: s.x, y: s.y, z: s.z, delay: 0.18 + d / S.waveSpeed, radius: 1 + Math.random() * 0.45, height: 9 + Math.random() * 5 });
    }
  },
  /** Kohrak's ice: frost around the screen edge while the player is slowed. */
  onFrozen(on) { $('#frost').classList.toggle('on', on); },
  /** DREADNOUGHT's WARLORD RAGE starts / ends (HUD look, banner, screen-edge glow). */
  onRage(on) {
    document.body.classList.toggle('raging', on);
    if (on) { banner(`${rosterOf(G.charId).special}!!`, 'rage'); world.hitStop(0.1); }
  },
  /** TOAKU's ENERGY OVERFLOW: the activation's green surge (banner, flash, glowing screen edges), its end. */
  onOverflow(phase) {
    if (phase === 'surge') { banner('ENERGY OVERFLOW!!', 'overflow'); flash(''); world.hitStop(0.08); }
    if (phase === 'surge' || phase === 'on') document.body.classList.add('overflowing');
    if (phase === 'off') document.body.classList.remove('overflowing');
  },
  /** Health given back (WARLORD RAGE kills): the bar flashes and the amount pops beside it. */
  onPlayerHeal(amount) {
    if (!(amount > 0)) return;
    hud.hp.classList.remove('heal'); void hud.hp.offsetWidth; hud.hp.classList.add('heal');
    const pop = $('#heal-pop');
    pop.textContent = `+${Math.round(amount)}`;
    pop.classList.remove('go'); void pop.offsetWidth; pop.classList.add('go');
  },
  onPlayerHurt() {
    $('#hurt').classList.remove('go'); void $('#hurt').offsetWidth; $('#hurt').classList.add('go');
    if (navigator.vibrate) navigator.vibrate(30);
  },
  onPlayerDead() {
    banner(`${rosterOf(G.charId).name} IS DOWN`, 'bad');
    // the island has no game over: he gets up where he last stood safely (stepWorld)
    if (G.openWorld) { G.respawnT = cfg.matanui.journey.downTime; return; }
    setTimeout(showGameOver, 2200);
  },
};

function onKill(e) {
  G.kills++;
  const p = G.player;
  if (p.onKill) p.onKill(e, world); // DREADNOUGHT: WARLORD RAGE meter bonus / healing
  if (e.kind === 'sidorak') {
    G.score += killScore(cfg.score.sidorak, p.combo, cfg.score.comboBonus);
    banner('SIDORAK DEFEATED!', 'win');
    world.hitStop(0.35);
    audio.roar();
  } else if (e.kind === 'tonua') {
    G.score += killScore(cfg.score.tonua, p.combo, cfg.score.comboBonus);
    banner('TONUA DEFEATED!', 'win');
    world.hitStop(0.25);
    $('#bossbar').classList.remove('show');
  } else {
    G.score += killScore(cfg.score[e.kind] ?? cfg.score.bohrok, p.combo, cfg.score.comboBonus);
  }
}

// ---------- models (embedded, rigged Meshy/Mixamo exports) ----------
let toakuTpl = null, tahuTpl = null, dreadTpl = null;
const weaponTpl = {}; // weapon id -> its parsed prop (src/js/weapons.js); the grips are fitted on the holder's template
let throne = null; // DREADNOUGHT's throne, on the Glatorian Arena's menu spot
const bohrokTpl = {}; // one template per Bohrok type (shared clips, geometry, textures)
const BOHROK_MODELS = { lehvak: lehvakGlb, tahnok: tahnokGlb, gahlok: gahlokGlb, pahrak: pahrakGlb, nuhvok: nuhvokGlb, kohrak: kohrakGlb };
let assetsReady = false;
const startBtn = $('#btn-start');
startBtn.disabled = true;
$('#btn-vs').disabled = true;
$('#btn-world').disabled = true;
const startLabel = startBtn.querySelector('.cta-text');
startLabel.textContent = 'LOADING';
const loadStart = performance.now();
const aniso = renderer.capabilities.getMaxAnisotropy();
Promise.allSettled([
  loadCharacterTemplate(toakuGlb, cfg.toaku, { envMap: makeEnv(maps.desert.env), maxAnisotropy: aniso }).then((t) => { toakuTpl = t; }),
  loadCharacterTemplate(tahuGlb, cfg.tahu, { envMap: makeEnv(maps.terraces.env), maxAnisotropy: aniso }).then((t) => { tahuTpl = t; }),
  loadCharacterTemplate(dreadnoughtGlb, cfg.dreadnought, { envMap: makeEnv(GLATORIAN_ENV), maxAnisotropy: aniso, weapons: [cfg.weapons.greatsword] }).then((t) => { dreadTpl = t; }),
  loadWeaponTemplate(greatswordGlb, cfg.weapons.greatsword, { envMap: makeEnv(GLATORIAN_ENV), maxAnisotropy: aniso }).then((t) => { weaponTpl.greatsword = t; }),
  loadGlatorian(glatorianGlb),
  ...Object.entries(BOHROK_MODELS).map(([kind, glb]) => loadBohrokTemplate(glb, bohrokConfig(cfg.bohrok, kind), { envMap: makeEnv(maps.desert.env), maxAnisotropy: aniso }).then((t) => { bohrokTpl[kind] = t; })),
  loadSidorakTemplate(sidorakGlb, cfg.sidorak, { envMap: makeEnv(maps.desert.env), maxAnisotropy: aniso, motions: { runFast: sidorakRunFast } }).then((t) => { sidorakTpl = t; }),
  loadRhotuka(rhotukaGlb).then((geo) => { bossFx = createSidorakFx(scene, cfg.sidorak, geo); }),
]).then((results) => {
  const names = ['Toaku', 'Super Tahu', 'Dreadnought', 'Greatsword', 'Glatorian Arena', ...Object.keys(BOHROK_MODELS), 'Sidorak', 'Rhotuka'];
  if (!bossFx) bossFx = createSidorakFx(scene, cfg.sidorak); // a plain disc stands in for the spinner
  results.forEach((r, i) => { if (r.status === 'rejected') console.warn(names[i], 'model failed to load:', r.reason); });
  G.modelLoadMs = Math.round(performance.now() - loadStart);
  setupShowcases();
  warmShaders();
  renderPortraits();
  renderLocationPreviews();
  buildSelect();
  buildLocations();
  assetsReady = true;
  startBtn.disabled = false;
  startLabel.textContent = 'INIZIO';
  $('#btn-vs').disabled = false;
  $('#btn-world').disabled = false;
});
/** The Glatorian Arena (model, sky, desert) and DREADNOUGHT's throne on its menu spot. */
async function loadGlatorian(bytes) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf, '');
  const m = buildGlatorian(gltf.scene, glatorianLayout, { ...cfg.glatorian, maxAnisotropy: aniso });
  throne = buildThrone(cfg.throne, { envMap: makeEnv(GLATORIAN_ENV) });
  // he sits on its seat when his root stands on the menu spot: the seat is behind him, to his right
  const sc = m.showcase, T = cfg.throne, c = Math.cos(sc.facing), s = Math.sin(sc.facing);
  throne.position.set(sc.x + T.seat[0] * c + T.seat[1] * s, m.groundHeight(sc.x, sc.z), sc.z - T.seat[0] * s + T.seat[1] * c);
  throne.rotation.y = sc.facing;
  throne.visible = false;
  m.group.add(throne);
  maps.glatorian = m;
  scene.add(m.group);
}
/** The Rhotuka spinner as a static geometry (unit diameter, flat in XZ), painted. */
async function loadRhotuka(bytes) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf, '');
  let mesh = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  // dequantise into a plain float geometry with the node transform baked in
  const src = mesh.geometry, geo = new THREE.BufferGeometry(), v = new THREE.Vector3();
  const pos = new Float32Array(src.attributes.position.count * 3);
  for (let i = 0; i < src.attributes.position.count; i++) { v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(mesh.matrixWorld); v.toArray(pos, i * 3); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (src.index) geo.setIndex(Array.from(src.index.array));
  geo.computeVertexNormals();
  return paintRhotuka(geo);
}
const rosterOf = (id) => ROSTER.find((c) => c.id === id);
const available = (c) => !c.locked && (c.id !== 'tahu' || tahuTpl) && (c.id !== 'dreadnought' || (dreadTpl && maps.glatorian));
/**
 * A fresh fighter (its own instance: two of the same fighter can share a duel). Toaku falls back to
 * the procedural classic model if his rig failed to load. `fcfg` replaces his config (VS MODE's duel
 * values); default CONFIG.<id>.
 */
function createFighter(id, fcfg, opts = {}) {
  if (id === 'tahu' && tahuTpl) return new SuperTahu(fcfg || cfg.tahu, buildCharacterInstance(tahuTpl, 'tahu'));
  if (id === 'dreadnought' && dreadTpl) {
    const f = new Dreadnought(fcfg || cfg.dreadnought, buildCharacterInstance(dreadTpl, 'dreadnought'));
    // a weapon variant (VS MODE's WITH SWORD): armed from the start, the sword resting on his shoulder
    if (opts.variant && cfg.weapons[opts.variant]) { const w = createWeapon(opts.variant); if (w) f.equipWeapon(w, { grip: 'rest', immediate: true }); }
    return f;
  }
  if (toakuTpl && !G.forceProcedural) return new Toaku(fcfg || cfg.toaku, buildCharacterInstance(toakuTpl, 'toaku'));
  return new ToakuClassic(fcfg || cfg.toaku);
}
const tplOf = (kind) => ({ toaku: toakuTpl, tahu: tahuTpl, dreadnought: dreadTpl })[kind] || null;
/**
 * A weapon ready for its owner's hand (src/js/weapons.js): the prop, the grips fitted on the owner's rig
 * at load, and a blade trail in the scene. Null when its model (or its owner's) did not load.
 */
function createWeapon(id = 'greatsword') {
  const def = cfg.weapons[id], tpl = weaponTpl[id], holder = def && tplOf(def.owner);
  if (!def || !tpl || !holder) return null;
  const w = new Weapon(def, buildWeaponProp(tpl), (holder.grips && holder.grips[id]) || {});
  w.trail = new BladeTrail(scene, def.trail);
  return w;
}

/**
 * Compile every shader the game can need before the first fight. three.js compiles a material the
 * first time it is drawn; on a phone that is a 20-200 ms freeze, so a robot's first spawn, the first
 * thruster burn or the first throw used to stutter. Each arena is compiled with everything in it
 * (hidden pools and effects included) plus one robot of each variant.
 */
function warmShaders() {
  fire.prewarm();
  const start = G.map.id;
  const temps = Object.entries(bohrokTpl).map(([kind, tpl]) => new Bohrok(bohrokConfig(cfg.bohrok, kind), tpl));
  if (sidorakTpl) temps.push(new Sidorak(cfg.sidorak, sidorakTpl));
  for (const d of temps) { d.root.position.set(0, -50, 0); scene.add(d.root); }
  // the weapons' materials and the blade trail's shader too: a sword that appears mid-fight (the
  // manifestation, the pickup, the first chop) must not stall on its first draw
  const props = [];
  for (const [id, tpl] of Object.entries(weaponTpl)) {
    const prop = buildWeaponProp(tpl);
    prop.position.set(0, -50, 0);
    scene.add(prop);
    const trail = new BladeTrail(scene, cfg.weapons[id].trail);
    trail.push(new THREE.Vector3(0, -50, 0), new THREE.Vector3(0, -48, 0), 1); trail.push(new THREE.Vector3(1, -50, 0), new THREE.Vector3(1, -48, 0), 1); trail.update(0.001);
    props.push({ prop, trail });
  }
  for (const id of Object.keys(maps)) {
    setMap(id);
    const hidden = [];
    const twoPass = new Set();
    scene.traverse((o) => {
      // un-hide meshes only: a shader's key includes the scene's light count, so lights keep their state
      if (!o.visible && !o.isLight) { hidden.push(o); o.visible = true; }
      for (const m of [].concat(o.material || [])) if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) twoPass.add(m);
    });
    // a light inside a group that was hidden stays off: lit shaders are keyed by the live light count
    const dimmed = [];
    for (const h of hidden) h.traverse((o) => { if (o.isLight && o.visible) { dimmed.push(o); o.visible = false; } });
    renderer.compile(scene, camera);
    // transparent double-sided materials are drawn in two passes (back faces, then front faces),
    // each with its own shader variant that compile() does not build on its own
    for (const side of [THREE.BackSide, THREE.FrontSide]) {
      for (const m of twoPass) { m.side = side; m.needsUpdate = true; }
      renderer.compile(scene, camera);
    }
    for (const m of twoPass) { m.side = THREE.DoubleSide; m.needsUpdate = true; }
    // one real frame too: the shadow-map pass has its own depth shaders that compile() skips
    // (the loading screen covers the canvas, so nothing is seen)
    renderer.render(scene, camera);
    for (const o of dimmed) o.visible = true;
    for (const o of hidden) o.visible = false;
  }
  // upload every Bohrok type's textures now: the warm-up robots stand out of view, so their first
  // on-screen appearance would otherwise upload them mid-fight
  uploadFoes();
  for (const d of temps) { scene.remove(d.root); d.dispose(); }
  // the warm-up trail goes, its material stays: disposing it would release the compiled program, and the first real
  // swing would compile it again mid-fight (every trail draws with the same shaders, so this one keeps them warm)
  for (const { prop, trail } of props) { scene.remove(prop); trail.mesh.removeFromParent(); trail.mesh.geometry.dispose(); }
  setMap(start);
}
/** Every robot's pictures on the GPU now, not in the middle of a fight (three leaves one that is there alone). */
function uploadFoes() {
  for (const tpl of [...Object.values(bohrokTpl), sidorakTpl].filter(Boolean)) tpl.scene.traverse((o) => { if (o.isMesh && o.material.map) renderer.initTexture(o.material.map); });
}
/**
 * EACH MODE HOLDS ITS OWN (modeAssets.js). Onto the island: the arenas leave the scene, and the GPU lets go of them, of
 * the robots, of the weapons he does not carry and of the fighters not chosen. They are sent to it again when a menu or
 * a fight shows them.
 */
function releaseFights() {
  const arenas = Object.values(maps).filter((m) => !m.openWorld);
  for (const m of arenas) scene.remove(m.group);
  const foes = [...Object.values(bohrokTpl), sidorakTpl].filter(Boolean).map((t) => t.scene);
  const idle = [toakuTpl, tahuTpl, dreadTpl, ...Object.values(weaponTpl)].filter(Boolean).map((t) => t.scene);
  const kept = new Set(Object.values(maps).filter((m) => m.openWorld).map((m) => m.group)), live = [];
  for (const o of scene.children) if (!kept.has(o) && o.visible) live.push(o);        // (the player, the effects in play)
  releasePlanet();
  freeGpu([...arenas.map((m) => m.group), ...foes, ...idle, ...Object.values(showcases).map((f) => f && f.root)], inUse(live));
}
/** Into a fight: the island and the underworld let go whole; entered again, they are read again behind the loading screen. */
function releaseWorlds() {
  uploadFoes();
  releaseOnu();
  const m = maps.matanui;
  if (!m || G.map === m) return;
  scene.remove(m.group);
  m.dispose();
  freeGpu([m.group], new Set(), true);
  delete maps.matanui;
  worldLoad = null;
}

// ---------- spawning ----------
/** A Bohrok of the given type bursts out of the ground (another type if its model failed to load). */
function spawnBohrok(kind) {
  const tpl = bohrokTpl[kind] || Object.values(bohrokTpl)[0];
  if (!tpl) return;
  const b = new Bohrok(bohrokConfig(cfg.bohrok, tpl === bohrokTpl[kind] ? kind : Object.keys(bohrokTpl)[0]), tpl);
  const s = G.map.spawnPoint(G.player.pos);
  b.pos.set(s.x, G.map.groundHeight(s.x, s.z), s.z);
  b.sync();
  scene.add(b.root);
  G.enemies.push(b);
}
/**
 * Sidorak lands in the arena: on the player's level, in front of them, clear of walls and ruins,
 * facing the player.
 */
function spawnSidorak() {
  const p = G.player, map = G.map, c = cfg.sidorak;
  let at = null;
  for (const d of c.spawnDist) {
    for (let k = 0; k < 16 && !at; k++) {
      const a = p.facing + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
      const x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
      if (!map.sameLevel(p.pos, { x, z })) continue;
      const y = map.groundHeight(x, z);
      const [rx, rz] = map.resolve(x, z, x, z, c.radius + 0.8, y, y);
      if (Math.hypot(rx - x, rz - z) > 0.05) continue; // a wall or ruin is in the way
      at = { x, z };
    }
    if (at) break;
  }
  if (!at) at = map.spawnPoint(p.pos, c.spawnDist[c.spawnDist.length - 1], c.spawnDist[0]);
  const b = new Sidorak(c, sidorakTpl);
  b.pos.set(at.x, map.groundHeight(at.x, at.z), at.z);
  b.groundY = b.pos.y;
  b.facing = Math.atan2(p.pos.x - b.pos.x, p.pos.z - b.pos.z);
  b.sync();
  scene.add(b.root);
  G.enemies.push(b);
  G.bossRef = b;
  // he lands: dust and a ring sized to him
  fx.dust(b.pos, 24, c.height * 1.2, c.height * 0.45); fx.shockwave(b.pos, c.height * 1.4, 0xff5a3a, 0.55); world.shake(0.6); audio.slam(); audio.roar();
  return b;
}
/** Clear the field for the boss: leftover enemies are scrapped, effects cleared. */
function clearForBoss() {
  for (const e of G.enemies) if (e.alive) { e.alive = false; e.die(world); }
  G.tonuaRef = null;
  $('#bossbar').classList.remove('show');
  elements.clear();
}
const bossBarEls = { root: $('#sidorak-bar'), fill: $('#sidorak-bar .sb-fill'), trail: $('#sidorak-bar .sb-trail'), flash: $('#sidorak-bar .sb-flash') };
/** The encounter's view of the page: overlays, letterbox, the boss bar. */
const bossUi = {
  warning(on) { $('#boss-warning').classList.toggle('show', on); },
  cinematic(on) { document.body.classList.toggle('cine', on); },
  title(on) { $('#boss-title').classList.toggle('show', on); },
  bar(on) { bossBarEls.root.classList.toggle('show', on); bossBarEls.root.classList.toggle('gone', !on); },
  barValue(bar) {
    put('bossFill', Math.round(bar.fill * 1000) / 1000, (v) => { bossBarEls.fill.style.transform = `scaleX(${v})`; });
    put('bossTrail', Math.round(bar.trail * 1000) / 1000, (v) => { bossBarEls.trail.style.transform = `scaleX(${v})`; });
    put('bossFlash', Math.round(bar.flash * 20) / 20, (v) => { bossBarEls.flash.style.opacity = v * 0.85; });
  },
};
/** Hide every boss overlay (new game, quit). */
function resetBossUi() {
  bossUi.warning(false); bossUi.cinematic(false); bossUi.title(false);
  bossBarEls.root.classList.remove('show', 'gone');
}
function spawnTonua() {
  const t = new Tonua(cfg.tonua);
  const s = G.map.spawnPoint(G.player.pos, 8, 12);
  t.pos.set(s.x, G.map.groundHeight(s.x, s.z) + 14, s.z);
  t.onGround = false;
  scene.add(t.root);
  G.enemies.push(t);
  G.tonuaRef = t;
  banner('TONUA APPEARS!', 'boss');
  $('#bossbar').classList.add('show');
}

function startWave() {
  G.wave++;
  // a defeated boss sinks away as the next wave begins
  for (const e of G.enemies) if (e.boss && !e.alive) e.sink();
  let comp = waveComposition(G.wave, cfg.waves);
  if (comp.boss && !sidorakTpl) comp = waveComposition(G.wave, { ...cfg.waves, boss: null }); // model missing: a normal wave
  if (comp.boss) {
    // the boss wave: no spawning, the encounter takes over (warning, cinematic, fight) — after the
    // greatsword's manifestation when its owner fights the first boss wave (once per run)
    G.toSpawn = [];
    G.waveActive = true;
    bump('#wave-panel');
    if (canManifest()) { startManifestation(); G.bossPending = true; return; }
    startBossEncounter();
    return;
  }
  G.toSpawn = [];
  if (comp.tonua) G.toSpawn.push('tonua');
  G.toSpawn.push(...comp.bohrok);
  G.spawnT = 0.4;
  G.waveActive = true;
  banner(`WAVE ${pad2(G.wave)}`, 'wave');
  bump('#wave-panel');
  audio.charge();
}

function startBossEncounter() {
  encounter = new BossEncounter(cfg.sidorak.intro, { ui: bossUi, clearEnemies: clearForBoss, spawn: spawnSidorak, audio });
  encounter.start();
}

// ---------- THE GREATSWORD in the horde (src/js/weaponEvent.js) ----------
/** The sword manifests at the start of the first boss wave, for its owner, once per run (its model loaded). */
function canManifest() {
  const p = G.player, def = cfg.weapons.greatsword;
  return !!(p && p.kind === def.owner && p.equipWeapon && !p.armed && !G.manifested && weaponTpl[def.id] && G.wave === cfg.waves.boss.first);
}
/** A random valid spot, the field cleared, the director started (the boss's own intro waits for it). */
function startManifestation() {
  const def = cfg.weapons.greatsword, p = G.player;
  clearForBoss();
  const spot = pickManifestSpot(G.map, p, [p, ...G.enemies], def.manifest.spot) || fallbackSpot(p);
  G.manifested = true;
  G.weaponEvent = new WeaponManifestation(def.manifest, {
    fx, audio, ui: { cinematic: bossUi.cinematic, flash }, map: G.map,
    placePickup: (s) => placePickup(def, s),
  });
  G.weaponEvent.start(spot, p);
  return G.weaponEvent;
}
function fallbackSpot(p) {
  const s = G.map.spawnPoint(p.pos, 9, 14);
  return { x: s.x, y: G.map.groundHeight(s.x, s.z), z: s.z };
}
/** The weapon standing in the ground at `s`, glowing, collectable (G.pickup). */
function placePickup(def, s) {
  const tpl = weaponTpl[def.id], holder = tplOf(def.owner);
  if (!tpl || !holder) return null;
  const glow = glowSprite(def.pickup.glow, def.pickup.glowSize);
  glow.position.y = def.grip.primary * holder.scale * (def.sizeFactor || 1) * 0.9;
  const pk = new WeaponPickup(def, buildWeaponProp(tpl), holder.scale, { glow });
  pk.place(s.x, s.y, s.z, Math.random() * Math.PI * 2);
  scene.add(pk.root);
  G.pickup = pk;
  return pk;
}
/** PICK UP THE SWORD: the pickup cinematic (the owner near the sword, free, nothing scripted running). */
function startPickup() {
  const p = G.player, pk = G.pickup, def = cfg.weapons.greatsword;
  if (!pk || pk.taken || !p || !p.equipWeapon || p.armed || G.pickupScene || G.mode !== 'playing') return false;
  const w = createWeapon(def.id);
  if (!w) return false;
  G.pickupScene = new WeaponPickupScene(p.cfg.sword.pickup, p, pk, w, { fx, audio, ui: { cinematic: bossUi.cinematic, banner }, map: G.map, restArm: p.cfg.breathLoops.SwordIdle.arm, restChannel: 'GSRest' });
  G.pickupScene.start();
  G.canPick = false;
  return true;
}
/** Whether the PICK UP button is up: the owner standing near the sword, unarmed, free. */
function pickupAvailable(p, scripted) {
  const pk = G.pickup, def = cfg.weapons.greatsword;
  return !!(pk && !pk.taken && !scripted && p && p.alive && p.kind === def.owner && !p.armed && p.state === 'idle' && p.onGround && pk.near(p));
}

// ---------- HUD ----------
const pad2 = (n) => String(n).padStart(2, '0');
/** Replay a one-shot CSS animation on an element (class 'bump'). */
function bump(sel) { const el = $(sel); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
let bannerTimer = 0;
function banner(text, kind) {
  const el = $('#banner');
  el.textContent = text;
  el.className = kind;
  void el.offsetWidth; // restart the entrance animation when banners follow each other
  el.className = 'show ' + kind;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.className = kind; }, 1600);
}
const hud = { hp: $('#hp-fill'), hpLag: $('#hp-lag'), meter: $('#meter'), meterLabel: $('#meter-label'), sp: $('#btn-special'), of: $('#btn-overflow'), gx: $('#btn-galaxy'), gxFill: $('#galaxy-fill'), gxWrap: $('#galaxy-wrap'), punch: $('#btn-punch'), kick: $('#btn-kick'), grab: $('#btn-grab'), dodge: $('#btn-dodge'), lock: $('#btn-lock'), lockUi: $('#lock-ui'), wave: $('#wave'), score: $('#score'), left: $('#left'), boss: $('#boss-fill'), combo: $('#combo') };
let hpLag = 1;
/** Last values written to the DOM: the HUD only touches an element when its value changes. */
const shown = {};
function put(key, v, write) { if (shown[key] !== v) { shown[key] = v; write(v); } }
function updateHud(dt) {
  const p = G.player;
  const hpf = Math.max(0, p.hp / p.maxHp);
  hpLag = hpLag > hpf ? Math.max(hpf, hpLag - dt * 0.5) : hpf;
  // bars scale on the compositor (transform) instead of re-laying out a width every frame
  put('hp', Math.round(hpf * 400) / 400, (v) => { hud.hp.style.transform = `scaleX(${v})`; hud.hp.classList.toggle('low', v < 0.3); });
  put('lag', Math.round(hpLag * 400) / 400, (v) => { hud.hpLag.style.transform = `scaleX(${v})`; });
  // the bar under the health: the fighter's resource (DREADNOUGHT: WARLORD RAGE, TOAKU: ENERGY OVERFLOW,
  // or their time left while on; otherwise the special meter); the special button's ring: its charge
  const mf = p.hudMeter !== undefined ? p.hudMeter : Math.min(1, p.meter / p.cfg.special.meterMax);
  const sf = p.specialCharge !== undefined ? p.specialCharge : mf;
  put('meter', Math.round(mf * 200) / 200, (v) => { hud.meter.style.transform = `scaleX(${v})`; });
  put('spFill', Math.round(sf * 72) / 72, (v) => { hud.sp.style.setProperty('--fill', v * 360 + 'deg'); });
  const ready = p.specialReady !== undefined ? p.specialReady : mf >= 1;
  put('ready', ready, (v) => { hud.sp.classList.toggle('ready', v); });
  put('barReady', p.hudReady !== undefined ? p.hudReady : ready, (v) => { hud.meter.classList.toggle('ready', v); });
  if (p.overflowT !== undefined) {
    // TOAKU's OVERFLOW button: its ring is the bar; ready at 100%; lit (burning down) while the mode runs
    put('ofOn', p.overflowT > 0 || p.state === 'overflow', (v) => { hud.meter.classList.toggle('overflowing', v); hud.of.classList.toggle('active', v); });
    put('ofFill', Math.round(mf * 72) / 72, (v) => { hud.of.style.setProperty('--fill', v * 360 + 'deg'); });
    put('ofReady', p.overflowReady, (v) => { hud.of.classList.toggle('ready', v); });
    put('ofSecs', p.overflowT > 0 ? Math.ceil(p.overflowT) : 0, (v) => { hud.meterLabel.textContent = v ? `${rosterOf(G.charId).meterLabel} · ${v}s` : rosterOf(G.charId).meterLabel; });
  }
  if (p.rageT !== undefined) {
    put('raging', p.rageT > 0, (v) => { hud.meter.classList.toggle('raging', v); hud.sp.classList.toggle('raging', v); });
    put('rageSecs', p.rageT > 0 ? Math.ceil(p.rageT) : 0, (v) => { hud.meterLabel.textContent = v ? `${rosterOf(G.charId).meterLabel} · ${v}s` : rosterOf(G.charId).meterLabel; });
  }
  if (p.ultCharge !== undefined) galaxyHud(p, put, hud);
  // KICK / GRAB / DODGE: their cooldowns (enforced by the combat logic) shown on the buttons
  updateCooldownButtons(p, put, hud);
  // LOCK-ON: lit while a target is held; the switch arrows shown, dimmed when nobody else is in range
  put('lockOn', !!lockOn.target, (v) => { hud.lock.classList.toggle('on', v); hud.lockUi.classList.toggle('on', v); });
  if (lockOn.target && everyPeriod(G, 'lockScan', dt, cfg.timestep.lockScan)) put('lockSingle', !lockOn.pick(p, G.enemies, G.camYaw + Math.PI, lockOn.target), (v) => hud.lockUi.classList.toggle('single', v));
  // DREADNOUGHT's hold-PUNCH charge: the ring around PUNCH fills, flashes gold at the threshold
  const ch = p.charge || 0;
  put('charge', Math.round(ch * 50) / 50, (v) => { hud.punch.style.setProperty('--charge', v * 360 + 'deg'); hud.punch.classList.toggle('charging', v > 0); });
  put('charged', ch >= 1, (v) => hud.punch.classList.toggle('charged', v));
  put('specialOn', p.state === 'special', (v) => document.body.classList.toggle('special-on', v));
  put('canPick', !!G.canPick, (v) => document.body.classList.toggle('can-pickup', v));
  put('wave', G.wave, (v) => { hud.wave.textContent = pad2(v); });
  put('score', G.score, (v) => { hud.score.textContent = v.toLocaleString(); });
  let left = G.toSpawn.length;
  for (const e of G.enemies) if (e.alive) left++;
  put('left', left, (v) => { hud.left.textContent = pad2(v); bump('#enemy-panel'); });
  if (G.tonuaRef) put('boss', Math.round((G.tonuaRef.hp / G.tonuaRef.maxHp) * 200) / 200, (v) => { hud.boss.style.transform = `scaleX(${Math.max(0, v)})`; });
  put('comboOn', p.comboTimer > 0, (v) => { if (!v) hud.combo.style.opacity = 0; });
}
/**
 * TOAKU's SUPER GALAXY MACHINEGUN IMPACT: its named gauge under his bars and the GALAXY button's ring (its own charge,
 * not MACHINEGUN IMPACT's), lit and pulsing once full. Shared by the horde and VS MODE's player HUD.
 */
function galaxyHud(p, put, H) {
  const f = p.ultChargeFrac;
  put('gxFill', Math.round(f * 200) / 200, (v) => { H.gxFill.style.transform = `scaleX(${v})`; });
  // (the ring in 5-degree steps: a conic-gradient ring is repainted whenever its --fill changes)
  put('gxRing', Math.round(f * 72) / 72, (v) => { H.gx.style.setProperty('--fill', v * 360 + 'deg'); });
  put('gxReady', f >= 1, (v) => { H.gx.classList.toggle('ready', v); H.gxWrap.classList.toggle('ready', v); });
}

/**
 * A fighter's portrait frame next to a health bar: his head portrait (rendered from his model at load),
 * or, until there is one, his emblem (an SVG symbol) or card portrait.
 */
function setEmblem(el, c) {
  const head = headshots[c.id];
  const img = el.querySelector('img'), use = el.querySelector('use');
  el.classList.toggle('portrait', !!head || !c.emblem);
  el.classList.toggle('head', !!head);
  if (head) img.src = head;
  else if (c.emblem) use.setAttribute('href', '#' + c.emblem);
  else img.src = portraits[c.id] || '';
}
/**
 * The PUNCH button and the GRAB button follow the player's weapon (CONFIG.weapons.<id>.hud): SWORD for
 * PUNCH and no GRAB while the greatsword is held; his own buttons again without it.
 */
function applyWeaponHud(p) {
  const c = rosterOf(p ? p.kind : G.charId) || rosterOf(G.charId) || ROSTER[0];
  const H = p && p.weapon && p.weapon.def.hud;
  const label = H && H.punch ? H.punch : 'PUNCH', icon = H && H.punchIcon ? H.punchIcon : 'i-punch';
  hud.punch.innerHTML = `<svg class="ic"><use href="#${icon}"></use></svg><span>${label}</span>`;
  document.body.classList.toggle('has-grab', !!c.buttons.grab && !(H && H.grab === false));
  document.body.classList.toggle('armed', !!(p && p.weapon));
  // the DODGE button: the weapon's hold (BLOCK) while it is held, his own dodge otherwise
  if (c.buttons.dodge) {
    const dl = H && H.dodge ? H.dodge : c.buttons.dodge, di = H && H.dodgeIcon ? H.dodgeIcon : c.buttons.dodgeIcon;
    hud.dodge.innerHTML = `<svg class="ic"><use href="#${di}"></use></svg><span>${dl}</span>`;
  }
  document.body.classList.toggle('blocking-hud', !!(H && H.dodge));
}
/** Per-fighter HUD: theme, name, portrait, energy label, button set (`f`: the fighter, for his weapon's buttons). */
function configureHud(c, f = null) {
  for (const k of Object.keys(shown)) delete shown[k]; // force a full refresh for the new fighter
  document.body.dataset.fighter = c.id;
  $('#pname').textContent = c.name;
  $('#meter-label').textContent = c.meterLabel;
  setEmblem($('#emblem'), c);
  const B = c.buttons;
  document.body.classList.toggle('has-kick', !!B.kick);
  document.body.classList.toggle('has-grab', !!B.grab);
  document.body.classList.toggle('has-dodge', !!B.dodge);     // its own DODGE button (the JUMP slot when he cannot jump)
  document.body.classList.toggle('has-overflow', !!B.overflow); // TOAKU: ENERGY OVERFLOW
  document.body.classList.toggle('has-galaxy', !!B.galaxy);     // TOAKU: SUPER GALAXY MACHINEGUN IMPACT
  document.body.classList.toggle('no-special', !B.special);
  document.body.classList.toggle('no-jump', !B.jump);         // DREADNOUGHT: a grounded heavyweight
  document.body.classList.toggle('has-charge', !!cfg[c.id].uppercut); // hold PUNCH to charge
  document.body.classList.remove('raging', 'overflowing');
  hud.meter.classList.remove('raging', 'overflowing', 'ready'); hud.sp.classList.remove('raging');
  hud.of.classList.remove('ready', 'active');
  hud.gx.classList.remove('ready'); hud.gxWrap.classList.remove('ready');
  if (B.galaxy) { hud.gx.innerHTML = `<svg class="ic"><use href="#${B.galaxyIcon}"></use></svg><span>${B.galaxy}</span>`; $('#galaxy-label').textContent = B.galaxyLabel || B.galaxy; }
  if (B.overflow) hud.of.innerHTML = `<svg class="ic"><use href="#${B.overflowIcon}"></use></svg><span>${B.overflow}</span>`;
  if (B.jump) $('#btn-jump').innerHTML = `<svg class="ic"><use href="#${B.jumpIcon}"></use></svg><span>${B.jump}</span>`;
  if (B.special) $('#btn-special').innerHTML = `<svg class="ic"><use href="#${B.specialIcon}"></use></svg><span>${B.special}</span>`;
  if (B.dodge) $('#btn-dodge').innerHTML = `<svg class="ic"><use href="#${B.dodgeIcon}"></use></svg><span>${B.dodge}</span>`;
  hud.punch.classList.remove('charging', 'charged');
  applyWeaponHud(f);
}

// ---------- flow ----------
function clearWorld() {
  ultimates.abort('clear');
  releaseUltimates();
  G.camBlend = null; G.ultLock = null; G.ultResult = null;
  for (const e of G.enemies) { scene.remove(e.root); e.dispose(); }
  G.enemies = [];
  if (G.player) { scene.remove(G.player.root); if (G.player.dispose) G.player.dispose(); }
  G.player = null;
  fx.clear();
  fire.clear();
  elements.clear();
  if (bossFx) bossFx.clear();
  encounter = null; G.bossRef = null;
  if (G.pickup) { G.pickup.remove(); G.pickup = null; }
  G.weaponEvent = null; G.pickupScene = null; G.bossPending = false; G.manifested = false; G.canPick = false;
  document.body.classList.remove('can-pickup', 'armed');
  resetBossUi();
  $('#frost').classList.remove('on');
  document.body.classList.remove('raging', 'overflowing');
  lockOn.release();
  reticle.update(null, 0);
}
/**
 * Start a fight: fighter `id` on map `mapId` (default: his home map). Spawns him on the map's start
 * spot; the map brings its collision and navigation, the waves start after a short break.
 */
function newGame(id = G.charId, mapId, at = null) {
  if (!assetsReady) return;
  const c = rosterOf(id);
  if (!c || !available(c)) return;
  const mid = maps[mapId] ? mapId : c.map;
  clearWorld();
  G.charId = id;
  G.mapId = mid;
  G.introSeen.clear(); // a new visit to the menus after this fight plays them again
  setMap(mid);
  hideShowcases();
  const p = createFighter(id);
  const s = at || G.map.start;   // (`at`: the open world's saved place - { x, z, facing, y? })
  if (!G.map.openWorld) releaseWorlds();
  if (G.map.prepare) G.map.prepare(s.x, s.z, s.y); // an open world builds what is seen from there before the first frame
  p.pos.set(s.x, G.map.groundHeight(s.x, s.z, s.y), s.z);
  p.groundY = p.pos.y;
  p.facing = s.facing;
  G.player = p;
  scene.add(p.root);
  p.sync();
  ultimates.setHost(hordeHost);
  warmUltimates([p]); // INFERNO SLAM's effects, aura, columns and space scene ready before the fight starts
  G.wave = 0; G.score = 0; G.kills = 0; G.bestCombo = 0;
  G.view = null; G.camLock = false; // test-harness switches never leak into a new game
  // the open world: no waves, no score; its own HUD (where he is, the map)
  G.openWorld = !!G.map.openWorld;
  G.noWaves = G.openWorld;
  G.respawnT = 0; G.lostT = 0; G.saveT = cfg.matanui.journey.saveEvery;
  document.body.classList.toggle('open-world', G.openWorld);
  // the island's traversal and its two HUDs: exploring until a fight starts (traversal/modeSwitch.js)
  if (G.openWorld) attachTraversal(p);
  modeSwitch.reset(p);
  $('#heat').style.opacity = 0;
  placeWatch.reset();
  lockOn.release(); G.lockW = 0; G.lockPull = 1; G.lockLook = 0; G.lockFor = null; G.lockOff = 0;
  G.camYaw = G.camYawTarget = s.facing + Math.PI;
  G.camLift = 0; G.camPitch = G.camPitchTarget = 0; G.camHold = 0;
  G.camArm = -1;
  const cm = p.cfg.camera || NO_CAM;
  camera.position.set(p.pos.x + Math.sin(G.camYaw) * cfg.camera.distance * cm.distance, p.pos.y + cfg.camera.height * cm.height, p.pos.z + Math.cos(G.camYaw) * cfg.camera.distance * cm.distance);
  G.gameCam.copy(camera.position);
  G.bossZoom = 0;
  G.tonuaRef = null;
  G.breakT = 1.2; G.waveActive = false;
  hpLag = 1;
  configureHud(c, p);
  setExploreHud(G.openWorld);
  $('#bossbar').classList.remove('show');
  G.mode = 'playing';
  setScreen(null);
}
function setScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id);
  document.body.classList.toggle('in-game', id === null);
}
function showGameOver() {
  G.mode = 'over';
  $('#over-stats').innerHTML = [['WAVE', pad2(G.wave)], ['ROBOTS SCRAPPED', G.kills], ['BEST COMBO', G.bestCombo], ['SCORE', G.score.toLocaleString()]].map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
  let best = 0;
  const key = `toaku.best.${G.charId}`;
  try { best = Math.max(Number(localStorage.getItem(key) || 0), G.score); localStorage.setItem(key, best); } catch (_) { /* storage unavailable */ }
  $('#over-best').textContent = `PERSONAL BEST ${best.toLocaleString()}`;
  setScreen('over');
}
function pause(on) {
  if (G.mode === 'vs') { $('#btn-bench').hidden = true; vsMode.pause(on); return; }
  if (G.mode !== 'playing' && G.mode !== 'paused') return;
  if (on) saveJourney();
  $('#btn-bench').hidden = false;   // (the island's route, or the arena's A/B in the horde)
  styleLabel();
  G.mode = on ? 'paused' : 'playing';
  setScreen(on ? 'pause' : null);
}
function toTitle() {
  if (vsMode && vsMode.active) vsMode.exit();
  if (worldMap.isOpen) worldMap.close();
  saveJourney();
  G.openWorld = false; G.worldPick = false;
  document.body.classList.remove('open-world');
  setExploreHud(false);
  $('#heat').style.opacity = 0;
  clearWorld();
  endIntroUi();
  G.mode = 'title';
  G.introSeen.clear();
  document.body.dataset.fighter = 'menu'; // the main menu has its own neutral (cyan) theme
  setScreen('title');
  showShowcase(G.charId);
}
window.__pauseGame = () => pause(true);
/** Android back: one step back through the menus; in a fight, pause. */
window.__backPressed = () => {
  if (G.mode === 'vs') return vsMode.back();
  if (G.mode === 'loading') return true; // the island is being loaded: nothing to go back to yet
  if (G.mode === 'select') { toTitle(); return true; }
  if (G.mode === 'intro') { skipIntro(); return true; }
  if (G.mode === 'location') { showSelect(); return true; }
  pause(G.mode === 'playing');
  return true;
};

// ---------- the horde's host for cinematic ultimates (src/js/ultimate/ultimateSystem.js) ----------
/**
 * What the framework drives in the horde: the player and the enemies; the player's ultimate plays on (his own
 * update, no input) while the enemies, their projectiles, the waves, the boss encounter and every timer stand
 * still - they are simply not stepped. Damage and the guaranteed defeat go through the horde's own rules.
 */
const hordeHost = {
  kind: 'horde',
  get camera() { return camera; },
  characters: () => [G.player, ...G.enemies].filter((f) => f && !f.removed),
  opponentsOf: (f) => (f === G.player ? G.enemies.filter((e) => !e.removed) : [G.player].filter(Boolean)),
  world: () => world,
  updateCharacter(f, dt) { if (f === G.player) f.update(dt, idleInput, G.camYaw, world); else f.update(dt, world); },
  animateOnly: ultAnimateOnly,
  updateEnvironment(sdt) { G.map.update(sdt, G.player ? G.player.pos : camPos); fx.update(sdt); fire.update(sdt); },
  suspend(on, spec, c, o = {}) {
    ultKit.suspend(on, spec, o);
    if (on) { G.ultLock = lockOn.target; reticle.update(null, 0); return; }
    // the lock comes back on its target if it is still there (released otherwise)
    if (!G.ultLock || !G.ultLock.alive || G.ultLock.removed) lockOn.release();
    G.ultLock = null;
  },
  damage(a, t, amount, ev = {}) {
    if (a === G.player) {
      const was = t.alive;
      const dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1;
      // (the cinematic gives every blow its own hit-stop, shake, sound and sparks, and they feed no meter)
      const dealt = world.hitEnemy(t, amount, dx / l, dz / l, ev.knock ?? 0, ev.lift ?? 0, ev.stun ?? 0.6, true, { ownFeedback: true, ownSparks: ev.feedback === 'own', noCredit: true });
      return { dealt: dealt ?? amount, killed: was && !t.alive };
    }
    if (t === G.player && t.takeHit) { t.takeHit(amount, a.pos.x, a.pos.z, world); return { dealt: amount, killed: !t.alive }; }
    return { dealt: 0, killed: false };
  },
  /**
   * Sent flying on the way out of a cinematic (a `free` event's launch), by each body's own system: a robot still
   * standing is launched, one already dying flies off in its death; a boss (too heavy to knock back) is thrown into
   * his fall all the same, shorter.
   */
  launch(a, t, L) {
    const dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1;
    if (t.alive && !t.boss && t.receiveHit) { t.receiveHit(0, dx / l, dz / l, L.speed, L.lift, 0.8, world); return; }
    const km = t.boss ? 0.45 : t.knockMul || 1;
    if (t.vel) { t.vel.set((dx / l) * L.speed * km, L.lift * km, (dz / l) * L.speed * km); t.onGround = false; t.pos.y += 0.05; }
  },
  /** The guaranteed defeat: through the horde's own kill (score, kills), whatever a boss's per-hit cap says. */
  defeat(a, t) {
    if (!t || !t.alive) return false;
    world.hitEnemy(t, 99999, 0, 0, 0, 0, 1, true);
    if (t.alive) { t.hp = 0; t.alive = false; if (t.setState) t.setState('dead'); onKill(t); }
    return true;
  },
  endMatch(r) { G.ultResult = r; },
  /** The special result: the run is won. Its screen, with the horde's own way on. */
  present(r, pres) {
    G.mode = 'over';
    let best = 0;
    const key = `toaku.best.${G.charId}`;
    try { best = Math.max(Number(localStorage.getItem(key) || 0), G.score); localStorage.setItem(key, best); } catch (_) { /* storage unavailable */ }
    setScreen('ult-victory');
    if (pres) pres.show({
      options: [{ label: 'FIGHT AGAIN', fn: () => newGame(G.charId, G.mapId), primary: true }, { label: 'CHANGE FIGHTER', fn: showSelect }, { label: 'MAIN MENU', fn: toTitle }],
      detailText: `WAVE ${pad2(G.wave)} · ${G.kills} ROBOT${G.kills === 1 ? '' : 'S'} SCRAPPED · SCORE ${G.score.toLocaleString()}`,
    });
  },
  restore(c) { G.camBlend = ultKit.blendFrom(c); },
  overlay: (k, p, c) => ultKit.overlay(k, p, c),
  env: (k, p) => ultKit.env(k, p),
  sound: (n, p) => ultKit.sound(n, p),
  tick: (dt) => ultKit.tick(dt),
  react: (f, kind, ev, hit) => ultReact(f, kind, hit),
  aura: (f, ev) => ultKit.aura(f, ev),
  arena: () => arenaBounds(G.map),
  floor: (x, z) => G.map.cameraFloor(x, z),
  /** Under the ground a cinematic's camera stays in its subject's cave (the island: matanui.js confineCamera). */
  confine: (pos, look) => { if (G.map && G.map.confineCamera) G.map.confineCamera(pos, look); },
  get reach() { return G.map && G.map.cameraReach ? (px, pz, yaw, maxD) => G.map.cameraReach(px, pz, yaw, maxD) : undefined; },
  obstacles: () => (G.map && G.map.cameraObstacles ? G.map.cameraObstacles() : []),
  groundHeight: (x, z) => G.map.groundHeight(x, z),
  /** The map's collision (a stand-off checks a run-up is open: walls, ruins, terrace ledges). */
  resolve: (px, pz, nx, nz, r, y) => G.map.resolve(px, pz, nx, nz, r, y, G.map.groundHeight(px, pz)),
  boneOf: ultBoneOf,
  weaponOf: ultWeaponOf,
  /** Only during play, and never over another scripted sequence (a boss's entrance, the sword's events). */
  busy: () => G.mode !== 'playing' || world.cinematic(),
};

// ---------- character select ----------
const portraits = {}; // fighter id -> the select cards' head-and-shoulders portrait (data URL)
const headshots = {}; // fighter id -> the HUD's transparent head-and-mask portrait (data URL)
function buildSelect() {
  const row = $('#sel-cards');
  row.innerHTML = '';
  ROSTER.forEach((c, i) => {
    const card = document.createElement('button');
    card.className = 'card' + (c.locked ? ' locked' : '') + (!c.locked && !available(c) ? ' locked broken' : '');
    card.dataset.i = i;
    card.innerHTML = c.locked
      ? '<div class="pic"><span>?</span></div><div class="cname">COMING SOON</div>'
      : `<div class="pic" style="--c:${c.color}">${portraits[c.id] ? `<img alt="" src="${portraits[c.id]}">` : ''}</div><div class="cname${c.name.length > 10 ? ' long' : ''}">${c.name}</div>`;
    card.addEventListener('click', (e) => {
      e.preventDefault();
      audio.unlock();
      if (c.locked || !available(c)) { card.classList.remove('nope'); void card.offsetWidth; card.classList.add('nope'); return; }
      if (G.sel === i) { confirmFighter(c.id); return; } // tapping the selected card again picks him
      select(i);
    });
    row.appendChild(card);
  });
  select(Math.max(0, ROSTER.findIndex((c) => c.id === G.charId)));
}
function select(i) {
  const c = ROSTER[i];
  if (!c || c.locked) return;
  G.sel = i;
  G.charId = c.id;
  document.querySelectorAll('#sel-cards .card').forEach((el, k) => el.classList.toggle('on', k === i));
  document.body.dataset.fighter = c.id; // the whole screen takes the fighter's colours
  $('#sel-name').textContent = c.name;
  $('#sel-name').classList.toggle('long', c.name.length > 10);
  $('#sel-title').textContent = c.title || '';
  const plate = $('.sel-plate');
  plate.style.animation = 'none'; void plate.offsetWidth; plate.style.animation = '';
  const stats = fighterStats(c, cfg[c.id]);
  $('#sel-stats').innerHTML = stats.map((st) => `<span class="stat-l">${st.label}</span><span class="stat-bar${st.max ? ' max' : ''}"><i></i></span><span class="stat-v${st.max ? ' max' : ''}">${st.value}</span>`).join('');
  // bars grow from empty each time a fighter is picked
  const bars = [...document.querySelectorAll('#sel-stats .stat-bar i')];
  void $('#sel-stats').offsetWidth;
  bars.forEach((b, k) => { b.style.transitionDelay = `${k * 0.06}s`; b.style.transform = `scaleX(${stats[k].fill})`; });
  $('#sel-moves').innerHTML = c.moves.map((m) => `<li>${m}</li>`).join('');
  $('#sel-special').innerHTML = `SPECIAL <b>${c.special}</b>`;
  $('#sel-arena').innerHTML = `HOME <b>${maps[c.map] ? maps[c.map].name : ''}</b>`; // fights anywhere: SELECT LOCATION
  showShowcase(c.id);
  seatOnThrone();
  titleT = 0;
}
function showSelect() {
  if (!assetsReady) return;
  if (G.player) clearWorld(); // coming from game over: clear the arena for the showcase
  endIntroUi();
  G.mode = 'select';
  setScreen('select');
  select(G.sel);
}

// ---------- character selection cinematics (src/js/selectCinematic.js) ----------
// Every fighter confirmed on the character select plays his cinematic once per visit to the menus: his own
// (CONFIG.<id>.cinematic: Dreadnought rises from his throne, Toaku charges ENERGY OVERFLOW and unleashes
// MACHINEGUN IMPACT) or the default push-in. It plays on his showcase spot of its map; tap / Enter / Esc /
// back skips it; then the location menu.
let intro = null;         // the SelectCinematic playing (G.mode === 'intro')
let introMap = null;      // the map it plays on
let introFighter = null;  // the showcase fighter in it
let introDone = null;     // what follows it (null: the location menu)
/** The fighter's cinematic definition: his own, or the default sequence sized to him. */
function cinematicOf(c, f) {
  return (cfg[c.id] && cfg[c.id].cinematic) || defaultCinematic(f ? f.height : 3);
}
/**
 * The world a cinematic's fighter plays in: the menus' world (no enemies: nothing to hit, no damage) with
 * the game's sound, and the shakes his moves ask for passed to the cinematic camera (subdued).
 */
function cineWorld(map) {
  return { ...menuWorld(map), audio, enemies: [], shake: (a) => { if (intro) intro.addShake(a); }, hitStop() {}, hitEnemy() { G.cineHits = (G.cineHits || 0) + 1; } };
}
/** Tint a map's lights toward `color` by k (0 = their own colours, restored exactly). */
function tintLights(map) {
  const lights = [];
  if (map.group) map.group.traverse((o) => { if (o.isHemisphereLight || o.isDirectionalLight) lights.push(o); });
  for (const l of lights) if (!l.userData.base) l.userData.base = l.color.clone();
  const tint = new THREE.Color();
  return (color, k) => {
    tint.set(color);
    for (const l of lights) l.color.copy(l.userData.base).lerp(tint, (l.isHemisphereLight ? 1 : 0.5) * Math.max(0, Math.min(1, k)));
  };
}
/** On the select screen DREADNOUGHT waits on his throne until his cinematic has played on this visit. */
function seatOnThrone() {
  const f = showcases.dreadnought;
  if (!f || G.charId !== 'dreadnought') return;
  const seated = f.state === 'standup' && f.standHold > 0;
  const rise = cfg.dreadnought.cinematic.start;
  if (!G.introSeen.has('dreadnought') && !seated) f.playStandUp(rise.from, rise.to, Infinity, rise.speed);
  else if (G.introSeen.has('dreadnought') && f.state === 'standup') f.finishStandUp();
}
/** SELECT on the character select: the fighter's cinematic (once per visit to the menus), then the locations. */
function confirmFighter(id) {
  const c = rosterOf(id);
  if (!assetsReady || !c || !available(c) || G.mode !== 'select') return;
  G.charId = id;
  // chosen for MATA NUI: his cinematic, then the island (no location to pick)
  const then = G.worldPick ? () => enterWorld(id) : null;
  if (!G.introSeen.has(id) && showcases[id]) { G.introSeen.add(id); startIntro(c, then ? { onEnd: then } : {}); }
  else if (then) then();
  else showLocations();
}
/**
 * A fighter's cinematic on request (VS MODE: Dreadnought's throne after the weapon choice; `variant`: the
 * weapon standing beside him from the start, lifted onto his shoulder once he stands — his cinematic's own
 * `weaponAt`, else near its end), then
 * `done()`. The showcase fighter is left as the menus had him (unarmed).
 */
function playCinematic(id, opts, done) {
  const c = rosterOf(id), f = showcases[id];
  if (!c || !f || !assetsReady) { done(); return false; }
  let def = cinematicOf(c, f);
  if (opts && opts.variant && cfg.weapons[opts.variant] && f.equipWeapon) {
    const w = createWeapon(opts.variant);
    if (w) { f.cineWeapon = w; def = { ...def, sequence: [...(def.sequence || []), { at: 0, move: 'plantWeapon' }, { at: def.weaponAt ?? Math.max(0, def.duration - 1.15), move: 'liftWeapon' }] }; }
  }
  startIntro(c, { def, onEnd: () => { if (f.weapon) f.unequipWeapon().dispose(); if (f.cineWeapon) { f.cineWeapon.dispose(); f.cineWeapon = null; } done(); } });
  return true;
}
function startIntro(c, opts = {}) {
  const f = showcases[c.id];
  const def = opts.def || cinematicOf(c, f);
  const mapId = maps[def.map] ? def.map : maps[c.map] ? c.map : G.showMap;
  const map = maps[mapId], sc = map.showcase;
  showShowcase(c.id, mapId);
  if (showTonua) showTonua.root.visible = false; // his moment: nobody else on the spot
  G.mode = 'intro';
  introFighter = f;
  introDone = opts.onEnd || null;
  G.cineHits = 0;
  $('#it-name').textContent = c.name;
  $('#it-title').textContent = c.title || '';
  $('#intro').dataset.fighter = c.id; // the name card in his colours
  setScreen('intro');
  document.body.classList.add('cine'); // letterbox
  introMap = map;
  intro = new SelectCinematic(def, {
    fighter: f, stage: { x: sc.x, y: map.groundHeight(sc.x, sc.z), z: sc.z, facing: sc.facing },
    world: cineWorld(map),
    ui: { title: (on) => $('#intro-title').classList.toggle('show', on) },
    fx, audio, light: tintLights(map),
  });
  applyShot(intro.start());
}
function stepIntro(dt) {
  const f = introFighter, map = introMap;
  holdOnSpot(f, map, dt, idleInput, intro.d.world);
  applyShot(intro.update(dt));
  map.update(dt, f.pos);
  fx.update(dt);
  if (intro.done) endIntro();
}
/** Tap / Enter / Escape / back during a cinematic: his final pose at once, the cut hidden by a fade. */
function skipIntro() {
  if (G.mode !== 'intro' || !intro || !intro.skippable) return;
  applyShot(intro.skip());
  const cut = $('#cut');
  cut.classList.remove('go'); void cut.offsetWidth; cut.classList.add('go');
  endIntro();
}
function endIntro() {
  G.camFrom = { pos: camera.position.clone(), look: menuLook.clone(), t: 0 };
  const done = introDone;
  introDone = null;
  endIntroUi();
  if (done) done(); else showLocations();
}
/** Whatever ends a cinematic: nothing of it is left (fighter, effects' owner, light, aura, name card). */
function endIntroUi() {
  if (intro) intro.end();
  intro = null;
  introMap = null;
  introFighter = null;
  document.body.classList.remove('cine');
  $('#intro-title').classList.remove('show');
}
/** Point the camera at a scripted shot ({pos, look}, world space). */
function applyShot(shot) {
  camera.position.set(shot.pos.x, shot.pos.y, shot.pos.z);
  menuLook.set(shot.look.x, shot.look.y, shot.look.z);
  camera.lookAt(menuLook);
}

// ---------- SELECT LOCATION ----------
let locs = [];             // the selectable locations (maps that loaded), menu order
const locPreviews = {};    // location id -> preview image (data URL, rendered at start-up)
/** The cards of the location menu (built once the maps are in). */
function buildLocations() {
  locs = availableLocations(LOCATIONS, (m) => !!maps[m]);
  const row = $('#loc-chips');
  row.innerHTML = '';
  locs.forEach((l, i) => {
    const chip = document.createElement('button');
    chip.className = 'loc-chip';
    chip.innerHTML = `<i style="background-image:url(${locPreviews[l.id] || ''})"></i><span>${l.name}</span>`;
    chip.addEventListener('click', (e) => {
      e.preventDefault(); audio.unlock();
      if (G.locSel === i) fightAt(i); else focusLocation(i);
    });
    row.appendChild(chip);
  });
  document.body.classList.toggle('one-location', locs.length < 2);
}
function showLocations() {
  if (!assetsReady || !locs.length) { newGame(G.charId); return; }
  const f = showcases[G.charId];
  if (f && f.state === 'standup') f.finishStandUp(); // standing from here on
  G.mode = 'location';
  document.body.dataset.fighter = G.charId;
  setScreen('location');
  focusLocation(defaultLocation(locs)); // opens on the featured arena (where an intro ends, too)
}
/** Focus location card i: the big card shows it, the fighter is shown standing in it behind the menu. */
function focusLocation(i) {
  const l = locs[i];
  if (!l) return;
  G.locSel = i;
  document.querySelectorAll('#loc-chips .loc-chip').forEach((el, k) => el.classList.toggle('on', k === i));
  $('#loc-img').src = locPreviews[l.id] || '';
  $('#loc-tag').textContent = l.tag;
  $('#loc-name').textContent = l.name;
  $('#loc-blurb').textContent = l.blurb;
  const card = $('#loc-card');
  card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
  // another map behind the menu: a cut (an intro's camera only eases into the menu on its own map)
  if (G.showMap !== l.map) { showShowcase(G.charId, l.map); G.camFrom = null; titleT = 0; }
}
/** FIGHT: into the focused location. */
function fightAt(i) {
  if (G.mode !== 'location' || !locs[i]) return;
  newGame(G.charId, locs[i].map);
}

/** Pre-render a 16:9 preview image of every location for its card (empty arena, no fighters). */
function renderLocationPreviews() {
  const w = 480, h = 270;
  const cam = new THREE.PerspectiveCamera(50, w / h, 0.5, 1400);
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const ctx = out.getContext('2d');
  const start = G.map.id;
  const shown = [...Object.values(showcases).map((f) => f.root), showTonua && showTonua.root, throne].filter(Boolean);
  const vis = shown.map((o) => o.visible);
  for (const o of shown) o.visible = false;
  const pr = renderer.getPixelRatio();
  const cw = renderer.domElement.width, ch = renderer.domElement.height;
  const vw = Math.min(cw, Math.floor(ch * w / h)), vh = Math.floor(vw * h / w);
  for (const l of LOCATIONS) {
    const map = maps[l.map];
    if (!map) continue;
    setMap(l.map);
    map.update(0, { x: 0, y: 0, z: 0 });
    cam.position.set(...l.preview.pos);
    cam.lookAt(...l.preview.look);
    renderer.setViewport(0, 0, vw / pr, vh / pr);
    renderer.render(scene, cam);
    ctx.drawImage(renderer.domElement, 0, ch - vh, vw, vh, 0, 0, w, h);
    locPreviews[l.id] = out.toDataURL('image/jpeg', 0.86);
  }
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
  shown.forEach((o, k) => { o.visible = vis[k]; });
  setMap(start);
}

/**
 * Render every roster fighter's portraits once, from his own model (src/js/portraits.js): the select
 * cards' head and shoulders, and the HUD's transparent head and mask. A new roster entry gets both.
 */
function renderPortraits() {
  const studio = new PortraitStudio(renderer);
  // posed on flat ground at the origin (the terrace map's centre is the 15 m top terrace)
  const flat = { ...maps.desert, groundHeight: () => 0, resolve: (px, pz, nx, nz) => [nx, nz], sameLevel: () => true, snapDown: 0.3 };
  for (const c of ROSTER) {
    if (c.locked || !available(c)) continue;
    const f = createFighter(c.id);
    f.facing = 0.35;
    for (let k = 0; k < 3; k++) f.update(1 / 60, { moveX: 0, moveY: 0, camDX: 0 }, 0, { ...world, map: flat, enemies: [] });
    f.sync();
    f.root.updateMatrixWorld(true);
    portraits[c.id] = studio.card(f, cardBackdrop(c), c.portrait && c.portrait.cardY);
    headshots[c.id] = studio.head(f, c.portrait && c.portrait.head);
    if (f.dispose) f.dispose(); // the portrait model is thrown away
  }
  G.portraitDebug = { cards: portraits, heads: headshots };
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
}

// ---------- title / select showcase ----------
const silentAudio = new Proxy({}, { get: () => () => {} });
const showcases = {};
let showTonua = null;
function setupShowcases() {
  for (const c of ROSTER) {
    if (!available(c)) continue;
    const f = createFighter(c.id);
    const sc = maps[c.map].showcase;
    f.pos.set(sc.x, maps[c.map].groundHeight(sc.x, sc.z), sc.z);
    f.facing = sc.facing;
    f.root.visible = false;
    scene.add(f.root);
    showcases[c.id] = f;
  }
  showTonua = new Tonua(cfg.tonua);
  showTonua.state = 'taunt';
  scene.add(showTonua.root);
  showShowcase(G.charId);
}
/**
 * Show fighter `id` on the menu spot of map `mapId` (default: his home map). On his home map a Tonua
 * spars with him where the map has a spot for one; DREADNOUGHT's throne stands on the arena's spot.
 */
function showShowcase(id, mapId) {
  const c = rosterOf(id);
  const mid = mapId || (c && c.map);
  const map = maps[mid];
  if (!c || !map) return;
  setMap(mid);
  G.showMap = mid;
  for (const [k, f] of Object.entries(showcases)) f.root.visible = k === id;
  const f = showcases[id];
  if (f) {
    const sc = map.showcase;
    f.pos.set(sc.x, map.groundHeight(sc.x, sc.z), sc.z);
    f.groundY = f.pos.y;
    f.vel.set(0, 0, 0);
    f.facing = sc.facing;
    f.sync();
  }
  const t = mid === c.map && map.showcase.tonua;
  if (showTonua) {
    showTonua.root.visible = !!t;
    if (t) { showTonua.pos.set(t.x, map.groundHeight(t.x, t.z), t.z); showTonua.facing = t.facing; }
  }
  if (throne) throne.visible = id === 'dreadnought' && mid === 'glatorian';
}
function hideShowcases() {
  for (const f of Object.values(showcases)) f.root.visible = false;
  if (showTonua) showTonua.root.visible = false;
  if (throne) throne.visible = false;
}

const tap = (sel, fn) => {
  const el = $(sel);
  el.addEventListener('click', (e) => { e.preventDefault(); audio.unlock(); fn(); });
};
tap('#btn-start', () => { G.worldPick = false; showSelect(); });
tap('#btn-world', () => { if (assetsReady) { G.worldPick = true; showSelect(); } });
tap('#btn-go', () => confirmFighter(ROSTER[G.sel].id));
tap('#btn-back', toTitle);
tap('#intro', skipIntro);
tap('#loc-back', showSelect);
tap('#btn-fight', () => fightAt(G.locSel));
tap('#loc-prev', () => focusLocation(stepLocation(locs, G.locSel, -1)));
tap('#loc-next', () => focusLocation(stepLocation(locs, G.locSel, 1)));
tap('#sel-prev', () => select(nextSelectable(ROSTER.map((c) => ({ locked: !available(c) })), G.sel, -1)));
tap('#sel-next', () => select(nextSelectable(ROSTER.map((c) => ({ locked: !available(c) })), G.sel, 1)));
tap('#btn-retry', () => newGame(G.charId, G.mapId)); // same fighter, same arena
tap('#btn-change', showSelect);
tap('#btn-pause', () => pause(true));
tap('#btn-resume', () => pause(false));
tap('#btn-quit', toTitle);
tap('#btn-mute', () => { $('#btn-mute').textContent = audio.toggleMute() ? 'SOUND: OFF' : 'SOUND: ON'; });
// the developer performance overlay (perfOverlay.js): the pause menu's PERF, or F3; remembered
// (its lines after the frame times: the performance manager's mode, ladder and heat, the GPU's time where the browser
// measures it, what bounds the frame, the island's quality; perf/, CONFIG.perf)
// memory, for the overlay and the benchmark: what three holds on the GPU (geometries, textures) and the JS heap where
// the browser reports it (Chrome and Android's WebView: performance.memory)
function memLine() {
  const m = renderer.info.memory, pm_ = performance.memory;
  return `mem geo ${m.geometries} tex ${m.textures}${pm_ ? `  heap ${Math.round(pm_.usedJSHeapSize / 1048576)}/${Math.round(pm_.jsHeapSizeLimit / 1048576)} MB` : ''}`;
}
const perf = createPerfOverlay({
  store: journeyStore(), renderer, frames: cfg.perf.frames, stallMs: cfg.perf.stallMs,
  lines: (r) => {
    const th = pm.thermal, m = cfg.perf.modes, eff = pm.effectiveMode;
    const rungs = RUNGS.slice(0, pm.ladder.level).join(' ');
    return [
      `${m[pm.mode].label}${eff !== pm.mode ? ` > ${m[eff].label}` : ''}${pm.benchmark ? ' BENCH' : ''}${pm.drop.on ? ' LOCKED' : ''}  ${pm.fps.toFixed(0)} of ${pm.pacer.refreshRate.toFixed(0)} Hz`,
      `ladder ${pm.ladder.level}/${RUNGS.length}${rungs ? ` ${rungs}` : ''}`,
      device.available ? `heat ${device.thermalName(th.status)}${th.headroom >= 0 ? ` headroom ${th.headroom.toFixed(2)}` : ''}${th.temp >= 0 ? ` ${th.temp.toFixed(1)}C` : ''}${th.cap ? ` cap ${pm.fps.toFixed(0)}` : ''}` : '',
      `${gpuTimer.available ? `GPU ${gpuTimer.last.toFixed(1)} ms` : 'GPU timer n/a'}  bound ${boundBy(r, pm.pacer.interval)}`
        + (G.map && G.map.quality ? `  Q ${Math.round(G.map.quality.q * 100)}%` : ''),
      `${gpuName}  class ${DEVICE.name}`,
      memLine(),
    ];
  },
});
const perfLabel = () => { $('#btn-perf').textContent = perf.on ? 'PERF: ON' : 'PERF: OFF'; };
tap('#btn-perf', () => { perf.toggle(); perfLabel(); });
perfLabel();
// the developer collision view (world/collisionView.js): the pause menu's COLLISION, or F4; off at every start
const colView = createCollisionView({ scene, cfg: cfg.matanui.collisionView });
const colLabel = () => { $('#btn-col').textContent = colView.on ? 'COLLISION: ON' : 'COLLISION: OFF'; };
tap('#btn-col', () => { colView.toggle(); colLabel(); });
colLabel();
// the developer's clock on the island (daynight.js; CONFIG.matanui.daynight.dev): F7 / Shift+F7 an hour on or back,
// F8 stops or runs the clock, F9 runs it at its speeds in turn; the pause menu's TIME moves it on three hours
const islandDay = () => (maps.matanui && maps.matanui.day) || null;
const timeLabel = () => { const d = islandDay(); $('#btn-time').textContent = d ? `TIME: ${d.clock()}${d.paused ? ' II' : ''}` : 'TIME: -'; };
/** A developer's key for the island's clock (nothing before the island has been loaded). */
function timeKey(code, back) {
  const d = islandDay(), D = cfg.matanui.daynight.dev;
  if (!d) return;
  if (code === 'F7') d.shift(back ? -D.step : D.step);
  else if (code === 'F8') d.pause();
  else { const i = D.speeds.indexOf(d.state.speed); d.hurry(D.speeds[(i + 1) % D.speeds.length]); }
  timeLabel();
  banner(`${d.clock()}${d.paused ? ' - TIME STOPPED' : d.state.speed !== 1 ? ` - TIME x${d.state.speed}` : ''}`, 'place');
}
tap('#btn-time', () => { const d = islandDay(); if (d) d.shift(3); timeLabel(); });
timeLabel();

// ---------- the island's map (src/js/world/worldMap.js): the game holds still while it is open ----------
const worldMap = createWorldMap({ root: $('#world-map'), cfg: cfg.matanui.map });
/** The chart as an image: decoded the first time the map is opened, kept after. */
function chartImage() {
  if (worldChart instanceof Uint8Array) worldChart = createImageBitmap(new Blob([worldChart], { type: 'image/webp' })).catch(() => null);
  return Promise.resolve(worldChart);
}
/** Open the map on the player: at once with its names, the chart under them as soon as it is decoded. */
async function openMap() {
  if (!G.openWorld || G.mode !== 'playing' || ultimates.running || !G.map.world.meta.chart) return;
  saveJourney();
  G.mode = 'paused';
  setScreen('world-map');
  const p = G.player, c = rosterOf(G.charId);
  const o = {
    meta: G.map.world.meta, chart: null, onClose: closeMap,
    player: () => ({ x: p.pos.x, z: p.pos.z, facing: p.facing, name: c ? c.name : '', under: !!G.map.ground.caveAt(p.pos.x, p.pos.z, p.pos.y) }),
    dev: travDebug.on ? mapDevLayer() : null,
  };
  worldMap.open(o);
  const img = await chartImage();
  if (worldMap.isOpen) worldMap.setChart(img);
}
/**
 * The map's developer layer (worldMap.js; while the traversal debug view is on): the island's surveyed natural climbs
 * and obstacles (traverse.json, its route list) and the island's ladders, and GO THERE - the map closes and the player
 * is put at the climb's foot, before the obstacle, at the ladder's foot (__game.trav.teleport; a ladder as its spot does).
 */
function mapDevLayer() {
  const map = G.map, R = map && map.traversal ? map.traversal.routes : null;
  const ladders = (R ? R.ladders : []).map((l) => ({
    id: l.id, x: l.foot.x, z: l.foot.z, h: l.top.y - l.foot.y, top: l.exit || l.top,
    region: map.whereIs(l.foot.x, l.foot.z).id || '', under: !!map.ground.caveAt(l.foot.x, l.foot.z, l.foot.y + 0.5),
  }));
  return {
    marks: devMarks(window.__game.trav.routeList(), ladders),
    go(m) {
      closeMap();
      if (m.kind !== 'ladder') return window.__game.trav.teleport(m.id);
      const l = R && R.ladders.find((q) => q.id === m.id);
      return !!l && window.__game.travel({ x: l.foot.x - l.fx * 1.5, z: l.foot.z - l.fz * 1.5, y: l.foot.y + 1, facing: l.facing });
    },
  };
}
function closeMap() {
  if (!worldMap.isOpen) return;
  worldMap.close();
  G.mode = 'playing';
  setScreen(null);
}
tap('#btn-map', openMap);
document.addEventListener('touchstart', () => audio.unlock(), { passive: true });

// ---------- MATA NUI: the open world (src/js/world/, design/mata-nui/MATA_NUI_WORLD_BIBLE.md) ----------
// The island is one more map (maps.matanui), built the first time it is entered: its data arrives as a script the
// page adds (the game's own script does not carry it), is decoded and kept. The fight's own step runs on it with the
// waves off; what is the island's own - where he is, the way back from where he cannot be, getting up after a
// defeat, the place kept between visits - is stepWorld's.
const placeWatch = new PlaceWatch(cfg.matanui.journey);
/** MATA NUI: which HUD is up (exploring, or a fight), and the traversal's debug view (F6). */
const modeSwitch = new ModeSwitch(cfg.traversal.mode);
const travDebug = createTraversalDebug({ scene, teleport: (id) => window.__game.trav.teleport(id), list: () => window.__game.trav.routeList() });
/** The traversal debug view on / off (F6, the pause menu's TRAVERSAL switch); the open map's developer layer with it. */
function toggleTravDebug(on) {
  const v = travDebug.toggle(on);
  $('#btn-trav').textContent = v ? 'TRAVERSAL: ON' : 'TRAVERSAL: OFF';
  if (worldMap.isOpen) worldMap.setDev(v && G.map && G.map.openWorld ? mapDevLayer() : null);
  return v;
}
tap('#btn-trav', () => toggleTravDebug());
let worldLoad = null; // the island being loaded (a promise of its map)
let worldChart = null; // the map screen's chart: its bytes until the map is first opened, then the decoded image
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
/** The loading screen of the island: shown / hidden, its line of text and its bar (0..1). */
function worldLoading(on, text = '', k = 0) {
  $('#world-loading').classList.toggle('show', on);
  if (text) $('#wl-sub').textContent = text;
  $('#wl-fill').style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`;
}
/** The worlds' packed models by id, unpacked off the main thread (meshDecoder.js; its decoder is a script of its own). */
async function unpackMeshes(files) {
  try { return await decodeMeshes(files, await loadWorldScript('meshdec')); } finally { forgetWorldScript('meshdec'); }
}
/** The island's map, loaded once: the data script, the height field and its layers, the textures. */
function loadMataNui(step = () => {}) {
  if (maps.matanui) return Promise.resolve(maps.matanui);
  if (worldLoad) return worldLoad;
  const t0 = performance.now();
  worldLoad = (async () => {
    step('CHARTING THE ISLAND', 0.1);
    await nextFrame();
    const d = await loadWorldScript('matanui');
    forgetWorldScript('matanui');                     // (its text is let go of now, not once the island stands: what is needed of it is in `d`)
    const meshes = unpackMeshes(d.landmarks.files);   // (on workers, while the rest is made ready here)
    meshes.catch(() => {});
    step('RAISING THE MOUNTAINS', 0.4);
    await nextFrame();
    const data = decodeWorld(d.meta, d.files);
    // (a phone with little memory or a small largest texture gets the rock sheets at half size)
    const smallGpu = SMALL_GPU();
    const { surface, layers, flora, rock, coverAtlas, landmarkTex, landmarkStream } = await worldTextures(d, smallGpu);
    const cover = d.cover && coverAtlas ? { kit: d.cover.kit, listing: d.cover.listing, masks: d.cover.masks, atlas: coverAtlas } : null;
    step('FILLING THE SEAS', 0.7);
    await nextFrame();
    const landmarks = { list: d.landmarks.list, files: Object.fromEntries(await meshes), once: true };
    const m = buildMataNui(data, cfg.matanui, { surface, layers, maxAnisotropy: aniso, props: d.props, currents: d.currents, kits: d.kits, once: true, flora, rock, cover, landmarks, landmarkTextures: landmarkTex, landmarkStream, storage: journeyStore() });
    step('MARKING THE CLIMBS', 0.85);
    await nextFrame();
    m.traversal = await loadTraversal(d, m);
    worldChart = d.chart || null;
    maps.matanui = m;
    scene.add(m.group);
    G.worldLoadMs = Math.round(performance.now() - t0);
    return m;
  })();
  worldLoad.catch(() => { worldLoad = null; });
  return worldLoad;
}
/**
 * The island's pictures as textures (performance overhaul phase 7): from the GPU texture pack, ASTC as it is sampled,
 * where the GPU has ASTC and CONFIG.matanui.textures.gpu allows it (a ninth of the memory and memory traffic); else the
 * WebP/JPEG originals decoded to RGBA8, as before. Only the script of the one used is loaded, and let go once its
 * textures are made. G.worldTextures says which it was (the benchmark reports it).
 * @param {object} d the island's data script's result
 */
async function worldTextures(d, smallGpu) {
  const surface = await surfaceTexture(d.surfacePng);
  if (cfg.matanui.textures.gpu && supportsAstc(renderer)) {
    try {
      const pack = await loadWorldScript('matanui-gpu');
      const t = packedTextures(pack, { sheet: cfg.matanui.terrain.sheet, maxAnisotropy: aniso, terrainAnisotropy: Math.min(cfg.matanui.terrain.anisotropy, aniso), small: smallGpu });
      // (the landmarks' pictures: ASTC too, where the pack has them)
      const lm = await landmarkTextures({ gpu: pack.landmarks || {} }, { maxAnisotropy: aniso, small: smallGpu });
      forgetWorldScript('matanui-gpu');
      G.worldTextures = { kind: 'astc', mb: Math.round((t.bytes + lm.bytes) / 104857.6) / 10 };
      return { surface, layers: t.layers, flora: d.flora ? { ...t.flora, bark: d.flora.bark } : null, rock: d.rock ? { ...t.rock, sheet: d.rock.sheet } : null, coverAtlas: t.cover, landmarkTex: lm.textures, landmarkStream: lm.stream };
    } catch (e) {
      console.warn('MATA NUI: the GPU texture pack could not be used; the pictures are decoded instead:', e);
      forgetWorldScript('matanui-gpu');
    }
  }
  let p = {};
  try { p = await loadWorldScript('matanui-tex'); } catch (e) { console.warn('MATA NUI: the island\'s pictures did not load:', e); }
  const [layers, flora, rock, coverAtlas] = await Promise.all([p.ground ? groundLayers(p.ground, cfg.matanui.terrain.sheet) : null,
    d.flora && p.foliage && p.barkC && p.barkN ? floraTextures({ atlas: p.foliage, barkC: p.barkC, barkN: p.barkN, bark: d.flora.bark }, aniso) : null,
    d.rock && p.rockC && p.rockN ? rockTextures({ colour: p.rockC, relief: p.rockN, sheet: d.rock.sheet }, aniso, smallGpu) : null,
    d.cover && p.cover ? coverTexture(p.cover, aniso) : null]);
  const lm = await landmarkTextures({ tex: p.landmarks || {} }, { maxAnisotropy: aniso, small: smallGpu });
  forgetWorldScript('matanui-tex');
  G.worldTextures = { kind: 'rgba8' };
  return { surface, layers, flora, rock, coverAtlas, landmarkTex: lm.textures };
}
let onuLoad = null; // the underworld being loaded (a promise of its map)
/**
 * ONU-KORO AND ITS TUNNELS (underworld.js), loaded once: its data script, its pictures (ASTC where the GPU has it), its
 * map; the fighters' traversal clips (the island's, if it is loaded; else its own copy of them).
 */
function loadOnu(step = () => {}) {
  if (maps.onu) return Promise.resolve(maps.onu);
  if (onuLoad) return onuLoad;
  const t0 = performance.now();
  onuLoad = (async () => {
    step('DESCENDING', 0.1);
    await nextFrame();
    const d = await loadWorldScript('onu');
    forgetWorldScript('onu');
    const geo = unpackMeshes({ geo: d.files.geo });
    geo.catch(() => {});
    step('LIGHTING THE LIGHTSTONES', 0.4);
    await nextFrame();
    const data = decodeWorld(d.meta, d.files);
    const small = SMALL_GPU();
    let tex = null;
    if (cfg.matanui.textures.gpu && supportsAstc(renderer)) {
      try { const pack = await loadWorldScript('onu-gpu'); tex = await onuTextures({ gpu: pack.gpu }, { maxAnisotropy: aniso, small }); } catch (e) { console.warn('ONU-KORO: the GPU textures could not be used; the pictures are decoded instead:', e); }
      forgetWorldScript('onu-gpu');
    }
    if (!tex) {
      try { const pack = await loadWorldScript('onu-tex'); tex = await onuTextures({ tex: pack.tex }, { maxAnisotropy: aniso, small }); } catch (e) { console.warn('ONU-KORO: its pictures did not load:', e); tex = { textures: {} }; }
      forgetWorldScript('onu-tex');
    }
    step('CARVING THE TUNNELS', 0.7);
    await nextFrame();
    d.files.geo = (await geo).get('geo');
    let ussal = null;
    try { ussal = await parseModel(d.files.ussal); } catch (e) { console.warn('ONU-KORO: the Ussals could not be read:', e); }
    const m = buildUnderworld(data, cfg.onu, { files: d.files, textures: tex.textures, ussal }, cfg.matanui.ground);
    const libs = maps.matanui && maps.matanui.traversal ? maps.matanui.traversal.libs : {};
    if (!Object.keys(libs).length) {
      for (const [id, bytes] of Object.entries(d.traversal || {})) {
        try { libs[id] = await parseTraversal(bytes); } catch (e) { console.warn(`ONU-KORO: ${id}'s traversal clips could not be read:`, e); }
      }
    }
    // no climbing of the rock itself underground (its walls are its mounds' rock: the climbing would take him into it)
    m.traversal = { libs, routes: buildRoutes(m.ground, { routes: [], ladderPieces: [] }, { sites: [] }), sites: null, spots: {}, list: [],
      cfg: { ...cfg.traversal, climb: { ...cfg.traversal.climb, surface: null } } };
    maps.onu = m;
    scene.add(m.group);
    G.onuLoadMs = Math.round(performance.now() - t0);
    return m;
  })();
  onuLoad.catch(() => { onuLoad = null; });
  return onuLoad;
}
/** The world the journey was last in ('matanui' or 'onu'). */
function lastWorld() {
  try { const st = journeyStore(); const w = st && st.getItem('toaku.journey.world'); return w === 'onu' ? 'onu' : 'matanui'; } catch (_) { return 'matanui'; }
}
let crossing = false;
/**
 * Through a tunnel's mouth to the other world: the loading screen, the world `to` (loaded the first time), the
 * fighter where the mouth leads (`place`: a place, or a function of the map that gives one).
 */
async function crossWorld(to, place) {
  if (crossing) return false;
  crossing = true;
  try {
    const ok = await enterWorld(G.charId, place, to);
    if (ok && to === 'matanui' && RELEASE_HIDDEN_WORLD) releaseOnu();
    return ok;
  } finally { crossing = false; }
}
/**
 * The memory budget of a phone short of it (design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "Memory"): on the low class, or
 * with 4 GB or less, the underworld is let go - its geometry, its pictures, its materials - when he comes back up to the
 * island; going down again loads it again behind the loading screen (a few seconds). Elsewhere both worlds stay ready.
 */
/** Whether every picture is read at half its size: 2 GB phones only. (navigator.deviceMemory is rounded down to a power of
 * two: a tablet of 6 GB says 4, and was given half-size rocks, landmarks and villages until 0.49.0; whole, they take tens of MB.) */
const SMALL_GPU = () => renderer.capabilities.maxTextureSize < 4096 || (navigator.deviceMemory || 8) <= 2;
const RELEASE_HIDDEN_WORLD = DEVICE.name === 'low' || (navigator.deviceMemory || 8) <= 4;
function releaseOnu() {
  const m = maps.onu;
  if (!m || G.map === m) return;
  scene.remove(m.group);
  m.dispose();
  freeGpu([m.group], new Set(), true);
  delete maps.onu;
  onuLoad = null;
}
/**
 * The island's traversal (docs/TRAVERSAL_SYSTEM.md): each fighter's baked clips (parsed once, shared by every body of
 * his kind), the ladders registered on its ground, and the developer's spots and route list from the survey of its own
 * climbs and obstacles (traverse.json: nothing is built for climbing or vaulting - the island's steep rock is climbed,
 * its rocks, logs and stumps vaulted, as they are).
 */
async function loadTraversal(d, m) {
  const libs = {};
  for (const [id, bytes] of Object.entries(d.traversal || {})) {
    try { libs[id] = await parseTraversal(bytes); } catch (e) { console.warn(`MATA NUI: ${id}'s traversal clips could not be read:`, e); }
  }
  // the ladders; the old trial courses only as the developer's test area (CONFIG.traversal.network.testCourses); the
  // survey (traverse.json, design/mata-nui/env-overhaul/ROUTES.md) for the developer's teleports and route tour only
  const N = cfg.traversal.network, test = N.testCourses ? TRAVERSAL_TEST_ROUTES : null;
  const routes = buildRoutes(m.ground, networkData(TRAVERSAL_ROUTES, test), { sites: (m.world.meta.structures && m.world.meta.structures.sites) || [] });
  const sites = buildRouteSites(routes, { ...N, ground: m.ground });
  m.group.add(sites);
  return { libs, routes, sites, spots: networkSpots(d.traverse, TRAVERSAL_ROUTES, test), list: routeList(d.traverse) };
}
/** On the island: the traversal controller for fighter `p` (his own clips, the island's routes); null without his clips. */
function attachTraversal(p) {
  const T = G.map && G.map.openWorld && G.map.traversal;
  const lib = T && T.libs[p.kind];
  p.trav = null;
  if (!lib) return null;
  try { p.trav = new Traverser(p, lib, { cfg: T.cfg || cfg.traversal, routes: T.routes, kind: p.kind }); } catch (e) { console.warn(`MATA NUI: no traversal for ${p.kind}:`, e); }
  return p.trav;
}
/** The two HUDs' button sets (docs/TRAVERSAL_SYSTEM.md, "The two HUDs"): the fight's, and the exploration HUD's. */
const hudSets = { combat: ['#buttons', '#lock-ui', '#btn-pickup'].map((s) => $(s)).filter(Boolean), explore: [$('#explore-buttons')].filter(Boolean) };
/**
 * Which of the island's HUDs is up: the exploration HUD (and its input bindings) or the fight's. The set not shown is
 * also inert - out of hit-testing and focus - so a hidden button can never take a touch (and acts on none: input.js).
 */
function setExploreHud(on) {
  input.setExplore(on);
  document.body.classList.toggle('explore', on);
  for (const el of hudSets.combat) el.inert = on;
  for (const el of hudSets.explore) el.inert = !on;
  shown.explore = on;
  if (on) lockOn.release();
}

/**
 * Into MATA NUI with fighter `id`: the loading screen while the island is brought in (the first time) and the
 * ground around his place is built, then the game on the island - where he last was, or on Ta-Wahi's beach.
 * @param {{x:number, z:number, facing?:number, y?:number}|string} [at] a place to start at instead (or a landmark's id)
 */
async function enterWorld(id = G.charId, at = null, worldId = null) {
  const c = rosterOf(id);
  if (!assetsReady || !c || !available(c) || G.mode === 'loading') return false;
  G.mode = 'loading';
  endIntroUi();
  setScreen(null);
  document.body.classList.remove('in-game'); // (no HUD behind the loading screen)
  const wid = worldId || (at ? 'matanui' : lastWorld());
  worldLoading(true, wid === 'onu' ? 'DESCENDING' : 'CHARTING THE ISLAND', 0.05);
  try {
    const map = await (wid === 'onu' ? loadOnu : loadMataNui)((text, k) => worldLoading(true, text, k));
    worldLoading(true, 'ARRIVING', 0.9);
    await nextFrame();
    const t0 = performance.now();
    let place = typeof at === 'function' ? at(map) : typeof at === 'string' ? landmarkPlace(map, at) : at;
    if (!place) place = readPlace(journeyStore(), wid, (q) => map.ground.standable(q.x, q.z, 1.4, q.y) && !map.lost(q));
    G.mode = 'title'; // (newGame takes it from here)
    newGame(id, wid, place);
    saveJourney();
    if (map.settle) { G.mode = 'loading'; try { await map.settle(); } finally { G.mode = 'playing'; } }
    releaseFights();
    // every shader the island and what stands on it need, and one real frame, before the screen clears
    renderer.compile(scene, camera);
    warmShadowPass();
    stepGame(0, idleInput);
    renderFrame();
    G.worldEnterMs = Math.round(performance.now() - t0);
    await nextFrame();
    worldLoading(false);
    const pl = G.map.whereIs(G.player.pos.x, G.player.pos.z);
    placeWatch.reset(pl);
    banner(placeTitle(pl), 'place');
    return true;
  } catch (e) {
    console.error(`${wid === 'onu' ? 'ONU-KORO' : 'MATA NUI'} could not be loaded:`, e);
    worldLoading(false);
    G.mode = 'title';
    toTitle();
    $('#vs-error').textContent = 'MATA NUI could not be loaded';
    return false;
  }
}
/**
 * The sun's shadow pass compiles a depth shader for each kind of caster the first time one is in it, and
 * `renderer.compile` builds none of them. On the island most kinds come into the pass only later - a prop kind's
 * crowns, cards and bark as he walks into its forest - and each one then froze a frame mid-play (20-200 ms on a phone;
 * `tools/matanui/shadercheck.cjs` lists them). One frame behind the loading screen with every mesh shown, and every one
 * with a depth material of its own casting, compiles them all. Lights keep their state (a shader's key includes the
 * light count). Returns how many meshes were changed for it.
 */
function warmShadowPass() {
  const undo = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const cast = o.castShadow || !!o.customDepthMaterial;
    if (o.visible && o.castShadow === cast) return;
    undo.push(o, o.visible, o.castShadow);
    o.visible = true; o.castShadow = cast;
  });
  const sm = renderer.shadowMap, was = sm.needsUpdate;
  sm.needsUpdate = true; shadowWarm = true;
  try { renderer.render(scene, camera); } finally {
    sm.needsUpdate = was; shadowWarm = false; shadowCache.drop();
    for (let i = 0; i < undo.length; i += 3) { undo[i].visible = undo[i + 1]; undo[i].castShadow = undo[i + 2]; }
  }
  return undo.length / 3;
}
/** A landmark of the island as a place to start at (the nearest ground a fighter can stand on). */
function landmarkPlace(map, id) {
  const m = map.world.landmark(id);
  if (!m) return null;
  const from = m.stand || m.at;   // (the pipeline's own standing place beside the name's anchor, where it found one)
  const s = map.standNear(from[0], from[1]);
  if (!s) return null;
  // (a landmark on the place's own anchor - a village's Suva - is arrived in front of, not on)
  for (const site of (map.landmarks && map.landmarks.sites) || []) {
    const a = clearArrival(site.L, s, (x, z) => map.standNear(x, z));
    if (a) return a;
  }
  return { x: s.x, z: s.z, y: s.y, facing: m.facing || 0 };
}
/** What a banner says of a place: the landmark he stands at, or else the region. */
const placeTitle = (pl) => ((pl.landmark && pl.landmark.name) || pl.name || '').toUpperCase();
/** Where the journey is kept between visits (null when the page has no storage). */
function journeyStore() { try { return window.localStorage; } catch (_) { return null; } }
/** Keep the fighter's place on the island (he is standing somewhere safe). */
function saveJourney() {
  const p = G.player;
  if (!G.openWorld || !p || !p.alive || !G.map.openWorld) return;
  const s = G.map.safePoint(p.pos.x, p.pos.z);
  try {
    const st = journeyStore();
    if (st) { st.setItem(placeRecord.key(G.map.id), placeRecord.write({ x: s.x, y: s.y, z: s.z, facing: p.facing, fighter: G.charId })); st.setItem('toaku.journey.world', G.map.id); }
  } catch (_) { /* storage full or unavailable */ }
  if (G.map.day) G.map.day.save();                                  // (the island's hour is kept with the journey)
}
/**
 * Put the fighter on safe ground (a cut hides the move): where he last stood, or the nearest ground to `near`.
 * `burn`: lava takes its toll on the way out (not when the traversal already burned him for standing in it).
 */
function recoverInWorld(why, burn = true) {
  const map = G.map, J = cfg.matanui.journey;
  const s = map.safePoint(G.player.pos.x, G.player.pos.z);
  let p = G.player;
  if (why === 'down') {
    // defeated: a fresh body (full health, nothing carried over from the fall), the robots around him gone
    for (const e of G.enemies) { scene.remove(e.root); e.dispose(); }
    G.enemies = []; G.tonuaRef = null; G.bossRef = null; encounter = null;
    lockOn.release(); elements.clear(); if (bossFx) bossFx.clear();
    scene.remove(p.root); if (p.dispose) p.dispose();
    p = G.player = createFighter(G.charId);
    scene.add(p.root);
    attachTraversal(p);
    modeSwitch.reset(p);
    configureHud(rosterOf(G.charId), p);
    setExploreHud(true);
    hpLag = 1;
  } else if (why === 'lava' && burn) {
    p.hp = Math.max(1, p.hp - p.maxHp * J.lavaBurn);
    world.onPlayerHurt();
  }
  p.pos.set(s.x, s.y, s.z);
  p.vel.set(0, 0, 0);
  p.groundY = s.y; p.onGround = true;
  if (p.trav) p.trav.afterRecover();
  p.sync();
  map.prepare(s.x, s.z, s.y);
  G.camArm = -1; G.camLift = 0; G.camPitch = G.camPitchTarget = 0;
  const cm = p.cfg.camera || NO_CAM;
  camera.position.set(p.pos.x + Math.sin(G.camYaw) * cfg.camera.distance * cm.distance, p.pos.y + cfg.camera.height * cm.height, p.pos.z + Math.cos(G.camYaw) * cfg.camera.distance * cm.distance);
  G.gameCam.copy(camera.position);
  G.respawnT = 0; G.lostT = 0;
  const cut = $('#cut');
  cut.classList.remove('go'); void cut.offsetWidth; cut.classList.add('go');
  if (why !== 'down') banner(why === 'lava' ? 'THE LAVA BURNS' : 'SWEPT BACK ASHORE', 'info');
}
/**
 * The island's own rules, each tick of the game on it: getting up after a defeat, the way back from where a body
 * cannot be (thrown or carried into deep water, lava, off the island), where he is (the HUD's place, a banner on
 * arriving somewhere), the place kept between visits.
 */
function stepWorld(dt, p) {
  const map = G.map, J = cfg.matanui.journey;
  if (!p.alive) {
    if (G.respawnT > 0 && (G.respawnT -= dt) <= 0) recoverInWorld('down');
    return;
  }
  // (with the traversal, water is swum in and lava waded through: only off the island is lost; it brings him out of
  // lava he cannot get out of itself)
  if (!ultimates.running && map.lost(p.pos, !p.trav)) {
    G.lostT += dt;
    if (G.lostT >= J.lostGrace) recoverInWorld(map.fluidKind(p.pos) === 'lava' ? 'lava' : 'water');
  } else G.lostT = 0;
  if (p.trav && p.trav.recoverWhy) recoverInWorld(p.trav.recoverWhy, false);
  stepMouths(p);
  stepWorldHud(dt, p);
  // where he is: named on arriving (a region, then a place in it), shown in the HUD
  const pl = map.place, news = placeWatch.update(dt, pl);
  if (news && !world.cinematic()) banner(placeTitle(news), 'place');
  put('wRegion', pl.id || 'sea', () => { $('#world-region').textContent = (pl.name || '').toUpperCase(); });
  put('wPlace', pl.landmark ? pl.landmark.id : '', () => { $('#world-place').textContent = pl.landmark ? pl.landmark.name.toUpperCase() : ''; });
  if (map.day) { const c = map.day.clock(); put('wClock', c, () => { $('#world-clock').textContent = c; }); }
  if ((G.saveT -= dt) <= 0) { G.saveT = J.saveEvery; saveJourney(); }
}

/**
 * The tunnels' mouths (design/mata-nui/ONU_KORO_UNDERWORLD.md): walking into one on the island takes him down into the
 * underworld (CONFIG.matanui.onuMouths); walking out of one underground (underworld.js mouthAt) brings him up where
 * it opens on the island. Not in a fight, nor while a cinematic plays.
 */
/** The bodies the separation pass pushes apart (reused every frame). */
const SEPARATE = [];
/** How much of a shove body x takes from o: a boss barely moves; whoever touches him is shoved aside instead. */
function shoveShare(x, o, p) { return x.heavy ? 0.04 : o.heavy ? 0.9 : x === p ? 0.15 : 0.5; }

function stepMouths(p) {
  const map = G.map;
  if (crossing || G.mode !== 'playing' || world.cinematic() || ultimates.running || modeSwitch.engaged) return;
  if (map.underworld) {
    const m = map.mouthAt(p.pos);
    const s = m && cfg.matanui.onuMouths.find((q) => q.id === m.to);
    if (s) crossWorld('matanui', { x: s.arrive[0], z: s.arrive[1], facing: s.facing });
    return;
  }
  for (const q of cfg.matanui.onuMouths) {
    const d = q.at ? Math.hypot(p.pos.x - q.at[0], p.pos.z - q.at[1]) : Infinity;
    if (tunnelDeclined === q.id) { if (d > q.r + 1.5) tunnelDeclined = null; continue; }   // (asked: not again until he leaves)
    if (d < q.r && Math.abs(p.pos.y - q.y) < 3) { askTunnel(q); return; }
  }
}
/** A lift's frame (world/lift.js): the cage carries whoever rides it; stepping in asks for a floor. Its shot, or null. */
const LIFT_SHOT = { pos: { x: 0, y: 0, z: 0 }, look: { x: 0, y: 0, z: 0 }, w: 0 };
function stepLift(dt, p) {
  const L = G.map.lift, idle = !crossing && G.mode === 'playing' && !world.cinematic() && !ultimates.running && !modeSwitch.engaged;
  const news = L.update(dt, p.pos, idle && p.alive && p.onGround);
  if (L.riding || news === 'there') { p.pos.y = p.groundY = L.y; p.vel.set(0, 0, 0); p.onGround = true; }
  if (news === 'ask') askLift(L);
  return L.shot(LIFT_SHOT);
}
function askLift(L) {
  G.mode = 'paused';
  const box = $('#lift-floors');
  box.textContent = '';
  L.spec.names.forEach((name, i) => {
    const b = document.createElement('button');
    b.className = 'cta small';
    b.disabled = i === L.at;
    b.innerHTML = '<span class="cta-text"></span>';
    b.firstChild.textContent = i === L.at ? `${name} (HERE)` : name;
    box.appendChild(b);
    if (i !== L.at) tap(`#lift-floors button:nth-child(${i + 1})`, () => answerLift(i));
  });
  setScreen('lift-ask');
}
function answerLift(i) {
  if (G.mode !== 'paused' || !G.map.lift) return;
  setScreen(null);
  G.mode = 'playing';
  pm.grace();
  if (i === null) G.map.lift.decline(); else G.map.lift.go(i, true);
}
tap('#lift-no', () => answerLift(null));
/** An Ussal's claws shut on him (world/ussals.js). */
function ussalSnaps(crab) {
  const p = G.player;
  if (p.alive) p.takeHit(Math.max(1, Math.round(p.maxHp * cfg.onu.ussal.damage)), crab.x, crab.z, world);
}
/** The mouth he said STAY at (asked again once he has stepped away from it). */
let tunnelDeclined = null, tunnelAsked = null;
/** Ask before going down (the owner: "add a prompt before teleporting"): the game holds still while it asks. */
function askTunnel(q) {
  tunnelAsked = q;
  G.mode = 'paused';
  $('#tunnel-name').textContent = `${q.name || 'THE TUNNEL'} - DOWN TO ONU-KORO`;
  setScreen('tunnel-ask');
}
function answerTunnel(go) {
  const q = tunnelAsked;
  tunnelAsked = null;
  if (!q || G.mode !== 'paused') return;
  setScreen(null);
  G.mode = 'playing';
  pm.grace();
  if (go) crossWorld('onu', (m) => m.arrival(q.to));
  else tunnelDeclined = q.id;
}
tap('#tunnel-yes', () => answerTunnel(true));
tap('#tunnel-no', () => answerTunnel(false));

/** The exploration HUD's own elements. */
const xb = { climb: $('#btn-climb'), vault: $('#btn-vault'), sprint: $('#btn-sprint'), vit: $('#vitality'), vitFill: $('#vitality i'), heat: $('#heat') };
/**
 * MATA NUI's two HUDs (docs/TRAVERSAL_SYSTEM.md, "The two HUDs"): the fight's while one is on (modeSwitch), the
 * exploration HUD otherwise - and while the traversal holds the body in a fight (swimming: no blow can be thrown); its
 * CLIMB and VAULT lit when they would do something, SPRINT lit while on, the thin health line after the island hurt him,
 * lava's heat. Health, meters and cooldowns are the fight's: nothing here touches them.
 */
function stepWorldHud(dt, p) {
  const T = p.trav;
  const engaged = modeSwitch.update(dt, p, G.enemies, T ? T.takeSelfDamage() : 0);
  if (T) T.explore = !engaged;
  // (standing, the traversal hands the body back at the start of the next frame: the fight's HUD comes up now)
  const explore = !engaged || !!(T && T.active && !T.handBack());
  if (shown.explore !== explore) setExploreHud(explore);
  travDebug.update(p, modeSwitch);
  if (!T) return;
  put('xClimb', T.avail.climb, (v) => xb.climb.classList.toggle('avail', v));
  put('xVault', T.avail.vault, (v) => xb.vault.classList.toggle('avail', v));
  put('xSprint', T.sprint, (v) => xb.sprint.classList.toggle('on', v));
  put('xSprintOff', T.active && !T.avail.sprint, (v) => xb.sprint.classList.toggle('off', v));
  put('vitOn', T.vitT > 0, (v) => xb.vit.classList.toggle('show', v));
  put('vitHp', Math.round(Math.max(0, p.hp / p.maxHp) * 200) / 200, (v) => { xb.vitFill.style.transform = `scaleX(${v})`; xb.vit.classList.toggle('low', v < 0.3); });
  put('heat', Math.round(T.heat * 40) / 40, (v) => { xb.heat.style.opacity = v; });
}

// ---------- VS MODE (vsMode.js): 1v1 duels, Glatorian Arena only ----------
/** Full-screen flash of a special (fire or energy). */
function flash(kind) {
  const f = $('#flash');
  f.className = kind === 'fire' ? 'fire' : '';
  void f.offsetWidth;
  f.classList.add('go');
}
const vsMode = createVsMode({
  cfg, $, scene, camera, audio, fx, fire, maps, ROSTER, portraits, headshots, setEmblem,
  ultimates, ultKit, releaseUltimateResources: releaseUltimates, warmUltimates,
  available: (c) => assetsReady && available(c),
  createFighter, setScreen, setMap, hideShowcases, configureHud, banner, flash, reticle, playCinematic, weaponHud: applyWeaponHud,
  galaxyHud: (p, put) => galaxyHud(p, put, hud),
  clearHorde: () => { if (G.player || G.enemies.length) clearWorld(); endIntroUi(); },
  toTitle, releaseWorlds,
  setMode: (m) => { G.mode = m; },
});
tap('#btn-vs', () => { if (assetsReady) vsMode.open(); });
window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.repeat) return;
  if (G.mode === 'vs') { vsMode.key(e.code); return; }
  if (e.code === 'F3') { e.preventDefault(); perf.toggle(); perfLabel(); return; }
  if (e.code === 'F4') { e.preventDefault(); colView.toggle(); colLabel(); return; }
  if (e.code === 'F6') { e.preventDefault(); toggleTravDebug(); return; }
  if (e.code === 'F7' || e.code === 'F8' || e.code === 'F9') { e.preventDefault(); timeKey(e.code, e.shiftKey); return; }
  if (worldMap.isOpen) { if (e.code === 'Escape' || e.code === 'KeyM' || e.code === 'KeyP') closeMap(); return; }
  if (e.code === 'KeyM' && G.mode === 'playing' && G.openWorld) { openMap(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (G.mode === 'select') toTitle();
    else if (G.mode === 'intro') skipIntro();
    else if (G.mode === 'location') showSelect();
    else pause(G.mode === 'playing');
    return;
  }
  if (e.code === 'KeyV' && G.mode === 'title') { if (assetsReady) vsMode.open(); return; }
  if (e.code === 'KeyM' && G.mode === 'title') { if (assetsReady) { G.worldPick = true; showSelect(); } return; }
  if (e.code === 'Enter' || (e.code === 'Space' && G.mode === 'intro')) {
    if (G.mode === 'title') { G.worldPick = false; showSelect(); }
    else if (G.mode === 'select') confirmFighter(ROSTER[G.sel].id);
    else if (G.mode === 'intro') skipIntro();
    else if (G.mode === 'location') fightAt(G.locSel);
    else if (G.mode === 'over') newGame(G.charId, G.mapId);
    return;
  }
  const dir = e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0;
  if (dir && G.mode === 'select') select(nextSelectable(ROSTER.map((c) => ({ locked: !available(c) })), G.sel, dir));
  if (dir && G.mode === 'location') focusLocation(stepLocation(locs, G.locSel, dir));
});

// ---------- loop ----------
const clock = new THREE.Clock();
const shadowAt = new THREE.Vector3(); // where the player stood when the sun's shadow map was last drawn
const camWas = new THREE.Vector3();   // where the chase camera was heading last frame
const camPos = new THREE.Vector3(), look = new THREE.Vector3(), camScript = new THREE.Vector3(), menuLook = new THREE.Vector3();
const ORBIT = {}, DUCK = {};   // (the camera's own scratch: cameraOrbit.js)
const idleInput = { moveX: 0, moveY: 0, camDX: 0, punch: false, kick: false, grab: false, jump: false, dodge: false, special: false, overflow: false, ultimate: false, lock: false, lockPrev: false, lockNext: false, pickup: false, punchHeld: false, dodgeHeld: false, sprint: false, climb: false, vault: false };
const NO_CAM = { distance: 1, height: 1, look: 1 }; // fighters without their own camera framing
let titleT = 0;

/** The world as the menus' fighters see it: no enemies, no sound, no shake. */
const menuWorlds = {};
function menuWorld(map) {
  return menuWorlds[map.id] || (menuWorlds[map.id] = { ...world, map, enemies: [], audio: silentAudio, shake() {}, hitStop() {}, onCombo() {}, onSpecial() {}, onSpecialImpact() {} });
}
/** Update a menu fighter and keep him on the map's menu spot. */
function holdOnSpot(f, map, dt, inp, w = menuWorld(map)) {
  const sc = map.showcase;
  f.update(dt, inp, 0, w);
  f.pos.set(sc.x, map.groundHeight(sc.x, sc.z), sc.z);
  f.facing = sc.facing;
  f.sync();
}

/**
 * Select / location menus: the chosen fighter idles on the shown map's menu spot under a slowly
 * sweeping camera; on the character select he also shows off a few moves (`moves`).
 */
function stepShowcase(dt, moves) {
  titleT += dt;
  const map = maps[G.showMap] || G.map;
  const sc = map.showcase;
  const f = showcases[G.charId];
  const tw = menuWorld(map);
  if (f) {
    const cyc = titleT % 7;
    const press = (at) => moves && cyc >= at && cyc - dt < at;
    holdOnSpot(f, map, dt, { ...idleInput, punch: press(2.6) || press(2.9) || press(3.2) || press(3.5), kick: press(5.0) });
  }
  if (showTonua && showTonua.root.visible) {
    showTonua.stateT = (showTonua.stateT + dt) % 1;
    showTonua.state = 'taunt';
    showTonua.update(dt, { ...tw, player: f || { pos: new THREE.Vector3(sc.x, 0, sc.z), alive: true, altitude: () => 0 } });
    showTonua.state = 'taunt';
    const t = sc.tonua;
    showTonua.pos.set(t.x, map.groundHeight(t.x, t.z), t.z); showTonua.vel.set(0, 0, 0);
  }
  const cm = sc.cam;
  const a = cm.base + (cm.sweep ? Math.sin(titleT * 0.25) * cm.sweep : titleT * 0.15);
  camera.position.set(cm.cx + Math.sin(a) * cm.r, map.groundHeight(cm.cx, cm.cz) + cm.h, cm.cz + Math.cos(a) * cm.r);
  menuLook.set(cm.look.x, map.groundHeight(cm.look.x, cm.look.z) + cm.look.y, cm.look.z);
  if (G.camFrom) {
    // out of an intro: ease from where its shot ended into the menu's camera
    const F = G.camFrom;
    F.t += dt;
    const k = Math.min(1, F.t / cfg.cinematic.menuBlend), e = k * k * (3 - 2 * k);
    camera.position.lerpVectors(F.pos, camera.position, e);
    menuLook.lerpVectors(F.look, menuLook, e);
    if (k >= 1) G.camFrom = null;
  }
  camera.lookAt(menuLook);
  map.update(dt, f ? f.pos : camPos.set(cm.cx, 0, cm.cz));
  fx.update(dt);
  fire.update(dt);
}

/** One gameplay tick. */
function stepGame(dt, inp) {
  if (G.mode !== 'playing') return;
  // the hit-stop slows the game for the same real time at any frame rate (whole 60 Hz ticks: timestep.js); the
  // bodies' per-frame rules count real frames through it
  { const real = dt; dt = slowedTime(G.stopClock || (G.stopClock = slowClock()), G, real, 'hitStop', cfg.feel.hitStopScale); setFrameClock(dt, real); }
  const p = G.player;
  // boss warning / cinematic / defeat focus, the greatsword's manifestation or its pickup: controls locked,
  // the player cannot be hurt; during the pickup the enemies are held where they stand
  const held = !!((G.weaponEvent && G.weaponEvent.active) || (G.pickupScene && G.pickupScene.active) || (G.map.lift && G.map.lift.riding));
  const frozen = !!(G.pickupScene && G.pickupScene.active);
  const scripted = (encounter && encounter.active && encounter.lockInput) || held;
  if (scripted) { inp = idleInput; p.invuln = Math.max(p.invuln || 0, 0.25); }
  // PICK UP THE SWORD: the button is up while the owner stands near the standing sword; a press starts the pickup
  G.canPick = pickupAvailable(p, scripted);
  if (G.canPick && inp.pickup) startPickup();
  // TARGET LOCK-ON: the button toggles it, the arrows switch targets (to the left / right on screen); it
  // follows its target's fate (dead or gone: the next one, or off). The fighter reads lockTarget.
  const viewYaw = G.camYaw + Math.PI, LC = cfg.lockOn.camera;
  if (!scripted) {
    if (inp.lock) lockOn.toggle(p, G.enemies, viewYaw);
    if (inp.lockPrev || inp.lockNext) {
      // left / right as the camera really looks (locked, it looks partway toward the target)
      camera.getWorldDirection(camScript);
      lockOn.next(inp.lockNext ? 1 : -1, p, G.enemies, Math.atan2(camScript.x, camScript.z), camera.position);
    }
  }
  if (!p.alive && lockOn.on) lockOn.release(); // the player is down: nothing to aim at any more
  const lockT = lockOn.update(p, G.enemies, viewYaw);
  p.lockTarget = lockT;
  p.lockTurn = cfg.lockOn.faceTurn;
  G.lockW += ((lockT ? 1 : 0) - G.lockW) * Math.min(1, dt * LC.blend);
  if (lockT) {
    // locked: the camera swings behind the player, turned off the line from the target just enough that his
    // body does not hide it, on the side of the line it already is (chosen once per target: no swinging
    // across) - eased and rate-capped, and held still while the target is in the player's hands or flying
    // (no whip-pans through a giant swing, a throw or a knockback); framing for the distance and size
    if (G.lockFor !== lockT) {
      G.lockFor = lockT;
      G.lockSide = angleDiff(G.camYaw, Math.atan2(p.pos.x - lockT.pos.x, p.pos.z - lockT.pos.z)) < 0 ? -1 : 1;
    }
    const F = lockFraming(p, lockT, LC, cfg.camera.distance * (p.cfg.camera || NO_CAM).distance, G.lockSide);
    const flying = lockT.holder === p || lockT.thrower === p || lockT.state === 'grabbed' || lockT.state === 'thrown';
    if (!flying) G.camYawTarget = G.camYaw + angleDiff(F.yaw, G.camYaw);
    G.camYaw = approachAngle(G.camYaw, G.camYawTarget, dt, LC.yawEase, LC.maxYawRate);
    G.lockOff = approachAngle(G.lockOff, F.shoulder, dt, LC.yawEase, LC.maxYawRate);
    G.lockPull = F.pull;
    G.lockLook = F.look;
    const c = lockT.center ? lockT.center(camScript) : camScript.copy(lockT.pos);
    // a lock from nothing starts its focus on the target (its weight is still ~0); a switch glides over
    if (G.lockW < 0.05) G.lockFocus.copy(c); else G.lockFocus.lerp(c, Math.min(1, dt * 6));
  } else {
    G.lockFor = null; // the next lock chooses its side afresh
    if (G.lockW < 0.01) G.lockOff = 0;
    // camera yaw from drag + gentle auto-follow behind the fighter while moving
    G.camYawTarget -= inp.camDX * cfg.camera.dragSensitivity;
    if (Math.abs(inp.camDX) > 0.5) G.camHold = cfg.camera.look.hold;
    const moving = Math.hypot(inp.moveX, inp.moveY) > 0.3 && Math.abs(inp.moveY) > 0.5 && inp.moveY > 0;
    if (moving && !(G.camHold > 0) && !G.camLock) {
      const behind = p.facing + Math.PI;
      let d = behind - G.camYawTarget;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      G.camYawTarget += d * Math.min(1, dt * (G.camTight > 0 ? cfg.camera.look.tightFollow : 0.8));
    }
    G.camYaw += (G.camYawTarget - G.camYaw) * rateLerp(10, dt);
  }

  // the drag up and down (cameraOrbit.js), in every one of them
  if (inp.camDY) { G.camPitchTarget += inp.camDY * cfg.camera.look.sens; if (Math.abs(inp.camDY) > 0.5) G.camHold = cfg.camera.look.hold; }
  G.camHold = Math.max(0, G.camHold - dt);

  // the stick's frame: the camera's, less the lock's turn off the target's line (blended in and out with
  // the lock), so while locked forward heads at the target and sideways circles it
  p.update(dt, inp, G.camYaw - G.lockOff * G.lockW, world);
  if (!frozen) {
    for (const e of G.enemies) e.update(dt, world);
    if (bossFx) bossFx.update(dt, world);
  }
  // body separation (same level only; bodies being swung or thrown pass through)
  // (one list kept across frames, no closure per pair: nothing allocated here each frame)
  const all = SEPARATE; all.length = 0; all.push(p);
  for (const e of G.enemies) if (!e.removed && e.state !== 'spawn' && e.state !== 'grabbed' && e.state !== 'thrown') all.push(e);
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz), min = a.radius + b.radius;
      if (d < min && d > 0.0001 && Math.abs(a.pos.y - b.pos.y) < 2) {
        const push = (min - d) / d;
        const wa = shoveShare(a, b, p), wb = shoveShare(b, a, p);
        const [ax, az] = G.map.resolve(a.pos.x, a.pos.z, a.pos.x - dx * push * wa, a.pos.z - dz * push * wa, a.radius, a.pos.y, a.groundY);
        const [bx, bz] = G.map.resolve(b.pos.x, b.pos.z, b.pos.x + dx * push * wb, b.pos.z + dz * push * wb, b.radius, b.pos.y, b.groundY);
        a.pos.x = ax; a.pos.z = az; b.pos.x = bx; b.pos.z = bz;
      }
    }
  }
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    if (e.removed) {
      scene.remove(e.root);
      e.dispose();
      if (e === G.tonuaRef) G.tonuaRef = null;
      G.enemies.splice(i, 1);
    }
  }

  // the boss's introduction follows the sword's manifestation
  if (G.bossPending && G.weaponEvent && G.weaponEvent.done) { G.weaponEvent = null; G.bossPending = false; startBossEncounter(); }
  // waves (held while a weapon sequence plays)
  if (p.alive && !G.noWaves && !held && !G.bossPending) {
    if (G.waveActive) {
      G.spawnT -= dt;
      const alive = G.enemies.filter((e) => e.alive).length;
      if (G.toSpawn.length && G.spawnT <= 0 && alive < cfg.waves.maxAlive) {
        const kind = G.toSpawn.shift();
        if (kind === 'tonua') spawnTonua(); else spawnBohrok(kind);
        G.spawnT = cfg.waves.spawnInterval * (kind === 'tonua' ? 2 : 1);
      }
      if (!G.toSpawn.length && alive === 0 && !(encounter && encounter.active)) {
        G.waveActive = false;
        G.breakT = cfg.waves.breakTime;
        if (G.wave > 0) {
          banner('WAVE CLEAR!', 'win');
          p.hp = waveClearHp(p.hp, p.maxHp, cfg.waves.healBetweenWaves, p.cfg.noWaveHeal); // not DREADNOUGHT: his health carries over
        }
      }
    } else {
      G.breakT -= dt;
      if (G.breakT <= 0) startWave();
    }
  }

  // boss encounter: warning -> cinematic -> fight -> defeat (it may take the camera for a while); the
  // sword's manifestation and pickup take it too
  let camOverride = encounter && encounter.active ? encounter.update(dt, world) : null;
  if (G.weaponEvent && G.weaponEvent.active) camOverride = G.weaponEvent.update(dt, world) || camOverride;
  if (G.pickupScene) {
    const c = G.pickupScene.update(dt, world);
    if (c) camOverride = c;
    if (G.pickupScene.done) G.pickupScene = null;
  }
  if (G.map.lift && !camOverride) camOverride = stepLift(dt, p);
  if (G.map.ussals) G.map.ussals.update(dt, p.pos, p.radius, ussalSnaps);
  if (G.pickup && !G.pickup.taken) G.pickup.update(dt, fx);

  // camera: chase cam that rises over terrace walls instead of clipping into them; it pulls back a
  // little during a boss fight (his charge and projectiles cover ground). A bigger fighter is framed
  // from further back (his cfg.camera multipliers).
  G.specialCam = Math.max(0, G.specialCam - dt);
  G.bossZoom += ((G.bossRef && G.bossRef.alive ? 1 : 0) - G.bossZoom) * Math.min(1, dt * 1.5);
  const cm = p.cfg.camera || NO_CAM;
  const zoom = (G.specialCam > 0 ? 0.72 : 1) * (1 + cfg.camera.bossPull * G.bossZoom);
  const C = cfg.camera, L = C.look, tall = C.lookHeight * cm.look;
  const far = C.distance * cm.distance * zoom * (1 + (G.lockPull - 1) * G.lockW);
  const above = C.height * cm.height * (G.specialCam > 0 ? 0.8 : 1) * (1 + C.bossLift * G.bossZoom) - tall;
  // the free look: the arm turned up or down round him by what the player dragged (cameraOrbit.js)
  G.camPitchTarget = clampPitch(G.camPitchTarget, Math.atan2(above, far), L);
  G.camPitch += (G.camPitchTarget - G.camPitch) * rateLerp(12, dt);
  const O = orbitPose(far, above, G.camPitch, L, ORBIT);
  let dist = O.R * Math.cos(O.elev), up = O.R * Math.sin(O.elev), rise = 0;
  // backed against a wall with the camera on the wall's side, it also swings round toward open floor - unless the player
  // has just turned it himself
  const swing = (reach, full, at) => {
    if (reach >= full * 0.6 || G.camHold > 0 || G.camLock || lockT) return;
    const l = at(G.camYaw - 0.6), r = at(G.camYaw + 0.6);
    G.camYawTarget += (Math.abs(r - l) > 0.3 ? Math.sign(r - l) : 1) * C.wallTurn * (1 - reach / full) * dt;
  };
  if (G.map.cameraClear) {
    // the open worlds: the arm itself is what must be clear - of the ground, of what stands on it, of a cave's roof and
    // of every deck over or under it. Where it is not, it goes down before it gets shorter (duckUnder)
    const px = p.pos.x, py = p.pos.y + p.stepOff + tall, pz = p.pos.z, at = (yaw) => G.map.cameraClear(px, py, pz, yaw, O.elev + G.camDuck, O.R);
    const D = duckUnder((e) => G.map.cameraClear(px, py, pz, G.camYaw, e, O.R), O.elev, O.R, L, DUCK);
    // on the wrong side of a trunk or a wall (a stair wound round a tree turns him faster than the camera follows): it
    // swings round the short way to where the arm is free, unless the player has just put it there
    // (and for a while it follows his turns more closely: `camTight`)
    G.camTight = D.reach < O.R * L.swingBelow ? L.tight : Math.max(0, (G.camTight || 0) - dt);
    if (D.reach < O.R * L.swingBelow && !(G.camHold > 0) && !G.camLock && !lockT) {
      G.camYawTarget += clearSide(at, G.camYaw, D.reach, O.R, L) * L.swingRate * (1 - D.reach / O.R) * dt;
    }
    const fresh = G.camArm < 0;
    G.camDuck = fresh ? D.elev - O.elev : G.camDuck + (D.elev - O.elev - G.camDuck) * rateLerp(L.duckRate, dt);
    const arm = Math.max(C.minArm, D.reach);
    G.camArm = fresh ? arm : G.camArm + (arm - G.camArm) * Math.min(1, dt * (arm < G.camArm ? 14 : 2.5));
    const elev = O.elev + G.camDuck, R = Math.min(O.R, G.camArm);
    dist = R * Math.cos(elev); up = R * Math.sin(elev);
    // shortened by a wall behind him in the open, it looks down over his shoulder; under a roof there is no room for it
    if (R < O.R && G.camPitch > -0.1) {
      const more = Math.min(C.maxRise, (O.R - R) * C.armRise) * Math.max(0, 1 + G.camDuck * 8);
      for (let k = 1; k > 0 && !rise; k -= 0.25) if (more * k > 0.05 && G.map.cameraClear(px, py + up, pz, G.camYaw, Math.PI / 2, more * k + 0.3) >= more * k) rise = more * k;
    }
    G.camRise = fresh ? rise : G.camRise + (rise - G.camRise) * rateLerp(6, dt);
    rise = G.camRise;
  } else if (G.map.cameraReach) {
    // spring arm (the Glatorian Arena): the arm shortens so the camera stays over the floor, never in
    // the podium wall or the stands; it shortens fast, lengthens slowly, and the camera rises by part
    // of the length it lost, looking down over the fighter. Backed against the wall it swings (above).
    const px = p.pos.x, pz = p.pos.z, reach = G.map.cameraReach(px, pz, G.camYaw, dist);
    swing(reach, dist, (yaw) => G.map.cameraReach(px, pz, yaw, dist));
    const arm = Math.max(C.minArm, reach);
    G.camArm = G.camArm < 0 ? arm : G.camArm + (arm - G.camArm) * Math.min(1, dt * (arm < G.camArm ? 14 : 2.5));
    if (G.camArm < dist) { rise = Math.min(C.maxRise, (dist - G.camArm) * C.armRise); dist = G.camArm; }
  }
  // the fighter as he is drawn (his height eased over steps and pebbles: fighters.js easeStep), and the ground far below
  // him eased as well: it leaps where he falls past a ledge, and what looks at him must not
  const py = p.pos.y + p.stepOff;
  G.camGround = p.onGround || !(Math.abs(G.camGround - p.groundY) < 60) ? p.groundY : G.camGround + (p.groundY - G.camGround) * rateLerp(5, dt);
  const high = p.onGround ? 0 : Math.max(0, p.pos.y - G.camGround);
  const tx = p.pos.x + Math.sin(G.camYaw) * dist;
  const tz = p.pos.z + Math.cos(G.camYaw) * dist;
  let ty = py + rise + high * -0.4 + tall + up;
  const floor = Math.max(G.map.cameraFloor(tx, tz, ty), G.map.cameraFloor((tx + p.pos.x) / 2, (tz + p.pos.z) / 2, ty));
  G.camLift += (Math.max(0, floor - ty) - G.camLift) * rateLerp(5, dt);
  ty += G.camLift;
  if (G.map.cameraCeiling) ty = Math.min(ty, G.map.cameraCeiling(tx, tz));   // (under a cave's roof)
  camPos.set(tx, ty, tz);
  // the gameplay camera is smoothed on its own; a scripted shot is blended over it (no snaps in or out)
  // (per 60 Hz frame: followLerp a second plus followFloor a frame; over a frame of m 60 Hz frames, compounded)
  if (dt > 0) {
    const a = Math.min(1, (dt / frames(dt)) * cfg.camera.followLerp + cfg.camera.followFloor), c = G.gameCam;
    if (camWas.distanceToSquared(camPos) > 25) camWas.copy(camPos);   // (a new place, not a movement)
    c.set(follow(c.x, camWas.x, camPos.x, a, dt), follow(c.y, camWas.y, camPos.y, a, dt), follow(c.z, camWas.z, camPos.z, a, dt));
    camWas.copy(camPos);
    // (in a cave the way from one clear place to the next may still lead through a corner of the rock: drawn in before it)
    if (G.map.enclosed) {
      const dx = c.x - p.pos.x, dy = c.y - (py + tall), dz = c.z - p.pos.z, R = Math.hypot(dx, dy, dz), k = R > 0.5 ? G.map.cameraClear(p.pos.x, py + tall, p.pos.z, Math.atan2(dx, dz), Math.asin(dy / R), R) / R : 1;
      if (k < 1) { const q = Math.max(k, C.minArm / R); c.set(p.pos.x + dx * q, py + tall + dy * q, p.pos.z + dz * q); }
    }
  }
  camera.position.copy(G.gameCam);
  look.set(p.pos.x, py + high * 0.3 + tall + tiltLift(O.elev, O.view, dist) + cfg.camera.bossLook * G.bossZoom, p.pos.z);
  if (G.lockW > 0.001) look.lerp(G.lockFocus, G.lockLook * G.lockW); // locked: partway toward the target
  if (camOverride) {
    camera.position.lerp(camScript.set(camOverride.pos.x, camOverride.pos.y, camOverride.pos.z), camOverride.w);
    look.lerp(camScript.set(camOverride.look.x, camOverride.look.y, camOverride.look.z), camOverride.w);
  }
  camera.lookAt(look);
  if (G.camBlend && !G.camBlend.apply(camera, look, dt)) G.camBlend = null; // back from a cinematic ultimate, eased
  if (G.view) {
    // test/replay camera: fixed angle relative to the fighter's facing (set by the capture harness)
    const v = G.view, a = p.facing + v.rel;
    camera.position.set(p.pos.x + Math.sin(a) * v.dist, p.pos.y * v.follow + v.height + (v.ground ? p.groundY : 0), p.pos.z + Math.cos(a) * v.dist);
    camera.lookAt(p.pos.x, p.pos.y * v.follow + v.look + (v.ground ? p.groundY : 0), p.pos.z);
  }
  G.shake = Math.max(0, G.shake - dt * 2.5);
  if (G.shake > 0) {
    const s = G.shake * G.shake * 0.6;
    camera.position.x += (Math.random() - 0.5) * s;
    camera.position.y += (Math.random() - 0.5) * s;
    camera.rotation.z += (Math.random() - 0.5) * s * 0.05;
  }
  reticle.update(lockT, dt);
  G.map.update(dt, p.pos);
  fx.update(dt);
  fire.update(dt);
  if (!frozen) elements.update(dt, world);
  if (G.openWorld) stepWorld(dt, p);
  updateHud(dt);
}

/** One tick of whatever the current mode runs. */
function stepMode(dt, inp) {
  // a cinematic ultimate (or its special result) owns the frame; the pause menu holds it
  if (ultimates.running) {
    if (!(G.mode === 'paused' || (G.mode === 'vs' && vsMode.paused))) ultimates.step(dt);
    return;
  }
  if (G.mode === 'vs') { vsMode.step(dt, inp); return; }
  if (G.mode === 'select') stepShowcase(dt, true);
  else if (G.mode === 'location') stepShowcase(dt, false);
  else if (G.mode === 'intro') stepIntro(dt);
  else stepGame(dt, inp);
}

// ---------- the frame loop and THE PERFORMANCE MANAGER (perf/; CONFIG.perf; MATA_NUI_PERFORMANCE_OVERHAUL.md) ----------
const device = createDeviceBridge(window);
const pm = createPerfManager({ cfg: cfg.perf, bridge: device, store: journeyStore(), deviceClass: DEVICE });
const gpuTimer = createGpuTimer(renderer.getContext());
const gpuName = rendererName(renderer.getContext());
const lv = pm.levels();
let lastDrawn = 0, stillDrawn = false, stillDirty = false, shadowTick = 0, pixelRatioNow = 0, screenAwake = true;
/** A menu that freezes the scene: draw it once, then only when something on it changes (perf overhaul, audit 02 §7.2). */
const sceneStill = () => G.mode === 'paused' || G.mode === 'over' || (G.mode === 'vs' && vsMode.paused);
for (const ev of ['pointerup', 'click', 'keydown', 'resize']) window.addEventListener(ev, () => { stillDirty = true; }, true);
/** The drawing buffer's pixel ratio: the device's, capped by the quality ladder's resolution rungs. */
function applyPixelRatio(cap) {
  const pr = Math.min(window.devicePixelRatio || 1, cap);
  if (Math.abs(pr - pixelRatioNow) < 1e-3) return;
  pixelRatioNow = pr;
  renderer.setPixelRatio(pr);
  resize();
}
/** The quality ladder's rungs in force, applied: resolution, the island's quality, the shadow map's redraw rate. */
function applyLevels() {
  pm.levels(lv);
  levelsNow = lv;
  applyPixelRatio(lv.pixelRatio);
  if (G.map && G.map.setPerf) G.map.setPerf(lv);
}
applyLevels();
// the page hidden or the app sent to the background (Android onPause calls __pauseGame; onResume __resumeGame)
function sleepPage(on) {
  audio.sleep(on);
  if (!on) { clock.getDelta(); pm.grace(); stillDirty = true; lastDrawn = 0; }   // (the time away is no frame: not timed)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (G.mode === 'playing' || G.mode === 'vs') pause(true); sleepPage(true); } else sleepPage(false);
});
device.onResume(() => sleepPage(false));
{ const p0 = window.__pauseGame; window.__pauseGame = () => { p0(); sleepPage(true); }; }
device.onThermal(() => { pm.thermal.pollT = 0; });

// ---------- THE BENCHMARK (perf/benchmark.js; CONFIG.perf.bench): the pause menu's BENCHMARK, on the island ----------
const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev';   // (tools/build-web.mjs defines it)
let benchNoShadow = false, benchHeat0 = null;
const benchDrawn = { calls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0 };
const benchInp = { ...idleInput };                                    // (the fighter's input while it runs: nothing of the player's)
const benchHost = {
  place(stop) {
    const ok = stop.place ? window.__game.travel(stop.place) : window.__game.travel({ x: stop.x, z: stop.z, facing: stop.facing });
    if (ok && stop.facing !== undefined && stop.place) { G.player.facing = stop.facing; G.camYaw = G.camYawTarget = stop.facing + Math.PI; }
    if (ok && G.player.trav) G.player.trav.afterRecover();
    return ok;
  },
  yaw: () => G.camYaw,
  view(yaw) { G.camYaw = G.camYawTarget = yaw; },
  ab(name, on) {
    const m = G.map;
    switch (name) {
      case 'base': return true;
      case 'cover': if (!m.cover) return false; m.cover.setVisible(!on); return true;
      case 'props': if (!m.props) return false; m.props.group.visible = !on; return true;
      case 'structures': if (!m.structures) return false; m.structures.group.visible = !on; return true;
      case 'water': m.water.group.visible = !on; return true;
      case 'shadowpass': benchNoShadow = on; return true;
      case 'pixel1': pixelRatioNow = 0; applyPixelRatio(on ? 1 : lv.pixelRatio); return true;
      case 'lowq': if (!m.quality || !cfg.matanui.quality) return false; m.quality.q = m.quality.want = on ? cfg.matanui.quality.min : lv.q; return true;
      case 'order': if (!m.setDrawOrder) return false; m.setDrawOrder(!on); return true;
      case 'hwlayer': return device.available ? device.setHardwareLayer(!on) : false;
      // (0.39.2: what the owner's Tab S9 FE pays for, piece by piece)
      case 'terrain': if (!m.tiles) return false; m.tiles.group.visible = !on; return true;
      case 'horizonring': if (!m.props || !m.props.setRingOff) return false; m.props.setRingOff('horizon', on); return true;
      case 'farring': if (!m.props || !m.props.setRingOff) return false; m.props.setRingOff('far', on); return true;
      case 'landmarks': if (!m.landmarks) return false; m.landmarks.group.visible = !on; return true;
      // (0.39.3: the low class's half-precision ground against the 0.39.2 one - recompiled while it settles)
      case 'oldground': if (!m.material || DEVICE.name !== 'low') return false; setTerrainLite(!on); m.material.needsUpdate = true; return true;
      default: return false;
    }
  },
  drew() {
    const r = renderer.info.render;
    benchDrawn.calls = r.calls; benchDrawn.triangles = r.triangles; benchDrawn.shadowCalls = shadowInfo.calls; benchDrawn.shadowTriangles = shadowInfo.triangles;
    return benchDrawn;
  },
  gpu: () => (gpuTimer.available ? gpuTimer.last : -1),
};
const bench = createBenchmark({ cfg: cfg.perf.bench, host: benchHost, stallMs: cfg.perf.stallMs });
// the arena's (the horde): the fight where it stands, one thing off at a time (CONFIG.perf.benchArena)
let benchHideFighter = false, benchHideEnemies = false;
const arenaBenchHost = {
  place: () => !!G.player,
  yaw: () => G.camYaw,
  view: benchHost.view,
  ab(name, on) {
    const parts = G.map && G.map.bench;
    switch (name) {
      case 'base': case 'shadowpass': case 'pixel1': case 'hwlayer': return benchHost.ab(name, on);
      case 'hud': $('#hud').style.visibility = on ? 'hidden' : ''; return true;
      case 'hudfx': document.body.classList.toggle('bench-hudstill', on); return true;
      case 'fighters': benchHideFighter = on; if (!on && G.player) G.player.root.visible = true; return true;
      case 'enemies': benchHideEnemies = on; if (!on) for (const e of G.enemies) e.root.visible = true; return true;
      case 'arena': case 'sky': case 'dust':
        if (!parts || !parts[name]) return false;
        for (const o of parts[name]) o.visible = !on;
        return true;
      default: return false;
    }
  },
  drew: benchHost.drew,
  gpu: benchHost.gpu,
};
const benchA = createBenchmark({ cfg: cfg.perf.benchArena, host: arenaBenchHost, stallMs: cfg.perf.stallMs });
let curBench = bench;
const benchCfg = () => (curBench === benchA ? cfg.perf.benchArena : cfg.perf.bench);
const heatLine = () => (device.available ? `${device.thermalName(device.thermalStatus())} headroom ${device.thermalHeadroom(cfg.perf.thermal.forecast).toFixed(2)} battery ${device.batteryTemp()}C${device.charging() ? ' charging' : ''}` : 'n/a (browser)');
/** Start the route (from the pause menu, on the island). */
function startBench() {
  if (!G.map || !G.player || bench.running || benchA.running) return;
  if (G.openWorld && G.map.openWorld) curBench = bench;
  else if (!G.openWorld && G.mode === 'paused') curBench = benchA;   // (the horde: the fight where it stands)
  else return;
  benchHeat0 = heatLine();
  pm.setBenchmark(true);
  // (every refresh the display offers: on a 120 Hz phone frames shorter than 16.7 ms show too)
  if (device.available) { const r = device.refreshRates(); if (r.length) device.setFrameRate(r[r.length - 1]); }
  pause(false);
  curBench.start();
  $('#bench-banner').hidden = false;
}
/** Stop it part-way (its banner tapped) or at its end: the mode's pacing back, the results shown. */
function endBench(finished) {
  const bench = curBench;
  if (bench.running) bench.stop();
  benchNoShadow = false; benchHideFighter = benchHideEnemies = false;
  pm.setBenchmark(false);
  applyLevels();
  $('#bench-banner').hidden = true;
  if (!finished) return;
  const c = renderer.domElement, info = device.deviceInfo();
  const text = bench.report([
    `BIONICLE ITALIA: BRAWLERS - benchmark - build ${BUILD}`,
    info ? `phone: ${info.manufacturer} ${info.model} (${info.socManufacturer || ''} ${info.socModel || info.hardware || ''}) Android ${info.release} (SDK ${info.sdk})` : `browser: ${navigator.userAgent}`,
    `GPU: ${gpuName}${gpuTimer.available ? '' : ' (no GPU timer)'}; device class ${DEVICE.name} (${DEVICE.why}); MSAA ${DEVICE.msaa ? 'on' : 'off'}; ladder started on rung ${pm.ladder.start}`,
    `memory at end: ${memLine()}`,
    `island textures: ${G.worldTextures ? (G.worldTextures.kind === 'astc' ? `ASTC pack (${G.worldTextures.mb} MB on the GPU)` : 'RGBA8 (the decoded originals)') : 'n/a'}`,
    `display ${pm.pacer.refreshRate.toFixed(0)} Hz, every refresh drawn; buffer ${c.width}x${c.height} @${renderer.getPixelRatio().toFixed(2)}; mode ${cfg.perf.modes[pm.mode].label}; fighter ${G.charId}${G.map.sky ? `; hour ${G.map.sky.hour.toFixed(1)}` : ''}`,
    `heat at start: ${benchHeat0}`,
    `heat at end:   ${heatLine()}`,
    `${bench === benchA ? `arena benchmark, wave ${G.wave}, ${G.enemies.filter((e) => e.alive).length} enemies` : 'route'} ${Math.round(benchSeconds(benchCfg()))} s; ms = mean frame time; st = frames over ${cfg.perf.stallMs} ms; calls and tris: main pass; shC/shT: shadow pass`,
  ]);
  // (the machine-readable copy rides at the end of the same text, so the share sheet and the clipboard carry both)
  const json = bench.json(text.split('\n').slice(0, 8));
  const full = `${text}\n\n--- JSON ---\n${json}`;
  try { localStorage.setItem(benchCfg().storeKey, full); localStorage.setItem(`${benchCfg().storeKey}.json`, json); } catch (_) { /* storage unavailable */ }
  $('#bench-text').textContent = text;
  $('#bench-text').dataset.full = full;   // (copied and shared with its JSON; shown without)
  pause(true);
  setScreen('bench-result');
}
tap('#btn-bench', startBench);
tap('#bench-banner', () => endBench(false));
tap('#bench-close', () => setScreen('pause'));
tap('#bench-copy', () => { const t = $('#bench-text').dataset.full || $('#bench-text').textContent; try { navigator.clipboard.writeText(t); $('#bench-copy').textContent = 'COPIED'; } catch (_) { /* no clipboard */ } });
tap('#bench-share', () => { const t = $('#bench-text').dataset.full || $('#bench-text').textContent; if (!device.share(t)) { try { navigator.clipboard.writeText(t); $('#bench-share').textContent = 'COPIED'; } catch (_) { /* no clipboard */ } } });
// the MODE button: BATTERY SAVER / BALANCED / PERFORMANCE in turn (remembered)
const modeLabel = () => { $('#btn-mode').textContent = `MODE: ${cfg.perf.modes[pm.mode].label}`; };
tap('#btn-mode', () => { pm.cycleMode(); applyLevels(); modeLabel(); });
modeLabel();
// the STYLE button (the semi-stylized proof of concept, design/mata-nui/STYLIZED_POC.md): OFF / TERRAIN / +FLORA /
// +LIGHT in turn, on the island only (remembered; each change recompiles the island's shaders once)
const styleLabel = () => {
  const st = G.map && G.map.style;
  $('#btn-style').hidden = !st;
  if (st) $('#btn-style').textContent = `STYLE: ${STYLE_NAMES[st.level]}`;
};
tap('#btn-style', () => { const st = G.map && G.map.style; if (st) { st.set(nextStyle(st.level)); styleLabel(); } });

function frame(now) {
  requestAnimationFrame(frame);
  // a test harness is stepping the game (the time it holds the loop is no frame: the first one after it is not timed)
  if (window.__game && window.__game.manual) { lastDrawn = 0; return; }
  if (!pm.tick(now)) return;                          // paced: not this refresh
  const t0 = performance.now();
  const ms = lastDrawn ? now - lastDrawn : 0;
  lastDrawn = now;
  clock.getDelta();
  const raw = pm.step(ms) / 1000, dt = Math.min(raw, 1 / 20);   // (whole refreshes, not the callback's wobbling clock: pacer.js)
  pm.pollThermal(raw);
  let inp = input.poll(dt);                           // (dt: the Q/R camera turn per second, not per frame: timestep.js)
  if (curBench.running) {
    inp = curBench.input(benchInp);
    if (G.mode !== 'playing') endBench(false);      // (left the island, or paused by the system: stopped)
    else if (curBench === benchA && G.player) {      // (the arena's: the player unhurt, the hidden stay hidden)
      G.player.invuln = Math.max(G.player.invuln || 0, 0.5);
      if (benchHideFighter) G.player.root.visible = false;
      if (benchHideEnemies) for (const e of G.enemies) e.root.visible = false;
    }
  }
  // the screen kept on while the game plays itself (play, VS, the intro); in menus the phone's own timeout applies
  const awake = (G.mode === 'playing' || G.mode === 'vs' || G.mode === 'intro') && !sceneStill();
  if (awake !== screenAwake) { screenAwake = awake; device.setKeepScreenOn(awake); }
  if (G.mode === 'title' || G.mode === 'loading') { input.consume(); stillDrawn = false; return; } // the opaque main menu (or loading screen) hides the 3D scene: skip it
  // a frozen scene (pause, game over) is drawn once; the menu's own taps redraw it (the hour, the debug views)
  if (sceneStill() && !ultimates.running) {
    if (stillDrawn && !stillDirty) { input.consume(); return; }
    stillDrawn = true; stillDirty = false;
  } else if (stillDrawn) { stillDrawn = false; pm.grace(); }
  stepMode(dt, inp);
  renderFrame();
  input.consume();
  // the ladder follows the frames of play only (not menus, not the first frames back)
  if (G.mode === 'playing' || G.mode === 'vs') {
    const late = pm.frameDone(ms), cpu = performance.now() - t0;
    if (pm.ladder.level !== lv.level) applyLevels();
    perf.frame(ms, cpu, late);
    if (curBench.running) {
      curBench.frame(ms, cpu, late);
      const w = curBench.where;
      if (curBench.done) endBench(true);
      else if (w.index !== benchShown) { benchShown = w.index; $('#bench-banner').textContent = `BENCHMARK ${w.stop}${w.name ? ` ${w.name.toUpperCase()}` : ''} - ${Math.ceil(curBench.left)} s - TAP TO STOP`; }
    }
  }
}
let benchShown = -1;
/** Draw the frame: the arena, or a cinematic's separate scene (the planet); then its screen-space passes. */
function renderFrame() {
  const v = ultimates.view();
  if (!v && G.map && G.map.beforeRender) G.map.beforeRender(camera);
  syncReflections(G.map && G.map.reflect);
  if (colView.on) colView.update(!v && G.map && G.map.openWorld && G.player ? G.map.ground : null, G.player && G.player.pos);
  // the sun's shadow map redrawn every frame, or every n-th on the ladder's shadow rung (the map in between is the
  // last one drawn: the light moves 0.125 degrees a second, a fighter's shadow trails by at most n-1 frames)
  const sm = renderer.shadowMap;
  if (benchNoShadow) { sm.autoUpdate = false; sm.needsUpdate = false; }          // (the benchmark's A/B: the shadow pass skipped)
  else if (G.map && G.map.keptSun) sm.autoUpdate = true;                          // (the island: only the fighters are drawn, perf/shadowCache.js - his own shade is then never a frame behind his limbs)
  else if (lv.shadowEvery > 1 && !(window.__game && window.__game.manual)) {
    sm.autoUpdate = false;
    if (++shadowTick >= lv.shadowEvery) { shadowTick = 0; sm.needsUpdate = true; }
  } else sm.autoUpdate = true;
  // (and the fighter's own shading under a map drawn before he moved on: perf/shadowLag.js)
  if (G.player) {
    if (sm.autoUpdate || sm.needsUpdate || !G.openWorld) { shadowAt.copy(G.player.root.position); shadowLag.value.set(0, 0, 0); }
    else { shadowLag.value.subVectors(G.player.root.position, shadowAt); if (shadowLag.value.lengthSq() > 9) shadowLag.value.set(0, 0, 0); }
  }
  const timed = perf.on || curBench.running;
  if (timed) gpuTimer.begin();
  renderer.render(v ? v.scene : scene, v ? v.camera : camera);
  if (timed) { gpuTimer.end(); perf.drew(renderer.info.render, shadowInfo); }
  if (ultimates.active) ultimates.postRender(renderer);
}
setScreen('title');
frame();

// ---------- automated smoke tests / animation capture ----------
let gizmos = null, gizmoSlot = 0; // WEAPON DEBUG gizmos (development only)
window.__game = {
  vs: vsMode,
  /** THE PERFORMANCE MANAGER and THE BENCHMARK (perf/; tests, the checks): the manager, the levels in force, the route. */
  perfManager: { pm, bench, benchArena: benchA, levels: lv, device, startBench, endBench, get shadowInfo() { return shadowInfo; }, get pixelRatio() { return renderer.getPixelRatio(); } },
  /** The cinematic ultimate framework, its browser kit, INFERNO SLAM's space scene (tests, captures). */
  ultimates, ultKit,
  get planetView() { return planetView; },
  G, world, CONFIG, ROSTER, LOCATIONS, spawnTonua, spawnBohrok, elements, newGame, showSelect, select, fire,
  confirmFighter, skipIntro, showLocations, focusLocation, fightAt, maps,
  /** MATA NUI (tests, captures): load the island, enter it (at a landmark's id or { x, z }), move the fighter there. */
  loadMataNui, loadOnu, enterWorld, crossWorld, saveJourney,
  /**
   * THE TRAVERSAL (tests, the debug view): its state, the route spots (routesData.js) and a teleport to one, the routes,
   * the HUD switch, the debug view on / off.
   */
  trav: {
    debug(on) { return toggleTravDebug(on); },
    get state() {
      const p = G.player, T = p && p.trav;
      if (!T) return null;
      return { mode: T.mode, airKind: T.airKind, active: T.active, explore: T.explore, sprint: T.sprint, speed: T.speed, avail: { ...T.avail }, fluid: { ...T.fl },
        heat: T.heat, vitT: T.vitT, land: T.dbg.land, impact: T.dbg.impact, plan: T.dbg.plan, vault: T.dbg.vault ? { ok: T.dbg.vault.ok, kind: T.dbg.vault.kind, reason: T.dbg.vault.reason, h: T.dbg.vault.h } : null,
        state: p.state, pos: { x: p.pos.x, y: p.pos.y, z: p.pos.z }, facing: p.facing, hp: p.hp, maxHp: p.maxHp, onGround: p.onGround,
        weaponShown: p.weapon && p.weapon.prop ? p.weapon.prop.visible : null, engaged: modeSwitch.engaged, why: modeSwitch.why, hudExplore: !!shown.explore,
        trail: [...T.dbg.trail], recovered: T.dbg.recovered };
    },
    /** The teleport spots: the places the checks visit - the base spots, and one at the foot of each surveyed natural climb and before each obstacle (network.js). */
    get spots() { return (maps.matanui && maps.matanui.traversal && maps.matanui.traversal.spots) || TRAVERSAL_ROUTES.spots; },
    /** The surveyed natural climbs and obstacles (traverse.json), for the developer's route tour (F6, then PAGE DOWN / PAGE UP). */
    routeList() { return (maps.matanui && maps.matanui.traversal && maps.matanui.traversal.list) || []; },
    get routes() { return G.map && G.map.traversal ? G.map.traversal.routes : null; },
    modeSwitch,
    /** Put the fighter at a spot (a base spot of routesData.js, or a surveyed climb's or obstacle's id); in deep water, at its surface. */
    teleport(id) {
      const S = this.spots[id], map = G.map, p = G.player, R = this.routes;
      if (!S || !map || !map.openWorld || !p || !R) return false;
      let x = S.x, z = S.z, facing = S.facing || 0, y = S.y;
      if (S.face) {
        const f = R.faces.find((q) => q.id === S.face);
        if (!f) return false;
        x = (f.ax + f.bx) / 2 + f.nx * S.back; z = (f.az + f.bz) / 2 + f.nz * S.back; facing = f.facing; y = f.y0 + 1;
      } else if (S.ladder) {
        const l = R.ladders.find((q) => q.id === S.ladder);
        if (!l) return false;
        x = l.foot.x - l.fx * S.back; z = l.foot.z - l.fz * S.back; facing = l.facing; y = l.foot.y + 1;
      }
      const w = fluidHere(map.ground, x, z, y !== undefined ? y : map.ground.terrain(x, z) + 50);
      // in the air (`air`: he falls from y) or in deep water (at its surface): put there as he is, no ground sought
      const put = (py, groundY) => {
        p.pos.set(x, py, z); p.vel.set(0, 0, 0); p.facing = facing; p.onGround = false; p.groundY = groundY;
        p.sync(); map.prepare(x, z, py);
        G.camYaw = G.camYawTarget = facing + Math.PI; G.camArm = -1; G.camLift = 0; G.camPitch = G.camPitchTarget = 0;
        G.gameCam.set(x + Math.sin(G.camYaw) * cfg.camera.distance, py + cfg.camera.height, z + Math.cos(G.camYaw) * cfg.camera.distance);
      };
      if (S.air && y !== undefined) put(y, map.ground.height(x, z, y));
      else if ((w.kind === 1 || w.kind === 3) && w.depth > cfg.traversal.water.swim * p.height) put(w.level - 0.4, w.level - 0.4);
      else if (!window.__game.travel({ x, z, y, facing, exact: !!S.exact })) return false;
      if (p.trav) p.trav.afterRecover();
      return true;
    },
  },
  /**
   * To a place on the open island: a landmark's name, or { x, z, y?, facing?, exact? } - the nearest ground a fighter
   * walks on there (map.standNear), or with `exact` that very spot however steep its ground (map.standAt; the nearest
   * if it is in a solid).
   */
  travel(to) {
    const map = G.map, p = G.player;
    if (!map || !map.openWorld || !p) return false;
    const s = typeof to === 'string' ? landmarkPlace(map, to) : (to.exact && map.standAt(to.x, to.z, to.y)) || map.standNear(to.x, to.z, to.y);
    if (!s) return false;
    p.pos.set(s.x, s.y, s.z); p.vel.set(0, 0, 0); p.groundY = s.y; p.onGround = true;
    if (to && to.facing !== undefined) p.facing = to.facing;
    p.sync();
    map.prepare(s.x, s.z, s.y);
    G.camArm = -1; G.camLift = 0; G.camPitch = G.camPitchTarget = 0;
    G.camYaw = G.camYawTarget = p.facing + Math.PI;
    G.gameCam.set(p.pos.x + Math.sin(G.camYaw) * cfg.camera.distance, p.pos.y + cfg.camera.height, p.pos.z + Math.cos(G.camYaw) * cfg.camera.distance);
    return true;
  },
  /**
   * SCALE STUDIES (captures: tools/matanui/scale.cjs). Figures and shapes that stand on the current map without
   * taking part in the game: another fighter beside the player, the small robot as a villager-sized figure,
   * shapes of known size. `clear()` takes them all away.
   */
  stage: {
    figures: [], shapes: [],
    figure(id, x, z, facing = 0) {
      const f = id === 'tonua' ? new Tonua(cfg.tonua) : createFighter(id), y = G.map.groundHeight(x, z);
      const put = () => { f.pos.set(x, y, z); f.vel.set(0, 0, 0); f.groundY = y; f.onGround = true; f.facing = facing; f.root.position.set(x, y, z); f.root.rotation.y = facing; if (f.sync) f.sync(); };
      put();
      scene.add(f.root);
      if (id !== 'tonua') for (let i = 0; i < 40; i++) f.update(1 / 60, idleInput, facing + Math.PI, world);   // (its idle stance)
      put();
      this.figures.push(f);
      return f;
    },
    add(object) { scene.add(object); this.shapes.push(object); return object; },
    clear() {
      for (const f of this.figures) { scene.remove(f.root); if (f.dispose) f.dispose(); }
      for (const o of this.shapes) scene.remove(o);
      this.figures.length = 0; this.shapes.length = 0;
    },
  },
  THREE,
  worldMap, openMap, closeMap,
  get intro() { return intro; },
  get showcases() { return showcases; },
  get throne() { return throne; },
  get locationPreviews() { return locPreviews; },
  get encounter() { return encounter; },
  get bossFx() { return bossFx; },
  get sidorakTemplate() { return sidorakTpl; },
  /** Test harness: jump straight to the boss wave (it starts after a short break). */
  startBoss() { G.wave = cfg.waves.boss.first - 1; G.waveActive = false; G.toSpawn = []; G.noWaves = false; G.breakT = 0.05; for (const e of G.enemies) { e.alive = false; e.removed = true; } },
  /** THE GREATSWORD (tests): the manifestation now, the pickup, a weapon for a fighter, the templates' grips. */
  manifestNow() { if (G.mode === 'playing' && G.player && !G.weaponEvent) { G.manifested = false; return startManifestation(); } return null; },
  startPickup, createWeapon, placePickup: (s) => placePickup(cfg.weapons.greatsword, s),
  get pickup() { return G.pickup; },
  get weaponEvent() { return G.weaponEvent; },
  get pickupScene() { return G.pickupScene; },
  get weaponTemplates() { return weaponTpl; },
  get dreadnoughtGrips() { return dreadTpl && dreadTpl.grips; },
  /**
   * WEAPON DEBUG (development): gizmos drawn on the inspected fighter - hand frames, the weapon's pivot and
   * grip points, handle and blade, the blade's recent sweep (red while it can strike), struck enemies, the
   * block's coverage. `slot`: in VS MODE, which fighter (0 / 1).
   */
  debugWeapon(on = true, slot = 0) {
    if (on && !gizmos) gizmos = new WeaponGizmos(scene);
    if (!on && gizmos) { gizmos.dispose(); gizmos = null; }
    gizmoSlot = slot;
    return !!gizmos;
  },
  get gizmos() { return gizmos; },
  /**
   * THE LAB: an isolated animation environment - Dreadnought alone in the arena (no waves), armed, the HUD
   * hidden, optionally ringed by passive Bohrok dummies ({ a: rad from his facing, d: m, kind? }: they
   * stand, take hits and never attack) and the debug gizmos on. Every action can be played and captured
   * from any angle (orbit / step) without interruption.
   */
  lab({ armed = true, dummies = [], hud = false, debug = true, variant = 'greatsword' } = {}) {
    newGame('dreadnought', 'glatorian'); G.noWaves = true; skipIntro();
    const p = G.player;
    if (armed && !p.weapon) p.equipWeapon(createWeapon(variant), { grip: 'rest', immediate: true });
    for (const d of dummies) {
      spawnBohrok(d.kind || 'lehvak');
      const e = G.enemies[G.enemies.length - 1];
      if (!e) continue;
      const a = p.facing + (d.a || 0), x = p.pos.x + Math.sin(a) * d.d, z = p.pos.z + Math.cos(a) * d.d;
      e.pos.set(x, G.map.groundHeight(x, z), z);
      e.groundY = e.pos.y; e.spawnY = e.pos.y;
      e.facing = Math.atan2(p.pos.x - x, p.pos.z - z);
      e.passive = true; e.targetable = true;
      e.setState('idle');
      e.sync();
    }
    const h = document.getElementById('hud'); if (h) h.style.display = hud ? '' : 'none';
    this.debugWeapon(debug, 0);
    for (let k = 0; k < 6; k++) this.step(1);
    return p;
  },
  /** Look-dev: the showcase fighter `id` armed (or disarmed) with the greatsword. */
  armShowcase(id = 'dreadnought', on = true) { const f = showcases[id]; if (!f || !f.equipWeapon) return false; if (on && !f.weapon) f.equipWeapon(createWeapon('greatsword'), { grip: 'rest', immediate: true }); else if (!on && f.weapon) f.unequipWeapon().dispose(); return true; },
  get bohrokTemplates() { return bohrokTpl; },
  manual: false,
  /** The developer performance overlay (perfOverlay.js). */
  perf,
  /** The developer collision view (world/collisionView.js). */
  collisionView: colView,
  get ready() { return assetsReady; },
  /** Test harness: block until the GPU has finished all queued work (real render cost per frame). */
  finishGL() { renderer.getContext().finish(); },
  /** Renderer counters for performance checks (draw calls, programs, live GPU objects). */
  renderStats() { const i = renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, shadowCalls: shadowInfo.calls, shadowTriangles: shadowInfo.triangles, programs: i.programs ? i.programs.length : 0, geometries: i.memory.geometries, textures: i.memory.textures, sceneChildren: scene.children.length }; },
  /** Live shader programs (name + usage) to spot mid-fight compiles. */
  programs() { return (renderer.info.programs || []).map((q) => `${q.name}#${q.id} x${q.usedTimes} ${q.cacheKey.replace(/\s+/g, "")}`); },
  /** The scene (leak hunting: which objects / geometries a mode leaves behind). */
  get scene() { return scene; },
  /** The renderer (the rendering-budget measurement switches its shadow pass: tools/matanui/budget.cjs). */
  get renderer() { return renderer; },
  /** The camera (close-up captures in tests). */
  get camera() { return camera; },
  /** The horde's target lock-on and its reticle (tests). */
  get lockOn() { return lockOn; },
  get reticle() { return reticle; },
  get skinned() { return !!toakuTpl; },
  get tahuLoaded() { return !!tahuTpl; },
  get dreadnoughtLoaded() { return !!dreadTpl; },
  /** The shared material of a fighter's model (for look-dev captures). */
  charMaterial(id) { const t = id === 'tahu' ? tahuTpl : id === 'dreadnought' ? dreadTpl : toakuTpl; let m = null; if (t) t.scene.traverse((o) => { if (o.isMesh && !m) m = o.material; }); return m; },
  /** Draw the frame as it stands (a capture's own camera, nothing stepped). */
  renderOnly() { renderFrame(); },
  /**
   * Development and test only (tools/matanui/freecam.cjs --fast): a lighter picture to look at on a machine with no
   * GPU. `shadows: false` skips the sun's shadow pass and fades its shadows out (a uniform: no shader is rebuilt);
   * `true` puts both back. Nothing in the game calls it; the shipped game draws as before.
   */
  devPreview({ shadows = true } = {}) {
    benchNoShadow = !shadows;
    scene.traverse((o) => {
      if (!o.isLight || !o.castShadow || !o.shadow) return;
      if (o.userData.devShadow === undefined) o.userData.devShadow = o.shadow.intensity;
      o.shadow.intensity = shadows ? o.userData.devShadow : 0;
    });
    return true;
  },
  /** THE KEPT SHADOWS (perf/shadowCache.js) and whether frames stepped by hand draw them in slices, as play does (checks). */
  shadowCache, shadowSlices: false,
  /** Step `frames` fixed ticks with the given input (edge-triggered actions fire on the first tick), then render. */
  step(frames = 1, inp = {}, fps = 60) {
    for (let i = 0; i < frames; i++) {
      const tickInput = { ...idleInput, ...inp };
      if (i > 0) { tickInput.punch = false; tickInput.kick = false; tickInput.grab = false; tickInput.jump = false; tickInput.dodge = false; tickInput.special = false; tickInput.overflow = false; tickInput.ultimate = false; tickInput.lock = false; tickInput.lockPrev = false; tickInput.lockNext = false; tickInput.pickup = false; tickInput.sprint = false; tickInput.climb = false; tickInput.vault = false; }
      if (G.mode === 'title') stepShowcase(1 / fps, true);
      else stepMode(1 / fps, tickInput);
    }
    if (gizmos) { const f = G.mode === 'vs' ? (vsMode.match && vsMode.match.fighters[gizmoSlot]) : G.player; if (f) gizmos.update(f, 1 / fps); }
    const t0 = performance.now();
    renderFrame();
    G.lastRenderMs = performance.now() - t0; // test-harness timing only (the real frame loop is untouched)
  },
  /** Place the chase camera at an angle relative to the fighter's facing (0 = behind, PI/2 = side). */
  orbit(rel, dist = cfg.camera.distance, height = cfg.camera.height) {
    const p = G.player;
    G.camYaw = G.camYawTarget = p.facing + Math.PI + rel;
    camera.position.set(p.pos.x + Math.sin(G.camYaw) * dist, p.pos.y + height, p.pos.z + Math.cos(G.camYaw) * dist);
    G.gameCam.copy(camera.position);
    camera.lookAt(p.pos.x, p.pos.y + cfg.camera.lookHeight, p.pos.z);
    renderer.render(scene, camera);
  },
};
