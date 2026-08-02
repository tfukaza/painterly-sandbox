<script lang="ts">
export let onExport: () => void;
export let onDiscard: () => void;
export let onCancel: () => void;
let cancelButton: HTMLButtonElement;
$: cancelButton?.focus();
</script>

<div class="replace-project-backdrop">
  <div class="replace-project-dialog" role="dialog" aria-modal="true" aria-label="Replace current project">
    <span>Current working project</span>
    <h2>Export changes before continuing?</h2>
    <p>Your latest work is in browser recovery, but it has not been confirmed as a downloaded project copy.</p>
    <div class="replace-project-actions">
      <button bind:this={cancelButton} on:click={onCancel}>Cancel</button>
      <button on:click={onDiscard}>Discard and continue</button>
      <button class="primary" on:click={onExport}>Export copy and continue</button>
    </div>
  </div>
</div>
