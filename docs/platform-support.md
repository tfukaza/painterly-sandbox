# Authoring platform support

Painterly Sandbox is a desktop-first scene builder. Its supported authoring layouts are explicit:

| Layout | Effective viewport | Behavior |
|---|---:|---|
| Full | At least 1180 × 700 | Persistent activity rail, browser, viewport, and inspector. |
| Compact | At least 720 × 480 | One primary viewport with browser and inspector available as drawers. |
| Below the authoring floor | Smaller than 720 × 480 | A clear message explains the requirement instead of compressing the editor into an unusable layout. The guided tour remains available on phone-sized screens. |

The effective viewport includes browser zoom. The supported browser target is current Chromium, with desktop Safari and Firefox treated as compatibility targets after the Chromium critical journey passes.

Startup has a 15-second bounded loading state. If renderer initialization does not finish, the entry screen offers retry and diagnostic guidance instead of waiting indefinitely.

The critical regression command is `npm run test:e2e:critical`; the local CI-equivalent command is `npm run ci`.
