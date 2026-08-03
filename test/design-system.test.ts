import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const styles = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
const icons = readFileSync(new URL('../src/ui/Icon.svelte', import.meta.url), 'utf8');
const activityRail = readFileSync(
  new URL('../src/ui/shell/ActivityRail.svelte', import.meta.url),
  'utf8',
);
const projectMenu = readFileSync(
  new URL('../src/ui/shell/ProjectMenu.svelte', import.meta.url),
  'utf8',
);
const outliner = readFileSync(
  new URL('../src/ui/OutlinerPane.svelte', import.meta.url),
  'utf8',
);
const assetBrowser = readFileSync(
  new URL('../src/ui/AssetBrowserDock.svelte', import.meta.url),
  'utf8',
);
const editorChrome = [
  '../src/ui/App.svelte',
  '../src/ui/InspectorPane.svelte',
  '../src/ui/OutlinerPane.svelte',
  '../src/ui/NodeCanvasPane.svelte',
  '../src/ui/workspaces/AssetContextPane.svelte',
  '../src/ui/workspaces/OutputPane.svelte',
].map((path) => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n');

describe('shared editor design system', () => {
  it('defines one semantic typography, control, spacing, and icon scale', () => {
    for (const token of [
      '--ui-font-xs',
      '--ui-font-md',
      '--ui-space-1',
      '--ui-space-3',
      '--ui-control-sm',
      '--ui-control-md',
      '--ui-icon-md',
      '--ui-radius-md',
    ]) {
      assert.match(styles, new RegExp(`${token}:`));
    }
    assert.match(styles, /button:disabled/);
    assert.match(styles, /@media \(forced-colors: active\)/);
  });

  it('uses a shared accessible icon language instead of workspace letters', () => {
    assert.match(icons, /stroke="currentColor"/);
    assert.match(icons, /stroke-linecap="round"/);
    assert.match(activityRail, /<Icon name=\{workspace\.icon\}/);
    assert.doesNotMatch(activityRail, /glyph:/);
    assert.doesNotMatch(activityRail, />\s*[BTSMO]\s*</);
  });

  it('avoids one-sided selection stripes and redundant uppercase eyebrows', () => {
    assert.doesNotMatch(styles, /text-transform:\s*uppercase/);
    assert.doesNotMatch(styles, /inset\s+[2-9]\d*px\s+0/);
    assert.doesNotMatch(styles, /border-(?:left|inline-start):\s*[2-9]\d*px/);
    assert.doesNotMatch(
      editorChrome,
      />\s*(?:Properties|Project assets|Workspace|Editing context|Asset editor)\s*</,
    );
  });

  it('keeps project commands in one activity-rail menu instead of a top bar', () => {
    assert.match(projectMenu, /aria-label="Project menu"/);
    for (const command of ['New scene', 'Open project', 'Export project'])
      assert.match(projectMenu, new RegExp(command));
    assert.match(projectMenu, /Help and guided tour/);
    assert.match(projectMenu, /Report a bug/);
    assert.doesNotMatch(projectMenu, /aria-label="Undo"|aria-label="Redo"/);
    assert.doesNotMatch(projectMenu, /Changes to export|workspace/);
  });

  it('keeps the scene hierarchy and project assets visible as separate surfaces', () => {
    assert.match(outliner, /<h2 class="visually-hidden">Scene<\/h2>/);
    assert.doesNotMatch(outliner, /Browser scope|role="tab"|>Assets</);
    assert.doesNotMatch(outliner, /class="outliner-actions"/);
    assert.match(outliner, /class="editor-context-menu scene-context-menu"/);
    assert.match(outliner, /on:contextmenu=/);
    assert.match(assetBrowser, /aria-label="Project assets"/);
    assert.match(assetBrowser, /aria-label="Asset folders"/);
    assert.match(assetBrowser, /Models[\s\S]*Materials[\s\S]*Textures[\s\S]*Particles/);
    assert.match(assetBrowser, /Resize project assets/);
    assert.match(assetBrowser, /aria-label="Project asset files"/);
    assert.doesNotMatch(assetBrowser, /class="asset-group"|asset-card-grid/);
    assert.match(styles, /grid-template-columns:\s*repeat\(auto-fill, 112px\)/);
    assert.match(styles, /grid-area:\s*assets/);
  });
});
