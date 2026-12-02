import { LEARNING_OBJECTIVES, canonicalizeLearningObjective } from './learningObjectives';
import {
    CONTROLLED_CONTENT_ITEMS,
    GRAMMAR_FORM_OBJECTIVE_IDS,
    getControlledPracticeItems,
    getControlledProbeItem,
    getControlledTransferItem,
    questionStemLeaksAnswer
} from './controlledContentPack';

const MIN_REVIEWED_FAMILIES = 9;

// Strips a leading `Read: "<passage>"` prefix so the instruction text can be
// checked for leaks on its own (reading items legitimately quote the passage).
const instructionWithoutPassage = (stem: string): { instruction: string; hadPassage: boolean } => {
    const instruction = stem.replace(/^Read:\s*"[^"]*"\s*/i, '');
    return { instruction, hadPassage: instruction !== stem };
};

describe('controlled content pack', () => {
    test('covers every reviewed objective with at least one family, each family with practice and two non-identical probes', () => {
        const familyIds = new Set(CONTROLLED_CONTENT_ITEMS.map((item) => item.itemFamilyId));
        expect(familyIds.size).toBeGreaterThanOrEqual(MIN_REVIEWED_FAMILIES);

        LEARNING_OBJECTIVES.forEach((objective) => {
            const objectiveItems = CONTROLLED_CONTENT_ITEMS.filter((item) => item.learningObjectiveId === objective.objectiveId);
            expect(objectiveItems.length).toBeGreaterThan(0);

            const families = Array.from(new Set(objectiveItems.map((item) => item.itemFamilyId)));
            families.forEach((familyId) => {
                const family = objectiveItems.filter((item) => item.itemFamilyId === familyId);
                expect(family.map((item) => item.variantRole).sort()).toEqual(['day-1', 'day-7', 'practice']);
                expect(new Set(family.map((item) => item.contextId)).size).toBe(3);
                expect(new Set(family.map((item) => item.question)).size).toBe(3);
            });
        });
    });

    test('keeps every id, context, stem, and source span unique across the whole pack so probe contexts never collide with practice', () => {
        const total = CONTROLLED_CONTENT_ITEMS.length;
        expect(new Set(CONTROLLED_CONTENT_ITEMS.map((item) => item.id)).size).toBe(total);
        expect(new Set(CONTROLLED_CONTENT_ITEMS.map((item) => item.contextId)).size).toBe(total);
        expect(new Set(CONTROLLED_CONTENT_ITEMS.map((item) => item.question)).size).toBe(total);
        expect(new Set(CONTROLLED_CONTENT_ITEMS.map((item) => item.sourceContextSpan)).size).toBe(total);
    });

    test('derives a reviewed new-context transfer item without changing the answer key', () => {
        const transfer = getControlledTransferItem('reading_detail');
        expect(transfer).toEqual(expect.objectContaining({
            reviewerStatus: 'system-reviewed',
            assessmentRole: 'transfer',
            transferDistance: 'near',
            supportLevel: 0
        }));
        expect(transfer?.options[transfer.correct_index]).toBe(transfer?.correctAnswer);
    });

    test('keeps all content synthetic, reviewable, and single-answer', () => {
        CONTROLLED_CONTENT_ITEMS.forEach((item) => {
            expect(item.reviewerStatus).toBe('system-reviewed');
            expect(item.reviewNotes).toContain('Synthetic');
            expect(item.options).toHaveLength(4);
            expect(item.options[item.correct_index]).toBe(item.correctAnswer);
            expect(item.sourceContextSpan).toBeTruthy();
            expect(JSON.stringify(item)).not.toMatch(/email|school id|guardian phone/i);
        });
    });

    test('selects an equivalent probe without reusing the original context', () => {
        const practice = getControlledPracticeItems('present_simple', 1)[0];
        const probe = getControlledProbeItem({
            objectiveId: 'present_simple',
            itemFamilyId: practice.itemFamilyId as string,
            equivalenceGroup: practice.equivalenceGroup as string,
            originalContextId: practice.contextId,
            stage: 'day-1'
        });
        expect(probe).toEqual(expect.objectContaining({
            assessmentRole: 'delayed-probe',
            probeStage: 'day-1',
            supportLevel: 0
        }));
        expect(probe?.contextId).not.toBe(practice.contextId);
        expect(probe?.question).not.toBe(practice.question);
        expect(probe?.itemFamilyId).toBe(practice.itemFamilyId);
    });

    test('grammar-form stems and practice hints never print the correct answer as a standalone word', () => {
        const grammarItems = CONTROLLED_CONTENT_ITEMS.filter((item) => GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId));
        expect(grammarItems.length).toBeGreaterThanOrEqual(GRAMMAR_FORM_OBJECTIVE_IDS.length * 3);

        grammarItems.forEach((item) => {
            expect(questionStemLeaksAnswer(item.question, item.correctAnswer)).toBe(false);
            if (item.hint) {
                expect(questionStemLeaksAnswer(item.hint, item.correctAnswer)).toBe(false);
            }

            // Still a real production task with a visible blank.
            expect(item.question).toMatch(/___/);

            if (item.learningObjectiveId === 'preposition_place_time') {
                // Function-word items describe the cue instead of showing it.
                expect(item.question).toMatch(/preposition/i);
            } else {
                // Verb items supply the base form, which must differ from the answer.
                const baseForm = item.question.match(/\(([A-Za-z]+)\)/)?.[1];
                expect(baseForm).toBeTruthy();
                expect(baseForm?.toLowerCase()).not.toBe(item.correctAnswer.toLowerCase());
                expect(item.correctAnswer.toLowerCase().startsWith(baseForm?.toLowerCase() as string)).toBe(true);
            }

            // The grounding sentence still contains the answer so reviewers can
            // verify the key and the repair flow can build a cloze from it.
            expect(item.sourceContextSpan).toBeTruthy();
            expect(questionStemLeaksAnswer(item.sourceContextSpan as string, item.correctAnswer)).toBe(true);
        });
    });

    test('reading, vocabulary, and pronoun instructions never name the answer outside the quoted passage', () => {
        CONTROLLED_CONTENT_ITEMS
            .filter((item) => !GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId))
            .forEach((item) => {
                const { instruction, hadPassage } = instructionWithoutPassage(item.question);
                expect(hadPassage).toBe(true);
                expect(instruction.trim().length).toBeGreaterThan(0);
                expect(questionStemLeaksAnswer(instruction, item.correctAnswer)).toBe(false);
            });
    });

    test('leak detector recognises the legacy leaking stems and ignores embedded or base-form words', () => {
        // Legacy stems this pack used to ship (must be detected so the regression test cannot pass vacuously).
        expect(questionStemLeaksAnswer(
            'Read: "Mia walks to the library every morning." Complete the routine: Mia ___ to the library.',
            'walks'
        )).toBe(true);
        expect(questionStemLeaksAnswer(
            'Read: "The class starts at nine o’clock." Complete: The class starts ___ nine o’clock.',
            'at'
        )).toBe(true);
        // Current stems: base form in parentheses is not the inflected answer.
        expect(questionStemLeaksAnswer('Every morning, Mia ___ (walk) to the library.', 'walks')).toBe(false);
        // A function word embedded inside other words is not a standalone leak.
        expect(questionStemLeaksAnswer('What is that? The cat sat.', 'at')).toBe(false);
        expect(questionStemLeaksAnswer('Choose the preposition for the month.', 'in')).toBe(false);
    });

    test('draws practice depth from multiple families for every grammar-form objective', () => {
        GRAMMAR_FORM_OBJECTIVE_IDS.forEach((objectiveId) => {
            const practice = getControlledPracticeItems(objectiveId, 5);
            expect(practice.length).toBeGreaterThanOrEqual(2);
            expect(new Set(practice.map((item) => item.itemFamilyId)).size).toBe(practice.length);
            practice.forEach((item) => {
                expect(item.variantRole).toBe('practice');
                expect(item.assessmentRole).toBe('practice');
                expect(item.supportLevel).toBe(1);
                expect(item.probeStage).toBeUndefined();
            });
        });
    });

    test('every stem lets the re-serve pipeline re-infer the same objective it declares (controlled items carry no contract)', () => {
        // Controlled items have no task contract, so the sanitizer re-infers their objective from the
        // stem on the SRS / practice-plan path. A stem that reads like another objective would file the
        // evidence under the wrong skill (e.g. "Which verb…" without a tense signal reads as reading detail).
        CONTROLLED_CONTENT_ITEMS.forEach((item) => {
            const inferred = canonicalizeLearningObjective({
                suggestedObjectiveId: item.learningObjectiveId,
                skillTag: item.skillTag,
                type: item.type,
                question: item.question,
                sourceContextSpan: item.sourceContextSpan
            });
            expect(`${item.id}:${inferred.objectiveId}`).toBe(`${item.id}:${item.learningObjectiveId}`);
        });
    });
});
