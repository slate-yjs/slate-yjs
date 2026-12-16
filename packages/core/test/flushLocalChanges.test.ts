/* eslint-disable import/no-extraneous-dependencies */
import { createEditor, Descendant, Transforms } from 'slate';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  slateNodesToInsertDelta,
  withYjs,
  YjsEditor,
  yTextToSlateElement,
} from '../src';

function setupPeers() {
  const seed = new Y.Doc();
  (seed.get('content', Y.XmlText) as Y.XmlText).applyDelta(
    slateNodesToInsertDelta([
      { type: 'paragraph', children: [{ text: 'hello' }] },
    ] as Descendant[])
  );

  const peer = () => {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(seed));
    const editor = withYjs(
      createEditor(),
      doc.get('content', Y.XmlText) as Y.XmlText
    );
    YjsEditor.connect(editor);
    return { doc, editor };
  };

  return [peer(), peer()] as const;
}

describe('flushing local changes', () => {
  it('flushes when a plugin wrapping onChange throws before reaching it', async () => {
    const [a, b] = setupPeers();

    // slate-dom calls the <Slate onChange> handler before the inner
    // onChange. A render error there, caught by the app, means withYjs's
    // onChange never runs for this change.
    const { onChange } = a.editor;
    let fail = true;
    a.editor.onChange = (options) => {
      try {
        if (fail) {
          fail = false;
          throw new Error('render error');
        }
        onChange(options);
      } catch {
        // The app reports the error and keeps the editor open.
      }
    };

    Transforms.insertText(a.editor, '!', {
      at: { path: [0, 0], offset: 5 },
    });
    // A remote update arrives in a later task.
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(YjsEditor.localChanges(a.editor)).toHaveLength(0);

    Transforms.insertNodes(
      b.editor,
      { type: 'paragraph', children: [{ text: 'first' }] } as Descendant,
      { at: [0] }
    );
    YjsEditor.flushLocalChanges(b.editor);
    Y.applyUpdate(
      a.doc,
      Y.encodeStateAsUpdate(b.doc, Y.encodeStateVector(a.doc))
    );
    Y.applyUpdate(
      b.doc,
      Y.encodeStateAsUpdate(a.doc, Y.encodeStateVector(b.doc))
    );

    const expected = [
      { type: 'paragraph', children: [{ text: 'first' }] },
      { type: 'paragraph', children: [{ text: 'hello!' }] },
    ];
    expect(a.editor.children).toEqual(expected);
    expect(b.editor.children).toEqual(expected);
    expect(yTextToSlateElement(a.editor.sharedRoot).children).toEqual(expected);
  });

  it('flushes a batch of changes in one transaction', async () => {
    const [a] = setupPeers();
    let transactions = 0;
    a.doc.on('afterTransaction', () => {
      transactions += 1;
    });

    Transforms.insertText(a.editor, 'a', { at: { path: [0, 0], offset: 5 } });
    Transforms.insertText(a.editor, 'b', { at: { path: [0, 0], offset: 6 } });
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    expect(transactions).toBe(1);
    expect(yTextToSlateElement(a.editor.sharedRoot).children).toEqual([
      { type: 'paragraph', children: [{ text: 'helloab' }] },
    ]);
  });
});
