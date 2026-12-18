# Ta-Koro and Toaku: asset and licence registry

Branch `threejs/reborn`, from 0.30.0 (2541464). Every file the new Toaku and the rebuilt Ta-Koro ship, what it was
made from and under what terms. The tools that make them run from this repository. Their caches are not shipped and
are git-ignored: `tools/envassets/cache/` holds the downloaded scans, and `tools/matanui/out/` holds the island
pipeline's working files.

## Shipped files

| File | Bytes | Made by | From | Licence |
|---|---:|---|---|---|
| `assets/models/toaku.glb` | 1,868,720 | the Toaku build (commit 03d36a3) | `Toaku_1.glb`, supplied by the owner | the owner's asset |
| `assets/world/kits/koro_ta.glb` | 2,543,784 | `tools/matanui/kits/kit_koro_ta.py` (Blender, scripted) | procedural geometry only: no scanned meshes | project's own |
| `assets/world/kits/koro_ta_rock.glb` | 179,136 | the same script (the chute beds, crags, falls and pools) | procedural geometry only | project's own |
| `assets/world/kits/koro_ta_tex.webp` | 238,522 | `tools/matanui/kits/tex_koro_ta.py` | the five scans below, each 1K halved to 512 px | CC0 1.0 |
| `assets/world/kits/koro_ta_tex.json` | 1,070 | the same script | layer names, sources, metres a repeat, mean colours | n/a |
| `assets/world/matanui/gpu/koroTa.ktx2` | 792,592 | `tools/matanui/10_compress.mjs` | `koro_ta_tex.webp`, ASTC 6x6 sRGB, 10 mip levels | CC0 1.0 (derived) |

`koroTa.ktx2` takes 0.76 MB of GPU memory with all its mip levels. Decoded as RGBA8 it would take 6.67 MB. Its PSNR
against the strip is 42.1 dB mean and 35.2 dB worst.

## Scans used (Ta-Koro's own materials)

Each scan is the 1K colour map. The SHA-256 prefix is of the cached JPEG, so a rebuild from another download can be
checked against it.

| Layer | Source | Page | Licence | Metres a repeat | SHA-256 (first 16) |
|---|---|---|---|---:|---|
| masonry | Poly Haven `volcanic_rock_tiles` | polyhaven.com/a/volcanic_rock_tiles | CC0 1.0 | 3.0 | `fc0de61673330dd5` |
| slab | Poly Haven `rock_tile_floor` | polyhaven.com/a/rock_tile_floor | CC0 1.0 | 2.6 | `2401d2b47d180858` |
| cliff | Poly Haven `dark_rock_02` | polyhaven.com/a/dark_rock_02 | CC0 1.0 | 4.5 | `09cf66947bfe49fa` |
| paving | Poly Haven `volcanic_herringbone_01` | polyhaven.com/a/volcanic_herringbone_01 | CC0 1.0 | 2.8 | `1808e385be9a806a` |
| lava | ambientCG `Lava004` | ambientcg.com/view?id=Lava004 | CC0 1.0 | 7.0 | `ed619f8b336fb3c4` (zip `fee9256b…dd67c28`) |

The "metres a repeat" figures are this project's reading of each scan; neither source states a real-world size. They
are sized against Toaku (3.6 m) and Dreadnought (5 m): one course of rubble is about 0.45 m.

Licences:

- Poly Haven: "All assets on Poly Haven are licensed as CC0" (polyhaven.com/license).
- ambientCG: "All assets are provided under the Creative Commons CC0 1.0 Universal License" (ambientcg.com/license).

CC0 requires no attribution. The sources are recorded here so they can be traced.

## Ground materials Ta-Koro falls back on (already in the game since 0.26 – 0.29)

| Ground layer | Source | Licence | Used for |
|---|---|---|---|
| `basalt` | Poly Haven `dark_rock` | CC0 1.0 | stone/slab/cliff fallback where the strip is not loaded |
| `ash` | Poly Haven `burned_ground_01` | CC0 1.0 | paving fallback |
| `crust_cracked` | Poly Haven `mud_cracked_dry_03` | CC0 1.0 | the lava gorge's ground (terrain) |

These are recorded in `tools/envassets/manifest.json` and have no new files.

## What is not shipped

- The Blender scripts' outputs other than the GLBs: previews in `tools/matanui/out/`, which is git-ignored.
- The source scans themselves, kept in `tools/envassets/cache/`, which is git-ignored.
- No Mixamo, Sketchfab or other account-gated asset is used by Ta-Koro.
- The Toaku clips are the ones already in the repository at 0.30.0, retargeted to the new skeleton (TK-B, 03d36a3).
