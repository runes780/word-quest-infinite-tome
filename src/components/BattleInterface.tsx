
'use client';

import { useState, useEffect } from 'react';
import { useGameStore, BOSS_COMBO_THRESHOLD, CRAFT_THRESHOLD, getPendingAchievements } from '@/store/gameStore';
import { MentorOverlay } from './MentorOverlay';
import { ShopModal } from './ShopModal';
import { MissionReport } from './MissionReport';
import { useSettingsStore } from '@/store/settingsStore';
import { translations } from '@/lib/translations';
import { RewardScreen } from './RewardScreen';
import { detectSpeechLocale, speakText, stopSpeech } from '@/lib/tts';
import type { Achievement } from './AchievementSystem';
import { BattleScene } from './battle/BattleScene';
import { StorybookStage, resolveStagePackId } from './battle/StorybookStage';
import { BattleQuestionPanel } from './battle/BattleQuestionPanel';
import { useEndlessWave } from './battle/useEndlessWave';
import { BattleHud, deriveStoryPageStates } from './battle/BattleHud';
import { StorybookPackHud } from './battle/StorybookPackHud';
import { useBattleFeedback } from './battle/useBattleFeedback';
import { useBattleAnswerFlow } from './battle/useBattleAnswerFlow';
import {
    BattleGeneratingBanner,
    BattleInventoryBar,
    BattleNotifications,
    FlyingCoinBurst
} from './battle/BattleOverlays';
import { Route, ShieldCheck } from 'lucide-react';
import { learningRunNodeDisplayCopy } from './LearningRunMap';
import { isUnitPackSession } from '@/lib/data/unitPack';
import { getActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { getStoryChapterForPack } from '@/lib/data/storyChapter';
import { isBridgeTrackQuestion, storybookPackChapterTitle } from './battle/battleInterfaceLogic';

export function BattleInterface() {
    const {
        questions,
        currentIndex,
        health,
        maxHealth,
        score,
        answerQuestion,
        nextQuestion,
        isGameOver,
        isVictory,
        injectQuestion,
        playerStats,
        currentMonsterHp,
        addQuestions,
        context,
        useItem: consumeItem,
        generateRewards,
        bossShieldProgress,
        clarityEffect,
        inventory,
        knowledgeCards,
        rootFragments,
        recordHintUsed,
        masteryBySkill,
        reviewRiskBySkill,
        recentMistakeBySkill,
        masteryCelebrations,
        dismissMasteryCelebration,
        activeLearningRun

    } = useGameStore();



    const { apiKey, apiProvider, model, language, soundEnabled, ttsEnabled } = useSettingsStore();
    const t = translations[language];
    const speechLang = language === 'zh' ? 'zh-CN' : 'en-US';
    const fragmentsRemainder = rootFragments % CRAFT_THRESHOLD;
    const fragmentsUntilCraft = fragmentsRemainder === 0 ? CRAFT_THRESHOLD : CRAFT_THRESHOLD - fragmentsRemainder;
    const {
        attackType,
        particles,
        damageText,
        flyingCoins,
        comboScale,
        goldScale,
        markWrongFeedback,
        triggerCorrectFeedback,
        resetAttack
    } = useBattleFeedback({
        soundEnabled,
        criticalLabel: t.battle.critical,
        weaknessLabel: t.battle.weakness
    });

    const [showShop, setShowShop] = useState(false);
    const [achievementQueue, setAchievementQueue] = useState<Achievement[]>([]);
    const activeAchievement = achievementQueue[0] || null;
    const activeMasteryCelebration = masteryCelebrations[0] || null;

    const currentQuestion = questions[currentIndex];
    // Free-play Unit Pack sessions (.wqpack.json / Golden Pack) restore a storybook, so they get
    // the Storybook Pack Restoration HUD and none of the RPG chrome (merchant, rewards, inventory,
    // coins). Evidence Expedition nodes keep their own encounter banner; every other mission keeps
    // the legacy BattleHud. The store applies the same classification to its zero-penalty rule.
    const unitPackSession = isUnitPackSession(questions, Boolean(activeLearningRun));
    const showRpgChrome = !activeLearningRun && !unitPackSession;
    const pageStates = deriveStoryPageStates(currentIndex, questions.length, {
        isRepair: (index) => Boolean(questions[index]?.isImmediateRepair)
    });
    // The registered pack names the chapter on screen. It is read on every render (an in-memory
    // lookup after the first one) because the mission report can launch the next session without
    // unmounting this screen, and that session may belong to a different pack.
    const activePack = unitPackSession ? getActiveUnitPack() : null;
    const packChapterTitle = unitPackSession
        ? storybookPackChapterTitle({
            context,
            questions,
            activePack,
            language,
            fallbackTitle: t.battle.storybookHud.defaultChapter
        })
        : null;
    const activeLearningRunNode = activeLearningRun?.selectedNodeId
        ? activeLearningRun.stages
            .flatMap((stage) => stage.nodes)
            .find((node) => node.id === activeLearningRun.selectedNodeId)
        : undefined;
    const activeLearningRunNodeCopy = activeLearningRunNode
        ? learningRunNodeDisplayCopy(activeLearningRunNode, language === 'zh')
        : null;
    const queueUnlockedAchievements = () => {
        const unlocked = getPendingAchievements();
        if (unlocked.length > 0) {
            setAchievementQueue((previous) => [...previous, ...unlocked]);
        }
    };
    const {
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
        strategyUsed,
        eliminatedOptions,
        strategyResult,
        handleOptionClick,
        handleTextQuestionAnswer,
        handleVoiceAnswer,
        toggleHint,
        handleUseStrategy,
        resetAnswerState
    } = useBattleAnswerFlow({
        currentQuestion,
        language,
        health,
        masteryBySkill,
        reviewRiskBySkill,
        recentMistakeBySkill,
        answerQuestion,
        recordHintUsed,
        onAnswerRecorded: queueUnlockedAchievements,
        markWrongFeedback,
        triggerCorrectFeedback
    });
    const { isGeneratingMore } = useEndlessWave({
        // Standard missions are finite and must reach MissionReport. Endless
        // generation remains available behind an explicit future mode toggle.
        enabled: false,
        apiKey,
        apiProvider,
        model,
        context,
        currentIndex,
        questionsLength: questions.length,
        addQuestions
    });

    useEffect(() => {
        if (!activeMasteryCelebration) return;
        const timer = setTimeout(() => {
            dismissMasteryCelebration(activeMasteryCelebration.id);
        }, 3200);
        return () => clearTimeout(timer);
    }, [activeMasteryCelebration, dismissMasteryCelebration]);

    useEffect(() => () => {
        stopSpeech();
    }, []);

    const handleNext = () => {
        // Clears hint, confidence, result, and every Strategy Pouch tool state for the next item.
        resetAnswerState();
        resetAttack();

        // Check for Boss Reward
        if (currentQuestion.isBoss) {
            const isFinalBossStage = !currentQuestion.bossTotalStages ||
                currentQuestion.bossStage === currentQuestion.bossTotalStages;
            if (currentMonsterHp > 0) {
                return;
            }
            if (isFinalBossStage) {
                generateRewards('boss');
                return;
            }
        }

        nextQuestion();
    };

    // The spoken locale follows the *text*, never the UI language: pack questions and explanations are
    // English even when the chrome around them is Chinese (P16 follow-up). Chinese explanations keep
    // the Chinese voice; empty text falls back to the UI language.
    const handleSpeakQuestion = () => {
        if (!ttsEnabled || !currentQuestion) return;
        speakText(currentQuestion.question, detectSpeechLocale(currentQuestion.question, speechLang));
    };

    const handleSpeakExplanation = () => {
        if (!ttsEnabled || !currentQuestion || !showResult) return;
        const text = resultMessage || currentQuestion.explanation;
        speakText(text, detectSpeechLocale(text, speechLang));
    };

    // Echo-read candidates are the pack's English sentences, so they are always spoken with the
    // English voice regardless of UI language. Honours the Narration (TTS) setting: when it is
    // off the Strategy Pouch shows each candidate as plain text instead of dead audio buttons.
    const handleSpeakSentence = (text: string) => {
        if (!ttsEnabled) return;
        speakText(text, 'en-US');
    };

    if (!currentQuestion) return null;

    // Only a built-in chapter unveils a story page on the stage. Custom `.wqpack.json` packs and Evidence
    // Expeditions without one get the offline folio vignette with no paragraph, so the feedback drawer must
    // not offer its phone-only "jump to the lit story" control there: it would scroll to nothing.
    const stageUnveilsStory = !showRpgChrome
        && Boolean(getStoryChapterForPack(resolveStagePackId(currentQuestion, activePack?.packId ?? null)));

    if (isGameOver || isVictory) {
        return <MissionReport />;
    }

    return (
        <div className="w-full max-w-4xl mx-auto p-4">
            {activeLearningRun && activeLearningRunNode && activeLearningRunNodeCopy ? (
                <div className="mb-6 rounded-2xl border border-primary/30 bg-primary/10 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                            <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-primary">
                                <Route className="h-4 w-4" />
                                {language === 'zh' ? '证据远征遭遇' : 'Evidence Expedition encounter'}
                            </p>
                            <h2 className="mt-1 text-lg font-black text-foreground">{activeLearningRunNodeCopy.title}</h2>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {activeLearningRunNodeCopy.evidenceBoundary}
                            </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 rounded-xl bg-background/70 px-3 py-2 text-xs font-black text-foreground">
                            <ShieldCheck className="h-4 w-4 text-primary" />
                            <span>
                                {language === 'zh' ? '遭遇' : 'Encounter'} {activeLearningRun.completedNodeIds.length + 1}/{activeLearningRun.stages.length}
                                {' · '}
                                {language === 'zh' ? '题目' : 'Item'} {currentIndex + 1}/{questions.length}
                            </span>
                        </div>
                    </div>
                    <p className="mt-3 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                        {language === 'zh'
                            ? '答错会开启支架修复，不扣生命或金币。'
                            : 'A miss opens supported repair. It does not cost health or gold.'}
                    </p>
                </div>
            ) : unitPackSession ? (
                <StorybookPackHud
                    chapterTitle={packChapterTitle ?? t.battle.storybookHud.defaultChapter}
                    currentIndex={currentIndex}
                    totalQuestions={questions.length}
                    pageStates={pageStates}
                    t={t}
                />
            ) : (
                <BattleHud
                    health={health}
                    maxHealth={maxHealth}
                    playerStats={playerStats}
                    score={score}
                    currentIndex={currentIndex}
                    totalQuestions={questions.length}
                    pageStates={pageStates}
                    goldScale={goldScale}
                    inventory={inventory}
                    knowledgeCardsCount={knowledgeCards.length}
                    rootFragments={rootFragments}
                    fragmentsUntilCraft={fragmentsUntilCraft}
                    shopLabel={t.shop.title}
                    onOpenShop={() => setShowShop(true)}
                    t={t}
                />
            )}

            <BattleGeneratingBanner visible={isGeneratingMore} label={t.battle.summoning} />

            {/* Main Learning / Battle Grid */}
            <div className="grid lg:grid-cols-2 gap-6 lg:gap-8 items-stretch">
                {showRpgChrome ? (
                    <BattleScene
                        currentQuestion={currentQuestion}
                        showResult={showResult}
                        isCorrect={isCorrect}
                        attackType={attackType}
                        particles={particles}
                        damageText={damageText}
                        currentMonsterHp={currentMonsterHp}
                        bossShieldProgress={bossShieldProgress}
                        playerStreak={playerStats.streak}
                        comboScale={comboScale}
                        bossComboThreshold={BOSS_COMBO_THRESHOLD}
                        t={t}
                    />
                ) : (
                    <StorybookStage
                        currentQuestion={currentQuestion}
                        packId={activePack?.packId ?? null}
                        chapterTitle={
                            packChapterTitle
                            ?? activeLearningRunNodeCopy?.title
                            ?? t.battle.storybookHud.defaultChapter
                        }
                        currentIndex={currentIndex}
                        totalQuestions={questions.length}
                        showResult={showResult}
                        isCorrect={isCorrect}
                        ttsEnabled={ttsEnabled}
                        language={language}
                        t={t}
                    />
                )}

                <BattleQuestionPanel
                    currentQuestion={currentQuestion}
                    t={t}
                    language={language}
                    ttsEnabled={ttsEnabled}
                    showHint={showHint}
                    showResult={showResult}
                    selectedOption={selectedOption}
                    isCorrect={isCorrect}
                    resultMessage={resultMessage}
                    wrongAnswerText={wrongAnswerText}
                    currentMonsterHp={currentMonsterHp}
                    bossShieldProgress={bossShieldProgress}
                    bossComboThreshold={BOSS_COMBO_THRESHOLD}
                    clarityEffect={clarityEffect}
                    selfConfidence={selfConfidence}
                    progressReward={activeLearningRun ? null : progressReward}
                    scaffoldDecision={scaffoldDecision}
                    strategyUsed={strategyUsed}
                    strategyResult={strategyResult}
                    eliminatedOptions={eliminatedOptions}
                    hasStageCompanion={!showRpgChrome}
                    hasUnveiledStory={stageUnveilsStory}
                    englishFirstCoaching={isBridgeTrackQuestion(currentQuestion, activePack?.packId)}
                    onUseStrategy={handleUseStrategy}
                    onSpeakSentence={ttsEnabled ? handleSpeakSentence : undefined}
                    onToggleHint={toggleHint}
                    onConfidenceChange={setSelfConfidence}
                    onChoiceSelect={handleOptionClick}
                    onTypingAnswer={handleTextQuestionAnswer}
                    onFillBlankAnswer={handleTextQuestionAnswer}
                    onVoiceAnswer={handleVoiceAnswer}
                    onSpeakQuestion={handleSpeakQuestion}
                    onSpeakExplanation={handleSpeakExplanation}
                    onOpenMentor={() => setShowMentor(true)}
                    onNext={handleNext}
                />
            </div >

            <MentorOverlay
                isOpen={showMentor}
                onClose={() => setShowMentor(false)}
                question={currentQuestion}
                wrongAnswer={wrongAnswerText}
                onRevenge={(q) => {
                    injectQuestion(q);
                    setShowMentor(false);
                }}
            />

            {showRpgChrome && (
                <>
                    <ShopModal
                        isOpen={showShop}
                        onClose={() => setShowShop(false)}
                    />
                    <RewardScreen />
                    <FlyingCoinBurst coins={flyingCoins} />
                    <BattleInventoryBar
                        inventory={inventory}
                        emptyLabel={t.battle.inventoryEmpty}
                        onUseItem={consumeItem}
                    />
                </>
            )}
            {!activeLearningRun && (
                <BattleNotifications
                    activeAchievement={activeAchievement}
                    onCloseAchievement={() => setAchievementQueue((previous) => previous.slice(1))}
                    activeMasteryCelebration={activeMasteryCelebration}
                    language={language}
                />
            )}
        </div >
    );
}
