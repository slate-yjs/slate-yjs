# Example backend

The [Hocuspocus](https://hocuspocus.dev) server behind the demo at https://slate-yjs.dev. It runs on Cloudflare Workers: a Durable Object runs Hocuspocus and stores the documents in its SQLite database. Empty documents start out with [`src/data/initialValue.json`](src/data/initialValue.json).

## Development

Build the packages first (`pnpm build` in the repository root). Then `pnpm dev`, here or in the root, runs the Worker locally with `wrangler dev` at `ws://127.0.0.1:1234`, which [`examples/frontend/.env`](../frontend/.env) points at. You don't need a Cloudflare account. Local documents are kept in `.wrangler/state`; delete it to start over.

The Worker only accepts WebSocket upgrades from the origins in `ALLOWED_ORIGINS` in [`wrangler.jsonc`](wrangler.jsonc) and answers others with 403. Locally those are the Vite dev and preview servers.

## Deployment

[`deploy-example.yml`](../../.github/workflows/deploy-example.yml) deploys the `production` environment, the Worker `slate-yjs-example-backend-production` at `wss://hocuspocus.slate-yjs.dev`, together with the frontend Worker `slate-yjs-example-production` at https://slate-yjs.dev. It runs on pushes to `main` that change the examples or packages, and can be started by hand.
