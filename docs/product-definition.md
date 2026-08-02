# Product definition

This document defines what Painterly Sandbox is becoming and what it refuses to
become. It is the reference a feature is checked against before it is built. The
"Today" column of every table describes shipped behaviour and must stay honest;
when a target lands, move it left rather than deleting the row.

The project began as Terrain Lab, a shader experiment inside a video game, and
its architecture still reflects that: one hardcoded meadow, four hardcoded
objects, two hardcoded materials. The direction below is a deliberate break from
that shape.

## What it is

A browser-based authoring tool for painterly scenery. An author sculpts terrain,
paints its surfaces, imports and places props, scatters vegetation, authors
materials as node graphs, and renders stills and video.

The stylized render is the product. Painterly Sandbox is not a previsualisation
step for some other renderer — what the viewport shows is what ships.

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
- Every authored artifact is addressable by a stable runtime id. Compile-time
  string unions such as `SHOWCASE_OBJECT_IDS` and `SHOWCASE_MATERIAL_IDS`
  (`src/generator/showcase-material.ts:13,19`) cannot describe user-created
  content and are replaced, not extended.
- Terrain topology is a heightfield. Caves, overhangs, and arches are placed
  meshes combined with a terrain hole mask; they are never terrain geometry.
- The project file is the authority and localStorage is a cache. A document
  version bump migrates the author's work. It never discards it — today
  `validateGraph` returns `null` on any version mismatch
  (`src/ui/graph/persist.ts:27`), silently destroying saved scenes at
  `GRAPH_DOC_VERSION = 39`.
- Undo belongs to the document layer, so that one history covers every panel.
  A panel that mutates state outside that layer is a defect.

## Committed systems

| System | Today | Target |
| --- | --- | --- |
| **Materials** | A named, runtime-ID material library with create, duplicate, rename, and delete. PBR and painterly surfaces are authored in the shared SnapEngine-style node canvas; typed color, scalar, image texture, UV channel, UV transform, and color-mix nodes compile into Babylon materials. GLB material names become per-instance slots in the Inspector. PNG/JPEG/WebP bytes are embedded in portable bundles. | Extend the graph compiler with normal/ORM channels, reusable subgraphs, and renderer-wide painterly post effects for arbitrary imported meshes. |
| **Terrain** | A persisted 129² heightfield rendered as independently rebuilt 32-cell chunks with three distance LODs. Viewport brushes raise/lower, smooth, flatten, paint byte splat maps, and cut/fill a hole mask. Named surface layers use colors or imported textures with per-layer UV scale; regional water bodies are authored in the Inspector. | Stream/compress larger terrain fields and add terrain-normal object conforming. |
| **Objects** | A runtime-id scene supports naming, visibility, hierarchy, grouping, multi-select, duplicate/delete, and move/rotate/scale gizmos. Authors can import a self-contained GLB into the project model library and place grounded instances from it. External-file `.gltf`, snapping, and terrain-normal conforming remain. | Import glTF/GLB from disk. Place, transform, duplicate, delete, name, group. Multi-select. Snapping and ground conforming. |
| **Scatter** | A named runtime-ID asset library with create, duplicate, rename, delete, and one active graph. All ground cover, blades, foliage, and shrubs sample the sculpted heightfield when their placement buffers are built. | Add multiple simultaneous scatter instances, masks, and object-library inputs. |
| **Output** | Named cameras persist saved views and timed keyframes. Authors configure still dimensions, PNG/JPEG format, quality, file name, video duration/FPS, and export stills or WebM directly from Camera tools. | Add offline deterministic frame rendering, MP4 encoding, and non-camera animation tracks. |

## Chokepoints

These are the specific things that block the targets above. They are recorded
here because each is larger than it looks.

| Chokepoint | Why it is hard |
| --- | --- |
| `SHOWCASE_OBJECT_IDS` as a compile-time union | Scene authoring and picking now use arbitrary stable runtime ids, including imported models. The showcase-only reflection scheduler and GPU auxiliary object-ID encoding remain fixed unions, so imported objects do not yet participate in per-object painterly reflection effects. |
| Terrain payload scale | Height, hole, and splat fields currently remain base64 in the manifest/recovery snapshot. Larger terrains should move those fields into compressed bundle entries and stream chunks on demand. |
| Reflection probes | One 512³ probe per showcase object, created eagerly, with a scheduler tuned for four (`scene.ts:5146`). Fifty imported props is a different problem and needs a shared or lazily-refreshed environment capture. |
| Project container scale | Save/Open use a versioned `.painterly` container: a validated JSON manifest plus contiguous, checksummed binary GLB and texture entries. The live document and local recovery cache still inline binary bytes as base64; heightfields need streaming entries and optional compression rather than larger recovery snapshots. |
| Painterly effects for arbitrary objects | Imported slots can now compile and render painterly graphs against the shared environment capture. The selective auxiliary MRT/final-Kuwahara path remains showcase-only, so arbitrary meshes do not yet receive those screen-space painterly effects. |

## What already generalizes

The renderer is the asset worth preserving, and most of it is already
object-agnostic.

- `ShowcaseEffectsPipeline`, the auxiliary MRT, the visibility predicate,
  `ShaderContractRegistry`, and `FrameUniforms` key on registered meshes, not on
  meadow concepts. They carry over unchanged.
- `createPainterlyReflectionMaterial` already accepts an authored-UV sRGB
  base-color texture and already reads GLB-embedded PBR base color. That is the
  seam the material system builds on rather than replaces.
- The document → pure compile → apply pipeline in `src/ui/graph/compile.ts` is
  the right shape for every graph type in the target. Only its vocabulary is
  meadow-specific.
- The invariant and ownership discipline in `shader-pipeline.md` is what makes
  a "professional-grade" claim defensible. Extend it rather than starting a new
  convention.
