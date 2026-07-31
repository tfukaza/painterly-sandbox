import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const meadowPreset = JSON.parse(
  readFileSync(new URL('../src/ui/graph/presets/meadow.json', import.meta.url), 'utf8'),
) as {
  nodeConfig: {
    nodes: Array<Record<string, unknown> & { kind: string }>;
    edges: unknown[];
  };
};
const outputOnlyGraph = structuredClone(meadowPreset.nodeConfig);
outputOnlyGraph.nodes = outputOnlyGraph.nodes.filter((node) => node.kind === 'output');
outputOnlyGraph.edges = [];
const sortableOutputGraph = structuredClone(meadowPreset.nodeConfig);
const sortableOutputNode = sortableOutputGraph.nodes.find((node) => node.kind === 'output')!;
const sortableLayerIds = new Set(
  sortableOutputGraph.edges
    .filter((edge: any) => edge.to.node === sortableOutputNode.id && /^in-/.test(edge.to.port))
    .slice(0, 2)
    .map((edge: any) => edge.from.node),
);
sortableOutputGraph.nodes = sortableOutputGraph.nodes.filter(
  (node) => node.kind === 'output' || sortableLayerIds.has(node.id as string),
);
sortableOutputGraph.edges = sortableOutputGraph.edges.filter(
  (edge: any) =>
    edge.to.node === sortableOutputNode.id &&
    /^in-/.test(edge.to.port) &&
    sortableLayerIds.has(edge.from.node),
);
for (const node of sortableOutputGraph.nodes) {
  if (node.kind === 'output') {
    node.x = 360;
    node.y = 40;
  } else {
    node.x = 40;
    node.y = node.id === 'grass' ? 40 : 390;
  }
}

const GRAPH_STORAGE_KEY = 'painterly-shader:nodes:v2';

/**
 * Open the app with a graph document already in storage.
 *
 * Fresh sessions and "Reset all" load the Illustration Meadow preset, but these
 * specs are authored against Meadow: 29 nodes, 32 edges, one grass layer and
 * four named foliage layers. Seeding pins them to that fixture rather than to
 * whichever preset happens to be the authored default. The init script re-runs
 * on every navigation but only writes when storage is empty, so edits made
 * during a test survive a reload, while a reload after "Reset all" (which
 * clears storage) brings the fixture back.
 */
async function gotoWithGraph(page: Page, document: unknown): Promise<void> {
  await page.addInitScript(
    ({ key, seed }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed));
    },
    { key: GRAPH_STORAGE_KEY, seed: document },
  );
  await page.goto('/?dev=true');
}

const gotoMeadow = (page: Page): Promise<void> => gotoWithGraph(page, meadowPreset.nodeConfig);

/**
 * Meadow with the nodes a spec drives moved to chosen spots.
 *
 * The authored layout spreads 29 nodes over roughly 3200x2700 world px while the
 * canvas pane is ~640px wide, so most of the graph sits outside it — and nodes
 * at negative x cannot be reached at all, because the pane scrolls but never
 * past its own origin. Pointer-driven specs therefore place the handful of
 * nodes they touch themselves and park the rest far below. Only coordinates
 * change: the compiled meadow depends on nodes, params, and edges, so instance
 * counts, edge counts, and header order are the same graph either way.
 *
 * The configuration sidebar floats over the right third of the pane, so a node
 * the spec clicks or drags belongs at x 40 unless the spec calls
 * collapseSidebar first — then a second column at x 350 also fits. Keep the two
 * ends of a drag in the same row: Playwright scrolls the pane to reach a row,
 * but both ends have to be on screen at once.
 */
function meadowPlacedAt(placements: Record<string, { x: number; y: number }>): unknown {
  const graph = structuredClone(meadowPreset.nodeConfig);
  let parked = 0;
  for (const node of graph.nodes) {
    const spot = placements[node.id as string];
    if (spot) {
      node.x = spot.x;
      node.y = spot.y;
    } else {
      node.x = 40;
      node.y = 6_000 + parked++ * 60;
    }
  }
  return graph;
}

/** Frees the canvas from the configuration sidebar floating over its right third. */
async function collapseSidebar(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Collapse configuration' }).click();
  await expect(page.getByRole('button', { name: 'Open configuration' })).toBeVisible();
}

/**
 * "Reset all" restores the authored default, which is not the Meadow fixture
 * these specs run on. It does clear stored graph state, so reloading lets the
 * seed script reinstall Meadow — same "edits are gone" guarantee, on the graph
 * the surrounding assertions describe.
 */
async function resetAllToSeededGraph(page: Page): Promise<void> {
  // "Reset all" lives in the sidebar, which a canvas-driving spec may have shut.
  const opener = page.getByRole('button', { name: 'Open configuration' });
  if (await opener.isVisible()) await opener.click();
  await page.getByRole('button', { name: 'Reset all', exact: true }).click();
  await page.reload();
  await expect(page.locator('.painterly-sandbox')).toHaveAttribute('data-ready', 'true', {
    timeout: 20_000,
  });
}

async function centerOf(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

async function endpointsOf(line: Locator) {
  return line.evaluate((svg) => {
    const rect = svg.getBoundingClientRect();
    const transform = new DOMMatrixReadOnly(getComputedStyle(svg).transform);
    const numbers =
      svg
        .querySelector('path')
        ?.getAttribute('d')
        ?.match(/-?\d+(?:\.\d+)?/g)
        ?.map(Number) ?? [];
    const start = new DOMPoint(numbers[0] ?? 0, numbers[1] ?? 0).matrixTransform(transform);
    const end = new DOMPoint(numbers[6] ?? 0, numbers[7] ?? 0).matrixTransform(transform);
    const offsetX = rect.left - start.x;
    const offsetY = rect.top - start.y;
    return {
      start: { x: start.x + offsetX, y: start.y + offsetY },
      end: { x: end.x + offsetX, y: end.y + offsetY },
    };
  });
}

async function dragFromTo(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  button: 'left' | 'middle' = 'left',
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up({ button });
}

async function selectAndPlaceNode(
  page: Page,
  menuItemName: string,
  position?: { x: number; y: number },
): Promise<void> {
  await page.getByRole('button', { name: 'Add node', exact: true }).click();
  await page.getByRole('menuitem', { name: menuItemName, exact: true }).click();
  const canvas = await page.getByRole('region', { name: 'Node graph' }).boundingBox();
  expect(canvas).not.toBeNull();
  await page.mouse.click(
    position?.x ?? canvas!.x + Math.min(260, canvas!.width * 0.32),
    position?.y ?? canvas!.y + Math.min(300, canvas!.height * 0.45),
  );
}

test('node headers use generic kind names while descriptive labels remain available', async ({ page }) => {
  await gotoMeadow(page);
  await expect(page.locator('.painterly-sandbox')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });

  await expect(page.getByRole('heading', { name: 'Foliage', exact: true })).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Noise', exact: true })).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Math', exact: true })).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Flower Yellow', exact: true })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Flower Yellow enabled' })).toHaveCount(1);
});

test('meadow graph edits foliage layers and persists across reloads', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  // Ground noise and Grass share the top row for the connection drag; the two
  // nodes clicked later get their own rows for the pane to scroll down to, in
  // the column the configuration sidebar leaves alone.
  await gotoWithGraph(
    page,
    meadowPlacedAt({
      'ground-noise': { x: 40, y: 60 },
      grass: { x: 350, y: 60 },
      'flower-blue': { x: 40, y: 1_000 },
      output: { x: 40, y: 1_900 },
    }),
  );
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });

  // The current graph exposes explicit noise, ramps, models, and UV maps.
  const nodes = page.locator("[data-snapline-type='node']");
  await expect(nodes).toHaveCount(29);
  await expect(nodes.getByRole('heading')).toHaveText([
    'Grass',
    'Foliage',
    'Foliage',
    'Foliage',
    'Foliage',
    'Output',
    'Blade model',
    'Blade material',
    'Vector map',
    'Noise',
    'Color ramp',
    'Noise',
    'Color ramp',
    'Color adjust',
    'Noise',
    'Foliage model',
    'UV map',
    'Foliage model',
    'UV map',
    'Foliage model',
    'UV map',
    'Foliage model',
    'UV map',
    'Math',
    'Math',
    'Noise',
    'Math',
    'Random field',
    'Math',
  ]);
  const lines = page.locator("[data-snapline-type='connector-line']");
  await expect(lines).toHaveCount(32);
  await expect(lab).toHaveAttribute('data-flower-instances', '196');

  // Disabled state still persists for an authored layer that is not currently connected to Output.
  await page.getByRole('checkbox', { name: 'Flower Blue enabled' }).uncheck();
  await expect(lab).toHaveAttribute('data-flower-instances', '196', { timeout: 10_000 });

  // The graph document persists (localStorage) across reloads.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect(lab).toHaveAttribute('data-flower-instances', '196', { timeout: 10_000 });
  await expect(page.getByRole('checkbox', { name: 'Flower Blue enabled' })).not.toBeChecked();

  // Reset discards the edit and restores the authored graph.
  await resetAllToSeededGraph(page);
  await expect(lab).toHaveAttribute('data-flower-instances', '196', { timeout: 10_000 });
  await expect(page.getByRole('checkbox', { name: 'Flower Blue enabled' })).toBeChecked();

  // A new typed connection: ground noise into the grass scale port. Grass sits
  // in the right-hand column, so the sidebar has to move off the canvas first.
  await collapseSidebar(page);
  const groundNode = nodes.filter({ has: page.getByLabel('Ground noise preview', { exact: true }) }).first();
  const grassScaleNode = nodes.filter({ has: page.getByRole('heading', { name: 'Grass', exact: true }) }).first();
  const patchesOut = groundNode.locator("[data-snapline-name='field-out']");
  const scaleIn = grassScaleNode.locator("[data-snapline-name='scale']");
  await dragFromTo(page, await centerOf(patchesOut), await centerOf(scaleIn));
  await expect(lines).toHaveCount(33);

  // View mode cycles through both split orientations and preview-only.
  const workspace = page.locator('.workspace');
  const viewport = page.getByRole('region', { name: 'Terrain preview' });
  const viewModeButton = viewport.getByRole('button', { name: 'Cycle view mode' });
  await expect(viewModeButton).toBeVisible();
  await expect(page.locator('.painterly-sandbox-header').getByRole('button', { name: 'Cycle view mode' })).toHaveCount(0);
  await expect(workspace).toHaveAttribute('data-view-mode', 'vertical');
  await viewModeButton.click();
  await expect(workspace).toHaveAttribute('data-view-mode', 'horizontal');
  await expect(page.locator('.viewport canvas')).toBeVisible();
  await expect(nodes).toHaveCount(29);
  await viewModeButton.click();
  await expect(workspace).toHaveAttribute('data-view-mode', 'preview');
  await expect(page.locator('.node-canvas')).toBeHidden();
  await expect(page.locator('.viewport canvas')).toBeVisible();
  await viewModeButton.click();
  await expect(workspace).toHaveAttribute('data-view-mode', 'vertical');
  await expect(page.locator('.node-canvas')).toBeVisible();

  // Output inputs are managed explicitly: + appends a row, ✕ removes one.
  // Removing a connected row unplugs that layer from the meadow. This block
  // runs last on purpose: the + button sits below the fold, so clicking it
  // makes Playwright scroll the canvas container, which shifts every node's
  // screen position and would break coordinate-based drags after it.
  const outputNode = nodes.filter({ has: page.getByRole('heading', { name: 'Output' }) }).first();
  const layerRows = outputNode.locator("[data-snapline-name^='in-']");
  await expect(layerRows).toHaveCount(6);
  await outputNode.getByRole('button', { name: '+ layer' }).click();
  await expect(layerRows).toHaveCount(7);
  await outputNode.getByRole('button', { name: 'Remove layer input 7' }).click();
  await expect(layerRows).toHaveCount(6);
  await outputNode.getByRole('button', { name: 'Remove layer input 1' }).click();
  await expect(layerRows).toHaveCount(5);
  await expect(lines).toHaveCount(32);
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .toBe(0);

  // Leave a clean slate for other tests before checking console health.
  // Reset drops the extra scale edge (its stale line is swept) and re-adds
  // the grass layer edge removed above: back to the default 32.
  await resetAllToSeededGraph(page);
  await expect(lines).toHaveCount(32);
  await expect(lab).toHaveAttribute('data-flower-instances', '196', { timeout: 10_000 });
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .toBeGreaterThan(1000);
  await page.waitForTimeout(600);
  expect(consoleErrors).toEqual([]);
});

test('output layers sort on drop while connected lines follow the live drag', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/?dev=true');
  await page.evaluate((document) => {
    localStorage.setItem('painterly-shader:nodes:v2', JSON.stringify(document));
  }, sortableOutputGraph);
  await page.reload();
  await expect(page.locator('.painterly-sandbox')).toHaveAttribute('data-ready', 'true', {
    timeout: 20_000,
  });
  await page.getByRole('button', { name: 'Collapse configuration' }).click();

  const output = page
    .locator("[data-snapline-type='node']")
    .filter({ has: page.getByRole('heading', { name: 'Output', exact: true }) });
  const rows = output.locator('[data-output-input-id]');
  const firstRow = rows.filter({ has: page.locator("[data-snapline-name='in-1']") });
  const firstConnector = firstRow.locator("[data-snapline-name='in-1']");
  const handle = firstRow.getByRole('button', { name: 'Reorder layer input 1' });
  const destination = rows.nth(3);
  await expect(page.locator("[data-snapline-type='connector-line']")).toHaveCount(2);

  const from = await centerOf(handle);
  const to = await centerOf(destination);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  // Displaced rows move UP during this downward drag; they must FLIP-animate
  // (inline translate3d), not jump. An aborted FLIP pass (e.g. a throw while
  // animating the ghost entry) kills exactly these rows' animations.
  await page.evaluate(() => {
    const win = window as unknown as { __sawDisplacedRowTransform?: boolean };
    win.__sawDisplacedRowTransform = false;
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        const element = mutation.target as HTMLElement;
        if (
          !element.querySelector('[data-output-input-id="in-1"]') &&
          /^translate3d\(/.test(element.style.transform)
        ) {
          win.__sawDisplacedRowTransform = true;
        }
      }
    });
    for (const element of document.querySelectorAll('.output-layer-item')) {
      observer.observe(element, { attributes: true, attributeFilter: ['style'] });
    }
  });
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(from.x, from.y + ((to.y - from.y) * step) / 12);
    await page.waitForTimeout(16);
  }
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  await expect(page.locator('[data-snapsort-ghost-entry]')).toHaveCount(1);
  await page.waitForFunction(
    () => (window as unknown as { __sawDisplacedRowTransform?: boolean }).__sawDisplacedRowTransform === true,
  );

  const lines = page.locator("[data-snapline-type='connector-line']");
  await expect
    .poll(
      async () => {
        const connectorCenter = await centerOf(firstConnector);
        const liveDistances = await Promise.all(
          [0, 1].map(async (index) => {
            const endpoint = (await endpointsOf(lines.nth(index))).end;
            return Math.hypot(
              endpoint.x - connectorCenter.x,
              endpoint.y - connectorCenter.y,
            );
          }),
        );
        return Math.min(...liveDistances);
      },
      { timeout: 2_000 },
    )
    .toBeLessThanOrEqual(4);

  await page.mouse.up();
  await expect
    .poll(async () => rows.first().getAttribute('data-output-input-id'))
    .not.toBe('in-1');
  const orderAfterDrop = await rows.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('data-output-input-id')),
  );

  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.locator('.painterly-sandbox')).toHaveAttribute('data-ready', 'true', {
    timeout: 20_000,
  });
  await expect
    .poll(async () =>
      output
        .locator('[data-output-input-id]')
        .evaluateAll((elements) =>
          elements.map((element) => element.getAttribute('data-output-input-id')),
        ),
    )
    .toEqual(orderAfterDrop);
});

test('global settings use a collapsible tabbed sidebar on the node canvas', async ({ page }) => {
  await page.goto('/?dev=true');
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });

  const sidebar = page.getByRole('complementary', { name: 'Configuration sidebar' });
  await expect(sidebar).toBeVisible();
  const tabs = sidebar.getByRole('tab');
  await expect(tabs).toHaveCount(6);
  await expect(tabs).toHaveText(['Scene', 'Lighting', 'Post', 'Wind', 'Sound', 'Credits']);
  await expect(sidebar.getByRole('spinbutton', { name: 'Field size' })).toHaveValue('104');
  await expect(sidebar.getByRole('button', { name: 'Photo Op', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Photo Op', exact: true })).toHaveCount(0);
  const canvasBoxBeforeCollapse = await page.getByRole('region', { name: 'Node graph' }).boundingBox();
  const paletteBox = await page.locator('.add-node-menu').boundingBox();
  expect(canvasBoxBeforeCollapse).not.toBeNull();
  expect(paletteBox).not.toBeNull();
  expect(Math.abs(paletteBox!.x - canvasBoxBeforeCollapse!.x)).toBeLessThanOrEqual(12);
  const addNode = page.getByRole('button', { name: 'Add node', exact: true });
  await expect(addNode).toHaveAttribute('aria-expanded', 'false');
  await addNode.click();
  const addMenu = page.getByRole('menu', { name: 'Add node menu' });
  await expect(addMenu).toBeVisible();
  await expect(addMenu.getByRole('region', { name: 'Layers' })).toContainText(/Grass.*Foliage.*Shrub/);
  await expect(addMenu.getByRole('region', { name: 'Geometry & materials' })).toContainText(/Blade model.*Foliage model.*Blade material.*UV map/);
  await expect(addMenu.getByRole('region', { name: 'Fields & math' })).toContainText(/Noise.*Random field.*Math.*Vector map/);
  await expect(addMenu.getByRole('region', { name: 'Color' })).toContainText(/Color ramp.*Color adjust.*Mix color/);
  await expect(addMenu.getByRole('region', { name: 'Organization' })).toContainText('Group');
  await page.keyboard.press('Escape');
  await expect(addMenu).toHaveCount(0);

  await sidebar.getByRole('tab', { name: 'Lighting' }).click();
  const ambient = sidebar.getByRole('spinbutton', { name: 'Ambient', exact: true });
  await expect(ambient).toHaveValue('0.15');
  await ambient.fill('0.3');
  await ambient.press('Tab');
  await expect(ambient).toHaveValue('0.3');

  await sidebar.getByRole('tab', { name: 'Post' }).click();
  await expect(sidebar.getByRole('spinbutton', { name: 'Brightness' })).toHaveValue('1');
  await expect(sidebar.getByRole('spinbutton', { name: 'Contrast' })).toHaveValue('1');
  await expect(sidebar.getByRole('spinbutton', { name: 'Hue' })).toHaveValue('0');
  await expect(sidebar.getByRole('spinbutton', { name: 'Saturation' })).toHaveValue('1');
  await expect(sidebar.getByRole('spinbutton', { name: 'Warmth' })).toHaveValue('0');
  await expect(sidebar.getByRole('checkbox', { name: 'Depth of field enabled' })).not.toBeChecked();
  await expect(sidebar.getByRole('checkbox', { name: 'Bloom enabled' })).not.toBeChecked();

  await sidebar.getByRole('tab', { name: 'Wind' }).click();
  await expect(sidebar.getByRole('spinbutton', { name: 'Travel speed' })).toHaveValue('11');
  await sidebar.getByRole('tab', { name: 'Sound' }).click();
  await expect(sidebar.getByRole('checkbox', { name: 'Sound enabled' })).toBeChecked();
  await expect(sidebar.getByRole('spinbutton', { name: 'Master', exact: true })).toHaveValue('0.65');
  await expect(sidebar.getByRole('spinbutton', { name: 'Time of day' })).toHaveCount(0);
  await sidebar.getByRole('button', { name: /Wildlife/ }).click();
  await expect(sidebar.getByRole('button', { name: 'Play Distant dog' })).toBeVisible();
  await sidebar.getByRole('button', { name: /Miscellaneous/ }).click();
  await expect(sidebar.getByRole('button', { name: 'Play High jet' })).toBeVisible();

  await sidebar.getByRole('button', { name: 'Collapse configuration' }).click();
  await expect(sidebar).toHaveCount(0);
  const opener = page.getByRole('button', { name: 'Open configuration' });
  await expect(opener).toBeVisible();
  const canvasBox = await page.getByRole('region', { name: 'Node graph' }).boundingBox();
  const openerBox = await opener.boundingBox();
  expect(canvasBox).not.toBeNull();
  expect(openerBox).not.toBeNull();
  expect(Math.abs(canvasBox!.x + canvasBox!.width - (openerBox!.x + openerBox!.width))).toBeLessThanOrEqual(12);
  await opener.click();
  await expect(page.getByRole('complementary', { name: 'Configuration sidebar' })).toBeVisible();
});

test('node palette previews placement, commits at the pointer, and cancels cleanly', async ({ page }) => {
  await page.goto('/?dev=true');
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  const canvas = page.getByRole('region', { name: 'Node graph' });
  const canvasBox = await canvas.boundingBox();
  expect(canvasBox).not.toBeNull();
  const nodes = page.locator("[data-snapline-type='node']");
  const initialCount = await nodes.count();

  await page.getByRole('button', { name: 'Add node', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Add Noise node', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-placement-mode', 'true');
  await expect(nodes).toHaveCount(initialCount);
  const preview = page.locator("[data-node-placement-preview='noise-texture']");
  await expect(preview).toBeVisible();

  const target = { x: canvasBox!.x + 260, y: canvasBox!.y + 310 };
  await page.mouse.move(target.x, target.y);
  const previewBox = await preview.boundingBox();
  expect(previewBox).not.toBeNull();
  expect(Math.abs(previewBox!.x + previewBox!.width / 2 - target.x)).toBeLessThan(3);
  expect(Math.abs(previewBox!.y + previewBox!.height / 2 - target.y)).toBeLessThan(3);

  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-placement-mode', 'false');
  await expect(preview).toHaveCount(0);
  await expect(nodes).toHaveCount(initialCount);

  await page.getByRole('button', { name: 'Add node', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Add Math node', exact: true }).click();
  await page.mouse.click(target.x, target.y);
  await expect(canvas).toHaveAttribute('data-placement-mode', 'false');
  await expect(nodes).toHaveCount(initialCount + 1);
  const addedMath = nodes.filter({ has: page.getByRole('heading', { name: 'Math', exact: true }) }).last();
  await expect(addedMath).toBeVisible();
  const placedBox = await addedMath.boundingBox();
  expect(Math.abs(placedBox!.x + placedBox!.width / 2 - target.x)).toBeLessThan(4);

  await page.waitForTimeout(500);
  const beforeReload = await addedMath.boundingBox();
  await page.reload();
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  const reloadedMath = nodes.filter({ has: page.getByRole('heading', { name: 'Math', exact: true }) }).last();
  const afterReload = await reloadedMath.boundingBox();
  expect(Math.abs(afterReload!.x - beforeReload!.x)).toBeLessThan(4);
  expect(Math.abs(afterReload!.y - beforeReload!.y)).toBeLessThan(4);

  await page.getByRole('button', { name: 'Reset all', exact: true }).click();
  await expect(nodes).toHaveCount(initialCount);
});

test('dropping onto an occupied input replaces its persisted source', async ({ page }) => {
  test.setTimeout(60_000);
  // Grass on the left of the pane leaves room on the right for the replacement
  // node, so both ends of the drop stay on screen without scrolling.
  await gotoWithGraph(page, meadowPlacedAt({ grass: { x: 40, y: 220 } }));
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await collapseSidebar(page);
  const nodes = page.locator("[data-snapline-type='node']");
  const lines = page.locator("[data-snapline-type='connector-line']");
  const lineCount = await lines.count();
  const canvas = await page.getByRole('region', { name: 'Node graph' }).boundingBox();
  expect(canvas).not.toBeNull();
  const grass = nodes.filter({ has: page.getByRole('heading', { name: 'Grass', exact: true }) }).first();
  const grassModelInput = grass.locator("[data-snapline-name='model']");
  await selectAndPlaceNode(page, 'Add Blade model node', {
    x: canvas!.x + 430,
    y: canvas!.y + 300,
  });
  const replacement = nodes.filter({ has: page.getByRole('heading', { name: 'Blade model', exact: true }) }).last();
  await expect(replacement).toBeVisible();

  await dragFromTo(
    page,
    await centerOf(replacement.locator("[data-snapline-name='model-out']")),
    await centerOf(grassModelInput),
  );
  await expect(lines).toHaveCount(lineCount);
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const raw = localStorage.getItem('painterly-shader:nodes:v2');
          if (!raw) return null;
          const doc = JSON.parse(raw) as {
            nodes: Array<{ id: string; kind: string; label: string }>;
            edges: Array<{ from: { node: string }; to: { node: string; port: string } }>;
          };
          const sourceId = doc.edges.find(
            (edge) => edge.to.node === 'grass' && edge.to.port === 'model',
          )?.from.node;
          const source = doc.nodes.find((node) => node.id === sourceId);
          return source ? { kind: source.kind, label: source.label } : null;
        }),
      { timeout: 10_000 },
    )
    .toEqual({ kind: 'blade-model', label: expect.stringMatching(/^Blade model \d+$/) });

  await resetAllToSeededGraph(page);
  await expect(lines).toHaveCount(lineCount);
});

test('camera tools expose presets, motion, and direct capture without a photo mode', async ({ page }) => {
  await page.goto('/?dev=true');
  await expect(page).toHaveTitle('Painterly Sandbox');
  await expect(page.locator('.painterly-sandbox-header')).toHaveCount(0);
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect(lab).toHaveAttribute('data-post-dof', 'false');
  await expect(lab).toHaveAttribute('data-post-bloom', 'false');

  const rail = page.getByRole('navigation', { name: 'Viewport tools' });
  const cameraTools = rail.getByRole('button', { name: 'Camera tools' });
  const previewTools = rail.getByRole('button', { name: 'Preview tools' });
  const debugTools = rail.getByRole('button', { name: 'Debug tools' });
  await expect(rail).toBeVisible();
  await expect(page.getByLabel('Camera tools panel')).toHaveCount(0);
  await expect(page.getByLabel('Rendering diagnostics')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Photo Op', exact: true })).toHaveCount(0);

  await cameraTools.click();
  await expect(cameraTools).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByLabel('Camera tools panel')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Photo Op', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Capture PNG', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'grazing', exact: true }).click();
  await page.getByRole('button', { name: 'Auto flyby', exact: true }).click();
  await expect(lab).toHaveAttribute('data-auto-flyby', 'true');
  await page.getByRole('button', { name: 'Auto flyby', exact: true }).click();

  await previewTools.click();
  await expect(page.getByLabel('Camera tools panel')).toHaveCount(0);
  await expect(page.getByLabel('Preview tools panel')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Terrain preview mode' })).toHaveValue('');

  await debugTools.click();
  await expect(page.getByLabel('Preview tools panel')).toHaveCount(0);
  await expect(page.getByLabel('Debug tools panel')).toBeVisible();
  await expect(page.getByLabel('Rendering diagnostics')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Debug tools panel')).toHaveCount(0);

  await cameraTools.click();
  await expect(page.getByRole('button', { name: 'Drive SUV', exact: true })).toHaveCount(0);
  await expect(lab).not.toHaveAttribute('data-driving-mode');
});

test('field size preserves authored density instead of thinning large meadows', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  // Grass sits low enough to leave empty canvas above it for the unplug drop,
  // and left of the sidebar so its ports take the pointer.
  await gotoWithGraph(page, meadowPlacedAt({ grass: { x: 40, y: 220 } }));
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  const nodes = page.locator("[data-snapline-type='node']");
  const grassNode = nodes.filter({ has: page.getByRole('heading', { name: 'Grass', exact: true }) }).first();

  // Unplug the spatial density mask so the diagnostic count equals the
  // authored base density exactly at a large field size.
  const densityIn = grassNode.locator("[data-snapline-name='density']");
  const densityBox = await densityIn.boundingBox();
  expect(densityBox).not.toBeNull();
  await dragFromTo(
    page,
    { x: densityBox!.x + densityBox!.width / 2, y: densityBox!.y + densityBox!.height / 2 },
    { x: densityBox!.x + 120, y: 60 },
  );
  const bladeDensity = grassNode.getByRole('spinbutton', { name: 'Blade density' });
  await bladeDensity.fill('24');
  await bladeDensity.dispatchEvent('change');
  const fieldSize = page.getByRole('spinbutton', { name: 'Field size' });
  await fieldSize.fill('105');
  // The sidebar's field size commits on change, not on every keystroke.
  await fieldSize.dispatchEvent('change');
  await expect(lab).toHaveAttribute('data-blade-instances', '264600', { timeout: 30_000 });
  // 196 authored flowers at the default field size of 104, grown by area.
  await expect(lab).toHaveAttribute('data-flower-instances', '200', { timeout: 10_000 });

  // Foliage node densities use the same square-area rule. Turn grass off so
  // the larger foliage assertion does not spend time rendering extra blades.
  await page.getByRole('checkbox', { name: 'Grass enabled' }).uncheck();
  await expect(lab).toHaveAttribute('data-blade-instances', '0', { timeout: 10_000 });
  await fieldSize.fill('208');
  // The sidebar's field size commits on change, not on every keystroke.
  await fieldSize.dispatchEvent('change');
  // Twice the field size over the authored 104 is four times the flowers.
  await expect(lab).toHaveAttribute('data-flower-instances', String(196 * 4), { timeout: 20_000 });
  expect(consoleErrors).toEqual([]);
});

test('vector map node previews and tunes its generated RGB map', async ({ page }) => {
  test.setTimeout(120_000);
  await gotoMeadow(page);
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  // The header shows the kind ('Vector map'); the authored label ('Vector Map')
  // survives on the preview canvas.
  const clumpNode = page
    .locator("[data-snapline-type='node']")
    .filter({ has: page.getByRole('heading', { name: 'Vector map', exact: true }) })
    .first();
  const preview = clumpNode.getByLabel('Vector Map RGB map preview');
  await expect(preview).toBeVisible();
  const signature = (): Promise<string> => preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const voronoiSignature = await signature();

  await clumpNode.getByRole('combobox', { name: 'Noise type' }).selectOption('perlin');
  await expect.poll(signature).not.toBe(voronoiSignature);
  // Boundary controls only affect cellular Voronoi and disappear for smooth flow noise.
  await expect(clumpNode.getByRole('spinbutton', { name: 'Boundary irregularity' })).toHaveCount(0);
  await expect(clumpNode.getByRole('spinbutton', { name: 'Boundary softness' })).toHaveCount(0);

  await clumpNode.getByRole('spinbutton', { name: 'Direction intensity' }).fill('0');
  await clumpNode.getByRole('spinbutton', { name: 'Direction intensity' }).dispatchEvent('change');
  await clumpNode.getByRole('spinbutton', { name: 'Direction rotation' }).fill('90');
  await clumpNode.getByRole('spinbutton', { name: 'Direction rotation' }).dispatchEvent('change');
  await expect
    .poll(async () =>
      preview.evaluate((canvas: HTMLCanvasElement) => {
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        let redMin = 255;
        let greenMin = 255;
        let greenMax = 0;
        for (let offset = 0; offset < data.length; offset += 4) {
          redMin = Math.min(redMin, data[offset]!);
          greenMin = Math.min(greenMin, data[offset + 1]!);
          greenMax = Math.max(greenMax, data[offset + 1]!);
        }
        return { redMin, greenMin, greenMax };
      }),
    )
    .toEqual({ redMin: 255, greenMin: 128, greenMax: 128 });

  await clumpNode.getByRole('combobox', { name: 'Noise type' }).selectOption('voronoi');
  await expect(clumpNode.getByRole('spinbutton', { name: 'Boundary irregularity' })).toBeVisible();
  // The strength cluster brackets the offset port with its baseline and jitter.
  await expect(clumpNode.getByRole('spinbutton', { name: 'Baseline B', exact: true })).toBeVisible();
  await expect(clumpNode.getByRole('spinbutton', { name: 'Offset strength' })).toBeVisible();
});

test('grass exposes mapped wind influence with independent per-blade randomness', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/?dev=true');
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  const grassNode = page
    .locator("[data-snapline-type='node']")
    .filter({ has: page.getByRole('heading', { name: 'Grass', exact: true }) })
    .first();
  const windInfluence = grassNode.getByRole('spinbutton', { name: 'Wind influence', exact: true });
  const windRandomness = grassNode.getByRole('spinbutton', { name: 'Wind randomness', exact: true });
  await expect(grassNode.locator("[data-snapline-name='windInfluence']")).toBeVisible();
  await expect(windInfluence).toHaveValue('1');
  await expect(windRandomness).toHaveValue('0');
  await windRandomness.fill('0.65');
  await windRandomness.dispatchEvent('change');
  await expect(windRandomness).toHaveValue('0.65');
  await expect(lab).toHaveAttribute('data-ready', 'true');
  expect(consoleErrors).toEqual([]);
});

test('node widgets edit parameters without fighting node drag or port types', async ({ context, page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // The short Ground colors ramp and the tall Grass layer share the pane: the
  // ramp's column doubles as parking for the nodes this spec adds later.
  await gotoWithGraph(
    page,
    meadowPlacedAt({ 'ground-ramp': { x: 40, y: 40 }, grass: { x: 350, y: 40 } }),
  );
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await collapseSidebar(page);
  const nodes = page.locator("[data-snapline-type='node']");
  const grassNode = nodes.filter({ has: page.getByRole('heading', { name: 'Grass', exact: true }) }).first();
  const lines = page.locator("[data-snapline-type='connector-line']");

  // Editing blade density through the grass node reshapes the meadow: the
  // instance count lands in a deliberately sparse range.
  // Params render inline beneath their port — density sits under the Density
  // port, no section to expand.
  const density = grassNode.getByRole('spinbutton', { name: 'Blade density' });
  await density.fill('0.09');
  await density.dispatchEvent('change');
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .toBeLessThan(1000);
  expect(Number(await lab.getAttribute('data-blade-instances'))).toBeGreaterThan(50);

  // Dragging a slider must scrub the value, not drag the node.
  const nodeBoxBefore = await grassNode.boundingBox();
  const slider = grassNode.getByRole('slider', { name: 'Blade density slider' });
  const sliderBox = await slider.boundingBox();
  expect(sliderBox).not.toBeNull();
  await page.mouse.move(sliderBox!.x + 4, sliderBox!.y + sliderBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(sliderBox!.x + sliderBox!.width / 2, sliderBox!.y + sliderBox!.height / 2, { steps: 8 });
  await page.mouse.up();
  const nodeBoxAfter = await grassNode.boundingBox();
  expect(nodeBoxAfter!.x).toBeCloseTo(nodeBoxBefore!.x, 0);
  expect(nodeBoxAfter!.y).toBeCloseTo(nodeBoxBefore!.y, 0);
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .toBeGreaterThan(1000);

  // Port types are enforced: a color output cannot land on a field input.
  // (Target the grass height port — its neighbors are model/material/density
  // ports, so the 30px drop radius cannot snap onto a compatible color port.)
  // Headers show the kind, so the authored "Ground colors" ramp is addressed by
  // its fixture id rather than by its label.
  const groundNode = nodes.filter({ has: page.locator("[data-node-id='ground-ramp']") }).first();
  const colorOut = groundNode.locator("[data-snapline-name='color-out']");
  const heightIn = grassNode.locator("[data-snapline-name='height']");
  const lineCount = await lines.count();
  const from = await colorOut.boundingBox();
  const to = await heightIn.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(lines).toHaveCount(lineCount);

  // Swap the grass density source: unplug the current noise (pick up the
  // line at the input, drop it on empty canvas), then wire in a noise node
  // THROUGH a math node — density becomes a composed expression tree.
  const densityIn = grassNode.locator("[data-snapline-name='density']");
  const densityBox = await densityIn.boundingBox();
  await dragFromTo(
    page,
    { x: densityBox!.x + densityBox!.width / 2, y: densityBox!.y + densityBox!.height / 2 },
    { x: densityBox!.x - 120, y: densityBox!.y + 160 },
  );
  await expect(lines).toHaveCount(lineCount - 1);
  const bladesBefore = Number(await lab.getAttribute('data-blade-instances'));

  // Palette nodes cascade onto the same crowded spot, so park each one on
  // deterministic free canvas IMMEDIATELY after adding it — a just-added
  // node is topmost, which is what makes its header reliably grabbable. Park
  // both over the short Ground colors column (its ports are already done
  // with) so they stay on-screen regardless of how tall the layer nodes are.
  const groundBox = await groundNode.boundingBox();
  await selectAndPlaceNode(page, 'Add Noise node');
  const noiseNode = nodes.filter({ has: page.getByRole('heading', { name: 'Noise', exact: true }) }).last();
  await expect(noiseNode).toBeVisible();
  await dragFromTo(page, await centerOf(noiseNode.locator('header')), {
    x: groundBox!.x + 105,
    y: groundBox!.y + 15,
  });
  await selectAndPlaceNode(page, 'Add Math node');
  const mathNode = nodes.filter({ has: page.getByRole('heading', { name: 'Math', exact: true }) }).last();
  await expect(mathNode).toBeVisible();
  await dragFromTo(page, await centerOf(mathNode.locator('header')), {
    x: groundBox!.x + 105,
    y: groundBox!.y + 235,
  });

  const fieldOut = noiseNode.locator("[data-snapline-name='field-out']");
  const mathA = mathNode.locator("[data-snapline-name='a']");
  await dragFromTo(page, await centerOf(fieldOut), await centerOf(mathA));
  const mathOut = mathNode.locator("[data-snapline-name='field-out']");
  await dragFromTo(page, await centerOf(mathOut), await centerOf(grassNode.locator("[data-snapline-name='density']")));
  await expect(lines).toHaveCount(lineCount + 1);
  await expect
    .poll(async () => Number(await lab.getAttribute('data-blade-instances')), { timeout: 20_000 })
    .not.toBe(bladesBefore);
  // The connected math operand reads as driven.
  await expect(mathNode.getByRole('spinbutton', { name: 'A', exact: true })).toBeDisabled();

  // The source-only node export carries the authored noise→math→density
  // topology without duplicating environment or compiled runtime state.
  await page.getByRole('button', { name: 'Open configuration' }).click();
  await page.getByRole('button', { name: 'Copy Nodes', exact: true }).click();
  const payload = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
    formatVersion: number;
    nodeConfig: {
      nodes: Array<{ id: string; kind: string; params: Record<string, unknown> }>;
      edges: Array<{
        from: { node: string; port: string };
        to: { node: string; port: string };
      }>;
    };
  };
  expect(payload.formatVersion).toBe(1);
  expect(payload).not.toHaveProperty('environmentConfig');
  expect(payload).not.toHaveProperty('compiled');
  // Meadow authors four math nodes of its own, so the one this spec added is
  // identified by the density edge it now drives rather than by kind alone.
  const densityEdge = payload.nodeConfig.edges.find(
    (edge) => edge.to.node === 'grass' && edge.to.port === 'density',
  );
  expect(densityEdge?.from.port).toBe('field-out');
  const math = payload.nodeConfig.nodes.find((node) => node.id === densityEdge?.from.node);
  expect(math?.kind).toBe('math');
  expect(math?.params.op).toBe('multiply');
  expect(payload.nodeConfig.edges).toContainEqual(
    expect.objectContaining({ to: { node: math!.id, port: 'a' } }),
  );
  // The connected flower layer survives the new multiplicative color attributes.
  await expect(lab).toHaveAttribute('data-flower-instances', '196');

  expect(consoleErrors).toEqual([]);
});

test('canvas pans and zooms while nodes stay deletable and connectable', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  // Ground noise and Grass sit side by side so the closing connection drag has
  // both ends on screen; the sidebar shuts so wheel gestures reach the canvas.
  await gotoWithGraph(
    page,
    meadowPlacedAt({ 'ground-noise': { x: 40, y: 60 }, grass: { x: 350, y: 60 } }),
  );
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await collapseSidebar(page);
  const nodes = page.locator("[data-snapline-type='node']");
  await expect(nodes).toHaveCount(29);

  // Palette add + header ✕ delete round-trips the node count.
  await selectAndPlaceNode(page, 'Add Noise node');
  await expect(nodes).toHaveCount(30);
  const addedNoise = nodes.filter({ has: page.getByRole('heading', { name: 'Noise', exact: true }) }).last();
  await addedNoise.getByRole('button', { name: /^Delete Noise/ }).click();
  await expect(nodes).toHaveCount(29);

  // Middle-mouse drag pans the canvas: nodes shift on screen. (Left-drag on
  // empty canvas is now rubber-band select, not pan.)
  const grassNode = nodes.filter({ has: page.getByRole('heading', { name: 'Grass', exact: true }) }).first();
  const before = await grassNode.boundingBox();
  await dragFromTo(page, { x: 655, y: 290 }, { x: 760, y: 410 }, 'middle');
  const after = await grassNode.boundingBox();
  expect(after!.x - before!.x).toBeGreaterThan(60);
  expect(after!.y - before!.y).toBeGreaterThan(60);

  // Two-finger trackpad scroll (an unmodified wheel carrying deltaX/deltaY) pans:
  // scrolling down + right shifts the node up + left on screen.
  const beforeWheelPan = await grassNode.boundingBox();
  await page.mouse.move(960, 450);
  await page.mouse.wheel(120, 160);
  await expect
    .poll(async () => (await grassNode.boundingBox())!.y - beforeWheelPan!.y)
    .toBeLessThan(-50);
  expect((await grassNode.boundingBox())!.x - beforeWheelPan!.x).toBeLessThan(-40);

  // Ctrl+wheel still zooms (the unmodified wheel now pans): on-screen size changes.
  const beforeZoom = await grassNode.boundingBox();
  await page.mouse.move(960, 450);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 240);
  await page.keyboard.up('Control');
  await expect
    .poll(async () => (await grassNode.boundingBox())!.width)
    .not.toBeCloseTo(beforeZoom!.width, 0);

  // Connections still land while panned and zoomed. (The grass scale port is
  // free by default; tint is occupied by the visible Tint noise node.)
  const lines = page.locator("[data-snapline-type='connector-line']");
  const lineCount = await lines.count();
  const groundNode = nodes.filter({ has: page.getByLabel('Ground noise preview', { exact: true }) }).first();
  const patchesOut = groundNode.locator("[data-snapline-name='field-out']");
  const scaleIn = grassNode.locator("[data-snapline-name='scale']");
  await dragFromTo(page, await centerOf(patchesOut), await centerOf(scaleIn));
  await expect(lines).toHaveCount(lineCount + 1);

  expect(consoleErrors).toEqual([]);
});

test('rubber-band selects multiple nodes and moves them together, persisting', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/?dev=true');
  await page.evaluate((document) => {
    localStorage.setItem('painterly-shader:nodes:v2', JSON.stringify(document));
  }, outputOnlyGraph);
  await page.reload();
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Collapse configuration' }).click();

  const canvasBox = await page.getByRole('region', { name: 'Node graph' }).boundingBox();
  expect(canvasBox).not.toBeNull();
  await selectAndPlaceNode(page, 'Add Math node', {
    x: canvasBox!.x + 190,
    y: canvasBox!.y + 290,
  });
  await selectAndPlaceNode(page, 'Add Noise node', {
    x: canvasBox!.x + 460,
    y: canvasBox!.y + 290,
  });

  const nodes = page.locator("[data-snapline-type='node']");
  const modelNode = nodes.filter({ has: page.getByRole('heading', { name: 'Math', exact: true }) });
  const materialNode = nodes.filter({ has: page.getByRole('heading', { name: 'Noise', exact: true }) });
  const modelBox = await modelNode.boundingBox();
  const materialBox = await materialNode.boundingBox();
  const left = Math.min(modelBox!.x, materialBox!.x) - 8;
  const right = Math.max(modelBox!.x + modelBox!.width, materialBox!.x + materialBox!.width) + 8;
  const top = Math.min(modelBox!.y, materialBox!.y) - 8;
  const bottom = Math.max(modelBox!.y + modelBox!.height, materialBox!.y + materialBox!.height) + 8;
  await dragFromTo(page, { x: right, y: top }, { x: left, y: bottom }, 'left');

  const selected = page.locator("[data-snapline-type='node'][data-selected='true']");
  await expect(selected).toHaveCount(2);

  // Drag one selected node by its header — the whole selection moves together.
  const modelBefore = await modelNode.boundingBox();
  const materialBefore = await materialNode.boundingBox();
  const modelHeader = await centerOf(modelNode.locator('header'));
  await dragFromTo(page, modelHeader, { x: modelHeader.x + 90, y: modelHeader.y + 70 }, 'left');
  const modelAfter = await modelNode.boundingBox();
  const materialAfter = await materialNode.boundingBox();
  expect(modelAfter!.x - modelBefore!.x).toBeGreaterThan(40);
  // The non-grabbed selected node moved by the same delta.
  expect(materialAfter!.x - materialBefore!.x).toBeGreaterThan(40);
  expect(materialAfter!.y - materialBefore!.y).toBeGreaterThan(30);

  // Positions persist across a reload (both moved nodes were written).
  await page.waitForTimeout(600);
  await page.reload();
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  const materialReloaded = await materialNode.boundingBox();
  expect(Math.abs(materialReloaded!.x - materialAfter!.x)).toBeLessThan(4);
  expect(Math.abs(materialReloaded!.y - materialAfter!.y)).toBeLessThan(4);

  expect(consoleErrors).toEqual([]);
});

test('the app maps Shift to toggle/add selection and Delete removes the selection', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/?dev=true');
  await expect(page.locator('.painterly-sandbox')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.evaluate((document) => {
    localStorage.setItem('painterly-shader:nodes:v2', JSON.stringify(document));
  }, outputOnlyGraph);
  await page.reload();
  await expect(page.locator('.painterly-sandbox')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Collapse configuration' }).click();

  const canvas = await page.getByRole('region', { name: 'Node graph' }).boundingBox();
  expect(canvas).not.toBeNull();
  await selectAndPlaceNode(page, 'Add Math node', {
    x: canvas!.x + 190,
    y: canvas!.y + 290,
  });
  await selectAndPlaceNode(page, 'Add Noise node', {
    x: canvas!.x + 460,
    y: canvas!.y + 290,
  });

  const nodes = page.locator("[data-snapline-type='node']");
  const math = nodes.filter({ has: page.getByRole('heading', { name: 'Math', exact: true }) });
  const noise = nodes.filter({ has: page.getByRole('heading', { name: 'Noise', exact: true }) });
  const mathHeader = await centerOf(math.locator('header'));
  const noiseHeader = await centerOf(noise.locator('header'));
  await page.mouse.click(mathHeader.x, mathHeader.y);
  await page.keyboard.down('Shift');
  await page.mouse.click(noiseHeader.x, noiseHeader.y);
  await page.keyboard.up('Shift');
  await expect(math).toHaveAttribute('data-selected', 'true');
  await expect(noise).toHaveAttribute('data-selected', 'true');

  await page.keyboard.down('Shift');
  await page.mouse.click(noiseHeader.x, noiseHeader.y);
  await page.keyboard.up('Shift');
  await expect(math).toHaveAttribute('data-selected', 'true');
  await expect(noise).toHaveAttribute('data-selected', 'false');

  const noiseBox = await noise.boundingBox();
  expect(noiseBox).not.toBeNull();
  await page.keyboard.down('Shift');
  await dragFromTo(
    page,
    { x: noiseBox!.x + noiseBox!.width + 8, y: noiseBox!.y - 8 },
    { x: noiseBox!.x - 8, y: noiseBox!.y + noiseBox!.height + 8 },
  );
  await page.keyboard.up('Shift');
  await expect(math).toHaveAttribute('data-selected', 'true');
  await expect(noise).toHaveAttribute('data-selected', 'true');

  await page.keyboard.press('Delete');
  await expect(math).toHaveCount(0);
  await expect(noise).toHaveCount(0);
  await expect(nodes).toHaveCount(1);
});

test('dragging controls and body content does not move a node', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/?dev=true');
  const lab = page.locator('.painterly-sandbox');
  await expect(lab).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });

  const nodes = page.locator("[data-snapline-type='node']");
  const candidates = nodes.filter({ has: page.locator('.param-label') });
  let targetNode: Locator | null = null;
  for (let index = 0; index < (await candidates.count()); index += 1) {
    const candidate = candidates.nth(index);
    const box = await candidate.boundingBox();
    const headerIsExposed = await candidate.evaluate((element) => {
      const header = element.querySelector('header');
      if (!header) return false;
      const rect = header.getBoundingClientRect();
      const topmost = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return !!topmost && element.contains(topmost);
    });
    if (
      box &&
      headerIsExposed &&
      box.x >= 0 &&
      box.y >= 20 &&
      box.x + box.width <= 1280 &&
      box.y + box.height <= 800
    ) {
      targetNode = candidate;
      break;
    }
  }
  expect(targetNode).not.toBeNull();
  const slider = targetNode!.locator("input[type='range']").first();
  const headerCenter = await centerOf(targetNode!.locator('header'));
  await dragFromTo(page, headerCenter, {
    x: headerCenter.x + 8,
    y: headerCenter.y + 8,
  });
  await expect(targetNode!).toHaveAttribute('data-snapline-state', 'focus');
  const before = await targetNode!.boundingBox();

  await dragFromTo(
    page,
    await centerOf(slider),
    { x: (await centerOf(slider)).x + 55, y: (await centerOf(slider)).y },
  );

  const after = await targetNode!.boundingBox();
  expect(after!.x).toBeCloseTo(before!.x, 1);
  expect(after!.y).toBeCloseTo(before!.y, 1);

  const label = targetNode!.locator('.param-label').first();
  const labelCenter = await centerOf(label);
  await dragFromTo(page, labelCenter, {
    x: labelCenter.x + 55,
    y: labelCenter.y + 35,
  });

  const afterLabelDrag = await targetNode!.boundingBox();
  expect(afterLabelDrag!.x).toBeCloseTo(before!.x, 1);
  expect(afterLabelDrag!.y).toBeCloseTo(before!.y, 1);
});
