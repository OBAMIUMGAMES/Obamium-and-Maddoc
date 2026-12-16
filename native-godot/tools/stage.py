"""Refresh source files in an isolated export tree, preserving the import cache."""
from pathlib import Path
import sys, shutil
source = Path("game")
stage = Path(sys.argv[1])
for path in stage.rglob("*"):
    if path.is_file() and ".godot" not in path.parts and not (source/path.relative_to(stage)).exists():
        path.unlink()
shutil.copytree(source, stage, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".godot"))
cfg = stage / "project.godot"
cfg.write_text(cfg.read_text().replace('="mobile"', '="' + sys.argv[2] + '"'))
