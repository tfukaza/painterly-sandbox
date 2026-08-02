import path from 'node:path';
import { expect, test } from '@playwright/test';

test('a source-only model renders only after import and accepts an authored material', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (/\.(?:glb|gltf)(?:$|\?)/i.test(request.url())) modelRequests.push(request.url());
  });

  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(app).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  expect(modelRequests).toEqual([]);
  await expect(
    outliner.getByRole('treeitem', { name: 'blue-stripe-silver', exact: true }),
  ).toHaveCount(0);

  await outliner.getByRole('tab', { name: 'Assets' }).click();
  await outliner.getByLabel('Import GLB models').setInputFiles(
    path.resolve('source-assets/import-library/models/blue-stripe-silver.glb'),
  );
  await expect(
    outliner.getByRole('listitem').filter({ hasText: 'blue-stripe-silver' }),
  ).toBeVisible();
  await expect(page.locator('.placement-banner')).toContainText('Place blue-stripe-silver');

  const canvas = page.getByLabel('Rendered terrain preview');
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error('Viewport canvas has no bounds.');
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);

  await outliner.getByRole('tab', { name: 'Scene' }).click();
  const instance = outliner.getByRole('treeitem', {
    name: 'blue-stripe-silver',
    exact: true,
  });
  await expect(instance).toBeVisible();
  await instance.click();

  const materialSlot = inspector.getByLabel('Material for slot 1');
  await materialSlot.selectOption({ label: 'Painterly specular' });
  await expect(materialSlot.locator('option:checked')).toHaveText('Painterly specular');
  await inspector.getByRole('button', { name: 'Edit material slot 1' }).click();
  await expect(
    page.getByRole('region', { name: 'Painterly specular material graph' }),
  ).toBeVisible();
  await expect(page.getByRole('toolbar', { name: 'Material graph tools' })).toBeVisible();
  await expect(page.getByRole('button', { name: '＋ Add node' })).toBeVisible();

  await page.waitForTimeout(500);
  await page.reload();
  await expect(app).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await expect(instance).toBeVisible();
  await instance.click();
  await expect(inspector.getByLabel('Material for slot 1').locator('option:checked'))
    .toHaveText('Painterly specular');
});
