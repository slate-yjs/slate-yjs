/* eslint-disable import/no-extraneous-dependencies */
import { createEditor, Descendant, Transforms } from 'slate';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  relativeRangeToSlateRange,
  slateNodesToInsertDelta,
  slateRangeToRelativeRange,
  withYHistory,
  withYjs,
  YjsEditor,
} from '../src';

function setupWithPeer(content: Descendant[]) {
  const seed = new Y.Doc();
  (seed.get('content', Y.XmlText) as Y.XmlText).applyDelta(
    slateNodesToInsertDelta(content)
  );
  const doc = new Y.Doc();
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(seed));
  const peerDoc = new Y.Doc();
  Y.applyUpdate(peerDoc, Y.encodeStateAsUpdate(seed));

  const editor = withYHistory(
    withYjs(createEditor(), doc.get('content', Y.XmlText) as Y.XmlText)
  );
  YjsEditor.connect(editor);

  const peerRoot = peerDoc.get('content', Y.XmlText) as Y.XmlText;
  const peerEdit = (edit: (root: Y.XmlText) => void) => {
    const before = Y.encodeStateVector(peerDoc);
    edit(peerRoot);
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(peerDoc, before));
  };

  return { editor, peerEdit };
}

describe('withYHistory', () => {
  it("doesn't map the selection while disconnected", () => {
    // The shared root stays empty until the provider's first sync, while
    // Slate already renders a placeholder value that can get a selection,
    // for example from autofocus.
    const doc = new Y.Doc();
    const root = doc.get('content', Y.XmlText) as Y.XmlText;
    const editor = withYHistory(
      withYjs(createEditor(), root, { autoConnect: false })
    );
    editor.children = [{ type: 'paragraph', children: [{ text: '' }] }];
    Transforms.select(editor, { path: [0, 0], offset: 0 });

    expect(() => editor.onChange()).not.toThrow();
  });

  it.each([
    [
      'a top-level block',
      [
        { type: 'paragraph', children: [{ text: 'one' }] },
        { type: 'paragraph', children: [{ text: 'two' }] },
      ],
      { path: [1, 0], offset: 1 },
      1,
    ],
    [
      'a nested block',
      [
        { type: 'paragraph', children: [{ text: 'one' }] },
        {
          type: 'list',
          children: [
            { type: 'list-item', children: [{ text: 'two' }] },
            { type: 'list-item', children: [{ text: 'three' }] },
          ],
        },
      ],
      { path: [1, 1, 0], offset: 1 },
      1,
    ],
  ] as const)(
    'undoes and keeps the current selection when a peer deleted %s holding the selection before the change',
    (_, content, point, deleteIndex) => {
      const { editor, peerEdit } = setupWithPeer(
        content as unknown as Descendant[]
      );
      // A local delete marks the block as kept for undo, so Yjs doesn't
      // garbage collect it when the peer deletes it.
      Transforms.delete(editor, { at: { ...point, offset: 2 } });
      YjsEditor.flushLocalChanges(editor);
      editor.undoManager.stopCapturing();

      Transforms.select(editor, point);
      editor.onChange();
      Transforms.insertText(editor, '!', { at: { path: [0, 0], offset: 3 } });
      YjsEditor.flushLocalChanges(editor);

      peerEdit((root) => root.delete(deleteIndex, 1));
      expect(editor.children).toHaveLength(1);

      expect(() => editor.undo()).not.toThrow();
      expect(editor.children).toEqual([
        { type: 'paragraph', children: [{ text: 'one' }] },
      ]);
      // The selection stays where the deletion left it, at the end of the
      // first paragraph, and moves back with the undone text.
      const end = { path: [0, 0], offset: 3 };
      expect(editor.selection).toEqual({ anchor: end, focus: end });
    }
  );
});

describe('relativeRangeToSlateRange', () => {
  it('returns null for a range inside a block a peer deleted', () => {
    const { editor, peerEdit } = setupWithPeer([
      { type: 'paragraph', children: [{ text: 'one' }] },
      {
        type: 'list',
        children: [
          { type: 'list-item', children: [{ text: 'two' }] },
          { type: 'list-item', children: [{ text: 'three' }] },
        ],
      },
    ] as unknown as Descendant[]);
    Transforms.delete(editor, { at: { path: [1, 1, 0], offset: 4 } });
    YjsEditor.flushLocalChanges(editor);
    const range = slateRangeToRelativeRange(editor.sharedRoot, editor, {
      anchor: { path: [1, 1, 0], offset: 1 },
      focus: { path: [1, 1, 0], offset: 3 },
    });

    peerEdit((root) => root.delete(1, 1));

    expect(relativeRangeToSlateRange(editor.sharedRoot, editor, range)).toBe(
      null
    );
  });
});
