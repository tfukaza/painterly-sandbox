import { isRuntimeId, type AssetFolderId, type MaterialAssetId, type ModelAssetId, type ProjectAssetId, type ScatterAssetId, type TextureAssetId } from '../../project/ids.js';
import { BUILTIN_PRIMITIVE_MESH_KINDS, type BuiltinPrimitiveMeshKind } from '../../project/types.js';

export const PROJECT_ASSET_DRAG_MIME = 'application/x-painterly-project-asset';
const PROJECT_ASSET_DRAG_KIND_PREFIX = `${PROJECT_ASSET_DRAG_MIME}-`;

export type ProjectAssetDragPayload =
  | { kind: 'builtin'; builtin: BuiltinPrimitiveMeshKind }
  | { kind: 'model'; assetId: ModelAssetId }
  | { kind: 'material'; assetId: MaterialAssetId }
  | { kind: 'texture'; assetId: TextureAssetId }
  | { kind: 'particles'; assetId: ScatterAssetId }
  | { kind: 'folder'; folderId: AssetFolderId };

export function projectAssetIdFromDragPayload(
  payload: ProjectAssetDragPayload,
): ProjectAssetId | null {
  return payload.kind === 'model' || payload.kind === 'material' ||
    payload.kind === 'texture' || payload.kind === 'particles'
    ? payload.assetId
    : null;
}

export function writeProjectAssetDrag(
  transfer: DataTransfer,
  payload: ProjectAssetDragPayload,
): void {
  transfer.setData(PROJECT_ASSET_DRAG_MIME, JSON.stringify(payload));
  transfer.setData(`${PROJECT_ASSET_DRAG_KIND_PREFIX}${payload.kind}`, payload.kind);
  const plainId = payload.kind === 'folder'
    ? payload.folderId
    : payload.kind === 'builtin'
      ? payload.builtin
      : payload.assetId;
  transfer.setData('text/plain', plainId);
  transfer.effectAllowed = 'copyMove';
}

export function readProjectAssetDrag(
  transfer: DataTransfer | null,
): ProjectAssetDragPayload | null {
  if (!transfer) return null;
  const raw = transfer.getData(PROJECT_ASSET_DRAG_MIME);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (value.kind === 'builtin' && typeof value.builtin === 'string' &&
      BUILTIN_PRIMITIVE_MESH_KINDS.includes(value.builtin as BuiltinPrimitiveMeshKind))
      return { kind: 'builtin', builtin: value.builtin as BuiltinPrimitiveMeshKind };
    if (value.kind === 'model' && isRuntimeId(value.assetId, 'model'))
      return { kind: 'model', assetId: value.assetId };
    if (value.kind === 'material' && isRuntimeId(value.assetId, 'material'))
      return { kind: 'material', assetId: value.assetId };
    if (value.kind === 'texture' && isRuntimeId(value.assetId, 'texture'))
      return { kind: 'texture', assetId: value.assetId };
    if (value.kind === 'particles' && isRuntimeId(value.assetId, 'scatter'))
      return { kind: 'particles', assetId: value.assetId };
    if (value.kind === 'folder' && isRuntimeId(value.folderId, 'asset-folder'))
      return { kind: 'folder', folderId: value.folderId };
  } catch {
    // Ignore non-project drags such as files from the operating system.
  }
  return null;
}

export function projectAssetDragKind(transfer: DataTransfer | null): ProjectAssetDragPayload['kind'] | null {
  if (!transfer?.types.includes(PROJECT_ASSET_DRAG_MIME)) return null;
  const type = [...transfer.types].find((candidate) => candidate.startsWith(PROJECT_ASSET_DRAG_KIND_PREFIX));
  const kind = type?.slice(PROJECT_ASSET_DRAG_KIND_PREFIX.length);
  return kind === 'builtin' || kind === 'model' || kind === 'material' ||
    kind === 'texture' || kind === 'particles' || kind === 'folder'
    ? kind
    : null;
}
