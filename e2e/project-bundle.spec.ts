import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

function tinyTriangleGlb(): Buffer {
  const json = JSON.stringify({
    asset: { version: '2.0', generator: 'Painterly Sandbox bundle e2e' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{
      name: 'Bundle triangle',
      primitives: [{ attributes: { POSITION: 0 }, indices: 1 }],
    }],
    buffers: [{ byteLength: 44 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36, target: 34962 },
      { buffer: 0, byteOffset: 36, byteLength: 6, target: 34963 },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [-1, 0, 0],
        max: [1, 1, 0],
      },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
  });
  const jsonLength = Math.ceil(Buffer.byteLength(json) / 4) * 4;
  const jsonChunk = Buffer.alloc(jsonLength, 0x20);
  jsonChunk.write(json);
  const binary = Buffer.alloc(44);
  new Float32Array(binary.buffer, binary.byteOffset, 9).set([
    -1, 0, 0, 1, 0, 0, 0, 1, 0,
  ]);
  new Uint16Array(binary.buffer, binary.byteOffset + 36, 3).set([0, 1, 2]);
  const totalLength = 12 + 8 + jsonChunk.length + 8 + binary.length;
  const glb = Buffer.alloc(totalLength);
  glb.write('glTF', 0, 'ascii');
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(totalLength, 8);
  glb.writeUInt32LE(jsonChunk.length, 12);
  glb.writeUInt32LE(0x4e4f534a, 16);
  jsonChunk.copy(glb, 20);
  const binaryHeader = 20 + jsonChunk.length;
  glb.writeUInt32LE(binary.length, binaryHeader);
  glb.writeUInt32LE(0x004e4942, binaryHeader + 4);
  binary.copy(glb, binaryHeader + 8);
  return glb;
}

test('saves and reopens a portable project with copied model assets', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true&shell=true');
  await page.addInitScript(() => {
    if (sessionStorage.getItem('phase-5-cleared-once')) return;
    localStorage.clear();
    sessionStorage.setItem('phase-5-cleared-once', 'true');
  });
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  const objectName = inspector.getByLabel('Object name');
  await objectName.fill('Portable cube');
  await objectName.press('Tab');
  await outliner.getByRole('tab', { name: 'Assets' }).click();
  await outliner.getByLabel('Import GLB models').setInputFiles({
    name: 'Bundle prop.glb',
    mimeType: 'model/gltf-binary',
    buffer: tinyTriangleGlb(),
  });
  await expect(outliner.getByRole('listitem').filter({ hasText: 'Bundle prop' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(app).toHaveAttribute('data-project-file-status', 'modified');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export copy' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('Illustration Meadow.painterly');
  const bundlePath = testInfo.outputPath('Illustration Meadow.painterly');
  await download.saveAs(bundlePath);
  expect((await readFile(bundlePath)).subarray(0, 7).toString('ascii')).toBe('PTLYPRJ');
  await expect(app).toHaveAttribute('data-project-file-status', 'exported');
  await page.getByRole('button', { name: 'Confirm download' }).click();
  await expect(app).toHaveAttribute('data-project-file-status', 'saved');

  await page.addInitScript(() => {
    if (sessionStorage.getItem('phase-5-defaulted-once')) return;
    localStorage.clear();
    sessionStorage.setItem('phase-5-defaulted-once', 'true');
  });
  await page.reload();
  await expect(outliner.getByRole('treeitem', { name: 'Cube', exact: true })).toBeVisible();
  await outliner.getByRole('tab', { name: 'Assets' }).click();
  await expect(
    outliner.getByRole('region', { name: 'Model asset library' }).getByRole('listitem'),
  ).toHaveCount(0);
  await expect(app).toHaveAttribute('data-undo-depth', '0');

  await page.getByLabel('Open Painterly project').setInputFiles(bundlePath);
  await expect(app).toHaveAttribute('data-project-file-status', 'opened');
  await outliner.getByRole('tab', { name: 'Scene' }).click();
  await expect(
    outliner.getByRole('treeitem', { name: 'Portable cube', exact: true }),
  ).toBeVisible();
  await outliner.getByRole('tab', { name: 'Assets' }).click();
  await expect(outliner.getByRole('listitem').filter({ hasText: 'Bundle prop' })).toBeVisible();
  await expect(app).toHaveAttribute('data-undo-depth', '0');
  await expect(page.getByRole('alert')).toHaveCount(0);

  await page.reload();
  await expect(app).toHaveAttribute('data-project-source', 'recovery');
  await expect(
    outliner.getByRole('treeitem', { name: 'Portable cube', exact: true }),
  ).toBeVisible();
  await outliner.getByRole('tab', { name: 'Assets' }).click();
  await expect(outliner.getByRole('listitem').filter({ hasText: 'Bundle prop' })).toBeVisible();
});

test('rejects a damaged project file without replacing the open project', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const app = page.locator('.painterly-sandbox');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  await page.getByLabel('Open Painterly project').setInputFiles({
    name: 'damaged.painterly',
    mimeType: 'application/vnd.painterly-sandbox.project',
    buffer: Buffer.from('not a project'),
  });
  await expect(app).toHaveAttribute('data-project-file-status', 'error');
  await expect(page.getByRole('alert')).toContainText('truncated before its header');
  await expect(outliner.getByRole('treeitem', { name: 'Cube', exact: true })).toBeVisible();
});
