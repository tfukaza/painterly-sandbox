import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultProject } from '../src/project/default-project.js';
import { fingerprintProject } from '../src/project/fingerprint.js';
import { BUILTIN_SCENE_OBJECT_IDS } from '../src/project/ids.js';

describe('project durable-state fingerprint', () => {
  it('is stable across clones and changes when authored state changes or is undone', () => {
    const project = createDefaultProject();
    const baseline = fingerprintProject(project);
    assert.equal(fingerprintProject(structuredClone(project)), baseline);
    const cube = project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultCube]!;
    const originalX = cube.transform.position[0];
    cube.transform.position[0] = originalX + 4;
    assert.notEqual(fingerprintProject(project), baseline);
    cube.transform.position[0] = originalX;
    assert.equal(fingerprintProject(project), baseline);
  });
});
