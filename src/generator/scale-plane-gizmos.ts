import { AxisScaleGizmo } from '@babylonjs/core/Gizmos/axisScaleGizmo.js';
import type { GizmoAxisCache } from '@babylonjs/core/Gizmos/gizmo.js';
import type { GizmoManager } from '@babylonjs/core/Gizmos/gizmoManager.js';
import type { IScaleGizmo, ScaleGizmo } from '@babylonjs/core/Gizmos/scaleGizmo.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Node } from '@babylonjs/core/node.js';
import type { UtilityLayerRenderer } from '@babylonjs/core/Rendering/utilityLayerRenderer.js';

export type ScalePlaneId = 'xy' | 'xz' | 'yz';

export interface ScalePlaneHandleDescriptor {
  id: ScalePlaneId;
  axes: readonly [0 | 1 | 2, 0 | 1 | 2];
  dragAxis: readonly [number, number, number];
  color: readonly [number, number, number];
}

export const SCALE_PLANE_HANDLE_DESCRIPTORS: readonly ScalePlaneHandleDescriptor[] = [
  { id: 'xy', axes: [0, 1], dragAxis: [1, 1, 0], color: [0.68, 0.58, 0.18] },
  { id: 'xz', axes: [0, 2], dragAxis: [1, 0, 1], color: [0.62, 0.24, 0.58] },
  { id: 'yz', axes: [1, 2], dragAxis: [0, 1, 1], color: [0.18, 0.56, 0.58] },
] as const;

export interface ScalePlaneHandle {
  id: ScalePlaneId;
  axes: readonly [0 | 1 | 2, 0 | 1 | 2];
  gizmo: AxisScaleGizmo;
}

function planeBoxOptions(axes: readonly [number, number]): {
  width: number;
  height: number;
  depth: number;
} {
  const dimensions = [0.0035, 0.0035, 0.0035];
  dimensions[axes[0]] = 0.016;
  dimensions[axes[1]] = 0.016;
  return {
    width: dimensions[0]!,
    height: dimensions[1]!,
    depth: dimensions[2]!,
  };
}

/**
 * Babylon's stock scale gizmo exposes X/Y/Z and uniform handles but no plane
 * handles. These three small squares reuse its axis-scale behavior with a
 * diagonal drag vector, so each drag applies the same multiplier to exactly
 * two local axes.
 */
export function createScalePlaneHandles(
  utilityLayer: UtilityLayerRenderer,
  parent: IScaleGizmo,
  manager: GizmoManager,
  scaleRatio: number,
): ScalePlaneHandle[] {
  return SCALE_PLANE_HANDLE_DESCRIPTORS.map((descriptor) => {
    const dragAxis = Vector3.FromArray(descriptor.dragAxis).normalize();
    const color = Color3.FromArray(descriptor.color);
    const gizmo = new AxisScaleGizmo(
      dragAxis,
      color,
      utilityLayer,
      parent as ScaleGizmo,
    );
    gizmo.scaleRatio = scaleRatio;
    gizmo.incrementalSnap = true;
    gizmo.coloredMaterial.disableLighting = true;
    gizmo.coloredMaterial.emissiveColor = color;
    gizmo.hoverMaterial.disableLighting = true;
    gizmo.hoverMaterial.emissiveColor = Color3.FromHexString('#fff000');
    gizmo.disableMaterial.disableLighting = true;
    gizmo.disableMaterial.emissiveColor = color.scale(0.3);

    const handle = MeshBuilder.CreateBox(
      `scale-${descriptor.id}-plane-handle`,
      planeBoxOptions(descriptor.axes),
      utilityLayer.utilityLayerScene,
    );
    const position = [0, 0, 0];
    position[descriptor.axes[0]] = 0.026;
    position[descriptor.axes[1]] = 0.026;
    handle.position.set(position[0]!, position[1]!, position[2]!);
    handle.material = gizmo.coloredMaterial;
    handle.isPickable = true;
    // Keep AxisScaleGizmo's hover observer active while replacing its arrow.
    // The cache below points that observer and the manager at this square.
    gizmo.setCustomMesh(handle, true);
    handle.material = gizmo.coloredMaterial;

    const cache: GizmoAxisCache = {
      gizmoMeshes: [handle],
      colliderMeshes: [handle],
      material: gizmo.coloredMaterial,
      hoverMaterial: gizmo.hoverMaterial,
      disableMaterial: gizmo.disableMaterial,
      active: false,
      dragBehavior: gizmo.dragBehavior,
    };
    parent.addToAxisCache(gizmo._rootMesh, cache);
    manager.addToAxisCache(new Map([[gizmo._rootMesh, cache]]));

    return { id: descriptor.id, axes: descriptor.axes, gizmo };
  });
}

export function attachScalePlaneHandles(
  handles: readonly ScalePlaneHandle[],
  node: Node | null,
  enabled: boolean,
): void {
  for (const { gizmo } of handles) {
    gizmo.isEnabled = enabled;
    gizmo.attachedNode = enabled ? node : null;
  }
}

export function scalePlaneHandlesHovered(
  handles: readonly ScalePlaneHandle[],
): boolean {
  return handles.some(({ gizmo }) => gizmo.isHovered);
}

export function scalePlaneHandlesDragging(
  handles: readonly ScalePlaneHandle[],
): boolean {
  return handles.some(({ gizmo }) => gizmo.dragBehavior.dragging);
}
