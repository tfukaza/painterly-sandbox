import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultProject } from '../src/project/default-project.js';
import { runtimeId } from '../src/project/ids.js';
import { loadCurrentProjectDocument } from '../src/project/load-document.js';
import { PROJECT_DOCUMENT_VERSION } from '../src/project/types.js';
import { validateProjectDocument } from '../src/project/validate.js';

describe('named camera output documents', () => {
  it('persists named camera keyframes and configurable still/video output', () => {
    const project = createDefaultProject({ id: runtimeId('project', 'output-test') });
    const camera = project.cameras.cameras[project.cameras.activeCameraId]!;
    camera.name = 'Hero view';
    camera.keyframes.push(
      { id: 'keyframe:a', time: 0, alpha: -1, beta: 0.8, radius: 120, target: [0, 2, 0] },
      { id: 'keyframe:b', time: 4, alpha: 1, beta: 1.1, radius: 60, target: [12, 4, -6] },
    );
    project.cameras.render = {
      width: 3840,
      height: 2160,
      format: 'jpeg',
      quality: 0.9,
      fileName: 'hero-meadow',
      duration: 8,
      fps: 60,
    };
    assert.equal(validateProjectDocument(project).ok, true);
    assert.deepEqual(JSON.parse(JSON.stringify(project)), project);
  });

  it('rejects previous camera/project schemas instead of filling missing output state', () => {
    const legacy = createDefaultProject({ id: runtimeId('project', 'output-cutover') }) as unknown as Record<string, unknown>;
    legacy.formatVersion = PROJECT_DOCUMENT_VERSION - 1;
    const loaded = loadCurrentProjectDocument(legacy);
    assert.equal(loaded.ok, false);
    if (!loaded.ok) assert.equal(loaded.code, 'unsupported-version');
  });
});
