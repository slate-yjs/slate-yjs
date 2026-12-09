---
'@slate-yjs/react': minor
---

`@slate-yjs/react` now needs `slate-react` and `slate-dom` 0.147.0 or later. The cursor overlay looks up DOM nodes and ranges with `ReactEditor.resolveDOMNode` and `ReactEditor.resolveDOMRange`, which return `null` instead of throwing.
