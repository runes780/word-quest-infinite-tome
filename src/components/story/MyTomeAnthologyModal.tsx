'use client';

/**
 * My Living Tome Anthology · whole-book viewer and printable storybook keepsake.
 *
 * A read-only dialog that lays out the learner's whole restored book chapter by chapter: every page
 * they have lit (its offline inline-SVG scene and its English paragraph, practised words underlined)
 * followed by their own inscribed Page 6. A page that is still under mist is never rendered and never
 * printed, so nothing is spoiled; the header simply says how many of the 30 pages are lit.
 *
 * Boundaries: the model comes from the pure `buildTomeAnthology`. Reading here is never scored and
 * writes nothing to evidence, FSRS, mastery, rewards, or receipts. There is no input of any kind (no
 * name field exists) and zero AI. The dialog is `data-export-private`, so a guardian report export can
 * never capture it.
 *
 * Print: "Print My Storybook Keepsake" mounts a dedicated, fixed-light paper sheet (the book plus the
 * explicit local-only privacy notice, with no control of any kind on it), hands that sheet alone to
 * `openNodePrintView`, and unmounts it again. The sheet is mounted synchronously inside the tap, so
 * `window.open` stays within the user gesture and the dialog's DOM is never doubled while reading.
 *
 * Accessibility (WCAG 2.1 / 2.2 AA): a real `role="dialog"` with `aria-modal="true"`, an accessible
 * name and description, Escape and a >= 44px Close button to dismiss, a Tab focus trap, focus moved
 * into the dialog on open and returned to the trigger on close, `useReducedMotion()` entrances,
 * theme-token ink that holds AA contrast in light and dark, and `min-w-0` + `max-w-full` +
 * `overflow-wrap` so nothing overflows a 390px phone. The book itself holds no `<button>`, and no
 * `<button>` is ever nested inside another one.
 */

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Feather, Library, Printer, ShieldCheck, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buildHighlightPattern } from '@/lib/data/storyReadAlong';
import type { TomeAnthology, TomeAnthologyChapter, TomeAnthologyPage } from '@/lib/data/tomeAnthology';
import { openNodePrintView } from '@/lib/exportReport';
import { StorySceneIllustration } from '@/components/story/StorySceneArt';
import { fillAnthologyTemplate, tomeAnthologyCopy, tomeAnthologySummary, type TomeAnthologyCopy, type TomeAnthologyLanguage } from './tomeAnthologyCopy';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

/** Secondary copy: the secondary-foreground token holds AA on the card in both themes. */
const SECONDARY_TEXT = 'text-secondary-foreground';
/** The practised-word underline: the paragraph's own AA ink, so the text colour never changes. */
const HIGHLIGHT_MARK = 'rounded-xs bg-amber-500/25 text-inherit underline decoration-amber-700/80 decoration-2 underline-offset-4 dark:decoration-amber-300/80';
const ACTION_BUTTON = 'inline-flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';
const PILL = 'inline-flex min-h-[28px] min-w-0 max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-black tabular-nums';

/** The paragraph with its practised words underlined and nothing else: the anthology holds no control. */
function renderHighlightedStoryText(paragraph: string, highlightWords: readonly string[]): ReactNode {
    const pattern = buildHighlightPattern(highlightWords);
    if (!pattern) return paragraph;
    return paragraph.split(pattern).map((part, index) => (index % 2 === 1
        ? <mark key={`${index}-${part}`} className={HIGHLIGHT_MARK}>{part}</mark>
        : part));
}

// ---------------------------------------------------------------------------
// Desk trigger
// ---------------------------------------------------------------------------

export interface TomeAnthologyTriggerProps {
    anthology: TomeAnthology;
    language: TomeAnthologyLanguage;
    /** Opens the anthology; the button element is handed back so focus can return to it on close. */
    onOpen: (trigger: HTMLElement) => void;
}

/**
 * The calm >= 44px "My Living Tome Anthology" button on the learner desk. It renders only once there is
 * something to read (a lit page or a Page 6), stays in Kid Focus Mode and Full Mode alike, and only
 * opens the viewer: it never starts a session, never touches settings, and never calls an AI provider.
 */
export function TomeAnthologyTrigger({ anthology, language, onOpen }: TomeAnthologyTriggerProps) {
    const copy = tomeAnthologyCopy(language);
    if (!anthology?.hasContent) return null;
    return (
        <button
            type="button"
            onClick={(event) => onOpen(event.currentTarget)}
            aria-haspopup="dialog"
            data-testid="open-tome-anthology"
            data-lit-pages={anthology.totalLitPages}
            data-authored-pages={anthology.authoredPagesCount}
            className="mb-5 inline-flex w-full min-w-0 max-w-full min-h-[44px] items-center gap-3 rounded-2xl border-2 border-border bg-card/70 px-4 py-2.5 text-left text-foreground shadow-card transition-colors hover:border-primary/40 hover:bg-primary/5 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
            <Library className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1">
                <span lang={language === 'zh' ? 'zh-CN' : 'en'} className="block min-w-0 break-words text-sm font-black leading-snug">
                    {copy.trigger}
                </span>
                {' '}
                <span data-testid="open-tome-anthology-summary" className={cn('block min-w-0 break-words text-xs font-semibold leading-snug', SECONDARY_TEXT)}>
                    {tomeAnthologySummary(anthology, copy)}
                </span>
            </span>
        </button>
    );
}

// ---------------------------------------------------------------------------
// On-screen book
// ---------------------------------------------------------------------------

interface AnthologyChapterViewProps {
    chapter: TomeAnthologyChapter;
    copy: TomeAnthologyCopy;
    language: TomeAnthologyLanguage;
    headingId: string;
}

interface AnthologyPageViewProps {
    chapter: TomeAnthologyChapter;
    page: TomeAnthologyPage;
    copy: TomeAnthologyCopy;
    language: TomeAnthologyLanguage;
    headingId: string;
}

function AnthologyPageView({ chapter, page, copy, language, headingId }: AnthologyPageViewProps) {
    const isZh = language === 'zh';
    return (
        <li className="min-w-0" data-testid={`tome-anthology-page-${chapter.packId}-${page.pageNumber}`} data-book-page={page.bookPageNumber}>
            <article aria-labelledby={headingId} className="min-w-0 rounded-2xl border border-border/70 bg-background/50 p-3 sm:p-4">
                <div className="grid items-start gap-3 sm:grid-cols-[200px_1fr]">
                    <div className="min-w-0 max-w-full">
                        <StorySceneIllustration
                            sceneId={page.sceneId}
                            restored
                            testId={`tome-anthology-scene-${chapter.packId}-${page.pageNumber}`}
                        />
                    </div>
                    <div className="min-w-0">
                        <p lang={isZh ? 'zh-CN' : 'en'} className={cn('text-[11px] font-black uppercase tracking-wide', SECONDARY_TEXT)}>
                            {fillAnthologyTemplate(copy.pageLabel, { n: page.pageNumber })}
                        </p>
                        <h4
                            id={headingId}
                            lang={isZh ? 'zh-CN' : 'en'}
                            className="mt-0.5 min-w-0 break-words text-lg font-black leading-tight text-foreground"
                        >
                            <span data-testid={`tome-anthology-pageheading-${chapter.packId}-${page.pageNumber}`}>{isZh ? page.titleZh : page.title}</span>
                            <span lang={isZh ? 'en' : 'zh-CN'} className={cn('ml-2 text-xs font-bold leading-snug', SECONDARY_TEXT)}>{isZh ? page.title : page.titleZh}</span>
                        </h4>
                        <p
                            lang="en"
                            data-testid={`tome-anthology-paragraph-${chapter.packId}-${page.pageNumber}`}
                            className="mt-2 text-[17px] leading-7 text-foreground [overflow-wrap:anywhere]"
                        >
                            {renderHighlightedStoryText(page.paragraph, page.highlightWords)}
                        </p>
                    </div>
                </div>
            </article>
        </li>
    );
}

function AnthologyChapterView({ chapter, copy, language, headingId }: AnthologyChapterViewProps) {
    const isZh = language === 'zh';
    const baseId = useId();
    return (
        <section
            aria-labelledby={headingId}
            data-testid={`tome-anthology-chapter-${chapter.packId}`}
            data-lit-pages={chapter.litPages}
            data-has-my-page={chapter.myPage ? 'true' : 'false'}
            className="min-w-0 rounded-3xl border border-amber-500/35 bg-gradient-to-br from-amber-500/10 via-orange-400/5 to-transparent p-3 sm:p-4"
        >
            <header className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span lang={isZh ? 'zh-CN' : 'en'} className={cn(PILL, 'border-border bg-background/70 uppercase tracking-wide text-foreground')}>
                        {isZh ? chapter.badgeZh : chapter.badge}
                    </span>
                    <span
                        data-testid={`tome-anthology-chapter-progress-${chapter.packId}`}
                        className={cn(PILL, 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200')}
                    >
                        {fillAnthologyTemplate(copy.chapterProgress, { lit: chapter.litPages, total: chapter.totalPages })}
                    </span>
                    {chapter.myPage && (
                        <span className={cn(PILL, 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200')}>
                            <Feather className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span lang={isZh ? 'zh-CN' : 'en'}>{copy.chapterMine}</span>
                        </span>
                    )}
                </div>
                <h3
                    id={headingId}
                    lang={isZh ? 'zh-CN' : 'en'}
                    className="mt-2 min-w-0 break-words font-display text-xl font-bold leading-snug text-foreground"
                >
                    {isZh ? chapter.titleZh : chapter.title}
                </h3>
                <p lang={isZh ? 'en' : 'zh-CN'} className={cn('min-w-0 break-words text-sm font-semibold leading-snug', SECONDARY_TEXT)}>
                    {isZh ? chapter.title : chapter.titleZh}
                </p>
                <p lang={isZh ? 'zh-CN' : 'en'} className={cn('mt-0.5 min-w-0 break-words text-xs leading-relaxed', SECONDARY_TEXT)}>
                    {isZh ? chapter.subtitleZh : chapter.subtitle}
                </p>
            </header>

            {chapter.pages.length > 0 && (
                <ol className="mt-3 min-w-0 space-y-3">
                    {chapter.pages.map((page) => (
                        <AnthologyPageView
                            key={page.pageNumber}
                            chapter={chapter}
                            page={page}
                            copy={copy}
                            language={language}
                            headingId={`${baseId}-page-${page.pageNumber}`}
                        />
                    ))}
                </ol>
            )}

            {chapter.myPage && (
                <blockquote
                    lang="en"
                    data-testid={`tome-anthology-mypage-${chapter.packId}`}
                    data-reading-comfort="text"
                    className="mt-3 min-w-0 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3"
                >
                    <p lang={isZh ? 'zh-CN' : 'en'} className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-amber-900 dark:text-amber-200">
                        <Feather className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{copy.myPageLabel}</span>
                    </p>
                    <p className="mt-1 min-w-0 font-display text-base leading-relaxed text-foreground [overflow-wrap:anywhere]">
                        “{chapter.myPage.text}”
                    </p>
                </blockquote>
            )}
        </section>
    );
}

// ---------------------------------------------------------------------------
// Printable keepsake
// ---------------------------------------------------------------------------

const PRINT_SECTION = 'mt-5 break-inside-avoid';
const PRINT_HEADING = 'text-[11px] font-black uppercase tracking-widest text-slate-600';

/**
 * The printable storybook keepsake: a fixed white paper with slate ink, so it reads the same in light
 * and dark themes and in print. It holds the book (illustrations, English paragraphs, the learner's
 * Page 6) and the explicit local-only privacy notice, and nothing else: no control, no input, no name
 * field, no score, and no dialog chrome.
 */
function TomeAnthologyPrintSheet({
    anthology,
    copy,
    language,
    printRef
}: {
    anthology: TomeAnthology;
    copy: TomeAnthologyCopy;
    language: TomeAnthologyLanguage;
    printRef: RefObject<HTMLElement | null>;
}) {
    const isZh = language === 'zh';
    return (
        <article
            ref={printRef}
            lang={isZh ? 'zh-CN' : 'en'}
            data-testid="tome-anthology-print-sheet"
            data-language={language}
            data-lit-pages={anthology.totalLitPages}
            className="mx-auto w-full max-w-[210mm] bg-white p-6 text-slate-900 shadow sm:p-8 print:max-w-none print:bg-white print:p-0 print:shadow-none"
        >
            <header className="border-b-2 border-slate-900 pb-3">
                <p className={PRINT_HEADING}>{copy.printEyebrow}</p>
                <h1 className="mt-1 min-w-0 break-words font-display text-2xl font-black leading-tight text-slate-900">{copy.title}</h1>
                <p data-testid="tome-anthology-print-summary" className="mt-1 text-sm leading-relaxed text-slate-600">
                    {tomeAnthologySummary(anthology, copy)}
                </p>
                <p
                    data-testid="tome-anthology-print-privacy"
                    className="mt-3 flex items-start gap-1.5 border-2 border-slate-900 bg-slate-50 p-2.5 text-sm font-bold leading-relaxed text-slate-900"
                >
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{copy.privacyNotice}</span>
                </p>
            </header>

            {anthology.chaptersWithContent.map((chapter) => (
                <section
                    key={chapter.packId}
                    data-testid={`tome-anthology-print-chapter-${chapter.packId}`}
                    aria-label={`${isZh ? chapter.badgeZh : chapter.badge} · ${isZh ? chapter.titleZh : chapter.title}`}
                    className="mt-5"
                >
                    <header className="break-after-avoid border-b border-slate-400 pb-2">
                        <p className={PRINT_HEADING}>
                            {isZh ? chapter.badgeZh : chapter.badge}
                            {' · '}
                            {fillAnthologyTemplate(copy.chapterProgress, { lit: chapter.litPages, total: chapter.totalPages })}
                        </p>
                        <h3 lang={isZh ? 'zh-CN' : 'en'} className="mt-0.5 min-w-0 break-words font-display text-xl font-black leading-tight text-slate-900">
                            {isZh ? chapter.titleZh : chapter.title}
                        </h3>
                        <p lang={isZh ? 'en' : 'zh-CN'} className="min-w-0 break-words text-xs font-semibold leading-snug text-slate-600">
                            {isZh ? chapter.title : chapter.titleZh}
                        </p>
                    </header>

                    {chapter.pages.map((page) => (
                        <article key={page.pageNumber} data-testid={`tome-anthology-print-page-${chapter.packId}-${page.pageNumber}`} className={PRINT_SECTION}>
                            <div className="min-w-0 max-w-full">
                                <StorySceneIllustration
                                    sceneId={page.sceneId}
                                    restored
                                    testId={`tome-anthology-print-scene-${chapter.packId}-${page.pageNumber}`}
                                />
                            </div>
                            <h4 lang={isZh ? 'zh-CN' : 'en'} className="mt-2 min-w-0 break-words font-display text-lg font-bold leading-snug text-slate-900">
                                {fillAnthologyTemplate(copy.pageLabel, { n: page.pageNumber })}
                                {' · '}
                                <span data-testid={`tome-anthology-print-pageheading-${chapter.packId}-${page.pageNumber}`}>{isZh ? page.titleZh : page.title}</span>
                                <span lang={isZh ? 'en' : 'zh-CN'} className="ml-2 text-xs font-semibold text-slate-600">{isZh ? page.title : page.titleZh}</span>
                            </h4>
                            <p lang="en" className="mt-1 font-display text-base leading-7 text-slate-900 [overflow-wrap:anywhere]">
                                {renderHighlightedStoryText(page.paragraph, page.highlightWords)}
                            </p>
                        </article>
                    ))}

                    {chapter.myPage && (
                        <blockquote
                            lang="en"
                            data-testid={`tome-anthology-print-mypage-${chapter.packId}`}
                            className={cn(PRINT_SECTION, 'border-l-4 border-amber-500 bg-amber-50 px-4 py-3')}
                        >
                            <p lang={isZh ? 'zh-CN' : 'en'} className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-amber-900">
                                <Feather className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>{copy.myPageLabel}</span>
                            </p>
                            <p className="mt-1 font-display text-base leading-relaxed text-slate-900 [overflow-wrap:anywhere]">“{chapter.myPage.text}”</p>
                        </blockquote>
                    )}
                </section>
            ))}

            <footer className="mt-6 border-t border-slate-400 pt-2 text-[11px] leading-relaxed text-slate-600">
                <p>{copy.privacyNotice}</p>
            </footer>
        </article>
    );
}

// ---------------------------------------------------------------------------
// Dialog
// ---------------------------------------------------------------------------

export interface MyTomeAnthologyModalProps {
    open: boolean;
    /** The live whole-book model from `buildTomeAnthology`. While it holds nothing, the dialog shows a calm empty state. */
    anthology: TomeAnthology | null;
    language: TomeAnthologyLanguage;
    onClose: () => void;
    /**
     * The control that opened the anthology. Focus returns to it on close; a mobile tap does not always
     * focus a button, so hosts pass the trigger explicitly rather than relying on `document.activeElement`.
     * When omitted, the element focused at open time is used.
     */
    returnFocusTo?: HTMLElement | null;
}

export function MyTomeAnthologyModal({ open, anthology, language, onClose, returnFocusTo = null }: MyTomeAnthologyModalProps) {
    const titleId = useId();
    const descId = useId();
    const contentsHeadingId = useId();
    const baseId = useId();
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const previouslyFocusedRef = useRef<HTMLElement | null>(null);
    const printRef = useRef<HTMLElement | null>(null);
    const [printSheetMounted, setPrintSheetMounted] = useState(false);
    const reduceMotion = useReducedMotion();
    const copy = tomeAnthologyCopy(language);
    const chapters = anthology?.chaptersWithContent ?? [];
    const hasContent = Boolean(anthology?.hasContent);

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
            if (event.key !== 'Escape') return;
            event.preventDefault();
            handleClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, handleClose]);

    // The print sheet exists only for the instant it is handed to the print view. It must be in the DOM
    // before `printRef` can be read, and `window.open` must stay inside this tap's user gesture (popup
    // blockers), so its mount is flushed synchronously here rather than left to an effect.
    const handlePrint = () => {
        if (!hasContent) return;
        flushSync(() => setPrintSheetMounted(true));
        const sheet = printRef.current;
        setPrintSheetMounted(false);
        if (sheet) openNodePrintView(sheet, copy.printTitle);
    };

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

    if (!open || typeof document === 'undefined') return null;

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center sm:p-4"
            role="presentation"
            data-testid="tome-anthology-backdrop"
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
                data-testid="tome-anthology-modal"
                data-reduced-motion={reduceMotion ? 'true' : 'false'}
                data-export-private="true"
                data-has-content={hasContent ? 'true' : 'false'}
                data-lit-pages={anthology?.totalLitPages ?? 0}
                data-authored-pages={anthology?.authoredPagesCount ?? 0}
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
                            lang={language === 'zh' ? 'zh-CN' : 'en'}
                            className="flex items-center gap-2 text-lg font-black leading-tight text-foreground"
                        >
                            <Library className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                            <span>{copy.title}</span>
                        </h2>
                        <p
                            id={descId}
                            lang={language === 'zh' ? 'zh-CN' : 'en'}
                            className={cn('mt-1 text-sm leading-relaxed', SECONDARY_TEXT)}
                        >
                            {copy.subtitle}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label={copy.close}
                        data-testid="tome-anthology-close"
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border bg-background/70 text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-reduce:transition-none"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                {hasContent && anthology && (
                    <div className="mt-4 flex min-w-0 flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handlePrint}
                            data-testid="print-tome-anthology"
                            className={cn(ACTION_BUTTON, 'bg-primary text-primary-foreground hover:bg-primary/90')}
                        >
                            <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span lang={language === 'zh' ? 'zh-CN' : 'en'}>{copy.print}</span>
                        </button>
                        <p
                            lang={language === 'zh' ? 'zh-CN' : 'en'}
                            data-testid="tome-anthology-summary"
                            className={cn('min-w-0 flex-1 basis-40 break-words text-xs font-bold leading-relaxed', SECONDARY_TEXT)}
                        >
                            {tomeAnthologySummary(anthology, copy)}
                        </p>
                    </div>
                )}

                <p
                    lang={language === 'zh' ? 'zh-CN' : 'en'}
                    data-testid="tome-anthology-privacy"
                    className={cn('mt-2 flex min-w-0 items-start gap-1.5 text-xs leading-relaxed', SECONDARY_TEXT)}
                >
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 break-words">{copy.privacyNotice}</span>
                </p>

                {hasContent && anthology ? (
                    <div className="mt-4 min-w-0 max-w-full" data-testid="tome-anthology-book">
                        <p lang={language === 'zh' ? 'zh-CN' : 'en'} className="text-[11px] font-black uppercase tracking-[0.18em] text-foreground">
                            {copy.bookEyebrow}
                        </p>

                        <section aria-labelledby={contentsHeadingId} className="mt-2 min-w-0">
                            <h3 id={contentsHeadingId} lang={language === 'zh' ? 'zh-CN' : 'en'} className={cn('text-xs font-black uppercase tracking-wide', SECONDARY_TEXT)}>
                                {copy.contentsLabel}
                            </h3>
                            <ol className="mt-1 min-w-0 space-y-0.5 text-sm leading-relaxed" data-testid="tome-anthology-contents">
                                {chapters.map((chapter) => (
                                    <li key={chapter.packId} className="min-w-0 break-words text-foreground" data-testid={`tome-anthology-contents-${chapter.packId}`}>
                                        <span lang={language === 'zh' ? 'zh-CN' : 'en'}>{language === 'zh' ? chapter.badgeZh : chapter.badge}</span>
                                        {' · '}
                                        <span lang={language === 'zh' ? 'zh-CN' : 'en'} className="font-bold">{language === 'zh' ? chapter.titleZh : chapter.title}</span>
                                        {' — '}
                                        {fillAnthologyTemplate(copy.chapterProgress, { lit: chapter.litPages, total: chapter.totalPages })}
                                        {chapter.myPage && (
                                            <>
                                                {' · '}
                                                <span lang={language === 'zh' ? 'zh-CN' : 'en'}>{copy.chapterMine}</span>
                                            </>
                                        )}
                                    </li>
                                ))}
                            </ol>
                        </section>

                        <div className="mt-4 min-w-0 space-y-4">
                            {chapters.map((chapter) => (
                                <AnthologyChapterView
                                    key={chapter.packId}
                                    chapter={chapter}
                                    copy={copy}
                                    language={language}
                                    headingId={`${baseId}-chapter-${chapter.packId}`}
                                />
                            ))}
                        </div>

                        <p lang={language === 'zh' ? 'zh-CN' : 'en'} className={cn('mt-4 text-xs leading-relaxed', SECONDARY_TEXT)}>
                            {copy.mistNote}
                        </p>
                    </div>
                ) : (
                    <div className="mt-4 rounded-2xl border border-dashed border-border bg-background/40 px-4 py-6 text-center" data-testid="tome-anthology-empty">
                        <Library className={cn('mx-auto h-6 w-6', SECONDARY_TEXT)} aria-hidden="true" />
                        <h3 lang={language === 'zh' ? 'zh-CN' : 'en'} className="mt-2 text-base font-black text-foreground">{copy.emptyTitle}</h3>
                        <p lang={language === 'zh' ? 'zh-CN' : 'en'} className={cn('mt-1 text-sm font-medium leading-relaxed', SECONDARY_TEXT)}>{copy.emptyBody}</p>
                    </div>
                )}

                {/* Hidden on screen and absent from the accessibility tree; present only while the keepsake is being printed. */}
                {printSheetMounted && anthology?.hasContent && (
                    <div className="hidden" aria-hidden="true">
                        <TomeAnthologyPrintSheet anthology={anthology} copy={copy} language={language} printRef={printRef} />
                    </div>
                )}
            </motion.div>
        </div>,
        document.body
    );
}
