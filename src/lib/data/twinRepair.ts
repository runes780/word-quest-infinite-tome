import type { Monster } from '@/store/gameStore';

/**
 * Twin-item delayed-in-session repair (Pedagogy V2 / P04).
 *
 * An immediate repair confirms the clue, but it mostly tests a short-term echo
 * of the answer the learner just saw (Bjork: immediate repair is an easy,
 * massed re-exposure). To check whether the RULE was actually acquired, a
 * successful repair schedules one unused isomorphic `practice` sibling
 * (strictly different `contextId`, same construct) a couple of steps later in
 * the same session, without forced clue scaffolding (`supportLevel: 1`).
 *
 * Invariants (see docs/PEDAGOGY_JOY_V2/BLUEPRINT.md):
 *  - Measurement hygiene: only `practice` items are ever consumed. `delayed-probe`
 *    and `transfer` items keep their fresh contexts for real retention and
 *    transfer measurement, even when they share the equivalence group.
 *  - Teacher pack sovereignty: the caller decides the pool (the active reviewed
 *    unit pack when one is loaded, otherwise the reviewed controlled content).
 *  - Evidence honesty: a twin check is an ordinary first-exposure practice
 *    retrieval. It never claims `delayed-independent` or `transfer-independent`,
 *    and the store's standard evidence policy (hints, same-target exposure,
 *    practice-only contracts) still applies to it unchanged.
 *  - Bounded: at most `MAX_TWIN_REPAIRS_PER_SESSION` per session, never inside a
 *    learning run, never chained from another twin, never once the session has
 *    reached `MAX_SESSION_LENGTH_FOR_TWIN` questions.
 *
 * Everything here is pure: no store, Dexie, or network access.
 */

export const MAX_TWIN_REPAIRS_PER_SESSION = 2;
export const TWIN_REPAIR_DELAY_STEPS = 2;
export const MAX_SESSION_LENGTH_FOR_TWIN = 12;

/** Twin ids live at or above this base so they never collide with pack, controlled, or repair ids. */
const TWIN_REPAIR_ID_BASE = 2_000_000;

export interface TwinRepairSelectionInput {
    /** The immediate repair the learner just answered correctly. */
    repairedQuestion: Monster;
    /** Every question currently in the session queue (answered and upcoming, repairs included). */
    sessionQuestions: readonly Monster[];
    /** Reviewed practice items the teacher allowed for this session (pack or controlled content). */
    candidatePool: readonly Monster[];
}

export interface TwinRepairSchedulingInput {
    currentQuestion: Monster;
    questions: readonly Monster[];
    hasActiveLearningRun: boolean;
}

const normalizeText = (value: string | undefined | null): string =>
    (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** `packItemId` is carried by pack monsters (`UnitPackMonster`) but is not part of the base `Monster` type. */
const packItemIdOf = (item: Monster): string | undefined => {
    const value = (item as { packItemId?: unknown }).packItemId;
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};

/** `past_tense:regular_ed` -> `past_tense`; a tag without a separator is its own prefix. */
export const skillTagPrefix = (skillTag?: string): string => {
    const tag = (skillTag ?? '').trim();
    const separator = tag.indexOf(':');
    return separator > 0 ? tag.slice(0, separator) : tag;
};

/**
 * A usable sibling is an ordinary practice item. Measurement items are never
 * consumed, and a transfer / diagnostic attempt kind is treated as measurement
 * even when the role is missing, so a mislabelled item cannot slip through.
 */
const isPracticeItem = (item: Monster): boolean =>
    (item.assessmentRole ?? 'practice') === 'practice' &&
    item.attemptKind !== 'transfer' &&
    item.attemptKind !== 'diagnostic' &&
    !item.isImmediateRepair &&
    !item.isTwinRepairCheck &&
    !item.isBoss;

/** Already used = same normalized context, same normalized stem, or same pack item as anything in the session. */
const isAlreadyInSession = (candidate: Monster, sessionQuestions: readonly Monster[]): boolean => {
    const candidateContext = normalizeText(candidate.contextId);
    const candidateQuestion = normalizeText(candidate.question);
    const candidatePackItemId = packItemIdOf(candidate);
    return sessionQuestions.some((used) =>
        (Boolean(candidateContext) && normalizeText(used.contextId) === candidateContext) ||
        normalizeText(used.question) === candidateQuestion ||
        (Boolean(candidatePackItemId) && packItemIdOf(used) === candidatePackItemId)
    );
};

/** The twin must be a strictly new instance of the construct: never the repaired context and never the repaired stem. */
const isRepairedInstance = (candidate: Monster, repaired: Monster): boolean => {
    const candidateContext = normalizeText(candidate.contextId);
    const repairedContext = normalizeText(repaired.contextId);
    if (candidateContext && repairedContext && candidateContext === repairedContext) return true;
    return normalizeText(candidate.question) === normalizeText(repaired.question);
};

/**
 * Construct proximity tiers. Lower is a closer sibling:
 *  1. same `equivalenceGroup` (the reviewed "interchangeable measure" label),
 *  2. same `learningObjectiveId` and same `skillTag` prefix
 *     (e.g. `past_tense:regular_ed` with `past_tense:regular_played`),
 *  3. same `learningObjectiveId` (any unused practice item for that objective),
 *  Infinity = not the same construct at all.
 */
const constructTier = (candidate: Monster, repaired: Monster): number => {
    const repairedGroup = (repaired.equivalenceGroup ?? '').trim();
    if (repairedGroup && (candidate.equivalenceGroup ?? '').trim() === repairedGroup) return 1;
    if (!candidate.learningObjectiveId || !repaired.learningObjectiveId) return Number.POSITIVE_INFINITY;
    if (candidate.learningObjectiveId !== repaired.learningObjectiveId) return Number.POSITIVE_INFINITY;
    const candidatePrefix = skillTagPrefix(candidate.skillTag);
    const repairedPrefix = skillTagPrefix(repaired.skillTag);
    return candidatePrefix && repairedPrefix && candidatePrefix === repairedPrefix ? 2 : 3;
};

/**
 * Picks the unused practice sibling that is closest to the repaired construct,
 * in deterministic pool order. Returns `null` when nothing safe is available;
 * the session then simply continues without a twin check.
 */
export function selectTwinRepairCandidate(input: TwinRepairSelectionInput): Monster | null {
    const { repairedQuestion, sessionQuestions, candidatePool } = input;
    const eligible = candidatePool
        .filter(isPracticeItem)
        .filter((item) => !isAlreadyInSession(item, sessionQuestions))
        .filter((item) => !isRepairedInstance(item, repairedQuestion))
        .map((item) => ({ item, tier: constructTier(item, repairedQuestion) }))
        .filter((entry) => Number.isFinite(entry.tier));
    if (eligible.length === 0) return null;

    const bestTier = Math.min(...eligible.map((entry) => entry.tier));
    return eligible.find((entry) => entry.tier === bestTier)?.item ?? null;
}

/** Collision-safe positive id: at or above the twin base, plus the caller's seed. */
export function twinRepairQuestionId(candidateId: number | undefined, nextIdSeed: number): number {
    return Math.max(candidateId || 0, TWIN_REPAIR_ID_BASE) + nextIdSeed;
}

/**
 * Smallest seed (>= `startSeed`) whose twin id is not already taken by a session
 * question, so a twin never shares an id with a queued repair or pack item.
 */
export function nextTwinRepairIdSeed(sessionQuestions: readonly Monster[], candidate: Monster, startSeed = 1): number {
    const usedIds = new Set(sessionQuestions.map((question) => question.id));
    let seed = Math.max(1, Math.floor(startSeed));
    while (usedIds.has(twinRepairQuestionId(candidate.id, seed))) seed += 1;
    return seed;
}

/**
 * A clean copy of the reviewed sibling, re-labelled as an ordinary practice
 * retrieval. The item content (payload, coaching, contract, construct ids) is
 * preserved exactly as reviewed; only the encounter framing changes. The
 * contract's encounter role becomes `skirmish` (the reviewed practice role), so
 * a twin is never mistaken for a repair, probe, or boss encounter.
 */
export function buildTwinRepairQuestion(candidate: Monster, repairedQuestion: Monster, nextIdSeed: number): Monster {
    return {
        ...candidate,
        id: twinRepairQuestionId(candidate.id, nextIdSeed),
        // Honest evidence: a first-exposure practice item, never a repair, probe, or transfer claim.
        isTwinRepairCheck: true,
        isImmediateRepair: false,
        assessmentRole: 'practice',
        attemptKind: 'practice',
        supportLevel: 1,
        // Local runtime metadata only: which context this check verifies. Never persisted.
        repairedFromContextId: repairedQuestion.contextId,
        learningTask: candidate.learningTask
            ? { ...candidate.learningTask, encounterRole: 'skirmish' as const }
            : candidate.learningTask
    };
}

/**
 * Places the twin `delaySteps` questions after the current one (two other
 * questions appear in between while items remain), or at the end of the queue
 * when the session tail is shorter than the delay.
 */
export function insertTwinRepairIntoQueue(
    questions: readonly Monster[],
    currentIndex: number,
    twin: Monster,
    delaySteps = TWIN_REPAIR_DELAY_STEPS
): Monster[] {
    const insertAt = Math.min(questions.length, Math.max(0, currentIndex + 1 + delaySteps));
    return [...questions.slice(0, insertAt), twin, ...questions.slice(insertAt)];
}

export function countTwinRepairChecks(questions: readonly Monster[]): number {
    return questions.reduce((count, question) => (question.isTwinRepairCheck ? count + 1 : count), 0);
}

/**
 * Every scheduling bound in one predicate, so the store and the invariant
 * suite share the same rule: only right after a successful immediate repair,
 * never inside a learning run (expedition node length stays deterministic),
 * never from a twin, and never past the per-session or session-length caps.
 */
export function isTwinRepairSchedulingAllowed(input: TwinRepairSchedulingInput): boolean {
    const { currentQuestion, questions, hasActiveLearningRun } = input;
    if (hasActiveLearningRun) return false;
    if (!currentQuestion.isImmediateRepair) return false;
    if (currentQuestion.isTwinRepairCheck) return false;
    if (countTwinRepairChecks(questions) >= MAX_TWIN_REPAIRS_PER_SESSION) return false;
    if (questions.length >= MAX_SESSION_LENGTH_FOR_TWIN) return false;
    return true;
}
