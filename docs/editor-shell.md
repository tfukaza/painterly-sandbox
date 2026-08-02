# Editor shell

This document specifies the panel layout, selection model, and project document
that `product-definition.md` commits to. The persistent shell, ordered-set
selection, cross-panel undo, hierarchy editing, and project-owned GLB library
are implemented. Portable `.painterly` Save/Open now separates the validated
JSON manifest from checksummed binary GLB entries. Dock resizing, rubber-band
selection, and the terrain/material targets remain.

## The problem it solves

Today the app has one primary work surface and time-shares it between unrelated
jobs. Selecting a showcase object in the viewport replaces the node canvas with
the material editor — literally an `{#if selectedShowcaseObject} … {:else}` swap
between the two panes (`src/ui/App.svelte:846`) — so the graph and the material
cannot be seen together, and deselecting is the only way back. The view-mode
cycle (`vertical | horizontal | preview`, `src/ui/view-mode.ts`) is a second,
unrelated way the layout changes underneath the author.

Both are symptoms of the same cause: there is no editor shell. Panels are
alternatives to each other instead of parts of one workspace.

## Layout

Four regions, all persistent. No region is ever replaced by another.

| Region | Contents |
| --- | --- |
| **Outliner** (left) | The scene hierarchy — terrain, placed objects, scatter layers, lights. Selection origin and drop target. Groups and visibility toggles live here, replacing the fixed checkbox list in today's Objects tool-rail panel. |
| **Viewport** (centre) | The Babylon canvas, always visible. Gizmos, brush cursors, and selection highlight draw here. Never hidden by another panel. |
| **Inspector** (right) | Properties of the current selection. Transform for an object, brush settings for a terrain tool, parameters for a scatter layer. Contextual, but always present and always in the same place. |
| **Asset editor** (bottom, dockable, collapsible) | Opens *for an asset*, not for a selection: the material graph for a material, the scatter graph for a scatter layer. Collapsed by default. |

The rule that fixes the reported problem: **selecting an object never opens the
asset editor.** Selecting shows the object's properties in the Inspector,
including which material occupies each of its slots. Opening a material for
editing is a deliberate act — from the Inspector's material slot, or from the
material library.

Tools that take over input — sculpt, paint, place — are modes on the viewport,
indicated in the tool rail and cancelled with `Escape`. They change what
dragging in the viewport does. They do not change what is on screen.

## Selection

- Selection is a set, not a value. Today the scene holds
  `selectedShowcaseObject: ShowcaseObjectId | null`
  (`src/generator/scene.ts:4141`) plus a separate `editorCubeSelected` boolean —
  two independent single selections. Both are replaced by one ordered set of
  runtime object ids.
- The Outliner and the viewport are two views of that one set. Clicking in
  either updates both.
- Modifiers follow the convention every DCC tool uses: click replaces, shift
  extends, ctrl/cmd toggles, drag in empty viewport space rubber-bands.
- The Inspector shows the last-selected item's properties, and edits apply to
  the whole selection where the property exists on all of them.
- Terrain is selectable but not transformable. Selecting it switches the tool
  rail to the sculpt and paint brushes.

## Project document

One file replaces the four independent localStorage documents that exist today
(graph, environment, world editor, showcase materials — each with its own
version integer and its own single-slot legacy-key migration in
`src/ui/storage-migration.ts`).

| Section | Holds |
| --- | --- |
| `scene` | Placed objects: id, name, parent, transform, source asset reference, per-slot material assignments, visibility. |
| `terrain` | Heightfield data, splat weights, hole mask, surface layer list, water bodies. |
| `models` | Copied source models and stable asset metadata; GLB bytes live in binary bundle entries. |
| `materials` | The material library — every material as a graph document, keyed by stable id. |
| `scatter` | Scatter layer graphs. Today's `MeadowGraphDoc` becomes one entry here. |
| `environment` | Lighting, sky, wind, post-processing, sound. Largely today's environment document. |
| `cameras` | Named cameras and keyframe tracks for video output. |

Rules:

- The file is the authority. localStorage holds at most a recovery cache of the
  open project, never the only copy. Save/Open use the versioned `.painterly`
  container; opening a file validates it completely before replacing the live
  document, clears history from the prior project, and refreshes recovery.
- Each section keeps its own version integer, and the loader migrates forward.
  Returning `null` on a version mismatch, as `validateGraph`
  (`src/ui/graph/persist.ts:27`) does today at `GRAPH_DOC_VERSION = 39`, is
  prohibited: it silently destroys the author's work on every schema change.
- Heightfields, splat maps, and imported meshes are binary. The project is a
  container — a manifest plus binary entries — not a single JSON blob. The
  current container stores GLBs contiguously with per-entry checksums; terrain
  binary entries and optional compression extend the container later.
- Imported source assets are copied into the project rather than referenced by
  path, so a project opens on a machine that has never seen the original file.

## Undo

Undo is a property of the document layer, so that one history spans every panel
and both graph types. Today no undo exists anywhere in `src/`, and the graph
store mutates through roughly twenty-five direct methods that each clone,
publish, and schedule a save.

Those mutators become commands carrying enough state to invert. The existing
`GraphChangeClass` hint (`'live' | 'rebuild' | 'layout'`) is orthogonal and
survives — it tells the renderer how expensive a change is, not how to undo it.

Sculpt and paint strokes coalesce into one undo entry per stroke, not per
brush dab.

## What this replaces

| Today | Becomes |
| --- | --- |
| Node canvas swapped for material editor on selection | Inspector shows the selection; asset editor opens on demand |
| `view-mode.ts` three-way layout cycle | Dockable, collapsible regions |
| Objects panel with five hardcoded visibility checkboxes | Outliner over a runtime object list |
| Four localStorage documents | One project file with a recovery cache |
| `?dev=true` gating the editor behind a tour | The editor is the app; the tour becomes a project that ships with it |
