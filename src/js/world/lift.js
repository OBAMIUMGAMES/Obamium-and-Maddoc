/**
 * THE LIFT (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The lift"): a cage on a rope between several landings one over
 * another. It comes by itself to whoever waits at a landing; whoever steps in is asked for a floor (main.js askLift) and
 * is taken there while a camera standing in the shaft looks on. The cage and its rope are parts of a world's model
 * (Object3Ds, their origins the cage's floor and its hook); one Lift for each such pair, in any world. No game rules here.
 */
export class Lift {
  /**
   * @param {{cage:object, liftrope:object}} parts
   * @param {{cage:number[], hook:number, wheel:number, stops:number[], names:string[], eye:number[]}} spec
   *   `cage`: where the cage's floor is; `hook`: the rope's end over that floor; `wheel`: the height the rope hangs from;
   *   `stops`: the landings' heights, the highest first; `eye`: [x, z] in the open shaft, where the camera stands;
   *   `r`: a round cage's radius (else it is `cfg.half` square); `walls`: its solid sides, [x, z, hx, hz, yaw] from its
   *   middle, `wall`: their foot and top over its floor
   * @param {import('./ground.js').Ground} ground its floor becomes one of this ground's decks
   * @param {{speed:number, time:number[], call:number, wait:number, half:number, inside:number, settle:number, rise:number}} cfg
   */
  constructor(parts, spec, ground, cfg) {
    Object.assign(this, { parts, spec, cfg, x: spec.cage[0], z: spec.cage[2], y: spec.cage[1] });
    this.at = spec.stops.reduce((b, s, i) => (Math.abs(s - this.y) < Math.abs(spec.stops[b] - this.y) ? i : b), 0);
    this.from = this.to = this.at;
    this.t = 1; this.time = 1; this.riding = false; this.waited = 0; this.declined = false; this.w = 0;
    this.deck = ground.addDeck({ ...(spec.r ? { shape: 'disc', r: spec.r } : { shape: 'box', yaw: 0, hx: cfg.half, hz: cfg.half }), x: this.x, z: this.z, top: this.y, rail: true, thick: 0.3, id: 'lift' });
    this.walls = (spec.walls || []).map(([x, z, hx, hz, yaw]) => ground.addObstacle({ shape: 'box', x: this.x + x, z: this.z + z, hx, hz, yaw }));
    this.uv = [];
    if (parts.liftrope) parts.liftrope.traverse((o) => { if (o.isMesh) this.uv.push({ a: o.geometry.attributes.uv, v: Float32Array.from(o.geometry.attributes.uv.array) }); });
    this.place(spec.stops[this.at]);
  }

  get moving() { return this.t < 1; }

  /** The cage at the height `y`, the rope from its hook to the wheel (its weave no longer for being longer). */
  place(y) {
    this.y = this.deck.top = y;
    for (const w of this.walls) { w.y0 = y + this.spec.wall[0]; w.y1 = w.f1 = w.top = y + this.spec.wall[1]; w.f0 = w.y0 - 2; }
    const { cage, liftrope } = this.parts, S = this.spec;
    if (cage) cage.position.set(this.x, y, this.z);
    if (liftrope) {
      const long = Math.max(0.1, S.wheel - y - S.hook);
      liftrope.position.set(this.x, y + S.hook, this.z); liftrope.scale.y = long;
      for (const { a, v } of this.uv) { for (let i = 1; i < v.length; i += 2) a.array[i] = v[i] * long; a.needsUpdate = true; }
    }
  }

  /** Whether feet at `p` are in the cage. */
  inside(p) {
    const C = this.cfg, dx = Math.abs(p.x - this.x), dz = Math.abs(p.z - this.z);
    return (this.spec.r ? Math.hypot(dx, dz) < C.inside : dx < C.inside && dz < C.inside) && Math.abs(p.y - this.y) < 0.7;
  }

  /** To landing `i`; `riding`: with the player in it. */
  go(i, riding = false) {
    if (i === this.at && !this.moving) return false;
    this.from = this.y; this.to = i; this.t = 0; this.riding = riding;
    this.time = Math.min(this.cfg.time[1], Math.max(this.cfg.time[0], Math.abs(this.spec.stops[i] - this.y) / this.cfg.speed));
    return true;
  }

  /** The player will not ride now: not asked again until they have stepped out. */
  decline() { this.declined = true; }

  /**
   * A frame. `p`: the player's feet; `free`: they stand on the ground and nothing else holds them.
   * @returns {?string} 'ask' when they have stepped in and stand still for a floor to be chosen, 'there' as a ride ends
   */
  update(dt, p, free) {
    const C = this.cfg, S = this.spec;
    this.w += ((this.riding ? 1 : 0) - this.w) * Math.min(1, dt * 6);
    if (this.moving) {
      this.t = Math.min(1, this.t + dt / this.time);
      const k = this.t * this.t * (3 - 2 * this.t);
      this.place(this.from + (S.stops[this.to] - this.from) * k);
      if (this.t < 1) return null;
      this.at = this.to;
      if (!this.riding) return null;
      this.riding = false; this.declined = true;              // (arrived: asked again only after stepping out)
      return 'there';
    }
    if (this.inside(p)) {
      this.waited = free && !this.declined ? this.waited + dt : 0;
      if (this.waited > C.settle) { this.waited = 0; return 'ask'; }
      return null;
    }
    this.declined = false;
    // someone at another landing: it comes
    let i = -1;
    if (free && Math.hypot(p.x - this.x, p.z - this.z) < C.call) i = S.stops.findIndex((s) => Math.abs(p.y - s) < 1.6);
    this.waited = i >= 0 && i !== this.at ? this.waited + dt : 0;
    if (this.waited > C.wait) { this.waited = 0; this.go(i); }
    return null;
  }

  /** The ride as the camera in the shaft sees it: { pos, look, w } (w: how far it has taken over), or null. */
  shot(out) {
    if (this.w < 0.01) return null;
    const S = this.spec, a = this.from, b = S.stops[this.to], mid = (Math.max(a, b) * 0.4 + Math.min(a, b) * 0.6) + this.cfg.rise;
    out.pos.x = S.eye[0]; out.pos.y = Math.min(Math.max(mid, this.y - 9), this.y + 12); out.pos.z = S.eye[1];
    out.look.x = this.x; out.look.y = this.y + 2.8; out.look.z = this.z;
    out.w = this.w;
    return out;
  }
}
