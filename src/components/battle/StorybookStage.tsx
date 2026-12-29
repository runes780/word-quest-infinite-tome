'use client';

import { useMemo, useState } from 'react';
import { BookOpen, Languages, Sparkles, Volume2, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Monster } from '@/store/gameStore';
import type { translations } from '@/lib/translations';
import { getStoryChapterForPack, type StoryChapterPage } from '@/lib/data/storyChapter';
import { buildHighlightPattern, splitStorySentences } from '@/lib/data/storyReadAlong';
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
 * Stable anchor of the unveiled story page. The feedback drawer's phone-only "jump to the story"
 * control (`BattleQuestionPanel`) scrolls this element into view, so the two components share one id.
 */
export const STORYBOOK_STAGE_UNVEILED_STORY_ID = 'storybook-stage-unveiled-story';

/** Pack provenance as it rides on pack monsters at runtime (not part of the base `Monster` type). */
type PackProvenance = { packId?: string; contentPackId?: string };

/**
 * The pack a stage question belongs to: the question's own provenance first, then the registered pack.
 * Shared with `BattleInterface`, which needs to know whether the stage will unveil a story page.
 */
export function resolveStagePackId(currentQuestion: Monster, packId?: string | null): string | null {
    const provenance = currentQuestion as Monster & PackProvenance;
    return provenance.contentPackId ?? provenance.packId ?? packId ?? null;
}

/** Clamps a session's raw `(currentIndex, totalQuestions)` to a safe zero-based index inside `[0, total - 1]`. */
function normalizeStageProgress(currentIndex: number, totalQuestions: number): { index: number; total: number } {
    const total = Math.max(1, Math.floor(Number.isFinite(totalQuestions) ? totalQuestions : 1));
    const index = Math.min(Math.max(0, Math.floor(Number.isFinite(currentIndex) ? currentIndex : 0)), total - 1);
    return { index, total };
}

/**
 * The ONE question → page mapping both selection helpers share. Questions are spread evenly across the
 * chapter, so a session longer than the chapter visits every page and a shorter one skips pages.
 */
function stagePageIndexFor(questionIndex: number, pageCount: number, total: number): number {
    return Math.min(pageCount - 1, Math.floor((questionIndex * pageCount) / total));
}

/**
 * Pure helper: maps the learner's zero-based question index across a chapter's pages
 * so each stretch of a pack session previews a distinct illustrated scene.
 *
 * Backward-compatible: `selectStageStoryBeat` always returns the very same page for the same inputs.
 */
export function selectStageStoryPage(
    pages: readonly StoryChapterPage[],
    currentIndex: number,
    totalQuestions: number
): StoryChapterPage | null {
    if (pages.length === 0) return null;
    const { index, total } = normalizeStageProgress(currentIndex, totalQuestions);
    const pageIndex = stagePageIndexFor(index, pages.length, total);
    return pages[pageIndex] ?? pages[0];
}

/** Which slice of a chapter page a question unveils (Living Tome V6.2 · beat-by-beat story). */
export interface StageStoryBeat {
    /** The chapter page this question previews; the same page `selectStageStoryPage` returns. */
    page: StoryChapterPage | null;
    /** 1-based position of this question among the session's questions that map to `page`. */
    beatIndex: number;
    /** How many of the session's questions map to `page`: `2` for a 10-question session over a 5-page chapter, `1` once the session is no longer than the chapter. */
    beatCount: number;
}

/**
 * Pure helper: the page a question maps to, plus which beat of that page it is.
 *
 * A 10-question session over 5 pages used to unveil the same full page twice in a row (Q1 and Q2 both
 * mapped to Page 1). The beats split that stretch into narrative progress: beat 1 unveils a leading
 * slice of the page's sentences and beat N the whole page (see `selectStageStoryBeatSentences`).
 */
export function selectStageStoryBeat(
    pages: readonly StoryChapterPage[],
    currentIndex: number,
    totalQuestions: number
): StageStoryBeat {
    const page = selectStageStoryPage(pages, currentIndex, totalQuestions);
    if (!page) return { page: null, beatIndex: 1, beatCount: 1 };
    const { index, total } = normalizeStageProgress(currentIndex, totalQuestions);
    const pageIndex = stagePageIndexFor(index, pages.length, total);
    // The questions that map to `pageIndex` are the half-open range [first, end): inverting the shared
    // mapping, `floor(i · pages / total) === pageIndex` exactly for ceil(pageIndex · total / pages) ≤ i
    // < ceil((pageIndex + 1) · total / pages). The last page's range ends at `total`, never beyond it.
    const firstQuestion = Math.ceil((pageIndex * total) / pages.length);
    const endQuestion = Math.ceil(((pageIndex + 1) * total) / pages.length);
    return {
        page,
        beatIndex: index - firstQuestion + 1,
        beatCount: Math.max(1, endQuestion - firstQuestion)
    };
}

/**
 * Pure helper: the sentences a beat unveils. A leading slice of the page that grows with each beat and is
 * the whole page on the last one, so every beat is forward progress and the final beat completes the page.
 *
 * Beat k of n unveils `ceil(sentences · k / n)` sentences. A partial slice is then extended forward
 * (never back, and never past the page) to the first sentence carrying a practised word, so every Beat 1
 * has a tappable Story Word Note instead of plain prose. A page with no practised word in its text keeps
 * the plain slice; nothing here scores, stores, or depends on anything but its arguments.
 */
export function selectStageStoryBeatSentences(
    sentences: readonly string[],
    highlightWords: readonly string[],
    beatIndex: number,
    beatCount: number
): string[] {
    if (sentences.length === 0 || beatCount <= 1 || beatIndex >= beatCount) return [...sentences];
    const count = Math.min(sentences.length, Math.max(1, Math.ceil((sentences.length * beatIndex) / beatCount)));
    const pattern = buildHighlightPattern(highlightWords);
    if (!pattern) return sentences.slice(0, count);
    // A fresh non-global probe: the highlight pattern carries the `g` flag, which makes `.test` stateful.
    const carriesHighlight = new RegExp(pattern.source, 'i');
    const firstWithHighlight = sentences.findIndex((sentence) => carriesHighlight.test(sentence));
    // Extend to the first sentence carrying a practised word when it lies past the natural slice; a page whose
    // declared words never occur in its text has nothing to reach for, so it keeps the plain slice.
    const unveiled = firstWithHighlight === -1 ? count : Math.max(count, firstWithHighlight + 1);
    return sentences.slice(0, unveiled);
}

/**
 * Splits a Simplified Chinese page translation at 。！？ (keeping each terminator) into sentences, so a
 * partial beat's "Peek Chinese" shows the matching part of the translation instead of the whole page.
 */
export function splitStorySentencesZh(paragraph: string): string[] {
    return paragraph.match(/[^。！？]+[。！？]?/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [];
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

    const chapter = getStoryChapterForPack(resolveStagePackId(currentQuestion, packId));
    // Living Tome V6.2: the page this question previews, and which beat of it this question unveils.
    const beat = chapter ? selectStageStoryBeat(chapter.pages, currentIndex, totalQuestions) : null;
    const activePage = beat?.page ?? null;
    const { beatIndex, beatCount } = beat ?? { beatIndex: 1, beatCount: 1 };
    const gremlin = gremlinForObjective(currentQuestion.learningObjectiveId);
    const objectiveLabel = objectiveTitle(currentQuestion.learningObjectiveId, language);
    const pageIlluminated = showResult && isCorrect;
    const pageSentences = useMemo(() => (activePage ? splitStorySentences(activePage.paragraph) : []), [activePage]);
    // Zero pre-answer leakage: the unveiled story only exists once the page is solved (`pageIlluminated`).
    // On a partial beat it is the leading slice of the page, growing to the whole page on the last beat.
    const unveiledSentences = useMemo(
        () => (pageIlluminated && activePage
            ? selectStageStoryBeatSentences(pageSentences, activePage.highlightWords, beatIndex, beatCount)
            : []),
        [pageIlluminated, activePage, pageSentences, beatIndex, beatCount]
    );
    const isPartialBeat = beatIndex < beatCount;
    // The optional Chinese peek mirrors exactly what the English has unveiled, so a partial beat never
    // tells the rest of the page ahead of its beats.
    const unveiledStoryZh = useMemo(
        () => (activePage && isPartialBeat
            ? splitStorySentencesZh(activePage.paragraphZh).slice(0, unveiledSentences.length).join('')
            : activePage?.paragraphZh ?? ''),
        [activePage, isPartialBeat, unveiledSentences.length]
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
                        id={STORYBOOK_STAGE_UNVEILED_STORY_ID}
                        data-testid="storybook-stage-unveiled-story"
                        data-export-private="true"
                        data-beat={isPartialBeat ? `${beatIndex}/${beatCount}` : 'complete'}
                        className="space-y-2.5 rounded-2xl border border-amber-500/35 bg-background/85 p-3.5 shadow-card scroll-mt-6"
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
                        {/* Beat-by-beat story: a calm continuation cue until the page is complete. Plain text on
                            purpose (the feedback drawer stays the single polite live region). */}
                        {isPartialBeat && (
                            <p
                                data-testid="storybook-stage-beat-cue"
                                data-beat-index={beatIndex}
                                data-beat-count={beatCount}
                                className="text-xs font-semibold leading-relaxed text-secondary-foreground"
                            >
                                {isZh
                                    ? `第 ${beatIndex}/${beatCount} 段 · 再解一题展开本页其余故事`
                                    : `Part ${beatIndex} of ${beatCount} · Solve the next question to reveal the rest of this page`}
                            </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                            {ttsEnabled && (
                                <button
                                    type="button"
                                    data-testid="storybook-stage-listen"
                                    onClick={() => speakText(unveiledSentences.join(' '), 'en-US')}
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
                                {unveiledStoryZh}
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
