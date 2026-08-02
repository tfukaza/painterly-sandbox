import type {
  MaterialAssetId,
  ModelAssetId,
  ScatterAssetId,
  TextureAssetId,
} from './ids.js';
import type { ProjectDocument } from './types.js';

export interface ProjectAssetReferenceIndex {
  models: Record<string, string[]>;
  materials: Record<string, string[]>;
  textures: Record<string, string[]>;
  scatter: Record<string, string[]>;
}

function add(index: Record<string, string[]>, id: string, label: string): void {
  (index[id] ??= []).push(label);
}

export function buildProjectAssetReferenceIndex(
  project: ProjectDocument,
): ProjectAssetReferenceIndex {
  const index: ProjectAssetReferenceIndex = {
    models: {},
    materials: {},
    textures: {},
    scatter: {},
  };

  for (const object of Object.values(project.scene.objects)) {
    if (object.source.kind === 'model') {
      add(index.models, object.source.assetId, object.name);
    }
    for (const slot of object.materialSlots) {
      if (slot.materialId) {
        add(index.materials, slot.materialId, `${object.name} · ${slot.name}`);
      }
    }
  }

  for (const material of Object.values(project.materials.assets)) {
    for (const node of material.graph.nodes) {
      if (node.kind === 'texture-sample' && node.textureId) {
        add(index.textures, node.textureId, material.name);
      }
    }
  }

  for (const layer of project.terrain.surfaceLayers) {
    if (layer.textureId) add(index.textures, layer.textureId, `Terrain · ${layer.name}`);
  }

  const activeScatter = project.scatter.assets[project.scatter.activeAssetId];
  if (activeScatter) add(index.scatter, activeScatter.id, 'Scene scatter');
  return index;
}

export function modelReferences(project: ProjectDocument, id: ModelAssetId): readonly string[] {
  return buildProjectAssetReferenceIndex(project).models[id] ?? [];
}

export function materialReferences(project: ProjectDocument, id: MaterialAssetId): readonly string[] {
  return buildProjectAssetReferenceIndex(project).materials[id] ?? [];
}

export function textureReferences(project: ProjectDocument, id: TextureAssetId): readonly string[] {
  return buildProjectAssetReferenceIndex(project).textures[id] ?? [];
}

export function scatterReferences(project: ProjectDocument, id: ScatterAssetId): readonly string[] {
  return buildProjectAssetReferenceIndex(project).scatter[id] ?? [];
}
