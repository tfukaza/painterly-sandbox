import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultProject } from '../src/project/default-project.js';
import { runtimeId } from '../src/project/ids.js';
import { migrateProjectDocument } from '../src/project/migrations.js';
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

  it('migrates version-five cameras with default render settings and keyframe tracks', () => {
    const current = createDefaultProject({ id: runtimeId('project', 'output-migration') });
    const legacy = structuredClone(current) as unknown as Record<string, unknown>;
    legacy.formatVersion = 5;
    const cameras = legacy.cameras as Record<string, unknown>;
    cameras.version = 1;
    delete cameras.render;
    for (const camera of Object.values(cameras.cameras as Record<string, Record<string, unknown>>)) delete camera.keyframes;
    const migrated = migrateProjectDocument(legacy);
    assert.equal(migrated.ok, true);
    if (migrated.ok) assert.deepEqual(migrated.project, current);
  });
});
