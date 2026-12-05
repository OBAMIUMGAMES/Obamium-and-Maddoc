# The overhaul report's sources (working files)

`design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md` is assembled from these: the three written parts
(`part1-3.md`), the generated tables (`tables.md`, from `gen_tables.py`) and the results of the last integration
runs (logs kept outside the repository, in the session's scratch folder):

    python3 -I merge_after10.py <repo root> <scratch folder> <dist>     # the after pictures into the evidence folder
    python3 assemble.py <repo root> <0.26.0 results> <0.26.1 results> <0.26.2 results> <out .md>

`extra.json` holds what is set by hand: the APK's size and commit, the placed-props audit's build, and the
evidence sheets of the two fixes (`production/qa/evidence/env-overhaul/fixes/`).

They are kept here so that the report can be finished after a context or usage limit. They are not shipped.
