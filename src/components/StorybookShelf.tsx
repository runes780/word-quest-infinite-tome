'use client';

import { useId, useState } from 'react';
import { BookOpen, Feather, PlayCircle } from 'lucide-react';
import { CURRICULUM_TRACK_LABELS, STARTER_UNIT_PACKS, type CurriculumTrack, type StarterPackMeta } from '@/lib/data/starterUnitPacks';
import { getStoryChapterForPack } from '@/lib/data/storyChapter';
import type { TomeLibraryProgress } from '@/lib/data/tomeLibraryProgress';
import { StorySceneIllustration } from '@/components/story/StorySceneArt';
import { tomeReaderCopy } from '@/components/story/tomeReaderCopy';
import type { ReviewedUnitPack } from '@/lib/data/unitPack';
import type { translations } from '@/lib/translations';

interface StorybookShelfProps {
    t: (typeof translations)['en'];
    language: 'en' | 'zh';
    /** Launches the chapter's pack as a local session; the owner decides how (never an AI request). */
    onLaunch: (pack: ReviewedUnitPack) => void;
    /** Optional whole-book illumination progress so covers awaken as the learner restores pages. */
    libraryProgress?: TomeLibraryProgress | null;
    /**
     * Optional (Living Tome V6 closure): opens the chapter's Read My Tome dialog. When provided, a calm secondary
     * "Read My Tome / 翻阅书页" button appears under the play card of every chapter that has at least one lit page
     * or a written Page 6. It is a sibling of the play `<button>` inside the `<li>`, never nested inside it.
     * The button element is handed back as `trigger` so the host can return focus to it when the reader closes.
     */
    onRead?: (pack: ReviewedUnitPack, trigger: HTMLElement) => void;
}

/** Which chapters the shelf lists right now: every later chapter, or one curriculum track. */
export type StorybookShelfTrackFilter = 'all' | CurriculumTrack;

/**
 * Chapters after the first. Chapter 1 keeps its own "Play the Golden Storybook Pack" button right
 * above the shelf, so listing it again would be a duplicate launch path for the same session.
 */
export const STORYBOOK_SHELF_CHAPTERS: readonly StarterPackMeta[] = STARTER_UNIT_PACKS.filter((meta) => meta.chapterNumber > 1);

function fill(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** `2–4` for Chapters 2, 3, and 4: the range a track filter label names. */
function chapterRange(chapters: readonly StarterPackMeta[]): string {
    const numbers = chapters.map((meta) => meta.chapterNumber);
    const first = Math.min(...numbers);
    const last = Math.max(...numbers);
    return first === last ? String(first) : `${first}–${last}`;
}

/**
 * The chapters a filter shows, derived from the catalogue so a new chapter lands in the right
 * filter (and only there) the moment it is added to `STARTER_UNIT_PACKS`.
 */
export function storybookShelfChaptersFor(filter: StorybookShelfTrackFilter): readonly StarterPackMeta[] {
    return filter === 'all' ? STORYBOOK_SHELF_CHAPTERS : STORYBOOK_SHELF_CHAPTERS.filter((meta) => meta.track === filter);
}

/**
 * Storybook Shelf · Pedagogy V2 / P11, V3 / Q02, Classroom Ecosystem V4 / R05.
 *
 * The later chapters of the built-in, zero-key storybook library, each as one calm launch card inside
 * `pack-shortcuts`: the Foundations Track (Moonlit Botanical Observatory, Harbor of Whispering Maps,
 * Lantern Market of Irregular Verbs) and the Bridge Track (Cloudbridge Weather Station, Archive of
 * Forgotten Letters). The shelf is presentation only: a tap hands the chapter's reviewed pack to
 * `onLaunch`, which is the same `startSessionFromPack` path the Golden button uses, so nothing here
 * touches the store, the AI pipeline, or settings, and it stays on the desk in Kid Focus Mode because
 * the pack section does. The list is derived from `STARTER_UNIT_PACKS`, so a new chapter appears here
 * (and only here) as soon as it is added to the catalogue, in chapter order.
 *
 * Track filter (V4 / R05): a `role="group"` of three `aria-pressed` toggle buttons, `All` by default so
 * every later chapter stays on the desk, lets a learner or teacher narrow the shelf to one curriculum
 * track. Each card carries a bilingual track pill beside its chapter badge and item count, so the
 * track is legible even with the filter off. The filter is local view state: it never persists, never
 * touches a learning record, and never changes which pack a tap launches.
 *
 * Accessibility: a real `<button>` per chapter (>= 44px, full-width, text tokens that hold WCAG AA in
 * light and dark), the visible card text *is* the accessible name (no `aria-label` that could drift
 * from it), `min-w-0` + `break-words` so a long bilingual title wraps instead of overflowing a 375px
 * viewport (one card per row on a phone, two columns from `sm`), and no animation, so nothing needs a
 * reduced-motion branch. The filter buttons are >= 44px too, sit in one labelled group, and wrap.
 * The secondary Read My Tome button (Living Tome V6 closure) is a *sibling* of the play button inside
 * the same `<li>` — interactive controls are never nested — and names its chapter for assistive technology
 * while its visible text stays the start of that name (WCAG 2.5.3).
 */
export function StorybookShelf({ t, language, onLaunch, libraryProgress = null, onRead }: StorybookShelfProps) {
    const headingId = useId();
    const [filter, setFilter] = useState<StorybookShelfTrackFilter>('all');
    const isZh = language === 'zh';
    const readLabel = tomeReaderCopy(language).readAction;
    const shown = storybookShelfChaptersFor(filter);
    const foundations = storybookShelfChaptersFor('foundations');
    const bridge = storybookShelfChaptersFor('bridge');
    const filters: ReadonlyArray<{ id: StorybookShelfTrackFilter; label: string }> = [
        { id: 'all', label: fill(t.input.storybookShelfFilterAll, { count: STORYBOOK_SHELF_CHAPTERS.length }) },
        { id: 'foundations', label: fill(t.input.storybookShelfFilterFoundations, { range: chapterRange(foundations) }) },
        { id: 'bridge', label: fill(t.input.storybookShelfFilterBridge, { range: chapterRange(bridge) }) }
    ];
    return (
        <div className="mt-4" data-testid="storybook-shelf" data-track-filter={filter}>
            <h3
                id={headingId}
                className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-primary"
            >
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                {t.input.storybookShelfTitle}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.input.storybookShelfHint}</p>
            <div
                role="group"
                aria-label={t.input.storybookShelfFilterLabel}
                className="mt-3 flex flex-wrap gap-2"
                data-testid="shelf-track-filter"
            >
                {filters.map((entry) => {
                    const pressed = filter === entry.id;
                    return (
                        <button
                            key={entry.id}
                            type="button"
                            onClick={() => setFilter(entry.id)}
                            aria-pressed={pressed}
                            data-testid={`shelf-filter-${entry.id}`}
                            data-track={entry.id}
                            className={`inline-flex min-h-[44px] min-w-0 max-w-full items-center rounded-full border-2 px-3 py-2 text-xs font-black uppercase tracking-wide break-words transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                                pressed ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background/70 text-foreground hover:bg-secondary'
                            }`}
                        >
                            {entry.label}
                        </button>
                    );
                })}
            </div>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2" aria-labelledby={headingId} data-testid="shelf-chapters" data-chapter-count={shown.length}>
                {shown.map((meta) => {
                    const trackLabel = isZh ? CURRICULUM_TRACK_LABELS[meta.track].zh : CURRICULUM_TRACK_LABELS[meta.track].en;
                    const chapterArt = getStoryChapterForPack(meta.pack.packId);
                    const coverSceneId = chapterArt?.pages[0]?.sceneId;
                    const chapterState = libraryProgress?.byPackId[meta.pack.packId] ?? null;
                    const coverIlluminated = chapterState ? chapterState.started : true;
                    // Reading is offered as soon as there is something to read: a lit page or the learner's own Page 6.
                    const canRead = Boolean(onRead && chapterState && (chapterState.litPages >= 1 || chapterState.hasMyPage));
                    return (
                        <li key={meta.pack.packId} className="min-w-0" data-track={meta.track}>
                            <div className="flex min-w-0 flex-col gap-2">
                                <button
                                    type="button"
                                    onClick={() => onLaunch(meta.pack)}
                                    data-testid={`play-starter-pack-${meta.pack.packId}`}
                                    data-track={meta.track}
                                    className="flex min-h-[44px] w-full min-w-0 flex-col items-start gap-2 rounded-2xl border-2 border-primary/25 bg-card/85 p-3.5 text-left shadow-card transition-colors hover:border-primary/50 hover:bg-primary/5 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                >
                                    {coverSceneId && (
                                        <div className="w-full">
                                            <StorySceneIllustration
                                                sceneId={coverSceneId}
                                                restored={coverIlluminated}
                                                testId={`shelf-cover-${meta.pack.packId}`}
                                            />
                                        </div>
                                    )}
                                    <span className="flex w-full min-w-0 flex-wrap items-center gap-2">
                                        <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-foreground">
                                            {isZh ? meta.badgeZh : meta.badge}
                                        </span>
                                        <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground">
                                            {fill(t.input.storybookShelfItems, { count: meta.pack.items.length })}
                                        </span>
                                        <span
                                            lang={isZh ? 'zh-CN' : 'en'}
                                            data-testid={`shelf-track-${meta.pack.packId}`}
                                            className={`rounded-full border px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-foreground ${
                                                meta.track === 'bridge' ? 'border-primary/50 bg-primary/10' : 'border-border bg-secondary'
                                            }`}
                                        >
                                            {trackLabel}
                                        </span>
                                        {chapterState && (
                                            <span
                                                data-testid={`shelf-progress-${meta.pack.packId}`}
                                                className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                                                    chapterState.litPages > 0
                                                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                                                        : 'border-border bg-card text-secondary-foreground'
                                                }`}
                                            >
                                                {chapterState.litPages > 0
                                                    ? (isZh ? `${chapterState.litPages}/${chapterState.totalPages} 页已亮` : `${chapterState.litPages}/${chapterState.totalPages} lit`)
                                                    : (isZh ? '等待翻开' : 'Ready')}
                                            </span>
                                        )}
                                        {chapterState?.hasMyPage && (
                                            <span
                                                data-testid={`shelf-mypage-${meta.pack.packId}`}
                                                className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200"
                                            >
                                                <Feather className="h-3 w-3 shrink-0" aria-hidden="true" />
                                                {isZh ? '第 6 页' : 'Page 6'}
                                            </span>
                                        )}
                                    </span>
                                    <span
                                        lang={isZh ? 'zh-CN' : 'en'}
                                        className="w-full min-w-0 break-words text-base font-black leading-snug text-foreground"
                                    >
                                        {isZh ? meta.shortTitleZh : meta.shortTitle}
                                    </span>
                                    <span
                                        lang={isZh ? 'en' : 'zh-CN'}
                                        className="w-full min-w-0 break-words text-sm font-semibold leading-snug text-muted-foreground"
                                    >
                                        {isZh ? meta.shortTitle : meta.shortTitleZh}
                                    </span>
                                    <span
                                        lang={isZh ? 'zh-CN' : 'en'}
                                        className="w-full min-w-0 break-words text-xs font-semibold leading-relaxed text-muted-foreground"
                                    >
                                        {isZh ? meta.focusSummaryZh : meta.focusSummary}
                                    </span>
                                    <span className="mt-1 inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-primary">
                                        <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        {t.input.storybookShelfPlay}
                                    </span>
                                </button>
                                {canRead && onRead && (
                                    <button
                                        type="button"
                                        onClick={(event) => onRead(meta.pack, event.currentTarget)}
                                        data-testid={`read-tome-${meta.pack.packId}`}
                                        aria-label={`${readLabel} · ${isZh ? meta.shortTitleZh : meta.shortTitle}`}
                                        className="inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-2 rounded-2xl border-2 border-border bg-background/70 px-4 py-2 text-sm font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    >
                                        <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        <span className="min-w-0 break-words">{readLabel}</span>
                                    </button>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
