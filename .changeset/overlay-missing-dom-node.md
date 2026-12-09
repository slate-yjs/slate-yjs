---
'@slate-yjs/react': patch
---

`useRemoteCursorOverlayPositions` no longer throws "Cannot resolve a DOM node from Slate node" when a remote selection spans text that hasn't rendered yet. This happened when an awareness update re-rendered the overlay right after a remote insert, before the editor had re-rendered.
