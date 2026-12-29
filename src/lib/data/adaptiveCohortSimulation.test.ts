import {
    ADAPTIVE_COHORT_DISCLAIMER,
    ADAPTIVE_COHORT_FORMAT,
    DEFAULT_COMPARISON_DAYS,
    DEFAULT_SEEDS_PER_CELL,
    SESSION_ITEM_LIMIT,
    SYNTHETIC_LEARNER_ARCHETYPES,
    formatAdaptiveComparisonMarkdown,
    runAdaptiveCohortComparison
} from './adaptiveCohortSimulation';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';

const PII_PATTERN = /@[a-z0-9.-]+\.[a-z]{2,}|\+?\d[\d\s-]{8,}\d/i;

describe('adaptiveCohortSimulation · Adaptive vs. Static Multi-Day Comparison (Living Tome V6 closure)', () => {
    const report = runAdaptiveCohortComparison();

    test('is a stamped SYNTHETIC SIMULATION with the honest research boundary in the report and in Markdown', () => {
        expect(report.format).toBe(ADAPTIVE_COHORT_FORMAT);
        expect(report.version).toBe(1);
        expect(report.synthetic).toBe(true);
        expect(report.disclaimer).toBe(ADAPTIVE_COHORT_DISCLAIMER);
        expect(report.disclaimer).toContain('SYNTHETIC SIMULATION ONLY');
        expect(report.disclaimer).toContain('does NOT represent real student learning outcomes');

        const markdown = formatAdaptiveComparisonMarkdown(report);
        expect(markdown).toContain('## Adaptive vs. Static Multi-Day Comparison');
        expect(markdown.indexOf(ADAPTIVE_COHORT_DISCLAIMER)).toBeLessThan(markdown.indexOf('| Planner |'));
        expect(markdown.trimEnd().endsWith(ADAPTIVE_COHORT_DISCLAIMER)).toBe(true);
        expect(markdown).toContain('synthetic: `true`');
        expect(markdown).toContain('not a learning-outcome claim');
        expect(markdown).toContain('verifies the planner\'s mechanics, not anyone\'s learning');
        expect(markdown).not.toMatch(PII_PATTERN);
    });

    test('covers every built-in chapter, all three synthetic archetypes, and the default seed count', () => {
        expect(report.days).toBe(DEFAULT_COMPARISON_DAYS);
        expect(report.seedsPerCell).toBe(DEFAULT_SEEDS_PER_CELL);
        expect(report.sessionItemLimit).toBe(SESSION_ITEM_LIMIT);
        expect(report.cells).toBe(STARTER_UNIT_PACKS.length * SYNTHETIC_LEARNER_ARCHETYPES.length * DEFAULT_SEEDS_PER_CELL);
        expect(report.byArchetype.map((row) => row.archetype)).toEqual(['error-prone', 'hint-dependent', 'returning-after-gap']);
        expect(SYNTHETIC_LEARNER_ARCHETYPES.map((archetype) => archetype.id)).toEqual(['error-prone', 'hint-dependent', 'returning-after-gap']);
    });

    test('every arm total is exactly the sum of its archetype buckets', () => {
        (['static', 'adaptive'] as const).forEach((arm) => {
            const total = report[arm];
            report.byArchetype.forEach((row) => {
                expect(row[arm].plannerId).toBe(total.plannerId);
            });
            const sum = (pick: (metrics: typeof total) => number) => report.byArchetype.reduce((running, row) => running + pick(row[arm]), 0);
            expect(sum((metrics) => metrics.sittings)).toBe(total.sittings);
            expect(sum((metrics) => metrics.servedItems)).toBe(total.servedItems);
            expect(sum((metrics) => metrics.repairRounds)).toBe(total.repairRounds);
            expect(sum((metrics) => metrics.unresolvedMissRevisit.numerator)).toBe(total.unresolvedMissRevisit.numerator);
            expect(sum((metrics) => metrics.unresolvedMissRevisit.denominator)).toBe(total.unresolvedMissRevisit.denominator);
            expect(sum((metrics) => metrics.recentMasteryOverPractice.numerator)).toBe(total.recentMasteryOverPractice.numerator);
            expect(sum((metrics) => metrics.objectiveInterleaving.denominator)).toBe(total.objectiveInterleaving.denominator);
            expect(sum((metrics) => metrics.measurementItemsServed)).toBe(total.measurementItemsServed);
        });
    });

    test('revisits unresolved misses at the next sitting strictly more often than the authored order, overall and for every archetype', () => {
        expect(report.invariants.adaptiveRevisitsUnresolvedMissesMore).toBe(true);
        expect(report.adaptive.unresolvedMissRevisit.rate!).toBeGreaterThan(report.static.unresolvedMissRevisit.rate!);
        // The gap is wide, not marginal: the authored order re-serves a family only when the next day's budget reaches it.
        expect(report.adaptive.unresolvedMissRevisit.rate! - report.static.unresolvedMissRevisit.rate!).toBeGreaterThan(0.2);
        expect(report.adaptive.unresolvedMissRevisit.denominator).toBeGreaterThan(1_000);
        report.byArchetype.forEach((row) => {
            expect(row.adaptive.unresolvedMissRevisit.rate!).toBeGreaterThan(row.static.unresolvedMissRevisit.rate!);
        });
    });

    test('keeps recently mastered items at rest: far fewer served items were ones the scorer had marked not yet due', () => {
        expect(report.invariants.adaptiveOverPractisesLess).toBe(true);
        expect(report.adaptive.recentMasteryOverPractice.rate!).toBeLessThan(report.static.recentMasteryOverPractice.rate!);
        expect(report.adaptive.recentMasteryOverPractice.rate!).toBeLessThan(0.01);
        expect(report.static.recentMasteryOverPractice.rate!).toBeGreaterThan(0.02);
        report.byArchetype.forEach((row) => {
            expect(row.adaptive.recentMasteryOverPractice.rate!).toBeLessThan(row.static.recentMasteryOverPractice.rate!);
        });
    });

    test('interleaves learning objectives on returning sittings at least as well as the authored order on every adjacent pair', () => {
        expect(report.invariants.adaptiveInterleavesMoreOnReturningSittings).toBe(true);
        expect(report.adaptive.objectiveInterleaving.rate).toBe(1);
        expect(report.static.objectiveInterleaving.rate!).toBeLessThan(1);
        expect(report.static.objectiveInterleaving.rate!).toBeGreaterThan(0.99);
        // Honest framing: the planner keeps a near-perfect guarantee rather than opening a wide margin, and the
        // report says so in as many words.
        expect(formatAdaptiveComparisonMarkdown(report)).toContain('a guarantee kept, not a large margin');
    });

    test('reports its diagnostics honestly, including the one where the adaptive order is weaker', () => {
        // Lag-2 spacing (an objective returning within three items) is not optimised by the greedy planner and reads
        // lower than the authored round-robin. It is reported as a diagnostic and deliberately NOT asserted.
        expect(report.adaptive.lagTwoObjectiveSpacing.rate!).toBeLessThan(report.static.lagTwoObjectiveSpacing.rate!);
        expect(report.adaptive.mechanicInterleaving.rate!).toBeGreaterThan(0.99);
        expect((report.invariants as Record<string, unknown>).lagTwoObjectiveSpacing).toBeUndefined();
    });

    test('never serves a delayed-probe or transfer item under either planner', () => {
        expect(report.invariants.zeroMeasurementPoolContamination).toBe(true);
        expect(report.static.measurementItemsServed).toBe(0);
        expect(report.adaptive.measurementItemsServed).toBe(0);
        expect(STARTER_UNIT_PACKS.some((meta) => meta.pack.items.some((item) => item.assessmentRole !== 'practice'))).toBe(true);
    });

    test('keeps first-visit narrative fidelity: day 1 is the author\'s order under both planners in every cell', () => {
        expect(report.invariants.firstVisitNarrativeFidelity).toBe(true);
    });

    test('the adaptive planner reaches every practice family of every chapter; the authored order never reaches the later ones in short sittings', () => {
        expect(report.adaptive.distinctFamiliesServed).toBe(report.adaptive.totalFamilies);
        expect(report.static.distinctFamiliesServed).toBeLessThan(report.static.totalFamilies);
        expect(report.static.distinctFamiliesServed / report.static.totalFamilies).toBeLessThan(0.75);
    });

    test('is deterministic: the same options produce a byte-identical report, and a different seed count a different sequence', () => {
        const again = runAdaptiveCohortComparison();
        expect(JSON.stringify(again)).toBe(JSON.stringify(report));
        expect(again.servedSequenceHash).toBe(report.servedSequenceHash);
        const fewerSeeds = runAdaptiveCohortComparison({ seedsPerCell: 3 });
        expect(fewerSeeds.cells).toBe(STARTER_UNIT_PACKS.length * SYNTHETIC_LEARNER_ARCHETYPES.length * 3);
        expect(fewerSeeds.servedSequenceHash).not.toBe(report.servedSequenceHash);
        expect(fewerSeeds.passed).toBe(true);
    });

    test('rejects options that could not produce a returning sitting or a valid cell', () => {
        expect(() => runAdaptiveCohortComparison({ days: 1 })).toThrow(/between 2 and 365/);
        expect(() => runAdaptiveCohortComparison({ days: 366 })).toThrow(/between 2 and 365/);
        expect(() => runAdaptiveCohortComparison({ days: 7.5 })).toThrow(/between 2 and 365/);
        expect(() => runAdaptiveCohortComparison({ seedsPerCell: 0 })).toThrow(/between 1 and 1000/);
        expect(() => runAdaptiveCohortComparison({ seedsPerCell: 1_001 })).toThrow(/between 1 and 1000/);
        expect(runAdaptiveCohortComparison({ days: 2, seedsPerCell: 1 }).cells).toBe(STARTER_UNIT_PACKS.length * SYNTHETIC_LEARNER_ARCHETYPES.length);
    });

    test('passes every invariant, so the CLI gate stays green', () => {
        expect(report.invariants).toEqual({
            adaptiveRevisitsUnresolvedMissesMore: true,
            adaptiveOverPractisesLess: true,
            adaptiveInterleavesMoreOnReturningSittings: true,
            zeroMeasurementPoolContamination: true,
            firstVisitNarrativeFidelity: true
        });
        expect(report.passed).toBe(true);
        const markdown = formatAdaptiveComparisonMarkdown(report);
        Object.keys(report.invariants).forEach((key) => expect(markdown).toContain(`✓ ${key}`));
        expect(markdown).toContain('Adaptive vs. static comparison: **PASS**');
    });
});
