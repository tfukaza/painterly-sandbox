import { expect, test } from '@playwright/test';

test('viewport exposes engine camera navigation without mutating the project', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  const canvas = page.getByLabel('Rendered terrain preview');
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  const status = page.getByLabel('Editor status').locator('output');
  await expect(app).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(canvas).toHaveAttribute('tabindex', '0');
  await expect(canvas).toHaveAttribute('aria-keyshortcuts', 'F Home');
  await expect(page.locator('#viewport-camera-help')).toContainText('Shift+drag pan');

  const cube = outliner.getByRole('treeitem', { name: 'Cube', exact: true });
  // The starter cube is intentionally hidden. Hidden targets should report the
  // no-op, then become frameable as soon as project visibility is enabled.
  await cube.dblclick();
  await expect(status).toHaveText('No visible scene selection to frame.');
  await cube.getByRole('button', { name: 'Show Cube' }).click();
  await cube.dblclick();
  await expect(status).toHaveText('Framed object.');
  await expect(app).toHaveAttribute('data-selection', /object:default-cube/);

  await canvas.focus();
  await page.keyboard.press('f');
  await expect(status).toHaveText('Framed 1 object.');
  await page.keyboard.press('Home');
  await expect(status).toHaveText('Framed all visible scene content.');

  await page.keyboard.press('Escape');
  await expect(app).toHaveAttribute('data-viewport-tool', 'select');
  const canvasBounds = await canvas.boundingBox();
  if (!canvasBounds) throw new Error('Viewport canvas has no bounds.');
  const center = {
    x: canvasBounds.x + canvasBounds.width * 0.55,
    y: canvasBounds.y + canvasBounds.height * 0.5,
  };

  await page.mouse.move(center.x, center.y);
  await page.mouse.down({ button: 'right' });
  await expect(canvas).toHaveAttribute('data-camera-navigation', 'fly');
  await page.keyboard.down('w');
  await page.waitForTimeout(180);
  await expect(app).toHaveAttribute('data-viewport-tool', 'select');
  await page.keyboard.up('w');
  await page.keyboard.press('e');
  await page.keyboard.press('r');
  await expect(app).toHaveAttribute('data-viewport-tool', 'select');
  await page.mouse.up({ button: 'right' });
  await expect(canvas).not.toHaveAttribute('data-camera-navigation', 'fly');

  await page.keyboard.press('w');
  await expect(app).toHaveAttribute('data-viewport-tool', 'move');
  await page.keyboard.press('e');
  await expect(app).toHaveAttribute('data-viewport-tool', 'rotate');
  await page.keyboard.press('r');
  await expect(app).toHaveAttribute('data-viewport-tool', 'scale');

  const fileStatus = await app.getAttribute('data-project-file-status');
  const selection = await app.getAttribute('data-selection');
  await page.mouse.move(center.x, center.y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(center.x + 80, center.y + 35, { steps: 4 });
  await page.mouse.up({ button: 'middle' });
  await expect(app).toHaveAttribute('data-project-file-status', fileStatus ?? 'ready');
  await expect(app).toHaveAttribute('data-selection', selection ?? '');

  await page.getByRole('button', { name: 'Terrain workspace' }).click();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await inspector.getByRole('button', { name: 'Sculpt' }).click();
  await inspector.getByRole('button', { name: 'raise' }).click();
  const terrainStatus = await app.getAttribute('data-project-file-status');
  await page.keyboard.down('Shift');
  await page.mouse.move(center.x, center.y);
  await page.mouse.down({ button: 'left' });
  await page.mouse.move(center.x + 70, center.y + 30, { steps: 4 });
  await page.mouse.up({ button: 'left' });
  await page.keyboard.up('Shift');
  await expect(app).toHaveAttribute(
    'data-project-file-status',
    terrainStatus ?? 'ready',
  );
});

test('camera focus shortcuts stay inactive while editing fields', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const app = page.locator('.painterly-sandbox');
  await expect(app).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  const outliner = page.getByRole('complementary', { name: 'Outliner' });
  await outliner.getByRole('treeitem', { name: 'Cube', exact: true }).click();
  const name = page.getByRole('complementary', { name: 'Inspector' })
    .getByLabel('Object name');
  await name.focus();
  await page.keyboard.press('f');
  await expect(name).toHaveValue(/f/);
  await expect(page.getByLabel('Editor status').locator('output')).not.toContainText('Framed');
});
