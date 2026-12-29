import {
    buildFamilyLearningNoteModel,
    DAY_MS,
    deriveLongitudinalTrajectory,
    INDEPENDENCE_TREND_DELTA,
    isAnonymousSeatLabel,
    trajectoryDateKey,
    trajectoryWeekIndexFor,
    TRAJECTORY_PRIVACY_FLOOR,
    TRAJECTORY_WEEK_COUNT,
    TRAJECTORY_WINDOW_MS,
    WEEK_MS,
    type FamilyLearningNoteModel,
    type LongitudinalTrajectoryDigest
} from './longitudinalTrajectory';
import type { LearningEvent } from '@/db/db';
import { LOCAL_SEAT_PROFILES } from '@/lib/offline/seatProfiles';

// A fixed UTC noon (2026-03-29T12:00:00Z) so every expected date key is unambiguous.
const NOW = Date.UTC(2026, 2, 29, 12, 0, 0);
const daysAgo = (days: number) => NOW - days * DAY_MS;

function answer(overrides: Partial<LearningEvent> & { timestamp: number }): LearningEvent {
    return {
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        learningObjectiveId: 'past_tense_basic',
        source: 'battle',
        ...overrides
    } as LearningEvent;
}

/** `attempts` qualifying answers at `days` ago: the first `independent` are unaided, the rest hinted (`supported`). */
function weekAttempts(days: number, attempts: number, independent: number, objectiveId = 'past_tense_basic'): LearningEvent[] {
    const rows: LearningEvent[] = [];
    for (let index = 0; index < attempts; index += 1) {
        rows.push(index < independent
            ? answer({ timestamp: daysAgo(days) + index, learningObjectiveId: objectiveId })
            : answer({ timestamp: daysAgo(days) + index, learningObjectiveId: objectiveId, evidenceStrength: 'supported', supportLevel: 3, hintUsed: true }));
    }
    return rows;
}

const slip = (days: number, causeTag: string, objectiveId = 'past_tense_basic', offset = 0): LearningEvent =>
    answer({ timestamp: daysAgo(days) + offset, result: 'wrong', evidenceStrength: 'supported', supportLevel: 3, hintUsed: true, causeTag, learningObjectiveId: objectiveId });

const echo = (days: number, stage: 'day-1' | 'day-7', correct: boolean, objectiveId = 'reading_detail'): LearningEvent =>
    answer({
        timestamp: daysAgo(days),
        result: correct ? 'correct' : 'wrong',
        evidenceStrength: 'delayed-independent',
        assessmentRole: 'delayed-probe',
        probeStage: stage,
        learningObjectiveId: objectiveId
    });

const transfer = (days: number, correct: boolean, objectiveId = 'past_tense_basic'): LearningEvent =>
    answer({ timestamp: daysAgo(days), result: correct ? 'correct' : 'wrong', evidenceStrength: 'transfer-independent', assessmentRole: 'transfer', transferDistance: 'near', learningObjectiveId: objectiveId });

/** Every string a model carries, with its key path, so privacy scans can see keys and values together. */
function collectStrings(value: unknown, path = '$'): Array<{ path: string; text: string }> {
    if (typeof value === 'string') return [{ path, text: value }];
    if (Array.isArray(value)) return value.flatMap((item, index) => collectStrings(item, `${path}[${index}]`));
    if (value && typeof value === 'object') {
        return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => collectStrings(child, `${path}.${key}`));
    }
    return [];
}

const EN_HIGH_STAKES = /\b(grade|grades|graded|percentile|percentiles|rank|ranking|ranked|score|scores|ability|abilities|mastered|mastery|passed|failed|failing|below average|above average)\b/i;
const ZH_HIGH_STAKES = /成绩|分数|等级|排名|能力|掌握|不及格|通过/;

describe('longitudinal trajectory constants', () => {
    test('exports the 4-week window and sample floor', () => {
        expect(DAY_MS).toBe(24 * 60 * 60 * 1000);
        expect(WEEK_MS).toBe(7 * 24 * 60 * 60 * 1000);
        expect(TRAJECTORY_WEEK_COUNT).toBe(4);
        expect(TRAJECTORY_WINDOW_MS).toBe(28 * DAY_MS);
        expect(TRAJECTORY_PRIVACY_FLOOR).toBe(3);
        expect(INDEPENDENCE_TREND_DELTA).toBe(0.08);
    });
});

describe('trajectoryWeekIndexFor', () => {
    test('assigns every instant to exactly one half-open week and drops anything outside the 28-day window', () => {
        expect(trajectoryWeekIndexFor(NOW, NOW)).toBe(4);
        expect(trajectoryWeekIndexFor(NOW - 1, NOW)).toBe(4);
        expect(trajectoryWeekIndexFor(NOW - 7 * DAY_MS + 1, NOW)).toBe(4);
        expect(trajectoryWeekIndexFor(NOW - 7 * DAY_MS, NOW)).toBe(3);
        expect(trajectoryWeekIndexFor(NOW - 14 * DAY_MS, NOW)).toBe(2);
        expect(trajectoryWeekIndexFor(NOW - 21 * DAY_MS, NOW)).toBe(1);
        expect(trajectoryWeekIndexFor(NOW - 28 * DAY_MS + 1, NOW)).toBe(1);
        // 28 days old or older: outside.
        expect(trajectoryWeekIndexFor(NOW - 28 * DAY_MS, NOW)).toBe(0);
        expect(trajectoryWeekIndexFor(NOW - 45 * DAY_MS, NOW)).toBe(0);
        // Future-dated (clock skew) or invalid: outside.
        expect(trajectoryWeekIndexFor(NOW + 60_000, NOW)).toBe(0);
        expect(trajectoryWeekIndexFor(Number.NaN, NOW)).toBe(0);
    });
});

describe('deriveLongitudinalTrajectory', () => {
    test('returns four empty buckets, oldest first, with UTC week boundaries when there is no evidence', () => {
        for (const input of [null, undefined, [], {} as unknown as LearningEvent[]]) {
            const digest = deriveLongitudinalTrajectory(input, NOW);
            expect(digest.weeks).toHaveLength(4);
            expect(digest.weeks.map((week) => week.weekIndex)).toEqual([1, 2, 3, 4]);
            expect(digest.weeks.map((week) => [week.startDateKey, week.endDateKey])).toEqual([
                ['2026-03-01', '2026-03-08'],
                ['2026-03-08', '2026-03-15'],
                ['2026-03-15', '2026-03-22'],
                ['2026-03-22', '2026-03-29']
            ]);
            digest.weeks.forEach((week) => {
                expect(week).toEqual(expect.objectContaining({
                    qualifyingAttempts: 0,
                    independentCount: 0,
                    supportedCount: 0,
                    independentShare: null,
                    delayedDay1Correct: 0,
                    delayedDay1Attempts: 0,
                    delayedDay7Correct: 0,
                    delayedDay7Attempts: 0,
                    transferCorrect: 0,
                    transferAttempts: 0,
                    repairCompletions: 0,
                    topGremlinId: null
                }));
            });
            expect(digest.activeWeeks).toBe(0);
            expect(digest.totalQualifyingAttempts).toBe(0);
            expect(digest.independenceTrend).toBe('insufficient');
            expect(digest.retentionStability).toEqual({ day1Correct: 0, day1Attempts: 0, day7Correct: 0, day7Attempts: 0, transferCorrect: 0, transferAttempts: 0 });
            expect(digest.gremlinTimeline).toEqual([]);
            expect(digest.gentleHomeSuggestion).toEqual({ kind: 'start-calm' });
        }
    });

    test('buckets events into the four rolling weeks deterministically and ignores everything outside 28 days', () => {
        const inside = [
            ...weekAttempts(0, 1, 1), ...weekAttempts(6.5, 1, 1), // week 4
            ...weekAttempts(7, 1, 1), ...weekAttempts(13.9, 1, 1), // week 3
            ...weekAttempts(14, 1, 1), ...weekAttempts(20, 1, 1), // week 2
            ...weekAttempts(21, 1, 1), ...weekAttempts(27.9, 1, 1) // week 1
        ];
        const outside = [
            answer({ timestamp: daysAgo(28) }),
            answer({ timestamp: daysAgo(45) }),
            answer({ timestamp: NOW + 60_000 }),
            answer({ timestamp: Number.NaN })
        ];
        const digest = deriveLongitudinalTrajectory([...inside, ...outside], NOW);

        expect(digest.weeks.map((week) => week.qualifyingAttempts)).toEqual([2, 2, 2, 2]);
        expect(digest.activeWeeks).toBe(4);
        expect(digest.totalQualifyingAttempts).toBe(8);
        // Two attempts a week is below the floor: no share is ever shown.
        expect(digest.weeks.every((week) => week.independentShare === null)).toBe(true);
        expect(digest.independenceTrend).toBe('insufficient');
        expect(trajectoryDateKey(daysAgo(0))).toBe('2026-03-29');
    });

    test('is order-independent and never mutates the caller array', () => {
        const oldestFirst = [
            ...weekAttempts(24, 3, 0),
            slip(24, 'past tense'),
            ...weekAttempts(10, 3, 3, 'present_simple'),
            echo(5, 'day-1', true),
            ...weekAttempts(2, 4, 3)
        ];
        const newestFirst = [...oldestFirst].reverse();
        const snapshot = [...newestFirst];
        const a = deriveLongitudinalTrajectory(oldestFirst, NOW);
        const b = deriveLongitudinalTrajectory(newestFirst, NOW);
        expect(b).toEqual(a);
        expect(newestFirst).toEqual(snapshot);
        expect(a.weeks.map((week) => week.qualifyingAttempts)).toEqual([4, 0, 3, 5]);
    });

    test('counts only qualifying answers, so unreviewed or non-answer rows never inflate a week', () => {
        const digest = deriveLongitudinalTrajectory([
            answer({ timestamp: daysAgo(2), evidenceStrength: 'no-credit' }),
            answer({ timestamp: daysAgo(2), evidenceStrength: undefined }),
            answer({ timestamp: daysAgo(2), eventType: 'hint' }),
            answer({ timestamp: daysAgo(2), eventType: 'session_complete', result: undefined }),
            answer({ timestamp: daysAgo(2), evidenceStrength: 'practice-only' as unknown as 'independent' }),
            answer({ timestamp: daysAgo(2) })
        ], NOW);
        expect(digest.totalQualifyingAttempts).toBe(1);
        expect(digest.weeks[3].qualifyingAttempts).toBe(1);
    });

    test('hides the independent share below three attempts, never divides by zero, and partitions attempts exactly', () => {
        const digest = deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 2),
            ...weekAttempts(17, 3, 0),
            ...weekAttempts(10, 3, 3),
            ...weekAttempts(2, 2, 1)
        ], NOW);
        expect(digest.weeks.map((week) => week.independentShare)).toEqual([2 / 3, 0, 1, null]);
        expect(digest.weeks.map((week) => week.independentCount)).toEqual([2, 0, 3, 1]);
        expect(digest.weeks.map((week) => week.supportedCount)).toEqual([1, 3, 0, 1]);
        // Independent + supported is always the whole week, because qualifying strengths are exactly those two families.
        digest.weeks.forEach((week) => {
            expect(week.independentCount + week.supportedCount).toBe(week.qualifyingAttempts);
        });
        // Weeks 1 → 3 are the earliest and latest readable weeks: 2/3 → 1 is a 0.33 rise.
        expect(digest.independenceTrend).toBe('rising');
    });

    test('counts an attempt as independent by its working condition, whatever the outcome', () => {
        const digest = deriveLongitudinalTrajectory([
            answer({ timestamp: daysAgo(2), result: 'wrong', evidenceStrength: 'independent', supportLevel: 1 }),
            answer({ timestamp: daysAgo(2), result: 'correct', evidenceStrength: 'independent', supportLevel: 1 }),
            answer({ timestamp: daysAgo(2), result: 'correct', evidenceStrength: 'supported', supportLevel: 3, hintUsed: true })
        ], NOW);
        expect(digest.weeks[3]).toEqual(expect.objectContaining({ qualifyingAttempts: 3, independentCount: 2, supportedCount: 1, independentShare: 2 / 3 }));
    });

    test('classifies rising, steady and more-support from the earliest and latest readable weeks', () => {
        const rising = deriveLongitudinalTrajectory([...weekAttempts(24, 3, 0), ...weekAttempts(2, 3, 3)], NOW);
        expect(rising.independenceTrend).toBe('rising');

        const steady = deriveLongitudinalTrajectory([...weekAttempts(24, 3, 1), ...weekAttempts(2, 3, 1)], NOW);
        expect(steady.independenceTrend).toBe('steady');

        // A change smaller than the threshold is still steady.
        const smallChange = deriveLongitudinalTrajectory([...weekAttempts(24, 25, 15), ...weekAttempts(2, 25, 16)], NOW);
        expect(smallChange.independenceTrend).toBe('steady');

        const moreSupport = deriveLongitudinalTrajectory([...weekAttempts(24, 3, 3), ...weekAttempts(2, 3, 1)], NOW);
        expect(moreSupport.independenceTrend).toBe('more-support');
    });

    test('treats a delta of exactly 0.08 as a direction, without floating-point noise', () => {
        // 15/25 = 0.60 → 17/25 = 0.68 (the subtraction lands at 0.07999999999999996 in binary floating point).
        const exactlyUp = deriveLongitudinalTrajectory([...weekAttempts(24, 25, 15), ...weekAttempts(2, 25, 17)], NOW);
        expect(exactlyUp.independenceTrend).toBe('rising');
        const exactlyDown = deriveLongitudinalTrajectory([...weekAttempts(24, 25, 17), ...weekAttempts(2, 25, 15)], NOW);
        expect(exactlyDown.independenceTrend).toBe('more-support');
    });

    test('reads insufficient (never over-interprets) with fewer than two readable weeks', () => {
        const noneReadable = deriveLongitudinalTrajectory([...weekAttempts(24, 2, 2), ...weekAttempts(2, 2, 0)], NOW);
        expect(noneReadable.independenceTrend).toBe('insufficient');

        const oneReadable = deriveLongitudinalTrajectory([...weekAttempts(24, 2, 0), ...weekAttempts(2, 3, 3)], NOW);
        expect(oneReadable.independenceTrend).toBe('insufficient');
        // Even a dramatic single-week share is not a trend.
        expect(oneReadable.weeks[3].independentShare).toBe(1);
    });

    test('skips unreadable weeks in between and compares the earliest and latest readable ones', () => {
        const digest = deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 0),
            ...weekAttempts(17, 2, 2),
            ...weekAttempts(10, 2, 2),
            ...weekAttempts(2, 3, 3)
        ], NOW);
        expect(digest.independenceTrend).toBe('rising');

        const middle = deriveLongitudinalTrajectory([
            ...weekAttempts(24, 1, 1),
            ...weekAttempts(17, 3, 1),
            ...weekAttempts(10, 3, 3),
            ...weekAttempts(2, 1, 1)
        ], NOW);
        // Weeks 2 → 3 are the earliest and latest readable weeks: 1/3 → 3/3.
        expect(middle.independenceTrend).toBe('rising');
    });

    test('sums 24h / 7d Memory Echo and transfer recall over the window, counting only unaided, staged evidence', () => {
        const digest = deriveLongitudinalTrajectory([
            echo(5, 'day-1', true),
            echo(5, 'day-1', false),
            echo(12, 'day-7', true),
            echo(12, 'day-7', true),
            echo(20, 'day-7', false),
            transfer(4, true),
            transfer(18, false),
            // A hinted echo is `supported` evidence, not independent recall.
            answer({ timestamp: daysAgo(5), evidenceStrength: 'supported', assessmentRole: 'delayed-probe', probeStage: 'day-1', hintUsed: true, supportLevel: 3 }),
            // A delayed probe without a stage cannot be split 24h / 7d.
            answer({ timestamp: daysAgo(5), evidenceStrength: 'delayed-independent', assessmentRole: 'delayed-probe' }),
            // Evidence older than 28 days is outside the window.
            echo(30, 'day-1', true)
        ], NOW);
        expect(digest.retentionStability).toEqual({ day1Correct: 1, day1Attempts: 2, day7Correct: 2, day7Attempts: 3, transferCorrect: 1, transferAttempts: 2 });
        expect(digest.weeks.map((week) => [week.delayedDay1Correct, week.delayedDay1Attempts, week.delayedDay7Correct, week.delayedDay7Attempts, week.transferCorrect, week.transferAttempts])).toEqual([
            [0, 0, 0, 0, 0, 0],
            [0, 0, 0, 1, 0, 1],
            [0, 0, 2, 2, 0, 0],
            [1, 2, 0, 0, 1, 1]
        ]);
    });

    test('counts completed repairs per week (immediate-repair or a recorded repair-success reward)', () => {
        const digest = deriveLongitudinalTrajectory([
            answer({ timestamp: daysAgo(24), evidenceStrength: 'supported', supportLevel: 3, assessmentRole: 'immediate-repair' }),
            answer({ timestamp: daysAgo(24), evidenceStrength: 'supported', supportLevel: 3, result: 'wrong', assessmentRole: 'immediate-repair' }),
            answer({ timestamp: daysAgo(2), evidenceStrength: 'independent', progressRewardKind: 'repair-success' }),
            answer({ timestamp: daysAgo(2), evidenceStrength: 'supported', supportLevel: 3, hintUsed: true })
        ], NOW);
        expect(digest.weeks.map((week) => week.repairCompletions)).toEqual([1, 0, 0, 1]);
    });

    test('builds the Gremlin timeline (quieting / active / emerging), sorted by total slips, leaving Gremlins without slips out', () => {
        const digest = deriveLongitudinalTrajectory([
            // Clock-Thief: 3 slips in weeks 1–2, 1 in weeks 3–4 → quieting.
            slip(24, 'past tense'), slip(23, 'past tense'), slip(18, 'past tense'), slip(10, 'past tense'),
            // Echo-Skip: 2 earlier, 2 recent → still active.
            slip(25, 'plural form', 'present_simple'), slip(16, 'plural form', 'present_simple'), slip(9, 'plural form', 'present_simple'), slip(3, 'plural form', 'present_simple'),
            // Signpost: none earlier, 3 recent → emerging.
            slip(8, 'preposition', 'preposition_place_time'), slip(6, 'preposition', 'preposition_place_time'), slip(2, 'preposition', 'preposition_place_time'),
            // Fog-Clue: 2 earlier (by objective), 4 recent (by cause tag) → still active.
            slip(26, '', 'reading_inference'), slip(15, '', 'reading_inference'),
            slip(11, 'inference_gap', 'reading_inference'), slip(9, 'inference_gap', 'reading_inference'), slip(4, 'inference_gap', 'reading_inference'), slip(1, 'inference_gap', 'reading_inference'),
            // A slip that resolves to no Gremlin (a tag no Gremlin owns, no objective) is not attributed to anyone.
            answer({ timestamp: daysAgo(2), result: 'wrong', evidenceStrength: 'independent', supportLevel: 1, causeTag: 'some_random_tag', learningObjectiveId: undefined })
        ], NOW);
        expect(digest.gremlinTimeline).toEqual([
            { gremlinId: 'fog-clue', earlierSlips: 2, recentSlips: 4, status: 'active' },
            { gremlinId: 'echo-skip', earlierSlips: 2, recentSlips: 2, status: 'active' },
            { gremlinId: 'clock-thief', earlierSlips: 3, recentSlips: 1, status: 'quieting' },
            { gremlinId: 'signpost', earlierSlips: 0, recentSlips: 3, status: 'emerging' }
        ]);
        expect(digest.gremlinTimeline.some((entry) => entry.gremlinId === 'mirror-trick')).toBe(false);
        // The weekly top Gremlin follows the same attribution, with ties resolved in registry order.
        expect(digest.weeks.map((week) => week.topGremlinId)).toEqual(['clock-thief', 'clock-thief', 'fog-clue', 'signpost']);
    });

    test('picks one deterministic, evidence-bounded home suggestion', () => {
        // Nothing yet → start calm.
        expect(deriveLongitudinalTrajectory([], NOW).gentleHomeSuggestion).toEqual({ kind: 'start-calm' });

        // Clues doing more of the work over time → build independence, naming the Gremlin and the objective where help is used.
        const fading = deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 3),
            ...weekAttempts(2, 3, 0, 'present_simple'),
            slip(2, 'plural form', 'present_simple')
        ], NOW);
        expect(fading.independenceTrend).toBe('more-support');
        expect(fading.gentleHomeSuggestion).toEqual({ kind: 'build-independence', gremlinId: 'echo-skip', objectiveId: 'present_simple' });

        // The latest readable week below one half, with no rising trend → build independence even on one readable week.
        const lowLatest = deriveLongitudinalTrajectory([...weekAttempts(24, 2, 2), ...weekAttempts(2, 3, 1)], NOW);
        expect(lowLatest.independenceTrend).toBe('insufficient');
        expect(lowLatest.gentleHomeSuggestion).toEqual({ kind: 'build-independence', objectiveId: 'past_tense_basic' });

        // Rising beats a low latest share: the learner is already building independence.
        const rising = deriveLongitudinalTrajectory([...weekAttempts(24, 3, 0), ...weekAttempts(2, 3, 1)], NOW);
        expect(rising.independenceTrend).toBe('rising');
        expect(rising.gentleHomeSuggestion).toEqual({ kind: 'keep-echoes', objectiveId: 'past_tense_basic' });

        // 24-hour echoes holding while 7-day / fresh-context evidence is missing → try a bridge on the echoing objective.
        const bridging = deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 3),
            ...weekAttempts(2, 3, 3, 'present_simple'),
            echo(4, 'day-1', true, 'reading_detail')
        ], NOW);
        expect(bridging.independenceTrend).toBe('steady');
        expect(bridging.gentleHomeSuggestion).toEqual({ kind: 'try-bridge', objectiveId: 'reading_detail' });

        // Day-7 echoes and fresh-context evidence both present → keep the echo rhythm on the objective with the most echo attempts.
        const keeping = deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 3),
            ...weekAttempts(2, 3, 3, 'present_simple'),
            echo(12, 'day-7', true, 'reading_inference'),
            echo(12, 'day-7', false, 'reading_inference'),
            echo(4, 'day-1', true, 'reading_detail'),
            transfer(1, true, 'reading_inference')
        ], NOW);
        expect(keeping.gentleHomeSuggestion).toEqual({ kind: 'keep-echoes', objectiveId: 'reading_inference' });

        // Fresh-context evidence missing (even with a day-7 echo) is still the bridge step.
        const noTransfer = deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 3),
            ...weekAttempts(2, 3, 3),
            echo(12, 'day-7', true),
            echo(4, 'day-1', true, 'reading_detail')
        ], NOW);
        expect(noTransfer.gentleHomeSuggestion).toEqual({ kind: 'try-bridge', objectiveId: 'reading_detail' });

        // Echoes attempted but not yet holding still read as "keep the rhythm" (a gentle step, never a verdict).
        const notHolding = deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 3),
            ...weekAttempts(2, 3, 3),
            echo(4, 'day-1', false)
        ], NOW);
        expect(notHolding.gentleHomeSuggestion).toEqual({ kind: 'keep-echoes', objectiveId: 'reading_detail' });

        // Practice without any objective id still yields a suggestion, just without one.
        const anonymous = deriveLongitudinalTrajectory([...weekAttempts(24, 3, 3, ''), ...weekAttempts(2, 3, 3, '')], NOW);
        expect(anonymous.gentleHomeSuggestion).toEqual({ kind: 'keep-echoes' });
    });
});

describe('buildFamilyLearningNoteModel', () => {
    const richDigest: LongitudinalTrajectoryDigest = deriveLongitudinalTrajectory([
        ...weekAttempts(24, 3, 1),
        slip(24, 'past tense'), slip(22, 'past tense'),
        ...weekAttempts(17, 2, 2),
        ...weekAttempts(10, 3, 2),
        slip(10, 'past tense'),
        echo(9, 'day-1', true), echo(8, 'day-1', false),
        ...weekAttempts(2, 4, 3, 'present_simple'),
        slip(2, 'plural form', 'present_simple'),
        echo(3, 'day-7', true, 'reading_inference'),
        transfer(1, true, 'reading_inference')
    ], NOW);

    const SECRET = 'SYNTHETIC-QUESTION-TEXT-SENTINEL';

    test('never carries a student name, letter marks, percentiles, or ability judgements — in English and Chinese', () => {
        for (const language of ['en', 'zh'] as const) {
            const model = buildFamilyLearningNoteModel(richDigest, { language, seatLabel: 'Owl Seat' });
            const strings = collectStrings(model);

            // No key names an identity, a school, a contact detail, or a high-stakes judgement.
            const forbiddenKeys = /student|learner|child|guardian|parent|teacher|email|mail|school|phone|address|grade|percentile|rank|letter|ability|level|judg|score/i;
            strings
                .map((entry) => entry.path)
                .forEach((path) => expect(path).not.toMatch(forbiddenKeys));

            // Values outside the disclaimer and the "never includes" list never use high-stakes vocabulary.
            const scanned = strings.filter((entry) => !/\.disclaimer$/.test(entry.path) && !/\.never\[/.test(entry.path));
            scanned.forEach((entry) => {
                expect(`${entry.path}: ${entry.text}`).not.toMatch(language === 'zh' ? ZH_HIGH_STAKES : EN_HIGH_STAKES);
            });
            const all = strings.map((entry) => entry.text).join('\n');
            // No cell is a bare letter mark, and no identity field name appears anywhere.
            strings.forEach((entry) => expect(entry.text).not.toMatch(/^[ABC]$/));
            expect(all).not.toMatch(/studentName|learnerName|emailAddress|schoolName|letterGrade/i);
            // Raw question text or any event field never reaches the note.
            const withSecret = buildFamilyLearningNoteModel(
                deriveLongitudinalTrajectory([answer({ timestamp: daysAgo(1), sourceContextSpan: SECRET, questionHash: 'hash-1' })], NOW),
                { language }
            );
            expect(JSON.stringify(withSecret)).not.toContain('SYNTHETIC');
            expect(JSON.stringify(withSecret)).not.toContain('questionHash');
        }
    });

    test('always prints the honest disclaimer in both languages', () => {
        expect(buildFamilyLearningNoteModel(richDigest, { language: 'en' }).disclaimer)
            .toBe('Support summary from local practice on this device — not a test score or formal assessment.');
        expect(buildFamilyLearningNoteModel(richDigest, { language: 'zh' }).disclaimer)
            .toBe('本机本地练习的辅助摘要——不是测验分数，也不是正式评估。');
        // Even an empty digest carries it.
        const empty = deriveLongitudinalTrajectory([], NOW);
        expect(buildFamilyLearningNoteModel(empty).disclaimer).toContain('not a test score or formal assessment');
        expect(buildFamilyLearningNoteModel(empty, { language: 'zh' }).disclaimer).toContain('不是测验分数');
    });

    test('keeps only anonymous catalog seat labels and drops anything that could be free text', () => {
        expect(buildFamilyLearningNoteModel(richDigest, { seatLabel: 'Owl Seat' }).seatLabel).toBe('Owl Seat');
        expect(buildFamilyLearningNoteModel(richDigest, { language: 'zh', seatLabel: '猫头鹰席位' }).seatLabel).toBe('猫头鹰席位');
        expect(buildFamilyLearningNoteModel(richDigest, { seatLabel: 'Alice Smith' }).seatLabel).toBeNull();
        expect(buildFamilyLearningNoteModel(richDigest, { seatLabel: 'Owl Seat (Mia)' }).seatLabel).toBeNull();
        expect(buildFamilyLearningNoteModel(richDigest, { seatLabel: '' }).seatLabel).toBeNull();
        expect(buildFamilyLearningNoteModel(richDigest).seatLabel).toBeNull();
        expect(buildFamilyLearningNoteModel(richDigest, { seatLabel: 'Alice Smith' }).seatLine).toBe('Seat: Anonymous seat');
        expect(JSON.stringify(buildFamilyLearningNoteModel(richDigest, { seatLabel: 'Alice Smith' }))).not.toContain('Alice');
        LOCAL_SEAT_PROFILES.forEach((profile) => {
            expect(isAnonymousSeatLabel(profile.label.en)).toBe(true);
            expect(isAnonymousSeatLabel(profile.label.zh)).toBe(true);
        });
        expect(isAnonymousSeatLabel('Owl')).toBe(false);
        expect(isAnonymousSeatLabel(null)).toBe(false);
    });

    test('formats the four weeks with “—” below the sample floor, localised labels and week-level dates only', () => {
        const en = buildFamilyLearningNoteModel(richDigest, { language: 'en', seatLabel: 'Owl Seat' });
        expect(en.language).toBe('en');
        expect(en.title).toBe('Family Learning Note');
        expect(en.seatLine).toBe('Seat: Owl Seat');
        expect(en.windowLabel).toBe('Last 4 weeks · Mar 1 to Mar 29');
        expect(en.weeks).toEqual([
            { weekIndex: 1, label: 'Week 1', dateRange: 'Mar 1 – Mar 8', attempts: 5, independentShare: '20%', echoes24h: '0/0', echoes7d: '0/0', repairs: 0 },
            { weekIndex: 2, label: 'Week 2', dateRange: 'Mar 8 – Mar 15', attempts: 2, independentShare: '—', echoes24h: '0/0', echoes7d: '0/0', repairs: 0 },
            { weekIndex: 3, label: 'Week 3', dateRange: 'Mar 15 – Mar 22', attempts: 6, independentShare: '67%', echoes24h: '1/2', echoes7d: '0/0', repairs: 0 },
            { weekIndex: 4, label: 'Week 4', dateRange: 'Mar 22 – Mar 29', attempts: 7, independentShare: '71%', echoes24h: '0/0', echoes7d: '1/1', repairs: 0 }
        ]);
        expect(en.retention).toEqual([
            { label: '24-hour echo', value: '1/2' },
            { label: '7-day echo', value: '1/1' },
            { label: 'New Story (fresh context)', value: '1/1' }
        ]);
        expect(en.trend).toEqual({ kind: 'rising', label: 'Independence Rising', detail: 'More answers were given without clues or tools than at the start of the window.' });
        // The missed 24-hour echo on a reading objective is a slip Fog-Clue owns; a total tie keeps registry order.
        expect(en.gremlins).toEqual([
            expect.objectContaining({ gremlinId: 'clock-thief', gremlinName: 'Clock-Thief Gremlin', glyph: '-ed', status: 'quieting', statusLabel: 'Quieting down', earlierSlips: 2, recentSlips: 1 }),
            expect.objectContaining({ gremlinId: 'echo-skip', gremlinName: 'Echo-Skip Gremlin', status: 'emerging', statusLabel: 'New', earlierSlips: 0, recentSlips: 1 }),
            expect.objectContaining({ gremlinId: 'fog-clue', gremlinName: 'Fog-Clue Gremlin', glyph: '?', status: 'emerging', statusLabel: 'New', earlierSlips: 0, recentSlips: 1 })
        ]);
        expect(en.suggestion).toEqual({ kind: 'keep-echoes', title: 'Keep the echoes', body: 'Keep the short Memory Echo rhythm — next day, then a week later — on Reading for Details. A minute of recall is enough.' });
        expect(en.printTitle).toBe('Word Quest Family Learning Note · Owl Seat · 4 weeks to 2026-03-29');
        expect(en.basedOn).toHaveLength(4);
        expect(en.never).toContain('Any learner’s name, photo, or contact details');

        const zh = buildFamilyLearningNoteModel(richDigest, { language: 'zh', seatLabel: '猫头鹰席位' });
        expect(zh.title).toBe('家庭学习单');
        expect(zh.seatLine).toBe('席位：猫头鹰席位');
        expect(zh.windowLabel).toBe('最近 4 周 · 3月1日 至 3月29日');
        expect(zh.weeks.map((week) => week.label)).toEqual(['第 1 周', '第 2 周', '第 3 周', '第 4 周']);
        expect(zh.weeks[0].dateRange).toBe('3月1日至3月8日');
        expect(zh.weeks[1].independentShare).toBe('—');
        expect(zh.trend.label).toBe('独立性上升');
        expect(zh.gremlins[0]).toEqual(expect.objectContaining({ gremlinName: '时光偷词怪', statusLabel: '正在安静' }));
        expect(zh.suggestion).toEqual({ kind: 'keep-echoes', title: '保持回声', body: expect.stringContaining('在阅读细节上保持简短的记忆回声节奏') });
        expect(zh.printTitle).toBe('Word Quest 家庭学习单 · 猫头鹰席位 · 2026-03-29');
    });

    test('fills Gremlin and objective names into suggestions and degrades gracefully without them', () => {
        // A learner leaning on clues: the note names the Gremlin behind most slips and the objective where help is used.
        const fading = buildFamilyLearningNoteModel(deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 3),
            ...weekAttempts(2, 3, 0, 'present_simple'),
            slip(2, 'plural form', 'present_simple')
        ], NOW));
        expect(fading.trend).toEqual({ kind: 'more-support', label: 'Using Helpful Clues', detail: 'Clues and tools were used a bit more often in recent weeks. That is support evidence, not a judgement.' });
        expect(fading.suggestion).toEqual({ kind: 'build-independence', title: 'Build independence', body: 'Try one or two items without a hint, then check together afterwards. Echo-Skip Gremlin is the most common slip so far — name the trick before answering.' });
        const fadingZh = buildFamilyLearningNoteModel(deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 3),
            ...weekAttempts(2, 3, 0, 'present_simple'),
            slip(2, 'plural form', 'present_simple')
        ], NOW), { language: 'zh' });
        expect(fadingZh.trend.label).toBe('借助线索');
        expect(fadingZh.suggestion).toEqual({ kind: 'build-independence', title: '建立独立', body: expect.stringContaining('目前最常见的失误来自漏音小淘气') });
        // Without a Gremlin the independence step still reads naturally.
        const noGremlin = buildFamilyLearningNoteModel(deriveLongitudinalTrajectory([...weekAttempts(24, 3, 3), ...weekAttempts(2, 3, 0)], NOW));
        expect(noGremlin.suggestion.body).toBe('Try one or two items without a hint, then check together afterwards. Clues are fine when stuck — aim for one more solo try each week.');

        const bridging = buildFamilyLearningNoteModel(deriveLongitudinalTrajectory([
            ...weekAttempts(24, 3, 3),
            ...weekAttempts(2, 3, 3, 'present_simple'),
            echo(4, 'day-1', true, 'reading_detail')
        ], NOW));
        expect(bridging.suggestion).toEqual({ kind: 'try-bridge', title: 'Try a bridge', body: expect.stringContaining('Memory Echo on Reading for Details to see the skill travel') });

        const keeping = buildFamilyLearningNoteModel(deriveLongitudinalTrajectory([...weekAttempts(24, 3, 3), ...weekAttempts(2, 3, 3)], NOW));
        expect(keeping.suggestion).toEqual({ kind: 'keep-echoes', title: 'Keep the echoes', body: expect.stringContaining('on Basic Past Tense') });

        const anonymous = buildFamilyLearningNoteModel(deriveLongitudinalTrajectory([...weekAttempts(24, 3, 3, ''), ...weekAttempts(2, 3, 3, '')], NOW));
        expect(anonymous.suggestion.body).not.toContain('{}');
        expect(anonymous.suggestion.body).not.toContain('{objective}');
        expect(anonymous.suggestion.body).toBe('Keep the short Memory Echo rhythm — next day, then a week later. A minute of recall is enough.');

        const calm = buildFamilyLearningNoteModel(deriveLongitudinalTrajectory([], NOW));
        expect(calm.suggestion).toEqual({ kind: 'start-calm', title: 'Start calm', body: expect.stringContaining('10-minute quest together') });
        expect(calm.gremlins).toEqual([]);
        expect(calm.weeks.every((week) => week.independentShare === '—' && week.attempts === 0)).toBe(true);
    });

    test('exposes no timestamp more precise than a YYYY-MM-DD bucket', () => {
        const model: FamilyLearningNoteModel = buildFamilyLearningNoteModel(richDigest, { seatLabel: 'Default Desk' });
        const strings = collectStrings(model).map((entry) => entry.text);
        strings.forEach((text) => {
            expect(text).not.toMatch(/T\d{2}:\d{2}/);
            expect(text).not.toMatch(/\d{13}/);
            const dateLike = text.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
            dateLike.forEach((key) => expect(key).toMatch(/^\d{4}-\d{2}-\d{2}$/));
        });
        expect(model.seatLabel).toBe('Default Desk');
    });
});
