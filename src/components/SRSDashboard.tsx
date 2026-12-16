'use client';

/**
 * Review Dashboard · Pedagogy V3 / Q03: the unified Memory Echo & Spaced Review Hub.
 *
 * Two calm, clearly separated sections inside one accessible dialog:
 *
 *   1. Memory Echo (24h / 7d retention checks). Due `day-1` / `day-7` probes are resolved from local
 *      learning evidence through `buildMemoryEchoLaunch` (Q01), shown with stage chips, target skills,
 *      the Gremlin that owns each skill, and honest Gold-Seal retention copy, and launched in one tap
 *      through the optional `onStartMemoryEcho`. When nothing is due the section is one calm line.
 *   2. Spaced Review Cards (FSRS). Study-readiness numbers (due / learning / review / total cards,
 *      active days, today's optional practice) replace the old XP-grind bars: no level bar, no
 *      celebration confetti, no "you missed it" framing. Up to five due cards are previewed with
 *      their Gremlin badge, and "Start Spaced Review" hands them to `onStartReview` as before.
 *
 * Everything is read from this device (learning events, FSRS cards, player profile). Nothing is sent
 * to an AI provider, and a failing read degrades to an honest empty state instead of a crash.
 *
 * Accessibility contract (V2/V3 standard): `aria-labelledby` on the dialog pointing at its `<h2>`;
 * Escape closes; focus moves to a >= 44px Close button on open and returns to the trigger on close;
 * Tab cycles inside the dialog; the scrollable body is a labelled, focusable `region` (axe
 * `scrollable-region-focusable`); `useReducedMotion()` disables the scale/slide entrance; every text
 * token holds WCAG AA in light and dark (no `text-white/60`, no low-contrast accent numbers); and
 * `min-w-0` + `break-words` keep a 375px viewport free of horizontal overflow.
 */

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { BookOpen, Brain, Bug, CalendarCheck, Clock, Flame, Layers, PlayCircle, Sparkles, X, type LucideIcon } from 'lucide-react';
import { useSettingsStore } from '@/store/settingsStore';
import {
    db, getSRSStats, getDueCardsWithPriority, getPlayerProfile,
    type FSRSCard, type GlobalPlayerProfile, type LearningEvent
} from '@/db/db';
import { buildMemoryEchoLaunch, type MemoryEchoLaunch } from '@/lib/data/retentionProbeResolver';
import type { RetentionProbeStage } from '@/lib/data/learningEvidenceContract';
import { gremlinForObjective, gremlinName, type GremlinProfile } from '@/lib/data/gremlins';
import { objectiveTitle } from '@/lib/data/learningObjectives';

interface SRSDashboardProps {
    isOpen: boolean;
    onClose: () => void;
    onStartReview: (cards: FSRSCard[]) => void;
    /**
     * Optional Pedagogy V3 / Q03 entry point: starts a due Memory Echo sitting. Omit it and the hub
     * still shows the due echoes (honest information) but offers no launch button, so existing
     * callers keep working unchanged.
     */
    onStartMemoryEcho?: (launch: MemoryEchoLaunch) => void;
}

interface SRSStats {
    total: number;
    due: number;
    new: number;
    learning: number;
    review: number;
}

const STAGE_ORDER: readonly RetentionProbeStage[] = ['day-1', 'day-7'];

const COPY = {
    en: {
        title: 'Review Dashboard',
        subtitle: 'FSRS Spaced Repetition',
        close: 'Close review dashboard',
        bodyLabel: 'Review dashboard content',
        loading: 'Reading local cards…',
        echoTitle: 'Memory Echo',
        echoSubtitle: '24-hour and 7-day retention checks of skills you already learned',
        echoReadyBadge: '{count} ready',
        echoStages: { 'day-1': '24h', 'day-7': '7d' } as Record<RetentionProbeStage, string>,
        echoSkills: 'Skills',
        echoEvidence: 'No-hint checks. A correct answer earns retention evidence toward a Gold Seal; a miss only schedules a later retry. There is no penalty for skipping.',
        echoWaiting: '{count} more check{plural} due, waiting for reviewed story pages that can carry them.',
        echoLaunch: 'Start Memory Echo ({count})',
        echoNoLauncher: 'Start this Memory Echo from the Learner Desk.',
        echoEmpty: 'Nothing is due. 24-hour and 7-day Memory Echoes appear here automatically after independent practice.',
        reviewTitle: 'Spaced Review Cards',
        reviewSubtitle: 'FSRS schedules each card just before it would fade.',
        dueCount: '{count} due',
        statCards: 'Cards',
        statDue: 'Due now',
        statLearning: 'Learning',
        statReview: 'Review',
        activeDays: '{count} active day{plural}',
        todayPractice: 'Today: {earned} / {goal} XP',
        todayNote: 'Today\'s practice goal is optional. Stopping here never removes anything you earned.',
        dueList: 'Up next',
        stateLabels: { 0: 'New', 1: 'Learning', 2: 'Review', 3: 'Relearning' } as Record<number, string>,
        stateDots: { 0: 'bg-sky-600', 1: 'bg-amber-600', 2: 'bg-emerald-600', 3: 'bg-rose-600' } as Record<number, string>,
        startReview: 'Start Spaced Review ({count})',
        reviewEmpty: 'No cards are due right now. New cards arrive as you practise.',
        tip: 'A short, calm sitting is enough. Cards return just before they would fade, and nothing here is a judgement.'
    },
    zh: {
        title: '复习看板',
        subtitle: 'FSRS 智能间隔重复',
        close: '关闭复习看板',
        bodyLabel: '复习看板内容',
        loading: '正在读取本地卡片…',
        echoTitle: '记忆回声',
        echoSubtitle: '针对已学会技能的 24 小时与 7 天保持检查',
        echoReadyBadge: '{count} 项就绪',
        echoStages: { 'day-1': '24小时', 'day-7': '7天' } as Record<RetentionProbeStage, string>,
        echoSkills: '技能',
        echoEvidence: '零提示检查。答对会累积通往黄金印章的保持证据；答错只会安排稍后重试。跳过也没有任何惩罚。',
        echoWaiting: '还有 {count} 项检查已到期，正在等待能承载它们的已审核故事页面。',
        echoLaunch: '开始记忆回声（{count} 题）',
        echoNoLauncher: '请在学习桌开始这次记忆回声。',
        echoEmpty: '目前没有到期的记忆回声。独立练习之后，24 小时与 7 天的记忆回声会自动出现在这里。',
        reviewTitle: '间隔复习卡片',
        reviewSubtitle: 'FSRS 会在每张卡片即将遗忘之前安排复习。',
        dueCount: '{count} 张到期',
        statCards: '卡片',
        statDue: '现在到期',
        statLearning: '学习中',
        statReview: '复习',
        activeDays: '{count} 个活跃学习日',
        todayPractice: '今天：{earned} / {goal} XP',
        todayNote: '今天的练习目标是可选的。在这里停下，不会失去已获得的任何东西。',
        dueList: '接下来',
        stateLabels: { 0: '新卡片', 1: '学习中', 2: '复习', 3: '重新学习中' } as Record<number, string>,
        stateDots: { 0: 'bg-sky-600', 1: 'bg-amber-600', 2: 'bg-emerald-600', 3: 'bg-rose-600' } as Record<number, string>,
        startReview: '开始间隔复习（{count} 张）',
        reviewEmpty: '目前没有到期的卡片。继续练习后会有新卡片到来。',
        tip: '短暂而安静的复习就足够了。卡片会在即将遗忘前回来，这里没有任何评判。'
    }
} as const;

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

function fill(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** Reads one local source; a failure is logged and degrades to `fallback` so the rest of the hub still renders. */
async function settle<T>(label: string, fallback: T, load: () => Promise<T>): Promise<T> {
    try {
        return await load();
    } catch (error) {
        console.error(`SRSDashboard: ${label} unavailable`, error);
        return fallback;
    }
}

function GremlinBadge({ gremlin, language, testId }: { gremlin: GremlinProfile; language: 'en' | 'zh'; testId?: string }) {
    return (
        <span
            className="inline-flex min-h-[24px] min-w-0 max-w-full items-center gap-1 rounded-full border border-border bg-background/70 px-2 py-0.5 text-[11px] font-bold leading-snug text-foreground"
            data-testid={testId}
        >
            {/* Colour-blind-safe Okabe-Ito accent on the decorative icon only; the name (theme ink) carries the meaning. */}
            <Bug className="h-3.5 w-3.5 shrink-0" style={{ color: gremlin.accent.hex }} aria-hidden="true" />
            <span className="min-w-0 break-words">{gremlinName(gremlin, language)}</span>
            <span className="shrink-0 font-black normal-case tracking-normal text-foreground" aria-hidden="true">{gremlin.glyph}</span>
        </span>
    );
}

function StatTile({ icon: Icon, label, value, testId }: { icon: LucideIcon; label: string; value: number | string; testId?: string }) {
    return (
        <div className="min-w-0 rounded-2xl border border-border/60 bg-background/60 p-3" data-testid={testId}>
            <dt className="flex min-w-0 items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-muted-foreground">
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{label}</span>
            </dt>
            <dd className="mt-1 break-words text-xl font-black tabular-nums text-foreground">{value}</dd>
        </div>
    );
}

export function SRSDashboard({ isOpen, onClose, onStartReview, onStartMemoryEcho }: SRSDashboardProps) {
    const { language } = useSettingsStore();
    const copy = COPY[language === 'zh' ? 'zh' : 'en'];
    const reduceMotion = useReducedMotion();
    const titleId = useId();

    const [stats, setStats] = useState<SRSStats | null>(null);
    const [profile, setProfile] = useState<GlobalPlayerProfile | null>(null);
    const [dueCards, setDueCards] = useState<FSRSCard[]>([]);
    const [memoryEcho, setMemoryEcho] = useState<MemoryEchoLaunch | null>(null);
    // True until the first load lands. A re-open keeps showing the previous content for the few
    // milliseconds the local refresh takes (every source is an IndexedDB read) instead of flashing a
    // spinner, so this flag is only ever cleared asynchronously, never set inside an effect.
    const [isLoading, setIsLoading] = useState(true);

    const closeRef = useRef<HTMLButtonElement | null>(null);

    // Load every local source independently: one failing read never hides the others.
    useEffect(() => {
        if (!isOpen) return;
        let cancelled = false;
        void Promise.all([
            settle<SRSStats | null>('spaced repetition stats', null, () => getSRSStats()),
            settle<GlobalPlayerProfile | null>('player profile', null, () => getPlayerProfile()),
            settle<FSRSCard[]>('due cards', [], () => getDueCardsWithPriority(5)),
            settle<LearningEvent[]>('learning events', [], () => db.learningEvents.toArray())
        ]).then(([nextStats, nextProfile, cards, events]) => {
            if (cancelled) return;
            setStats(nextStats);
            setProfile(nextProfile);
            setDueCards(Array.isArray(cards) ? cards : []);
            setMemoryEcho(buildMemoryEchoLaunch(Array.isArray(events) ? events : []));
            setIsLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, [isOpen]);

    // Focus: move to Close on open, hand it back to the trigger element on close.
    useEffect(() => {
        if (!isOpen) return;
        const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        closeRef.current?.focus();
        return () => {
            if (previouslyFocused?.isConnected) previouslyFocused.focus();
        };
    }, [isOpen]);

    // Escape closes, wherever inside the dialog the learner is. (Re-subscribing on a new `onClose`
    // closure is harmless, and keeps this effect free of focus side effects, unlike the one above.)
    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    const handleStartReview = useCallback(() => {
        if (dueCards.length === 0) return;
        onStartReview(dueCards);
        onClose();
    }, [dueCards, onClose, onStartReview]);

    const handleLaunchMemoryEcho = useCallback(() => {
        if (!memoryEcho || memoryEcho.monsters.length === 0 || !onStartMemoryEcho) return;
        onStartMemoryEcho(memoryEcho);
        onClose();
    }, [memoryEcho, onClose, onStartMemoryEcho]);

    // Tab cycles inside the dialog: Shift+Tab from the first control wraps to the last, and vice versa.
    const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (event.key !== 'Tab') return;
        const dialog = event.currentTarget;
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
            .filter((element) => element.getAttribute('aria-hidden') !== 'true');
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
            if (active === first || !dialog.contains(active)) {
                event.preventDefault();
                last.focus();
            }
        } else if (active === last || !dialog.contains(active)) {
            event.preventDefault();
            first.focus();
        }
    };

    if (!isOpen) return null;
    // Pedagogy V3: the desk renders inside PlayableApp's `relative z-10` container, where this dialog's
    // own z-index can never lift it above the fixed settings gear (z-50 in the root stacking context), so
    // on a phone the gear sat on top of the header's close button (axe WCAG 2.2 `target-size`, found by
    // the V3 browser spec). A portal into <body> puts the dialog in the root stacking context, above
    // every fixed control, exactly like the educator's Printable Worksheet.
    if (typeof document === 'undefined') return null;

    const echo = memoryEcho && memoryEcho.monsters.length > 0 ? memoryEcho : null;
    const echoCount = echo ? echo.monsters.length : 0;
    const stageCounts = (echo?.resolved ?? []).reduce((totals, item) => {
        totals[item.probe.stage] += 1;
        return totals;
    }, { 'day-1': 0, 'day-7': 0 } as Record<RetentionProbeStage, number>);
    const echoWaiting = echo ? Math.max(0, echo.dueCount - echoCount) : 0;

    return createPortal(
        <div
            className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-background/80 p-3 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={onClose}
            data-testid="srs-dashboard-backdrop"
        >
            <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                data-testid="srs-dashboard"
                data-reduced-motion={reduceMotion ? 'true' : 'false'}
                initial={reduceMotion ? false : { scale: 0.96, y: 16, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={{ duration: 0.2 }}
                onKeyDown={handleDialogKeyDown}
                onClick={(event) => event.stopPropagation()}
                className="my-auto flex max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-2xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl"
            >
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border p-4 sm:p-5">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary" aria-hidden="true">
                            <Brain className="h-6 w-6 shrink-0" />
                        </div>
                        <div className="min-w-0">
                            <h2
                                id={titleId}
                                lang={language === 'zh' ? 'zh-CN' : 'en'}
                                className="break-words text-xl font-black leading-tight text-foreground sm:text-2xl"
                            >
                                {copy.title}
                            </h2>
                            <p className="mt-0.5 break-words text-sm text-muted-foreground">{copy.subtitle}</p>
                        </div>
                    </div>
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={onClose}
                        aria-label={copy.close}
                        data-testid="srs-close"
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border bg-background/70 text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        <X className="h-5 w-5 shrink-0" aria-hidden="true" />
                    </button>
                </div>

                <div
                    role="region"
                    aria-label={copy.bodyLabel}
                    tabIndex={0}
                    data-testid="srs-dashboard-body"
                    className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:p-6"
                >
                    {isLoading ? (
                        <p role="status" className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
                            <Brain className={`h-5 w-5 shrink-0${reduceMotion ? '' : ' animate-spin'}`} aria-hidden="true" />
                            {copy.loading}
                        </p>
                    ) : (
                        <>
                            {/* 1 · Memory Echo (24h / 7d retention checks) */}
                            <section
                                aria-labelledby={`${titleId}-echo`}
                                data-testid="srs-memory-echo"
                                data-due={echo ? 'true' : 'false'}
                                className="min-w-0 rounded-3xl border border-amber-500/40 bg-amber-50/70 p-4 dark:bg-amber-500/10"
                            >
                                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                                    <h3
                                        id={`${titleId}-echo`}
                                        className="flex min-w-0 items-center gap-2 text-sm font-black uppercase tracking-wide text-amber-900 dark:text-amber-200"
                                    >
                                        <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        {copy.echoTitle}
                                    </h3>
                                    {echo && (
                                        <span
                                            className="inline-flex min-h-[28px] max-w-full items-center rounded-full border border-amber-700/40 bg-amber-100/80 px-2.5 text-xs font-black tabular-nums text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                                            data-testid="srs-echo-count"
                                        >
                                            {fill(copy.echoReadyBadge, { count: echoCount })}
                                        </span>
                                    )}
                                </div>
                                <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-200">{copy.echoSubtitle}</p>

                                {echo ? (
                                    <>
                                        <div className="mt-3 flex min-w-0 flex-wrap gap-2" data-testid="srs-echo-stages">
                                            {STAGE_ORDER.filter((stage) => stageCounts[stage] > 0).map((stage) => (
                                                <span
                                                    key={stage}
                                                    data-testid={`srs-echo-stage-${stage}`}
                                                    className="inline-flex min-h-[28px] max-w-full items-center rounded-full border border-amber-700/40 bg-amber-100/70 px-2.5 text-xs font-black tabular-nums text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                                                >
                                                    {copy.echoStages[stage]}
                                                    {stageCounts[stage] > 1 ? ` ×${stageCounts[stage]}` : ''}
                                                </span>
                                            ))}
                                        </div>

                                        <ul className="mt-3 flex min-w-0 flex-col gap-1.5" aria-label={copy.echoSkills} data-testid="srs-echo-skills">
                                            {echo.objectiveIds.map((objectiveId) => {
                                                const gremlin = gremlinForObjective(objectiveId);
                                                return (
                                                    <li key={objectiveId} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                                                        <span lang={language === 'zh' ? 'zh-CN' : 'en'} className="min-w-0 break-words font-bold text-foreground">
                                                            {objectiveTitle(objectiveId, language)}
                                                        </span>
                                                        {gremlin && <GremlinBadge gremlin={gremlin} language={language} testId={`srs-echo-gremlin-${gremlin.id}`} />}
                                                    </li>
                                                );
                                            })}
                                        </ul>

                                        <p lang={language === 'zh' ? 'zh-CN' : 'en'} className="mt-3 text-sm leading-relaxed text-foreground">
                                            {copy.echoEvidence}
                                        </p>
                                        {echoWaiting > 0 && (
                                            <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-200" data-testid="srs-echo-waiting">
                                                {fill(copy.echoWaiting, { count: echoWaiting, plural: echoWaiting === 1 ? ' is' : 's are' })}
                                            </p>
                                        )}

                                        {onStartMemoryEcho ? (
                                            <button
                                                type="button"
                                                onClick={handleLaunchMemoryEcho}
                                                data-testid="srs-launch-memory-echo"
                                                className="mt-4 inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-3 text-base font-black text-amber-950 transition-colors hover:bg-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 focus-visible:ring-offset-2 focus-visible:ring-offset-amber-50 dark:focus-visible:ring-amber-300 dark:focus-visible:ring-offset-card"
                                            >
                                                <PlayCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                                                <span className="min-w-0 break-words">{fill(copy.echoLaunch, { count: echoCount })}</span>
                                            </button>
                                        ) : (
                                            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{copy.echoNoLauncher}</p>
                                        )}
                                    </>
                                ) : (
                                    <p
                                        className="mt-3 text-sm leading-relaxed text-foreground"
                                        data-testid="srs-memory-echo-empty"
                                    >
                                        {copy.echoEmpty}
                                    </p>
                                )}
                            </section>

                            {/* 2 · Spaced Review Cards (FSRS) */}
                            <section
                                aria-labelledby={`${titleId}-review`}
                                data-testid="srs-spaced-review"
                                className="min-w-0 rounded-3xl border border-border bg-card/60 p-4"
                            >
                                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                                    <h3
                                        id={`${titleId}-review`}
                                        className="flex min-w-0 items-center gap-2 text-sm font-black uppercase tracking-wide text-primary"
                                    >
                                        <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        {copy.reviewTitle}
                                    </h3>
                                    {stats && (
                                        <span className="min-w-0 break-words text-xs font-bold tabular-nums text-muted-foreground" data-testid="srs-due-count">
                                            {fill(copy.dueCount, { count: stats.due })}
                                        </span>
                                    )}
                                </div>
                                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{copy.reviewSubtitle}</p>

                                {stats && (
                                    <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="srs-stats">
                                        <StatTile icon={Clock} label={copy.statDue} value={stats.due} testId="srs-stat-due" />
                                        <StatTile icon={Layers} label={copy.statLearning} value={stats.learning} testId="srs-stat-learning" />
                                        <StatTile icon={BookOpen} label={copy.statReview} value={stats.review} testId="srs-stat-review" />
                                        <StatTile icon={Brain} label={copy.statCards} value={stats.total} testId="srs-stat-total" />
                                    </dl>
                                )}

                                {profile && (
                                    <div className="mt-3 rounded-2xl border border-border/60 bg-background/40 p-3" data-testid="srs-rhythm">
                                        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold text-foreground">
                                            <span className="inline-flex min-w-0 items-center gap-1.5">
                                                <Flame className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                                                <span className="min-w-0 break-words tabular-nums">
                                                    {fill(copy.activeDays, { count: profile.dailyStreak, plural: profile.dailyStreak === 1 ? '' : 's' })}
                                                </span>
                                            </span>
                                            <span className="inline-flex min-w-0 items-center gap-1.5">
                                                <CalendarCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                                                <span className="min-w-0 break-words tabular-nums">
                                                    {fill(copy.todayPractice, { earned: profile.dailyXpEarned, goal: profile.dailyXpGoal })}
                                                </span>
                                            </span>
                                        </div>
                                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{copy.todayNote}</p>
                                    </div>
                                )}

                                {dueCards.length > 0 ? (
                                    <ul className="mt-3 flex min-w-0 flex-col gap-2" aria-label={copy.dueList} data-testid="srs-due-cards">
                                        {dueCards.slice(0, 5).map((card, index) => {
                                            const gremlin = gremlinForObjective(card.learningObjectiveId);
                                            const stateLabel = copy.stateLabels[card.state] ?? copy.stateLabels[0];
                                            const dotClass = copy.stateDots[card.state] ?? copy.stateDots[0];
                                            const objective = card.learningObjectiveId ? objectiveTitle(card.learningObjectiveId, language) : '';
                                            return (
                                                <li
                                                    key={card.id ?? `due-${index}`}
                                                    className="min-w-0 rounded-2xl border border-border/60 bg-background/60 p-3"
                                                    data-testid={`srs-due-card-${index}`}
                                                >
                                                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                                                        <span className="inline-flex min-h-[24px] max-w-full shrink-0 items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-foreground">
                                                            <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
                                                            {stateLabel}
                                                        </span>
                                                        {gremlin && <GremlinBadge gremlin={gremlin} language={language} testId={`srs-due-gremlin-${index}`} />}
                                                        {objective && (
                                                            <span className="min-w-0 break-words text-[11px] font-bold text-muted-foreground">{objective}</span>
                                                        )}
                                                    </div>
                                                    <p className="mt-1.5 w-full truncate text-sm text-foreground">{card.question}</p>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                ) : (
                                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground" data-testid="srs-review-empty">
                                        {copy.reviewEmpty}
                                    </p>
                                )}

                                {dueCards.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleStartReview}
                                        data-testid="srs-start-review"
                                        className="mt-4 inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3 text-base font-black text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    >
                                        <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
                                        <span className="min-w-0 break-words">{fill(copy.startReview, { count: dueCards.length })}</span>
                                    </button>
                                )}
                            </section>

                            <p className="text-center text-xs leading-relaxed text-muted-foreground">{copy.tip}</p>
                        </>
                    )}
                </div>
            </motion.div>
        </div>,
        document.body
    );
}
