'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, CloudFog, EyeOff, Languages, Square, Volume2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { translations } from '@/lib/translations';
import { speakText, stopSpeech } from '@/lib/tts';
import type { StoryChapterProgress, StorySceneId } from '@/lib/data/storyChapter';

type Translations = typeof translations;

export interface StoryChapterCardProps {
    progress: StoryChapterProgress;
    language: 'en' | 'zh';
    t: Translations['en'];
    /** Honours the Narration (TTS) setting; hosts pass their store value. Defaults to `true`. */
    ttsEnabled?: boolean;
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

// ---------------------------------------------------------------------------
// Inline, offline-safe scene art. Every scene is drawn once and coloured only
// through the --sc-* palette classes in globals.css (keyed on the wrapper's
// data-restored attribute), so the same drawing is a warm illuminated vignette
// when restored and a fogged silhouette when not, in both themes.
// ---------------------------------------------------------------------------

/** A soft light halo that breathes slowly; static under `prefers-reduced-motion`. */
function BreathingGlow({ cx, cy, r, opacity = 0.4 }: { cx: number; cy: number; r: number; opacity?: number }) {
    const reduceMotion = useReducedMotion();
    return (
        <motion.circle
            cx={cx}
            cy={cy}
            r={r}
            className="story-scene-glow"
            initial={false}
            animate={reduceMotion ? { opacity } : { opacity: [opacity * 0.55, opacity, opacity * 0.55] }}
            transition={reduceMotion ? undefined : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
        />
    );
}

function Gear({ cx, cy, r, teeth = 8, className, hub }: { cx: number; cy: number; r: number; teeth?: number; className: string; hub: string }) {
    const toothLength = Math.max(3, r * 0.32);
    const toothWidth = Math.max(3, r * 0.36);
    return (
        <g transform={`translate(${cx} ${cy})`}>
            <g className={className}>
                <circle r={r} />
                {Array.from({ length: teeth }, (_, index) => (
                    <rect
                        key={index}
                        x={-toothWidth / 2}
                        y={-r - toothLength}
                        width={toothWidth}
                        height={toothLength + 2}
                        rx={1}
                        transform={`rotate(${(360 / teeth) * index})`}
                    />
                ))}
            </g>
            <circle r={Math.max(2, r * 0.34)} className={hub} />
        </g>
    );
}

function BookRow({ y, x, heights, tones }: { y: number; x: number; heights: number[]; tones: string[] }) {
    // Pure accumulation (the React Compiler lint forbids reassigning a closure variable during render).
    const books = heights.reduce<Array<{ left: number; width: number; height: number; tone: string }>>((placed, height, index) => {
        const width = 5 + ((index * 7) % 4);
        const previous = placed[placed.length - 1];
        const left = previous ? previous.left + previous.width + 2 : x;
        return [...placed, { left, width, height, tone: tones[index % tones.length] }];
    }, []);
    return (
        <g>
            {books.map((book, index) => (
                <rect key={index} x={book.left} y={y - book.height} width={book.width} height={book.height} rx={0.5} className={book.tone} />
            ))}
        </g>
    );
}

/** [x, y] anchor points along the birthday bunting curve. */
const BUNTING: ReadonlyArray<readonly [number, number]> = [[36, 24], [76, 28], [116, 30], [156, 31], [196, 30], [236, 28], [276, 24]];
/** [x, archY]: where each lantern cord meets the hall arch. */
const LANTERNS: ReadonlyArray<readonly [number, number]> = [[96, 38.5], [160, 30], [224, 38.5]];

const SCENE_ART: Record<StorySceneId, ReactNode> = {
    'clock-gate': (
        <>
            <circle cx={36} cy={38} r={18} className="story-scene-glow" />
            <circle cx={36} cy={38} r={11} className="story-scene-gold" />
            {/* Stone gate with the great clock stuck at nine o'clock */}
            <path d="M86 150 V82 A74 74 0 0 1 234 82 V150 Z" className="story-scene-stone" />
            <path d="M124 150 V104 A36 36 0 0 1 196 104 V150 Z" className="story-scene-window" />
            <circle cx={160} cy={46} r={16} className="story-scene-silver story-scene-stroke-ink" strokeWidth={2} />
            <g className="story-scene-stroke-ink" strokeLinecap="round">
                <line x1={160} y1={31} x2={160} y2={34} strokeWidth={1.5} />
                <line x1={160} y1={58} x2={160} y2={61} strokeWidth={1.5} />
                <line x1={145} y1={46} x2={148} y2={46} strokeWidth={1.5} />
                <line x1={172} y1={46} x2={175} y2={46} strokeWidth={1.5} />
                <line x1={160} y1={46} x2={151} y2={46} strokeWidth={2.5} />
                <line x1={160} y1={46} x2={160} y2={36} strokeWidth={1.5} />
            </g>
            <circle cx={160} cy={46} r={1.8} className="story-scene-ink" />
            <rect x={134} y={142} width={52} height={4} className="story-scene-brass" />
            <rect x={144} y={138} width={32} height={4} className="story-scene-brass" />
            {/* Mia walking to the library */}
            <circle cx={58} cy={122} r={7} className="story-scene-ink" />
            <path d="M50 150 V136 Q58 128 66 136 V150 Z" className="story-scene-brass" />
            <g className="story-scene-stroke-ink" strokeWidth={3} strokeLinecap="round">
                <line x1={54} y1={150} x2={48} y2={158} />
                <line x1={62} y1={150} x2={68} y2={158} />
            </g>
            {/* Ava reading a map on the steps */}
            <circle cx={274} cy={124} r={7} className="story-scene-ink" />
            <path d="M266 150 V138 Q274 130 282 138 V150 Z" className="story-scene-silver" />
            <path d="M258 138 L290 134 L288 148 L256 152 Z" className="story-scene-window story-scene-stroke-ink" strokeWidth={1.5} />
        </>
    ),
    'brass-shelves': (
        <>
            {/* Clock-tower stairs climbing on the left */}
            <g className="story-scene-stone">
                <rect x={0} y={140} width={72} height={10} />
                <rect x={0} y={130} width={62} height={10} />
                <rect x={0} y={120} width={52} height={10} />
                <rect x={0} y={110} width={42} height={10} />
                <rect x={0} y={100} width={32} height={10} />
                <rect x={0} y={90} width={22} height={10} />
                <rect x={0} y={80} width={12} height={10} />
            </g>
            <rect x={244} y={22} width={46} height={50} rx={4} className="story-scene-window story-scene-stroke-stone" strokeWidth={3} />
            <g className="story-scene-stroke-stone" strokeWidth={2}>
                <line x1={267} y1={22} x2={267} y2={72} />
                <line x1={244} y1={47} x2={290} y2={47} />
            </g>
            {/* Hanging lamp */}
            <line x1={150} y1={0} x2={150} y2={22} className="story-scene-stroke-ink" strokeWidth={2} />
            <path d="M138 36 L162 36 L156 22 L144 22 Z" className="story-scene-brass" />
            <BreathingGlow cx={150} cy={40} r={22} opacity={0.4} />
            <circle cx={150} cy={40} r={4} className="story-scene-glow" />
            {/* Brass shelves with quiet books */}
            <g className="story-scene-brass">
                <rect x={86} y={70} width={146} height={5} />
                <rect x={86} y={110} width={146} height={5} />
                <rect x={86} y={150} width={146} height={5} />
            </g>
            <BookRow x={92} y={70} heights={[20, 15, 22, 17, 19, 14, 21]} tones={['story-scene-gold', 'story-scene-silver', 'story-scene-ink', 'story-scene-brass']} />
            <BookRow x={100} y={110} heights={[16, 21, 14, 19, 17, 22]} tones={['story-scene-ink', 'story-scene-gold', 'story-scene-brass', 'story-scene-silver']} />
            <BookRow x={92} y={150} heights={[18, 22, 15, 20, 16, 21, 14]} tones={['story-scene-brass', 'story-scene-silver', 'story-scene-gold', 'story-scene-ink']} />
            {/* Sleepy gears */}
            <Gear cx={268} cy={118} r={15} className="story-scene-gold" hub="story-scene-sky" />
            <Gear cx={294} cy={144} r={9} className="story-scene-brass" hub="story-scene-sky" />
            <g className="story-scene-glow">
                <circle cx={120} cy={90} r={1.5} />
                <circle cx={200} cy={86} r={1.2} />
                <circle cx={170} cy={132} r={1.5} />
            </g>
        </>
    ),
    'glowing-owl': (
        <>
            <rect x={0} y={112} width={320} height={5} className="story-scene-brass" />
            <rect x={18} y={117} width={8} height={33} className="story-scene-brass" />
            <rect x={294} y={117} width={8} height={33} className="story-scene-brass" />
            <BreathingGlow cx={160} cy={72} r={54} opacity={0.4} />
            {/* Owl silhouette */}
            <path d="M134 108 V66 A26 30 0 0 1 186 66 V108 Z" className="story-scene-brass" />
            <path d="M138 56 L146 42 L152 54 Z" className="story-scene-brass" />
            <path d="M182 56 L174 42 L168 54 Z" className="story-scene-brass" />
            <path d="M134 80 Q118 92 134 104 Z" className="story-scene-gold" />
            <path d="M186 80 Q202 92 186 104 Z" className="story-scene-gold" />
            <circle cx={149} cy={70} r={9} className="story-scene-glow" />
            <circle cx={171} cy={70} r={9} className="story-scene-glow" />
            <circle cx={149} cy={70} r={3.5} className="story-scene-ink" />
            <circle cx={171} cy={70} r={3.5} className="story-scene-ink" />
            <path d="M160 74 L155 82 L165 82 Z" className="story-scene-gold" />
            <g className="story-scene-stroke-ink" strokeWidth={2} strokeLinecap="round">
                <line x1={150} y1={108} x2={150} y2={112} />
                <line x1={170} y1={108} x2={170} y2={112} />
            </g>
            {/* Chess table with Leo and Ava */}
            <rect x={152} y={146} width={16} height={16} className="story-scene-stone" />
            <ellipse cx={160} cy={144} rx={34} ry={7} className="story-scene-brass" />
            <g transform="translate(148 133)">
                {[0, 1, 2, 3].map((row) => [0, 1, 2, 3].map((column) => (
                    <rect
                        key={`${row}-${column}`}
                        x={column * 6}
                        y={row * 2.5}
                        width={6}
                        height={2.5}
                        className={(row + column) % 2 === 0 ? 'story-scene-ink' : 'story-scene-silver'}
                    />
                )))}
            </g>
            <circle cx={112} cy={128} r={7} className="story-scene-ink" />
            <path d="M104 150 V138 Q112 132 120 138 V150 Z" className="story-scene-gold" />
            <circle cx={208} cy={128} r={7} className="story-scene-ink" />
            <path d="M200 150 V138 Q208 132 216 138 V150 Z" className="story-scene-silver" />
        </>
    ),
    'silver-gear': (
        <>
            {/* Birthday bunting for Mia */}
            <path d="M0 18 Q160 44 320 18" fill="none" className="story-scene-stroke-stone" strokeWidth={1.5} />
            {BUNTING.map(([x, y], index) => (
                <path
                    key={x}
                    d={`M${x} ${y} L${x + 8} ${y} L${x + 4} ${y + 10} Z`}
                    className={index % 2 === 0 ? 'story-scene-gold' : 'story-scene-silver'}
                />
            ))}
            {/* Fountain */}
            <ellipse cx={160} cy={150} rx={54} ry={10} className="story-scene-stone" />
            <ellipse cx={160} cy={148} rx={44} ry={6} className="story-scene-silver" />
            <rect x={152} y={118} width={16} height={32} className="story-scene-stone" />
            <ellipse cx={160} cy={118} rx={24} ry={6} className="story-scene-stone" />
            <ellipse cx={160} cy={116} rx={18} ry={4} className="story-scene-silver" />
            <g fill="none" className="story-scene-stroke-silver" strokeWidth={2} strokeLinecap="round">
                <path d="M160 112 Q150 128 146 146" />
                <path d="M160 112 Q170 128 174 146" />
            </g>
            {/* The silver gear, found beside the fountain */}
            <BreathingGlow cx={242} cy={138} r={30} opacity={0.4} />
            <Gear cx={242} cy={138} r={17} className="story-scene-silver" hub="story-scene-stone" />
            <circle cx={242} cy={138} r={17} fill="none" className="story-scene-stroke-ink" strokeWidth={1.5} opacity={0.5} />
            {/* Ava with her pocket */}
            <circle cx={72} cy={118} r={8} className="story-scene-ink" />
            <path d="M62 150 V132 Q72 124 82 132 V150 Z" className="story-scene-brass" />
            <rect x={66} y={138} width={10} height={7} rx={1.5} className="story-scene-gold" />
            <line x1={80} y1={136} x2={94} y2={142} className="story-scene-stroke-ink" strokeWidth={3} strokeLinecap="round" />
        </>
    ),
    'lantern-hall': (
        <>
            <rect x={26} y={30} width={14} height={120} className="story-scene-stone" />
            <rect x={280} y={30} width={14} height={120} className="story-scene-stone" />
            <rect x={20} y={150} width={26} height={6} className="story-scene-stone" />
            <rect x={274} y={150} width={26} height={6} className="story-scene-stone" />
            <path d="M40 60 Q160 0 280 60" fill="none" className="story-scene-stroke-stone" strokeWidth={6} />
            {/* Grey sky through the arch */}
            <path d="M130 150 V100 A30 30 0 0 1 190 100 V150 Z" className="story-scene-sky-2 story-scene-stroke-stone" strokeWidth={3} />
            <g className="story-scene-silver">
                <ellipse cx={150} cy={96} rx={16} ry={7} />
                <ellipse cx={172} cy={90} rx={14} ry={6} />
                <ellipse cx={160} cy={108} rx={22} ry={6} opacity={0.6} />
            </g>
            {/* Clockwork lanterns hanging from the arch */}
            {LANTERNS.map(([x, archY]) => (
                <g key={x}>
                    <line x1={x} y1={archY} x2={x} y2={44} className="story-scene-stroke-ink" strokeWidth={1.5} />
                    <rect x={x - 9} y={44} width={18} height={22} rx={6} className="story-scene-gold" />
                    <rect x={x - 3} y={40} width={6} height={4} className="story-scene-brass" />
                    <rect x={x - 3} y={66} width={6} height={4} className="story-scene-brass" />
                    <BreathingGlow cx={x} cy={55} r={20} opacity={0.45} />
                </g>
            ))}
            {/* The Infinite Tome, open and safe */}
            <rect x={146} y={140} width={28} height={10} className="story-scene-stone" />
            <BreathingGlow cx={160} cy={124} r={26} opacity={0.35} />
            <path d="M160 138 L138 130 L138 118 L160 126 Z" className="story-scene-silver" />
            <path d="M160 138 L182 130 L182 118 L160 126 Z" className="story-scene-window" />
            <line x1={160} y1={126} x2={160} y2={138} className="story-scene-stroke-stone" strokeWidth={2} />
            {/* Ava with her umbrella */}
            <path d="M50 122 Q66 104 82 122 Z" className="story-scene-gold" />
            <line x1={66} y1={112} x2={66} y2={122} className="story-scene-stroke-ink" strokeWidth={2} strokeLinecap="round" />
            <circle cx={66} cy={129} r={7} className="story-scene-ink" />
            <path d="M58 150 V139 Q66 133 74 139 V150 Z" className="story-scene-silver" />
        </>
    )
};

function StorySceneIllustration({ sceneId, restored }: { sceneId: StorySceneId; restored: boolean }) {
    // React ids can contain characters that are awkward inside url(#...), so keep the gradient id plain.
    const gradientId = `story-scene-glow-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
    return (
        <div
            aria-hidden="true"
            data-testid="story-scene"
            data-scene={sceneId}
            data-restored={restored ? 'true' : 'false'}
            className={cn('story-scene overflow-hidden rounded-2xl border', restored ? 'border-amber-500/50' : 'border-border')}
        >
            <svg viewBox="0 0 320 180" className="block w-full aspect-video" focusable="false" aria-hidden="true">
                <defs>
                    <radialGradient id={gradientId} cx="50%" cy="35%" r="75%">
                        <stop offset="0%" className="story-scene-stop-glow" stopOpacity={0.26} />
                        <stop offset="100%" className="story-scene-stop-glow" stopOpacity={0} />
                    </radialGradient>
                </defs>
                <rect width={320} height={180} className="story-scene-sky" />
                <rect y={150} width={320} height={30} className="story-scene-stone" />
                {restored && <rect width={320} height={150} fill={`url(#${gradientId})`} />}
                {SCENE_ART[sceneId]}
                {!restored && (
                    <g data-testid="story-scene-fog" className="story-scene-fog">
                        <rect width={320} height={180} opacity={0.26} />
                        <ellipse cx={90} cy={140} rx={110} ry={18} opacity={0.5} />
                        <ellipse cx={240} cy={160} rx={120} ry={20} opacity={0.45} />
                        <ellipse cx={160} cy={104} rx={140} ry={14} opacity={0.35} />
                    </g>
                )}
            </svg>
        </div>
    );
}


// Text helpers
// ---------------------------------------------------------------------------

function formatCopy(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Longest phrases first so "beside the fountain" wins over "the"; word boundaries keep "she" out of "shelves". */
function buildHighlightPattern(highlightWords: readonly string[]): RegExp | null {
    const alternatives = [...highlightWords]
        .map((word) => word.trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)
        .map((word) => {
            const escaped = escapeRegExp(word);
            const start = /^[\w]/.test(word) ? '\\b' : '';
            const end = /[\w]$/.test(word) ? '\\b' : '';
            return `${start}${escaped}${end}`;
        });
    if (!alternatives.length) return null;
    return new RegExp(`(${alternatives.join('|')})`, 'gi');
}

function renderHighlighted(paragraph: string, highlightWords: readonly string[]): ReactNode {
    const pattern = buildHighlightPattern(highlightWords);
    if (!pattern) return paragraph;
    const parts = paragraph.split(pattern);
    return parts.map((part, index) => (index % 2 === 1
        ? (
            <mark key={`${part}-${index}`} className="rounded-xs bg-amber-500/25 text-inherit underline decoration-amber-600/80 decoration-2 underline-offset-4 dark:decoration-amber-300/80">
                {part}
            </mark>
        )
        : part));
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * Storybook Chapter Reader · Pedagogy V2 / P07.
 *
 * The intrinsic payoff of a curriculum story pack: the learner reads (and optionally
 * listens to) the connected chapter their own correct answers restored. Purely
 * cosmetic: it derives everything from `StoryChapterProgress`, never writes to the
 * store, mastery, FSRS, or rewards, and an unrestored page only says the fog is still
 * there. `data-export-private` keeps story text out of Guardian/Report exports.
 *
 * Accessibility: real `<button>` tabs (≥ 44×44px) with roving tabindex and arrow-key
 * navigation, a labelled tabpanel, ≥ 44px Listen / translation toggles, text contrast
 * from the theme tokens in both modes, and every decorative animation (page fade,
 * breathing glow) disabled under `prefers-reduced-motion`.
 */
export function StoryChapterCard({ progress, language, t, ttsEnabled = true }: StoryChapterCardProps) {
    const copy = t.storyChapter;
    const isZh = language === 'zh';
    const reduceMotion = useReducedMotion();
    const baseId = useId();
    const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

    const [activePageNumber, setActivePageNumber] = useState(() => progress.pages[0]?.page.pageNumber ?? 1);
    const [showChinese, setShowChinese] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const spokenRef = useRef(false);

    const activeEntry = progress.pages.find((entry) => entry.page.pageNumber === activePageNumber) ?? progress.pages[0];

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

    const highlighted = useMemo(
        () => (activeEntry?.restored ? renderHighlighted(activeEntry.page.paragraph, activeEntry.page.highlightWords) : null),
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

    const handleToggleListen = () => {
        if (isSpeaking) {
            spokenRef.current = false;
            stopSpeech();
            setIsSpeaking(false);
            return;
        }
        if (!canListen) return;
        speakText(progress.fullRestoredNarrationText, 'en-US');
        spokenRef.current = true;
        setIsSpeaking(true);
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
        setActivePageNumber(progress.pages[nextIndex].page.pageNumber);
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
                            onClick={() => setActivePageNumber(tabbedPage.pageNumber)}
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
                        <p
                            data-testid="story-paragraph-en"
                            lang="en"
                            className="mt-2 text-[17px] leading-7 text-foreground [overflow-wrap:anywhere]"
                        >
                            {highlighted}
                        </p>
                        <button
                            type="button"
                            data-testid="story-chapter-toggle-zh"
                            aria-expanded={showChinese}
                            // Only reference the translation once it is mounted; an aria-controls idref must resolve.
                            aria-controls={showChinese ? chineseId : undefined}
                            onClick={() => setShowChinese((visible) => !visible)}
                            className={cn(
                                BIG_BUTTON,
                                'mt-3 border-2 border-amber-600/40 bg-amber-500/15 text-foreground hover:bg-amber-500/25'
                            )}
                        >
                            {showChinese ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Languages className="h-4 w-4" aria-hidden="true" />}
                            {showChinese ? copy.hideTranslation : copy.showTranslation}
                        </button>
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
        </section>
    );
}
