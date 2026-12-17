# MATA NUI REBORN — Village placement registry

**No village is built, imported or shown in normal play.** This registry reserves
the sites. A developer-only diagnostic marker layer may display them.

Machine-readable data: `design/mata-nui-reborn/data/village-sites.json`
(generated in M1 from `design/mata-nui/MATA_NUI_VILLAGE_MEASUREMENTS.json` and the
blueprint export; hand edits are by decision record only).

## Fields per site

world x, z, orientation · reserved footprint and usable construction area ·
ground elevation or water level · terrain slope over the footprint · access routes ·
required clearance · future collision and navigation requirements · expected
connection points · design status (APPROVED MODEL / UNDESIGNED, adjustable).

## Sites (coordinates and sizes filled in M1)

| Village | Terrain concept | Design status |
|---|---|---|
| Ta-Koro | large rock island in the Lake of Fire, one bridge to the shore | approved model exists (not integrated) |
| Ga-Koro | sheltered Naho Bay, floating, beach connection preserved | approved model exists (not integrated) |
| Po-Koro | broad, naturally enclosed desert basin, narrow entrance to the Path of Prophecies; space for huts, caves, markets, workshops. Owner's interpretation, not canon | UNDESIGNED, adjustable area |
| Le-Koro | several very large modular trees around Lake Kanae; trunk spacing and branches for platforms, huts, bridges, elevators | UNDESIGNED, adjustable |
| Ko-Koro | sheltered valley between large glacial formations | UNDESIGNED, adjustable |
| Onu-Koro | underground; surface tunnel entrances only (Ta, Le: flat ground; Po, Ko: in rock faces) | approved assets exist (not integrated) |
| Kini-Nui | protected central valley, stream, waterfall; space for temple, ceremony, underground access | UNDESIGNED |

## Measured sites (generated: `python3 tools/reborn/village_sites.py`, terrain tag v3)

| Site | Region | x, z (m) | Reserved footprint (m) | Ground at centre (m) | Mean / p90 slope | Flat (<8°) | Under water | Nearest routes | Status |
|---|---|---|---|---|---|---|---|---|---|
| ta_koro | ta | 858, 104 | 180 × 150 | 13.5 | 9.8° / 30.2° | 69 % | 0 % | ta_beach, ta_forest | APPROVED MODEL EXISTS (not integrated) |
| telescope | ta | 1045, 9 | 36 × 36 | 17.0 | 0.7° / 1.1° | 100 % | 0 % | — | LANDMARK SITE (not built) |
| ga_koro | ga | 474, -669 | 200 × 180 | -6.2 | 1.9° / 0.5° | 96 % | 97 % | ga_west, hura_ga, ta_ga | APPROVED MODEL EXISTS (not integrated) |
| po_koro | po | -133, -1347 | 250 × 200 | 30.9 | 0.6° / 0.9° | 100 % | 0 % | po_path, po_tiro | UNDESIGNED, adjustable |
| le_koro | le | -213, 1042 | 220 × 220 | 2.9 | 9.5° / 28.8° | 65 % | 8 % | kini_le, le_south, le_east | UNDESIGNED, adjustable |
| ko_koro | ko | -844, 0 | 180 × 150 | 135.1 | 3.0° / 8.0° | 90 % | 0 % | onu_ko, ko_le | UNDESIGNED, adjustable |
| onu_koro | onu | -592, -844 | 250 × 200 | 93.9 | 21.2° / 32.3° | 3 % | 0 % | tiro_onu, onu_ko | APPROVED ASSETS EXIST (not integrated) |
| kini_nui | le | -326, 414 | 120 × 120 | 60.1 | 2.7° / 5.9° | 92 % | 0 % | ko_le, kini_le, kini_ta | UNDESIGNED |

Notes from the measurement:

- **Onu-Koro** is an underground village: the 21° mean slope at its surface footprint is expected (rock mass above the cavern). Only tunnel-entrance terrain is prepared at the surface, and none is built yet.
- **Ga-Koro** sits 97 % under water by design (floating village in Naho Bay); the beach connection is kept dry.
- **Le-Koro**: 8 % of the footprint is lake; the platforms will stand in the Kanae shallows and on the shore.
- **Po-Koro** is perfectly flat (0.6° mean) at 31 m. It was an open plain on the coast, not the brief's naturally enclosed basin, so the enclosure is now composed as natural set-pieces (below).
- **Ta-Koro**'s rock island measures 69 % flat; the rest is the rim.

## Developer marker mode (no buildings)

`terrain/village_markers.gd` draws each reserved footprint as a coloured outline, a pole and a label. It is hidden in normal play. Enable it with the `--village-markers` user argument (desktop / test harness) or F8. Yellow = approved model exists, cyan = undesigned and adjustable. Evidence: `production/qa/evidence/reborn/markers1/`.

## Natural set-pieces around sites (no architecture)

`tools/reborn/setpieces.py` composes hand-placed rock set-pieces from this registry into `native-godot/game/reborn/data/setpieces.json`; `terrain/scatter.gd` drops each piece when its sector streams in (same chunk / LOD / impostor path as scattered props).

- **Po basin enclosure**: 20 + 16 elongated mesa buttes in two staggered rows, a thin inner row of sandstone cliff slabs, hoodoo groves, and one 40° gate facing the Path of Prophecies, flanked by two taller buttes and the sandstone arch. First attempt used cliff slabs alone and read as a brick fence from the air; elongated mesas fixed the silhouette. Evidence: `v17/po_basin.png`, `v17/po_gate.png`, `v17/po_enclosure_in.png`.
- Still to do: the same treatment for the Ko-Wahi glacial valley (needs ice formations), the Kini-Nui valley rim, and the Onu surface tunnel entrances. A proper fix for the Po basin is raising the walls in the terrain generator itself (the pieces are visual only, they have no collision yet).
