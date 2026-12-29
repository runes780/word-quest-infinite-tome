'use client';

import { BookOpen, Feather, Sparkles } from 'lucide-react';
import { StorySceneIllustration } from '@/components/story/StorySceneArt';
import { tomeReaderCopy } from '@/components/story/tomeReaderCopy';
import type { TomeContinuationSuggestion } from '@/lib/data/tomeContinuity';
import type { ReviewedUnitPack } from '@/lib/data/unitPack';
import type { MemoryEchoLaunch } from '@/lib/data/retentionProbeResolver';

interface ContinueTomeCardProps {
    suggestion: TomeContinuationSuggestion;
    language: 'en' | 'zh';
    onLaunchChapter: (pack: ReviewedUnitPack) => void;
    onLaunchMemoryEcho: (launch: MemoryEchoLaunch) => void;
    /**
     * Optional (Living Tome V6 closure): opens the suggested chapter's Read My Tome dialog. When provided, a calm
     * secondary "Read My Tome / 翻阅书页" button sits beside the primary Continue CTA for a chapter that already
     * has a lit page or a written Page 6. The primary `continue-tome-cta` keeps its test id and behaviour.
     * The button element is handed back as `trigger` so the host can return focus to it when the reader closes.
     */
    onReadChapter?: (pack: ReviewedUnitPack, trigger: HTMLElement) => void;
}

/**
 * Single calm primary continuation card on the learner desk (Living Tome V6.1).
 *
 * Synthesizes Duolingo's single clear next step and Pok Pok's illustrated hardcover feel:
 * shows Lumi's narrative continuity greeting beside the chapter's offline inline SVG cover
 * and offers one >= 44px button to open the story or lift returning mist. Purely presentational.
 * A quiet secondary Read My Tome button (outline, not a filled block) lets a learner re-read what they
 * already lit without starting a session, and never competes with the one primary next step.
 */
export function ContinueTomeCard({
    suggestion,
    language,
    onLaunchChapter,
    onLaunchMemoryEcho,
    onReadChapter
}: ContinueTomeCardProps) {
    const isZh = language === 'zh';
    const chapterTitle = isZh ? suggestion.chapter.shortTitleZh : suggestion.chapter.shortTitle;
    const chapterBadge = isZh ? suggestion.chapter.badgeZh : suggestion.chapter.badge;
    const isEcho = suggestion.kind === 'memory-echo';
    const suggestedChapterState = suggestion.libraryProgress.byPackId[suggestion.chapter.pack.packId];
    // An unopened chapter's cover sits in gentle twilight mist, exactly as it does on the shelf; it warms up once visited.
    const coverLit = !isEcho && Boolean(suggestedChapterState?.started);
    const canRead = Boolean(
        onReadChapter &&
        suggestedChapterState &&
        (suggestedChapterState.litPages >= 1 || suggestedChapterState.hasMyPage)
    );
    const readLabel = tomeReaderCopy(language).readAction;

    const handleContinue = () => {
        if (isEcho && suggestion.memoryEcho) {
            onLaunchMemoryEcho(suggestion.memoryEcho);
            return;
        }
        onLaunchChapter(suggestion.chapter.pack);
    };

    return (
        <section
            aria-label={isZh ? '继续你的典籍故事' : 'Continue your storybook'}
            data-testid="continue-tome-card"
            data-continuation-kind={suggestion.kind}
            className="mb-5 overflow-hidden rounded-3xl border-2 border-primary/25 bg-card/85 p-4 shadow-soft backdrop-blur-sm sm:p-5"
        >
            <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
                <StorySceneIllustration
                    sceneId={suggestion.sceneId}
                    restored={coverLit}
                    testId="continue-tome-cover"
                />

                <div className="min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-primary">
                            {isEcho ? (
                                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            )}
                            {isEcho
                                ? (isZh ? '书页微光回响' : 'Returning Mist')
                                : chapterBadge}
                        </span>
                        <span
                            data-testid="continue-tome-book-progress"
                            className="text-xs font-semibold text-secondary-foreground"
                        >
                            {isZh
                                ? `全书已点亮 ${suggestion.libraryProgress.totalLitPages}/${suggestion.libraryProgress.totalStoryPages} 页`
                                : `${suggestion.libraryProgress.totalLitPages}/${suggestion.libraryProgress.totalStoryPages} pages lit`}
                        </span>
                        {suggestion.libraryProgress.authoredMyPagesCount > 0 && (
                            <span
                                data-testid="continue-tome-my-pages"
                                className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200"
                            >
                                <Feather className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>
                                    {isZh
                                        ? `已写 ${suggestion.libraryProgress.authoredMyPagesCount} 页续写`
                                        : `${suggestion.libraryProgress.authoredMyPagesCount} personal ${suggestion.libraryProgress.authoredMyPagesCount === 1 ? 'page' : 'pages'}`}
                                </span>
                            </span>
                        )}
                    </div>

                    <h2 className="font-display text-xl font-bold leading-snug text-foreground">
                        {chapterTitle}
                    </h2>

                    <p className="text-sm leading-relaxed text-muted-foreground" data-testid="continue-tome-lumi-line">
                        {isZh ? suggestion.lumiLine.zh : suggestion.lumiLine.en}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                            type="button"
                            onClick={handleContinue}
                            data-testid="continue-tome-cta"
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-black text-primary-foreground shadow transition-colors hover:bg-primary/90 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{isZh ? suggestion.ctaLabel.zh : suggestion.ctaLabel.en}</span>
                        </button>
                        {canRead && onReadChapter && (
                            <button
                                type="button"
                                onClick={(event) => onReadChapter(suggestion.chapter.pack, event.currentTarget)}
                                data-testid="read-tome-cta"
                                aria-label={`${readLabel} · ${chapterTitle}`}
                                className="inline-flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-xl border-2 border-border bg-background/70 px-4 py-2.5 text-sm font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                            >
                                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span>{readLabel}</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}
