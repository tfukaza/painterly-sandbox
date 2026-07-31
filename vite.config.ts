import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { socialMetadataPlugin } from './build/social-metadata.js';

// Snap Line ships as a submodule rather than a package: the sandbox compiles
// its TypeScript source directly so it can iterate on both projects at once.
const snapEngineRoot = path.resolve(__dirname, 'SnapEngineJS');
const showcaseMaterialFile = path.resolve(
  __dirname,
  'src/ui/materials/showcase-materials.json',
);

function localMaterialSavePlugin(): Plugin {
  return {
    name: 'painterly-sandbox-local-material-save',
    configureServer(server) {
      server.middlewares.use(
        '/__painterly-sandbox/save-showcase-materials',
        async (request, response, next) => {
          if (request.method !== 'POST') {
            next();
            return;
          }
          try {
            let body = '';
            for await (const chunk of request) {
              body += chunk;
              if (body.length > 2_000_000) throw new Error('Material JSON is too large');
            }
            const document = JSON.parse(body) as {
              formatVersion?: unknown;
              showcaseMaterialState?: { version?: unknown };
            };
            if (
              document.formatVersion !== 1 ||
              document.showcaseMaterialState?.version !== 1
            ) {
              throw new Error('Invalid showcase material document');
            }
            await mkdir(path.dirname(showcaseMaterialFile), { recursive: true });
            const temporaryFile = `${showcaseMaterialFile}.tmp`;
            await writeFile(temporaryFile, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
            await rename(temporaryFile, showcaseMaterialFile);
            response.statusCode = 200;
            response.setHeader('content-type', 'application/json');
            response.end(JSON.stringify({ saved: path.relative(__dirname, showcaseMaterialFile) }));
          } catch (error) {
            response.statusCode = 400;
            response.end(error instanceof Error ? error.message : 'Unable to save materials');
          }
        },
      );
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  base: '/',
  plugins: [
    socialMetadataPlugin({
      mode,
      repositoryRoot: __dirname,
      localOrigin: 'http://127.0.0.1:5173',
    }),
    svelte(),
    ...(command === 'serve' ? [localMaterialSavePlugin()] : []),
  ],
  resolve: {
    // A single Svelte runtime: snapline components must not resolve their own copy.
    dedupe: ['svelte'],
    alias: {
      '@snap-engine/core/animation': path.resolve(snapEngineRoot, 'src/animation.ts'),
      '@snap-engine/core/collision': path.resolve(snapEngineRoot, 'src/collision.ts'),
      '@snap-engine/core/debug': path.resolve(snapEngineRoot, 'src/debug.ts'),
      '@snap-engine/core': path.resolve(snapEngineRoot, 'src/index.ts'),
      '@snap-engine/asset-base-svelte': path.resolve(snapEngineRoot, 'assets/asset-base/svelte/src/index.ts'),
      '@snap-engine/asset-base': path.resolve(snapEngineRoot, 'assets/asset-base/core/src/index.ts'),
      '@snap-engine/snapline-svelte': path.resolve(snapEngineRoot, 'assets/snapline/svelte/src/index.ts'),
      '@snap-engine/snapline': path.resolve(snapEngineRoot, 'assets/snapline/core/src/index.ts'),
      '@snap-engine/snapsort-svelte': path.resolve(snapEngineRoot, 'assets/snapsort/svelte/src/index.ts'),
      '@snap-engine/snapsort': path.resolve(snapEngineRoot, 'assets/snapsort/core/src/index.ts'),
    },
  },
  optimizeDeps: {
    exclude: ['@babylonjs/core', '@babylonjs/loaders'],
  },
  build: {
    // Clearing dist prevents removed public assets and superseded hashed
    // chunks from remaining directly addressable after a later deployment.
    emptyOutDir: true,
    target: 'es2020',
  },
}));
