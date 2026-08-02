import type { LineChangeRequest } from '@snap-engine/snapline';
import { createMaterialAssetId, type MaterialAssetId, type TextureAssetId } from '../project/ids.js';
import { currentProject, mutateProjectSlice } from '../project/store.js';
import { projectChange } from '../project/change.js';
import {
  createMaterialGraph,
  type MaterialGraphDoc,
  type MaterialGraphNode,
  type MaterialNodeKind,
} from './graph.js';
import { createDefaultShowcaseMaterialState } from '../generator/showcase-material.js';
import type { ProjectMaterialsV1 } from '../project/types.js';
import { materialReferences } from '../project/references.js';

function mutateMaterial(
  assetId: MaterialAssetId,
  label: string,
  mutate: (graph: MaterialGraphDoc) => void,
  coalesceKey?: string,
): boolean {
  return mutateProjectSlice<ProjectMaterialsV1>({
    label,
    change: projectChange('materials'),
    select: (project) => project.materials,
    replace: (project, materials) => { project.materials = materials; },
    mutate: (materials) => {
      const asset = materials.assets[assetId];
      if (asset) mutate(asset.graph);
    },
    ...(coalesceKey ? { coalesceKey } : {}),
  });
}

export function moveMaterialNodes(
  assetId: MaterialAssetId,
  moves: Array<{ id: string; x: number; y: number }>,
): void {
  void mutateMaterial(assetId, 'Move material nodes', (graph) => {
    const byId = new Map(moves.map((move) => [move.id, move]));
    for (const node of graph.nodes) {
      const move = byId.get(node.id);
      if (move) node.position = { x: move.x, y: move.y };
    }
  }, `materials:${assetId}:move`);
}

export function updateMaterialNode(
  assetId: MaterialAssetId,
  nodeId: string,
  mutate: (node: MaterialGraphNode) => void,
  label = 'Edit material node',
): void {
  void mutateMaterial(assetId, label, (graph) => {
    const node = graph.nodes.find((candidate) => candidate.id === nodeId);
    if (node) mutate(node);
  }, `materials:${assetId}:${nodeId}`);
}

export function removeMaterialNode(assetId: MaterialAssetId, nodeId: string): void {
  void mutateMaterial(assetId, 'Delete material node', (graph) => {
    const node = graph.nodes.find((candidate) => candidate.id === nodeId);
    if (!node || node.kind === 'surface-output') return;
    graph.nodes = graph.nodes.filter((candidate) => candidate.id !== nodeId);
    graph.edges = graph.edges.filter((edge) =>
      edge.from.nodeId !== nodeId && edge.to.nodeId !== nodeId,
    );
  });
}

export function addMaterialNode(
  assetId: MaterialAssetId,
  kind: Exclude<MaterialNodeKind, 'surface-output'>,
  position: { x: number; y: number },
): void {
  void mutateMaterial(assetId, `Add ${kind} node`, (graph) => {
    const id = `node:${graph.nextId++}`;
    const base = { id, kind, position };
    const node: MaterialGraphNode = kind === 'color'
      ? { ...base, kind, value: '#ffffff' }
      : kind === 'scalar'
        ? { ...base, kind, value: 0.5, minimum: 0, maximum: 1 }
        : kind === 'texture-sample'
          ? { ...base, kind, textureId: null, colorSpace: 'srgb' }
          : kind === 'uv-coordinates'
            ? { ...base, kind, channel: 0 }
            : kind === 'uv-transform'
              ? { ...base, kind, scale: [1, 1], offset: [0, 0], rotation: 0 }
              : { ...base, kind: 'mix-color', factor: 0.5 };
    graph.nodes.push(node);
  });
}

function splitConnectorId(value: string): { nodeId: string; port: string } {
  const separator = value.indexOf(':', value.indexOf(':') + 1);
  return { nodeId: value.slice(0, separator), port: value.slice(separator + 1) };
}

export function applyMaterialLineChange(assetId: MaterialAssetId, request: LineChangeRequest): void {
  void mutateMaterial(assetId, 'Connect material nodes', (graph) => {
    const removed = new Set(request.remove);
    graph.edges = graph.edges.filter((edge) => !removed.has(edge.id));
    for (const update of request.update) {
      const edge = graph.edges.find((candidate) => candidate.id === update.id);
      if (edge) edge.to = splitConnectorId(update.toConnectorId);
    }
    for (const added of request.add) {
      graph.edges.push({
        id: added.id,
        from: splitConnectorId(added.fromConnectorId),
        to: splitConnectorId(added.toConnectorId),
      });
    }
  });
}

export function createMaterialAsset(kind: 'painterly-reflection' | 'pbr' = 'pbr'): MaterialAssetId {
  const defaults = createDefaultShowcaseMaterialState();
  const definition = kind === 'pbr'
    ? structuredClone(defaults.materials['matte-pbr'])
    : structuredClone(defaults.materials['painterly-specular']);
  const existing = currentProject().materials.assets;
  const base = kind === 'pbr' ? 'New PBR material' : 'New painterly material';
  let name = base;
  let suffix = 2;
  const names = new Set(Object.values(existing).map((asset) => asset.name.toLocaleLowerCase()));
  while (names.has(name.toLocaleLowerCase())) name = `${base} ${suffix++}`;
  definition.name = name;
  const id = createMaterialAssetId();
  void mutateProjectSlice({
    label: 'Create material',
    change: projectChange('materials'),
    select: (project) => project.materials,
    replace: (project, materials) => { project.materials = materials; },
    mutate: (materials) => {
      materials.assets[id] = { id, name, graph: createMaterialGraph(definition) };
    },
  });
  return id;
}

export function duplicateMaterialAsset(sourceId: MaterialAssetId): MaterialAssetId | null {
  const source = currentProject().materials.assets[sourceId];
  if (!source) return null;
  const id = createMaterialAssetId();
  void mutateProjectSlice({
    label: 'Duplicate material',
    change: projectChange('materials'),
    select: (project) => project.materials,
    replace: (project, materials) => { project.materials = materials; },
    mutate: (materials) => {
      materials.assets[id] = { ...structuredClone(source), id, name: `${source.name} copy` };
    },
  });
  return id;
}

export function renameMaterialAsset(assetId: MaterialAssetId, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  void mutateProjectSlice({
    label: 'Rename material',
    change: projectChange('materials'),
    select: (project) => project.materials,
    replace: (project, materials) => { project.materials = materials; },
    mutate: (materials) => { if (materials.assets[assetId]) materials.assets[assetId]!.name = trimmed; },
  });
}

export function deleteMaterialAsset(
  assetId: MaterialAssetId,
  replacementId?: MaterialAssetId | null,
): boolean {
  const project = currentProject();
  if (!project.materials.assets[assetId] || Object.keys(project.materials.assets).length <= 1) return false;
  if (materialReferences(project, assetId).length > 0 && replacementId === undefined) return false;
  if (replacementId && (!project.materials.assets[replacementId] || replacementId === assetId)) return false;
  return mutateProjectSlice({
    label: 'Delete material',
    change: projectChange(['materials', 'scene']),
    select: (document) => ({ materials: document.materials, scene: document.scene }),
    replace: (document, slice) => { document.materials = slice.materials; document.scene = slice.scene; },
    mutate: (slice) => {
      delete slice.materials.assets[assetId];
      for (const object of Object.values(slice.scene.objects))
        for (const slot of object.materialSlots)
          if (slot.materialId === assetId) slot.materialId = replacementId ?? null;
    },
  });
}

export function setTextureNodeAsset(
  assetId: MaterialAssetId,
  nodeId: string,
  textureId: TextureAssetId | null,
): void {
  updateMaterialNode(assetId, nodeId, (node) => {
    if (node.kind === 'texture-sample') node.textureId = textureId;
  }, 'Assign texture node');
}
