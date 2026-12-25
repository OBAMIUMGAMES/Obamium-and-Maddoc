/**
 * Tonua on the course: he is no playable fighter of the game yet, so his body here is his game model as a rigged GLB
 * (tools/parkour/export_tonua.mjs) with the parkour clips made for him, on the same controller. Course only.
 */
import { CONFIG } from '../../../src/js/config.js';
import { ClipFighter } from '../../../src/js/clipFighter.js';

const T = CONFIG.traversal.characters;
T.tonua = { ...T.toaku, walk: [0.8, 2], run: 4.6, sprint: 7.6, accel: 14, decel: 18, turn: 14, turnSprint: 6, runClipSpeed: 3, jump: 'clip', jumpVel: 7.6, jumpStart: 0.14,
  airAccel: 5, climb: 1.9, shimmy: 0.6, vaultMax: 0.75, rock: false, climbOff: 0.12, vaultRate: [0.8, 1.6], vaultDepth: 2.9, landRecovery: 0.7, tumble: true };
/** A light body: quick off the ground, long jumps for his size. */
const NONE = { poses: {}, loops: {}, breathLoops: {}, bonePoses: {}, recentre: {}, rootMotion: [], rootMotionCentred: [], groundAnchor: [], weapons: undefined, material: undefined };
export const tonuaConfig = { ...CONFIG.toaku, ...NONE, id: 'tonua', height: 1.74, radius: 0.42, sourceHeight: 1.75,
  clips: { Stand: 'Stand', Run: 'Run' }, gaits: ['Run'], idle: { clip: 'Stand', from: 0, to: 2, speed: 1 } };
export class DemoTonua extends ClipFighter {
  constructor(cfg, inst) { super(cfg, inst, 'tonua', ['Idle', 'Run']); }
}
