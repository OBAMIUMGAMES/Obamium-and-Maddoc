# Coast, biomes, rivers and falls (0.48.0)

The owner's brief of 2026-12-22: one coherent look per biome, a beach or a real sea cliff on every stretch of shore, every
river to the sea, a natural lava entry near Ta-Koro, and better, cheap lava falls and waterfalls.

## Biomes

One region, one ground family. Every sample of the ground belongs to the region of its heaviest weight (`region`,
tools/matanui/02_surface.py); another region's ground never shows through by noise. What varies the ground inside a region
is a cause that can be seen: a face, a foot of a cliff, a bank, a hollow, a road.

| Region | Ground | Exceptions, each with a cause |
|---|---|---|
| Ta-Wahi | dark basalt and ash | red cinders on the Mangai's cone |
| Ga-Wahi | grass | rock on faces, mud at fresh water |
| Le-Wahi, Kini-Nui | jungle floor | mud at fresh water and in the Fau swamp, brown rock on faces |
| Po-Wahi | sand dune | sandstone on faces, grit under them |
| Ko-Wahi | snow | scree and rock where it is steep, ice at the shore |
| Onu-Wahi | dry earth | scree at the foot of walls, sediment in hollows |

## Shore

Points of land wear to cliffs; sheltered bays gather sand. `shore_character` (01_terrain.py) measures how far the land juts
out (a wide blur of the land mask) and makes points cliffs and bays beaches; small islets are sandbanks, except in Onu-Wahi
and Ko-Wahi. The thresholds overlap, so no stretch is neither. A cliff's foot is dark where the waves wet it. No tree stands
within half its crown and 3 m of a sea cliff (06_scatter.py `clear_sea_cliffs`).

## Rivers and lava

`to_the_sea` carries every river that ends at the coast on into open water; the mouths of the Kini stream and of Lake
Kanae's outlet widen. The lava leaves the Lake of Fire in three streams, runs level over a black delta and drops into the sea
at its edge, where it quenches black under white steam.

A river's level is a step at a ledge (`dist_polyline(sharp=True)`): it was smoothed over some 20 m, which made a ramp of every
waterfall.

A bank passes through the water's level at an even slope, over at least two cells of the grid (`shape_banks`): a steep bank
crossing a flat bed inside one cell drew the shoreline as a row of teeth and showed rock one triangle at a time. The sea's
floor is smoothed the same way (`smooth_seabed`). A river has no surf: its edge fades in over a hand's depth and carries only
flecks of foam. Where a river meets the sea the sea neither breaks nor washes up (`riverMouths`, water.js) - over a mouth's
flat bed the whole of it whitened at once, in the ripples' repeating pattern.

## Naho Falls

The big fall drops sheer from under the mask into a pool deep enough (2.8 m) for the sea not to break in it. The mask's
triangle is a hollow of stone, nine rings deep, whose light goes out with depth: it reads as shadow because it is one. A
slow stream over a ledge does not leap, so the water in it bends over the sill, slides down the chin and joins the big fall,
a round body whole from every side (`spout`, naho_falls.py and water.js), thinning out where the two run together. Moss on
the mask is a growth of its own (`landmarks.moss`): it takes where a broad noise and the shelter of the stone let it, so no
side mirrors the other. Foam and mist spread from the foot by the height of the drop; more spray stands where the fall
breaks over the chin (`falls.strikes`).

## Falls

One noise texture, no simulation. A waterfall is one low curved sheet (see "Water overhaul"). A lava fall is the river mesh's
own steep cells, its pattern run down the time a parcel takes from the lip (fallData.js), so it stretches as it gathers speed:
hot where it tears and lands, crusted at its edges.

## Water overhaul

The audit first: there was no reflection, refraction or simulation pass to remove. What cost was texture reads (six a pixel on
the near sea, ten to twenty on fresh water) and a second transparent sheet before every fall; what looked wrong was one ripple
repeating every 14 m, soft foam without a shape, a two-colour sea, no caustics, and currents that knew only the slope.

- **One patterned texture** for sea, rivers, falls and rock foam (waterTexture.js: lace, streaks, billows, caustics), made at
  load: nothing in the APK.
- **Sea**: shallow to deep in three colours; swell in the vertex shader; the shoreline's distance baked once (shoreData.js); the
  swash runs up and draws back with a lace edge; caustics only where the bed shows.
- **Rivers**: a flow map solved offline (11_currents.mjs, riverData.js). The same water passes every cross-section, so it is quick
  in narrows and slow in wide reaches, parts round bars, and its pattern follows the bends without stretching.
- **Rocks**: a narrow ring of foam along each rock's real outline in the water, drawn out downstream (rockFoam.js).
- **Falls**: one curved sheet each (curtainData.js), streaks at several speeds, froth and rings where it lands, pooled mist.
- **Where a river meets the sea** there were two sheets of water, each with its own colour and clearness, ending on one line. Now
  one ramp along the last 90 m turns the river's colour, clearness and foam into the sea's (`mouthRamp`, `openMouths`).
- **Distance**: far squares of river use merged cells and the plain material; all in squares small enough to be culled.

Measured before and after, before the culling of the same release (OPEN_WORLD_OPTIMISATION.md); 960x540, SwiftShader. Work counted, not speed on a phone:

| | 0.47.0 | 0.48.0 |
|---|---|---|
| Water meshes / triangles in all | 57 / 90,119 | 109 / 78,214 |
| Water geometry | 3,060 KB | 3,461 KB |
| Water textures | 17,028 KB | 17,270 KB |
| Naho Falls, water in view | 82,551 tris, 48 calls | 58,678 tris, 49 calls |
| Po shore, water in view | 70,806 tris, 35 calls | 51,964 tris, 35 calls |
| Open sea, water in view | 8,715 tris, 5 calls | 8,358 tris, 4 calls |
| Extra render passes | 0 | 0 |

Water's share of the frame time could not be told from the noise of a software renderer (it came out negative in some views).

## Mount Ihu

Real high peaks are horns: glaciers eat hollows (cirques) into several sides until only sharp ridges (aretes) are left, meeting
in a point. Between the ridges run gullies (couloirs) that hold snow; rock too steep for snow stands bare. Game mountains keep
the same few rules: a silhouette known from anywhere, ridges that lead the eye up, snow on what faces the sky.

A photograph of the [Matterhorn and the Dent d'Herens](https://www.goodfreephotos.com/public-domain-images/high-summits-around-ermatt-switzerland.jpg.php)
settled the look: nothing on such a face is level. Gullies run straight down it, widening as they gather, full of snow; between
them stand ribs of dark broken rock, and the snow reaches the foot.

So the mountain is built from its ridges, not from noise: `ihu_ridges` (01_terrain.py) forks each main ridge into spurs and the
spurs into buttresses, `ihu_face` lets the ground fall from them, steepest near the crest, and `ihu_geology` cuts the couloirs
where the water of the face gathers and breaks up the ribs (`IHU_GEO`). `ihu_rock` (02_surface.py) lays rock on the ribs - a
third of the mountain, darkest in the clefts - and snow on the rest, from `IHU_SNOW` up. Cliffs in rings round the cone, and then
on each buttress, were both tried: they read as terraces (the owner: "too many cliffs"). The mountain has none now. The natural
ways are valleys whose sides rise into the ridges.

Ko-Koro's plateau stood 4 m from the coast: 80 m of drop in one 3 m cell, a bare drum with a sawn foot. A shelf of rock some
40 m wide now lies under it (`KO_FOOT`), and the drop comes down to it (`KO_DROP`) as ribs and snow like the rest of the
mountain, with one sea cliff at its foot.

## A cliff on every drop

A slope steeper than ground can lie shows any texture stretched. `everywhere` finds each single drop; `bands` cuts higher slopes
into cliffs one over another with ledges between; the same kit of modules stands on all of them. The
older scanned cliffs, which the scatter had set about the same faces in another style, are gone (0.48.0): one kind of cliff on
the island, and 6 MB less in the kit (`tools/envassets/drop_rocks.py`).

## Sources

- Coasts: [NPS, rocky coast landforms](https://www.nps.gov/articles/rocky-coast-landforms.htm), [Physical Geology, shorelines](https://opentextbc.ca/geology/?p=2572)
- Lava entries: [USGS, ocean entries](https://www.usgs.gov/news/volcano-watch-what-do-we-call-new-land-kilauea-volcanos-ocean-entries), [USGS, lava meets the sea](https://www.usgs.gov/center-news/volcano-watch-what-happens-when-lava-flows-sea)
- Biomes in games: [GDC, Genshin Impact](https://gdcvault.com/play/1027538), [80 Level, open world design](https://80.lv/articles/darren-horrocks-open-world-games-design)
- Falls: [80 Level, stylized waterfall](https://80.lv/articles/creating-a-stylized-waterfall-in-unity-part-4)
- Lore: [BIONICLEsector01, Mata Nui](https://biosector01.com/wiki/Mata_Nui_(Location))
- Mountains: [pyramidal peak](https://en.wikipedia.org/wiki/Pyramidal_peak), [glacial horn](https://www.swisseduc.ch/glaciers/glossary/horn-en.html), [Gaea, simulations](https://quadspinner.com/Gaea/Simulations); lore: [Mount Ihu](https://biosector01.com/wiki/Mount_Ihu)
- Water: [foam with flow mapping](https://www.gamedev.net/shaderlab/53-foam-with-flow-mapping/), [stylized water surface](https://www.gamedev.net/shaderlab/37-stylized-water-surface/)
