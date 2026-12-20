import {
    DEFAULT_DRAFT_ITEM_LIMIT,
    DRAFT_MECHANICS,
    MAX_DRAFT_ITEMS,
    SAMPLE_DRAFT_PASSAGES,
    detectPassagePrivacyWarning,
    draftItemsFromPassage
} from './passagePackDrafter';
import { inspectStudioItemForSignOff } from './educatorSignOff';
import { questionStemLeaksAnswer } from './controlledContentPack';
import { hasBilingualCoaching } from './educatorSignOff';
import { wrongOptionsOf } from './printableWorksheet';
import { buildReviewedUnitPack, validateUnitPack, type UnitPackItem } from './unitPack';
import type { EvidenceHighlightPayload, ListenFirstPayload, QuestionInteractionKind, SentenceBuildPayload, SpotFixPayload } from './questionInteractions';
import { GRAMMAR_FORM_OBJECTIVE_IDS } from './controlledContentPack';

const IRREGULAR_PASSAGE = 'Yesterday, Mia went to the park. Last week, Leo made a paper kite and wrote a short note. Then Ava flew a red kite on the hill. Every morning, Tom walks to school. The library opens at nine o’clock. Later, Sam saw a bird under a tree.';

function itemsOf(passage: string, maxItems?: number): UnitPackItem[] {
    return draftItemsFromPassage({ passage, maxItems }).items;
}

function byKind(items: readonly UnitPackItem[], kind: QuestionInteractionKind): UnitPackItem[] {
    return items.filter((item) => item.interactionPayload?.kind === kind);
}

describe('SAMPLE_DRAFT_PASSAGES', () => {
    test('are two synthetic, bilingual-titled passages of 4–6 sentences with no contact details', () => {
        expect(SAMPLE_DRAFT_PASSAGES).toHaveLength(2);
        SAMPLE_DRAFT_PASSAGES.forEach((sample) => {
            expect(sample.id).toMatch(/^[a-z][a-z0-9-]+$/);
            expect(sample.title.length).toBeGreaterThan(3);
            expect(sample.titleZh.length).toBeGreaterThan(1);
            const sentenceCount = sample.text.split(/(?<=[.!?])\s+/).filter((sentence) => sentence.trim()).length;
            expect(sentenceCount).toBeGreaterThanOrEqual(4);
            expect(sentenceCount).toBeLessThanOrEqual(6);
            expect(detectPassagePrivacyWarning(sample.text)).toEqual({ hasWarning: false, reasons: [] });
            // Synthetic names only: no real school, classroom, or guardian wording.
            expect(sample.text).not.toMatch(/school|classroom|parent|guardian|@|\d{3}/i);
        });
        expect(SAMPLE_DRAFT_PASSAGES[0].text).toMatch(/\b(went|bought|flew|saw)\b/);
        expect(SAMPLE_DRAFT_PASSAGES[0].text).toMatch(/\bpainted\b/);
        expect(SAMPLE_DRAFT_PASSAGES[1].text).toMatch(/\b(found|gave)\b/);
        expect(SAMPLE_DRAFT_PASSAGES[1].text).toMatch(/\bplanted\b/);
        expect(SAMPLE_DRAFT_PASSAGES[1].text).toMatch(/\b(walks|waters|keeps)\b/);
        expect(SAMPLE_DRAFT_PASSAGES[1].text).toMatch(/\b(behind|under|near|in)\b/);
        expect(SAMPLE_DRAFT_PASSAGES[1].text).toMatch(/\b(he|she|it)\b/);
    });
});

describe('draftItemsFromPassage', () => {
    describe.each(SAMPLE_DRAFT_PASSAGES.map((sample) => [sample.title, sample.text] as const))('sample passage “%s”', (_title, passage) => {
        const result = draftItemsFromPassage({ passage });
        const items = result.items;

        test('drafts valid, leak-free practice items spanning all four mechanics', () => {
            expect(result.ok).toBe(true);
            expect(result.error).toBeUndefined();
            expect(result.privacyWarning).toEqual({ hasWarning: false, reasons: [] });
            expect(items.length).toBeGreaterThanOrEqual(6);
            expect(items.length).toBeLessThanOrEqual(DEFAULT_DRAFT_ITEM_LIMIT);
            expect(result.summary.total).toBe(items.length);
            expect(result.summary.sentencesAnalyzed).toBeGreaterThanOrEqual(4);
            DRAFT_MECHANICS.forEach((mechanic) => {
                expect(result.summary.byMechanic[mechanic]).toBeGreaterThan(0);
                expect(items.filter((item) => item.interactionPayload?.kind === mechanic)).toHaveLength(result.summary.byMechanic[mechanic]);
            });
            // The four mechanics really are all there, not just counted.
            expect(byKind(items, 'spot-fix').length).toBeGreaterThan(0);
            expect(byKind(items, 'sentence-build').length).toBeGreaterThan(0);
            expect(byKind(items, 'evidence-highlight').length).toBeGreaterThan(0);
            expect(byKind(items, 'listen-first').length).toBeGreaterThan(0);
            expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
        });

        test('every item passes buildReviewedUnitPack, is ready for educator sign-off, and never prints its answer', () => {
            items.forEach((item) => {
                // Schema: the item validates on its own inside a pack.
                const single = validateUnitPack({
                    format: 'word-quest-unit-pack',
                    version: 1,
                    packId: 'single-check',
                    title: 'Single check',
                    reviewerStatus: 'educator-edited',
                    items: [item, ...items.filter((other) => other.id !== item.id).slice(0, 2)]
                });
                expect(single.valid).toBe(true);
                expect(single.quarantined).toEqual([]);
                // Leak-free: the stem never prints the answer, for every objective, not only grammar-form ones.
                expect(questionStemLeaksAnswer(item.question, item.correctAnswer)).toBe(false);
                if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId) && item.interactionPayload?.kind !== 'sentence-build') expect(item.question).toMatch(/___( \([a-z]+\))?/);
                // Sign-off: the blocking audits pass, and the advisory coaching audit passes too.
                const inspection = inspectStudioItemForSignOff(item);
                expect(inspection.readyToApprove).toBe(true);
                expect(inspection.blockingIssues).toEqual([]);
                expect(inspection.checks.find((check) => check.id === 'distractor-coaching')?.passed).toBe(true);
                expect(inspection.checks.find((check) => check.id === 'gremlin-tagged')?.passed).toBe(true);
                const wrongOptions = wrongOptionsOf(item);
                expect(wrongOptions).toHaveLength(3);
                wrongOptions.forEach((option) => {
                    const entry = item.distractorFeedback?.[option];
                    expect(hasBilingualCoaching(entry)).toBe(true);
                    expect(entry?.tip.length).toBeGreaterThan(10);
                    expect(entry?.tipZh.length).toBeGreaterThan(4);
                });
                expect(item.distractorFeedback?.[item.correctAnswer]).toBeUndefined();
            });
            // And the whole draft is a valid pack exactly as an export would carry it.
            const pack = buildReviewedUnitPack({ packId: 'draft-check', title: 'Draft check', reviewerStatus: 'educator-edited', items });
            expect(pack.items).toHaveLength(items.length);
            expect(pack.reviewerStatus).toBe('educator-edited');
        });

        test('never auto-promotes a draft to a measurement role or an approved status', () => {
            items.forEach((item) => {
                expect(item.assessmentRole).toBe('practice');
                expect(item.reviewerStatus).toBe('educator-edited');
                expect(item.attemptKind).toBe('practice');
                expect(item.probeStage).toBeUndefined();
                expect(item.transferDistance).toBe('same-context');
                expect(item.supportLevel).toBe(1);
            });
        });

        test('is deterministic: the same passage always drafts identical items', () => {
            const again = draftItemsFromPassage({ passage });
            expect(JSON.stringify(again)).toEqual(JSON.stringify(result));
            expect(itemsOf(passage).map((item) => item.id)).toEqual(items.map((item) => item.id));
        });
    });

    test('irregular past verbs draft Clock-Thief Spot & Fix items with authentic -ed overgeneralisation traps and free input', () => {
        const spotFix = byKind(itemsOf(IRREGULAR_PASSAGE, MAX_DRAFT_ITEMS), 'spot-fix');
        const irregular = spotFix.filter((item) => item.skillTag?.startsWith('past_tense:irregular_'));
        const trapsByAnswer: Record<string, string> = { went: 'goed', made: 'maked', wrote: 'writed', flew: 'flied', saw: 'seed' };
        expect(Object.keys(trapsByAnswer).every((answer) => irregular.some((item) => item.correctAnswer === answer))).toBe(true);
        irregular.forEach((item) => {
            const payload = item.interactionPayload as SpotFixPayload;
            const trap = trapsByAnswer[item.correctAnswer];
            expect(trap).toBeDefined();
            expect(item.learningObjectiveId).toBe('past_tense_basic');
            expect(item.gremlinId).toBe('clock-thief');
            expect(payload.gremlinId).toBe('clock-thief');
            expect(payload.allowFreeInput).toBe(true);
            expect(payload.tokens[payload.bugIndex]).toBe(trap);
            expect(payload.correctFix).toBe(item.correctAnswer);
            expect(payload.fixOptions).toEqual(expect.arrayContaining([trap, item.correctAnswer]));
            expect(item.options).toEqual(expect.arrayContaining([trap]));
            expect(item.options[item.correctIndex]).toBe(item.correctAnswer);
            expect(new Set(item.options).size).toBe(4);
            // Leak-free stem: the base form in parentheses, the answer nowhere in the stem.
            expect(item.question).toMatch(/___ \([a-z]+\) .*Choose the correct past-tense verb\.$/);
            expect(questionStemLeaksAnswer(item.question, item.correctAnswer)).toBe(false);
            expect(questionStemLeaksAnswer(item.sourceContextSpan, item.correctAnswer)).toBe(true);
            expect(payload.clueIndex).toBeDefined();
            expect(payload.clueIndex).not.toBe(payload.bugIndex);
            expect(item.distractorFeedback?.[trap]?.causeTag).toBe('distractor_trap');
            expect(item.distractorFeedback?.[trap]?.tip).toMatch(/-ed/);
            expect(item.distractorFeedback?.[trap]?.tipZh).toMatch(/-ed/);
            expect(item.explanation).toMatch(new RegExp(`never ${trap}`));
        });
    });

    test('regular -ed verbs draft Clock-Thief items whose bug is the stolen base form, with no fake irregular trap', () => {
        const saw = itemsOf(IRREGULAR_PASSAGE, MAX_DRAFT_ITEMS).find((candidate) => candidate.correctAnswer === 'saw');
        expect(saw?.skillTag).toMatch(/^past_tense:irregular_/);
        const painted = itemsOf('Yesterday, Mia painted a small red flag for the kite. Then Leo opened the box and checked the map.', MAX_DRAFT_ITEMS)
            .filter((candidate) => candidate.interactionPayload?.kind === 'spot-fix' && ['painted', 'opened', 'checked'].includes(candidate.correctAnswer));
        expect(painted.map((entry) => entry.correctAnswer).sort()).toEqual(['checked', 'opened', 'painted']);
        painted.forEach((entry) => {
            const payload = entry.interactionPayload as SpotFixPayload;
            const base = payload.tokens[payload.bugIndex];
            expect(entry.skillTag).toMatch(/^past_tense:regular_/);
            expect(entry.gremlinId).toBe('clock-thief');
            expect(payload.gremlinId).toBe('clock-thief');
            // The Clock-Thief stole the -ed: the bug is the bare base form, and the trap list holds no fake irregular form.
            expect(payload.correctFix).toBe(entry.correctAnswer);
            expect(base).not.toBe(entry.correctAnswer);
            expect(payload.fixOptions).toEqual([entry.correctAnswer, base, `${base}s`, `${base}ing`]);
            expect(payload.allowFreeInput).toBe(true);
            expect(payload.clueIndex).toBeDefined();
        });
    });

    test('third-person -s routine verbs draft Echo-Skip items only beside a routine cue', () => {
        const items = itemsOf('Every morning, Mia walks to school. Every day, the cat sleeps on the mat and drinks milk. Yesterday, Mia walked to the park.', MAX_DRAFT_ITEMS);
        const present = items.filter((entry) => entry.learningObjectiveId === 'present_simple' && entry.interactionPayload?.kind !== 'sentence-build');
        expect(present.length).toBeGreaterThan(0);
        present.forEach((entry) => {
            expect(entry.gremlinId).toBe('echo-skip');
            expect(entry.question).toMatch(/Choose the correct verb form\.|Which verb completes the sentence\?$/);
            expect(entry.options).toEqual(expect.arrayContaining([entry.correctAnswer, entry.correctAnswer.slice(0, -1)]));
            const payload = entry.interactionPayload;
            if (payload?.kind === 'spot-fix') {
                expect((payload as SpotFixPayload).tokens[(payload as SpotFixPayload).bugIndex]).toBe(entry.correctAnswer.slice(0, -1));
                expect((payload as SpotFixPayload).gremlinId).toBe('echo-skip');
                expect((payload as SpotFixPayload).allowFreeInput).toBeUndefined();
            }
        });
        // "walked" in the third sentence is a past-tense target, not a present one, and it is coached as such.
        expect(items.some((entry) => entry.correctAnswer === 'walked')).toBe(true);
        // A routine verb without any routine cue is never drafted as present simple.
        expect(itemsOf('Mia walks to school. The library opens at nine o’clock. Leo reads a book.', MAX_DRAFT_ITEMS)
            .filter((entry) => entry.interactionPayload?.kind !== 'sentence-build')
            .some((entry) => entry.learningObjectiveId === 'present_simple')).toBe(false);
    });

    test('place and time prepositions draft Signpost items: time cues get a clue index, place cues never do', () => {
        const items = itemsOf('Every summer, the library opens at nine o’clock. Yesterday, Mia found a key under the old bridge. Last week, Leo sat near a tall tree and looked in the box.', MAX_DRAFT_ITEMS)
            .filter((entry) => entry.learningObjectiveId === 'preposition_place_time' && entry.interactionPayload?.kind === 'spot-fix');
        expect(items.length).toBeGreaterThanOrEqual(3);
        items.forEach((entry) => {
            expect(entry.gremlinId).toBe('signpost');
            expect(entry.question).toMatch(/Choose the (preposition|preposition for the (place|clock time|day|longer period))\.$/);
            expect(entry.options.some((option) => ['in', 'on', 'at', 'under', 'beside', 'between', 'behind', 'near'].includes(option))).toBe(true);
            const payload = entry.interactionPayload;
            if (payload?.kind === 'spot-fix') {
                expect((payload as SpotFixPayload).gremlinId).toBe('signpost');
                expect((payload as SpotFixPayload).tokens[(payload as SpotFixPayload).bugIndex]).not.toBe(entry.correctAnswer);
            }
        });
        const clock = items.find((entry) => entry.correctAnswer === 'at');
        const under = items.find((entry) => entry.correctAnswer === 'under');
        const near = items.find((entry) => entry.correctAnswer === 'near');
        expect(clock?.question).toContain('Choose the preposition for the clock time.');
        expect((clock?.interactionPayload as SpotFixPayload).clueIndex).toBeDefined();
        expect((clock?.interactionPayload as SpotFixPayload).tokens[(clock?.interactionPayload as SpotFixPayload).clueIndex ?? -1]).toBe('nine');
        expect(under?.question).toContain('Choose the preposition for the place.');
        expect(under?.interactionPayload).not.toHaveProperty('clueIndex');
        expect(near?.question).toContain('Choose the preposition for the place.');
        expect(near?.interactionPayload).not.toHaveProperty('clueIndex');
        expect(under?.distractorFeedback?.between?.tipZh).toMatch(/between/);
    });

    test('Sentence Builder drafts a real permutation of a 5–9 word passage sentence with four distinct, coached orders', () => {
        const builds = byKind(itemsOf(IRREGULAR_PASSAGE, MAX_DRAFT_ITEMS), 'sentence-build');
        expect(builds.length).toBeGreaterThan(0);
        builds.forEach((item) => {
            const payload = item.interactionPayload as SentenceBuildPayload;
            expect(payload.tiles.length).toBeGreaterThanOrEqual(5);
            expect(payload.tiles.length).toBeLessThanOrEqual(12);
            expect([...payload.tiles].sort()).toEqual([...payload.correctOrder].sort());
            expect(payload.tiles).not.toEqual(payload.correctOrder);
            expect(payload.tiles.join(' ')).not.toBe(payload.correctOrder.join(' '));
            expect(item.options).toHaveLength(4);
            expect(new Set(item.options.map((option) => option.toLowerCase())).size).toBe(4);
            expect(item.options[item.correctIndex]).toBe(item.correctAnswer);
            expect(item.question).toMatch(/^Choose the sentence that is built correctly\. /);
            expect(item.options.filter((option) => option !== item.correctAnswer).every((option) => Boolean(item.distractorFeedback?.[option]?.tipZh))).toBe(true);
            expect(['past_tense_basic', 'present_simple', 'preposition_place_time']).toContain(item.learningObjectiveId);
        });
    });

    test('Evidence Highlight drafts a detail question whose proof is the exact passage sentence that states the fact', () => {
        const evidence = byKind(itemsOf(SAMPLE_DRAFT_PASSAGES[0].text), 'evidence-highlight');
        expect(evidence).toHaveLength(2);
        evidence.forEach((item) => {
            const payload = item.interactionPayload as EvidenceHighlightPayload;
            expect(item.learningObjectiveId).toBe('reading_detail');
            expect(item.gremlinId).toBe('fog-clue');
            expect(item.type).toBe('reading');
            expect(item.question).toMatch(/^Read the passage, then answer: (What|Where) did .+\?$/);
            expect(payload.passageSegments.length).toBeGreaterThanOrEqual(3);
            expect(payload.evidenceIndices).toHaveLength(1);
            const proof = payload.passageSegments[payload.evidenceIndices[0]];
            expect(proof).toContain(item.correctAnswer);
            expect(proof).toBe(item.sourceContextSpan);
            expect(payload.scaffoldCandidateIndices).toEqual(expect.arrayContaining(payload.evidenceIndices));
            expect(item.options.filter((option) => option !== item.correctAnswer)).toEqual(expect.arrayContaining([expect.stringMatching(/./)]));
            expect(new Set(item.options).size).toBe(4);
        });
        const paint = evidence.find((item) => item.question.includes('What did Maya paint?'));
        expect(paint?.correctAnswer).toBe('a small red flag');
        expect(paint?.options).toEqual(expect.arrayContaining(['a red kite']));
    });

    test('Listen First drafts an audio-first cloze from a clear passage sentence', () => {
        const listen = byKind(itemsOf(SAMPLE_DRAFT_PASSAGES[1].text), 'listen-first');
        expect(listen.length).toBeGreaterThanOrEqual(1);
        listen.forEach((item) => {
            const payload = item.interactionPayload as ListenFirstPayload;
            expect(payload.hideTextByDefault).toBe(true);
            expect(payload.transcriptHint).toMatch(/___ \([a-z]+\)/);
            expect(payload.spokenText).toBe(item.sourceContextSpan);
            expect(item.question).toContain(payload.transcriptHint);
            expect(item.questionMode).toBe('choice');
        });
    });

    test('respects maxItems and never exceeds the hard cap', () => {
        expect(itemsOf(SAMPLE_DRAFT_PASSAGES[0].text, 3)).toHaveLength(3);
        expect(itemsOf(SAMPLE_DRAFT_PASSAGES[0].text, 1)).toHaveLength(1);
        expect(itemsOf(SAMPLE_DRAFT_PASSAGES[0].text, 100).length).toBeLessThanOrEqual(MAX_DRAFT_ITEMS);
        expect(itemsOf(SAMPLE_DRAFT_PASSAGES[0].text, 0)).toHaveLength(1);
        expect(itemsOf(SAMPLE_DRAFT_PASSAGES[0].text, Number.NaN)).toHaveLength(DEFAULT_DRAFT_ITEM_LIMIT);
    });

    test('a short selection still spans as many mechanics as the passage allows', () => {
        const three = itemsOf(SAMPLE_DRAFT_PASSAGES[0].text, 3);
        expect(new Set(three.map((item) => item.interactionPayload?.kind)).size).toBe(3);
    });

    test('drops any candidate that would leak its answer, instead of returning it', () => {
        // Both past verbs repeat inside their own sentence, so every verb cloze would print the answer: none is returned.
        const leaky = draftItemsFromPassage({ passage: 'Yesterday, Mia went out and went back. Last week, Leo saw a bird and saw a fish.' });
        expect(leaky.items.every((item) => item.correctAnswer !== 'went' && item.correctAnswer !== 'saw')).toBe(true);
        leaky.items.forEach((item) => expect(questionStemLeaksAnswer(item.question, item.correctAnswer)).toBe(false));
        // Mixed: the leaking verb is dropped while the clean sentence still drafts.
        const mixed = itemsOf('Yesterday, Mia went out and went back. Last week, Leo bought a red kite.', 12);
        expect(mixed.some((item) => item.correctAnswer === 'went')).toBe(false);
        expect(mixed.some((item) => item.correctAnswer === 'bought')).toBe(true);
    });

    test('short, blank, non-English, and target-free passages return a clean bilingual error without throwing', () => {
        const blank = draftItemsFromPassage({ passage: '   \n  ' });
        expect(blank).toEqual(expect.objectContaining({ ok: false, items: [], error: expect.stringMatching(/Paste an English passage/i), errorZh: expect.stringMatching(/请先粘贴/) }));
        expect(blank.summary).toEqual({ total: 0, byMechanic: expect.objectContaining({ 'spot-fix': 0 }), sentencesAnalyzed: 0 });

        const oneSentence = draftItemsFromPassage({ passage: 'Yesterday, Mia went to the park.' });
        expect(oneSentence.ok).toBe(false);
        expect(oneSentence.error).toMatch(/at least two complete English sentences/);
        expect(oneSentence.errorZh).toMatch(/至少粘贴两个完整的英文句子/);
        expect(oneSentence.summary.sentencesAnalyzed).toBe(1);

        const chinese = draftItemsFromPassage({ passage: '昨天米娅去了公园。她看见一只大狗。' });
        expect(chinese.ok).toBe(false);
        expect(chinese.items).toEqual([]);

        const noTargets = draftItemsFromPassage({ passage: 'The sky is blue. The grass is green. Birds sing sweetly.' });
        expect(noTargets.ok).toBe(false);
        expect(noTargets.error).toMatch(/No practice targets found/);
        expect(noTargets.errorZh).toMatch(/没有找到可出题的目标/);
        expect(noTargets.summary.sentencesAnalyzed).toBe(3);

        const tooLong = draftItemsFromPassage({ passage: `${'The sky is blue. '.repeat(900)}` });
        expect(tooLong.ok).toBe(false);
        expect(tooLong.error).toMatch(/too long/);

        expect(() => draftItemsFromPassage({ passage: '' as string })).not.toThrow();
        expect(() => draftItemsFromPassage({ passage: undefined as unknown as string })).not.toThrow();
        expect(() => draftItemsFromPassage({ passage: '!!! ??? ...' })).not.toThrow();
    });

    test('a two-sentence passage drafts no Evidence Highlight (three segments are the mechanic minimum) but still drafts the rest', () => {
        const result = draftItemsFromPassage({ passage: 'Yesterday, Mia went to the park and bought a red kite. Every morning, Tom walks to school.' });
        expect(result.ok).toBe(true);
        expect(result.summary.byMechanic['evidence-highlight']).toBe(0);
        expect(result.summary.byMechanic['spot-fix']).toBeGreaterThan(0);
    });

    test('the privacy warning rides along on every result, even when items are drafted', () => {
        const result = draftItemsFromPassage({ passage: 'Yesterday, Mia went to the park. Write to mia@example.com for more. Every morning, Tom walks to school.' });
        expect(result.privacyWarning).toEqual({ hasWarning: true, reasons: ['email'] });
    });
});

describe('detectPassagePrivacyWarning', () => {
    test('flags obvious email addresses', () => {
        expect(detectPassagePrivacyWarning('Contact mia@example.com for details.')).toEqual({ hasWarning: true, reasons: ['email'] });
        expect(detectPassagePrivacyWarning('Send it to guardian.name+test@school.edu.cn please.')).toEqual({ hasWarning: true, reasons: ['email'] });
    });

    test('flags phone numbers in the common formats', () => {
        expect(detectPassagePrivacyWarning('Call 138 0013 8000 tomorrow.')).toEqual({ hasWarning: true, reasons: ['phone'] });
        expect(detectPassagePrivacyWarning('Call 555-123-4567 tomorrow.')).toEqual({ hasWarning: true, reasons: ['phone'] });
        expect(detectPassagePrivacyWarning('Ring +44 20 7946 0958 at noon.')).toEqual({ hasWarning: true, reasons: ['phone'] });
        expect(detectPassagePrivacyWarning('Ring (021) 1234 5678 at noon.')).toEqual({ hasWarning: true, reasons: ['phone'] });
    });

    test('reports both reasons, each once, in a fixed order', () => {
        expect(detectPassagePrivacyWarning('mia@example.com or 555-123-4567 or leo@example.org')).toEqual({ hasWarning: true, reasons: ['email', 'phone'] });
    });

    test('stays silent on normal story prose, years, clock times, and counts', () => {
        [
            SAMPLE_DRAFT_PASSAGES[0].text,
            SAMPLE_DRAFT_PASSAGES[1].text,
            'In 2020, Maya visited the town. The festival opens at nine o’clock. Three geese flew over 12 houses and 3 barns.',
            'She scored 100 points. He counted 1 2 3 and stopped.',
            ''
        ].forEach((passage) => {
            expect(detectPassagePrivacyWarning(passage)).toEqual({ hasWarning: false, reasons: [] });
        });
        expect(detectPassagePrivacyWarning(undefined as unknown as string)).toEqual({ hasWarning: false, reasons: [] });
    });
});
