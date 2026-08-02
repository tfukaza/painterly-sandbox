import { createCameraId, type CameraId } from '../project/ids.js';
import { projectChange } from '../project/change.js';
import { currentProject, mutateProjectSlice } from '../project/store.js';
import type { ProjectCameraV1, ProjectCamerasV1 } from '../project/types.js';

export type CameraStateInput = Pick<ProjectCameraV1, 'alpha' | 'beta' | 'radius' | 'target'>;

function mutateCameras(label: string, mutate: (cameras: ProjectCamerasV1) => void): boolean {
  return mutateProjectSlice({
    label,
    change: projectChange('cameras'),
    select: (project) => project.cameras,
    replace: (project, cameras) => { project.cameras = cameras; },
    mutate,
  });
}

export function createCameraAsset(state: CameraStateInput, name = 'Camera'): CameraId {
  const id = createCameraId();
  const count = Object.keys(currentProject().cameras.cameras).length;
  mutateCameras('Create camera', (cameras) => {
    cameras.cameras[id] = {
      id,
      name: count ? `${name} ${count + 1}` : name,
      ...structuredClone(state),
      keyframes: [],
    };
    cameras.activeCameraId = id;
  });
  return id;
}

export function setActiveCamera(id: CameraId): boolean {
  if (!currentProject().cameras.cameras[id]) return false;
  return mutateCameras('Choose camera', (cameras) => { cameras.activeCameraId = id; });
}

export function renameCamera(id: CameraId, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  mutateCameras('Rename camera', (cameras) => {
    if (cameras.cameras[id]) cameras.cameras[id]!.name = trimmed;
  });
}

export function saveCameraState(id: CameraId, state: CameraStateInput): void {
  mutateCameras('Save camera view', (cameras) => {
    const camera = cameras.cameras[id];
    if (camera) Object.assign(camera, structuredClone(state));
  });
}

export function deleteCamera(id: CameraId): boolean {
  const cameras = currentProject().cameras;
  if (!cameras.cameras[id] || Object.keys(cameras.cameras).length <= 1) return false;
  return mutateCameras('Delete camera', (next) => {
    delete next.cameras[id];
    if (next.activeCameraId === id) next.activeCameraId = Object.values(next.cameras)[0]!.id;
  });
}

export function addCameraKeyframe(id: CameraId, time: number, state: CameraStateInput): void {
  mutateCameras('Add camera keyframe', (cameras) => {
    const camera = cameras.cameras[id];
    if (!camera) return;
    const keyframeId = `keyframe:${globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)}`;
    camera.keyframes.push({ id: keyframeId, time: Math.max(0, time), ...structuredClone(state) });
    camera.keyframes.sort((left, right) => left.time - right.time);
  });
}

export function deleteCameraKeyframe(cameraId: CameraId, keyframeId: string): void {
  mutateCameras('Delete camera keyframe', (cameras) => {
    const camera = cameras.cameras[cameraId];
    if (camera) camera.keyframes = camera.keyframes.filter((frame) => frame.id !== keyframeId);
  });
}

export function updateRenderSettings(update: Partial<ProjectCamerasV1['render']>): void {
  mutateCameras('Edit render settings', (cameras) => {
    Object.assign(cameras.render, structuredClone(update));
  });
}
