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
import { PROJECT_DOCUMENT_VERSION } from '../src/project/types.js';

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

function crc32(bytes: Uint8Array): number {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let value = index;
    for (let bit = 0; bit < 8; bit++)
      value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  let checksum = 0xffffffff;
  for (const byte of bytes) checksum = table[(checksum ^ byte) & 0xff]! ^ (checksum >>> 8);
  return (checksum ^ 0xffffffff) >>> 0;
}

function rewriteBundleManifest(
  source: Uint8Array,
  mutate: (manifest: Record<string, unknown>) => void,
): Uint8Array {
  const sourceHeader = new DataView(source.buffer, source.byteOffset, 24);
  const oldManifestLength = sourceHeader.getUint32(12, true);
  const payloadLength = sourceHeader.getUint32(16, true);
  const manifest = JSON.parse(new TextDecoder().decode(source.subarray(24, 24 + oldManifestLength))) as Record<string, unknown>;
  mutate(manifest);
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest));
  const result = new Uint8Array(24 + manifestBytes.byteLength + payloadLength);
  result.set(source.subarray(0, 24), 0);
  result.set(manifestBytes, 24);
  result.set(source.subarray(24 + oldManifestLength), 24 + manifestBytes.byteLength);
  const header = new DataView(result.buffer);
  header.setUint32(12, manifestBytes.byteLength, true);
  header.setUint32(16, payloadLength, true);
  header.setUint32(20, crc32(manifestBytes), true);
  return result;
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
    assert.deepEqual(decoded.project, project);
    assert.notEqual(decoded.project, project);
  });

  it('round-trips projects with an empty model library', () => {
    const project = createDefaultProject();
    assert.deepEqual(decodeProjectBundle(encodeProjectBundle(project)).project, project);
  });

  it('migrates older project manifests while decoding the portable bundle', () => {
    const source = encodeProjectBundle(createDefaultProject());
    const legacy = rewriteBundleManifest(source, (manifest) => {
      const project = manifest.project as Record<string, unknown>;
      project.formatVersion = 7;
      (project.materials as Record<string, unknown>).version = 2;
    });
    const decoded = decodeProjectBundle(legacy);
    assert.equal(decoded.migratedFrom, 7);
    assert.equal(decoded.project.formatVersion, PROJECT_DOCUMENT_VERSION);
    assert.equal(decoded.project.materials.version, 3);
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
