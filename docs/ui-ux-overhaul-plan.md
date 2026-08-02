# UI/UX overhaul implementation plan

This is the delivery plan for the product-architecture direction defined in
[`ux-ui-product-architecture-handoff.md`](ux-ui-product-architecture-handoff.md).
It is a new delivery track after the original eight implementation phases; it
does not renumber or rewrite the frozen plan in
[`original-phase-plan.md`](original-phase-plan.md).

## Implementation checkpoint (2026-08-02)

The UX0-UX5 vertical track is implemented. The editor now uses the Build,
Terrain, Scatter, Materials, and Output workspace model described below, with a
persistent live viewport, explicit Scene/Assets browsing, contextual
Inspectors, compact drawers, and below-floor guidance.

- UX0: support fixtures, bounded startup recovery, the trusted `npm run ci`
  path, and critical browser journeys are in place.
- UX1: direct project entry, guarded replacement, honest export/recovery state,
  ProjectBar, ActivityRail, StatusBar, and the contextual shell are in place.
- UX2: multi-GLB validation, duplicate-payload detection, asset search and
  usage, the typed project reference index, non-drag placement, and safe Model
  deletion are in place.
- UX3: Material graphs are a primary workspace surface with synchronized Scene
  preview, texture/UV nodes, usage context, per-slot assignment, and atomic
  Make Unique behavior.
- UX4: Terrain authoring is workspace-local; Scatter definition editing is
  independent from the explicit, undoable Scene-active Scatter asset.
- UX5: named Cameras, still/video settings, keyframes, prerequisite messaging,
  and render actions live in Output; the old tour gate and bottom asset dock
  paths have been removed.

The frozen original product phases remain recorded separately in
[`original-phase-plan.md`](original-phase-plan.md); this checkpoint does not
renumber or reinterpret them.

## Decision and scope

Adopt the handoff's **Option B: persistent live viewport with contextual task
workspaces**. The top-level workspaces are **Build**, **Terrain**, **Scatter**,
**Materials**, and **Output**. Keep Option A (a repaired persistent pane layout)
as the fallback only if the Stage UX1 prototype fails the predeclared
context-restoration and workspace-switch tests.

The interaction target is a **scene-building sandbox with engine-grade level
and material editing**. Build, place, paint, stamp, customize, and Undo should
have the immediacy of a construction game; hierarchy, exact transforms,
reusable assets, graphs, diagnostics, and output should retain the precision of
a focused engine editor. This is the criterion for prioritizing workflows and
controls throughout the overhaul.

The overhaul must preserve:

- the live painterly Scene viewport and renderer behavior;
- the versioned `ProjectDocument`, portable bundles, recovery data, migrations,
  stable IDs, and global command history;
- direct scene manipulation, exact Inspector editing, and explicit asset
  opening;
- deep Material and Scatter graphs; and
- the existing dark moss/charcoal visual character.

The overhaul must not introduce arbitrary dock-anywhere panels, mobile
authoring, a marketplace, multi-project tabs, a plugin system, or a renderer
rewrite. UI state such as the current workspace, focused surface, drawer state,
and return location is session state, not authored project data and not part of
document Undo.

## Current baseline and verified gaps

Planning baseline: commit `c4b925c` plus the untracked UX/UI handoff. At this
revision `npm run check` passes with 276 unit tests, type-checking, and a
production build. The import -> place -> assign painterly Material path was
also browser-verified. A full browser-suite, accessibility, responsive, and
visual baseline still needs to be recorded in UX0.

The handoff's time-bounded failure counts must not be copied forward. Reproduce
each finding at the revision that implements it. The following structural gaps
are still visible in current source and define the first work:

- `IntroOverlay.svelte` gives public users only a tour entry; `?dev=true`
  bypasses the product lifecycle instead of representing it.
- `OutlinerPane.svelte` mixes Project Save/Open, Scatter, Models, Materials,
  scene actions, and the Scene tree in one narrow column.
- `workspace/store.ts` has one Scene selection and one bottom-dock target, but
  no explicit workspace, open asset, graph selection, Inspector owner, return
  context, or focus-restoration model.
- `App.svelte` owns most project, renderer, shell, import, output, and tour
  orchestration in one component.
- portable save status collapses download dispatch into `saved`; recovery
  health and durable-file state are not separate visible axes.
- `openScatterAsset` activates the Scatter definition before opening it.
- the fixed three-column/bottom-dock CSS rearranges and compresses panes at
  narrow sizes instead of switching to one primary surface plus drawers.
- shared CSS still relies on many local literals, 7-11px essential labels, and
  incomplete keyboard/focus contracts for trees, tabs, splitters, graphs, and
  dialogs.

## Architectural seams

Introduce these boundaries incrementally while keeping `App.svelte` as the
renderer-owning composition root until the shell is stable:

```text
App.svelte
├─ ProjectEntry                 startup/source choice and blocked recovery
└─ EditorShell
   ├─ ProjectBar               project, durable copy, recovery, history, jobs
   ├─ ActivityRail             Build/Terrain/Scatter/Materials/Output
   ├─ ContextBrowser           SceneBrowser or AssetBrowser
   ├─ WorkspaceSurface         live viewport plus contextual graph/timeline
   ├─ ContextInspector         scene, asset, or graph ownership
   └─ StatusBar                tool, snapping, selection, recovery, jobs
```

Create shared shell primitives under `src/ui/shell/` and task surfaces under
`src/ui/workspaces/`. Split the present `OutlinerPane` into `SceneBrowser` and
`AssetBrowser`; do not retain a second hidden copy of the same libraries.

Replace the current workspace store with explicit UI state:

- `activeWorkspace`: `build | terrain | scatter | materials | output`;
- `sceneSelection`: the ordered Scene-entry set;
- `openAsset`: deliberately opened Model, Texture, Material, or Scatter
  definition, independent of Scene selection;
- `graphSelection`: nodes/edges scoped by open graph asset;
- `activeInspectorContext`: Scene, asset, or graph, determined by focus;
- `originContext`: workspace, browser scope/location, focus target, camera/tool,
  source object and slot when applicable; and
- adaptive shell state: browser/Inspector drawer, lower split, maximized
  editor, and focus-return target.

Use stable IDs rather than DOM references for restorable context. The renderer
continues to consume Scene selection and tool mode through an adapter, so the
shell migration does not alter renderer ownership.

## UX0 - freeze the support and regression baseline

Goal: make architecture work measurable and prevent a visual rewrite on an
unknown support floor.

Work:

1. Record a clean baseline at a named commit: `npm run check`, the full
   Playwright suite, bundle round trips, blank/recovered/example startup, and
   viewport/render parity.
2. Add one trusted `npm run ci` command that includes type-check, unit, build,
   and the agreed critical Playwright project. Keep longer browser/visual suites
   separately runnable if their cost is too high for every local check.
3. Publish `docs/platform-support.md` and matching test constants. Proposed
   initial fixtures to validate before freezing are `1440x900` full,
   `1024x768` compact, a real 200%-zoom effective fixture, and `375x812`
   below-floor guidance. Browser/WebGL versions and the exact authoring floor
   remain an explicit UX0 product decision, not an inferred promise.
4. Add a bounded renderer-loading state with initialization detail, timeout,
   Retry, Open another project, and safe blocked-recovery branches. Raw errors
   may appear in diagnostics, not as the only user explanation.
5. Capture screenshot baselines for entry, Build, Materials, Terrain, Output,
   compact layout, and below-floor guidance. Add automated accessibility smoke
   checks, then record manual keyboard/focus gaps separately.
6. Predeclare prototype thresholds for context loss, task completion, workspace
   switches, and viewport occlusion. Zero unrecoverable selection/camera/tool
   loss is mandatory.

Exit gate:

- blank, recovered, example, invalid, and incompatible startup paths are
  deterministic and recovery-safe;
- full checks and critical browser journeys pass from one documented command;
- exact full, compact, 200%-zoom, and below-floor fixtures exist in code and
  documentation; and
- the Option A versus Option B prototype criteria are frozen before UX1B is
  evaluated.

## UX1 - shell, project trust, and the first vertical journey

### UX1A - tokens and accessible shell primitives

Create semantic tokens for surfaces, text, borders, accent/selection/focus,
success/warning/error/info, spacing, radii, elevation, typography, control
height, target size, and viewport overlays. Replace literals as components are
migrated rather than performing an unreviewable whole-file search-and-replace.

Build and test reusable Dialog, Drawer/Sheet, Tabs, Tree, Menu/Listbox,
Splitter, Status, and focus-return helpers. Essential copy is at least 14px,
compact metadata at least 12px, ordinary pointer targets at least 24x24, and
recurring primary controls target 32x32. Every primitive ships with default,
hover, focus, active/selected, disabled or `aria-disabled`, busy, error, and
success behavior where applicable.

Acceptance:

- keyboard and semantic contracts match the handoff's normative table;
- focus indicators and component states do not depend on color alone;
- reduced motion, 200% zoom, long labels, and missing/dense content have
  component fixtures; and
- no shell component introduces a known P1 accessibility defect.

### UX1B - direct entry and project state

Replace the tour-only gate with `ProjectEntry`: Continue recovery (name and
timestamp), New blank, Open project, Open example copy, and secondary Tour.
Keep the tour available from Help. Below the authoring floor, do not mount a
compressed editor; show supported preview/tour options or larger-screen
guidance.

Add a project-session state machine distinct from `ProjectDocument`:

- live revision: confirmed durable, exported-unconfirmed, or modified;
- portable operation: never saved, building, download started, confirmed,
  writable-handle saved, or error;
- recovery: unavailable, saving, healthy, error, or blocked-corrupt; and
- startup source: new, portable, recovery, or blocked recovery.

Implement guarded New/Open/unload flows. Modified and exported-unconfirmed work
offer Save copy, Discard, and Cancel. Opened documents validate before replacing
the live project. Corrupt recovery remains downloadable until explicitly
cleared.

Acceptance:

- autosave never claims the portable project is saved;
- browser download dispatch says `Copy download started`, not `Saved`, unless
  the author confirms it or a writable-file write resolves;
- Undo back to a known revision recomputes the correct durable state;
- Cancel preserves project and history; and
- every blocked/unavailable recovery state exposes a safe path without
  overwriting raw recovery.

### UX1C - contextual shell and Build workspace

Implement `ProjectBar`, `ActivityRail`, `ContextBrowser`, `ContextInspector`,
`StatusBar`, and workspace layout around the existing live viewport. Split the
left browser into explicit Scene and Assets tabs/scopes. ProjectBar owns
project/recovery/history/search/render state; asset libraries leave the Scene
tree.

At full desktop the live Scene viewport stays visible. At compact sizes one
primary surface remains, browser and Inspector become labeled drawers, and a
graph/timeline takeover must expose Return to scene plus selection summary.
Below-floor behavior is explicit. Splitters are pointer- and keyboard-operable
and can reset to defaults.

The first proof slice is:

> direct entry -> New blank -> Build -> Assets -> import one Model -> place two
> instances -> Scene -> select/transform -> visible Undo -> Save copy -> reload
> recovery.

Acceptance:

- Scene search/selection can never be confused with Asset open/edit;
- Build -> Materials -> Build restores camera, ordered Scene selection, tool,
  browser scope/position, open asset, graph selection, Inspector owner, and
  focus;
- the proof slice works with pointer and keyboard/non-drag commands;
- full, compact, zoom, and below-floor fixtures contain no clipped primary
  action; and
- Option B meets the UX0 thresholds. If it fails, adjust workspace boundaries
  or adopt Option A before UX2.

## UX2 - reusable asset-to-instance workflow

Add staged multi-file Model and Texture import with validation, progress,
cancel, mixed-validity commit, content-hash duplicates, collision policy,
retry, thumbnails, metadata, and size/security limits. Extend Assets with
search, type filters, usage, rename, duplicate, Replace/Relink, and safe Delete.

Build a typed project reference index for Object -> Model, slot -> Material,
Material -> Texture, Terrain layer -> Texture, Scatter instance -> definition,
and supported Scatter graph references. Reference updates are part of the same
document command and Undo step as the mutation they describe.

Acceptance:

- one Model placed three times remains one asset and three Scene instances;
- Texture import and Material use round-trip exact bytes and stable references;
- Asset search/open never mutates Scene selection, output, dirty state, or
  history;
- destructive asset actions list exact dependents and offer type-safe
  replace/reset/delete/cancel outcomes; and
- import, placement, hierarchy, and asset lifecycle have keyboard/non-drag
  paths and recovery-safe atomic tests.

## UX3 - Materials workspace and edit-scope safety

Compose a live-scene/graph Material workspace with optional isolated preview,
usage/scope context, inline compiler diagnostics, issue focus, and an accessible
graph model. At full desktop a maximized graph retains a synchronized live Scene
preview; compact takeover preserves and exposes the return path.

Material slots expose Choose, Create and assign, Edit shared used by N slots,
Make unique for this slot, and Reset to source. Entering from an object slot,
Assets, or the Materials rail records distinct origins and never guesses an
assignment.

Acceptance:

- authors can tell whether an edit affects one slot or N uses before editing;
- Make unique and Undo atomically restore asset creation and assignment;
- invalid graphs expose fallback status and focus the responsible node/edge;
- all three entry and return paths preserve Scene/open/graph/focus context; and
- add/place/connect/edit/move/delete graph journeys are keyboard complete.

## UX4 - Terrain and Scatter workspaces

Group Terrain layers, sculpt/paint/hole/water tools, brush settings, and live
feedback into one workspace. Preserve one stroke as one exact Undo entry and
provide numeric/command alternatives where a brush gesture cannot be replayed.

Before changing Scatter UI semantics, migrate `activeAssetId` to explicit Scene
Scatter instances with fixtures and raw-input recovery. Opening a Scatter
definition becomes side-effect free. Until multiple instances ship, expose the
single active limitation as a deliberate undoable `Active` control; then add
independently persistent/rendered instances after the boundary is stable.

Acceptance:

- Terrain work requires no unrelated pane;
- opening inactive Scatter definitions changes neither rendered output nor
  dirty/history state;
- legacy recovery and portable fixtures migrate idempotently while preserving
  output and definitions; and
- every Terrain/Scatter command participates in global history with complete
  focus and keyboard behavior for introduced controls.

## UX5 - Output workspace and integrated hardening

Move Cameras, saved views, render settings, timeline, and render job status into
Output. Validate support and prerequisites before enabling still/video actions.
Keep progress, cancel, retry, failure, completion, and download in the job
context. Do not wait until invocation to explain missing keyframes or unsupported
formats.

Finish integrated browser/WebGL, responsive/zoom, automated accessibility,
keyboard and assistive-technology, forced-colors, reduced-motion, and visual
regression coverage. Remove superseded tour gate, bottom dock, Outliner asset
sections, legacy status copy, and temporary adapters only after their new paths
pass parity tests.

Acceptance:

- viewport and still/video output match semantically for imported objects,
  Material/Texture assignments, Terrain, Scatter, visibility, camera, and
  painterly effects;
- unsupported or incomplete render setups are explained before invocation;
- critical journeys pass the declared browser and adaptive matrix; and
- the workspace model survives dense-scene, repeat-use, and keyboard-only
  falsification tests without unrecoverable context loss.

## Delivery and verification rules

- Ship each subphase as a vertical, revertible commit with tests and source-doc
  updates; avoid one shell mega-commit.
- Reproduce and name the handoff finding IDs addressed by each pull/commit.
- Keep `App.svelte` adapters until the new shell has parity; never couple shell
  extraction to a renderer or project-format rewrite.
- Any `ProjectDocument` schema change includes forward migration, portable and
  recovery fixtures, invalid/future-version handling, and raw recovery
  preservation.
- Every new interaction ships with keyboard, focus return, adaptive behavior,
  and accessible state; UX5 audits integration rather than postponing known
  fundamentals.
- At each exit gate run type-check, unit, production build, critical E2E,
  screenshot comparison, automated accessibility smoke, and a recorded keyboard
  walkthrough.
- Preserve the report's falsification rule: if common work requires constant
  workspace switching or loses camera/selection/tool/browser state, revise the
  boundaries instead of polishing the wrong architecture.

## Recommended first implementation batch

Begin with **UX0 plus UX1A**, then implement the UX1B/UX1C proof slice. The
smallest useful first batch is:

1. freeze support fixtures and add a critical CI command;
2. introduce semantic tokens and focus/dialog/tab/tree/splitter primitives;
3. expand `workspace/store.ts` behind compatibility selectors;
4. add direct project entry and the separate project/recovery state model;
5. add ProjectBar and ActivityRail;
6. split SceneBrowser from AssetBrowser; and
7. verify import -> two placements -> transform -> Undo -> Save copy -> recovery
   across full, compact, zoom, keyboard, and failure fixtures.

Do not begin Materials/Terrain/Scatter visual restructuring until the proof
slice establishes that workspace switching and context restoration are safe.
