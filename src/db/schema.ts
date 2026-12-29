import Dexie, { Table } from 'dexie';
import type { Verb } from '@/store/gameStore';
import type {
    LearningObjectiveDomain,
    LearningObjectiveId,
    ObjectiveClassificationStatus
} from '@/lib/data/learningObjectives';
import type {
    AssessmentRole,
    ContentReviewerStatus,
    EvidenceStrength,
    RetentionProbeStage,
    TransferDistance
} from '@/lib/data/learningEvidenceContract';
import type { LearningRunEncounterType, LearningRunStrategyId } from '@/lib/data/learningRunEngine';
import type { LearningTaskContract } from '@/lib/data/learningTaskContract';
import type { LinguisticStrategyId } from '@/lib/data/linguisticStrategies';
import {
    clearLearnerStorageForSeat,
    getActiveSeatId,
    getSeatDatabaseName,
    getSeatProfile,
    isValidSeatId,
    setActiveSeatId,
    writeStoredSeatId,
    type LocalSeatId,
    type LocalSeatProfile
} from '@/lib/offline/seatProfiles';

/**
 * Word Quest persistence layer: data contract and Dexie schema.
 *
 * This module is the root of the `src/db` dependency graph. It imports nothing
 * from sibling repository modules (only `import type` aliases), so every
 * repository can depend on it without cycles.
 *
 * - Persisted record types (history, mistakes, question cache, FSRS cards,
 *   player profile, learning events/tasks, study actions, telemetry, mastery,
 *   practice-plan runs, content reviews).
 * - Derived, non-persisted snapshot/aggregate shapes that repositories return
 *   (engagement, guardian acceptance, AI monitor, session recovery, mastery).
 * - `WordQuestDB`: every `version(n).stores(...)` declaration and upgrade hook.
 *   Schema strings and upgrade callbacks MUST stay byte-for-byte identical unless
 *   a deliberate, tested migration is being added.
 * - Seat-aware switching (Classroom Ecosystem V4 / R04): `db` is a transparent proxy for the
 *   IndexedDB database of the active anonymous seat, `switchActiveSeat()` hands the desk to another
 *   seat, and `resetActiveSeatData()` clears only the active seat's records. Seats add no schema
 *   version and no table: each seat simply owns its own `WordQuestDB__<seatId>` database, while the
 *   default seat keeps the legacy `WordQuestDB` name. The registry itself (`@/lib/offline/seatProfiles`)
 *   is a pure leaf module, so importing it here keeps this file free of repository dependencies.
 */

export interface SkillStatSlice {
    correct: number;
    total: number;
}

export interface HistoryRecord {
    id?: number;
    timestamp: number;
    score: number;
    totalQuestions: number;
    levelTitle: string;
    totalCorrect?: number;
    accuracy?: number;
    skillStats?: Record<string, SkillStatSlice>;
}

export type StoredQuestionType = 'vocab' | 'grammar' | 'reading' | undefined;

export interface StoredRevengeQuestion {
    question: string;
    options: string[];
    correct_index: number;
    type?: StoredQuestionType;
    explanation?: string;
}

export interface MistakeRecord {
    id?: number;
    questionId: number;
    questionText: string;
    wrongAnswer: string;
    correctAnswer: string;
    explanation: string;
    options?: string[];
    correctIndex?: number;
    type?: StoredQuestionType;
    skillTag?: string;
    timestamp: number;
    mentorAnalysis?: string;
    mentorCauseTag?: string;
    mentorNextAction?: string;
    revengeQuestion?: StoredRevengeQuestion;
}

// Cached question from AI generation
export interface CachedQuestion {
    id?: number;
    question: string;
    options: string[];
    correct_index: number;
    type: StoredQuestionType;
    explanation: string;
    hint?: string;
    skillTag?: string;
    learningObjectiveId?: string;
    objectiveCatalogVersion?: number;
    objectiveClassificationStatus?: ObjectiveClassificationStatus;
    evidenceContractVersion?: number;
    itemFamilyId?: string;
    contextId?: string;
    equivalenceGroup?: string;
    assessmentRole?: AssessmentRole;
    transferDistance?: TransferDistance;
    reviewerStatus?: ContentReviewerStatus;
    probeStage?: RetentionProbeStage;
    probeScheduledFor?: number;
    sourceContextSpan?: string;
    questionMode?: 'choice' | 'typing' | 'fill-blank';
    correctAnswer?: string;
    verb?: Verb;
    contextHash: string; // Hash of the source context
    timestamp: number;
    used: boolean;  // Whether this question has been used in a game
}

// FSRS Spaced Repetition Card
export interface FSRSCard {
    id?: number;
    // Question identifier (hash of question text)
    questionHash: string;
    // Question data for review
    question: string;
    options: string[];
    correct_index: number;
    type: StoredQuestionType;
    explanation?: string;
    hint?: string;
    skillTag?: string;
    learningObjectiveId?: string;
    objectiveCatalogVersion?: number;
    objectiveClassificationStatus?: ObjectiveClassificationStatus;
    evidenceContractVersion?: number;
    itemFamilyId?: string;
    contextId?: string;
    equivalenceGroup?: string;
    assessmentRole?: AssessmentRole;
    transferDistance?: TransferDistance;
    reviewerStatus?: ContentReviewerStatus;
    probeStage?: RetentionProbeStage;
    probeScheduledFor?: number;
    sourceContextSpan?: string;
    questionMode?: 'choice' | 'typing' | 'fill-blank';
    correctAnswer?: string;
    // Optional, non-indexed task-contract snapshot for evidence interpretation.
    learningTask?: LearningTaskContract;
    // FSRS scheduling fields
    due: number;           // Next review timestamp
    stability: number;     // Memory stability
    difficulty: number;    // Card difficulty (0-1)
    elapsed_days: number;  // Days since last review
    scheduled_days: number;// Scheduled interval
    reps: number;          // Number of reviews
    lapses: number;        // Number of lapses
    state: number;         // 0=New, 1=Learning, 2=Review, 3=Relearning
    last_review?: number;  // Last review timestamp
}

// Global Player Profile - Persistent across all sessions
export interface GlobalPlayerProfile {
    id?: number;

    // Core progression (never resets)
    totalXp: number;
    globalLevel: number;
    totalGold: number;

    // Daily streak system
    dailyStreak: number;
    lastActiveDate: string;  // YYYY-MM-DD
    dailyXpGoal: number;
    dailyXpEarned: number;

    // Lifetime stats
    wordsLearned: number;
    lessonsCompleted: number;
    totalStudyMinutes: number;
    perfectLessons: number;

    // Skill mastery (0-100)
    vocabMastery: number;
    grammarMastery: number;
    readingMastery: number;

    // Inventory persisted
    ownedRelics: string[];  // Relic IDs owned permanently

    createdAt: number;
    updatedAt: number;
}

export type LearningEventSource = 'battle' | 'srs' | 'daily';
export type LearningEventMode = 'choice' | 'typing' | 'fill-blank';
export type LearningEventResult = 'correct' | 'wrong';
export type LearningEventAttemptKind = 'diagnostic' | 'practice' | 'review' | 'transfer';
export type LearningEventSupportLevel = 0 | 1 | 2 | 3;
export type LearningEventSelfConfidence = 'low' | 'medium' | 'high';
export type LearningEventProgressRewardKind =
    | 'supported-practice'
    | 'independent-success'
    | 'repair-success'
    | 'delayed-recall'
    | 'transfer-success';
export type LearningEventRewardProtectionReason = 'duplicate-evidence' | 'kind-cap' | 'session-cap';
export type LearningEventScaffoldTransition = 'hold' | 'increase' | 'fade' | 'transfer' | 'repair';
export type LearningEventScaffoldReason =
    | 'collect-more-evidence'
    | 'hint-dependence'
    | 'answer-repair'
    | 'transfer-repair'
    | 'repair-confirmation'
    | 'stable-success'
    | 'transfer-ready'
    | 'transfer-confirmed';

export interface LearningEvent {
    id?: number;
    eventType: 'answer' | 'hint' | 'session_complete';
    questionId?: number;
    questionHash?: string;
    skillTag?: string;
    learningObjectiveId?: string;
    objectiveConfidence?: number;
    objectiveCatalogVersion?: number;
    objectiveClassificationStatus?: ObjectiveClassificationStatus;
    evidenceContractVersion?: number;
    itemFamilyId?: string;
    contextId?: string;
    equivalenceGroup?: string;
    assessmentRole?: AssessmentRole;
    transferDistance?: TransferDistance;
    reviewerStatus?: ContentReviewerStatus;
    evidenceStrength?: EvidenceStrength;
    /** What the learner was actually asked to do for this answer. */
    learningTask?: LearningTaskContract;
    probeStage?: RetentionProbeStage;
    probeScheduledFor?: number;
    sourceContextSpan?: string;
    attemptKind?: LearningEventAttemptKind;
    supportLevel?: LearningEventSupportLevel;
    causeTag?: string;
    mode?: LearningEventMode;
    result?: LearningEventResult;
    hintUsed?: boolean;
    latencyMs?: number;
    selfConfidence?: LearningEventSelfConfidence;
    progressRewardKind?: LearningEventProgressRewardKind;
    rewardXp?: number;
    rewardGold?: number;
    rewardCounted?: boolean;
    rewardProtectionReason?: LearningEventRewardProtectionReason;
    scaffoldTransition?: LearningEventScaffoldTransition;
    scaffoldReason?: LearningEventScaffoldReason;
    nextSupportLevel?: LearningEventSupportLevel;
    nextAttemptKind?: LearningEventAttemptKind;
    learningRunId?: string;
    learningRunNodeId?: string;
    learningRunEncounterType?: LearningRunEncounterType;
    learningRunStrategyId?: LearningRunStrategyId;
    /**
     * Pedagogy V2 / P06: which in-question Strategy Pouch tool the learner opened before
     * this answer. Optional, local-only, non-indexed; a strategy always implies `hintUsed`
     * and therefore `supported` evidence. Never part of classroom receipts or report exports.
     */
    strategyUsed?: LinguisticStrategyId;
    /**
     * Pedagogy V2 / P04–P06: true when this answer was given on a delayed Twin Verification
     * Check (the in-session sibling scheduled after a successful repair). Optional, local-only,
     * non-indexed; lets the guardian dashboard compute Twin-Repair Transfer from real events.
     */
    isTwinRepairCheck?: boolean;
    source: LearningEventSource;
    timestamp: number;
}

export interface LearningEvidence {
    eventType: LearningEvent['eventType'];
    objectiveId?: string;
    skillTag?: string;
    sourceSpan?: string;
    confidence?: number;
    objectiveCatalogVersion?: number;
    objectiveClassificationStatus?: ObjectiveClassificationStatus;
    evidenceContractVersion?: number;
    itemFamilyId?: string;
    contextId?: string;
    equivalenceGroup?: string;
    assessmentRole?: AssessmentRole;
    transferDistance?: TransferDistance;
    reviewerStatus?: ContentReviewerStatus;
    evidenceStrength?: EvidenceStrength;
    probeStage?: RetentionProbeStage;
    probeScheduledFor?: number;
    mode?: LearningEventMode;
    supportLevel?: LearningEventSupportLevel;
    attemptKind?: LearningEventAttemptKind;
    result?: LearningEventResult;
    hintUsed?: boolean;
    latencyMs?: number;
    selfConfidence?: LearningEventSelfConfidence;
    progressRewardKind?: LearningEventProgressRewardKind;
    rewardXp?: number;
    rewardGold?: number;
    rewardCounted?: boolean;
    rewardProtectionReason?: LearningEventRewardProtectionReason;
    scaffoldTransition?: LearningEventScaffoldTransition;
    scaffoldReason?: LearningEventScaffoldReason;
    nextSupportLevel?: LearningEventSupportLevel;
    nextAttemptKind?: LearningEventAttemptKind;
}

export type LearningTaskMetric = 'daily_sessions' | 'srs_answers' | 'battle_correct';
export type LearningTaskStatus = 'active' | 'completed' | 'expired';

export interface LearningTaskEvidence {
    timestamp: number;
    source: LearningEventSource;
    eventType: LearningEvent['eventType'];
    questionHash?: string;
    skillTag?: string;
    learningObjectiveId?: string;
    attemptKind?: LearningEventAttemptKind;
    supportLevel?: LearningEventSupportLevel;
    causeTag?: string;
    result?: LearningEventResult;
}

export interface LearningTask {
    id?: number;
    taskId: string;
    metric: LearningTaskMetric;
    title: string;
    description: string;
    goal: number;
    progress: number;
    status: LearningTaskStatus;
    periodStart: number;
    periodEnd: number;
    rewardXp: number;
    rewardGold: number;
    evidence: LearningTaskEvidence[];
    completedAt?: number;
    rewardGrantedAt?: number;
    updatedAt: number;
}

export type EngagementMetricStatus = 'met' | 'not_met' | 'insufficient';

export interface EngagementMetricRow {
    currentRate: number;
    previousRate: number;
    absoluteDelta: number;
    relativeDelta: number;
    numerator: number;
    denominator: number;
    previousNumerator: number;
    previousDenominator: number;
    target: number;
    targetType: 'absolute_rate' | 'absolute_lift' | 'relative_lift';
    status: EngagementMetricStatus;
}

export interface EngagementSnapshot {
    windowDays: number;
    generatedAt: number;
    dailyChallengeParticipation: EngagementMetricRow;
    weeklyTaskCompletion: EngagementMetricRow;
    nextDayRetention: EngagementMetricRow;
}

export type GuardianDashboardEventType = 'panel_open' | 'action_marked' | 'report_export' | 'session_launch';

export interface GuardianDashboardEvent {
    id?: number;
    eventType: GuardianDashboardEventType;
    dateKey: string; // YYYY-MM-DD
    timestamp: number;
}

export type AIRequestOutcome = 'success' | 'error' | 'timeout';

export interface AIRequestMetric {
    id?: number;
    provider: 'openrouter' | 'deepseek' | 'openai';
    model: string;
    isFreeModel: boolean;
    outcome: AIRequestOutcome;
    attempts: number;
    retryCount: number;
    rateLimitHits: number;
    latencyMs: number;
    statusCode?: number;
    errorMessage?: string;
    timestamp: number;
}

export type SessionRecoveryEventType = 'attempt' | 'success' | 'failure';

export interface SessionRecoveryEvent {
    id?: number;
    eventType: SessionRecoveryEventType;
    hasSave: boolean;
    savedAgeMs?: number;
    reason?: string;
    timestamp: number;
}

export type StudyActionPriority = 'urgent' | 'important' | 'optional';
export type StudyActionStatus = 'pending' | 'completed' | 'skipped';

export interface StudyActionExecution {
    id?: number;
    actionId: string;
    dateKey: string; // YYYY-MM-DD
    status: StudyActionStatus;
    priority: StudyActionPriority;
    estimatedMinutes: number;
    source: 'guardian_dashboard';
    completedAt?: number;
    updatedAt: number;
}

export interface StudyActionExecutionSummary {
    windowDays: number;
    completed: number;
    skipped: number;
    pending: number;
    totalTracked: number;
    executionRate: number;
}

export interface StudyActionExecutionGoalSnapshot {
    windowDays: number;
    generatedAt: number;
    executionRate: EngagementMetricRow;
}

export interface GuardianAcceptanceSnapshot {
    windowDays: number;
    generatedAt: number;
    weeklyActiveRate: EngagementMetricRow;
}

export interface AIRequestMonitorSnapshot {
    windowDays: number;
    generatedAt: number;
    totalRequests: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    successRate: EngagementMetricRow;
    nonRateLimitedRate: EngagementMetricRow;
    retryPressureRate: number;
    status: 'healthy' | 'warning' | 'critical' | 'insufficient';
}

export interface SessionRecoverySnapshot {
    windowDays: number;
    generatedAt: number;
    attempts: number;
    successRate: EngagementMetricRow;
    status: 'healthy' | 'warning' | 'critical' | 'insufficient';
}

export type MasteryState = 'new' | 'learning' | 'consolidated' | 'mastered';

export interface SkillMasteryRecord {
    id?: number;
    skillTag: string;
    score: number; // 0-100
    state: MasteryState;
    attempts: number;
    correct: number;
    lastReviewedAt: number;
    updatedAt: number;
}

export type ObjectiveAttemptsByMode = Record<LearningEventMode, number>;

export interface ObjectiveMasteryRecord {
    id?: number;
    objectiveId: LearningObjectiveId;
    score: number;
    state: MasteryState;
    attempts: number;
    correct: number;
    qualifiedAttempts?: number;
    qualifiedCorrect?: number;
    independentAttempts?: number;
    attemptsByMode: ObjectiveAttemptsByMode;
    transferAttempts: number;
    transferCorrect: number;
    delayedProbeAttempts?: number;
    delayedProbeCorrect?: number;
    hintCount: number;
    hintRate: number;
    lastReviewedAt: number;
    nextReviewAt: number;
    confidence: number;
    updatedAt: number;
    evidenceModelVersion?: number;
}

export interface MasteryAggregateSkillRow {
    skillTag: string;
    attempts: number;
    correct: number;
    smoothedAccuracy: number;
    currentState: MasteryState;
    currentScore: number;
}

export interface MasteryAggregateSnapshot {
    windowDays: number;
    totalAttempts: number;
    totalCorrect: number;
    bySkill: MasteryAggregateSkillRow[];
    stateCounts: Record<MasteryState, number>;
}

export interface ObjectiveMasteryAggregateObjectiveRow {
    objectiveId: LearningObjectiveId;
    title: string;
    domain: LearningObjectiveDomain;
    score: number;
    state: MasteryState;
    attempts: number;
    correct: number;
    qualifiedAttempts: number;
    independentAttempts: number;
    confidence: number;
    transferAttempts: number;
    delayedProbeAttempts: number;
    evidenceStatus: 'insufficient' | 'developing' | 'retained';
    nextReviewAt: number;
}

export interface ObjectiveMasteryAggregateDomainRow {
    domain: LearningObjectiveDomain;
    averageScore: number;
    objectiveCount: number;
    masteredCount: number;
    learningCount: number;
}

export interface ObjectiveMasteryAggregateSnapshot {
    windowDays: number;
    generatedAt: number;
    averageScore: number;
    byObjective: ObjectiveMasteryAggregateObjectiveRow[];
    byDomain: ObjectiveMasteryAggregateDomainRow[];
    stateCounts: Record<MasteryState, number>;
}

export type PracticePlanRunStatus = 'active' | 'completed' | 'skipped';

export interface PracticePlanRunRecord {
    id?: number;
    planId: string;
    dateKey: string;
    title: string;
    status: PracticePlanRunStatus;
    steps: unknown[];
    completedStepIds: string[];
    evidenceBefore: unknown[];
    evidenceAfter: unknown[];
    startedAt: number;
    completedAt?: number;
    updatedAt: number;
}

export interface ContentReviewRecord {
    id?: number;
    contentKey: string;
    cachedQuestionId?: number;
    questionText: string;
    sourceType: 'ai' | 'controlled' | 'fallback';
    status: ContentReviewerStatus;
    objectiveId?: string;
    itemFamilyId?: string;
    equivalenceGroup?: string;
    notes?: string;
    createdAt: number;
    updatedAt: number;
}

export const CURRENT_DB_SCHEMA_VERSION = 16;

export class WordQuestDB extends Dexie {
    history!: Table<HistoryRecord>;
    mistakes!: Table<MistakeRecord>;
    questionCache!: Table<CachedQuestion>;
    fsrsCards!: Table<FSRSCard>;
    playerProfile!: Table<GlobalPlayerProfile>;
    learningEvents!: Table<LearningEvent>;
    learningTasks!: Table<LearningTask>;
    studyActionExecutions!: Table<StudyActionExecution>;
    guardianDashboardEvents!: Table<GuardianDashboardEvent>;
    aiRequestMetrics!: Table<AIRequestMetric>;
    sessionRecoveryEvents!: Table<SessionRecoveryEvent>;
    skillMastery!: Table<SkillMasteryRecord>;
    objectiveMastery!: Table<ObjectiveMasteryRecord>;
    practicePlanRuns!: Table<PracticePlanRunRecord>;
    contentReviews!: Table<ContentReviewRecord>;

    /** `dbName` defaults to the legacy `WordQuestDB`; each extra anonymous seat passes its own name. */
    constructor(dbName: string = 'WordQuestDB') {
        super(dbName);
        this.version(1).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId'
        });
        this.version(2).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag'
        });
        this.version(3).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used'
        });
        this.version(4).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state'
        });
        this.version(5).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id'
        });
        this.version(6).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag'
        });
        this.version(7).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag',
            skillMastery: '++id, skillTag, state, score, updatedAt'
        });
        this.version(8).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag',
            learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
            skillMastery: '++id, skillTag, state, score, updatedAt'
        });
        this.version(9).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag',
            learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
            studyActionExecutions: '++id, actionId, dateKey, status, updatedAt, [actionId+dateKey]',
            skillMastery: '++id, skillTag, state, score, updatedAt'
        });
        this.version(10).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag',
            learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
            studyActionExecutions: '++id, actionId, dateKey, status, updatedAt, [actionId+dateKey]',
            guardianDashboardEvents: '++id, timestamp, eventType, dateKey',
            skillMastery: '++id, skillTag, state, score, updatedAt'
        });
        this.version(11).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag',
            learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
            studyActionExecutions: '++id, actionId, dateKey, status, updatedAt, [actionId+dateKey]',
            guardianDashboardEvents: '++id, timestamp, eventType, dateKey',
            aiRequestMetrics: '++id, timestamp, provider, model, outcome, isFreeModel',
            skillMastery: '++id, skillTag, state, score, updatedAt'
        });
        this.version(12).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag',
            learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
            studyActionExecutions: '++id, actionId, dateKey, status, updatedAt, [actionId+dateKey]',
            guardianDashboardEvents: '++id, timestamp, eventType, dateKey',
            aiRequestMetrics: '++id, timestamp, provider, model, outcome, isFreeModel',
            sessionRecoveryEvents: '++id, timestamp, eventType, hasSave',
            skillMastery: '++id, skillTag, state, score, updatedAt'
        });
        this.version(13).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag, learningObjectiveId, causeTag',
            learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
            studyActionExecutions: '++id, actionId, dateKey, status, updatedAt, [actionId+dateKey]',
            guardianDashboardEvents: '++id, timestamp, eventType, dateKey',
            aiRequestMetrics: '++id, timestamp, provider, model, outcome, isFreeModel',
            sessionRecoveryEvents: '++id, timestamp, eventType, hasSave',
            skillMastery: '++id, skillTag, state, score, updatedAt'
        });
        this.version(14).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag, learningObjectiveId, causeTag',
            learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
            studyActionExecutions: '++id, actionId, dateKey, status, updatedAt, [actionId+dateKey]',
            guardianDashboardEvents: '++id, timestamp, eventType, dateKey',
            aiRequestMetrics: '++id, timestamp, provider, model, outcome, isFreeModel',
            sessionRecoveryEvents: '++id, timestamp, eventType, hasSave',
            skillMastery: '++id, skillTag, state, score, updatedAt',
            objectiveMastery: '++id, objectiveId, state, score, updatedAt, nextReviewAt',
            practicePlanRuns: '++id, planId, dateKey, status, updatedAt, [planId+dateKey]'
        });
        this.version(15).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag, learningObjectiveId, causeTag',
            learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
            studyActionExecutions: '++id, actionId, dateKey, status, updatedAt, [actionId+dateKey]',
            guardianDashboardEvents: '++id, timestamp, eventType, dateKey',
            aiRequestMetrics: '++id, timestamp, provider, model, outcome, isFreeModel',
            sessionRecoveryEvents: '++id, timestamp, eventType, hasSave',
            skillMastery: '++id, skillTag, state, score, updatedAt',
            objectiveMastery: '++id, objectiveId, state, score, updatedAt, nextReviewAt',
            practicePlanRuns: '++id, planId, dateKey, status, updatedAt, [planId+dateKey]',
            contentReviews: '++id, &contentKey, status, sourceType, updatedAt'
        }).upgrade(async (transaction) => {
            await transaction.table('objectiveMastery').toCollection().modify((record: ObjectiveMasteryRecord) => {
                record.qualifiedAttempts ??= 0;
                record.qualifiedCorrect ??= 0;
                record.independentAttempts ??= 0;
                record.delayedProbeAttempts ??= 0;
                record.delayedProbeCorrect ??= 0;
                record.evidenceModelVersion = 1;
                if (record.state === 'mastered') record.state = 'consolidated';
            });
        });
        // v16 persists the optional, non-indexed learning-task contract on
        // answer events and FSRS cards. No data rewrite or index change is
        // required; legacy records remain valid without the field.
        this.version(CURRENT_DB_SCHEMA_VERSION).stores({
            history: '++id, timestamp, score',
            mistakes: '++id, timestamp, questionId, skillTag',
            questionCache: '++id, contextHash, timestamp, used',
            fsrsCards: '++id, questionHash, due, state',
            playerProfile: '++id',
            learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag, learningObjectiveId, causeTag',
            learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
            studyActionExecutions: '++id, actionId, dateKey, status, updatedAt, [actionId+dateKey]',
            guardianDashboardEvents: '++id, timestamp, eventType, dateKey',
            aiRequestMetrics: '++id, timestamp, provider, model, outcome, isFreeModel',
            sessionRecoveryEvents: '++id, timestamp, eventType, hasSave',
            skillMastery: '++id, skillTag, state, score, updatedAt',
            objectiveMastery: '++id, objectiveId, state, score, updatedAt, nextReviewAt',
            practicePlanRuns: '++id, planId, dateKey, status, updatedAt, [planId+dateKey]',
            contentReviews: '++id, &contentKey, status, sourceType, updatedAt'
        });
    }
}

// --- Seat-aware database switching --------------------------------------------------------------------------

export { getActiveSeatId } from '@/lib/offline/seatProfiles';
export type { LocalSeatId, LocalSeatProfile } from '@/lib/offline/seatProfiles';

/** Fired on `window` with `detail: { seatId }` after the active seat changed and `db` already points at it. */
export const SEAT_CHANGED_EVENT = 'wordquest:seat-changed';
/** The desk's existing refresh signal; a seat switch or reset re-fires it so every panel re-reads local evidence. */
export const LEARNING_EVIDENCE_UPDATED_EVENT = 'wordquest:learning-evidence-updated';

function dispatchLearningEvidenceUpdated(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new Event(LEARNING_EVIDENCE_UPDATED_EVENT));
}

/**
 * The Dexie instance behind `db` for the seat this desk is showing. Only `switchActiveSeat()` and
 * `resetActiveSeatData()` ever replace it, and it is never exported: every caller goes through the
 * `db` proxy, so no module can hold on to one seat's instance by accident.
 */
let activeDbInstance: WordQuestDB = new WordQuestDB(getSeatDatabaseName(getActiveSeatId()));

// The proxy target is an empty object with the `WordQuestDB` prototype so `db instanceof WordQuestDB`
// still holds; every trap delegates to whatever `activeDbInstance` currently is.
const seatDbProxyTarget: WordQuestDB = Object.create(WordQuestDB.prototype) as WordQuestDB;

/**
 * The single database handle the rest of the app imports (`import { db } from '@/db/db'`).
 *
 * It is a transparent proxy for the active seat's database: property reads and writes, `in` checks,
 * key enumeration and descriptors all go to `activeDbInstance`, so after `switchActiveSeat()` every
 * existing `db.history.put(...)`, `db.transaction(...)` or `db.open()` silently talks to the new
 * seat's isolated IndexedDB database without any call-site change.
 *
 * Methods declared on the Dexie prototype (`open`, `close`, `transaction`, `table`, ...) are bound
 * to the real instance so they always run with the right `this`, even when detached (`const f = db.open`).
 * Own callable members are passed through untouched: the event hub `db.on` carries its
 * `populate` / `ready` / ... subscriptions as properties (binding would drop them), and the
 * per-database constructors (`db.Table`, ...) already close over their instance.
 */
export const db: WordQuestDB = new Proxy(seatDbProxyTarget, {
    get(_target, property) {
        const instance = activeDbInstance;
        const value = Reflect.get(instance, property, instance);
        if (typeof value !== 'function') return value;
        return Object.prototype.hasOwnProperty.call(instance, property) ? value : value.bind(instance);
    },
    set(_target, property, value) {
        const instance = activeDbInstance;
        return Reflect.set(instance, property, value, instance);
    },
    has(_target, property) {
        return property in activeDbInstance;
    },
    deleteProperty(_target, property) {
        return Reflect.deleteProperty(activeDbInstance, property);
    },
    ownKeys() {
        return Reflect.ownKeys(activeDbInstance);
    },
    getOwnPropertyDescriptor(_target, property) {
        return Object.getOwnPropertyDescriptor(activeDbInstance, property);
    },
    defineProperty(_target, property, descriptor) {
        Object.defineProperty(activeDbInstance, property, descriptor);
        return true;
    }
});

/**
 * Hands this desk to another anonymous seat.
 *
 * Everything happens synchronously inside the call (the `Promise` is only for the caller's `await`):
 * the previous instance is closed, the seat is persisted, a fresh instance for the target seat
 * becomes `db`, and the desk is told to refresh. Selecting the seat that is already active is a
 * clean no-op that returns the current profile without closing anything.
 *
 * `close()` is used even when the previous instance was never opened: Dexie's `close()` also
 * disables auto-open, so a stale `Table` reference captured before the switch rejects with
 * `DatabaseClosed` instead of silently reopening the previous learner's database. Transactions
 * that already started are allowed to finish on their own database.
 */
export async function switchActiveSeat(seatId: LocalSeatId): Promise<LocalSeatProfile> {
    if (!isValidSeatId(seatId)) throw new Error(`Unknown local seat: ${String(seatId)}`);
    const databaseName = getSeatDatabaseName(seatId);
    if (seatId === getActiveSeatId() && activeDbInstance.name === databaseName) return getSeatProfile(seatId);

    activeDbInstance.close();
    setActiveSeatId(seatId);
    writeStoredSeatId(seatId);
    activeDbInstance = new WordQuestDB(databaseName);

    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SEAT_CHANGED_EVENT, { detail: { seatId } }));
        dispatchLearningEvidenceUpdated();
    }
    return getSeatProfile(seatId);
}

/**
 * "Clear This Seat": wipes only the active seat's records.
 *
 * - IndexedDB: the active seat's database is deleted and a fresh instance is created in its place.
 *   `close()` runs first (synchronously, cancelling an in-flight open) so `delete()` can never wait
 *   on an open that will not complete. No other seat's database is referenced.
 * - localStorage: only the learner-scoped keys of the active seat (`LEARNER_SCOPED_STORAGE_KEYS`).
 *   `word-quest-settings` (API key, language, theme), `word-quest-active-seat` and every other
 *   seat's namespace are left exactly as they were.
 *
 * The desk is told to refresh afterwards. If the database could not be deleted the error is
 * rethrown to the caller (the storage keys are already gone) after a usable instance is restored.
 */
export async function resetActiveSeatData(): Promise<void> {
    const seatId = getActiveSeatId();
    const databaseName = getSeatDatabaseName(seatId);
    const instance = activeDbInstance;

    clearLearnerStorageForSeat(seatId);

    instance.close();
    try {
        await instance.delete();
    } catch (error) {
        if (getActiveSeatId() === seatId) {
            activeDbInstance = new WordQuestDB(databaseName);
        }
        throw error;
    }
    // Red-Team P2-2: guard against a concurrent `switchActiveSeat` during `await instance.delete()`
    // so the global proxy never points back at the old seat's database.
    if (getActiveSeatId() === seatId) {
        activeDbInstance = new WordQuestDB(databaseName);
    }
    dispatchLearningEvidenceUpdated();
}
