# MATA NUI — The traversal system

How a fighter moves about Mata Nui outside a fight: standing, walking, running and sprinting; jumping, falling and
landing; climbing what is registered, hanging, shimmying, pulling up and dropping; ladders; vaulting; sliding down
slopes; swimming and diving; wading through lava. There is one controller and one HUD switch, and they work the same
way for every playable fighter. Toaku, Super Tahu and Dreadnought each have their own numbers and their own baked clips.

The system lives only on the island. Horde, VS Mode, the arenas, combat, the specials, grabs, dodges, blocking, the
cinematic ultimates and character selection are unchanged. The exploration HUD's rules apply only under
`body.open-world.explore`, and the fight's HUD comes back exactly as it was.

Contents: [Files](#files) · [Parkour](#parkour-one-clip-any-obstacle) · [Animation catalogue](#animation-catalogue) · [Bone mapping](#source-to-target-bone-mapping) ·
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
| `src/js/traversal/climbing.js` | `climb` (up, down and across a face), `hang` (shimmy), `hangJump` (jump, catch), `mantle`, `lower` (down over an edge), `wallDive`, `ladder`. |
| `src/js/traversal/moves.js` | `vault` (every way over or onto an obstacle) and `slide` (his own, and slopes too steep to stand on). |
| `src/js/traversal/parkour.js` | A parkour clip laid over a real obstacle: the warped path, the contacts. |
| `src/js/traversal/limbIk.js` | Hands and feet held on the real surface. |
| `src/js/traversal/swimming.js` | `swim` (and treading water), `dive` (the automatic dive) and the water exit. |
| `src/js/traversal/probes.js` | Small local geometry queries: the vault probe, the dive plan, the roll's clear ground, edges ahead, the slope and the fluid underfoot. |
| `src/js/traversal/routes.js` | The registry of climbable faces, ledges and ladders. A spatial hash of 16 m cells is filled once at load and queried only around the fighter. |
| `src/js/traversal/surface.js` | **Natural surfaces**: the island's own steep ground and rocks read along the line a fighter faces (its foot, its bands, its lip, whether a hand holds it). Nothing registered: climbing.js climbs what it reads. Pure (no three.js). |
| `assets/world/matanui/traverse.json` | **The survey** of the island's natural climbs and obstacles, each tried by every playable fighter, and the places without a climb with the reason. Developer tools only; it makes nothing climbable. See `design/mata-nui/env-overhaul/ROUTES.md`. |
| `src/js/traversal/network.js` | What `buildRoutes` registers (the ladders; the trial courses only in the developer test area), the teleport spots and the developer route list from the survey. Pure (no three.js). |
| `src/js/traversal/routesData.js` | **The hand-written data**: the ladders (Le-Koro's vines, Onu-Koro's mine), the base teleport spots, and `TRAVERSAL_TEST_ROUTES`, the old trial courses, kept as a developer test area. |
| `src/js/traversal/sites.js` | Draws what is registered and has a look of its own: the vine ladder, and the trial courses in the developer test area. |
| `tools/matanui/traversecheck.mjs` | The survey: finds the natural climb nearest each place the island needs a way up and natural obstacles in every region, drives each playable fighter's real controller over them on the island's ground, writes traverse.json and ROUTES.md's registry. Its checks are also the unit test's. |
| `src/js/traversal/clips.js` | Reads a fighter's baked traversal GLB: its clips, measures and metadata. |
| `src/js/traversal/modeSwitch.js` | Decides when the fight's HUD comes up and when it goes away. |
| `src/js/traversal/debugView.js` | The developer view (F6). |
| `src/js/traversal/kit.js` | Number helpers and the sets of modes that behave alike. |
| `src/js/input.js` | The two binding sets (the fight's, the exploration HUD's). |
| `src/js/config.js` → `CONFIG.traversal` | Every number: the mode switch, the stick, sprint, jumps, landings, climbing, ladders, vault, slide, water, lava, HUD and each character. |
| `tools/traversal/` | The offline pipeline: `convert.py` (FBX → GLB), `map-bones.mjs`, `retarget.mjs`, `catalogue.mjs` (the clip list), `bake.mjs`, `bonemaps/<id>.json`. |
| `assets/models/traversal/<id>.glb` | Each fighter's baked clips: bone tracks and metadata only, with no mesh. They ship inside the island's data script, deflated. |
| `assets/source/traversal/README.md` | The source pack (kept out of the repository): its hash and how to re-run the pipeline. |
| `tests/unit/traversal/*.test.mjs` | 134 unit tests on a bench ground (`fixture.mjs`). `network.test.mjs` re-validates the whole network on the island's ground. |
| `tests/integration/traversal/locations.spec.cjs` | The in-game location and HUD checks. |
| `tests/integration/traversal/other-modes.spec.cjs` | Horde and VS Mode after the traversal: the fight's HUD and fights unchanged. |

---

## Parkour: one clip, any obstacle

Design, research and the moves themselves: `design/mata-nui/reference/PARKOUR.md`. In the game:

1. **What is ahead** (`probes.js`). `profileAhead` marches a line over whatever stands there - ground, rock, log, wall -
   and reads its near side, height, edge, depth and far side; `vaultProbe` adds its width, the way its side faces, the
   room over it and the ground beyond. Nothing is registered for it. Anything higher than a step (0.6 m) counts.
2. **Which move** - by the obstacle's shape as a share of this fighter's height (`characters.<id>`: `over`, `vaultMax`,
   `vaultDepth`, `mantleMax`).

   | Move | Clip | When |
   |---|---|---|
   | hurdle | `PK_Hurdle` | low and thin: no hand |
   | speed | `PK_Speed` | a fence, a low wall: one hand (Dreadnought steps over instead) |
   | step | `PK_Step` | low and a stride deep; a low natural rock (to half his height, `vault.rock`): a foot on its crown in stride |
   | up | `PK_Step` | a low rock or block too deep to pass (`vault.up`): a running step up onto it, on from there |
   | scale | `PK_Step` | a taller rock whose side slopes (`vault.scale`): one foot on its side, the next on its crown. Tonua's own rule: he vaults rocks |
   | long, longer | `PK_Long`, `PK_Longer` | wide: both hands, legs through |
   | mantle | `PK_Mantle` | to his chest, or too deep to pass |
   | over | `PK_Mantle` | as high, but thin: up and down the far side |
   | wall, ledge | `PK_ClimbOn`, `PK_Climb`, `PK_Ledge` | higher: CLIMB. As soon as the edge is within reach he takes it, whatever the climbing cycle is at |
   | down an edge | `PK_Down` | CLIMB at an edge |
   | slide | `PK_Slide` | VAULT at a run with nothing to vault; also under a beam |
   | dives | `PK_Dive`, `PK_WallDive` | JUMP at a run toward a drop; JUMP off a wall |
   | landings | `PK_Land`, `PK_Roll` | by impact and speed; Dreadnought goes down on a knee |

3. **Fitting it** (`parkour.js` `Placed`). The clip's path is warped so its contacts meet the real edge, top and landing;
   strides before the take-off are stretched to it; speed, distance and duration follow his run.
4. **Hands and feet** (`limbIk.js`) are held on the real surface while the clip has them planted, and let go smoothly.
5. **Out of it** he goes on in stride at the speed he came with. Beside a rock he is eased clear (`easeOut`), not pushed. What a hand or a foot
   is put on may turn its limb `limbTurn` rad/s at most: an elbow never snaps round.
6. **On a rock face** (`climbing.js`) he is moved along at most `climb.follow` H a second where the rock steps back or out,
   never put there in one frame. A pull-up ends shorter or farther in (`END_BY`) where its own end is a hollow or a wall.
   Held under a lip that is no place to stand, he goes along it until he has risen clear of it for a moment (`wayRound`).

7. **All of a hand, all of a foot** (`parkour.js` `Limbs.clear`, 0.62.2). The points of each drawn hand and foot that stand out
   farthest are measured once per fighter; whichever is in the stone brings the hand or foot back out of it, up or toward
   him. On a pull-up a foot comes back out of the face, never up through it. `climbOff`: m a body with thick hands keeps
   farther off a face (Tonua).
8. **Off a rock's back** (`traverser.js` `overCrown`, `hopDown`; `hop`): a stride and a hop to the ground, no slide.

**A nearby platform** (0.62.2; `climbing.js` `airAim`, `edgeGrabPlan`; `aim` in the config). In the air with the stick
held toward a ledge, he looks along his flight for the first top that his feet or his hands can still make. If a little more
speed is all it takes he gets it (`push`: at most 1.6x his own, never over his sprint). Within reach he catches the edge by
himself where his feet fall short, on rocks, decks and walls whether registered or not; a CLIMB pressed on the way is kept
(`keep`). Let go of the stick and he just falls. A JUMP at a run that a platform ahead is in reach of is a jump, not a dive.
How far each gets, over a gap in shares of his height, platforms level: walking off 1.0 (Dreadnought 0.6), running off 1.4
(1.0), a running jump 2.2 (1.8).

**Landings** (0.62.3; `traverser.js` `landingKind`; `landing` and `jump` in the config).

| He comes down | Landing |
|---|---|
| Stick ahead, onto a top about as high as the one he left (`landing.level`) | straight on into his run; a harder one bends his knees and costs a little speed |
| Stick ahead, lower, with room | a roll (Dreadnought: down on a knee) |
| Standing, or no room | on both feet, `PK_Land` |
| Falling more than 15 m (`jump.skyDrop`) | free fall on the way (`TR_SkyFall`, the owner's Falling_1), then `PK_Hero`: Toaku and Super Tahu a fist into the ground, Dreadnought a knee and all his weight, the ground cracked under them |

**Speed over obstacles** (0.62.3; `vault` in the config). A vault is played as fast as takes him over at the speed he came
with (`evenly()` in `moves.js`), and he runs on at it. No vault ends in a slide any more.

**Up from platform to platform** (0.62.3; `moves.js` `stepUpTo`; `aim.step`). Coming to the edge at a run or a jog with his feet
no more than `high` H under it, he does not hang from it: he sets a foot on it and runs on at the speed he came with. He
falls on along his own arc until just before that foot is down, then the leg drives him up (`PK_Step`; Dreadnought's
upright `PK_StepUp`). Just after the take-off a jump that would end in too tall a step gets up to `lift` m/s more height
and `push` x his speed. Lower than that his hands take it, and he comes in at the speed he had (`climb.pullKeep`).

**The course** (`tools/parkour/course/`): 31 lanes of fences, walls, blocks, boulders, logs, cliffs, ledges, drops and a
beam, on the game's own controller. `build.mjs <out> [tonua dir]` makes a page to watch or play; `shots.cjs` films every
lane (`--sides`: from the front, both sides, the back and above, with the obstacle drawn thin; look at a changed clip this way); `tests/unit/traversal/course.test.mjs` runs them all for every fighter and fails on a jolt or a stop. Tonua runs it
too (`tonua_base.mjs`), though he is not a playable fighter.

Clips are built by `node tools/parkour/library.mjs <bakes> <fighters> --pack=<dir>`. The climb, the way up over an edge and
the fall and landing are the supplied pack's captured motion ("Climbing Up Wall", "Braced Hang To Crouch", "Falling To
Landing"), refitted: root travel, contacts, longer holds, a straighter trunk, elbows and knees that bend the right way. The
shipped libraries no longer carry those three clips, so `--pack` names a directory with the last ones that do
(`git show a647e28a:assets/models/traversal/<id>.glb`). The vaults, dives and rolls are the project's own.

---

## Animation catalogue

**Since 0.62.0 the parkour moves are a set of their own**: 16 `PK_*` clips a fighter, made on his own rig, each fitted to what
is in front of him (see above). They replaced the pack's vault, landings, climbing, mantle, drop and slide clips. The
ledge hang (`TR_Hang`) is made from his own pull-up. Sideways he moves by the pack's Braced Hang Shimmy again: along a
ledge (`TR_ShimmyR`, `TR_ShimmyL`) with his hands on its edge, across a wall (`PK_SideR`, `PK_SideL`) with hands and feet
flat on its face. On a wall every hand and foot holds the real rock; one on its way to the next hold keeps within
`traversal.climb.near` of it, and takes hold when he stops (`Limbs.onRock`).

**What touches the stone is what is drawn** (0.62.5). The point laid on the wall is the fingertip or toe as it stands in that
frame, measured on the fighter's own finger bones, not the wrist at a fixed distance; one that would go into the stone is
brought back just to its face (`clear` halves its way there). In a ledge hang the fingers lie past the edge the whole time
(`Limbs.onLedge`, `climb.over`). `node tools/parkour/course/holds.cjs <built course> --who=<id> --lanes=shimmy,wall,updown`
gives the distances, hand by hand and foot by foot.

**He takes a face by himself, without CLIMB, only in a real fall** (0.62.5): one that has carried him more than
`traversal.aim.fall` of his height from its top. A bump at the foot of a cliff is none (Naho Falls, `ga_c02`).

What is left of the supplied pack (22 Mixamo animations on the Y Bot) is standing, walking, sprinting, jumping, falling
and swimming, listed below. The catalogue of that part is `tools/traversal/catalogue.mjs`.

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
| `TR_Fall` | Made here since 0.62.1 (`tools/parkour/library.mjs`, `fallPose`) | loop | Falling: off a cliff or a platform, after a drop. |
| `TR_Dive` | Run To Dive | once | The automatic dive. |
| `TR_Swim` | Swimming | loop | Swimming at the surface. |
| `TR_Tread` | Treading Water | loop | Treading water (the stick released while swimming). |

### Adapted (and why)

| Runtime clip | Source | Adaptation |
|---|---|---|
| `TR_JumpStand` | Falling To Landing, 0–0.7 s | **Played backwards**: a landing absorbed reads as a jump pushed off. The pack has no standing jump. |
| `TR_Hands` | Breathing Idle, first frame, fingers only | The fingers' rest pose under the clips that do not grip. It avoids carrying finger tracks that do not move. Toaku and Dreadnought only. |

Two further changes apply to every clip and are not listed per clip. The hips' travel is taken out: the controller
moves the body, and one-shots keep it as a root curve. The bake also corrects the feet and hands per frame on each
fighter's own skinned mesh (see the next section).

### Not baked

| Source animation | Why |
|---|---|
| Falling, Falling Idle, Falling_1 | A skydive, a sideways lunge and a hunched "sitting" pose: on these bodies they read as frozen. Replaced in 0.62.1 by falls made for each of them. |
| Ascending Stairs, Descending Stairs | Not in the brief. The walk and the run take stairs, which the ground rules step up. |

### Named in the brief, missing from the pack: what stands in

| Animation | Stand-in |
|---|---|
| Standing jump | `TR_JumpStand` (Falling To Landing played backwards). Toaku keeps his own jump and thrusters. |
| Jump loop | `TR_Fall` after the jump's own airborne frames. |
| Jumping down | `TR_JumpStand` or `TR_Leap` off the edge, then `TR_Fall` and a landing, only where the drop suits it. |
| Ladder clips | `PK_Climb` on the ladder's plane, then `PK_Ledge` at the top. |
| Swimming To Edge | `TR_Tread` to the edge, then `PK_Ledge` with the head kept out of the water, or walking out on a beach. |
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
  - **How he falls** (since 0.62.1; `fallPose` and `FALL` in `tools/parkour/library.mjs`, a row of numbers a fighter): the
    trunk nearly upright and a little ahead, the eyes on the ground, the arms out to the sides working for balance, one leg
    ahead of the other. From 0.8 s or 8 m (`skyAfter`, `skyDrop`) `TR_SkyFall`, the same body tipped further forward, its
    arms and legs working more. In the last 0.4 s both legs reach down for the ground and the arms come in (part of
    `PK_Land`), so there is no change of pose at the touch. Dreadnought: arms low, slow. Tonua: wide and quick.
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
- **Vault.** See [Parkour](#parkour-one-clip-any-obstacle).
- **Slide.**
  - `PK_Slide`: down into it, held while he slides, up into the run once the ground is gentler than 0.8 (his own slide: once friction has slowed him to a walk).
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
| **CLIMB**, in the air | A ledge or a platform's edge is within the grab window, and he is not still rising faster than 3 m/s; or he is flying for one his hands will make (caught without the button too, see [Parkour](#parkour-one-clip-any-obstacle)). |
| **CLIMB**, hanging | There is room to pull up: 0.85 H of headroom and 1 m of standable ground beyond the ledge, no obstacle within 0.5× his radius there, and nothing within his full radius where the pull-up leaves him. |
| **CLIMB**, swimming | A way out is within 1.4 m ahead and within 0.5 H over the surface: a pad, a bank, a registered ledge, with the hanging row's room on top. Straight ahead first; if that place is blocked, the nearest place 0.5× or 1× his radius to either side along the edge. |
| **VAULT** | All of these:<br>• something higher than a step is within 2.6 m ahead (further the faster he runs), a little to either side at most;<br>• he can pass it (`vaultMax` H high, `vaultDepth` deep) or stand on it (`mantleMax` H);<br>• there is room over it, and safe ground beyond;<br>• he faces it within 0.7 rad;<br>• no enemy is within 6 m.<br>Which move: the table under [Parkour](#parkour-one-clip-any-obstacle). At a run with nothing ahead: the ground slide. A press a little early is kept for 0.3 s. |
| **DIVE** | **There is no DIVE button.** Diving is automatic (see [Automatic diving](#automatic-diving)). |

**Walking into a wall never climbs it.** Nothing is climbable unless it is registered.

---

## Climbing route registration format

Everything climbable is data. It comes from two places:

- **Nothing for the island's own climbing.** Its steep ground and rocks are climbed where `surface.js` reads a
  surface a hand holds, and its rocks, logs and stumps are vaulted where the VAULT probe reads one of his height
  (see [Natural surfaces](#natural-surfaces-the-island-itself) and `design/mata-nui/env-overhaul/ROUTES.md`). The
  survey, `assets/world/matanui/traverse.json` (`registry.matanui.traverse`), registers nothing: `network.js`
  makes only the teleport spots and the developer route list from it.
- **`src/js/traversal/routesData.js`**, in the format below. `TRAVERSAL_ROUTES` holds the ladders and the base spots,
  and is always registered. `TRAVERSAL_TEST_ROUTES` holds the old trial courses, registered only when
  `CONFIG.traversal.network.testCourses` is `true` (off by default: a developer's regression area).

At load, `routes.js buildRoutes` measures each entry on the island's ground. A block's base is the lowest terrain
under it unless the entry gives `base` (the network's modules do), so it never floats. Each block is then handed to
the ground rules as a solid with a walkable top, and its faces and ledges go into the spatial hash. An upper tier's
`floor` takes its solid down to the tier below. No other surface is ever scanned.

```js
export const TRAVERSAL_TEST_ROUTES = {   // (the same format for TRAVERSAL_ROUTES)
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
  - `look` picks the drawing: a geology (`basalt`, `shore`, `sandstone`, `mossy`, `icy`, `shale`, `temple`, or
    `test` for the test area). For a vault it picks a kind (`log`, `driftwood`, `root`, `boulder`, `ridge`, `ice`
    or `debris`), and for a ladder `vine`.
  - `base` (optional) fixes the block's foot height. `floor` (optional) takes its solid lower than its base.
- **Anchors** (the network's): `entry` where a climber starts each tier, `mantle` where the pull-up leaves him.
  They are kept in `routes.anchors` for the debug view. `routes.info` holds each route's purpose, height and
  validation.
- **Registered ids** are `<block>:face` and `<block>:ledge`. Ladders keep their own id, or `<site>:ladder<n>` when
  they come from a site's pieces.

**What is registered in normal play:**

| What | Where | Source |
|---|---|---|
| Le-Koro's vine ladder | Up to a Le-Koro platform (`le_deck_1`, 28.7 m) | routesData.js |
| Onu-Koro's mine ladders | Between its terraces, registered from the village's own ladder pieces | routesData.js |

Everything else climbed or vaulted in normal play is the island itself, read as the fighter comes to it (the
corrective pass removed the environment overhaul's cliff modules and vault boxes).

**The developer test area** (`CONFIG.traversal.network.testCourses: true`; the location regression checks turn it
on) adds the old trial courses:

| Course | Where | What |
|---|---|---|
| Po-Wahi climbing trial | 41 m from the quarry | A 9 m wall (climb, ledge); a 4.5 m step (ledge only: Jump To Hang, the air grab); boxes of 1.4 m (vault), 0.8 m (jumped over) and 3.2 m (too tall: refused). |
| Ko-Wahi ice wall | 39 m from Ko-Koro | An 8 m wall (climb, ledge). Walking off its top is a hard landing. The slope to its west is steep enough to slide down. |
| Le-Wahi climbing trial | 44 m from Le-Koro | A 7.5 m wall and a 4.5 m step beside the vine ladder. |

They are drawn as plain `test` rock, so they are not mistaken for the network.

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
- **The developer test area near him** (when on): each trial course's climbing volume, its entry and mantle anchors
  (crosses with a facing line) and its vault boxes.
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
- health;
- the three nearest routes (id, purpose, height, validation), and the tour keys.

**PageDown / PageUp** (with F6 on) tour the network: each press teleports him to the next or previous route or vault
in `__game.trav.routeList()`.

The post-alpha collision view (F4, or COLLISION in the pause menu) still shows the ground's colliders and walls.

**Test hooks** (`window.__game.trav`):
- `state`: the mode, plan, availability, fluid, HUD, weapon, mode `trail` and `recovered` count;
- `spots` and `teleport(id)`, where every network route and vault is a spot under its own id;
- `routeList()`: every route and vault with region, purpose, place, height and validation status;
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

## Natural surfaces: the island itself

`surface.js` reads the open ground (the height field and the rocks, logs and stumps over it) along the line a fighter
faces; `climbing.js` climbs what it reads. A surface is climbable where it rises at least `climb.surface.min` (1.0)
over run for at least `rise` m, its foot within his reach, and a hand holds it: not an ice block (a mound flagged
unclimbable) and not lava crust, paving or wet sand (`climb.surface.noClimb`). The terrain shader draws every other
ground too steep to walk up as its region's rock (`matanui.terrain.look.rockOf`), so the look says what is held.

- **On it:** placed by the surface at his middle, leaning into a sloping face (at most `lean`), square to it as it
  turns, across it while it goes on that way and a hand holds it there; off at its foot; JUMP lets go. Put on it, he
  is set where the climb then holds him (the lean found first, the surface read again for a body leaning so).
- **At its lip:** pulled up where its top can be stood on (`topOk`: standable ground for his radius plus `topDepth`,
  a natural top may still rise as steeply as `slowSlope` or fall as `maxClimb`), and only where he stays on it: the
  pull-up sets his feet on the ground under the lip, and nothing round him there may push him back out over the
  brink (`endPush`), nor that ground be steep enough to slide him (`slide.enter`); a ledge too shallow to stand on,
  under more of the face, is climbed on past; else held at the lip. To try every surveyed climb from beside its spot
  as well, `node tools/matanui/climbstarts.mjs`.
- **From the ground or the air:** Jump To Hang to a lip at his catch height over a plumb face; a pull-up onto a top
  between a vault's height and the hang's; CLIMB in the air holds a face he falls past, or catches a lip his hands
  pass. At a lip, facing out over a plumb drop deeper than his hang, CLIMB lowers him over it.

The rules, the vault heights per fighter and the survey of where they give a way up are in
`design/mata-nui/env-overhaul/ROUTES.md`. **To make a place climbable, shape it:** steep, held rock (or ground drawn
as rock) with a top a body stands on - then re-run `node tools/matanui/traversecheck.mjs --write`. A ladder or a
structure's climbable wall (something the ground rules cannot read) still goes in `routesData.js`, in the format
above, with a teleport spot and a check in `locations.spec.cjs` run for every fighter (Dreadnought especially: 5.2 m
tall, he needs more headroom and reach); `traversecheck.mjs`'s `checkClimb` / `checkVault` try an entry with the
same bench the survey uses. The registry is queried only within a few metres of the fighter (16 m cells), so a
registered climb costs nothing far from it.

---

## Tried all over the island

`traversecheck.mjs` tries the places the island needs a way up; `node tools/matanui/roam.mjs --fighter=<id>` lets a
fighter roam from about 2,150 places (the villages' streets, decks and roofs, the landmarks, the open land of every
region; the villages' buildings, walls and roofs are ground there as in the game, `loadIsland(…, { landmarks: true })`) for 30 s each, running, jumping, vaulting, climbing and going off edges, and reports where he moved further in
a frame than he can, ended under the ground, was trapped, or was in a move that did not end. `--at=<a report's start>`
repeats one. What it found, and the rule each now follows (0.62.3; `tests/unit/traversal/island.test.mjs`):

- **Beside a rock** (closer to its side than he is wide, on the ground, in the air, landing or sliding) he is eased out of
  it, `easeOut` m/s faster than he moves (`Traverser.physics`); never onto the top of the next rock. A move that ends in
  a rock's side steps him clear (`stepClear`).
- **A river or a lava run down a hillside** has a straight surface between its samples, as it is drawn
  (`Ground._levelAt`), not a step every 3 m.
- **At the foot of a lavafall** he is in the pool he stands in, not at the level of the lava over the brink (`sense`).
- **Over an obstacle** he lands where the probe found ground, never in what stands behind it (`moves.js` `further`), and
  is raised over its edge from where he is.
- **Where a face's top overhangs** he climbs on where he is; he is not lifted onto what hangs over him.
- **A lip off to his side** (the climb ends beside where he is) he moves over to in the pull-up, rather than being put
  there first.
- **Fallen into the spread foot of a giant tree** he is eased out of it like out of a rock, up to 8 m.
- **Caught late at a lip** the pull-up goes straight to where it ends, not first over the edge and then along it.
- **Deep in lava** he rises to its surface at 7 m/s, not at once.

The old Ko-Wahi test wall (developer test area only) stood inside the rebuilt Ko-Koro; it is now on the open shore
north-west of it, so `ko-wahi-wall` measures the climb again.

---

## Known limitations and missing animations

- **Freehang Climb** is not in the pack. It is disabled and nothing requires it.
- **The pack lacks these animations**, which are covered by stand-ins (see the catalogue): standing jump, hanging and
  climbing idles, a left shimmy (mirrored), Climbing To Top, ladder-specific clips and Swimming To Edge. The standing
  jump played backwards reads as a jump but is not motion-captured as one.
- **Underwater swimming** is not in the pack. Swimming stays at the surface. The `dive` mode goes under and comes up,
  and the system leaves room for underwater exploration later.
- **Only registered surfaces are climbable**: the network's routes and the ladders. The island's own cliffs are not.
- **Lateral climbing on a face is shown with the braced shimmy.** On a face the stick held more to the side than up
  or down climbs across it, between its sides (its lateral bounds: half the body's radius in from each end), at
  `CONFIG.traversal.climb.side` x the fighter's shimmy speed; up and down and across are one at a time. The pack has
  no climbing-sideways clip, so the move is shown with the Braced Hang Shimmy (its mirror to the left), the
  feet braced on the face as they are under a ledge.
- **The network depends on the props.** The placer avoids trees and rocks by their colliders. After the props are
  regenerated, the placer must run again (the unit test says so).
- **The trial courses** exist only as the developer test area (off in normal play).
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

**0.26.0 (the environment overhaul).** The island's new ground, rocks, plants, water and climbing network were
measured against 0.25.0 in `design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`, under "Performance". The numbers below
are the traversal's own, measured for 0.25.0, and were not measured again for 0.26.0.

**No phone was measured.** Every number below comes from this container: headless desktop Chromium with SwiftShader
(software rendering on the CPU) at 640×360. They are CPU times and counts that compare two builds on the same
frames. They are not a phone's frame rate, and no frame rate on Android is claimed. The 60 FPS and 30 FPS targets
still have to be checked on a real device with the APK (the PERF overlay, F3 or pause → PERF, shows the frame rate
there).

### Before and after: 0.24.0 and 0.25.0 on the same frames

Method (`production/qa/evidence/343`):
- **Builds:** 0.24.0 (`f647a41`, the island without the traversal) and this build.
- **Where:** the same six places, with Toaku and the chase camera turned behind him.
- **Frames:** 60 frames to settle, then 240 frames stepped one at a time standing, or 600 running at the beach.
- **What is timed, per frame:**
  - the whole step (logic and drawing);
  - the drawing alone (the game's own timer around the render);
  - the logic, as the difference.
- **Passes:** two of each build, alternated. Each time is the median of the two passes' medians, with their range
  in brackets where they differ. A first pass of 0.24.0 overlapped another heavy job in the container and was set
  aside.

Each cell is 0.24.0 → 0.25.0.

| Place | Frame median (ms) | Frame p95 (ms) | Logic median (ms) | Drawing median (ms) | Draw calls | Triangles |
|---|---|---|---|---|---|---|
| Ta-Wahi beach: standing | 1.5 (1.3-1.7) → 1.5 (1.3-1.6) | 2.7 (2.6-2.8) → 2.8 (2.5-3.0) | 0.3 (0.2-0.3) → 0.3 (0.2-0.3) | 1.3 (1.1-1.5) → 1.2 (1.1-1.3) | 110 → 111 | 243 K → 250 K |
| Ta-Wahi beach: running | 1.1 (1.0-1.2) → 1.1 (1.0-1.2) | 1.9 (1.7-2.0) → 1.7 | 0.2 → 0.2 | 0.9 → 0.9 (0.8-0.9) | 113 → 116 | 254 K → 261 K |
| Po-Wahi course (in view) | 0.8 → 0.8 | 1.3 (1.2-1.3) → 1.2 (1.1-1.3) | 0.2 (0.1-0.2) → 0.2 | 0.6 → 0.6 (0.6-0.7) | 59 → 59 | 82 K → 87 K |
| Ga-Koro pads | 1.0 (0.9-1.0) → 1.0 (0.9-1.0) | 1.5 (1.4-1.5) → 1.5 (1.4-1.5) | 0.2 → 0.2 | 0.8 → 0.8 | 108 → 109 | 235 K → 242 K |
| Ta-Koro bridge | 0.9 → 0.9 (0.8-0.9) | 1.3 → 1.4 (1.2-1.5) | 0.1 → 0.2 (0.1-0.2) | 0.7 → 0.8 (0.7-0.8) | 75 → 76 | 154 K → 161 K |
| Le-Wahi vine ladder | 1.4 (1.2-1.6) → 1.2 (1.1-1.3) | 2.2 (2.1-2.2) → 1.6 (1.3-1.9) | 0.2 → 0.2 | 1.2 (1.0-1.4) → 1.1 (1.0-1.1) | 152 → 153 | 368 K → 375 K |

- **Frame and logic times are the same within the noise between passes, at all six places.** Frame medians are
  0.8-1.5 ms on both builds and logic medians 0.1-0.3 ms. No p95 is worse by more than the two passes of one build
  differ from each other.
- **One draw call and 6,624 triangles more, everywhere on the island:** the trial courses and the vine ladder,
  which are one merged mesh of plain vertex-coloured boxes (`sites.js`). The cost probe (evidence 343) hides and
  shows that mesh at each course and at the beach, and finds exactly that difference every time.
  - It stays one mesh on purpose. The island's camera sees to its horizon (a 9.5 km far plane), so a mesh per
    course would rarely be culled, and two courses in view would cost two calls. Hiding the courses by distance
    would bring back pop-in.
  - The courses are placeholders, and the graphical overhaul replaces them.
- **Running at the beach: 3 calls and 7 K triangles more** (113 → 116). One call is the course mesh. The rest is
  what the camera sees from farther along the beach: the traversal's run carried Toaku 65.3 m in those 600 frames,
  where 0.24.0's carried him 61.2 m.
- **At the Po-Wahi course the totals read 59 → 59 calls.** The test hook that moved Toaku there from the run
  (`__game.travel`) keeps the traversal's speed, so on the new build he carried on 1.4 m after arriving. The camera
  stood that much farther on, with one terrain tile (2,304 triangles) out of view.
  - Arriving there standing, both builds draw the same terrain, water, props and fighter, and the new one adds only
    the course mesh: 59 → 60 calls, 82,271 → 88,895 triangles.
  - This was found by hiding each part of the scene in turn on both builds.

### What the traversal itself costs

The controller's update and its pose were timed every frame through each of its own methods (`update`,
`animTargets`, `afterWeights`), in six activities, lava twice. The browser's clock here steps in 0.1 ms, so most
single frames read 0. The mean over all the frames is the useful figure, with the 95th percentile and the worst frame
beside it.

| Activity | Frames | Traversal per frame: mean (ms) | p95 (ms) | Worst frame (ms) | The whole frame's logic (ms per frame) |
|---|---|---|---|---|---|
| Running (Ta-Wahi beach) | 600 | 0.025 | 0.1 | 0.6 | 0.23 |
| Sprinting (Ta-Wahi beach) | 300 | 0.008 | 0.1 | 0.1 | 0.14 |
| Climbing the Po-Wahi wall, onto its top | 400 | 0.015 | 0.1 | 0.5 | 0.15 |
| Swimming (Ga-Koro) | 400 | 0.021 | 0.1 | 0.7 | 0.17 |
| Walking into a lava river (Ta-Wahi), the first time | 300 | 0.048 | 0.3 | 1.5 | 0.27 |
| The same, again | 300 | 0.032 | 0.2 | 0.6 | 0.18 |
| Up the vine ladder (Le-Wahi) | 400 | 0.010 | 0.1 | 0.3 | 0.17 |

- **Under 0.05 ms a frame on average in every activity,** against a frame budget of 16.7 ms at 60 FPS and 33.3 ms
  at 30 FPS.
- **The first steps into lava cost one frame of 1.5-2.3 ms, once.** That is a first-use cost: the same walk into
  lava again costs at most 0.6 ms.
- **Lava is the dearest activity** (mean 0.03-0.05 ms). Each frame it checks the burn ticks, holds him up and runs
  the trapped rule.

### Local queries only

- **No raycasts against the scene's meshes.** Every question is asked of the ground rules and the route registry.
- **The route registry is a grid of 16 m cells.** A question about faces, ledges or ladders reads only the cells
  around the body, never the whole island. The unit test "a question looks only at the cells around the body"
  holds this.
- **CLIMB and VAULT** are checked every 0.1 s (`hud.check`), and the automatic dive every 0.1 s (`dive.check`).
  Each probe is a handful of ground-height and fluid reads in front of the body.
- **Water and lava** are read from the ground's fluid lookup at the body's position.

### Memory and download

- **The island's data file grows by 0.68 MB**, which is the three fighters' baked traversal clips (26, 25 and 26
  clips). It is loaded only with the island, and each fighter's clips are parsed once and shared by every body of
  his kind.
- **The game's code grows by 0.08 MB.**
- **The whole web build grows from 23.16 MB to 23.91 MB.**

---

## Regression test results

Everything below ran on the build in this commit. The in-game checks ran in headless desktop Chromium with SwiftShader
(software rendering) at 640×360. The game's own code was stepped frame by frame at 60 frames a second, and each place
was reached with the traversal's teleport (`__game.trav.teleport`). At Ta-Koro's moat he first stands on its bank, as a
player who walked there would have (see "Test hooks" under "Debug visualization").

### Re-run on 0.26.0 (the environment overhaul)

(History. The corrective pass, 0.27.0, removed the network of cliff modules and vault boxes these runs climbed and
vaulted; the island's own climbs and obstacles are surveyed and checked as `design/mata-nui/env-overhaul/ROUTES.md`
describes.)

The same checks ran again on the 0.26.0 build, in the same way (640×360, SwiftShader, the game stepped at 60 frames a
second, each place reached with the teleport):

- **`npm test`:** 759 pass, 0 fail.
- **Location checks** (the 20 below): Toaku 20/20, Super Tahu 20/20, Dreadnought 20/20 passed.
  Some measured values differ a little from the tables below (the cause was not looked into, since every check
  passes with margin); for example the `ko-wahi-slope` slide is 69.99 m for Toaku (70.39 m below), 70.66 m for Super Tahu (70.22 m) and
  68.63 m for Dreadnought (67.45 m).
- **The climbing network's checks** (`--only=network`: 13 routes climbed to their tops, 8 vaults, climbing across a
  face, the developer view, no page error): Toaku 24/24, Super Tahu 24/24, Dreadnought 24/24 passed.
- **Every route and vault, all three fighters** (`node tools/matanui/routecheck.mjs`): 61 routes and 73 vaults, all
  passing as recorded in the registry.
- **Horde and VS Mode** (`other-modes.spec.cjs`): 6/6 passed.

The tables below are the 0.25.0 run. The 0.26.0 results, and how each item of the overhaul's own list was checked,
are in `design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`, under "Regression test results".

### The older world checks against the traversal (run in 0.26.4)

`tools/matanui/smokecheck.cjs` and `tools/matanui/combatcheck.cjs` were written before the traversal and last passed
on 0.23.0. Run on 0.25.0 and on 0.26.4, they reported problems that came from their own assumptions:

- **The map's mark 0.89 m from the fighter.** He eases to a stop after a run, and the check read his position two
  steps after the map had closed. The mark is where he stood while the map was open.
- **Every first punch dropped.** The check's enemies appear 3.2 m from him in the frame the punch is pressed. The
  fight's keys are his only once an enemy is within 24 m (see [The two HUDs](#the-two-huds)), so that one press is
  ignored.
- **Toaku's ultimate did not start in the tunnel.** A dodge had turned him to the tunnel's wall, and the check put the
  enemies for the moves after it down the way he faced: beyond the wall, on the island's surface 37 to 41 m above
  him. Out of the fight, he went back to exploring, and the ultimate was pressed while he explored.

Both checks were amended in 0.26.4: the map is held against where he stood while it was open, and the combat check
lets a frame pass for the fight to begin and puts its enemies down the way he faced at the start. The overhaul's
report gives the runs, under "What the older checks found".

### Unit tests

`npm test`: **687 tests, 687 pass, 0 fail.** 75 of them are the traversal's (`tests/unit/traversal/`):

| File | Tests | What they hold |
|---|---|---|
| `clips.test.mjs` | 6 | Root curves read and inverted; every clip the controller plays is in each fighter's library; clip lengths match their events; the hang and the pull-up put the ledge where each fighter's hands are. |
| `locomotion.test.mjs` | 10 | Walk, run and sprint speeds per fighter; the dead zone; SPRINT on and off; jumps; the landing chosen by the impact; fall damage from its threshold, capped; the body handed back to his own moves in a fight. |
| `routes.test.mjs` | 11 | The registry: blocks are solid and standable; faces and ledges are registered and found only in front of the body, within reach and within the height window; ladders at their foot and top; a query reads only the cells around the body; the island's three courses and the vine ladder. |
| `probes.test.mjs` | 10 | The VAULT probe (vault, jump over, refusals for too tall, too deep, too low, out of reach, lava or deep water beyond, side-on); the dive plan; the roll's room; the way out of the water; the slope. |
| `climbing.test.mjs` | 5 | Climb, hang and pull up; walking into a wall never climbs it; CLIMB catches a ledge in a fall; the vine ladder; CLIMB under a leaning ladder. |
| `moves.test.mjs` | 5 | VAULT over a box; a low box jumped; a tall one refused; steep ground slid down (capped) into a run; gentle ground not slid. |
| `water.test.mjs` | 8 | Swimming with no wall and wading back out, the sword put away; CLIMB lit at a pad and dark at open water; the pull-out with his head kept out of the water; plants near a pad's rim; a post where the pull-up would end; the automatic dive; the feet-first drop; deep water in a fight. |
| `lava.test.mjs` | 11 | The burn per fighter (Super Tahu immune, Dreadnought 0.7×), in ticks; the slow; walking out; stepping out onto a level bank; a fall held up at the sink depth; the deep-lava and trapped rules; creeping along a bank too steep to climb; wading back and forth never counts as trapped; no fight raised. |
| `mode-switch.test.mjs` | 9 | The HUD switch: the engage and disengage distances, the exit delay, defeated enemies, an unseen blow versus the island's own hurt, values never changed, the HUD held while he is down. |

### Location checks

`node tests/integration/traversal/locations.spec.cjs --fighter=<id>` (after `npm run build:web`) runs 20 checks for
each fighter. The modes listed are the traversal's own record of every mode he went through.

| Check | What it holds | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|
| `hud-exploring` | Exploring: the stick, JUMP, SPRINT, CLIMB, VAULT, map and pause shown; none of the fight's; the fight's sets inert | PASS | PASS | PASS |
| `hud-fight` | A Bohrok 18 m away (within 24 m) brings the fight's HUD up at once; health, meters, cooldowns kept | PASS: kept hp 320, meter 40.08, kick cooldown 1.17 s | PASS: kept hp 272, meter 40.05, kick cooldown 1.17 s | PASS: kept hp 480, meter 40.00, kick cooldown 1.17 s |
| `hud-back` | No enemy near: the exploration HUD back after 4 s, nothing reset | PASS: back after 4.02 s | PASS: back after 4.02 s | PASS: back after 4.02 s |
| `hud-hidden` | At each hidden button's place the page hits something else, both ways round | PASS: 4 + 9 places | PASS: 4 + 5 places | PASS: 4 + 6 places |
| `hud-touch` | A real touch on JUMP jumps; touches where the fight's buttons were reach none of them | PASS: up 1.87 m; 9 places, none the fight's | PASS: up 1.69 m; 5 places, none the fight's | PASS: up 1.50 m; 6 places, none the fight's |
| `ga-koro-swim` | Swims in the deep water between the pads (no wall), hands free | PASS: 6.19 m in 2.5 s, 12.29 m deep | PASS: 6.60 m in 2.5 s, 12.31 m deep | PASS: 5.37 m in 2.5 s, 12.24 m deep |
| `ga-koro-dive` | Runs off a pad: dives in by himself, unhurt; CLIMB at the pad pulls him out onto it | PASS: hp 400 → 400; CLIMB lit after 1.90 s; out: `dive>swim>ease>mantle>ground` | PASS: hp 340 → 340; CLIMB lit after 1.60 s; out: `dive>swim>ease>mantle>ground` | PASS: hp 600 → 600; CLIMB lit after 2.20 s; out: `dive>swim>ease>mantle>ground` |
| `ta-wahi-lava` | Walks into a lava river: burned by his share, slowed, no fight; walks back out | PASS: 7.50 % in 1.5 s; 3.74 m/s; out after 2.30 s | PASS: 0.00 % in 1.5 s; 6.81 m/s; out after 2.20 s | PASS: 5.25 % in 1.5 s; 3.08 m/s; out after 2.60 s |
| `ta-koro-moat` | Having stood on its bank, dropped into the moat: held up near its surface; put back on that bank (or, shallow for him, wades out) | PASS: deep for him; put back after 1.87 s, 0.00 m from where he stood; hp 400 → 385 | PASS: deep for him; put back after 1.87 s, 0.00 m from where he stood; hp 340 → 340 | PASS: shallow for him; put back after 5.83 s, 0.17 m from where he stood; hp 600 → 500.25 |
| `ta-koro-bridge` | The bridge carries him over the moat | PASS: 14.95 m along it, never below 14.05 | PASS: 15.82 m along it, never below 14.05 | PASS: 11.43 m along it, never below 14.05 |
| `po-wahi-wall` | CLIMB lit before the wall; climbs, hangs, pulls up onto the top | PASS: lit 4.75 m out; top after 6.20 s | PASS: lit 5.25 m out; top after 7.80 s | PASS: lit 4.15 m out; top after 5.50 s |
| `po-wahi-ledge` | Jumps at the step's ledge: CLIMB in the air catches it; CLIMB pulls him up | PASS: lit 0.45 s after JUMP; up to 26.20 | PASS: lit 0.57 s after JUMP; up to 26.20 | PASS: lit 0.92 s after JUMP; up to 26.20 |
| `po-wahi-vault` (as run before 0.62.0; since then each box has the move for its shape, and the 3.2 m one is pulled up onto by whoever reaches it) | VAULT: over the 1.4 m box; the 0.8 m box jumped; the 3.2 m one refused | PASS: vault (feet 1.73 m up); leap; tall refused | PASS: vault (feet 1.57 m up); leap; tall refused | PASS: leap (feet 1.76 m up); leap; tall refused |
| `ko-wahi-wall` | Climbs the ice wall onto its top | PASS: top after 5.40 s | PASS: top after 6.80 s | PASS: top after 4.80 s |
| `ko-wahi-wall:off` | Walks off its 8 m top: a hard landing | PASS: hard at 19.93 m/s | PASS: hard at 19.93 m/s | PASS: hard at 19.93 m/s |
| `ko-wahi-slope` | The too-steep slope slid down, capped at 15 m/s, into a run | PASS: slid 70.39 m, at most 15.00 m/s | PASS: slid 70.22 m, at most 15.00 m/s | PASS: slid 67.45 m, at most 15.00 m/s |
| `le-wahi-wall` | Climbs the mossy wall onto its top | PASS: climbs; top after 5.10 s | PASS: climbs; top after 6.40 s | PASS: jumps to the ledge; top after 2.60 s |
| `le-wahi-vines` | The vine ladder up onto a Le-Koro platform | PASS: 23.67 m up in 17.50 s | PASS: 23.67 m up in 21.80 s | PASS: 23.67 m up in 16.90 s |
| `onu-koro-ladder` | A mine ladder up to the terrace; CLIMB still lit from under it at the wall | PASS: lit 1.14 m past its foot; up in 1.70 s | PASS: lit 1.15 m past its foot; up in 2.30 s | PASS: lit 1.14 m past its foot; up in 1.60 s |
| `page` | No error on the page | PASS | PASS | PASS |

**Toaku 20/20 passed. Super Tahu 20/20 passed. Dreadnought 20/20 passed.**

### Horde and VS Mode

`node tests/integration/traversal/other-modes.spec.cjs` checks that Horde and VS Mode are as they were. It was run on
this build and on 0.24.0 (`f647a41`):

| Check | 0.25.0 | 0.24.0 |
|---|---|---|
| `horde-toaku`, `horde-tahu`, `horde-dreadnought`: in a wave the fight's HUD is up and live, the exploration HUD hidden and inert, no traversal; a touch at PUNCH reaches PUNCH; his punches hurt a Lehvak | PASS | PASS |
| `island-then-horde`: leaving the island (its exploration HUD up) for a wave brings the fight's HUD back as it was | PASS | FAIL: 0.24.0 has no exploration HUD to leave |
| `vs-match`: in a VS match the fight's HUD is up and live, no traversal on either fighter; the CPU fights | PASS | PASS |
| `page`: no error on the page | PASS | FAIL: the space scene's error (below), there since 0.18.0 |

**The same fights, to the hit point.** Stepped through the same frames, a Lehvak's health after his punches is the same on
both builds: 60 → 48 for Toaku, → 49 for Super Tahu, → 40 for Dreadnought. In VS Mode, after 3 s the player has 356 of
400 on both.

**The fight's buttons have not moved.** In Horde (each fighter) and in VS Mode, every fight button's rectangle on the
page is identical on both builds: 29 buttons, the same x, y, width and height.

### What the brief asked to be checked, and where

| The brief | Debug view (F6) | Unit tests | In the game |
|---|---|---|---|
| Climbing volumes | Faces: outline, a line every metre, the normal | `routes`, `climbing` | `po-wahi-wall`, `ko-wahi-wall`, `le-wahi-wall` |
| Ledge anchors | Yellow double line | `routes`, `climbing`, `clips` | `po-wahi-ledge`; every climb ends on its top's height |
| Mantle trajectories | The 2 s path, yellow | `clips` (the pull-up's root), `water` (the pull-out's depth) | Each climb's `mantle>ground` |
| Vaultable obstacles | The probe: ray, near and far tops, landing; green or red | `probes`, `moves` | `po-wahi-vault` (as run before 0.62.0; since then each box has the move for its shape, and the 3.2 m one is pulled up onto by whoever reaches it) | VAULT: over the 1.4 m box; the 0.8 m box jumped; the 3.2 m one refused | Water volumes | Blue marks within 9 m | `water` | `ga-koro-swim` |
| Diving entry points and trajectories | The dive's edge and entry point; the blue path | `probes`, `water` | `ga-koro-dive` |
| Character colliders | The circles at his feet and head | `routes` (a block is solid), `water` (never inside a post) | (the collision view, F4) |
| Ground normals and slope angles | The normal, green or red; the slope in degrees | `probes`, `moves` | `ko-wahi-slope` |
| Landing velocities | The predicted landing; the last impact | `locomotion` | `ko-wahi-wall:off` |
| Hazards | Orange marks; the heat | `lava` | `ta-wahi-lava`, `ta-koro-moat`, `ta-koro-bridge` |
| Traversal and animation states | The mode; the clip with its time and weight | Every test reads the mode sequence; `clips` | Every check prints the modes |
| HUD states | Which HUD and why | `mode-switch` | `hud-exploring`, `hud-fight`, `hud-back` |
| Contextual button availability | What CLIMB and VAULT would do | `water`, `climbing`, `probes` | CLIMB lit before each wall, in the air, at the pad, under a ladder; VAULT refused at the tall box |
| The exploration buttons replace the fight's | | | `hud-exploring`, `island-then-horde` |
| Hidden buttons take no touch | | | `hud-hidden`, `hud-touch` |
| A switch resets no health, meter or cooldown | | `mode-switch` | `hud-fight`, `hud-back` |

The evidence pictures are `production/qa/evidence/334` to `340`, and the result logs are 341 to 343.

### What the checks found, all fixed

The fixes in the traversal's code each have a unit test that was run against the unfixed code and failed first.
The two HUD fixes in `main.js` are held by `hud-exploring` and `hud-fight`.

- **The hidden HUD set is now `inert` as well as hidden:** out of hit-testing and focus whatever its styling.
  `hud-exploring` reads the flags; `hud-hidden` and `hud-touch` touch where its buttons are.
- **The fight's HUD came up one frame late** when a fight started while he stood. It now comes up on the frame the
  traversal hands the body back to his own moves.
- **Put back on safe ground,** the controller still read the lava he had been taken out of until its next step. It now
  reads the ground under him at once.
- **Walked in under a leaning ladder** (Onu-Koro's mine), CLIMB went dark. It stays lit up to the wall the ladder
  rests on.
- **Ga-Koro, Dreadnought:** the plants a metre or two in from a pad's rim stopped CLIMB at the pad. The room checked
  on top is now half his radius (`topRoom`; it was 0.8 of it).
- **Ga-Koro, Dreadnought:** where a hut's post stood near the spot the pull-up left him, the ground pushed him back
  over the edge into the water. The spot must now fit his whole body (`endPush`), and if it does not he comes out
  beside it (`exitSide`).
- **Ta-Koro's moat, Dreadnought:** the moat is shallow for him, and its outer bank is too steep to climb. Pushing at it,
  he crept along it at a little over 0.2 m/s: just over the trapped rule's 0.3 m in 1.6 s, so he was never put back
  and burned with no way out (still in it after 11.7 s, 600 → 358 hp). Making under a quarter of the way the stick asks
  for now counts as trapped (`trapShare`): he is put back after 5.8 s at 500 hp.
- **Leaving a match with Super Tahu or Toaku in its first seconds** threw an error on the page: the space scene was
  freed while three.js was still compiling its shaders. It is now freed once that compile is done. This was there since
  0.18.0, in Horde and VS Mode, and nothing a player saw.

Five things in the checks themselves were corrected, not the game:
- The moat is 2.5 m deep, shallow for Dreadnought (deep is over 2.86 m for him), so he wades rather than being put back
  by the deep rule.
- The mossy wall's ledge is within Dreadnought's Jump To Hang reach, so he jumps to it rather than climbing the face.
- Each fighter's fight HUD has its own number of buttons: Super Tahu 5, Dreadnought 6, Toaku 9.
- **Dropped into Ta-Koro's moat straight from the previous check,** a fighter was put back at the last place he had
  stood safely before the teleport, as far off as Ga-Koro. A player cannot teleport, so the check now stands him on
  the moat's bank first, and requires the island to have noted that bank and to put him back on it. Run without that
  stand, the check fails: Toaku is put back 285.86 m from the bank.
- **The ladder checks pressed on for a fixed 4 s before their first picture.** On the 3.2 m mine ladder that read as
  "up in 4.10 s", padded by the wait, and both pictures showed him after he had walked on past its top into the
  mine's dark. The first picture is now taken halfway up, or as he pulls up, and the time is his own: 1.70 s for
  Toaku, 2.30 s for Super Tahu, 1.60 s for Dreadnought. The pictures also wait for the cut that hides a put-back to
  fade. It fades on the page's clock, not the game's stepped one.
