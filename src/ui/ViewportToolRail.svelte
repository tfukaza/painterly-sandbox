<script lang="ts">
import { TERRAIN_DEBUG_VIEWS, type TerrainDebugView } from '../generator/config.js';
import type { ShowcaseEffectsDebugView } from '../generator/showcase-effects-pipeline.js';
import { CAMERA_PRESETS, type CameraPreset } from '../generator/camera-presets.js';
import type {
  PainterlyShaderDiagnostics,
  PainterlyShaderProfileSuite,
  PainterlyShaderStutterSoak,
  TerrainPreviewState,
} from '../generator/scene.js';
import type { CameraId } from '../project/ids.js';
import type { ProjectCamerasV1 } from '../project/types.js';
import Icon from './Icon.svelte';
type ToolPanel = 'camera' | 'preview' | 'debug';
type TransformTool = 'select' | 'move' | 'rotate' | 'scale';

export let diagnostics: PainterlyShaderDiagnostics;
export let debugView: TerrainDebugView;
export let showcaseEffectsDebugView: ShowcaseEffectsDebugView | null;
export let showcaseEffectsDebugViews: readonly ShowcaseEffectsDebugView[] = [];
export let showShowcaseEffectsDebug = false;
export let previewState: TerrainPreviewState;
export let previewLayers: Array<{ id: string; label: string; kind: string }> = [];
export let autoFlyby = false;
export let captureLabel = 'Capture PNG';
export let profileStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let profileResult: PainterlyShaderProfileSuite | null = null;
export let soakStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
export let soakResult: PainterlyShaderStutterSoak | null = null;
export let soakCopyLabel = 'Copy soak JSON';
export let onStartTour: () => void;
export let onCameraPreset: (preset: CameraPreset) => void;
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
export let toolMode: TransformTool = 'select';
export let transformToolsEnabled = false;
export let onTransformTool: (tool: TransformTool) => void;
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

let activePanel: ToolPanel | null = null;
let keyframeTime = 0;

$: selectedPreviewLayer = previewLayers.find((layer) => layer.id === previewState.layerId);
$: activeCamera = cameras.cameras[cameras.activeCameraId];

function togglePanel(panel: ToolPanel): void {
  activePanel = activePanel === panel ? null : panel;
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    activePanel = null;
  }
}

function showcaseEffectsDebugLabel(view: ShowcaseEffectsDebugView): string {
  switch (view) {
    case 'final-composite':
      return 'Final composite';
    case 'source-color':
      return 'Source color';
    case 'source-emission':
      return 'Specular emission';
    case 'source-coverage':
      return 'Source coverage';
    case 'source-depth':
      return 'Source depth';
    case 'object-id':
      return 'Object ID';
    case 'scene-depth':
      return 'Scene depth';
    case 'depth-delta':
      return 'Depth delta';
    case 'kuwahara':
      return 'Kuwahara';
    case 'bloom':
      return 'Bloom';
    default:
      return view;
  }
}

</script>

<svelte:window on:keydown={handleKeydown} />

<div class="viewport-tools" role="presentation" on:pointerdown={(event) => event.stopPropagation()}>
  <nav class="viewport-tool-rail" aria-label="Viewport tools">
    <button
      class:active={toolMode === 'select'}
      class="tool-icon"
      aria-label="Select tool"
      aria-pressed={toolMode === 'select'}
      title="Select (Escape)"
      on:click={() => onTransformTool('select')}
    >
      <Icon name="cursor" />
    </button>
    <button
      class:active={toolMode === 'move'}
      class="tool-icon"
      aria-label="Move tool"
      aria-pressed={toolMode === 'move'}
      disabled={!transformToolsEnabled}
      title="Move (W)"
      on:click={() => onTransformTool('move')}
    >
      <Icon name="move" />
    </button>
    <button
      class:active={toolMode === 'rotate'}
      class="tool-icon"
      aria-label="Rotate tool"
      aria-pressed={toolMode === 'rotate'}
      disabled={!transformToolsEnabled}
      title="Rotate (E)"
      on:click={() => onTransformTool('rotate')}
    >
      <Icon name="rotate" />
    </button>
    <button
      class:active={toolMode === 'scale'}
      class="tool-icon"
      aria-label="Scale tool"
      aria-pressed={toolMode === 'scale'}
      disabled={!transformToolsEnabled}
      title="Scale (R) · includes XY, XZ, and YZ handles"
      on:click={() => onTransformTool('scale')}
    >
      <Icon name="scale" />
    </button>
    <span class="tool-divider" aria-hidden="true"></span>
    <button
      class="tool-icon"
      data-start-tour
      aria-label="Start Illustration Meadow tour"
      title="Tour: How we painted a meadow"
      on:click={onStartTour}
    >
      <Icon name="book" />
    </button>
    <span class="tool-divider" aria-hidden="true"></span>
    <button
      class:active={activePanel === 'camera'}
      class="tool-icon"
      aria-label="Camera tools"
      aria-expanded={activePanel === 'camera'}
      aria-controls="viewport-camera-panel"
      title="Camera"
      on:click={() => togglePanel('camera')}
    >
      <Icon name="camera" />
    </button>
    <button
      class:active={activePanel === 'preview'}
      class="tool-icon"
      aria-label="Preview tools"
      aria-expanded={activePanel === 'preview'}
      aria-controls="viewport-preview-panel"
      title="Preview"
      on:click={() => togglePanel('preview')}
    >
      <Icon name="eye" />
    </button>
    <button
      class:active={activePanel === 'debug'}
      class="tool-icon"
      aria-label="Debug tools"
      aria-expanded={activePanel === 'debug'}
      aria-controls="viewport-debug-panel"
      title="Debug and performance"
      on:click={() => togglePanel('debug')}
    >
      <Icon name="bug" />
    </button>
  </nav>

  {#if activePanel === 'camera'}
    <aside id="viewport-camera-panel" class="viewport-tool-panel" aria-label="Camera tools panel">
      <header>
        <div><strong>Camera</strong><small>Composition and motion</small></div>
        <button class="icon-button compact" title="Close" aria-label="Close camera tools" on:click={() => (activePanel = null)}><Icon name="close" size="var(--ui-icon-sm)" /></button>
      </header>
      <div class="tool-panel-content">
        <section>
          <h3>Navigation</h3>
          <dl class="camera-controls">
            <div><dt>Orbit</dt><dd>Left-drag</dd></div>
            <div><dt>Pan</dt><dd>Middle-drag or Shift+drag</dd></div>
            <div><dt>Fly</dt><dd>Hold RMB + WASD / QE</dd></div>
            <div><dt>Focus</dt><dd><kbd>F</kbd> selection · <kbd>Home</kbd> all</dd></div>
          </dl>
        </section>
        <section>
          <h3>Presets</h3>
          <div class="camera-preset-grid" aria-label="Camera presets">
            {#each CAMERA_PRESETS as preset}
              <button disabled={soakStatus === 'running'} on:click={() => onCameraPreset(preset)}>{preset}</button>
            {/each}
          </div>
        </section>
        <section class="tool-action-stack">
          <button class:active={autoFlyby} aria-pressed={autoFlyby} disabled={soakStatus === 'running'} on:click={onToggleFlyby}>Auto flyby</button>
        </section>
        <section>
          <h3>Named cameras</h3>
          <label class="tool-field">Camera
            <select aria-label="Active camera" value={cameras.activeCameraId} on:change={(event) => onCameraSelect(event.currentTarget.value as CameraId)}>
              {#each Object.values(cameras.cameras) as camera (camera.id)}<option value={camera.id}>{camera.name}</option>{/each}
            </select>
          </label>
          {#if activeCamera}
            <label class="tool-field">Name <input aria-label="Camera name" value={activeCamera.name} on:change={(event) => onCameraRename(activeCamera.id, event.currentTarget.value)} /></label>
            <div class="camera-preset-grid">
              <button on:click={onCameraCreate}><Icon name="plus" /> New</button>
              <button on:click={onCameraSave}><Icon name="camera" /> Save view</button>
              <button class="danger" disabled={Object.keys(cameras.cameras).length <= 1} on:click={onCameraDelete}><Icon name="trash" /> Delete</button>
            </div>
            <h3>Keyframes</h3>
            <div class="camera-keyframe-add">
              <input aria-label="Keyframe time" type="number" min="0" step="0.25" bind:value={keyframeTime} />
              <button on:click={() => onKeyframeAdd(keyframeTime)}><Icon name="plus" /> Add frame</button>
            </div>
            <div class="camera-keyframe-list">
              {#each activeCamera.keyframes as frame (frame.id)}
                <div><span>{frame.time.toFixed(2)} s</span><button class="icon-button compact" title="Delete keyframe" aria-label={`Delete keyframe at ${frame.time} seconds`} on:click={() => onKeyframeDelete(frame.id)}><Icon name="trash" size="var(--ui-icon-sm)" /></button></div>
              {/each}
            </div>
          {/if}
        </section>
        <section>
          <h3>Output</h3>
          <label class="tool-field">File name <input aria-label="Render file name" value={cameras.render.fileName} on:change={(event) => onRenderSettings({ fileName: event.currentTarget.value })} /></label>
          <div class="camera-keyframe-add">
            <label>Width <input aria-label="Render width" type="number" min="64" max="8192" step="1" value={cameras.render.width} on:change={(event) => onRenderSettings({ width: Number(event.currentTarget.value) })} /></label>
            <label>Height <input aria-label="Render height" type="number" min="64" max="8192" step="1" value={cameras.render.height} on:change={(event) => onRenderSettings({ height: Number(event.currentTarget.value) })} /></label>
          </div>
          <label class="tool-field">Still format
            <select aria-label="Still format" value={cameras.render.format} on:change={(event) => onRenderSettings({ format: event.currentTarget.value as 'png' | 'jpeg' })}>
              <option value="png">PNG</option><option value="jpeg">JPEG</option>
            </select>
          </label>
          <label class="tool-field">Quality <input aria-label="Render quality" type="range" min="0.1" max="1" step="0.05" value={cameras.render.quality} on:input={(event) => onRenderSettings({ quality: Number(event.currentTarget.value) })} /></label>
          <div class="camera-keyframe-add">
            <label>Duration <input aria-label="Video duration" type="number" min="0.1" max="300" step="0.5" value={cameras.render.duration} on:change={(event) => onRenderSettings({ duration: Number(event.currentTarget.value) })} /></label>
            <label>FPS <input aria-label="Video FPS" type="number" min="1" max="120" step="1" value={cameras.render.fps} on:change={(event) => onRenderSettings({ fps: Number(event.currentTarget.value) })} /></label>
          </div>
          <div class="tool-action-stack">
            <button disabled={soakStatus === 'running'} on:click={onCapture}><Icon name="camera" /> {captureLabel}</button>
            <button disabled={soakStatus === 'running'} on:click={onVideoExport}><Icon name="video" /> {videoLabel}</button>
          </div>
        </section>
      </div>
    </aside>
  {:else if activePanel === 'preview'}
    <aside id="viewport-preview-panel" class="viewport-tool-panel" aria-label="Preview tools panel">
      <header>
        <div><strong>Preview</strong><small>Layer and shader inspection</small></div>
        <button class="icon-button compact" title="Close" aria-label="Close preview tools" on:click={() => (activePanel = null)}><Icon name="close" size="var(--ui-icon-sm)" /></button>
      </header>
      <div class="tool-panel-content">
        <label class="tool-field">Subject
          <select value={previewState.layerId ?? ''} on:change={onPreviewLayer} aria-label="Terrain preview mode">
            <option value="">Full Meadow</option>
            {#each previewLayers as layer}
              <option value={layer.id}>{layer.label} · {layer.kind === 'blades' ? 'blade' : 'foliage'}</option>
            {/each}
          </select>
        </label>
        {#if previewState.layerId}
          <label class="tool-check">
            <input
              type="checkbox"
              checked={previewState.windEnabled}
              disabled={previewState.normalDebugMode !== 'off'}
              on:change={(event) => onPreviewMotion('wind', (event.currentTarget as HTMLInputElement).checked)}
            />
            Wind
          </label>
          <label class="tool-check">
            <input
              type="checkbox"
              checked={previewState.viewFacingEnabled}
              on:change={(event) => onPreviewMotion('viewFacing', (event.currentTarget as HTMLInputElement).checked)}
            />
            View-facing
          </label>
          {#if selectedPreviewLayer?.kind === 'blades'}
            <label class="tool-field">Normal arrows
              <select
                value={previewState.normalDebugMode}
                on:change={(event) =>
                  onPreviewNormalDebug(
                    (event.currentTarget as HTMLSelectElement).value as TerrainPreviewState['normalDebugMode'],
                  )}
                aria-label="Blade normal arrows"
              >
                <option value="off">Off</option>
                <option value="geometry">Triangle surface</option>
                <option value="diffuse">Diffuse shader</option>
                <option value="specular">Specular shader</option>
                <option value="sun-response">Effective sun response</option>
              </select>
            </label>
            {#if previewState.normalDebugMode !== 'off'}
              <span class="normal-legend" aria-label="Normal arrow face legend">
                <span class="normal-front">●</span> Front
                <span class="normal-back">●</span> Back
                {#if previewState.normalDebugMode === 'sun-response'}
                  <span class="normal-sun">●</span> Incoming sun
                  <span class="sun-response-scale" aria-label="Sun response low to high"></span>
                  Low → High
                {/if}
              </span>
            {/if}
          {/if}
        {/if}
      </div>
    </aside>
  {:else if activePanel === 'debug'}
    <aside id="viewport-debug-panel" class="viewport-tool-panel debug-panel" aria-label="Debug tools panel">
      <header>
        <div><strong>Debug</strong><small>Rendering and performance</small></div>
        <button class="icon-button compact" title="Close" aria-label="Close debug tools" on:click={() => (activePanel = null)}><Icon name="close" size="var(--ui-icon-sm)" /></button>
      </header>
      <div class="tool-panel-content">
        <label class="tool-field">Debug view
          <select value={debugView} on:change={onDebugView} aria-label="Debug view">
            {#each TERRAIN_DEBUG_VIEWS as view}<option value={view}>{view}</option>{/each}
          </select>
        </label>
        {#if showShowcaseEffectsDebug && showcaseEffectsDebugView !== null}
          <label class="tool-field">Showcase effects
            <select
              value={showcaseEffectsDebugView}
              on:change={onShowcaseEffectsDebugView}
              aria-label="Showcase effects debug view"
            >
              {#each showcaseEffectsDebugViews as view}
                <option value={view}>{showcaseEffectsDebugLabel(view)}</option>
              {/each}
            </select>
          </label>
        {/if}
        <section class="diagnostics" aria-label="Rendering diagnostics">
          <strong>{diagnostics.ready ? 'Ready' : 'Compiling'}</strong>
          <dl>
            <div><dt>FPS</dt><dd>{diagnostics.fps.toFixed(0)}</dd></div>
            <div><dt>Frame</dt><dd>{diagnostics.frameMs.toFixed(2)} ms</dd></div>
            <div><dt>p95</dt><dd>{diagnostics.frameP95Ms.toFixed(2)} ms</dd></div>
            <div><dt>p99</dt><dd>{diagnostics.frameP99Ms.toFixed(2)} ms</dd></div>
            <div><dt>Max</dt><dd>{diagnostics.frameMaxMs.toFixed(2)} ms</dd></div>
            <div><dt>≥25 ms</dt><dd>{diagnostics.framesOver25Ms}</dd></div>
            <div><dt>≥33 ms</dt><dd>{diagnostics.framesOver33Ms}</dd></div>
            <div><dt>GPU</dt><dd>{diagnostics.gpuFrameMs.toFixed(2)} ms</dd></div>
            <div><dt>Draw calls</dt><dd>{diagnostics.drawCalls}</dd></div>
            <div><dt>Active meshes</dt><dd>{diagnostics.activeMeshes}</dd></div>
            <div><dt>Textures</dt><dd>{diagnostics.textures}</dd></div>
            <div><dt>Showcase effects</dt><dd>{diagnostics.showcaseEffectsActive ? 'active' : 'idle'}</dd></div>
            <div><dt>Source attachments</dt><dd>{diagnostics.showcaseSourceAttachments}</dd></div>
            <div><dt>Probe dirty/queued</dt><dd>{diagnostics.showcaseProbeDirty}/{diagnostics.showcaseProbeQueued}</dd></div>
            <div><dt>Probe capture</dt><dd>{diagnostics.showcaseProbeInFlight ? 'active' : 'idle'}</dd></div>
            <div><dt>Est. samples</dt><dd>{diagnostics.textureSamples}</dd></div>
            <div><dt>Cover</dt><dd>{diagnostics.groundCoverInstances}</dd></div>
            <div><dt>Blades</dt><dd>{diagnostics.bladeCoverInstances}</dd></div>
            <div><dt>Flowers</dt><dd>{diagnostics.flowerCoverInstances}</dd></div>
            <div><dt>Leaves</dt><dd>{diagnostics.leafCoverInstances}</dd></div>
            <div><dt>Shrub load</dt><dd>{diagnostics.shrubLoadState}</dd></div>
            {#if diagnostics.shrubSurfaceWarning}
              <div class="diagnostic-warning"><dt>Shape warning</dt><dd>{diagnostics.shrubSurfaceWarning}</dd></div>
            {/if}
            <div><dt>Shrub surface</dt><dd>{diagnostics.shrubSurfaceArea.toFixed(2)} m²</dd></div>
            <div><dt>Shrubs visible</dt><dd>{diagnostics.shrubVisibleInstances}/{diagnostics.shrubCoverInstances}</dd></div>
            <div><dt>LOD near/mid/far</dt><dd>{diagnostics.shrubNearInstances}/{diagnostics.shrubMidInstances}/{diagnostics.shrubFarInstances}</dd></div>
            <div><dt>Shrubs culled</dt><dd>{diagnostics.shrubCulledInstances}</dd></div>
            <div><dt>Shrub cards</dt><dd>{diagnostics.shrubVisibleCardCount.toLocaleString()} / {diagnostics.shrubCardCount.toLocaleString()}</dd></div>
            <div><dt>Shrub leaves</dt><dd>{diagnostics.shrubVisibleLeafCardCount.toLocaleString()} / {diagnostics.shrubLeafCardCount.toLocaleString()}</dd></div>
            <div><dt>Core triangles</dt><dd>{diagnostics.shrubVisibleCoreTriangles.toLocaleString()}</dd></div>
            <div><dt>Active variants</dt><dd>{diagnostics.shrubActiveVariants}</dd></div>
            <div><dt>Shadow casters</dt><dd>{diagnostics.shrubShadowCasters}</dd></div>
            <div><dt>Scale buckets</dt><dd>{diagnostics.shrubScaleBuckets}</dd></div>
            <div><dt>Density budget</dt><dd>{(diagnostics.shrubDensityBudgetScale * 100).toFixed(0)}%</dd></div>
            <div><dt>Shrub build</dt><dd>{diagnostics.shrubBuildMs.toFixed(2)} ms</dd></div>
            <div><dt>Ground normal</dt><dd>{diagnostics.groundNormalStrength.toFixed(2)}</dd></div>
            <div><dt>Compile</dt><dd>{diagnostics.shaderCompileMs.toFixed(2)} ms</dd></div>
          </dl>
          <code>{diagnostics.shaderVariant}</code>
          <button class="profile-button" disabled={profileStatus === 'running' || soakStatus === 'running'} on:click={onRunProfiler}>
            <Icon name="bug" />
            {profileStatus === 'running' ? 'Profiling…' : 'Run profiler'}
          </button>
          {#if profileResult}
            <p class:target-hit={profileResult.target60} class="profile-target">
              p95 {profileResult.scenarios[0]!.frameP95Ms.toFixed(2)} ms · {profileResult.target60 ? 'no missed 60 Hz refreshes' : profileResult.gpuHeadroom60 ? 'GPU fits 60; refresh misses detected' : 'GPU below 60'}
            </p>
            <pre class="profile-results">{JSON.stringify(profileResult, null, 2)}</pre>
          {/if}
          <button class="profile-button" disabled={profileStatus === 'running'} on:click={onToggleSoak}>
            <Icon name="video" />
            {soakStatus === 'running' ? 'Stop stutter soak' : 'Run stutter soak (10 min)'}
          </button>
          {#if soakResult}
            <p class:target-hit={soakResult.target60} class="profile-target">
              {soakResult.target60 ? '60 Hz soak passed' : 'Refresh misses detected'} · max {soakResult.frameMaxMs.toFixed(2)} ms
            </p>
            <button class="profile-button" on:click={onCopySoak}><Icon name="copy" /> {soakCopyLabel}</button>
            <pre class="profile-results soak-results">{JSON.stringify(soakResult, null, 2)}</pre>
          {/if}
        </section>
      </div>
    </aside>
  {/if}
</div>
