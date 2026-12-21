'use client';

/**
 * Pack Interop Panel · Open Pedagogy Standards V5 / S02.
 *
 * The Pack Studio's bridge to spreadsheets and Anki. One card, two strips:
 *
 *  - **Export strip** (always shown): `Export CSV (.csv)` and `Export Anki Deck (.tsv)` for the current
 *    selection — exactly the items a `.wqpack.json` download would carry — through the pure, formula-
 *    neutralising exporters in `packInterop.ts`. Both buttons are ≥ 44px, honestly disabled below
 *    `MIN_PACK_ITEMS`, and fall back to a selectable read-only textarea when the browser cannot start a
 *    download (jsdom, some kiosk browsers), exactly like the studio's own `.wqpack.json` fallback.
 *    A caption states what travels: curriculum items only, never student records.
 *  - **Import card** (shown on the `'imported'` source): a labelled file input (`.csv`, `.tsv`, `.txt`), a
 *    labelled paste `<textarea>`, a 1-click **Load Synthetic Sample CSV**, and **Import into Studio as
 *    Practice Draft**. Pressing it runs `importPackFromText` (auto-detected) and hands the verdict to
 *    the studio through `onImportReady`; the panel never stores the text, the result, or the items.
 *    A live `role="alert"` names the exact e-mail address or phone number that refused an import, lists
 *    validation errors and the rows that need a fix; a polite `role="status"` confirms a successful
 *    import, repeats that every item starts as practice · educator-edited, and still needs sign-off.
 *
 * Privacy: everything stays on the device — no network, no AI, no persistence. The whole card is
 * `data-export-private="true"`, the file input and textarea are marked too, and a reminder sits under
 * the textarea.
 *
 * Accessibility: every control has its visible text as its accessible name (WCAG 2.5.3), the textarea
 * and file input are labelled in words and described by the reminder, every target is ≥ 44px, text
 * nodes carry their language, and `min-w-0` / `max-w-full` / `break-words` / `flex-wrap` keep the card
 * inside a 375px viewport. Colour follows `PassageDraftPanel`: the always-light educator card, with
 * light-surface ink (`text-slate-600`, `text-slate-700`, `text-emerald-700`, `text-amber-800`,
 * `text-red-700`) placed directly on it so every ratio is ≥ 4.5:1 and nothing changes under `.dark`.
 */

import { useId, useMemo, useState, type ChangeEvent } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Layers, ShieldAlert, ShieldCheck, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import {
    MAX_INTEROP_CHARS,
    SYNTHETIC_SAMPLE_CSV,
    SYNTHETIC_SAMPLE_TITLE,
    SYNTHETIC_SAMPLE_TITLE_ZH,
    exportPackToAnkiTsv,
    exportPackToCsv,
    importPackFromText,
    type PackInteropImportResult
} from '@/lib/data/packInterop';
import { MIN_PACK_ITEMS, type UnitPackItem } from '@/lib/data/unitPack';

interface PackInteropPanelProps {
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /** Export: the enabled items exactly as an export would carry them (edits and approvals applied). */
    exportItems: readonly UnitPackItem[];
    /** Export: the pack title and id; the id names the files. */
    title: string;
    packId: string;
    /** Import: the text, owned by the studio so it survives a source switch. */
    importText: string;
    onImportTextChange: (text: string) => void;
    /** Import: the studio's last import verdict — exactly what `onImportReady` last handed over. */
    result: PackInteropImportResult | null;
    /**
     * Import: called on every Import press with the engine's verdict (never thrown). `ok === true` carries
     * the items; `ok === false` carries none. `suggestedTitle` is offered only while the textarea holds the
     * synthetic sample or a chosen file verbatim.
     */
    onImportReady: (result: PackInteropImportResult, suggestedTitle?: string, suggestedTitleZh?: string) => void;
    /** Whether the import card is shown (the `'imported'` source is active). The export strip is always shown. */
    importActive: boolean;
    /** How many imported items the studio list currently holds; a quiet live count when provided. */
    currentCount?: number;
}

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';
/** The studio's own secondary-text colour, placed directly on the always-light educator card like its subtitle. */
const SECONDARY_TEXT = 'text-slate-600';
const MAX_TITLE_CHARS = 120;

/** Replaces every `{placeholder}` and leaves unknown ones as written. */
function fill(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
}

interface TextDownload {
    fileName: string;
    text: string;
    mime: string;
}

/** Streams a text file through an object URL; `false` when the browser cannot (jsdom, older kiosks), so the caller can offer a manual copy. */
function triggerTextDownload({ fileName, text, mime }: TextDownload): boolean {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function' || typeof document === 'undefined') return false;
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    if (typeof URL.revokeObjectURL === 'function') window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
}

async function readTextFile(file: File): Promise<string> {
    if (typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(reader.error ?? new Error('unreadable'));
        reader.readAsText(file);
    });
}

/** `my-pack_3.csv` → `My Pack 3`; a name without Latin letters is kept as written. Never longer than a pack title allows. */
export function titleFromFileName(fileName: string): string {
    const stem = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    const titled = stem.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
    return (titled || 'Imported Pack').slice(0, MAX_TITLE_CHARS);
}

type ExportKind = 'csv' | 'anki';

interface LastExport {
    kind: ExportKind;
    fileName: string;
    /** The exported text; compared with the live export so a stale fallback or status disappears once the selection changes. */
    text: string;
    downloaded: boolean;
}

export function PackInteropPanel({ t, language = 'en', exportItems, title, packId, importText, onImportTextChange, result, onImportReady, importActive, currentCount }: PackInteropPanelProps) {
    const copy = t.educatorStudio.interop;
    const isZh = language === 'zh';
    const lang = isZh ? 'zh-CN' : 'en';
    const headingId = useId();
    const exportHeadingId = useId();
    const importHeadingId = useId();
    const fileId = useId();
    const textareaId = useId();
    const reminderId = useId();
    const errorId = useId();
    const statusId = useId();

    // Presentational state only: which file was loaded (for the status line and a title suggestion) and the
    // last export (for the manual-copy fallback). Both are keyed to the text they belong to, so a new
    // selection or a new import clears them without the studio knowing.
    const [loadedFile, setLoadedFile] = useState<{ name: string; text: string } | null>(null);
    const [fileError, setFileError] = useState(false);
    const [lastExport, setLastExport] = useState<LastExport | null>(null);

    const csvExport = useMemo(() => exportPackToCsv({ packId, title, items: [...exportItems] }), [packId, title, exportItems]);
    const ankiExport = useMemo(() => exportPackToAnkiTsv({ packId, title, items: [...exportItems] }), [packId, title, exportItems]);
    const exportReady = exportItems.length >= MIN_PACK_ITEMS;
    // The "downloaded" line and the manual-copy textarea belong to the export that produced them; once the
    // selection changes they no longer describe anything true, so they disappear.
    const freshExport = lastExport && lastExport.text === (lastExport.kind === 'csv' ? csvExport.csv : ankiExport.tsv) ? lastExport : null;

    const fileMatchesText = loadedFile !== null && loadedFile.text === importText;
    const sampleLoaded = importText === SYNTHETIC_SAMPLE_CSV;

    const runExport = (kind: ExportKind) => {
        const fileName = kind === 'csv' ? csvExport.fileName : ankiExport.fileName;
        const text = kind === 'csv' ? csvExport.csv : ankiExport.tsv;
        const downloaded = triggerTextDownload({ fileName, text, mime: kind === 'csv' ? 'text/csv;charset=utf-8' : 'text/tab-separated-values;charset=utf-8' });
        setLastExport({ kind, fileName, text, downloaded });
    };

    const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const input = event.target;
        const file = input.files?.[0];
        // Allow choosing the same file twice in a row.
        input.value = '';
        if (!file) return;
        try {
            const text = await readTextFile(file);
            setFileError(false);
            setLoadedFile({ name: file.name, text });
            onImportTextChange(text);
        } catch {
            setFileError(true);
            setLoadedFile(null);
        }
    };

    const submitImport = () => {
        const next = importPackFromText(importText, 'auto');
        if (next.ok && sampleLoaded) onImportReady(next, SYNTHETIC_SAMPLE_TITLE, SYNTHETIC_SAMPLE_TITLE_ZH);
        else if (next.ok && fileMatchesText && loadedFile) onImportReady(next, titleFromFileName(loadedFile.name));
        else onImportReady(next);
    };

    const formatLabel = (format: PackInteropImportResult['detectedFormat']): string => (format ? copy.formatLabels[format] ?? format : '');
    const warnings = result ? (isZh ? result.warningsZh : result.warnings) : [];
    const errors = result ? (isZh ? result.errorsZh : result.errors) : [];
    const privacyMessage = result?.privacyWarning ? (isZh ? result.privacyWarning.messageZh : result.privacyWarning.message) : '';
    const rejectedRows = result?.rejectedRows ?? [];

    const renderRejected = () => rejectedRows.length > 0 && (
        <div className="mt-2 min-w-0" data-testid="interop-rejected-rows">
            <p lang={lang} className="min-w-0 break-words text-xs font-black uppercase tracking-wide text-amber-800">{copy.rejectedTitle}</p>
            <ul className="mt-1 list-disc pl-5">
                {rejectedRows.map((row) => (
                    <li key={`${row.row}-${row.reason}-${row.itemId ?? ''}`} lang={lang} className="min-w-0 break-words" data-testid={`interop-rejected-row-${row.row}`}>
                        <span className="font-bold">{fill(copy.rowLabel, { row: String(row.row) })}</span>
                        {row.itemId ? ` · ${row.itemId}` : ''}: {isZh ? row.messageZh : row.message}
                    </li>
                ))}
            </ul>
        </div>
    );

    return (
        <section
            aria-labelledby={headingId}
            data-export-private="true"
            data-testid="pack-interop-panel"
            className="min-w-0 max-w-full rounded-2xl border-2 border-primary/30 bg-slate-100/40 p-3 sm:p-4"
        >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <h3 id={headingId} className="min-w-0 break-words text-xs font-black uppercase tracking-wide text-primary">
                    {copy.title}
                </h3>
                <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-primary">
                    <FileSpreadsheet className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span lang={lang} className="min-w-0 break-words">{copy.badge}</span>
                </span>
            </div>
            <p className={cn('mt-1 break-words text-sm leading-relaxed', SECONDARY_TEXT)}>
                <span lang={lang}>{copy.subtitle}</span>
            </p>

            {/* Export strip: the current selection as RFC 4180 CSV or an Anki 2.1.54+ deck, lesson content only. */}
            <div role="group" aria-labelledby={exportHeadingId} className="mt-3 min-w-0" data-testid="interop-export-strip">
                <p id={exportHeadingId} className={cn('text-xs font-black uppercase tracking-wide', SECONDARY_TEXT)}>{copy.exportLabel}</p>
                <div className="mt-1 flex min-w-0 flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => runExport('csv')}
                        disabled={!exportReady}
                        data-testid="interop-export-csv"
                        className={cn('inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border-2 border-border bg-background px-4 py-2 text-left text-sm font-black text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50', FOCUS_RING)}
                    >
                        <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span lang={lang} className="min-w-0 break-words">{copy.exportCsv}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => runExport('anki')}
                        disabled={!exportReady}
                        data-testid="interop-export-anki"
                        className={cn('inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border-2 border-border bg-background px-4 py-2 text-left text-sm font-black text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50', FOCUS_RING)}
                    >
                        <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span lang={lang} className="min-w-0 break-words">{copy.exportAnki}</span>
                    </button>
                </div>
                <p className={cn('mt-1.5 flex min-w-0 items-start gap-1.5 text-xs font-semibold leading-relaxed', SECONDARY_TEXT)} data-testid="interop-export-privacy">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span lang={lang} className="min-w-0 break-words">{copy.exportPrivacy}</span>
                </p>
                {!exportReady && (
                    <p lang={lang} className={cn('mt-1 min-w-0 break-words text-xs font-semibold', SECONDARY_TEXT)} data-testid="interop-export-too-few">
                        {fill(copy.exportTooFew, { min: String(MIN_PACK_ITEMS) })}
                    </p>
                )}
                {freshExport?.downloaded && (
                    <p role="status" data-testid="interop-export-status" data-kind={freshExport.kind} data-file={freshExport.fileName} className="mt-1 min-w-0 break-words text-xs font-semibold text-emerald-700">
                        <span lang={lang}>{fill(copy.exportReady, { file: freshExport.fileName, count: String(freshExport.kind === 'csv' ? csvExport.rowCount : ankiExport.cardCount) })}</span>
                    </p>
                )}
                {freshExport && !freshExport.downloaded && (
                    <label className={cn('mt-2 block text-xs font-black uppercase tracking-wide', SECONDARY_TEXT)} data-testid="interop-export-manual">
                        <span lang={lang} className="min-w-0 break-words">{fill(copy.exportManual, { file: freshExport.fileName })}</span>
                        <textarea
                            readOnly
                            value={freshExport.text}
                            rows={6}
                            spellCheck={false}
                            data-export-private="true"
                            data-testid="interop-manual-export"
                            className={cn('mt-1 block min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-border bg-background p-2 font-mono text-[11px] leading-relaxed text-foreground', FOCUS_RING)}
                        />
                    </label>
                )}
            </div>

            {/* Import card: the 'imported' source. Every row becomes practice · educator-edited; a contact detail anywhere refuses the whole file. */}
            {importActive && (
                <div role="group" aria-labelledby={importHeadingId} className="mt-4 min-w-0 border-t border-border pt-4" data-testid="interop-import-card">
                    <h4 id={importHeadingId} className="min-w-0 break-words text-sm font-black text-foreground">{copy.importHeading}</h4>

                    <label htmlFor={fileId} className={cn('mt-3 block text-xs font-black uppercase tracking-wide', SECONDARY_TEXT)}>
                        {copy.fileLabel}
                        <input
                            id={fileId}
                            type="file"
                            accept=".csv,.tsv,.txt"
                            onChange={handleFile}
                            data-export-private="true"
                            data-testid="interop-import-file"
                            className={cn('mt-1 block min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground', FOCUS_RING)}
                        />
                    </label>
                    {fileMatchesText && loadedFile && (
                        <p role="status" data-testid="interop-file-status" className={cn('mt-1 min-w-0 break-words text-xs font-semibold text-slate-700')}>
                            <span lang={lang}>{fill(copy.fileLoaded, { name: loadedFile.name, count: String(loadedFile.text.length) })}</span>
                        </p>
                    )}
                    {fileError && (
                        <p role="alert" className="mt-1 min-w-0 break-words text-xs font-semibold text-red-700" data-testid="interop-file-error">
                            <span lang={lang}>{copy.fileUnreadable}</span>
                        </p>
                    )}

                    <label htmlFor={textareaId} className={cn('mt-3 block text-xs font-black uppercase tracking-wide', SECONDARY_TEXT)}>
                        {copy.inputLabel}
                        <textarea
                            id={textareaId}
                            value={importText}
                            onChange={(event) => onImportTextChange(event.target.value)}
                            rows={8}
                            maxLength={MAX_INTEROP_CHARS}
                            spellCheck={false}
                            autoComplete="off"
                            aria-describedby={reminderId}
                            data-export-private="true"
                            data-testid="interop-import-input"
                            className={cn('mt-1 block min-h-[44px] w-full min-w-0 max-w-full resize-y rounded-xl border border-border bg-background px-3 py-2 font-mono text-xs font-medium leading-relaxed text-foreground', FOCUS_RING)}
                        />
                    </label>
                    <p id={reminderId} className={cn('mt-1 flex min-w-0 items-start gap-1.5 text-xs font-semibold leading-relaxed', SECONDARY_TEXT)} data-testid="interop-import-privacy">
                        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span lang={lang} className="min-w-0 break-words">{copy.importPrivacy}</span>
                    </p>

                    <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => onImportTextChange(SYNTHETIC_SAMPLE_CSV)}
                            aria-pressed={sampleLoaded}
                            data-testid="interop-load-sample"
                            className={cn(
                                'inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border-2 px-4 py-2 text-left text-sm font-bold transition-colors',
                                FOCUS_RING,
                                sampleLoaded ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-secondary'
                            )}
                        >
                            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span lang={lang} className="min-w-0 break-words">{copy.loadSample}</span>
                        </button>
                        <button
                            type="button"
                            onClick={submitImport}
                            disabled={importText.trim() === ''}
                            data-testid="interop-import-submit"
                            className={cn('inline-flex min-h-[48px] max-w-full items-center gap-2 rounded-xl bg-primary px-5 py-2 text-left text-sm font-black uppercase tracking-wide text-primary-foreground shadow hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50', FOCUS_RING)}
                        >
                            <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span lang={lang} className="min-w-0 break-words">{copy.importButton}</span>
                        </button>
                        {typeof currentCount === 'number' && (
                            <span className={cn('min-w-0 break-words text-xs font-semibold tabular-nums', SECONDARY_TEXT)} data-testid="interop-import-current-count">
                                <span lang={lang}>{fill(copy.currentCount, { count: String(currentCount) })}</span>
                            </span>
                        )}
                    </div>

                    {result && !result.ok && (
                        <div
                            id={errorId}
                            role="alert"
                            data-testid="interop-import-error"
                            data-state="error"
                            className="mt-3 min-w-0 break-words rounded-xl border border-red-700/40 bg-red-50 p-3 text-sm font-semibold text-red-700"
                        >
                            {result.privacyWarning ? (
                                <div data-testid="interop-privacy-warning" data-reasons={result.privacyWarning.reasons.join(' ')} data-row={result.privacyWarning.row} data-field={result.privacyWarning.field} data-match={result.privacyWarning.match}>
                                    <p className="flex min-w-0 items-start gap-1.5 font-black">
                                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                        <span lang={lang} className="min-w-0 break-words">{copy.privacyTitle}</span>
                                    </p>
                                    <p lang={lang} className="mt-1 min-w-0 break-words" data-testid="interop-privacy-message">{privacyMessage}</p>
                                </div>
                            ) : (
                                <p className="flex min-w-0 items-start gap-1.5 font-black">
                                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                    <span lang={lang} className="min-w-0 break-words">{copy.errorTitle}</span>
                                </p>
                            )}
                            {!result.privacyWarning && errors.length > 0 && (
                                <ul className="mt-1 min-w-0 list-disc pl-5" data-testid="interop-import-errors">
                                    {errors.map((error, index) => <li key={`error-${index}`} lang={lang} className="min-w-0 break-words">{error}</li>)}
                                </ul>
                            )}
                            {renderRejected()}
                            {warnings.length > 0 && (
                                <div className="mt-2 min-w-0" data-testid="interop-import-warnings">
                                    <p lang={lang} className="min-w-0 break-words text-xs font-black uppercase tracking-wide">{copy.warningsTitle}</p>
                                    <ul className="mt-1 list-disc pl-5">
                                        {warnings.map((warning, index) => <li key={`warning-${index}`} lang={lang} className="min-w-0 break-words">{warning}</li>)}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}

                    {result?.ok && (
                        <div
                            id={statusId}
                            role="status"
                            data-testid="interop-import-status"
                            data-state="ready"
                            data-items={result.items.length}
                            data-format={result.detectedFormat ?? ''}
                            data-rejected={rejectedRows.length}
                            className="mt-3 min-w-0 break-words rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm font-semibold text-emerald-700"
                        >
                            <p className="flex min-w-0 items-start gap-1.5 font-black">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                <span lang={lang} className="min-w-0 break-words">
                                    {fill(copy.statusReady, { items: String(result.items.length), format: formatLabel(result.detectedFormat) })}
                                </span>
                            </p>
                            {rejectedRows.length > 0 && (
                                <p lang={lang} className="mt-1 min-w-0 break-words">{fill(copy.statusPartial, { rejected: String(rejectedRows.length) })}</p>
                            )}
                            {renderRejected()}
                            {warnings.length > 0 && (
                                <div className="mt-2 min-w-0" data-testid="interop-import-warnings">
                                    <p lang={lang} className="min-w-0 break-words text-xs font-black uppercase tracking-wide">{copy.warningsTitle}</p>
                                    <ul className="mt-1 list-disc pl-5">
                                        {warnings.map((warning, index) => <li key={`warning-${index}`} lang={lang} className="min-w-0 break-words">{warning}</li>)}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
