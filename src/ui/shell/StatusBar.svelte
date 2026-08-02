<script lang="ts">
import type { AuthoringSupportLevel } from '../platform-support.js';

export let support: AuthoringSupportLevel = 'full';
export let selectedCount = 0;
export let tool = 'select';
export let rendererReady = false;
export let message = '';
</script>

<footer class="status-bar" aria-label="Editor status">
  <span>{rendererReady ? 'Renderer ready' : 'Renderer starting'}</span>
  <span>{selectedCount} selected</span>
  <span>{tool} tool</span>
  <span>{support} layout</span>
  <output>{message}</output>
</footer>
