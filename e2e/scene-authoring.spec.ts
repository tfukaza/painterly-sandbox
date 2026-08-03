import { expect, test } from '@playwright/test';
import { PROJECT_RECOVERY_STORAGE_KEY } from './project-recovery.js';

test('scene objects can be duplicated, transformed, grouped, reordered, and deleted', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const viewport = page.getByRole('region', { name: 'Terrain preview' });
  const cube = outliner.getByRole('treeitem', { name: 'Cube', exact: true });
  await cube.click({ button: 'right' });
  await page.getByRole('menu', { name: 'Cube actions' }).getByRole('menuitem', { name: /Duplicate/ }).click();
  const copy = outliner.getByRole('treeitem', { name: 'Cube copy', exact: true });
  await expect(copy).toBeVisible();
  await expect(inspector.getByLabel('Object name')).toHaveValue('Cube copy');

  await viewport.getByRole('button', { name: 'Rotate tool' }).click();
  await expect(app).toHaveAttribute('data-viewport-tool', 'rotate');
  const rotationY = inspector.getByRole('spinbutton', { name: 'Object rotation Y' });
  await rotationY.fill('1.25');
  await rotationY.press('Tab');
  await expect(rotationY).toHaveValue('1.25');

  await cube.click({ modifiers: ['Shift'] });
  await cube.click({ button: 'right' });
  await page.getByRole('menu', { name: 'Cube actions' }).getByRole('menuitem', { name: 'Group selection' }).click();
  const group = outliner.getByRole('treeitem', { name: 'Group', exact: true });
  await expect(group).toBeVisible();
  await expect(
    outliner.getByRole('treeitem', { name: 'Cube copy', exact: true }),
  ).toHaveAttribute('aria-level', '2');

  await group.click({ button: 'right' });
  await page.getByRole('menu', { name: 'Group actions' }).getByRole('menuitem', { name: 'Move up' }).click();
  await group.click({ button: 'right' });
  await page.getByRole('menu', { name: 'Group actions' }).getByRole('menuitem', { name: 'Ungroup' }).click();
  await expect(group).toHaveCount(0);
  await expect(copy).toBeVisible();

  await copy.click();
  await page.keyboard.press('Control+d');
  await expect(
    outliner.getByRole('treeitem', { name: 'Cube copy copy', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(
    outliner.getByRole('treeitem', { name: 'Cube copy copy', exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(
    outliner.getByRole('treeitem', { name: 'Cube copy copy', exact: true }),
  ).toBeVisible();
});

test('fresh projects expose terrain, the lightweight cube, and a reflection probe', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  await expect(outliner.getByLabel('Built-in object catalog')).toHaveCount(0);
  await expect(outliner.getByRole('treeitem', { name: 'Terrain', exact: true })).toBeVisible();
  await expect(outliner.getByRole('treeitem', { name: 'Cube', exact: true })).toBeVisible();
  await expect(outliner.getByRole('treeitem', { name: 'Reflection Probe', exact: true })).toBeVisible();
  await expect(outliner.locator('[data-scene-object-id]')).toHaveCount(3);
  const assets = page.getByRole('complementary', { name: 'Project assets' });
  await assets.getByRole('button', { name: 'Models', exact: true }).click();
  for (const name of ['Cube', 'Sphere', 'Cylinder'])
    await expect(assets.getByRole('button', { name: `Select built-in ${name}` })).toBeVisible();
});

test('authored reflection sources can be resized, assigned, recovered, undone, and deleted', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(app).toHaveAttribute('data-project-persistence', 'ready');

  await outliner.getByRole('button', { name: 'Sphere Probe' }).click();
  await inspector.getByLabel('Object name').fill('Courtyard Probe');
  await inspector.getByLabel('Object name').press('Tab');
  await inspector.getByLabel('Reflection probe radius').fill('42');
  await inspector.getByLabel('Reflection probe radius').press('Tab');
  await expect(outliner.getByRole('treeitem', { name: 'Courtyard Probe', exact: true })).toBeVisible();

  await outliner.getByRole('button', { name: 'Planar Mirror' }).click();
  await inspector.getByLabel('Object name').fill('Lake Mirror');
  await inspector.getByLabel('Object name').press('Tab');
  await inspector.getByLabel('Planar reflection width').fill('12');
  await inspector.getByLabel('Planar reflection width').press('Tab');
  await inspector.getByLabel('Planar reflection height').fill('6');
  await inspector.getByLabel('Planar reflection height').press('Tab');

  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  const source = inspector.getByLabel('Reflection Source');
  await source.selectOption({ label: 'Lake Mirror · planar' });
  await expect(source.locator('option:checked')).toHaveText('Lake Mirror · planar');

  await expect.poll(() => page.evaluate(
    (key) => localStorage.getItem(key) !== null,
    PROJECT_RECOVERY_STORAGE_KEY,
  )).toBe(true);
  await page.reload();
  await expect(app).toHaveAttribute('data-project-persistence', 'ready');
  await expect(app).toHaveAttribute('data-project-source', 'recovery');

  await outliner.getByRole('treeitem', { name: 'Courtyard Probe', exact: true }).click();
  await expect(inspector.getByLabel('Reflection probe radius')).toHaveValue('42');
  await outliner.getByRole('treeitem', { name: 'Lake Mirror', exact: true }).click();
  await expect(inspector.getByLabel('Planar reflection width')).toHaveValue('12');
  await expect(inspector.getByLabel('Planar reflection height')).toHaveValue('6');
  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  await expect(inspector.getByLabel('Reflection Source').locator('option:checked')).toHaveText(
    'Lake Mirror · planar',
  );

  await outliner.getByRole('treeitem', { name: 'Lake Mirror', exact: true }).click();
  await page.keyboard.press('Delete');
  await expect(outliner.getByRole('treeitem', { name: 'Lake Mirror', exact: true })).toHaveCount(0);
  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  await expect(inspector.getByLabel('Reflection Source').locator('option:checked')).toHaveText('Automatic');

  await page.keyboard.press('Control+z');
  await expect(outliner.getByRole('treeitem', { name: 'Lake Mirror', exact: true })).toBeVisible();
  await expect(inspector.getByLabel('Reflection Source').locator('option:checked')).toHaveText(
    'Lake Mirror · planar',
  );

  await outliner.getByRole('treeitem', { name: 'Courtyard Probe', exact: true }).click();
  await page.keyboard.press('Delete');
  await expect(outliner.getByRole('treeitem', { name: 'Courtyard Probe', exact: true })).toHaveCount(0);
  await expect(outliner.getByRole('treeitem', { name: 'Reflection Probe', exact: true })).toBeVisible();
});
