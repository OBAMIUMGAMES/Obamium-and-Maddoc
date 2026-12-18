# Toaku: source model and the character pipeline

The game never loads these files. It plays `assets/models/toaku.glb` (mesh levels, skin, clips, WebP maps) with the ASTC
copies of its maps in `assets/models/toaku-gpu/`. All of those are made from the files here by `tools/toaku/`.

| File | What it is | Provenance | Licence / terms |
|---|---|---|---|
| `toaku-1.glb` | The current Toaku. 42,074 triangles, 54-joint Mixamo-named skeleton, 4K colour (JPEG) and normal (PNG) maps, no animations | The owner supplied it as `Toaku_1.glb` on 2026-12-17. The glTF generator field says `Tripo` | Owner-supplied project art, used on the owner's instruction. The owner holds the Tripo account and its output terms |
| `toaku-0.30.0.glb` | The runtime model of 0.30.0, identical to that release's `assets/models/toaku.glb` (same git blob) | Earlier owner-supplied Toaku plus this repository's own clip work | As 0.30.0. It is the **clip source**: every combat clip is retargeted from it |

- `toaku-1.glb`: sha256 `16f6bd224555f5784a6ede19b006157f24e567179d08e06960ee7563ac9551e7`, 22,254,592 bytes.
- `toaku-0.30.0.glb`: sha256 `4759c2039e19a747621c09c83eaf86eaa23c7f84951f4afae7de66d2f76b293b`.

The traversal clips (`assets/models/traversal/toaku.glb`) come from the Mixamo pack in `assets/source/traversal/`. That
pack stays out of the repository; see its README.

## The pipeline (Node 20, from the repository root)

```sh
# 1. rig: the export put in the game's frame and units (1.70 source units tall, facing +Z), the end bones the game reads
node tools/toaku/rig.mjs --src assets/source/toaku/toaku-1.glb --out build/toaku/toaku-rig.glb
# 2. runtime model: three mesh levels (mask and hands locked in LOD0), every 0.30.0 clip retargeted with its timing and
#    ground travel kept, WebP maps (the fallback where the GPU has no ASTC), meshopt
node tools/toaku/build.mjs --rig build/toaku/toaku-rig.glb --clips assets/source/toaku/toaku-0.30.0.glb \
  --out assets/models/toaku.glb --lod 24000,10000,3000 --color 2048 --normal 1024
# 3. GPU textures: colour 2048 px ASTC 8x8 sRGB, normal 1024 px ASTC 6x6 linear, full mip chains, KTX 2.0 (needs astcenc)
node tools/toaku/gpu.mjs --rig build/toaku/toaku-rig.glb --out assets/models/toaku-gpu
# 4. the Super Galaxy energy arms baked from the new arms (LOD1), and the traversal clips re-baked on the new skeleton
node tools/energyarms/bake.mjs
node tools/traversal/bake.mjs toaku --src /tmp/trav/glb --out assets/models/traversal/toaku.glb
```

`build/` is git-ignored: the rig is a development file with the full mesh and the 4K maps.
