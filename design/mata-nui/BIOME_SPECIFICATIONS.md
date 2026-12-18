# Mata Nui — biome specifications for the stylized overhaul

Task: STZ-1 (specification). Implementation: STZ-2 (Le-Wahi, Ta-Wahi) and STZ-3 (Ga, Po, Ko). Palette and look:
`ART_DIRECTION.md` §3. Each biome keeps its footprint, heights and routes. Only its assets and look change.

Status key: **done** = in the game on this branch; **planned** = specified, not built.

## Ta-Wahi (fire)
- **Ground**: ash and basalt grit, warm grey-brown. Lava crust stays (gameplay hazard).
- **Flora**: sparse conifers (MegaKit Pine) and charred stands. Charred trees keep their current models until STZ-2.
- **Rock**: dark lava rock (vyperop "Free lava Rock", CC-BY) and basalt columns, lit (never pure black). *planned*
- **Landmarks**: Mangai volcano, the lake of fire, Ta-Koro (unchanged, village phase).

## Ga-Wahi (water)
- **Ground**: pale sand, wet sand at the shore, turquoise shallows.
- **Flora**: palms (procedural, painted fronds, tan NormalTree bark): *done*. Broadleaf shrubs (MegaKit Bush): *done*.
  Flax and bamboo: unchanged.
- **Rock**: pale sandstone and coral shelves (Erroratten desert packs, recoloured). *planned*
- **Landmarks**: Naho Bay, Naho Falls, Ga-Koro (village phase).

## Le-Wahi (air)
- **Ground**: moss and leaf litter, deep green.
- **Flora**: tall rainforest (MegaKit TallThick 1/3/5, crowns ≥ 9 m), giants (TwistedTree 1–5), ferns (Fern 1/2) and
  plants: *done*. MegaKit grass ground cover: *planned* (STZ-2).
- **Rock**: mossed boulders with green caps (the style shader's ground-colour cap). *planned*
- **Landmarks**: Le-Koro (village phase).

## Po-Wahi (stone)
- **Ground**: ochre sandstone, gravel and canyon strata.
- **Flora**: leafless dead trees (MegaKit DeadTree 2/4, the "quiver" slots): *done*. Dry scrub.
- **Rock**: Erroratten "Sand | Rock | Desert | Mountain | Pack", decimated and painted to the palette. *planned*
- **Landmarks**: Po-Koro, the Po-Wahi gate to Onu-Wahi (an underground entrance, ONU phase).

## Ko-Wahi (ice)
- **Ground**: snow with blue shade, exposed granite.
- **Flora**: snow-dusted pines (MegaKit Pine 1–4 as fir/spruce): *done*.
- **Rock**: grey granite and ice (existing ice slabs keep their models).
- **Landmarks**: Mount Ihu, Ko-Koro (village phase).

## Onu-Wahi (earth)
- **Surface**: dark earth and gravel, sparse low flora (unchanged in STZ-1).
- **Underground**: a separate loadable world under the island, entered by a confirmation prompt at the tunnel mouths. The
  surface is unloaded while underground. It holds the Onu-Koro Highway and the Onu-Koro cavern, and has no wooden mine
  supports and no minecart tracks. *planned (ONU-0…3, after the villages)*. The canonical entrances (research:
  `onu` notes) are the Po-Wahi gate, the Ta-Koro subtransect, the Le-Koro highway exit and the Ko-Wahi north flank of
  Mount Ihu.

## Kini-Nui (centre)
- **Ground**: unchanged in STZ-1. Its stone ring and temple keep their kit (landmark phase, STZ-3).
