# Ta-Koro overhaul: evidence (0.31.0)

Captures of the built game (`dist/` of build 0.31.0) in headless Chromium, drawn by SwiftShader: the village at
1280 x 720, the fast-travel screens at 844 x 390 (a phone's landscape shape).

- **Desktop only.** No phone was attached, so there are no Galaxy S24 captures and no phone frame rates.
- **In-game only.** None is concept art or an offline render.
- **No metadata.** Every file was re-saved from its pixels (no EXIF, comments or colour profiles).
- **GIFs.** Each GIF is 16 frames from one camera, 0.12 s apart in game time, at 560 px.
- **Times of day.** Midday shots are at 10:00 game time; the `-dusk` shots are at 19:30.
- **Report.** The full report is `design/mata-nui/TA_KORO_OVERHAUL.md`, section 4.
- **Fast travel's seventh screen.** Its banner names Ga-Koro while he stands at Ta-Koro. The spec left Ga-Koro
  0.5 s after arriving, inside the 3 s an unlock's banner waits (report, section 5, item 10).

| # | Required capture | Files |
|---|---|---|
| 1 | Exterior approach | `01-approach.jpg`, `01-approach-dusk.jpg` |
| 2 | Elevated overview | `02-overview.jpg`, `02-overview-dusk.jpg` |
| 3 | Main entrance | `03-gate.jpg` |
| 4 | Courtyard | `04-court.jpg` |
| 5 | Sanctum | `05-sanctum.jpg` |
| 6 | Walkable walls | `06-walls.jpg`; Toaku and Dreadnought on the real controller in `walk/` |
| 7 | Stairs and ramps | `07-stairs.jpg`; the monument stair walked in `walk/` |
| 8 | Corrected rocks | `08-rocks-caldera-east.jpg`, `08-rocks-caldera-west.jpg`, `08-rocks-island-cliff.jpg` |
| 9 | Lava-emitting rocks | `09-seeps.jpg`, `09-seeps.gif` |
| 10 | Animated lava falls | `10-lavafall-west.gif`, `10-lavafall-north.gif`, `10-lavafall-feet.gif`; stills `10-*.jpg` |
| 11 | Animated fire | `11-fire-plaza.gif`, `11-braziers.gif`; stills `11-*.jpg`, dusk `11-*-dusk.jpg` |
| 12 | Terrain transitions | `12-from-the-beach.jpg`, `12-bridge.jpg` |
| 13 | Before and after | `13-before-after.jpg`: six cameras, two a row, each 0.30.0 view (labelled `before`) left of its 0.31.0 view (`after`). All the cameras are in `before/` (0.30.0) and `after/` (0.31.0) |
| — | Decorative doors | `doors.jpg` |
| — | Animation check | `animation-motion-map.jpg`: where each clip's 16 frames differ from its first (magenta), made by `tools/villages/motionmap.py`; `animation-motion-map.txt`: the measured shares |
| — | Fast travel | `fast-travel/` (844 x 390, on the release build): locked, unlocked, offer, confirm, black, arrival, three seconds later and refusal, plus the spec's run log |

**Camera frames.** The `before/` and `after/` cameras are set in each build's village frame (`tools/matanui/koroshots.cjs`).
They show the same place in each village, not the same pixels. `after/ta_koro-at-the-new-gate.jpg` has no
0.30.0 counterpart, and `before/ta_koro-a-dwelling-in-the-wall.jpg` and `before/ta_koro-huts.jpg` have no 0.31.0
counterpart. They are the old village's own cameras.
