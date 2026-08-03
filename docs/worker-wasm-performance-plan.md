# Worker and WebAssembly performance plan

## Goal

Keep the renderer thread available for Svelte, input, Babylon scene coordination,
and WebGL submission. CPU-only work crosses a typed task boundary and returns
transferable buffers; Babylon objects and GPU uploads remain on the renderer.

## Implemented now

1. A bounded compute pool leaves one logical CPU available to the renderer and
   caps itself at four workers.
2. Blade placement, field evaluation, terrain reprojection, per-instance
   matrices, colors, bend, and wind attributes run as one worker task per layer.
   Repeated edits are latest-only and stale results never replace current data.
3. Procedural ground color, terrain-normal, shade-noise, blade-debug, and shrub
   mask/tint textures bake in workers.
4. Terrain chunks and their LODs are generated as typed arrays in workers.
   Height/hole changes identify dirty chunks, include seam neighbors, and keep
   the old mesh resident until replacement geometry is ready.
5. The terrain heightfield is decoded once per project-terrain update. Scatter
   sampling uses that runtime snapshot instead of decoding persisted base64 for
   every instance.
6. GLB inspection/base64 conversion, texture base64 conversion, and portable
   project bundle encode/decode run in dedicated, single-worker queues. Large
   input/output byte buffers use transfer lists.

## Runtime contract

- Commands contain serializable data only. No DOM, Babylon Scene, Mesh,
  Material, Texture, or WebGL object crosses the boundary.
- Large outputs are `Float32Array`, `Uint32Array`, or `Uint8Array` and their
  buffers are transferred rather than cloned.
- Interactive rebuilds retain one in-flight request plus the newest pending
  request. Results carry revisions so late work is harmless.
- Worker failures reject the originating command and surface through the
  existing renderer error channel.

## WebAssembly decision

Do not port the expression/scatter or terrain loops to custom WebAssembly yet.
They are now off the UI thread, their inputs contain many expression-tree and
project objects, and a port would add JS/Wasm marshaling plus linear-memory
copies. A Rust/C++ Wasm implementation becomes worthwhile only if worker-side
profiling shows one of these pure kernels still exceeds the product latency
budget and an isolated benchmark demonstrates a material win (target: at least
2x compute improvement including copies).

The strongest Wasm opportunities are:

- **Mesh simplification and optimization:** use meshoptimizer's maintained
  Wasm/worker implementation when runtime simplification is added. Do not build
  a bespoke simplifier.
- **Compressed model decode:** Babylon already supports worker-backed Wasm
  Draco decoding for `KHR_draco_mesh_compression`. Enable and self-host its
  decoder assets when imported content begins using that extension.
- **Compressed textures:** accept KTX2/BasisU and let Babylon transcode to the
  device's GPU-compressed format. This improves upload time and GPU memory more
  than porting PNG/JPEG validation to Wasm.
- **SIMD terrain/scatter kernels:** a future Rust/C++ module could combine
  expression sampling, normal generation, and instance transforms in one
  linear-memory pass. Keep it inside the existing worker protocol so Wasm never
  runs on the renderer thread.
- **Shared memory/threads:** only after cross-origin isolation is an explicit
  deployment requirement. Until then, transferable ownership is simpler and
  avoids introducing `SharedArrayBuffer` security/header constraints.

The bundled source GLBs currently declare neither Draco nor meshopt compression,
so adding decoder Wasm today would increase delivery and maintenance cost
without accelerating the current assets.

## Follow-up measurements

1. Record enqueue-to-install time, worker compute time, stale-result count, and
   transferred bytes per task kind in the existing profiler.
2. Capture renderer long tasks while sculpting and while reapplying the two
   default blade layers; the acceptance condition is no renderer task over
   50 ms caused by CPU generation.
3. Profile the remaining synchronous shrub topology/hull pipeline. If it is a
   measured long-task source, extract its pure canopy and template stages into
   the same pool before considering Wasm.
4. Benchmark a representative 257x257 terrain and 450k-candidate scatter kernel
   in JavaScript worker versus a SIMD Wasm prototype, including serialization,
   memory copies, and result transfer.

## References

- Babylon.js `DracoCompression`: https://doc.babylonjs.com/typedoc/classes/_babylonjs_core.DracoCompression
- Babylon.js KTX2 support: https://doc.babylonjs.com/features/featuresDeepDive/materials/using/ktx2Compression
- WebAssembly Core Specification: https://www.w3.org/TR/wasm-core/
- meshoptimizer: https://github.com/zeux/meshoptimizer
