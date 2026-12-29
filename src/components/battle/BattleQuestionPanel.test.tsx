import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BattleQuestionPanel } from './BattleQuestionPanel';
import { translations } from '@/lib/translations';
import type { Monster } from '@/store/gameStore';
import { applyLinguisticStrategy, type LinguisticStrategyResult } from '@/lib/data/linguisticStrategies';

const bossQuestion: Monster = {
    id: 12,
    type: 'grammar',
    question: 'Yesterday I _____ to school.',
    options: ['go', 'went', 'going', 'goes'],
    correct_index: 1,
    explanation: 'Went is the past tense.',
    hint: 'Look for the past tense.',
    skillTag: 'grammar:past_simple',
    difficulty: 'hard',
    questionMode: 'choice',
    correctAnswer: 'went',
    isBoss: true,
    bossStage: 2,
    bossTotalStages: 3,
    learningObjectiveId: 'past_tense_basic',
    supportLevel: 2,
    attemptKind: 'practice'
};

describe('BattleQuestionPanel learning metadata', () => {
    beforeEach(() => {
        HTMLElement.prototype.scrollIntoView = jest.fn();
    });

    test('shows boss stage, objective, and support level', () => {
        render(
            <BattleQuestionPanel
                currentQuestion={bossQuestion}
                t={translations.en}
                language="en"
                ttsEnabled={false}
                showHint={false}
                showResult={false}
                selectedOption={null}
                isCorrect={false}
                resultMessage=""
                currentMonsterHp={1}
                bossShieldProgress={0}
                bossComboThreshold={2}
                clarityEffect={null}
                selfConfidence={undefined}
                progressReward={null}
                onToggleHint={jest.fn()}
                onConfidenceChange={jest.fn()}
                onChoiceSelect={jest.fn()}
                onTypingAnswer={jest.fn()}
                onFillBlankAnswer={jest.fn()}
                onVoiceAnswer={jest.fn()}
                onSpeakQuestion={jest.fn()}
                onSpeakExplanation={jest.fn()}
                onOpenMentor={jest.fn()}
                onNext={jest.fn()}
            />
        );

        expect(screen.getByText('Boss Gate 2/3')).toBeInTheDocument();
        expect(screen.getByText('Basic Past Tense')).toBeInTheDocument();
        expect(screen.getByText('scaffolded')).toBeInTheDocument();
    });

    test('shows lightweight game labels for transfer and repair moments', () => {
        render(
            <BattleQuestionPanel
                currentQuestion={{
                    ...bossQuestion,
                    isBoss: false,
                    bossStage: undefined,
                    bossTotalStages: undefined,
                    supportLevel: 0,
                    attemptKind: 'transfer',
                    isImmediateRepair: true
                }}
                t={translations.zh}
                language="zh"
                ttsEnabled={false}
                showHint={false}
                showResult={false}
                selectedOption={null}
                isCorrect={false}
                resultMessage=""
                currentMonsterHp={1}
                bossShieldProgress={0}
                bossComboThreshold={2}
                clarityEffect={null}
                selfConfidence={undefined}
                progressReward={null}
                onToggleHint={jest.fn()}
                onConfidenceChange={jest.fn()}
                onChoiceSelect={jest.fn()}
                onTypingAnswer={jest.fn()}
                onFillBlankAnswer={jest.fn()}
                onVoiceAnswer={jest.fn()}
                onSpeakQuestion={jest.fn()}
                onSpeakExplanation={jest.fn()}
                onOpenMentor={jest.fn()}
                onNext={jest.fn()}
            />
        );

        expect(screen.getByText('迁移检查')).toBeInTheDocument();
        expect(screen.getByText('补救反击')).toBeInTheDocument();
        expect(screen.queryByTestId('twin-repair-badge')).not.toBeInTheDocument();
    });

    test('marks a Twin Verification Check with a subtle bilingual badge and never confuses it with a repair or transfer', () => {
        const twinQuestion: Monster = {
            ...bossQuestion,
            isBoss: false,
            bossStage: undefined,
            bossTotalStages: undefined,
            difficulty: 'medium',
            supportLevel: 1,
            attemptKind: 'practice',
            assessmentRole: 'practice',
            isImmediateRepair: false,
            isTwinRepairCheck: true,
            repairedFromContextId: 'ctx_original'
        };
        const renderTwin = (language: 'en' | 'zh') =>
            render(
                <BattleQuestionPanel
                    currentQuestion={twinQuestion}
                    t={language === 'zh' ? translations.zh as unknown as (typeof translations)['en'] : translations.en}
                    language={language}
                    ttsEnabled={false}
                    showHint={false}
                    showResult={false}
                    selectedOption={null}
                    isCorrect={false}
                    resultMessage=""
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={jest.fn()}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={jest.fn()}
                    onTypingAnswer={jest.fn()}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                />
            );

        const { unmount } = renderTwin('en');
        const badge = screen.getByTestId('twin-repair-badge');
        expect(badge).toHaveTextContent('Rule Check · New Sentence');
        // It is an ordinary practice moment: no repair or transfer framing.
        expect(screen.queryByText('Counter-Attack')).not.toBeInTheDocument();
        expect(screen.queryByText('Transfer Check')).not.toBeInTheDocument();
        expect(screen.getByText('Basic Past Tense')).toBeInTheDocument();
        unmount();

        renderTwin('zh');
        expect(screen.getByTestId('twin-repair-badge')).toHaveTextContent('规则复核 · 新句子');
        expect(screen.queryByText('补救反击')).not.toBeInTheDocument();
        expect(screen.queryByText('迁移检查')).not.toBeInTheDocument();
    });

    test('announces answer feedback as one polite status update', () => {
        render(
            <BattleQuestionPanel
                currentQuestion={bossQuestion}
                t={translations.en}
                language="en"
                ttsEnabled={false}
                showHint={false}
                showResult
                selectedOption={1}
                isCorrect
                resultMessage="Went is correct because yesterday signals past time."
                currentMonsterHp={0}
                bossShieldProgress={2}
                bossComboThreshold={2}
                clarityEffect={null}
                selfConfidence="low"
                progressReward={{ kind: 'transfer-success', xp: 18, gold: 10, counted: true }}
                onToggleHint={jest.fn()}
                onConfidenceChange={jest.fn()}
                onChoiceSelect={jest.fn()}
                onTypingAnswer={jest.fn()}
                onFillBlankAnswer={jest.fn()}
                onVoiceAnswer={jest.fn()}
                onSpeakQuestion={jest.fn()}
                onSpeakExplanation={jest.fn()}
                onOpenMentor={jest.fn()}
                onNext={jest.fn()}
            />
        );

        const status = screen.getByRole('status');
        expect(status).toHaveAttribute('aria-live', 'polite');
        expect(status).toHaveClass('mb-24', 'scroll-mb-28', 'sm:mb-0');
        expect(status).toHaveTextContent('Went is correct because yesterday signals past time.');
        expect(status).toHaveTextContent('correct but unsure');
        expect(status).toHaveTextContent('Transfer succeeded');
        expect(status).toHaveTextContent('+18 XP');
        expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'nearest' });
    });

    test('explains a support change without presenting it as an ability judgment', () => {
        render(
            <BattleQuestionPanel
                currentQuestion={{ ...bossQuestion, isBoss: false, attemptKind: 'transfer', supportLevel: 0 }}
                t={translations.en}
                language="en"
                ttsEnabled={false}
                showHint={false}
                showResult
                selectedOption={0}
                isCorrect={false}
                resultMessage="Try the clue again."
                currentMonsterHp={1}
                bossShieldProgress={0}
                bossComboThreshold={2}
                clarityEffect={null}
                selfConfidence={undefined}
                progressReward={null}
                scaffoldDecision={{
                    transition: 'repair',
                    reason: 'transfer-repair',
                    nextSupportLevel: 2,
                    nextAttemptKind: 'practice',
                    evidence: {
                        recentAttempts: 3,
                        recentCorrect: 2,
                        recentHintUses: 0,
                        consecutiveWrong: 1,
                        consecutiveNoHintSuccessesAtLevel: 0,
                        transferAttempts: 1,
                        transferCorrect: 0
                    }
                }}
                onToggleHint={jest.fn()}
                onConfidenceChange={jest.fn()}
                onChoiceSelect={jest.fn()}
                onTypingAnswer={jest.fn()}
                onFillBlankAnswer={jest.fn()}
                onVoiceAnswer={jest.fn()}
                onSpeakQuestion={jest.fn()}
                onSpeakExplanation={jest.fn()}
                onOpenMentor={jest.fn()}
                onNext={jest.fn()}
            />
        );

        expect(screen.getByText('Next Support Step')).toBeInTheDocument();
        expect(screen.getByText(/not an ability verdict/i)).toBeInTheDocument();
    });

    test('offers a non-scoring three-level confidence choice on transfer questions', () => {
        const onConfidenceChange = jest.fn();
        render(
            <BattleQuestionPanel
                currentQuestion={{ ...bossQuestion, attemptKind: 'transfer' }}
                t={translations.en}
                language="en"
                ttsEnabled={false}
                showHint={false}
                showResult={false}
                selectedOption={null}
                isCorrect={false}
                resultMessage=""
                currentMonsterHp={1}
                bossShieldProgress={0}
                bossComboThreshold={2}
                clarityEffect={null}
                selfConfidence="medium"
                progressReward={null}
                onToggleHint={jest.fn()}
                onConfidenceChange={onConfidenceChange}
                onChoiceSelect={jest.fn()}
                onTypingAnswer={jest.fn()}
                onFillBlankAnswer={jest.fn()}
                onVoiceAnswer={jest.fn()}
                onSpeakQuestion={jest.fn()}
                onSpeakExplanation={jest.fn()}
                onOpenMentor={jest.fn()}
                onNext={jest.fn()}
            />
        );

        expect(screen.getByText(/does not change score, rewards, or mastery/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Somewhat sure' })).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(screen.getByRole('button', { name: 'Very sure' }));
        expect(onConfidenceChange).toHaveBeenCalledWith('high');
    });

    test('explains anti-farming protection without hiding the learning evidence', () => {
        render(
            <BattleQuestionPanel
                currentQuestion={bossQuestion}
                t={translations.en}
                language="en"
                ttsEnabled={false}
                showHint={false}
                showResult
                selectedOption={1}
                isCorrect
                resultMessage="Correct."
                currentMonsterHp={0}
                bossShieldProgress={0}
                bossComboThreshold={2}
                clarityEffect={null}
                selfConfidence={undefined}
                progressReward={{
                    kind: 'supported-practice',
                    xp: 0,
                    gold: 0,
                    counted: false,
                    protectionReason: 'duplicate-evidence'
                }}
                onToggleHint={jest.fn()}
                onConfidenceChange={jest.fn()}
                onChoiceSelect={jest.fn()}
                onTypingAnswer={jest.fn()}
                onFillBlankAnswer={jest.fn()}
                onVoiceAnswer={jest.fn()}
                onSpeakQuestion={jest.fn()}
                onSpeakExplanation={jest.fn()}
                onOpenMentor={jest.fn()}
                onNext={jest.fn()}
            />
        );

        expect(screen.getByRole('status')).toHaveTextContent('Practice recorded');
        expect(screen.getByRole('status')).toHaveTextContent('does not earn another progress reward');
    });

    describe('evidence-highlight integration', () => {
        const evidenceQuestion: Monster = {
            ...bossQuestion,
            id: 13,
            isBoss: false,
            bossStage: undefined,
            bossTotalStages: undefined,
            difficulty: 'medium',
            type: 'reading',
            question: 'What can you infer from the story?',
            options: ['It may rain.', 'It is lunchtime.', 'The bag is empty.', 'The room is warm.'],
            correct_index: 0,
            correctAnswer: 'It may rain.',
            explanation: 'Dark clouds and an umbrella are clues that it may rain.',
            hint: 'Connect the weather clue to the action.',
            skillTag: 'reading_inference:weather',
            learningObjectiveId: 'reading_inference',
            supportLevel: 1,
            interactionPayload: {
                kind: 'evidence-highlight',
                passageSegments: ['Dark clouds filled the sky.', 'so Mia took an umbrella.', 'The street stayed dry.'],
                evidenceIndices: [1],
                scaffoldCandidateIndices: [0, 1]
            }
        };

        const renderPanel = (overrides: Partial<Parameters<typeof BattleQuestionPanel>[0]> = {}) => {
            const onChoiceSelect = jest.fn();
            const onToggleHint = jest.fn();
            const utils = render(
                <BattleQuestionPanel
                    currentQuestion={evidenceQuestion}
                    t={translations.en}
                    language="en"
                    ttsEnabled={false}
                    showHint={false}
                    showResult={false}
                    selectedOption={null}
                    isCorrect={false}
                    resultMessage=""
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={onToggleHint}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={onChoiceSelect}
                    onTypingAnswer={jest.fn()}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                    {...overrides}
                />
            );
            return { ...utils, onChoiceSelect, onToggleHint };
        };

        test('shows the passage first and only reveals the standard choices after the clue is found', () => {
            const { onChoiceSelect } = renderPanel();

            expect(screen.getByTestId('evidence-highlight')).toBeInTheDocument();
            expect(screen.getByText('Dark clouds filled the sky.')).toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'It may rain.' })).not.toBeInTheDocument();

            fireEvent.click(screen.getByTestId('evidence-segment-2'));
            expect(screen.queryByRole('button', { name: 'It may rain.' })).not.toBeInTheDocument();

            fireEvent.click(screen.getByTestId('evidence-segment-1'));
            expect(screen.getByTestId('evidence-segment-1')).toHaveAttribute('aria-pressed', 'true');
            fireEvent.click(screen.getByRole('button', { name: 'It may rain.' }));
            expect(onChoiceSelect).toHaveBeenCalledWith(0);
        });

        test('marks scaffold candidates only at support level 2 and keeps objective labels intact', () => {
            renderPanel({ currentQuestion: { ...evidenceQuestion, supportLevel: 2 } });
            expect(screen.getByTestId('evidence-candidate-0')).toHaveTextContent('Possible clue');
            expect(screen.getByText('Reading Inference')).toBeInTheDocument();
            expect(screen.getByText('scaffolded')).toBeInTheDocument();
        });

        test('revealing the clue forwards a single hint request to the parent', () => {
            const { onToggleHint } = renderPanel();
            fireEvent.click(screen.getByTestId('evidence-reveal'));
            expect(onToggleHint).toHaveBeenCalledTimes(1);
            expect(screen.getByRole('button', { name: 'It may rain.' })).toBeInTheDocument();
        });

        test('keeps the existing result feedback while highlighting the proof segments', () => {
            renderPanel({ showResult: true, selectedOption: 0, isCorrect: true, resultMessage: 'Dark clouds and an umbrella are clues.' });

            expect(screen.getByTestId('evidence-segment-1')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('evidence-segment-1')).toBeDisabled();
            // The clue live region and the result live region coexist; the result one carries the verdict.
            const statuses = screen.getAllByRole('status');
            expect(statuses).toHaveLength(2);
            expect(statuses.some((region) => region.textContent?.includes('Correct') && region.textContent?.includes('Correct answer:'))).toBe(true);
            expect(screen.getByText('Correct answer:')).toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'It may rain.' })).toBeDisabled();
        });

        test('falls back to the plain choice grid when the payload is missing or of another kind', () => {
            renderPanel({ currentQuestion: { ...evidenceQuestion, interactionPayload: undefined } });
            expect(screen.queryByTestId('evidence-highlight')).not.toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'It may rain.' })).toBeInTheDocument();
        });

        test('keeps the self-contained stem screen-reader-only for mechanic items and visible for standard questions', () => {
            const { rerender } = renderPanel();
            const stem = screen.getByTestId('battle-question-stem');
            expect(stem).toHaveTextContent(evidenceQuestion.question);
            expect(stem.className).toContain('sr-only');

            rerender(
                <BattleQuestionPanel
                    currentQuestion={{ ...evidenceQuestion, interactionPayload: undefined }}
                    t={translations.en}
                    language="en"
                    ttsEnabled={false}
                    showHint={false}
                    showResult={false}
                    selectedOption={null}
                    isCorrect={false}
                    resultMessage=""
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={jest.fn()}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={jest.fn()}
                    onTypingAnswer={jest.fn()}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                />
            );
            expect(screen.getByTestId('battle-question-stem').className).not.toContain('sr-only');
        });
    });

    describe('spot-fix integration', () => {
        const spotFixQuestion: Monster = {
            ...bossQuestion,
            id: 14,
            isBoss: false,
            bossStage: undefined,
            bossTotalStages: undefined,
            difficulty: 'medium',
            type: 'grammar',
            question: 'Yesterday, Mia ___ (visit) the library. Choose the correct past-tense verb.',
            options: ['visited', 'visits', 'visit', 'visiting'],
            correct_index: 0,
            correctAnswer: 'visited',
            explanation: 'Yesterday signals the past, so visited is correct.',
            hint: 'Look for the time word.',
            skillTag: 'past_tense:regular_ed',
            learningObjectiveId: 'past_tense_basic',
            questionMode: 'typing',
            supportLevel: 1,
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

        const renderPanel = (overrides: Partial<Parameters<typeof BattleQuestionPanel>[0]> = {}) => {
            const onTypingAnswer = jest.fn();
            const utils = render(
                <BattleQuestionPanel
                    currentQuestion={spotFixQuestion}
                    t={translations.en}
                    language="en"
                    ttsEnabled={false}
                    showHint={false}
                    showResult={false}
                    selectedOption={null}
                    isCorrect={false}
                    resultMessage=""
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={jest.fn()}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={jest.fn()}
                    onTypingAnswer={onTypingAnswer}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                    {...overrides}
                />
            );
            return { ...utils, onTypingAnswer };
        };

        test('routes a spotted-and-fixed bug through onTypingAnswer instead of the typing input', () => {
            const { onTypingAnswer } = renderPanel();

            expect(screen.getByTestId('spot-fix')).toBeInTheDocument();
            expect(screen.getByText('Basic Past Tense')).toBeInTheDocument();
            expect(screen.queryByTestId('spot-fix-options')).not.toBeInTheDocument();

            fireEvent.click(screen.getByTestId('spot-token-2'));
            fireEvent.click(screen.getByTestId('spot-option-visited'));

            expect(onTypingAnswer).toHaveBeenCalledWith(true, 'visited');
        });

        test('shows the corrected sentence alongside the existing feedback drawer', () => {
            renderPanel({ showResult: true, isCorrect: true, selectedOption: 0, resultMessage: 'Yesterday signals the past.' });

            expect(screen.getByTestId('spot-fixed-token')).toHaveTextContent('visited');
            expect(screen.getByTestId('spot-result-clue-0')).toHaveTextContent('Yesterday');
            expect(screen.getByText('Correct answer:')).toBeInTheDocument();
            expect(screen.getByText('Reusable strategy')).toBeInTheDocument();
        });
    });

    describe('L0 free-production Spot & Fix integration (P10)', () => {
        const freeWentQuestion: Monster = {
            ...bossQuestion,
            id: 17,
            isBoss: false,
            bossStage: undefined,
            bossTotalStages: undefined,
            difficulty: 'medium',
            type: 'grammar',
            question: 'Yesterday, Mia ___ (go) up the clock tower stairs. Choose the correct past-tense verb.',
            options: ['went', 'go', 'goes', 'goed'],
            correct_index: 0,
            correctAnswer: 'went',
            explanation: 'Yesterday signals the past. Go is a shape-shifter: went, never goed.',
            hint: 'Find the past-time word first. This verb does not take -ed.',
            skillTag: 'past_tense:irregular_went',
            questionMode: 'typing',
            learningObjectiveId: 'past_tense_basic',
            supportLevel: 0,
            attemptKind: 'practice',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Yesterday', 'Mia', 'goed', 'up', 'the', 'clock', 'tower', 'stairs', '.'],
                bugIndex: 2,
                correctFix: 'went',
                fixOptions: ['went', 'goed', 'go', 'goes'],
                clueIndex: 0,
                gremlinId: 'clock-thief',
                allowFreeInput: true
            }
        };

        const renderPanel = (overrides: Partial<Parameters<typeof BattleQuestionPanel>[0]> = {}) => {
            const onTypingAnswer = jest.fn();
            const onToggleHint = jest.fn();
            const utils = render(
                <BattleQuestionPanel
                    currentQuestion={freeWentQuestion}
                    t={translations.en}
                    language="en"
                    ttsEnabled={false}
                    showHint={false}
                    showResult={false}
                    selectedOption={null}
                    isCorrect={false}
                    resultMessage=""
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={onToggleHint}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={jest.fn()}
                    onTypingAnswer={onTypingAnswer}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                    {...overrides}
                />
            );
            return { ...utils, onTypingAnswer, onToggleHint };
        };

        test('a typed fix at support level 0 flows through onTypingAnswer untouched, with no hint recorded', () => {
            const { onTypingAnswer, onToggleHint } = renderPanel();

            expect(screen.getByTestId('spot-fix')).toBeInTheDocument();
            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('spot-token-2'));

            fireEvent.change(screen.getByTestId('spot-free-input'), { target: { value: 'went' } });
            fireEvent.click(screen.getByTestId('spot-free-submit'));

            expect(onTypingAnswer).toHaveBeenCalledTimes(1);
            expect(onTypingAnswer).toHaveBeenCalledWith(true, 'went');
            expect(onToggleHint).not.toHaveBeenCalled();
        });

        test('asking for the choices forwards to onToggleHint exactly once (the attempt becomes hintUsed) and never answers', () => {
            const { onTypingAnswer, onToggleHint } = renderPanel();

            fireEvent.click(screen.getByTestId('spot-token-2'));
            fireEvent.click(screen.getByTestId('spot-reveal-options'));

            expect(onToggleHint).toHaveBeenCalledTimes(1);
            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();
            expect(screen.getByTestId('spot-option-went')).toBeInTheDocument();
            // The reveal button is gone, so the clue can never be recorded twice.
            expect(screen.queryByTestId('spot-reveal-options')).not.toBeInTheDocument();
            expect(onTypingAnswer).not.toHaveBeenCalled();

            fireEvent.click(screen.getByTestId('spot-option-goed'));
            expect(onTypingAnswer).toHaveBeenCalledWith(false, 'goed');
            expect(onToggleHint).toHaveBeenCalledTimes(1);
        });

        test('with the hint already open the reveal does not toggle it back off', () => {
            const { onToggleHint } = renderPanel({ showHint: true });

            fireEvent.click(screen.getByTestId('spot-token-2'));
            fireEvent.click(screen.getByTestId('spot-reveal-options'));

            expect(onToggleHint).not.toHaveBeenCalled();
            expect(screen.getByTestId('spot-option-went')).toBeInTheDocument();
        });

        test('an eliminate-trap result swaps the typing box for the choices with that option struck through', () => {
            const { onToggleHint } = renderPanel({ eliminatedOptions: ['goes'] });

            fireEvent.click(screen.getByTestId('spot-token-2'));

            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();
            expect(screen.getByTestId('spot-option-goes')).toHaveAttribute('data-eliminated', 'true');
            expect(onToggleHint).not.toHaveBeenCalled();
        });

        test('the standard support-level-1 Spot & Fix item never shows the typing box', () => {
            renderPanel({ currentQuestion: { ...freeWentQuestion, supportLevel: 1 } });
            fireEvent.click(screen.getByTestId('spot-token-2'));
            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();
            expect(screen.getByTestId('spot-option-went')).toBeInTheDocument();
        });
    });

    describe('sentence-build and listen-first integration', () => {
        const installSpeechSynthesis = () => {
            class FakeUtterance {
                lang = '';
                rate = 1;
                pitch = 1;
                constructor(public text: string) {}
            }
            Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: jest.fn(), cancel: jest.fn() } });
            Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
        };
        const removeSpeechSynthesis = () => {
            Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined });
            Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: undefined });
        };

        afterEach(() => {
            cleanup();
            removeSpeechSynthesis();
        });
                const renderPanel = (currentQuestion: Monster, overrides: Partial<Parameters<typeof BattleQuestionPanel>[0]> = {}) => {
            const onTypingAnswer = jest.fn();
            const onChoiceSelect = jest.fn();
            const onToggleHint = jest.fn();
            const utils = render(
                <BattleQuestionPanel
                    currentQuestion={currentQuestion}
                    t={translations.en}
                    language="en"
                    ttsEnabled={false}
                    showHint={false}
                    showResult={false}
                    selectedOption={null}
                    isCorrect={false}
                    resultMessage=""
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={onToggleHint}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={onChoiceSelect}
                    onTypingAnswer={onTypingAnswer}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                    {...overrides}
                />
            );
            return { ...utils, onTypingAnswer, onChoiceSelect, onToggleHint };
        };

        test('sentence-build replaces the typing input and reports through onTypingAnswer', () => {
            const { onTypingAnswer } = renderPanel({
                ...bossQuestion,
                id: 15,
                isBoss: false,
                bossStage: undefined,
                bossTotalStages: undefined,
                difficulty: 'medium',
                type: 'grammar',
                question: 'Build the sentence: Yesterday / Mia / visited / the / library / .',
                options: ['Yesterday Mia visited the library.', 'Mia Yesterday visited the library.', 'Yesterday visited Mia the library.', 'The library visited Yesterday Mia.'],
                correct_index: 0,
                correctAnswer: 'Yesterday Mia visited the library.',
                explanation: 'Yesterday comes first and the verb follows the subject.',
                skillTag: 'past_tense:regular_ed',
                learningObjectiveId: 'past_tense_basic',
                questionMode: 'typing',
                supportLevel: 2,
                interactionPayload: {
                    kind: 'sentence-build',
                    tiles: ['library', 'Mia', 'visited', 'the', 'Yesterday', '.'],
                    correctOrder: ['Yesterday', 'Mia', 'visited', 'the', 'library', '.']
                }
            });

            expect(screen.getByTestId('sentence-build')).toBeInTheDocument();
            expect(screen.getByTestId('sentence-tray-4')).toHaveTextContent('Yesterday');
            [1, 2, 3, 0, 5].forEach((id) => fireEvent.click(screen.getByTestId(`sentence-tile-${id}`)));
            fireEvent.click(screen.getByTestId('sentence-submit'));

            expect(onTypingAnswer).toHaveBeenCalledWith(true, 'Yesterday Mia visited the library.');
        });

        test('listen-first wraps the standard choice grid and reveals the text as a hint when the learner asks for it', () => {
            // jsdom has no speech engine; install one so this is the honest, voluntary text-clue path.
            installSpeechSynthesis();
            const { onChoiceSelect, onToggleHint } = renderPanel({
                ...bossQuestion,
                id: 16,
                isBoss: false,
                bossStage: undefined,
                bossTotalStages: undefined,
                difficulty: 'medium',
                type: 'grammar',
                question: 'Listen, then choose the missing preposition.',
                options: ['at', 'on', 'in', 'under'],
                correct_index: 0,
                correctAnswer: 'at',
                explanation: 'Use at before a clock time.',
                skillTag: 'preposition_time:at',
                learningObjectiveId: 'preposition_place_time',
                questionMode: 'choice',
                supportLevel: 1,
                interactionPayload: {
                    kind: 'listen-first',
                    spokenText: 'The class starts at nine o’clock.',
                    transcriptHint: 'The class starts ___ nine o’clock.',
                    hideTextByDefault: true
                }
            });

            expect(screen.getByTestId('listen-first')).toBeInTheDocument();
            expect(screen.queryByTestId('listen-transcript')).not.toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'at' })).toBeInTheDocument();

            fireEvent.click(screen.getByTestId('listen-show-text'));
            expect(onToggleHint).toHaveBeenCalledTimes(1);
            expect(screen.getByTestId('listen-transcript')).toHaveTextContent('The class starts ___ nine o’clock.');

            fireEvent.click(screen.getByRole('button', { name: 'at' }));
            expect(onChoiceSelect).toHaveBeenCalledWith(0);
        });

        test('listen-first choice buttons carry their index and answer from the number keys (R08 keyboard shortcuts)', () => {
            installSpeechSynthesis();
            const { onChoiceSelect } = renderPanel({
                ...bossQuestion,
                id: 18,
                isBoss: false,
                bossStage: undefined,
                bossTotalStages: undefined,
                difficulty: 'medium',
                type: 'grammar',
                question: 'Listen, then choose the missing preposition.',
                options: ['at', 'on', 'in', 'under'],
                correct_index: 0,
                correctAnswer: 'at',
                explanation: 'Use at before a clock time.',
                skillTag: 'preposition_time:at',
                learningObjectiveId: 'preposition_place_time',
                questionMode: 'choice',
                supportLevel: 1,
                interactionPayload: {
                    kind: 'listen-first',
                    spokenText: 'The class starts at nine o’clock.',
                    transcriptHint: 'The class starts ___ nine o’clock.',
                    hideTextByDefault: true
                }
            });

            // The contract the mechanic's shortcut relies on: every option names its own index.
            ['at', 'on', 'in', 'under'].forEach((option, index) => {
                expect(screen.getByRole('button', { name: option })).toHaveAttribute('data-answer-index', String(index));
                expect(screen.getByRole('button', { name: option })).toHaveAttribute('data-answer-option', 'true');
            });
            expect(screen.getByTestId('listen-keyboard-hint')).toHaveTextContent('Keys 1–4 answer');

            fireEvent.keyDown(window, { key: '2' });
            expect(onChoiceSelect).toHaveBeenCalledTimes(1);
            expect(onChoiceSelect).toHaveBeenCalledWith(1);
        });

        test('listen-first shows the text without a hint when the device cannot speak (zero-penalty fallback)', () => {
            removeSpeechSynthesis();
            const { onChoiceSelect, onToggleHint } = renderPanel({
                ...bossQuestion,
                id: 17,
                isBoss: false,
                bossStage: undefined,
                bossTotalStages: undefined,
                difficulty: 'medium',
                type: 'grammar',
                question: 'Listen, then choose the missing preposition.',
                options: ['at', 'on', 'in', 'under'],
                correct_index: 0,
                correctAnswer: 'at',
                explanation: 'Use at before a clock time.',
                skillTag: 'preposition_time:at',
                learningObjectiveId: 'preposition_place_time',
                questionMode: 'choice',
                supportLevel: 1,
                interactionPayload: {
                    kind: 'listen-first',
                    spokenText: 'The class starts at nine o’clock.',
                    transcriptHint: 'The class starts ___ nine o’clock.',
                    hideTextByDefault: true
                }
            });

            // A hardware/browser failure is never the learner's clue: the transcript is shown, the
            // hint stays untouched, and the answer can proceed normally.
            expect(screen.getByTestId('listen-transcript')).toHaveTextContent('The class starts ___ nine o’clock.');
            expect(screen.getByTestId('listen-audio-unavailable')).toHaveAttribute('data-fallback-reason', 'unsupported');
            expect(screen.queryByTestId('listen-show-text')).not.toBeInTheDocument();

            fireEvent.click(screen.getByRole('button', { name: 'at' }));
            expect(onToggleHint).not.toHaveBeenCalled();
            expect(onChoiceSelect).toHaveBeenCalledWith(0);
        });
    });

    describe('storybook feedback drawer and Lumi integration', () => {
        const renderPanel = (overrides: Partial<Parameters<typeof BattleQuestionPanel>[0]> = {}) =>
            render(
                <BattleQuestionPanel
                    currentQuestion={{ ...bossQuestion, isBoss: false, bossStage: undefined, bossTotalStages: undefined, difficulty: 'medium', supportLevel: 1 }}
                    t={translations.en}
                    language="en"
                    ttsEnabled={false}
                    showHint={false}
                    showResult={false}
                    selectedOption={null}
                    isCorrect={false}
                    resultMessage=""
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={jest.fn()}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={jest.fn()}
                    onTypingAnswer={jest.fn()}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                    {...overrides}
                />
            );

        test('shows a compact, curious Lumi with the owning Gremlin before answering and removes her once the drawer opens', () => {
            const { rerender } = renderPanel();

            const companion = screen.getByTestId('tome-companion');
            expect(companion).toHaveAttribute('data-mood', 'curious');
            expect(screen.getByTestId('tome-companion-svg')).toHaveAttribute('width', '44');
            expect(screen.getByRole('status')).toHaveTextContent('Check the subject and the time word first!');
            expect(screen.getByTestId('tome-companion-gremlin')).toHaveTextContent('Clock-Thief Gremlin');

            rerender(
                <BattleQuestionPanel
                    currentQuestion={{ ...bossQuestion, isBoss: false, bossStage: undefined, bossTotalStages: undefined, difficulty: 'medium', supportLevel: 1 }}
                    t={translations.en}
                    language="en"
                    ttsEnabled={false}
                    showHint={false}
                    showResult
                    selectedOption={1}
                    isCorrect
                    resultMessage="Went is the past tense."
                    currentMonsterHp={0}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={jest.fn()}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={jest.fn()}
                    onTypingAnswer={jest.fn()}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                />
            );

            // The drawer stays the single polite status region so assistive tech hears one update.
            expect(screen.queryByTestId('tome-companion')).not.toBeInTheDocument();
            expect(screen.getAllByRole('status')).toHaveLength(1);
        });

        test('success drawer: emerald framing, specific strategy praise, and a 48px Continue button that still reads Next Level', () => {
            renderPanel({ showResult: true, selectedOption: 1, isCorrect: true, resultMessage: 'Went is the past tense.' });

            const drawer = screen.getByRole('status');
            expect(drawer.className).toContain('border-emerald-500/40');
            expect(drawer.className).not.toContain('destructive');
            expect(drawer).toHaveTextContent('Correct');
            const line = screen.getByTestId('companion-line');
            expect(line).toHaveAttribute('data-mood', 'celebrating');
            expect(line).toHaveTextContent('Lumi · Celebrating');
            expect(line).toHaveTextContent('Nice catch! You used the past-time word to lock the Clock-Thief out.');

            const next = screen.getByRole('button', { name: /Next Level/i });
            expect(next.className).toContain('min-h-[48px]');
            expect(screen.getByTestId('feedback-continue-caption')).toHaveTextContent('Continue');
        });

        test('repair drawer: warm amber framing with a wrench, Lumi encouragement naming the Gremlin, and a fix-next caption', () => {
            renderPanel({ showResult: true, selectedOption: 0, isCorrect: false, resultMessage: 'Yesterday signals the past.' });

            const drawer = screen.getByRole('status');
            expect(drawer.className).toContain('border-amber-500/40');
            expect(drawer.className).not.toContain('destructive');
            expect(drawer).toHaveTextContent("Let's repair this page");
            expect(drawer).not.toHaveTextContent('Needs repair');
            expect(drawer.querySelector('.lucide-wrench')).not.toBeNull();
            const line = screen.getByTestId('companion-line');
            expect(line).toHaveAttribute('data-mood', 'encouraging');
            expect(line).toHaveTextContent('That Clock-Thief Gremlin is sneaky! Hunt for the past-time word');
            expect(screen.getByText('Your answer:')).toBeInTheDocument();
            expect(screen.getByTestId('feedback-continue-caption')).toHaveTextContent("Got it, let's fix the next one");
        });

        test('keeps every existing feedback cue intact inside the upgraded drawer', () => {
            renderPanel({
                showResult: true,
                selectedOption: 0,
                isCorrect: false,
                resultMessage: 'Yesterday signals the past.',
                selfConfidence: 'high',
                progressReward: { kind: 'repair-success', xp: 5, gold: 2, counted: true },
                scaffoldDecision: {
                    transition: 'repair',
                    reason: 'transfer-repair',
                    nextSupportLevel: 2,
                    nextAttemptKind: 'practice',
                    evidence: {
                        recentAttempts: 3,
                        recentCorrect: 2,
                        recentHintUses: 0,
                        consecutiveWrong: 1,
                        consecutiveNoHintSuccessesAtLevel: 0,
                        transferAttempts: 1,
                        transferCorrect: 0
                    }
                }
            });

            const drawer = screen.getByRole('status');
            expect(drawer).toHaveTextContent('Correct answer:');
            expect(drawer).toHaveTextContent('Why');
            expect(drawer).toHaveTextContent('Reusable strategy');
            expect(drawer).toHaveTextContent('You felt very sure');
            expect(drawer).toHaveTextContent('Mistake repaired');
            expect(screen.getByRole('button', { name: /Analyze/i })).toBeInTheDocument();
        });

        test('renders Chinese drawer copy and a zh Gremlin name', () => {
            renderPanel({
                t: translations.zh as unknown as (typeof translations)['en'],
                language: 'zh',
                showResult: true,
                selectedOption: 0,
                isCorrect: false,
                resultMessage: 'Yesterday 提示过去时。'
            });
            expect(screen.getByRole('status')).toHaveTextContent('我们来修复这一页');
            expect(screen.getByTestId('companion-line')).toHaveTextContent('时光偷词怪真狡猾！');
            expect(screen.getByTestId('feedback-continue-caption')).toHaveTextContent('知道了，去修下一处');
        });

        test('Living Tome V6.2: a correct answer beside the storybook stage offers a phone-only 44px jump that scrolls the unveiled story into view', () => {
            const story = document.createElement('div');
            story.id = 'storybook-stage-unveiled-story';
            story.scrollIntoView = jest.fn();
            document.body.appendChild(story);
            try {
                const { unmount } = renderPanel({ hasStageCompanion: true, showResult: true, selectedOption: 1, isCorrect: true, resultMessage: 'Went is the past tense.' });

                const drawer = screen.getByRole('status');
                const jump = screen.getByTestId('feedback-jump-to-story');
                expect(drawer).toContainElement(jump);
                expect(jump.tagName).toBe('BUTTON');
                expect(jump).toHaveClass('lg:hidden', 'min-h-[44px]');
                expect(jump).toHaveTextContent('Read the lit story page');
                // The jump sits right under Lumi\'s praise, ahead of the answer recap, so reading the story is the first offer.
                expect(screen.getByTestId('companion-line').compareDocumentPosition(jump) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
                expect(jump.compareDocumentPosition(screen.getByText('Correct answer:')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

                fireEvent.click(jump);
                expect(story.scrollIntoView).toHaveBeenCalledTimes(1);
                expect(story.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
                unmount();

                // A miss never offers the jump.
                renderPanel({ hasStageCompanion: true, showResult: true, selectedOption: 0, isCorrect: false, resultMessage: 'Yesterday signals the past.' });
                expect(screen.getByRole('status')).toHaveTextContent("Let's repair this page");
                expect(screen.queryByTestId('feedback-jump-to-story')).not.toBeInTheDocument();
                cleanup();

                // The RPG scene has no story page beside it.
                renderPanel({ showResult: true, selectedOption: 1, isCorrect: true, resultMessage: 'Went is the past tense.' });
                expect(screen.queryByTestId('feedback-jump-to-story')).not.toBeInTheDocument();
                cleanup();

                // An explicit opt-out (a stage with no story to jump to) is honoured.
                renderPanel({ hasStageCompanion: true, hasUnveiledStory: false, showResult: true, selectedOption: 1, isCorrect: true, resultMessage: 'Went is the past tense.' });
                expect(screen.queryByTestId('feedback-jump-to-story')).not.toBeInTheDocument();
                cleanup();

                // Without a live target the jump is inert instead of throwing.
                story.remove();
                renderPanel({ hasStageCompanion: true, showResult: true, selectedOption: 1, isCorrect: true, resultMessage: 'Went is the past tense.' });
                expect(() => fireEvent.click(screen.getByTestId('feedback-jump-to-story'))).not.toThrow();
            } finally {
                story.remove();
            }
        });

        test('Living Tome V6.2: the story jump follows prefers-reduced-motion and speaks Chinese under a Chinese UI', () => {
            const story = document.createElement('div');
            story.id = 'storybook-stage-unveiled-story';
            story.scrollIntoView = jest.fn();
            document.body.appendChild(story);
            Object.defineProperty(window, 'matchMedia', {
                configurable: true,
                writable: true,
                value: jest.fn().mockReturnValue({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() })
            });
            try {
                renderPanel({
                    hasStageCompanion: true,
                    t: translations.zh as unknown as (typeof translations)['en'],
                    language: 'zh',
                    showResult: true,
                    selectedOption: 1,
                    isCorrect: true,
                    resultMessage: 'Yesterday 提示过去时。'
                });
                const jump = screen.getByTestId('feedback-jump-to-story');
                expect(jump).toHaveTextContent('查看刚点亮的故事页');
                fireEvent.click(jump);
                expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
                expect(story.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
            } finally {
                story.remove();
                delete (window as unknown as { matchMedia?: unknown }).matchMedia;
            }
        });
    });

    describe('diagnostic distractor coaching (P03)', () => {
        const distractorFeedback = {
            goed: { causeTag: 'distractor_trap', tip: 'Goed looks logical, but go is a shape-shifter and never takes -ed.', tipZh: 'goed 看起来很合理，但 go 是会变形的动词，从不加 -ed。' },
            go: { causeTag: 'tense_confusion', tip: 'Go is the base form; Yesterday asks for the past.', tipZh: 'go 是动词原形；Yesterday 要求过去式。' },
            goes: { tip: 'Goes is a present habit form; Yesterday points to a finished trip.' }
        };
        const coachedChoiceQuestion: Monster = {
            ...bossQuestion,
            id: 21,
            isBoss: false,
            bossStage: undefined,
            bossTotalStages: undefined,
            difficulty: 'medium',
            supportLevel: 1,
            question: 'Yesterday, Mia ___ (go) up the clock tower stairs. Choose the correct past-tense verb.',
            options: ['went', 'go', 'goes', 'goed'],
            correct_index: 0,
            correctAnswer: 'went',
            explanation: 'Yesterday signals the past. Go is a shape-shifting irregular verb.',
            skillTag: 'past_tense:irregular_went',
            distractorFeedback
        };
        const coachedSpotFixQuestion: Monster = {
            ...coachedChoiceQuestion,
            id: 22,
            questionMode: 'typing',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Yesterday', 'Mia', 'goed', 'up', 'the', 'clock', 'tower', 'stairs', '.'],
                bugIndex: 2,
                correctFix: 'went',
                fixOptions: ['went', 'goed', 'go', 'goes'],
                clueIndex: 0,
                gremlinId: 'clock-thief'
            }
        };

        const renderPanel = (overrides: Partial<Parameters<typeof BattleQuestionPanel>[0]> = {}) =>
            render(
                <BattleQuestionPanel
                    currentQuestion={coachedChoiceQuestion}
                    t={translations.en}
                    language="en"
                    ttsEnabled={false}
                    showHint={false}
                    showResult
                    selectedOption={null}
                    isCorrect={false}
                    resultMessage="Yesterday signals the past, so went is correct."
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={jest.fn()}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={jest.fn()}
                    onTypingAnswer={jest.fn()}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                    {...overrides}
                />
            );

        test('a wrong choice shows the option-specific coaching inside the amber repair drawer (EN)', () => {
            renderPanel({ selectedOption: 3 });

            const drawer = screen.getByRole('status');
            expect(drawer.className).toContain('border-amber-500/40');
            const coaching = screen.getByTestId('distractor-coaching');
            expect(drawer).toContainElement(coaching);
            expect(coaching).toHaveTextContent('Why that trap tempted you');
            expect(coaching).toHaveTextContent(distractorFeedback.goed.tip);
            expect(coaching).not.toHaveTextContent(distractorFeedback.goed.tipZh as string);
            expect(coaching).toHaveAttribute('data-cause-tag', 'distractor_trap');
            expect(screen.getByTestId('learner-wrong-answer')).toHaveTextContent('Your answer: goed');
            // The existing feedback cues all remain.
            expect(drawer).toHaveTextContent('Correct answer: went');
            expect(drawer).toHaveTextContent('Why');
            expect(drawer).toHaveTextContent('Reusable strategy');
        });

        test('the coaching heading and tip switch to Chinese, falling back to the English tip when no tipZh exists', () => {
            renderPanel({
                t: translations.zh as unknown as (typeof translations)['en'],
                language: 'zh',
                selectedOption: 3
            });
            const coaching = screen.getByTestId('distractor-coaching');
            expect(coaching).toHaveTextContent('为什么这个选项容易踩坑');
            expect(coaching).toHaveTextContent(distractorFeedback.goed.tipZh as string);
            expect(screen.getByTestId('learner-wrong-answer')).toHaveTextContent('你的答案: goed');

            cleanup();
            renderPanel({
                t: translations.zh as unknown as (typeof translations)['en'],
                language: 'zh',
                selectedOption: 2
            });
            // `goes` has no tipZh, so the English tip is shown rather than nothing.
            expect(screen.getByTestId('distractor-coaching')).toHaveTextContent(distractorFeedback.goes.tip);
        });

        test('a Spot & Fix wrong fix (selectedOption -1, wrongAnswerText) shows BOTH the learner answer and the overgeneralization coaching', () => {
            // The chosen fix arrives as the raw tapped/typed text.
            renderPanel({
                currentQuestion: coachedSpotFixQuestion,
                selectedOption: -1,
                wrongAnswerText: 'goed'
            });

            expect(screen.getByTestId('learner-wrong-answer')).toHaveTextContent('Your answer: goed');
            const coaching = screen.getByTestId('distractor-coaching');
            expect(coaching).toHaveTextContent('Why that trap tempted you');
            expect(coaching).toHaveTextContent(distractorFeedback.goed.tip);
            expect(coaching).toHaveAttribute('data-cause-tag', 'distractor_trap');
            expect(screen.getByTestId('spot-fixed-token')).toHaveTextContent('went');
        });

        test('a typed answer that is not a coached option still shows the learner answer but no coaching callout', () => {
            renderPanel({
                currentQuestion: { ...coachedChoiceQuestion, questionMode: 'typing', interactionPayload: undefined },
                selectedOption: -1,
                wrongAnswerText: '  GOING  '
            });

            // Shown exactly as typed (trimmed), but no coaching exists for it, so no callout.
            expect(screen.getByTestId('learner-wrong-answer')).toHaveTextContent('Your answer: GOING');
            expect(screen.queryByTestId('distractor-coaching')).not.toBeInTheDocument();
        });

        test('a correct answer never shows the coaching callout, even when wrongAnswerText is stale or the question is coached', () => {
            renderPanel({ selectedOption: 0, isCorrect: true, wrongAnswerText: 'goed' });

            expect(screen.queryByTestId('distractor-coaching')).not.toBeInTheDocument();
            expect(screen.queryByTestId('learner-wrong-answer')).not.toBeInTheDocument();
            expect(screen.getByRole('status').className).toContain('border-emerald-500/40');
        });

        test('an uncoached question keeps the drawer exactly as before (no callout)', () => {
            renderPanel({ currentQuestion: { ...coachedChoiceQuestion, distractorFeedback: undefined }, selectedOption: 3 });

            expect(screen.queryByTestId('distractor-coaching')).not.toBeInTheDocument();
            expect(screen.getByTestId('learner-wrong-answer')).toHaveTextContent('Your answer: goed');
            expect(screen.getByRole('status')).not.toHaveTextContent('Why that trap tempted you');
        });

        test('nothing is rendered before an answer is submitted', () => {
            renderPanel({ showResult: false, selectedOption: null });
            expect(screen.queryByTestId('distractor-coaching')).not.toBeInTheDocument();
            expect(screen.queryByText('Why that trap tempted you')).not.toBeInTheDocument();
        });
    });

    describe('Strategy Pouch integration (P06)', () => {
        // 'Yesterday I _____ to school.' · go / went / going / goes · past_tense_basic
        // The engine offers time-lens, eliminate-trap, and echo-read here.
        const strategyQuestion: Monster = {
            ...bossQuestion,
            isBoss: false,
            bossStage: undefined,
            bossTotalStages: undefined,
            difficulty: 'medium',
            supportLevel: 1,
            attemptKind: 'practice'
        };
        const spotFixQuestion: Monster = {
            ...strategyQuestion,
            id: 31,
            question: 'Yesterday, Mia visit the library.',
            options: ['visited', 'visits', 'visit', 'visiting'],
            correct_index: 0,
            correctAnswer: 'visited',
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

        const renderPanel = (
            overrides: Partial<Parameters<typeof BattleQuestionPanel>[0]> = {},
            { strategyHandlers = true }: { strategyHandlers?: boolean } = {}
        ) => {
            const onChoiceSelect = jest.fn();
            const onToggleHint = jest.fn();
            const onUseStrategy = jest.fn();
            const onSpeakSentence = jest.fn();
            const utils = render(
                <BattleQuestionPanel
                    currentQuestion={strategyQuestion}
                    t={translations.en}
                    language="en"
                    ttsEnabled={false}
                    showHint={false}
                    showResult={false}
                    selectedOption={null}
                    isCorrect={false}
                    resultMessage=""
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    onToggleHint={onToggleHint}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={onChoiceSelect}
                    onTypingAnswer={jest.fn()}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                    onUseStrategy={strategyHandlers ? onUseStrategy : undefined}
                    onSpeakSentence={strategyHandlers ? onSpeakSentence : undefined}
                    {...overrides}
                />
            );
            return { ...utils, onChoiceSelect, onToggleHint, onUseStrategy, onSpeakSentence };
        };

        test('renders the Strategy Pouch below the answer area only before answering and only when a strategy handler is supplied', () => {
            const plain = renderPanel({}, { strategyHandlers: false });
            expect(screen.queryByTestId('strategy-pouch')).not.toBeInTheDocument();
            plain.unmount();

            renderPanel();
            const pouch = screen.getByTestId('strategy-pouch');
            expect(pouch).toHaveTextContent('Strategy Pouch');
            expect(screen.getByTestId('strategy-pouch-toggle')).toHaveAttribute('aria-expanded', 'false');
            fireEvent.click(screen.getByTestId('strategy-pouch-toggle'));
            expect(screen.getByTestId('strategy-btn-time-lens')).toBeInTheDocument();
            // Reading-first order: stem and answer choices lead so the learner engages with the
            // English task before scanning optional strategy tools tucked quietly underneath.
            expect(screen.getByTestId('battle-question-stem').compareDocumentPosition(pouch) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            const firstChoice = screen.getByRole('button', { name: 'go' });
            expect(firstChoice.compareDocumentPosition(pouch) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

            cleanup();
            renderPanel({ showResult: true, isCorrect: true, selectedOption: 1, resultMessage: 'Went is the past tense.' });
            expect(screen.queryByTestId('strategy-pouch')).not.toBeInTheDocument();
        });

        test('forwards a tool click to onUseStrategy, an echo-read candidate to onSpeakSentence, and keeps the standard hint button independent', () => {
            const first = renderPanel();
            fireEvent.click(screen.getByTestId('strategy-pouch-toggle'));
            fireEvent.click(screen.getByTestId('strategy-btn-time-lens'));
            expect(first.onUseStrategy).toHaveBeenCalledTimes(1);
            expect(first.onUseStrategy).toHaveBeenCalledWith('time-lens');

            cleanup();
            const echoRead = applyLinguisticStrategy('echo-read', strategyQuestion, 'en') as LinguisticStrategyResult;
            const second = renderPanel({ strategyResult: echoRead, strategyUsed: 'echo-read' });
            fireEvent.click(screen.getByTestId('echo-read-candidate-1'));
            expect(second.onSpeakSentence).toHaveBeenCalledWith('Yesterday I went to school.');

            // Strategies never lock out the hint: the header hint button is still there and still works.
            fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
            expect(second.onToggleHint).toHaveBeenCalledTimes(1);
        });

        test('strikes through, disables, and labels eliminated choices (case-insensitive), never colour alone', () => {
            const { onChoiceSelect } = renderPanel({ eliminatedOptions: ['GOES'] });

            const eliminated = screen.getByRole('button', { name: /goes/i });
            expect(eliminated).toHaveAttribute('data-eliminated', 'true');
            expect(eliminated).toBeDisabled();
            // The strike-through sits on the option text itself; the label next to it stays readable.
            const struckText = eliminated.querySelector('.line-through');
            expect(struckText).not.toBeNull();
            expect(struckText).toHaveTextContent('goes');
            expect(eliminated).toHaveTextContent('Eliminated');
            fireEvent.click(eliminated);
            expect(onChoiceSelect).not.toHaveBeenCalled();

            for (const option of ['go', 'went', 'going']) {
                const button = screen.getByRole('button', { name: option });
                expect(button).not.toHaveAttribute('data-eliminated');
                expect(button).not.toBeDisabled();
                expect(button).not.toHaveTextContent('Eliminated');
                expect(button.querySelector('.line-through')).toBeNull();
            }
            fireEvent.click(screen.getByRole('button', { name: 'went' }));
            expect(onChoiceSelect).toHaveBeenCalledWith(1);
        });

        test('labels eliminated fix options inside Spot & Fix and leaves the correct fix selectable', () => {
            const onTypingAnswer = jest.fn();
            renderPanel({ currentQuestion: spotFixQuestion, eliminatedOptions: ['visits'], onTypingAnswer });

            fireEvent.click(screen.getByTestId('spot-token-2'));
            const eliminated = screen.getByTestId('spot-option-visits');
            expect(eliminated).toHaveAttribute('data-eliminated', 'true');
            expect(eliminated).toBeDisabled();
            expect(eliminated).toHaveTextContent('Eliminated');
            fireEvent.click(eliminated);
            expect(onTypingAnswer).not.toHaveBeenCalled();

            fireEvent.click(screen.getByTestId('spot-option-visited'));
            expect(onTypingAnswer).toHaveBeenCalledWith(true, 'visited');
        });

        test('independent strategy praise: a warm solo-win note only when tools were offered, the answer was right, and no tool or hint was opened', () => {
            const solo = renderPanel({ showResult: true, isCorrect: true, selectedOption: 1, resultMessage: 'Went is the past tense.' });
            const drawer = screen.getByRole('status');
            const praise = screen.getByTestId('independent-strategy-praise');
            expect(drawer).toContainElement(praise);
            expect(praise).toHaveTextContent('Solo strategy win! You solved this without opening the Strategy Pouch.');
            solo.unmount();

            // A tool was opened: the evidence is supported, so no solo praise.
            cleanup();
            renderPanel({ showResult: true, isCorrect: true, selectedOption: 1, strategyUsed: 'time-lens', resultMessage: 'Went is the past tense.' });
            expect(screen.queryByTestId('independent-strategy-praise')).not.toBeInTheDocument();
            // The drawer itself is unchanged: every existing feedback cue is still there.
            expect(screen.getByRole('status')).toHaveTextContent('Correct answer:');
            expect(screen.getByRole('status')).toHaveTextContent('Reusable strategy');

            // The hint was opened: still a guided answer.
            cleanup();
            renderPanel({ showResult: true, isCorrect: true, selectedOption: 1, showHint: true, resultMessage: 'Went is the past tense.' });
            expect(screen.queryByTestId('independent-strategy-praise')).not.toBeInTheDocument();

            // A miss never earns the praise, even without tools.
            cleanup();
            renderPanel({ showResult: true, isCorrect: false, selectedOption: 0, resultMessage: 'Yesterday signals the past.' });
            expect(screen.queryByTestId('independent-strategy-praise')).not.toBeInTheDocument();

            // An item that offered no tools (sentence-build) has no pouch to skip, so no praise either.
            cleanup();
            renderPanel({
                showResult: true,
                isCorrect: true,
                selectedOption: 0,
                resultMessage: 'Correct.',
                currentQuestion: {
                    ...strategyQuestion,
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
                }
            });
            expect(screen.queryByTestId('independent-strategy-praise')).not.toBeInTheDocument();
        });

        test('withholds the solo-win praise on an immediate repair, because the drawer just printed that answer', () => {
            // A Twin Verification Check (P04) is a genuinely new sentence: solving it with the pouch
            // shut is still a solo win, so the praise must keep appearing there.
            renderPanel({
                showResult: true,
                isCorrect: true,
                selectedOption: 1,
                resultMessage: 'Went is the past tense.',
                currentQuestion: { ...strategyQuestion, isTwinRepairCheck: true }
            });
            expect(screen.getByTestId('independent-strategy-praise')).toBeInTheDocument();

            // The immediate repair re-asks the very item whose correct answer the learner was just
            // shown, and the store records the round as `supported`: no solo-win claim may be shown.
            cleanup();
            renderPanel({
                showResult: true,
                isCorrect: true,
                selectedOption: 1,
                resultMessage: 'Went is the past tense.',
                currentQuestion: { ...strategyQuestion, isImmediateRepair: true }
            });
            expect(screen.queryByTestId('independent-strategy-praise')).not.toBeInTheDocument();
            // Everything else a learner needs after a repair is unchanged.
            const repairDrawer = screen.getByRole('status');
            expect(repairDrawer).toHaveTextContent('Correct answer:');
            expect(repairDrawer).toHaveTextContent('Reusable strategy');
        });

        test('renders the independent strategy praise in Chinese for zh learners', () => {
            renderPanel({
                t: translations.zh as unknown as (typeof translations)['en'],
                language: 'zh',
                showResult: true,
                isCorrect: true,
                selectedOption: 1,
                resultMessage: 'Yesterday 提示过去时。'
            });
            expect(screen.getByTestId('independent-strategy-praise')).toHaveTextContent('独立策略通关！你没打开策略袋就自己拿下了这一题！');
        });

        test('keeps the English task ahead of the Strategy Pouch and omits duplicate pre-answer companion when StorybookStage hosts Lumi', () => {
            renderPanel({ hasStageCompanion: true });

            const stem = screen.getByTestId('battle-question-stem');
            const firstOption = screen.getByRole('button', { name: 'go' });
            const pouch = screen.getByTestId('strategy-pouch');

            expect(stem.compareDocumentPosition(firstOption) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            expect(firstOption.compareDocumentPosition(pouch) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            expect(screen.queryByTestId('tome-companion')).not.toBeInTheDocument();
        });

        test('Bridge Track English-first coaching shows the English tip first for zh learners with a 44px Chinese peek toggle that resets on the next question', () => {
            const bridgeQuestion: Monster = {
                ...strategyQuestion,
                id: 901,
                distractorFeedback: {
                    go: {
                        causeTag: 'tense_confusion',
                        tip: 'Go is the base form. Yesterday points to the past.',
                        tipZh: 'go 是动词原形，Yesterday 指向过去。'
                    }
                }
            };
            const { rerender } = renderPanel({
                currentQuestion: bridgeQuestion,
                t: translations.zh as unknown as (typeof translations)['en'],
                language: 'zh',
                showResult: true,
                isCorrect: false,
                selectedOption: 0,
                resultMessage: 'Yesterday 提示过去时。',
                englishFirstCoaching: true
            });

            const coaching = screen.getByTestId('distractor-coaching');
            expect(coaching).toHaveTextContent('Go is the base form. Yesterday points to the past.');
            expect(coaching).toHaveTextContent('衔接轨 · 英文优先');
            expect(screen.queryByTestId('distractor-coaching-zh')).not.toBeInTheDocument();

            const peekBtn = screen.getByTestId('distractor-zh-peek');
            expect(peekBtn).toHaveAttribute('aria-expanded', 'false');
            expect(peekBtn.className).toContain('min-h-[44px]');
            fireEvent.click(peekBtn);
            expect(peekBtn).toHaveAttribute('aria-expanded', 'true');
            expect(screen.getByTestId('distractor-coaching-zh')).toHaveTextContent('go 是动词原形，Yesterday 指向过去。');

            // Moving to a new question resets the Chinese peek back to English-first.
            rerender(
                <BattleQuestionPanel
                    currentQuestion={{ ...bridgeQuestion, id: 902 }}
                    t={translations.zh as unknown as (typeof translations)['en']}
                    language="zh"
                    ttsEnabled={false}
                    showHint={false}
                    showResult
                    selectedOption={0}
                    isCorrect={false}
                    resultMessage="Yesterday 提示过去时。"
                    currentMonsterHp={1}
                    bossShieldProgress={0}
                    bossComboThreshold={2}
                    clarityEffect={null}
                    selfConfidence={undefined}
                    progressReward={null}
                    englishFirstCoaching
                    onToggleHint={jest.fn()}
                    onConfidenceChange={jest.fn()}
                    onChoiceSelect={jest.fn()}
                    onTypingAnswer={jest.fn()}
                    onFillBlankAnswer={jest.fn()}
                    onVoiceAnswer={jest.fn()}
                    onSpeakQuestion={jest.fn()}
                    onSpeakExplanation={jest.fn()}
                    onOpenMentor={jest.fn()}
                    onNext={jest.fn()}
                />
            );
            expect(screen.getByTestId('distractor-zh-peek')).toHaveAttribute('aria-expanded', 'false');
            expect(screen.queryByTestId('distractor-coaching-zh')).not.toBeInTheDocument();
        });
    });
});
