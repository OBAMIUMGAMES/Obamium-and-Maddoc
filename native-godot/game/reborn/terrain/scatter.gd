class_name RebornScatter
extends Node3D
## Rocks, boulders, plants and trees scattered over the terrain, one MultiMesh per kind per sector.
##
## Placement is deterministic: a sector's cells are hashed from the sector key and the kind index, so the same rock stays
## in the same place every visit and nothing is stored. Sectors build when the streamer loads them (a few kinds per frame)
## and free when it unloads them. Every kind carries its own fade-out distance so far clutter never reaches the GPU.
## Props come from tools/reborn/props/decimate_props.py (Poly Haven, CC0) and are normalised to a target size on load.

## Biome order matches TerrainStreamer.region_at: ta ga po le ko onu.
const BASE_KINDS := [
	# glb, biomes (weight per ta ga po le ko onu), per-1000m2 density, size m (min, max longest side), slope deg (min, max),
	# altitude (min, max), fade-out distance, sink fraction, align to ground normal, tint
	{"glb": "moon_rock_02", "w": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], "dens": 3.0, "size": [0.8, 3.2], "slope": [0, 60], "alt": [1, 900], "fade": 260.0, "sink": 0.25, "align": 0.4, "tint": Color(0.55, 0.55, 0.58)},
	{"glb": "moon_rock_06", "w": [1.0, 0.0, 0.0, 0.0, 0.3, 0.0], "dens": 2.0, "size": [1.0, 4.5], "slope": [10, 70], "alt": [1, 900], "fade": 300.0, "sink": 0.3, "align": 0.3, "tint": Color(0.5, 0.5, 0.52)},
	{"glb": "dead_trunk", "w": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], "dens": 0.55, "size": [3.5, 7.0], "slope": [0, 30], "alt": [3, 500], "fade": 280.0, "sink": 0.05, "align": 0.0, "tint": Color(0.18, 0.15, 0.13)},
	{"glb": "dead_trunk", "w": [0.0, 0.1, 0.0, 0.0, 0.0, 0.0], "dens": 0.45, "size": [4.0, 9.0], "slope": [0, 28], "alt": [2, 380], "fade": 220.0, "sink": 0.18, "align": 0.3, "tint": Color(0.55, 0.45, 0.36), "eco": {"cl": [70.0, 0.4, 0.2, 0.3], "gapx": 2.5, "sep": 12.0}},
	{"glb": "rock_moss_01", "w": [0.0, 0.8, 0.0, 0.6, 0.0, 0.0], "dens": 0.5, "size": [2.5, 6.0], "slope": [0, 50], "alt": [1, 400], "fade": 320.0, "sink": 0.3, "align": 0.5, "tint": Color(1, 1, 1)},
	{"glb": "rock_moss_02", "w": [0.0, 0.7, 0.0, 0.5, 0.0, 0.5], "dens": 0.5, "size": [2.0, 5.0], "slope": [0, 50], "alt": [1, 400], "fade": 320.0, "sink": 0.3, "align": 0.5, "tint": Color(1, 1, 1)},
	{"glb": "rock_09", "w": [0.0, 0.5, 0.0, 0.0, 0.3, 1.0], "dens": 2.2, "size": [0.7, 2.6], "slope": [0, 60], "alt": [0.5, 900], "fade": 220.0, "sink": 0.3, "align": 0.4, "tint": Color(1, 1, 1)},
	{"glb": "rock_07", "w": [0.0, 0.5, 0.0, 0.0, 0.8, 1.0], "dens": 1.6, "size": [0.8, 3.0], "slope": [0, 60], "alt": [0.5, 900], "fade": 220.0, "sink": 0.3, "align": 0.4, "tint": Color(1, 1, 1)},
	{"glb": "nama_boulder_03", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 0.45, "size": [1.5, 6.0], "slope": [0, 55], "alt": [1, 700], "fade": 330.0, "sink": 0.25, "align": 0.3, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 3.0, "tint": Color(0.92, 0.6, 0.4), "mix": 0.85, "strata": 1.0}, "eco": {"cl": [70.0, 0.55, 0.14, 0.04]}},
	{"glb": "nama_boulders_01", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 0.35, "size": [2.0, 8.0], "slope": [0, 55], "alt": [1, 700], "fade": 330.0, "sink": 0.2, "align": 0.3, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 3.5, "tint": Color(0.92, 0.6, 0.4), "mix": 0.85, "strata": 1.0}, "eco": {"cl": [70.0, 0.55, 0.14, 0.04]}},
	{"glb": "nama_boulder_03", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 3.2, "size": [0.8, 4.0], "slope": [6, 46], "alt": [1, 700], "fade": 300.0, "sink": 0.3, "align": 0.4, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 2.5, "tint": Color(0.9, 0.62, 0.42), "mix": 0.85, "strata": 1.0}, "eco": {"toe": [26.0, 0.03], "sep": 3.0}},
	{"glb": "nama_boulders_01", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 1.4, "size": [2.0, 7.0], "slope": [6, 44], "alt": [1, 700], "fade": 360.0, "sink": 0.28, "align": 0.4, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 3.5, "tint": Color(0.88, 0.58, 0.4), "mix": 0.85, "strata": 1.0}, "eco": {"toe": [30.0, 0.02], "sep": 6.0}},
	{"glb": "nama_cliff_01", "w": [0.0, 0.0, 0.0, 0.0, 0.0, 0.3], "dens": 0.12, "size": [10.0, 22.0], "slope": [20, 85], "alt": [3, 900], "fade": 520.0, "sink": 0.4, "align": 0.9, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 6.0, "tint": Color(0.92, 0.6, 0.4), "mix": 0.85}},
	{"glb": "rock_face_01", "w": [0.4, 0.5, 0.0, 0.0, 1.0, 0.7], "dens": 0.16, "size": [7.0, 16.0], "slope": [30, 85], "alt": [2, 1000], "fade": 520.0, "sink": 0.4, "align": 0.9, "tint": Color(1, 1, 1)},
	{"glb": "rock_face_02", "w": [0.4, 0.5, 0.0, 0.2, 1.0, 0.7], "dens": 0.16, "size": [6.0, 14.0], "slope": [30, 85], "alt": [2, 1000], "fade": 520.0, "sink": 0.4, "align": 0.9, "tint": Color(1, 1, 1)},
	{"glb": "fern_02", "w": [0.0, 0.5, 0.0, 0.0, 0.0, 0.3], "dens": 14.0, "eco": {"moist": [0.1, 0.5, 0.35], "cl": [18.0, 0.5, 0.12, 0.05], "gapx": 2.2}, "size": [1.3, 2.6], "slope": [0, 40], "alt": [1, 400], "fade": 70.0, "sink": 0.0, "align": 0.7, "tint": Color(0.75, 0.95, 0.7)},
	{"glb": "anthurium", "w": [0.0, 0.3, 0.0, 0.7, 0.0, 0.0], "dens": 5.0, "eco": {"moist": [0.2, 0.6, 0.2], "cl": [28.0, 0.5, 0.15, 0.15], "gapx": 1.8}, "size": [1.2, 2.4], "slope": [0, 35], "alt": [1, 400], "fade": 75.0, "sink": 0.0, "align": 0.6, "tint": Color(0.92, 1.08, 0.82)},
	{"glb": "shrub_03", "w": [0.0, 0.7, 0.0, 0.6, 0.0, 0.3], "dens": 3.5, "eco": {"moist": [0.1, 0.5, 0.4], "cl": [30.0, 0.45, 0.18, 0.2], "gapx": 2.0}, "size": [1.0, 2.2], "slope": [0, 35], "alt": [1, 400], "fade": 110.0, "sink": 0.0, "align": 0.5, "tint": Color(1.0, 1.12, 0.9)},
	{"glb": "root_cluster", "w": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0], "dens": 0.35, "size": [3.5, 7.0], "slope": [0, 30], "alt": [1, 400], "fade": 240.0, "sink": 0.1, "align": 0.0, "tint": Color(0.8, 0.75, 0.7)},
	{"glb": "pachira", "w": [0.0, 0.6, 0.0, 0.0, 0.0, 0.0], "dens": 0.5, "size": [7.0, 15.0], "slope": [0, 28], "alt": [1, 350], "fade": 520.0, "sink": 0.0, "align": 0.0, "tint": Color(0.85, 1.0, 0.85), "imp": {"shape": 0, "start": 0.45, "wf": 0.7, "end": 1500.0, "col": Color(0.12, 0.28, 0.08)}},
	{"glb": "pine_small", "w": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0], "dens": 1.3, "size": [5.0, 11.0], "slope": [0, 40], "alt": [30, 480], "fade": 480.0, "sink": 0.0, "align": 0.0, "tint": Color(0.7, 0.85, 0.72), "imp": {"shape": 1, "wf": 0.45, "end": 1700.0, "col": Color(0.07, 0.20, 0.10)}},
	{"glb": "quiver_tree", "w": [0.0, 0.0, 0.6, 0.0, 0.0, 0.0], "dens": 0.12, "eco": {"moist": [0.15, 0.6, 0.5], "cl": [45.0, 0.5, 0.2, 0.05]}, "size": [3.0, 5.5], "slope": [0, 14], "alt": [3, 70], "fade": 300.0, "sink": 0.0, "align": 0.0, "tint": Color(1.0, 0.95, 0.85), "imp": {"shape": 0, "start": 0.5, "wf": 0.7, "end": 1300.0, "col": Color(0.31, 0.32, 0.25)}},
	# authored geology and giant trees (tools/reborn/props/author_geology.py), drawn with reborn_prop.gdshader
	{"glb": "basalt_a", "w": [1.0, 0.1, 0.0, 0.0, 0.0, 0.0], "dens": 0.28, "size": [3.5, 7.0], "slope": [0, 55], "alt": [0.5, 400], "fade": 380.0, "sink": 0.12, "align": 0.2, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 3.0, "tint": Color(0.55, 0.55, 0.6), "mix": 0.5}},
	{"glb": "basalt_b", "w": [1.0, 0.1, 0.0, 0.0, 0.0, 0.0], "dens": 0.14, "size": [8.0, 14.0], "slope": [0, 60], "alt": [0.5, 400], "fade": 520.0, "sink": 0.12, "align": 0.3, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 3.5, "tint": Color(0.55, 0.55, 0.6), "mix": 0.5}},
	{"glb": "basalt_c", "w": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], "dens": 0.05, "size": [14.0, 24.0], "slope": [0, 60], "alt": [0.5, 300], "fade": 800.0, "sink": 0.1, "align": 0.3, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 4.0, "tint": Color(0.55, 0.55, 0.6), "mix": 0.5}},
	{"glb": "sea_stack", "w": [0.2, 0.7, 0.0, 0.0, 0.0, 0.8], "dens": 0.10, "size": [10.0, 22.0], "slope": [0, 40], "alt": [-3, 6], "fade": 700.0, "sink": 0.12, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 5.0, "tint": Color(0.8, 0.78, 0.7), "mix": 0.55}, "shore": true},
	# --- Le-Wahi rainforest. Owner review 3: the procedural giants (rf_kapok/fig/dipter/canopy, gen_rainforest.py) are replaced by
	# professionally modelled trees (Sketchfab, CC BY 4.0, credits in design/mata-nui-reborn/ASSET-REGISTRY.md), processed by
	# tools/reborn/props/process_tree.py into three LODs of leaf cards + decimated wood in the merged-plant layout, with atlas
	# impostors baked from their LOD0 (bake_impostor.py, 8 azimuths x 3 rings) as the last tier. Each model is one kind (size and
	# yaw vary per instance): five kinds where there were nine. Densities are the sums of the kinds they replace; the eco rules
	# (moisture, clumping, treefall gaps, spacing) are unchanged.
	# eco: sun [lo, hi, floor] = ramp on canopy sun access (grass: lit ground only); moist [lo, hi, floor] = moisture mask ramp; cl [scale_m, threshold, softness, floor] = clump noise; gap = avoid treefall gaps;
	# sep = minimum spacing in metres (canopy competition). Emergents sit 5-9 per hectare, the canopy fills in beneath them.
	{"glb": "rf_ceiba", "w": [0.0, 0.05, 0.0, 1.0, 0.0, 0.0], "dens": 0.37, "size": [46.0, 66.0], "slope": [0, 24], "alt": [2, 300], "fade": 240.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"tex": "rf_ceiba", "moss_h": 6.0}, "cuts": [0.12, 0.38], "eco": {"moist": [0.15, 0.6, 0.35], "cl": [150.0, 0.5, 0.18, 0.25], "gap": true, "sep": 36.0},
		"imp": {"atlas": "rf_ceiba", "end": 2200.0}},
	{"glb": "rf_gelmi", "w": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0], "dens": 0.32, "size": [40.0, 56.0], "slope": [0, 26], "alt": [2, 330], "fade": 240.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"tex": "rf_gelmi", "ltint": Color(0.86, 1.08, 0.78), "ltint_alt": Color(0.95, 1.05, 0.72)}, "cuts": [0.12, 0.38], "eco": {"moist": [0.1, 0.5, 0.5], "cl": [110.0, 0.5, 0.2, 0.3], "gap": true, "sep": 25.0},
		"imp": {"atlas": "rf_gelmi", "end": 2000.0, "tint": Color(0.88, 1.08, 0.8)}},
	{"glb": "rf_banyan", "w": [0.0, 0.1, 0.0, 1.0, 0.0, 0.0], "dens": 0.19, "size": [34.0, 46.0], "slope": [0, 14], "alt": [1, 200], "fade": 240.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"tex": "rf_banyan", "moss_h": 5.0}, "cuts": [0.12, 0.38], "eco": {"moist": [0.45, 0.85, 0.12], "cl": [200.0, 0.55, 0.15, 0.2], "gap": true, "sep": 58.0},
		"imp": {"atlas": "rf_banyan", "end": 1800.0}},
	# mid-storey: the slender gelmi tree small, and the dense-crowned kobalt tree
	{"glb": "rf_gelmi", "w": [0.0, 0.35, 0.0, 1.0, 0.0, 0.0], "dens": 2.0, "size": [15.0, 25.0], "slope": [0, 30], "alt": [1, 380], "fade": 120.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"tex": "rf_gelmi", "ltint": Color(0.86, 1.08, 0.78), "ltint_alt": Color(0.95, 1.05, 0.72), "roof": Vector2(8.0, 16.0)}, "cuts": [0.12, 0.42], "eco": {"moist": [0.05, 0.4, 0.55], "cl": [60.0, 0.42, 0.16, 0.3], "gap": true, "sep": 6.5},
		"imp": {"atlas": "rf_gelmi", "end": 1500.0, "tint": Color(0.88, 1.08, 0.8)}},
	{"glb": "rf_kobalt", "w": [0.0, 0.4, 0.0, 1.0, 0.0, 0.0], "dens": 2.0, "size": [14.0, 21.0], "slope": [0, 32], "alt": [1, 380], "fade": 120.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"tex": "rf_kobalt", "ltint": Color(0.80, 1.04, 0.72), "ltint_alt": Color(0.90, 1.02, 0.68), "roof": Vector2(7.0, 14.0)}, "cuts": [0.12, 0.42], "eco": {"moist": [0.0, 0.3, 0.6], "cl": [80.0, 0.4, 0.16, 0.3], "gap": true, "sep": 6.0},
		"imp": {"atlas": "rf_kobalt", "end": 1400.0}},
	{"glb": "rf_under_a", "w": [0.0, 0.4, 0.0, 1.0, 0.0, 0.3], "dens": 3.2, "size": [5.0, 9.0], "slope": [0, 32], "alt": [1, 380], "fade": 70.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"bark": "fibre", "leaf": "palmate", "cy": 4.0, "r": 2.6, "ltint": [Color(0.80, 0.96, 0.68), Color(0.88, 0.94, 0.62)]}, "cuts": [0.3, 0.65], "eco": {"moist": [0.1, 0.5, 0.4], "cl": [35.0, 0.4, 0.2, 0.35], "sep": 3.0}},
	{"glb": "rf_under_b", "w": [0.0, 0.4, 0.0, 1.0, 0.0, 0.3], "dens": 2.6, "size": [4.0, 7.0], "slope": [0, 32], "alt": [1, 380], "fade": 70.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"bark": "smooth", "leaf": "ovate", "cy": 3.0, "r": 2.2, "ltint": [Color(0.72, 0.96, 0.66), Color(0.80, 0.92, 0.60)]}, "cuts": [0.3, 0.65], "eco": {"moist": [0.1, 0.5, 0.4], "cl": [35.0, 0.4, 0.2, 0.35], "sep": 3.0}},
	# understory layers (art review 1, L3): tree ferns and big-leaved herbs crowd the light of treefall gaps and wet margins
	# (gapx boosts them inside a gap), the closed forest floor between clumps stays nearly bare; fallen trunks lie in the gaps.
	{"glb": "rf_treefern_a", "w": [0.0, 0.25, 0.0, 1.0, 0.0, 0.0], "dens": 1.4, "size": [5.5, 8.0], "slope": [0, 34], "alt": [1, 420], "fade": 170.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"bark": "fibre", "leaf": "frond", "cy": 5.4, "r": 3.2}, "cuts": [0.3, 0.6], "eco": {"moist": [0.25, 0.7, 0.15], "cl": [26.0, 0.52, 0.12, 0.0], "gapx": 3.0, "sep": 2.5}},
	{"glb": "rf_treefern_b", "w": [0.0, 0.25, 0.0, 1.0, 0.0, 0.0], "dens": 1.2, "size": [4.0, 6.0], "slope": [0, 34], "alt": [1, 420], "fade": 150.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"bark": "fibre", "leaf": "frond", "cy": 3.2, "r": 2.6}, "cuts": [0.3, 0.6], "eco": {"moist": [0.25, 0.7, 0.15], "cl": [26.0, 0.52, 0.12, 0.0], "gapx": 3.0, "sep": 2.0}},
	{"glb": "rf_herb_b", "w": [0.0, 0.5, 0.0, 1.0, 0.0, 0.0], "dens": 1.0, "size": [3.5, 5.0], "slope": [0, 26], "alt": [1, 300], "fade": 140.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"bark": "fibre", "leaf": "frond", "cy": 2.6, "r": 2.2}, "cuts": [0.3, 0.6], "eco": {"moist": [0.3, 0.8, 0.1], "cl": [30.0, 0.55, 0.12, 0.0], "gapx": 4.0, "sep": 3.0}},
	{"glb": "rf_log_a", "w": [0.0, 0.1, 0.0, 1.0, 0.0, 0.0], "dens": 0.22, "size": [11.0, 17.0], "slope": [0, 12], "alt": [1, 380], "fade": 200.0, "sink": 0.0, "align": 0.85, "tint": Color(1, 1, 1),
		"tree": {"bark": "furrow", "leaf": "frond", "cy": 0.6, "r": 7.0, "log": true}, "cuts": [0.3, 0.6], "eco": {"cl": [60.0, 0.4, 0.2, 0.2], "gapx": 2.5, "sep": 14.0}},
	{"glb": "rf_log_b", "w": [0.0, 0.1, 0.0, 1.0, 0.0, 0.0], "dens": 0.3, "size": [7.0, 11.0], "slope": [0, 14], "alt": [1, 380], "fade": 170.0, "sink": 0.0, "align": 0.85, "tint": Color(1, 1, 1),
		"tree": {"bark": "smooth", "leaf": "frond", "cy": 0.45, "r": 5.0, "log": true}, "cuts": [0.3, 0.6], "eco": {"cl": [60.0, 0.4, 0.2, 0.2], "gapx": 2.5, "sep": 10.0}},
	# floor colonies (owner review 3): ground ferns and ginger clumps grow in patches, so each patch is ONE composed mesh of 4-10 plants
	# (gen_rainforest.py PATCHES). Replaces the single-plant kinds rf_fern_a/b and rf_herb_a: the same ~28 plants per 1000 m2, in
	# natural clusters, two kinds instead of three (one draw call per cell each). patch_a is fern-led, patch_b a ginger clump with ferns.
	{"glb": "rf_patch_a", "w": [0.0, 0.2, 0.0, 1.0, 0.0, 0.0], "dens": 4.6, "size": [4.6, 6.6], "slope": [0, 40], "alt": [1, 400], "fade": 85.0, "sink": 0.0, "align": 0.6, "tint": Color(1, 1, 1),
		"tree": {"bark": "fibre", "leaf": "frond", "cy": 0.7, "r": 2.6}, "cuts": [0.3, 0.6], "eco": {"moist": [0.1, 0.5, 0.35], "cl": [22.0, 0.42, 0.14, 0.3], "gapx": 2.2, "sep": 2.8}},
	{"glb": "rf_patch_b", "w": [0.0, 0.4, 0.0, 1.0, 0.0, 0.0], "dens": 2.0, "size": [3.4, 4.8], "slope": [0, 32], "alt": [1, 400], "fade": 90.0, "sink": 0.0, "align": 0.3, "tint": Color(1, 1, 1),
		"tree": {"bark": "fibre", "leaf": "frond", "cy": 1.2, "r": 2.2}, "cuts": [0.3, 0.6], "eco": {"moist": [0.15, 0.6, 0.2], "cl": [18.0, 0.5, 0.14, 0.15], "gapx": 2.5, "sep": 3.0}},
	# LE2-2 forest-floor layers (owner review 4). Grass grows ONLY where the baked canopy lets the sun in (riverbanks, treefall gaps, the
	# forest edge; eco "sun"), the deep forest keeps litter, seedlings, ferns and moss. Seedlings carpet the lit floor under gaps, the king
	# ferns (2-4 m) fill the layer between the ground ferns and the understory trees.
	{"glb": "rf_grass_a", "w": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0], "dens": 9.0, "size": [2.4, 3.6], "slope": [0, 32], "alt": [1, 380], "fade": 65.0, "sink": 0.0, "align": 0.9, "tint": Color(1, 1, 1),
		"tree": {"bark": "smooth", "leaf": "grass", "cy": -0.8, "r": 1.4, "ltint": [Color(0.98, 1.0, 0.86), Color(1.05, 1.0, 0.78)], "scissor": 0.33}, "cuts": [0.35, 0.65],
		"eco": {"sun": [0.35, 0.85, 0.0], "cl": [14.0, 0.45, 0.14, 0.25], "sep": 1.8}},
	{"glb": "rf_patch_seed", "w": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0], "dens": 20.0, "size": [2.6, 3.8], "slope": [0, 32], "alt": [1, 380], "fade": 60.0, "sink": 0.0, "align": 0.8, "tint": Color(1, 1, 1),
		"tree": {"bark": "fibre", "leaf": "frond", "cy": 0.3, "r": 1.6}, "cuts": [0.3, 0.6],
		"eco": {"sun": [0.1, 0.6, 0.7], "moist": [0.1, 0.5, 0.6], "cl": [16.0, 0.4, 0.16, 0.5], "gapx": 2.0, "sep": 1.7}},
	# occasional fungi: 3-6 small caps on a card cluster (tools/reborn/props/make_fungi_atlas.py), damp shaded floor only, never sun-gated
	{"glb": "rf_fungi_a", "w": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0], "dens": 6.0, "size": [0.7, 1.2], "slope": [0, 34], "alt": [1, 380], "fade": 40.0, "sink": 0.0, "align": 0.9, "tint": Color(1, 1, 1),
		"tree": {"bark": "smooth", "leaf": "fungi", "cy": -0.4, "r": 0.7, "ltint": [Color(0.74, 0.70, 0.64), Color(0.80, 0.68, 0.56)], "natural": true, "scissor": 0.4}, "cuts": [0.4, 0.7],
		"eco": {"moist": [0.2, 0.8, 0.2], "cl": [9.0, 0.55, 0.12, 0.0], "sep": 1.2}},
	{"glb": "rf_gfern_a", "w": [0.0, 0.1, 0.0, 1.0, 0.0, 0.0], "dens": 2.4, "size": [4.2, 6.4], "slope": [0, 34], "alt": [1, 420], "fade": 160.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"bark": "fibre", "leaf": "frond", "cy": 1.4, "r": 3.0}, "cuts": [0.3, 0.6], "eco": {"moist": [0.2, 0.65, 0.2], "cl": [24.0, 0.5, 0.14, 0.05], "gapx": 2.6, "sep": 3.2}},
	{"glb": "rf_gfern_b", "w": [0.0, 0.1, 0.0, 1.0, 0.0, 0.0], "dens": 1.9, "size": [3.4, 5.2], "slope": [0, 34], "alt": [1, 420], "fade": 140.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1),
		"tree": {"bark": "fibre", "leaf": "frond", "cy": 1.1, "r": 2.5}, "cuts": [0.3, 0.6], "eco": {"moist": [0.2, 0.65, 0.2], "cl": [24.0, 0.5, 0.14, 0.05], "gapx": 2.6, "sep": 3.0}},
	# exposed surface roots (owner review 3): (a) a root mat at the foot of every emergent ("follow": placed where those kinds stand,
	# sized from the tree's height), (b) rotted stumps with their root plates, commonest in treefall gaps (a dead tree made the gap).
	{"glb": "rf_roots_a", "w": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0], "dens": 0.0, "size": [12.0, 18.0], "slope": [0, 90], "alt": [-100, 900], "fade": 125.0, "sink": 0.0, "align": 0.8, "tint": Color(1, 1, 1),
		"tree": {"bark": "furrow", "leaf": "frond", "cy": 0.0, "r": 8.0, "log": true}, "cuts": [0.3, 0.6],
		"follow": {"kinds": ["rf_ceiba", "rf_gelmi"], "size": [0.24, 0.32], "chance": 1.0}},
	{"glb": "rf_roots_b", "w": [0.0, 0.15, 0.0, 1.0, 0.0, 0.0], "dens": 0.22, "size": [6.5, 9.5], "slope": [0, 22], "alt": [1, 380], "fade": 115.0, "sink": 0.0, "align": 0.85, "tint": Color(1, 1, 1),
		"tree": {"bark": "furrow", "leaf": "frond", "cy": 0.0, "r": 5.0, "log": true}, "cuts": [0.3, 0.6], "eco": {"cl": [70.0, 0.4, 0.2, 0.25], "gapx": 3.0, "sep": 18.0}},
	# leaf litter: fallen broad leaves and shed fronds lying on the floor, browned by the kind's leaf tint (art review 1, L3: the floor read bare)
	{"glb": "rf_litter_a", "w": [0.0, 0.15, 0.0, 1.0, 0.0, 0.0], "dens": 22.0, "size": [4.0, 6.0], "slope": [0, 30], "alt": [1, 380], "fade": 55.0, "sink": 0.0, "align": 0.95, "tint": Color(1, 1, 1),
		"tree": {"bark": "smooth", "leaf": "frond", "cy": -8.0, "r": 9.0, "ltint": [Color(0.50, 0.36, 0.22), Color(0.62, 0.46, 0.28)], "still": true}, "cuts": [0.3, 0.6], "eco": {"moist": [0.0, 0.5, 0.5], "cl": [40.0, 0.35, 0.2, 0.4]}},
	{"glb": "rf_litter_b", "w": [0.0, 0.15, 0.0, 1.0, 0.0, 0.0], "dens": 10.0, "size": [3.0, 4.5], "slope": [0, 34], "alt": [1, 380], "fade": 45.0, "sink": 0.0, "align": 0.95, "tint": Color(1, 1, 1),
		"tree": {"bark": "smooth", "leaf": "frond", "cy": -8.0, "r": 9.0, "ltint": [Color(0.42, 0.30, 0.18), Color(0.54, 0.40, 0.24)], "still": true}, "cuts": [0.3, 0.6], "eco": {"moist": [0.0, 0.5, 0.5], "cl": [40.0, 0.35, 0.2, 0.4]}},
	{"glb": "cliff_granite_wall", "w": [0.0, 0.5, 0.0, 0.5, 1.0, 0.9], "dens": 0.10, "size": [16.0, 34.0], "slope": [46, 88], "alt": [2, 1100], "fade": 800.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 6.0, "tint": Color(0.7, 0.68, 0.64), "mix": 0.3}},
	{"glb": "cliff_granite_ledge", "w": [0.0, 0.5, 0.0, 0.4, 1.0, 0.9], "dens": 0.07, "size": [16.0, 32.0], "slope": [46, 88], "alt": [2, 1100], "fade": 800.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 6.0, "tint": Color(0.7, 0.68, 0.64), "mix": 0.3}},
	{"glb": "cliff_granite_overhang", "w": [0.0, 0.3, 0.0, 0.2, 1.0, 0.8], "dens": 0.05, "size": [16.0, 30.0], "slope": [45, 88], "alt": [2, 1100], "fade": 800.0, "sink": 0.1, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 3, "tile": 6.0, "tint": Color(0.7, 0.68, 0.64), "mix": 0.3}},
	{"glb": "cliff_granite_tall", "w": [0.0, 0.2, 0.0, 0.2, 1.0, 0.7], "dens": 0.04, "size": [24.0, 44.0], "slope": [45, 88], "alt": [2, 1100], "fade": 900.0, "sink": 0.1, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 3, "tile": 7.0, "tint": Color(0.7, 0.68, 0.64), "mix": 0.3}},
	{"glb": "cliff_basalt_wall", "w": [1.0, 0.25, 0.0, 0.0, 0.0, 0.0], "dens": 0.16, "size": [14.0, 30.0], "slope": [38, 88], "alt": [1, 800], "fade": 800.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 4.0, "tint": Color(0.5, 0.5, 0.54), "mix": 0.55}},
	{"glb": "cliff_sandstone_wall", "w": [0.0, 0.0, 0.0, 0.0, 0.0, 0.3], "dens": 0.20, "size": [16.0, 36.0], "slope": [46, 88], "alt": [2, 700], "fade": 900.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 6.0, "tint": Color(0.86, 0.48, 0.28), "mix": 0.85}},
	{"glb": "cliff_sea", "w": [0.3, 0.9, 0.0, 0.0, 0.0, 0.9], "dens": 0.12, "size": [14.0, 28.0], "slope": [34, 88], "alt": [0.5, 60], "fade": 700.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 5.0, "tint": Color(0.78, 0.76, 0.7), "mix": 0.4}},
]

const PROP_SHADER := preload("res://reborn/shaders/reborn_prop.gdshader")
const IMPOSTOR_SHADER := preload("res://reborn/shaders/reborn_impostor.gdshader")
const IMPOSTOR_ATLAS_SHADER := preload("res://reborn/shaders/reborn_impostor_atlas.gdshader")
const BARK_SHADER := preload("res://reborn/shaders/reborn_bark.gdshader")
const LEAF_SHADER := preload("res://reborn/shaders/reborn_leaf.gdshader")
const PLANT_SHADER := preload("res://reborn/shaders/reborn_plant.gdshader")
## Feature flags (cell size, LOD fade, custom data, wind, AABB, upload). Preloaded rather than named through the global class so a
## stale class cache (.godot/global_script_class_cache.cfg) cannot break the scatter.
const FoliageConfigScript := preload("res://reborn/foliage_config.gd")
const FOLIAGE_BAKE_PATH := "res://reborn/terrain/foliage_bake.gd"           ## optional (engine programmer B): canopy / AO / ground tint
const FOLIAGE_EXCLUSION_PATH := "res://reborn/terrain/foliage_exclusion.gd"  ## optional (engine programmer B): settlements, paths, banks
const SPECIES_PATH := "res://reborn/data/foliage_species.json"               ## optional (technical artist): per-kind wind stiffness etc.
const EXCLUDE_FEATHER_M := 30.0         ## width of the soft edge around reserved settlement footprints and route corridors (cfg.exclude)
const FLOATS_PLAIN := 16                 ## per instance: 12 transform + 4 colour
const FLOATS_CUSTOM := 20                ## per instance: 12 transform + 4 colour + 4 custom (verified in tests/reborn/multimesh_matrix_test.gd)
const BARKS := {"smooth": ["bark_smooth", Color(0.84, 0.78, 0.66)], "furrow": ["bark_furrow", Color(0.80, 0.70, 0.60)], "fibre": ["bark_fibre", Color(0.80, 0.72, 0.62)]}   # -25 %: wet tropical bark, not chalk (art review 1, L5/L6)

var _scan_albedo: TextureLayered = load("res://reborn/textures/terrain_albedo.jpg")
var _scan_normal: TextureLayered = load("res://reborn/textures/terrain_normal.jpg")
var streamer: TerrainStreamer
## Water query, Callable(Vector3) -> Vector2 (kind, level), as RebornWater.liquid.
var liquid_fn: Callable
var enabled := true
## Draw each tree/plant kind's bark and leaves as one surface (reborn_plant.gdshader): half the draw calls, same look.
var merge_plants := true
## Debug: when non-empty only kinds whose glb starts with one of these prefixes load (used to attribute triangle cost).
var only_prefixes: PackedStringArray = PackedStringArray()
var quality := 1.0                      ## 0..1 scales every density (the adaptive-quality hook)
var seed_base := 20261217
const GAP_T := 0.30                      ## gap-noise threshold: roughly a tenth of the forest floor is open (see tests/reborn)

var _kinds: Array = []                  ## BASE_KINDS + the composed Po formations (res://reborn/data/po_formations.json)
var _meshes: Array = []                 ## per kind: {tiers, longest, base_y, height, depth, imp} or null
var _live: Dictionary = {}              ## "x,z,k" -> Node3D holding that (sector, kind)'s chunks (null while it held nothing)
var _queue: Array = []                  ## [key, kind] jobs, nearest first
var _instances := 0
var _chunks := 0
var _clock := 0.0
var _imp_quad: ArrayMesh
var _noises: Dictionary = {}            ## cache: clump-noise per (scale, seed)
var _canopy_done := false               ## the canopy light mask has been published for the current streamer
var _gap_noise: FastNoiseLite           ## treefall gaps: where it is high the canopy opens (8-12 % of the forest)
var _setpieces: Dictionary = {}         ## glb -> Array of hand-composed pieces ({x, z, yaw_deg, size}), see tools/reborn/setpieces.py

## Feature flags, see [FoliageConfig]. Assign BEFORE the scatter enters the tree (materials and tiers read it while they build).
## [codeblock]
## scatter.cfg = FoliageConfigScript.parse("cell_m=64,lod_fade=dither,custom_data=1")
## [/codeblock]
var cfg: FoliageConfigScript = FoliageConfigScript.new()

# streaming statistics (see stats()); one persistent dictionary, filled in place
var _stats: Dictionary = {"builds": 0, "build_usec_total": 0, "build_usec_max": 0, "instances": 0, "chunks": 0, "draw_estimate": 0,
	"buffer_bytes": 0, "pending": 0, "aabb_vol_legacy": 0.0, "aabb_vol_cons": 0.0}
var _draw_estimate := 0                 ## surfaces over all live MultiMeshes: draw calls if everything were in range
var _buffer_bytes := 0                  ## bytes of every live instance buffer
var _decl_cache: Dictionary = {}        ## shader instance id -> {uniform name: true} (material uniforms)
var _dither_cache: Dictionary = {}      ## "base material id|begin|end" -> the per-tier ShaderMaterial of the dither (shared by kinds with equal tiers)
var _species: Dictionary = {}           ## optional per-kind overrides from SPECIES_PATH, keyed by glb
var _bake_script: Variant = null        ## FOLIAGE_BAKE_PATH once loaded (false = looked, absent)
## Exclusion hook, Callable(kind index: int, x: float, z: float) -> bool; true = do not place that kind there. Unset = no exclusion.
## An excluded candidate is skipped before the rng draws that follow it. Installed by foliage_exclusion.gd (E9).
var exclude_fn: Callable
## Diagnostics (null / false in play): when set, every MultiMesh draws with this one flat opaque material instead of its own.
var diag_flat_material: Material = null
var _wind_t := 0.0                      ## wind clock, seconds
var _wind_noise: FastNoiseLite          ## smooth noise: direction drift and travelling gusts
static var _wind_globals_added := false ## the shader globals are process-wide: declare them once however many scatters exist
const WIND_DIR := &"wind_dir"
const WIND_SPEED := &"wind_speed"
const WIND_GUST := &"wind_gust"
const WIND_ENABLED := &"wind_enabled"


func _ready() -> void:
	_declare_wind_globals()
	_load_species()
	if cfg.exclude:
		_install_exclusion()
	_load_setpieces()
	_kinds = BASE_KINDS.duplicate()
	_kinds.append_array(_hero_kinds())
	_imp_quad = _make_quad()
	_gap_noise = FastNoiseLite.new()
	_gap_noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	_gap_noise.seed = seed_base ^ 0x6A9
	_gap_noise.frequency = 1.0 / 55.0
	_gap_noise.fractal_octaves = 2
	for kd: Dictionary in _kinds:
		_meshes.append(_load_kind(kd))


## Diagnostics: draw all vegetation with one flat opaque, two-sided, unlit material (null restores the real materials). Geometry,
## instance counts, culling and LOD stay exactly as they are; only the fragment work (alpha-tested leaf shading, bark) is replaced.
func set_diag_flat(on: bool) -> void:
	if on and diag_flat_material == null:
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.albedo_color = Color(0.20, 0.30, 0.16)
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		diag_flat_material = m
	elif not on:
		diag_flat_material = null
	for root: Variant in _live.values():
		if root != null and is_instance_valid(root):
			_swap_flat(root as Node)


func _swap_flat(n: Node) -> void:
	var mmi := n as MultiMeshInstance3D
	if mmi != null:
		if diag_flat_material != null:
			if not mmi.has_meta("real_mat"):
				mmi.set_meta("real_mat", mmi.material_override)
			mmi.material_override = diag_flat_material
		elif mmi.has_meta("real_mat"):
			mmi.material_override = mmi.get_meta("real_mat")
			mmi.remove_meta("real_mat")
	for c in n.get_children():
		_swap_flat(c)


## Diagnostics: switch foliage wind off in the vertex stage (wind_mode 2 takes the no-motion branch, so the sin() work is skipped,
## not just zeroed) on every material the kinds draw with; on restores the configured mode.
func set_diag_wind(enabled: bool) -> void:
	var seen: Dictionary = {}
	var mats: Array[ShaderMaterial] = []
	for info: Variant in _meshes:
		if info == null:
			continue
		for tier: Dictionary in (info as Dictionary)["tiers"]:
			_collect_material(tier["mat"], seen, mats)
			var mesh: Mesh = tier["mesh"]
			for si in mesh.get_surface_count():
				_collect_material(mesh.surface_get_material(si), seen, mats)
		if (info as Dictionary)["imp"] != null:
			_collect_material(((info as Dictionary)["imp"] as Dictionary)["mat"], seen, mats)
	var mode := (1 if cfg.wind == "v2" else 0) if enabled else 2
	for sm in mats:
		_set_if(sm, "wind_mode", mode)


## Scatter jobs still queued (one is built per rendered frame); the benchmark waits for 0 before it measures.
func pending_jobs() -> int:
	return _queue.size()


## Debug: triangles by kind and tier that are inside their visibility range from [param cam] and ahead of it (a frustum approximation).
func debug_cost(cam: Vector3, fwd: Vector3) -> Dictionary:
	var out: Dictionary = {}
	for root: Variant in _live.values():
		if root == null or not is_instance_valid(root):
			continue
		for c in (root as Node3D).get_children():
			var mmi := c as MultiMeshInstance3D
			if mmi == null or mmi.multimesh == null or mmi.multimesh.mesh == null:
				continue
			var d := Vector2(mmi.position.x - cam.x, mmi.position.z - cam.z)
			var dist := d.length()
			var b := mmi.visibility_range_begin - mmi.visibility_range_begin_margin
			var e := mmi.visibility_range_end + mmi.visibility_range_end_margin
			if dist < b or dist > e:
				continue
			if dist > 90.0 and d.normalized().dot(Vector2(fwd.x, fwd.z).normalized()) < 0.35:
				continue
			var mesh := mmi.multimesh.mesh
			var tris := 0
			for si in mesh.get_surface_count():
				var arr := mesh.surface_get_arrays(si)
				tris += (arr[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3 if arr[Mesh.ARRAY_INDEX] != null else 0
			var key := "%s|%s" % [mesh.resource_path.get_file() if mesh.resource_path != "" else str(mesh.get_instance_id()), "T%d" % int(mmi.visibility_range_begin)]
			out[key] = int(out.get(key, 0)) + tris * mmi.multimesh.instance_count
	return out


## Number of live instances (one per placed prop, however many LOD tiers draw it).
func instance_count() -> int:
	return _instances


## Number of live chunk nodes (each holds one MultiMesh per LOD tier).
func chunk_count() -> int:
	return _chunks


## Jobs still waiting to build.
func pending() -> int:
	return _queue.size()


## Streaming statistics since the scatter started: builds, build_usec_total, build_usec_max (wall time of each _build), instances,
## chunks, draw_estimate (surfaces over all live MultiMeshes = draw calls if everything were in range), buffer_bytes (all live
## instance buffers), pending (queued jobs), aabb_vol_legacy / aabb_vol_cons (m3, summed over every MultiMesh built; the second is 0
## unless cfg.aabb == "conservative"). The returned dictionary is persistent and filled in place (no allocation); [code]duplicate()[/code] to snapshot.
## [codeblock]
## var s := scatter.stats()
## print("%d builds, worst %.2f ms, %d KiB of instance buffers" % [s["builds"], s["build_usec_max"] / 1000.0, s["buffer_bytes"] / 1024])
## [/codeblock]
func stats() -> Dictionary:
	_stats["instances"] = _instances
	_stats["chunks"] = _chunks
	_stats["draw_estimate"] = _draw_estimate
	_stats["buffer_bytes"] = _buffer_bytes
	_stats["pending"] = _queue.size()
	return _stats


## Build everything in range now. For tests and teleports.
func flush() -> void:
	_refresh()
	while not _queue.is_empty():
		_step()


## Start following a terrain streamer.
func attach(s: TerrainStreamer) -> void:
	streamer = s
	_canopy_done = false


## Publish the rainforest-roof light mask to every shader that includes canopy.gdshaderinc: the treefall-gap noise baked at
## 4 m a texel over the island (the same noise and threshold the scatter uses to open gaps, so the dark floor stops where the
## trees stop) and the streamer's biome weights. Called on the first frame after [method attach]; needs a ready streamer.
func publish_canopy() -> void:
	if streamer == null or _gap_noise == null:
		return
	var rect := Vector4(streamer.origin.x, streamer.origin.y, streamer.island_extent().x, streamer.island_extent().y)
	var px := 4.0
	var m := _gap_noise.duplicate() as FastNoiseLite
	m.frequency = _gap_noise.frequency * px
	m.offset = Vector3(rect.x / px, rect.y / px, 0.0)
	var img := m.get_image(int(rect.z / px), int(rect.w / px), false, false, false)
	RenderingServer.global_shader_parameter_set("canopy_gap", ImageTexture.create_from_image(img))
	RenderingServer.global_shader_parameter_set("canopy_reg_a", streamer.region_texture_a())
	RenderingServer.global_shader_parameter_set("canopy_reg_b", streamer.region_texture_b())
	RenderingServer.global_shader_parameter_set("canopy_rect", rect)
	# the roof opens over rivers, lakes and the shore: no tree stands in the water, so its margin is lit (the baked water map's
	# signed shore distance, see RebornWater.info_texture)
	var water := liquid_fn.get_object() as RebornWater if liquid_fn.is_valid() else null
	if water != null and water.info_texture() != null:
		RenderingServer.global_shader_parameter_set("canopy_water", water.info_texture())
		RenderingServer.global_shader_parameter_set("canopy_water_rect", water.info_rect())
		RenderingServer.global_shader_parameter_set("canopy_water_on", 1.0)
	RenderingServer.global_shader_parameter_set("canopy_on", 1.0)


## Hand-composed natural set-pieces (rock enclosures around reserved village sites); each is dropped when its sector streams in.
func _load_setpieces() -> void:
	var path := "res://reborn/data/setpieces.json"
	if not FileAccess.file_exists(path):
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if parsed is Array:
		for p: Dictionary in parsed:
			var glb := String(p["glb"])
			if not _setpieces.has(glb):
				_setpieces[glb] = []
			(_setpieces[glb] as Array).append(p)


## The hand-composed Po-Wahi formations: one kind per formation (placed only through setpieces.json), unit scale, vertex-colour strata
## over the sandstone scan, trimesh collision from their second LOD. They are authored meshes, never scattered or scaled.
func _hero_kinds() -> Array:
	var out: Array = []
	var path := "res://reborn/data/po_formations.json"
	if not FileAccess.file_exists(path):
		return out
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if parsed is Array:
		for p: Dictionary in parsed:
			out.append({"glb": String(p["glb"]), "w": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0], "dens": 0.0, "size": [1.0, 1.0], "slope": [0, 90],
				"alt": [-100, 900], "fade": 1300.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1), "unit": true, "collide": true,
				"cuts": [0.16, 0.42], "mat": {"layer": 2, "tile": 5.0, "tint": Color(1, 1, 1), "mix": 0.9, "strata": 1.0}})
	return out


## Declare the four wind shader globals once per process. RenderingServer.global_shader_parameter_get_list() errors outside the
## editor (probed, 4.7.2), so "already declared in project.godot" is detected through ProjectSettings and "already added by another
## scatter" through a static flag. A shader that names a global before it exists still compiles (GLES3 compiles at first use, probed).
func _declare_wind_globals() -> void:
	if not _wind_globals_added:
		_wind_globals_added = true
		var defs := [[WIND_DIR, RenderingServer.GLOBAL_VAR_TYPE_VEC2, Vector2(1.0, 0.0)], [WIND_SPEED, RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 3.5],
			[WIND_GUST, RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 0.0], [WIND_ENABLED, RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 0.0]]
		for d: Array in defs:
			if not ProjectSettings.has_setting("shader_globals/" + String(d[0])):
				RenderingServer.global_shader_parameter_add(d[0], d[1], d[2])
	RenderingServer.global_shader_parameter_set(WIND_ENABLED, 1.0 if cfg.wind == "v2" else 0.0)


## Advance the wind globals: direction drifts slowly on smooth noise, speed breathes between 3 and 6 m/s, and the gust is a low-frequency
## noise field that travels downwind and is sampled at the camera. No allocation (scalar noise calls and Variant-inline vectors).
func _advance_wind(delta: float) -> void:
	_wind_t += delta
	if _wind_noise == null:
		_wind_noise = FastNoiseLite.new()
		_wind_noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		_wind_noise.seed = seed_base ^ 0x31D
		_wind_noise.frequency = 1.0
		_wind_noise.fractal_octaves = 2
	var ang := 0.6 + _wind_noise.get_noise_1d(_wind_t * 0.015) * 1.1
	var dir := Vector2(cos(ang), sin(ang))
	var spd := 3.0 + (_wind_noise.get_noise_1d(_wind_t * 0.02 + 100.0) * 0.5 + 0.5) * 3.0
	var cp := streamer.focus if streamer != null else Vector3.ZERO
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if cam != null:
		cp = cam.global_position
	var travel := _wind_t * spd
	var g := clampf(_wind_noise.get_noise_2d((cp.x - dir.x * travel) / 150.0, (cp.z - dir.y * travel) / 150.0) * 0.5 + 0.5, 0.0, 1.0)
	RenderingServer.global_shader_parameter_set(WIND_DIR, dir)
	RenderingServer.global_shader_parameter_set(WIND_SPEED, spd)
	RenderingServer.global_shader_parameter_set(WIND_GUST, g * g * (3.0 - 2.0 * g))


## Optional per-kind overrides (technical artist): {glb: {wind_stiff, wind_gust, wind_amp, ...}} or {"species": {...}}.
func _load_species() -> void:
	if not FileAccess.file_exists(SPECIES_PATH):
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(SPECIES_PATH))
	if parsed is Dictionary:
		var d: Dictionary = parsed
		_species = (d["kinds"] as Dictionary) if d.get("kinds") is Dictionary else d


## Contract name -> [group, key] in foliage_species.json ({"kinds": {glb: {"wind": {stiffness, gust, amp, enabled, ...}, "tint": {...}}}}).
const SPECIES_KEYS := {"wind_stiff": ["wind", "stiffness"], "wind_gust": ["wind", "gust"], "wind_amp": ["wind", "amp"]}
## foliage_species.json "tint" keys -> the rule names FoliageBake.ground_tint reads.
const TINT_ALIASES := {"moisture_response": "moisture", "altitude_response": "altitude", "vigour_amp": "vigour"}


## A per-kind tuning value: species json, then the kind dictionary, then [param def]. A species whose wind is disabled has amp 0.
func _kind_value(kd: Dictionary, key: String, def: Variant) -> Variant:
	var sp: Variant = _species.get(String(kd["glb"]))
	if sp is Dictionary:
		var sd := sp as Dictionary
		if SPECIES_KEYS.has(key):
			var path: Array = SPECIES_KEYS[key]
			var w: Variant = sd.get(path[0])
			if w is Dictionary:
				var wd := w as Dictionary
				if key == "wind_amp" and not bool(wd.get("enabled", true)):
					return 0.0
				if wd.has(path[1]):
					return wd[path[1]]
		elif sd.has(key):
			return sd[key]
	return kd.get(key, def)


## True when [param sm]'s shader declares the material uniform [param uname] (listed by Shader.get_shader_uniform_list, includes followed).
func _declares(sm: ShaderMaterial, uname: String) -> bool:
	var sh := sm.shader
	if sh == null:
		return false
	var id := sh.get_instance_id()
	if not _decl_cache.has(id):
		var names: Dictionary = {}
		for u: Dictionary in sh.get_shader_uniform_list():
			names[String(u["name"])] = true
		_decl_cache[id] = names
	return (_decl_cache[id] as Dictionary).has(uname)


## Set a material uniform only when the shader declares it (a shader that predates the uniform must not spam errors).
func _set_if(sm: ShaderMaterial, uname: String, value: Variant) -> void:
	if _declares(sm, uname):
		sm.set_shader_parameter(uname, value)


## Flag-dependent material uniforms of every ShaderMaterial a kind draws with (tier overrides, mesh surfaces, impostor). With every flag
## at its default nothing is set, so today's materials are untouched. Materials are shared between kinds of one model: the first kind wins,
## except for the dither tiers below, which are per kind and tier.
func _finish_kind(kd: Dictionary, info: Dictionary) -> Dictionary:
	if cfg.custom_data == false and cfg.lod_fade != "dither" and cfg.wind == "legacy":
		return info
	var seen: Dictionary = {}
	var mats: Array[ShaderMaterial] = []
	for tier: Dictionary in info["tiers"]:
		_collect_material(tier["mat"], seen, mats)
		var mesh: Mesh = tier["mesh"]
		for si in mesh.get_surface_count():
			_collect_material(mesh.surface_get_material(si), seen, mats)
	if info["imp"] != null:
		_collect_material((info["imp"] as Dictionary)["mat"], seen, mats)
	for sm: ShaderMaterial in mats:
		_apply_flag_params(sm, kd, info)
	if cfg.lod_fade == "dither":
		# lod_in / lod_out are plain material uniforms (instance uniforms exhaust Compatibility's 4096-slot buffer at ~256 nodes, see
		# foliage-shader report), so each LOD tier of each kind draws with its own duplicate of the shared material (same Shader resource,
		# no extra program) carried as the MultiMesh's material_override. Tiers whose mesh has several surfaces or a stock material keep
		# the hard cut (a single override would merge their surfaces).
		for tier: Dictionary in info["tiers"]:
			var base := _dither_base(tier["mesh"], tier["mat"])
			if base != null:
				tier["mat"] = _tier_dither_material(base, kd, info, float(tier["begin"]), float(tier["end"]))
		if info["imp"] != null:
			var imp: Dictionary = info["imp"]
			var ib := imp["mat"] as ShaderMaterial
			if ib != null and _declares(ib, "lod_in") and _declares(ib, "lod_out"):
				imp["mat"] = _tier_dither_material(ib, kd, info, float(imp["begin"]), float(imp["end"]))
	return info


## The cfg-dependent uniforms of one material for kind [param kd] (only the ones its shader declares).
func _apply_flag_params(sm: ShaderMaterial, kd: Dictionary, info: Dictionary) -> void:
	var fade := float(kd["fade"])
	if cfg.custom_data:
		_set_if(sm, "use_custom", 1.0)
	if cfg.lod_fade == "dither":
		_set_if(sm, "lod_mode", 1)
	if cfg.wind != "legacy":
		_set_if(sm, "wind_mode", 1 if cfg.wind == "v2" else 2)
		_set_if(sm, "wind_h", float(info["height"]))
		_set_if(sm, "wind_stiff", float(_kind_value(kd, "wind_stiff", 0.5)))
		_set_if(sm, "wind_fade", _kind_value(kd, "wind_fade", Vector2(fade * 0.4, fade * 0.85)))
		_set_if(sm, "wind_gust_amt", float(_kind_value(kd, "wind_gust", 0.6)))


## Half-width of the transition zone at a tier boundary at [param d] metres: a function of the distance alone, so the two tiers that meet
## there agree on it (and it stays small near the camera).
func _fade_margin(d: float) -> float:
	return clampf(d * 0.1, 3.0, 20.0)


## The ShaderMaterial a tier would dither with: its override, or its only surface's material, when the shader declares lod_in / lod_out.
func _dither_base(mesh: Mesh, mat: Material) -> ShaderMaterial:
	var sm := mat as ShaderMaterial
	if sm == null and mesh != null and mesh.get_surface_count() == 1:
		sm = mesh.surface_get_material(0) as ShaderMaterial
	if sm != null and _declares(sm, "lod_in") and _declares(sm, "lod_out"):
		return sm
	return null


## Duplicate of [param base] for one tier spanning [param begin]..[param end] m: it fades IN over [begin - m, begin + m] (none for the first
## tier, begin == 0) and OUT over [end - m, end + m], m = [method _fade_margin]; the next tier's in-band equals this tier's out-band.
func _tier_dither_material(base: ShaderMaterial, kd: Dictionary, info: Dictionary, begin: float, end: float) -> ShaderMaterial:
	var key := "%d|%s|%.2f|%.2f" % [base.get_instance_id(), kd["glb"], begin, end]
	if _dither_cache.has(key):
		return _dither_cache[key]
	var m := base.duplicate() as ShaderMaterial
	var mb := _fade_margin(begin)
	var me := _fade_margin(end)
	_apply_flag_params(m, kd, info)
	m.set_shader_parameter("lod_in", Vector2(begin - mb, begin + mb) if begin > 0.0 else Vector2.ZERO)
	m.set_shader_parameter("lod_out", Vector2(end - me, end + me))
	_dither_cache[key] = m
	return m


func _collect_material(m: Material, seen: Dictionary, out: Array[ShaderMaterial]) -> void:
	var sm := m as ShaderMaterial
	if sm != null and not seen.has(sm.get_instance_id()):
		seen[sm.get_instance_id()] = true
		out.append(sm)


## Maximum wind displacement of a kind as a fraction of its height (tip travel of a swaying plant); 0 for rocks and cliffs, which never
## animate. Species json / the kind's "wind_amp" override. Must be >= the shader's real maximum or the conservative AABB is not.
func _wind_amp(kd: Dictionary) -> float:
	var def := 0.15 if (kd.has("tree") and not bool((kd["tree"] as Dictionary).get("still", false))) else 0.0
	return float(_kind_value(kd, "wind_amp", def))


## Load an optional script once; null when the file is absent.
func _optional_script(path: String) -> Script:
	if not ResourceLoader.exists(path):
		return null
	return load(path) as Script


var _bake_sampler: Variant = null       ## FoliageBake.CanopySampler, built on the first bake
var _bake_rules_cache: Dictionary = {}  ## kind index -> {"bake": rules for FoliageBake.bake, "tint": rules for ground_tint}
var _giants_cache: Dictionary = {}      ## sector key -> Array of Vector3(x, height m, z) of the emergent trees standing in it


## The foliage_bake.gd script with its canopy sampler built (once), or null when that file is absent.
func _bake_ready() -> Script:
	if _bake_script == null:
		_bake_script = _optional_script(FOLIAGE_BAKE_PATH)
		if _bake_script == null:
			_bake_script = false
	if not (_bake_script is Script):
		return null
	var s := _bake_script as Script
	if _bake_sampler == null:
		s.call("warm_up")
		var img: Image = null
		var rect := Vector4.ZERO
		var water := liquid_fn.get_object() as RebornWater if liquid_fn.is_valid() else null
		if water != null and water.info_texture() != null:
			img = water.info_texture().get_image()
			rect = water.info_rect()
		_bake_sampler = s.call("make_canopy_sampler", streamer, _gap_noise, img, rect)
	return s


## Sun access 0..1 at (x, z) from the build-time canopy model (1 = treefall gap, riverbank, clearing or the forest's edge; 0 = closed
## roof); 1.0 when foliage_bake.gd is absent. Drives the "sun" eco rule (grass only where the light reaches the floor).
func _sun_at(x: float, z: float) -> float:
	var s := _bake_ready()
	if s == null:
		return 1.0
	return float(s.call("canopy_sun", streamer, x, z, _bake_sampler))


## Build-time bake of one placed instance through foliage_bake.gd (does nothing when that file is absent): with cfg.custom_data it sets
## [code]it["bake"][/code] (Vector4: canopy sun access, ambient occlusion, wind phase, stiffness jitter), with cfg.tint == "ground" it
## multiplies [code]it["c"][/code] by the ground tint (plants only: rocks keep their own colour).
func _bake_item(it: Dictionary, ki: int, key: Vector2i) -> void:
	var s := _bake_ready()
	if s == null:
		return
	var kd: Dictionary = _kinds[ki]
	var pos := (it["t"] as Transform3D).origin
	var rules := _bake_rules(kd, ki)
	if cfg.custom_data:
		var giants: Array = _giants_in(key) if float(it["h"]) < 22.0 else []
		it["bake"] = s.call("bake", streamer, pos, float(it["h"]), rules["bake"], giants, _bake_sampler)
	if cfg.tint == "ground" and kd.has("tree"):
		it["c"] = s.call("ground_tint", streamer, pos.x, pos.z, it["c"], rules["tint"])


func _bake_rules(kd: Dictionary, ki: int) -> Dictionary:
	if _bake_rules_cache.has(ki):
		return _bake_rules_cache[ki]
	var tint_rules: Dictionary = {}
	var sp: Variant = _species.get(String(kd["glb"]))
	if sp is Dictionary and (sp as Dictionary).get("tint") is Dictionary:
		var t: Dictionary = (sp as Dictionary)["tint"]
		for k: String in t:
			tint_rules[TINT_ALIASES.get(k, k)] = t[k]
	var out := {"bake": {"seed": ki}, "tint": tint_rules}
	_bake_rules_cache[ki] = out
	return out


## Emergent trees (tree kinds at least 30 m tall) of one sector as Vector3(x, height, z): the crowding term of the ambient occlusion
## under them. Neighbouring sectors are not consulted (a tree just across a sector border does not shade this one).
func _giants_in(key: Vector2i) -> Array:
	if _giants_cache.has(key):
		return _giants_cache[key]
	var out: Array = []
	for gi in _kinds.size():
		var gk: Dictionary = _kinds[gi]
		if _meshes[gi] == null or not gk.has("tree") or gk.has("follow") or float((gk["size"] as Array)[0]) < 30.0:
			continue
		for g: Dictionary in _scatter_items(key, gi):
			var o := (g["t"] as Transform3D).origin
			out.append(Vector3(o.x, float(g["h"]), o.z))
	if _giants_cache.size() > 96:
		_giants_cache.clear()
	_giants_cache[key] = out
	return out


## cfg.exclude: load the settlement / route registry (foliage_exclusion.gd) and install it as [member exclude_fn], feathered: the planting
## weight rises from 0 at the footprint edge to 1 at [constant EXCLUDE_FEATHER_M] outside it, and a candidate is dropped when a stable hash of
## its position exceeds the weight (deterministic, consumes no rng), so a reserved site gets a soft clearing, not a hard-edged bare square.
func _install_exclusion() -> void:
	var s := _optional_script(FOLIAGE_EXCLUSION_PATH)
	if s == null:
		push_warning("scatter: exclusion requested but %s is missing" % FOLIAGE_EXCLUSION_PATH)
		return
	var ex: Variant = s.call("load_registry")
	if ex == null:
		return
	exclude_fn = func(_ki: int, x: float, z: float) -> bool:
		var w := float(ex.call("exclusion_weight", x, z, EXCLUDE_FEATHER_M))
		if w >= 1.0:
			return false
		return w <= 0.0 or float(hash(Vector2i(int(x * 4.0), int(z * 4.0))) & 0xFFFFF) / 1048575.0 > w


## True when a candidate at (x, z) must not carry kind [param ki] (settlement, path, riverbank): asks [member exclude_fn]. False while the
## hook is unset, so the scatter is unchanged until a caller (E9: foliage_exclusion.gd) installs one.
func _excluded(ki: int, x: float, z: float) -> bool:
	return exclude_fn.is_valid() and bool(exclude_fn.call(ki, x, z))


func _clump_noise(scale_m: float, ki: int) -> FastNoiseLite:
	var k := "%s,%d" % [scale_m, ki]
	if _noises.has(k):
		return _noises[k]
	var n := FastNoiseLite.new()
	n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	n.seed = seed_base + ki * 131
	n.frequency = 1.0 / scale_m
	n.fractal_octaves = 2
	_noises[k] = n
	return n


## Ecological weight 0..1 of a kind at (x, z): moisture ramp x clump noise; 0 inside a treefall gap for kinds that avoid them.
func _eco_weight(eco: Dictionary, ki: int, x: float, z: float, mask: Color) -> float:
	var w := 1.0
	if eco.has("moist"):
		var mo: Array = eco["moist"]
		w *= float(mo[2]) + (1.0 - float(mo[2])) * smoothstep(float(mo[0]), float(mo[1]), mask.g)
	if eco.has("cl"):
		var cl: Array = eco["cl"]
		var nv := _clump_noise(float(cl[0]), ki).get_noise_2d(x, z) * 0.5 + 0.5
		w *= float(cl[3]) + (1.0 - float(cl[3])) * smoothstep(float(cl[1]) - float(cl[2]), float(cl[1]) + float(cl[2]), nv)
	if eco.has("toe"):
		# scree: rock fall collects at the foot of a cliff, so weight by the steepest cliff within a stone's throw and not on the cliff itself
		var tt: Array = eco["toe"]
		var d := float(tt[0])
		var cm := 0.0
		for o: Vector2 in [Vector2(d, 0.0), Vector2(-d, 0.0), Vector2(0.0, d), Vector2(0.0, -d), Vector2(d, d) * 0.7, Vector2(-d, -d) * 0.7]:
			cm = maxf(cm, streamer.mask_at(x + o.x, z + o.y).a)
		w *= float(tt[1]) + (1.0 - float(tt[1])) * smoothstep(0.1, 0.7, cm) * (1.0 - mask.a)
	if eco.has("sun"):
		# sun [lo, hi, floor]: ramp on the baked canopy sun access. Grass uses it so it only grows on lit ground (riverbanks, clearings,
		# gaps and the forest edge), never as a meadow under the closed roof
		var su: Array = eco["sun"]
		w *= float(su[2]) + (1.0 - float(su[2])) * smoothstep(float(su[0]), float(su[1]), _sun_at(x, z))
		if w <= 0.0:
			return 0.0
	var gn := _gap_noise.get_noise_2d(x, z)
	if eco.get("gap", false) and gn > GAP_T:
		return 0.0
	if eco.has("gapx"):
		w *= lerpf(1.0, float(eco["gapx"]), smoothstep(GAP_T - 0.18, GAP_T, gn))
	return w


func _make_quad() -> ArrayMesh:
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-0.5, 0, 0), Vector3(0.5, 0, 0), Vector3(0.5, 1, 0), Vector3(-0.5, 1, 0)])
	arrays[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.BACK, Vector3.BACK, Vector3.BACK, Vector3.BACK])
	arrays[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2, 0, 2, 3])
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	m.custom_aabb = AABB(Vector3(-100, 0, -100), Vector3(200, 200, 200))
	return m


func _load_mesh(glb: String) -> Mesh:
	var ps := load("res://reborn/props/%s.glb" % glb) as PackedScene
	if ps == null:
		return null
	var root := ps.instantiate()
	var mi := _first_mesh(root)
	var mesh: Mesh = mi.mesh if mi != null else null
	root.free()
	return mesh


func _load_kind(kd: Dictionary) -> Variant:
	var glb: String = kd["glb"]
	if not only_prefixes.is_empty():
		var ok := false
		for pf in only_prefixes:
			if pf.begins_with("!"):
				ok = ok or not glb.begins_with(pf.substr(1))
			elif glb.begins_with(pf):
				ok = true
		if not ok:
			return null
	var m0 := _load_mesh(glb)
	if m0 == null:
		push_warning("scatter: missing prop " + glb)
		return null
	var bb := m0.get_aabb()
	var longest := maxf(bb.size.x, maxf(bb.size.y, bb.size.z))
	var mat: Material = null
	var is_tree := kd.has("tree")
	if is_tree:
		mat = null
	elif kd.has("mat"):
		var spec: Dictionary = (kd["mat"] as Dictionary).duplicate()
		if spec.has("crown_frac"):
			spec["crown"] = bb.size.y * float(spec["crown_frac"])
		mat = _prop_material(spec)
	elif m0.get_surface_count() > 0:
		mat = m0.surface_get_material(0)
		# one override paints every surface with surface 0's material, which turned a shrub's needle/leaf surface into bark: a mesh
		# whose surfaces carry different materials keeps them (the override stays null)
		for si in range(1, m0.get_surface_count()):
			if m0.surface_get_material(si) != mat:
				mat = null
				break
	var fade: float = kd["fade"]
	var meshes: Array = [m0]
	for lvl in [1, 2]:
		var ml := _load_mesh("%s__%d" % [glb, lvl])
		if ml != null:
			meshes.append(ml)
	# distance each tier stops: LOD0 20 %, LOD1 50 %, the last one at the fade distance
	var cuts: Array = kd.get("cuts", [0.2, 0.5])
	if is_tree:
		var ts: Dictionary = kd["tree"]
		if ts.has("tex"):
			# a processed model (tools/reborn/props/process_tree.py): one surface already in the merged-plant layout, its own
			# bark texture and leaf atlas, crown from the model's json
			var pm := _model_plant_material(ts)
			for mm: Mesh in meshes:
				for si in mm.get_surface_count():
					mm.surface_set_material(si, pm)
			is_tree = false
	if is_tree:
		var ts: Dictionary = kd["tree"]
		var bark_m := _bark_material(String(ts.get("bark", "smooth")), bool(ts.get("log", false)))
		var leaf_m := _leaf_material(String(ts["leaf"]), Vector3(0.0, float(ts["cy"]), 0.0), float(ts["r"]), ts.get("ltint", []), bool(ts.get("still", false)), float(ts.get("scissor", -1.0)), bool(ts.get("natural", false)))
		for mm: Mesh in meshes:
			# by the glTF material name, not the index: a far LOD that dropped every stem has only its leaf surface
			for si in mm.get_surface_count():
				var sm0 := mm.surface_get_material(si)
				var nm := sm0.resource_name if sm0 != null else ""
				mm.surface_set_material(si, leaf_m if nm.begins_with("leaf") or (nm == "" and si == 1) else bark_m)
		if merge_plants:
			var plant_m := _plant_material(bark_m, leaf_m)
			for i in meshes.size():
				meshes[i] = _merge_plant(meshes[i], leaf_m, plant_m)
	var tiers: Array = []
	for i in meshes.size():
		var e := fade if i == meshes.size() - 1 else fade * float(cuts[i])
		tiers.append({"mesh": meshes[i], "mat": mat, "begin": 0.0 if i == 0 else float(tiers[i - 1]["end"]), "end": e})
	var imp: Variant = null
	if kd.has("imp"):
		var ik: Dictionary = kd["imp"]
		var im := ShaderMaterial.new()
		if ik.has("atlas"):
			im = _atlas_impostor_material(String(ik["atlas"]), fade * 0.92, ik)
			if kd.has("tree") and (kd["tree"] as Dictionary).has("roof"):
				im.set_shader_parameter("roof_ramp", (kd["tree"] as Dictionary)["roof"])
			imp = {"mat": im, "begin": fade, "end": float(ik["end"]), "wf": 1.0, "atlas": true}
			return _finish_kind(kd, {"tiers": tiers, "longest": maxf(longest, 0.001), "base_y": bb.position.y, "height": bb.size.y, "depth": bb.size.z, "imp": imp})
		im.shader = IMPOSTOR_SHADER
		im.set_shader_parameter("shape", int(ik["shape"]))
		im.set_shader_parameter("near_cut", fade * 0.92)
		im.set_shader_parameter("crown_start", float(ik.get("start", 0.45)))
		im.set_shader_parameter("crown_col", ik["col"])
		im.set_shader_parameter("trunk_col", ik.get("trunk", Color(0.24, 0.17, 0.12)))
		imp = {"mat": im, "begin": fade, "end": float(ik["end"]), "wf": float(ik["wf"])}
	return _finish_kind(kd, {"tiers": tiers, "longest": maxf(longest, 0.001), "base_y": bb.position.y, "height": bb.size.y, "depth": bb.size.z, "imp": imp})


var _bark_cache: Dictionary = {}
var _leaf_cache: Dictionary = {}


## Shared bark material per bark kind; [param log] gives a fallen-log variant (no damp-foot darkening, moss over the top).
func _bark_material(kind: String, log: bool = false) -> ShaderMaterial:
	var key := kind + ("|log" if log else "")
	if _bark_cache.has(key):
		return _bark_cache[key]
	var info: Array = BARKS[kind]
	var m := ShaderMaterial.new()
	m.shader = BARK_SHADER
	m.set_shader_parameter("tex_albedo", load("res://reborn/textures/%s.jpg" % info[0]))
	m.set_shader_parameter("tex_normal", load("res://reborn/textures/%s_n.jpg" % info[0]))
	m.set_shader_parameter("tint", info[1])
	if log:
		m.set_shader_parameter("foot_dark", 0.0)
		m.set_shader_parameter("moss_height", 2.5)
	_bark_cache[key] = m
	return m


## Shared leaf-card material per atlas and crown shape. [param ltint] (two colours) overrides the leaf tint pair, e.g. brown
## for litter; [param still] turns off wind sway and backlight for pieces lying on the floor.
func _leaf_material(kind: String, crown_c: Vector3, crown_r: float, ltint: Array = [], still: bool = false, scissor: float = -1.0, natural: bool = false) -> ShaderMaterial:
	var key := "%s,%s,%s,%s,%s,%s,%s" % [kind, crown_c, crown_r, ltint, still, scissor, natural]
	if _leaf_cache.has(key):
		return _leaf_cache[key]
	var m := ShaderMaterial.new()
	m.shader = LEAF_SHADER
	m.set_shader_parameter("tex_leaf", load("res://reborn/textures/foliage_%s.png" % kind))
	m.set_shader_parameter("crown_c", crown_c)
	m.set_shader_parameter("crown_r", crown_r)
	if scissor >= 0.0:
		m.set_shader_parameter("scissor", scissor)       # thin blades (grass) need a lower alpha cut than leaf cards or they thin out in the mips
	if ltint.size() == 2:
		m.set_shader_parameter("tint", ltint[0])
		m.set_shader_parameter("tint_alt", ltint[1])
	if still:
		m.set_shader_parameter("sway", 0.0)
		m.set_shader_parameter("backlight", 0.1)
		m.set_shader_parameter("dry", 1.0)
		m.set_shader_parameter("ground", 1.0)
	elif natural:
		m.set_shader_parameter("sway", 0.0)              # a rigid object that keeps its own colours (fungi): not re-coloured as litter, not swaying
		m.set_shader_parameter("backlight", 0.12)
	_leaf_cache[key] = m
	return m


var _plant_cache: Dictionary = {}
const PLANT_BARK_PARAMS := {"tex_albedo": "tex_albedo", "tex_normal": "tex_normal", "tint": "b_tint", "moss": "moss", "moss_height": "moss_height", "normal_strength": "normal_strength", "foot_dark": "foot_dark", "sway": "b_sway"}
const PLANT_LEAF_PARAMS := ["tex_leaf", "tint", "tint_alt", "crown_c", "crown_r", "round_normal", "scissor", "sway", "backlight", "dry", "ground"]


## One-draw plant material (reborn_plant.gdshader) carrying the parameters of a bark material and a leaf material.
func _plant_material(bark_m: ShaderMaterial, leaf_m: ShaderMaterial) -> ShaderMaterial:
	var key := "%d|%d" % [bark_m.get_instance_id(), leaf_m.get_instance_id()]
	if _plant_cache.has(key):
		return _plant_cache[key]
	var m := ShaderMaterial.new()
	m.shader = PLANT_SHADER
	for src: String in PLANT_BARK_PARAMS:
		var v: Variant = bark_m.get_shader_parameter(src)
		if v != null:
			m.set_shader_parameter(PLANT_BARK_PARAMS[src], v)
	for p: String in PLANT_LEAF_PARAMS:
		var v: Variant = leaf_m.get_shader_parameter(p)
		if v != null:
			m.set_shader_parameter(p, v)
	_plant_cache[key] = m
	return m


## Plant material for a processed model kind: tree spec {"tex": name, ...} reads res://reborn/props/<name>_bark.jpg,
## <name>_bark_n.jpg (else the furrow scan's normal map), <name>_leaf.png and the crown from <name>.json.
func _model_plant_material(ts: Dictionary) -> ShaderMaterial:
	var nm := String(ts["tex"])
	var ckey := nm + "|" + str(ts.get("roof", ""))
	if _plant_cache.has(ckey):
		return _plant_cache[ckey]
	var base := "res://reborn/props/" + nm
	var info: Dictionary = {}
	if FileAccess.file_exists(base + ".json"):
		info = JSON.parse_string(FileAccess.get_file_as_string(base + ".json"))
	var m := ShaderMaterial.new()
	m.shader = PLANT_SHADER
	m.set_shader_parameter("tex_albedo", load(base + "_bark.jpg"))
	m.set_shader_parameter("tex_normal", load(base + "_bark_n.jpg") if ResourceLoader.exists(base + "_bark_n.jpg") else load("res://reborn/textures/bark_furrow_n.jpg"))
	m.set_shader_parameter("b_tint", ts.get("btint", Color(0.92, 0.9, 0.86)))
	m.set_shader_parameter("tex_leaf", load(base + "_leaf.png"))
	m.set_shader_parameter("tint", ts.get("ltint", Color(0.95, 1.0, 0.92)))
	m.set_shader_parameter("tint_alt", ts.get("ltint_alt", Color(1.0, 0.98, 0.85)))
	var cc: Array = info.get("crown_c", [0.0, 20.0, 0.0])
	m.set_shader_parameter("crown_c", Vector3(float(cc[0]), float(cc[1]), float(cc[2])))
	m.set_shader_parameter("crown_r", float(info.get("crown_r", 10.0)))
	m.set_shader_parameter("round_normal", float(ts.get("round", 0.6)))
	m.set_shader_parameter("scissor", float(ts.get("scissor", 0.42)))
	m.set_shader_parameter("sway", float(ts.get("sway", 0.6)))
	m.set_shader_parameter("b_sway", 0.15)
	m.set_shader_parameter("moss_height", float(ts.get("moss_h", 3.0)))
	if ts.has("roof"):
		m.set_shader_parameter("roof_ramp", ts["roof"])
	_plant_cache[ckey] = m
	return m


## Atlas impostor (reborn_impostor_atlas.gdshader) baked by tools/reborn/props/bake_impostor.py from the processed LOD0:
## res://reborn/props/<name>_imp_albedo.png, _imp_normal.png and _imp.json (cell layout, bounding sphere).
func _atlas_impostor_material(nm: String, near_cut: float, ik: Dictionary) -> ShaderMaterial:
	var base := "res://reborn/props/" + nm + "_imp"
	if cfg.imp_views == 4:
		# 4 azimuths x 1 ring (technical artist: <name>_imp4_albedo.png / _normal.png / .json, cols=4, rows=1); today's atlas when absent
		var b4 := base + "4"
		if FileAccess.file_exists(b4 + ".json") and ResourceLoader.exists(b4 + "_albedo.png") and ResourceLoader.exists(b4 + "_normal.png"):
			base = b4
		else:
			push_warning("scatter: imp_views=4 but %s_albedo/_normal/.json are missing; using the 24-view atlas" % b4)
	var info: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(base + ".json"))
	var el: Array = info["elevations_deg"]
	var m := ShaderMaterial.new()
	m.shader = IMPOSTOR_ATLAS_SHADER
	m.set_shader_parameter("tex_albedo", load(base + "_albedo.png"))
	m.set_shader_parameter("tex_normal", load(base + "_normal.png"))
	m.set_shader_parameter("cols", float(info["cols"]))
	m.set_shader_parameter("rows", float(info["rows"]))
	m.set_shader_parameter("elev_deg", Vector3(float(el[0]), float(el[mini(1, el.size() - 1)]), float(el[mini(2, el.size() - 1)])))
	m.set_shader_parameter("sphere_d", float(info["sphere_d_m"]))
	m.set_shader_parameter("centre_y", float(info["centre_y_m"]))
	m.set_shader_parameter("near_cut", near_cut)
	m.set_shader_parameter("tint", ik.get("tint", Color(1, 1, 1)))
	return m


## Merge a plant mesh's bark and leaf surfaces into ONE surface drawn with [param plant_m] (one draw call instead of two per
## MultiMesh cell). The vertex colour's blue channel records which source surface a vertex came from (1 leaf, 0 bark); the
## bark and leaf shaders never read it. A mesh with a single surface is returned unchanged (keeps its own material).
func _merge_plant(mesh: Mesh, leaf_m: Material, plant_m: Material) -> Mesh:
	if mesh == null or mesh.get_surface_count() < 2:
		return mesh
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for si in mesh.get_surface_count():
		var arr := mesh.surface_get_arrays(si)
		var n := (arr[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
		var flag := 1.0 if mesh.surface_get_material(si) == leaf_m else 0.0
		var cols: PackedColorArray = arr[Mesh.ARRAY_COLOR] if arr[Mesh.ARRAY_COLOR] != null else PackedColorArray()
		if cols.size() != n:
			cols.resize(n)
			cols.fill(Color(1, 1, 1, 0))
		for i in n:
			cols[i].b = flag
		arr[Mesh.ARRAY_COLOR] = cols
		var tmp := ArrayMesh.new()
		tmp.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		st.append_from(tmp, 0, Transform3D.IDENTITY)
	# the imported GLBs carry Godot's automatic LOD index buffers; rebuild them for the merged surface
	var im := ImporterMesh.new()
	im.add_surface(Mesh.PRIMITIVE_TRIANGLES, st.commit_to_arrays(), [], {}, plant_m)
	im.generate_lods(60.0, 25.0, [])
	var out := im.get_mesh()
	out.resource_name = mesh.resource_path.get_file() if mesh.resource_path != "" else mesh.resource_name
	return out


func _prop_material(spec: Dictionary) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = PROP_SHADER
	m.set_shader_parameter("tex_albedo", _scan_albedo)
	m.set_shader_parameter("tex_normal", _scan_normal)
	m.set_shader_parameter("rock_layer", float(spec["layer"]))
	m.set_shader_parameter("tile_m", float(spec["tile"]))
	m.set_shader_parameter("tint", spec["tint"])
	m.set_shader_parameter("tint_mix", float(spec["mix"]))
	m.set_shader_parameter("sway", float(spec.get("sway", 0.0)))
	m.set_shader_parameter("leaf_tint", spec.get("leaf", Color(0.16, 0.34, 0.09)))
	m.set_shader_parameter("crown_y", float(spec.get("crown", -1.0)))
	m.set_shader_parameter("po_strata", float(spec.get("strata", 0.0)))
	return m


func _first_mesh(n: Node) -> MeshInstance3D:
	if n is MeshInstance3D and (n as MeshInstance3D).mesh != null:
		return n as MeshInstance3D
	for c in n.get_children():
		var r := _first_mesh(c)
		if r:
			return r
	return null


func _id(key: Vector2i, ki: int) -> String:
	return "%d,%d,%d" % [key.x, key.y, ki]


## Furthest distance a kind can be seen: its last mesh tier, or its impostor.
func _reach_of(ki: int) -> float:
	var kd: Dictionary = _kinds[ki]
	return float((kd["imp"] as Dictionary)["end"]) if kd.has("imp") else float(kd["fade"])


## Chunk edge for a kind: small for near clutter so a cut-off distance is accurate, larger for far landmarks.
func _chunk_of(ki: int) -> float:
	var fade: float = _kinds[ki]["fade"]
	if fade <= 300.0:
		return 64.0
	if fade <= 700.0:
		return 128.0
	return 256.0


## Which (sector, kind) pairs should exist for the current focus: a kind only lives within its own reach.
func _refresh() -> void:
	if streamer == null or not enabled:
		return
	var sm := streamer.sector_m
	var f := streamer.focus
	var want: Dictionary = {}
	var jobs: Array = []
	var c := streamer._key_at(f.x, f.z)
	for ki in _kinds.size():
		if _meshes[ki] == null:
			continue
		var reach: float = _reach_of(ki) + sm * 0.75
		var r_sec := int(ceil(reach / sm))
		for dz in range(-r_sec, r_sec + 1):
			for dx in range(-r_sec, r_sec + 1):
				var key := Vector2i(c.x + dx, c.y + dz)
				if key.x < 0 or key.y < 0 or key.x >= streamer.grid.x or key.y >= streamer.grid.y:
					continue
				if not streamer._resident.has(key):
					continue
				var ctr := streamer._center(key)
				var d := Vector2(ctr.x - f.x, ctr.z - f.z).length()
				if d > reach:
					continue
				var id := _id(key, ki)
				want[id] = true
				if not _live.has(id):
					jobs.append([d, key, ki])
	# free what fell out of range, with a margin so a kind does not flicker at its edge
	for id in _live.keys():
		if want.has(id):
			continue
		var p: PackedStringArray = (id as String).split(",")
		var key2 := Vector2i(int(p[0]), int(p[1]))
		var ki2 := int(p[2])
		var ctr2 := streamer._center(key2)
		var d2 := Vector2(ctr2.x - f.x, ctr2.z - f.z).length()
		if d2 > _reach_of(ki2) + sm * 0.75 + 120.0 or not streamer._resident.has(key2):
			_free_id(id)
	jobs.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	_queue.clear()
	for j: Array in jobs:
		_queue.append([j[1], j[2]])


func _free_id(id: String) -> void:
	var node: Variant = _live.get(id)
	if node != null and is_instance_valid(node):
		var n3 := node as Node3D
		_instances -= int(n3.get_meta("count", 0))
		_chunks -= n3.get_child_count()
		_draw_estimate -= int(n3.get_meta("draws", 0))
		_buffer_bytes -= int(n3.get_meta("bytes", 0))
		n3.queue_free()
	_live.erase(id)


func _process(delta: float) -> void:
	if cfg.wind == "v2":
		_advance_wind(delta)
	if not _canopy_done and streamer != null and streamer.is_node_ready():
		publish_canopy()
		_canopy_done = true
	_clock += delta
	if _clock > 0.6:
		_clock = 0.0
		_refresh()
	_step()


func _step() -> void:
	if _queue.is_empty() or streamer == null:
		return
	var job: Array = _queue.pop_front()
	var key: Vector2i = job[0]
	var ki: int = job[1]
	var id := _id(key, ki)
	if _live.has(id) or not streamer._resident.has(key):
		return
	_live[id] = _build(key, ki)


## Local transform of one instance: upright with yaw, or (face kinds) lying on the slope with its front along the surface normal.
func _place(kd: Dictionary, m: Dictionary, n: Vector3, pos: Vector3, rng: RandomNumberGenerator, s: float) -> Transform3D:
	var squash := rng.randf_range(0.85, 1.2)
	var jx := rng.randf_range(0.9, 1.1)
	var jz := rng.randf_range(0.9, 1.1)
	if kd.get("face", false):
		var zax := n
		var yax := (Vector3.UP - n * n.dot(Vector3.UP))
		if yax.length() < 0.05:
			yax = Vector3.FORWARD
		yax = yax.normalized()
		var xax := yax.cross(zax).normalized()
		var b := Basis(xax, yax, zax)
		b = b * Basis(Vector3.BACK, rng.randf_range(-0.35, 0.35))
		b = b.scaled_local(Vector3(s * jx, s * squash, s * jz))
		var back := float(kd.get("back", 0.5)) * float(m["depth"]) * s
		var drop := float(kd["sink"]) * float(m["height"]) * s
		return Transform3D(b, pos - n * back - yax * drop)
	var yaw := rng.randf() * TAU
	var up := Vector3.UP.lerp(n, float(kd["align"])).normalized()
	var basis := Basis(Quaternion(Vector3.UP, up)) * Basis(Vector3.UP, yaw)
	basis = basis.scaled(Vector3(s * jx, s * squash, s * jz))
	return Transform3D(basis, pos - Vector3(0, float(kd["sink"]) * float(m["height"]) * s, 0))


## The instances one (sector, kind) scatters: {t: Transform3D, c: Color, h: height m, iw: impostor width m}. Deterministic: the
## rng is seeded from the sector and the kind, so a "follow" kind can ask where another kind's trees stand.
func _scatter_items(key: Vector2i, ki: int) -> Array:
	var kd: Dictionary = _kinds[ki]
	var m: Dictionary = _meshes[ki]
	var sm := streamer.sector_m
	var x0 := streamer.origin.x + key.x * sm
	var z0 := streamer.origin.y + key.y * sm
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(Vector3i(key.x, key.y, ki)) ^ seed_base
	var want := float(kd["dens"]) * (sm * sm / 1000.0) * quality
	var eco: Dictionary = kd.get("eco", {})
	var tries := int(want * (10.0 if not eco.is_empty() else 3.0)) + 4
	var sep2 := float(eco.get("sep", 0.0))
	sep2 *= sep2
	var taken: Array[Vector2] = []
	var wts: Array = kd["w"]
	var slo: Array = kd["slope"]
	var alt: Array = kd["alt"]
	var sz: Array = kd["size"]
	var items: Array = []                 ## placed instances: {t: Transform3D, c: Color, h: tree height m, iw: impostor width m}
	var placed := 0
	for i in tries:
		if placed >= int(want) + (1 if rng.randf() < fmod(want, 1.0) else 0):
			break
		var x := x0 + rng.randf() * sm
		var z := z0 + rng.randf() * sm
		var h := streamer.height_at(x, z)
		if is_nan(h) or h < float(alt[0]) or h > float(alt[1]):
			continue
		if liquid_fn.is_valid():
			var lq: Vector2 = liquid_fn.call(Vector3(x, h, z))
			if int(lq.x) != 3 and h < lq.y + 0.6:
				continue
		if exclude_fn.is_valid() and _excluded(ki, x, z):
			continue
		var n := streamer.normal_at(x, z)
		var slope := rad_to_deg(acos(clampf(n.y, -1.0, 1.0)))
		if slope < float(slo[0]) or slope > float(slo[1]):
			continue
		var reg := streamer.region_at(x, z)
		var p := 0.0
		for r in 6:
			p += reg[r] * float(wts[r])
		if not eco.is_empty():
			p *= _eco_weight(eco, ki, x, z, streamer.mask_at(x, z))
		if rng.randf() > p:
			continue
		if sep2 > 0.0:
			var crowded := false
			for q: Vector2 in taken:
				if q.distance_squared_to(Vector2(x, z)) < sep2:
					crowded = true
					break
			if crowded:
				continue
			taken.append(Vector2(x, z))
		var size := lerpf(float(sz[0]), float(sz[1]), pow(rng.randf(), 1.6))
		var s := size / float(m["longest"])
		var t := _place(kd, m, n, Vector3(x, h, z), rng, s)
		var tint: Color = kd["tint"]
		var v := rng.randf_range(0.85, 1.12)
		var iw := 0.0
		if m["imp"] != null:
			iw = float(m["height"]) * s * float((m["imp"] as Dictionary)["wf"])
		items.append({"t": t, "c": Color(tint.r * v, tint.g * v, tint.b * v, 1.0), "h": float(m["height"]) * s, "iw": iw})
		placed += 1
	return items


## A "follow" kind (root mats) stands where its parent kinds' trees stand in this sector, sized from each tree's height.
func _follow_items(key: Vector2i, ki: int) -> Array:
	var kd: Dictionary = _kinds[ki]
	var m: Dictionary = _meshes[ki]
	var fl: Dictionary = kd["follow"]
	var fs: Array = fl["size"]
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(Vector3i(key.x, key.y, ki)) ^ seed_base
	var out: Array = []
	for glb: String in fl["kinds"]:
		var pki := _kind_index(glb)
		if pki < 0 or _meshes[pki] == null:
			continue
		for it: Dictionary in _scatter_items(key, pki):
			if rng.randf() > float(fl.get("chance", 1.0)):
				continue
			var o: Vector3 = (it["t"] as Transform3D).origin
			var h := streamer.height_at(o.x, o.z)
			if is_nan(h):
				continue
			var s := float(it["h"]) * lerpf(float(fs[0]), float(fs[1]), rng.randf()) / float(m["longest"])
			var t := _place(kd, m, streamer.normal_at(o.x, o.z), Vector3(o.x, h, o.z), rng, s)
			out.append({"t": t, "c": kd["tint"], "h": float(m["height"]) * s, "iw": 0.0})
	return out


func _kind_index(glb: String) -> int:
	for i in _kinds.size():
		if String(_kinds[i]["glb"]) == glb:
			return i
	return -1


## Scatter one (sector, kind) and build its MultiMesh cells; records the build time in [method stats].
func _build(key: Vector2i, ki: int) -> Node3D:
	var t0 := Time.get_ticks_usec()
	var root := _build_cells(key, ki)
	var us := Time.get_ticks_usec() - t0
	_stats["builds"] = int(_stats["builds"]) + 1
	_stats["build_usec_total"] = int(_stats["build_usec_total"]) + us
	if us > int(_stats["build_usec_max"]):
		_stats["build_usec_max"] = us
	return root


func _build_cells(key: Vector2i, ki: int) -> Node3D:
	var kd: Dictionary = _kinds[ki]
	var m: Dictionary = _meshes[ki]
	var sm := streamer.sector_m
	var x0 := streamer.origin.x + key.x * sm
	var z0 := streamer.origin.y + key.y * sm
	var items: Array = _follow_items(key, ki) if kd.has("follow") else _scatter_items(key, ki)
	var placed := items.size()
	for p: Dictionary in _setpieces.get(String(kd["glb"]), []):
		var px := float(p["x"])
		var pz := float(p["z"])
		if px < x0 or px >= x0 + sm or pz < z0 or pz >= z0 + sm:
			continue
		var ph := streamer.height_at(px, pz)
		if is_nan(ph):
			continue
		var ps := 1.0 if kd.has("unit") else float(p["size"]) / float(m["longest"])
		var psy := float(p.get("sy", 1.0))
		var pb := Basis(Vector3.UP, deg_to_rad(float(p["yaw_deg"]))) * Basis(Vector3.BACK, deg_to_rad(float(p.get("roll_deg", 0.0))))
		pb = pb.scaled_local(Vector3(ps * float(p.get("sx", 1.0)), ps * psy, ps))
		var pt := Transform3D(pb, Vector3(px, ph - float(kd["sink"]) * float(m["height"]) * ps * psy - float(p.get("sink_m", 0.0)), pz))
		var piw := 0.0
		if m["imp"] != null:
			piw = float(m["height"]) * ps * float((m["imp"] as Dictionary)["wf"])
		items.append({"t": pt, "c": kd["tint"], "h": float(m["height"]) * ps * psy, "iw": piw})
		placed += 1
		if kd.has("collide") and not (m["tiers"] as Array).is_empty():
			_add_collider(m, pt)
	if items.is_empty():
		return null
	if cfg.custom_data or cfg.tint == "ground":
		for it: Dictionary in items:
			_bake_item(it, ki, key)
	var ctx: Dictionary = {"aabb": {}, "draws": 0, "bytes": 0, "kaabb": _kind_aabb(m) if cfg.aabb == "conservative" else AABB(), "amp": _wind_amp(kd)}
	var root := Node3D.new()
	root.set_meta("count", placed)
	for b: Node in _pending_bodies:
		root.add_child(b)
	_pending_bodies.clear()
	# Each LOD tier is bucketed on its own grid, sized to that tier's reach, so a chunk is never drawn at a detail level its far
	# instances do not deserve (a 256 m chunk drawn at full detail because one tree stands near the camera was 1.3 M triangles).
	for tier: Dictionary in m["tiers"]:
		_add_tier_chunks(root, items, x0, z0, sm, tier["mesh"], tier["mat"], float(tier["begin"]), float(tier["end"]), false, ctx)
	if m["imp"] != null:
		var imp: Dictionary = m["imp"]
		_add_tier_chunks(root, items, x0, z0, sm, _imp_quad, imp["mat"], float(imp["begin"]), float(imp["end"]), not imp.get("atlas", false), ctx)
	root.set_meta("draws", ctx["draws"])
	root.set_meta("bytes", ctx["bytes"])
	add_child(root)
	_instances += placed
	_chunks += root.get_child_count()
	return root


## Grid cell (metres) for a tier that is visible out to [param end_m]: the largest of 32/64/128/256 not over 0.6 x its reach.
func _grid_for(end_m: float) -> float:
	var g := 32.0
	for c in [64.0, 128.0, 256.0]:
		if float(c) <= end_m * 0.6:
			g = float(c)
	return g


## Union of every LOD tier mesh's AABB of a kind (cached in the kind's mesh record): what any tier of an instance can occupy.
func _kind_aabb(m: Dictionary) -> AABB:
	if m.has("aabb_all"):
		return m["aabb_all"]
	var u := AABB()
	var first := true
	for tier: Dictionary in m["tiers"]:
		var b := (tier["mesh"] as Mesh).get_aabb()
		u = b if first else u.merge(b)
		first = false
	m["aabb_all"] = u
	return u


## Conservative cell AABB (cfg.aabb == "conservative"), relative to the cell origin [param org]: every instance's union-of-LODs box
## transformed by its basis and origin, the impostor quad's extents, each grown by the maximum wind displacement (ctx["amp"] x the
## instance height, x/z full and y half). Horizontally symmetric about the origin because Godot measures visibility ranges to the
## centre of the custom AABB (probed, 4.7.2): an off-centre box would shift where the tiers switch.
func _conservative_aabb(list: Array, org: Vector3, ka: AABB, amp: float) -> AABB:
	var lo := Vector3(1e9, 1e9, 1e9)
	var hi := Vector3(-1e9, -1e9, -1e9)
	for it: Dictionary in list:
		var t: Transform3D = it["t"]
		var b := t * ka
		var h := float(it["h"])
		var d := amp * h
		var mn := b.position - Vector3(d, d * 0.5, d)
		var mx := b.end + Vector3(d, d * 0.5, d)
		var iw := float(it["iw"])
		if iw > 0.0:
			mn = mn.min(t.origin - Vector3(iw * 0.5, 0.0, iw * 0.5))
			mx = mx.max(t.origin + Vector3(iw * 0.5, h, iw * 0.5))
		lo = lo.min(mn)
		hi = hi.max(mx)
	lo -= org
	hi -= org
	var hx := maxf(absf(lo.x), absf(hi.x))
	var hz := maxf(absf(lo.z), absf(hi.z))
	return AABB(Vector3(-hx, lo.y, -hz), Vector3(hx * 2.0, hi.y - lo.y, hz * 2.0))


## CUSTOM channels of an instance: its baked Vector4 (sun access, ambient occlusion, wind phase, stiffness jitter) or, when nothing
## baked it, (1, 1, phase from the position hash, 0.5), the values the shaders assume when custom data is off.
func _custom_of(it: Dictionary) -> Vector4:
	var b: Variant = it.get("bake")
	if b is Vector4:
		return b
	var o := (it["t"] as Transform3D).origin
	var ph := float(hash(Vector3i(int(o.x * 4.0), int(o.y * 4.0), int(o.z * 4.0))) & 0xFFFFF) / 1048575.0
	return Vector4(1.0, 1.0, ph, 0.5)


## Bucket the instances of one (sector, kind) on a grid sized to this tier (or cfg.cell_m) and add one MultiMesh per occupied cell.
## [param ctx] is the build context of [method _build_cells] (shared AABBs, draw and byte counters); null is accepted.
func _add_tier_chunks(root: Node3D, items: Array, x0: float, z0: float, sm: float, mesh: Mesh, mat: Material, begin: float, end_m: float, impostor: bool, ctx: Variant) -> void:
	var chunk := float(cfg.cell_m) if cfg.cell_m > 0 else _grid_for(end_m)
	var per := maxi(1, int(round(sm / chunk)))
	var stride := FLOATS_CUSTOM if cfg.custom_data else FLOATS_PLAIN
	var conservative := cfg.aabb == "conservative" and ctx is Dictionary
	var cells: Dictionary = {}
	for it: Dictionary in items:
		var o: Vector3 = (it["t"] as Transform3D).origin
		var ci := clampi(int((o.x - x0) / chunk), 0, per - 1) + clampi(int((o.z - z0) / chunk), 0, per - 1) * per
		if not cells.has(ci):
			cells[ci] = []
		(cells[ci] as Array).append(it)
	var margin := maxf(10.0, chunk * 0.35)
	for ci: int in cells:
		var list: Array = cells[ci]
		var org := Vector3(x0 + (ci % per + 0.5) * chunk, 0.0, z0 + (ci / per + 0.5) * chunk)
		var lo := 1e9
		var hi := -1e9
		var buf := PackedFloat32Array()
		buf.resize(list.size() * stride)
		for i in list.size():
			var it: Dictionary = list[i]
			var t: Transform3D = it["t"]
			lo = minf(lo, t.origin.y)
			hi = maxf(hi, t.origin.y + float(it["h"]) * 1.3)
			var cd: Variant = _custom_of(it) if stride == FLOATS_CUSTOM else null
			if impostor:
				var ft := Transform3D(Basis.from_scale(Vector3(float(it["iw"]), float(it["h"]), 1.0)), t.origin - org)
				_write(buf, i * stride, ft, it["c"], cd)
			else:
				_write(buf, i * stride, Transform3D(t.basis, t.origin - org), it["c"], cd)
		var aabb := AABB(Vector3(-chunk * 0.5 - 40.0, lo - 10.0, -chunk * 0.5 - 40.0), Vector3(chunk + 80.0, hi - lo + 20.0, chunk + 80.0))
		if ctx is Dictionary:
			(_stats as Dictionary)["aabb_vol_legacy"] = float(_stats["aabb_vol_legacy"]) + aabb.get_volume()
		if conservative:
			# one box per cell, computed once and shared by every tier that buckets on the same cell
			var cx := ctx as Dictionary
			var ak := "%d,%d" % [int(chunk), ci]
			if not (cx["aabb"] as Dictionary).has(ak):
				(cx["aabb"] as Dictionary)[ak] = _conservative_aabb(list, org, cx["kaabb"], float(cx["amp"]))
			aabb = (cx["aabb"] as Dictionary)[ak]
			_stats["aabb_vol_cons"] = float(_stats["aabb_vol_cons"]) + aabb.get_volume()
		_add_mmi(root, mesh, mat, buf, list.size(), org, aabb, begin, end_m, margin, ctx)


var _pending_bodies: Array = []


## A static trimesh body (the same layer the terrain uses) for a composed formation; built from its second LOD, shape cached per kind.
func _add_collider(m: Dictionary, t: Transform3D) -> void:
	var tiers: Array = m["tiers"]
	if not m.has("col"):
		m["col"] = ((tiers[mini(1, tiers.size() - 1)]["mesh"]) as Mesh).create_trimesh_shape()
	var body := StaticBody3D.new()
	body.collision_layer = streamer.collision_layer_bits
	body.collision_mask = 0
	var cs := CollisionShape3D.new()
	cs.shape = m["col"]
	body.add_child(cs)
	body.transform = Transform3D(t.basis.orthonormalized(), t.origin)
	_pending_bodies.append(body)


## Write one instance at float offset [param o]: 12 transform floats (three rows of basis row + origin component), 4 colour floats and,
## when [param cd] (a Vector4) is given, 4 CUSTOM floats (layout verified in tests/reborn/multimesh_matrix_test.gd).
func _write(buf: PackedFloat32Array, o: int, t: Transform3D, c: Color, cd: Variant = null) -> void:
	var b := t.basis
	buf[o + 0] = b.x.x; buf[o + 1] = b.y.x; buf[o + 2] = b.z.x; buf[o + 3] = t.origin.x
	buf[o + 4] = b.x.y; buf[o + 5] = b.y.y; buf[o + 6] = b.z.y; buf[o + 7] = t.origin.y
	buf[o + 8] = b.x.z; buf[o + 9] = b.y.z; buf[o + 10] = b.z.z; buf[o + 11] = t.origin.z
	buf[o + 12] = c.r; buf[o + 13] = c.g; buf[o + 14] = c.b; buf[o + 15] = c.a
	if cd is Vector4:
		var v: Vector4 = cd
		buf[o + 16] = v.x; buf[o + 17] = v.y; buf[o + 18] = v.z; buf[o + 19] = v.w


## cfg.upload == "per_instance": replay the buffer through set_instance_transform / color / custom_data (same data as the bulk path,
## different upload API; for the streaming benchmark only).
func _upload_per_instance(mm: MultiMesh, buf: PackedFloat32Array, count: int, custom: bool) -> void:
	var stride := FLOATS_CUSTOM if custom else FLOATS_PLAIN
	for i in count:
		var o := i * stride
		var bs := Basis(Vector3(buf[o], buf[o + 4], buf[o + 8]), Vector3(buf[o + 1], buf[o + 5], buf[o + 9]), Vector3(buf[o + 2], buf[o + 6], buf[o + 10]))
		mm.set_instance_transform(i, Transform3D(bs, Vector3(buf[o + 3], buf[o + 7], buf[o + 11])))
		mm.set_instance_color(i, Color(buf[o + 12], buf[o + 13], buf[o + 14], buf[o + 15]))
		if custom:
			mm.set_instance_custom_data(i, Color(buf[o + 16], buf[o + 17], buf[o + 18], buf[o + 19]))


## The ShaderMaterial that draws [param mesh] (the tier override, else its first surface's), or null for a stock material.
func _tier_material(mesh: Mesh, mat: Material) -> ShaderMaterial:
	var sm := mat as ShaderMaterial
	if sm == null and mesh != null and mesh.get_surface_count() > 0:
		sm = mesh.surface_get_material(0) as ShaderMaterial
	return sm


func _add_mmi(parent: Node3D, mesh: Mesh, mat: Material, buf: PackedFloat32Array, count: int, org: Vector3, aabb: AABB, begin: float, end: float, margin: float, ctx: Variant = null) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	if cfg.custom_data:
		mm.use_custom_data = true   # before instance_count
	mm.mesh = mesh
	mm.instance_count = count
	if cfg.upload == "per_instance":
		_upload_per_instance(mm, buf, count, cfg.custom_data)
	else:
		mm.buffer = buf
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.position = org
	if mat != null:
		mmi.material_override = mat
	if diag_flat_material != null:
		mmi.set_meta("real_mat", mmi.material_override)
		mmi.material_override = diag_flat_material
	var mb := _fade_margin(begin)
	var me := _fade_margin(end)
	var dither := false
	if cfg.lod_fade == "dither":
		var tm := _tier_material(mesh, mat)
		dither = tm != null and _declares(tm, "lod_in") and int(tm.get_shader_parameter("lod_mode")) == 1
	if dither:
		# the node range must contain the whole fade zone, and Godot's hysteresis would hide the incoming tier until begin + m (probed:
		# a hidden node appears only at begin + m / end - m), so the margins are dropped: the range is [begin - m, end + m], stateless,
		# and the per-instance dither band in the shader (a function of distance alone) is what keeps the swap from flickering.
		if begin > 0.0:
			mmi.visibility_range_begin = begin - mb
		mmi.visibility_range_end = end + me
		mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
	else:
		if begin > 0.0:
			mmi.visibility_range_begin = begin
			mmi.visibility_range_begin_margin = mb
		mmi.visibility_range_end = end
		mmi.visibility_range_end_margin = me
		if cfg.lod_fade == "native":
			# probed in gl_compatibility: this does not fade, it overlaps the two tiers at full opacity across [E - m, E + m]
			mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
		else:
			# "off" (and dither tiers without a dither material): a hard cut with the margins as hysteresis, swapping at E + m outward
			# and E - m inward
			mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mmi.custom_aabb = aabb
	parent.add_child(mmi)
	var draws := maxi(1, mesh.get_surface_count())
	_draw_estimate += draws
	_buffer_bytes += buf.size() * 4
	if ctx is Dictionary:
		(ctx as Dictionary)["draws"] = int((ctx as Dictionary)["draws"]) + draws
		(ctx as Dictionary)["bytes"] = int((ctx as Dictionary)["bytes"]) + buf.size() * 4
