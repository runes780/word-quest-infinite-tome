'use client';

import { BookOpen, ShieldCheck } from 'lucide-react';
import { StoryPageProgressBar, type StoryPageState } from './BattleHud';
import type { translations } from '@/lib/translations';

export interface StorybookPackHudProps {
    /** Bilingual chapter (pack) title, e.g. "Lost Clockwork Library: Past Tense & Story Clues". */
    chapterTitle: string;
    currentIndex: number;
    totalQuestions: number;
    /** Per-page states from `deriveStoryPageStates`, so completed repairs light amber repair sparks. */
    pageStates: readonly StoryPageState[];
    /** Already in the learner's UI language. */
    t: (typeof translations)['en'];
}

/**
 * Storybook Pack Restoration HUD (Pedagogy V2 / P08).
 *
 * The single header for a free-play Unit Pack session (`.wqpack.json` / Golden Pack). It
 * replaces the RPG battle HUD — hearts, level, XP, score, gold, merchant button, root
 * fragments — with one calm frame: which chapter is being restored, how many pages are
 * back (with amber repair sparks for repaired pages), which page is open now, and a
 * standing reassurance that a miss only opens a repair round. No animation, no timer,
 * no penalty imagery: reduced-motion safe and honest about the zero-penalty rule the
 * store applies to these sessions.
 */
export function StorybookPackHud({ chapterTitle, currentIndex, totalQuestions, pageStates, t }: StorybookPackHudProps) {
    const copy = t.battle.storybookHud;
    const safeTotal = Number.isFinite(totalQuestions) ? Math.max(0, Math.floor(totalQuestions)) : 0;
    const page = Math.min(Math.max(1, Math.floor(currentIndex) + 1), Math.max(1, safeTotal));

    return (
        <section
            className="mb-4 rounded-2xl border border-primary/25 bg-secondary/30 p-4 backdrop-blur-sm"
            aria-label={copy.label}
            data-testid="storybook-pack-hud"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-48">
                    <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.16em] text-primary">
                        <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {copy.label}
                    </p>
                    <h2 className="mt-1 text-lg font-black leading-tight text-foreground" data-testid="storybook-pack-chapter">
                        <span className="sr-only">{copy.chapterLabel}: </span>
                        {chapterTitle}
                    </h2>
                </div>
                <p
                    className="shrink-0 rounded-xl bg-background/70 px-3 py-2 text-xs font-black tabular-nums text-foreground"
                    data-testid="storybook-pack-counter"
                    data-page={page}
                    data-total={safeTotal}
                    aria-live="polite"
                    aria-atomic="true"
                >
                    {copy.pageCounter.replace('{current}', String(page)).replace('{total}', String(safeTotal))}
                </p>
            </div>

            <StoryPageProgressBar
                currentIndex={currentIndex}
                totalQuestions={safeTotal}
                pageStates={pageStates}
                t={t}
                className="mb-0 mt-3"
            />

            <p
                className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs font-semibold leading-relaxed text-amber-800 dark:text-amber-200"
                data-testid="storybook-pack-reassurance"
            >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{copy.reassurance}</span>
            </p>
        </section>
    );
}
