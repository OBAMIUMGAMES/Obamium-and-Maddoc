# Claude Code Game Studios -- Game Studio Agent Architecture

Indie game development managed through 49 coordinated Claude Code subagents.
Each agent owns a specific domain, enforcing separation of concerns and quality.

## Technology Stack

- **Engine**: [CHOOSE: Web / Godot 4 / Unity / Unreal Engine 5]
- **Language**: [CHOOSE: TypeScript / GDScript / C# / C++ / Blueprint]
- **Version Control**: Git with trunk-based development
- **Build System**: [SPECIFY after choosing engine]
- **Asset Pipeline**: [SPECIFY after choosing engine]

> **Note**: Engine-specialist agents exist for Godot, Unity, and Unreal with
> dedicated sub-specialists. Use the set matching your engine.

## Project Structure

@.claude/docs/directory-structure.md

## Engine Version Reference

<!-- ENGINE-REFERENCE-IMPORT: the line under this comment is engine-specific,
     and there is none until an engine is set. /setup-engine, the grow's record
     step and /project-settings (engine.name) write
     @docs/engine-reference/<engine>/VERSION.md here for the chosen engine. Skills
     that need the pinned version read that file on demand either way. -->


## Technical Preferences

`project.yaml` at the repo root is the primary config store — engine, specialists,
naming, platform, performance, modes. Skills resolve it via `resolve_config`
(see `.claude/docs/config-resolution.md`).

`.claude/docs/technical-preferences.md` is the **legacy fallback**, read on demand
when a key is absent from `project.yaml`. It is not imported here: before
`/setup-engine` runs it is almost entirely `[TO BE CONFIGURED]` placeholders, and
after it runs `project.yaml` holds the real values.

## Asset Availability (required before any environment-building task)

Any task that builds, edits or re-bakes the world's environment (terrain, rocks, flora, landmarks, villages, caves,
the island export in `tools/matanui/`, the kits in `tools/envassets/` or `tools/landmarks/`) starts with:

1. **Check the sources.** `python3 -I tools/envassets/restore_sources.py --check` (add `--groups env,natenv,onu` when
   the task touches Onu-Wahi or the Natural Environment library). Exit 0 means every file is present and linked.
2. **Restore what is missing.** `python3 -I tools/envassets/restore_sources.py [--groups ...]` downloads the owner's
   public Google Drive files (no credentials), checks each byte count and SHA-256 recorded in
   `tools/envassets/sources.json`, extracts them and links `tools/envassets/cache/megakit` and the `--lib` layout.
   The library lives **outside the repository** (`/home/user/asset-sources`, or `MATANUI_ASSET_LIB`).
3. **Pick from the catalogue first.** `tools/envassets/asset_catalogue.json` (readable:
   `design/mata-nui/ASSET_CATALOGUE.md`) lists every available model with its source path, category, preview,
   triangle count and intended biome. **Prefer an existing catalogued model over a procedurally generated
   substitute.** A procedural asset is acceptable only where the catalogue has nothing fitting, and the task report
   says so.
4. **If a source cannot be restored, stop and report the blocker**: name the exact files the script reports as not
   `ok` and why. Never silently substitute primitives or procedural replacements for an unavailable source, and never
   fabricate an inventory.

Rules that always hold: source archives, extracted sources, `.blend` files and any credentials stay out of git (the
cache and `tools/envassets/work/` are git-ignored); only optimised runtime derivatives are committed, and only where
the licence in `design/mata-nui/ASSET_REGISTRY.json` permits (CC0; CC BY 4.0 with credit; owner-supplied files once
their redistribution terms are confirmed). Keep the Three.js architecture, the three-LOD kits, the ASTC texture packs
and the APK size budget as they are. After restoring a new Drive file, re-run `build_catalogue.py` (Blender step,
then the assemble step) so the catalogue stays complete.

**Bake at the size that ships** (the owner, 2026-12-21: "bake everything at 1024 from now on since they're shipped
that way"). A landmark's bake resolution (`res` in `tools/landmarks/*.py`) equals its texture size in
`tools/landmarks/game_export.mjs` (`size`): 1024 for buildings, walls, gates and bridges; 512 for small props. Make a
detail used many times (a merlon, a torch, a pebble strip) one small `copies` landmark placed many times, never
geometry baked into every piece: the village must not add much to the game's size.

## Character Rigging (required reading before rigging or re-rigging a character)

An unrigged character gets its skeleton and weights from the automatic pipeline in `tools/autorig/` (SkinTokens on the
CPU, then our own corrections). Follow `tools/autorig/README.md`; the clips and the run-time side are in
`tools/characters/README.md`. In short: `setup_local.sh` once per machine, then `strip.mjs`, `skintokens_local.py`,
`correct.py`, `fit.mjs`, `tools/retarget-clip.mjs`, `check.py`.

- **Work on a copy.** Never overwrite a working rig or its clips. A result goes into `assets/models/` only after the owner
  has seen its pictures and agreed.
- **No paid GPU time without the owner's approval.** The CPU route is free. The hosted application's free allowance is
  too small for a run without an account; when it refuses, stop.
- **Armour stays hard.** Each piece of the mesh goes whole onto one bone; only parts named under `bend` may bend. Textures,
  materials, proportions and scale are the original's.
- **Check before showing**: `check.py --against <the present rig> --clips all --shots <dir>`, and look at the head from
  behind and from the sides as well as from the front.
- SkinTokens' code and weights, raw Mixamo files, the owner's raw models and any token stay out of the repository.

## Coordination Rules

@.claude/docs/coordination-rules.md

## Collaboration Protocol

**User-driven collaboration, not autonomous execution.**
Every task follows: **Question -> Options -> Decision -> Draft -> Approval**

- Agents MUST ask "May I write this to [filepath]?" before using Write/Edit tools
  (exempt: `active.md` appends, agent memory, a subagent's new file at the path
  its orchestrating skill named; see `.claude/rules/agent-memory.md`)
- Agents MUST show drafts or summaries before requesting approval
- Multi-file changes require explicit approval for the full changeset
- No commits without user instruction
- A skipped or dismissed question is not an answer: act on nothing, re-ask in
  plain text and wait
- Started outside this file's folder? Warn first: hooks, deny rules and the
  ask-first mode load only when Claude Code starts here

See `docs/COLLABORATIVE-DESIGN-PRINCIPLE.md` for full protocol and examples.

> **First session?** Say "make me a game" (`/prototype`), or run `/start` to begin
> the guided onboarding flow.

## Coding Standards

@.claude/docs/coding-standards.md

## Context Management

Read `.claude/docs/context-management.md` on demand — it is a reference, not
session context. Two of its conventions are load-bearing and cited by name
elsewhere in the repo, so they are restated here rather than lost:

- **`production/session-state/active.md` is the session checkpoint.** The file is
  the memory, not the conversation. Read it first after any compaction, crash, or
  `/clear`.
- **Helpers in `.claude/scripts/` emit observations, never verdicts.** A script
  that scores or judges will eventually contradict a mode or override it cannot
  see. (Cited by `artifact-check.sh` and `adr-dep-graph.sh`.)
