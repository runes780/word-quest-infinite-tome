#!/usr/bin/env node
/**
 * `npm run simulate:cohort` — reproducible synthetic cohort calibration CLI (Classroom Ecosystem V4 / R09).
 *
 * Runs the deterministic seeded Evidence Expedition simulation across all six starter chapters and
 * prints a clearly labelled calibration report:
 *
 *   npm run simulate:cohort                 Markdown table (default, 50 seeds per chapter = 300 runs)
 *   npm run simulate:cohort -- --seeds=200  more seeds per chapter (1 … 10,000)
 *   npm run simulate:cohort -- --json       the full report as JSON
 *
 * Exit codes: 0 when every pedagogical invariant holds, 1 when one fails (usable as a CI gate),
 * 2 for a usage error. Nothing here reads or writes learner data: the report is a SYNTHETIC
 * SIMULATION and says so in every output.
 */

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = `Usage: npm run simulate:cohort -- [--seeds=<1-10000>] [--json]`;

class UsageError extends Error {}

function parseArguments(argv) {
    const options = { seeds: undefined, json: false };
    for (let index = 0; index < argv.length; index += 1) {
        const argument = argv[index];
        if (argument === '--json') {
            options.json = true;
        } else if (argument.startsWith('--seeds=')) {
            options.seeds = Number(argument.slice('--seeds='.length));
        } else if (argument === '--seeds') {
            const value = argv[index + 1];
            if (value === undefined) throw new UsageError('--seeds needs a value, e.g. --seeds=50');
            options.seeds = Number(value);
            index += 1;
        } else {
            throw new UsageError(`Unknown argument: ${argument}`);
        }
    }
    if (options.seeds !== undefined && (!Number.isInteger(options.seeds) || options.seeds < 1 || options.seeds > 10_000)) {
        throw new UsageError('--seeds must be an integer between 1 and 10,000');
    }
    return options;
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

    const [{ runSyntheticCohortCalibration, formatCalibrationMarkdown }, { runAdaptiveCohortComparison, formatAdaptiveComparisonMarkdown }] = await Promise.all([
        import(pathToFileURL(path.join(ROOT, 'src', 'lib', 'data', 'syntheticCohortCalibration.ts')).href),
        import(pathToFileURL(path.join(ROOT, 'src', 'lib', 'data', 'adaptiveCohortSimulation.ts')).href)
    ]);
    const report = runSyntheticCohortCalibration(options.seeds === undefined ? {} : { seedsPerChapter: options.seeds });
    const adaptiveSeeds = options.seeds === undefined ? undefined : Math.min(1000, options.seeds);
    const adaptiveReport = runAdaptiveCohortComparison(adaptiveSeeds === undefined ? {} : { seedsPerCell: adaptiveSeeds });
    const output = options.json
        ? `${JSON.stringify({ ...report, adaptiveComparison: adaptiveReport }, null, 2)}\n`
        : `${formatCalibrationMarkdown(report)}\n\n${formatAdaptiveComparisonMarkdown(adaptiveReport)}`;
    process.stdout.write(output);
    if (!report.passed || !adaptiveReport.passed) {
        process.stderr.write('Synthetic cohort calibration FAILED: a pedagogical invariant did not hold (see report above).\n');
        process.exitCode = 1;
    }
}

main().catch((error) => {
    process.stderr.write(`simulate:cohort crashed: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
});
