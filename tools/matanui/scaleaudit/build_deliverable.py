"""MATA NUI scale audit - the machine-readable deliverable (read-only on the game; writes only <out.json>).

    python3 tools/matanui/scaleaudit/build_deliverable.py <measure.json> <chars.json> <views-dir> <ingame.jsonl,...> <out.json>

Gathers what the other audit scripts measured into design/mata-nui/MATA_NUI_VILLAGE_MEASUREMENTS.json:
  measure.py       the island, the kits and the villages (island.json, height.bin, fluid.bin, fluidh.bin, kits/*.glb)
  charprobe.cjs    the fighters in the running game (rendered bounds, colliders, catch / mantle heights, jump apexes)
  render_views.py  the orthographic pictures' cameras and scale objects (<views-dir>/*.json)
  ingame.cjs       the in-game pictures' cameras and projected points
and adds (1) the features read from the kit builders (tools/matanui/kits/kit_*.py, plan_onu.py) and their measured
geometry, written out in the kit sheets (design/mata-nui/scale-reference/kits/), with what is ABSENT named as absent,
and (2) the recommended design limits, each with the formula it comes from.

Every value is one of three kinds (`legend`): MEASURED (read from the game's data or the running game), CALCULATED
(derived from measured values by a stated formula) or RECOMMENDED (a design limit for new assets: not in the game).
The kind of each field is in `value_kinds`; `features`, `characters` and `recommended` carry it in their own keys.
"""
import datetime
import glob
import json
import math
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
VILLAGES = ['ta_koro', 'ga_koro', 'le_koro', 'po_koro', 'ko_koro', 'onu_koro']
NAMES = {'ta_koro': 'Ta-Koro', 'ga_koro': 'Ga-Koro', 'le_koro': 'Le-Koro', 'po_koro': 'Po-Koro', 'ko_koro': 'Ko-Koro',
         'onu_koro': 'Onu-Koro', 'kini_nui': 'Kini-Nui'}
SHEET = 'design/mata-nui/scale-reference/kits/'

LEGEND = {
    'measured': 'read directly from the game: island.json, the height / fluid grids, the kit GLBs (lod0 vertex bounds, '
                'triangle counts), src/js/config.js, or the running game (charprobe.cjs, ingame.cjs). Exact to the '
                'source data\'s own rounding.',
    'calculated': 'derived from measured values by the formula given beside it (areas, extents of transformed geometry, '
                  'spacing, bearings, sums). Exact for the data; the method is stated.',
    'recommended': 'a design limit for replacement assets, derived from the fighters\' measured sizes and the traversal '
                   'rules (formula given). Not a property of the current game.',
}

# the kind of each field of the measured records (measure.py's keys)
VALUE_KINDS = {
    'measured': ['structure_sites', 'structure_site_records', 'planned_ground.centre_xz', 'planned_ground.size_m',
                 'planned_ground.axis', 'planned_ground.recorded_y', 'planned_ground.flags', 'terrain_at_centre',
                 'pieces', 'roles', 'models.*.count', 'models.*.kit_size_m', 'models.*.kit_min', 'models.*.kit_max',
                 'models.*.kit_solid_size_m', 'models.*.kit_solid_min', 'models.*.kit_solid_max', 'models.*.scale_min',
                 'models.*.scale_max', 'models.*.tris_per_lod', 'models.*.materials_lod0', 'collision.obstacles',
                 'collision.top_max_y', 'decks.*.shape|width|r|top|rise|thick|rail|roof|under|x|z|hx|hz|yaw|crown|id',
                 'kits.*', 'island.grid', 'island.height_encoding', 'island.terrain_min_y', 'island.terrain_max_y',
                 'island.highest_sample_xz', 'island.sea_level_y', 'landmarks.*.at_xz|recorded_y|stand|terrain_y|fluid',
                 'lakes', 'lakeOfFire', 'mangai', 'beaches', 'crossings'],
    'calculated': ['planned_ground.axis_bearing_deg (atan2(ax, -az))', 'planned_ground.ellipse_area_m2 (pi a b / 4)',
                   'planned_ground.rectangle_area_m2', 'terrain_in_planned_ellipse.* (statistics of the 3 m height '
                   'samples inside the planned ellipse; slope = |grad h|)', 'built_extent.* (bounds and areas of every '
                   'piece\'s lod0 vertices transformed by placePoint)', 'collision.footprint_union_m2 (area of the '
                   'union of the poly obstacles)', 'models.*.placed_size_*_m (kit size x piece scale)',
                   'models.*.height_above_terrain_max_m (piece y + kit top - terrain under its middle)',
                   'dwellings.spacing, spacing_by_role (nearest neighbour: centre distance and clear gap between '
                   'transformed footprint hulls)', 'decks.*.length_m|heading_deg|area_m2|diameter_m|size_m',
                   'decks.*.terrain_y_below|fluid_below (grid sampled at the deck\'s middle)',
                   'triangles_all_pieces (sum over pieces of the kit model\'s triangles at each level; a model without that level is counted at its coarsest existing level, although by the kit contract it is then not drawn from that far: for Onu-Koro, where 31 of 32 models have only lod0, the lod1 and lod2 sums overstate what is drawn)',
                   'expansion.* (see expansion.criteria)', 'island.land_* and *_area_m2_by_samples (sample counts x 9 m2)',
                   'water_bodies.* (flood fill of the fluid grid from the named body\'s centre, level window stated)',
                   'falls.* (steep runs of the fluid surface; the rule is in falls.water.rule)'],
}

RECOMMENDED_NOTE = ('Margins: 0.3 m each side of a body (collider radius) and 0.6 m over its head; they are design '
                    'choices, stated so that they can be changed.')


def git_head():
    try:
        return subprocess.run(['git', '-C', ROOT, 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
    except OSError:
        return None


def characters(C):
    """The fighters: what the running game measured, and what follows from it."""
    out = {}
    for cid, c in C.items():
        H, R = c['configHeight'], c['configRadius']
        prof = c['prof']
        rb = c['renderedBox']['size']
        js, jr = c.get('jumpStanding'), c.get('jumpRunning')
        jd = c.get('jumpDouble')
        g = c['gravity']
        out[cid] = {
            'measured': {
                'height_m (config.js: the body\'s height, the collider\'s and the rig\'s target)': H,
                'collider_radius_m': R,
                'source_model_height_m (the rig\'s own height before scaling)': c['sourceHeight'],
                'rig_scale (height / source height)': round(c['rigScale'], 4),
                'rendered_idle_bounds_m [x, y, z] (skinned mesh in its idle pose, facing +z)': [round(v, 3) for v in rb],
                'run_speed_m_s': prof['run'], 'sprint_speed_m_s': prof['sprint'], 'walk_speed_m_s [min, max]': prof['walk'],
                'climb_speed_m_s': prof['climb'], 'swim_speed_m_s': prof['swim'],
                'jump': prof['jump'], 'jump_velocity_m_s': prof['jumpVel'],
                'vaultMax (x height)': prof['vaultMax'], 'leapMax (x height)': prof['leapMax'],
                'vaultDepth_m': prof['vaultDepth'], 'leapDepth_m': prof['leapDepth'], 'diveDepth_m': prof['diveDepth'],
                'lava_damage_multiplier': prof['lava'],
                'catch_ledge_height_m (hands reach a ledge this high from the ground, Jump To Hang)': round(c['catch']['ledge'], 3),
                'catch_wall_m': round(c['catch']['wall'], 3),
                'mantle_rise_m (a pull-up lifts the feet this much)': round(c['mantle']['rise'], 3),
                'hang_up_m (hands over the feet when hanging)': round(c['hang']['up'], 3),
                'jump_standing_apex_m (feet over the take-off, game stepped at 60 Hz)': round(js['apex'] - js['y0'], 3) if js else None,
                'jump_standing_time_to_apex_s': round(js['tApex'], 3) if js else None,
                'jump_running_apex_m': round(jr['apex'] - jr['y0'], 3) if jr else None,
                'jump_running_distance_m (take-off to landing, at the run speed measured)': round(jr['dist'], 2) if jr else None,
                'jump_running_speed_m_s': round(jr['runSpeed'], 2) if jr else None,
                'jump_double_apex_m (second press at the first apex)': round(jd['apex'] - jd['y0'], 3) if jd else None,
            },
            'calculated': {
                'vault_max_height_m = vaultMax x height': round(prof['vaultMax'] * H, 3),
                'vault_min_height_m = max(stepUp + 0.05, 0.12 x height) (probes.js)': round(max(c['groundCfg']['stepUp'] + 0.05, 0.12 * H), 3),
                'leap_max_height_m = leapMax x height': round(prof['leapMax'] * H, 3),
                'jump_to_hang_range_m = hangJump [0.72, 1.3] x catch ledge': [round(0.72 * c['catch']['ledge'], 3), round(1.3 * c['catch']['ledge'], 3)],
                'theoretical_jump_apex_m = v^2 / 2g (g = %g)' % g: round(prof['jumpVel'] ** 2 / (2 * g), 3),
                'diameter_m = 2 x radius': round(2 * R, 2),
                'swim_threshold_m = 0.55 x height (water this deep makes him swim)': round(0.55 * H, 3),
                'stand_threshold_m = 0.42 x height (he stands up out of water this shallow)': round(0.42 * H, 3),
                'climb_top_clearance_m = topClear 0.85 x height': round(0.85 * H, 3),
            },
            'probe_position': c['pos'],
        }
    return out


TRAVERSAL = {
    'source': 'src/js/config.js (ground ~l.826, traversal ~l.1110-1262); src/js/world/ground.js; src/js/traversal/probes.js',
    'measured': {
        'gravity_m_s2': 26,
        'stepUp_m (walked up without a jump)': 0.6, 'stepDown_m': 0.9, 'snapDown_m': 0.6,
        'slowSlope (rise/run; 35 deg: slower above)': 0.7, 'maxClimb (rise/run; 45 deg: steepest ground walked up)': 1.0,
        'slideSlope (rise/run; 50.2 deg: slides down above)': 1.2,
        'wade_m': 1.0, 'headroom_m (clearance a deck must leave over the feet for a body to pass under it)': 1.6,
        'vault.probe_m': 2.6, 'vault.clear (x height over the obstacle)': 0.9, 'vault.land_m': 2.5,
        'climb.reach_m': 1.1, 'climb.jumpReach_m': 0.6, 'climb.hangJump (x catch)': [0.72, 1.3], 'climb.topClear (x height)': 0.85,
        'climb.topDepth_m': 1.0,
        'climb.surface.min (rise/run; 45 deg)': 1.0, 'climb.surface.rise_m': 1.0, 'climb.surface.width_m': 2.4,
        'climb.surface.noClimb (ground materials)': ['9 lava_crust', '16 paving', '17 sand_wet'],
        'water.swim (x height)': 0.55, 'water.stand (x height)': 0.42,
        'lava.sinkMax_m': 0.5, 'lava.slow': 0.55,
    },
    'rules_read_from_code': [
        'Village walls, trunks and every structure obstacle are never climb surfaces (src/js/traversal/surface.js header): '
        'only registered routes (ladders) and the natural ground (terrain, rocks, logs, stumps) are climbed.',
        'Any obstacle - including a structure wall - is vaulted when its height is over the step and at most vaultMax x '
        'height, and its depth at most vaultDepth (probes.js vaultProbe); lower than leapMax x height it is jumped over.',
        'Decks (platforms, walkways, bridges, floors) are stood on; a deck with `rail: true` keeps bodies on it at its edge.',
        'Structures never move (src/js/world/structures.js header): Ga-Koro\'s pads are fixed.',
    ],
}


def recommended(chars):
    """Design limits for replacement assets, from the largest and smallest playable fighters."""
    Hmax = max(c['configHeight'] for k, c in chars.items())
    Rmax = max(c['configRadius'] for k, c in chars.items())
    H_t, R_t = chars['toaku']['configHeight'], chars['toaku']['configRadius']
    vault_lo = max(0.65, 0.12 * Hmax)
    vault_all_max = min(c['prof']['vaultMax'] * c['configHeight'] for c in chars.values())
    vault_any_max = max(c['prof']['vaultMax'] * c['configHeight'] for c in chars.values())
    double = chars['toaku'].get('jumpDouble')
    run_jumps = [c['jumpRunning']['dist'] for c in chars.values() if c.get('jumpRunning')]
    return {
        'note': RECOMMENDED_NOTE,
        'passage_clear_width_all_fighters_m': {'value': round(2 * Rmax + 0.6, 2), 'formula': '2 x Dreadnought radius (1.35) + 2 x 0.3'},
        'passage_clear_width_toaku_m': {'value': round(2 * R_t + 0.6, 2), 'formula': '2 x Toaku radius (0.9) + 2 x 0.3'},
        'passage_clear_height_all_fighters_m': {'value': round(Hmax + 0.6, 2), 'formula': 'Dreadnought height (5.2) + 0.6'},
        'passage_clear_height_toaku_m': {'value': round(H_t + 0.6, 2), 'formula': 'Toaku height (3.6) + 0.6'},
        'main_path_width_m': {'value': round(2 * (2 * Rmax) + 0.6, 2), 'formula': 'two Dreadnoughts side by side (2 x 2.7) + 0.6 (the existing walkways and Onu-Koro paths are 6.0 m)'},
        'tunnel_or_interior_clear_height_m': {'value': 7.5, 'formula': 'existing walked tunnels: 7.75 m crown, 7.0 m at the narrowest rib (Onu-Koro); a third-person camera needs the room over the 5.2 m body'},
        'stair_riser_max_m': {'value': 0.55, 'formula': 'below stepUp 0.6 (existing: Kini-Nui 0.40, Ko-Koro 0.25, Po-Koro terrace 0.55)'},
        'ramp_slope_max_rise_per_run': {'value': 0.7, 'formula': 'slowSlope 0.7 (35 deg) keeps full speed; maxClimb 1.0 (45 deg) is the hard limit; Le-Koro ramp is 0.32'},
        'deck_underside_clearance_over_walkable_ground_m': {'value': round(Hmax + 0.6, 2), 'formula': 'Dreadnought height + 0.6 (the ground rules only need headroom 1.6 m; less draws heads through the deck)'},
        'barrier_vaulted_by_every_fighter_m': {'value': [round(vault_lo, 2), round(vault_all_max, 2)], 'formula': '[max(stepUp + 0.05, 0.12 x 5.2), min over fighters of vaultMax x height (Tahu 0.55 x 3.0)]'},
        'wall_no_fighter_can_vault_min_height_m': {'value': round(vault_any_max + 0.4, 2), 'formula': 'max over fighters of vaultMax x height (Dreadnought 0.5 x 5.2 = 2.6) + 0.4; or deeper than 2.8 m + 0.4 (Dreadnought vaultDepth)'},
        'wall_no_fighter_can_jump_onto_min_height_m': {'value': round((double['apex'] - double['y0']) + 1.0, 2) if double else None,
                                                     'formula': 'Toaku double-jump apex (measured) + 1.0'},
        'gap_every_fighter_can_jump_max_m': {'value': round(min(run_jumps) - 0.8, 2), 'formula': 'shortest measured running jump (Dreadnought 4.29) - 0.8'},
        'gap_no_fighter_can_jump_min_m': {'value': None, 'formula': 'not measured: Toaku\'s double jump and thrusters carry him further than his 5.94 m running jump; measure in game before relying on a gap as a barrier'},
        'climbable_face': {'value': 'terrain or a rock mound only', 'formula': 'structure obstacles are never climbed (surface.js); a climbable natural face is >= 45 deg for >= 1 m and not of a noClimb material'},
        'doorway_if_decorative_only': {'value': 'keep >= Toaku height x 0.6 tall so it reads at his scale', 'formula': 'existing painted / glowing doorways are 1.5 x 2.3-2.45 m (villager-sized, 1.75 m figure)'},
    }


# ---- features read from the kit builders and their geometry (kit sheets), with what is absent -----------------
def F(value, kind='measured', src=None, note=None):
    d = {'value': value, 'kind': kind}
    if src:
        d['source'] = ' '.join(f"{q.split('#')[0]} (section: {q.split('#')[1].replace('-', ' ')})" if '#' in q else q for q in src.split(' '))
    if note:
        d['note'] = note
    return d


FEATURES = {
    'ta_koro': {
        'perimeter_wall': F({'models': ['wall_a', 'wall_b', 'wall_c', 'wall_d'], 'segments': 35, 'segment_width_m': [12.5, 12.82],
                             'height_to_top_ledge_m': 10.0, 'overall_top_above_ground_m': [12.98, 13.2],
                             'thickness_at_foot_m': 3.2, 'thickness_at_ground_m': 3.024, 'foot_buried_m': 1.6},
                            src=SHEET + 'kits-ta-kini.md#shared-wall-body', note='the top 2.5 m are crags over the ledge; wall_b and wall_d carry dwelling fronts (21 of the 35)'),
        'walkable_battlements': F('ABSENT: the walls have no parapet and no walkway; they are solid obstacles to their top, not decks', src=SHEET + 'kits-ta-kini.md'),
        'towers': F({'pylon_a': {'count': 23, 'footprint_m': [4.6, 4.6], 'top_m': 17.0}, 'pylon_b': {'count': 11, 'footprint_m': [5.2, 5.2], 'top_m': 20.5},
                     'centre_spacing_median_m': 13.93, 'clear_gap_median_m': 8.68, 'enterable': False}, src=SHEET + 'kits-ta-kini.md#pylon_a-and-pylon_b'),
        'gate': F({'model': 'koro_ta/gate', 'solid_footprint_m': [16.9, 8.32], 'top_m': 22.0, 'clear_width_m': {'at_buried_foot': 6.5, 'at_ground': 6.646, 'between_jambs': 6.58, 'at_passage_torches_y_5.88': 5.70},
                   'clear_height_m': {'under_lintel': 8.0, 'under_lifted_slab': 7.1, 'under_slab_teeth_lod0_1': 6.6}, 'collision_gap_m': 6.3},
                  src=SHEET + 'kits-ta-kini.md#gate-the-great-gatehouse'),
        'gatehouse_bridge_head': F({'model': 'koro_ta/fort_a', 'solid_footprint_m': [16.9, 8.32], 'top_m': 14.3, 'passage_clear_height_m': 8.0}, src=SHEET + 'kits-ta-kini.md#fort_a-the-bridge-head-on-the-shore'),
        'access_bridge': F({'deck': 'ta_koro_bridge', 'width_m': 9.0, 'length_m': 75.2, 'bearing_deg': 14.5, 'deck_y': [14.0, 14.1], 'rail': True,
                            'platform_models': {'bridge_a': 3, 'bridge_b': 3}, 'platform_deck_m': [11.0, 10.8], 'platform_depth_below_deck_m': 13.0,
                            'height_over_lava_m': 9.0}, src='island.json decks; ' + SHEET + 'kits-ta-kini.md#bridge_a-and-bridge_b-bridge-platforms',
                           note='the only way onto the rock; height over lava = deck 14.0 - lava level 5.0 (calculated)'),
        'lava_moat': F({'body': 'Lake of Fire', 'lava_level_y': 5.0, 'rock_top_y': 14.0, 'rock_size_m': [198.0, 168.0], 'usable_m': [180.0, 150.0],
                        'lava_area_m2': 50634, 'lava_extent_m': [339, 294], 'lava_max_depth_m': 2.5}, src='island.json lakeOfFire; measure.py water_bodies'),
        'dwellings': F({'hut_a': {'count': 12, 'solid_m': [7.93, 8.12], 'top_m': 4.13}, 'hut_b': {'count': 9, 'solid_m': [9.76, 9.78], 'top_m': 4.94},
                        'hut_c': {'count': 1, 'solid_m': [6.10, 6.45], 'top_m': 3.32}, 'house_a': {'count': 1, 'solid_m': [7.2, 6.53], 'top_m': 7.88},
                        'wall_dwellings': {'wall_b': 10, 'wall_d': 11}}, src='kit GLB lod0 bounds without light quads'),
        'doorways': F({'wall_door_m': [1.5, 2.45], 'hut_door_m': [1.5, 2.3], 'hut_door_sill_m': 0.64, 'kind': 'flat glowing quads (no opening)'}, src=SHEET + 'kits-ta-kini.md'),
        'interiors': F('ABSENT: no building has an interior; doors and windows are painted or glowing panes'),
        'sanctum': F('ABSENT: the koro_ta kit has no temple or sanctum model (house_a is the closed "winch room")'),
        'stairs': F('ABSENT: the rock is level (14.0 m everywhere inside the planned ground)'),
        'elevated_platforms': F('ABSENT apart from the six bridge platforms'),
        'braziers': F({'count': 10, 'solid_m': [2.0, 1.9], 'solid_top_m': 3.0, 'flame_top_m': 4.9}),
        'pillars': F({'count': 9, 'footprint_m': [1.2, 1.2], 'top_m': 6.45}),
        'ground_material': F('paving (ground material 16, noClimb) inside the building ground, toned (0.70, 0.68, 0.68)', src='tools/matanui/layout.py PAVED'),
        'entrances': F({'count': 1, 'way': 'the bridge from the north shore (bearing 14.5 deg) to the gate', 'kept_clear_circles': 'site.keep'}),
    },
    'ga_koro': {
        'floating_platforms': F({'pad_a': {'count': 1, 'radius_m': 22.0, 'deck_radius_m': 21.75}, 'pad_b': {'count': 6, 'radius_m': 15.0, 'deck_radius_m': 14.75},
                                 'pad_c': {'count': 2, 'radius_m': 12.0, 'deck_radius_m': 11.75}, 'pad_d': {'count': 3, 'radius_m': 9.5, 'deck_radius_m': 9.25},
                                 'deck_top_y': 0.6, 'edge_thickness_m': 0.42, 'stem_depth_m': 16.0, 'moving': False},
                                src=SHEET + 'kits-ga-le.md#pad_a-pad_b-pad_c-pad_d-the-pad-builder', note='the pads are the lily pads: there is no separate lily-pad model'),
        'lily_pads': F('see floating_platforms (pad_a..pad_d are the lily pads)'),
        'huts': F({'hut_leaf_a': {'count': 6, 'across_m': 8.4, 'height_m': 5.06, 'open_arch_width_m': 7.89}, 'hut_leaf_b': {'count': 3, 'across_m': 6.8, 'height_m': 4.10},
                   'hut_rib_a': {'count': 2, 'across_m': 5.2, 'height_m': 2.81, 'painted_door_m': [1.9, 2.45]}}, src=SHEET + 'kits-ga-le.md'),
        'walkways': F({'model': 'walk_a', 'count': 75, 'leaf_m': [6.9, 12.9], 'leaf_pitch_m': 7.0, 'deck_polys': 23, 'rails': False,
                       'deck_top_y': 0.6}, src=SHEET + 'kits-ga-le.md#walk_a-ga', note='decks have rail: true (bodies stay on them); the leaves themselves have no rail models'),
        'pad_rims': F({'model': 'rim_a', 'count': 225, 'height_m': 0.47}),
        'bridges': F('ABSENT as separate models: the leaf walkways join the pads'),
        'docks': F({'deck': 'ga_walk_shore', 'area_m2': 382.1, 'note': 'the shore walkway is the landing; no dock model'}),
        'gate': F({'model': 'koro_ga/gate', 'size_m': [13.5, 3.9], 'top_m': 10.5, 'clear_width_m': [6.06, 7.0], 'clear_height_under_lintel_m': 8.6,
                   'clear_height_under_grille_m': 6.85}, src=SHEET + 'kits-ga-le.md#gate'),
        'water_depth_under_pads_m': F([6.21, 3.34, 9.67, 6.13, 2.6, 3.13, 3.44, 14.43, 2.63, 2.6, 4.26, 2.6], kind='calculated',
                                      note='sea level 0 minus the terrain under each pad\'s middle (order: ga_pad_0..11)'),
        'walls': F('ABSENT: no perimeter wall'), 'towers': F('ABSENT'), 'stairs': F('ABSENT'),
        'entrances': F({'count': 1, 'way': 'the shore walkway from the south (bearing 181.8 deg) through the gate'}),
    },
    'le_koro': {
        'trees': F({'tree_great': {'count': 1, 'height_m': 70.2, 'trunk_at_deck_m': 7.6}, 'tree_a': {'count': 6, 'height_m': 61.6, 'trunk_at_deck_m': 4.9},
                    'tree_b': {'count': 5, 'height_m': 55.7, 'trunk_at_deck_m': 4.1}, 'canopy_across_m': [43.6, 52.9]}, src=SHEET + 'kits-ga-le.md#tree-builder'),
        'elevated_platforms': F({'le_plaza': {'radius_m': 18.75, 'top_y': 28.69}, 'le_landing': {'radius_m': 7.75, 'top_y': 28.69},
                                 'le_deck_1_3_5': {'radius_m': 7.75, 'top_y': 28.69}, 'le_deck_2_4': {'radius_m': 9.75, 'top_y': 28.69},
                                 'deck_thickness_m': 0.8}, src='island.json decks'),
        'bridges_walkways': F({'width_m': 6.0, 'lengths_m': [10.8, 11.8, 13.05, 14.8, 15.8, 17.81, 22.84, 23.84], 'rope_height_m': 1.28, 'thickness_m': 0.4},
                              src='island.json decks; ' + SHEET + 'kits-ga-le.md#walk_a-le'),
        'ramp': F({'deck': 'le_ramp', 'width_m': 6.0, 'length_m': 82.13, 'from_y': 4.46, 'to_y': 28.69, 'radius_from_axis_m': [5.5, 11.5],
                   'rise_per_30_deg_m': 1.425, 'slope_rise_per_run': 0.32}, src=SHEET + 'kits-ga-le.md#ramp_a', note='winds round the great tree'),
        'huts': F({'hut_a': {'count': 5, 'body_diameter_m': 5.8, 'body_height_m': 8.2, 'kit_solid_m': [6.09, 6.76], 'kit_top_m': 8.9},
                   'hut_b': {'count': 2, 'body_diameter_m': 4.6, 'body_height_m': 6.4, 'kit_solid_m': [4.6, 5.35], 'kit_top_m': 7.1},
                   'hut_hang_a': {'count': 5, 'body_diameter_m': 4.4, 'body_height_m': 6.0, 'hang_m': 7.0, 'kit_bottom_below_origin_m': 13.0,
                                  'bottom_below_deck_top_m': 13.8}}, src=SHEET + 'kits-ga-le.md#hut-builder'),
        'suspended_huts': F('hut_hang_a (5): hung under the decks, bottom 13.8 m below the deck top'),
        'vertical_distances_m': F({'ground_under_plaza_y': 4.7, 'plaza_over_ground': 23.99, 'marsh_water_level_y': [2.38, 2.5], 'ramp_rise': 24.23,
                                   'highest_canopy_over_plaza': 46.24}, kind='calculated', note='28.69 - 4.70; 28.69 - 4.46; highest structure y 74.93 - 28.69'),
        'walls': F('ABSENT'), 'gate': F('ABSENT: the way in is the ramp'),
        'entrances': F({'count': 1, 'way': 'the ramp from the marsh floor, round the great tree (site climbs: le_ramp)'}),
    },
    'po_koro': {
        'perimeter': F({'pinnacle_a': {'count': 21, 'top_m': 24.0, 'scale': [0.726, 1.321]}, 'pinnacle_b': {'count': 18, 'top_m': 18.0, 'scale': [0.735, 1.343]},
                        'pinnacle_c': {'count': 45, 'top_m': 13.0, 'scale': [0.727, 1.448]}, 'rock_a': {'count': 82, 'top_m': 5.09, 'scale': [0.515, 1.492]}},
                       src=SHEET + 'kits-po-ko.md#pinnacle_a-pinnacle_b-pinnacle_c-the-ring-of-rock', note='a ring of rock pinnacles, no built wall'),
        'stone_buildings': F({'dome_a': {'count': 2, 'body_diameter_m': 9.0, 'kit_solid_m': [10.44, 10.28], 'height_m': 3.51, 'door_m': [1.52, 2.30]},
                              'dome_b': {'count': 19, 'body_diameter_m': 7.0, 'kit_solid_m': [8.12, 8.0], 'height_m': 2.73, 'door_m': [1.30, 1.97]},
                              'dome_c': {'count': 14, 'body_diameter_m': 5.0, 'kit_solid_m': [5.8, 5.71], 'height_m': 2.50, 'door_m': [1.19, 1.80]},
                              'dome_stack_a': {'count': 7, 'kit_solid_m': [9.75, 7.77], 'height_m': 3.55}, 'interiors': 'ABSENT', 'foot_buried_m': 1.6},
                             src=SHEET + 'kits-po-ko.md#dome_a-dome_b-dome_c-huts'),
        'terraces': F({'model': 'terrace_a', 'count': 6, 'size_m': [12.0, 6.25], 'height_m': 2.75, 'steps': 5, 'step_m': [0.55, 1.25]}, src=SHEET + 'kits-po-ko.md#terrace_a'),
        'koli_field_kerb': F({'model': 'kerb_a', 'count': 28, 'length_m': 3.06, 'height_m': 0.39}),
        'banners': F({'count': 8, 'height_m': 6.2}),
        'gates': F('ABSENT: the way in is a gap in the ring of rock (bearing 94.7 deg, east)'),
        'pathways': F('ABSENT as models: open sand between the domes (clear gap min 4.49, median 8.36 m)'),
        'cliffs': F('the pinnacle ring; the plateau inside is 40.1-42.8 m (range 2.7 m)'),
    },
    'ko_koro': {
        'perimeter': F({'slab_a': {'count': 18, 'width_m': 20.4, 'top_m': 24.0, 'scale': [0.96, 1.531]}, 'slab_b': {'count': 23, 'width_m': 13.94, 'top_m': 18.0, 'scale': [0.94, 1.586]},
                        'slab_c': {'count': 13, 'width_m': 10.02, 'top_m': 13.0, 'scale': [0.86, 1.252]}}, src=SHEET + 'kits-po-ko.md#slab_a-slab_b-slab_c-ice-sheets-of-the-enclosure'),
        'ice_formations': F({'spire_a': {'count': 11, 'top_m': 14.0, 'scale': [0.576, 1.25]}, 'shard_a': {'count': 8, 'top_m': 4.1}}),
        'towers': F({'tower_a': {'count': 3, 'footprint_m': 4.8, 'top_m': 17.0, 'scale': [0.85, 1.15]}, 'tower_b': {'count': 3, 'footprint_m': 3.76, 'top_m': 12.0, 'scale': [0.85, 1.1]}}),
        'huts': F({'hut_a': {'count': 4, 'size_m': [7.0, 5.6], 'wall_m': 3.9, 'top_m': 4.82}, 'hut_b': {'count': 7, 'size_m': [5.6, 5.0], 'wall_m': 3.5, 'top_m': 4.42},
                   'hut_c': {'count': 7, 'size_m': [4.6, 4.2], 'wall_m': 3.1, 'top_m': 4.02}, 'door_m': [1.5, 2.4]}, src=SHEET + 'kits-po-ko.md#hut_a-hut_b-hut_c-ice-huts'),
        'sanctum': F({'model': 'hall_a', 'size_m': [20.0, 10.0], 'roof_m': 9.6, 'top_m': 10.5, 'door_m': [2.2, 3.4], 'on_terrace': 'ko_terrace 30 x 20 m, top y 140.77, 3.0 m high',
                      'stairs': '2 flights, 10 m wide x 5 m deep, rise 1.5 m each (tops 137.77 and 139.27), six steps of 0.25 x 0.833 m'}, src=SHEET + 'kits-po-ko.md#hall_a-the-sanctum'),
        'back_way_vault': F({'model': 'vault_a', 'clear_width_m': 6.5, 'clear_height_m': 7.5, 'length_m': 9.0, 'bearing_deg': 354.2}, src=SHEET + 'kits-po-ko.md#vault_a'),
        'bridges': F('ABSENT (a crevasse and an ice span before the gate are planned, not built)'),
        'entrances': F({'count': 2, 'front': 'a gap in the ice sheets, bearing 158.6 deg', 'back': 'the ice vault, bearing 354.2 deg'}),
        'elevation_differences_m': F({'plateau_min_max': [137.22, 140.1], 'terrace_over_ground': 3.0}, kind='calculated'),
    },
    'onu_koro': {
        'cavern': F({'wall_outline_m': [236.5, 189.0], 'floor_area_m2': 35050, 'floor_y': 4.47, 'roof_at_wall_m': [14.75, 17.1], 'roof_at_middle_m': 25.48,
                     'surface_terrain_over_middle_y': 48.86}, src=SHEET + 'kits-onu.md#1-the-cavern-plan-plan_onupy'),
        'ceiling_height_m': F({'deck_roof_rule': 15.0, 'model_at_wall': [14.75, 17.1], 'model_at_middle': 25.48}, note='decks carry `roof`: the camera and bodies keep under it'),
        'tunnels': F({'porch': {'width_m': 7.0, 'roof_m': 7.6, 'length_m': 16.4}, 'leg1': {'width_m': 7.0, 'roof_m': 7.0, 'length_m': 121.1},
                      'junction_room': {'size_m': [9.0, 9.0], 'roof_m': 8.0}, 'leg2': {'width_m': 7.0, 'roof_m': 7.0, 'length_m': 24.5},
                      'model_clear_m': {'width': [7.0, 7.5], 'crown': 7.75, 'at_mid_rib': [5.9, 7.0]}, 'mine_way_length_m': 49.1}, src='island.json decks; ' + SHEET + 'kits-onu.md#26-tunnel_a--tunnel_b--tunnel_r--tunnel_rl-8-m-of-tunnel-runs-along-z'),
        'entrances': F({'surface_mouth': [-458.4, -923.5], 'ground_hole_m': [8.6, 14.0], 'hole_top_y': 13.07, 'way': 'Tiro Canyon west end -> porch -> 162 m of tunnel -> cavern door'}),
        'doors': F({'portal_a': 2, 'barricade_a': 2, 'bay_m': 11.0, 'opening_m': [7.0, 7.6]}, src=SHEET + 'kits-onu.md#23-portal_a-a-doors-bay-in-the-cavern-wall--z-looks-into-the-cavern'),
        'huts': F({'hut_a': {'count': 29, 'solid_m': [6.44, 7.48], 'top_m': 3.95}, 'hut_b': {'count': 20, 'solid_m': [7.94, 8.99], 'top_m': 4.55},
                   'hut_c': {'count': 19, 'solid_m': [5.44, 6.5], 'top_m': 3.55}, 'hut_great': {'count': 1, 'solid_m': [10.44, 11.42], 'top_m': 5.95},
                   'doorways': 'round, decorative, 1.8-3.0 m'}, src='kit GLB lod0 bounds without light quads'),
        'columns': F({'count': 27, 'foot_m': 5.8, 'height_m': 23.5}),
        'platforms': F({'plaza_radius_m': 26.0, 'paths_m': 6.0, 'stream_width_m': 1.3, 'mine': {'across_m': 50.0, 'ring_width_m': 7.0, 'terraces_y': [-3.2, -6.4, -9.6],
                        'lift_radius_m': 4.6, 'roof_m': 15.0, 'shaft_to_y': -30.0, 'ring_deck_m2': 941.4, 'gangway_m': [15.0, 4.6], 'pit_radius_m': 18.0, 'pit_y': 1.27}},
                       src=SHEET + 'kits-onu.md'),
        'ladders': F({'count': 9, 'height_m': 3.9}),
        'bridges': F('ABSENT (a slab crosses the stream: 6.6 x 3.8 m)'),
        'multi_storey_buildings': F('ABSENT'),
    },
}
KINI = {
    'platform': F({'model': 'platform_a', 'base_m': 40.0, 'top_m': 28.0, 'height_m': 5.6, 'crown_m': 6.1, 'deck': 'kini_top 28 x 28, top y 67.92'}, src=SHEET + 'kits-ta-kini.md#platform_a-the-temple-platform'),
    'stair': F({'width_m': 14.0, 'steps': 14, 'step_m': [0.40, 0.857], 'from_y': 62.32, 'to_y': 67.92}, src=SHEET + 'kits-ta-kini.md#stair_a-the-front-stair'),
    'pillars': F({'pillar_a': {'count': 2, 'top_m': 24.0}, 'pillar_b': {'count': 2, 'top_m': 18.0}, 'leaning': True}),
    'bridge': F({'width_m': 6.0, 'length_m': 21.5, 'deck_y': 62.42, 'bearing_deg': 180.0}),
    'note': F('the structures stand at (-325.6, 364.9); the planned ground is centred 49.5 m south of them, at (-325.6, 414.4)', kind='calculated'),
}

EXPANSION_CRITERIA = ('gentle_dry_m2: grid samples (9 m2 each) within the radius of the site\'s middle that are dry (no water, lava '
                      'or sea), at or over sea level, and of slope <= 0.25 (14 deg); gentle_dry_free_m2: the same minus '
                      'the footprints of the pieces already built. Onu-Koro: the surface over the cavern (its cavern floor is '
                      'the onu_cavern deck, 35,050 m2, fully used). This is ground that could be levelled and built on, '
                      'not a recommendation to fill it.')


def comparison(M):
    rows = []
    for vid in VILLAGES:
        V = M['villages'][vid]
        pg, be, te = V['planned_ground'], V['built_extent'], V['terrain_in_planned_ellipse']
        d = V['dwellings']['spacing']
        rows.append({
            'village': NAMES[vid], 'id': vid,
            'centre_xz [M]': pg['centre_xz'], 'planned_ground_m [M]': pg['size_m'], 'planned_ellipse_m2 [C]': pg['ellipse_area_m2'],
            'ground_y_at_centre [M]': V['terrain_at_centre']['y'],
            'terrain_in_planned_ground_y [C]': [te.get('height_min'), te.get('height_max')],
            'built_extent_m [C]': be['size_m'], 'built_y_range [C]': [be['min'][1], be['max'][1]],
            'built_hull_m2 [C]': be['convex_hull_area_m2'], 'covered_m2 [C]': be['roofed_or_covered_area_m2'],
            'pieces [M]': V['pieces'], 'dwellings [M]': V['dwellings']['count'],
            'dwelling_clear_gap_min_median_m [C]': [d['clear_gap_min'], d['clear_gap_median']],
            'dwelling_centre_distance_min_median_m [C]': [d['centre_dist_min'], d['centre_dist_median']],
            'collision_obstacles [M]': V['collision']['obstacles'], 'collision_union_m2 [C]': V['collision']['footprint_union_m2'],
            'highest_structure_y [C]': be['max'][1],
            'triangles_lod0_1_2 [C]': [V['triangles_all_pieces'][k] for k in ('lod0', 'lod1', 'lod2')],
            'expansion_gentle_dry_free_m2_within_site_radius [C]': V['expansion']['by_site_radius']['gentle_dry_free_m2'],
            'site_radius_m [M]': V['expansion']['by_site_radius']['radius_m'],
        })
    return rows


def main(measure_path, chars_path, views_dir, ingame_paths, out_path):
    M = json.load(open(measure_path))
    C = {k: v for k, v in json.load(open(chars_path)).items() if isinstance(v, dict)}   # (its `problems`: page errors, [] when clean)
    views = {}
    for f in sorted(glob.glob(os.path.join(views_dir, '*_*.json'))):
        b = os.path.basename(f)[:-5]
        vid, view = b.rsplit('_', 1)
        views.setdefault(vid, {})[view] = json.load(open(f))
    ingame = {}
    for p in ingame_paths.split(','):
        for line in open(p):
            if line.startswith('{'):
                d = json.loads(line)
                ingame.setdefault(d['vid'], {})[d['shot']] = d
    img_root = 'design/mata-nui/scale-reference'
    villages = {}
    for vid in VILLAGES + ['kini_nui']:
        V = dict(M['villages'][vid]) if vid != 'kini_nui' else dict(M['kini_nui'])
        V['name'] = NAMES[vid]
        V['features'] = FEATURES.get(vid, KINI if vid == 'kini_nui' else {})
        V['expansion']['criteria'] = EXPANSION_CRITERIA
        V['images'] = {
            'orthographic': {v: f'{img_root}/{vid}/{vid}_{v}.jpg' for v in ('top', 'front', 'side', 'iso', 'detail')},
            'orthographic_cameras': {v: {k: views[vid][v][k] for k in ('resolution', 'ortho_width_m', 'metres_per_pixel', 'camera_game', 'right_game', 'up_game', 'view_dir_game')}
                                     for v in views.get(vid, {})},
            'scale_group': views.get(vid, {}).get('detail', {}).get('group'),
            'reference_building': views.get(vid, {}).get('detail', {}).get('reference_dwelling'),
        }
        if vid in ingame:
            V['images']['in_game'] = {s: f'{img_root}/{vid}/{vid}_ingame_{s}.jpg' for s in ingame[vid]}
            V['images']['in_game_shots'] = {s: {k: d[k] for k in ('camera', 'floor', 'building', 'stats') if k in d} for s, d in ingame[vid].items()}
        villages[vid] = V
    kini = villages.pop('kini_nui')
    res = {
        'title': 'MATA NUI - world scale and village measurements (BIONICLE ITALIA: BRAWLERS)',
        'game_version': json.load(open(os.path.join(ROOT, 'package.json')))['version'],
        'measured_at_commit': git_head(),
        'generated': datetime.date.today().isoformat(),
        'companion_documents': ['design/mata-nui/MATA_NUI_WORLD_SCALE.md', 'design/mata-nui/MATA_NUI_VILLAGE_MEASUREMENTS.md',
                                'design/mata-nui/MATA_NUI_ASSET_CREATION_GUIDELINES.md'],
        'regenerate': ['python3 tools/matanui/scaleaudit/measure.py <measure.json>',
                       'node tools/matanui/scaleaudit/charprobe.cjs <repo>/dist <chars.json>   (after npm run build)',
                       'blender -b --factory-startup -P tools/matanui/scaleaudit/render_views.py -- <measure.json> <views-dir> <village>',
                       'python3 tools/matanui/scaleaudit/annotate.py <measure.json> <views-dir> <out-dir>   (labels the ortho pictures in metres)',
                       'node tools/matanui/scaleaudit/ingame.cjs <measure.json> <views-dir> <shots-dir> > ingame.jsonl',
                       'python3 tools/matanui/scaleaudit/annotate_ingame.py ingame.jsonl <shots-dir> <out-dir>   (labels the in-game pictures)',
                       'python3 tools/matanui/scaleaudit/build_deliverable.py <measure.json> <chars.json> <views-dir> <ingame.jsonl> <out.json>'],
        'legend': LEGEND,
        'value_kinds': VALUE_KINDS,
        'units': {'game_unit': '1 three.js unit = 1 metre (tools/matanui/world.py: "the game\'s unit is the metre")',
                  'blender_unit': '1 Blender unit = 1 metre (Unit Scale 1.0); a kit GLB\'s vertices are in metres, node transforms are ignored by the game\'s kit reader'},
        'frame': {
            'game': 'right-handed, y up: x east, y up, z SOUTH (north = -z)',
            'bearing_deg': 'atan2(dx, -dz): 0 = north, 90 = east, 180 = south, 270 = west',
            'blender_from_game': 'X_b = x, Y_b = -z, Z_b = y   (Blender +Y = north; a proper rotation, winding kept)',
            'game_from_blender': 'x = X_b, y = Z_b, z = -Y_b',
            'gltf': 'glTF is y-up with the same axes as the game; Blender\'s glTF exporter with "+Y Up" applies exactly X_b,Y_b,Z_b -> (X_b, Z_b, -Y_b)',
            'yaw': 'a piece\'s yaw (radians) turns it about +y; its local +z then faces (sin yaw, cos yaw) in (x, z); in Blender the same yaw is a rotation of +yaw about +Z_b',
            'placement': 'world = (x + (lx cos yaw + lz sin yaw) s, y + ly s, z + (-lx sin yaw + lz cos yaw) s)  (src/js/world/structuresData.js placePoint)',
            'map_units': 'world_x = (u - 500) x 2.96, world_z = (v - 500) x 2.96 (tools/matanui/world.py map_to_world; SCALE 2.96 m per map unit)',
        },
        'island': M['island'],
        'world_constants': {'source': 'tools/matanui/world.py', 'SCALE_m_per_map_unit': 2.96, 'ORIGIN_map': [500.0, 500.0], 'REF_SCALE': 1.6,
                            'GROW': round(2.96 / 1.6, 4), 'RISE': 1.35, 'CELL_m': 3.0, 'NX': 1025, 'NZ': 1569, 'X0': -1536.0, 'Z0': -2352.0, 'SEA_LEVEL': 0.0,
                            'terrain_tile_cells': 32},
        'characters': characters(C),
        'villager_figure': {'measured': {'height_m': 1.75, 'radius_m': 0.45, 'source': 'config.js tonua (a non-playable villager-sized figure used for scale)'}},
        'traversal': TRAVERSAL,
        'recommended_design_limits': recommended(C),
        'comparison': comparison(M),
        'villages': villages,
        'kini_nui': kini,
        'landmarks': M['landmarks'],
        'water_bodies': M['water_bodies'],
        'falls': M['falls'],
        'lakes': M['lakes'], 'lakeOfFire': M['lakeOfFire'], 'mangai': M['mangai'], 'beaches': M['beaches'], 'crossings': M['crossings'],
        'kits': M['kits'],
    }
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print('wrote', out_path, os.path.getsize(out_path), 'bytes')


if __name__ == '__main__':
    main(*sys.argv[1:6])
