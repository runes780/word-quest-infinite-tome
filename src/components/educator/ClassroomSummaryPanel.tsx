'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Bug, FileJson, FileSpreadsheet, FileUp, FlaskConical, Printer, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import { SEAT_CHANGED_EVENT, db, type LearningEvent } from '@/db/db';
import {
    SANDBOX_STATE_CHANGED_EVENT,
    SYNTHETIC_DEMO_STAMP_EN,
    SYNTHETIC_DEMO_STAMP_ZH,
    clearSandboxSyntheticReceipts,
    getSandboxSyntheticReceipts
} from '@/lib/data/evaluatorSandbox';
import {
    aggregateClassroomReceipts,
    buildClassroomReceipt,
    formatLessonFocus,
    parseClassroomReceiptJson,
    serializeClassroomReceipt,
    type ClassroomReceipt
} from '@/lib/data/classroomReceipt';
import { COHORT_MIN_RECEIPTS, buildAnonymousCohortExport, cohortExportFileName } from '@/lib/data/researchCohortExport';
import { getActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { getGremlin, gremlinName } from '@/lib/data/gremlins';
import { objectiveTitle } from '@/lib/data/learningObjectives';

interface ClassroomSummaryPanelProps {
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /** Builds this device's receipt from local evidence; defaults to a local IndexedDB read. */
    onBuildLocalReceipt?: () => Promise<ClassroomReceipt | null> | ClassroomReceipt | null;
}

interface LoadedFile {
    name: string;
    receipt?: ClassroomReceipt;
    error?: string;
}

/** Default receipt builder: local learning events only, never leaves the device. `now` is injectable for deterministic tests. */
export async function buildLocalClassroomReceipt(options: { now?: number } = {}): Promise<ClassroomReceipt> {
    let events: LearningEvent[] = [];
    try {
        events = await db.learningEvents.toArray();
    } catch (error) {
        console.error(error);
    }
    return buildClassroomReceipt({ events, packId: getActiveUnitPack()?.packId ?? null, now: options.now ?? Date.now() });
}

function readFileAsText(file: File): Promise<string> {
    if (typeof file.text === 'function') return file.text();
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error || new Error('Could not read file'));
        reader.readAsText(file);
    });
}

const COHORT_EXPORT_MIME: Record<'csv' | 'jsonl', string> = {
    csv: 'text/csv;charset=utf-8',
    jsonl: 'application/x-ndjson;charset=utf-8'
};

/** Research & Pilot Cohort Export (Classroom Ecosystem V4 / R09): outline buttons, ≥44px, AA on the light dashboard surface. */
const COHORT_BUTTON_CLASS = 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-primary bg-background px-4 py-2 text-sm font-bold text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-50';

function triggerDownload(fileName: string, content: string, mimeType: string = 'application/json'): boolean {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function' || typeof document === 'undefined') return false;
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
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

/** Colour + text: emerald ≥ 80%, amber ≥ 60%, warm red below; never colour alone. */
function accuracyTone(accuracy: number | null): string {
    if (accuracy === null) return 'bg-secondary text-slate-600';
    if (accuracy >= 0.8) return 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200';
    if (accuracy >= 0.6) return 'bg-amber-500/20 text-amber-800 dark:text-amber-200';
    return 'bg-rose-500/15 text-rose-800 dark:text-rose-200';
}

export function ClassroomSummaryPanel({ t, language = 'en', onBuildLocalReceipt = buildLocalClassroomReceipt }: ClassroomSummaryPanelProps) {
    const copy = t.classroom;
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [receipts, setReceipts] = useState<ClassroomReceipt[]>(() => getSandboxSyntheticReceipts());
    const [syntheticSandboxLoaded, setSyntheticSandboxLoaded] = useState<boolean>(() => getSandboxSyntheticReceipts().length > 0);
    const [fileReports, setFileReports] = useState<LoadedFile[]>([]);
    const [dragOver, setDragOver] = useState(false);
    const [confirmed, setConfirmed] = useState(false);
    const [exportMessage, setExportMessage] = useState<{ kind: 'ready' | 'empty'; text: string } | null>(null);
    const [manualJson, setManualJson] = useState<string | null>(null);
    const [cohortMessage, setCohortMessage] = useState<{ kind: 'ready' | 'empty'; text: string } | null>(null);
    const [cohortManual, setCohortManual] = useState<{ fileName: string; content: string } | null>(null);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const syncSandboxReceipts = () => {
            const next = getSandboxSyntheticReceipts();
            if (next.length > 0) {
                setReceipts(next);
                setSyntheticSandboxLoaded(true);
            } else {
                setSyntheticSandboxLoaded((wasSynthetic) => {
                    if (wasSynthetic) setReceipts([]);
                    return false;
                });
            }
        };
        window.addEventListener(SANDBOX_STATE_CHANGED_EVENT, syncSandboxReceipts);
        window.addEventListener(SEAT_CHANGED_EVENT, syncSandboxReceipts);
        return () => {
            window.removeEventListener(SANDBOX_STATE_CHANGED_EVENT, syncSandboxReceipts);
            window.removeEventListener(SEAT_CHANGED_EVENT, syncSandboxReceipts);
        };
    }, []);

    const aggregate = useMemo(() => aggregateClassroomReceipts(receipts), [receipts]);
    const focus = useMemo(() => formatLessonFocus(aggregate, language), [aggregate, language]);
    /** Pure allowlisted cohort table (IRB-ready CSV / JSONL). Small-N suppression lives in the builder, never in the UI. */
    const cohortExport = useMemo(
        () => buildAnonymousCohortExport(receipts, { dataOrigin: syntheticSandboxLoaded ? 'synthetic-simulation' : 'real-pilot-anonymous' }),
        [receipts, syntheticSandboxLoaded]
    );
    const cohortUnlocked = receipts.length >= COHORT_MIN_RECEIPTS;
    const cohortStatus = cohortUnlocked
        ? copy.cohort.ready
            .replace('{count}', String(receipts.length))
            .replace('{min}', String(COHORT_MIN_RECEIPTS))
            .replace('{withheld}', String(cohortExport.withheldRowCount))
        : copy.cohort.locked
            .replace('{min}', String(COHORT_MIN_RECEIPTS))
            .replace('{count}', String(receipts.length));

    const ingestFiles = async (files: FileList | File[]) => {
        const list = Array.from(files);
        const reports: LoadedFile[] = [];
        const accepted: ClassroomReceipt[] = [];
        for (const file of list) {
            let report: LoadedFile = { name: file.name };
            try {
                const text = await readFileAsText(file);
                const parsed = parseClassroomReceiptJson(text);
                if (parsed.receipt) {
                    accepted.push(parsed.receipt);
                    report = { name: file.name, receipt: parsed.receipt };
                } else {
                    report = { name: file.name, error: parsed.error ?? 'invalid-receipt' };
                }
            } catch (error) {
                console.error(error);
                report = { name: file.name, error: 'invalid-json' };
            }
            reports.push(report);
        }
        setFileReports((previous) => [...previous, ...reports]);
        setReceipts((previous) => [...previous, ...accepted]);
    };

    const handleDrop = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setDragOver(false);
        if (event.dataTransfer.files?.length) void ingestFiles(event.dataTransfer.files);
    };

    const handleExport = async () => {
        if (!confirmed) return;
        const receipt = await onBuildLocalReceipt();
        if (!receipt || receipt.totalAttempts === 0) {
            setExportMessage({ kind: 'empty', text: copy.exportEmpty });
            return;
        }
        const json = serializeClassroomReceipt(receipt);
        const fileName = `classroom-receipt-${receipt.dateBucket}.json`;
        const downloaded = triggerDownload(fileName, json);
        setManualJson(downloaded ? null : json);
        if (downloaded) setExportMessage({ kind: 'ready', text: copy.exportReady.replace('{date}', receipt.dateBucket) });
    };

    const handleCohortExport = (kind: 'csv' | 'jsonl') => {
        const fileName = cohortExportFileName(cohortExport, kind);
        if (!cohortExport.eligible || cohortExport.rows.length === 0) {
            setCohortManual(null);
            setCohortMessage({ kind: 'empty', text: copy.cohort.noRows.replace('{min}', String(COHORT_MIN_RECEIPTS)) });
            return;
        }
        const content = kind === 'csv' ? cohortExport.csv : cohortExport.jsonl;
        const downloaded = triggerDownload(fileName, content, COHORT_EXPORT_MIME[kind]);
        setCohortManual(downloaded ? null : { fileName, content });
        if (downloaded) {
            setCohortMessage({
                kind: 'ready',
                text: copy.cohort.exported
                    .replace('{rows}', String(cohortExport.rows.length))
                    .replace('{withheld}', String(cohortExport.withheldRowCount))
                    .replace('{file}', fileName)
            });
        }
    };

    const handleClearSynthetic = () => {
        clearSandboxSyntheticReceipts();
        setReceipts([]);
        setSyntheticSandboxLoaded(false);
        setCohortMessage(null);
        setCohortManual(null);
    };

    return (
        <section className="space-y-4" aria-labelledby="classroom-summary-heading" data-testid="classroom-summary">
            <div>
                <h2 id="classroom-summary-heading" className="text-xl font-black text-foreground">{copy.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{copy.subtitle}</p>
            </div>

            {syntheticSandboxLoaded && (
                <div
                    role="status"
                    data-testid="classroom-synthetic-banner"
                    className="flex flex-col gap-3 rounded-2xl border-2 border-amber-700/40 bg-amber-50 p-3.5 text-amber-950 sm:flex-row sm:items-center sm:justify-between"
                >
                    <div className="min-w-0 flex-1">
                        <p className="inline-flex items-center gap-1.5 text-xs font-black tracking-wide uppercase">
                            <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{language === 'zh' ? SYNTHETIC_DEMO_STAMP_ZH : SYNTHETIC_DEMO_STAMP_EN}</span>
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-amber-900">
                            {language === 'zh'
                                ? '当前显示的 12 份回执来自评测沙箱的合成示例；队列导出将强制标记 dataOrigin=synthetic-simulation。'
                                : 'These 12 receipts come from the Evaluator Sandbox. Cohort exports are stamped dataOrigin=synthetic-simulation.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleClearSynthetic}
                        data-testid="classroom-clear-synthetic"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-800/40 bg-white px-3.5 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{language === 'zh' ? '清除合成回执' : 'Clear Synthetic Receipts'}</span>
                    </button>
                </div>
            )}

            <div
                role="group"
                aria-label={copy.title}
                className={cn(
                    'rounded-2xl border-2 border-dashed p-4 text-center transition-colors',
                    dragOver ? 'border-primary bg-primary/10' : 'border-border bg-background/40'
                )}
                onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                data-testid="classroom-dropzone"
            >
                <Upload className="mx-auto h-6 w-6 text-primary" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-foreground">
                    {copy.dropHint}{' '}
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[44px] rounded-lg px-1 text-primary underline hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        data-testid="classroom-choose-files"
                    >
                        {copy.chooseFiles}
                    </button>
                </p>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    multiple
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    data-testid="classroom-file-input"
                    onChange={(event) => {
                        // Copy the File objects first: clearing `value` empties the live FileList.
                        const files = Array.from(event.target.files ?? []);
                        event.target.value = '';
                        if (files.length > 0) void ingestFiles(files);
                    }}
                />
                {receipts.length > 0 && (
                    <p role="status" className="mt-2 text-sm font-bold text-emerald-700 dark:text-emerald-300" data-testid="classroom-loaded">
                        {copy.loaded.replace('{count}', String(receipts.length)).replace('{plural}', receipts.length === 1 ? '' : 's')}
                    </p>
                )}
                {fileReports.filter((report) => report.error).map((report) => (
                    <p key={`${report.name}-${report.error}`} role="alert" className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300" data-testid="classroom-invalid-file">
                        {copy.invalidFile.replace('{name}', report.name).replace('{reason}', report.error ?? 'invalid-receipt')}
                    </p>
                ))}
            </div>

            {receipts.length === 0 ? (
                <p className="text-sm text-slate-600" data-testid="classroom-empty">{copy.empty}</p>
            ) : (
                <>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
                        <span data-testid="classroom-receipts-count">
                            {copy.receiptsCount
                                .replace('{count}', String(aggregate.receiptCount))
                                .replace('{attempts}', String(aggregate.totalAttempts))
                                .replace('{days}', String(aggregate.dateBuckets.length))
                                .replace('{plural}', aggregate.dateBuckets.length === 1 ? '' : 's')}
                        </span>
                        <span data-testid="classroom-hint-rate">
                            {aggregate.hintRate === null
                                ? copy.hintRateHidden
                                : copy.hintRate.replace('{rate}', `${Math.round(aggregate.hintRate * 100)}%`)}
                        </span>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-border" role="region" aria-label={copy.heatmapTitle} tabIndex={0} data-print-brief="true">
                        <table className="w-full min-w-[36rem] border-collapse text-sm" role="table" aria-describedby="classroom-hidden-note">
                            <caption className="sr-only">{copy.heatmapTitle}</caption>
                            <thead>
                                <tr className="bg-secondary/60 text-left text-[11px] font-black uppercase tracking-wide text-slate-600">
                                    <th scope="col" className="px-3 py-2">{copy.columns.objective}</th>
                                    <th scope="col" className="px-3 py-2 text-right">{copy.columns.supported}</th>
                                    <th scope="col" className="px-3 py-2 text-right">{copy.columns.independent}</th>
                                    <th scope="col" className="px-3 py-2 text-right">{copy.columns.delayed}</th>
                                    <th scope="col" className="px-3 py-2 text-right">{copy.columns.transfer}</th>
                                    <th scope="col" className="px-3 py-2 text-right">{copy.columns.accuracy}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {aggregate.objectives.map((entry) => (
                                    <tr key={entry.objectiveId} className="border-t border-border/60" data-testid={`classroom-row-${entry.objectiveId}`}>
                                        <th scope="row" className="px-3 py-2 text-left font-bold text-foreground">{objectiveTitle(entry.objectiveId, language)}</th>
                                        <td className="px-3 py-2 text-right tabular-nums">{entry.supported}</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{entry.independent}</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{entry.delayed}</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{entry.transfer}</td>
                                        <td className={cn('px-3 py-2 text-right font-black tabular-nums', accuracyTone(entry.accuracy))} data-testid={`classroom-accuracy-${entry.objectiveId}`}>
                                            {entry.accuracy === null ? (
                                                <>
                                                    <span aria-hidden="true">{copy.hidden}</span>
                                                    <span className="sr-only">{copy.hiddenLabel}</span>
                                                </>
                                            ) : `${Math.round(entry.accuracy * 100)}%`}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <p id="classroom-hidden-note" className="sr-only">{copy.hiddenLabel}</p>
                    </div>

                    <div data-print-brief="true">
                        <h3 className="text-xs font-black uppercase tracking-wide text-primary">{copy.gremlinsTitle}</h3>
                        {aggregate.topGremlins.length === 0 ? (
                            <p className="text-sm text-slate-600">{copy.noGremlins}</p>
                        ) : (
                            <ul className="mt-1 flex flex-wrap gap-2">
                                {aggregate.topGremlins.map((entry) => {
                                    const profile = getGremlin(entry.gremlinId);
                                    return (
                                        <li key={entry.gremlinId} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-3 py-1 text-xs font-bold" data-testid={`classroom-gremlin-${entry.gremlinId}`}>
                                            <Bug className="h-3.5 w-3.5" style={{ color: profile?.accent.hex }} aria-hidden="true" />
                                            {profile ? gremlinName(profile, language) : entry.gremlinId} · {entry.count}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>

                    <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4" data-print-brief="true" data-testid="classroom-focus">
                        <h3 className="text-xs font-black uppercase tracking-wide text-primary">{copy.focusTitle}</h3>
                        <p className="mt-1 text-sm font-medium leading-relaxed text-foreground">{focus}</p>
                    </div>

                    <button
                        type="button"
                        onClick={() => { if (typeof window !== 'undefined') window.print(); }}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-border px-4 py-2 text-sm font-bold text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        data-testid="classroom-print"
                    >
                        <Printer className="h-4 w-4" aria-hidden="true" />
                        {copy.printBrief}
                    </button>
                </>
            )}

            <section
                role="region"
                aria-labelledby="cohort-research-export-heading"
                className="min-w-0 rounded-2xl border border-border bg-secondary/20 p-4"
                data-export-private="true"
                data-testid="cohort-research-export"
            >
                <h3 id="cohort-research-export-heading" className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-foreground">
                    <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {copy.cohort.title}
                </h3>
                <p className="mt-1 break-words text-sm leading-relaxed text-slate-600">{copy.cohort.hint}</p>
                <p
                    role="status"
                    className="mt-2 text-sm font-semibold text-foreground"
                    data-testid="cohort-research-export-status"
                >
                    {cohortStatus}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => handleCohortExport('csv')}
                        disabled={!cohortUnlocked}
                        data-export-private="true"
                        data-testid="export-cohort-csv"
                        className={COHORT_BUTTON_CLASS}
                    >
                        <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                        {copy.cohort.exportCsv}
                    </button>
                    <button
                        type="button"
                        onClick={() => handleCohortExport('jsonl')}
                        disabled={!cohortUnlocked}
                        data-export-private="true"
                        data-testid="export-cohort-jsonl"
                        className={COHORT_BUTTON_CLASS}
                    >
                        <FileJson className="h-4 w-4" aria-hidden="true" />
                        {copy.cohort.exportJsonl}
                    </button>
                </div>
                <p className="mt-2 flex items-start gap-1 text-xs leading-relaxed text-slate-600" data-testid="cohort-research-export-reminder">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{copy.cohort.reminder}</span>
                </p>
                {cohortMessage && (
                    <p
                        role={cohortMessage.kind === 'empty' ? 'alert' : 'status'}
                        className={cn('mt-2 break-words text-sm font-semibold', cohortMessage.kind === 'empty' ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300')}
                        data-testid="cohort-export-message"
                    >
                        {cohortMessage.text}
                    </p>
                )}
                {cohortManual && (
                    <label className="mt-2 block text-xs font-black uppercase tracking-wide text-slate-600">
                        {copy.cohort.copyFallback.replace('{file}', cohortManual.fileName)}
                        <textarea
                            readOnly
                            value={cohortManual.content}
                            rows={6}
                            className="mt-1 w-full min-w-0 rounded-xl border border-border bg-background p-2 font-mono text-[11px] text-foreground"
                            data-testid="cohort-export-manual"
                        />
                    </label>
                )}
            </section>

            <div className="rounded-2xl border border-border bg-secondary/20 p-4" data-export-private="true" data-testid="classroom-export">
                <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-foreground">
                    <FileUp className="h-4 w-4" aria-hidden="true" />
                    {copy.exportTitle}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{copy.exportHint}</p>
                <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm font-semibold text-foreground">
                    <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(event) => { setConfirmed(event.target.checked); setExportMessage(null); setManualJson(null); }}
                        aria-describedby="classroom-export-note"
                        className="mt-1 h-5 w-5 shrink-0 accent-primary"
                        data-testid="classroom-confirm"
                    />
                    <span>{copy.exportConfirm}</span>
                </label>
                <p id="classroom-export-note" className="mt-2 flex items-center gap-1 text-xs text-slate-600">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {copy.exportPrivateNote}
                </p>
                <button
                    type="button"
                    onClick={() => void handleExport()}
                    disabled={!confirmed}
                    data-export-private="true"
                    data-testid="classroom-export-button"
                    className="mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-black uppercase tracking-wide text-primary-foreground shadow hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-50"
                >
                    <FileUp className="h-4 w-4" aria-hidden="true" />
                    {copy.exportButton}
                </button>
                {exportMessage && (
                    <p
                        role={exportMessage.kind === 'empty' ? 'alert' : 'status'}
                        className={cn('mt-2 text-sm font-semibold', exportMessage.kind === 'empty' ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300')}
                        data-testid="classroom-export-message"
                    >
                        {exportMessage.text}
                    </p>
                )}
                {manualJson && (
                    <label className="mt-2 block text-xs font-black uppercase tracking-wide text-slate-600">
                        {copy.exportButton}
                        <textarea readOnly value={manualJson} rows={6} className="mt-1 w-full rounded-xl border border-border bg-background p-2 font-mono text-[11px] text-foreground" data-testid="classroom-manual-json" />
                    </label>
                )}
            </div>
        </section>
    );
}
