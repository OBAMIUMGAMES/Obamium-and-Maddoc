# Mata Nui environment overhaul: progress checkpoint

The persistent record of the overhaul (the owner's 21-section specification, "COMPLETE MATA NUI ENVIRONMENTAL
OVERHAUL"), committed at every milestone so that work resumes from here after a context or usage limit. The final
report is `design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`. The session's own scratch checkpoint is
`production/session-state/active.md` (git-ignored).

## Baseline

- **Baseline commit: `f18c533`** (build 0.25.0, versionCode 29): the island, traversal and fights as they were before
  the overhaul. To rebuild it: `git worktree add /tmp/base f18c533`, copy `node_modules` in, `npm run build:web` there.
- Baseline APK: 15,768,261 bytes (`builds/toaku-desert-brawl.apk` at f18c533).
- Before pictures and numbers: `node tools/matanui/envshots.cjs --dist=<baseline dist> --out=<dir>` (21 fixed cameras:
  six Wahi and Kini-Nui x ground, distant, dense vegetation). Kept in `production/qa/evidence/env-overhaul/before/`.

## Stages (specification section 19)

| # | Stage | Status | Notes |
|---|---|---|---|
| 1 | Baseline measurements and checkpoint | done | before pictures + numbers: `production/qa/evidence/env-overhaul/before/` (21 cameras) |
| 2 | External asset acquisition | done | tools/envassets (catalog.json, fetch.py, manifest.json: source, page, licence, authors, every file's URL / size / hash). Every source behind a shipped derivative is in the manifest (rock sources checked against rockdetail.json: none missing); the derivative -> source table goes in the final report |
| 3 | Optimisation and LODs | done (flora, rocks) | `flora_kit.py` -> `flora.glb` (6 giants, isle trees, palms, quiver trees, firs, logs, shrubs, ferns, broadleaf, grass, moss; LOD budgets of spec 7) + `foliage.webp/json` + `barkdetail-*`; `scan_rocks.py` -> `scan_rocks.glb` (11 cliffs, 7 boulders, 3 shelves, 2 basalt, 2 stumps, 1 stone, 11 moss rocks; 149,647 / 54,967 / 14,919 / 3,643 triangles a set by level) + `rockdetail-n/c.jpg` + `rockdetail.json`. `kits/check.py --strict` passes. Known: lod3 holes on moss_rock_c, boulder_coast_a, stump_a; open backs on cliffs and shelves (to be sunk or turned to the slope) |
| 4 | Terrain materials and blending | done | 05_textures.py: 31 of 32 grounds are photographed CC0 scans (PHOTO table; paving still drawn). Ko-Wahi fixed: snow now its own scan's height (the drawn wind-cut layers drew contour lines), glacier ice half drawn / half scan with its plates evened, snow-over-rock at its scan's scale |
| 5 | Rock and cliff overhaul | done (first pass) | props.js `scan` material (rockdetail atlas, triplanar region stone, own-colour mix, caps); outline (convex hull) colliders for big scanned rocks, the same outline in routecheck.mjs / 10_routes.mjs; rocks with an outline seated at the lowest ground under them (propsData `seatOf`). 06_scatter: cliffs on and about steep faces (downhill-facing, rise test), thinned to 1,043 and gathered into formations for the triangle budget (stage 15), 47 shore shelves, region boulders, 509 coast boulders, 1,249 moss rocks, 705 basalt, 126 stumps; big rocks claim ground before trees |
| 6 | Vegetation and distribution | done (first pass) | 06_scatter.py rewritten: seeded clusters, hierarchy (giants, trees, young, bushes, ferns, grass, moss, logs), glades, moisture / slope / geology masks, route and entrance protection; 80,942 instances, canopy over 21% of the land. props.js: `card` + `scanbark` kinds, plant tail per cell (`smallFrom`) so rings and shadows skip plants beyond their reach |
| 7 | Regional refinement | in progress | per-region layers in 06_scatter (Ta sparse charred, Ga palms + harakeke + bamboo, Po quiver + scrub, Le giants + ferns + broadleaf + logs, Ko firs + conifers, Kini moss + broadleaf); Ko snow / ice fixed (stage 4) |
| 8 | Climbing routes | done | re-placed after the cliff thinning: 61 routes (ta 8, ga 6, po 13, le 9, ko 18, onu 4, kini 3), every one inside the spec's per-region range, all pass x3 fighters (routecheck.mjs). `design/mata-nui/env-overhaul/ROUTES.md`; re-run `node tools/matanui/10_routes.mjs` whenever props.bin changes |
| 9 | Vault obstacles | done | 63 vaults (ta 10, ga 10, po 14, le 16, ko 2, onu 7, kini 4: logs, boulders, ridges, roots, ice) in the same registry |
| 10 | Traversal composition | done | 10_routes.mjs purposes (plateau, overlook, waterview, shortcut ...), sites.js natural rock modules |
| 11 | Water, falls and lava | in progress | delegated to a technical-artist agent: falls streaks / lip / boil, mist and lava steam, distinct ocean / fresh / underground, wet shore band, lava crust toward the banks; evidence -> `production/qa/evidence/env-overhaul/water/` |
| 12 | Day/night cycle | done (code), night retune in progress | see "Day and night" below |
| 13 | Remove test geometry | done | trial courses moved to TRAVERSAL_TEST_ROUTES (CONFIG.traversal.network.testCourses, off) |
| 14 | Collision and traversal validation | in progress | on the build before the cliff thinning: network checks 23/23 for toaku, tahu and dreadnought. Re-run on the re-placed routes (network x3 with evidence, old location checks x3, other-modes): `$SP/integ3.sh`, summary `integ3-summary.log`; evidence `production/qa/evidence/env-overhaul/routes/`. Developer route map done (see below) |
| 15 | Performance | in progress | first after-measure found a regression (ta-ground 1.25 M triangles a frame vs 457 K at f18c533; island geometry 84 MB vs 36 MB): the scanned cliffs drawn to about 2 km at sub-pixel lod3 faces. Fixed with a far cap by on-screen face size (`farReach`, CONFIG.matanui.props.farFaces [960, 3]) and the cliff thinning; re-measuring (`envshots.cjs` + `envcompare.py`) |
| 16 | Final APK | pending | 0.26.0, versionCode 30 |

## Day and night (stage 12)

- `src/js/world/daynight.js`: the clock (48 real minutes a day, CONFIG.matanui.daynight), the sun on the equinox
  path at latitude 23 N (east at 6:00, 67 degrees south at noon, west at 18:00), the full moon 12 h behind, the six
  phases with 'phase' / 'hour' events, the look of each hour blended from keys (15:00 bends nothing: the designed
  look), pause / set / hurry, the hour kept in localStorage with the journey (`matanui.daynight`).
- `src/js/world/horizon.js` + `assets/world/matanui/sky.bin` (03_export.py "THE HORIZON"): the island's horizon at 8
  bearings for a 6 m grid; every lit shader (ground, props, structures, water) shades by the light's real bearing and
  height (`mnSky`), the CPU reads the same numbers. surface.png alpha is now the canopy's shade only.
- `atmosphere.js`: `bendAir` (the region's air bent by the hour; nothing underground, so Onu-Koro keeps its light),
  sun/moon discs, twilight glow, stars, the light's colour and power, `lighting` for the props rings (now lit per
  vertex on the GPU), shadow casters picked along the current light (refill when it turns more than 2 degrees).
- Villages' own lights (structures `glow` / halo) shine `night` [0.35, 1.6] more after dark.
- HUD clock under the place name; developer keys F7 / Shift+F7 (an hour on / back), F8 (stop / run the clock), F9
  (speed 1 / 10 / 60); pause menu chip TIME (+3 h). Tests: `tests/unit/world/daynight.test.mjs` (14).
- `tools/matanui/envshots.cjs` takes its plain shots at 14.8 (where the old fixed sun stood) and `--night` at 22:30.
- Night retune (after the first night shots: sand warm and bright, water turquoise, fighters daylit, Le-Wahi floor
  black in the filmic curve's toe): `src/js/world/nightGrade.js` - a grade on three.js's tone-mapping step (every
  built-in material shares one uniform; water.js asks for it): colours toward moonlit blue by the hour's `grade`,
  bright lights keep their colour, blacks lift by `lift`. The fighters' reflection maps (daytime skies) scale by the
  hour's `reflect` (main.js `syncReflections`). Night keys: ambient 0.8, moon 0.22, water 0.16, grade 0.62.
- Builds for checks while another check runs from dist/: `OUT=dist-probe node tools/build-web.mjs`.

## Developer route map (spec section 20)

- Pause menu chip TRAVERSAL (or F6) turns on the traversal debug view; the world map then shows the developer layer:
  every route (triangle, line to its mantle top), vault (diamond) and ladder (bar with rungs) on its layer (surface or
  underground), coloured by validation status, with a legend of counts. Tap a mark for its card (region, kind, id,
  purpose, tiers, height, status, distance and bearing); GO THERE teleports to it (routes and vaults by
  `trav.teleport(id)`, ladders to their foot).
- Code: `mapView.js` devMarks / devCounts (tested), `worldMap.js` setDev and the layer, `main.js` mapDevLayer /
  toggleTravDebug, CONFIG.matanui.map.dev. Check: `node tools/matanui/devmapshots.cjs --dist=<dist>` (pictures to
  `production/qa/evidence/env-overhaul/devmap/`).

## Decisions so far

- Network: the session's environment allows api.polyhaven.com, dl.polyhaven.org, opengameart.org, ambientcg.com and
  acg-download.struffelproductions.com. Requests use a generic User-Agent (no personal or project details).
- Source assets live in `tools/envassets/cache/` (git-ignored); only optimised derivatives enter `assets/`.
- Optional conifers: `pine_tree_01` (914 MB of source) and `pine_sapling_medium` (255 MB) skipped as too heavy;
  `fir_sapling_medium` (74 MB) fetched for Ko-Wahi.

## How to resume

1. Read this file, then `production/session-state/active.md` if it exists.
2. `git log --oneline f18c533..HEAD` shows what the overhaul has committed.
3. `python3 -I tools/envassets/fetch.py` restores the asset cache (skips what is there).
4. Continue at the first stage not marked done.
