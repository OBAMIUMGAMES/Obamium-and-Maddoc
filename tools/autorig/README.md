# Automatic character rigging

Gives an unrigged character a Mixamo-named skeleton and weights, so that every clip we have plays on it. A development
tool: nothing here is imported by the game, and nothing it writes goes into `assets/models/` by itself.

The skeleton and the first weights come from **SkinTokens** (VAST-AI-Research, MIT licence). Our own steps then name the
bones, keep armour hard and put the rig on the original model.

| Step | Tool | What it does |
|---|---|---|
| 1 | `strip.mjs` | The model's bare mesh at rest: no bones, clips, textures or names |
| 2 | `skintokens_local.py` | Skeleton and weights, on this machine's CPU: free, no account |
| 2, or | `skintokens.py` | The same from the hosted application (see "The hosted application") |
| 3 | `correct.py` (Blender 4) | Names the joints, evens left and right, keeps armour rigid; reports what it was unsure of |
| 4 | `fit.mjs` | Puts the rig on the ORIGINAL model: mesh, texture coordinates, materials and pictures stay |
| 5 | `tools/retarget-clip.mjs`, `tools/characters/regrip.mjs` | Clips; the off hand back on a two-handed weapon |
| or | `borrow.mjs` | Mends one part of a rig that otherwise works: only the named bones' pieces change |
| 6 | `check.py` (Blender 4) | Bends every joint and plays the clips: numbers and pictures, beside another rig if wanted |

## Rules

- **Work on a copy**, in a scratch folder. Never write over a working rig or its clips. `strip.mjs` and `fit.mjs` refuse
  to write onto their input, and `fit.mjs` refuses `assets/models/`. Copying a finished model there is a separate step,
  after the owner has seen it.
- **No paid GPU time without the owner's approval.** `skintokens.py` refuses an account that could be charged unless
  `--allow-paid` is given. Never print or commit a token.
- Do not commit SkinTokens' code, its weights, raw Mixamo files or the owner's raw models. The repository is public.
- The numbers are observations. Look at the pictures before calling a rig good.

## Run it

```bash
W=<scratch folder>; S=<folder outside the repository, about 3 GB free>
tools/autorig/setup_local.sh $S                    # once per machine: code, weights (checksums verified), environment

cp assets/models/dreadnought.glb $W/copy.glb
node tools/autorig/strip.mjs $W/copy.glb $W/unrigged.glb --plain $W/now.glb     # now.glb: the present rig, for step 6
$S/env/bin/python tools/autorig/skintokens_local.py $W/unrigged.glb $W/raw.glb --home $S/space
blender -b --factory-startup -P tools/autorig/correct.py -- $W/unrigged.glb $W/raw.glb $W/rig.json --options tools/autorig/characters/dreadnought.json
node tools/autorig/fit.mjs $W/copy.glb $W/rig.json $W/fit.glb

# clips: from the previous model, one file a clip ...
node tools/retarget-clip.mjs $W/copy.glb $W/fit.glb $W/clip_GS_Slam.glb GS_Slam --align-limbs
node tools/characters/regrip.mjs $W/copy.glb 0.9805 0.9805 $W/clip_GS_Slam.glb  # two-handed weapons only
# ... or from Mixamo (FBX "without skin"; convert.py takes a folder of them)
blender -b --factory-startup -P tools/traversal/convert.py -- <fbx folder> $W/mixamo
node tools/retarget-clip.mjs $W/mixamo/Jumping.glb $W/fit.glb $W/clip_Jumping.glb --align

node tools/build-character.mjs $W/built.glb --size 1024 $W/fit.glb $W/clip_*.glb
node tools/autorig/strip.mjs $W/built.glb $W/x.glb --plain $W/new.glb
blender -b --factory-startup -P tools/autorig/check.py -- $W/new.glb --against $W/now.glb --clips all --shots $W/shots --report $W/report.json
```

`--align-limbs` is for clips of our own models (same A-pose). `--align` is for Mixamo's T-pose. Mixamo clips that ship
as traversal moves go through `tools/traversal/map-bones.mjs` and `bake.mjs`, which also seat feet and hands.

### Mending one part of a working rig

    node tools/autorig/borrow.mjs $W/copy.glb $W/rig.json $W/mended.glb Head

Pieces the new rig hangs on `Head` move to the model's own `Head`; skeleton, clips and other weights stay the same. This
mended Dreadnought's split head on a copy: in the game's model his crown, the back of his head and his tusks (1,162
vertices) hang on the chest, and the greatsword clips turn his head up to 95 degrees against it. When he drops his head
very low (`GS_Rest`), the tusk tips then reach into the chest.

## Settings of a character

`characters/<id>.json`, all optional; the list is at the top of `correct.py`. What usually needs a person:

- `joints`: a joint the model put in the wrong place, or one the owner wants elsewhere (Dreadnought's wide shoulders).
- `extra` and `rules`: armour that swings on its own (pauldrons, horns). The model only knows bodies.
- `bend`: parts whose pieces may bend, normally the two hands. Everything else is hard: each piece of the mesh goes
  whole onto one bone. A creature of skin or cloth takes `"rigid": false`.
- `report.unsure` in the output lists the pieces the rigger could not decide on. Check those first.

`LeftPauldron`/`LeftHorn` have run-time followers (`src/js/armourFollow.js`), so keep those names. A new model in the game
also needs the measures `tools/characters/README.md` lists (`sourceHeight`, palms, grips).

## What the test on Dreadnought showed (2026-12-23, on a copy)

19,744 vertices, 641 separate pieces. 41 joints came back, 39 of them named, and two doubled head tips folded away.
All pieces outside the hands stay rigid; the shape differs by less than 0.000001 of the height; the texture images are the
same bytes. Pictures: `production/qa/evidence/autorig/`.

"Gap" is how far apart points came that touch at rest, in hundredths of the height (lower is better):

| | Automatic: mean / widest | Rig in the game: mean / widest |
|---|---|---|
| Shoulder, arm out to the side | 6.0 / 15.5 | 6.2 / 15.5 |
| Elbow | 3.1 / 6.0 | 3.5 / 7.1 |
| Wrist | 1.6 / 2.3 | 1.3 / 2.0 |
| Hip | 6.0 / 8.6 | 9.7 / 18.7 |
| Knee | 5.9 / 10.9 | 9.3 / 17.4 |
| Ankle | 1.6 / 3.2 | 1.6 / 3.2 |
| Waist | 1.3 / 3.7 | 1.5 / 3.2 |
| Head turned | 3.0 / 4.3 | 3.8 / 5.0 |
| Clip: running | 2.8 / 12.9 | 3.9 / 20.9 |
| Clip: greatsword light attack | 3.7 / 15.3 | 4.2 / 15.3 |
| Clip: greatsword slam | 3.8 / 17.2 | 4.9 / 21.4 |
| Clip: two-handed overhead swing | 3.1 / 14.4 | 4.0 / 15.2 |
| Clip: punches | 2.6 / 12.1 | 3.2 / 14.3 |
| Clip: kick | 2.9 / 12.6 | 4.0 / 29.3 |

- Head: the crown turns with the face. In the present rig, some crown pieces hang on the chest and a hole opens.
- Hands: thumb, index and the remaining fingers together each have bones. Fingers modelled as one block move as one.
- Wrists open slightly more than in the present rig.
- `--cls vroid` gave a worse result here (chest weights on the hips). `articulation`, the default, is the one to use.
- Another `--seed` gives nearly the same rig: seed 1 put every joint within 1.3 hundredths of the height of seed 0's, and
  96% of the vertices on the same main bone.
- The game's armour followers (`armourFollow.js`) ran for neither rig here: pauldrons and horns behave better in play.

## Limits

**This machine.** SkinTokens asks for an NVIDIA GPU with 14 GB. There is none here, so `skintokens_local.py` answers its
GPU calls on the CPU. A model took 105 and 116 s on 4 idle cores, after 12 s of loading, with 3.6 GB of memory at the
peak. Run one at a time. Only Dreadnought has been tried.

**The hosted application** (`huggingface.co/spaces/VAST-AI/SkinTokens`, Gradio endpoint `/run_gradio`). Reachable, and
calling it needs no account. `python skintokens.py check` confirms the address and its inputs, and spends nothing. But one
model reserves 300 s of GPU or more (a trial was refused for 450 s), against a free daily allowance of 2 minutes without an
account and 5 minutes with a free one. So it cannot run without an account and may well be refused with a free one. PRO has
40 minutes but costs money. A refusal ends with exit code 3; do not retry it in a loop. Hugging Face also limits
requests per address (500 in 5 minutes), which cloud machines share. The tool keeps every result, so the same question is never paid for twice.
An actual rig has not been fetched this way yet: only the check and the refusal were seen.

**UniRig** (the same group's earlier model, MIT) is not wired in. Its authors rate SkinTokens clearly better, it needs a
CUDA GPU too (8 GB), and the public Spaces that host it were paused, broken, or on shared GPUs with the same allowance.
`correct.py` takes any GLB with one skinned mesh of the same shape, so a UniRig result can be used in step 3 unchanged.

**What stays manual.** The place of armour with its own hinge, a check of the unsure pieces, the grip of a new weapon, and
the owner's eye. A figure that is not a two-armed, two-legged humanoid is refused at step 3.
