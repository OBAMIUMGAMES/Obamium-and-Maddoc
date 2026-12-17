# Art Review 2 -- Le-Wahi (le9, pass 2)

Reviewer: art-director. Date: 2026-12-17.
Inputs: `production/qa/evidence/reborn/le9/compare_le_{eye,eye2,medium,aerial}.jpg` (le8 left, le9 right); full renders
`le9/le_{eye,eye2,medium,aerial,kanae}.png`; asset sheet `contact-sheets/rainforest_understory.jpg` (secondary evidence only);
`po-wahi/art-review-1.md` section 3 (L1-L8); `le-wahi/visual-direction.md` sections 3, 4 and 6 (palette, numeric targets, reject
criteria R1-R13).
Screen locations are approximate pixel ranges on the 1280x720 full-size renders (x from left, y from top).
Caveat: the renders come from the software-GL container. Aliasing and speed are ignored. Everything flagged below is a
shape, material, placement or lighting problem, and each one would also appear on a GPU.

---

## 0. Bottom line

Pass 2 is a real improvement at **near range, eye level**. The off-biome scans are gone: no white posts, pink stones or grey
anthurium patches. For the first time the floor carries recognisable rainforest species (wild banana, ginger, ground ferns).
Everything **beyond about 15 m** is still unsolved, and from the air it got slightly worse.
- At eye level the forest reads as a **botanical park**. The floor is lit as brightly as the canopy tops. Plants sit apart on
  bare taupe ground, each in its own spot. Trees are lollipops on straight poles. About 20% of the frame is open sky.
- From the air it reads as **a tray of cauliflower or cotton balls**. The crowns are equal-size domes in visible rows, with dark
  ground between them. There are no emergents and no treefall gaps. The new 7-sub-dome impostors read as clay, not leaves.
- None of the 5 frames shows a strangler fig, a liana or an epiphyte.

The owner's complaint ("heightmap with procedurally distributed assets") still holds at medium and aerial range. Against the
project's own reject list (`visual-direction.md` section 6) the set still fails R3, R4, R5, R7, R9, R12 and R13.

---

## 1. Verdicts on review-1 items L1-L6

| Item | Verdict | Reason (what is visible, where) |
|---|---|---|
| **L1** Canopy uniform, no emergent layer | **NOT FIXED** | le_aerial: still one even carpet of near-equal domes. No crown stands above the roof and no treefall gap is visible. The lower-left (x 0-500, y 430-720) shows orchard-like diagonal rows. The silhouette has arguably regressed, because sub-dome crowns read as cauliflower. |
| **L2** Aerial colour one dark green | **IMPROVED (minor)** | le_aerial: per-blob value variation exists, and a lime band appears lower-left. But about 90% of the land is still one dark green. The lime shows as a regional band, not as individual crowns. No bronze or flowering crown is readable. There is no haze over land toward the far ridge. |
| **L3** Floor: no understory, felt ground, horn logs | **IMPROVED** | le_eye: the horn logs, white posts and pink stones are gone, and banana, ginger and ground ferns are present. But the floor is still one flat taupe plane with sparse chip decals, and the plants are spaced like a nursery bed. There is no 2-6 m screening layer, so the sightline is 60 m or more. Logs read as black bars (x 480-560, y 490-515; x 1060-1210, y 465-505). |
| **L4** LOD proxy vs hero tree clash | **NOT FIXED** | le_medium left (x 0-330, y 110-400): smooth clay blobs still sit directly beside leaf-card trees. A checker grid is visible on them again (x 70-170, y 115-170; x 0-40, y 160-210). le_kanae mid band (x 0-500, y 230-460): clay domes sit right behind card trees, so the handover is a hard style seam. |
| **L5** Bare antler forks, thin poles | **IMPROVED** | le_eye: crowns now clothe the forks; the Y-fork at x 420-520, y 60-200 is acceptable. le_medium still shows two thin poles with lone leaf tufts poking above the roof (x 715-790, y 45-90), which is the exact L5 defect, plus bare grey Y-forks (x 480-560, y 150-260). le_eye2 trunks are saturated ochre, untapered cylinders. |
| **L6** Buttresses repetitive and pale, no strangler fig | **IMPROVED** | le_eye: the damp foot is darker and the flare heavier. But the base reads as one smooth bell skirt with a single tall straight fin (x 675-700, y 205-480) that looks like a board nailed to the trunk. There are no deep recesses between planks, no surface root runners and no root mat. The same mesh repeats at x 400-480 (background) in the same frame. **No strangler fig exists in any of the 5 renders.** |

L7 (water) and L8 (light) were not in this pass's scope. Both still fail. See D1 and D14, which matter for the benchmark decision.

---

## 2. Pass-2 claims checked against the pictures

| Claim | Visible? | Finding |
|---|---|---|
| New understory species (tree ferns x2, ginger, wild banana, ground-fern rosettes) | Partly | Banana (le_eye x 0-200, y 440-720; x 280-460, y 600-720) and ginger (x 870-980, y 450-580; x 1010-1230, y 470-690) read correctly. **Tree ferns read as young coconut palms** (le_eye x 320-370, y 410-520). The asset sheet confirms this: smooth pale trunk, no fibrous stem, no skirt of dead fronds, no lacy bipinnate arch. |
| Ground-fern rosettes replace the scan that went grey at far LOD | Yes | No grey rosettes at range in le_eye (x 1150-1280, y 465-495). **Fixed.** |
| Fallen logs with snapped ends, stubs, epiphytic ferns | Not verifiable in game | At every in-game distance they are dark horizontal bars. The asset sheet shows a pale, thin (about 0.4-0.5 m), short, clean-ended cylinder with peg stubs. It reads as a peeled pole: not snapped, no moss. The target is 15-35 m long and 1-2 m in diameter (visual-direction section 4). |
| Lighter fallen-log bark (no damp-foot darkening) | Contradicted in game | In le_eye and le_medium the logs read near-black. On the asset sheet they read bleached. The problem is lighting and contact (no sky-fill on the lit top, no moss), not albedo. |
| Leaf-litter patches | Yes, weak | Sparse flakes, lighter than the ground (le_eye x 380-700, y 580-700; le_eye2 x 470-640, y 590-710). They read as wood shavings or paper chips on sand, not as a litter layer. |
| Removals (snags, anthurium, shrub/pebble/root scans) | Yes | Confirmed: le8 le_eye white posts (x about 150 and 400) are gone, the le8 le_eye2 white post (bottom right) is gone, and so are the pink stones. **Fixed.** |
| Kapok buttresses thicker, concave, damp foot, lichen, moss | Partly | The damp foot is visible. Concave sweep, lichen and moss cannot be read at 15-25 m. A close-up is needed (section 8). |
| Impostors = 7 sub-domes, value variation, normals, -20% saturation | Yes, and this is the new problem | It produces spherical, smooth, clay-like shading with no leaf breakup (le_aerial, le_kanae). See D5. |
| Foliage kept on every limb at LOD1/2 | Mostly | Two exceptions in le_medium (L5 row). |
| Cost 862k tris / 910 draws | -- | Triangles -19%, draws +31%. See section 8. |

---

## 3. New defects (and persisting ones newly visible)

**D1. Understory lit like open ground (le_eye whole lower half; le_eye2 right half).** The floor, ferns and gingers are as bright
as the canopy tops. No canopy shadow reaches the floor, there is no dapple, and the plants cast no shadows. The visual-direction
target is floor luminance at 3-6% of canopy-top luminance, with 6-10% of the floor in sun-flecks. This is now the single biggest
"park, not rainforest" tell. It also makes every bright yellow-green rosette glow like a planted ornamental.

**D2. Too much sky at eye level (le_eye top-centre x 250-900, y 0-230, about 20% of the frame; sun disc at x 760-860, y 0-40).**
Inside deep rainforest at 1.7 m eye height, sky is under 5% of the view and only appears as fragments. Causes: the canopy is too
low and too small, crowns are spaced apart, and the 8-22 m subcanopy is missing.

**D3. Lollipop subcanopy (le_eye x 780-1010, y 100-450: round dark crown on one straight bare pole; the same type at x 1060-1280).**
Each tree is a single trunk, a single ball and empty air beneath it. This is the arboretum silhouette. Real subcanopy trees are
slender and leaning, with small irregular crowns, and they are mixed with palms and saplings.

**D4. Nursery-bed spacing (le_eye ferns at about x 250, 450, 560, 600, 680, 750 along y 480-640; le_eye2 slope x 0-400, y 220-470).**
Each plant stands isolated on bare ground at a near-regular 2-3 m interval, all the same size and value. This fails R5. Real
herb layers grow in clumps and drifts that follow light and moisture, with 50-70% floor cover (visual-direction section 4).

**D5. Clay / cauliflower impostors (le_aerial throughout; le_kanae x 240-830, y 130-380).** The smooth spherical shading has no
leaf breakup and the outlines are perfectly round. It reads as stylised moss balls, which is a different art style from the
semi-real leaf-card trees in front of it. Genshin's Sumeru and Horizon's jungles both keep a ragged, leafy crown outline at
distance. The 7-blob union adds lumps but never raggedness. This is borderline R1.

**D6. Visible ground between crowns from above (le_aerial, especially x 600-1000, y 250-450 and the lower-left rows).** Dark
lanes separate almost every crown, which fails R3 (bare ground under 5%; canopy cover 85-95%). The steep slope (x 550-920,
y 480-720) and the crater-rim fan (x 380-480, y 320-420) are bare, smooth grey-brown and have no rock structure. In this climate
only near-vertical faces stay bare.

**D7. Checker grid on proxy blobs (le_medium x 70-170, y 115-170 and x 0-40, y 160-210).** A visible green lattice texture,
either a debug pattern, a dither or an atlas seam. It is new in le9; the le8 blobs were plain.

**D8. Temperate-autumn crown (le_medium top-right x 810-1200, y 0-170, about 12% of the frame).** A fully saturated orange crown
reads as a New England maple. Tropical flush is red-pink-bronze new growth on part of a crown, over mostly green, at lower
saturation. It also breaks the saturation budget (accents at most 10% of the frame).

**D9. Blue-black band on the hillside (le_eye2 x 0-620, y 190-410).** It also appears in le8. It is either sky-specular on steep
terrain (roughness too low) or an unlabelled channel with no banks. Either way it reads as a strip of night sky painted on the
slope. Identify it before any other terrain work.

**D10. Slope texture smear and ground-value split (le_eye2 x 0-450, y 380-620).** The terrain albedo stretches into diagonal
streaks on the steep slope, which shows planar projection. The flat floor in le_eye is light taupe and the slope in le_eye2 is
charcoal. The two shots show no shared "litter" ground identity.

**D11. Trunk colour and form (le_eye2 x 780-980 full height; x 590-650; x 450-500).** Saturated ochre with uniform bark tiling and
almost no taper. This is the exact pole-tree look the visual-direction bans ("never the saturated brown ... grey/tan and
lichen-streaked"). No moss on the wet side, and no epiphytes or lianas in any of the 5 frames (R7). Lianas are the cheapest and
most iconic jungle cue, and both the Genshin and Horizon references lean on them heavily.

**D12. Understory plants standing in the river (le_medium x 850-890, y 540-580; x 1190-1220, y 595-615; moderate confidence).**
Herb clumps appear to stand in open water. The scatter ignores the waterline.

**D13. Wild banana and ginger anatomy (le_eye x 1030-1230, y 480-690; asset sheet).** Stems are thin, pale, smooth sticks and
banana leaves are whole. A real *Musa* has a thick green-brown sheathed pseudostem, leaves shredded into strips by wind and
brown dead leaves hanging down the stem. Leaf shredding is the identifying silhouette.

**D14. River water still slate-blue with a uniform white rim (le_medium x 0-1280, y 410-720; rim x 700-1280, y 540-620).**
`ENV-BENCHMARK-1.md` records L7 as done (tannin olive / tea-black). This frame does not show that. Either the change is not in
this river or the reflection overpowers it. This is a documentation and evidence mismatch, not a new request.

**D15. Impostor-to-card handover in le_kanae (x 0-500, y 230-460).** A bright, smooth green blob (x 0-90, y 400-450) sits
directly beside card trees. Foreground cards on the right are uniform in size and saturation. Possible thin horizontal line
across the sky at y about 22 (x 0-940). Low confidence; check it at full resolution.

**D16. Toy trees on islets (le_aerial x 270-345, y 65-100).** A row of identical small trees. This fails R5 at the coast, and the
strand vegetation (pandanus, leaning coastal trees) is missing.

---

## 4. Reject-criteria check (visual-direction section 6) on le9

| R | Status | Evidence |
|---|---|---|
| R1 umbrella / blob crowns | Borderline | Impostor domes (D5) |
| R2 single species | Pass | le_medium mixes crown shapes and tones |
| R3 ground visible from above | **Fail** | D6 |
| R4 understory strata and 3 ground materials | **Fail** | One ground material plus chips (D10, D4) |
| R5 even spacing | **Fail** | D4, aerial rows, D16 |
| R6 anatomy | Borderline | Kapok fin and bell (L6); untapered trunks (D11) |
| R7 clean vinyl (no lianas/epiphytes/moss) | **Fail** | D11 |
| R8 hue/value | Borderline | Flat taupe floor; floor value equals canopy value (D1) |
| R9 light | **Fail** | No dapple, shafts or rim (D1) |
| R10 water margin | Borderline | Straight uniform rim (D14) |
| R11 cards / LOD pop | **Fail** | Checker and style seam (D7, L4) |
| R12 distant read | **Fail** | Individual domes on dark ground (D5, D6) |
| R13 gaps / logs / root plates | **Fail** | No treefall gaps or root plates; logs unreadable |

---

## 5. Next 5 fixes, ranked by visual return per cost

**1. Canopy light mask: darken and dapple everything under the roof. Cost: low-mid. Return: very high (le_eye, le_eye2, every
ground shot).**
- Bake a top-down canopy-density texture per streamed sector from the placement data (R8, 1 texel per 1-2 m).
- In the terrain, foliage, trunk and log shaders, below local canopy-top height, multiply direct sun by the mask. Threshold it so
  6-10% of the floor gets sun-fleck holes 2-6 m wide with soft edges, and add a slow low-frequency noise sway.
- Scale ambient/sky fill by depth under canopy, so floor value lands at about 0.06-0.15 and is never black (`#14281F` floor
  minimum).
- Keep the back-lit translucency term on fronds so plants inside a fleck glow.
- Add 2-4 additive, depth-faded shaft meshes only at real gaps.
- No extra shadow cascades, so it is mobile-safe. This also fixes the "black logs" for free: logs in flecks get top light.

**2. Leaf litter as the base ground material, plus contact AO. Cost: low. Return: high.**
- Replace the taupe albedo with a CC0 forest-floor litter scan set as terrain layer 0: albedo + normal + packed roughness/AO,
  about a 2 m tile, swatches from visual-direction `#8A6A3A / #6E4F2E / #3E2E22`.
- Height-blend moss into hollows and wet mud along drainage.
- Add a 20-40 m macro variation noise to kill tiling.
- Use triplanar above about 35 deg slope (fixes D10, and probably D9 once roughness is 0.9 or higher on soil).
- Put contact darkening (0.3-0.5 over the first 0.3-1 m) under every trunk, log and clump, through the splat or a shared AO decal.
- The existing litter patches then become accents (shed fronds, palm sheaths, fallen fruit), not the litter itself.

**3. Understory structure: clusters, a 2-6 m screening layer and lianas, with draws merged. Cost: mid. Return: high.**
- Placement by a cluster process (Thomas/Matern): cluster centres follow the light mask from fix 1 (more growth in flecks and
  gaps) and moisture. Each cluster has 4-15 members within 1.5-4 m, scaled 0.6-1.5x, with 30-50% open litter between clusters.
- Add a screening layer of saplings, rattan/fan palms and **rebuilt** tree ferns at 2-6 m. Tree fern spec: dark fibrous trunk
  0.15-0.3 m thick, a skirt of dead brown fronds and a lacy arching crown, 3-8 m tall.
- Density target: the eye-level sightline is 20-35 m except along paths and the river.
- Lianas: low-sided spline tubes on one shared material, looping from about 1 in 3 canopy trees, plus 1-2 hanging rope strands
  per hero tree.
- Shred the banana leaves with an alpha strip mask and add hanging dead leaves (D13).
- Clip scatter at the waterline (D12).
- **Pay for it:** merge all small understory kinds into one MultiMesh per sector per LOD tier, on a shared frond-atlas material,
  with the variant chosen by merged-mesh sub-ranges or instance custom data. This is the stated next cost task. It must land with
  this fix, not after it.

**4. Close the roof from above: emergents, gaps and leafy impostors. Cost: mid-high. Return: high (le_aerial, le_kanae,
le_medium, every traversal vista).**
- (a) Enlarge crown radius or reduce spacing so neighbouring crowns overlap 10-20%. Add a cheap under-roof shell per sector (a
  low heightfield at about 70% canopy height, dark crown-atlas material) so any gap reads as shadowed foliage, not soil.
- (b) Break the rows. The placement is almost certainly a jittered grid with too little jitter. Move to blue-noise or jitter of
  at least 0.5 cell, and fix the islet rows too.
- (c) Emergents at 5-9 per hectare and 1.5-2x canopy height (kapok tiered or flat crown, dipterocarp dome), plus treefall gaps
  over 8-12% of the area, with lime pioneer regrowth.
- (d) Rebuild impostors from the real leaf-card trees: a multi-view or octahedral atlas (albedo + normal, 256-512 px per view per
  type, one material per biome), or at minimum alpha-cut leaf-atlas cards around the dome so the outline is ragged.
- (e) Remove the checker (D7). Move the card-to-impostor handover to where the impostor is under about 40 px tall.

**5. Colour pass to the locked palette. Cost: low. Return: medium.**
- Bark to the visual-direction swatches (kapok grey-green `#8E8F7A`, dipterocarp grey-tan `#A59D8C`), with vertical lichen
  streaks and moss on the wet side.
- Replace the orange crown with partial bronze-red flush on at most 3% of crowns, below S 0.55.
- Put understory greens one value step under subcanopy greens.
- Add blue-green humid haze (`#BFD6D8`) over land in aerial shots, so far ridges separate by 15-20% value.

**Not in the top 5 but required before benchmark sign-off:** a hero pass that adds a **strangler fig** and a **second kapok
variant**. The kapok needs 5-8 separated plank buttresses with deep recesses, a curved top edge that fades into the bole at 8-12 m,
and 3-6 sinuous surface roots, 10-25 m long, that dive and re-emerge. Mirror and non-uniformly scale instances so no two read the
same in one frame. This costs more than fixes 1-5 and returns most on landmarks and Le-Koro.

---

## 6. Is Le-Wahi le9 acceptable as the artistic quality benchmark? **No.**

The near-field species set is the only part worth copying today. Propagating le9 would export the park-floor lighting, the
clay impostors and the row placement to Ga, Ta, Ko and Onu. Those are the three exact tells the owner rejected.

Conditions for re-submission as benchmark:
1. Fixes 1-4 are implemented and re-rendered from the same 5 cameras. Add the required review shots that are still missing:
   canopy-level, kapok base close-up at about 6 m, fallen log at about 4 m, lake root composition, and dusk.
2. No hard fail on R3, R4, R5, R7, R9, R11, R12 or R13.
3. Measured on the frame: eye-level floor luminance at most about 15% of canopy-top luminance, and sky at most 8% of a
   deep-forest eye-level frame.
4. At least one strangler fig and two kapok variants in the eye-level set.
5. Cost: draws and triangles at eye level are back inside a device-measured budget agreed with technical-artist (S24 / Tab S9 FE).
   A benchmark that cannot ship on the target phone is not a benchmark. I hold the condition; technical-artist owns the number.

**Can be propagated now:** the CC0 frond-atlas pipeline for understory kinds, the rule "remove any scan whose far LOD collapses",
per-crown tone shared between cards and impostors as a principle, and the darker damp foot on standing trunks.
**Must not be propagated:** the 7-sub-dome impostor style, the taupe ground, the current under-canopy lighting, the tree-fern mesh
and the log mesh.

---

## 7. Working -- keep

- The species set at eye level: wild banana leaves and ginger clumps read as rainforest at a glance (le_eye foreground).
- The scan cleanup: the frame no longer contains foreign objects.
- le_medium crown variety: tiered, domed, lime, olive and dark crowns are mixed. It is still the best Le frame.
- The near bark texture on le_eye2 (relief and fissures). Only the hue and the cylinder form need work.
- The triangle reduction (1.06M to 862k) while adding understory, which is the direction review 1 asked for.

---

## 8. Concerns and open items

- **Draw count +31% (695 to 910 at eye level).** This is a mobile concern, not an art defect. Fix 3 must merge understory kinds;
  route it to technical-artist. Triangles are still 862k at eye level, which is high for the phone class. No FPS is claimed,
  pending device capture.
- The log, buttress lichen/moss and snapped-end claims could not be verified from the current cameras. The close-ups are needed.
- D9 (blue band) and D15 (sky line) need identification before anyone fixes them.
- D14: `ENV-BENCHMARK-1.md` says L7 is done, but le_medium does not show it. The evidence and the doc disagree.
- Reference photos have still not been checked against a collected set. This review is from knowledge of Daintree, Borneo and
  Amazon structure and of the visual-direction targets.
