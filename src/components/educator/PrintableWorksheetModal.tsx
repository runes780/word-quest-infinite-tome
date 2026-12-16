'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, KeyRound, Printer, ShieldCheck, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import { getGremlin, gremlinName } from '@/lib/data/gremlins';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import { MAX_QR_SHARE_URL_CHARS } from '@/lib/data/packShareBundle';
import type { PrintableStudentItem, PrintableWorksheet } from '@/lib/data/printableWorksheet';
import { renderQrSvgData } from '@/lib/offline/qrSvg';
import { PackQrCode, isPaperScannable } from './PackQrCode';

interface PrintableWorksheetModalProps {
    worksheet: PrintableWorksheet;
    onClose: () => void;
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /**
     * Zero-server share link of the pack being printed (Classroom Ecosystem V4 / R02). When it is short
     * enough for a classroom camera, the sheet header carries a QR stamp that opens the pack on a tablet.
     * It encodes lesson content only — never a learner, a class, or a learning record.
     */
    shareUrl?: string | null;
}

type WorksheetCopy = (typeof translations)['en']['educatorStudio']['worksheet'];

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const BLANK_LINE = '________________';

/** `"{count} pages"` → `"5 pages"`; unknown placeholders are left as written. */
function fill(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
}

const FOCUSABLE_SELECTOR = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Paper-friendly instruction for each mechanic; the authored stem is printed as well. */
function kindInstruction(item: PrintableStudentItem, copy: WorksheetCopy): string | undefined {
    switch (item.interactionKind) {
        case 'spot-fix': return copy.spotFixInstruction;
        case 'sentence-build': return copy.buildInstruction;
        case 'evidence-highlight': return copy.evidenceInstruction;
        case 'listen-first': return copy.listenInstruction;
        default: return undefined;
    }
}

interface StudentItemRowProps {
    item: PrintableStudentItem;
    copy: WorksheetCopy;
}

function StudentItemRow({ item, copy }: StudentItemRowProps) {
    const instruction = kindInstruction(item, copy);
    // Sentence Builder is answered from the tile bank, so its standard A–D fallback stays off the paper.
    const showsChoices = item.wordBankTiles === undefined && item.options.length > 0;
    return (
        <li className="break-inside-avoid" data-testid={`worksheet-item-${item.id}`} data-kind={item.interactionKind}>
            <div className="flex items-start gap-3">
                <span className="shrink-0 text-sm font-black tabular-nums text-slate-900">{item.number}.</span>
                <div className="min-w-0 flex-1">
                    {item.passage && (
                        <p className="mb-2 rounded-lg border border-slate-400 p-2 text-sm italic leading-6 text-slate-900" data-testid={`worksheet-item-passage-${item.id}`}>
                            {item.passage}
                        </p>
                    )}
                    <p className="text-sm font-semibold leading-6 text-slate-900">{item.prompt}</p>
                    {item.spotFixSentence && (
                        <p className="mt-2 rounded-lg border-2 border-slate-800 p-2 text-sm font-bold leading-6 text-slate-900" data-testid={`worksheet-item-sentence-${item.id}`}>
                            {item.spotFixSentence}
                        </p>
                    )}
                    {item.wordBankTiles && (
                        <div data-testid={`worksheet-item-word-bank-${item.id}`}>
                            <ul className="mt-2 flex flex-wrap gap-2">
                                {item.wordBankTiles.map((tile, index) => (
                                    <li key={`${tile}-${index}`} className="rounded-md border border-slate-700 px-2 py-1 text-sm font-bold text-slate-900">{tile}</li>
                                ))}
                            </ul>
                            <p className="mt-3 text-xs font-black uppercase tracking-wide text-slate-600">{copy.writeSentence}</p>
                            <div className="mt-5 border-b border-slate-500" aria-hidden="true" />
                            <div className="mt-5 border-b border-slate-500" aria-hidden="true" />
                        </div>
                    )}
                    {instruction && (
                        <p className={cn('text-xs font-bold leading-5 text-slate-600', item.spotFixSentence || item.wordBankTiles ? 'mt-2' : 'mt-1')}>{instruction}</p>
                    )}
                    {showsChoices && (
                        <ol className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                            {item.options.map((option, index) => (
                                <li key={option} className="text-sm leading-6 text-slate-900">
                                    <span className="font-black">{OPTION_LETTERS[index]}.</span> {option}
                                </li>
                            ))}
                        </ol>
                    )}
                </div>
            </div>
        </li>
    );
}

/**
 * Privacy-safe printable classroom worksheet (Pedagogy V2 / P13).
 *
 * An accessible dialog (`role="dialog"`, `aria-modal`, Escape and a >= 44px Close button, focus
 * moves to Close on open and is kept inside while Tabbing) over a fixed-light paper preview: the
 * sheet is white with slate ink in both themes, so nothing depends on dark-mode `foreground`
 * tokens. On a phone the sheet is taller than the dialog, so the preview is a labelled, focusable
 * scroll region (`tabIndex={0}`): a keyboard learner can Tab into it and scroll with the arrow,
 * Page, Home, and End keys, because the sheet itself holds no focusable control (P18 full-page axe
 * gate: `scrollable-region-focusable`). The Teacher Answer Key is hidden by default and, when
 * enabled, starts on a new printed page. The dialog is portalled to `<body>` and tagged
 * `worksheet-print-root`, so a print job (`window.print()`) carries the sheet only, never the
 * dashboard behind it. Nothing here reads or stores student data: the Name and Date lines are
 * printed blank.
 */
export function PrintableWorksheetModal({ worksheet, onClose, t, language = 'en', shareUrl = null }: PrintableWorksheetModalProps) {
    const studioCopy = t.educatorStudio;
    const copy = studioCopy.worksheet;
    const isZh = language === 'zh';
    const titleId = useId();
    const itemsHeadingId = useId();
    const storyHeadingId = useId();
    const keyHeadingId = useId();
    const keyHintId = useId();
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const closeRef = useRef<HTMLButtonElement | null>(null);
    // Off by default: a teacher should never hand out the key by accident.
    const [showKey, setShowKey] = useState(false);
    const [includeStory, setIncludeStory] = useState(false);
    const hasStory = worksheet.storyPages.length > 0;
    const { header, storyPages, studentItems, answerKey } = worksheet;
    // The stamp is printed only when its modules stay wide enough for a phone camera on paper.
    const paperQr = useMemo(
        () => (typeof shareUrl === 'string' && shareUrl.length > 0 && shareUrl.length <= MAX_QR_SHARE_URL_CHARS ? renderQrSvgData(shareUrl) : null),
        [shareUrl]
    );
    const paperQrData = paperQr && isPaperScannable(paperQr.version) ? paperQr : null;

    useEffect(() => {
        document.body.classList.add('worksheet-print-open');
        closeRef.current?.focus();
        return () => document.body.classList.remove('worksheet-print-open');
    }, []);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
                return;
            }
            if (event.key !== 'Tab') return;
            const dialog = dialogRef.current;
            if (!dialog) return;
            const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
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
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    if (typeof document === 'undefined') return null;

    const storyTitle = isZh && header.titleZh ? header.titleZh : header.title;
    const summary = [
        header.gradeBand,
        fill(copy.practiceCount, { count: String(header.totalPracticeCount) }),
        fill(copy.assessmentCount, { count: String(header.totalAssessmentCount) })
    ].filter(Boolean).join(' · ');

    return createPortal(
        <div
            className="worksheet-print-root fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center sm:p-4 print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none"
            onClick={onClose}
            data-testid="worksheet-backdrop"
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                data-testid="worksheet-modal"
                data-export-private="true"
                onClick={(event) => event.stopPropagation()}
                className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:rounded-3xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:bg-white print:shadow-none"
            >
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 print:hidden">
                    <div className="min-w-0">
                        <h2 id={titleId} className="text-lg font-black leading-tight text-slate-900">{studioCopy.printWorksheetTitle}</h2>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">{studioCopy.printWorksheetSubtitle}</p>
                    </div>
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={onClose}
                        aria-label={copy.close}
                        data-testid="worksheet-close"
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 print:hidden">
                    <label htmlFor="worksheet-toggle-key" className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-2 text-sm font-bold text-slate-900 hover:bg-slate-200/60 focus-within:ring-2 focus-within:ring-slate-700">
                        <input
                            id="worksheet-toggle-key"
                            type="checkbox"
                            className="worksheet-toggle"
                            checked={showKey}
                            onChange={(event) => setShowKey(event.target.checked)}
                            aria-describedby={keyHintId}
                            data-testid="worksheet-toggle-key"
                        />
                        <span>
                            <KeyRound className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden="true" />
                            {copy.showKey}
                            <span id={keyHintId} className="block text-xs font-semibold text-slate-600">{copy.showKeyHint}</span>
                        </span>
                    </label>
                    {hasStory && (
                        <label htmlFor="worksheet-toggle-story" className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-2 text-sm font-bold text-slate-900 hover:bg-slate-200/60 focus-within:ring-2 focus-within:ring-slate-700">
                            <input
                                id="worksheet-toggle-story"
                                type="checkbox"
                                className="worksheet-toggle"
                                checked={includeStory}
                                onChange={(event) => setIncludeStory(event.target.checked)}
                                data-testid="worksheet-toggle-story"
                            />
                            <span>
                                <BookOpen className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden="true" />
                                {fill(copy.includeStory, { count: String(storyPages.length) })}
                            </span>
                        </label>
                    )}
                    <button
                        type="button"
                        onClick={() => window.print()}
                        data-testid="worksheet-print-btn"
                        className="ml-auto inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-black text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2"
                    >
                        <Printer className="h-4 w-4" aria-hidden="true" />
                        {copy.print}
                    </button>
                </div>
                <p className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold leading-relaxed text-slate-600 print:hidden" data-testid="worksheet-privacy">
                    <ShieldCheck className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                    {copy.privacyNote}
                </p>

                <div
                    role="region"
                    aria-label={fill(copy.previewLabel, { title: storyTitle })}
                    tabIndex={0}
                    data-testid="worksheet-scroll-region"
                    className="flex-1 overflow-y-auto bg-slate-100 p-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-700 sm:p-5 print:overflow-visible print:bg-transparent print:p-0"
                >
                    <article className="worksheet-sheet mx-auto w-full max-w-[210mm] bg-white p-5 text-slate-900 shadow sm:p-8 print:max-w-none print:p-0 print:shadow-none" data-testid="worksheet-sheet" data-show-key={showKey ? 'true' : 'false'} data-include-story={includeStory ? 'true' : 'false'}>
                        <header className="border-b-2 border-slate-900 pb-3">
                            <div className="flex items-start gap-3">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                                        <h3 className="text-xl font-black leading-tight text-slate-900" data-testid="worksheet-title">{header.title}</h3>
                                        {header.titleZh && <p className="text-base font-bold text-slate-700">{header.titleZh}</p>}
                                    </div>
                                    {summary && <p className="mt-1 text-xs font-black uppercase tracking-wide text-slate-600">{summary}</p>}
                                    <p className="mt-4 flex flex-wrap gap-x-10 gap-y-2 text-sm font-semibold text-slate-900" data-testid="worksheet-name-date">
                                        <span>{copy.nameLine}: {BLANK_LINE}</span>
                                        <span>{copy.dateLine}: {BLANK_LINE}</span>
                                    </p>
                                </div>
                                {/* QR stamp (V4 / R02): drawn offline, black on white with its quiet zone, ~0.6 mm per module at Version 4,
                                    and withheld for denser links that would print below ~0.4 mm per module. The caption names what it
                                    opens and the web address it depends on. */}
                                {paperQrData && (
                                    <div className="flex w-[30mm] shrink-0 flex-col items-center gap-1" data-testid="worksheet-qr-stamp">
                                        <PackQrCode data={paperQrData} label={copy.qrLabel} testId="worksheet-qr" />
                                        <p className="text-center text-[9px] font-black leading-tight text-slate-900" lang={isZh ? 'zh-CN' : 'en'}>{copy.qrCaption}</p>
                                        <p className="text-center text-[7px] leading-tight text-slate-600" lang={isZh ? 'zh-CN' : 'en'}>{copy.qrHint}</p>
                                    </div>
                                )}
                            </div>
                        </header>

                        {includeStory && hasStory && (
                            <section aria-labelledby={storyHeadingId} className="mt-5" data-testid="worksheet-story-pages">
                                <h3 id={storyHeadingId} className="text-base font-black text-slate-900">{fill(copy.storyHeading, { title: storyTitle })}</h3>
                                <ol className="mt-2 space-y-3">
                                    {storyPages.map((page) => (
                                        <li key={page.pageNumber} className="break-inside-avoid rounded-lg border border-slate-400 p-3" data-testid={`worksheet-story-page-${page.pageNumber}`}>
                                            <p className="text-xs font-black uppercase tracking-wide text-slate-600">
                                                {fill(copy.storyPage, { number: String(page.pageNumber) })} · {page.title}{isZh && page.titleZh ? ` · ${page.titleZh}` : ''}
                                            </p>
                                            <p className="mt-1 text-sm leading-7 text-slate-900">{page.paragraph}</p>
                                        </li>
                                    ))}
                                </ol>
                            </section>
                        )}

                        <section aria-labelledby={itemsHeadingId} className="mt-5" data-testid="worksheet-items">
                            <h3 id={itemsHeadingId} className="text-base font-black text-slate-900">{copy.itemsHeading}</h3>
                            <ol className="mt-2 space-y-4">
                                {studentItems.map((studentItem) => <StudentItemRow key={studentItem.id} item={studentItem} copy={copy} />)}
                            </ol>
                        </section>

                        {showKey && (
                            <section aria-labelledby={keyHeadingId} className="mt-6 print:break-before-page print:mt-0" data-testid="worksheet-answer-key">
                                <div className="rounded-lg border-2 border-slate-900 p-3">
                                    <h3 id={keyHeadingId} className="text-lg font-black text-slate-900">{copy.answerKeyTitle}</h3>
                                    <p className="mt-1 text-xs font-bold text-slate-700">{copy.answerKeyWarning}</p>
                                </div>
                                <ol className="mt-3 space-y-3">
                                    {answerKey.map((answer) => {
                                        const gremlin = getGremlin(answer.gremlinId);
                                        const studentItem = studentItems[answer.number - 1];
                                        return (
                                            <li key={answer.id} className="break-inside-avoid rounded-lg border border-slate-400 p-3" data-testid={`worksheet-answer-${answer.id}`}>
                                                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                                    <span className="text-sm font-black tabular-nums text-slate-900">{answer.number}.</span>
                                                    <span className="text-sm font-black text-slate-900">{copy.answerLabel}: {answer.correctAnswer}</span>
                                                    {studentItem && (
                                                        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                                                            {objectiveTitle(studentItem.objectiveId, language)} · {studentItem.interactionKind}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="mt-1 text-sm leading-6 text-slate-900">{answer.explanation}</p>
                                                {gremlin && <p className="mt-1 text-xs font-bold text-slate-700">{copy.gremlinLabel}: {gremlinName(gremlin, language)}</p>}
                                                {answer.topTrapTip && (
                                                    <p className="mt-1 text-xs leading-5 text-slate-700">
                                                        <span className="font-black">{copy.trapTipLabel}</span> {answer.topTrapTip}
                                                    </p>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ol>
                                <p className="mt-4 border-t border-slate-400 pt-2 text-[11px] leading-5 text-slate-600">
                                    <ShieldCheck className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                                    {copy.privacyNote}
                                </p>
                            </section>
                        )}
                    </article>
                </div>
            </div>
        </div>,
        document.body
    );
}
