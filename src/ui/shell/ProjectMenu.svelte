<script lang="ts">
import Icon from '../Icon.svelte';
import Wordmark from '../Wordmark.svelte';

export let fileStatus: 'ready' | 'modified' | 'saving' | 'exported' | 'saved' | 'opening' | 'opened' | 'error';
export let onNew: () => void;
export let onOpen: (file: File) => void | Promise<void>;
export let onExport: () => void;
export let onHelp: () => void;

let open = false;
let root: HTMLDivElement;
let trigger: HTMLButtonElement;
let fileInput: HTMLInputElement;

function closeMenu(restoreFocus = false): void {
  open = false;
  if (restoreFocus) trigger?.focus();
}

function run(action: () => void): void {
  closeMenu();
  action();
}

function openSelectedProject(event: Event): void {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (file) void onOpen(file);
  input.value = '';
  closeMenu();
}

function handleWindowPointerDown(event: PointerEvent): void {
  if (open && !root?.contains(event.target as Node)) closeMenu();
}

function handleWindowKeydown(event: KeyboardEvent): void {
  if (!open || event.key !== 'Escape') return;
  event.preventDefault();
  closeMenu(true);
}
</script>

<svelte:window on:pointerdown={handleWindowPointerDown} on:keydown={handleWindowKeydown} />

<div class="project-menu" bind:this={root}>
  <button
    class:active={open}
    class="project-menu-trigger"
    bind:this={trigger}
    aria-label="Project menu"
    aria-haspopup="menu"
    aria-expanded={open}
    title="Project menu"
    on:click={() => (open = !open)}
  ><Wordmark text="p" /></button>

  {#if open}
    <input
      class="project-file-input"
      bind:this={fileInput}
      type="file"
      accept=".painterly,application/vnd.painterly-sandbox.project"
      aria-label="Open Painterly project"
      disabled={fileStatus === 'saving' || fileStatus === 'opening'}
      on:change={openSelectedProject}
    />
    <div class="project-menu-popover" role="menu" aria-label="Project">
      <button role="menuitem" on:click={() => run(onNew)}><Icon name="plus" /> New scene</button>
      <button role="menuitem" disabled={fileStatus === 'saving' || fileStatus === 'opening'} on:click={() => fileInput.click()}><Icon name="folder-open" /> Open project</button>
      <button role="menuitem" disabled={fileStatus === 'saving' || fileStatus === 'opening'} on:click={() => run(onExport)}><Icon name="download" /> Export project</button>
      <div class="project-menu-separator" role="separator"></div>
      <button role="menuitem" on:click={() => run(onHelp)}><Icon name="help" /> Help and guided tour</button>
      <a role="menuitem" href="https://github.com/tfukaza/painterly-sandbox/issues/new" target="_blank" rel="noreferrer" on:click={() => closeMenu()}><Icon name="bug" /> Report a bug</a>
    </div>
  {/if}
</div>
