---
'@slate-yjs/core': patch
---

Return `null` from `relativePositionToSlatePoint` and `relativeRangeToSlateRange` for positions inside content that was deleted but not yet garbage collected, for example a block a peer removed after a local edit in it. These used to throw or resolve to the wrong place, so undo could throw while restoring its selection.
