# Painterly Sandbox UX/UI review and product architecture handoff

**Status:** target direction ready for prototyping; implementation gated on Stage 0

**Review date:** 2026-08-02

**Audience:** product, design, and implementation agents

**Recommended direction:** Scene Builder with contextual task workspaces

## Purpose

This report consolidates two related bodies of work:

1. a review of the current application's product UX, interface design,
   responsiveness, accessibility, and implementation evidence; and
2. a target product architecture based on the clarified goal: a browser-based,
   scenery-first level builder in which authors import models and textures,
   construct a scene, customize materials, shape terrain, author scatter, and
   render the result.

It is intended to be sufficient for another agent to begin Stage 0 and prototype
planning without reconstructing the design discussion. Existing product
documents remain useful technical references, but this report supersedes their
assumption that Outliner, Viewport, Inspector, and Asset Editor must all be
equally persistent. At the supported full desktop layout the live scene viewport
should remain visible; the surrounding tools should adapt to the author's
current job. Compact layouts may use an explicit graph/timeline takeover under
the viewport policy defined below.

This is not a claim that every observed defect still exists on the latest line
of code. The worktree changed continuously during inspection. Reproduce each
current-state issue before fixing it, then preserve the target decisions and
acceptance criteria even where the implementation has moved.

## Executive decision

Painterly Sandbox should present itself as a **world and scenery builder**, not
as a shader demo, a generic game engine, or a collection of panels.

More specifically, the stakeholder defines the product as a **scene-building
sandbox with engine-grade level and material editing**. Construction games such
as RollerCoaster Tycoon and Cities: Skylines, plus the stakeholder's “Tiny
Blade” reference, describe the desired immediacy: building, placing, painting,
customizing, and revising should feel direct and forgiving. The game-engine
analogy describes the required depth—hierarchy, exact transforms, reusable
assets, terrain, scatter, material graphs, cameras, diagnostics, and rendering—
not permission to add gameplay, scripting, character, or general engine
systems.

The recommended full-desktop interface is a large, persistent live scene
viewport surrounded by contextual workspaces for **Build**, **Terrain**,
**Scatter**, **Materials**, and **Output**. A project-wide bar owns file,
recovery, history, search, and render actions. A left-side browser has two
explicit scopes—**Scene** and **Assets**—and the Inspector explains the currently
focused context without erasing scene selection. Graphs and timelines appear
only when their task needs them and can expand without destroying the state
needed to return to the scene.

This direction preserves the application's strongest foundations:

- the painterly renderer and “what the viewport shows is what ships” promise;
- direct placement, terrain tools, gizmos, and live scene feedback;
- reusable model, texture, material, and scatter data;
- the portable project document, stable IDs, migrations, recovery, and unified
  history intent; and
- deep node-based material and scatter authoring.

It retires the product's weakest assumptions:

- a forced tour before entering the editor;
- assets stacked into the same area as the scene hierarchy;
- four permanent regions competing with the world at every moment;
- a graph permanently compressed below the viewport;
- opening an asset implicitly activating or rendering it;
- sample meadow content acting as product identity; and
- desktop controls simply shrinking into an unusable mobile layout.

The first implementation dependency is stability. At the review checkpoint the
public route could remain on `Loading`, and editor snapshots could show a black
viewport with raw errors while the branch was actively changing. Do not begin a
shell migration on a baseline that cannot consistently open, edit, recover, and
run its automated checks.

## Product contract

### Primary user and job

The primary user is a single environment or background artist. They want to:

1. start or resume a project;
2. import reusable models and textures;
3. place, organize, transform, duplicate, and remove scenery;
4. shape terrain and paint its surfaces;
5. create or assign materials and customize their appearance;
6. create procedural scatter and control where it appears;
7. frame the scene with cameras; and
8. export a still or video that matches the live viewport.

The useful result is a composed painterly environment, diorama, or background.
The render is the deliverable; this is not a previsualization step for another
engine.

### Product character

The app should combine two kinds of confidence:

- **sandbox immediacy:** drag, stamp, brush, experiment, and undo without fear;
- **authoring precision:** reusable assets, hierarchy, exact transforms, shared
  material scope, graphs, diagnostics, and predictable output.

The interaction can borrow the legibility of a scenery-building game, but the
data model must remain strong enough for a dense, mod-heavy scene. It can borrow
the specialized workspaces of a game engine, but it must not inherit all the
engine's breadth or panel-management burden.

### Durable product refusals

These come from the existing product contract and should not enter a redesign
backlog without an explicit product-definition change:

- gameplay scripting, triggers, or simulation authoring;
- character animation or a character-centric workflow;
- collaborative editing;
- **scene export** to glTF/USD or Unity/Unreal interchange; importing supported
  model formats remains a core journey;
- object-placement graphs or arbitrary new graph types; and
- a marketplace or preset assembly as the primary workflow;

### Excluded from this redesign, pending validation

These are not permanent refusals, but they are deliberately outside this
architecture migration. Product ownership must approve and validate demand
before adding them:

- multi-project tabs, cloud accounts, or version-control UI;
- arbitrary dock-anywhere panel management;
- full mobile authoring;
- custom scripting or a plugin surface; or
- prefabs, assemblies, or blueprints before user demand is established.

## Provenance and evidence quality

### Inputs

The direction above comes from three evidence classes:

- **Stakeholder-supplied:** the product is intended to work like a focused
  level/scenery builder, with custom models, textures, materials, and a sandbox
  feeling. A substantially new interface is acceptable.
- **Repository-observed:** the current product definition, editor shell, project
  document, renderer, UI source, tests, and running application.
- **Precedent-informed:** specialist workspace separation in Unreal, reusable
  content browsing and drag placement, focused material editing, Tiny Glade's
  reversible free-form promise, and scenery blueprint concepts in Planet
  Coaster.

The stakeholder's “Tiny Blade” reference was interpreted as likely referring to
Tiny Glade. If another product was intended, revisit only the precedent analysis;
the core product contract does not depend on that interpretation.

### Inspection scope

The source/runtime audit ran approximately 2026-08-02 10:04–10:15 PDT against
repository HEAD `c4b925cd2ded086dc227049457b92c35dcb853be` plus a dirty worktree.
During that interval, uncommitted changes included the product/editor documents,
project model/migration files, primary UI components, renderer/generator code,
and unit/E2E tests. The worktree later changed again; the commit hash alone
cannot reproduce the inspected state.

The review covered source and documentation plus runtime snapshots at
`1440×900`, `1024×768`, `900×700`, `768×900`, and `375×812`. It exercised public
entry, editor selection, Terrain and Object inspectors, the asset editor, and
graph open/collapse behavior. It did not perform destructive file operations or
claim complete coverage of successful WebGL rendering, the full tour, terrain
painting, import/export, touch input, assistive technology, forced colors, or
true browser 200% zoom.

### Volatile baseline warning

The worktree was being modified during the audit. Around the inspection window:

- the public route could remain on `Loading`;
- the editor could show a blank/black viewport and raw runtime errors;
- an `npm run typecheck` snapshot exited with 31 errors; and
- an `npm test` snapshot reported 262 passing and 16 failing tests out of 278.

Those numbers are **time-bounded diagnostics, not a durable baseline**. The
suite changed while it was being observed, and existing README test totals were
also stale. No durable command-log artifact was retained, so the counts are
orientation only and must not be used as implementation acceptance evidence.
Re-run the repository's current commands, store the logs with a timestamp and
revision/worktree description, and record a clean baseline before assigning
implementation work.

### Confidence labels used below

- **Runtime-observed:** seen in a running build at the review checkpoint.
- **Source-inferred:** behavior follows directly from inspected source but may
  not have been successfully exercised in the unstable runtime.
- **Artifact-observed:** found in documentation, tests, or generated artifacts.
- **Target decision:** proposed architecture, not a statement about shipped UI.

## What is already working conceptually

The redesign should not erase the good foundation.

- The Outliner–Viewport–Inspector–Asset Editor model correctly distinguishes a
  selected scene object from an asset deliberately opened for editing.
- A persistent viewport provides continuous visual feedback and is the most
  valuable part of the existing shell.
- Placement ghosts, cancel behavior, `Escape`, and status feedback establish a
  useful direct-manipulation vocabulary.
- Selection uses more than one visual cue, and several controls already expose
  accessible labels and states.
- Empty states often explain the next available action.
- The project layer has a defensive intent: validation, migrations, checksummed
  portable bundles, recovery, stable IDs, and one history across panels.
- The moss/charcoal editor palette and restrained olive/lime accent suit the
  painterly product. The editorial monochrome intro can remain as an optional
  showcase, not the required entry path.
- Material and scatter graphs are appropriate places for depth. They should be
  made more usable, not replaced with a preset-only system.

## Current-state findings

Severity definitions:

- **P0:** blocks entry to the core product or risks unusable work.
- **P1:** prevents a core journey, creates serious accessibility/recovery risk,
  or makes the proposed product model ambiguous.
- **P2:** materially degrades efficiency, predictability, or consistency.

Each item must be reverified against the implementation revision that takes it
on.

| ID | Priority | Evidence | Finding | Required outcome |
| --- | --- | --- | --- | --- |
| `STAB-01` | P0 | Runtime-observed | The app could not reliably reach an interactive scene; public entry stalled and editor snapshots exposed raw failures. | A supported project opens to an interactive viewport, or a bounded, comprehensible recovery/degraded path. |
| `ENTRY-01` | P1 | Source-inferred | Public entry forced the tour and did not present Continue, New, Open, or the product's value. | Direct project entry with optional tour. |
| `RECOV-01` | P1 | Source-inferred | Recovery and global history existed conceptually but were hidden; project replacement and destructive changes lacked complete visible safeguards. | Visible save/recovery health, Undo/Redo, and guarded transitions. |
| `GRAPH-01` | P1 | Source-inferred | Graph compilation could return issues/fallbacks while the application discarded the issue information, allowing silent visual degradation. | Inline issue summary and node/edge focus; no silent fallback. |
| `A11Y-01` | P1 | Source-inferred | Core node-graph operations were pointer-dependent; nodes and ports lacked a complete named, focusable keyboard model. | Keyboard-complete graph creation, connection, editing, movement, and deletion. |
| `A11Y-02` | P1 | Source-inferred | Intro/tour modal behavior did not fully isolate the workspace, trap focus, or restore focus on exit. | Correct dialog semantics, inert background, predictable focus entry/return. |
| `RESP-01` | P1 | Runtime-observed | Compact widths compressed fixed editor regions; controls clipped or overflowed instead of adapting task priority. | One usable primary surface with drawers/sheets at compact widths and zoom. |
| `A11Y-03` | P1 | Source-inferred | Animated credits visually hid links with opacity while leaving them keyboard reachable; the animation was long and continuously repeated. | Hidden content leaves the focus order; motion is stoppable and reduced-motion safe. |
| `A11Y-04` | P1 | Source-inferred | Tree, tabs, hidden file-input triggers, and panel close/return flows lacked complete composite-widget and focus behavior. | Standard keyboard navigation and focus restoration for every composite control. |
| `IA-01` | P1 | Runtime-observed + source-inferred | Project controls, asset libraries, actions, and scene hierarchy competed in one Outliner area. | Separate Scene hierarchy from Assets library. |
| `LOAD-01` | P1 | Source-inferred | Renderer readiness could poll indefinitely without a timeout, retry, compatibility explanation, or degraded branch. | Bounded loading with diagnostics, retry, and safe recovery. |
| `SCATTER-01` | P2 | Source-inferred | Opening a scatter asset could also activate it, mutate output, dirty the document, and change history. | Editing an asset never activates or places it implicitly. |
| `PROJECT-01` | P2 | Source-inferred + artifact-observed | The default meadow identity and incomplete New/name/asset lifecycle made the app feel like a sample lab rather than a general builder. | Blank, example, recovered, and opened projects are explicit; assets have complete lifecycle rules. |
| `OUTPUT-01` | P2 | Source-inferred | Video export prerequisites could be rejected only after invocation, including the two-keyframe requirement. | Prerequisites, support, progress, cancel, completion, and failure are visible before and during render. |
| `SYSTEM-01` | P2 | Source-inferred | The interface used many literal colors, very small type and targets, and inconsistent shared control states. | Semantic tokens, shared interaction states, readable density, and documented pointer/touch target policy. |
| `CANVAS-01` | P2 | Runtime-observed + source-inferred | Canvas help emphasized mouse rotate/scroll while the canvas and direct-manipulation loop lacked a declared keyboard alternative. | Focusable viewport commands and non-pointer alternatives for core scene tasks. |
| `TEST-01` | P2 | Artifact-observed | Default checks did not cover the complete Playwright suite, browser matrix, editor responsiveness, automated accessibility, or visual baselines. | CI gates the critical user journeys on declared platforms and viewports. |

### `STAB-01` — reliable entry and runtime readiness

The runtime must never leave an author deciding whether the product is loading,
broken, or incompatible. A loading state needs a bounded contract:

1. show what is being initialized;
2. time out into a plain-language error;
3. identify likely compatibility or project-migration causes;
4. offer Retry, Open another project, and recovery-safe actions; and
5. never replace the author's recovery data before a new project validates.

Exit criterion: a blank project, a recovered project, and the editable example
each reach an interactive viewport in the supported browser matrix, with a
tested failure branch for incompatible WebGL and invalid project data.

### `ENTRY-01` — project entry, not tour entry

The initial choice should reflect the author's lifecycle:

1. **Continue recovered project** with project name and autosave timestamp;
2. **New blank project**;
3. **Open project**;
4. **Open example copy**; and
5. **Take the tour**, secondary and always available from Help.

The entry screen should state the product promise in one sentence: build and
render painterly scenes from terrain, imported props, and custom materials.
Returning users should not repeat onboarding.

### `RECOV-01` — visible, trustworthy recovery

Recovery and portable save are different concepts and should be named as such.
The project bar should say `Autosaved at …` while Save/Save copy produces the
portable file. New/Open with modified work must present **Save copy**, **Discard**,
and **Cancel**; Cancel preserves document state and history.

Corrupt recovery must offer **Download raw**, **Retry**, and **Clear after
confirmation**. Deleting scene objects or referenced assets must explain scope
and offer a visible Undo or a replace/detach/cancel decision as appropriate.

### `GRAPH-01` — no silent graph degradation

Material and scatter compilers may use fallbacks to keep the scene renderable,
but the interface must not hide that fact. Surface an issue count in the graph
header, mark responsible nodes and edges, state which fallback is active, and
let the user focus each issue. The viewport can stay live while a graph is
invalid, but the user must be able to tell that rendered output is provisional.

### `IA-01` — separate world contents from reusable definitions

The current left-side information density is a model problem, not only a spacing
problem. A model asset and three placed trees are different objects. Searching,
opening, deleting, or editing the reusable model must not behave like selecting
one of the three instances. Give **Scene** and **Assets** separate, explicit
scopes while keeping them close enough for drag placement.

### Accessibility and adaptive-layout findings

The authoring floor should be explicit: desktop browser, keyboard and pointer,
with a declared minimum working viewport. At compact sizes or 200% browser zoom,
retain one primary surface and expose secondary regions as labeled drawers or
sheets. Do not claim phone authoring while compressing a desktop DCC layout into
375 pixels. Phone can support the tour, project preview, or clear “open on a
larger screen” guidance.

Core accessibility work is functional, not cosmetic:

- make node, port, tree, tab, splitter, viewport, and tool-mode behavior fully
  keyboard operable;
- expose names, roles, states, relationships, diagnostics, and current scope;
- restore focus after closing a graph, dialog, drawer, or workspace;
- provide non-drag alternatives for placement, hierarchy changes, resizing,
  and node connections;
- remove visually hidden content from focus order;
- support reduced motion and pause long animation;
- use a semantic token system with complete default, hover, focus, active,
  selected, disabled, busy, error, and success states;
- keep normal text at or above WCAG AA contrast and establish readable minimum
  type sizes; and
- use touch-sized targets only where touch is declared supported rather than
  silently implying a touch-first editor.

## Architecture portfolio

The alternatives below are target concepts, not shipped behavior.

### Option A — repaired persistent four-pane studio

Keep a global bar plus resizable Outliner, viewport, Inspector, and collapsible
bottom graph. Split Assets and Scene into tabs instead of stacking them. At
compact widths, convert side panels to drawers and let the graph maximize.

**Advantages:** least structural change; preserves current store/component
boundaries and spatial continuity.

**Strongest risk:** the viewport remains cramped and the focus path remains long
as capabilities grow. Authors may spend their time collapsing and reopening
panels.

**Falsification test:** at `1280×800` and 200% zoom, representative
import–place–material–terrain–render tasks should not require repeated panel
collapse or hide the active object. If users continually maximize one region,
permanent visibility is not earning its cost.

### Option B — persistent viewport with contextual workspaces

A narrow activity rail selects **Build**, **Terrain**, **Scatter**, **Materials**,
or **Output**. The live Scene viewport persists at full desktop; the declared
compact exception preserves its state and return path. The adjacent browser,
Inspector, and secondary editor change to match the task. Selection, camera,
undo stack, save state, and unsaved changes persist across workspaces. Opening a
material focuses Materials and provides a breadcrumb back to the source object
and slot.

**Advantages:** makes the world the product, gives each deep task enough room,
shortens focus order, and preserves live scene feedback without hiding
professional controls.

**Strongest risk:** common cross-domain work could become workspace bouncing.

**Falsification test:** instrument complete authoring sessions. If common tasks
require several workspace switches per minute, authors lose selection or camera
state, or breadcrumbs are needed repeatedly to compare two adjacent properties,
the boundaries are too strict. Fold the frequent controls into the originating
workspace or fall back toward Option A.

### Option C — radical scenery sandbox

Use a nearly full-screen world with a collection tray, drag/stamp/brush tools,
and a contextual object toolbelt. Make hierarchy optional and place advanced
material graphs behind a “Customize look” workbench.

**Advantages:** immediate, playful, and close to a scenery-building game.

**Strongest risk:** delight in a small diorama can collapse under 100–500 props,
shared materials, exact transforms, nested groups, and keyboard/screen-reader
requirements.

**Falsification test:** ask users to find, organize, and batch-revise a dense
scene with ten shared materials. Reject this direction if those tasks are slower
or more error-prone than Option B.

### Recommendation

Implement **Option B**. Keep Option A as a fallback only if testing proves that
simultaneous visibility of all regions is essential. Borrow Option C's collection
tray, stamping, and forgiving placement interactions selectively where they
improve measured task success.

## Target information architecture

### Desktop shell

```text
┌ Project ▾  Save state  Undo / Redo      Search / Commands     Preview  Render ┐
├───────┬────────────────────┬──────────────────────────┬────────────────────────┤
│ Build │ Assets / Scene     │                          │ Inspector              │
│ Terr. │ Search / filters   │      LIVE VIEWPORT       │ Selection properties   │
│ Scatt.│ Thumbnails / tree  │                          │ Materials / transforms │
│ Mater.│                    ├──────────────────────────┤                        │
│ Output│                    │ Context graph / timeline │                        │
├───────┴────────────────────┴──────────────────────────┴────────────────────────┤
│ Active tool · snapping · selection · autosave · import/render jobs            │
└────────────────────────────────────────────────────────────────────────────────┘
```

The lower split exists only where needed. It is resizable, keyboard operable,
and maximizable. A maximized graph retains live context through a split or small
preview, and returning restores camera, selection, browser position, and tool.

### Global project bar

Own these actions and states at project scope:

- project name and portable-file state;
- recovery/autosave health and timestamp;
- visible Undo and Redo with command labels where space permits;
- New, Open, Save copy, and example/help entry;
- `Cmd/Ctrl+K` command search;
- render entry and active background-job state.

### Workspace roles

| Workspace | Browser/left scope | Primary surface | Inspector/right scope | Secondary surface |
| --- | --- | --- | --- | --- |
| **Build** | Scene/Assets toggle, hierarchy, asset thumbnails, import | Live viewport and placement/manipulation | Selected object, transform, slots, metadata | Optional collection tray or placement catalog |
| **Terrain** | Terrain layers and tools | Live viewport with brush cursor | Brush, layer, surface, hole, water settings | Optional layer details |
| **Scatter** | Scatter definitions and scene instances | Live scene viewport or viewport/graph split | Focused instance or graph node; heading states which | Scatter graph when opened |
| **Materials** | Materials and textures | Live scene/graph split; optional isolated preview is additional | Focused material or graph node; usage and scope remain visible | Material graph and diagnostics |
| **Output** | Cameras and tracks | Live viewport/render preview | Format, dimensions, duration, support | Timeline and render job details |

Workspace selection changes available tools, not the identity of the selected
scene object. Entering a workspace should announce its heading and focus a
predictable landmark without wiping project context.

### Viewport invariant by layout

- At the declared **full desktop layout**, the live Scene viewport remains
  visible in every workspace. Build and Terrain make it primary. Scatter,
  Materials, and Output may split it with a graph, isolated asset preview, or
  timeline, but those surfaces do not replace the live Scene entirely.
- A maximized graph at full desktop retains a live Scene picture-in-picture of
  at least `256×144` CSS pixels, synchronized to the project camera and current
  scene selection. The author can enlarge or restore it without leaving the
  graph.
- An isolated material preview is optional and additional. It never silently
  becomes the Scene camera or changes scene selection.
- At the declared **compact authoring layout**, one primary surface may take
  over. If the graph/timeline is primary, a labeled `Return to scene` control,
  current scene-selection summary, and preserved camera/tool state are
  mandatory. This is the only supported authoring exception to visible live
  viewport persistence.
- Below the authoring floor, no compressed editor is mounted. The app shows the
  tour/read-only preview if supported or explicit larger-screen guidance.

Stage 0 must replace “declared” with exact breakpoints and test fixtures. Until
then these rules define behavior, not a claim of supported dimensions.

### Selection, open asset, and Inspector ownership

Do not overload one `selected` value. The shell needs four explicit states:

- `sceneSelection`: an ordered set of Scene entry IDs; it persists across
  workspaces until the author changes the Scene selection;
- `openAsset`: the Model, Texture, Material, or Scatter definition deliberately
  opened for details/editing; opening it does not mutate `sceneSelection`;
- `graphSelection`: the selected nodes/edges inside `openAsset`; it is local to
  that graph and never becomes Scene selection; and
- `activeInspectorContext`: the context owned by the most recently focused
  surface—Scene, asset metadata, or graph—plus a visible heading/breadcrumb.

Focus determines Inspector precedence. Focusing the viewport or Scene browser
shows the last-selected Scene entry. Focusing an asset card/details surface
shows asset metadata. Focusing a graph node/edge shows graph properties while a
compact origin summary continues to identify the source object/slot when one
exists. Closing a graph or returning to Build restores the origin surface and
focus without synthesizing a selection change.

Material entry has three explicit paths:

1. **Object slot:** record the originating workspace, object, slot,
   `sceneSelection`, camera, tool, and browser location; open the assigned or
   newly created Material with its usage scope visible.
2. **Assets browser:** open the Material with an Assets origin and no Scene
   mutation.
3. **Materials rail:** show the Material library and an empty prompt until the
   author chooses or creates a target; never guess a graph from Scene selection.

Scatter definition entry follows the same separation between Scene instance,
open definition, graph node, and return origin.

### Scene and Assets scopes

**Scene** answers “what exists in this composition?” It contains Terrain,
Environment, object/group hierarchy, scatter instances, and Cameras. A scene
search result selects, reveals, and can frame the instance.

**Assets** answers “what reusable definitions are available?” It contains
Models, Textures, Materials, and Scatter definitions, with thumbnails, search,
type filters, usage counts, size/metadata, import/create, rename, duplicate,
replace/relink where applicable, and safe delete. An asset search result opens
details or an editor; it never activates, places, or changes rendered output.

The command palette supplements these visible scopes. It does not replace their
primary controls. `Shift+A` or a visible Add button can open the same searchable
placement catalog.

## Target object model and language

Use the following user-facing hierarchy consistently:

```text
Project (.painterly; one composition initially)
├─ Scene
│  ├─ Terrain (heightfield, surface layers, holes, water)
│  ├─ Environment
│  ├─ Object instances → Model asset + per-slot Material assignments
│  ├─ Scatter instances → Scatter definition + region/mask/seed/visibility
│  └─ Cameras
├─ Assets
│  ├─ Models
│  ├─ Textures
│  ├─ Materials
│  └─ Scatter definitions
└─ Output settings
```

### Required semantics

- **Project** is the named working document. Its portable `.painterly` file is
  the user-controlled durable authority/checkpoint. While editing, the live
  ProjectDocument can be newer; local recovery protects that unsaved state but
  is a fallible cache and never the only promised durable copy.
- **Scene** is the composition inside the project.
- One imported **Model** can back many distinct **Object instances**.
- A **Material** can be shared by many slots and can reference Texture assets.
- A **Scatter definition** is reusable authoring data; a **Scatter instance** is
  what exists in the Scene. Opening a definition never activates it.
- Environment and Camera should be selectable Scene entries.
- Example content is an ordinary editable template copy, not a hardcoded object
  class or product identity.
- Start with one Scene per Project. Do not add multi-scene or multi-project tabs.

### Project-wide reference index

Usage cannot be a generic count computed only for object slots. Maintain a typed
reference index with referrer type, referrer ID, property/path, and target asset
ID for at least:

- Object instance → Model;
- Object material slot → Material;
- Material graph node → Texture;
- Terrain surface layer → Texture;
- Scatter instance → Scatter definition; and
- Scatter definition node/input → Model, Material, or Texture where supported.

The index drives usage counts, Replace, Make unique, safe delete, purge-unused,
migration validation, and diagnostics. A mutation and its reference-index update
must be one document command and one Undo step.

### Material assignment and scope

Every material slot should expose these actions where applicable:

- **Choose material**;
- **Create and assign**;
- **Edit shared material — used by N slots**;
- **Make unique for this slot**; and
- **Reset to source**.

The UI must state whether an edit affects one slot or every use of a shared
material. Usage tracking is therefore a prerequisite for safe deletion, “Make
unique,” purge-unused, and trustworthy material editing.

For the initial architecture, an object slot has exactly one of two states:

- `source`: use the immutable material descriptor embedded in/imported with the
  Model asset; or
- `project-material`: reference one reusable Material asset ID.

Do not add inline per-instance material-parameter overrides in this migration.
**Reset to source** removes the project-Material assignment and restores the
imported source descriptor. **Make unique** duplicates the currently effective
look into a new Material asset, assigns that ID only to the chosen slot, and
records asset creation plus assignment as one undoable command. Usage counts
count explicit Material references; the Model's source descriptor is metadata,
not a hidden Material-library asset.

### Asset deletion and lifecycle

Every asset type needs consistent Create/Import, Rename, Duplicate,
Replace/Relink where relevant, Usage, and Delete behavior. Referenced deletion
must show exact typed dependents; a generic `Detach` action is unsafe.

- **Model:** replace with a validated compatible Model, delete the listed
  dependent instances/nodes as an explicit destructive choice, or cancel.
- **Texture:** replace, remove the specific graph/layer reference and expose its
  declared fallback, or cancel.
- **Material:** replace, reset affected object slots to their Model source
  material where valid, or cancel.
- **Scatter definition:** replace the definition for dependent instances,
  delete those instances explicitly, or cancel.

Each choice is atomic, undoable, and persists identically to recovery and the
portable bundle. `Purge unused` is project-level and previews exact count and
size. Imported Model and Texture byte size should remain inspectable.

### Scatter migration contract

The current persisted model stores Scatter definitions plus one
`activeAssetId`; the target stores reusable definitions plus Scene instances.
The schema migration must:

1. preserve every definition's ID, name, graph, referenced assets, and authored
   parameters unchanged;
2. create exactly one visible Scene Scatter instance referencing the former
   `activeAssetId`, with a stable generated instance ID and defaults that
   preserve the old full-scene region/mask behavior;
3. preserve all non-active definitions without creating hidden instances;
4. preserve seed and rendered output to the renderer's declared deterministic
   tolerance;
5. run identically for portable bundles and local recovery, be idempotent, and
   validate the complete migrated reference graph before replacing live data;
   and
6. keep the original raw recovery/bundle available if migration or validation
   fails.

Add fixture tests for multiple definitions, a non-first active definition,
referenced Model/Material/Texture assets, missing references, corrupt recovery,
and a migrate → save → reopen round trip.

## Core target journeys

### 1. Start or return

1. Show recovered project name and timestamp when recovery exists.
2. Offer Continue, New blank, Open, editable Example, and optional Tour.
3. A blank project begins with flat terrain, baseline environment, and a camera,
   but no showcase props.
4. Ask for a project name at or before the first portable save, not before the
   user can explore.
5. Keep a collapsible first-project checklist tied to real work: shape terrain,
   import/place a prop, assign/edit a material, save/render.

### 2. Import models and textures, then place a model

The initial committed contract is self-contained `.glb` for Models and
`.png`/`.jpg`/`.jpeg`/`.webp` for Textures. External-file `.gltf` is not accepted
until the importer has an explicit multi-file dependency, URI, collision, and
portable-bundle contract. Unsupported files remain outside the document and get
a useful explanation; scene-export prohibitions do not restrict model import.

1. Stage one or several files outside the ProjectDocument.
2. Validate extension/MIME and decoded bytes, security/size limits, model
   dependencies, duplicate content, name collisions, and thumbnail generation
   before mutation.
3. For a mixed-validity batch, retain valid staged items and list each failure;
   let the author commit valid items, retry failed items, or cancel everything.
   Cancel before commit causes no document, dirty, recovery, or history change.
4. Detect duplicate bytes by content hash. Offer **Reuse existing**, **Import
   another copy**, or an explicit compatible **Replace**. Name collisions alone
   receive a visible suffix and never reuse identity silently.
5. Commit the accepted batch as one undoable command and keep one reusable asset
   record per imported item.
6. For a Model, drag to the viewport or choose Place. Show a named placement
   ghost with snapping, rotate, repeat-placement, commit, and `Escape` cancel.
7. Each placement commit creates a distinct Object instance with a stable ID;
   the Model remains available for later placements.
8. For a Texture, open or create a Material, add/select its Texture input, and
   choose the imported Texture without creating a Scene object.
9. Save and recover the exact imported bytes, stable IDs, references, and
   thumbnails/derivable metadata according to the portable format contract.

### 3. Compose and organize

1. Viewport and Scene selection stay synchronized.
2. Gizmos support fast manipulation; Inspector fields support exact values.
3. Multi-select, group, hierarchy, duplicate, visibility, and delete are
   undoable project commands.
4. Scene search reveals and frames an object without changing its asset.
5. Tool modes are visibly active and always cancel with `Escape`.

### 4. Assign and edit a material

1. Select an object and inspect its source slots/current assignments.
2. Choose, create-and-assign, edit shared, make unique, or reset.
3. Open Materials with an explicit target. Object-slot entry records the source
   object/slot; Assets entry records the library origin; direct rail entry waits
   for the author to choose/create a Material.
4. Show shared usage scope before an edit.
5. Keep the live scene or an isolated preview visible while editing.
6. Show graph issues inline and deep-link to their source.
7. Opening from Assets or the rail never assigns the Material or mutates Scene.
8. Return to the exact origin with camera, `sceneSelection`, focus, tool, and
   browser location restored.

### 5. Shape terrain

1. Select Terrain or enter the Terrain workspace.
2. Choose a clearly named sculpt, smooth, flatten, surface paint, hole, or water
   tool.
3. Show cursor size/strength and affected layer in the viewport.
4. Coalesce one brush stroke into one Undo step.
5. Preserve camera and selection when moving to another workspace.

### 6. Author scatter

1. Create or edit a Scatter definition in Assets.
2. Add a Scatter instance to Scene.
3. Configure its definition, mask/region, density, seed, visibility, and other
   instance properties.
4. Opening a definition does not activate it, dirty the project, or change
   output.
5. Until multiple instances are supported, expose the current single active
   state as an explicit, undoable control rather than coupling it to Open.

### 7. Frame and render

1. Add or select a Camera in Scene.
2. Save the view and add/edit/preview timed keyframes.
3. Validate browser support and prerequisites before enabling each render type.
4. Explain disabled actions accessibly—for example, video requires at least two
   keyframes.
5. Keep progress, cancel, completion/download, and failure/retry contextual to
   the render job.

### 8. Save, replace, and recover

1. Display portable-checkpoint state and autosave/recovery health as separate
   statuses.
2. Use **Save** only when a writable file handle is available and a write can be
   confirmed; otherwise use **Save copy** for a browser download.
3. Validate an opened project completely before replacing the live document.
4. Guard modified work with Save copy, Discard, Cancel.
5. Keep one project-wide Undo/Redo history across scene, graph, terrain, and
   output changes.
6. Make corrupt recovery downloadable before it can be cleared.

### Portable-save, modified, and recovery state model

Track these axes independently rather than folding them into one `saved` label:

| Axis | Required states | Rule |
| --- | --- | --- |
| Live document | `clean-at-confirmed-durable`, `exported-unconfirmed`, `modified` | Compare current revision/hash with `lastConfirmedDurableRevision`; New/Open/unload guards remain active for both unconfirmed and modified work. |
| Portable action | `never-saved`, `building`, `download-started`, `user-confirmed`, `write-confirmed`, `error` | Track `lastExportedRevision` separately. Only a resolved file-handle write or explicit author confirmation advances `lastConfirmedDurableRevision`. |
| Recovery cache | `unavailable`, `saving`, `healthy(timestamp, revision)`, `error`, `blocked-corrupt` | Autosave changes only this axis and never clears portable modified state. |
| Startup source | `new`, `opened-portable`, `continued-recovery`, `blocked-recovery` | Always identify the source and timestamp to the author. |

Required transitions:

- Classify the live revision with a three-way rule: equality with
  `lastConfirmedDurableRevision` is `clean-at-confirmed-durable`; equality only
  with `lastExportedRevision` is `exported-unconfirmed`; anything else is
  `modified`. Undo recomputes this state. Both latter states keep
  New/Open/unload safeguards active.
- A successful recovery write updates recovery timestamp/revision only. An
  unavailable/quota/serialization failure remains persistently visible with a
  manual Save copy action; an unrelated successful download must not turn it
  healthy.
- A successfully built and validated bundle may advance `lastExportedRevision`.
  Download fallback says `Copy download started` and enters
  `exported-unconfirmed`; it does **not** advance the confirmed durable revision
  or remove New/Open/unload safeguards because browser completion/cancellation
  is unobservable. The author may explicitly confirm that the file arrived,
  after which that exported revision becomes confirmed durable.
- A known build/write/download-dispatch failure advances neither revision and
  leaves modified state unchanged.
- Where a writable handle is supported, clear modified state only after the
  write promise resolves, advance both revisions, and label it `Saved`.
- If the document is modified while recovery is unhealthy, keep a persistent
  warning and manual-save action and warn before page unload.
- Opening a portable copy for the same Project when a newer/different recovery
  snapshot exists presents **Keep recovered**, **Open portable copy**, and
  **Download recovery first**. Do not overwrite either snapshot before choice.
- A corrupt or unsupported recovery payload stays byte-for-byte downloadable
  until the author explicitly clears it after confirmation.

## Visual and interaction system direction

Retain the dark moss/charcoal identity and painterly accents, but turn the CSS
into a semantic system rather than a set of local color literals.

At minimum define tokens for:

- canvas, panel, raised surface, overlay, and input backgrounds;
- primary, secondary, muted, inverse, and disabled text;
- accent, selected, focus, success, warning, error, and info states;
- subtle, normal, strong, and selected borders;
- spacing, radii, type scale, control height, icon size, and elevation; and
- viewport overlays distinct from ordinary chrome.

Every shared button, field, tab, tree row, card, node, port, menu item, and
splitter needs a complete state contract. Density may be professional and
compact, but 7–11px labels and 22px primary targets should not carry essential
work. Establish the desktop pointer target floor, the touch-supported target
floor, and the minimum readable text scale explicitly.

Use thumbnails and image previews where visual recognition is faster than
names, especially Models, Textures, and Materials. Preserve text labels and
metadata for accessibility and disambiguation. Avoid turning the app into a
generic card gallery: Scene hierarchy and exact property editing remain compact
and information-dense.

### Normative accessibility contract

Target **WCAG 2.2 Level AA** for application chrome and authored workflows.
Accessibility is a gate for each implementation stage, not a final hardening
pass.

- Normal text has at least `4.5:1` contrast; large text at least `3:1`.
- UI component boundaries/states and focus indicators have at least `3:1`
  contrast against adjacent colors. Focus indication is visible on every
  operable element, at least a 2 CSS-pixel perimeter-equivalent, and never
  depends on color alone.
- Essential UI copy is at least `14px`; compact metadata may be `12px` but cannot
  carry instructions, errors, or the only label. Nothing essential is 7–11px.
- Pointer targets meet the WCAG 2.2 AA `24×24` CSS-pixel minimum or its spacing
  exception; recurring primary editor controls target at least `32×32`. Any
  surface declared touch-supported uses at least `44×44` targets.
- Native `disabled` is used when a control should leave the tab order. When an
  unavailable action must remain discoverable, use focusable `aria-disabled`
  with an adjacent/associated reason and suppress activation.

| Pattern | Keyboard and semantic contract |
| --- | --- |
| Dialog | `role="dialog"`, accessible name, `aria-modal="true"`, inert background, deliberate initial focus, trapped `Tab`, `Escape` when dismissible, and focus returned to the invoker. |
| Compact drawer/sheet | Modal behavior follows Dialog; a persistent desktop side panel is a named landmark instead. Closing returns focus to its toggle or logical successor. |
| Tabs | `tablist`/`tab`/`tabpanel` relationships; one tab stop; Left/Right (or Up/Down by orientation), Home/End, documented automatic/manual activation, and focus preserved when panels update. |
| Tree | `tree`/`treeitem`, levels/expanded/selected states; arrows navigate and expand/collapse, Home/End, typeahead, documented Shift/Ctrl/Cmd multi-select, and a non-drag reparent command. |
| Menu/command results | Correct menu/listbox pattern, arrows, Home/End, typeahead/filter, Enter/Space activation, `Escape` close, and return focus. Do not mix menu and listbox semantics. |
| Splitter | Focusable `separator` with orientation and value/min/max; arrows resize by a step, modified arrows resize faster, Home/End reach bounds, and a command resets the layout. |
| Graph | Named focusable nodes and ports; visible Add command; deterministic keyboard placement; Enter starts/confirms port connection, `Escape` cancels, Delete removes with Undo, arrow/modifier commands move nodes, and the Inspector exposes the focused node. No pointer-only operation. |
| Viewport | Named focusable region, shortcut/help entry, visible current tool, `Escape` cancellation, Scene-tree selection/frame alternative, command-based placement, numeric transforms, and keyboard camera controls. Canvas gestures are never the sole path to a core result. |

Automated accessibility checks cover semantics and common regressions; stage
exit also requires a keyboard walkthrough. Assistive-technology and forced-color
walkthroughs are required before product hardening exits.

## Responsive and platform policy

The editor is a desktop-browser authoring tool. Stage 0 must publish a versioned
support-floor document and matching test constants that declare:

- supported browsers and WebGL capabilities;
- keyboard and pointer as required authoring inputs;
- a minimum supported CSS viewport width/height;
- behavior at 200% browser zoom; and
- the full-desktop and compact authoring breakpoints; and
- the exact below-floor behavior.

The decision must include exact CSS width and height, the actual 200%-zoom test
fixture, browser versions, WebGL feature probes, and required inputs. Validate at
the floor, immediately above and below each breakpoint, and at `375×812` where
unsupported authoring guidance must be explicit. Until this deliverable lands,
the viewport sizes used in this audit are test candidates, not support claims.

Recommended compact behavior:

- keep only one primary surface visible;
- switch the browser and Inspector to labeled drawers/sheets;
- keep the project bar's recovery and exit actions reachable;
- allow the graph/timeline to become primary under the explicit compact
  exception while retaining selection/camera state and a clear return path;
- never horizontally clip primary actions; and
- restore focus and state when a drawer or workspace closes.

On phone, offer the tour, project preview if feasible, or explicit guidance to
open the editor on a larger screen. Do not present a squeezed full editor as a
supported experience. A touch-first editor is a separate validated roadmap
decision.

## Preserve, retire, and defer

### Preserve

- painterly rendering and live scene feedback;
- direct placement and manipulation;
- terrain, material, scatter, and output capability;
- stable runtime IDs and project-owned assets;
- portable `.painterly` project bundles;
- project validation, forward migration, recovery, and global history;
- deep material/scatter graphs;
- the existing visual identity, refined into tokens; and
- the tour as optional inspiration/help.

### Retire

- forced tour gating;
- assets stacked into the Outliner hierarchy;
- all four regions remaining equally persistent for every task;
- graph editing permanently competing with the viewport;
- `Open` meaning `Activate`;
- the sample meadow acting as the default product identity;
- raw errors, debug metrics, or performance readouts in primary chrome;
- microscopic type and hit targets; and
- hardcoded legacy/showcase object rosters.

### Defer until validated

- prefabs/assemblies/blueprints;
- a cloud asset marketplace;
- multi-project or multi-scene tabs;
- version-control UI;
- a deliberately scoped plugin surface that does not introduce gameplay
  scripting; and
- mobile full-editor support.

## Staged implementation plan

The migration should be incremental, reversible, and tested at each boundary.
Do not rewrite the renderer or project document merely to change the shell.
Every stage owns the semantics, keyboard behavior, focus handling, responsive
behavior, and accessible states of the components it introduces. Stage 5 audits
and hardens the integrated product; it must not inherit known P1 accessibility
failures from Stages 1–4.

### Stage 0 — stabilize and establish the baseline

**Work**

- finish or isolate the active project-format migration;
- make type-check, unit, and critical browser tests deterministic;
- reproduce and fix indefinite loading/raw-error entry paths;
- update stale test totals and support documentation;
- publish the exact browser/WebGL/input/viewport/zoom support-floor document and
  test constants described above;
- store timestamped command logs tied to commit plus dirty-state description;
- capture current critical-journey, output-fidelity, accessibility, and visual
  baselines; and
- before prototype testing, approve numerical non-inferiority margins for task
  completion/time/error, context-loss tolerance, workspace-switch overhead, and
  viewport occlusion. Do not choose thresholds after seeing Option B results.

**Exit gate**

- blank, recovered, and example projects reliably reach the editor;
- current project data survives migration or produces a safe recovery choice;
- CI has one trusted command for the agreed baseline;
- no redesign work depends on an unstable document schema;
- the support-floor document has exact full, compact, below-floor, and 200%-zoom
  fixtures; and
- architecture comparison tasks and pass/fail margins are recorded before the
  Stage 1 prototype is evaluated.

### Stage 1 — language, shell prototype, and project trust

**Work**

- commit Project, Scene, Object instance, Model, Material, Texture, Scatter
  definition, and Scatter instance terminology;
- implement direct entry with Continue, New blank, Open, Example, and optional
  Tour, including first-save naming;
- implement the portable-checkpoint/modified/recovery state model, guarded
  New/Open, blocked/corrupt/unavailable recovery, and visible Undo/Redo;
- add the project bar with distinct portable and recovery status;
- prototype the activity rail and Build workspace around the existing viewport;
- split the left browser into Scene and Assets scopes;
- preserve existing store/renderer behavior behind an adapter while introducing
  explicit `sceneSelection`, `openAsset`, `graphSelection`, and
  `activeInspectorContext` state;
- implement dialog, drawer, tab, tree, focus-restoration, compact-layout, and
  keyboard-operable splitter primitives once in the shell; and
- prototype Option A and Option B far enough to compare import–place–material,
  terrain–scatter, and camera–render tasks before committing Stages 2–4.

**Exit gate**

- users can identify whether an item is in Scene or Assets;
- direct entry and modified New/Open transitions satisfy the complete recovery
  state model, including unavailable storage and newer-snapshot conflict;
- Build → Materials → Build restores camera, all selection/open/focus state,
  tool, and browser location;
- the shell works with keyboard at full, compact, below-floor, and 200%-zoom
  fixtures with no known P1 accessibility regression; and
- Option B meets the predeclared Stage 0 non-inferiority margins. If it fails,
  revise its workspace boundaries or adopt Option A before Stage 2.

### Stage 2 — complete the reusable asset-to-instance loop

**Work**

- the declared GLB and image import contract: staging, validation, partial
  failure/cancel, duplicate/collision policy, progress, retry, thumbnails, and
  metadata;
- Models/Textures browsing, search, filters, and the complete typed reference
  index;
- direct drag/place plus a non-drag placement command;
- explicit one-asset/many-instance semantics;
- exact transforms, hierarchy, grouping, duplicate/delete, and visible history;
- type-specific asset rename, duplicate, relink/replace, usage, and safe
  deletion; and
- accessible import dialogs, progress/errors, asset browsing, placement,
  hierarchy editing, and non-drag alternatives as part of the feature.

**Exit gate**

- a first-time author can import, place, transform, and find a prop unassisted;
- one model placed three times remains one asset and three instances;
- an imported Texture can be used by a Material and survives portable/recovery
  round trips with its bytes and references intact;
- asset search never mutates the scene; and
- all import/lifecycle mutations are atomic, undoable, recovery-safe, and pass a
  keyboard walkthrough.

### Stage 3 — Material workspace and scope safety

**Work**

- source-versus-project Material slot semantics and
  Choose/Create/Edit-shared/Make-unique/Reset actions;
- material reference/usage index and exact deletion consequences;
- graph/live-scene/isolated-preview composition that meets the full/compact
  viewport invariant;
- inline compiler diagnostics with node/edge focus;
- complete keyboard graph model and accessible splitters; and
- all three Material entry paths, context breadcrumb, Inspector precedence, and
  exact state/focus restoration.

**Exit gate**

- authors know whether a material edit affects one slot or N uses;
- Make unique and its Undo restore both assignment and asset state;
- an invalid graph explains its fallback and focuses the source;
- object-slot → Material → node → Build and Assets → Material → return preserve
  the specified scene/open/graph states without implicit assignment; and
- the entire representative graph journey is keyboard operable with no known
  P1 accessibility regression.

### Stage 4 — task-specific Terrain and Scatter workspaces

**Work**

- organize terrain tools, layers, brush settings, and scene feedback as one task;
- verify one-stroke/one-Undo behavior and provide exact-input/command alternatives
  for pointer brush outcomes where direct strokes cannot be reproduced;
- implement and fixture-test the bounded `activeAssetId` → Scene Scatter
  instance migration before changing UI semantics;
- separate Scatter definitions from Scene instances in model and UI;
- stop Open from activating or changing output;
- expose the temporary single-active limitation honestly; and
- add multiple simultaneous scatter instances only after the model boundary is
  stable. Keyboard/focus behavior ships with each terrain/scatter control.

**Exit gate**

- terrain work does not require unrelated panes;
- every terrain/scatter change participates in global history;
- opening a non-active scatter definition is side-effect free;
- independent scatter instances pass persistence and rendering tests when
  introduced; migration preserves all prior definitions and old rendered output
  to the declared tolerance with raw recovery retained on failure.

### Stage 5 — Output workspace and product hardening

**Work**

- scene-owned cameras, timeline, saved views, and render settings;
- preflight support/prerequisite validation;
- background job status, progress, cancel, retry, and completion;
- viewport-to-still/video semantic and visual-fidelity validation;
- integrated browser-matrix, responsive/zoom, automated accessibility,
  assistive-tech, forced-color, reduced-motion, and visual-regression audits;
- fix integration defects in focus return, contrast, targets, and composite
  widgets rather than deferring component fundamentals here; and
- measure the new architecture against both novice and dense-scene tasks.

**Exit gate**

- unsupported or incomplete render setups cannot fail only after invocation;
- output contains the same visible scene content, assignments, camera, and
  painterly effects as the viewport, with only declared/tolerance-tested
  resolution, codec, or browser differences;
- the critical journey passes on declared platforms and adaptive layouts;
- automated accessibility checks are complemented by keyboard and assistive-tech
  walkthroughs; and
- the recommended architecture survives the falsification criteria below.

## Acceptance test catalogue

These tests are architecture requirements, not optional polish.

### Project and recovery

- Create a named blank project, make an edit, save with the chosen filename, and
  reload from recovery.
- After an unconfirmed export, an edit is `modified`; Undo exactly to the
  exported revision returns to `exported-unconfirmed`, not clean. Only Undo to
  the confirmed durable revision becomes clean, and autosave never changes this
  classification.
- A known failed bundle build/write/download dispatch advances neither exported
  nor confirmed durable revision and does not claim success. Download fallback
  says `Copy download started` and remains guarded until explicit author
  confirmation; only a completed writable-handle write says `Saved`.
- A canceled or browser-blocked download followed by New, Open, or unload still
  guards the unconfirmed revision and offers retry/Save copy; it cannot silently
  discard work.
- Opening another project while modified offers Save copy, Discard, and Cancel;
  Cancel preserves document and history.
- An opened project validates fully before replacing the live one.
- Corrupt recovery can be downloaded and cleared without being overwritten
  first.
- If storage is unavailable or quota fails after edits, recovery remains visibly
  unhealthy, a persistent manual Save copy action and unload warning remain,
  and a later download does not mark recovery healthy.
- Opening an older/different portable copy of the same Project while newer
  recovery exists requires an explicit source choice and can download recovery
  first.
- Visible Undo/Redo accurately describes and reverses changes across workspaces.

### Scene and assets

- Import one Model and place three instances; verify one asset ID and three
  instance IDs.
- Import one supported Texture, use it in a Material assigned to the Model, save
  a portable copy, reopen/continue recovery, and verify bytes, IDs, references,
  and rendered use remain intact.
- A batch containing valid and invalid imports can commit only the valid staged
  items or cancel without partial document/history/recovery mutation; duplicate
  and name-collision choices follow the declared policy.
- Scene search selects/reveals/frames an object; Asset search opens details
  without scene mutation.
- Deleting a referenced asset reports exact usage and cannot silently detach it.
- Model, Texture, Material, and Scatter deletion each exercise their typed
  Replace/fallback/dependent-delete/cancel paths and Undo, including Terrain
  layer → Texture and Scatter definition → Model references.
- Keyboard/non-drag placement can create an instance and cancel safely.
- A 100-object scene can be searched, grouped, batch-edited, and navigated
  without losing the active object.

### Materials and graphs

- Create and assign a Material from an object slot while retaining object
  selection and live viewport context.
- Direct Materials-rail entry shows the library until a target is chosen;
  Assets entry opens without assignment or Scene mutation.
- Editing shared material states the number of affected uses.
- Make unique changes only the selected slot; Undo restores assignment and
  material asset state.
- Reset to source restores the imported Model material descriptor and removes
  only the explicit project-Material reference.
- Object slot → Material → graph node → Build and Scatter instance → definition
  → graph node → Scene preserve `sceneSelection`, `openAsset`, graph-local
  selection, Inspector context, focus, camera, tool, and origin browser state.
- Invalid wiring exposes an issue and focuses its node/edge.
- Keyboard-only users can add, place, connect, edit, move, and delete graph
  nodes, and cancel intermediate operations.

### Terrain and scatter

- A terrain brush stroke creates one Undo entry and restores exactly.
- Opening a non-active Scatter definition does not change rendered output,
  active state, dirty state, or history.
- A Scatter definition can be added deliberately as a Scene instance.
- Legacy project/recovery fixtures migrate `activeAssetId` to exactly one Scene
  instance, retain all inactive definitions/references, remain idempotent, and
  preserve raw input when validation fails.
- Once supported, two Scatter instances render, persist, hide, and undo
  independently.

### Output

- Still/video actions explain missing prerequisites before invocation.
- Video remains disabled with an accessible explanation until at least two
  usable keyframes exist.
- Render progress, cancel, failure/retry, and completion/download are reachable
  without leaving the job context.
- Browser/WebGL incompatibility enters a tested, recovery-safe branch.
- A viewport/render parity matrix covers imported props, source and project
  Materials, imported Textures, Terrain layers/holes/water, Scatter,
  visibility, camera framing, and painterly post-effects. Semantic state must
  match exactly; resolution-dependent effects and video codec/color differences
  are allowed only when documented before render and inside versioned,
  baseline-derived image thresholds.

### Adaptive layout and accessibility

- At the exact Stage 0 full and compact floors, immediately across each
  breakpoint, and at the actual 200%-zoom fixture, there is one usable primary
  surface and no clipped primary action. At `375×812`, unsupported authoring is
  withheld with clear guidance.
- Build → Materials → Build restores camera, selection, tool, and browser
  position.
- At full desktop every workspace keeps the live Scene viewport visible; a
  maximized graph keeps a synchronized `256×144`-minimum Scene preview. Compact
  takeover preserves state and exposes Return to scene.
- Dialogs, drawers, workspaces, and the maximized graph restore focus to their
  invoker or the next logical target.
- Hidden animated content is absent from the focus order; motion can pause and
  respects reduced-motion preferences.
- Dialog, drawer, tabs, tree, menu/listbox, splitter, graph, and viewport pass
  the normative role/key/focus/return contracts in this report.
- Text, components, focus indicators, type sizes, and targets meet the stated
  WCAG 2.2 AA design-system contract.

## Validation and falsification plan

Do not invent target improvements without a baseline. Measure the current shell
in Stage 0, approve the numeric non-inferiority/improvement margins before
seeing prototype results, then compare Options A and B at the Stage 1 decision
gate. The measures below are a planned protocol, not evidence that the target
architecture has already succeeded.

Recommended measures:

- time to first imported prop placed;
- unassisted completion of import → place → transform → restyle;
- ability to explain asset versus instance correctly;
- wrong-scope/shared-material edits;
- workspace switches per task and context-restoration errors;
- time and error rate locating, grouping, and batch-editing in a 100-object
  scene;
- Undo success and recovery success;
- graph-issue discovery and resolution;
- render completion/failure recovery; and
- keyboard-only completion of the core graph and scene journeys.

Reject or revise the recommended workspace architecture if:

- routine tasks produce constant workspace bouncing;
- camera, selection, open asset, tool, or browser position is lost;
- dense-scene management is slower or more error-prone than the current
  hierarchy;
- material-scope mistakes remain common despite the new language; or
- authors maximize or pin every region so often that Option A better reflects
  their actual work.

The Stage 1 comparison must include at least import → place → material edit,
terrain → scatter revision, camera → render setup, and a dense 100-object
management task. It records task completion, time/error against the Stage 0
margin, actual versus ideal workspace transitions, any loss of context, and the
portion of direct-manipulation time that the viewport is occluded. Zero
unrecoverable context-loss errors is mandatory. Do not commit Stages 2–4 to
Option B merely because its prototype looks cleaner.

## Open decisions for product ownership

These have bounded decision deadlines; none requires reopening the whole
direction.

1. What exact desktop browser/WebGL matrix and minimum CSS viewport are
   supported? Decide and publish this before Stage 0 exits.
2. Should the activity be labeled **Build**, **Scene**, or **World**? `Build` is
   recommended for the action; retain `Scene` for the composition/data scope.
3. Are Environment and Cameras selectable Scene entries? **Yes** is recommended.
4. What default split proportion best preserves live-scene readability beside
   representative Material/Scatter graphs? A maximized graph still requires the
   specified minimum Scene picture-in-picture.
5. What is the short-term UI for the renderer's single active Scatter asset
   before true instances land? Use an explicit undoable `Active` control.
6. Does phone support stop at tour/read-only preview, or is project preview a
   committed feature? Do not imply authoring support by default.
7. When user evidence exists, are reusable prop assemblies important enough to
   become a first-class asset type? Until then, use groups and duplication.
8. Is confirmed writable-handle **Save** supported in the browser matrix, or is
   **Save copy** the only portable action? Decide before Stage 1 status copy is
   implemented.
9. What decoded-size, dimension, complexity, and security limits apply to GLB
   and image import? Publish them before Stage 2 exits.

## Implementation handoff checklist

Before changing code, the next agent should:

1. read this report together with the current
   [product definition](product-definition.md),
   [editor shell](editor-shell.md), and
   [implementation plan](implementation-plan.md);
2. inspect the active worktree and coordinate with its owner—the audit snapshot
   was dirty and may no longer match the current revision;
3. re-run type-check, unit, and browser suites and record the new baseline;
4. reproduce the finding IDs assigned to the implementation slice;
5. avoid coupling shell work to a renderer or project-format rewrite;
6. implement the smallest vertical journey that proves the target semantics;
7. add the matching acceptance tests in the same change; and
8. update source-of-truth product docs when a target decision lands.

Recommended first vertical slice after stability:

> Direct entry → New blank project → Build workspace → separate Assets/Scene
> browser → import one Model → place two instances → visible Undo → Save copy →
> recover the project.

That slice validates the product identity, project trust, asset/instance model,
new shell, and core authoring loop before deeper workspace investment.

## Repository references

- [Product definition](product-definition.md)
- [Editor shell](editor-shell.md)
- [Implementation phases](implementation-plan.md)
- [Primary editor composition](../src/ui/App.svelte)
- [Current outliner](../src/ui/OutlinerPane.svelte)
- [Project types](../src/project/types.ts)
- [Project store](../src/project/store.ts)
- [Project bootstrap and recovery states](../src/project/bootstrap.ts)
- [Recovery persistence](../src/project/persist.ts)
- [Project migrations](../src/project/migrations.ts)
- [Current intro overlay](../src/ui/IntroOverlay.svelte)
- [Graph compiler](../src/ui/graph/compile.ts)
- [Material graph pane](../src/ui/materials/MaterialGraphPane.svelte)
- [Editor styles](../src/ui/styles.css)
- [Browser journey tests](../e2e)

## External precedents

These are references, not templates to copy wholesale:

- [Unreal Editor interface](https://dev.epicgames.com/documentation/unreal-engine/unreal-editor-interface?lang=en-US)
  — specialized level viewport, Outliner, Details, and Content Browser regions.
- [Unreal Content Browser](https://dev.epicgames.com/documentation/en-us/unreal-engine/content-browser-interface-in-unreal-engine)
  — reusable asset import, filters, search, and drag/drop into a level.
- [Unreal Material Editor UI](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-material-editor-ui)
  — a focused graph workspace with preview and diagnostics.
- [Tiny Glade](https://store.steampowered.com/app/2198150/Tiny_Glade/)
  — free-form, reversible scenery construction and low-fear experimentation.
- [Planet Coaster Frontier Workshop](https://www.planetcoaster.com/en-US/planet-coaster-1/news/console/scopri-frontier-workshop)
  — reusable scenery blueprints as a plausible later direction, subject to
  demand validation.
