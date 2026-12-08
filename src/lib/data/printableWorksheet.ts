import { MAX_DISTRACTOR_TIP_CHARS, lookupDistractorFeedback, sanitizeDistractorFeedback, type DistractorFeedbackEntry } from './distractorFeedback';
import { GRAMMAR_FORM_OBJECTIVE_IDS, questionStemLeaksAnswer } from './controlledContentPack';
import type { QuestionInteractionKind } from './questionInteractions';
import type { StoryChapterDefinition } from './storyChapter';
import type { UnitPackItem } from './unitPack';

/**
 * Educator Pack Studio v2 · Pedagogy V2 / P13.
 *
 * Two pure builders behind the studio's live item editor and its printable classroom
 * worksheet. Nothing here touches Dexie, React, the network, or any learning record.
 *
 *  - A `StudioItemDraft` is the editable slice of a `UnitPackItem`: stem, hint, explanation,
 *    reviewer status, and one bilingual coaching tip per *wrong* option. `applyStudioItemDraft`
 *    rebuilds the item with its `distractorFeedback` map passed through
 *    `sanitizeDistractorFeedback`, so a blank tip disappears and a tip aimed at the correct
 *    answer can never reach a learner. `validateStudioItemDraft` is the live anti-leakage guard
 *    the editor shows while the teacher types: a grammar-form stem that prints its answer is an
 *    error (the pack validator would quarantine that item silently), and a hint that gives the
 *    answer away is a warning.
 *  - `buildPrintableWorksheet` splits a pack into the student sheet (`studentItems`, which never
 *    carries an answer, explanation, hint, evidence index, or tile order) and the teacher-only
 *    `answerKey`. The sheet is static authored text only: the Name/Date lines are printed blank
 *    and no student data, API key, or learning record is read anywhere.
 */

/** The three reviewer statuses a teacher may assign in the studio (all count as reviewed for measurement). */
export const STUDIO_EDITOR_STATUSES = ['system-reviewed', 'educator-edited', 'educator-approved'] as const;
export type StudioEditorStatus = (typeof STUDIO_EDITOR_STATUSES)[number];

/** Mirror the pack validator's bounds (`unitPack.ts`) so a saved edit stays exportable. */
export const MAX_STUDIO_STEM_CHARS = 500;
export const MAX_STUDIO_HINT_CHARS = 200;
export const MAX_STUDIO_EXPLANATION_CHARS = 400;
export const MAX_STUDIO_TIP_CHARS = MAX_DISTRACTOR_TIP_CHARS;
/** Short answers (`at`, `go`, `she`) match ordinary words inside a hint, so only longer answers can leak. */
export const HINT_LEAK_MIN_ANSWER_CHARS = 4;

export interface StudioDistractorTip {
    /** English coaching shown when a learner picks this wrong option. */
    tip: string;
    /** Optional Simplified Chinese coaching (falls back to `tip` when blank). */
    tipZh: string;
}

export interface StudioItemDraft {
    question: string;
    hint: string;
    explanation: string;
    reviewerStatus: UnitPackItem['reviewerStatus'];
    /** Keyed by the exact text of each wrong option. */
    distractorTips: Record<string, StudioDistractorTip>;
}

export interface StudioItemValidation {
    valid: boolean;
    /** Block saving: the pack validator would reject or quarantine this item. */
    errors: string[];
    /** Worth a look, but the item still exports safely (sanitizer notes, a hint that gives the answer away). */
    warnings: string[];
}

const STUDIO_EDITOR_STATUS_SET: ReadonlySet<string> = new Set(STUDIO_EDITOR_STATUSES);

export function isStudioEditorStatus(value: unknown): value is StudioEditorStatus {
    return typeof value === 'string' && STUDIO_EDITOR_STATUS_SET.has(value);
}

/** Case-insensitive, whitespace-collapsed comparison key for option text (mirrors the sanitizer's canonical key). */
function normalizeOptionKey(value: string): string {
    return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Options a learner can get wrong: every option except the keyed correct one (compared case-insensitively). */
export function wrongOptionsOf(item: Pick<UnitPackItem, 'options' | 'correctIndex' | 'correctAnswer'>): string[] {
    const correctKey = normalizeOptionKey(item.correctAnswer);
    return item.options.filter((option, index) => index !== item.correctIndex && normalizeOptionKey(option) !== correctKey);
}

function feedbackIndex(item: UnitPackItem): Map<string, DistractorFeedbackEntry> {
    const index = new Map<string, DistractorFeedbackEntry>();
    Object.entries(item.distractorFeedback ?? {}).forEach(([option, entry]) => {
        index.set(normalizeOptionKey(option), entry);
    });
    return index;
}

function ownTip(draft: StudioItemDraft, option: string): StudioDistractorTip | undefined {
    return Object.prototype.hasOwnProperty.call(draft.distractorTips, option) ? draft.distractorTips[option] : undefined;
}

/** The editable slice of an item; coaching is keyed by each wrong option's exact text. */
export function createStudioItemDraft(item: UnitPackItem): StudioItemDraft {
    const feedback = feedbackIndex(item);
    const distractorTips = Object.fromEntries(
        wrongOptionsOf(item).map((option) => {
            const entry = feedback.get(normalizeOptionKey(option));
            return [option, { tip: entry?.tip ?? '', tipZh: entry?.tipZh ?? '' } satisfies StudioDistractorTip];
        })
    ) as Record<string, StudioDistractorTip>;
    return {
        question: item.question,
        hint: item.hint ?? '',
        explanation: item.explanation,
        // The editor can only assign the three reviewed statuses; anything else falls back to the pack's own.
        reviewerStatus: isStudioEditorStatus(item.reviewerStatus) ? item.reviewerStatus : 'system-reviewed',
        distractorTips
    };
}

interface RawFeedbackEntry {
    causeTag?: string;
    tip: string;
    tipZh?: string;
}

/**
 * The draft's coaching as a raw map for `sanitizeDistractorFeedback`: blank tips are omitted
 * (a Chinese-only entry cannot be saved either, because the sanitizer requires an English tip),
 * and the authored `causeTag` is carried over so an edit never drops diagnostic metadata.
 */
function rawDistractorFeedback(item: UnitPackItem, draft: StudioItemDraft): Record<string, RawFeedbackEntry> {
    const previous = feedbackIndex(item);
    const entries: Array<[string, RawFeedbackEntry]> = [];
    Object.entries(draft.distractorTips).forEach(([option, coaching]) => {
        const tip = coaching.tip.trim();
        if (!tip) return;
        const tipZh = coaching.tipZh.trim();
        const causeTag = previous.get(normalizeOptionKey(option))?.causeTag;
        entries.push([option, { ...(causeTag ? { causeTag } : {}), tip, ...(tipZh ? { tipZh } : {}) }]);
    });
    return Object.fromEntries(entries);
}

/** Applies a (validated) draft to an item. Options, answer key, objective, and mechanic payload are never touched. */
export function applyStudioItemDraft(item: UnitPackItem, draft: StudioItemDraft): UnitPackItem {
    const sanitized = sanitizeDistractorFeedback(rawDistractorFeedback(item, draft), item.options, item.correctAnswer);
    const hint = draft.hint.trim();
    const next: UnitPackItem = {
        ...item,
        question: draft.question.trim(),
        explanation: draft.explanation.trim(),
        reviewerStatus: draft.reviewerStatus,
        hint: hint || undefined,
        distractorFeedback: sanitized.value
    };
    if (!next.hint) delete next.hint;
    if (!next.distractorFeedback) delete next.distractorFeedback;
    return next;
}

interface ValidationMessages {
    stemEmpty: string;
    stemTooLong: (length: number, max: number) => string;
    stemLeaks: (answer: string) => string;
    explanationEmpty: string;
    explanationTooLong: (length: number, max: number) => string;
    hintTooLong: (length: number, max: number) => string;
    hintLeaks: (answer: string) => string;
    statusInvalid: string;
    tipZhWithoutTip: (option: string) => string;
}

const VALIDATION_MESSAGES: Record<'en' | 'zh', ValidationMessages> = {
    en: {
        stemEmpty: 'Enter a question stem.',
        stemTooLong: (length, max) => `The question stem is too long: ${length} of ${max} characters.`,
        stemLeaks: (answer) => `The question stem prints the answer ("${answer}"). Use the base form in brackets or a time clue instead.`,
        explanationEmpty: 'Enter an explanation for the teacher answer key.',
        explanationTooLong: (length, max) => `The explanation is too long: ${length} of ${max} characters.`,
        hintTooLong: (length, max) => `The hint is too long: ${length} of ${max} characters.`,
        hintLeaks: (answer) => `The hint gives away the answer ("${answer}"). Point to the clue instead.`,
        statusInvalid: 'Choose a review status: system-reviewed, educator-edited, or educator-approved.',
        tipZhWithoutTip: (option) => `Coaching for "${option}" has a Chinese tip but no English tip, so it will not be saved.`
    },
    zh: {
        stemEmpty: '请输入题干。',
        stemTooLong: (length, max) => `题干太长：${length}/${max} 字符。`,
        stemLeaks: (answer) => `题干直接印出了答案（"${answer}"）。请改用括号里的动词原形或时间线索。`,
        explanationEmpty: '请输入教师答案页使用的解析。',
        explanationTooLong: (length, max) => `解析太长：${length}/${max} 字符。`,
        hintTooLong: (length, max) => `提示太长：${length}/${max} 字符。`,
        hintLeaks: (answer) => `提示泄露了答案（"${answer}"）。请改为指向线索。`,
        statusInvalid: '请选择审核状态：system-reviewed、educator-edited 或 educator-approved。',
        tipZhWithoutTip: (option) => `"${option}" 的辅导只填了中文提示、没有英文提示，保存时会被忽略。`
    }
};

/**
 * Live validation for the editor. Errors block saving because the pack validator would reject or
 * quarantine the item (an empty or oversized stem/explanation, a grammar-form stem that prints
 * its answer, an unreviewed status). Warnings never block: a hint that reveals a longer answer,
 * a Chinese-only coaching entry, and every note from `sanitizeDistractorFeedback`.
 */
export function validateStudioItemDraft(item: UnitPackItem, draft: StudioItemDraft, language: 'en' | 'zh' = 'en'): StudioItemValidation {
    const messages = VALIDATION_MESSAGES[language];
    const errors: string[] = [];
    const warnings: string[] = [];

    const stem = draft.question.trim();
    const explanation = draft.explanation.trim();
    const hint = draft.hint.trim();
    const answer = item.correctAnswer.trim();

    if (!stem) errors.push(messages.stemEmpty);
    else if (stem.length > MAX_STUDIO_STEM_CHARS) errors.push(messages.stemTooLong(stem.length, MAX_STUDIO_STEM_CHARS));
    if (!explanation) errors.push(messages.explanationEmpty);
    else if (explanation.length > MAX_STUDIO_EXPLANATION_CHARS) errors.push(messages.explanationTooLong(explanation.length, MAX_STUDIO_EXPLANATION_CHARS));
    if (hint.length > MAX_STUDIO_HINT_CHARS) errors.push(messages.hintTooLong(hint.length, MAX_STUDIO_HINT_CHARS));
    if (!isStudioEditorStatus(draft.reviewerStatus)) errors.push(messages.statusInvalid);

    // T01 anti-leakage contract, live: a grammar-form stem must not print the answer it tests.
    if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId) && questionStemLeaksAnswer(draft.question, answer)) {
        errors.push(messages.stemLeaks(answer));
    }
    if (answer.length >= HINT_LEAK_MIN_ANSWER_CHARS && questionStemLeaksAnswer(draft.hint, answer)) {
        warnings.push(messages.hintLeaks(answer));
    }

    wrongOptionsOf(item).forEach((option) => {
        const coaching = ownTip(draft, option);
        if (coaching && !coaching.tip.trim() && coaching.tipZh.trim()) warnings.push(messages.tipZhWithoutTip(option));
    });
    // Everything else the sanitizer notices (a duplicate option key, a tip over the length bound) is a note, never a block.
    warnings.push(...sanitizeDistractorFeedback(rawDistractorFeedback(item, draft), item.options, item.correctAnswer).warnings);

    return { valid: errors.length === 0, errors, warnings };
}

// --- Printable classroom worksheet ---

export type PrintableInteractionKind = QuestionInteractionKind | 'standard';

export interface PrintableWorksheetHeader {
    title: string;
    titleZh?: string;
    gradeBand?: string;
    /** Items with `assessmentRole: 'practice'`. */
    totalPracticeCount: number;
    /** Items with a measurement role (`delayed-probe` or `transfer`). */
    totalAssessmentCount: number;
}

/** Static story text for a class read-along; nothing here depends on a learner's progress. */
export interface PrintableStoryPage {
    pageNumber: number;
    title: string;
    titleZh: string;
    paragraph: string;
}

/** One numbered question on the student sheet. Built field by field so no answer-key data can ride along. */
export interface PrintableStudentItem {
    number: number;
    id: string;
    objectiveId: UnitPackItem['learningObjectiveId'];
    prompt: string;
    /** The authored A–D choices (every item keeps them so the sheet is answerable on paper). */
    options: string[];
    interactionKind: PrintableInteractionKind;
    /** Spot & Fix: the sentence with its bug still in place (the learner's job is to find it). */
    spotFixSentence?: string;
    /** Sentence Builder: the tile pool in display order plus the trap tiles (never the target order). */
    wordBankTiles?: string[];
    /**
     * Evidence Highlight: the passage to read (never the evidence indices). Withheld for grammar-form
     * objectives, whose evidence sentences print the target form itself and would turn the paper
     * item into a copy task.
     */
    passage?: string;
}

/** Teacher-only answer key entry, printed on its own page. */
export interface PrintableAnswer {
    number: number;
    id: string;
    correctAnswer: string;
    explanation: string;
    gremlinId?: string;
    /** The first authored coaching tip for a wrong option, localized; a quick "why students miss this" line. */
    topTrapTip?: string;
}

export interface PrintableWorksheet {
    header: PrintableWorksheetHeader;
    /** Empty unless a `chapter` was supplied. */
    storyPages: PrintableStoryPage[];
    studentItems: PrintableStudentItem[];
    answerKey: PrintableAnswer[];
}

export interface BuildPrintableWorksheetInput {
    title: string;
    titleZh?: string;
    gradeBand?: string;
    items: readonly UnitPackItem[];
    chapter?: StoryChapterDefinition;
    language?: 'en' | 'zh';
}

const NO_SPACE_BEFORE = /^[.,!?;:)\]'’”]/;
const NO_SPACE_AFTER = /[(\['‘“]$/;

/** Joins Spot & Fix tokens into a readable sentence without a gap before punctuation. */
export function joinSpotFixTokens(tokens: readonly string[]): string {
    return tokens.reduce((sentence, token, index) => {
        if (index === 0) return token;
        if (NO_SPACE_BEFORE.test(token) || NO_SPACE_AFTER.test(tokens[index - 1])) return sentence + token;
        return `${sentence} ${token}`;
    }, '');
}

function interactionKindOf(item: UnitPackItem): PrintableInteractionKind {
    return item.interactionPayload?.kind ?? 'standard';
}

/**
 * Splits a reviewed pack into a student sheet and a teacher answer key. Every student field is
 * copied explicitly from allowlisted source fields: `correctAnswer`, `correctIndex`,
 * `explanation`, `hint`, `distractorFeedback`, `evidenceIndices`, and `correctOrder` are never
 * read for the student sheet. Story pages are static chapter text.
 */
export function buildPrintableWorksheet(input: BuildPrintableWorksheetInput): PrintableWorksheet {
    const language = input.language ?? 'en';
    const { items, chapter } = input;
    const totalPracticeCount = items.filter((item) => item.assessmentRole === 'practice').length;
    const totalAssessmentCount = items.length - totalPracticeCount;

    const studentItems: PrintableStudentItem[] = items.map((item, index) => {
        const payload = item.interactionPayload;
        const studentItem: PrintableStudentItem = {
            number: index + 1,
            id: item.id,
            objectiveId: item.learningObjectiveId,
            prompt: item.question,
            options: [...item.options],
            interactionKind: interactionKindOf(item)
        };
        if (payload?.kind === 'spot-fix') studentItem.spotFixSentence = joinSpotFixTokens(payload.tokens);
        if (payload?.kind === 'sentence-build') studentItem.wordBankTiles = [...payload.tiles, ...(payload.distractorTiles ?? [])];
        if (payload?.kind === 'evidence-highlight' && !GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId)) {
            studentItem.passage = payload.passageSegments.join(' ');
        }
        return studentItem;
    });

    const answerKey: PrintableAnswer[] = items.map((item, index) => {
        const payload = item.interactionPayload;
        const firstCoachedOption = wrongOptionsOf(item).find((option) => lookupDistractorFeedback(item.distractorFeedback, option, language));
        const topTrapTip = firstCoachedOption ? lookupDistractorFeedback(item.distractorFeedback, firstCoachedOption, language)?.tip : undefined;
        const gremlinId = item.gremlinId ?? (payload?.kind === 'spot-fix' ? payload.gremlinId : undefined);
        const answer: PrintableAnswer = {
            number: index + 1,
            id: item.id,
            correctAnswer: item.correctAnswer,
            explanation: item.explanation
        };
        if (gremlinId) answer.gremlinId = gremlinId;
        if (topTrapTip) answer.topTrapTip = topTrapTip;
        return answer;
    });

    return {
        header: {
            title: input.title,
            ...(input.titleZh ? { titleZh: input.titleZh } : {}),
            ...(input.gradeBand ? { gradeBand: input.gradeBand } : {}),
            totalPracticeCount,
            totalAssessmentCount
        },
        storyPages: chapter ? chapter.pages.map((page) => ({ pageNumber: page.pageNumber, title: page.title, titleZh: page.titleZh, paragraph: page.paragraph })) : [],
        studentItems,
        answerKey
    };
}
