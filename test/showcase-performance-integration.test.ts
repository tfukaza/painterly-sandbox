import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

const sceneSource = fs.readFileSync('src/generator/scene.ts', 'utf8');
const effectPlanSource = fs.readFileSync(
  'src/generator/runtime-painterly-effects.ts',
  'utf8',
);

describe('runtime painterly performance integration', () => {
  it('derives effects work from actual visible painterly meshes', () => {
    assert.match(
      sceneSource,
      /const visibleRuntimePainterlyObjects = \[[\s\S]*?this\.runtimePainterlyObjects\.values\(\)[\s\S]*?isRuntimePainterlyObjectVisible/,
    );
    assert.match(sceneSource, /runtimePainterlyEffectPlan\(/);
    assert.match(
      effectPlanSource,
      /const compositeActive =[\s\S]*?hasVisiblePainterlyAssignment/,
    );
    assert.match(
      sceneSource,
      /for \(const resources of this\.runtimePainterlyObjects\.values\(\)\)[\s\S]*?registerMesh/,
    );
    assert.match(
      sceneSource,
      /this\.showcaseEffectsPipeline\.unregisterMesh\(mesh\)/,
    );
    assert.doesNotMatch(sceneSource, /SHOWCASE_OBJECT_IDS|showcaseMeshes\[/);
  });

  it('allocates authored probe targets independently from painterly consumers', () => {
    assert.match(
      sceneSource,
      /syncRuntimeReflectionSources[\s\S]*?new ReflectionProbe/,
    );
    assert.match(
      sceneSource,
      /disposeRuntimeReflectionSource[\s\S]*?source\.probe\.dispose\(\)/,
    );
    assert.doesNotMatch(sceneSource, /probe\.attachToMesh\(/);
    assert.match(
      sceneSource,
      /this\.showcaseProbeScheduler\?\.tick\(\);\s*this\.scene\.render\(\)/,
    );
    assert.doesNotMatch(
      sceneSource,
      /showcaseProbePollsRemaining|showcaseProbeFrame|%\s*30/,
    );
    assert.doesNotMatch(sceneSource, /showcaseProbes\s*=|ensureShowcasePainterlyResources/);
  });

  it('uses bounded event-driven probe invalidation', () => {
    assert.match(
      sceneSource,
      /new ShowcaseProbeScheduler<SceneObjectId>\([\s\S]*?isReady:[\s\S]*?requestCapture:[\s\S]*?cancelCapture:/,
    );
    assert.match(
      sceneSource,
      /setEligibility\(eligible\)[\s\S]*?setEnabled\(eligible\.length > 0\)/,
    );
    assert.match(
      sceneSource,
      /onAfterUnbindObservable\.addOnce\(complete\)/,
    );
    assert.match(
      sceneSource,
      /showcaseProbePendingInvalidations[\s\S]*?invalidateMany\(pending\)/,
    );
  });

  it('uses the low-cost production defaults and keeps full diagnostics available', () => {
    assert.match(sceneSource, /limitDeviceRatio:\s*1\.25/);
    assert.match(sceneSource, /sourceSamples:\s*1/);
    assert.match(
      sceneSource,
      /auxiliaryMode:\s*'bloom-source'/,
    );
    assert.match(
      effectPlanSource,
      /needsFullSourceColor:\s*[\s\S]*?'source-color'[\s\S]*?'kuwahara'/,
    );
  });
});
