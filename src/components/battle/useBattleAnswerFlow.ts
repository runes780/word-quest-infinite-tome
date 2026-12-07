'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LearningEventSelfConfidence, SkillMasteryRecord } from '@/db/db';
import type { AnswerQuestionMeta, GameState, Monster } from '@/store/gameStore';
import type { Language } from '@/store/settingsStore';
import {
    applyLinguisticStrategy,
    type LinguisticStrategyId,
    type LinguisticStrategyResult
} from '@/lib/data/linguisticStrategies';
import {
    formatBattleResultExplanation,
    resolveVoiceAnswerIndex,
    shouldAutoOpenMentor
} from './battleInterfaceLogic';

type AnswerResult = ReturnType<GameState['answerQuestion']>;

interface BattleAnswerFlowOptions {
    currentQuestion?: Monster;
    language: Language;
    health: number;
    masteryBySkill: Record<string, SkillMasteryRecord>;
    reviewRiskBySkill: Record<string, number>;
    recentMistakeBySkill: Record<string, number>;
    answerQuestion: GameState['answerQuestion'];
    recordHintUsed: GameState['recordHintUsed'];
    onAnswerRecorded: () => void;
    markWrongFeedback: () => void;
    triggerCorrectFeedback: (result: AnswerResult) => void;
}

/** Stable identity of the question on screen, so strategy state resets when the item changes. */
function questionKey(question?: Monster): string {
    return question ? `${question.id}\u0001${question.question}` : '';
}

export function useBattleAnswerFlow({
    currentQuestion,
    language,
    health,
    masteryBySkill,
    reviewRiskBySkill,
    recentMistakeBySkill,
    answerQuestion,
    recordHintUsed,
    onAnswerRecorded,
    markWrongFeedback,
    triggerCorrectFeedback
}: BattleAnswerFlowOptions) {
    const [selectedOption, setSelectedOption] = useState<number | null>(null);
    const [showResult, setShowResult] = useState(false);
    const [resultMessage, setResultMessage] = useState('');
    const [isCorrect, setIsCorrect] = useState(false);
    const [showMentor, setShowMentor] = useState(false);
    const [wrongAnswerText, setWrongAnswerText] = useState('');
    const [showHint, setShowHint] = useState(false);
    const [selfConfidence, setSelfConfidence] = useState<LearningEventSelfConfidence | undefined>();
    const [progressReward, setProgressReward] = useState<AnswerResult['progressReward']>(null);
    const [scaffoldDecision, setScaffoldDecision] = useState<AnswerResult['scaffoldDecision'] | null>(null);
    // Strategy Pouch (P06). `activeStrategy` is the first tool opened on this question and
    // stays set for the whole question; `strategyResult` is the latest tool's payload.
    const [activeStrategy, setActiveStrategy] = useState<LinguisticStrategyId | null>(null);
    const [strategyResult, setStrategyResult] = useState<LinguisticStrategyResult | null>(null);
    const [eliminatedOptions, setEliminatedOptions] = useState<string[]>([]);
    const consecutiveWrong = useRef(0);
    const mentorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Reset when the host advances to another item (previous-props pattern, no effect, no
    // stale flash). `resetAnswerState` remains the primary reset on "Next".
    const currentKey = questionKey(currentQuestion);
    const [seenQuestionKey, setSeenQuestionKey] = useState(currentKey);
    if (seenQuestionKey !== currentKey) {
        setSeenQuestionKey(currentKey);
        setActiveStrategy(null);
        setStrategyResult(null);
        setEliminatedOptions([]);
    }

    useEffect(() => () => {
        if (mentorTimer.current) clearTimeout(mentorTimer.current);
    }, []);

    const markWrongAndMaybeMentor = useCallback((wrongText: string) => {
        setWrongAnswerText(wrongText);
        markWrongFeedback();
        consecutiveWrong.current += 1;

        if (!currentQuestion) return;
        const skillTag = currentQuestion.skillTag;
        const shouldOpen = shouldAutoOpenMentor({
            nextWrongCount: consecutiveWrong.current,
            health,
            difficulty: currentQuestion.difficulty,
            masteryState: masteryBySkill[skillTag]?.state,
            reviewRisk: reviewRiskBySkill[skillTag] || 0,
            repeatedMistakes: recentMistakeBySkill[skillTag] || 0
        });

        if (shouldOpen) {
            if (mentorTimer.current) clearTimeout(mentorTimer.current);
            mentorTimer.current = setTimeout(() => {
                setShowMentor(true);
                mentorTimer.current = null;
            }, 1500);
        }
    }, [
        currentQuestion,
        health,
        markWrongFeedback,
        masteryBySkill,
        recentMistakeBySkill,
        reviewRiskBySkill
    ]);

    const recordResult = useCallback((result: AnswerResult, correct: boolean, wrongText: string) => {
        setIsCorrect(correct);
        setShowResult(true);
        setResultMessage(formatBattleResultExplanation(result, language));
        setProgressReward(result.progressReward);
        setScaffoldDecision(result.scaffoldDecision);
        onAnswerRecorded();

        if (correct) {
            triggerCorrectFeedback(result);
            consecutiveWrong.current = 0;
        } else {
            markWrongAndMaybeMentor(wrongText);
        }
    }, [language, markWrongAndMaybeMentor, onAnswerRecorded, triggerCorrectFeedback]);

    /**
     * Evidence honesty: an opened hint OR any Strategy Pouch tool makes the attempt
     * `hintUsed`, and the tool id rides along on the local learning event.
     */
    const buildAnswerMeta = useCallback((): AnswerQuestionMeta | undefined => {
        if (!selfConfidence && !showHint && !activeStrategy) return undefined;
        return {
            ...(selfConfidence ? { selfConfidence } : {}),
            ...(showHint || activeStrategy ? { hintUsed: true } : {}),
            ...(activeStrategy ? { strategyUsed: activeStrategy } : {})
        };
    }, [activeStrategy, selfConfidence, showHint]);

    const handleOptionClick = useCallback((index: number) => {
        if (!currentQuestion || showResult) return;

        setSelectedOption(index);
        const result = answerQuestion(index, buildAnswerMeta());
        recordResult(result, result.correct, currentQuestion.options[index] || '');
    }, [answerQuestion, buildAnswerMeta, currentQuestion, recordResult, showResult]);

    const handleTextQuestionAnswer = useCallback((correct: boolean, input: string) => {
        if (!currentQuestion) return;

        const answerIndex = correct ? currentQuestion.correct_index : -1;
        setSelectedOption(answerIndex);
        const result = answerQuestion(answerIndex, { userResponse: input, ...buildAnswerMeta() });
        recordResult(result, correct, input);
    }, [answerQuestion, buildAnswerMeta, currentQuestion, recordResult]);

    const handleVoiceAnswer = useCallback((correct: boolean, spokenText: string) => {
        if (!currentQuestion) return;

        const answerIndex = resolveVoiceAnswerIndex({
            options: currentQuestion.options,
            correctIndex: currentQuestion.correct_index,
            correct,
            spokenText
        });
        setSelectedOption(answerIndex);
        const result = answerQuestion(answerIndex, { userResponse: spokenText, ...buildAnswerMeta() });
        recordResult(result, correct, spokenText);
    }, [answerQuestion, buildAnswerMeta, currentQuestion, recordResult]);

    const toggleHint = useCallback(() => {
        // One hint use per question: a Strategy Pouch tool already recorded it.
        if (!showHint && !activeStrategy) recordHintUsed();
        setShowHint((visible) => !visible);
    }, [activeStrategy, recordHintUsed, showHint]);

    /**
     * Opens one Strategy Pouch tool. The engine returns `null` when the tool cannot honestly
     * run here (no clues, too few options left, unknown id); nothing is recorded then.
     */
    const handleUseStrategy = useCallback((strategyId: LinguisticStrategyId) => {
        if (!currentQuestion || showResult) return;
        const result = applyLinguisticStrategy(strategyId, currentQuestion, language === 'zh' ? 'zh' : 'en', {
            alreadyEliminated: eliminatedOptions
        });
        if (!result) return;
        // The first tool counts once as hint use, exactly like opening the standard hint.
        if (!showHint && !activeStrategy) recordHintUsed();
        setActiveStrategy((previous) => previous ?? strategyId);
        setStrategyResult(result);
        if (result.strategyId === 'eliminate-trap') {
            setEliminatedOptions((previous) => previous.includes(result.eliminatedOption)
                ? previous
                : [...previous, result.eliminatedOption]);
        }
    }, [activeStrategy, currentQuestion, eliminatedOptions, language, recordHintUsed, showHint, showResult]);

    const resetAnswerState = useCallback(() => {
        setSelectedOption(null);
        setShowResult(false);
        setShowHint(false);
        setSelfConfidence(undefined);
        setProgressReward(null);
        setScaffoldDecision(null);
        setActiveStrategy(null);
        setStrategyResult(null);
        setEliminatedOptions([]);
    }, []);

    return {
        selectedOption,
        showResult,
        resultMessage,
        isCorrect,
        showMentor,
        setShowMentor,
        wrongAnswerText,
        showHint,
        selfConfidence,
        setSelfConfidence,
        progressReward,
        scaffoldDecision,
        strategyUsed: activeStrategy,
        eliminatedOptions,
        strategyResult,
        handleOptionClick,
        handleTextQuestionAnswer,
        handleVoiceAnswer,
        toggleHint,
        handleUseStrategy,
        resetAnswerState
    };
}
