<script lang="ts">
import type { AuthoringSupportLevel } from '../platform-support.js';
import Icon from '../Icon.svelte';

export let support: AuthoringSupportLevel = 'full';
export let selectedCount = 0;
export let tool = 'select';
export let rendererReady = false;
export let message = '';
</script>

<footer class="status-bar" aria-label="Editor status">
  <span><Icon name={rendererReady ? 'eye' : 'eye-off'} size="12" /> {rendererReady ? 'Renderer ready' : 'Renderer starting'}</span>
  <span><Icon name="layers" size="12" /> {selectedCount} selected</span>
  <span><Icon name="box" size="12" /> {tool} tool</span>
  <span><Icon name="panel-left" size="12" /> {support} layout</span>
  <output aria-live="polite">{message}</output>
</footer>
