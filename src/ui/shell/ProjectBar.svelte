<script lang="ts">
import type { AuthoringWorkspace } from '../workspace/store.js';
import Wordmark from '../Wordmark.svelte';

export let projectName: string;
export let workspace: AuthoringWorkspace;
export let fileStatus: 'ready' | 'modified' | 'saving' | 'exported' | 'saved' | 'opening' | 'opened' | 'error';
export let fileMessage: string;
export let recoveryReady: boolean;
export let recoverySavedAt: string | null = null;
export let canUndo: boolean;
export let canRedo: boolean;
export let undoLabel: string | null;
export let redoLabel: string | null;
export let onNew: () => void;
export let onOpen: (file: File) => void | Promise<void>;
export let onSave: () => void;
export let onConfirmDownload: () => void;
export let onUndo: () => void;
export let onRedo: () => void;
export let onTour: () => void;

function openSelectedProject(event: Event): void {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (file) void onOpen(file);
  input.value = '';
}
</script>

<header class="project-bar">
  <div class="project-identity">
    <span class="project-wordmark"><Wordmark text="painterly" /></span>
    <span class="project-divider" aria-hidden="true"></span>
    <div>
      <strong>{projectName}</strong>
      <small>{workspace} workspace</small>
    </div>
  </div>
  <nav class="project-history" aria-label="Edit history">
    <button disabled={!canUndo} title={undoLabel ? `Undo ${undoLabel}` : 'Undo'} aria-label="Undo" on:click={onUndo}>↶</button>
    <button disabled={!canRedo} title={redoLabel ? `Redo ${redoLabel}` : 'Redo'} aria-label="Redo" on:click={onRedo}>↷</button>
  </nav>
  <div class="project-state" data-file-status={fileStatus}>
    <span class:attention={fileStatus === 'modified' || fileStatus === 'exported'} aria-hidden="true"></span>
    <div>
      <strong>{fileStatus === 'exported' ? 'Download unconfirmed' : fileStatus === 'modified' ? 'Changes to export' : fileStatus}</strong>
      <small role="status">{fileMessage} · {recoveryReady ? `recovery ${recoverySavedAt ? new Date(recoverySavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'ready'}` : 'recovery unavailable'}</small>
    </div>
  </div>
  <nav class="project-actions" aria-label="Project actions">
    <button on:click={onNew}>New</button>
    <label class="project-open-button">Open<input class="visually-hidden" type="file" accept=".painterly,application/vnd.painterly-sandbox.project" aria-label="Open Painterly project" on:change={openSelectedProject} /></label>
    <button class="primary" disabled={fileStatus === 'saving' || fileStatus === 'opening'} on:click={onSave}>Export copy</button>
    {#if fileStatus === 'exported'}
      <button on:click={onConfirmDownload}>Confirm download</button>
    {/if}
    <button aria-label="Open guided tour" title="Guided tour" on:click={onTour}>?</button>
  </nav>
</header>
