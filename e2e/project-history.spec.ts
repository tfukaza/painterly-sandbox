import { expect, test, type Page } from '@playwright/test';
import { PROJECT_RECOVERY_STORAGE_KEY } from './project-recovery.js';

async function blurActiveControl(page: Page): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

test('one project history spans graph and scene edits and persists one recovery document', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/?dev=true');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await expect(lab).toHaveAttribute('data-project-persistence', 'ready');
  await expect(lab).toHaveAttribute('data-undo-depth', '0');

  await page.getByRole('button', { name: 'Show Cube' }).click();
  await expect(lab).toHaveAttribute('data-editor-cube-visible', 'true');
  await page.getByRole('button', { name: 'Particles workspace' }).click();

  const contourGrass = page.getByRole('checkbox', {
    name: 'Contour grass enabled',
  });
  await contourGrass.uncheck({ force: true });
  await expect(contourGrass).not.toBeChecked();
  await expect(lab).toHaveAttribute('data-undo-depth', '2');

  await blurActiveControl(page);
  await page.keyboard.press('Control+z');
  await expect(contourGrass).toBeChecked();
  await expect(lab).toHaveAttribute('data-editor-cube-visible', 'true');
  await expect(lab).toHaveAttribute('data-redo-depth', '1');

  await page.keyboard.press('Control+z');
  await expect(lab).toHaveAttribute('data-editor-cube-visible', 'false');
  await expect(lab).toHaveAttribute('data-undo-depth', '0');

  await page.keyboard.press('Control+Shift+z');
  await page.keyboard.press('Control+Shift+z');
  await expect(lab).toHaveAttribute('data-editor-cube-visible', 'true');
  await expect(contourGrass).not.toBeChecked();

  await expect
    .poll(() =>
      page.evaluate(
        (key) => ({
          recovery: localStorage.getItem(key) !== null,
          legacyGraph: localStorage.getItem('painterly-shader:nodes:v2'),
        }),
        PROJECT_RECOVERY_STORAGE_KEY,
      ),
    )
    .toEqual({ recovery: true, legacyGraph: null });

  await page.reload();
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await expect(lab).toHaveAttribute('data-project-source', 'recovery');
  await expect(lab).toHaveAttribute('data-editor-cube-visible', 'true');
  await page.getByRole('button', { name: 'Particles workspace' }).click();
  await expect(contourGrass).not.toBeChecked();
  await expect(lab).toHaveAttribute('data-undo-depth', '0');

  await page.getByRole('button', { name: 'Reset all', exact: true }).click();
  await expect(lab).toHaveAttribute('data-editor-cube-visible', 'false');
  await page.getByRole('button', { name: 'Particles workspace' }).click();
  await expect(contourGrass).toBeChecked();
  await expect(lab).toHaveAttribute('data-undo-label', 'Reset project');
  await expect(lab).toHaveAttribute('data-undo-depth', '1');
  await blurActiveControl(page);
  await page.keyboard.press('Control+z');
  await expect(lab).toHaveAttribute('data-editor-cube-visible', 'true');
  await expect(contourGrass).not.toBeChecked();
});
