'use client';

/**
 * Guardian Dashboard shell (Pedagogy V2 / P14). This module owns state, data loading, event
 * handlers, section navigation and the panel layout. Pure helpers live in
 * `./dashboard/dashboardFormatters.ts`, presentational widgets in `./dashboard/DashboardWidgets.tsx`
 * and the privacy-minimised report export in `./dashboard/ReportExportView.tsx`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Activity,
    BarChart3,
    Bell,
    BookOpen,
    CalendarDays,
    CheckCircle2,
    Download,
    GraduationCap,
    HelpCircle,
    Home,
    Layers,
    LineChart,
    Loader2,
    Settings,
    ShieldCheck,
    Sparkles,
    Target,
    Trophy,
    Users,
    X
} from 'lucide-react';

import { useSettingsStore } from '@/store/settingsStore';
import { useGameStore } from '@/store/gameStore';
import { translations } from '@/lib/translations';
import type { DashboardSummary } from '@/lib/data/history';
import type { DataConsistencyAuditSnapshot } from '@/lib/data/consistency';
import type {
    MistakeRecord,
    RepeatedCauseActionSuggestion,
    RepeatedCauseBaselineSummary,
    RepeatedCauseIntensityAlert,
    RepeatedCauseSnapshot,
    RepeatedCauseTrend
} from '@/lib/data/mistakes';
import { getGuardianDashboardViewModel } from '@/lib/data/guardianDashboard';
import type { GuardianActivityFeedItem } from '@/lib/data/guardianDashboard';
import { downloadNodeAsImage, openNodePrintView } from '@/lib/exportReport';
import {
    computeStudyActionExecutionSummaryFromRows,
    getMemoryStatus,
    logGuardianDashboardEvent,
    upsertStudyActionExecution
} from '@/db/db';
import type {
    AIRequestMonitorSnapshot,
    EngagementSnapshot,
    FSRSCard,
    GlobalPlayerProfile,
    GuardianAcceptanceSnapshot,
    StudyActionExecution,
    StudyActionExecutionGoalSnapshot,
    StudyActionExecutionSummary,
    StudyActionPriority,
    StudyActionStatus,
    SessionRecoverySnapshot,
    LearningEvent,
    LearningTask,
    MasteryAggregateSnapshot,
    ObjectiveMasteryAggregateSnapshot,
    CachedQuestion,
    ContentReviewRecord
} from '@/db/db';
import { computeStudyPlanCompletionSnapshot } from '@/lib/data/studyPlan';
import { buildTargetedReviewPack } from '@/lib/data/targetedReview';
import type { Monster } from '@/store/gameStore';
import type { PracticePlan } from '@/lib/data/dailyPracticePlan';
import type { DailyFlameStatus } from '@/lib/data/dailyFlame';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import type { CalibrationSummary } from '@/lib/data/metacognitiveCalibration';
import type { LearningProgressRewardSummary } from '@/lib/data/learningProgressRewards';
import type { ScaffoldFadingSummary } from '@/lib/data/adaptiveScaffolding';
import {
    getContentReviewQueue,
    reviewCachedQuestion,
    type EducatorReviewDecision
} from '@/lib/data/contentReview';
import { AdultThreeQuestionsCard, loadRecentLearningEvents, type NextStepRecommendation } from './educator/AdultThreeQuestionsCard';
import { LongitudinalDigestCard, shareInFlight } from './educator/LongitudinalDigestCard';
import { CoachingIdeasCard } from './educator/CoachingIdeasCard';
import { rankCoachingObjectives, selectPriorityCoachingScripts, type CoachingPrioritySummary } from '@/lib/data/educatorCoachingScripts';
import { EducatorPackStudio } from './educator/EducatorPackStudio';
import { ClassroomSummaryPanel } from './educator/ClassroomSummaryPanel';
import { getControlledPracticeItems } from '@/lib/data/controlledContentPack';
import { getActiveSeatId, getSeatProfile } from '@/lib/offline/seatProfiles';
import { SEAT_CHANGED_EVENT } from '@/db/db';
import { SANDBOX_OPEN_DASHBOARD_EVENT } from '@/lib/data/evaluatorSandbox';
import {
    aiLatencyDetail,
    aiLatencyValue,
    aiRetryDetail,
    aiRetryStatus,
    aiRetryValue,
    aiSuccessDetail,
    aiSuccessValue,
    buildTonightActions,
    computeActivityStreak,
    formatExportFileTimestamp,
    formatNumber,
    formatPercent,
    localizeGuardianActivity,
    practicePlanEvidenceLabel,
    practicePlanEvidenceValue,
    practicePlanRationaleText,
    statusCopy,
    statusIconClass,
    statusPanelClass,
    statusTextClass,
    systemStatusDetail,
    systemStatusLabel,
    trendDeltaToneClass,
    type RangeOption,
    type Tone
} from './dashboard/dashboardFormatters';
import {
    CalibrationEvidence,
    ContentReviewQueue,
    EmptyState,
    KpiCard,
    MetricTile,
    MiniMetric,
    ObjectiveEvidenceRow,
    Panel,
    ProgressRewardEvidence,
    RecommendationRow,
    ReviewQueueRow,
    ScaffoldFadingEvidence,
    ServiceRow,
    SidebarItem,
    StabilityMetric,
    StatusPill,
    TimelineRow,
    WeeklyTrend,
    activityIconForKind
} from './dashboard/DashboardWidgets';
import { DashboardExportBar, ExportReportSnapshot, ReportExportPrivacyDialog } from './dashboard/ReportExportView';

type EducatorTab = 'overview' | 'studio' | 'classroom';

const RANGE_OPTIONS: readonly RangeOption[] = [7, 14, 30];
type DashboardSectionId =
    | 'overview'
    | 'mastery'
    | 'review'
    | 'events'
    | 'trend'
    | 'recommendations'
    | 'stability'
    | 'contentReview'
    | 'plan'
    | 'repeatedCause'
    | 'acceptance';

interface DashboardNavItem {
    id: DashboardSectionId;
    icon: typeof Home;
    label: string;
    actionHint: string;
}

const FALLBACK_REPEATED_GOAL: RepeatedCauseBaselineSummary = {
    targetReduction: 0.2,
    rows: [],
    overallStatus: 'insufficient'
};

const FALLBACK_REPEATED_ACTION: RepeatedCauseActionSuggestion = {
    status: 'insufficient',
    recommendedQuestions: 3,
    reason: 'collect',
    intensity: 'light',
    rationale: 'Collect more mistake and review evidence before escalating targeted practice.'
};

export function ParentDashboard() {
    const { language } = useSettingsStore();
    const t = translations[language];
    const isZh = language === 'zh';
    const { startGame } = useGameStore();
    const [isOpen, setIsOpen] = useState(false);
    const [range, setRange] = useState<RangeOption>(14);
    const [snapshot, setSnapshot] = useState<DashboardSummary | null>(null);
    const [playerProfile, setPlayerProfile] = useState<GlobalPlayerProfile | null>(null);
    const [dailyFlameStatus, setDailyFlameStatus] = useState<DailyFlameStatus | null>(null);
    const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);
    const [dueCards, setDueCards] = useState<FSRSCard[]>([]);
    const [srsDueCount, setSrsDueCount] = useState(0);
    const [masterySnapshot, setMasterySnapshot] = useState<MasteryAggregateSnapshot | null>(null);
    const [objectiveMasterySnapshot, setObjectiveMasterySnapshot] = useState<ObjectiveMasteryAggregateSnapshot | null>(null);
    const [learningTasks, setLearningTasks] = useState<LearningTask[]>([]);
    const [studyActionExecutions, setStudyActionExecutions] = useState<StudyActionExecution[]>([]);
    const [studyActionSummary, setStudyActionSummary] = useState<StudyActionExecutionSummary | null>(null);
    const [studyActionGoal, setStudyActionGoal] = useState<StudyActionExecutionGoalSnapshot | null>(null);
    const [engagementSnapshot, setEngagementSnapshot] = useState<EngagementSnapshot | null>(null);
    const [guardianAcceptance, setGuardianAcceptance] = useState<GuardianAcceptanceSnapshot | null>(null);
    const [repeatedCauseSnapshot, setRepeatedCauseSnapshot] = useState<RepeatedCauseSnapshot | null>(null);
    const [repeatedCauseTrends, setRepeatedCauseTrends] = useState<RepeatedCauseTrend[]>([]);
    const [repeatedCauseBaselineGoal, setRepeatedCauseBaselineGoal] = useState<RepeatedCauseBaselineSummary | null>(null);
    const [repeatedActionData, setRepeatedActionData] = useState<RepeatedCauseActionSuggestion | null>(null);
    const [repeatedAlert, setRepeatedAlert] = useState<RepeatedCauseIntensityAlert | null>(null);
    const [consistencyAudit, setConsistencyAudit] = useState<DataConsistencyAuditSnapshot | null>(null);
    const [aiMonitor, setAiMonitor] = useState<AIRequestMonitorSnapshot | null>(null);
    const [sessionRecovery, setSessionRecovery] = useState<SessionRecoverySnapshot | null>(null);
    const [dailyPracticePlan, setDailyPracticePlan] = useState<PracticePlan | null>(null);
    const [activityFeed, setActivityFeed] = useState<GuardianActivityFeedItem[]>([]);
    const [calibrationSummary, setCalibrationSummary] = useState<CalibrationSummary | null>(null);
    const [progressRewardSummary, setProgressRewardSummary] = useState<LearningProgressRewardSummary | null>(null);
    const [scaffoldFadingSummary, setScaffoldFadingSummary] = useState<ScaffoldFadingSummary | null>(null);
    const [contentReviewQueue, setContentReviewQueue] = useState<Array<{ question: CachedQuestion; review?: ContentReviewRecord }>>([]);
    const [reviewingContentKey, setReviewingContentKey] = useState<string | null>(null);
    // 2-Minute Coaching Ideas and the Family Learning Note takeaway: the same recent local events the two educator
    // cards read, through the same shared in-flight loader, so the dashboard still pays one IndexedDB read per open.
    const [recentLearningEvents, setRecentLearningEvents] = useState<LearningEvent[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [exporting, setExporting] = useState<'image' | 'pdf' | null>(null);
    const [pendingExport, setPendingExport] = useState<'image' | 'pdf' | null>(null);
    const reportRef = useRef<HTMLDivElement | null>(null);
    const exportReportRef = useRef<HTMLDivElement | null>(null);
    const [exportGeneratedAt, setExportGeneratedAt] = useState(() => Date.now());
    // Educator workspace tabs (T13). Overview is the default and keeps every existing section mounted.
    const [educatorTab, setEducatorTab] = useState<EducatorTab>('overview');
    // Classroom Ecosystem V4 / R07: the Adult Three Questions card and the Longitudinal Digest card both read the
    // same recent local events on mount. One shared in-flight loader keeps that to a single IndexedDB read per open.
    const sharedLoadLearningEvents = useMemo(() => shareInFlight(loadRecentLearningEvents), []);
    // Anonymous seat label only (fixed catalog, never a name) for the printable Family Learning Note.
    const [activeSeatId, setActiveSeatId] = useState(() => getActiveSeatId());
    const seatLabel = useMemo(() => getSeatProfile(activeSeatId).label[language], [activeSeatId, language]);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const onSeatChanged = () => setActiveSeatId(getActiveSeatId());
        const onOpenDashboard = (event: Event) => {
            const tab = (event as CustomEvent<{ tab?: unknown }>).detail?.tab;
            if (tab === 'overview' || tab === 'studio' || tab === 'classroom') {
                setEducatorTab(tab);
            }
            setActiveSeatId(getActiveSeatId());
            setIsOpen(true);
        };
        window.addEventListener(SEAT_CHANGED_EVENT, onSeatChanged);
        window.addEventListener(SANDBOX_OPEN_DASHBOARD_EVENT, onOpenDashboard);
        return () => {
            window.removeEventListener(SEAT_CHANGED_EVENT, onSeatChanged);
            window.removeEventListener(SANDBOX_OPEN_DASHBOARD_EVENT, onOpenDashboard);
        };
    }, []);

    const handleLaunchAdultStep = useCallback((step: NextStepRecommendation) => {
        if (!step.objectiveId) return;
        // A real, local, zero-AI 10-minute step: reviewed controlled practice for the objective.
        const monsters = getControlledPracticeItems(step.objectiveId, 5);
        if (monsters.length === 0) return;
        setIsOpen(false);
        startGame(monsters, `10-Minute Step: ${objectiveTitle(step.objectiveId, isZh ? 'zh' : 'en')}`, 'battle');
    }, [isZh, startGame]);
    const [exportSnapshotMounted, setExportSnapshotMounted] = useState(false);
    const sectionRefs = useRef<Partial<Record<DashboardSectionId, HTMLElement | null>>>({});
    const [activeSection, setActiveSection] = useState<DashboardSectionId>('overview');

    const registerSection = useCallback((id: DashboardSectionId) => (node: HTMLElement | null) => {
        sectionRefs.current[id] = node;
    }, []);

    const scrollToSection = useCallback((id: DashboardSectionId) => {
        setActiveSection(id);
        const node = sectionRefs.current[id];
        const container = reportRef.current;
        if (!node) return;
        if (!container) {
            node.scrollIntoView({ behavior: 'smooth', block: 'start' });
            node.focus({ preventScroll: true });
            return;
        }

        const containerRect = container.getBoundingClientRect();
        const nodeRect = node.getBoundingClientRect();
        const targetTop = Math.max(0, container.scrollTop + nodeRect.top - containerRect.top - 8);
        if (typeof container.scrollTo === 'function') {
            container.scrollTo({ top: targetTop, behavior: 'smooth' });
        } else {
            container.scrollTop = targetTop;
        }

        const focusNode = () => node.focus({ preventScroll: true });
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(focusNode);
        } else {
            focusNode();
        }
    }, []);

    const dashboardNavItems = useMemo<DashboardNavItem[]>(() => [
        {
            id: 'overview',
            icon: Home,
            label: isZh ? '总览' : 'Overview',
            actionHint: isZh ? '打开总览证据' : 'Open Overview insights'
        },
        {
            id: 'acceptance',
            icon: Users,
            label: isZh ? '学习者' : 'Learners',
            actionHint: isZh ? '打开学习者证据' : 'Open Learner engagement insights'
        },
        {
            id: 'plan',
            icon: Layers,
            label: isZh ? '任务执行' : 'Missions',
            actionHint: isZh ? '打开任务执行' : 'Open Mission follow-through'
        },
        {
            id: 'mastery',
            icon: BookOpen,
            label: isZh ? '知识库' : 'Knowledge',
            actionHint: isZh ? '打开知识复习证据' : 'Open Knowledge review insights'
        },
        {
            id: 'trend',
            icon: BarChart3,
            label: isZh ? '报告' : 'Reports',
            actionHint: isZh ? '打开报告趋势' : 'Open Report trends'
        },
        {
            id: 'recommendations',
            icon: Sparkles,
            label: isZh ? '建议' : 'Recommendations',
            actionHint: isZh ? '打开建议' : 'Open Recommendations'
        },
        {
            id: 'contentReview',
            icon: ShieldCheck,
            label: isZh ? '内容审核' : 'Content Review',
            actionHint: isZh ? '打开 AI 内容审核队列' : 'Open AI content review queue'
        },
        {
            id: 'stability',
            icon: Settings,
            label: isZh ? '设置' : 'Settings',
            actionHint: isZh ? '打开系统状态' : 'Open System status'
        },
        {
            id: 'repeatedCause',
            icon: HelpCircle,
            label: isZh ? '帮助' : 'Help & Support',
            actionHint: isZh ? '打开帮助建议' : 'Open Help and support guidance'
        }
    ], [isZh]);

    const loadData = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const [dashboard, reviewQueue] = await Promise.all([
                getGuardianDashboardViewModel(range),
                getContentReviewQueue()
            ]);
            setSnapshot(dashboard.history);
            setPlayerProfile(dashboard.playerProfile);
            setDailyFlameStatus(dashboard.dailyFlameStatus);
            setMistakes(dashboard.mistakes);
            setDueCards(dashboard.dueCards);
            setSrsDueCount(dashboard.srsStats.due);
            setMasterySnapshot(dashboard.mastery);
            setObjectiveMasterySnapshot(dashboard.objectiveMastery ?? null);
            setLearningTasks(dashboard.learningTasks);
            setStudyActionExecutions(dashboard.studyActionExecutions);
            setStudyActionSummary(dashboard.studyActionSummary);
            setStudyActionGoal(dashboard.studyActionGoal);
            setEngagementSnapshot(dashboard.engagement);
            setGuardianAcceptance(dashboard.guardianAcceptance);
            setRepeatedCauseSnapshot(dashboard.repeatedCauseSnapshot);
            setRepeatedCauseTrends(dashboard.repeatedCauseTrends);
            setRepeatedCauseBaselineGoal(dashboard.repeatedCauseBaselineGoal);
            setRepeatedActionData(dashboard.repeatedAction);
            setRepeatedAlert(dashboard.repeatedAlert);
            setConsistencyAudit(dashboard.consistencyAudit);
            setAiMonitor(dashboard.aiMonitor);
            setSessionRecovery(dashboard.sessionRecovery);
            setDailyPracticePlan(dashboard.dailyPracticePlan);
            setActivityFeed(dashboard.activityFeed);
            setCalibrationSummary(dashboard.calibrationSummary ?? null);
            setProgressRewardSummary(dashboard.progressRewardSummary ?? null);
            setScaffoldFadingSummary(dashboard.scaffoldFadingSummary ?? null);
            setContentReviewQueue(reviewQueue);
        } catch (err) {
            console.error(err);
            setError(t.dashboard.loadError || 'Failed to load dashboard data.');
        } finally {
            setIsLoading(false);
        }
    }, [range, t.dashboard.loadError]);

    const handleContentReview = useCallback(async (question: CachedQuestion, decision: EducatorReviewDecision) => {
        const key = question.itemFamilyId || String(question.id || question.question);
        setReviewingContentKey(key);
        try {
            await reviewCachedQuestion({ question, decision });
            setContentReviewQueue(await getContentReviewQueue());
        } catch (err) {
            console.error(err);
            setError(isZh ? '内容审核保存失败，请重试。' : 'Could not save the content review. Please try again.');
        } finally {
            setReviewingContentKey(null);
        }
    }, [isZh]);

    useEffect(() => {
        if (!isOpen) return;
        loadData();
    }, [isOpen, loadData]);

    useEffect(() => {
        if (!isOpen) return;
        let cancelled = false;
        sharedLoadLearningEvents()
            .then((rows) => {
                if (!cancelled) setRecentLearningEvents(rows);
            })
            .catch((err) => {
                console.error(err);
                if (!cancelled) setRecentLearningEvents([]);
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, sharedLoadLearningEvents]);

    useEffect(() => {
        if (!isOpen) return;
        logGuardianDashboardEvent('panel_open').catch((err) => {
            console.error(err);
        });
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen || typeof window === 'undefined') return;
        const handleEvidenceUpdate = () => {
            loadData();
        };
        window.addEventListener('wordquest:learning-evidence-updated', handleEvidenceUpdate);
        return () => {
            window.removeEventListener('wordquest:learning-evidence-updated', handleEvidenceUpdate);
        };
    }, [isOpen, loadData]);

    useEffect(() => {
        if (isOpen) return;
        setExportSnapshotMounted(false);
    }, [isOpen]);

    const hasHistory = Boolean(snapshot && snapshot.records.length > 0);
    const dailyRows = snapshot?.daily ?? [];
    const skillRows = snapshot?.skills.slice(0, 5) ?? [];
    const recentMistakes = mistakes.slice(0, 5);
    const weeklyTaskRows = learningTasks.slice(0, 3);
    const primaryMistake = recentMistakes[0];
    const primaryDueCard = dueCards[0];
    const weakestSkill = skillRows[0];
    const dueStatus = primaryDueCard ? getMemoryStatus(primaryDueCard) : null;

    const averageAccuracy = Math.round((snapshot?.totals.accuracy || 0) * 100);
    const profileMasteryAverage = playerProfile
        ? Math.round((playerProfile.vocabMastery + playerProfile.grammarMastery + playerProfile.readingMastery) / 3)
        : null;
    const masteryAverage = objectiveMasterySnapshot && objectiveMasterySnapshot.byObjective.length > 0
        ? objectiveMasterySnapshot.averageScore
        : profileMasteryAverage ??
        (masterySnapshot && masterySnapshot.totalAttempts > 0
            ? Math.round((masterySnapshot.totalCorrect / masterySnapshot.totalAttempts) * 100)
            : averageAccuracy);
    const objectiveEvidenceRows = objectiveMasterySnapshot?.byObjective ?? [];
    const retainedObjectiveCount = objectiveEvidenceRows.filter((row) => row.evidenceStatus === 'retained').length;
    const qualifiedAttemptCount = objectiveEvidenceRows.reduce((sum, row) => sum + row.qualifiedAttempts, 0);
    const retainedObjectiveRate = objectiveEvidenceRows.length > 0
        ? Math.round((retainedObjectiveCount / objectiveEvidenceRows.length) * 100)
        : 0;
    const currentStreak = dailyFlameStatus?.streakDays ?? playerProfile?.dailyStreak ?? computeActivityStreak(dailyRows);
    const completedMissions = playerProfile?.lessonsCompleted ?? snapshot?.totals.missions ?? 0;
    const dailyFlameHelper = dailyFlameStatus
        ? (isZh
            ? `今日自选目标 ${dailyFlameStatus.dailyXpEarned}/${dailyFlameStatus.dailyXpGoal} XP`
            : `${dailyFlameStatus.dailyXpEarned}/${dailyFlameStatus.dailyXpGoal} XP optional goal`)
        : (isZh ? '暂无学习节奏记录' : 'No learning rhythm yet');
    const latestMission = snapshot?.records[0]?.levelTitle || (isZh ? '暂无任务' : 'No mission yet');
    const lastActiveLabel = snapshot?.totals.lastActive
        ? new Date(snapshot.totals.lastActive).toLocaleDateString()
        : (t.dashboard.noHistoryShort || 'No runs yet');

    const actionExecutionById = useMemo(() => {
        return studyActionExecutions.reduce((acc, row) => {
            const existing = acc[row.actionId];
            if (!existing || row.updatedAt >= existing.updatedAt) {
                acc[row.actionId] = row;
            }
            return acc;
        }, {} as Record<string, StudyActionExecution>);
    }, [studyActionExecutions]);
    const actionStatusById = useMemo(() => {
        return Object.entries(actionExecutionById).reduce((acc, [actionId, row]) => {
            acc[actionId] = row.status;
            return acc;
        }, {} as Record<string, StudyActionStatus>);
    }, [actionExecutionById]);

    const actionSummary = studyActionSummary ?? computeStudyActionExecutionSummaryFromRows(studyActionExecutions, 14);
    const repeatedGoal = repeatedCauseBaselineGoal ?? FALLBACK_REPEATED_GOAL;
    const repeatedAction = repeatedActionData ?? FALLBACK_REPEATED_ACTION;
    const dashboardDataStatus = !consistencyAudit
        ? 'insufficient'
        : consistencyAudit.overallStatus === 'warning'
            ? 'warning'
            : 'healthy';

    const handleStartTargetedReview = useCallback(() => {
        const pack = buildTargetedReviewPack({
            mistakes,
            focusCauseTag: repeatedAction.focusCauseTag,
            weakestSkillTag: weakestSkill?.skill,
            desiredCount: repeatedAction.recommendedQuestions
        });
        if (pack.monsters.length === 0) return;
        void logGuardianDashboardEvent('session_launch');
        startGame(pack.monsters.map((monster) => ({
            ...monster,
            sourceActionId: 'targeted_pack',
            sourceActionPriority: repeatedAction.status === 'not_met' ? 'urgent' : 'important',
            sourceActionEstimatedMinutes: Math.max(8, repeatedAction.recommendedQuestions * 2)
        })), `Targeted Review: ${repeatedAction.focusCauseTag || 'core_skills'}`, 'battle');
        setIsOpen(false);
    }, [mistakes, repeatedAction.focusCauseTag, repeatedAction.recommendedQuestions, repeatedAction.status, startGame, weakestSkill?.skill]);

    const handleStartSrsFocus = useCallback(() => {
        const reviewCards = dueCards.slice(0, Math.min(8, dueCards.length));
        if (reviewCards.length === 0) return;
        const monsters: Monster[] = reviewCards.map((card, idx) => {
            const options = card.options && card.options.length >= 2
                ? card.options
                : [card.question || 'Review item', 'Option B', 'Option C', 'Option D'];
            const safeIndex = card.correct_index >= 0 && card.correct_index < options.length ? card.correct_index : 0;
            const fallbackType: Monster['type'] = card.type === 'grammar' || card.type === 'reading' ? card.type : 'vocab';
            return {
                id: Number(card.id || Date.now() + idx),
                type: fallbackType,
                question: card.question || 'Review item',
                options,
                correct_index: safeIndex,
                explanation: card.explanation || 'Review the rule and recall actively.',
                hint: card.hint,
                skillTag: card.skillTag || `${fallbackType}_srs`,
                difficulty: 'medium',
                questionMode: card.questionMode || 'choice',
                correctAnswer: card.correctAnswer || options[safeIndex],
                learningObjectiveId: card.learningObjectiveId,
                sourceContextSpan: card.sourceContextSpan,
                sourceActionId: 'srs_focus',
                sourceActionPriority: srsDueCount >= 5 ? 'urgent' : 'important',
                sourceActionEstimatedMinutes: Math.max(6, Math.min(20, srsDueCount * 2))
            };
        });
        void logGuardianDashboardEvent('session_launch');
        startGame(monsters, `SRS Focus: ${reviewCards.length} cards`, 'srs');
        setIsOpen(false);
    }, [dueCards, srsDueCount, startGame]);

    const handleSetActionStatus = useCallback(async (
        actionId: string,
        status: StudyActionStatus,
        priority: StudyActionPriority,
        estimatedMinutes: number
    ) => {
        try {
            await upsertStudyActionExecution({
                actionId,
                status,
                priority,
                estimatedMinutes
            });
            await logGuardianDashboardEvent('action_marked');
            await loadData();
        } catch (err) {
            console.error(err);
        }
    }, [loadData]);

    const tonightActions = useMemo(
        () => buildTonightActions({
            isZh,
            primaryMistake,
            primaryDueCard,
            dueStatus,
            repeatedAction,
            repeatedCauseSnapshot,
            srsDueCount,
            hasDueCards: dueCards.length > 0,
            weeklyTaskRows,
            engagementSnapshot,
            actionExecutionById,
            onStartTargetedReview: handleStartTargetedReview,
            onStartSrsFocus: handleStartSrsFocus
        }),
        [
            actionExecutionById,
            dueCards.length,
            dueStatus,
            engagementSnapshot,
            handleStartSrsFocus,
            handleStartTargetedReview,
            isZh,
            primaryDueCard,
            primaryMistake,
            repeatedAction,
            repeatedCauseSnapshot,
            srsDueCount,
            weeklyTaskRows
        ]
    );

    const planSnapshot = useMemo(() => {
        return computeStudyPlanCompletionSnapshot(
            tonightActions.map((action) => ({
                id: action.id,
                title: action.title,
                estimatedMinutes: action.estimatedMinutes
            })),
            actionStatusById
        );
    }, [actionStatusById, tonightActions]);

    const learningEvents = useMemo(() => {
        return activityFeed.map((event) => ({
            ...localizeGuardianActivity(event, isZh),
            icon: activityIconForKind(event.kind)
        })) as Array<{
            id: string;
            icon: typeof CheckCircle2;
            tone: Tone;
            title: string;
            detail: string;
            meta: string;
        }>;
    }, [activityFeed, isZh]);

    // Which skills to coach first: the mastery rows, the open notebook rows, the mission skills and the recent
    // events the dashboard already holds, ranked by `educatorCoachingScripts`. The same picks feed the collapsible
    // card and the one-line takeaway on the printable Family Learning Note, so the two never disagree.
    const coachingSummary = useMemo<CoachingPrioritySummary>(() => ({
        history: snapshot,
        mistakes,
        objectiveMastery: objectiveMasterySnapshot,
        learningEvents: recentLearningEvents
    }), [snapshot, mistakes, objectiveMasterySnapshot, recentLearningEvents]);
    const coachingScripts = useMemo(() => selectPriorityCoachingScripts(coachingSummary), [coachingSummary]);
    const coachingSignals = useMemo(() => rankCoachingObjectives(coachingSummary), [coachingSummary]);

    const prepareExportSnapshot = useCallback(async () => {
        const nextTimestamp = Date.now();
        setExportGeneratedAt(nextTimestamp);
        setExportSnapshotMounted(true);
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            await new Promise<void>((resolve) => {
                window.requestAnimationFrame(() => resolve());
            });
        }
        return nextTimestamp;
    }, []);

    const handleExportImage = async () => {
        if (!hasHistory) return;
        setExporting('image');
        try {
            const generatedAt = await prepareExportSnapshot();
            if (!exportReportRef.current) return;
            await downloadNodeAsImage(
                exportReportRef.current,
                `word-quest-report-${range}d-${formatExportFileTimestamp(generatedAt)}.png`,
                { backgroundColor: '#f8fafc' }
            );
            await logGuardianDashboardEvent('report_export');
        } catch (err) {
            console.error(err);
        } finally {
            setExporting(null);
        }
    };

    const handleExportPdf = async () => {
        if (!hasHistory) return;
        setExporting('pdf');
        try {
            const generatedAt = await prepareExportSnapshot();
            if (!exportReportRef.current) return;
            openNodePrintView(
                exportReportRef.current,
                `Word Quest Progress Report ${formatExportFileTimestamp(generatedAt)}`
            );
            await logGuardianDashboardEvent('report_export');
        } finally {
            setExporting(null);
        }
    };

    const handleConfirmedExport = async () => {
        const exportType = pendingExport;
        setPendingExport(null);
        if (exportType === 'image') await handleExportImage();
        if (exportType === 'pdf') await handleExportPdf();
    };

    return (
        <>
            <button
                onClick={() => setIsOpen(true)}
                className="fixed bottom-4 right-4 z-40 grid h-12 w-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:scale-105"
                aria-label={t.dashboard.open}
            >
                <GraduationCap className="h-6 w-6" />
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 bg-slate-950/75 p-2 backdrop-blur-sm sm:p-4"
                        onClick={() => setIsOpen(false)}
                    >
                        {/* WCAG AA (Pedagogy V2 / P08): secondary labels use `text-slate-600` (7.6:1 on white,
                            7.2:1 on slate-50) instead of the old `text-slate-500` (4.5-4.8:1, borderline on tinted
                            panels). This dashboard is a fixed light slate/white surface in BOTH themes (it has no
                            `dark:` variants), so a `dark:text-slate-300` override would fall to ~1.5:1 here.
                            `data-light-surface="true"` (R08) makes that a guarantee instead of a convention: no `dark:`
                            utility inside this subtree can apply while the app is dark, and the theme tokens
                            (`--primary`, `--foreground`, `--muted-foreground`, `--border`, `--card`, ...) resolve
                            to the WCAG AA light values here, so a child panel using `text-primary` keeps 7:1 on
                            white instead of the dark theme's violet (about 4.4:1 on the tinted slate chips, the
                            R06 finding). */}
                        <motion.div
                            initial={{ scale: 0.98, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.98, opacity: 0 }}
                            data-light-surface="true"
                            data-testid="guardian-dashboard-surface"
                            className="mx-auto flex h-[calc(100vh-1rem)] w-full max-w-[1560px] overflow-hidden rounded-[28px] border border-slate-200 bg-slate-50 text-slate-950 shadow-2xl sm:h-[calc(100vh-2rem)]"
                            onClick={(event) => event.stopPropagation()}
                        >
                            <aside className="hidden w-72 shrink-0 flex-col border-r border-slate-200 bg-white p-5 lg:flex">
                                <div className="mb-8 flex items-center gap-3">
                                    <div className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/20">
                                        <BookOpen className="h-6 w-6" />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-black tracking-tight">Guardian Dashboard</h2>
                                        <p className="text-xs font-medium text-slate-600">AI Learning Companion</p>
                                    </div>
                                </div>

                                <nav className="space-y-1">
                                    {dashboardNavItems.map((item) => (
                                        <SidebarItem
                                            key={item.id}
                                            icon={item.icon}
                                            label={item.label}
                                            actionHint={item.actionHint}
                                            active={activeSection === item.id}
                                            onClick={() => scrollToSection(item.id)}
                                        />
                                    ))}
                                </nav>

                                <div className="mt-auto space-y-4">
                                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                        <div className="mb-3 flex items-center gap-2">
                                            <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-100 text-emerald-600">
                                                <CheckCircle2 className="h-4 w-4" />
                                            </span>
                                            <div>
                                                <p className="text-sm font-bold">{isZh ? '系统状态' : 'System Status'}</p>
                                                <p className={statusTextClass(aiMonitor?.status)}>{systemStatusLabel(aiMonitor?.status, isZh)}</p>
                                            </div>
                                        </div>
                                        <p className="text-xs text-slate-600">
                                            {isZh ? '最近更新' : 'Last updated'}: {new Date().toLocaleTimeString()}
                                        </p>
                                    </div>

                                    <div className="rounded-2xl border border-slate-200 bg-white p-4">
                                        <p className="mb-3 text-sm font-bold">{isZh ? '快捷操作' : 'Quick Actions'}</p>
                                        <div className="space-y-2">
                                            <button
                                                onClick={handleStartTargetedReview}
                                                className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold hover:border-blue-200 hover:bg-blue-50"
                                            >
                                                <span>{isZh ? '创建定向任务' : 'Create Mission'}</span>
                                                <Target className="h-4 w-4 text-blue-600" />
                                            </button>
                                            <button
                                                onClick={handleStartSrsFocus}
                                                disabled={dueCards.length === 0}
                                                className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold hover:border-blue-200 hover:bg-blue-50 disabled:opacity-50"
                                            >
                                                <span>{isZh ? '复习到期卡' : 'Review Cards'}</span>
                                                <BookOpen className="h-4 w-4 text-blue-600" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </aside>

                            <div className="flex min-w-0 flex-1 flex-col">
                                <header className="flex shrink-0 flex-col gap-4 border-b border-slate-200 bg-white px-4 py-4 md:flex-row md:items-center md:justify-between md:px-7">
                                    <div className="flex items-center gap-4">
                                        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-500">
                                            <Sparkles className="h-7 w-7" />
                                        </div>
                                        <div>
                                            <h1 className="text-2xl font-black tracking-tight md:text-3xl">
                                                {isZh ? '早上好，守护者！' : 'Good morning, Guardian!'}
                                            </h1>
                                            <p className="text-sm text-slate-600">
                                                {isZh ? '这是学习者今天和近期的关键学习证据。' : "Here's what's happening with your learners today."}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
                                            <CalendarDays className="h-4 w-4 text-slate-600" />
                                            <span>{range}d</span>
                                            <div className="ml-2 flex gap-1">
                                                {RANGE_OPTIONS.map((option) => (
                                                    <button
                                                        key={option}
                                                        onClick={() => setRange(option)}
                                                        aria-label={isZh ? `显示 ${option} 天数据` : `Show ${option} day range`}
                                                        className={`rounded-lg px-2 py-1 text-xs ${range === option ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-200'}`}
                                                    >
                                                        {option}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => scrollToSection(repeatedAlert?.active ? 'repeatedCause' : 'stability')}
                                            aria-label={isZh ? '查看仪表盘提醒' : 'View dashboard alerts'}
                                            className="relative grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white hover:bg-slate-50"
                                        >
                                            <Bell className="h-5 w-5 text-slate-600" />
                                            {repeatedAlert?.active && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-red-500" />}
                                        </button>
                                        <button
                                            onClick={() => setPendingExport('image')}
                                            disabled={!hasHistory || isLoading || exporting !== null}
                                            aria-describedby="report-export-privacy-summary"
                                            className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-50"
                                        >
                                            {exporting === 'image' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                                            {isZh ? '导出报告' : 'Export Report'}
                                        </button>
                                        <button
                                            onClick={() => setIsOpen(false)}
                                            aria-label="Close dashboard"
                                            className="grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white hover:bg-slate-100"
                                        >
                                            <X className="h-5 w-5 text-slate-600" />
                                        </button>
                                    </div>
                                </header>

                                <div ref={reportRef} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-4 md:p-7">
                                    {error && (
                                        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
                                            {error}
                                        </div>
                                    )}

                                    <div className="mb-4" role="tablist" aria-label={isZh ? '教育者工作区' : 'Educator workspace'} data-testid="educator-tabs">
                                        {(['overview', 'studio', 'classroom'] as const).map((tabId) => (
                                            <button
                                                key={tabId}
                                                type="button"
                                                role="tab"
                                                id={`educator-tab-${tabId}`}
                                                aria-selected={educatorTab === tabId}
                                                aria-controls={educatorTab === tabId ? `educator-panel-${tabId}` : undefined}
                                                tabIndex={educatorTab === tabId ? 0 : -1}
                                                onClick={() => setEducatorTab(tabId)}
                                                data-export-private="true"
                                                data-testid={`educator-tab-${tabId}`}
                                                className={`rounded-xl px-4 py-2 text-sm font-black ${educatorTab === tabId ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                                            >
                                                {t.adultCard.tabs[tabId]}
                                            </button>
                                        ))}
                                    </div>

                                    {educatorTab === 'studio' && (
                                        <div role="tabpanel" id="educator-panel-studio" aria-labelledby="educator-tab-studio" data-testid="educator-panel-studio">
                                            <EducatorPackStudio t={t} language={language} />
                                        </div>
                                    )}
                                    {educatorTab === 'classroom' && (
                                        <div role="tabpanel" id="educator-panel-classroom" aria-labelledby="educator-tab-classroom" data-testid="educator-panel-classroom">
                                            <ClassroomSummaryPanel t={t} language={language} />
                                        </div>
                                    )}

                                    <div role="tabpanel" id="educator-panel-overview" aria-labelledby="educator-tab-overview" hidden={educatorTab !== 'overview'} data-testid="educator-panel-overview">
                                    <AdultThreeQuestionsCard
                                        t={t}
                                        language={language}
                                        loadEvents={sharedLoadLearningEvents}
                                        masteryRows={objectiveMasterySnapshot?.byObjective}
                                        onLaunchStep={handleLaunchAdultStep}
                                        onExportReceipt={() => setEducatorTab('classroom')}
                                    />
                                    {/* V4 / R07: four-week trajectory + printable Family Learning Note, right under the three questions. */}
                                    <LongitudinalDigestCard
                                        t={t}
                                        language={language}
                                        loadEvents={sharedLoadLearningEvents}
                                        seatLabel={seatLabel}
                                        coachingScript={coachingScripts[0] ?? null}
                                        onNoteExported={() => { void logGuardianDashboardEvent('report_export'); }}
                                    />
                                    {/* 2-minute home & classroom coaching ideas for the skills above (and the same top pick on the note). */}
                                    <CoachingIdeasCard
                                        language={isZh ? 'zh' : 'en'}
                                        scripts={coachingScripts}
                                        signals={coachingSignals}
                                    />

                                    <section
                                        ref={registerSection('overview')}
                                        tabIndex={-1}
                                        aria-label={isZh ? '仪表盘总览' : 'Dashboard overview'}
                                        className="grid gap-4 outline-none sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5"
                                    >
                                        <KpiCard
                                            title={isZh ? '已保持目标' : 'Retained Objectives'}
                                            value={objectiveEvidenceRows.length > 0 ? `${retainedObjectiveCount}/${objectiveEvidenceRows.length}` : '--'}
                                            helper={isZh ? `${qualifiedAttemptCount} 次合格独立证据` : `${qualifiedAttemptCount} qualified independent attempts`}
                                            tone="blue"
                                            icon={LineChart}
                                            ringValue={retainedObjectiveRate}
                                            actionHint={isZh ? '打开掌握度证据' : 'Open mastery evidence'}
                                            onClick={() => scrollToSection('mastery')}
                                        />
                                        <KpiCard
                                            title={isZh ? '完成任务' : 'Missions Completed'}
                                            value={formatNumber(completedMissions)}
                                            helper={latestMission}
                                            tone="amber"
                                            icon={Trophy}
                                            actionHint={isZh ? '打开任务证据' : 'Open mission evidence'}
                                            onClick={() => scrollToSection('plan')}
                                        />
                                        <KpiCard
                                            title={isZh ? '已回答题目' : 'Questions Answered'}
                                            value={formatNumber(snapshot?.totals.total || 0)}
                                            helper={isZh ? `正确 ${snapshot?.totals.correct || 0}` : `${snapshot?.totals.correct || 0} correct`}
                                            tone="green"
                                            icon={HelpCircle}
                                            actionHint={isZh ? '打开答题证据' : 'Open question evidence'}
                                            onClick={() => scrollToSection('events')}
                                        />
                                        <KpiCard
                                            title={isZh ? '平均正确率' : 'Avg. Accuracy'}
                                            value={`${averageAccuracy}%`}
                                            helper={engagementSnapshot ? statusCopy(engagementSnapshot.dailyChallengeParticipation.status, isZh) : lastActiveLabel}
                                            tone="purple"
                                            icon={Target}
                                            actionHint={isZh ? '打开正确率证据' : 'Open accuracy evidence'}
                                            onClick={() => scrollToSection('trend')}
                                        />
                                        <KpiCard
                                            title={isZh ? '活跃学习日' : 'Active Days'}
                                            value={currentStreak}
                                            helper={dailyFlameHelper}
                                            tone="red"
                                            icon={CalendarDays}
                                            actionHint={isZh ? '打开学习节奏证据' : 'Open learning rhythm evidence'}
                                            onClick={() => scrollToSection('recommendations')}
                                        />
                                    </section>

                                    <section className="mt-4 grid gap-4 xl:grid-cols-2 2xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)_minmax(0,0.9fr)]">
                                        <Panel title={isZh ? '学习证据进展' : 'Learning Evidence Progress'} subtitle={isZh ? '独立、延迟与迁移证据分开呈现' : 'Independent, delayed, and transfer evidence shown separately'} icon={LineChart} sectionRef={registerSection('mastery')}>
                                            {objectiveEvidenceRows.length > 0 ? (
                                                <div className="space-y-3">
                                                    {objectiveEvidenceRows.slice(0, 6).map((row) => (
                                                        <ObjectiveEvidenceRow key={row.objectiveId} row={row} isZh={isZh} />
                                                    ))}
                                                </div>
                                            ) : (
                                                <EmptyState message={isZh ? '完成独立练习后，这里会显示证据进展。' : 'Evidence progress appears after independent practice.'} />
                                            )}
                                        </Panel>

                                        <Panel title={isZh ? '复习队列' : 'Review Queue'} subtitle={isZh ? '需要优先关注的复习项目' : 'Items that need attention'} icon={ShieldCheck} badge={String(srsDueCount)} sectionRef={registerSection('review')}>
                                            {dueCards.length > 0 ? (
                                                <div className="space-y-3">
                                                    {dueCards.slice(0, 4).map((card, index) => (
                                                        <ReviewQueueRow key={card.id || index} card={card} index={index} isZh={isZh} />
                                                    ))}
                                                </div>
                                            ) : (
                                                <EmptyState message={isZh ? '暂无到期复习卡。' : 'No due review cards.'} />
                                            )}
                                        </Panel>

                                        <Panel title={isZh ? '学习事件' : 'Learning Events'} subtitle={isZh ? '近期学习证据流' : 'Recent activity feed'} icon={Activity} sectionRef={registerSection('events')}>
                                            {scaffoldFadingSummary && scaffoldFadingSummary.answerCount > 0 && (
                                                <ScaffoldFadingEvidence summary={scaffoldFadingSummary} isZh={isZh} />
                                            )}
                                            {progressRewardSummary && progressRewardSummary.countedRewards > 0 && (
                                                <ProgressRewardEvidence summary={progressRewardSummary} isZh={isZh} />
                                            )}
                                            {calibrationSummary && calibrationSummary.ratedAnswers > 0 && (
                                                <CalibrationEvidence summary={calibrationSummary} isZh={isZh} />
                                            )}
                                            {learningEvents.length > 0 ? (
                                                <div className="space-y-4">
                                                    {learningEvents.map((event) => (
                                                        <TimelineRow key={event.id} {...event} />
                                                    ))}
                                                </div>
                                            ) : (
                                                <EmptyState message={isZh ? '暂无学习事件。' : 'No learning events yet.'} />
                                            )}
                                        </Panel>
                                    </section>

                                    <section className="mt-4 grid gap-4 xl:grid-cols-2 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.9fr)]">
                                        <Panel title={isZh ? '每周趋势' : 'Weekly Trend'} subtitle={isZh ? '正确率与任务量走势' : 'Accuracy and mission volume'} icon={BarChart3} sectionRef={registerSection('trend')}>
                                            <WeeklyTrend rows={dailyRows} isZh={isZh} />
                                        </Panel>

                                        <Panel title={isZh ? '守护者建议' : 'Guardian Recommendations'} subtitle={isZh ? '基于证据的今晚行动' : 'Personalized tips to help learners grow'} icon={Sparkles} sectionRef={registerSection('recommendations')}>
                                            {dailyPracticePlan && (
                                                <div className="mb-3 rounded-2xl border border-blue-100 bg-blue-50 p-3">
                                                    <div className="mb-2 flex items-center justify-between gap-3">
                                                        <p className="text-sm font-black text-blue-950">
                                                            {isZh ? '今日推荐依据' : 'Why This Plan'}
                                                        </p>
                                                        <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-blue-700">
                                                            {dailyPracticePlan.estimatedMinutes}m
                                                        </span>
                                                    </div>
                                                    <p className="text-xs leading-relaxed text-blue-800">
                                                        {practicePlanRationaleText(dailyPracticePlan, isZh)}
                                                    </p>
                                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                                        {dailyPracticePlan.evidence.slice(0, 3).map((row, index) => (
                                                            <span key={`${row.label}-${index}`} className="rounded-full bg-white px-2 py-1 text-[11px] font-semibold text-blue-700">
                                                                {practicePlanEvidenceLabel(row.label, isZh)}: {practicePlanEvidenceValue(row, isZh)}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                            <div className="space-y-3">
                                                {tonightActions.map((action) => (
                                                    <RecommendationRow
                                                        key={action.id}
                                                        action={action}
                                                        status={actionStatusById[action.id] || 'pending'}
                                                        onSetStatus={handleSetActionStatus}
                                                        isZh={isZh}
                                                    />
                                                ))}
                                            </div>
                                        </Panel>

                                        <Panel title={isZh ? 'AI 请求监控' : 'AI Request Monitor'} subtitle={isZh ? '来自本机的近期真实请求记录' : 'Recent local request telemetry'} icon={ShieldCheck} sectionRef={registerSection('stability')}>
                                            <div className="grid grid-cols-3 gap-2">
                                                <StabilityMetric
                                                    label={isZh ? 'AI 成功率' : 'AI Success'}
                                                    value={aiSuccessValue(aiMonitor)}
                                                    detail={aiSuccessDetail(aiMonitor, isZh)}
                                                    status={aiMonitor?.successRate.status || 'insufficient'}
                                                />
                                                <StabilityMetric
                                                    label={isZh ? '响应时间' : 'Response Time'}
                                                    value={aiLatencyValue(aiMonitor)}
                                                    detail={aiLatencyDetail(aiMonitor, isZh)}
                                                    status={aiMonitor?.status || 'insufficient'}
                                                />
                                                <StabilityMetric
                                                    label={isZh ? '重试压力' : 'Retry Pressure'}
                                                    value={aiRetryValue(aiMonitor)}
                                                    detail={aiRetryDetail(aiMonitor, isZh)}
                                                    status={aiRetryStatus(aiMonitor)}
                                                />
                                            </div>
                                            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_160px]">
                                                <div className="space-y-2 text-sm">
                                                    <ServiceRow label={isZh ? '本地题库' : 'Local question bank'} status="operational" isZh={isZh} />
                                                    <ServiceRow label={isZh ? 'AI 生成请求' : 'AI generation requests'} status={aiMonitor?.status || 'insufficient'} isZh={isZh} />
                                                    <ServiceRow label={isZh ? '数据一致性' : 'Dashboard data consistency'} status={dashboardDataStatus} isZh={isZh} />
                                                    <ServiceRow label={isZh ? '会话恢复' : 'Session recovery'} status={sessionRecovery?.status || 'insufficient'} isZh={isZh} />
                                                </div>
                                                <div className={`grid place-items-center rounded-2xl p-4 text-center ${statusPanelClass(aiMonitor?.status)}`}>
                                                    <ShieldCheck className={`mb-2 h-14 w-14 ${statusIconClass(aiMonitor?.status)}`} />
                                                    <p className="text-sm font-black text-slate-900">{systemStatusLabel(aiMonitor?.status, isZh)}</p>
                                                    <p className="text-xs leading-relaxed text-slate-600">{systemStatusDetail(aiMonitor, isZh)}</p>
                                                </div>
                                            </div>
                                        </Panel>
                                    </section>

                                    <section className="mt-4 grid gap-4 xl:grid-cols-[repeat(3,minmax(0,1fr))]">
                                        <Panel title={isZh ? 'AI 内容审核' : 'AI Content Review'} subtitle={isZh ? '批准后才可用于迁移或延迟测量' : 'Approval is required before transfer or delayed measurement'} icon={ShieldCheck} sectionRef={registerSection('contentReview')}>
                                            <ContentReviewQueue
                                                rows={contentReviewQueue}
                                                reviewingKey={reviewingContentKey}
                                                onReview={handleContentReview}
                                                isZh={isZh}
                                            />
                                        </Panel>

                                        <Panel title={isZh ? '计划执行' : 'Plan vs Completion'} subtitle={isZh ? '今晚建议执行回写' : 'Guardian action follow-through'} icon={CheckCircle2} sectionRef={registerSection('plan')}>
                                            <div className="grid grid-cols-3 gap-3">
                                                <MiniMetric label={isZh ? '计划' : 'Planned'} value={planSnapshot.totalActions} />
                                                <MiniMetric label={isZh ? '完成' : 'Done'} value={planSnapshot.completedActions} />
                                                <MiniMetric label={isZh ? '分钟' : 'Minutes'} value={`${planSnapshot.completedMinutes}/${planSnapshot.plannedMinutes}`} />
                                            </div>
                                            <p className="mt-3 text-xs text-slate-600">
                                                {isZh ? '建议执行率' : 'Execution rate'}: {formatPercent(actionSummary.executionRate)}
                                                {studyActionGoal ? ` · ${statusCopy(studyActionGoal.executionRate.status, isZh)}` : ''}
                                            </p>
                                        </Panel>

                                        <Panel title={isZh ? '重复错因目标' : 'Repeated-Cause Goal'} subtitle={isZh ? '对比基线是否下降 20%' : 'Baseline comparison for 20% reduction'} icon={Target} sectionRef={registerSection('repeatedCause')}>
                                            <div className="flex items-center justify-between gap-4">
                                                <div>
                                                    <p className="text-3xl font-black">{formatPercent(repeatedCauseSnapshot?.repeatRate || 0)}</p>
                                                    <p className="text-sm text-slate-600">
                                                        {repeatedCauseSnapshot
                                                            ? `${repeatedCauseSnapshot.repeatedMistakes}/${repeatedCauseSnapshot.taggedMistakes} tagged mistakes`
                                                            : (isZh ? '暂无样本' : 'No samples yet')}
                                                    </p>
                                                </div>
                                                <StatusPill status={repeatedGoal.overallStatus} isZh={isZh} />
                                            </div>
                                            {repeatedCauseTrends.length > 0 && (
                                                <div className="mt-3 space-y-2">
                                                    {repeatedCauseTrends.slice(0, 3).map((trend) => (
                                                        <div key={trend.windowDays} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                                                            <span>{trend.windowDays}d</span>
                                                            <span>{formatPercent(trend.current.repeatRate)}</span>
                                                            <span className={trendDeltaToneClass(trend.deltaRate)}>
                                                                {trend.deltaRate <= 0 ? '↓' : '↑'} {Math.abs(trend.deltaRate * 100).toFixed(1)}pp
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </Panel>

                                        <Panel title={isZh ? '监护人采纳' : 'Guardian Acceptance'} subtitle={isZh ? '面板周活与建议追踪' : 'Weekly usage and recommendation loop'} icon={Users} sectionRef={registerSection('acceptance')}>
                                            <MetricTile metric={guardianAcceptance?.weeklyActiveRate} label={isZh ? '周活跃率' : 'Weekly active'} isZh={isZh} />
                                            <MetricTile metric={engagementSnapshot?.nextDayRetention} label={isZh ? '次日留存' : 'Next-day retention'} isZh={isZh} />
                                        </Panel>
                                    </section>

                                    <DashboardExportBar
                                        t={t}
                                        isZh={isZh}
                                        hasHistory={hasHistory}
                                        isLoading={isLoading}
                                        isExporting={exporting !== null}
                                        onExportImage={() => setPendingExport('image')}
                                        onExportPdf={() => setPendingExport('pdf')}
                                        onRefresh={loadData}
                                    />
                                </div>
                                    </div>
                            </div>
                        </motion.div>
                        {hasHistory && exportSnapshotMounted && (
                            <div aria-hidden="true" className="pointer-events-none fixed left-[-12000px] top-0">
                                <ExportReportSnapshot
                                    reportRef={exportReportRef}
                                    isZh={isZh}
                                    range={range}
                                    generatedAt={exportGeneratedAt}
                                    masteryAverage={masteryAverage}
                                    qualifiedAttemptCount={qualifiedAttemptCount}
                                    completedMissions={completedMissions}
                                    totalQuestions={snapshot?.totals.total || 0}
                                    correctQuestions={snapshot?.totals.correct || 0}
                                    averageAccuracy={averageAccuracy}
                                    currentStreak={currentStreak}
                                    dailyFlameHelper={dailyFlameHelper}
                                    skillRows={skillRows}
                                    dueCards={dueCards}
                                    srsDueCount={srsDueCount}
                                    dailyRows={dailyRows}
                                    dailyPracticePlan={dailyPracticePlan}
                                    tonightActions={tonightActions}
                                    planSnapshot={planSnapshot}
                                    actionExecutionRate={actionSummary.executionRate}
                                    aiMonitor={aiMonitor}
                                    sessionRecovery={sessionRecovery}
                                />
                            </div>
                        )}
                        {pendingExport && (
                            <ReportExportPrivacyDialog
                                exportType={pendingExport}
                                isZh={isZh}
                                onCancel={() => setPendingExport(null)}
                                onConfirm={() => void handleConfirmedExport()}
                            />
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
