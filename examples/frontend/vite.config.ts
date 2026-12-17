/* eslint-disable import/no-default-export */
/* eslint-disable import/no-extraneous-dependencies */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import windi from 'vite-plugin-windicss';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react({ fastRefresh: false }), windi()],
  server: { open: true },
  // faker uses BigInt literals and class fields. The default es2019 target
  // can't transpile the BigInt literals, and vite 2's esbuild breaks the class
  // fields when lowering them for es2020 ("Must call super constructor" on
  // load). The dev server pre-bundles dependencies for this target too.
  build: { target: 'es2022' },
  resolve: {
    dedupe: ['slate', 'slate-react', 'yjs', 'y-protocols'],
  },
});
