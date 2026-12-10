# Po-Koro and Ko-Koro kits: dimensional reference

Scope: `tools/matanui/kits/kit_koro_po.py` (abbreviated **PO**) and `tools/matanui/kits/kit_koro_ko.py` (**KO**),
built with `tools/matanui/kits/arch.py` (**ARCH**), and the layout `tools/matanui/09_structures.py` (**L09**,
functions `po_koro` L448-605 and `ko_koro` L793-1041). Overall bounds and triangle counts are quoted from
`design/mata-nui/scale-reference/kits/kit-bounds.txt` (**BOUNDS**), not re-derived.

Conventions (README "Architecture kits"; PO L21, KO L24-25): 1 unit = 1 m, +Y up, origin = the piece's middle on
the ground (y = 0), a hut's doorway looks toward **-z**, a stair/terrace rises toward **+z**, a Ko sheet's hollow
side looks toward **-z**. "Foot" = how far the piece reaches below its origin.

**How obtained** codes used in the tables:

| code | meaning |
|---|---|
| **L** | a constant or literal argument in the code |
| **C** | computed from L values by the formula shown |
| **E** | evaluated: a value drawn from the kit's fixed-seed RNG (deterministic for the current SEED and draw order; it changes if either changes). Obtained by importing the kit with `python3 -B` and calling its model functions read-only (no `main()`, no file written). |
| **B** | from BOUNDS (measured from the GLB) |
| **A** | absent: not defined anywhere in the code |

What the ARCH calls take (needed to read the numbers):

| call | arguments | source |
|---|---|---|
| `Build.frustum(y0, y1, half0, half1, at0, at1)` | `half0`/`half1` are **half** sizes (hx, hz) | ARCH L95-111 |
| `Build.box(x0, x1, y0, y1, z0, z1)` | **full** extents (min/max) | ARCH L113-114 |
| `Build.prism(y0, y1, r0, r1, sides, phase, squash)` | r = circumradius (to the corners) | ARCH L124-143 |
| `Build.dome(y0, radius, height, sides, rings/bands)` | ellipsoidal cap: base circle `radius` at y0, `height` tall | ARCH L161-181 |
| `Build.spike(y0, y1, half, tip, at)` | `half` = half sizes of the foot rectangle | ARCH L116-122 |
| `Build.slit(x, y, z, w, h, facing)` | (x, y) = middle of its sill; w, h **full** width/height; plane z + facing*0.02 | ARCH L209-214 |
| `Build.quad2` | two-sided face (pennant) | ARCH L83-87 |
| `Build.doorway(x, y, z, w, h)` (fire-lit glow) | w, h full | ARCH L216-222 - **not used by either kit** |
| `Build.window`, `torch`, `flame`, `halo`, `pool` | lit details | ARCH L184-282 - **not used by either kit** |

Both kits draw their own arched openings: PO `doorway()` (PO L80-103) and KO `arch_door()` (KO L102-112). Both use
the same arch outline: straight jambs from the sill, then a semicircular head of radius w/2 whose springing is at
y + h - w/2, so the overall opening height is exactly h (PO L89, KO L105).

---

# PO-KORO (`kit_koro_po.py`)

## Kit-wide (Po-Koro)

| feature | value | source | how |
|---|---|---|---|
| RNG seed | 2003; model seeds SEED+101 ... SEED+161 | PO L38, L240-253 | L |
| colour jitter `tone()` | colour x (1 + U(-0.06, 0.06)) by default | PO L52-53 | L |
| materials used | `earth` (domes, skirts, door surrounds, hole rims), `paint` (dark openings/holes, pennant cloth), `stone` (pinnacles, rock, terrace, kerb), `fibre` (pennant pole). No `glow`, `halo`, `cave`, `water` | PO throughout; BOUNDS mats | L/B |
| levels | lod0 everything, lod1 fewer faces, lod2 the masses; pennants and kerb have no lod2 | PO L30, L250-252 | L |

Colours (0..1 tuples as written; hex = x255, computed). The code comment relates them to the screen's colours
(hut domes #fcd781, #d7a44d; sand #f6c56e; pinnacles #e5bb8a, #ebe3be; caps #c77748) "stored a step darker"
(PO L42-44).

| name | tuple | hex | used for | source |
|---|---|---|---|---|
| DOME | (0.80, 0.64, 0.38) | #cca361 | dome shells (banded paler to the crown), skirts x0.9 | PO L45 |
| DOME_LIGHT | (0.90, 0.76, 0.48) | #e6c27a | door surround face, hole rims | PO L45 |
| DOME_DARK | (0.62, 0.47, 0.26) | #9e7842 | **defined but never used** | PO L45 |
| PIN | (0.76, 0.61, 0.45) | #c29c73 | pinnacle facets, rock sides | PO L46 |
| PIN_PALE | (0.86, 0.79, 0.63) | #dbc9a1 | pinnacle facets, rock top | PO L46 |
| PIN_DARK | (0.56, 0.44, 0.35) | #8f7059 | pinnacle facets, rock sides | PO L46 |
| PIN_CAP | (0.60, 0.40, 0.27) | #996645 | pinnacle caps | PO L46 |
| STEP | (0.80, 0.67, 0.44) | #ccab70 | terrace risers | PO L47 |
| STEP_LIGHT | (0.88, 0.77, 0.53) | #e0c487 | terrace treads, kerb tops | PO L47 |
| STEP_DARK | (0.66, 0.53, 0.33) | #a88754 | terrace risers, kerb stones | PO L47 |
| POLE | (0.50, 0.33, 0.16) | #805429 | pennant pole (`fibre`) | PO L48 |
| YELLOW | (0.93, 0.84, 0.42) | #edd66b | pennant_a cloth | PO L48 |
| BLUE | (0.13, 0.28, 0.70) | #2147b2 | pennant_b cloth | PO L48 |
| VOID | (0.05, 0.035, 0.025) | #0d0906 | door openings, window holes (`paint`) | PO L49 |

Absent at Po-Koro (A): the gate / carved Matoran-head mouth (docstring PO L17-18: the entrance is "the one gap in the
rock"; L09 L478 keeps a 13 m gap for it); the carved heads along the road and the pale carved frame (PO L18-19); the
Koli field's goals (PO L19); any interior (PO L83 "no interior is built"); any lit opening (no `glow` material);
door leaves, window panes, floors (README: a kit has no floor pieces); stairs, rails or ramps onto the terraces;
bridges; walls.

## dome_a, dome_b, dome_c (huts)

A hut: one smooth ellipsoidal sand dome with a skirt flaring into the ground, an arched doorway toward -z in a
raised surround (a short barrel of the dome's own material), and round dark "holes" (flat painted discs) high on
its sides. Built by `dome(seed, radius, lod, holes)` PO L106-119; models PO L241-243.

| feature | dome_a | dome_b | dome_c | source | how |
|---|---|---|---|---|---|
| dome radius r (ground circle) | 4.5 | 3.5 | 2.5 | PO L241-243 | L |
| dome diameter at ground | 9.0 | 7.0 | 5.0 | PO L241-243 (docstring L22 "9, 7 and 5 m across") | C: 2r |
| dome height H (crown above origin) | 3.51 | 2.73 | 2.50 | PO L110 | C: H = 0.78r if r > 3 else 1.0r |
| shell tessellation lod0/1/2 | 18/12/8 sides, 5/3/2 bands | same | same | PO L58 | L |
| skirt | prism from y -1.6 to +0.02, radius 1.16r -> 1.0r | same | same | PO L63 | L |
| skirt foot radius (y = -1.6) | 5.22 (diam 10.44) | 4.06 (8.12) | 2.90 (5.80) | PO L63 | C: 1.16r; = BOUNDS x |
| foot depth below origin | 1.6 | 1.6 | 1.6 | PO L63 | L (BOUNDS min y -1.6) |
| doorway opening height h | 2.30 | 1.966 | 1.80 | PO L112-113 | C: dh = min(2.3, 0.72H) |
| doorway opening width w | 1.518 | 1.297 | 1.188 | PO L113 | C: w = 0.66 dh |
| arch head | semicircle r = 0.759, springing 1.541 | r = 0.649, springing 1.317 | r = 0.594, springing 1.206 | PO L89 | C: springing = h - w/2 |
| sill height | 0 (opening starts at ground) | 0 | 0 | PO L80/L89 (y0 = 0.0) | L |
| surround (raised, solid, decorative; not an opening) outer outline | 2.518 wide x 2.80 high | 2.297 x 2.466 | 2.188 x 2.30 | PO L91 | C: (w + 1.0) x (h + 0.5) -> 0.50 m band at the sides and over the head |
| surround front face plane | z = -4.68 | -3.64 | -2.60 | PO L85 | C: -1.04r (0.04r = 0.18/0.14/0.10 m beyond the ground circle) |
| surround barrel back end | z = -2.79 | -2.17 | -1.55 | PO L85 | C: -0.62r |
| surround barrel depth | 1.89 | 1.47 | 1.05 | PO L85 | C: 0.42r |
| dark opening (VOID fan) set in from the surround face | 0.22 (plane z = -4.46) | 0.22 (-3.42) | 0.22 (-2.38) | PO L98-99 | L / C |
| reveal (lod0 only) | 0.22 deep, surround colour x0.6 | same | same | PO L100-103 | L |
| arch polygon points lod0/1/2 | 7/5/3 | same | same | PO L86 | L |
| round holes on the back (+z) half: count | 4 | 3 | 2 | PO L241-243 (`holes=`) | L |
| hole azimuths | linspace(0.5, pi-0.5, n) + U(+-0.18) rad, measured from +x toward +z | | | PO L114 | L |
| hole latitude / centre height range | U(0.5, 0.75) rad -> y 1.68-2.39 | y 1.31-1.86 | y 1.20-1.70 | PO L115 | C: H sin(0.5) .. H sin(0.75) |
| hole centre heights (lod0) | 1.92, 2.05, 2.15, 1.89 | 1.52, 1.44, 1.71 | 1.21, 1.24 | PO L114-115 | E |
| hole radius / diameter | 0.42 / 0.84 | 0.42 / 0.84 | 0.32 / 0.64 | PO L115 | L: 0.42 if r > 3 else 0.32 |
| hole rim (lod0, paler disc) radius | 0.554 | 0.554 | 0.422 | PO L76 | C: 1.32 x hole radius |
| hole construction | flat discs: dark disc lifted 0.04, rim 0.02 off the surface along its normal; 10/6/5 points | | | PO L73-77 | L |
| holes beside the door (front half) | 2, at azimuth -0.55 and pi+0.55 rad, lat 0.62 -> centre y 2.039 | 2, centre y 1.586 | **none** (only if r > 3.4) | PO L116-118 | L / C: H sin 0.62 |
| door-side hole radius / diam | 0.36 / 0.72 (rim 0.475) | 0.36 / 0.72 | - | PO L118 | L / C |
| total holes lod0 = lod1 / lod2 | 6 / 1 | 5 / 1 | 2 / 1 | PO L114, L116 | C |
| colour of shell | DOME +-6 %, bands x(0.92 + 0.16(k+1)/rings) toward the crown | | | PO L59-60 | L |
| AO (darken to share, from y, to y) | (0.78, -0.3, 2.0) | same | same | PO L119 | L |
| overall size x / y / z | 10.44 / 5.11 / 10.28 | 8.12 / 4.33 / 8.00 | 5.80 / 4.10 / 5.71 | BOUNDS | B (reproduced by the formulas above) |
| triangles lod0/1/2; materials lod0 | 349/137/62; earth 294, paint 55 | 333/133/62; earth 286, paint 47 | 285/121/62; earth 262, paint 23 | BOUNDS | B |
| interior, door leaf, light | absent | | | PO L83 | A |

## dome_stack_a (domes grown together)

A large dome with a smaller dome sitting on its shoulder and a small dome at its foot; one doorway (on the large
dome) and five holes. `dome_stack(seed, lod)` PO L122-136; model PO L244.

| feature | value (m) | source | how |
|---|---|---|---|
| main dome radius / diameter / height | 3.4 / 6.8 / 2.7, centre (0, 0), base y 0 | PO L126 | L |
| main dome skirt foot radius (y -1.6) | 3.944 | PO L63 | C: 1.16 x 3.4 |
| upper dome radius / diameter / height | 2.1 / 4.2 / 1.8, centre (1.1, 0.9), base y 1.75, **no skirt** | PO L127 | L |
| upper dome crown height | 3.55 | PO L127 | C: 1.75 + 1.8 (= BOUNDS max y) |
| small dome radius / diameter / height | 1.9 / 3.8 / 1.5, centre (-3.6, -1.2), base y 0, with skirt (foot radius 2.204) | PO L128 | L / C |
| doorway (main dome) w x h | 1.30 x 1.95, sill 0, springing 1.30 | PO L129 | L / C |
| door surround outer outline | 2.30 x 2.45 (0.5 band) | PO L91 | C |
| surround front / back / opening plane | z -3.536 / -2.108 / -3.316 | PO L85, L98 | C: -1.04r, -0.62r, front + 0.22 |
| hole on main dome | az 2.6 rad, lat 0.6, radius 0.38 (diam 0.76) -> centre y 1.525 | PO L131 | L / C |
| holes on upper dome | az -1.2 and -2.0 rad, lat 0.55 / 0.5, radius 0.30 -> centre y 2.691 / 2.613 | PO L132-133 | L / C |
| holes on small dome | az -1.9 and -1.0 rad, lat 0.6 / 0.55, radius 0.30 -> centre y 0.847 / 0.784 | PO L134-135 | L / C |
| holes at lod2 | none | PO L130 | L |
| foot depth | 1.6 | PO L63 | L |
| overall size x / y / z | 9.75 / 5.15 / 7.77 (x -5.804..3.944) | BOUNDS | B |
| triangles; materials | 693/277/123; earth 646, paint 47 | BOUNDS | B |

## pinnacle_a, pinnacle_b, pinnacle_c (the ring of rock)

A jagged rock: one main spire plus lesser spires round its foot, each an uneven faceted shaft broken once on the way
up and leaning to an off-centre point, with an orange-brown cap. `spire()` PO L139-158, `pinnacle()` PO L161-176;
models PO L245-247.

| feature | pinnacle_a | pinnacle_b | pinnacle_c | source | how |
|---|---|---|---|---|---|
| height (main spire tip) | 24.0 | 18.0 | 13.0 | PO L245-247 | L (docstring L24 ✓; BOUNDS max y ✓) |
| foot depth | 2.5 | 2.5 | 2.5 | PO L144 | L |
| main spire base radius `base` | 5.384 | 4.026 | 2.911 | PO L170 | E: height x U(0.20, 0.26) (ratio 0.224) |
| ring radii (x base, each vertex x U(0.72, 1.22)) | foot y -2.5: 1.1; ground y 0: 1.0; break: U(0.5, 0.68); shoulder: U(0.2, 0.34) | | | PO L144, L148 | L |
| break height (main spire) | 13.22 (cut 0.551) | 10.35 (0.575) | 6.73 (0.518) | PO L143-144 | E: height x cut, cut U(0.42, 0.62) |
| shoulder height (main spire) | 19.22 | 14.85 | 9.98 | PO L144 | E: height x (cut + 0.25) |
| tip lean | lean = U(+-0.16) x height per axis; tip at 1.15 lean + U(+-0.5) | | | PO L142, L149 | L |
| facets (sides) lod0/1/2 | 6/5/4 (lesser spires max(4, n-1)) | | | PO L169, L175 | L |
| lesser spires lod0/1/2 | 3/2/1 | | | PO L172 | L |
| lesser spire heights (lod0) | 15.65, 9.57, 13.14 | 12.67, 10.42, 11.65 | 7.99, 6.95, 7.91 | PO L175 | E: height x U(0.38, 0.72) |
| lesser spire base / distance from centre | base x U(0.5, 0.75); set at base x U(0.75, 1.15) | | | PO L174-175 | L |
| cap (PIN_CAP) | break->shoulder band and the tip, on the main spire and the first lesser spire (lod < 2) | | | PO L152, L158, L175 | L |
| ground footprint (section at y = 0.01) | 13.26 x 14.65, max radius 9.26 | 8.16 x 9.78, max r 6.05 | 8.00 x 6.75, max r 5.03 | evaluated mesh | E |
| overall size x / y / z | 14.39 / 26.50 / 14.65 | 9.86 / 20.50 / 9.94 | 8.48 / 15.50 / 6.93 | BOUNDS | B |
| material | `stone`, courses 0 (one stone, not masonry) | | | PO L168 | L |
| AO | (0.8, -1.0, 5.0) | | | PO L176 | L |
| triangles | 147/91/56, stone 147 | same | same | BOUNDS | B |

## rock_a (low rock between pinnacles)

A broad faceted block: a foot ring and a smaller, uneven top ring joined by facets, a flat pale top.
`rock(seed, lod)` PO L179-192; model PO L248.

| feature | value (m) | source | how |
|---|---|---|---|
| foot ring height | y -1.5 (foot depth 1.5) | PO L186 | L |
| foot ring semi-axes | 4.6 (x) x 3.6 (z), each vertex x U(0.85, 1.15) | PO L186 | L |
| top ring semi-axes | 3.0 (x) x 2.2 (z), each vertex x U(0.8, 1.1) | PO L187 | L |
| top vertex heights | U(3.0, 5.2) each -> 3.66 .. 5.09 | PO L187 | L / E |
| foot extent (y -1.5) | x -3.905..4.134 (8.04), z -3.863..3.156 (7.02) | evaluated | E (= BOUNDS) |
| ground section (y 0) | x -3.43..3.73 (7.16), z -3.52..2.90 (6.42), max radius 3.96 | evaluated | E |
| top extent | x -2.27..2.45, z -2.35..2.11 | evaluated | E |
| sides lod0/1/2 | 6/5/4 | PO L184 | L |
| material / colours | `stone` courses 0; sides PIN / PIN_DARK +-10 %, top PIN_PALE +-8 % | PO L183, L190-191 | L |
| overall size x / y / z | 8.04 / 6.59 / 7.02 | BOUNDS | B |
| triangles | 16/13/10 | BOUNDS | B |

## terrace_a (spectators' stepped terrace)

Five stacked stone boxes, each running back to the rear face, rising toward +z. `terrace(seed, lod)` PO L195-206;
model PO L249.

| feature | value (m) | source | how |
|---|---|---|---|
| length (x) | 12.0 (half `hl` 6.0) | PO L199 | L / C |
| steps | 5 | PO L199 | L |
| riser | 0.55 ("each a seat high", L196) | PO L199 | L |
| tread | 1.25 | PO L199 | L |
| depth / run (z) | 6.25 (z -3.125..+3.125) | PO L201, L205 | C: 5 x 1.25 |
| total height | 2.75 | PO L205 | C: 5 x 0.55 |
| step tops | 0.55, 1.10, 1.65, 2.20, 2.75 | PO L205 | C: (k+1) x 0.55 |
| step front edges | z -3.125, -1.875, -0.625, 0.625, 1.875 (each box to z +3.125) | PO L201, L205 | C |
| top (last) tread depth | 1.25 (z 1.875..3.125) | PO L201 | C |
| foot depth | 1.2 | PO L205 | L |
| lod2 | one frustum: foot 12 x 6.25 at y -1.2, top 12 x 1.25 at y 2.75 centred z 2.5 | PO L203 | L / C |
| material | `stone`, **courses left at the default 1.0** (coursed masonry; pinnacles, rock and kerb set 0) | PO L195-206, ARCH L34 | L |
| colours | risers STEP / STEP_DARK alternately +-5 %, treads STEP_LIGHT +-4 % | PO L205 | L |
| AO | (0.85, -0.5, 1.5) | PO L206 | L |
| overall size x / y / z | 12.00 / 3.95 / 6.25 | BOUNDS | B |
| triangles | 50/50/10 | BOUNDS | B |
| seats, back wall, rails, access stair | absent | - | A |

## pennant_a, pennant_b

A leaning pole with a long tapering cloth hanging down in a slow wave; yellow (a) and blue (b). `pennant()` PO
L209-226; models PO L250-251 (no lod2).

| feature | value (m) | source | how |
|---|---|---|---|
| pole height above ground | 6.2 | PO L213 | L |
| pole foot depth | 0.6 | PO L215 | L |
| pole section | 0.15 x 0.15 at foot (half 0.075) -> 0.09 x 0.09 at top (half 0.045), square | PO L215 | L / C |
| pole lean | top displaced +0.9 in x over 6.8 -> 7.5 deg from vertical | PO L213, L215 | L / C: atan(0.9/6.8) |
| cloth segments lod0/1 | 5 / 3 | PO L216 | L |
| cloth top | starts 0.3 below the pole top (y 5.9), at x 1.15, z 0.21 | PO L221 | C |
| cloth hanging length (vertical) | 2.944 (bottom y 2.956) | PO L217, L221 | C: 3.2 x 0.92 |
| cloth width | 0.75 at top -> 0.135 at bottom | PO L217, L221 | C: 0.75 (1 - 0.82 t) |
| cloth wave | x: 0.35 t sin(5t); z: 0.5 t + 0.25 sin(4t + 1) | PO L221 | L |
| cloth orientation | width along x, length down y (a hanging banner), upper edge 0.12 higher than lower | PO L225 | L |
| colours / materials | pole POLE `fibre`; cloth YELLOW or BLUE `paint`, front x0.92/1.04, back x0.8 (two-sided) | PO L215, L222-225 | L |
| overall size x / y / z | 1.97 / 6.80 / 0.42 | BOUNDS | B |
| triangles | 28/20; fibre 8, paint 20 | BOUNDS | B |

## kerb_a (edge of the Koli field)

A row of low tapered stones. `kerb(seed, lod)` PO L229-237; model PO L252 (no lod2).

| feature | value (m) | source | how |
|---|---|---|---|
| stones lod0/1 | 4 / 3, centres x = linspace(-1.2, 1.2) (lod0: -1.2, -0.4, 0.4, 1.2) | PO L234 | L |
| stone foot | y -0.4 (foot depth 0.4) | PO L236 | L |
| stone height above ground | U(0.22, 0.40); lod0: 0.370, 0.348, 0.347, 0.389 | PO L236 | L / E |
| stone foot size | width 2w, w = U(0.28, 0.40) (x1.3 at lod1); depth 0.60 (half 0.3); lod0 widths 0.643, 0.746, 0.598, 0.678 | PO L235-236 | L / E |
| stone top size | half (0.8w, 0.22) -> depth 0.44 | PO L236 | C |
| gaps between stones (foot, lod0) | 0.05, 0.14, 0.19 | evaluated | E |
| overall length | 3.06 (docstring L28 "3 m") | BOUNDS | B |
| material | `stone`, courses 0; STEP_DARK +-10 %, tops STEP_LIGHT +-6 % | PO L233, L236 | L |
| overall size x / y / z | 3.06 / 0.79 / 0.60 | BOUNDS | B |
| triangles | 40/30 | BOUNDS | B |

---

# KO-KORO (`kit_koro_ko.py`)

## Kit-wide (Ko-Koro)

| feature | value | source | how |
|---|---|---|---|
| RNG seed | 2005; model seeds SEED+101 ... SEED+151 | KO L46, L355-372 | L |
| colour jitter `tone()` | colour x (1 + U(-0.04, 0.04)) by default | KO L57-58 | L |
| materials used | `earth` (ice: huts, sheets, spikes, terrace, stair incl. its snow treads, vault, hall, towers, shard), `paint` (snow caps, terrace snow, doors, windows, conifer boughs), `fibre` (conifer trunk). No `stone`, `glow`, `halo` | KO throughout; BOUNDS | L/B |
| rounded block helper `block()` | outline of a rectangle with rounded corners (n points per corner), foot full size at y0, top scaled by `taper` at y1 | KO L61-82 | L |
| snow cap helper `snow_cap(top, thick, swell, y)` | rim overhangs to 1.05x the top outline at y-0.12, rim top 1.04x at y+thick, mid ring 0.6x at y+thick+0.7 swell, peak at y+thick+swell | KO L85-99 | L |
| arched door helper `arch_door(x, y, z, w, h)` | rim (lod < 2): (w+0.5) x (h+0.25) flat fan at z-0.03; door: w x h flat fan at z-0.05; single colours DOOR_RIM / DOOR; arch points 7/5/3 | KO L102-112 | L |

| name | tuple | hex | used for | source |
|---|---|---|---|---|
| ICE | (0.84, 0.92, 0.95) | #d6ebf2 | ice walls (upper), vault mouths, tower dome bands | KO L51 |
| ICE_SHADE | (0.58, 0.74, 0.80) | #94bdcc | ice walls (foot), sheet folds/backs, tower shaft | KO L51 |
| ICE_DEEP | (0.33, 0.54, 0.62) | #548a9e | vault inside, spike faces | KO L51 |
| SNOW | (0.95, 0.97, 0.99) | #f2f7fc | snow caps, stair treads, sheet crests | KO L52 |
| SNOW_SHADE | (0.78, 0.86, 0.92) | #c7dbeb | snow cap rims, conifer snow | KO L52 |
| DOOR | (0.20, 0.38, 0.47) | #336178 | doors, window slits, tower windows | KO L53 |
| DOOR_RIM | (0.62, 0.80, 0.86) | #9eccdb | door rims | KO L53 |
| BOUGH | (0.10, 0.22, 0.20) | #1a3833 | conifer undersides | KO L54 |
| TRUNK | (0.25, 0.18, 0.13) | #402e21 | conifer trunk | KO L54 |

Absent at Ko-Koro (A): the gate ("Look of the gate [UNKNOWN]": the way in is a 13 m gap between the sheets, KO L20,
L09 L845); the block of ice over the village (KO L21); the Wall of Prophecy and every interior (KO L22; the vault
is an open passage, KO L31, L296-300; the hall has no inside); bridges; lit windows/doors (no `glow`); door leaves; railings and stair
cheeks (the layout's `'rail': True` on the terrace and stair decks, L09 L931, L936, is a game rule with no kit
geometry); floors (README).

## hut_a, hut_b, hut_c (ice huts)

A rounded-corner ice block, slightly narrower at its top, under a domed cap of snow; an arched doorway (flat panels)
on -z and, at lod0, one window slit beside it. `hut(seed, hx, hz, height, lod)` KO L115-125; models KO L356-358.

| feature | hut_a | hut_b | hut_c | source | how |
|---|---|---|---|---|---|
| footprint at foot (x by z) | 7.0 x 5.6 | 5.6 x 5.0 | 4.6 x 4.2 | KO L356-358 (hx, hz = 3.5, 2.8 / 2.8, 2.5 / 2.3, 2.1) | L / C: 2hx x 2hz (docstring L26 ✓) |
| foot depth | 1.2 | 1.2 | 1.2 | KO L120 | L |
| wall height (to the eave) | 3.9 | 3.5 | 3.1 | KO L356-358 | L |
| taper (top/foot) | 0.93 | 0.93 | 0.93 | KO L120 | L |
| wall-top outline | 6.51 x 5.208 | 5.208 x 4.65 | 4.278 x 3.906 | KO L76, L120 | C: 0.93 x foot |
| wall lean (front face, y -1.2 -> eave) | 0.196 in (2.2 deg) | 0.175 in (2.1 deg) | 0.147 in (2.0 deg) | KO L76 | C: 0.07 hz over (height + 1.2) |
| corner radius | 1.176 | 1.05 | 0.882 | KO L120 | C: 0.42 min(hx, hz) |
| flat front width between corners (foot) | 4.648 | 3.50 | 2.836 | KO L64 | C: 2 (hx - corner) |
| outline points per corner lod0/1/2 | 5/3/2 | | | KO L119 | L |
| snow cap thickness / swell | 0.42 / 0.5 | same | same | KO L121 | L |
| snow rim overhang (lower edge) | 6.836 x 5.468 at y 3.78 | 5.468 x 4.883 at y 3.38 | 4.492 x 4.101 at y 2.98 | KO L89 | C: 1.05 x top, y = height - 0.12 |
| snow rim top | y 4.32 | y 3.92 | y 3.52 | KO L90 | C: height + 0.42 |
| overall height (snow peak) | 4.82 | 4.42 | 4.02 | KO L92 | C: height + 0.92 (= BOUNDS max y) |
| doorway w x h | 1.5 x 2.4 (all three huts) | 1.5 x 2.4 | 1.5 x 2.4 | KO L122 | L |
| door sill / arch springing | 0 / 1.65 | same | same | KO L105, L122 | C: h - w/2 |
| door rim (lod0/1) | 2.0 x 2.65 (0.25 band at sides and head) | same | same | KO L108 | C: (w+0.5) x (h+0.25) |
| door planes | rim z -2.83, door z -2.85 | -2.53 / -2.55 | -2.13 / -2.15 | KO L106, L110, L122 | C: -hz - 0.03 / -0.05 |
| door stands proud of the leaning wall | 0.076 (sill) .. 0.178 (rim head) | 0.075 .. 0.173 | 0.071 .. 0.162 | KO L76, L106 | C |
| window slit (lod0 only) | 0.3 wide x 0.9 high, sill 1.5 (head 2.4), at x +1.925, plane z -2.764 | at x +1.54, z -2.47 | at x +1.265, z -2.078 | KO L124 | L / C: x = 0.55 hx, z = -0.98 hz - 0.02 |
| colours | walls ICE (top) -> ICE_SHADE (foot) +-4 %; snow SNOW / SNOW_SHADE; door DOOR, rim DOOR_RIM | | | KO L80, L96, L109-112, L120 | L |
| AO | (0.86, -0.3, 1.6) | | | KO L125 | L |
| overall size x / y / z | 7.00 / 6.02 / 5.65 | 5.60 / 5.62 / 5.05 | 4.60 / 5.22 / 4.25 | BOUNDS | B |
| triangles; materials | 156/94/59; earth 40, paint 116 | same | same | BOUNDS | B |
| interior, recess | absent (door is two flat panels, see discrepancies) | | | KO L106-112 | A |

## slab_a, slab_b, slab_c (ice sheets of the enclosure)

A tall sheet curved in plan (hollow toward -z, the village), thick at its foot and thinning toward its crest,
leaning in over the village as it rises; its top climbs to a point near one end. `slab(seed, height, lod)` KO
L149-195; models KO L359-361.

| feature | slab_a | slab_b | slab_c | source | how |
|---|---|---|---|---|---|
| height (the point) | 24.0 | 18.0 | 13.0 | KO L359-361 | L (docstring L27 ✓) |
| foot depth | 2.0 | 2.0 | 2.0 | KO L169 (`FOOT = -2.0`) | L |
| width (chord, x) | 20.40 (w/h 0.850) | 13.94 (0.774) | 10.02 (0.771) | KO L157 | E: height x U(0.72, 0.88) (= BOUNDS x) |
| point position along x | x -5.08 (u0 0.251, mirrored) | x +4.31 (u0 0.809) | x +3.21 (u0 0.820) | KO L160-163 | E: u0 U(0.74, 0.86), mirrored with p 0.5; x = (u0 - 0.5) w |
| crest height at the -x end | 19.15 (0.798 h) | 9.27 (0.515 h) | 7.21 (0.555 h) | KO L161-163, L168 | E |
| crest height at the +x end | 12.07 (0.503 h) | 13.15 (0.730 h) | 9.04 (0.696 h) | KO L161-163, L168 | E: low end U(0.44, 0.58) h, far end U(0.68, 0.82) h |
| crest profile | rises as (u/u0)^1.5 to the point, falls as ((1-u)/(1-u0))^1.5 | | | KO L168 | L |
| thickness at foot (v = 0) | 4.20 | 3.18 | 2.33 | KO L180 | C: 0.17 h (1 - 0.93 v) + 0.12 |
| thickness at crest (v = 1) | 0.406 | 0.334 | 0.275 | KO L180 | C |
| plan curvature: bow (middle set back toward +z) | 2.244 | 1.533 | 1.102 | KO L174 | C: 0.11 w (1 - (2u - 1)^2), max at the middle, 0 at the ends |
| equivalent radius of the plan curve at its middle | 23.2 | 15.8 | 11.4 | KO L174 | C: w^2 / (8 x 0.11 w) = 1.136 w (parabola) |
| lean in toward -z | 4.08 at y = 24 | 3.06 at y = 18 | 2.21 at y = 13 | KO L179 | C: -0.17 h (y/h)^1.8 (0 below y = 0) |
| grid lod0/1/2 (columns x rows) | 8 x 5 / 5 x 3 / 3 x 2 | | | KO L165 | L |
| colours | front: ICE_SHADE -> SNOW by "light" (whiter up and on the lit end); back: ICE_SHADE -> ICE; crest SNOW; end faces ICE_SHADE +-2 % | | | KO L183-194 | L |
| material / AO | `earth` / (0.9, -1.0, 5.0) | | | KO L187-195 | L |
| overall size x / y / z | 20.40 / 26.00 / 7.26 | 13.94 / 20.00 / 5.39 | 10.02 / 15.00 / 3.96 | BOUNDS | B |
| triangles | 196/82/38 | same | same | BOUNDS | B |

## spire_a (spikes of ice)

Five four-sided ice spikes standing together, each yawed and leaning its own way. `spire(seed, lod)` KO L198-214;
model KO L362.

| feature | value (m) | source | how |
|---|---|---|---|
| spikes lod0/1/2 | 5 / 4 / 2 | KO L203 | L |
| spike positions (x, z), heights, half-sizes | (0, 0) 14.0, half 1.9; (2.6, 0.9) 9.5, 1.5; (-2.2, 1.4) 7.5, 1.3; (0.8, -2.3) 5.5, 1.1; (-1.6, -1.9) 4.2, 0.9 | KO L202 | L |
| tallest | 14.0 (docstring L28 ✓) | KO L202 | L |
| foot | y -1.5 (foot depth 1.5) | KO L209 | L |
| foot rectangles | 3.80 x 3.04; 3.00 x 2.40; 2.60 x 2.08; 2.20 x 1.76; 1.80 x 1.44 | KO L209 | C: 2 half x 1.6 half |
| yaw of each | U(0, 90 deg) | KO L205 | L |
| tip offset | U(+-0.12) x height per axis; evaluated 1.68, 1.03, 0.14, 0.41, 0.55 | KO L204 | L / E |
| material / AO | `earth`; faces ICE_DEEP/ICE_SHADE/SNOW/ICE; AO (0.92, -1.0, 3.0) | KO L211-214 | L |
| overall size x / y / z | 7.59 / 15.50 / 6.05 | BOUNDS | B |
| triangles | 20/16/8 | BOUNDS | B |

## terrace_a (the Sanctum's terrace)

A rounded-corner block of ice with a flat snow top. `terrace(seed, lod)` KO L221-228; constant `TERRACE` KO L217;
model KO L363.

| feature | value (m) | source | how |
|---|---|---|---|
| `TERRACE` | (15.0, 10.0, 3.0) = half length, half depth, height | KO L217 | L |
| footprint at foot | 30.0 x 20.0 | KO L217, L226 | C (docstring L29 ✓) |
| top (walking surface) height | 3.0 | KO L217 | L |
| foot depth | 1.5 | KO L226 | L |
| corner radius | 1.6 | KO L226 | L |
| taper / top outline | 0.985 -> 29.55 x 19.70 | KO L226 | L / C |
| snow on top | flat fan at y 3.0, no thickness, `paint` SNOW | KO L227 | L |
| outline points per corner lod0/1/2 | 4/3/2 | KO L226 | L |
| rails, parapet, steps | absent (stairs are the separate `stair_a`) | - | A |
| AO | (0.9, -0.5, 2.0) | KO L228 | L |
| overall size x / y / z | 30.00 / 4.50 / 20.00 | BOUNDS | B |
| triangles; materials | 46/34/22; earth 32, paint 14 | BOUNDS | B |

## stair_a (one flight of the Sanctum stair)

Six stacked ice boxes, each running back to the rear, with snow-coloured treads; rises toward +z. `stair(seed, lod)`
KO L231-241; constant `STAIR` KO L218; model KO L364.

| feature | value (m) | source | how |
|---|---|---|---|
| `STAIR` | (5.0, 2.5, 1.5) = half width, half run, rise | KO L218 | L |
| width (x) | 10.0 | KO L218 | C: 2 x 5.0 (docstring L30 ✓) |
| run / length (z) | 5.0 (z -2.5..+2.5) | KO L218 | C: 2 x 2.5 |
| total rise | 1.5 | KO L218 | L |
| steps lod0/1/2 | 6 / 3 / 1 | KO L236 | L |
| riser (lod0) | 0.25 | KO L239 | C: 1.5 / 6 |
| tread / going (lod0) | 0.833 | KO L238 | C: 5.0 / 6 |
| step k front edge / top | z -2.5 + 0.833k / y 0.25(k+1): (-2.5, 0.25), (-1.667, 0.50), (-0.833, 0.75), (0, 1.00), (0.833, 1.25), (1.667, 1.50) | KO L238-240 | C |
| top tread (the flight's own landing) | 0.833 deep at y 1.5 | KO L238 | C |
| foot depth | 2.8 (so the upper flight, set 1.5 up, still reaches 1.3 below ground) | KO L240 | L |
| treads | top colour SNOW but material `earth` (hut/terrace snow is `paint`) | KO L240 | L |
| use in layout | two flights end to end: lower at lz -17.5 on the ground, upper at lz -12.5 raised 1.5 -> 10 m run, 3.0 m rise to the terrace top | L09 L932-936 | C |
| cheeks, rails, landings | absent | - | A |
| AO | (0.92, -0.5, 1.0) | KO L241 | L |
| overall size x / y / z | 10.00 / 4.30 / 5.00 | BOUNDS | B |
| triangles | 60/30/10 | BOUNDS | B |

## vault_a (the back way: tunnel through the ice)

A plain vaulted passage running along z, open at both ends: an inner and an outer profile (vertical sides then an
elliptical arch) joined by mouth rings. `vault(seed, lod)` KO L295-321; constant `VAULT` KO L292; model KO L365.

| feature | value (m) | source | how |
|---|---|---|---|
| `VAULT` | (3.25, 7.5, 2.2, 4.5) = half clear width, clear height, wall thickness, half length | KO L292 | L |
| clear width | 6.5 | KO L292 | C: 2 x 3.25 (docstring L31, L297 ✓) |
| clear height (inner crown) | 7.5 | KO L292 | L |
| length | 9.0 (z -4.5..+4.5) | KO L292 | C: 2 x 4.5 |
| wall thickness (sides and crown) | 2.2 | KO L292 | L |
| springing (sides turn into the arch) | 4.2 | KO L305 | C: 0.56 x 7.5 |
| inner arch | semi-ellipse, half-width 3.25, rise 3.3 (4.2 -> 7.5) | KO L307, L309 | C |
| inner sides | vertical from y -0.6 to 4.2 | KO L309 | L / C |
| outer width / outer crown | 10.9 / 9.7 | KO L309 | C: 2 (3.25 + 2.2) / 7.5 + 2.2 |
| outer arch | semi-ellipse, half-width 5.45, rise 5.5 (4.2 -> 9.7) | KO L309 | C |
| outer foot | y -1.6 (foot depth 1.6) | KO L309 | L |
| arch points lod0/1/2 | 9/7/5 (n + 1, n = 8/6/4) | KO L304, L307 | L |
| colours | inside ICE_DEEP x (0.8 + 0.3 t); outside ICE_SHADE -> SNOW by t^1.5; mouth rings ICE +-3 % | KO L313-320 | L |
| floor, doors, lights, interior fittings | absent | - | A |
| AO | (0.9, -0.5, 3.0) | KO L321 | L |
| overall size x / y / z | 10.90 / 11.30 / 9.00 | BOUNDS | B |
| triangles | 80/64/48 | BOUNDS | B |

## hall_a (the Sanctum)

A rounded-corner ice block bevelled in to a flat roof under snow, a small arched door at its foot, a row of window
slits high on its face and a second row on the bevel. `hall(seed, lod)` KO L244-273; model KO L366.

| feature | value (m) | source | how |
|---|---|---|---|
| `hx, hz, wall, roof` | 10.0, 5.0, 7.0, 9.6 | KO L251 | L |
| footprint at foot | 20.0 x 10.0 | KO L251, L254 | C (docstring L32 ✓) |
| foot depth | 0.5 | KO L254 | L |
| corner radius | 1.8 | KO L254 | L |
| wall height (eave) | 7.0 | KO L251 | L |
| wall taper / eave outline | 0.96 -> 19.2 x 9.6 | KO L254 | L / C |
| wall lean (front face) | 0.2 in over 7.5 (1.5 deg); 0.4 at each end | KO L254 | C |
| bevel | from the eave (y 7.0) to the roof (y 9.6); roof outline = eave x 0.74 (x), x 0.62 (z) = 14.208 x 5.952 | KO L257 | L / C |
| bevel slope | front: 1.824 in over 2.6 up (35 deg from vertical); ends: 2.496 in over 2.6 up (44 deg) | KO L257 | C |
| roof height | 9.6 (docstring "9.6 m high") | KO L251 | L |
| snow cap thickness / swell | 0.4 / 0.5 | KO L262 | L |
| overall height (snow peak) | 10.5 | KO L262, L92 | C: 9.6 + 0.4 + 0.5 (= BOUNDS) |
| door w x h | 2.2 x 3.4, sill 0, springing 2.3 | KO L263 | L / C |
| door rim (lod0/1) | 2.7 x 3.65 (0.25 band) | KO L108, L263 | C |
| door planes | rim z -5.03, door z -5.05 | KO L106, L110 | C |
| door stands proud of the wall | 0.043 (sill) .. 0.141 (rim head) | KO L254, L263 | C |
| face windows: count lod0/1/2 | 7 / 5 / 0 | KO L264-265 | L |
| face windows: positions | x = -7.4 .. 7.4 evenly (spacing 2.467 at lod0) | KO L265 | C: linspace(-hx + 2.6, hx - 2.6, 7) |
| face window size | 0.5 wide x 1.1 high, sill 5.0, head 6.1 | KO L266 | L |
| face window plane | z -4.83 | KO L266 | C: -0.962 hz - 0.02 |
| face window visible height | **0.225** (only y 5.875 .. 6.1; below that the leaning wall face is in front) | KO L254, L266; ray test | C + E (see discrepancies) |
| bevel windows (lod0) | 5 at x -5, -2.5, 0, 2.5, 5; each 0.5 wide, from y 7.65 to 8.612 (0.962 high, 1.149 along the slope), z -4.415 -> -3.786 | KO L267-272 | C: ya/yb = 7 + 2.6 x 0.25 / 0.62 |
| bevel windows offset from the bevel | stand 0.07 .. 0.12 in front of it | KO L269-272 | C |
| colours | walls ICE / ICE_SHADE +-4 %; bevel ICE -> SNOW; door and windows DOOR, rim DOOR_RIM | KO L253, L261, L266, L272 | L |
| interior (Wall of Prophecy) | absent | KO L22 | A |
| AO | (0.88, -0.3, 2.5) | KO L273 | L |
| overall size x / y / z | 20.00 / 11.00 / 10.05 | BOUNDS | B |
| triangles; materials | 218/128/75; earth 80, paint 138 | BOUNDS | B |

## tower_a, tower_b (round-topped ice towers)

A slightly tapering polygonal shaft (one flat face toward -z) under a half-ellipsoid dome; one arched window high on
-z and, at lod0, a slit lower down. `tower(seed, radius, height, lod)` KO L276-289; models KO L367-368.

| feature | tower_a | tower_b | source | how |
|---|---|---|---|---|
| radius R | 2.3 | 1.8 | KO L367-368 | L |
| height (dome top) | 17.0 | 12.0 | KO L367-368 | L (docstring L33 ✓) |
| foot depth | 1.0 | 1.0 | KO L283 | L |
| shaft sides lod0/1/2 | 12 / 8 / 6 | same | KO L280 | L |
| shaft top height | 14.93 | 10.38 | KO L282 | C: height - 0.9R |
| shaft circumradius foot -> top | 2.484 -> 2.30 | 1.944 -> 1.80 | KO L283 | C: 1.08R -> R |
| width across flats at foot (lod0) | 4.799 | 3.756 | KO L281, L283 | C: 2 x 1.08R cos 15 deg (= BOUNDS x, z) |
| diameter (to corners) at foot / shaft top | 4.968 / 4.60 | 3.888 / 3.60 | KO L283 | C |
| dome cap | radius R, height 0.9R = 2.07 | radius R, height 1.62 | KO L284 | C |
| dome bands lod0/1/2 | 4/3/2, alternating ICE (toned) and SNOW | same | KO L284 | L |
| arched window w x h | 1.15 x 2.2 | 0.90 x 2.2 | KO L286 | C: w = 0.5R |
| arched window sill / head | 11.53 / 13.73 | 6.98 / 9.18 | KO L286 | C: shaft - 3.4 / + 2.2 |
| arched window rim (lod0/1) | 1.65 x 2.45 | 1.40 x 2.45 | KO L108 | C |
| arched window plane | z -R cos(pi/sides) - 0.03 / -0.05 (rim/door) | | KO L286, L106 | C |
| arched window look | dark DOOR fan (drawn with `arch_door`), not lit | | KO L286 | L |
| slit (lod0) | 0.3 x 1.5, sill 6.12 (head 7.62) | sill 4.32 (head 5.82) | KO L288 | C: sill = 0.36 height |
| slit plane | z -2.33 | z -1.83 | KO L288 | C: -1.04R cos 15 deg - 0.02 |
| colours | shaft ICE_SHADE +-4 %, dome ICE/SNOW, windows DOOR / DOOR_RIM | | KO L283-288 | L |
| AO | (0.88, -0.3, 3.0) | | KO L289 | L |
| overall size x / y / z | 4.80 / 18.00 / 4.80 | 3.76 / 13.00 / 3.76 | BOUNDS | B |
| triangles; materials | 124/66/30; earth 108, paint 16 | same | BOUNDS | B |

## conifer_a, conifer_b

A thin trunk under tiers of snow-covered boughs (each tier a low cone, white above with a dark underside).
`conifer(seed, height, lod)` KO L324-342; models KO L369-370. **Not placed by the current layout** (see
discrepancies).

| feature | conifer_a | conifer_b | source | how |
|---|---|---|---|---|
| height | 10.0 | 7.0 | KO L369-370 | L (docstring L34 ✓) |
| foot depth (trunk) | 0.5 | 0.5 | KO L330 | L |
| trunk | 5-sided prism to y 2.5, radius 0.28 -> 0.20 (diam 0.56 -> 0.40) | to y 1.75 | KO L330 | L / C: top = 0.25 H |
| tiers lod0/1/2; sides | 5/4/3; 8/6/5 | same | KO L328-329 | L |
| tier rim heights (lod0, before a random sag of up to 0.03H) | 1.6, 3.2, 4.8, 6.4, 8.0 | 1.12, 2.24, 3.36, 4.48, 5.60 | KO L333, L336 | C: H (0.16 + 0.8 k/5) |
| tier apex heights | 4.6, 6.2, 7.8, 9.4, 10.0 | 3.22, 4.34, 5.46, 6.58, 7.0 | KO L333, L337 | C: min(rim + 0.3H, H) |
| tier radii (nominal; each vertex x U(0.85, 1.1)) | 3.00, 2.53, 2.06, 1.60, 1.13 | 2.10, 1.77, 1.45, 1.12, 0.79 | KO L334, L336 | C: 0.3H (1 - 0.78 k/5) |
| bough underside apex | rim + 0.05H | | KO L341 | L |
| materials / colours | trunk `fibre` TRUNK; boughs `paint` SNOW/SNOW_SHADE above, BOUGH beneath; no AO | | KO L330, L340-342 | L |
| overall size x / y / z | 5.81 / 10.50 / 5.62 | 3.89 / 7.50 / 3.86 | BOUNDS | B |
| triangles; materials | 90/58/40; fibre 10, paint 80 | same | BOUNDS | B |

## shard_a (splinter of ice)

Three (lod0) or two (lod1) four-sided ice spikes at random; no lod2. `shard(seed, lod)` KO L345-352; model KO L371.

| feature | value (m) | source | how |
|---|---|---|---|
| spikes lod0/1 | 3 / 2 | KO L349 | L |
| spike foot | y -0.6 (foot depth 0.6); centre U(+-0.9) in x and z | KO L350-351 | L |
| spike heights | U(2.0, 4.6); evaluated 3.30, 4.10, 2.99 | KO L350 | L / E |
| spike foot sizes | half (U(0.45, 0.8), U(0.35, 0.6)); evaluated 1.51 x 0.77, 1.19 x 1.18, 0.92 x 1.10 | KO L351 | L / E |
| tip offset | U(+-0.6) per axis | KO L351 | L |
| material | `earth`, ICE / ICE_SHADE +-5 %, no AO | KO L351-352 | L |
| overall size x / y / z | 2.66 / 4.70 / 1.58 (tallest tip 4.097) | BOUNDS | B |
| triangles | 12/8 | BOUNDS | B |

---

# Layout (`09_structures.py`) values compared with the kits

| item | layout value | kit value | agree? | layout source |
|---|---|---|---|---|
| Ko vault measures | 3.25, 7.5, 2.2, 4.5 | `VAULT` = (3.25, 7.5, 2.2, 4.5) | yes | L09 L846 |
| Ko vault side-wall obstacles | boxes at x +-4.35, half thickness 1.1, half length 4.5, top 9.7 | outer crown 9.7, wall 2.2 | yes (consistent) | L09 L915-917 |
| Ko terrace | 15.0, 10.0, 3.0 | `TERRACE` = (15.0, 10.0, 3.0) | yes | L09 L921 |
| Ko stair | 5.0, 2.5, 1.5 | `STAIR` = (5.0, 2.5, 1.5) | yes | L09 L922 |
| Ko hut half sizes, height with snow | (3.5, 2.8, 4.8), (2.8, 2.5, 4.4), (2.3, 2.1, 4.0) | hx, hz identical; snow peak 4.82 / 4.42 / 4.02 | yes (heights 0.02 lower, rounded) | L09 L950 |
| Ko hall obstacle | half 10 x 5, top +9.6 | roof 9.6 (snow peak 10.5) | yes (roof, not snow) | L09 L940 |
| Ko tower obstacles | r 2.3 / 1.8, top 17 / 12 (x scale) | R 2.3 / 1.8 (foot circumradius 2.484 / 1.944), height 17 / 12 | yes | L09 L946 |
| Ko gate spikes | spire_a at scale 1.25, circle r 3.6, top 17.0 | 14.0 x 1.25 = 17.5 | top 0.5 lower | L09 L906-907 |
| Ko spikes at the sheets | circle r 3.0k, top 14.0k | tallest 14.0 | yes | L09 L1021 |
| Ko shard obstacle | r 1.0, top 4.0 | tip 4.097, footprint about +-1.45 | approx. | L09 L1031 |
| Ko sheet obstacle | half width 0.52 WIDE, half thickness 0.055 TALL + 0.9, set back 0.05 WIDE (WIDE/TALL read from the GLB) | bow up to 0.11 w; foot half-thickness 0.085 h + 0.06 (2.10 for slab_a vs 2.22) | approximation, not a repeated constant | L09 L857-860 |
| Ko gate / plaza | gap 2 x 6.5 = 13 m ("a fighter of 5.2 m passes"); plaza radius 26 | - | - | L09 L845, L949 |
| Ko trees | `site.tree('spruce_b' / 'spruce_c')`, 8.3-15.7 m (island trees) | kit conifer_a / conifer_b (10 / 7 m) | **kit conifers unused** | L09 L998-1006 |
| Po terrace obstacle | half 6.0 x 3.2, top ground + 3.4 | half 6.0 x 3.125, top 2.75 | **no: depth +0.075, top +0.65** | L09 L520 |
| Po pinnacle obstacle tops | 22 / 16 / 12 (x scale) | tips 24 / 18 / 13 | **no: 1-2 m lower** (obstacle tops, plausibly deliberate below the narrow tips) | L09 L480 |
| Po pinnacle walk-round radii | 5.6 / 4.4 / 3.3 | main spire base 5.38 / 4.03 / 2.91; ground section max radius 9.26 / 6.05 / 5.03 (lesser spires) | close to the main spire only | L09 L479 |
| Po rock obstacle | radius 3.3, top 4.5 (x rf/3.3) | ground section max radius 3.96, top 5.09 | **no: smaller** | L09 L479-480, L595-596 |
| Po dome obstacles | radius 5.1 / 4.0 / 2.9 / 5.6 (a / b / c / stack); top 4.6 (a, b, stack) and 3.2 (c) | ground radius 4.5 / 3.5 / 2.5 (skirt foot 5.22 / 4.06 / 2.90); crowns 3.51 / 2.73 / 2.50 / 3.55 | **no: radii and tops larger** (obstacles, not repeats) | L09 L536, L576 |
| Po stack's small dome obstacle | at local (-3.6, -1.2), r 2.3, top 2.0 | centre (-3.6, -1.2), r 1.9 (skirt 2.204), height 1.5 | position yes; size larger | L09 L577-579 |
| Po pennant obstacle | r 0.3, top 6.0 | pole top 6.2 | top 0.2 lower | L09 L511, L532 |
| Po gate / field | gap 2 x 6.5 = 13 m; Koli pitch 46 x 30; terraces at 19.6 from the pitch's centre line, 3 per side at 12 m spacing (36 m continuous); kerb stones every 5.75 / 6.0 | kerb 3.06 long, terrace 12 m long | consistent | L09 L478, L514-528 |

---

# Discrepancies and uncertainties

1. **Hall face windows mostly buried (code vs docstring).** KO L32/L247 promise "a row of small windows high on
   its face". The 7 slits (0.5 x 1.1, sill 5.0) are drawn on the plane z = -4.83 (KO L266), but the wall leans in
   (taper 0.96, KO L254) and its face is at |z| = 4.853 at the sill. The slit plane meets the wall at y = 5.875,
   so only the top 0.225 m of each 1.1 m slit is in front of the wall. A front-facing ray test on the lod0 mesh
   confirms it (earth hit at y 5.05-5.80, paint at 5.90-6.08).
2. **Ko doorways are not recessed.** The docstrings (KO L10, L103, L116) describe "a recessed arched doorway ... the
   recess in deepening teal". `arch_door` draws two flat fans 0.03 m and 0.05 m in front of the foot plane in one
   flat colour each (KO L106-112). Because the walls lean in, the door panel stands proud of the wall by
   0.07-0.18 m on the huts and 0.04-0.14 m on the hall (computed). The tower "arched window" is the same dark
   panel (no light).
3. **Lower part of the Po doorways covered by the dome.** The dark opening sits 0.22 m behind the surround face
   (PO L98). On the faceted lod0 shell it is behind the dome's own surface near the ground: ray tests at the
   doorway centre hit sand (`earth`) up to about 0.45-0.6 m on dome_c, about 0.15-0.3 m on dome_stack_a and
   about 0.05-0.15 m on dome_b. dome_a is clear.
4. **Po "holes" are painted discs.** The window holes and door openings are flat dark fans; nothing is cut. The
   docstring's level note (PO L30: lod1 has "the holes as flat marks") holds at every level. lod2 is "the
   masses", but dome_a/b/c still keep 1 hole at lod2 (PO L114). dome_stack_a keeps none (PO L130).
5. **Po pennant cloth does not touch its pole.** The cloth starts at x 1.15, z 0.21, y 5.9 (PO L221). The pole's
   top is at x 0.9 with half-width 0.045 (PO L213-215), which leaves a gap of about 0.2 m. The cloth hangs
   vertically (a banner), not as a horizontal flag.
6. **Po door surround barrel is open at its back** (minor, smooth-ellipsoid estimate). The barrel stops at
   z = -0.62r with no back face (PO L93-95). At its top it stands clear of the dome surface by about 0.05 m
   (dome_a) and 0.32-0.34 m (dome_b, dome_c, dome_stack_a). Not checked in a render.
7. **Kit conifers are unused.** The current `ko_koro` plants island spruces (`spruce_b`/`spruce_c`, 8.3-15.7 m,
   L09 L998-1006) instead of `koro_ko/conifer_a/b`. Only an old build output
   (`dist-264/world/matanui.js`) still references them.
8. **Layout disagreements** (table above). Ko's repeated constants (VAULT, TERRACE, STAIR, hut sizes, hall,
   towers) agree. Po's obstacle values do not repeat kit constants and differ from the kit geometry:
   - terrace box top 3.4 vs 2.75, half depth 3.2 vs 3.125;
   - pinnacle tops 22/16/12 vs 24/18/13;
   - dome radii and tops larger than the domes;
   - rock smaller than the rock.
9. **"A fighter" is not defined in the kits.** The Ko terrace is "a fighter's shoulder high" at 3.0 m (KO L222).
   The Po rock is "shoulder-high to a fighter" with tops at 3.66-5.09 m (PO L180, L187). The shard is "a
   fighter's height", tallest 4.10 m (KO L35, L346). The only fighter size in the code is the layout's "a
   fighter of 5.2 m" (L09 L478, L845). These phrases are approximate and not checked against a defined value.
10. **Nominal vs bounding sizes.**
    - Po domes are "9, 7, 5 m across" at the ground; the skirt makes the lod0 bbox 10.44/8.12/5.80 at 1.6 m
      below ground.
    - The hall is "9.6 m high" to its roof; the snow peak is 10.5.
    - A Ko sheet "thins to an edge", but its crest is still 0.28-0.41 m thick.
    - Every BOUNDS size and min/max was reproduced from the code. No disagreement between code and BOUNDS was
      found.
11. **Random-derived (E) values.** Pinnacle bases and spires, rock, kerb, slab widths and points, spike tips,
    shards, conifer jitter and hole azimuths are deterministic only for the current SEEDs and RNG draw order.
    The layout also scales several pieces (rocks, pinnacles, sheets, spires, towers) per placement, so in-world
    sizes are kit size x scale.
12. **Colours.** The tuples are 0..1 values as written. `glb.py` stores them as normalised bytes in COLOR_0 with
    no conversion (glb.py L5, L80), and these files do not say whether the game reads them as sRGB. Final vertex
    colours are further jittered (+-6 % Po, +-4 % Ko) and darkened toward the ground by each model's AO triple
    (ARCH L285-301). `DOME_DARK` is defined but unused (PO L45).
13. **Minor coplanarity.** The tower arched-window rim and slit lie within about 1-3 cm of the shaft face, because
    they are placed from the top radius and the shaft tapers (KO L283, L286, L288). They render in front in the
    ray test, but close enough that z-fighting at distance is possible.
