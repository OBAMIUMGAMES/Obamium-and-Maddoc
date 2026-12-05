# The overhaul report's sources (working files)

`design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md` is assembled from these: the three written parts
(`part1-3.md`), the generated tables (`tables.md`, from `gen_tables.py`) and the results of the last integration
runs (logs kept outside the repository, in the session's scratch folder):

    python3 -I merge_after11.py <repo root> <scratch folder> <dist>     # the after pictures into the evidence folder
    python3 gen_tables.py <repo root> tables.md
    python3 perf_summary.py <repo root> <perf log, 0.26.4> <perf log, 0.25.0> "<APK line>" \
        <memsplit 0.26.4> <memsplit 0.25.0> > perf_summary.md
    python3 assemble.py <repo root> production/qa/evidence/env-overhaul/checks-264 <0.26.1 results> \
        <0.26.3 results> <0.26.4 results> <out .md>

`merge_after10.py` did the same for 0.26.3's pictures, which 0.26.4's replace. `extra.json` holds what is set by
hand: the APK's size and commit, the placed-props audit's build, the commit and strength of the light through the
leaves, and the evidence sheets of the fixes (`production/qa/evidence/env-overhaul/fixes/`). `perf_summary.md` is
the performance section's summary, written by `perf_summary.py` from the final runs.

They are kept here so that the report can be finished after a context or usage limit. They are not shipped.
