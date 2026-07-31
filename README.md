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

## Layout

- `src/generator/` — the Babylon scene, materials, shaders, effects pipeline
- `src/ui/` — the Svelte editor and node graph (renderer-agnostic)
- `src/reflection/` — the standalone shader-iteration harness at `/reflection/`
- `docs/shader-pipeline.md` — the authoritative per-pass ownership contract;
  read it before touching a render pass
