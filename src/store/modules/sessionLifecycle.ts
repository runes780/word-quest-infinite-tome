import {
    logSessionRecoveryEvent,
    seedSkillMasteryFromLearningEvents,
    getSkillMasteryMap,
    getSkillReviewRiskMap,
    getRecentMistakeIntensity,
    upsertStudyActionExecution,
    type LearningEventSource,
    type SkillMasteryRecord,
    type logLearningEvent
} from '@/db/db';
import type { StoreApi } from 'zustand';
import type { LearningRunEncounterResult, LearningRunState } from '@/lib/data/learningRunEngine';
import { completeLearningRunEncounter } from '@/lib/data/learningRunEngine';
import { currentPracticePlanStep, type PracticePlanRun } from '@/lib/data/practicePlanRunner';
import {
    applyLearningMetadataForSource,
    applyQuestionDefaults,
    expandBossGateQuestions,
    getSkillKey,
    type SkillStatsMap
} from '@/store/modules/questionFlow';
import {
    clearSavedGameStateSnapshot,
    loadSavedGameStateSnapshot,
    saveGameStateSnapshot,
    type SavedGameState
} from '@/store/modules/sessionRecovery';
import type {
    GameState,
    Item,
    KnowledgeCard,
    Monster,
    PlayerStats,
    RevengeEntry,
    StoreSet,
    UserAnswer
} from '@/store/types';

/**
 * Session lifecycle helpers: building a session (`startGame`), hydrating the
 * mastery context it is resolved against, summarising it at the end
 * (`recordRunCompletion`), restoring a saved one (`resumeGame`), and the
 * debounced autosave subscription. Everything here is pure or takes `set` as a
 * parameter, so nothing in this module reads the store itself.
 */

/** The shape of a saved battle session as the store reads and writes it. */
export type SavedGameSession = SavedGameState<Monster, PlayerStats, Item, KnowledgeCard, LearningEventSource>;

export function loadSavedGameSession(): SavedGameSession | null {
    return loadSavedGameStateSnapshot<Monster, PlayerStats, Item, KnowledgeCard, LearningEventSource>();
}

// ---------------------------------------------------------------------------
// startGame
// ---------------------------------------------------------------------------

/**
 * Builds the session queue: the revenge queue first (tagged `revenge`), then the
 * incoming questions, each normalised and stamped with the session source, and
 * boss gates expanded into their stages.
 */
export function prepareSessionQueue(args: {
    questions: Monster[];
    revengeEntries: RevengeEntry[];
    source: LearningEventSource;
}): Monster[] {
    const { questions, revengeEntries, source } = args;
    const preparedRevenge = revengeEntries.map((entry, idx) =>
        applyLearningMetadataForSource(
            applyQuestionDefaults({ ...entry, id: entry.id || Date.now() + idx, sourceContextSpan: 'revenge' }, idx),
            source
        )
    );
    const preparedIncoming = questions.map((q, idx) =>
        applyLearningMetadataForSource(applyQuestionDefaults(q, preparedRevenge.length + idx), source)
    );
    return expandBossGateQuestions([...preparedRevenge, ...preparedIncoming]);
}

/**
 * The state a fresh session starts from. Returned as a `set` updater because it
 * keeps the learner's cross-session progress (knowledge cards, fragments, mastery
 * maps) and, for learning-run nodes, the revenge queue.
 */
export function buildSessionStartState(args: {
    combined: Monster[];
    context: string;
    source: LearningEventSource;
    practicePlanRun: PracticePlanRun | null;
    includeRevengeQueue: boolean;
}): (state: GameState) => Partial<GameState> {
    const { combined, context, source, practicePlanRun, includeRevengeQueue } = args;
    const firstHp = combined[0]?.hp || 1;
    const activePracticePlanStepId = currentPracticePlanStep(practicePlanRun)?.id || null;

    return (state) => ({
        questions: combined,
        health: 3,
        score: 0,
        currentIndex: 0,
        isGameOver: false,
        isVictory: false,
        playerStats: { level: 1, xp: 0, maxXp: 100, streak: 0, gold: 0 },
        currentMonsterHp: firstHp,
        context,
        inventory: [],
        userAnswers: [],
        pendingRewards: [],
        showRewardScreen: false,
        skillStats: {},
        revengeQueue: includeRevengeQueue ? [] : state.revengeQueue,
        bossShieldProgress: 0,
        clarityEffect: null,
        knowledgeCards: state.knowledgeCards,
        rootFragments: state.rootFragments,
        sessionSource: source,
        questionStartedAt: Date.now(),
        masteryBySkill: state.masteryBySkill,
        reviewRiskBySkill: state.reviewRiskBySkill,
        recentMistakeBySkill: state.recentMistakeBySkill,
        masteryCelebrations: [],
        runObjectiveBonuses: [],
        activePracticePlanRun: practicePlanRun,
        activePracticePlanStepId
    });
}

// ---------------------------------------------------------------------------
// Mastery context (shared by startGame and resumeGame)
// ---------------------------------------------------------------------------

/** Re-stamps a queue once the mastery maps arrive, so support levels reflect real mastery. */
function applyMasteryContextToQuestions(
    questions: Monster[],
    source: LearningEventSource,
    masteryBySkill: Record<string, SkillMasteryRecord>
): Monster[] {
    return questions.map((q) => applyLearningMetadataForSource(q, source, masteryBySkill[getSkillKey(q)]));
}

/**
 * Fire-and-forget: seeds skill mastery from past events, then loads the three
 * per-skill maps and writes them into the store, re-stamping the live queue so
 * support levels reflect real mastery.
 *
 * The chain shape is deliberate: it resolves on the same microtask as the
 * original inline `startGame` / `resumeGame` chains (seed → Promise.all → set),
 * which the store tests observe through their `flush()` helpers. Do not wrap it
 * in an extra promise-returning helper, which would land the `set` one tick later.
 */
export function hydrateSessionMastery(args: { questions: Monster[]; source: LearningEventSource; set: StoreSet }): void {
    const { questions, source, set } = args;
    const allSkillTags = Array.from(new Set(questions.map((q) => getSkillKey(q))));
    seedSkillMasteryFromLearningEvents()
        .then(() => Promise.all([
            getSkillMasteryMap(allSkillTags),
            getSkillReviewRiskMap(allSkillTags),
            getRecentMistakeIntensity(allSkillTags)
        ]))
        .then(([masteryBySkill, reviewRiskBySkill, recentMistakeBySkill]) => {
            set((state) => ({
                masteryBySkill,
                reviewRiskBySkill,
                recentMistakeBySkill,
                questions: applyMasteryContextToQuestions(state.questions, source, masteryBySkill)
            }));
        })
        .catch(console.error);
}

// ---------------------------------------------------------------------------
// recordRunCompletion
// ---------------------------------------------------------------------------

export interface RunMasterySummary {
    totalAnswers: number;
    totalCorrect: number;
    isPerfect: boolean;
    vocabMastered: number;
    grammarMastered: number;
}

/** Session totals for achievements: a skill counts as mastered from 3 attempts at 80%+. */
export function summarizeRunMastery(userAnswers: UserAnswer[], skillStats: SkillStatsMap): RunMasterySummary {
    const totalAnswers = userAnswers.length;
    const totalCorrect = userAnswers.filter((answer) => answer.isCorrect).length;
    const isPerfect = totalAnswers > 0 && totalCorrect === totalAnswers;
    const masteredSkills = Object.entries(skillStats)
        .filter(([, value]) => value.total >= 3 && value.correct / value.total >= 0.8)
        .map(([key]) => key);
    return {
        totalAnswers,
        totalCorrect,
        isPerfect,
        vocabMastered: masteredSkills.filter((skill) => skill.startsWith('vocab')).length,
        grammarMastered: masteredSkills.filter((skill) => skill.startsWith('grammar')).length
    };
}

/** Evidence counts for one encounter, reported through the learning-run summary. */
export function buildEncounterSummary(runAnswers: UserAnswer[]): Omit<LearningRunEncounterResult, 'nodeId'> {
    return {
        correct: runAnswers.filter((answer) => answer.isCorrect).length,
        total: runAnswers.length,
        hintUses: runAnswers.filter((answer) => answer.hintUsed).length,
        supportedAttempts: runAnswers.filter((answer) => answer.evidenceStrength === 'supported').length,
        independentAttempts: runAnswers.filter((answer) => answer.evidenceStrength === 'independent').length,
        delayedAttempts: runAnswers.filter((answer) => answer.evidenceStrength === 'delayed-independent').length,
        transferAttempts: runAnswers.filter((answer) => answer.evidenceStrength === 'transfer-independent').length,
        repairAttempts: runAnswers.filter((answer) =>
            answer.isImmediateRepair || answer.assessmentRole === 'immediate-repair'
        ).length,
        highConfidenceErrors: runAnswers.filter((answer) =>
            !answer.isCorrect && answer.selfConfidence === 'high'
        ).length
    };
}

/**
 * Closes the selected encounter with only that node's evidence. Returns the
 * completed run, or null when there is nothing to close (no encounter phase, no
 * selected node, or no answers for the node).
 */
export function completeActiveEncounter(
    state: Pick<GameState, 'activeLearningRun' | 'userAnswers'>,
    now: number
): LearningRunState | null {
    const run = state.activeLearningRun;
    if (run?.phase !== 'encounter' || !run.selectedNodeId) return null;
    const runAnswers = state.userAnswers.filter((answer) =>
        answer.learningRunId === run.runId &&
        answer.learningRunNodeId === run.selectedNodeId
    );
    if (runAnswers.length === 0) return null;
    return completeLearningRunEncounter(run, buildEncounterSummary(runAnswers), now);
}

/** Guardian-launched sessions mark their source study action completed once the run ends. */
export function buildStudyActionCompletion(
    questions: Monster[]
): Parameters<typeof upsertStudyActionExecution>[0] | null {
    const sourceActionQuestion = questions.find((question) => question.sourceActionId);
    if (!sourceActionQuestion?.sourceActionId) return null;
    return {
        actionId: sourceActionQuestion.sourceActionId,
        status: 'completed',
        priority: sourceActionQuestion.sourceActionPriority || 'important',
        estimatedMinutes: sourceActionQuestion.sourceActionEstimatedMinutes || Math.max(6, Math.round(questions.length * 1.5))
    };
}

/** The `session_complete` event, tagged with the learning-run node it closes when one is active. */
export function buildSessionCompleteEvent(
    state: Pick<GameState, 'activeLearningRun' | 'sessionSource'>
): Parameters<typeof logLearningEvent>[0] {
    return {
        eventType: 'session_complete',
        ...(state.activeLearningRun?.runId
            ? {
                learningRunId: state.activeLearningRun.runId,
                learningRunNodeId: state.activeLearningRun.selectedNodeId || undefined,
                learningRunEncounterType: state.activeLearningRun.stages
                    .flatMap((stage) => stage.nodes)
                    .find((node) => node.id === state.activeLearningRun?.selectedNodeId)
                    ?.encounterType,
                learningRunStrategyId: state.activeLearningRun.selectedStrategyId || undefined
            }
            : {}),
        source: state.sessionSource
    };
}

// ---------------------------------------------------------------------------
// resumeGame
// ---------------------------------------------------------------------------

/** Re-normalises a saved queue against the session it was saved under. */
export function restoreSavedSessionQuestions(saved: SavedGameSession): Monster[] {
    return saved.questions.map((q, idx) =>
        applyLearningMetadataForSource(applyQuestionDefaults(q, idx), saved.sessionSource)
    );
}

/** The state a resumed session continues from. Mastery maps start empty and are hydrated afterwards. */
export function buildRestoredSessionState(
    saved: SavedGameSession,
    restoredQuestions: Monster[]
): Partial<GameState> {
    return {
        health: saved.health,
        maxHealth: saved.maxHealth,
        score: saved.score,
        questions: restoredQuestions,
        currentIndex: saved.currentIndex,
        isGameOver: false,
        isVictory: false,
        playerStats: saved.playerStats,
        currentMonsterHp: saved.currentMonsterHp,
        context: saved.context,
        inventory: saved.inventory,
        skillStats: saved.skillStats,
        bossShieldProgress: saved.bossShieldProgress,
        knowledgeCards: saved.knowledgeCards,
        rootFragments: saved.rootFragments,
        userAnswers: [],
        pendingRewards: [],
        showRewardScreen: false,
        clarityEffect: null,
        sessionSource: saved.sessionSource,
        questionStartedAt: saved.questionStartedAt,
        masteryBySkill: {},
        reviewRiskBySkill: {},
        recentMistakeBySkill: {},
        masteryCelebrations: [],
        runObjectiveBonuses: []
    };
}

/**
 * The `resumeGame` action: restores a saved session into the store, rehydrates its
 * mastery context, and logs the recovery outcome. Returns false when there is no
 * usable save.
 */
export function restoreSavedSession(deps: { set: StoreSet }): boolean {
    const saved = loadSavedGameSession();
    const savedAgeMs = saved ? Math.max(0, Date.now() - saved.savedAt) : undefined;
    void logSessionRecoveryEvent('attempt', {
        hasSave: Boolean(saved),
        savedAgeMs
    });
    if (!saved || saved.questions.length === 0) {
        void logSessionRecoveryEvent('failure', {
            hasSave: false,
            reason: 'missing_save',
            savedAgeMs
        });
        return false;
    }
    const restoredQuestions = restoreSavedSessionQuestions(saved);

    deps.set(buildRestoredSessionState(saved, restoredQuestions));
    hydrateSessionMastery({ questions: restoredQuestions, source: saved.sessionSource, set: deps.set });

    void logSessionRecoveryEvent('success', {
        hasSave: true,
        savedAgeMs
    });
    console.log('[Recovery] Game resumed from saved state');
    return true;
}
// ---------------------------------------------------------------------------
// Autosave
// ---------------------------------------------------------------------------

/** Only an active game whose meaningful progress changed is worth a save. */
export function shouldAutosaveGameState(state: GameState, prevState: GameState): boolean {
    return state.questions.length > 0 &&
        !state.isGameOver &&
        !state.isVictory &&
        (state.currentIndex !== prevState.currentIndex ||
            state.health !== prevState.health ||
            state.score !== prevState.score ||
            state.inventory !== prevState.inventory);
}

/** The transition into a finished game, which must drop the saved snapshot. */
export function hasGameJustEnded(state: GameState, prevState: GameState): boolean {
    return (state.isGameOver || state.isVictory) && !prevState.isGameOver && !prevState.isVictory;
}

export const GAME_STATE_AUTOSAVE_DEBOUNCE_MS = 1000;

/**
 * Saves the game after every action that changes important state, debounced so a
 * burst of updates costs one write, and clears the snapshot when the game ends.
 */
export function subscribeGameStateAutosave(store: Pick<StoreApi<GameState>, 'subscribe'>): () => void {
    let saveTimeout: ReturnType<typeof setTimeout> | null = null;

    const unsubscribe = store.subscribe((state, prevState) => {
        if (shouldAutosaveGameState(state, prevState)) {
            // Debounce saves to avoid too frequent writes
            if (saveTimeout) clearTimeout(saveTimeout);
            saveTimeout = setTimeout(() => {
                saveGameStateSnapshot({
                    health: state.health,
                    maxHealth: state.maxHealth,
                    score: state.score,
                    questions: state.questions,
                    currentIndex: state.currentIndex,
                    playerStats: state.playerStats,
                    currentMonsterHp: state.currentMonsterHp,
                    context: state.context,
                    inventory: state.inventory,
                    skillStats: state.skillStats,
                    bossShieldProgress: state.bossShieldProgress,
                    knowledgeCards: state.knowledgeCards,
                    rootFragments: state.rootFragments,
                    sessionSource: state.sessionSource,
                    questionStartedAt: state.questionStartedAt
                });
            }, GAME_STATE_AUTOSAVE_DEBOUNCE_MS);
        }

        // Clear saved game when game ends
        if (hasGameJustEnded(state, prevState)) {
            clearSavedGameStateSnapshot();
        }
    });

    return () => {
        unsubscribe();
        if (saveTimeout) clearTimeout(saveTimeout);
    };
}
