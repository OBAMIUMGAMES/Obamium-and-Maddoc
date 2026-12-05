# Performance scenes: 0.26.0 against 0.25.0

`node tools/matanui/perfscenes.cjs --dist=<build> --run`, run on the final build (`dist-final`, 0.26.0) and then on
the baseline (`f18c533`, 0.25.0), one after the other, with nothing else running. Headless Chromium, SwiftShader
(software WebGL2), 1170 x 540, pixel ratio 1.

- `perf-final.jsonl`, `perf-base.jsonl`: one JSON object per line.
  - The first line: the build, the window size, the load and enter times (ms), and the JS heap after a full
    collection at the menu and in the world (`heapMB`: V8's own heap; `buffersMB`: the array buffers).
  - One line per scene: triangles, draw calls, programs, geometries and textures of the frame, the textures' memory
    (`textureMB`), the island's geometry buffers (`islandGeometryMB`), the median CPU time of a draw
    (`renderMsMedian`), the heap, and what the props rings, villages, water and terrain tiles hold.
  - One line per straight run and speed: per frame, the island's update and its camera pass (p50, p95, max ms),
    and the blocks and tiles built on the way.

The counts are exact. The times are CPU times on a desktop container: they compare the two builds on the same frames
and are not a phone's frame times. No frame rate on Android was measured. The report:
`design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`, "Performance".
