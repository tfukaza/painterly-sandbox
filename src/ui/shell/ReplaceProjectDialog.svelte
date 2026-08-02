<script lang="ts">
import Icon from '../Icon.svelte';

export let onExport: () => void;
export let onDiscard: () => void;
export let onCancel: () => void;
let cancelButton: HTMLButtonElement;
$: cancelButton?.focus();

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') onCancel();
}
</script>

<svelte:window on:keydown={handleKeydown} />

<div class="replace-project-backdrop">
  <div class="replace-project-dialog" role="dialog" aria-modal="true" aria-labelledby="replace-project-title" aria-describedby="replace-project-description">
    <h2 id="replace-project-title">Export changes before continuing?</h2>
    <p id="replace-project-description">Your latest work is in browser recovery, but it has not been confirmed as a downloaded project copy.</p>
    <div class="replace-project-actions">
      <button bind:this={cancelButton} on:click={onCancel}><Icon name="close" /> <span>Cancel</span></button>
      <button on:click={onDiscard}><Icon name="trash" /> <span>Discard and continue</span></button>
      <button class="primary" on:click={onExport}><Icon name="download" /> <span>Export copy and continue</span></button>
    </div>
  </div>
</div>
