import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import { Scene } from '@babylonjs/core/scene.js';
import { compileMaterialGraph, createMaterialGraph } from '../src/materials/graph.js';
import {
  IBR_SURFACE_DESCRIPTORS,
  createIbrMaterialDefinition,
} from '../src/materials/ibr/presets.js';
import { IBR_SURFACE_KINDS, isIbrSurfaceKind } from '../src/materials/ibr/types.js';
import { importedMaterialIbrSurface } from '../src/materials/ibr/imported.js';
import { projectChange } from '../src/project/change.js';
import { createDefaultProject } from '../src/project/default-project.js';
import { BUILTIN_SCENE_OBJECT_IDS, runtimeId } from '../src/project/ids.js';
import { migrateProjectDocument } from '../src/project/migrations.js';
import { createProjectStore } from '../src/project/store.js';
import { validateProjectDocument } from '../src/project/validate.js';
import { createPainterlyReflectionMaterial } from '../src/reflection/painterly-material.js';

describe('IBR material family', () => {
  it('round-trips every built-in surface through the material graph', () => {
    for (const kind of IBR_SURFACE_KINDS) {
      const definition = createIbrMaterialDefinition(kind);
      const compiled = compileMaterialGraph(definition.name, createMaterialGraph(definition));
      assert.equal(compiled.definition.kind, kind);
      assert.equal(IBR_SURFACE_DESCRIPTORS[kind].kind, kind);
    }
  });

  it('keeps terrain-only IBR Grass outside the object material registry', () => {
    assert.equal(isIbrSurfaceKind('ibr-grass'), false);
    assert.equal(IBR_SURFACE_KINDS.includes('ibr-grass' as never), false);
    const project = createDefaultProject();
    const material = project.materials.assets[Object.keys(project.materials.assets)[0]!]!;
    const output = material.graph.nodes.find((node) => node.kind === 'surface-output');
    if (output?.kind === 'surface-output') output.surface = 'ibr-grass' as never;
    const validation = validateProjectDocument(project);
    assert.equal(validation.ok, false);
    if (!validation.ok)
      assert.ok(validation.issues.some((issue) => issue.includes('invalid IBR surface kind')));
  });

  it('translates opaque and transparent imported appearances before rendering', () => {
    assert.equal(importedMaterialIbrSurface({ alpha: 1 }), 'ibr-diffuse');
    assert.equal(importedMaterialIbrSurface({ alpha: 0.5 }), 'ibr-glass');
    assert.equal(importedMaterialIbrSurface({ hasOpacityTexture: true }), 'ibr-glass');
    assert.equal(importedMaterialIbrSurface({ refractionEnabled: true }), 'ibr-glass');
    assert.equal(importedMaterialIbrSurface({ alphaBlending: true }), 'ibr-glass');
  });

  it('derives Diffuse, Specular, Glossy, and Glass from one composite shader', () => {
    const source = fs.readFileSync('src/reflection/painterly-material.ts', 'utf8');
    assert.match(source, /surface === 'ibr-diffuse'[\s\S]*?\['IBR_DIFFUSE'\]/);
    assert.match(source, /surface === 'ibr-specular'[\s\S]*?\['IBR_SPECULAR'\]/);
    assert.match(source, /\['IBR_DIFFUSE', 'IBR_SPECULAR'\]/);
    assert.match(source, /surface === 'ibr-glass'[\s\S]*?\['IBR_SPECULAR', 'IBR_TRANSMISSION'\]/);
    assert.match(source, /#ifdef IBR_DIFFUSE[\s\S]*?result = litColor/);
    assert.match(source, /#ifdef IBR_SPECULAR[\s\S]*?result \+= regularSpecular/);
    assert.equal(IBR_SURFACE_DESCRIPTORS['ibr-diffuse'].specular, false);
    assert.equal(IBR_SURFACE_DESCRIPTORS['ibr-specular'].diffuse, false);
    assert.deepEqual(
      {
        diffuse: IBR_SURFACE_DESCRIPTORS['ibr-glossy'].diffuse,
        specular: IBR_SURFACE_DESCRIPTORS['ibr-glossy'].specular,
      },
      { diffuse: true, specular: true },
    );
  });

  it('configures IBR Glass as transparent premultiplied beauty shading', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const probe = new ReflectionProbe('ibr-glass-probe', 1, scene);
    const material = createPainterlyReflectionMaterial(scene, probe.cubeTexture, {
      surface: 'ibr-glass',
    });
    assert.equal(material.needAlphaBlending(), true);
    assert.equal(material.disableDepthWrite, true);
    assert.equal(material.backFaceCulling, false);
    material.dispose();
    probe.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('creates, compiles, serializes, duplicates, assigns, deletes, and restores every surface', () => {
    const store = createProjectStore(createDefaultProject(), { storage: null });
    for (const [index, kind] of IBR_SURFACE_KINDS.entries()) {
      const definition = createIbrMaterialDefinition(kind);
      const id = runtimeId('material', `authored-${kind}`);
      const copyId = runtimeId('material', `copy-${kind}`);
      assert.equal(store.mutateSlice({
        label: `Create ${definition.name}`,
        change: projectChange('materials'),
        select: (project) => project.materials,
        replace: (project, materials) => { project.materials = materials; },
        mutate: (materials) => {
          materials.assets[id] = { id, name: definition.name, graph: createMaterialGraph(definition) };
        },
      }), true);
      assert.equal(
        compileMaterialGraph(definition.name, store.current().materials.assets[id]!.graph).definition.kind,
        kind,
      );

      assert.equal(store.mutateSlice({
        label: `Duplicate ${definition.name}`,
        change: projectChange('materials'),
        select: (project) => project.materials,
        replace: (project, materials) => { project.materials = materials; },
        mutate: (materials) => {
          materials.assets[copyId] = {
            ...structuredClone(materials.assets[id]!),
            id: copyId,
            name: `${definition.name} copy`,
          };
        },
      }), true);

      assert.equal(store.mutateSlice({
        label: `Assign ${definition.name}`,
        change: projectChange('scene'),
        select: (project) => project.scene,
        replace: (project, scene) => { project.scene = scene; },
        mutate: (scene) => {
          scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]!.materialSlots.push({
            slot: index,
            name: `Surface ${index + 1}`,
            materialId: id,
          });
        },
      }), true);

      assert.equal(store.mutateSlice({
        label: `Delete ${definition.name}`,
        change: projectChange(['materials', 'scene']),
        select: (project) => ({ materials: project.materials, scene: project.scene }),
        replace: (project, slice) => {
          project.materials = slice.materials;
          project.scene = slice.scene;
        },
        mutate: (slice) => {
          delete slice.materials.assets[id];
          slice.scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]!.materialSlots[index]!.materialId = copyId;
        },
      }), true);
      assert.equal(store.current().materials.assets[id], undefined);
      assert.equal(store.undo(), true);
      assert.equal(store.current().materials.assets[id]?.id, id);
      assert.equal(
        store.current().scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]!.materialSlots[index]!.materialId,
        id,
      );
      assert.equal(store.redo(), true);
      assert.equal(store.current().materials.assets[id], undefined);

      const serialized = JSON.parse(JSON.stringify(store.current())) as unknown;
      const reloaded = migrateProjectDocument(serialized);
      assert.equal(reloaded.ok, true);
      if (reloaded.ok) {
        assert.equal(
          compileMaterialGraph(
            reloaded.project.materials.assets[copyId]!.name,
            reloaded.project.materials.assets[copyId]!.graph,
          ).definition.kind,
          kind,
        );
      }
    }
    store.dispose();
  });
});
