'use client';

/**
 * Presentational widgets for the Guardian Dashboard (extracted from `ParentDashboard.tsx`,
 * Pedagogy V2 / P14). Each widget is a pure function of its props: no data loading, no
 * thresholds and no privacy rules live here, so `ParentDashboard.tsx` only orchestrates state
 * and lays these out. Markup, copy, `data-*` hooks and ARIA attributes are unchanged.
 */

import {
    Activity,
    BookOpen,
    CheckCircle2,
    HelpCircle,
    Home,
    LineChart,
    Loader2,
    Sparkles,
    Target,
    Trophy,
    X
} from 'lucide-react';
import { getMemoryStatus } from '@/db/db';
import type {
    CachedQuestion,
    ContentReviewRecord,
    EngagementMetricRow,
    FSRSCard,
    ObjectiveMasteryAggregateSnapshot,
    StudyActionPriority,
    StudyActionStatus
} from '@/db/db';
import type { ScaffoldFadingSummary } from '@/lib/data/adaptiveScaffolding';
import type { EducatorReviewDecision } from '@/lib/data/contentReview';
import type { GuardianActivityKind } from '@/lib/data/guardianDashboard';
import type { DailyAccuracyRow } from '@/lib/data/history';
import type { LearningProgressRewardSummary } from '@/lib/data/learningProgressRewards';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import type { CalibrationSummary } from '@/lib/data/metacognitiveCalibration';
import {
    buildSparkPath,
    contentReviewStatusClass,
    contentReviewStatusLabel,
    formatPercent,
    formatSkillLabel,
    iconToneClass,
    metricStatusClass,
    priorityToneClass,
    serviceRowToneClasses,
    serviceStatusCopy,
    statusCopy,
    type Tone,
    type TonightActionItem
} from './dashboardFormatters';

/* ---------------------------------------------------------------------------------------------- */
/* Evidence callouts (Learning Events panel)                                                       */
/* ---------------------------------------------------------------------------------------------- */

/** Support-fading callout: accuracy, hint dependence and transfer evidence are read together. */
export function ScaffoldFadingEvidence({ summary, isZh }: { summary: ScaffoldFadingSummary; isZh: boolean; }) {
    return (
        <div className="mb-4 rounded-2xl border border-violet-200 bg-violet-50 p-3 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-black text-violet-950">
                    {isZh ? '支架淡出与迁移证据' : 'Support Fading & Transfer Evidence'}
                </p>
                <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-violet-700">
                    {isZh
                        ? `淡出 ${summary.fadedSteps} 次`
                        : `${summary.fadedSteps} fade step(s)`}
                </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MiniMetric
                    label={isZh ? '带支架练习' : 'Supported'}
                    value={summary.supportedAttempts}
                />
                <MiniMetric
                    label={isZh ? '提示使用' : 'Hints used'}
                    value={summary.hintUsedAnswers}
                />
                <MiniMetric
                    label={isZh ? '补救安排' : 'Repair steps'}
                    value={summary.repairSteps}
                />
                <MiniMetric
                    label={isZh ? '迁移证据' : 'Transfer'}
                    value={`${summary.transferCorrect}/${summary.transferAttempts}`}
                />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-violet-800">
                {isZh
                    ? '正确率、提示依赖和迁移证据需要一起解读；这些数据只用于支持下一步学习，不是能力排名或最终评价。'
                    : 'Accuracy, hint dependence, and transfer evidence must be read together. These signals support the next learning step; they are not rankings or final judgments.'}
            </p>
        </div>
    );
}

/** Progress-reward callout: rewards trace back only to local learning evidence. */
export function ProgressRewardEvidence({ summary, isZh }: { summary: LearningProgressRewardSummary; isZh: boolean; }) {
    return (
        <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-black text-emerald-950">
                    {isZh ? '学习进步奖励证据' : 'Learning Progress Reward Evidence'}
                </p>
                <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-emerald-700">
                    +{summary.totalXp} XP · +{summary.totalGold} Gold
                </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <MiniMetric
                    label={isZh ? '强学习证据' : 'Strong evidence'}
                    value={summary.strongEvidenceCount}
                />
                <MiniMetric
                    label={isZh ? '防刷保护' : 'Protected attempts'}
                    value={summary.protectedAttempts}
                />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-emerald-800">
                {isZh
                    ? '奖励只回溯到本机的复习、修复、独立提取和迁移证据；不作为掌握度、排名或最终评价。'
                    : 'Rewards trace back only to local review, repair, independent-recall, and transfer evidence; they are not mastery, ranking, or final judgments.'}
            </p>
        </div>
    );
}

/** Confidence-calibration callout: only used to choose what to review next. */
export function CalibrationEvidence({ summary, isZh }: { summary: CalibrationSummary; isZh: boolean; }) {
    return (
        <div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50 p-3 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-black text-blue-950">
                    {isZh ? '把握度校准信号' : 'Confidence Calibration Signals'}
                </p>
                <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-blue-700">
                    {isZh
                        ? `${summary.ratedAnswers} 次可选自评`
                        : `${summary.ratedAnswers} optional ratings`}
                </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <MiniMetric
                    label={isZh ? '高把握错误' : 'High-confidence errors'}
                    value={summary.highConfidenceErrors}
                />
                <MiniMetric
                    label={isZh ? '低把握正确' : 'Low-confidence correct'}
                    value={summary.lowConfidenceCorrect}
                />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-blue-800">
                {isZh
                    ? '仅用于选择复盘重点，不参与掌握度、排名或最终评价。'
                    : 'Used only to prioritize review; it does not affect mastery, ranking, or final judgments.'}
                </p>
            </div>
    );
}

/* ---------------------------------------------------------------------------------------------- */
/* Learning events timeline                                                                        */
/* ---------------------------------------------------------------------------------------------- */

export function activityIconForKind(kind: GuardianActivityKind): typeof CheckCircle2 {
    switch (kind) {
        case 'mission':
            return CheckCircle2;
        case 'answer':
            return HelpCircle;
        case 'session':
            return Activity;
        case 'hint':
            return Sparkles;
        case 'mistake':
            return Target;
        case 'task':
            return Trophy;
        default:
            return CheckCircle2;
    }
}

export function TimelineRow({
    icon: Icon,
    tone,
    title,
    detail,
    meta
}: {
    icon: typeof CheckCircle2;
    tone: Tone;
    title: string;
    detail: string;
    meta: string;
}) {
    const toneClass = iconToneClass(tone);
    return (
        <div className="relative flex gap-3">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${toneClass.bg} ${toneClass.text}`}>
                <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1 border-b border-slate-100 pb-3 last:border-0">
                <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-black text-slate-900">{title}</p>
                    <span className="shrink-0 text-xs font-semibold text-slate-600">{meta}</span>
                </div>
                <p className="mt-1 truncate text-xs text-slate-600">{detail}</p>
            </div>
        </div>
    );
}

export function WeeklyTrend({ rows, isZh }: { rows: DailyAccuracyRow[]; isZh: boolean; }) {
    if (rows.length === 0) return <EmptyState message={isZh ? '暂无每周趋势。' : 'No weekly trend yet.'} />;
    const accuracyPath = buildSparkPath(rows.map((row) => row.accuracy), 320, 130);
    const missionPath = buildSparkPath(rows.map((row) => row.missions), 320, 130);
    const labelStep = Math.max(1, Math.ceil(rows.length / 6));
    return (
        <div>
            <div className="mb-3 flex items-center justify-end gap-4 text-xs font-semibold">
                <span className="inline-flex items-center gap-1 text-blue-700"><span className="h-2 w-2 rounded-full bg-blue-600" /> {isZh ? '正确率' : 'Accuracy'}</span>
                <span className="inline-flex items-center gap-1 text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" /> {isZh ? '任务数' : 'Missions'}</span>
            </div>
            <svg viewBox="0 0 360 170" className="h-48 w-full overflow-visible">
                {[0, 1, 2, 3].map((line) => (
                    <line key={line} x1="28" x2="344" y1={24 + line * 36} y2={24 + line * 36} stroke="#e2e8f0" strokeWidth="1" />
                ))}
                <path d={`${accuracyPath} L 344 148 L 28 148 Z`} fill="rgba(37, 99, 235, 0.08)" />
                <path d={accuracyPath} fill="none" stroke="#2563eb" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
                <path d={missionPath} fill="none" stroke="#10b981" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
                {rows.map((row, index) => {
                    const shouldShowLabel = index === 0 ||
                        index === rows.length - 1 ||
                        (index % labelStep === 0 && index < rows.length - labelStep);
                    if (!shouldShowLabel) return null;
                    const x = 28 + (index / Math.max(1, rows.length - 1)) * 316;
                    return (
                        <text key={row.date} x={x} y="166" textAnchor="middle" className="fill-slate-500 text-[10px] font-semibold">
                            {row.label}
                        </text>
                    );
                })}
            </svg>
        </div>
    );
}

/* ---------------------------------------------------------------------------------------------- */
/* Guardian recommendations                                                                        */
/* ---------------------------------------------------------------------------------------------- */

export function RecommendationRow({
    action,
    status,
    onSetStatus,
    isZh
}: {
    action: TonightActionItem;
    status: StudyActionStatus;
    onSetStatus: (actionId: string, status: StudyActionStatus, priority: StudyActionPriority, estimatedMinutes: number) => void;
    isZh: boolean;
}) {
    return (
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
            <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700" aria-hidden="true">
                    <Target className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-black text-slate-900">{action.title}</p>
                        <PriorityBadge priority={action.priority} />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{action.description}</p>
                    <p className="mt-2 text-xs font-semibold text-slate-600">{action.evidence}</p>
                    <div className="mt-2 grid gap-1 rounded-xl bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-100">
                        <p><span className="font-black text-slate-800">{isZh ? '预期效果' : 'Expected impact'}:</span> {action.expectedImpact}</p>
                        <p><span className="font-black text-slate-800">{isZh ? '完成后追踪' : 'Follow-up'}:</span> {action.followUp}</p>
                        {action.resultAfterCompletion && (
                            <p><span className="font-black text-slate-800">{isZh ? '完成后结果' : 'Result after completion'}:</span> {action.resultAfterCompletion}</p>
                        )}
                    </div>
                    {/* Each button is named by the text it shows, with the recommendation's title appended as
                        screen-reader-only text. They used to carry `aria-label="Start <title>"` alone, which hid a
                        visible "Launch" from the accessible name (serious axe `label-content-name-mismatch`,
                        WCAG 2.5.3; Classroom Ecosystem V4 / R10, caught by the dashboard's label-in-name unit
                        test — axe never saw it because these rows sit below the panel's fold). */}
                    <div className="mt-3 flex flex-wrap gap-2">
                        {action.ctaLabel && action.onCta && (
                            <button
                                type="button"
                                onClick={action.onCta}
                                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-black text-white hover:bg-blue-700"
                            >
                                {action.ctaLabel}
                                <span className="sr-only">{` · ${action.title}`}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => onSetStatus(action.id, 'completed', action.priority, action.estimatedMinutes)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-black ${status === 'completed' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}
                        >
                            {isZh ? '完成' : 'Done'}
                            <span className="sr-only">{` · ${action.title}`}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => onSetStatus(action.id, 'skipped', action.priority, action.estimatedMinutes)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-black ${status === 'skipped' ? 'bg-slate-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}
                        >
                            {isZh ? '跳过' : 'Skip'}
                            <span className="sr-only">{` · ${action.title}`}</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function PriorityBadge({ priority }: { priority: StudyActionPriority; }) {
    const classes = priority === 'urgent'
        ? 'bg-red-50 text-red-700'
        : priority === 'important'
            ? 'bg-amber-50 text-amber-700'
            : 'bg-blue-50 text-blue-700';
    return <span className={`rounded-full px-2 py-1 text-[11px] font-black uppercase ${classes}`}>{priority}</span>;
}

export function StatusPill({ status, isZh }: { status: 'passed' | 'not_met' | 'insufficient'; isZh: boolean; }) {
    const classes = status === 'passed'
        ? 'bg-emerald-50 text-emerald-700'
        : status === 'not_met'
            ? 'bg-red-50 text-red-700'
            : 'bg-slate-100 text-slate-600';
    return <span className={`rounded-full px-3 py-1 text-xs font-black ${classes}`}>{statusCopy(status, isZh)}</span>;
}

/* ---------------------------------------------------------------------------------------------- */
/* Mastery, review queue and plan panels                                                           */
/* ---------------------------------------------------------------------------------------------- */

export function ObjectiveEvidenceRow({
    row,
    isZh
}: {
    row: ObjectiveMasteryAggregateSnapshot['byObjective'][number];
    isZh: boolean;
}) {
    const statusLabel = row.evidenceStatus === 'retained'
        ? (isZh ? '已保持' : 'Retained')
        : row.evidenceStatus === 'developing'
            ? (isZh ? '证据积累中' : 'Developing')
            : (isZh ? '样本不足' : 'Insufficient evidence');
    const statusClass = row.evidenceStatus === 'retained'
        ? 'bg-emerald-100 text-emerald-800'
        : row.evidenceStatus === 'developing'
            ? 'bg-blue-100 text-blue-800'
            : 'bg-amber-100 text-amber-900';
    return (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-left">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <p className="text-sm font-black text-slate-900">{objectiveTitle(row.objectiveId, isZh ? 'zh' : 'en')}</p>
                    <p className="mt-1 text-xs text-slate-600">
                        {isZh ? '证据分数' : 'Evidence score'}: {row.qualifiedAttempts >= 3 ? `${row.score}%` : '--'} · {isZh ? '合格样本' : 'qualified'} {row.qualifiedAttempts}
                    </p>
                </div>
                <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${statusClass}`}>{statusLabel}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
                <MiniMetric label={isZh ? '独立' : 'Independent'} value={row.independentAttempts} />
                <MiniMetric label={isZh ? '延迟' : 'Delayed'} value={row.delayedProbeAttempts} />
                <MiniMetric label={isZh ? '迁移' : 'Transfer'} value={row.transferAttempts} />
            </div>
        </div>
    );
}

export function ReviewQueueRow({ card, index, isZh }: { card: FSRSCard; index: number; isZh: boolean; }) {
    const status = getMemoryStatus(card);
    const priority = index === 0 ? 'High' : index < 3 ? 'Medium' : 'Low';
    const priorityLabel = isZh
        ? (priority === 'High' ? '高' : priority === 'Medium' ? '中' : '低')
        : priority;
    const tone = priority === 'High' ? 'red' : priority === 'Medium' ? 'amber' : 'blue';
    return (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconToneClass(tone).bg} ${iconToneClass(tone).text}`}>
                <BookOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black text-slate-900">{formatSkillLabel(card.skillTag || card.type || 'review', isZh)}</p>
                <p className="truncate text-xs text-slate-600">{card.question}</p>
            </div>
            <div className="shrink-0 text-right">
                <span className={`rounded-full px-2.5 py-1 text-xs font-black ${priorityToneClass(priority)}`}>{priorityLabel}</span>
                <p className="mt-1 text-xs text-slate-600">{isZh ? status.statusText.zh : status.statusText.en}</p>
            </div>
        </div>
    );
}

export function MiniMetric({ label, value }: { label: string; value: string | number; }) {
    return (
        <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-bold text-slate-600">{label}</p>
            <p className="mt-1 text-xl font-black text-slate-950">{value}</p>
        </div>
    );
}

export function MetricTile({ metric, label, isZh }: { metric?: EngagementMetricRow; label: string; isZh: boolean; }) {
    return (
        <div className="mt-3 rounded-xl bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-black text-slate-900">{label}</p>
                <span className={`text-xs font-black ${metricStatusClass(metric?.status)}`}>{statusCopy(metric?.status || 'insufficient', isZh)}</span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
                {isZh ? '当前' : 'Current'}: {formatPercent(metric?.currentRate || 0)} · {isZh ? '上期' : 'Prev'}: {formatPercent(metric?.previousRate || 0)}
            </p>
        </div>
    );
}

export function EmptyState({ message }: { message: string; }) {
    return (
        <div className="grid min-h-[120px] place-items-center rounded-2xl bg-slate-50 text-center text-sm font-medium text-slate-600">
            <div>
                <LineChart className="mx-auto mb-2 h-6 w-6" />
                <p>{message}</p>
            </div>
        </div>
    );
}

export function MasteryRing({ value }: { value: number; }) {
    const safe = Math.max(0, Math.min(100, value));
    const circumference = 2 * Math.PI * 22;
    const offset = circumference - (safe / 100) * circumference;
    return (
        <div className="relative h-16 w-16 shrink-0">
            <svg viewBox="0 0 56 56" className="h-16 w-16 rotate-[-90deg]">
                <circle cx="28" cy="28" r="22" stroke="#dbeafe" strokeWidth="7" fill="none" />
                <circle
                    cx="28"
                    cy="28"
                    r="22"
                    stroke="#2563eb"
                    strokeWidth="7"
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                />
            </svg>
            <span className="absolute inset-0 grid place-items-center text-sm font-black text-blue-700">{safe}%</span>
        </div>
    );
}

/* ---------------------------------------------------------------------------------------------- */
/* AI request monitor and service status                                                           */
/* ---------------------------------------------------------------------------------------------- */

export function StabilityMetric({
    label,
    value,
    detail,
    status
}: {
    label: string;
    value: string;
    detail: string;
    status: string;
}) {
    const tone = metricStatusClass(status);
    return (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-bold text-slate-600">{label}</p>
            <p className={`mt-1 text-lg font-black ${tone}`}>{value}</p>
            <p className="mt-2 min-h-8 text-[11px] font-semibold leading-snug text-slate-600">{detail}</p>
        </div>
    );
}

export function ServiceRow({ label, status, isZh }: { label: string; status: string; isZh: boolean; }) {
    const { icon: iconClass, text: textClass } = serviceRowToneClasses(status);
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                <CheckCircle2 className={`h-4 w-4 ${iconClass}`} />
                {label}
            </span>
            <span className={`text-xs font-black ${textClass}`}>
                {serviceStatusCopy(status, isZh)}
            </span>
        </div>
    );
}

/* ---------------------------------------------------------------------------------------------- */
/* Content review queue                                                                            */
/* ---------------------------------------------------------------------------------------------- */

export function ContentReviewQueue({
    rows,
    reviewingKey,
    onReview,
    isZh
}: {
    rows: Array<{ question: CachedQuestion; review?: ContentReviewRecord }>;
    reviewingKey: string | null;
    onReview: (question: CachedQuestion, decision: EducatorReviewDecision) => void;
    isZh: boolean;
}) {
    const visibleRows = [...rows]
        .sort((a, b) => Number(Boolean(a.review)) - Number(Boolean(b.review)))
        .slice(0, 4);
    if (visibleRows.length === 0) {
        return <EmptyState message={isZh ? '暂无待审核的 AI 题目。受控本地题库已通过系统检查。' : 'No AI items are waiting. The controlled local pack has passed system checks.'} />;
    }

    return (
        <div className="space-y-3">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                {isZh
                    ? '请核对目标、语境、唯一答案和语言适切性。批准不代表学习者已掌握，只允许该题进入迁移/保持测量候选。'
                    : 'Check the objective, context, single answer, and language fit. Approval does not mean mastery; it only makes the item eligible for transfer or retention measurement.'}
            </div>
            {visibleRows.map(({ question, review }) => {
                const key = question.itemFamilyId || String(question.id || question.question);
                const busy = reviewingKey === key;
                const status = review?.status || question.reviewerStatus || 'unreviewed';
                return (
                    <article key={key} className="rounded-2xl border border-slate-200 bg-white p-3 text-left">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="min-w-0 flex-1 text-sm font-bold leading-relaxed text-slate-900">{question.question}</p>
                            <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${contentReviewStatusClass(status)}`}>
                                {contentReviewStatusLabel(status, isZh)}
                            </span>
                        </div>
                        <div className="mt-2 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                            <p><span className="font-bold text-slate-800">{isZh ? '目标' : 'Objective'}:</span> {objectiveTitle(question.learningObjectiveId, isZh ? 'zh' : 'en')}</p>
                            <p><span className="font-bold text-slate-800">{isZh ? '答案' : 'Answer'}:</span> {question.options[question.correct_index] || question.correctAnswer}</p>
                        </div>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            <button
                                type="button"
                                onClick={() => onReview(question, 'educator-approved')}
                                disabled={busy}
                                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                                {isZh ? '批准用于测量' : 'Approve for measurement'}
                            </button>
                            <button
                                type="button"
                                onClick={() => onReview(question, 'rejected')}
                                disabled={busy}
                                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 text-sm font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                                <X className="h-4 w-4" />
                                {isZh ? '拒绝' : 'Reject'}
                            </button>
                        </div>
                    </article>
                );
            })}
        </div>
    );
}

/* ---------------------------------------------------------------------------------------------- */
/* Shell widgets: navigation, KPI cards, panels, empty states                                      */
/* ---------------------------------------------------------------------------------------------- */

/**
 * `actionHint` describes what a press does ("Open Overview insights"). It is appended to the name as
 * screen-reader-only text instead of replacing it through `aria-label`: the visible label must lead
 * the accessible name (WCAG 2.5.3 Label in Name), so a voice-control user who says "Overview" hits
 * the control they see (Classroom Ecosystem V4 / R10, found by the dashboard's label-in-name audit).
 */
export function SidebarItem({
    icon: Icon,
    label,
    actionHint,
    active = false,
    onClick
}: {
    icon: typeof Home;
    label: string;
    actionHint: string;
    active?: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-current={active ? 'true' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors ${active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
        >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
            <span className="sr-only">{` · ${actionHint}`}</span>
        </button>
    );
}

/**
 * A KPI card that opens a section is one button whose accessible name is its own visible text
 * (title, value, helper) followed by a screen-reader-only `actionHint`. It used to carry
 * `aria-label="Open mastery evidence"` alone, which hid the visible text from the name — a serious
 * axe `label-content-name-mismatch` (WCAG 2.5.3) once a card showed real values
 * (Classroom Ecosystem V4 / R10, found by the dashboard's label-in-name audit).
 */
export function KpiCard({
    title,
    value,
    helper,
    icon: Icon,
    tone,
    ringValue,
    actionHint,
    onClick
}: {
    title: string;
    value: string | number;
    helper: string;
    icon: typeof LineChart;
    tone: Tone;
    ringValue?: number;
    actionHint?: string;
    onClick?: () => void;
}) {
    const toneClass = iconToneClass(tone);
    const content = (
        <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
                <p className="text-sm font-bold text-slate-700">{title}</p>
                <p className="mt-3 text-3xl font-black tracking-tight text-slate-950">{value}</p>
                <p className="mt-2 text-xs font-medium leading-snug text-slate-600">{helper}</p>
            </div>
            {typeof ringValue === 'number' ? (
                <MasteryRing value={ringValue} />
            ) : (
                <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${toneClass.bg} ${toneClass.text}`}>
                    <Icon className="h-7 w-7" aria-hidden="true" />
                </div>
            )}
        </div>
    );

    if (onClick) {
        return (
            <button
                type="button"
                onClick={onClick}
                className="min-h-[124px] min-w-0 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
                {content}
                {actionHint && <span className="sr-only">{` · ${actionHint}`}</span>}
            </button>
        );
    }

    return (
        <div className="min-h-[124px] min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            {content}
        </div>
    );
}

export function Panel({
    title,
    subtitle,
    icon: Icon,
    badge,
    sectionRef,
    children
}: {
    title: string;
    subtitle: string;
    icon: typeof LineChart;
    badge?: string;
    sectionRef?: (node: HTMLElement | null) => void;
    children: React.ReactNode;
}) {
    return (
        <section
            ref={sectionRef}
            tabIndex={sectionRef ? -1 : undefined}
            aria-label={title}
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        >
            <header className="mb-4 flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                        <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                        <h3 className="break-words font-black leading-tight tracking-tight text-slate-950">{title}</h3>
                        <p className="break-words text-sm leading-snug text-slate-600">{subtitle}</p>
                    </div>
                </div>
                {badge && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-black text-blue-700">{badge}</span>
                )}
            </header>
            {children}
        </section>
    );
}
