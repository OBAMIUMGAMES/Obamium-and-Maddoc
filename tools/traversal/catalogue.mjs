/**
 * THE TRAVERSAL CATALOGUE: every runtime clip (TR_*) of the traversal library - which source clip of the pack
 * (assets/source/traversal/animations.zip, converted by tools/traversal/convert.py) it is cut from, how it is played,
 * where its root lies, and its events. tools/traversal/bake.mjs bakes every entry for every character through that
 * character's bone map; the runtime (src/js/traversal/) reads what the bake writes into each GLB's metadata.
 *
 * SINCE 0.62.0 the vault, climb, hang, mantle, drop, landing and slide clips here are no longer in the game: the parkour
 * moves (PK_*) and the hang made by tools/parkour/library.mjs take their place. After a new bake, run library.mjs again.
 *
 * Times (`from`, `to`, `at`, `air`, `events`) are SOURCE seconds; the bake converts them to the runtime clip's own time
 * (a reversed clip runs from `to` back to `from`).
 *
 *   mode     'loop'  a cycle, played looping; `inPlace` axes have their travel taken out (the controller moves the
 *                    character) and `speedAxis`' travel per second is stored as the clip's speed (playback rate =
 *                    actual speed / clip speed: no foot sliding);
 *            'once'  a one-shot driven by normalised time; its root curve is stored (root motion the controller may
 *                    apply, adapt to real geometry or ignore when physics moves the character);
 *            'pose'  one frame held, breathing (`period` s) - a rest pose: hanging still, holding on to a wall.
 *   root     where the character's position (its root: the model's origin) lies under the body:
 *            'ground' on the floor (y 0); inside the `air` interval at the body's lowest point (physics moves the
 *                     character through the air; the clip only shapes the body over it);
 *            'air'    at the body's lowest point (a fall loop);
 *            'hang'   at the lowest point of a body hanging from a ledge (the ledge and the wall in the clip's frame are
 *                     stored: the runtime lines the clip up with the real ledge);
 *            'climb'  as 'hang', on a wall (the wall's face stored);
 *            'water'  at the water's surface (`waterline`: which source bone the surface passes, and how far above it);
 *            [a, b]   from family a to family b over the clip (jumping up to a ledge, pulling up over it, letting go).
 *   adapted  how the clip differs from its source (shown in docs/TRAVERSAL_SYSTEM.md); absent: retargeted as it is.
 */
export const CLIPS = {
  // --- ON THE GROUND -------------------------------------------------------------------------------------------
  TR_Idle: { src: 'Breathing Idle', mode: 'loop', fps: 10, root: 'ground', inPlace: 'xz',
    use: 'exploration idle (combat keeps each fighter\'s own idle)' },
  TR_Walk: { src: 'Walking', mode: 'loop', fps: 30, root: 'ground', inPlace: 'xz', speedAxis: 'z',
    use: 'walking: a slight push of the stick' },
  TR_Sprint: { src: 'Fast Run', mode: 'loop', fps: 30, root: 'ground', inPlace: 'xz', speedAxis: 'z',
    use: 'sprinting (the SPRINT toggle)' },

  // --- JUMPING, FALLING, LANDING -------------------------------------------------------------------------------
  TR_JumpStand: { src: 'Falling To Landing', from: 0, to: 0.7, reverse: true, mode: 'once', fps: 30, root: 'ground',
    air: [0, 0.245], events: { takeoff: 0.245 },
    use: 'standing jump: crouch, push off, the arms swung up, tuck',
    adapted: 'Falling To Landing played backwards (a landing absorbed is a jump pushed off): the pack has no standing jump' },
  TR_Leap: { src: 'Jump', mode: 'once', fps: 30, root: 'ground', air: [0.03, 0.645],
    events: { takeoff: 0.03, apex: 0.36, land: 0.645 },
    use: 'running jump, jumping over a low obstacle, jumping down' },
  TR_Vault: { fingers: true, src: 'Jumping', mode: 'once', fps: 30, root: 'ground', air: [0.17, 0.84],
    events: { takeoff: 0.17, plant: 0.55, release: 0.72, land: 0.84 },
    use: 'vault over a box: both hands planted on its top (the source plants them at 0.82 m, 0.55-0.70 s)' },
  TR_Fall: { src: 'Falling Idle', mode: 'loop', fps: 30, root: 'air', inPlace: 'xz',
    use: 'falling: off a cliff or a platform, a long descent, lost footing, after a drop' },   // (0.62.1: library.mjs makes its own in place of these two)
  TR_SkyFall: { src: 'Falling_1', mode: 'loop', fps: 30, root: 'air', inPlace: 'xz',
    use: 'a long free fall: TR_Fall gives way to it once a descent lasts jump.skyAfter s or drops jump.skyDrop m',
    adapted: 'Falling_1.fbx, sent by the owner apart from the pack (kept, like the pack, out of the repository)' },
  TR_Land: { src: 'Falling To Landing', mode: 'once', fps: 30, root: 'ground', air: [0, 0.245],
    events: { land: 0.245, recovered: 0.85 }, use: 'normal landing (short recovery)' },
  TR_LandHard: { src: 'Hard Landing', mode: 'once', fps: 30, root: 'ground', air: [0, 0.04],
    events: { land: 0.04, recovered: 1.85 }, use: 'hard landing (recovery scaled by severity)' },
  TR_LandRoll: { src: 'Falling To Roll', mode: 'once', fps: 30, root: 'ground', air: [0, 0.46],
    events: { land: 0.46, up: 1.62, recovered: 1.85 }, use: 'landing into a forward roll (only with clear ground ahead)' },

  // --- LEDGES AND WALLS ----------------------------------------------------------------------------------------
  TR_HangJump: { fingers: true, src: 'Idle To Braced Hang', mode: 'once', fps: 30, root: ['ground', 'hang'], hangFrames: [1.0, 1.25],
    events: { takeoff: 0.53, grab: 0.63, settled: 1.0 }, use: 'jump up to a ledge and catch it (Jump To Hang)' },
  TR_Hang: { fingers: true, src: 'Braced Hang Shimmy', at: 0, mode: 'pose', period: 2.6, root: 'hang',
    use: 'hanging still from a ledge (the stick released)',
    adapted: 'the first frame of Braced Hang Shimmy held, breathing: the pack has no hanging idle' },
  TR_ShimmyR: { fingers: true, src: 'Braced Hang Shimmy', mode: 'loop', fps: 30, root: 'hang', inPlace: 'x', speedAxis: 'x',
    use: 'shimmying right along a ledge' },
  TR_ShimmyL: { fingers: true, src: 'Braced Hang Shimmy', mode: 'loop', fps: 30, root: 'hang', inPlace: 'x', speedAxis: 'x', mirror: true,
    use: 'shimmying left along a ledge',
    adapted: 'Braced Hang Shimmy mirrored: each bone plays its opposite\'s motion reflected across the body (not turned round)' },
  TR_Mantle: { fingers: true, src: 'Braced Hang To Crouch', mode: 'once', fps: 30, root: ['hang', 'ground'], hangFrames: [0, 0.1],
    events: { release: 0.85, top: 0.9 }, use: 'pulling up over a ledge into a crouch (also the top of a climb and of a ladder)' },
  TR_Drop: { fingers: true, src: 'Braced Hang Drop', mode: 'once', fps: 30, root: ['hang', 'ground'], hangFrames: [0, 0.2],
    events: { release: 0.42, land: 0.77 }, use: 'letting go of a ledge (JUMP while hanging)' },
  TR_ClimbUp: { fingers: true, src: 'Climbing Up Wall', mode: 'loop', fps: 30, root: 'climb', inPlace: 'y', speedAxis: 'y',
    use: 'climbing up a wall or a ladder' },
  TR_ClimbDown: { fingers: true, src: 'Climbing Down Wall', mode: 'loop', fps: 30, root: 'climb', inPlace: 'y', speedAxis: 'y',
    use: 'climbing down a wall or a ladder' },
  TR_ClimbIdle: { fingers: true, src: 'Climbing Up Wall', at: 0, mode: 'pose', period: 2.8, root: 'climb',
    use: 'holding on to a wall or a ladder (the stick released)',
    adapted: 'the first frame of Climbing Up Wall (all four limbs on the wall) held, breathing' },

  // --- SLIDING DOWN SLOPES -------------------------------------------------------------------------------------
  TR_SlideIn: { src: 'Running Slide', from: 0, to: 0.6, mode: 'once', fps: 30, root: 'ground',
    use: 'dropping into a slide', adapted: 'the first 0.6 s of Running Slide' },
  TR_Slide: { src: 'Running Slide', at: 0.6, mode: 'pose', period: 0.7, root: 'ground', jitter: true,
    use: 'sliding down a slope too steep to stand on',
    adapted: 'Running Slide\'s sliding frame (0.6 s) held, with a small shake: never the whole clip from its start again' },
  TR_SlideOut: { src: 'Running Slide', from: 0.6, to: 1.533, mode: 'once', fps: 30, root: 'ground',
    events: { up: 1.25 }, use: 'getting up out of a slide, into a run', adapted: 'Running Slide from 0.6 s' },

  // --- WATER ---------------------------------------------------------------------------------------------------
  TR_Dive: { src: 'Run To Dive', mode: 'once', fps: 30, root: 'ground', air: [0.57, null],
    events: { takeoff: 0.57, entry: 0.855, under: 1.05 },
    use: 'automatic dive into deep water (the hands enter the water at the clip\'s floor level)' },
  TR_Swim: { src: 'Swimming', mode: 'loop', fps: 15, root: 'water', inPlace: 'xz', speedAxis: 'z',
    waterline: { bone: 'Spine2', above: 0.07 }, use: 'swimming at the surface' },
  // --- THE HANDS ----------------------------------------------------------------------------------------------
  // The clips above that do not grip (no `fingers`) carry no finger tracks: their hands take this relaxed pose (the
  // runtime weighs it by those clips' weights) - a fighter's GLB would otherwise spend half its size on fingers
  // that do not move
  TR_Hands: { src: 'Breathing Idle', at: 0, mode: 'pose', period: 1, root: 'ground', handsOnly: true,
    use: 'the fingers\' rest pose under the clips that do not grip',
    adapted: 'the fingers of Breathing Idle\'s first frame, alone' },
  TR_Tread: { src: 'Treading Water', mode: 'loop', fps: 15, root: 'water', inPlace: 'xz',
    waterline: { bone: 'Neck', above: -0.02 }, use: 'treading water (the stick released while swimming)' },
};

/**
 * Source clips of the pack not baked, and why (recorded in docs/TRAVERSAL_SYSTEM.md).
 */
export const NOT_BAKED = {
  Falling: 'a horizontal skydive: Falling Idle reads better for the falls Mata Nui has',
  'Ascending Stairs': 'not in the brief: the controller steps up stairs with the walk and the run',
  'Descending Stairs': 'not in the brief: as Ascending Stairs',
};

/**
 * Animations the brief names that the pack does not have, and what stands in for each.
 */
export const MISSING = {
  'Standing jump': 'TR_JumpStand - Falling To Landing played backwards',
  'Jump loop': 'TR_Fall (Falling Idle) after the jump\'s own airborne frames',
  'Jumping Down': 'TR_JumpStand or TR_Leap off the edge, then TR_Fall and a landing - only where the drop suits it',
  'Vault Over Box': 'TR_Vault - the source "Jumping" is a box vault (hands planted on a 0.82 m top)',
  'Jump Over': 'TR_Leap - the source "Jump" (a running leap) over the obstacle',
  'Braced Hang idle': 'TR_Hang - Braced Hang Shimmy\'s first frame held, breathing',
  'Climbing idle': 'TR_ClimbIdle - Climbing Up Wall\'s first frame held, breathing',
  'Climbing To Top': 'TR_Mantle (Braced Hang To Crouch) from the top of a climb or a ladder',
  'Ladder clips': 'TR_ClimbUp / TR_ClimbDown / TR_ClimbIdle on the ladder\'s plane; TR_Mantle at the top',
  'Swimming To Edge': 'TR_Tread to the edge, then TR_Hang and TR_Mantle (or walking out on a beach)',
  'Freehang Climb': 'not provided - disabled (never searched for, never required)',
};
