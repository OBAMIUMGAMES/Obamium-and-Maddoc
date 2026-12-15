# Location checks, 0.29 (dist-geo5, the 0.29.0 web build; 0.29.1 changes no collision, seat or mesh)

`node tests/integration/traversal/locations.spec.cjs --dist=dist-geo5 --fighter=<f>`

## toaku

```
PASS  hud-exploring: exploring, the exploration HUD is up (stick, JUMP, SPRINT, CLIMB, VAULT, map, pause) and nothing of the fight's - shown {"#btn-xjump":true,
PASS  hud-fight: a Bohrok 18.00 m away (within 24 m) brings the fight's HUD up at once, health, meters and cooldowns kept - engaged true (near); kept: all (hp 3
PASS  hud-back: with no enemy near, the exploration HUD comes back after 4 s, nothing reset - back after 4.02 s; kept: all
PASS  hud-hidden: a hidden button never takes a touch: at each one's place the page hits something else - fighting, at the exploration HUD's 4 places: #btn-punc
PASS  hud-touch: a touch on the exploration HUD's JUMP jumps; touches where the fight's buttons were reach none of them - JUMP touched (#btn-xjump): in the air,
PASS  ga-koro-swim: in the deep water between the pads he swims - no wall - with his hands free - modes air>swim; swam 6.19 m in 2.5 s; depth 12.28 m; weapon nu
PASS  ga-koro-dive: running off a pad he dives in by himself, unhurt; swimming back, CLIMB pulls him out onto the pad - off the pad: dive>swim (hp 400->400); ba
PASS  ta-wahi-lava: walking into a lava river burns him by his share (1), slows him to 3.74 m/s, raises no fight; he walks back out on his own - in after 0.90 s
PASS  ta-koro-moat: dropped into the moat from the air over it, having stood on its bank, he is held up within 0.50 m of its surface; deep for him he is put bac
PASS  ta-koro-bridge: Ta-Koro's bridge carries him over the lava moat - on it at y 14.05; walked 14.95 m along it, never lower than 14.05; in lava never
PASS  po-wahi-wall: CLIMB is lit before the wall; he climbs it, hangs from its ledge and pulls up onto its top - CLIMB lit 4.75 m on; up its face: ease>climb>ha
PASS  po-wahi-ledge: jumping at the step's ledge, CLIMB in the air catches it (CLIMB lit in the air); CLIMB again pulls him up onto it - from y 21.76: lit in th
PASS  po-wahi-vault: VAULT carries him over the 1.4 m box (a vault for him); the 0.8 m box is jumped; the 3.2 m one is refused - box: vault>air>ground (vault, f
PASS  ko-wahi-wall: he climbs the ice wall onto its top - CLIMB lit 4.75 m on; up its face: ease>climb>hang>mantle>ground; on top at y 146.87 (its top 146.87) a
PASS  ko-wahi-wall:off: walking off its 8.00 m top he lands hard - ease>climb>hang>mantle>ground>air>land: a hard landing at 19.93 m/s (hard from 19)
PASS  ko-wahi-slope: the slope too steep to stand on is slid down, never faster than 15 m/s, into a run at the bottom - slide>ground over 40.73 m, 45.26 m down,
PASS  le-wahi-wall: he climbs the mossy wall onto its top - CLIMB lit 4.75 m on; up its face: ease>climb>hang>mantle>ground; on top at y 12.13 (its top 12.13) a
PASS  le-wahi-vines: the vine ladder takes him up onto a Le-Koro platform - CLIMB lit; ease>ladder>mantle>ground; at y 28.69 (its floor 28.69, 23.69 m up) after
PASS  onu-koro-ladder: a ladder of the mine takes him up to the terrace above, CLIMB lit also from right under it at the wall - CLIMB lit; walked on in under it
PASS  network-climb-ta_c01: Ta-Wahi: 15 m of rock_alpine toward north march (plateau, 14.80 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-ta_c03: Ta-Wahi: 16 m of rock_alpine toward north march (overlook, 16.30 m of the island's own ground): CLIMB lit walking at it; up it and o
PASS  network-climb-ga_c01: Ga-Wahi: 7 m of rock_alpine toward naho bay (waterview, 6.90 m of the island's own ground): CLIMB lit walking at it; up it and over 
PASS  network-climb-ga_c02: Ga-Wahi: 10 m of rock_alpine toward naho falls (waterview, 9.90 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-po_c01: Po-Wahi: 16 m of canyon_strata toward naho bay (waterview, 15.70 m of the island's own ground): CLIMB lit walking at it; up it and o
PASS  network-climb-po_c10: Po-Wahi: 20 m of canyon_strata toward tiro canyon (overlook, 20.20 m of the island's own ground): CLIMB lit walking at it; up it and
PASS  network-climb-le_c01: Le-Wahi: 14 m of basalt toward tren krom break (overlook, 14.20 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-le_c08: Le-Wahi: 21 m of basalt toward tren krom break (overlook, 21.20 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-ko_c01: Ko-Wahi: 18 m of rock_alpine toward north march (overlook, 18.30 m of the island's own ground): CLIMB lit walking at it; up it and o
PASS  network-climb-ko_c04: Ko-Wahi: 21 m of snow toward mount ihu (overlook, 20.70 m of the island's own ground): CLIMB lit walking at it; up it and over its l
PASS  network-climb-onu_c01: Onu-Wahi: 18 m of cave_rock toward onu beach (shortcut, 18.10 m of the island's own ground): CLIMB lit walking at it; up it and ove
PASS  network-climb-onu_c04: Onu-Wahi: 16 m of cave_rock toward onu beach (overlook, 16.20 m of the island's own ground): CLIMB lit walking at it; up it and ove
PASS  network-climb-kini_c01: Kini-Nui: 9 m of mossy_outcrop toward kini nui (kini, 8.80 m of the island's own ground): CLIMB lit walking at it; up it and over 
PASS  network-climb-kini_c03: Kini-Nui: 6 m of mossy_outcrop toward mount ihu (kini, 5.70 m of the island's own ground): CLIMB lit walking at it; up it and over
PASS  network-vault-ta_v01: Ta-Wahi: a stump to vault (stump, 1.59 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond 
PASS  network-vault-ga_v01: Ga-Wahi: a rock to vault (rock, 1.09 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-po_v01: Po-Wahi: a rock to vault (rock, 1.14 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-le_v01: Le-Wahi: a rock to vault (rock, 1.03 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-ko_v01: Ko-Wahi: a rock to vault (rock, 0.95 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-onu_v01: Onu-Wahi: a rock to vault (rock, 1.28 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond 
PASS  network-lateral: lateral climbing on le_c08 (21.20 m of natural rock): the stick to the side moves him across it, still climbing; then up onto its top - C
PASS  network-debug: the debug view names the survey's nearest climbs; the route list teleports - 87 entries in the route list; teleported to onu_v06; panel nam
PASS  page: no error on the page - none
42/42 passed
```

## tahu

```
PASS  hud-exploring: exploring, the exploration HUD is up (stick, JUMP, SPRINT, CLIMB, VAULT, map, pause) and nothing of the fight's - shown {"#btn-xjump":true,
PASS  hud-fight: a Bohrok 18.00 m away (within 24 m) brings the fight's HUD up at once, health, meters and cooldowns kept - engaged true (near); kept: all (hp 2
PASS  hud-back: with no enemy near, the exploration HUD comes back after 4 s, nothing reset - back after 4.02 s; kept: all
PASS  hud-hidden: a hidden button never takes a touch: at each one's place the page hits something else - fighting, at the exploration HUD's 4 places: #btn-punc
PASS  hud-touch: a touch on the exploration HUD's JUMP jumps; touches where the fight's buttons were reach none of them - JUMP touched (#btn-xjump): in the air,
PASS  ga-koro-swim: in the deep water between the pads he swims - no wall - with his hands free - modes air>swim; swam 6.60 m in 2.5 s; depth 12.30 m; weapon nu
PASS  ga-koro-dive: running off a pad he dives in by himself, unhurt; swimming back, CLIMB pulls him out onto the pad - off the pad: dive>swim (hp 340->340); ba
PASS  ta-wahi-lava: walking into a lava river burns him by his share (0), slows him to 6.81 m/s, raises no fight; he walks back out on his own - in after 0.90 s
PASS  ta-koro-moat: dropped into the moat from the air over it, having stood on its bank, he is held up within 0.48 m of its surface; deep for him he is put bac
PASS  ta-koro-bridge: Ta-Koro's bridge carries him over the lava moat - on it at y 14.05; walked 15.82 m along it, never lower than 14.05; in lava never
PASS  po-wahi-wall: CLIMB is lit before the wall; he climbs it, hangs from its ledge and pulls up onto its top - CLIMB lit 5.25 m on; up its face: ease>climb>ha
PASS  po-wahi-ledge: jumping at the step's ledge, CLIMB in the air catches it (CLIMB lit in the air); CLIMB again pulls him up onto it - from y 21.76: lit in th
PASS  po-wahi-vault: VAULT carries him over the 1.4 m box (a vault for him); the 0.8 m box is jumped; the 3.2 m one is refused - box: vault>air>ground (vault, f
PASS  ko-wahi-wall: he climbs the ice wall onto its top - CLIMB lit 5.25 m on; up its face: ease>climb>hang>mantle>ground; on top at y 146.87 (its top 146.87) a
PASS  ko-wahi-wall:off: walking off its 8.00 m top he lands hard - ease>climb>hang>mantle>ground>air>land: a hard landing at 19.93 m/s (hard from 19)
PASS  ko-wahi-slope: the slope too steep to stand on is slid down, never faster than 15 m/s, into a run at the bottom - slide>ground over 41.07 m, 45.57 m down,
PASS  le-wahi-wall: he climbs the mossy wall onto its top - CLIMB lit 5.25 m on; up its face: ease>climb>hang>mantle>ground; on top at y 12.13 (its top 12.13) a
PASS  le-wahi-vines: the vine ladder takes him up onto a Le-Koro platform - CLIMB lit; ease>ladder>mantle>ground; at y 28.69 (its floor 28.69, 23.69 m up) after
PASS  onu-koro-ladder: a ladder of the mine takes him up to the terrace above, CLIMB lit also from right under it at the wall - CLIMB lit; walked on in under it
PASS  network-climb-ta_c01: Ta-Wahi: 15 m of rock_alpine toward north march (plateau, 14.80 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-ta_c03: Ta-Wahi: 16 m of rock_alpine toward north march (overlook, 16.30 m of the island's own ground): CLIMB lit walking at it; up it and o
PASS  network-climb-ga_c01: Ga-Wahi: 7 m of rock_alpine toward naho bay (waterview, 6.90 m of the island's own ground): CLIMB lit walking at it; up it and over 
PASS  network-climb-ga_c02: Ga-Wahi: 10 m of rock_alpine toward naho falls (waterview, 9.90 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-po_c01: Po-Wahi: 16 m of canyon_strata toward naho bay (waterview, 15.70 m of the island's own ground): CLIMB lit walking at it; up it and o
PASS  network-climb-po_c10: Po-Wahi: 20 m of canyon_strata toward tiro canyon (overlook, 20.20 m of the island's own ground): CLIMB lit walking at it; up it and
PASS  network-climb-le_c01: Le-Wahi: 14 m of basalt toward tren krom break (overlook, 14.20 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-le_c08: Le-Wahi: 21 m of basalt toward tren krom break (overlook, 21.20 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-ko_c01: Ko-Wahi: 18 m of rock_alpine toward north march (overlook, 18.30 m of the island's own ground): CLIMB lit walking at it; up it and o
PASS  network-climb-ko_c04: Ko-Wahi: 21 m of snow toward mount ihu (overlook, 20.70 m of the island's own ground): CLIMB lit walking at it; up it and over its l
PASS  network-climb-onu_c01: Onu-Wahi: 18 m of cave_rock toward onu beach (shortcut, 18.10 m of the island's own ground): CLIMB lit walking at it; up it and ove
PASS  network-climb-onu_c04: Onu-Wahi: 16 m of cave_rock toward onu beach (overlook, 16.20 m of the island's own ground): CLIMB lit walking at it; up it and ove
PASS  network-climb-kini_c01: Kini-Nui: 9 m of mossy_outcrop toward kini nui (kini, 8.80 m of the island's own ground): CLIMB lit walking at it; up it and over 
PASS  network-climb-kini_c03: Kini-Nui: 6 m of mossy_outcrop toward mount ihu (kini, 5.70 m of the island's own ground): CLIMB lit walking at it; up it and over
PASS  network-vault-ta_v01: Ta-Wahi: a stump to vault (stump, 1.59 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond 
PASS  network-vault-ga_v01: Ga-Wahi: a rock to vault (rock, 1.09 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-po_v01: Po-Wahi: a rock to vault (rock, 1.14 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-le_v01: Le-Wahi: a rock to vault (rock, 1.03 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-ko_v01: Ko-Wahi: a rock to vault (rock, 0.95 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-onu_v01: Onu-Wahi: a rock to vault (rock, 1.28 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond 
PASS  network-lateral: lateral climbing on le_c08 (21.20 m of natural rock): the stick to the side moves him across it, still climbing; then up onto its top - C
PASS  network-debug: the debug view names the survey's nearest climbs; the route list teleports - 87 entries in the route list; teleported to onu_v06; panel nam
PASS  page: no error on the page - none
42/42 passed
```

## dreadnought

```
PASS  hud-exploring: exploring, the exploration HUD is up (stick, JUMP, SPRINT, CLIMB, VAULT, map, pause) and nothing of the fight's - shown {"#btn-xjump":true,
PASS  hud-fight: a Bohrok 18.00 m away (within 24 m) brings the fight's HUD up at once, health, meters and cooldowns kept - engaged true (near); kept: all (hp 4
PASS  hud-back: with no enemy near, the exploration HUD comes back after 4 s, nothing reset - back after 4.02 s; kept: all
PASS  hud-hidden: a hidden button never takes a touch: at each one's place the page hits something else - fighting, at the exploration HUD's 4 places: #btn-punc
PASS  hud-touch: a touch on the exploration HUD's JUMP jumps; touches where the fight's buttons were reach none of them - JUMP touched (#btn-xjump): in the air,
PASS  ga-koro-swim: in the deep water between the pads he swims - no wall - with his hands free - modes air>swim; swam 5.37 m in 2.5 s; depth 12.24 m; weapon nu
PASS  ga-koro-dive: running off a pad he dives in by himself, unhurt; swimming back, CLIMB pulls him out onto the pad - off the pad: dive>swim (hp 600->600); ba
PASS  ta-wahi-lava: walking into a lava river burns him by his share (0.7), slows him to 3.08 m/s, raises no fight; he walks back out on his own - in after 1.10
PASS  ta-koro-moat: dropped into the moat from the air over it, having stood on its bank, he is held up within 0.50 m of its surface; deep for him he is put bac
PASS  ta-koro-bridge: Ta-Koro's bridge carries him over the lava moat - on it at y 14.05; walked 11.43 m along it, never lower than 14.05; in lava never
PASS  po-wahi-wall: CLIMB is lit before the wall; he climbs it, hangs from its ledge and pulls up onto its top - CLIMB lit 4.15 m on; up its face: ease>climb>ha
PASS  po-wahi-ledge: jumping at the step's ledge, CLIMB in the air catches it (CLIMB lit in the air); CLIMB again pulls him up onto it - from y 21.76: lit in th
PASS  po-wahi-vault: VAULT carries him over the 1.4 m box (a leap for him); the 0.8 m box is jumped; the 3.2 m one is refused - box: vault>ground (leap, feet up
PASS  ko-wahi-wall: he climbs the ice wall onto its top - CLIMB lit 4.15 m on; up its face: ease>climb>hang>mantle>ground; on top at y 146.87 (its top 146.87) a
PASS  ko-wahi-wall:off: walking off its 8.00 m top he lands hard - ease>climb>hang>mantle>ground>air>land: a hard landing at 19.93 m/s (hard from 19)
PASS  ko-wahi-slope: the slope too steep to stand on is slid down, never faster than 15 m/s, into a run at the bottom - slide>ground over 41.76 m, 46.24 m down,
PASS  le-wahi-wall: he climbs the mossy wall onto its top - CLIMB lit 3.59 m on; a jump to its ledge (within his reach): hangJump>hang>mantle>ground; on top at 
PASS  le-wahi-vines: the vine ladder takes him up onto a Le-Koro platform - CLIMB lit; ease>ladder>mantle>ground; at y 28.69 (its floor 28.69, 23.69 m up) after
PASS  onu-koro-ladder: a ladder of the mine takes him up to the terrace above, CLIMB lit also from right under it at the wall - CLIMB lit; walked on in under it
PASS  network-climb-ta_c01: Ta-Wahi: 15 m of rock_alpine toward north march (plateau, 14.80 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-ta_c03: Ta-Wahi: 16 m of rock_alpine toward north march (overlook, 16.30 m of the island's own ground): CLIMB lit walking at it; up it and o
PASS  network-climb-ga_c01: Ga-Wahi: 7 m of rock_alpine toward naho bay (waterview, 6.90 m of the island's own ground): CLIMB lit walking at it; up it and over 
PASS  network-climb-ga_c02: Ga-Wahi: 10 m of rock_alpine toward naho falls (waterview, 9.90 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-po_c01: Po-Wahi: 16 m of canyon_strata toward naho bay (waterview, 15.70 m of the island's own ground): CLIMB lit walking at it; up it and o
PASS  network-climb-po_c10: Po-Wahi: 20 m of canyon_strata toward tiro canyon (overlook, 20.20 m of the island's own ground): CLIMB lit walking at it; up it and
PASS  network-climb-le_c01: Le-Wahi: 14 m of basalt toward tren krom break (overlook, 14.20 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-le_c08: Le-Wahi: 21 m of basalt toward tren krom break (overlook, 21.20 m of the island's own ground): CLIMB lit walking at it; up it and ov
PASS  network-climb-ko_c01: Ko-Wahi: 18 m of rock_alpine toward north march (overlook, 18.30 m of the island's own ground): CLIMB lit walking at it; up it and o
PASS  network-climb-ko_c04: Ko-Wahi: 21 m of snow toward mount ihu (overlook, 20.70 m of the island's own ground): CLIMB lit walking at it; up it and over its l
PASS  network-climb-onu_c01: Onu-Wahi: 18 m of cave_rock toward onu beach (shortcut, 18.10 m of the island's own ground): CLIMB lit walking at it; up it and ove
PASS  network-climb-onu_c04: Onu-Wahi: 16 m of cave_rock toward onu beach (overlook, 16.20 m of the island's own ground): CLIMB lit walking at it; up it and ove
PASS  network-climb-kini_c01: Kini-Nui: 9 m of mossy_outcrop toward kini nui (kini, 8.80 m of the island's own ground): CLIMB lit walking at it; up it and over 
PASS  network-climb-kini_c03: Kini-Nui: 6 m of mossy_outcrop toward mount ihu (kini, 5.70 m of the island's own ground): CLIMB lit walking at it; up it and over
PASS  network-vault-ta_v01: Ta-Wahi: a stump to vault (stump, 1.59 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond 
PASS  network-vault-ga_v01: Ga-Wahi: a rock to vault (rock, 1.09 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-po_v01: Po-Wahi: a rock to vault (rock, 1.14 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-le_v01: Le-Wahi: a rock to vault (rock, 1.03 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-ko_v01: Ko-Wahi: a rock to vault (rock, 0.95 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond - 
PASS  network-vault-onu_v01: Onu-Wahi: a rock to vault (rock, 1.28 m over the ground about it): VAULT lit walking at it; carried over it onto the ground beyond 
PASS  network-lateral: lateral climbing on le_c08 (21.20 m of natural rock): the stick to the side moves him across it, still climbing; then up onto its top - C
PASS  network-debug: the debug view names the survey's nearest climbs; the route list teleports - 87 entries in the route list; teleported to onu_v06; panel nam
PASS  page: no error on the page - none
42/42 passed
```

