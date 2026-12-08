'use client';

/**
 * Privacy-minimised report export for the Guardian Dashboard (extracted from
 * `ParentDashboard.tsx`, Pedagogy V2 / P14).
 *
 * `ReportExportPrivacyDialog` gates both export paths behind an explicit acknowledgement, and
 * `ExportReportSnapshot` is the off-screen DOM that is captured as PNG or opened in the print
 * view. The snapshot renders aggregate metrics and controlled learning categories only: source
 * text, questions, answers, mistake text and task titles never reach it. The layout, copy,
 * `data-testid` and ARIA hooks are unchanged from the monolith.
 */

import { useState } from 'react';
import {
    Activity,
    BarChart3,
    BookOpen,
    CalendarDays,
    CheckCircle2,
    Download,
    HelpCircle,
    LineChart,
    Printer,
    RefreshCw,
    ShieldCheck,
    Sparkles,
    Target,
    Trophy
} from 'lucide-react';
import type { translations } from '@/lib/translations';
import { getMemoryStatus } from '@/db/db';
import type { AIRequestMonitorSnapshot, FSRSCard, SessionRecoverySnapshot } from '@/db/db';
import type { DailyAccuracyRow, SkillAccuracyRow } from '@/lib/data/history';
import type { PracticePlan } from '@/lib/data/dailyPracticePlan';
import {
    aiLatencyDetail,
    aiLatencyValue,
    aiSuccessDetail,
    aiSuccessValue,
    exportActionDescription,
    exportObjectiveLabel,
    exportPracticeEvidenceValue,
    formatNumber,
    formatPercent,
    formatReportTimestamp,
    getLocalTimeZoneLabel,
    iconToneClass,
    metricStatusClass,
    practicePlanEvidenceLabel,
    priorityToneClass,
    progressToneClass,
    serviceStatusCopy,
    statusPanelClass,
    systemStatusDetail,
    systemStatusLabel,
    type RangeOption,
    type TonightActionItem,
    type Tone
} from './dashboardFormatters';
import { PriorityBadge } from './DashboardWidgets';

export function ReportExportPrivacyDialog({
    exportType,
    isZh,
    onCancel,
    onConfirm
}: {
    exportType: 'image' | 'pdf';
    isZh: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}) {
    const [acknowledged, setAcknowledged] = useState(false);
    const actionLabel = exportType === 'image'
        ? (isZh ? '创建 PNG 报告' : 'Create PNG report')
        : (isZh ? '打开打印 / PDF' : 'Open print / PDF');

    return (
        <div
            className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/70 p-4"
            onClick={onCancel}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="report-export-privacy-title"
                className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 text-slate-950 shadow-2xl"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-start gap-3">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700">
                        <ShieldCheck className="h-6 w-6" />
                    </div>
                    <div>
                        <h2 id="report-export-privacy-title" className="text-xl font-black">
                            {isZh ? '确认报告导出隐私' : 'Confirm report export privacy'}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600">
                            {isZh
                                ? '这不是完整学习数据备份。报告经过少披露处理，但下载或打印后的文件可以被复制、同步或公开分享。'
                                : 'This is not a full learning-data backup. The report is privacy-minimized, but a downloaded or printed file can still be copied, synced, or shared publicly.'}
                        </p>
                    </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
                        <p className="font-black text-emerald-900">{isZh ? '包含' : 'Included'}</p>
                        <p className="mt-1 leading-relaxed text-emerald-800">
                            {isZh ? '聚合掌握度、正确率、数量、复习状态和受控学习分类。' : 'Aggregate mastery, accuracy, counts, review status, and controlled learning categories.'}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm">
                        <p className="font-black text-blue-900">{isZh ? '已排除' : 'Excluded'}</p>
                        <p className="mt-1 leading-relaxed text-blue-800">
                            {isZh ? '原文、题目、答案、错题、任务标题、自由文本和凭据。' : 'Source text, questions, answers, mistakes, titles, free text, and credentials.'}
                        </p>
                    </div>
                </div>

                <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4 text-sm font-semibold text-slate-700">
                    <input
                        type="checkbox"
                        checked={acknowledged}
                        onChange={(event) => setAcknowledged(event.target.checked)}
                        className="mt-0.5 h-4 w-4"
                    />
                    <span>
                        {isZh
                            ? '我知道文件将离开浏览器本地存储，并会在分享前检查其中是否仍有隐私信息。'
                            : 'I understand this file leaves browser-local storage, and I will review it for private information before sharing.'}
                    </span>
                </label>

                <div className="mt-5 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700"
                    >
                        {isZh ? '取消' : 'Cancel'}
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={!acknowledged}
                        className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {actionLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

export function ExportReportSnapshot({
    reportRef,
    isZh,
    range,
    generatedAt,
    masteryAverage,
    qualifiedAttemptCount,
    completedMissions,
    totalQuestions,
    correctQuestions,
    averageAccuracy,
    currentStreak,
    dailyFlameHelper,
    skillRows,
    dueCards,
    srsDueCount,
    dailyRows,
    dailyPracticePlan,
    tonightActions,
    planSnapshot,
    actionExecutionRate,
    aiMonitor,
    sessionRecovery
}: {
    reportRef: React.RefObject<HTMLDivElement | null>;
    isZh: boolean;
    range: RangeOption;
    generatedAt: number;
    masteryAverage: number;
    qualifiedAttemptCount: number;
    completedMissions: number;
    totalQuestions: number;
    correctQuestions: number;
    averageAccuracy: number;
    currentStreak: number;
    dailyFlameHelper: string;
    skillRows: SkillAccuracyRow[];
    dueCards: FSRSCard[];
    srsDueCount: number;
    dailyRows: DailyAccuracyRow[];
    dailyPracticePlan: PracticePlan | null;
    tonightActions: TonightActionItem[];
    planSnapshot: {
        totalActions: number;
        completedActions: number;
        plannedMinutes: number;
        completedMinutes: number;
    };
    actionExecutionRate: number;
    aiMonitor: AIRequestMonitorSnapshot | null;
    sessionRecovery: SessionRecoverySnapshot | null;
}) {
    const rangeLabel = isZh ? `最近 ${range} 天` : `Last ${range} days`;
    const generatedLabel = isZh
        ? `生成时间：${formatReportTimestamp(generatedAt, isZh)}`
        : `Generated: ${formatReportTimestamp(generatedAt, isZh)}`;
    const timezoneLabel = getLocalTimeZoneLabel(isZh);
    const visibleSkills = skillRows.slice(0, 5);
    const visibleDueCards = dueCards.slice(0, 4);
    const visibleActions = tonightActions.slice(0, 3);

    return (
        <div
            ref={reportRef}
            data-testid="guardian-export-report"
            className="w-[1180px] bg-slate-50 p-8 text-slate-950"
        >
            <div className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm">
                <header className="border-b border-slate-200 bg-white p-8">
                    <div className="flex items-start justify-between gap-8">
                        <div>
                            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-black uppercase tracking-[0.18em] text-blue-700">
                                <ShieldCheck className="h-4 w-4" />
                                {isZh ? '学习证据报告' : 'Learning Evidence Report'}
                            </div>
                            <h1 className="text-4xl font-black tracking-tight text-slate-950">
                                {isZh ? 'Word Quest 学习报告' : 'Word Quest Progress Report'}
                            </h1>
                            <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-600">
                                {isZh
                                    ? '基于本机学习记录、复习队列和任务执行情况生成，用于快速判断今天最需要关注的学习证据。'
                                    : 'Generated from local learning records, review queue, and action follow-through so the report reflects current learner evidence.'}
                            </p>
                        </div>
                        <div className="min-w-[260px] rounded-2xl border border-slate-200 bg-slate-50 p-4 text-right">
                            <p className="text-sm font-black text-slate-900">{rangeLabel}</p>
                            <p className="mt-2 text-xs font-semibold text-slate-600">{generatedLabel}</p>
                            <p className="mt-1 text-xs font-semibold text-slate-600">{timezoneLabel}</p>
                        </div>
                    </div>
                </header>

                <main className="space-y-6 p-8">
                    <section className="grid grid-cols-5 gap-4">
                        <ExportStatCard
                            label={isZh ? '目标证据分数' : 'Objective Evidence'}
                            value={qualifiedAttemptCount >= 3 ? `${masteryAverage}%` : '--'}
                            helper={isZh ? `${qualifiedAttemptCount} 次合格证据 · 仅作支持信息` : `${qualifiedAttemptCount} qualified attempts · support evidence only`}
                            icon={LineChart}
                            tone="blue"
                        />
                        <ExportStatCard
                            label={isZh ? '完成任务' : 'Missions'}
                            value={formatNumber(completedMissions)}
                            helper={isZh ? '仅导出任务数量，不包含任务标题' : 'Mission titles are excluded from exports'}
                            icon={Trophy}
                            tone="amber"
                        />
                        <ExportStatCard
                            label={isZh ? '已答题目' : 'Questions'}
                            value={formatNumber(totalQuestions)}
                            helper={isZh ? `正确 ${correctQuestions}` : `${correctQuestions} correct`}
                            icon={HelpCircle}
                            tone="green"
                        />
                        <ExportStatCard
                            label={isZh ? '平均正确率' : 'Avg. Accuracy'}
                            value={`${averageAccuracy}%`}
                            helper={totalQuestions > 0 ? `${correctQuestions}/${totalQuestions}` : (isZh ? '暂无样本' : 'No samples')}
                            icon={Target}
                            tone="purple"
                        />
                        <ExportStatCard
                            label={isZh ? '活跃学习日' : 'Active Days'}
                            value={currentStreak}
                            helper={dailyFlameHelper}
                            icon={CalendarDays}
                            tone="red"
                        />
                    </section>

                    <section className="grid grid-cols-[1fr_1fr] gap-6">
                        <ExportSection
                            title={isZh ? '按技能练习正确率' : 'Practice Accuracy by Skill'}
                            subtitle={isZh ? '仅描述练习表现，不等同于掌握结论' : 'Describes practice performance; it is not a mastery verdict'}
                            icon={LineChart}
                        >
                            {visibleSkills.length > 0 ? (
                                <div className="space-y-3">
                                    {visibleSkills.map((skill, index) => (
                                        <ExportSkillRow
                                            key={`${skill.skill}-${index}`}
                                            row={skill}
                                            tone={progressTones[index % progressTones.length]}
                                            isZh={isZh}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <ExportEmptyLine message={isZh ? '暂无技能数据' : 'No skill data yet'} />
                            )}
                        </ExportSection>

                        <ExportSection
                            title={isZh ? '复习队列' : 'Review Queue'}
                            subtitle={isZh ? '优先复习项目' : 'Items that need attention first'}
                            icon={ShieldCheck}
                            badge={`${srsDueCount}`}
                        >
                            {visibleDueCards.length > 0 ? (
                                <div className="space-y-3">
                                    {visibleDueCards.map((card, index) => (
                                        <ExportReviewRow
                                            key={`${card.id || card.questionHash || card.question}-${index}`}
                                            card={card}
                                            index={index}
                                            isZh={isZh}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <ExportEmptyLine message={isZh ? '暂无到期复习卡' : 'No due review cards'} />
                            )}
                        </ExportSection>
                    </section>

                    <section className="grid grid-cols-[1.05fr_0.95fr] gap-6">
                        <ExportSection
                            title={isZh ? '近期趋势' : 'Recent Trend'}
                            subtitle={isZh ? '正确率与任务量' : 'Accuracy and mission volume'}
                            icon={BarChart3}
                        >
                            <ExportDailyTrend rows={dailyRows} isZh={isZh} />
                        </ExportSection>

                        <ExportSection
                            title={isZh ? '今晚建议' : 'Recommended Next Actions'}
                            subtitle={isZh ? '基于本机聚合证据生成；原题和原文不导出' : 'Based on aggregate local evidence; source text and questions are excluded'}
                            icon={Sparkles}
                            badge={dailyPracticePlan ? `${dailyPracticePlan.estimatedMinutes}m` : undefined}
                        >
                            {dailyPracticePlan && dailyPracticePlan.evidence.length > 0 && (
                                <div className="mb-4 flex flex-wrap gap-2">
                                    {dailyPracticePlan.evidence.slice(0, 3).map((row, index) => (
                                        <span key={`${row.label}-${index}`} className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                                            {practicePlanEvidenceLabel(row.label, isZh)}: {exportPracticeEvidenceValue(row, isZh)}
                                        </span>
                                    ))}
                                </div>
                            )}
                            <div className="space-y-3">
                                {visibleActions.map((action) => (
                                    <ExportActionRow key={action.id} action={action} isZh={isZh} />
                                ))}
                            </div>
                        </ExportSection>
                    </section>

                    <section className="grid grid-cols-3 gap-6">
                        <ExportSection
                            title={isZh ? '计划执行' : 'Plan Follow-through'}
                            subtitle={isZh ? '建议任务完成情况' : 'Suggested action completion'}
                            icon={CheckCircle2}
                        >
                            <div className="grid grid-cols-3 gap-3">
                                <ExportMiniMetric label={isZh ? '计划' : 'Planned'} value={planSnapshot.totalActions} />
                                <ExportMiniMetric label={isZh ? '完成' : 'Done'} value={planSnapshot.completedActions} />
                                <ExportMiniMetric label={isZh ? '分钟' : 'Minutes'} value={`${planSnapshot.completedMinutes}/${planSnapshot.plannedMinutes}`} />
                            </div>
                            <p className="mt-4 text-sm font-semibold text-slate-600">
                                {isZh ? '执行率' : 'Execution rate'}: {formatPercent(actionExecutionRate)}
                            </p>
                        </ExportSection>

                        <ExportSection
                            title={isZh ? 'AI 请求' : 'AI Requests'}
                            subtitle={isZh ? '本机真实请求样本' : 'Real local request samples'}
                            icon={Activity}
                        >
                            <div className="space-y-3">
                                <ExportSignalRow label={isZh ? '成功率' : 'Success'} value={aiSuccessValue(aiMonitor)} detail={aiSuccessDetail(aiMonitor, isZh)} />
                                <ExportSignalRow label={isZh ? '响应' : 'Latency'} value={aiLatencyValue(aiMonitor)} detail={aiLatencyDetail(aiMonitor, isZh)} />
                            </div>
                        </ExportSection>

                        <ExportSection
                            title={isZh ? '系统状态' : 'System Status'}
                            subtitle={isZh ? '导出时刻的健康状态' : 'Health at export time'}
                            icon={ShieldCheck}
                        >
                            <div className={`rounded-2xl p-4 ${statusPanelClass(aiMonitor?.status)}`}>
                                <p className={`text-2xl font-black ${metricStatusClass(aiMonitor?.status)}`}>
                                    {systemStatusLabel(aiMonitor?.status, isZh)}
                                </p>
                                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                                    {systemStatusDetail(aiMonitor, isZh)}
                                </p>
                            </div>
                            <p className="mt-3 text-xs font-semibold text-slate-600">
                                {isZh ? '会话恢复' : 'Session recovery'}: {serviceStatusCopy(sessionRecovery?.status || 'insufficient', isZh)}
                            </p>
                        </ExportSection>
                    </section>
                </main>
            </div>
        </div>
    );
}

const progressTones: Tone[] = ['blue', 'green', 'purple', 'amber', 'slate'];

function ExportStatCard({
    label,
    value,
    helper,
    icon: Icon,
    tone
}: {
    label: string;
    value: string | number;
    helper: string;
    icon: typeof LineChart;
    tone: Tone;
}) {
    const toneClass = iconToneClass(tone);
    return (
        <div className="min-h-[124px] rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-black text-slate-600">{label}</p>
                    <p className="mt-3 text-3xl font-black tracking-tight text-slate-950">{value}</p>
                </div>
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${toneClass.bg} ${toneClass.text}`}>
                    <Icon className="h-5 w-5" />
                </span>
            </div>
            <p className="mt-3 line-clamp-2 text-xs font-semibold leading-snug text-slate-600">{helper}</p>
        </div>
    );
}

function ExportSection({
    title,
    subtitle,
    icon: Icon,
    badge,
    children
}: {
    title: string;
    subtitle: string;
    icon: typeof LineChart;
    badge?: string;
    children: React.ReactNode;
}) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <header className="mb-4 flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                        <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-lg font-black leading-tight tracking-tight text-slate-950">{title}</h2>
                        <p className="mt-1 line-clamp-2 text-sm leading-snug text-slate-600">{subtitle}</p>
                    </div>
                </div>
                {badge && (
                    <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-black text-blue-700">{badge}</span>
                )}
            </header>
            {children}
        </section>
    );
}

function ExportSkillRow({ row, tone, isZh }: { row: SkillAccuracyRow; tone: Tone; isZh: boolean; }) {
    const percentage = Math.round(row.accuracy * 100);
    const toneClass = progressToneClass(tone);
    return (
        <div className="grid grid-cols-[minmax(0,1fr)_190px_48px] items-center gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
            <div className="min-w-0">
                <p className="truncate text-sm font-black text-slate-900">{exportObjectiveLabel(row.skill, isZh)}</p>
                <p className="text-xs font-semibold text-slate-600">{row.correct}/{row.total} {isZh ? '正确' : 'correct'}</p>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100">
                <div
                    className={`h-full rounded-full ${toneClass.bar}`}
                    style={{ width: `${percentage > 0 ? Math.max(4, percentage) : 0}%` }}
                />
            </div>
            <p className="text-right text-sm font-black text-slate-700">{percentage}%</p>
        </div>
    );
}

function ExportReviewRow({ card, index, isZh }: { card: FSRSCard; index: number; isZh: boolean; }) {
    const status = getMemoryStatus(card);
    const priority = index === 0 ? 'High' : index < 3 ? 'Medium' : 'Low';
    const tone = index === 0 ? 'red' : 'amber';
    const toneClass = iconToneClass(tone);
    return (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${toneClass.bg} ${toneClass.text}`}>
                <BookOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black text-slate-900">{exportObjectiveLabel(card.skillTag || card.type || 'review', isZh)}</p>
                <p className="truncate text-xs font-semibold text-slate-600">
                    {isZh ? '题目原文已从导出中排除' : 'Question text excluded from export'}
                </p>
            </div>
            <div className="shrink-0 text-right">
                <span className={`rounded-full px-2.5 py-1 text-xs font-black ${priorityToneClass(priority)}`}>{priority}</span>
                <p className="mt-1 text-xs font-semibold text-slate-600">{isZh ? status.statusText.zh : status.statusText.en}</p>
            </div>
        </div>
    );
}

function ExportDailyTrend({ rows, isZh }: { rows: DailyAccuracyRow[]; isZh: boolean; }) {
    const visibleRows = rows.slice(-7);
    if (visibleRows.length === 0) return <ExportEmptyLine message={isZh ? '暂无趋势数据' : 'No trend data yet'} />;
    const maxMissions = Math.max(...visibleRows.map((row) => row.missions), 1);
    return (
        <div>
            <div className="grid h-40 grid-cols-7 items-end gap-3 rounded-2xl bg-slate-50 px-4 pb-4 pt-5">
                {visibleRows.map((row) => (
                    <div key={row.date} className="flex h-full min-w-0 flex-col justify-end gap-2">
                        <div className="flex flex-1 items-end gap-1.5">
                            <div
                                className="w-full rounded-t-lg bg-blue-500"
                                style={{ height: `${Math.max(8, row.accuracy * 100)}%` }}
                                aria-label={`${row.label} accuracy ${formatPercent(row.accuracy)}`}
                            />
                            <div
                                className="w-full rounded-t-lg bg-emerald-500"
                                style={{ height: `${Math.max(8, (row.missions / maxMissions) * 100)}%` }}
                                aria-label={`${row.label} missions ${row.missions}`}
                            />
                        </div>
                        <p className="truncate text-center text-[11px] font-bold text-slate-600">{row.label}</p>
                    </div>
                ))}
            </div>
            <div className="mt-3 flex items-center justify-end gap-4 text-xs font-bold">
                <span className="inline-flex items-center gap-1 text-blue-700"><span className="h-2 w-2 rounded-full bg-blue-500" />{isZh ? '正确率' : 'Accuracy'}</span>
                <span className="inline-flex items-center gap-1 text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" />{isZh ? '任务' : 'Missions'}</span>
            </div>
        </div>
    );
}

function ExportActionRow({ action, isZh }: { action: TonightActionItem; isZh: boolean; }) {
    const description = exportActionDescription(action.id, isZh);
    return (
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900">{action.title}</p>
                    <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-600">{description}</p>
                </div>
                <PriorityBadge priority={action.priority} />
            </div>
            <p className="mt-2 text-xs font-black text-slate-600">{action.evidence}</p>
        </div>
    );
}

function ExportMiniMetric({ label, value }: { label: string; value: string | number; }) {
    return (
        <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-black text-slate-600">{label}</p>
            <p className="mt-1 text-xl font-black text-slate-950">{value}</p>
        </div>
    );
}

function ExportSignalRow({ label, value, detail }: { label: string; value: string; detail: string; }) {
    return (
        <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-black text-slate-700">{label}</p>
                <p className="text-sm font-black text-slate-950">{value}</p>
            </div>
            <p className="mt-2 text-xs font-semibold leading-snug text-slate-600">{detail}</p>
        </div>
    );
}

function ExportEmptyLine({ message }: { message: string; }) {
    return (
        <div className="grid min-h-[92px] place-items-center rounded-2xl bg-slate-50 text-center text-sm font-bold text-slate-600">
            {message}
        </div>
    );
}

/** Privacy summary plus the image / PDF / refresh controls at the bottom of the dashboard. */
export function DashboardExportBar({
    t,
    isZh,
    hasHistory,
    isLoading,
    isExporting,
    onExportImage,
    onExportPdf,
    onRefresh
}: {
    t: (typeof translations)['en'];
    isZh: boolean;
    hasHistory: boolean;
    isLoading: boolean;
    isExporting: boolean;
    onExportImage: () => void;
    onExportPdf: () => void;
    onRefresh: () => void;
}) {
    return (
        <div className="mt-5 flex flex-wrap gap-3">
            <div
                id="report-export-privacy-summary"
                data-export-private="true"
                className="w-full rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
            >
                <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                    <div>
                        <p className="font-black">
                            {isZh ? '导出前请检查隐私' : 'Check privacy before exporting'}
                        </p>
                        <p className="mt-1 leading-relaxed text-amber-900/80">
                            {isZh
                                ? '导出只包含聚合指标和受控学习分类，不包含原文、题目、答案、错题文本、任务标题或 API Key。文件会离开浏览器本地存储，分享前仍需人工检查。'
                                : 'Exports include aggregate metrics and controlled learning categories only. Source text, questions, answers, mistake text, mission/task titles, and API keys are excluded. The file leaves browser-local storage, so review it before sharing.'}
                        </p>
                    </div>
                </div>
            </div>
            <button
                onClick={onExportImage}
                disabled={!hasHistory || isLoading || isExporting}
                aria-describedby="report-export-privacy-summary"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
                <Download className="h-4 w-4" />
                {t.dashboard.exportImage}
            </button>
            <button
                onClick={onExportPdf}
                disabled={!hasHistory || isLoading || isExporting}
                aria-describedby="report-export-privacy-summary"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50"
            >
                <Printer className="h-4 w-4" />
                {t.dashboard.exportPdf}
            </button>
            <button
                onClick={onRefresh}
                disabled={isLoading}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50"
            >
                <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                {t.dashboard.refresh}
            </button>
        </div>
    );
}
