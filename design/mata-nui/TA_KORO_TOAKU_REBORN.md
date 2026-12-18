# TA-KORO & TOAKU REBORN: release report (0.32.0, versionCode 43)

Branch `threejs/reborn`. Build: `builds/toaku-desert-brawl.apk`, 0.32.0, versionCode 43.

**Status: waiting for the owner.** Two approvals are needed:

- **Art approval** of the new Toaku and the new Ta-Koro.
- **Physical-device approval.** No phone or tablet was measured. Every number below comes from headless desktop
  Chromium with SwiftShader, a software renderer. Those numbers compare builds with each other; they are not a frame
  rate on Android. **Whether this build holds 30 FPS on Android is unknown** until it is measured on a device.

| Commit | What |
|---|---|
| `2541464` | Baseline: release 0.30.0 (versionCode 40), restored as the base of `threejs/reborn` |
| `03d36a3` | The new Toaku (`Toaku_1.glb`), gameplay unchanged |
| `2a39657` | Ta-Koro rebuilt as a basalt fortress |
| this release | Version 0.32.0, the A/B and APK evidence, this report, the APK |

Each step is its own commit and can be reverted alone. The four-way A/B below built "new village, old Toaku" by
reverting `03d36a3`'s changes on top of `2a39657`; this shows the two commits are independent.

## 1. Baseline (0.30.0)

- **Commit:** `threejs/reborn` starts at `2541464`, the 0.30.0 release.
- **APK:** 50,285,407 B, signed with the owner's key (certificate SHA-256 `cbb7057b…`).
- **Its web build** (`dist` of 2541464) is variant A of the A/B and the "before" of every comparison sheet.
- **Version code:** 0.30.0 is versionCode 40, but the 0.31.x line on the other branches went to versionCode 42.
  0.32.0 is therefore versionCode 43, so it installs over any of them as an update. It is signed with the same
  certificate.

## 2. Toaku (commit 03d36a3)

The owner's `Toaku_1.glb` replaces 0.30.0's Toaku. Full record: `GAME.md` (TOAKU REBORN), `assets/source/toaku/README.md`,
evidence `production/qa/evidence/toaku-reborn/`.

**Model:**
- LODs: LOD0 23,996 triangles (mask and hands kept whole), LOD1 9,994, LOD2 2,974.
- One material, so one draw call.
- Maps are ASTC on the GPU: colour 2048 px, normal 1024 px. They take 1.9 MB of texture memory where ASTC is
  supported; elsewhere the WebP fallback is used.

**Rig and clips:**
- Every clip of 0.30.0 is retargeted with its name and timing kept.
- Root-motion moves keep their distances.
- Attachments, energy arms and traversal clips are recalibrated to the new body.

**Gameplay is unchanged.** Height (3.6 m), collision, hit- and hurtboxes, reach, camera and jumps are the same config
values as before. Measured against 0.30.0 with the same inputs:
- every damage value and distance is equal;
- Sidorak's HP during SUPER GALAXY MGI matches at all 20 checkpoints;
- the VS logs are identical;
- the traversal specs pass 41/41 and 6/6.

## 3. Ta-Koro (commit 2a39657)

Design record: `design/levels/ta-koro.md`; spec `production/levels/ta-koro/layout.md`; assets and licences
`production/levels/ta-koro/asset-registry.md`; evidence `production/qa/evidence/ta-koro-reborn/`.

**What was built:**
- A basalt fortress on its own rock in the Lake of Fire.
- A five-arch bridge with a 10 m deck from a shore bridgehead.
- An oval curtain wall with a walk at y 22, merlons and arrow slits, 8 watchtowers, 2 gate bastions and a gatehouse.
- Three stepped wards (y 14 / 17 / 20.5) and Vakama's sanctum on a podium at y 23.
- 18 closed dwellings, 34 braziers, plain banners in three colours, and an arena.
- Five lavafalls, each with a chute, sheet, pool and embers.
- No spikes and nothing floating.

**How it was made:**
- A Blender-scripted modular kit with three LODs. Only GLBs and one ASTC strip ship; the Blender sources and scans
  stay out of the APK.
- All materials are CC0: Poly Haven volcanic_rock_tiles, rock_tile_floor, dark_rock_02 and
  volcanic_herringbone_01; ambientCG Lava004.

**Scale and gameplay:**
- Five bodies (villager, Bohrok, Super Tahu, Toaku and Dreadnought) walk the critical path (238 m), the rampart
  circuit (540 m) and all 12 stairs.
- No movement value was changed to fit the architecture.
- The Lake of Fire burns through the existing lava hazard.

**Village budget (brief vs measured):**

| | Budget | Measured |
|---|---|---|
| LOD0 triangles | ~45,000 | 19,045 (LOD1 11,369, LOD2 6,957) |
| Draw groups | ~24 | 7 materials |
| New GPU texture memory | ~6 MB | 0.76 MB |

Whole frames at the 26 evidence cameras range over:

| Metric | Range | Over budget |
|---|---|---|
| Draw calls | 73–223 | One camera over 200: a dense street with both fighters in view |
| Triangles | 121 K–445 K | Close shots facing the mountains exceed ~300 K |
| Shadow triangles | 3 K–70 K | None; all under 80 K |

The over-budget frames come from the island around the village; the village's own triangles went down (section 4).
Under the brief, these exceptions need the owner's approval and a phone measurement.

The level LOD sheet is `production/qa/evidence/ta-koro-reborn/lod-sheet-kit.jpg`. The village switches LOD at 220,
560 and 2,500 m.

## 4. Four-way A/B

`node tools/matanui/perfscenes.cjs --dist=<build> --only=ta-wahi-beach-start,ta-koro-bridge,ta-koro-court` was run on
four builds, with the same cameras, at 1170 × 540 (`production/qa/evidence/ta-koro-reborn/perf-four-way.txt`):

| | Village | Toaku | Build |
|---|---|---|---|
| A | old | old | 0.30.0 (`2541464`) |
| B | old | new | `03d36a3` |
| C | new | old | `2a39657` with `03d36a3`'s changes reverted |
| D | new | new | 0.32.0 |

Main-pass triangles / draw calls / shader programs:

| Scene | A | B | C | D |
|---|---|---|---|---|
| Ta-Wahi beach start | 453,458 / 215 / 91 | 472,309 / 215 / 93 | 444,089 / 220 / 92 | 462,940 / 220 / 94 |
| Ta-Koro bridge | 308,390 / 145 / 91 | 327,241 / 145 / 93 | 299,401 / 152 / 92 | 318,252 / 152 / 94 |
| Ta-Koro court | 172,075 / 98 / 91 | 190,926 / 98 / 93 | 163,022 / 105 / 92 | 181,873 / 105 / 94 |

What each change costs (from these runs):

**The new Toaku (B − A):**
- +18,851 triangles in every scene (his LOD0 against the old model);
- +0 draw calls;
- +2 shader programs;
- −3.4 MB of texture memory (101.9 → 98.5 MB, ASTC maps in place of decoded ones).

**The new village (C − A):**
- −8,353 village triangles in view (50,782 → 42,429; at the court 42,811 → 34,458);
- −8,989 to −9,369 whole-frame triangles;
- **+5 to +7 draw calls**;
- +1 shader program;
- −0.71 MB of island geometry.

**Both (D − A):** the costs add up exactly.
- Triangles: +9,482 at the beach, +9,862 at the bridge, +9,798 at the court.
- Draw calls: +5 / +7 / +7.
- Shader programs: +3.

**Load and memory:**

| | A | B | C | D |
|---|---|---|---|---|
| Load (ms) | 1,445 | 1,458 | 1,479 | 1,553 |
| Entering the island (ms) | 972 | 934 | 1,030 | 1,252 |
| World buffers (MB) | 191.6 | 199.3 | 194.8 | 202.4 |

These are single runs on a software renderer, so the timing differences are not significant. The JS heap per scene
swings with garbage collection (for example 239 → 306 MB at the court between A and B with no matching geometry
change), so it is not used here. The median render-call time (0.7–1.6 ms) is CPU submission on SwiftShader, not GPU
time.

**Reading:**
- The village replacement costs a few draw calls and saves triangles.
- The new Toaku costs about 19 K triangles, more in the shadow pass (29 K against 10 K in the Sidorak Galaxy run,
  `production/qa/evidence/toaku-reborn/README.md`), and saves texture memory.
- Whether either matters on a phone, only a device run can say.

## 5. APK

`npm run build:apk` → `builds/toaku-desert-brawl.apk`: **54,414,175 B** (0.30.0: 50,285,407 B, **+4.13 MB**).
`aapt` reports `com.obamium.toaku`, versionCode 43, versionName 0.32.0, signed with the same certificate as 0.30.0.
The build contains 36 entries; none is a source, cache, keystore or Blender file.

| Entry | 0.30.0 packed | 0.32.0 packed | Change | 0.32.0 unpacked |
|---|---|---|---|---|
| `world/matanui.js` (island data, kits) | 15,518,700 | 15,682,181 | +163,481 | 21,838,620 |
| `world/matanui-gpu.js` (ASTC textures) | 13,496,482 | 14,258,358 | +761,876 (Ta-Koro strip) | 18,834,084 |
| `world/matanui-tex.js` (WebP/JPEG originals) | 12,646,890 | 12,888,149 | +241,259 | 17,149,091 |
| `game.js` (code, characters) | 7,762,265 | 10,726,562 | +2,964,297 (new Toaku, maps, clips) | 17,429,173 |
| `ui/key-art.webp`, `style.css` | 500,575 | 500,575 | 0 | |

**Reproduce:** check out this commit, run `npm ci`, then `npm run build:apk` (JDK, aapt, dalvik-exchange, zipalign and
apksigner; see `README.md`). The APK's own web build was unpacked, loaded and shot at Ta-Koro
(`apk-0.32.0-*.jpg` in the evidence folder).

## 6. Regression checks on the final tree

| Check | Result |
|---|---|
| Unit tests (`node --test`) | 1049 / 1049 |
| `walkcheck --site=ta_koro --strict`, 5 bodies | Pass |
| All-sites walkcheck | Exit 0 |
| `traversecheck` (climbs and vaults, whole island) | 56 / 56 climbs, 31 / 31 vaults |
| Toaku moves, Galaxy MGI on Sidorak, VS logs against 0.30.0 | Identical (commit `03d36a3`) |
| Integration specs `traversal/locations` 41/41, `other-modes` 6/6 | Pass |
| `world/collision` 5/6 and `world/popin` 0/13 | The same failures as 0.30.0; not caused by this work |

## 7. Open items (from `design/levels/ta-koro.md` section 10)

**Village, as built:**
- 18 dwellings, not the planned ~30.
- The lavafalls are short sheets on the terrain's bank.
- The forge hood's underside renders black.
- No lit windows at the night bridgehead.
- No damage from lava on the plateau (only the Lake of Fire burns).
- The arena aisles were not built.

**Frame budgets:** whole frames exceed ~300 K triangles at close cameras and 200 draw calls at one camera; the cause
is island-wide.

**Shipping and tracking:**
- The unused `basalt_cluster` model is still built.
- The new scans are not yet in `tools/envassets/manifest.json`.
- The accessibility review was not assessed: that agent is outside this run's team.

**Pre-existing:** the dotted sea seam, and dark scatter spikes on Ta-Wahi.

## 8. Device test (for the owner)

1. Install the APK; it updates 0.31.x or 0.30.0 in place.
2. Open MATA NUI and go to Ta-Koro, either by fast travel or on foot from the beach start.
3. Turn on the **PERF** overlay (F3, or the pause menu) and run the pause menu's **BENCHMARK**.

The results to send back:
- FPS, p95/p99 and worst frames on the bridge, in the gate court, on the plaza and on the ramparts;
- the same in a horde fight with the new Toaku;
- the overlay's draw calls and triangles.

These numbers decide whether the over-budget frames in section 3 need work before the next pass.
