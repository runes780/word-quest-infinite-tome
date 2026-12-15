
'use client';

import { useId } from 'react';
import { BookOpen, PlayCircle } from 'lucide-react';
import { STARTER_UNIT_PACKS, type StarterPackMeta } from '@/lib/data/starterUnitPacks';
import type { ReviewedUnitPack } from '@/lib/data/unitPack';
import type { translations } from '@/lib/translations';

interface StorybookShelfProps {
    t: (typeof translations)['en'];
    language: 'en' | 'zh';
    /** Launches the chapter's pack as a local session; the owner decides how (never an AI request). */
    onLaunch: (pack: ReviewedUnitPack) => void;
}

/**
 * Chapters after the first. Chapter 1 keeps its own "Play the Golden Storybook Pack" button right
 * above the shelf, so listing it again would be a duplicate launch path for the same session.
 */
export const STORYBOOK_SHELF_CHAPTERS: readonly StarterPackMeta[] = STARTER_UNIT_PACKS.filter((meta) => meta.chapterNumber > 1);

function fill(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/**
 * Storybook Shelf · Pedagogy V2 / P11, V3 / Q02.
 *
 * The later chapters of the built-in, zero-key storybook library (Moonlit Botanical Observatory,
 * Harbor of Whispering Maps, Lantern Market of Irregular Verbs), each as one calm launch card inside
 * `pack-shortcuts`. The shelf is presentation only: a tap hands the chapter's reviewed pack to
 * `onLaunch`, which is the same `startSessionFromPack` path the Golden button uses, so nothing here
 * touches the store, the AI pipeline, or settings, and it stays on the desk in Kid Focus Mode because
 * the pack section does. The list is derived from `STARTER_UNIT_PACKS`, so a new chapter appears here
 * (and only here) as soon as it is added to the catalogue, in chapter order.
 *
 * Accessibility: a real `<button>` per chapter (>= 44px, full-width, text tokens that hold WCAG AA in
 * light and dark), the visible card text *is* the accessible name (no `aria-label` that could drift
 * from it), `min-w-0` + `break-words` so a long bilingual title wraps instead of overflowing a 375px
 * viewport (one card per row on a phone, two columns from `sm`), and no animation, so nothing needs a
 * reduced-motion branch.
 */
export function StorybookShelf({ t, language, onLaunch }: StorybookShelfProps) {
    const headingId = useId();
    const isZh = language === 'zh';
    return (
        <div className="mt-4" data-testid="storybook-shelf">
            <h3
                id={headingId}
                className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-primary"
            >
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                {t.input.storybookShelfTitle}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.input.storybookShelfHint}</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2" aria-labelledby={headingId}>
                {STORYBOOK_SHELF_CHAPTERS.map((meta) => (
                    <li key={meta.pack.packId} className="min-w-0">
                        <button
                            type="button"
                            onClick={() => onLaunch(meta.pack)}
                            data-testid={`play-starter-pack-${meta.pack.packId}`}
                            className="flex min-h-[44px] w-full min-w-0 flex-col items-start gap-1.5 rounded-2xl border-2 border-primary/30 bg-background/70 px-4 py-3 text-left transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            <span className="flex w-full min-w-0 flex-wrap items-center gap-2">
                                <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-foreground">
                                    {isZh ? meta.badgeZh : meta.badge}
                                </span>
                                <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground">
                                    {fill(t.input.storybookShelfItems, { count: meta.pack.items.length })}
                                </span>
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
                    </li>
                ))}
            </ul>
        </div>
    );
}
