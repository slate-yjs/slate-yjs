---
'@slate-yjs/react': patch
---

`useRemoteCursorOverlayPositions` now measures again after every document change. Before, a remote caret stayed where it was drawn when an edit above it moved its text, until that collaborator's cursor changed or the container resized.
