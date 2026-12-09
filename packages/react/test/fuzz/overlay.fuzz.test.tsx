// @vitest-environment jsdom
/** @jsxRuntime automatic */
/* eslint-disable import/no-extraneous-dependencies, react/react-in-jsx-scope, class-methods-use-this, no-await-in-loop */
import {
  CursorEditor,
  slateNodesToInsertDelta,
  withCursors,
  withYjs,
  YjsEditor,
} from '@slate-yjs/core';
import { act, cleanup, render } from '@testing-library/react';
import fc from 'fast-check';
import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import {
  BasePoint,
  createEditor,
  Descendant,
  Editor,
  Text,
  Transforms,
} from 'slate';
import { Editable, ReactEditor, Slate, withReact } from 'slate-react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyAwarenessUpdate,
  Awareness,
  encodeAwarenessUpdate,
} from 'y-protocols/awareness';
import * as Y from 'yjs';
import {
  CursorOverlayData,
  getCursorRange,
  useRemoteCursorOverlayPositions,
} from '../../src';

// Two clients edit one document. Alice's updates are held and delivered to
// bob in batches, the way a provider can deliver a document update and an
// awareness update back to back. Bob renders an editor and the cursor
// overlay. After every step nothing may throw; once everything is delivered
// and rendered, alice's caret must be measured in the block it is in.

type Client = {
  doc: Y.Doc;
  awareness: Awareness;
  editor: ReactEditor & YjsEditor;
};

type Action = {
  kind: number;
  a: number;
  b: number;
  text: string;
};

const RUNS = Number(process.env.FUZZ_RUNS ?? 100);

// jsdom has no layout. Each rect's top is the index of the top-level block
// it is in, so a caret's top says which block it was measured in.
const ROW = 20;

function blockIndex(node: globalThis.Node) {
  let element = node instanceof Element ? node : node.parentElement;
  while (element && !element.parentElement?.hasAttribute('data-slate-editor')) {
    element = element.parentElement;
  }
  return element?.parentElement
    ? Array.from(element.parentElement.children).indexOf(element)
    : -1;
}

function rects(node: globalThis.Node) {
  const list = [
    { top: blockIndex(node) * ROW, left: 0, width: 0, height: ROW },
  ];
  return Object.assign(list, { item: (i: number) => list[i] ?? null });
}

const originals = {
  rangeRects: globalThis.Range.prototype.getClientRects,
  elementRects: Element.prototype.getClientRects,
  resizeObserver: globalThis.ResizeObserver,
};

beforeAll(() => {
  globalThis.Range.prototype.getClientRects = function getClientRects() {
    return rects(this.endContainer) as never;
  };
  Element.prototype.getClientRects = function getClientRects() {
    return rects(this) as never;
  };
  globalThis.ResizeObserver = class {
    observe() {}

    unobserve() {}

    disconnect() {}
  };
});

afterAll(() => {
  globalThis.Range.prototype.getClientRects = originals.rangeRects;
  Element.prototype.getClientRects = originals.elementRects;
  globalThis.ResizeObserver = originals.resizeObserver;
});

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

let overlay: CursorOverlayData<Record<string, unknown>>[] = [];

function Overlay() {
  [overlay] = useRemoteCursorOverlayPositions();
  return null;
}

const placeholder: Descendant[] = [
  { type: 'paragraph', children: [{ text: '' }] },
];

function ClientEditor({
  client,
  showOverlay,
}: {
  client: Client;
  showOverlay: boolean;
}) {
  const { editor } = client;
  useEffect(() => {
    YjsEditor.connect(editor);
    return () => YjsEditor.disconnect(editor);
  }, [editor]);

  return (
    <Slate editor={editor} initialValue={placeholder}>
      <Editable />
      {showOverlay && <Overlay />}
    </Slate>
  );
}

function points(editor: Editor): BasePoint[] {
  return Array.from(
    Editor.nodes(editor, { at: [], match: (n) => Text.isText(n) })
  ).flatMap(([node, path]) =>
    Array.from({ length: (node as Text).text.length + 1 }, (_, offset) => ({
      path,
      offset,
    }))
  );
}

function pick<T>(list: T[], n: number): T | undefined {
  return list.length ? list[n % list.length] : undefined;
}

function paragraph(text: string) {
  return { type: 'paragraph', children: [{ text }] } as Descendant;
}

function edit(editor: Editor, { kind, a, b, text }: Action) {
  const all = points(editor);
  const at = pick(all, a);
  const to = pick(all, b);
  switch (kind % 5) {
    case 0:
      if (at) Transforms.insertText(editor, text || 'x', { at });
      break;
    case 1:
      Transforms.insertNodes(editor, paragraph(text), {
        at: [a % (editor.children.length + 1)],
      });
      break;
    case 2:
      if (at) Transforms.splitNodes(editor, { at, always: true });
      break;
    case 3:
      if (at && to)
        Transforms.delete(editor, { at: { anchor: at, focus: to } });
      break;
    default:
      if (editor.children.length > 1) {
        Transforms.removeNodes(editor, { at: [a % editor.children.length] });
      }
  }
}

async function runFuzz(actions: Action[]) {
  const a = createClient('alice');
  const b = createClient('bob');
  (a.doc.get('content', Y.XmlText) as Y.XmlText).applyDelta(
    slateNodesToInsertDelta([paragraph('one'), paragraph('two')])
  );
  Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc));

  // bob -> alice is immediate; alice -> bob is held.
  let held: Uint8Array[] = [];
  a.doc.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin !== 'relay') held.push(update);
  });
  b.doc.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin !== 'relay') Y.applyUpdate(a.doc, update, 'relay');
  });

  const deliverDoc = () => {
    if (held.length) Y.applyUpdate(b.doc, Y.mergeUpdates(held), 'relay');
    held = [];
  };
  const deliverAwareness = () =>
    flushSync(() =>
      applyAwarenessUpdate(
        b.awareness,
        encodeAwarenessUpdate(a.awareness, [a.awareness.clientID]),
        'relay'
      )
    );

  const view = { showOverlay: true };
  const { rerender, unmount } = render(
    <ClientEditor client={b} showOverlay={view.showOverlay} />
  );

  try {
    await act(async () => {
      YjsEditor.connect(a.editor);
      Transforms.select(a.editor, { path: [0, 0], offset: 1 });
    });
    await act(async () => {
      deliverDoc();
      deliverAwareness();
    });

    for (const action of actions) {
      await act(async () => {
        switch (action.kind % 6) {
          case 0:
            edit(a.editor, action);
            break;
          case 1:
            edit(b.editor, action);
            break;
          case 2: {
            const all = points(a.editor);
            const anchor = pick(all, action.a);
            const focus = pick(all, action.b);
            if (anchor && focus) Transforms.select(a.editor, { anchor, focus });
            break;
          }
          case 3:
            // A document update and an awareness update in one go.
            deliverDoc();
            deliverAwareness();
            break;
          case 4:
            if (action.a % 2) deliverDoc();
            else deliverAwareness();
            break;
          default:
            view.showOverlay = !view.showOverlay;
            rerender(
              <ClientEditor client={b} showOverlay={view.showOverlay} />
            );
        }
      });
    }

    // Settle: deliver everything and show the overlay.
    await act(async () => {
      deliverDoc();
      deliverAwareness();
      view.showOverlay = true;
      rerender(<ClientEditor client={b} showOverlay />);
    });
    await act(async () => {});

    expect(b.editor.children).toEqual(a.editor.children);
    expect(overlay).toHaveLength(1);

    // Compare with alice's current awareness state, not the overlay's copy,
    // so a cursor state the overlay missed shows up as a stale caret.
    const [cursor] = overlay;
    const current = CursorEditor.cursorState(b.editor, a.awareness.clientID);
    expect(cursor.relativeSelection).toEqual(current?.relativeSelection);
    const range = current && getCursorRange(b.editor, current);
    if (range) {
      // The overlay draws the caret at the focus.
      expect(cursor.caretPosition).not.toBeNull();
      expect(cursor.caretPosition?.top).toBe(range.focus.path[0] * ROW);
    }
  } finally {
    YjsEditor.disconnect(a.editor);
    unmount();
    cleanup();
  }
}

const action: fc.Arbitrary<Action> = fc.record({
  kind: fc.nat(1000),
  a: fc.nat(1000),
  b: fc.nat(1000),
  text: fc.constantFrom('', 'x', 'yz', ' '),
});

describe('fuzz', () => {
  it('measures remote cursors against the rendered editor', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(action, { minLength: 1, maxLength: 30 }),
        runFuzz
      ),
      {
        numRuns: RUNS,
        seed: Number(process.env.FUZZ_SEED ?? 42),
      }
    );
  }, 120_000);
});
