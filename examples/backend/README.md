# Example backend

The [Hocuspocus](https://hocuspocus.dev) server behind the demo at https://slate-yjs.dev. It runs on Cloudflare Workers: a Durable Object runs Hocuspocus and stores the documents in its SQLite database. Empty documents start out with [`src/data/initialValue.json`](src/data/initialValue.json).

## Development

Build the packages first (`pnpm build` in the repository root). Then `pnpm dev`, here or in the root, runs the Worker locally with `wrangler dev` at `ws://127.0.0.1:1234`, which [`examples/frontend/.env`](../frontend/.env) points at. You don't need a Cloudflare account. Local documents are kept in `.wrangler/state`; delete it to start over.

The Worker only accepts WebSocket upgrades from the origins in `ALLOWED_ORIGINS` in [`wrangler.jsonc`](wrangler.jsonc) and answers others with 403. Locally those are the Vite dev and preview servers.

## Deployment

[`deploy-example-backend.yml`](../../.github/workflows/deploy-example-backend.yml) deploys the `production` environment, the Worker `slate-yjs-example-backend-production` at `wss://hocuspocus.slate-yjs.dev`. It runs on pushes to `main` that change this package or `packages/core`, and can be started by hand.

The deploy token is scoped to this one Worker, so it can't change DNS, routes, custom domains or other Workers. Cloudflare doesn't let a Worker-scoped token create a Worker or manage a custom domain, so an account owner does both once:

1. From the repository root, after `pnpm install` and `pnpm build`:

   ```sh
   cd examples/backend
   pnpm exec wrangler login
   pnpm exec wrangler deploy --env production --domain hocuspocus.slate-yjs.dev
   pnpm exec wrangler logout
   ```

   This creates the Worker and its Durable Object, attaches the custom domain, and turns off the `workers.dev` and preview URLs. Later deploys leave the domain alone.

2. Create an account API token (**Manage Account** > **Account API Tokens**) with a single policy: scope **Specified Workers** > `slate-yjs-example-backend-production`, permission **Individual Workers** > **Editor**.

3. Create a GitHub environment named `example-backend` that only `main` can deploy to, and add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to it.

Changing the custom domain takes another deploy like step 1. A new Durable Object migration might too: Cloudflare's docs don't say whether a Worker-scoped token can apply one.
