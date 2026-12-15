kini_c03: Super Tahu at Kini-Nui's 6 m rock face (the in-game network check,
tests/integration/traversal/locations.spec.cjs --fighter=tahu --only=network-climb-kini_c03).
The write-up: design/mata-nui/MATA_NUI_CORRECTIVE_PASS.md, "Defects found and fixed along the way"
and the limitation "Pushing on past a summit".

273-*  dist-273: the build before the fix d12ca32.
  273-tahu-network-stick-held.txt  the whole network check, the stick held on after the pull-up (the check as it
                                   was then): 22/23 pass; kini_c03 FAIL, mantle>ground>slide>air>land>ground,
                                   2.49 m under his start
  273-stick-held-climbing.jpg      on the face
  273-stick-held-top.jpg           the end: below the face, back over its brink
  273-tahu-kini_c03-let-go.txt     kini_c03 alone, the stick let go at the pull-up (the check as it is now): FAIL,
                                   mantle>ground>air>land>ground, 0.10 m over his start: the pull-up itself put
                                   him back over the brink (the defect fixed in d12ca32)
  273-let-go-climbing.jpg, 273-let-go-top.jpg

274-*  dist-274: the final build, the APK's web files (d12ca32's code).
  274-tahu-kini_c03-stick-held.txt kini_c03 with the stick held on after the pull-up (the old check): FAIL,
                                   mantle>ground>slide>air>land>ground, 2.56 m under his start. The pull-up is
                                   fixed; pushing on from the top, the ground a step on slides him back over the
                                   brink: the limitation "Pushing on past a summit"
                                   (tools/matanui/climbholdon.mjs)
  274-stick-held-climbing.jpg, 274-stick-held-top.jpg

273-let-go-climbing.jpg and 274-stick-held-climbing.jpg are the same picture, byte for byte: both are runs of this
one check on a fresh page, the run is deterministic, and the two builds' code differs only in the pull-up's gate, so
the climb up the face is frame for frame the same until the pull-up. The full network runs start this climb later on
a page that has already run other checks, so their shots differ.

The same climb with the check as it is now (the stick let go at the pull-up), on dist-274: PASS, 6.09 m up, on
the top - ../tahu-network.txt and ../tahu-network-climb-kini_c03-climbing.jpg, ../tahu-network-climb-kini_c03-top.jpg.
