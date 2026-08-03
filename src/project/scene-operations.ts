import {
  BUILTIN_SCENE_OBJECT_IDS,
  BUILTIN_MATERIAL_ASSET_IDS,
  createSceneObjectId,
  type ModelAssetId,
  type SceneObjectId,
} from './ids.js';
import type {
  BuiltinPrimitiveMeshKind,
  ProjectReflectionProbeSourceV1,
  ProjectSceneObjectV1,
  ProjectSceneV1,
  ProjectVector3,
} from './types.js';

export interface SceneOperationResult {
  changed: boolean;
  selectedIds: SceneObjectId[];
}

function uniqueExisting(
  scene: ProjectSceneV1,
  ids: readonly SceneObjectId[],
): SceneObjectId[] {
  return [...new Set(ids)].filter((id) => Boolean(scene.objects[id]));
}

export function childObjectIds(
  scene: ProjectSceneV1,
  parentId: SceneObjectId | null,
): SceneObjectId[] {
  if (parentId === null) {
    const roots = scene.rootObjectIds.filter(
      (id) => scene.objects[id]?.parentId === null,
    );
    const missing = Object.values(scene.objects)
      .filter((object) => object.parentId === null && !roots.includes(object.id))
      .sort((a, b) => a.order - b.order)
      .map((object) => object.id);
    return [...roots, ...missing];
  }
  return Object.values(scene.objects)
    .filter((object) => object.parentId === parentId)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((object) => object.id);
}

export function sceneDescendantIds(
  scene: ProjectSceneV1,
  id: SceneObjectId,
): SceneObjectId[] {
  const descendants: SceneObjectId[] = [];
  const visit = (parentId: SceneObjectId): void => {
    for (const childId of childObjectIds(scene, parentId)) {
      descendants.push(childId);
      visit(childId);
    }
  };
  visit(id);
  return descendants;
}

export function topLevelSceneSelection(
  scene: ProjectSceneV1,
  ids: readonly SceneObjectId[],
): SceneObjectId[] {
  const selected = new Set(uniqueExisting(scene, ids));
  return [...selected].filter((id) => {
    let parentId = scene.objects[id]?.parentId ?? null;
    while (parentId) {
      if (selected.has(parentId)) return false;
      parentId = scene.objects[parentId]?.parentId ?? null;
    }
    return true;
  });
}

function writeSiblingOrder(
  scene: ProjectSceneV1,
  parentId: SceneObjectId | null,
  ids: readonly SceneObjectId[],
): void {
  const ordered = ids.filter((id) => scene.objects[id]?.parentId === parentId);
  ordered.forEach((id, order) => {
    scene.objects[id]!.order = order;
  });
  if (parentId === null) scene.rootObjectIds = [...ordered];
}

export function normalizeSceneObjectOrder(scene: ProjectSceneV1): void {
  writeSiblingOrder(scene, null, childObjectIds(scene, null));
  for (const object of Object.values(scene.objects)) {
    writeSiblingOrder(scene, object.id, childObjectIds(scene, object.id));
  }
}

function canParentTo(
  scene: ProjectSceneV1,
  ids: readonly SceneObjectId[],
  parentId: SceneObjectId | null,
): boolean {
  if (parentId === null) return true;
  if (!scene.objects[parentId]) return false;
  const forbidden = new Set<SceneObjectId>();
  for (const id of ids) {
    forbidden.add(id);
    for (const descendant of sceneDescendantIds(scene, id)) forbidden.add(descendant);
  }
  return !forbidden.has(parentId);
}

export function reparentSceneObjects(
  scene: ProjectSceneV1,
  ids: readonly SceneObjectId[],
  parentId: SceneObjectId | null,
  index?: number,
): SceneOperationResult {
  const selectedIds = topLevelSceneSelection(scene, ids);
  if (!selectedIds.length || !canParentTo(scene, selectedIds, parentId)) {
    return { changed: false, selectedIds };
  }
  const oldParents = new Set(
    selectedIds.map((id) => scene.objects[id]!.parentId),
  );
  for (const id of selectedIds) scene.objects[id]!.parentId = parentId;
  for (const oldParent of oldParents) {
    writeSiblingOrder(
      scene,
      oldParent,
      childObjectIds(scene, oldParent).filter((id) => !selectedIds.includes(id)),
    );
  }
  const siblings = childObjectIds(scene, parentId).filter(
    (id) => !selectedIds.includes(id),
  );
  const insertAt = Math.max(0, Math.min(index ?? siblings.length, siblings.length));
  siblings.splice(insertAt, 0, ...selectedIds);
  writeSiblingOrder(scene, parentId, siblings);
  return { changed: true, selectedIds };
}

export function moveSceneObjects(
  scene: ProjectSceneV1,
  ids: readonly SceneObjectId[],
  direction: -1 | 1,
): SceneOperationResult {
  const selectedIds = topLevelSceneSelection(scene, ids);
  if (selectedIds.length !== 1) return { changed: false, selectedIds };
  const id = selectedIds[0]!;
  const parentId = scene.objects[id]!.parentId;
  const siblings = childObjectIds(scene, parentId);
  const from = siblings.indexOf(id);
  const to = Math.max(0, Math.min(from + direction, siblings.length - 1));
  if (from === to) return { changed: false, selectedIds };
  siblings.splice(from, 1);
  siblings.splice(to, 0, id);
  writeSiblingOrder(scene, parentId, siblings);
  return { changed: true, selectedIds };
}

export function duplicateSceneObjects(
  scene: ProjectSceneV1,
  ids: readonly SceneObjectId[],
  idFactory: () => SceneObjectId = createSceneObjectId,
): SceneOperationResult {
  const roots = topLevelSceneSelection(scene, ids).filter((id) => {
    const subtree = [id, ...sceneDescendantIds(scene, id)];
    return !subtree.some((candidate) => scene.objects[candidate]?.source.kind === 'terrain');
  });
  if (!roots.length) return { changed: false, selectedIds: [] };
  const idMap = new Map<SceneObjectId, SceneObjectId>();
  const duplicateSubtree = (
    sourceId: SceneObjectId,
    parentId: SceneObjectId | null,
    rename: boolean,
  ): SceneObjectId => {
    const source = scene.objects[sourceId]!;
    const id = idFactory();
    idMap.set(sourceId, id);
    scene.objects[id] = {
      ...structuredClone(source),
      id,
      name: rename ? `${source.name} copy` : source.name,
      parentId,
    };
    for (const childId of childObjectIds(scene, sourceId)) {
      duplicateSubtree(childId, id, false);
    }
    writeSiblingOrder(scene, id, childObjectIds(scene, id));
    return id;
  };

  const duplicatedRoots: SceneObjectId[] = [];
  for (const rootId of roots) {
    const source = scene.objects[rootId]!;
    const duplicateId = duplicateSubtree(rootId, source.parentId, true);
    duplicatedRoots.push(duplicateId);
  }
  for (const parentId of new Set(roots.map((id) => scene.objects[id]!.parentId))) {
    const siblings = childObjectIds(scene, parentId).filter(
      (id) => !duplicatedRoots.includes(id),
    );
    let offset = 0;
    for (const rootId of roots.filter((id) => scene.objects[id]!.parentId === parentId)) {
      const duplicateId = idMap.get(rootId)!;
      const sourceIndex = siblings.indexOf(rootId);
      siblings.splice(sourceIndex + 1 + offset, 0, duplicateId);
      offset++;
    }
    writeSiblingOrder(scene, parentId, siblings);
  }
  return { changed: true, selectedIds: duplicatedRoots };
}

export function deleteSceneObjects(
  scene: ProjectSceneV1,
  ids: readonly SceneObjectId[],
): SceneOperationResult {
  const roots = topLevelSceneSelection(scene, ids);
  if (!roots.length) return { changed: false, selectedIds: [] };
  const deleted = new Set<SceneObjectId>();
  for (const id of roots) {
    deleted.add(id);
    for (const descendant of sceneDescendantIds(scene, id)) deleted.add(descendant);
  }
  for (const id of deleted) delete scene.objects[id];
  for (const object of Object.values(scene.objects)) {
    if (object.reflectionSourceId && deleted.has(object.reflectionSourceId)) {
      object.reflectionSourceId = null;
    }
  }
  scene.rootObjectIds = scene.rootObjectIds.filter((id) => !deleted.has(id));
  normalizeSceneObjectOrder(scene);
  return { changed: true, selectedIds: [] };
}

function averagePosition(
  scene: ProjectSceneV1,
  ids: readonly SceneObjectId[],
): ProjectVector3 {
  const sum: ProjectVector3 = [0, 0, 0];
  for (const id of ids) {
    const position = scene.objects[id]!.transform.position;
    sum[0] += position[0];
    sum[1] += position[1];
    sum[2] += position[2];
  }
  return sum.map((value) => value / ids.length) as ProjectVector3;
}

export function groupSceneObjects(
  scene: ProjectSceneV1,
  ids: readonly SceneObjectId[],
  idFactory: () => SceneObjectId = createSceneObjectId,
): SceneOperationResult {
  const selected = topLevelSceneSelection(scene, ids);
  if (!selected.length) return { changed: false, selectedIds: [] };
  const firstParent = scene.objects[selected[0]!]!.parentId;
  const parentId = selected.every(
    (id) => scene.objects[id]!.parentId === firstParent,
  ) ? firstParent : null;
  const groupId = idFactory();
  const siblings = childObjectIds(scene, parentId);
  const selectedSiblingIndexes = selected
    .map((id) => siblings.indexOf(id))
    .filter((index) => index >= 0);
  const insertAt = selectedSiblingIndexes.length
    ? Math.min(...selectedSiblingIndexes)
    : siblings.length;
  scene.objects[groupId] = {
    id: groupId,
    name: 'Group',
    parentId,
    order: insertAt,
    visible: true,
    source: { kind: 'group' },
    reflectionSourceId: null,
    transform: {
      position: averagePosition(scene, selected),
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    materialSlots: [],
  };
  reparentSceneObjects(scene, selected, groupId);
  const parentSiblings = childObjectIds(scene, parentId).filter(
    (id) => id !== groupId && !selected.includes(id),
  );
  parentSiblings.splice(insertAt, 0, groupId);
  writeSiblingOrder(scene, parentId, parentSiblings);
  return { changed: true, selectedIds: [groupId] };
}

export function ungroupSceneObject(
  scene: ProjectSceneV1,
  groupId: SceneObjectId,
): SceneOperationResult {
  const group = scene.objects[groupId];
  if (!group || group.source.kind !== 'group') {
    return { changed: false, selectedIds: [] };
  }
  const parentId = group.parentId;
  const children = childObjectIds(scene, groupId);
  const siblings = childObjectIds(scene, parentId);
  const index = siblings.indexOf(groupId);
  for (const childId of children) scene.objects[childId]!.parentId = parentId;
  delete scene.objects[groupId];
  const next = siblings.filter((id) => id !== groupId);
  next.splice(Math.max(0, index), 0, ...children);
  writeSiblingOrder(scene, parentId, next);
  return { changed: true, selectedIds: children };
}

export function createBuiltinMeshSceneObject(
  scene: ProjectSceneV1,
  builtin: BuiltinPrimitiveMeshKind,
  name: string,
  position: ProjectVector3,
  idFactory: () => SceneObjectId = createSceneObjectId,
): SceneOperationResult {
  const id = idFactory();
  scene.objects[id] = {
    id,
    name: name.trim() || 'Mesh',
    parentId: null,
    order: scene.rootObjectIds.length,
    visible: true,
    source: { kind: 'builtin', builtin },
    reflectionSourceId: null,
    transform: {
      position: [...position],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    materialSlots: [{
      slot: 0,
      name: 'Material',
      materialId: BUILTIN_MATERIAL_ASSET_IDS.ibrDiffuse,
    }],
  };
  scene.rootObjectIds.push(id);
  return { changed: true, selectedIds: [id] };
}

export function createTerrainSceneObject(
  scene: ProjectSceneV1,
  position: ProjectVector3 = [0, 0, 0],
): SceneOperationResult {
  const existing = Object.values(scene.objects).find((object) => object.source.kind === 'terrain');
  if (existing) return { changed: false, selectedIds: [existing.id] };
  const id = BUILTIN_SCENE_OBJECT_IDS.terrain;
  scene.objects[id] = {
    id,
    name: 'Terrain',
    parentId: null,
    order: scene.rootObjectIds.length,
    visible: true,
    source: { kind: 'terrain' },
    reflectionSourceId: null,
    transform: {
      position: [...position],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    materialSlots: [],
  };
  scene.rootObjectIds.push(id);
  return { changed: true, selectedIds: [id] };
}

export function createModelSceneObject(
  scene: ProjectSceneV1,
  assetId: ModelAssetId,
  name: string,
  position: ProjectVector3,
  idFactory: () => SceneObjectId = createSceneObjectId,
  materialSlots: Array<{ slot: number; name: string }> = [],
): SceneOperationResult {
  const id = idFactory();
  scene.objects[id] = {
    id,
    name: name.trim() || 'Imported model',
    parentId: null,
    order: scene.rootObjectIds.length,
    visible: true,
    source: { kind: 'model', assetId },
    reflectionSourceId: null,
    transform: {
      position: [...position],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    materialSlots: materialSlots.map((slot) => ({ ...slot, materialId: null })),
  };
  scene.rootObjectIds.push(id);
  return { changed: true, selectedIds: [id] };
}

function validReflectionProbeSource(
  source: ProjectReflectionProbeSourceV1,
): boolean {
  if (!Number.isFinite(source.priority)) return false;
  if (source.shape === 'sphere') {
    return Number.isFinite(source.radius) && source.radius > 0 &&
      (source.resolution === 128 || source.resolution === 256 || source.resolution === 512);
  }
  return source.size.length === 2 &&
    source.size.every((value) => Number.isFinite(value) && value > 0) &&
    (source.resolutionScale === 0.25 ||
      source.resolutionScale === 0.5 ||
      source.resolutionScale === 1);
}

export function createReflectionProbeSceneObject(
  scene: ProjectSceneV1,
  source: ProjectReflectionProbeSourceV1,
  name: string,
  position: ProjectVector3,
  idFactory: () => SceneObjectId = createSceneObjectId,
): SceneOperationResult {
  if (!validReflectionProbeSource(source) || !position.every(Number.isFinite)) {
    return { changed: false, selectedIds: [] };
  }
  const id = idFactory();
  scene.objects[id] = {
    id,
    name: name.trim() || (source.shape === 'sphere' ? 'Reflection Probe' : 'Planar Reflection'),
    parentId: null,
    order: scene.rootObjectIds.length,
    visible: true,
    source: structuredClone(source),
    reflectionSourceId: null,
    transform: {
      position: [...position],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    materialSlots: [],
  };
  scene.rootObjectIds.push(id);
  return { changed: true, selectedIds: [id] };
}

export function updateReflectionProbeSceneObject(
  scene: ProjectSceneV1,
  id: SceneObjectId,
  source: ProjectReflectionProbeSourceV1,
): SceneOperationResult {
  const object = scene.objects[id];
  if (!object || object.source.kind !== 'reflection-probe' || !validReflectionProbeSource(source)) {
    return { changed: false, selectedIds: object ? [id] : [] };
  }
  object.source = structuredClone(source);
  object.materialSlots = [];
  object.reflectionSourceId = null;
  return { changed: true, selectedIds: [id] };
}
