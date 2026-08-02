# Implementation phases

This is the canonical delivery sequence for the scenery-authoring product. A
phase is complete only when its data model, editor workflow, renderer path,
portable persistence, migration, and verification agree.

The immutable scope baseline is preserved in
[`original-phase-plan.md`](original-phase-plan.md). Review that snapshot before
changing phase boundaries or declaring a phase complete.

| Phase | Deliverable | Status |
| --- | --- | --- |
| 1. Project foundation | Unified versioned `ProjectDocument`, forward migrations, recovery cache, command-based undo/redo, legacy localStorage import, and portable `.painterly` bundles. | Complete |
| 2. Editor shell | Persistent Outliner, Viewport, Inspector, collapsible Asset Editor, and one ordered selection set. | Complete |
| 3. Object authoring | Runtime object IDs, GLB import, transforms, duplicate/delete, grouping, multi-select, grounding, and imported material slots. | Complete |
| 4. Material system | Named material library, typed material node graphs, texture/UV inputs, and per-slot assignment to imported meshes. | Complete |
| 5. Terrain | Chunked heightfield, sculpting, surface layers, splat painting, LOD, holes, and water. | Complete |
| 6. Scatter | Named scatter assets and vegetation placement over the sculpted terrain. | Complete |
| 7. Output | Named cameras, configurable still rendering, camera keyframes, and video export. | Complete |

Phase numbering does not change when prerequisite work is discovered. A late
object-import fix remains Phase 3 work; portable-container work remains Phase 1.

The current project format is v6. Terrain uses a 129² persisted heightfield
split into 32-cell render chunks, with byte splat/hole fields, textured surface
layers, three-level mesh LOD, and regional water bodies. Scatter graphs are
named library assets and every vegetation placement path samples the authored
heightfield; dense scenes reproject explicitly after sculpt passes so brush
input never triggers a blocking full-graph rebuild. The camera section persists named views, keyframe tracks, still
settings, and WebM export settings.
