# Toaku reborn: evidence (threejs/reborn, 2026-12-18)

These are side-by-side checks. In each pair the left image is 0.30.0's Toaku (release 2541464) and the right image is
the new Toaku. Both builds got the same scripted inputs and the same frames, rendered headless with SwiftShader at
960×540.

| Sheet | What it shows |
|---|---|
| `01-turnaround.jpg` | Front, back, left and right in the desert arena |
| `02-mask-back-overflow.jpg` | Mask close-up, back (turbine, nozzles), ENERGY OVERFLOW aura |
| `03-stance-run-combat.jpg` | Fight stance, run, three-hit combo, flying kick (damage numbers in frame) |
| `04-grab-dodge-mgi-jump.jpg` | Grab, dodge roll, MACHINEGUN IMPACT, jump |
| `05-super-galaxy-sidorak.jpg` | SUPER GALAXY MGI on Sidorak: arms emerge, barrage (mask, front), final explosion |
| `06-lod-distances.jpg` | Camera at 6, 20, 35 and 60 m (LOD0 up to 20 m, LOD1 beyond) |
| `07-climb-hang-mantle-vault.jpg` | Po-Wahi test wall: climbing, ledge hang, pulled up on top, vault |

## Results on the final build

- **Unit tests:** `npm test`, 1,048 pass and 0 fail.
- **Moves, desert horde:** both builds play every move against one Tahnok, with the same results:

  | Move | Damage | Distance |
  |---|---|---|
  | Punch | 12 | |
  | Three-hit combo | 39 | |
  | Kick | 32 | 4.113 m |
  | Grab | 51 | |
  | MACHINEGUN IMPACT | 255 | 4.275 m |
  | Run | | 6.893 m |
  | Dodge | | 6.823 m |

- **Sidorak, SUPER GALAXY MGI:** HP is the same at all 20 checkpoints. It goes 1400 → 1269 at the mask shot, 912 at
  the explosion and 454 at the pose, and the boss is defeated. Both builds score 5000.
- **VS Galaxy:** the logs of the two builds are identical. In PvCPU against Dreadnought his HP goes 600 → 379 → 117 →
  1, then KO and victory. In CPU vs CPU the CPU's Toaku fires it after 1.38 s.
- **Integration specs**, compared with the 0.30.0 baseline:

  | Spec | New Toaku | 0.30.0 | Notes |
  |---|---|---|---|
  | `traversal/locations` | 41/41 | 41/41 | |
  | `traversal/other-modes` | 6/6 | 6/6 | |
  | `world/collision` | 5/6 | 5/6 | Same failure: Le-Koro mesh edges |
  | `world/popin` | 0/13 | 0/13 | Same failures: world streaming |

  The collision and pop-in failures were already in 0.30.0 and have nothing to do with the character.
- **Textures:** the ASTC maps are what the GPU samples where it offers ASTC (`isCompressedTexture`: 2048 px colour
  with 12 levels, 1024 px normal with 11). Where ASTC is hidden, the model's WebP maps are used. Both paths were run.
- **Triangles in the main pass, desert fight:**

  | Moment | New Toaku | 0.30.0 |
  |---|---|---|
  | Fight | about 70 K | 51 K |
  | ENERGY OVERFLOW | about 80 K | 56 K |
  | Galaxy barrage | 96 K | 68 K |

  The shadow pass draws 29.1 K triangles, against 10.2 K.

No phone was measured. Frame rate on Android is unknown until the owner runs the build on a device.
