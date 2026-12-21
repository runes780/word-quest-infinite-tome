/**
 * Node ESM loader hooks that let a plain `node` process import the app's TypeScript sources
 * directly, with zero extra dependencies: `typescript` (already a devDependency) transpiles each
 * file on first load, `@/…` path aliases resolve to `src/…`, and extensionless relative imports
 * resolve the way bundlers resolve them (`.ts`, `.tsx`, …).
 *
 * Used by `scripts/simulate-cohort.mjs` (`npm run simulate:cohort`). It never type-checks and never
 * touches the browser: modules that reach for `window`, IndexedDB, or storage still guard on
 * `typeof window === 'undefined'` exactly as they do under Jest's Node-only code paths.
 */

import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

/** Repository root: `scripts/lib/` → `scripts/` → root. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC_DIR = path.join(ROOT, 'src');
const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.cjs'];
const TRANSPILABLE = /\.(ts|tsx|mts)$/;

const COMPILER_OPTIONS = {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
    isolatedModules: true,
    verbatimModuleSyntax: false,
    importsNotUsedAsValues: ts.ImportsNotUsedAsValues.Remove,
    sourceMap: false,
    removeComments: true
};

function isFile(candidate) {
    try {
        return statSync(candidate).isFile();
    } catch {
        return false;
    }
}

/** `base`, `base<ext>`, or `base/index<ext>`: the first that exists, else `undefined`. */
function resolveFile(base) {
    if (isFile(base)) return base;
    for (const extension of SOURCE_EXTENSIONS) {
        if (isFile(`${base}${extension}`)) return `${base}${extension}`;
    }
    for (const extension of SOURCE_EXTENSIONS) {
        const indexed = path.join(base, `index${extension}`);
        if (isFile(indexed)) return indexed;
    }
    return undefined;
}

function formatOf(filePath) {
    return TRANSPILABLE.test(filePath) || filePath.endsWith('.mjs') ? 'module' : filePath.endsWith('.cjs') ? 'commonjs' : undefined;
}

export async function resolve(specifier, context, nextResolve) {
    let candidate;
    if (specifier.startsWith('@/')) {
        // tsconfig `paths`: `@/*` → `./src/*`
        candidate = path.join(SRC_DIR, specifier.slice(2));
    } else if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL && !path.extname(specifier)) {
        candidate = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    }
    if (!candidate) return nextResolve(specifier, context);

    const filePath = resolveFile(candidate);
    if (!filePath) return nextResolve(specifier, context);
    return { url: pathToFileURL(filePath).href, format: formatOf(filePath), shortCircuit: true };
}

export async function load(url, context, nextLoad) {
    if (!url.startsWith('file:')) return nextLoad(url, context);
    const filePath = fileURLToPath(url);
    if (!TRANSPILABLE.test(filePath)) return nextLoad(url, context);

    const source = readFileSync(filePath, 'utf8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: COMPILER_OPTIONS, fileName: filePath });
    return { format: 'module', source: outputText, shortCircuit: true };
}
