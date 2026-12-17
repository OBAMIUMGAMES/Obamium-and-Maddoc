# Art Review 1 -- Po-Wahi (po7) and Le-Wahi (le6)

Reviewer: art-director. Scope: in-engine software-GL renders, 1280x720. Judged on composition, form, colour, material, repetition, intersections, floating geometry, silhouette.

Renders reviewed:
- Po NEW: `reborn/po7/` po_gate, po_wall_mid, po_slot, po_slot_back, po_basin, po_enclosure_in, po_enclosure_out
- Po OLD: `reborn/v17/` po_gate, po_basin, po_enclosure_out (po_enclosure_in not opened)
- Le NEW: `reborn/le6/` le_aerial, le_medium
- Le OLD: `reborn/le4/` le_eye, le_medium. There is NO eye-level render in le6, so ground-level Le is judged on le4 and is unverified for the current build.
- Reference photos folder is empty (collector not finished). References are judged from knowledge of Wadi Rum, Monument Valley, Canyonlands, Bryce, Arches, Daintree, Borneo.

Render labels, because filenames can mislead: po_basin = ground-level, wall left, butte row, sea slit on the right. po_enclosure_in = aerial, foreground sand mound, orange butte right, sea behind. po_enclosure_out = aerial, pale dune field, orange spikes, mossy log in the lower-right corner.

---

## 1. Verdicts

**PO-WAHI: APPROVED-AS-BENCHMARK-WITH-FIXES.** The stratigraphy-driven walls, banded spires and the slot canyon finally read as a place with a geological logic, and v17's smooth orange cones and floating arches and cubes are gone. It is still a "good prototype": the butte material, sand exposure and several texture artefacts will make the owner say "CG" again if not fixed.

**LE-WAHI: REJECTED.** The aerial is a uniform broccoli carpet with no emergent giants, no gaps, no scale hierarchy (precisely the "procedurally distributed assets" complaint), and the only strong image (le_medium river bank) is one lucky camera angle. Keep the tree generator; rework the forest structure.

---

## 2. Po-Wahi -- Top 8 fixes (ranked)

### P1. Butte material is a different universe from the wall (po_gate, po_wall_mid, po_basin)
- Seen: the composed buttes are saturated blood-red / hot orange with a noisy, almost "painted mud" texture and melted, blobby, lava-lamp profiles. The cliff wall behind is a muted grey-tan-brown with thin maroon bands. They look like two assets from two games, and the buttes look like plastic toys placed on the terrain.
- Why it fails: in Monument Valley / Wadi Rum the buttes ARE the cliff, cut from the same strata, same colour, same weathering. Red is the colour of the exposed lower beds in sunlight, not of an entire monolith.
- Fix: drive butte albedo from the SAME bed-column lookup the terrain uses, indexed by world Y, and remove the butte's own tint. Allow only +-8% value and +-5 deg hue jitter per butte. Cap albedo saturation at about 0.55 for reds. Keep the vivid oxide red to ONE or TWO thin beds (3-6% of the height), not the whole stack. Lower the red-bed fraction in the wall bed column as well, since the red layer dominates the wall too (po_gate).

### P2. Butte silhouettes read as melted/soft blobs, not eroded sandstone (po_gate, po_wall_mid, po_basin, po_enclosure_in)
- Seen: mushroom pedestals with drooping, rounded lips and smooth bulbous shoulders. The "burger stack" (po_wall_mid, centre-right) has three flat-coloured discs with melted rims. Tan-gold caps on pillars (po_gate) look like candle drips.
- Why it fails: real hoodoos / buttes are defined by hard-bed overhangs with sharp edges and vertical fluting, soft beds recessed by rills, and plan-view rectilinear jointing (Monument Valley, Bryce). The SDF smooth-union is too generous.
- Fix: reduce the smooth-min radius to <=15% of what it is now on hard beds (hard beds should be near-sharp-edged slabs with chamfered corners). Add vertical flute/rill displacement on soft beds (anisotropic noise, stretched 8:1 in Y, depth 0.3-0.6 m). Add a joint-plane subtraction (2-3 near-vertical planes per butte, with a few degrees of jitter) so the plan shape has straight facets. Limit pedestal undercut so that the cap/stem ratio is <=1.6; right now several caps are 2x stem.

### P3. Planar-projected "wood grain" and blocky/aliased tile artefacts on cliffs (po_slot, po_slot_back)
- Seen: po_slot left wall bands show vertical wood-grain streaks (like plywood or veneer). The right wall has a stair-stepped diagonal-pixel pattern (large visible jagged blocks, po_slot right and po_slot_back left). It reads like a stretched, low-res texture or quantised triplanar blend.
- Why it fails: sandstone grain is horizontal/subhorizontal (bedding) with vertical desert varnish streaks only locally. Wood grain is a pattern recognition kill shot.
- Fix: (a) separate the albedo into a horizontal-bedding noise (stretched in X/Z, 4:1) and an additional low-contrast vertical varnish streak mask driven by a world-space noise with 5-10 m wavelength, not a tile pattern; (b) check the triplanar sharpness exponent and texture resolution on near-vertical faces (the blocky diagonal tile suggests texel-per-metre is too low or a normal-based blend is quantising); target >=256 px/m at 2 m view distance equivalent, or add a detail normal at 4x frequency; (c) check the terrain height or vertex colour quantisation producing the stair-step pattern (mesh resolution at slot walls is too low; add per-vertex normal smoothing or raise the cliff-band mesh density).

### P4. Overexposed, flat cream sand with decal-like dark patches (po_gate, po_basin, po_enclosure_in, po_enclosure_out)
- Seen: the foreground sand is an almost uniform cream-yellow near white; in po_basin and po_enclosure_out there are large, hard-edged dark grey ellipses/patches (look like pasted decals or shadow blobs); in po_enclosure_in the mound has a frosty white speckle texture, like snow, and bleached orange patches.
- Why it fails: Wadi Rum sand is a saturated rust-orange to salmon with wind ripples that catch raking light, plus darker iron-rich lag gravel zones and soft transitions. Uniformly bright cream means flat lighting and overexposure; hard-edged grey ellipses signal procedurally placed masks.
- Fix: lower sand albedo ~15-20% in value and shift hue toward orange-salmon (~HSV 24-28 deg, S 0.35-0.45, V 0.70-0.78) with a warmer one for dune lee sides. Add wind-ripple normal (wavelength 0.15-0.3 m, aligned to a single prevailing wind direction) and a larger dune-scale crest-line normal. Replace the grey ellipses with an erosion/wash-driven darker gravel mask (flow-accumulation + slope), with soft 2-4 m edge noise and pebble density increasing in them. Kill the white speckle overlay on slopes (po_enclosure_in); sand on slopes should be darker where it is steep and avalanche-banded, not frosted.

### P5. Scatter: uniform pebbles + the same 3-4 boulder meshes lying on the surface (po_gate, po_wall_mid, po_slot, po_slot_back)
- Seen: foreground boulders in po_gate are identical-silhouette pink wedge rocks; po_wall_mid has a uniform sprinkle of equal-sized tiny pebbles on the entire floor (obvious Poisson-disk scatter); po_slot_back boulders are clean-shaped grey-brown wedges sitting on top of the sand with no burial. Pink boulder colour is also off-palette vs the walls.
- Why it fails: real talus is size-graded (large blocks at the toe, fines downslope), clustered, partially buried, and coloured like the source bed it fell from.
- Fix: (a) derive scatter from cliff-face bed IDs: rocks inherit the albedo of the bed above them; (b) clump placement: cluster at toe-of-cliff and in wash outlets with a heavy-tailed size distribution (many small, few large, 1:50 ratio); (c) bury 15-40% of each rock (sink along local normal, add a contact-darkening AO decal or vertex-colour AO at the base); (d) rotate random in all three axes, non-uniform scale 0.7-1.4; (e) expand the unique mesh count to >=8 with broken/fracture faces and drop the cube-like ones; (f) no scatter on slopes steeper than the rock's angle of repose unless it is a perched-block feature.

### P6. Vegetation is lollipop/blob and violates the desert palette (po_wall_mid, po_basin, po_enclosure_in)
- Seen: flat-shaded, saturated emerald blob trees on cliff tops and ledges (po_wall_mid left, right edge; po_basin left cliff, right horizon, "floating" at the sea line); tiny palm "dots" spaced evenly on the basin floor; the broad-leaf green scrub in po_enclosure_out lower-left is a Le-style plant in a desert.
- Why it fails: Wadi Rum / Canyonlands have sparse, grey-green, desiccated shrubs (acacia, tamarisk, juniper, rabbitbrush) hugging washes and cracks, with olive/sage-grey colour; trees do not sit on exposed ledges at regular spacing; the saturated emerald reads "Le-Wahi leakage".
- Fix: shift the Po vegetation palette to sage/olive/grey-green, S<=0.35. Replace the blob tree with 2-3 xeric species (acacia-like flat-top, juniper-like twisted, desert shrub clumps) and restrict placement to wash edges, wadi floors, and base-of-cliff seeps (moisture mask). Place in clusters of 3-9 with a size gradient. Drop palms to oasis/seep locations only. Remove any vegetation within 1.5 m of the cliff cap edge except for a few shrubs rooted in cracks. Verify the right-horizon tree in po_basin: it appears to float on the sea line; check its ground snap.

### P7. Terraced "stair-stepped" back wall and monotone banding (po_gate, po_wall_mid, po_basin)
- Seen: the large back wall in po_gate and po_wall_mid is a stack of near-identical horizontal terraces with regular ledges, like contour-layered terrain (heightmap terracing) rather than a cliff; the strata bands have a repeated, evenly spaced rhythm and continue unbroken for hundreds of metres; no vertical fractures, no alcoves, no collapse scars, no talus aprons proportionate to the cliff.
- Why it fails: Real strata thickness varies (cm to tens of m), bands pinch out, wedge and dip a few degrees; cliffs have vertical jointing, recesses, fallen-block scars, and large talus cones.
- Fix: (a) add a low-frequency dip (2-5 deg) and a few small faults/offsets into the shared bed column function; (b) vary bed thickness with a log-normal distribution, and pinch out 20% of beds laterally using a 3D noise; (c) carve 6-10 vertical-fracture chimneys and 3-5 amphitheatre alcoves per km of wall with a noise-driven plan curve; (d) break the continuous ledge line - hard beds should form a 1-3 m protruding shelf only where the bed is hard, with soft-bed undercut shadow; (e) scale up the toe talus (scree) to 15-25% of the cliff height with a smooth concave profile, not a thin skirt.

### P8. Lighting and atmosphere are flat (all)
- Seen: soft, near-frontal light. Shadows are weak blotches (po_wall_mid floor has big fuzzy dark patches that don't match any caster); the sky is a flat pale cyan-blue with a slight haze band; no warm/cool contrast, no AO at the base of buttes, the buttes sit on the sand like stickers.
- Why it fails: the Wadi Rum / Monument Valley look comes from low, warm raking sun with long shadows, a cool blue fill in shadow, and strong aerial perspective in dust haze.
- Fix: sun elevation 22-32 deg (golden-hour-adjacent), colour temperature ~4800-5200 K key; ambient/sky fill cool (~8500 K) at 35-40% of key intensity; enable contact AO / SSAO (or baked vertex AO) on butte bases and rock bases; shadow distance and cascade split so cliff shadows are crisp near; add a depth-based haze that shifts toward warm lavender-orange at distance; sky gradient: deeper blue at zenith (value -15%), pale warm near the horizon. Drop exposure ~0.5 stop to protect the sand. Add faint dust/ground fog in the basin low point.

---

## 3. Le-Wahi -- Top 8 fixes (ranked)

### L1. Canopy is a uniform carpet with no emergent layer or scale hierarchy (le_aerial)
- Seen: from above the whole region is one texture of same-size, same-hue green blobs. No giant fig/kapok crowns breaking the canopy, no big crown vs small crown structure, no height-banded colour, no gaps except the lake. It looks like moss or broccoli.
- Why it fails: Daintree/Borneo/Amazon canopies have 3 layers: emergents (40-60 m, 3-6% of stems) with 20-40 m wide flat or umbrella crowns standing 10-20 m above a continuous canopy, then canopy, then understory; crown sizes follow a heavy-tailed distribution; there are pale-leaf flush trees, dead snags, palms, vine-draped crowns, and gaps from tree-fall.
- Fix: add an emergent class (kapok/Ceiba-type umbrella crown + giant strangler fig, 3-6% density, 1.6-2.2x canopy height, crown radius 12-20 m, wide spacing min 60-80 m) placed on ridges/flats. Canopy trees crown radius 5-10 m with a log-normal size distribution. Add tree-fall gaps (circular 15-30 m openings with dense regrowth of pioneer trees/banana/Cecropia in a lighter, yellower green) at 1-2 per hectare. Match crown scale to camera distance: at aerial distance the leaf-card clump size is too small and too uniform; reduce the clump count but enlarge cards at LOD1+ (crown-level cards of 6-12 m).

### L2. Aerial colour is a single dark green; no hue/value variance (le_aerial)
- Seen: ~95% of the frame is the same mid-dark saturated green with almost no value modulation except baked AO.
- Why it fails: Tropical canopy seen from above has a range from yellow-lime (new flush, pioneers) through mid green to blue-green (shaded, distant) plus brown-red flush crowns, grey bare emergent crowns, and pale flowering crowns. Mist/haze also lifts the distance.
- Fix: introduce per-species + per-individual hue jitter (+-12 deg hue, +-18% value), 6-8% of crowns lime/yellow flush, 2-4% bronze/red flush, 1-2% pale flowering. Add a canopy-height-based colour ramp (emergents slightly blue-grey-green and brighter; low canopy deeper). Add valley mist along ridges and aerial perspective toward the horizon. Add a low-saturation, slight blue-shift for shaded sides of crowns (vertex normal/light-term).

### L3. Forest-floor has no understory, flat green felt, and primitive "horn" logs (le4 le_eye; verify in le6)
- Seen: le4 eye-level has a dead-flat, uniform grey-green ground plane like billiard cloth with sparse seedling tufts; curved banana/horn-shaped log pieces lying on the surface read as primitives (they look like tusks); grey rocks too clean.
- Why it fails: Rainforest floor is a litter layer (brown-red, dark) with ferns, palms, saplings, aroid leaves, vines, buttress flares and root mats, moss-covered fallen trunks, and strong dappled light shafts.
- Fix: replace the ground with a litter/mud albedo (dark brown, S 0.25, with leaf-litter detail normal) plus patch masks for moss, mud and rock; add understory layers at 3 heights (0.3-0.6 m ferns, 1-2 m palms/Cycads/gingers, 3-5 m saplings and tree-ferns) in clumped patches (cluster size 3-12, nearly empty gaps in between); fallen trunks as tapered cylinders with broken end, bark texture, moss on upper side, rotted ends, partially buried, with fungus or fern cover, min 6 m long; drop the horn pieces. Add 2-4 hanging liana strands per 100 m2. Render a new eye-level shot to prove this (le6 lacks one).

### L4. LOD proxy trees clash with hero trees: flat blobs and checker pattern (le_medium left bank, le4 le_medium left)
- Seen: le6 left cliff has smooth flat-shaded blobs on straight trunks; le4 version shows a visible checkerboard/dither pattern on the blobs. They sit right beside leaf-carded hero trees, with a hard visual seam.
- Why it fails: a LOD pop in style, not just detail; destroys the sense of one forest.
- Fix: LOD1 proxy must reuse the same leaf-atlas/albedo, same hue-jitter, same lit-normal term, with the same crown silhouette (bake from the hero mesh as impostor cards or a baked-clump billboard set). Remove dithered cross-fade patterns from the near/mid band (use alpha-to-coverage or crossfade distance >=40 m). Cap the blob proxy to >=150 m.

### L5. Trunk and branch language: stubby bare forks, thin straight poles (le_medium centre-right, le4 le_medium)
- Seen: several trees show bare pale trunks ending in stiff, symmetrical, antler-like forks with no leaves (centre right, around x=800-950); thin poles with a lone leaf cluster top (top-right); trunks too pale grey-white and uniform.
- Why it fails: Real branching is irregular, with branches carrying leaf mass along their length, epiphytes, moss and lichen; trunk bark varies (mottled grey, buff, brown, with vertical fissures, moss on the wet side). Antler forks signal a generator whose leaf clumps failed to attach to branch tips.
- Fix: ensure each terminal branch carries a leaf clump (fail-safe: any twig with no clump in its last 30% gets one); randomise fork angles 25-70 deg, branch curvature and taper; add lean (3-8 deg) and trunk sweep; add epiphyte clusters (bromeliad/fern cards) at forks on 30% of trees; moss mask on the trunk's lower north/wet side; bark albedo values -20% to avoid chalky white, with per-tree variation.

### L6. Giant fig/kapok buttresses are present but repetitive and too pale; no strangler-fig character (le4 le_eye; le_medium)
- Seen: buttress wedges are pale grey-white, smooth, near-identical in profile, sitting on a flat ground with no root mat. No strangler figs with lattice trunks, no aerial roots, no vine curtains.
- Fix: three distinct hero forms: (1) kapok: tall straight trunk, 3-5 plank buttresses, spiny/greenish bark; (2) strangler fig: fused lattice of intertwined roots, hollow gaps, draped aerial roots; (3) banyan-style: drooping prop roots. Buttress length 4-8 m, thickness taper, twisting plan curve, and root runners 6-15 m along the ground that dive and re-emerge. Add moss and algae gradient (green at base on the wet side), darker bark, and a 0.3-0.5 m root-mat decal around the base.

### L7. Water: pool-cyan, uniform, no tannin/sediment, hard mud strip (le_medium)
- Seen: the river is saturated turquoise like a swimming pool; the bank is a thin dark flat strip with trees poking from it, no gradient between water and land, no overhanging branches casting reflection, no debris except two dark logs.
- Why it fails: Daintree / Borneo rivers are olive-brown to tea-black with sky reflection at low angles, muddy edges with sedges, roots in the water, fallen trunks, and floating leaf litter. Turquoise belongs to the coast/lagoon (which is lovely in le_aerial).
- Fix: river water: shallow colour olive-brown (HSV 70-90 deg, S 0.4, V 0.25-0.35), strong fresnel reflection of canopy, lower-saturation; reserve turquoise for the lagoon and crater lake. Add a 2-4 m soft bank gradient (wet mud -> sedge/grass -> ferns), overhanging branches, submerged roots and logs, foam/leaf scum at eddies. Add some bank collapse and exposed roots.

### L8. Lighting is soft and uniform; no canopy light structure (le_medium, le4 le_eye)
- Seen: even, low-contrast diffuse light; no shafts, no sun flecks, no dark interiors; far trees no haze. Leaf cards read as dithered/noisy pixel clusters at mid distance.
- Fix: strong key sun (elevation 45-60 deg at midday, or 25-35 deg for mood) with canopy shadow map, light shafts (volumetric fog cone near gaps), warm-green translucency on leaf cards (back-lit transmission term, +30% on the sun side), cool dark understory with value range 0.05-0.25. Add ground-level mist at dawn variant. Reduce leaf alpha-dither noise by using alpha-to-coverage/MSAA or smoother texture masks (software-GL aliasing aside, the pixel-grain pattern is in the card art itself on the left foreground ferns).

---

## 4. Cross-cutting lighting / colour-grade benchmark for all biomes

1. One shared sun rig: key 4800-5200 K, low-mid elevation (25-35 deg for hero shots), with sky fill cool (8000-9000 K) at 35-40% intensity. Shadows go blue-violet, not grey.
2. Exposure and tone-mapping: filmic/ACES-like curve, expose for the midtones so the brightest large surface (sand, sea glints) sits at <=0.85 and never clips to cream/white. The sand in Po is currently the brightest and flattest item in frame; it must be a supporting surface, not the hero.
3. Saturation budget: big surfaces (ground, cliffs, canopy) S <= 0.45; hero accents (red beds, flowers, flush crowns, water) may go to 0.6-0.7 in <=10% of the frame. Currently the Po red buttes and the Le blue-green water are "accent" colours covering far too much of the frame.
4. Aerial perspective: depth-based haze with a hue shift toward the sky/warm horizon colour, 3 distinct planes (fore, mid, far) separated by at least 15-20% value difference. Use it for scale cues in every long view (po_slot_back works, le_aerial doesn't).
5. Value structure: each frame needs a clear dark / mid / light plan; avoid a frame that is 80% one value (po_enclosure_out, le_aerial).
6. Contact shadowing: AO on every placed asset base (rocks, trunks, buttes). No asset should "sit" on a surface without a contact darkening of 0.3-0.5 over its first 0.3-0.5 m.
7. Sky: gradient with deeper zenith, warm horizon band, optional thin high clouds. Flat pale blue is the single biggest "CG" tell across all renders.
8. Asset language rule: no biome may import another biome's palette (emerald blobs in Po; Po-pink boulders in Le). Per-biome palette is a locked HSV window in the art bible.
9. Scatter law (all biomes): derive placement from process (flow, slope, moisture, parent material), cluster, size-grade, sink and AO. Pure Poisson-disk scatter is banned for anything bigger than grass.

---

## 5. What is genuinely working (keep)

Po:
- The shared stratigraphic bed column between terrain shader and composed buttes. The continuity of bands across wall and butte is the core of the improvement (po_gate right wall, po_wall_mid).
- The slot canyon composition (po_slot, po_slot_back): a real leading-line, a visible banded spire in the far gap, and a reveal of the basin through the gate with depth layers. This is the best frame in the set.
- Variety of silhouette: tall banded spires, flat-topped buttes, hoodoos (po_gate left); far better than v17's repeated cones and stick pillars.
- The basin-to-sea view (po_enclosure_in): the turquoise shoreline against ochre cliffs is a strong colour pairing and communicates "sheltered basin on the coast".
- The v17 problems (floating arches, flag-like caps, floating cubes, uniform pillar spam, flat orange monolith) are gone.
- Tonal contrast between the dark-banded lower and the lighter upper strata in po_gate right wall.

Le:
- The branching-tree generator + leaf-card clumps produce credible mid-distance foliage, particularly the mix of lime, olive and dark greens in le_medium.
- Mangrove-like stilt roots and buttress roots at the river edge (le_medium) are the right idea.
- Crater lake and lagoon colour gradients in le_aerial (turquoise-to-deep-blue transition, white surf lines, small islets) are attractive and a good coast benchmark.
- Mixed species/age silhouettes in the river-bank shot: the closest the set comes to "not procedurally distributed".
- Giant buttressed trunk at le4 eye-level has the correct scale and bark detail up close; the form just needs variation and its floor.

---

## Open items / caveats
- Reference photos folder was empty; the review is from knowledge of the real places. Re-check against the collected set when available.
- No eye-level Le render exists in le6; request `le_eye` and `le_eye2` for the next pass.
- v17 po_enclosure_in was not opened; comparison is on gate, basin and enclosure_out.
- Software-GL issues (aliasing, speed) were ignored as instructed; the dithered/blocky patterns flagged above are texture/mesh-level and would persist on GPU, but a GPU capture should confirm P3 (stair-step tiles) before any mesh work.
