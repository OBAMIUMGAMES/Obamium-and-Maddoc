# Archive note: Stage 0 fix-i2 evidence (Three.js)

Partial, unreviewed run output kept for the record. It was produced on the Three.js branch
`claude/toaku-tonua-fighting-game-s7pf2z` (base `207a42d`) while the Stage 0 I-1/I-2 fixes were being proved.
The Stage 0 work was paused when the project moved to the Godot direction (Mata Nui Reborn, 17 Dec 2026).

- Not a verified result. The engine programmer's proof chain was interrupted: I-4/I-3 (HIDDEN-switch
  visibility restored across a cave edge) was still unfixed in `diagHost.js`; the long identity/restore proofs never ran.
- Passed here: `npm test` 1,260/1,260 and the DIAG=0 game.js hash (see `run-status.txt`).
- Branch note: this file set lives only on `archive/threejs-stage0-fix-i2-evidence`; the Three.js development branch was not modified.
