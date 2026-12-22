'use client';

import { useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Lock, TriangleAlert, Undo2, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { digitKeyToIndex, isActivatableTarget } from '@/lib/keyboardShortcuts';
import { useMechanicKeyboardShortcuts } from '@/components/useMechanicKeyboardShortcuts';
import type { translations } from '@/lib/translations';
import { tileSequencesMatch, type SentenceBuildPayload } from '@/lib/data/questionInteractions';

interface SentenceBuildPayloadProps {
    payload: SentenceBuildPayload;
    t: (typeof translations)['en'];
    /**
     * Mechanic-as-scaffold ladder (P10). `>= 2`: the first `lockedPrefixCount ?? 1` target tiles
     * are pre-placed and locked in the tray and any `distractorTiles` are hidden (repair keeps
     * the prefix scaffold). `<= 1` or omitted: nothing is locked and the trap tiles join the pool,
     * so the learner has to leave them out instead of clicking every word.
     */
    supportLevel?: number;
    showResult: boolean;
    /** The store's verdict, so the component stays consistent with the feedback drawer. */
    isCorrect: boolean;
    /** Assembled sentence reported through the existing typing-answer pipeline. */
    onAnswer: (correct: boolean, assembledSentence: string) => void;
}

interface TileInstance {
    /**
     * Stable identity within the displayed pool. It equals the authored `tiles` index when no
     * trap tile is present; otherwise it is the final pool position, so ids never tell a
     * learner (or a tool) which tile is a trap.
     */
    id: number;
    text: string;
    /** Internal only. Never rendered as an attribute or class: the DOM must not give traps away. */
    isDistractor: boolean;
}

const PUNCTUATION_LEADING_REGEX = /^[.,!?;:]/;

/** Joins tiles into a readable sentence: no space before trailing punctuation. */
export function joinTiles(tiles: readonly string[]): string {
    return tiles.reduce((sentence, tile) => {
        if (!sentence) return tile;
        return PUNCTUATION_LEADING_REGEX.test(tile) ? `${sentence}${tile}` : `${sentence} ${tile}`;
    }, '');
}

/** Deterministic 32-bit FNV-1a hash of the tile text: identical on every render and machine. */
function tileHash(text: string): number {
    let hash = 0x811c9dc5;
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

/**
 * The displayed pool (P10): the authored tiles plus each active trap tile, slotted at a position
 * derived from its own text. A trap is therefore never simply appended (position never gives it
 * away) and yet the order is the same on every render. Two traps never sit side by side, which
 * would read as "the two odd ones out". With no traps this is exactly the authored order with
 * authored ids, so existing packs render precisely as before.
 */
export function buildTilePool(tiles: readonly string[], distractors: readonly string[]): TileInstance[] {
    const pool: TileInstance[] = tiles.map((text) => ({ id: -1, text: text.trim(), isDistractor: false }));
    distractors.forEach((text) => {
        const trap: TileInstance = { id: -1, text: text.trim(), isDistractor: true };
        let slot = tileHash(trap.text) % (pool.length + 1);
        // Step forward (wrapping) until the trap is not next to one already placed.
        for (let step = 0; step <= pool.length && pool.some((tile, index) => tile.isDistractor && Math.abs(index - slot) <= 1); step += 1) {
            slot = (slot + 1) % (pool.length + 1);
        }
        pool.splice(slot, 0, trap);
    });
    return pool.map((tile, id) => ({ ...tile, id }));
}

/**
 * Sentence Builder: click-to-assemble reconstruction. No drag-and-drop; every
 * tile is a native button (keyboard + screen-reader operable, >= 44px).
 * The assembled sequence is compared with `correctOrder` after case and
 * punctuation normalisation and reported through `onTypingAnswer`.
 *
 * Keyboard (R08): `1`..`9` place the matching tile still in the pool, `Backspace` removes the last
 * placed free tile (the Undo button), and `Enter` runs the check once the sentence is complete.
 * Enter keeps its native meaning on the Undo button and on the tiles themselves.
 */
export function SentenceBuilderQuestion({
    payload,
    t,
    supportLevel,
    showResult,
    isCorrect,
    onAnswer
}: SentenceBuildPayloadProps) {
    const copy = t.battle.interactions.sentenceBuild;
    const reduceMotion = useReducedMotion();
    const trayId = useId();
    const poolId = useId();
    const highSupport = supportLevel !== undefined && supportLevel >= 2;
    // Trap tiles are authored to differ from every needed word (the validator enforces it); the
    // look-alike guard only keeps a hand-edited payload from ever confusing a trap with a real tile.
    const distractors = (highSupport ? [] : (payload.distractorTiles ?? [])).filter(
        (trap) => !payload.correctOrder.some((word) => word.trim().toLowerCase() === trap.trim().toLowerCase())
    );
    const hasTraps = distractors.length > 0;
    const payloadKey = `${payload.tiles.join('\u0001')}\u0002${payload.correctOrder.join('\u0001')}\u0002${distractors.join('\u0001')}`;

    const poolTiles = buildTilePool(payload.tiles, distractors);

    const lockedCount = highSupport ? (payload.lockedPrefixCount ?? 1) : 0;

    // Pre-place the locked starter by consuming the first matching real tile instance for each prefix word.
    const initialTray: TileInstance[] = [];
    const consumed = new Set<number>();
    for (let index = 0; index < lockedCount && index < payload.correctOrder.length; index += 1) {
        const target = payload.correctOrder[index].trim();
        const match = poolTiles.find((tile) => !tile.isDistractor && !consumed.has(tile.id) && tile.text === target);
        if (!match) break;
        consumed.add(match.id);
        initialTray.push(match);
    }

    const [tray, setTray] = useState<TileInstance[]>(initialTray);
    const [submitted, setSubmitted] = useState<string | null>(null);
    const submitRef = useRef<HTMLButtonElement | null>(null);

    // Reset when the host reuses this instance for another sentence (previous-props pattern, no effect).
    const [seenPayloadKey, setSeenPayloadKey] = useState(payloadKey);
    if (seenPayloadKey !== payloadKey) {
        setSeenPayloadKey(payloadKey);
        setTray(initialTray);
        setSubmitted(null);
    }

    const lockedIds = new Set(initialTray.map((tile) => tile.id));
    const placedIds = new Set(tray.map((tile) => tile.id));
    const pool: TileInstance[] = poolTiles.filter((tile) => !placedIds.has(tile.id));
    // The sentence needs exactly `correctOrder.length` words; with traps in the pool the tray is
    // capped there, so a full tray plus leftover tiles means "one of these does not belong".
    const capacity = payload.correctOrder.length;
    const trayFull = tray.length >= capacity;
    const complete = tray.length === capacity;
    const answered = submitted !== null;
    const locked = showResult || answered;
    const assembled = tray.map((tile) => tile.text);
    const trapNotice = hasTraps
        ? (distractors.length === 1 ? copy.distractorNoticeOne : copy.distractorNoticeMany).replace('{count}', String(distractors.length))
        : null;
    const placedCounter = copy.placedCounter
        .replace('{placed}', String(tray.length))
        .replace('{total}', String(capacity));

    const placeTile = (tile: TileInstance) => {
        if (locked || placedIds.has(tile.id)) return;
        setTray((previous) => (previous.length >= capacity ? previous : [...previous, tile]));
    };

    const removeTile = (tile: TileInstance) => {
        if (locked || lockedIds.has(tile.id)) return;
        setTray((previous) => previous.filter((entry) => entry.id !== tile.id));
    };

    const undo = () => {
        if (locked) return;
        setTray((previous) => {
            for (let index = previous.length - 1; index >= 0; index -= 1) {
                if (!lockedIds.has(previous[index].id)) {
                    return previous.slice(0, index);
                }
            }
            return previous;
        });
    };

    const submit = () => {
        if (locked || !complete) return;
        const correct = tileSequencesMatch(assembled, payload.correctOrder);
        const sentence = joinTiles(assembled);
        setSubmitted(sentence);
        onAnswer(correct, sentence);
    };

    // The keyboard can only reach the first nine tiles, like the number row itself.
    const keyCount = Math.min(poolTiles.length, 9);

    useMechanicKeyboardShortcuts(!locked, (event) => {
        if (event.key === 'Backspace') {
            if (tray.length <= lockedCount) return;
            event.preventDefault();
            undo();
            return;
        }
        if (event.key === 'Enter') {
            if (!complete) return;
            // Enter keeps its native meaning on Undo and on the tiles; the enabled Check button confirms
            // the same way whether the shortcut or the native click runs it.
            if (isActivatableTarget(event.target) && event.target !== submitRef.current) return;
            event.preventDefault();
            submit();
            return;
        }
        const poolIndex = digitKeyToIndex(event.key, pool.length, event);
        if (poolIndex === null) return;
        event.preventDefault();
        placeTile(pool[poolIndex]);
    });

    return (
        <div className="space-y-4" data-testid="sentence-build" data-reduced-motion={reduceMotion ? 'true' : 'false'}>
            <div className="rounded-2xl border-2 border-sky-500/20 bg-sky-500/5 p-4">
                <p className="text-xs font-black uppercase tracking-wide text-sky-700 dark:text-sky-300">{copy.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{copy.instruction}</p>

                {trapNotice && (
                    <p
                        className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm font-bold leading-relaxed text-amber-800 dark:text-amber-300"
                        data-testid="sentence-distractor-notice"
                    >
                        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{trapNotice}</span>
                    </p>
                )}

                {/* Tray */}
                <div
                    id={trayId}
                    role="group"
                    aria-label={copy.trayLabel}
                    data-testid="sentence-tray"
                    className={cn(
                        'mt-3 min-h-[56px] rounded-xl border-2 border-dashed p-2 text-lg font-semibold leading-relaxed',
                        tray.length === 0 ? 'border-border bg-background/40' : 'border-sky-500/40 bg-background/70'
                    )}
                >
                    {tray.length === 0 && <span className="text-sm font-normal text-muted-foreground">{copy.trayEmpty}</span>}
                    {tray.map((tile) => {
                        const isLocked = lockedIds.has(tile.id);
                        return (
                            <button
                                key={tile.id}
                                type="button"
                                data-testid={`sentence-tray-${tile.id}`}
                                data-reading-comfort="text"
                                onClick={() => removeTile(tile)}
                                disabled={locked || isLocked}
                                aria-label={isLocked ? `${copy.lockedLabel}: ${tile.text}` : copy.removeTile.replace('{tile}', tile.text)}
                                className={cn(
                                    'm-1 inline-flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-lg border-2 px-3 py-1 text-left align-middle shadow-card transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2',
                                    isLocked
                                        ? 'border-sky-500/50 bg-sky-500/10 text-foreground'
                                        : 'border-sky-500/40 bg-card text-foreground hover:border-amber-500 hover:bg-amber-500/10'
                                )}
                            >
                                {isLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-300" aria-hidden="true" />}
                                {tile.text}
                            </button>
                        );
                    })}
                </div>

                {/* Pool: trap tiles render exactly like real tiles, with no distinguishing attribute. */}
                <div id={poolId} role="group" aria-label={copy.poolLabel} data-testid="sentence-pool" className="mt-3 flex flex-wrap gap-2">
                    {pool.map((tile) => (
                        <button
                            key={tile.id}
                            type="button"
                            data-testid={`sentence-tile-${tile.id}`}
                            data-reading-comfort="text"
                            onClick={() => placeTile(tile)}
                            disabled={locked || trayFull}
                            className={cn(
                                'min-h-[44px] min-w-[44px] rounded-xl border-2 border-border bg-card px-4 py-2 text-base font-semibold shadow-card transition-colors motion-reduce:transition-none hover:border-sky-500 hover:bg-sky-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 disabled:cursor-default',
                                trayFull && !locked && 'opacity-60'
                            )}
                        >
                            {tile.text}
                        </button>
                    ))}
                </div>

                {!locked && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            data-testid="sentence-undo"
                            onClick={undo}
                            disabled={tray.length <= lockedCount}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-border bg-background/60 px-4 py-2 text-sm font-bold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-50"
                        >
                            <Undo2 className="h-4 w-4" aria-hidden="true" />
                            {copy.undo}
                        </button>
                        <button
                            type="button"
                            data-testid="sentence-submit"
                            onClick={submit}
                            disabled={!complete}
                            ref={(element) => {
                                submitRef.current = element;
                            }}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-black uppercase tracking-wide text-primary-foreground shadow transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-50"
                        >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            {copy.submit}
                        </button>
                        {hasTraps ? (
                            <p className="text-xs text-muted-foreground">
                                <span aria-live="polite" aria-atomic="true" data-testid="sentence-placed-counter">{placedCounter}</span>
                                {' · '}
                                <span data-testid="sentence-progress-hint">{trayFull ? copy.trayFullHint : copy.trapSubmitHint}</span>
                            </p>
                        ) : (
                            !complete && <p className="text-xs text-muted-foreground">{copy.submitHint}</p>
                        )}
                    </div>
                )}

                {!locked && (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground" data-testid="sentence-keyboard-hint">
                        {copy.keyboardHint.replace('{total}', String(keyCount))}
                    </p>
                )}
            </div>

            {showResult && (
                <motion.div
                    initial={reduceMotion ? false : { y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className={cn(
                        'rounded-2xl border-2 p-4',
                        isCorrect ? 'border-emerald-500/35 bg-emerald-500/10' : 'border-amber-500/35 bg-amber-500/10'
                    )}
                    data-testid="sentence-result"
                >
                    <p className={cn('flex items-center gap-2 text-xs font-black uppercase tracking-wide', isCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300')}>
                        {isCorrect ? <Check className="h-4 w-4" aria-hidden="true" /> : <XCircle className="h-4 w-4" aria-hidden="true" />}
                        {copy.resultTitle}
                    </p>
                    <p className="mt-1 text-lg font-semibold leading-relaxed" data-testid="sentence-target">
                        {joinTiles(payload.correctOrder)}
                    </p>
                    {!isCorrect && submitted && (
                        <p className="mt-2 text-sm text-amber-800 dark:text-amber-200" data-testid="sentence-your-sentence">
                            {copy.yourSentence}: <span className="font-bold">{submitted}</span>
                        </p>
                    )}
                </motion.div>
            )}
        </div>
    );
}
