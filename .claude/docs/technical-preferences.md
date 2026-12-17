# Technical Preferences

<!-- project.yaml at the repo root is the machine-readable source of truth for
     engine, specialists, naming, performance, platform, and testing.framework.
     This file is the human-readable LEGACY FALLBACK: agents and skills resolve
     each key from project.yaml first and fall back here only when the
     project.yaml key is absent. /setup-engine dual-writes both.
     Forbidden patterns and allowed libraries are NOT migrated — they live only
     in this file. Populated by /setup-engine; updated as decisions are made. -->

## Engine & Language

- **Engine**: Godot 4.7.2 stable
- **Language**: GDScript
- **Rendering**: Mobile (Vulkan); Compatibility (GL) as a second APK
- **Physics**: Jolt, 60 Hz
- **Code root**: `native-godot/game/` · **Test root**: `native-godot/tests/`

## Input & Platform

<!-- Written by /setup-engine. Read by /ux-design, /ux-review, /test-setup, /team-ui, and /dev-story -->
<!-- to scope interaction specs, test helpers, and implementation to the correct input methods. -->

- **Target Platforms**: Mobile (Android, arm64)
- **Input Methods**: touch, gamepad (partial)
- **Primary Input**: Touch
- **Gamepad Support**: Partial
- **Touch Support**: Full
- **Platform Notes**: Galaxy Tab S9 FE (30+ FPS sustained) and Galaxy S24 (60 preferred); must be verified on physical devices.

## Naming Conventions

- **Classes**: [TO BE CONFIGURED]
- **Variables**: [TO BE CONFIGURED]
- **Signals/Events**: [TO BE CONFIGURED]
- **Files**: [TO BE CONFIGURED]
- **Scenes/Prefabs**: [TO BE CONFIGURED]
- **Constants**: [TO BE CONFIGURED]

## Performance Budgets

- **Target Framerate**: 30 (floor on Tab S9 FE); 60 preferred on S24
- **Frame Budget**: 33.3 ms (16.7 ms at 60)
- **Draw Calls**: NOT SET — to be measured on device, then committed
- **Memory Ceiling**: NOT SET — to be measured on device, then committed

## Testing

- **Framework**: [TO BE CONFIGURED]
- **Minimum Coverage**: [TO BE CONFIGURED]
- **Required Tests**: Balance formulas, gameplay systems, networking (if applicable)

## Forbidden Patterns

<!-- Add patterns that should never appear in this project's codebase -->
- Reusing the Three.js terrain grid, terrain meshes, rock/vegetation placements or landscape shaders in the Reborn island (blueprint geography only).
- Building or displaying any village in normal play before the owner approves village integration.
- Committing keystores, APKs, API keys or `native-godot/build/`.

## Allowed Libraries / Addons

<!-- Add approved third-party dependencies here -->
- Terrain3D (candidate, under evaluation, MIT), ProtonScatter (candidate). Approved only when the terrain decision record says so.

## Architecture Decisions Log

<!-- Quick reference linking to full ADRs in docs/architecture/ -->
- [No ADRs yet — use /architecture-decision to create one]

## Engine Specialists

<!-- Written by /setup-engine when engine is configured. -->
<!-- Read by /code-review, /architecture-decision, /architecture-review, and team skills -->
<!-- to know which specialist to spawn for engine-specific validation. -->

- **Primary**: godot-specialist
- **Language/Code Specialist**: godot-gdscript-specialist
- **Shader Specialist**: godot-shader-specialist
- **UI Specialist**: ui-programmer
- **Additional Specialists**: godot-gdextension-specialist (only if Terrain3D/native code is adopted), technical-artist
- **Routing Notes**: terrain/asset tooling (Python, Node, Blender) goes to tools-programmer or technical-artist

### File Extension Routing

<!-- Skills use this table to select the right specialist per file type. -->
<!-- If a row says [TO BE CONFIGURED], fall back to Primary for that file type. -->

| File Extension / Type | Specialist to Spawn |
|-----------------------|---------------------|
| Game code (primary language) | godot-gdscript-specialist |
| Shader / material files (`.gdshader`) | godot-shader-specialist |
| UI / screen files | ui-programmer |
| Scene / prefab / level files (`.tscn`, `.tres`) | godot-specialist |
| Native extension / plugin files | godot-gdextension-specialist |
| General architecture review | Primary |
