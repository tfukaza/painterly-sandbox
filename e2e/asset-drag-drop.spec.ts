import { expect, test } from '@playwright/test';

test('dragging assets to the viewport places meshes and applies materials', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const assets = page.getByRole('complementary', { name: 'Project assets' });
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const canvas = page.getByLabel('Rendered terrain preview');
  await expect(app).toHaveAttribute('data-blade-rebuilds', /[1-9]/, { timeout: 30_000 });

  await assets.getByRole('button', { name: 'Select built-in Sphere' }).dragTo(canvas, {
    targetPosition: { x: 360, y: 360 },
  });
  await expect(page.getByRole('status').filter({ hasText: 'Sphere placed.' })).toBeVisible();
  await expect(outliner.getByRole('treeitem', { name: 'Sphere', exact: true })).toBeVisible();
  await expect(app).toHaveAttribute('data-undo-label', 'Place scene object');

  for (const axis of ['X', 'Y', 'Z']) {
    const input = inspector.getByRole('spinbutton', { name: `Object scale ${axis}` });
    await input.fill('12');
    await input.press('Tab');
  }

  await assets.getByRole('button', { name: 'Select material IBR Glass' }).dragTo(canvas, {
    targetPosition: { x: 360, y: 330 },
  });
  await expect(page.getByRole('status').filter({ hasText: 'IBR Glass applied.' })).toBeVisible();
  await expect(inspector.getByLabel('Material for slot 1')).toHaveValue('material:ibr-glass');
  await expect(app).toHaveAttribute('data-undo-label', 'Assign material slot');

  await page.keyboard.press('Meta+z');
  await expect(inspector.getByLabel('Material for slot 1')).toHaveValue('material:ibr-diffuse');
});
