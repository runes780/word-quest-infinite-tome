'use client';

/**
 * 60-Second Interactive Synthetic Evaluator Sandbox UI · Open Pedagogy Standards V5 / S03.
 *
 * Exports three focused pieces:
 * - `EvaluatorSandboxBanner`: calm, unmistakable `SYNTHETIC DEMO DATA — ZERO REAL STUDENT RECORDS`
 *   banner rendered only while a sandbox persona is active on `seat-turtle`, with a 1-tap exit back
 *   to `Default Desk`.
 * - `EvaluatorSandboxModal`: accessible portal dialog (`role="dialog"`, `aria-modal="true"`, Escape
 *   to close, Tab focus trap, focus return, `useReducedMotion()`, WCAG AA light & dark contrast,
 *   `>=44px` controls, WCAG 2.5.3 visible-text-first accessible names) presenting all 3 isolated
 *   synthetic evaluator personas.
 * - `EvaluatorSandboxTrigger`: compact desk footer pill matching `OfflineStatusBadge` & `SeatSwitcher`,
 *   supporting `?sandbox=open` one-shot auto-open without reloading.
 */

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, CheckCircle2, FlaskConical, RotateCcw, ShieldCheck, Sparkles, X } from 'lucide-react';
import { SEAT_CHANGED_EVENT } from '@/db/db';
import {
    SANDBOX_PERSONAS,
    SANDBOX_STATE_CHANGED_EVENT,
    SYNTHETIC_DEMO_STAMP_EN,
    SYNTHETIC_DEMO_STAMP_ZH,
    SandboxSeatOccupiedError,
    applySandboxPersona,
    exitSandboxToDefaultDesk,
    getActiveSandboxState,
    getSandboxPersonaMeta,
    requestOpenGuardianDashboard,
    type ActiveSandboxState,
    type SandboxApplyResult,
    type SandboxPersonaId
} from '@/lib/data/evaluatorSandbox';
import { useGameStore } from '@/store/gameStore';
import { cn } from '@/lib/utils';

export const SANDBOX_COPY = {
    en: {
        triggerLabel: '60s Evaluator Sandbox',
        stamp: SYNTHETIC_DEMO_STAMP_EN,
        bannerSeatNote: 'Isolated on Turtle Seat · Default Desk is untouched',
        bannerOpenSandbox: 'Switch Persona',
        bannerExit: 'Exit Sandbox',
        title: '60-Second Evaluator Sandbox',
        subtitle: 'Experience the full 4-week Word Quest loop in one click using 100% synthetic data.',
        isolationNotice: 'Runs exclusively on the dedicated Turtle Seat (seat-turtle) and overwrites Turtle Seat only. Your real Default Desk and Seats B–E are never modified. Zero real student names, zero API keys, zero cloud calls.',
        confirmReplaceTurtleTitle: 'Turtle Seat already has {count} local practice record(s).',
        confirmReplaceTurtleBody: 'Loading a sandbox persona will wipe Turtle Seat (Default Desk and Seats B–E remain untouched). Confirm to continue.',
        confirmReplaceTurtleAction: 'Overwrite Turtle Seat & Load Persona',
        cancelReplace: 'Cancel',
        loadPersona: 'Load Persona',
        loadingPersona: 'Loading synthetic persona…',
        activeTag: 'Active on Turtle Seat',
        loadedSummary: 'Loaded "{title}" on Turtle Seat ({events} synthetic events, {mistakes} casebook traps, {receipts} classroom receipts).',
        openDigest: 'Open 4-Week Digest',
        openClassroom: 'Open Class Heatmap & IRB Export',
        exploreDesk: 'Explore Learner Desk',
        exitAndReturn: 'Clear Sandbox & Return to Default Desk',
        exiting: 'Returning to Default Desk…',
        exitedNotice: 'Turtle Seat cleared. You are back on Default Desk.',
        errorNotice: 'Could not update the sandbox seat. Please try again.',
        close: 'Close Evaluator Sandbox'
    },
    zh: {
        triggerLabel: '60 秒评测沙箱',
        stamp: SYNTHETIC_DEMO_STAMP_ZH,
        bannerSeatNote: '仅隔离运行于海龟席位 · 默认书桌完全不受影响',
        bannerOpenSandbox: '切换演示角色',
        bannerExit: '退出沙箱',
        title: '60 秒合成评测沙箱',
        subtitle: '一键加载 100% 合成数据，在 60 秒内完整体验四周学习闭环与课堂热图。',
        isolationNotice: '严格运行在专用的「海龟席位（seat-turtle）」上，仅覆盖海龟席位；您的默认书桌与 B–E 席位绝不会被修改。不含真实学生姓名，无需 API 密钥，零云端请求。',
        confirmReplaceTurtleTitle: '海龟席位当前已有 {count} 条本地练习记录。',
        confirmReplaceTurtleBody: '加载合成演示角色将清空海龟席位（默认书桌与 B–E 席位完全不受影响）。确认后才会覆盖。',
        confirmReplaceTurtleAction: '确认覆盖海龟席位并加载',
        cancelReplace: '取消',
        loadPersona: '加载此角色',
        loadingPersona: '正在加载合成数据…',
        activeTag: '当前在海龟席位生效',
        loadedSummary: '已在海龟席位加载「{title}」（{events} 条合成事件、{mistakes} 道错题陷阱、{receipts} 份班级回执）。',
        openDigest: '打开四周轨迹与家庭单',
        openClassroom: '打开班级热图与 IRB 导出',
        exploreDesk: '返回学习桌面体验',
        exitAndReturn: '清空沙箱并返回默认书桌',
        exiting: '正在返回默认书桌…',
        exitedNotice: '已清空海龟席位并切回默认书桌。',
        errorNotice: '无法更新评测沙箱席位，请重试。',
        close: '关闭评测沙箱'
    }
} as const;

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

const fill = (template: string, values: Record<string, string>): string =>
    template.replace(/\{(\w+)\}/g, (_match, key: string) => values[key] ?? '');

function useActiveSandboxState(): ActiveSandboxState | null {
    const [state, setState] = useState<ActiveSandboxState | null>(() => getActiveSandboxState());

    useEffect(() => {
        const refresh = () => setState(getActiveSandboxState());
        refresh();
        if (typeof window === 'undefined') return undefined;
        window.addEventListener(SANDBOX_STATE_CHANGED_EVENT, refresh);
        window.addEventListener(SEAT_CHANGED_EVENT, refresh);
        return () => {
            window.removeEventListener(SANDBOX_STATE_CHANGED_EVENT, refresh);
            window.removeEventListener(SEAT_CHANGED_EVENT, refresh);
        };
    }, []);

    return state;
}

export interface EvaluatorSandboxBannerProps {
    language: 'en' | 'zh';
    onOpenSandbox?: () => void;
    onExited?: () => void;
}

export function EvaluatorSandboxBanner({ language, onOpenSandbox, onExited }: EvaluatorSandboxBannerProps) {
    const activeState = useActiveSandboxState();
    const [exiting, setExiting] = useState(false);
    const { resetGame, hydrateLearningRun } = useGameStore();
    const copy = SANDBOX_COPY[language];

    if (!activeState) return null;
    const persona = getSandboxPersonaMeta(activeState.personaId);
    const personaTitle = language === 'zh' ? persona.titleZh : persona.title;

    const handleExit = async () => {
        if (exiting) return;
        setExiting(true);
        try {
            resetGame();
            await exitSandboxToDefaultDesk({ clearSandboxSeat: true });
            await hydrateLearningRun();
            onExited?.();
        } finally {
            setExiting(false);
        }
    };

    return (
        <aside
            role="region"
            aria-label={copy.stamp}
            data-testid="sandbox-active-banner"
            className="mb-4 rounded-2xl border-2 border-amber-700/50 bg-amber-50 p-3.5 text-amber-950 shadow-sm dark:border-amber-400/50 dark:bg-amber-950/60 dark:text-amber-100"
        >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1">
                    <p className="inline-flex items-center gap-1.5 text-xs font-black tracking-wide uppercase">
                        <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{copy.stamp}</span>
                    </p>
                    <p className="text-sm font-bold leading-snug">
                        {personaTitle}
                    </p>
                    <p className="text-xs leading-relaxed opacity-90">
                        {copy.bannerSeatNote}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {onOpenSandbox && (
                        <button
                            type="button"
                            onClick={onOpenSandbox}
                            data-testid="sandbox-banner-switch"
                            className={cn(
                                'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-800/40 bg-white px-3 py-2 text-xs font-bold text-amber-950 transition-colors hover:bg-amber-100 dark:border-amber-300/40 dark:bg-amber-900/50 dark:text-amber-50 dark:hover:bg-amber-900',
                                FOCUS_RING
                            )}
                        >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{copy.bannerOpenSandbox}</span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => void handleExit()}
                        disabled={exiting}
                        data-testid="sandbox-banner-exit"
                        className={cn(
                            'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-amber-800 disabled:opacity-60 dark:bg-amber-300 dark:text-amber-950 dark:hover:bg-amber-200',
                            FOCUS_RING
                        )}
                    >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{exiting ? copy.exiting : copy.bannerExit}</span>
                    </button>
                </div>
            </div>
        </aside>
    );
}

export interface EvaluatorSandboxModalProps {
    open: boolean;
    language: 'en' | 'zh';
    onClose: () => void;
    returnFocusTo?: RefObject<HTMLElement | null>;
}

export function EvaluatorSandboxModal({ open, language, onClose, returnFocusTo }: EvaluatorSandboxModalProps) {
    const titleId = useId();
    const descId = useId();
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const closeButtonRef = useRef<HTMLButtonElement | null>(null);
    const prefersReducedMotion = useReducedMotion();
    const activeState = useActiveSandboxState();
    const { resetGame, hydrateLearningRun } = useGameStore();

    const [busyPersona, setBusyPersona] = useState<SandboxPersonaId | 'exit' | null>(null);
    const [lastLoaded, setLastLoaded] = useState<SandboxApplyResult | null>(null);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const copy = SANDBOX_COPY[language];

    const handleClose = useCallback(() => {
        onClose();
        window.setTimeout(() => {
            returnFocusTo?.current?.focus();
        }, 0);
    }, [onClose, returnFocusTo]);

    useEffect(() => {
        if (!open) return;
        closeButtonRef.current?.focus();
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                handleClose();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, handleClose]);

    const handleTrapTab = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (event.key !== 'Tab' || !dialogRef.current) return;
        const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    };

    const [pendingConfirm, setPendingConfirm] = useState<{ personaId: SandboxPersonaId; count: number } | null>(null);

    const handleLoadPersona = async (personaId: SandboxPersonaId, confirmReplaceRealTurtleSeat = false) => {
        if (busyPersona) return;
        setBusyPersona(personaId);
        setErrorMessage(null);
        setStatusMessage(null);
        setPendingConfirm(null);
        try {
            resetGame();
            const result = await applySandboxPersona(personaId, { confirmReplaceRealTurtleSeat });
            await hydrateLearningRun();
            setLastLoaded(result);
            const meta = getSandboxPersonaMeta(personaId);
            setStatusMessage(fill(copy.loadedSummary, {
                title: language === 'zh' ? meta.titleZh : meta.title,
                events: String(result.eventCount),
                mistakes: String(result.mistakeCount),
                receipts: String(result.receiptCount)
            }));
        } catch (error) {
            if (error instanceof SandboxSeatOccupiedError) {
                setPendingConfirm({ personaId, count: error.existingRecordCount });
            } else {
                console.error(error);
                setErrorMessage(copy.errorNotice);
            }
        } finally {
            setBusyPersona(null);
        }
    };

    const handleExitSandbox = async () => {
        if (busyPersona) return;
        setBusyPersona('exit');
        setErrorMessage(null);
        try {
            resetGame();
            await exitSandboxToDefaultDesk({ clearSandboxSeat: true });
            await hydrateLearningRun();
            setLastLoaded(null);
            setStatusMessage(copy.exitedNotice);
        } catch (error) {
            console.error(error);
            setErrorMessage(copy.errorNotice);
        } finally {
            setBusyPersona(null);
        }
    };

    const handleOpenDashboardTab = (tab: 'overview' | 'classroom') => {
        onClose();
        requestOpenGuardianDashboard(tab);
    };

    if (!open || typeof document === 'undefined') return null;

    const modalContent = (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
            role="presentation"
            onClick={(event) => {
                if (event.target === event.currentTarget) handleClose();
            }}
        >
            <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={descId}
                data-testid="evaluator-sandbox-modal"
                onKeyDown={handleTrapTab}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
                className="relative max-h-[90vh] w-full max-w-2xl min-w-0 overflow-y-auto rounded-3xl border border-border bg-card p-5 text-card-foreground shadow-2xl sm:p-6"
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-700/40 bg-amber-50 px-2.5 py-1 text-[11px] font-black tracking-wide text-amber-950 uppercase dark:border-amber-400/40 dark:bg-amber-950/60 dark:text-amber-100">
                            <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{copy.stamp}</span>
                        </p>
                        <h2 id={titleId} className="mt-2 text-xl font-black text-foreground">
                            {copy.title}
                        </h2>
                        <p id={descId} className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            {copy.subtitle}
                        </p>
                    </div>
                    <button
                        ref={closeButtonRef}
                        type="button"
                        onClick={handleClose}
                        aria-label={copy.close}
                        data-testid="sandbox-close-btn"
                        className={cn(
                            'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-foreground transition-colors hover:bg-secondary',
                            FOCUS_RING
                        )}
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-sky-700/35 bg-sky-50 p-3.5 text-xs leading-relaxed text-sky-950 dark:border-sky-400/35 dark:bg-sky-950/50 dark:text-sky-100">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>{copy.isolationNotice}</p>
                </div>

                {pendingConfirm && (
                    <div
                        role="alert"
                        data-testid="sandbox-turtle-occupied-confirm"
                        className="mt-3 space-y-2.5 rounded-2xl border-2 border-amber-600/50 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-400/50 dark:bg-amber-950/60 dark:text-amber-100"
                    >
                        <p className="font-black">
                            {fill(copy.confirmReplaceTurtleTitle, { count: String(pendingConfirm.count) })}
                        </p>
                        <p>{copy.confirmReplaceTurtleBody}</p>
                        <div className="flex flex-wrap gap-2 pt-1">
                            <button
                                type="button"
                                data-testid="sandbox-confirm-overwrite-turtle"
                                onClick={() => void handleLoadPersona(pendingConfirm.personaId, true)}
                                className={cn(
                                    'inline-flex min-h-[44px] items-center rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-black text-white hover:bg-amber-800 dark:bg-amber-300 dark:text-amber-950 dark:hover:bg-amber-200',
                                    FOCUS_RING
                                )}
                            >
                                {copy.confirmReplaceTurtleAction}
                            </button>
                            <button
                                type="button"
                                onClick={() => setPendingConfirm(null)}
                                className={cn(
                                    'inline-flex min-h-[44px] items-center rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-foreground hover:bg-secondary',
                                    FOCUS_RING
                                )}
                            >
                                {copy.cancelReplace}
                            </button>
                        </div>
                    </div>
                )}

                <div className="mt-4 space-y-3">
                    {SANDBOX_PERSONAS.map((persona) => {
                        const isActive = activeState?.personaId === persona.id;
                        const isBusy = busyPersona === persona.id;
                        const title = language === 'zh' ? persona.titleZh : persona.title;
                        const subtitle = language === 'zh' ? persona.subtitleZh : persona.subtitle;
                        const duration = language === 'zh' ? persona.durationHintZh : persona.durationHint;
                        const highlights = language === 'zh' ? persona.highlightsZh : persona.highlights;

                        return (
                            <article
                                key={persona.id}
                                data-testid={`sandbox-persona-${persona.id}`}
                                className={cn(
                                    'min-w-0 rounded-2xl border p-4 transition-colors',
                                    isActive
                                        ? 'border-primary bg-primary/5'
                                        : 'border-border bg-background/70'
                                )}
                            >
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="inline-flex h-6 items-center rounded-md bg-secondary px-2 text-xs font-black text-secondary-foreground">
                                                {persona.badge}
                                            </span>
                                            <h3 className="text-base font-extrabold text-foreground">
                                                {title}
                                            </h3>
                                            {isActive && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
                                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                                    <span>{copy.activeTag}</span>
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-1 text-xs font-semibold text-muted-foreground">
                                            {duration}
                                        </p>
                                        <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">
                                            {subtitle}
                                        </p>
                                        <ul className="mt-2 space-y-1 text-xs leading-relaxed text-muted-foreground">
                                            {highlights.map((line) => (
                                                <li key={line} className="flex items-start gap-1.5">
                                                    <span aria-hidden="true">•</span>
                                                    <span>{line}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => void handleLoadPersona(persona.id)}
                                        disabled={busyPersona !== null}
                                        data-testid={`sandbox-load-${persona.id}`}
                                        className={cn(
                                            'inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-60',
                                            FOCUS_RING
                                        )}
                                    >
                                        <span>{isBusy ? copy.loadingPersona : copy.loadPersona}</span>
                                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                </div>
                            </article>
                        );
                    })}
                </div>

                {errorMessage && (
                    <p
                        role="alert"
                        data-testid="sandbox-error"
                        className="mt-4 rounded-xl border border-red-700/40 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-900 dark:border-red-400/40 dark:bg-red-950/60 dark:text-red-100"
                    >
                        {errorMessage}
                    </p>
                )}

                {statusMessage && (
                    <div
                        role="status"
                        data-testid="sandbox-status"
                        className="mt-4 space-y-3 rounded-2xl border border-emerald-700/40 bg-emerald-50 p-3.5 text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-950/50 dark:text-emerald-100"
                    >
                        <p className="text-sm font-semibold leading-relaxed">{statusMessage}</p>
                        {lastLoaded && (
                            <div className="flex flex-wrap gap-2">
                                {lastLoaded.personaId === 'day-8-gold-echo' && (
                                    <button
                                        type="button"
                                        onClick={() => handleOpenDashboardTab('overview')}
                                        data-testid="sandbox-jump-digest"
                                        className={cn(
                                            'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-900 dark:bg-emerald-300 dark:text-emerald-950 dark:hover:bg-emerald-200',
                                            FOCUS_RING
                                        )}
                                    >
                                        <span>{copy.openDigest}</span>
                                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                )}
                                {lastLoaded.personaId === 'classroom-12-cohort' && (
                                    <button
                                        type="button"
                                        onClick={() => handleOpenDashboardTab('classroom')}
                                        data-testid="sandbox-jump-classroom"
                                        className={cn(
                                            'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-900 dark:bg-emerald-300 dark:text-emerald-950 dark:hover:bg-emerald-200',
                                            FOCUS_RING
                                        )}
                                    >
                                        <span>{copy.openClassroom}</span>
                                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleClose}
                                    data-testid="sandbox-jump-desk"
                                    className={cn(
                                        'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-800/40 bg-white px-3.5 py-2 text-xs font-bold text-emerald-950 hover:bg-emerald-100 dark:border-emerald-300/40 dark:bg-emerald-900/50 dark:text-emerald-50',
                                        FOCUS_RING
                                    )}
                                >
                                    <span>{copy.exploreDesk}</span>
                                </button>
                            </div>
                        )}
                    </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                    <button
                        type="button"
                        onClick={() => void handleExitSandbox()}
                        disabled={busyPersona !== null}
                        data-testid="sandbox-exit-btn"
                        className={cn(
                            'inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm font-bold text-secondary-foreground transition-colors hover:bg-secondary/80 disabled:opacity-60',
                            FOCUS_RING
                        )}
                    >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        <span>{busyPersona === 'exit' ? copy.exiting : copy.exitAndReturn}</span>
                    </button>
                </div>
            </motion.div>
        </div>
    );

    return createPortal(modalContent, document.body);
}

export interface EvaluatorSandboxTriggerProps {
    language: 'en' | 'zh';
    onOpen: () => void;
    buttonRef?: RefObject<HTMLButtonElement | null>;
}

export function EvaluatorSandboxTrigger({ language, onOpen, buttonRef }: EvaluatorSandboxTriggerProps) {
    const copy = SANDBOX_COPY[language];
    return (
        <button
            ref={buttonRef}
            type="button"
            onClick={onOpen}
            data-testid="open-evaluator-sandbox"
            className={cn(
                'inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-200 dark:border-slate-500/50 dark:bg-slate-500/15 dark:text-slate-200 dark:hover:bg-slate-500/25',
                FOCUS_RING
            )}
        >
            <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.triggerLabel}</span>
        </button>
    );
}
