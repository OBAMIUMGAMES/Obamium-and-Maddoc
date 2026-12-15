# The traversal pack: source animations

`animations.zip` is the source of every traversal clip the fighters play in Mata Nui: Mixamo motion capture on the
Y Bot, 60 fps, 22 animations plus the Y Bot character file. The zip stays out of the repository and the APK, like the
Great Sword Pack before it (`*.zip` is git-ignored). Put the uploaded file here under that name to re-run the
pipeline.

- sha256 `23309510c826b41268dab72a25e3596672fc4b1e95b9fd24e754d1ca38d0ee7e`, 5,271,032 bytes
- Animations: Ascending Stairs, Braced Hang Drop, Braced Hang Shimmy, Braced Hang To Crouch, Breathing Idle,
  Climbing Down Wall, Climbing Up Wall, Descending Stairs, Falling, Falling Idle, Falling To Landing, Falling To
  Roll, Fast Run, Hard Landing, Idle To Braced Hang, Jump, Jumping, Run To Dive, Running Slide, Swimming, Treading
  Water, Walking.
- Reference skeleton: `Y Bot.fbx`. Its meshes are dropped and only its bind-pose skeleton is kept.

The game never loads these files. It plays the baked clips in `assets/models/traversal/<fighter>.glb`, which hold
the fighter's own bone tracks and the clips' metadata. They carry no mesh, skin or texture.

## The pipeline

Run these from the repository root (Blender 4.0, Node 20). Extract the archive into an empty folder of its own: it is
untrusted data.

```sh
mkdir -p /tmp/trav/fbx && unzip -q assets/source/traversal/animations.zip -d /tmp/trav/fbx
# 1. FBX -> one GLB per clip (armature + action at 60 fps); Y Bot -> _reference.glb (skeleton only)
blender -b --factory-startup -P tools/traversal/convert.py -- /tmp/trav/fbx /tmp/trav/glb
# 2. once per new character: its bone map (tools/traversal/bonemaps/<id>.json), checked by name
node tools/traversal/map-bones.mjs <id> assets/models/<id>.glb /tmp/trav/glb/_reference.glb --write
# 3. retarget + align + bake every clip of tools/traversal/catalogue.mjs into the runtime asset
node tools/traversal/bake.mjs <id> --src /tmp/trav/glb --out assets/models/traversal/<id>.glb \
  [--sheets <dir>] [--report <file.json>]
```

`--sheets` writes a contact sheet per clip: the fighter's own mesh as the runtime plays the clip, with the wall,
ledge, box or water it was captured against. `--report` writes each clip's metadata and alignment checks.

docs/TRAVERSAL_SYSTEM.md describes the bone-map method, the catalogue (which clips were retargeted as they are and
which were adapted), the runtime and how to add a character.
