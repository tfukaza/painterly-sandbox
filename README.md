# Painterly Sandbox

Painterly Sandbox asks: “How do you render objects as if they were painted by
hand?” It is a Svelte and Babylon.js environment for authoring painterly
materials and testing them against procedural terrain, foliage, lighting,
interaction, and meadow sound.

## Getting started

The node editor compiles from `SnapEngineJS`, which ships as a submodule, so
clone with it:

```sh
git clone --recurse-submodules <this repo>
npm install
npm run dev
```

If you already cloned without `--recurse-submodules`:

```sh
git submodule update --init
```

## Commands

```sh
npm run dev        # vite, opens the editor at /?dev=true
npm run check      # typecheck + unit tests + build
npm run test:e2e   # Playwright; needs a real GPU (ANGLE Metal on macOS)
```

The ordinary route opens the public loading and tour flow. `?dev=true` opens
the vertical editor directly, which is what `npm run dev` does. An explicit
`view=horizontal|preview|vertical` query overrides the dev layout.

Use **Save** in the Outliner to download a portable `.painterly` project and
**Open** to restore one. The bundle keeps the project manifest, imported GLBs,
and material textures together; localStorage remains a recovery cache for the
open project.

A fresh project contains the authored terrain and the lightweight editor cube;
it does not preload scenery models. Reusable example GLBs live in
`source-assets/import-library/models/`, outside the client build. Choose
**Import GLB** in the Outliner's Models library to copy one into the current
project, then place it from that library. A model appears in the scene only
after this explicit import-and-place workflow.

Materials live in a named asset library in the Outliner. Open one to author its
PBR or painterly surface in the node canvas, including image textures and UV
transforms, then assign it to an object slot in the Inspector.

Select **Terrain** in the Outliner to sculpt, smooth, flatten, paint surface
layers, cut or fill holes, tune chunk LOD, and place water bodies. Surface
layers can reuse imported texture assets and their own UV scale. Scatter graphs
are named assets in the Outliner; the active scatter places its ground cover,
blades, foliage, and shrubs on the sculpted heightfield. Dense scatter remains
stable while sculpting; use **Reproject scatter to terrain** in the Terrain
inspector after a terrain pass to rebuild placement against the latest shape.

Open **Camera tools** in the viewport to create named cameras, save the current
view, add timed keyframes, configure still dimensions/format, capture a still,
or export the active keyframe track as WebM video.

### Known failures

9 of the 31 Playwright tests fail, all in `e2e/node-canvas.spec.ts` — the
default graph renders 35 nodes where the spec expects 29, and node headings
such as "Foliage" do not render at all. **These predate this repository**: the
same tests fail identically in the `exist-lab` monorepo this was extracted
from, with the same counts on the same lines. They point at drift between the
specs and the pinned SnapEngineJS submodule, not at the extraction. The other
22 tests, the full unit suite, typecheck and build are all green.

## Layout

- `src/generator/` — the Babylon scene, materials, shaders, effects pipeline
- `src/ui/` — the Svelte editor and node graph (renderer-agnostic)
- `src/reflection/` — the standalone shader-iteration harness at `/reflection/`
- `docs/shader-pipeline.md` — the authoritative per-pass ownership contract;
  read it before touching a render pass

## Direction

The project is moving from a single-scene meadow shader lab to a scenery
authoring tool. Read these before proposing a feature:

- `docs/product-definition.md` — what the software is, its non-goals, and the
  systems it commits to, with today's behaviour stated alongside each target
- `docs/editor-shell.md` — the panel layout, selection model, and project
  document that replace today's mode-swapping and four localStorage blobs
