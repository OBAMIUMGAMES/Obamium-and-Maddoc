# Evidence for the performance recovery report (2026-12-14)

Report: `production/polish/perf-recovery-report-2026-12-14.md` (its section 17.2 indexes this folder).

## What this folder is, and is not

The scripts that were run, and the raw output they produced, during the investigation of APK 0.31.1's failed
optimization review, plus the device-validation procedure the QA tester wrote for the owner's tablet.

**None of it is a measurement of a phone or a tablet.** The only device numbers in the report are the owner's, typed in
the brief. Everything here came from a Linux container with headless Chromium on SwiftShader (a CPU rasteriser):

- **counts** (draw calls, triangles, GL calls, bytes uploaded, objects) are the same on any device;
- **milliseconds** are not: they rank costs on that renderer only and must not be read as a Mali-G68's;
- **simulations** run the game's real pacer and ladder modules against a stated cost model: they show mechanics, not
  the tablet's frame times.

No release APK was built, no production asset or game file was changed, and no optimization was made to produce any of
it. The scripts read the repository; they write only here.

## Contents

| Folder | Files | How it was made | Used in the report |
|---|---|---|---|
| `census/` | `census.cjs`, `census-rungs.cjs`, `census-walk.cjs`, `tabulate-census.cjs` | Playwright + Chromium; every WebGL2 method wrapped with a counter before the game starts; per scene, the game's own update + render for N frames, idle then moving. `node census.cjs --dist=<web build> [--size=1316x823] [--ratio=0.25] [--frames=40] [--json=out.jsonl]` | 4.1, 5.1, 6.3–6.5, 8.2 |
| | `census-0.30.0.jsonl`, `census-0.31.0.jsonl`, `census-0.31.1.jsonl` | the census of states A, B and C (builds of `2541464`, `0077c88`, `41f4edb`); first line is the run's header, then one line per scene | 4.1, 5.1 |
| | `census-compare-A-B-C.txt` | `tabulate-census.cjs` over the three files above | 5.1 |
| | `rungs-0.31.1.jsonl` | `census-rungs.cjs`: the ladder held at each rung 0..10, what each removes | 8.2 |
| | `walk-bridge.json`, `walk-beach.json`, `walk-court.json` and `walk-*-rows.jsonl` | `census-walk.cjs`: 600 steps of a run through the village, one row per frame (the `.json` is the summary, the `-rows.jsonl` the per-frame counts) | 6.5 |
| `sim/` | `sim-pacing.mjs`, `sim-perfmode.mjs` | imports the repository's `src/js/perf/*` and replays them against a model of the display (vsync, back-pressure) and of the frame's true cost. `node sim-pacing.mjs <repo> [section]` | 3.3, 3.4, 8.3 |
| | `sim-out-A.txt` … `sim-out-E.txt` | A: observed interval for a constant true cost, per refresh rate and mode; B: which cost + jitter models reproduce the owner's 40.3–42.5 ms; C: the ladder's trajectory against a two-point device model; D: recovery in a light scene with stalls; E: Performance mode on a 90 Hz tablet | 3.4, 8.3 |
| `popin/` | `popin-0.30.0.out`, `popin-0.31.0.out`, `popin-0.31.1.out` (+ `.time`) | `node tests/integration/world/popin.spec.cjs --dist=<build> --only=le-wahi-forest --speeds=7` against the three builds. All three fail identically (643 frames, 109 changed, worst 174 px at frame 33, 71 frames over the limit): the failure predates 0.31.x | 4.3, 16.1 |
| `verify/` | `verify-src_audit.out` (+ `.time`, `.err`) | the technical artist's source audit re-run by the lead: headline counts of the owner's GLB (0.8 s). The `.err` is a Node module-type warning, nothing else | 7.4 |
| `qa-tester/` | `device-validation-procedure.md`, `device-validation-addenda.md` | the QA tester's procedure for the owner's tablet (sheets, scenes, decision table, regression checklist) and its addenda (review of the earlier report's tests and noise floor) | 4.3, 14 |
| | `gpu_probe.js`, `run_probe_headless.cjs`, `probe_headless.out` | a GPU-synced frame probe (one-pixel read-back after each frame, no vsync, no pacer) for a cabled tablet, and its headless run | 14.3 |
| | `analyze.py`, `analyze2.py`, `analyze3.py` | recompute the earlier report's tables from `production/qa/evidence/perf-regression/perflab/*.jsonl` (the 6.1 % noise floor comes from here) | 4.3, 6.6 |
| | `durations.mjs`, `pace.mjs` | read the shipped config and pacer: how long the lab runs; the pace each mode gets on 60/90/120 Hz panels | 3.7, 14 |
| | `spec_ta_koro_perf.out`, `spec_streaming.out`, `spec_fast-travel.out`, `spec_popin.out`, `specs_summary.txt`, `npmtest-summary.txt` | the regression baseline at HEAD `504db1a`: unit tests 1,188/1,188; Ta-Koro perf spec 20/20; streaming; fast travel; the pop-in spec fails (see `popin/`). `npmtest-summary.txt` is the last lines of the full test log, not the 350 KB log | 14.6 |
| `technical-artist/` | `src_audit.mjs`, `weld_acmr.mjs`, `partition_whatif.mjs`, `partition_targeted.mjs`, `cell_boxes.py`, `levels_at_views.py`, `pack_audit.py`, `glbpack.py`, `blender_cleanup.py` | the Ta-Koro audit: duplicates and hidden faces in the owner's GLB, the weld and vertex-order what-if, the cell partition and clipping what-ifs, the cell boxes, and a headless-Blender cleanup run on a **scratch copy** | 7 |
| | `pack_audit.json`, `blender_cleanup.json` | their outputs | 7.2, 7.6 |

## Reading the files

- Counts transfer; milliseconds do not. Where a number in the report comes from here, the report labels it `COUNT`,
  `SW-MS`, `MODEL` or `AGENT` (its section 0 explains the labels).
- The technical artist's and QA tester's results are agent output (`AGENT`). The lead re-ran the headline numbers
  of the source audit (`verify/`), the pacing figures (`sim/`, `qa-tester/pace.mjs`) and the pop-in checks (`popin/`).
- The scripts keep the paths of the session that ran them: the repository checkout at `/home/user/Obamium-and-Maddoc`
  and, where they pointed at the session's scratch directory, `scratch/`. Adjust those before re-running.
- `census.cjs` and its variants need a web build of the version to be counted. The historical builds (0.30.0,
  0.31.0) were built from their commits into scratch directories that are **not** kept; rebuild them from
  `2541464` and `0077c88` if a count has to be reproduced.

## Left out on purpose

The standing instruction was: exclude credentials, API keys, signing keys, unnecessary caches and temporary files.

- the debug signing keystore and everything in `tools/.cache` (git-ignored; never committed or copied);
- the technical artist's scratch copy of a production GLB (17 MB) and the QA tester's extracted APK;
- the full 350 KB unit-test log (its summary is kept), build caches, the historical build trees, and the duplicate
  `*.stdout.txt` / empty `*.stderr.txt` copies of the census outputs.

Nothing in this folder contains a credential, a key or a personal detail; it was searched for them before it was saved.
