# Ta-Koro performance regression: checkpoint and log

Brief: the owner's "CRITICAL PERFORMANCE REGRESSION - TA-KORO INTEGRATION" (7-10 FPS near Ta-Koro on a Galaxy Tab S9 FE,
Mali-G68, 1316 x 823 drawn, ladder 9/9, Q 55 %, GPU timer unavailable, CPU 12-13 ms a frame against 98-140 ms frames).

- Start: 0.31.0 (versionCode 41), commit 0077c88. Local tag `checkpoint/pre-perf-regression-0.31.0` (never pushed).
- Last build before the new Ta-Koro: 0.30.0 (commit 2541464); its APK's web files are unpacked in the scratchpad for A/B.
- No Android device is attached to this environment: every timing here is headless Chromium on SwiftShader (a CPU
  rasteriser). It ranks costs; it is not a Mali-G68's frame time.

## Plan (tasks PR 0-6)

| Step | What | State |
|---|---|---|
| PR 0 | Checkpoint; audit the overlay, the ladder, the renderer; A/B harness at 1316 x 823 | done |
| PR 1 | Measure each subsystem; confirm root causes | done (run3, T1-T4, run9); 0.30.0 vs 0.31.0 in the report |
| PR 2 | Resolution scaling and the quality ladder | done in source; checked in the built game |
| PR 3 | Targeted rendering fixes | done: draw order (villages, props blocks, rocks), filtering cap, the ground's grain |
| PR 4 | Overlay fixes; diagnostic build (on-device A/B lab, results shared from the device) | done: the lab and the debuggable build, in the 0.31.1 APK |
| PR 5 | Streaming, memory, fast travel | done: the fast-travel fix, memory, the specs on the final build and on 0.31.0 |
| PR 6 | Budgets, report, docs, APK, commits, push | done: runs 8-12, the report and docs, APK 0.31.1 (vc 42) |

## Log

- PR 0. Audit so far:
  - Resolution: the ladder's two resolution rungs only lower a cap on devicePixelRatio (1.5 -> 1.25 -> 1.0;
    `CONFIG.perf.levels.pixelRatio`, main.js applyPixelRatio). The floor is 1.0, the CSS size: on the tablet that is
    1316 x 823 = 1.08 MP, the overlay's figure at 9/9. On the S24 (CSS 780 x 360) the same floor is 0.28 MP. The
    tablet draws 3.9 x the S24's pixels at every rung and cannot go lower.
  - Ladder rungs: `lod` scales only the props' distances; the new village's levels ignore every rung but `effects`.
    The island's quality (Q 55 %) only shortens the ground texture's detail fade and the grass's reach.
  - Overlay: "bound gpu" is boundBy()'s inference (late frames while the main thread's time is under 75 % of the
    interval), not a measurement; the GPU timer (EXT_disjoint_timer_query_webgl2) is absent in the tablet's WebView.
    CPU = the whole JS frame (input, update, render calls); WebGL calls queue, so 13 ms CPU against 98-140 ms frames
    puts the wait after the main thread: the GPU, the WebView's GPU thread or the compositor.

- PR 2. Resolution (src/js/perf/resolution.js, tests/unit/perf/resolution.test.mjs): the full-quality buffer is the
  smallest of the screen's device pixels, 1.5 px a CSS px, and a budget of 0.66 MP (the S24's 1170 x 540); the
  ladder's three resolution rungs scale both sides by 0.85, 0.72, 0.6 (72 %, 52 %, 36 % of the pixels), floor
  360 px tall. Tablet: 1974 x 1234 (2.44 MP) -> 1027 x 642 (0.66 MP) at full quality, 616 x 385 at the top rung.
  S24 unchanged (1170 x 540). The rung test was watched failing on the old rule before it passed.
- PR 2/4. Overlay: a `res` line (scale, full-quality buffer, screen, dpr); the buffer line gives MP; without a GPU
  timer it says "GPU timer n/a, off-thread <frame - CPU> ms" and marks `bound` as a guess.
- PR 3. Village LOD on the ladder's lod rung (village.js setPerf: levels' distances x lod; the last level's reach
  kept). Test watched failing first.
- PR 3. Draw order (matanui.js setDrawOrder; CONFIG.matanui.drawOrder.villages = -1): three sorts opaque meshes by
  material before distance; the terrain's material is created first (matanui.js line 93 against the village's at
  112), so in 0.31.0 the terrain under Ta-Koro's paving, walls and cliffs was shaded and then covered. The village's
  opaque meshes now carry renderOrder -1 (their group stays 0, so the flames keep their place among see-through
  things). In the built game at the fast-travel arrival: village items 31, all before the first of 41 terrain items;
  with the order off the terrain starts at item 12 and the village ends at 84. Its cost on a Mali GPU is not
  measured here: the lab's 'order' switch measures it on the device.
- PR 4. The Ta-Koro lab (pause menu, TA-KORO LAB; CONFIG.perf.bench.lab; perf/benchmark.js multi-stop A/B): four
  stops (fast-travel arrival, court, lava falls, beach facing the village), the arrival's frames kept apart, 16
  views each (village, villagefx, villagelod, terrain, terraindetail, aniso, order, water, props, cover, shadowpass,
  res85/72/60, lowq), the base view again at each stop's end (drift reported, deltas taken against the base drawn
  straight between the two). Report: COPY / SHARE, kept in storage. Unit tests: 15 in benchmark.test.mjs.
- PR 1. Draw order measured (perflab `--ratio=1`: every build on the same 1316 x 823 pixels, 7 frames, median; fix
  build, `drawOrderOff` = ALL of the order off, three's own: the grass's and props' order too, which 0.31.0 already
  had - so not exactly 0.31.0's frame; corrected below): bridge 540 ms against 929 (-42 %), gate 753 against
  1,322 (-43 %), court 659 against 967 (-32 %), approach 799 against 1,004 (-20 %); the beach (Ta-Koro 250 m off) no
  gain within the +-10 % noise. In the fix the terrain's own cost at the gate, court and bridge is within noise: the
  village's paving, walls and cliffs now hide it before it is shaded. 0.30.0 had the same fault with the old village
  (structures are not in `drawOrder`), and the lava was already ordered before the ground in 0.30.0 (`LV.order`).
- PR 1. Ta-Koro's own material is light: at most three texture reads a pixel (colour, the rock layers' broad
  variation, relief) and one light. The six lava falls are one opaque mesh (992 triangles); the 51 fires one
  additive instanced draw (268 triangles in view), no lights.
- Re-run: `node tools/matanui/perflab.cjs --dist=<build> --ratio=1 --frames=7 --scales=1,0.5 --only=<scenes>
  --kinds=<kinds> --json=<out>`; the three builds were dist/ (0.31.0), the fix build, and 0.30.0's APK unpacked.
- Check: tests/integration/world/ta-koro-perf.spec.cjs at the tablet's screen (1316 x 823 @1.75). Fix build: 12/12
  PASS (buffer 1027 x 642; rungs 873 x 546, 739 x 462, 616 x 385 = 72.3 %, 51.8 %, 36.0 %; canvas and HUD stay
  1316 x 823 CSS; the overlay reports each buffer; village before terrain). On 0.31.0 (dist/): FAIL buffer
  (1974 x 1234), FAIL rungs (cannot step), FAIL order (terrain from item 39, village to 111) - the checks see the faults.

- Review (an independent agent read the lab and fix; every finding checked in the code, all fixed):
  1. The lab measured before its own levels were applied (the island's quality drifted 0.55 -> 1 over the first
     views): startBench now applies them and snaps the quality first. `benchShown` reset per run.
  2. The lab's 'aniso' missed the textures only a compiled shader holds (props' rock, bark, leaves; the cover's
     atlas) and could restore a value three never applied: it now takes what three set at upload
     (`__currentAnisotropy`) and the props' and cover's uniforms.
  3. The lab's 'order' turned the grass's and props' order off too: now the villages' alone (as 0.31.0 drew);
     matanui.js setDrawOrder(on, which).
  4. A props block of plain and leaves is a THREE.Group of its own, and three draws a Group's children by that
     Group's renderOrder (0), not its parent's: those trees were drawn after the terrain in 0.30.0, 0.31.0 and the
     first fix. props.js gives each block the props' order; setDrawOrder sets nested Groups. Spec checks added.
  5. The resolution floor was minHeight / cssH (a portrait window went to 162 px wide): now the short side. Test
     watched failing first (327 x 726 at x0.6).
  6. Older: a thermal cap change was not applied until the ladder moved (main.js now applies levels when
     pollThermal says the cap changed); the benchmark in battery saver still had battery's floor rungs and 0.85
     scale (levels() ignores the mode while benchmarking; test watched failing first).
- Builds: $SP/distfix (first fix), $SP/distfix2 (with the review's fixes). run3 = the three-build comparison at
  1316 x 823 (fix, 0.31.0, 0.30.0); run4 = specs (order spec on distfix first: should fail its props checks), then
  perflab on distfix2: views (aniso1, groundaniso2, detail30, nodetail), the scale curve, the villages' order alone,
  the ladder's top against 0.31.0's 9/9, 0.31.0 at full quality (1974 x 1234).
- PR 2. The ladder leaps (qualityLadder.js `leap: [2, 3]`, perfManager passes the paced interval): a bad window steps one
  rung, plus one for each multiple of the interval that most of its frames lasted (their median). The tablet's 140 ms
  frames against 25 ms: 3 + 3 + 3 + 1 rungs in four windows (8 s) instead of ten (21 s); 0.31.0's ladder took 165
  frames (23 s) in the new perf-manager test, watched failing first; the ladder tests 9-10 watched failing first; a few
  long hitches still step one rung (test 11). The older rung test now feeds 30 ms frames (under twice a 60 FPS
  interval: one rung a window, every rung seen). Unit suite 1172/1172. distfix2 predates it: no queued measurement
  depends on the ladder's descent (the lab sets its rung).
- Geometry audit of village.glb (exact; $SP/perfreg/geo/audit.mjs): level 0 154,437 triangles, 262,742 vertices;
  224 duplicate triangles (0.15 %), 3,474 back-to-back pairs (2.2 %: thin parts with both faces seen), 79 degenerate.
  By surface at level 0: trim 47,665, blocks 40,790, cliff 30,612, rock 10,000, cloth 6,912, paving 5,618, iron 4,590,
  glowing 4,026, timber 2,383, plain 1,841. Cells' arrays, all levels: 9.7 MB (the merged groups add copies of levels 1-3).
- Queue: run3 (comparison) -> run4 (specs, lab views T1-T4) -> run5 (evidence) -> run6 (memsplit: GPU texture and
  buffer memory, fix and 0.31.0) -> run7 (the court again for fix and 0.31.0: the unit suite ran beside run3's 0.31.0
  court at 15:28-15:30).
- Bug of this work, found and fixed: the review's fix 3 narrowed the shared A/B switch 'order' to the villages, so the
  main BENCHMARK's 'order' at the Naho meadow (no village there) would have measured nothing. Now 'order' = all of
  the order off (three's own, as in 0.31.0) and 'villageorder' = the villages' alone; the lab draws both
  (CONFIG.perf.bench.lab.ab). main.js exposes benchHost on window.__game.perfManager for the check.
  ta-koro-perf.spec.cjs gains three checks (the two switches, and both put the order back): on a build of the source
  before the fix ($SP/distpre) the two switch checks FAIL (15/17); on the fixed build ($SP/distorder) 17/17 PASS.
  Both runs at nice 19 at 15:41:19-15:41:58, beside run3's 0.30.0 start (its first scene, the beach; load average 1.3
  on 4 cores): that scene's 0.30.0 time may be perturbed.
- Observation to follow (T1): at the beach facing the village, the frame with ALL of the order off was faster in
  both builds (fix 1,245 against 1,556 / 1,503; 0.31.0 1,259 against 1,459 / 1,439): beyond the +-5 % that 'whole'
  and 'scale 1' (the same frame twice) agree within. T1 separates the villages' order from the rest at the beach.
- PR 5. Shader compiles on the way into Ta-Koro ($SP/perfreg/progwalk.cjs and progprobe.cjs on $SP/distorder, nice 19,
  15:45-15:47): entered at the Ta-Wahi beach the game's own way (renderer.compile + warmShadowPass behind the loading
  screen): 83 programs. Then 30 hops of 10 m (putOnIsland, 2 frames each) over the approach, the bridge, the gate,
  the court and the lava falls' terrace. 8 programs appear once, early (before the walk's first frame in one probe,
  during the second stop's travel in the other): 7 ShaderMaterials and a SpriteMaterial = the space scene's
  (src/js/ultimate/planetScene.js: sky, stars, planet, jet, debris, ring, shell, and the glow sprite), which
  main.js planetScene() preloads when Toaku enters and compiles in the background (compileAsync) once its JPEG has
  decoded. As old as 0.21.0; not Ta-Koro's. After them no frame of the walk compiled a program (91 at the end):
  the village's levels, fires, smoke and falls, and their shadow variants, are compiled behind the loading screen.
  perflab's "programs" (83 at its first scene, 91 after) is the same 8.
- PR 6. Version 0.31.1 / versionCode 42 (package.json, package-lock.json root x2, AndroidManifest.xml) goes in the
  release commit with the APK (the checkpoint commit keeps 0.31.0). The final build is made from this source after run4's T1 and run9 (T1 led to one source change: the filtering cap
  below; the order questions are left to the on-device lab, whose A/B list has `villageorder`, `order` and `aniso`).
  run8 ($SP/perfreg/run8.sh): the final build against 0.31.0, paired A B B A, five Ta-Koro scenes + the beach + the
  Ga-Wahi control, 1316 x 823, ratio 1, 7 frames; waits for run7 and the go file.
- T1 (run4, 16:10-16:19, 0.31.1-b = $SP/distfix2 at the tablet's full-quality buffer 1027 x 642, 7 frames):
  - views against the frame's best: aniso1 -48/-35/-14/-13/-30 % (beach, approach, bridge, gate, court);
    groundaniso2 -24/-12/-4/+2/-10 %; detail30 -11/-5/-6/+3/-5 %; nodetail -52/-35/-3/+6/-5 %.
  - the villages' order off: -1/+12/+69/+94/+60 %; all of the order off: -20/+8/+41/+75/+33 %. So the grass's and
    props' order costs 20-28 points at these five scenes (it helped at Ga-Wahi in run3): run9 splits it.
  - scale curve, 7 sizes 1974 x 1234 .. 616 x 385: 396-1,168 ms per MP + 150-306 ms fixed (least squares).
- T2 (16:19-16:24): beach facing away 928 ms, the village 0 triangles submitted (its 41,501 at their levels all out of
  view), hiding it 29 ms (noise); walls, lava falls, fires, leaving: the terrain 57-216 ms of 456-583.
- PR 5, fast travel (commit 00d86ed): streaming.spec on distfix2 FAILED 2 checks at 13 of 14 stops (3-53 ground tiles
  built after the black; "nothing queued" false). Cause: map.prepare made one unbudgeted tiles.update, which refines
  the quadtree one level only (0.31.0's prepare is the same line). Fix: TerrainTiles.refine repeats it until nothing
  new is asked; tests/unit/world/terrain-refine.test.mjs (3) failed first, pass now. Re-run of the spec: on the final.
- PR 3, filtering on the shader rung (commit 195da9f): CONFIG.perf.levels.aniso = 2; perfManager levels() gives it
  with the shader rung; main.js setAniso sets TEXTURE_MAX_ANISOTROPY on the GPU's texture objects (min of three's
  own value and the cap). perf-manager.test.mjs's new test failed first (aniso undefined). ta-koro-perf.spec reads the
  ground's value back at every level: on distfix2 (no cap) FAIL "0:8 .. 10:8"; on distfix3 PASS "0-5: 8, 6-10: 2".
  Both spec runs at nice 19 at 16:23:00-16:24:24, beside T2's last scenes (fires, leaving): those may be perturbed.
- Then (uncommitted at 16:36): textures uploaded while the cap is in force take it too (main.js keepAniso: after a
  frame, when renderer.info.memory.textures changes); ta-koro-perf.spec gains a check that clones a fighter texture
  and uploads it under the cap. perflab --ladder=n now applies the game's own applyLevels (as the ladder does) and
  records groundAniso. Spec to run on an interim build (distfix4) beside run5 (pictures, no timing).
- T3 (16:24-16:31): 0.31.0 at 9/9, 1316 x 823 (the screenshots' state): beach 1,521, bridge 772, court 1,020 ms (best
  of two). 0.31.1-b at its last rung (10/10, 616 x 385, no filtering cap in that build): 580, 212, 252: 2.6-4.0 x
  quicker on SwiftShader. T4 (0.31.0 at full quality, 1974 x 1234) follows.
- Queued: run9 ($SP/perfreg/run9.sh: coverorder, propsorder, rocksafter on distfix2 at full quality, 7 scenes; after
  run7). Planned: run10 ($SP/perfreg/run10.sh, written, not started: the final build at rungs 0, 5, 6 and 10; start
  after run8).
- T4 (16:30-16:37): 0.31.0 at its full quality on the tablet (ladder 0, 1974 x 1234): beach 2,840, bridge 1,806,
  court 1,976 ms (best of two). Against 0.31.1-b's full quality (T1, 1027 x 642): 1,080, 428, 534 (-62 to -76 %).
  In 0.31.0 the grass's and props' order off (its only order) at full quality: beach -12 %, court -16 %, bridge +9 %;
  at 9/9 (T3): beach -26 %, court -15 %, bridge 0. run9 splits it.
- 16:37: run5 (pictures) started; the interim distfix4 build and its spec runs at nice 19 beside it ($SP/perfreg/
  run-fix4.sh), before run7's timing.
- 16:40: the spec's new check FAILED on distfix4 (keepAniso) and on distfix3: {"made":4,"capped":4}. A clone of a
  texture shares its GPU texture (three keys it by Source); the clone's first upload sets TEXTURE_MAX_ANISOTROPY again
  and the count of textures does not change, so keepAniso never ran. Replaced by src/js/perf/anisoCap.js: main.js
  holds texParameterf's anisotropy value to the cap at the call (installed once; setAniso still lowers or restores
  what is already on the GPU when the cap changes). tests/unit/perf/aniso-cap.test.mjs (5) failed first (module
  missing), pass now; unit suite 1,181 pass. ta-koro-perf.spec on distfix5 (16:41-16:42, nice 19, beside run5's
  pictures): 19 passed, the late upload {"made":4,"capped":2,"back":4}.
- run9 (on distfix2, 0.31.1-b, at full quality, 1027 x 642): the rocks drawn after the terrain gained in all seven
  scenes: beach -20, approach -9, bridge -27, gate -26, court -31, lava falls -22, Ga-Wahi -12 %. Commit 55cb2c7
  (17:14): the rocks' own group (props:rocks) at the terrain's group order, renderOrder 1. ta-koro-perf.spec's new
  order check failed on the unfixed build (first rock at list position 0, before the terrain); 20/20 pass after.
- PR 5, memory (commit 3629d8c, 17:14): report section 10.2. 0.31.0 and the fix load the same; only the drawing
  buffer's memory differs.
- Brief section 7, the grainy ground (task 277). An experiment build of 0.31.0 with a switch on each part of the
  ground's shader ($SP/perfreg/noise.cjs, noise-an.py), drawn at 1027 x 642 with ASTC, one switch at a time:
  - only the bump makes the 2 x 2 speckle: no bump -68 to -76 %. Anti-tiling seams, triangle shares, rock push,
    aerial grain: 0 to -2 %. A blurrier mip level and no anisotropic filtering lower it only by blurring the height
    the bump reads. The bump is never magnified in these views. RGBA8 speckles 4-11 % more than ASTC.
  - the bump also darkens: without it the ground is 3-31 % brighter.
  - fix (commit dbcca28, 17:39): bump 0.2 -> 0.05 m, and a per-material tone on the albedo after the knee
    (tools/matanui/bumptone.py fits the falloff and 42 amounts). terrain-tone.test.mjs failed 6 of 7 on the old
    code; unit suite 1,188/1,188; bumptone_test.py 6/6.
  - check on distfix7 ($SP/perfreg/noise7.cjs, target2.py): 0.31.0's look rebuilt there (bump 0.2, tone 0) equals
    0.31.0's frame but for one pixel of 659,334. Speckle -50 to -63 %, error against the noise-free target -43 to
    -54 %, brightness within 5 % of 0.31.0. The commit message's "57-63 %" is the beach's alone; the approach's is
    50-52 % (the report gives both).
- Evidence started: production/qa/evidence/perf-regression/grain-*.jpg (no EXIF) and grain-experiment.json. Report
  section 8.3, the summary's rows 8 (rocks) and 9 (grain), and GAME.md's 0.31.1 bullets written.
- run10 gains t10f: the grain fix's own cost, distfix6 against the final build, A B B A, beach, approach, Ga-Wahi.
- Final build 0.31.1 (versionCode 42; HEAD 2a94284 and the version bump) built at 17:48 into $SP/distfinal. Specs on
  it ($SP/perfreg/specs-final.sh): ta-koro-perf 20/20, the same with --lab 25/25 (the lab's report: build 0.31.1,
  1027 x 642 drawn), streaming 8/8, fast-travel 12/12. streaming.spec on 0.31.0 (dist): 6/8; the two that fail
  are the fault fixed (ground tiles built after the black at 13 of 14 stops, 2-55 of them; nothing queued false
  at the same 13). Black 94-433 ms on 0.31.0, 102-474 ms on 0.31.1. Report sections 10.3 and 11 filled from these.
- run8 (the queued paired timing, task brtj880rm) was stopped by its 2-hour background limit while it still waited
  for its go file: nothing had been measured. Restarted after the final evidence pictures; run10 no longer waits on
  that task's output (it is started by hand once run8 has ended).
- 17:59-18:02: run8 restarted, then stopped again by hand after 3 minutes: without `--settleratio` its 150 settling
  frames a scene were drawn at 1316 x 823 (minutes a scene; 4 passes would have taken 80-100 minutes). run8.sh now
  settles at ratio 0.3 like T1 on (the measured frames are unchanged: 1316 x 823). 18:03: run8, then run10, chained in
  one background job (task bt7j761to). Meanwhile, no heavy job: only text and file copies.
- Final evidence (evfinal, before the timing): the draw order's pixel check on the final build, villages' order off
  and rocks' order off each against the final frame: 0 pixels differ at the beach, approach, bridge, gate and court; 1
  pixel (<= 8 levels) at the walls; control 0. Copied with the 0.31.0 pictures, the fast-travel shots, the specs'
  output and the earlier runs' raw output (paths shortened) into production/qa/evidence/perf-regression/.
- Unit suite after the version bump: 1,188/1,188; bumptone_test.py all passed.
- 18:08: run11 queued behind run10 (task bqq22ypwe; it starts on the chain's "run10 exit" line): 0.31.0 at full
  quality (T4's settings) and at 9/9 (T3's) for the approach, the gate, the lava falls and Ga-Wahi, so the report's
  before/after covers all seven scenes. dist/ stays 0.31.0 until it ends; the APK is built after it.
- Checkpoint commits while the timing ran: e1e191b (report sections 1.4, 10.3, 11, 15.1; the evidence so far; the
  specs' output kept as .txt, since *.log is git-ignored) and 2ec713b (the version bump, AGENTS.md's rules).
- run8 done 18:37 (passes 7.5-10 min each): the final build against 0.31.0, A B B A, 1316 x 823. Bridge -44 %, gate
  -59 %, court -56 %, lava falls -28 %, approach -12 %, beach -10 %; Ga-Wahi +6 % (both final passes above both
  0.31.0 passes; spreads 2 % and 4 %). Same triangles and draws in every scene. Report section 2.3; raw output in
  perflab/run8-*.jsonl.

- run10 done 19:10 (task bt7j761to): the final build at the tablet's own buffers, median of 5 frames.
  - Full quality, 1027 x 642: beach 852, approach 546, bridge 374, gate 400, court 365, lava falls 463, Ga-Wahi 630 ms
    (the ground read back at 8 x). Last rung 10/10, 616 x 385: 297, 235, 179, 194, 182, 175, 218 ms (2 x).
  - The shader rung (rung 6 against rung 5, 1027 x 642): beach -26 %, approach -15 %, bridge -12 %, gate +1 % (noise),
    court -11 %. Report section 8.4 (commit b99857c); raw output perflab/run10-*.jsonl (b2663e6).
  - The rocks before the terrain again (the `rocksbefore` view): with the rocks after, 4-27 % less in all seven
    scenes. Report row 8 and GAME.md (e75c570).
  - t10f, the grain fix's own cost (0.31.1-c against the final build, A B B A, 1027 x 642): beach -5 %, approach +4 %,
    Ga-Wahi 0 %, each inside its passes' spread (up to 12 %). Not the cause of run8's Ga-Wahi +6 %. Report section 8.3.
- 19:10: run11 started (task bqq22ypwe). 19:13: run12 queued behind it (task b349mcc6g): four more Ga-Wahi passes,
  B A A B (0.31.0, final, final, 0.31.0), run8's settings, so run8's Ga-Wahi +6 % is weighed over eight passes.
- run11 done 19:20 (task bqq22ypwe): 0.31.0 at T4's and T3's settings for the approach, the gate, the lava falls and
  Ga-Wahi. Full quality (1974 x 1234): 1,808, 2,441, 1,599, 1,720 ms; 9/9 (1316 x 823): 846, 1,203, 754, 824 ms.
  With T3, T4 and run10, all seven scenes at each build's own buffers: near Ta-Koro -70 to -84 % at full quality,
  -72 to -84 % at the last rung (Ga-Wahi -63 % and -74 %). Report sections 1.2 and 1.3 (the before/after, the gains
  per change, the tablet estimate: 32-85 ms at full quality, 16-31 ms at the last rung, by pixels alone and by
  SwiftShader's ratios at the gate and the court; not measured) and section 13.
- run12 done 19:27 (task b349mcc6g): Ga-Wahi, four more paired passes, B A A B (0.31.0, final, final, 0.31.0), run8's
  settings. With run8's four, eight passes: 0.31.0 904-956 ms (mean 929), the final build 907-982 ms (mean 940),
  +1.2 %; the pairs +8.6, +2.5, -2.4 and -3.4 %. Same triangles and draws (255,318 and 147). Run8's +6 % was noise.
  Report section 2.3 and the summary's same-pixels paragraph; GAME.md. Raw output perflab/run11-*.jsonl and
  run12-*.jsonl (paths shortened; the README now says which build `dist` held).
- The rocks' order weighed again. Run10's "4-27 % in all seven scenes" compared each view only with `whole`, the
  pass's first measurement. The scale curve, measured last, differs from `whole` on the same frame by up to 16 %
  either way (run9's bridge -16 %, run10's court +13 %), so both builds' rocks views are now taken against both: the
  beach, the bridge, the gate, the court and the lava falls 8-31 % less in all four comparisons; the approach and
  Ga-Wahi from 1 % more to 12 % less (noise). Report row 8, the gains table, section 2.2 (a method bullet: a view's
  gain under about 10 % is not established) and GAME.md corrected.
- Before/after sheets: production/qa/evidence/perf-regression/before-after-{beach,gate,court}.jpg. Each puts 0.31.0
  at full quality and at 9/9 beside 0.31.1 at full quality and at 10/10, each at its own buffer on the tablet's
  screen; 2304 x 1552, no EXIF. Report section 15.1.
- APK 0.31.1 (versionCode 42) built 19:34 with `npm run build:apk`, after all timing had ended: 67,869,535 bytes,
  sha256 e2aaf0315793cfe7f8c4e2bc01cb55c5a776e23feb2ebdfab44f719223165df3; the .idsig 546,235 bytes, sha256
  7331d95f222c23df12824b606407ed7c26620e22dae9a2167403dc4860d1a582.
  - Its 8 web files are byte for byte the final build timed in runs 8-12 ($SP/distfinal), and `dist/` now holds it.
  - versionName 0.31.1, debuggable. Signed (v2 and v3) with 0.31.0's debug key: CN=Toaku Debug, O=Obamium Games,
    C=US, certificate SHA-256 cbb7057b180ee96f66ee0e6ebdb0d5c8d1d26df4d8e09954071741be76afb996. It installs over 0.31.0.
  - Against 0.31.0's APK: the same 36 entries. Changed: the manifest, classes.dex (WebView debugging when
    debuggable), game.js, index.html and the signature files. The world data is unchanged.
  - Unit suite 1,188/1,188.
  - A fresh shallow clone at df34893 (npm ci, npm test 1,188/1,188, build:apk with its own new key) rebuilt the same
    36 entries in the same order. Only META-INF/ANDROIDD.RSA, the signature block, differs (README section 4).
  - README (the reference APK's size and hash, the test count, 36 entries), AGENTS.md (size, test count), GAME.md
    (an APK line) and report section 15 updated.
