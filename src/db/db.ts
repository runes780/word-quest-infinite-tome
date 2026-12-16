/**
 * Persistence barrel for Word Quest (`@/db/db`).
 *
 * The former 2,600-line monolith was split into focused modules. This file
 * re-exports the complete public surface (113 symbols) so every existing import,
 * test and `jest.mock('@/db/db', ...)` factory keeps working unchanged.
 *
 * Dependency direction is strictly top-down (no cycles):
 *   ./schema                            – entity/snapshot types, Dexie versions & upgrade hooks, `db`
 *   ./repositories/sharedRepoHelpers     – pure time-window / metric-row math (no DB access)
 *   ./repositories/profileAndTasksRepo   – profile, weekly tasks, study actions, engagement
 *   ./repositories/telemetryRepo         – guardian events, AI request metrics, session recovery
 *   ./repositories/masteryAndEventsRepo  – learning events, skill/objective mastery (→ profileAndTasksRepo)
 *   ./repositories/fsrsAndCacheRepo      – FSRS cards + AI question cache
 *
 * Schema or migration changes belong in `./schema`; behaviour changes belong in
 * the relevant repository with focused tests next to the domain logic.
 *
 * Anonymous seats (Classroom Ecosystem V4 / R04) add no table and no schema version: `db` is a
 * transparent proxy for the active seat's database, and `getActiveSeatId`, `switchActiveSeat` and
 * `resetActiveSeatData` (all from `./schema`) switch or clear exactly one seat. Learner-scoped
 * localStorage readers import `getActiveSeatId` straight from the pure registry
 * (`@/lib/offline/seatProfiles`), so a hand-written `jest.mock('@/db/db', ...)` factory keeps
 * working without knowing about seats.
 */
export * from './schema';
export { dateKeyFromTimestamp } from './repositories/sharedRepoHelpers';

export {
    getPlayerProfile, updatePlayerProfile, getWeeklyWindow, eventMatchesTaskMetric,
    buildWeeklyLearningTasksFromEvents, syncWeeklyLearningTasks, getWeeklyLearningTasks,
    computeEngagementSnapshotFromEvents, getEngagementSnapshot, upsertStudyActionExecution,
    getStudyActionExecutions, computeStudyActionExecutionSummaryFromRows,
    computeStudyActionExecutionGoalFromRows, getStudyActionExecutionSummary,
    getStudyActionExecutionGoalSnapshot, xpForNextLevel, xpProgressInLevel
} from './repositories/profileAndTasksRepo';
export type { PlayerProfileUpdates } from './repositories/profileAndTasksRepo';

export {
    computeGuardianAcceptanceSnapshotFromEvents, getGuardianAcceptanceSnapshot,
    logGuardianDashboardEvent, logAIRequestMetric, computeAIRequestMonitorSnapshotFromRows,
    getAIRequestMonitorSnapshot, logSessionRecoveryEvent, computeSessionRecoverySnapshotFromEvents,
    getSessionRecoverySnapshot
} from './repositories/telemetryRepo';

export {
    logLearningEvent, computeMasteryUpdate, computeObjectiveMasteryUpdate, updateObjectiveMastery,
    updateSkillMastery, getSkillMasteryMap, seedSkillMasteryFromLearningEvents, getSkillReviewRiskMap,
    getRecentMistakeIntensity, getMasteryAggregateSnapshot, computeObjectiveMasteryAggregateFromRows,
    getObjectiveMasteryAggregateSnapshot
} from './repositories/masteryAndEventsRepo';

export {
    hashQuestion, reviewCard, getDueCards, getDueCardsWithPriority, getSRSStats, deleteCard,
    getCardByQuestionText, calculateRetrievability, getMemoryStatus, cacheQuestions, getCachedQuestions,
    markQuestionsAsUsed, getCachedQuestionsCount, hashContext, QUESTION_CACHE_TTL_MS,
    QUESTION_CACHE_MAX_TOTAL, QUESTION_CACHE_MAX_PER_CONTEXT
} from './repositories/fsrsAndCacheRepo';
