# Import library

These models are reusable authoring inputs, not application assets. Vite does
not serve this directory and a fresh Painterly Sandbox project does not load or
place any of these files.

To use a model, open the editor, choose **Import GLB** in the Outliner's Models
library, and select a file from `models/`. Importing copies the self-contained
GLB into the current project; place an instance from the resulting model asset.
Portable `.painterly` saves then carry those imported bytes with the project.

The `textures/` directory keeps reusable authoring maps that accompany these
source models. The train side base-color and material-ID maps are intentionally
kept outside the runtime bundle; import them into a project texture library and
connect them through Material texture/UV nodes when authoring a custom train
material.

Keep source-only models here rather than under `public/`. A model must not be
referenced by a source-code URL or added to the default scene.
