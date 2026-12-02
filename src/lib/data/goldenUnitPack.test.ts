import {
    GOLDEN_UNIT_PACK,
    GOLDEN_UNIT_PACK_ID,
    GOLDEN_UNIT_PACK_ITEM_COUNT,
    GOLDEN_UNIT_PACK_JSON,
    goldenUnitPackMonsters
} from './goldenUnitPack';
import { MAX_UNIT_PACK_JSON_CHARS, parseUnitPackJson, validateUnitPack } from './unitPack';
import { LEARNING_OBJECTIVES } from './learningObjectives';
import { GRAMMAR_FORM_OBJECTIVE_IDS, questionStemLeaksAnswer } from './controlledContentPack';
import { evaluateGeneratedQuestion } from './generatedContentEval';
import { isGremlinId } from './gremlins';
import { evidenceStrengthForAttempt } from './learningEvidenceContract';
import { canonicalizeObjectiveForQuestion, validateLearningTaskContract } from './learningTaskContract';
import { applyLearningMetadataForSource } from '@/store/modules/questionFlow';
import { normalizeMissionMonsters } from './missionSanitizer';

const countByMechanic = (kind: string) => GOLDEN_UNIT_PACK.items.filter((item) => item.interactionPayload?.kind === kind).length;

describe('golden upper-primary unit pack', () => {
    test('validates on load with exactly 20 synthetic items across all seven objectives', () => {
        expect(GOLDEN_UNIT_PACK.packId).toBe(GOLDEN_UNIT_PACK_ID);
        expect(GOLDEN_UNIT_PACK.title).toContain('Lost Clockwork Library');
        expect(GOLDEN_UNIT_PACK.items).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(GOLDEN_UNIT_PACK.items).toHaveLength(20);
        expect(GOLDEN_UNIT_PACK.reviewerStatus).toBe('system-reviewed');

        const objectives = new Set(GOLDEN_UNIT_PACK.items.map((item) => item.learningObjectiveId));
        LEARNING_OBJECTIVES.forEach((objective) => {
            expect(objectives.has(objective.objectiveId)).toBe(true);
        });
        expect(GOLDEN_UNIT_PACK.items.every((item) => item.sourceContextSpan.length > 0)).toBe(true);
    });

    test('ships at least 4 evidence-highlight, 4 spot-fix, 3 sentence-build, and 3 listen-first items', () => {
        expect(countByMechanic('evidence-highlight')).toBeGreaterThanOrEqual(4);
        expect(countByMechanic('spot-fix')).toBeGreaterThanOrEqual(4);
        expect(countByMechanic('sentence-build')).toBeGreaterThanOrEqual(3);
        expect(countByMechanic('listen-first')).toBeGreaterThanOrEqual(3);
        expect(countByMechanic('evidence-highlight') + countByMechanic('spot-fix') + countByMechanic('sentence-build') + countByMechanic('listen-first')).toBe(15);
    });

    test('includes reviewed day-1, day-7, and transfer variants with contexts distinct from practice', () => {
        const practiceContexts = new Set(GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'practice').map((item) => item.contextId));
        const probes = GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'delayed-probe');
        const transfers = GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'transfer');

        expect(probes.map((probe) => probe.probeStage).sort()).toEqual(['day-1', 'day-1', 'day-7']);
        expect(transfers.length).toBeGreaterThanOrEqual(2);
        [...probes, ...transfers].forEach((item) => {
            expect(practiceContexts.has(item.contextId)).toBe(false);
            expect(['system-reviewed', 'educator-approved', 'educator-edited']).toContain(item.reviewerStatus);
            expect(item.supportLevel).toBe(0);
        });
        expect(new Set(GOLDEN_UNIT_PACK.items.map((item) => item.contextId)).size).toBe(GOLDEN_UNIT_PACK.items.length);
    });

    test('every grammar-form stem withholds its answer and every hint avoids revealing it', () => {
        GOLDEN_UNIT_PACK.items.forEach((item) => {
            if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId)) {
                expect(questionStemLeaksAnswer(item.question, item.correctAnswer)).toBe(false);
            }
            if (item.correctAnswer.length >= 4) {
                expect(item.hint?.toLowerCase().includes(item.correctAnswer.toLowerCase())).toBe(false);
            }
            expect(item.explanation.split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(4);
        });
    });

    test('every item passes the generated-content safety and integrity evaluation', () => {
        goldenUnitPackMonsters().forEach((monster) => {
            const result = evaluateGeneratedQuestion(monster, {});
            if (!result.automatedPass) {
                throw new Error(`${(monster as { packItemId: string }).packItemId} failed: ${JSON.stringify(result.axes)}`);
            }
            expect(result.automatedPass).toBe(true);
            expect(result.qualityReport.rejectReasons).toEqual([]);
        });
    });

    test('measurement items earn delayed or transfer evidence, practice items never do', () => {
        goldenUnitPackMonsters().forEach((monster) => {
            const strength = evidenceStrengthForAttempt({
                learningObjectiveId: monster.learningObjectiveId,
                objectiveClassificationStatus: monster.objectiveClassificationStatus,
                reviewerStatus: monster.reviewerStatus,
                assessmentRole: monster.assessmentRole,
                transferDistance: monster.transferDistance,
                supportLevel: monster.supportLevel,
                hintUsed: false
            });
            if (monster.assessmentRole === 'delayed-probe') expect(strength).toBe('delayed-independent');
            else if (monster.assessmentRole === 'transfer') expect(strength).toBe('transfer-independent');
            else expect(strength).toBe('independent');
        });
    });

    test('every golden item keeps its reviewed objective through the store pipeline (contract locked, generic stems never re-inferred)', () => {
        goldenUnitPackMonsters().forEach((monster) => {
            expect(monster.learningTask).toBeTruthy();
            expect(validateLearningTaskContract(monster)).toEqual({ accepted: true, reasons: [] });
            expect(canonicalizeObjectiveForQuestion({ suggestedObjectiveId: monster.learningObjectiveId, skillTag: monster.skillTag, type: monster.type, question: monster.question, sourceContextSpan: monster.sourceContextSpan, learningTask: monster.learningTask }).objectiveId).toBe(monster.learningObjectiveId);
            const throughPipeline = applyLearningMetadataForSource(monster, 'battle');
            expect(throughPipeline.learningObjectiveId).toBe(monster.learningObjectiveId);
            expect(throughPipeline.objectiveClassificationStatus).toBe('canonical');
            expect(throughPipeline.interactionPayload).toEqual(monster.interactionPayload);
        });
        const spotFix = goldenUnitPackMonsters().find((monster) => (monster as { packItemId: string }).packItemId === 'past-visited-spot-fix')!;
        expect(spotFix.learningTask).toEqual(expect.objectContaining({ targetFacet: 'grammar-form', cognitiveAction: 'transform-form' }));
    });

    test('gremlin tags resolve to registered Misconception Gremlins', () => {
        GOLDEN_UNIT_PACK.items.forEach((item) => {
            expect(item.gremlinId === undefined || isGremlinId(item.gremlinId)).toBe(true);
        });
    });

    test('every practice stem stays self-contained on the text-only SRS re-serve path (no mechanic instructions)', () => {
        const mechanicInstructions = /^(One word is wrong|Put the word tiles|Listen first|Read the story\. Tap|Tap the sentence)/i;
        const practice = goldenUnitPackMonsters().filter((monster) => monster.assessmentRole === 'practice');
        expect(practice.length).toBe(15);

        practice.forEach((monster) => {
            expect(monster.question).not.toMatch(mechanicInstructions);
            // What an FSRS card stores and later re-serves: question text, options, correct index,
            // answer, source span, and the task contract (never the interaction payload).
            const [reServed] = normalizeMissionMonsters([{
                ...monster,
                difficulty: 'medium',
                hint: monster.hint ?? 'Look for the clue word.',
                interactionPayload: undefined
            }]);
            expect(reServed).toBeTruthy();
            expect(reServed.question).not.toMatch(mechanicInstructions);
            expect(reServed.options[reServed.correct_index]).toBe(monster.correctAnswer);
            expect(reServed.learningObjectiveId).toBe(monster.learningObjectiveId);
            if (monster.type === 'reading' || monster.type === 'vocab') {
                expect(reServed.question).toContain(monster.sourceContextSpan as string);
            } else {
                expect(reServed.question).toMatch(/___|\(\w+\)|Choose/);
            }
        });
    });

    test('gremlin tags resolve to registered Misconception Gremlins', () => {
        GOLDEN_UNIT_PACK.items.forEach((item) => {
            if (item.gremlinId) expect(isGremlinId(item.gremlinId)).toBe(true);
            const payloadGremlin = item.interactionPayload && 'gremlinId' in item.interactionPayload ? item.interactionPayload.gremlinId : undefined;
            if (payloadGremlin) expect(isGremlinId(payloadGremlin)).toBe(true);
        });
        expect([...new Set(GOLDEN_UNIT_PACK.items.map((item) => item.gremlinId).filter(Boolean))]).toEqual(
            expect.arrayContaining(['clock-thief', 'echo-skip', 'signpost', 'mirror-trick', 'fog-clue', 'word-swap'])
        );
    });

    test('serialises to a compact JSON that round-trips through the validator', () => {
        expect(GOLDEN_UNIT_PACK_JSON.length).toBeLessThan(MAX_UNIT_PACK_JSON_CHARS);
        const parsed = parseUnitPackJson(GOLDEN_UNIT_PACK_JSON);
        expect(parsed.valid).toBe(true);
        expect(parsed.quarantined).toEqual([]);
        expect(parsed.pack).toEqual(GOLDEN_UNIT_PACK);
        expect(JSON.stringify(parsed.pack)).not.toMatch(/SENTINEL|studentName|schoolId|apiKey|@/);
    });

    test('a hand-edited leaky stem is caught by the same validator the pack is built with', () => {
        const tampered = JSON.parse(GOLDEN_UNIT_PACK_JSON) as { items: Array<Record<string, unknown>> };
        tampered.items[0].question = 'Read: "Yesterday, Mia visited the clockwork library." Complete: Mia ___ the library.';
        const result = validateUnitPack(tampered);
        expect(result.valid).toBe(true);
        expect(result.quarantined).toEqual([{ index: 0, itemId: 'past-visited-spot-fix', reason: 'answer-leaking-stem' }]);
    });
});
