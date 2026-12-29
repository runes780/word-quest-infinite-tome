'use client';

import { useMemo, useState } from 'react';
import { BookOpen, Languages, Sparkles, Volume2, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Monster } from '@/store/gameStore';
import type { translations } from '@/lib/translations';
import { getStoryChapterForPack, type StoryChapterPage } from '@/lib/data/storyChapter';
import { splitStorySentences } from '@/lib/data/storyReadAlong';
import { StorySceneIllustration } from '@/components/story/StorySceneArt';
import { StoryParagraph } from '@/components/story/StoryParagraph';
import { TomeCompanion } from '@/components/TomeCompanion';
import { gremlinForObjective, gremlinName } from '@/lib/data/gremlins';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import { speakText } from '@/lib/tts';

export interface StorybookStageProps {
    currentQuestion: Monster;
    /** Active unit pack ID (from question provenance or registered pack), used to pick chapter art. */
    packId?: string | null;
    /** Bilingual chapter or encounter title shown in the stage caption. */
    chapterTitle: string;
    currentIndex: number;
    totalQuestions: number;
    showResult: boolean;
    isCorrect: boolean;
    /** Honours the Narration (TTS) setting for the unveiled story page. */
    ttsEnabled?: boolean;
    language: 'en' | 'zh';
    t: (typeof translations)['en'];
}

/**
 * Pure helper: maps the learner's zero-based question index across a chapter's pages
 * so each stretch of a pack session previews a distinct illustrated scene.
 */
export function selectStageStoryPage(
    pages: readonly StoryChapterPage[],
    currentIndex: number,
    totalQuestions: number
): StoryChapterPage | null {
    if (pages.length === 0) return null;
    const safeTotal = Math.max(1, Math.floor(totalQuestions));
    const clampedIndex = Math.min(Math.max(0, Math.floor(currentIndex)), safeTotal - 1);
    const pageIndex = Math.min(
        pages.length - 1,
        Math.floor((clampedIndex * pages.length) / safeTotal)
    );
    return pages[pageIndex] ?? pages[0];
}

/**
 * Calm inline-SVG fallback vignette for custom `.wqpack.json` imports or Evidence Expeditions
 * that do not map to one of the six built-in illustrated chapters. Offline-safe, zero network.
 */
function GenericTomeVignette({ restored }: { restored: boolean }) {
    return (
        <div
            aria-hidden="true"
            data-testid="storybook-stage-folio"
            data-restored={restored ? 'true' : 'false'}
            className={cn(
                'story-scene overflow-hidden rounded-2xl border transition-colors motion-reduce:transition-none',
                restored ? 'border-amber-500/50' : 'border-border'
            )}
        >
            <svg viewBox="0 0 320 180" className="block aspect-video w-full" focusable="false" aria-hidden="true">
                <rect width={320} height={180} className="story-scene-sky" />
                <rect y={148} width={320} height={32} className="story-scene-stone" />
                {/* Open storybook silhouette */}
                <path
                    d="M72 132 Q116 116 160 128 Q204 116 248 132 L248 64 Q204 48 160 62 Q116 48 72 64 Z"
                    className="story-scene-silver story-scene-stroke-ink"
                    strokeWidth={2}
                />
                <line x1={160} y1={62} x2={160} y2={128} className="story-scene-stroke-ink" strokeWidth={2} />
                {/* Page ink lines */}
                <g className="story-scene-stroke-stone" strokeWidth={2} strokeLinecap="round" opacity={0.7}>
                    <line x1={90} y1={80} x2={142} y2={76} />
                    <line x1={90} y1={94} x2={140} y2={90} />
                    <line x1={90} y1={108} x2={132} y2={105} />
                    <line x1={178} y1={76} x2={230} y2={80} />
                    <line x1={178} y1={90} x2={228} y2={94} />
                    <line x1={178} y1={105} x2={220} y2={108} />
                </g>
                {/* Warm lantern star above the open tome */}
                <circle
                    cx={160}
                    cy={34}
                    r={restored ? 14 : 9}
                    className={restored ? 'story-scene-glow' : 'story-scene-window'}
                    opacity={restored ? 0.9 : 0.45}
                />
                <path
                    d="M160 22 L163 31 L172 34 L163 37 L160 46 L157 37 L148 34 L157 31 Z"
                    className="story-scene-gold story-scene-stroke-ink"
                    strokeWidth={1}
                />
                {!restored && (
                    <g className="story-scene-fog">
                        <rect width={320} height={180} opacity={0.2} />
                        <ellipse cx={160} cy={142} rx={120} ry={16} opacity={0.42} />
                    </g>
                )}
            </svg>
        </div>
    );
}

/**
 * Illuminated Storybook Stage (EdTech UX unification).
 *
 * Replaces the legacy RPG `BattleScene` (Hero vs. Monster, diagonal VS, damage flashes) during
 * zero-penalty Storybook Unit Pack sessions and Evidence Expeditions. Pairs a live chapter
 * illustration (fogged while thinking, illuminated in warm lantern light when solved) with Lumi
 * and the active Misconception Gremlin — zero combat chrome, zero answer leakage, zero network.
 */
/** Pack provenance as it rides on pack monsters at runtime (not part of the base `Monster` type). */
type PackProvenance = { packId?: string; contentPackId?: string };

export function StorybookStage({
    currentQuestion,
    packId,
    chapterTitle,
    currentIndex,
    totalQuestions,
    showResult,
    isCorrect,
    ttsEnabled = false,
    language,
    t
}: StorybookStageProps) {
    const isZh = language === 'zh';
    const [showZhStory, setShowZhStory] = useState(false);
    const [seenQuestionId, setSeenQuestionId] = useState(currentQuestion.id);
    if (seenQuestionId !== currentQuestion.id) {
        setSeenQuestionId(currentQuestion.id);
        setShowZhStory(false);
    }

    const provenance = currentQuestion as Monster & PackProvenance;
    const resolvedPackId = provenance.contentPackId ?? provenance.packId ?? packId ?? null;
    const chapter = getStoryChapterForPack(resolvedPackId);
    const activePage = chapter
        ? selectStageStoryPage(chapter.pages, currentIndex, totalQuestions)
        : null;
    const gremlin = gremlinForObjective(currentQuestion.learningObjectiveId);
    const objectiveLabel = objectiveTitle(currentQuestion.learningObjectiveId, language);
    const pageIlluminated = showResult && isCorrect;
    const unveiledSentences = useMemo(
        () => (pageIlluminated && activePage ? splitStorySentences(activePage.paragraph) : []),
        [pageIlluminated, activePage]
    );
    const isRepairRound = Boolean(currentQuestion.isImmediateRepair);
    const companionCopy = t.battle.companion;
    const nudge = companionCopy.nudges[currentQuestion.type] ?? companionCopy.nudges.default;

    const statusLine = pageIlluminated
        ? (isZh ? '书页已点亮，迷雾散开了！' : 'Page illuminated — the mist lifted!')
        : showResult && !isCorrect
            ? (isZh ? '发现小陷阱，点开右侧抽屉一起修好它。' : 'Trap spotted — check the repair drawer to fix it together.')
            : isRepairRound
                ? (isZh ? '修复轮：点亮琥珀修复火花，不扣任何分数。' : 'Repair round: light the amber spark — zero penalty.')
                : (isZh ? '独立作答，点亮这一页故事插画。' : 'Answer to lift the mist and illuminate this page.');

    return (
        <aside
            aria-label={isZh ? '故事书修复舞台' : 'Storybook restoration stage'}
            data-testid="storybook-stage"
            data-illuminated={pageIlluminated ? 'true' : 'false'}
            className={cn(
                'flex flex-col justify-between gap-4 rounded-3xl border-2 bg-card/65 p-5 shadow-soft backdrop-blur-sm transition-colors motion-reduce:transition-none',
                pageIlluminated
                    ? 'border-amber-500/45 bg-amber-500/5'
                    : showResult && !isCorrect
                        ? 'border-amber-500/35 bg-card/75'
                        : 'border-primary/15'
            )}
        >
            <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-primary">
                        <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{activePage ? (isZh ? `插画第 ${activePage.pageNumber} 页` : `Illustration · Page ${activePage.pageNumber}`) : chapterTitle}</span>
                    </p>
                    {gremlin && (
                        <span
                            data-testid="storybook-stage-gremlin"
                            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/75 px-2.5 py-1 text-xs font-bold text-foreground"
                        >
                            <span
                                className="inline-grid h-5 w-5 place-items-center rounded-full text-xs font-black text-foreground"
                                style={{ backgroundColor: `${gremlin.accent.hex}26` }}
                                aria-hidden="true"
                            >
                                {gremlin.glyph}
                            </span>
                            <span>{gremlinName(gremlin, language)}</span>
                        </span>
                    )}
                </div>

                {activePage ? (
                    <StorySceneIllustration sceneId={activePage.sceneId} restored={pageIlluminated} />
                ) : (
                    <GenericTomeVignette restored={pageIlluminated} />
                )}

                <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-display text-base font-bold text-foreground" data-testid="storybook-stage-scene-title">
                        {activePage ? (isZh ? activePage.titleZh : activePage.title) : objectiveLabel}
                    </p>
                    <span className="text-xs font-semibold text-muted-foreground">
                        {objectiveLabel}
                    </span>
                </div>
            </div>

            <div className="space-y-3">
                {/* Before answering, Lumi sits calmly in the stage so the question panel stays uncluttered.
                    Once answered, Lumi speaks inside the feedback drawer so there is never a duplicate companion. */}
                {!showResult ? (
                    <TomeCompanion
                        mood="curious"
                        message={nudge}
                        t={t}
                        language={language}
                        compact
                        hideLabel
                    />
                ) : (
                    <div
                        data-testid="storybook-stage-status"
                        className={cn(
                            'flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs font-bold leading-relaxed',
                            pageIlluminated
                                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                                : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                        )}
                    >
                        {pageIlluminated ? (
                            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                            <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>{statusLine}</span>
                    </div>
                )}

                {/* Living Tome V6.2: unveil the actual English story paragraph the instant the page is solved,
                    turning every correct answer into immediate narrative progress with zero pre-answer leakage.
                    Its highlighted words are tappable offline word notes (with "Hear word" when Narration is on). */}
                {pageIlluminated && activePage && (
                    <div
                        data-testid="storybook-stage-unveiled-story"
                        data-export-private="true"
                        className="space-y-2.5 rounded-2xl border border-amber-500/35 bg-background/85 p-3.5 shadow-card"
                    >
                        <div className="font-display">
                            <StoryParagraph
                                sentences={unveiledSentences}
                                highlightWords={activePage.highlightWords}
                                activeSentenceIndex={null}
                                language={language}
                                ttsEnabled={ttsEnabled}
                            />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {ttsEnabled && (
                                <button
                                    type="button"
                                    data-testid="storybook-stage-listen"
                                    onClick={() => speakText(activePage.paragraph, 'en-US')}
                                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-primary/35 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary/15 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                >
                                    <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>{isZh ? '听这一页故事' : 'Listen to page'}</span>
                                </button>
                            )}
                            <button
                                type="button"
                                data-testid="storybook-stage-zh-peek"
                                aria-expanded={showZhStory}
                                onClick={() => setShowZhStory((previous) => !previous)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-secondary/50 px-3 py-1.5 text-xs font-bold text-foreground transition-colors hover:border-primary hover:bg-primary/10 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                            >
                                <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                    {showZhStory
                                        ? (isZh ? '收起中文译文' : 'Hide Chinese')
                                        : (isZh ? '查看中文译文' : 'Peek Chinese')}
                                </span>
                            </button>
                        </div>
                        {showZhStory && (
                            <p
                                data-testid="storybook-stage-story-zh"
                                lang="zh-CN"
                                className="rounded-xl border border-border/70 bg-secondary/35 px-3 py-2 text-xs leading-relaxed text-foreground sm:text-sm"
                            >
                                {activePage.paragraphZh}
                            </p>
                        )}
                    </div>
                )}

                {!showResult && (
                    <p className="text-xs leading-relaxed text-muted-foreground" data-testid="storybook-stage-status">
                        {statusLine}
                    </p>
                )}
            </div>
        </aside>
    );
}
