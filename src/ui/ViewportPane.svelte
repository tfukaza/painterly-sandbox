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
</script>

<section class="viewport" aria-label="Terrain preview">
  <canvas
    bind:this={canvas}
    aria-label="Rendered terrain preview"
  ></canvas>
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
    <p class="viewport-help">{previewState.layerId ? 'Specimen · Drag to orbit · Scroll to inspect the production mesh and shader' : 'Drag to rotate · Scroll to zoom'}</p>
  {/if}
</section>
