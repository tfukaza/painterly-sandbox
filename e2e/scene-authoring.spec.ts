import { expect, test } from '@playwright/test';

test('scene objects can be duplicated, transformed, grouped, reordered, and deleted', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(app).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });

  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  await outliner.getByRole('button', { name: 'Duplicate selection' }).click();
  const copy = outliner.getByRole('treeitem', { name: 'Cube copy', exact: true });
  await expect(copy).toBeVisible();
  await expect(inspector.getByLabel('Object name')).toHaveValue('Cube copy');

  await inspector.getByRole('button', { name: 'Rotate E' }).click();
  await expect(app).toHaveAttribute('data-viewport-tool', 'rotate');
  const rotationY = inspector.getByRole('spinbutton', { name: 'Object rotation Y' });
  await rotationY.fill('1.25');
  await rotationY.press('Tab');
  await expect(rotationY).toHaveValue('1.25');

  await outliner
    .getByRole('treeitem', { name: 'Cube', exact: true })
    .click({ modifiers: ['Shift'] });
  await outliner.getByRole('button', { name: 'Group selection', exact: true }).click();
  const group = outliner.getByRole('treeitem', { name: 'Group', exact: true });
  await expect(group).toBeVisible();
  await expect(
    outliner.getByRole('treeitem', { name: 'Cube copy', exact: true }),
  ).toHaveAttribute('aria-level', '2');

  await outliner.getByRole('button', { name: 'Move object up' }).click();
  await outliner.getByRole('button', { name: 'Ungroup selection', exact: true }).click();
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

test('fresh projects expose only terrain and the lightweight cube', async ({ page }) => {
  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  await expect(app).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });

  await expect(outliner.getByLabel('Built-in object catalog')).toHaveCount(0);
  await expect(outliner.getByRole('treeitem', { name: 'Terrain', exact: true })).toBeVisible();
  await expect(outliner.getByRole('treeitem', { name: 'Cube', exact: true })).toBeVisible();
  await expect(outliner.locator('[data-scene-object-id]')).toHaveCount(1);
  await expect(
    outliner.getByText('Import a GLB to add reusable model assets.'),
  ).toBeVisible();
});
