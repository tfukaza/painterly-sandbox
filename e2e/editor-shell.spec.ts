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
  await expect(inspector.getByRole('heading', { name: 'Inspector' })).toHaveCount(0);
  await expect(inspector.getByText('No selection', { exact: true })).toBeVisible();
  const terrainIcon = await outliner.getByRole('treeitem', { name: 'Terrain', exact: true }).locator('.outliner-disclosure .ui-icon').boundingBox();
  const cubeIcon = await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).locator('.outliner-disclosure .ui-icon').boundingBox();
  expect(terrainIcon).not.toBeNull();
  expect(cubeIcon).not.toBeNull();
  expect(Math.abs(terrainIcon!.x - cubeIcon!.x)).toBeLessThanOrEqual(1);
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');
  await expect(app).toHaveAttribute('data-asset-editor-collapsed', 'true');
  await expect(page.getByRole('region', { name: 'Node graph' })).toHaveCount(0);

  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  await expect(app).toHaveAttribute('data-selection', 'object:default-cube');
  await expect(inspector.getByLabel('Object name')).toHaveValue('Cube');
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');

  await expect(inspector.getByRole('group', { name: 'Transform tool' })).toHaveCount(0);
  await viewport.getByRole('button', { name: 'Move tool' }).click();
  await expect(app).toHaveAttribute('data-viewport-tool', 'move');
  await expect(viewport.getByRole('button', { name: 'Move tool' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(app).toHaveAttribute('data-viewport-tool', 'select');
  await expect(viewport.getByRole('button', { name: 'Select tool' })).toHaveAttribute('aria-pressed', 'true');
  await expect(app).toHaveAttribute('data-selection', 'object:default-cube');

  await assetBrowser
    .getByRole('button', { name: 'Select material IBR Glossy' })
    .dblclick();
  const materialEditor = page.getByRole('region', {
    name: 'IBR Glossy material graph',
  });
  await expect(materialEditor).toBeVisible();
  await expect(app).toHaveAttribute('data-asset-editor', 'material');
  await expect(app).toHaveAttribute('data-selection', 'object:default-cube');
  await expect(viewport).toBeVisible();

  await page.getByRole('button', { name: 'Collapse asset editor' }).click();
  await expect(app).toHaveAttribute('data-asset-editor-collapsed', 'true');
  await expect(viewport).toBeVisible();
  await page.getByRole('button', { name: 'Expand asset editor' }).click();
  await expect(app).toHaveAttribute('data-asset-editor-collapsed', 'false');
  await expect(materialEditor).toBeVisible();
  await page.getByRole('button', { name: 'Close asset editor' }).click();
  await expect(app).toHaveAttribute('data-asset-editor', 'closed');
  await expect(app).toHaveAttribute('data-selection', 'object:default-cube');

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
  await expect(positionX).toHaveValue('12.5');
  await page.keyboard.press('Meta+z');
  await expect(positionX).toHaveValue(initialPosition);

  await outliner.getByRole('treeitem', { name: 'Terrain', exact: true }).click();
  await expect(inspector.getByRole('heading', { name: 'Terrain', exact: true })).toBeVisible();
  await expect(inspector.getByRole('button', { name: 'Sculpt', exact: true })).toBeVisible();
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
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(assets.getByLabel('Import assets')).toBeVisible();
  await assets.getByRole('button', { name: 'Add asset' }).click();
  await page.getByRole('menu', { name: 'Add asset' }).getByRole('menuitem', { name: /New folder/i }).click();
  const dialog = page.getByRole('dialog', { name: 'New folder' });
  await dialog.getByLabel('Folder name').fill('Props');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(assets.getByRole('navigation', { name: 'Asset folders' }).getByRole('button', { name: 'Props', exact: true })).toBeVisible();

  await assets.getByRole('button', { name: 'Add asset' }).click();
  await page.getByRole('menu', { name: 'Add asset' }).getByRole('menuitem', { name: /New folder/i }).click();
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
  const sphereObject = outliner.getByRole('treeitem', { name: 'Sphere', exact: true });
  await expect(sphereObject).toBeVisible();
  await sphereObject.click();
  const materialSelect = inspector.getByLabel('Material for slot 1');
  const editMaterial = inspector.getByRole('button', { name: 'Edit material slot 1' });
  await expect(materialSelect).toBeVisible();
  await expect(editMaterial).toBeVisible();
  const selectBounds = await materialSelect.boundingBox();
  const editBounds = await editMaterial.boundingBox();
  expect(selectBounds).not.toBeNull();
  expect(editBounds).not.toBeNull();
  expect(selectBounds!.width).toBeGreaterThan(200);
  expect(editBounds!.y).toBeGreaterThanOrEqual(selectBounds!.y + selectBounds!.height);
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
  const renameInput = assets.getByRole('textbox', { name: 'Rename New IBR Glass material' });
  await renameInput.fill('Window Glass');
  await renameInput.press('Enter');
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
  await expect(page.getByRole('menuitem', { name: /Delete/ })).toContainText('Assigned to 2 slots');
});

test('project assets supports range selection, clipboard copies, inline rename, and a persistent list view', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const assets = page.getByRole('complementary', { name: 'Project assets' });
  await assets.getByRole('button', { name: 'Materials', exact: true }).click();
  const diffuse = assets.getByRole('button', { name: 'Select material IBR Diffuse' });
  const specular = assets.getByRole('button', { name: 'Select material IBR Specular' });
  await diffuse.click();
  await specular.click({ modifiers: ['Shift'] });
  await expect(assets.getByText('4 selected', { exact: true })).toBeVisible();

  await page.keyboard.press('Meta+c');
  await expect(assets.getByRole('button', { name: 'Paste 4 assets here' })).toBeVisible();
  await page.keyboard.press('Meta+v');
  for (const name of ['IBR Diffuse copy', 'IBR Glass copy', 'IBR Glossy copy', 'IBR Specular copy'])
    await expect(assets.getByText(name, { exact: true })).toBeVisible();

  const copiedDiffuse = assets.getByRole('button', { name: 'Select material IBR Diffuse copy' });
  await copiedDiffuse.click();
  await page.keyboard.press('F2');
  const inlineName = assets.getByRole('textbox', { name: 'Rename IBR Diffuse copy' });
  await inlineName.fill('Soft diffuse');
  await inlineName.press('Enter');
  await expect(assets.getByText('Soft diffuse', { exact: true })).toBeVisible();

  await assets.getByRole('button', { name: 'List view' }).click();
  await expect(assets.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('complementary', { name: 'Project assets' }).getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');
});

test('project assets behaves like a file explorer for selection, blank-area menus, and folder drops', async ({ page }) => {
  await page.goto('/?dev=true&shell=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const assets = page.getByRole('complementary', { name: 'Project assets' });
  const assetCanvas = assets.getByRole('list', { name: 'Project asset files' });
  await assetCanvas.dispatchEvent('contextmenu', { clientX: 700, clientY: 600 });
  const addMenu = page.getByRole('menu', { name: 'Add asset' });
  await expect(addMenu.getByRole('menuitem', { name: /New folder/ })).toBeVisible();
  await addMenu.getByRole('menuitem', { name: /New folder/ }).click();
  await page.getByRole('dialog', { name: 'New folder' }).getByLabel('Folder name').fill('Materials');
  await page.getByRole('dialog', { name: 'New folder' }).getByRole('button', { name: 'Create' }).click();
  await assets.getByRole('button', { name: 'All assets', exact: true }).click();

  const source = assets.getByRole('button', { name: 'Select material IBR Diffuse' });
  const folder = assets.getByRole('listitem').filter({ hasText: 'Materials' });
  await source.dragTo(folder.getByRole('button', { name: 'Select folder Materials' }));
  await folder.getByRole('button', { name: 'Select folder Materials' }).dblclick();
  await expect(assets.getByRole('listitem').filter({ hasText: 'IBR Diffuse' })).toBeVisible();

  await assets.getByRole('button', { name: 'Add asset' }).click();
  await addMenu.getByRole('menuitem', { name: /Material/ }).click();
  await addMenu.getByRole('menuitem', { name: 'Create IBR Glass material' }).click();
  const selected = assets.getByRole('listitem').filter({ hasText: 'New IBR Glass material' });
  await selected.getByRole('button', { name: 'Select material New IBR Glass material' }).click();
  await expect(assets.getByRole('button', { name: 'Rename New IBR Glass material' })).toBeVisible();
  await expect(assets.getByRole('button', { name: 'Delete New IBR Glass material' })).toBeEnabled();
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
