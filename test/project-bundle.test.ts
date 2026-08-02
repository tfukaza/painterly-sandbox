import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  decodeProjectBundle,
  encodeProjectBundle,
  PROJECT_BUNDLE_EXTENSION,
  PROJECT_BUNDLE_VERSION,
  projectBundleFileName,
} from '../src/project/bundle.js';
import { createDefaultProject } from '../src/project/default-project.js';
import { runtimeId } from '../src/project/ids.js';
import { createModelAssetFromBytes } from '../src/project/model-assets.js';
import { createModelSceneObject } from '../src/project/scene-operations.js';

function glbBytes(byteLength = 4096): Uint8Array {
  const bytes = new Uint8Array(byteLength);
  bytes.set([0x67, 0x6c, 0x54, 0x46]);
  const header = new DataView(bytes.buffer);
  header.setUint32(4, 2, true);
  header.setUint32(8, byteLength, true);
  return bytes;
}

function bundleWithModel() {
  const project = createDefaultProject();
  project.name = 'Railway Study';
  const asset = createModelAssetFromBytes('station.glb', glbBytes(), {
    idFactory: () => runtimeId('model', 'station'),
  });
  project.models.assets[asset.id] = asset;
  createModelSceneObject(
    project.scene,
    asset.id,
    asset.name,
    [12, 0, -4],
    () => runtimeId('object', 'station-instance'),
  );
  return { project, asset };
}

describe('portable Painterly project bundles', () => {
  it('round-trips the complete project and binary model library deterministically', () => {
    const { project, asset } = bundleWithModel();
    const first = encodeProjectBundle(project);
    const second = encodeProjectBundle(project);
    assert.deepEqual(first, second);
    assert.equal(new TextDecoder().decode(first.subarray(0, 7)), 'PTLYPRJ');
    assert.equal(
      new DataView(first.buffer, first.byteOffset, 24).getUint32(8, true),
      PROJECT_BUNDLE_VERSION,
    );
    assert.equal(
      new TextDecoder().decode(first).includes(asset.contentBase64),
      false,
      'binary model data must not remain embedded as base64 in the manifest',
    );

    const decoded = decodeProjectBundle(first);
    assert.equal(decoded.bundleVersion, PROJECT_BUNDLE_VERSION);
    assert.equal(decoded.migratedFrom, null);
    assert.deepEqual(decoded.project, project);
    assert.notEqual(decoded.project, project);
  });

  it('round-trips projects with an empty model library', () => {
    const project = createDefaultProject();
    assert.deepEqual(decodeProjectBundle(encodeProjectBundle(project)).project, project);
  });

  it('rejects damaged headers, manifests, payloads, and unsupported versions', () => {
    const { project } = bundleWithModel();
    const original = encodeProjectBundle(project);

    const badMagic = original.slice();
    badMagic[0] = 0;
    assert.throws(
      () => decodeProjectBundle(badMagic),
      /not a Painterly Sandbox project/,
    );

    const future = original.slice();
    new DataView(future.buffer).setUint32(8, PROJECT_BUNDLE_VERSION + 1, true);
    assert.throws(() => decodeProjectBundle(future), /bundle v2 is not supported/);

    const badManifest = original.slice();
    badManifest[24] = badManifest[24]! ^ 1;
    assert.throws(
      () => decodeProjectBundle(badManifest),
      /manifest checksum does not match/,
    );

    const badPayload = original.slice();
    badPayload[badPayload.length - 1] = badPayload.at(-1)! ^ 1;
    assert.throws(
      () => decodeProjectBundle(badPayload),
      /models\/model%3Astation\.glb checksum does not match/,
    );

    assert.throws(
      () => decodeProjectBundle(original.subarray(0, original.length - 1)),
      /declares .* bytes but contains/,
    );
  });

  it('creates safe, recognizable project filenames', () => {
    assert.equal(
      projectBundleFileName('  Railway: dusk / study?  '),
      `Railway dusk study${PROJECT_BUNDLE_EXTENSION}`,
    );
    assert.equal(projectBundleFileName('...'), `Untitled${PROJECT_BUNDLE_EXTENSION}`);
  });
});
