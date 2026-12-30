'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, CheckCircle2, Languages, Shield, Sparkles, Sword, HelpCircle, Lightbulb, Layers, Target, Wrench, Award, ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TypingQuestion } from '@/components/TypingQuestion';
import { FillBlankQuestion } from '@/components/FillBlankQuestion';
import { VoiceInput } from '@/components/VoiceInput';
import { EvidenceHighlightQuestion } from '@/components/EvidenceHighlightQuestion';
import { SpotFixQuestion } from '@/components/SpotFixQuestion';
import { SentenceBuilderQuestion } from '@/components/SentenceBuilderQuestion';
import { ListenFirstQuestion } from '@/components/ListenFirstQuestion';
import { TomeCompanion, type TomeMood } from '@/components/TomeCompanion';
import { gremlinForObjective, gremlinName, gremlinStrategyTip, type GremlinProfile } from '@/lib/data/gremlins';
import {
    availableStrategiesForQuestion,
    type LinguisticStrategyId,
    type LinguisticStrategyResult
} from '@/lib/data/linguisticStrategies';
import type {
    EvidenceHighlightPayload,
    ListenFirstPayload,
    SentenceBuildPayload,
    SpotFixPayload
} from '@/lib/data/questionInteractions';
import { lookupBilingualDistractorFeedback, lookupDistractorFeedback } from '@/lib/data/distractorFeedback';
import type { Monster } from '@/store/gameStore';
import type { translations } from '@/lib/translations';
import { objectiveTitle, supportLevelLabel } from '@/lib/data/learningObjectives';
import type { LearningEventSelfConfidence } from '@/db/db';
import { calibrationSignalFor, shouldCollectSelfConfidence } from '@/lib/data/metacognitiveCalibration';
import type { LearningProgressReward, LearningProgressRewardKind } from '@/lib/data/learningProgressRewards';
import {
    scaffoldDecisionMessage,
    type AdaptiveScaffoldDecision
} from '@/lib/data/adaptiveScaffolding';
import { StrategyPouch } from './StrategyPouch';
import { isEliminatedOption } from './strategyElimination';
import { STORYBOOK_STAGE_UNVEILED_STORY_ID } from './StorybookStage';

interface BattleQuestionPanelProps {
    currentQuestion: Monster;
    t: (typeof translations)['en'];
    language: string;
    ttsEnabled: boolean;
    showHint: boolean;
    showResult: boolean;
    selectedOption: number | null;
    isCorrect: boolean;
    resultMessage: string;
    /** The learner's exact wrong text for typing / Spot & Fix / voice answers (where `selectedOption` is -1). */
    wrongAnswerText?: string;
    currentMonsterHp: number;
    bossShieldProgress: number;
    bossComboThreshold: number;
    clarityEffect: { questionId: number; hiddenOptions: number[] } | null;
    selfConfidence?: LearningEventSelfConfidence;
    progressReward: LearningProgressReward | null;
    scaffoldDecision?: AdaptiveScaffoldDecision | null;
    /**
     * Strategy Pouch (P06). All optional: the panel behaves exactly as before when `onUseStrategy`
     * is absent. `strategyUsed` is the first tool opened on this question, or `null` when the
     * pouch stayed closed.
     */
    strategyUsed?: LinguisticStrategyId | null;
    strategyResult?: LinguisticStrategyResult | null;
    /** Options crossed out by `eliminate-trap`; matching choices and fix options are struck through and disabled. */
    eliminatedOptions?: readonly string[];
    /** True when StorybookStage already hosts Lumi beside the question card, avoiding duplicate pre-answer chrome. */
    hasStageCompanion?: boolean;
    /**
     * True when the StorybookStage beside this panel unveils the solved story page, so a correct answer
     * offers a phone-only "jump to the lit story" control inside the drawer (on `lg` and up the stage is
     * already side-by-side, so the control stays hidden there). Defaults to `hasStageCompanion`: only the
     * storybook stage ever sits beside the panel. Pass `false` for a stage with no story page to jump to.
     */
    hasUnveiledStory?: boolean;
    /** Bridge Track (Ch 5–6): present English diagnostic coaching first with an optional Chinese peek toggle for zh learners. */
    englishFirstCoaching?: boolean;
    /** When provided (and no answer exists yet), the Strategy Pouch renders below the question area. */
    onUseStrategy?: (strategyId: LinguisticStrategyId) => void;
    /** Speaks one echo-read candidate; omit to show the candidates as plain text. */
    onSpeakSentence?: (text: string) => void;
    onToggleHint: () => void;
    onConfidenceChange: (confidence: LearningEventSelfConfidence) => void;
    onChoiceSelect: (index: number) => void;
    onTypingAnswer: (correct: boolean, input: string) => void;
    onFillBlankAnswer: (correct: boolean, input: string) => void;
    onVoiceAnswer: (correct: boolean, spokenText: string) => void;
    onSpeakQuestion: () => void;
    onSpeakExplanation: () => void;
    onOpenMentor: () => void;
    onNext: () => void;
}

export function BattleQuestionPanel({
    currentQuestion,
    t,
    language,
    ttsEnabled,
    showHint,
    showResult,
    selectedOption,
    isCorrect,
    resultMessage,
    wrongAnswerText,
    currentMonsterHp,
    bossShieldProgress,
    bossComboThreshold,
    clarityEffect,
    selfConfidence,
    progressReward,
    scaffoldDecision = null,
    strategyUsed = null,
    strategyResult = null,
    eliminatedOptions = [],
    hasStageCompanion = false,
    hasUnveiledStory = hasStageCompanion,
    englishFirstCoaching = false,
    onUseStrategy,
    onSpeakSentence,
    onToggleHint,
    onConfidenceChange,
    onChoiceSelect,
    onTypingAnswer,
    onFillBlankAnswer,
    onVoiceAnswer,
    onSpeakQuestion,
    onSpeakExplanation,
    onOpenMentor,
    onNext
}: BattleQuestionPanelProps) {
    const feedbackRef = useRef<HTMLDivElement | null>(null);
    const continueRef = useRef<HTMLButtonElement | null>(null);
    const uiLanguage = language === 'zh' ? 'zh' : 'en';
    const [showZhCoachingPeek, setShowZhCoachingPeek] = useState(false);
    const [seenQuestionId, setSeenQuestionId] = useState(currentQuestion.id);
    if (seenQuestionId !== currentQuestion.id) {
        setSeenQuestionId(currentQuestion.id);
        setShowZhCoachingPeek(false);
    }
    const bossGateLabel = currentQuestion.isBoss && currentQuestion.bossStage && currentQuestion.bossTotalStages
        ? (uiLanguage === 'zh'
            ? `首领关卡 ${currentQuestion.bossStage}/${currentQuestion.bossTotalStages}`
            : `Boss Gate ${currentQuestion.bossStage}/${currentQuestion.bossTotalStages}`)
        : null;
    const objectiveLabel = objectiveTitle(currentQuestion.learningObjectiveId, uiLanguage);
    const supportLabel = typeof currentQuestion.supportLevel === 'number'
        ? supportLevelLabel(currentQuestion.supportLevel, uiLanguage)
        : null;
    const transferLabel = currentQuestion.attemptKind === 'transfer'
        ? (uiLanguage === 'zh' ? '迁移检查' : 'Transfer Check')
        : null;
    const repairLabel = currentQuestion.isImmediateRepair
        ? (uiLanguage === 'zh' ? '补救反击' : 'Counter-Attack')
        : null;
    // Twin Verification Check (P04): a quiet, encouraging marker for the delayed sibling
    // that re-checks the rule in a new sentence. It is ordinary practice, never a probe label.
    const twinRepairLabel = currentQuestion.isTwinRepairCheck
        ? t.battle.twinRepairBadge
        : null;
    const collectSelfConfidence = shouldCollectSelfConfidence(
        currentQuestion.attemptKind,
        currentQuestion.questionMode || 'choice'
    );
    const calibrationSignal = showResult
        ? calibrationSignalFor(selfConfidence, isCorrect)
        : null;
    const confidenceOptions: Array<{ value: LearningEventSelfConfidence; label: string }> = [
        { value: 'low', label: t.battle.confidenceLow },
        { value: 'medium', label: t.battle.confidenceMedium },
        { value: 'high', label: t.battle.confidenceHigh }
    ];
    const progressRewardLabels: Record<LearningProgressRewardKind, string> = {
        'supported-practice': t.battle.rewardSupportedPractice,
        'independent-success': t.battle.rewardIndependentSuccess,
        'repair-success': t.battle.rewardRepairSuccess,
        'delayed-recall': t.battle.rewardDelayedRecall,
        'transfer-success': t.battle.rewardTransferSuccess
    };
    const correctAnswer = currentQuestion.options[currentQuestion.correct_index] || currentQuestion.correctAnswer;
    const selectedAnswer = selectedOption === null ? undefined : currentQuestion.options[selectedOption];
    const strategyText = feedbackStrategyForObjective(currentQuestion.learningObjectiveId, uiLanguage);
    // Diagnostic distractor coaching (P03): only for a wrong answer, and only when the
    // pack authored feedback for *that* option. `wrongAnswerText` covers typing, Spot & Fix,
    // Sentence Builder, and voice misses, where no option index was selected.
    const learnerWrongAnswer = !isCorrect ? (selectedAnswer || wrongAnswerText || undefined) : undefined;
    const distractorCoaching = learnerWrongAnswer
        ? lookupDistractorFeedback(currentQuestion.distractorFeedback, learnerWrongAnswer, uiLanguage)
        : null;
    const bilingualCoaching = learnerWrongAnswer
        ? lookupBilingualDistractorFeedback(currentQuestion.distractorFeedback, learnerWrongAnswer)
        : null;
    const bridgeEnglishFirstPeek = Boolean(
        uiLanguage === 'zh'
        && englishFirstCoaching
        && bilingualCoaching?.tipZh
    );
    // Independent strategy praise (P06): a warm, honest note ONLY when tools were on the table,
    // the answer was right, and neither a tool nor the hint was opened. Any guided clue
    // (tool or hint) keeps the evidence `supported` and stays silent here. An immediate repair
    // stays silent too (P09): the drawer printed its correct answer a moment ago and the store
    // records the round as `supported`, so the pouch must not call it a solo win.
    const independentStrategyWin = showResult
        && isCorrect
        && !strategyUsed
        && !showHint
        && !currentQuestion.isImmediateRepair
        && availableStrategiesForQuestion(currentQuestion).length > 0;

    // Lumi + Gremlin integration (T07): a curious nudge before answering, and
    // specific strategy praise / warm repair encouragement in the feedback drawer.
    const companionCopy = t.battle.companion;
    const gremlin: GremlinProfile | undefined = gremlinForObjective(currentQuestion.learningObjectiveId);
    const nudge = companionCopy.nudges[currentQuestion.type] ?? companionCopy.nudges.default;
    const companionMood: TomeMood = showResult ? (isCorrect ? 'celebrating' : 'encouraging') : 'curious';
    const praiseByObjective: Record<string, string> = companionCopy.praise;
    const companionLine = isCorrect
        ? praiseByObjective[currentQuestion.learningObjectiveId ?? ''] ?? companionCopy.praiseFallback
        : gremlin
            ? `${companionCopy.repairPrefix.replace('{gremlin}', gremlinName(gremlin, uiLanguage))} ${gremlinStrategyTip(gremlin, uiLanguage)}`
            : companionCopy.repairFallback;
    const continueCaption = isCorrect ? companionCopy.drawer.continueCaption : companionCopy.drawer.fixNextCaption;

    useEffect(() => {
        if (!showResult) return;
        if (typeof feedbackRef.current?.scrollIntoView === 'function') {
            feedbackRef.current.scrollIntoView({ behavior: 'auto', block: 'nearest' });
        }
        // On compact phones where the green drawer holds Lumi, the story-jump link, and reward/praise cues,
        // ensure the primary Continue CTA stays inside the viewport without requiring a manual scroll.
        if (typeof continueRef.current?.scrollIntoView === 'function') {
            continueRef.current.scrollIntoView({ behavior: 'auto', block: 'nearest' });
        }
    }, [currentQuestion.id, showResult]);

    // Living Tome V6.2 phone ergonomics: on a 390px phone the stage sits above the question card, so the
    // drawer's own scroll leaves the freshly unveiled story page off the top of the screen. A correct
    // answer on a chapter page offers one calm jump up to it. The OS "reduce motion" preference is read at
    // the moment of the tap (an absent `matchMedia` simply means no preference was recorded).
    const offerStoryJump = isCorrect && hasUnveiledStory;
    const jumpToStory = () => {
        const storyPage = document.getElementById(STORYBOOK_STAGE_UNVEILED_STORY_ID);
        if (!storyPage || typeof storyPage.scrollIntoView !== 'function') return;
        const reduceMotion = typeof window !== 'undefined'
            && typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        storyPage.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    };

    // Structured interaction (T03): passage clue discovery wraps the standard
    // choice grid, which only appears once the learner finds or reveals a clue.
    const evidencePayload: EvidenceHighlightPayload | null = currentQuestion.interactionPayload?.kind === 'evidence-highlight' &&
        (!currentQuestion.questionMode || currentQuestion.questionMode === 'choice')
        ? currentQuestion.interactionPayload
        : null;
    // Spot & Fix (T04) is a complete two-step productive flow; it replaces the
    // standard input for any question mode and reports through onTypingAnswer.
    const spotFixPayload: SpotFixPayload | null = currentQuestion.interactionPayload?.kind === 'spot-fix' && !evidencePayload
        ? currentQuestion.interactionPayload
        : null;
    const sentenceBuildPayload: SentenceBuildPayload | null = currentQuestion.interactionPayload?.kind === 'sentence-build' && !evidencePayload && !spotFixPayload
        ? currentQuestion.interactionPayload
        : null;
    // Listen-first (T05) keeps the standard input underneath, so it needs one to exist.
    const listenFirstPayload: ListenFirstPayload | null = currentQuestion.interactionPayload?.kind === 'listen-first'
        ? currentQuestion.interactionPayload
        : null;

    const isChoiceMode = !currentQuestion.questionMode || currentQuestion.questionMode === 'choice';
    const choiceGrid = isChoiceMode ? (
        <div className="grid grid-cols-1 gap-3">
            {currentQuestion.options.map((option, index) => {
                const clarityDisabled = !!(clarityEffect && clarityEffect.questionId === currentQuestion.id && clarityEffect.hiddenOptions.includes(index));
                // Crossed out by the Strategy Pouch's `eliminate-trap`: disabled, struck through, and
                // labelled in words (never colour alone).
                const eliminated = isEliminatedOption(option, eliminatedOptions);
                return (
                    <motion.button
                        key={index}
                        initial={{ x: 20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        transition={{ delay: index * 0.1 }}
                        onClick={() => onChoiceSelect(index)}
                        disabled={showResult || clarityDisabled || eliminated}
                        data-eliminated={eliminated ? 'true' : undefined}
                        // R08: lets a keyboard wrapper (Listen-First) press the real option by index, so
                        // hidden and eliminated answers stay unselectable for keys exactly as for a tap.
                        data-answer-option="true"
                        data-answer-index={index}
                        data-reading-comfort="text"
                        className={cn(
                            "w-full p-4 rounded-xl border-2 text-left font-medium transition-all relative overflow-hidden group hover:shadow-md hover:scale-[1.02]",
                            clarityDisabled && "opacity-40 pointer-events-none grayscale",
                            selectedOption === index
                                ? isCorrect
                                    ? "border-green-500 bg-green-500/10 text-green-500 shadow-[0_0_15px_rgba(34,197,94,0.3)]"
                                    : "border-destructive bg-destructive/10 text-destructive shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                                : eliminated
                                    ? "border-border bg-secondary/70 hover:border-border hover:bg-secondary/70 hover:shadow-none hover:scale-100 cursor-not-allowed"
                                    : "border-border bg-card hover:border-primary hover:bg-primary/5"
                        )}
                    >
                        <div className="flex items-center justify-between gap-2 relative z-10">
                            <span className={cn('text-lg', eliminated && 'text-foreground line-through decoration-2 decoration-foreground')}>{option}</span>
                            <span className="flex shrink-0 items-center gap-2">
                                {eliminated && (
                                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-secondary-foreground">
                                        {t.battle.strategyPouch.eliminatedLabel}
                                    </span>
                                )}
                                {selectedOption === index && (
                                    isCorrect ? <Sword className="w-5 h-5 animate-bounce" /> : <Shield className="w-5 h-5 animate-pulse" />
                                )}
                            </span>
                        </div>
                    </motion.button>
                );
            })}
        </div>
    ) : null;

    // Whatever the item's mode would normally render, kept single-sourced so the
    // listen-first wrapper can present it underneath the audio controls.
    const standardInput = choiceGrid
        ? choiceGrid
        : currentQuestion.questionMode === 'typing'
            ? (
                <TypingQuestion
                    question={currentQuestion}
                    onAnswer={onTypingAnswer}
                    disabled={showResult}
                />
            )
            : currentQuestion.questionMode === 'fill-blank'
                ? (
                    <FillBlankQuestion
                        question={currentQuestion}
                        onAnswer={onFillBlankAnswer}
                        disabled={showResult}
                    />
                )
                : null;

    return (
        <div className="flex flex-col justify-center space-y-6">
            <motion.div
                key={currentQuestion.id}
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                className="bg-card/75 backdrop-blur-sm border-2 border-primary/15 rounded-3xl p-5 md:p-7 shadow-soft"
            >
                <div className="flex flex-wrap items-center gap-2 mb-3">
                    {!hasStageCompanion && (
                        <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-bold uppercase tracking-wider">
                            {t.battle.missionObjective}
                        </span>
                    )}
                    {bossGateLabel && (
                        <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-amber-800 dark:text-amber-300">
                            {bossGateLabel}
                        </span>
                    )}
                    <span className="rounded-full border border-border/80 bg-secondary/60 px-2.5 py-0.5 text-xs font-semibold text-foreground">
                        {objectiveLabel}
                    </span>
                    {supportLabel && (
                        <span className="rounded-full border border-border/70 bg-background/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {supportLabel}
                        </span>
                    )}
                    {transferLabel && (
                        <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                            {transferLabel}
                        </span>
                    )}
                    {repairLabel && (
                        <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-amber-800 dark:text-amber-300">
                            {repairLabel}
                        </span>
                    )}
                    {twinRepairLabel && (
                        <span
                            className="rounded-full border border-teal-500/35 bg-teal-500/10 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-teal-800 dark:text-teal-300"
                            data-testid="twin-repair-badge"
                        >
                            {twinRepairLabel}
                        </span>
                    )}
                    <div className="ml-auto flex items-center gap-1.5">
                        {ttsEnabled && (
                            <button
                                onClick={onSpeakQuestion}
                                className="min-h-11 rounded-lg px-2 text-xs font-semibold text-primary underline hover:bg-primary/10 hover:text-primary/80"
                            >
                                {t.battle.readQuestion}
                            </button>
                        )}
                        {currentQuestion.hint && !showResult && (
                            <button
                                onClick={onToggleHint}
                                className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
                            >
                                <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                                {showHint ? t.battle.hideHint : t.battle.hint}
                            </button>
                        )}
                    </div>
                </div>

                {!showResult && !hasStageCompanion && (
                    <div className="mb-4">
                        <TomeCompanion
                            mood={companionMood}
                            message={nudge}
                            gremlin={gremlin}
                            t={t}
                            language={uiLanguage}
                            compact
                            hideLabel
                        />
                    </div>
                )}

                {/* Mechanic components render their own passage/tokens/tiles; the authored stem
                    stays available to assistive tech and is what the text-only SRS re-serve shows. */}
                <h3
                    className={cn(
                        'text-2xl md:text-3xl font-bold text-foreground mb-4 leading-tight',
                        currentQuestion.interactionPayload && 'sr-only'
                    )}
                    data-testid="battle-question-stem"
                    data-reading-comfort="heading"
                >
                    {currentQuestion.question}
                </h3>

                <AnimatePresence>
                    {showHint && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                        >
                            <div className="bg-amber-500/10 border-l-4 border-amber-500 pl-4 py-2 text-sm text-amber-800 dark:text-amber-300 italic mb-4">
                                &ldquo;{currentQuestion.hint}&rdquo;
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Primary English interaction comes FIRST (Sweller CLT): the learner engages
                    with the language directly before scanning optional metacognitive tools. */}
                {evidencePayload && choiceGrid ? (
                    <EvidenceHighlightQuestion
                        payload={evidencePayload}
                        t={t}
                        supportLevel={currentQuestion.supportLevel}
                        showResult={showResult}
                        showHint={showHint}
                        onRevealClue={onToggleHint}
                    >
                        {choiceGrid}
                    </EvidenceHighlightQuestion>
                ) : spotFixPayload ? (
                    <SpotFixQuestion
                        payload={spotFixPayload}
                        t={t}
                        language={uiLanguage}
                        supportLevel={currentQuestion.supportLevel}
                        showResult={showResult}
                        isCorrect={isCorrect}
                        eliminatedOptions={eliminatedOptions}
                        onAnswer={onTypingAnswer}
                        // P10 evidence honesty: showing the choices from free input is a clue, exactly like the
                        // header hint. One use per question: never toggles an open hint back off.
                        onRevealOptions={() => {
                            if (!showHint) onToggleHint();
                        }}
                    />
                ) : sentenceBuildPayload ? (
                    <SentenceBuilderQuestion
                        payload={sentenceBuildPayload}
                        t={t}
                        supportLevel={currentQuestion.supportLevel}
                        showResult={showResult}
                        isCorrect={isCorrect}
                        onAnswer={onTypingAnswer}
                    />
                ) : listenFirstPayload && standardInput ? (
                    <ListenFirstQuestion
                        payload={listenFirstPayload}
                        t={t}
                        language={language}
                        showHint={showHint}
                        showResult={showResult}
                        onRequestTextClue={onToggleHint}
                        choiceCount={isChoiceMode ? currentQuestion.options.length : undefined}
                    >
                        {standardInput}
                    </ListenFirstQuestion>
                ) : (
                    standardInput
                )}

                {collectSelfConfidence && !showResult && (
                    <fieldset className="mt-4 rounded-2xl border border-border/80 bg-secondary/35 p-3">
                        <legend className="px-1 text-xs font-black text-foreground">
                            {t.battle.confidencePrompt}
                        </legend>
                        <div className="mt-1 flex flex-wrap gap-2">
                            {confidenceOptions.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => onConfidenceChange(option.value)}
                                    aria-pressed={selfConfidence === option.value}
                                    className={cn(
                                        'min-h-11 flex-1 rounded-xl border px-3 py-2 text-sm font-bold sm:flex-none',
                                        selfConfidence === option.value
                                            ? 'border-primary bg-primary text-primary-foreground'
                                            : 'border-border bg-background/70 text-muted-foreground hover:border-primary hover:text-primary'
                                    )}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                            {t.battle.confidencePurpose}
                        </p>
                    </fieldset>
                )}

                {/* Strategy Pouch (P06): calm optional toolbox resting BELOW the task, only before answering. */}
                {!showResult && onUseStrategy && (
                    <StrategyPouch
                        question={currentQuestion}
                        language={uiLanguage}
                        t={t}
                        showResult={showResult}
                        strategyResult={strategyResult}
                        eliminatedOptions={eliminatedOptions}
                        onUseStrategy={onUseStrategy}
                        onSpeakSentence={onSpeakSentence}
                    />
                )}

                {clarityEffect && clarityEffect.questionId === currentQuestion.id && (
                    <p className="text-xs text-blue-400 mt-2">{t.battle.clarityActive}</p>
                )}

                {(!currentQuestion.questionMode || currentQuestion.questionMode === 'choice') && !showResult && (
                    <div className="mt-6 pt-6 border-t border-border/50">
                        <p className="text-xs text-muted-foreground text-center mb-4">
                            {language === 'zh' ? '或者用语音回答' : 'Or answer with voice'}
                        </p>
                        <VoiceInput
                            correctAnswer={currentQuestion.options[currentQuestion.correct_index]}
                            options={currentQuestion.options}
                            disabled={showResult}
                            onAnswer={onVoiceAnswer}
                        />
                    </div>
                )}
            </motion.div>

            <AnimatePresence mode="wait">
                {showResult && (
                    <motion.div
                        ref={feedbackRef}
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -20, opacity: 0 }}
                        className={cn(
                            "mb-24 scroll-mb-28 rounded-2xl border-2 p-4 shadow-lg backdrop-blur-md sm:mb-0 sm:scroll-mb-0 sm:p-6",
                            isCorrect
                                ? "bg-emerald-500/10 border-emerald-500/40 shadow-emerald-500/10"
                                : "bg-amber-500/10 border-amber-500/40 shadow-amber-500/10"
                        )}
                        role="status"
                        aria-live="polite"
                        aria-atomic="true"
                    >
                        <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1">
                                <h4 className={cn("mb-2 flex items-center gap-2 text-xl font-black uppercase tracking-wide", isCorrect ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300")}>
                                    {isCorrect ? <CheckCircle2 className="h-5 w-5" /> : <Wrench className="h-5 w-5" />}
                                    {isCorrect ? (uiLanguage === 'zh' ? '回答正确' : 'Correct') : companionCopy.drawer.repairHeading}
                                </h4>
                                <p
                                    className="mb-3 rounded-xl border border-border/60 bg-background/50 px-3 py-2 text-sm font-medium leading-relaxed text-foreground"
                                    data-testid="companion-line"
                                    data-mood={companionMood}
                                >
                                    <span className="mr-1 text-xs font-black uppercase tracking-wide text-muted-foreground">
                                        {companionCopy.name} · {companionCopy.moods[companionMood].label}
                                    </span>
                                    {companionLine}
                                </p>
                                {offerStoryJump && (
                                    /* Phone only (`lg:hidden`): from `lg` up the stage is side-by-side and already in view.
                                       Outlined emerald on the drawer's emerald tint keeps AA contrast in both themes
                                       (emerald-800 on light, emerald-200 on dark); the arrow is decorative. */
                                    <button
                                        type="button"
                                        data-testid="feedback-jump-to-story"
                                        onClick={jumpToStory}
                                        className="mb-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-600/40 bg-emerald-500/15 px-4 py-2 text-sm font-bold text-emerald-800 transition-colors hover:bg-emerald-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none lg:hidden dark:border-emerald-300/40 dark:text-emerald-200"
                                    >
                                        <ArrowUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        <span>{uiLanguage === 'zh' ? '查看刚点亮的故事页' : 'Read the lit story page'}</span>
                                    </button>
                                )}
                                {independentStrategyWin && (
                                    <p
                                        className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-200"
                                        data-testid="independent-strategy-praise"
                                    >
                                        <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        {t.battle.strategyPouch.independentPraise}
                                    </p>
                                )}
                                <div className="mb-3 grid gap-2 text-sm sm:grid-cols-2">
                                    {!isCorrect && learnerWrongAnswer && (
                                        <p className="rounded-xl border border-amber-500/30 bg-background/70 px-3 py-2" data-testid="learner-wrong-answer">
                                            <span className="font-black text-amber-800 dark:text-amber-300">{uiLanguage === 'zh' ? '你的答案' : 'Your answer'}:</span>{' '}
                                            <span className="line-through decoration-amber-600/70">{learnerWrongAnswer.trim()}</span>
                                        </p>
                                    )}
                                    <p className="rounded-xl border border-emerald-500/30 bg-background/70 px-3 py-2">
                                        <span className="font-black text-emerald-800 dark:text-emerald-300">{uiLanguage === 'zh' ? '正确答案' : 'Correct answer'}:</span>{' '}
                                        <span className="font-semibold text-foreground">{correctAnswer}</span>
                                    </p>
                                </div>
                                {distractorCoaching && (
                                    <div
                                        className="mb-3 rounded-xl border-2 border-amber-500/60 bg-background/90 p-3 shadow-card"
                                        data-testid="distractor-coaching"
                                        data-cause-tag={distractorCoaching.causeTag}
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-amber-800 dark:text-amber-300">
                                                <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
                                                {t.battle.distractorCoaching.heading}
                                            </p>
                                            {bridgeEnglishFirstPeek && (
                                                <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                                                    衔接轨 · 英文优先
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-1 text-sm font-medium leading-relaxed text-foreground" lang={bridgeEnglishFirstPeek ? 'en' : undefined}>
                                            {bridgeEnglishFirstPeek && bilingualCoaching ? bilingualCoaching.tip : distractorCoaching.tip}
                                        </p>
                                        {bridgeEnglishFirstPeek && bilingualCoaching?.tipZh && (
                                            <div className="mt-2">
                                                <button
                                                    type="button"
                                                    data-testid="distractor-zh-peek"
                                                    aria-expanded={showZhCoachingPeek}
                                                    onClick={() => setShowZhCoachingPeek((previous) => !previous)}
                                                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-secondary/50 px-3 py-1.5 text-xs font-bold text-foreground transition-colors hover:border-primary hover:bg-primary/10 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                                >
                                                    <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                                    <span>{showZhCoachingPeek ? '收起中文解释' : '查看中文解释'}</span>
                                                </button>
                                                {showZhCoachingPeek && (
                                                    <p
                                                        data-testid="distractor-coaching-zh"
                                                        className="mt-2 rounded-lg border border-border/70 bg-secondary/35 px-3 py-2 text-sm leading-relaxed text-foreground"
                                                    >
                                                        {bilingualCoaching.tipZh}
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                                <div className="rounded-xl border border-border/70 bg-background/70 p-3.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                                            <div>
                                                <p className="text-xs font-black uppercase tracking-wide text-muted-foreground">{uiLanguage === 'zh' ? '为什么' : 'Why'}</p>
                                                <p className="mt-1 text-sm font-medium leading-relaxed text-foreground text-balance">{resultMessage}</p>
                                            </div>
                                            <div className="border-t border-border/60 pt-2.5 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
                                                <p className="text-xs font-black uppercase tracking-wide text-muted-foreground">{uiLanguage === 'zh' ? '可迁移策略' : 'Reusable strategy'}</p>
                                                <p className="mt-1 text-sm leading-relaxed text-foreground/90">{strategyText}</p>
                                            </div>
                                        </div>
                                        {ttsEnabled && (
                                            <button
                                                onClick={onSpeakExplanation}
                                                className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold text-primary underline hover:bg-primary/10"
                                            >
                                                {t.battle.readExplanation}
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {progressReward && (
                                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-sm text-foreground">
                                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                                        <div className="min-w-0">
                                            <p className="text-xs font-black uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                                                {progressReward.counted
                                                    ? t.battle.progressRewardCue
                                                    : t.battle.rewardProtected}
                                            </p>
                                            <p className="mt-1 leading-relaxed">
                                                {progressReward.counted
                                                    ? `${progressRewardLabels[progressReward.kind]} · +${progressReward.xp} XP · +${progressReward.gold} Gold`
                                                    : t.battle.rewardProtectedDetail}
                                            </p>
                                        </div>
                                    </div>
                                )}
                                {calibrationSignal && (
                                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 p-3 text-sm text-foreground">
                                        <Brain className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300" aria-hidden="true" />
                                        <div>
                                            <p className="text-xs font-black uppercase tracking-wide text-sky-800 dark:text-sky-300">
                                                {t.battle.calibrationCue}
                                            </p>
                                            <p className="mt-1 leading-relaxed">
                                                {calibrationSignal === 'high-confidence-error'
                                                    ? t.battle.highConfidenceError
                                                    : t.battle.lowConfidenceCorrect}
                                            </p>
                                        </div>
                                    </div>
                                )}
                                {scaffoldDecision && scaffoldDecision.reason !== 'collect-more-evidence' && (
                                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/10 p-3 text-sm text-foreground">
                                        <Layers className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                                        <div>
                                            <p className="text-xs font-black uppercase tracking-wide text-primary">
                                                {uiLanguage === 'zh' ? '下一步支架' : 'Next Support Step'}
                                            </p>
                                            <p className="mt-1 leading-relaxed">
                                                {scaffoldDecisionMessage(scaffoldDecision, uiLanguage)}
                                            </p>
                                        </div>
                                    </div>
                                )}
                                {currentQuestion.isBoss && currentMonsterHp > 0 && (
                                    <p className="text-xs text-muted-foreground mt-2">
                                        {t.battle.shieldProgress}: {bossShieldProgress}/{bossComboThreshold}
                                    </p>
                                )}
                                {clarityEffect && clarityEffect.questionId === currentQuestion.id && (
                                    <p className="text-xs text-blue-400 mt-2">{t.battle.clarityActive}</p>
                                )}
                            </div>
                            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto">
                                {!isCorrect && (
                                    <button
                                        onClick={onOpenMentor}
                                        className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-background/50 px-4 py-2 text-sm font-bold text-foreground transition-colors hover:bg-background/80"
                                    >
                                        <HelpCircle className="w-4 h-4" />
                                        {t.battle.analyze}
                                    </button>
                                )}
                                <button
                                    ref={continueRef}
                                    onClick={onNext}
                                    data-testid="feedback-continue"
                                    className="min-h-[48px] w-full rounded-lg bg-primary px-6 py-2 font-black uppercase tracking-wide text-primary-foreground shadow-lg transition-all hover:bg-primary/90 hover:shadow-primary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:w-auto"
                                >
                                    {t.battle.nextLevel}
                                    {/* WCAG AA (Pedagogy V2 / P08): `opacity-80` blended the white caption into the
                                        primary button and failed AA in dark mode (3.7:1). Full `text-primary-foreground`
                                        inherits from the button: 7.1:1 light, 4.9:1 dark. */}
                                    <span className="block text-[11px] font-bold normal-case tracking-normal" data-testid="feedback-continue-caption">
                                        {continueCaption}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function feedbackStrategyForObjective(objectiveId: string | undefined, language: 'en' | 'zh') {
    const isZh = language === 'zh';
    if (objectiveId === 'present_simple') return isZh ? '先找日常频率词，再检查主语是否需要动词加 -s。' : 'Find the routine cue first, then check whether the subject needs an -s verb form.';
    if (objectiveId === 'past_tense_basic') return isZh ? '先圈出过去时间线索，再选择与它一致的过去式。' : 'Mark the past-time cue, then choose the past form that matches it.';
    if (objectiveId === 'preposition_place_time') return isZh ? '先判断是钟点、日期还是一段时间，再选择对应介词。' : 'Classify the clue as a clock time, date, or time period before choosing the preposition.';
    if (objectiveId === 'pronoun_reference') return isZh ? '向前寻找最近且语义合理的人或事物，再代回句子检查。' : 'Look backward for the nearest sensible person or thing, then substitute it into the sentence.';
    if (objectiveId === 'reading_detail') return isZh ? '回到原句定位题目关键词，只使用文本直接陈述的信息。' : 'Return to the source sentence, locate the key words, and use only what is directly stated.';
    if (objectiveId === 'reading_inference') return isZh ? '把两个以上线索连接起来，选择能被全部线索支持的结论。' : 'Connect at least two clues and choose the conclusion supported by all of them.';
    return isZh ? '找出题干中的关键线索，说明它如何支持答案，再用于下一道题。' : 'Name the key clue, explain how it supports the answer, and reuse that move on the next item.';
}
