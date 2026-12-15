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
/** Chapter 4 · [x, y]: where each paper lantern hangs from the market arch (a quadratic from gate top to gate top). */
const ARCH_LANTERNS: ReadonlyArray<readonly [number, number]> = [[104, 50], [132, 43], [160, 41], [188, 43], [216, 50]];
/** Chapter 4 · [x, y, r]: lanterns rising over the market at midnight. */
const MIDNIGHT_LANTERNS: ReadonlyArray<readonly [number, number, number]> = [[60, 40, 5], [92, 70, 4], [124, 30, 4], [200, 34, 5], [232, 66, 4], [116, 96, 3.5], [212, 98, 3.5], [44, 96, 3.5], [280, 86, 3.5]];

// --- Reusable motifs for the Chapter 2 / Chapter 3 vignettes (P11) -------------------------

/** A small twinkle: a faint glow disc around a silver star, shared by every night-sky scene. */
function Star({ cx, cy, r = 2 }: { cx: number; cy: number; r?: number }) {
    return (
        <g>
            <circle cx={cx} cy={cy} r={r * 2.4} className="story-scene-glow" opacity={0.35} />
            <circle cx={cx} cy={cy} r={r} className="story-scene-silver" />
        </g>
    );
}

/** A moon-bloom: an ink stem with a leaf, five petals around a gold heart. `tilt` leans the whole stem. */
function Flower({ x, baseY = 150, height = 34, petal, tilt = 0 }: { x: number; baseY?: number; height?: number; petal: string; tilt?: number }) {
    const cy = baseY - height;
    return (
        <g transform={`rotate(${tilt} ${x} ${baseY})`}>
            <path d={`M${x} ${baseY} Q${x - 4} ${baseY - height / 2} ${x} ${cy + 4}`} fill="none" className="story-scene-stroke-ink" strokeWidth={2} strokeLinecap="round" />
            <path d={`M${x - 1} ${baseY - height / 2 + 4} q-8 -2 -10 -8 q10 0 10 8`} className="story-scene-ink" opacity={0.7} />
            {[0, 72, 144, 216, 288].map((angle) => (
                <ellipse key={angle} cx={x} cy={cy - 6} rx={4} ry={7} className={petal} transform={`rotate(${angle} ${x} ${cy})`} />
            ))}
            <circle cx={x} cy={cy} r={3} className="story-scene-gold" />
        </g>
    );
}

/** A small figure standing on the ground line: ink head, coloured coat, stick legs. `scale` shrinks around the feet. */
function Person({ x, headY = 118, coat, scale = 1 }: { x: number; headY?: number; coat: string; scale?: number }) {
    return (
        <g transform={`translate(${x} 150) scale(${scale}) translate(${-x} -150)`}>
            <circle cx={x} cy={headY} r={7} className="story-scene-ink" />
            <path d={`M${x - 9} 150 V${headY + 16} Q${x} ${headY + 9} ${x + 9} ${headY + 16} V150 Z`} className={coat} />
            <g className="story-scene-stroke-ink" strokeWidth={3} strokeLinecap="round">
                <line x1={x - 4} y1={150} x2={x - 8} y2={158} />
                <line x1={x + 4} y1={150} x2={x + 8} y2={158} />
            </g>
        </g>
    );
}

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
    ),
    // --- Chapter 2 · Moonlit Botanical Observatory -------------------------------------------
    'moonlit-dome': (
        <>
            <BreathingGlow cx={62} cy={44} r={40} opacity={0.45} />
            <circle cx={62} cy={44} r={20} className="story-scene-silver" />
            <circle cx={70} cy={38} r={15} className="story-scene-sky" opacity={0.3} />
            <Star cx={124} cy={26} />
            <Star cx={214} cy={20} r={1.6} />
            <Star cx={282} cy={44} r={2.4} />
            <Star cx={246} cy={84} r={1.4} />
            {/* Glass dome with silver panes */}
            <path d="M108 150 V96 A52 52 0 0 1 212 96 V150 Z" className="story-scene-window" />
            <path d="M108 150 V96 A52 52 0 0 1 212 96 V150 Z" fill="none" className="story-scene-stroke-silver" strokeWidth={3} />
            <g fill="none" className="story-scene-stroke-silver" strokeWidth={1.5} opacity={0.8}>
                <path d="M160 44 V150" />
                <path d="M112 112 H208" />
                <path d="M134 58 Q160 150 186 58" />
            </g>
            {/* Silver doors that open at dawn */}
            <path d="M144 150 V118 A16 16 0 0 1 176 118 V150 Z" className="story-scene-silver story-scene-stroke-ink" strokeWidth={1.5} />
            <line x1={160} y1={122} x2={160} y2={150} className="story-scene-stroke-ink" strokeWidth={1.5} />
            {/* Nora watering the moon-blooms */}
            <Person x={44} coat="story-scene-brass" />
            <path d="M52 136 L80 128 L78 144 Z" className="story-scene-silver story-scene-stroke-ink" strokeWidth={1.5} />
            <g className="story-scene-silver" opacity={0.8}>
                <circle cx={88} cy={140} r={1.4} />
                <circle cx={94} cy={146} r={1.4} />
                <circle cx={90} cy={150} r={1.4} />
            </g>
            <Flower x={236} petal="story-scene-silver" />
            <Flower x={258} height={28} petal="story-scene-gold" tilt={8} />
            <Flower x={280} height={36} petal="story-scene-silver" tilt={-6} />
            <Person x={304} headY={122} coat="story-scene-gold" scale={0.8} />
        </>
    ),
    'moon-blooms': (
        <>
            <BreathingGlow cx={190} cy={70} r={58} opacity={0.4} />
            <Star cx={40} cy={30} />
            <Star cx={286} cy={24} r={1.6} />
            <Star cx={304} cy={66} r={2} />
            {/* Planting bed */}
            <rect x={20} y={142} width={280} height={8} rx={3} className="story-scene-stone" />
            {/* Watering can, tipped */}
            <g transform="rotate(-18 70 128)">
                <rect x={56} y={112} width={30} height={26} rx={4} className="story-scene-brass" />
                <path d="M56 118 L38 126 L42 132 Z" className="story-scene-brass" />
                <path d="M86 118 Q100 120 94 136" fill="none" className="story-scene-stroke-ink" strokeWidth={2} strokeLinecap="round" />
            </g>
            <Flower x={140} height={44} petal="story-scene-silver" />
            <Flower x={176} height={58} petal="story-scene-silver" />
            <Flower x={210} height={40} petal="story-scene-gold" tilt={10} />
            <Flower x={244} height={52} petal="story-scene-silver" tilt={-8} />
            <Flower x={276} height={34} petal="story-scene-gold" />
            {/* Dew */}
            <g className="story-scene-silver">
                <circle cx={150} cy={124} r={1.6} />
                <circle cx={190} cy={100} r={1.6} />
                <circle cx={224} cy={118} r={1.6} />
                <circle cx={262} cy={112} r={1.6} />
            </g>
        </>
    ),
    'star-charts': (
        <>
            <Star cx={30} cy={26} />
            <Star cx={72} cy={48} r={1.6} />
            <Star cx={292} cy={30} />
            <Star cx={262} cy={66} r={1.6} />
            {/* Chart on an easel */}
            <rect x={96} y={36} width={128} height={86} rx={4} className="story-scene-window story-scene-stroke-ink" strokeWidth={2} />
            <g className="story-scene-stroke-ink" strokeWidth={3} strokeLinecap="round">
                <line x1={112} y1={122} x2={104} y2={150} />
                <line x1={208} y1={122} x2={216} y2={150} />
                <line x1={160} y1={122} x2={160} y2={150} />
            </g>
            {/* Constellation with the green seventh star */}
            <path d="M116 60 L136 52 L154 72 L178 58 L196 80" fill="none" className="story-scene-stroke-ink" strokeWidth={1} opacity={0.7} />
            <g className="story-scene-ink">
                <circle cx={116} cy={60} r={2} />
                <circle cx={136} cy={52} r={2} />
                <circle cx={154} cy={72} r={2} />
                <circle cx={196} cy={80} r={2} />
            </g>
            <BreathingGlow cx={178} cy={58} r={16} opacity={0.5} />
            <circle cx={178} cy={58} r={4} className="story-scene-glow" />
            {/* Tiny fern drawing in the corner */}
            <path d="M204 110 q6 -10 2 -18 M204 110 q-6 -8 -4 -14 M204 110 q8 -4 10 -10" fill="none" className="story-scene-stroke-ink" strokeWidth={1.2} strokeLinecap="round" />
            {/* Sam with a lantern */}
            <Person x={254} headY={116} coat="story-scene-gold" />
            <line x1={280} y1={116} x2={280} y2={124} className="story-scene-stroke-ink" strokeWidth={1.5} />
            <rect x={273} y={124} width={14} height={18} rx={3} className="story-scene-gold" />
            <BreathingGlow cx={280} cy={133} r={18} opacity={0.4} />
        </>
    ),
    'glass-key': (
        <>
            <BreathingGlow cx={250} cy={44} r={36} opacity={0.45} />
            <circle cx={250} cy={44} r={16} className="story-scene-silver" />
            {/* Fern leaves */}
            <g className="story-scene-stone">
                <path d="M190 150 Q186 104 206 74 Q208 112 200 150 Z" />
                <path d="M206 150 Q218 100 250 82 Q236 116 218 150 Z" />
                <path d="M182 150 Q160 112 140 98 Q170 112 194 150 Z" />
                <path d="M212 150 Q236 124 268 118 Q240 134 224 150 Z" />
            </g>
            <path d="M198 150 Q200 112 206 80" fill="none" className="story-scene-stroke-ink" strokeWidth={1.2} opacity={0.5} />
            {/* The glass key beneath the fern */}
            <BreathingGlow cx={212} cy={140} r={22} opacity={0.5} />
            <g transform="rotate(-12 212 140)">
                <circle cx={196} cy={140} r={7} fill="none" className="story-scene-silver" strokeWidth={3} />
                <line x1={203} y1={140} x2={232} y2={140} className="story-scene-stroke-silver" strokeWidth={3} strokeLinecap="round" />
                <line x1={226} y1={140} x2={226} y2={147} className="story-scene-stroke-silver" strokeWidth={3} strokeLinecap="round" />
                <line x1={232} y1={140} x2={232} y2={146} className="story-scene-stroke-silver" strokeWidth={3} strokeLinecap="round" />
            </g>
            {/* Nora lifting a lantern at dawn */}
            <Person x={62} coat="story-scene-brass" />
            <line x1={74} y1={128} x2={84} y2={128} className="story-scene-stroke-ink" strokeWidth={2} />
            <rect x={87} y={114} width={8} height={4} className="story-scene-brass" />
            <rect x={84} y={118} width={14} height={20} rx={4} className="story-scene-gold" />
            <BreathingGlow cx={91} cy={128} r={22} opacity={0.45} />
        </>
    ),
    'seed-vault': (
        <>
            <Star cx={44} cy={26} />
            <Star cx={286} cy={22} r={1.6} />
            <Star cx={26} cy={70} r={1.6} />
            {/* The dome behind */}
            <path d="M196 150 V92 A48 48 0 0 1 292 92 V150 Z" className="story-scene-window story-scene-stroke-silver" strokeWidth={2} />
            <line x1={244} y1={44} x2={244} y2={150} className="story-scene-stroke-silver" strokeWidth={1.5} />
            {/* The vault door, ajar, with light spilling out */}
            <path d="M58 150 V86 A44 44 0 0 1 146 86 V150 Z" className="story-scene-stone story-scene-stroke-ink" strokeWidth={2} />
            <path d="M80 150 V96 A28 28 0 0 1 136 96 V150 Z" className="story-scene-glow" />
            <BreathingGlow cx={108} cy={118} r={40} opacity={0.5} />
            <g transform="rotate(-24 136 150)">
                <path d="M136 150 V96 A28 28 0 0 0 80 96 V150 Z" className="story-scene-brass story-scene-stroke-ink" strokeWidth={2} opacity={0.9} />
            </g>
            {/* Seeds in jars */}
            <rect x={164} y={128} width={12} height={22} rx={2} className="story-scene-silver" />
            <rect x={180} y={134} width={12} height={16} rx={2} className="story-scene-gold" />
            <circle cx={170} cy={126} r={2} className="story-scene-glow" />
            <circle cx={186} cy={131} r={2} className="story-scene-glow" />
            <Flower x={296} height={26} petal="story-scene-silver" />
            <Person x={48} coat="story-scene-brass" scale={0.85} />
        </>
    ),
    // --- Chapter 3 · Harbor of Whispering Maps ------------------------------------------------
    'map-table': (
        <>
            <Star cx={36} cy={24} />
            <Star cx={284} cy={30} r={1.6} />
            {/* Table */}
            <rect x={70} y={122} width={180} height={8} rx={2} className="story-scene-brass" />
            <rect x={84} y={130} width={8} height={20} className="story-scene-brass" />
            <rect x={228} y={130} width={8} height={20} className="story-scene-brass" />
            {/* The whispering map with a dashed route and two pins */}
            <path d="M92 112 L226 104 L230 120 L96 128 Z" className="story-scene-window story-scene-stroke-ink" strokeWidth={1.5} />
            <path d="M110 118 Q140 104 168 116 T214 110" fill="none" className="story-scene-stroke-ink" strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />
            <circle cx={110} cy={118} r={2.5} className="story-scene-gold" />
            <circle cx={214} cy={110} r={3} className="story-scene-glow" />
            {/* Whisper curls */}
            <g fill="none" className="story-scene-stroke-silver" strokeWidth={1.5} strokeLinecap="round" opacity={0.8}>
                <path d="M150 98 q6 -8 0 -14 q-6 -6 0 -12" />
                <path d="M166 100 q6 -8 0 -14 q-6 -6 0 -12" />
            </g>
            {/* Kai and Lin leaning over the map */}
            <Person x={46} coat="story-scene-brass" />
            <Person x={274} coat="story-scene-silver" />
            {/* Hanging lamp */}
            <line x1={157} y1={0} x2={157} y2={66} className="story-scene-stroke-ink" strokeWidth={1.5} />
            <rect x={150} y={66} width={14} height={14} rx={3} className="story-scene-gold" />
            <BreathingGlow cx={157} cy={73} r={26} opacity={0.4} />
        </>
    ),
    'whisper-route': (
        <>
            <BreathingGlow cx={160} cy={84} r={70} opacity={0.3} />
            {/* Big map sheet */}
            <rect x={40} y={28} width={240} height={122} rx={6} className="story-scene-window story-scene-stroke-ink" strokeWidth={2} />
            <g fill="none" className="story-scene-stroke-stone" strokeWidth={1} opacity={0.6}>
                <path d="M40 70 H280 M40 110 H280 M100 28 V150 M200 28 V150" />
            </g>
            {/* The dock (left) and the lighthouse (right) */}
            <g className="story-scene-brass">
                <rect x={62} y={124} width={40} height={6} />
                <rect x={66} y={130} width={4} height={12} />
                <rect x={94} y={130} width={4} height={12} />
            </g>
            <path d="M232 122 V84 L240 70 L248 84 V122 Z" className="story-scene-stone" />
            <BreathingGlow cx={240} cy={66} r={16} opacity={0.5} />
            <circle cx={240} cy={66} r={4} className="story-scene-glow" />
            {/* The glowing route between them */}
            <path d="M104 126 C140 100, 180 140, 230 122" fill="none" className="story-scene-gold" strokeWidth={3} strokeLinecap="round" />
            {/* Fingers tracing the route */}
            <Person x={36} coat="story-scene-brass" scale={0.8} />
            <line x1={44} y1={132} x2={104} y2={128} className="story-scene-stroke-ink" strokeWidth={3} strokeLinecap="round" />
            <Person x={288} coat="story-scene-silver" scale={0.8} />
            <line x1={280} y1={132} x2={226} y2={120} className="story-scene-stroke-ink" strokeWidth={3} strokeLinecap="round" />
        </>
    ),
    'brass-compass': (
        <>
            {/* Dock planks over water */}
            <rect x={0} y={140} width={320} height={10} className="story-scene-brass" />
            <rect x={24} y={150} width={8} height={30} className="story-scene-brass" />
            <rect x={140} y={150} width={8} height={30} className="story-scene-brass" />
            <rect x={270} y={150} width={8} height={30} className="story-scene-brass" />
            <g className="story-scene-stroke-ink" strokeWidth={1} opacity={0.5}>
                <line x1={60} y1={140} x2={60} y2={150} />
                <line x1={110} y1={140} x2={110} y2={150} />
                <line x1={200} y1={140} x2={200} y2={150} />
                <line x1={240} y1={140} x2={240} y2={150} />
            </g>
            <path d="M0 166 Q20 162 40 166 T80 166 T120 166 T160 166 T200 166 T240 166 T280 166 T320 166" fill="none" className="story-scene-stroke-silver" strokeWidth={1.5} opacity={0.5} />
            {/* The old tin */}
            <path d="M96 140 L104 112 H176 L184 140 Z" className="story-scene-stone story-scene-stroke-ink" strokeWidth={1.5} />
            <ellipse cx={140} cy={112} rx={36} ry={6} className="story-scene-silver" />
            {/* The brass compass */}
            <BreathingGlow cx={230} cy={100} r={44} opacity={0.45} />
            <circle cx={230} cy={100} r={36} className="story-scene-brass story-scene-stroke-ink" strokeWidth={2} />
            <circle cx={230} cy={100} r={28} className="story-scene-silver" />
            <g className="story-scene-ink">
                {[0, 90, 180, 270].map((angle) => (
                    <rect key={angle} x={229} y={74} width={2} height={6} transform={`rotate(${angle} 230 100)`} />
                ))}
            </g>
            <path d="M230 82 L236 100 L230 118 L224 100 Z" className="story-scene-gold story-scene-stroke-ink" strokeWidth={1} />
            <circle cx={230} cy={100} r={3} className="story-scene-ink" />
            {/* Lighthouse in the distance */}
            <path d="M296 140 V104 L302 92 L308 104 V140 Z" className="story-scene-stone" />
            <circle cx={302} cy={89} r={3} className="story-scene-glow" />
        </>
    ),
    'mist-wharf': (
        <>
            {/* Wharf and gangplank */}
            <rect x={0} y={126} width={150} height={8} className="story-scene-brass" />
            <rect x={20} y={134} width={8} height={46} className="story-scene-brass" />
            <rect x={110} y={134} width={8} height={46} className="story-scene-brass" />
            <path d="M150 128 L206 110 L208 116 L152 134 Z" className="story-scene-stone story-scene-stroke-ink" strokeWidth={1} />
            {/* The ferry */}
            <path d="M196 134 L206 150 H306 L318 120 H204 Z" className="story-scene-stone story-scene-stroke-ink" strokeWidth={1.5} />
            <rect x={222} y={102} width={56} height={18} rx={3} className="story-scene-silver" />
            <g className="story-scene-window">
                <rect x={228} y={106} width={10} height={8} />
                <rect x={244} y={106} width={10} height={8} />
                <rect x={260} y={106} width={10} height={8} />
            </g>
            <rect x={278} y={88} width={10} height={14} className="story-scene-brass" />
            <path d="M282 86 q-2 -10 -8 -14 M284 86 q2 -10 8 -14" fill="none" className="story-scene-silver" strokeWidth={2} strokeLinecap="round" opacity={0.7} />
            {/* Horn sound arcs */}
            <g fill="none" className="story-scene-stroke-ink" strokeWidth={1.5} strokeLinecap="round" opacity={0.7}>
                <path d="M214 84 q-10 -10 0 -20" />
                <path d="M208 88 q-16 -14 0 -28" />
            </g>
            {/* Mist rolling in */}
            <g className="story-scene-silver" opacity={0.55}>
                <ellipse cx={70} cy={104} rx={70} ry={9} />
                <ellipse cx={250} cy={80} rx={80} ry={8} />
                <ellipse cx={150} cy={62} rx={100} ry={7} />
            </g>
            {/* Kai and Lin running with the compass */}
            <Person x={40} coat="story-scene-brass" />
            <Person x={72} headY={116} coat="story-scene-silver" />
            <line x1={82} y1={128} x2={98} y2={122} className="story-scene-stroke-ink" strokeWidth={3} strokeLinecap="round" />
            <circle cx={102} cy={120} r={5} className="story-scene-brass story-scene-stroke-ink" strokeWidth={1} />
        </>
    ),
    'ferry-dawn': (
        <>
            {/* Rising sun */}
            <BreathingGlow cx={92} cy={96} r={44} opacity={0.5} />
            <circle cx={92} cy={96} r={18} className="story-scene-gold" />
            {/* Calm water */}
            <rect y={118} width={320} height={32} className="story-scene-sky-2" />
            <g fill="none" className="story-scene-stroke-silver" strokeWidth={1.5} opacity={0.6}>
                <path d="M20 128 Q40 124 60 128 T100 128 T140 128 T180 128 T220 128 T260 128 T300 128" />
                <path d="M40 142 Q60 138 80 142 T120 142 T160 142 T200 142 T240 142 T280 142" />
            </g>
            {/* Lighthouse on the far shore */}
            <path d="M236 118 L244 50 H268 L276 118 Z" className="story-scene-silver story-scene-stroke-ink" strokeWidth={1.5} />
            <g className="story-scene-brass">
                <path d="M241 96 H271 L273 108 H239 Z" />
                <path d="M245 66 H267 L268 76 H244 Z" />
            </g>
            <rect x={246} y={38} width={20} height={12} rx={2} className="story-scene-window story-scene-stroke-ink" strokeWidth={1.5} />
            <BreathingGlow cx={256} cy={44} r={34} opacity={0.5} />
            <path d="M256 44 L206 30 L206 52 Z" className="story-scene-glow" opacity={0.35} />
            <path d="M256 44 L306 30 L306 52 Z" className="story-scene-glow" opacity={0.35} />
            {/* The ferry, far across the water */}
            <path d="M120 124 L126 134 H176 L184 112 H124 Z" className="story-scene-stone story-scene-stroke-ink" strokeWidth={1} />
            <rect x={136} y={100} width={28} height={12} rx={2} className="story-scene-silver" />
            <rect x={166} y={90} width={6} height={10} className="story-scene-brass" />
            {/* The mist curtain left behind */}
            <g className="story-scene-silver" opacity={0.5}>
                <ellipse cx={30} cy={110} rx={40} ry={22} />
                <ellipse cx={16} cy={80} rx={30} ry={18} />
            </g>
        </>
    ),
    // --- Chapter 4 · Lantern Market of Irregular Verbs (V3 / Q02) ------------------------------
    'lantern-arch': (
        <>
            <Star cx={34} cy={26} />
            <Star cx={288} cy={34} r={1.6} />
            <Star cx={252} cy={72} r={1.4} />
            {/* Two stone gates with a violet-evening sky between them */}
            <g className="story-scene-stone">
                <rect x={40} y={52} width={26} height={98} rx={3} />
                <rect x={254} y={52} width={26} height={98} rx={3} />
            </g>
            <g className="story-scene-window">
                <rect x={48} y={72} width={10} height={22} rx={5} />
                <rect x={262} y={72} width={10} height={22} rx={5} />
            </g>
            {/* The arch between the two gates */}
            <path d="M66 66 Q160 16 254 66" fill="none" className="story-scene-stroke-stone" strokeWidth={6} strokeLinecap="round" />
            {/* A string of paper lanterns; Hana has just lit the first one */}
            {ARCH_LANTERNS.map(([x, y], index) => (
                <g key={x}>
                    <line x1={x} y1={y} x2={x} y2={y + 7} className="story-scene-stroke-ink" strokeWidth={1.2} />
                    <rect x={x - 8} y={y + 7} width={16} height={20} rx={7} className={index === 2 ? 'story-scene-gold' : 'story-scene-brass'} />
                    <rect x={x - 3} y={y + 5} width={6} height={3} className="story-scene-brass" />
                </g>
            ))}
            <BreathingGlow cx={160} cy={58} r={30} opacity={0.5} />
            {/* Hana lifting a taper to the lantern */}
            <Person x={160} coat="story-scene-brass" />
            <line x1={168} y1={132} x2={163} y2={78} className="story-scene-stroke-ink" strokeWidth={2} strokeLinecap="round" />
            <circle cx={163} cy={76} r={2} className="story-scene-glow" />
        </>
    ),
    'ink-stall': (
        <>
            <Star cx={36} cy={24} />
            <Star cx={292} cy={30} r={1.6} />
            {/* Stall posts */}
            <g className="story-scene-stroke-ink" strokeWidth={3} strokeLinecap="round">
                <line x1={72} y1={150} x2={72} y2={80} />
                <line x1={248} y1={150} x2={248} y2={80} />
            </g>
            {/* Striped awning */}
            <path d="M58 80 L262 80 L246 52 L74 52 Z" className="story-scene-brass story-scene-stroke-ink" strokeWidth={2} />
            <g className="story-scene-gold">
                <path d="M98 80 H122 L112 52 H88 Z" />
                <path d="M158 80 H182 L178 52 H154 Z" />
                <path d="M218 80 H242 L240 52 H216 Z" />
            </g>
            {/* Counter with the ink pot and the brush jar */}
            <rect x={84} y={118} width={152} height={8} rx={2} className="story-scene-stone" />
            <rect x={84} y={126} width={152} height={24} className="story-scene-stone" opacity={0.6} />
            <circle cx={112} cy={112} r={6} className="story-scene-ink" />
            <rect x={196} y={100} width={12} height={18} rx={2} className="story-scene-window story-scene-stroke-ink" strokeWidth={1.5} />
            <g className="story-scene-stroke-ink" strokeWidth={2} strokeLinecap="round">
                <line x1={199} y1={100} x2={195} y2={84} />
                <line x1={204} y1={100} x2={206} y2={82} />
            </g>
            {/* The paper lantern Kai made, with a fish painted on it */}
            <line x1={160} y1={0} x2={160} y2={14} className="story-scene-stroke-ink" strokeWidth={1.5} />
            <rect x={148} y={14} width={24} height={32} rx={9} className="story-scene-gold story-scene-stroke-ink" strokeWidth={1.5} />
            <path d="M153 30 q7 -6 12 0 q-5 6 -12 0 Z M165 30 l5 -4 v8 Z" className="story-scene-ink" />
            <BreathingGlow cx={160} cy={30} r={26} opacity={0.4} />
            {/* Old Bo with his brush */}
            <Person x={52} coat="story-scene-gold" scale={0.9} />
            <line x1={60} y1={130} x2={92} y2={116} className="story-scene-stroke-ink" strokeWidth={2} strokeLinecap="round" />
        </>
    ),
    'tea-stall': (
        <>
            <Star cx={40} cy={26} />
            <Star cx={280} cy={22} r={1.6} />
            {/* The far gate, where the lanterns are dim */}
            <g className="story-scene-stone">
                <rect x={8} y={70} width={12} height={80} rx={2} />
                <rect x={44} y={70} width={12} height={80} rx={2} />
                <rect x={4} y={62} width={56} height={7} rx={2} />
            </g>
            <line x1={32} y1={69} x2={32} y2={74} className="story-scene-stroke-ink" strokeWidth={1.2} />
            <rect x={26} y={74} width={12} height={15} rx={5} className="story-scene-brass" />
            {/* Tea stall: posts, awning, counter */}
            <g className="story-scene-stroke-ink" strokeWidth={3} strokeLinecap="round">
                <line x1={128} y1={150} x2={128} y2={84} />
                <line x1={292} y1={150} x2={292} y2={84} />
            </g>
            <path d="M116 84 L304 84 L290 58 L130 58 Z" className="story-scene-silver story-scene-stroke-ink" strokeWidth={2} />
            <g className="story-scene-brass">
                <path d="M150 84 H174 L170 58 H146 Z" />
                <path d="M210 84 H234 L236 58 H212 Z" />
                <path d="M266 84 H290 L292 58 H268 Z" />
            </g>
            <rect x={140} y={120} width={160} height={8} rx={2} className="story-scene-brass" />
            <rect x={140} y={128} width={160} height={22} className="story-scene-brass" opacity={0.5} />
            {/* Kettle with steam */}
            <path d="M160 120 V106 A12 12 0 0 1 184 106 V120 Z" className="story-scene-silver story-scene-stroke-ink" strokeWidth={1.5} />
            <path d="M184 110 L196 102 L194 112 Z" className="story-scene-silver story-scene-stroke-ink" strokeWidth={1} />
            <g fill="none" className="story-scene-stroke-silver" strokeWidth={1.5} strokeLinecap="round" opacity={0.7}>
                <path d="M168 98 q4 -6 0 -12" />
                <path d="M176 98 q4 -6 0 -12" />
            </g>
            {/* The copper bell and the lamp on the counter */}
            <path d="M218 120 V112 A6 6 0 0 1 230 112 V120 Z" className="story-scene-brass story-scene-stroke-ink" strokeWidth={1} />
            <rect x={252} y={104} width={14} height={16} rx={4} className="story-scene-gold" />
            <BreathingGlow cx={259} cy={112} r={20} opacity={0.45} />
            {/* Kai with his coin pouch, Hana with her little lamp */}
            <Person x={78} coat="story-scene-brass" />
            <circle cx={90} cy={136} r={5} className="story-scene-gold story-scene-stroke-ink" strokeWidth={1} />
            <Person x={104} headY={120} coat="story-scene-silver" scale={0.9} />
            <rect x={112} y={126} width={10} height={14} rx={3} className="story-scene-gold" />
            <BreathingGlow cx={117} cy={133} r={16} opacity={0.4} />
        </>
    ),
    'ribbon-bridge': (
        <>
            <Star cx={30} cy={24} />
            <Star cx={290} cy={30} r={1.6} />
            <Star cx={258} cy={70} r={1.4} />
            {/* Two gates on either side */}
            <g className="story-scene-stone">
                <rect x={28} y={56} width={22} height={94} rx={3} />
                <rect x={270} y={56} width={22} height={94} rx={3} />
            </g>
            {/* The bridge deck between them */}
            <path d="M50 118 Q160 96 270 118 L270 126 Q160 104 50 126 Z" className="story-scene-stone story-scene-stroke-ink" strokeWidth={1.5} />
            <g className="story-scene-stroke-ink" strokeWidth={2} strokeLinecap="round">
                <line x1={84} y1={126} x2={84} y2={150} />
                <line x1={160} y1={118} x2={160} y2={150} />
                <line x1={236} y1={126} x2={236} y2={150} />
            </g>
            {/* Ribbons woven between the gates */}
            <g fill="none" strokeWidth={2.5} strokeLinecap="round">
                <path d="M50 110 C110 70, 210 130, 270 92" className="story-scene-gold" />
                <path d="M50 92 C110 130, 210 70, 270 110" className="story-scene-glow" />
                <path d="M50 101 C120 60, 200 140, 270 101" className="story-scene-silver" />
            </g>
            <BreathingGlow cx={160} cy={100} r={56} opacity={0.3} />
            {/* Wind rising */}
            <g fill="none" className="story-scene-stroke-silver" strokeWidth={1.5} strokeLinecap="round" opacity={0.7}>
                <path d="M96 40 q10 -8 24 0 q10 6 20 0" />
                <path d="M186 30 q10 -8 24 0" />
            </g>
            {/* Lantern makers with armfuls of ribbon */}
            <Person x={72} headY={120} coat="story-scene-brass" scale={0.85} />
            <ellipse cx={84} cy={138} rx={12} ry={5} className="story-scene-gold" />
            <Person x={248} headY={120} coat="story-scene-silver" scale={0.85} />
            <ellipse cx={236} cy={138} rx={12} ry={5} className="story-scene-gold" />
        </>
    ),
    'midnight-glow': (
        <>
            <BreathingGlow cx={160} cy={104} r={96} opacity={0.45} />
            <Star cx={48} cy={22} />
            <Star cx={276} cy={26} r={1.6} />
            <circle cx={262} cy={44} r={12} className="story-scene-silver" />
            {/* Lanterns rising over the market */}
            {MIDNIGHT_LANTERNS.map(([x, y, r], index) => (
                <g key={`${x}-${y}`}>
                    <circle cx={x} cy={y} r={r * 2.2} className="story-scene-glow" opacity={0.35} />
                    <rect x={x - r} y={y - r * 1.2} width={r * 2} height={r * 2.4} rx={r * 0.8} className={index % 3 === 0 ? 'story-scene-brass' : 'story-scene-gold'} />
                </g>
            ))}
            {/* Market stalls below */}
            <g className="story-scene-stone">
                <rect x={0} y={128} width={60} height={22} />
                <rect x={260} y={128} width={60} height={22} />
            </g>
            <path d="M0 128 L60 128 L52 112 L8 112 Z" className="story-scene-brass" />
            <path d="M260 128 L320 128 L312 112 L268 112 Z" className="story-scene-brass" />
            {/* Kai waving the green fish lantern, Hana beside him, the copper bell ringing */}
            <Person x={146} coat="story-scene-brass" />
            <line x1={156} y1={124} x2={176} y2={98} className="story-scene-stroke-ink" strokeWidth={2} strokeLinecap="round" />
            <rect x={170} y={80} width={14} height={20} rx={6} className="story-scene-gold" />
            <path d="M173 90 q4 -4 8 0 q-3 4 -8 0 Z" className="story-scene-ink" />
            <Person x={190} headY={120} coat="story-scene-silver" scale={0.9} />
            <path d="M218 150 V136 A8 8 0 0 1 234 136 V150 Z" className="story-scene-brass story-scene-stroke-ink" strokeWidth={1.5} />
            <g fill="none" className="story-scene-stroke-ink" strokeWidth={1.5} strokeLinecap="round" opacity={0.7}>
                <path d="M212 134 q-6 -8 0 -16" />
                <path d="M240 134 q6 -8 0 -16" />
            </g>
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
