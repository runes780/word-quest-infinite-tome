'use client';

/**
 * Memory Echo Ready card · Pedagogy V3 / Q03.
 *
 * A calm, one-tap invitation on the Learner Desk when a 24-hour (`day-1`) or 7-day (`day-7`)
 * Memory Echo is due. It renders *only* when `launch.monsters.length > 0`, so a new learner (or
 * anyone with nothing scheduled) never sees an empty, anxious card. Presentation only: the desk
 * computes the launch with `buildMemoryEchoLaunch` (local evidence, no AI) and decides how the
 * sitting starts, which is always the zero-AI `startGame(..., 'srs')` path.
 *
 * Honesty rules baked into the copy: an echo is a zero-hint check of a skill the learner already
 * learned; a correct answer earns retention evidence toward a Gold Seal; a miss only schedules a
 * later retry. Nothing here is framed as a penalty, a streak, or a judgement.
 *
 * Accessibility: an amber/gold accent card whose ink holds WCAG AA in both themes
 * (`text-amber-900` on `bg-amber-50` in light, `dark:text-amber-200` on the dark card), a real
 * `>=44px` launch button, bilingual skill chips with `lang` attributes, and `min-w-0` +
 * `break-words` everywhere text can wrap so nothing overflows a 375px viewport.
 *
 * Desk hierarchy (Living Tome V6 closure): the Continue card above holds the ONE primary next step, so this
 * card stays a calm second voice — a lighter amber wash, no heavy shadow, and an outlined launch button
 * (still >= 44px and still the same test id, name, and zero-AI launch) instead of a solid block that
 * would compete with it. Every `data-testid`, the copy, and the position above the pack shortcuts are unchanged.
 */

import { useId } from 'react';
import { PlayCircle, Sparkles } from 'lucide-react';
import type { MemoryEchoLaunch } from '@/lib/data/retentionProbeResolver';
import type { RetentionProbeStage } from '@/lib/data/learningEvidenceContract';
import { objectiveTitle } from '@/lib/data/learningObjectives';

interface MemoryEchoCardProps {
    /** The current Memory Echo plan. Nothing renders while it is `null` or carries no monsters. */
    launch: MemoryEchoLaunch | null;
    language: 'en' | 'zh';
    /** Starts the sitting; the owner decides how (always a local, zero-AI `startGame`). */
    onLaunch: (launch: MemoryEchoLaunch) => void;
}

const STAGE_ORDER: readonly RetentionProbeStage[] = ['day-1', 'day-7'];

const COPY = {
    en: {
        title: 'Memory Echo Ready',
        readyBadge: '{count} ready',
        stages: { 'day-1': '24h', 'day-7': '7d' } as Record<RetentionProbeStage, string>,
        skillsLabel: 'Skills',
        evidence: 'Zero-hint Memory Echoes of skills you already learned. Each correct answer earns retention evidence toward a Gold Seal; a miss only schedules a later retry, so nothing is lost by trying.',
        waiting: '{count} more check{plural} waiting for reviewed story pages.',
        launch: 'Start Memory Echo ({count})',
        local: 'Built from reviewed storybook pages on this device. No AI request is made.'
    },
    zh: {
        title: '记忆回声已就绪',
        readyBadge: '{count} 项就绪',
        stages: { 'day-1': '24小时', 'day-7': '7天' } as Record<RetentionProbeStage, string>,
        skillsLabel: '技能',
        evidence: '这些是针对已学会技能的零提示记忆回声。每次答对都会累积通往黄金印章的保持证据；答错只会安排稍后重试，所以尝试不会失去任何东西。',
        waiting: '还有 {count} 项检查正在等待已审核的故事页面。',
        launch: '开始记忆回声（{count} 题）',
        local: '全部来自本机已审核的故事页面，全程不请求 AI。'
    }
} as const;

function fill(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

export function MemoryEchoCard({ launch, language, onLaunch }: MemoryEchoCardProps) {
    const headingId = useId();
    if (!launch || launch.monsters.length === 0) return null;

    const copy = COPY[language];
    const otherLanguage = language === 'zh' ? 'en' : 'zh';
    const count = launch.monsters.length;
    const stageCounts = launch.resolved.reduce((totals, item) => {
        totals[item.probe.stage] += 1;
        return totals;
    }, { 'day-1': 0, 'day-7': 0 } as Record<RetentionProbeStage, number>);
    const waiting = Math.max(0, launch.dueCount - count);

    return (
        <section
            aria-labelledby={headingId}
            data-testid="memory-echo-card"
            data-stage-day-1={stageCounts['day-1'] > 0 ? 'true' : 'false'}
            data-stage-day-7={stageCounts['day-7'] > 0 ? 'true' : 'false'}
            className="mb-5 min-w-0 rounded-3xl border border-amber-500/30 bg-amber-50/60 p-4 dark:bg-amber-500/[0.07] sm:p-5"
        >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                    <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-amber-500/20 text-amber-700 dark:text-amber-300"
                        aria-hidden="true"
                    >
                        <Sparkles className="h-5 w-5 shrink-0" />
                    </span>
                    <h2
                        id={headingId}
                        lang={language === 'zh' ? 'zh-CN' : 'en'}
                        className="min-w-0 break-words text-lg font-black leading-tight text-amber-900 dark:text-amber-200"
                    >
                        {copy.title}
                    </h2>
                </div>
                <span
                    className="inline-flex min-h-[28px] items-center rounded-full border border-amber-700/40 bg-amber-100/80 px-2.5 text-xs font-black tabular-nums text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                    data-testid="memory-echo-count"
                >
                    {fill(copy.readyBadge, { count })}
                </span>
            </div>

            <div className="mt-3 flex min-w-0 flex-wrap gap-2" data-testid="memory-echo-stages">
                {STAGE_ORDER.filter((stage) => stageCounts[stage] > 0).map((stage) => (
                    <span
                        key={stage}
                        data-testid={`memory-echo-stage-${stage}`}
                        className="inline-flex min-h-[28px] items-center rounded-full border border-amber-700/40 bg-amber-100/70 px-2.5 text-xs font-black tabular-nums text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                    >
                        {copy.stages[stage]}
                        {stageCounts[stage] > 1 ? ` ×${stageCounts[stage]}` : ''}
                    </span>
                ))}
            </div>

            <ul className="mt-3 flex min-w-0 flex-wrap gap-2" aria-label={copy.skillsLabel} data-testid="memory-echo-skills">
                {launch.objectiveIds.map((objectiveId) => (
                    <li key={objectiveId} className="min-w-0 max-w-full">
                        <span className="inline-flex min-w-0 max-w-full flex-wrap items-baseline gap-x-1.5 gap-y-0.5 rounded-xl border border-amber-700/30 bg-background/70 px-2.5 py-1 text-xs leading-snug">
                            <span lang={language === 'zh' ? 'zh-CN' : 'en'} className="min-w-0 break-words font-bold text-foreground">
                                {objectiveTitle(objectiveId, language)}
                            </span>
                            <span lang={otherLanguage === 'zh' ? 'zh-CN' : 'en'} className="min-w-0 break-words text-muted-foreground">
                                {objectiveTitle(objectiveId, otherLanguage)}
                            </span>
                        </span>
                    </li>
                ))}
            </ul>

            <p lang={language === 'zh' ? 'zh-CN' : 'en'} className="mt-3 text-sm leading-relaxed text-foreground">
                {copy.evidence}
            </p>
            {waiting > 0 && (
                <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-200" data-testid="memory-echo-waiting">
                    {fill(copy.waiting, { count: waiting, plural: waiting === 1 ? ' is' : 's are' })}
                </p>
            )}

            <button
                type="button"
                onClick={() => onLaunch(launch)}
                data-testid="launch-memory-echo"
                className="mt-4 inline-flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-2xl border-2 border-amber-600/45 bg-amber-500/10 px-4 py-2.5 text-sm font-black text-amber-900 transition-colors hover:bg-amber-500/20 dark:border-amber-300/40 dark:text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 focus-visible:ring-offset-2 focus-visible:ring-offset-amber-50 dark:focus-visible:ring-amber-300 dark:focus-visible:ring-offset-card"
            >
                <PlayCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{fill(copy.launch, { count })}</span>
            </button>
            <p className="mt-2 text-xs leading-relaxed text-amber-800 dark:text-amber-200">{copy.local}</p>
        </section>
    );
}
