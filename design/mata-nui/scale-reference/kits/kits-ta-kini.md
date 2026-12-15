# Dimensional reference: Ta-Koro (`koro_ta.glb`) and Kini-Nui (`kini_nui.glb`) kits

World unit = 1 m, +Y up. A model's origin is its middle on the ground (README.md:58-59). All values are lod0 unless a row says otherwise.

**Source abbreviations** (all relative to the repository root):
- `TA` = `tools/matanui/kits/kit_koro_ta.py`
- `KN` = `tools/matanui/kits/kit_kini_nui.py`
- `AR` = `tools/matanui/kits/arch.py`
- `L09` = `tools/matanui/09_structures.py` (layout; cited only as context, never as a kit dimension)
- `BOUNDS` = the measured `kit-bounds.txt` (this folder; `tools/matanui/scaleaudit/kitbounds.py`)

**"How obtained" tags**
- `const` / `literal`: a named constant or a literal argument in the code.
- `computed: …`: arithmetic on constants/literals, formula shown.
- `seeded`: drawn from the script's own seeded RNG (`np.random.default_rng(seed)`); value read off a numeric probe (below). Reproducible with the same numpy (run used numpy 2.5.3, Python 3.13.18).
- `verified`: checked numerically by the probe or by slicing the generated triangles.
- `absent`: the code does not build it.

**How the numbers were verified (read-only).** Two scripts, now `tools/matanui/scaleaudit/probe_ta_kini.py` and `slice_ta_kini.py`, run with `python3 -B` and `sys.dont_write_bytecode = True`, import the kit modules and call only the per-model functions (`wall`, `gate`, `hut`, … via `MODELS`), never `main()` / `write_glb`: `tools/matanui/scaleaudit/probe_ta_kini.py` logs every top-level `Build` call with its placement and prints per-material bounds; `tools/matanui/scaleaudit/slice_ta_kini.py` intersects the lod0 stone+paint triangles with lines to measure clear widths/heights. `git status` of the repo was clean before and after. Every model's probe bounds equal BOUNDS exactly (all 21 models).

## What the `arch.py` calls mean (needed to read the tables)

| call | meaning of its size arguments | source |
|---|---|---|
| `frustum(y0, y1, half0, half1, at0, at1)` | `half0`/`half1` are **half**-sizes (hx, hz) at y0 / y1; full size = 2 x half. Sides run straight between them (battered). `top=True` adds the upward face (`top_col`), `bottom` the downward one. | AR:95-111 |
| `box(x0, x1, y0, y1, z0, z1)` | **full** extents (it calls frustum with the halves). | AR:113-114 |
| `spike(y0, y1, half, tip, at)` | four-sided point: foot half-size `half` about `at` at y0, apex at `tip` at y1. | AR:116-122 |
| `prism(y0, y1, r0, r1, sides)` | regular polygon of circumradius r (vertices at r); across-flats = 2 r cos(pi/sides). | AR:124-143 |
| `pier(y0, y1, foot, top)` | upright block on an arbitrary convex outline. | AR:145-159 |
| `dome(y0, radius, height)` | ellipsoidal cap: radius at y0, apex at y0 + height. `bands` = shares of 90 degrees of latitude. | AR:161-181 |
| `window(x, y, z, w, h)` | (x, y) = middle of the **sill**; w = full width; h = full height including a round top of radius w/2. A flat pane 0.03 off the plane z: `glow` if lit, else a `paint` pane in the frame colour; lod0 adds a dark `paint` frame quad (w + 0.14) wide, from y - 0.07 to y + h + 0.042. **Not an opening.** | AR:184-207 |
| `slit(x, y, z, w, h)` | flat quad w x h from y to y + h, 0.02 off the face; default colour (0.05, 0.05, 0.05) `paint`. Used for slits, shut door leaves, door bars. | AR:209-214 |
| `doorway(x, y, z, w, h)` | flat `glow` quad w x h, **sill at y**, 0.02 off the face, colour `low` at the floor to `high` at the lintel. Docstring: "An open doorway onto a fire-lit room nobody can enter" - **no hole, no interior.** | AR:216-222 |
| `flame(x, y, z, size)` | two crossed `glow` blades, height = size, widest half-width 0.33 x size (lod0). Visual only. | AR:224-243 |
| `torch(x, y, z, facing)` | lod0: bracket box 0.18 wide from y - 0.5 to y + 0.05, standing 0.5 out of the face; bowl prism y .. y + 0.28, r 0.14 -> 0.30, 6 sides, centred 0.5 out (`paint`); flame at y + 0.24, size 1.15 (1.4 at lod1/2); `halo` on the wall r 2.1 centred y + 0.8 (lod<2). | AR:273-282 |
| `halo(...)` / `pool(...)` | additive light discs on a wall (0.06 off it) / on the ground. **Not solid.** | AR:245-271 |
| `parts(ao=(0.66, -0.6, 4.0))` | stone/paint vertex colours are darkened to 66 % at y <= -0.6, full by y = 4.0 (Ta-Koro default; Kini-Nui passes its own). | AR:285-301 |

**Colours.** Kits store sRGB (`src/js/world/structures.js:65`: `pow(vCol.rgb, vec3(2.2)); // (kits store sRGB)`). Hex below = round(255 x value). Each stone part's colour is also jittered by `tone()` (+-7 % Ta-Koro TA:65-67, +-5 % Kini-Nui KN:58-59) and darkened by the AO above, so a vertex is not exactly the constant.

**Walkability.** The geometry is described as built. The game walks only the decks L09 writes: for Ta-Koro **only the bridge path** (`width 9.0, thick 13.0, rail`, L09:218); for Kini-Nui `kini_top` (box half 14 x 14, crown 0.5, rail, L09:1104), `kini_stair` (half 7 x 6, rise 5.6, L09:1107) and `kini_bridge` (path width 6.0 = 2 x 3.5 - 1.0, thick 0.9, L09:1141). No deck exists on any wall, pylon, gate, hut or house top.

---

# Ta-Koro (`kit_koro_ta.py` -> `assets/world/kits/koro_ta.glb`, 16 models)

## Ta-Koro palette (TA:55-60, plus literals)

| name | value (sRGB 0..1) | hex | material / where used | source |
|---|---|---|---|---|
| DARK | (0.30, 0.29, 0.29) | #4c4a4a | stone: base courses, crags, pylon tier 1, spikes | TA:55 |
| MID | (0.41, 0.39, 0.39) | #696363 | stone: middle/upper tiers | TA:55 |
| LIGHT | (0.48, 0.455, 0.45) | #7a7473 | stone: ledges' sides, door surrounds, porch slab | TA:55 |
| LEDGE | (0.27, 0.26, 0.26) | #454242 | stone: the upward face of every ledge | TA:55 |
| SHELL | (0.75, 0.74, 0.72) | #bfbdb8 | paint: hut shell, lintel slab, pillar collar/flame top | TA:56 |
| SHELL_LINE | (0.42, 0.41, 0.40) | #6b6966 | paint: hut dome bands, jambs, porthole rings | TA:56 |
| SHELL_DARK | (0.20, 0.19, 0.19) | #333030 | paint: porthole eyes | TA:56 |
| AMBER | (0.906, 0.71, 0.204) | #e7b534 | glow: lit window panes | TA:57 |
| FIRE | (1.0, 0.45, 0.14) | #ff7324 | defined, **never used** (grep finds only TA:57) | TA:57 |
| EMBER | (0.86, 0.22, 0.06) | #db380f | glow: brazier ember disc | TA:57 |
| DOOR_LOW / DOOR_HIGH | (0.93, 0.42, 0.11) / (0.24, 0.08, 0.035) | #ed6b1c / #3d1409 | glow: open doorway, floor / lintel | TA:58 |
| TORCH_LIGHT | (0.50, 0.27, 0.07) | #804512 | halo: torch light on stone | TA:59 |
| FIRE_LIGHT | (0.60, 0.22, 0.06) | #99380f | halo: doorway/passage fire light | TA:59 |
| BRAZIER_LIGHT | (0.52, 0.33, 0.10) | #85541a | halo: brazier ground pool | TA:59 |
| VOID | (0.035, 0.03, 0.03) | #090808 | paint: bar across shut doors | TA:60 |
| LEAF | (0.16, 0.14, 0.13) | #292421 | paint: shut door leaves | TA:60 |
| window frame / unlit pane | (0.07, 0.065, 0.065) | #121111 | paint | AR:184 |
| slit default | (0.05, 0.05, 0.05) | #0d0d0d | paint: wall slits | AR:209 |
| torch bracket / bowl | (0.1, 0.09, 0.09) / (0.13, 0.12, 0.11) | #1a1717 / #211f1c | paint | AR:277-278 |
| flame core / body / tip | (1.0, 0.86, 0.42) / (1.0, 0.56, 0.12) / (0.9, 0.26, 0.05) | #ffdb6b / #ff8f1f / #e6420d | glow | AR:224 |
| pillar shaft | (0.5, 0.49, 0.48) | #807d7a | paint | TA:320, 322 |
| gate slab / teeth | (0.2, 0.19, 0.19) / (0.16, 0.15, 0.15) | #333030 / #292626 | paint | TA:259, 261 |
| brazier bowl | (0.14, 0.13, 0.13) | #242121 | paint | TA:338 |

Palette rationale comment: the reference screen's masonry #343434, #544e4d, #6d6462; shell #c0bcb7; window #e7b534; torch #9e6418; doorway fire #b55931; stored "a little above the picture's" (TA:52-54).

## Shared wall body (`wall_body`, used by wall_a, wall_b, wall_c, wall_d)

A straight section running along x; **inner face toward -z (village side), outer face toward +z** (TA:23); L09:180-187 turns it so +z points away from the village. A battered base course, two tiers, three projecting ledges, pointed crags on top. All stone.

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Section length (tiers) | 12.4 | TA:62 `WALL_L`; half 6.2 at TA:90-95 | const |
| Length at the ledges | 12.5 | TA:92, 94, 96 (`hl + 0.05`) | computed: 2 x (6.2 + 0.05) |
| Foot depth below origin | 1.6 | TA:91 (y0 = -1.6) | literal |
| Thickness at the foot (y = -1.6) | 3.20 | TA:62 `WALL_T` | const |
| Base course, y -1.6 -> 2.4 | 3.20 -> 2.76 thick | TA:91 | computed: 2 x 1.6 -> 2 x (1.6 - 0.22) |
| **Thickness at ground (y = 0)** | **3.024** | TA:91 | computed: half = 1.6 - 0.22 x (1.6 / 4.0) = 1.512; verified by slicing |
| Ledge 1, y 2.4 -> 2.75 (0.35 thick) | 3.44 deep (12.5 long) | TA:92 | computed: 2 x (1.6 + 0.12) |
| Middle tier, y 2.75 -> 6.6 | 2.60 -> 2.30 thick | TA:93 | computed: 2 x (1.6 - 0.3), 2 x (1.6 - 0.45) |
| Ledge 2, y 6.6 -> 6.95 | 3.00 deep | TA:94 | computed: 2 x (1.6 - 0.1) |
| Upper tier, y 6.95 -> 9.7 | 2.10 -> 1.84 thick | TA:95 | computed: 2 x (1.6 - 0.55), 2 x (1.6 - 0.68) |
| Top ledge, y 9.7 -> 10.0 | 2.50 deep x 12.5 long, flat top at **y = 10.0** | TA:96 | computed: 2 x (1.6 - 0.35) |
| Wall height to its top ledge | 10.0 | TA:96; docstring TA:24 "10 m to its upper ledge" | literal (matches docstring) |
| Crags on top: count | 5 / 3 / 2 (lod0/1/2) | TA:99 | literal |
| Crag x positions | linspace(-4.9, 4.9, n) + U(-0.4, 0.4) | TA:100 | computed: +-(6.2 - 1.3); seeded jitter |
| Crag foot | 2w along x x 1.5 across (z +-0.75), w = U(0.9, 1.5) x (1, 1.3, 1.7)[lod] -> 1.8-3.0 m wide at lod0 | TA:103-104 | literal + seeded |
| Crag height above y = 10 | U(1.4, 3.3) (frustum to 0.45 h, then a spike) | TA:103-105 | seeded |
| Highest crag point | wall_a 12.977, wall_b 13.197, wall_c 13.138, wall_d 13.069 | TA:105 | seeded, verified (= BOUNDS y max) |
| Free flat strip on the top | 0.5 each side of the crags (z 0.75 -> 1.25 and -0.75 -> -1.25); along x the lod0 crags cover almost all of the 12.5 m (wall_a: gaps of 0.37, 0.01, 0.55, 0.06 m between crag feet) | TA:96, 104 | computed from the seeded crag feet |
| Parapet / battlement / walkway on top | **absent** (no parapet, merlons, stair or ramp; the top is a 2.5 m ledge carrying crags) | TA:88-106 | absent |
| Upper window row (inner face) | sill y = 7.45 + U(-0.4, 0.4); w 0.56; h 1.9 x U(0.85, 1.15) = 1.615-2.185; x jitter U(-0.25, 0.25); round-topped | TA:70, 78, 85, 117/155/164 | literal + seeded |
| Upper window plane | z = -1.05 (pane at -1.08) | TA:113 `zi = -(WALL_T/2 - 0.55)` | computed |
| Share of windows left unlit | probability `dark` = 0.22 (default) | TA:70, 77 | literal |
| Lod2 window | one pane per pair, w 0.952, h 2.28 | TA:79-82 | computed: 0.56 x 1.7, 1.9 x 1.2 |
| Outer slits, upper | 0.22 wide x 1.5 high, y 7.6 -> 9.1, plane z = +1.05 | TA:113, 121 | literal |
| Materials / colours | stone; base DARK, tiers MID, ledge 1 MID, ledges 2-3 LIGHT, ledge tops LEDGE, crags DARK (`courses = 0`: one stone each) | TA:91-106 | literal |

## wall_a

Plain section (TA:24, 115-124); lit windows on the inner (-z) face, slits on the outer (+z) face.

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Upper windows | 5 at x -4.6, -3.3, 0.4, 1.6, 4.3; sills 7.22-7.81, heights 1.72-2.10; all 5 lit | TA:117 | literal + seeded, verified |
| Lower windows (lod<2) | 2 at x -2.6, 3.4; sill 3.6 + U(-0.4, 0.4) (3.74, 3.35); plane z = -1.3; dark 0.4 -> the x 3.4 one is unlit | TA:114, 119 | literal + seeded, verified |
| Outer slits, upper (lod<2) | 3 at x -3.8, 0.2, 4.1 | TA:120-121 | literal |
| Outer slits, lower (lod0) | 4 at x -4.6, -1.5, 1.6, 4.7; 0.20 x 1.7, y 3.6 -> 5.3, plane z = +1.3 | TA:123-124 | literal |
| Doors | **absent** | - | absent |
| Overall bounds | 12.77 x 14.58 x 3.44 (x min -6.521: a crag overhangs the end; z +-1.72: ledge 1) | BOUNDS | verified |
| Materials (lod0 tris) | stone 114, paint 33, glow 30 | BOUNDS | verified |

## wall_b

Section with a dwelling built into its inner face, **door shut** (TA:25, 125-158). Dwelling front sits at `fz = -(WALL_T/2 + 1.7) = -3.3` (TA:127).

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Dwelling front block | y -0.4 -> 4.6; 7.2 (x) x 1.9 (z) at foot (z -3.40 .. -1.50) -> 6.8 x 1.8 at top (z -3.25 .. -1.45) | TA:128 | computed: half (3.6, 0.95) at z fz + 0.85 -> (3.4, 0.9) at fz + 0.95 |
| Dwelling foot depth | 0.4 | TA:128 | literal |
| Projection from the wall's inner face at y = 0 | 1.876 | TA:128, 91 | computed: front face z = -3.4 + 0.15 x 0.4/5.0 = -3.388; minus wall face -1.512 |
| Dwelling ledge | y 4.6 -> 4.95; 7.8 x 2.3 at z -2.4 | TA:129 | computed: half (3.9, 1.15) |
| Dwelling roof cap | y 4.95 -> 5.7 (flat top), 6.4 x 1.6 -> 4.4 x 1.1 | TA:130 | computed: half (3.2, 0.8) -> (2.2, 0.55) |
| Dwelling height | 5.7 | TA:130 | literal |
| Door surround (lod<2) | y 0 -> 2.9; 2.5 wide x 0.28 deep; centred x = -0.2, z = -3.42 (front face -3.56) | TA:132, 134 | computed: half (1.25, 0.14) at fz - 0.12 |
| **Door (shut leaf)** | 1.50 wide x 2.45 high, **sill 0.05** (head 2.50), LEAF paint, at z = -3.58; not an opening | TA:137 | literal |
| Door bar (lod0) | 1.1 x 0.12 at y 1.15, VOID | TA:139 | literal |
| Lod2 door | none; a lit window 1.2 x 1.9 at x 2.3, sill 1.5 instead | TA:154 | literal |
| Torch (lod<2) | at x 1.5, y 3.3 (bracket 2.8-3.35, bowl 3.3-3.58), plane z = -3.5; light halo r 2.1 | TA:140, AR:273-282 | literal |
| Dwelling windows | 2 at x 2.3, -2.5; sill 1.5 + U(-0.4, 0.4) (1.37, 1.55); w 0.60; h 1.5 x U(0.85, 1.15) (1.53, 1.68); dark 0.15; both lit | TA:141 | literal + seeded, verified |
| Upper wall windows | 4 at x -3.9, -2.7, 1.2, 3.6; all lit | TA:155 | literal + seeded, verified |
| Outer slits (lod<2) | 2 at x +-3.9 (0.22 x 1.5, y 7.6) | TA:157-158 | literal |
| Interior | **absent** | - | absent |
| Overall bounds | 12.74 x 14.80 x 6.09 (z min -4.373 = torch flame glow; stone z min -3.56) | BOUNDS | verified |

## wall_c

Section with a **buttress on its outer (+z) face** and slits (TA:26, 159-168).

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Buttress body | y -1.6 -> 6.0; 3.8 (x) x 3.0 (z 0.8 .. 3.8) at foot -> 2.9 x 1.8 (z 0.85 .. 2.65) at top | TA:161 | computed: half (1.9, 1.5) at z 2.3 -> (1.45, 0.9) at z 1.75 |
| Buttress projection beyond the outer face at y = 0 | 2.05 | TA:161, 91 | computed: 3.8 - 1.15 x 1.6/7.6 = 3.558; minus 1.512 |
| Buttress ledge | y 6.0 -> 6.35; 3.2 x 2.0 (z 0.75 .. 2.75) | TA:162 | computed: half (1.6, 1.0) at z 1.75 |
| Buttress spike | y 6.35 -> 9.4; foot 2.6 x 1.4 at z 1.65; tip at (0.3, 1.1) | TA:163 | computed: half (1.3, 0.7) |
| Upper windows | 4 at x -4.4, -1.2, 0.1, 4.2; the x 4.2 one unlit | TA:164 | literal + seeded, verified |
| Lower window (lod<2) | 1 at x 3.1, sill 3.6 + jitter (3.36), z = -1.3; lit | TA:166 | literal + seeded, verified |
| Outer slits (lod<2) | 4 at x -4.4, -3.0, 3.0, 4.4 | TA:167-168 | literal |
| Doors | **absent** | - | absent |
| Overall bounds | 12.50 x 14.74 x 5.52 (z max 3.8 = buttress foot at y -1.6, buried) | BOUNDS | verified |

## wall_d

Section with a dwelling whose **doorway "stands open" on a fire-lit room** under a porch slab (TA:27, 142-149). Same dwelling block, ledge and roof as wall_b (TA:128-130); door axis at x = 0.9 (TA:132).

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Dwelling block / ledge / roof | as wall_b (7.2 x 1.9 -> 6.8 x 1.8, ledge 4.6-4.95, roof to 5.7) | TA:128-130 | as wall_b |
| Door surround (lod<2) | y 0 -> 2.9; 2.5 x 0.28; centred x = 0.9, z = -3.42 | TA:134 | computed |
| **Doorway** (lod<2) | 1.50 wide x 2.45 high, **sill 0.05** (head 2.50), glow quad at z = -3.58, DOOR_LOW -> DOOR_HIGH. Looks open; **flat, nothing behind it** ("no interior is built", TA:143) | TA:144, AR:216-222 | literal |
| Doorway at lod2 | 1.90 x 2.60, sill 0.05 | TA:152 | literal |
| Fire-light pool on ground (halo) | r 3.0 at (0.9, 0.07, -5.5) | TA:145 | literal; z = fz - 2.2 |
| **Porch slab** | x -0.6 .. 2.4 (3.0 wide) x z -5.05 .. -3.4 (1.65 deep), y 3.0 -> 3.25 (0.25 thick), stone LIGHT / LEDGE top | TA:146 | computed: dx +- 1.5; fz - 1.75 .. fz - 0.1 |
| Porch posts | 2, y 0 -> 3.0, square 0.40 -> 0.32, at x -0.4 and 2.2, z -4.8; DARK stone | TA:147-148 | computed: half 0.2 -> 0.16 at dx +- 1.3, fz - 1.5 |
| Clear width between posts | 2.20 at foot, 2.28 at top | TA:148 | computed: 2.6 - 0.4; verified by slicing |
| Clear height under the slab | 3.0 | TA:146 | literal; verified |
| Dwelling window | 1 at x -2.2, sill 1.6 + jitter (1.83), 0.60 x 1.59; lit | TA:149 | literal + seeded, verified |
| Upper wall windows | 4 at x -3.9, -2.7, 1.2, 3.6; **3 of 4 unlit** at this seed | TA:155 | seeded, verified |
| Outer slits (lod<2) | 2 at x +-3.9 | TA:157-158 | literal |
| Overall bounds | 12.82 x 14.67 x 10.07 (z min -8.353 = fire-light pool; stone z min -5.05 = porch slab) | BOUNDS | verified |

## pylon_a and pylon_b

Tapering square towers at the wall's joints: three tiers, two ledges, a point offset like a crag (TA:28, 172-192). Windows on the inner (-z) face and both side (+-x) faces; **none on +z**. Stone, paint (frames), glow (panes).

Formulas (H = height, b = `base` half-size): y1 = 0.42 H, y2 = 0.68 H, y3 = 0.8 H (TA:176).

| feature | pylon_a (H 17.0, b 2.3) | pylon_b (H 20.5, b 2.6) | source | how obtained |
|---|---|---|---|---|
| H, b | 17.0, 2.3 | 20.5, 2.6 | TA:424-425, 172 | literal |
| Foot depth | 1.6 | 1.6 | TA:177 | literal |
| Tier 1: y -1.6 -> y1, square 2b -> 1.68b | -> 7.14; 4.60 -> 3.864 | -> 8.61; 5.20 -> 4.368 | TA:177 | computed |
| Width at ground (y = 0) | 4.465 | 5.070 | TA:177 | computed: 2 x (b - 0.32 b x 1.6/(y1 + 1.6)) |
| Ledge: y1 -> y1 + 0.4, 1.88b | 7.14-7.54; 4.324 | 8.61-9.01; 4.888 | TA:178 | computed |
| Tier 2: -> y2, 1.56b -> 1.28b | 7.54-11.56; 3.588 -> 2.944 | 9.01-13.94; 4.056 -> 3.328 | TA:179 | computed |
| Ledge: y2 -> y2 + 0.35, 1.48b | 11.56-11.91; 3.404 | 13.94-14.29; 3.848 | TA:180 | computed |
| Tier 3: -> y3, 1.2b -> 1.0b | 11.91-13.6; 2.76 -> 2.30 | 14.29-16.4; 3.12 -> 2.60 | TA:181 | computed |
| Spike: y3 -> H, foot 1.0b square | 13.6 -> 17.0 | 16.4 -> 20.5 | TA:182 | computed; tip offset seeded |
| Windows (lod0/1): w x h | 0.56 x 1.8 (lod2 1.0 x 2.2) | same | TA:185 | literal |
| Upper windows: sill y2 + 0.75; inner face z -0.62b, plus +x and -x faces | sill 12.31; 3 windows | sill 14.69; 3 windows | TA:186-191 | computed |
| Lower window: sill y1 + 1.2, inner face z -0.75b (lod<2) | 8.34 | 9.81 | TA:189 | computed |
| Top platform / walkway | **absent** (ends in a point) | absent | TA:182 | absent |
| Overall bounds | 4.6 x 18.6 x 4.6 | 5.2 x 22.1 x 5.2 | BOUNDS | verified |

Docstring "17 and 20.5 m" (TA:28) matches.

## gate (the great gatehouse)

Two great pylons flanking a gateway, a stepped surround, a lintel, the **lifted** gate slab in its slot (the gate "stands open", TA:200-201), a gallery of windows above, crags (TA:29-30, 195-269). Symmetric in z; L09:162-165 turns it with the wall, so +z looks out toward the bridge. The passage runs along z.

Constants: `GATE_W, GATE_H = 6.5, 8.0` (TA:195, "the gateway's clear opening"); s = 1.0 (TA:207); pylon centres px = w/2 + 2.6 = **+-5.85** (TA:209); `depth` = 3.4 = **half** the passage length (TA:210); `up(k) = 8 k` for tall = 1 (TA:208).

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Foot depth | 1.6 | TA:213 | literal |
| Overall width (pylon outer faces at the foot) | 16.9 | TA:209, 213 | computed: 2 x (5.85 + 2.6) |
| Pylon tier 1 | y -1.6 -> 4.96; 5.2 (x) x 6.8 (z) -> 4.6 x 6.256 | TA:213 | computed: 0.62 x 8; half (2.6, 3.4) -> (2.3, 3.128) |
| Pylon ledge | y 4.96 -> 5.41; 5.0 x 6.8 | TA:214 | computed |
| Pylon tier 2 | y 5.41 -> 11.6; 4.4 x 5.848 -> 3.7 x 4.896 | TA:215 | computed: up(1.45) = 11.6 |
| Pylon ledge | y 11.6 -> 12.0; 4.1 x 5.44 | TA:216 | computed |
| Pylon tier 3 | y 12.0 -> 15.6; 3.5 x 4.488 -> 2.8 x 3.4 | TA:217 | computed: up(1.95) = 15.6 |
| Pylon spikes | 15.6 -> 20.4 (-x pylon), -> 22.0 (+x pylon) | TA:218 | computed: up(2.55), up(2.75) |
| **Nominal clear width** | 6.5 = gap between the pylon feet **at y = -1.6 (buried)** | TA:195, 209 | computed: 2 x (5.85 - 2.6) |
| **Clear width at ground (y = 0)** between the battered pylon faces | **6.646**, widening to 7.01 at y 4.0 | TA:213 | computed: 2 x (5.85 - (2.6 - 0.3 x 1.6/6.56)); verified by slicing |
| Jambs of the stepped surround (lod<2) | 4, each 0.76 (x) x 0.44 (z) x 8.1 high (y 0 -> 8.1), at x +-3.67, z +-3.56 | TA:229-230 | computed: half (0.38, 0.22) at (w/2 + 0.42, depth + 0.16) |
| **Clear width at both mouths (between jambs)** | **6.58**, constant from y 0 to 8.1 (narrowest full-height width) | TA:230 | computed: 2 x (3.67 - 0.38); verified |
| Width at the pylon ledge (y 4.96-5.41) | 6.70 | TA:214 | computed: 2 x (5.85 - 2.5); verified |
| Passage torches (lod<2) | 2, on the pylons' inner faces at x +-3.61, bowl y 5.6; bracket y 5.1-5.65 reaches x +-3.11, bowl y 5.6-5.88 reaches x +-2.85 at its rim | TA:267, AR:277-278 | literal; verified |
| Width between the passage torches | 6.22 at y 5.1-5.6 (brackets), 5.88 at y 5.7, **5.70** at the bowl rims (y 5.88) | TA:267 | computed: 2 x (3.11 - 0.3 sin 60 deg); verified by slicing |
| Passage length | 6.8 (pylon feet), 6.936 (lintel), 7.6 with jambs / surround head | TA:210, 232, 234 | computed: 2 x 3.4, 2 x 3.468, 2 x 3.8 |
| Lintel | y 8.0 -> 8.5, 7.5 (x) x 6.936 (z), underside at **y = 8.0** | TA:232 | computed: half (w/2 + 0.5, 1.02 x depth) |
| Surround head (lod<2) | y 8.1 -> 8.62, 8.2 x 7.6; underside 8.1 at the mouths | TA:234 | computed: half (w/2 + 0.85, depth + 0.4) |
| **Lifted gate slab (lod0/lod1)** | box x -3.1 .. 3.1 (6.2 wide), **y 7.1 -> 8.2**, z -0.45 .. 0.45 (0.9 thick), paint | TA:257-259 | literal: hgt - 0.9, hgt + 0.2 |
| Slab teeth (lod0/lod1) | 6 at x -2.45 .. 2.45 (spacing 0.98); each hangs from 7.1 down to a point at **y 6.6** (0.44 x 0.60 at the top -> 0.08 x 0.10 at the tip), paint | TA:260-261 | literal: hgt - 1.4 .. hgt - 0.9 |
| **Clear height** | **8.0** under the lintel; 8.1 under the surround head at the mouths; **7.1** under the slab and **6.6** at the teeth tips within the slab's band (\|z\| <= 0.45 at lod0/1); 8.0 everywhere at lod2 (no slab) | TA:232, 234, 259-261 | literal; verified by vertical rays (x 0, z 0: 7.10; x 2.5, z 0: 6.63) |
| Block over the gateway | y 8.5 -> 10.56; 7.1 x 6.12 -> 7.1 x 5.712 | TA:235-236 | computed: y_a = 8.5 + (1.32 x 8 - 8.5) x 1 |
| Ledge | y 10.56 -> 10.96; 7.7 x 6.392 | TA:237 | computed |
| Gallery | y 10.96 -> 12.96; 6.9 x 5.032 -> 6.5 x 4.488 | TA:246 | computed: y_b = 8.5 + (1.62 x 8 - 8.5) |
| Gallery ledge | y 12.96 -> **13.31** (flat top 7.4 x 5.304) | TA:247 | computed |
| Crags on the top | 5 (lod0) at x linspace(-2.35, 2.35, 5); foot 2cw x 1.6, cw = U(0.7, 1.1); height U(1.6, 3.4); tops 15.12, 15.60, 15.65, 16.04, 15.62 | TA:251-255 | literal + seeded, verified |
| Walkway / parapet over the gate | **absent**: the 7.4 x 5.3 top is covered by crags, no parapet, no access | TA:247-255 | absent |
| Pylon windows, lower | 4 (each pylon, each face): sill 6.88, 0.6 x 2.1 (lod2 0.96 x 2.52), plane z +-3.026, x +-0.3 from the pylon middle | TA:221 | computed: 0.86 x 8; 0.89 x 3.4 |
| Pylon windows, upper (lod<2) | 4: sill 12.16, 0.56 x 1.7, plane z +-2.224 | TA:222-223 | computed: up(1.52); 0.66 x 3.4 |
| Gallery windows | 8 (4 per face) at x linspace(-2.35, 2.35, 4), sill 11.26 + U(-0.4, 0.4), 0.56 x 1.5 x U(0.85, 1.15), plane z +-2.38, dark 0.1; all lit | TA:248-249 | literal + seeded, verified |
| Torches on the pylons' outer faces (lod<2) | 4, at x +-5.5, bowl y 3.52, on z +-3.4 | TA:225 | computed: 5.85 - 0.35; 0.44 x 8 |
| Flames over the gateway (lod<2) | 8 (4 per face) at x +-1.95, +-1.17, y 8.66, z +-3.31, size 0.7 | TA:240-242 | computed: +-0.3 w, +-0.18 w; hgt + 0.66 |
| Halos over the gateway | 4, r 2.0, at x +-1.56, y 9.3, squash 0.7 | TA:243-244 | computed |
| Passage light | wall halos r 3.196 centred y 2.9 on planes x +-3.17; floor pool r 4.6 at y 0.07 | TA:265, 268 | computed: 0.94 x depth; w/2 - 0.08 |
| Floor / threshold | **absent** (README: kits have no floor pieces) | README.md:76-77 | absent |
| Overall bounds | 16.9 x 23.6 x 9.2 (z +-4.6 = halos; stone z +-3.8) | BOUNDS | verified |
| Materials (lod0 tris) | stone 216, paint 248, glow 220, halo 396 | BOUNDS | verified |

Layout context only: L09:166-168 makes the two pylons solid as boxes of half 2.7 x 3.5 at +-5.85, leaving a 6.3 m collision gap; `GATE_HALF = 8.6` (L09:161).

## fort_a (the bridge head on the shore)

The same `gate()` with `tall = 0.45, slab = False` (TA:434): "a lesser gate, as wide and as high in the clear, its towers lower" (TA:36). Everything in the gate table holds except:

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Heights over the gateway | up(k) = 8 (1 + 0.45 (k - 1)) | TA:208, 434 | computed |
| Pylon tier 2 | y 5.41 -> 9.62 | TA:215 | computed: up(1.45) = 9.62 |
| Pylon ledge | y 9.62 -> 10.02 | TA:216 | computed |
| Pylon tier 3 | y 10.02 -> 11.42 | TA:217 | computed: up(1.95) = 11.42 |
| Pylon spikes | -> 13.58 (-x), -> 14.3 (+x) | TA:218 | computed: up(2.55), up(2.75) |
| Block over the gateway | y 8.5 -> 9.427, ledge 9.427 -> **9.827** (flat top 7.7 x 6.392) | TA:235-237 | computed: y_a = 8.5 + 2.06 x 0.45 |
| Gallery and its windows | **absent** (`tall > 0.8` fails) | TA:245 | absent |
| Upper pylon windows | **absent** (`tall > 0.8` fails) | TA:222 | absent |
| Crags | ch = U(1.6, 3.4) x 0.78; tops 11.94, 12.47, 11.73, 12.28, 11.46 | TA:254 | computed factor 0.6 + 0.4 x 0.45; seeded |
| Lifted gate slab / teeth | **absent** (`slab=False`) | TA:257, 434 | absent |
| **Clear height** | **8.0** (8.1 at the mouths), nothing hangs in the passage | TA:232, 234 | literal; verified |
| **Clear width** | as the gate: 6.646 at y = 0, **6.58** between jambs, 5.70 between the passage torch bowl rims (y 5.88) | TA:213, 230, 267 | verified by slicing |
| Overall bounds | 16.9 x 15.9 x 9.2 | BOUNDS | verified |

## hut_a, hut_b, hut_c (free-standing domed huts)

`hut(seed, radius, lod, open_door)` (TA:272-311): a pale painted shell and dome on a low stepped stone base, two dark bands round the dome, round portholes; **doorway toward -z** under a slab on two jambs. L09 turns each hut's door toward the court.

Formulas (r = radius):

| feature | formula | source |
|---|---|---|
| Base course (stone, DARK, top MID) | y -0.8 -> 0.3, prism r 1.22 r -> 1.18 r, 20 / 12 / 8 sides | TA:280-281 |
| Step (stone, MID, top LEDGE) | y 0.3 -> 0.62, r 1.08 r -> 1.06 r | TA:282 |
| Shell wall (paint SHELL, smooth) | y 0.62 -> 0.62 + 0.3 r (the eave) | TA:283-284 |
| Dome (paint) | base 0.62 + 0.3 r, radius r, height 0.78 r; apex 0.62 + 1.08 r | TA:286 |
| Dome bands (SHELL_LINE, lod<2) | between latitude shares 0.20-0.25 and 0.52-0.57: 0.241 r-0.298 r and 0.569 r-0.609 r above the dome's base | TA:285; computed 0.78 r sin(share x pi/2) |
| Door axis | dw 1.5, dh 2.3, dz = -r - 0.55 | TA:288 |
| Jambs (paint SHELL_LINE, lod<2) | y 0.62 -> 3.02, plan 0.48 x 1.0 -> 0.40 x 0.84, at x +-0.99 -> +-0.97, z -r - 0.12 -> -r - 0.05 | TA:290-291 |
| Clear width between jambs | 1.50 at the foot (faces at +-0.75) -> 1.54 at the top (verified 1.514 at y 1.5) | TA:291 |
| Lintel slab (paint SHELL, lod<2) | 2.7 (x) x 0.26 (y 3.02 -> 3.28) x 1.4 (z -r - 0.9 .. -r + 0.5); projects 0.9 in front of the shell | TA:292 |
| Clear height under the lintel | 3.02 above origin = 2.40 above the step | TA:291-292 |
| Door face | 1.5 x 2.3, **sill 0.64** (head 2.94), plane z = -r - 0.52 | TA:294 / 298 |
| Portholes (paint, lod<2) | 4 (lod0) / 2 (lod1); ring r 0.46 SHELL_LINE (lod0), eye r 0.32 SHELL_DARK; centre y 0.62 + 0.165 r; directions +-40.9 and +-122.7 degrees from +z (none toward the door) | TA:300-310; angles verified from yaw +-0.714, +-2.142 rad |
| Windows | **absent** (portholes only) | - |
| Interior | **absent** | AR:217 |

| feature | hut_a (r 3.25) | hut_b (r 4.0) | hut_c (r 2.5) | source | how obtained |
|---|---|---|---|---|---|
| Radius | 3.25 | 4.0 | 2.5 | TA:427-429 | literal |
| Shell diameter ("across", TA:31) | 6.5 | 8.0 | 5.0 | TA:284 | computed 2 r |
| Base course diameter (foot -> top) | 7.93 -> 7.67 | 9.76 -> 9.44 | 6.10 -> 5.90 | TA:281 | computed 2 x 1.22 r -> 2 x 1.18 r |
| Step diameter | 7.02 -> 6.89 | 8.64 -> 8.48 | 5.40 -> 5.30 | TA:282 | computed |
| Foot depth | 0.8 | 0.8 | 0.8 | TA:281 | literal |
| Step top (floor of the door) | 0.62 | 0.62 | 0.62 | TA:282 | literal |
| Shell wall height / **eave height** | 0.975 / **1.595** | 1.2 / **1.82** | 0.75 / **1.37** | TA:283-284 | computed 0.3 r; 0.62 + 0.3 r |
| **Dome height / apex** | 2.535 / **4.13** | 3.12 / **4.94** | 1.95 / **3.32** | TA:286 | computed 0.78 r; 0.62 + 1.08 r (= BOUNDS y max) |
| Door | open glow doorway, 1.5 x 2.3, sill 0.64 | open glow doorway, 1.5 x 2.3, sill 0.64 | **shut** leaf (LEAF slit), 1.5 x 2.3, sill 0.64 | TA:293-298, 429 | literal |
| Door plane z | -3.77 | -4.52 | -3.02 | TA:294/298 | computed -r - 0.52 |
| Lintel slab z | -4.15 .. -2.75 | -4.9 .. -3.5 | -3.4 .. -2.0 | TA:292 | computed |
| Fire-light pool (halo) | r 3.2 at z -6.2 (reaches -9.24) | r 3.2 at z -6.95 (reaches -9.99) | absent | TA:296 | computed dz - 2.4 |
| Porthole centre height | 1.156 | 1.28 | 1.033 | TA:304 | computed |
| Solid extent (stone + paint) | 7.93 x 4.93 x 8.12 (z -4.15 .. 3.965) | 9.76 x 5.74 x 9.78 (z -4.9 .. 4.88) | 6.10 x 4.12 x 6.45 | probe | verified |
| Overall bounds (incl. light) | 7.93 x 4.93 x 13.21 | 9.76 x 5.74 x 14.87 | 6.10 x 4.12 x 6.45 | BOUNDS | verified |

Lod2 drops jambs, lintel, portholes and the pool; the open door's glow quad stays (TA:289-299).

## pillar_a (stone pillar with a flame-shaped top)

"Stone, not fire" (TA:315). Round in plan, no orientation that matters (L09 gives it a random yaw).

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Foot depth | 0.6 | TA:319 | literal |
| Base block (stone MID, top LEDGE) | y -0.6 -> 0.4, square 1.2 -> 1.0 | TA:319 | computed: half 0.6 -> 0.5 |
| Shaft (paint (0.5, 0.49, 0.48), smooth) | y 0.4 -> 3.8, diameter 0.60 -> 0.50 (circumradius 0.3 -> 0.25), 8 / 6 / 4 sides | TA:318, 320 | literal |
| Collar (paint SHELL) | y 3.8 -> 4.1, diameter 0.84 | TA:321 | computed 2 x 0.42 |
| Cap (paint) | y 4.1 -> 4.35, diameter 0.60 -> 0.72 | TA:322 | computed |
| Flame-shaped top (paint SHELL) | 5 / 3 / 1 tongues, heights 2.1, 1.45, 1.25, 1.1, 0.95 above y 4.35; each 0.34 x 0.34 -> 0.50 x 0.42 then a point, leaning up to 0.34 | TA:324-326 | literal |
| **Total height above ground** | **6.45** | TA:324 | computed 4.35 + 2.1 |
| Overall bounds | 1.2 x 7.05 x 1.2 | BOUNDS | verified |

## brazier_a (a bowl of fire on a square post)

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Foot depth | 0.6 | TA:335 | literal |
| Base (stone MID, top LEDGE) | y -0.6 -> 0.4, square 1.5 -> 1.24 | TA:335 | computed: half 0.75 -> 0.62 |
| Post (stone DARK) | y 0.4 -> 2.2, square 0.96 -> 0.84 | TA:336 | computed: half 0.48 -> 0.42 |
| Cap (stone LIGHT, top LEDGE) | y 2.2 -> 2.45, square 1.2 | TA:337 | computed |
| Bowl (paint (0.14, 0.13, 0.13), open top) | y 2.45 -> 3.0, diameter 1.0 -> **2.0 rim**, 10 / 6 / 5 sides | TA:338 | computed 2 x 0.5 -> 2 x 1.0 |
| Ember disc (glow EMBER) | y 2.9 -> 2.94, diameter 1.86 | TA:339 | computed 2 x 0.93 |
| Flames (glow) | size 2.0 from y 2.9 (top **4.9**); lod0 adds 1.3 and 1.1 | TA:340-342 | literal |
| Ground light pool (halo BRAZIER_LIGHT, lod<2) | r 8.0 at y 0.08 | TA:344 | literal |
| Solid size | 2.0 x 3.6 (y -0.6 .. 3.0) x 1.90 | probe | verified |
| Overall bounds | 16.0 x 5.5 x 15.6 (= the light pool) | BOUNDS | verified |

## bridge_a and bridge_b (bridge platforms)

A pier of dark stone standing in the lava, its flat top the deck at **y = 0**, corners cut, low basalt columns stepping down along its two sides; runs along **z**; ends square so platform follows platform (TA:34-35, 348-383). All stone.

| feature | value (m) | source | how obtained |
|---|---|---|---|
| **Deck height** | **y = 0** (the origin is the deck, not the ground) | TA:353, 368 | literal |
| **Deck length (along z, the way)** | **11.0** | TA:348 `BRIDGE_L` | const |
| **Deck width (x)** | **10.8** | TA:348 `BRIDGE_W` | const |
| Corner cuts | U(0.7, 1.5) each; bridge_a 1.005, 0.920, 1.154, 1.336; bridge_b 1.338, 0.798, 1.048, 1.087 | TA:363-365 | seeded, verified |
| Ends | straight at z = +-5.5 (deck and pier) | TA:364-366 | literal |
| Deck course (MID, top MID +-3 %) | y -0.35 -> 0 (**0.35 thick**) | TA:368 | literal |
| Pier (DARK, no cap) | y -13.0 -> -0.35; width 11.34 at the foot -> 10.93 under the deck course; battered on the sides only | TA:366-367 | computed 1.05 x 10.8, 1.012 x 10.8 |
| **Depth below the deck** | **13.0** | TA:354, 367 | literal |
| Kerb stones (lod<2, one stone each, MID / LEDGE top) | 4 per side (3 at lod1) at x +-4.98, z linspace(-3.5, 3.5) +- 0.3; 0.60 x 1.10 -> 0.44 x 0.84; height U(0.35, 0.6) (bridge_a 0.366-0.571, bridge_b 0.373-0.548) | TA:370-374 | computed hw - 0.42; seeded, verified |
| Clear width between the kerb rows | 9.36 (comment: "the walkway on it is 9 m", TA:348) | TA:374 | computed 2 x (4.98 - 0.3) |
| Basalt columns (one stone each, DARK, top MID) | 3 / 2 / 1 per side; hexagonal, r U(1.2, 2.0) -> 0.96 r; from y -13 up to -U(1.2, 5.5); at x +-(5.4 + r U(0.35, 0.8)) | TA:377-382 | literal + seeded |
| Column tops (lod0) | bridge_a -1.46 .. -5.13; bridge_b -2.11 .. -5.03 (always below the deck) | TA:382 | seeded, verified |
| Railings / parapet | **absent** (kerb stones only; L09:218 gives the deck an invisible `rail`) | - | absent |
| Lava | **absent** from the kit (docstring: lava 9 m under the deck, TA:354) | - | absent |
| Raising / lowering mechanism | **absent** | TA:356-358 | absent |
| Overall bounds | a: 16.48 x 13.57 x 11.00; b: 17.28 x 13.55 x 11.34 (y max = tallest kerb stone) | BOUNDS | verified |

Layout context: platforms are laid end to end with a 0.5 m seam (L09:204), under one deck path 9.0 wide (L09:218).

## house_a (closed masonry house, "the winch room")

A closed house of the wall's masonry, **door shut toward -z**, exterior only (TA:37, 386-416). L09:227-228 puts it beside fort_a.

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Foot depth | 1.2 | TA:394 | literal |
| Lower body (DARK) | y -1.2 -> 2.3; **7.0 x 5.6** at the foot -> 6.6 x 5.3 | TA:394 | computed: half (3.5, 2.8) -> (3.3, 2.65) |
| Size at ground (y = 0) | 6.863 x 5.497 | TA:394 | computed: 2 x (3.5 - 0.2 x 1.2/3.5), 2 x (2.8 - 0.15 x 1.2/3.5) |
| Ledge 1 (MID, top LEDGE) | y 2.3 -> 2.62; 7.2 x 5.9 | TA:395 | computed |
| Upper body (MID) | y 2.62 -> 4.7; 6.3 x 5.0 -> 6.0 x 4.76 | TA:396 | computed |
| Ledge 2 / eave (LIGHT, top LEDGE) | y 4.7 -> **5.0**; 6.6 x 5.3 | TA:397 | computed |
| Roof (DARK, flat top) | y 5.0 -> **5.9**; 5.4 x 4.0 -> 3.8 x 2.6 | TA:399 | computed: half (2.7, 2.0) -> (1.9, 1.3) |
| Roof crags | 2 at x +-0.9 (1 at x 0 on lod2); foot 1.6 x 1.4; height U(1.3, 2.2); tops 7.333, 7.885 | TA:401-402 | literal + seeded, verified |
| Door surround (lod<2) | y 0 -> 3.0; 2.6 x 0.32; at x 0.9, z -2.9 (front face -3.06) | TA:404, 406 | computed: half (1.3, 0.16) |
| **Door (shut leaf)** | 1.6 x 2.5, **sill 0.05** (head 2.55), LEAF, at z -3.09; not an opening | TA:407 | literal |
| Door bar (lod0) | 1.2 x 0.12 at y 1.2, VOID | TA:409 | literal |
| Windows (lod<2) | front: x -1.7, sill 1.1, 0.56 x 1.6; front: x -1.6, sill 2.95, 0.5 x 1.3 (lit 0.85); back (+z): x 1.5, sill 2.95, 0.5 x 1.3 (lit 0.9) | TA:410-412 | literal |
| Window (lod2) | one, x -1.7, sill 1.1, 1.0 x 1.9 | TA:415 | literal |
| Torch (lod<2) | x 2.75, y 2.3, front face | TA:413 | literal |
| Interior / winch machinery | **absent** ("nothing of it is modelled, the house is closed", TA:389-390) | - | absent |
| Overall bounds | 8.45 x 9.09 x 6.64 (x max 4.85 = the torch's halo; solid x +-3.6) | BOUNDS | verified |

---

# Kini-Nui (`kit_kini_nui.py` -> `assets/world/kits/kini_nui.glb`, 5 models)

Orientation (KN:28-29): the platform's front and a pillar's inner side look toward **-z**; the **stair rises toward +z**. Materials: `stone` everywhere except the pillars' cleft (`paint`); no glow, halo or torches.

## Kini-Nui palette (KN:50)

| name | value | hex | where | source |
|---|---|---|---|---|
| STONE | (0.58, 0.54, 0.40) | #948a66 | body, slab, cheeks, pillars, odd steps | KN:50 |
| STONE_LIGHT | (0.68, 0.64, 0.49) | #ada37d | floor, step and cheek tops, pillar tops, bridge deck | KN:50 |
| STONE_DARK | (0.42, 0.39, 0.28) | #6b6347 | foot course, plinth, even steps, kerbs, pier | KN:50 |
| CLEFT | (0.16, 0.15, 0.11) | #29261c | paint: pillar cleft | KN:50 |

Picture colours quoted in the comment: #a59974, #7b7251, shadow #524b37; stored "a step darker" (KN:48-49). AO factors: platform (0.8, -0.5, 3.0) KN:88; stair (0.82, -0.5, 2.5) KN:115; pillar (0.8, -0.5, 4.0) KN:137; bridge (0.8, -6.0, -1.0) KN:157.

## platform_a (the temple platform)

A square block with four sloping sides and a crowned floor (KN:30-31, 62-88). Front toward -z. Stone (coursed, KN:67).

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Constants | `PLATFORM = (20.0, 14.0, 5.6)` = half foot, half top, height | KN:52 | const |
| Foot depth | 1.6 | KN:68 | literal |
| Foot course (STONE_DARK, buried) | y -1.6 -> 0; 41.0 -> 40.0 square | KN:68 | computed: half 20.5 -> 20 |
| **Size at ground** | **40.0 x 40.0** | KN:52, 69 | computed 2 x 20 |
| **Size on top** | **28.0 x 28.0** | KN:52, 69 | computed 2 x 14 |
| **Height to the rim** | **5.6** | KN:52, 69 | const |
| Side slope | 6.0 run over 5.6 rise = 43.0 degrees | KN:69 | computed atan(5.6 / 6.0) |
| Floor crown | `CROWN = 0.5`; y = 5.6 + 0.5 (1 - (x/14)^2)(1 - (z/14)^2): 6.1 at the centre, 5.975 at 7 m out on an axis, 5.6 at the rim | KN:53, 75 | const + formula; verified |
| Floor tessellation | 8 x 8 cells of 3.5 m (lod0), 4 x 4 (lod1), 2 x 2 (lod2), smooth normals | KN:73-85 | computed 28 / n |
| Plinth course (lod<2; STONE_DARK, top STONE) | y 0 -> 0.5; 40.7 -> 40.4 square | KN:86-87 | computed: half 20.35 -> 20.2 |
| Parapet / rail on top | **absent** (L09:1104 gives the deck an invisible `rail`) | - | absent |
| Opening for the stair | **absent**: stair_a is a separate model set against the front slope (L09:1105-1106: centre at platform-local z -20, so it spans z -26 .. -14) | - | absent |
| Suva-Kaita at the middle | **absent** ("the middle is left empty", KN:23-24) | - | absent |
| Overall bounds | 41.0 x 7.7 x 41.0 | BOUNDS | verified |

Docstring "40 x 40 m at its foot, 28 x 28 m on top, 5.6 m high" (KN:30) matches (the 41 m is the buried foot course).

## stair_a (the front stair)

Wide shallow steps between two cheek walls that slope with them; rises toward **+z** (KN:32, 91-115). Steps are one stone each (KN:97); cheeks coursed.

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Constants | `STAIR = (7.0, 6.0, 5.6, 1.0)` = half width between cheeks, half run, rise, cheek width | KN:55 | const |
| **Width between the cheeks** | **14.0** | KN:55 | computed 2 x 7.0 |
| Overall width (with cheeks) | 16.0 | KN:106 | computed 2 x (7 + 1) |
| **Run (z)** | **12.0** (z -6 .. +6) | KN:55 | computed 2 x 6.0 |
| **Total rise** | **5.6** (meets the platform rim) | KN:55 | const |
| **Number of steps** | **14** (lod0), 7 (lod1), one sloped face (lod2) | KN:96, 102-103 | literal |
| **Riser** | **0.40** (lod0), 0.80 (lod1) | KN:100 | computed 5.6 / 14, 5.6 / 7 |
| **Tread** | **0.857** (lod0), 1.714 (lod1) | KN:99 | computed 12 / 14, 12 / 7 |
| Step k | box x +-7, y -1.2 -> (k + 1) x 0.4, z from -6 + 0.857 k to +6 (first top 0.4 at z -6; last top 5.6 over z 5.143 .. 6.0) | KN:98-101 | computed; verified tops 0.4 .. 5.6 |
| Pitch | 5.6 / 12 = 0.467 (25.0 degrees) | KN:55 | computed (L09:1148 records the same ratio) |
| Foot depth | 1.2 | KN:101, 108 | literal |
| Step colours | alternate STONE / STONE_DARK, tops STONE_LIGHT | KN:101 | literal |
| Cheek walls | 2, each 1.0 wide (x +-7 .. +-8), foot z -6.6 .. 6.0 (0.6 in front of the first step); top slopes from y 0.5 at z -6.6 to 6.3 at z 6.0 | KN:105-114 | literal: `rise + 0.7` |
| Cheek height above the step nosings | about 0.38 at the first step, 0.31 at the last, 0.7 at the top end | KN:109 | verified (cheek top 0.776 at z -6.0, 5.906 at z 5.143) |
| Balustrade / handrail | **absent** (low cheeks only) | - | absent |
| Overall bounds | 16.0 x 7.5 x 12.6 | BOUNDS | verified |

Docstring "14 m wide between two cheek walls, rising 5.6 m over 12 m" (KN:32) matches.

## pillar_a and pillar_b (the leaning corner pillars)

Two tapering monolith slabs side by side with a dark cleft, leaning toward **+z** (outward) as they rise (KN:33, 118-137). Inner side -z. L09:1119-1123 stands them at the platform's corners facing out; pillar_a (24 m) is the front pair.

| feature | pillar_a (H 24.0) | pillar_b (H 18.0) | source | how obtained |
|---|---|---|---|---|
| H | 24.0 | 18.0 | KN:164-165 | literal |
| Foot depth | 1.6 | 1.6 | KN:133 | literal |
| Slab plan at the foot (x by z) | 1.25 x **3.4** | same | KN:128-129, 133 | computed: half (w0/2, d0) = (0.625, 1.7) |
| Slab plan at the top | 0.72 x 1.9 | same | KN:128-129, 133 | computed: half (0.36, 0.95) |
| Slab centres | x +-0.805 at the foot -> +-0.5 at the top | same | KN:130-131 | computed 0.18 + 0.625; 0.14 + 0.36 |
| Cleft gap between the slabs | 0.36 at the foot -> 0.28 at the top | same | KN:130-131 | computed 2 x 0.18, 2 x 0.14 |
| Overall width | 2.86 at the foot -> 1.72 at the top | same | KN:130-133 | computed |
| Slab heights (-x slab, +x slab) | **24.0**, 22.32 | **18.0**, 16.74 | KN:132 | computed H, 0.93 H |
| Lean: top offset toward +z | 2.64 (-x slab), 2.455 (+x slab) | 1.98, 1.841 | KN:126, 133 | computed 0.11 H x tall / H |
| Lean angle (taller slab, foot y -1.6 to top) | 5.89 degrees | 5.77 degrees | KN:126 | computed atan(0.11 H / (H + 1.6)) |
| Tops | flat (horizontal), STONE_LIGHT | same | KN:133 | literal |
| Cleft (paint CLEFT, lod<2) | quads on the front (z -1.72) and back (z +1.72), y -0.5 -> 21.6, 0.40 -> 0.32 wide | y -0.5 -> 16.2 | KN:134-136 | computed 0.9 H |
| Overall bounds | 2.86 x 25.6 x 5.31 | 2.86 x 19.6 x 4.65 | BOUNDS | verified |

Docstring "24 and 18 m" (KN:33) = the taller slab.

## bridge_a (Kini-Nui bridge over the stream)

A slab of temple stone between two low kerbs on a pier; runs along **z**; its top to walk on is **y = 0** (KN:34, 140-157). One model is repeated along the crossing by L09:1134-1140.

| feature | value (m) | source | how obtained |
|---|---|---|---|
| Constants | `BRIDGE = (3.5, 5.0, 0.9)` = half width, half a piece's length, slab thickness | KN:54 | const |
| **Deck height** | **y = 0** | KN:142, 151 | literal |
| **Width** | **7.0** | KN:54, 151 | computed 2 x 3.5 |
| **Piece length** | **10.7** (10.0 + 0.35 overlap at each end) | KN:148-149 | computed 2 x (5.0 + 0.35) |
| **Slab thickness** | **0.9** (y -0.9 .. 0), STONE, top STONE_LIGHT | KN:151 | const |
| Kerbs (lod<2; STONE_DARK, top STONE) | 2, each 0.5 wide x 0.42 high, full length, x 3.0 .. 3.5 and -3.5 .. -3.0 | KN:152-155 | literal |
| **Clear width between the kerbs** | **6.0** | KN:154 | computed 2 x (3.5 - 0.5); = L09:1141 deck width 2 x 3.5 - 1.0 |
| Pier (STONE_DARK) | y -7.5 -> -0.9 (6.6 tall); 5.8 (x) x 3.0 (z) at the foot -> 5.0 x 2.2 under the slab | KN:156 | computed: half (2.9, 1.5) -> (2.5, 1.1) |
| Depth below the deck | 7.5 | KN:156 | literal |
| Railing / parapet | **absent** (kerbs only) | - | absent |
| Overall bounds | 7.0 x 7.92 x 10.7 | BOUNDS | verified |

---

## Discrepancies and uncertainties

1. **Gate clear height is not 8 m everywhere.** TA:29 says the gateway is "8 m high clear" and TA:195 calls `GATE_H = 8.0` the clear opening ("bible 3.5: at least 6 by 7.5 m"). At lod0 and lod1 the lifted gate slab hangs to y 7.1 and its six teeth to **y 6.6** (TA:259-261), across the slab's 0.9 m band at the passage middle. So the clear height there is 6.6 m, below the 7.5 m the comment cites. At lod2 the slab is not drawn, so the clear height changes with LOD. fort_a has no slab, so it is 8.0 m clear.
2. **Gate clear width.** `GATE_W = 6.5` is the gap between the pylon feet at y -1.6, which is buried. Because the pylon faces are battered, the gap at the ground is 6.646 m, widening to 7.01 m at y 4. The surround jambs at both mouths set the true full-height minimum, 6.58 m. The passage torches narrow it to 6.22 m at y 5.1-5.6 and 5.70 m at their bowl rims (y 5.88), near the walls. The game's collision boxes leave 6.3 m (L09:168).
3. **Kini-Nui pillar depth.** `d0, d1 = 1.7, 0.95  # its depth` (KN:129) are used as frustum **half**-depths, so the slabs are 3.4 m deep at the foot and 1.9 m at the top. The docstring says "their tops cut at a slant" (KN:121), but the code makes flat, level tops. Only the two slab heights differ (100 % / 93 %).
4. **Docstring sizes measured at the buried foot.** The house's "7 by 5.6 m" (TA:388) is its size at y -1.2. At the ground it is 6.86 x 5.50, and its widest point, ledge 1, is 7.2 x 5.9. The platform's "40 x 40 m at its foot" is its size at the ground; its buried foot course is 41 m. Wall `WALL_T = 3.2` is the thickness at y -1.6; at the ground it is 3.024.
5. **"Across" for huts** (TA:31: 6.5, 8, 5 m) is the shell diameter 2r. The stone base is 1.22 x wider (7.93, 9.76, 6.10).
6. **Wall length.** The tiers are 12.4 m long and the ledges 12.5 m. Crags overhang the ends, so the measured x extent is up to 12.82 m (BOUNDS).
7. **Bridge ends "square to the way"** (TA:35, 355): true of the deck and the pier. In bridge_b, though, one basalt column (centre z -3.99, r 1.86) pokes 0.34 m past the -z end (z -5.839 in BOUNDS), at y <= -5.03.
8. **Kini-Nui bridge "10 m"** (KN:34): one piece is 10.7 m long because it overlaps the next by 0.35 at each end. It is 7.0 m wide overall but only 6.0 m between the kerbs.
9. **Measured bounds include light, not only solid.** These BOUNDS extents are set by halo/glow faces: the hut_a/hut_b z extents (fire-light pool), brazier_a 16 x 15.6 (pool r 8), gate/fort_a z +-4.6 and x halos +-7.6, house_a x max 4.85 (torch halo), wall_b z min -4.373 (torch flame), wall_d z min -8.353 (pool). Each section gives the solid size separately.
10. **"Open" doorways are flat glow quads** (AR:216-222, TA:143, TA:294). Nothing is behind them and no model has an interior. "Shut" doors are flat LEAF quads. Windows are flat panes, not openings.
11. **Panes and torches stand proud of the battered faces.** This is an observation from the formulas, not a stated intent. The gate's lower pylon windows sit on z +-3.026 where the face at y 6.88 is at +-2.81, about 0.22 m out (+-2.76 on fort_a, about 0.27 m out). The dwelling windows and torch on wall_b/wall_d sit at z -3.5 against a face at about -3.39 to -3.25. The house's upper front window (z -2.42, pane -2.45) starts slightly behind its face (-2.48 at its sill).
12. **Seeded values** (crag sizes, window jitter and lit/unlit state, bridge corner cuts, kerb heights, basalt columns) come from `np.random.default_rng(seed)`, as run here with numpy 2.5.3. They agree with BOUNDS to the millimetre, so the GLB on disk was built from the same draws.
13. **Colours.** The tuples are stored as sRGB (structures.js:65). Every vertex is then varied by `tone()` and darkened by AO, so a rendered colour is not exactly the constant. `FIRE` (TA:57) is defined but never used.
14. **Not in either kit:** walkable battlements or wall-walks, parapets, stairs onto walls or the gate, interiors, the winch mechanism, the lava or the lava lake, floors and thresholds, the Suva-Kaita, and any railing other than kerbs and cheek walls.
