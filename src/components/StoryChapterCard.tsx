'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BookAudio, Check, CloudFog, EyeOff, Languages, Rabbit, Snail, Speech, Square, Volume2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { translations } from '@/lib/translations';
import { speakText, stopSpeech } from '@/lib/tts';
import { STORY_READ_SPEEDS, splitStorySentences } from '@/lib/data/storyReadAlong';
import type { StoryChapterProgress } from '@/lib/data/storyChapter';
import { StorySceneIllustration } from '@/components/story/StorySceneArt';
import { StoryParagraph } from '@/components/story/StoryParagraph';
import { MyStoryPageCard } from '@/components/story/MyStoryPageCard';
import { useStoryReadAlong } from '@/components/story/useStoryReadAlong';

type Translations = typeof translations;

export interface StoryChapterCardProps {
    progress: StoryChapterProgress;
    language: 'en' | 'zh';
    t: Translations['en'];
    /** Honours the Narration (TTS) setting; hosts pass their store value. Defaults to `true`. */
    ttsEnabled?: boolean;
    /** Page 6 was inscribed or cleared inside the card (see `MyStoryPageCard`). Optional; hosts that only need the
     * desk's badges to refresh need nothing, because the card broadcasts the desk's local-data refresh event itself. */
    onMyPageChanged?: () => void;
}

/** Both language tables share one shape, so hosts cast the active one like every other component does. */
export function storyChapterTranslations(language: 'en' | 'zh'): Translations['en'] {
    return (language === 'zh' ? translations.zh : translations.en) as unknown as Translations['en'];
}

const BIG_BUTTON = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-black transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-60';
/**
 * Secondary copy. `--muted-foreground` resolves to ~4.2:1 on the light card (below AA for body text), so this
 * card uses the secondary-foreground token instead: dark slate in light mode, near-white in dark mode, both AA.
 */
const SECONDARY_TEXT = 'text-secondary-foreground';
/** Page-toolbar looks: an action to start, a calm outline, and the "running" state. */
const TOOLBAR_BUTTON = 'whitespace-normal text-center';
const PRIMARY_BUTTON = 'border-2 border-primary bg-primary text-primary-foreground hover:bg-primary/90';
const AMBER_BUTTON = 'border-2 border-amber-600/40 bg-amber-500/15 text-foreground hover:bg-amber-500/25';
const RUNNING_BUTTON = 'border-2 border-primary/40 bg-secondary text-secondary-foreground hover:bg-secondary/80';
const QUIET_BUTTON = 'border-2 border-border bg-background/70 text-foreground hover:border-primary/40';
const READ_ALOUD_DONE_BUTTON = 'border-2 border-emerald-600/50 bg-emerald-500/15 text-foreground hover:bg-emerald-500/25';

function formatCopy(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * Storybook Chapter Reader · Pedagogy V2 / P07, with the V3 / Q06 Read-Along fluency practice.
 *
 * The intrinsic payoff of a curriculum story pack: the learner reads (and optionally
 * listens to) the connected chapter their own correct answers restored. Purely
 * cosmetic: it derives everything from `StoryChapterProgress`, never writes to the
 * store, mastery, FSRS, or rewards, and an unrestored page only says the fog is still
 * there. `data-export-private` keeps story text out of Guardian/Report exports.
 *
 * Read-Along (restored pages): "Read Page Along" speaks the page one sentence at a time and
 * highlights each sentence as it is read; "0.75× Slow Story" slows every narration; and "I Read It
 * Aloud" is a purely local, zero-penalty self-check (nothing is scored, stored, or lost by skipping
 * it). When the device cannot play audio the page simply stays readable behind a calm note.
 *
 * Word notes (Living Tome V6): every underlined story word is tappable and opens one calm, offline,
 * bilingual Story Word Note right below the paragraph (`StoryParagraph`). A note's "Hear word" takes
 * the same single speech engine over from Listen and Read Page Along, which reset their own buttons
 * first. Nothing is scored, stored, or sent anywhere: a word note is a reading aid.
 *
 * Accessibility: real `<button>` tabs (≥ 44×44px) with roving tabindex and arrow-key
 * navigation, a labelled tabpanel, ≥ 44px Listen / Read-Along / translation toggles, text contrast
 * from the theme tokens in both modes, and every decorative animation (page fade,
 * breathing glow) disabled under `prefers-reduced-motion`.
 */
export function StoryChapterCard({ progress, language, t, ttsEnabled = true, onMyPageChanged }: StoryChapterCardProps) {
    const copy = t.storyChapter;
    const isZh = language === 'zh';
    const reduceMotion = useReducedMotion();
    const baseId = useId();
    const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

    const [activePageNumber, setActivePageNumber] = useState(() => progress.pages[0]?.page.pageNumber ?? 1);
    const [showChinese, setShowChinese] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const spokenRef = useRef(false);
    /** Page numbers the learner ticked as read aloud. Local only: no store, no mastery, no receipt. */
    const [readAloudPages, setReadAloudPages] = useState<readonly number[]>([]);

    // A different chapter (the host swapped the story) starts un-read: ticks belong to the chapter they were given in.
    const [seenPackId, setSeenPackId] = useState(progress.chapter.packId);
    if (seenPackId !== progress.chapter.packId) {
        setSeenPackId(progress.chapter.packId);
        setReadAloudPages([]);
    }

    const activeEntry = progress.pages.find((entry) => entry.page.pageNumber === activePageNumber) ?? progress.pages[0];
    const readAlong = useStoryReadAlong(activeEntry?.page.pageNumber ?? null, ttsEnabled);

    // Reset the translation peek whenever the shown page changes (previous-props pattern, no effect),
    // so every page invites an English-first read.
    const [seenPage, setSeenPage] = useState(activeEntry?.page.pageNumber ?? null);
    if (seenPage !== (activeEntry?.page.pageNumber ?? null)) {
        setSeenPage(activeEntry?.page.pageNumber ?? null);
        setShowChinese(false);
    }

    // Narration switched off mid-story (Settings): the audio is stopped by the effect below and the
    // button must not be left claiming the story is still being read.
    const [seenTtsEnabled, setSeenTtsEnabled] = useState(ttsEnabled);
    if (seenTtsEnabled !== ttsEnabled) {
        setSeenTtsEnabled(ttsEnabled);
        if (!ttsEnabled) setIsSpeaking(false);
    }

    const activeSentences = useMemo(
        () => (activeEntry?.restored ? splitStorySentences(activeEntry.page.paragraph) : []),
        [activeEntry]
    );

    // Stop any narration this card started when it unmounts (mission reset, leaving the summary).
    useEffect(() => () => {
        if (!spokenRef.current) return;
        spokenRef.current = false;
        stopSpeech();
    }, []);

    // Narration switched off mid-story (Settings): stop the audio too, without touching state in an effect.
    useEffect(() => {
        if (ttsEnabled || !spokenRef.current) return;
        spokenRef.current = false;
        stopSpeech();
    }, [ttsEnabled]);

    if (!activeEntry) return null;

    const page = activeEntry.page;
    const pageNumber = page.pageNumber;
    const panelId = `${baseId}-panel`;
    const chineseId = `${baseId}-zh`;
    const headingId = `${baseId}-title`;
    const canListen = ttsEnabled && progress.restoredPageCount > 0 && progress.fullRestoredNarrationText.length > 0;
    const showListenButton = progress.restoredPageCount > 0 && ttsEnabled;
    const note = progress.allRestored
        ? copy.allRestoredNote
        : progress.restoredPageCount === 0
            ? copy.noneRestoredNote
            : copy.partialNote;
    const readAloudChecked = readAloudPages.includes(pageNumber);
    const readAloudDoneCount = progress.pages.filter(({ page: done, restored }) => restored && readAloudPages.includes(done.pageNumber)).length;

    // One speech engine: whichever of the page read-along and the full-chapter narration starts last takes it over.
    const handleToggleReadAlong = () => {
        if (readAlong.isActive) {
            readAlong.stop();
            return;
        }
        if (!readAlong.canStart) return;
        spokenRef.current = false;
        setIsSpeaking(false);
        readAlong.start(activeSentences);
    };

    const handleToggleListen = () => {
        if (isSpeaking) {
            spokenRef.current = false;
            stopSpeech();
            setIsSpeaking(false);
            return;
        }
        if (!canListen) return;
        readAlong.stop();
        if (readAlong.speed === 'slow') speakText(progress.fullRestoredNarrationText, 'en-US', { rate: STORY_READ_SPEEDS.slow });
        else speakText(progress.fullRestoredNarrationText, 'en-US');
        spokenRef.current = true;
        setIsSpeaking(true);
    };

    const handleToggleReadAloud = () => {
        setReadAloudPages((checked) => (checked.includes(pageNumber) ? checked.filter((number) => number !== pageNumber) : [...checked, pageNumber]));
    };

    // A word note's "Hear word" takes the one speech engine over, exactly as Read Page Along and Listen do
    // for each other: the page read-along stops (a no-op when none is running) and Listen goes back to
    // inviting, before the word itself is spoken.
    const yieldSpeechForWordNote = () => {
        readAlong.stop();
        spokenRef.current = false;
        setIsSpeaking(false);
    };

    // Leaving the page ends its read-along (it is about this page only); the full-chapter narration keeps playing.
    const selectPage = (nextPageNumber: number) => {
        if (nextPageNumber === pageNumber) return;
        readAlong.stop();
        setActivePageNumber(nextPageNumber);
    };

    const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
        const last = progress.pages.length - 1;
        let nextIndex: number;
        switch (event.key) {
            case 'ArrowRight':
            case 'ArrowDown':
                nextIndex = index === last ? 0 : index + 1;
                break;
            case 'ArrowLeft':
            case 'ArrowUp':
                nextIndex = index === 0 ? last : index - 1;
                break;
            case 'Home':
                nextIndex = 0;
                break;
            case 'End':
                nextIndex = last;
                break;
            default:
                return;
        }
        event.preventDefault();
        selectPage(progress.pages[nextIndex].page.pageNumber);
        tabRefs.current[nextIndex]?.focus();
    };

    return (
        <section
            aria-labelledby={headingId}
            data-testid="story-chapter-card"
            data-export-private="true"
            data-reduced-motion={reduceMotion ? 'true' : 'false'}
            data-language={language}
            data-restored-pages={progress.restoredPageCount}
            data-read-speed={readAlong.speed}
            className="rounded-3xl border border-amber-500/40 bg-gradient-to-br from-amber-500/15 via-orange-400/5 to-card p-4 text-left shadow-lg backdrop-blur-sm sm:p-5"
        >
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-48">
                    <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.18em] text-foreground">
                        <CloudFog className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {copy.eyebrow}
                    </p>
                    <h3 id={headingId} className="mt-1 text-xl font-black leading-tight text-foreground sm:text-2xl">
                        {isZh ? progress.chapter.titleZh : progress.chapter.title}
                    </h3>
                    <p className={cn('mt-0.5 text-sm font-semibold', SECONDARY_TEXT)}>
                        {isZh ? progress.chapter.subtitleZh : progress.chapter.subtitle}
                    </p>
                </div>
                <div className="flex w-full min-w-0 flex-col items-stretch gap-2 sm:w-auto sm:shrink-0 sm:items-end">
                    <span
                        data-testid="story-chapter-progress"
                        className="inline-flex min-h-8 items-center justify-center rounded-full bg-background/80 px-3 text-xs font-black text-foreground"
                    >
                        {formatCopy(copy.progress, { restored: progress.restoredPageCount, total: progress.totalPages })}
                    </span>
                    {showListenButton && (
                        <button
                            type="button"
                            data-testid="story-chapter-listen"
                            data-speaking={isSpeaking ? 'true' : 'false'}
                            onClick={handleToggleListen}
                            disabled={!canListen}
                            className={cn(
                                BIG_BUTTON,
                                'min-w-0 whitespace-normal text-center sm:w-auto',
                                isSpeaking
                                    ? 'border-2 border-primary/40 bg-secondary text-secondary-foreground hover:bg-secondary/80'
                                    : 'bg-primary text-primary-foreground hover:bg-primary/90'
                            )}
                        >
                            {isSpeaking ? <Square className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
                            {isSpeaking ? copy.stop : copy.listen}
                        </button>
                    )}
                </div>
            </header>

            <div
                role="tablist"
                aria-label={copy.pagesLabel}
                className="mt-4 flex flex-wrap gap-2"
            >
                {progress.pages.map(({ page: tabbedPage, restored }, index) => {
                    const selected = tabbedPage.pageNumber === pageNumber;
                    const tabId = `${baseId}-tab-${tabbedPage.pageNumber}`;
                    return (
                        <button
                            key={tabbedPage.pageNumber}
                            ref={(element) => { tabRefs.current[index] = element; }}
                            type="button"
                            role="tab"
                            id={tabId}
                            aria-selected={selected}
                            aria-controls={panelId}
                            tabIndex={selected ? 0 : -1}
                            data-testid={`story-page-tab-${tabbedPage.pageNumber}`}
                            data-restored={restored ? 'true' : 'false'}
                            onClick={() => selectPage(tabbedPage.pageNumber)}
                            onKeyDown={(event) => handleTabKeyDown(event, index)}
                            className={cn(
                                'inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-black transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                                selected
                                    ? 'border-primary bg-primary/15 text-foreground ring-2 ring-primary/40'
                                    : restored
                                        ? 'border-border bg-background/70 text-foreground hover:border-primary/40'
                                        : 'border-border bg-secondary/50 text-foreground hover:border-primary/40'
                            )}
                        >
                            {restored
                                ? <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                : <CloudFog className="h-4 w-4 shrink-0" aria-hidden="true" />}
                            <span>{formatCopy(copy.pageTab, { number: tabbedPage.pageNumber })}</span>
                            <span className="sr-only">{restored ? copy.pageRestored : copy.pageFogged}</span>
                        </button>
                    );
                })}
            </div>

            <motion.div
                key={pageNumber}
                id={panelId}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-${pageNumber}`}
                tabIndex={0}
                data-testid="story-chapter-page-view"
                data-restored={activeEntry.restored ? 'true' : 'false'}
                data-page={pageNumber}
                data-read-along={readAlong.isActive ? 'true' : 'false'}
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduceMotion ? undefined : { duration: 0.25, ease: 'easeOut' }}
                className="mt-4 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
                <StorySceneIllustration sceneId={page.sceneId} restored={activeEntry.restored} />

                {activeEntry.restored ? (
                    <div className="mt-4">
                        <h4 className="text-lg font-black leading-tight text-foreground">
                            <span data-testid="story-page-title">{isZh ? page.titleZh : page.title}</span>
                            <span className={cn('ml-2 text-xs font-bold', SECONDARY_TEXT)}>{isZh ? page.title : page.titleZh}</span>
                        </h4>
                        <StoryParagraph
                            sentences={activeSentences}
                            highlightWords={page.highlightWords}
                            activeSentenceIndex={readAlong.activeSentenceIndex}
                            language={language}
                            ttsEnabled={ttsEnabled}
                            onHearWord={yieldSpeechForWordNote}
                        />
                        {readAlong.fallback && (
                            <p
                                role="status"
                                data-testid="story-audio-note"
                                data-fallback-reason={readAlong.fallback}
                                className="mt-3 text-sm font-medium leading-relaxed text-amber-700 dark:text-amber-300"
                            >
                                {readAlong.fallback === 'unsupported' ? copy.audioUnavailable : copy.audioFailed}
                            </p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                data-testid="story-read-along-button"
                                data-speaking={readAlong.isActive ? 'true' : 'false'}
                                data-read-along-status={readAlong.status}
                                onClick={handleToggleReadAlong}
                                disabled={!readAlong.isActive && !readAlong.canStart}
                                className={cn(BIG_BUTTON, TOOLBAR_BUTTON, readAlong.isActive ? RUNNING_BUTTON : PRIMARY_BUTTON)}
                            >
                                {readAlong.isActive ? <Square className="h-4 w-4" aria-hidden="true" /> : <BookAudio className="h-4 w-4" aria-hidden="true" />}
                                {readAlong.isActive ? copy.readAlongStop : copy.readAlong}
                            </button>
                            {showListenButton && (
                                <button
                                    type="button"
                                    data-testid="story-speed-toggle"
                                    aria-pressed={readAlong.speed === 'slow'}
                                    onClick={() => readAlong.toggleSpeed(activeSentences)}
                                    className={cn(BIG_BUTTON, TOOLBAR_BUTTON, readAlong.speed === 'slow' ? RUNNING_BUTTON : AMBER_BUTTON)}
                                >
                                    {readAlong.speed === 'slow' ? <Snail className="h-4 w-4" aria-hidden="true" /> : <Rabbit className="h-4 w-4" aria-hidden="true" />}
                                    {readAlong.speed === 'slow' ? copy.speedSlow : copy.speedNormal}
                                </button>
                            )}
                            <button
                                type="button"
                                data-testid="story-chapter-toggle-zh"
                                aria-expanded={showChinese}
                                // Only reference the translation once it is mounted; an aria-controls idref must resolve.
                                aria-controls={showChinese ? chineseId : undefined}
                                onClick={() => setShowChinese((visible) => !visible)}
                                className={cn(BIG_BUTTON, TOOLBAR_BUTTON, AMBER_BUTTON)}
                            >
                                {showChinese ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Languages className="h-4 w-4" aria-hidden="true" />}
                                {showChinese ? copy.hideTranslation : copy.showTranslation}
                            </button>
                            <button
                                type="button"
                                data-testid="story-read-aloud-check"
                                aria-pressed={readAloudChecked}
                                onClick={handleToggleReadAloud}
                                className={cn(BIG_BUTTON, TOOLBAR_BUTTON, readAloudChecked ? READ_ALOUD_DONE_BUTTON : QUIET_BUTTON)}
                            >
                                {readAloudChecked ? <Check className="h-4 w-4" aria-hidden="true" /> : <Speech className="h-4 w-4" aria-hidden="true" />}
                                {readAloudChecked ? copy.readAloudDone : copy.readAloudCheck}
                            </button>
                        </div>
                        {/* Not a live region: the toggle's aria-pressed already tells AT users the outcome, and the
                            summary page keeps exactly one polite status region (Lumi's proud bubble). */}
                        <p data-testid="story-read-aloud-progress" className={cn('mt-2 text-xs font-semibold leading-relaxed', SECONDARY_TEXT)}>
                            {formatCopy(copy.readAloudProgress, { checked: readAloudDoneCount, total: progress.restoredPageCount })}
                        </p>
                        {showChinese && (
                            <p
                                id={chineseId}
                                data-testid="story-paragraph-zh"
                                lang="zh-CN"
                                className="mt-3 rounded-2xl border border-border bg-background/60 p-3 text-base leading-7 text-foreground [overflow-wrap:anywhere]"
                            >
                                {page.paragraphZh}
                            </p>
                        )}
                    </div>
                ) : (
                    <div className="mt-4 rounded-2xl border border-dashed border-border bg-background/40 px-4 py-5 text-center">
                        <CloudFog className={cn('mx-auto h-6 w-6', SECONDARY_TEXT)} aria-hidden="true" />
                        <h4 className="mt-2 text-base font-black text-foreground">{formatCopy(copy.foggedTitle, { number: pageNumber })}</h4>
                        <p data-testid="story-page-fogged" className={cn('mt-1 text-sm font-medium leading-relaxed', SECONDARY_TEXT)}>
                            {formatCopy(copy.foggedBody, { number: pageNumber })}
                        </p>
                    </div>
                )}
            </motion.div>

            <p className={cn('mt-3 text-xs font-semibold leading-relaxed', SECONDARY_TEXT)}>{note}</p>

            <MyStoryPageCard progress={progress} language={language} ttsEnabled={ttsEnabled} onMyPageChanged={onMyPageChanged} />
        </section>
    );
}
