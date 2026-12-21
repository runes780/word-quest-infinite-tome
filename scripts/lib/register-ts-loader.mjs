/**
 * `node --import ./scripts/lib/register-ts-loader.mjs …` — registers the TypeScript + `@/` alias
 * loader hooks before the entry module loads, so a plain `node` process can `import()` the app's
 * `src/…/*.ts` sources directly (no bundler, no ts-node, no extra dependency). See
 * `ts-loader-hooks.mjs` for the hook implementation and `scripts/simulate-cohort.mjs` for the CLI.
 */

import { register } from 'node:module';

register(new URL('./ts-loader-hooks.mjs', import.meta.url));
