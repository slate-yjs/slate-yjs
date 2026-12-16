---
'@slate-yjs/core': patch
---

Flush local changes even when a plugin wrapping `onChange` throws before reaching `withYjs`. The changes used to stay queued, and a remote update arriving before the next change applied them to the wrong place, leaving the editor out of step with Yjs.
