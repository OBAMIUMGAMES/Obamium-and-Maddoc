/**
 * Browser services the game modes' ultimate hosts share (main.js horde, vsMode.js duels; design/ultimates.md):
 *   overlay   the screen layer (#ult-fx): flash, fade, tint, vignette, letterbox bars, caption - tweened on
 *             the game's own clock (so stepped test captures are exact), cleared in one call
 *   env       the arena's light: dim / warm / engulf (tweened) and an exact restore of what was there
 *   aura      a skinned shell around a character (the rage aura's shader), any colour
 *   suspend   the combat HUD, damage numbers and the lock-on reticle hidden; ordinary sounds ducked
 *   sound     the cinematic sound bank (audio.js `cine`)
 *   blend     the gameplay camera's hand-back from the cinematic's last pose
 */
import * as THREE from 'three';
import { createRageAura } from '../rageAura.js';
import { EASE } from './cameraDirector.js';

/** The arena's extent for aerial framing and camera limits: a map's own `bounds()`, or one derived from it. */
export function arenaBounds(map) {
  if (!map) return { x: 0, y: 0, z: 0, radius: 40, top: 10 };
  if (map.bounds) return map.bounds();
  let r = 0;
  for (const s of map.fireSpots ? map.fireSpots() : []) r = Math.max(r, Math.hypot(s.x, s.z));
  return { x: 0, y: 0, z: 0, radius: (r || 30) + 5, top: 10 };
}

/**
 * @param {{scene:THREE.Scene, renderer:THREE.WebGLRenderer, audio:object, reticle?:object, doc?:Document}} o
 */
export function createUltimateKit({ scene, camera = null, renderer, audio, reticle = null, doc = document }) {
  const root = doc.querySelector('#ult-fx');
  const q = (s) => (root ? root.querySelector(s) : null);
  const ch = {};
  for (const [k, sel] of [['flash', '.uf-flash'], ['fade', '.uf-fade'], ['tint', '.uf-tint'], ['vig', '.uf-vig'], ['spot', '.uf-spot']]) ch[k] = { el: q(sel), v: 0, from: 0, to: 0, t: 0, dur: 0, mode: 'idle', peak: 0 };
  const cap = { el: q('.uf-cap'), t: 0, dur: 0, on: false };
  const spot = { body: null, last: '' };
  const _sp = new THREE.Vector3();
  const set = (c, v) => { c.v = v; if (c.el) c.el.style.opacity = v <= 0.001 ? '0' : v.toFixed(3); };
  const tween = (c, to, dur) => { c.mode = 'tween'; c.from = c.v; c.to = to; c.t = 0; c.dur = Math.max(0, dur || 0); if (!(c.dur > 0)) { set(c, to); c.mode = 'idle'; } };

  /** Screen overlay commands (an ultimate's `overlay` events). */
  function overlay(kind, p = {}, cine = null) {
    switch (kind) {
      case 'flash': {
        const c = ch.flash;
        if (c.el) c.el.style.background = p.gradient || `radial-gradient(circle at 50% 55%, ${p.color || '#fff'} 0%, ${p.color || '#fff'} 35%, ${p.edge || 'rgba(255,140,40,0.85)'} 100%)`;
        c.mode = 'flash'; c.peak = p.peak ?? 1; c.t = 0; c.dur = p.dur ?? 0.3;
        set(c, c.peak);
        break;
      }
      case 'fade': if (ch.fade.el && p.color) ch.fade.el.style.background = p.color; tween(ch.fade, p.to ?? 1, p.dur ?? 0.5); break;
      case 'tint': if (ch.tint.el && p.color) ch.tint.el.style.background = `radial-gradient(circle at 50% 60%, transparent 20%, ${p.color} 100%)`; tween(ch.tint, p.to ?? 0.5, p.dur ?? 0.5); break;
      case 'vignette': tween(ch.vig, p.amount ?? 0.5, p.dur ?? 0.5); break;
      // the world darkened round a body (the attacker): a screen-space spotlight that follows him (sky included)
      case 'spot': spot.body = cine ? cine.attacker : spot.body; spot.size = p.size ?? 0.34; tween(ch.spot, p.amount ?? 0.6, p.dur ?? 0.6); break;
      case 'bars': doc.body.classList.toggle('ult-bars', !!p.on); break;
      case 'caption':
        if (!cap.el) break;
        cap.el.querySelector('b').textContent = p.text || '';
        cap.el.querySelector('small').textContent = p.sub || '';
        if (p.theme) cap.el.dataset.theme = p.theme; else delete cap.el.dataset.theme; // its colours (style.css)
        cap.el.classList.remove('show'); void cap.el.offsetWidth; cap.el.classList.add('show');
        cap.t = 0; cap.dur = p.dur ?? 1.6; cap.on = true;
        break;
      case 'clear':
        for (const c of Object.values(ch)) { c.mode = 'idle'; set(c, 0); }
        spot.body = null;
        doc.body.classList.remove('ult-bars');
        if (cap.el) cap.el.classList.remove('show');
        cap.on = false;
        break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- the arena's light
  const L = { captured: false, lights: [], fogColor: null, bg: null, exposure: 1, dim: 1, warm: 0, engulf: 0, tint: 0, tw: {} };
  const warmC = new THREE.Color(0xff7a2a), goldC = new THREE.Color(0xffb347), tintC = new THREE.Color(0x39ff6a), _c = new THREE.Color();
  function capture() {
    if (L.captured) return;
    L.captured = true;
    L.lights = [];
    scene.traverseVisible((o) => { if (o.isLight && !o.userData.cineLight) L.lights.push({ o, i: o.intensity, c: o.color.clone() }); });
    L.fog = scene.fog || null;
    L.fogColor = scene.fog && scene.fog.color ? scene.fog.color.clone() : null;
    L.bgObj = scene.background && scene.background.isColor ? scene.background : null;
    L.bg = L.bgObj ? L.bgObj.clone() : null;
    L.exposure = renderer ? renderer.toneMappingExposure : 1;
    L.dim = 1; L.warm = 0; L.engulf = 0; L.tint = 0;
  }
  function applyLight() {
    if (!L.captured) return;
    const d = L.dim, w = L.warm, e = L.engulf, ti = L.tint;
    for (const l of L.lights) {
      l.o.intensity = l.i * d * (1 + e * 1.4 + ti * 0.25);
      _c.copy(l.c).lerp(warmC, Math.min(1, w * 0.55)).lerp(goldC, Math.min(1, e * 0.8)).lerp(tintC, Math.min(1, ti * 0.6));
      l.o.color.copy(_c);
    }
    if (L.fog && L.fogColor) L.fog.color.copy(L.fogColor).multiplyScalar(Math.max(0.15, d)).lerp(warmC, Math.min(1, w * 0.35 + e * 0.75)).lerp(tintC, Math.min(1, ti * 0.45));
    if (L.bgObj && L.bg) L.bgObj.copy(L.bg).multiplyScalar(Math.max(0.15, d)).lerp(warmC, Math.min(1, w * 0.35 + e * 0.75)).lerp(tintC, Math.min(1, ti * 0.45));
    if (renderer) renderer.toneMappingExposure = L.exposure * (1 + e * 0.3);
  }
  function restoreLight() {
    if (!L.captured) return;
    for (const l of L.lights) { l.o.intensity = l.i; l.o.color.copy(l.c); }
    if (L.fog && L.fogColor) L.fog.color.copy(L.fogColor);
    if (L.bgObj && L.bg) L.bgObj.copy(L.bg);
    if (renderer) renderer.toneMappingExposure = L.exposure;
    L.captured = false; L.tw = {};
  }
  /**
   * The arena's light (an ultimate's `env` events): dim / warm / engulf / tint (toward `color`, default green) to `to`
   * over `dur`; restore.
   */
  function env(kind, p = {}) {
    if (kind === 'restore') { restoreLight(); return; }
    capture();
    if (kind === 'tint' && p.color !== undefined) tintC.set(p.color);
    const key = kind === 'dim' ? 'dim' : kind === 'warm' ? 'warm' : kind === 'engulf' ? 'engulf' : kind === 'tint' ? 'tint' : null;
    if (!key) return;
    L.tw[key] = { from: L[key], to: p.to ?? (key === 'dim' ? 0.5 : 1), t: 0, dur: Math.max(0.0001, p.dur || 0.0001) };
  }

  /** Advance the overlays and the light (every frame a cinematic or its presentation runs; real seconds). */
  function tick(dt) {
    for (const c of Object.values(ch)) {
      if (c.mode === 'flash') { c.t += dt; const k = Math.min(1, c.t / c.dur); set(c, c.peak * (1 - EASE.out(k))); if (k >= 1) c.mode = 'idle'; }
      else if (c.mode === 'tween') { c.t += dt; const k = Math.min(1, c.t / c.dur); set(c, c.from + (c.to - c.from) * EASE.inOut(k)); if (k >= 1) c.mode = 'idle'; }
    }
    if (cap.on) { cap.t += dt; if (cap.t >= cap.dur) { cap.on = false; if (cap.el) cap.el.classList.remove('show'); } }
    if (spot.body && camera && ch.spot.el && ch.spot.v > 0.001) {
      const f = spot.body;
      _sp.set(f.pos.x, f.pos.y + (f.height || 3) * 0.62, f.pos.z).project(camera);
      const x = Math.round((_sp.x * 0.5 + 0.5) * 100), y = Math.round((0.5 - _sp.y * 0.5) * 100), r = Math.round(spot.size * 100);
      const css = `radial-gradient(ellipse ${r}% ${Math.round(r * 1.5)}% at ${x}% ${y}%, rgba(0,0,0,0) 0%, rgba(0,0,0,0.35) 55%, rgba(4,2,0,0.95) 100%)`;
      if (css !== spot.last) { spot.last = css; ch.spot.el.style.background = css; }
    }
    if (L.captured) {
      for (const [k, tw] of Object.entries(L.tw)) { tw.t += dt; const u = Math.min(1, tw.t / tw.dur); L[k] = tw.from + (tw.to - tw.from) * EASE.inOut(u); if (u >= 1) delete L.tw[k]; }
      applyLight();
    }
  }

  /**
   * A skinned aura shell on `f` (colour, rim, inflate as a share of his height, opacity). One per fighter, made
   * once (ahead of time by `warmAura`) and re-coloured per use; hidden after it, freed with the match.
   */
  const auras = new Map();
  function auraOf(f) {
    let a = auras.get(f);
    if (a) return a;
    let mesh = null;
    if (f && f.inst && f.inst.model) f.inst.model.traverse((o) => { if (!mesh && o.isSkinnedMesh && !(o.userData.lod > 0)) mesh = o; });
    if (!mesh) return null;
    f.root.updateMatrixWorld(true);
    const ws = mesh.getWorldScale(new THREE.Vector3()).x || 1;
    a = { shell: createRageAura(f.inst, { color: 0xff7a1a, rim: 0xffe08a, inflate: 0.02, opacity: 0.8 }), ws };
    auras.set(f, a);
    return a;
  }
  function aura(f, ev = {}) {
    const a = auraOf(f);
    if (!a) return null;
    const U = a.shell.material.uniforms;
    U.uColor.value.set(ev.color ?? 0xff7a1a); U.uRim.value.set(ev.rim ?? 0xffe08a);
    U.uInflate.value = ((ev.inflate ?? 0.02) * (f.height || 3)) / a.ws;
    const peak = ev.opacity ?? 0.8;
    return { set: (w, t) => { a.shell.set(w, t); U.uOpacity.value = w * peak; }, dispose: () => a.shell.set(0, 0) };
  }
  /** The fighter's aura made now and shown for one compile (its program ready before a cinematic). */
  function warmAura(f) { const a = auraOf(f); if (!a) return []; for (const m of a.shell.meshes) m.visible = true; return a.shell.meshes; }
  /** Free the auras (the match is over). */
  function releaseAuras() { for (const a of auras.values()) a.shell.dispose(); auras.clear(); }

  /** HUD, numbers and reticle away (and back); the ordinary sounds ducked to `spec.sfx` (and back). */
  function suspend(on, spec = {}, o = {}) {
    if (on) {
      doc.body.classList.add('ult-cine');
      if (reticle) reticle.update(null, 0);
      if (audio && audio.duck) audio.duck(spec.sfx ?? 0.12, 0.3);
    } else {
      if (!o.keepHud) doc.body.classList.remove('ult-cine');
      if (audio && audio.duck) audio.duck(1, 0.5);
      if (o.aborted && audio && audio.cineStop) audio.cineStop();
    }
  }

  /** A cinematic sound (audio.js's bank). */
  function sound(name, p) { if (audio && audio.cine) audio.cine(name, p || {}); }

  /**
   * The gameplay camera's hand-back: after `restore`, blend from the cinematic's last pose over `dur` s.
   * `apply(camera, look, dt)` is called by the mode's camera code after it placed the camera on its own.
   */
  function blendFrom(cine, dur = 0.7) {
    const d = cine && cine.director;
    if (!d) return null;
    return {
      pos: d.pos.clone(), look: d.look.clone(), t: 0, dur,
      apply(camera, look, dt) {
        this.t += dt;
        const w = 1 - EASE.inOut(Math.min(1, this.t / this.dur));
        camera.position.lerp(this.pos, w);
        const L2 = look.clone().lerp(this.look, w);
        camera.lookAt(L2);
        return this.t < this.dur;
      },
    };
  }

  return { overlay, env, tick, aura, warmAura, releaseAuras, suspend, sound, blendFrom, get lightState() { return { dim: L.dim, warm: L.warm, engulf: L.engulf, tint: L.tint, captured: L.captured }; } };
}
