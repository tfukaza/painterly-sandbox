<script lang="ts">
import type { AuthoringWorkspace } from '../workspace/store.js';

export let activeWorkspace: AuthoringWorkspace;
export let onWorkspace: (workspace: AuthoringWorkspace) => void;
export let onBrowserToggle: () => void;
export let onInspectorToggle: () => void;

const workspaces: readonly { id: AuthoringWorkspace; label: string; glyph: string }[] = [
  { id: 'build', label: 'Build', glyph: 'B' },
  { id: 'terrain', label: 'Terrain', glyph: 'T' },
  { id: 'scatter', label: 'Scatter', glyph: 'S' },
  { id: 'materials', label: 'Materials', glyph: 'M' },
  { id: 'output', label: 'Output', glyph: 'O' },
];
</script>

<nav class="activity-rail" aria-label="Authoring workspaces">
  <button class="drawer-toggle" aria-label="Toggle scene and asset browser" on:click={onBrowserToggle}>☷</button>
  <div class="activity-workspaces">
    {#each workspaces as workspace (workspace.id)}
      <button
        class:active={activeWorkspace === workspace.id}
        aria-label={`${workspace.label} workspace`}
        aria-current={activeWorkspace === workspace.id ? 'page' : undefined}
        data-workspace-button={workspace.id}
        title={workspace.label}
        on:click={() => onWorkspace(workspace.id)}
      ><span aria-hidden="true">{workspace.glyph}</span></button>
    {/each}
  </div>
  <button class="drawer-toggle inspector-toggle" aria-label="Toggle inspector" on:click={onInspectorToggle}>◧</button>
</nav>
