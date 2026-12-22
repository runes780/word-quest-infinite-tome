import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ITEM_COUNT } from './goldenUnitPack';
import { GOLDEN_STORY_CHAPTER } from './storyChapter';
import { buildReviewedUnitPack, type ReviewedUnitPack, type UnitPackItem } from './unitPack';
import { lookupDistractorFeedback } from './distractorFeedback';
import { GRAMMAR_FORM_OBJECTIVE_IDS, questionStemLeaksAnswer } from './controlledContentPack';
import {
    HINT_LEAK_MIN_ANSWER_CHARS,
    MAX_STUDIO_STEM_CHARS,
    MAX_STUDIO_TIP_CHARS,
    applyStudioItemDraft,
    buildPrintableWorksheet,
    createStudioItemDraft,
    joinSpotFixTokens,
    validateStudioItemDraft,
    wrongOptionsOf,
    type PrintableStudentItem,
    type StudioItemDraft
} from './printableWorksheet';

function goldenItem(id: string): UnitPackItem {
    const found = GOLDEN_UNIT_PACK.items.find((item) => item.id === id);
    if (!found) throw new Error(`Unknown Golden Pack item ${id}`);
    return found;
}

/** Grammar-form Spot & Fix (`past_tense_basic`, answer `visited`, bilingual coaching on all three wrong options). */
const SPOT_FIX = goldenItem('past-visited-spot-fix');
/** Evidence Highlight on a short answer (`in`), so a hint may legitimately contain the word. */
const SHORT_ANSWER = goldenItem('prep-in-month-evidence');

const PII_PATTERN = /studentName|apiKey|schoolId|classroomId|email|phone|password|token|secret|guardian/i;
const ANSWER_KEY_FIELDS = ['"correctAnswer"', '"correctIndex"', '"explanation"', '"hint"', '"evidenceIndices"', '"correctOrder"', '"distractorFeedback"'];

function packWith(item: UnitPackItem): ReviewedUnitPack {
    return buildReviewedUnitPack({
        packId: 'probe-edited-pack',
        title: 'Probe edited pack',
        reviewerStatus: 'educator-edited',
        items: GOLDEN_UNIT_PACK.items.map((candidate) => (candidate.id === item.id ? item : candidate))
    });
}

describe('wrongOptionsOf', () => {
    test('excludes the keyed correct option and any option that merely repeats it in another case', () => {
        expect(wrongOptionsOf(SPOT_FIX)).toEqual(['visits', 'visit', 'visiting']);
        expect(wrongOptionsOf({ options: ['Went', 'went', 'go', 'goed'], correctIndex: 0, correctAnswer: 'went' })).toEqual(['go', 'goed']);
    });
});

describe('createStudioItemDraft', () => {
    test('seeds one coaching entry per wrong option (never for the answer) and the authored stem, hint, explanation, and status', () => {
        const draft = createStudioItemDraft(SPOT_FIX);
        expect(draft).toEqual({
            question: SPOT_FIX.question,
            hint: SPOT_FIX.hint,
            explanation: SPOT_FIX.explanation,
            reviewerStatus: 'system-reviewed',
            distractorTips: {
                visits: { tip: SPOT_FIX.distractorFeedback?.visits.tip, tipZh: SPOT_FIX.distractorFeedback?.visits.tipZh },
                visit: { tip: SPOT_FIX.distractorFeedback?.visit.tip, tipZh: SPOT_FIX.distractorFeedback?.visit.tipZh },
                visiting: { tip: SPOT_FIX.distractorFeedback?.visiting.tip, tipZh: SPOT_FIX.distractorFeedback?.visiting.tipZh }
            }
        });
        expect(Object.keys(draft.distractorTips)).not.toContain('visited');
    });

    test('blanks the hint and coaching for an item that has none, and maps an unreviewed status to the pack-reviewed fallback', () => {
        const plain = { ...SPOT_FIX, distractorFeedback: undefined, hint: undefined, reviewerStatus: 'unreviewed' as const };
        const draft = createStudioItemDraft(plain);
        expect(draft.hint).toBe('');
        expect(draft.reviewerStatus).toBe('system-reviewed');
        Object.values(draft.distractorTips).forEach((coaching) => expect(coaching).toEqual({ tip: '', tipZh: '' }));
    });
});

describe('validateStudioItemDraft', () => {
    test('flags a grammar-form stem that prints its answer, naming the leaked answer, and blocks saving', () => {
        const draft = createStudioItemDraft(SPOT_FIX);
        draft.question = 'Yesterday, Mia visited (visit) the clockwork library. Choose the correct past-tense verb.';
        const result = validateStudioItemDraft(SPOT_FIX, draft);
        expect(result.valid).toBe(false);
        expect(result.errors).toHaveLength(1);
        expect(result.errors[0]).toMatch(/prints the answer \("visited"\)/);
        // The fix: the base form in brackets keeps the stem leak-free.
        draft.question = 'Yesterday, Mia ___ (visit) the clockwork library. Choose the correct past-tense verb.';
        expect(validateStudioItemDraft(SPOT_FIX, draft)).toEqual({ valid: true, errors: [], warnings: [] });
    });

    test('does not apply the grammar-form stem rule to other objectives, which may legitimately quote the answer', () => {
        const reading = GOLDEN_UNIT_PACK.items.find((item) => !GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId))!;
        const draft = createStudioItemDraft(reading);
        draft.question = `${draft.question} (${reading.correctAnswer})`;
        const result = validateStudioItemDraft(reading, draft);
        expect(result.errors).toEqual([]);
        expect(result.valid).toBe(true);
    });

    test('blocks an empty stem, an empty explanation, an oversized stem, and an unreviewed status', () => {
        const draft = createStudioItemDraft(SPOT_FIX);
        draft.question = '   ';
        draft.explanation = '';
        draft.reviewerStatus = 'unreviewed';
        const result = validateStudioItemDraft(SPOT_FIX, draft);
        expect(result.valid).toBe(false);
        expect(result.errors).toEqual([
            expect.stringMatching(/question stem/i),
            expect.stringMatching(/explanation/i),
            expect.stringMatching(/review status/)
        ]);

        draft.question = 'x'.repeat(MAX_STUDIO_STEM_CHARS + 1);
        draft.explanation = 'Yesterday signals the past.';
        draft.reviewerStatus = 'educator-approved';
        const oversized = validateStudioItemDraft(SPOT_FIX, draft);
        expect(oversized.errors).toEqual([expect.stringContaining(String(MAX_STUDIO_STEM_CHARS + 1))]);
    });

    test('warns, without blocking, when the hint reveals an answer that is long enough to be a real leak', () => {
        expect(SPOT_FIX.correctAnswer.length).toBeGreaterThanOrEqual(HINT_LEAK_MIN_ANSWER_CHARS);
        const draft = createStudioItemDraft(SPOT_FIX);
        draft.hint = 'The answer is visited.';
        const result = validateStudioItemDraft(SPOT_FIX, draft);
        expect(result.valid).toBe(true);
        expect(result.errors).toEqual([]);
        expect(result.warnings).toEqual([expect.stringMatching(/hint gives away the answer \("visited"\)/)]);
    });

    test('ignores short answers that appear as ordinary words inside a hint', () => {
        expect(SHORT_ANSWER.correctAnswer.length).toBeLessThan(HINT_LEAK_MIN_ANSWER_CHARS);
        const draft = createStudioItemDraft(SHORT_ANSWER);
        draft.hint = 'Look at the word in front of the month.';
        expect(validateStudioItemDraft(SHORT_ANSWER, draft)).toEqual({ valid: true, errors: [], warnings: [] });
    });

    test('surfaces sanitizer notes (an over-long tip) and a Chinese-only coaching entry as warnings', () => {
        const draft = createStudioItemDraft(SPOT_FIX);
        draft.distractorTips.visits = { tip: 'T'.repeat(MAX_STUDIO_TIP_CHARS + 25), tipZh: '' };
        draft.distractorTips.visit = { tip: '', tipZh: '只有中文' };
        const result = validateStudioItemDraft(SPOT_FIX, draft);
        expect(result.valid).toBe(true);
        expect(result.warnings).toEqual([
            expect.stringMatching(/Coaching for "visit" has a Chinese tip but no English tip/),
            expect.stringMatching(/\["visits"\]: tip truncated to 240 chars/)
        ]);
    });

    test('localizes its messages for a Chinese-language studio', () => {
        const draft = createStudioItemDraft(SPOT_FIX);
        draft.question = 'Yesterday, Mia visited (visit) the clockwork library.';
        draft.explanation = '';
        const result = validateStudioItemDraft(SPOT_FIX, draft, 'zh');
        expect(result.errors).toEqual(expect.arrayContaining([expect.stringMatching(/答案（"visited"）/), expect.stringMatching(/解析/)]));
        expect(result.errors.every((error) => /[\u3400-\u9FFF]/.test(error))).toBe(true);
    });
});

describe('applyStudioItemDraft', () => {
    test('writes the stem, hint, explanation, and status and rebuilds coaching through the sanitizer, keeping the authored cause tag', () => {
        const draft = createStudioItemDraft(SPOT_FIX);
        draft.question = 'Yesterday, Mia ___ (visit) the old library. Choose the correct past-tense verb.';
        draft.hint = '  Find the past-time word first.  ';
        draft.explanation = 'Yesterday signals the past, so the verb takes -ed.';
        draft.reviewerStatus = 'educator-approved';
        draft.distractorTips.visits.tip = 'Visits is the present habit form; yesterday points to the past.';

        const next = applyStudioItemDraft(SPOT_FIX, draft);
        expect(next).toEqual({
            ...SPOT_FIX,
            question: 'Yesterday, Mia ___ (visit) the old library. Choose the correct past-tense verb.',
            hint: 'Find the past-time word first.',
            explanation: 'Yesterday signals the past, so the verb takes -ed.',
            reviewerStatus: 'educator-approved',
            distractorFeedback: {
                visits: { causeTag: 'tense_confusion', tip: 'Visits is the present habit form; yesterday points to the past.', tipZh: SPOT_FIX.distractorFeedback?.visits.tipZh },
                visit: SPOT_FIX.distractorFeedback?.visit,
                visiting: SPOT_FIX.distractorFeedback?.visiting
            }
        });
        // The untouched item is never mutated, and the edited one still passes the pack validator.
        expect(SPOT_FIX.reviewerStatus).toBe('system-reviewed');
        expect(SPOT_FIX.question).toContain('the clockwork library');
        const pack = packWith(next);
        expect(pack.items.find((item) => item.id === SPOT_FIX.id)).toEqual(next);
    });

    test('strips blank tips (including Chinese-only entries) and drops a tip aimed at the correct answer', () => {
        const draft = createStudioItemDraft(SPOT_FIX);
        draft.distractorTips.visits = { tip: '', tipZh: '' };
        draft.distractorTips.visit = { tip: '   ', tipZh: '只有中文' };
        draft.distractorTips.visiting = { tip: 'Visiting shows an action happening now.', tipZh: '' };
        draft.distractorTips.visited = { tip: 'This is the answer, not a trap.', tipZh: '' };

        const next = applyStudioItemDraft(SPOT_FIX, draft);
        expect(next.distractorFeedback).toEqual({ visiting: { causeTag: 'tense_confusion', tip: 'Visiting shows an action happening now.' } });
        const serialized = JSON.stringify(next);
        expect(serialized).not.toContain('只有中文');
        expect(serialized).not.toContain('not a trap');
        // Still a valid, exportable pack item.
        expect(packWith(next).items.find((item) => item.id === SPOT_FIX.id)?.distractorFeedback).toEqual(next.distractorFeedback);
    });

    test('removes the hint and distractorFeedback keys entirely when nothing remains', () => {
        const draft: StudioItemDraft = {
            question: SPOT_FIX.question,
            hint: '   ',
            explanation: SPOT_FIX.explanation,
            reviewerStatus: 'educator-edited',
            distractorTips: {}
        };
        const next = applyStudioItemDraft(SPOT_FIX, draft);
        expect(Object.prototype.hasOwnProperty.call(next, 'hint')).toBe(false);
        expect(Object.prototype.hasOwnProperty.call(next, 'distractorFeedback')).toBe(false);
        expect(next.reviewerStatus).toBe('educator-edited');
    });

    test('round-trips through a JSON export like the studio download does', () => {
        const draft = createStudioItemDraft(SPOT_FIX);
        draft.distractorTips.visit.tipZh = 'visit 是动词原形。';
        draft.reviewerStatus = 'educator-approved';
        const pack = packWith(applyStudioItemDraft(SPOT_FIX, draft));
        const revalidated = buildReviewedUnitPack(JSON.parse(JSON.stringify(pack)));
        expect(revalidated.items.find((item) => item.id === SPOT_FIX.id)).toEqual(expect.objectContaining({
            reviewerStatus: 'educator-approved',
            distractorFeedback: expect.objectContaining({ visit: expect.objectContaining({ tipZh: 'visit 是动词原形。', causeTag: 'tense_confusion' }) })
        }));
    });
});

describe('joinSpotFixTokens', () => {
    test('joins tokens without a gap before punctuation', () => {
        expect(joinSpotFixTokens(['Yesterday', 'Mia', 'visit', 'the', 'clockwork', 'library', '.'])).toBe('Yesterday Mia visit the clockwork library.');
        expect(joinSpotFixTokens(['“', 'Wait', '!', '”', 'said', 'Ava'])).toBe('“Wait!” said Ava');
        expect(joinSpotFixTokens([])).toBe('');
    });
});

describe('buildPrintableWorksheet', () => {
    const worksheet = buildPrintableWorksheet({
        title: 'Lost Clockwork Library: Past Tense & Story Clues',
        titleZh: '失落的发条图书馆',
        gradeBand: 'upper-primary',
        items: GOLDEN_UNIT_PACK.items,
        chapter: GOLDEN_STORY_CHAPTER
    });

    test('numbers every item on the student sheet and keeps a matching, separate answer key', () => {
        expect(worksheet.studentItems).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(worksheet.answerKey).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        worksheet.studentItems.forEach((studentItem, index) => {
            expect(studentItem.number).toBe(index + 1);
            expect(studentItem.id).toBe(GOLDEN_UNIT_PACK.items[index].id);
            expect(studentItem.objectiveId).toBe(GOLDEN_UNIT_PACK.items[index].learningObjectiveId);
            expect(studentItem.prompt).toBe(GOLDEN_UNIT_PACK.items[index].question);
            expect(studentItem.options).toEqual(GOLDEN_UNIT_PACK.items[index].options);
            expect(Object.keys(studentItem).sort()).toEqual(
                ['id', 'interactionKind', 'number', 'objectiveId', 'options', 'prompt', ...Object.keys(studentItem).filter((key) => !['id', 'interactionKind', 'number', 'objectiveId', 'options', 'prompt'].includes(key))].sort()
            );
            expect(worksheet.answerKey[index]).toEqual(expect.objectContaining({ number: index + 1, id: studentItem.id }));
        });
        const kinds = worksheet.studentItems.reduce<Record<string, number>>((counts, studentItem) => {
            counts[studentItem.interactionKind] = (counts[studentItem.interactionKind] ?? 0) + 1;
            return counts;
        }, {});
        expect(kinds).toEqual({ 'spot-fix': 7, 'evidence-highlight': 4, 'sentence-build': 3, 'listen-first': 3, standard: 6 });
    });

    test('student items never carry answer-key data: no answer, explanation, hint, evidence index, or tile order', () => {
        const serialized = JSON.stringify(worksheet.studentItems);
        ANSWER_KEY_FIELDS.forEach((field) => expect(serialized).not.toContain(field));
        worksheet.studentItems.forEach((studentItem) => {
            const source = GOLDEN_UNIT_PACK.items[studentItem.number - 1];
            // A grammar-form stem (and its printed Spot & Fix sentence) stays leak-free on paper.
            if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(source.learningObjectiveId)) {
                const printed = `${studentItem.prompt} ${studentItem.spotFixSentence ?? ''} ${studentItem.passage ?? ''}`;
                expect(questionStemLeaksAnswer(printed, source.correctAnswer)).toBe(false);
            }
            if (source.interactionPayload?.kind === 'sentence-build') {
                const payload = source.interactionPayload;
                expect(studentItem.wordBankTiles).toEqual([...payload.tiles, ...(payload.distractorTiles ?? [])]);
                // The bank is the shuffled display pool, never the target sentence in order.
                expect(studentItem.wordBankTiles?.join(' ')).not.toBe(payload.correctOrder.join(' '));
            }
            if (source.interactionPayload?.kind === 'spot-fix') {
                expect(studentItem.spotFixSentence).toBe(joinSpotFixTokens(source.interactionPayload.tokens));
            }
            if (source.interactionPayload?.kind === 'evidence-highlight') {
                if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(source.learningObjectiveId)) {
                    // The evidence sentences print the target form, so a grammar-form item keeps its passage off the sheet.
                    expect(studentItem.passage).toBeUndefined();
                    expect(source.interactionPayload.passageSegments.join(' ')).toMatch(new RegExp(`\\b${source.correctAnswer}\\b`, 'i'));
                } else {
                    expect(studentItem.passage).toBe(source.interactionPayload.passageSegments.join(' '));
                }
            }
        });
        // Spot-check the shape of one mechanic item end to end.
        const spotFix = worksheet.studentItems.find((studentItem) => studentItem.id === SPOT_FIX.id) as PrintableStudentItem;
        expect(spotFix).toEqual({
            number: spotFix.number,
            id: 'past-visited-spot-fix',
            objectiveId: 'past_tense_basic',
            prompt: SPOT_FIX.question,
            options: ['visited', 'visits', 'visit', 'visiting'],
            interactionKind: 'spot-fix',
            spotFixSentence: 'Yesterday Mia visit the clockwork library.'
        });
    });

    test('the answer key holds the answer, explanation, Gremlin, and the first authored trap tip', () => {
        const answer = worksheet.answerKey.find((entry) => entry.id === SPOT_FIX.id)!;
        expect(answer).toEqual({
            number: answer.number,
            id: 'past-visited-spot-fix',
            correctAnswer: 'visited',
            explanation: SPOT_FIX.explanation,
            gremlinId: 'clock-thief',
            topTrapTip: SPOT_FIX.distractorFeedback?.visits.tip
        });
        const probeBase = GOLDEN_UNIT_PACK.items.find((item) => !item.gremlinId && item.interactionPayload?.kind !== 'spot-fix')!;
        const plain = { ...probeBase, distractorFeedback: undefined };
        const plainSheet = buildPrintableWorksheet({ title: 'Plain check', items: [plain] });
        expect(plainSheet.answerKey[0]).toEqual({ number: 1, id: plain.id, correctAnswer: plain.correctAnswer, explanation: plain.explanation });
        const build = GOLDEN_UNIT_PACK.items.find((item) => item.interactionPayload?.kind === 'sentence-build')!;
        expect(worksheet.answerKey.find((entry) => entry.id === build.id)?.gremlinId).toBe('clock-thief');
    });

    test('localizes the trap tip for a Chinese-language studio with the English tip as fallback', () => {
        const zh = buildPrintableWorksheet({ title: '黄金故事包', items: GOLDEN_UNIT_PACK.items, language: 'zh' });
        const answer = zh.answerKey.find((entry) => entry.id === SPOT_FIX.id)!;
        expect(answer.topTrapTip).toBe(lookupDistractorFeedback(SPOT_FIX.distractorFeedback, 'visits', 'zh')?.tip);
        expect(answer.topTrapTip).toMatch(/[\u3400-\u9FFF]/);
        const englishOnly = buildPrintableWorksheet({
            title: 'English only',
            items: [{ ...SPOT_FIX, distractorFeedback: { visits: { tip: 'Visits is a present habit form.' } } }],
            language: 'zh'
        });
        expect(englishOnly.answerKey[0].topTrapTip).toBe('Visits is a present habit form.');
    });

    test('includes the chapter story pages as static text only when a chapter is supplied', () => {
        expect(worksheet.storyPages).toEqual(GOLDEN_STORY_CHAPTER.pages.map((page) => ({
            pageNumber: page.pageNumber,
            title: page.title,
            titleZh: page.titleZh,
            paragraph: page.paragraph
        })));
        worksheet.storyPages.forEach((page) => expect(Object.keys(page)).toEqual(['pageNumber', 'title', 'titleZh', 'paragraph']));
        expect(buildPrintableWorksheet({ title: 'No chapter', items: GOLDEN_UNIT_PACK.items }).storyPages).toEqual([]);
    });

    test('summarises practice and assessment items and the title metadata in the header', () => {
        expect(worksheet.header).toEqual({
            title: 'Lost Clockwork Library: Past Tense & Story Clues',
            titleZh: '失落的发条图书馆',
            gradeBand: 'upper-primary',
            totalPracticeCount: 17,
            totalAssessmentCount: 6
        });
        expect(buildPrintableWorksheet({ title: '  ', items: GOLDEN_UNIT_PACK.items }).header).toEqual({ title: '  ', totalPracticeCount: 17, totalAssessmentCount: 6 });
    });

    test('contains zero personal data, keys, or learning records anywhere', () => {
        expect(JSON.stringify(worksheet)).not.toMatch(PII_PATTERN);
    });

    test('handles an empty item list without crashing', () => {
        expect(buildPrintableWorksheet({ title: 'Empty', items: [] })).toEqual({
            header: { title: 'Empty', totalPracticeCount: 0, totalAssessmentCount: 0 },
            storyPages: [],
            studentItems: [],
            answerKey: []
        });
    });
});
