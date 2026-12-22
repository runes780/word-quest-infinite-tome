'use client';

/**
 * Mission Report shell (Pedagogy & Mastery V3 / Q09). This module owns the store subscriptions, the
 * one-shot history / profile side effect, the AI debrief request boundary and the two learner hand-offs
 * (continue today's practice plan, queue a wrong answer for revenge), and composes the report cards.
 * Pure calculations live in `./report/missionReportLogic.ts`; presentational cards in `./report/`.
 * Exports, headings, `data-testid`s and behaviour are unchanged by the split.
 */

import { useGameStore, type Monster } from '@/store/gameStore';
import { useSettingsStore } from '@/store/settingsStore';
import { createAIClient } from '@/lib/ai/providerClient';
import { buildReportSystemPrompt, generateReportPrompt } from '@/lib/ai/prompts';
import { motion } from 'framer-motion';
import { RotateCcw, Trophy, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { logMissionHistory } from '@/lib/data/history';
import { updatePlayerProfile } from '@/db/db';
import { currentPracticePlanStep, loadPracticePlanStepLaunch } from '@/lib/data/practicePlanRunner';
import { buildSessionLearningClosure } from '@/lib/data/sessionLearningClosure';
import { buildCalibrationSummary } from '@/lib/data/metacognitiveCalibration';
import { buildLearningProgressRewardSummary } from '@/lib/data/learningProgressRewards';
import { buildScaffoldFadingSummary } from '@/lib/data/adaptiveScaffolding';
import { getActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { StoryChapterCard, storyChapterTranslations } from '@/components/StoryChapterCard';
import { translations } from '@/lib/translations';
import {
    buildLearningClosure,
    buildLocalDebrief,
    buildMissionHistoryEntry,
    calculateMasteryDeltas,
    deriveSkillEntries,
    deriveStoryProgress,
    deriveWrongDetails,
    missionStudyMinutes,
    type MissionDebrief
} from './report/missionReportLogic';
import {
    CalibrationSummaryCard,
    LearningEvidenceSnapshotCard,
    ProgressRewardsCard,
    ScaffoldFadingCard,
    SessionClosureTiles
} from './report/MissionEvidenceSummaryCards';
import { MissionDebriefAnalysis, MissionDebriefRequest, type MissionDebriefSource } from './report/MissionDebriefCard';
import { SkillAccuracyBreakdown, WrongAnswersReviewList } from './report/MissionWrongReviewList';
import { LearningRunEncounterReport, PracticePlanBanner } from './report/MissionNextStepsBanner';

export function MissionReport() {
    const {
        score,
        questions,
        resetGame,
        isVictory,
        userAnswers,
        context,
        skillStats,
        addToRevengeQueue,
        recordRunCompletion,
        activePracticePlanRun,
        startGame,
        activeLearningRun,
        returnToLearningRunMap,
        finishLearningRun
    } = useGameStore();
    const { apiKey, apiProvider, model, language, ttsEnabled, setSettingsOpen } = useSettingsStore();
    const t = translations[language];
    const hasApiKey = Boolean(apiKey?.trim());
    const [analysis, setAnalysis] = useState<MissionDebrief | null>(null);
    const [analysisSource, setAnalysisSource] = useState<MissionDebriefSource | null>(null);
    const [analysisError, setAnalysisError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isContinuingPlan, setIsContinuingPlan] = useState(false);
    const [continuePlanError, setContinuePlanError] = useState<string | null>(null);
    const [queuedIds, setQueuedIds] = useState<Set<number>>(new Set());
    const [historyLogged, setHistoryLogged] = useState(false);
    const isLearningRunSession = Boolean(activeLearningRun);
    const nextPlanStep = currentPracticePlanStep(activePracticePlanRun);
    const calibrationSummary = useMemo(() => buildCalibrationSummary(userAnswers), [userAnswers]);
    const progressRewardSummary = useMemo(() => buildLearningProgressRewardSummary(userAnswers), [userAnswers]);
    const scaffoldFadingSummary = useMemo(() => buildScaffoldFadingSummary(userAnswers), [userAnswers]);
    // Restored Storybook (P07): purely cosmetic payoff for a chapter-backed pack. Pages come only from the
    // honest correct-answer count of this session (zero correct = zero pages), and nothing here writes back.
    const storyProgress = useMemo(
        () => deriveStoryProgress({ questions, answers: userAnswers, activePackId: getActiveUnitPack()?.packId }),
        [questions, userAnswers]
    );

    // One-shot per mount: a finished session is written to history and (for a standard mission) to the
    // player profile before the learner leaves the report. Evidence Expedition sessions skip the profile
    // update because the run, not the mission, owns that evidence.
    useEffect(() => {
        if (historyLogged || questions.length === 0 || userAnswers.length === 0) return;
        const entry = buildMissionHistoryEntry({ score, totalQuestions: questions.length, context, skillStats, answers: userAnswers });
        logMissionHistory(entry);
        recordRunCompletion();
        if (!isLearningRunSession) {
            updatePlayerProfile({
                lessonsCompleted: 1,
                totalStudyMinutes: missionStudyMinutes(questions.length),
                perfectLessons: entry.totalCorrect === questions.length ? 1 : 0,
                masteryDeltas: calculateMasteryDeltas(skillStats)
            }).catch(console.error);
        }
        setHistoryLogged(true);
    }, [isLearningRunSession, historyLogged, questions.length, score, context, skillStats, userAnswers, recordRunCompletion]);

    const skillEntries = useMemo(() => deriveSkillEntries(skillStats), [skillStats]);
    const learningClosure = useMemo(() => buildLearningClosure(userAnswers, language), [userAnswers, language]);
    const sessionClosure = useMemo(() => buildSessionLearningClosure(userAnswers, language), [userAnswers, language]);
    const wrongDetails = useMemo(() => deriveWrongDetails(questions, userAnswers), [userAnswers, questions]);

    const handleQueue = (questionId: number, question: Monster) => {
        addToRevengeQueue(question);
        setQueuedIds((prev) => new Set(prev).add(questionId));
    };

    const handleAnalyze = async () => {
        if (!hasApiKey) {
            setAnalysisSource(null);
            setAnalysisError(t.mentor.noKey);
            return;
        }
        setIsLoading(true);
        setAnalysisError(null);
        try {
            const client = createAIClient({ apiKey, model, provider: apiProvider });
            const prompt = generateReportPrompt(score, questions.length, userAnswers);
            const jsonStr = await client.generate(prompt, buildReportSystemPrompt(language));
            const cleanJson = jsonStr.replace(/```json\n?|\n?```/g, '').trim();
            setAnalysis(JSON.parse(cleanJson));
            setAnalysisSource('ai');
        } catch (e) {
            console.error(e);
            const fallback = buildLocalDebrief(skillEntries, language, score, questions.length);
            setAnalysis(fallback);
            setAnalysisSource('local');
            setAnalysisError(t.report.offlineAnalysis);
        } finally {
            setIsLoading(false);
        }
    };

    const handleContinuePracticePlan = async () => {
        if (!activePracticePlanRun || !nextPlanStep) return;
        setIsContinuingPlan(true);
        setContinuePlanError(null);
        try {
            const launch = await loadPracticePlanStepLaunch(nextPlanStep);
            startGame(launch.monsters, launch.context, launch.source, activePracticePlanRun);
        } catch (error) {
            console.error(error);
            setContinuePlanError(language === 'zh' ? '无法继续今日学习路径。' : 'Could not continue today\'s path.');
        } finally {
            setIsContinuingPlan(false);
        }
    };

    if (activeLearningRun) {
        return (
            <LearningRunEncounterReport
                run={activeLearningRun}
                answers={userAnswers}
                evidenceSaved={historyLogged}
                isZh={language === 'zh'}
                onContinue={returnToLearningRunMap}
                onFinish={finishLearningRun}
            />
        );
    }

    return (
        <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-2xl mx-auto p-6"
        >
            <div className="bg-card border-2 border-primary/20 rounded-3xl p-8 shadow-2xl text-center relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent" />

                <div className="relative z-10">
                    <motion.div
                        initial={{ y: -12 }}
                        animate={{ y: 0 }}
                        className="mb-5 flex justify-center"
                    >
                        {isVictory ? (
                            <div className="rounded-full border border-amber-500/35 bg-amber-500/15 p-5 shadow-soft">
                                <Trophy className="h-14 w-14 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                            </div>
                        ) : (
                            <div className="rounded-full border border-amber-500/35 bg-amber-500/15 p-5 shadow-soft">
                                <XCircle className="h-14 w-14 text-amber-800 dark:text-amber-300" aria-hidden="true" />
                            </div>
                        )}
                    </motion.div>

                    <h2 className="font-display mb-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                        {isVictory ? t.report.missionAccomplished : t.report.missionFailed}
                    </h2>

                    <p className="text-xl text-muted-foreground mb-8">
                        {isVictory ? t.report.victoryMessage : t.report.defeatMessage}
                    </p>

                    <div className="grid grid-cols-2 gap-4 mb-8">
                        <div className="bg-secondary/50 p-4 rounded-2xl">
                            <div className="text-sm text-muted-foreground uppercase tracking-wider font-bold mb-1">{t.report.finalScore}</div>
                            <div className="text-3xl font-mono font-bold text-primary">{score}</div>
                        </div>
                        <div className="bg-secondary/50 p-4 rounded-2xl">
                            <div className="text-sm text-muted-foreground uppercase tracking-wider font-bold mb-1">{t.report.totalTargets}</div>
                            <div className="text-3xl font-mono font-bold text-foreground">{questions.length}</div>
                        </div>
                    </div>

                    {storyProgress && (
                        <div className="mb-8 text-left">
                            <StoryChapterCard
                                progress={storyProgress}
                                language={language}
                                t={storyChapterTranslations(language)}
                                ttsEnabled={ttsEnabled}
                            />
                        </div>
                    )}

                    <ProgressRewardsCard summary={progressRewardSummary} language={language} />
                    <ScaffoldFadingCard summary={scaffoldFadingSummary} language={language} />
                    <SkillAccuracyBreakdown entries={skillEntries} language={language} t={t} />
                    <SessionClosureTiles closure={learningClosure} language={language} />
                    <LearningEvidenceSnapshotCard closure={sessionClosure} language={language} />
                    <CalibrationSummaryCard summary={calibrationSummary} language={language} />

                    {/* Tactical Debrief: the result once an analysis exists, otherwise the request panel. */}
                    {analysis ? (
                        <MissionDebriefAnalysis
                            analysis={analysis}
                            analysisSource={analysisSource}
                            analysisError={analysisError}
                            t={t}
                        />
                    ) : (
                        <MissionDebriefRequest
                            isLoading={isLoading}
                            hasApiKey={hasApiKey}
                            analysisError={analysisError}
                            onAnalyze={handleAnalyze}
                            onConfigureKey={() => setSettingsOpen(true)}
                            t={t}
                        />
                    )}

                    <WrongAnswersReviewList details={wrongDetails} queuedIds={queuedIds} onQueue={handleQueue} t={t} />
                    <PracticePlanBanner
                        run={activePracticePlanRun}
                        language={language}
                        isContinuing={isContinuingPlan}
                        continuePlanError={continuePlanError}
                        onContinue={handleContinuePracticePlan}
                    />

                    <button
                        onClick={resetGame}
                        className="w-full py-4 bg-primary text-primary-foreground rounded-xl font-bold text-lg flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-lg"
                    >
                        <RotateCcw className="w-5 h-5" />
                        {t.report.initializeNewMission}
                    </button>
                </div>
            </div>
        </motion.div>
    );
}
