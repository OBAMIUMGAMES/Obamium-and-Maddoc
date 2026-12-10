# Ga-Koro and Le-Koro kits: dimensional reference

World unit 1 m, +Y up. Values are model-local unless marked "layout". Each kit's docstring puts a hut's front or lowest opening toward the model's -z.

## Legend

**Files**
- `GA` = `tools/matanui/kits/kit_koro_ga.py`
- `LE` = `tools/matanui/kits/kit_koro_le.py`
- `AR` = `tools/matanui/kits/arch.py`
- `ST` = `tools/matanui/09_structures.py` (layout)
- `KB` = `design/mata-nui/scale-reference/kits/kit-bounds.txt` (measured lod0 bounds)

**How each value was obtained**
- **L**: a constant or a literal argument in the code.
- **C**: computed by hand. The formula is shown.
- **E**: evaluated with `python3 -B` by calling the kit's own builder functions in memory. `main()` and `write_glb` were never called and no repository file was written.
- **M**: measured, from `KB`.
- **A**: absent. The code does not define it.

**Notes on the builders (`AR`)**
- `frustum(y0, y1, half0, half1, at0, at1)`: `half0` and `half1` are half-sizes (hx, hz) (AR:95-111). `box()` takes full coordinates (AR:113-114). `prism(y0, y1, r0, r1, sides)` takes radii (AR:124-143).
- `doorway(x, y, z, w, h)` means a sill at y, full width w and full height h (AR:216-222). It is not used by either kit. Neither kit uses `window()`, `slit()`, `torch()`, `halo()`, `flame()` or the `glow` material. Le uses only `spike()` (LE:366), checked with grep.
- Every opening in these two kits is one of two kinds:
  - a geometric gap: the Ga leaf hut's open front
  - a dark `paint` face (`VOID`) that nobody can enter: the Ga rib hut and the Le huts
- Colours are the sRGB tuples written in the code. Pieces that pass `ao=` to `Build.parts` get the colours of `stone`, `paint`, `fibre` and `earth` multiplied toward `ao[0]` near the ground (AR:285-301). `ao=None` means no darkening.
- Every lod0 bounding box that `E` produced equals `KB` to the millimetre.

**Context**
- `SEA_LEVEL = 0.0` (`tools/matanui/world.py:52`).
- Ga-Koro's deck tops are 0.6 m above the sea (ST:307).
- Le-Koro's decks are at `Y = ground(plaza centre) + 24.0` (ST:624-625).

---

# Ga-Koro (`koro_ga.glb`, GA)

## Kit-wide constants and colours (Ga)

| feature | value | source | how |
|---|---|---|---|
| Walkway width `WALK_W` | 6.0 | GA:61 | L (layout ST:306 repeats 6.0, which agrees) |
| Walkway piece spacing `WALK_PITCH` | 7.0 | GA:61 | L (ST:306 repeats 7.0, which agrees) |
| Rim piece length `RIM_L` | 3.0 | GA:62 | L (ST:306 repeats 3.0, which agrees) |
| Gate `GATE_W`, `GATE_H` | 6.5, 8.0 | GA:262 | L |
| Pad colours: `PAD`, `PAD_LIGHT`, `PAD_DARK`, `VEIN` | (0.17,0.40,0.13), (0.21,0.45,0.16), (0.09,0.27,0.09), (0.40,0.58,0.28) | GA:53 | L |
| Shell colours: `SHELL_DARK`, `SHELL`, `SHELL_LIGHT`, `GLOSS` | (0.04,0.15,0.05), (0.12,0.36,0.11), (0.27,0.52,0.23), (0.50,0.70,0.42) | GA:54 | L |
| Mat colours: `MAT`, `MAT_DARK` | (0.80,0.80,0.41), (0.69,0.61,0.22) | GA:55 | L |
| Cane and thread colours: `CANE`, `CANE_PALE`, `THREAD` | (0.62,0.60,0.36), (0.82,0.79,0.62), (0.90,0.88,0.76) | GA:56 | L |
| Flax colours: `FLAX`, `FLAX_LIGHT` | (0.20,0.46,0.17), (0.42,0.62,0.26) | GA:57 | L |
| Stone colours: `OCHRE`, `OCHRE_DARK`, `OCHRE_LEDGE` | (0.80,0.69,0.46), (0.63,0.53,0.35), (0.55,0.47,0.31) | GA:58 | L |
| `VOID` | (0.03,0.045,0.03) | GA:59 | L |
| Reference hexes from the screen (comment only) | pad #058c05; shell #022201 / #177015 / #57a54f; mat #cbcc68, shadow #b09b37; cliffs and beach #dbc181 | GA:49-52 | L |
| `tone()` jitter | ±8 % by default | GA:65-66 | L |
| Materials used | `fibre` (everything grown), `paint` (rib-hut opening, loom threads), `stone` (gate frame) | GA, KB | L/M |
| Deck top above the sea (layout) | 0.6 | ST:307 | L |

## pad_a, pad_b, pad_c, pad_d: the pad builder (GA:69-103)

A floating leaf. Its flat top at y = 0 is the deck. Veins run out from the middle, a lip turns down round the edge and a stem goes to the seabed.

| feature | value (m) | source | how |
|---|---|---|---|
| Deck top | y = 0 | GA:71, GA:79 | L |
| Outline vertices | 28 / 16 / 10 (lod0/1/2), each at radius R·(1 ± 0.025 random) | GA:76, GA:78 | L |
| Inner fold ring | 0.55 R | GA:80 | L |
| Veins (lod0 only) | one per outline vertex (28); run from 0.10 R to 0.93 R; 0.24 m wide at the foot, 0.05 m at the end; 0.02 m above the deck | GA:87-93 | L |
| Lip, outer ring | radius R + 0.10, y = -0.22 | GA:95 | L |
| Lip, under ring | radius R - 0.60, y = -0.42 (the lowest point of the leaf) | GA:95 | L |
| Pad depth at the edge | 0.42 (y 0 to -0.42) | GA:95 | C |
| Underside inside R - 0.6 | none: the top is one one-sided surface and the underside is open | GA:82-100 | A |
| Stem | 6-sided prism from y = -16.0 to -0.4; radius 0.90 at the foot, 0.55 at the top; no cap; lod0 and lod1 only | GA:102 | L |
| Stem length | 15.6 (= 16.0 - 0.4) | GA:102 | C |
| Reach below the deck | 16.0 | GA:102 | L (KB y min -16.0) |
| Heights relative to the sea (layout, deck 0.6) | stem foot -15.4; stem top +0.20; lip bottom +0.18; deck +0.60 | ST:307, GA:95, GA:102 | C (0.6 + local y) |
| Colours | blend from `PAD` to `PAD_LIGHT` per fold, ±4 %; heart `PAD_LIGHT`×1.06; rim edge ×0.82; `VEIN`; lip `PAD_DARK`×1.1; under-lip ×0.7; stem ×0.8; no AO | GA:81-103 | L |
| Walkable disc (layout) | r = R - 0.25 | ST:344 | L |
| Placement (layout) | `pad_a` at the centre; 6 `pad_b` at 44 + U(-1.5, 4) m; `pad_c` at 82 + U(-5, 4); `pad_d` at 78 + U(-5, 4). A pad is used only if the seabed is below -0.3 out to R + 1.5 | ST:328-340 | L |

| model | R (radius) | nominal diameter | vertex radii (lod0) | lip outermost | KB size x × y × z | tris lod0/1/2 | sources |
|---|---|---|---|---|---|---|---|
| pad_a | 22.0 | 44.0 | 21.468 – 22.544 (E) | 22.644 (E) | 44.74 × 16.02 × 44.21 (M) | 264/124/50 | GA:350, docstring GA:24, ST:328 |
| pad_b | 15.0 | 30.0 | 14.712 – 15.367 | 15.467 | 30.27 × 16.02 × 30.28 | 264/124/50 | GA:351, ST:331 |
| pad_c | 12.0 | 24.0 | 11.772 – 12.257 | 12.357 | 24.65 × 16.02 × 24.25 | 264/124/50 | GA:352, ST:334 |
| pad_d | 9.5 | 19.0 | 9.271 – 9.700 | 9.800 | 19.13 × 16.02 × 19.04 | 264/124/50 | GA:353, ST:334 |

## rim_a (GA:106-113, GA:354)

A 3 m length of a pad's raised edge. It is two one-sided slanted faces, and its +z side looks outward. There is no lod2.

| feature | value (m) | source | how |
|---|---|---|---|
| Nominal length | 3.0 (`RIM_L`) | GA:62 | L |
| Drawn length | 3.12 (half-length 1.5 + 0.06) | GA:109 | C (KB 3.12) |
| Overlap with the neighbouring piece | 0.06 at each end | GA:109 | L |
| Crest height above the deck | 0.32 | GA:111 | L ("a hand and a half", GA:107) |
| Inner face | from (z -0.12, y 0) up to the crest (z +0.10, y 0.32) | GA:111 | L |
| Outer face | from the crest down to (z +0.30, y -0.15) | GA:112 | L |
| Foot depth across | 0.42 (z -0.12 to +0.30) | GA:111-112 | C |
| End caps or back face | none (2 quads = 4 tris) | GA:111-112, KB | A |
| Colours | inner face from `PAD` to crest `GLOSS`×0.9; outer face from crest×0.8 to `PAD_DARK`; no AO | GA:110-113 | L |
| Layout | set at R - 0.25 from the pad centre at the deck height. The count is round(2πR / 3). The rim is left open where a walkway lands, over the half-angle arcsin((`WALK_W`/2 + 1) / R) | ST:413-418 | L |

## hut_leaf_a, hut_leaf_b: the leaf-hut builder (GA:116-171)

One great leaf curled into a shell. The front (-z) is open and the crest leans out over the opening. The inside is a second, dark surface. There is no floor, no `doorway()` call and no windows.

| feature | value | source | how |
|---|---|---|---|
| Height H | 1.2 R | GA:123 | L |
| Mesh | 16 columns × 7 latitude rings (lod0); 10×5 (lod1); 8×3 (lod2) | GA:124 | L |
| Opening half-angle at the ground, A0 | 70° (lod0/1); 42° (lod2) | GA:127 | L |
| Opening closes at latitude QC·90° | QC = 0.74 (lod0/1); 0.6 (lod2) | GA:127 | L |
| Opening edge formula | edge(q) = A0 · max(0, 1 - (q / 90°) / QC)^0.7 | GA:129-130 | L |
| Crest lean toward -z | 0.3 R · sin²q (LEAN = 0.3), so 0.3 R at the top | GA:127, GA:135 | L |
| Inner surface | 0.94 × the outer surface (y scales too) | GA:153 | L |
| Pale edge band round the opening | from 0.94 R to 1.03 R | GA:169 | L |
| lod2 opening | one dark triangle closes it | GA:159-162 | L |
| AO | (0.72, -0.2, 2.2) | GA:171 | L |
| Colours | outer surface from `SHELL` to `SHELL_LIGHT` going up, × streak U(0.86, 1.08); inside `SHELL_DARK`×(1 to 1.5); edge `GLOSS` (back `SHELL_LIGHT`); lod2 face `SHELL_DARK`×1.2 | GA:142-170 | L |
| Floor, doorway, windows, furniture | none. The sources mention "a few round windows" (GA:9) but none are built | GA | A |
| Layout | hut centre at R_pad - hr - 1.9 from the pad centre, front toward the pad centre. Collider circle hr·0.84, top deck + 1.2 hr. `mat_a` is laid hr·0.75 in front | ST:425-431 | L |

### hut_leaf_a (R = 4.2, GA:355)

| feature | value (m) | source | how |
|---|---|---|---|
| Radius, diameter | 4.2, 8.4 | GA:355; docstring GA:26 ("8.4 m across") | L |
| Height H | 5.04 | GA:123 | C (1.2 × 4.2) |
| Measured top | 5.061 (pale edge at 1.03 on ring 6: 5.04 × 1.03 × sin(0.857 × 90°)) | KB, GA:169 | M/C |
| Shell thickness | 0.252 | GA:153 | C (0.06 R) |
| Pale edge band | 0.378 | GA:169 | C (0.09 R) |
| Height inside under the apex | 4.74 | GA:153 | C (0.94 H) |
| Crest lean at the top | 1.26 | GA:127 | C (0.3 R) |
| Front edge of the opening at the floor | z = -1.436 (the back is at z = +4.20) | GA:132-135 | C (-R·cos 70°) |
| Crest's furthest overhang | z = -3.146 at y = 3.94 | GA:132-135 | E |
| Opening chord width at the mesh rings, lod0 | y 0.00: 7.89; y 1.12: 7.11; y 2.19: 5.78; y 3.14: 4.06; y 3.94: 2.20; y 4.54: 0.42; closed from y 4.91 | GA:129-135 | E (2·R·cos q·sin edge(q)) |
| Height where the opening closes (continuous formula) | 4.625 | GA:127 | C (H·sin(0.74 × 90°)) |
| Size x × y × z | 8.35 × 5.06 × 7.42 (z from -3.218 to +4.200) | KB | M |
| Triangles (lod0/1/2) | 464/212/41; all `fibre` | KB | M |

### hut_leaf_b (R = 3.4, GA:356)

| feature | value (m) | source | how |
|---|---|---|---|
| Radius, diameter | 3.4, 6.8 | GA:356; docstring GA:26 | L |
| Height H | 4.08 | GA:123 | C |
| Shell thickness | 0.204 | | C (0.06 R) |
| Pale edge band | 0.306 | | C (0.09 R) |
| Height inside under the apex | 3.835 | | C (0.94 H) |
| Crest lean | 1.02 | | C (0.3 R) |
| Front edge at the floor | z = -1.163 | | C |
| Opening chord widths | y 0.00: 6.39; y 0.91: 5.76; y 1.77: 4.68; y 2.54: 3.29; y 3.19: 1.78; y 3.68: 0.34; closed from y 3.98 | | E |
| Height where the opening closes (continuous) | 3.744 | | C |
| Size | 6.76 × 4.10 × 6.01 | KB | M |

## hut_rib_a (GA:174-201, GA:357)

A ribbed dome with a dark triangular opening (a painted face, not a hole) under a small gabled porch of two leaves.

| feature | value (m) | source | how |
|---|---|---|---|
| Radius R; nominal diameter | 2.6; 5.2 | GA:357; docstring GA:27 | L |
| Height H | 2.808 | GA:178 | C (1.08 R) |
| Rib and hollow radius | 2.73 (swell 1.05) and 2.47 (swell 0.95), alternating over 24 columns at lod0 | GA:179-182 | C |
| Width across the ribs | 5.46 | KB | M (= 2 × 2.73) |
| Latitude rings | 5 / 3 / 2 | GA:179 | L |
| Opening (dark triangle, `paint` `VOID`) | base ±0.95, so **1.90 wide**; apex **2.45** high; sill at the deck (y 0) | GA:195-196 | L |
| Opening plane | z = -2.756 | GA:194 | C (-1.06 R) |
| Dome's horizontal radius at y = 2.45 | 1.33, so the triangle's apex stands about 1.4 m in front of the dome | GA:182 | C (2.73·cos(asin(2.45 / 2.808))) |
| Porch (gable, two-sided leaves), back line | z = -1.612 (-0.62 R); base ±1.4; apex 2.75 | GA:194, GA:198 | L/C |
| Porch, front line | z = -2.856; base ±1.07 (0.95 + 0.12); apex 2.57 (2.45 + 0.12) | GA:199-200 | C |
| Porch depth | 1.244 | | C (2.856 - 1.612; KB z min -2.856) |
| lod2 | triangle only, no porch | GA:197 | L |
| Colours | ribs `SHELL_LIGHT`, hollows `SHELL`, ×(0.85 + 0.25 k/nr) by height; `VOID`; porch `tone(SHELL_LIGHT)` with back `SHELL_DARK` | GA:184-200 | L |
| AO | (0.74, -0.2, 1.8) | GA:201 | L |
| Size; triangles | 5.46 × 2.81 × 5.59; 225/69/25 (`fibre` 224 + `paint` 1) | KB | M |
| Windows, open doorway, interior | none | | A |
| Layout | collider r = 1.02 hr = 2.652, top deck + 1.2 hr = deck + 3.12 (the drawn top is 2.808) | ST:429 | L/C |

## mat_a, mat_b (GA:204-221, GA:358-359)

A flat woven mat of concentric oval bands. It has no lod2.

| feature | value | source | how |
|---|---|---|---|
| Height above the deck | y = 0.05; one-sided, no thickness | GA:211 | L |
| Half-axes | x = radius, z = 1.25 × radius | GA:211 | L |
| Sides | 18 / 10 | GA:207 | L |
| Band edges (fractions of the radius, lod0) | 0, .17, .20, .37, .40, .57, .60, .77, .80, .94, 1.0. Pale `MAT` bands; thin `MAT_DARK` lines 0.03 R wide; a `MAT_DARK` border from 0.94 to 1.0 | GA:210-214 | L |
| AO | none | GA:221 | L |

| model | radius | nominal x × z | measured x × z | docstring | sources |
|---|---|---|---|---|---|
| mat_a | 3.2 | 6.40 × 8.00 | 6.40 × 7.88 (the 18-gon misses the z axis: 8.0·sin 80°) | "6.4 x 8 m" | GA:358, GA:28, KB |
| mat_b | 4.5 | 9.00 × 11.25 | 9.00 × 11.08 | "9 x 11 m" | GA:359, GA:28, KB |

Layout: `mat_b` sits at the great pad's heart (ST:420). `mat_a` goes in front of the leaf huts (ST:431).

## walk_a (Ga) (GA:224-259, GA:360)

A walkway piece of five long leaves laid lengthwise. Three lie abreast, and two more lie over the gaps half a piece on. Its top is the deck.

| feature | value (m) | source | how |
|---|---|---|---|
| Nominal width and pitch | 6.0 and 7.0 | GA:61 | L |
| Blades (lod0/1) | 3 at x = -2.1, 0, +2.1 (each ±0.12 random), z = 0, y = 0; 2 at x = ±1.05, z = +3.5 (pitch / 2), y = +0.03 | GA:255-258 | L |
| Blade length × width | 9.4 × 2.7 (widest at the middle) | GA:256-258 | L |
| Blade outline | half-width = 1.35·(1 - \|2z / 9.4\|^2.2); at lod0, stations every 1.567 m give 0, 0.797, 1.23, 1.35, 1.23, 0.797, 0 | GA:226-228 | L/E |
| Midrib strip | 0.14 wide over 0.92 of the length, 0.015 above its blade | GA:240 | L |
| Drawn width across the middles | 6.9 (±(2.1 + 1.35)) | | C (KB 6.91) |
| Drawn length | 12.9 (z -4.7 to +8.2) | | C (KB 12.90) |
| Overlap with the next piece | 2.4 per blade (9.4 - 7.0) | | C |
| Top height | 0 / 0.03 (upper blades) / 0.045 (their midribs) | GA:240, GA:258 | L (KB y max 0.045) |
| Thickness or underside | none: one-sided flat faces (`quad`, not `quad2`) | GA:232-238 | A |
| lod2 | one quad 5.6 × 7.0 (half-width `WALK_W`/2 - 0.2 = 2.8; half-length 3.5) at y 0 | GA:251-253 | L/C |
| Rails, posts, ropes, sag | none | | A |
| Colours | each blade `tone(PAD_DARK or PAD, 0.10)`; midrib `VEIN`×0.9; lod2 `PAD_DARK`×1.15; no AO | GA:229, GA:240, GA:253 | L |
| Triangles | 60/30/2 | KB | M |
| Layout | pieces at deck + 0.04 = 0.64 above the sea. The walkway runs from 2 m inside one pad's rim to 2 m inside the next. n = ceil(length / 7), so the spacing is at most 7 m. Every other piece is turned 180° | ST:373-378 | L |

## gate (GA:262-290, GA:361)

Two posts of ochre stone and a lintel on the beach. A grille of canes is drawn up under the lintel. The origin is on the ground. The +z/-z faces are the gate's two faces, and the passage runs along z.

| feature | value (m) | source | how |
|---|---|---|---|
| `GATE_W` × `GATE_H` | 6.5 × 8.0 | GA:262; docstring GA:30 "6.5 m wide and 8 m high in the clear" | L |
| Post centres | x = ±4.75 | GA:275 | C (`GATE_W`/2 + 1.5) |
| Post foot (below ground) | y -1.6 to 0.9; half (1.75, 1.95) tapering to (1.60, 1.80), so 3.5 × 3.9 tapering to 3.2 × 3.6 | GA:276 | L/C |
| Post plinth | y 0.9 to 1.25; half (1.72, 1.92), so 3.44 × 3.84; top `OCHRE_LEDGE` | GA:277 | L/C |
| Post shaft | y 1.25 to 8.2 (`GATE_H` + 0.2); half (1.5, 1.7) tapering to (1.25, 1.45), so 3.0 × 3.4 at the foot and 2.5 × 2.9 at the top | GA:278 | L/C |
| Post capital | y 8.2 to 8.6; half (1.45, 1.65), so 2.9 × 3.3 | GA:279 | L/C |
| Lintel | y 8.6 to 10.1; half (6.55, 1.5) tapering to (6.25, 1.3), so 13.1 × 3.0 tapering to 12.5 × 2.6; closed underneath | GA:280 | L/C (6.55 = `GATE_W`/2 + 3.3) |
| Lintel cap | y 10.1 to 10.5; half (6.75, 1.55), so 13.5 × 3.1 | GA:281 | L/C |
| Overall size | 13.5 × 12.1 × 3.9 (y -1.6 to 10.5) | KB | M |
| **Clear width** at each height | y 0: 6.19 (foot taper); y 0.9–1.25: 6.06 (plinth, the narrowest); y 1.25: 6.50; y 4.0: 6.70; y 8.2: 7.00; y 8.2–8.6: 6.60 (capital) | GA:275-279 | C (2·(4.75 - hx(y))) |
| **Clear height**: lintel underside | 8.6 | GA:280 | C (`GATE_H` + 0.6) |
| **Clear height**: under the drawn-up grille | 6.85 at the lod0 cane tips (`GATE_H` - 1.15); 7.10 at the lod1 cane feet (`GATE_H` - 0.9) | GA:286-288 | C |
| Grille canes | 11 (lod0) or 6 (lod1); x from -2.95 to +2.95, 0.59 apart; radius 0.11, 5 sides; y 7.10 to 8.70; lod0 pointed tips y 6.85 to 7.10 (radius 0.02 to 0.11) | GA:285-288 | L/E |
| Grille cross-bar | one box 6.5 × 0.2 × 0.32 (x ±3.25, y 7.45 to 7.65, z ±0.16), `CANE_PALE` | GA:289 | L |
| Materials | `stone` 94 tris (coursed, alpha 1), `fibre` 232 | KB, GA:284 | M/L |
| Colours | foot `tone(OCHRE_DARK)`; plinth, shaft, capital and lintel `tone(OCHRE)`; ledge tops `OCHRE_LEDGE`; canes `tone(CANE)`; bar `CANE_PALE`; AO default (0.66, -0.6, 4.0) | GA:276-290, AR:285 | L |
| Lowered portcullis, weight mechanism, Mata Nui stones, doors | none (said in GA:268-269) | | A |
| Layout | 7 m up the sand from the shore walkway's end (ST:391), foot at ground height. Colliders: boxes at x = ±4.75, half 1.8 × 2.0, top ground + 10.6. The collider's clear width is 5.9 (2 × (4.75 - 1.8)) | ST:391-397 | L/C |

## flax_a (GA:293-307, GA:362)

A clump of harakeke: a fan of two-sided sword leaves. It has no lod2.

| feature | value (m) | source | how |
|---|---|---|---|
| Leaf count | 18 / 9 | GA:297 | L |
| Per-leaf ranges | length parameter hgt U(1.9, 3.4); lean U(0.12, 0.8); width U(0.20, 0.34), ×1.5 at lod1 | GA:299 | L |
| Leaf geometry | foot 0.15 from the centre; knee at 0.62 hgt; tip at height hgt·(1 - 0.35 lean) and at horizontal distance 0.15 + 0.95·lean·hgt; width ±0.5 w at the foot, ±0.6 w at the knee, ±0.08 w at the tip | GA:302-306 | L |
| Values drawn | lengths 1.95 – 3.31; tip heights 1.53 – 3.14; widths 0.20 – 0.34 | | E |
| Size | 3.72 × 3.14 × 3.95; 144/72 tris | KB | M |
| Colours | `tone(FLAX, 0.15)`, base ×0.7, tip `FLAX_LIGHT`; no AO | GA:301-307 | L |
| Layout | R - 1.6 from the pad centre; collider 0.8, top deck + 3.0 | ST:437-440 | L |

## bamboo_a (GA:310-328, GA:363)

A clump of bamboo canes, each with a tuft of leaves near its top. It has no lod2.

| feature | value (m) | source | how |
|---|---|---|---|
| Cane count | 6 / 3 | GA:314 | L |
| Cane foot position | x and z within U(-0.6, 0.6) | GA:315 | L |
| Cane height | U(4.5, 7.5); drawn 5.13, 5.74, 6.52, 6.15, 6.93, 5.13 | GA:315 | L/E |
| Lower half | 5-sided prism from y -0.3 to 0.5 hgt; radius 0.10 to 0.085 | GA:318 | L |
| Upper half | radius 0.085 to 0.05 at the top; top offset U(-0.5, 0.5) in x and z. The only "joint" is the break at half height | GA:316-322 | L |
| Leaves | 4 / 2 per cane, at 0.72–0.98 of the height; 1.1 long, drooping 0.35; 0.18 wide at the base, 0.06 at the tip; two-sided | GA:323-327 | L |
| Size | 3.23 × 7.23 × 2.45 (y -0.30 to 6.93); 216/84 tris | KB | M |
| Colours | `tone(CANE, 0.12)` × (0.8, 1.0, 0.7); upper half ×1.08; leaves `tone(FLAX_LIGHT, 0.15)` | GA:317-327 | L |
| Layout | R - 1.6 from the pad centre; collider 0.8, top deck + 6.5 (the drawn top is 6.93) | ST:437-440 | L |

## loom_a (GA:331-345, GA:364)

A pale frame of poles strung with threads. It has no lod2.

| feature | value (m) | source | how |
|---|---|---|---|
| Posts | x = ±0.95 (1.9 apart), z = 0; y -0.2 to 2.5; radius 0.07 to 0.06; 5 sides | GA:336 | L |
| Props | x = ±0.95, z = +0.9 (behind the frame); upright, y -0.2 to 1.5; radius 0.06 to 0.05; they do not touch the frame | GA:337 | L |
| Top bar | box x ±1.05 (2.1 long), y 2.30 to 2.42, z ±0.06 | GA:338 | L |
| Lower bar | box x ±1.05, y 0.50 to 0.60, z ±0.06 | GA:339 | L |
| Threads (lod0) | 9 at x -0.8 to 0.8 (0.2 apart); each 0.024 wide, y 0.6 to 2.3 (1.7 long); two-sided `paint` `THREAD` | GA:341-342 | L |
| Threads (lod1) | one sheet 1.6 × 1.7, `THREAD`×0.9 | GA:344 | L |
| Size | 2.10 × 2.70 × 1.02; `fibre` 64 + `paint` 36 tris | KB | M |
| Layout | R - 2.4 from the pad centre, facing the centre; collider 1.1, top deck + 3.0 | ST:437-440 | L |

**Absent from the Ga kit:**
- docks or piers
- hut floors, interiors or furniture (only the leaf hut's dark inner shell)
- round windows
- lit openings (no `glow`)
- walkway rails, posts or sag
- walkway thickness
- a lowered portcullis or the gate mechanism

---

# Le-Koro (`koro_le.glb`, LE)

## Kit-wide constants and colours (Le)

| feature | value | source | how |
|---|---|---|---|
| `WALK_W`, `WALK_PITCH` | 6.0, 7.0 | LE:64 | L (ST:627 agrees) |
| `RAIL_L` | 3.0 | LE:65 | L (ST:627 agrees) |
| `RAMP` (inner r, outer r, arc per piece, rise per piece) | (5.5, 11.5, 30°, 1.425) | LE:66 | L (ST:628 agrees) |
| `DECK_THICK` | 0.8 | LE:67 | L (ST:627 `THICK` = 0.8 agrees) |
| Deck colours: `DECK`, `DECK_LIGHT`, `DECK_DARK`, `DECK_UNDER` | (0.78,0.68,0.34), (0.86,0.77,0.44), (0.52,0.41,0.14), (0.17,0.13,0.06) | LE:55 | L |
| Russet colours: `RUSSET`, `RUSSET_LIGHT`, `RUSSET_DARK` | (0.56,0.35,0.13), (0.66,0.43,0.17), (0.27,0.16,0.06) | LE:56 | L |
| Bark colours: `BARK`, `BARK_LIGHT`, `BARK_DARK` | (0.46,0.40,0.25), (0.63,0.57,0.36), (0.27,0.23,0.14) | LE:57 | L |
| Leaf colours: `LEAF`, `LEAF_LIGHT`, `LEAF_DARK`, `LEAF_DEEP` | (0.19,0.41,0.10), (0.33,0.55,0.16), (0.12,0.29,0.07), (0.20,0.36,0.10) | LE:61 | L |
| `VINE`, `ROPE`, `BASKET`, `VOID`, `CHIME` | (0.06,0.13,0.05), (0.50,0.42,0.22), (0.76,0.64,0.31), (0.03,0.03,0.02), (0.72,0.60,0.26) | LE:62 | L |
| Reference hexes (comment only) | huts #b3701d / #a26718, shadow #301f04; deck #fbe46e, shadow #ab840d; leaves #89d134 / #199506 / #5c720c, dark #061201; trunk #706137 / #a19657 | LE:51-54 | L |
| `tone()` jitter | ±7 % by default | LE:70-71 | L |
| Materials used | `fibre` (everything, trunks included: no `bark` material), `paint` (hut openings) | LE, KB | L/M |
| Deck height (layout) | `Y` = ground at the plaza centre + 24.0, one height for every deck and walkway | ST:624-625 | L |

## Tree builder (`tree_great`, `tree_a`, `tree_b`) (LE:152-197)

A fluted trunk spreading into buttresses at its foot. It forks 0.72 of the way up into five limbs. The crown is a set of leaf masses, and at lod0 single great leaves stand out of it. The origin is on the ground.

| feature | value / formula | source | how |
|---|---|---|---|
| Fork height | 0.72 H | LE:161 | L |
| Crown parameter | crown = 0.15 H | LE:162 | L |
| Trunk ring heights (lod0) | -2.5, 0, 1.6, 4.5, 10, 0.55 fork, 0.8 fork, fork. The trunk ends at the fork, 2.5 m below ground at the foot | LE:168 | L |
| Points round the trunk | 2·lobes at lod0, alternating ridge and furrow; lobes at lod1 (all ridges); 5 at lod2 | LE:167, LE:174 | L |
| Trunk radius | rr = r · (1 - 0.34·y⁺/fork) · flare · (1 for a ridge, 0.8 for a furrow) · (1.3 if y < 0) | LE:176 | L |
| Buttress flare | ridge: 1 + spread·e^(-y⁺/2.4); furrow: 1 + 0.26·spread·e^(-y⁺/2.4). The buttresses are the ridges (count = lobes); the flare falls by e every 2.4 m | LE:175 | L |
| Twist | 0.006 rad per metre | LE:173 | L |
| Limbs | 5, at azimuth a0 + 72°·k ± 0.25 rad; horizontal reach H·U(0.2, 0.3); end at fork + H·U(0.08, 0.15) | LE:164-165 | L |
| Limb tube | from 0.25 r out at y = fork - 3, to the limb end; radius 0.36 r to 0.12 r; 5 sides (lod0); lod0 and lod1 only | LE:183-185 | L |
| Crown masses | central mass at y = H - 0.8·crown, radius 1.15·crown; one per limb end, raised 0.25·crown, radius crown·U(0.8, 1.05); at lod0 three more at 0.55 of a limb end's position ±2 m, 0.35·crown lower, radius 0.7·crown | LE:164, LE:186-188 | L |
| A mass's shape | ellipsoid rx = rz = 1.1·rad, ry = 0.66·rad; points jittered ±14 % | LE:126, LE:131-132 | L |
| Great leaves (lod0) | 2 per limb-end mass (10 in all); size U(2.6, 3.8); three lobes, length 1.0·size, width ±0.5·size, droop up to 0.22·size | LE:191-196, LE:145 | L |
| AO | (0.8, -1.0, 9.0) | LE:197 | L |
| Colours | ridges `BARK_LIGHT`, furrows `BARK_DARK`, mixed 35–65 % with `BARK`, ×0.78 at the ground rising to ×1 at 8 m; limbs `BARK` to `BARK_DARK`; masses `LEAF_DEEP` underneath, `LEAF_DARK` to `LEAF_LIGHT` going up, `LEAF_LIGHT` on top; leaves mix(`LEAF`, `LEAF_LIGHT`) with back mix(`LEAF_DARK`, `LEAF`, 0.4) | LE:128-149, LE:178, LE:185 | L |
| Where the decks attach | **not in the kit**: no brackets, collars or platform on any tree | LE:152-197 | A |
| Deck height on the trunk (layout) | nominally 24 m: the decks are at plaza-centre ground + 24, and each tree stands on its own ground. In the generated `tools/matanui/out/structures.json` (gitignored, may be stale) `Y` = 28.69 and the tree feet are at 1.88 – 5.40, so the decks meet the trunks at **23.3 – 26.8 m** | ST:624-625, ST:649, ST:703, ST:718 | L/C |
| Tree placement (layout) | plaza trees 21.6 m from the plaza centre (`RP` + 2.6, i.e. 2.6 m outside its rim); lesser-deck trees 2.4 m beyond their deck's rim. Colliders: great tree r 4.9; `tree_a`/`tree_b` 1.12 r (3.36 and 2.91) | ST:650, ST:700-704, ST:715-719 | L |

### tree_great (LE:435: H 70.0, r 4.5, lobes 7, spread 0.9)

| feature | value (m) | source | how |
|---|---|---|---|
| Nominal trunk thickness | 9.0 (2r) | docstring LE:23 | L |
| Fork; crown parameter | 50.4; 10.5 | LE:161-162 | C |
| Trunk radius, ridge / furrow (lod0 rings) | y -2.5: 11.12 / 5.78; y 0: **8.55** / 4.44; y 1.6: 6.51 / 3.99; y 4.5: 4.97 / 3.62; y 10: 4.26 / 3.37; y 27.72: 3.66 / 2.93; y 40.32: 3.28 / 2.62; y 50.4 (fork): 2.97 / 2.38 | LE:175-176 | C |
| Width across the trunk | with 7 lobes a ridge faces a furrow, so tip-to-tip = ridge + furrow: 13.0 at the ground, 6.8 at 24 m | LE:167-174 | C |
| Trunk at deck height (24 m) | ridge r 3.78, furrow r 3.02 (7.57 / 6.04 if doubled) | LE:176 | C (mesh linear between the rings at 10 and 27.72) |
| Trunk at 23.3 / 26.8 m | ridge r 3.81 / 3.69 | | C |
| Height where the ridge radius equals the nominal 4.5 | ≈ 8.1 | | C |
| Buttress reach at the ground | 8.55 from the axis (7 ridges) | | C |
| Limbs (drawn) | reach 15.16 – 18.72; rise above the fork 6.45 – 10.14; end masses r 8.90 – 10.71; tube r 1.62 to 0.54, starting at y 47.4 | LE:164, LE:185 | E/C |
| Central crown mass | centre y 61.6; r 12.08, so an ellipsoid 13.28 wide (half) and 7.97 tall (half) | LE:186, LE:126 | C |
| Crown (masses + leaves) | y 49.75 – 70.24, **20.5 deep**; reaches up to 28.66 from the axis; x -24.48 to 23.22, z -28.30 to 24.59 | | E |
| Total height | 70.24 (nominal 70) | KB | M |
| Size; triangles | 47.70 × 72.74 × 52.90; 798/230/80 | KB | M |

### tree_a (LE:436: H 62.0, r 3.0, lobes 6, spread 1.7)

| feature | value (m) | source | how |
|---|---|---|---|
| Nominal trunk thickness | 6.0 (2r) | docstring LE:24 | L |
| Fork; crown parameter | 44.64; 9.3 | | C |
| Trunk radius, ridge / furrow | y -2.5: 10.53 / 4.50; y 0: **8.10** / 3.46; y 1.6: 5.55 / 2.91; y 4.5: 3.65 / 2.48; y 10: 2.85 / 2.23; y 24.55: 2.44 / 1.95; y 35.71: 2.18 / 1.75; y 44.64: 1.98 / 1.58 | LE:175-176 | C |
| Across the ridges at the ground | 16.2 (6 lobes: ridges face each other) | | C |
| Trunk at 24 m | ridge 2.455, furrow 1.962 (4.91 / 3.92 across) | | C |
| Height where the ridge radius equals the nominal 3.0 | ≈ 8.9 | | C |
| Limbs | reach 13.16 – 17.53; rise 5.19 – 8.56; end masses r 7.48 – 9.17; tube r 1.08 to 0.36 from y 41.64 | | E/C |
| Central crown mass | centre y 54.56; r 10.70 (11.76 / 7.06) | | C |
| Crown | y 42.28 – 61.62, **19.3 deep**; reaches up to 26.75 | | E |
| Total height | 61.62 (nominal 62) | KB | M |
| Size; triangles | 47.12 × 64.12 × 47.95; 770/222/80 | KB | M |

### tree_b (LE:437: H 56.0, r 2.6, lobes 6, spread 1.7)

| feature | value (m) | source | how |
|---|---|---|---|
| Nominal trunk thickness | 5.2 (2r) | docstring LE:24 | L |
| Fork; crown parameter | 40.32; 8.4 | | C |
| Trunk radius, ridge / furrow | y -2.5: 9.13 / 3.90; y 0: **7.02** / 3.00; y 1.6: 4.80 / 2.52; y 4.5: 3.15 / 2.14; y 10: 2.44 / 1.92; y 22.18: 2.11 / 1.69; y 32.26: 1.89 / 1.51; y 40.32: 1.72 / 1.37 | LE:175-176 | C |
| Across the ridges at the ground | 14.0 | | C |
| Trunk at 24 m | ridge 2.074, furrow 1.659 (4.15 / 3.32 across) | | C |
| Height where the ridge radius equals the nominal 2.6 | ≈ 8.8 | | C |
| Limbs | reach 11.72 – 15.33; rise 5.21 – 7.84; end masses r 7.34 – 8.56; tube r 0.94 to 0.31 from y 37.32 | | E/C |
| Central crown mass | centre y 49.28; r 9.66 (10.63 / 6.38) | | C |
| Crown | y 38.75 – 55.66, **16.9 deep**; reaches up to 24.23 | | E |
| Total height | 55.66 (nominal 56) | KB | M |
| Size; triangles | 43.65 × 58.16 × 45.36; 770/222/80 | KB | M |

## Deck builder (`deck_main`, `deck_a`, `deck_b`) (LE:200-234)

A woven deck. Its flat top (y = 0) is woven in rings and spokes and has a bound edge raised round it. It is dark underneath, and branch beams run under it out past the edge. The origin is on its top.

| feature | value (m) | source | how |
|---|---|---|---|
| Top | y = 0 | LE:202, LE:217 | L |
| Sectors | 28 / 16 / 10 if radius > 14 (only `deck_main`); otherwise 18 / 12 / 8. Colours `DECK` and `DECK_LIGHT` alternate (±5 %) | LE:207-216 | L |
| Weave rings (lod0) | at 0, 0.28, 0.52, 0.76, 0.94, 1.0 × R | LE:209 | L |
| Bound edge | the outer band, 0.94 R to R, slopes up from y 0 to **0.20** at the rim; `DECK_DARK`. lod2 has no raised edge | LE:213, LE:216-217, LE:222 | L |
| Side | from (R, +0.2) down to (0.97 R, -0.8) | LE:223-225 | L |
| Thickness | 0.8 below the top (`DECK_THICK`); 1.0 at the edge including the roll | LE:67, LE:225 | L/C |
| Underside | flat disc at y -0.8, radius 0.97 R, `DECK_UNDER` | LE:226 | L |
| Beams | 6 (big) or 4 at lod0; 3 or 2 at lod1; none at lod2. Each is a box from -R - 1.4 to R + 1.4, y -1.35 to -0.78, 0.6 wide (z ±0.3), turned a0 + π·k/m, so they cross at the centre | LE:227-233 | L |
| Beam size | length 2R + 2.8; depth 0.57; projects 1.4 past the rim; its bottom is 1.35 under the deck top | LE:232 | C |
| AO | none | LE:234 | L |
| Walkable disc (layout) | r = R - 0.25, collider thickness 0.8 | ST:675 | L |

| model | R | sectors lod0 | edge band width | beams (n × length) | underside r | KB size; tris | sources |
|---|---|---|---|---|---|---|---|
| deck_main (plaza) | 19.0 | 28 | 1.14 | 6 × 40.8 | 18.43 | 40.33 × 1.55 × 40.33 (y -1.35 to 0.20); 408/164/40 | LE:438; docstring LE:25; ST:626 `RP` = 19.0 |
| deck_a | 10.0 | 18 | 0.60 | 4 × 22.8 | 9.70 | 22.57 × 1.55 × 22.57; 264/120/32 | LE:439; ST:710 |
| deck_b | 8.0 | 18 | 0.48 | 4 × 18.8 | 7.76 | 18.06 × 1.55 × 18.06; 264/120/32 | LE:440; ST:695, ST:710 |

The bounds exceed 2R because of the beams. They fall short of a beam's full length because no beam lies on the x or z axis (C).

## walk_a (Le) (LE:253-271, LE:441)

A flat walkway piece running along z. Woven slats make a 0.3 m slab, with one post and two ropes on each side.

| feature | value (m) | source | how |
|---|---|---|---|
| Width | 6.0 (half-width 3.0) | LE:257 | L |
| Drawn length | 7.5 (half-length 3.5 + 0.25), so it overlaps the next piece by 0.5 | LE:257 | C (KB 7.50) |
| Slats | 7 / 3 / 1, each the full width and 7.5 / 7 = 1.071 long; contiguous; flat at y 0 | LE:258-262 | L/C |
| Thickness | 0.3: underside quad at y -0.3, side faces at x = ±3.0 | LE:264-267 | L |
| Posts | one per side at x = ±2.88 (3.0 - 0.12), z = -3.45; box 0.18 × 0.18, y -0.05 to 1.35 | LE:249-250, LE:268 | L/C |
| Rope heights | 0.72 and 1.28 (lod0); 1.28 only (lod1) | LE:269 | L |
| Ropes | along x = ±2.88 from z -3.75 to +3.75, sagging 0.12 at the middle; vertical strips 0.09 tall | LE:270 | L |
| Clear width between the ropes | 5.76 | | C (2 × 2.88) |
| Clear width between the posts' inner faces | 5.58 | | C (2 × (2.88 - 0.09)) |
| Post spacing along a walkway | one post per piece per side, so equal to the piece spacing: at most 7.0 (layout n = ceil(length / 7)) | ST:686-689 | C |
| Sag of the walkway itself | none: the walkway is level | ST:625 comment, LE:262 | A (only the ropes sag) |
| Ropes under the slats | none, although the docstring says "woven slats on two ropes" | LE:254 | A |
| Colours | slats `tone(DECK or DECK_LIGHT, 0.05)`; underside `DECK_UNDER`; sides `DECK_DARK`; posts `BARK`; ropes `ROPE` | LE:261-270 | L |
| Size; triangles | 6.00 × 1.65 × 7.50 (y -0.30 to 1.35); 72/48/2 | KB | M |
| Layout | from 0.9 inside one deck's rim to 0.9 inside the next; collider path width 6.0, thickness 0.4 | ST:684-690 | L |

## rail_a (LE:274-281, LE:442)

A 3 m length of a deck's rail: one post and two ropes. It runs along x with +z outward. There is no lod2.

| feature | value (m) | source | how |
|---|---|---|---|
| Nominal length | 3.0 (`RAIL_L`) | LE:65 | L |
| Drawn length | 3.08 (half-length 1.5 + 0.04) | LE:277 | C (KB 3.09) |
| Post | at x = -1.44; 0.18 × 0.18; y -0.05 to 1.35 (1.40 tall) | LE:278, LE:249-250 | L/C |
| Rope heights | 0.72 and 1.28 (lod0); 1.28 (lod1); sag 0.10 at the middle; strips 0.09 | LE:279-280 | L |
| Post spacing | 3.0 (one per piece). The layout scales pieces 0.75 – 1.3, so 2.25 – 3.9 (generated output: 0.887 – 1.3) | ST:749 | L/C |
| Size; triangles | 3.09 × 1.40 × 0.18; 26/18 | KB | M |
| Layout | at R - 0.3 round each deck. Gaps: for a walkway, half-angle arcsin(3.25 / rr); for a trunk, arcsin(3.3 / (R + 2.5)) | ST:735-737 | L |

## ramp_a (LE:284-310, LE:443)

A twelfth of a turn of the ramp round the great trunk. The origin is on the trunk's axis, at the height of the piece's lower end. It turns counter-clockwise seen from above.

| feature | value (m) | source | how |
|---|---|---|---|
| Inner radius; outer radius | 5.5; 11.5 | LE:66 | L |
| Width | 6.0 | | C (11.5 - 5.5; docstring LE:29) |
| Arc per piece | 30° (1/12 turn). Drawn from -0.02 rad to arc + 0.02 rad, so it overlaps its neighbours by 0.02 rad (≈1.15°) at each end | LE:66, LE:294 | L |
| Rise per piece | 1.425, linear in angle | LE:66, LE:295 | L |
| Rise per full turn | 17.1 | | C (12 × 1.425) |
| Arc length and slope at r = 5.5 (inner) | 2.88; 0.495 (26.3°) | | C (rise / (arc·r)) |
| Arc length and slope at r = 8.5 (middle) | 4.45; **0.320 (17.8°)** | ST:788 (`ramp_slope` = `RISE` / (`ARC`·`R_MID`)) | C |
| Arc length and slope at r = 11.5 (outer) | 6.02; 0.237 (13.3°) | | C |
| Thickness | 0.45 (underside y -0.45; inner and outer side faces) | LE:300-302 | L |
| Rail | outer edge only. Post at r = 11.35 at the piece's start (0.18 square, 1.40 tall). Ropes 0.72 and 1.28 above the deck along r = 11.35, drawn as 2 chords | LE:303-307 | L |
| Inner rail | none | | A |
| Strut (lod0) | 4-sided tube from (r 10.5, mid-arc, y -0.45) to (r 3.9, mid-arc, y = rise/2 - 4.2 = -3.49); radius 0.20 to 0.26 | LE:308-309 | L/C |
| Size; triangles | 7.86 × 6.46 × 6.18 (x 3.64 to 11.50, y -3.71 to 2.75); 58/34/2 | KB | M |
| Layout | n = ceil((`Y` - tree ground) / 1.425). With the nominal 24 m that is **17 pieces, 24.2 m, 1.42 turns**; the generated output also has 17. The ramp ends in a 3.5 m level run onto the landing `deck_b`. Collider path width 6.0, thickness 0.6 | ST:651-667, ST:695 | L/C |
| Clearance from the great trunk | at 24 m the ridge radius is 3.78, leaving 1.72 to the inner edge. Below about 3.5 m the buttress ridges reach past the inner edge's 5.5 m (8.55 at the ground) | LE:66, LE:176 | C |

## Hut builder (`hut_a`, `hut_b`, `hut_hang_a`) (LE:335-377)

A beehive hut. It is round and tall, widest a third of the way up and wound in coils of russet fibre, with a tuft at its tip. Each opening is a dark disc, some with a basket ledge beneath. Standing huts have their origin at the foot. A hung hut's origin is where its vine is tied.

| feature | value / formula | source | how |
|---|---|---|---|
| Profile below 0.35 H | rad(t) = R·(lo + (1 - lo)·sin(t/0.35 · 90°)^p); lo = 0.84 and p = 1 when standing; lo = 0.3 and p = 0.6 when hung | LE:347-350 | L |
| Profile above 0.35 H | rad(t) = R·cos((t - 0.35)/0.65 · 90°)^0.72, reaching 0 at the tip | LE:351 | L |
| Widest point | R, at 0.35 H | LE:347-351 | C |
| Rings and sides | 11 rings at lod0 (t = 0, .1, .22, .35, .48, .6, .71, .81, .9, .96, 1); 12 / 8 / 6 sides | LE:343-344 | L |
| Standing foot | the first ring is lowered to y = -0.6, inside the 0.8 m deck | LE:353-355 | L |
| Tuft (lod0/1) | 4-sided spike from tip - 0.25 to tip + 0.70; foot 0.44 × 0.44 | LE:366 | L |
| Openings | dark 9-gon discs (`paint` `VOID`) of diameter `size`, 0.07 outside the surface; decorative, not enterable | LE:313-321 | L |
| Basket ledge | lip 0.62·size below the opening's centre and 0.1 back; 1.24·size wide; reaches 0.72·size out; its lowest point a further 0.34·size down; colour `BASKET` | LE:325-332 | L |
| Opening 1 (every hut) | at 0.24 H, facing -z; size min(1.5, 0.5 R); with a ledge | LE:367-368 | L |
| Opening 2 (R > 2.5 only) | at 0.56 H; azimuth -90° + 1.25 rad = -18.4°; size 1.05; with a ledge | LE:369-370 | L/C |
| Opening 3 (R > 2.5, lod0 only) | at 0.44 H; azimuth -90° - 2.1 rad = -210.3° (≡ 149.7°); size 0.9; no ledge | LE:371-372 | L/C |
| Colours | coil bands `RUSSET`, `RUSSET_LIGHT` and mix(`RUSSET`, `RUSSET_DARK`, 0.55) in turn (±6 %); tuft and hung bottom `RUSSET_DARK`; vine `VINE` | LE:358-374 | L |
| AO | standing: (0.82, y0 - 0.5, y0 + 0.5 H); hung: none | LE:377 | L |
| Door, interior, lit window | none | | A |

### hut_a (LE:444: R 2.9, H 8.2)

| feature | value (m) | source | how |
|---|---|---|---|
| Diameter; height to the tip | 5.8; 8.2 | LE:444; docstring LE:31 | L |
| Radius at the foot | 2.436 at y -0.6 | | C (0.84 R) |
| Widest radius | 2.9 at y 2.87 | | C |
| Top of the tuft | 8.9 | | C (KB y max 8.90) |
| Overall height | 9.5 (y -0.6 to 8.9) | KB | M |
| Opening 1 (-z) | centre y 1.968; Ø 1.45; bottom (sill) **1.243**, top 2.693 | LE:368 | C |
| Ledge under opening 1 | lip y 1.069; 1.80 wide; 1.04 out; lowest point y 0.576 | LE:326-329 | C |
| Opening 2 | centre y 4.592; Ø 1.05 (4.067 – 5.117) | LE:370 | C |
| Ledge under opening 2 | lip y 3.941; 1.30 wide; 0.76 out | | C |
| Opening 3 | centre y 3.608; Ø 0.90 (3.158 – 4.058) | LE:372 | C |
| Size; triangles | 6.09 × 9.50 × 6.76; 269/108/34 (`fibre` 248, `paint` 21) | KB | M |
| Layout | on the lesser decks, opening toward the deck's middle; collider r 2.755 (0.95 R), top deck + 8.2 | ST:721-726 | L |

### hut_b (LE:445: R 2.3, H 6.4)

| feature | value (m) | source | how |
|---|---|---|---|
| Diameter; height to the tip | 4.6; 6.4 | LE:445; docstring LE:31 | L |
| Radius at the foot | 1.932 | | C |
| Top of the tuft | 7.1 | | C (KB) |
| Overall height | 7.7 | KB | M |
| Openings | only one (R ≤ 2.5): centre y 1.536; Ø 1.15 (0.961 – 2.111) | LE:368 | C |
| Ledge | lip y 0.823; 1.43 wide; 0.83 out; lowest point y 0.432 | | C |
| Size; triangles | 4.60 × 7.70 × 5.35; 247/100/32 (`paint` 7) | KB | M |
| Layout | collider r 2.185, top deck + 6.4 | ST:722-726 | L |

### hut_hang_a (LE:446: R 2.2, H 6.0, hang 7.0)

| feature | value (m) | source | how |
|---|---|---|---|
| Diameter; body height | 4.4; 6.0 | LE:446 | L |
| Body extent | y -13.0 to -7.0 (y0 = -hang - H) | LE:345, LE:364 | C |
| Bottom | flat disc of r 0.66 (0.3 R) at y -13.0 | LE:349, LE:360-362 | C |
| Top of the tuft | -6.3 | LE:366 | C |
| Vine | ribbon 0.2 wide from y -6.6 (tip + 0.4) to the tie point (0, 0, 0), bowing 0.12 at y -3.5 (tip + hang/2); lod0 adds a second, crossed ribbon. 6.6 visible | LE:373-376 | L/C |
| Opening | centre y -11.56; Ø 1.10 (-12.11 to -11.01), -z | LE:368 | C |
| Ledge | lip y -12.242; 1.36 wide; 0.79 out; lowest point y -12.616 | | C |
| Length below the tie | **13.0** | | C (KB y min -13.0) |
| Size; triangles | 4.40 × 13.00 × 5.05; 275/116/46 | KB | M |
| Layout | tied at `Y` - `THICK`, the deck underside 0.8 below its top. So the bottom is **13.8 below the deck top**, about 10.2 above the plaza's ground with the nominal 24 m. Hung under the plaza at `RP` - 3.2 = 15.8 from its centre, and under the lesser decks at R - 2.6 | ST:754-762 | L/C |

## vine_a (LE:380-390, LE:447)

Loops of vine hanging between points on a line. The origin is where they hang from. There is no lod2.

| feature | value (m) | source | how |
|---|---|---|---|
| Loops (x0 → x1, drop), lod0 | (-4.2 → 0.4, 3.6); (-0.8 → 4.4, 5.2); (-3.0 → 3.2, 2.2). lod1 has the first two | LE:384 | L |
| Span lengths | 4.6, 5.2, 6.2 | | C |
| Shape | y = -drop·4t(1 - t) - 0.1; z bows 0.3·sin(πt) plus U(-0.25, 0.25); 7 / 4 segments | LE:385-388 | L |
| Ribbon width | 0.2 (in the x-y plane) | LE:389 | L |
| Colour | `tone(VINE, 0.2)` | LE:389 | L |
| Size; triangles | 8.79 × 5.26 × 0.48; 84/32 | KB | M |
| Layout | under the plaza at `Y` - 0.8 | ST:758 | L |

## vine_b (LE:393-403, LE:448)

A curtain of vines hanging straight. There is no lod2.

| feature | value (m) | source | how |
|---|---|---|---|
| Vine count | 7 / 4 | LE:397 | L |
| Positions and lengths | x U(-2.6, 2.6); z U(-0.4, 0.4); length U(4, 11), drawn 4.65 – 10.29; sway at the foot ±0.5 | LE:398-399 | L/E |
| Ribbon width | 0.18 | LE:400 | L |
| Leaves (lod0) | a great leaf of size 1.1 at the middle of every other vine | LE:401-402 | L |
| Size; triangles | 4.74 × 10.29 × 1.75; 104/32 | KB | M |

## chimes_a (LE:406-421, LE:449)

A bent frame hung with chimes: a bowed pole with five wooden tubes on cords. There is no lod2.

| feature | value (m) | source | how |
|---|---|---|---|
| Bow | x -1.7 to +1.7 (3.4 span); y = 2.7·sin(πt)^0.8, so the apex is **2.7**; 9 / 5 points | LE:410 | L |
| Pole | tube r 0.07, 3 sides | LE:411-412 | L |
| Foot | none: the bow's ends simply rest at y 0 | LE:410 | A (the docstring says "on a foot") |
| Chime positions | x = -0.95, -0.475, 0, 0.475, 0.95 (0.475 apart) | LE:413 | L |
| Cords | 0.45 long, 0.03 wide | LE:416 | L |
| Tubes | lengths 1.0, 1.45, 0.8, 1.25, 0.95; r 0.085, 5 sides (lod0; flat strips 0.17 wide at lod1) | LE:415, LE:418-420 | L |
| Tube bottoms | 0.437, 0.593, 1.450, 0.793, 0.487 | LE:414-418 | C |
| Colours | `BARK` to `BARK_DARK`; `ROPE`; `tone(CHIME, 0.08)` | LE:412-420 | L |
| Size; triangles | 3.51 × 2.78 × 0.16; 118/64 | KB | M |
| Layout | collider box half 1.8 × 0.25, top deck + 2.7 | ST:776 | L |

## leaf_a (LE:424-431, LE:450)

A spray of great lobed leaves over a deck's edge. There is no lod2.

| feature | value (m) | source | how |
|---|---|---|---|
| Leaf count | 5 / 3 | LE:428 | L |
| Stems | x U(-0.8, 0.8); y U(0.1, 0.9); pointing toward +z ±1.1 rad; tilted up 0 – 0.5 | LE:429-430 | L |
| Leaf size | U(1.4, 2.4) (length ≈ size; width ±0.5·size) | LE:430, LE:145 | L |
| Size; triangles | 3.16 × 1.01 × 2.21; 60/36 | KB | M |

**Absent from the Le kit:**
- the lift the sources describe (the ramp is the project's substitute, LE:17-19)
- ladders
- deck mounts on trunks
- ropes that suspend the decks ("suspended platforms": the decks have only beams)
- sag in walkways or decks
- an inner ramp rail
- hut doors, interiors or lit windows
- docks

---

# Discrepancies and uncertainties

1. **Ga gate, "8 m high in the clear" (GA:30):**
   - Nothing in the geometry sits at 8.0. The lintel's underside is at **8.6** (`GATE_H` + 0.6).
   - The drawn-up grille hangs lower: its cane tips reach **6.85** at lod0 and 7.10 at lod1, so the real clear height under the grille is 6.85 – 7.1.
   - The "6.5 m wide in the clear" holds only at y = 1.25. The clear width is 6.19 at ground level and **6.06** at the plinth (0.9 – 1.25), and widens to 7.0 at 8.2.
   - The layout's colliders leave 5.9 m (ST:396-397).
2. **Ga gate grille:** the comment at GA:283 says "two bars across them", but only one cross-bar is drawn (GA:289).
3. **Ga walkway, "7 m of walkway 6 m wide" (GA:29):**
   - `WALK_W` is used only by lod2, a 5.6 × 7.0 quad.
   - At lod0 and lod1 the leaves are 6.9 m wide at their middles and the piece is 12.9 m long (9.4 m blades on a 7 m pitch).
   - So the outline drifts between levels. `solids.py:637-640` already notes the 6.9 m / 5.5 m widths.
   - The walkway has no thickness (one-sided faces) and no rails.
4. **Ga mats:** `mat_b` is 9 × 11.25 nominal and 9 × 11.08 measured, against the docstring's "9 x 11". `mat_a` measures 7.88 against the docstring's "8". Both differences come from the polygon sampling.
5. **Ga rib hut:** the layout's collider top uses 1.2·hr (deck + 3.12) for every hut (ST:429). The rib hut is only 1.08·R = 2.808 tall.
6. **Ga sea level:**
   - With `SEA_LEVEL` 0 (`world.py:52`) and `DECK` 0.6 (ST:307), the pad's lowest lip point (local -0.42) is **0.18 m above** the sea, and the rim's outer foot (-0.15) is 0.45 above it.
   - That contradicts the comment at ST:339, "(its lip goes 0.15 m under the water)". The -0.15 there matches `rim_a`'s local foot, not a depth under the water.
   - Only the stem enters the water: its top is at +0.2 and it reaches -15.4.
   - I did not check how high the game actually draws its water.
7. **Ga sources:** the docstring cites huts "with a few round windows" (GA:9), but no windows are built. The pieces list does not claim any.
8. **Le trunks:** the docstrings' "9 / 6 / 5.2 m thick" are 2r.
   - The drawn ridge radius equals r only at about 8–9 m up.
   - At the ground the buttress ridges reach 8.55 / 8.10 / 7.02 m from the axis.
   - At deck height (24 m) the ridge radii are only 3.78 / 2.46 / 2.07.
   - The great tree has 7 lobes, so its ridges face furrows. Its tip-to-tip width is ridge + furrow, not 2 × ridge.
9. **Le tree heights:** nominally 70 / 62 / 56, measured 70.24 / 61.62 / 55.66, because the crown masses are jittered. The layout reads the measured heights from the GLB (ST:648).
10. **Le chimes:** the docstring says "a bowed pole on a foot" (LE:407), but there is no foot.
11. **Le walk_a:** the docstring at LE:254 says "woven slats on two ropes", but no ropes are drawn under the slats.
12. **Le layout collider thicknesses** differ from the drawn ones:
    - walkways: 0.4 in the layout (ST:690), 0.3 drawn
    - ramp: 0.6 (ST:667), 0.45 drawn
    - decks: 0.8, which matches `DECK_THICK`
13. **Le ramp and great trunk:**
    - Below about 3.5 m the great trunk's buttress ridges (up to 8.55 m from the axis) reach past the ramp's inner edge (5.5 m). Whether the lowest 2–3 ramp pieces cut into a ridge depends on the tree's random yaw (ST:649). This is an observation, not checked in a render.
    - Each piece's strut ends 3.9 m from the axis. That is about where the trunk's surface is (ridge radius 3.7–4.3).
14. **Le deck attachment** is not modelled. Where decks meet the trunks follows from the ground: the generated `tools/matanui/out/structures.json` (gitignored, may be stale) gives 23.3 – 26.8 m.
    - Around the plaza, trunks at 21.6 m from its centre leave 0.15 m (`tree_a`) or 0.53 m (`tree_b`) between the ridge and the 19.0 m rim at 24 m.
    - The beams (out to 20.4 m) may run into the trunks, depending on their yaw.
    - At the lesser decks, `tree_a` stands by `deck_b` (8 m) and overlaps its rim by 0.06 m. `tree_b` stands by `deck_a` (10 m) and leaves a 0.33 m gap. These are computed, not checked.
15. **Layout constants that restate the kits** all agree:
    - Ga, ST:306: `WALK_W` 6, `WALK_PITCH` 7, `RIM_L` 3; pad and hut radii at ST:328-334 and ST:425
    - Le, ST:626-628: `RP` 19, `WALK_W`, `WALK_PITCH`, `RAIL_L`, `THICK` 0.8, ramp 5.5 / 11.5 / 30° / 1.425; hut sizes at ST:722; tree radii at ST:701 and ST:716
    - Two collider radii are the layout's own and are not restated kit values: the great tree's 4.9 (ST:650), against the kit's r 4.5, and the 1.12 r used for the other trees.
16. **Nominal lengths vs. drawn:** pieces carry small overlaps on purpose, so their drawn length exceeds the nominal one:
    - `rim_a` 3.12 vs 3.0
    - `rail_a` 3.08 vs 3.0
    - Le `walk_a` 7.5 vs 7.0
    - `ramp_a` overshoots by ±0.02 rad
17. **Colours** above are the code's values before AO. `Build.parts` darkens the colours of pieces with an `ao` setting toward the ground. Those pieces are:
    - the gate
    - the leaf and rib huts
    - the trees
    - the standing Le huts
