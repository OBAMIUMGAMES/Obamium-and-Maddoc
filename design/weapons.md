# Weapons — the greatsword and the weapon framework

How a fighter holds, finds, takes and fights with a weapon, and how a future Self-MOC gets one. The
first weapon is **DREADNOUGHT's greatsword** (Meshy's "Golden Flame Trident" export): it manifests on
the first boss wave of the horde and is a selectable configuration in VS MODE.

## Framework (`src/js/weapons.js`, `src/js/armIk.js`)

A weapon is a rigid prop — its own model, `assets/models/<id>.glb`, built by `tools/build-weapon.mjs`
(the export's auto-rig is dropped, textures to WebP, meshopt) — that rides on a fighter's hand bone in a
**socket**: a position and orientation in the bone's frame, so it inherits every animation. Everything
the game knows about it is one definition, `CONFIG.weapons.<id>`:

| Field | Meaning |
|---|---|
| `owner`, `hand`, `offHand` | the fighter it belongs to; the leading hand's side; the trailing hand's |
| `model`, `sizeFactor`, `material` | its asset; its size as a multiple of the holder's model scale; a look-dev override (the exports are matte) |
| `grip.primary`, `grip.secondary`, `grip.inset` | where each hand holds the handle by default (the model's own units, +Y from the pommel to the tip) |
| `guard`, `blade: [base, tip]`, `thickness`, `edgeSign` | the landmarks hit detection and the trail use; which way the edge faces in the fist |
| `fist` | **the one attachment transform**, fitted at load from the holder's *closed fist* on the frames of a clip (`{ clip, from, to, frames }`): the fingers curl around the handle, so their curl planes' normal is the handle's axis (taken toward the thumb's side, where the blade comes out) and the circle they wrap is its centre — both in the hand bone's frame, so any pose will do. `offFist` (default the same clip) fits the trailing hand's own fist for its alignment on the handle |
| `grips` | name → `{ primary, secondary, tweak? }`: every grip shares the fist's orientation and differs only in where along the handle the hands hold (the slam wide, the rest low, the block with the off hand above the lead hand), so easing between grips slides the handle through the fists and never re-seats the blade |
| `gripBlend` | /s: the socket eases between grips; it never snaps |
| `trail` | the blade trail's colours, sample count and life |
| `hud` | the holder's buttons while it is held (`punch: 'SWORD'`, `grab: false`) |
| `pickup` | how it stands in the ground as a collectable (tilt, spin, how much of the blade is buried, the pickup distance, the prompt's label, the glow and embers) |
| `manifest` | the manifestation sequence (below) |

The pieces, all reusable:

- `handFrame()` — a hand's axes from its finger bones (along the fingers, toward the thumb, the palm's
  normal). `fitFist()` measures the closed fist (above); `socketFromFist()` builds the socket — the primary
  grip point at the fist's centre, the blade along the fist's axis, the edge along the knuckles — and
  `fitGrips()` every grip from one fist. `poseArmForWeapon()` poses an arm onto a weapon by arm IK with the
  hand turned so the weapon points a given way (the armed idle, the guard and the block are baked with it;
  `offHand: true` brings the other hand onto the secondary grip at bake time too).
- `Weapon` — the prop in its socket: `attach()` / `detach()`, `setGrip()` (eased), `captureFromWorld()`
  (re-parent a weapon from the world without moving it a millimetre), `reclaimProp()` (the prop back after it
  was shown planted), `bladePoints()` / `primaryGrip()` / `secondaryGrip()` / `handleAxis()` in the world, and
  its `trail`.
- `holdTwoHanded()` — **both hands on the weapon**, every frame it is held two-handed. The weapon keeps the
  rotation its lead hand gives it (the animation's swing); its position moves as little as needed
  (`nearestInTwoBalls`) for both wrists to stay within `comfort` of their arm's length — so no arm ever
  straightens toward a handle out of its reach, and nothing stretches; the lead arm carries it there, and the off
  hand closes on the secondary grip, its fist wrapped round the handle and rolled about it so the wrist sits on
  the shoulder's side straight with the forearm, the elbow down and out (`pole`). Blended by a weight on a
  smoothstepped ramp: the off hand is seen travelling to the handle and arrives exactly.
- The **sword driver** (`src/js/dreadnought.js` `swordDrive`): the lead arm by IK (`poseArmForWeapon`) to a pose of the
  sword given in a frame at the chest bone that follows the chest's turn (all of it for the spin, 30 % for the carry)
  and none of its lean; with `autoRoll` the blade is turned about its own axis in the fist each frame for the
  straightest wrist (a roll keeps the blade's line; only some let the hand lie along the forearm), pulled toward the
  keyed roll and last frame's so it never flips; a driven move that ends lets go over `driveRelease` s. Forward-right
  and back past the left hip are the only blade directions across the forearms (a scan of every direction at the
  spin's wind-up, slash and follow-through); the second would carry the blade through his own hips, so the spin holds
  the first and lets the body's turn sweep it round.
- `armIk.js`: `placeHandIK()` places a hand whose world rotation is decided, exactly, in one solve (its offset
  turned **and scaled** before the wrist is solved); `naturalHandIK()` builds the arm the way a body bends — the
  elbow a hinge about the forearm's own +X (measured on the clips), the upper arm rolled so it bends in the arm's
  plane, the elbow's swing round the shoulder–wrist line chosen for the least twist at the shoulder and the wrist,
  the wrist's remaining twist shared with the forearm — so procedural arms never wring the skin;
  `nearestInTwoBalls()`; `armRest()` / `bindLocalQuaternion()` read rest rotations off the skinned mesh's bind
  matrices.
- `offHandToGrip()` — the off hand onto a grip when a two-handed pose is baked (the block); `secondaryHand()` is
  its live wrapper, kept for tools.
- `bladeSweepHits()` / `SweepStrike` — swept blade hits: the blade's centre line last frame and this frame,
  substepped (a fast tip never tunnels), against each enemy's body on the ground plane (`pad`: the blade's
  thickness), and in height the blade's band — its lowest point less `bottom`, its highest plus `top` — must
  overlap the enemy's body: a blade raised over an enemy's head misses, one at a giant's waist still catches a
  short enemy (`bottom` 1.1 m for the greatsword: it is a metre wide). One hit per enemy per swing; a blade
  that has not moved strikes nothing; hits are knocked outward from the attacker.
- `BladeTrail` — a curved energy ribbon: the base and tip recorded every frame, Catmull-Rom interpolated
  between records (3 steps each), 4 columns across the blade from faint near the guard to bright at the tip,
  every row fading with age; additive, one draw while it shows.
- `DroppedWeapon` — a weapon let go of (its holder knocked out): it leaves the hand where it was and falls
  flat onto the sand (no physics: it never pushes a body, the ragdoll never feels it).
- `WeaponPickup` — the weapon standing in the ground (tilted, the blade buried), its glow and embers,
  the grip point in the world, `near(fighter)`; `pickManifestSpot()` — a random valid spot: in range of the
  player, inside the arena, on his level and a straight walk away, clear of walls / obstacles, not under
  anyone; `null` when nothing fits (the mode then falls back to the map's spawn point).
- `attractEnemies()` / `areaStrike()` — foundations for cinematic weapon specials: a gravitational pull
  toward a point (bosses resist, bodies already there are held) and an area blow around a point. Not wired
  to any move yet (the planned gravitational special).

The events (`src/js/weaponEvent.js`) are directors like the boss encounter's: on game time, controls
locked, the camera taken as a pose and a weight the mode blends over its own, the page reached only
through hooks — so the whole flow runs in unit tests.

## DREADNOUGHT's greatsword

**Asset.** `tools/build-weapon.mjs assets/models/greatsword.glb <export>`: 25.8 k vertices, one 1024²
WebP, 634 KB. Landmarks measured on the mesh: pommel 0–0.3, grip 0.3–0.55, guard ~0.62, blade 0.72–1.70
(model units). At his scale (2.75 ×) it is 4.7 m from pommel to tip. Material: metalness 0.62,
roughness 0.42 (the export is matte). The four sword clips were added to `assets/models/dreadnought.glb`
(`tools/build-character.mjs --keep-textures`, since the base exports are no longer at hand): Attack,
Heavy_Hammer_Swing, Sword_Parry_Backward, Sword_Shout — all on his 66-joint rig, verified.

**In the hand (0.17.0 — the root cause of the "sword on the wrist" look).** 0.16's sockets were fitted from
the *hands' relative position* on the Attack clip; measured, that axis ran almost straight through the palm
(its dot with the palm normal −0.95: the clip's hands are stacked back-to-palm, not along a handle), so the
sword stuck out of the back of the hand. The socket is now fitted from the **closed fist itself**
(`fist: { clip: 'SwordHeavy', from: 0.2, to: 1.7 }`): on the heavy clip the fingers curl 171° around an
axis of (−0.59, −0.07, 0.80) in the right hand's frame, a 4.6 cm handle centred 12.4 cm up the hand — the
same fist pose (to 11°) as every other sword clip, including the spin upload — so there is one authoritative
attachment transform, and the grips only slide along the handle (`default` .47 / .27, `heavy` .56 / .10,
`rest` .40 / .27, `block` .35 / .55). The off hand meets the handle by IK in every two-handed moment (the
spin, the slam, the guard, the kick, the block), its fist turned to wrap the handle; it is free in the
one-handed ones (the shoulder rest, the shout). Debug: `window.__game.debugWeapon(true)` draws both hands'
frames, the fists' centres, the pivot and grip points, the blade, the recent sweep (red while it can strike),
struck enemies and the block's coverage; `window.__game.lab({ dummies })` is an isolated animation
environment (no waves, passive Bohrok dummies).

**The stretched arm (0.17.1 — root cause).** In 0.17.0 the off hand's live IK read the weapon's rotation off
the lead hand's *world matrix*, which carries the rig's 2.75× scale (a rotation read off a scaled matrix is not
a rotation), and a scratch quaternion was overwritten in the middle of the expression that turned the hand: the
left hand bone got a rotation about twice unit length, so the hand and fingers were drawn six times their size
and thrown off the handle — measured on the skinned mesh, 30–35 % of the left arm's skin edges stretched past
1.35× their rest length (up to 24×) in every two-handed move: the spin, the slam, the kick, the guard, the block.
The fist's offset was applied unscaled too. All fixed (rotations from decomposed world quaternions, no shared
scratch, the offset scaled, the hand placed exactly); the left arm is now at the unarmed clips' level (0.4–1.5 %
past 1.35×). Separately the two-handed guard, as authored, put the handle 1.4 arm-lengths from the left
shoulder: the hold now brings the sword within reach.

**Armed idle (the reference image).** Baked at load (`breathLoops.SwordIdle`): the upright stand-up frame
with a wide stance and the chest up; the **right arm solved by IK** (`arm.palm`, `arm.aim`, `arm.roll` in
his own frame) so the fist is raised beside the jaw, the sword's flat rests 8–10 cm over the right pauldron
and the blade climbs up and to the left behind his head — a spec found by a clearance search over the
skinned mesh (`/tmp` tools; the blade box against the head, horns, pauldron and chest: no vertex inside it),
the closest pose to the reference that this model's horns and pauldrons allow; the fingers closed on the
handle from the heavy clip; the left arm loose at his side; breathing moves the chest and the sword arm a
little. The two-handed **guard** (`SwordGuard`) is a baked upright ready stance of his own (feet wide, a
slight crouch, both hands on the handle before his right hip, the blade forward and up), not the Attack
clip's crouched first frame any more.

**Stances.** The sword rests on his shoulder until he acts: a blow of his, a block or a hit taken puts him in
the guard, and **1.6 s after the action ends** (the clock runs from its end) he returns to the shoulder rest
by himself — an enemy nearby or a locked target never holds him in the guard. Nothing snaps: the socket eases
between grips, the stances cross-fade, the layer and the IK blend.

**Walking and running: both hands on the sword (the carry, 0.17.1).** No sword locomotion clip was supplied.
The reference search (souls-like two-handed greatswords, HEMA guards, game animation packs) gave two ways of
moving with a two-handed sword: the blade on the shoulder, or held up before the body in both hands (Vom Tag).
This model's horns and pauldrons and its short arms rule the shoulder carry out (the blade crosses the right horn,
or the left hand cannot reach the handle), so he carries it **upright before his right breast in both hands**, the
blade up and leaning 25° out over his right side (`sword.carry`, from a reach and clearance search over the skinned
mesh: both elbows bent; its roll about the blade the one that wrings the arms least). Measured on every frame
against the blade's own outline (its width and thickness slice by slice along it), the carry keeps the blade 0.57 m
(walk) and 0.47 m (run) from his head and horns and at least 0.29 m from all of him but the fists on the handle; the
nearest it comes is 8 cm from a shoulder in the first half-second of a run from standing, as the hold blends in. It
is held by the **sword driver**: the lead arm by IK to that pose in a frame at his
chest that follows 30 % of the chest's turn and none of its lean, so the blade keeps its angle while he leans
20° (walk) to 40° (run) into the stride, riding each step a little (`sway`). In either stance the off hand closes
on the handle over 0.25 s as he starts moving and lets go again when he stops in the shoulder rest.

**Moveset (0.19.0): `design/greatsword-moveset.md`.** Seven clips authored for his rig and this sword (`tools/greatsword/`)
replace 0.16–0.18's borrowed Mixamo clips (the axe spin, the hammer slam, the parry hop; the old model is kept at
`assets/source/dreadnought/dreadnought-0.18.0.glb`): the combat stance (`GS_Idle`, replacing the baked `SwordGuard` as the
guard), the three-hit combo (SWORD taps), CATACLYSM SLAM (SWORD held), WARLORD'S REJECTION (KICK), the roll (DODGE with the
stick) - the BLOCK below is unchanged, on DODGE held with the stick neutral. Both hands are baked on the handle on the
`moveset` grip (.44 / .18): once a move's clip has blended in no IK runs at all; the off hand's hold below works only in
cross-fades, the shoulder rest, the carry and the block.

| Move | Clip | Numbers |
|---|---|---|
| SWORD taps — the combo | `GS_Light1` cleave → `GS_Light2` reverse diagonal → `GS_Light3` executioner's finisher; a press inside a hit's queue window chains at its chain pose | 20 / 22 / 36 damage, reach 5.0–5.4 m; light cooldown 0.8 s after the string |
| SWORD held 0.35 s — CATACLYSM SLAM | `GS_Slam`: the plant shows while held; the blade meets the ground at 1.10 s | the shockwave by distance: 70 in the core (launched) → 28 at 4.5 m; cooldown 3.5 s |
| KICK — WARLORD'S REJECTION | `GS_Kick`: the cut, then the launching front kick (the leg swept) | 20, then 40 (lift 7.5, forced launch); cooldown 6 s |
| DODGE + stick — the roll | `GS_Roll`, toward the stick | evasion 0.10–0.42 s, 3.2 m, cooldown 1 s |
| BLOCK (DODGE held, stick neutral) | a baked braced stance (`SwordBlock`) | below |
| GRAB | none: hidden and dropped | — |
| INSATIABLE DOMINION | as before; ×1.5 on every sword blow | — |
| Victory (VS) | Sword_Shout's first 2.5 s: the sword raised, the roar; the results wait for it | — |

**BLOCK** (`CONFIG.dreadnought.sword.block`; armed only — unarmed he keeps his dive roll): **hold** the
button: the guard comes up over ~0.23 s and stays while the button is down (a tap: at least 0.15 s, then
down again — never a toggle), at most 4 s, then a 5 s cooldown; the button must come up before another block
(no re-arming by holding on). Planted (no walking; he turns with a lock). Frontal blows (within 140° of his
facing) lose 80% of their damage (heavy ones 60%), 75% of their knockback and never stagger him; a heavy blow
also costs 1 s of the hold, and one that drives the hold past 4 s crushes the guard (he staggers). A frontal
grab whiffs on him. Blows from behind or outside the angle land in full and break the guard; **unblockable**
ones (Sidorak's charge) always do. Every blow taken on the blade: purple and gold sparks and a flash at the
blade, a metallic clash (`audio.clash`), a shudder, hit-stop, the recoil flinch (torso and arms). The HUD's
BLOCK button shows the hold used, then the cooldown, as its wedge. Keyboard: Shift held.

**Hitstun that wears off** (every clip fighter, `CONFIG` STAGGER): a blow within 1.4 s of the last shortens
the stagger by 0.72 each time (never under 45% of hurtTime), and the 4th blow in a row ends with a 0.35 s
breather (invulnerability) — a fighter under a rain of blows can always block, step away or strike back;
no blow is armoured by it.

**Tracking.** Armed moves turn toward their target at 4.5 rad/s (his fists 9) until each move's `trackUntil`, adding a
capped lunge to the clip's own step when the target stands beyond reach; the slam commits to its line at 0.8 s; the
roll never turns (it was turned to the stick).

**Hit detection** never reuses the punch volumes: the blade's base and tip are read off the socket every
frame of the active window and swept (above), the same rule in the horde and in VS; the trail and the
hitboxes read the same two points. Every sword hit: sparks, a purple flash, hit-stop (35 / 60 ms), a shake,
the hit sound; the slam's ground impact alone cracks the ground (a pooled decal, tinted to the ground: sand or stone,
`CONFIG.surfaces`), raising dust and debris in the ground's own colours. The kick sweeps the kicking leg (knee to toes) the
same way.

**Knocked out with the sword** (VS): he lets go of it as he falls — it leaves the hand where it was and
settles flat on the sand beside him over 0.45 s; the ragdoll is never pushed by it.

## The wave-5 manifestation (horde, Dreadnought only, once per run)

At the start of the first boss wave (wave 5), **before** Sidorak's warning and cinematic: the field is
cleared, a random valid spot 9–16 m from him is drawn (`pickManifestSpot`, 40 tries, else the map's own
spawn point), controls lock, letterbox, and the camera flies to the spot (1.2 s); purple energy gathers
there for 2.6 s — a swelling glow, embers spiralling in, lightning crackling from the air to the core, the
ground trembling — then the blast at 3.3 s (two rings, a violet flash, sparks and bolts flung outward,
the shake), the greatsword drops in and impales the sand 0.18 s later (dust, a ring, a crack, a thud),
the camera dwells low on it until 5.3 s and eases back over 0.7 s; the boss encounter then starts exactly
as before (the manifestation holds it; nothing of it is skipped or overlapped). The sword stays as a
collectable through the boss fight and every later wave until it is taken (`CONFIG.weapons.greatsword.manifest`).

## PICK UP THE SWORD (horde)

While Dreadnought stands near the sword (3.6 m body to spot), unarmed, free and on his feet, a prompt —
**PICK UP THE SWORD** (purple and gold, above the action buttons, clear of them; F on a keyboard) —
appears, and goes the moment he steps away, dies, or anything scripted runs; it is gone for good once the
sword is taken. Nothing is ever equipped by proximity. Pressing it starts the pickup cinematic
(`CONFIG.dreadnought.sword.pickup`, ~5 s, up to 1 s longer if he has to walk): he turns to the sword,
steps up to 2.2 m from it, the camera drops to a low angle on his right-front and pushes in; he bends
(the spine folded 0.42 rad) and his right arm reaches the handle by IK, the hand turning to the haft and
the fingers closing on it; at 1.8 s the grip closes and the sword **changes hands exactly where it stood**
(`captureFromWorld`: no jump, no duplicate, the standing one is removed) while purple sparks and a glow
run over his hand; he wrenches it up (bolts along the blade, dust, a ring and a thud as the tip leaves the
sand at ~2.3 s) as the socket eases into the resting grip and the handle rises to where the resting fist
sits; from 2.75 s the baked armed idle takes over and the sword settles on his shoulder; at 3.6 s a pulse
(rings, sparks, the aura flashing, the roar, **GREATSWORD ACQUIRED**) marks it equipped; the camera eases
back by 5 s and the controls return. Enemies (the boss included) are held where they stand, he is
untouchable, his health and meter are unchanged, and INSATIABLE DOMINION's clock stands still meanwhile.

## VS MODE — weapon configurations

Picking Dreadnought in either slot opens **SELECT WEAPON CONFIGURATION** (his purple and gold): WITHOUT
SWORD / WITH SWORD. The choice is stored per slot (independent in a mirror match), his existing throne
cinematic plays — **with the sword standing point-down beside the throne from the first frame, his right
hand on its handle** (`sword.cinematic`: a planted pickup prop and arm IK while he sits and rises); once he
stands (2.95 s) he lifts it onto his shoulder over 0.85 s (the socket eases from where it stood to the
resting grip while the arm rises from the handle to the resting pose) — nothing materialises, nothing
teleports, nothing crosses the throne; a skip puts it on his shoulder at once — and the select screen
returns with the tag (WITH GREATSWORD / WITHOUT SWORD; the intro's nameplate shows it too). He enters the
fight with the configuration already in force. The armed CPU (0.19.0: `GreatswordAI`, `src/js/vsAI.js`; its
profile `CONFIG.vs.ai['dreadnought:greatsword']` with an `armed` block) drives the greatsword moveset with the
player's own buttons, windows and cooldowns: it holds 5.2 m (the blade's tip), starts a combo string in the
cleave's reach and follows a landed hit up a hit-confirm later (0.04–0.16 s after its blade has passed, inside the
queue window: the second hit always, the finisher 60%, the REJECTION as an ender 25% after the first / instead of
the finisher), kicks an opponent inside 3.5 m away with the REJECTION, brings CATACLYSM SLAM down on a committed
opponent 4–8 m away (recovering, in hitstun, in a long move) — never one on the floor or getting up — and answers a
blow it sees (`dodge` 0.55) with a roll away or aside (grabs 80%, heavy blows 50%, light ones 10%) or the BLOCK,
whichever the fighter allows at that moment; INSATIABLE DOMINION; it never grabs nor punches bare-handed. Every
CPU now sees the moveset's states (`combo`, `cataclysm`, `rejection`) as attacks until the blade (or the kick) has
passed and as openings after; the slam, the REJECTION and the finisher count as heavy (rolled from). At the
knockout the controls, the lock-on and the
camera button leave the screen for the winner's moment. No collectable swords are placed in VS arenas.
Keyboard: 1 WITHOUT, 2 WITH, Esc back.

CPU VS CPU, 0.19.0 (the new moveset, 10 seeds, 2–29): armed vs Toaku 9-1 — the moveset is stronger against Toaku's
CPU than 0.17's spin was; rolls are rare in real duels (Toaku's grab closes in ~0.14 s, under the CPU's 0.3 s
reaction), blocks 0–2 a match. Balance knobs: the combo's damage, the profile's `aggression` / `combo` / `heavy`,
the slam's band. Earlier, 8 seeds each (0.17.1, the two-handed spin): armed vs Toaku 6-2 (avg 61 s), armed vs the unarmed
Dreadnought 3-5 (was 2-6), armed mirror 7-1 (a mirror: slot noise), unarmed vs Toaku 7-1 with the very same
numbers as 0.17.0 (the unarmed moveset untouched). Before it, 0.17.0: armed vs Toaku 6-2 (6 blocks, 0 grabs, 0 rolls, avg 52 s),
armed vs the unarmed Dreadnought 2-6 (the grappler's 25 throws all landed — the armed CPU was mid-attack
each time, and a started attack is never cancelled; the lost rounds were close, ~505 of 600 dealt), armed
mirror 3-5 (10 / 13 blocks, avg 32 s), unarmed vs Toaku 7-1 — unchanged by the overhaul. Raising the
armed profile's `dodge` (its block chance) is the knob for the grappler matchup.

## Adding a weapon to another fighter

1. Build its model: `node tools/build-weapon.mjs assets/models/<id>.glb <export.glb>`; read the printed
   bounds and measure the handle's landmarks (the model's +Y must run from the pommel to the tip; rotate the
   mesh in the export if not).
2. Add the fighter's weapon clips to his model (`tools/build-character.mjs`, `--keep-textures` when adding
   to a built asset) and name them in his `clips`.
3. Write `CONFIG.weapons.<id>` (the table above): grips fitted on his two-handed clips, the landmarks, the
   trail, the HUD, the pickup and manifest blocks.
4. Give his class the armed moveset: `punchCfg()` / `heavyCfg()` / `coolCfg()` / `dodgeCfg()` return the
   armed blocks while `this.weapon` is set (the base fighter reads them), `strike()` starts a `SweepStrike`
   for blade hits, `postAnimate` calls the weapon's update (grip ease, arm layer, off-hand IK, swing), and
   `equipWeapon()` / `unequipWeapon()` tell the world (`onWeapon`) so the HUD follows. Dreadnought's
   implementation (`src/js/dreadnought.js`, "THE GREATSWORD") is the template.
5. Bake his armed idle: a `breathLoops` entry with an `arm` spec (the fist's point and the blade's aim in his
   frame) and a finger `overlay`; `bonePoses` for the arm layer.
6. Load it in `main.js`: the weapon template, `weapons: [def]` on his character template (the grips are
   fitted there), `createWeapon()`; the roster entry's `weapons` / `weaponless` for VS.
7. Tests: `tests/unit/weapons/`, `tests/unit/fighters/dreadnought-sword.test.mjs`, `tests/unit/ui/weapon-event.test.mjs`,
   `tests/unit/vs/weapon-variants.test.mjs` show the patterns (fake rigs with finger bones, a sword arc on
   the fake mixer so sweeps land).

## Tests (54, in `npm test`)

- `anim/arm-ik` (10): the wrist on reachable targets, straightening toward unreachable ones, a hand's point
  placed (on a 2.75×-scaled rig too: the offset scaled), a hand with a decided rotation placed exactly, blends,
  world-space bone rotation, the pole-plane elbow, the smallest move into two balls (against brute force), twist
  care (the worst twist less than a plain solve from an animated arm, the wrist's twist shared).
- `weapons/weapon` (19): the off hand on a scaled rig (a unit rotation, the rig's scale, the fist on the secondary grip,
  wrapped round the handle — the 0.17.0 bug, watched failing first); two hands on a handle out of reach (the sword
  moved just enough, its angle kept, both fists on it, both elbows bent, no bone stretched, a hanging off elbow —
  with and without twist care) and within reach (not moved); a partial hold blends; hand frames; the fist fitted from curled fingers (axis, centre, radius; straight
  fingers fall back to the hand convention); the socket from the fist (grip at the centre, blade along the
  axis, edge along the knuckles, edgeSign, tweak); one orientation for every grip, sliding along the handle,
  the off hand's socket; the weapon in the hand (eased between grips, never a snap; detached clean); a capture
  from the world keeps the exact world transform, then eases home, or is held by a scene; swept hits (through
  / aside / beyond / over a short enemy's head / under a flyer / substepped; a low sweep catches a short one),
  every enemy once, knocked outward, a still blade never hurts; the curved trail; the pickup in the ground;
  manifest spots; attraction and area strikes; an arm posed onto a weapon.
- `fighters/dreadnought-sword` (15): walking and running armed both hands carry the sword (either stance), the off
  hand lets go at rest, eased; the spin two-handed from the wind-up to the recovery (the off fist on the handle, no
  arm locked straight); no arm bone ever gets a non-unit rotation or loses the rig's scale through the spin, the run,
  the kick, the block and the slam on a 2.75× rig (all three watched failing on 0.17.0); equipping keeps health /
  meter / cooldowns and tells the HUD; no grab while
  armed (unarmed still grabs); tap = the spin, never the slam; hold = the slam, never a spin first; the spin
  sweeps several enemies once each with the sword's damage and a still blade hurts nobody; the slam launches
  and its impact strikes around the point; the armed cooldowns; the kick kept; BLOCK: a hold raises the guard
  (never a roll), release or the limit lowers it, then the cooldown, a tap is no toggle, the latch, unarmed the
  roll; blows on the guard (80% / 60% cut, no stagger, from behind in full and the guard broken, unblockable
  through, heavy blows crushing it); the stances ease and return to rest by themselves; DOMINION ×1.5; the armed
  victory; a hit taken engages the guard, a cinematic reset keeps the sword.
- `fighters/stagger` (4): hitstun wears off blow by blow, never under the floor, in full again after a pause;
  the breather after the chain; the slam's recovery tail and cooldown; the dropped sword on a knockout.
- `ui/weapon-event` (2): the manifestation's phases, camera, effects, the pickup placed and dropped in; the
  pickup scene (unchanged).
- `vs/weapon-variants` (5) and `vs/greatsword-ai` (10), 0.19.0: a mirror match with one armed slot; the armed CPU never
  grabs, chains strings to the finisher on hit confirms (every mid-string press inside a queue window), slams, uses
  the REJECTION and defends; the cleave and the string land on Toaku once per swing; a whiff ends the string; the
  REJECTION only up close and off cooldown; the slam only on a committed opponent 4–8 m away (never one getting up);
  rolls away from grabs (never toward the grabber), blocks or rolls by what is available, nothing from hitstun; the
  5.2 m spacing. `fighters/dreadnought-sword` (18) and `combat/ground-impact` (5): the moveset's own rules
  (`design/greatsword-moveset.md`, section 8).
- `vs/ai`, `vs/dodge` and the rest of the suite (381 in all) run unchanged, with the diminishing hitstun in force.
  The fake Dreadnought turns its hips through the spin as the real clip does (the chest's yaw measured on it) and has
  arms of the model's proportions, so the driven sword sweeps round it as in the game.

## Limits

- **Not supplied:** sword walking, running, a victory or a taunt of their own, a sword idle, a block. The
  gait keeps the walking_2 / Run_03 legs with the carry held over them by the sword driver; the victory is the
  first 2.5 s of Sword_Shout; the idle, the guard and the block are baked poses from his skeleton (arm IK), not
  clips; the spin's arms are procedural (keyed in config) over the upload's legs and body turn.
- Skin under the two-handed poses (every triangle edge of both arms against its bind length, worst frame): at most
  **8.3 % of the edges compressed below 70 %** in any armed move (spin 8.0 / 8.2 %, run 7.7 / 4.7, walk 6.3 / 3.6,
  guard 4.2 / 3.9, block 5.6 / 2.0, kick 5.3 / 8.3, slam 3.3 / 8.3 — left / right) and at most **1.7 % stretched past
  1.35×**; the unarmed punches reach 4.2 %, the shipped 0.17.0 slam 10.5 %, and 0.17.0's left arm had 30–35 %
  stretched. What pinch remains is this auto-rigged model's shoulders whenever both arms reach across the body.
- The off hand's wrist still bends 90–110° off the forearm's line for a few frames of the spin's wind-up (the model's
  own clips stay under ~70°): the hand's roll round the handle is chosen for the straightest wrist the grip allows;
  in close renders it reads as a fist closed on the handle.
- The dodge is gone while armed by design; without a grab or a roll the armed duellist leans on reach, the
  block and the slam's knockdown. Balance against a grappler is tuned by CPU VS CPU runs, not by play on a phone.
- Frame rate on a phone, the feel of the hold-to-block on touch, and the look on a real GPU remain untested here.
  Measured against 0.16.1 in the headless harness (SwiftShader, 900 frames per duel): CPU VS CPU logic
  0.30 → 0.31 ms/frame unarmed and 0.37 → 0.33 ms armed (p95 ≤ 1.0 ms; one earlier armed run read 0.54 with a
  commit running beside it), horde step+render 1.2 ms (p95 2.5) in both, 22 / 24 draw calls, 38 / 39
  shader programs, no growth in geometries or textures over three selection cinematics. The sword's cost
  per frame (two IK passes, the blade sweep, the trail) is within the noise of the measurement. 0.17.1 (the
  two-handed hold, the driver, twist care) against 0.17.0, same harness: armed duel logic 0.38 → 0.45 ms/frame
  (p95 1.0 → 1.3), unarmed 0.27 → 0.28; draw calls and programs unchanged.
- The rest pose is a clearance-searched approximation of the reference: the reference's sword is far longer
  than the model's, so the blade ends above and behind his head rather than far out to his left.
