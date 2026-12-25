/**
 * Small shared pieces of the traversal controller (src/js/traversal/traverser.js and its mode modules): number
 * helpers and the sets of modes that behave alike. Pure.
 */
import { smooth } from '../pose.js';

export { smooth };
/** v kept within [a, b]. */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** v kept within [0, 1]. */
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** From a to b by k. */
export const lerp = (a, b, k) => a + (b - a) * k;
/** v moved toward `to` by at most `step`. */
export const approach = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

/** Modes in which a blow hurts but does not stagger him: his hands hold on, or the move is committed. */
export const BRACED = new Set(['climbOn', 'climb', 'hang', 'hangJump', 'mantle', 'lower', 'wallDive', 'ladder', 'vault', 'dive', 'swim', 'slide', 'ease']);
/** Modes in which his hands are taken (a carried weapon is put away while they last). */
export const HANDS_BUSY = new Set(['climbOn', 'climb', 'hang', 'hangJump', 'mantle', 'lower', 'wallDive', 'ladder', 'vault', 'dive', 'swim']);
/** Modes placed by the controller itself (no gravity): the body's ground is where it is. */
export const HELD = new Set(['climbOn', 'climb', 'hang', 'hangJump', 'mantle', 'lower', 'wallDive', 'ladder', 'ease']);
/** Modes the SPRINT toggle may be switched in. */
export const SPRINTABLE = new Set(['ground', 'squat', 'air', 'land', 'vault', 'slide']);
/** Fighter states something else drives: the traversal never takes the body from them. */
export const OWNED_ELSEWHERE = new Set(['cine', 'ultimate', 'galaxy', 'overflow', 'dead', 'scripted', 'grabbed', 'thrown', 'launched', 'ragdoll',
  'rollover', 'down', 'getup', 'pinned', 'victory']);

/** The game's yaw convention: facing f looks along (sin f, cos f). */
export const yawOf = (x, z) => Math.atan2(x, z);
