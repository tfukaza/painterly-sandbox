<script lang="ts">
import { CAMERA_PRESETS, type CameraPreset } from '../../generator/camera-presets.js';
import type { CameraId } from '../../project/ids.js';
import type { ProjectCamerasV1 } from '../../project/types.js';
import Icon from '../Icon.svelte';

export let cameras: ProjectCamerasV1;
export let captureLabel = 'Capture still';
export let videoLabel = 'Export video';
export let rendererReady = false;
export let onCameraPreset: (preset: CameraPreset) => void;
export let onCameraCreate: () => void;
export let onCameraSelect: (id: CameraId) => void;
export let onCameraRename: (id: CameraId, name: string) => void;
export let onCameraSave: () => void;
export let onCameraDelete: () => void;
export let onKeyframeAdd: (time: number) => void;
export let onKeyframeDelete: (id: string) => void;
export let onRenderSettings: (update: Partial<ProjectCamerasV1['render']>) => void;
export let onCapture: () => void;
export let onVideoExport: () => void;

let keyframeTime = 0;
$: activeCamera = cameras.cameras[cameras.activeCameraId];
$: videoReady = (activeCamera?.keyframes.length ?? 0) >= 2;
</script>

<aside class="editor-panel output-pane" aria-label="Output inspector">
  <header class="editor-panel-header"><h2>Output</h2><output>{cameras.render.width} × {cameras.render.height}</output></header>
  <div class="output-content">
    <section>
      <h3>Composition</h3>
      <div class="output-preset-grid">
        {#each CAMERA_PRESETS as preset}<button on:click={() => onCameraPreset(preset)}>{preset}</button>{/each}
      </div>
    </section>
    <section>
      <header><h3>Named cameras</h3><button on:click={onCameraCreate}><Icon name="plus" /> Camera</button></header>
      <label>Active camera<select aria-label="Active camera" value={cameras.activeCameraId} on:change={(event) => onCameraSelect(event.currentTarget.value as CameraId)}>{#each Object.values(cameras.cameras) as camera (camera.id)}<option value={camera.id}>{camera.name}</option>{/each}</select></label>
      {#if activeCamera}
        <label>Name<input aria-label="Camera name" value={activeCamera.name} on:change={(event) => onCameraRename(activeCamera.id, event.currentTarget.value)} /></label>
        <div class="output-action-row"><button on:click={onCameraSave}><Icon name="camera" /> Save current view</button><button class="danger" disabled={Object.keys(cameras.cameras).length <= 1} on:click={onCameraDelete}><Icon name="trash" /> Delete</button></div>
        <h3>Keyframes</h3>
        <div class="output-action-row"><input aria-label="Keyframe time" type="number" min="0" step="0.25" bind:value={keyframeTime} /><button on:click={() => onKeyframeAdd(keyframeTime)}><Icon name="plus" /> Add frame</button></div>
        <div class="output-keyframes">{#each activeCamera.keyframes as frame (frame.id)}<div><span>{frame.time.toFixed(2)} seconds</span><button class="icon-button compact" title="Delete keyframe" aria-label={`Delete keyframe at ${frame.time} seconds`} on:click={() => onKeyframeDelete(frame.id)}><Icon name="trash" size="var(--ui-icon-sm)" /></button></div>{/each}</div>
      {/if}
    </section>
    <section>
      <h3>Render settings</h3>
      <label>File name<input aria-label="Render file name" value={cameras.render.fileName} on:change={(event) => onRenderSettings({ fileName: event.currentTarget.value })} /></label>
      <div class="output-pair"><label>Width<input aria-label="Render width" type="number" min="64" max="8192" value={cameras.render.width} on:change={(event) => onRenderSettings({ width: Number(event.currentTarget.value) })} /></label><label>Height<input aria-label="Render height" type="number" min="64" max="8192" value={cameras.render.height} on:change={(event) => onRenderSettings({ height: Number(event.currentTarget.value) })} /></label></div>
      <label>Still format<select aria-label="Still format" value={cameras.render.format} on:change={(event) => onRenderSettings({ format: event.currentTarget.value as 'png' | 'jpeg' })}><option value="png">PNG</option><option value="jpeg">JPEG</option></select></label>
      <label>Quality<input aria-label="Render quality" type="range" min="0.1" max="1" step="0.05" value={cameras.render.quality} on:input={(event) => onRenderSettings({ quality: Number(event.currentTarget.value) })} /></label>
      <div class="output-pair"><label>Duration<input aria-label="Video duration" type="number" min="0.1" max="300" step="0.5" value={cameras.render.duration} on:change={(event) => onRenderSettings({ duration: Number(event.currentTarget.value) })} /></label><label>FPS<input aria-label="Video FPS" type="number" min="1" max="120" value={cameras.render.fps} on:change={(event) => onRenderSettings({ fps: Number(event.currentTarget.value) })} /></label></div>
      <div class="output-export-actions"><button class="primary" disabled={!rendererReady} on:click={onCapture}><Icon name="camera" /> {captureLabel}</button><button disabled={!rendererReady || !videoReady} on:click={onVideoExport}><Icon name="video" /> {videoLabel}</button></div>
      <p class="output-readiness" role="status">{!rendererReady ? 'Waiting for the renderer before export.' : !videoReady ? 'Add at least two camera keyframes to enable video export.' : 'Still and video export are ready.'}</p>
    </section>
  </div>
</aside>
