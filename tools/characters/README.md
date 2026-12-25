# Fighter models: rigging, clips and armour

The three playable fighters are the owner's models (TOAKU.glb, supertahu.glb, Dreadnought_1.glb), each rigged here
with a Mixamo-named skeleton. Each one plays the clips its previous model had, retargeted bone by bone. The raw
owner files stay out of the repository (`tools/.cache/owner/`, gitignored). Only the built runtime models are
published: `assets/models/{toaku,tahu,dreadnought}.glb`, plus their traversal libraries in
`assets/models/traversal/`.

| Fighter | Rig | Source units tall | Game height | Model scale |
|---|---|---|---|---|
| Toaku | `rig_toaku.py`: the previous Toaku's skeleton, scaled and moved onto the new body; bone-heat weights, sharpened; rigid claws | 0.977 | 3.6 m | 3.68 x |
| Super Tahu | `rig_scratch.py` + `tahu_scratch.json` (from scratch) | 0.982 | 3.0 m | 3.06 x |
| Dreadnought | `rig_scratch.py` + `dread_scratch.json` (from scratch; Tripo's finger bones kept as markers) | 0.9805 | 5.2 m | 5.30 x |

`CONFIG.<id>.sourceHeight` (src/js/config.js) holds the "source units tall" column. Anything in a fighter's config
written in *source units* changes when the model does. That covers bind-pose points (Toaku's `attach` block, his
energy arms' `anchors`), arm-IK palms, the pickup's cinematic spot, breathing lifts, and the greatsword's
`sizeFactor` (a multiple of the holder's model scale). Re-measure or rescale all of them when a model changes.

A new character starts with the automatic pipeline, `tools/autorig/README.md`: it finds the joints and the weights by
itself. The hand-made way below remains for what it cannot do.

## 1. Rig from scratch: `rig_scratch.py` (Blender 4.x)

    blender -b --python tools/characters/rig_scratch.py -- <model.glb> <out.glb> <out.blend> <options.json>

The script throws away every armature in the file and builds a Mixamo skeleton from the `joints` table. Joints are
in the Blender frame: front −Y, the character's left +X, and each Left joint is mirrored to make the Right one.
Weights are assigned **per part**, because the models are built from many separate pieces:

- Each vertex votes for the bone whose capsule (the bone segment minus the bone's `radius`) is nearest.
- The whole piece then goes rigid on the winning bone.
- Box `rules` on a piece's centroid override the vote. They can be `mirror`ed, and `minExt` limits a rule to
  pieces of at least that extent.

No piece is ever blended between two bones: a constant blend shears it.

Other options:

- `front`, `hand`: the head-front marker and the hand-bone length.
- `torsoX`: torso pieces within this |x| never go to the shoulders.
- `noVote`: bones no vertex votes for. The toes, for example, follow the foot rule.
- `extra`: helper bones with their own pivot that copy a bone's direction and roll. The pauldrons use this, hinged
  at the pad's inner-top edge and parented to the Shoulder.
- `keep`: a regex. Matching bones from the file's own armature are kept as unweighted markers. Dreadnought's
  fingers are kept this way: the greatsword socket reads finger curl on the `SwordHeavy` clip
  (`src/js/weapons.js fitFist`).

The script prints `PARTS`, `SPLIT` (pieces whose vote was under 60 %), `EXTRA` and `KEPT`. Check `SPLIT` before
going on.

### Dreadnought's big horns: `horns.mjs`

The two big inner horns stand in sockets on his shoulders, but the box rule hung them on the chest, so they were left in
the air when a shoulder moved (up to 0.79 m over his 62 clips). `horns.mjs` gives each a bone of its own under the
pauldron, its pivot in the middle of the horn's base. `armourFollow.js` keeps its direction with the chest (`as: 'Spine2'`).
Measured after: never further from the socket than the model itself has it (0.05 m), never in his head. Run it once:

    node tools/characters/horns.mjs <dreadnought.glb> <out.glb>

### Dreadnought's shoulders and back, Super Tahu's shoulders and limbs: `seams.mjs`

His skin is cut into rigid parts, one bone each, so his back opened when he leaned and his arms came loose at the shoulder
when he lifted them. `seams.mjs` lets the parts that meet along the spine and the shoulders share their seam, and puts a
short ribbed sleeve in each shoulder where the model has nothing (180 triangles a side, hidden while the arm hangs). Hands,
knees, head and horns stay rigid. Run it once, after `horns.mjs`:

    node tools/characters/seams.mjs <dreadnought.glb|tahu.glb> <out.glb>
    node tools/characters/seams.mjs <dreadnought.glb> <out.glb> --limbs   # 0.62.5: hips, knees, ankles, elbows, wrists, neck

Super Tahu (0.62.1) shares his elbows, hips, knees, wrists and neck as well: his plates cross those joints and came apart
there, and his shoulders showed gaps front and back. His mask stays whole. Run it once, on the model as it was before.

### Toaku's fingers: `fingers.mjs`

`rig_toaku.py` leaves both hands whole on the wrist bone. `fingers.mjs` puts the finger bones into his three fingers and
thumb, hangs each piece on its own bone, and replaces the clips' finger turns (made for the old, thinner hand) with three
poses of his own: `fist`, `grip` and `rest` (`POSES`, degrees a joint). Run it once, after the clips are in:

    node tools/characters/fingers.mjs <toaku.glb> <out.glb> <traversal/toaku.glb> <traversal out.glb>

Run and the punches and kicks are fists throughout; the other fight clips close the hand by as much as the old clip did.

## 2. Clips: retarget, then the post-passes

The source is always the **previous** model of the same fighter, never a second-generation retarget.

    node tools/retarget-clip.mjs <previous.glb> <new-rig.glb> <out/clip.glb> <ClipName> --align-limbs

Then rewrite the clips in place with `follow.mjs`. Run each flag on its own: running `--damp` twice compounds it.

    node tools/characters/follow.mjs <clips>/*.glb --damp Neck:0.4,Head:0.4                       # Tahu only
    node tools/characters/follow.mjs <clips>/*.glb --twistOnly LeftHand,RightHand                  # Tahu only
    node tools/characters/follow.mjs <clips>/*.glb --follow LeftPauldron=LeftArm:0.3,RightPauldron=RightArm:0.3

- `--damp`: Tahu's head sat on a short neck and sank into his chest at the source's full pitch.
- `--twistOnly`: keeps the hands in line with the wrist.
- `--follow`: the pads take 30 % of the arm's swing, with no twist. Tahu and Dreadnought both get this.

For Dreadnought's two-handed greatsword clips, put the off hand back on the handle:

    node tools/characters/regrip.mjs <previous.glb> 1.89 0.9805 <clips>/GS_*.glb

Then build, at 1024 px textures:

    node tools/build-character.mjs <built.glb> --size 1024 <new-rig.glb> <clips>/*.glb

## 3. Armour at run time

`src/js/armourFollow.js` drives the same pauldron rule every frame, from `CONFIG.<id>.follow`. This covers the
clips the post-pass never sees: the shared traversal library and the live two-handed hold.

## 4. Traversal library

After a model or rig change, regenerate the bone map, then re-bake:

    node tools/traversal/map-bones.mjs <id> assets/models/<id>.glb <pack>/_reference.glb --write
    node tools/traversal/bake.mjs <id> --src <pack> --out assets/models/traversal/<id>.glb

The vault's box (`CONFIG.traversal.vault.box`) is in the pack's own units. Each library scales it by its leg
ratio, so it needs no change.

Then re-run `node tools/matanui/traversecheck.mjs`. It writes the survey with `--write`, but only when every
climb still passes for every fighter.
