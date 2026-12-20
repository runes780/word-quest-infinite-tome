'use client';

import { useId, useMemo, useState } from 'react';
import { Bug, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import type { UnitPackItem } from '@/lib/data/unitPack';
import { MEASUREMENT_SLOTS, type MeasurementSlot } from '@/lib/data/retentionProbeResolver';
import { getStarterPackMeta } from '@/lib/data/starterUnitPacks';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import { gremlinForObjective, gremlinName } from '@/lib/data/gremlins';
import {
    countFilledSlots,
    countPackContribution,
    summarizeSelectedStudioItems,
    summarizeStarterLibraryWithDraft
} from '@/lib/data/studioCoverage';

type CoverageCopy = (typeof translations)['en']['educatorStudio']['coverage'];
type CoverageScope = 'pack' | 'library';

interface StudioCoverageMatrixProps {
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /** The educator's live selection: edited items in place, toggled-off items already removed. */
    items: readonly UnitPackItem[];
    /** The built-in chapter being edited, or the export slug of a custom / approved-questions pack. */
    packId: string;
    title: string;
    /** Opens a built-in chapter in the studio. Omit it when the host cannot switch chapters. */
    onSelectStarterPack?: (packId: string) => void;
}

/**
 * Measurement Readiness Matrix · Pedagogy V3 / Q07.
 *
 * An at-a-glance audit of what a learner could earn offline from the studio's current selection,
 * re-run on every checkbox toggle or saved edit. Two scopes share one semantic table:
 *
 *  - `This Pack`: the selected (edited, enabled) items of the active pack or approved-question list.
 *  - `Full 6-Chapter Library`: the six built-in chapters (four Foundations, two Bridge) with the live draft in the active
 *    chapter's place (or beside them for a custom pack), plus a per-chapter breakdown with a
 *    one-tap Inspect button, so a teacher sees that the library covers 28 / 28 slots and which
 *    chapter contributes what.
 *
 * Every number comes from `summarizeOfflineMeasurementCoverage` through `studioCoverage.ts`, so
 * the matrix is honest about what it is: a count of reviewed items per `(objective, slot)`, never
 * a claim about measured student learning. Empty cells print an explicit muted `0`; a filled cell
 * prints its count in an emerald pill, so status never relies on colour alone. The table lives in
 * a labelled, keyboard-focusable scroll region (axe `scrollable-region-focusable` at 375px), every
 * control is at least 44px, and the surface/text tokens mirror `EducatorPackStudio.tsx` exactly
 * (theme tokens with the studio's `dark:` variants, no fixed-light text overrides).
 */

/** `"{filled} / {total}"` with every `{placeholder}` replaced; unknown placeholders are left as written. */
function fill(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
}

const COLUMN_KEY: Record<MeasurementSlot, keyof CoverageCopy['columns']> = {
    practice: 'practice',
    'day-1': 'day1',
    'day-7': 'day7',
    transfer: 'transfer'
};

// Surface/text tokens mirrored from EducatorPackStudio.tsx (and StudioItemEditor.tsx for the
// secondary-label `dark:` variant), so the matrix reads identically in a standalone mount and
// inside the fixed-light Guardian Dashboard in both themes.
const TOGGLE_CLASS = 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';
const PRESSED_CLASS = 'border-primary bg-primary text-primary-foreground';
const IDLE_CLASS = 'border-border bg-background/70 text-foreground hover:bg-secondary';
const SECONDARY_TEXT = 'text-slate-600 dark:text-foreground/80';
const EMERALD_PILL = 'border border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
const AMBER_PILL = 'border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200';
const NEUTRAL_PILL = 'border border-border bg-secondary/30 text-foreground';
const BADGE_CLASS = 'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-black uppercase tracking-wide';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

export function StudioCoverageMatrix({ t, language = 'en', items, packId, title, onSelectStarterPack }: StudioCoverageMatrixProps) {
    const copy = t.educatorStudio.coverage;
    const isZh = language === 'zh';
    const headingId = useId();
    const bodyId = useId();
    const [scope, setScope] = useState<CoverageScope>('pack');
    const [collapsed, setCollapsed] = useState(false);

    // Both audits are pure and memoised on the selection, so a toggle re-counts once per change.
    const packCoverage = useMemo(() => summarizeSelectedStudioItems(items, { packId, title }), [items, packId, title]);
    const libraryCoverage = useMemo(() => summarizeStarterLibraryWithDraft(packId, items, title), [packId, items, title]);
    const coverage = scope === 'pack' ? packCoverage : libraryCoverage;
    const { filled, total } = countFilledSlots(coverage);
    const library = countFilledSlots(libraryCoverage);
    const missing = total - filled;
    const complete = coverage.complete;
    const badgeState = complete ? 'complete' : missing === total ? 'empty' : 'partial';
    const badgeText = complete
        ? copy.badgeComplete
        : badgeState === 'empty'
            ? copy.badgeEmpty
            : fill(copy.badgePartial, { missing: String(missing), plural: missing === 1 ? '' : 's' });
    const scopeTitle = scope === 'pack' ? title : copy.scopeLibrary;

    return (
        <section
            aria-labelledby={headingId}
            className="rounded-2xl border border-border p-3"
            data-export-private="true"
            data-testid="coverage-matrix"
            data-scope={scope}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id={headingId} className="text-xs font-black uppercase tracking-wide text-primary">{copy.title}</h3>
                <button
                    type="button"
                    onClick={() => setCollapsed((previous) => !previous)}
                    aria-expanded={!collapsed}
                    aria-controls={collapsed ? undefined : bodyId}
                    data-testid="coverage-toggle"
                    className={cn('inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-background/70 px-3 text-xs font-bold text-foreground hover:bg-secondary', FOCUS_RING)}
                >
                    {collapsed ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />}
                    {collapsed ? copy.toggleShow : copy.toggleHide}
                </button>
            </div>

            {!collapsed && (
                <div id={bodyId} className="mt-3 space-y-3">
                    {/* Scope switcher: two >= 44px toggle buttons, exclusive through aria-pressed. */}
                    <div role="group" aria-label={copy.scopeLabel} className="flex flex-wrap gap-2" data-testid="coverage-scope">
                        {([
                            ['pack', copy.scopePack, 'coverage-scope-pack'],
                            ['library', copy.scopeLibrary, 'coverage-scope-library']
                        ] as const).map(([value, label, testId]) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setScope(value)}
                                aria-pressed={scope === value}
                                data-testid={testId}
                                className={cn(TOGGLE_CLASS, scope === value ? PRESSED_CLASS : IDLE_CLASS)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    {/* Readiness summary: honest counts only, never a claim about student learning. */}
                    <div role="status" className="flex flex-wrap items-center gap-2" data-testid="coverage-summary">
                        <span className="text-sm font-black tabular-nums text-foreground" data-testid="coverage-count">
                            {fill(copy.summary, { filled: String(filled), total: String(total) })}
                        </span>
                        <span data-testid="coverage-badge" data-state={badgeState} className={cn(BADGE_CLASS, complete ? EMERALD_PILL : badgeState === 'empty' ? NEUTRAL_PILL : AMBER_PILL)}>
                            {badgeText}
                        </span>
                    </div>
                    {scope === 'pack' && (
                        <p className={cn('text-xs font-semibold', SECONDARY_TEXT)} data-testid="coverage-library-hint">
                            {fill(copy.libraryHint, { filled: String(library.filled), total: String(library.total) })}
                        </p>
                    )}
                    <p className={cn('text-xs leading-relaxed', SECONDARY_TEXT)}>{copy.explainer}</p>

                    {/* The matrix: a semantic table inside a labelled, keyboard-focusable scroll region. */}
                    <div
                        role="region"
                        aria-label={fill(copy.tableLabel, { title: scopeTitle })}
                        tabIndex={0}
                        className={cn('max-w-full overflow-x-auto rounded-xl border border-border', FOCUS_RING)}
                        data-testid="coverage-scroll-region"
                    >
                        <table className="w-full min-w-[30rem] border-collapse text-sm" data-testid="coverage-table">
                            <caption className="sr-only">{copy.title}</caption>
                            <thead>
                                <tr className="bg-secondary/50">
                                    <th scope="col" className="px-3 py-2 text-left text-xs font-black uppercase tracking-wide text-foreground">
                                        {copy.columns.objective}
                                    </th>
                                    {MEASUREMENT_SLOTS.map((slot) => (
                                        <th key={slot} scope="col" className="px-2 py-2 text-center text-xs font-black uppercase tracking-wide text-foreground">
                                            {copy.columns[COLUMN_KEY[slot]]}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {coverage.objectives.map((entry) => {
                                    const gremlin = gremlinForObjective(entry.objectiveId);
                                    return (
                                        <tr key={entry.objectiveId} className="border-t border-border" data-testid={`coverage-row-${entry.objectiveId}`}>
                                            <th scope="row" className="px-3 py-2 text-left align-middle">
                                                <span className="block font-bold text-foreground">{objectiveTitle(entry.objectiveId, language)}</span>
                                                {gremlin && (
                                                    <span className={cn('inline-flex items-center gap-1 text-[11px] font-bold', SECONDARY_TEXT)} data-testid={`coverage-gremlin-${entry.objectiveId}`}>
                                                        <Bug className="h-3 w-3 shrink-0" style={{ color: gremlin.accent.hex }} aria-hidden="true" />
                                                        {gremlinName(gremlin, language)}
                                                    </span>
                                                )}
                                            </th>
                                            {MEASUREMENT_SLOTS.map((slot) => {
                                                const count = entry.counts[slot];
                                                return (
                                                    <td
                                                        key={slot}
                                                        className="px-2 py-2 text-center"
                                                        data-testid={`coverage-cell-${entry.objectiveId}-${slot}`}
                                                        data-count={count}
                                                        data-filled={count > 0 ? 'true' : 'false'}
                                                    >
                                                        {/* The number is always explicit; the pill colour is only a secondary cue. */}
                                                        <span className={cn('inline-block min-w-[2rem] rounded-full px-2 py-0.5 font-black tabular-nums', count > 0 ? EMERALD_PILL : cn('bg-secondary/30', SECONDARY_TEXT))}>
                                                            {count}
                                                        </span>
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Multi-chapter quick breakdown (library scope): who contributes what, with one-tap Inspect. */}
                    {scope === 'library' && (
                        <div data-testid="coverage-chapters">
                            <h4 className="text-xs font-black uppercase tracking-wide text-primary">{copy.chaptersTitle}</h4>
                            <p className={cn('mt-1 text-xs leading-relaxed', SECONDARY_TEXT)}>{copy.chaptersHint}</p>
                            <ul className="mt-2 space-y-2">
                                {coverage.packs.map((pack) => {
                                    const meta = getStarterPackMeta(pack.packId);
                                    const isActive = pack.packId === packId;
                                    const contribution = countPackContribution(pack);
                                    const displayTitle = meta && !isActive ? (isZh ? meta.shortTitleZh : meta.shortTitle) : pack.title;
                                    const inspectLabel = meta ? fill(copy.inspect, { number: String(meta.chapterNumber) }) : copy.inspect;
                                    const canInspect = Boolean(onSelectStarterPack) && Boolean(meta) && !isActive;
                                    return (
                                        <li
                                            key={pack.packId}
                                            className={cn('flex flex-wrap items-center gap-2 rounded-xl border p-2', isActive ? 'border-primary/30 bg-primary/5' : 'border-border bg-secondary/30')}
                                            data-testid={`coverage-chapter-${pack.packId}`}
                                            data-active={isActive ? 'true' : 'false'}
                                        >
                                            <span className="shrink-0 rounded-full border border-current/40 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-foreground">
                                                {meta ? fill(copy.chapterBadge, { number: String(meta.chapterNumber) }) : copy.draftBadge}
                                            </span>
                                            <span className="min-w-0 flex-1 break-words text-sm font-bold text-foreground">{displayTitle}</span>
                                            {isActive && <span className={cn(BADGE_CLASS, EMERALD_PILL)}>{copy.editingBadge}</span>}
                                            <span className={cn('w-full text-[11px] font-semibold tabular-nums sm:w-auto', SECONDARY_TEXT)}>
                                                {fill(copy.chapterStats, { items: String(pack.itemCount), objectives: String(contribution.objectives), slots: String(contribution.slots) })}
                                            </span>
                                            {canInspect && (
                                                <button
                                                    type="button"
                                                    onClick={() => onSelectStarterPack?.(pack.packId)}
                                                    aria-label={`${inspectLabel}: ${displayTitle}`}
                                                    data-testid={`coverage-inspect-${pack.packId}`}
                                                    className={cn('inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3 py-2 text-xs font-black transition-colors', IDLE_CLASS, FOCUS_RING)}
                                                >
                                                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                                                    {inspectLabel}
                                                </button>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
