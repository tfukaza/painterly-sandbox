# Painterly Sandbox long-term work

This file tracks product work that spans multiple implementation phases. Keep
completed decisions here briefly, then link to the relevant commit or design
document so the rationale survives conversation compaction.

## Now — shared design system

- [x] Define semantic color, typography, spacing, radius, control-height, and
  icon-size tokens.
- [x] Add one reusable stroke-icon component and replace single-letter
  workspace controls and mixed shell glyphs.
- [x] Normalize shared buttons, inputs, selects, file-picker labels, focus,
  disabled, selected, and destructive states.
- [x] Migrate the Project bar, Activity rail, Scene toolbar, hierarchy controls,
  asset actions, and viewport tools to the shared system.
- [x] Migrate specialized graph-node controls to shared icons while retaining
  their deliberately dense scale inside the zoomable canvas.

Acceptance: ordinary controls use the documented compact scale, icon-only
actions have an accessible name and tooltip, state does not rely on color alone,
and full/compact layouts remain usable with keyboard and pointer input.

Design guardrails are documented in `docs/design-system.md`: no thick one-sided
selection borders, all-caps micro-labels, redundant eyebrow headings, or wide
tracking used as hierarchy.

## Next — pane-by-pane UI refinement

- [x] Redesign Assets as one file-explorer-like project browser, inspired by
  Unity's Project window and Unreal's Content Browser.
- [x] Show imported assets in a clean searchable list/grid with type, name,
  thumbnail or icon, usage, and a predictable context/action menu.
- [ ] Make drag-to-scene the primary placement gesture while retaining an
  obvious keyboard/non-drag Add to scene command.
- [x] Add persisted folders with drag/drop and context-menu asset moves.
- [x] Reduce the browser toolbar to Import and Add; group Folder, Material,
  Mesh, and Particle system creation under Add.
- [x] Make renaming and reference-aware deletion behave consistently across
  Models, Materials, Textures, and Particles.
- [ ] Add type-appropriate duplication and replace/relink workflows for assets
  that can safely support them.
- [ ] Audit and refine every remaining pane/menu after the Assets browser,
  preserving the shared design-system contracts.

Acceptance: authors can answer “what assets are in this project?” at a glance,
and adding or removing an asset feels as predictable as a desktop file browser.

## Bug backlog

- [ ] Fix the ground mesh/texture normal orientation. The visible faces are
  currently inverted, so the terrain surface is primarily visible from below.
- [ ] Add a renderer regression test that verifies the ground's upward-facing
  winding and normal direction.

Acceptance: the terrain is visible and correctly lit from above, its back face
is not the primary rendered side, and the regression is covered without relying
only on a screenshot.

## Starter scene and built-in primitives

- [x] Add lightweight built-in Cube, Sphere, and Cylinder assets. Plane remains
  deferred because the authored terrain already fills the default ground role.
- [x] Expose them through the same Assets browser and placement workflow as
  imported Models rather than a separate showcase-object menu.
- [x] Give every primitive stable object IDs, transform support, material slots,
  duplicate/delete/group behavior, grounding, and portable-project persistence.
- [x] Allow any project Material and Texture graph to be assigned to primitive
  slots exactly as it is assigned to an imported mesh.
- [ ] Polish the starter scene around terrain plus a small, purposeful primitive
  set without embedding large showcase models.

Acceptance: primitives are tiny built-in definitions, behave like ordinary
scene instances, and do not reintroduce hardcoded showcase-object unions.
