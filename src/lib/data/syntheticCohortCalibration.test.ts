import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { simulateLearningRuns, type LearningRunCrossPackGateReport } from './learningRunSimulation';
import {
    DEFAULT_SEEDS_PER_CHAPTER,
    GOLD_SEAL_SLOT_TOTAL,
    MAX_SEEDS_PER_CHAPTER,
    MEASUREMENT_ZERO_GATES,
    SYNTHETIC_CALIBRATION_DISCLAIMER,
    SYNTHETIC_CALIBRATION_FORMAT,
    SYNTHETIC_CALIBRATION_VERSION,
    calibrateSyntheticChapter,
    countMeasurementGateViolations,
    formatCalibrationMarkdown,
    runSyntheticCohortCalibration,
    syntheticExpeditionPlanFor,
    syntheticLibraryCoverage,
    type SyntheticCalibrationReport
} from './syntheticCohortCalibration';
import { STARTER_UNIT_PACKS, STARTER_UNIT_PACK_ITEM_COUNT } from './starterUnitPacks';
import { setActiveUnitPack } from './learningRunAdapter';

/** The whole 6-chapter × 50-seed calibration, twice (determinism re-run included). A regression guard against an order-of-magnitude slowdown, not a benchmark. */
const CALIBRATION_FAST_BUDGET_MS = 5_000;

function expectChapterInvariants(report: SyntheticCalibrationReport): void {
    expect(report.chapters).toHaveLength(STARTER_UNIT_PACKS.length);
    report.chapters.forEach((chapter) => {
        expect(chapter.simulatedRuns).toBe(report.seedsPerChapter);
        expect(chapter.completedRuns).toBe(report.seedsPerChapter);
        expect(chapter.completionRate).toBe(1);
        expect(chapter.deadlockCount).toBe(0);
        expect(chapter.measurementGateViolations).toBe(0);
        expect(chapter.repairRouteCount).toBe(chapter.eligibleErrors);
        expect(chapter.measurementNodesResolved).toBe(chapter.measurementNodesSelected);
        expect(chapter.probeNodesResolved).toBe(chapter.probeNodesSelected);
        expect(chapter.transferNodesResolved).toBe(chapter.transferNodesSelected);
        expect(chapter.maxEstimatedMinutes).toBeLessThanOrEqual(15);
        expect(chapter.servedSequenceHash).not.toBe(2166136261);
    });
}

describe('synthetic cohort calibration', () => {
    afterEach(() => {
        setActiveUnitPack(null);
    });

    test('is 100% deterministic: the same seed count reproduces a byte-identical report across all 6 chapters', () => {
        const startedAt = Date.now();
        const first = runSyntheticCohortCalibration();
        const second = runSyntheticCohortCalibration();

        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
        expect(second).toEqual(first);
        expect(second.chapters.map((chapter) => chapter.servedSequenceHash)).toEqual(first.chapters.map((chapter) => chapter.servedSequenceHash));
        // A different seed count is a different (still deterministic) calibration.
        expect(runSyntheticCohortCalibration({ seedsPerChapter: 7 })).toEqual(runSyntheticCohortCalibration({ seedsPerChapter: 7 }));
        expect(runSyntheticCohortCalibration({ seedsPerChapter: 7 }).totals.simulatedRuns).toBe(42);
        expect(Date.now() - startedAt).toBeLessThanOrEqual(CALIBRATION_FAST_BUDGET_MS);
    }, 30_000);

    test('defaults to 50 seeds per chapter = 300 synthetic runs and stamps the honest synthetic disclaimer', () => {
        const report = runSyntheticCohortCalibration();
        expect(DEFAULT_SEEDS_PER_CHAPTER).toBe(50);
        expect(report.format).toBe(SYNTHETIC_CALIBRATION_FORMAT);
        expect(report.version).toBe(SYNTHETIC_CALIBRATION_VERSION);
        expect(report.synthetic).toBe(true);
        expect(report.disclaimer).toBe(SYNTHETIC_CALIBRATION_DISCLAIMER);
        expect(report.disclaimer).toContain('SYNTHETIC SIMULATION ONLY');
        expect(report.disclaimer).toContain('does NOT represent real student learning outcomes');
        expect(report.seedsPerChapter).toBe(50);
        expect(report.totals.chapters).toBe(6);
        expect(report.totals.simulatedRuns).toBe(300);
        expect(report.totals.completedRuns).toBe(300);
        expect(report.passed).toBe(true);
        expectChapterInvariants(report);
        // The disclaimer and the synthetic flag survive JSON serialisation for the `--json` CLI output.
        const serialized = JSON.stringify(report);
        expect(serialized).toContain('"synthetic":true');
        expect(serialized).toContain(SYNTHETIC_CALIBRATION_DISCLAIMER);
        // Every chapter reports its track and its own reviewed measurement items.
        expect(report.chapters.map((chapter) => chapter.track)).toEqual(['foundations', 'foundations', 'foundations', 'foundations', 'bridge', 'bridge']);
        report.chapters.forEach((chapter) => {
            expect(chapter.reviewedMeasurementItems.practice).toBeGreaterThan(0);
            expect(chapter.reviewedMeasurementItems['day-1'] + chapter.reviewedMeasurementItems['day-7']).toBeGreaterThan(0);
            expect(chapter.reviewedMeasurementItems.transfer).toBeGreaterThan(0);
            expect(chapter.expedition.questionCounts).toEqual({ practice: 3, probe: 2, transfer: 2 });
        });
    });

    test('zero deadlocks and zero measurement-gate violations across all 6 chapters, with every eligible error keeping its repair route', () => {
        const report = runSyntheticCohortCalibration();
        expect(report.totals.deadlockCount).toBe(0);
        expect(report.totals.measurementGateViolations).toBe(0);
        expect(report.totals.completedRuns).toBe(report.totals.simulatedRuns);
        expect(report.totals.eligibleErrors).toBeGreaterThan(0);
        expect(report.totals.repairRouteCount).toBe(report.totals.eligibleErrors);
        expect(report.totals.measurementNodesResolved).toBe(report.totals.measurementNodesSelected);
        expect(report.totals.measurementNodesSelected).toBeGreaterThan(0);
        expect(report.invariants).toEqual({
            zeroDeadlocks: true,
            zeroMeasurementGateViolations: true,
            everyEligibleErrorHasRepairRoute: true,
            everyMeasurementNodeResolved: true,
            libraryGoldSealComplete: true
        });
        expectChapterInvariants(report);
    });

    test('the starter library completes all 28 Gold-Seal slots (7 objectives × practice / day-1 / day-7 / transfer)', () => {
        expect(GOLD_SEAL_SLOT_TOTAL).toBe(28);
        const library = syntheticLibraryCoverage();
        expect(library.chapterCount).toBe(6);
        expect(library.objectiveCount).toBe(7);
        expect(library.itemCount).toBe(STARTER_UNIT_PACK_ITEM_COUNT);
        expect(library.goldSealSlotsFilled).toBe(28);
        expect(library.goldSealSlotCompleteness).toBe('28/28');
        expect(library.missingSlots).toEqual([]);
        expect(library.complete).toBe(true);
        expect(runSyntheticCohortCalibration().library).toEqual(library);
    });

    test('every chapter\'s own expedition resolves through the cross-pack selector exactly like the routing loop, and a stale active pack never leaks in', () => {
        STARTER_UNIT_PACKS.forEach((meta, index) => {
            // Leave a *different* chapter active: the calibration must be driven by its explicit argument alone.
            setActiveUnitPack(STARTER_UNIT_PACKS[(index + 1) % STARTER_UNIT_PACKS.length].pack);
            const { plan, shape } = syntheticExpeditionPlanFor(meta.pack);
            expect(plan.steps.map((step) => step.assessmentRole)).toEqual(['practice', 'delayed-probe', 'transfer']);
            expect(plan.steps[1]).toEqual(expect.objectContaining({ supportLevel: 0, probeStage: shape.probeStage, itemFamilyId: shape.probeItemFamilyId, originalContextId: expect.any(String) }));
            expect(shape.practiceObjectiveId).toBeTruthy();
            expect(shape.probeObjectiveId).toBeTruthy();
            expect(shape.transferObjectiveId).toBeTruthy();

            const chapter = calibrateSyntheticChapter(meta.pack, 20);
            // Routing is exactly the no-pack routing: the pack changes what a node serves, never where the run goes.
            const routing = simulateLearningRuns(plan, 20);
            expect(chapter.completedRuns).toBe(routing.completedRuns);
            expect(chapter.deadlockCount).toBe(routing.deadEnds);
            expect(chapter.eligibleErrors).toBe(routing.eligibleErrors);
            expect(chapter.repairRouteCount).toBe(routing.errorsWithRepairRoute);
            // Both the chapter's own reviewed items and cross-chapter stand-ins were served, never a promoted practice item.
            expect(chapter.itemsFromActivePack).toBeGreaterThan(0);
            expect(chapter.measurementItemsServed).toBe(chapter.itemsFromActivePack + chapter.itemsFromOtherChapters);
        });
    });

    test('counts every measurement gate that must read zero and names them', () => {
        expect(MEASUREMENT_ZERO_GATES).toEqual([
            'roleMismatches', 'unreviewedMeasurementServed', 'supportedMeasurementServed', 'probeStageMismatches',
            'originalContextServed', 'duplicateItemsWithinNode', 'duplicateContextsWithinNode', 'stepContractMismatches'
        ]);
        const clean: LearningRunCrossPackGateReport = {
            measurementNodesSelected: 3, probeNodesSelected: 1, transferNodesSelected: 2,
            measurementNodesResolved: 3, probeNodesResolved: 1, transferNodesResolved: 2,
            measurementItemsServed: 6, measurementItemsByRole: { 'delayed-probe': 2, transfer: 4 },
            itemsFromActivePack: 3, itemsFromOtherChapters: 3, crossChapterNodes: 3, multiChapterNodes: 3,
            roleMismatches: 0, unreviewedMeasurementServed: 0, supportedMeasurementServed: 0, probeStageMismatches: 0,
            originalContextServed: 0, duplicateItemsWithinNode: 0, duplicateContextsWithinNode: 0, stepContractMismatches: 0,
            servedSequenceHash: 1
        };
        expect(countMeasurementGateViolations(clean)).toBe(0);
        // Only the zero-gates count; coverage counters (selected / resolved / served) are not violations.
        expect(countMeasurementGateViolations({ ...clean, roleMismatches: 2, supportedMeasurementServed: 1, measurementItemsServed: 99 })).toBe(3);
    });

    test('rejects unbounded or fractional seed counts with a clear message', () => {
        expect(() => runSyntheticCohortCalibration({ seedsPerChapter: 0 })).toThrow('between 1 and 10,000');
        expect(() => runSyntheticCohortCalibration({ seedsPerChapter: MAX_SEEDS_PER_CHAPTER + 1 })).toThrow('between 1 and 10,000');
        expect(() => runSyntheticCohortCalibration({ seedsPerChapter: 1.5 })).toThrow('between 1 and 10,000');
        expect(() => runSyntheticCohortCalibration({ seedsPerChapter: Number.NaN })).toThrow('between 1 and 10,000');
    });

    test('formats a crisp Markdown calibration table that carries the disclaimer and every chapter', () => {
        const report = runSyntheticCohortCalibration({ seedsPerChapter: 12 });
        const markdown = formatCalibrationMarkdown(report);

        expect(markdown.startsWith('# Synthetic Cohort Calibration — Word Quest: Infinite Tome\n')).toBe(true);
        expect(markdown).toContain(`> ${SYNTHETIC_CALIBRATION_DISCLAIMER}`);
        expect(markdown).toContain('**PASS**');
        expect(markdown).toContain('seeds per chapter: 12 · chapters: 6 · simulated runs: 72');
        expect(markdown).toContain('| Ch | Chapter | Track | Items | Runs | Completed | Deadlocks | Repair routes | Probe nodes resolved | Transfer nodes resolved | Items active / other chapter | Gate violations |');
        STARTER_UNIT_PACKS.forEach((meta) => {
            expect(markdown).toContain(`| ${meta.chapterNumber} | ${meta.shortTitle} | ${meta.track} |`);
        });
        expect(markdown).toContain('**28/28**');
        expect(markdown).toContain('## Invariants');
        expect(markdown).toContain('- ✓ zeroDeadlocks');
        expect(markdown).toContain('- ✓ libraryGoldSealComplete');
        expect(markdown.trimEnd().endsWith(SYNTHETIC_CALIBRATION_DISCLAIMER)).toBe(true);
        expect(markdown.endsWith('\n')).toBe(true);
        // The honest boundary is stated in both outputs.
        expect(JSON.stringify(report)).toContain('does NOT represent real student learning outcomes');
        expect(markdown).toContain('does NOT represent real student learning outcomes');
        // A failing invariant is reported as FAIL, never dressed up as a pass.
        expect(formatCalibrationMarkdown({ ...report, invariants: { ...report.invariants, zeroDeadlocks: false }, passed: false })).toContain('**FAIL**');
        expect(formatCalibrationMarkdown({ ...report, invariants: { ...report.invariants, zeroDeadlocks: false }, passed: false })).toContain('- ✗ zeroDeadlocks');
    });
});

// --- CLI (`npm run simulate:cohort`) -----------------------------------------------------

const ROOT = process.cwd();
const CLI = path.join(ROOT, 'scripts', 'simulate-cohort.mjs');
const REGISTER = path.join(ROOT, 'scripts', 'lib', 'register-ts-loader.mjs');

/** Runs the real CLI in a child Node process (the same `node --import … scripts/simulate-cohort.mjs` the npm script runs; `--import` needs a file URL for an absolute path on Windows). */
function runCli(args: string[]): { status: number; stdout: string; stderr: string } {
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(REGISTER).href, CLI, ...args], { cwd: ROOT, encoding: 'utf8' });
    return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr };
}

describe('simulate:cohort CLI', () => {
    test('prints the Markdown calibration table and exits 0 (default seeds)', () => {
        const run = runCli([]);
        expect(run.stderr).toBe('');
        expect(run.status).toBe(0);
        expect(run.stdout).toContain('# Synthetic Cohort Calibration');
        expect(run.stdout).toContain(SYNTHETIC_CALIBRATION_DISCLAIMER);
        expect(run.stdout).toContain('| Ch | Chapter | Track |');
        expect(run.stdout).toContain('seeds per chapter: 50 · chapters: 6 · simulated runs: 300');
        expect(run.stdout).toContain('**PASS**');
        expect(run.stdout).toContain('**28/28**');
        expect(run.stdout).toContain('## Adaptive vs. Static Multi-Day Comparison');
        expect(run.stdout).toContain('Adaptive vs. static comparison: **PASS**');
    }, 30_000);

    test('--seeds=<n> and --json produce the same deterministic report as pure JSON', () => {
        const json = runCli(['--seeds=4', '--json']);
        expect(json.status).toBe(0);
        expect(json.stderr).toBe('');
        const { adaptiveComparison, ...report } = JSON.parse(json.stdout) as SyntheticCalibrationReport & {
            adaptiveComparison: { synthetic: boolean; passed: boolean; seedsPerCell: number };
        };
        expect(report).toEqual(runSyntheticCohortCalibration({ seedsPerChapter: 4 }));
        expect(report.synthetic).toBe(true);
        expect(report.seedsPerChapter).toBe(4);
        expect(report.totals.simulatedRuns).toBe(24);
        expect(adaptiveComparison.synthetic).toBe(true);
        expect(adaptiveComparison.passed).toBe(true);
        expect(adaptiveComparison.seedsPerCell).toBe(4);
        // Deterministic across processes too.
        expect(runCli(['--seeds=4', '--json']).stdout).toBe(json.stdout);
        expect(runCli(['--seeds', '4', '--json']).stdout).toBe(json.stdout);
        // The Markdown path honours the same flag.
        expect(runCli(['--seeds=4']).stdout).toContain('seeds per chapter: 4 · chapters: 6 · simulated runs: 24');
    }, 60_000);

    test('reports a usage error (exit 2) for unknown or out-of-range flags without printing a report', () => {
        const bogus = runCli(['--bogus']);
        expect(bogus.status).toBe(2);
        expect(bogus.stderr).toContain('Unknown argument: --bogus');
        expect(bogus.stdout).toBe('');
        const zero = runCli(['--seeds=0', '--json']);
        expect(zero.status).toBe(2);
        expect(zero.stderr).toContain('--seeds must be an integer between 1 and 10,000');
        expect(zero.stdout).toBe('');
        // Sanity: the script really is the one the npm script points at.
        const pkg = JSON.parse(execFileSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(require("./package.json").scripts["simulate:cohort"]))'], { cwd: ROOT, encoding: 'utf8' })) as string;
        expect(pkg).toBe('node --import ./scripts/lib/register-ts-loader.mjs ./scripts/simulate-cohort.mjs');
    }, 30_000);
});
