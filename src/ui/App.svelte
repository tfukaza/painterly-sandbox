<script lang="ts">
import { onMount } from 'svelte';
import { get } from 'svelte/store';
import { type TerrainDebugView, type CompiledMeadow } from '../generator/config.js';
import type { ShowcaseEffectsDebugView } from '../generator/showcase-effects-pipeline.js';
import type {
  CameraPreset,
  PainterlyShaderDiagnostics,
  PainterlyShaderProfileSuite,
  PainterlyShaderStutterSoak,
  TerrainPreviewState,
  PainterlyShaderScene,
  TerrainCameraState,
} from '../generator/scene.js';
import {
  type MeadowSoundId,
  type MeadowEnvironmentState,
  type MeadowSoundConfigV2,
  type MeadowSoundStatus,
  MeadowSoundscape,
  windSoundMix,
} from '../generator/meadow-soundscape.js';
import { compileGraph } from './graph/compile.js';
import {
  currentGraph,
  currentSceneGraph,
  graph,
  onGraphChange,
  setEditingScatterAsset,
  type GraphChangeClass,
} from './graph/store.js';
import ViewportPane from './ViewportPane.svelte';
import NodeCanvasPane from './NodeCanvasPane.svelte';
import MaterialGraphPane from './materials/MaterialGraphPane.svelte';
import OutlinerPane from './OutlinerPane.svelte';
import AssetBrowserDock from './AssetBrowserDock.svelte';
import InspectorPane from './InspectorPane.svelte';
import ActivityRail from './shell/ActivityRail.svelte';
import ProjectEntry from './shell/ProjectEntry.svelte';
import ReplaceProjectDialog from './shell/ReplaceProjectDialog.svelte';
import StatusBar from './shell/StatusBar.svelte';
import OutputPane from './workspaces/OutputPane.svelte';
import AssetContextPane from './workspaces/AssetContextPane.svelte';
import { authoringSupportLevel } from './platform-support.js';
import Icon from './Icon.svelte';
import type { ProjectAssetDragPayload } from './assets/drag.js';
import {
  currentEnvironment,
  onEnvironmentChange,
  setEnvironmentSound,
} from './environment/store.js';
import {
  createDefaultWorldEditorState,
  normalizeWorldEditorState,
  type WorldEditorState,
} from '../generator/world-editor.js';
import { initialAppMode, type AppMode } from './view-mode.js';
import TourGuide from './tour/TourGuide.svelte';
import {
  createIllustrationTour,
  type IllustrationTourDefinition,
} from './tour/illustration-tour.js';
import type { TourScrollState } from './tour/tour-scroll.js';
import {
  applyWorldEditorStateToScene,
  selectWorldEditorState,
} from '../project/compatibility.js';
import {
  createMaterialAsset,
  deleteMaterialAsset,
  duplicateMaterialAsset,
  renameMaterialAsset,
} from '../materials/store.js';
import {
  projectChange,
  projectChangeTouches,
  wholeProjectChange,
} from '../project/change.js';
import { createBlankProject, createDefaultProject } from '../project/default-project.js';
import {
  clearProjectHistory,
  currentProject,
  flushProjectRecovery,
  mutateProjectSlice,
  onProjectChange,
  project,
  projectHistory,
  projectStatus,
  redoProject,
  replaceCurrentProject,
  undoProject,
} from '../project/store.js';
import {
  PROJECT_BUNDLE_MIME_TYPE,
  projectBundleFileName,
} from '../project/bundle.js';
import {
  decodeProjectBundleFileInWorker,
  encodeProjectBundleInWorker,
} from '../project/bundle-worker.js';
import {
  BUILTIN_SCENE_OBJECT_IDS,
  createAssetFolderId,
  type AssetFolderId,
  createMaterialAssetId,
  type MaterialAssetId,
  type ModelAssetId,
  type ProjectAssetId,
  type SceneObjectId,
  type ScatterAssetId,
  type TextureAssetId,
  type CameraId,
  type TerrainLayerId,
  type WaterBodyId,
} from '../project/ids.js';
import {
  createModelAssetFromFileInWorker,
  createTextureAssetFromFileInWorker,
} from '../project/asset-worker.js';
import {
  duplicateAssetLibraryItems,
  moveAssetLibraryItems,
  normalizeAssetLibrarySelection,
  type AssetLibraryItemReference,
  assetFolderIsEmpty,
  createAssetFolder as createProjectAssetFolder,
  deleteEmptyAssetFolder,
  moveAssetFolder as moveProjectAssetFolder,
  moveAssetToFolder,
  renameAssetFolder as renameProjectAssetFolder,
} from '../project/asset-library.js';
import { BUILTIN_MESH_DESCRIPTORS } from '../project/builtin-meshes.js';
import {
  buildProjectAssetReferenceIndex,
  materialReferences,
  modelReferences,
  scatterReferences,
  textureReferences,
} from '../project/references.js';
import { fingerprintProject } from '../project/fingerprint.js';
import {
  DEFAULT_SPHERE_REFLECTION_PROBE_RADIUS,
  type ProjectPlaceableSceneSourceV1,
  type ProjectReflectionProbeSourceV1,
  type BuiltinPrimitiveMeshKind,
  type ProjectSceneV1,
  type ProjectTransformV1,
  type ProjectTerrainV1,
  type ProjectCamerasV1,
  type ProjectDocument,
} from '../project/types.js';

import {
  addTerrainLayer,
  addWaterBody,
  paintTerrainHole,
  paintTerrainLayer,
  paintTerrainLayerBox,
  sculptTerrain,
  type TerrainBrush,
  type TerrainSculptMode,
} from '../terrain/heightfield.js';
import {
  createScatterAsset,
  deleteScatterAsset,
  duplicateScatterAsset,
  renameScatterAsset,
  setActiveScatterAsset,
} from '../scatter/store.js';
import {
  addCameraKeyframe,
  createCameraAsset,
  deleteCamera,
  deleteCameraKeyframe,
  renameCamera,
  saveCameraState,
  setActiveCamera,
  updateRenderSettings,
} from '../cameras/store.js';
import {
  createModelSceneObject,
  createBuiltinMeshSceneObject,
  createTerrainSceneObject,
  createReflectionProbeSceneObject,
  deleteSceneObjects,
  duplicateSceneObjects,
  groupSceneObjects,
  moveSceneObjects,
  reparentSceneObjects,
  sceneDescendantIds,
  topLevelSceneSelection,
  ungroupSceneObject,
  updateReflectionProbeSceneObject,
} from '../project/scene-operations.js';
import {
  TERRAIN_SELECTION_ID,
  selectionIntentFromModifiers,
  workspaceStore,
  type AuthoringWorkspace,
  type ViewportToolMode,
  type WorkspaceSelectionId,
} from './workspace/store.js';

type AssetPlacementSource =
  | Extract<ProjectPlaceableSceneSourceV1, { kind: 'model' }>
  | { kind: 'builtin'; builtin: BuiltinPrimitiveMeshKind };

const emptyDiagnostics: PainterlyShaderDiagnostics = {
  fps: 0,
  frameMs: 0,
  frameP95Ms: 0,
  frameP99Ms: 0,
  frameMaxMs: 0,
  framesOver25Ms: 0,
  framesOver33Ms: 0,
  gpuFrameMs: 0,
  drawCalls: 0,
  activeMeshes: 0,
  textures: 0,
  showcaseEffectsActive: false,
  showcaseSourceAttachments: 0,
  showcaseProbeDirty: 0,
  showcaseProbeQueued: 0,
  showcaseProbeInFlight: false,
  runtimePainterlyObjects: 0,
  runtimePainterlyMeshes: 0,
  shaderVariant: 'loading',
  textureSamples: 0,
  groundCoverInstances: 0,
  bladeCoverInstances: 0,
  flowerCoverInstances: 0,
  leafCoverInstances: 0,
  shrubCoverInstances: 0,
  shrubVisibleInstances: 0,
  shrubCulledInstances: 0,
  shrubNearInstances: 0,
  shrubMidInstances: 0,
  shrubFarInstances: 0,
  shrubCardCount: 0,
  shrubLeafCardCount: 0,
  shrubVisibleCardCount: 0,
  shrubVisibleLeafCardCount: 0,
  shrubVisibleCoreTriangles: 0,
  shrubActiveVariants: 0,
  shrubShadowCasters: 0,
  shrubScaleBuckets: 0,
  shrubSurfaceArea: 0,
  shrubBuildMs: 0,
  shrubLoadState: 'idle',
  shrubSurfaceWarning: null,
  shrubDensityBudgetScale: 1,
  shaderCompileMs: 0,
  groundNormalStrength: 0,
  groundVertices: 0,
  ready: false,
  bladeRebuilds: 0,
  shrubRebuilds: 0,
};

let canvas: HTMLCanvasElement;
let renderer: PainterlyShaderScene | null = null;
let soundscape: MeadowSoundscape | null = null;
let environmentConfig = currentEnvironment();
let compiled = compileGraph(currentSceneGraph(), environmentConfig).compiled;
let soundConfig = environmentConfig.sound;
let soundStatus: MeadowSoundStatus = 'locked';
let debugView: TerrainDebugView = 'final';
let showcaseEffectsDebugView: ShowcaseEffectsDebugView | null = null;
let showcaseEffectsDebugViews: readonly ShowcaseEffectsDebugView[] = [];
let previewState: TerrainPreviewState = {
  layerId: null,
  windEnabled: false,
  viewFacingEnabled: true,
  normalDebugMode: 'off',
};
let referenceMode = false;
let autoFlyby = false;
let cameraStatusMessage = '';
let cameraStatusTimer: number | null = null;
let captureLabel = 'Capture PNG';
let videoLabel = 'Export video';
let diagnostics = emptyDiagnostics;
const initialProjectStatus = get(projectStatus);
let errorMessage = initialProjectStatus.message ?? '';
let copyNodesLabel = 'Copy Nodes';
let copyEnvironmentLabel = 'Copy Environment';
const appMode: AppMode = initialAppMode(window.location.search);
const shellOnly = new URLSearchParams(window.location.search).get('shell') === 'true';
let introVisible = appMode === 'public';
let sceneReady = shellOnly;
let tourActive = false;
let tourLoading = false;
let tourDefinition: IllustrationTourDefinition | null = null;
let tourChapterIndex = 0;
let tourScrollProgress = 0;
let tourSoundEnabled = false;
let tourCameraState = '';
let savedTourCamera: TerrainCameraState | null = null;
let applyingTourRendererState = false;
let profileStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
let profileResult: PainterlyShaderProfileSuite | null = null;
let soakStatus: 'idle' | 'running' | 'complete' | 'failed' = 'idle';
let soakResult: PainterlyShaderStutterSoak | null = null;
let soakCopyLabel = 'Copy soak JSON';
let worldEditorState = selectWorldEditorState(currentProject());
let cubeSelected = false;
let applyingProjectRendererState = false;
let placingSource: AssetPlacementSource | null = null;
let terrainBrush: TerrainBrush = { radius: 12, strength: 0.45, falloff: 1.4 };
let terrainSculptMode: TerrainSculptMode = 'raise';
let activeTerrainLayerId: TerrainLayerId | null = currentProject().terrain.surfaceLayers[0]?.id ?? null;
let terrainHoleOpen = true;
let terrainPaintShape: 'brush' | 'box' = 'brush';
let terrainPaintBox = { centerX: 0, centerZ: 0, width: 24, depth: 24 };
let projectFileStatus: 'ready' | 'modified' | 'saving' | 'exported' | 'saved' | 'opening' | 'opened' | 'error' = 'ready';
let projectFileMessage = 'Recovery-backed working copy';
let confirmedProjectFingerprint = fingerprintProject(currentProject());
let exportedProjectFingerprint: string | null = null;
let confirmedProjectStatus: 'ready' | 'saved' | 'opened' = 'ready';
let confirmedProjectMessage = projectFileMessage;
let supportLevel = authoringSupportLevel(window.innerWidth, window.innerHeight);
let pendingProjectReplacement: (() => void) | null = null;
let assetBrowserCollapsed = false;
let assetBrowserHeight = 232;
const groundInitialCube =
  initialProjectStatus.source === 'default' ||
  initialProjectStatus.defaultedLegacyDomains.includes('worldEditor');

$: selectedSceneObjectIds = $workspaceStore.selectedIds.filter(
  (id): id is SceneObjectId => id.startsWith('object:'),
);
$: activeSceneObjectId = selectedSceneObjectIds.at(-1) ?? null;
$: cubeSelected = activeSceneObjectId === BUILTIN_SCENE_OBJECT_IDS.editorCube;
$: placementLabel = placingSource
  ? placingSource.kind === 'model'
    ? $project.models.assets[placingSource.assetId]?.name ?? 'imported model'
    : BUILTIN_MESH_DESCRIPTORS[placingSource.builtin].name.toLocaleLowerCase()
  : '';
$: if (renderer && !tourActive) {
  synchronizeProjectRenderer(() =>
    renderer?.setSceneObjectSelection(
      selectedSceneObjectIds,
      rendererToolMode($workspaceStore.toolMode),
    ),
  );
}
$: if (renderer && !tourActive) {
  renderer.setTerrainAuthoringEnabled(
    ($workspaceStore.activeWorkspace === 'terrain' ||
      $workspaceStore.selectedIds.includes(TERRAIN_SELECTION_ID)) &&
      ['sculpt', 'paint', 'hole'].includes($workspaceStore.toolMode),
  );
}

function synchronizeProjectRenderer<Result>(operation: () => Result): Result {
  const previous = applyingProjectRendererState;
  applyingProjectRendererState = true;
  try {
    return operation();
  } finally {
    applyingProjectRendererState = previous;
  }
}

function validWorkspaceSelectionIds(scene: ProjectSceneV1): Set<WorkspaceSelectionId> {
  return new Set<WorkspaceSelectionId>(
    Object.values(scene.objects).map((object) => object.id),
  );
}

function rendererToolMode(
  mode: ViewportToolMode,
): 'select' | 'move' | 'rotate' | 'scale' {
  return mode === 'move' || mode === 'rotate' || mode === 'scale'
    ? mode
    : 'select';
}
$: entryPhase =
  appMode === 'dev'
    ? 'editor'
    : introVisible
      ? !sceneReady
        ? 'loading'
        : tourLoading
          ? 'starting-tour'
          : tourActive
            ? 'revealing-tour'
            : 'landing'
      : tourActive
        ? 'tour'
        : 'editor';
$: windAudioActive = windSoundMix(soundEnvironment(compiled)).active;
$: previewLayers = compiled.layers.map((layer) => ({
  id: layer.id,
  label: $graph.nodes.find((node) => node.id === layer.id)?.label ?? layer.id,
  kind: layer.kind,
}));
$: if (previewState.layerId && !compiled.layers.some((layer) => layer.id === previewState.layerId)) {
  previewState = { ...previewState, layerId: null };
  synchronizeProjectRenderer(() => renderer?.setPreviewState(previewState));
}

let rafHandle: number | null = null;
let debounceHandle: number | null = null;

function applyCompiled(): void {
  if (tourActive) return;
  synchronizeProjectRenderer(() =>
    renderer?.apply(compiled, debugView, referenceMode),
  );
  soundscape?.apply(soundConfig, soundEnvironment(compiled));
}

// Graph edits recompile immediately; live (uniform-only) changes apply on the
// next frame while rebuild-class changes coalesce behind a short debounce so
// slider drags cost one instance rebuild, not one per input event.
function handleGraphChange(changeClass: GraphChangeClass): void {
  if (changeClass === 'layout') return;
  compiled = compileGraph(currentSceneGraph(), environmentConfig).compiled;
  referenceMode = false;
  if (changeClass === 'live') {
    if (rafHandle !== null) return;
    rafHandle = requestAnimationFrame(() => {
      rafHandle = null;
      applyCompiled();
    });
  } else {
    if (debounceHandle !== null) window.clearTimeout(debounceHandle);
    debounceHandle = window.setTimeout(() => {
      debounceHandle = null;
      applyCompiled();
    }, 120);
  }
}

onMount(() => {
  let disposed = false;
  let readyPoll: number | null = null;
  const updateSupportLevel = (): void => {
    supportLevel = authoringSupportLevel(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', updateSupportLevel);
  // Babylon and the scene stack load behind the intro overlay so first paint
  // is not blocked by the WebGL/shader code.
  if (!shellOnly) void (async () => {
    try {
      const [
        { PainterlyShaderScene },
        {
          DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW,
          SHOWCASE_EFFECTS_DEBUG_VIEWS,
        },
      ] = await Promise.all([
        import('../generator/scene.js'),
        import('../generator/showcase-effects-pipeline.js'),
      ]);
      showcaseEffectsDebugViews = SHOWCASE_EFFECTS_DEBUG_VIEWS;
      showcaseEffectsDebugView ??= DEFAULT_SHOWCASE_EFFECTS_DEBUG_VIEW;
      // Guarantee one painted frame of the overlay before the long
      // constructor task blocks the main thread.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      if (disposed) return;
      renderer = synchronizeProjectRenderer(() => new PainterlyShaderScene(
        canvas,
        compiled,
        (message) => (errorMessage = message),
        {
          initialWorldEditorState: worldEditorState,
          onWorldEditorChange: (state) => {
            if (applyingTourRendererState || applyingProjectRendererState) return;
            commitWorldEditorState(state, {
              label: 'Transform scene object',
              coalesceKey: 'scene:world-editor:gizmo',
            });
          },
          groundInitialCube,
          onSceneObjectPick: (objectId, modifiers) => {
            if (applyingTourRendererState || applyingProjectRendererState) return;
            const intent = selectionIntentFromModifiers(modifiers);
            if (objectId) workspaceStore.select(objectId, intent);
            else if (intent === 'replace') workspaceStore.clearSelection();
          },
          initialProjectScene: currentProject().scene,
          initialProjectModels: currentProject().models,
          initialProjectMaterials: currentProject().materials,
          initialProjectTextures: currentProject().textures,
          initialProjectTerrain: currentProject().terrain,
          onTerrainBrushStroke: applyTerrainBrushStroke,
          onSceneObjectTransformsChange: (transforms) => {
            if (applyingTourRendererState || applyingProjectRendererState) return;
            mutateScene(
              'Transform scene object',
              (scene) => {
                for (const [id, transform] of Object.entries(transforms)) {
                  const object = scene.objects[id];
                  if (object) {
                    object.transform = structuredClone(transform);
                    if (object.source.kind === 'terrain') object.transform.rotation = [0, 0, 0];
                  }
                }
              },
              'scene:gizmo',
            );
          },
          onSceneObjectPlacement: (source, position) => {
            if (applyingTourRendererState || applyingProjectRendererState) return;
            if (source.kind === 'builtin' && source.builtin === 'editor-cube') return;
            addPlacedSceneObject(source as AssetPlacementSource, position);
            finishPlacement();
          },
          onAutoFlybyChange: (enabled) => (autoFlyby = enabled),
        },
      ));
      // Replay UI state the user may have changed while the chunk loaded;
      // renderer?.* calls during that window were silent no-ops.
      synchronizeProjectRenderer(() => renderer?.setPreviewState(previewState));
      synchronizeProjectRenderer(() => {
        renderer?.setProjectModels(currentProject().models);
        renderer?.setProjectMaterials(
          currentProject().materials,
          currentProject().textures,
        );
        renderer?.setProjectScene(currentProject().scene);
        renderer?.setProjectTerrain(currentProject().terrain);
        const initialCamera = currentProject().cameras.cameras[currentProject().cameras.activeCameraId];
        if (initialCamera) renderer?.restoreCameraState(initialCamera, 0);
        renderer?.setPlacementMode(placingSource);
        renderer?.setSceneObjectSelection(
          selectedSceneObjectIds,
          rendererToolMode($workspaceStore.toolMode),
        );
      });
      if (appMode === 'dev' && showcaseEffectsDebugView !== null)
        renderer.setShowcaseEffectsDebugView(showcaseEffectsDebugView);
      if (debugView !== 'final' || referenceMode)
        synchronizeProjectRenderer(() =>
          renderer?.apply(compiled, debugView, referenceMode),
        );
      readyPoll = window.setInterval(() => {
        if (renderer && renderer.getDiagnostics().ready) {
          sceneReady = true;
          if (readyPoll !== null) window.clearInterval(readyPoll);
          readyPoll = null;
        }
      }, 250);
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : String(error);
      sceneReady = true; // never softlock the intro; the error banner sits above it
    }
  })();
  soundscape = new MeadowSoundscape(
    (status) => (soundStatus = status),
    (message) => (errorMessage = message),
  );
  soundscape.apply(soundConfig, soundEnvironment(compiled));
  const unsubscribeGraph = onGraphChange(handleGraphChange);
  const unsubscribeEnvironment = onEnvironmentChange(() => {
    environmentConfig = currentEnvironment();
    soundConfig = environmentConfig.sound;
    compiled = compileGraph(currentSceneGraph(), environmentConfig).compiled;
    if (!tourActive) {
      synchronizeProjectRenderer(() => renderer?.applyEnvironment(compiled));
      soundscape?.apply(soundConfig, soundEnvironment(compiled));
    }
  });
  const unsubscribeProjectState = onProjectChange((change, project) => {
    if (projectFileStatus !== 'opening') {
      const fingerprint = fingerprintProject(project);
      if (fingerprint === confirmedProjectFingerprint) {
        projectFileStatus = confirmedProjectStatus;
        projectFileMessage = confirmedProjectMessage;
      } else if (fingerprint === exportedProjectFingerprint) {
        projectFileStatus = 'exported';
        projectFileMessage = 'Copy download started · confirmation pending';
      } else {
        projectFileStatus = 'modified';
        projectFileMessage = 'Changes are recovery-backed but not exported';
      }
    }
    if (projectChangeTouches(change, 'models') && !tourActive && renderer) {
      synchronizeProjectRenderer(() => {
        renderer?.setProjectModels(project.models);
        renderer?.setProjectScene(project.scene);
      });
    }
    if (
      projectChangeTouches(change, 'models') &&
      placingSource?.kind === 'model' &&
      !project.models.assets[placingSource.assetId]
    ) {
      cancelPlacement();
    }
    if (projectChangeTouches(change, 'terrain') && !tourActive && renderer) {
      synchronizeProjectRenderer(() => renderer?.setProjectTerrain(project.terrain));
      if (!activeTerrainLayerId || !project.terrain.surfaceLayers.some((layer) => layer.id === activeTerrainLayerId))
        activeTerrainLayerId = project.terrain.surfaceLayers[0]?.id ?? null;
    }
    if (projectChangeTouches(change, 'scene')) {
      worldEditorState = selectWorldEditorState(project);
      workspaceStore.pruneSelection(validWorkspaceSelectionIds(project.scene));
      if (!tourActive && renderer) {
        synchronizeProjectRenderer(() => {
          renderer?.setWorldEditorState(worldEditorState, cubeSelected);
          renderer?.setProjectScene(project.scene);
          const workspace = workspaceStore.current();
          renderer?.setSceneObjectSelection(
            workspace.selectedIds.filter(
              (id): id is SceneObjectId => id.startsWith('object:'),
            ),
            rendererToolMode(workspace.toolMode),
          );
        });
      }
    }
    if (
      (projectChangeTouches(change, 'materials') ||
        projectChangeTouches(change, 'textures')) &&
      !tourActive && renderer
    ) {
      synchronizeProjectRenderer(() =>
        renderer?.setProjectMaterials(project.materials, project.textures),
      );
    }
  });
  const unsubscribeProjectStatus = projectStatus.subscribe((status) => {
    if (status.message) errorMessage = status.message;
  });
  const editableTarget = (target: EventTarget | null): boolean =>
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable);
  const handleProjectHistoryKeydown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || editableTarget(event.target) || event.altKey) return;
    const cameraShortcutTarget = event.target instanceof HTMLCanvasElement ||
      (event.target instanceof HTMLElement && Boolean(event.target.closest('.outliner-tree')));
    const cameraShortcutKey = event.key.toLowerCase();
    if (
      cameraShortcutTarget &&
      !event.metaKey &&
      !event.ctrlKey &&
      cameraShortcutKey === 'f'
    ) {
      frameWorkspaceSelection();
      event.preventDefault();
      return;
    }
    if (
      event.target instanceof HTMLCanvasElement &&
      !event.metaKey &&
      !event.ctrlKey &&
      cameraShortcutKey === 'home'
    ) {
      frameAllSceneContent();
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape') {
      if (placingSource) cancelPlacement();
      else workspaceStore.cancelTool();
      return;
    }
    const modifier = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (!modifier && (key === 'w' || key === 'e' || key === 'r')) {
      const activeId = workspaceStore.current().selectedIds.at(-1);
      const activeObject = activeId?.startsWith('object:')
        ? currentProject().scene.objects[activeId]
        : null;
      if (activeObject) {
        chooseTransformTool(
          key === 'w' ? 'move' : key === 'e' ? 'rotate' : 'scale',
        );
        event.preventDefault();
      }
      return;
    }
    if (!modifier && (key === 'delete' || key === 'backspace')) {
      if (!selectedWorkspaceSceneIds().length) return;
      deleteSelectedSceneObjects();
      event.preventDefault();
      return;
    }
    if (!modifier) return;
    if (key === 'd') {
      if (!selectedWorkspaceSceneIds().length) return;
      duplicateSelectedSceneObjects();
      event.preventDefault();
      return;
    }
    if (key === 'g') {
      if (!selectedWorkspaceSceneIds().length) return;
      groupSelectedSceneObjects();
      event.preventDefault();
      return;
    }
    const redo =
      (key === 'z' && event.shiftKey) ||
      (key === 'y' && event.ctrlKey && !event.metaKey);
    if (key !== 'z' && !redo) return;
    const changed = redo ? redoProject() : undoProject();
    if (changed) event.preventDefault();
  };
  const flushRecovery = (): void => {
    void flushProjectRecovery();
  };
  window.addEventListener('keydown', handleProjectHistoryKeydown);
  window.addEventListener('beforeunload', flushRecovery);
  const activateSound = (event: Event): void => {
    // pointerdown/keydown reaches window before a tour button's click handler
    // can set tourLoading. Never interpret that initiating gesture as a request
    // to begin the ordinary editor ambience.
    const startsTour = event.composedPath().some(
      (target) =>
        target instanceof HTMLElement &&
        target.hasAttribute('data-start-tour'),
    );
    if (
      !startsTour &&
      soundConfig.enabled &&
      !tourLoading &&
      (!tourActive || tourSoundEnabled)
    ) {
      void soundscape?.activate();
    }
  };
  window.addEventListener('pointerdown', activateSound, { once: true });
  window.addEventListener('keydown', activateSound, { once: true });
  let idlePending = false;
  let idleId: number | null = null;
  let idleUsesCallback = false;
  const refreshDiagnostics = (): void => {
    if (idlePending || profileStatus === 'running' || captureLabel === 'Capturing…') return;
    idlePending = true;
    const update = (): void => {
      idlePending = false;
      idleId = null;
      if (renderer) diagnostics = renderer.getDiagnostics();
    };
    if (typeof window.requestIdleCallback === 'function') {
      idleUsesCallback = true;
      idleId = window.requestIdleCallback(update, { timeout: 500 });
    } else {
      idleUsesCallback = false;
      idleId = window.setTimeout(update, 0);
    }
  };
  refreshDiagnostics();
  const interval = window.setInterval(refreshDiagnostics, 1000);
  return () => {
    disposed = true;
    if (readyPoll !== null) window.clearInterval(readyPoll);
    unsubscribeGraph();
    unsubscribeEnvironment();
    unsubscribeProjectState();
    unsubscribeProjectStatus();
    if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    if (debounceHandle !== null) window.clearTimeout(debounceHandle);
    if (cameraStatusTimer !== null) window.clearTimeout(cameraStatusTimer);
    window.removeEventListener('pointerdown', activateSound);
    window.removeEventListener('keydown', activateSound);
    window.removeEventListener('keydown', handleProjectHistoryKeydown);
    window.removeEventListener('beforeunload', flushRecovery);
    window.removeEventListener('resize', updateSupportLevel);
    flushRecovery();
    window.clearInterval(interval);
    if (idleId !== null) {
      if (idleUsesCallback) window.cancelIdleCallback(idleId);
      else window.clearTimeout(idleId);
    }
    renderer?.dispose();
    renderer = null;
    void soundscape?.dispose();
    soundscape = null;
  };
});

function soundEnvironment(value: CompiledMeadow): MeadowEnvironmentState {
  const bladeCover = value.layers.some((layer) => layer.kind === 'blades' && layer.enabled);
  const broadleafLayers = value.layers.filter(
    (layer): layer is Extract<(typeof value.layers)[number], { kind: 'foliage' }> =>
      layer.kind === 'foliage' && layer.enabled && layer.model.model === 'broadleaf',
  );
  let leafWindInfluence = 0;
  for (const layer of broadleafLayers)
    leafWindInfluence = Math.max(leafWindInfluence, layer.params.windInfluence);
  return {
    windTiltDegrees: value.wind.tiltDegrees,
    windSpeed: value.wind.speed,
    bladeCover: value.stages.bladeCover && bladeCover,
    leafCover: value.stages.leafCover && broadleafLayers.length > 0,
    leafWindInfluence,
  };
}

function applySound(next: MeadowSoundConfigV2): void {
  setEnvironmentSound(next);
}

function previewMeadowSound(sound: MeadowSoundId): void {
  void soundscape?.auditionSound(sound);
}

function applyTourCheckpoint(index: number, force = false): void {
  if (!renderer || !tourDefinition) return;
  const next = Math.max(0, Math.min(tourDefinition.chapters.length - 1, index));
  const chapter = tourDefinition.chapters[next];
  if (!chapter) return;
  if (!force && next === tourChapterIndex) return;
  tourChapterIndex = next;
  renderer.applyTourChapter(chapter.config, chapter.presentation);
  renderer.setTourCameraLocked(chapter.id === 'credits');
  const ambienceIndex = tourDefinition.chapters.findIndex(
    (candidate) => candidate.id === 'ambience',
  );
  tourSoundEnabled = ambienceIndex >= 0 && next >= ambienceIndex;
  const tourSound = {
    ...structuredClone(tourDefinition.environment.sound),
    enabled: tourDefinition.environment.sound.enabled && tourSoundEnabled,
  };
  soundscape?.apply(tourSound, soundEnvironment(chapter.config), !tourSoundEnabled);
  if (tourSoundEnabled) void soundscape?.activate();
}

function applyTourProgress(state: TourScrollState): void {
  if (!renderer || !tourDefinition) return;
  tourScrollProgress = state.progress;
  applyTourCheckpoint(state.activeIndex);
  const from = tourDefinition.chapters[state.fromIndex];
  const to = tourDefinition.chapters[state.toIndex];
  if (from && to) {
    renderer.scrubCamera(from.camera, to.camera, state.cameraProgress);
    const camera = renderer.captureCameraState();
    tourCameraState = [
      camera.alpha,
      camera.beta,
      camera.radius,
      ...camera.target,
    ].map((value) => value.toFixed(3)).join(',');
  }
}

function restoreEditorRendererState(): void {
  if (!renderer) return;
  renderer.cancelCameraTransition();
  renderer.finishTour();
  applyingTourRendererState = true;
  try {
    renderer.setPreviewState(previewState);
    renderer.setWorldEditorState(worldEditorState, cubeSelected);
    renderer.setProjectModels(currentProject().models);
    renderer.setProjectScene(currentProject().scene);
    renderer.setProjectTerrain(currentProject().terrain);
    renderer.setSceneObjectSelection(
      selectedSceneObjectIds,
      rendererToolMode($workspaceStore.toolMode),
    );
    renderer.apply(compiled, debugView, referenceMode);
  } finally {
    applyingTourRendererState = false;
  }
  tourSoundEnabled = false;
  soundscape?.apply(soundConfig, soundEnvironment(compiled));
  if (savedTourCamera) renderer.restoreCameraState(savedTourCamera, 0);
  savedTourCamera = null;
}

async function startTour(): Promise<string | null> {
  if (tourActive) return null;
  if (tourLoading) return 'The tour is already starting.';
  if (!renderer) return errorMessage || 'The scene is not ready yet.';
  tourLoading = true;
  soundscape?.apply(
    { ...structuredClone(soundConfig), enabled: false },
    soundEnvironment(compiled),
    true,
  );
  // Construct/resume the browser audio graph inside the click gesture, but
  // keep its master mix at zero until applyTourCheckpoint reaches ambience.
  void soundscape?.prime();
  try {
    tourDefinition ??= await createIllustrationTour();
    savedTourCamera = renderer.captureCameraState();
    if (autoFlyby) renderer.setAutoFlyby(false);
    autoFlyby = false;
    tourChapterIndex = 0;
    tourScrollProgress = 0;
    tourSoundEnabled = false;
    applyingTourRendererState = true;
    renderer.setWorldEditorState(createDefaultWorldEditorState(), false);
    const finalChapter = tourDefinition.chapters.at(-1);
    if (!finalChapter) throw new Error('The tour has no chapters.');
    await renderer.prepareTour(finalChapter.config);
    finalChapter.camera = renderer.frameCameraStateToFieldBottom(
      finalChapter.camera,
    );
    tourActive = true;
    const first = tourDefinition.chapters[0]!;
    applyTourCheckpoint(0, true);
    renderer.restoreCameraState(first.camera, 0);
    // Keep the public shell opaque until Babylon has had a chance to paint the
    // first authored tour checkpoint behind it.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    applyingTourRendererState = false;
    return null;
  } catch (error) {
    applyingTourRendererState = false;
    tourActive = false;
    restoreEditorRendererState();
    const message = error instanceof Error ? error.message : String(error);
    errorMessage = message;
    return message;
  } finally {
    tourLoading = false;
  }
}

async function startTourFromEntry(): Promise<void> {
  const error = await startTour();
  if (!error) introVisible = false;
}

function exitTour(): void {
  if (!tourActive || !renderer) return;
  tourActive = false;
  restoreEditorRendererState();
}

function chooseDebugView(event: Event): void {
  debugView = (event.currentTarget as HTMLSelectElement).value as TerrainDebugView;
  referenceMode = false;
  synchronizeProjectRenderer(() => renderer?.apply(compiled, debugView, false));
}

function chooseShowcaseEffectsDebugView(event: Event): void {
  if (appMode !== 'dev') return;
  showcaseEffectsDebugView = (event.currentTarget as HTMLSelectElement)
    .value as ShowcaseEffectsDebugView;
  renderer?.setShowcaseEffectsDebugView(showcaseEffectsDebugView);
}

function choosePreviewLayer(event: Event): void {
  const layerId = (event.currentTarget as HTMLSelectElement).value || null;
  previewState = { ...previewState, layerId };
  synchronizeProjectRenderer(() => renderer?.setPreviewState(previewState));
}

function togglePreviewMotion(kind: 'wind' | 'viewFacing', enabled: boolean): void {
  previewState = {
    ...previewState,
    [kind === 'wind' ? 'windEnabled' : 'viewFacingEnabled']: enabled,
  };
  synchronizeProjectRenderer(() => renderer?.setPreviewState(previewState));
}

function setPreviewNormalDebug(mode: TerrainPreviewState['normalDebugMode']): void {
  previewState = {
    ...previewState,
    normalDebugMode: mode,
    windEnabled: mode === 'off' ? previewState.windEnabled : false,
    // A view-facing ribbon aims its surface normal at the camera. In screen
    // space that 3D arrow collapses or projects radially along the blade,
    // which is a poor default for inspecting normal direction. Start normal
    // diagnostics from the authored ribbon; the checkbox remains available
    // when intentionally testing view-facing deformation.
    viewFacingEnabled: mode === 'off' ? previewState.viewFacingEnabled : false,
  };
  synchronizeProjectRenderer(() => renderer?.setPreviewState(previewState));
}

interface WorldEditorCommitOptions {
  label: string;
  coalesceKey?: string;
  recordHistory?: boolean;
}

function commitWorldEditorState(
  next: WorldEditorState,
  options: WorldEditorCommitOptions,
): void {
  const normalized = normalizeWorldEditorState(next);
  if (!normalized) return;
  mutateProjectSlice(
    {
      label: options.label,
      change: projectChange('scene'),
      select: (project) => project.scene,
      replace: (project, scene) => {
        project.scene = scene;
      },
      mutate: (scene) => {
        applyWorldEditorStateToScene(scene, normalized);
      },
      ...(options.coalesceKey === undefined
        ? {}
        : { coalesceKey: options.coalesceKey }),
    },
    options.recordHistory ?? true,
  );
}

function chooseTransformTool(tool: 'select' | 'move' | 'rotate' | 'scale'): void {
  workspaceStore.setToolMode(tool);
  if (tool === 'select') return;
  mutateProjectSlice(
    {
      label: 'Choose transform tool',
      change: projectChange('scene'),
      select: (value) => value.scene,
      replace: (value, scene) => {
        value.scene = scene;
      },
      mutate: (scene) => {
        scene.transformTool = tool;
      },
    },
    false,
  );
}

function mutateTerrain(
  label: string,
  mutate: (terrain: ProjectTerrainV1) => void,
  coalesceKey?: string,
): void {
  mutateProjectSlice({
    label,
    change: projectChange('terrain'),
    select: (value) => value.terrain,
    replace: (value, terrain) => { value.terrain = terrain; },
    mutate,
    ...(coalesceKey ? { coalesceKey } : {}),
  });
}

function chooseTerrainTool(tool: 'sculpt' | 'paint' | 'hole', mode?: TerrainSculptMode): void {
  if (!currentProject().scene.objects[TERRAIN_SELECTION_ID]) return;
  if (mode) terrainSculptMode = mode;
  workspaceStore.select(TERRAIN_SELECTION_ID);
  workspaceStore.setToolMode(tool);
}

function applyTerrainBrushStroke(worldX: number, worldZ: number, continued: boolean): void {
  const tool = workspaceStore.current().toolMode;
  if (tool !== 'sculpt' && tool !== 'paint' && tool !== 'hole') return;
  mutateTerrain(
    tool === 'sculpt' ? `Sculpt terrain (${terrainSculptMode})` : tool === 'paint' ? 'Paint terrain surface' : terrainHoleOpen ? 'Cut terrain hole' : 'Fill terrain hole',
    (terrain) => {
      if (tool === 'sculpt') sculptTerrain(terrain, worldX, worldZ, terrainBrush, terrainSculptMode);
      else if (tool === 'paint' && activeTerrainLayerId)
        paintTerrainLayer(terrain, activeTerrainLayerId, worldX, worldZ, terrainBrush);
      else if (tool === 'hole') paintTerrainHole(terrain, worldX, worldZ, terrainBrush.radius, terrainHoleOpen);
    },
    `terrain:brush:${tool}:${continued ? 'drag' : 'stroke'}`,
  );
}

function updateTerrainLayer(
  id: TerrainLayerId,
  update: Partial<ProjectTerrainV1['surfaceLayers'][number]>,
): void {
  mutateTerrain('Edit terrain surface layer', (terrain) => {
    const layer = terrain.surfaceLayers.find((candidate) => candidate.id === id);
    if (!layer) return;
    if (update.name?.trim()) layer.name = update.name.trim();
    if (update.color) layer.color = update.color;
    if (update.textureId !== undefined) layer.textureId = update.textureId;
    if (update.tileSize !== undefined && Number.isFinite(update.tileSize)) layer.tileSize = Math.max(0.1, update.tileSize);
    if (update.purpose === 'surface' || update.purpose === 'grass' || update.purpose === 'shrubs') layer.purpose = update.purpose;
  }, `terrain:layer:${id}`);
}

function createTerrainSurfaceLayer(): void {
  mutateTerrain('Create terrain paint', (terrain) => {
    activeTerrainLayerId = addTerrainLayer(terrain, `Paint ${terrain.surfaceLayers.length + 1}`);
  });
}

function applyTerrainPaintBox(): void {
  if (!activeTerrainLayerId) return;
  mutateTerrain('Paint terrain box region', (terrain) => {
    paintTerrainLayerBox(
      terrain,
      activeTerrainLayerId!,
      terrainPaintBox.centerX,
      terrainPaintBox.centerZ,
      terrainPaintBox.width,
      terrainPaintBox.depth,
      terrainBrush.strength,
    );
  });
}

function placeTerrain(): void {
  let nextSelection: SceneObjectId[] = [];
  mutateScene('Place terrain', (scene) => {
    nextSelection = createTerrainSceneObject(scene).selectedIds;
  });
  if (nextSelection.length) workspaceStore.selectMany(nextSelection);
  workspaceStore.setActiveWorkspace('terrain');
  workspaceStore.setToolMode('move');
}

function createWater(): void {
  mutateTerrain('Create water body', (terrain) => addWaterBody(terrain));
}

function updateWater(
  id: WaterBodyId,
  update: Partial<ProjectTerrainV1['waterBodies'][number]>,
): void {
  mutateTerrain('Edit water body', (terrain) => {
    const water = terrain.waterBodies.find((candidate) => candidate.id === id);
    if (!water) return;
    if (update.name?.trim()) water.name = update.name.trim();
    if (update.color) water.color = update.color;
    if (update.height !== undefined && Number.isFinite(update.height)) water.height = update.height;
    if (update.opacity !== undefined && Number.isFinite(update.opacity)) water.opacity = Math.max(0, Math.min(1, update.opacity));
    if (update.position?.every(Number.isFinite)) water.position = [...update.position];
    if (update.size?.every((value) => Number.isFinite(value) && value > 0)) water.size = [...update.size];
  }, `terrain:water:${id}`);
}

function deleteWater(id: WaterBodyId): void {
  mutateTerrain('Delete water body', (terrain) => {
    terrain.waterBodies = terrain.waterBodies.filter((water) => water.id !== id);
  });
}

function updateTerrainLod(update: Partial<ProjectTerrainV1['lod']>): void {
  mutateTerrain('Edit terrain LOD', (terrain) => {
    if (update.levels !== undefined && Number.isFinite(update.levels)) terrain.lod.levels = Math.max(1, Math.min(5, Math.round(update.levels)));
    if (update.distanceScale !== undefined && Number.isFinite(update.distanceScale)) terrain.lod.distanceScale = Math.max(0.25, Math.min(8, update.distanceScale));
  });
}

function reprojectScatterToTerrain(): void {
  synchronizeProjectRenderer(() => renderer?.reprojectScatterToTerrain());
}

function selectWorkspaceItem(
  id: WorkspaceSelectionId,
  event: Pick<MouseEvent, 'shiftKey' | 'ctrlKey' | 'metaKey'>,
): void {
  workspaceStore.select(id, selectionIntentFromModifiers(event));
}

function mutateScene(
  label: string,
  mutate: (scene: ProjectSceneV1) => void,
  coalesceKey?: string,
): void {
  mutateProjectSlice({
    label,
    change: projectChange('scene'),
    select: (value) => value.scene,
    replace: (value, scene) => {
      value.scene = scene;
    },
    mutate,
    ...(coalesceKey ? { coalesceKey } : {}),
  });
}

function setSceneObjectVisibility(
  ids: readonly SceneObjectId[],
  visible: boolean,
): void {
  mutateScene(
    `${visible ? 'Show' : 'Hide'} scene object${ids.length === 1 ? '' : 's'}`,
    (scene) => {
      for (const id of ids) {
        if (scene.objects[id]) scene.objects[id]!.visible = visible;
      }
    },
  );
}

function renameSceneObject(id: SceneObjectId, name: string): void {
  const normalizedName = name.trim();
  if (!normalizedName) return;
  mutateScene('Rename scene object', (scene) => {
    if (scene.objects[id]) scene.objects[id]!.name = normalizedName;
  });
}

function setSceneObjectTransform(
  ids: readonly SceneObjectId[],
  property: keyof ProjectTransformV1,
  axis: number,
  value: number,
): void {
  if (axis < 0 || axis > 2 || !Number.isFinite(value)) return;
  const transformAxis = axis as 0 | 1 | 2;
  mutateScene(
    `Set object ${property}`,
    (scene) => {
      for (const id of topLevelSceneSelection(scene, ids)) {
        const object = scene.objects[id];
        if (!object) continue;
        const nextValue = property === 'scale'
          ? Math.max(0.01, Math.min(128, value))
          : value;
        const previous = object.transform[property][transformAxis];
        const descendants = object.source.kind === 'group'
          ? sceneDescendantIds(scene, id)
          : [];
        if (property === 'position') {
          const delta = nextValue - previous;
          object.transform.position[transformAxis] = nextValue;
          for (const descendantId of descendants)
            scene.objects[descendantId]!.transform.position[transformAxis] += delta;
        } else if (property === 'rotation') {
          const delta = nextValue - previous;
          object.transform.rotation[transformAxis] = nextValue;
          const pivot = object.transform.position;
          const cosine = Math.cos(delta);
          const sine = Math.sin(delta);
          for (const descendantId of descendants) {
            const transform = scene.objects[descendantId]!.transform;
            transform.rotation[transformAxis] += delta;
            const first: 0 | 1 = transformAxis === 0 ? 1 : 0;
            const second: 1 | 2 = transformAxis === 2 ? 1 : 2;
            const a = transform.position[first] - pivot[first];
            const b = transform.position[second] - pivot[second];
            transform.position[first] = pivot[first] + a * cosine - b * sine;
            transform.position[second] = pivot[second] + a * sine + b * cosine;
          }
        } else {
          const ratio = nextValue / Math.max(0.0001, previous);
          object.transform.scale[transformAxis] = nextValue;
          for (const descendantId of descendants) {
            const transform = scene.objects[descendantId]!.transform;
            transform.scale[transformAxis] = Math.max(
              0.01,
              transform.scale[transformAxis] * ratio,
            );
            transform.position[transformAxis] = object.transform.position[transformAxis] +
              (transform.position[transformAxis] - object.transform.position[transformAxis]) * ratio;
          }
        }
      }
    },
    `scene:inspector:${property}:${axis}:${ids.join(',')}`,
  );
}

function selectedWorkspaceSceneIds(): SceneObjectId[] {
  return workspaceStore.current().selectedIds.filter(
    (id): id is SceneObjectId => id.startsWith('object:'),
  );
}

function showCameraStatus(message: string): void {
  cameraStatusMessage = message;
  if (cameraStatusTimer !== null) window.clearTimeout(cameraStatusTimer);
  cameraStatusTimer = window.setTimeout(() => {
    cameraStatusMessage = '';
    cameraStatusTimer = null;
  }, 2400);
}

function frameWorkspaceSelection(): void {
  if (!renderer) {
    showCameraStatus('The scene is still loading.');
    return;
  }
  const selection = workspaceStore.current().selectedIds;
  const objectIds = selection.filter(
    (id): id is SceneObjectId => id.startsWith('object:'),
  );
  const includeTerrain = selection.includes(TERRAIN_SELECTION_ID);
  const includesTerrainObject = objectIds.some(
    (id) => currentProject().scene.objects[id]?.source.kind === 'terrain',
  );
  const result = renderer.frameSceneObjects(objectIds, includeTerrain);
  if (!result.framed) showCameraStatus(result.reason ?? 'Nothing visible to frame.');
  else if ((includeTerrain || includesTerrainObject) && result.objectCount === 0)
    showCameraStatus('Framed terrain.');
  else showCameraStatus(`Framed ${result.objectCount} ${result.objectCount === 1 ? 'object' : 'objects'}.`);
}

function frameAllSceneContent(): void {
  if (!renderer) {
    showCameraStatus('The scene is still loading.');
    return;
  }
  const result = renderer.frameAllSceneContent();
  showCameraStatus(
    result.framed
      ? 'Framed all visible scene content.'
      : result.reason ?? 'Nothing visible to frame.',
  );
}

function frameOutlinerTarget(target: WorkspaceSelectionId | null): void {
  if (target === null) {
    frameWorkspaceSelection();
    return;
  }
  if (!renderer) {
    showCameraStatus('The scene is still loading.');
    return;
  }
  const isTerrain = target === TERRAIN_SELECTION_ID ||
    currentProject().scene.objects[target]?.source.kind === 'terrain';
  const result = target === TERRAIN_SELECTION_ID
    ? renderer.frameSceneObjects([], true)
    : renderer.frameSceneObjects([target], false);
  showCameraStatus(
    result.framed
      ? isTerrain
        ? 'Framed terrain.'
        : 'Framed object.'
      : result.reason ?? 'Nothing visible to frame.',
  );
}

function duplicateSelectedSceneObjects(): void {
  const ids = selectedWorkspaceSceneIds();
  let nextSelection: SceneObjectId[] = [];
  mutateScene('Duplicate scene objects', (scene) => {
    nextSelection = duplicateSceneObjects(scene, ids).selectedIds;
  });
  if (nextSelection.length) workspaceStore.selectMany(nextSelection);
}

function deleteSelectedSceneObjects(): void {
  const ids = selectedWorkspaceSceneIds();
  if (!ids.length) return;
  mutateScene('Delete scene objects', (scene) => {
    deleteSceneObjects(scene, ids);
  });
  workspaceStore.clearSelection();
}

function groupSelectedSceneObjects(): void {
  const ids = selectedWorkspaceSceneIds();
  let nextSelection: SceneObjectId[] = [];
  mutateScene('Group scene objects', (scene) => {
    nextSelection = groupSceneObjects(scene, ids).selectedIds;
  });
  if (nextSelection.length) workspaceStore.selectMany(nextSelection);
}

function ungroupSelectedSceneObject(): void {
  const groupId = selectedWorkspaceSceneIds().at(-1);
  if (!groupId) return;
  let nextSelection: SceneObjectId[] = [];
  mutateScene('Ungroup scene object', (scene) => {
    nextSelection = ungroupSceneObject(scene, groupId).selectedIds;
  });
  if (nextSelection.length) workspaceStore.selectMany(nextSelection);
}

function moveSelectedSceneObject(direction: -1 | 1): void {
  const ids = selectedWorkspaceSceneIds();
  mutateScene('Reorder scene object', (scene) => {
    moveSceneObjects(scene, ids, direction);
  });
}

function reparentSelectedSceneObjects(parentId: SceneObjectId | null): void {
  const ids = selectedWorkspaceSceneIds();
  mutateScene('Reparent scene objects', (scene) => {
    reparentSceneObjects(scene, ids, parentId);
  });
}

function addReflectionProbe(shape: 'sphere' | 'planar'): void {
  let nextSelection: SceneObjectId[] = [];
  const source: ProjectReflectionProbeSourceV1 = shape === 'sphere'
    ? {
        kind: 'reflection-probe',
        shape: 'sphere',
        radius: DEFAULT_SPHERE_REFLECTION_PROBE_RADIUS,
        resolution: 256,
        priority: 0,
      }
    : {
        kind: 'reflection-probe',
        shape: 'planar',
        size: [8, 8],
        resolutionScale: 0.5,
        priority: 0,
      };
  mutateScene(`Add ${shape === 'sphere' ? 'sphere reflection probe' : 'planar reflection'}`, (scene) => {
    nextSelection = createReflectionProbeSceneObject(
      scene,
      source,
      shape === 'sphere' ? 'Reflection Probe' : 'Planar Reflection',
      shape === 'sphere' ? [0, 0, 0] : [0, 4, 0],
    ).selectedIds;
  });
  if (nextSelection.length) {
    workspaceStore.selectMany(nextSelection);
    workspaceStore.setToolMode('move');
  }
}

function updateReflectionProbe(
  id: SceneObjectId,
  source: ProjectReflectionProbeSourceV1,
): void {
  mutateScene('Edit reflection source', (scene) => {
    updateReflectionProbeSceneObject(scene, id, source);
  }, `scene:reflection-source:${id}`);
}

function assignObjectReflectionSource(
  objectId: SceneObjectId,
  reflectionSourceId: SceneObjectId | null,
): void {
  mutateScene('Assign reflection source', (scene) => {
    const object = scene.objects[objectId];
    if (!object || (object.source.kind !== 'builtin' && object.source.kind !== 'model')) return;
    if (reflectionSourceId !== null) {
      const source = scene.objects[reflectionSourceId];
      if (!source || source.source.kind !== 'reflection-probe') return;
    }
    object.reflectionSourceId = reflectionSourceId;
  });
}

function refreshReflectionProbe(id: SceneObjectId): void {
  renderer?.refreshReflectionSource(id);
}

function addPlacedSceneObject(
  source: AssetPlacementSource,
  position: ProjectTransformV1['position'] = [0, 0, 0],
): void {
  let nextSelection: SceneObjectId[] = [];
  mutateScene('Place scene object', (scene) => {
    if (source.kind === 'model') {
      const asset = currentProject().models.assets[source.assetId];
      if (!asset) return;
      nextSelection = createModelSceneObject(
        scene,
        asset.id,
        asset.name,
        position,
        undefined,
        asset.materialSlots,
      ).selectedIds;
    } else {
      nextSelection = createBuiltinMeshSceneObject(
        scene,
        source.builtin,
        BUILTIN_MESH_DESCRIPTORS[source.builtin].name,
        position,
      ).selectedIds;
    }
  });
  if (nextSelection.length) workspaceStore.selectMany(nextSelection);
}

function beginModelPlacement(assetId: ModelAssetId): void {
  if (!currentProject().models.assets[assetId]) return;
  beginSourcePlacement({ kind: 'model', assetId });
}

function quickAddModel(assetId: ModelAssetId): void {
  if (!currentProject().models.assets[assetId]) return;
  if (placingSource) cancelPlacement();
  addPlacedSceneObject({ kind: 'model', assetId });
  workspaceStore.setBrowserScope('scene');
  workspaceStore.setToolMode('move');
}

function beginBuiltinMeshPlacement(builtin: BuiltinPrimitiveMeshKind): void {
  beginSourcePlacement({ kind: 'builtin', builtin });
}

function quickAddBuiltinMesh(builtin: BuiltinPrimitiveMeshKind): void {
  if (placingSource) cancelPlacement();
  addPlacedSceneObject({ kind: 'builtin', builtin });
  workspaceStore.setBrowserScope('scene');
  workspaceStore.setToolMode('move');
}

function handleProjectAssetDrop(
  payload: ProjectAssetDragPayload,
  clientX: number,
  clientY: number,
): string {
  if (!renderer) return 'The scene is still loading. Try the drop again in a moment.';
  if (payload.kind === 'material') {
    const material = currentProject().materials.assets[payload.assetId];
    if (!material) return 'That material is no longer available.';
    const target = renderer.pickSceneObjectMaterialTargetAtCanvasPoint(clientX, clientY);
    if (!target) return 'Drop the material directly on a mesh.';
    assignObjectMaterial(target.objectId, target.slot, payload.assetId);
    workspaceStore.select(target.objectId, 'replace');
    return `${material.name} applied.`;
  }
  if (payload.kind !== 'model' && payload.kind !== 'builtin')
    return 'This asset cannot be placed in the scene.';
  const position = renderer.pickTerrainPositionAtCanvasPoint(clientX, clientY);
  if (!position) return 'Drop the mesh over the terrain.';
  if (placingSource) cancelPlacement();
  if (payload.kind === 'model') {
    const asset = currentProject().models.assets[payload.assetId];
    if (!asset) return 'That model is no longer available.';
    addPlacedSceneObject({ kind: 'model', assetId: payload.assetId }, position);
    workspaceStore.setBrowserScope('scene');
    workspaceStore.setToolMode('move');
    return `${asset.name} placed.`;
  }
  addPlacedSceneObject({ kind: 'builtin', builtin: payload.builtin }, position);
  workspaceStore.setBrowserScope('scene');
  workspaceStore.setToolMode('move');
  return `${BUILTIN_MESH_DESCRIPTORS[payload.builtin].name} placed.`;
}

function beginSourcePlacement(source: AssetPlacementSource): void {
  placingSource = structuredClone(source);
  workspaceStore.setToolMode('place');
  renderer?.setPlacementMode(source);
}

function finishPlacement(): void {
  placingSource = null;
  renderer?.setPlacementMode(null);
  workspaceStore.setToolMode('move');
}

function cancelPlacement(): void {
  placingSource = null;
  renderer?.setPlacementMode(null);
  workspaceStore.cancelTool();
}

async function importAssets(
  files: readonly File[],
  folderId: AssetFolderId | null = null,
): Promise<void> {
  const knownAssets = Object.values(currentProject().models.assets);
  const names = knownAssets.map((candidate) => candidate.name);
  const knownTextures = Object.values(currentProject().textures.assets);
  const textureNames = knownTextures.map((candidate) => candidate.name);
  const importedModels = [] as Awaited<ReturnType<typeof createModelAssetFromFileInWorker>>[];
  const importedTextures = [] as Awaited<ReturnType<typeof createTextureAssetFromFileInWorker>>[];
  const issues: string[] = [];
  for (const file of files) {
    try {
      if (/\.glb$/i.test(file.name) || file.type === 'model/gltf-binary') {
        const asset = await createModelAssetFromFileInWorker(file, names);
        if (knownAssets.some((candidate) =>
          candidate.byteLength === asset.byteLength &&
          candidate.contentBase64 === asset.contentBase64
        )) {
          issues.push(`${file.name}: already exists in this project`);
          continue;
        }
        knownAssets.push(asset);
        names.push(asset.name);
        importedModels.push(asset);
      } else if (/^image\/(png|jpeg|webp)$/.test(file.type)) {
        const asset = await createTextureAssetFromFileInWorker(file, textureNames);
        if (knownTextures.some((candidate) =>
          candidate.byteLength === asset.byteLength &&
          candidate.contentBase64 === asset.contentBase64
        )) {
          issues.push(`${file.name}: already exists in this project`);
          continue;
        }
        knownTextures.push(asset);
        textureNames.push(asset.name);
        importedTextures.push(asset);
      } else {
        issues.push(`${file.name}: choose a GLB, PNG, JPEG, or WebP file`);
      }
    } catch (error) {
      issues.push(`${file.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const importedCount = importedModels.length + importedTextures.length;
  if (importedCount) {
    mutateProjectSlice({
      label: `Import ${importedCount} ${importedCount === 1 ? 'asset' : 'assets'}`,
      change: projectChange(['models', 'textures', 'assetLibrary']),
      select: (project) => ({
        models: project.models,
        textures: project.textures,
        assetLibrary: project.assetLibrary,
      }),
      replace: (project, slice) => {
        project.models = slice.models;
        project.textures = slice.textures;
        project.assetLibrary = slice.assetLibrary;
      },
      mutate: (slice) => {
        const targetFolder = folderId && slice.assetLibrary.folders[folderId]
          ? folderId
          : null;
        for (const asset of importedModels) {
          slice.models.assets[asset.id] = structuredClone(asset);
          if (targetFolder) slice.assetLibrary.assetFolders[asset.id] = targetFolder;
        }
        for (const asset of importedTextures) {
          slice.textures.assets[asset.id] = structuredClone(asset);
          if (targetFolder) slice.assetLibrary.assetFolders[asset.id] = targetFolder;
        }
      },
    });
    if (importedModels.length === 1 && importedTextures.length === 0)
      beginModelPlacement(importedModels[0]!.id);
  }
  errorMessage = issues.join(' · ');
}

function deleteModelAsset(assetId: ModelAssetId): void {
  if (modelReferences(currentProject(), assetId).length > 0) return;
  mutateProjectSlice({
    label: 'Delete model asset',
    change: projectChange(['models', 'assetLibrary']),
    select: (document) => ({ models: document.models, assetLibrary: document.assetLibrary }),
    replace: (document, slice) => {
      document.models = slice.models;
      document.assetLibrary = slice.assetLibrary;
    },
    mutate: (slice) => {
      delete slice.models.assets[assetId];
      delete slice.assetLibrary.assetFolders[assetId];
    },
  });
}

function renameModelAsset(assetId: ModelAssetId, name: string): void {
  const trimmed = name.trim();
  if (!trimmed || !currentProject().models.assets[assetId]) return;
  mutateProjectSlice({
    label: 'Rename model asset',
    change: projectChange('models'),
    select: (document) => document.models,
    replace: (document, models) => { document.models = models; },
    mutate: (models) => { models.assets[assetId]!.name = trimmed; },
  });
}

function renameTextureAsset(assetId: TextureAssetId, name: string): void {
  const trimmed = name.trim();
  if (!trimmed || !currentProject().textures.assets[assetId]) return;
  mutateProjectSlice({
    label: 'Rename texture asset',
    change: projectChange('textures'),
    select: (document) => document.textures,
    replace: (document, textures) => { document.textures = textures; },
    mutate: (textures) => { textures.assets[assetId]!.name = trimmed; },
  });
}

function deleteTextureAsset(assetId: TextureAssetId): void {
  if (!currentProject().textures.assets[assetId] || textureReferences(currentProject(), assetId).length > 0) return;
  mutateProjectSlice({
    label: 'Delete texture asset',
    change: projectChange(['textures', 'assetLibrary']),
    select: (document) => ({ textures: document.textures, assetLibrary: document.assetLibrary }),
    replace: (document, slice) => {
      document.textures = slice.textures;
      document.assetLibrary = slice.assetLibrary;
    },
    mutate: (slice) => {
      delete slice.textures.assets[assetId];
      delete slice.assetLibrary.assetFolders[assetId];
    },
  });
}

async function saveProjectFile(): Promise<void> {
  projectFileStatus = 'saving';
  projectFileMessage = 'Building project bundle…';
  try {
    const current = currentProject();
    const bytes = await encodeProjectBundleInWorker(current);
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const url = URL.createObjectURL(
      new Blob([buffer], { type: PROJECT_BUNDLE_MIME_TYPE }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = projectBundleFileName(current.name);
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    errorMessage = '';
    confirmedProjectFingerprint = fingerprintProject(current);
    confirmedProjectStatus = 'saved';
    confirmedProjectMessage = `${(bytes.byteLength / 1024).toFixed(1)} KB exported`;
    exportedProjectFingerprint = null;
    projectFileStatus = 'saved';
    projectFileMessage = confirmedProjectMessage;
  } catch (error) {
    projectFileStatus = 'error';
    projectFileMessage = 'Save failed';
    errorMessage = error instanceof Error ? error.message : String(error);
  }
}

function requestProjectReplacement(action: () => void): void {
  if (projectFileStatus === 'modified' || projectFileStatus === 'exported') {
    pendingProjectReplacement = action;
    return;
  }
  action();
}

function startNewProject(): void {
  requestProjectReplacement(performCreateBlankProject);
}

function performCreateBlankProject(): void {
  if (placingSource) cancelPlacement();
  workspaceStore.clearSelection();
  workspaceStore.closeAssetEditor();
  workspaceStore.setActiveWorkspace('build');
  replaceCurrentProject(
    createBlankProject(),
    { label: 'New project', change: wholeProjectChange() },
    false,
  );
  clearProjectHistory();
  const recovery = flushProjectRecovery();
  projectFileStatus = 'ready';
  projectFileMessage = recovery.ok ? 'New working project' : 'New project · recovery unavailable';
  confirmedProjectFingerprint = fingerprintProject(currentProject());
  exportedProjectFingerprint = null;
  confirmedProjectStatus = 'ready';
  confirmedProjectMessage = projectFileMessage;
  errorMessage = recovery.ok ? '' : recovery.message;
  introVisible = false;
}

function startExampleProject(): void {
  requestProjectReplacement(() => {
    if (placingSource) cancelPlacement();
    workspaceStore.clearSelection();
    workspaceStore.closeAssetEditor();
    workspaceStore.setActiveWorkspace('build');
    replaceCurrentProject(
      createDefaultProject({ name: 'Illustration Meadow Example' }),
      { label: 'Open example copy', change: wholeProjectChange() },
      false,
    );
    clearProjectHistory();
    const recovery = flushProjectRecovery();
    projectFileStatus = 'ready';
    projectFileMessage = recovery.ok ? 'Example working copy' : 'Example copy · recovery unavailable';
    confirmedProjectFingerprint = fingerprintProject(currentProject());
    exportedProjectFingerprint = null;
    confirmedProjectStatus = 'ready';
    confirmedProjectMessage = projectFileMessage;
    errorMessage = recovery.ok ? '' : recovery.message;
    introVisible = false;
  });
}

async function openProjectFile(file: File): Promise<void> {
  if (projectFileStatus === 'modified' || projectFileStatus === 'exported') {
    requestProjectReplacement(() => void performOpenProjectFile(file));
    return;
  }
  await performOpenProjectFile(file);
}

async function performOpenProjectFile(file: File): Promise<void> {
  projectFileStatus = 'opening';
  projectFileMessage = `Opening ${file.name}…`;
  try {
    const decoded = await decodeProjectBundleFileInWorker(file);
    if (placingSource) cancelPlacement();
    if (autoFlyby) renderer?.setAutoFlyby(false);
    autoFlyby = false;
    workspaceStore.clearSelection();
    workspaceStore.closeAssetEditor();
    replaceCurrentProject(
      decoded.project,
      { label: 'Open project', change: wholeProjectChange() },
      false,
    );
    const openedCamera = decoded.project.cameras.cameras[decoded.project.cameras.activeCameraId];
    if (openedCamera) renderer?.restoreCameraState(openedCamera, 0);
    clearProjectHistory();
    const recovery = flushProjectRecovery();
    errorMessage = recovery.ok ? '' : recovery.message;
    projectFileStatus = 'opened';
    const openedMessage = decoded.migratedFrom === null
      ? `${decoded.project.name} opened`
      : `${decoded.project.name} migrated from v${decoded.migratedFrom}`;
    projectFileMessage = recovery.ok
      ? openedMessage
      : `${openedMessage} · recovery unavailable`;
    confirmedProjectFingerprint = fingerprintProject(decoded.project);
    exportedProjectFingerprint = null;
    confirmedProjectStatus = 'opened';
    confirmedProjectMessage = projectFileMessage;
    introVisible = false;
  } catch (error) {
    projectFileStatus = 'error';
    projectFileMessage = 'Open failed';
    errorMessage = error instanceof Error ? error.message : String(error);
  }
}

function continuePendingProjectReplacement(exportFirst: boolean): void {
  const action = pendingProjectReplacement;
  pendingProjectReplacement = null;
  if (!action) return;
  if (exportFirst) saveProjectFile();
  action();
}

function openMaterialEditor(
  objectId: SceneObjectId,
  materialId: MaterialAssetId,
): void {
  workspaceStore.openAssetEditor({
    kind: 'material',
    assetId: materialId,
    sourceObjectId: objectId,
  });
}

function assignObjectMaterial(
  objectId: SceneObjectId,
  slotIndex: number,
  materialId: MaterialAssetId | null,
): void {
  mutateProjectSlice({
    label: 'Assign material slot',
    change: projectChange(['scene', 'materials']),
    select: (project) => project.scene,
    replace: (project, scene) => { project.scene = scene; },
    mutate: (scene) => {
      const object = scene.objects[objectId];
      const slot = object?.materialSlots.find((candidate) => candidate.slot === slotIndex);
      if (slot) slot.materialId = materialId;
    },
  });
}

function makeObjectMaterialUnique(
  objectId: SceneObjectId,
  slotIndex: number,
  materialId: MaterialAssetId,
): void {
  const source = currentProject().materials.assets[materialId];
  if (!source) return;
  const uniqueId = createMaterialAssetId();
  const changed = mutateProjectSlice({
    label: 'Make material unique',
    change: projectChange(['scene', 'materials']),
    select: (document) => ({ scene: document.scene, materials: document.materials }),
    replace: (document, slice) => { document.scene = slice.scene; document.materials = slice.materials; },
    mutate: (slice) => {
      slice.materials.assets[uniqueId] = {
        ...structuredClone(source),
        id: uniqueId,
        name: `${source.name} for ${slice.scene.objects[objectId]?.name ?? 'object'}`,
      };
      const slot = slice.scene.objects[objectId]?.materialSlots.find((candidate) => candidate.slot === slotIndex);
      if (slot) slot.materialId = uniqueId;
    },
  });
  if (changed) openMaterialEditor(objectId, uniqueId);
}

function openScatterEditor(): void {
  setEditingScatterAsset(currentProject().scatter.activeAssetId);
  workspaceStore.openAssetEditor({
    kind: 'scatter',
    assetId: currentProject().scatter.activeAssetId,
  });
}

function openScatterAsset(id: ScatterAssetId): void {
  setEditingScatterAsset(id);
  workspaceStore.openAssetEditor({ kind: 'scatter', assetId: id });
}

function useEditedScatterInScene(): void {
  const target = workspaceStore.current().assetEditor.target;
  if (target?.kind === 'scatter') setActiveScatterAsset(target.assetId);
}

function createNewScatter(folderId: AssetFolderId | null = null): void {
  openScatterAsset(createScatterAsset(undefined, folderId));
}

function duplicateScatter(id: ScatterAssetId): void {
  const duplicate = duplicateScatterAsset(id);
  if (duplicate) openScatterAsset(duplicate);
}

function removeScatter(id: ScatterAssetId): void {
  const wasOpen = $workspaceStore.assetEditor.target?.kind === 'scatter' && $workspaceStore.assetEditor.target.assetId === id;
  if (deleteScatterAsset(id) && wasOpen) openScatterEditor();
}

function createNewMaterial(
  kind: import('../materials/ibr/types.js').IbrSurfaceKind,
  folderId: AssetFolderId | null = null,
): void {
  const id = createMaterialAsset(kind, folderId);
  workspaceStore.openAssetEditor({ kind: 'material', assetId: id, sourceObjectId: null });
}

function createAssetFolder(
  name: string,
  parentId: AssetFolderId | null,
): AssetFolderId | null {
  const id = createAssetFolderId();
  let created: AssetFolderId | null = null;
  mutateProjectSlice({
    label: 'Create asset folder',
    change: projectChange('assetLibrary'),
    select: (document) => document.assetLibrary,
    replace: (document, library) => { document.assetLibrary = library; },
    mutate: (library) => {
      created = createProjectAssetFolder(library, name, parentId, () => id);
    },
  });
  return created;
}

function renameAssetFolder(id: AssetFolderId, name: string): void {
  mutateProjectSlice({
    label: 'Rename asset folder',
    change: projectChange('assetLibrary'),
    select: (document) => document.assetLibrary,
    replace: (document, library) => { document.assetLibrary = library; },
    mutate: (library) => { renameProjectAssetFolder(library, id, name); },
  });
}

function moveProjectAsset(assetId: ProjectAssetId, folderId: AssetFolderId | null): void {
  const document = currentProject();
  const exists = Boolean(
    document.models.assets[assetId] ||
    document.materials.assets[assetId] ||
    document.textures.assets[assetId] ||
    document.scatter.assets[assetId],
  );
  if (!exists) return;
  mutateProjectSlice({
    label: 'Move asset',
    change: projectChange('assetLibrary'),
    select: (project) => project.assetLibrary,
    replace: (project, library) => { project.assetLibrary = library; },
    mutate: (library) => { moveAssetToFolder(library, assetId, folderId); },
  });
}

function moveAssetFolder(id: AssetFolderId, parentId: AssetFolderId | null): void {
  if (!currentProject().assetLibrary.folders[id]) return;
  mutateProjectSlice({
    label: 'Move asset folder',
    change: projectChange('assetLibrary'),
    select: (project) => project.assetLibrary,
    replace: (project, library) => { project.assetLibrary = library; },
    mutate: (library) => { moveProjectAssetFolder(library, id, parentId); },
  });
}

function moveProjectAssetItems(
  items: readonly AssetLibraryItemReference[],
  destinationId: AssetFolderId | null,
): void {
  if (!items.length) return;
  mutateProjectSlice({
    label: `Move ${items.length === 1 ? 'asset' : `${items.length} assets`}`,
    change: projectChange('assetLibrary'),
    select: (project) => project.assetLibrary,
    replace: (project, library) => { project.assetLibrary = library; },
    mutate: (library) => { moveAssetLibraryItems(library, items, destinationId); },
  });
}

function duplicateProjectAssetItems(
  items: readonly AssetLibraryItemReference[],
  destinationId: AssetFolderId | null,
): void {
  if (!items.length) return;
  mutateProjectSlice<ProjectDocument>({
    label: `Paste ${items.length === 1 ? 'asset' : `${items.length} assets`}`,
    change: projectChange(
      ['models', 'materials', 'textures', 'scatter', 'assetLibrary'],
      'rebuild',
    ),
    select: (project) => project,
    replace: (project, replacement) => Object.assign(project, replacement),
    mutate: (project) => { duplicateAssetLibraryItems(project, items, destinationId); },
  });
}

function deleteProjectAssetItems(items: readonly AssetLibraryItemReference[]): void {
  const document = currentProject();
  const normalized = normalizeAssetLibrarySelection(document.assetLibrary, items);
  const assetIds = normalized
    .filter((item): item is Extract<AssetLibraryItemReference, { kind: 'asset' }> => item.kind === 'asset')
    .map((item) => item.id);
  const folderIds = normalized
    .filter((item): item is Extract<AssetLibraryItemReference, { kind: 'folder' }> => item.kind === 'folder')
    .map((item) => item.id);
  if (!assetIds.length && !folderIds.length) return;
  if (folderIds.some((id) => !assetFolderIsEmpty(document.assetLibrary, id))) return;

  const materialIds = assetIds.filter((id): id is MaterialAssetId => Boolean(document.materials.assets[id]));
  const scatterIds = assetIds.filter((id): id is ScatterAssetId => Boolean(document.scatter.assets[id]));
  if (Object.keys(document.materials.assets).length - materialIds.length < 1) return;
  if (Object.keys(document.scatter.assets).length - scatterIds.length < 1) return;
  if (assetIds.some((id) =>
    document.models.assets[id] ? modelReferences(document, id as ModelAssetId).length > 0
      : document.materials.assets[id] ? materialReferences(document, id as MaterialAssetId).length > 0
        : document.textures.assets[id] ? textureReferences(document, id as TextureAssetId).length > 0
          : document.scatter.assets[id] ? scatterReferences(document, id as ScatterAssetId).length > 0
            : true,
  )) return;

  const openTarget = $workspaceStore.assetEditor.target;
  mutateProjectSlice<ProjectDocument>({
    label: `Delete ${normalized.length === 1 ? 'asset' : `${normalized.length} assets`}`,
    change: projectChange(
      ['models', 'materials', 'textures', 'scatter', 'assetLibrary'],
      'rebuild',
    ),
    select: (project) => project,
    replace: (project, replacement) => Object.assign(project, replacement),
    mutate: (project) => {
      for (const assetId of assetIds) {
        delete project.models.assets[assetId];
        delete project.materials.assets[assetId];
        delete project.textures.assets[assetId];
        delete project.scatter.assets[assetId];
        delete project.assetLibrary.assetFolders[assetId];
      }
      for (const folderId of folderIds) deleteEmptyAssetFolder(project.assetLibrary, folderId);
    },
  });
  if (openTarget && assetIds.includes(openTarget.assetId)) workspaceStore.closeAssetEditor();
}

function openMaterialAsset(materialId: MaterialAssetId): void {
  workspaceStore.openAssetEditor({ kind: 'material', assetId: materialId, sourceObjectId: null });
}

function duplicateMaterial(materialId: MaterialAssetId): void {
  const id = duplicateMaterialAsset(materialId);
  if (id) openMaterialAsset(id);
}

function removeMaterial(materialId: MaterialAssetId): void {
  const wasOpen = $workspaceStore.assetEditor.target?.kind === 'material' &&
    $workspaceStore.assetEditor.target.assetId === materialId;
  if (deleteMaterialAsset(materialId) && wasOpen) workspaceStore.closeAssetEditor();
}

function toggleAssetEditor(): void {
  if (!$workspaceStore.assetEditor.target) {
    if ($workspaceStore.activeWorkspace === 'materials') {
      const firstMaterial = Object.values(currentProject().materials.assets)[0];
      if (firstMaterial) openMaterialAsset(firstMaterial.id);
    } else {
      openScatterEditor();
    }
    return;
  }
  workspaceStore.setAssetEditorCollapsed(
    !$workspaceStore.assetEditor.collapsed,
  );
}

function chooseWorkspace(workspace: AuthoringWorkspace): void {
  workspaceStore.setActiveWorkspace(workspace);
  if (workspace === 'terrain') {
    const terrain = Object.values(currentProject().scene.objects).find(
      (object) => object.source.kind === 'terrain',
    );
    if (terrain) workspaceStore.select(terrain.id);
  }
  if (workspace === 'scatter' && $workspaceStore.assetEditor.target?.kind !== 'scatter') {
    openScatterEditor();
  }
  if (workspace === 'materials' && $workspaceStore.assetEditor.target?.kind !== 'material') {
    const firstMaterial = Object.values(currentProject().materials.assets)[0];
    if (firstMaterial) openMaterialAsset(firstMaterial.id);
  }
  if (workspace === 'build' || workspace === 'terrain' || workspace === 'output') {
    workspaceStore.setAssetEditorCollapsed(true);
  }
  if (supportLevel === 'compact' && (workspace === 'terrain' || workspace === 'output')) {
    workspaceStore.setInspectorDrawerOpen(true);
  }
}

function resetAll(): void {
  if (placingSource) cancelPlacement();
  if (autoFlyby) renderer?.setAutoFlyby(false);
  autoFlyby = false;
  debugView = 'final';
  previewState = {
    layerId: null,
    windEnabled: false,
    viewFacingEnabled: true,
    normalDebugMode: 'off',
  };
  synchronizeProjectRenderer(() => renderer?.setPreviewState(previewState));
  const current = currentProject();
  replaceCurrentProject(
    createDefaultProject({ id: current.id, name: current.name }),
    { label: 'Reset project', change: wholeProjectChange() },
  );
  workspaceStore.clearSelection();
  workspaceStore.closeAssetEditor();
  void soundscape?.activate();
}

function chooseCameraPreset(preset: CameraPreset): void {
  autoFlyby = false;
  renderer?.setCameraPreset(preset);
}

function toggleAutoFlyby(): void {
  autoFlyby = !autoFlyby;
  renderer?.setAutoFlyby(autoFlyby);
}

async function capturePng(): Promise<void> {
  if (!renderer) return;
  if (autoFlyby) {
    renderer.setAutoFlyby(false);
    autoFlyby = false;
  }
  captureLabel = 'Capturing…';
  try {
    await renderer.captureStill(currentProject().cameras.render);
    captureLabel = 'Saved';
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
    captureLabel = 'Capture failed';
  }
  window.setTimeout(() => (captureLabel = 'Capture PNG'), 1200);
}

function createNamedCamera(): void {
  if (!renderer) return;
  createCameraAsset(renderer.captureCameraState());
}

function chooseNamedCamera(id: CameraId): void {
  const camera = currentProject().cameras.cameras[id];
  if (!camera || !setActiveCamera(id)) return;
  renderer?.restoreCameraState(camera, 350);
}

function saveNamedCamera(): void {
  if (!renderer) return;
  saveCameraState(currentProject().cameras.activeCameraId, renderer.captureCameraState());
}

function removeNamedCamera(): void {
  const id = currentProject().cameras.activeCameraId;
  if (!deleteCamera(id)) return;
  const next = currentProject().cameras.cameras[currentProject().cameras.activeCameraId];
  if (next) renderer?.restoreCameraState(next, 350);
}

function addNamedCameraKeyframe(time: number): void {
  if (!renderer || !Number.isFinite(time)) return;
  addCameraKeyframe(currentProject().cameras.activeCameraId, time, renderer.captureCameraState());
}

function updateOutputSettings(update: Partial<ProjectCamerasV1['render']>): void {
  const safe = { ...update };
  if (safe.width !== undefined) safe.width = Math.max(64, Math.min(8192, Math.round(safe.width)));
  if (safe.height !== undefined) safe.height = Math.max(64, Math.min(8192, Math.round(safe.height)));
  if (safe.quality !== undefined) safe.quality = Math.max(0.1, Math.min(1, safe.quality));
  if (safe.duration !== undefined) safe.duration = Math.max(0.1, Math.min(300, safe.duration));
  if (safe.fps !== undefined) safe.fps = Math.max(1, Math.min(120, Math.round(safe.fps)));
  if (safe.fileName !== undefined && !safe.fileName.trim()) safe.fileName = 'painterly-sandbox';
  updateRenderSettings(safe);
}

async function exportVideo(): Promise<void> {
  if (!renderer) return;
  const cameras = currentProject().cameras;
  const camera = cameras.cameras[cameras.activeCameraId];
  if (!camera) return;
  videoLabel = 'Recording…';
  try {
    await renderer.exportVideo(camera.keyframes, cameras.render);
    videoLabel = 'Saved WebM';
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
    videoLabel = 'Export failed';
  }
  window.setTimeout(() => (videoLabel = 'Export video'), 1600);
}

async function runProfiler(): Promise<void> {
  if (!renderer || profileStatus === 'running' || soakStatus === 'running') return;
  profileStatus = 'running';
  profileResult = null;
  try {
    profileResult = await renderer.runProfileSuite();
    profileStatus = 'complete';
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
    profileStatus = 'failed';
  }
}

async function runOrCancelStutterSoak(): Promise<void> {
  if (!renderer) return;
  if (soakStatus === 'running') {
    renderer.cancelStutterSoak();
    return;
  }
  if (profileStatus === 'running') return;
  const previousAutoFlyby = autoFlyby;
  soakStatus = 'running';
  soakResult = null;
  autoFlyby = true;
  try {
    soakResult = await renderer.runStutterSoak();
    soakStatus = 'complete';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === 'Stutter soak cancelled') soakStatus = 'idle';
    else {
      errorMessage = message;
      soakStatus = 'failed';
    }
  } finally {
    autoFlyby = previousAutoFlyby;
  }
}

async function copySoakJson(): Promise<void> {
  if (!soakResult) return;
  await navigator.clipboard.writeText(JSON.stringify(soakResult, null, 2));
  soakCopyLabel = 'Copied';
  window.setTimeout(() => (soakCopyLabel = 'Copy soak JSON'), 1200);
}

async function copyNodes(): Promise<void> {
  await navigator.clipboard.writeText(
    JSON.stringify({ formatVersion: 1, nodeConfig: currentGraph() }, null, 2),
  );
  copyNodesLabel = 'Copied';
  window.setTimeout(() => (copyNodesLabel = 'Copy Nodes'), 1200);
}

async function copyEnvironment(): Promise<void> {
  await navigator.clipboard.writeText(
    JSON.stringify({ formatVersion: 1, environmentConfig: currentEnvironment() }, null, 2),
  );
  copyEnvironmentLabel = 'Copied';
  window.setTimeout(() => (copyEnvironmentLabel = 'Copy Environment'), 1200);
}
</script>

<main
  class="painterly-sandbox"
  data-app-mode={appMode}
  data-entry-phase={entryPhase}
  data-ready={diagnostics.ready}
  data-project-source={$projectStatus.source}
  data-project-persistence={$projectStatus.persistence}
  data-project-file-status={projectFileStatus}
  data-undo-depth={$projectHistory.undoDepth}
  data-undo-label={$projectHistory.undoLabel ?? ''}
  data-redo-depth={$projectHistory.redoDepth}
  data-shader-variant={diagnostics.shaderVariant}
  data-reference={referenceMode}
  data-post-dof={environmentConfig.postProcessing.depthOfFieldEnabled}
  data-post-bloom={environmentConfig.postProcessing.bloomEnabled}
  data-auto-flyby={autoFlyby}
  data-cover-instances={diagnostics.groundCoverInstances}
  data-blade-instances={diagnostics.bladeCoverInstances}
  data-flower-instances={diagnostics.flowerCoverInstances}
  data-leaf-instances={diagnostics.leafCoverInstances}
  data-shrub-instances={diagnostics.shrubCoverInstances}
  data-shrub-card-count={diagnostics.shrubCardCount}
  data-shrub-leaf-card-count={diagnostics.shrubLeafCardCount}
  data-shrub-visible-card-count={diagnostics.shrubVisibleCardCount}
  data-shrub-visible-leaf-count={diagnostics.shrubVisibleLeafCardCount}
  data-shrub-visible-core-triangles={diagnostics.shrubVisibleCoreTriangles}
  data-blade-rebuilds={diagnostics.bladeRebuilds}
  data-shrub-rebuilds={diagnostics.shrubRebuilds}
  data-ground-normal-strength={diagnostics.groundNormalStrength.toFixed(3)}
  data-ground-vertices={diagnostics.groundVertices}
  data-runtime-painterly-objects={diagnostics.runtimePainterlyObjects}
  data-runtime-painterly-meshes={diagnostics.runtimePainterlyMeshes}
  data-profile-status={profileStatus}
  data-soak-status={soakStatus}
  data-audio-status={soundStatus}
  data-wind-audio-active={windAudioActive}
  data-editor-cube-visible={worldEditorState.cube.visible}
  data-editor-cube-selected={cubeSelected}
  data-editor-cube-tool={worldEditorState.cube.tool}
  data-editor-cube-position={worldEditorState.cube.position.join(',')}
  data-editor-cube-size={worldEditorState.cube.size.join(',')}
  data-tour-active={tourActive}
  data-tour-chapter={tourDefinition?.chapters[tourChapterIndex]?.id ?? ''}
  data-tour-progress={tourScrollProgress.toFixed(3)}
  data-tour-camera={tourCameraState}
  data-tour-sound-enabled={tourSoundEnabled}
  data-selection={$workspaceStore.selectedIds.join(',')}
  data-active-selection={activeSceneObjectId ?? ''}
  data-viewport-tool={$workspaceStore.toolMode}
  data-asset-editor={$workspaceStore.assetEditor.target?.kind ?? 'closed'}
  data-asset-editor-collapsed={$workspaceStore.assetEditor.collapsed}
  data-authoring-workspace={$workspaceStore.activeWorkspace}
  data-browser-scope={$workspaceStore.browserScope}
  data-support-level={supportLevel}
>

  {#if errorMessage}
    <div class="error-banner" role="alert">
      <span>{errorMessage}</span>
      <button class="icon-button compact" aria-label="Dismiss error" title="Dismiss" on:click={() => (errorMessage = '')}><Icon name="close" size="var(--ui-icon-sm)" /></button>
    </div>
  {/if}

  {#if introVisible}
    <ProjectEntry
      ready={sceneReady}
      projectName={$project.name}
      projectSource={$projectStatus.source}
      recoveryReady={$projectStatus.persistence === 'ready'}
      onContinue={() => (introVisible = false)}
      onNew={startNewProject}
      onOpen={openProjectFile}
      onExample={startExampleProject}
      onTour={() => void startTourFromEntry()}
    />
  {/if}

  {#if pendingProjectReplacement}
    <ReplaceProjectDialog
      onExport={() => continuePendingProjectReplacement(true)}
      onDiscard={() => continuePendingProjectReplacement(false)}
      onCancel={() => (pendingProjectReplacement = null)}
    />
  {/if}

  <div class="editor-shell" data-tour={tourActive}>
    <div class="workspace" data-tour={tourActive} data-support={supportLevel} data-workspace={$workspaceStore.activeWorkspace}>
    {#if !tourActive}
      <ActivityRail
        activeWorkspace={$workspaceStore.activeWorkspace}
        fileStatus={projectFileStatus}
        onWorkspace={chooseWorkspace}
        onBrowserToggle={() => workspaceStore.setBrowserDrawerOpen(!$workspaceStore.browserDrawerOpen)}
        onInspectorToggle={() => workspaceStore.setInspectorDrawerOpen(!$workspaceStore.inspectorDrawerOpen)}
        onProjectNew={startNewProject}
        onProjectOpen={openProjectFile}
        onProjectExport={saveProjectFile}
        onHelp={() => void startTour()}
      />
      <div class:drawer-open={$workspaceStore.browserDrawerOpen} class="browser-region">
      <OutlinerPane
        scene={$project.scene}
        selectedIds={$workspaceStore.selectedIds}
        onSelect={selectWorkspaceItem}
        onVisibility={(id, visible) => setSceneObjectVisibility([id], visible)}
        onDuplicate={duplicateSelectedSceneObjects}
        onDelete={deleteSelectedSceneObjects}
        onGroup={groupSelectedSceneObjects}
        onUngroup={ungroupSelectedSceneObject}
        onMove={moveSelectedSceneObject}
        onReparent={reparentSelectedSceneObjects}
        onAddReflectionProbe={addReflectionProbe}
        onFrame={frameOutlinerTarget}
      />
      </div>
    {/if}

    <div class="viewport-region">
      <ViewportPane
      bind:canvas
      {diagnostics}
      {debugView}
      {showcaseEffectsDebugView}
      {showcaseEffectsDebugViews}
      showShowcaseEffectsDebug={appMode === 'dev'}
      {previewState}
      {previewLayers}
      {autoFlyby}
      {captureLabel}
      cameras={$project.cameras}
      {videoLabel}
      {profileStatus}
      {profileResult}
      {soakStatus}
      {soakResult}
      {soakCopyLabel}
      tourMode={tourActive}
      onStartTour={() => void startTour()}
      onCameraPreset={chooseCameraPreset}
      onToggleFlyby={toggleAutoFlyby}
      onCapture={capturePng}
      onCameraCreate={createNamedCamera}
      onCameraSelect={chooseNamedCamera}
      onCameraRename={renameCamera}
      onCameraSave={saveNamedCamera}
      onCameraDelete={removeNamedCamera}
      onKeyframeAdd={addNamedCameraKeyframe}
      onKeyframeDelete={(id) => deleteCameraKeyframe($project.cameras.activeCameraId, id)}
      onRenderSettings={updateOutputSettings}
      onVideoExport={exportVideo}
      onDebugView={chooseDebugView}
      onShowcaseEffectsDebugView={chooseShowcaseEffectsDebugView}
      onPreviewLayer={choosePreviewLayer}
      onPreviewMotion={togglePreviewMotion}
      onPreviewNormalDebug={setPreviewNormalDebug}
      onRunProfiler={runProfiler}
      onToggleSoak={runOrCancelStutterSoak}
      onCopySoak={copySoakJson}
      toolMode={rendererToolMode($workspaceStore.toolMode)}
      transformToolsEnabled={selectedSceneObjectIds.length > 0}
      onTransformTool={chooseTransformTool}
      onProjectAssetDrop={handleProjectAssetDrop}
      />
      {#if placingSource}
        <div class="placement-banner" role="status">
          <span>Place <strong>{placementLabel}</strong> · click the terrain to confirm</span>
          <button on:click={cancelPlacement}>Cancel <kbd>Esc</kbd></button>
        </div>
      {/if}
    </div>

    {#if !tourActive}
      <div class:drawer-open={$workspaceStore.inspectorDrawerOpen} class="inspector-region">
      {#if $workspaceStore.activeWorkspace === 'output'}
        <OutputPane
          cameras={$project.cameras}
          rendererReady={sceneReady}
          {captureLabel}
          {videoLabel}
          onCameraPreset={chooseCameraPreset}
          onCameraCreate={createNamedCamera}
          onCameraSelect={chooseNamedCamera}
          onCameraRename={renameCamera}
          onCameraSave={saveNamedCamera}
          onCameraDelete={removeNamedCamera}
          onKeyframeAdd={addNamedCameraKeyframe}
          onKeyframeDelete={(id) => deleteCameraKeyframe($project.cameras.activeCameraId, id)}
          onRenderSettings={updateOutputSettings}
          onCapture={capturePng}
          onVideoExport={exportVideo}
        />
      {:else if $workspaceStore.activeWorkspace === 'materials' || $workspaceStore.activeWorkspace === 'scatter'}
        <AssetContextPane
          project={$project}
          target={$workspaceStore.assetEditor.target}
          onUseScatter={useEditedScatterInScene}
        />
      {:else}
      <InspectorPane
        project={$project}
        selectedIds={$workspaceStore.activeWorkspace === 'terrain' ? [TERRAIN_SELECTION_ID] : $workspaceStore.selectedIds}
        toolMode={$workspaceStore.toolMode}
        onRename={renameSceneObject}
        onVisibility={setSceneObjectVisibility}
        onTransform={setSceneObjectTransform}
        onOpenMaterial={openMaterialEditor}
        onAssignMaterial={assignObjectMaterial}
        onMakeMaterialUnique={makeObjectMaterialUnique}
        onReflectionProbeUpdate={updateReflectionProbe}
        onReflectionSourceAssign={assignObjectReflectionSource}
        onReflectionProbeRefresh={refreshReflectionProbe}
        {terrainBrush}
        {terrainSculptMode}
        {activeTerrainLayerId}
        {terrainHoleOpen}
        {terrainPaintShape}
        {terrainPaintBox}
        onTerrainTool={chooseTerrainTool}
        onTerrainBrush={(brush) => (terrainBrush = brush)}
        onTerrainLayerSelect={(id) => { activeTerrainLayerId = id; workspaceStore.setToolMode('paint'); }}
        onTerrainLayerAdd={createTerrainSurfaceLayer}
        onTerrainLayerUpdate={updateTerrainLayer}
        onTerrainHoleOpen={(open) => (terrainHoleOpen = open)}
        onWaterAdd={createWater}
        onWaterUpdate={updateWater}
        onWaterDelete={deleteWater}
        onTerrainLod={updateTerrainLod}
        onTerrainScatterReproject={reprojectScatterToTerrain}
        onTerrainPaintShape={(shape) => { terrainPaintShape = shape; if (shape === 'brush') workspaceStore.setToolMode('paint'); }}
        onTerrainPaintBox={(value) => (terrainPaintBox = value)}
        onTerrainPaintBoxApply={applyTerrainPaintBox}
        onTerrainPlace={placeTerrain}
      />
      {/if}
      </div>

      <AssetBrowserDock
        scene={$project.scene}
        models={$project.models}
        materials={$project.materials}
        textures={$project.textures}
        scatter={$project.scatter}
        assetLibrary={$project.assetLibrary}
        assetReferences={buildProjectAssetReferenceIndex($project)}
        collapsed={assetBrowserCollapsed}
        height={assetBrowserHeight}
        onCollapsed={(collapsed) => (assetBrowserCollapsed = collapsed)}
        onHeight={(height) => (assetBrowserHeight = height)}
        onImportAssets={importAssets}
        onAddModel={beginModelPlacement}
        onQuickAddModel={quickAddModel}
        onAddBuiltinMesh={beginBuiltinMeshPlacement}
        onQuickAddBuiltinMesh={quickAddBuiltinMesh}
        onAddTerrain={placeTerrain}
        onDeleteModel={deleteModelAsset}
        onRenameModel={renameModelAsset}
        onCreateMaterial={createNewMaterial}
        onOpenMaterial={openMaterialAsset}
        onDuplicateMaterial={duplicateMaterial}
        onRenameMaterial={renameMaterialAsset}
        onDeleteMaterial={removeMaterial}
        onRenameTexture={renameTextureAsset}
        onDeleteTexture={deleteTextureAsset}
        onCreateParticles={createNewScatter}
        onOpenParticles={openScatterAsset}
        onActivateParticles={setActiveScatterAsset}
        onDuplicateParticles={duplicateScatter}
        onRenameParticles={renameScatterAsset}
        onDeleteParticles={removeScatter}
        onCreateFolder={createAssetFolder}
        onRenameFolder={renameAssetFolder}
        onMoveAsset={moveProjectAsset}
        onMoveFolder={moveAssetFolder}
        onMoveItems={moveProjectAssetItems}
        onDuplicateItems={duplicateProjectAssetItems}
        onDeleteItems={deleteProjectAssetItems}
      />

      {#if $workspaceStore.activeWorkspace === 'materials' || $workspaceStore.activeWorkspace === 'scatter'}
      <section
        class:collapsed={$workspaceStore.assetEditor.collapsed}
        class="asset-editor-dock"
        aria-label="Asset editor"
      >
        <header class="asset-editor-header">
          <strong>
            {$workspaceStore.assetEditor.target?.kind === 'material'
              ? 'Material editor'
              : $workspaceStore.assetEditor.target?.kind === 'scatter'
                ? 'Particle graph'
                : 'Asset editor'}
          </strong>
          <nav aria-label="Asset editor actions">
            <button
              aria-label={$workspaceStore.assetEditor.collapsed ? 'Expand asset editor' : 'Collapse asset editor'}
              aria-expanded={!$workspaceStore.assetEditor.collapsed}
              on:click={toggleAssetEditor}
            >{$workspaceStore.assetEditor.collapsed ? 'Expand' : 'Collapse'}</button>
            {#if $workspaceStore.assetEditor.target}
              <button class="icon-button compact" aria-label="Close asset editor" title="Close asset editor" on:click={() => workspaceStore.closeAssetEditor()}><Icon name="close" size="var(--ui-icon-sm)" /></button>
            {/if}
          </nav>
        </header>
        {#if $workspaceStore.assetEditor.target}
          <div class="asset-editor-content" hidden={$workspaceStore.assetEditor.collapsed}>
            {#if $workspaceStore.assetEditor.target.kind === 'material'}
              <MaterialGraphPane
                assetId={$workspaceStore.assetEditor.target.assetId}
                onOpenMaterial={openMaterialAsset}
                onDeleted={() => workspaceStore.closeAssetEditor()}
              />
            {:else}
              <NodeCanvasPane
                assetName={$project.scatter.assets[$workspaceStore.assetEditor.target.assetId]?.name ?? 'Particles'}
                inScene={$project.scatter.activeAssetId === $workspaceStore.assetEditor.target.assetId}
                onUseInScene={useEditedScatterInScene}
                {soundConfig}
                {soundStatus}
                {copyNodesLabel}
                {copyEnvironmentLabel}
                soakRunning={soakStatus === 'running'}
                onSound={applySound}
                onReset={resetAll}
                onCopyNodes={copyNodes}
                onCopyEnvironment={copyEnvironment}
                onPreviewSound={previewMeadowSound}
              />
            {/if}
          </div>
        {/if}
      </section>
      {/if}
    {/if}
    {#if tourActive && tourDefinition}
      <TourGuide
        definition={tourDefinition}
        activeIndex={tourChapterIndex}
        onProgress={applyTourProgress}
        onExit={exitTour}
      />
    {/if}
  </div>
    {#if !tourActive}
      <StatusBar
        support={supportLevel}
        selectedCount={$workspaceStore.selectedIds.length}
        tool={$workspaceStore.toolMode}
        rendererReady={sceneReady}
        message={placingSource ? `Placing ${placementLabel}` : cameraStatusMessage || projectFileMessage}
      />
    {/if}
    {#if supportLevel === 'below-floor' && !tourActive && !introVisible}
      <div class="authoring-floor" role="dialog" aria-modal="true" aria-label="Display too small for authoring">
        <strong>More room is needed to author this scene.</strong>
        <p>Use a viewport of at least 720 × 480 effective pixels or reduce browser zoom. The guided tour remains available.</p>
        <button on:click={() => void startTour()}>Open guided tour</button>
      </div>
    {/if}
  </div>
</main>
