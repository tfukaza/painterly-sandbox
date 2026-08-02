# IBR material-system implementation plan

Status: integrated on `codex/ibr-ui-integration`. The current schemas are
project v8, materials v3, and scatter graph v40. Project documents v0-v7,
recovery snapshots, portable bundles, and the four legacy browser-storage
domains migrate forward; malformed and future data remains preserved and
blocked.

## Outcome

Painterly Sandbox will expose four general-purpose Illustration-Based
Rendering (IBR) surface shaders:

1. **IBR Diffuse** — the existing illustrated diffuse response without
   reflection or specular layers.
2. **IBR Specular** — the existing illustrated reflection and specular layers
   without a diffuse contribution.
3. **IBR Glossy** — diffuse plus specular/reflection. The current
   `painterly-reflection` / “Painterly specular” material becomes this shader.
4. **IBR Glass** — transparent/transmitted color plus the IBR specular layer.

`IBR Transparent` is an internal composition primitive, not a fifth public
material in this phase. This resolves the requested formula—Glass is
Transparent plus Specular—without putting a redundant material in the user
menu. Glossy remains opaque; the request's later “gloss with transparency” is
treated as “glass with transparency.”

Grass becomes a fifth renderer-owned shader, **IBR Grass**, but it is not a
general material asset. It can only be constructed from a terrain/scatter
grass layer and can never be assigned to an object material slot.

No user-visible scene surface will render through Babylon's PBR material
pipeline. Imported GLB appearance inputs may be read from their source
materials, but those source PBR materials will be translated to IBR before a
visible frame.

## Current architecture and why it must change

The current implementation has several couplings that make adding four
surfaces by copying files risky:

- `src/materials/graph.ts` only admits `pbr` and `painterly-reflection` surface
  kinds. It also builds compiled project definitions from types in
  `src/generator/showcase-material.ts`, coupling portable project materials to
  a legacy showcase.
- `src/reflection/painterly-material.ts` is already a composite shader. Its
  beauty output mixes a diffuse layer with stylized environment reflection,
  then adds regular and exaggerated specular. It is therefore the starting
  point for IBR Glossy, not IBR Specular.
- `src/generator/scene.ts` has two project-material paths: a cached
  `PBRMaterial` path and a painterly path. Imported meshes with a null material
  assignment render their GLB-authored Babylon material directly, which is
  commonly PBR.
- Terrain and grass are dual-pipeline systems. Terrain is a `PBRMaterial` plus
  `PainterlyShaderMaterialPlugin`; grass constructs both a `PBRMaterial` plus
  `BladeLightingPlugin` and an `IllustrationBladeMaterial`, then switches at
  runtime using `groundShading` and per-layer `shadingMode`.
- `src/generator/illustration-material.ts` owns terrain, blade, shrub, leaf,
  and depth shader code in one large module. The existing grass shader is not
  a material module with a clear domain boundary.
- The cutover increments the project document to v8, materials to v3, and the
  scatter graph to v40. The material graph remains v1 because its current
  version admits only the new IBR surface domain. Older material shapes are
  rejected rather than migrated or silently normalized.

## Target domain model

### General object surfaces

Introduce a renderer-independent material package under
`src/materials/ibr/`:

```ts
export const IBR_SURFACE_KINDS = [
  'ibr-diffuse',
  'ibr-specular',
  'ibr-glossy',
  'ibr-glass',
] as const;

export type IbrSurfaceKind = (typeof IBR_SURFACE_KINDS)[number];
```

Use one typed preset registry as the source for names, default parameters,
icons/labels, graph sockets, and renderer feature flags. Creating a material
copies a preset into an ordinary editable project material; the preset itself
is built into the application and immutable.

The registry's feature matrix is:

| Surface | Diffuse | Reflection/direct specular | Transparent base | Opaque depth write |
| --- | ---: | ---: | ---: | ---: |
| IBR Diffuse | Yes | No | No | Yes |
| IBR Specular | No | Yes | No | Yes |
| IBR Glossy | Yes | Yes | No | Yes |
| IBR Glass | No | Yes | Yes | No |

IBR Specular is intentionally opaque and has no diffuse lighting
contribution. Regions with no reflection/highlight use its authored dark base;
transparency belongs only to the Glass composition.

Split the current monolithic `PainterlyParams` into reusable typed groups:

- `IbrCommonParams`: base color/texture, UV mapping, outline, artistic bevel;
- `IbrDiffuseParams`: ambient color, diffuse gain, bands, softness, ramp,
  lighting filter;
- `IbrSpecularParams`: direct highlight, reflection gain/blur, bands, ramp,
  rim response, exaggerated highlight, selective bloom;
- `IbrTransmissionParams`: tint, opacity, and optional artist-controlled
  screen distortion.

Avoid physical vocabulary in the public contract. `metallic` is removed;
`roughness` becomes the relevant artistic control (`specularSpread`,
`reflectionBlur`, or band softness); and the current Schlick controls are
presented as face/rim reflectivity and rim exponent. Output-compatible math
can remain during the refactor, but it is no longer described as a dielectric
BRDF.

### Shader composition

Do not fork four copies of the GLSL source. Extract the current painterly
shader into a shared IBR shader core and compile variants with feature defines:

```text
IBR_DIFFUSE
IBR_SPECULAR
IBR_TRANSMISSION
IBR_AUXILIARY
IBR_AUXILIARY_BLOOM_SOURCE
```

The same functions—diffuse ramp, reflection banding, specular ramp, outline,
and auxiliary writes—remain shared. A small composition function determines
which layers contribute to the final color. This keeps Glossy pixel-compatible
with the current painterly material while making Diffuse and Specular true
layer extractions.

Retain one material factory such as `createIbrMaterial(scene, surface,
options)`. Beauty, full-auxiliary, and bloom-source variants must all receive
the same surface kind and parameter set. The current per-object reflection
probe and selective-effects resource lifetime should remain intact for the
three specular-capable surfaces; IBR Diffuse does not need an object reflection
probe.

### Glass and transparency

The first Glass implementation should be artistically transparent, not a PBR
transmission simulation:

- render in Babylon's transparent queue with premultiplied alpha;
- keep depth testing, use an opaque depth prepass only if sorting artifacts
  require it, and do not write the ordinary opaque depth buffer in the beauty
  pass;
- transmit a tinted view of the scene behind the surface and add IBR specular
  and reflection above it;
- allow an initial zero-distortion implementation, then add screen-space
  distortion behind the same `IbrTransmissionParams` contract if needed;
- write actual material alpha to the full auxiliary pass instead of the
  current hard-coded `1.0` coverage;
- keep selective specular bloom independent of base opacity so a faint pane
  can still produce an authored highlight.

At minimum, an object behind an IBR Glass object must remain visible and the
glass highlight must remain visible. Multiple intersecting transparent meshes
and physically correct refraction are explicitly outside this first phase.

### IBR Grass scope

Move the blade shader and its material wrapper out of
`src/generator/illustration-material.ts` into a terrain-owned package, for
example:

```text
src/terrain/materials/ibr-grass-material.ts
src/terrain/materials/ibr-grass-shaders.ts
src/terrain/materials/ibr-grass-uniforms.ts
```

Rename `IllustrationBladeMaterial` to `IbrGrassMaterial`. Its constructor
remains renderer-internal and takes a compiled grass-layer contract. Do not add
`ibr-grass` to `IbrSurfaceKind`, the built-in general preset registry, project
material assets, or object material-slot UI.

Enforce the boundary in types rather than only hiding a button:

- `createMaterialAsset` accepts only `IbrSurfaceKind`;
- terrain/scatter compilation produces `CompiledIbrGrassMaterial`;
- only the terrain/scatter renderer can construct `IbrGrassMaterial`;
- project validation rejects `ibr-grass` in a general material graph.

The current dual grass path can then be removed. `PainterlyBladeCover` should
own only `IbrGrassMaterial`; delete its `PBRMaterial`,
`BladeLightingPlugin`, `groundShading` switch, and layer `shadingMode` switch.
Wind, bend, thin-instance attributes, root/tip color expressions,
translucency, terrain-normal sampling, and prop shadows remain features of IBR
Grass.

## Removing PBR from visible rendering

“No PBR” is broader than deleting the PBR option from the material menu. The
implementation should audit and replace these paths:

1. **Project materials:** delete the `pbr` graph surface and the
   `createProjectMaterial` PBR branch.
2. **Imported GLBs:** replace the current “null means render the authored
   material” behavior with “null means preserve source appearance inputs.” A
   runtime adapter should read base color, base texture, alpha mode, and
   double-sided state from the loaded Babylon material and cache an IBR
   Diffuse or IBR Glass material for the mesh. It must never leave the authored
   PBR material assigned for rendering.
3. **Terrain:** replace `PBRMaterial` plus
   `PainterlyShaderMaterialPlugin` with a dedicated IBR terrain material. Keep
   splat/base textures, terrain normals, detail, shade ramps, holes, brush
   preview, and debug views, but remove `metallic`, ORM, and the PBR/reference
   stage toggles.
4. **Grass and foliage:** remove `BladeLightingPlugin` and all stock-PBR
   fallback branches. Grass uses IBR Grass; broadleaf and shrub surfaces use
   their dedicated illustration materials or a suitable IBR surface variant.
5. **Scene helpers:** replace the editor cube's PBR material with IBR Diffuse
   and water's current transparent standard material with IBR Glass. Unlit
   skyboxes, gizmos, pick proxies, and debug lines may keep simple utility
   materials because they are not authored scene surfaces.
6. **Reflection lab:** replace the PBR baseline and PBR test ground with IBR
   fixtures, or quarantine the baseline outside the shipped product build.
   Production `src/` should have no direct `PBRMaterial` render path when the
   cutover is complete.

The GLB loader may internally instantiate Babylon PBR materials while parsing;
the acceptance condition is that they are translated before they are visible,
not that third-party loader internals cease to use PBR classes.

## Project data and forward migration

### Graph contract

Use the current IBR-only graph version and make the output node's `surface` an
`IbrSurfaceKind`. `compileMaterialGraph` returns an `IbrMaterialDefinition`
from the new material package and never imports legacy showcase types.

Graph ports should be surface-specific:

- Diffuse: base color/texture and diffuse controls;
- Specular: specular/reflection controls;
- Glossy: the union of Diffuse and Specular;
- Glass: transmission tint/opacity plus Specular.

The material-node UI should obtain labels and port descriptors from the preset
registry rather than branching on `pbr` versus “everything else.” This is the
main seam to hand to the UX-overhaul branch.

### Migration behavior

The current schema accepts only the four IBR surface kinds. The v7→v8
migration converts the two legacy object surfaces to IBR Glossy and IBR
Diffuse, rewrites their built-in IDs and scene-slot references, preserves
texture/UV graph topology, and removes unsupported physical-response edges.
It also converts scatter graph v39→v40 by removing retired ground, detail, and
blade shading-mode fields. User-renamed materials keep their names; only
untouched defaults receive current IBR names.

Project loading runs the complete v0→v8 forward chain for recovery and
portable bundles. Legacy browser-storage imports use the same conversions.
Malformed or future data is never overwritten and blocks recovery writes.

New projects should create materials from the four built-in presets. The
creation menu exposes all four shader types, while a project only stores the
editable material assets actually created or seeded by the default project.

Legacy serialized aliases exist only inside migration code and tests; runtime
types, creation APIs, validation, UI, and rendering remain IBR-only.

## Implementation sequence

### Phase 1 — contracts, registry, and clean cutover

1. Add `src/materials/ibr/types.ts` and `presets.ts`.
2. Decouple material graphs from `showcase-material.ts`.
3. Make current graph validation IBR-only and add the project/graph migrations.
4. Change creation APIs from the two legacy kinds to `IbrSurfaceKind`.
5. Update unit tests for default creation, compile, validation, and round-trip.

This phase deliberately keeps UI edits narrow because another branch is
overhauling the interface. It should expose a stable registry/descriptor API
that the new UI can consume after rebase.

### Phase 2 — shared IBR shader and three opaque variants

1. Move/rename the current painterly shader behind the new factory.
2. Extract diffuse and specular parameter groups and feature defines.
3. Make IBR Glossy pixel-compatible with the current composite.
4. Implement IBR Diffuse and IBR Specular by disabling layers in the shared
   composition—not by zeroing arbitrary user parameters.
5. Update reflection probes and selective-effects registration so only
   specular-capable variants pay those costs.

### Phase 3 — IBR Glass

1. Add transmission parameters and transparent render-state handling.
2. Make beauty and auxiliary output alpha-aware.
3. Verify object sorting, depth behavior, outline behavior, and selective
   bloom with overlapping opaque geometry.
4. Reuse IBR Glass for terrain water where the domain inputs are compatible.

### Phase 4 — IBR Grass and terrain

1. Extract and rename the existing illustration blade material.
2. Collapse the grass dual path to IBR Grass only.
3. Replace the PBR-backed terrain plugin with an IBR terrain material.
4. Remove `groundShading`, per-layer PBR/inherit shading selection, ORM,
   metallic, and PBR reference toggles from runtime contracts and presets.
5. Convert remaining broadleaf/shrub authored surfaces to IBR-only paths.

### Phase 5 — imported assets and final PBR purge

1. Add and cache the GLB source-appearance-to-IBR adapter.
2. Convert the editor cube, water, and shipped reflection fixtures.
3. Remove legacy showcase material definitions after all consumers use the
   IBR registry.
4. Update product/shader documentation and remove stale “PBR” UI labels.
5. Run the repository-wide audit and performance comparison.

## Verification and acceptance criteria

### Automated contract tests

- Each public preset creates a valid graph and compiles to the same surface
  kind.
- `ibr-grass` cannot be created as a project material or assigned to an object
  slot.
- Legacy object-material graphs migrate to their corresponding IBR surface,
  while malformed surface kinds still fail validation.
- Project documents v0-v7 migrate forward; future versions remain blocked.
- Serialization, bundle round-trip, undo/redo, duplicate, rename, replace, and
  material reference indexing remain valid for all four surfaces.
- Material cache/probe/texture disposal has no leaks when changing surface
  kinds or deleting objects.

### Shader and visual tests

Use the same sphere, cube, cylinder, and imported train fixture for all four
surfaces:

- Diffuse has no environment reflection or direct specular highlight.
- Specular has no diffuse band contribution.
- Glossy matches the existing painterly composite within an agreed image
  tolerance before intentional naming/default changes.
- Glass visibly transmits an object behind it and retains specular/reflection
  highlights.
- Auxiliary color/coverage/depth/object-ID buffers remain aligned with beauty
  output, including Glass alpha.
- IBR Grass retains current wind, bend, root/tip color, terrain grounding,
  shadows, and thin-instance performance.

### PBR exit checks

- No user-facing creation control or graph output mentions PBR.
- No visible project, terrain, grass, foliage, water, or imported source mesh
  is assigned a Babylon PBR material after renderer reconciliation.
- A repository audit documents every remaining `PBRMaterial` or `pbr` token;
  any survivor must be historical documentation, a source-appearance adapter,
  or a non-shipped test fixture.
- `npm run check` and `npm run test:e2e:critical` pass; add focused visual E2E
  coverage for the four material variants before deleting legacy fixtures.

## Integration boundary with the UX overhaul

The rendering branch should own the IBR types, preset descriptors, graph
compiler, validation, runtime materials, and tests. It should avoid redesigning
material browser or node-canvas layout. The UX branch can consume these stable
contracts:

- `IBR_SURFACE_PRESETS` for creation choices, labels, and descriptions;
- `IbrSurfaceKind` in creation callbacks;
- surface-specific port descriptors for the output node;
- `isAssignableObjectSurface(kind)` so IBR Grass never appears in the general
  picker.

Rebase after the UX branch lands, then make the final small adapter edits to
its material-create controls and output-node presentation. This keeps the
renderer work independent and makes conflicts mostly mechanical.

## Decisions locked for implementation

- Existing painterly/specular code becomes the shared backbone for **IBR
  Glossy** and **IBR Specular**, with serialized aliases confined to migration.
- **IBR Glossy is opaque.** Transparency belongs to **IBR Glass**.
- **IBR Transparent is an internal layer**, not a fifth public material in
  this phase.
- **IBR Grass is terrain/scatter-owned** and cannot enter the object material
  library.
- Physical material rendering is deleted outright; old alpha projects remain
  compatible through a narrowly scoped production migration layer.
- One shared shader core supplies the four general surfaces; source-copy
  variants are not acceptable.

## Terminology audit allowlist

Historical physical-material terminology is allowed only in this handoff,
legacy-token migration code, and migration fixtures/tests. Product-facing UI,
README content, current product documentation, presets, accessible labels, and
runtime error messages must use IBR terminology. The repository terminology
audit enforces this boundary.
