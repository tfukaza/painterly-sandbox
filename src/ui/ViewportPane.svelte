<script lang="ts">
import type { TerrainDebugView } from '../generator/config.js';
import type { ShowcaseEffectsDebugView } from '../generator/showcase-effects-pipeline.js';
import type {
  CameraPreset,
  PainterlyShaderDiagnostics,
  PainterlyShaderProfileSuite,
  PainterlyShaderStutterSoak,
  TerrainPreviewState,
} from '../generator/scene.js';
import ViewportToolRail from './ViewportToolRail.svelte';
import type { CameraId } from '../project/ids.js';
import type { ProjectCamerasV1 } from '../project/types.js';
import {
  projectAssetDragKind,
  readProjectAssetDrag,
  type ProjectAssetDragPayload,
} from './assets/drag.js';

type TransformTool = 'select' | 'move' | 'rotate' | 'scale';

export let canvas: HTMLCanvasElement;
export let diagnostics: PainterlyShaderDiagnostics;
export let debugView: TerrainDebugView;
export let showcaseEffectsDebugView: ShowcaseEffectsDebugView | null;
export let showcaseEffectsDebugViews: readonly ShowcaseEffectsDebugView[] = [];
export let showShowcaseEffectsDebug = false;
export let previewState: TerrainPreviewState;
export let previewLayers: Array<{ id: string; label: string; kind: string }> = [];
export let autoFlyby = false;
export let tourMode = false;
export let captureLabel = 'Capture PNG';
export let profileStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let profileResult: PainterlyShaderProfileSuite | null = null;
export let soakStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let soakResult: PainterlyShaderStutterSoak | null = null;
export let soakCopyLabel = 'Copy soak JSON';
export let onCameraPreset: (preset: CameraPreset) => void;
export let onStartTour: () => void;
export let onToggleFlyby: () => void;
export let onCapture: () => void;
export let onDebugView: (event: Event) => void;
export let onShowcaseEffectsDebugView: (event: Event) => void;
export let onPreviewLayer: (event: Event) => void;
export let onPreviewMotion: (kind: 'wind' | 'viewFacing', enabled: boolean) => void;
export let onPreviewNormalDebug: (mode: TerrainPreviewState['normalDebugMode']) => void;
export let onRunProfiler: () => void;
export let onToggleSoak: () => void;
export let onCopySoak: () => void;
export let cameras: ProjectCamerasV1;
export let videoLabel = 'Export video';
export let onCameraCreate: () => void;
export let onCameraSelect: (id: CameraId) => void;
export let onCameraRename: (id: CameraId, name: string) => void;
export let onCameraSave: () => void;
export let onCameraDelete: () => void;
export let onKeyframeAdd: (time: number) => void;
export let onKeyframeDelete: (id: string) => void;
export let onRenderSettings: (update: Partial<ProjectCamerasV1['render']>) => void;
export let onVideoExport: () => void;
export let toolMode: TransformTool = 'select';
export let transformToolsEnabled = false;
export let onTransformTool: (tool: TransformTool) => void;
export let onProjectAssetDrop: (
  payload: ProjectAssetDragPayload,
  clientX: number,
  clientY: number,
) => string;

let assetDropKind: 'mesh' | 'material' | null = null;
let assetDropMessage = '';
let assetDropMessageTimer: number | null = null;

function handleAssetDragOver(event: DragEvent): void {
  const kind = projectAssetDragKind(event.dataTransfer);
  if (kind !== 'builtin' && kind !== 'model' && kind !== 'material') return;
  event.preventDefault();
  assetDropKind = kind === 'material' ? 'material' : 'mesh';
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
}

function handleAssetDragLeave(event: DragEvent): void {
  if (event.relatedTarget instanceof Node && event.currentTarget instanceof Node &&
    event.currentTarget.contains(event.relatedTarget)) return;
  assetDropKind = null;
}

function handleAssetDrop(event: DragEvent): void {
  const payload = readProjectAssetDrag(event.dataTransfer);
  assetDropKind = null;
  if (!payload || (payload.kind !== 'builtin' && payload.kind !== 'model' && payload.kind !== 'material'))
    return;
  event.preventDefault();
  event.stopPropagation();
  assetDropMessage = onProjectAssetDrop(payload, event.clientX, event.clientY);
  if (assetDropMessageTimer !== null) window.clearTimeout(assetDropMessageTimer);
  assetDropMessageTimer = window.setTimeout(() => (assetDropMessage = ''), 2600);
}
</script>

<section class:asset-drop-active={assetDropKind !== null} class="viewport" aria-label="Terrain preview" on:dragover={handleAssetDragOver} on:dragleave={handleAssetDragLeave} on:drop={handleAssetDrop}>
  <canvas
    bind:this={canvas}
    aria-label="Rendered terrain preview"
    aria-describedby="viewport-camera-help"
    aria-keyshortcuts="F Home"
    tabindex="0"
  ></canvas>
  {#if assetDropKind}
    <div class="viewport-asset-drop" aria-hidden="true">
      <strong>{assetDropKind === 'material' ? 'Apply material' : 'Place mesh'}</strong>
      <span>{assetDropKind === 'material' ? 'Drop directly on an object' : 'Drop anywhere on the terrain'}</span>
    </div>
  {/if}
  {#if assetDropMessage}
    <p class="viewport-drop-message" role="status">{assetDropMessage}</p>
  {/if}
  {#if !tourMode}
    <ViewportToolRail
    {diagnostics}
    {debugView}
    {showcaseEffectsDebugView}
    {showcaseEffectsDebugViews}
    {showShowcaseEffectsDebug}
    {previewState}
    {previewLayers}
    {autoFlyby}
    {captureLabel}
    {profileStatus}
    {profileResult}
    {soakStatus}
    {soakResult}
    {soakCopyLabel}
    {onStartTour}
    {onCameraPreset}
    {onToggleFlyby}
    {onCapture}
    {onDebugView}
    {onShowcaseEffectsDebugView}
    {onPreviewLayer}
    {onPreviewMotion}
    {onPreviewNormalDebug}
    {onRunProfiler}
    {onToggleSoak}
    {onCopySoak}
    {toolMode}
    {transformToolsEnabled}
    {onTransformTool}
    {cameras}
    {videoLabel}
    {onCameraCreate}
    {onCameraSelect}
    {onCameraRename}
    {onCameraSave}
    {onCameraDelete}
    {onKeyframeAdd}
    {onKeyframeDelete}
    {onRenderSettings}
    {onVideoExport}
    />
    <p id="viewport-camera-help" class="viewport-help">L-drag orbit · M-drag / Shift+drag pan · Wheel zoom · RMB+WASD/QE fly · F focus · Home frame all</p>
  {/if}
</section>
