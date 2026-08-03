# Painterly Sandbox design system

Painterly Sandbox uses a compact neutral desktop-editor system. Shared values
live as `--ui-*` custom properties in `src/ui/styles.css`; visible icons come
from `src/ui/Icon.svelte` so controls do not mix letters, emoji, Unicode symbols,
and unrelated SVG styles.

## Core scale

| Role | Token | Value |
|---|---|---:|
| Dense metadata | `--ui-font-xs` | 10px |
| Labels and compact text | `--ui-font-sm` | 11px |
| Controls and body text | `--ui-font-md` | 12px |
| Panel title | `--ui-font-lg` | 14px |
| Dense/icon control | `--ui-control-sm` | 28px |
| Ordinary control | `--ui-control-md` | 32px |
| Primary/touch-friendly control | `--ui-control-lg` | 36px |
| Standard icon | `--ui-icon-md` | 16px |

Spacing follows a 4px base rhythm. Ordinary controls use 8px horizontal
padding, groups use 4–8px gaps, pane sections use 12px, and large dialog or
entry composition is allowed to use the wider spacing tokens.

## Component rules

- Use normal text buttons for commands that benefit from a visible verb.
- Use `.icon-button` only when the icon is conventional in an editor context;
  provide both `aria-label` and `title`.
- Combine `Icon` plus text for primary project/asset commands. Icons are always
  decorative because the button's accessible name comes from its visible text
  or `aria-label`.
- Use `.primary` for the single strongest action in a local surface and
  `.danger` for destructive actions. Disabled controls remain legible and do
  not respond to hover.
- Inputs, selects, and file-picker labels share the ordinary control height,
  type size, border, radius, and focus ring.
- Canvas node controls may use the dense scale when the graph is zoomable, but
  editor shell and pane controls must not fall below the documented scale.
- Application chrome has no top toolbar. The top of the activity rail is a
  compact logo trigger for one project menu containing New, Open, Export, Help,
  and bug reporting. Undo and Redo remain keyboard commands. Project names,
  workspace names, recovery prose, and multi-line save summaries stay out of
  persistent chrome.
- Scene hierarchy and project contents are separate, simultaneous surfaces.
  The left Scene pane only shows instantiated objects. The resizable bottom
  Project assets dock uses familiar file-browser navigation for Models,
  Materials, Textures, and Particles, and can collapse without hiding the scene.
  Its content area is one flat icon grid: every asset is represented by one
  consistent tile. The toolbar has exactly **Import** and **Add**; Add opens
  folders, materials, built-in meshes, and particle-system choices. User folders
  persist in the project and accept drag/drop or context-menu moves. Type filters
  stay in the navigation tree. Folder breadcrumbs expose the full nested path.
  One click selects a file; double-click opens or instantiates it, while Enter
  provides the keyboard equivalent. Rename, move, and reference-aware Delete
  commands stay in each file's context menu. Do not reintroduce category
  subsections inside the file grid.
- The Scene pane is the hierarchy itself, without a persistent title bar or
  command toolbar. Object commands belong in the shared editor context-menu
  pattern and keyboard shortcuts; row-level visibility remains available as a
  conventional hierarchy control.
- Collapsing an asset editor hides its contents without destroying the mounted
  graph, so node positions, camera state, and the active asset survive the
  round trip.
- Custom editor context menus use the shared `.editor-context-menu` contract:
  icon, command label, optional shortcut, separators between command groups,
  keyboard focus on open, Escape/outside-click dismissal, and viewport-clamped
  positioning.

## Patterns we intentionally avoid

- Do not indicate selection with a thick border on one side of a row, card, or
  control. Use a complete outline, background change, checkmark, or conventional
  selected control state instead.
- Do not transform interface labels or headings to all caps. Use normal title
  or sentence capitalization.
- Do not stack a tiny category or “eyebrow” label directly above a second,
  larger heading that names the same surface. Give each pane, section, dialog,
  and card one clear heading.
- Do not use wide letter spacing as a substitute for hierarchy. Establish
  hierarchy with type size, weight, spacing, and placement.

## Iconography

Icons use a 24×24 view box, 1.8px rounded strokes, no fill unless the symbol
requires it, and `currentColor`. Add new icons to `Icon.svelte`; do not paste a
new standalone SVG or substitute a letter/glyph in a button.
