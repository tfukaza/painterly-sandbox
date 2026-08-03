<script lang="ts">
import type { AuthoringWorkspace } from '../workspace/store.js';
import Icon from '../Icon.svelte';
import ProjectMenu from './ProjectMenu.svelte';

export let activeWorkspace: AuthoringWorkspace;
export let fileStatus: 'ready' | 'modified' | 'saving' | 'exported' | 'saved' | 'opening' | 'opened' | 'error';
export let onWorkspace: (workspace: AuthoringWorkspace) => void;
export let onBrowserToggle: () => void;
export let onInspectorToggle: () => void;
export let onProjectNew: () => void;
export let onProjectOpen: (file: File) => void | Promise<void>;
export let onProjectExport: () => void;
export let onHelp: () => void;

const workspaces = [
  { id: 'build', label: 'Build', icon: 'box' },
  { id: 'terrain', label: 'Terrain', icon: 'terrain' },
  { id: 'scatter', label: 'Particles', icon: 'particles' },
  { id: 'materials', label: 'Materials', icon: 'material' },
  { id: 'output', label: 'Output', icon: 'camera' },
] as const satisfies readonly { id: AuthoringWorkspace; label: string; icon: string }[];
</script>

<nav class="activity-rail" aria-label="Authoring workspaces">
  <ProjectMenu {fileStatus} onNew={onProjectNew} onOpen={onProjectOpen} onExport={onProjectExport} {onHelp} />
  <button class="drawer-toggle" aria-label="Toggle scene and asset browser" title="Scene and assets" on:click={onBrowserToggle}>
    <Icon name="panel-left" />
  </button>
  <div class="activity-workspaces">
    {#each workspaces as workspace (workspace.id)}
      <button
        class:active={activeWorkspace === workspace.id}
        aria-label={`${workspace.label} workspace`}
        aria-current={activeWorkspace === workspace.id ? 'page' : undefined}
        data-workspace-button={workspace.id}
        title={workspace.label}
        on:click={() => onWorkspace(workspace.id)}
      ><Icon name={workspace.icon} /></button>
    {/each}
  </div>
  <button class="drawer-toggle inspector-toggle" aria-label="Toggle inspector" title="Inspector" on:click={onInspectorToggle}>
    <Icon name="panel-right" />
  </button>
</nav>
