# Product definition

This document defines what Painterly Sandbox is becoming and what it refuses to
become. It is the reference a feature is checked against before it is built. The
"Today" column of every table describes shipped behaviour and must stay honest;
when a target lands, move it left rather than deleting the row.

The project began as Terrain Lab, a shader experiment inside a video game, and
its architecture still carries that history: a hardcoded meadow, a fixed sample
object roster, and fixed sample materials. The direction below is a deliberate
break from that shape.

## What it is

A browser-based authoring tool for painterly scenery. An author sculpts terrain,
paints its surfaces, imports and places props, scatters vegetation, authors
materials as node graphs, and renders stills and video.

The stylized render is the product. Painterly Sandbox is not a previsualisation
step for some other renderer — what the viewport shows is what ships.

## Product model: a scene-building sandbox

Painterly Sandbox should feel first like a **scene builder**. Its interaction
model borrows the immediacy of construction sandbox games: place, move, group,
paint, stamp, customize, undo, and keep shaping the world directly. RollerCoaster
Tycoon, Cities: Skylines, and the stakeholder's “Tiny Blade” reference are useful
analogies for that low-friction building loop, not feature checklists or visual
templates.

The second half of the product is engine-grade authoring depth, deliberately
narrowed to **level editing and material editing**. Authors need hierarchy,
exact transforms, reusable assets, terrain and scatter tools, shared materials,
node graphs, cameras, diagnostics, and predictable rendering. They do not need
the rest of a general-purpose game engine: gameplay systems, scripting,
character pipelines, simulation authoring, or engine interchange.

The outcome ladder is therefore:

1. **Immediate job:** assemble and customize a scene through direct, reversible
   building interactions.
2. **Useful result:** produce a coherent painterly environment with authored
   terrain, props, vegetation, materials, lighting, and cameras.
3. **Higher-level goal:** let an environment artist move from an idea to a
   finished still or video without learning or managing an entire game engine.

## Who it is for

Environment and background artists building dioramas and scenery. The tool
assumes an author who wants deep, non-destructive parameter control over how a
surface reads, in the way Substance Painter assumes it — not one who wants a
scene assembled for them from presets.

## Non-goals

These are refusals, not "not yet". A feature request that lands in this list is
declined rather than deferred.

- **Character animation authoring.** Rigged models may be imported, posed, and
  placed. Keyframing a character is out of scope. Camera keyframes are the one
  exception, and exist only to serve video output.
- **Scripting and gameplay.** No visual scripting, no runtime logic, no
  triggers, no simulation beyond what the renderer needs.
- **Character-focused workflow.** The subject is background and scenery.
  Characters are set dressing that an author imports, not the thing the tool is
  organised around.
- **Engine interchange.** No glTF or USD export. Painterly shading does not
  survive a round-trip into Unreal, Unity, or Blender, so exporting the scene
  would export a lie. Rendered output is the deliverable.
- **Collaborative editing.** One author, one project, one browser.

## Invariants

- The scene is the document. The scatter graph is one asset inside it, not the
  document itself. `ProjectDocument` is now the persisted authority; the
  scatter graph is one versioned asset section inside it. Portable saves use a
  versioned `.painterly` container whose manifest, binary model entries, and
  texture entries are checksummed independently.
- Direct manipulation owns scene authoring — outliner, viewport, gizmos,
  inspector. Object placement is never expressed as a node graph.
- Node graphs own two jobs and no others: material authoring and procedural
  scatter. A third graph type requires a change to this document.
- Every authored artifact is addressable by a stable runtime id. Renderer
  eligibility is derived from the project's imported objects and material
  assignments, never from a fixed sample-object union.
- Terrain topology is a heightfield. Caves, overhangs, and arches are placed
  meshes combined with a terrain hole mask; they are never terrain geometry.
- The project file is the authority and localStorage is a cache. During early
  alpha, schema changes are explicit clean cutovers: the loader accepts only
  the exact current version and leaves incompatible recovery data untouched.
- Undo belongs to the document layer, so that one history covers every panel.
  A panel that mutates state outside that layer is a defect.

## Committed systems

| System | Today | Target |
| --- | --- | --- |
| **Materials** | A named, runtime-ID IBR library with Diffuse, Specular, Glossy, and Glass presets. Typed color, scalar, image texture, UV channel, UV transform, and color-mix nodes compile through one shared illustrated shader backbone. GLB material names become per-instance slots in the Inspector; unassigned authored appearance is translated to IBR before rendering. Imported IBR meshes participate in selective auxiliary/final effects using runtime object IDs and lazy per-object probes. PNG/JPEG/WebP bytes are embedded in portable bundles. | Extend the graph compiler with illustrated normal channels and reusable subgraphs. |
| **Terrain** | A persisted 129² heightfield rendered as independently rebuilt 32-cell chunks with three distance LODs. Viewport brushes raise/lower, smooth, flatten, paint byte splat maps, and cut/fill a hole mask. Named surface layers use colors or imported textures with per-layer UV scale; regional water bodies are authored in the Inspector. | Stream/compress larger terrain fields and add terrain-normal object conforming. |
| **Objects** | A fresh scene contains only terrain and the lightweight editor cube. The Assets browser exposes virtual Cube, Sphere, and Cylinder meshes plus explicitly imported self-contained GLBs. Every placed instance supports runtime IDs, naming, visibility, hierarchy, grouping, multi-select, duplicate/delete, move/rotate/scale gizmos, and material slots. Reusable examples remain source-only and are not client assets. | Add Plane, external-file `.gltf`, snapping, and terrain-normal conforming. |
| **Particles** | A named runtime-ID asset library with create, duplicate, rename, delete, and one active graph. All ground cover, blades, foliage, and shrubs sample the sculpted heightfield when their placement buffers are built. The file schema retains its `scatter` key for compatibility. | Add multiple simultaneous particle instances, masks, and object-library inputs. |
| **Output** | Named cameras persist saved views and timed keyframes. Authors configure still dimensions, PNG/JPEG format, quality, file name, video duration/FPS, and export stills or WebM directly from Camera tools. | Add offline deterministic frame rendering, MP4 encoding, and non-camera animation tracks. |

## Completed extension phase

**Phase 8 — arbitrary-object render parity** completed the renderer portion of
the original object-authoring promise. Stable runtime object IDs are now the
authority for selective auxiliary effects and reflection/environment capture
eligibility. Imported painterly meshes enter those paths according to their
runtime material assignments, and their resources follow scene lifetime rather
than a fixed showcase roster.

Phase 8 shipped with:

- adding an eligible imported painterly mesh registers its runtime ID with the
  selective auxiliary MRT/object-ID and final painterly-effect paths;
- probe/capture resources are created or refreshed dynamically and lazily from
  actual demand, with no fixed-roster allocation or scheduling assumption;
- removing, hiding, or making the last mesh for an object ineligible removes it
  from those paths and disposes orphaned resources cleanly; and
- automated lifecycle coverage plus browser verification show effect parity on
  an imported mesh and no stale rendering after its removal.

The phase deliberately excludes snapping and terrain-normal conforming,
normal/ORM material channels, multiple simultaneous scatter instances, and
offline deterministic rendering. Those remain later-phase work in their
respective systems.

## Chokepoints

These are the specific things that block the targets above. They are recorded
here because each is larger than it looks.

| Chokepoint | Why it is hard |
| --- | --- |
| Terrain payload scale | Height, hole, and splat fields currently remain base64 in the manifest/recovery snapshot. Larger terrains should move those fields into compressed bundle entries and stream chunks on demand. |
| Project container scale | Save/Open use a versioned `.painterly` container: a validated JSON manifest plus contiguous, checksummed binary GLB and texture entries. The live document and local recovery cache still inline binary bytes as base64; heightfields need streaming entries and optional compression rather than larger recovery snapshots. |

## What already generalizes

The renderer is the asset worth preserving, and most of it is already
object-agnostic.

- `ShowcaseEffectsPipeline`, the auxiliary MRT, the visibility predicate,
  `ShaderContractRegistry`, and `FrameUniforms` key on registered meshes, not on
  meadow concepts. They carry over unchanged.
- `createPainterlyReflectionMaterial` accepts an authored-UV sRGB base-color
  texture and now compiles Diffuse, Specular, Glossy, and Glass variants. GLB
  source color, texture, alpha, and culling metadata are translated before the
  source material can reach a visible mesh.
- The document → pure compile → apply pipeline in `src/ui/graph/compile.ts` is
  the right shape for every graph type in the target. Only its vocabulary is
  meadow-specific.
- The invariant and ownership discipline in `shader-pipeline.md` is what makes
  a "professional-grade" claim defensible. Extend it rather than starting a new
  convention.
