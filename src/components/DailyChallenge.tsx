'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Award, Brain, Bug, CheckCircle2, Flame, Lightbulb, Play, Sparkles, Target, TimerOff, Trophy, X, type LucideIcon } from 'lucide-react';
import { useSettingsStore } from '@/store/settingsStore';
import { db, logLearningEvent, updateObjectiveMastery, updatePlayerProfile, type LearningEvent } from '@/db/db';
import { playSound } from '@/lib/audio';
import { lookupDistractorFeedback } from '@/lib/data/distractorFeedback';
import { gremlinForCauseTag, gremlinName, gremlinStrategyTip, type GremlinProfile, type UiLanguage } from '@/lib/data/gremlins';
import { logMissionHistory } from '@/lib/data/history';
import type { RetentionProbeStage } from '@/lib/data/learningEvidenceContract';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import { getActiveSeatId, scopedSeatStorageKey } from '@/lib/offline/seatProfiles';
import {
    buildDailyWarmupEvidence,
    buildDailyWarmupQueue,
    dailyWarmupDateKey,
    dailyWarmupGremlin,
    isMemoryEchoItem,
    summarizeDailyWarmupAnswers,
    type DailyWarmupAnswerRecord,
    type DailyWarmupEvidence,
    type DailyWarmupQueue
} from '@/lib/data/dailyWarmup';

/**
 * Daily Warm-Up & Memory Quest · Pedagogy V3 / Q04 (component export kept as `DailyChallenge`).
 *
 * Replaces the legacy 60-second countdown challenge with a calm, untimed warm-up:
 *   - No timer. Nothing is cut off, nothing turns red, and the learner advances with an explicit
 *     "Next Question" button instead of an 800 ms auto-advance, so feedback can actually be read.
 *   - Authentic reviewed content: due Memory Echoes (zero-support, no-hint retention checks) plus
 *     reviewed practice items from the active pack and the built-in starter chapters
 *     (`buildDailyWarmupQueue`), each with its objective and Misconception Gremlin.
 *   - Honest evidence: every answer is written through `buildDailyWarmupAnswerEvent`, so a hinted
 *     practice answer is `supported`, an unhinted one `independent`, and an unhinted Memory Echo
 *     `delayed-independent`. Hints are only ever offered on practice items.
 *   - Persistence parity: `wordquest-daily-challenge` localStorage stats, `logMissionHistory`,
 *     `updatePlayerProfile`, a `session_complete` / `source: 'daily'` event (the weekly
 *     `daily_sessions` metric), and the `wordquest:learning-evidence-updated` refresh.
 *
 * Accessibility contract (V3 standard, mirrors `SRSDashboard`): `aria-labelledby` on the dialog
 * pointing at its `<h2>`; Escape closes from anywhere inside; focus moves into the dialog on open,
 * follows the flow (question heading → feedback "Next" → summary) and returns to the trigger on
 * close; Tab cycles inside the dialog; the scrollable body is a focusable, labelled region
 * (`scrollable-region-focusable`); every control is at least 44 px tall; `useReducedMotion()`
 * disables the entrance motion; text uses theme tokens so both light and dark stay WCAG AA; and the
 * dialog is `min-w-0` / `break-words` throughout so nothing overflows horizontally at 375 px.
 */

const sound = {
    click: () => playSound.click(),
    correct: () => playSound.success(),
    wrong: () => playSound.defeat(),
    victory: () => playSound.victory()
};

/** Kept for backward compatibility with records written before V3; scoped per anonymous seat (R04). */
const DAILY_STATS_KEY = 'word-quest-daily-challenge';

interface DailyChallengeStats {
    date: string; // YYYY-MM-DD
    score: number;
    correct: number;
    total: number;
    /** Calm wall-clock seconds the learner chose to spend (there is no limit). */
    timeUsed: number;
    completed: boolean;
}

type Phase = 'intro' | 'playing' | 'result';
type QueueStatus = 'loading' | 'ready' | 'error';
type ResultSource = 'live' | 'stored';

const nowMs = () => Date.now();

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

// --- Bilingual copy ------------------------------------------------------------------

interface WarmupCopy {
    title: string;
    subtitle: string;
    bodyLabel: string;
    exit: string;
    close: string;
    exitVisible: string;
    closeVisible: string;
    loading: string;
    errorTitle: string;
    errorBody: string;
    emptyTitle: string;
    emptyBody: string;
    introTitle: string;
    introBody: string;
    tileQuestions: string;
    tileQuestionsLabel: string;
    tileUntimed: string;
    tileUntimedLabel: string;
    tileEcho: string;
    tileEchoLabel: string;
    tileHints: string;
    tileHintsLabel: string;
    echoNote: string;
    echoNoteSingular: string;
    echoNotePlural: string;
    start: string;
    progress: string;
    progressLabel: string;
    score: string;
    echoBadge: string;
    echoStage: Record<RetentionProbeStage, string>;
    echoMeta: string;
    practiceBadge: string;
    skillLabel: string;
    gremlinLabel: string;
    showHint: string;
    hintShown: string;
    hintLabel: string;
    hintNote: string;
    correctTitle: string;
    wrongTitle: string;
    feedbackLabel: string;
    yourAnswerLabel: string;
    correctAnswerLabel: string;
    coachingLabel: string;
    explanationLabel: string;
    strategyLabel: string;
    echoEarned: string;
    echoMissed: string;
    hintedNote: string;
    next: string;
    finish: string;
    resultTitle: string;
    resultBody: string;
    statScore: string;
    statCorrect: string;
    statAccuracy: string;
    statTime: string;
    echoSummary: string;
    skillsLabel: string;
    closeAction: string;
    historyTitle: string;
    timeShort: string;
}

const COPY: Record<UiLanguage, WarmupCopy> = {
    en: {
        title: 'Daily Warm-Up & Memory Quest',
        subtitle: 'A calm, untimed warm-up with a few Memory Echo checks',
        bodyLabel: 'Daily Warm-Up content',
        exit: 'Exit Daily Warm-Up',
        close: 'Close Daily Warm-Up',
        exitVisible: 'Exit',
        closeVisible: 'Close',
        loading: 'Preparing today’s warm-up…',
        errorTitle: 'Warm-up unavailable right now',
        errorBody: 'Your local learning records could not be read. Close this window and try again.',
        emptyTitle: 'No warm-up items today',
        emptyBody: 'Start a mission or import a Reviewed Unit Pack first, then come back for your warm-up.',
        introTitle: 'Warm up at your own pace',
        introBody: 'Read each question, think it through, and answer when you are ready. There is no timer and no penalty for taking your time.',
        tileQuestions: '{count} questions',
        tileQuestionsLabel: 'Questions',
        tileUntimed: 'Untimed',
        tileUntimedLabel: 'No timer',
        tileEcho: '{count} Memory Echo',
        tileEchoLabel: 'Gold Seal checks',
        tileHints: 'Optional',
        tileHintsLabel: 'Hints on practice',
        echoNote: 'Includes {count} no-hint Memory Echo {plural} of skills you already learned. A correct answer earns retention evidence toward a Gold Seal; a miss only schedules a later retry.',
        echoNoteSingular: 'check',
        echoNotePlural: 'checks',
        start: 'Start Warm-Up',
        progress: 'Question {current} of {total}',
        progressLabel: 'Warm-up progress',
        score: '{points} pts',
        echoBadge: 'Memory Echo · Independent Check',
        echoStage: { 'day-1': '24-hour check', 'day-7': '7-day check' },
        echoMeta: 'Gold Seal check · No hints',
        practiceBadge: 'Warm-Up Practice',
        skillLabel: 'Skill',
        gremlinLabel: 'Misconception Gremlin',
        showHint: 'Show a hint',
        hintShown: 'Hint shown',
        hintLabel: 'Hint',
        hintNote: 'Using a hint is completely fine. It simply records this answer as supported practice.',
        correctTitle: 'Correct!',
        wrongTitle: 'Not quite. Let’s see why.',
        feedbackLabel: 'Answer feedback',
        yourAnswerLabel: 'You chose: {answer}',
        correctAnswerLabel: 'Correct answer: {answer}',
        coachingLabel: 'Why that option was tempting',
        explanationLabel: 'Why',
        strategyLabel: '{gremlin} strategy',
        echoEarned: 'Retention evidence earned toward a Gold Seal for {skill}.',
        echoMissed: 'No penalty. This Memory Echo will simply come back later for another try.',
        hintedNote: 'Recorded as supported practice because a hint was used.',
        next: 'Next Question',
        finish: 'See Summary',
        resultTitle: 'Warm-Up Complete!',
        resultBody: 'Today’s warm-up is saved to your Learner Desk. Come back tomorrow for a new one.',
        statScore: 'Score',
        statCorrect: 'Correct',
        statAccuracy: 'Accuracy',
        statTime: 'Time',
        echoSummary: 'Memory Echo: {correct} of {total} retained',
        skillsLabel: 'By skill',
        closeAction: 'Close',
        historyTitle: 'Daily Warm-Up & Memory Quest',
        timeShort: '{minutes} min'
    },
    zh: {
        title: '每日热身与记忆任务',
        subtitle: '不限时的轻松热身，附带几次记忆回声检查',
        bodyLabel: '每日热身内容',
        exit: '退出每日热身',
        close: '关闭每日热身',
        exitVisible: '退出',
        closeVisible: '关闭',
        loading: '正在准备今天的热身…',
        errorTitle: '暂时无法开始热身',
        errorBody: '无法读取本机学习记录。请关闭窗口后重试。',
        emptyTitle: '今天没有热身题目',
        emptyBody: '请先完成一次任务或导入已审核的单元包，再回来热身。',
        introTitle: '按自己的节奏热身',
        introBody: '先读题、想清楚，准备好了再作答。没有倒计时，慢慢来也不会扣分。',
        tileQuestions: '{count} 道题',
        tileQuestionsLabel: '题目数量',
        tileUntimed: '不限时',
        tileUntimedLabel: '没有倒计时',
        tileEcho: '{count} 个记忆回声',
        tileEchoLabel: '金印检查',
        tileHints: '可选',
        tileHintsLabel: '练习题可用提示',
        echoNote: '包含 {count} 道无提示的记忆回声检查，检查你已经学会的技能。答对可获得通往金印的记忆证据；答错只会安排之后再试一次。',
        echoNoteSingular: '检查',
        echoNotePlural: '检查',
        start: '开始热身',
        progress: '第 {current} 题，共 {total} 题',
        progressLabel: '热身进度',
        score: '{points} 分',
        echoBadge: '记忆回声 · 独立检查',
        echoStage: { 'day-1': '24 小时检查', 'day-7': '7 天检查' },
        echoMeta: '金印检查 · 无提示',
        practiceBadge: '热身练习',
        skillLabel: '技能',
        gremlinLabel: '误区小怪',
        showHint: '看一个提示',
        hintShown: '已显示提示',
        hintLabel: '提示',
        hintNote: '用提示完全没问题，这道题只会记为有支架的练习。',
        correctTitle: '答对了！',
        wrongTitle: '还差一点，看看为什么。',
        feedbackLabel: '作答反馈',
        yourAnswerLabel: '你选择了：{answer}',
        correctAnswerLabel: '正确答案：{answer}',
        coachingLabel: '为什么这个选项有迷惑性',
        explanationLabel: '原因',
        strategyLabel: '{gremlin}对策',
        echoEarned: '已获得「{skill}」通往金印的记忆证据。',
        echoMissed: '没有惩罚。这道记忆回声会在之后再来一次。',
        hintedNote: '因为使用了提示，本题记为有支架的练习。',
        next: '下一题',
        finish: '查看总结',
        resultTitle: '热身完成！',
        resultBody: '今天的热身已保存到学习桌面。明天再来做新的热身吧。',
        statScore: '得分',
        statCorrect: '正确',
        statAccuracy: '准确率',
        statTime: '用时',
        echoSummary: '记忆回声：保持 {correct} / {total}',
        skillsLabel: '按技能',
        closeAction: '关闭',
        historyTitle: '每日热身与记忆任务',
        timeShort: '{minutes} 分钟'
    }
};

function fill(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (_match, key: string) => String(values[key] ?? ''));
}

// --- Local stats (backward-compatible format) ------------------------------------------

function loadDailyStats(): DailyChallengeStats | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem(scopedSeatStorageKey(DAILY_STATS_KEY, getActiveSeatId()));
        if (!raw) return null;
        const stats = JSON.parse(raw) as DailyChallengeStats;
        if (!stats || typeof stats !== 'object' || stats.date !== dailyWarmupDateKey()) return null;
        return stats;
    } catch {
        return null;
    }
}

function saveDailyStats(stats: DailyChallengeStats): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(scopedSeatStorageKey(DAILY_STATS_KEY, getActiveSeatId()), JSON.stringify(stats));
    } catch (error) {
        console.error('Failed to save daily stats:', error);
    }
}

// --- Small presentational pieces -----------------------------------------------------------

function InfoTile({ icon: Icon, value, label, accent = false }: { icon: LucideIcon; value: string; label: string; accent?: boolean }) {
    return (
        <div className="min-w-0 rounded-xl border border-border bg-secondary/40 p-3 text-center">
            <Icon className={`mx-auto mb-1 h-5 w-5 ${accent ? 'text-accent' : 'text-primary'}`} aria-hidden="true" />
            <p className="break-words text-sm font-bold leading-tight text-foreground">{value}</p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{label}</p>
        </div>
    );
}

function StatTile({ value, label }: { value: string; label: string }) {
    return (
        <div className="min-w-0 rounded-xl border border-border bg-secondary/40 p-4">
            <p className="break-words text-2xl font-bold tabular-nums text-primary">{value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{label}</p>
        </div>
    );
}

function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'echo' | 'practice' }) {
    const toneClass = tone === 'echo'
        ? 'border-amber-700/40 bg-amber-100/80 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200'
        : tone === 'practice'
            ? 'border-primary/40 bg-primary/10 text-primary'
            : 'border-border bg-secondary/60 text-foreground';
    return (
        <span className={`inline-flex min-h-[28px] max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold leading-snug break-words ${toneClass}`}>
            {children}
        </span>
    );
}

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card';
const SECONDARY_BUTTON = `inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-secondary px-4 py-3 text-base font-semibold text-secondary-foreground transition-colors hover:bg-secondary/80 ${FOCUS_RING}`;

// --- Component ---------------------------------------------------------------------------

interface DailyChallengeProps {
    isOpen: boolean;
    onClose: () => void;
}

/**
 * Public surface (name and props unchanged for every caller). The dialog itself is a child that
 * only mounts while open, so every open starts from fresh state without resetting state inside an
 * effect; unmounting on close also returns focus to the trigger.
 */
export function DailyChallenge({ isOpen, onClose }: DailyChallengeProps) {
    if (!isOpen) return null;
    return <DailyWarmupDialog onClose={onClose} />;
}

interface DailyWarmupDialogProps {
    onClose: () => void;
}

function DailyWarmupDialog({ onClose }: DailyWarmupDialogProps) {
    const { language, soundEnabled } = useSettingsStore();
    const isZh = language === 'zh';
    const copy = COPY[isZh ? 'zh' : 'en'];
    const uiLanguage: UiLanguage = isZh ? 'zh' : 'en';
    const reduceMotion = useReducedMotion();
    const titleId = useId();
    const subtitleId = useId();
    const introHeadingId = useId();
    const progressHeadingId = useId();
    const resultHeadingId = useId();
    const hintId = useId();

    // Today's record is read once per open (a pure localStorage read). A completed day opens
    // straight onto its summary; anything else opens onto the intro while the queue loads.
    const [opening] = useState(() => ({ stats: loadDailyStats() }));
    const completedEarlierToday = Boolean(opening.stats?.completed);
    const [phase, setPhase] = useState<Phase>(() => (completedEarlierToday ? 'result' : 'intro'));
    const [queue, setQueue] = useState<DailyWarmupQueue | null>(null);
    const [queueStatus, setQueueStatus] = useState<QueueStatus>(() => (completedEarlierToday ? 'ready' : 'loading'));
    const [currentIndex, setCurrentIndex] = useState(0);
    const [selectedOption, setSelectedOption] = useState<number | null>(null);
    const [hintUsed, setHintUsed] = useState(false);
    const [answers, setAnswers] = useState<DailyWarmupAnswerRecord[]>([]);
    const [lastEvidence, setLastEvidence] = useState<DailyWarmupEvidence | null>(null);
    const [todayStats, setTodayStats] = useState<DailyChallengeStats | null>(opening.stats);
    const [resultSource, setResultSource] = useState<ResultSource>('stored');

    const dialogRef = useRef<HTMLDivElement | null>(null);
    const progressHeadingRef = useRef<HTMLHeadingElement | null>(null);
    const nextRef = useRef<HTMLButtonElement | null>(null);
    const resultCloseRef = useRef<HTMLButtonElement | null>(null);
    const sessionStartedAtRef = useRef<number>(nowMs());
    const questionStartedAtRef = useRef<number>(nowMs());

    // Build today's calm queue on open. A failed read degrades to a practice-only warm-up (the
    // starter chapters always have content) instead of an empty or broken dialog.
    useEffect(() => {
        if (completedEarlierToday) return;
        let cancelled = false;
        void (async () => {
            let events: LearningEvent[] = [];
            try {
                const rows = await db.learningEvents.toArray();
                events = Array.isArray(rows) ? rows : [];
            } catch (error) {
                console.error('Daily Warm-Up: learning events unreadable; serving a practice-only warm-up.', error);
            }
            if (cancelled) return;
            try {
                setQueue(buildDailyWarmupQueue(events));
                setQueueStatus('ready');
            } catch (error) {
                console.error('Daily Warm-Up: queue could not be built.', error);
                setQueue(null);
                setQueueStatus('error');
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [completedEarlierToday]);

    // Focus: move into the dialog on open, hand it back to the trigger element on close.
    useEffect(() => {
        const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        dialogRef.current?.focus();
        return () => {
            if (previouslyFocused?.isConnected) previouslyFocused.focus();
        };
    }, []);

    // Escape closes, wherever inside the dialog the learner is.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    // During play each new question announces itself; after an answer focus lands on the self-paced
    // Next control; the summary hands focus to its Close button. Nothing auto-advances.
    useEffect(() => {
        if (phase !== 'playing') return;
        progressHeadingRef.current?.focus();
    }, [phase, currentIndex]);

    useEffect(() => {
        if (phase !== 'playing' || selectedOption === null) return;
        nextRef.current?.focus();
    }, [phase, selectedOption]);

    useEffect(() => {
        if (phase !== 'result') return;
        resultCloseRef.current?.focus();
    }, [phase]);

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

    const startWarmup = () => {
        if (!queue || queue.items.length === 0) return;
        const startedAt = nowMs();
        sessionStartedAtRef.current = startedAt;
        questionStartedAtRef.current = startedAt;
        setCurrentIndex(0);
        setSelectedOption(null);
        setHintUsed(false);
        setAnswers([]);
        setLastEvidence(null);
        setPhase('playing');
        if (soundEnabled) sound.click();
    };

    const handleAnswer = (optionIndex: number) => {
        if (!queue || selectedOption !== null) return;
        const item = queue.items[currentIndex];
        if (!item || optionIndex < 0 || optionIndex >= item.options.length) return;
        const isCorrect = optionIndex === item.correct_index;
        const responseTimeMs = Math.max(0, nowMs() - questionStartedAtRef.current);
        const evidence = buildDailyWarmupEvidence(item, {
            isCorrect,
            selectedAnswer: item.options[optionIndex],
            hintUsed,
            responseTimeMs
        });
        setSelectedOption(optionIndex);
        setLastEvidence(evidence);
        setAnswers((previous) => [...previous, {
            item,
            isCorrect,
            hintUsed,
            responseTimeMs,
            evidenceStrength: evidence.evidenceStrength
        }]);

        // Persistence consistency: the event and the objective-mastery ledger are written together,
        // exactly as the battle and SRS flows do, so a Memory Echo answered here counts everywhere.
        logLearningEvent(evidence.event).catch((error) => console.error('Daily Warm-Up: answer event failed.', error));
        if (evidence.mastery) {
            updateObjectiveMastery(evidence.mastery).catch((error) => console.error('Daily Warm-Up: mastery update failed.', error));
        }

        if (soundEnabled) {
            if (isCorrect) sound.correct();
            else sound.wrong();
        }
    };

    const revealHint = () => {
        if (!queue || selectedOption !== null || hintUsed) return;
        const item = queue.items[currentIndex];
        if (!item || isMemoryEchoItem(item) || !item.hint) return;
        setHintUsed(true);
        if (soundEnabled) sound.click();
    };

    const completeWarmup = () => {
        const summary = summarizeDailyWarmupAnswers(answers);
        const elapsedMs = Math.max(0, nowMs() - sessionStartedAtRef.current);
        const stats: DailyChallengeStats = {
            date: dailyWarmupDateKey(),
            score: summary.score,
            correct: summary.correct,
            total: summary.total,
            timeUsed: Math.round(elapsedMs / 1000),
            completed: true
        };
        saveDailyStats(stats);
        setTodayStats(stats);
        setResultSource('live');
        setPhase('result');

        logMissionHistory({
            score: summary.score,
            totalQuestions: summary.total,
            levelTitle: copy.historyTitle,
            totalCorrect: summary.correct,
            accuracy: summary.total > 0 ? summary.correct / summary.total : 0,
            skillStats: summary.skillStats
        }).catch((error) => console.error('Daily Warm-Up: mission history failed.', error));
        // Calm elapsed wall-clock time, rounded up to at least one minute of study.
        updatePlayerProfile({
            totalXp: summary.score,
            dailyXpEarned: summary.score,
            wordsLearned: summary.correct,
            lessonsCompleted: 1,
            totalStudyMinutes: Math.max(1, Math.round(elapsedMs / 60000))
        }).catch((error) => console.error('Daily Warm-Up: profile update failed.', error));
        logLearningEvent({ eventType: 'session_complete', source: 'daily' })
            .then(() => {
                // The Learner Desk (Memory Echo card + Daily Flame) refreshes once the event has landed,
                // exactly as the battle does at the end of a session.
                window.dispatchEvent(new Event('wordquest:learning-evidence-updated'));
            })
            .catch((error) => console.error('Daily Warm-Up: session event failed.', error));
        if (soundEnabled) sound.victory();
    };

    const handleNext = () => {
        if (!queue || selectedOption === null) return;
        if (currentIndex + 1 >= queue.items.length) {
            completeWarmup();
            return;
        }
        setCurrentIndex((index) => index + 1);
        setSelectedOption(null);
        setHintUsed(false);
        setLastEvidence(null);
        questionStartedAtRef.current = nowMs();
    };

    const handleBackdropClick = () => {
        if (phase !== 'playing') onClose();
    };

    const summary = summarizeDailyWarmupAnswers(answers);
    const currentItem = queue && phase === 'playing' ? queue.items[currentIndex] ?? null : null;
    const currentIsEcho = currentItem ? isMemoryEchoItem(currentItem) : false;
    const currentGremlin = currentItem ? dailyWarmupGremlin(currentItem) : undefined;
    const answered = selectedOption !== null && currentItem !== null;
    const currentIsCorrect = answered && selectedOption === currentItem.correct_index;
    const currentSelectedAnswer = answered && currentItem ? currentItem.options[selectedOption] : undefined;
    const coaching = answered && currentItem && !currentIsCorrect
        ? lookupDistractorFeedback(currentItem.distractorFeedback, currentSelectedAnswer, uiLanguage)
        : null;
    // The Gremlin named in the feedback is the one behind the chosen distractor when the coaching
    // knows it, otherwise the item's own Gremlin. A caller never invents a villain.
    const feedbackGremlin: GremlinProfile | undefined = coaching
        ? (gremlinForCauseTag(coaching.causeTag) ?? currentGremlin)
        : currentGremlin;
    const isLastItem = Boolean(queue && currentIndex + 1 >= queue.items.length);

    // --- Intro -------------------------------------------------------------------------
    const renderIntro = () => {
        if (queueStatus === 'loading') {
            return (
                <p role="status" className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
                    <Brain className={`h-5 w-5 shrink-0${reduceMotion ? '' : ' animate-pulse'}`} aria-hidden="true" />
                    {copy.loading}
                </p>
            );
        }
        if (queueStatus === 'error' || !queue || queue.items.length === 0) {
            const isEmpty = queueStatus !== 'error';
            return (
                <div className="space-y-4 p-6 text-center">
                    <h3 id={introHeadingId} className="text-xl font-bold text-foreground">{isEmpty ? copy.emptyTitle : copy.errorTitle}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{isEmpty ? copy.emptyBody : copy.errorBody}</p>
                    <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
                        {copy.closeAction}
                    </button>
                </div>
            );
        }
        const total = queue.items.length;
        return (
            <motion.section
                aria-labelledby={introHeadingId}
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
            >
                <div className="text-center">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/15" aria-hidden="true">
                        <Flame className="h-8 w-8 text-primary" />
                    </div>
                    <h3 id={introHeadingId} className="text-xl font-bold text-foreground">{copy.introTitle}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{copy.introBody}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    <InfoTile icon={Target} value={fill(copy.tileQuestions, { count: total })} label={copy.tileQuestionsLabel} />
                    <InfoTile icon={TimerOff} value={copy.tileUntimed} label={copy.tileUntimedLabel} />
                    {queue.memoryEchoCount > 0 ? (
                        <InfoTile
                            icon={Brain}
                            value={fill(copy.tileEcho, { count: queue.memoryEchoCount })}
                            label={copy.tileEchoLabel}
                            accent
                        />
                    ) : (
                        <InfoTile icon={Lightbulb} value={copy.tileHints} label={copy.tileHintsLabel} />
                    )}
                </div>

                {queue.memoryEchoCount > 0 && (
                    <p
                        lang={isZh ? 'zh-CN' : 'en'}
                        className="rounded-xl border border-amber-500/40 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
                        data-testid="daily-intro-echo-note"
                    >
                        {fill(copy.echoNote, {
                            count: queue.memoryEchoCount,
                            plural: queue.memoryEchoCount === 1 ? copy.echoNoteSingular : copy.echoNotePlural
                        })}
                    </p>
                )}

                <button
                    type="button"
                    onClick={startWarmup}
                    data-testid="daily-start-button"
                    className={`inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-base font-bold text-primary-foreground transition-colors hover:bg-primary/90 ${FOCUS_RING}`}
                >
                    <Play className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">{copy.start}</span>
                </button>
            </motion.section>
        );
    };

    // --- Playing -----------------------------------------------------------------------
    const renderPlaying = () => {
        if (!queue || !currentItem) return null;
        const total = queue.items.length;
        const answeredCount = answers.length;
        const progressPercent = total > 0 ? (answeredCount / total) * 100 : 0;
        const progressText = fill(copy.progress, { current: currentIndex + 1, total });
        const optionClass = (index: number): string => {
            const isSelected = selectedOption === index;
            const isCorrectOption = index === currentItem.correct_index;
            const base = 'min-h-[44px] w-full min-w-0 rounded-xl border-2 px-3 py-3 text-left text-base leading-relaxed transition-colors break-words sm:px-4 ';
            if (!answered) {
                return `${base}border-border bg-card text-foreground hover:border-primary hover:bg-primary/5 ${FOCUS_RING}`;
            }
            if (isCorrectOption) {
                return `${base}border-emerald-600 bg-emerald-50 text-emerald-950 dark:bg-emerald-500/15 dark:text-emerald-50`;
            }
            if (isSelected) {
                return `${base}border-amber-500 bg-amber-50 text-amber-950 dark:bg-amber-500/15 dark:text-amber-50`;
            }
            return `${base}border-border bg-secondary/40 text-muted-foreground`;
        };

        return (
            <motion.section
                aria-labelledby={progressHeadingId}
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
            >
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3
                        id={progressHeadingId}
                        ref={progressHeadingRef}
                        tabIndex={-1}
                        className="min-w-0 outline-none text-sm font-bold tabular-nums text-foreground"
                        data-testid="daily-progress"
                    >
                        {progressText}
                    </h3>
                    <span className="inline-flex min-w-0 items-center gap-1 text-sm font-bold tabular-nums text-foreground">
                        <Trophy className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                        {fill(copy.score, { points: summary.score })}
                    </span>
                </div>
                <div
                    className="h-2 overflow-hidden rounded-full bg-secondary"
                    role="progressbar"
                    aria-label={copy.progressLabel}
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={answeredCount}
                    aria-valuetext={progressText}
                >
                    <motion.div
                        className="h-full rounded-full bg-primary"
                        initial={false}
                        animate={{ width: `${progressPercent}%` }}
                        transition={{ duration: reduceMotion ? 0 : 0.3 }}
                    />
                </div>

                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {currentIsEcho ? (
                        <Badge tone="echo">
                            <Brain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{copy.echoBadge}</span>
                        </Badge>
                    ) : (
                        <Badge tone="practice">
                            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{copy.practiceBadge}</span>
                        </Badge>
                    )}
                    {currentIsEcho && currentItem.probeStage && (
                        <Badge>
                            <span>{`${copy.echoStage[currentItem.probeStage]} · ${copy.echoMeta}`}</span>
                        </Badge>
                    )}
                </div>

                <div className="space-y-1.5 text-sm text-muted-foreground">
                    <p className="min-w-0 break-words">
                        <span className="uppercase tracking-wide">{copy.skillLabel}</span>
                        {' · '}
                        <span className="font-semibold text-foreground">{objectiveTitle(currentItem.learningObjectiveId, uiLanguage)}</span>
                    </p>
                    {currentGremlin && (
                        <p className="flex min-w-0 flex-wrap items-center gap-1.5 break-words" data-testid="daily-gremlin">
                            <Bug className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="uppercase tracking-wide">{copy.gremlinLabel}</span>
                            {' · '}
                            <span className="font-semibold text-foreground">{gremlinName(currentGremlin, uiLanguage)}</span>
                            <span aria-hidden="true" className="rounded border border-border bg-secondary/60 px-1.5 font-mono text-xs">{currentGremlin.glyph}</span>
                        </p>
                    )}
                </div>

                <h4 className="min-w-0 text-lg font-medium leading-relaxed text-foreground [overflow-wrap:anywhere]">{currentItem.question}</h4>

                <div className="grid gap-2" role="group" aria-label={progressText}>
                    {currentItem.options.map((option, index) => (
                        <button
                            key={`${currentItem.id}-${index}`}
                            type="button"
                            data-testid={`daily-option-${index}`}
                            onClick={() => handleAnswer(index)}
                            disabled={answered}
                            className={optionClass(index)}
                        >
                            <span
                                aria-hidden="true"
                                className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-current align-middle text-xs font-bold"
                            >
                                {OPTION_LETTERS[index] ?? index + 1}
                            </span>
                            <span className="[overflow-wrap:anywhere]">{option}</span>
                        </button>
                    ))}
                </div>

                {!currentIsEcho && !answered && currentItem.hint && (
                    <div className="space-y-2">
                        <button
                            type="button"
                            onClick={revealHint}
                            aria-expanded={hintUsed}
                            aria-controls={hintId}
                            data-testid="daily-hint-button"
                            className={`inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-secondary ${FOCUS_RING}`}
                        >
                            <Lightbulb className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                            <span className="min-w-0 break-words">{hintUsed ? copy.hintShown : copy.showHint}</span>
                        </button>
                        {hintUsed && (
                            <div id={hintId} role="note" aria-label={copy.hintLabel} className="rounded-xl border border-accent/40 bg-accent/10 p-3 text-sm leading-relaxed text-foreground">
                                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.hintLabel}</p>
                                <p className="mt-1 break-words [overflow-wrap:anywhere]">{currentItem.hint}</p>
                                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{copy.hintNote}</p>
                            </div>
                        )}
                    </div>
                )}

                {answered && lastEvidence && (
                    <motion.div
                        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        role="group"
                        aria-label={copy.feedbackLabel}
                        data-testid="daily-feedback"
                        className={`mt-2 space-y-3 rounded-2xl border p-4 ${
                            currentIsCorrect
                                ? 'border-emerald-600/50 bg-emerald-50 dark:bg-emerald-500/10'
                                : 'border-amber-500/50 bg-amber-50 dark:bg-amber-500/10'
                        }`}
                    >
                        <p
                            role="status"
                            className={`flex min-w-0 items-start gap-2 text-base font-bold break-words ${
                                currentIsCorrect ? 'text-emerald-800 dark:text-emerald-200' : 'text-amber-900 dark:text-amber-200'
                            }`}
                        >
                            {currentIsCorrect ? (
                                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                            ) : (
                                <Lightbulb className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{currentIsCorrect ? copy.correctTitle : copy.wrongTitle}</span>
                        </p>

                        <p className="min-w-0 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">
                            {fill(copy.yourAnswerLabel, { answer: currentSelectedAnswer ?? '' })}
                        </p>
                        {!currentIsCorrect && (
                            <p className="min-w-0 text-sm font-semibold leading-relaxed text-foreground [overflow-wrap:anywhere]">
                                {fill(copy.correctAnswerLabel, { answer: currentItem.options[currentItem.correct_index] })}
                            </p>
                        )}

                        {coaching && (
                            <div className="min-w-0" data-testid="daily-distractor-coaching">
                                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.coachingLabel}</p>
                                <p lang={isZh ? 'zh-CN' : 'en'} className="mt-1 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">{coaching.tip}</p>
                            </div>
                        )}

                        <div className="min-w-0">
                            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.explanationLabel}</p>
                            <p className="mt-1 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">{currentItem.explanation}</p>
                        </div>

                        {!currentIsCorrect && feedbackGremlin && (
                            <div className="min-w-0 rounded-xl border border-border bg-card/70 p-3" data-testid="daily-gremlin-strategy">
                                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                                    {fill(copy.strategyLabel, { gremlin: gremlinName(feedbackGremlin, uiLanguage) })}
                                </p>
                                <p lang={isZh ? 'zh-CN' : 'en'} className="mt-1 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">
                                    {gremlinStrategyTip(feedbackGremlin, uiLanguage)}
                                </p>
                            </div>
                        )}

                        {currentIsCorrect && currentIsEcho && lastEvidence.evidenceStrength === 'delayed-independent' && (
                            <p
                                className="flex min-w-0 items-start gap-2 text-sm font-semibold leading-relaxed text-emerald-800 dark:text-emerald-200"
                                data-testid="daily-echo-earned"
                            >
                                <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                <span className="min-w-0 [overflow-wrap:anywhere]">
                                    {fill(copy.echoEarned, { skill: objectiveTitle(currentItem.learningObjectiveId, uiLanguage) })}
                                </span>
                            </p>
                        )}
                        {!currentIsCorrect && currentIsEcho && (
                            <p className="min-w-0 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{copy.echoMissed}</p>
                        )}
                        {currentIsCorrect && !currentIsEcho && hintUsed && (
                            <p className="min-w-0 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{copy.hintedNote}</p>
                        )}

                        <button
                            ref={nextRef}
                            type="button"
                            onClick={handleNext}
                            data-testid="daily-next-button"
                            className={`inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-2 rounded-xl px-4 py-3 text-base font-bold transition-colors ${FOCUS_RING} ${
                                currentIsCorrect
                                    ? 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:text-emerald-50 dark:hover:bg-emerald-500'
                                    : 'bg-amber-700 text-white hover:bg-amber-800 dark:bg-amber-600 dark:text-amber-50 dark:hover:bg-amber-500'
                            }`}
                        >
                            <span className="min-w-0 break-words">{isLastItem ? copy.finish : copy.next}</span>
                        </button>
                    </motion.div>
                )}
            </motion.section>
        );
    };

    // --- Result ------------------------------------------------------------------------
    const renderResult = () => {
        const live = resultSource === 'live';
        const total = todayStats?.total ?? summary.total;
        const correct = todayStats?.correct ?? summary.correct;
        const score = todayStats?.score ?? summary.score;
        const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
        const minutes = Math.max(1, Math.round((todayStats?.timeUsed ?? 0) / 60));
        return (
            <motion.section
                aria-labelledby={resultHeadingId}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
                className="space-y-5 text-center"
            >
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-accent/20" aria-hidden="true">
                    <Award className="h-10 w-10 text-accent" />
                </div>
                <h3 id={resultHeadingId} className="text-2xl font-bold text-foreground">{copy.resultTitle}</h3>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <StatTile value={String(score)} label={copy.statScore} />
                    <StatTile value={`${correct}/${total}`} label={copy.statCorrect} />
                    <StatTile value={`${accuracy}%`} label={copy.statAccuracy} />
                    <StatTile value={fill(copy.timeShort, { minutes })} label={copy.statTime} />
                </div>

                {live && summary.memoryEchoTotal > 0 && (
                    <p
                        className="rounded-xl border border-amber-500/40 bg-amber-50/70 p-3 text-sm leading-relaxed text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
                        data-testid="daily-result-echo"
                    >
                        {fill(copy.echoSummary, { correct: summary.memoryEchoCorrect, total: summary.memoryEchoTotal })}
                    </p>
                )}

                {live && summary.byObjective.length > 0 && (
                    <div className="text-left">
                        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.skillsLabel}</p>
                        <ul className="mt-2 space-y-1.5">
                            {summary.byObjective.map((slice) => (
                                <li
                                    key={slice.objectiveId}
                                    className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3 py-2 text-sm"
                                >
                                    <span className="min-w-0 break-words [overflow-wrap:anywhere] text-foreground">{objectiveTitle(slice.objectiveId, uiLanguage)}</span>
                                    <span className="shrink-0 font-bold tabular-nums text-foreground">{slice.correct}/{slice.total}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <p className="text-sm leading-relaxed text-muted-foreground">{copy.resultBody}</p>
                <button ref={resultCloseRef} type="button" onClick={onClose} data-testid="daily-close-button" className={SECONDARY_BUTTON}>
                    {copy.closeAction}
                </button>
            </motion.section>
        );
    };

    // Pedagogy V3: the desk renders inside PlayableApp's `relative z-10` container, where this dialog's
    // own z-index can never lift it above the fixed settings gear (z-50 in the root stacking context), so
    // on a phone the gear sat on top of the header's Exit button (axe WCAG 2.2 `target-size`, found by
    // the V3 browser spec). A portal into <body> puts the dialog in the root stacking context, above
    // every fixed control, exactly like the educator's Printable Worksheet.
    if (typeof document === 'undefined') return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-background/80 p-3 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={handleBackdropClick}
            data-testid="daily-warmup-backdrop"
        >
            <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={subtitleId}
                tabIndex={-1}
                lang={isZh ? 'zh-CN' : 'en'}
                data-testid="daily-warmup-dialog"
                data-reduced-motion={reduceMotion ? 'true' : 'false'}
                initial={reduceMotion ? false : { scale: 0.97, y: 16, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={{ duration: 0.2 }}
                onKeyDown={handleDialogKeyDown}
                onClick={(event) => event.stopPropagation()}
                className="my-auto flex max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl outline-none"
            >
                <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 pb-4 pt-5">
                    <div className="min-w-0">
                        <h2 id={titleId} className="min-w-0 text-lg font-bold leading-snug text-foreground [overflow-wrap:anywhere]">{copy.title}</h2>
                        <p id={subtitleId} className="mt-0.5 min-w-0 text-xs leading-snug text-muted-foreground [overflow-wrap:anywhere]">{copy.subtitle}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={phase === 'playing' ? copy.exit : copy.close}
                        data-testid="daily-exit-button"
                        className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground ${FOCUS_RING}`}
                    >
                        <X className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">{phase === 'playing' ? copy.exitVisible : copy.closeVisible}</span>
                    </button>
                </header>

                <div
                    role="region"
                    aria-label={copy.bodyLabel}
                    tabIndex={0}
                    data-testid="daily-warmup-body"
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                >
                    {phase === 'intro' && renderIntro()}
                    {phase === 'playing' && renderPlaying()}
                    {phase === 'result' && renderResult()}
                </div>
            </motion.div>
        </div>,
        document.body
    );
}
