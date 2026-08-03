<script context="module" lang="ts">
export type IconName =
  | 'arrow-down'
  | 'arrow-up'
  | 'arrow-left'
  | 'book'
  | 'box'
  | 'bug'
  | 'camera'
  | 'chevron-down'
  | 'chevron-up'
  | 'chevron-right'
  | 'circle'
  | 'cylinder'
  | 'close'
  | 'copy'
  | 'cut'
  | 'cursor'
  | 'download'
  | 'edit'
  | 'eye'
  | 'eye-off'
  | 'folder-open'
  | 'folder'
  | 'group'
  | 'grid'
  | 'help'
  | 'image'
  | 'layers'
  | 'list'
  | 'material'
  | 'move'
  | 'panel-left'
  | 'panel-right'
  | 'plus'
  | 'redo'
  | 'rotate'
  | 'scale'
  | 'scatter'
  | 'particles'
  | 'paste'
  | 'sliders'
  | 'terrain'
  | 'trash'
  | 'undo'
  | 'ungroup'
  | 'video';
</script>

<script lang="ts">
export let name: IconName;
export let size: number | string = 'var(--ui-icon-md)';
</script>

<svg
  class="ui-icon"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if name === 'undo'}<path d="M9 7 4 12l5 5M5 12h8a6 6 0 0 1 6 6" />
  {:else if name === 'redo'}<path d="m15 7 5 5-5 5M19 12h-8a6 6 0 0 0-6 6" />
  {:else if name === 'plus'}<path d="M12 5v14M5 12h14" />
  {:else if name === 'close'}<path d="m6 6 12 12M18 6 6 18" />
  {:else if name === 'trash'}<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
  {:else if name === 'copy'}<rect x="8" y="8" width="11" height="11" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
  {:else if name === 'cut'}<circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><path d="m8 7.5 11 8.5M8 16.5 19 8M12 12l7 6" />
  {:else if name === 'paste'}<path d="M9 5h6M9 3h6v4H9z" /><path d="M7 5H5v16h14V5h-2" /><path d="M9 12h6M9 16h5" />
  {:else if name === 'grid'}<rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" />
  {:else if name === 'list'}<path d="M9 6h11M9 12h11M9 18h11" /><circle cx="5" cy="6" r="1" /><circle cx="5" cy="12" r="1" /><circle cx="5" cy="18" r="1" />
  {:else if name === 'cursor'}<path d="m5 3 13 9-6 1.5L9 20 5 3Z" />
  {:else if name === 'move'}<path d="M12 3v18M3 12h18M12 3 9 6M12 3l3 3M21 12l-3-3M21 12l-3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3" />
  {:else if name === 'rotate'}<path d="M20 11a8 8 0 1 0-2.3 6M20 5v6h-6" />
  {:else if name === 'scale'}<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M4 4l6 6M20 4l-6 6M20 20l-6-6M4 20l6-6" />
  {:else if name === 'arrow-up'}<path d="m7 11 5-5 5 5M12 6v12" />
  {:else if name === 'arrow-left'}<path d="m11 7-5 5 5 5M6 12h12" />
  {:else if name === 'arrow-down'}<path d="m7 13 5 5 5-5M12 18V6" />
  {:else if name === 'chevron-right'}<path d="m9 6 6 6-6 6" />
  {:else if name === 'chevron-down'}<path d="m6 9 6 6 6-6" />
  {:else if name === 'chevron-up'}<path d="m6 15 6-6 6 6" />
  {:else if name === 'eye'}<path d="M2.5 12s3.5-5.5 9.5-5.5 9.5 5.5 9.5 5.5-3.5 5.5-9.5 5.5S2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" />
  {:else if name === 'eye-off'}<path d="m4 4 16 16M10.6 6.7A10.8 10.8 0 0 1 12 6.5c6 0 9.5 5.5 9.5 5.5a16 16 0 0 1-2.1 2.6M6.2 7.5A16.7 16.7 0 0 0 2.5 12s3.5 5.5 9.5 5.5c1.3 0 2.5-.3 3.5-.7" />
  {:else if name === 'folder-open'}<path d="M3 7h7l2 2h9l-2 10H5L3 7Z" /><path d="M3 7V5h7l2 2h7v2" />
  {:else if name === 'folder'}<path d="M3 6h7l2 2h9v11H3Z" />
  {:else if name === 'download'}<path d="M12 3v12M7 10l5 5 5-5M5 20h14" />
  {:else if name === 'edit'}<path d="M4 20h4l11-11-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" />
  {:else if name === 'help'}<circle cx="12" cy="12" r="9" /><path d="M9.8 9a2.4 2.4 0 1 1 3.6 2.1c-.9.5-1.4 1-1.4 2M12 17h.01" />
  {:else if name === 'book'}<path d="M4 5.5c3.2-.8 5.8-.2 8 1.8v12c-2.2-2-4.8-2.6-8-1.8ZM20 5.5c-3.2-.8-5.8-.2-8 1.8v12c2.2-2 4.8-2.6 8-1.8Z" />
  {:else if name === 'camera'}<path d="M3 8.5h4l1.5-2h7l1.5 2h4v10H3Z" /><circle cx="12" cy="13.5" r="3.5" />
  {:else if name === 'bug'}<path d="M8 8.5h8v7a4 4 0 0 1-8 0ZM10 8.5V6a2 2 0 0 1 4 0v2.5M5 11h3M16 11h3M5 16h3M16 16h3M7 6 5.5 4.5M17 6l1.5-1.5" />
  {:else if name === 'panel-left'}<rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 4v16" />
  {:else if name === 'panel-right'}<rect x="3" y="4" width="18" height="16" rx="2" /><path d="M16 4v16" />
  {:else if name === 'box'}<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3ZM4 7.5l8 4.5 8-4.5M12 12v9" />
  {:else if name === 'cylinder'}<ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 18c0 1.7 3.1 3 7 3s7-1.3 7-3" />
  {:else if name === 'terrain'}<path d="m3 18 5.5-8 3 4 2.5-3 7 7H3Z" /><path d="M3 21h18" />
  {:else if name === 'scatter'}<circle cx="6" cy="8" r="1.5" /><circle cx="16" cy="6" r="1.5" /><circle cx="12" cy="14" r="1.5" /><circle cx="19" cy="17" r="1.5" /><circle cx="5" cy="18" r="1.5" />
  {:else if name === 'particles'}<circle cx="6" cy="8" r="1.5" /><circle cx="16" cy="6" r="1.5" /><circle cx="12" cy="14" r="1.5" /><circle cx="19" cy="17" r="1.5" /><circle cx="5" cy="18" r="1.5" />
  {:else if name === 'sliders'}<path d="M4 6h7M15 6h5M4 12h3M11 12h9M4 18h10M18 18h2" /><circle cx="13" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="16" cy="18" r="2" />
  {:else if name === 'material'}<circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 0 0 16Z" />
  {:else if name === 'image'}<rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m4 17 5-5 4 4 3-3 4 4" />
  {:else if name === 'video'}<rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" />
  {:else if name === 'layers'}<path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
  {:else if name === 'group'}<rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" />
  {:else if name === 'ungroup'}<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" /><rect x="9" y="9" width="6" height="6" rx="1" />
  {:else}<circle cx="12" cy="12" r="8" />{/if}
</svg>
