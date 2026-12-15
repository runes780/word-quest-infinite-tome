/**
 * Shared store types for Word Quest (`@/store/types`).
 *
 * This module is the leaf of the store's dependency graph: it imports only
 * types from `@/lib/data/*`, `@/db/db` and zustand, and never anything from
 * `@/store/gameStore`, `@/store/modules/*` or `@/store/slices/*`. Modules and
 * slices import their types from here so the graph stays acyclic;
 * `gameStore.ts` re-exports every type so existing imports keep working.
 *
 * `QuestionInput`, `RevengeEntry` and `LearningRunStartOptions` are declared
 * here because `GameState` references them; their former homes re-export them.
 */
import type { StoreApi } from 'zustand';
import type {
    LearningEventSelfConfidence,
    LearningEventSource,
    SkillMasteryRecord,
    MasteryState
} from '@/db/db';
import type {
    AssessmentRole,
    ContentReviewerStatus,
    EvidenceStrength,
    RetentionProbeStage,
    TransferDistance
} from '@/lib/data/learningEvidenceContract';
import type { LearningTaskContract } from '@/lib/data/learningTaskContract';
import type { QuestionInteractionPayload } from '@/lib/data/questionInteractions';
import type { DistractorFeedbackMap } from '@/lib/data/distractorFeedback';
import type { LinguisticStrategyId } from '@/lib/data/linguisticStrategies';
import type { ObjectiveClassificationStatus } from '@/lib/data/learningObjectives';
import type {
    LearningRunNode,
    LearningRunEncounterType,
    LearningRunState,
    LearningRunStrategyId
} from '@/lib/data/learningRunEngine';
import type { LearningProgressReward } from '@/lib/data/learningProgressRewards';
import type {
    AdaptiveScaffoldDecision,
    ScaffoldDecisionReason,
    ScaffoldTransition
} from '@/lib/data/adaptiveScaffolding';
import type { PracticePlanRun } from '@/lib/data/practicePlanRunner';
import type { PracticePlan } from '@/lib/data/dailyPracticePlan';

export type MonsterDifficulty = 'easy' | 'medium' | 'hard';

// Question mode for productive recall
export type QuestionMode = 'choice' | 'typing' | 'fill-blank';
// 认知动词（正交于渲染格式 questionMode）。P1 仅 recognize/recall 由模板产出；
// listen/match/build/correct/apply 在 P2/P3 解锁后引入。
export type Verb = 'recognize' | 'recall' | 'listen' | 'match' | 'build' | 'correct' | 'apply';
export type SupportLevel = 0 | 1 | 2 | 3;
export type AttemptKind = 'diagnostic' | 'practice' | 'review' | 'transfer';

// Structured interaction payload (evidence-highlight / spot-fix / sentence-build /
// listen-first). Shape-checked at the trust boundary by missionSanitizer; battle
// UI falls back to the standard choice flow when it is absent or malformed.
export type { QuestionInteractionPayload };

export interface Monster {
    id: number;
    type: 'vocab' | 'grammar' | 'reading';
    question: string;
    options: string[];
    correct_index: number;
    explanation: string;
    hint?: string;
    hp?: number; // Monster HP (default 1)
    maxHp?: number;
    element?: 'fire' | 'water' | 'grass'; // Elemental type
    isBoss?: boolean;
    skillTag: string;
    difficulty: MonsterDifficulty;
    questionMode: QuestionMode; // Productive recall mode
    correctAnswer: string; // For typing/fill-blank questions
    learningObjectiveId?: string;
    // What the learner is actually asked to do; gates measurement claims.
    // Optional so questions persisted before this field keep their behavior.
    learningTask?: LearningTaskContract;
    // Optional structured interaction for the authentic language mechanics (T02).
    // Absent on every persisted question so far; nothing depends on it yet.
    interactionPayload?: QuestionInteractionPayload;
    // Diagnostic coaching per wrong option (Pedagogy V2 / P03). In-memory only: it rides
    // the Monster through packs, sanitizing, and repair rounds but is never written to
    // Dexie, FSRS cards, learning events, receipts, or report exports.
    distractorFeedback?: DistractorFeedbackMap;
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
    probeStage?: RetentionProbeStage;
    probeScheduledFor?: number;
    supportLevel?: SupportLevel;
    attemptKind?: AttemptKind;
    causeTag?: string;
    isImmediateRepair?: boolean;
    /** Twin Verification Check (P04): a delayed-in-session sibling scheduled after a successful repair. */
    isTwinRepairCheck?: boolean;
    /** Local runtime metadata for a twin check: the context of the repair it verifies. Never persisted. */
    repairedFromContextId?: string;
    bossStage?: number;
    bossTotalStages?: number;
    sourceContextSpan?: string;
    sourceActionId?: string;
    sourceActionPriority?: 'urgent' | 'important' | 'optional';
    sourceActionEstimatedMinutes?: number;
    learningRunId?: string;
    learningRunNodeId?: string;
    learningRunEncounterType?: LearningRunEncounterType;
    learningRunStrategyId?: LearningRunStrategyId;
    verb?: Verb; // 认知动词；P1 模板会显式设置，老题/缓存题缺失时由 P2 渲染层用 inferVerbFromMode 推导
}

/** A question as it enters the store, before `applyQuestionDefaults` fills in the rest. */
export type QuestionInput = Partial<Monster> & {
    id: number;
    type: Monster['type'];
    question: string;
    options: string[];
    correct_index: number;
    explanation: string;
};

// `distractorFeedback` rides along so a later revenge round can still name why the
// chosen trap tempted the learner; it is question content, never learner data.
export type RevengeEntry = Pick<Monster, 'id' | 'type' | 'question' | 'options' | 'correct_index' | 'explanation' | 'hint' | 'skillTag' | 'difficulty' | 'questionMode' | 'correctAnswer' | 'sourceContextSpan' | 'distractorFeedback'>;

export interface StartGameOptions {
    /**
     * When false, `startGame` neither prepends nor clears the revenge queue.
     * Learning-run nodes use this so an encounter contains only the selected
     * node's questions and its summary stays consistent with `learningEvents`.
     * Defaults to true.
     */
    includeRevengeQueue?: boolean;
}

export interface LearningRunStartOptions {
    seed?: number | string;
    now?: number;
}

export interface PlayerStats {
    level: number;
    xp: number;
    maxXp: number;
    streak: number;
    gold: number;
}

export type ItemType = 'potion_health' | 'potion_clarity' | 'relic_vampire' | 'relic_midas' | 'relic_scholar';

export interface Item {
    id: string;
    type: ItemType;
    name: string;
    description: string;
    cost: number;
    icon: string;
}

export interface Reward {
    id: string;
    type: 'gold' | 'relic' | 'potion' | 'card' | 'fragment' | 'objective';
    value: number | string | KnowledgeCardReward;
    icon: string;
    label: string;
    description?: string;
}

export interface KnowledgeCardReward {
    skillTag: string;
    hint: string;
}

export interface KnowledgeCard {
    id: string;
    skillTag: string;
    hint: string;
    createdAt: number;
}

export interface UserAnswer {
    questionId: number;
    questionText: string;
    userChoice: string;
    correctChoice: string;
    isCorrect: boolean;
    learningObjectiveId?: string;
    itemFamilyId?: string;
    assessmentRole?: AssessmentRole;
    evidenceStrength?: EvidenceStrength;
    attemptKind?: AttemptKind;
    supportLevel?: SupportLevel;
    causeTag?: string;
    selfConfidence?: LearningEventSelfConfidence;
    questionHash?: string;
    isImmediateRepair?: boolean;
    progressReward?: LearningProgressReward;
    hintUsed?: boolean;
    scaffoldTransition?: ScaffoldTransition;
    scaffoldReason?: ScaffoldDecisionReason;
    nextSupportLevel?: SupportLevel;
    nextAttemptKind?: AttemptKind;
    learningRunId?: string;
    learningRunNodeId?: string;
    learningRunEncounterType?: LearningRunEncounterType;
    learningRunStrategyId?: LearningRunStrategyId;
}

/** Per-answer metadata the battle flow attaches to `answerQuestion`. */
export interface AnswerQuestionMeta {
    userResponse?: string;
    responseLatencyMs?: number;
    selfConfidence?: LearningEventSelfConfidence;
    hintUsed?: boolean;
    /**
     * Pedagogy V2 / P06: a Strategy Pouch tool was opened before this answer. A strategy is a
     * guided clue, so the store forces `hintUsed` for every evidence, scaffold, and reward
     * derivation: evidence can never be `independent` once a tool was used.
     */
    strategyUsed?: LinguisticStrategyId;
}

export interface MasteryCelebration {
    id: string;
    skillTag: string;
    fromState: MasteryState;
    toState: MasteryState;
    bonusXp: number;
    bonusGold: number;
    timestamp: number;
}

export interface RunObjectiveBonus {
    id: string;
    title: string;
    description: string;
    xp: number;
    gold: number;
    skillTag?: string;
}

export interface GameState {
    health: number;
    maxHealth: number;
    score: number;
    questions: Monster[];
    currentIndex: number;
    isGameOver: boolean;
    isVictory: boolean;

    // RPG Stats
    playerStats: PlayerStats;
    currentMonsterHp: number;
    context: string; // Store the study material for endless generation
    inventory: Item[];
    userAnswers: UserAnswer[];
    pendingRewards: Reward[];
    showRewardScreen: boolean;
    skillStats: Record<string, { correct: number; total: number }>;
    revengeQueue: RevengeEntry[];
    addToRevengeQueue: (question: Monster) => void;
    bossShieldProgress: number;
    clarityEffect: { questionId: number; hiddenOptions: number[] } | null;
    knowledgeCards: KnowledgeCard[];
    rootFragments: number;
    sessionSource: LearningEventSource;
    questionStartedAt: number;
    masteryBySkill: Record<string, SkillMasteryRecord>;
    reviewRiskBySkill: Record<string, number>;
    recentMistakeBySkill: Record<string, number>;
    masteryCelebrations: MasteryCelebration[];
    runObjectiveBonuses: RunObjectiveBonus[];
    activePracticePlanRun: PracticePlanRun | null;
    activePracticePlanStepId: string | null;
    activeLearningRun: LearningRunState | null;
    learningRunHydrated: boolean;

    // Actions
    startGame: (questions: Monster[], context: string, source?: LearningEventSource, practicePlanRun?: PracticePlanRun | null, options?: StartGameOptions) => void;
    answerQuestion: (optionIndex: number, meta?: AnswerQuestionMeta) => {
        correct: boolean;
        explanation: string;
        damageDealt: number;
        isCritical: boolean;
        isSuperEffective: boolean;
        repairQueued?: boolean;
        /** True when a Twin Verification Check was scheduled further along the queue (P04). */
        twinRepairQueued?: boolean;
        feedbackFocus?: string;
        progressReward: LearningProgressReward | null;
        scaffoldDecision: AdaptiveScaffoldDecision;
    };
    nextQuestion: () => void;
    addQuestions: (newQuestions: QuestionInput[]) => void;
    injectQuestion: (question: QuestionInput) => void;
    heal: (amount: number) => void;
    addGold: (amount: number) => void;
    spendGold: (amount: number) => boolean;
    addItem: (item: Item) => void;
    useItem: (itemId: string) => void;
    resetGame: () => void;
    generateRewards: (type: 'normal' | 'elite' | 'boss') => void;
    claimReward: (rewardId: string) => void;
    closeRewardScreen: () => void;
    recordHintUsed: () => void;
    recordRunCompletion: () => void;
    hydrateLearningRun: () => LearningRunState | null;
    startLearningRun: (plan: PracticePlan, options?: LearningRunStartOptions) => LearningRunState;
    selectLearningRunNode: (nodeId: string, now?: number) => LearningRunNode | null;
    chooseLearningRunStrategy: (strategyId: LearningRunStrategyId, now?: number) => void;
    returnToLearningRunMap: () => void;
    finishLearningRun: () => void;
    abandonLearningRun: (now?: number) => void;

    // Error Recovery
    hasSavedGame: () => boolean;
    resumeGame: () => boolean;
    clearSavedGame: () => void;
    dismissMasteryCelebration: (id: string) => void;
}

/**
 * The store's `get` and `set`, in the shape helpers receive them. Modules depend on
 * these instead of importing `useGameStore`, which keeps them free of store cycles.
 */
export type StoreGet = StoreApi<GameState>['getState'];
export type StoreSet = StoreApi<GameState>['setState'];

/** What `answerQuestion` returns to the battle flow. */
export type AnswerQuestionResult = ReturnType<GameState['answerQuestion']>;
