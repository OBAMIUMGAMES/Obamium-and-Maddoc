# MATA NUI — The traversal system

How a fighter moves about Mata Nui outside a fight: standing, walking, running and sprinting; jumping, falling and
landing; climbing what is registered, hanging, shimmying, pulling up and dropping; ladders; vaulting; sliding down
slopes; swimming and diving; wading through lava. There is one controller and one HUD switch, and they work the same
way for every playable fighter. Toaku, Super Tahu and Dreadnought each have their own numbers and their own baked clips.

The system lives only on the island. Horde, VS Mode, the arenas, combat, the specials, grabs, dodges, blocking, the
cinematic ultimates and character selection are unchanged. The exploration HUD's rules apply only under
`body.open-world.explore`, and the fight's HUD comes back exactly as it was.

Contents: [Files](#files) · [Animation catalogue](#animation-catalogue) · [Bone mapping](#source-to-target-bone-mapping) ·
[Character parameters](#character-configuration-parameters) · [State machine](#animation-state-machine) ·
[Transitions](#animation-transition-rules) · [The two HUDs](#the-two-huds) · [Contextual buttons](#contextual-button-activation-rules) ·
[Routes](#climbing-route-registration-format) · [Diving](#automatic-diving) · [Water and hazards](#water-and-hazards) ·
[Debug view](#debug-visualization) · [Future characters](#integrating-a-future-playable-character) ·
[Permanent routes](#adding-permanent-climbing-routes-graphical-overhaul) · [Limitations](#known-limitations-and-missing-animations) ·
[Performance](#performance-measurements) · [Tests](#regression-test-results)

---

## Files

| Where | What |
|---|---|
| `src/js/traversal/traverser.js` | The controller: one instance per fighter on the island. Holds the modes `ground`, `squat`, `air`, `land` and `ease`, landings, fall damage, lava, the HUD availability and the body's authority. |
| `src/js/traversal/climbing.js` | `climb`, `hang` (shimmy), `hangJump` (Jump To Hang, from the ground or the air), `mantle`, `drop`, `ladder`. |
| `src/js/traversal/moves.js` | `vault` (a vault, or a jump over a low obstacle) and `slide` (slopes too steep to stand on). |
| `src/js/traversal/swimming.js` | `swim` (and treading water), `dive` (the automatic dive) and the water exit. |
| `src/js/traversal/probes.js` | Small local geometry queries: the vault probe, the dive plan, the roll's clear ground, edges ahead, the slope and the fluid underfoot. |
| `src/js/traversal/routes.js` | The registry of climbable faces, ledges and ladders. A spatial hash of 16 m cells is filled once at load and queried only around the fighter. |
| `src/js/traversal/routesData.js` | **The data**: the experimental routes, the ladders and the teleport spots. |
| `src/js/traversal/sites.js` | Draws the registered courses (walls, steps, boxes, vine ladder) as one merged mesh. |
| `src/js/traversal/clips.js` | Reads a fighter's baked traversal GLB: its clips, measures and metadata. |
| `src/js/traversal/modeSwitch.js` | Decides when the fight's HUD comes up and when it goes away. |
| `src/js/traversal/debugView.js` | The developer view (F6). |
| `src/js/traversal/kit.js` | Number helpers and the sets of modes that behave alike. |
| `src/js/input.js` | The two binding sets (the fight's, the exploration HUD's). |
| `src/js/config.js` → `CONFIG.traversal` | Every number: the mode switch, the stick, sprint, jumps, landings, climbing, ladders, vault, slide, water, lava, HUD and each character. |
| `tools/traversal/` | The offline pipeline: `convert.py` (FBX → GLB), `map-bones.mjs`, `retarget.mjs`, `catalogue.mjs` (the clip list), `bake.mjs`, `bonemaps/<id>.json`. |
| `assets/models/traversal/<id>.glb` | Each fighter's baked clips: bone tracks and metadata only, with no mesh. They ship inside the island's data script, deflated. |
| `assets/source/traversal/README.md` | The source pack (kept out of the repository): its hash and how to re-run the pipeline. |
| `tests/unit/traversal/*.test.mjs` | 75 unit tests on a bench ground (`fixture.mjs`). |
| `tests/integration/traversal/locations.spec.cjs` | The in-game location and HUD checks. |
| `tests/integration/traversal/other-modes.spec.cjs` | Horde and VS Mode after the traversal: the fight's HUD and fights unchanged. |

---

## Animation catalogue

The supplied pack is 22 Mixamo animations on the Y Bot, captured at 60 fps. The bake turns them into **26 runtime
clips** (`TR_*`) for Toaku and Dreadnought. Super Tahu gets **25**: his rig has no fingers, so he has no `TR_Hands`.
The catalogue is `tools/traversal/catalogue.mjs`.

Clip modes:
- **loop**: in place. The controller moves the body, and the playback rate is the real speed divided by the clip's own speed, so the feet do not slide.
- **once**: a one-shot. Its root curve is mapped onto the real ledge, wall, box or water.
- **pose**: one frame held, with a slow breathing motion.

### Retargeted as they are

| Runtime clip | Source animation | Mode | Used for |
|---|---|---|---|
| `TR_Idle` | Breathing Idle | loop | Standing while exploring. Combat keeps each fighter's own idle. |
| `TR_Walk` | Walking | loop | A light push of the stick. Dreadnought uses his own `Walk`. |
| `TR_Sprint` | Fast Run | loop | The SPRINT toggle. The run itself is each fighter's own `Run`. |
| `TR_Leap` | Jump | once | A running jump, a jump over a low box, a jump down. |
| `TR_Vault` | Jumping | once | A vault: both hands planted on the box's top. The source plants them on a 0.82 m box, which the runtime lays over the real one. |
| `TR_Fall` | Falling Idle | loop | Falling: off a cliff or a platform, a long descent, after a drop. |
| `TR_Land` | Falling To Landing | once | A normal landing. |
| `TR_LandHard` | Hard Landing | once | A hard landing. Its recovery is stretched by the severity of the impact. |
| `TR_LandRoll` | Falling To Roll | once | A landing into a forward roll. It plays only with clear ground ahead. |
| `TR_HangJump` | Idle To Braced Hang | once | Jump To Hang: from the ground, or catching a ledge in the air. |
| `TR_ShimmyR` | Braced Hang Shimmy | loop | Shimmying right along a ledge. |
| `TR_Mantle` | Braced Hang To Crouch | once | Pulling up over a ledge. It is also the top of a climb, of a ladder and of a water exit. |
| `TR_Drop` | Braced Hang Drop | once | Letting go of a ledge (JUMP while hanging). |
| `TR_ClimbUp` | Climbing Up Wall | loop | Climbing up a wall or a ladder. |
| `TR_ClimbDown` | Climbing Down Wall | loop | Climbing down a wall or a ladder. |
| `TR_Dive` | Run To Dive | once | The automatic dive. |
| `TR_Swim` | Swimming | loop | Swimming at the surface. |
| `TR_Tread` | Treading Water | loop | Treading water (the stick released while swimming). |

### Adapted (and why)

| Runtime clip | Source | Adaptation |
|---|---|---|
| `TR_JumpStand` | Falling To Landing, 0–0.7 s | **Played backwards**: a landing absorbed reads as a jump pushed off. The pack has no standing jump. |
| `TR_Hang` | Braced Hang Shimmy, first frame | **Held, breathing** (2.6 s period). The pack has no hanging idle. |
| `TR_ShimmyL` | Braced Hang Shimmy | **Mirrored**: each bone plays its opposite's motion reflected across the body. The body itself moves the other way; it is not turned round. |
| `TR_ClimbIdle` | Climbing Up Wall, first frame | **Held, breathing** (2.8 s), all four limbs on the wall. |
| `TR_SlideIn` | Running Slide, 0–0.6 s | Only the drop into the slide. |
| `TR_Slide` | Running Slide at 0.6 s | **The sliding frame held** with a small shake, so the whole clip never restarts on a long slope. |
| `TR_SlideOut` | Running Slide, 0.6 s to the end | Getting up into a run. |
| `TR_Hands` | Breathing Idle, first frame, fingers only | The fingers' rest pose under the clips that do not grip. It avoids carrying finger tracks that do not move. Toaku and Dreadnought only. |

Two further changes apply to every clip and are not listed per clip. The hips' travel is taken out: the controller
moves the body, and one-shots keep it as a root curve. The bake also corrects the feet and hands per frame on each
fighter's own skinned mesh (see the next section).

### Not baked

| Source animation | Why |
|---|---|
| Falling | A horizontal skydive. Falling Idle reads better for the falls Mata Nui has. |
| Ascending Stairs, Descending Stairs | Not in the brief. The walk and the run take stairs, which the ground rules step up. |

### Named in the brief, missing from the pack: what stands in

| Animation | Stand-in |
|---|---|
| Standing jump | `TR_JumpStand` (Falling To Landing played backwards). Toaku keeps his own jump and thrusters. |
| Jump loop | `TR_Fall` after the jump's own airborne frames. |
| Jumping down | `TR_JumpStand` or `TR_Leap` off the edge, then `TR_Fall` and a landing, only where the drop suits it. |
| Vault Over Box, Jump Over | `TR_Vault` ("Jumping" is a box vault) and `TR_Leap` ("Jump" is a running leap). |
| Braced Hang idle, Climbing idle | `TR_Hang`, `TR_ClimbIdle` (first frames held). |
| Climbing To Top | `TR_Mantle` from the top of the climb. |
| Ladder clips | `TR_ClimbUp`, `TR_ClimbDown` and `TR_ClimbIdle` on the ladder's plane, then `TR_Mantle` at the top. |
| Swimming To Edge | `TR_Tread` to the edge, then `TR_Mantle` with the head kept out of the water, or walking out on a beach. |
| **Freehang Climb** | **Not provided, and disabled.** Nothing looks for it or requires it. |

---

## Source-to-target bone mapping

**The bone maps are persistent.** Each fighter has `tools/traversal/bonemaps/<id>.json`, kept in the repository:

```json
{ "id": "tahu", "rig": "assets/models/tahu.glb", "source": "Mixamo Y Bot (...)",
  "bones": { "Hips": "Hips", "Spine": "Spine", "LeftArm": "LeftArm", "...": "..." },
  "unmapped": ["headfront", "Bone_029", "..."],          // target bones with no source: they keep their bind
  "sourceWithoutTarget": ["LeftHandThumb1", "..."],      // source bones the target lacks (Tahu's fingers)
  "exclude": [], "corrections": {}, "notes": "" }
```

`map-bones.mjs` writes a first map by matching names. It understands Mixamo (`mixamorig:`), Unreal (`upperarm_l`)
and Blender (`.L`) naming. A person checks the map, and it is kept. `corrections` is a fixed turn of a bone in the
character's frame, applied at rest, for example to hold a bulky arm a few degrees off an armoured torso. All three
current maps need none.

| Fighter | Rig | Bones mapped | Target bones left at bind | Source bones without a target |
|---|---|---|---|---|
| Toaku | `assets/models/toaku.glb` (A-pose) | 65 (fingers included) | `headfront` | none |
| Super Tahu | `assets/models/tahu.glb` (A-pose) | 25 (no fingers) | `headfront` and six accessory bones (`Bone_019`, `Bone_020`, `Bone_024`, `Bone_025`, `Bone_029`, `Bone_030`) | 40 finger bones |
| Dreadnought | `assets/models/dreadnought.glb` (A-pose) | 65 (fingers included) | `headfront` | none |

**The method** (`tools/traversal/retarget.mjs`):
- **Rotations only.** No bone is ever translated or scaled, so no limb stretches.
- **Rest poses reconciled.** Each mapped bone is first swung, in world space, from where it points at its own bind
  to where its source bone points at the source's bind. This raises the A-pose arms to the T-pose's and brings the
  legs under the hips.
- **The motion.** Every frame, the source bone's world rotation relative to its bind is applied on top of that, then
  made local under the target's animated parent. A target bone without a source keeps its bind under its animated
  parent. This covers accessories, the cape and fingers a rig lacks.
- **The hips.** Their travel is scaled by the ratio of the legs' lengths, so a step of the source is a step of the
  target. The baked `legScale` is 0.93 for Toaku, 0.86 for Tahu and 0.95 for Dreadnought.
- **Mirroring** (`TR_ShimmyL`): each bone plays its opposite's motion reflected across the body's middle plane.

**The bake** (`tools/traversal/bake.mjs`):
- It plants the feet on the floor, measured on the fighter's own skinned mesh.
- It puts the hands on the ledge or on the holds.
- It gives each clip a root: in place for loops, a root curve for one-shots.
- It closes the loops and makes the held poses breathe.
- It writes the metadata into the GLB's `extras.traversal`: events, speeds, the ledge, the wall, the waterline and the
  hang measures.

The runtime lines each clip up with the real geometry from those measures. For example, the height of a hang
(`M.hang.up`) is 3.06 m for Toaku, 2.53 m for Tahu and 3.91 m for Dreadnought.

---

## Character configuration parameters

The numbers are in `CONFIG.traversal.characters`. Anything a character leaves out comes from `default`. The sizes
come from each fighter's own config.

| | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|
| Height, collider radius (m) | 3.6, 0.9 | 3.0, 0.75 | 5.2, 1.35 |
| Walk (m/s, slowest–fastest) | 1.2–3.3 | 1.0–2.8 | 0.9–2.6 (his own `Walk`) |
| Run, sprint (m/s) | 6.8, 10.6 | 7.4, 9.4 | 5.6, 9.5 |
| Accel, decel (m/s²) | 11, 16 | 10, 15 | 6, 9 |
| Turn, while sprinting (rad/s) | 11, 4.6 | 11, 4.4 | 6, 2.4 |
| Jump | his own: crouch, rise, thrusters (`jumpVel` 10.5) | clip (`jumpVel` 10) | clip (`jumpVel` 9.5) |
| Air steering (m/s²) | 4 | 3.4 | 2.2 |
| Climb, shimmy (m/s) | 1.3, 0.95 | 1.05, 0.8 | 1.3, 1.1 |
| Swim (m/s) | 3.0 | 3.2 | 2.6 |
| Vault at most (× H) / deepest (m) | 0.58 / 2.2 | 0.55 / 1.8 | 0.5 / 2.8 |
| Jumped over up to (× H) / deepest (m) | 0.3 / 3.2 | 0.3 / 2.6 | 0.3 / 3.6 |
| Water a dive needs (m) | 3.6 | 3.0 | 5.2 |
| Landing recovery (×) | 0.8 | 0.9 | 1.25 |
| Lava damage (×), lava slowing | 1, to 0.55× | **0 (immune)**, to 0.92× | 0.7, to 0.55× |

Shared numbers (`CONFIG.traversal`):

| Group | Values |
|---|---|
| stick | dead zone 0.15; walk up to 0.62 (the walk follows the stick); full run at 0.92; Ctrl held on a keyboard walks at 0.5. |
| sprint | A toggle with no stamina. It ends 0.35 s after the stick is let go, and on climbing, swimming or a mantle; a vault keeps it. |
| jump | Buffer 0.15 s; coyote time 0.12 s; the fall loop comes in after 0.4 s or 2.2 m of descent; from 2.5 m/s the jump is the running one. |
| landing | Squash under 11 m/s; normal under 19; hard from 19, its recovery stretched up to 30. A roll needs 5.5 m/s of run, an impact of 12.5 or more and 0.35 m of clear ground on each side. Fall damage starts at 24 m/s: 3.5 % of full health per m/s beyond, 60 % at most. |
| climb | Reach 1.1 m; facing within 1.0 rad; Jump To Hang reaches 0.6 m farther, for ledges at 0.72–1.3× the fighter's own catch height; the air grab window is 0.75 m. Room to pull up: 0.85 H of headroom, 1 m of floor past the edge, no obstacle within 0.5× his radius of the floor's sample points (`topRoom`), and where the pull-up leaves him, a hand past the edge, nothing within his **full** radius that would push him more than 0.05 m (`endPush`): the ground pushes a body out of what stands in it, and there that is back over the edge. |
| ladder | Reach 1.4 m; facing within 1.1 rad; in front of the foot, or under a leaning ladder up to the wall it rests on. |
| vault | The probe looks 2.6 m ahead; 0.9 H must be clear over the obstacle; landing ground within 2.5 m of drop; facing within 0.7 rad; never toward an enemy within 6 m. |
| slide | Over 1.2 rise/run (50°) he slides; under 0.8 he gets up; at most 15 m/s; 35 % steering. |
| water | He swims deeper than 0.55 H and stands again under 0.42 H. The exit reaches 0.5 H over the surface and 1.4 m ahead: straight ahead first, then 0.5× and 1× his radius to either side along the edge (`exitSide`). The dive is described under [Automatic diving](#automatic-diving). |
| lava | Burns 5 % of full health a second × the character's factor, in 0.25 s ticks. He sinks 0.16 H, at most 0.5 m. Slowed to 0.55×. Recovery after 0.9 s in deep lava (deeper than 0.55 H), or after 1.6 s of pushing without moving 0.3 m - or, on his feet, making under a quarter of the way the stick asks for (`trapShare`). |
| mode switch | The fight's HUD comes up when an enemy is within 24 m, or on a hurt of more than 0.5 hp that is not the island's own. The exploration HUD comes back 4 s after the last enemy is beyond 32 m. |
| hud | CLIMB and VAULT availability is checked every 0.1 s. The health line shows for 2.6 s after a hurt. |

---

## Animation state machine

`Traverser.mode` holds one of these. Each mode is a `{ step, pose }` pair.

```
                 ┌────────── JUMP ──────────┐
                 ▼                          │
  ground ──► squat ──► air ──► land ──► ground          (land: light / run / normal / hard / roll)
   │  ▲                 │  ▲
   │  │   walked off ───┘  │ CLIMB in the air ─► hangJump ─► hang
   │  │                    └──────────────── drop ◄── JUMP ─┘ │
   │  └──────────── mantle ◄── CLIMB at the top ──────────────┘
   │                  ▲
   ├── CLIMB at a face ──► ease ──► climb ──► (top) ──► hang / mantle
   ├── CLIMB at a ladder ─► ease ──► ladder ──► mantle (top) / ground (foot)
   ├── CLIMB under a ledge ─► hangJump ──► hang
   ├── VAULT ─► vault ──► ground
   ├── too steep ─► slide ──► ground  (or air if the ground drops away; JUMP jumps out)
   ├── running at deep water off an edge ─► dive ──► swim
   └── into deep water ─► swim ── CLIMB at a pad or a bank ─► ease ─► mantle ─► ground
                           └── wading out onto a beach ─► ground
```

- **ground**: idle, walk, run and sprint, chosen by the stick's push. It also covers wading and lava.
- **squat**: the crouch before a jump.
- **air**: jumping and falling, including Toaku's own jump and thrusters.
- **land**: a landing's recovery. The stick may take over after 60 % of it.
- **ease**: a short placed move between two modes, for example stepping onto a wall or turning toward an edge.
- **climb**, **hang**, **hangJump**, **mantle**, **drop**, **ladder**: climbing.
- **vault**: a vault over a box, or a jump over a low one.
- **slide**: sliding down a slope.
- **swim**: swimming or treading water.
- **dive**: the automatic dive.

**Authority.** While the traversal holds the body (`active`, fighter state `'trav'`), it alone moves the body.

- **Steered modes** (ground, squat, air, land, slide, swim): the controller steers the velocity, and the fighter's own
  physics applies gravity and the ground rules. The traversal's ground rules let water and lava through, turn off the
  ground's own slide push and let a rail over deep water pass him.
- **Placed modes** (climb, hang, hangJump, mantle, drop, ladder, vault, ease, dive): the controller places the body
  along the clip's root curve, stretched onto the real ledge, wall, box or water. The clips themselves never move the
  body, so nothing is displaced twice.

The mode sets in `kit.js`:

| Set | Modes | Effect |
|---|---|---|
| `HANDS_BUSY` | climb, hang, hangJump, mantle, drop, ladder, vault, dive, swim | A carried weapon is hidden. Dreadnought's greatsword comes back when his hands are free. |
| `BRACED` | (as above) + slide, ease | A blow hurts him but does not stagger him. He holds on. |
| `OWNED_ELSEWHERE` | cinematics, ultimates, Galaxy, Overflow, death, grabs, throws, launches, ragdoll, getting up, victory | The traversal never takes the body from these states. |

**In a fight** (`explore` false, set every frame by the mode switch):
- The fighter's own controller drives his moves, blows and specials.
- The traversal only keeps the island's hazards, such as lava.
- It takes the body back where his own moves cannot follow it: deep water (he swims; no blow can be thrown).
- A body that is climbing, hanging or in the air when a fight starts finishes on its feet first. The fighter's own
  controller resumes at `idle`.

---

## Animation transition rules

- **Locomotion.** Idle, walk, run and sprint are blended by the stride, with each clip at the rate of the ground under
  the planted foot. The walk's speed follows the stick between the fighter's slowest and fastest walk. A full push
  eases in through walk and jog to the run (`accel`). A turn sharper than 1.9 rad at a run costs speed.
- **Jumps.**
  - JUMP pressed up to 0.15 s before touching down jumps on landing.
  - For 0.12 s after walking off an edge, JUMP still jumps from the ground (coyote time).
  - The fall loop comes in once a descent has lasted 0.4 s or dropped 2.2 m. It is never forced at a cliff:
    walking off one simply falls.
- **Landings.** The landing is chosen *before* touchdown, from the predicted impact (`tImp`, `vImp`), so the clip is
  already playing when the feet meet the ground.
  - Under 11 m/s: a squash of the stride, or a running landing that keeps the run.
  - 11–19 m/s: the normal landing.
  - From 19 m/s: the hard landing, its recovery stretched by severity up to 30 m/s.
  - The roll needs a run of 5.5 m/s or more, an impact from 12.5 to 30 m/s and the whole roll's ground clear.
- **Fall damage.** It is separate from the animation: `max(0, v − 24) × 0.035` of full health, at most 0.6.
  A fall can kill only through the normal defeat.
- **Climbing.**
  - **Starting.** CLIMB at a registered face eases onto the wall (0.3 s), then climbs.
  - **At the top.** The ledge is hung from if there is no room to pull up; otherwise the mantle plays (Braced Hang
    To Crouch, stretched to the real height).
  - **Along the ledge.** The stick shimmies along it and stops 0.45 m short of its ends.
  - **Letting go.** JUMP while hanging drops, pushed 1.2 m/s off the wall.
  - **Climbing down.** At a ledge's top, facing out within 0.9 m of the edge, CLIMB lowers him onto it.
  - **Settling.** The body takes 0.22 s to settle on a ledge; it never snaps.
- **Ladders.** CLIMB at the foot or the top. The body leans with the ladder. At the top it mantles onto the floor; at
  the foot it steps off. Walked in under a leaning ladder (Onu-Koro's lean on their terraces), up to the wall, CLIMB
  stays lit and eases him back onto it at its foot.
- **Vault.** The box's real near side, far side and height are laid over the clip's own box. The clip is then played
  at the time that matches his real approach. A sprint plays it at 1.25×.
- **Slide.**
  - It drops in with `TR_SlideIn` and holds the slide pose.
  - It gets up with `TR_SlideOut` once the ground is gentler than 0.8.
  - It turns into a fall if the ground drops away.
- **Water.**
  - He goes into deep water feet first (35 % of the fall's speed carried under), or by the automatic dive.
  - At the surface he treads water when the stick is released and swims when it is pushed.
  - The exit is the mantle from the edge, starting with his head 0.1 m over the surface (never from a full hang under it).
- **Combat hand-back.** In a fight the traversal releases the body once he stands. Grabs, throws, launches and
  cinematics always take precedence.

---

## The two HUDs

**Exploring** (`body.open-world.explore`). These are shown:
- The movement stick.
- JUMP (`#btn-xjump`).
- SPRINT (a toggle, lit while on).
- CLIMB and VAULT (subdued, lit when available).
- The map and pause.

These are hidden: the health bar, the portrait, the meters, the fight's buttons, lock-on, the pickup and the combo
counter.

- **Damage feedback.** A thin health line appears under the place name for 2.6 s after the island hurts him (a fall,
  lava). It turns red when he is low.
- **Lava.** A heat vignette rises while he stands in it and fades once he is out.
- **Touch.** The hidden fight set is `display: none` and `inert`, so it is taken out of hit-testing and focus and can
  never take a touch. Its bindings also ignore presses while it is not live.

**Fighting** (the normal HUD): the health bar, portrait, meters and every fight button come back exactly as they are
in Horde. While the fight's HUD is up, the exploration HUD's buttons are hidden, inert and unbound.

**The switch** (`modeSwitch.js`, called every frame from `main.js`):
- **Into the fight's HUD.** An enemy that can fight is within **24 m**, or he loses more than **0.5 hp** to anything
  but the island's own hazards. Falls and lava report their hurt as self-damage, so they never raise the fight's HUD.
- **Back to exploring.** **4 s** after the last enemy is beyond **32 m**, with nothing hurting him meanwhile.
  Dead or removed enemies do not count.
- **Values kept.** Health, the meters (special, Energy Overflow, Galaxy charge, rage) and every cooldown are never
  touched by the switch. They are the fight's, and they carry on as they were.
- **Swimming in a fight.** While the traversal holds the body in a fight (swimming), the exploration HUD stays up:
  no blow can be thrown in the water.
- **Bindings.** A switch drops every press and hold of the set going away, such as a held PUNCH charge or a held BLOCK.

**Keyboard** (desktop testing):

| Key | Exploring | Fighting |
|---|---|---|
| WASD / arrows | Move | Move |
| Space | Jump | Jump |
| Shift | Sprint toggle | As before: jump and dodge (held: Dreadnought's block) |
| C | Climb | — |
| V | Vault | — |
| Ctrl (held) | Walk | — |
| J, K, G, L, E, O, U, T, Z, X, F (the fight's keys) | Ignored | As before |

**Horde and VS Mode** never set `open-world` or `explore`, and their HUD rules are unchanged. `setExploreHud(false)`
on leaving the island restores the default: the fight's sets live and the exploration set inert.

---

## Contextual button activation rules

CLIMB and VAULT are lit **only when a press would do something now**. Availability is checked every 0.1 s with the
same functions the press uses, so a lit button never refuses. A press up to 0.2 s before it becomes possible still
counts.

| Button | Lit when |
|---|---|
| **JUMP** | Always. While hanging it lets go (drop). While sliding it jumps out of the slide. |
| **SPRINT** | It toggles. It is lit while on, and dimmed in modes where it cannot be switched (hanging, climbing, swimming). |
| **CLIMB**, on the ground | One of these:<br>• a registered face is within 1.1 m in front, faced within 1.0 rad, and its ledge is above him;<br>• a registered ledge is within Jump To Hang reach (0.72–1.3× his catch height);<br>• a ledge's top under his feet can be lowered onto;<br>• a registered ladder's foot or top is within 1.4 m, faced within 1.1 rad (at the foot: in front of it, or under a leaning ladder up to its wall). |
| **CLIMB**, in the air | A registered ledge is within the grab window, and he is not still rising faster than 3 m/s. |
| **CLIMB**, hanging | There is room to pull up: 0.85 H of headroom and 1 m of standable ground beyond the ledge, no obstacle within 0.5× his radius there, and nothing within his full radius where the pull-up leaves him. |
| **CLIMB**, swimming | A way out is within 1.4 m ahead and within 0.5 H over the surface: a pad, a bank, a registered ledge, with the hanging row's room on top. Straight ahead first; if that place is blocked, the nearest place 0.5× or 1× his radius to either side along the edge. |
| **VAULT** | All of these:<br>• an obstacle with a known top is within 2.6 m ahead;<br>• its height is over a step and at most `vaultMax` H, and its depth at most `vaultDepth`;<br>• 0.9 H is free above it;<br>• standable ground is beyond it, with no deep water or lava;<br>• he faces it within 0.7 rad;<br>• no enemy is within 6 m.<br>Up to `leapMax` H the obstacle is jumped over rather than vaulted. |
| **DIVE** | **There is no DIVE button.** Diving is automatic (see [Automatic diving](#automatic-diving)). |

**Walking into a wall never climbs it.** Nothing is climbable unless it is registered.

---

## Climbing route registration format

Everything climbable is data in `src/js/traversal/routesData.js`. At load, `routes.js buildRoutes` measures each
entry on the island's ground: a block's base is the lowest terrain under it, so it never floats. Each block is then
handed to the ground rules as a solid with a walkable top, and its faces and ledges go into the spatial hash. No
other surface is ever scanned.

```js
export const TRAVERSAL_ROUTES = {
  routes: [{
    id: 'po_wahi', region: 'po', name: 'Po-Wahi climbing trial',
    blocks: [   // a solid w x d x h m, its front face looking along `yaw`, centred at (x, z)
      { id: 'po_wall', x: 420, z: -1237.5, yaw: 0, w: 12, d: 5, h: 9, climb: true, ledge: true, look: 'stone' },
      { id: 'po_step', x: 431, z: -1237.5, yaw: 0, w: 6, d: 5, h: 4.5, climb: false, ledge: true, look: 'stone' },
    ],
    vaults: [   // boxes for VAULT: solid, with a walkable top; the probe reads their size like any obstacle's
      { id: 'po_box', x: 417, z: -1224, yaw: 0, w: 3, d: 1.2, h: 1.4, look: 'wood' },
    ],
    ladders: [  // hung from a rim: `rim` [x, z], `top` (its height), `facing` (the climber's)
      { id: 'le_vines', rim: [-232.71, 1015.46], top: 28.69, facing: 190 * deg, hang: 0.18, exitIn: 1.6, width: 1.1, look: 'vine' },
    ],
  }],
  // ladders a site already draws (its model's foot and top in the piece's frame), registered wherever that piece
  // stands with a floor at both ends
  ladderPieces: [{ site: 'onu_koro', model: 'koro_onu/ladder_a', route: 'onu_koro', foot: [0, -0.2, -0.9], top: [0, 3.9, 0.25], below: 0.7, width: 0.8 }],
  // teleport spots (the location tests, the debug view): [x, z, facing], or a feature to stand before (`face` or
  // `ladder`, `back` m in front of it); `air`: dropped from `y`
  spots: { po_wall: { face: 'po_wall:face', back: 6, note: '...' }, /* ... */ },
};
```

- **block**
  - `climb: true` registers its front face as climbable, from foot to top (Climbing Up and Down Wall).
  - `ledge: true` registers its front top edge as a ledge. A ledge supports hanging, the shimmy, the pull-up, the
    drop, Jump To Hang, the airborne grab and the water exit (where the ledge is near water).
  - `look` picks the drawing: `stone`, `ice`, `wood`, `moss` or `vine`.
- **Registered ids** are `<block>:face` and `<block>:ledge`. Ladders keep their own id, or `<site>:ladder<n>` when
  they come from a site's pieces.

**The experimental routes registered now** (the brief's three, plus ladders):

| Route | Where | What |
|---|---|---|
| Po-Wahi climbing trial | 41 m from the quarry | A 9 m sandstone wall (climb, ledge); a 4.5 m step (ledge only: Jump To Hang, the air grab); boxes of 1.4 m (vault), 0.8 m (jumped over) and 3.2 m (too tall: refused). |
| Ko-Wahi ice wall | 39 m from Ko-Koro | An 8 m ice wall (climb, ledge). Walking off its top is a hard landing. The slope to its west is steep enough to slide down. |
| Le-Wahi climbing trial | 44 m from Le-Koro | A 7.5 m mossy wall, a 4.5 m step, and the vine ladder up to a Le-Koro platform (`le_deck_1`, 28.7 m). |
| Onu-Koro | The mine | The ladders between its terraces, registered from the village's own ladder pieces. |

No permanent routes are placed across the island.

---

## Automatic diving

**There is no DIVE button.** Every check below runs every 0.1 s, only while he runs or walks on the ground near an
edge.

A **dive** happens when all of these hold:
1. He moves at **2.4 m/s or more** toward the edge.
2. The edge is **0.5 m or more** above the water. There is no headfirst dive off a beach or into shallows.
3. The water ahead is **at least the character's `diveDepth`** deep: 3.6 m for Toaku, 3.0 for Tahu, 5.2 for Dreadnought.
4. The way ahead is clear for 4.5 m, with nothing under the entry.
5. The water is water, not lava.

The `TR_Dive` clip runs the approach, a hop of 4 m/s up off the edge, the flight and the entry. The clip's root curve
is stretched onto the real edge-to-entry distance and height. Below the surface he rises into `swim`. Diving never
causes fall damage.

**In the air.** A jump or fall of 2.5 m or more toward such water turns into the dive in the air. Any other fall into
water goes in feet first, carrying 35 % of its speed under.

Ga-Koro's lily pads are the reference case. A pad sits 0.6 m over deep water, so running off one dives. Swimming
back, CLIMB pulls him onto it.

---

## Water and hazards

**Deep water is swum, never a wall.** The old deep-water barrier is gone: the traversal's ground rules let water
through, and a rail over deep water lets him go.

- **Depth.** Deeper than 0.55 H he swims; shallower than 0.42 H he stands again; in between he keeps doing whichever
  he was doing. Wading slows him toward 0.6× at the swim depth.
- **Floating.** A buoyancy spring (22/s², damped 6/s) holds the swimming clips' own waterline, measured at the bake, at
  the surface. Dreadnought floats 0.1 m higher (`waterline`).
- **Getting out.** On a beach he wades out. At a pad, a bank or a registered ledge within 0.5 H over the surface and
  1.4 m ahead, CLIMB pulls him out. The pull starts with his head 0.1 m over the water (his head is 0.6 H above his
  feet), so he never sinks under it. The room needed on top is the climb's (see above): the small props standing a
  metre or two in from a Ga-Koro pad's rim do not stop even Dreadnought. Where something stands right where the
  pull-up would leave him (a hut's post near the rim), he comes out beside it instead, at the nearest place along the
  edge where his whole body fits - never stood up against it and pushed back into the water.
- **The sword.** It is hidden while he swims, climbs or hangs, and comes back on his feet.

**Lava is a hazard, not a wall.** He can walk into it and walk out of it.

- **Damage.** 5 % of full health a second × the character's factor, applied in 0.25 s ticks. Toaku takes 1×,
  Dreadnought 0.7×, and **Super Tahu is immune**.
- **Sinking.** He sinks 0.16 H into it, **never more than 0.5 m**. A bank level with the lava is therefore a step any
  of them can take back out, Dreadnought included.
- **Speed.** Slowed to 0.55×; Tahu to 0.92×.
- **He is never trapped:**
  - in shallow lava he walks out on his own, with no time limit;
  - after **0.9 s in deep lava** (deeper than 0.55 H, such as Ta-Koro's moat), he is put back on safe ground;
  - after **1.6 s of pushing without getting 0.3 m anywhere**, he is put back on safe ground;
  - after **1.6 s of pushing while making under a quarter of the way the stick asks for** at his pace in lava, he is
    put back on safe ground. This is a bank too steep to climb that he only creeps along, as Ta-Koro's moat's outer
    bank is for Dreadnought (2.5 m of lava is shallow for him, so the deep rule does not apply). The way is counted
    along his path, so wading back and forth through open lava never counts as trapped. In a fight only the 0.3 m rule
    applies.
  The recovery is the journey's (`recoverInWorld`): a cut back to **the last place he stood safely**, the camera
  re-placed and nothing else reset. The island notes that place every 0.4 s while he stands on ground he can stand on,
  with no lava and no water deeper than a wade within 1.6 m of him (`CONFIG.matanui.safeClear`). For a fighter who
  walked into the lava, it is the bank he came from. Until he has stood anywhere like that on the island, it is the
  nearest ground he can stand on.
- **Feedback.** A heat vignette rises at 3/s while he is in lava and fades at 1.2/s after. The thin health line shows the loss.
- **Not a fight.** Lava's and falls' hurt is reported as self-damage, so it never raises the fight's HUD.
- **Falling in from high up.** He is held at the same sink depth, so he never plunges under. A landing in lava is
  never a roll.

---

## Debug visualization

Press **F6**, or call `__game.trav.debug(true)` from a test or the console. When off it costs nothing. The lines are
drawn over everything in their own colours (no depth test, fog or tone mapping), so they read the same in bright sand,
fog and shade. It draws:

- **Registered surfaces near him:** climbing faces (green: their outline, a line every metre across the climbable area
  and their outward normal), ledge anchors (yellow double line) and ladders (cyan, with foot and exit marks).
- **The VAULT probe's last answer:** its ray, the obstacle's near and far sides at its top, and the landing point.
  Green means it may vault; red means refused.
- **Diving:** the automatic dive's edge and entry point, joined.
- **Landing:** the predicted landing point while airborne.
- **His collider:** the circles at his feet and head, joined.
- **The ground normal** under him: green while standable, red where it would be slid down.
- **Water and lava within 9 m:** blue or orange marks at their surface.
- **The path his body took over the last 2 s,** coloured by mode: mantle and Jump To Hang yellow, vault green, dive
  blue, air pink, slide orange, ladder cyan. These are the trajectories as actually played.

A panel shows:
- which HUD is up and why;
- whether the controller or his own moves drive the body;
- the mode, the fighter state and the clip with the most weight (its time and weight);
- the speed, the vertical speed and SPRINT;
- what CLIMB and VAULT would do, and the last plan;
- the vault probe's measures;
- the fluid underfoot, its depth and the heat;
- the slope as rise/run and degrees, with the slide threshold;
- in the air, the predicted landing time, speed and kind;
- the last landing, its impact speed and the thresholds;
- health.

The post-alpha collision view (F4, or COLLISION in the pause menu) still shows the ground's colliders and walls.

**Test hooks** (`window.__game.trav`):
- `state`: the mode, plan, availability, fluid, HUD, weapon, mode `trail` and `recovered` count;
- `spots` and `teleport(id)`;
- `routes`, `modeSwitch` and `debug(on)`.

A teleport is a test's shortcut, not something a player can do, and two things stay as they were before it:
- **Where the island last saw him stand safely.** Only standing somewhere safe for 0.4 s changes it, so a fighter
  teleported over lava and dropped in is put back at the previous place he stood. The location checks therefore stand
  him on Ta-Koro's moat's bank before dropping him into the moat, as a player who walked there would have.
- **The traversal's speed, with `__game.travel`** (the journey's test hook). A fighter moved while running carries on
  about 1.4 m. `teleport(id)` resets the traversal after the move (`afterRecover`), so it does not.

---

## Integrating a future playable character

1. **A rig with a humanoid skeleton**: hips, spine, neck, head, arms and legs. Fingers are optional: without them
   `TR_Hands` is skipped and the grip clips play without finger tracks.
2. **The bone map.** Run
   `node tools/traversal/map-bones.mjs <id> assets/models/<id>.glb /tmp/trav/glb/_reference.glb --write`.
   Check `tools/traversal/bonemaps/<id>.json`: every bone in `bones`, accessories in `unmapped`, any
   `corrections`. Keep the file.
3. **The bake.** Run `node tools/traversal/bake.mjs <id> --src /tmp/trav/glb --out assets/models/traversal/<id>.glb --sheets <dir>`.
   Look at every contact sheet: feet on the floor, hands on the ledge and holds, the waterline.
4. **The island's data script** carries `assets/models/traversal/*.glb` deflated (`tools/build-web.mjs`), and
   `main.js loadTraversal` parses every fighter found there. Nothing else needs registering.
5. **Numbers.** Add `CONFIG.traversal.characters.<id>`: speeds, `jump` (`'clip'` or `'own'`), climb, shimmy, swim,
   vault and leap limits, `diveDepth`, `landRecovery`, `lava` and `lavaSlow`, optionally `radius`. Anything left out
   comes from `default`.
6. **Tests.** Add the id to the `FIGHTERS` lists in `tests/unit/traversal/*.test.mjs`. `clips.test.mjs` checks that
   the library has every played clip. Then run `tests/integration/traversal/locations.spec.cjs --fighter=<id>`.

A character with its own abilities (a glide, a wall run) adds a mode to `MODES` without changing the others. The
controller reads everything per character, so no universal behaviour blocks a special ability.

---

## Adding permanent climbing routes (graphical overhaul)

Permanent routes are meant to live in the improved rock formations. **Do not mark whole cliffs climbable.**

1. **Model the rock** with a clean, nearly vertical climbing face (or a ladder) and a flat top edge where hands can
   hold. Note the face's foot and top line (x, z) and its outward direction.
2. **Register it in `routesData.js`.** Pick the form that fits:
   - a new `block` with `climb` and `ledge` when the formation can be described as a box;
   - **better for sculpted rock**, an explicit face or ledge with `routes.addFace` / `addLedge` (`a`, `b`, `y0`,
     `y1`, `yaw`), so the rock's own collision stays as modelled. Pass `collide: false` to `buildRoutes` when the
     ground already has the solid.
3. **Check the rules the probes need.**
   - At the top: room to pull up (0.85 H of headroom, 1 m of standable ground).
   - Faces within 1.1 m of where the climber stands, facing within 1.0 rad.
   - Ledges at least 0.45 m longer than a shimmy needs at each end.
   - For a water exit, the ledge within 0.5 H over the surface.
4. **Add a teleport spot** and a check in `locations.spec.cjs`. Run it for every fighter, Dreadnought especially: he
   is 5.2 m tall and needs more headroom and reach.
5. **Leave everything else unregistered.** The registry is queried only within a few metres of the fighter (16 m
   cells), so adding routes costs nothing far from them.

---

## Known limitations and missing animations

- **Freehang Climb** is not in the pack. It is disabled and nothing requires it.
- **The pack lacks these animations**, which are covered by stand-ins (see the catalogue): standing jump, hanging and
  climbing idles, a left shimmy (mirrored), Climbing To Top, ladder-specific clips and Swimming To Edge. The standing
  jump played backwards reads as a jump but is not motion-captured as one.
- **Underwater swimming** is not in the pack. Swimming stays at the surface. The `dive` mode goes under and comes up,
  and the system leaves room for underwater exploration later.
- **Only registered surfaces are climbable**: the three trial courses and the ladders. The island's cliffs are not.
  Permanent routes wait for the graphical overhaul.
- **The trial courses are placeholders.** They are drawn as simple vertex-coloured blocks, and the overhaul is to
  replace them.
- **Lava banks.** A fighter held up in deep lava can step out only where the bank is within a step of the lava's level.
  Elsewhere the deep-lava or trapped rule puts him back where he last stood safely (see "Water and hazards"). The
  recovery is a cut, not an animation.
- **Ladders** use the wall-climb clips on the ladder's plane. They read as climbing, but the hands do not grip rungs.
- **Onu-Koro's mine is dark away from its lamps.** Walking on from the top of a mine ladder towards the rock, a fighter
  can be hard to make out. This is the cave's lighting, not the traversal's.
- **Stairs** are taken with the walk and the run. The pack's stair clips are not used.
- **Fall damage while exploring.** One fall takes at most 60 % of full health, so a single fall from full health never
  ends the journey. Several falls, or long enough in lava, can: when his health runs out, it is the normal defeat.
- **Super Tahu has no fingers.** The grip clips play on his fists, as his rig allows.
- **Phones.** Performance on Android has **not been measured on a phone** for this release (see below).

---

## Performance measurements

_Being measured for 0.25.0: the results follow with the release commit._ <!-- PERF_RESULTS -->

---

## Regression test results

_Being run on the final 0.25.0 build: the results follow with the release commit._ <!-- TEST_RESULTS -->
