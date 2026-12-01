import { fireEvent, render, screen } from '@testing-library/react';
import { BattleQuestionPanel } from './BattleQuestionPanel';
import { translations } from '@/lib/translations';
import type { Monster } from '@/store/gameStore';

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
});
