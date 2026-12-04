# MATA NUI - what is not finished

**Build:** 0.23.0 (versionCode 27), 2026-12-04: the first playable Android build with the island in it.
`builds/toaku-desert-brawl.apk`, 15 055 557 bytes (15.1 MB; the build before the island was 8.4 MB), Android 7.0 and
later, debug-signed. Of it the game's script is 12.8 MB and the island's data 8.8 MB before the package's own
compression. No research or reference material is in it.
**Reads with:** `MATA_NUI_DEVELOPMENT_REPORT.md` (what is built and how it was checked), `MATA_NUI_EXTERNAL_ASSETS.md`
(every hand-made asset that is missing, with its place and specification), `MATA_NUI_WORLD_BIBLE.md` (9.3, 9.4: open
questions for the owner).

This is the one list of unfinished things. An item leaves it when it is built and checked, not before.

## 1. Not verified

| What | State |
|---|---|
| **Frame rate on a phone** | **Never measured.** Every figure in the report is a triangle or draw-call count from headless software rendering. The target of 30 FPS on Android is unverified in every place of the island |
| Loading time and memory on a phone | Never measured. The island's data is 8.8 MB of script inflated at the first entry; under software rendering the first entry takes about 0.7 s of script time, which says nothing about a phone |
| Touch controls on the island | The HUD is the arenas' own and is exercised by the checks through the game's input layer, not by fingers. The map's pan and pinch were checked by their arithmetic and by scripted touches |
| The title menu and the map at small phone sizes | Checked by script at a few sizes (844 x 390 and the like), on no device |
| Sound on the island | Not listened to. The island has no sound of its own (no wind, water, cave air) |

**For the first device test:** pause, PERF (it stays on between sessions). It shows frames a second, the mean frame
time, the worst frame of the last 3 s, triangles, draw calls and the canvas's size. Places worth reading it at, from
the lightest to the heaviest measured here (triangles a frame): Onu-Koro's plaza (61 000 to 92 000), the Lake of
Fire's rim (130 000), Ta-Wahi Beach where the island is entered (190 000), Ko-Koro (250 000), Po-Koro (280 000),
Le-Koro's plaza (292 000), Ga-Koro's great pad (301 000), deep in Le-Wahi's forest (422 000). The worst frame while
running between places says what streaming costs.

## 2. Known limitations of this build

- **Nobody lives on the island.** No enemies, no villagers, no creatures. Fighters walk, jump, fight and use every
  move and ultimate there, but only against what a test puts before them. Whether, where and how enemies appear on
  the island is a design decision that has not been taken.
- **Super Tahu's INFERNO SLAM ends the session**, on the island as in the horde: the planet is destroyed and his
  victory screen follows. The island itself is untouched: entering MATA NUI again finds it as it was, the fighter
  where he last stood. (With no enemies on the island his meter cannot fill, so this is reachable only in tests.)
- **Under the ground a cinematic's camera is kept inside the cave** (out of the rock, under the roof). In a tunnel
  7 m wide and high that squeezes shots framed for an arena: nothing clips, but the framing is not what the
  cinematic intends. Aerial shots are flattened under the roof.
- **Fighters throw no shadow under the ground**, and lamp light on them has no direction (report 9).
- **The map's underground layer** shows the cavern, the tunnels and the mine's ring as plain shapes: no dwellings,
  no names of their own, no painted chart.
- **One way into Onu-Koro**, from the west end of Tiro Canyon. The lift in the Great Mine does not move.
- **The island keeps one place per device** (where the fighter last stood); there is no save slot, no fast travel
  from the map, no fog of discovery.
- Everything listed under "Limitations today" in the report (section 9): hard region borders in the far view,
  no undergrowth, falls without spray, one fixed afternoon, and each village's own list.

## 3. Deferred until after the first device test (owner's instruction of 2026-12-04)

| What | Where it is specified |
|---|---|
| Non-critical graphical improvements: ground cover, grass and reeds, spray and mist at the falls, softer region borders, flag poles through the Drifts, the jungle floor's litter | Report 9 |
| Decorative landmarks that need a hand-made asset: the six Suva, the six Kini, the Great Telescope and its Amaja Circle, the Toa canisters, Po-Koro's gate head and the Path of Prophecies' statues, the Quarry's six Kanohi, Ko-Koro's gate, Kini-Nui's Suva-Kaita and Amaja-Nui, Onu-Koro's Great Hall and the rest | `MATA_NUI_EXTERNAL_ASSETS.md`, every entry |
| Additional underground entrances (the cove, the pass to Ko-Koro) and the long tunnels to Le-Koro and Ta-Koro | `MATA_NUI_EXTERNAL_ASSETS.md` ON-05; bible 9.4 no. 6 |
| The functional mining lift (and Le-Koro's lift): a deck that moves and carries who stands on it | ON-03, LE-01 |
| Village refinements: more hut models per village, interiors' glow as rooms, Ko-Koro's crevasse and ice roof, Ga-Koro's pads moving on the water, dwellers | Report 9, each village's paragraph; bible 9.4 |
| Mangaia, the Cavern of Light, the Great Sundial | KN-04, ON-04, ON-06 |

## 4. Performance work that is known, measured and not done

None of it was done before the device test on purpose: the test decides which of it matters.

1. **Fresh water and lava are meshed at the 3 m grid at any distance**: 62 000 to 67 000 triangles a frame at
   Ga-Koro and Po-Koro. Plan: a coarse mesh per block beyond about 400 m (report 4.3).
2. **Terrain**: 70 000 to 124 000 triangles a frame, not yet reduced (tile split distances, indexed tiles).
3. **Far villages**: the third level of Ta-Koro and Po-Koro is too rich (9 500 and 8 600 triangles); from the
   island's middle all five surface villages are built at once (36 800 triangles).
4. **Nothing is culled behind terrain or walls**: in Ta-Koro's court a third of the frame is forest the wall hides.
5. **The forest**: 173 000 triangles of trees in a frame at Le-Koro, 300 000 deep in Le-Wahi.
6. **Draw calls** are 60 to 170 on the surface; shader count about 75.
7. If a phone needs it at once, the cheapest levers are settings, not code: the ring distances of what stands on
   the island (`CONFIG.matanui.props`), the villages' level lines (`CONFIG.matanui.structures` near / mid / far),
   the terrain's split distance (`CONFIG.matanui.terrain.split`) and the canvas's pixel ratio.

## 5. What is left of the master prompt's phases

| Phase | Left |
|---|---|
| 4 Mode, traversal, camera | A long continuous play session on a device |
| 5 Biomes | Transitions between regions in the far view |
| 6 Villages and landmarks | Everything in section 3 that is a landmark; dwellers |
| 7 Vegetation, props | Ground cover; fall meshes |
| 8 Map | A painted underground chart; way-marks; discovery |
| 9 Fighters and combat | Enemies on the island (a decision first); cinematics framed for tunnels |
| 10 Optimisation, APK | Section 4, driven by the device test; then a release build signed with a real key (this one is debug-signed) |
