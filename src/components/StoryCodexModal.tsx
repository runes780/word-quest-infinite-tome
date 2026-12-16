'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BookOpen, Bug, ChevronDown, Flame, Lock, Medal, Sparkles, Target, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import type { SealTier, StoryCodexSummary } from '@/lib/data/storyCodex';
import { GREMLINS, gremlinName, gremlinStrategyTip, gremlinTagline, type GremlinId } from '@/lib/data/gremlins';
import { objectiveTitle, type LearningObjectiveId } from '@/lib/data/learningObjectives';

interface StoryCodexModalProps {
    open: boolean;
    onClose: () => void;
    codex: StoryCodexSummary;
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /**
     * Optional zero-AI practice entry point for a Gremlin's objectives. Omit it and the
     * playbook stays read-only, so existing callers are unaffected.
     */
    onPracticeGremlin?: (gremlinId: GremlinId, objectiveIds: LearningObjectiveId[]) => void;
}

const TIER_STYLE: Record<SealTier, string> = {
    locked: 'border-border bg-secondary/40 text-muted-foreground',
    bronze: 'border-amber-700/40 bg-amber-100/70 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200',
    silver: 'border-slate-500/40 bg-slate-200/70 text-slate-700 dark:bg-slate-500/15 dark:text-slate-200',
    // Gold ink must clear WCAG AA even under the hint line's `opacity-90`: `text-yellow-700` blended
    // into `bg-yellow-100` measured about 4.0:1 (serious axe `color-contrast`, found by the V3 browser
    // spec the first time a Gold seal rendered); `text-yellow-800` sits at about 5.2:1.
    gold: 'border-yellow-500/50 bg-yellow-100/80 text-yellow-800 dark:bg-yellow-500/15 dark:text-yellow-200'
};

function TierIcon({ tier }: { tier: SealTier }) {
    const icon = tier === 'gold' ? Sparkles : tier === 'silver' ? Medal : tier === 'bronze' ? Medal : Lock;
    const Icon = icon;
    return <Icon className={cn('h-6 w-6 shrink-0', tier === 'locked' && 'opacity-60')} aria-hidden="true" />;
}

/**
 * Storybook Codex: a purely cosmetic, evidence-honest collectible gallery
 * (objective seals, Gremlins caught, weekly lanterns, pages restored).
 * Accessible dialog: Escape and a >= 44px Close button dismiss it, focus moves
 * to Close on open, and nothing is ever shown as a penalty or a lost streak.
 * Each Gremlin card is a disclosure button (>= 44px, `aria-expanded`) that opens
 * its bilingual Anti-Gremlin Playbook; the reveal is instant, so it is reduced-motion safe.
 */
export function StoryCodexModal({ open, onClose, codex, t, language = 'en', onPracticeGremlin }: StoryCodexModalProps) {
    const copy = t.codex;
    const reduceMotion = useReducedMotion();
    const titleId = useId();
    const closeRef = useRef<HTMLButtonElement | null>(null);
    const [expandedGremlin, setExpandedGremlin] = useState<GremlinId | null>(null);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        closeRef.current?.focus();
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    const todayKey = codex.lanterns[codex.lanterns.length - 1]?.dateKey;
    const litDays = codex.lanterns.filter((day) => day.active).length;

    return (
        <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={onClose}
            data-testid="story-codex-backdrop"
        >
            <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                data-testid="story-codex-modal"
                data-reduced-motion={reduceMotion ? 'true' : 'false'}
                initial={reduceMotion ? false : { y: 24, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.2 }}
                onClick={(event) => event.stopPropagation()}
                className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl border border-primary/20 bg-card p-5 shadow-2xl sm:rounded-3xl sm:p-6"
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 id={titleId} className="text-2xl font-black tracking-tight text-foreground">{copy.title}</h2>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{copy.subtitle}</p>
                    </div>
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={onClose}
                        aria-label={copy.close}
                        data-testid="story-codex-close"
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border bg-background/70 text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <section className="mt-5" aria-labelledby={`${titleId}-seals`}>
                    <h3 id={`${titleId}-seals`} className="text-xs font-black uppercase tracking-wide text-primary">{copy.sealsTitle}</h3>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="codex-seals">
                        {codex.seals.map((seal) => (
                            <div
                                key={seal.objectiveId}
                                data-testid={`codex-seal-${seal.objectiveId}`}
                                data-tier={seal.tier}
                                className={cn('rounded-2xl border-2 p-3', TIER_STYLE[seal.tier])}
                            >
                                <div className="flex items-center gap-2">
                                    <TierIcon tier={seal.tier} />
                                    <p className="min-w-0 text-sm font-black leading-tight">{objectiveTitle(seal.objectiveId, language)}</p>
                                </div>
                                <p className="mt-2 text-xs font-black uppercase tracking-wide">{copy.tiers[seal.tier]}</p>
                                <p className="mt-1 text-[11px] leading-relaxed opacity-90">{copy.tierHints[seal.tier]}</p>
                            </div>
                        ))}
                    </div>
                    {codex.seals.every((seal) => seal.tier === 'locked') && (
                        <p className="mt-2 text-sm text-muted-foreground">{copy.noSeals}</p>
                    )}
                </section>

                <section className="mt-5" aria-labelledby={`${titleId}-gremlins`}>
                    <h3 id={`${titleId}-gremlins`} className="text-xs font-black uppercase tracking-wide text-primary">{copy.gremlinsTitle}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-foreground/80">{copy.playbookHint}</p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="codex-gremlins">
                        {GREMLINS.map((gremlin) => {
                            const caught = codex.gremlinCatches[gremlin.id] ?? 0;
                            const expanded = expandedGremlin === gremlin.id;
                            const playbookId = `${titleId}-gremlin-playbook-${gremlin.id}`;
                            return (
                                <div
                                    key={gremlin.id}
                                    data-testid={`codex-gremlin-${gremlin.id}`}
                                    data-caught={caught > 0 ? 'true' : 'false'}
                                    data-expanded={expanded ? 'true' : 'false'}
                                    className={cn(
                                        'flex flex-col rounded-2xl border-2',
                                        caught > 0 ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-border bg-secondary/40'
                                    )}
                                >
                                    <button
                                        type="button"
                                        aria-expanded={expanded}
                                        aria-controls={playbookId}
                                        onClick={() => setExpandedGremlin(expanded ? null : gremlin.id)}
                                        data-testid={`codex-gremlin-toggle-${gremlin.id}`}
                                        className="flex min-h-[44px] w-full items-start gap-2 rounded-2xl p-3 text-left transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    >
                                        <Bug className="mt-0.5 h-4 w-4 shrink-0" style={{ color: gremlin.accent.hex }} aria-hidden="true" />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-black leading-tight text-foreground">{gremlinName(gremlin, language)}</p>
                                            {/* WCAG AA (Pedagogy V2 / P08): the glyph is real text, so it uses the theme ink. The
                                            colour-blind-safe Okabe-Ito accents stay on the Bug icon above it; as 11px text they
                                            measured only 2.2-3.5:1 on the light card (and the Word-Swap blue cannot reach 4.5:1
                                            as text on any background). */}
                                        <p className="text-[11px] font-black leading-relaxed text-foreground" data-testid={`codex-gremlin-glyph-${gremlin.id}`}>
                                            {gremlin.glyph}
                                        </p>
                                            <p className={cn('mt-1 text-xs font-bold', caught > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground')}>
                                                {caught > 0 ? copy.catches.replace('{count}', String(caught)) : copy.noneCaught}
                                            </p>
                                        </div>
                                        <ChevronDown
                                            className={cn('mt-1 h-4 w-4 shrink-0 text-muted-foreground', expanded && 'rotate-180', !reduceMotion && 'transition-transform duration-200')}
                                            aria-hidden="true"
                                        />
                                    </button>
                                    <div id={playbookId} hidden={!expanded} data-testid={`codex-gremlin-playbook-${gremlin.id}`} className="border-t border-border/70 px-3 pb-3 pt-2">
                                        <p className="text-[11px] font-black uppercase tracking-wide text-primary">{copy.trickLabel}</p>
                                        <p className="mt-0.5 text-xs leading-relaxed text-foreground">{gremlinTagline(gremlin, language)}</p>
                                        <p className="mt-2 text-[11px] font-black uppercase tracking-wide text-primary">{copy.counterMoveLabel}</p>
                                        <p className="mt-0.5 text-xs leading-relaxed text-foreground">{gremlinStrategyTip(gremlin, language)}</p>
                                        {onPracticeGremlin && (
                                            <button
                                                type="button"
                                                onClick={() => onPracticeGremlin(gremlin.id, [...gremlin.objectiveIds])}
                                                data-testid={`codex-gremlin-practice-${gremlin.id}`}
                                                className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3 text-xs font-black text-foreground transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                            >
                                                <Target className="h-4 w-4" aria-hidden="true" />
                                                {copy.practiceGremlin}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>

                <section className="mt-5" aria-labelledby={`${titleId}-lanterns`}>
                    <h3 id={`${titleId}-lanterns`} className="text-xs font-black uppercase tracking-wide text-primary">{copy.lanternsTitle}</h3>
                    <div className="mt-2 grid grid-cols-7 gap-1 rounded-2xl border border-border bg-secondary/30 p-3" data-testid="codex-lanterns">
                        {codex.lanterns.map((day) => {
                            const weekday = copy.lanterns.weekdays[day.weekdayIndex] ?? '';
                            return (
                                <div key={day.dateKey} className="flex flex-col items-center gap-1 text-center" data-testid={`codex-lantern-${day.dateKey}`} data-active={day.active ? 'true' : 'false'}>
                                    <Flame
                                        className={cn('h-5 w-5', day.active ? 'text-amber-500' : 'text-muted-foreground/40')}
                                        aria-hidden="true"
                                    />
                                    <span className="text-[10px] font-bold text-muted-foreground">{weekday}</span>
                                    <span className={cn('text-[10px] font-black uppercase tracking-wide', day.active ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground')}>
                                        {day.active ? copy.lanterns.lit : copy.lanterns.quiet}
                                    </span>
                                    {day.dateKey === todayKey && <span className="text-[10px] font-black text-primary">{copy.lanterns.today}</span>}
                                </div>
                            );
                        })}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{copy.lanterns.note}</p>
                </section>

                <section className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3" aria-labelledby={`${titleId}-pages`}>
                    <BookOpen className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                    <div className="min-w-0">
                        <h3 id={`${titleId}-pages`} className="text-xs font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{copy.pagesTitle}</h3>
                        <p className="text-sm font-black text-foreground" data-testid="codex-pages">
                            {copy.pages.replace('{count}', String(codex.restoredPages))}
                            <span className="sr-only">, {litDays} {copy.lanterns.lit.toLowerCase()}</span>
                        </p>
                    </div>
                </section>
            </motion.div>
        </div>
    );
}
