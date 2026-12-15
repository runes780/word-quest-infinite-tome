import {
    activeStoryPackId,
    buildLearningClosure,
    buildLearningRunReportModel,
    buildLocalDebrief,
    buildMissionHistoryEntry,
    calculateMasteryDeltas,
    deriveSkillEntries,
    deriveStoryProgress,
    deriveWrongDetails,
    evidenceStateLabel,
    missionStudyMinutes,
    summarizeEncounterAnswers
} from './missionReportLogic';
import type { ClosureAnswer, SkillEntry } from './missionReportLogic';
import type { LearningRunState, LearningRunSummary } from '@/lib/data/learningRunEngine';
import type { Monster, UserAnswer } from '@/store/gameStore';
import { GOLDEN_STORY_PACK_ID, MOONLIT_OBSERVATORY_STORY_PACK_ID } from '@/lib/data/storyChapter';

const minimalMonster = (overrides: Partial<Monster> = {}): Monster => ({
    id: 1,
    type: 'grammar',
    question: 'Synthetic question?',
    options: ['a', 'b'],
    correct_index: 0,
    explanation: '',
    skillTag: 'past_tense_basic',
    difficulty: 'easy',
    questionMode: 'choice',
    correctAnswer: 'a',
    ...overrides
});

/** A `UserAnswer` with only the evidence fields a test cares about; the rest are inert synthetic strings. */
const answer = (overrides: Partial<UserAnswer> = {}): UserAnswer => ({
    questionId: 1,
    questionText: 'Synthetic question?',
    userChoice: 'a',
    correctChoice: 'a',
    isCorrect: true,
    ...overrides
});

const packMonster = (id: number, provenance: Record<string, unknown>): Monster =>
    ({ ...minimalMonster({ id }), ...provenance } as unknown as Monster);

describe('skill rows and wrong-answer pairing', () => {
    test('derives skill rows weakest first, ties keep insertion order, and zero attempts read as 0%', () => {
        const entries = deriveSkillEntries({
            vocab_core: { correct: 3, total: 4 },
            reading_detail: { correct: 1, total: 4 },
            past_tense_basic: { correct: 2, total: 4 },
            empty_skill: { correct: 0, total: 0 }
        });

        expect(entries.map((entry) => entry.key)).toEqual(['empty_skill', 'reading_detail', 'past_tense_basic', 'vocab_core']);
        expect(entries.find((entry) => entry.key === 'vocab_core')).toEqual({ key: 'vocab_core', accuracy: 0.75, attempts: 4 });
        expect(entries.find((entry) => entry.key === 'empty_skill')).toEqual({ key: 'empty_skill', accuracy: 0, attempts: 0 });
    });

    test('does not mutate the skill stats it reads', () => {
        const stats = { a: { correct: 1, total: 2 }, b: { correct: 2, total: 2 } };
        const snapshot = JSON.stringify(stats);

        deriveSkillEntries(stats);

        expect(JSON.stringify(stats)).toBe(snapshot);
    });

    test('pairs every wrong answer with its original question in answer order and skips correct or orphaned answers', () => {
        const questions = [minimalMonster({ id: 10 }), minimalMonster({ id: 11 }), minimalMonster({ id: 12 })];
        const answers = [
            answer({ questionId: 10, isCorrect: false }),
            answer({ questionId: 11, isCorrect: true }),
            // The repair item's original question is no longer in the session: nothing to review.
            answer({ questionId: 99, isCorrect: false, isImmediateRepair: true }),
            answer({ questionId: 12, isCorrect: false })
        ];

        const details = deriveWrongDetails(questions, answers);

        expect(details.map(({ answer: wrong, question }) => [wrong.questionId, question.id])).toEqual([[10, 10], [12, 12]]);
        expect(details[0].answer).toBe(answers[0]);
        expect(details[0].question).toBe(questions[0]);
    });
});

describe('activeStoryPackId', () => {
    test('prefers a pack item that was actually answered, packId before contentPackId, over the active pack', () => {
        expect(activeStoryPackId([
            packMonster(1, { contentPackId: GOLDEN_STORY_PACK_ID }),
            packMonster(2, { packId: 'unit-pack-b' })
        ], 'active-pack-c')).toBe(GOLDEN_STORY_PACK_ID);
        expect(activeStoryPackId([packMonster(1, { packId: 'unit-pack-b' })], 'active-pack-c')).toBe('unit-pack-b');
    });

    test('ignores empty or non-string provenance and falls back to the active pack id', () => {
        expect(activeStoryPackId([
            packMonster(1, { packId: '', contentPackId: 7 }),
            packMonster(2, { contentPackId: false })
        ], 'active-pack')).toBe('active-pack');
        expect(activeStoryPackId([minimalMonster()], null)).toBeUndefined();
        expect(activeStoryPackId([])).toBeUndefined();
    });
});

describe('restored storybook progress (P07)', () => {
    const packQuestions = [packMonster(1, { contentPackId: GOLDEN_STORY_PACK_ID }), packMonster(2, { contentPackId: GOLDEN_STORY_PACK_ID })];
    const answersWith = (correct: number, total: number) =>
        Array.from({ length: total }, (_, index) => answer({ questionId: index + 1, isCorrect: index < correct }));

    test('restores pages from correct answers only: 0 correct keeps every page fogged, 6 light all five', () => {
        expect(deriveStoryProgress({ questions: packQuestions, answers: answersWith(0, 6), activePackId: GOLDEN_STORY_PACK_ID }))
            .toMatchObject({ restoredPageCount: 0, totalPages: 5, allRestored: false });
        expect(deriveStoryProgress({ questions: packQuestions, answers: answersWith(4, 6), activePackId: GOLDEN_STORY_PACK_ID }))
            .toMatchObject({ restoredPageCount: 3, totalPages: 5, allRestored: false });
        expect(deriveStoryProgress({ questions: packQuestions, answers: answersWith(6, 6), activePackId: GOLDEN_STORY_PACK_ID }))
            .toMatchObject({ restoredPageCount: 5, totalPages: 5, allRestored: true });
    });

    test('shows the chapter for the merely-active pack and hides it without a chapter-backed pack', () => {
        const plainQuestions = [minimalMonster({ id: 1 }), minimalMonster({ id: 2 })];

        expect(deriveStoryProgress({ questions: plainQuestions, answers: answersWith(2, 2), activePackId: GOLDEN_STORY_PACK_ID }))
            .toMatchObject({ restoredPageCount: 2 });
        expect(deriveStoryProgress({ questions: plainQuestions, answers: answersWith(2, 2), activePackId: null })).toBeNull();
        expect(deriveStoryProgress({ questions: plainQuestions, answers: answersWith(2, 2) })).toBeNull();
    });

    test('an answered pack item wins over the active pack, and an empty session shows no chapter', () => {
        expect(deriveStoryProgress({ questions: packQuestions, answers: answersWith(2, 2), activePackId: MOONLIT_OBSERVATORY_STORY_PACK_ID }))
            .toMatchObject({ chapter: { packId: GOLDEN_STORY_PACK_ID } });
        expect(deriveStoryProgress({ questions: packQuestions, answers: [], activePackId: GOLDEN_STORY_PACK_ID })).toBeNull();
    });
});

describe('evidence state labels', () => {
    test('labels every objective evidence state in both languages, with practice as the fallback', () => {
        const states = ['secured', 'transfer-ready', 'needs-repair', 'practice'];
        expect(states.map((state) => evidenceStateLabel(state, 'en')))
            .toEqual(['Stable', 'Transfer ready', 'Needs repair', 'Practicing']);
        expect(states.map((state) => evidenceStateLabel(state, 'zh')))
            .toEqual(['已稳定', '可迁移', '需修复', '练习中']);
        expect(evidenceStateLabel('something-new', 'en')).toBe('Practicing');
        expect(evidenceStateLabel('something-new', 'zh')).toBe('练习中');
    });
});

describe('session closure tiles', () => {
    const closureAnswer = (overrides: Partial<ClosureAnswer> = {}): ClosureAnswer => ({ isCorrect: true, ...overrides });

    test('an empty session says it is still collecting evidence instead of inventing a judgment', () => {
        expect(buildLearningClosure([], 'en')).toEqual({
            mastered: 'Collecting evidence',
            masteredDetail: 'No interpretable answer evidence yet.',
            bottleneck: 'No clear bottleneck',
            bottleneckDetail: 'No mistake cause signal in this run.',
            nextAction: 'Vocabulary in Context',
            nextActionDetail: 'Start with appropriate support; evidence rules decide whether support can fade or transfer is eligible.'
        });
        expect(buildLearningClosure([], 'zh')).toMatchObject({
            mastered: '还在收集证据',
            bottleneck: '暂无明显瓶颈',
            nextAction: '语境词义'
        });
    });

    test('reports the strongest objective, the most frequent mistake cause, and the weakest objective as next practice', () => {
        const closure = buildLearningClosure([
            closureAnswer({ learningObjectiveId: 'past_tense_basic', isCorrect: true }),
            closureAnswer({ learningObjectiveId: 'past_tense_basic', isCorrect: true }),
            closureAnswer({ learningObjectiveId: 'past_tense_basic', isCorrect: true }),
            closureAnswer({ learningObjectiveId: 'reading_detail', isCorrect: false, causeTag: 'distractor_trap' }),
            closureAnswer({ learningObjectiveId: 'reading_detail', isCorrect: false, causeTag: 'distractor_trap' }),
            closureAnswer({ learningObjectiveId: 'vocab_context_meaning', isCorrect: false, causeTag: 'vocab_meaning' })
        ], 'en');

        expect(closure).toEqual({
            mastered: 'Basic Past Tense',
            masteredDetail: '100% in this encounter; this is not a mastery claim.',
            bottleneck: 'Distractor Trap',
            bottleneckDetail: '2 mistake signals in this run',
            nextAction: 'Reading for Details',
            nextActionDetail: 'Start with appropriate support; evidence rules decide whether support can fade or transfer is eligible.'
        });
    });

    test('only reviewed transfer-independent correct answers are mentioned as transfer evidence', () => {
        const withTransfer = buildLearningClosure([
            closureAnswer({ learningObjectiveId: 'vocab_context_meaning', evidenceStrength: 'transfer-independent' }),
            closureAnswer({ learningObjectiveId: 'vocab_context_meaning' }),
            closureAnswer({ learningObjectiveId: 'vocab_context_meaning', isCorrect: false, evidenceStrength: 'transfer-independent' })
        ], 'en');
        const withoutTransfer = buildLearningClosure([
            closureAnswer({ learningObjectiveId: 'vocab_context_meaning', evidenceStrength: 'independent' }),
            // A delayed or supported correct answer is real evidence, but not transfer evidence.
            closureAnswer({ learningObjectiveId: 'vocab_context_meaning', evidenceStrength: 'delayed-independent' }),
            closureAnswer({ learningObjectiveId: 'vocab_context_meaning', isCorrect: false })
        ], 'en');

        expect(withTransfer.masteredDetail).toBe('67% in this encounter · transfer evidence 1; this is not a mastery claim.');
        expect(withoutTransfer.masteredDetail).toBe('67% in this encounter; this is not a mastery claim.');
    });

    test('singular cause counts are not pluralised, and answers without a cause tag fall back to the weakest objective', () => {
        const single = buildLearningClosure([
            closureAnswer({ learningObjectiveId: 'past_tense_basic', isCorrect: false, causeTag: 'tense_confusion' })
        ], 'en');
        const noCause = buildLearningClosure([
            closureAnswer({ learningObjectiveId: 'past_tense_basic', isCorrect: false }),
            closureAnswer({ learningObjectiveId: 'past_tense_basic' })
        ], 'en');

        expect(single.bottleneckDetail).toBe('1 mistake signal in this run');
        expect(noCause.bottleneck).toBe('Basic Past Tense');
        expect(noCause.bottleneckDetail).toBe('50% accuracy on Basic Past Tense');
    });

    test('renders the same tiles in Chinese', () => {
        const closure = buildLearningClosure([
            closureAnswer({ learningObjectiveId: 'past_tense_basic', evidenceStrength: 'transfer-independent' }),
            closureAnswer({ learningObjectiveId: 'past_tense_basic' }),
            closureAnswer({ learningObjectiveId: 'past_tense_basic' }),
            closureAnswer({ learningObjectiveId: 'reading_detail', isCorrect: false, causeTag: 'distractor_trap' }),
            closureAnswer({ learningObjectiveId: 'reading_detail', isCorrect: false, causeTag: 'distractor_trap' })
        ], 'zh');

        expect(closure).toEqual({
            mastered: '基础过去时',
            masteredDetail: '本轮正确率 100% · 迁移证据 1；这不是掌握结论。',
            bottleneck: '选项干扰',
            bottleneckDetail: '本轮 2 次错因信号',
            nextAction: '阅读细节',
            nextActionDetail: '下次先从合适支架开始，再由证据规则决定是否淡出支持或进入迁移。'
        });
    });

    test('answers without an objective are grouped under the core skill', () => {
        const closure = buildLearningClosure([closureAnswer({}), closureAnswer({})], 'en');

        expect(closure.mastered).toBe('Core English Skill');
        expect(closure.masteredDetail).toBe('100% in this encounter; this is not a mastery claim.');
        expect(closure.nextAction).toBe('Core English Skill');
    });
});

describe('local tactical debrief (offline fallback)', () => {
    const skills: SkillEntry[] = [
        { key: 'past_tense_basic', accuracy: 0.25, attempts: 4 },
        { key: 'vocab_context_meaning', accuracy: 0.75, attempts: 4 },
        { key: 'distractor_trap', accuracy: 1, attempts: 0 }
    ];

    test('names the strongest and weakest practised skills and a labelled local accuracy estimate', () => {
        const debrief = buildLocalDebrief(skills, 'en', 40, 8);

        expect(debrief).toEqual({
            mvp_skill: 'Vocabulary in Context · 75% accuracy',
            weakness: 'Basic Past Tense · 25% accuracy',
            advice: 'Solidify Vocabulary in Context and revisit Basic Past Tense with a few focused reps.',
            mistake_analysis: 'Local estimate puts total accuracy near 50%. When the connection stabilizes, rerun the AI analysis for deeper insight.'
        });
    });

    test('renders the Chinese fallback', () => {
        expect(buildLocalDebrief(skills, 'zh', 40, 8)).toEqual({
            mvp_skill: '语境词义 · 正确率 75%',
            weakness: '基础过去时 · 正确率 25%',
            advice: '巩固 语境词义，并针对 基础过去时 做 2-3 题复习。',
            mistake_analysis: '本地估算总正确率约 50% 。网络恢复后可再次请求 AI 分析。'
        });
    });

    test('falls back to generic wording and never divides by zero when there is no evidence', () => {
        expect(buildLocalDebrief([], 'en', 0, 0)).toEqual({
            mvp_skill: 'N/A',
            weakness: 'N/A',
            advice: 'Solidify core skills and revisit weaker spots with a few focused reps.',
            mistake_analysis: 'Local estimate puts total accuracy near 0%. When the connection stabilizes, rerun the AI analysis for deeper insight.'
        });
        // A skill with zero attempts is not evidence, so with none practised the generic wording is used.
        expect(buildLocalDebrief(skills.filter((entry) => entry.attempts === 0), 'zh', 0, 0).mvp_skill).toBe('暂无数据');
        expect(buildLocalDebrief(skills.filter((entry) => entry.attempts === 0), 'zh', 0, 0).advice)
            .toBe('巩固 基础技能，并针对 薄弱点 做 2-3 题复习。');
    });

    test('is built from skill labels only: no question text, choices or answer details leak into the debrief', () => {
        const debrief = buildLocalDebrief(skills, 'en', 30, 5);

        expect(Object.keys(debrief).sort()).toEqual(['advice', 'mistake_analysis', 'mvp_skill', 'weakness']);
        expect(JSON.stringify(debrief)).not.toMatch(/Synthetic|\?|userChoice|questionId/);
    });
});

describe('mastery deltas for the player profile', () => {
    test('maps each domain\'s average accuracy to +2 / +1 / -1 / 0 and returns 0 for an empty domain', () => {
        expect(calculateMasteryDeltas({ vocab_a: { correct: 9, total: 10 } })).toEqual({ vocab: 2, grammar: 0, reading: 0 });
        expect(calculateMasteryDeltas({ grammar_a: { correct: 3, total: 4 } })).toEqual({ vocab: 0, grammar: 1, reading: 0 });
        expect(calculateMasteryDeltas({ reading_a: { correct: 2, total: 5 } })).toEqual({ vocab: 0, grammar: 0, reading: -1 });
        expect(calculateMasteryDeltas({ reading_a: { correct: 3, total: 5 } })).toEqual({ vocab: 0, grammar: 0, reading: 0 });
        expect(calculateMasteryDeltas({})).toEqual({ vocab: 0, grammar: 0, reading: 0 });
    });

    test('averages across skills in a domain and ignores skills with fewer than two attempts', () => {
        const deltas = calculateMasteryDeltas({
            vocab_a: { correct: 9, total: 10 },
            vocab_b: { correct: 7, total: 10 },
            grammar_one_attempt: { correct: 0, total: 1 },
            reading_a: { correct: 0, total: 3 }
        });

        expect(deltas).toEqual({ vocab: 1, grammar: 0, reading: -1 });
    });

    test('keeps the long-standing rule that keys outside vocab* / grammar* count as reading', () => {
        expect(calculateMasteryDeltas({ past_tense_basic: { correct: 5, total: 6 } }))
            .toEqual({ vocab: 0, grammar: 0, reading: 1 });
    });
});

describe('mission history and study-time payloads', () => {
    const stats = { past_tense_basic: { correct: 3, total: 4 } };

    test('writes exactly the history fields, with accuracy derived from honest correct answers', () => {
        const entry = buildMissionHistoryEntry({
            score: 40,
            totalQuestions: 4,
            context: 'Golden Storybook Session',
            skillStats: stats,
            answers: [answer({ isCorrect: true }), answer({ isCorrect: false }), answer({ isCorrect: true }), answer({ isCorrect: true })]
        });

        expect(entry).toEqual({
            score: 40,
            totalQuestions: 4,
            levelTitle: 'Golden Storybook Session',
            skillStats: stats,
            totalCorrect: 3,
            accuracy: 0.75
        });
        // Privacy: history is a summary; no question text, choices or answer records ride along.
        expect(Object.keys(entry).sort()).toEqual(['accuracy', 'levelTitle', 'score', 'skillStats', 'totalCorrect', 'totalQuestions']);
    });

    test('uses only the first line of the context, capped at 60 characters, and a fixed title for standard missions', () => {
        expect(buildMissionHistoryEntry({ score: 0, totalQuestions: 0, context: 'Unit Pack: Clockwork\nsecond line\nthird', skillStats: {}, answers: [] }).levelTitle)
            .toBe('Unit Pack: Clockwork');
        expect(buildMissionHistoryEntry({ score: 0, totalQuestions: 0, context: 'x'.repeat(80), skillStats: {}, answers: [] }).levelTitle)
            .toBe('x'.repeat(60));
        expect(buildMissionHistoryEntry({ score: 0, totalQuestions: 0, context: '   ', skillStats: {}, answers: [] }).levelTitle)
            .toBe('Custom Mission');
        expect(buildMissionHistoryEntry({ score: 0, totalQuestions: 0, context: undefined, skillStats: {}, answers: [] }).levelTitle)
            .toBe('Custom Mission');
    });

    test('reports zero accuracy for an empty session instead of NaN', () => {
        expect(buildMissionHistoryEntry({ score: 0, totalQuestions: 0, context: '', skillStats: {}, answers: [] }).accuracy).toBe(0);
    });

    test('credits at least one study minute and rounds a short session honestly', () => {
        expect(missionStudyMinutes(0)).toBe(1);
        expect(missionStudyMinutes(4)).toBe(2);
        expect(missionStudyMinutes(6)).toBe(2);
        expect(missionStudyMinutes(10)).toBe(4);
    });
});

describe('Evidence Expedition encounter report model', () => {
    const summary: LearningRunSummary = {
        encountersCompleted: 3,
        correct: 5,
        total: 8,
        hintUses: 1,
        supportedAttempts: 3,
        independentAttempts: 4,
        delayedAttempts: 1,
        transferAttempts: 2,
        repairAttempts: 1,
        highConfidenceErrors: 0,
        nextStep: 'review',
        boundary: 'Synthetic boundary sentence.'
    };
    const run = (overrides: Partial<Pick<LearningRunState, 'phase' | 'summary' | 'completedNodeIds'>> = {}) => ({
        phase: 'route' as const,
        summary: null,
        completedNodeIds: ['node-a'],
        stages: [{}, {}, {}],
        ...overrides
    });

    test('counts correct, supported, independent and repair answers for the encounter metrics', () => {
        expect(summarizeEncounterAnswers([
            answer({ isCorrect: true, evidenceStrength: 'supported' }),
            answer({ isCorrect: true, evidenceStrength: 'independent' }),
            answer({ isCorrect: false, isImmediateRepair: true }),
            answer({ isCorrect: false, assessmentRole: 'immediate-repair', evidenceStrength: 'no-credit' }),
            answer({ isCorrect: true, evidenceStrength: 'delayed-independent' })
        ])).toEqual({ total: 5, correct: 3, supported: 1, independent: 1, repairs: 2 });
        expect(summarizeEncounterAnswers([])).toEqual({ total: 0, correct: 0, supported: 0, independent: 0, repairs: 0 });
    });

    test('an encounter in progress keeps the learner on the report until evidence is saved', () => {
        expect(buildLearningRunReportModel({ run: run({ phase: 'encounter' }), isZh: false, evidenceSaved: true }))
            .toMatchObject({ complete: false, canContinue: false, actionLabel: 'Return to expedition map', title: 'Encounter complete' });
        expect(buildLearningRunReportModel({ run: run(), isZh: false, evidenceSaved: false }).canContinue).toBe(false);
        expect(buildLearningRunReportModel({ run: run(), isZh: false, evidenceSaved: true }).canContinue).toBe(true);
    });

    test('route and abandoned phases offer the map, the strategy phase offers the next strategy', () => {
        for (const phase of ['route', 'abandoned'] as const) {
            expect(buildLearningRunReportModel({ run: run({ phase }), isZh: false, evidenceSaved: true }).actionLabel)
                .toBe('Return to expedition map');
            expect(buildLearningRunReportModel({ run: run({ phase }), isZh: true, evidenceSaved: true }).actionLabel)
                .toBe('返回远征地图');
        }
        expect(buildLearningRunReportModel({ run: run({ phase: 'strategy' }), isZh: false, evidenceSaved: true }).actionLabel)
            .toBe('Choose next strategy');
        expect(buildLearningRunReportModel({ run: run({ phase: 'strategy' }), isZh: true, evidenceSaved: true }).actionLabel)
            .toBe('选择下一步策略');
    });

    test('a finished run shows the run\'s own honest boundary and the finish action', () => {
        expect(buildLearningRunReportModel({ run: run({ phase: 'complete', summary, completedNodeIds: ['a', 'b', 'c'] }), isZh: false, evidenceSaved: true }))
            .toEqual({
                complete: true,
                canContinue: true,
                actionLabel: 'Save evidence and finish expedition',
                title: 'Expedition complete',
                description: 'Synthetic boundary sentence.',
                routeStatus: 'All three route stages are complete.'
            });
        expect(buildLearningRunReportModel({ run: run({ phase: 'complete', summary }), isZh: true, evidenceSaved: true }))
            .toMatchObject({
                actionLabel: '保存证据并结束远征',
                title: '本次远征完成',
                description: '游戏进度已完成；掌握仍需要跨时间、符合条件的独立、延迟与迁移证据。'
            });
    });

    test('an unfinished encounter states that it is recorded locally and does not prove mastery', () => {
        const model = buildLearningRunReportModel({ run: run({ phase: 'route', completedNodeIds: ['a'] }), isZh: false, evidenceSaved: true });

        expect(model.complete).toBe(false);
        expect(model.description).toBe('This encounter is recorded locally to adapt the route. It does not prove mastery by itself.');
        expect(model.routeStatus).toBe('1/3 encounters complete');
        expect(buildLearningRunReportModel({ run: run(), isZh: true, evidenceSaved: true }).description)
            .toBe('本轮作答已在本机记录，用于调整路线；它不会单独证明掌握。');
        expect(buildLearningRunReportModel({ run: run(), isZh: true, evidenceSaved: true }).routeStatus).toBe('1/3 个遭遇已完成');
    });

    test('the route status announces that evidence is still saving before it announces progress', () => {
        expect(buildLearningRunReportModel({ run: run(), isZh: false, evidenceSaved: false }).routeStatus).toBe('Saving local evidence…');
        expect(buildLearningRunReportModel({ run: run({ phase: 'complete', summary }), isZh: true, evidenceSaved: false }).routeStatus)
            .toBe('正在保存本地证据…');
    });

    test('a complete phase without a summary is not presented as a finished expedition', () => {
        expect(buildLearningRunReportModel({ run: run({ phase: 'complete', summary: null }), isZh: false, evidenceSaved: true }))
            .toMatchObject({ complete: false, actionLabel: 'Return to expedition map', title: 'Encounter complete' });
    });
});
