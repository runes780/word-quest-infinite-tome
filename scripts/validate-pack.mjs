#!/usr/bin/env node
/**
 * `npm run validate:pack` — standalone validator for Reviewed Unit Pack (`.wqpack.json`) files,
 * Open Pedagogy Standards V5 / S01.
 *
 * Runs the app's own TypeScript validator, the published JSON Schema, the educator sign-off
 * audits, the privacy scan and the offline measurement-coverage audit on a plain Node 24 machine,
 * so external teachers, curriculum authors and contributors can check a pack in CI or from a
 * terminal with zero API key, zero account and zero new npm dependencies:
 *
 *   npm run validate:pack -- --builtin                      all 6 built-in chapters + 28/28 library coverage
 *   npm run validate:pack -- path/to/pack.wqpack.json [...] one or more external packs
 *   npm run validate:pack -- --builtin extra.wqpack.json    both, in that order
 *   npm run validate:pack -- ... --json                     machine-readable JSON for CI
 *   npm run validate:pack -- ... --strict                   also fail on any warning (advisory sign-off, privacy, loader fallback)
 *   npm run validate:pack -- --help                         usage, exit 0
 *
 * What one run checks, per pack: (1) structural conformance to `schemas/wqpack.v1.schema.json`
 * (Draft 2020-12), (2) the loader rules of `parseUnitPackJson` (format/version, 3–60 items,
 * forbidden PII/secret keys, answer keys, answer-leaking grammar stems, malformed interaction
 * payloads, reviewed measurement items), (3) the five educator sign-off audits, (4) an e-mail /
 * phone scan of every author- or learner-facing text field, and (5) filled measurement slots out
 * of 28 (7 objectives × practice / day-1 / day-7 / transfer).
 *
 * Exit codes: 0 every pack valid (and, under `--strict`, zero warnings) · 1 validation failure ·
 * 2 usage error or unreadable file. Nothing leaves the machine: the script reads only the files it
 * is given plus the schema, and writes only to stdout and stderr.
 */

import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT, 'schemas', 'wqpack.v1.schema.json');
const ENGINE_PATH = path.join(ROOT, 'src', 'lib', 'data', 'packValidatorReport.ts');

const USAGE = `Usage: npm run validate:pack -- [--builtin] [--json] [--strict] [--help] [<pack.wqpack.json> ...]

Validate Reviewed Unit Pack (.wqpack.json) files against the open v1 standard
(schemas/wqpack.v1.schema.json, docs/WQPACK_SPEC.md). Every run checks, per pack:
  1. structural conformance to schemas/wqpack.v1.schema.json (JSON Schema Draft 2020-12)
  2. the loader rules (parseUnitPackJson): format/version, 3-60 items, forbidden
     PII/secret keys, answer keys, answer-leaking grammar stems, malformed
     interaction payloads, reviewed measurement items
  3. the five educator sign-off audits (blocking: stem/hint leak, measurement
     context; advisory: bilingual distractor coaching, Gremlin tag)
  4. an e-mail / phone scan of every author- or learner-facing text field
  5. offline measurement-slot coverage (7 objectives x 4 slots = 28)

Options:
  --builtin    Validate all 6 built-in starter chapters, plus their combined 28/28 coverage
  --json       Print machine-readable JSON (for CI) instead of Markdown
  --strict     Also fail (exit 1) on any warning: advisory sign-off, privacy, loader fallback
  --help       Show this help and exit 0

Exit codes: 0 all valid · 1 validation failure (or a warning under --strict) · 2 usage error or unreadable file`;

class UsageError extends Error {}

function parseArguments(argv) {
    const options = { builtin: false, json: false, strict: false, help: false, files: [] };
    for (const argument of argv) {
        if (argument === '--help' || argument === '-h') {
            options.help = true;
        } else if (argument === '--builtin') {
            options.builtin = true;
        } else if (argument === '--json') {
            options.json = true;
        } else if (argument === '--strict') {
            options.strict = true;
        } else if (argument === '--') {
            continue;
        } else if (argument.startsWith('--')) {
            throw new UsageError(`Unknown argument: ${argument}`);
        } else {
            options.files.push(argument);
        }
    }
    if (!options.help && !options.builtin && options.files.length === 0) {
        throw new UsageError('Nothing to validate: pass --builtin or at least one .wqpack.json path');
    }
    return options;
}

/** Reads every external pack before validating anything, so a bad path is a usage error (exit 2), never a half report. */
function readPackFiles(files) {
    return files.map((file) => {
        const resolved = path.resolve(process.cwd(), file);
        try {
            if (!statSync(resolved).isFile()) throw new Error('not a file');
            return { rawJson: readFileSync(resolved, 'utf8'), sourceLabel: file };
        } catch (error) {
            throw new UsageError(`Cannot read pack "${file}": ${error instanceof Error && error.code === 'ENOENT' ? 'file not found' : 'not a readable file'}`);
        }
    });
}

async function main() {
    let options;
    try {
        options = parseArguments(process.argv.slice(2));
    } catch (error) {
        if (!(error instanceof UsageError)) throw error;
        process.stderr.write(`${error.message}\n${USAGE}\n`);
        process.exitCode = 2;
        return;
    }
    if (options.help) {
        process.stdout.write(`${USAGE}\n`);
        return;
    }

    const engine = await import(pathToFileURL(ENGINE_PATH).href);
    let inputs;
    try {
        inputs = [...(options.builtin ? engine.builtinStarterPackInputs() : []), ...readPackFiles(options.files)];
    } catch (error) {
        if (!(error instanceof UsageError)) throw error;
        process.stderr.write(`${error.message}\n${USAGE}\n`);
        process.exitCode = 2;
        return;
    }

    const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
    const run = engine.validatePackDocuments(inputs, { schema });
    const verdict = engine.summarizePackValidation(run.reports, { strict: options.strict });

    if (options.json) {
        const output = {
            format: engine.PACK_VALIDATION_FORMAT,
            version: engine.PACK_VALIDATION_VERSION,
            schema: path.relative(ROOT, SCHEMA_PATH).split(path.sep).join('/'),
            strict: options.strict,
            passed: verdict.passed,
            valid: verdict.valid,
            hardFailureCount: verdict.hardFailureCount,
            warningCount: verdict.warningCount,
            packCount: run.reports.length,
            coverage: run.coverage,
            reports: run.reports
        };
        process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
    } else {
        process.stdout.write(engine.formatPackValidationMarkdown(run.reports, run.coverage, { strict: options.strict }));
    }

    if (!verdict.passed) {
        const reason = verdict.valid
            ? `${verdict.warningCount} warning(s) under --strict`
            : `${verdict.hardFailureCount} hard failure(s)`;
        process.stderr.write(`validate:pack FAILED: ${reason} (see report above).\n`);
        process.exitCode = 1;
    }
}

main().catch((error) => {
    process.stderr.write(`validate:pack crashed: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
});
