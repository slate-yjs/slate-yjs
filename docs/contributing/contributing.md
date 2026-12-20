# Contributing

Want to contribute to slate-yjs? That would be awesome!

- [Reporting Bugs](contributing.md#reporting-bugs)
- [Asking Questions](contributing.md#asking-questions)
- [Submitting Pull Requests](contributing.md#submitting-pull-requests)
- [Repository Setup](contributing.md#repository-setup)
- [Running Examples](contributing.md#running-examples)
- [Running Tests](contributing.md#running-tests)

## Reporting Bugs

If you run into any weird behavior while using slate-yjs, feel free to open a new issue in this repository! Please run a **search before opening** a new issue, to make sure that someone else hasn't already reported or solved the bug you've found.

Any issue you open must include:

- A [JSFiddle](https://jsfiddle.net/) (or similar) that reproduces the bug with a minimal setup.
- A GIF showing the issue in action. \(Using something like [Loom](https://loom.com).\)
- A clear explanation of what the issue is.

## Asking Questions

For questions around yjs, head over to the [Yjs Community](https://discuss.yjs.dev/). Trying to build a backend with [hocuspocus](https://hocuspocus.dev) and have questions? Take a look at the #hocuspocus channel in the [Tiptap Discord](https://discord.com/invite/WtJ49jGshW). Having issues with slate? There's a [Slack](https://join.slack.com/t/slate-js/shared_invite/zt-f8t986ip-7dA1DyiqPpzootz1snKXkw) for that as well.

Any questions about slate-yjs itself? Post them in the [Discussions](https://github.com/slate-yjs/slate-yjs/discussions).

Please use Discussions instead of asking questions in issues, since we want to reserve issues for keeping track of bugs and features. We close questions in issues so that maintaining the project isn't overwhelming.

## Submitting Pull Requests

All pull requests are super welcomed and greatly appreciated! Issues in need of a solution are marked with a [`help wanted`](https://github.com/slate-yjs/slate-yjs/labels/help%20wanted) label if you're looking for somewhere to start.

Please include tests and docs with every pull request!

## Repository Setup

The slate-yjs repository is a monorepo that is managed with [pnpm workspaces](https://pnpm.io/workspaces). Unlike more traditional repositories, this means that the repository must be built in order for common development activities to function as expected.

To run the build, you need to have the slate-yjs repository cloned to your computer. After that, you need to `cd` into the directory where you cloned it, and install the dependencies with `pnpm` and build the monorepo:

```text
pnpm install
pnpm build
```

## Running Examples

To run the examples, start by building the monorepo as described in the [Repository Setup](contributing.md#repository-setup) section.

Then you can start the examples server with:

```text
pnpm dev
```

This serves the frontend with Vite and runs the [example backend](https://github.com/slate-yjs/slate-yjs/tree/main/examples/backend), a Cloudflare Worker, locally with `wrangler dev` on port 1234. You don't need a Cloudflare account for it.

## Running Tests

To run the tests, install the dependencies as described in the [Repository Setup](contributing.md#repository-setup) section. The tests run against the source, so you don't need to build first.

Then you can run the tests with:

```text
pnpm test
```

For instructions on how to debug something, head over to the [vitest docs](https://vitest.dev/guide/debugging.html).

In addition to tests you should also run the linter:

```text
pnpm lint
```

This will catch TypeScript, Prettier, and ESLint errors.
