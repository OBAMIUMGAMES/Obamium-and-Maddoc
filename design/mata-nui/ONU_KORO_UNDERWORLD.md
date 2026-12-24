# Onu-Koro and the tunnels: a separate map

The owner's brief (0.38 cycle): Onu-Koro and the Onu-Wahi tunnel system are a **separate map** (built from the owner's
modular cave kit until 0.52.0; drawn new in 0.53.0 and again in 0.56.0, see below). Each canon tunnel mouth is placed on the island where the lore puts it, looks natural, and belongs to
its biome. The reference pictures and their sources are listed in `research/05-village-references.md`.

## What the lore fixes (the canon core)

| Fact | Source | How it is built |
|---|---|---|
| Onu-Koro is a village in a great cavern under Onu-Wahi, lit by lightstones | MNOG 2001, BIONICLE Chronicles, the 2003 film | The park and the city (0.56.0, see below), lit only by lightstones and lamps |
| Dark half-sphere dome huts with round, glowing windows; a teal stream with a slab bridge; lightstone globes on thin lamp posts | MNOG 2001 village | Dome huts with round windows, a stream with slab bridges, lamp posts carrying lightstone globes |
| A blue cathedral cavern, huts stacked up the walls, a grove of dark stalagmite spires in the middle | 2003 film | The vault's cold-blue top light, terraces of huts climbing the walls, the central spire grove kept |
| Tower houses on flowstone columns with arched doors and stairs; nested stone domes on a round plaza; a walled garden | Unused 2003 concept art (Hilleary, Faber, Dave Max) | Flowstone tower houses against the walls; Whenua's Great Hall as nested domes; the garden |
| Mine carts loaded with lightstones on tracks; exhaust chimneys cut into the roof | BIONICLE Chronicles 2003 | Mine-cart tracks from the Great Mine with carts of lightstones; the foundry's chimneys into the vault |
| The Great Mine: a bowl of ring terraces, lift cages on cables | MNOG 2001 | The Great Mine off the village (the cavern's mine socket) |
| Wild tunnels are rough ovals; worked tunnels are round-arch masonry; the mouths Onu-Matoran build are squared post-and-lintel stone | MNOG 2001 tunnel frames | Bare broken rock in the wild ways, ribs of dressed stone in the worked ones, post-and-lintel portals at the mouths |
| A painted fork sign with pictograms (fire = Ta, three wavy lines = Le, a lightstone = the mine), two torches marking the mine | MNOG 2001 | A signpost at the fork, in Matoran pictograms |
| Tunnels reach Ta-Koro, Po-Wahi, Ko-Wahi, Le-Wahi and the Papa Nihu reef; none goes to Ga-Koro | MNOG 2001, BIONICLE Chronicles; the wiki lists every region but Ga-Wahi | Five tunnels to five surface mouths; no Ga-Wahi mouth |
| The Ussal crabs are stabled in a timber stall; the tunnels are too low to ride a crab to Ko-Wahi | MNOG 2001; 2003 film | A timber Ussal stable; the Ko-Wahi tunnel kept low (the kit's SECONDARY profile) |
| The Pakari is Onu-Koro's crest | Toa Onua's mask | The Pakari's outline on the signs. Over the Great Hall's door, the Noble Ruru, Turaga Whenua's mask (the owner's model, `Ruru_HP.obj`, at 9000 triangles), carved in the hall's own stone, weathered, its eyes lit; the Pakari is drawn there only if the owner's model is missing (`tools/onu/city/onu_huts.py`) |

## The surface mouths

| Mouth | Where on the island | What it looks like (lore) | Biome dressing |
|---|---|---|---|
| Po-Wahi | Map (350, 195): the pale cliff at the west end of Tiro Canyon, on the Po/Onu border | MNOG 2001: a squared portal of big pale dressed blocks in a grey-white limestone cliff, at the end of a sandy path; Midak's hut near it (he lent Ussal crabs; not built, see below); a Matoran-glyph lintel inside | Pale sandstone blocks, sand drifts, dry grass tufts |
| Ko-Wahi | Map (245, 335): a snow slope of the Ko-Wahi mountains facing north into Onu-Wahi | 2003 film: a small tunnel entrance dug out of an icy mountainside | Snow banks, icicles over the lintel; the low SECONDARY profile |
| Ta-Wahi | In the wall of Ta-Koro's crater, beside the approach to the bridge | MNOG 2001: from the tunnel's dark mouth one sees Ta-Koro's gate across the lava | Black basalt masonry, a heat-glow sill, ash |
| Le-Wahi | A pale mossy cliff on the jungle floor north of Kini-Nui | MNOG 2001: a ragged hole broken through the rock (the Le-Koro highway), rubble at its foot, green light in the oval | Moss, hanging vines, roots, ferns |
| Papa Nihu | The Onu-Wahi sea cliff above Onua's cove | Not shown in any source: a creative liberty. A worked post-and-lintel mouth in the sea cliff, reached from the beach | Wet dark rock, sea spray, kelp |

**As built (0.38.0).** Each mouth is a baked landmark (`tools/landmarks/onu_mouths.py`, the landmark pipeline in
`production/landmarks/README.md`): a body of weathered rock grown round a bore 9 m deep that ends in the tunnel's
dark, broken along its own fracture habit (`CRAG`: Po's limestone in strata, Ko's granite in joint blocks, Ta's basalt
in columns, Le's and Papa Nihu's rock in beds and blocks), so no face reads as a poured lump. Game points (x, y, z),
the front turned out of the hill:

| Mouth | Landmark | Threshold | Faces | Dressing as built |
|---|---|---|---|---|
| Po-Wahi | `onu_mouth_po` | (-467.5, 4.1, -905.0) | east, onto the canyon floor | Kit-bashed from the desert rock pack (Erroratten, CC-BY-4.0) in a sandstone palette that matches the canyon's red-ochre walls; a squared portal of big sandstone blocks, corners knocked off; five Matoran-style ring glyphs cut in the lintel (a ring with a dot, a bar, two dots, a bar and dot, three dots: not Latin letters); sand on the sill |
| Ko-Wahi | `onu_mouth_ko` | (-752.0, 65.3, -490.0) | west, down the mountainside | Blue-grey rock under snow; icicles under the lintel. Nothing stands beside it: the totem and the orb tower of 0.38.0 were taken away in 0.48.0 (no source could be found for them; the owner: "looks weird") |
| Papa Nihu | `onu_mouth_pn` | (-799.0, 12.1, -990.0) | south, to the sea | Dark wet bedded rock with weed; a worked post-and-lintel mouth |
| Ta-Wahi | `onu_mouth_ta` | (120.0, 142.0, 700.0) | south, down Mangai's southern flank (0.48.0; first in a ravine nearer the crater, which the volcano's new ridges buried) | Black columnar basalt, hex columns either side, ash on the ledges, a heat-glow crack across the sill (drawn unlit) |
| Le-Wahi | `onu_mouth_le` | (-652.0, 4.1, 750.0) | north-east, toward Le-Koro | The ragged hole broken through pale mossy rock, rubble at its foot, vines hanging over it; no dressed stone; a mossy outcrop on the level jungle floor, sunk in a thicket of the MegaKit's bushes, ferns and broad leaves (`06_scatter.py`, `thicket`) |

**Rebuilt (0.48.0; the owner: "rebuild the cave mouths with the new cliff assets and discard the old ones").** The baked rock
bodies are gone, with their textures and Le-Wahi's own vines. A mouth opens in the cliff kit's rock: `cave_gate` (a squared way
behind a niche for the dressed portal) or `cave_mouth` (Le-Wahi's broken hole), a wall two modules wide with a way through it,
and end walls either side (`tools/landmarks/game_export.mjs` `MOUTH_ROCK`, stood by `tools/matanui/01b_cliffs.py mouths()`). It is
painted by the ground's shader, so it is its wahi's own stone, snow, ash or grass. What stays a landmark is what hands made: the
portals, the basalt columns and heat-glow, the tunnel's dark. Over Le-Wahi's hole hang
Le-Koro's vines (`lm/le_vines`, the owner's). The hill behind each: `layout.MOUTH_HILLS`. The table's "Dressing as built" tells the
0.38.0 rock; its portals and props stand.

**Placement after the owner's review (0.38.0).** Onu-Koro has no door of its own on the surface: in the lore the
village is reached only through the tunnels, so every mouth carries its wahi's name and none is called Onu-Koro (the
Po-Wahi mouth, first labelled `ONU-KORO TUNNEL`, is the gazetteer's `onu_tunnel_po`, `PO-WAHI TUNNEL`, and the fast-travel
stop with it). The Ta-Wahi mouth is a liberty against MNOG's view of Ta-Koro's gate: it was first set on the Lake of
Fire's north shore, but the owner asked for it near Mangai or hidden by the ground, so it sits 246 m from Mangai's
crater at the head of a narrow ravine of ash and basalt whose 15-25 m walls hide it from everywhere but down the ravine. The Le-Wahi mouth, which
read as stuck in front of a slope, moved to level jungle floor west of Le-Koro and is hidden in undergrowth. Walking into a
doorway (`CONFIG.matanui.onuMouths`: 1.2 m inside the threshold) takes the walker down; coming up, he stands 7 m before
the door facing out. The ground under each bore is let down below its sill and an apron is levelled before its door
(`layout.LANDMARK_GROUNDS`); the bore has headroom over its sill (the landmark's `clear`). On the island map each mouth carries
its own wahi's name.

## The engine: a second world

- The island stays `matanui`. The underworld is a second world, `onu`, with its own data script (`dist/world/onu.js`)
  and the same map interface. It is loaded only when someone goes underground, and unloaded on the way out.
- **Ground**: the underworld's height grid *is* the cave floor, sampled from what is walked (0.5 m). A
  second grid holds the roof. Where there is no cave, the floor stands up to the roof: rock is a wall. Every floor,
  ramp, stair and bridge is walked as it is drawn, with no invisible barrier. Climbing is off underground; ladders work.
- **Picture**: shared tiled rock pictures, painted in the island's style (0.56.0), static batches in
  32 m cells with three levels of detail, and the lamps' and lightstones' light baked into the vertices. Characters
  get a few unshadowed point lights near them.
- **Mouths**: each surface mouth has a doorway volume. Walking into it shows the loading screen and puts the player at
  that tunnel's end in the underworld, facing in. Walking out of an underworld mouth puts him back on the island
  outside the same mouth, facing out. The save keeps which world he is in.
- The old Onu-Koro under the island (sites `onu_gate`, `onu_koro`; `kits/kit_koro_onu.py`, `kits/plan_onu.py`, the
  kit `koro_onu.glb`, its mine ladder) is removed (0.38.0): the island has no caverns of its own now.

## The city, the Great Mine and the tunnels, made again (0.56.0)

The owner reviewed the city and the mine as a 3D page, then asked for them in the game "first connect the great mine to the
city", with the tunnels "longer as well as some leading nowhere or opening up in caverns where rahi can spawn", natural and in the
game's style. (The Rahi are for later, with the Bohrok's own spawning; the caverns stand empty.) The caves of 0.53.0 are gone.

| Place (x east, y north) | What it is |
|---|---|
| The city (0, 0) | One hall, 171 x 171 m: the raised suva in its middle with Toa Onua's mask, a ring of water lower round it, the name on a slab in the ground; earth houses grown together on the floor and on three terraces (5, 10, 15 m) with 11 stairs; the market, the gem cutters, two stables |
| Whenua's hall (0, -72) | Closed: a door lit like every other, over it the Ruru as a boss |
| The Great Mine (120, -102) | Off the city's south-east gate, by a short way with a track: a round shaft 44 m deep, one gallery winding four times down its wall with rails, 33 lit doors, a lift; the gold mask's crypt leaves its first turn |
| Five tunnels | One to each mouth, some 220 to 420 m, winding, unlit in long stretches |
| Six wild caverns | The nests, the warren, the grotto, the drowned cave, the cinder cave, the Cavern of Light: off the tunnels, ways through or to the end |
| Five dead ends | Fallen rock (three), a face still being cut, a vein of lightstone |
| Signs | At each way out of the city, in Matoran letters: where it leads |

Colours after the 2001 game: dull olive-grey rock, umber houses, warm lightstone, no braziers, no daylight.

**Room.** Dreadnought's highest point is the tips of the shoulder spikes: 5.2 m, standing or running. Everything anybody walks has 5.6 m or
more over it (`under_rock.py CLEAR`, `head.py`); no roof of rock would leave that over the crypt's entrance, so it is open to above.

**The lift** (`src/js/world/lift.js`; `CONFIG.onu.lift`). A cage on a rope with any number of landings (`spec.stops`), made to be used
again (Le-Koro). It comes to whoever waits at a landing; who steps in is asked for a floor (`#lift-ask`); the ride takes a few
seconds, seen from a camera standing in the shaft. 4.9 m wide, 7.3 m high inside: every fighter fits. The gallery goes all the
way down as well.

**The Ussal crabs** (`src/js/world/ussals.js`, `assets/world/onu/ussal.glb` from the owner's own model by `tools/onu/ussal.mjs`).
Three, in their stalls. They breathe; whoever comes too near is snapped at and hurt if still in reach. They never walk about. Posed only while
someone is near.

**Ground** (`src/js/world/layeredGround.js`). The mine's turns lie under one another, so a place can have several floors, each with a
roof: which is "the ground" follows the feet of whoever asks. The camera keeps to the hollow it is in, and is drawn in to the fighter
where a corner of rock comes between them (`map.enclosed`).

**Building and checking it**: `tools/onu/city/README.md`. In the built game: `tools/onu/walk.cjs` (a fighter walks all 24 ways, 11 stairs,
41 doors), `cross.cjs` (out of each mouth and in again), `holes.cjs` (is the void to be seen from anywhere), `onushots.cjs`.

## Tunnel mouths from inside (0.40.0)

- Walking into an island mouth asks first (`#tunnel-ask`: the tunnel's name, ENTER or STAY); STAY is not asked
  again until the player has walked away. Coming up from below does not ask.
- From inside, the doorway shows **the island as seen from just outside that mouth** (`tools/onu/mouthviews.cjs`
  renders it from the game: `assets/world/onu/views/<mouth>.jpg`), not a white glow; its mean colour tints the
  daylight that spills a few metres onto the tunnel floor. Without a picture, the old dim gradient is the fallback.
- The underworld has no sea (`Ground` with `sea: false`), so the Papa Nihu mouth, below sea level, no longer
  makes the player swim; all five exits walk out, ask and go back down (evidence 348).

## Creative liberties (after the canon core)

- The Papa Nihu mouth's look (no source shows it).
- The layout of the tunnels: the underworld need not match the island's geography in metres, only in direction (the
  Po-Wahi tunnel leaves to the north, Le-Wahi to the south, Ko-Wahi to the west, Ta-Wahi to the east).
- The Cavern of Light (lava pump, keyhole door) off the Ta-Wahi tunnel.
- Matoran glyphs as wayfinding: the circular alphabet's first on-screen use is after 2003.
