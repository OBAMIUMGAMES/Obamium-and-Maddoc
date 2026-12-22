/**
 * THE STILL WORLD'S SHADOWS, KEPT (design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "The shadow map kept"). The sun's shadow
 * map was drawn anew from every tree, rock and wall round the player, every frame or every other: 270-460 thousand
 * triangles on the owner's tablet, 11.9 ms of a frame of 32 at Fau Swamp - and none of them moves.
 *
 * Here what stands still is drawn into a map of its own and kept. Each time the shadow map is wanted that one is copied
 * into it and only what moves (the fighters) is drawn over the copy. As the player walks, the next still map is drawn
 * for where he is heading, a slice of `slice` triangles at a time, and takes over when it is whole: no frame ever draws
 * them all. The light turns (0.125 degrees a second): the map is drawn again each time it has turned `turn` degrees.
 *
 * The kept map lies up to `half - inner` m off the player. It is that much larger than the square its shadows are shown
 * in, which follows him smoothly: lowShaders.js fadeShadowEdge thins them out round HIM, by the offset packed into the
 * light's shadow intensity (packShift).
 *
 * wantsMap(), packShift() and slicesOf() are pure (tests/unit/perf/shadow-cache.test.mjs).
 */
import * as THREE from 'three';

/** Steps of the packed offset: a map's side in this many parts, `SHIFT_MOST` of them to each side. */
export const SHIFT_STEPS = 2048, SHIFT_MOST = 255;

/**
 * The shown square's offset in the map (u, v: shares of its side) in one number above the light's own intensity (0..1):
 * twice a whole number, plus the intensity. 0 with nothing packed: the square is the map itself.
 */
export function packShift(u, v, intensity) {
  const q = (a) => Math.max(-SHIFT_MOST, Math.min(SHIFT_MOST, Math.round(a * SHIFT_STEPS))) + SHIFT_MOST + 1;
  return (q(u) * 512 + q(v)) * 2 + intensity;
}

/**
 * What to do about the still map: 'none' (it serves), 'slice' (draw the next one, or go on with it), or 'now' (it no
 * longer serves: finish one this frame).
 * @param {{off:number, turned:number, building:boolean, whole:boolean}} s `off` m from the player to the kept map's
 *   middle, `turned` degrees its light has turned since, `building` another is under way, `whole` there is one at all
 * @param {{start:number, slack:number, turn:number, jump:number}} c
 */
export function wantsMap(s, c) {
  if (!s.whole || s.off > c.slack || s.turned > c.jump) return 'now';
  return s.building || s.off > c.start || s.turned > c.turn ? 'slice' : 'none';
}

/** `items` ({tris}) in order, in runs of at most `most` triangles each (a bigger one alone). */
export function slicesOf(items, most) {
  const out = [];
  let run = null, n = 0;
  for (const it of items) {
    if (!run || n + it.tris > most) { run = []; out.push(run); n = 0; }
    run.push(it); n += it.tris;
  }
  return out;
}

const trianglesOf = (m) => {
  const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3;
  return n * (m.isInstancedMesh ? Math.min(m.count || Infinity, m.userData.shadow ?? m.userData.cast ?? m.count) : 1);
};

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {(lights:THREE.Light[], root:object, camera:THREE.Camera) => void} draw three's own shadow pass (WebGLShadowMap.render)
 * @param {{half:number, inner:number, distance:number, size:number, cache:object}} cfg CONFIG.matanui.atmosphere.shadow
 */
export function createShadowCache(renderer, draw, cfg) {
  const c = cfg.cache, texel = (cfg.half * 2) / cfg.size;
  const target = () => new THREE.WebGLRenderTarget(cfg.size, cfg.size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const make = () => ({ rt: target(), at: new THREE.Vector3(), dir: new THREE.Vector3(), whole: false });
  let front = null, back = null, building = null;                  // (building: {slices, next})
  const at = new THREE.Vector3(), dir = new THREE.Vector3(), was = new THREE.Vector3(), step = new THREE.Vector3(), lead = new THREE.Vector3();
  const right = new THREE.Vector3(), up = new THREE.Vector3(), d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const lightWas = new THREE.Matrix4(), aimWas = new THREE.Matrix4();
  const root = { visible: true, layers: new THREE.Layers(), children: [] };
  const stats = { maps: 0, slices: 0, whole: 0, still: 0 };         // (`whole`: maps drawn in one frame; `still`: triangles in the last)
  let last = -1;

  const axes = (z) => { right.crossVectors(UP, z); if (right.lengthSq() < 1e-8) right.set(1, 0, 0); right.normalize(); up.crossVectors(z, right).normalize(); };
  /** m across the light between the player and a map's middle, by the map's own axes (also: `uv`, shares of its side). */
  const offset = (map) => { axes(map.dir); d.subVectors(at, map.at); return Math.max(Math.abs(d.dot(right)), Math.abs(d.dot(up))); };

  /** Everything still that casts, under `world` (its own children after it: none of them casts twice). */
  function casters(world, out) {
    if (!world.visible) return out;
    if (world.isMesh && world.castShadow && world.layers.test(root.layers)) { const tris = trianglesOf(world); if (tris > 0) out.push({ mesh: world, tris }); }
    for (const k of world.children) casters(k, out);
    return out;
  }
  /** Three's pass over `list`, the light at `map`'s place, into `rt`; what is there stays unless `clear`. */
  function pass(light, map, rt, list, camera, clear) {
    const kept = renderer.clear, sm = light.shadow;
    light.matrixWorld.setPosition(d.copy(map.dir).multiplyScalar(cfg.distance).add(map.at));
    light.target.matrixWorld.setPosition(map.at);
    root.children = list;
    sm.map = rt;
    if (!clear) renderer.clear = () => {};
    try { renderer.shadowMap.needsUpdate = true; draw([light], root, camera); } finally { renderer.clear = kept; root.children = []; }
  }
  function copy(from, to) {
    const gl = renderer.getContext(), P = renderer.properties, st = renderer.state, n = cfg.size;
    st.setScissorTest(false);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, P.get(from).__webglFramebuffer);
    st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.get(to).__webglFramebuffer);
    gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  /** Begin the next still map, `ahead` m or less in front of the player, on the map's own grid of texels. */
  function begin(world, ahead) {
    back.dir.copy(dir);
    axes(dir);
    lead.copy(step).multiplyScalar(c.frames);
    if (lead.length() > ahead) lead.setLength(ahead);
    lead.add(at);
    const r = lead.dot(right), u = lead.dot(up);
    back.at.copy(lead).addScaledVector(right, Math.round(r / texel) * texel - r).addScaledVector(up, Math.round(u / texel) * texel - u);
    const list = casters(world, []);
    stats.still = list.reduce((t, i) => t + i.tris, 0);
    building = { slices: slicesOf(list, c.slice), next: 0 };
    if (!building.slices.length) building.slices.push([]);
  }
  /** Draw the next slice, or all that are left; a whole map takes over. */
  function go(light, camera, all) {
    const n = building.slices.length;
    do {
      const s = building.slices[building.next];
      // (a caster let go since the map was begun is left out: its arrays may be gone)
      pass(light, back, back.rt, s.map((i) => i.mesh).filter((m) => m.parent && m.visible), camera, building.next === 0);
      building.next++; stats.slices++;
    } while (all && building.next < n);
    if (building.next < n) return;
    const t = front; front = back; back = t; front.whole = true; building = null; stats.maps++;
  }

  return {
    stats,
    /** Whether the kept map is the one for `light` in the frame three is drawing. */
    serves: (lights, light) => !!light && lights.length === 1 && lights[0] === light,
    /** Forget the kept maps' pictures (a new place, a new world: the next frame draws one whole). */
    drop() { if (front) front.whole = false; building = null; last = -1; },
    /**
     * Draw the sun's shadow map for this frame.
     * @param {THREE.DirectionalLight} light the sun, placed for the player this frame
     * @param {THREE.Object3D} world what stands still (all under it that casts)
     * @param {THREE.Object3D} scene whose other children move
     * @param {{once?:boolean}} [o] `once`: never in slices (a frame drawn by hand: the same picture every time)
     */
    render(light, world, scene, camera, o = {}) {
      const S = light.shadow;
      if (!front) { front = make(); back = make(); renderer.initRenderTarget(front.rt); renderer.initRenderTarget(back.rt); }
      if (!S.map || S.map.width !== cfg.size) { if (S.map) S.map.dispose(); S.map = target(); renderer.initRenderTarget(S.map); S.camera.updateProjectionMatrix(); }
      const map = S.map;
      lightWas.copy(light.matrixWorld); aimWas.copy(light.target.matrixWorld);
      at.setFromMatrixPosition(aimWas);
      dir.setFromMatrixPosition(lightWas).sub(at).normalize();
      if (last >= 0) step.subVectors(at, was); else step.set(0, 0, 0);
      if (step.length() > 2) step.set(0, 0, 0);                    // (put down somewhere else: not a stride)
      was.copy(at); last = 0;

      const off = front.whole ? offset(front) : 0, turned = front.whole ? Math.acos(Math.min(1, front.dir.dot(dir))) * 180 / Math.PI : 0;
      let what = wantsMap({ off, turned, building: !!building, whole: front.whole }, c);
      if (o.once && what === 'slice') what = 'now';
      if (what === 'now') {
        // (the one under way does if it is for here; else one for this very spot)
        const near = building && !o.once && offset(back) < c.start && back.dir.dot(dir) > Math.cos(c.jump * Math.PI / 180);
        if (!near) begin(world, 0);
        stats.whole++;
        go(light, camera, true);
      } else if (what === 'slice') {
        if (!building) begin(world, c.lead);
        go(light, camera, false);
      }

      copy(front.rt, map);
      pass(light, front, map, scene.children.filter((k) => k !== world && !k.isLight && k.visible), camera, false);
      light.matrixWorld.copy(lightWas); light.target.matrixWorld.copy(aimWas);
      offset(front);
      S.intensity = packShift(d.dot(right) / (cfg.half * 2), d.dot(up) / (cfg.half * 2), 1);
    },
    dispose() { for (const m of [front, back]) if (m) m.rt.dispose(); front = back = building = null; last = -1; },
  };
}
