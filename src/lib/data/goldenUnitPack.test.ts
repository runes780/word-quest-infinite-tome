import {
    GOLDEN_UNIT_PACK,
    GOLDEN_UNIT_PACK_ID,
    GOLDEN_UNIT_PACK_ITEM_COUNT,
    GOLDEN_UNIT_PACK_JSON,
    goldenUnitPackMonsters
} from './goldenUnitPack';
import { MAX_UNIT_PACK_JSON_CHARS, parseUnitPackJson, validateUnitPack } from './unitPack';
import type { SentenceBuildPayload, SpotFixPayload } from './questionInteractions';
import { LEARNING_OBJECTIVES } from './learningObjectives';
import { GRAMMAR_FORM_OBJECTIVE_IDS, questionStemLeaksAnswer } from './controlledContentPack';
import { evaluateGeneratedQuestion } from './generatedContentEval';
import { isGremlinId } from './gremlins';
import { evidenceStrengthForAttempt } from './learningEvidenceContract';
import { canonicalizeObjectiveForQuestion, validateLearningTaskContract } from './learningTaskContract';
import { applyLearningMetadataForSource, buildImmediateRepairQuestion } from '@/store/modules/questionFlow';
import { normalizeMissionMonsters } from './missionSanitizer';
import { lookupDistractorFeedback, MAX_DISTRACTOR_TIP_CHARS, sanitizeDistractorFeedback } from './distractorFeedback';

const countByMechanic = (kind: string) => GOLDEN_UNIT_PACK.items.filter((item) => item.interactionPayload?.kind === kind).length;
const GOLDEN_ITEM_COUNT = 23;
const GOLDEN_PRACTICE_COUNT = 17;
const goldenItem = (id: string) => {
    const item = GOLDEN_UNIT_PACK.items.find((entry) => entry.id === id);
    if (!item) throw new Error(`Golden item ${id} is missing`);
    return item;
};

// The irregular past-tense items (P02 anti-overgeneralization guard) and the
// overgeneralized forms they deliberately bait the learner with.
const IRREGULAR_PAST_IDS = ['past-went-spot-fix', 'past-saw-spot-fix', 'past-went-transfer'] as const;
const OVERGENERALIZED_FORMS = ['goed', 'seed'];
// A regular past form carries -ed as a standalone word (single-word answers and sentence-builder answers alike).
const REGULAR_ED_WORD = /\b[A-Za-z]+ed\b/;

describe('golden upper-primary unit pack', () => {
    test('validates on load with exactly 23 synthetic items across all seven objectives', () => {
        expect(GOLDEN_UNIT_PACK.packId).toBe(GOLDEN_UNIT_PACK_ID);
        expect(GOLDEN_UNIT_PACK.title).toContain('Lost Clockwork Library');
        expect(GOLDEN_UNIT_PACK.items).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(GOLDEN_UNIT_PACK_ITEM_COUNT).toBe(GOLDEN_ITEM_COUNT);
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
        // Every mechanic item is a practice item; the two irregular spot-fix items raised this from 15.
        const mechanicCount = countByMechanic('evidence-highlight') + countByMechanic('spot-fix') + countByMechanic('sentence-build') + countByMechanic('listen-first');
        expect(mechanicCount).toBe(GOLDEN_PRACTICE_COUNT);
        expect(countByMechanic('spot-fix')).toBe(7);
    });

    test('teaches irregular past verbs (go -> went, see -> saw) beside regular -ed and baits the overgeneralization trap', () => {
        const wentSpotFix = goldenItem('past-went-spot-fix');
        const sawSpotFix = goldenItem('past-saw-spot-fix');
        const wentTransfer = goldenItem('past-went-transfer');

        IRREGULAR_PAST_IDS.forEach((id) => {
            const item = goldenItem(id);
            expect(item.learningObjectiveId).toBe('past_tense_basic');
            expect(item.gremlinId).toBe('clock-thief');
            expect(item.type).toBe('grammar');
            expect(item.skillTag.startsWith('past_tense:irregular_')).toBe(true);
            // The stem supplies the base form and withholds the irregular answer.
            expect(item.question).toMatch(/___ \((go|see)\)/);
            expect(questionStemLeaksAnswer(item.question, item.correctAnswer)).toBe(false);
            expect(item.options[item.correctIndex]).toBe(item.correctAnswer);
            expect(REGULAR_ED_WORD.test(item.correctAnswer)).toBe(false);
        });

        // Practice items: the overgeneralized form sits right in the option set so "just add -ed" is tested, not assumed.
        expect(wentSpotFix).toEqual(expect.objectContaining({
            assessmentRole: 'practice',
            skillTag: 'past_tense:irregular_went',
            questionMode: 'typing',
            options: ['went', 'go', 'goes', 'goed'],
            correctAnswer: 'went',
            itemFamilyId: 'family_past_irregular_went',
            contextId: 'golden_past_went_context_1',
            equivalenceGroup: 'equiv_past_irregular_go_went'
        }));
        expect(sawSpotFix).toEqual(expect.objectContaining({
            assessmentRole: 'practice',
            skillTag: 'past_tense:irregular_saw',
            questionMode: 'typing',
            options: ['saw', 'see', 'sees', 'seed'],
            correctAnswer: 'saw',
            itemFamilyId: 'family_past_irregular_saw',
            contextId: 'golden_past_saw_context_1',
            equivalenceGroup: 'equiv_past_irregular_see_saw'
        }));
        [wentSpotFix, sawSpotFix].forEach((item) => {
            expect(item.options.some((option) => OVERGENERALIZED_FORMS.includes(option))).toBe(true);
            expect(OVERGENERALIZED_FORMS).not.toContain(item.correctAnswer);
            // Hints name the trap without revealing the answer.
            expect(item.hint).toContain('-ed');
            expect(item.hint?.toLowerCase().includes(item.correctAnswer.toLowerCase())).toBe(false);
            // Explanations teach the irregular shift and name the overgeneralized form as wrong.
            expect(item.explanation).toMatch(/irregular/i);
            expect(item.explanation).toMatch(/never (goed|seed)/);
            // Grounding sentence carries the real answer for review and repair clozes.
            expect(questionStemLeaksAnswer(item.sourceContextSpan, item.correctAnswer)).toBe(true);
        });

        // Spot & Fix payloads show the disguised (buggy) token and flag the past-time clue token.
        [wentSpotFix, sawSpotFix].forEach((item) => {
            const payload = item.interactionPayload as SpotFixPayload;
            expect(payload.kind).toBe('spot-fix');
            expect(payload.gremlinId).toBe('clock-thief');
            expect(payload.correctFix).toBe(item.correctAnswer);
            expect(payload.fixOptions).toContain(payload.correctFix);
            expect(new Set(payload.fixOptions.map((option) => option.toLowerCase())).size).toBe(payload.fixOptions.length);
            expect(payload.tokens[payload.bugIndex]).not.toBe(payload.correctFix);
            expect(OVERGENERALIZED_FORMS).toContain(payload.tokens[payload.bugIndex]);
            expect(payload.clueIndex).toBeDefined();
            expect(payload.clueIndex).not.toBe(payload.bugIndex);
            expect(payload.tokens.join(' ')).not.toMatch(new RegExp(`\\b${item.correctAnswer}\\b`, 'i'));
        });
        expect((wentSpotFix.interactionPayload as SpotFixPayload).tokens[0]).toBe('Yesterday');
        expect((wentSpotFix.interactionPayload as SpotFixPayload).clueIndex).toBe(0);
        expect((sawSpotFix.interactionPayload as SpotFixPayload).tokens[(sawSpotFix.interactionPayload as SpotFixPayload).clueIndex as number]).toBe('night');

        // Transfer sibling: reviewed, zero support, fresh context, same family + equivalence group.
        expect(wentTransfer).toEqual(expect.objectContaining({
            assessmentRole: 'transfer',
            transferDistance: 'near',
            reviewerStatus: 'system-reviewed',
            supportLevel: 0,
            questionMode: 'choice',
            skillTag: 'past_tense:irregular_went',
            options: ['went', 'go', 'goes', 'going'],
            correctAnswer: 'went',
            itemFamilyId: 'family_past_irregular_went',
            contextId: 'golden_past_went_context_2',
            equivalenceGroup: 'equiv_past_irregular_go_went'
        }));
        expect(wentTransfer.itemFamilyId).toBe(wentSpotFix.itemFamilyId);
        expect(wentTransfer.equivalenceGroup).toBe(wentSpotFix.equivalenceGroup);
        expect(wentTransfer.contextId).not.toBe(wentSpotFix.contextId);
        expect(wentTransfer.question).not.toMatch(/clock tower/i);
        expect(wentTransfer.sourceContextSpan).toBe('Last weekend, Ava went to the museum with her class.');

        // Both moves ship together, so -ed is a rule with exceptions rather than the only rule.
        const pastItems = GOLDEN_UNIT_PACK.items.filter((item) => item.learningObjectiveId === 'past_tense_basic');
        const skillTags = new Set(pastItems.map((item) => item.skillTag));
        expect(skillTags).toEqual(new Set(['past_tense:regular_ed', 'past_tense:regular_played', 'past_tense:irregular_went', 'past_tense:irregular_saw']));
        pastItems.filter((item) => item.skillTag.startsWith('past_tense:regular')).forEach((item) => {
            expect(REGULAR_ED_WORD.test(item.correctAnswer)).toBe(true);
            expect(item.options).not.toContain('goed');
        });
        expect(pastItems.filter((item) => item.skillTag.startsWith('past_tense:irregular'))).toHaveLength(IRREGULAR_PAST_IDS.length);

        // The irregular items ride every generic gate the rest of the pack rides.
        const monstersById = new Map(goldenUnitPackMonsters().map((monster) => [(monster as { packItemId: string }).packItemId, monster]));
        IRREGULAR_PAST_IDS.forEach((id) => {
            const monster = monstersById.get(id)!;
            expect(evaluateGeneratedQuestion(monster, {})).toEqual(expect.objectContaining({ automatedPass: true }));
            expect(validateLearningTaskContract(monster)).toEqual({ accepted: true, reasons: [] });
            expect(monster.learningTask).toEqual(expect.objectContaining({ targetFacet: 'grammar-form' }));
        });
        expect(monstersById.get('past-went-spot-fix')?.learningTask).toEqual(expect.objectContaining({ cognitiveAction: 'transform-form' }));
        expect(monstersById.get('past-went-transfer')?.learningTask).toEqual(expect.objectContaining({ cognitiveAction: 'recognize-form', contextRelation: 'novel-source', encounterRole: 'boss' }));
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
        expect(practice.length).toBe(GOLDEN_PRACTICE_COUNT);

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

    describe('diagnostic distractor feedback (P03)', () => {
        // The key traps the blueprint names: regular -ed, both irregular shape-shifters, the
        // third-person -s routine, and the at/in preposition split.
        const COACHED_ITEM_IDS = [
            'past-visited-spot-fix', 'past-went-spot-fix', 'past-saw-spot-fix', 'present-walks-spot-fix',
            'present-reads-spot-fix', 'prep-at-spot-fix', 'prep-in-month-evidence', 'past-went-transfer'
        ];
        const CANONICAL_CAUSE_TAGS = new Set(['tense_confusion', 'vocab_meaning', 'distractor_trap', 'pronoun_reference', 'inference_gap', 'spelling_or_form', 'collocation_mixup', 'preposition', 'preposition_place_time', 'reading_detail', 'detail']);
        const coachedItems = GOLDEN_UNIT_PACK.items.filter((item) => item.distractorFeedback);
        const allEntries = coachedItems.flatMap((item) => Object.entries(item.distractorFeedback as Record<string, { tip: string; tipZh?: string; causeTag?: string }>).map(([option, entry]) => ({ item, option, entry })));

        test('every coaching key is a real wrong option of its item, never the correct answer, with no bogus or duplicate keys', () => {
            expect(coachedItems.length).toBeGreaterThanOrEqual(8);
            coachedItems.forEach((item) => {
                const map = item.distractorFeedback as Record<string, unknown>;
                Object.keys(map).forEach((option) => {
                    expect(item.options).toContain(option);
                    expect(option.toLowerCase()).not.toBe(item.correctAnswer.toLowerCase());
                });
                // Keys are the exact option text, so a lookup by the chosen option can never miss.
                Object.keys(map).forEach((option) => {
                    expect(lookupDistractorFeedback(item.distractorFeedback, option, 'en')).not.toBeNull();
                });
                // Re-sanitizing an already sanitized map is a fixed point with nothing to warn about.
                expect(sanitizeDistractorFeedback(map, item.options, item.correctAnswer)).toEqual({ value: map, warnings: [] });
            });
            // Nothing leaked in on items that carry no coaching.
            GOLDEN_UNIT_PACK.items.filter((item) => !COACHED_ITEM_IDS.includes(item.id)).forEach((item) => {
                expect(item.distractorFeedback).toBeUndefined();
            });
        });

        test('the eight blueprint trap items coach every wrong option in both languages', () => {
            COACHED_ITEM_IDS.forEach((id) => {
                const item = goldenItem(id);
                const wrongOptions = item.options.filter((option) => option !== item.correctAnswer);
                expect(Object.keys(item.distractorFeedback as object).sort()).toEqual([...wrongOptions].sort());
                wrongOptions.forEach((option) => {
                    expect(lookupDistractorFeedback(item.distractorFeedback, option, 'zh')).not.toBeNull();
                    expect(lookupDistractorFeedback(item.distractorFeedback, option, 'en')).not.toBeNull();
                });
                expect(lookupDistractorFeedback(item.distractorFeedback, item.correctAnswer, 'en')).toBeNull();
            });
            expect(coachedItems.map((item) => item.id).sort()).toEqual([...COACHED_ITEM_IDS].sort());
        });

        test('every tip is concise, encouraging, single-line, bilingual, and tagged with a canonical cause', () => {
            expect(allEntries.length).toBe(COACHED_ITEM_IDS.length * 3);
            allEntries.forEach(({ option, entry }) => {
                expect(entry.tip.trim()).toBe(entry.tip);
                expect(entry.tip.length).toBeGreaterThan(20);
                expect(entry.tip.length).toBeLessThanOrEqual(MAX_DISTRACTOR_TIP_CHARS);
                expect(entry.tipZh?.trim()).toBe(entry.tipZh);
                expect(entry.tipZh?.length).toBeGreaterThan(4);
                expect(entry.tipZh!.length).toBeLessThanOrEqual(MAX_DISTRACTOR_TIP_CHARS);
                expect(`${entry.tip} ${entry.tipZh}`).not.toMatch(/[\u0000-\u001F\u007F]/);
                // Names the chosen option as a word so the learner knows which trap is being explained.
                expect(entry.tip).toMatch(new RegExp(`\\b${option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'));
                // No PII-shaped content: no addresses, phone-like digit runs, or sentinel strings.
                expect(`${entry.tip} ${entry.tipZh}`).not.toMatch(/@|\d{5,}|SENTINEL|sk-/);
                expect(CANONICAL_CAUSE_TAGS.has(entry.causeTag as string)).toBe(true);
            });
        });

        test('the irregular items diagnose the overgeneralized -ed trap on go and see by name', () => {
            const goed = lookupDistractorFeedback(goldenItem('past-went-spot-fix').distractorFeedback, 'goed', 'en');
            const seed = lookupDistractorFeedback(goldenItem('past-saw-spot-fix').distractorFeedback, 'seed', 'en');
            [goed, seed].forEach((coaching) => {
                expect(coaching?.causeTag).toBe('distractor_trap');
                expect(coaching?.tip).toMatch(/-ed/);
                expect(coaching?.tip).toMatch(/shape-shift/i);
            });
            expect(lookupDistractorFeedback(goldenItem('past-went-spot-fix').distractorFeedback, 'goed', 'zh')?.tip).toContain('变形');
            expect(lookupDistractorFeedback(goldenItem('past-saw-spot-fix').distractorFeedback, 'seed', 'zh')?.tip).toContain('不加 -ed');
            expect(lookupDistractorFeedback(goldenItem('present-reads-spot-fix').distractorFeedback, 'readed', 'en')?.causeTag).toBe('distractor_trap');
        });

        test('coaching survives the monster conversion, store metadata, SRS re-serve sanitizing, and the repair round', () => {
            const monstersById = new Map(goldenUnitPackMonsters().map((monster) => [(monster as { packItemId: string }).packItemId, monster]));
            const went = monstersById.get('past-went-spot-fix')!;

            expect(went.distractorFeedback).toEqual(goldenItem('past-went-spot-fix').distractorFeedback);
            expect(applyLearningMetadataForSource(went, 'battle').distractorFeedback).toEqual(went.distractorFeedback);
            // Text-only SRS re-serve: the payload is gone but the diagnostic coaching stays.
            const [reServed] = normalizeMissionMonsters([{ ...went, difficulty: 'medium', interactionPayload: undefined }]);
            expect(reServed.interactionPayload).toBeUndefined();
            expect(reServed.distractorFeedback).toEqual(went.distractorFeedback);

            // Immediate repair: the learner's wrong pick is one of the repair options, so the same
            // trap met again is still explained.
            const repair = buildImmediateRepairQuestion(went, 'goed', 1);
            expect(repair.isImmediateRepair).toBe(true);
            expect(repair.options).toContain('goed');
            expect(repair.distractorFeedback).toEqual(went.distractorFeedback);
            expect(lookupDistractorFeedback(repair.distractorFeedback, 'goed', 'en')?.causeTag).toBe('distractor_trap');
            expect(lookupDistractorFeedback(repair.distractorFeedback, repair.options[repair.correct_index], 'en')).toBeNull();

            // Every coached golden item keeps its coaching through evaluation unchanged.
            coachedItems.forEach((item) => {
                const monster = monstersById.get(item.id)!;
                expect(evaluateGeneratedQuestion(monster, {}).automatedPass).toBe(true);
            });
        });
    });

    // --- Mechanic-as-scaffold ladder (P10) ----------------------------------------
    describe('mechanic-as-scaffold ladder authoring (P10)', () => {
        const monstersById = new Map(goldenUnitPackMonsters().map((monster) => [(monster as { packItemId: string }).packItemId, monster]));

        test('the regular and irregular past spot-fix items opt into L0 free input, and nothing else does', () => {
            const spotFixIds = GOLDEN_UNIT_PACK.items
                .filter((item) => item.interactionPayload?.kind === 'spot-fix')
                .map((item) => item.id);
            const freeInputIds = spotFixIds.filter((id) => (goldenItem(id).interactionPayload as SpotFixPayload).allowFreeInput === true);
            expect(freeInputIds.sort()).toEqual(['past-visited-spot-fix', 'past-went-spot-fix']);

            // The flag is inert on every path the pack actually plays at level 1 or 2: it only rides along.
            spotFixIds.forEach((id) => {
                const item = goldenItem(id);
                expect(item.supportLevel).toBe(1);
                const payload = item.interactionPayload as SpotFixPayload;
                // A typed trap must still meet its authored coaching, so the fix options are the stem options.
                expect([...payload.fixOptions].sort()).toEqual([...item.options].sort());
                expect(payload.fixOptions).toContain(payload.correctFix);
            });
            const went = monstersById.get('past-went-spot-fix')!;
            expect(applyLearningMetadataForSource(went, 'battle').interactionPayload).toEqual(went.interactionPayload);
            expect((applyLearningMetadataForSource(went, 'battle').interactionPayload as SpotFixPayload).allowFreeInput).toBe(true);
            // The immediate repair runs at support level 2, so it keeps the choices scaffold, never the typing box.
            const repair = buildImmediateRepairQuestion(went, 'goed', 1);
            expect(repair.supportLevel).toBeGreaterThanOrEqual(2);
            expect(repair.interactionPayload).toEqual(went.interactionPayload);
        });

        test('two sentence builders carry 1..2 trap tiles that never collide with the words the sentence needs', () => {
            const builds = GOLDEN_UNIT_PACK.items.filter((item) => item.interactionPayload?.kind === 'sentence-build');
            const trapped = builds.filter((item) => (item.interactionPayload as SentenceBuildPayload).distractorTiles !== undefined);
            expect(trapped.map((item) => item.id).sort()).toEqual(['past-visited-build', 'prep-at-build']);

            builds.forEach((item) => {
                const payload = item.interactionPayload as SentenceBuildPayload;
                // The backwards-compatibility contract: `tiles` is still an exact permutation of `correctOrder`.
                expect([...payload.tiles].sort()).toEqual([...payload.correctOrder].sort());
            });

            trapped.forEach((item) => {
                const payload = item.interactionPayload as SentenceBuildPayload;
                const traps = payload.distractorTiles ?? [];
                expect(traps.length).toBeGreaterThanOrEqual(1);
                expect(traps.length).toBeLessThanOrEqual(2);
                const needed = new Set(payload.correctOrder.map((word) => word.toLowerCase()));
                // Every trap is a reviewed distractor of the same construct: the family's Spot & Fix
                // item offers it (and coaches it), so the trap is a real misconception, never a random word.
                const sibling = GOLDEN_UNIT_PACK.items.find((entry) =>
                    entry.id !== item.id
                    && entry.equivalenceGroup === item.equivalenceGroup
                    && entry.interactionPayload?.kind === 'spot-fix'
                );
                expect(sibling).toBeTruthy();
                const reviewedDistractors = new Set(((sibling!.interactionPayload as SpotFixPayload).fixOptions).map((option) => option.toLowerCase()));
                traps.forEach((trap) => {
                    expect(needed.has(trap.toLowerCase())).toBe(false);
                    expect(reviewedDistractors.has(trap.toLowerCase())).toBe(true);
                    expect(lookupDistractorFeedback(sibling!.distractorFeedback, trap, 'en')).not.toBeNull();
                });
            });

            expect((goldenItem('past-visited-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['visit']);
            expect((goldenItem('prep-at-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['in', 'on']);
            // Traps survive the store pipeline sanitizer and the JSON round trip verbatim.
            const built = monstersById.get('prep-at-build')!;
            expect(applyLearningMetadataForSource(built, 'battle').interactionPayload).toEqual(built.interactionPayload);
            expect(parseUnitPackJson(GOLDEN_UNIT_PACK_JSON).pack?.items.find((item) => item.id === 'past-visited-build')?.interactionPayload).toEqual(
                goldenItem('past-visited-build').interactionPayload
            );
        });
    });
});
