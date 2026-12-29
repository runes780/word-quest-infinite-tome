import type { LearningEvent } from '@/db/db';
import type { GuardianDashboardViewModel } from './guardianDashboard';
import { LEARNING_OBJECTIVES, type LearningObjectiveId } from './learningObjectives';
import { gremlinForObjective } from './gremlins';
import {
    COACHING_ACCURACY_SAMPLE_FLOOR,
    COACHING_CARD_COPY,
    COACHING_DEFAULT_LIMIT,
    COACHING_EVIDENCE_WINDOW_DAYS,
    COACHING_FALLBACK_ORDER,
    COACHING_NOTE_COPY,
    COACHING_PRIORITY_WEIGHTS,
    COACHING_RECENT_SLIP_DAYS,
    EDUCATOR_COACHING_SCRIPTS,
    coachingScriptView,
    fillCoachingTemplate,
    getCoachingScript,
    rankCoachingObjectives,
    selectPriorityCoachingScripts,
    type CoachingEventLike,
    type CoachingMistakeLike,
    type CoachingObjectiveRowLike,
    type CoachingPickReason,
    type CoachingPrioritySummary,
    type CoachingSkillRowLike
} from './educatorCoachingScripts';

const NOW = Date.UTC(2026, 2, 29, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => NOW - days * DAY;

/** Every string a value carries, with its key path, so the lint sees keys and values together. */
function collectStrings(value: unknown, path = '$'): Array<{ path: string; text: string }> {
    if (typeof value === 'string') return [{ path, text: value }];
    if (Array.isArray(value)) return value.flatMap((item, index) => collectStrings(item, `${path}[${index}]`));
    if (value && typeof value === 'object') {
        return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => collectStrings(child, `${path}.${key}`));
    }
    return [];
}

const allScriptStrings = () => EDUCATOR_COACHING_SCRIPTS.flatMap((script) => collectStrings(script, `script.${script.objectiveId}`));
const allCopyStrings = () => [
    ...collectStrings(COACHING_CARD_COPY.en, 'card.en'),
    ...collectStrings(COACHING_CARD_COPY.zh, 'card.zh'),
    ...collectStrings(COACHING_NOTE_COPY.en, 'note.en'),
    ...collectStrings(COACHING_NOTE_COPY.zh, 'note.zh')
];

// ---- Builders -------------------------------------------------------------------------------------

const row = (objectiveId: string, overrides: Partial<CoachingObjectiveRowLike> = {}): CoachingObjectiveRowLike => ({
    objectiveId,
    state: 'learning',
    evidenceStatus: 'developing',
    attempts: 0,
    correct: 0,
    ...overrides
});

const mistake = (skillTag?: string | null, mentorCauseTag?: string | null): CoachingMistakeLike => ({ skillTag, mentorCauseTag });

type EventOverrides = Partial<CoachingEventLike> & { timestamp?: number; causeTag?: string };

const answer = (objectiveId: string, overrides: EventOverrides = {}): CoachingEventLike => ({
    eventType: 'answer',
    learningObjectiveId: objectiveId,
    evidenceStrength: 'independent',
    result: 'correct',
    timestamp: daysAgo(2),
    ...overrides
});

const slip = (objectiveId: string, days = 2): CoachingEventLike =>
    answer(objectiveId, { result: 'wrong', evidenceStrength: 'supported', timestamp: daysAgo(days) });

const skill = (skillTag: string, correct: number, total: number): CoachingSkillRowLike => ({ skill: skillTag, accuracy: total > 0 ? correct / total : 0, correct, total });

const ids = (scripts: readonly { objectiveId: string }[]) => scripts.map((script) => script.objectiveId);

const reasonsOf = (summary: CoachingPrioritySummary, objectiveId: string): readonly CoachingPickReason[] =>
    rankCoachingObjectives(summary, NOW).find((signal) => signal.objectiveId === objectiveId)?.reasons ?? [];

function learningObjectiveBar(objectiveId: LearningObjectiveId): number {
    const objective = LEARNING_OBJECTIVES.find((entry) => entry.objectiveId === objectiveId);
    if (!objective) throw new Error(`unknown objective ${objectiveId}`);
    return objective.masteryThreshold.accuracy;
}

// ---- The scripts ----------------------------------------------------------------------------------

describe('EDUCATOR_COACHING_SCRIPTS', () => {
    test('covers every canonical objective exactly once, so a new catalog objective cannot silently miss its script', () => {
        const catalog = LEARNING_OBJECTIVES.map((objective) => objective.objectiveId).sort();
        const covered = ids(EDUCATOR_COACHING_SCRIPTS).sort();
        expect(covered).toEqual(catalog);
        expect(new Set(covered).size).toBe(covered.length);
        expect(covered).toHaveLength(7);
    });

    test('pairs each script with the Gremlin that owns its objective', () => {
        EDUCATOR_COACHING_SCRIPTS.forEach((script) => {
            expect(script.gremlinId).toBe(gremlinForObjective(script.objectiveId)?.id);
        });
        expect(getCoachingScript('reading_detail')?.gremlinId).toBe('fog-clue');
        expect(getCoachingScript('reading_inference')?.gremlinId).toBe('fog-clue');
        expect(getCoachingScript('past_tense_basic')?.gremlinId).toBe('clock-thief');
    });

    test('every script is complete in both languages, with matching, non-placeholder steps', () => {
        const latin = /[A-Za-z]{3,}/;
        const cjk = /[\u3400-\u9fff]/;
        const problems: string[] = [];
        EDUCATOR_COACHING_SCRIPTS.forEach((script) => {
            const fields: Record<string, string> = {
                activityTitleEn: script.activityTitleEn,
                activityTitleZh: script.activityTitleZh,
                materialsEn: script.materialsEn,
                materialsZh: script.materialsZh,
                twoMinuteActivityEn: script.twoMinuteActivityEn,
                twoMinuteActivityZh: script.twoMinuteActivityZh,
                sayThisInsteadEn: script.sayThisInsteadEn,
                sayThisInsteadZh: script.sayThisInsteadZh,
                watchForEn: script.watchForEn,
                watchForZh: script.watchForZh
            };
            Object.entries(fields).forEach(([field, text]) => {
                if (!text || !text.trim()) problems.push(`${script.objectiveId}.${field} is empty`);
                if (/^\s+|\s+$/.test(text)) problems.push(`${script.objectiveId}.${field} has stray whitespace`);
                if (/\{[^}]*\}/.test(text)) problems.push(`${script.objectiveId}.${field} has an unfilled placeholder`);
                if (field.endsWith('En') && !latin.test(text)) problems.push(`${script.objectiveId}.${field} is not English: ${text}`);
                if (field.endsWith('Zh') && !cjk.test(text)) problems.push(`${script.objectiveId}.${field} is not Chinese: ${text}`);
                if (field.endsWith('En') && cjk.test(text)) problems.push(`${script.objectiveId}.${field} mixes Chinese into the English copy: ${text}`);
            });
            if (script.stepsEn.length < 2 || script.stepsEn.length > 4) problems.push(`${script.objectiveId} needs 2–4 steps (has ${script.stepsEn.length})`);
            if (script.stepsZh.length !== script.stepsEn.length) problems.push(`${script.objectiveId} step counts differ between languages`);
            script.stepsEn.forEach((step, index) => {
                if (step.trim().length <= 8) problems.push(`${script.objectiveId} step ${index + 1} EN is too short`);
                if (!latin.test(step) || cjk.test(step)) problems.push(`${script.objectiveId} step ${index + 1} EN is not English: ${step}`);
            });
            script.stepsZh.forEach((step, index) => {
                if (step.trim().length <= 8) problems.push(`${script.objectiveId} step ${index + 1} ZH is too short`);
                if (!cjk.test(step)) problems.push(`${script.objectiveId} step ${index + 1} ZH is not Chinese: ${step}`);
            });
        });
        expect([...new Set(problems)]).toEqual([]);
    });

    test('the gentle replacement for "wrong!" is exactly one question, in both languages', () => {
        const problems: string[] = [];
        EDUCATOR_COACHING_SCRIPTS.forEach((script) => {
            if (!script.sayThisInsteadEn.endsWith('?')) problems.push(`${script.objectiveId} EN does not end with a question mark`);
            if (!script.sayThisInsteadZh.endsWith('？')) problems.push(`${script.objectiveId} ZH does not end with a question mark`);
            // One question mark: one gentle question, not an interrogation.
            if ((script.sayThisInsteadEn.match(/\?/g) ?? []).length !== 1) problems.push(`${script.objectiveId} EN asks more than one question`);
            if ((script.sayThisInsteadZh.match(/？/g) ?? []).length !== 1) problems.push(`${script.objectiveId} ZH asks more than one question`);
        });
        expect(problems).toEqual([]);
    });

    test('every activity is screen-free and short enough to scan on a phone', () => {
        const screenEn = /\b(screens?|apps?|tablet|phone|video|online|website|internet|youtube|click|tap)\b/i;
        const screenZh = /屏幕|手机|平板|视频|在线|网页|网络|点击|点按/;
        const problems: string[] = [];
        EDUCATOR_COACHING_SCRIPTS.forEach((script) => {
            const en = [script.materialsEn, script.twoMinuteActivityEn, ...script.stepsEn].join('\n');
            const zh = [script.materialsZh, script.twoMinuteActivityZh, ...script.stepsZh].join('\n');
            if (screenEn.test(en)) problems.push(`${script.objectiveId} EN mentions a screen: ${en.match(screenEn)?.[0]}`);
            if (screenZh.test(zh)) problems.push(`${script.objectiveId} ZH mentions a screen: ${zh.match(screenZh)?.[0]}`);
            if (script.twoMinuteActivityEn.length > 260) problems.push(`${script.objectiveId} twoMinuteActivityEn is ${script.twoMinuteActivityEn.length} chars`);
            if (script.twoMinuteActivityZh.length > 160) problems.push(`${script.objectiveId} twoMinuteActivityZh is ${script.twoMinuteActivityZh.length} chars`);
            script.stepsEn.forEach((step, index) => { if (step.length > 260) problems.push(`${script.objectiveId} step ${index + 1} EN is ${step.length} chars`); });
            script.stepsZh.forEach((step, index) => { if (step.length > 170) problems.push(`${script.objectiveId} step ${index + 1} ZH is ${step.length} chars`); });
        });
        expect([...new Set(problems)]).toEqual([]);
    });

    test('getCoachingScript resolves only canonical ids', () => {
        expect(getCoachingScript('past_tense_basic')?.gremlinId).toBe('clock-thief');
        expect(getCoachingScript('past_simple')).toBeUndefined();
        expect(getCoachingScript('')).toBeUndefined();
        expect(getCoachingScript(null)).toBeUndefined();
        expect(getCoachingScript(undefined)).toBeUndefined();
    });

    test('coachingScriptView localises every field and names the skill and Gremlin from the catalogs', () => {
        const script = getCoachingScript('preposition_place_time');
        if (!script) throw new Error('missing script');
        expect(coachingScriptView(script)).toEqual({
            objectiveId: 'preposition_place_time',
            objectiveTitle: 'Place and Time Prepositions',
            gremlinName: 'Signpost Gremlin',
            glyph: 'in/on/at',
            accentHex: '#E69F00',
            activityTitle: script.activityTitleEn,
            materials: script.materialsEn,
            twoMinuteActivity: script.twoMinuteActivityEn,
            steps: script.stepsEn,
            sayThisInstead: script.sayThisInsteadEn,
            watchFor: script.watchForEn
        });
        expect(coachingScriptView(script, 'zh')).toEqual({
            objectiveId: 'preposition_place_time',
            objectiveTitle: '时间/地点介词',
            gremlinName: '迷路路标怪',
            glyph: 'in/on/at',
            accentHex: '#E69F00',
            activityTitle: script.activityTitleZh,
            materials: script.materialsZh,
            twoMinuteActivity: script.twoMinuteActivityZh,
            steps: script.stepsZh,
            sayThisInstead: script.sayThisInsteadZh,
            watchFor: script.watchForZh
        });
    });
});

// ---- Language lint: calm, plain, non-judgemental, zero PII -----------------------------------------

describe('coaching copy language lint (EN + ZH)', () => {
    // Researcher and dashboard vocabulary a busy guardian does not need. Skill names come from the catalog
    // (`objectiveTitle`), never from this copy.
    const JARGON_EN = /\b(objectives?|scaffolds?|scaffolding|evidence|fsrs|srs|spaced repetition|mastery|metacognitive|metacognition|zpd|pedagogy|pedagogical|retrieval|interleaving|formative|summative|diagnostic|criterion|rubric|taxonomy|heuristic|intervention|deficit|proficiency|benchmark|baseline|percentile|latency|telemetry|calibration|transfer|recall|assessment|inference|infer|inferring|measurement|no-credit)\b/i;
    const JARGON_ZH = /目标|支架|元认知|教学法|提取练习|检索|迁移|形成性|总结性|诊断|量表|基准|百分位|延迟|测量|评估|测评/;
    // Shaming, diagnosing, or high-stakes vocabulary (a superset of the Family Learning Note's own lists).
    const SHAME_EN = /\b(wrong|wrongly|fail|fails|failed|failing|failure|mistake|mistakes|error|errors|lazy|careless|carelessly|poor|poorly|weak|weakness|bad|badly|terrible|awful|hopeless|behind|struggle|struggles|struggled|struggling|can't|cannot|doesn't understand|don't understand|should know|slow|slowly|disabled|disability|disorder|diagnose|diagnosed|diagnosis|dyslexia|dyslexic|adhd|autism|autistic|special needs|delay|delayed|impaired|impairment|remedial|below level|low level|verdict|grade|grades|graded|score|scores|ability|abilities|mastered|passed|below average|above average|dumb|stupid)\b/i;
    const SHAME_ZH = /错误|错题|答错|做错|不会|不行|很差|太差|落后|薄弱|粗心|懒惰|偷懒|能力|水平|障碍|多动|自闭|缺陷|迟缓|特殊|不及格|通过|成绩|分数|等级|排名|掌握|笨|差生|学渣|诊断|失望|责备/;
    // Zero PII: no addresses, no phone-like digit runs, and no person names in the example sentences.
    const PII = /[\w.+-]+@[\w-]+\.[\w.-]+|\d{7,}|\b(Mia|Leo|Alice|Bob|Smith|Jones)\b/;
    // The Family Learning Note's own lists (`longitudinalTrajectory.test.ts`): whatever lands on paper must clear them too.
    const EN_HIGH_STAKES = /\b(grade|grades|graded|percentile|percentiles|rank|ranking|ranked|score|scores|ability|abilities|mastered|mastery|passed|failed|failing|below average|above average)\b/i;
    const ZH_HIGH_STAKES = /成绩|分数|等级|排名|能力|掌握|不及格|通过/;

    const lint = (entries: Array<{ path: string; text: string }>): string[] => entries.flatMap(({ path, text }) => [
        ...(JARGON_EN.test(text) ? [`jargon: ${path}: ${text.match(JARGON_EN)?.[0]} in "${text}"`] : []),
        ...(JARGON_ZH.test(text) ? [`jargon: ${path}: ${text.match(JARGON_ZH)?.[0]} in "${text}"`] : []),
        ...(SHAME_EN.test(text) ? [`shame/high-stakes: ${path}: ${text.match(SHAME_EN)?.[0]} in "${text}"`] : []),
        ...(SHAME_ZH.test(text) ? [`shame/high-stakes: ${path}: ${text.match(SHAME_ZH)?.[0]} in "${text}"`] : []),
        ...(EN_HIGH_STAKES.test(text) ? [`high-stakes (note list): ${path}: ${text.match(EN_HIGH_STAKES)?.[0]} in "${text}"`] : []),
        ...(ZH_HIGH_STAKES.test(text) ? [`high-stakes (note list): ${path}: ${text.match(ZH_HIGH_STAKES)?.[0]} in "${text}"`] : []),
        ...(PII.test(text) ? [`PII: ${path}: ${text}`] : [])
    ]);

    test('no script string carries jargon, shaming, diagnostic or high-stakes words, or PII', () => {
        expect([...new Set(lint(allScriptStrings()))]).toEqual([]);
    });

    test('the card and note copy pass the same lint, and both languages share one shape and the same placeholders', () => {
        expect([...new Set(lint(allCopyStrings()))]).toEqual([]);

        const en = collectStrings(COACHING_CARD_COPY.en);
        const zh = collectStrings(COACHING_CARD_COPY.zh);
        expect(zh.map((entry) => entry.path)).toEqual(en.map((entry) => entry.path));
        const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
        en.forEach((entry, index) => expect(placeholders(zh[index].text)).toEqual(placeholders(entry.text)));
        expect(collectStrings(COACHING_NOTE_COPY.zh).map((entry) => entry.path)).toEqual(collectStrings(COACHING_NOTE_COPY.en).map((entry) => entry.path));
    });

    test('what can land on the Family Learning Note (the question and the clue) clears the note\'s own lists', () => {
        const onPaper = allScriptStrings().filter((entry) => /\.sayThisInstead|\.watchFor/.test(entry.path));
        expect(onPaper.length).toBeGreaterThan(0);
        onPaper.forEach(({ path, text }) => {
            expect(`${path}: ${text}`).not.toMatch(EN_HIGH_STAKES);
            expect(`${path}: ${text}`).not.toMatch(ZH_HIGH_STAKES);
        });
    });

    test('the lint itself catches what it is meant to catch', () => {
        expect(lint([{ path: '$.x', text: 'The objective needs scaffolding and more retrieval practice.' }]).join('\n')).toContain('jargon');
        expect(lint([{ path: '$.x', text: 'That was wrong! You keep failing.' }]).join('\n')).toContain('shame');
        expect(lint([{ path: '$.x', text: '可能存在阅读障碍，建议诊断。' }]).join('\n')).toContain('shame');
        expect(lint([{ path: '$.x', text: '他的掌握程度低于平均水平。' }]).join('\n')).toContain('high-stakes');
        expect(lint([{ path: '$.x', text: 'Contact mia@example.com or 13800000000.' }]).join('\n')).toContain('PII');
        expect(lint([{ path: '$.x', text: 'Put your finger on the proving sentence.' }, { path: '$.y', text: '先别急着纠正，试着问' }])).toEqual([]);
    });

    test('fillCoachingTemplate fills every placeholder once and leaves unknown keys alone', () => {
        expect(fillCoachingTemplate('{count} slip(s) ({week} this week) {missing}', { count: 2, week: 1 })).toBe('2 slip(s) (1 this week) {missing}');
        expect(fillCoachingTemplate('no placeholders', {})).toBe('no placeholders');
    });
});

// ---- rankCoachingObjectives ------------------------------------------------------------------------

describe('rankCoachingObjectives', () => {
    test('is total: null, undefined and malformed input rank nothing and never throw', () => {
        expect(rankCoachingObjectives(null, NOW)).toEqual([]);
        expect(rankCoachingObjectives(undefined, NOW)).toEqual([]);
        expect(rankCoachingObjectives({}, NOW)).toEqual([]);
        expect(rankCoachingObjectives({
            history: { skills: null },
            mistakes: null,
            objectiveMastery: { byObjective: [null, {}, row('not_an_objective')] },
            learningEvents: [null, {}, { eventType: 'answer', timestamp: 'soon' }]
        } as unknown as CoachingPrioritySummary, NOW)).toEqual([]);
        expect(rankCoachingObjectives({ objectiveMastery: { byObjective: [] } }, Number.NaN)).toEqual([]);
        expect(rankCoachingObjectives({ mistakes: [mistake('past_tense:regular_ed')] }, Number.NaN)).toHaveLength(1);
    });

    test('counts open notebook rows (+3 each), mapping by skill tag or by a cause tag with a single owner, and never reads question text', () => {
        const summary: CoachingPrioritySummary = {
            mistakes: [
                mistake('past_tense:regular_ed'),
                mistake('cause_effect'),
                // Fog-Clue owns two objectives, so a bare cause tag cannot say which one: ignored.
                mistake(undefined, 'inference_gap'),
                mistake(undefined, 'tense_confusion'),
                // Clock-Thief owns `distractor_trap` (Red-Team P1-5), while an unknown cause tag is ignored.
                mistake('some_unknown_tag', 'distractor_trap'),
                mistake('some_unknown_tag', 'unmapped_cause'),
                // A real notebook row carries question text and answers; the selector must never read them.
                { ...mistake('preposition_time:at'), questionText: 'SYNTHETIC-QUESTION-SENTINEL', wrongAnswer: 'SYNTHETIC-ANSWER-SENTINEL' } as unknown as CoachingMistakeLike
            ]
        };
        const ranked = rankCoachingObjectives(summary, NOW);
        expect(ranked.map((signal) => [signal.objectiveId, signal.score, signal.openMistakes, signal.reasons])).toEqual([
            ['past_tense_basic', 9, 3, ['open-mistakes']],
            ['preposition_place_time', 3, 1, ['open-mistakes']],
            ['reading_inference', 3, 1, ['open-mistakes']]
        ]);
        expect(JSON.stringify(ranked)).not.toContain('SYNTHETIC');
    });

    test('a mastery row that is still being practised adds +2; a retained row is left alone', () => {
        const summary: CoachingPrioritySummary = {
            objectiveMastery: {
                byObjective: [
                    row('present_simple', { state: 'learning' }),
                    row('reading_detail', { state: 'new', attempts: 2, correct: 2 }),
                    row('vocab_context_meaning', { state: 'new', attempts: 0 }),
                    row('reading_inference', { state: 'consolidated', evidenceStatus: 'developing', attempts: 6, correct: 5 }),
                    row('pronoun_reference', { state: 'mastered', evidenceStatus: 'retained', attempts: 12, correct: 11 })
                ]
            }
        };
        const ranked = rankCoachingObjectives(summary, NOW);
        expect(ranked.map((signal) => signal.objectiveId).sort()).toEqual(['present_simple', 'reading_detail']);
        ranked.forEach((signal) => expect(signal.reasons).toEqual(['needs-practice']));
        ranked.forEach((signal) => expect(signal.score).toBe(COACHING_PRIORITY_WEIGHTS.needsPractice));
    });

    test('accuracy under the objective’s own bar adds +2, but only from two answers on; history skill rows speak only when no mastery row has enough answers', () => {
        const bar = learningObjectiveBar('present_simple');
        const under = Math.floor(bar * 10) - 1; // 7 of 10 is under the 0.8 bar
        expect(bar).toBe(0.8);
        const summary: CoachingPrioritySummary = {
            objectiveMastery: {
                byObjective: [
                    row('present_simple', { state: 'consolidated', evidenceStatus: 'developing', attempts: 10, correct: under }),
                    row('past_tense_basic', { state: 'consolidated', evidenceStatus: 'developing', attempts: 10, correct: 9 }),
                    row('reading_detail', { state: 'consolidated', evidenceStatus: 'developing', attempts: 1, correct: 0 }),
                    // A mastery row with enough answers wins over the history row for the same objective.
                    row('vocab_context_meaning', { state: 'consolidated', evidenceStatus: 'developing', attempts: 4, correct: 4 })
                ]
            },
            history: {
                skills: [
                    skill('preposition_time:at', 3, 10),
                    skill('vocab_context_meaning', 1, 5),
                    skill('reading_comprehension', 0, 1),
                    skill('some_unknown_tag', 0, 9)
                ]
            }
        };
        const ranked = rankCoachingObjectives(summary, NOW);
        expect(ranked.map((signal) => signal.objectiveId).sort()).toEqual(['preposition_place_time', 'present_simple']);
        expect(ranked.find((signal) => signal.objectiveId === 'present_simple')).toMatchObject({
            reasons: ['low-accuracy'], accuracy: under / 10, accuracyCorrect: under, accuracyAttempts: 10, independentAccuracy: null
        });
        expect(ranked.find((signal) => signal.objectiveId === 'preposition_place_time')).toMatchObject({
            reasons: ['low-accuracy'], accuracy: 0.3, accuracyCorrect: 3, accuracyAttempts: 10
        });
    });

    test('no-hint accuracy under the bar adds +2 only from three no-hint answers on; supported answers are never read as no-hint', () => {
        expect(COACHING_ACCURACY_SAMPLE_FLOOR).toBe(3);
        const threeLow: CoachingPrioritySummary = {
            learningEvents: [
                answer('past_tense_basic', { timestamp: daysAgo(20) }),
                answer('past_tense_basic', { result: 'wrong', timestamp: daysAgo(10) }),
                answer('past_tense_basic', { result: 'wrong', timestamp: daysAgo(3) }),
                // Supported answers never count towards no-hint accuracy (they do count as slips).
                answer('past_tense_basic', { result: 'wrong', evidenceStrength: 'supported', timestamp: daysAgo(1) })
            ]
        };
        expect(rankCoachingObjectives(threeLow, NOW)).toEqual([{
            objectiveId: 'past_tense_basic',
            score: COACHING_PRIORITY_WEIGHTS.lowIndependentAccuracy + COACHING_PRIORITY_WEIGHTS.recentSlipCap,
            reasons: ['low-independent-accuracy', 'recent-slips'],
            openMistakes: 0,
            recentSlips: 3,
            recentSlipsThisWeek: 2,
            accuracy: null,
            accuracyCorrect: 0,
            accuracyAttempts: 0,
            independentAccuracy: 1 / 3,
            independentCorrect: 1,
            independentAttempts: 3
        }]);

        // Two no-hint answers are below the floor: no accuracy is read.
        const tooFew: CoachingPrioritySummary = { learningEvents: [answer('past_tense_basic', { result: 'wrong' }), answer('past_tense_basic', { result: 'wrong' })] };
        expect(reasonsOf(tooFew, 'past_tense_basic')).toEqual(['recent-slips']);
        expect(rankCoachingObjectives(tooFew, NOW)[0].independentAccuracy).toBeNull();

        // 4 of 5 no-hint answers correct is at the 0.8 bar for past tense: not low.
        const holding: CoachingPrioritySummary = {
            learningEvents: [answer('past_tense_basic'), answer('past_tense_basic'), answer('past_tense_basic'), answer('past_tense_basic'), answer('past_tense_basic', { result: 'wrong' })]
        };
        expect(reasonsOf(holding, 'past_tense_basic')).toEqual(['recent-slips']);
        expect(rankCoachingObjectives(holding, NOW)[0].independentAccuracy).toBe(0.8);
    });

    test('slips: +2 each in the last 7 days, +1 each older inside the 4-week window, capped at +4; outside or future-dated answers are not evidence', () => {
        expect(COACHING_EVIDENCE_WINDOW_DAYS).toBe(28);
        expect(COACHING_RECENT_SLIP_DAYS).toBe(7);
        const summary: CoachingPrioritySummary = {
            learningEvents: [
                slip('reading_inference', 1), slip('reading_inference', 6), slip('reading_inference', 8), slip('reading_inference', 27),
                slip('reading_detail', 28), slip('reading_detail', 40), slip('reading_detail', -1),
                slip('pronoun_reference', 5),
                // Not a qualifying answer, or no canonical objective: ignored.
                answer('pronoun_reference', { eventType: 'hint', result: 'wrong', timestamp: daysAgo(1) }),
                answer('not_an_objective', { result: 'wrong', timestamp: daysAgo(1) }),
                { eventType: 'answer', evidenceStrength: 'supported', result: 'wrong', timestamp: daysAgo(1) }
            ]
        };
        expect(rankCoachingObjectives(summary, NOW).map((signal) => [signal.objectiveId, signal.score, signal.recentSlips, signal.recentSlipsThisWeek])).toEqual([
            ['reading_inference', 4, 4, 2],
            ['pronoun_reference', 2, 1, 1]
        ]);
    });

    test('a retained objective is left alone unless something direct (a notebook row, a slip, low no-hint accuracy) points at it', () => {
        const retained: CoachingObjectiveRowLike = row('reading_detail', { state: 'mastered', evidenceStatus: 'retained', attempts: 12, correct: 11 });
        expect(rankCoachingObjectives({ objectiveMastery: { byObjective: [retained] } }, NOW)).toEqual([]);
        expect(rankCoachingObjectives({ objectiveMastery: { byObjective: [retained] }, history: { skills: [skill('reading_detail:location', 1, 4)] } }, NOW)).toEqual([]);
        expect(rankCoachingObjectives({ objectiveMastery: { byObjective: [retained] }, mistakes: [mistake('reading_detail:location')] }, NOW).map((signal) => signal.reasons)).toEqual([['open-mistakes']]);
        expect(rankCoachingObjectives({ objectiveMastery: { byObjective: [retained] }, learningEvents: [slip('reading_detail')] }, NOW).map((signal) => signal.reasons)).toEqual([['recent-slips']]);
        expect(rankCoachingObjectives({
            objectiveMastery: { byObjective: [retained] },
            learningEvents: [answer('reading_detail', { result: 'wrong' }), answer('reading_detail', { result: 'wrong' }), answer('reading_detail', { result: 'wrong' })]
        }, NOW).map((signal) => signal.reasons)).toEqual([['low-independent-accuracy', 'recent-slips']]);
    });

    test('the score is the plain sum of the published weights', () => {
        const summary: CoachingPrioritySummary = {
            objectiveMastery: { byObjective: [row('past_tense_basic', { state: 'learning', evidenceStatus: 'developing', attempts: 6, correct: 3 })] },
            mistakes: [mistake('past_tense:regular_ed'), mistake(undefined, 'tense_confusion')],
            learningEvents: [
                slip('past_tense_basic', 2), slip('past_tense_basic', 2), slip('past_tense_basic', 2),
                answer('past_tense_basic', { result: 'wrong', timestamp: daysAgo(5) }),
                answer('past_tense_basic', { result: 'wrong', timestamp: daysAgo(15) }),
                answer('past_tense_basic', { result: 'correct', timestamp: daysAgo(15) })
            ]
        };
        expect(rankCoachingObjectives(summary, NOW)).toEqual([{
            objectiveId: 'past_tense_basic',
            score: 2 * COACHING_PRIORITY_WEIGHTS.openMistake
                + COACHING_PRIORITY_WEIGHTS.needsPractice
                + COACHING_PRIORITY_WEIGHTS.lowAccuracy
                + COACHING_PRIORITY_WEIGHTS.lowIndependentAccuracy
                + COACHING_PRIORITY_WEIGHTS.recentSlipCap,
            reasons: ['open-mistakes', 'needs-practice', 'low-accuracy', 'low-independent-accuracy', 'recent-slips'],
            openMistakes: 2,
            recentSlips: 5,
            recentSlipsThisWeek: 4,
            accuracy: 0.5,
            accuracyCorrect: 3,
            accuracyAttempts: 6,
            independentAccuracy: 1 / 3,
            independentCorrect: 1,
            independentAttempts: 3
        }]);
    });

    test('breaks ties by the lower accuracy, then the more open notebook rows, then catalog order — whatever the input order', () => {
        const summary: CoachingPrioritySummary = {
            objectiveMastery: {
                byObjective: [
                    row('vocab_context_meaning', { state: 'learning', attempts: 5, correct: 4 }),
                    row('past_tense_basic', { state: 'learning', attempts: 5, correct: 1 }),
                    row('present_simple', { state: 'learning', attempts: 5, correct: 1 })
                ]
            },
            mistakes: [mistake('present_tense:third_person_s'), mistake(undefined, 'spelling_or_form')]
        };
        // present_simple: +2 practised, +2 low accuracy, +6 two open rows. past_tense_basic: +2, +2. vocab: +2 (4/5 clears its 0.78 bar).
        const expected = ['present_simple', 'past_tense_basic', 'vocab_context_meaning'];
        expect(rankCoachingObjectives(summary, NOW).map((signal) => [signal.objectiveId, signal.score])).toEqual([['present_simple', 10], ['past_tense_basic', 4], ['vocab_context_meaning', 2]]);
        expect(rankCoachingObjectives(summary, NOW).map((signal) => signal.objectiveId)).toEqual(expected);
        const shuffled: CoachingPrioritySummary = {
            mistakes: [...(summary.mistakes ?? [])].reverse(),
            objectiveMastery: { byObjective: [...(summary.objectiveMastery?.byObjective ?? [])].reverse() }
        };
        expect(rankCoachingObjectives(shuffled, NOW).map((signal) => signal.objectiveId)).toEqual(expected);

        // Same score: a measured low accuracy comes before an unknown one.
        const tie: CoachingPrioritySummary = {
            objectiveMastery: { byObjective: [row('reading_detail', { state: 'learning', attempts: 4, correct: 2 })] },
            learningEvents: [slip('reading_inference', 1), slip('reading_inference', 2)]
        };
        expect(rankCoachingObjectives(tie, NOW).map((signal) => [signal.objectiveId, signal.score])).toEqual([['reading_detail', 4], ['reading_inference', 4]]);

        // Same score, both unknown accuracy: more open notebook rows first (past_tense_basic is earlier in the catalog, so order alone would flip it).
        const notebook: CoachingPrioritySummary = {
            mistakes: [mistake('pronoun_reference')],
            learningEvents: [slip('pronoun_reference', 12), slip('past_tense_basic', 1), slip('past_tense_basic', 2)]
        };
        expect(rankCoachingObjectives(notebook, NOW).map((signal) => [signal.objectiveId, signal.score, signal.openMistakes])).toEqual([['pronoun_reference', 4, 1], ['past_tense_basic', 4, 0]]);

        // Same everything: catalog order.
        const same: CoachingPrioritySummary = { mistakes: [mistake('cause_effect'), mistake(undefined, 'tense_confusion')] };
        expect(rankCoachingObjectives(same, NOW).map((signal) => signal.objectiveId)).toEqual(['past_tense_basic', 'reading_inference']);
        expect(rankCoachingObjectives({ mistakes: [...(same.mistakes ?? [])].reverse() }, NOW).map((signal) => signal.objectiveId)).toEqual(['past_tense_basic', 'reading_inference']);
    });

    test('never mutates its input', () => {
        const summary: CoachingPrioritySummary = {
            history: { skills: [skill('preposition_time:at', 1, 5)] },
            mistakes: [mistake('past_tense:regular_ed')],
            objectiveMastery: { byObjective: [row('past_tense_basic')] },
            learningEvents: [slip('past_tense_basic', 1), answer('past_tense_basic', { timestamp: daysAgo(9) })]
        };
        const before = JSON.stringify(summary);
        rankCoachingObjectives(summary, NOW);
        selectPriorityCoachingScripts(summary, 2, NOW);
        expect(JSON.stringify(summary)).toBe(before);
    });
});

// ---- selectPriorityCoachingScripts -----------------------------------------------------------------

describe('selectPriorityCoachingScripts', () => {
    test('with no evidence it calmly offers the two foundational conversation starters', () => {
        expect(COACHING_DEFAULT_LIMIT).toBe(2);
        expect(ids(selectPriorityCoachingScripts(null, undefined, NOW))).toEqual(['present_simple', 'past_tense_basic']);
        expect(ids(selectPriorityCoachingScripts({}, 2, NOW))).toEqual(['present_simple', 'past_tense_basic']);
        expect(selectPriorityCoachingScripts(undefined, 2, NOW)).toEqual([getCoachingScript('present_simple'), getCoachingScript('past_tense_basic')]);
    });

    test('the fallback order is a permutation of the catalog that starts with the conversation-only starters and respects prerequisites', () => {
        expect([...COACHING_FALLBACK_ORDER].sort()).toEqual(LEARNING_OBJECTIVES.map((objective) => objective.objectiveId).sort());
        expect(COACHING_FALLBACK_ORDER.slice(0, 2)).toEqual(['present_simple', 'past_tense_basic']);
        const misplaced: string[] = [];
        LEARNING_OBJECTIVES.forEach((objective) => {
            const position = COACHING_FALLBACK_ORDER.indexOf(objective.objectiveId);
            objective.prerequisites.forEach((prerequisite) => {
                if (COACHING_FALLBACK_ORDER.indexOf(prerequisite) >= position) misplaced.push(`${prerequisite} should come before ${objective.objectiveId}`);
            });
        });
        expect(misplaced).toEqual([]);
    });

    test('puts the objectives with the strongest signals first', () => {
        const summary: CoachingPrioritySummary = {
            mistakes: [mistake('preposition_time:at')],
            learningEvents: [slip('past_tense_basic', 1), slip('past_tense_basic', 2)]
        };
        expect(ids(selectPriorityCoachingScripts(summary, 2, NOW))).toEqual(['past_tense_basic', 'preposition_place_time']);
    });

    test('fills a spare slot with a calm starter when only one objective has a signal', () => {
        const summary: CoachingPrioritySummary = { learningEvents: [slip('reading_inference', 1)] };
        expect(ids(selectPriorityCoachingScripts(summary, 2, NOW))).toEqual(['reading_inference', 'present_simple']);
        expect(ids(selectPriorityCoachingScripts(summary, 3, NOW))).toEqual(['reading_inference', 'present_simple', 'past_tense_basic']);
    });

    test('clamps the limit to an integer between 1 and the catalog size; a non-finite limit means the default', () => {
        const summary: CoachingPrioritySummary = { learningEvents: [slip('past_tense_basic', 1), slip('reading_detail', 1), slip('reading_inference', 1)] };
        expect(ids(selectPriorityCoachingScripts(summary, 1, NOW))).toEqual(['past_tense_basic']);
        expect(selectPriorityCoachingScripts(summary, 7, NOW)).toHaveLength(7);
        expect(selectPriorityCoachingScripts(summary, 99, NOW)).toHaveLength(7);
        expect(selectPriorityCoachingScripts(summary, 0, NOW)).toHaveLength(1);
        expect(selectPriorityCoachingScripts(summary, -5, NOW)).toHaveLength(1);
        expect(selectPriorityCoachingScripts(summary, 2.9, NOW)).toHaveLength(2);
        expect(selectPriorityCoachingScripts(summary, Number.NaN, NOW)).toHaveLength(2);
        expect(selectPriorityCoachingScripts(summary, Number.POSITIVE_INFINITY, NOW)).toHaveLength(2);
        // Every objective once: the three with a signal (catalog order among equals), then the remaining starters.
        const all = ids(selectPriorityCoachingScripts(summary, 99, NOW));
        expect(new Set(all).size).toBe(7);
        expect(all).toEqual(['past_tense_basic', 'reading_detail', 'reading_inference', 'present_simple', 'vocab_context_meaning', 'preposition_place_time', 'pronoun_reference']);
    });

    test('returns real scripts, never an id without one, and is independent of input order', () => {
        const summary: CoachingPrioritySummary = {
            history: { skills: [skill('preposition_time:at', 1, 4)] },
            mistakes: [mistake('cause_effect')],
            objectiveMastery: { byObjective: [row('present_simple', { state: 'learning' })] },
            learningEvents: [slip('vocab_context_meaning', 1)]
        };
        const first = selectPriorityCoachingScripts(summary, 2, NOW).map((script) => script.objectiveId);
        // reading_inference: +3 one open row, +2 a slip this week. preposition_place_time: +2 (1 of 4), ahead of the
        // two other +2 objectives because a measured low accuracy outranks an unknown one.
        expect(first).toEqual(['reading_inference', 'preposition_place_time']);
        const reversed: CoachingPrioritySummary = {
            learningEvents: [...(summary.learningEvents ?? [])].reverse(),
            objectiveMastery: { byObjective: [...(summary.objectiveMastery?.byObjective ?? [])].reverse() },
            mistakes: [...(summary.mistakes ?? [])].reverse(),
            history: { skills: [...(summary.history?.skills ?? [])].reverse() }
        };
        expect(selectPriorityCoachingScripts(reversed, 2, NOW).map((script) => script.objectiveId)).toEqual(first);
        selectPriorityCoachingScripts(summary, 7, NOW).forEach((script) => {
            expect(script).toBe(getCoachingScript(script.objectiveId));
            expect(script.sayThisInsteadEn).toBeTruthy();
        });
    });

    test('accepts the guardian dashboard view-model shape directly (history, mistakes, objectiveMastery, learningEvents)', () => {
        // Compile-time: the real view model satisfies the selector's structural input type.
        const acceptsViewModel = (viewModel: GuardianDashboardViewModel): CoachingPrioritySummary => viewModel;
        // Real row shapes (extra fields included), passed as variables the way the dashboard passes its state.
        const historySkills = [{ skill: 'reading_comprehension', accuracy: 0.4, correct: 4, total: 10 }];
        const notebookRows = [{ skillTag: 'cause_effect', mentorCauseTag: 'cause_effect', questionText: 'never read', wrongAnswer: 'never read' }];
        const masteryRows = [{ objectiveId: 'reading_inference', state: 'learning', evidenceStatus: 'developing', attempts: 5, correct: 2, qualifiedAttempts: 3, independentAttempts: 2, confidence: 0.7, transferAttempts: 0, delayedProbeAttempts: 0, nextReviewAt: NOW }];
        const summary: CoachingPrioritySummary = {
            history: { skills: historySkills },
            mistakes: notebookRows,
            objectiveMastery: { byObjective: masteryRows },
            learningEvents: [{ eventType: 'answer', learningObjectiveId: 'reading_inference', evidenceStrength: 'independent', result: 'wrong', timestamp: daysAgo(1) } as LearningEvent]
        };
        expect(selectPriorityCoachingScripts(summary, 2, NOW).map((script) => script.objectiveId)).toEqual(['reading_inference', 'reading_detail']);
        expect(reasonsOf(summary, 'reading_inference')).toEqual(['open-mistakes', 'needs-practice', 'low-accuracy', 'recent-slips']);
        expect(reasonsOf(summary, 'reading_detail')).toEqual(['low-accuracy']);
        expect(typeof acceptsViewModel).toBe('function');
    });

    test('the reference time decides what counts as recent', () => {
        const summary: CoachingPrioritySummary = { learningEvents: [slip('past_tense_basic', 10)] };
        expect(rankCoachingObjectives(summary, NOW).map((signal) => signal.objectiveId)).toEqual(['past_tense_basic']);
        // Thirty days later the same slip is outside the four-week window.
        expect(rankCoachingObjectives(summary, NOW + 30 * DAY)).toEqual([]);
        expect(ids(selectPriorityCoachingScripts(summary, 2, NOW + 30 * DAY))).toEqual(['present_simple', 'past_tense_basic']);
    });
});
