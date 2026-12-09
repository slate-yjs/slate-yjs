// @vitest-environment jsdom
/** @jsxRuntime automatic */
/* eslint-disable import/no-extraneous-dependencies, react/react-in-jsx-scope, class-methods-use-this */
import {
  slateNodesToInsertDelta,
  withCursors,
  withYjs,
  YjsEditor,
} from '@slate-yjs/core';
import { act, cleanup, render } from '@testing-library/react';
import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import { createEditor, Descendant, Transforms } from 'slate';
import { Editable, ReactEditor, Slate, withReact } from 'slate-react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  applyAwarenessUpdate,
  Awareness,
  encodeAwarenessUpdate,
} from 'y-protocols/awareness';
import { CursorOverlayData, useRemoteCursorOverlayPositions } from '../src';

type Client = {
  doc: Y.Doc;
  awareness: Awareness;
  editor: ReactEditor & YjsEditor;
};

const placeholder: Descendant[] = [
  { type: 'paragraph', children: [{ text: '' }] },
];

// jsdom has no layout. Each rect's top is the index of the block it is in,
// so a caret's top says which paragraph it was measured in.
function blockIndex(node: globalThis.Node) {
  const element = (
    node instanceof Element ? node : node.parentElement
  )?.closest('[data-slate-node="element"]');
  return element?.parentElement
    ? Array.from(element.parentElement.children).indexOf(element)
    : -1;
}

function rects(node: globalThis.Node, left: number) {
  const list = [{ top: blockIndex(node) * 20, left, width: 0, height: 20 }];
  return Object.assign(list, { item: (i: number) => list[i] ?? null });
}

const originals = {
  rangeRects: Range.prototype.getClientRects,
  elementRects: Element.prototype.getClientRects,
  resizeObserver: globalThis.ResizeObserver,
};

beforeAll(() => {
  Range.prototype.getClientRects = function getClientRects() {
    return rects(this.startContainer, this.startOffset) as never;
  };
  Element.prototype.getClientRects = function getClientRects() {
    return rects(this, 0) as never;
  };
  globalThis.ResizeObserver = class {
    observe() {}

    unobserve() {}

    disconnect() {}
  };
});

afterAll(() => {
  Range.prototype.getClientRects = originals.rangeRects;
  Element.prototype.getClientRects = originals.elementRects;
  globalThis.ResizeObserver = originals.resizeObserver;
});

afterEach(cleanup);

function createClient(name: string): Client {
  const doc = new Y.Doc();
  const awareness = new Awareness(doc);
  const editor = withReact(
    withCursors(
      withYjs(createEditor(), doc.get('content', Y.XmlText) as Y.XmlText, {
        autoConnect: false,
      }),
      awareness,
      { data: { name } }
    )
  );
  return { doc, awareness, editor };
}

// Like a provider, but holds a's updates until `deliver` sends them to b in
// one go: the document update, then a's awareness update.
function createPair(text: string[]) {
  const a = createClient('alice');
  const b = createClient('bob');
  (a.doc.get('content', Y.XmlText) as Y.XmlText).applyDelta(
    slateNodesToInsertDelta(
      text.map((t) => ({ type: 'paragraph', children: [{ text: t }] }))
    )
  );
  Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc));

  let held: Uint8Array[] = [];
  a.doc.on('update', (update: Uint8Array) => held.push(update));

  const deliver = () => {
    Y.applyUpdate(b.doc, Y.mergeUpdates(held), 'relay');
    held = [];
    flushSync(() =>
      applyAwarenessUpdate(
        b.awareness,
        encodeAwarenessUpdate(a.awareness, [a.awareness.clientID]),
        'relay'
      )
    );
  };

  return { a, b, deliver };
}

let overlay: CursorOverlayData<Record<string, unknown>>[] = [];

function Overlay() {
  [overlay] = useRemoteCursorOverlayPositions();
  return null;
}

function ClientEditor({ client }: { client: Client }) {
  const { editor } = client;
  useEffect(() => {
    YjsEditor.connect(editor);
    return () => YjsEditor.disconnect(editor);
  }, [editor]);

  return (
    <Slate editor={editor} initialValue={placeholder}>
      <Editable />
      <Overlay />
    </Slate>
  );
}

describe('useRemoteCursorOverlayPositions', () => {
  it('measures a remote selection before the DOM shows a remote insert', async () => {
    const { a, b, deliver } = createPair(['one', 'two']);

    await act(async () => {
      render(<ClientEditor client={b} />);
      YjsEditor.connect(a.editor);
    });

    await act(async () => {
      Transforms.insertNodes(
        a.editor,
        { type: 'paragraph', children: [{ text: 'new' }] } as Descendant,
        { at: [1] }
      );
      Transforms.select(a.editor, {
        anchor: { path: [0, 0], offset: 1 },
        focus: { path: [2, 0], offset: 2 },
      });
    });

    // The awareness update renders the overlay synchronously, while the
    // inserted paragraph is in b's Slate value but not yet in the DOM.
    await act(async () => deliver());

    expect(b.editor.children).toHaveLength(3);
    expect(overlay).toHaveLength(1);
    expect(overlay[0].caretPosition).not.toBeNull();
  });

  it('measures again once the remote insert renders', async () => {
    const { a, b, deliver } = createPair(['one', 'two']);

    await act(async () => {
      render(<ClientEditor client={b} />);
      YjsEditor.connect(a.editor);
    });

    await act(async () => {
      Transforms.insertNodes(
        a.editor,
        { type: 'paragraph', children: [{ text: 'new' }] } as Descendant,
        { at: [1] }
      );
      Transforms.select(a.editor, { path: [2, 0], offset: 2 });
    });
    await act(async () => deliver());

    // 'two' is the third paragraph now.
    expect(overlay[0].caretPosition).toEqual({ top: 40, left: 2, height: 20 });
  });

  it('moves a remote caret when a change above it moves its text', async () => {
    const { a, b, deliver } = createPair(['one', 'two']);

    await act(async () => {
      render(<ClientEditor client={b} />);
      YjsEditor.connect(a.editor);
    });

    await act(async () => {
      Transforms.select(a.editor, { path: [1, 0], offset: 2 });
    });
    await act(async () => deliver());
    expect(overlay[0].caretPosition).toEqual({ top: 20, left: 2, height: 20 });

    // b adds a paragraph above alice's caret. Alice's awareness state
    // doesn't change, so only the document change can move the caret.
    await act(async () => {
      Transforms.insertNodes(
        b.editor,
        { type: 'paragraph', children: [{ text: 'new' }] } as Descendant,
        { at: [0] }
      );
    });

    expect(overlay[0].caretPosition).toEqual({ top: 40, left: 2, height: 20 });
  });
});
