# Raw timing output (perflab)

Each `.jsonl` file is one run of `tools/matanui/perflab.cjs` over one build, as it wrote it: a head line (the build,
the buffer it loaded at, the GPU string), then one line a scene. Times are SwiftShader milliseconds in headless
Chromium, not a tablet's. The report (`design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md`) gives each run's tables
and says how a figure is taken from these lines (section 2.2: the better of a scene's two same-frame medians).

Local paths are shortened: `scratch/` is the working folder the builds were unpacked or built into. A head line's
`"dist":"dist"` is the repository's own web build folder (git-ignored), which held 0.31.0's build through every run
here; building the 0.31.1 APK has since replaced it.

| File | Run | Build | What it measures |
|---|---|---|---|
| `run3-0.30.0.jsonl`, `run3-0.31.0.jsonl`, `run3-0.31.1-a.jsonl` | run 3 | 0.30.0, 0.31.0, 0.31.1-a | every build on the same 1316 x 823 pixels (`--ratio=1`), 7 scenes, each kind of object hidden in turn (report 2.3, 2.4) |
| `T1-0.31.1-b-full-quality.jsonl` | T1 | 0.31.1-b | the tablet's full-quality buffer (1027 x 642), views (filtering, detail, order) and the scale curve (report 2.5) |
| `T2-0.31.1-b-scenes.jsonl` | T2 | 0.31.1-b | the beach facing away, the walls, the lava falls, the fires, leaving |
| `T3-0.31.0-9of9.jsonl` | T3 | 0.31.0 | at ladder 9/9 on the tablet's screen (1316 x 823): the screenshots' state |
| `T3-0.31.1-b-last-rung.jsonl` | T3 | 0.31.1-b | at its last rung (10/10, 616 x 385) |
| `T4-0.31.0-full-quality.jsonl` | T4 | 0.31.0 | at its full quality on the tablet (1974 x 1234) |
| `run9-0.31.1-b-order-parts.jsonl` | run 9 | 0.31.1-b | the draw order's parts one at a time (grass, props, rocks), full quality |
| `run8-1-0.31.1.jsonl`, `run8-2-0.31.0.jsonl`, `run8-3-0.31.0.jsonl`, `run8-4-0.31.1.jsonl` | run 8 | 0.31.1 and 0.31.0 | paired A B B A, in that order, on the same 1316 x 823 pixels, 7 scenes (report 2.3) |
| `run10-full-quality.jsonl` | run 10 | 0.31.1 | full quality at the tablet's buffer (1027 x 642), 7 scenes (report 1.2) |
| `run10-rung5.jsonl`, `run10-rung6.jsonl` | run 10 | 0.31.1 | ladder rungs 5 and 6 at 1027 x 642: the shader rung and its filtering cap (report 8.4) |
| `run10-last-rung.jsonl` | run 10 | 0.31.1 | the last rung (10/10) at its own buffer (616 x 385), 7 scenes (report 1.2) |
| `run10-rocks-before.jsonl` | run 10 | 0.31.1 | the props' rocks drawn before the terrain again, as 0.31.0 drew them |
| `run10f-1-0.31.1-c.jsonl`, `run10f-2-0.31.1.jsonl`, `run10f-3-0.31.1.jsonl`, `run10f-4-0.31.1-c.jsonl` | run 10f | 0.31.1-c and 0.31.1 | paired A B B A, in that order: the grain fix's own cost (0.31.1-c is the final build without it, commit 55cb2c7) (report 8.3) |
| `run11-0.31.0-full-quality.jsonl`, `run11-0.31.0-9of9.jsonl` | run 11 | 0.31.0 | T4's and T3's settings for the four scenes they did not time (approach, gate, lava falls, Ga-Wahi) (report 1.2) |
| `run12-5-0.31.0.jsonl`, `run12-6-0.31.1.jsonl`, `run12-7-0.31.1.jsonl`, `run12-8-0.31.0.jsonl` | run 12 | 0.31.0 and 0.31.1 | Ga-Wahi only: four more paired passes, B A A B in that order, with run 8's settings (report 2.3) |
