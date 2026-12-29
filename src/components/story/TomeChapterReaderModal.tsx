'use client';

/**
 * Read My Tome · Living Tome V6 closure.
 *
 * A lightweight, accessible dialog that opens any built-in chapter on the learner desk for *reading*:
 * it wraps the existing `StoryChapterCard` (five illustrated pages with Read-Along, the optional Chinese
 * peek, and the learner's own Page 6 studio) around exactly the pages the whole-book model shows lit, so
 * a child can re-read a chapter they have already explored without starting a new practice session.
 *
 * Boundaries: reading is never scored and writes nothing to evidence, FSRS, mastery, rewards, or
 * receipts. The only write that can happen inside is Page 6 (`tomeMyPages`: local, seat-isolated,
 * export-private), and when it changes the desk's Page 6 badges refresh at once. Zero AI, zero network.
 *
 * Accessibility (WCAG 2.1 / 2.2 AA): a real `role="dialog"` with `aria-modal="true"`, an accessible name
 * and description, Escape and a >= 44px Close button to dismiss, a Tab focus trap, focus moved into the
 * dialog on open and returned to the trigger on close, `useReducedMotion()` entrances, theme-token ink
 * that holds AA contrast in light and dark, `min-w-0` + `max-w-full` + `overflow-y-auto` so nothing
 * overflows a 390px phone, and no `<button>` ever nested inside another one.
 */

import { useCallback, useEffect, useId, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { BookOpen, X } from 'lucide-react';
import { deriveStoryChapterProgressForLitPages, getStoryChapterForPack } from '@/lib/data/storyChapter';
import { StoryChapterCard, storyChapterTranslations } from '@/components/StoryChapterCard';
import { tomeReaderCopy } from './tomeReaderCopy';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

/** True when the key press began inside a text field: a draft in progress must not be thrown away by Escape. */
function originatedInTextField(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'TEXTAREA' || tag === 'INPUT' || target.isContentEditable;
}

export interface TomeChapterReaderModalProps {
    open: boolean;
    /** `ReviewedUnitPack.packId` of a built-in chapter. Anything else renders nothing. */
    packId: string | null;
    language: 'en' | 'zh';
    /** Pages the whole-book model shows lit for this chapter (0..5). The reader opens on exactly these, in reading order. */
    litPages: number;
    /** Honours the Narration (TTS) setting for Read-Along, whole-chapter narration, and Page 6 read-aloud. */
    ttsEnabled?: boolean;
    onClose: () => void;
    /**
     * The control that opened the reader (a shelf or Continue-card button). Focus returns to it on close; a mobile
     * tap does not always focus a button, so hosts pass the trigger explicitly rather than relying on
     * `document.activeElement`. When omitted, the element focused at open time is used.
     */
    returnFocusTo?: HTMLElement | null;
    /**
     * Page 6 was inscribed or cleared inside the reader. The card also broadcasts the desk's local-data
     * refresh event on its own, so this is an optional, explicit hook for a host that wants to react directly.
     */
    onMyPageChanged?: () => void;
}

export function TomeChapterReaderModal({
    open,
    packId,
    language,
    litPages,
    ttsEnabled = false,
    onClose,
    returnFocusTo = null,
    onMyPageChanged
}: TomeChapterReaderModalProps) {
    const titleId = useId();
    const descId = useId();
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const previouslyFocusedRef = useRef<HTMLElement | null>(null);
    const reduceMotion = useReducedMotion();
    const copy = tomeReaderCopy(language);
    const chapter = open ? getStoryChapterForPack(packId) : undefined;
    const t = storyChapterTranslations(language);

    const handleClose = useCallback(() => {
        onClose();
        const fallback = previouslyFocusedRef.current;
        previouslyFocusedRef.current = null;
        const target = returnFocusTo ?? fallback;
        if (target && typeof target.focus === 'function' && document.contains(target)) {
            target.focus();
        }
    }, [onClose, returnFocusTo]);

    useEffect(() => {
        if (!open || typeof document === 'undefined') return undefined;
        previouslyFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        // Focus the dialog itself so assistive technology announces its name and description; Tab then
        // reaches the Close button first.
        dialogRef.current?.focus();
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || originatedInTextField(event.target)) return;
            event.preventDefault();
            handleClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, handleClose]);

    const handleTrapTab = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (event.key !== 'Tab' || !dialogRef.current) return;
        const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
            .filter((element) => element.getAttribute('aria-hidden') !== 'true');
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === dialogRef.current)) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first.focus();
        }
    };

    const progress = useMemo(
        () => (chapter ? deriveStoryChapterProgressForLitPages(chapter, litPages) : null),
        [chapter, litPages]
    );

    if (!open || !chapter || !progress || typeof document === 'undefined') return null;

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center sm:p-4"
            role="presentation"
            data-testid="tome-reader-backdrop"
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
                tabIndex={-1}
                data-testid="tome-reader-modal"
                data-pack-id={chapter.packId}
                data-lit-pages={progress.restoredPageCount}
                data-reduced-motion={reduceMotion ? 'true' : 'false'}
                data-export-private="true"
                onKeyDown={handleTrapTab}
                initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.18 }}
                className="max-h-[92dvh] w-full max-w-2xl min-w-0 overflow-y-auto overscroll-contain rounded-t-3xl border border-border bg-card p-4 text-card-foreground shadow-2xl outline-none sm:rounded-3xl sm:p-5"
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2
                            id={titleId}
                            className="flex items-center gap-2 text-lg font-black leading-tight text-foreground"
                        >
                            <BookOpen className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                            <span>{copy.title}</span>
                        </h2>
                        <p id={descId} className="mt-1 text-sm leading-relaxed text-secondary-foreground">
                            {copy.subtitle}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label={copy.close}
                        data-testid="tome-reader-close"
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border bg-background/70 text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-reduce:transition-none"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <div className="mt-4 min-w-0 max-w-full">
                    <StoryChapterCard
                        progress={progress}
                        language={language}
                        t={t}
                        ttsEnabled={ttsEnabled}
                        onMyPageChanged={onMyPageChanged}
                    />
                </div>
            </motion.div>
        </div>,
        document.body
    );
}
