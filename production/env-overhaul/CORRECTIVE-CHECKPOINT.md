# Mata Nui corrective integration pass: progress checkpoint

The persistent record of the owner's "MATA NUI OVERHAUL - CORRECTIVE INTEGRATION PASS" (12 sections, with six phone
screenshots of the problems), committed at milestones so that work resumes from here after a context or usage limit.
It corrects the overhaul recorded in `CHECKPOINT.md` (0.26.4); it is not a new overhaul. Build target: **0.27.0,
versionCode 35**.

## Baseline

- **Baseline commit: `651fd76`** (0.26.4, versionCode 34; web build `dist-264`, byte for byte the APK's).
- "Before" pictures come from `dist-264`, "after" from the corrected build, with the same fixed cameras
  (`tools/matanui/envshots.cjs`, plus the corrective pass's named cameras for the spec's section 12 list).

## What the screenshots and the code showed (the causes)

| Complaint | Cause in the code |
|---|---|
| Rocks with hollow backs | `scan_rocks.py` cuts sections of open photogrammetry shells: no back, no bottom; 06_scatter only turns the face downhill |
| Rocks badly set into steep ground | single props seated at the lowest ground under them; no formations, no burial of backs |
| Low-poly snowy trees in Ko-Wahi | `conifer_a/b` are the old ko-kit cones (06_scatter MODELS, layer 'conifer') |
| Rectangular climbing blocks, smeared textures | the climb network is `routes.json` box modules (`routes.js solidify`, drawn by `sites.js`); vaults are boxes too |
| Oversized collision | prop solids are 2D convex outlines extruded straight up in height tiers (`propsData propObstacles`): nobody stands or lands on a rock; the outline is the widest of the tier |
| Flat, repetitive distant terrain | `terrainMaterial.js`: one scale per layer, no macro variation, no distance treatment |
| Short trees, low canopy in Le-Wahi | isle trees 4.5-18.8 m with crowns low on the trunk; understory over the paths |

## Design decisions

1. **Rocks, logs and stumps are ground, not walls** (FIX 2). Each rock-like model gets a height grid of its top
   surface (baked from the kit's own mesh, in the model's frame). `ground.js` keeps these as MOUNDS: the open ground is
   the higher of the terrain and the mounds, so standing, landing, the step-up wall, the slope rules and the camera all
   follow the drawn form. Collision outlines stay for trunks, structures and plants.
2. **Climbing is a property of the surface** (FIX 3). Any steep natural surface (terrain or rock, slope over
   `climb.surface.min`) can be climbed by following it: the body is set on the surface, faces into it, and at its lip
   hangs and mantles where the top is standable. Not climbable: structures, trunks, ice walls flagged in data, lava's
   banks, surfaces too short to be worth it, overhangs. Walking into a wall still never climbs it (CLIMB is the
   contextual button).
3. **Vaulting reads the world** (FIX 4): the vault probe samples the ground's own profile (terrain, mounds, decks,
   obstacles with tops) ahead of the body; thresholds stay character-relative (`vaultMax`, `leapMax` x height).
4. **No visible cubes in play** (FIX 1): the route network's box modules and vault boxes are no longer registered or
   drawn in normal play (the test courses stay behind `testCourses`).
5. **Rock integration** (FIX 5): cliff and shelf sections are capped (no open backs or bottoms) and placed as
   formations embedded in the slope.
6. **Ko-Wahi** (FIX 6): snow-dusted firs at full height replace the cones. **Le-Wahi** (FIX 7): tall trunks and high
   crowns, clear corridors over the paths, a dithered fade of leaves between the camera and the player.
7. **Terrain** (FIX 8): anti-tiling, macro variation, height-aware blends and a distance treatment, within the mobile
   shader budget.

## Stages

| # | Stage | Status | Notes |
|---|---|---|---|
| 0 | Checkpoint, code map | done | this file |
| 1 | Remove placeholder climb modules and vault cubes | pending | |
| 2 | Shaped, standable collision (mounds) | done (in-game check with stage 9) | 144a8c8; a body at a rock's edge no longer slides off it (`moundEdge`, with stage 3) |
| 3 | Surface climbing | done (in-game check with stage 9) | `src/js/traversal/surface.js`, `climbing.js`; `tests/unit/traversal/surface.test.mjs` |
| 4 | Systemic vaulting | pending | |
| 5 | Rock integration (caps, formations) | pending | |
| 6 | Ko-Wahi conifers | pending | |
| 7 | Le-Wahi rainforest, camera-aware foliage | pending | |
| 8 | Terrain materials | pending | |
| 9 | Validation, before/after, report, APK 0.27.0 | pending | |

## How to resume

1. Read this file, then `production/session-state/active.md` if it exists.
2. `git log --oneline 651fd76..HEAD` shows what the pass has committed.
3. Continue at the first stage not marked done.
