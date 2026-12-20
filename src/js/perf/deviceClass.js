/**
 * THE DEVICE CLASS (design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "Scalable quality"): what a phone is likely able to do,
 * judged once at boot, before the renderer exists, from what the browser tells of it - the GPU's name, the memory, the
 * cores. It decides only what cannot change later without a new renderer (MSAA, the shadow filter) and where the
 * quality ladder starts (qualityLadder.js); the ladder still moves from there on the frames the phone really draws,
 * up as well as down. The rung the ladder last held steady on this phone, when the game has one stored, outranks the
 * guess: it was measured.
 *
 *   low    an old or entry phone (Mali-G31/G52/G57/G68 - the Tab S9 FE -, T8xx, Adreno 5xx and older or 610/612, PowerVR, 3 GB or less, 4 cores
 *          or fewer): no MSAA, the plain shadow filter, the ladder from its `lod` rung (shadows every other frame, less
 *          distant vegetation, fewer optional effects, the finest props nearer) - the same picture, simplified at
 *          the distance
 *   mid    upper mid-range (Mali-G71..G78, Adreno
 *          613..630): MSAA, soft shadows, the ladder from its `shadows` rung
 *   high   flagships (Adreno 640+, Mali-G710+ and Immortalis, Xclipse, Apple, desktop GPUs): everything, from the top
 *
 * Pure (tests/unit/perf/device-class.test.mjs).
 */
import { RUNGS } from './qualityLadder.js';

/** The class's settings: `msaa`, `softShadows`, `start` (the ladder rung it starts on, 0 = everything). */
export const CLASSES = {
  low: { msaa: false, softShadows: false, start: RUNGS.indexOf('lod') + 1 },
  mid: { msaa: true, softShadows: true, start: RUNGS.indexOf('shadows') + 1 },
  high: { msaa: true, softShadows: true, start: 0 },
};

/**
 * The class of the GPU named `gpu` alone ('' when the name tells nothing).
 * @param {string} gpu WEBGL_debug_renderer_info's UNMASKED_RENDERER_WEBGL (as perf/gpuTimer.js rendererName reads it)
 * @returns {'low'|'mid'|'high'|''}
 */
export function gpuClass(gpu) {
  const g = String(gpu || '');
  let m;
  if ((m = /Adreno[^0-9]*(\d{3})/i.exec(g))) {
    const n = +m[1];
    if (n >= 640) return 'high';
    if (n >= 613 && n < 700) return 'mid';
    if (n >= 700) return 'high';
    return 'low';                                     // 610, 612, 5xx and older
  }
  if (/Immortalis/i.test(g)) return 'high';
  if ((m = /Mali-?G(\d{2,3})/i.exec(g))) {
    const n = +m[1];
    if (n >= 100) return n >= 710 ? 'high' : n >= 610 ? 'mid' : 'low';   // G710/G715/G720+ high; G610/G615 mid; (G310 low)
    // (G57 and G68 low: the Tab S9 FE's G68 measured ~8-13 FPS at mid on the owner's device, 0.39.0; G71..G78 mid)
    if (n >= 71) return 'mid';
    if (n >= 57) return 'low';
    return 'low';                                     // G31, G51, G52
  }
  if (/Mali-?T\d/i.test(g) || /Mali-?4\d\d/i.test(g)) return 'low';
  if (/PowerVR|IMG|Vivante|VideoCore/i.test(g)) return 'low';
  if (/Xclipse|Apple|NVIDIA|GeForce|Radeon|AMD|Intel\(R\) (Iris|Arc)|Arc\(TM\)/i.test(g)) return 'high';
  if (/Intel|UHD|HD Graphics/i.test(g)) return 'mid';
  if (/SwiftShader|llvmpipe|Software/i.test(g)) return 'mid';    // (headless checks: the shipped look, not a phone)
  return '';
}

/**
 * The device's class.
 * @param {{gpu?:string, memory?:number, cores?:number}} d `memory`: navigator.deviceMemory (GB, rounded down by the
 *   browser, absent on some); `cores`: navigator.hardwareConcurrency
 * @returns {{name:'low'|'mid'|'high', why:string, msaa:boolean, softShadows:boolean, start:number}}
 */
export function deviceClass({ gpu = '', memory = 0, cores = 0 } = {}) {
  let name = gpuClass(gpu), why = name ? `gpu ${gpu}` : 'gpu unknown';
  if (!name) name = 'mid';
  // a software renderer is the headless tools' (SwiftShader in a container of a few cores): the shipped look, kept apart
  // from the phone rules below so the checks and pictures do not change with the machine that runs them
  if (/SwiftShader|llvmpipe|Software/i.test(gpu)) return { name, why, ...CLASSES[name] };
  // a phone short of memory or cores is held at low whatever its GPU (the island's data alone is a few hundred MB)
  if (memory > 0 && memory <= 3) { name = 'low'; why += `, ${memory} GB`; }
  else if (cores > 0 && cores <= 4 && name !== 'high') { name = 'low'; why += `, ${cores} cores`; }
  return { name, why, ...CLASSES[name] };
}

/**
 * Where the ladder starts: the rung stored for this phone when there is one (it was held steady here), else the class's.
 * @param {{start:number}} cls deviceClass()
 * @param {number|null} stored the stored rung (perfManager: `bib.perfLevel`), null when none
 */
export function startRung(cls, stored) {
  if (Number.isInteger(stored) && stored >= 0 && stored <= RUNGS.length) return stored;
  return cls.start;
}
