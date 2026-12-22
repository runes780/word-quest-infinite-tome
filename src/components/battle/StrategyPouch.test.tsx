import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrategyPouch } from './StrategyPouch';
import { translations } from '@/lib/translations';
import type { Monster } from '@/store/gameStore';
import {
    LINGUISTIC_STRATEGIES,
    applyLinguisticStrategy,
    availableStrategiesForQuestion,
    type LinguisticStrategyId,
    type LinguisticStrategyResult
} from '@/lib/data/linguisticStrategies';

/** Synthetic past-tense choice item: time-lens, eliminate-trap, and echo-read are offered (capped at three). */
const pastTenseQuestion: Monster = {
    id: 501,
    type: 'grammar',
    question: 'Yesterday, Mia ___ (visit) the library.',
    options: ['visited', 'visits', 'visit', 'visiting'],
    correct_index: 0,
    explanation: 'Yesterday signals the past, so visited is correct.',
    hint: 'Look for the time word.',
    skillTag: 'past_tense:regular_visited',
    difficulty: 'medium',
    questionMode: 'choice',
    correctAnswer: 'visited',
    learningObjectiveId: 'past_tense_basic',
    supportLevel: 1,
    attemptKind: 'practice'
};

/** Synthetic present-simple choice item: time-lens, subject-link, and eliminate-trap are offered. */
const presentSimpleQuestion: Monster = {
    ...pastTenseQuestion,
    id: 502,
    question: 'Every morning, Leo ___ (walk) to school.',
    options: ['walks', 'walk', 'walked', 'walking'],
    correctAnswer: 'walks',
    skillTag: 'present_simple:daily_walk',
    learningObjectiveId: 'present_simple'
};

/** Synthetic Spot & Fix item with three fix options: one elimination leaves two, then the tool must stop. */
const spotFixQuestion: Monster = {
    ...pastTenseQuestion,
    id: 503,
    questionMode: 'typing',
    interactionPayload: {
        kind: 'spot-fix',
        tokens: ['Yesterday', 'Mia', 'visit', 'the', 'library', '.'],
        bugIndex: 2,
        correctFix: 'visited',
        fixOptions: ['visited', 'visits', 'visit'],
        clueIndex: 0,
        gremlinId: 'clock-thief'
    }
};

/** Sentence Builder (pack-style instruction stem): reading the tiles would leak the target order, so no tool may be offered. */
const sentenceBuildQuestion: Monster = {
    ...pastTenseQuestion,
    id: 504,
    question: 'Build the sentence. Start with the time word.',
    options: ['Yesterday Mia visited the library.', 'Mia Yesterday visited the library.', 'Yesterday visited Mia the library.', 'The library visited Yesterday Mia.'],
    correctAnswer: 'Yesterday Mia visited the library.',
    questionMode: 'typing',
    interactionPayload: {
        kind: 'sentence-build',
        tiles: ['library', 'Mia', 'visited', 'the', 'Yesterday', '.'],
        correctOrder: ['Yesterday', 'Mia', 'visited', 'the', 'library', '.'],
        lockedPrefixCount: 1
    }
};

type PouchProps = Parameters<typeof StrategyPouch>[0];

/** Real engine payloads, so the component is tested against exactly what the battle flow hands it. */
function runStrategy<K extends LinguisticStrategyId>(
    strategyId: K,
    question: Monster,
    language: 'en' | 'zh' = 'en',
    alreadyEliminated: readonly string[] = []
): Extract<LinguisticStrategyResult, { strategyId: K }> {
    const result = applyLinguisticStrategy(strategyId, question, language, { alreadyEliminated });
    if (!result || result.strategyId !== strategyId) throw new Error(`Expected ${strategyId} to run on the ${question.id} fixture`);
    return result as Extract<LinguisticStrategyResult, { strategyId: K }>;
}

function renderPouch(overrides: Partial<PouchProps> = {}) {
    const onUseStrategy = jest.fn();
    const onSpeakSentence = jest.fn();
    const utils = render(
        <StrategyPouch
            question={pastTenseQuestion}
            language="en"
            t={translations.en}
            showResult={false}
            strategyResult={null}
            eliminatedOptions={[]}
            onUseStrategy={onUseStrategy}
            onSpeakSentence={onSpeakSentence}
            {...overrides}
        />
    );
    return { ...utils, onUseStrategy, onSpeakSentence };
}

/** Re-renders the pouch with a tool open, replacing any earlier render in the same test. */
function renderOpenTool(overrides: Partial<PouchProps> = {}) {
    cleanup();
    return renderPouch(overrides);
}

const zh = translations.zh as unknown as (typeof translations)['en'];

describe('StrategyPouch', () => {
    test('starts calmly collapsed with a 44px toggle and honest guided-clue note, then expands up to three bilingual 44px tool buttons on demand', () => {
        const { onUseStrategy, rerender } = renderPouch();

        const pouch = screen.getByTestId('strategy-pouch');
        expect(pouch).toHaveAttribute('data-strategy-count', '3');
        expect(pouch).toHaveAttribute('data-expanded', 'false');
        expect(screen.getByRole('region', { name: /Strategy Pouch/i })).toBe(pouch);
        expect(pouch).toHaveTextContent('Strategy Pouch');
        expect(pouch).toHaveTextContent('语言策略袋');
        // Honest up front: a tool is a guided clue, never a solo win — visible even before opening.
        expect(screen.getByTestId('strategy-pouch-note')).toHaveTextContent('counts as a guided clue');
        expect(screen.getByTestId('strategy-pouch-note')).toHaveTextContent('not be marked as a solo win');

        // Collapsed by default so the learner engages with the English task first.
        const toggle = screen.getByTestId('strategy-pouch-toggle');
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(toggle.className).toContain('min-h-[44px]');
        expect(screen.queryByTestId('strategy-btn-time-lens')).not.toBeInTheDocument();

        // Peeking inside opens the tool buttons without counting as tool use.
        fireEvent.click(toggle);
        expect(onUseStrategy).not.toHaveBeenCalled();
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(pouch).toHaveAttribute('data-expanded', 'true');

        const ids = availableStrategiesForQuestion(pastTenseQuestion).map((definition) => definition.id);
        expect(ids).toEqual(['time-lens', 'eliminate-trap', 'echo-read']);
        for (const id of ids) {
            const button = screen.getByTestId(`strategy-btn-${id}`);
            expect(button.tagName).toBe('BUTTON');
            expect(button).toHaveAttribute('type', 'button');
            expect(button.className).toContain('min-h-[44px]');
            expect(button.className).toContain('min-w-[44px]');
            expect(button).not.toBeDisabled();
            expect(button).toHaveAttribute('aria-pressed', 'false');
            // Keyboard and screen-reader users get a bilingual name plus what the tool does.
            expect(button).toHaveAccessibleDescription(expect.stringContaining(LINGUISTIC_STRATEGIES.find((definition) => definition.id === id)!.shortDesc));
        }
        expect(screen.getByRole('button', { name: 'Time Lens 时间放大镜' })).toBe(screen.getByTestId('strategy-btn-time-lens'));
        // Bilingual labels: the UI-language name plus the other language.
        expect(screen.getByTestId('strategy-btn-time-lens')).toHaveTextContent('Time Lens');
        expect(screen.getByTestId('strategy-btn-time-lens')).toHaveTextContent('时间放大镜');
        expect(screen.getByTestId('strategy-btn-eliminate-trap')).toHaveTextContent('Eliminate One Trap');
        expect(screen.getByTestId('strategy-btn-eliminate-trap')).toHaveTextContent('排雷透镜');
        expect(screen.getByTestId('strategy-btn-echo-read')).toHaveTextContent('Echo Read');
        expect(screen.getByTestId('strategy-btn-echo-read')).toHaveTextContent('语感朗读器');
        // Nothing is shown until a tool is opened, and the bar itself never prints the answer.
        expect(screen.queryByTestId('strategy-result')).not.toBeInTheDocument();
        expect(pouch).not.toHaveTextContent('visited');

        // Moving to a new question resets the pouch back to calmly collapsed.
        rerender(
            <StrategyPouch
                question={presentSimpleQuestion}
                language="en"
                t={translations.en}
                showResult={false}
                strategyResult={null}
                eliminatedOptions={[]}
                onUseStrategy={onUseStrategy}
            />
        );
        expect(screen.getByTestId('strategy-pouch-toggle')).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByTestId('strategy-btn-time-lens')).not.toBeInTheDocument();
    });

    test('renders nothing for a pack-style sentence-build item, where reading the tiles would leak the target order', () => {
        expect(availableStrategiesForQuestion(sentenceBuildQuestion)).toEqual([]);
        renderPouch({ question: sentenceBuildQuestion });
        expect(screen.queryByTestId('strategy-pouch')).not.toBeInTheDocument();
        expect(screen.queryByTestId('strategy-btn-time-lens')).not.toBeInTheDocument();
    });

    test('steps back once the feedback drawer is shown', () => {
        renderPouch({ showResult: true });
        expect(screen.queryByTestId('strategy-pouch')).not.toBeInTheDocument();
    });

    test('time-lens: the button invokes onUseStrategy and the open tool shows clue pills, concrete guidance, and the paper-test habit', () => {
        const { onUseStrategy } = renderPouch();
        fireEvent.click(screen.getByTestId('strategy-pouch-toggle'));
        fireEvent.click(screen.getByTestId('strategy-btn-time-lens'));
        expect(onUseStrategy).toHaveBeenCalledTimes(1);
        expect(onUseStrategy).toHaveBeenCalledWith('time-lens');

        renderOpenTool({ strategyResult: runStrategy('time-lens', pastTenseQuestion) });

        const region = screen.getByTestId('strategy-result');
        expect(region).toHaveAttribute('role', 'region');
        expect(region).toHaveAttribute('data-strategy-id', 'time-lens');
        expect(screen.getByRole('region', { name: /Time Lens/i })).toBe(region);
        const pills = screen.getAllByTestId('strategy-clue');
        expect(pills).toHaveLength(1);
        expect(pills[0]).toHaveTextContent('Yesterday');
        expect(screen.getByTestId('strategy-message')).toHaveTextContent('Time clue');
        expect(screen.getByTestId('strategy-message')).toHaveTextContent('Circle them first');
        expect(screen.getByTestId('strategy-habit')).toHaveTextContent('Paper-test habit');
        expect(screen.getByTestId('strategy-habit')).toHaveTextContent('circle the time words');
        // The open tool is announced as pressed; the others are not.
        expect(screen.getByTestId('strategy-btn-time-lens')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('strategy-btn-echo-read')).toHaveAttribute('aria-pressed', 'false');
        // Leak guard: the clue callout never names the answer.
        expect(region).not.toHaveTextContent('visited');
    });

    test('subject-link: highlights the subject clue with its number and links it to the verb', () => {
        const { onUseStrategy } = renderPouch({ question: presentSimpleQuestion });
        fireEvent.click(screen.getByTestId('strategy-pouch-toggle'));
        fireEvent.click(screen.getByTestId('strategy-btn-subject-link'));
        expect(onUseStrategy).toHaveBeenCalledWith('subject-link');

        renderOpenTool({ question: presentSimpleQuestion, strategyResult: runStrategy('subject-link', presentSimpleQuestion) });

        const region = screen.getByTestId('strategy-result');
        expect(region).toHaveAttribute('data-strategy-id', 'subject-link');
        expect(screen.getAllByTestId('strategy-clue')).toHaveLength(1);
        expect(screen.getByTestId('strategy-clue')).toHaveTextContent('Leo');
        expect(screen.getByTestId('strategy-message')).toHaveTextContent('Subject clue');
        expect(screen.getByTestId('strategy-message')).toHaveTextContent('one person (singular)');
        expect(screen.getByTestId('strategy-habit')).toHaveTextContent('underline the subject');
        expect(screen.getByTestId('strategy-btn-subject-link')).toHaveAttribute('aria-pressed', 'true');
    });

    test('eliminate-trap: crosses out one wrong option with the leak-safe reason and the paper-test habit', () => {
        const { onUseStrategy } = renderPouch();
        fireEvent.click(screen.getByTestId('strategy-pouch-toggle'));
        fireEvent.click(screen.getByTestId('strategy-btn-eliminate-trap'));
        expect(onUseStrategy).toHaveBeenCalledWith('eliminate-trap');

        const result = runStrategy('eliminate-trap', pastTenseQuestion);
        expect(result.eliminatedOption).not.toBe('visited');
        renderOpenTool({ strategyResult: result, eliminatedOptions: [result.eliminatedOption] });

        const region = screen.getByTestId('strategy-result');
        expect(region).toHaveAttribute('data-strategy-id', 'eliminate-trap');
        const crossedOut = screen.getByTestId('strategy-eliminated-option');
        expect(crossedOut).toHaveTextContent(result.eliminatedOption);
        expect(crossedOut.className).toContain('line-through');
        // Never colour alone: the struck option also carries a text label.
        expect(region).toHaveTextContent('Eliminated');
        expect(screen.getByTestId('strategy-message')).toHaveTextContent('Why it cannot fit');
        expect(screen.getByTestId('strategy-message')).toHaveTextContent(result.reason);
        expect(screen.getByTestId('strategy-habit')).toHaveTextContent('cross out one option');
        expect(region).not.toHaveTextContent('visited');
        expect(screen.getByTestId('strategy-btn-eliminate-trap')).toHaveAttribute('aria-pressed', 'true');
    });

    test('echo-read: every candidate is an identical 44px listen button in display order; clicking one speaks its sentence', () => {
        const { onUseStrategy } = renderPouch();
        fireEvent.click(screen.getByTestId('strategy-pouch-toggle'));
        fireEvent.click(screen.getByTestId('strategy-btn-echo-read'));
        expect(onUseStrategy).toHaveBeenCalledWith('echo-read');
        cleanup();

        const onSpeak = jest.fn();
        renderPouch({ strategyResult: runStrategy('echo-read', pastTenseQuestion), onSpeakSentence: onSpeak });

        const region = screen.getByTestId('strategy-result');
        expect(region).toHaveAttribute('data-strategy-id', 'echo-read');
        expect(screen.getByTestId('strategy-message')).toHaveTextContent('Echo each option');
        const buttons = pastTenseQuestion.options.map((_, index) => screen.getByTestId(`echo-read-candidate-${index}`));
        expect(buttons).toHaveLength(4);
        buttons.forEach((button) => {
            expect(button.tagName).toBe('BUTTON');
            expect(button.className).toContain('min-h-[44px]');
            expect(button.className).toContain('w-full');
        });
        // Neutral display order, identical markup, no flag of any kind on the correct option.
        expect(new Set(buttons.map((button) => button.className)).size).toBe(1);
        buttons.forEach((button, index) => {
            expect(button).not.toHaveAttribute('data-correct');
            expect(button).not.toHaveAttribute('aria-current');
            expect(button).not.toHaveAttribute('aria-pressed');
            expect(button).toHaveTextContent(pastTenseQuestion.options[index]);
        });
        expect(onSpeak).not.toHaveBeenCalled();
        fireEvent.click(buttons[1]);
        expect(onSpeak).toHaveBeenCalledTimes(1);
        expect(onSpeak).toHaveBeenCalledWith('Yesterday, Mia visits the library.');
        fireEvent.click(buttons[0]);
        expect(onSpeak).toHaveBeenLastCalledWith('Yesterday, Mia visited the library.');
        expect(screen.getByTestId('strategy-habit')).toHaveTextContent('read the whole sentence aloud in your head');
    });

    test('echo-read without a speak handler shows each candidate as neutral plain text instead of dead buttons', () => {
        renderPouch({ strategyResult: runStrategy('echo-read', pastTenseQuestion), onSpeakSentence: undefined });

        expect(screen.getByText('Read each option in the sentence')).toBeInTheDocument();
        const candidates = pastTenseQuestion.options.map((_, index) => screen.getByTestId(`echo-read-candidate-${index}`));
        expect(candidates).toHaveLength(4);
        candidates.forEach((candidate, index) => {
            expect(candidate.tagName).not.toBe('BUTTON');
            expect(candidate).toHaveTextContent(pastTenseQuestion.options[index]);
        });
        expect(screen.queryByRole('button', { name: /Listen/i })).not.toBeInTheDocument();
    });

    test('disables eliminate-trap once only two options remain un-eliminated, and says why', () => {
        // Three of four still standing: one more may be crossed out.
        const first = renderPouch({ eliminatedOptions: ['visits'] });
        expect(screen.getByTestId('strategy-btn-eliminate-trap')).not.toBeDisabled();
        first.unmount();

        // Only two left: a further elimination would simply reveal the answer.
        renderPouch({ eliminatedOptions: ['visits', 'visit'] });
        const button = screen.getByTestId('strategy-btn-eliminate-trap');
        expect(button).toBeDisabled();
        expect(button).toHaveAccessibleDescription(expect.stringContaining('Only two options are left'));
        // The other tools stay available; a lock-out would be a dark pattern.
        expect(screen.getByTestId('strategy-btn-time-lens')).not.toBeDisabled();
        expect(screen.getByTestId('strategy-btn-echo-read')).not.toBeDisabled();
    });

    test('counts eliminated options case-insensitively, so a three-choice spot-fix pool locks after one', () => {
        // Three of three: still allowed once expanded.
        const first = renderPouch({ question: spotFixQuestion });
        fireEvent.click(screen.getByTestId('strategy-pouch-toggle'));
        expect(screen.getByTestId('strategy-btn-eliminate-trap')).not.toBeDisabled();
        first.unmount();

        // Different casing and spacing still count as eliminated; two remain, so the tool stops.
        renderPouch({ question: spotFixQuestion, eliminatedOptions: ['  VISITS '] });
        expect(screen.getByTestId('strategy-btn-eliminate-trap')).toBeDisabled();
    });

    test('renders Chinese copy for zh learners while keeping bilingual tool names', () => {
        renderPouch({ language: 'zh', t: zh, strategyResult: runStrategy('time-lens', pastTenseQuestion, 'zh') });

        const pouch = screen.getByTestId('strategy-pouch');
        expect(pouch).toHaveTextContent('语言策略袋');
        expect(pouch).toHaveTextContent('Strategy Pouch');
        expect(screen.getByTestId('strategy-pouch-note')).toHaveTextContent('有提示的练习');
        expect(screen.getByTestId('strategy-pouch-note')).toHaveTextContent('不会算作独立通关');
        expect(screen.getByTestId('strategy-btn-time-lens')).toHaveTextContent('时间放大镜');
        expect(screen.getByTestId('strategy-btn-time-lens')).toHaveTextContent('Time Lens');
        const region = screen.getByTestId('strategy-result');
        expect(within(region).getByTestId('strategy-clue')).toHaveTextContent('Yesterday');
        expect(screen.getByTestId('strategy-message')).toHaveTextContent('时间线索');
        expect(screen.getByTestId('strategy-habit')).toHaveTextContent('纸笔考试习惯');
        expect(screen.getByTestId('strategy-habit')).toHaveTextContent('先圈出时间词');
    });

    test('Chinese eliminate-trap result labels the crossed-out option and the reason in words', () => {
        renderPouch({
            language: 'zh',
            t: zh,
            strategyResult: runStrategy('eliminate-trap', pastTenseQuestion, 'zh'),
            eliminatedOptions: ['visits']
        });
        const region = screen.getByTestId('strategy-result');
        expect(screen.getByTestId('strategy-eliminated-option')).toHaveTextContent('visits');
        expect(region).toHaveTextContent('已排除');
        expect(screen.getByTestId('strategy-message')).toHaveTextContent('为什么放不进去');
    });
});
