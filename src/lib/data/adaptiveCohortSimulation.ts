import type { LearningEvent } from '@/db/db';
import { selectAdaptiveSessionItems, scorePackFamilies } from './adaptiveSessionPlanner';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import { selectSessionItems, type ReviewedUnitPack, type UnitPackItem } from './unitPack';

/**
 * Adaptive vs. Static Multi-Day Cohort Comparison · Living Tome V6 closure.
 *
 * A deterministic, pure, seeded simulation that walks synthetic learner archetypes through the six
 * built-in storybook chapters for several days and compares the two session planners a desk can use:
 *
 *   - `static-authored`: `selectSessionItems(practice, 10)` — the author's fixed order, every day,
 *     whatever the learner has already done (the production behaviour before Living Tome V6.4).
 *   - `adaptive-v6`: `selectAdaptiveSessionItems(...)` — the Living Tome V6.4 planner (unseen families,
 *     unresolved misses, scaffolded-only recovery, forgetting-curve cooldown, ZPD warm-up, interleaving).
 *
 * What it measures, per arm, over every (chapter × archetype × seed) cell:
 *   1. Next-sitting revisit rate on unresolved misses — of the families whose last answer of a sitting was
 *      wrong, how many were served again at the learner's next sitting (the next day, or the first day
 *      back after a gap). Higher is better.
 *   2. Recent-mastery over-practice — the share of served items the adaptive scorer itself labels
 *      `recent-consolidation` right before they were served (answered independently within three quarters
 *      of a half-life: its low-priority band and its negative-priority cooldown). Lower is better.
 *   3. Objective interleaving on returning sittings — the share of adjacent served items that target
 *      different `learningObjectiveId`s (Rohrer & Taylor, 2007). Higher is better. Two diagnostics
 *      (mechanic interleaving and lag-2 objective spacing) are reported alongside, never asserted.
 *   4. Measurement-pool contamination — served `delayed-probe` / `transfer` items. Always 0.
 *
 * HONEST RESEARCH BOUNDARY: every learner here is a seeded function of a few probabilities built on the
 * same forgetting-curve assumptions the adaptive planner uses. That makes this a check that the planner's
 * MECHANICS do what they claim (misses resurface, mastered items rest, objectives interleave, measurement
 * pools stay untouched) — it says nothing about how real students learn, and no number here may be cited
 * as a learning outcome. Every report is stamped `synthetic: true` and carries the disclaimer below.
 *
 * Pure: no DOM, no IndexedDB, no clock reads, no active-pack state. The same options always produce a
 * byte-identical report.
 */

export const ADAPTIVE_COHORT_FORMAT = 'word-quest-adaptive-cohort-comparison' as const;
export const ADAPTIVE_COHORT_VERSION = 1 as const;
export const ADAPTIVE_COHORT_DISCLAIMER = 'SYNTHETIC SIMULATION ONLY — compares two deterministic session planners over synthetic learner archetypes; does NOT represent real student learning outcomes.';
/** Two weeks: long enough for every chapter's families to be met, missed, repaired, and consolidated. */
export const DEFAULT_COMPARISON_DAYS = 14;
/** 12 seeds × 3 archetypes × 6 chapters = 216 cells × 14 days: a stable estimate inside a ~1-second CLI budget. */
export const DEFAULT_SEEDS_PER_CELL = 12;
export const MAX_SEEDS_PER_CELL = 1_000;
export const MAX_COMPARISON_DAYS = 365;
/** Mirrors `MAX_PACK_SESSION_ITEMS` on the learner desk. */
export const SESSION_ITEM_LIMIT = 10;

export type SessionPlannerId = 'static-authored' | 'adaptive-v6';
export type SyntheticLearnerArchetypeId = 'error-prone' | 'hint-dependent' | 'returning-after-gap';

export interface SyntheticLearnerArchetype {
    id: SyntheticLearnerArchetypeId;
    label: string;
    /** What the archetype models, in one honest sentence. */
    description: string;
    /** Probability a brand-new family is answered correctly with no help. */
    firstTryAccuracy: number;
    /** Probability of opening a hint before answering. */
    hintRate: number;
    /** Accuracy multiplier once a hint is open. */
    hintBoost: number;
    /** Daily practice budget, in questions seen (including repair rounds), drawn uniformly inside this range. */
    itemsPerDay: [number, number];
    /** True on days (1-based) the learner does not sit down at all. */
    skipsDay: (day: number) => boolean;
}

export const SYNTHETIC_LEARNER_ARCHETYPES: readonly SyntheticLearnerArchetype[] = Object.freeze([
    {
        id: 'error-prone',
        label: 'Error-prone',
        description: 'Meets new material with roughly even odds, rarely asks for help, and often leaves a sitting early.',
        firstTryAccuracy: 0.5,
        hintRate: 0.15,
        hintBoost: 1.25,
        itemsPerDay: [4, 8],
        skipsDay: () => false
    },
    {
        id: 'hint-dependent',
        label: 'Hint-dependent',
        description: 'Often opens a hint before answering, so many answers are right but scaffolded rather than independent.',
        firstTryAccuracy: 0.62,
        hintRate: 0.5,
        hintBoost: 1.3,
        itemsPerDay: [6, 10],
        skipsDay: () => false
    },
    {
        id: 'returning-after-gap',
        label: 'Returning after a gap',
        description: 'Practises on days 1–2, is away for a week, and comes back on day 9 to memories that have faded.',
        firstTryAccuracy: 0.6,
        hintRate: 0.2,
        hintBoost: 1.25,
        itemsPerDay: [5, 9],
        skipsDay: (day) => day >= 3 && day <= 8
    }
]);

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Same half-life ladder as the planner (12h → 36h → 7d with consecutive independent successes). */
const HALF_LIFE_HOURS_LADDER = [12, 36, 168] as const;
/** A repair round after a miss is a re-exposure with the answer just coached, so it usually succeeds. */
const REPAIR_SUCCESS_PROBABILITY = 0.85;
/** Seconds of wall-clock the simulation puts between two answers of one sitting. */
const ANSWER_SPACING_MS = 45_000;
/** The scorer's "leave it alone for now" reason: answered independently within three quarters of a half-life. */
const NOT_YET_DUE_REASON = 'recent-consolidation';

export interface RatioMetric {
    numerator: number;
    denominator: number;
    /** `numerator / denominator`, or `null` when nothing was observed. */
    rate: number | null;
}

export interface AdaptiveCohortArmMetrics {
    plannerId: SessionPlannerId;
    /** Sittings that actually happened (skipped days excluded). */
    sittings: number;
    /** Planned practice items served (repair rounds are counted separately). */
    servedItems: number;
    repairRounds: number;
    servedCorrect: number;
    /** `servedCorrect / servedItems`, or `null` when nothing was served. */
    correctRate: number | null;
    /** Distinct practice families served at least once, summed over cells, out of every family in every cell. */
    distinctFamiliesServed: number;
    totalFamilies: number;
    /** Unresolved misses (last answer of a sitting wrong) that were served again at the learner's next sitting. */
    unresolvedMissRevisit: RatioMetric;
    /** Served items the adaptive scorer had marked not yet due right before they were served. */
    recentMasteryOverPractice: RatioMetric;
    /** Adjacent served items on returning sittings (day 2 onward) that target different learning objectives. */
    objectiveInterleaving: RatioMetric;
    /** Diagnostic: adjacent served items on returning sittings that use different interaction mechanics. */
    mechanicInterleaving: RatioMetric;
    /** Diagnostic: served items on returning sittings whose objective differs from both of the two items before it. */
    lagTwoObjectiveSpacing: RatioMetric;
    returningSittings: number;
    /** Served `delayed-probe` or `transfer` items. Always 0. */
    measurementItemsServed: number;
}

export interface AdaptiveCohortInvariants {
    /** Adaptive revisits unresolved misses at the next sitting strictly more often than the authored order. */
    adaptiveRevisitsUnresolvedMissesMore: boolean;
    /** Adaptive spends a strictly smaller share of its served items on families the scorer had marked not yet due. */
    adaptiveOverPractisesLess: boolean;
    /** Adaptive interleaves learning objectives on returning sittings strictly more than the authored order. */
    adaptiveInterleavesMoreOnReturningSittings: boolean;
    /** Neither arm ever serves a `delayed-probe` or `transfer` item. */
    zeroMeasurementPoolContamination: boolean;
    /** Every cell's day 1 is the author's order under both planners (first-visit narrative fidelity). */
    firstVisitNarrativeFidelity: boolean;
}

export interface AdaptiveCohortComparisonReport {
    format: typeof ADAPTIVE_COHORT_FORMAT;
    version: typeof ADAPTIVE_COHORT_VERSION;
    /** Always `true`: no field in this report describes a real learner. */
    synthetic: true;
    disclaimer: string;
    days: number;
    seedsPerCell: number;
    sessionItemLimit: number;
    cells: number;
    /** Totals over every cell, per planner. */
    static: AdaptiveCohortArmMetrics;
    adaptive: AdaptiveCohortArmMetrics;
    /** Totals per archetype, per planner. */
    byArchetype: Array<{ archetype: SyntheticLearnerArchetypeId; label: string; static: AdaptiveCohortArmMetrics; adaptive: AdaptiveCohortArmMetrics }>;
    invariants: AdaptiveCohortInvariants;
    /** True only when every invariant holds. The CLI exits non-zero when it is false. */
    passed: boolean;
    /** FNV-1a over every served item id, arm by arm, cell by cell. Two runs with the same options must match exactly. */
    servedSequenceHash: number;
}

export interface AdaptiveCohortComparisonOptions {
    /** Integer between 2 and `MAX_COMPARISON_DAYS` (a returning sitting needs a first one). Defaults to `DEFAULT_COMPARISON_DAYS`. */
    days?: number;
    /** Integer between 1 and `MAX_SEEDS_PER_CELL`. Defaults to `DEFAULT_SEEDS_PER_CELL`. */
    seedsPerCell?: number;
    /** Day 1 of the simulation. Defaults to a fixed instant so the report never depends on the wall clock. */
    now?: number;
}

// --- Deterministic randomness -----------------------------------------------------------------

/** A tiny 32-bit LCG: `seed` → repeatable uniform draws in [0, 1). */
function createRng(seed: number): () => number {
    let state = (seed >>> 0) || 0x9e3779b9;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x1_0000_0000;
    };
}

/** FNV-1a over a string, used both to seed cells and to fingerprint served sequences. */
function fnv1a(text: string, hash: number): number {
    let current = hash >>> 0;
    for (let index = 0; index < text.length; index += 1) {
        current ^= text.charCodeAt(index);
        current = Math.imul(current, 0x01000193) >>> 0;
    }
    return current >>> 0;
}

function assertOptions(days: number, seedsPerCell: number): void {
    if (!Number.isInteger(days) || days < 2 || days > MAX_COMPARISON_DAYS) {
        throw new Error(`Adaptive cohort comparison needs an integer day count between 2 and ${MAX_COMPARISON_DAYS}.`);
    }
    if (!Number.isInteger(seedsPerCell) || seedsPerCell < 1 || seedsPerCell > MAX_SEEDS_PER_CELL) {
        throw new Error(`Seeds per cell must be an integer between 1 and ${MAX_SEEDS_PER_CELL}.`);
    }
}

function round4(value: number): number {
    return Math.round(value * 10_000) / 10_000;
}

function ratio(numerator: number, denominator: number): RatioMetric {
    return { numerator, denominator, rate: denominator > 0 ? round4(numerator / denominator) : null };
}

function addRatio(into: RatioMetric, more: RatioMetric): RatioMetric {
    return ratio(into.numerator + more.numerator, into.denominator + more.denominator);
}

// --- Synthetic learner -----------------------------------------------------------------------

/** What the synthetic learner remembers about one family, kept in step with the events it produces. */
interface FamilyMemory {
    latestResult: 'correct' | 'wrong';
    consecutiveIndependentSuccesses: number;
    lastIndependentAt: number | null;
}

/** Probability the archetype answers a family correctly on its own right now. */
function probabilityCorrect(archetype: SyntheticLearnerArchetype, memory: FamilyMemory | undefined, now: number): number {
    const base = archetype.firstTryAccuracy;
    if (!memory) return base;
    if (memory.latestResult === 'wrong') return base * 0.8;
    if (memory.consecutiveIndependentSuccesses === 0 || memory.lastIndependentAt === null) return base * 0.85;
    const ladderIndex = Math.min(HALF_LIFE_HOURS_LADDER.length - 1, memory.consecutiveIndependentSuccesses - 1);
    const retention = Math.exp(-(now - memory.lastIndependentAt) / (HALF_LIFE_HOURS_LADDER[ladderIndex] * HOUR_MS));
    return base * (0.45 + 0.55 * retention);
}

// --- Metrics ---------------------------------------------------------------------------------

function emptyMetrics(plannerId: SessionPlannerId): AdaptiveCohortArmMetrics {
    return {
        plannerId,
        sittings: 0,
        servedItems: 0,
        repairRounds: 0,
        servedCorrect: 0,
        correctRate: null,
        distinctFamiliesServed: 0,
        totalFamilies: 0,
        unresolvedMissRevisit: ratio(0, 0),
        recentMasteryOverPractice: ratio(0, 0),
        objectiveInterleaving: ratio(0, 0),
        mechanicInterleaving: ratio(0, 0),
        lagTwoObjectiveSpacing: ratio(0, 0),
        returningSittings: 0,
        measurementItemsServed: 0
    };
}

function addMetrics(into: AdaptiveCohortArmMetrics, more: AdaptiveCohortArmMetrics): AdaptiveCohortArmMetrics {
    const servedItems = into.servedItems + more.servedItems;
    const servedCorrect = into.servedCorrect + more.servedCorrect;
    return {
        plannerId: into.plannerId,
        sittings: into.sittings + more.sittings,
        servedItems,
        repairRounds: into.repairRounds + more.repairRounds,
        servedCorrect,
        correctRate: servedItems > 0 ? round4(servedCorrect / servedItems) : null,
        distinctFamiliesServed: into.distinctFamiliesServed + more.distinctFamiliesServed,
        totalFamilies: into.totalFamilies + more.totalFamilies,
        unresolvedMissRevisit: addRatio(into.unresolvedMissRevisit, more.unresolvedMissRevisit),
        recentMasteryOverPractice: addRatio(into.recentMasteryOverPractice, more.recentMasteryOverPractice),
        objectiveInterleaving: addRatio(into.objectiveInterleaving, more.objectiveInterleaving),
        mechanicInterleaving: addRatio(into.mechanicInterleaving, more.mechanicInterleaving),
        lagTwoObjectiveSpacing: addRatio(into.lagTwoObjectiveSpacing, more.lagTwoObjectiveSpacing),
        returningSittings: into.returningSittings + more.returningSittings,
        measurementItemsServed: into.measurementItemsServed + more.measurementItemsServed
    };
}

// --- One arm of one cell ---------------------------------------------------------------------

interface ArmRun {
    metrics: AdaptiveCohortArmMetrics;
    dayOneItemIds: string[];
    /** FNV-1a digest of the served sequence, folded into the report-level hash. */
    sequenceDigest: number;
}

/** A sibling of the same family for the repair round (the app re-exposes the same construct in a fresh sentence). */
function repairSiblingFor(practice: readonly UnitPackItem[], missed: UnitPackItem): UnitPackItem {
    return practice.find((item) => item.itemFamilyId === missed.itemFamilyId && item.contextId !== missed.contextId) ?? missed;
}

/**
 * Walks one synthetic learner through `days` days of one chapter under one planner and returns its metrics.
 * The learner answers the planned items in order until the day's budget is spent; a miss opens a repair
 * round that costs one more question, exactly as a Storybook session does, so a miss on the last question
 * of a sitting stays unresolved until the next one.
 */
function simulateArm(input: {
    pack: ReviewedUnitPack;
    archetype: SyntheticLearnerArchetype;
    seed: number;
    days: number;
    now: number;
    plannerId: SessionPlannerId;
}): ArmRun {
    const { pack, archetype, days, plannerId } = input;
    const practice = pack.items.filter((item) => item.assessmentRole === 'practice');
    const rng = createRng(fnv1a(`${pack.packId}:${archetype.id}:${input.seed}:${plannerId}`, 0x811c9dc5));
    const events: LearningEvent[] = [];
    const memoryByFamily = new Map<string, FamilyMemory>();
    const metrics = emptyMetrics(plannerId);
    metrics.totalFamilies = new Set(practice.map((item) => item.itemFamilyId)).size;
    const familiesServed = new Set<string>();
    let sequenceDigest = 0x811c9dc5;
    let dayOneItemIds: string[] = [];
    /** Families whose last answer of the previous sitting was wrong, waiting for the next sitting. */
    let pendingUnresolvedMisses = new Set<string>();
    let answerCounter = 0;

    const record = (
        item: UnitPackItem,
        event: { timestamp: number; result: 'correct' | 'wrong'; hintUsed: boolean; assessmentRole: 'practice' | 'immediate-repair'; evidenceStrength: 'independent' | 'supported'; supportLevel: 1 | 2 }
    ) => {
        events.push({
            eventType: 'answer',
            source: 'battle',
            skillTag: item.skillTag,
            learningObjectiveId: item.learningObjectiveId,
            itemFamilyId: item.itemFamilyId,
            contextId: item.contextId,
            ...event
        });
        const previous = memoryByFamily.get(item.itemFamilyId);
        const isIndependent = event.result === 'correct' && !event.hintUsed && event.assessmentRole !== 'immediate-repair';
        memoryByFamily.set(item.itemFamilyId, {
            latestResult: event.result,
            consecutiveIndependentSuccesses: isIndependent
                ? (previous?.consecutiveIndependentSuccesses ?? 0) + 1
                : event.result === 'wrong' ? 0 : (previous?.consecutiveIndependentSuccesses ?? 0),
            lastIndependentAt: isIndependent ? event.timestamp : previous?.lastIndependentAt ?? null
        });
    };

    for (let day = 1; day <= days; day += 1) {
        if (archetype.skipsDay(day)) continue;
        const sittingAt = input.now + (day - 1) * DAY_MS + 3 * HOUR_MS;
        const [budgetMin, budgetMax] = archetype.itemsPerDay;
        const budget = budgetMin + Math.floor(rng() * (budgetMax - budgetMin + 1));

        const planned = plannerId === 'static-authored'
            ? selectSessionItems(practice, SESSION_ITEM_LIMIT)
            : selectAdaptiveSessionItems({ items: pack.items, limit: SESSION_ITEM_LIMIT, events, now: sittingAt }).items;
        if (day === 1) dayOneItemIds = planned.map((item) => item.id);

        const servedToday: UnitPackItem[] = [];
        const servedFamiliesToday = new Set<string>();
        let questionsSeen = 0;

        for (const item of planned) {
            if (questionsSeen >= budget) break;
            // The scorer's view an instant before the answer, on this arm's own history.
            const scored = scorePackFamilies(practice, events, sittingAt).get(item.itemFamilyId);
            const usesHint = rng() < archetype.hintRate;
            let probability = probabilityCorrect(archetype, memoryByFamily.get(item.itemFamilyId), sittingAt);
            if (usesHint) probability = Math.min(0.97, probability * archetype.hintBoost);
            const isCorrect = rng() < probability;

            questionsSeen += 1;
            metrics.servedItems += 1;
            servedToday.push(item);
            servedFamiliesToday.add(item.itemFamilyId);
            familiesServed.add(item.itemFamilyId);
            if (item.assessmentRole !== 'practice') metrics.measurementItemsServed += 1;
            if (scored?.reason === NOT_YET_DUE_REASON) metrics.recentMasteryOverPractice.numerator += 1;
            metrics.recentMasteryOverPractice.denominator += 1;
            if (isCorrect) metrics.servedCorrect += 1;
            sequenceDigest = fnv1a(`${item.id}|`, sequenceDigest);
            answerCounter += 1;

            record(item, {
                timestamp: sittingAt + answerCounter * ANSWER_SPACING_MS,
                result: isCorrect ? 'correct' : 'wrong',
                hintUsed: usesHint,
                assessmentRole: 'practice',
                evidenceStrength: isCorrect && !usesHint ? 'independent' : 'supported',
                supportLevel: usesHint ? 2 : 1
            });

            // A miss opens a repair round (a fresh sibling of the same construct) if the day's budget allows.
            if (!isCorrect && questionsSeen < budget) {
                const sibling = repairSiblingFor(practice, item);
                const repaired = rng() < REPAIR_SUCCESS_PROBABILITY;
                questionsSeen += 1;
                metrics.repairRounds += 1;
                sequenceDigest = fnv1a(`${sibling.id}#repair|`, sequenceDigest);
                answerCounter += 1;
                record(sibling, {
                    timestamp: sittingAt + answerCounter * ANSWER_SPACING_MS,
                    result: repaired ? 'correct' : 'wrong',
                    hintUsed: false,
                    assessmentRole: 'immediate-repair',
                    evidenceStrength: 'supported',
                    supportLevel: 2
                });
            }
        }

        // Interleaving over the served sequence (returning sittings only: day 1 is the author's order under both planners).
        if (day >= 2 && servedToday.length >= 2) {
            metrics.returningSittings += 1;
            const mechanicOf = (item: UnitPackItem) => item.interactionPayload?.kind ?? 'standard';
            for (let index = 1; index < servedToday.length; index += 1) {
                if (servedToday[index].learningObjectiveId !== servedToday[index - 1].learningObjectiveId) {
                    metrics.objectiveInterleaving.numerator += 1;
                }
                metrics.objectiveInterleaving.denominator += 1;
                if (mechanicOf(servedToday[index]) !== mechanicOf(servedToday[index - 1])) {
                    metrics.mechanicInterleaving.numerator += 1;
                }
                metrics.mechanicInterleaving.denominator += 1;
            }
            for (let index = 2; index < servedToday.length; index += 1) {
                const objective = servedToday[index].learningObjectiveId;
                if (objective !== servedToday[index - 1].learningObjectiveId && objective !== servedToday[index - 2].learningObjectiveId) {
                    metrics.lagTwoObjectiveSpacing.numerator += 1;
                }
                metrics.lagTwoObjectiveSpacing.denominator += 1;
            }
        }

        // Resolve last sitting's unresolved misses against what was served today, then collect today's.
        for (const family of pendingUnresolvedMisses) {
            metrics.unresolvedMissRevisit.denominator += 1;
            if (servedFamiliesToday.has(family)) metrics.unresolvedMissRevisit.numerator += 1;
        }
        pendingUnresolvedMisses = new Set<string>();
        for (const [family, memory] of memoryByFamily) {
            if (memory.latestResult === 'wrong') pendingUnresolvedMisses.add(family);
        }

        metrics.sittings += 1;
    }

    metrics.correctRate = metrics.servedItems > 0 ? round4(metrics.servedCorrect / metrics.servedItems) : null;
    metrics.distinctFamiliesServed = familiesServed.size;
    metrics.unresolvedMissRevisit = ratio(metrics.unresolvedMissRevisit.numerator, metrics.unresolvedMissRevisit.denominator);
    metrics.recentMasteryOverPractice = ratio(metrics.recentMasteryOverPractice.numerator, metrics.recentMasteryOverPractice.denominator);
    metrics.objectiveInterleaving = ratio(metrics.objectiveInterleaving.numerator, metrics.objectiveInterleaving.denominator);
    metrics.mechanicInterleaving = ratio(metrics.mechanicInterleaving.numerator, metrics.mechanicInterleaving.denominator);
    metrics.lagTwoObjectiveSpacing = ratio(metrics.lagTwoObjectiveSpacing.numerator, metrics.lagTwoObjectiveSpacing.denominator);

    return { metrics, dayOneItemIds, sequenceDigest };
}

// --- Report ----------------------------------------------------------------------------------

function strictlyGreater(a: number | null, b: number | null): boolean {
    return a !== null && b !== null && a > b;
}

function strictlyLess(a: number | null, b: number | null): boolean {
    return a !== null && b !== null && a < b;
}

/**
 * Runs the deterministic multi-day comparison across every built-in chapter, archetype, and seed.
 * The same options always yield the same report.
 */
export function runAdaptiveCohortComparison(options: AdaptiveCohortComparisonOptions = {}): AdaptiveCohortComparisonReport {
    const days = options.days ?? DEFAULT_COMPARISON_DAYS;
    const seedsPerCell = options.seedsPerCell ?? DEFAULT_SEEDS_PER_CELL;
    assertOptions(days, seedsPerCell);
    const now = typeof options.now === 'number' ? options.now : Date.UTC(2026, 11, 23, 12, 0, 0);

    let cellCount = 0;
    let staticTotals: AdaptiveCohortArmMetrics = emptyMetrics('static-authored');
    let adaptiveTotals: AdaptiveCohortArmMetrics = emptyMetrics('adaptive-v6');
    const byArchetype = new Map<SyntheticLearnerArchetypeId, { label: string; static: AdaptiveCohortArmMetrics; adaptive: AdaptiveCohortArmMetrics }>();
    let servedSequenceHash = 0x811c9dc5;
    let everyFirstVisitIdentical = true;

    for (const meta of STARTER_UNIT_PACKS) {
        for (const archetype of SYNTHETIC_LEARNER_ARCHETYPES) {
            for (let seed = 1; seed <= seedsPerCell; seed += 1) {
                const staticRun = simulateArm({ pack: meta.pack, archetype, seed, days, now, plannerId: 'static-authored' });
                const adaptiveRun = simulateArm({ pack: meta.pack, archetype, seed, days, now, plannerId: 'adaptive-v6' });
                if (staticRun.dayOneItemIds.join('|') !== adaptiveRun.dayOneItemIds.join('|')) everyFirstVisitIdentical = false;
                cellCount += 1;
                staticTotals = addMetrics(staticTotals, staticRun.metrics);
                adaptiveTotals = addMetrics(adaptiveTotals, adaptiveRun.metrics);
                const bucket = byArchetype.get(archetype.id) ?? { label: archetype.label, static: emptyMetrics('static-authored'), adaptive: emptyMetrics('adaptive-v6') };
                bucket.static = addMetrics(bucket.static, staticRun.metrics);
                bucket.adaptive = addMetrics(bucket.adaptive, adaptiveRun.metrics);
                byArchetype.set(archetype.id, bucket);
                servedSequenceHash = fnv1a(`${staticRun.sequenceDigest.toString(16)}:${adaptiveRun.sequenceDigest.toString(16)};`, servedSequenceHash);
            }
        }
    }

    const invariants: AdaptiveCohortInvariants = {
        adaptiveRevisitsUnresolvedMissesMore: strictlyGreater(adaptiveTotals.unresolvedMissRevisit.rate, staticTotals.unresolvedMissRevisit.rate),
        adaptiveOverPractisesLess: strictlyLess(adaptiveTotals.recentMasteryOverPractice.rate, staticTotals.recentMasteryOverPractice.rate),
        adaptiveInterleavesMoreOnReturningSittings: strictlyGreater(adaptiveTotals.objectiveInterleaving.rate, staticTotals.objectiveInterleaving.rate),
        zeroMeasurementPoolContamination: staticTotals.measurementItemsServed === 0 && adaptiveTotals.measurementItemsServed === 0,
        firstVisitNarrativeFidelity: everyFirstVisitIdentical
    };

    return {
        format: ADAPTIVE_COHORT_FORMAT,
        version: ADAPTIVE_COHORT_VERSION,
        synthetic: true,
        disclaimer: ADAPTIVE_COHORT_DISCLAIMER,
        days,
        seedsPerCell,
        sessionItemLimit: SESSION_ITEM_LIMIT,
        cells: cellCount,
        static: staticTotals,
        adaptive: adaptiveTotals,
        byArchetype: SYNTHETIC_LEARNER_ARCHETYPES.map((archetype) => {
            const bucket = byArchetype.get(archetype.id) ?? { label: archetype.label, static: emptyMetrics('static-authored'), adaptive: emptyMetrics('adaptive-v6') };
            return { archetype: archetype.id, label: archetype.label, static: bucket.static, adaptive: bucket.adaptive };
        }),
        invariants,
        passed: Object.values(invariants).every(Boolean),
        servedSequenceHash
    };
}

// --- Markdown -------------------------------------------------------------------------------

function percent(value: number | null): string {
    return value === null ? '—' : `${(value * 100).toFixed(1)}%`;
}

/** `73/96 (76.0%)` style cell. */
function ratioCell(metric: RatioMetric): string {
    return `${metric.numerator}/${metric.denominator} (${percent(metric.rate)})`;
}

function armCells(metrics: AdaptiveCohortArmMetrics): string {
    return [
        String(metrics.sittings),
        String(metrics.servedItems),
        percent(metrics.correctRate),
        `${metrics.distinctFamiliesServed}/${metrics.totalFamilies}`,
        ratioCell(metrics.unresolvedMissRevisit),
        ratioCell(metrics.recentMasteryOverPractice),
        ratioCell(metrics.objectiveInterleaving),
        ratioCell(metrics.mechanicInterleaving),
        ratioCell(metrics.lagTwoObjectiveSpacing),
        String(metrics.measurementItemsServed)
    ].join(' | ');
}

const TABLE_HEAD = [
    '| Planner | Sittings | Items served | Correct | Families reached | Unresolved miss revisited next sitting | Not-yet-due over-practice | Objective interleaving (returning) | Mechanic interleaving (returning) | Lag-2 objective spacing (returning) | Measurement items served |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'
];

/**
 * The `## Adaptive vs. Static Multi-Day Comparison` section for the `simulate:cohort` report. It opens and
 * closes with the synthetic disclaimer, and every row is framed as a planner-mechanics check, never as a
 * learning outcome.
 */
export function formatAdaptiveComparisonMarkdown(report: AdaptiveCohortComparisonReport): string {
    const lines: string[] = [];
    lines.push('## Adaptive vs. Static Multi-Day Comparison');
    lines.push('');
    lines.push(`> ${report.disclaimer}`);
    lines.push('');
    lines.push(`- Format: \`${report.format}\` v${report.version} · synthetic: \`${report.synthetic}\` · days: ${report.days} · seeds per cell: ${report.seedsPerCell} · cells: ${report.cells} (6 chapters × ${SYNTHETIC_LEARNER_ARCHETYPES.length} synthetic archetypes × ${report.seedsPerCell} seeds) · session limit: ${report.sessionItemLimit} practice items · daily budget: 4–10 questions seen, with a repair round after each miss`);
    lines.push('- Planners compared: **Static Authored Order** = the author\'s fixed order every day (pre-V6.4 behaviour); **Living Tome V6.4 Adaptive** = unseen → unresolved misses → scaffolded recovery → forgetting-curve cooldown, a ZPD warm-up opener, and objective interleaving.');
    lines.push('- Synthetic archetypes (never real students): **error-prone** (≈50% first-try accuracy, short sittings), **hint-dependent** (opens a hint half the time), **returning-after-gap** (away on days 3–8). Each answers from a seeded forgetting curve built on the same half-life ladder the planner uses, so this verifies the planner\'s mechanics, not anyone\'s learning.');
    lines.push('- Reading the columns: *unresolved miss revisited* counts families whose last answer of a sitting was wrong and were served again next sitting; *not-yet-due over-practice* counts items the adaptive scorer had marked `recent-consolidation` just before they were served; the interleaving and spacing columns cover returning sittings only.');
    lines.push('');
    lines.push(...TABLE_HEAD);
    lines.push(`| Static Authored Order | ${armCells(report.static)} |`);
    lines.push(`| Living Tome V6.4 Adaptive | ${armCells(report.adaptive)} |`);
    lines.push('');
    lines.push('### By synthetic archetype');
    lines.push('');
    lines.push(...TABLE_HEAD);
    report.byArchetype.forEach((row) => {
        lines.push(`| ${row.label} · Static Authored Order | ${armCells(row.static)} |`);
        lines.push(`| ${row.label} · Living Tome V6.4 Adaptive | ${armCells(row.adaptive)} |`);
    });
    lines.push('');
    lines.push('### Invariants (synthetic planner-mechanics check, not a learning-outcome claim)');
    lines.push('');
    lines.push(`- ${report.invariants.adaptiveRevisitsUnresolvedMissesMore ? '✓' : '✗'} adaptiveRevisitsUnresolvedMissesMore — ${percent(report.adaptive.unresolvedMissRevisit.rate)} vs ${percent(report.static.unresolvedMissRevisit.rate)} of unresolved misses served again at the next sitting`);
    lines.push(`- ${report.invariants.adaptiveOverPractisesLess ? '✓' : '✗'} adaptiveOverPractisesLess — ${percent(report.adaptive.recentMasteryOverPractice.rate)} vs ${percent(report.static.recentMasteryOverPractice.rate)} of served items the scorer had marked not yet due`);
    lines.push(`- ${report.invariants.adaptiveInterleavesMoreOnReturningSittings ? '✓' : '✗'} adaptiveInterleavesMoreOnReturningSittings — ${percent(report.adaptive.objectiveInterleaving.rate)} vs ${percent(report.static.objectiveInterleaving.rate)} of adjacent pairs target distinct objectives (the authored orders already alternate on almost every pair, so the planner\'s gain here is a guarantee kept, not a large margin)`);
    lines.push(`- ${report.invariants.zeroMeasurementPoolContamination ? '✓' : '✗'} zeroMeasurementPoolContamination — ${report.static.measurementItemsServed} (static) + ${report.adaptive.measurementItemsServed} (adaptive) delayed-probe / transfer items served`);
    lines.push(`- ${report.invariants.firstVisitNarrativeFidelity ? '✓' : '✗'} firstVisitNarrativeFidelity — day 1 is the author\'s order under both planners in every cell`);
    lines.push('');
    lines.push(`Adaptive vs. static comparison: **${report.passed ? 'PASS' : 'FAIL'}** · served-sequence hash \`${report.servedSequenceHash.toString(16).padStart(8, '0')}\` (deterministic) — ${report.disclaimer}`);
    return `${lines.join('\n')}\n`;
}
