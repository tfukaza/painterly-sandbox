# Implementation phases

This is the canonical delivery sequence for the scenery-authoring product. A
phase is complete only when its data model, editor workflow, renderer path,
portable persistence, clean-cut schema validation, and verification agree.

The immutable scope baseline is preserved in
[`original-phase-plan.md`](original-phase-plan.md). Review that snapshot before
changing phase boundaries or declaring a phase complete.

| Phase | Deliverable | Status |
| --- | --- | --- |
| 1. Project foundation | Unified versioned `ProjectDocument`, forward migrations with future-version blocking, recovery cache, command-based undo/redo, and portable `.painterly` bundles. | Complete |
| 2. Editor shell | Persistent Outliner, Viewport, Inspector, collapsible Asset Editor, and one ordered selection set. | Complete |
| 3. Object authoring | Runtime object IDs, GLB import, transforms, duplicate/delete, grouping, multi-select, grounding, and imported material slots. | Complete |
| 4. Material system | Named material library, typed material node graphs, texture/UV inputs, and per-slot assignment to imported meshes. | Complete |
| 5. Terrain | Chunked heightfield, sculpting, surface layers, splat painting, LOD, holes, and water. | Complete |
| 6. Particles | Named particle assets and procedural placement over the sculpted terrain. The serialized domain remains `scatter` for compatibility. | Complete |
| 7. Output | Named cameras, configurable still rendering, camera keyframes, and video export. | Complete |
| 8. Arbitrary-object render parity | Finish the renderer half of original Phase 3: replace showcase-only effect/probe assumptions with runtime-ID registration so imported painterly meshes receive the same selective auxiliary effects, using dynamic/lazy probe ownership and clean removal. | Complete |
| 9. IBR material cutover | Replace visible physical-material paths with built-in IBR Diffuse, Specular, Glossy, and Glass variants; translate imported appearance to IBR; and isolate IBR Grass as terrain-only. | Complete |

Phase numbering does not change when prerequisite work is discovered. A late
object-import fix remains Phase 3 work; portable-container work remains Phase 1.
Phase 8 is a bounded corrective phase for original Phase 3 renderer work that
was not completed when object authoring shipped; it does not redefine the
frozen seven-phase baseline.

## Phase 8: arbitrary-object render parity

Phase 8 makes the existing painterly renderer treat imported scene objects as
first-class participants. It changes renderer registration and resource
lifecycle, not the object-authoring feature set or material vocabulary.

Acceptance criteria:

- Selective auxiliary rendering and object-ID encoding key objects by stable
  runtime ID; no showcase-object union or fixed-roster branch decides
  whether an imported mesh can participate.
- Every visible imported mesh using a painterly material participates in the
  applicable auxiliary MRT/final-Kuwahara and painterly reflection paths under
  the same documented eligibility rules as built-in showcase meshes.
- Reflection/environment probes are allocated and refreshed dynamically or
  lazily from current scene demand. Empty scenes do not eagerly create a probe
  per historical showcase object, and adding many imported props does not
  assume a fixed object count.
- Deleting an object, removing its last painterly mesh, hiding an ineligible
  object, or closing/replacing a project unregisters it and disposes orphaned
  auxiliary/probe resources without stale IDs, rendering artifacts, or leaks.
- Automated coverage exercises runtime registration, imported-mesh effect
  eligibility, lazy probe creation/reuse, and removal. Browser verification
  demonstrates an imported painterly mesh entering and leaving the selective
  effects cleanly.

Explicitly deferred beyond Phase 8: snapping and terrain-normal conforming;
normal/ORM material channels and reusable subgraphs; multiple simultaneous
particle instances; and offline deterministic rendering or additional output
encoders.

The current project format is v17. New projects represent the persisted
heightfield as a normal Terrain scene object alongside the default cube, while Cube, Sphere, and Cylinder are available as
virtual built-in mesh assets with ordinary transform and material-slot behavior;
the historical built-in scenery roster remains retired.
reusable example GLBs are source-only inputs that must be imported into a
project before placement. Terrain uses a 129² persisted heightfield
split into 32-cell render chunks, with byte splat/hole fields, textured surface
paints, three-level mesh LOD, and regional water bodies. Its scene transform
moves and scales the rendered chunks without changing paint texture size:
terrain textures are tiled in world-space meters. Paint masks can drive the
surface alone or gate grass and shrub placement, and the editor supports both
brush strokes and persisted box stamps. Particle density follows effective
terrain area so resizing does not thin out vegetation. Dense scenes reproject
explicitly after sculpt passes so brush input never triggers a blocking
full-graph rebuild. Small vegetation is calibrated against the one-unit starter
primitives: grass blades are bounded to 0.125 world units and decorative ground
cover to 0.1 world units, including migrated projects and growth variation. The
default spherical reflection probe is an 8-unit local volume instead of a
terrain-spanning fixture; legacy auto-generated defaults migrate without
overwriting custom probe radii. The
camera section persists named views, keyframe tracks, still
settings, and WebM export settings. Audio is opt-in: new scenes, environment
presets, and migrated projects begin muted while retaining their authored mix.

## Post-phase UI/UX overhaul track

The original product systems are implemented, but the persistent four-region
shell no longer matches the desired scenery-builder workflow. The subsequent
UI/UX architecture migration is specified in
[`ui-ux-overhaul-plan.md`](ui-ux-overhaul-plan.md). It preserves the frozen
phase history above while delivering contextual Build, Terrain, Particles,
Materials, and Output workspaces around the live Scene viewport.
