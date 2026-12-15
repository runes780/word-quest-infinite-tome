import type { LearningEvent } from '@/db/db';
import { hashQuestion } from '@/db/db';
import type { Monster } from '@/store/gameStore';
import { GRAMMAR_FORM_OBJECTIVE_IDS, questionStemLeaksAnswer } from './controlledContentPack';
import { lookupDistractorFeedback } from './distractorFeedback';
import {
    DAILY_WARMUP_MAX_PROBES,
    DAILY_WARMUP_QUESTION_COUNT,
    buildDailyWarmupAnswerEvent,
    buildDailyWarmupEvidence,
    buildDailyWarmupMasteryUpdate,
    buildDailyWarmupQueue,
    dailyWarmupDateKey,
    dailyWarmupGremlin,
    isMemoryEchoItem,
    summarizeDailyWarmupAnswers,
    type DailyWarmupAnswerParams
} from './dailyWarmup';
import { LEARNING_EVIDENCE_CONTRACT_VERSION } from './learningEvidenceContract';
import { OBJECTIVE_CATALOG_VERSION, type LearningObjectiveId } from './learningObjectives';
import { buildMemoryEchoLaunch } from './retentionProbeResolver';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import { buildReviewedUnitPack, unitPackToMonsters, type ReviewedUnitPack } from './unitPack';

/**
 * Daily Warm-Up & Memory Quest · Pedagogy V3 / Q04 (domain layer).
 *
 * Every fixture is synthetic and public-safe. The suite pins the deterministic daily rotation,
 * Memory Echo priority (zero-support, reviewed, distinct), the "never promote" guarantees, the
 * evidence-honesty rule for `buildDailyWarmupAnswerEvent`, and the summary math.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const T0 = Date.parse('2026-07-01T08:00:00Z');
/** Two days later: every day-1 probe is due, no day-7 probe yet. */
const NOW = T0 + 2 * DAY_MS;
/** Eight days later: day-1 and day-7 probes of the same family are both due. */
const NOW_WEEK = T0 + 8 * DAY_MS;
const DATE_KEY = '2026-07-03';

const WATERS = 'family_present_routine_waters';
const VISITED = 'family_past_regular_visited';
const REVIEWED = new Set(['system-reviewed', 'educator-approved', 'educator-edited']);

const STARTER_MONSTERS: Monster[] = STARTER_UNIT_PACKS.flatMap((meta) => unitPackToMonsters(meta.pack));

function starterItem(familyId: string, role: 'practice' | 'delayed-probe'): Monster {
    const found = STARTER_MONSTERS.find((monster) => monster.itemFamilyId === familyId && monster.assessmentRole === role);
    if (!found) throw new Error(`fixture missing: ${familyId} ${role}`);
    return found;
}

/** A reviewed, independent, correct practice answer: the only kind of event that schedules a probe. */
function baseline(monster: Monster, overrides: Partial<LearningEvent> = {}): LearningEvent {
    return {
        eventType: 'answer',
        source: 'battle',
        timestamp: T0,
        result: 'correct',
        learningObjectiveId: monster.learningObjectiveId,
        itemFamilyId: monster.itemFamilyId,
        equivalenceGroup: monster.equivalenceGroup || `equiv_${monster.itemFamilyId}`,
        contextId: monster.contextId,
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed',
        evidenceStrength: 'independent',
        supportLevel: 1,
        ...overrides
    };
}

const WATERS_PRACTICE = starterItem(WATERS, 'practice');
const VISITED_PRACTICE = starterItem(VISITED, 'practice');
const WATERS_BASELINE = baseline(WATERS_PRACTICE);
const VISITED_BASELINE = baseline(VISITED_PRACTICE);

function ids(queue: { items: Monster[] }): number[] {
    return queue.items.map((item) => item.id);
}

function expectDistinct(queue: { items: Monster[] }): void {
    const families = queue.items.map((item) => item.itemFamilyId);
    const contexts = queue.items.map((item) => item.contextId);
    expect(new Set(families).size).toBe(families.length);
    expect(new Set(contexts).size).toBe(contexts.length);
    expect(new Set(ids(queue)).size).toBe(queue.items.length);
}

function answerParams(item: Monster, overrides: Partial<DailyWarmupAnswerParams> = {}): DailyWarmupAnswerParams {
    return {
        isCorrect: true,
        selectedAnswer: item.options[item.correct_index],
        hintUsed: false,
        responseTimeMs: 4200,
        ...overrides
    };
}

function wrongOption(item: Monster): string {
    const option = item.options.find((_, index) => index !== item.correct_index);
    if (!option) throw new Error('fixture item has no wrong option');
    return option;
}

/** A synthetic, non-leaking pack item. Practice unless `extra` says otherwise. */
function packItem(id: string, learningObjectiveId: LearningObjectiveId, extra: Record<string, unknown> = {}) {
    return {
        id,
        type: 'grammar',
        question: `Synthetic ${id}: Yesterday, Kai ___ (visit) the harbor. Choose the correct verb form.`,
        options: ['visited', 'visits', 'visit', 'visiting'],
        correctAnswer: 'visited',
        explanation: 'Yesterday signals the past, so visited is correct.',
        hint: 'Find the past-time word first.',
        skillTag: `${learningObjectiveId}:warmup`,
        difficulty: 'medium',
        questionMode: 'choice',
        learningObjectiveId,
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Kai visited the harbor.',
        itemFamilyId: `family_warmup_${id}`,
        contextId: `warmup_${id}_context_1`,
        ...extra
    };
}

describe('dailyWarmupDateKey', () => {
    test('is a YYYY-MM-DD key using the same derivation as the legacy localStorage date', () => {
        expect(dailyWarmupDateKey(NOW)).toBe(DATE_KEY);
        expect(dailyWarmupDateKey(NOW)).toBe(new Date(NOW).toISOString().split('T')[0]);
    });
});

describe('buildDailyWarmupQueue', () => {
    test('defaults to six reviewed practice items with distinct families, contexts and monsters when nothing is due', () => {
        expect(DAILY_WARMUP_QUESTION_COUNT).toBe(6);
        expect(DAILY_WARMUP_MAX_PROBES).toBe(2);

        const queue = buildDailyWarmupQueue([], { now: NOW, activePack: null });

        expect(queue.dateKey).toBe(DATE_KEY);
        expect(queue.items).toHaveLength(DAILY_WARMUP_QUESTION_COUNT);
        expect(queue.memoryEchoCount).toBe(0);
        expect(queue.practiceCount).toBe(DAILY_WARMUP_QUESTION_COUNT);
        expect(queue.items.every((item) => item.assessmentRole === 'practice')).toBe(true);
        expect(queue.items.every((item) => REVIEWED.has(item.reviewerStatus ?? ''))).toBe(true);
        expect(queue.items.every(isMemoryEchoItem)).toBe(false);
        expectDistinct(queue);
        // Diverse skills: a warm-up never drills one objective six times when the pool has more.
        expect(queue.objectiveIds.length).toBeGreaterThan(2);
        expect(new Set(queue.objectiveIds).size).toBe(queue.objectiveIds.length);
    });

    test('is deterministic: the same dateKey rebuilds the identical queue, whatever the clock says', () => {
        const first = buildDailyWarmupQueue([], { now: NOW, activePack: null });
        const again = buildDailyWarmupQueue([], { now: NOW, activePack: null });
        const byKey = buildDailyWarmupQueue([], { dateKey: DATE_KEY, now: NOW + 13 * 60 * 1000, activePack: null });

        expect(ids(again)).toEqual(ids(first));
        expect(ids(byKey)).toEqual(ids(first));
        expect(JSON.stringify(byKey)).toEqual(JSON.stringify(first));
    });

    test('rotates cleanly across dates while every queue keeps its invariants', () => {
        const queues = Array.from({ length: 14 }, (_, day) => buildDailyWarmupQueue([], { now: NOW + day * DAY_MS, activePack: null }));

        expect(new Set(queues.map((queue) => queue.dateKey)).size).toBe(14);
        // Different days serve different items in a different order...
        expect(new Set(queues.map((queue) => ids(queue).join(','))).size).toBeGreaterThan(5);
        expect(new Set(queues.map((queue) => queue.items[0].id)).size).toBeGreaterThan(3);
        // ...and every one of them is still a valid calm warm-up.
        queues.forEach((queue) => {
            expect(queue.items).toHaveLength(DAILY_WARMUP_QUESTION_COUNT);
            expect(queue.memoryEchoCount).toBe(0);
            expect(queue.items.every((item) => item.assessmentRole === 'practice' && REVIEWED.has(item.reviewerStatus ?? ''))).toBe(true);
            expectDistinct(queue);
        });
    });

    test('puts due day-1 Memory Echoes first (up to maxProbes, zero-support, reviewed), then fills with distinct practice items', () => {
        const events = [WATERS_BASELINE, VISITED_BASELINE];

        const queue = buildDailyWarmupQueue(events, { now: NOW, activePack: null });

        expect(queue.memoryEchoCount).toBe(DAILY_WARMUP_MAX_PROBES);
        expect(queue.practiceCount).toBe(DAILY_WARMUP_QUESTION_COUNT - DAILY_WARMUP_MAX_PROBES);
        const probes = queue.items.slice(0, queue.memoryEchoCount);
        expect(probes.map((probe) => probe.itemFamilyId).sort()).toEqual([VISITED, WATERS].sort());
        probes.forEach((probe) => {
            expect(probe.assessmentRole).toBe('delayed-probe');
            expect(probe.probeStage).toBe('day-1');
            expect(probe.supportLevel).toBe(0);
            expect(probe.attemptKind).toBe('review');
            expect(REVIEWED.has(probe.reviewerStatus ?? '')).toBe(true);
            expect(isMemoryEchoItem(probe)).toBe(true);
        });
        // The probes are exactly what the Memory Echo resolver would launch on its own.
        const launch = buildMemoryEchoLaunch(events, { now: NOW, limit: DAILY_WARMUP_MAX_PROBES, activePack: null });
        expect(probes.map((probe) => probe.id)).toEqual(launch.monsters.map((monster) => monster.id));

        const practice = queue.items.slice(queue.memoryEchoCount);
        practice.forEach((item) => {
            expect(item.assessmentRole).toBe('practice');
            expect(isMemoryEchoItem(item)).toBe(false);
            expect(REVIEWED.has(item.reviewerStatus ?? '')).toBe(true);
        });
        expectDistinct(queue);
        // A Memory Echo pushes its own objective to the back of the practice round-robin so the
        // practice slots widen the day's coverage first.
        const practiceObjectives = practice.map((item) => item.learningObjectiveId);
        expect(practiceObjectives.slice(0, 4).some((objectiveId) => objectiveId !== 'present_simple' && objectiveId !== 'past_tense_basic')).toBe(true);
    });

    test('never repeats a family when both stages of the same family are due', () => {
        const events = [WATERS_BASELINE];
        const launch = buildMemoryEchoLaunch(events, { now: NOW_WEEK, limit: DAILY_WARMUP_MAX_PROBES, activePack: null });
        expect(launch.monsters.map((monster) => monster.probeStage)).toEqual(['day-1', 'day-7']);

        const queue = buildDailyWarmupQueue(events, { now: NOW_WEEK, activePack: null });

        expect(queue.memoryEchoCount).toBe(1);
        expect(queue.practiceCount).toBe(DAILY_WARMUP_QUESTION_COUNT - 1);
        expect(queue.items[0].probeStage).toBe('day-1');
        expectDistinct(queue);
    });

    test('honours maxProbes and count', () => {
        const events = [WATERS_BASELINE, VISITED_BASELINE];

        expect(buildDailyWarmupQueue(events, { now: NOW, maxProbes: 1, activePack: null }).memoryEchoCount).toBe(1);
        expect(buildDailyWarmupQueue(events, { now: NOW, maxProbes: 0, activePack: null }).memoryEchoCount).toBe(0);
        const three = buildDailyWarmupQueue(events, { now: NOW, count: 3, activePack: null });
        expect(three.items).toHaveLength(3);
        expect(three.memoryEchoCount).toBe(2);
        expect(three.practiceCount).toBe(1);
        expect(buildDailyWarmupQueue(events, { now: NOW, count: 0, activePack: null }).items).toHaveLength(0);
        expect(buildDailyWarmupQueue(events, { now: NOW, count: 1, activePack: null }).memoryEchoCount).toBe(1);
    });

    test('never serves unreviewed or probe items as practice, and draws on the active pack', () => {
        const objectives: LearningObjectiveId[] = ['present_simple', 'past_tense_basic', 'vocab_context_meaning', 'pronoun_reference', 'preposition_place_time', 'reading_detail'];
        // Pack item ids must match `ID_REGEX` (lowercase alphanumerics and hyphens only).
        const reviewedPracticeIds = objectives.map((objectiveId) => `active-${objectiveId.replace(/_/g, '-')}`);
        const activePack: ReviewedUnitPack = buildReviewedUnitPack({
            packId: 'warmup-active-pack',
            title: 'Warm-Up Active Pack',
            reviewerStatus: 'system-reviewed',
            createdAt: '2026-07-01T00:00:00.000Z',
            items: [
                ...objectives.map((objectiveId, index) => packItem(reviewedPracticeIds[index], objectiveId)),
                packItem('active-unreviewed', 'reading_inference', { reviewerStatus: 'unreviewed' }),
                packItem('active-probe', 'reading_inference', { assessmentRole: 'delayed-probe', probeStage: 'day-1', supportLevel: 0, contextId: 'warmup_active_probe_context_2' })
            ]
        });
        expect(activePack.items).toHaveLength(8);

        const queue = buildDailyWarmupQueue([], { now: NOW, activePack, starterPacks: [] });

        expect(queue.items).toHaveLength(DAILY_WARMUP_QUESTION_COUNT);
        const servedIds = queue.items.map((item) => (item as { packItemId?: string }).packItemId);
        expect(servedIds.sort()).toEqual([...reviewedPracticeIds].sort());
        expect(servedIds).not.toContain('active-unreviewed');
        expect(servedIds).not.toContain('active-probe');
        expect(queue.items.every((item) => item.assessmentRole === 'practice' && REVIEWED.has(item.reviewerStatus ?? ''))).toBe(true);
    });

    test('serves nothing from a pack whose practice items are unreviewed', () => {
        const unreviewedPack: ReviewedUnitPack = buildReviewedUnitPack({
            packId: 'warmup-unreviewed-pack',
            title: 'Unreviewed Pack',
            reviewerStatus: 'unreviewed',
            createdAt: '2026-07-01T00:00:00.000Z',
            items: [packItem('u1', 'present_simple'), packItem('u2', 'past_tense_basic'), packItem('u3', 'reading_detail')]
        });

        const queue = buildDailyWarmupQueue([], { now: NOW, activePack: unreviewedPack, starterPacks: [] });

        expect(queue.items).toHaveLength(0);
        expect(queue.practiceCount).toBe(0);
    });

    test('never serves an answer-leaking stem or a Memory Echo in its original learning context', () => {
        for (let day = 0; day < 10; day += 1) {
            const queue = buildDailyWarmupQueue([WATERS_BASELINE], { now: NOW + day * DAY_MS, activePack: null });
            queue.items.forEach((item) => {
                if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId as LearningObjectiveId)) {
                    expect(questionStemLeaksAnswer(item.question, item.options[item.correct_index])).toBe(false);
                }
            });
            const probe = queue.items[0];
            expect(probe.contextId).not.toBe(WATERS_PRACTICE.contextId);
            // The original practice item of the echoed family never rides along beside its probe.
            expect(queue.items.some((item) => item.contextId === WATERS_PRACTICE.contextId)).toBe(false);
        }
    });

    test('tolerates a non-array event list without throwing', () => {
        const queue = buildDailyWarmupQueue(undefined as unknown as LearningEvent[], { now: NOW, activePack: null });
        expect(queue.items).toHaveLength(DAILY_WARMUP_QUESTION_COUNT);
    });
});

describe('buildDailyWarmupAnswerEvent', () => {
    const events = [WATERS_BASELINE];
    const queue = buildDailyWarmupQueue(events, { now: NOW, activePack: null });
    const probe = queue.items[0];
    const practice = queue.items[queue.items.length - 1];

    test('an unhinted Memory Echo is delayed-independent with the full evidence identity', () => {
        expect(isMemoryEchoItem(probe)).toBe(true);
        const event = buildDailyWarmupAnswerEvent(probe, answerParams(probe));

        expect(event).toEqual(expect.objectContaining({
            eventType: 'answer',
            source: 'daily',
            result: 'correct',
            hintUsed: false,
            latencyMs: 4200,
            mode: 'choice',
            evidenceStrength: 'delayed-independent',
            assessmentRole: 'delayed-probe',
            probeStage: 'day-1',
            supportLevel: 0,
            attemptKind: 'review',
            learningObjectiveId: 'present_simple',
            itemFamilyId: WATERS,
            contextId: probe.contextId,
            reviewerStatus: 'system-reviewed',
            transferDistance: 'same-context',
            evidenceContractVersion: LEARNING_EVIDENCE_CONTRACT_VERSION,
            objectiveCatalogVersion: OBJECTIVE_CATALOG_VERSION,
            objectiveClassificationStatus: 'canonical',
            questionId: probe.id,
            questionHash: hashQuestion(probe.question),
            skillTag: probe.skillTag
        }));
        expect(typeof event.equivalenceGroup).toBe('string');
        expect(event.equivalenceGroup?.length).toBeGreaterThan(0);
        // The repo adds `id` and `timestamp` on save; the payload carries neither.
        expect(event.id).toBeUndefined();
        expect(event.timestamp).toBeUndefined();
        // Nothing the schema does not define ever rides along.
        expect(Object.keys(event).sort()).toEqual([
            'assessmentRole', 'attemptKind', 'causeTag', 'contextId', 'equivalenceGroup', 'eventType', 'evidenceContractVersion',
            'evidenceStrength', 'hintUsed', 'itemFamilyId', 'latencyMs', 'learningObjectiveId', 'learningTask',
            'mode', 'objectiveCatalogVersion', 'objectiveClassificationStatus', 'objectiveConfidence', 'probeScheduledFor',
            'probeStage', 'questionHash', 'questionId', 'result', 'reviewerStatus', 'skillTag', 'source', 'sourceContextSpan',
            'supportLevel', 'transferDistance'
        ]);
    });

    test('an unhinted practice answer is independent; a hinted one is supported', () => {
        expect(isMemoryEchoItem(practice)).toBe(false);
        expect(practice.assessmentRole).toBe('practice');

        const independent = buildDailyWarmupAnswerEvent(practice, answerParams(practice, { hintUsed: false }));
        const supported = buildDailyWarmupAnswerEvent(practice, answerParams(practice, { hintUsed: true }));

        expect(independent.evidenceStrength).toBe('independent');
        expect(independent.hintUsed).toBe(false);
        expect(supported.evidenceStrength).toBe('supported');
        expect(supported.hintUsed).toBe(true);
        expect(independent.assessmentRole).toBe('practice');
        expect(supported.probeStage).toBeUndefined();
    });

    test('never inflates evidence: a hinted Memory Echo is only supported', () => {
        const event = buildDailyWarmupAnswerEvent(probe, answerParams(probe, { hintUsed: true }));

        expect(event.evidenceStrength).toBe('supported');
        expect(event.assessmentRole).toBe('delayed-probe');
    });

    test('an unreviewed probe or an unknown objective is no-credit and never reaches the mastery ledger', () => {
        const unreviewedProbe: Monster = { ...probe, reviewerStatus: 'unreviewed' };
        const rejected: Monster = { ...probe, reviewerStatus: 'rejected' };
        const unknownObjective: Monster = { ...practice, learningObjectiveId: 'not_an_objective' };

        expect(buildDailyWarmupAnswerEvent(unreviewedProbe, answerParams(unreviewedProbe)).evidenceStrength).toBe('no-credit');
        expect(buildDailyWarmupMasteryUpdate(unreviewedProbe, answerParams(unreviewedProbe))?.evidenceStrength).toBe('no-credit');
        expect(buildDailyWarmupAnswerEvent(rejected, answerParams(rejected)).evidenceStrength).toBe('no-credit');
        expect(buildDailyWarmupAnswerEvent(unknownObjective, answerParams(unknownObjective)).evidenceStrength).toBe('no-credit');
    });

    test('a wrong answer is recorded honestly with the same strength rule', () => {
        const event = buildDailyWarmupAnswerEvent(practice, {
            isCorrect: false,
            selectedAnswer: wrongOption(practice),
            hintUsed: false,
            responseTimeMs: 9000
        });

        expect(event.result).toBe('wrong');
        expect(event.evidenceStrength).toBe('independent');
        expect(event.latencyMs).toBe(9000);
    });

    test('normalises the response time into a non-negative integer latency', () => {
        expect(buildDailyWarmupAnswerEvent(practice, answerParams(practice, { responseTimeMs: -5 })).latencyMs).toBe(0);
        expect(buildDailyWarmupAnswerEvent(practice, answerParams(practice, { responseTimeMs: 1234.6 })).latencyMs).toBe(1235);
        expect(buildDailyWarmupAnswerEvent(practice, answerParams(practice, { responseTimeMs: Number.NaN })).latencyMs).toBe(0);
    });

    test('a practice-only task contract still logs the event but skips objective mastery', () => {
        if (!practice.learningTask) throw new Error('fixture item has no task contract');
        const practiceOnly: Monster = { ...practice, learningTask: { ...practice.learningTask, measurementEligibility: 'practice-only' } };

        expect(buildDailyWarmupAnswerEvent(practiceOnly, answerParams(practiceOnly)).evidenceStrength).toBe('supported');
        expect(buildDailyWarmupMasteryUpdate(practiceOnly, answerParams(practiceOnly))).toBeNull();
    });

    test('the mastery update mirrors the event so the Gold Seal ledger sees the same evidence', () => {
        const evidence = buildDailyWarmupEvidence(probe, answerParams(probe));

        expect(evidence.evidenceStrength).toBe('delayed-independent');
        expect(evidence.mastery).toEqual(expect.objectContaining({
            objectiveId: 'present_simple',
            result: 'correct',
            mode: 'choice',
            hintUsed: false,
            latencyMs: 4200,
            evidenceStrength: 'delayed-independent',
            assessmentRole: 'delayed-probe',
            reviewerStatus: 'system-reviewed',
            objectiveClassificationStatus: 'canonical'
        }));
        expect(buildDailyWarmupMasteryUpdate(practice, answerParams(practice))).toEqual(
            expect.objectContaining({ objectiveId: practice.learningObjectiveId, evidenceStrength: 'independent' })
        );
    });

    test('every served item carries a Gremlin and (for practice) a hint, so the warm-up can badge and support it', () => {
        queue.items.forEach((item) => {
            expect(dailyWarmupGremlin(item)?.id).toBeTruthy();
            if (!isMemoryEchoItem(item)) expect(item.hint).toBeTruthy();
        });
    });
});

describe('dailyWarmupGremlin & isMemoryEchoItem', () => {
    test('prefers the authored Gremlin, falls back to the objective owner, and never invents one', () => {
        expect(dailyWarmupGremlin({ learningObjectiveId: 'past_tense_basic' })?.id).toBe('clock-thief');
        expect(dailyWarmupGremlin({ learningObjectiveId: 'present_simple', gremlinId: 'clock-thief' })?.id).toBe('clock-thief');
        expect(dailyWarmupGremlin({ learningObjectiveId: 'not-a-skill', gremlinId: 'not-a-gremlin' })).toBeUndefined();
        expect(dailyWarmupGremlin({})).toBeUndefined();
    });

    test('only a delayed-probe is a Memory Echo', () => {
        expect(isMemoryEchoItem({ assessmentRole: 'delayed-probe' })).toBe(true);
        expect(isMemoryEchoItem({ assessmentRole: 'practice' })).toBe(false);
        expect(isMemoryEchoItem({ assessmentRole: 'transfer' })).toBe(false);
        expect(isMemoryEchoItem({})).toBe(false);
    });
});

describe('summarizeDailyWarmupAnswers', () => {
    test('keeps the legacy scoring rule and counts only independent Memory Echoes as retained', () => {
        const queue = buildDailyWarmupQueue([WATERS_BASELINE], { now: NOW, activePack: null });
        const [probe, first, second, third] = queue.items;

        const summary = summarizeDailyWarmupAnswers([
            { item: probe, isCorrect: true, hintUsed: false, responseTimeMs: 1000, evidenceStrength: 'delayed-independent' },
            { item: first, isCorrect: true, hintUsed: false, responseTimeMs: 1000, evidenceStrength: 'independent' },
            { item: second, isCorrect: true, hintUsed: true, responseTimeMs: 1000, evidenceStrength: 'supported' },
            { item: third, isCorrect: false, hintUsed: false, responseTimeMs: 1000, evidenceStrength: 'independent' }
        ]);

        // 10 + (10 + 4) + (10 + 6) = 40: the pre-V3 reward rule, unchanged.
        expect(summary.score).toBe(40);
        expect(summary.correct).toBe(3);
        expect(summary.total).toBe(4);
        expect(summary.memoryEchoCorrect).toBe(1);
        expect(summary.memoryEchoTotal).toBe(1);
        expect(summary.skillStats[probe.skillTag]).toEqual({ correct: 1, total: 1 });
        expect(summary.byObjective).toEqual(expect.arrayContaining([
            expect.objectContaining({ objectiveId: 'present_simple', correct: 1, total: 1 })
        ]));
    });

    test('a hinted Memory Echo is never counted as retained', () => {
        const probe = buildDailyWarmupQueue([WATERS_BASELINE], { now: NOW, activePack: null }).items[0];
        const summary = summarizeDailyWarmupAnswers([
            { item: probe, isCorrect: true, hintUsed: true, responseTimeMs: 1000, evidenceStrength: 'supported' }
        ]);
        expect(summary.memoryEchoTotal).toBe(1);
        expect(summary.memoryEchoCorrect).toBe(0);
    });

    test('groups by skill tag exactly as logMissionHistory stores it', () => {
        const practice = buildDailyWarmupQueue([], { now: NOW, activePack: null }).items[0];
        const summary = summarizeDailyWarmupAnswers([
            { item: practice, isCorrect: true, hintUsed: false, responseTimeMs: 1000, evidenceStrength: 'independent' },
            { item: practice, isCorrect: false, hintUsed: false, responseTimeMs: 1000, evidenceStrength: 'independent' }
        ]);
        expect(summary.skillStats[practice.skillTag]).toEqual({ correct: 1, total: 2 });
        expect(summary.score).toBe(10);
    });
});

describe('warm-up feedback sources (used by the component)', () => {
    test('a coached wrong option resolves to bilingual diagnostic coaching', () => {
        const coached = STARTER_MONSTERS.find((item) => item.assessmentRole === 'practice' && item.distractorFeedback && Object.keys(item.distractorFeedback).length > 0);
        if (!coached?.distractorFeedback) throw new Error('fixture missing: coached practice item');
        const wrong = Object.keys(coached.distractorFeedback)[0];

        expect(lookupDistractorFeedback(coached.distractorFeedback, wrong, 'en')?.tip).toBe(coached.distractorFeedback[wrong].tip);
        expect(lookupDistractorFeedback(coached.distractorFeedback, coached.options[coached.correct_index], 'en')).toBeNull();
    });
});
