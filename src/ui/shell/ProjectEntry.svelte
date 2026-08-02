<script lang="ts">
import { onMount } from 'svelte';
import { AUTHORING_SUPPORT } from '../platform-support.js';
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
    <p class="entry-kicker">Scene-building sandbox</p>
    <h1><Wordmark text="painterly sandbox" /></h1>
    <p class="entry-summary">Build compact worlds with game-like immediacy and engine-grade terrain, scatter, and material editing.</p>
    {#if !ready}
      <div class="entry-loading" role="status">
        <span aria-hidden="true"></span>
        <div><strong>Preparing the scene renderer</strong><small>Loading project data and graphics resources…</small></div>
      </div>
      {#if timedOut}
        <div class="entry-timeout" role="alert">
          <strong>The renderer is taking longer than expected.</strong>
          <p>Check WebGL support, reload the page, or continue to inspect the editor shell.</p>
          <nav><button on:click={() => window.location.reload()}>Retry</button><button on:click={onContinue}>Open shell anyway</button></nav>
        </div>
      {/if}
    {:else}
      <div class="entry-current-project">
        <span>{projectSource === 'recovery' ? 'Recovered project' : 'Current project'}</span>
        <strong>{projectName}</strong>
        <small>{recoveryReady ? 'Browser recovery is ready' : 'Browser recovery is unavailable'}</small>
      </div>
      <div class="entry-actions">
        <button class="primary" bind:this={firstAction} on:click={onContinue}>Continue building</button>
        <button on:click={onNew}>New blank scene</button>
        <label class="entry-open">Open project<input class="visually-hidden" type="file" accept=".painterly,application/vnd.painterly-sandbox.project" aria-label="Open Painterly project" on:change={openSelectedProject} /></label>
        <button on:click={onExample}>Open example copy</button>
        <button on:click={onTour}>Take the guided tour</button>
      </div>
    {/if}
  </section>
</div>
