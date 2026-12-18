# Mata Nui — world scale and traversal rules for the stylized overhaul

Measured figures come from `MATA_NUI_WORLD_SCALE.md` (§3–§5, the measured probes [M]). This file adds the rules that the
stylized assets must meet so that the overhaul changes the look and never the traversal. Task: STZ-1.

## 1. Fixed: what the overhaul may not change

| Item | Value | Source |
|---|---|---|
| Land bounds | x −1,185 … 1,221 m, z −2,076 … 2,232 m | WORLD_SCALE §3 |
| Land area | 4.99 km² | WORLD_SCALE §3 |
| Mount Ihu summit | 642.4 m at (−270, −102) | WORLD_SCALE §3 |
| Coastline, heightfield, sea level 0 | unchanged (`tools/matanui/00_coast`, `01_terrain` are not re-run) | — |
| Landmark and village positions | unchanged (`layout.py`) | — |
| Routes, climbs, vaults | re-surveyed after every scatter: 56 climbs, 31 vaults, all pass (2026-12-18) | `tools/matanui/traversecheck.mjs` |

## 2. Reference bodies

| | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|
| Height | 3.6 m | — | 5.2 m |
| Collision radius | 0.9 m | — | — |
| Running jump apex | 2.045 m | 1.956 m | 1.467 m |
| Double jump apex | **4.744 m** | — | — |
| Catch height (hands reach a ledge) | **4.522 m** | 3.506 m | 6.01 m |
| Jump-to-hang ledge | 5.879 m | 4.558 m | 7.813 m |
| Step up without a jump | 0.6 m | 0.6 m | 0.6 m |

(Super Tahu's height and radius and Dreadnought's radius are not stated in §3 of `MATA_NUI_WORLD_SCALE.md`; see its
table at line 148.)

## 3. Clearance rules for stylized assets

| Rule | Value | Checked by |
|---|---|---|
| Rainforest crown base | ≥ 9 m (rain_a 9.0, rain_b 8.5 + 1.4 margin, rain_c 9.6) so Dreadnought (5.2 m) walks under | props test 788 |
| Tree trunks are colliders | trunk radius from `out-flora.json` `trunkRadius`; no collider on plants, ferns, grass | 06_scatter, props tests |
| Shrubs | below the 0.6 m step are walked through; above it they are soft (no collider) | 06_scatter |
| Rocks (STZ-2) | a standable height-grid top (FIX 2); never a sheer wall that blocks a surveyed route | traversecheck |
| Leaf cards at head height | none on a route: crowns start above 5.2 m wherever a route passes | props test 788 (rain), route survey |
| Underground (ONU) | tunnel clear height ≥ 7.5 m (Dreadnought 5.2 m plus the jump apex) and width ≥ 6 m; no wooden mine supports, no minecart tracks | ONU-2 (planned) |

## 4. How a change is re-proved

1. `python3 -B tools/matanui/06_scatter.py`, then `04_check`, `07_travel`, `08_chart`, `03_export`.
2. `node tools/matanui/traversecheck.mjs --write`: every climb and vault is re-tested for all three fighters, and the
   survey hash in `env-overhaul/ROUTES.md` is updated. Test 410 fails until this has run.
3. `npm test`: 1052 tests, all must pass.
