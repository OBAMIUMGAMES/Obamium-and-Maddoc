# The Amaja Circle before the Toa head

For `tools/landmarks/amaja.py` (0.61.0; the owner: "give it irregular tiles and make the circle have sand on it and a small statue
of Mata Nui facing Makuta"). The pictures looked at are not kept in the repository.

- *What it is*: a pit of sand where a Turaga tells the legends with stones (wallofhistory.com, "Mask of Light", Kini-Nui).
- *Mask of Light (2003)*, Kini-Nui: a flat bed of pale sand the wind has rippled, in a low, wide, worn kerb of stone; round it
  dark paving of broken slabs, no two alike, their joints deep. The Great Spirit's stone tan, round-headed, a carved band on it.
- *Mata Nui Online Game (2001)*: the Great Spirit a smooth pale stone, a round crown, widest low down, leaning back; closed eyes, a
  straight nose, a small round mouth, three lines on each cheek; pebbles round it. The Makuta a rough black stone as tall, its crown
  notched, slanted angry eyes, a wide mouth turned down, cracks running down from it. Six plain pale stones are the Toa.

## In the game

The two stones stand 2.05 m high and 4.1 m apart, face to face, so that from the stairs both are seen from the side. The six Toa stones
stand behind the Great Spirit, black shards behind the Makuta (the online game has small copies of it there). The Makuta's eyes are red in the
stone, no light. Paving over the terrace, the landing and the bridge: slabs of 0.8-3.5 m, some two run together, standing 13 cm over the old floor;
a body walks one level (`clear` in `game_export.mjs`), so that no foot catches in a joint.

The first paving lay before stairs, walls and a bridge of the old smooth stone (the owner: "now there's a clear separation between the
new platform ... and the stairs and the front side of the platform and also the bridge sides"). So all of it is one stone laid one way:
fitted stones on the round front, on the flights' outer walls, the landing's edge and the bridge's faces and parapets; every stair of two
or three stones; each arch's ring stone by stone. `amaja.py` makes two pieces, `toa_amaja` (terrace, stairs, circle) and `toa_bridge`;
`head_site.py`'s blocks are read in under them, each with its own tone and its baked occlusion.

*Weathered and mossy* (the owner), with no picture of its own: stone and sand are Po-Koro's, tinted. `aged` gives each corner its stains,
its lichen, the rain's streaks down the walls, and how damp it is; where it is damp `landmarks.js` (`damp`) grows moss, out of the stone's
dark cracks first. ("That's too much moss near the toa head and on the bridge", the owner: it keeps to the joints now, and thins out where
people walk.) The bridge's bed goes on 1 m under the landing, so there is no crack between the two pieces' grounds. The old terrace's and bridge's own pictures (5.7 MB of files) are gone from the game.
