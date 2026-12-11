/**
 * Tiny WebAudio synth for SFX — no audio files needed.
 *
 * Two buses into the master: `sfx` (every ordinary combat sound) and `cine` (the cinematic ultimates' own
 * sound bank, `cine(name, params)`). A cinematic ducks the ordinary sounds (`duck`) and can hold a moment of
 * silence (`silence`); its own sounds are synthesized here like everything else (design/ultimates.md).
 */
export function createAudio() {
  let ctx = null, master = null, sfx = null, cineBus = null, noiseBuf = null, muted = false, muffleLp = null;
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
    // a low-pass on everything, wide open - a cinematic can muffle the whole mix for a moment (`muffle`)
    muffleLp = ctx.createBiquadFilter(); muffleLp.type = 'lowpass'; muffleLp.frequency.value = 22000; muffleLp.Q.value = 0.7;
    master.connect(muffleLp); muffleLp.connect(comp); comp.connect(ctx.destination);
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
    // ---- SUPER GALAXY MACHINEGUN IMPACT (TOAKU): electric green energy, then blows, then the planet
    /** The activation: a bright energy drone climbing, a shimmer of high crackles over it, for `dur`. */
    galaxyCharge(p) {
      const t = ctx.currentTime, d = p.dur || 2.6;
      oscLayer(t, d + 0.3, 'sawtooth', 55, 165, shape(t, d * 0.85, 0.15, 0.35, 0.14), 300, 3600);
      oscLayer(t, d + 0.3, 'sawtooth', 55, 165, shape(t, d * 0.85, 0.15, 0.35, 0.11), 300, 3600, 9);
      oscLayer(t, d + 0.3, 'square', 110, 330, shape(t, d * 0.9, 0.1, 0.3, 0.05), 600, 5200);
      oscLayer(t, d + 0.3, 'sine', 38, 60, shape(t, d * 0.7, 0.3, 0.35, 0.42));
      noiseLayer(t, d + 0.3, 'bandpass', 1400, 5200, 1.4, shape(t, d, 0.05, 0.3, 0.08));
      crackles(t + d * 0.3, d * 0.7, 26, 0.18, true);
    },
    /** The energy arms burst out: a tearing whoosh, a chord stab, crackling. */
    galaxyArms() {
      const t = ctx.currentTime;
      noiseLayer(t, 0.9, 'bandpass', 600, 4200, 0.9, shape(t, 0.03, 0.12, 0.75, 0.6));
      for (const [f, a] of [[220, 0.12], [329.6, 0.1], [440, 0.09], [659.2, 0.06]]) oscLayer(t, 1.3, 'sawtooth', f, f * 1.02, shape(t, 0.01, 0.2, 1.0, a), 1200, 5200);
      oscLayer(t, 0.8, 'sine', 70, 34, shape(t, 0.005, 0.05, 0.7, 0.7));
      crackles(t, 0.9, 22, 0.3);
    },
    /** Gathering for the dash: a whine climbing over `dur`, crackling, a deep thump as it lets go. */
    galaxyLoad(p) {
      const t = ctx.currentTime, d = p.dur || 0.9;
      oscLayer(t, d, 'sawtooth', 140, 900, shape(t, d * 0.85, 0.05, 0.08, 0.08), 500, 4200);
      oscLayer(t, d, 'sine', 36, 58, shape(t, d * 0.7, 0.2, 0.1, 0.4));
      noiseLayer(t, d, 'bandpass', 600, 4200, 1.1, shape(t, d * 0.8, 0.1, 0.1, 0.1));
      crackles(t + d * 0.2, d * 0.8, 16, 0.22, true);
    },
    /** The dash: a launch boom, then a rushing roar of thrusters and air for `dur`. */
    galaxyDash(p) {
      const t = ctx.currentTime, d = p.dur || 0.55;
      oscLayer(t, 0.6, 'sine', 64, 30, shape(t, 0.004, 0.04, 0.5, 0.75));
      noiseLayer(t, d, 'bandpass', 500, 2600, 0.8, shape(t, 0.03, d * 0.5, d * 0.45, 0.65));
      noiseLayer(t, d + 0.05, 'lowpass', 900, 300, 0.7, shape(t, 0.02, d * 0.5, d * 0.45, 0.5));
      oscLayer(t, d, 'sawtooth', 90, 220, shape(t, 0.02, d * 0.45, d * 0.45, 0.12), 400, 1600);
    },
    /** The barrage steps up a gear: a swelling whoosh into a hit (`k` 0..1: how hard). */
    galaxySurge(p) {
      const t = ctx.currentTime, k = p.k ?? 0.5;
      noiseLayer(t, 0.5, 'bandpass', 500, 3800, 0.9, shape(t, 0.25, 0.05, 0.2, 0.35 + 0.2 * k));
      oscLayer(t + 0.22, 0.6, 'sine', 80, 34, shape(t + 0.22, 0.004, 0.05, 0.5, 0.6 + 0.3 * k));
      oscLayer(t, 0.5, 'sawtooth', 120, 360, shape(t, 0.25, 0.05, 0.2, 0.08), 400, 2600);
    },
    /** A devastating blow: a sub-bass boom, a crushing burst, a crack on top. */
    galaxyImpact() {
      const t = ctx.currentTime;
      oscLayer(t, 1.2, 'sine', 70, 26, shape(t, 0.004, 0.04, 1.1, 1.15));
      oscLayer(t, 0.4, 'square', 120, 45, shape(t, 0.004, 0.02, 0.36, 0.22));
      noiseLayer(t, 0.9, 'lowpass', 3200, 160, 0.7, shape(t, 0.004, 0.04, 0.8, 0.95));
      noise(0.07, 4200, 0.8, 0.7, 'highpass', cineBus);
      crackles(t + 0.02, 0.4, 10, 0.3);
    },
    /** Under the barrage: a churning roar that climbs with it, for `dur`. */
    galaxyBarrage(p) {
      const t = ctx.currentTime, d = p.dur || 3.7;
      noiseLayer(t, d, 'bandpass', 380, 1500, 0.7, shape(t, 0.2, d - 0.35, 0.15, 0.32));
      oscLayer(t, d, 'sawtooth', 70, 150, shape(t, 0.3, d - 0.45, 0.15, 0.1), 260, 1800);
      oscLayer(t, d, 'sine', 42, 64, shape(t, 0.3, d - 0.45, 0.15, 0.35));
    },
    /** One blow of the barrage (`k` 0..1: how far into it; `own`: his own fists, heavier). */
    galaxyHit(p) {
      const k = p.k || 0, own = !!p.own;
      tone('sine', (own ? 120 : 160) + Math.random() * 40, 48, 0.07 + k * 0.03, 0.32 + k * 0.18, 0, cineBus);
      noise(0.04 + k * 0.02, 2200 + Math.random() * 1600, 1.4, 0.2 + k * 0.12, 'bandpass', cineBus);
    },
    /** The compression: everything goes dull for `dur`, a heartbeat thuds, a whine climbs to the blow. */
    galaxyCompress(p) {
      const t = ctx.currentTime, d = p.dur || 0.85;
      if (muffleLp) {
        const F = muffleLp.frequency;
        F.cancelScheduledValues(t); F.setValueAtTime(F.value, t);
        F.exponentialRampToValueAtTime(420, t + 0.08);
        F.setValueAtTime(420, t + d - 0.04);
        F.exponentialRampToValueAtTime(22000, t + d + 0.02);
      }
      for (const at of [0.05, 0.45]) oscLayer(t + at, 0.3, 'sine', 62, 38, shape(t + at, 0.01, 0.04, 0.24, 0.9));
      oscLayer(t, d, 'sawtooth', 180, 1400, shape(t, d * 0.9, 0.02, 0.06, 0.09), 400, 2600);
      noiseLayer(t, d, 'bandpass', 300, 3000, 1.2, shape(t, d * 0.9, 0.02, 0.06, 0.12));
    },
    /** The final blow: the biggest boom of all, a bright crack and a long falling tail. */
    galaxyFinal() {
      const t = ctx.currentTime;
      oscLayer(t, 3, 'sine', 64, 18, shape(t, 0.005, 0.25, 2.7, 1.4));
      oscLayer(t, 0.9, 'square', 110, 32, shape(t, 0.005, 0.05, 0.85, 0.3));
      noiseLayer(t, 3.2, 'lowpass', 6200, 90, 0.6, shape(t, 0.005, 0.3, 2.9, 1.2));
      noise(0.3, 3000, 0.5, 0.8, 'highpass', cineBus);
      for (const [f, a] of [[110, 0.1], [164.8, 0.08], [220, 0.07]]) oscLayer(t, 2.2, 'sawtooth', f, f * 0.5, shape(t, 0.01, 0.3, 1.8, a), 1800, 300);
      crackles(t + 0.08, 1.4, 22, 0.32);
    },
    /** The release: a roaring column of energy tearing up into the sky. */
    galaxyRelease() {
      const t = ctx.currentTime;
      noiseLayer(t, 1.1, 'bandpass', 300, 4800, 0.8, shape(t, 0.08, 0.5, 0.5, 0.75));
      oscLayer(t, 1.1, 'sawtooth', 80, 420, shape(t, 0.05, 0.6, 0.45, 0.14), 500, 4200);
      oscLayer(t, 1.2, 'sine', 40, 28, shape(t, 0.05, 0.6, 0.55, 0.8));
    },
    /** Seen from space: a deep, distant pulse and a shimmering wave rolling round the planet. */
    planetPulse() {
      const t = ctx.currentTime;
      oscLayer(t, 2.6, 'sine', 52, 24, shape(t, 0.02, 0.3, 2.2, 1.1));
      noiseLayer(t, 2.4, 'lowpass', 1800, 120, 0.6, shape(t, 0.02, 0.3, 2.0, 0.7));
      for (const [f, a] of [[330, 0.05], [495, 0.04], [660, 0.035]]) oscLayer(t + 0.2, 1.8, 'sine', f, f * 1.01, shape(t + 0.2, 0.3, 0.4, 1.1, a));
    },
    /** Back in the arena: the energy dissolving, a falling shimmer. */
    galaxyOutro() {
      const t = ctx.currentTime;
      noiseLayer(t, 1.2, 'highpass', 6000, 2400, 0.7, shape(t, 0.05, 0.3, 0.85, 0.12));
      for (const [f, a] of [[880, 0.05], [660, 0.045], [440, 0.04]]) oscLayer(t, 1.2, 'sine', f, f * 0.7, shape(t, 0.02, 0.2, 0.95, a));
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
    /**
     * Let the audio output sleep (the page hidden, the app in the background) or wake it: a running AudioContext keeps
     * the output stream and its thread alive (perf overhaul, audit 02 defect 11). Waking needs no gesture once unlocked.
     */
    sleep(on) { if (!ctx) return; try { if (on) ctx.suspend(); else if (ctx.state === 'suspended') ctx.resume(); } catch (_) { /* closed */ } },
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
      if (muffleLp) { muffleLp.frequency.cancelScheduledValues(t); muffleLp.frequency.setValueAtTime(22000, t); }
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
    // TRAVERSAL (src/js/traversal/): water taken by a body (k: 0 a step, 1 a dive or a long fall), a hand closing on
    // a ledge or a rung, lava hissing round the feet, a heavy landing's scrape, a stroke through the water
    splash(k = 0.5) { noise(0.25 + k * 0.35, 900 + k * 500, 0.6, 0.25 + k * 0.45); noise(0.18 + k * 0.2, 320, 0.7, 0.15 + k * 0.3, 'lowpass'); if (k > 0.6) tone('sine', 140, 60, 0.2, 0.25); },
    grip() { noise(0.05, 1800, 1.2, 0.22); tone('sine', 180, 120, 0.06, 0.12); },
    sizzle() { noise(0.35, 4200, 0.9, 0.12); noise(0.25, 900, 0.5, 0.08, 'lowpass'); },
    scrape() { noise(0.22, 1400, 0.8, 0.16); },
    stroke() { noise(0.18, 700, 0.5, 0.07); },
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
