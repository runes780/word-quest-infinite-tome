/**
 * Structured interaction payloads for the four authentic language mechanics:
 *
 *   1. evidence-highlight  (locate-evidence)      – tap the proof clue in a passage
 *   2. spot-fix            (transform-form)      – catch and fix a Misconception Gremlin
 *   3. sentence-build      (reconstruct)         – tap tiles to assemble a sentence
 *   4. listen-first        (listen)              – hear first; text is an explicit scaffold
 *
 * Design rules (see docs/GLM_EXECUTION_PACK/02_TASK_QUEUE.md, T02):
 *  - Pure, dependency-free data layer. No Dexie, no store, no React.
 *  - Strict bounds and index checks. Anything malformed is dropped so the battle
 *    UI falls back to the standard `choice` flow instead of crashing.
 *  - `sanitizeInteractionPayload` returns a NEW object containing only the
 *    contract fields, so unknown keys (e.g. injected PII or internal fields)
 *    can never ride along on a question.
 */

export type QuestionInteractionKind =
    | 'evidence-highlight'
    | 'spot-fix'
    | 'sentence-build'
    | 'listen-first';

export const INTERACTION_KINDS: readonly QuestionInteractionKind[] = [
    'evidence-highlight',
    'spot-fix',
    'sentence-build',
    'listen-first'
];

export interface EvidenceHighlightPayload {
    kind: 'evidence-highlight';
    /** 3..16 segments forming the short passage. */
    passageSegments: string[];
    /** >= 1 valid indices pointing to the proof clue(s). */
    evidenceIndices: number[];
    /** Optional candidate indices shown when supportLevel >= 2. Must include every evidence index. */
    scaffoldCandidateIndices?: number[];
    followUpPrompt?: string;
}

export interface SpotFixPayload {
    kind: 'spot-fix';
    /** 3..18 tokens forming the sentence with exactly one bug. */
    tokens: string[];
    /** Index of the erroneous token. */
    bugIndex: number;
    /** Replacement word/phrase. Must differ from the buggy token. */
    correctFix: string;
    /** 2..4 distinct options (case-insensitive) including `correctFix`. */
    fixOptions: string[];
    /** Optional index of the grammar cue word (e.g. "Yesterday"). Must not be the bug itself. */
    clueIndex?: number;
    /** Optional Gremlin id slug, e.g. 'clock-thief' | 'echo-skip' | 'signpost'. */
    gremlinId?: string;
    /**
     * Free-production ladder (P10). When `true` and `supportLevel === 0`, Step 2 opens with a
     * clean typing box so the learner produces the fix from memory; a "Show choices" button
     * reveals `fixOptions` and honestly counts as a hint. No effect at any other support level.
     */
    allowFreeInput?: boolean;
}

export interface SentenceBuildPayload {
    kind: 'sentence-build';
    /** 3..12 word/phrase tiles in shuffled display order. */
    tiles: string[];
    /** Exact sequence of tiles forming the target sentence; a permutation of `tiles`. */
    correctOrder: string[];
    /** Tiles pre-locked in the tray when supportLevel >= 2. Defaults to 1 in the UI. */
    lockedPrefixCount?: number;
    /**
     * Mechanic-as-scaffold ladder (P10). 1..2 trap tiles mixed into the pool at `supportLevel <= 1`
     * (hidden at `>= 2`, where prefix locking is the scaffold instead). Each trap must differ from
     * every tile in `correctOrder` (case- and punctuation-insensitive), so a trap can never be
     * confused with a word the sentence needs. `tiles` stays an exact permutation of `correctOrder`.
     */
    distractorTiles?: string[];
}

export interface ListenFirstPayload {
    kind: 'listen-first';
    /** Text spoken via TTS. */
    spokenText: string;
    /** Revealed only when the learner requests the text scaffold. */
    transcriptHint: string;
    /** true -> revealing the transcript counts as `hintUsed`. */
    hideTextByDefault: boolean;
}

export type QuestionInteractionPayload =
    | EvidenceHighlightPayload
    | SpotFixPayload
    | SentenceBuildPayload
    | ListenFirstPayload;

// --- Bounds (exported so pack authors and tests can reference them) ---
export const EVIDENCE_SEGMENT_MIN = 3;
export const EVIDENCE_SEGMENT_MAX = 16;
export const SPOT_FIX_TOKEN_MIN = 3;
export const SPOT_FIX_TOKEN_MAX = 18;
export const SENTENCE_TILE_MIN = 3;
export const SENTENCE_TILE_MAX = 12;
export const FIX_OPTION_MIN = 2;
export const FIX_OPTION_MAX = 4;
export const DISTRACTOR_TILE_MIN = 1;
export const DISTRACTOR_TILE_MAX = 2;
export const MAX_SEGMENT_CHARS = 240;
export const MAX_FIX_CHARS = 40;
export const MAX_PROMPT_CHARS = 200;
export const MAX_TRANSCRIPT_CHARS = 400;
const GREMLIN_ID_REGEX = /^[a-z][a-z0-9-]{1,31}$/;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export function isQuestionInteractionKind(value: unknown): value is QuestionInteractionKind {
    return typeof value === 'string' && (INTERACTION_KINDS as readonly string[]).includes(value);
}

// --- Primitive guards ---

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBoundedText(value: unknown, maxChars: number): value is string {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.length > maxChars) return false;
    return !CONTROL_CHARS_REGEX.test(trimmed) && !/[\u3400-\u9FFF]/.test(trimmed);
}

function isTextArray(value: unknown, min: number, max: number, maxChars: number): value is string[] {
    return Array.isArray(value) &&
        value.length >= min &&
        value.length <= max &&
        value.every((entry) => isBoundedText(entry, maxChars));
}

function isInteger(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** Index list: non-empty (or empty when `allowEmpty`), integers in range, no duplicates. */
function isIndexList(value: unknown, upperExclusive: number, allowEmpty = false): value is number[] {
    if (!Array.isArray(value)) return false;
    if (value.length === 0) return allowEmpty;
    if (value.length > upperExclusive) return false;
    const seen = new Set<number>();
    return value.every((entry) => {
        if (!isInteger(entry) || entry >= upperExclusive || seen.has(entry)) return false;
        seen.add(entry);
        return true;
    });
}

function normalizeCase(value: string): string {
    return value.trim().toLowerCase();
}

/**
 * Identity keys a learner could read two tiles under: the trimmed lower-case text, plus the
 * punctuation-stripped form Sentence Builder actually compares with (so `oclock` cannot sit in
 * the pool as a "trap" for `o’clock`). Punctuation-only tiles (`.` / `!`) share no key.
 */
function tileIdentityKeys(value: string): string[] {
    const keys = new Set<string>([normalizeCase(value)]);
    const forMatch = normalizeForTileMatch(value);
    if (forMatch) keys.add(forMatch);
    return [...keys];
}

// --- Per-kind validators ---

function validateEvidenceHighlight(raw: Record<string, unknown>): boolean {
    if (!isTextArray(raw.passageSegments, EVIDENCE_SEGMENT_MIN, EVIDENCE_SEGMENT_MAX, MAX_SEGMENT_CHARS)) return false;
    const segmentCount = raw.passageSegments.length;
    if (!isIndexList(raw.evidenceIndices, segmentCount)) return false;

    if (raw.scaffoldCandidateIndices !== undefined) {
        if (!isIndexList(raw.scaffoldCandidateIndices, segmentCount, true)) return false;
        // A scaffold that hides the real clue would mislead the learner, so the
        // candidate set must contain every evidence index.
        const candidates = new Set(raw.scaffoldCandidateIndices);
        if (!raw.evidenceIndices.every((index) => candidates.has(index))) return false;
    }
    if (raw.followUpPrompt !== undefined && !isBoundedText(raw.followUpPrompt, MAX_PROMPT_CHARS)) return false;
    return true;
}

function validateSpotFix(raw: Record<string, unknown>): boolean {
    if (!isTextArray(raw.tokens, SPOT_FIX_TOKEN_MIN, SPOT_FIX_TOKEN_MAX, MAX_SEGMENT_CHARS)) return false;
    if (!isInteger(raw.bugIndex) || raw.bugIndex >= raw.tokens.length) return false;
    if (!isBoundedText(raw.correctFix, MAX_FIX_CHARS)) return false;

    const tokens = raw.tokens as string[];
    const correctFix = raw.correctFix as string;
    // There must actually be a bug to fix.
    if (normalizeCase(tokens[raw.bugIndex as number]) === normalizeCase(correctFix)) return false;

    if (!Array.isArray(raw.fixOptions) ||
        raw.fixOptions.length < FIX_OPTION_MIN ||
        raw.fixOptions.length > FIX_OPTION_MAX ||
        !raw.fixOptions.every((option) => isBoundedText(option, MAX_FIX_CHARS))) {
        return false;
    }
    const uniqueOptions = new Set((raw.fixOptions as string[]).map(normalizeCase));
    if (uniqueOptions.size !== raw.fixOptions.length) return false;
    if (!uniqueOptions.has(normalizeCase(correctFix))) return false;

    if (raw.clueIndex !== undefined) {
        if (!isInteger(raw.clueIndex) || raw.clueIndex >= tokens.length || raw.clueIndex === raw.bugIndex) return false;
    }
    if (raw.gremlinId !== undefined && (typeof raw.gremlinId !== 'string' || !GREMLIN_ID_REGEX.test(raw.gremlinId))) {
        return false;
    }
    if (raw.allowFreeInput !== undefined && typeof raw.allowFreeInput !== 'boolean') return false;
    return true;
}

function validateSentenceBuild(raw: Record<string, unknown>): boolean {
    if (!isTextArray(raw.tiles, SENTENCE_TILE_MIN, SENTENCE_TILE_MAX, MAX_FIX_CHARS)) return false;
    if (!Array.isArray(raw.correctOrder) || raw.correctOrder.length !== raw.tiles.length) return false;
    if (!(raw.correctOrder as unknown[]).every((tile) => isBoundedText(tile, MAX_FIX_CHARS))) return false;

    // `correctOrder` must be an exact multiset permutation of `tiles`.
    const pool = new Map<string, number>();
    (raw.tiles as string[]).forEach((tile) => {
        const key = tile.trim();
        pool.set(key, (pool.get(key) ?? 0) + 1);
    });
    for (const tile of raw.correctOrder as string[]) {
        const key = tile.trim();
        const remaining = pool.get(key) ?? 0;
        if (remaining === 0) return false;
        pool.set(key, remaining - 1);
    }

    if (raw.lockedPrefixCount !== undefined) {
        const count = raw.lockedPrefixCount;
        // At least one tile must remain free for the learner to place.
        if (!isInteger(count) || count > (raw.correctOrder as string[]).length - 1) return false;
    }

    if (raw.distractorTiles !== undefined) {
        if (!isTextArray(raw.distractorTiles, DISTRACTOR_TILE_MIN, DISTRACTOR_TILE_MAX, MAX_FIX_CHARS)) return false;
        // A trap must be a trap: never a duplicate of another trap, never a word the sentence needs
        // (in any casing or punctuation the learner could mistake for the real tile).
        const needed = new Set((raw.correctOrder as string[]).flatMap(tileIdentityKeys));
        const seenTraps = new Set<string>();
        for (const trap of raw.distractorTiles as string[]) {
            const keys = tileIdentityKeys(trap);
            if (keys.some((key) => needed.has(key) || seenTraps.has(key))) return false;
            keys.forEach((key) => seenTraps.add(key));
        }
    }
    return true;
}

function validateListenFirst(raw: Record<string, unknown>): boolean {
    if (!isBoundedText(raw.spokenText, MAX_TRANSCRIPT_CHARS)) return false;
    if (!isBoundedText(raw.transcriptHint, MAX_TRANSCRIPT_CHARS)) return false;
    if (typeof raw.hideTextByDefault !== 'boolean') return false;
    return true;
}

/**
 * Strict shape check. Returns the payload typed when it satisfies every bound,
 * otherwise `undefined`. Never mutates its input. Does not strip extra keys —
 * use `sanitizeInteractionPayload` when the payload crosses a trust boundary.
 */
export function validateInteractionPayload(payload: unknown): QuestionInteractionPayload | undefined {
    if (!isPlainObject(payload)) return undefined;
    const valid = payload.kind === 'evidence-highlight' ? validateEvidenceHighlight(payload)
        : payload.kind === 'spot-fix' ? validateSpotFix(payload)
            : payload.kind === 'sentence-build' ? validateSentenceBuild(payload)
                : payload.kind === 'listen-first' ? validateListenFirst(payload)
                    : false;
    return valid ? (payload as unknown as QuestionInteractionPayload) : undefined;
}

/**
 * Validates and returns a fresh minimal copy containing only the contract
 * fields (strings trimmed). Malformed input yields `undefined` so battle can
 * fall back to the standard choice flow.
 */
export function sanitizeInteractionPayload(payload: unknown): QuestionInteractionPayload | undefined {
    const validated = validateInteractionPayload(payload);
    if (!validated) return undefined;

    switch (validated.kind) {
        case 'evidence-highlight': {
            const out: EvidenceHighlightPayload = {
                kind: 'evidence-highlight',
                passageSegments: validated.passageSegments.map((segment) => segment.trim()),
                evidenceIndices: [...validated.evidenceIndices]
            };
            if (validated.scaffoldCandidateIndices) out.scaffoldCandidateIndices = [...validated.scaffoldCandidateIndices];
            if (validated.followUpPrompt !== undefined) out.followUpPrompt = validated.followUpPrompt.trim();
            return out;
        }
        case 'spot-fix': {
            const out: SpotFixPayload = {
                kind: 'spot-fix',
                tokens: validated.tokens.map((token) => token.trim()),
                bugIndex: validated.bugIndex,
                correctFix: validated.correctFix.trim(),
                fixOptions: validated.fixOptions.map((option) => option.trim())
            };
            if (validated.clueIndex !== undefined) out.clueIndex = validated.clueIndex;
            if (validated.gremlinId !== undefined) out.gremlinId = validated.gremlinId;
            // Only an explicit `true` is carried; `false` is the default, so it stays out of the payload.
            if (validated.allowFreeInput === true) out.allowFreeInput = true;
            return out;
        }
        case 'sentence-build': {
            const out: SentenceBuildPayload = {
                kind: 'sentence-build',
                tiles: validated.tiles.map((tile) => tile.trim()),
                correctOrder: validated.correctOrder.map((tile) => tile.trim())
            };
            if (validated.lockedPrefixCount !== undefined) out.lockedPrefixCount = validated.lockedPrefixCount;
            if (validated.distractorTiles !== undefined) out.distractorTiles = validated.distractorTiles.map((tile) => tile.trim());
            return out;
        }
        case 'listen-first':
            return {
                kind: 'listen-first',
                spokenText: validated.spokenText.trim(),
                transcriptHint: validated.transcriptHint.trim(),
                hideTextByDefault: validated.hideTextByDefault
            };
        default:
            return undefined;
    }
}

/**
 * Case- and punctuation-insensitive tile comparison used by Sentence Builder.
 * Collapses whitespace so `Hello ,  world` and `hello, world` match.
 */
export function normalizeForTileMatch(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/** True when two tile sequences match after `normalizeForTileMatch`. */
export function tileSequencesMatch(assembled: readonly string[], target: readonly string[]): boolean {
    if (assembled.length !== target.length) return false;
    return assembled.every((tile, index) => normalizeForTileMatch(tile) === normalizeForTileMatch(target[index]));
}
