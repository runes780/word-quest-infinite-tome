'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { BookMarked, Bug, Clock, RefreshCw, Swords, Trash2, TrendingUp, X } from 'lucide-react';
import { useSettingsStore } from '@/store/settingsStore';
import { useGameStore } from '@/store/gameStore';
import { deleteMistake, getMistakes, type MistakeRecord } from '@/lib/data/mistakes';
import { getCardByQuestionText, getMemoryStatus, type FSRSCard } from '@/db/db';
import { gremlinName, gremlinTagline, gremlinStrategyTip, type GremlinProfile, type UiLanguage } from '@/lib/data/gremlins';
import { lookupDistractorFeedback } from '@/lib/data/distractorFeedback';
import { getActiveUnitPack } from '@/lib/data/learningRunAdapter';
import {
    buildCasebookReviewContext,
    buildGremlinCounterAttackLaunch,
    buildSafeReviewMonsterFromMistake,
    groupMistakesByGremlin,
    type CasebookGremlinKey,
    type GremlinMistakeGroup
} from '@/lib/data/gremlinCasebook';

/**
 * Gremlin Casebook · Pedagogy V3 / Q05 (the V3 `MistakeNotebook`; the exported name is unchanged
 * so every existing mount keeps working).
 *
 * The learner's local mistakes are filed under the Misconception Gremlin that tricked them.
 * Each Gremlin group carries a bilingual strategy tip and a one-tap, zero-AI Counter-Attack
 * practice session built from reviewed chapter items; each case can be replayed on its own.
 *
 * Replaying a case ("Practice This Item") never silently does nothing and never breaks learning
 * data: mid-battle it is injected right after the current question; on the desk or the mission
 * report it starts a focused, calm one-item review session; inside an Evidence Expedition
 * encounter it is saved to the revenge queue instead, because an encounter must contain only
 * its own node's questions for its evidence summary to stay honest. A Counter-Attack replaces
 * the session, so it is offered between battles only.
 *
 * Accessibility contract (V3 standard, mirrors `SRSDashboard` / `DailyChallenge`): `role="dialog"`
 * with `aria-modal` and `aria-labelledby` on the heading; Escape cancels an open delete
 * confirmation first and closes the Casebook otherwise; focus moves into the dialog on open and
 * returns to the floating trigger on close; Tab cycles inside the dialog; the scrollable body is
 * a focusable, labelled region (`scrollable-region-focusable`); every control is at least 44 px;
 * `useReducedMotion()` disables the entrance animation; badges keep WCAG AA contrast in light and
 * dark mode.
 */

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card';
const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

/** Every learner-facing string exists in both languages with the same shape. */
interface Copy {
    trigger: string;
    triggerVisible: string;
    title: string;
    subtitle: string;
    close: string;
    bodyLabel: string;
    loading: string;
    empty: string;
    total: (count: number) => string;
    all: string;
    generalName: string;
    generalTip: string;
    tagline: string;
    strategyTip: string;
    counterAttack: string;
    counterAttackBlocked: string;
    practice: string;
    practiceQueued: string;
    practiceUnavailable: string;
    remove: string;
    confirmDelete: string;
    confirmHint: string;
    cancel: string;
    delete: string;
    deleted: string;
    correct: string;
    yourAnswer: string;
    trapCue: string;
    explanation: string;
    notTracked: string;
    retrievability: string;
    stability: string;
    daysUnit: string;
    filterLabel: string;
    due: string;
    inDays: (days: number) => string;
    memory: string;
}

const COPY: Record<UiLanguage, Copy> = {
    en: {
        trigger: 'Open Gremlin Casebook',
        triggerVisible: 'Casebook',
        title: 'Gremlin Casebook',
        subtitle: 'Every mistake is a Gremlin’s trick. Learn the move, then counter-attack — no timer, and trying again is always free.',
        close: 'Close Gremlin Casebook',
        bodyLabel: 'Gremlin Casebook content',
        loading: 'Reading your casebook…',
        empty: 'No cases yet. A mistake you make will be filed here with the Gremlin behind it and the move that beats it.',
        total: (count: number) => (count === 1 ? '1 case' : `${count} cases`),
        all: 'All',
        generalName: 'Other cases',
        generalTip: 'These slips do not match a Gremlin yet. Read the question again slowly; the clue is inside it.',
        tagline: 'The trick',
        strategyTip: 'Strategy tip',
        counterAttack: 'Counter-Attack Practice',
        counterAttackBlocked: 'Counter-Attack starts between battles. Finish this one first.',
        practice: 'Practice This Item',
        practiceQueued: 'Saved for your next session',
        practiceUnavailable: 'This record cannot be replayed',
        remove: 'Remove',
        confirmDelete: 'Delete this case?',
        confirmHint: 'This only removes the note. Your learning history is not changed.',
        cancel: 'Cancel',
        delete: 'Delete',
        deleted: 'Case deleted',
        correct: 'Correct',
        yourAnswer: 'Your answer',
        trapCue: 'Trap cue',
        explanation: 'Why',
        notTracked: 'Not tracked',
        retrievability: 'Retrievability',
        stability: 'Stability',
        daysUnit: 'd',
        filterLabel: 'Filter by Gremlin',
        due: 'Due',
        inDays: (days: number) => `${days}d`,
        memory: 'Memory'
    },
    zh: {
        trigger: '打开捣蛋鬼档案',
        triggerVisible: '档案',
        title: '捣蛋鬼档案',
        subtitle: '每道错题都是捣蛋鬼的把戏。学会破解招数，再反击它——没有计时，随时可以再来一次。',
        close: '关闭捣蛋鬼档案',
        bodyLabel: '捣蛋鬼档案内容',
        loading: '正在读取档案…',
        empty: '还没有案例。你做错的题会记在这里，并标出背后的捣蛋鬼和破解它的招数。',
        total: (count: number) => `${count} 条案例`,
        all: '全部',
        generalName: '其他案例',
        generalTip: '这些小失误暂时对不上哪只捣蛋鬼。慢慢再读一遍题目，线索就藏在里面。',
        tagline: '把戏',
        strategyTip: '破解招数',
        counterAttack: '反击练习',
        counterAttackBlocked: '反击练习在战斗之间开始，先完成这一场吧。',
        practice: '练这一题',
        practiceQueued: '已保存到下一场',
        practiceUnavailable: '这条记录无法重练',
        remove: '移除',
        confirmDelete: '删除这条案例吗？',
        confirmHint: '只移除这条笔记，不会改变你的学习记录。',
        cancel: '取消',
        delete: '删除',
        deleted: '案例已删除',
        correct: '正确答案',
        yourAnswer: '你的选择',
        trapCue: '陷阱提示',
        explanation: '原因',
        notTracked: '未追踪',
        retrievability: '可提取性',
        stability: '稳定性',
        daysUnit: '天',
        filterLabel: '按捣蛋鬼筛选',
        due: '需复习',
        inDays: (days: number) => `${days}天后`,
        memory: '记忆'
    }
};

type MemoryStatus = ReturnType<typeof getMemoryStatus>;
type CasebookRecord = MistakeRecord & { fsrsCard?: FSRSCard | null; memoryStatus?: MemoryStatus };

// --- Small presentational pieces -----------------------------------------------------------

const PRIMARY_BUTTON = `inline-flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;
const CARD_BUTTON = `inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;

/**
 * A Gremlin's glyph chip. Pedagogy V3 (Q05 follow-up, found by the V3 browser spec): the glyphs are text,
 * and the raw Okabe-Ito `accent.hex` is a graphics colour — `#D55E00` on white measured 3.86:1 (serious axe
 * `color-contrast`), and the declared `accent.token` fails AA for three of the six Gremlins too. So the hue
 * rides on the chip as a decorative tint and the glyph itself stays in `text-foreground`, which is AA in
 * light and dark mode by construction. Identity never rests on colour alone: the glyph and the name carry it.
 */
function gremlinChipTint(gremlin: GremlinProfile): CSSProperties {
    return { backgroundColor: `${gremlin.accent.hex}29` };
}

/** WCAG AA in light and dark mode: never the pale red / green tints the pre-V3 card used. */
const CORRECT_BADGE = 'border-emerald-700/40 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300';
const WRONG_BADGE = 'border-amber-700/40 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300';
const CARD_BUTTON_PRIMARY = `${CARD_BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`;
const CARD_BUTTON_SECONDARY = `${CARD_BUTTON} bg-secondary text-secondary-foreground hover:bg-secondary/80`;
const CARD_BUTTON_DANGER = `${CARD_BUTTON} bg-red-700 text-white hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500 dark:text-white`;

function AnswerBadge({ tone, label, value }: { tone: 'correct' | 'wrong'; label: string; value: string }) {
    return (
        <span
            className={`inline-flex min-w-0 max-w-full items-start gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold leading-snug [overflow-wrap:anywhere] ${tone === 'correct' ? CORRECT_BADGE : WRONG_BADGE}`}
            data-testid={`casebook-badge-${tone}`}
        >
            <span aria-hidden="true" className="shrink-0">{tone === 'correct' ? '✓' : '✗'}</span>
            <span className="min-w-0 break-words">
                <span className="sr-only">{label}: </span>{value}
            </span>
        </span>
    );
}

/** Compact FSRS memory line: the numbers carry the meaning, the bar is decorative. */
function MemoryIndicator({ status, copy, isZh }: { status: MemoryStatus; copy: Copy; isZh: boolean }) {
    const retrievabilityPercent = Math.round(status.retrievability * 100);
    const stabilityDays = Math.round(status.stability * 10) / 10;
    const barColor = status.retrievability >= 0.9
        ? 'bg-emerald-600 dark:bg-emerald-400'
        : status.retrievability >= 0.7
            ? 'bg-amber-500'
            : status.retrievability >= 0.5
                ? 'bg-orange-600'
                : 'bg-rose-600';
    const dueLabel = status.daysUntilDue > 0 ? copy.inDays(Math.ceil(status.daysUntilDue)) : copy.due;

    return (
        <div className="min-w-0 rounded-xl border border-border/60 bg-background/60 p-3 text-xs text-muted-foreground" data-testid="casebook-memory" aria-label={copy.memory}>
            <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold text-foreground">
                    <span aria-hidden="true" className="shrink-0">{status.statusEmoji}</span>
                    <span className="min-w-0 break-words">{isZh ? status.statusText.zh : status.statusText.en}</span>
                </span>
                <span className="shrink-0">{dueLabel}</span>
            </div>
            <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1"><TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{copy.retrievability}</span></span>
                <span className="shrink-0 font-mono tabular-nums">{retrievabilityPercent}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                <div className={`h-full ${barColor}`} style={{ width: `${retrievabilityPercent}%` }} />
            </div>
            <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1"><Clock className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{copy.stability}</span></span>
                <span className="shrink-0 font-mono tabular-nums">{stabilityDays}{copy.daysUnit}</span>
            </div>
        </div>
    );
}

// --- Dialog --------------------------------------------------------------------------------

interface CasebookDialogProps {
    onClose: () => void;
    returnFocusRef: RefObject<HTMLButtonElement | null>;
}

function CasebookDialog({ onClose, returnFocusRef }: CasebookDialogProps) {
    const { language } = useSettingsStore();
    const isZh = language === 'zh';
    const uiLanguage: UiLanguage = isZh ? 'zh' : 'en';
    const copy = COPY[uiLanguage];
    const reduceMotion = useReducedMotion();
    const titleId = useId();
    const subtitleId = useId();
    const bodyId = useId();

    const questions = useGameStore((state) => state.questions);
    const isGameOver = useGameStore((state) => state.isGameOver);
    const isVictory = useGameStore((state) => state.isVictory);
    const activeLearningRun = useGameStore((state) => state.activeLearningRun);
    const startGame = useGameStore((state) => state.startGame);
    const injectQuestion = useGameStore((state) => state.injectQuestion);
    const addToRevengeQueue = useGameStore((state) => state.addToRevengeQueue);

    const [records, setRecords] = useState<CasebookRecord[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [filter, setFilter] = useState<CasebookGremlinKey | 'all'>('all');
    const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
    const [queuedIds, setQueuedIds] = useState<readonly number[]>([]);
    const [announcement, setAnnouncement] = useState('');

    const dialogRef = useRef<HTMLDivElement | null>(null);
    const cancelButtonRef = useRef<HTMLButtonElement | null>(null);

    // An encounter is in progress until its report replaces it. Replaying a case is safe inside an
    // ordinary battle (the item is injected next); an Evidence Expedition encounter may only hold
    // its own node's questions, so a replay there is saved for the next ordinary session.
    const encounterInProgress = questions.length > 0 && !isGameOver && !isVictory;
    const inLearningRunEncounter = encounterInProgress && Boolean(activeLearningRun?.selectedNodeId);

    // Read the local records once per open (every source is an IndexedDB read). One failing read
    // degrades to an honest notice instead of a broken dialog.
    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                const data = await getMistakes();
                const withMemory = await Promise.all((Array.isArray(data) ? data : []).map(async (record) => {
                    try {
                        const fsrsCard = await getCardByQuestionText(record.questionText);
                        return { ...record, fsrsCard, memoryStatus: fsrsCard ? getMemoryStatus(fsrsCard) : undefined };
                    } catch (error) {
                        console.error('Gremlin Casebook: memory status unreadable for one record.', error);
                        return { ...record, fsrsCard: null, memoryStatus: undefined };
                    }
                }));
                if (cancelled) return;
                setRecords(withMemory);
            } catch (error) {
                console.error('Gremlin Casebook: local records unreadable.', error);
                if (!cancelled) setLoadFailed(true);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    // Focus: move into the dialog on open, hand it back to the floating trigger on close. The trigger
    // outlives the dialog, so the element captured at open is the one to return to.
    useEffect(() => {
        const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const trigger = returnFocusRef.current;
        dialogRef.current?.focus();
        return () => {
            if (trigger?.isConnected) trigger.focus();
            else if (previouslyFocused?.isConnected) previouslyFocused.focus();
        };
    }, [returnFocusRef]);

    // Escape cancels an open delete confirmation first; only then does it close the Casebook.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            if (deleteConfirm !== null) setDeleteConfirm(null);
            else onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [deleteConfirm, onClose]);

    // A delete confirmation that just opened takes focus to its safe choice (Cancel).
    useEffect(() => {
        if (deleteConfirm === null) return;
        cancelButtonRef.current?.focus();
    }, [deleteConfirm]);

    const groups = useMemo(() => groupMistakesByGremlin(records), [records]);
    const activeFilter: CasebookGremlinKey | 'all' = filter !== 'all' && groups.some((group) => group.key === filter) ? filter : 'all';
    const visibleGroups = activeFilter === 'all' ? groups : groups.filter((group) => group.key === activeFilter);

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

    const handleCounterAttack = useCallback((gremlin: GremlinProfile) => {
        if (encounterInProgress) return;
        const launch = buildGremlinCounterAttackLaunch(gremlin.id, { activePack: getActiveUnitPack(), language: uiLanguage });
        if (launch.monsters.length === 0) return;
        startGame(launch.monsters, launch.context, 'srs');
        onClose();
    }, [encounterInProgress, onClose, startGame, uiLanguage]);

    const handlePractice = useCallback((record: MistakeRecord, gremlin: GremlinProfile | null) => {
        const monster = buildSafeReviewMonsterFromMistake(record, record.explanation);
        if (!monster) return;
        if (inLearningRunEncounter) {
            addToRevengeQueue(monster);
            const id = record.id;
            if (typeof id === 'number') setQueuedIds((previous) => Array.from(new Set([...previous, id])));
            setAnnouncement(copy.practiceQueued);
            return;
        }
        if (encounterInProgress) {
            injectQuestion(monster);
        } else {
            startGame([monster], buildCasebookReviewContext(gremlin, uiLanguage), 'srs');
        }
        onClose();
    }, [addToRevengeQueue, copy.practiceQueued, encounterInProgress, inLearningRunEncounter, injectQuestion, onClose, startGame, uiLanguage]);

    const handleDelete = useCallback(async (id: number) => {
        await deleteMistake(id);
        setRecords((previous) => previous.filter((record) => record.id !== id));
        setQueuedIds((previous) => previous.filter((queuedId) => queuedId !== id));
        setDeleteConfirm(null);
        setAnnouncement(copy.deleted);
    }, [copy.deleted]);

    const pillClass = (active: boolean) => `inline-flex min-h-[44px] min-w-0 max-w-full items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold leading-snug transition-colors [overflow-wrap:anywhere] ${active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-secondary'} ${FOCUS_RING}`;

    return (
        <div
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-background/80 p-3 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={onClose}
            data-testid="casebook-backdrop"
        >
            <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={subtitleId}
                tabIndex={-1}
                lang={isZh ? 'zh-CN' : 'en'}
                data-testid="casebook-dialog"
                data-reduced-motion={reduceMotion ? 'true' : 'false'}
                initial={reduceMotion ? false : { scale: 0.97, y: 16, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { scale: 0.97, y: 16, opacity: 0 }}
                transition={{ duration: 0.2 }}
                onKeyDown={handleDialogKeyDown}
                onClick={(event) => event.stopPropagation()}
                className="my-auto flex max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl outline-none"
            >
                <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 pb-4 pt-5">
                    <div className="min-w-0">
                        <h2 id={titleId} className="min-w-0 text-xl font-bold leading-snug text-foreground sm:text-2xl [overflow-wrap:anywhere]">{copy.title}</h2>
                        <p id={subtitleId} className="mt-1 min-w-0 text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">{copy.subtitle}</p>
                        {!isLoading && !loadFailed && (
                            <p className="mt-2 inline-flex min-h-[28px] min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-xs font-bold text-foreground" data-testid="casebook-total">
                                <Bug className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="min-w-0 break-words">{copy.total(records.length)}</span>
                            </p>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={copy.close}
                        data-testid="casebook-close"
                        className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border bg-card px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground ${FOCUS_RING}`}
                    >
                        <X className="h-5 w-5 shrink-0" aria-hidden="true" />
                    </button>
                </header>

                <div
                    role="region"
                    aria-label={copy.bodyLabel}
                    tabIndex={0}
                    id={bodyId}
                    data-testid="casebook-body"
                    className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                >
                    <div className="sr-only" aria-live="polite" data-testid="casebook-announcement">{announcement}</div>

                    {isLoading ? (
                        <div role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground" data-testid="casebook-status">
                            <RefreshCw className={`h-4 w-4 ${reduceMotion ? '' : 'animate-spin'}`} aria-hidden="true" />
                            <span>{copy.loading}</span>
                        </div>
                    ) : loadFailed ? (
                        <div className="py-8 text-center text-sm text-foreground" role="alert" data-testid="casebook-error">{copy.generalTip}</div>
                    ) : records.length === 0 ? (
                        <div className="py-8 text-center" data-testid="casebook-empty">
                            <BookMarked className="mx-auto mb-3 h-12 w-12 text-primary/50" aria-hidden="true" />
                            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{copy.empty}</p>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-4">
                            {encounterInProgress && (
                                <p className="rounded-xl border border-border bg-secondary/40 px-3 py-2 text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]" data-testid="casebook-encounter-note">
                                    {copy.counterAttackBlocked}
                                </p>
                            )}

                            <div className="flex min-w-0 flex-wrap gap-2" role="group" aria-label={copy.filterLabel} data-testid="casebook-filters">
                                <button
                                    type="button"
                                    onClick={() => setFilter('all')}
                                    aria-pressed={activeFilter === 'all'}
                                    data-testid="casebook-filter-all"
                                    className={pillClass(activeFilter === 'all')}
                                >
                                    <span className="min-w-0 break-words">{copy.all}</span>
                                    <span className="shrink-0 rounded-full bg-background/60 px-1.5 font-black tabular-nums text-foreground">{records.length}</span>
                                </button>
                                {groups.map((group) => (
                                    <button
                                        key={group.key}
                                        type="button"
                                        onClick={() => setFilter(group.key)}
                                        aria-pressed={activeFilter === group.key}
                                        data-testid={`casebook-filter-${group.key}`}
                                        className={pillClass(activeFilter === group.key)}
                                    >
                                        <span
                                            className="inline-flex h-6 min-w-[1.5rem] shrink-0 items-center justify-center rounded-md px-1.5 font-black text-foreground"
                                            style={group.gremlin ? gremlinChipTint(group.gremlin) : undefined}
                                            aria-hidden="true"
                                        >{group.gremlin?.glyph ?? '•'}</span>
                                        <span className="min-w-0 break-words">{group.gremlin ? gremlinName(group.gremlin, uiLanguage) : copy.generalName}</span>
                                        <span className="shrink-0 rounded-full bg-background/60 px-1.5 font-black tabular-nums text-foreground">{group.records.length}</span>
                                    </button>
                                ))}
                            </div>

                            {visibleGroups.map((group) => (
                                <GremlinGroup
                                    key={group.key}
                                    group={group}
                                    copy={copy}
                                    language={uiLanguage}
                                    isZh={isZh}
                                    encounterInProgress={encounterInProgress}
                                    deleteConfirm={deleteConfirm}
                                    queuedIds={queuedIds}
                                    cancelButtonRef={cancelButtonRef}
                                    onCounterAttack={handleCounterAttack}
                                    onPractice={handlePractice}
                                    onAskDelete={setDeleteConfirm}
                                    onCancelDelete={() => setDeleteConfirm(null)}
                                    onDelete={handleDelete}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </motion.div>
        </div>
    );
}

// --- Gremlin group -------------------------------------------------------------------------

interface GremlinGroupProps {
    group: GremlinMistakeGroup<CasebookRecord>;
    copy: Copy;
    language: UiLanguage;
    isZh: boolean;
    encounterInProgress: boolean;
    deleteConfirm: number | null;
    queuedIds: readonly number[];
    cancelButtonRef: RefObject<HTMLButtonElement | null>;
    onCounterAttack: (gremlin: GremlinProfile) => void;
    onPractice: (record: MistakeRecord, gremlin: GremlinProfile | null) => void;
    onAskDelete: (id: number | null) => void;
    onCancelDelete: () => void;
    onDelete: (id: number) => void;
}

function GremlinGroup({
    group,
    copy,
    language,
    isZh,
    encounterInProgress,
    deleteConfirm,
    queuedIds,
    cancelButtonRef,
    onCounterAttack,
    onPractice,
    onAskDelete,
    onCancelDelete,
    onDelete
}: GremlinGroupProps) {
    const { gremlin } = group;
    const headingId = useId();
    const tipId = useId();
    const otherLanguage: UiLanguage = language === 'zh' ? 'en' : 'zh';

    return (
        <section
            aria-labelledby={headingId}
            aria-describedby={tipId}
            data-testid={`casebook-group-${group.key}`}
            className="min-w-0 rounded-2xl border border-border/60 bg-background/60 p-3 sm:p-4"
        >
            <div className="flex min-w-0 flex-col gap-2">
                <h3 id={headingId} className="flex min-w-0 items-center gap-2 text-base font-bold text-foreground [overflow-wrap:anywhere]">
                    <span
                        className="inline-flex h-8 min-w-[2.5rem] shrink-0 items-center justify-center rounded-lg border border-border px-1.5 text-[11px] font-black text-foreground"
                        style={gremlin ? gremlinChipTint(gremlin) : undefined}
                        aria-hidden="true"
                    >
                        {gremlin?.glyph ?? '•'}
                    </span>
                    <span className="min-w-0 break-words">{gremlin ? gremlinName(gremlin, language) : copy.generalName}</span>
                    <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs font-black tabular-nums text-secondary-foreground">{group.records.length}</span>
                </h3>
                {gremlin && (
                    <p className="min-w-0 text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]" data-testid={`casebook-tagline-${group.key}`}>
                        <span className="sr-only">{copy.tagline}: </span>{gremlinTagline(gremlin, language)}
                    </p>
                )}
            </div>

            {/* Bilingual strategy tip: the UI language first, the other language right below it. */}
            <div
                id={tipId}
                className="mt-3 min-w-0 rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm leading-relaxed [overflow-wrap:anywhere]"
                data-testid={`casebook-strategy-${group.key}`}
            >
                <p className="text-xs font-black uppercase tracking-wide text-primary">{copy.strategyTip}</p>
                <p className="mt-1 font-semibold text-foreground">{gremlin ? gremlinStrategyTip(gremlin, language) : copy.generalTip}</p>
                {gremlin && (
                    <p className="mt-1 text-xs text-muted-foreground" lang={language === 'zh' ? 'en' : 'zh-CN'}>{gremlinStrategyTip(gremlin, otherLanguage)}</p>
                )}
            </div>

            {gremlin && (
                <button
                    type="button"
                    onClick={() => onCounterAttack(gremlin)}
                    disabled={encounterInProgress}
                    data-testid={`casebook-counter-attack-${group.key}`}
                    className={`${PRIMARY_BUTTON} mt-3 w-full sm:w-auto`}
                >
                    <Swords className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">{copy.counterAttack}</span>
                </button>
            )}

            <ul className="mt-3 flex min-w-0 flex-col gap-3" aria-label={gremlin ? gremlinName(gremlin, language) : copy.generalName}>
                {group.records.map((record) => (
                    <CaseCard
                        key={record.id ?? `${record.questionText}-${record.timestamp}`}
                        record={record}
                        gremlin={gremlin}
                        copy={copy}
                        isZh={isZh}
                        language={language}
                        confirmOpen={deleteConfirm !== null && deleteConfirm === record.id}
                        queued={typeof record.id === 'number' && queuedIds.includes(record.id)}
                        cancelButtonRef={cancelButtonRef}
                        onPractice={onPractice}
                        onAskDelete={onAskDelete}
                        onCancelDelete={onCancelDelete}
                        onDelete={onDelete}
                    />
                ))}
            </ul>
        </section>
    );
}

// --- Case card -----------------------------------------------------------------------------

interface CaseCardProps {
    record: CasebookRecord;
    gremlin: GremlinProfile | null;
    copy: Copy;
    isZh: boolean;
    language: UiLanguage;
    confirmOpen: boolean;
    queued: boolean;
    cancelButtonRef: RefObject<HTMLButtonElement | null>;
    onPractice: (record: MistakeRecord, gremlin: GremlinProfile | null) => void;
    onAskDelete: (id: number | null) => void;
    onCancelDelete: () => void;
    onDelete: (id: number) => void;
}

function CaseCard({ record, gremlin, copy, isZh, language, confirmOpen, queued, cancelButtonRef, onPractice, onAskDelete, onCancelDelete, onDelete }: CaseCardProps) {
    // Built once per card: the same safe monster the Practice button launches.
    const { replayable, trapCue } = useMemo(() => {
        const monster = buildSafeReviewMonsterFromMistake(record, record.explanation);
        return {
            replayable: monster !== null,
            // The reviewed item's own coaching for the option the learner actually picked, when it exists.
            trapCue: monster ? lookupDistractorFeedback(monster.distractorFeedback, record.wrongAnswer, language) : null
        };
    }, [record, language]);
    const explanation = record.mentorAnalysis || record.explanation;

    return (
        <li className="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-4" data-testid={`casebook-card-${record.id ?? 'pending'}`}>
            <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                    <time dateTime={Number.isFinite(record.timestamp) ? new Date(record.timestamp).toISOString() : undefined}>
                        {new Date(record.timestamp).toLocaleString(isZh ? 'zh-CN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                    </time>
                </p>
                <p className="mt-1 break-words text-sm font-semibold text-foreground [overflow-wrap:anywhere] sm:text-base" data-testid="casebook-question">{record.questionText}</p>

                <div className="mt-2 flex min-w-0 flex-col gap-1.5 sm:flex-row sm:flex-wrap">
                    <AnswerBadge tone="correct" label={copy.correct} value={record.correctAnswer} />
                    <AnswerBadge tone="wrong" label={copy.yourAnswer} value={record.wrongAnswer} />
                </div>

                {trapCue ? (
                    <p className="mt-2 flex min-w-0 flex-col gap-0.5 text-xs leading-relaxed [overflow-wrap:anywhere] sm:text-sm" data-testid="casebook-trap-cue">
                        <span className="min-w-0 break-words font-black text-foreground">{copy.trapCue}</span>
                        <span className="min-w-0 break-words text-muted-foreground">{trapCue.tip}</span>
                    </p>
                ) : explanation ? (
                    <p className="mt-2 flex min-w-0 flex-col gap-0.5 text-xs leading-relaxed [overflow-wrap:anywhere] sm:text-sm" data-testid="casebook-explanation">
                        <span className="min-w-0 break-words font-black text-foreground">{copy.explanation}</span>
                        <span className="min-w-0 break-words text-muted-foreground">{explanation}</span>
                    </p>
                ) : null}

                {record.memoryStatus ? <div className="mt-3"><MemoryIndicator status={record.memoryStatus} copy={copy} isZh={isZh} /></div> : (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Bug className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{copy.notTracked}</p>
                )}
            </div>

            {queued && (
                <p role="status" className="mt-3 rounded-xl border border-border bg-secondary/40 px-3 py-2 text-xs font-semibold text-foreground" data-testid={`casebook-queued-${record.id}`}>
                    {copy.practiceQueued}
                </p>
            )}

            <div className="mt-3 flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap">
                <button
                    type="button"
                    onClick={() => onPractice(record, gremlin)}
                    disabled={!replayable}
                    aria-disabled={!replayable}
                    title={replayable ? undefined : copy.practiceUnavailable}
                    data-testid={`casebook-practice-${record.id ?? 'pending'}`}
                    className={`${CARD_BUTTON_PRIMARY} sm:w-auto sm:flex-1`}
                >
                    <BookMarked className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">{copy.practice}</span>
                </button>
                <button
                    type="button"
                    onClick={() => onAskDelete(record.id ?? null)}
                    disabled={typeof record.id !== 'number' || confirmOpen}
                    data-testid={`casebook-remove-${record.id ?? 'pending'}`}
                    className={`${CARD_BUTTON_SECONDARY} sm:w-auto`}
                >
                    <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">{copy.remove}</span>
                </button>
            </div>
            {!replayable && (
                <p className="mt-2 text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]" data-testid="casebook-practice-unavailable">{copy.practiceUnavailable}</p>
            )}

            {confirmOpen && (
                <div
                    role="group"
                    aria-label={copy.confirmDelete}
                    data-testid={`casebook-confirm-${record.id ?? 'pending'}`}
                    className="mt-3 flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-secondary/40 p-3"
                >
                    <p className="min-w-0 text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{copy.confirmDelete}</p>
                    <p className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">{copy.confirmHint}</p>
                    <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                        <button
                            ref={cancelButtonRef}
                            type="button"
                            onClick={onCancelDelete}
                            data-testid={`casebook-cancel-${record.id ?? 'pending'}`}
                            className={`${CARD_BUTTON_SECONDARY} sm:flex-1`}
                        >
                            {copy.cancel}
                        </button>
                        <button
                            type="button"
                            onClick={() => { if (typeof record.id === 'number') onDelete(record.id); }}
                            data-testid={`casebook-delete-${record.id ?? 'pending'}`}
                            className={`${CARD_BUTTON_DANGER} sm:flex-1`}
                        >
                            {copy.delete}
                        </button>
                    </div>
                </div>
            )}
        </li>
    );
}

// --- Public surface ------------------------------------------------------------------------

/**
 * Public surface (name unchanged for every caller). The dialog only mounts while open, so every
 * open starts from fresh state; unmounting on close hands focus back to the floating trigger.
 */
export function MistakeNotebook() {
    const { language } = useSettingsStore();
    const isZh = language === 'zh';
    const copy = COPY[isZh ? 'zh' : 'en'];
    const [isOpen, setIsOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const close = useCallback(() => setIsOpen(false), []);

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setIsOpen(true)}
                aria-label={copy.trigger}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                data-testid="casebook-trigger"
                className={`fixed bottom-4 right-16 z-40 inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-full border-2 border-primary/40 bg-card px-3 py-2.5 text-sm font-bold text-foreground shadow-lg transition-colors hover:bg-primary/10 ${FOCUS_RING}`}
            >
                <BookMarked className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{copy.triggerVisible}</span>
            </button>

            <AnimatePresence>
                {isOpen && <CasebookDialog key="casebook-dialog" onClose={close} returnFocusRef={triggerRef} />}
            </AnimatePresence>
        </>
    );
}
