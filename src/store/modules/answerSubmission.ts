import { hashQuestion, updatePlayerProfile, type LearningEventResult, type SkillMasteryRecord } from '@/db/db';
import { applyTaskContractToEvidenceStrength, canUpdateObjectiveMastery } from '@/lib/data/learningTaskContract';
import { evidenceStrengthForAttempt } from '@/lib/data/learningEvidenceContract';
import { decideAdaptiveScaffold } from '@/lib/data/adaptiveScaffolding';
import { planLearningProgressReward, type LearningProgressReward } from '@/lib/data/learningProgressRewards';
import type { LinguisticStrategyId } from '@/lib/data/linguisticStrategies';
import {
    buildTwinRepairQuestion,
    insertTwinRepairIntoQueue,
    isTwinRepairSchedulingAllowed,
    nextTwinRepairIdSeed,
    selectTwinRepairCandidate
} from '@/lib/data/twinRepair';
import { getActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { isUnitPackSession, unitPackToMonsters } from '@/lib/data/unitPack';
import { getControlledPracticePool } from '@/lib/data/controlledContentPack';
import { applyGoldBonus, applyXpBonus } from '@/store/modules/economyRewards';
import {
    BOSS_COMBO_THRESHOLD,
    buildUpdatedSkillStats,
    normalizeBlessingModifiers,
    resolveCorrectCombat,
    resolveSelectedOption,
    resolveWrongCombat,
    type BlessingCombatModifiers,
    type BlessingEffectInput,
    type CorrectCombatOutcome
} from '@/store/modules/combatResolution';
import {
    applyAdaptiveScaffoldDecision,
    applyLearningMetadataForSource,
    buildImmediateRepairQuestion,
    getSkillKey,
    reorderQuestionsBySkill,
    type SkillStatsMap
} from '@/store/modules/questionFlow';
import {
    buildAnswerLearningEvidence,
    buildUserAnswer,
    priorAnswerForSameTarget
} from '@/store/modules/answerLearningEvidence';
import { updateAchievementStats } from '@/store/modules/achievementBridge';
import { applySkillMasteryResult, persistAnswerLearningEvidence } from '@/store/modules/answerPersistence';
import type {
    AnswerQuestionMeta,
    AnswerQuestionResult,
    GameState,
    Monster,
    StoreGet,
    StoreSet
} from '@/store/types';

/**
 * The `answerQuestion` transition, split into pure planners plus one orchestrator.
 *
 * `resolveAnswerIntent` derives everything about the attempt before any state is
 * written (evidence strength, reward plan, scaffold decision). The two
 * `plan*Transition` helpers turn that intent into the next slice of state for a
 * correct or a wrong answer. `submitAnswer` wires them to the store and performs
 * the side effects in the original order; nothing here reads the blessing or the
 * store directly, so both are injected and the helpers stay unit-testable.
 */

/** The slice of `GameState` one answer is resolved against, read once at submit time. */
export type AnswerSubmissionContext = Pick<
    GameState,
    | 'questions'
    | 'currentIndex'
    | 'health'
    | 'maxHealth'
    | 'score'
    | 'playerStats'
    | 'currentMonsterHp'
    | 'userAnswers'
    | 'skillStats'
    | 'bossShieldProgress'
    | 'inventory'
    | 'questionStartedAt'
    | 'sessionSource'
    | 'masteryBySkill'
    | 'reviewRiskBySkill'
    | 'recentMistakeBySkill'
    | 'activeLearningRun'
>;

export interface AnswerSubmissionDependencies {
    get: StoreGet;
    set: StoreSet;
    /**
     * Reads the blessing active at answer time. Learning-run encounters ignore
     * it: they are zero-penalty and never take blessing modifiers.
     */
    readBlessingEffect: () => BlessingEffectInput | null;
}

export function readAnswerSubmissionContext(state: GameState): AnswerSubmissionContext {
    return {
        questions: state.questions,
        currentIndex: state.currentIndex,
        health: state.health,
        maxHealth: state.maxHealth,
        score: state.score,
        playerStats: state.playerStats,
        currentMonsterHp: state.currentMonsterHp,
        userAnswers: state.userAnswers,
        skillStats: state.skillStats,
        bossShieldProgress: state.bossShieldProgress,
        inventory: state.inventory,
        questionStartedAt: state.questionStartedAt,
        sessionSource: state.sessionSource,
        masteryBySkill: state.masteryBySkill,
        reviewRiskBySkill: state.reviewRiskBySkill,
        recentMistakeBySkill: state.recentMistakeBySkill,
        activeLearningRun: state.activeLearningRun
    };
}

export interface ResolvedAnswerIntent {
    currentQuestion: Monster;
    isCorrect: boolean;
    answerResult: LearningEventResult;
    skillKey: string;
    responseLatencyMs: number;
    selectedOption: string;
    questionHash: string;
    updatedSkillStats: SkillStatsMap;
    /** Evidence honesty (P06): a Strategy Pouch tool is a guided clue, so it forces `hintUsed`. */
    effectiveHintUsed: boolean;
    strategyUsed: LinguisticStrategyId | undefined;
    isZeroPenaltySession: boolean;
    countsTowardMastery: boolean;
    progressReward: LearningProgressReward | null;
    scaffoldDecision: ReturnType<typeof decideAdaptiveScaffold>;
}

/**
 * Derives every value the answer flow needs before it writes state. Pure:
 * the only inputs are the context snapshot, the submitted option and the
 * already-normalized blessing modifiers.
 */
export function resolveAnswerIntent(
    ctx: AnswerSubmissionContext,
    optionIndex: number,
    meta: AnswerQuestionMeta | undefined,
    blessing: BlessingCombatModifiers
): ResolvedAnswerIntent {
    const currentQuestion = ctx.questions[ctx.currentIndex];
    const isCorrect = optionIndex === currentQuestion.correct_index;
    const answerResult: LearningEventResult = isCorrect ? 'correct' : 'wrong';
    const skillKey = getSkillKey(currentQuestion);
    const responseLatencyMs = meta?.responseLatencyMs ?? Math.max(0, Date.now() - ctx.questionStartedAt);
    const selectedOption = resolveSelectedOption(optionIndex, currentQuestion.options, meta?.userResponse);
    const questionHash = hashQuestion(currentQuestion.question);
    const updatedSkillStats = buildUpdatedSkillStats(ctx.skillStats, skillKey, isCorrect);
    const effectiveHintUsed = Boolean(meta?.hintUsed || meta?.strategyUsed);
    const strategyUsed = meta?.strategyUsed;
    // Zero-penalty sessions (Pedagogy V2 / P08, "Zero Dark Patterns"): Evidence Expedition nodes and
    // free-play Unit Pack sessions (.wqpack.json / Golden Pack) never take health or gold for a
    // miss and never reset the streak. A miss only opens a repair round.
    const isZeroPenaltySession = Boolean(ctx.activeLearningRun) || isUnitPackSession(ctx.questions, Boolean(ctx.activeLearningRun));

    const rewardEvidenceStrength = applyTaskContractToEvidenceStrength(
        evidenceStrengthForAttempt({
            learningObjectiveId: currentQuestion.learningObjectiveId,
            objectiveClassificationStatus: currentQuestion.objectiveClassificationStatus,
            assessmentRole: currentQuestion.assessmentRole,
            transferDistance: currentQuestion.transferDistance,
            reviewerStatus: currentQuestion.reviewerStatus,
            supportLevel: currentQuestion.supportLevel,
            hintUsed: effectiveHintUsed
        }),
        currentQuestion,
        { priorAnswerForSameTarget: priorAnswerForSameTarget(currentQuestion, ctx.userAnswers) }
    );
    const countsTowardMastery = canUpdateObjectiveMastery(currentQuestion);
    const plannedProgressReward = planLearningProgressReward({
        source: ctx.sessionSource,
        questionHash,
        isCorrect,
        attemptKind: currentQuestion.attemptKind,
        supportLevel: currentQuestion.supportLevel,
        isImmediateRepair: currentQuestion.isImmediateRepair,
        assessmentRole: currentQuestion.assessmentRole,
        evidenceStrength: rewardEvidenceStrength,
        priorEvidence: ctx.userAnswers
    });
    const progressReward = ctx.activeLearningRun
        ? null
        : plannedProgressReward?.counted
            ? {
                ...plannedProgressReward,
                xp: Math.floor(
                    applyXpBonus(plannedProgressReward.xp, ctx.inventory) *
                    blessing.xpMultiplier *
                    (plannedProgressReward.kind === 'repair-success' ? blessing.repairXpMultiplier : 1)
                ),
                gold: Math.floor(applyGoldBonus(plannedProgressReward.gold, ctx.inventory) * blessing.goldMultiplier)
            }
            : plannedProgressReward;

    const scaffoldDecision = decideAdaptiveScaffold({
        current: {
            learningObjectiveId: currentQuestion.learningObjectiveId,
            skillTag: currentQuestion.skillTag,
            isCorrect,
            result: answerResult,
            supportLevel: currentQuestion.supportLevel,
            attemptKind: currentQuestion.attemptKind,
            hintUsed: effectiveHintUsed,
            isImmediateRepair: currentQuestion.isImmediateRepair
        },
        priorEvidence: ctx.userAnswers
    });

    return {
        currentQuestion,
        isCorrect,
        answerResult,
        skillKey,
        responseLatencyMs,
        selectedOption,
        questionHash,
        updatedSkillStats,
        effectiveHintUsed,
        strategyUsed,
        isZeroPenaltySession,
        countsTowardMastery,
        progressReward,
        scaffoldDecision
    };
}

/**
 * Twin Verification Checks (P04) draw only from the teacher's active reviewed pack
 * (pack sovereignty); with no pack loaded they fall back to the reviewed controlled
 * content. Measurement items are filtered out by the picker itself.
 */
function buildTwinRepairCandidatePool(): Monster[] {
    const activePack = getActiveUnitPack();
    return activePack ? unitPackToMonsters(activePack) : getControlledPracticePool();
}

/** Re-asserts the twin contract after session metadata is applied, so it stays a level-1 practice item. */
function withTwinRepairContract(question: Monster): Monster {
    return {
        ...question,
        isTwinRepairCheck: true,
        isImmediateRepair: false,
        assessmentRole: 'practice',
        attemptKind: 'practice',
        supportLevel: 1
    };
}

interface TwinRepairSchedulingArgs {
    currentQuestion: Monster;
    /** The session queue after combat and scaffold decisions for this answer. */
    questions: Monster[];
    currentIndex: number;
    sessionSource: AnswerSubmissionContext['sessionSource'];
    masteryBySkill: Record<string, SkillMasteryRecord>;
    hasActiveLearningRun: boolean;
}

/**
 * After a successful immediate repair, schedules one unused practice sibling of the
 * same construct a couple of steps later. Pure with respect to the store: returns the
 * (possibly unchanged) queue. Returns the input queue unchanged when a bound applies.
 */
function scheduleTwinVerificationCheck(args: TwinRepairSchedulingArgs): { questions: Monster[]; twinRepairQueued: boolean } {
    const { currentQuestion, questions, currentIndex, sessionSource, masteryBySkill, hasActiveLearningRun } = args;
    if (!isTwinRepairSchedulingAllowed({ currentQuestion, questions, hasActiveLearningRun })) {
        return { questions, twinRepairQueued: false };
    }

    const candidate = selectTwinRepairCandidate({
        repairedQuestion: currentQuestion,
        sessionQuestions: questions,
        candidatePool: buildTwinRepairCandidatePool()
    });
    if (!candidate) return { questions, twinRepairQueued: false };

    const seed = nextTwinRepairIdSeed(questions, candidate);
    const twin = withTwinRepairContract(applyLearningMetadataForSource(
        buildTwinRepairQuestion(candidate, currentQuestion, seed),
        sessionSource,
        masteryBySkill[getSkillKey(candidate)]
    ));
    return {
        questions: insertTwinRepairIntoQueue(questions, currentIndex, twin),
        twinRepairQueued: true
    };
}

type CombatStateSlice = Pick<
    GameState,
    'playerStats' | 'skillStats' | 'questions' | 'bossShieldProgress' | 'recentMistakeBySkill'
>;

export interface CorrectAnswerTransition {
    combat: CorrectCombatOutcome;
    twinRepairQueued: boolean;
    /** The single level-up step the battle flow performs (one `if`, not a loop). */
    levelUp: boolean;
    bossDefeated: boolean;
    xpGain: number;
    goldGain: number;
    newStreak: number;
    nextState: CombatStateSlice & Pick<GameState, 'score' | 'currentMonsterHp'>;
}

/** Pure: applies scaffold fading, twin scheduling and combat to a correct answer. */
export function planCorrectAnswerTransition(
    ctx: AnswerSubmissionContext,
    intent: ResolvedAnswerIntent,
    blessing: BlessingCombatModifiers,
    reorderedQuestions: Monster[]
): CorrectAnswerTransition {
    const { currentQuestion, skillKey, updatedSkillStats, progressReward, scaffoldDecision } = intent;
    const { playerStats, currentMonsterHp, bossShieldProgress, score, recentMistakeBySkill } = ctx;

    const adaptedQuestions = applyAdaptiveScaffoldDecision(
        reorderedQuestions,
        ctx.currentIndex,
        currentQuestion,
        scaffoldDecision
    );
    // Delayed-in-session verification (P04): after a successful repair, an unused
    // practice sibling of the same construct is inserted two steps further on.
    const twinSchedule = scheduleTwinVerificationCheck({
        currentQuestion,
        questions: adaptedQuestions,
        currentIndex: ctx.currentIndex,
        sessionSource: ctx.sessionSource,
        masteryBySkill: ctx.masteryBySkill,
        hasActiveLearningRun: Boolean(ctx.activeLearningRun)
    });
    const combat = resolveCorrectCombat({
        playerStats,
        currentMonsterHp,
        bossShieldProgress,
        isBoss: Boolean(currentQuestion.isBoss),
        damageMultiplier: blessing.damageMultiplier,
        bossComboThreshold: BOSS_COMBO_THRESHOLD
    });

    // Learning progress evidence determines XP and gold. Combat criticals
    // still affect score and damage, but no longer inflate learning rewards.
    const xpGain = progressReward?.xp || 0;
    let newXp = playerStats.xp + xpGain;
    let newLevel = playerStats.level;
    let newMaxXp = playerStats.maxXp;

    // Level Up Logic
    const levelUp = newXp >= playerStats.maxXp;
    if (levelUp) {
        newLevel++;
        newXp -= playerStats.maxXp;
        newMaxXp = Math.floor(newMaxXp * 1.2);
    }

    const goldGain = progressReward?.gold || 0;
    const newStreak = ctx.activeLearningRun
        ? playerStats.streak
        : playerStats.streak + 1;

    return {
        combat,
        twinRepairQueued: twinSchedule.twinRepairQueued,
        levelUp,
        bossDefeated: combat.nextMonsterHp <= 0 && Boolean(currentQuestion.isBoss),
        xpGain,
        goldGain,
        newStreak,
        nextState: {
            score: score + combat.scoreGain,
            currentMonsterHp: combat.nextMonsterHp,
            playerStats: {
                ...playerStats,
                xp: newXp,
                level: newLevel,
                maxXp: newMaxXp,
                streak: newStreak,
                gold: playerStats.gold + goldGain
            },
            skillStats: updatedSkillStats,
            questions: twinSchedule.questions,
            bossShieldProgress: combat.nextBossShieldProgress,
            recentMistakeBySkill: {
                ...recentMistakeBySkill,
                [skillKey]: Math.max(0, (recentMistakeBySkill[skillKey] || 0) - 1)
            }
        }
    };
}

export interface WrongAnswerTransition {
    combat: ReturnType<typeof resolveWrongCombat>;
    repairQueued: boolean;
    nextState: CombatStateSlice & Pick<GameState, 'health' | 'isGameOver'>;
}

/** Pure: applies the miss penalty (zeroed for zero-penalty sessions) and queues an immediate repair. */
export function planWrongAnswerTransition(
    ctx: AnswerSubmissionContext,
    intent: ResolvedAnswerIntent,
    blessing: BlessingCombatModifiers,
    reorderedQuestions: Monster[]
): WrongAnswerTransition {
    const { currentQuestion, skillKey, updatedSkillStats, selectedOption, isZeroPenaltySession } = intent;
    const { health, playerStats, bossShieldProgress, recentMistakeBySkill } = ctx;

    const combat = resolveWrongCombat({
        health,
        playerGold: playerStats.gold,
        playerXp: playerStats.xp,
        damageTakenMultiplier: isZeroPenaltySession ? 0 : blessing.damageTakenMultiplier,
        goldPenalty: isZeroPenaltySession ? 0 : blessing.goldPenalty,
        isBoss: Boolean(currentQuestion.isBoss),
        bossShieldProgress
    });

    let questions = reorderedQuestions;
    let repairQueued = false;
    if (!combat.isGameOver && !currentQuestion.isImmediateRepair && !currentQuestion.isBoss) {
        const repairQuestion = applyLearningMetadataForSource(
            buildImmediateRepairQuestion(currentQuestion, selectedOption, ctx.currentIndex + 1),
            ctx.sessionSource,
            ctx.masteryBySkill[skillKey]
        );
        questions = [
            ...reorderedQuestions.slice(0, ctx.currentIndex + 1),
            repairQuestion,
            ...reorderedQuestions.slice(ctx.currentIndex + 1)
        ];
        repairQueued = true;
    }

    return {
        combat,
        repairQueued,
        nextState: {
            health: combat.newHealth,
            isGameOver: combat.isGameOver,
            playerStats: {
                ...playerStats,
                streak: isZeroPenaltySession ? playerStats.streak : 0,
                gold: combat.nextGold,
                xp: combat.nextXp
            },
            skillStats: updatedSkillStats,
            questions,
            bossShieldProgress: combat.nextBossShieldProgress,
            recentMistakeBySkill: {
                ...recentMistakeBySkill,
                [skillKey]: (recentMistakeBySkill[skillKey] || 0) + 1
            }
        }
    };
}

/**
 * The `answerQuestion` action. Resolves the attempt, records it, applies combat and
 * its side effects, then persists the learning evidence and returns what the battle
 * flow needs to animate the turn.
 */
export function submitAnswer(
    deps: AnswerSubmissionDependencies,
    optionIndex: number,
    meta?: AnswerQuestionMeta
): AnswerQuestionResult {
    const { get, set } = deps;
    const ctx = readAnswerSubmissionContext(get());
    const blessing = normalizeBlessingModifiers(ctx.activeLearningRun ? null : deps.readBlessingEffect());
    const intent = resolveAnswerIntent(ctx, optionIndex, meta, blessing);
    const { currentQuestion, isCorrect, skillKey, answerResult } = intent;

    // Record Answer
    set({
        userAnswers: [
            ...ctx.userAnswers,
            buildUserAnswer({
                question: currentQuestion,
                selectedOption: intent.selectedOption,
                result: answerResult,
                selfConfidence: meta?.selfConfidence,
                questionHash: intent.questionHash,
                progressReward: intent.progressReward,
                hintUsed: intent.effectiveHintUsed,
                strategyUsed: intent.strategyUsed,
                scaffoldDecision: intent.scaffoldDecision,
                priorAnswers: ctx.userAnswers
            })
        ]
    });

    const reorderedQuestions = reorderQuestionsBySkill(
        ctx.questions,
        ctx.currentIndex,
        intent.updatedSkillStats,
        ctx.masteryBySkill,
        ctx.reviewRiskBySkill,
        ctx.recentMistakeBySkill
    );

    let damageDealt = 0;
    let isCritical = false;
    let isSuperEffective = false; // Simplified for now
    let repairQueued = false;
    let twinRepairQueued = false;

    if (isCorrect) {
        const transition = planCorrectAnswerTransition(ctx, intent, blessing, reorderedQuestions);
        twinRepairQueued = transition.twinRepairQueued;
        damageDealt = transition.combat.damageDealt;
        isCritical = transition.combat.isCritical;
        isSuperEffective = transition.combat.isSuperEffective;

        // Full Heal on Level Up (applied before the stats update, as before)
        if (transition.levelUp) {
            set({ health: ctx.maxHealth });
        }
        set(transition.nextState);

        // Track achievement stats
        if (!ctx.activeLearningRun) {
            updateAchievementStats({
                totalCorrect: 1,
                totalQuestions: 1,
                totalGoldEarned: transition.goldGain,
                totalXpEarned: transition.xpGain,
                totalCriticals: isCritical ? 1 : 0,
                currentStreak: transition.newStreak,
                bossesDefeated: transition.bossDefeated ? 1 : 0,
                fastAnswers: intent.responseLatencyMs <= 5000 ? 1 : 0,
                revengeCleared: currentQuestion.sourceContextSpan === 'revenge' ? 1 : 0
            });
        }

        // Update global persistent profile (XP, gold, streak)
        if (!ctx.activeLearningRun) {
            updatePlayerProfile({
                totalXp: transition.xpGain,
                totalGold: transition.goldGain,
                dailyXpEarned: transition.xpGain,
                // Practice-only form recovery is useful practice, but it is
                // not evidence that a new word or objective was mastered.
                wordsLearned: intent.countsTowardMastery ? 1 : 0
            }).then((profile) => {
                updateAchievementStats({
                    consecutiveDays: profile.dailyStreak
                });
            }).catch(console.error);
        }

        // Blessing: Heal on streak threshold (e.g., Vampiric Wisdom)
        if (blessing.healOnCorrectThreshold > 0 && blessing.healAmount > 0 && transition.newStreak % blessing.healOnCorrectThreshold === 0) {
            get().heal(blessing.healAmount);
        }

        // Trigger Vampire Fangs relic
        if (isCritical && get().inventory.some(i => i.type === 'relic_vampire')) {
            get().heal(1);
        }
    } else {
        const transition = planWrongAnswerTransition(ctx, intent, blessing, reorderedQuestions);
        repairQueued = transition.repairQueued;
        set(transition.nextState);

        // Track achievement stats for wrong answer
        if (!ctx.activeLearningRun) {
            updateAchievementStats({
                totalWrong: 1,
                totalQuestions: 1,
                currentStreak: 0,
            });
        }
    }

    const evidence = buildAnswerLearningEvidence({
        question: currentQuestion,
        selectedOption: intent.selectedOption,
        result: answerResult,
        questionHash: intent.questionHash,
        responseLatencyMs: intent.responseLatencyMs,
        source: ctx.sessionSource,
        isCritical,
        selfConfidence: meta?.selfConfidence,
        progressReward: intent.progressReward,
        hintUsed: intent.effectiveHintUsed,
        strategyUsed: intent.strategyUsed,
        scaffoldDecision: intent.scaffoldDecision,
        priorAnswers: ctx.userAnswers
    });
    persistAnswerLearningEvidence(evidence, { activeLearningRun: ctx.activeLearningRun, questionHash: intent.questionHash });
    applySkillMasteryResult(evidence, {
        skillKey,
        isCorrect,
        activeLearningRun: ctx.activeLearningRun,
        masteryBySkill: ctx.masteryBySkill,
        set
    });

    return {
        correct: isCorrect,
        explanation: currentQuestion.explanation,
        damageDealt,
        isCritical,
        isSuperEffective,
        repairQueued,
        ...(twinRepairQueued ? { twinRepairQueued: true } : {}),
        feedbackFocus: repairQueued ? 'immediate_repair' : undefined,
        progressReward: intent.progressReward,
        scaffoldDecision: intent.scaffoldDecision
    };
}
