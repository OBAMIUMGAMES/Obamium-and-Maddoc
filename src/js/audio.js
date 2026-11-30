/**
 * Tiny WebAudio synth for SFX — no audio files needed.
 *
 * Two buses into the master: `sfx` (every ordinary combat sound) and `cine` (the cinematic ultimates' own
 * sound bank, `cine(name, params)`). A cinematic ducks the ordinary sounds (`duck`) and can hold a moment of
 * silence (`silence`); its own sounds are synthesized here like everything else (design/ultimates.md).
 */
export function createAudio() {
  let ctx = null, master = null, sfx = null, cineBus = null, noiseBuf = null, muted = false;
  let silenceUntil = 0;

  /** Must be called from a user gesture (first touch). */
  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.connect(master);
    cineBus = ctx.createGain(); cineBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function noise(dur, freq, q, peak, type = 'bandpass', bus = sfx, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, 0.005, peak, dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  function tone(type, f0, f1, dur, peak, delay = 0, bus = sfx) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); env(g, t, 0.005, peak, dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }

  // ---------------------------------------------------------------- the cinematic bank
  /** A gain with an attack-hold-release shape (linear ramps: long sounds). */
  function shape(t, attack, hold, release, peak) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.linearRampToValueAtTime(0, t + attack + hold + release);
    return g;
  }
  /** A long noise layer through a filter whose cutoff sweeps f0 -> f1. */
  function noiseLayer(t, dur, type, f0, f1, q, g) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    s.connect(f); f.connect(g); g.connect(cineBus);
    s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }
  /** A long oscillator layer gliding f0 -> f1 (optionally through a lowpass sweeping c0 -> c1). */
  function oscLayer(t, dur, type, f0, f1, g, c0 = 0, c1 = 0, detune = 0) {
    const o = ctx.createOscillator(); o.type = type; o.detune.value = detune;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(16, f1), t + dur);
    let out = o;
    if (c0) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(c0, t); f.frequency.exponentialRampToValueAtTime(c1, t + dur); o.connect(f); out = f; }
    out.connect(g); g.connect(cineBus);
    o.start(t); o.stop(t + dur + 0.1);
  }
  /** Crackles: `n` short bright noise ticks spread over `dur` (denser toward the end when `rise`). */
  function crackles(t, dur, n, peak, rise = false) {
    for (let i = 0; i < n; i++) {
      const u = rise ? Math.sqrt(Math.random()) : Math.random();
      noise(0.02 + Math.random() * 0.05, 1800 + Math.random() * 2600, 1.4, peak * (0.4 + Math.random() * 0.6), 'bandpass', cineBus, (t - ctx.currentTime) + u * dur);
    }
  }
  const BANK = {
    /** SCENE 1: a deep energy gathering - a detuned drone rising in pitch and brightness over `dur`. */
    energyBuild(p) {
      const t = ctx.currentTime, d = p.dur || 2.4;
      oscLayer(t, d + 0.3, 'sawtooth', 48, 104, shape(t, d * 0.9, 0.1, 0.35, 0.16), 180, 2200);
      oscLayer(t, d + 0.3, 'sawtooth', 48, 104, shape(t, d * 0.9, 0.1, 0.35, 0.13), 180, 2200, 13);
      oscLayer(t, d + 0.3, 'sine', 34, 52, shape(t, d * 0.8, 0.2, 0.35, 0.45));
      noiseLayer(t, d + 0.3, 'bandpass', 900, 3400, 1.2, shape(t, d, 0.05, 0.3, 0.09));
    },
    /** Fire and heat: a low roar under scattered crackles, for `dur`. */
    fireAmbience(p) {
      const t = ctx.currentTime, d = p.dur || 7;
      noiseLayer(t, d, 'lowpass', 380, 520, 0.6, shape(t, 0.8, d - 1.6, 0.8, 0.2));
      crackles(t, d, Math.round(d * 9), 0.22);
    },
    /** The fist meets the ground: a sub-bass boom, a crushing noise burst, a crack on top. */
    groundImpact() {
      const t = ctx.currentTime;
      oscLayer(t, 1.6, 'sine', 62, 22, shape(t, 0.005, 0.05, 1.5, 1.1));
      oscLayer(t, 0.5, 'square', 95, 38, shape(t, 0.005, 0.02, 0.45, 0.2));
      noiseLayer(t, 1.3, 'lowpass', 1400, 140, 0.7, shape(t, 0.005, 0.05, 1.2, 0.95));
      noise(0.08, 3600, 0.8, 0.6, 'highpass', cineBus);
    },
    /** Flame geysers erupting outward: a roaring wall of fire with bursts riding it. */
    geyserRoar(p) {
      const t = ctx.currentTime, d = p.dur || 2.6;
      noiseLayer(t, d, 'lowpass', 700, 300, 0.7, shape(t, 0.15, d * 0.5, d * 0.5, 0.55));
      for (let i = 0; i < 7; i++) noise(0.7, 280 + Math.random() * 260, 0.5, 0.42, 'lowpass', cineBus, i * 0.28 + Math.random() * 0.1);
    },
    /** The ground itself giving way: a rising sub rumble. */
    rumble(p) {
      const t = ctx.currentTime, d = p.dur || 3;
      noiseLayer(t, d, 'lowpass', 90, 160, 0.9, shape(t, d * 0.6, d * 0.2, d * 0.2, 0.75));
      oscLayer(t, d, 'sine', 30, 42, shape(t, d * 0.7, 0.1, d * 0.2, 0.5));
    },
    /** The arena explodes: a massive boom with a long falling tail. */
    arenaExplosion() {
      const t = ctx.currentTime;
      oscLayer(t, 3, 'sine', 55, 18, shape(t, 0.01, 0.2, 2.8, 1.25));
      noiseLayer(t, 3.4, 'lowpass', 4200, 90, 0.6, shape(t, 0.01, 0.3, 3.1, 1.05));
      noise(0.35, 2200, 0.5, 0.7, 'highpass', cineBus);
      crackles(t + 0.1, 1.6, 18, 0.3);
    },
    /** The planet cracking: a groaning crust and a growing storm of cracks. */
    planetCrack(p) {
      const t = ctx.currentTime, d = p.dur || 2.6;
      oscLayer(t, d, 'sawtooth', 44, 31, shape(t, d * 0.5, d * 0.3, d * 0.2, 0.2), 120, 700);
      noiseLayer(t, d, 'lowpass', 110, 260, 0.8, shape(t, d * 0.6, d * 0.3, d * 0.1, 0.45));
      crackles(t, d, 40, 0.32, true);
    },
    /** A moment of silence: everything falls away for `dur` (the breath before the planet goes). */
    silence(p) {
      const t = ctx.currentTime, d = p.dur || 0.6;
      silenceUntil = t + d;
      for (const bus of [sfx, cineBus]) {
        bus.gain.cancelScheduledValues(t);
        bus.gain.setValueAtTime(bus.gain.value, t);
        bus.gain.linearRampToValueAtTime(0, t + 0.06);
        bus.gain.setValueAtTime(0, t + d - 0.02);
        bus.gain.linearRampToValueAtTime(bus === sfx ? duckLevel : 1, t + d);
      }
    },
    /** The planet explodes: the deepest boom, a sweeping blast and a long rolling tail. */
    planetExplosion() {
      const t = Math.max(ctx.currentTime, silenceUntil);
      oscLayer(t, 4, 'sine', 48, 16, shape(t, 0.01, 0.4, 3.6, 1.4));
      oscLayer(t, 1.2, 'square', 70, 28, shape(t, 0.01, 0.1, 1.1, 0.28));
      noiseLayer(t, 4.6, 'lowpass', 6000, 70, 0.6, shape(t, 0.01, 0.5, 4.1, 1.2));
      noiseLayer(t, 2.2, 'bandpass', 900, 300, 0.6, shape(t, 0.01, 0.3, 1.9, 0.55));
      noiseLayer(t + 0.4, 5, 'lowpass', 420, 120, 0.7, shape(t + 0.4, 0.4, 1.5, 3, 0.4));
      crackles(t + 0.15, 2.5, 30, 0.28);
    },
    /** Victory: a heroic chord swelling over a timpani hit. */
    victory() {
      const t = ctx.currentTime;
      for (const [f, a] of [[110, 0.16], [164.8, 0.12], [220, 0.12], [277.2, 0.09], [329.6, 0.08]]) {
        oscLayer(t, 3.2, 'sawtooth', f, f, shape(t, 0.08, 1.2, 1.9, a), 500, 2600);
      }
      oscLayer(t, 0.9, 'sine', 96, 58, shape(t, 0.005, 0.05, 0.85, 0.8));
      noiseLayer(t, 1.6, 'highpass', 5000, 7000, 0.5, shape(t, 0.6, 0.1, 0.9, 0.12));
    },
  };
  let duckLevel = 1;

  return {
    unlock,
    toggleMute() { muted = !muted; return muted; },
    /** The ordinary sounds' level (a cinematic lowers them; 1 = normal), ramped over `time` s. */
    duck(level = 1, time = 0.25) {
      duckLevel = level;
      if (!ctx) return;
      const t = ctx.currentTime;
      sfx.gain.cancelScheduledValues(t);
      sfx.gain.setValueAtTime(sfx.gain.value, t);
      sfx.gain.linearRampToValueAtTime(level, t + time);
    },
    /** Stop the cinematic bus at once (a cinematic aborted) and bring it back for the next one. */
    cineStop() {
      if (!ctx) return;
      const t = ctx.currentTime;
      cineBus.gain.cancelScheduledValues(t);
      cineBus.gain.setValueAtTime(cineBus.gain.value, t);
      cineBus.gain.linearRampToValueAtTime(0, t + 0.08);
      cineBus.gain.linearRampToValueAtTime(1, t + 0.5);
      silenceUntil = 0;
    },
    /** A cinematic sound (BANK above). Unknown names are ignored. */
    cine(name, params = {}) {
      if (!ctx || muted || !BANK[name]) return false;
      BANK[name](params);
      return true;
    },
    has: (name) => !!BANK[name],
    whoosh() { noise(0.12, 900, 0.8, 0.25); },
    /** A blow taken on a blade: a metallic ring over a short clang (heavy: a deeper thud under it). */
    clash(heavy = false) { tone('square', 2200, 900, 0.14, 0.18); tone('sine', 3100, 2600, 0.22, 0.12); noise(0.06, 4200, 2.2, 0.35); if (heavy) { tone('sine', 110, 50, 0.25, 0.5); noise(0.18, 500, 0.6, 0.4, 'lowpass'); } },
    hit(heavy = false) {
      tone('sine', heavy ? 140 : 190, 45, heavy ? 0.22 : 0.12, heavy ? 0.9 : 0.6);
      noise(heavy ? 0.16 : 0.08, heavy ? 1400 : 2400, 1.2, heavy ? 0.7 : 0.45);
      tone('square', 1200 + Math.random() * 400, 300, 0.05, 0.08);
    },
    rapid() { tone('sine', 160 + Math.random() * 40, 60, 0.06, 0.35); noise(0.04, 2800, 1.5, 0.25); },
    thruster() { noise(0.35, 500, 0.6, 0.6, 'lowpass'); tone('sawtooth', 90, 180, 0.3, 0.12); },
    jump() { noise(0.1, 700, 0.7, 0.2); },
    /** Heavy footstep; k = 0 (walk) .. 1 (sprint). */
    step(k = 0.5) { tone('sine', 62 + Math.random() * 14, 32, 0.1 + k * 0.08, 0.18 + k * 0.32); noise(0.07, 320, 0.7, 0.06 + k * 0.12, 'lowpass'); },
    land() { tone('sine', 90, 40, 0.15, 0.5); noise(0.15, 400, 0.6, 0.3, 'lowpass'); },
    slam() { tone('sine', 80, 30, 0.45, 1); noise(0.4, 300, 0.5, 0.8, 'lowpass'); },
    explode() { noise(0.5, 600, 0.4, 0.8, 'lowpass'); tone('triangle', 120, 30, 0.4, 0.5); },
    hurt() { tone('sawtooth', 220, 90, 0.18, 0.25); noise(0.1, 1500, 1, 0.3); },
    beep() { tone('square', 880, 880, 0.08, 0.12); },
    squeak() { tone('square', 900, 1500, 0.08, 0.12); tone('square', 1500, 700, 0.1, 0.08); },
    special() { tone('sawtooth', 110, 440, 0.5, 0.3); noise(0.5, 1200, 0.5, 0.4); },
    charge() { tone('triangle', 440, 880, 0.25, 0.2); },
    /** INFERNO SLAM wind-up: rising roar. */
    inferno() { tone('sawtooth', 60, 220, 1.4, 0.35); noise(1.6, 420, 0.4, 0.55, 'lowpass'); tone('triangle', 110, 330, 1.2, 0.2); },
    /** A fire column bursting out of the ground. */
    fireColumn() { noise(0.9, 300 + Math.random() * 200, 0.5, 0.5, 'lowpass'); tone('sine', 70, 35, 0.5, 0.45); },
    /** Boss warning: a two-tone alarm, four times. */
    warning() { for (let i = 0; i < 4; i++) { tone('sawtooth', 620, 620, 0.26, 0.16, i * 0.6); tone('sawtooth', 440, 440, 0.26, 0.16, i * 0.6 + 0.3); } },
    /** Sidorak's roar (the charge, the intro). */
    roar() { tone('sawtooth', 95, 55, 0.9, 0.35); tone('square', 140, 70, 0.7, 0.12); noise(0.8, 260, 0.6, 0.45, 'lowpass'); },
    /** Energy bolt from the Herding Blade. */
    laser() { tone('sawtooth', 1400, 180, 0.32, 0.22); noise(0.15, 3200, 1.2, 0.2); },
    /** A Rhotuka spinner launching. */
    whirr() { tone('square', 300, 900, 0.4, 0.1); tone('triangle', 900, 1600, 0.45, 0.12); noise(0.3, 1800, 2, 0.15); },
  };
}
