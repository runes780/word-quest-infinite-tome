'use client';

import { motion, useReducedMotion } from 'framer-motion';
import type { translations } from '@/lib/translations';
import { gremlinName, type GremlinProfile } from '@/lib/data/gremlins';

export type TomeMood = 'curious' | 'celebrating' | 'encouraging' | 'proud';

interface TomeCompanionProps {
    mood: TomeMood;
    t: (typeof translations)['en'];
    /** UI language, used for Gremlin names that live outside the translations table. */
    language?: 'en' | 'zh';
    /** Overrides the default mood copy with specific, strategy-focused praise or guidance. */
    message?: string;
    /** Optional Gremlin to show as a small badge next to the sprite. */
    gremlin?: GremlinProfile | null;
    /** Compact layout for 375px battle headers: sprite and bubble side by side. */
    compact?: boolean;
    /** Hide the visible mood label (screen readers still get it). */
    hideLabel?: boolean;
}

const MOOD_LABEL_KEY: Record<TomeMood, 'curious' | 'celebrating' | 'encouraging' | 'proud'> = {
    curious: 'curious',
    celebrating: 'celebrating',
    encouraging: 'encouraging',
    proud: 'proud'
};

/**
 * Lumi, the Tome Sprite companion. Pure inline SVG (offline-safe, zero network),
 * four calm moods, and a concise speech bubble. Decorative bobbing stops under
 * `prefers-reduced-motion`; every mood stays fully legible through shape, label,
 * and text, never colour alone.
 */
export function TomeCompanion({ mood, t, language = 'en', message, gremlin, compact = false, hideLabel = false }: TomeCompanionProps) {
    const copy = t.battle.companion;
    const reduceMotion = useReducedMotion();
    const moodCopy = copy.moods[MOOD_LABEL_KEY[mood]];
    const spoken = message?.trim() || moodCopy.message;
    const bubbleId = `tome-companion-${mood}`;
    const moodTone = mood === 'celebrating' || mood === 'proud'
        ? 'border-emerald-500/40 bg-emerald-500/10'
        : mood === 'encouraging'
            ? 'border-amber-500/40 bg-amber-500/10'
            : 'border-sky-500/40 bg-sky-500/10';

    return (
        <div
            className={compact ? 'flex items-start gap-2' : 'flex items-start gap-3 sm:gap-4'}
            data-testid="tome-companion"
            data-mood={mood}
            data-reduced-motion={reduceMotion ? 'true' : 'false'}
        >
            <motion.div
                className="shrink-0"
                initial={false}
                animate={reduceMotion ? undefined : { y: [0, -3, 0] }}
                transition={reduceMotion ? undefined : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            >
                <svg
                    viewBox="0 0 64 64"
                    width={compact ? 44 : 64}
                    height={compact ? 44 : 64}
                    role="img"
                    aria-label={`${copy.name} (${copy.role}) — ${moodCopy.label}`}
                    data-testid="tome-companion-svg"
                    className="drop-shadow-sm"
                >
                    {/* glow */}
                    <circle cx="32" cy="34" r="26" fill="url(#tome-glow)" opacity="0.55" />
                    {/* book body */}
                    <rect x="12" y="18" width="40" height="34" rx="9" fill="#2dd4bf" />
                    <rect x="12" y="18" width="40" height="34" rx="9" fill="#0f766e" opacity="0.18" />
                    {/* page */}
                    <rect x="17" y="23" width="30" height="24" rx="5" fill="#fff7ed" />
                    {/* spine */}
                    <rect x="30" y="23" width="4" height="24" rx="1.5" fill="#fedbbd" />
                    {/* eyes */}
                    {mood === 'celebrating' || mood === 'proud' ? (
                        <>
                            <path d="M21 33 q3 -4 6 0" stroke="#134e4a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                            <path d="M37 33 q3 -4 6 0" stroke="#134e4a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                        </>
                    ) : mood === 'encouraging' ? (
                        <>
                            <path d="M21 33 q3 -4 6 0" stroke="#134e4a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                            <circle cx="40" cy="32" r="2.4" fill="#134e4a" />
                        </>
                    ) : (
                        <>
                            <circle cx="24" cy="32" r="2.6" fill="#134e4a" />
                            <circle cx="40" cy="32" r="2.6" fill="#134e4a" />
                            <circle cx="25" cy="31" r="0.9" fill="#fff" />
                            <circle cx="41" cy="31" r="0.9" fill="#fff" />
                        </>
                    )}
                    {/* mouth */}
                    {mood === 'curious' && <circle cx="32" cy="39" r="1.8" fill="#134e4a" />}
                    {mood === 'celebrating' && <path d="M27 38 q5 5 10 0 z" fill="#134e4a" />}
                    {mood === 'encouraging' && <path d="M28 39 q4 2.5 8 0" stroke="#134e4a" strokeWidth="2" fill="none" strokeLinecap="round" />}
                    {mood === 'proud' && <path d="M27 38 q5 6 10 0 z" fill="#134e4a" />}
                    {/* mood marks */}
                    {mood === 'curious' && <text x="52" y="16" fontSize="11" fontWeight="700" fill="#0369a1">?</text>}
                    {(mood === 'celebrating' || mood === 'proud') && (
                        <>
                            <path d="M52 10 l1.4 3 3 1.4 -3 1.4 -1.4 3 -1.4 -3 -3 -1.4 3 -1.4 z" fill="#f59e0b" />
                            {mood === 'proud' && <path d="M10 12 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1 -2.2 -2.2 -1 2.2 -1 z" fill="#f59e0b" />}
                        </>
                    )}
                    {mood === 'encouraging' && <path d="M49 14 q3 -2 4 1" stroke="#0369a1" strokeWidth="1.6" fill="none" strokeLinecap="round" />}
                    <defs>
                        <radialGradient id="tome-glow" cx="50%" cy="55%" r="55%">
                            <stop offset="0%" stopColor={mood === 'encouraging' ? '#fbbf24' : mood === 'curious' ? '#7dd3fc' : '#6ee7b7'} stopOpacity="0.9" />
                            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                        </radialGradient>
                    </defs>
                </svg>
            </motion.div>

            <div className="min-w-0 flex-1">
                <p className="text-[11px] font-black uppercase tracking-wide text-muted-foreground">
                    {copy.name} <span aria-hidden="true">·</span> {copy.role}
                    <span className="sr-only"> — {moodCopy.label}</span>
                    {!hideLabel && <span className="ml-1 rounded-full border border-border bg-background/60 px-1.5 py-0.5 normal-case tracking-normal">{moodCopy.label}</span>}
                </p>
                <div
                    id={bubbleId}
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                    data-testid="tome-companion-bubble"
                    className={`mt-1 rounded-2xl border-2 px-3 py-2 text-sm font-medium leading-relaxed text-foreground ${moodTone}`}
                >
                    {spoken}
                </div>
                {gremlin && (
                    <p
                        className="mt-1 inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide"
                        data-testid="tome-companion-gremlin"
                    >
                        <span aria-hidden="true" style={{ color: gremlin.accent.hex }}>◆</span>
                        <span>{gremlinName(gremlin, language)}</span>
                        <span className="font-bold normal-case tracking-normal" aria-hidden="true" style={{ color: gremlin.accent.hex }}>{gremlin.glyph}</span>
                    </p>
                )}
            </div>
        </div>
    );
}
