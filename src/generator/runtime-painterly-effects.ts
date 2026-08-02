import type { PainterlyParams } from '../reflection/painterly-material.js';
import type {
  ShowcaseEffectsDebugView,
  ShowcaseEffectsSettings,
} from './showcase-effects-pipeline.js';

export interface RuntimePainterlyEffectPlan {
  hasVisiblePainterlyAssignment: boolean;
  compositeActive: boolean;
  needsFullSourceColor: boolean;
  settings: ShowcaseEffectsSettings;
}

/**
 * Resolve the one renderer-wide post-effect plan from every visible painterly
 * material. Per-mesh auxiliary shaders author their own bloom strength; the
 * shared compositor uses the strongest requested filter/radius so no visible
 * material silently loses an authored effect.
 */
export function runtimePainterlyEffectPlan(
  visibleParams: readonly PainterlyParams[],
  compositeRequested: boolean,
  debugView: ShowcaseEffectsDebugView,
): RuntimePainterlyEffectPlan {
  const hasVisiblePainterlyAssignment = visibleParams.length > 0;
  const compositeActive =
    compositeRequested && hasVisiblePainterlyAssignment;
  const finalKuwaharaStrength = Math.max(
    0,
    ...visibleParams.map((params) => params.finalKuwaharaStrength),
  );
  const finalKuwaharaRadiusPixels = Math.max(
    0.5,
    ...visibleParams.map((params) => params.finalKuwaharaRadiusPixels),
  );
  const selectiveBloomRadiusPixels = Math.max(
    8,
    ...visibleParams.map((params) => params.specularBloomRadius),
  );
  const finalFilterActive =
    compositeActive && finalKuwaharaStrength > 0;
  const selectiveBloomActive =
    compositeActive &&
    visibleParams.some(
      (params) =>
        params.regularSpecularBloom > 0 ||
        params.exaggeratedSpecularBloom > 0,
    );
  const diagnosticsActive = debugView !== 'final-composite';
  return {
    hasVisiblePainterlyAssignment,
    compositeActive,
    needsFullSourceColor:
      finalFilterActive ||
      debugView === 'source-color' ||
      debugView === 'kuwahara',
    settings: {
      enabled:
        compositeActive &&
        (finalFilterActive || selectiveBloomActive || diagnosticsActive),
      finalKuwaharaStrength: finalFilterActive
        ? finalKuwaharaStrength
        : 0,
      finalKuwaharaRadiusPixels,
      selectiveBloomIntensity: selectiveBloomActive ? 1 : 0,
      selectiveBloomRadiusPixels,
    },
  };
}
