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
type ToolPanel = 'camera' | 'preview' | 'debug';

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

let activePanel: ToolPanel | null = null;

$: selectedPreviewLayer = previewLayers.find((layer) => layer.id === previewState.layerId);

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
      class="tool-icon"
      data-start-tour
      aria-label="Start Illustration Meadow tour"
      title="Tour: How we painted a meadow"
      on:click={onStartTour}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5c3.2-.8 5.8-.2 8 1.8v12c-2.2-2-4.8-2.6-8-1.8zM20 5.5c-3.2-.8-5.8-.2-8 1.8v12c2.2-2 4.8-2.6 8-1.8z" /></svg>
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
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.5h4l1.5-2h7l1.5 2h4v10H3z" /><circle cx="12" cy="13.5" r="3.5" /></svg>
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
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-5.5 9.5-5.5 9.5 5.5 9.5 5.5-3.5 5.5-9.5 5.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></svg>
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
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8.5h8v7a4 4 0 0 1-8 0zM10 8.5V6a2 2 0 0 1 4 0v2.5M5 11h3M16 11h3M5 16h3M16 16h3M7 6 5.5 4.5M17 6l1.5-1.5" /></svg>
    </button>
  </nav>

  {#if activePanel === 'camera'}
    <aside id="viewport-camera-panel" class="viewport-tool-panel" aria-label="Camera tools panel">
      <header>
        <div><strong>Camera</strong><small>Composition and motion</small></div>
        <button aria-label="Close camera tools" on:click={() => (activePanel = null)}>×</button>
      </header>
      <div class="tool-panel-content">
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
        <section class="tool-action-stack">
          <button disabled={soakStatus === 'running'} on:click={onCapture}>
            <span aria-hidden="true">▣</span> {captureLabel}
          </button>
        </section>
      </div>
    </aside>
  {:else if activePanel === 'preview'}
    <aside id="viewport-preview-panel" class="viewport-tool-panel" aria-label="Preview tools panel">
      <header>
        <div><strong>Preview</strong><small>Layer and shader inspection</small></div>
        <button aria-label="Close preview tools" on:click={() => (activePanel = null)}>×</button>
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
        <button aria-label="Close debug tools" on:click={() => (activePanel = null)}>×</button>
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
            {profileStatus === 'running' ? 'Profiling…' : 'Run profiler'}
          </button>
          {#if profileResult}
            <p class:target-hit={profileResult.target60} class="profile-target">
              p95 {profileResult.scenarios[0]!.frameP95Ms.toFixed(2)} ms · {profileResult.target60 ? 'no missed 60 Hz refreshes' : profileResult.gpuHeadroom60 ? 'GPU fits 60; refresh misses detected' : 'GPU below 60'}
            </p>
            <pre class="profile-results">{JSON.stringify(profileResult, null, 2)}</pre>
          {/if}
          <button class="profile-button" disabled={profileStatus === 'running'} on:click={onToggleSoak}>
            {soakStatus === 'running' ? 'Stop stutter soak' : 'Run stutter soak (10 min)'}
          </button>
          {#if soakResult}
            <p class:target-hit={soakResult.target60} class="profile-target">
              {soakResult.target60 ? '60 Hz soak passed' : 'Refresh misses detected'} · max {soakResult.frameMaxMs.toFixed(2)} ms
            </p>
            <button class="profile-button" on:click={onCopySoak}>{soakCopyLabel}</button>
            <pre class="profile-results soak-results">{JSON.stringify(soakResult, null, 2)}</pre>
          {/if}
        </section>
      </div>
    </aside>
  {/if}
</div>
