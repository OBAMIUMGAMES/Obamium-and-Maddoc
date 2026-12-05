/**
 * The ultimate framework's host for a VS MODE duel (src/js/ultimate/ultimateSystem.js, design/ultimates.md).
 * Its game logic is here and DOM-free (the two fighters, their worlds, their updates, cinematic damage
 * through the duel's own rules, the guaranteed defeat); what the player sees (camera hand-back, overlays,
 * light, sound, auras, the result screens) is injected by vsMode.js - and by recorders in the unit tests,
 * which therefore run this very code (tests/unit/ultimate/vs-inferno.test.mjs).
 */
import { idleInput } from '../vsAI.js';
import { animateOnly, react, boneOf, weaponOf } from './bodies.js';

/**
 * @param {()=>({fighters:object[], worlds:object[]}|null)} getMatch the duel in progress
 * @param {()=>boolean} fighting whether the duel is in its FIGHTING state (ultimates start only then)
 * @param {object} svc presentation services: camera, map(), updateEnvironment(sdt, dt), suspend(on, spec, cine, o),
 *   endMatch(result), present(result, pres), restore(cine), afterRestore(cine), overlay(kind, p), env(kind, p),
 *   sound(name, p), aura(f, ev), arena(), hit(attacker, target, info)
 */
export function createVsUltimateHost(getMatch, fighting, svc) {
  const idle = idleInput();
  const slot = (f) => { const m = getMatch(); return m ? m.fighters.indexOf(f) : -1; };
  const host = {
    kind: 'vs',
    get camera() { return svc.camera; },
    characters: () => { const m = getMatch(); return m ? m.fighters.slice() : []; },
    opponentsOf: (f) => { const m = getMatch(); return m ? m.fighters.filter((x) => x !== f) : []; },
    world: (f) => { const m = getMatch(); return m ? m.worlds[slot(f)] : null; },
    /** The attacker plays on with no input (his controller and the player's pad are off). */
    updateCharacter(f, dt) {
      const m = getMatch();
      if (!m) return;
      Object.assign(idle, idleInput());
      f.update(dt, idle, 0, m.worlds[slot(f)]);
    },
    animateOnly,
    updateEnvironment: (sdt, dt) => svc.updateEnvironment(sdt, dt),
    suspend: (on, spec, cine, o) => svc.suspend(on, spec, cine, o || {}),
    /**
     * Cinematic damage through the duel's rules (vsReceive: guards, knockouts), unblockable unless the event
     * says `blockable`. Super Tahu as a target answers through his counter like any first blow.
     */
    damage(a, t, amount, ev = {}) {
      const m = getMatch();
      if (!m || !t.alive) return { dealt: 0, killed: false };
      const w = m.worlds[slot(a)];
      const dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1;
      if (t.vsCounter) { const r = t.vsCounter.struck(a, amount, w); return { dealt: r.dealt || 0, killed: false }; }
      const r = t.vsReceive(amount, dx / l, dz / l, ev.knock ?? 0, ev.lift ?? 0, ev.stun ?? 0.4, w, !!ev.heavy, !ev.blockable);
      // (`feedback: 'own'`: the cinematic gives the blow its own sparks, hit-stop, shake and sound)
      if (r.landed && svc.hit) svc.hit(a, t, { dealt: r.dealt ?? amount, heavy: true, killed: !!r.killed, own: ev.feedback === 'own' });
      return { dealt: r.landed ? r.dealt ?? amount : 0, killed: !!r.killed };
    },
    /**
     * The attack is about to connect: Super Tahu answers any blow with his counter (INFERNO SLAM) - the ultimate
     * does not start and nothing is spent.
     */
    connect(a, targets) {
      const t = (targets || []).find((x) => x && x.vsCounter);
      if (!t) return true;
      t.vsCounter.trigger(a);
      return false;
    },
    /**
     * Sent flying on the way out of a cinematic (a `free` event's launch), through the duel's own systems: a fighter
     * still standing is launched (the launch clip, then the ragdoll and the get-up); one knocked out flies on into
     * his knockout fall.
     */
    launch(a, t, L) {
      const m = getMatch();
      if (!m || !t) return;
      const dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1;
      if (t.alive && typeof t.vsReceive === 'function') {
        t.invuln = 0;
        t.vsReceive(0, dx / l, dz / l, L.speed, L.lift, 0.8, m.worlds[slot(a)], true, true, true);
        return;
      }
      const km = t.vs ? Math.max(0.35, t.vs.knockMul) : 1;
      if (t.vel) { t.vel.set((dx / l) * L.speed * km, L.lift * km, (dz / l) * L.speed * km); t.onGround = false; t.pos.y += 0.05; }
    },
    /** The guaranteed defeat of a special / finishing outcome: whatever his health, armour or state. */
    defeat(a, t) {
      if (!t || !t.alive || typeof t.vsInstantDefeat !== 'function') return false;
      const dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1;
      return t.vsInstantDefeat(dx / l, dz / l, 0);
    },
    endMatch: (r) => svc.endMatch(r),
    present: (r, p) => svc.present(r, p),
    restore: (c) => svc.restore(c),
    afterRestore: (c) => { if (svc.afterRestore) svc.afterRestore(c); },
    overlay: (k, p, c) => { if (svc.overlay) svc.overlay(k, p, c); },
    env: (k, p) => { if (svc.env) svc.env(k, p); },
    sound: (n, p) => { if (svc.sound) svc.sound(n, p); },
    tick: (dt) => { if (svc.tick) svc.tick(dt); },
    react: (f, kind, ev, hit) => react(f, kind, hit),
    aura: (f, ev) => (svc.aura ? svc.aura(f, ev) : null),
    arena: () => svc.arena(),
    floor: (x, z) => svc.map().cameraFloor(x, z),
    reach: (px, pz, yaw, maxD) => (svc.map().cameraReach ? svc.map().cameraReach(px, pz, yaw, maxD) : maxD),
    obstacles: () => { const m = svc.map(); return m && m.cameraObstacles ? m.cameraObstacles() : []; },
    groundHeight: (x, z) => svc.map().groundHeight(x, z),
    /** The arena's collision (a stand-off checks a run-up is open: the podium wall). */
    resolve: (px, pz, nx, nz, r, y) => svc.map().resolve(px, pz, nx, nz, r, y, svc.map().groundHeight(px, pz)),
    boneOf,
    weaponOf,
    /** Ultimates start only while the duel is being fought (not in the intro, not after the knockout). */
    busy: () => !getMatch() || !fighting(),
  };
  return host;
}
