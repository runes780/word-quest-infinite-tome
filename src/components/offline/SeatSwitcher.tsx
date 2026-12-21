'use client';

/**
 * Seat Switcher · Classroom Ecosystem V4 / R04.
 *
 * A compact desk pill naming the anonymous seat this device is showing (`📖 Default Desk`), and the
 * calm dialog behind it that lets a shared classroom tablet or a sibling device change hands without
 * mixing learners:
 *
 * - a privacy banner states, in plain language, that seats are anonymous device slots and that no
 *   real student name is ever stored (the registry in `@/lib/offline/seatProfiles` has no free-text
 *   field at all, so this is true by construction, not by promise);
 * - a grid of six seats. Tapping another seat resets the in-memory game, hands the desk to that seat
 *   through `switchActiveSeat()` (its own IndexedDB database and localStorage namespace), and restarts
 *   the desk so no in-memory leftover (revenge queue, inventory, a pasted mission, attachments) can
 *   follow the previous learner;
 * - "Clear This Seat": an explicit inline confirmation (`role="alertdialog"`) precedes
 *   `resetActiveSeatData()`, which removes only this seat's records and never another seat's or the
 *   app settings. A calm `role="status"` confirmation follows.
 *
 * Accessibility contract (V3/V4 standard, mirrors `DailyChallenge` and `EducatorSignOffModal`):
 * `role="dialog"` + `aria-modal="true"` + `aria-labelledby` on the dialog; Escape steps back out of
 * the confirmation first and closes the dialog second; focus moves into the dialog on open, follows
 * each step (Cancel on confirm, the reset trigger on cancel, the confirmation heading when done) and
 * returns to the pill on close; Tab cycles inside; every control is at least 44 px tall;
 * `useReducedMotion()` disables the entrance motion; text uses theme tokens so light and dark stay
 * WCAG AA (`SeatSwitcher.test.tsx` computes the ratios for the custom tones); every text node carries a
 * `lang`; the dialog is `min-w-0` / `break-words` throughout so nothing overflows at 375 px; and a
 * seat button is named by its own visible text (no `aria-label`), so a voice-control user can say
 * what they see and the name can never drift from it (WCAG 2.5.3 Label in Name; found by the V4
 * browser spec, serious axe `label-content-name-mismatch`).
 */

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { useGameStore } from '@/store/gameStore';
import { resetActiveSeatData, switchActiveSeat, SEAT_CHANGED_EVENT, type LocalSeatId, type LocalSeatProfile } from '@/db/db';
import { LOCAL_SEAT_PROFILES, getActiveSeatId, getSeatProfile } from '@/lib/offline/seatProfiles';
import { cn } from '@/lib/utils';

export const SEAT_SWITCHER_COPY = {
    en: {
        triggerHint: 'Switch learning seat',
        title: 'Who is at this desk?',
        subtitle: 'Pick the anonymous seat that matches the learner using this device.',
        privacy: 'Seats are anonymous device slots for shared classroom tablets or siblings. No real student names are ever stored. Switching seats keeps each seat\'s Memory Echoes, FSRS cards, Story Codex seals, and Mistake Casebook completely separate on this device.',
        currentTag: 'Current seat',
        seatBadge: 'Seat {badge}',
        close: 'Close seat picker',
        resetTitle: 'Shared Tablet Reset',
        resetBody: 'When a learner hands the tablet on, clear only this seat. Its learning records on this device are removed; other seats, the AI key, language, and theme settings are never touched.',
        resetTrigger: 'Clear This Seat',
        confirmTitle: 'Clear {seat}?',
        confirmBody: 'This removes the Memory Echoes, FSRS cards, Story Codex seals, and Mistake Casebook stored for {seat} on this device. It cannot be undone. Other seats and app settings stay exactly as they are.',
        confirmCancel: 'Cancel',
        confirmConfirm: 'Confirm Reset',
        resetWorking: 'Clearing this seat…',
        resetDoneTitle: 'This seat is clear',
        resetDone: '{seat} is clear and ready for a new learner.',
        resetFailed: 'This seat could not be fully cleared. Please try again, or reload the desk.',
        switchFailed: 'The seat could not be changed. Please try again.',
        retry: 'Try again',
        done: 'Done',
        footerNote: 'Seats never store real names. The AI key, language, and theme are shared device settings and are never cleared.'
    },
    zh: {
        triggerHint: '切换学习席位',
        title: '现在是谁在使用这台设备？',
        subtitle: '选择与当前学习者对应的匿名席位。',
        privacy: '席位是供课堂共用平板或兄弟姐妹使用的匿名设备位置，不会存储任何真实学生姓名。切换席位后，每个席位的记忆回声、FSRS 卡片、故事图鉴印章和错题本都会在本设备上完全分开保存。',
        currentTag: '当前席位',
        seatBadge: '席位 {badge}',
        close: '关闭席位选择',
        resetTitle: '共用平板重置',
        resetBody: '学习者交接设备时，只需清空当前席位。本设备上该席位的学习记录会被移除；其他席位、AI 密钥、语言和主题设置绝不会被改动。',
        resetTrigger: '清空此席位',
        confirmTitle: '清空「{seat}」？',
        confirmBody: '这将移除本设备上为「{seat}」保存的记忆回声、FSRS 卡片、故事图鉴印章和错题本，且无法撤销。其他席位和应用设置保持原样。',
        confirmCancel: '取消',
        confirmConfirm: '确认重置',
        resetWorking: '正在清空该席位…',
        resetDoneTitle: '该席位已清空',
        resetDone: '「{seat}」已清空，可以交给新的学习者了。',
        resetFailed: '该席位未能完全清空。请重试，或重新载入桌面。',
        switchFailed: '无法切换席位，请重试。',
        retry: '重试',
        done: '完成',
        footerNote: '席位从不保存真实姓名。AI 密钥、语言和主题是设备共用设置，不会被清空。'
    }
} as const;

/** The union of both `as const` copy tables, so `SEAT_SWITCHER_COPY[language]` type-checks for either language. */
type SeatSwitcherCopy = (typeof SEAT_SWITCHER_COPY)[keyof typeof SEAT_SWITCHER_COPY];

/** Light-theme ink on light-theme surface, then the dark-theme pair (`/15` tints over the dark page). */
export const SEAT_SWITCHER_TONE = {
    /** The desk pill: the same calm slate as the local-first status, so the two footer pills rhyme. */
    pill: 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-500/50 dark:bg-slate-500/15 dark:text-slate-200',
    privacy: 'border-sky-700/40 bg-sky-50 text-sky-900 dark:border-sky-400/40 dark:bg-sky-500/15 dark:text-sky-200',
    confirm: 'border-red-700/40 bg-red-50 text-red-900 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-200',
    done: 'border-emerald-700/40 bg-emerald-50 text-emerald-900 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200'
} as const;

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card';
const PRIMARY_BUTTON = `inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-3 text-base font-semibold text-white transition-colors hover:bg-destructive/90 ${FOCUS_RING}`;
const SECONDARY_BUTTON = `inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-secondary px-4 py-3 text-base font-semibold text-secondary-foreground transition-colors hover:bg-secondary/80 ${FOCUS_RING}`;
const SUBTLE_BUTTON = `inline-flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-base font-semibold text-foreground transition-colors hover:bg-secondary/80 ${FOCUS_RING}`;

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

const htmlLanguage = (language: 'en' | 'zh') => (language === 'zh' ? 'zh-CN' : 'en');

const fill = (template: string, values: Record<string, string>): string =>
    template.replace(/\{(\w+)\}/g, (_match, key: string) => values[key] ?? '');

/** Restarts the desk so every in-memory cache starts from the new seat's records. Swappable in tests. */
const reloadDeskByDefault = () => {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') window.location.reload();
};

export interface SeatSwitcherProps {
    language: 'en' | 'zh';
    /** Restarts the desk after a seat hand-off or a seat reset. Defaults to `window.location.reload()`. */
    reloadDesk?: () => void;
}

export interface SeatSwitcherModalProps {
    language: 'en' | 'zh';
    activeSeatId: LocalSeatId;
    /** `reload` is true when the desk must restart to drop in-memory leftovers of the previous state. */
    onClose: (options: { reload: boolean }) => void;
    /** The control focus returns to on close (the desk pill). Used when the open click focused nothing, as on Safari. */
    returnFocusTo?: RefObject<HTMLElement | null>;
}

type ModalView = 'seats' | 'confirm' | 'done';

export function SeatSwitcher({ language, reloadDesk = reloadDeskByDefault }: SeatSwitcherProps) {
    const [activeSeat, setActiveSeat] = useState<LocalSeatProfile>(() => getSeatProfile(getActiveSeatId()));
    const [isOpen, setIsOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const copy = SEAT_SWITCHER_COPY[language];
    const label = activeSeat.label[language];
    const otherLabel = activeSeat.label[language === 'zh' ? 'en' : 'zh'];

    // Follow seat changes made anywhere in this tab, not only through this pill.
    useEffect(() => {
        const onSeatChanged = (event: Event) => {
            const seatId = (event as CustomEvent<{ seatId?: unknown }>).detail?.seatId;
            setActiveSeat(getSeatProfile(typeof seatId === 'string' ? seatId : null));
        };
        window.addEventListener(SEAT_CHANGED_EVENT, onSeatChanged);
        return () => window.removeEventListener(SEAT_CHANGED_EVENT, onSeatChanged);
    }, []);

    const handleClose = useCallback(({ reload }: { reload: boolean }) => {
        setIsOpen(false);
        if (reload) {
            // One tick later, so the dialog is gone before the document unloads.
            window.setTimeout(reloadDesk, 0);
        }
    }, [reloadDesk]);

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                data-testid="seat-switcher-trigger"
                data-seat={activeSeat.id}
                aria-haspopup="dialog"
                aria-expanded={isOpen ? 'true' : 'false'}
                title={`${label} · ${otherLabel}`}
                onClick={() => setIsOpen(true)}
                className={cn(
                    'inline-flex min-h-[44px] max-w-full min-w-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm leading-snug shadow-sm',
                    SEAT_SWITCHER_TONE.pill,
                    FOCUS_RING
                )}
            >
                <span aria-hidden="true" className="shrink-0 text-base leading-none">{activeSeat.glyph}{' '}</span>
                <span lang={htmlLanguage(language)} className="min-w-0 break-words font-bold">{label}</span>
                <span className="sr-only"> · {copy.triggerHint}</span>
            </button>
            {isOpen && (
                <SeatSwitcherModal
                    language={language}
                    activeSeatId={activeSeat.id}
                    onClose={handleClose}
                    returnFocusTo={triggerRef}
                />
            )}
        </>
    );
}

export function SeatSwitcherModal({ language, activeSeatId, onClose, returnFocusTo }: SeatSwitcherModalProps) {
    const copy: SeatSwitcherCopy = SEAT_SWITCHER_COPY[language];
    const lang = htmlLanguage(language);
    const reduceMotion = useReducedMotion();
    const titleId = useId();
    const subtitleId = useId();
    const privacyId = useId();
    const resetTitleId = useId();
    const confirmTitleId = useId();
    const confirmBodyId = useId();
    const doneHeadingId = useId();

    const [view, setView] = useState<ModalView>('seats');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<'switch' | 'reset' | null>(null);
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const resetTriggerRef = useRef<HTMLButtonElement | null>(null);
    const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
    const doneHeadingRef = useRef<HTMLHeadingElement | null>(null);
    const previousView = useRef<ModalView>('seats');
    const activeSeat = getSeatProfile(activeSeatId);

    // Focus: move into the dialog on open, hand it back to the pill on close. A click does not focus the
    // trigger in every browser (Safari leaves focus on <body>), so the pill itself is the fallback.
    useEffect(() => {
        const focused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
            ? document.activeElement
            : null;
        const returnTarget = focused ?? returnFocusTo?.current ?? null;
        dialogRef.current?.focus();
        return () => {
            if (returnTarget?.isConnected) returnTarget.focus();
        };
    }, [returnFocusTo]);

    // Focus follows the flow: Cancel when the confirmation step opens, the reset trigger when it is
    // dismissed, and the confirmation heading when the seat has been cleared.
    useEffect(() => {
        if (view === 'confirm') cancelButtonRef.current?.focus();
        else if (view === 'done') doneHeadingRef.current?.focus();
        else if (previousView.current === 'confirm') resetTriggerRef.current?.focus();
        previousView.current = view;
    }, [view]);

    const stepBack = useCallback(() => {
        setView('seats');
        setError(null);
    }, []);

    // Escape steps back out of the confirmation first, then closes the dialog.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || busy) return;
            event.preventDefault();
            if (view === 'confirm') stepBack();
            else onClose({ reload: view === 'done' });
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [busy, onClose, stepBack, view]);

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
        const outside = !dialog.contains(active);
        if (event.shiftKey && (active === first || outside)) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && (active === last || outside)) {
            event.preventDefault();
            first.focus();
        }
    };

    // Tapping another seat: reset the in-memory game while the previous seat is still active (so it is
    // that seat's own run snapshot that gets cleared), hand the desk over, then restart the desk.
    // Tapping the seat that is already active simply closes the picker.
    const handleSelectSeat = async (seatId: LocalSeatId) => {
        if (busy) return;
        if (seatId === activeSeatId) {
            onClose({ reload: false });
            return;
        }
        setBusy(true);
        setError(null);
        try {
            useGameStore.getState().resetGame();
            await switchActiveSeat(seatId);
            onClose({ reload: true });
        } catch (err) {
            console.error('[Seats] Could not switch seats:', err);
            setError('switch');
            setBusy(false);
        }
    };

    const handleConfirmReset = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await resetActiveSeatData();
            useGameStore.getState().resetGame();
            setView('done');
        } catch (err) {
            console.error('[Seats] Could not clear this seat:', err);
            setError('reset');
        } finally {
            setBusy(false);
        }
    };

    const handleBackdropClick = () => {
        if (busy) return;
        if (view === 'confirm') stepBack();
        else onClose({ reload: view === 'done' });
    };

    if (typeof document === 'undefined') return null;

    const errorText = error === 'switch' ? copy.switchFailed : null;

    return createPortal(
        <div
            className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-background/80 p-3 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={handleBackdropClick}
            data-testid="seat-switcher-backdrop"
        >
            <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={subtitleId}
                tabIndex={-1}
                lang={lang}
                data-testid="seat-switcher-dialog"
                data-view={view}
                data-reduced-motion={reduceMotion ? 'true' : 'false'}
                initial={reduceMotion ? false : { scale: 0.97, y: 16, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={{ duration: 0.2 }}
                onKeyDown={handleDialogKeyDown}
                onClick={(event) => event.stopPropagation()}
                className="my-auto flex max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-2xl outline-none"
            >
                <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 pb-4 pt-5">
                    <div className="min-w-0">
                        <h2 id={titleId} lang={lang} className="min-w-0 text-lg font-bold leading-snug text-foreground [overflow-wrap:anywhere]">{copy.title}</h2>
                        <p id={subtitleId} lang={lang} className="mt-0.5 min-w-0 text-xs leading-snug text-muted-foreground [overflow-wrap:anywhere]">{copy.subtitle}</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => onClose({ reload: view === 'done' })}
                        aria-label={copy.close}
                        disabled={busy}
                        data-testid="seat-switcher-close"
                        className={cn('flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary/80 hover:text-foreground disabled:opacity-60', FOCUS_RING)}
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </header>

                <div className="min-h-0 overflow-y-auto px-5 py-4">
                    <p
                        id={privacyId}
                        lang={lang}
                        data-testid="seat-privacy-banner"
                        className={cn('flex min-w-0 items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed [overflow-wrap:anywhere]', SEAT_SWITCHER_TONE.privacy)}
                    >
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0">{copy.privacy}</span>
                    </p>

                    {errorText && (
                        <p
                            lang={lang}
                            role="alert"
                            data-testid="seat-switch-error"
                            className="mt-3 min-w-0 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive [overflow-wrap:anywhere]"
                        >
                            {errorText}
                        </p>
                    )}

                    {view === 'seats' && (
                        <>
                            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="seat-grid">
                                {LOCAL_SEAT_PROFILES.map((seat) => {
                                    const isActive = seat.id === activeSeatId;
                                    return (
                                        <button
                                            key={seat.id}
                                            type="button"
                                            data-testid={`select-seat-${seat.id}`}
                                            aria-pressed={isActive ? 'true' : 'false'}
                                            disabled={busy}
                                            onClick={() => void handleSelectSeat(seat.id)}
                                            className={cn(
                                                'flex min-h-[44px] min-w-0 flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-60',
                                                isActive
                                                    ? 'border-primary bg-primary/15 ring-1 ring-primary'
                                                    : 'border-border bg-card hover:bg-secondary/70',
                                                FOCUS_RING
                                            )}
                                        >
                                            <span aria-hidden="true" className="text-xl leading-none">{seat.glyph}</span>
                                            <span lang={lang} className="min-w-0 max-w-full break-words text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{seat.label[language]}</span>
                                            <span aria-hidden="true" className="text-xs text-muted-foreground">{fill(copy.seatBadge, { badge: seat.badge })}</span>
                                            {isActive && (
                                                <span
                                                    lang={lang}
                                                    data-testid={`active-seat-tag-${seat.id}`}
                                                    className="mt-1 max-w-full break-words rounded-full bg-primary px-2 py-0.5 text-xs font-bold leading-snug text-primary-foreground [overflow-wrap:anywhere]"
                                                >
                                                    {copy.currentTag}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>

                            <section className="mt-5 border-t border-border pt-4" aria-labelledby={resetTitleId} data-testid="seat-reset-section">
                                <h3 id={resetTitleId} lang={lang} className="min-w-0 text-sm font-bold text-foreground [overflow-wrap:anywhere]">{copy.resetTitle}</h3>
                                <p lang={lang} className="mt-1 min-w-0 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{copy.resetBody}</p>
                                <button
                                    ref={resetTriggerRef}
                                    type="button"
                                    data-testid="seat-reset-trigger"
                                    disabled={busy}
                                    onClick={() => { setError(null); setView('confirm'); }}
                                    className={cn('mt-3 w-full', SUBTLE_BUTTON)}
                                >
                                    {copy.resetTrigger}
                                </button>
                            </section>
                        </>
                    )}

                    {view === 'confirm' && (
                        <div
                            role="alertdialog"
                            aria-labelledby={confirmTitleId}
                            aria-describedby={confirmBodyId}
                            data-testid="seat-reset-confirm-panel"
                            className={cn('mt-4 rounded-xl border p-4 [overflow-wrap:anywhere]', SEAT_SWITCHER_TONE.confirm)}
                        >
                            <h3 id={confirmTitleId} lang={lang} className="min-w-0 text-base font-bold leading-snug [overflow-wrap:anywhere]">
                                {fill(copy.confirmTitle, { seat: activeSeat.label[language] })}
                            </h3>
                            <p id={confirmBodyId} lang={lang} className="mt-2 min-w-0 text-sm leading-relaxed [overflow-wrap:anywhere]">
                                {fill(copy.confirmBody, { seat: activeSeat.label[language] })}
                            </p>
                            {error === 'reset' && (
                                <p lang={lang} role="alert" data-testid="seat-reset-error" className="mt-3 min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{copy.resetFailed}</p>
                            )}
                            <div className="mt-4 flex min-w-0 flex-col gap-2 sm:flex-row">
                                <button
                                    ref={cancelButtonRef}
                                    type="button"
                                    data-testid="seat-reset-cancel"
                                    disabled={busy}
                                    onClick={stepBack}
                                    className={SECONDARY_BUTTON}
                                >
                                    {copy.confirmCancel}
                                </button>
                                <button
                                    type="button"
                                    data-testid="seat-reset-confirm"
                                    disabled={busy}
                                    onClick={() => void handleConfirmReset()}
                                    className={PRIMARY_BUTTON}
                                >
                                    {busy ? copy.resetWorking : error === 'reset' ? copy.retry : copy.confirmConfirm}
                                </button>
                            </div>
                        </div>
                    )}

                    {view === 'done' && (
                        <section
                            aria-labelledby={doneHeadingId}
                            data-testid="seat-reset-status"
                            className={cn('mt-4 rounded-xl border p-4 [overflow-wrap:anywhere]', SEAT_SWITCHER_TONE.done)}
                        >
                            <h3
                                id={doneHeadingId}
                                ref={doneHeadingRef}
                                tabIndex={-1}
                                lang={lang}
                                className="flex min-w-0 items-center gap-2 text-base font-bold leading-snug outline-none [overflow-wrap:anywhere]"
                            >
                                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                                <span className="min-w-0">{copy.resetDoneTitle}</span>
                            </h3>
                            <p lang={lang} role="status" aria-atomic="true" data-testid="seat-reset-status-message" className="mt-2 min-w-0 text-sm leading-relaxed [overflow-wrap:anywhere]">
                                {fill(copy.resetDone, { seat: activeSeat.label[language] })}
                            </p>
                            <button
                                type="button"
                                data-testid="seat-reset-done"
                                disabled={busy}
                                onClick={() => onClose({ reload: true })}
                                className={cn('mt-4 w-full', SUBTLE_BUTTON)}
                            >
                                {copy.done}
                            </button>
                        </section>
                    )}
                </div>

                <footer className="shrink-0 border-t border-border px-5 py-3">
                    <p lang={lang} className="min-w-0 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{copy.footerNote}</p>
                </footer>
            </motion.div>
        </div>,
        document.body
    );
}
