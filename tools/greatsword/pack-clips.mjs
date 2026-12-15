/**
 * DREADNOUGHT's greatsword moveset FROM THE GREAT SWORD PACK: which of the pack's 51 clips plays each of his armed
 * animations, and why - chosen from what their keyframes do (tools/greatsword/pack-inspect.mjs measures every clip:
 * the hips' travel and turn, the hands on the handle, the implied blade's path and speed, the feet; and draws them),
 * not from their file names ("great sword attack", for one, never strikes: its blade never passes 15 m/s - a
 * flourish over the shoulder). Times are the source clips' own seconds (30 fps).
 *
 * Each entry: `name` (the clip in dreadnought.glb), `segs` (one or more pieces of source clips, played in order: a
 * piece cross-faded into the previous over its `blend` s, placed so that its `align` point - a planted foot or the
 * hips - continues where the previous piece left it), `loop` (closed into a loop: its last `close` s eased onto its
 * first frame), `inPlace` (its travel taken out of the hips: the game moves him - locomotion), `fps` (sampling),
 * `match` ([from, to]: a transition's hips eased to begin where clip `from` begins and end where `to` begins).
 * The source clips' measured facts that decided each choice are in `why`.
 */

/**
 * The sword's handle in the X Bot's right-hand frame (glTF node frame): measured over all 1672 two-handed frames of
 * the pack (the lower palm to the upper; 90% within 23 degrees of it) - tools/greatsword/pack-inspect.mjs.
 */
export const SWORD_AXIS = [0.8514, 0.5223, 0.0479];

/** The grip the clips are baked with (CONFIG.weapons.greatsword.grips.pack): the right fist a little lower on the
 * handle than the old moveset's (his handle is long: its pommel reached back into his belly armour), the off hand 0.14
 * below it - the X Bot's palms are 0.07-0.25 m apart on the handle. */
export const PACK_GRIP = { primary: 0.40, secondary: 0.26 };

export const PACK = [
  // ---------------------------------------------------------------- stances
  {
    name: 'GS_Idle', segs: [{ src: 'great sword idle' }], loop: true, inPlace: true, close: 0,
    why: 'the combat stance: 2.0 s, a perfect loop (last frame = first, 0 deg), both hands on the handle throughout (palms 0.19 m), the blade raised forward ~35 deg, hips steady (0.99 m). Idles 2/4/5 wander (turns to -35/-45 deg, a hand to the face, the sword lowered to the ground)',
  },
  {
    name: 'GS_Rest', segs: [{ src: 'great sword idle (3)', from: 1.03, to: 2.43 }], loop: true, close: 0.35,
    why: 'out of combat: the part of idle (3) where the sword stands upright against his right shoulder in one hand (palms 0.5 m: the off hand free), barely moving (blade tip within 0.2 m) - his shoulder rest',
  },
  {
    name: 'GS_Sheathe', segs: [{ src: 'great sword idle (3)', from: 0.1, to: 1.03 }], match: ['GS_Idle', 'GS_Rest'],
    why: 'the guard lifted onto the shoulder: idle (3) from the guard until the rest (the off hand lets go at 0.3-0.4 s)',
  },
  {
    name: 'GS_Draw', segs: [{ src: 'draw a great sword 2', from: 0.37, to: 0.77 }], match: ['GS_Rest', 'GS_Idle'],
    why: 'the draw: the sword comes over his shoulder, upright, swung down into the two-handed guard (the off hand takes the handle at 0.5 s). Draw 1 is the empty hand reaching up behind the head and the first 0.37 s of draw 2 the blade behind his back - his sword is always in his hand (and his cape covers his back)',
  },
  // ---------------------------------------------------------------- locomotion
  {
    name: 'GS_Walk', segs: [{ src: 'great sword walk' }], loop: true, inPlace: true, close: 0, plant: 'height',
    why: 'forward walk, 1.11 m/s (straight along his facing), both hands on the handle (palms 0.20 m), blade raised before him; a perfect loop (2 steps, 1.37 s). Walk 2 walks backwards',
  },
  {
    name: 'GS_Run', segs: [{ src: 'great sword run (2)' }], loop: true, inPlace: true, close: 0, plant: 'height',
    why: 'forward run, 4.37 m/s, both hands on the handle (palms 0.08-0.12 m); a perfect loop (0.6 s). "great sword run" runs BACKWARDS (2.64 m/s along -Z) - its name says nothing of it',
  },
  // ---------------------------------------------------------------- the light combo: each hit begins where the last
  // one leaves the sword (the sweep ends on his right - the overhead cut's backswing starts there; the cut ends low on
  // his left, turned left - the spin carries that turn on round)
  {
    name: 'GS_Light1', segs: [{ src: 'great sword slash (3)', from: 0.2 }],
    why: 'the opener: the body coils left (+113 deg) and the blade sweeps low from his left across his front to the right (27-29 m/s at 0.8-0.97 s, knee to waist height - a Bohrok\'s height on him), ending on his right; back in the guard at 1.6 s',
  },
  {
    name: 'GS_Light2', segs: [{ src: 'great sword slash', from: 0.25 }],
    why: 'the follow-up: from the backswing behind his right shoulder (the sweep carries the sword there) over the head into a diagonal cut down to his left (28 m/s at 0.63 s), a lunge step, back in the guard at 1.23 s',
  },
  {
    name: 'GS_Light3', segs: [{ src: 'great sword high spin attack' }],
    why: 'the finisher: from the guard (its first frame: the chain fades into it as smoothly as into the guard of any move) the sword drawn back over his right shoulder (0.2 s, the blade nearly still: 9 m/s), a full turn to the left (+365 deg: the overhead cut\'s left turn carried on round) - the blade swept high across his front (30-33 m/s at 0.4 s), low behind him, raised overhead - and CHOPPED DOWN before him (32 m/s at 1.07 s) to 0.34 m off the ground (1.23 s): through anything standing in front of him, a Bohrok included; 2.4 m of travel; both hands on the handle throughout (palms 0.07-0.27 m apart). "slash (4)" (a spin into a rising cut, the first choice) never brings its blade below 1.09 m - his chest height, scaled up: it passed over every Bohrok\'s head (no finisher ever landed on one in the lab)',
  },
  // ---------------------------------------------------------------- CATACLYSM SLAM
  {
    name: 'GS_Slam',
    segs: [{ src: 'great sword casting', from: 0.1, to: 0.7 }, { src: 'great sword casting', from: 1.45, to: 4.45, blend: 0.12, align: 'hips' }],
    why: '"casting" strikes the ground: the sword raised overhead (0.1-0.6 s), swung down behind and over him while he drops to one knee, the blade flat on the ground 2.2 m before him at 2.47 s (its tip at 0.0 m), the kneel held, the rise. The overhead hold (0.7-1.45 s) is cut',
  },
  // ---------------------------------------------------------------- WARLORD'S REJECTION: the cut, then the kick
  {
    name: 'GS_Kick',
    segs: [{ src: 'great sword slash (2)', from: 0.5, to: 1.03 }, { src: 'great sword kick', from: 0.4, to: 1.5, blend: 0.14, align: 'LeftFoot' }],
    why: 'the cut: slash (2)\'s first blow (28 m/s at 0.83 s: high on his right down to his left, turning left); the kick: "great sword kick", a spinning right-leg kick (the foot 1.1 m before him at chest height at 0.6 s, the turn going on to a full circle) - entered where both turn left at ~+70 deg on the planted left foot. No clip of the pack cuts and kicks in one',
  },
  // ---------------------------------------------------------------- the block
  { name: 'GS_BlockIn', segs: [{ src: 'great sword blocking' }], why: 'the guard raised: 0.5 s, sinking 0.23 m and turning 63 deg, the blade horizontal above his head (palms 0.07 m)' },
  { name: 'GS_Block', segs: [{ src: 'great sword blocking (2)' }], loop: true, close: 0, why: 'the guard held: a perfect 0.97 s loop of the same pose' },
  { name: 'GS_BlockOut', segs: [{ src: 'great sword blocking (3)' }], why: 'the guard lowered: blocking played back the other way (0.5 s)' },
  { name: 'GS_BlockHit', segs: [{ src: 'great sword impact' }], why: 'a blow taken on the guard: the same pose (hips 0.75 m, palms 0.07 m) jolted - "impact", not a hit reaction' },
  // ---------------------------------------------------------------- hit reactions
  { name: 'GS_Hit', segs: [{ src: 'great sword impact (3)' }], why: 'struck high: the torso thrown back and twisted, the off hand flung off the handle (palms to 0.85 m), back in the guard at 1.0 s' },
  { name: 'GS_HitHeavy', segs: [{ src: 'great sword impact (2)' }], why: 'a heavy blow to the body: he doubles over (the head down to 1.04 m) and straightens, both hands kept on the handle' },
  // ---------------------------------------------------------------- WARLORD RAGE
  { name: 'GS_PowerUp', segs: [{ src: 'great sword power up' }], why: 'the sword raised upright before him, the head thrown back (1.7-2.1 s), held, lowered into the guard (3.1 s): his rage' },
];
