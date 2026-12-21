import type { PracticePlan, PracticePlanStep, PracticePlanStepType } from './dailyPracticePlan';
import type { AssessmentRole, RetentionProbeStage } from './learningEvidenceContract';
import {
    simulateLearningRunsAcrossPacks,
    type LearningRunCrossPackGateReport,
    type LearningRunCrossPackSimulationReport
} from './learningRunSimulation';
import { LEARNING_OBJECTIVES, type LearningObjectiveId } from './learningObjectives';
import {
    MEASUREMENT_SLOTS,
    measurementSlotForItem,
    summarizeOfflineMeasurementCoverage,
    type MeasurementSlotCounts,
    type MissingMeasurementSlot
} from './retentionProbeResolver';
import { STARTER_UNIT_PACKS, type CurriculumTrack } from './starterUnitPacks';
import type { ReviewedUnitPack, UnitPackItem } from './unitPack';

/**
 * Synthetic Cohort Calibration Engine · Classroom Ecosystem V4 / R09.
 *
 * Runs the seeded Evidence Expedition simulation across every built-in chapter so reviewers,
 * researchers, and CI can inspect — in seconds — that the routing loop never deadlocks, every
 * eligible error keeps its repair route, every Memory Echo / New Story Quest node resolves to
 * reviewed, zero-support, fresh-context content, and the starter library fills all 28 Gold-Seal
 * slots (7 objectives × practice / day-1 / day-7 / transfer).
 *
 * HONEST RESEARCH BOUNDARY: everything here is a deterministic simulation of pedagogical
 * invariants and routing. It says nothing about how real students learn, and every output is
 * stamped `synthetic: true` with the disclaimer below so it can never be mistaken for pilot data.
 *
 * Pure: no DOM, no IndexedDB, no clock reads, no active-pack state. The same `seedsPerChapter`
 * always produces a byte-identical report.
 */

export const SYNTHETIC_CALIBRATION_FORMAT = 'word-quest-synthetic-cohort-calibration' as const;
export const SYNTHETIC_CALIBRATION_VERSION = 1 as const;
export const SYNTHETIC_CALIBRATION_DISCLAIMER = 'SYNTHETIC SIMULATION ONLY — verifies deterministic pedagogical invariants and routing; does NOT represent real student learning outcomes.';
/** 50 seeds × 6 chapters = 300 synthetic runs: enough to exercise every route within a ~3-second CLI budget. */
export const DEFAULT_SEEDS_PER_CHAPTER = 50;
/** Mirrors the routing engine's own bound (`simulateLearningRuns` rejects anything above it). */
export const MAX_SEEDS_PER_CHAPTER = 10_000;
const MAX_SEEDS_LABEL = String(MAX_SEEDS_PER_CHAPTER).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** 7 canonical objectives × 4 measurement slots. */
export const GOLD_SEAL_SLOT_TOTAL = LEARNING_OBJECTIVES.length * MEASUREMENT_SLOTS.length;

/** Every cross-pack measurement gate that must read zero on every chapter. */
export const MEASUREMENT_ZERO_GATES = [
    'roleMismatches',
    'unreviewedMeasurementServed',
    'supportedMeasurementServed',
    'probeStageMismatches',
    'originalContextServed',
    'duplicateItemsWithinNode',
    'duplicateContextsWithinNode',
    'stepContractMismatches'
] as const satisfies readonly (keyof LearningRunCrossPackGateReport)[];

export type MeasurementZeroGate = (typeof MEASUREMENT_ZERO_GATES)[number];

/** Sum of every measurement gate that must read zero; a non-zero value means reviewed content reached a node it was never reviewed for. */
export function countMeasurementGateViolations(gates: LearningRunCrossPackGateReport): number {
    return MEASUREMENT_ZERO_GATES.reduce((sum, gate) => sum + gates[gate], 0);
}

export interface SyntheticExpeditionShape {
    practiceObjectiveId: LearningObjectiveId;
    probeObjectiveId: LearningObjectiveId;
    probeStage: RetentionProbeStage;
    probeItemFamilyId: string;
    transferObjectiveId: LearningObjectiveId;
    /** Items asked per node: the chapter's own reviewed item plus, for measurement nodes, a cross-chapter stand-in when another chapter holds one. */
    questionCounts: { practice: number; probe: number; transfer: number };
}

export interface SyntheticChapterCalibration {
    chapterNumber: number;
    packId: string;
    title: string;
    shortTitle: string;
    track: CurriculumTrack;
    itemCount: number;
    /** Reviewed items per measurement slot in this chapter. */
    reviewedMeasurementItems: MeasurementSlotCounts;
    seedsPerChapter: number;
    simulatedRuns: number;
    completedRuns: number;
    /** `completedRuns / simulatedRuns`, 0..1. */
    completionRate: number;
    /** Seeded runs that could not route (a route with no choice, no strategy, or an unknown phase). Always 0. */
    deadlockCount: number;
    eligibleErrors: number;
    repairRouteCount: number;
    /** `repairRouteCount / eligibleErrors`, or `null` when no error was eligible. */
    repairRouteRate: number | null;
    maxTransitions: number;
    minEstimatedMinutes: number;
    maxEstimatedMinutes: number;
    expedition: SyntheticExpeditionShape;
    measurementNodesSelected: number;
    measurementNodesResolved: number;
    probeNodesSelected: number;
    probeNodesResolved: number;
    transferNodesSelected: number;
    transferNodesResolved: number;
    measurementItemsServed: number;
    itemsFromActivePack: number;
    itemsFromOtherChapters: number;
    crossChapterNodes: number;
    measurementGateViolations: number;
    servedSequenceHash: number;
}

export interface SyntheticLibraryCoverage {
    chapterCount: number;
    itemCount: number;
    objectiveCount: number;
    goldSealSlotTotal: number;
    goldSealSlotsFilled: number;
    /** e.g. `28/28`. */
    goldSealSlotCompleteness: string;
    missingSlots: MissingMeasurementSlot[];
    complete: boolean;
    objectives: Array<{ objectiveId: LearningObjectiveId; title: string; counts: MeasurementSlotCounts }>;
}

export interface SyntheticCalibrationTotals {
    chapters: number;
    simulatedRuns: number;
    completedRuns: number;
    deadlockCount: number;
    eligibleErrors: number;
    repairRouteCount: number;
    measurementNodesSelected: number;
    measurementNodesResolved: number;
    measurementGateViolations: number;
}

export interface SyntheticCalibrationInvariants {
    zeroDeadlocks: boolean;
    zeroMeasurementGateViolations: boolean;
    everyEligibleErrorHasRepairRoute: boolean;
    everyMeasurementNodeResolved: boolean;
    libraryGoldSealComplete: boolean;
}

export interface SyntheticCalibrationReport {
    format: typeof SYNTHETIC_CALIBRATION_FORMAT;
    version: typeof SYNTHETIC_CALIBRATION_VERSION;
    /** Always `true`: no field in this report describes a real learner. */
    synthetic: true;
    disclaimer: string;
    seedsPerChapter: number;
    chapters: SyntheticChapterCalibration[];
    library: SyntheticLibraryCoverage;
    totals: SyntheticCalibrationTotals;
    invariants: SyntheticCalibrationInvariants;
    /** True only when every invariant holds. The CLI exits non-zero when it is false. */
    passed: boolean;
}

export interface SyntheticCohortCalibrationOptions {
    /** Integer between 1 and `MAX_SEEDS_PER_CHAPTER`; defaults to `DEFAULT_SEEDS_PER_CHAPTER`. */
    seedsPerChapter?: number;
}

// --- Expedition plan ---------------------------------------------------------------

/** Five minutes each, the largest step the engine keeps, so three stages add up to the 15-minute bound. */
const MAX_STEP_MINUTES = 5;
const SYNTHETIC_STEP = 'Synthetic public-safe calibration step';

function firstItem(pack: ReviewedUnitPack, predicate: (item: UnitPackItem) => boolean): UnitPackItem {
    const item = pack.items.find(predicate);
    if (!item) throw new Error(`${pack.packId} holds no item for the synthetic expedition`);
    return item;
}

/**
 * An Evidence Expedition shaped like a real daily plan for this chapter: a practice step, a
 * scheduled no-hint Memory Echo of the chapter's own reviewed probe (family, equivalence group,
 * and original context exactly as the scheduler writes them), and a New Story Quest transfer step.
 * Everything is derived from the chapter's own reviewed items; nothing is authored here.
 */
export function syntheticExpeditionPlanFor(pack: ReviewedUnitPack): { plan: PracticePlan; shape: SyntheticExpeditionShape } {
    const practice = firstItem(pack, (item) => item.assessmentRole === 'practice');
    const probe = firstItem(pack, (item) => item.assessmentRole === 'delayed-probe' && (item.probeStage === 'day-1' || item.probeStage === 'day-7'));
    const probeOrigin = pack.items.find((item) => item.assessmentRole === 'practice' && item.itemFamilyId === probe.itemFamilyId) ?? practice;
    const transfer = firstItem(pack, (item) => item.assessmentRole === 'transfer');
    const shape: SyntheticExpeditionShape = {
        practiceObjectiveId: practice.learningObjectiveId,
        probeObjectiveId: probe.learningObjectiveId,
        probeStage: probe.probeStage as RetentionProbeStage,
        probeItemFamilyId: probe.itemFamilyId,
        transferObjectiveId: transfer.learningObjectiveId,
        questionCounts: { practice: 3, probe: 2, transfer: 2 }
    };

    const step = (id: string, type: PracticePlanStepType, objectiveId: LearningObjectiveId, extra: Partial<PracticePlanStep>): PracticePlanStep => ({
        id,
        type,
        title: `${type} ${objectiveId}`,
        objectiveId,
        estimatedMinutes: MAX_STEP_MINUTES,
        questionCount: 1,
        supportLevel: 1,
        attemptKind: type === 'review' ? 'review' : type,
        assessmentRole: type === 'transfer' ? 'transfer' : type === 'review' ? undefined : 'practice',
        rationale: SYNTHETIC_STEP,
        evidence: [],
        ...extra
    });
    const steps: PracticePlanStep[] = [
        step('practice', 'practice', practice.learningObjectiveId, { skillTag: practice.skillTag, questionCount: shape.questionCounts.practice }),
        step('probe', 'review', probe.learningObjectiveId, {
            supportLevel: 0,
            assessmentRole: 'delayed-probe' as AssessmentRole,
            probeStage: shape.probeStage,
            itemFamilyId: probe.itemFamilyId,
            equivalenceGroup: probe.equivalenceGroup,
            originalContextId: probeOrigin.contextId,
            questionCount: shape.questionCounts.probe
        }),
        step('transfer', 'transfer', transfer.learningObjectiveId, { supportLevel: 0, questionCount: shape.questionCounts.transfer })
    ];
    return {
        plan: {
            planId: `synthetic-cohort-calibration-${pack.packId}`,
            title: 'Synthetic cohort calibration',
            estimatedMinutes: steps.length * MAX_STEP_MINUTES,
            generatedAt: 100,
            rationale: SYNTHETIC_STEP,
            evidence: [],
            steps
        },
        shape
    };
}

// --- Calibration -------------------------------------------------------------------

function assertSeedCount(seedsPerChapter: number): void {
    if (!Number.isInteger(seedsPerChapter) || seedsPerChapter < 1 || seedsPerChapter > MAX_SEEDS_PER_CHAPTER) {
        throw new Error(`Seeds per chapter must be an integer between 1 and ${MAX_SEEDS_LABEL}.`);
    }
}

function round4(value: number): number {
    return Math.round(value * 10_000) / 10_000;
}

/** Calibrates one chapter with its pack active; pure and deterministic for a fixed seed count. */
export function calibrateSyntheticChapter(pack: ReviewedUnitPack, seedsPerChapter: number): SyntheticChapterCalibration {
    assertSeedCount(seedsPerChapter);
    const meta = STARTER_UNIT_PACKS.find((entry) => entry.pack.packId === pack.packId);
    const { plan, shape } = syntheticExpeditionPlanFor(pack);
    const report: LearningRunCrossPackSimulationReport = simulateLearningRunsAcrossPacks(plan, pack, seedsPerChapter);
    const gates = report.crossPack;
    const reviewedMeasurementItems: MeasurementSlotCounts = { practice: 0, 'day-1': 0, 'day-7': 0, transfer: 0 };
    pack.items.forEach((item) => {
        const slot = measurementSlotForItem(item);
        if (slot) reviewedMeasurementItems[slot] += 1;
    });

    return {
        chapterNumber: meta?.chapterNumber ?? 0,
        packId: pack.packId,
        title: pack.title,
        shortTitle: meta?.shortTitle ?? pack.title,
        track: meta?.track ?? 'foundations',
        itemCount: pack.items.length,
        reviewedMeasurementItems,
        seedsPerChapter,
        simulatedRuns: seedsPerChapter,
        completedRuns: report.completedRuns,
        completionRate: round4(report.completedRuns / seedsPerChapter),
        deadlockCount: report.deadEnds,
        eligibleErrors: report.eligibleErrors,
        repairRouteCount: report.errorsWithRepairRoute,
        repairRouteRate: report.eligibleErrors > 0 ? round4(report.errorsWithRepairRoute / report.eligibleErrors) : null,
        maxTransitions: report.maxTransitions,
        minEstimatedMinutes: report.minEstimatedMinutes,
        maxEstimatedMinutes: report.maxEstimatedMinutes,
        expedition: shape,
        measurementNodesSelected: gates.measurementNodesSelected,
        measurementNodesResolved: gates.measurementNodesResolved,
        probeNodesSelected: gates.probeNodesSelected,
        probeNodesResolved: gates.probeNodesResolved,
        transferNodesSelected: gates.transferNodesSelected,
        transferNodesResolved: gates.transferNodesResolved,
        measurementItemsServed: gates.measurementItemsServed,
        itemsFromActivePack: gates.itemsFromActivePack,
        itemsFromOtherChapters: gates.itemsFromOtherChapters,
        crossChapterNodes: gates.crossChapterNodes,
        measurementGateViolations: countMeasurementGateViolations(gates),
        servedSequenceHash: gates.servedSequenceHash
    };
}

/** Every measurement slot the starter library holds at least one reviewed item for, per canonical objective. */
export function syntheticLibraryCoverage(): SyntheticLibraryCoverage {
    const coverage = summarizeOfflineMeasurementCoverage();
    const filled = coverage.objectives.reduce(
        (sum, objective) => sum + MEASUREMENT_SLOTS.filter((slot) => objective.counts[slot] > 0).length,
        0
    );
    return {
        chapterCount: coverage.packCount,
        itemCount: coverage.itemCount,
        objectiveCount: coverage.objectives.length,
        goldSealSlotTotal: GOLD_SEAL_SLOT_TOTAL,
        goldSealSlotsFilled: filled,
        goldSealSlotCompleteness: `${filled}/${GOLD_SEAL_SLOT_TOTAL}`,
        missingSlots: coverage.missingSlots,
        complete: filled === GOLD_SEAL_SLOT_TOTAL,
        objectives: coverage.objectives.map((objective) => ({ objectiveId: objective.objectiveId, title: objective.title, counts: objective.counts }))
    };
}

/**
 * Runs the deterministic seeded simulation across all six starter chapters and summarises the
 * invariants. The same `seedsPerChapter` always yields the same report.
 */
export function runSyntheticCohortCalibration(options: SyntheticCohortCalibrationOptions = {}): SyntheticCalibrationReport {
    const seedsPerChapter = options.seedsPerChapter ?? DEFAULT_SEEDS_PER_CHAPTER;
    assertSeedCount(seedsPerChapter);

    const chapters = STARTER_UNIT_PACKS.map((meta) => calibrateSyntheticChapter(meta.pack, seedsPerChapter));
    const library = syntheticLibraryCoverage();
    const totals: SyntheticCalibrationTotals = chapters.reduce(
        (sum, chapter) => ({
            chapters: sum.chapters + 1,
            simulatedRuns: sum.simulatedRuns + chapter.simulatedRuns,
            completedRuns: sum.completedRuns + chapter.completedRuns,
            deadlockCount: sum.deadlockCount + chapter.deadlockCount,
            eligibleErrors: sum.eligibleErrors + chapter.eligibleErrors,
            repairRouteCount: sum.repairRouteCount + chapter.repairRouteCount,
            measurementNodesSelected: sum.measurementNodesSelected + chapter.measurementNodesSelected,
            measurementNodesResolved: sum.measurementNodesResolved + chapter.measurementNodesResolved,
            measurementGateViolations: sum.measurementGateViolations + chapter.measurementGateViolations
        }),
        {
            chapters: 0,
            simulatedRuns: 0,
            completedRuns: 0,
            deadlockCount: 0,
            eligibleErrors: 0,
            repairRouteCount: 0,
            measurementNodesSelected: 0,
            measurementNodesResolved: 0,
            measurementGateViolations: 0
        }
    );
    const invariants: SyntheticCalibrationInvariants = {
        zeroDeadlocks: totals.deadlockCount === 0 && totals.completedRuns === totals.simulatedRuns,
        zeroMeasurementGateViolations: totals.measurementGateViolations === 0,
        everyEligibleErrorHasRepairRoute: chapters.every((chapter) => chapter.repairRouteCount === chapter.eligibleErrors),
        everyMeasurementNodeResolved: totals.measurementNodesResolved === totals.measurementNodesSelected,
        libraryGoldSealComplete: library.complete
    };
    const passed = Object.values(invariants).every(Boolean);

    return {
        format: SYNTHETIC_CALIBRATION_FORMAT,
        version: SYNTHETIC_CALIBRATION_VERSION,
        synthetic: true,
        disclaimer: SYNTHETIC_CALIBRATION_DISCLAIMER,
        seedsPerChapter,
        chapters,
        library,
        totals,
        invariants,
        passed
    };
}

// --- Markdown ------------------------------------------------------------------------

function percent(value: number | null): string {
    return value === null ? '—' : `${Math.round(value * 100)}%`;
}

function peak(values: number[], pick: (...numbers: number[]) => number): number {
    return values.length ? pick(...values) : 0;
}

function cell(value: string | number | null | undefined): string {
    return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/** `2/2` style node resolution; `—` when none were selected. */
function resolved(selected: number, resolvedCount: number): string {
    return selected === 0 ? '—' : `${resolvedCount}/${selected}`;
}

export function formatCalibrationMarkdown(report: SyntheticCalibrationReport): string {
    const lines: string[] = [];
    lines.push('# Synthetic Cohort Calibration — Word Quest: Infinite Tome');
    lines.push('');
    lines.push(`> ${report.disclaimer}`);
    lines.push('');
    lines.push(`- Format: \`${report.format}\` v${report.version} · synthetic: \`${report.synthetic}\` · seeds per chapter: ${report.seedsPerChapter} · chapters: ${report.totals.chapters} · simulated runs: ${report.totals.simulatedRuns}`);
    lines.push(`- Result: **${report.passed ? 'PASS' : 'FAIL'}** · deadlocks: ${report.totals.deadlockCount} · measurement-gate violations: ${report.totals.measurementGateViolations} · repair routes: ${report.totals.repairRouteCount}/${report.totals.eligibleErrors} · measurement nodes resolved: ${report.totals.measurementNodesResolved}/${report.totals.measurementNodesSelected} · Gold-Seal slots: ${report.library.goldSealSlotCompleteness}`);
    lines.push('');
    lines.push('## Per-chapter calibration');
    lines.push('');
    lines.push('| Ch | Chapter | Track | Items | Runs | Completed | Deadlocks | Repair routes | Probe nodes resolved | Transfer nodes resolved | Items active / other chapter | Gate violations |');
    lines.push('| ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    report.chapters.forEach((chapter) => {
        lines.push(`| ${cell(chapter.chapterNumber)} | ${cell(chapter.shortTitle)} | ${cell(chapter.track)} | ${cell(chapter.itemCount)} | ${cell(chapter.simulatedRuns)} | ${cell(chapter.completedRuns)} (${percent(chapter.completionRate)}) | ${cell(chapter.deadlockCount)} | ${cell(chapter.repairRouteCount)}/${cell(chapter.eligibleErrors)}${chapter.repairRouteRate === null ? '' : ` (${percent(chapter.repairRouteRate)})`} | ${cell(resolved(chapter.probeNodesSelected, chapter.probeNodesResolved))} | ${cell(resolved(chapter.transferNodesSelected, chapter.transferNodesResolved))} | ${cell(chapter.itemsFromActivePack)} / ${cell(chapter.itemsFromOtherChapters)} | ${cell(chapter.measurementGateViolations)} |`);
    });
    lines.push('');
    lines.push('## Totals');
    lines.push('');
    lines.push(`- Completed runs: ${report.totals.completedRuns}/${report.totals.simulatedRuns} · deadlocks: ${report.totals.deadlockCount} · max transitions per run: ${peak(report.chapters.map((chapter) => chapter.maxTransitions), Math.max)} · estimated minutes per run: ${peak(report.chapters.map((chapter) => chapter.minEstimatedMinutes), Math.min)}–${peak(report.chapters.map((chapter) => chapter.maxEstimatedMinutes), Math.max)}`);
    lines.push(`- Measurement nodes resolved: ${report.totals.measurementNodesResolved}/${report.totals.measurementNodesSelected} · items from the active chapter: ${report.chapters.reduce((sum, chapter) => sum + chapter.itemsFromActivePack, 0)} · from other chapters: ${report.chapters.reduce((sum, chapter) => sum + chapter.itemsFromOtherChapters, 0)}`);
    lines.push('');
    lines.push('## Gold-Seal slot completeness (starter library)');
    lines.push('');
    lines.push('| Objective | practice | day-1 | day-7 | transfer |');
    lines.push('| --- | ---: | ---: | ---: | ---: |');
    report.library.objectives.forEach((objective) => {
        lines.push(`| ${cell(objective.title)} | ${MEASUREMENT_SLOTS.map((slot) => cell(objective.counts[slot])).join(' | ')} |`);
    });
    lines.push('');
    lines.push(`Slots filled: **${report.library.goldSealSlotCompleteness}** across ${report.library.chapterCount} chapters and ${report.library.itemCount} reviewed items${report.library.missingSlots.length === 0 ? '' : ` · missing: ${report.library.missingSlots.map((slot) => `${slot.objectiveId}/${slot.slot}`).join(', ')}`}`);
    lines.push('');
    lines.push('## Invariants');
    lines.push('');
    (Object.keys(report.invariants) as Array<keyof SyntheticCalibrationInvariants>).forEach((key) => {
        lines.push(`- ${report.invariants[key] ? '✓' : '✗'} ${key}`);
    });
    lines.push('');
    lines.push(`Overall: **${report.passed ? 'PASS' : 'FAIL'}** — ${report.disclaimer}`);
    return `${lines.join('\n')}\n`;
}
