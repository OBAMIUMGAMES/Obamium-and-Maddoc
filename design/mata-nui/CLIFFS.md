# The cliffs

Mata Nui's steep ground is a height field: it can lean, never stand, and its paint stretches down it. Where the island
has a real cliff, modules of drawn rock stand in front of the ground, painted by the ground's own shader.

## References

- The owner's Genshin Impact pictures (Liyue's coast; Mondstadt's meadow cliffs; Sumeru), not kept in the repository.
- miHoYo at GDC 2021 ("Genshin Impact": Crafting an Anime-Style Open World): cliffs are rock meshes blended into the
  terrain, brushwork on the textures, moss only on what faces the sky.
- The island in the story: Ta-Wahi's black cliffs over its beach, the pale cliffs round Naho Bay, Po-Wahi's sandstone
  cliffs, mesas and canyons, the icy cliffs of Ko-Wahi. Nothing was found for Le-Wahi and Onu-Wahi; theirs follow the ground.
- Real basalt, for the walls at the Lake of Fire (0.52.0): a flow cooled in place has a colonnade of upright, mostly
  six-sided columns below, a hackly entablature of thinner, fanned columns over it and a rubbly top, with broken blocks
  in cones at its foot (US National Park Service on columnar jointing and Mount Mazama; US Geological Survey on the
  Columbia River flows and the Dutton Cliff).
- The Quaternius set holds loose rocks only (Rock_Medium_1-4, Rock_Big_1-2), no cliff modules, so the modules are ours.

## The kit

`tools/cliffs/cliff_kit.py` (Blender) makes 27 modules: `wall_a` (upright planes), `wall_b` (shattered), `wall_c` (massive),
`wall_low`, `wall_tall`, `wall_steps` (ledges), `wall_brow` (overhang), `headland`, `cove`, `end_left`, `end_right`, `pillar`,
`pillar_lean`, `prow`, `crag`, `talus`, and two with a way in, `cave_gate` and `cave_mouth` (the Onu-Koro tunnels' mouths: 20 m wide,
2,600 triangles; their opening is walked through, `cliffs.js` CLIFF_WAYS). The others 800-1,900 triangles near, about a third and an eighth of that further off. Closed
all round but underneath.
Since 0.52.0 also the Lake of Fire's basalt: `great_a/b/c` (26 m wide, 50 m high: colonnade, entablature, rubble, gullies and
their cones of blocks; 6,000 / 2,160 / 720 triangles) and `span_a/b` (10 m of Ta-Koro's bridge, a dyke of columns whose worn
heads are the road; 3,470 / 1,090 / 240). Their COLOR's third number is 0.25: bare stone, no ground on what lies flat. No textures: each corner carries its occlusion, how much of an edge it is, and whether it is turf. `preview.py` renders the
kit from four sides; `pack.py` writes `assets/world/kits/cliffs.glb`.
`basalt_a/b/c` (12 m wide, 10 high, stood at half to twice that; 2,400 / 860 / 290 triangles) are the low walls of the same basalt
round the Lake of Fire: columns that break off in groups, a crest of worn heads that sinks into the ground, no cushion; `basalt_top` (1,100 triangles) is those heads alone, laid from the city's rim to the foot of its wall.

## One face, from the crest to the foot (0.61.0)

The owner, of a gorge in Le-Wahi: "any cliff that is steep and high should have a dedicated cliff piece that goes from the
start of the cliff to the bottom (like the basalt cliffs you did in Ta-Koro, but for all the biomes) ... the various cliff
pieces look like they're clipping through the slope". The tiers of low walls with turf ledges, bands and brows are gone from the
open island (`wall_low`, `wall_brow`, `headland` and `cove` left the kit); a cliff is one row of walls as high as it is.

- The kit has three more stones besides the basalt, each as `high_<stone>_a/b/c` (26 x 50 m; 5,200 / 1,870 / 620 triangles)
  and `low_<stone>_a/b/c` (12 x 10 m; 1,900 / 680 / 230), stood at 0.4 to 2.15 times that: `sand` (Po-Wahi: upright piers and
  alcoves of a sandstone wall, no belt across its middle), `split` (Ko- and Onu-Wahi: slabs and long joints), `green` (Le- and
  Ga-Wahi: broken wet rock, no cushions of turf standing out of it). Ta-Wahi has the basalt.
- `01b_cliffs.py slopes`: every slope that falls 7.5 m or more at 37 degrees or steeper over 20 m of length, wherever it is; each
  cell is traced down to its foot and up to its crest, and one line runs half way up. `one_cut`: the ground before that line
  goes down to the foot and behind it up to the crest, so the rock stands in the open and no slope runs through it. `faced`: the
  walls along it, each from under its foot to its crest. Several times over: what the first cut leaves steep gets its own wall,
  then up to a gorge's very bank.
- `cornered`: where a row ends, or a high wall stands beside a low one, another wall stands along the open side, square to it,
  back into the hill: a module's cut side is never seen.
- `eased`: steep ground no wall holds comes to rest at 37 degrees: a hillside, not a stretched face.
- `keep_out`: 10 m round what a village has built, 6 m round what a landmark stands on, the ways, and the Mangai's and Ihu's
  flanks (the owner: no cliffs there). Not whole squares or circles round them: those left the gorge by the Toa head's bridge bare.
- `06_scatter.py scree`: broken rock in a strip along every wall's foot, the wider the higher the wall.

What follows is how the walls stood until 0.60.0; steps 1 to 4 now hold for the Lake of Fire and the stacks off Ga-Koro only.

## Where they stand

`tools/matanui/01b_cliffs.py`, after the terrain and before its surface:

1. finds the lines where the ground drops 6 m or more within 16 m at over 41 degrees and is easy to walk above or below
   (a mountainside is not a cliff), 30 m and longer, up to 34 m high;
2. keeps them off the villages, landmarks, natural ways, fresh water, lava, and off Mount Ihu's own flanks;
3. cuts the ground back behind each to one or two steps (15 m a tier, a 10 m ledge), by no more than 24 m of height;
4. stands modules along it, broken rock at the foot, outcrops on the crest;
5. leaves out what the ground finally buries (two valleys sharing a ridge), so no top shows in patches through a slope;
   At the Lake of Fire (`lake`) the slope behind the city is one `great` wall as high as it is, not tiers; two more stand
   a step before the lava fall's edges, so that it comes down a cleft; and the bridge is eight spans;
6. where the ground falls away behind a cliff too (a ridge), stands a second wall back to back with the first.

`03_export.py` gives a cliff one ground in each region it runs through: the commonest of the stone it stands in; always
sandstone in Po-Wahi and cave rock in Onu-Wahi. That is all that makes it Ta-Wahi's or
Ko-Wahi's: basalt under ash, sandstone under dune sand, grey rock under snow, pale rock under grass.

## In the game

`src/js/world/cliffs.js`: one `BatchedMesh` for the island (one draw call with WEBGL_multi_draw; one a visible copy without
it), levels at 50 and 140 m, none past 900 m. A copy is also a height grid of the ground, so its ledges are stood on and
its faces climbed by the ground's own rules; an overhang is solid underneath.

Ground by its slope (`CONFIG.matanui.terrain.look`): the region's own ground when gentle, its rock from about
38 degrees, all of it by 45 (under that a slope holds ash, soil or sand), side-projected rock above; snow holds to steeper ground than earth does. Low-end devices take the
single-projection path (`MN_LITE`).

A steep face is read as the ground from above is: two shifted readings of its rock that a slow noise chooses between
(`mnSideVirtual`), or a mountainside shows the same crack every 7 m. The turf on a crest takes the ground's colour there.

## No foot in the air (0.60.0)

The ground is still cut after a module is stood (a later line, a band, a neighbour), and 225 modules had their foot in the air,
fallen blocks 30 m up a canyon's wall among them. `01b_cliffs.py seated` runs last: fallen blocks and crags go down to the
ground that is there, or away where that is further than they are high; a wall goes down up to 1.5 m, and over more it gets a
wall of its own width under it. A foot that stands in another module is held: the first face over it
is that one's top, seen from within (under an overhang it is a soffit, and does not hold). It goes over them again until nothing moves. `node tools/matanui/placecheck.mjs --only=hangs`.

## Checks

- `node tools/matanui/traversecheck.mjs`: the island's recorded climbs, with the modules solid as in the game.
- `node tools/cliffs/climbcheck.mjs --per=8`: a sample of walls in every region under each fighter: climbed from the foot,
  stood on at the top, walked off the edge. It reports; a wall that holds a fighter below its lip is not an error by itself.
- `tests/unit/world/cliffs.test.mjs`: triangle budgets, levels, one batch, collision grids, pieces per region.

0.47.0: 81 walls with 3 fighters each. Of the 186 climbs with an open foot 151 reach the top (Toaku 53 and Super Tahu 53 of
62, Dreadnought 45); 232 of 243 stand on the crest (the rest slide off a narrow end piece); 243 of 243 come down clear of the
rock. The frame grows by at most 108,000 triangles and 10 draw calls over 17 viewpoints.

## Not verified

Frame rate on a phone. The numbers in the reports are triangles and draw calls from the software renderer.
