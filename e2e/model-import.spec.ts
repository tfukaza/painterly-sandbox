import { expect, test } from '@playwright/test';

function tinyTriangleGlb(): Buffer {
  const json = JSON.stringify({
    asset: { version: '2.0', generator: 'Painterly Sandbox e2e' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{
      name: 'Triangle',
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
  const positions = new Float32Array(binary.buffer, binary.byteOffset, 9);
  positions.set([-1, 0, 0, 1, 0, 0, 0, 1, 0]);
  const indices = new Uint16Array(binary.buffer, binary.byteOffset + 36, 3);
  indices.set([0, 1, 2]);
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

test('imports a project-owned GLB, places it, and restores it from recovery', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const assetBrowser = page.getByRole('complementary', { name: 'Project assets' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await assetBrowser.getByLabel('Import assets').setInputFiles({
    name: 'Tiny Arch.glb',
    mimeType: 'model/gltf-binary',
    buffer: tinyTriangleGlb(),
  });
  const modelAsset = assetBrowser.getByRole('listitem').filter({ hasText: 'Tiny Arch' });
  await expect(modelAsset).toBeVisible();
  await expect(page.locator('.placement-banner')).toContainText('Place Tiny Arch');
  await expect(app).toHaveAttribute('data-viewport-tool', 'place');

  await modelAsset.getByRole('button', { name: 'Select model Tiny Arch' }).dblclick();
  await expect(page.locator('.placement-banner')).toHaveCount(0);
  const instance = outliner.getByRole('treeitem', { name: 'Tiny Arch', exact: true });
  await expect(instance).toBeVisible();
  await expect(app).toHaveAttribute('data-viewport-tool', 'move');
  await expect(app).toHaveAttribute('data-undo-label', 'Place scene object');
  await expect(page.getByRole('alert')).toHaveCount(0);

  await instance.click();
  await expect(
    inspector.locator('.inspector-readout').filter({ hasText: 'Source' }),
  ).toContainText('Tiny Arch');
  const positionX = inspector.getByRole('spinbutton', { name: 'Object position X' });
  await positionX.fill('3.5');
  await positionX.press('Tab');
  await instance.click();
  await page.keyboard.press('Control+d');
  await expect(
    outliner.getByRole('treeitem', { name: 'Tiny Arch copy', exact: true }),
  ).toBeVisible();

  await page.waitForTimeout(500);
  await page.reload();
  await expect(
    outliner.getByRole('treeitem', { name: 'Tiny Arch', exact: true }),
  ).toBeVisible();
  await expect(
    outliner.getByRole('treeitem', { name: 'Tiny Arch copy', exact: true }),
  ).toBeVisible();
  await expect(assetBrowser.getByRole('listitem').filter({ hasText: 'Tiny Arch' })).toBeVisible();
});

test('commits valid files from a mixed batch and rejects duplicate payloads', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const app = page.locator('.painterly-sandbox');
  const importControl = page.getByLabel('Import assets');
  await importControl.setInputFiles([
    {
      name: 'external.gltf',
      mimeType: 'model/gltf+json',
      buffer: Buffer.from('{"asset":{"version":"2.0"}}'),
    },
    {
      name: 'Tiny Plaza.glb',
      mimeType: 'model/gltf-binary',
      buffer: tinyTriangleGlb(),
    },
  ]);
  await expect(page.getByRole('alert')).toContainText('choose a GLB, PNG, JPEG, or WebP file');
  await page.getByRole('button', { name: 'Models', exact: true }).click();
  await expect(
    page.getByRole('list', { name: 'Project asset files' }).locator('[data-asset-kind="model"]'),
  ).toHaveCount(1);
  await expect(
    page.getByRole('list', { name: 'Project asset files' }).getByText('Tiny Plaza', { exact: true }),
  ).toBeVisible();

  await importControl.setInputFiles({
    name: 'Same geometry.glb',
    mimeType: 'model/gltf-binary',
    buffer: tinyTriangleGlb(),
  });
  await expect(page.getByRole('alert')).toContainText('already exists in this project');
  await expect(
    page.getByRole('list', { name: 'Project asset files' }).locator('[data-asset-kind="model"]'),
  ).toHaveCount(1);
});
