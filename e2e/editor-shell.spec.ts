import { expect, test } from '@playwright/test';

test('editor shell keeps selection, inspection, and asset editing independent', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const viewport = page.getByRole('region', { name: 'Terrain preview' });
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(app).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await expect(viewport).toBeVisible();
  await expect(outliner).toBeVisible();
  await expect(inspector).toBeVisible();
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');
  await expect(app).toHaveAttribute('data-asset-editor-collapsed', 'true');
  await expect(page.getByRole('region', { name: 'Node graph' })).toHaveCount(0);

  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  await expect(app).toHaveAttribute('data-selection', 'object:editor-cube');
  await expect(inspector.getByLabel('Object name')).toHaveValue('Cube');
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');

  await outliner
    .getByRole('treeitem', { name: 'Specular sphere', exact: true })
    .click({ modifiers: ['Shift'] });
  await expect(app).toHaveAttribute(
    'data-selection',
    'object:editor-cube,object:specular-sphere',
  );
  await expect(inspector.getByLabel('Selection summary')).toHaveText(
    '2 items selected',
  );

  await outliner
    .getByRole('treeitem', { name: 'Cube', exact: true })
    .click({ modifiers: ['Meta'] });
  await expect(app).toHaveAttribute('data-selection', 'object:specular-sphere');

  await inspector.getByRole('button', { name: 'Move W' }).click();
  await expect(app).toHaveAttribute('data-viewport-tool', 'move');
  await page.keyboard.press('Escape');
  await expect(app).toHaveAttribute('data-viewport-tool', 'select');
  await expect(app).toHaveAttribute('data-selection', 'object:specular-sphere');

  await inspector.getByRole('button', { name: 'Edit material slot 1' }).click();
  const materialEditor = page.getByRole('region', { name: /material editor/i });
  await expect(materialEditor).toBeVisible();
  await expect(app).toHaveAttribute('data-asset-editor', 'material');
  await expect(app).toHaveAttribute('data-selection', 'object:specular-sphere');
  await expect(viewport).toBeVisible();

  await page.getByRole('button', { name: 'Collapse asset editor' }).click();
  await expect(materialEditor).toHaveCount(0);
  await expect(viewport).toBeVisible();
  await page.getByRole('button', { name: 'Expand asset editor' }).click();
  await expect(materialEditor).toBeVisible();
  await page.getByRole('button', { name: 'Close asset editor' }).click();
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');
  await expect(app).toHaveAttribute('data-selection', 'object:specular-sphere');

  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  const objectName = inspector.getByLabel('Object name');
  await objectName.fill('Hero cube');
  await objectName.press('Tab');
  await expect(outliner.getByRole('treeitem', { name: 'Hero cube' })).toBeVisible();

  const positionX = inspector.getByRole('spinbutton', {
    name: 'Object position X',
  });
  const initialPosition = await positionX.inputValue();
  await positionX.fill('12.5');
  await positionX.press('Tab');
  await expect(app).toHaveAttribute('data-editor-cube-position', /12\.5,/);
  await page.keyboard.press('Meta+z');
  await expect(positionX).toHaveValue(initialPosition);

  await outliner.getByRole('treeitem', { name: 'Terrain', exact: true }).click();
  await expect(inspector.getByText('Terrain is selectable but cannot be transformed.')).toBeVisible();
  await expect(inspector.getByLabel('Object name')).toHaveCount(0);
});

test('outliner visibility is a project command with undo', async ({ page }) => {
  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  await expect(app).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  const showSphere = page.getByRole('button', { name: 'Show Specular sphere' });
  await showSphere.click();
  await expect(page.getByRole('button', { name: 'Hide Specular sphere' })).toBeVisible();
  await expect(app).toHaveAttribute('data-undo-label', 'Show scene object');
  await page.keyboard.press('Meta+z');
  await expect(page.getByRole('button', { name: 'Show Specular sphere' })).toBeVisible();
});
