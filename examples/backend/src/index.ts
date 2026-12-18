import { Logger } from '@hocuspocus/extension-logger';
import { Hocuspocus } from '@hocuspocus/server';
import { slateNodesToInsertDelta } from '@slate-yjs/core';
import { DurableObject } from 'cloudflare:workers';
import * as Y from 'yjs';
import initialValue from './data/initialValue.json';

type Env = {
  HOCUSPOCUS: DurableObjectNamespace<HocuspocusDurableObject>;
  // Comma-separated origins that may open a WebSocket, set in wrangler.jsonc.
  ALLOWED_ORIGINS: string;
};

// Hocuspocus runs inside a Durable Object, which keeps open documents in
// memory and stores them in its SQLite database. For more in-depth examples
// take a look at: https://github.com/ueberdosis/hocuspocus/tree/main/demos/backend
export class HocuspocusDurableObject extends DurableObject<Env> {
  private readonly hocuspocus: Hocuspocus;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    const { sql } = ctx.storage;
    sql.exec(
      'CREATE TABLE IF NOT EXISTS documents (name TEXT PRIMARY KEY, data BLOB NOT NULL)'
    );
    const storeDocument = (name: string, document: Y.Doc) => {
      sql.exec(
        'INSERT INTO documents (name, data) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET data = excluded.data',
        name,
        Y.encodeStateAsUpdate(document)
      );
    };

    this.hocuspocus = new Hocuspocus({
      extensions: [new Logger()],

      async onLoadDocument({ documentName, document }) {
        const [row] = sql
          .exec<{ data: ArrayBuffer }>(
            'SELECT data FROM documents WHERE name = ?',
            documentName
          )
          .toArray();
        if (row) {
          Y.applyUpdate(document, new Uint8Array(row.data));
        }

        if (document.isEmpty('content')) {
          const insertDelta = slateNodesToInsertDelta(initialValue);
          const sharedRoot = document.get(
            'content',
            Y.XmlText
          ) as unknown as Y.XmlText;
          sharedRoot.applyDelta(insertDelta);
          // Store the seed right away. If the object restarted before the
          // first edit, it would seed again, and clients still holding the
          // first seed would end up with the content twice.
          storeDocument(documentName, document);
        }

        return document;
      },

      async onStoreDocument({ documentName, document }) {
        storeDocument(documentName, document);
      },
    });
  }

  async fetch(request: Request): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    // Binary frames arrive as Blobs otherwise, which Hocuspocus can't read.
    server.binaryType = 'arraybuffer';

    const connection = this.hocuspocus.handleConnection(server, request);
    server.addEventListener('message', ({ data }) => {
      connection.handleMessage(
        typeof data === 'string'
          ? new TextEncoder().encode(data)
          : new Uint8Array(data)
      );
    });
    server.addEventListener('close', ({ code, reason }) => {
      connection.handleClose({ code, reason });
    });
    server.addEventListener('error', (event) => {
      // eslint-disable-next-line no-console
      console.error('WebSocket error', event.error);
    });

    return new Response(null, { status: 101, webSocket: client });
  }
}

// eslint-disable-next-line import/no-default-export
export default {
  async fetch(request, env) {
    if (
      request.method !== 'GET' ||
      request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'
    ) {
      return new Response(null, {
        status: 426,
        headers: { Upgrade: 'websocket' },
      });
    }

    // Browsers always send Origin on WebSocket upgrades, so this keeps other
    // sites from connecting. Other clients can send any Origin they like.
    const origin = request.headers.get('Origin');
    const allowedOrigins = env.ALLOWED_ORIGINS.split(',').map((allowed) =>
      allowed.trim()
    );
    if (!origin || !allowedOrigins.includes(origin)) {
      return new Response(null, { status: 403 });
    }

    // One object serves every document. Providers send the document name
    // inside their messages, not in the URL, so the Worker can't route
    // documents to separate objects before the connection opens.
    return env.HOCUSPOCUS.getByName('slate-yjs').fetch(request);
  },
} satisfies ExportedHandler<Env>;
