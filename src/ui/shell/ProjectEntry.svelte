<script lang="ts">
import { onMount } from 'svelte';
import { AUTHORING_SUPPORT } from '../platform-support.js';
import Icon from '../Icon.svelte';
import Wordmark from '../Wordmark.svelte';

export let ready = false;
export let projectName: string;
export let projectSource: string;
export let recoveryReady: boolean;
export let onContinue: () => void;
export let onNew: () => void;
export let onOpen: (file: File) => void | Promise<void>;
export let onExample: () => void;
export let onTour: () => void;

let timedOut = false;
let firstAction: HTMLButtonElement;

onMount(() => {
  const timeout = window.setTimeout(() => (timedOut = true), AUTHORING_SUPPORT.loadingTimeoutMs);
  return () => window.clearTimeout(timeout);
});

$: if (ready) firstAction?.focus();

function openSelectedProject(event: Event): void {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (file) void onOpen(file);
  input.value = '';
}
</script>

<div class="project-entry" role="dialog" aria-modal="true" aria-label="Open Painterly Sandbox">
  <section class="entry-card">
    <h1><Wordmark text="painterly sandbox" /></h1>
    <p class="entry-summary">Build compact worlds with game-like immediacy and engine-grade terrain, particles, and material editing.</p>
    {#if !ready}
      <div class="entry-loading" role="status">
        <span aria-hidden="true"></span>
        <div><strong>Preparing the scene renderer</strong><small>Loading project data and graphics resources…</small></div>
      </div>
      {#if timedOut}
        <div class="entry-timeout" role="alert">
          <strong>The renderer is taking longer than expected.</strong>
          <p>Check WebGL support, reload the page, or continue to inspect the editor shell.</p>
          <nav aria-label="Renderer recovery actions">
            <button on:click={() => window.location.reload()}><Icon name="redo" /> <span>Retry</span></button>
            <button on:click={onContinue}><Icon name="panel-left" /> <span>Open shell anyway</span></button>
          </nav>
        </div>
      {/if}
    {:else}
      <div class="entry-current-project">
        <span>{projectSource === 'recovery' ? 'Recovered project' : 'Current project'}</span>
        <strong>{projectName}</strong>
        <small>{recoveryReady ? 'Browser recovery is ready' : 'Browser recovery is unavailable'}</small>
      </div>
      <div class="entry-actions">
        <button class="primary" bind:this={firstAction} on:click={onContinue}><Icon name="box" /> <span>Continue building</span></button>
        <button on:click={onNew}><Icon name="plus" /> <span>New blank scene</span></button>
        <label class="entry-open"><Icon name="folder-open" /> <span>Open project</span><input class="visually-hidden" type="file" accept=".painterly,application/vnd.painterly-sandbox.project" aria-label="Open Painterly project" on:change={openSelectedProject} /></label>
        <button on:click={onExample}><Icon name="copy" /> <span>Open example copy</span></button>
        <button on:click={onTour}><Icon name="help" /> <span>Take the guided tour</span></button>
      </div>
    {/if}
  </section>
</div>
