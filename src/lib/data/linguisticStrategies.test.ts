import {
    LINGUISTIC_STRATEGIES,
    LINGUISTIC_STRATEGY_IDS,
    MAX_STRATEGIES_PER_QUESTION,
    applyLinguisticStrategy,
    availableStrategiesForQuestion,
    buildEchoReadCandidates,
    buildEchoReadSentence,
    extractSubjectOrPronounClues,
    extractTimeClues,
    getLinguisticStrategy,
    isCorrectOption,
    isLinguisticStrategyId,
    redactTipForAnswer,
    strategyHabit,
    strategyName,
    strategyOptionPool,
    strategyShortDesc,
    textLeaksAnswer,
    type LinguisticStrategyDefinition,
    type LinguisticStrategyId,
    type LinguisticStrategyResult,
    type StrategyLanguage,
    type StrategyQuestion
} from './linguisticStrategies';
import { GOLDEN_UNIT_PACK_ITEM_COUNT, goldenUnitPackMonsters } from './goldenUnitPack';
import { lookupDistractorFeedback } from './distractorFeedback';
import type { UnitPackMonster } from './unitPack';

const LANGUAGES: readonly StrategyLanguage[] = ['en', 'zh'];
const PRIORITY_ORDER: readonly LinguisticStrategyId[] = ['time-lens', 'subject-link', 'eliminate-trap', 'echo-read'];
const monsters: UnitPackMonster[] = goldenUnitPackMonsters();

const golden = (id: string): UnitPackMonster => {
    const monster = monsters.find((entry) => entry.packItemId === id);
    if (!monster) throw new Error(`Golden item ${id} is missing`);
    return monster;
};
const availableIds = (question: StrategyQuestion): LinguisticStrategyId[] => availableStrategiesForQuestion(question).map((definition) => definition.id);
const normalizeOption = (option: string): string => option.trim().toLowerCase().replace(/\s+/g, ' ');
const containsWholeWord = (text: string, word: string): boolean => textLeaksAnswer(text, word);

type StrategyResultOf<K extends LinguisticStrategyId> = Extract<LinguisticStrategyResult, { strategyId: K }>;

/** Applies a strategy, asserts that it ran, and narrows the union to that strategy's result type. */
function runStrategy<K extends LinguisticStrategyId>(
    id: K,
    target: StrategyQuestion,
    language: StrategyLanguage = 'en',
    alreadyEliminated?: readonly string[]
): StrategyResultOf<K> {
    const result = applyLinguisticStrategy(id, target, language, { alreadyEliminated });
    if (!result || result.strategyId !== id) throw new Error(`Expected strategy ${id} to run`);
    return result as StrategyResultOf<K>;
}

/** Minimal strategy question for extractor unit tests. */
const question = (overrides: Partial<StrategyQuestion> = {}): StrategyQuestion => ({
    question: '',
    options: [],
    correct_index: 0,
    correctAnswer: '',
    questionMode: 'choice',
    ...overrides
});

describe('linguistic strategy registry', () => {
    test('declares exactly the four M2 strategies in priority order', () => {
        expect(LINGUISTIC_STRATEGY_IDS).toEqual(['time-lens', 'subject-link', 'eliminate-trap', 'echo-read']);
        expect(LINGUISTIC_STRATEGIES.map((definition) => definition.id)).toEqual(LINGUISTIC_STRATEGY_IDS);
        expect(MAX_STRATEGIES_PER_QUESTION).toBe(3);
    });

    test('every strategy is bilingual and reviewable as static data', () => {
        const cjk = /[\u4e00-\u9fff]/;
        for (const definition of LINGUISTIC_STRATEGIES) {
            expect(definition.name).toMatch(/[A-Z][a-z]/);
            expect(definition.nameZh).toMatch(cjk);
            expect(definition.shortDesc.length).toBeGreaterThan(20);
            expect(definition.shortDescZh).toMatch(cjk);
            expect(definition.transferableHabit).toMatch(/paper test/);
            expect(definition.transferableHabitZh).toMatch(/纸笔考试/);
            expect(JSON.stringify(definition)).not.toMatch(/[<>]/);
            // Only objective-specific tools scope themselves to objectives.
            if (definition.id === 'time-lens') expect(definition.applicableObjectives).toEqual(['past_tense_basic', 'present_simple', 'preposition_place_time']);
            if (definition.id === 'subject-link') expect(definition.applicableObjectives).toEqual(['present_simple', 'pronoun_reference']);
            if (definition.id === 'eliminate-trap' || definition.id === 'echo-read') expect(definition.applicableObjectives).toBeUndefined();
        }
    });

    test('is evidence-honest: a hint, never an evidence upgrade, never a damage or XP boost', () => {
        for (const definition of LINGUISTIC_STRATEGIES) {
            expect(definition.countsAsHint).toBe(true);
            expect(definition.maxEvidenceStrength).toBe('supported');
            expect(definition.damageMultiplier).toBe(1);
            expect(definition.xpMultiplier).toBe(1);
        }
    });

    test('registry copy never prints any Golden Pack answer of 3+ characters (whole word)', () => {
        // Static copy is shown on every item, so ordinary two-letter words ("in the sentence")
        // cannot be forbidden; the whole-word guard applies from three characters, as in the spec.
        const answers = Array.from(new Set(monsters.map((monster) => monster.correctAnswer).filter((answer) => answer.trim().length >= 3)));
        for (const definition of LINGUISTIC_STRATEGIES) {
            const copy = [definition.name, definition.nameZh, definition.shortDesc, definition.shortDescZh, definition.transferableHabit, definition.transferableHabitZh].join('\n');
            for (const answer of answers) {
                expect({ strategy: definition.id, answer, leaks: containsWholeWord(copy, answer) }).toEqual({ strategy: definition.id, answer, leaks: false });
            }
        }
    });

    test('id guard, lookup, and bilingual label pickers', () => {
        expect(isLinguisticStrategyId('time-lens')).toBe(true);
        expect(isLinguisticStrategyId('magic-lens')).toBe(false);
        expect(isLinguisticStrategyId(42)).toBe(false);
        expect(isLinguisticStrategyId(undefined)).toBe(false);

        expect(getLinguisticStrategy('echo-read')?.name).toBe('Echo Read');
        expect(getLinguisticStrategy('nope')).toBeUndefined();
        expect(getLinguisticStrategy(null)).toBeUndefined();
        expect(getLinguisticStrategy()).toBeUndefined();

        const timeLens = LINGUISTIC_STRATEGIES[0] as LinguisticStrategyDefinition;
        expect(strategyName(timeLens, 'en')).toBe('Time Lens');
        expect(strategyName(timeLens, 'zh')).toBe('时间放大镜');
        expect(strategyShortDesc(timeLens, 'en')).toBe(timeLens.shortDesc);
        expect(strategyShortDesc(timeLens, 'zh')).toBe(timeLens.shortDescZh);
        expect(strategyHabit(timeLens, 'en')).toBe(timeLens.transferableHabit);
        expect(strategyHabit(timeLens, 'zh')).toBe(timeLens.transferableHabitZh);
    });
});

describe('answer-leak guard', () => {
    test('detects whole Roman-letter words only, ignoring case and 1-char answers', () => {
        expect(textLeaksAnswer('Yesterday means it already finished, so use visited.', 'visited')).toBe(true);
        expect(textLeaksAnswer('Visited is the past form.', 'visited')).toBe(true);
        expect(textLeaksAnswer('so use visited.', 'visit')).toBe(false);
        expect(textLeaksAnswer('going home', 'in')).toBe(false);
        expect(textLeaksAnswer('clock times take at.', 'at')).toBe(true);
        expect(textLeaksAnswer('in June', 'in')).toBe(true);
        expect(textLeaksAnswer('a map a day', 'a')).toBe(false);
        expect(textLeaksAnswer('anything', undefined)).toBe(false);
        expect(textLeaksAnswer('anything', '')).toBe(false);
    });

    test('redacts only the sentences that print the answer, keeping the rest verbatim', () => {
        const goedTip = 'Goed looks logical — you used the -ed rule! But go is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: go, went.';
        expect(redactTipForAnswer(goedTip, 'went')).toBe('Goed looks logical — you used the -ed rule! But go is a shape-shifter and never takes -ed. Its past form is a whole new word.');
        const goedTipZh = 'goed 看起来很合理——你用上了 -ed 规则！但 go 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：go, went。';
        expect(redactTipForAnswer(goedTipZh, 'went')).toBe('goed 看起来很合理——你用上了 -ed 规则！但 go 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。');
        // Chinese sentences have no inter-sentence whitespace; redaction must not insert any.
        expect(redactTipForAnswer('in 用于较长的时间段：in June。nine o’clock 是具体的钟点，钟点用 at。', 'at')).toBe('in 用于较长的时间段：in June。');
        expect(redactTipForAnswer('A clean tip.', 'visited')).toBe('A clean tip.');
        expect(redactTipForAnswer('Use at here. Clock times take at.', 'at')).toBeNull();
        expect(redactTipForAnswer('', 'at')).toBeNull();
        expect(redactTipForAnswer('   ', 'at')).toBeNull();
    });
});

describe('extractTimeClues', () => {
    const clues = (stem: string, correctAnswer = 'visited') => extractTimeClues(question({ question: stem, correctAnswer }));

    test('recognises the time signals an upper-primary item uses', () => {
        expect(clues('Yesterday, Mia ___ (visit) the clockwork library. Choose the correct past-tense verb.')).toEqual(['Yesterday']);
        expect(clues('Yesterday afternoon, Mia ___ (visit) the library.')).toEqual(['Yesterday afternoon']);
        expect(clues('Last night, Leo ___ (see) a glowing owl near the shelves.')).toEqual(['Last night']);
        expect(clues('Last Sunday, Leo ___ (play) chess with Ava.')).toEqual(['Last Sunday']);
        expect(clues('Two days ago, Ava ___ (visit) the garden.')).toEqual(['Two days ago']);
        expect(clues('A week ago, Ava ___ (visit) the garden.')).toEqual(['A week ago']);
        expect(clues('Every morning, Mia ___ (walk) to the library.')).toEqual(['Every morning']);
        expect(clues('Ava ___ (read) a map every Monday.')).toEqual(['every Monday']);
        expect(clues('The library opens ___ nine o’clock.')).toEqual(['nine o’clock']);
        expect(clues('The library opens at 7:30.')).toEqual(['7:30']);
        expect(clues('I get up at seven.')).toEqual(['seven']);
        // A bare number with no time preposition is not a time cue.
        expect(clues('I have seven books.')).toEqual([]);
        expect(clues('Mia’s birthday is ___ June.')).toEqual(['June']);
        expect(clues('We play chess ___ Monday.')).toEqual(['Monday']);
        expect(clues('She usually walks ___ school.')).toEqual(['usually']);
        expect(clues('In the morning, Leo ___ (read) a map.')).toEqual(['morning']);
    });

    test('keeps multi-word cues whole, never duplicates, and caps the list', () => {
        // `Last Sunday` is one clue; the weekday pattern must not add `Sunday` again.
        expect(clues('Last Sunday, Leo ___ (play) chess.')).toEqual(['Last Sunday']);
        expect(clues('Yesterday, Ava ___ (visit) at nine o’clock on Monday in June, two days ago.')).toEqual(['Yesterday', 'nine o’clock', 'Monday', 'June']);
    });

    test('ignores instruction copy and lowercase modal verbs', () => {
        expect(clues('Choose the correct past-tense verb.')).toEqual([]);
        expect(clues('Choose the sentence that is built correctly. Start with the time word.')).toEqual([]);
        expect(clues('Choose the preposition for the clock time.')).toEqual([]);
        expect(clues('It may rain soon.')).toEqual([]);
        expect(clues('Read: "The clockwork owl perched on a brass branch." Where did it perch?')).toEqual([]);
    });

    test('never reports a clue that is the correct answer', () => {
        expect(clues('Yesterday I went ___.', 'Yesterday')).toEqual([]);
        // Other time words in the same stem are still offered; only the answer itself is dropped.
        expect(clues('Yesterday I went ___ today.', 'Yesterday')).toEqual(['today']);
        expect(clues('___ is the day before today.', 'Tomorrow')).toEqual(['today']);
    });

    test('reads spot-fix tokens and leads with the authored clueIndex token', () => {
        const spotFix = (tokens: string[], clueIndex?: number) => question({
            question: 'Fix the sentence.',
            correctAnswer: 'went',
            interactionPayload: { kind: 'spot-fix', tokens, bugIndex: tokens.length - 2, correctFix: 'went', fixOptions: ['went', 'goed'], clueIndex }
        });
        expect(extractTimeClues(spotFix(['Last', 'Sunday', 'Leo', 'goed', 'chess', '.'], 1))).toEqual(['Last Sunday']);
        expect(extractTimeClues(spotFix(['Yesterday', 'Mia', 'goed', '.'], 0))).toEqual(['Yesterday']);
        // An authored cue the patterns do not know is still offered, first.
        expect(extractTimeClues(spotFix(['daily', 'Mia', 'goed', '.'], 0))).toEqual(['daily']);
        expect(extractTimeClues(spotFix(['Mia', 'goed', '.']))).toEqual([]);
    });
});

describe('extractSubjectOrPronounClues', () => {
    const presentSimple = (stem: string) => extractSubjectOrPronounClues(question({ question: stem, learningObjectiveId: 'present_simple', correctAnswer: 'walks' }));

    test('names the routine subject before the verb slot and its number', () => {
        expect(presentSimple('Every morning, Mia ___ (walk) to the library. Choose the correct verb form.')).toEqual([{ text: 'Mia', kind: 'subject', number: 'singular' }]);
        expect(presentSimple('Ava ___ (read) a map every Monday.')).toEqual([{ text: 'Ava', kind: 'subject', number: 'singular' }]);
        expect(presentSimple('She ___ (walk) every day.')).toEqual([{ text: 'She', kind: 'subject', number: 'singular' }]);
        expect(presentSimple('They ___ (play) chess every day.')).toEqual([{ text: 'They', kind: 'subject', number: 'plural' }]);
        expect(presentSimple('My friends ___ (play) chess.')).toEqual([{ text: 'My friends', kind: 'subject', number: 'plural' }]);
        expect(presentSimple('The children ___ (play) chess.')).toEqual([{ text: 'The children', kind: 'subject', number: 'plural' }]);
        expect(presentSimple('Mia and Leo ___ (play) chess.')).toEqual([{ text: 'Mia and Leo', kind: 'subject', number: 'plural' }]);
        expect(presentSimple('I ___ (walk) every day.')).toEqual([{ text: 'I', kind: 'subject', number: 'i-you' }]);
        // James is a name, not a plural, despite the final -s.
        expect(presentSimple('James ___ (play) chess every day.')).toEqual([{ text: 'James', kind: 'subject', number: 'singular' }]);
    });

    test('stops the subject phrase at time words and clause boundaries', () => {
        expect(presentSimple('Yesterday Mia ___ (walk).')).toEqual([{ text: 'Mia', kind: 'subject', number: 'singular' }]);
        expect(presentSimple('When the bell rings, Leo ___ (walk) home.')).toEqual([{ text: 'Leo', kind: 'subject', number: 'singular' }]);
        expect(presentSimple('___ walks to the library.')).toEqual([]);
        expect(presentSimple('Choose the correct verb form.')).toEqual([]);
    });

    test('falls back to the token before the buggy word for spot-fix stems without a blank', () => {
        const stem = 'Fix the sentence.';
        const subject = extractSubjectOrPronounClues(question({
            question: stem,
            learningObjectiveId: 'present_simple',
            correctAnswer: 'reads',
            interactionPayload: { kind: 'spot-fix', tokens: ['Ava', 'read', 'a', 'map', '.'], bugIndex: 1, correctFix: 'reads', fixOptions: ['reads', 'read'] }
        }));
        expect(subject).toEqual([{ text: 'Ava', kind: 'subject', number: 'singular' }]);
    });

    test('pronoun-reference items list the pronouns to trace and never the referent', () => {
        const she = extractSubjectOrPronounClues(golden('pronoun-she-evidence'));
        expect(she).toEqual([{ text: 'She', kind: 'pronoun' }]);
        expect(JSON.stringify(she)).not.toContain('Mia');

        const all = extractSubjectOrPronounClues(question({
            question: 'Read: "Leo saw the owl. It hooted." What hooted?',
            learningObjectiveId: 'pronoun_reference',
            correctAnswer: 'the owl'
        }));
        expect(all).toEqual([{ text: 'It', kind: 'pronoun' }]);
    });

    test('only runs for present-simple and pronoun-reference objectives', () => {
        const stem = 'Every morning, Mia ___ (walk) to the library.';
        expect(extractSubjectOrPronounClues(question({ question: stem, learningObjectiveId: 'past_tense_basic' }))).toEqual([]);
        expect(extractSubjectOrPronounClues(question({ question: stem }))).toEqual([]);
    });
});

describe('buildEchoReadSentence / buildEchoReadCandidates', () => {
    test('fills a blank stem cleanly, dropping the base-form parenthetical and the instruction sentence', () => {
        const listen = golden('past-visited-listen');
        expect(buildEchoReadSentence(listen, 'visited')).toBe('Yesterday, Ava visited the map room.');
        expect(buildEchoReadSentence(listen, 'visits')).toBe('Yesterday, Ava visits the map room.');
        expect(buildEchoReadSentence(listen, 'visiting')).toBe('Yesterday, Ava visiting the map room.');
        const candidates = buildEchoReadCandidates(listen);
        expect(candidates.map((candidate) => candidate.option)).toEqual(listen.options);
        expect(candidates.every((candidate) => !candidate.spokenSentence.includes('___') && !candidate.spokenSentence.includes('(visit)'))).toBe(true);
    });

    test('strips a leading label and wrapping quotes from the blank sentence', () => {
        expect(buildEchoReadSentence(question({ question: 'Fill in the blank: Yesterday, Mia ___ (visit) the library.' }), 'visited')).toBe('Yesterday, Mia visited the library.');
        expect(buildEchoReadSentence(question({ question: 'Read: "The owl ___ (fly) home." What happened?' }), 'flew')).toBe('The owl flew home.');
        expect(buildEchoReadSentence(question({ question: 'Read: "Mia found a key. She ___ (polish) it." Who polished it?' }), 'polished')).toBe('She polished it.');
        expect(buildEchoReadSentence(question({ question: 'She ___ (go) home' }), 'went')).toBe('She went home');
    });

    test('replaces the buggy spot-fix token and joins punctuation without stray spaces', () => {
        const went = golden('past-went-spot-fix');
        expect(buildEchoReadSentence(went, 'went')).toBe('Yesterday Mia went up the clock tower stairs.');
        expect(buildEchoReadSentence(went, 'goed')).toBe('Yesterday Mia goed up the clock tower stairs.');
        expect(buildEchoReadCandidates(golden('prep-at-spot-fix')).map((candidate) => candidate.spokenSentence)).toEqual([
            'The library opens at nine o’clock.',
            'The library opens in nine o’clock.',
            'The library opens on nine o’clock.',
            'The library opens under nine o’clock.'
        ]);
        const punctuation = question({
            question: 'Fix it.',
            interactionPayload: { kind: 'spot-fix', tokens: ['Last', 'night', ',', 'Leo', 'seed', '!', 'It', '’', 's', 'well', '-', 'known', '.'], bugIndex: 4, correctFix: 'saw', fixOptions: ['saw', 'seed'] }
        });
        expect(buildEchoReadSentence(punctuation, 'saw')).toBe('Last night, Leo saw! It’s well-known.');
    });

    test('returns nothing without exactly one blank, without options, or on sentence-build', () => {
        expect(buildEchoReadSentence(question({ question: 'Choose the preposition for a month such as June.', options: ['in', 'on', 'at'] }), 'in')).toBe('');
        expect(buildEchoReadCandidates(question({ question: '___ and ___ are friends.', options: ['a', 'b'] }))).toEqual([]);
        expect(buildEchoReadCandidates(question({ question: 'Mia ___ (walk).', options: [] }))).toEqual([]);
        expect(buildEchoReadCandidates(golden('past-visited-build'))).toEqual([]);
    });
});

describe('strategyOptionPool', () => {
    test('indexes fixOptions for spot-fix and options otherwise, with a belt-and-braces correct check', () => {
        const spotFix = strategyOptionPool(golden('past-went-spot-fix'));
        expect(spotFix?.source).toBe('fixOptions');
        expect(spotFix?.options).toEqual(['went', 'goed', 'go', 'goes']);
        expect(spotFix?.correctIndex).toBeUndefined();
        expect([0, 1, 2, 3].map((index) => isCorrectOption(spotFix as NonNullable<typeof spotFix>, index))).toEqual([true, false, false, false]);

        const standard = strategyOptionPool(golden('past-went-transfer'));
        expect(standard?.source).toBe('options');
        expect(standard?.correctIndex).toBe(0);
        expect([0, 1, 2, 3].map((index) => isCorrectOption(standard as NonNullable<typeof standard>, index))).toEqual([true, false, false, false]);

        expect(strategyOptionPool(golden('past-visited-build'))).toBeUndefined();
        expect(strategyOptionPool(question({ options: [] }))).toBeUndefined();
    });
});

describe('availableStrategiesForQuestion across the Golden Pack', () => {
    const EXPECTED: Record<string, LinguisticStrategyId[]> = {
        'past-visited-spot-fix': ['time-lens', 'eliminate-trap', 'echo-read'],
        'past-played-spot-fix': ['time-lens', 'eliminate-trap', 'echo-read'],
        'past-went-spot-fix': ['time-lens', 'eliminate-trap', 'echo-read'],
        'past-saw-spot-fix': ['time-lens', 'eliminate-trap', 'echo-read'],
        'present-walks-spot-fix': ['time-lens', 'subject-link', 'eliminate-trap'],
        'present-reads-spot-fix': ['time-lens', 'subject-link', 'eliminate-trap'],
        'prep-at-spot-fix': ['time-lens', 'eliminate-trap', 'echo-read'],
        'prep-in-month-evidence': ['time-lens', 'eliminate-trap'],
        'pronoun-she-evidence': ['subject-link', 'eliminate-trap'],
        'detail-owl-evidence': ['eliminate-trap'],
        'infer-passage-evidence': ['eliminate-trap'],
        'vocab-polished-listen': ['eliminate-trap'],
        'past-visited-listen': ['time-lens', 'eliminate-trap', 'echo-read'],
        'present-walks-listen': ['time-lens', 'subject-link', 'eliminate-trap'],
        'past-visited-build': [],
        'present-walks-build': [],
        'prep-at-build': [],
        'past-visited-day-1': ['time-lens', 'eliminate-trap', 'echo-read'],
        'past-visited-day-7': ['time-lens', 'eliminate-trap', 'echo-read'],
        'present-walks-day-1': ['time-lens', 'subject-link', 'eliminate-trap'],
        'detail-gear-transfer': ['eliminate-trap'],
        'infer-rain-transfer': ['eliminate-trap'],
        'past-went-transfer': ['time-lens', 'eliminate-trap', 'echo-read']
    };

    test('covers all 23 items with the exact deterministic, objective-driven list', () => {
        expect(monsters).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(Object.keys(EXPECTED)).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        for (const monster of monsters) {
            expect({ id: monster.packItemId, available: availableIds(monster) }).toEqual({ id: monster.packItemId, available: EXPECTED[monster.packItemId] });
        }
    });

    test('never offers more than MAX_STRATEGIES_PER_QUESTION, in priority order, deterministically', () => {
        for (const monster of monsters) {
            const ids = availableIds(monster);
            expect(ids.length).toBeLessThanOrEqual(MAX_STRATEGIES_PER_QUESTION);
            expect(new Set(ids).size).toBe(ids.length);
            expect(ids).toEqual(PRIORITY_ORDER.filter((id) => ids.includes(id)));
            expect(availableIds(monster)).toEqual(ids);
        }
    });

    test('present-simple items with four eligible tools drop echo-read rather than an objective-specific tool', () => {
        const present = golden('present-walks-spot-fix');
        expect(availableIds(present)).toEqual(['time-lens', 'subject-link', 'eliminate-trap']);
        // The tool is still executable when invoked directly; only the offer is capped.
        expect(applyLinguisticStrategy('echo-read', present, 'en')).not.toBeNull();
    });

    test('every offered strategy applies in both languages, and only offered-or-executable strategies produce results', () => {
        for (const monster of monsters) {
            const offered = availableIds(monster);
            for (const id of LINGUISTIC_STRATEGY_IDS) {
                for (const language of LANGUAGES) {
                    const result = applyLinguisticStrategy(id, monster, language);
                    if (offered.includes(id)) expect(result).not.toBeNull();
                    if (result) expect(result.strategyId).toBe(id);
                }
            }
        }
    });
});

describe('zero answer leakage across the Golden Pack (EN + ZH)', () => {
    const leakFields = (result: Record<string, unknown>, fields: readonly string[], answer: string) => {
        for (const field of fields) {
            const value = result[field];
            const texts = Array.isArray(value) ? (value as unknown[]) : [value];
            for (const text of texts) {
                if (typeof text === 'string') expect({ field, text, answer, leaks: containsWholeWord(text, answer) }).toEqual({ field, text, answer, leaks: false });
            }
        }
    };

    const executed: string[] = [];

    test('time-lens and subject-link never print the answer in clues, message, or habit', () => {
        for (const monster of monsters) {
            for (const language of LANGUAGES) {
                for (const id of ['time-lens', 'subject-link'] as const) {
                    const result = applyLinguisticStrategy(id, monster, language);
                    if (!result || result.strategyId === 'eliminate-trap' || result.strategyId === 'echo-read') continue;
                    executed.push(`${monster.packItemId}:${id}:${language}`);
                    expect(result.clues.length).toBeGreaterThan(0);
                    leakFields(result as unknown as Record<string, unknown>, ['clues', 'message', 'habit'], monster.correctAnswer);
                    expect(result.countsAsHint).toBe(true);
                    expect(Object.keys(result).sort()).toEqual(['clues', 'countsAsHint', 'habit', 'message', 'strategyId']);
                }
            }
        }
        // Both tools actually ran somewhere, otherwise the loop proves nothing.
        expect(executed.some((entry) => entry.includes('time-lens'))).toBe(true);
        expect(executed.some((entry) => entry.includes('subject-link'))).toBe(true);
    });

    test('eliminate-trap never eliminates the answer, never leaves fewer than two options, and reuses authored coaching', () => {
        for (const monster of monsters) {
            const pool = strategyOptionPool(monster);
            for (const language of LANGUAGES) {
                const result = applyLinguisticStrategy('eliminate-trap', monster, language);
                if (!result || result.strategyId !== 'eliminate-trap') continue;
                expect(pool).toBeDefined();
                expect(normalizeOption(result.eliminatedOption)).not.toBe(normalizeOption(monster.correctAnswer));
                expect(containsWholeWord(result.eliminatedOption, monster.correctAnswer)).toBe(false);
                expect(pool?.options[result.eliminatedIndex]).toBe(result.eliminatedOption);
                if (pool?.source === 'fixOptions') {
                    expect(normalizeOption(result.eliminatedOption)).not.toBe(normalizeOption((monster.interactionPayload as { correctFix: string }).correctFix));
                } else {
                    expect(result.eliminatedIndex).not.toBe(monster.correct_index);
                }
                const remaining = (pool?.options ?? []).filter((option) => normalizeOption(option) !== normalizeOption(result.eliminatedOption));
                expect(remaining.length).toBeGreaterThanOrEqual(2);
                leakFields(result as unknown as Record<string, unknown>, ['reason', 'habit'], monster.correctAnswer);
                expect(result.reason.length).toBeGreaterThan(10);
                expect(result.countsAsHint).toBe(true);
                expect(Object.keys(result).sort()).toEqual(['countsAsHint', 'eliminatedIndex', 'eliminatedOption', 'habit', 'reason', 'strategyId']);
                if (monster.distractorFeedback) {
                    expect(lookupDistractorFeedback(monster.distractorFeedback, result.eliminatedOption, language)).not.toBeNull();
                }
            }
        }
    });

    test('eliminate-trap keeps crossing out wrong options until two remain, then stops safely', () => {
        for (const monster of monsters) {
            const pool = strategyOptionPool(monster);
            if (!pool) continue;
            const crossedOut: string[] = [];
            // Bounded by the option count: each pass must cross out one new wrong option, or stop.
            for (let pass = 0; pass < pool.options.length; pass += 1) {
                const result = applyLinguisticStrategy('eliminate-trap', monster, 'en', { alreadyEliminated: crossedOut });
                if (!result || result.strategyId !== 'eliminate-trap') break;
                expect(normalizeOption(result.eliminatedOption)).not.toBe(normalizeOption(monster.correctAnswer));
                expect(crossedOut.map(normalizeOption)).not.toContain(normalizeOption(result.eliminatedOption));
                crossedOut.push(result.eliminatedOption);
                const remaining = pool.options.filter((option) => !crossedOut.map(normalizeOption).includes(normalizeOption(option)));
                expect(remaining.length).toBeGreaterThanOrEqual(2);
                expect(remaining.map(normalizeOption)).toContain(normalizeOption(monster.correctAnswer));
            }
            expect(crossedOut.length).toBe(pool.options.length - 2);
        }
    });

    test('echo-read reads every option neutrally: same template, display order, no correctness flag', () => {
        for (const monster of monsters) {
            for (const language of LANGUAGES) {
                const result = applyLinguisticStrategy('echo-read', monster, language);
                if (!result || result.strategyId !== 'echo-read') continue;
                const pool = strategyOptionPool(monster);
                expect(pool).toBeDefined();
                expect(result.candidates.length).toBe(pool?.options.length);
                expect(result.candidates.map((candidate) => candidate.option)).toEqual(pool?.options);
                expect(Object.keys(result).sort()).toEqual(['candidates', 'countsAsHint', 'habit', 'message', 'strategyId']);
                expect(Object.keys(result.candidates[0])).toEqual(['option', 'spokenSentence']);

                const templates = result.candidates.map((candidate) => {
                    const sentence = candidate.spokenSentence;
                    expect(Object.keys(candidate)).toEqual(['option', 'spokenSentence']);
                    expect(sentence).not.toContain('___');
                    expect(sentence).not.toMatch(/[()]/);
                    expect(sentence).not.toMatch(/\s+[.,;:!?]/);
                    expect(sentence).not.toMatch(/\s{2,}/);
                    expect(sentence.length).toBeGreaterThan(candidate.option.length + 2);
                    expect(containsWholeWord(sentence, candidate.option)).toBe(true);
                    // Neutrality: every sentence is the same template with its own option slotted in.
                    return sentence.replace(candidate.option, '▯');
                });
                expect(new Set(templates).size).toBe(1);
                expect(result.message).not.toMatch(/correct|right answer|正确/);
                leakFields(result as unknown as Record<string, unknown>, ['message', 'habit'], monster.correctAnswer);
                expect(JSON.stringify(result)).not.toMatch(/correctAnswer|correct_index|correctFix|correctOrder|evidenceIndices|spokenText|transcriptHint|explanation/);
            }
        }
    });

    test('listen-first echo sentences come from the blank stem, never from spokenText (which holds the answer)', () => {
        const listen = golden('past-visited-listen');
        const candidates = runStrategy('echo-read', listen).candidates;
        expect(candidates.map((candidate) => candidate.spokenSentence)).toEqual([
            'Yesterday, Ava visited the map room.',
            'Yesterday, Ava visits the map room.',
            'Yesterday, Ava visit the map room.',
            'Yesterday, Ava visiting the map room.'
        ]);
        expect(candidates[1].spokenSentence).not.toContain('visited');
        // A listen-first item without a blank offers no echo at all.
        expect(applyLinguisticStrategy('echo-read', golden('vocab-polished-listen'), 'en')).toBeNull();
    });
});

describe('eliminate-trap coaching selection', () => {
    test('reuses authored distractor feedback verbatim when it is already leak-free', () => {
        const visited = golden('past-visited-spot-fix');
        const en = runStrategy('eliminate-trap', visited, 'en');
        expect(en).toEqual({
            strategyId: 'eliminate-trap',
            countsAsHint: true,
            eliminatedOption: 'visits',
            eliminatedIndex: 1,
            reason: visited.distractorFeedback?.visits.tip,
            habit: strategyHabit(getLinguisticStrategy('eliminate-trap') as LinguisticStrategyDefinition, 'en')
        });
        const zh = runStrategy('eliminate-trap', visited, 'zh');
        expect(zh?.eliminatedOption).toBe('visits');
        expect(zh?.reason).toBe(visited.distractorFeedback?.visits.tipZh);

        // `seed` is the overgeneralization trap on the see/saw item; its tip never names saw.
        const saw = runStrategy('eliminate-trap', golden('past-saw-spot-fix'), 'en');
        expect(saw?.eliminatedOption).toBe('seed');
        expect(saw?.eliminatedIndex).toBe(1);
        expect(saw?.reason).toBe(golden('past-saw-spot-fix').distractorFeedback?.seed.tip);
    });

    test('reuses the authored trap coaching for goed with the answer-naming sentence redacted', () => {
        const went = golden('past-went-spot-fix');
        const en = runStrategy('eliminate-trap', went, 'en');
        expect(en?.eliminatedOption).toBe('goed');
        expect(en?.eliminatedIndex).toBe(1);
        expect(en?.reason).toBe('Goed looks logical — you used the -ed rule! But go is a shape-shifter and never takes -ed. Its past form is a whole new word.');
        const zh = runStrategy('eliminate-trap', went, 'zh');
        expect(zh?.eliminatedOption).toBe('goed');
        expect(zh?.reason).toBe('goed 看起来很合理——你用上了 -ed 规则！但 go 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。');
        expect(containsWholeWord(`${en?.reason} ${zh?.reason}`, 'went')).toBe(false);
    });

    test('redacts answer-naming sentences from present-simple and preposition coaching too', () => {
        expect(runStrategy('eliminate-trap', golden('present-walks-spot-fix')).reason).toBe('Walk is the base form, used with I/you/we/they.');
        expect(applyLinguisticStrategy('eliminate-trap', golden('prep-at-spot-fix'), 'en')).toEqual(expect.objectContaining({
            eliminatedOption: 'in',
            eliminatedIndex: 1,
            reason: 'In is for longer periods: in June, in summer, in the morning.'
        }));
        expect(runStrategy('eliminate-trap', golden('prep-at-spot-fix'), 'zh').reason).toBe('in 用于较长的时间段：in June、in summer、in the morning。');
        expect(applyLinguisticStrategy('eliminate-trap', golden('prep-in-month-evidence'), 'en')).toEqual(expect.objectContaining({
            eliminatedOption: 'on',
            eliminatedIndex: 1,
            reason: 'On is for single days and dates: on Monday, on June 5th.'
        }));
        expect(runStrategy('eliminate-trap', golden('prep-in-month-evidence'), 'zh').reason).toBe('on 用于具体的某一天或日期：on Monday、on June 5th。');
    });

    test('falls back to a clear bilingual reason that never names the answer when nothing is authored', () => {
        const played = { ...golden('past-played-spot-fix'), distractorFeedback: undefined };
        const uncoachedInfer = { ...golden('infer-rain-transfer'), distractorFeedback: undefined };
        expect(applyLinguisticStrategy('eliminate-trap', played, 'en')).toEqual(expect.objectContaining({ eliminatedOption: 'play', eliminatedIndex: 1, reason: 'Check the clue words carefully — "play" does not match this sentence\'s clue.' }));
        expect(applyLinguisticStrategy('eliminate-trap', played, 'zh')).toEqual(expect.objectContaining({ eliminatedOption: 'play', eliminatedIndex: 1, reason: '再核对一下句子线索，“play”和这里的线索对不上。' }));
        expect(applyLinguisticStrategy('eliminate-trap', uncoachedInfer, 'en')).toEqual(expect.objectContaining({
            eliminatedOption: 'It is lunchtime.',
            eliminatedIndex: 1,
            reason: 'Check the clue words carefully — "It is lunchtime." does not match this sentence\'s clue.'
        }));
    });

    test('skips already eliminated options (any casing) and refuses to leave a single option', () => {
        const visited = golden('past-visited-spot-fix');
        expect(applyLinguisticStrategy('eliminate-trap', visited, 'en', { alreadyEliminated: ['visits'] })).toEqual(expect.objectContaining({
            eliminatedOption: 'visit',
            eliminatedIndex: 2,
            reason: 'Visit is the base form, used after to or with I/you/we/they. Yesterday is a past-time clue, so the verb needs -ed.'
        }));
        expect(applyLinguisticStrategy('eliminate-trap', visited, 'en', { alreadyEliminated: ['VISITS', ' Visit '] })).toBeNull();
        expect(applyLinguisticStrategy('eliminate-trap', visited, 'en', { alreadyEliminated: ['visits', 'visit', 'visiting'] })).toBeNull();
        expect(runStrategy('eliminate-trap', visited, 'en', ['visit']).eliminatedOption).toBe('visits');

        const went = golden('past-went-spot-fix');
        expect(applyLinguisticStrategy('eliminate-trap', went, 'en', { alreadyEliminated: ['goed'] })).toEqual(expect.objectContaining({ eliminatedOption: 'go', eliminatedIndex: 2, reason: went.distractorFeedback?.go.tip }));
        expect(applyLinguisticStrategy('eliminate-trap', went, 'en', { alreadyEliminated: ['goed', 'go'] })).toBeNull();

        const at = golden('prep-at-spot-fix');
        expect(applyLinguisticStrategy('eliminate-trap', at, 'en', { alreadyEliminated: ['in'] })).toEqual(expect.objectContaining({ eliminatedOption: 'on', eliminatedIndex: 2, reason: 'On is for days and dates: on Monday, on June 5th.' }));
        expect(applyLinguisticStrategy('eliminate-trap', at, 'en', { alreadyEliminated: ['in', 'on'] })).toBeNull();
    });

    test('ignores authored coaching whose every sentence names the answer, and unquotes options that contain the answer', () => {
        const allLeak = question({
            question: 'The library opens ___ nine o’clock.',
            options: ['at', 'in', 'on'],
            correct_index: 0,
            correctAnswer: 'at',
            distractorFeedback: { in: { tip: 'Use at here. Clock times take at.' } }
        });
        expect(applyLinguisticStrategy('eliminate-trap', allLeak, 'en')).toEqual(expect.objectContaining({ eliminatedOption: 'in', eliminatedIndex: 1, reason: 'Check the clue words carefully — "in" does not match this sentence\'s clue.' }));
        expect(runStrategy('eliminate-trap', allLeak, 'zh').reason).toBe('再核对一下句子线索，“in”和这里的线索对不上。');

        const optionContainsAnswer = question({ question: 'Mia ___ every day.', options: ['walk', 'walk slowly', 'walked'], correct_index: 0, correctAnswer: 'walk' });
        expect(applyLinguisticStrategy('eliminate-trap', optionContainsAnswer, 'en')).toEqual(expect.objectContaining({
            eliminatedOption: 'walk slowly',
            eliminatedIndex: 1,
            reason: 'This option does not match the sentence’s clue. Cross it out and compare the ones that remain.'
        }));
    });
});

describe('time-lens and subject-link execution', () => {
    test('time-lens returns the clues, a bilingual message naming them, and the paper habit', () => {
        const result = applyLinguisticStrategy('time-lens', golden('past-visited-day-7'), 'en');
        expect(result).toEqual({
            strategyId: 'time-lens',
            countsAsHint: true,
            clues: ['Two days ago'],
            message: 'Time clue: “Two days ago”. Time words tell you when the action happens. Circle them first, then check that the verb form or time expression agrees with them.',
            habit: getLinguisticStrategy('time-lens')?.transferableHabit
        });
        expect(applyLinguisticStrategy('time-lens', golden('prep-at-spot-fix'), 'zh')).toEqual(expect.objectContaining({
            clues: ['nine o’clock'],
            message: '时间线索：“nine o’clock”。时间词告诉你动作什么时候发生。先圈出来，再检查动词形式或时间表达是否和它一致。',
            habit: getLinguisticStrategy('time-lens')?.transferableHabitZh
        }));
        // No time cue, no tool.
        expect(applyLinguisticStrategy('time-lens', golden('past-visited-build'), 'en')).toBeNull();
        expect(applyLinguisticStrategy('time-lens', question({ question: 'Yesterday, Mia ___ (visit).', learningObjectiveId: 'reading_detail' }), 'en')).toBeNull();
    });

    test('subject-link links the routine subject to its verb without saying which form fits', () => {
        expect(applyLinguisticStrategy('subject-link', golden('present-walks-spot-fix'), 'en')).toEqual({
            strategyId: 'subject-link',
            countsAsHint: true,
            clues: ['Mia'],
            message: 'Subject clue: “Mia” — one person (singular). Link the subject to the verb that follows: who does the action, and is it one person or more than one?',
            habit: getLinguisticStrategy('subject-link')?.transferableHabit
        });
        expect(runStrategy('subject-link', golden('present-walks-spot-fix'), 'zh').message).toBe('主语线索：“Mia”——一个人（单数）。把主语和后面的动词连起来：谁做这个动作？是一个人还是不止一个人？');
        expect(applyLinguisticStrategy('subject-link', golden('pronoun-she-evidence'), 'en')).toEqual(expect.objectContaining({
            clues: ['She'],
            message: 'Pronoun clue: “She”. A pronoun stands in for a person or thing named earlier. Look back before the pronoun and find who or what it replaces.'
        }));
        expect(runStrategy('subject-link', golden('pronoun-she-evidence'), 'zh').message).toBe('代词线索：“She”。代词代替前文出现的人或物。回到代词前面，找找它代替的是谁或什么。');
        expect(applyLinguisticStrategy('subject-link', golden('past-visited-spot-fix'), 'en')).toBeNull();
    });
});

describe('edge cases', () => {
    test('sentence-build questions get no eliminate-trap or echo-read and never reveal tile order', () => {
        for (const id of ['past-visited-build', 'present-walks-build', 'prep-at-build']) {
            const build = golden(id);
            expect(availableIds(build)).toEqual([]);
            expect(applyLinguisticStrategy('eliminate-trap', build, 'en')).toBeNull();
            expect(applyLinguisticStrategy('echo-read', build, 'en')).toBeNull();
            expect(buildEchoReadCandidates(build)).toEqual([]);
        }
    });

    test('two-option questions cannot use eliminate-trap but can still echo both options', () => {
        const twoOptions = question({ question: 'The library opens ___ nine o’clock.', options: ['at', 'in'], correct_index: 0, correctAnswer: 'at', learningObjectiveId: 'preposition_place_time' });
        expect(availableIds(twoOptions)).toEqual(['time-lens', 'echo-read']);
        expect(applyLinguisticStrategy('eliminate-trap', twoOptions, 'en')).toBeNull();
        expect(runStrategy('echo-read', twoOptions).candidates).toHaveLength(2);

        const twoFixOptions = question({
            question: 'Fix it.',
            options: ['reads', 'read'],
            correct_index: 0,
            correctAnswer: 'reads',
            learningObjectiveId: 'present_simple',
            interactionPayload: { kind: 'spot-fix', tokens: ['Ava', 'read', '.'], bugIndex: 1, correctFix: 'reads', fixOptions: ['reads', 'read'] }
        });
        // Two fix options cannot eliminate one, but both can still be echoed (>= 2 candidates).
        expect(availableIds(twoFixOptions)).toEqual(['subject-link', 'echo-read']);
        expect(applyLinguisticStrategy('eliminate-trap', twoFixOptions, 'en')).toBeNull();
        expect(runStrategy('echo-read', twoFixOptions).candidates.map((candidate) => candidate.spokenSentence)).toEqual(['Ava reads.', 'Ava read.']);

        const freeTyping = question({ question: 'Yesterday, Mia ___ (visit).', options: [], correct_index: 0, correctAnswer: 'visited', questionMode: 'typing', learningObjectiveId: 'past_tense_basic' });
        expect(availableIds(freeTyping)).toEqual(['time-lens']);
    });

    test('unknown strategy ids, malformed payloads, and missing objectives resolve to null or nothing', () => {
        expect(applyLinguisticStrategy('magic-lens' as LinguisticStrategyId, golden('past-visited-spot-fix'), 'en')).toBeNull();
        expect(applyLinguisticStrategy(undefined as unknown as LinguisticStrategyId, golden('past-visited-spot-fix'), 'en')).toBeNull();

        const malformed = question({
            question: 'Fix it.',
            options: ['a', 'b', 'c'],
            correct_index: 0,
            correctAnswer: 'a',
            interactionPayload: { kind: 'spot-fix', tokens: ['x', 42, 'y'] as unknown as string[], bugIndex: 99, correctFix: 'a', fixOptions: ['a'] }
        });
        expect(strategyOptionPool(malformed)?.source).toBe('options');
        expect(applyLinguisticStrategy('echo-read', malformed, 'en')).toBeNull();

        const noObjective = question({ question: 'Yesterday, Mia ___ (visit).', options: ['visited', 'visits', 'visit'], correct_index: 0, correctAnswer: 'visited' });
        // Objective-specific tools need an objective; the cross-objective tools do not.
        expect(availableIds(noObjective)).toEqual(['eliminate-trap', 'echo-read']);
        expect(applyLinguisticStrategy('time-lens', noObjective, 'en')).toBeNull();
    });

    test('a missing or out-of-range correct_index still protects the answer by text', () => {
        const shifted = question({ question: 'Last weekend, Ava ___ (go) to the museum.', options: ['went', 'go', 'goes', 'going'], correct_index: 7, correctAnswer: 'went', learningObjectiveId: 'past_tense_basic' });
        expect(applyLinguisticStrategy('eliminate-trap', shifted, 'en')).toEqual(expect.objectContaining({ eliminatedOption: 'go', eliminatedIndex: 1 }));
        expect(availableIds(shifted)).toEqual(['time-lens', 'eliminate-trap', 'echo-read']);
    });

    test('results are plain, JSON-safe payloads that never mutate the question', () => {
        const spotFix = golden('past-went-spot-fix');
        const before = JSON.stringify(spotFix);
        for (const id of LINGUISTIC_STRATEGY_IDS) {
            for (const language of LANGUAGES) {
                const result = applyLinguisticStrategy(id, spotFix, language);
                if (result) expect(JSON.parse(JSON.stringify(result))).toEqual(result);
            }
        }
        expect(JSON.stringify(spotFix)).toBe(before);
        expect(availableIds(spotFix)).toEqual(['time-lens', 'eliminate-trap', 'echo-read']);
    });
});
