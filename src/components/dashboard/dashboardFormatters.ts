/**
 * Pure helpers for the Guardian Dashboard (extracted from `ParentDashboard.tsx`, Pedagogy V2 / P14).
 *
 * Everything here is framework-free: formatting, bilingual status copy, tone classes, AI-monitor
 * summaries, activity-feed localisation and the "tonight actions" view-model. No thresholds,
 * privacy allowlists or evidence rules changed during the extraction, and because the functions
 * are pure they are pinned directly by `dashboardFormatters.test.ts`.
 */

import type {
    AIRequestMonitorSnapshot,
    EngagementSnapshot,
    FSRSCard,
    LearningTask,
    StudyActionExecution,
    StudyActionPriority
} from '@/db/db';
import type { DailyAccuracyRow } from '@/lib/data/history';
import type { PracticePlan, PracticePlanEvidence } from '@/lib/data/dailyPracticePlan';
import type { GuardianActivityFeedItem } from '@/lib/data/guardianDashboard';
import type { MistakeRecord, RepeatedCauseActionSuggestion, RepeatedCauseSnapshot } from '@/lib/data/mistakes';
import { formatLearningLabel, mapSkillTagToObjectiveId, objectiveTitle } from '@/lib/data/learningObjectives';

export type Tone = 'blue' | 'green' | 'amber' | 'purple' | 'red' | 'slate';

/** Dashboard history window lengths, in days. */
export type RangeOption = 7 | 14 | 30;

/** An AI-monitor metric is only reported once this many real requests exist. */
export const MIN_AI_MONITOR_REQUESTS = 5;

export interface TonightActionItem {
    id: string;
    title: string;
    description: string;
    priority: StudyActionPriority;
    estimatedMinutes: number;
    evidence: string;
    evidenceRows: Array<{ label: string; value: string; }>;
    expectedImpact: string;
    followUp: string;
    resultAfterCompletion?: string;
    ctaLabel?: string;
    onCta?: () => void;
}

/* ---------------------------------------------------------------------------------------------- */
/* Number and date formatting                                                                      */
/* ---------------------------------------------------------------------------------------------- */

export function formatPercent(value: number) {
    return `${Math.round(value * 100)}%`;
}

export function formatLatencyMs(value?: number) {
    if (!value || value <= 0) return '--';
    return `${Math.round(value)}ms`;
}

export function formatNumber(value: number) {
    return new Intl.NumberFormat().format(value);
}

export function formatReportTimestamp(value: number, isZh: boolean) {
    return new Intl.DateTimeFormat(isZh ? 'zh-CN' : 'en-US', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    }).format(new Date(value));
}

export function formatExportFileTimestamp(value: number) {
    const date = new Date(value);
    const pad = (part: number) => String(part).padStart(2, '0');
    return [
        date.getFullYear(),
        pad(date.getMonth() + 1),
        pad(date.getDate())
    ].join('') + `-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

export function getLocalTimeZoneLabel(isZh: boolean) {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || (isZh ? '本地时间' : 'Local time');
    return isZh ? `时区：${timeZone}` : `Time zone: ${timeZone}`;
}

/* ---------------------------------------------------------------------------------------------- */
/* Skill and objective labels                                                                      */
/* ---------------------------------------------------------------------------------------------- */

export function formatSkillLabel(value: string, isZh = false) {
    return formatLearningLabel(value, isZh ? 'zh' : 'en');
}

export function exportObjectiveLabel(value: string, isZh: boolean) {
    const objectiveId = mapSkillTagToObjectiveId({ skillTag: value, type: value });
    return objectiveTitle(objectiveId, isZh ? 'zh' : 'en');
}

/* ---------------------------------------------------------------------------------------------- */
/* Bilingual status copy                                                                           */
/* ---------------------------------------------------------------------------------------------- */

export function statusCopy(status: string, isZh: boolean) {
    if (status === 'met' || status === 'passed') return isZh ? '达标' : 'Met';
    if (status === 'not_met') return isZh ? '未达标' : 'Not Met';
    if (status === 'healthy' || status === 'ok') return isZh ? '健康' : 'Healthy';
    if (status === 'warning') return isZh ? '预警' : 'Warning';
    if (status === 'critical') return isZh ? '严重' : 'Critical';
    return isZh ? '样本不足' : 'Insufficient';
}

export function systemStatusLabel(status: string | undefined, isZh = false) {
    if (status === 'critical') return isZh ? '需要处理' : 'Needs Attention';
    if (status === 'warning') return isZh ? '观察中' : 'Monitoring';
    if (status === 'insufficient') return isZh ? '正在收集数据' : 'Collecting Data';
    return isZh ? '运行稳定' : 'Stable';
}

export function systemStatusDetail(aiMonitor: AIRequestMonitorSnapshot | null, isZh: boolean) {
    if (!aiMonitor || aiMonitor.totalRequests === 0) {
        return isZh ? '本机还没有 AI 请求记录。' : 'No AI requests have been logged on this device yet.';
    }
    if (aiMonitor.status === 'insufficient') {
        return isZh
            ? `已记录 ${aiMonitor.totalRequests}/${MIN_AI_MONITOR_REQUESTS} 次请求，样本足够后再判断可靠性。`
            : `${aiMonitor.totalRequests}/${MIN_AI_MONITOR_REQUESTS} requests logged. Reliability will be scored after enough samples.`;
    }
    if (aiMonitor.status === 'critical') {
        return isZh
            ? `近 ${aiMonitor.windowDays} 天成功率 ${formatPercent(aiMonitor.successRate.currentRate)}，重试压力 ${formatPercent(aiMonitor.retryPressureRate)}。`
            : `Last ${aiMonitor.windowDays} days: ${formatPercent(aiMonitor.successRate.currentRate)} success, ${formatPercent(aiMonitor.retryPressureRate)} retry pressure.`;
    }
    if (aiMonitor.status === 'warning') {
        return isZh
            ? `近 ${aiMonitor.windowDays} 天请求有波动，建议继续观察。`
            : `Recent AI requests are uneven. Keep monitoring this window.`;
    }
    return isZh
        ? `近 ${aiMonitor.windowDays} 天 ${aiMonitor.totalRequests} 次 AI 请求，未发现可靠性异常。`
        : `${aiMonitor.totalRequests} AI requests in the last ${aiMonitor.windowDays} days with no reliability issues.`;
}

export function serviceStatusCopy(status: string, isZh: boolean) {
    if (status === 'healthy' || status === 'operational' || status === 'ok') return isZh ? '正常' : 'Operational';
    if (status === 'insufficient') return isZh ? '收集中' : 'Collecting';
    if (status === 'warning') return isZh ? '观察' : 'Watch';
    return isZh ? '异常' : 'Issue';
}

export function contentReviewStatusLabel(status: string, isZh: boolean) {
    if (status === 'educator-approved') return isZh ? '教师已批准' : 'Educator approved';
    if (status === 'educator-edited') return isZh ? '修改后批准' : 'Approved after edit';
    if (status === 'rejected') return isZh ? '已拒绝' : 'Rejected';
    if (status === 'system-reviewed') return isZh ? '系统已检查' : 'System reviewed';
    return isZh ? '待审核' : 'Unreviewed';
}

/* ---------------------------------------------------------------------------------------------- */
/* Tone classes (Tailwind)                                                                         */
/* ---------------------------------------------------------------------------------------------- */

/* Status ink is the 700 shade of the Tailwind v4 palette (Classroom Ecosystem V4 / R10). On the light
   dashboard's surfaces (white, slate-50, slate-100 tiles and the tinted -50 panels) those shades clear
   WCAG AA for text, 4.5:1. The 600 shades these maps used before were 3.0–3.7:1 there (emerald-600 is
   3.65:1 and amber-600 3.19:1 on white): the browser spec's tall-viewport axe scan flagged the "Operational"
   and "Watch" metrics and the trend deltas below the dashboard's fold, where no earlier scan had looked.
   `dashboardToneContrast.test.ts` recomputes every text and icon pair of these maps from the real palette. */
const STATUS_INK = {
    healthy: 'text-emerald-700',
    critical: 'text-red-700',
    warning: 'text-amber-700',
    neutral: 'text-slate-600',
    muted: 'text-slate-500'
} as const;

export function statusTextClass(status?: string) {
    return `text-xs ${metricStatusClass(status)}`;
}

export function statusPanelClass(status?: string) {
    if (status === 'critical') return 'bg-red-50';
    if (status === 'warning') return 'bg-amber-50';
    if (status === 'insufficient') return 'bg-slate-50';
    return 'bg-emerald-50';
}

/** Icon of the system-status tile. It repeats the status the text beside it spells out, so 3:1 is its floor. */
export function statusIconClass(status?: string) {
    if (status === 'critical') return STATUS_INK.critical;
    if (status === 'warning') return STATUS_INK.warning;
    if (status === 'insufficient') return STATUS_INK.neutral;
    return STATUS_INK.healthy;
}

export function metricStatusClass(status?: string) {
    if (status === 'met' || status === 'passed' || status === 'healthy' || status === 'operational' || status === 'ok') return STATUS_INK.healthy;
    if (status === 'not_met' || status === 'critical') return STATUS_INK.critical;
    if (status === 'warning') return STATUS_INK.warning;
    return STATUS_INK.neutral;
}

/** Ink of a `ServiceRow` (the "System status" list): the same status ink as the metric tiles, on white. */
export function serviceRowToneClasses(status: string): { icon: string; text: string } {
    if (status === 'healthy' || status === 'operational' || status === 'ok') return { icon: STATUS_INK.healthy, text: STATUS_INK.healthy };
    if (status === 'insufficient') return { icon: STATUS_INK.muted, text: STATUS_INK.neutral };
    if (status === 'warning') return { icon: STATUS_INK.warning, text: STATUS_INK.warning };
    return { icon: STATUS_INK.critical, text: STATUS_INK.critical };
}

/** Ink of a repeated-cause trend delta (`↓ 1.2pp`, on a slate-50 row): falling is good, rising needs a look. */
export function trendDeltaToneClass(deltaRate: number) {
    return deltaRate <= 0 ? STATUS_INK.healthy : STATUS_INK.critical;
}

export function priorityToneClass(priority: string) {
    if (priority === 'High') return 'bg-red-50 text-red-700';
    if (priority === 'Medium') return 'bg-amber-50 text-amber-700';
    return 'bg-blue-50 text-blue-700';
}

export function iconToneClass(tone: Tone) {
    return {
        blue: { bg: 'bg-blue-50', text: 'text-blue-600' },
        green: { bg: 'bg-emerald-50', text: 'text-emerald-600' },
        amber: { bg: 'bg-amber-50', text: 'text-amber-600' },
        purple: { bg: 'bg-violet-50', text: 'text-violet-600' },
        red: { bg: 'bg-red-50', text: 'text-red-600' },
        slate: { bg: 'bg-slate-100', text: 'text-slate-600' }
    }[tone];
}

export function progressToneClass(tone: Tone) {
    return {
        blue: { bg: 'bg-blue-50', text: 'text-blue-600', bar: 'bg-blue-600' },
        green: { bg: 'bg-emerald-50', text: 'text-emerald-700', bar: 'bg-emerald-500' },
        amber: { bg: 'bg-amber-50', text: 'text-amber-700', bar: 'bg-amber-500' },
        purple: { bg: 'bg-violet-50', text: 'text-violet-600', bar: 'bg-violet-500' },
        red: { bg: 'bg-red-50', text: 'text-red-700', bar: 'bg-red-500' },
        slate: { bg: 'bg-slate-100', text: 'text-slate-600', bar: 'bg-slate-500' }
    }[tone];
}

export function contentReviewStatusClass(status: string) {
    if (status === 'educator-approved' || status === 'educator-edited' || status === 'system-reviewed') {
        return 'bg-emerald-100 text-emerald-800';
    }
    if (status === 'rejected') return 'bg-red-100 text-red-800';
    return 'bg-amber-100 text-amber-900';
}

/* ---------------------------------------------------------------------------------------------- */
/* AI request monitor helpers                                                                      */
/* ---------------------------------------------------------------------------------------------- */

export function hasEnoughAiSamples(aiMonitor?: AIRequestMonitorSnapshot | null) {
    return Boolean(aiMonitor && aiMonitor.totalRequests >= MIN_AI_MONITOR_REQUESTS && aiMonitor.successRate.status !== 'insufficient');
}

export function aiSuccessValue(aiMonitor?: AIRequestMonitorSnapshot | null) {
    return hasEnoughAiSamples(aiMonitor) ? formatPercent(aiMonitor!.successRate.currentRate) : '--';
}

export function aiSuccessDetail(aiMonitor: AIRequestMonitorSnapshot | null, isZh: boolean) {
    if (!aiMonitor || aiMonitor.totalRequests === 0) {
        return isZh ? '暂无 AI 请求记录' : 'No AI requests logged';
    }
    if (!hasEnoughAiSamples(aiMonitor)) {
        return isZh
            ? `${aiMonitor.totalRequests}/${MIN_AI_MONITOR_REQUESTS} 次请求已记录`
            : `${aiMonitor.totalRequests}/${MIN_AI_MONITOR_REQUESTS} requests collected`;
    }
    return isZh
        ? `${aiMonitor.successRate.numerator}/${aiMonitor.successRate.denominator} 次成功`
        : `${aiMonitor.successRate.numerator}/${aiMonitor.successRate.denominator} successful`;
}

export function aiLatencyValue(aiMonitor?: AIRequestMonitorSnapshot | null) {
    if (!aiMonitor || aiMonitor.totalRequests === 0) return '--';
    return formatLatencyMs(aiMonitor.avgLatencyMs);
}

export function aiLatencyDetail(aiMonitor: AIRequestMonitorSnapshot | null, isZh: boolean) {
    if (!aiMonitor || aiMonitor.totalRequests === 0) {
        return isZh ? '等待真实请求样本' : 'Waiting for real samples';
    }
    const sampleLabel = aiMonitor.totalRequests === 1 ? 'sample' : 'samples';
    return isZh
        ? `${aiMonitor.totalRequests} 个样本 · P95 ${formatLatencyMs(aiMonitor.p95LatencyMs)}`
        : `${aiMonitor.totalRequests} ${sampleLabel} · p95 ${formatLatencyMs(aiMonitor.p95LatencyMs)}`;
}

export function aiRetryStatus(aiMonitor?: AIRequestMonitorSnapshot | null) {
    if (!hasEnoughAiSamples(aiMonitor)) return 'insufficient';
    if (aiMonitor!.retryPressureRate >= 0.6) return 'critical';
    if (aiMonitor!.retryPressureRate >= 0.35) return 'warning';
    return 'healthy';
}

export function aiRetryValue(aiMonitor?: AIRequestMonitorSnapshot | null) {
    return hasEnoughAiSamples(aiMonitor) ? formatPercent(aiMonitor!.retryPressureRate) : '--';
}

export function aiRetryDetail(aiMonitor: AIRequestMonitorSnapshot | null, isZh: boolean) {
    if (!aiMonitor || aiMonitor.totalRequests === 0) {
        return isZh ? '暂无重试记录' : 'No retry data yet';
    }
    if (!hasEnoughAiSamples(aiMonitor)) {
        return isZh ? `满 ${MIN_AI_MONITOR_REQUESTS} 次请求后显示` : `Shown after ${MIN_AI_MONITOR_REQUESTS} requests`;
    }
    return isZh ? `${aiMonitor.windowDays} 天窗口` : `${aiMonitor.windowDays}d window`;
}

/* ---------------------------------------------------------------------------------------------- */
/* Practice plan copy                                                                              */
/* ---------------------------------------------------------------------------------------------- */

export function practicePlanRationaleText(plan: PracticePlan, isZh: boolean) {
    if (!isZh) return plan.rationale;
    if (plan.planId.includes('starter')) return '暂无本地学习证据时，先用短路径建立词汇和阅读基线。';
    return '综合到期复习、近期错题、掌握状态和任务线证据，安排 10-15 分钟学习路径。';
}

export function practicePlanEvidenceLabel(label: string, isZh: boolean) {
    if (!isZh) return label;
    const normalized = label.trim().toLowerCase();
    if (normalized === 'due review') return '到期复习';
    if (normalized === 'recent mistake') return '近期错题';
    if (normalized === 'mastery') return '掌握证据';
    if (normalized === 'transfer ready') return '可迁移';
    if (normalized === 'questline') return '任务线';
    if (normalized === 'starter path') return '起步路径';
    return label;
}

export function practicePlanEvidenceValue(row: PracticePlanEvidence, isZh: boolean) {
    if (!isZh) return row.value;
    if (row.source === 'srs') return '有到期卡片需要优先复习';
    if (row.source === 'mistake') return '近期错因需要带支架回炉';
    if (row.source === 'mastery') return '掌握度证据提示需要短练习';
    if (row.source === 'task') return row.value.replace(' - ', ' · ');
    if (row.source === 'starter') return '先收集第一轮本地学习证据';
    return row.value;
}

export function exportPracticeEvidenceValue(row: PracticePlanEvidence, isZh: boolean) {
    if (row.source === 'srs') return isZh ? '存在到期复习项目' : 'Due review items detected';
    if (row.source === 'mistake') return isZh ? '存在近期错误信号' : 'Recent error signals detected';
    if (row.source === 'mastery') return isZh ? '掌握状态需要短练习' : 'Mastery state needs short practice';
    if (row.source === 'task') return isZh ? '存在进行中的学习任务' : 'An active learning task is available';
    return isZh ? '正在建立本机学习基线' : 'Building a local learning baseline';
}

/* ---------------------------------------------------------------------------------------------- */
/* Privacy-minimised report export copy                                                            */
/* ---------------------------------------------------------------------------------------------- */

export function exportActionDescription(actionId: string, isZh: boolean) {
    if (actionId === 'targeted_pack') {
        return isZh ? '完成一组针对近期重复错误类型的练习。' : 'Complete a short practice set for a recent repeated error type.';
    }
    if (actionId === 'srs_focus') {
        return isZh ? '优先完成到期复习，降低遗忘风险。' : 'Prioritize due reviews to reduce forgetting risk.';
    }
    if (actionId === 'questline_push') {
        return isZh ? '完成一个短学习任务，保持练习节奏。' : 'Complete one short learning task to maintain practice rhythm.';
    }
    return isZh ? '根据聚合学习证据安排短练习。' : 'Use aggregate learning evidence to schedule a short practice.';
}

/* ---------------------------------------------------------------------------------------------- */
/* Tonight actions (guardian recommendations view-model)                                           */
/* ---------------------------------------------------------------------------------------------- */

export function actionResultAfterCompletion(row: StudyActionExecution | undefined, isZh: boolean) {
    if (!row) return undefined;
    const minutes = Math.max(1, row.estimatedMinutes);
    if (isZh) {
        if (row.status === 'completed') return `今天已完成 · 已记录 ${minutes} 分钟`;
        if (row.status === 'skipped') return `今天已跳过 · ${minutes} 分钟建议未执行`;
        return `今天待执行 · 预计 ${minutes} 分钟`;
    }
    if (row.status === 'completed') return `Completed today · ${minutes} min tracked`;
    if (row.status === 'skipped') return `Skipped today · ${minutes} min not executed`;
    return `Pending today · ${minutes} min planned`;
}

export interface TonightActionsInput {
    isZh: boolean;
    primaryMistake?: MistakeRecord;
    primaryDueCard?: FSRSCard;
    /** Memory status of `primaryDueCard` (`getMemoryStatus`); only its bilingual label is shown. */
    dueStatus: { statusText: { en: string; zh: string } } | null;
    repeatedAction: RepeatedCauseActionSuggestion;
    repeatedCauseSnapshot: RepeatedCauseSnapshot | null;
    srsDueCount: number;
    hasDueCards: boolean;
    weeklyTaskRows: LearningTask[];
    engagementSnapshot: EngagementSnapshot | null;
    actionExecutionById: Record<string, StudyActionExecution>;
    onStartTargetedReview: () => void;
    onStartSrsFocus: () => void;
}

/** Builds the three guardian recommendations from local evidence. Pure: callbacks are passed in. */
export function buildTonightActions({
    isZh,
    primaryMistake,
    primaryDueCard,
    dueStatus,
    repeatedAction,
    repeatedCauseSnapshot,
    srsDueCount,
    hasDueCards,
    weeklyTaskRows,
    engagementSnapshot,
    actionExecutionById,
    onStartTargetedReview,
    onStartSrsFocus
}: TonightActionsInput): TonightActionItem[] {
    const mistakeEvidence = primaryMistake
        ? `${primaryMistake.questionText.slice(0, 54)} · ${primaryMistake.wrongAnswer} -> ${primaryMistake.correctAnswer}`
        : (isZh ? '暂无错题样本' : 'No recent mistake sample');
    const fsrsEvidence = primaryDueCard
        ? `${formatSkillLabel(primaryDueCard.skillTag || primaryDueCard.type || 'skill', isZh)} · ${isZh ? dueStatus?.statusText.zh || '到期' : dueStatus?.statusText.en || 'due'}`
        : (isZh ? '暂无到期复习卡' : 'No due SRS cards');
    return [
        {
            id: 'targeted_pack',
            title: isZh ? '聚焦重复错因' : 'Focus on Repeated Cause',
            description: isZh
                ? `围绕 ${formatSkillLabel(repeatedAction.focusCauseTag || 'core_skills', true)} 完成 ${repeatedAction.recommendedQuestions} 题。`
                : `Run ${repeatedAction.recommendedQuestions} questions on ${formatSkillLabel(repeatedAction.focusCauseTag || 'core_skills')}.`,
            priority: repeatedAction.status === 'not_met' ? 'urgent' : 'important',
            estimatedMinutes: Math.max(8, repeatedAction.recommendedQuestions * 2),
            evidence: isZh
                ? `重复错因率 ${formatPercent(repeatedCauseSnapshot?.repeatRate || 0)}`
                : `Repeated-cause rate ${formatPercent(repeatedCauseSnapshot?.repeatRate || 0)}`,
            expectedImpact: isZh
                ? '预期降低重复错因，并把错误原因转成可迁移练习。'
                : 'Expected to reduce repeated causes and turn the error pattern into transfer practice.',
            followUp: isZh
                ? '完成后追踪重复错因率和本轮定向正确率。'
                : 'After completion, track repeated-cause rate and targeted accuracy.',
            resultAfterCompletion: actionResultAfterCompletion(actionExecutionById.targeted_pack, isZh),
            evidenceRows: [
                { label: isZh ? '错题证据' : 'Mistake evidence', value: mistakeEvidence },
                { label: isZh ? '复习证据' : 'Review evidence', value: fsrsEvidence }
            ],
            ctaLabel: isZh ? '开始' : 'Start',
            onCta: onStartTargetedReview
        },
        {
            id: 'srs_focus',
            title: isZh ? '守住到期记忆' : 'Protect Due Memory',
            description: isZh
                ? `完成 ${Math.min(8, Math.max(1, srsDueCount))} 张到期卡，优先保护遗忘风险。`
                : `Finish ${Math.min(8, Math.max(1, srsDueCount))} due cards to protect retention.`,
            priority: srsDueCount >= 5 ? 'urgent' : 'important',
            estimatedMinutes: Math.max(6, Math.min(20, srsDueCount * 2)),
            evidence: isZh ? `当前到期 ${srsDueCount} 张` : `${srsDueCount} cards due now`,
            expectedImpact: isZh
                ? '预期降低遗忘风险，保护已学知识点。'
                : 'Expected to lower forgetting risk and protect learned objectives.',
            followUp: isZh
                ? '完成后追踪到期卡数量和下一次复习时间。'
                : 'After completion, track due-card count and next review dates.',
            resultAfterCompletion: actionResultAfterCompletion(actionExecutionById.srs_focus, isZh),
            evidenceRows: [
                { label: isZh ? '错题证据' : 'Mistake evidence', value: mistakeEvidence },
                { label: isZh ? '复习证据' : 'Review evidence', value: fsrsEvidence }
            ],
            ctaLabel: hasDueCards ? (isZh ? '开练' : 'Launch') : undefined,
            onCta: hasDueCards ? onStartSrsFocus : undefined
        },
        {
            id: 'questline_push',
            title: isZh ? '推进学习任务线' : 'Expand Questline',
            description: isZh
                ? `本周任务完成 ${weeklyTaskRows.filter((task) => task.status === 'completed').length}/${Math.max(1, weeklyTaskRows.length)}。`
                : `Weekly quest progress is ${weeklyTaskRows.filter((task) => task.status === 'completed').length}/${Math.max(1, weeklyTaskRows.length)}.`,
            priority: weeklyTaskRows.some((task) => task.status === 'active') ? 'important' : 'optional',
            estimatedMinutes: 10,
            evidence: isZh
                ? `任务完成率 ${formatPercent(engagementSnapshot?.weeklyTaskCompletion.currentRate || 0)}`
                : `Quest completion ${formatPercent(engagementSnapshot?.weeklyTaskCompletion.currentRate || 0)}`,
            expectedImpact: isZh
                ? '预期提升稳定练习量，让系统获得更多诊断证据。'
                : 'Expected to increase steady practice volume and collect better diagnostic evidence.',
            followUp: isZh
                ? '完成后追踪周任务进度和次日回访。'
                : 'After completion, track weekly task progress and next-day return.',
            resultAfterCompletion: actionResultAfterCompletion(actionExecutionById.questline_push, isZh),
            evidenceRows: [
                { label: isZh ? '错题证据' : 'Mistake evidence', value: mistakeEvidence },
                { label: isZh ? '复习证据' : 'Review evidence', value: fsrsEvidence }
            ]
        }
    ];
}

/* ---------------------------------------------------------------------------------------------- */
/* Guardian activity-feed localisation (zh)                                                        */
/* ---------------------------------------------------------------------------------------------- */

export function localizeGuardianActivity(event: GuardianActivityFeedItem, isZh: boolean): GuardianActivityFeedItem {
    if (!isZh) return event;
    return {
        ...event,
        title: localizeActivityTitle(event),
        detail: localizeActivityDetail(event.detail),
        meta: localizeActivityMeta(event.meta)
    };
}

export function localizeActivityTitle(event: GuardianActivityFeedItem) {
    if (event.kind === 'mission') return '任务完成';
    if (event.kind === 'session') return '学习场次完成';
    if (event.kind === 'hint') return '使用提示';
    if (event.kind === 'mistake') return '发现复习信号';
    if (event.kind === 'task') return '任务线更新';
    if (event.kind === 'answer') {
        if (/^Correct/i.test(event.title)) return '答对一题';
        if (/^Wrong/i.test(event.title)) return '答错一题';
        return '记录答题';
    }
    return event.title;
}

export function localizeActivityDetail(value: string) {
    const fixed: Record<string, string> = {
        'Learning session recorded': '已记录学习场次',
        'Hint evidence logged': '已记录提示证据',
        'Question evidence logged': '已记录答题证据',
        'Custom Mission': '自定义任务'
    };
    if (fixed[value]) return fixed[value];
    return formatSkillLabel(value, true);
}

export function localizeActivityMeta(value: string) {
    if (value === 'Now') return '刚刚';
    const minuteMatch = /^(\d+)m ago$/.exec(value);
    if (minuteMatch) return `${minuteMatch[1]} 分钟前`;
    const hourMatch = /^(\d+)h ago$/.exec(value);
    if (hourMatch) return `${hourMatch[1]} 小时前`;
    const dayMatch = /^(\d+)d ago$/.exec(value);
    if (dayMatch) return `${dayMatch[1]} 天前`;
    const accuracyMatch = /^(\d+)% accuracy$/.exec(value);
    if (accuracyMatch) return `${accuracyMatch[1]}% 正确率`;
    if (value === 'completed') return '已完成';
    if (value === 'active') return '进行中';
    if (value === 'paused') return '已暂停';
    return value;
}

/* ---------------------------------------------------------------------------------------------- */
/* Streak and sparkline math                                                                       */
/* ---------------------------------------------------------------------------------------------- */

export function computeActivityStreak(rows: DailyAccuracyRow[]) {
    let streak = 0;
    for (let index = rows.length - 1; index >= 0; index--) {
        if ((rows[index]?.missions || 0) <= 0) break;
        streak += 1;
    }
    return streak;
}

export function buildSparkPath(values: number[], width: number, height: number) {
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const spread = Math.max(0.01, max - min);
    const left = 28;
    const top = 18;
    const plotWidth = width - 4;
    const plotHeight = height;
    return values.map((value, index) => {
        const x = left + (index / Math.max(1, values.length - 1)) * plotWidth;
        const y = top + (1 - (value - min) / spread) * plotHeight;
        return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
}
