#!/usr/bin/env node
/**
 * `npm run audit:budgets` — Automated Privacy, Open Standard & Bundle Budget CI Guard
 * (Open Pedagogy Standards V5 / S04).
 *
 * Zero new npm dependencies; runs on Node 24 via `scripts/lib/register-ts-loader.mjs`.
 *
 * Checks:
 *   1. Zero unapproved external URLs in non-test `src/` and `public/` text files.
 *   2. Strict 8-key `classroomReceipt` allowlist + hostile 9th-key rejection.
 *   3. `public/sw.js` parity with `src/lib/offline/pwaPolicy.ts` (zero external hosts, /api/* & auth blocking).
 *   4. All 6 built-in `.wqpack.json` starter chapters: 0 hard failures, 28/28 Gold-Seal slots, advisory <= 33.
 *   5. `.next/static/chunks/*.js` bundle regression ceilings (skipped if `.next` is absent unless `--require-build`).
 *
 * Options:
 *   --json           Emit machine-readable JSON report
 *   --require-build  Fail if `.next/static/chunks/*.js` has not been built yet
 *   --help           Print usage and exit 0
 *
 * Exit codes: 0 passed · 1 one or more checks failed · 2 usage error.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE_PATH = path.join(ROOT, 'src', 'lib', 'data', 'budgetAudit.ts');
const SCHEMA_PATH = path.join(ROOT, 'schemas', 'wqpack.v1.schema.json');
const SW_PATH = path.join(ROOT, 'public', 'sw.js');
const NEXT_CHUNKS_DIR = path.join(ROOT, '.next', 'static', 'chunks');

const TEXT_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.svg', '.json', '.html', '.webmanifest']);
const TEST_FILE_PATTERN = /\.(test|spec)\.[cm]?[jt]sx?$/i;

const USAGE = `Usage: npm run audit:budgets -- [--json] [--require-build] [--help]

Run the automated privacy, open-standard and bundle-budget CI guard:
  1. External URL & zero-tracker allowlist across non-test src/ and public/ text files
  2. Strict 8-key classroomReceipt privacy allowlist
  3. public/sw.js privacy & cache-policy parity
  4. Built-in 6-chapter .wqpack.json v1 standard & 28/28 Gold-Seal coverage
  5. Next.js static JS bundle budget (.next/static/chunks/*.js)

Options:
  --json           Output machine-readable JSON instead of Markdown
  --require-build  Fail if .next/static/chunks/*.js is absent
  --help           Show this help and exit 0`;

function parseArguments(argv) {
    const options = { json: false, requireBuild: false, help: false };
    for (const arg of argv) {
        if (arg === '--help' || arg === '-h') options.help = true;
        else if (arg === '--json') options.json = true;
        else if (arg === '--require-build') options.requireBuild = true;
        else if (arg === '--') continue;
        else throw new Error(`Unknown argument: ${arg}`);
    }
    return options;
}

function walkFiles(dir, collector, predicate) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walkFiles(fullPath, collector, predicate);
        } else if (entry.isFile()) {
            const relPath = path.relative(ROOT, fullPath).split(path.sep).join('/');
            if (predicate(relPath, fullPath)) {
                collector.push({ relPath, fullPath });
            }
        }
    }
}

function collectSourceAndPublicTextFiles() {
    const collected = [];
    const predicate = (relPath) => {
        if (TEST_FILE_PATTERN.test(relPath)) return false;
        const ext = path.extname(relPath).toLowerCase();
        return TEXT_EXTENSIONS.has(ext);
    };
    walkFiles(path.join(ROOT, 'src'), collected, predicate);
    walkFiles(path.join(ROOT, 'public'), collected, predicate);
    collected.sort((a, b) => a.relPath.localeCompare(b.relPath));
    return collected.map((entry) => ({
        path: entry.relPath,
        content: readFileSync(entry.fullPath, 'utf8')
    }));
}

function collectStaticJsChunks() {
    if (!existsSync(NEXT_CHUNKS_DIR)) return null;
    const collected = [];
    walkFiles(NEXT_CHUNKS_DIR, collected, (relPath) => relPath.endsWith('.js'));
    if (collected.length === 0) return null;
    return collected.map((entry) => ({
        path: entry.relPath,
        bytes: statSync(entry.fullPath).size
    }));
}

async function main() {
    let options;
    try {
        options = parseArguments(process.argv.slice(2));
    } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n${USAGE}\n`);
        process.exitCode = 2;
        return;
    }

    if (options.help) {
        process.stdout.write(`${USAGE}\n`);
        return;
    }

    const engine = await import(pathToFileURL(ENGINE_PATH).href);
    const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
    const swSource = readFileSync(SW_PATH, 'utf8');
    const textFiles = collectSourceAndPublicTextFiles();
    const jsChunks = collectStaticJsChunks();

    const checks = [
        engine.auditExternalUrls(textFiles),
        engine.auditClassroomReceiptContract(),
        engine.auditServiceWorkerPolicy(swSource),
        engine.auditBuiltinCurriculumStandard(schema),
        engine.auditStaticJsBundle(jsChunks, { requireBuild: options.requireBuild })
    ];

    const report = engine.buildBudgetAuditReport(checks);
    if (options.json) {
        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else {
        process.stdout.write(engine.formatBudgetAuditMarkdown(report));
    }

    if (!report.passed) {
        process.stderr.write('audit:budgets FAILED (see violations above).\n');
        process.exitCode = 1;
    }
}

main().catch((error) => {
    process.stderr.write(`audit:budgets crashed: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
});
