# Yjs Plugin

## withYjs

The Yjs plugin facilitates the core yjs binding and acts as the baseline of all other by slate-yjs provided plugins and packages.

<br/>

`withYjs` expects a `Y.XmlText` acting as the root of the binding as the 2nd parameter. It also takes an optional third argument with the following options:

**`autoConnect?: boolean`**

Whether to automatically connect after plugin creation. Defaults to `false`.

**`localOrigin?: unknown`**

Yjs origin used when applying local operations. Defaults to the unexported `DEFAULT_LOCAL_ORIGIN` symbol.

**`positionStorageOrigin?: unknown`**

Yjs origin used when creating stored positions. Defaults to the unexported `DEFAULT_POSITION_STORAGE_ORIGIN` symbol.

<br/>

When used with `withReact`, `withYjs` should be applied inside. For example:

```javascript
const editor = useMemo(
  () => withReact(withYjs(createEditor(), sharedType)),
  []
);
```

### Empty text nodes

Text properties are stored as Yjs formatting on the characters they apply to, so an empty text node has nowhere to keep them. Its properties, such as marks, stay in the local editor but aren't synced: other clients, and this client after reloading, see the empty text without them. Once text is typed into it, the new text is synced with the properties the local editor gives it.

This rarely matters, since an empty text usually means its text was deleted. If an empty line needs to keep a style, for example a font for the next text typed there, store it on the block element instead of the text.

## YjsEditor

### Static methods

**`isYjsEditor(value: unknown): value is YjsEditor`**

Check if a value is a `YjsEditor`

**`localChanges(editor: YjsEditor): LocalChange[]`**

Get the local changes (slate operation + editor state) that haven't been flushed yet.

**`storeLocalChange(editor: YjsEditor, op: Operation): void`**

Store slate operation as local change.

**`flushLocalChanges(editor: YjsEditor): void`**

Flush local changes by applying them to the shared root.

Local changes are queued and written to Yjs in `editor.onChange`, which Slate calls in a microtask after a batch of operations. In a browser this happens before the next network message. If you edit the editor and apply remote updates in the same synchronous task, for example on a server, in tests, or when applying a batch of updates in a loop, call `YjsEditor.flushLocalChanges(editor)` (or `editor.onChange()`) after your edits and before applying the updates. Otherwise the queued changes are applied against a document that has already changed. slate-yjs logs a warning the first time this happens.

**`applyRemoteEvents(editor: YjsEditor, events: Y.YEvent<Y.XmlText>[], origin: unknown): void`**

Apply Yjs events to the editor with origin.

**`connected(editor: YjsEditor): boolean`**

Check if the editor is currently being synced with the shared root.

**`connect(editor: YjsEditor): void`**

Connect the editor to the shared type by overwriting the current editor value with the in the shared root contained state and registering the appropriate event listeners.

**`disconnect(editor: YjsEditor): void`**

Disconnect the editor from the shared type by detaching the appropriate event handlers and flushing the local changes.

**`origin(editor: YjsEditor): unknown`**

Get the Yjs origin in which context we are currently operating. I.e. the origin that caused the slate operation we are currently
applying or the origin the current operation should be applied with. Defaults to `yjsEditor.localOrigin`.

**`withOrigin(editor: YjsEditor, origin: unknown, fn: () => void): void`**

Apply a series of changes inside a synchronous `fn` inside the context of the specified origin.

**`isLocal(editor: YjsEditor): boolean`**

Check whether the current origin context is local.

**`storePosition(editor: YjsEditor, key: string, point: Point): void`**

Create a [stored position](../../concepts/stored-positions.md) for a point under a key.

**`position(editor: YjsEditor, key: string): Point | null | undefined`**

Retrieve a [stored position](../../concepts/stored-positions.md) by key. `undefined` if the stored position doesn't exist, `null` if it isn't part of the document anymore.

**`storedPositionsRelative(editor: YjsEditor): Record<string, Y.RelativePosition>`**

Retrieve all [stored positions](../../concepts/stored-positions.md) as an object mapping from storage key to relative position.

### Instance methods

Replace these methods to modify the original behavior of the yjs editor when building Plugins. When modifying behavior, call the original method when appropriate.

**`applyRemoteEvents: (events: Y.YEvent<Y.XmlText>[], origin: unknown) => void`**

Apply Yjs events to the editor with origin.

**`storeLocalChange: (op: Operation) => void`**

Store slate operation as local change.

**`flushLocalChanges: () => void`**

Flush local changes by applying them to the shared root.

**`connect: () => void`**

Connect the editor to the shared type by overwriting the current editor value with the in the shared root contained document and registering the appropriate event listeners.

**`disconnect: () => void`**

Disconnect the editor from the shared type by detaching the appropriate event handlers and flushing the local changes.

**`isLocalOrigin: (origin: unknown) => boolean`**

Determine whether an origin is local. I.e. whether changes to the yjs document with this origin should not be applied to the slate doc.

### Instance fields

**`sharedRoot: Y.XmlText`**

Shared type the binding is bound to.

**`localOrigin: unknown`**

Yjs origin used when applying local changes.

**`positionStorageOrigin: unknown`**

Yjs origin used when creating stored positions.
