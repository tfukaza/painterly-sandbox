import { expect, test } from '@playwright/test';

test('editor shell keeps selection, inspection, and asset editing independent', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const viewport = page.getByRole('region', { name: 'Terrain preview' });
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const assetBrowser = page.getByRole('complementary', { name: 'Project assets' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(outliner).toBeVisible({ timeout: 30_000 });
  await expect(viewport).toBeVisible();
  await expect(inspector).toBeVisible();
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');
  await expect(app).toHaveAttribute('data-asset-editor-collapsed', 'true');
  await expect(page.getByRole('region', { name: 'Node graph' })).toHaveCount(0);

  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  await expect(app).toHaveAttribute('data-selection', 'object:editor-cube');
  await expect(inspector.getByLabel('Object name')).toHaveValue('Cube');
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');

  await inspector.getByRole('button', { name: 'Move W' }).click();
  await expect(app).toHaveAttribute('data-viewport-tool', 'move');
  await page.keyboard.press('Escape');
  await expect(app).toHaveAttribute('data-viewport-tool', 'select');
  await expect(app).toHaveAttribute('data-selection', 'object:editor-cube');

  await assetBrowser
    .getByRole('button', { name: 'Select material IBR Glossy' })
    .dblclick();
  const materialEditor = page.getByRole('region', {
    name: 'IBR Glossy material graph',
  });
  await expect(materialEditor).toBeVisible();
  await expect(app).toHaveAttribute('data-asset-editor', 'material');
  await expect(app).toHaveAttribute('data-selection', 'object:editor-cube');
  await expect(viewport).toBeVisible();

  await page.getByRole('button', { name: 'Collapse asset editor' }).click();
  await expect(app).toHaveAttribute('data-asset-editor-collapsed', 'true');
  await expect(viewport).toBeVisible();
  await page.getByRole('button', { name: 'Expand asset editor' }).click();
  await expect(app).toHaveAttribute('data-asset-editor-collapsed', 'false');
  await expect(materialEditor).toBeVisible();
  await page.getByRole('button', { name: 'Close asset editor' }).click();
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');
  await expect(app).toHaveAttribute('data-selection', 'object:editor-cube');

  await page.getByRole('button', { name: 'Build workspace' }).click();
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
  await expect(inspector.getByRole('heading', { name: 'Terrain' })).toBeVisible();
  await expect(inspector.getByRole('button', { name: 'raise' })).toBeVisible();
  await expect(inspector.getByLabel('Object name')).toHaveCount(0);
});

test('project assets creates all four IBR material surfaces from one menu', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const assetBrowser = page.getByRole('complementary', { name: 'Project assets' });
  await assetBrowser.getByRole('button', { name: 'Add asset' }).click();
  const menu = page.getByRole('menu', { name: 'Add asset' });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: /Material/ }).click();
  for (const name of ['IBR Diffuse', 'IBR Specular', 'IBR Glossy', 'IBR Glass']) {
    await expect(menu.getByRole('menuitem', { name: `Create ${name} material` })).toBeVisible();
  }
  await menu.getByRole('menuitem', { name: 'Create IBR Glass material' }).click();
  await expect(assetBrowser.getByText('New IBR Glass material', { exact: true })).toBeVisible();
  await expect(app).toHaveAttribute('data-asset-editor', 'material');
});

test('project assets creates folders and exposes built-in meshes from Add', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const assets = page.getByRole('complementary', { name: 'Project assets' });
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  await expect(assets.getByLabel('Import assets')).toBeVisible();
  await assets.getByRole('button', { name: 'Add asset' }).click();
  await page.getByRole('menu', { name: 'Add asset' }).getByRole('menuitem', { name: /Folder/ }).click();
  const dialog = page.getByRole('dialog', { name: 'New folder' });
  await dialog.getByLabel('Folder name').fill('Props');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(assets.getByRole('navigation', { name: 'Asset folders' }).getByRole('button', { name: 'Props', exact: true })).toBeVisible();

  await assets.getByRole('button', { name: 'Add asset' }).click();
  await page.getByRole('menu', { name: 'Add asset' }).getByRole('menuitem', { name: /Folder/ }).click();
  await page.getByRole('dialog', { name: 'New folder' }).getByLabel('Folder name').fill('Materials');
  await page.getByRole('dialog', { name: 'New folder' }).getByRole('button', { name: 'Create' }).click();
  const breadcrumbs = assets.getByRole('navigation', { name: 'Current asset folder' });
  await expect(breadcrumbs.getByRole('button', { name: 'Assets', exact: true })).toBeVisible();
  await expect(breadcrumbs.getByRole('button', { name: 'Props', exact: true })).toBeVisible();
  await expect(breadcrumbs.getByRole('button', { name: 'Materials', exact: true })).toHaveAttribute('aria-current', 'page');
  await breadcrumbs.getByRole('button', { name: 'Props', exact: true }).click();

  await assets.getByRole('button', { name: 'Built-in', exact: true }).click();
  for (const name of ['Cube', 'Sphere', 'Cylinder'])
    await expect(assets.getByRole('button', { name: `Select built-in ${name}` })).toBeVisible();
  const sphere = assets.getByRole('button', { name: 'Select built-in Sphere' });
  await sphere.click();
  await expect(outliner.getByRole('treeitem', { name: 'Sphere', exact: true })).toHaveCount(0);
  await sphere.dblclick();
  await expect(outliner.getByRole('treeitem', { name: 'Sphere', exact: true })).toBeVisible();
});

test('project asset context menus rename assets and explain blocked deletion', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const assets = page.getByRole('complementary', { name: 'Project assets' });
  await assets.getByRole('button', { name: 'Add asset' }).click();
  const addMenu = page.getByRole('menu', { name: 'Add asset' });
  await addMenu.getByRole('menuitem', { name: /Material/ }).click();
  await addMenu.getByRole('menuitem', { name: 'Create IBR Glass material' }).click();
  const created = assets.getByRole('listitem').filter({ hasText: 'New IBR Glass material' });
  await created.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Rename', exact: true }).click();
  const renameDialog = page.getByRole('dialog', { name: 'Rename material' });
  await renameDialog.getByLabel('Asset name').fill('Window Glass');
  await renameDialog.getByRole('button', { name: 'Rename' }).click();
  const renamed = assets.getByRole('listitem').filter({ hasText: 'Window Glass' });
  await expect(renamed).toBeVisible();
  await renamed.click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Delete/ }).click();
  await expect(renamed).toHaveCount(0);
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');

  await assets.getByRole('button', { name: 'Built-in', exact: true }).click();
  await assets.getByRole('button', { name: 'Select built-in Sphere' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Add at origin' }).click();
  await assets.getByRole('button', { name: 'Materials', exact: true }).click();
  const diffuse = assets.getByRole('listitem').filter({ hasText: 'IBR Diffuse' });
  await diffuse.click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: /Delete/ })).toBeDisabled();
  await expect(page.getByRole('menuitem', { name: /Delete/ })).toContainText('Assigned to 1 slot');
});

test('outliner visibility is a project command with undo', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const showCube = page.getByRole('button', { name: 'Show Cube' });
  await showCube.click();
  await expect(page.getByRole('button', { name: 'Hide Cube' })).toBeVisible();
  await expect(app).toHaveAttribute('data-undo-label', 'Show scene object');
  await page.keyboard.press('Meta+z');
  await expect(page.getByRole('button', { name: 'Show Cube' })).toBeVisible();
});

test('scene object commands live in a custom context menu', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  await expect(outliner.getByRole('heading', { name: 'Scene' })).toHaveClass(/visually-hidden/);
  await expect(outliner.getByLabel('Scene object actions')).toHaveCount(0);

  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Cube actions' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /Duplicate/ })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /Delete/ })).toBeVisible();
  await menu.getByRole('menuitem', { name: /Duplicate/ }).click();
  await expect(outliner.getByRole('treeitem', { name: 'Cube copy', exact: true })).toBeVisible();

  await outliner.getByRole('treeitem', { name: 'Cube copy', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Delete/ }).click();
  await expect(outliner.getByRole('treeitem', { name: 'Cube copy', exact: true })).toHaveCount(0);
});
