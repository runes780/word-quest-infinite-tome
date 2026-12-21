'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { BookOpenText, Bug, ClipboardCheck, Download, Ear, EyeOff, FileCheck2, FileSpreadsheet, Pencil, Printer, Puzzle, Search, ShieldCheck, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import {
    MIN_PACK_ITEMS,
    UnitPackValidationError,
    buildReviewedUnitPack,
    serializeUnitPack,
    type QuarantinedItem,
    type ReviewedUnitPack,
    type UnitPackItem
} from '@/lib/data/unitPack';
import type { ContentReviewerStatus } from '@/lib/data/learningEvidenceContract';
import { applyEducatorSignOffToItems, summarizePackSignOff } from '@/lib/data/educatorSignOff';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID } from '@/lib/data/goldenUnitPack';
import { STARTER_UNIT_PACKS, getStarterPackMeta } from '@/lib/data/starterUnitPacks';
import { getStoryChapterForPack } from '@/lib/data/storyChapter';
import { applyStudioItemDraft, buildPrintableWorksheet, type PrintableWorksheet, type StudioItemDraft } from '@/lib/data/printableWorksheet';
import { buildPackShareLink } from '@/lib/data/packShareBundle';
import type { PassageDraftResult } from '@/lib/data/passagePackDrafter';
import type { PackInteropImportResult } from '@/lib/data/packInterop';
import { StudioItemEditor } from './StudioItemEditor';
import { PrintableWorksheetModal } from './PrintableWorksheetModal';
import { PackSharePanel } from './PackSharePanel';
import { StudioCoverageMatrix } from './StudioCoverageMatrix';
import { EducatorSignOffModal } from './EducatorSignOffModal';
import { PassageDraftPanel } from './PassageDraftPanel';
import { PackInteropPanel } from './PackInteropPanel';
import { getContentReviewQueue, isMeasurementApproved } from '@/lib/data/contentReview';
import { gremlinForObjective, gremlinName, type GremlinProfile } from '@/lib/data/gremlins';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import type { CachedQuestion } from '@/db/db';

/**
 * `'golden'` is the built-in storybook library (Pedagogy V2 / P11, V3 / Q02): all four reviewed starter
 * chapters, with the Golden Pack as chapter 1 selected by default so the studio's original behaviour is
 * unchanged. `'reviews'` is the educator's own approved questions. `'passage'` (Classroom Ecosystem V4 /
 * R06) is the zero-AI Passage-to-Pack draft assistant: practice items a deterministic rule engine drafts
 * from a pasted passage, lifted into the same list so they are edited, signed off, shared, printed, and
 * exported exactly like any other source. `'imported'` (Open Pedagogy V5 / S02) is the safe CSV / Anki TSV
 * interop: rows a teacher brings in from a spreadsheet or a deck, forced to practice · educator-edited and
 * validated exactly like a `.wqpack.json` pack, lifted into that same list for the same downstream flows.
 */
type PackSource = 'golden' | 'reviews' | 'passage' | 'imported';

const SOURCE_ICON: Record<PackSource, typeof FileCheck2> = {
    golden: FileCheck2,
    reviews: ShieldCheck,
    passage: BookOpenText,
    imported: FileSpreadsheet
};

interface EducatorPackStudioProps {
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /** Lets the educator try the exact pack students will import (zero-key local session). */
    onLaunchSession?: (pack: ReviewedUnitPack) => void;
}

interface StudioItem {
    /** Stable id used for the toggle; the pack item keeps its own authored id. */
    key: string;
    item: UnitPackItem;
}

interface BuildResult {
    pack?: ReviewedUnitPack;
    errors: string[];
    warnings: string[];
    quarantined: QuarantinedItem[];
    /** Set when the browser cannot stream a download (e.g. jsdom): the JSON to copy manually. */
    manualJson?: string;
}

const PACK_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,63}$/;

export function slugifyPackId(title: string): string {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
    return PACK_ID_REGEX.test(slug) ? slug : 'teacher-pack';
}

/** Maps an approved cached question to a pack item; measurement roles are kept only when approved. */
export function cachedQuestionToPackItem(question: CachedQuestion, reviewerStatus: UnitPackItem['reviewerStatus']): Record<string, unknown> | undefined {
    if (question.type !== 'vocab' && question.type !== 'grammar' && question.type !== 'reading') return undefined;
    const correctAnswer = question.options?.[question.correct_index];
    if (!correctAnswer) return undefined;
    const measurementRole = question.assessmentRole === 'delayed-probe' || question.assessmentRole === 'transfer';
    const assessmentRole = measurementRole && isMeasurementApproved(reviewerStatus) ? question.assessmentRole : 'practice';
    return {
        id: `review-${question.id ?? question.question.length}`,
        type: question.type,
        question: question.question,
        options: question.options,
        correctIndex: question.correct_index,
        correctAnswer,
        explanation: question.explanation,
        hint: question.hint,
        skillTag: question.skillTag,
        difficulty: 'medium',
        questionMode: question.questionMode ?? 'choice',
        learningObjectiveId: question.learningObjectiveId,
        assessmentRole,
        transferDistance: assessmentRole === 'transfer' ? (question.transferDistance === 'far' ? 'far' : 'near') : undefined,
        probeStage: assessmentRole === 'delayed-probe' ? (question.probeStage === 'day-7' ? 'day-7' : 'day-1') : undefined,
        reviewerStatus,
        sourceContextSpan: question.sourceContextSpan,
        itemFamilyId: question.itemFamilyId,
        contextId: question.contextId,
        equivalenceGroup: question.equivalenceGroup
    };
}

/** `"{count} items"` → `"18 items"`; an unknown placeholder is left as written. */
function formatCount(template: string, count: number): string {
    return template.replace('{count}', String(count));
}

/** Replaces every `{placeholder}` in a translation template; unknown placeholders are left as written. */
function fillCopy(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
}

/** Own-property lookup, so an authored id such as `constructor` can never shadow an edit map entry. */
function editedItem(itemEdits: Record<string, UnitPackItem>, key: string): UnitPackItem | undefined {
    return Object.prototype.hasOwnProperty.call(itemEdits, key) ? itemEdits[key] : undefined;
}

function triggerDownload(fileName: string, json: string): boolean {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function' || typeof document === 'undefined') return false;
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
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

const KIND_LABEL: Record<string, { en: string; zh: string; icon: typeof Search }> = {
    'evidence-highlight': { en: 'Evidence Highlight', zh: '寻证高亮', icon: Search },
    'spot-fix': { en: 'Spot & Fix', zh: '排雷修复', icon: Wrench },
    'sentence-build': { en: 'Sentence Builder', zh: '语块组句', icon: Puzzle },
    'listen-first': { en: 'Listen First', zh: '听音先行', icon: Ear }
};

export function EducatorPackStudio({ t, language = 'en', onLaunchSession }: EducatorPackStudioProps) {
    const copy = t.educatorStudio;
    const isZh = language === 'zh';
    const titleInputId = useId();
    const titleZhInputId = useId();
    const gradeInputId = useId();

    const [source, setSource] = useState<PackSource>('golden');
    // Which built-in chapter the `'golden'` source shows; always one of STARTER_UNIT_PACKS (chapter 1 by default).
    const [starterPack, setStarterPack] = useState<ReviewedUnitPack>(GOLDEN_UNIT_PACK);
    const [disabledKeys, setDisabledKeys] = useState<Set<string>>(() => new Set());
    const [title, setTitle] = useState(GOLDEN_UNIT_PACK.title);
    const [titleZh, setTitleZh] = useState(GOLDEN_UNIT_PACK.titleZh ?? '');
    const [gradeBand, setGradeBand] = useState(GOLDEN_UNIT_PACK.gradeBand ?? 'upper-primary');
    const [reviewItems, setReviewItems] = useState<StudioItem[]>([]);
    const [reviewsStatus, setReviewsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    // Passage drafts (V4 / R06): the items the zero-AI drafter last produced for the `'passage'` source, keyed
    // `passage-<id>` so they never collide with chapter or review keys, plus the passage text and the engine result
    // they came from. All three live in studio memory only — the passage and the summary survive a source switch so
    // the panel and the list never disagree — and are replaced wholesale (with every toggle, edit, approval, and
    // build) each time a new draft is generated.
    const [draftItems, setDraftItems] = useState<StudioItem[]>([]);
    const [draftPassage, setDraftPassage] = useState('');
    const [draftResult, setDraftResult] = useState<PassageDraftResult | null>(null);
    // CSV / Anki interop (V5 / S02): the text and the last verdict live in studio memory only, exactly like the
    // passage drafter's, and the imported items are the `'imported'` source's list, keyed `imported-<id>` so they
    // never collide with chapter, review, or draft keys. A successful import replaces them wholesale (with every
    // toggle, edit, approval, and build); a refused import keeps the previous list and only shows its reason.
    const [importedItems, setImportedItems] = useState<StudioItem[]>([]);
    const [importText, setImportText] = useState('');
    const [importResult, setImportResult] = useState<PackInteropImportResult | null>(null);
    const [build, setBuild] = useState<BuildResult | null>(null);
    // Educator edits (P13), keyed by `StudioItem.key` so chapters and review items never collide; cleared with the chapter.
    const [itemEdits, setItemEdits] = useState<Record<string, UnitPackItem>>({});
    const [editingKey, setEditingKey] = useState<string | null>(null);
    const [worksheetOpen, setWorksheetOpen] = useState(false);
    const printButtonRef = useRef<HTMLButtonElement | null>(null);
    // Educator sign-off (V4 / R03): the keys the educator explicitly approved in the review queue. A pack is
    // stamped `educator-approved` only when every enabled item is in this set; nothing is ever auto-stamped.
    // Approvals belong to the current chapter or source and are cleared with them, and a saved edit to an
    // approved item removes it again so the new text is reviewed before it can be re-approved.
    const [approvedKeys, setApprovedKeys] = useState<Set<string>>(() => new Set());
    const [signOffOpen, setSignOffOpen] = useState(false);
    const signOffButtonRef = useRef<HTMLButtonElement | null>(null);
    // The item the sign-off queue handed to the editor; focused once the inline editor has mounted.
    const pendingEditFocusRef = useRef<string | null>(null);

    // Local approved questions are read lazily and never leave the device.
    useEffect(() => {
        let cancelled = false;
        getContentReviewQueue(100)
            .then((queue) => {
                if (cancelled) return;
                const items: StudioItem[] = [];
                queue.forEach(({ question, review }) => {
                    if (!review || !isMeasurementApproved(review.status)) return;
                    const raw = cachedQuestionToPackItem(question, review.status);
                    if (!raw) return;
                    // Shape-check here so the list only shows items the validator would accept.
                    const item = { ...raw, id: String(raw.id) } as unknown as UnitPackItem;
                    items.push({ key: `review-${question.id ?? items.length}`, item });
                });
                setReviewItems(items);
                setReviewsStatus('ready');
            })
            .catch(() => {
                if (!cancelled) setReviewsStatus('error');
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const starterItems = useMemo<StudioItem[]>(
        () => starterPack.items.map((item) => ({ key: `starter-${starterPack.packId}-${item.id}`, item })),
        [starterPack]
    );
    const baseItems = source === 'golden' ? starterItems : source === 'reviews' ? reviewItems : source === 'passage' ? draftItems : importedItems;
    // Every downstream consumer (export, playtest, worksheet) sees the educator's saved edits.
    const activeItems = useMemo<StudioItem[]>(
        () => baseItems.map((entry) => {
            const edited = editedItem(itemEdits, entry.key);
            return edited && edited !== entry.item ? { ...entry, item: edited } : entry;
        }),
        [baseItems, itemEdits]
    );
    const enabledItems = useMemo(() => activeItems.filter((entry) => !disabledKeys.has(entry.key)), [activeItems, disabledKeys]);
    // The Measurement Readiness Matrix (V3 / Q07) audits exactly what an export would carry.
    const selectedItems = useMemo<UnitPackItem[]>(() => enabledItems.map((entry) => entry.item), [enabledItems]);
    // Educator sign-off over the enabled items (V4 / R03): a live count, and the items exactly as an export
    // carries them (approved items stamped `educator-approved`, every other status untouched).
    const signOffSummary = useMemo(
        () => summarizePackSignOff(selectedItems, approvedKeys, (_item, index) => enabledItems[index].key),
        [selectedItems, enabledItems, approvedKeys]
    );
    const exportItems = useMemo<UnitPackItem[]>(() => applyEducatorSignOffToItems(enabledItems, approvedKeys), [enabledItems, approvedKeys]);
    // Honesty rule: only a fully approved selection exports as `educator-approved`. Anything else stays
    // `educator-edited`, because the educator assembled this selection and has not vouched for every item.
    const exportReviewerStatus: ContentReviewerStatus = signOffSummary.allApproved ? 'educator-approved' : 'educator-edited';
    // A built-in chapter is edited in place, so its chapter id names the draft; a custom pack (approved questions
    // or a passage draft) is identified by the slug its export would carry and sits beside the library.
    const coveragePackId = source === 'golden' ? starterPack.packId : slugifyPackId(title);

    const worksheet = useMemo<PrintableWorksheet>(
        () => buildPrintableWorksheet({
            title: title.trim() || 'Untitled pack',
            titleZh: titleZh.trim() || undefined,
            gradeBand: gradeBand.trim() || undefined,
            items: enabledItems.map((entry) => entry.item),
            // Only the built-in chapters own a story; a teacher's own questions print without one.
            chapter: source === 'golden' ? getStoryChapterForPack(starterPack.packId) : undefined,
            language
        }),
        [title, titleZh, gradeBand, enabledItems, source, starterPack, language]
    );

    /** Switching chapters is a fresh start: the new pack's own metadata, no stale toggles, edits, approvals, or build. */
    const selectStarterPack = (pack: ReviewedUnitPack) => {
        setStarterPack(pack);
        setTitle(pack.title);
        setTitleZh(pack.titleZh ?? '');
        setGradeBand(pack.gradeBand ?? 'upper-primary');
        setDisabledKeys(new Set());
        setItemEdits({});
        setEditingKey(null);
        setApprovedKeys(new Set());
        setSignOffOpen(false);
        setBuild(null);
    };

    /** Switching sources is a fresh start too: the source's own items stay, but no toggle, edit, approval, open editor, or build carries over. */
    const selectSource = (value: PackSource) => {
        setSource(value);
        setDisabledKeys(new Set());
        setItemEdits({});
        setEditingKey(null);
        setApprovedKeys(new Set());
        setSignOffOpen(false);
        setBuild(null);
    };

    /**
     * The draft panel's hand-off (V4 / R06): the engine's items become the `'passage'` source's list exactly as
     * returned (already validator-normalised and sign-off-audited), and generating a new draft is a clean slate —
     * every toggle, edit, approval, open editor, and stale build from the previous draft goes. A failed draft
     * carries no items, so the list empties instead of showing items that no longer match the passage. While the
     * textarea holds a synthetic sample exactly, the sample's bilingual title names the pack; otherwise the
     * title is the teacher's to set, like any other custom pack.
     */
    const handleDraftReady = (result: PassageDraftResult, suggestedTitle?: string, suggestedTitleZh?: string) => {
        setDraftResult(result);
        setDraftItems(result.items.map((item) => ({ key: `passage-${item.id}`, item })));
        setDisabledKeys(new Set());
        setItemEdits({});
        setEditingKey(null);
        setApprovedKeys(new Set());
        setSignOffOpen(false);
        setBuild(null);
        if (suggestedTitle) {
            setTitle(suggestedTitle);
            setTitleZh(suggestedTitleZh ?? '');
        }
    };

    /**
     * The interop panel's hand-off (V5 / S02): a successful import's items become the `'imported'` source's list exactly as
     * returned (already forced to practice · educator-edited, validator-normalised, and sign-off-audited), and it is a
     * clean slate — every toggle, edit, approval, open editor, and stale build from before goes. A refused import
     * (privacy block, validation failure) carries no items, so the previous imported list stays and the panel shows
     * the reason; the teacher never loses a working selection to a typo in a file. While the textarea holds the
     * synthetic sample or a chosen file verbatim, the sample's bilingual title or the file name names the pack; a
     * pasted import on a still-untouched built-in chapter title gets a plain "Imported Pack" instead of the chapter's.
     */
    const handleImportReady = (result: PackInteropImportResult, suggestedTitle?: string, suggestedTitleZh?: string) => {
        setImportResult(result);
        if (!result.ok) return;
        setImportedItems(result.items.map((item) => ({ key: `imported-${item.id}`, item })));
        setDisabledKeys(new Set());
        setItemEdits({});
        setEditingKey(null);
        setApprovedKeys(new Set());
        setSignOffOpen(false);
        setBuild(null);
        if (suggestedTitle) {
            setTitle(suggestedTitle);
            setTitleZh(suggestedTitleZh ?? '');
        } else if (STARTER_UNIT_PACKS.some((meta) => meta.pack.title === title.trim())) {
            setTitle(copy.importedDefaultTitle);
            setTitleZh('');
        }
    };

    // Zero-server share (V4 / R02): the pack a share link carries, derived live from the selection. An
    // untouched built-in chapter — or any subset of its unedited items with the chapter's own title — is the
    // built-in chapter itself, so its link is a tiny `b:` reference and a crisp QR code. Anything edited
    // (a title change, a saved item edit, an approval, approved questions) is exactly the pack the download
    // would build: an approval upgrades an item's status, so a signed-off chapter is no longer the built-in
    // one and must travel as its own bundle instead of a reference that would restore `system-reviewed`.
    const shareCopy = copy.share;
    const shareState = useMemo<{ pack: ReviewedUnitPack } | { message: string }>(() => {
        const items = exportItems;
        const chapterUntouched = source === 'golden'
            && title.trim() === starterPack.title
            && (titleZh.trim() || undefined) === (starterPack.titleZh ?? undefined)
            && (gradeBand.trim() || undefined) === (starterPack.gradeBand ?? undefined)
            && !enabledItems.some((entry) => editedItem(itemEdits, entry.key) !== undefined)
            && signOffSummary.approvedCount === 0;
        if (chapterUntouched) {
            return items.length >= MIN_PACK_ITEMS
                ? { pack: { ...starterPack, items: selectedItems } }
                : { message: shareCopy.notReadyTooFew };
        }
        try {
            return {
                pack: buildReviewedUnitPack({
                    packId: slugifyPackId(title),
                    title: title.trim() || 'Untitled pack',
                    titleZh: titleZh.trim() || undefined,
                    gradeBand: gradeBand.trim() || undefined,
                    reviewerStatus: exportReviewerStatus,
                    items
                })
            };
        } catch (error) {
            if (error instanceof UnitPackValidationError) {
                const reason = error.result.errors[0] ?? 'unknown';
                return { message: /^too-few/.test(reason) ? shareCopy.notReadyTooFew : fillCopy(shareCopy.notReadyInvalid, { reason }) };
            }
            throw error;
        }
    }, [exportItems, selectedItems, enabledItems, itemEdits, signOffSummary, source, starterPack, title, titleZh, gradeBand, exportReviewerStatus, shareCopy]);
    // The printed sheet carries the QR stamp only when a classroom camera can read it.
    const worksheetShareUrl = useMemo<string | null>(() => {
        if (!("pack" in shareState)) return null;
        try {
            const link = buildPackShareLink(shareState.pack);
            return link.qrEligible && !link.oversized ? link.url : null;
        } catch {
            return null;
        }
    }, [shareState]);

    /** Chapter switch from the Coverage Matrix inspector: the library tab may be showing while the approved-questions source is active, so the studio returns to the built-in chapters first. */
    const inspectStarterPack = (packId: string) => {
        const meta = getStarterPackMeta(packId);
        if (!meta) return;
        setSource('golden');
        setBuild(null);
        selectStarterPack(meta.pack);
    };

    /** Closes the open editor and hands focus back to the Edit button that opened it (the focused Save/Cancel button is about to unmount). */
    const closeEditor = useCallback((itemId: string) => {
        setEditingKey(null);
        document.getElementById(`studio-edit-${itemId}`)?.focus();
    }, []);

    /** Saves an editor draft against the item the editor was opened on, so an authored `causeTag` survives a later edit. A saved edit always withdraws that item's sign-off: the new text must be read and approved again. */
    const saveItemEdit = (entry: StudioItem, draft: StudioItemDraft) => {
        setItemEdits((previous) => ({ ...previous, [entry.key]: applyStudioItemDraft(entry.item, draft) }));
        setApprovedKeys((previous) => {
            if (!previous.has(entry.key)) return previous;
            const next = new Set(previous);
            next.delete(entry.key);
            return next;
        });
        setBuild(null);
        closeEditor(entry.item.id);
    };

    const closeWorksheet = useCallback(() => {
        setWorksheetOpen(false);
        printButtonRef.current?.focus();
    }, []);

    // --- Educator sign-off (V4 / R03) ---------------------------------------------------------

    /** Approving or revoking changes what an export would carry, so a stale build is dropped. */
    const approveKey = (key: string) => {
        setApprovedKeys((previous) => {
            if (previous.has(key)) return previous;
            const next = new Set(previous);
            next.add(key);
            return next;
        });
        setBuild(null);
    };

    const revokeKey = (key: string) => {
        setApprovedKeys((previous) => {
            if (!previous.has(key)) return previous;
            const next = new Set(previous);
            next.delete(key);
            return next;
        });
        setBuild(null);
    };

    /** Closes the queue and hands focus back to the button that opened it (the focused control inside is about to unmount). */
    const closeSignOff = useCallback(() => {
        setSignOffOpen(false);
        signOffButtonRef.current?.focus();
    }, []);

    /** The queue's Edit hand-off: close the queue and open the inline editor on that exact item. */
    const editFromSignOff = (key: string, item: UnitPackItem) => {
        pendingEditFocusRef.current = item.id;
        setSignOffOpen(false);
        setEditingKey(key);
        setBuild(null);
    };

    // Once the editor the queue asked for has mounted, focus its Edit button (which scrolls the row into view).
    useEffect(() => {
        const itemId = pendingEditFocusRef.current;
        if (!editingKey || !itemId) return;
        pendingEditFocusRef.current = null;
        document.getElementById(`studio-edit-${itemId}`)?.focus();
    }, [editingKey]);

    const toggleKey = (key: string) => {
        setDisabledKeys((previous) => {
            const next = new Set(previous);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
        setBuild(null);
    };

    const handleBuild = () => {
        const items = exportItems;
        try {
            const pack = buildReviewedUnitPack({
                packId: slugifyPackId(title),
                title: title.trim() || 'Untitled pack',
                titleZh: titleZh.trim() || undefined,
                gradeBand: gradeBand.trim() || undefined,
                reviewerStatus: exportReviewerStatus,
                items
            });
            const json = serializeUnitPack(pack);
            const downloaded = triggerDownload(`${pack.packId}.wqpack.json`, json);
            setBuild({ pack, errors: [], warnings: [], quarantined: [], manualJson: downloaded ? undefined : json });
        } catch (error) {
            if (error instanceof UnitPackValidationError) {
                setBuild({ errors: error.result.errors, warnings: error.result.warnings, quarantined: error.result.quarantined });
                return;
            }
            throw error;
        }
    };

    const gremlinFor = (item: UnitPackItem): GremlinProfile | undefined => gremlinForObjective(item.learningObjectiveId);

    const signOffCopy = copy.signOff;
    const signOffButtonLabel = signOffSummary.allApproved
        ? fillCopy(signOffCopy.openComplete, { total: String(signOffSummary.total) })
        : fillCopy(signOffCopy.openProgress, { approved: String(signOffSummary.approvedCount), total: String(signOffSummary.total) });
    const signOffState = enabledItems.length === 0 ? 'empty' : signOffSummary.allApproved ? 'complete' : signOffSummary.approvedCount > 0 ? 'partial' : 'pending';
    const signOffStatusText = signOffState === 'complete'
        ? fillCopy(signOffCopy.statusComplete, { total: String(signOffSummary.total) })
        : signOffState === 'empty'
            ? signOffCopy.statusEmpty
            : fillCopy(signOffCopy.statusPartial, { remaining: String(signOffSummary.remainingCount), total: String(signOffSummary.total) });

    return (
        <section className="space-y-4" aria-labelledby={`${titleInputId}-heading`} data-testid="educator-pack-studio">
            <div>
                <h2 id={`${titleInputId}-heading`} className="text-xl font-black text-foreground">{copy.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{copy.subtitle}</p>
            </div>

            <div role="group" aria-label={copy.title} className="flex flex-wrap gap-2">
                {([
                    ['golden', copy.sourceGolden],
                    ['reviews', copy.sourceReviews],
                    ['passage', copy.sourcePassage],
                    ['imported', copy.sourceImported]
                ] as const).map(([value, label]) => {
                    const SourceIcon = SOURCE_ICON[value];
                    return (
                        <button
                            key={value}
                            type="button"
                            onClick={() => selectSource(value)}
                            aria-pressed={source === value}
                            data-testid={`studio-source-${value}`}
                            className={cn(
                                'inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border-2 px-4 py-2 text-left text-sm font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                                source === value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background/70 text-foreground hover:bg-secondary'
                            )}
                        >
                            <SourceIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="min-w-0 break-words">{label}</span>
                        </button>
                    );
                })}
            </div>

            {/* Built-in chapter pills (P11): >= 44px, wrap on a phone, and only meaningful on the library source. */}
            {source === 'golden' && (
                <div role="group" aria-label={copy.starterChaptersLabel} className="flex flex-wrap items-center gap-2" data-testid="studio-starter-chapters">
                    {STARTER_UNIT_PACKS.map((meta) => {
                        const selected = meta.pack.packId === starterPack.packId;
                        return (
                            <button
                                key={meta.pack.packId}
                                type="button"
                                onClick={() => selectStarterPack(meta.pack)}
                                aria-pressed={selected}
                                data-testid={`studio-starter-${meta.pack.packId}`}
                                className={cn(
                                    'inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border-2 px-4 py-2 text-left text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                                    selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background/70 text-foreground hover:bg-secondary'
                                )}
                            >
                                <span className="shrink-0 rounded-full border border-current/40 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide">
                                    {isZh ? meta.badgeZh : meta.badge}
                                </span>
                                <span className="min-w-0 break-words">{isZh ? meta.shortTitleZh : meta.shortTitle}</span>
                                <span className="shrink-0 text-[11px] font-semibold tabular-nums">
                                    {formatCount(copy.starterChapterCount, meta.pack.items.length)}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
                <label htmlFor={titleInputId} className="text-xs font-black uppercase tracking-wide text-slate-600">
                    {copy.packTitle}
                    <input
                        id={titleInputId}
                        value={title}
                        onChange={(event) => { setTitle(event.target.value); setBuild(null); }}
                        className="mt-1 block min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground"
                        data-testid="studio-title"
                    />
                </label>
                <label htmlFor={titleZhInputId} className="text-xs font-black uppercase tracking-wide text-slate-600">
                    {copy.packTitleZh}
                    <input
                        id={titleZhInputId}
                        value={titleZh}
                        onChange={(event) => { setTitleZh(event.target.value); setBuild(null); }}
                        className="mt-1 block min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground"
                        data-testid="studio-title-zh"
                    />
                </label>
                <label htmlFor={gradeInputId} className="text-xs font-black uppercase tracking-wide text-slate-600">
                    {copy.gradeBand}
                    <input
                        id={gradeInputId}
                        value={gradeBand}
                        onChange={(event) => { setGradeBand(event.target.value); setBuild(null); }}
                        className="mt-1 block min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground"
                        data-testid="studio-grade-band"
                    />
                </label>
            </div>

            {/* CSV & Anki interop (V5 / S02): the export strip is always here for the current selection; the import card belongs to the
                `'imported'` source and sits above the item list it feeds, so imported rows land in the very same list for editing, sign-off,
                sharing, printing, and export. */}
            <PackInteropPanel
                t={t}
                language={language}
                exportItems={exportItems}
                title={title.trim() || 'Untitled pack'}
                packId={coveragePackId}
                importText={importText}
                onImportTextChange={setImportText}
                result={importResult}
                onImportReady={handleImportReady}
                importActive={source === 'imported'}
                currentCount={importedItems.length}
            />

            {/* Passage-to-Pack Draft Assistant (V4 / R06): the zero-AI drafter sits above the item list it feeds, so the
                drafts it hands over land in the very same list for editing, sign-off, sharing, printing, and export. */}
            {source === 'passage' && (
                <PassageDraftPanel
                    t={t}
                    language={language}
                    passage={draftPassage}
                    onPassageChange={setDraftPassage}
                    result={draftResult}
                    onDraftReady={handleDraftReady}
                    currentCount={draftItems.length}
                />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wide text-primary">
                    {copy.itemsTitle} · {copy.itemsCount.replace('{enabled}', String(enabledItems.length)).replace('{total}', String(activeItems.length))}
                </h3>
                <div className="flex gap-2">
                    <button type="button" onClick={() => { setDisabledKeys(new Set()); setBuild(null); }} className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-bold hover:bg-secondary">
                        {copy.selectAll}
                    </button>
                    <button type="button" onClick={() => { setDisabledKeys(new Set(activeItems.map((entry) => entry.key))); setBuild(null); }} className="min-h-[44px] rounded-xl border border-border px-3 text-xs font-bold hover:bg-secondary">
                        {copy.clearAll}
                    </button>
                </div>
            </div>

            {source === 'reviews' && reviewsStatus === 'loading' && <p className="text-sm text-slate-600">{copy.loading}</p>}
            {source === 'reviews' && reviewsStatus === 'ready' && reviewItems.length === 0 && <p className="text-sm text-slate-600">{copy.emptyReviews}</p>}
            {source === 'reviews' && reviewsStatus === 'error' && <p className="text-sm text-slate-600" role="alert">{copy.emptyReviews}</p>}
            {source === 'passage' && draftItems.length === 0 && <p className="text-sm text-slate-600 dark:text-foreground/80" data-testid="studio-passage-empty">{copy.emptyPassage}</p>}
            {source === 'imported' && importedItems.length === 0 && <p className="text-sm text-slate-600 dark:text-foreground/80" data-testid="studio-import-empty">{copy.emptyImported}</p>}

            <ul className="grid gap-2" data-testid="studio-items">
                {activeItems.map((entry) => {
                    const enabled = !disabledKeys.has(entry.key);
                    const kind = entry.item.interactionPayload?.kind;
                    const kindCopy = kind ? KIND_LABEL[kind] : undefined;
                    const KindIcon = kindCopy?.icon ?? EyeOff;
                    const gremlin = gremlinFor(entry.item);
                    const editing = editingKey === entry.key;
                    const edited = editedItem(itemEdits, entry.key) !== undefined;
                    const approved = approvedKeys.has(entry.key);
                    return (
                        <li key={entry.key}>
                            {/* The Edit control sits beside the checkbox label, never inside it, so clicking Edit cannot toggle the item. */}
                            <div className="flex items-start gap-2">
                                <label
                                    className={cn(
                                        'flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-2xl border-2 p-3 transition-colors focus-within:ring-2 focus-within:ring-primary',
                                        enabled ? 'border-primary/30 bg-primary/5' : 'border-border bg-secondary/30'
                                    )}
                                    data-testid={`studio-item-${entry.item.id}`}
                                    data-enabled={enabled ? 'true' : 'false'}
                                    data-edited={edited ? 'true' : 'false'}
                                >
                                    <input
                                        type="checkbox"
                                        checked={enabled}
                                        onChange={() => toggleKey(entry.key)}
                                        aria-label={`${copy.itemsTitle}: ${entry.item.question.slice(0, 60)}`}
                                        className="mt-1 h-5 w-5 shrink-0 accent-primary"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black uppercase tracking-wide">
                                            {/* Sign-off pill (V4 / R03): what the educator has vouched for in this studio, honest per row. */}
                                            <span
                                                data-testid={`studio-signoff-pill-${entry.item.id}`}
                                                data-state={approved ? 'approved' : 'pending'}
                                                className={cn(
                                                    'rounded-full border px-2 py-0.5',
                                                    approved ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300' : 'border-border bg-background/70 text-slate-600 dark:text-foreground/80'
                                                )}
                                            >
                                                {approved ? signOffCopy.approvedBadge : signOffCopy.needsReviewBadge}
                                            </span>
                                            <span className="rounded-full border border-border bg-background/70 px-2 py-0.5">{objectiveTitle(entry.item.learningObjectiveId, language)}</span>
                                            <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5', kindCopy ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300' : 'border-border bg-background/70 text-slate-600')}>
                                                <KindIcon className="h-3 w-3" aria-hidden="true" />
                                                {kindCopy ? (isZh ? kindCopy.zh : kindCopy.en) : copy.standardChoice}
                                            </span>
                                            <span className="rounded-full border border-border bg-background/70 px-2 py-0.5">
                                                {entry.item.assessmentRole} · {entry.item.reviewerStatus}
                                            </span>
                                            {gremlin && (
                                                <span className="inline-flex items-center gap-1 rounded-full border border-current/20 px-2 py-0.5 text-foreground" data-testid={`studio-gremlin-${entry.item.id}`}>
                                                    <Bug className="h-3 w-3" style={{ color: gremlin.accent.hex }} aria-hidden="true" />
                                                    {copy.gremlin}: {gremlinName(gremlin, language)}
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-1 line-clamp-2 text-sm font-medium leading-relaxed text-foreground">{entry.item.question}</p>
                                    </div>
                                </label>
                                <div className="flex shrink-0 flex-col items-stretch gap-1">
                                    {edited && (
                                        <span
                                            className="rounded-full border border-emerald-600/40 bg-emerald-500/10 px-2 py-0.5 text-center text-[11px] font-black uppercase tracking-wide text-emerald-800 dark:text-emerald-300"
                                            data-testid={`studio-edited-${entry.item.id}`}
                                        >
                                            {copy.editedBadge}
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        id={`studio-edit-${entry.item.id}`}
                                        onClick={() => setEditingKey(editing ? null : entry.key)}
                                        aria-expanded={editing}
                                        aria-controls={editing ? `studio-editor-${entry.item.id}` : undefined}
                                        aria-label={`${copy.editItem}: ${entry.item.question.slice(0, 60)}`}
                                        data-testid={`studio-edit-${entry.item.id}`}
                                        className={cn(
                                            'inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3 py-2 text-xs font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                                            editing ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background/70 text-foreground hover:bg-secondary'
                                        )}
                                    >
                                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                        {copy.editItem}
                                    </button>
                                </div>
                            </div>
                            {editing && (
                                <StudioItemEditor
                                    key={entry.key}
                                    item={entry.item}
                                    onSave={(draft) => saveItemEdit(entry, draft)}
                                    onCancel={() => closeEditor(entry.item.id)}
                                    t={t}
                                    language={language}
                                />
                            )}
                        </li>
                    );
                })}
            </ul>

            {/* Educator Sign-Off (V4 / R03): the one human gate before a classroom pilot, inside the studio. The button opens a
                step-by-step queue over exactly the enabled items; the pill reports honestly what an export will carry. Nothing
                here reads or stores a teacher's identity — an approval is an anonymous workflow stamp — and it is marked
                export-private like the rest of the educator controls. */}
            <div className="rounded-2xl border border-border bg-background/70 p-3" data-export-private="true" data-testid="studio-signoff">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 id={`${titleInputId}-signoff`} className="text-xs font-black uppercase tracking-wide text-primary">{signOffCopy.title}</h3>
                    <span
                        data-testid="studio-signoff-status"
                        data-state={signOffState}
                        className={cn(
                            'rounded-full border px-2 py-0.5 text-[11px] font-black uppercase tracking-wide',
                            signOffState === 'complete' && 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
                            signOffState === 'partial' && 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200',
                            (signOffState === 'pending' || signOffState === 'empty') && 'border-border bg-background/70 text-slate-600 dark:text-foreground/80'
                        )}
                    >
                        {signOffStatusText}
                    </span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-foreground/80">{signOffCopy.explainer}</p>
                <button
                    ref={signOffButtonRef}
                    type="button"
                    onClick={() => setSignOffOpen(true)}
                    disabled={enabledItems.length === 0}
                    aria-haspopup="dialog"
                    data-testid="open-signoff-queue"
                    className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-border bg-background px-4 py-2 text-sm font-black text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                    {signOffButtonLabel}
                </button>
            </div>

            {/* Measurement Readiness Matrix (V3 / Q07): live per-objective slot counts for the selection above, and the
                full six-chapter library with this chapter's edits in place. Pure counts of reviewed items; nothing here reads
                or stores learner data, and it is marked export-private like the rest of the educator controls. */}
            <StudioCoverageMatrix
                t={t}
                language={language}
                items={selectedItems}
                packId={coveragePackId}
                title={title.trim() || 'Untitled pack'}
                onSelectStarterPack={inspectStarterPack}
            />

            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-semibold leading-relaxed text-amber-800 dark:text-amber-200" data-export-private="true" data-testid="studio-privacy">
                <ShieldCheck className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                {copy.privacyReminder}
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={handleBuild}
                    disabled={enabledItems.length === 0}
                    data-export-private="true"
                    data-testid="studio-download"
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-black uppercase tracking-wide text-primary-foreground shadow hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-50"
                >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {copy.download}
                </button>
                <button
                    ref={printButtonRef}
                    type="button"
                    onClick={() => setWorksheetOpen(true)}
                    disabled={enabledItems.length === 0}
                    data-export-private="true"
                    data-testid="studio-print-worksheet"
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-border px-4 py-2 text-sm font-black uppercase tracking-wide text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-50"
                >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    {copy.printWorksheet}
                </button>
                {onLaunchSession && build?.pack && (
                    <button
                        type="button"
                        onClick={() => onLaunchSession(build.pack as ReviewedUnitPack)}
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-border px-4 py-2 text-sm font-black text-foreground hover:bg-secondary"
                    >
                        <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                        {source !== 'golden' ? copy.playBuiltPack : starterPack.packId === GOLDEN_UNIT_PACK_ID ? t.input.playGoldenPack : copy.playStarterPack}
                    </button>
                )}
            </div>

            {build && build.pack && (
                <p role="status" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300" data-testid="studio-build-ready">
                    {copy.downloadReady.replace('{count}', String(build.pack.items.length))}
                </p>
            )}
            {build && build.errors.length > 0 && (
                <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" data-testid="studio-build-errors">
                    <p className="font-black">{copy.buildFailed}</p>
                    <ul className="mt-1 list-disc pl-5">{build.errors.map((error) => <li key={error}>{error}</li>)}</ul>
                </div>
            )}
            {build && build.quarantined.length > 0 && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm" data-testid="studio-quarantined">
                    <p className="font-black">{copy.quarantined}</p>
                    <ul className="mt-1 list-disc pl-5">
                        {build.quarantined.map((entry) => (
                            <li key={`${entry.index}-${entry.reason}`}>{entry.itemId ?? `#${entry.index}`}: {entry.reason}</li>
                        ))}
                    </ul>
                </div>
            )}
            {build && build.warnings.length > 0 && (
                <div className="text-xs text-slate-600" data-testid="studio-warnings">
                    <p className="font-black">{copy.warnings}</p>
                    <ul className="mt-1 list-disc pl-5">{build.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                </div>
            )}
            {build?.manualJson && (
                <label className="block text-xs font-black uppercase tracking-wide text-slate-600">
                    {copy.download}
                    <textarea readOnly value={build.manualJson} rows={6} className="mt-1 w-full rounded-xl border border-border bg-background p-2 font-mono text-[11px] text-foreground" data-testid="studio-manual-json" />
                </label>
            )}

            {/* Zero-Server Share Link & QR (V4 / R02): live, like every other export surface above. It is marked
                export-private like the rest of the educator controls, and it carries lesson content only. */}
            <PackSharePanel
                t={t}
                language={language}
                pack={"pack" in shareState ? shareState.pack : null}
                unavailableMessage={"message" in shareState ? shareState.message : undefined}
            />

            {worksheetOpen && (
                <PrintableWorksheetModal worksheet={worksheet} onClose={closeWorksheet} t={t} language={language} shareUrl={worksheetShareUrl} />
            )}

            {signOffOpen && (
                <EducatorSignOffModal
                    items={enabledItems}
                    approvedKeys={approvedKeys}
                    onApprove={approveKey}
                    onRevoke={revokeKey}
                    onEdit={editFromSignOff}
                    onClose={closeSignOff}
                    returnFocusTo={signOffButtonRef}
                    t={t}
                    language={language}
                />
            )}
        </section>
    );
}
