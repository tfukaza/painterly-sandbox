# Original seven-phase plan

This file is the frozen baseline for the project roadmap. It preserves the
original phase boundaries and deliverables exactly so that later planning,
implementation notes, or compacted conversations cannot silently redefine the
scope. Do not rewrite this table to match implementation details; record those
in `implementation-plan.md` instead.

| Phase | Deliverable |
|---|---|
| 1. Project foundation | Unified versioned `ProjectDocument`, forward migrations, recovery cache, command-based undo/redo, and import of the four legacy localStorage documents. No visible behavior change. |
| 2. Editor shell | Persistent Outliner, Viewport, Inspector, and collapsible Asset Editor. Replace mode-swapping with one ordered selection set. |
| 3. Object authoring | Runtime object IDs, GLB import, transform/rotate, duplicate/delete, grouping, multi-select, grounding, and material slots. Replace hardcoded showcase-object unions and probe assumptions. |
| 4. Material system | Named material library, material node graphs, texture/UV inputs, and per-slot assignment to imported meshes. |
| 5. Terrain | Chunked heightfield, sculpting, surface layers, splat painting, LOD, holes, and water. |
| 6. Scatter | Re-scope the meadow graph as a scatter asset and place vegetation over the sculpted terrain. |
| 7. Output | Named cameras, configurable still rendering, camera keyframes, and video export. |

## How to use this baseline

- Compare proposed work against this file before starting a new phase.
- Keep phase numbers stable when prerequisite or corrective work is discovered.
- Use `implementation-plan.md` for current status, refinements, and verification.
- Treat a phase as complete only when every deliverable in its original row is
  accounted for in the implementation or explicitly documented as deferred.
