import 'fake-indexeddb/auto';
if (typeof globalThis.structuredClone !== 'function') {
    globalThis.structuredClone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
}
import { db, switchActiveSeat, resetActiveSeatData } from '@/db/db';
import { DEFAULT_SEAT_ID, getActiveSeatId } from '@/lib/offline/seatProfiles';
import {
    SANDBOX_PERSONA_IDS,
    SANDBOX_PERSONAS,
    SANDBOX_SEAT_ID,
    SandboxSeatOccupiedError,
    applySandboxPersona,
    buildSandboxDataset,
    clearActiveSandboxState,
    exitSandboxToDefaultDesk,
    getActiveSandboxState,
    getSandboxSyntheticReceipts
} from './evaluatorSandbox';
import { deriveLongitudinalTrajectory } from './longitudinalTrajectory';
import { deriveStoryCodex } from './storyCodex';
import { buildMemoryEchoLaunch } from './retentionProbeResolver';
import { groupMistakesByGremlin, isPlaceholderOption } from './gremlinCasebook';
import { aggregateClassroomReceipts, validateClassroomReceipt } from './classroomReceipt';
import { buildAnonymousCohortExport } from './researchCohortExport';

const FIXED_NOW = Date.parse('2026-12-21T12:00:00.000Z');

describe('Evaluator Sandbox (Open Pedagogy V5 / S03)', () => {
    beforeEach(async () => {
        window.localStorage.clear();
        clearActiveSandboxState();
        await switchActiveSeat(DEFAULT_SEAT_ID);
        await resetActiveSeatData();
    });

    afterEach(async () => {
        clearActiveSandboxState();
        await switchActiveSeat(SANDBOX_SEAT_ID);
        await resetActiveSeatData();
        await switchActiveSeat(DEFAULT_SEAT_ID);
    });

    test('exports 3 bilingual personas with deterministic datasets at fixed clock', () => {
        expect(SANDBOX_PERSONAS).toHaveLength(3);
        expect(SANDBOX_PERSONA_IDS).toEqual(['day-1-fresh', 'day-8-gold-echo', 'classroom-12-cohort']);

        for (const id of SANDBOX_PERSONA_IDS) {
            const first = buildSandboxDataset(id, FIXED_NOW);
            const second = buildSandboxDataset(id, FIXED_NOW);
            expect(first).toEqual(second);
            expect(first.synthetic).toBe(true);
        }
    });

    test('day-1-fresh builds a clean zero-history synthetic desk', () => {
        const dataset = buildSandboxDataset('day-1-fresh', FIXED_NOW);
        expect(dataset.learningEvents).toHaveLength(0);
        expect(dataset.objectiveMastery).toHaveLength(0);
        expect(dataset.mistakes).toHaveLength(0);
        expect(dataset.classroomReceipts).toHaveLength(0);
        expect(dataset.playerProfile.totalXp).toBe(0);
        expect(dataset.playerProfile.globalLevel).toBe(1);
    });

    test('day-8-gold-echo satisfies all 4 real domain engines authentically', () => {
        const dataset = buildSandboxDataset('day-8-gold-echo', FIXED_NOW);
        const events = dataset.learningEvents.map((event, idx) => ({ ...event, id: idx + 1 }));

        // 1. 4-Week Longitudinal Trajectory: 4 readable weeks, rising independence, echoes + transfer + repairs
        const digest = deriveLongitudinalTrajectory(events, FIXED_NOW);
        expect(digest.activeWeeks).toBe(4);
        expect(digest.independenceTrend).toBe('rising');
        expect(digest.weeks.every((week) => week.independentShare !== null)).toBe(true);
        expect(digest.retentionStability.day1Correct).toBeGreaterThanOrEqual(2);
        expect(digest.retentionStability.day7Correct).toBeGreaterThanOrEqual(1);
        expect(digest.retentionStability.transferCorrect).toBeGreaterThanOrEqual(1);

        // 2. Story Codex: genuine Gold Seals earned through delayed & transfer evidence
        const codex = deriveStoryCodex({ events, mastery: dataset.objectiveMastery, now: FIXED_NOW });
        expect(codex.sealsByObjective.past_tense_basic).toBe('gold');
        expect(codex.sealsByObjective.preposition_place_time).toBe('gold');
        expect(codex.totalCatches).toBeGreaterThanOrEqual(2);

        // 3. Memory Echo Resolver: both a 24h (`day-1`) and 7d (`day-7`) echo due right now
        const echoLaunch = buildMemoryEchoLaunch(events, { now: FIXED_NOW });
        expect(echoLaunch).not.toBeNull();
        expect(echoLaunch!.monsters.length).toBeGreaterThanOrEqual(2);
        expect(echoLaunch!.stages).toEqual(expect.arrayContaining(['day-1', 'day-7']));

        // 4. Gremlin Casebook: 3 authentic traps grouped into real Gremlins with zero placeholder options
        const mistakes = dataset.mistakes.map((mistake, idx) => ({ ...mistake, id: idx + 1 }));
        const groups = groupMistakesByGremlin(mistakes);
        expect(groups.length).toBe(3);
        expect(groups.every((group) => group.gremlin !== null)).toBe(true);
        for (const mistake of mistakes) {
            expect(mistake.options?.length).toBe(4);
            expect(mistake.options?.some((option) => isPlaceholderOption(option))).toBe(false);
        }
    });

    test('classroom-12-cohort emits 12 strictly 8-key validated receipts that unlock synthetic-simulation IRB export', () => {
        const dataset = buildSandboxDataset('classroom-12-cohort', FIXED_NOW);
        expect(dataset.classroomReceipts).toHaveLength(12);

        for (const receipt of dataset.classroomReceipts) {
            const keys = Object.keys(receipt).sort();
            expect(keys).toEqual([
                'causeTagCounts',
                'dateBucket',
                'format',
                'hintUsedCount',
                'objectives',
                'packId',
                'totalAttempts',
                'version'
            ]);
            const checked = validateClassroomReceipt(receipt);
            expect(checked).toBeDefined();
        }

        const aggregate = aggregateClassroomReceipts(dataset.classroomReceipts);
        expect(aggregate.receiptCount).toBe(12);
        expect(aggregate.objectives.length).toBeGreaterThanOrEqual(5);
        expect(aggregate.topGremlins.length).toBeGreaterThan(0);

        const cohort = buildAnonymousCohortExport(dataset.classroomReceipts, {
            dataOrigin: 'synthetic-simulation'
        });
        expect(cohort.eligible).toBe(true);
        expect(cohort.rows.length).toBeGreaterThanOrEqual(5);
        expect(cohort.rows.every((row) => row.dataOrigin === 'synthetic-simulation')).toBe(true);
        expect(cohort.csv).toContain('synthetic-simulation');
        expect(cohort.csv).not.toContain('real-pilot-anonymous');
    });

    test('strictly isolates all personas on seat-turtle and NEVER modifies seat-default', async () => {
        // Seed a sentinel record on seat-default
        await switchActiveSeat(DEFAULT_SEAT_ID);
        await db.learningEvents.add({
            eventType: 'answer',
            questionHash: 'sentinel-default-desk-event',
            learningObjectiveId: 'past_tense_basic',
            evidenceStrength: 'independent',
            result: 'correct',
            source: 'battle',
            timestamp: FIXED_NOW - 1000
        });
        await db.mistakes.add({
            questionId: 4242,
            questionText: 'Sentinel default desk question',
            wrongAnswer: 'goed',
            correctAnswer: 'went',
            explanation: 'Sentinel explanation',
            timestamp: FIXED_NOW - 1000
        });

        // Cycle through every sandbox persona on seat-turtle
        const day8 = await applySandboxPersona('day-8-gold-echo', { now: FIXED_NOW });
        expect(day8.seatId).toBe(SANDBOX_SEAT_ID);
        expect(getActiveSeatId()).toBe(SANDBOX_SEAT_ID);
        expect(getActiveSandboxState()?.personaId).toBe('day-8-gold-echo');
        expect(await db.learningEvents.count()).toBe(day8.eventCount);
        expect(await db.mistakes.count()).toBe(3);

        const cohort = await applySandboxPersona('classroom-12-cohort', { now: FIXED_NOW });
        expect(cohort.receiptCount).toBe(12);
        expect(getSandboxSyntheticReceipts()).toHaveLength(12);

        const fresh = await applySandboxPersona('day-1-fresh', { now: FIXED_NOW });
        expect(fresh.eventCount).toBe(0);
        expect(getSandboxSyntheticReceipts()).toHaveLength(0);

        // Exit sandbox -> returns to Default Desk with every sentinel row 100% intact
        await exitSandboxToDefaultDesk({ clearSandboxSeat: true });
        expect(getActiveSeatId()).toBe(DEFAULT_SEAT_ID);
        expect(getActiveSandboxState()).toBeNull();
        expect(getSandboxSyntheticReceipts()).toHaveLength(0);

        const defaultEvents = await db.learningEvents.toArray();
        const defaultMistakes = await db.mistakes.toArray();
        expect(defaultEvents).toHaveLength(1);
        expect(defaultEvents[0].questionHash).toBe('sentinel-default-desk-event');
        expect(defaultMistakes).toHaveLength(1);
        expect(defaultMistakes[0].questionText).toBe('Sentinel default desk question');

        // Confirm seat-turtle itself was wiped clean on exit
        await switchActiveSeat(SANDBOX_SEAT_ID);
        expect(await db.learningEvents.count()).toBe(0);
        expect(await db.mistakes.count()).toBe(0);
    });

    test('Red-Team P0-2: refuses to silently wipe real non-sandbox learner data on seat-turtle unless explicitly confirmed', async () => {
        await switchActiveSeat(SANDBOX_SEAT_ID);
        await resetActiveSeatData();
        await db.learningEvents.add({
            timestamp: Date.now(),
            eventType: 'answer',
            source: 'battle',
            result: 'correct',
            skillTag: 'past_tense:regular',
            learningObjectiveId: 'past_tense_basic',
            questionHash: 'real-turtle-learner-record'
        });

        await switchActiveSeat(DEFAULT_SEAT_ID);

        await expect(applySandboxPersona('day-1-fresh')).rejects.toThrow(SandboxSeatOccupiedError);
        // Refusal restores the previous seat and preserves the real Turtle Seat record.
        expect(getActiveSeatId()).toBe(DEFAULT_SEAT_ID);
        await switchActiveSeat(SANDBOX_SEAT_ID);
        const preserved = await db.learningEvents.toArray();
        expect(preserved).toHaveLength(1);
        expect(preserved[0].questionHash).toBe('real-turtle-learner-record');

        // Explicit confirmation proceeds cleanly.
        const applied = await applySandboxPersona('day-1-fresh', { confirmReplaceRealTurtleSeat: true });
        expect(applied.seatId).toBe(SANDBOX_SEAT_ID);
        await exitSandboxToDefaultDesk({ clearSandboxSeat: true });
    });
});
