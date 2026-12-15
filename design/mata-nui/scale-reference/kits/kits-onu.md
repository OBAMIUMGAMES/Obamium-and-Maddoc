# Onu-Koro: dimensions of the plan and of every kit model

Sources (all paths relative to the repository root):

| short | file |
|---|---|
| `plan` | `tools/matanui/kits/plan_onu.py` |
| `kit` | `tools/matanui/kits/kit_koro_onu.py` |
| `arch` | `tools/matanui/kits/arch.py` (the primitives: `box`, `prism`, `dome`, `frustum`, `pool`, `halo`) |
| `lay` | `tools/matanui/09_structures.py`, function `onu_koro` (lines 1152-1468) |
| `bounds` | `design/mata-nui/scale-reference/kits/kit-bounds.txt` (lod0 boxes measured from `assets/world/kits/koro_onu.glb`) |

Units and frames. Metres, +Y up. The cavern frame (`plan:6-7`): x east, z south, origin on the floor at the cavern's
middle; a bearing is degrees from north, clockwise (`plan.at(b, r) = (r sin b, -r cos b)`, `plan:48-50`). A piece's
origin is its middle on the ground, and its front looks toward -z (`kit:35`). `lay` sets every piece on the cavern
floor height `FLOOR`, so y = 0 in a piece is the cavern floor. The ladders are the exception: they stand on the terraces.

How obtained (last column of every table):
- **C**: a constant or literal in the code.
- **A**: arithmetic on C values, shown in the row.
- **E**: evaluated by running `plan_onu`'s own functions read-only (`python3 -B`, so no bytecode is written; nothing in
  `kit_koro_onu.py` was executed).
- **B**: from `bounds` (not re-derived).

Only `porch_a` has three levels. Every other model is lod0 only (`kit:681`, `ONE`: "only ever seen from near").

---

## 1. The cavern plan (`plan_onu.py`)

### 1a. Plan constants (C)

| feature | value (m unless said) | source | how |
|---|---|---|---|
| Half-axes A (east-west), B (north-south) | 125.0, 100.0 → ellipse 250 x 200 | plan:16 | C |
| Outline corners N | 72 (one every 5°) | plan:17 | C |
| Wall profile `WALL` | (6.0 m high, 0.0 in), (13.0 m high, 2.2 m in) | plan:18 | C |
| `WALL_TOP` (inset where the wall meets the roof) | 4.6 | plan:19 | C |
| `ROOF_EDGE` (roof over the floor at the wall) | 15.5 | plan:20 | C |
| `ROOF_RISE` (extra height at the middle) | 9.0 | plan:20 | C |
| Roof unevenness term | ±1.1 (`1.1·sin(0.11x+1.3)·cos(0.13z+0.4)`) | plan:99 | C |
| Outline wave factor | `0.945 + 0.032 sin(3t+0.6) + 0.018 sin(5t+2.1) + 0.01 sin(9t+4.0)`, clamped ≤ 1.0 | plan:44-45 | C |
| Door `in` | bearing 20.0°, tunnel leaves due north (0, -1) | plan:24 | C |
| Door `mine` | bearing 95.0°, tunnel leaves due east (1, 0) | plan:24 | C |
| `BAY` (straight wall a door stands in) | 11.0 | plan:25 | C |
| `CLOSED` mouths (barricaded) | bearings 148.0° and 250.0° | plan:26 | C |
| `TUNNEL_W`, `TUNNEL_H` | 7.0 clear width at floor, 7.6 clear height ("a fighter of 5.2 m passes") | plan:31 | C |
| `PLAZA` | centre (0.0, 12.0), radius 26.0 | plan:32 | C |
| `PATH_W` | 6.0 | plan:33 | C |
| `STREAM_W` | 1.3 | plan:34 | C |
| `STREAM` polyline | (-131,38) (-84,54) (-46,47) (-10,57) (28,50) (64,60) (98,47) (132,40) | plan:37 | C |
| `MINE.tunnel` (mine door to the chamber's wall) | 44.0 | plan:30 | C |
| `MINE.r` (chamber radius) | 25.0 | plan:30 | C |
| `MINE.ring` (walked ring width) | 7.0 | plan:30 | C |
| `MINE.steps` | (18.0, -3.2), (12.5, -6.4), (7.5, -9.6) | plan:30 | C |
| `MINE.lift` (platform radius) | 4.6 | plan:30 | C |
| `MINE.gang` (gangway width) | 5.0 | plan:30 | C |
| `MINE.roof` (chamber apex over the ring) | 15.0 | plan:30 | C |
| `MINE.depth` (shaft bottom) | -30.0 | plan:30 | C |

### 1b. Evaluated and computed figures

| feature | value | source | how |
|---|---|---|---|
| `radius(b)`: 0° / 20° / 45° / 90° / 95° | 97.10 / 99.40 / 103.40 / 112.87 / 113.52 | plan:40-45 | E |
| `radius(b)`: 135° / 148° / 180° / 225° / 250° / 270° / 315° | 109.83 / 104.76 / 91.90 / 105.31 / 115.08 / 123.38 / 98.88 | plan:40-45 | E |
| `radius` min / max over all bearings | 91.82 at 176.7°, 123.46 at 268.4° | plan:40-45 | E (0.01° steps) |
| Wave factor actually applied (radius ÷ ellipse) | 0.887 – 1.000; clamped at 1.0 on 2 % of bearings | plan:44-45 | E |
| Outline corners | 74 (72 − 2 door corners + 2·2 bay corners); bays at index 4 (`in`) and 20 (`mine`) | plan:67-85 | E |
| **Outline extent x** | **-123.38 … +113.09 → 236.47 m** | plan:67-85 | E |
| **Outline extent z** | **-97.10 … +91.90 → 189.00 m** | plan:67-85 | E |
| **Floor area inside the outline** | **35,050 m²** (shoelace; 89.3 % of the 39,270 m² ellipse) | plan:67-85 | E |
| Outline perimeter | 675.1 m; edge length 3.45 – 11.0 (mean 9.12) | plan:67-85 | E |
| `rho(x,z)` | 0 at the middle, 1 at the wall foot along the same bearing | plan:88-93 | C |
| **Roof at the middle** `roof(0,0)` | **25.476** (15.5 + 9.0 + 1.1·sin 1.3·cos 0.4) | plan:96-99 | E (= bounds y max) |
| Roof at the plaza centre (0, 12) | 23.94 | plan:96-99 | E |
| `roof()` over the floor, min / max / mean (1 m grid, rho ≤ 1) | 14.47 at (-55, -77) / 25.59 at (2, -3) / 19.99 | plan:96-99 | E |
| `roof()` at the wall foot (rho = 1) | 15.5 ± 1.1 → 14.4 – 16.6 (analytic); outline corners 14.44 – 16.59 | plan:96-99 | A, E |
| Roof over the plaza rim | 23.08 – 24.79 | plan:96-99 | E |
| Door `in` middle | (33.996, -93.404); radius 99.40 | plan:53-56 | E |
| Door `in` bay corners | (28.496, -93.404) – (39.496, -93.404): 11.0 m, runs east-west | plan:78-82 | E |
| Door `mine` middle | (113.087, 9.894); radius 113.52 | plan:53-56 | E |
| Door `mine` bay corners | (113.087, 4.394) – (113.087, 15.394): 11.0 m, runs north-south | plan:78-82 | E |
| Roof at the bays' corners | `in`: 14.99 / 15.06; `mine`: 16.07 / 14.75 | plan:96-99 | E |
| Closed mouth 148° | wall foot (55.51, 88.84), radius 104.76; barricade at r − 0.7 → (55.14, 88.25) | plan:40-50, lay:1357 | E |
| Closed mouth 250° | wall foot (-108.14, 39.36), radius 115.08; barricade at (-107.48, 39.12) | plan:40-50, lay:1357 | E |
| **Mine centre** `mine()` | **(182.087, 9.894)**: mine door + 69.0 east (44.0 + 25.0); 182.36 from the cavern middle | plan:59-64 | E, A |
| Mine chamber west / east edge (x) | 157.09 / 207.09 (wholly outside the cavern outline) | plan:59-64 | A |
| Plaza | diameter 52.0; circle 2,123.7 m²; the drawn 28-gon 2,105.9 m²; rho at centre 0.131 | plan:32, kit:206 | A, E |
| Plaza to the `in` door | 110.75 to the centre, 84.75 to the plaza's edge (straight line) | plan:32, 53 | E |
| Mine door to the plaza centre | 113.11 | plan:32, 53 | E |

### 1c. Paths (`plan.paths()`, plan:102-112), all 6.0 m wide (`PATH_W`, plan:33)

| path | polyline (cavern frame), evaluated | length | how |
|---|---|---|---|
| `door` (door → plaza) | (33.996, -92.404) → (30.996, -63.404) → (16.0, -32.0) → (7.0, -13.0) | 84.98 | E |
| `south` (plaza → over the stream → Turaga's hut) | (0.0, 37.0) → (-4.0, 55.0) → (-2.0, 70.0) | 33.57 | E |
| `east` (plaza → mine door) | (25.0, 12.0) → (52.0, 8.0) → (84.0, 13.0) → (112.087, 9.894) | 87.94 | E |
| `west` | (-25.0, 12.0) → (-54.0, 6.0) → (-84.0, 12.0) → (-104.0, 6.0) | 81.09 | E |
| all four | 287.58 m; about 1,725 m² (length x 6.0) | | A |

The paths start 1 m inside the plaza rim and the doors (`pz ± pr ∓ 1`, `pr - 1`, `dz + 1`, `mx - 1`: plan:108-111).

### 1d. Stream

| feature | value | source | how |
|---|---|---|---|
| Water width | 1.3 (half 0.65) | plan:34, kit:200 | C |
| Wet banks (dark rock strip under it) | 1.3 + 2·0.9 = 3.1 wide | kit:201 | A |
| Water surface height | y 0.05 (banks 0.025): a flat strip on the floor, no channel and no depth | kit:200-201 | C |
| Polyline length | 272.77 (end to end) | plan:37 | E |
| Length inside the wall foot | 211.6; it enters at about (-100.8, 48.3) and leaves at (103.4, 45.9). The ends (rho 1.16 and 1.21) lie under the wall | plan:37, 88 | E |
| Nearest approach to the plaza | 42.44 from the centre, 16.44 clear of the rim | plan:129-136 | E |
| South path crossing (slab_a) | (-3.87, 55.97), path direction (0.132, 0.991) | lay:1380 | E |

### 1e. What `09_structures.py` repeats or overrides

| item in `lay` | value | relation to plan/kit | source |
|---|---|---|---|
| `TW, TH` | `P.TUNNEL_W`, `P.TUNNEL_H` = 7.0, 7.6 | imported from the plan | lay:1171 |
| `LEG2` | 22.0 | its own literal. The tunnel's north leg, room's south wall → door `in` (`jz = cz + dz − LEG2 − ROOM`, lay:1181). Not in plan or kit | lay:1171 |
| `ROOM` | 4.5 | repeats junction_a's half-size `h = 4.5` (kit:284) as a separate literal | lay:1171 |
| `PORCH` | 14.0 | repeats porch_a's passage length `L = 14.0` (kit:304) as a separate literal | lay:1171 |
| `ROOF_MAX` | 15.5 + 9.0 + 1.5 = 26.0 (rock-cover test; the drawn apex is 25.476) | plan:20 | lay:1177 |
| Rock cover required | ≥ 10.0 over the cavern (with `ROOF_MAX`) and over the mine (with `MINE.roof` 15.0, sampled to r + 4 = 29); ≥ 2.0 over the tunnel legs (taken as 9.0 tall) and over the buried porch line (TH + 1.9 = 9.5) | | lay:1193-1198 |
| Canyon must open | ≥ 30 m east of the room (index `2·(PORCH+16)` = 60 at 0.5 m steps) | | lay:1182-1186 |
| Porch threshold / floor | mouth = first open ground + 0.6; FLOOR = highest ground 0.5–7.0 m before the door + 0.12 | | lay:1188-1192 |
| Cavern deck roof | `ROOF_EDGE − 0.5` = 15.0 | plan:20 | lay:1258 |
| Tunnel decks | width `TW` 7.0; roof 7.6 (porch), 7.0 (legs, mine way: matches the rib lintel at 7.0, kit:262-263); room hx = hz 4.5, roof 8.0 (the model is 8.6 high) | | lay:1221-1225, 1415 |
| Tunnel pieces | every ≤ 8.0 m, ends overlapping (`n = ceil(l/8)`); Lightvine 2.8 m (TW/2 − 0.7) off the axis | | lay:1232-1241 |
| Gate tunnel ends | leg 2 from (jx, jz + 4.5) to door `in` − 1.4 (portal_a's back face is at +1.4) | | lay:1251 |
| Mine tunnel | from mine door + 1.4 to mine centre − 25 + 0.6 → 43.2 m → 6 pieces | plan:30 | lay:1413-1414, A |
| Bay side walls (obstacles) | boxes 2.0 x 2.0 at ±(TW/2 + 1.0) = ±4.5 across the door, 0.4 out, top FLOOR + 9.0 (the portal jambs span 3.5–5.5 and reach 9.6) | kit:226 | lay:1262-1264 |
| `free()` clearances | wall 3.0 (columns 7.0); plaza R + r + 1.0; paths PATH_W/2 + r + 1.2; stream STREAM_W/2 + r + 1.0; doors 16 + r; neighbours r + r' + 1.6 | plan | lay:1268-1281 |
| `HUTS` (radius, obstacle top) | hut_a (3.0, 3.9), hut_b (3.75, 4.6), hut_c (2.5, 3.5); solid radius r + 0.25 | kit:697-699 radii repeated; the tops differ from the model (see §2.10–2.13) | lay:1292, 1300 |
| Turaga's hut | at (-2.0, 86.0), door north; solid r 5.3, top 6.0; pikes at (±3.4, −7.2); shrine place kept: (-2.0, 72.0), r 5.5 | | lay:1316-1322 |
| Stable | at (-92.0, -9.0), front south; solid r 5.2, top 3.6; pen box at (-92.0, -4.8), half 4.6 x 3.3, top 1.4 | | lay:1324-1325 |
| Stalls | 4 tries at R + 3.2 = 29.2 from the plaza centre, at -62°, -46°, -30° and -14° (from +x toward -z); solid r 2.3, top 2.9 | plan:32 | lay:1327-1330 |
| Ring huts | at R + 8.5 = 34.5 from the plaza centre, every 21° from 8° | plan:32 | lay:1333-1336 |
| Huts along the ways | every 12.5 along `east`, `west`, `door`, 10.5 off the axis | | lay:1338-1343 |
| Huts in the wall | every 9.5° from 4°, at radius(b) − 0.6; none within 9° of a door/closed mouth or 9 m of the stream | | lay:1345-1354 |
| Barricades | at radius(b) − 0.7, obstacle half 5.5 (BAY/2) x 1.2, top FLOOR + 9.0 | plan:25-26 | lay:1356-1361 |
| Lamps on the ways | every 15.0 along each path, PATH_W/2 + 1.1 = 4.1 off the axis; solid r 0.35, top 4.0 | | lay:1365-1370 |
| Plaza lamps / benches | 8 bearings (20° + 45k) at R − 1.2 = 24.8; benches at R − 1.0 = 25.0; bench box 2.5 x 0.6, top 0.52 | plan:32 | lay:1371-1378 |
| Columns | grid 21 m from x -113 … 114, z -88 … 89, jitter ±5; scale = roof(x,z)/20; solid r 2.5·scale (a) / 1.9·scale (b) | plan:16, 96 | lay:1385-1391 |
| Stalactites | 70 tries at 0.141–0.849 of radius(b) (√0.02 … √0.72); hung at FLOOR + roof(x,z) − 0.6; scale 0.8–1.5 | plan:96 | lay:1394-1399 |
| Mine decks | ring 25 → 18 (`ring_in` = 18.0), roof 10.0; gangway centre x 11.3, half 7.5 x 2.3 (so 4.6 wide, the model's 5.0); lift disc r 4.4 (model 4.6); pit disc r 18.0 at −3.2, roof 13.0 | plan:30 | lay:1417-1425 |
| Mine gear radii | carts R − 2.2 = 22.8 (solid 1.4, top 1.8); ore 23.2 (1.4, 1.4); winches ring_in + 1.5 = 19.5 (1.3, 2.3); racks 24.1 (1.2, 2.0); props 24.5 (0.5, 3.6); ladders at 17.75, 12.25, 7.25 on y −3.2, −6.4, −9.6 | | lay:1441-1455 |
| Mine walking lane | `lane` = 18.0 + 1.8 = 19.8; the comment's "lane of 3.4 m" = 18.0 → 21.4 (cart solid's inner edge), which includes the 0.45 m kerb | | lay:1438-1442, A |

---

## 2. The models

### 2.1 cavern_a: the cavern (one model, cavern frame)

| feature | value | source | how |
|---|---|---|---|
| Floor | flat, y 0.0; 8 m squares over x -133 … 131, z -112 … 112; a square is kept if any corner has rho ≤ 1.04 | kit:158-166 | C |
| Floor slab as built | x -133 … 123, z -104 … 96; 648 squares = 41,472 m² (it runs past the wall, hidden) | kit:158-166 + plan.rho | E |
| Wall foot | the 74-corner outline (§1b: 236.47 x 189.00, 35,050 m²) | kit:154, plan:67 | E |
| Wall inset at 6.0 m height | `0.5·(1 + sin 1.7k)` = 0.0 – 1.0 (not `WALL[0][1]` = 0.0, which is unused) | kit:173 | A, E |
| Wall inset at 13.0 m | 2.2 ± 0.7 (`0.7 sin(2.9k+1)`) → 1.51 – 2.90 | kit:174, plan:18 | A, E |
| Wall inset at its top | 4.6 ± 0.9 → 3.70 – 5.50 | kit:175, plan:19 | A, E |
| Wall top height (= roof() at that point) | 14.75 – 17.09 | kit:176 | E |
| Bay corners | upright (no lean); no wall face across the bay (a portal piece fills it) | kit:156, 171, 181 | C |
| Roof rings | the wall-top ring, then rings at 0.72, 0.44, 0.2 of its x/z, each at roof() − 1.3·wob (wob ≈ 0…1) | kit:186-188 | C |
| Roof ring heights | 0.72: 18.27 – 21.15; 0.44: 21.69 – 23.53; 0.2: 21.96 – 24.08 | kit:186-188 | E |
| Roof apex | (0, 25.476, 0) | kit:195 | E (= bounds) |
| Floor-to-roof clear height | 14.75 – 17.09 where the wall meets the roof, rising to 25.48 at the middle; over the plaza 23.1 – 24.8 by roof() | | E |
| Stream | water 1.3 wide at y 0.05, wet banks 3.1 wide at y 0.025, laid every 6.0 m | kit:200-201 | C, A |
| Paths | 6.0 wide (±3.0) at y 0.035, laid every 4.5 m. At a bend the strip keeps its half-width across the mean direction, so it narrows a little there | kit:203-204 | C |
| Plaza | 28-gon, radius 26.0 at (0, 12), y 0.05, in rings at 0 / 9.36 / 18.2 / 26.0 (0.36 R, 0.7 R) | kit:205-215 | C, A |
| Overall lod0 bounds | 265.31 x 25.48 x 200.00; x -133.0 (floor slab) … 132.31 (stream's east end + bank half-width); z -104 … 96 (floor slab) | bounds | B, A |

### 2.2 mine_a: the Great Mine (origin = mine centre at ring level; tunnel comes in from −x)

| feature | value | source | how |
|---|---|---|---|
| Chamber radius / diameter | 25.0 / 50.0 (28-gon) | kit:475, plan:30 | C |
| Chamber wall | r 25.0 at y 0 → 23.5 at y 8.0 → 18.0 at y 14.0 (roof − 1) → apex y 15.0 | kit:503, 511 | C, A |
| Opening for the tunnel (toward −x) | 2 of 28 wall segments, chord 11.13 wide x 7.6 (TUNNEL_H) high | kit:506-507 | E |
| Ring (walked) | r 25.0 → 18.0, 7.0 wide, y 0.0 | kit:481-489 | A |
| Kerb on the ring's inner edge | r 18.45 → 18.0 (0.45 wide), 0.5 high; open toward +x for the gangway (2 segments, chord 8.21) | kit:513-521 | C, E |
| Terrace 1 | y −3.2, r 18.0 → 12.5 (5.5 wide) | kit:481-482 | A |
| Terrace 2 | y −6.4, r 12.5 → 7.5 (5.0 wide) | kit:481-482 | A |
| Terrace 3 | y −9.6, r 7.5 → 3.3 (4.2 wide: `7.5 − 4.2`) | kit:481-482 | A |
| Risers | 3.2 each (3 of them) | plan:30 | A |
| Shaft | r 3.3 at y −9.6 → 3.036 at y −30.0 (diameter 6.6 → 6.07); 20.4 deep below terrace 3, 30.0 below the ring | kit:496-501 | A |
| Lift platform | r 4.6 (diameter 9.2), 14 sides, y −0.5 … 0.0; it hangs at ring level over the shaft and overhangs it by 1.3 | kit:523-525 | C, A |
| Gangway | x 4.2 … 18.3 (14.1 long), 5.0 wide (z ±2.5), deck y −0.35 … 0.0, toward +x | kit:526-527 | A |
| Gangway handrails | posts 1.2 high at x 5.0, 8.18, 11.35, 14.53, 17.7 on both edges; rail y 1.10 – 1.22 | kit:528-531 | A |
| Gantry legs | 3 (at +z, −z, −x), from r 17.0 at y 0 (1.0 inside the ring edge) to r 1.02 at y 11.5; 0.6 → 0.48 square | kit:532-535 | A |
| Gantry head / wheel | head y 11.2 – 12.0, r 1.3 → 1.0; wheel y 10.2 – 11.3, r 0.8 | kit:536-537 | C |
| Ropes | 4, from r 4.1 at y 0 to r 0.41 at y 10.4; 0.07 thick | kit:538-540 | A |
| Wall lightstones | 7 at r 23.9, centre y 5.2 (0.68 across, 1.0 tall); light pools r 7.5 centred at r 21.5 | kit:542-545 | A |
| Terrace lightstones | 5 per terrace at r 17.2 / 11.7 / 6.7, y step + 0.45 (0.44 across, 0.6 tall); pools r 4.6 at r − 2.0 | kit:546-549 | A |
| Overall lod0 bounds | 55.88 x 45.00 x 56.55; y −30 … 15; x −29.0 = a light pool (21.5 + 7.5), not rock (the rock is 50.0 across) | bounds | B, A |

### 2.3 portal_a: a door's bay in the cavern wall (−z looks into the cavern)

| feature | value | source | how |
|---|---|---|---|
| Bay width | 11.0 (`BAY`, half 5.5) | kit:224, plan:25 | C |
| Total height | 19.0 above the floor (foot to −1.2) | kit:224, 226 | C |
| **Clear opening** | **7.0 wide (2·TW) x 7.6 high (TH)**, open | kit:75, 225-227 | A |
| Jambs | x ±3.5 … ±5.5 (2.0 wide each), y −1.2 … 9.6, z −0.5 … 1.4 (1.9 deep) | kit:225-226 | C |
| Lintel | y 7.6 … 9.6 (2.0), z −0.6 … 1.4 | kit:227 | C |
| Upper courses | y 9.6 – 13.5 (z −0.35 … 1.4); 13.5 – 19.0 (z −0.2 … 1.4) | kit:228-229 | C |
| Lightstone over the door | centre y 8.6, z −0.85; 0.68 across, 1.0 tall; light on the wall r 3.4; on the floor r 6.0 centred 3.6 in front | kit:231-233 | A |
| Roof at the bays | 14.75 – 16.07 (§1b), so the top ~3–4 m of the 19 m stands above the cavern roof | plan:96 | E |
| Overall lod0 bounds | 12.00 x 20.20 x 11.70 (x and z set by the floor light pool r 6.0) | bounds | B |

### 2.4 barricade_a: a mouth not dug (`portal(shut=True)`)

| feature | value | source | how |
|---|---|---|---|
| Frame | as portal_a: 11.0 x 19.0, opening 7.0 x 7.6 | kit:224-229 | C |
| Stone wall in the opening | x ±3.5, y 0 … 3.4, z 0.3 … 1.2 | kit:236 | C |
| Darkness behind | y 3.4 … 7.6, z 0.9 … 1.0 | kit:238 | C |
| Timbers | 6 at x −3.0, −1.8, −0.6, 0.6, 1.8, 3.0; 0.4 x 0.32; 7.4 tall (TH − 0.2), feet at z 0.1, tops leaning ±0.5 in x and +0.5 in z | kit:239-242 | A |
| Cross timbers | 2 at y 2.2 – 2.54 and 5.2 – 5.54, x ±3.7 | kit:243-244 | A |
| Layout obstacle | 11.0 x 2.4, top 9.0 | lay:1360 | C |
| Overall lod0 bounds | 12.00 x 20.20 x 11.70 | bounds | B |

### 2.5 porch_a: the way in, post and lintel (−z looks out; the passage runs along +z; in daylight, material `stone`)

| feature | value | source | how |
|---|---|---|---|
| Standing stones (2) | foot y −1.6, 2.2 x 2.4 at x ±4.5, z 0.4; top y 7.75, 1.84 x 2.1 at x ±4.4, z 0.45 | kit:306-307 | A |
| **Clear width between the stones** | **6.80 at the foot, 6.96 at the top** | kit:307 | A |
| Lintel | 12.6 long (x ±6.3), y 7.75 … 9.45 (1.7 thick), z −1.0 … 1.7 (2.7 deep) | kit:308 | A |
| **Clear height under the lintel** | **7.75** (TH + 0.15; floor at y 0) | kit:308, 316 | A |
| Passage length | 14.0 (`L`) | kit:304 | C |
| Passage walls | x ±3.5 … ±5.2 (1.7 thick), y −1.6 … 9.45, z 1.6 … 14.0 (lod0 in three bays: 1.6–5.5, 5.5–9.8, 9.8–14.0) | kit:310-313 | A |
| Roof slab | x ±5.2, y 7.75 … 9.45 | kit:314 | A |
| **Passage clear section** | **7.0 wide x 7.75 high** | kit:313-314 | A |
| Floor slab | x ±5.2, y −1.0 … 0.0, z −1.2 … 14.0 (lod0, lod1) | kit:316 | C, A |
| Sill | x ±4.1, y −1.0 … 0.08, z −1.9 … −1.2 | kit:317 | A |
| Lightstone (lod0) | at (3.15, 4.4, 10.5), 0.48 across, 0.75 tall; light on the wall r 2.6 | kit:319-322 | A |
| lod1/lod2 | the passage closed by a dark face at z 2.6, 7.0 x 7.75 | kit:324 | A |
| Layout | walls 1.7 x 14.7 at ±4.35, top FLOOR + 9.45 (foot −1.0); roof box 10.4 x 14.0 from FLOOR + 8.2; ground hole 8.6 x 14.0 under FLOOR + 8.6; deck 7.0 wide, roof 7.6 | lay:1213-1221 | A |
| Overall lod0 bounds | 12.60 x 11.05 x 15.90 (y −1.6 … 9.45, z −1.9 … 14.0) | bounds | B |

### 2.6 tunnel_a / tunnel_b / tunnel_r / tunnel_rl: 8 m of tunnel (runs along z)

| feature | value | source | how |
|---|---|---|---|
| Length | 8.0 (z ±4.0) | kit:253 | C |
| Section (x, y) | floor ±3.5 at 0 → ±3.75 at 4.4 → ±2.5 at 7.1 → crown 0 at 7.75 | kit:254 | A |
| Width at floor / widest (y 4.4) | 7.0 / 7.5 | kit:254 | A |
| Crown | 7.75 (TH + 0.15) | kit:254 | A |
| Rib (mid-length) | posts x ±2.95 … ±3.6 (0.65 wide), y 0 … 7.0, z ±0.35; lintel x ±3.6, y 7.0 … 7.45, z ±0.4 | kit:261-263 | A |
| **Clear section at the rib** | **5.9 wide x 7.0 high** (elsewhere 7.0 at the floor, 7.75 at the crown) | kit:262-263 | A |
| Lamp (b, rl) | iron bracket y 3.9 – 4.05 at the −x wall, z 1.9 – 2.1; lightstone at (−3.0, 4.5, 2.0), 0.52 across, 0.8 tall; wall light r 2.8; floor pool r 5.2 at (−1.2, 2.0) | kit:265-271 | A |
| Rails (r, rl) | 2 at x ±0.75 (gauge 1.5 centre to centre), 0.12 wide, 0.13 high, 8.0 long | kit:272-274 | A |
| Sleepers (r, rl) | 8 at z −3.5 … 3.5 every 1.0; 2.3 long, 0.26 wide, 0.07 high | kit:275-276 | A |
| Overall lod0 bounds | a, r: 7.50 x 7.75 x 8.00; b, rl: 10.40 x 7.75 x 11.07 (the floor pool reaches x −6.4, past the wall) | bounds | B |

### 2.7 junction_a: the room where the tunnel turns

| feature | value | source | how |
|---|---|---|---|
| Plan | 9.0 x 9.0 (h = 4.5) | kit:284 | A |
| Height | 8.6, flat floor and flat ceiling | kit:284-286 | C |
| Openings | toward +z and +x, each 7.0 wide x 7.6 high | kit:289-292 | A |
| Layout | deck half 4.5, roof 8.0; a lamp_a at (−3.2, −3.2) from the room centre | lay:1223, 1247 | A |
| Overall lod0 bounds | 9.00 x 8.60 x 9.00 | bounds | B |

### 2.8 column_a / column_b: floor to roof, made for a 20 m roof

Rings at y −0.6, 0.0, 1.2, 3.5, 10.0, 16.5, 19.0, 20.5, 23.5 (kit:332). The radii are `COL_A` (kit:679), 8 sides
(kit:693), and `COL_B` (kit:680), 7 sides, squashed to 0.82 along z (kit:694). Diameters below are 2·r (A).

| y | column_a diameter | column_b diameter x / z |
|---|---|---|
| −0.6 | 6.2 | 4.8 / 3.94 |
| 0.0 (floor) | **5.8** | **4.4 / 3.61** |
| 1.2 | 4.6 | 3.4 / 2.79 |
| 3.5 | 3.9 | 2.7 / 2.21 |
| 10.0 (waist) | **3.5** | **2.4 / 1.97** |
| 16.5 | 3.9 | 2.7 / 2.21 |
| 19.0 | 5.0 | 3.7 / 3.03 |
| 20.5 | 6.6 | 5.2 / 4.26 |
| 23.5 (top) | 8.4 | 6.6 / 5.41 |

| feature | value | source | how |
|---|---|---|---|
| Height | 23.5 above the floor (24.1 overall): 3.5 m into a 20 m roof | kit:332 | C |
| As placed | scale = roof(x,z)/20, so the top is at 1.175 x the roof over it; the solid is r 2.5 (a) / 1.9 (b) x scale. The model's foot radius is 2.9 / 2.2 | lay:1388-1391 | A |
| Overall lod0 bounds | a: 8.29 x 24.10 x 8.29; b: 6.41 x 24.10 x 5.22 | bounds | B |

### 2.9 stalactite_a / stalactite_b (origin at the roof; they hang to −y)

| feature | value | source | how |
|---|---|---|---|
| stalactite_a | one cone 4.6 long below the roof (+1.0 above), radius 0.16 at the tip → 1.052 at the roof | kit:348, 695 | A |
| stalactite_b | cones 3.0, 2.1, 1.5 long (roof radii 0.86, 0.752, 0.68); the two shorter 1.3 off the middle | kit:345-348, 696 | A |
| Lightstone | 0.3 below the longest tip, 0.6 across, 1.0 tall → lowest point a −5.4 / b −3.8 | kit:349 | A |
| As placed | origin at FLOOR + roof(x,z) − 0.6, scale 0.8 – 1.5 | lay:1399 | C |
| Overall lod0 bounds | a: 2.10 x 6.40 x 1.82; b: 3.41 x 4.80 x 2.68 | bounds | B |

### 2.10–2.13 hut_a, hut_b, hut_c, hut_great: dome dwellings (door toward −z)

Built by `hut(seed, r, h, lod, windows, door_r, surround)` (kit:353-390). The arguments are from kit:697-700. The
footing is a prism from y −0.8 to 0.28, with radius r + 0.22 → r + 0.12, 12 sides (kit:362-363). The dome stands
from y 0.25, radius r, height h (kit:365). The vent runs y h + 0.1 … h + 0.55, r 0.42 → 0.3 (kit:366). The door is a
round opening of radius `door_r`, centred at `door_r + 0.2`, in a collar 0.3 wider and 0.75 deep (kit:368-382). A
threshold stone 2·(door_r + 0.5) wide, y −0.5 … 0.14, runs from zf − 1.1 to zf + 0.5 (kit:383). The windows are
round, radius 0.34 (0.68 across), centred at y 0.25 + h/2, at yaws 0.95, −1.05, 2.3 rad (kit:385-389).
`zf = −r·cos(asin((door_r + 0.2 − 0.25)/h)) − 0.28` (kit:370-371).

| feature | hut_a | hut_b | hut_c | hut_great | source | how |
|---|---|---|---|---|---|---|
| r, h, windows, door_r | 3.0, 3.4, 1, 1.0 | 3.75, 4.0, 2, 1.0 | 2.5, 3.0, 1, 0.9 | 5.0, 5.4, 3, 1.5 (collar coursed) | kit:697-700 | C |
| Dome diameter | 6.0 | 7.5 | 5.0 | 10.0 | kit:365 | A |
| Footing diameter (footprint) | 6.44 | 7.94 | 5.44 | 10.44 | kit:363 | A |
| Dome apex | 3.65 | 4.25 | 3.25 | 5.65 | kit:365 | A |
| **Overall height (vent top)** | **3.95** | **4.55** | **3.55** | **5.95** | kit:366 | A (= bounds) |
| **Doorway** (round, decorative) | **2.0 across, sill 0.2, head 2.2** | **2.0, 0.2 – 2.2** | **1.8, 0.2 – 2.0** | **3.0, 0.2 – 3.2** | kit:368-382 | A |
| Collar outer diameter | 2.6 | 2.6 | 2.4 | 3.6 | kit:374 | A |
| Door face zf (collar front) | −3.161 | −3.923 | −2.678 | −5.096 | kit:370-371 | A |
| Threshold | 3.0 wide, z −4.26 … −2.66 | 3.0, −5.02 … −3.42 | 2.8, −3.78 … −2.18 | 4.0, −6.20 … −4.60 | kit:383 | A |
| Depth, threshold front → footing back | 7.48 | 8.99 | 6.50 | 11.42 | kit:363, 383 | A |
| Window centre height | 1.95 | 2.25 | 1.75 | 2.95 | kit:388 | A |
| Door light pool | r 3.8 centred at zf − 2.0 | same | same | same | kit:384 | C |
| Layout solid (r, top) | 3.25, 3.9 | 4.0, 4.6 | 2.75, 3.5 | 5.3, 6.0 | lay:1292, 1300, 1317 | A |
| Overall lod0 bounds | 7.60 x 4.75 x 12.08 | 7.94 x 5.35 x 13.60 | 7.60 x 4.35 x 11.10 | 10.44 x 6.75 x 16.02 | bounds | B |

The doorway is not open. It is a disc of `glow` set 0.12 m inside the collar (kit:379), and the layout makes every
hut a solid circle (lay:1287). Bounds z includes the light pool in front of the door. Height includes the 0.8 m footing below ground.

### 2.14 stable_a (front −z)

| feature | value | source | how |
|---|---|---|---|
| House | two domes r 4.0, 3.6 high, centred x ±2.9 → 13.8 long (x ±6.9) x 8.0 deep (z ±4.0) | kit:399-400 | A |
| Front block | x ±3.0 (6.0), y 0 … 3.3, z −3.6 … 0 | kit:401 | C |
| Mouth (decorative, dark, not open) | 5.0 wide x 2.5 high at z −3.68 … −3.6; timber lintel 5.6 wide, y 2.5 – 2.9 | kit:402-403 | A |
| Pen | front posts at z −8.0, x −4.5 … 4.5 every 1.8 (6 posts, 1.5 high, r 0.13); side posts at z −4.0, −6.0; rails at y 0.7 and 1.25 (0.12 thick) → pen 9.0 x 4.2 (z −8.0 … −3.8) | kit:404-412 | A |
| Trough | 1.8 x 0.7, 0.5 high, z −5.6 … −4.9 | kit:413 | A |
| Overall height | 3.6 | kit:400 | C |
| Overall lod0 bounds | 13.80 x 3.60 x 11.93 | bounds | B |

### 2.15 stall_a: market stall (front −z)

| feature | value | source | how |
|---|---|---|---|
| Counter | 3.8 x 1.2 (x ±1.9, z ±0.6), 1.0 high | kit:422 | A |
| Poles | 4 at x ±2.0, z ±0.9; front (−z) 2.5 high, back 2.9 | kit:424-426 | C |
| Cloth | 4.4 x 2.2, sloping from y 2.5 (front) to 2.9 (back) | kit:428 | A |
| Baskets | 3 at x −1.1, 0, 1.1, y 1.0 – 1.32, r 0.3 → 0.38; lightstones at y 1.42 | kit:429-431 | C |
| Light pool | r 3.4 at z −1.6 | kit:432 | C |
| Overall lod0 bounds | 6.80 x 2.90 x 6.63 (x/z set by the pool) | bounds | B |

### 2.16 lamp_a and pike_a: a lightstone on a post (`lamp(tall, pool, orb)`)

| feature | lamp_a | pike_a | source | how |
|---|---|---|---|---|
| Arguments | tall 3.4, pool 8.5, orb 0.36 | tall 2.3, pool 4.2, orb 0.2 | kit:436, 704 | C |
| Base | y −0.8 … 0.3, r 0.3 → 0.22 | same | kit:440 | C |
| Post | y 0.3 … 3.4, r 0.17 → 0.11 | y 0.3 … 2.3 | kit:441 | C |
| Cup | y 3.4 … 3.62, r 0.11 → 0.3 | y 2.3 … 2.52 | kit:442 | A |
| Lightstone centre / height / across | 4.07 / 0.936 / 0.72 | 2.77 / 0.52 / 0.40 | kit:443 | A |
| **Top (lightstone tip)** | **4.538** | **3.03** | kit:443 | A (= bounds) |
| Light pool radius | 8.5 | 4.2 | kit:444 | C |
| Layout | solid r 0.35, top 4.0; light at 3.9, reach 14.0 | light at 2.6, reach 8.0 | lay:1370, 1311 | C |
| Overall lod0 bounds | 17.00 x 5.34 x 16.57 | 8.40 x 3.83 x 8.19 | bounds | B |

### 2.17 bench_a

| feature | value | source | how |
|---|---|---|---|
| Seat | 2.5 x 0.6, y 0.36 … 0.52 (**seat height 0.52**) | kit:453 | A |
| Legs | 2 at x ±0.85, 0.36 x 0.48, y −0.3 … 0.36 | kit:451-452 | A |
| Overall lod0 bounds | 2.50 x 0.82 x 0.60 | bounds | B |

### 2.18 slab_a: a slab over the stream (laid along the south path)

| feature | value | source | how |
|---|---|---|---|
| Slab | 6.6 x 3.8, y −0.3 … 0.08 (top 0.08 over the floor, 0.03 over the water) | kit:460 | C |
| Orientation | its 6.6 m runs along the path; it spans the 3.1 m of water and banks (the path is 6.0 wide, the slab 3.8) | lay:1382, kit:200-201 | A |
| Overall lod0 bounds | 6.60 x 0.38 x 3.80 | bounds | B |

### 2.19 cart_a: ore cart

| feature | value | source | how |
|---|---|---|---|
| Tub | y 0.45 … 1.35; 1.44 x 2.0 at the foot → 1.9 x 2.5 at the top | kit:558 | A |
| Iron bands | y 0.6 and 1.2, 1.96 x 2.56 | kit:559-560 | A |
| Wheels | 4, r 0.32 (centre y 0.32), at x ±0.75 (on the rails' 1.5 gauge), z ±0.7 (wheelbase 1.4); 0.14 wide | kit:562-571 | A |
| Ore heap | to y 1.8 | kit:572 | C |
| Overall lod0 bounds | 5.20 x 1.80 x 5.20 (x/z: the pool r 2.6; the body is 1.96 x 2.56) | bounds | B |

### 2.20 ore_a: a heap of ore

| feature | value | source | how |
|---|---|---|---|
| Lumps | 5 random: foot half s x 0.85 s, height 1.25 s, s 0.6 – 1.1, within x ±1.2, z ±1.0, from y −0.2 | kit:584-586 | C |
| Overall lod0 bounds | 6.40 x 1.56 x 6.40 (top 1.36; x/z: the pool r 3.2) | bounds | B |

### 2.21 winch_a

| feature | value | source | how |
|---|---|---|---|
| Frame | 4 legs at x ±1.1, z ±0.9 → leaning to z ±0.11, 2.3 high | kit:597-599 | A |
| Drum | 2.5 x 0.4, y 1.75 … 2.05; crank to x 1.72 | kit:600-602 | C |
| Jib | from (0, 2.0, 0) to (0, 4.4, −3.0) | kit:603 | C |
| Bucket | at z −3.0, y 0.4 … 1.2, 0.68 → 0.92 across; rope y 1.2 … 4.35 | kit:604-605 | A |
| Overall lod0 bounds | 2.97 x 4.40 x 4.47 | bounds | B |

### 2.22 ladder_a

| feature | value | source | how |
|---|---|---|---|
| Poles | 2 at x ±0.36 (0.72 apart), 0.12 thick, from (y −0.2, z −0.9) to (y 3.9, z 0.25): 4.1 rise, 1.15 lean, ~15.7° from vertical, 4.26 long | kit:613-614 | A |
| Rungs | 9, 0.8 wide, 0.07 thick, at y 0.3, 0.7 … 3.5 (**spacing 0.40**) | kit:615-618 | A |
| Overall lod0 bounds | 0.84 x 4.10 x 1.27 | bounds | B |

### 2.23 rack_a: tool rack

| feature | value | source | how |
|---|---|---|---|
| Frame | posts at x ±1.3, 1.9 high; rails 2.8 long at y 0.5 and 1.8 | kit:627-630 | C, A |
| Tools | 5 shafts 1.7 high at x −1.0 … 1.0 (0.5 apart); picks' heads 0.76 wide, shovels' blades 0.3 x 0.45 | kit:631-636 | A |
| Lightstone | at (1.3, 2.15, 0), top 2.36 | kit:637 | A |
| Overall lod0 bounds | 6.00 x 2.36 x 6.00 (x/z: the pool r 3.0 at z −0.8) | bounds | B |

### 2.24 props_a: timber frame holding the rock

| feature | value | source | how |
|---|---|---|---|
| Posts | 2 at x ±1.6, 3.4 high, r 0.16 → 0.14 | kit:646-647 | C |
| Braces | from y 2.2 at x ±1.6 to y 3.4 at x ±0.72 | kit:648 | A |
| Cap | 3.9 x 0.4, y 3.4 … 3.7 | kit:649 | A |
| Overall lod0 bounds | 3.90 x 3.70 x 0.40 | bounds | B |

### 2.25 lightvine_a / lightvine_b: a clump of Lightvine

| feature | value | source | how |
|---|---|---|---|
| Stems | a: 7, b: 4; each from 0.18 off the middle, reaching 0.25 – 0.8 out, 0.55 – 1.35 tall, 0.1 thick | kit:660-664, 713-714 | C, A |
| Leaves | teeth 0.16 to the side | kit:670 | C |
| Light pool | r 2.2 + 0.25·stems → a 3.95, b 3.2 | kit:675 | A |
| Overall lod0 bounds | a: 7.90 x 1.37 x 7.90; b: 6.40 x 1.40 x 6.40 | bounds | B |

---

## 3. Absent (not in plan, kit or layout)

- **Bridges.** None. The stream is crossed only by `slab_a` (6.6 m, at floor level) where the south path meets it.
  Elsewhere the stream is a flat strip at y 0.05 with no channel, so nothing needs to span it.
- **Multi-storey buildings, upper floors, stairs.** None. Every dwelling is a single dome. The mine's terraces are
  connected by `ladder_a` only (3 per terrace riser, lay:1451-1455); there are no stair models.
- **Enterable interiors and open hut doors.** None: the doorways and windows are `glow` discs, and the huts are
  solid in the layout. Only the tunnel, the junction, the porch passage, the portals' openings and the cavern
  itself are walked.
- **A sunken stream bed, water depth, banks with height.** None (y 0.05 water on a y 0 floor).
- **Floor relief.** None. The cavern floor is flat at y 0. The only changes of level are the mine's terraces and
  shaft (−3.2, −6.4, −9.6, −30).
- **Rails in the cavern or the mine chamber.** None. Rails exist only in `tunnel_r` and `tunnel_rl`.
- **A moving lift, Onu-Suva (only a reserved place, lay:1322), the Great Hall, the Takara pit, the Sundial.** Not here (kit:27-28).
- **A dedicated shrine model.** Absent. Only the reserved circle (−2, 72), r 5.5.

---

## 4. Discrepancies and uncertainties

1. **The cavern is not 250 x 200 m.** The plan docstring (plan:11) gives the owner's 250 x 200, but `radius()` only
   draws the ellipse in (wave 0.887–1.0, plan:44-45). The walkable outline is **236.5 x 189.0 m, 35,050 m²** (E).
   `bounds` gives 265.3 x 200.0 for cavern_a. That box is the hidden 8 m floor slab (x −133…123, z −104…96) plus
   the stream's buried east end (x 132.31), not the wall. The 200.0 in z matches the docstring by coincidence of
   the slab grid.
2. **`WALL[0][1]` is unused.** The plan says the wall is "upright to 6 m" (plan:18). The kit instead insets the
   wall 0–1.0 m at 6 m (`0.5·(1+sin 1.7k)`, kit:173). Only `WALL[0][0]` (6.0) and `WALL[1]` are used.
3. **`MINE.steps` wording.** The plan calls the first number "their inner radius" (plan:28-29). The kit treats it
   as each tread's **outer** radius: "outer radius of each tread", kit:478; `radii`, kit:481. So terrace 1 runs
   18.0→12.5, 2 runs 12.5→7.5 and 3 runs 7.5→3.3. The layout's ladders (lay:1453) agree with the kit.
   `levels`/`inner` at kit:478-479 are computed and never used. The terrace-3 inner edge (3.3) and the shaft
   radius come from a kit literal `− 4.2` (kit:481), not from the plan.
4. **Tunnel clear width.** `TUNNEL_W` 7.0 is "clear width at its floor" (plan:31). Every tunnel model has a rib at
   mid-length whose posts stand 0.55 m in: there the clear section is **5.9 x 7.0** (kit:262-263), not 7.0 x 7.6.
   The layout's tunnel decks are 7.0 wide with roof 7.0 (lay:1222, 1225, 1415).
5. **Porch opening narrower than the tunnel.** The clear width between the standing stones is 6.80 at the foot and
   6.96 at the top (kit:307). The porch deck and walls assume 7.0 (lay:1214-1221). The porch's clear height is 7.75,
   but its deck roof is `TH` 7.6 (lay:1221).
6. **Portal wording.** "11 m wide" (kit:39) is the bay. The opening is 7.0 x 7.6.
7. **Portal and barricade are 19 m tall.** The roof at the door bays is 14.75–16.07 (E), so roughly the top 3–4 m
   stands above the roof, outside the cave. At the CLOSED bearings the outline has **no bay**: the cavern wall is
   still drawn there and leans in 0–1.0 m by 6 m (kit:173). The barricade stands 0.7 m inside the wall foot
   (lay:1357), with its infill at local z 0.3–1.2, which is r − 0.4 … r + 0.5. So the cavern's own wall surface
   probably passes through the barricade's opening. How much of the barricade shows is inferred from the
   geometry, not checked in a render.
8. **Column height.** The header says "20 m" (kit:44), and the function says "the roof at 20 m" (kit:329). The
   model is 23.5 m above the floor (24.1 overall) and is scaled by roof/20 (lay:1388), so it always reaches 17.5 %
   above the roof() value. The layout's solid radius 2.5 / 1.9 (lay:1389) is smaller than the drawn foot radius
   2.9 / 2.2 (kit:679-680 at y 0).
9. **Ladder docstring.** It says "climbs 3.4 m toward +z" (kit:610). In the code the poles rise 4.1 m (y −0.2 → 3.9),
   the run along +z is 1.15 m, the rungs span y 0.3–3.57 and the terrace risers are 3.2 m. No code value equals 3.4.
10. **Hut obstacle tops (lay:1292) vs model tops.** hut_a 3.9 vs 3.95, hut_b 4.6 vs 4.55, hut_c 3.5 vs 3.55,
    hut_great 6.0 vs 5.95. Solid radii are r + 0.25 against the footing's r + 0.22.
11. **Mine bounds and gangway/lift decks.** mine_a's 55.9 x 56.6 box comes from the light pools (out to r 29). The
    rock chamber is 50 m across. The gangway deck is 4.6 wide (hz 2.3, lay:1421) against the 5.0 model. The lift
    disc is r 4.4 against 4.6. The mine decks' roof is 10.0 / 13.0 against a chamber apex of 15.0 and a gantry head
    at 12.0.
12. **Gantry feet.** Leg feet are at y 0, r 17.0 (kit:532-535): 1.0 m inside the ring's edge (18.0), over terrace 1
    (y −3.2). They hang over the void rather than standing on the ring or the terrace.
13. **Lift vs shaft.** The lift platform (r 4.6) is wider than the shaft (r 3.3) and hangs 9.6 m above terrace 3 at
    ring level (plan:30 "hangs at the top ring's level"). There is no lift cage or lower stop.
14. **Junction height.** The model is 8.6 high (kit:284). The room deck's roof is 8.0 (lay:1223).
15. **Drawn roof vs `roof()`.** The cavern roof is faceted: the wall-top ring, three inner rings and the apex
    (kit:186-195). Its inner ring vertices are lowered by 1.3·wob (0–1.3 m) below `roof()`. `roof()` therefore
    overstates the drawn roof by up to ~1.3 m at those rings. Stalactites are hung at roof() − 0.6 and stick up
    1.0 x scale (kit:348; scale 0.8–1.5, lay:1399), so they reach 0.2–0.9 m above roof(). How far they bury into
    the drawn roof depends on the place, and is not evaluated here.
16. **Stable pen obstacle.** In the cavern frame the pen is drawn at z −5.2…−1.0. Its box (lay:1325, centre −4.8,
    half 3.3) covers −8.1…−1.5, so the last ~0.5 m of the pen's front rail is outside it. This is minor and
    inferred from `local()`/`facing()` (lay:109-117).
17. **`LEG2`, `ROOM`, `PORCH` are duplicated literals** in lay:1171 (22.0, 4.5, 14.0). ROOM and PORCH mirror kit
    literals (kit:284, kit:304) and are not imported, so a change in the kit would not reach the layout. LEG2
    exists only in the layout.
18. **Light pools set bounds.** For portal_a/barricade_a, tunnel_b/rl, lamp_a, pike_a, stall_a, cart_a, ore_a,
    rack_a, lightvine_a/b and the huts' z, the `bounds` footprint is the `halo` light pool on the ground, not the
    solid object. The solid sizes are in the tables above.

---

### Not from the code: the last generated layout (for context only)

These figures are read from `tools/matanui/out/structures.json`. It is a generated file and may be stale, so none
of them are used above.

- Floor (FLOOR) 4.47. Placed counts: 27 columns (column_a scale 0.864–1.199, column_b 0.849–1.139), 63 stalactites
  (scale 0.815–1.483), 68 small huts (29 a, 20 b, 19 c) + hut_great, 30 lamp_a in the cavern (+1 in the junction),
  13 pike_a, 20 benches, 3 stalls.
- Gate tunnel: 19 pieces. The mine tunnel: 6.
- The mouth is 139.6 m east of the junction (gate x −458.4, room x −598.0). From that, leg 1 ≈ 121 m of tunnel and
  the whole way in ≈ 166 m (`tunnel_m` formula, lay:1464).
